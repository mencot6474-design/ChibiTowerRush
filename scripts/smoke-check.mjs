/**
 * Automated PixiJS v8 + Game UI/UX Headless Smoke Check & Viewport Sweep.
 * Usage: node scripts/smoke-check.mjs [url] [--out <screenshotDir>]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
let url = 'http://127.0.0.1:4174/';
let outDir = path.resolve(process.cwd(), 'smoke-output');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) {
    outDir = path.resolve(args[i + 1]);
    i += 1;
  } else if (!args[i].startsWith('--')) {
    url = args[i];
  }
}

fs.mkdirSync(outDir, { recursive: true });

async function isReachable(targetUrl) {
  try {
    const res = await fetch(targetUrl, { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensurePreviewServer(targetUrl) {
  const parsed = new URL(targetUrl);
  const isDedicatedSmokePort =
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
    parsed.port === '4174';
  if (!isDedicatedSmokePort || (await isReachable(targetUrl))) {
    return null;
  }
  const viteBin = path.resolve(process.cwd(), 'node_modules/vite/bin/vite.js');
  const child = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', '4174', '--strictPort'],
    { stdio: 'ignore', windowsHide: true },
  );
  for (let i = 0; i < 25; i++) {
    if (await isReachable(targetUrl)) return child;
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error(`Preview server at ${targetUrl} did not respond in time`);
}

async function launchBrowser() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({
        channel,
        headless: true,
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
      });
    } catch {
      // Try next installed Chromium browser channel
    }
  }
  return await chromium.launch({ headless: true });
}

const previewServer = await ensurePreviewServer(url);
const browser = await launchBrowser();
try {
const errors = [];
const failedRequests = [];

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(`console.error: ${m.text()}`);
  }
});
page.on('response', (res) => {
  if (res.status() >= 400) {
    const reqUrl = res.url();
    if (!reqUrl.includes('fonts.googleapis.com') && !reqUrl.includes('fonts.gstatic.com')) {
      failedRequests.push(`${res.status()} ${reqUrl}`);
    }
  }
});

async function checkImages(label) {
  // Wait briefly for in-flight image decoding (especially under software WebGL)
  await page
    .waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll('img'));
        return imgs.every((img) => {
          const rect = img.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) return true;
          return img.complete;
        });
      },
      null,
      { timeout: 5000 },
    )
    .catch(() => {});

  const broken = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    const bad = [];
    for (const img of imgs) {
      const rect = img.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (!img.complete || img.naturalWidth === 0) {
        bad.push(img.getAttribute('src') || '(no-src)');
      }
    }
    return { total: imgs.length, broken: bad };
  });
  if (broken.broken.length > 0) {
    errors.push(`[${label}] broken images (${broken.broken.length}): ${broken.broken.slice(0, 5).join(', ')}`);
  }
  return broken;
}

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
await page.waitForFunction(
  () => {
    if (window.app?.renderer) return true;
    const canvas = document.querySelector('#pixiRoot canvas');
    return Boolean(canvas && canvas.width > 0 && canvas.height > 0);
  },
  null,
  { timeout: 15000 },
);
await page.waitForTimeout(1200);

// Dismiss first-time Opening Cutscene & Prologue / Tutorial cleanly if booting on a fresh profile
const skipCutsceneBtn = page.locator('button[aria-label="Skip Cutscene"]').first();
if ((await skipCutsceneBtn.count()) > 0 && (await skipCutsceneBtn.isVisible().catch(() => false))) {
  await skipCutsceneBtn.click();
  await page.waitForTimeout(300);
}
const skipTutBtn = page.locator('button[aria-label="Skip Tutorial"]').first();
if ((await skipTutBtn.count()) > 0 && (await skipTutBtn.isVisible().catch(() => false))) {
  await skipTutBtn.click();
  await page.waitForTimeout(300);
}

const pixiState = await page.evaluate(() => {
  const probe = window.__CTR_PIXI_PROBE__?.();
  if (probe) {
    return {
      mode: 'prod-probe',
      ...probe,
    };
  }
  const app = window.app;
  if (app?.renderer) {
    return {
      mode: 'dev-pixi',
      backend: app.renderer.name ?? 'unknown',
      stageChildren: app.stage?.children?.length ?? 0,
      tickerRunning: Boolean(app.ticker?.started),
      canvasSize: [app.canvas?.width ?? 0, app.canvas?.height ?? 0],
    };
  }
  const canvas = document.querySelector('#pixiRoot canvas');
  const rect = canvas ? canvas.getBoundingClientRect() : null;
  return {
    mode: 'prod-canvas',
    backend: canvas ? 'canvas-mounted' : 'unknown',
    stageChildren: canvas ? 1 : 0,
    tickerRunning: Boolean(rect && rect.width > 0 && rect.height > 0),
    canvasSize: [canvas?.width ?? 0, canvas?.height ?? 0],
  };
});

if (!pixiState.backend || pixiState.backend === 'unknown') {
  errors.push('PixiJS renderer backend not detected');
}
if (pixiState.stageChildren <= 0) {
  errors.push('PixiJS stage has 0 children');
}
if (!pixiState.tickerRunning) {
  errors.push('PixiJS ticker is not running');
}
if (pixiState.canvasSize[0] <= 0 || pixiState.canvasSize[1] <= 0) {
  errors.push(`Invalid canvas size: ${pixiState.canvasSize.join('x')}`);
}

// 1. Multi-resolution viewport sweep (game-ui-ux)
const viewports = [
  { name: 'mobile-390x844', width: 390, height: 844 },
  { name: 'tall-1080x2340', width: 1080, height: 2340 },
  { name: 'desktop-1280x720', width: 1280, height: 720 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 },
  { name: 'ultrawide-2560x1080', width: 2560, height: 1080 },
];

const layoutChecks = [];
for (const vp of viewports) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page
    .waitForFunction(
      ({ expectedW, expectedH, isDesktop }) => {
        const shell = document.getElementById('stageShell');
        if (!shell) return false;
        const rect = shell.getBoundingClientRect();
        if (isDesktop) {
          return Math.abs(rect.width - expectedW) <= 4 && Math.abs(rect.height - expectedH) <= 4;
        }
        return Math.abs(rect.width - expectedW) <= 4;
      },
      { expectedW: vp.width, expectedH: vp.height, isDesktop: vp.width >= 900 && vp.width > vp.height },
      { timeout: 2500 },
    )
    .catch(() => {});
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const shell = document.getElementById('stageShell');
    const shellRect = shell ? shell.getBoundingClientRect() : null;
    const nav = document.querySelector('nav');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const navClipped = navRect ? navRect.bottom > window.innerHeight + 2 || navRect.top < 0 : false;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      shellSize: shellRect ? [Math.round(shellRect.width), Math.round(shellRect.height)] : [0, 0],
      docOverflow,
      navVisible: Boolean(navRect && navRect.height > 0),
      navClipped,
    };
  });
  const imgCheck = await checkImages(vp.name);
  if (metrics.docOverflow) {
    errors.push(`[${vp.name}] horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`);
  }
  if (metrics.navClipped) {
    errors.push(`[${vp.name}] BottomNav clipped outside viewport`);
  }
  const isDesktopLandscape = vp.width >= 900 && vp.width > vp.height;
  if (isDesktopLandscape) {
    if (Math.abs(metrics.shellSize[0] - vp.width) > 4 || Math.abs(metrics.shellSize[1] - vp.height) > 4) {
      errors.push(`[${vp.name}] desktop stageShell did not fill full viewport (${vp.width}x${vp.height}): ${metrics.shellSize.join('x')}`);
    }
  } else {
    if (metrics.shellSize[0] > vp.width + 2 || metrics.shellSize[1] > vp.height + 2) {
      errors.push(`[${vp.name}] portrait stageShell exceeded viewport bounds: ${metrics.shellSize.join('x')}`);
    }
    if (metrics.shellSize[1] < vp.height * 0.65) {
      errors.push(`[${vp.name}] portrait stageShell under-filled viewport height: ${metrics.shellSize.join('x')}`);
    }
  }
  const shotPath = path.join(outDir, `smoke-${vp.name}.png`);
  await page.screenshot({ path: shotPath });
  layoutChecks.push({ viewport: vp.name, ...metrics, imagesChecked: imgCheck.total, screenshot: shotPath });
}

// 2. Interactive tab & combat smoke test on mobile 390x844
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);

const tabChecks = [];
for (const tabLabel of ['UNITS', 'SKILLS', 'PARTS', 'GACHA', 'FORGE', 'TOWER']) {
  const btn = page.locator('nav button', { hasText: tabLabel }).first();
  if ((await btn.count()) > 0) {
    await btn.click();
    await page.waitForTimeout(450);
    const imgCheck = await checkImages(`tab-${tabLabel}`);
    tabChecks.push({ tab: tabLabel, images: imgCheck.total, broken: imgCheck.broken.length });
  }
}

// Enter a real Tower Run -> Floor 1 Combat -> Cast Skill + Measure Frame Times
let combatChecked = false;
let combatFrameStats = null;
const deployBtn = page.getByRole('button', { name: /DEPLOY/i }).first();
if ((await deployBtn.count()) > 0) {
  await deployBtn.click();
  await page.waitForTimeout(450);
  const launchBtn = page.getByRole('button', { name: /DEPLOY TOWER/i }).first();
  if ((await launchBtn.count()) > 0) {
    await launchBtn.click();
    await page.waitForTimeout(600);
    // Click first room card (Combat)
    const firstRoom = page.locator('button').filter({ hasText: /COMBAT|AMBUSH|BATTLE|GUARDIAN|SCOUT/i }).first();
    if ((await firstRoom.count()) > 0) {
      await firstRoom.click();
      await page.waitForTimeout(800);
      await checkImages('combat-floor-1');
      await page.screenshot({ path: path.join(outDir, 'smoke-combat.png') });
      // Trigger a basic attack via keyboard Space and measure rAF frame deltas over ~90 frames
      const frameMeasurePromise = page.evaluate(
        () =>
          new Promise((resolve) => {
            const deltas = [];
            let prev = performance.now();
            function step(now) {
              deltas.push(now - prev);
              prev = now;
              if (deltas.length >= 90) {
                const sorted = [...deltas].sort((a, b) => a - b);
                const sum = sorted.reduce((acc, v) => acc + v, 0);
                const avgMs = Number((sum / sorted.length).toFixed(2));
                const p95Ms = Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(2));
                const p99Ms = Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))].toFixed(2));
                const maxMs = Number(sorted[sorted.length - 1].toFixed(2));
                resolve({ frames: sorted.length, avgMs, p95Ms, p99Ms, maxMs });
                return;
              }
              requestAnimationFrame(step);
            }
            requestAnimationFrame((t0) => {
              prev = t0;
              requestAnimationFrame(step);
            });
          }),
      );
      await page.keyboard.press('Space');
      combatFrameStats = await frameMeasurePromise;
      if (!combatFrameStats || combatFrameStats.maxMs > 1000) {
        errors.push(`Combat frame stall detected: maxMs=${combatFrameStats?.maxMs ?? 'none'}`);
      }
      combatChecked = true;
    }
  }
}

const report = {
  url,
  pixiState,
  layoutChecks,
  tabChecks,
  combatChecked,
  combatFrameStats,
  failedRequests,
  errors,
  passed: errors.length === 0 && failedRequests.length === 0,
};

console.log(JSON.stringify(report, null, 2));
if (!report.passed) {
  process.exitCode = 1;
}
} finally {
  await browser.close().catch(() => {});
  if (previewServer && !previewServer.killed) {
    previewServer.kill();
  }
}
