import { useEffect, useRef } from 'react';
import { useModalFocusTrap } from './Modal';

interface SummonCanvasVfxProps {
  maxRarity: number;
  reducedMotion: boolean;
  onSkip: () => void;
  onReady?: () => void;
}

interface SparkSeed {
  angle: number;
  speed: number;
  len: number;
  width: number;
  delay: number;
}

interface RaySeed {
  angle: number;
  width: number;
  length: number;
}

const SPARKS: readonly SparkSeed[] = Array.from({ length: 28 }, (_, i) => {
  const frac = i / 28;
  const jitter = ((i * 73) % 19) / 19;
  return {
    angle: frac * Math.PI * 2 + (jitter - 0.5) * 0.22,
    speed: 140 + ((i * 37) % 11) * 18,
    len: 10 + ((i * 29) % 7) * 4,
    width: 1.4 + ((i * 13) % 4) * 0.45,
    delay: ((i * 17) % 5) * 0.014,
  };
});

const RAYS: readonly RaySeed[] = Array.from({ length: 10 }, (_, i) => ({
  angle: (i / 10) * Math.PI * 2 + ((i % 2) * 0.14),
  width: 0.045 + (i % 3) * 0.022,
  length: 220 + (i % 4) * 45,
}));

function drawDiamondStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.quadraticCurveTo(rx * 0.18, -ry * 0.18, rx, 0);
  ctx.quadraticCurveTo(rx * 0.18, ry * 0.18, 0, ry);
  ctx.quadraticCurveTo(-rx * 0.18, ry * 0.18, -rx, 0);
  ctx.quadraticCurveTo(-rx * 0.18, -ry * 0.18, 0, -ry);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTaperedSlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  reach: number,
  curve: number,
  thickness: number,
  progress: number,
  accent: string,
): void {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0 || p >= 1) return;

  const alpha = p < 0.22 ? p / 0.22 : Math.pow(1 - (p - 0.22) / 0.78, 1.5);
  const halfLen = reach * (0.35 + 0.65 * (1 - Math.pow(1 - Math.min(1, p * 2.1), 3)));
  const th = thickness * (p < 0.28 ? 1 : 1 - (p - 0.28) * 0.85);

  const traceArc = (w: number) => {
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.quadraticCurveTo(0, -curve - w, halfLen, 0);
    ctx.quadraticCurveTo(0, -curve + w, -halfLen, 0);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Outer accent pass (no shadowBlur for 60fps mobile)
  ctx.globalAlpha = 0.34 * alpha;
  ctx.fillStyle = accent;
  traceArc(th * 1.9);
  ctx.fill();

  // White-hot core blade
  ctx.globalAlpha = 0.96 * alpha;
  ctx.fillStyle = '#ffffff';
  traceArc(th * 0.72);
  ctx.fill();

  ctx.restore();
}

export function SummonCanvasVfx({ maxRarity, reducedMotion, onSkip, onReady }: SummonCanvasVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  useModalFocusTrap(dialogRef, true, { onClose: onSkip, closeOnEscape: true });

  useEffect(() => {
    readyRef.current?.();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette =
      maxRarity >= 5
        ? { main: '#f4c542', soft: '#fef08a', trail: '#fbbf24', tag: 'MYTHIC CONVERGENCE' }
        : maxRarity === 4
          ? { main: '#a78bfa', soft: '#ddd6fe', trail: '#8b5cf6', tag: 'EPIC CONVERGENCE' }
          : { main: '#38bdf8', soft: '#bae6fd', trail: '#0284c7', tag: 'ASTRAL SUMMON' };

    const durationMs = reducedMotion ? 160 : maxRarity >= 4 ? 1020 : 880;
    const startTime = performance.now();
    let rafId = 0;

    // Measure once + track via ResizeObserver to avoid 60fps forced layout reflows and support HiDPI displays
    let logicalW = 390;
    let logicalH = 693;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      logicalW = Math.max(320, Math.round(canvas.clientWidth || rect.width || 390));
      logicalH = Math.max(480, Math.round(canvas.clientHeight || rect.height || 693));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(logicalW * dpr);
      const targetH = Math.round(logicalH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    syncCanvasSize();
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
    resizeObserver?.observe(canvas);

    const renderFrame = (now: number) => {
      const w = logicalW;
      const h = logicalH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const rawT = Math.min(1, Math.max(0, (now - startTime) / durationMs));
      const cx = w * 0.5;
      const cy = h * 0.46;

      ctx.clearRect(0, 0, w, h);

      // Subtle atmospheric backdrop tint (no giant circle outlines)
      ctx.globalAlpha = rawT < 0.75 ? 1 : 1 - (rawT - 0.75) / 0.25;
      ctx.fillStyle = 'rgba(5, 8, 15, 0.92)';
      ctx.fillRect(0, 0, w, h);

      if (reducedMotion) {
        ctx.globalAlpha = 1 - rawT * 0.7;
        ctx.fillStyle = palette.main;
        drawDiamondStar(ctx, cx, cy, 42, 42, 0);
        if (rawT < 1) rafId = requestAnimationFrame(renderFrame);
        return;
      }

      // Micro camera shake during shatter (0.34 .. 0.58)
      let shakeX = 0;
      let shakeY = 0;
      if (rawT >= 0.34 && rawT <= 0.58) {
        const st = 1 - (rawT - 0.34) / 0.24;
        const amp = (maxRarity >= 5 ? 6 : 4) * st * st;
        shakeX = Math.sin(rawT * 190) * amp;
        shakeY = Math.cos(rawT * 230) * amp;
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // PHASE 1: Comet Prism Descent + Tapered Ribbon Trail (t: 0.00 -> 0.36)
      if (rawT <= 0.42) {
        const pFall = Math.min(1, rawT / 0.34);
        const easeIn = pFall * pFall * (0.4 + 0.6 * pFall);
        const sx = w * 0.82;
        const sy = h * 0.08;
        const mx = sx + (cx - sx) * easeIn;
        const my = sy + (cy - sy) * easeIn;
        const fadeTail = rawT > 0.34 ? 1 - (rawT - 0.34) / 0.08 : 1;

        // Tapered comet trail
        const tailLen = 0.26;
        const tTail = Math.max(0, easeIn - tailLen);
        const tx = sx + (cx - sx) * tTail;
        const ty = sy + (cy - sy) * tTail;
        const dx = mx - tx;
        const dy = my - ty;
        const norm = Math.hypot(dx, dy) || 1;
        const px = (-dy / norm) * 7 * fadeTail;
        const py = (dx / norm) * 7 * fadeTail;

        const grad = ctx.createLinearGradient(tx, ty, mx, my);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.6, palette.trail);
        grad.addColorStop(1, '#ffffff');

        ctx.globalAlpha = 0.9 * fadeTail;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(mx + px, my + py);
        ctx.lineTo(mx - px, my - py);
        ctx.closePath();
        ctx.fill();

        // Anticipation compression right at contact
        const squash = rawT > 0.3 ? 1 - (rawT - 0.3) * 2.5 : 1;
        const r = Math.max(6, (10 + pFall * 10) * squash);
        ctx.globalAlpha = 0.45 * fadeTail;
        ctx.fillStyle = palette.main;
        drawDiamondStar(ctx, mx, my, r * 1.9, r * 1.9, Math.PI * 0.25);

        ctx.globalAlpha = 0.98 * fadeTail;
        ctx.fillStyle = '#ffffff';
        drawDiamondStar(ctx, mx, my, r, r, 0);
      }

      // PHASE 2 & 3: Impact Burst, God-Rays, Cross Crescent Slashes & Sparks (t: 0.33 -> 1.00)
      if (rawT >= 0.33) {
        const pBurst = (rawT - 0.33) / 0.67;
        const easeOut = 1 - Math.pow(1 - pBurst, 3);
        const rayAlpha = pBurst < 0.14 ? pBurst / 0.14 : Math.pow(1 - (pBurst - 0.14) / 0.86, 1.4);

        // Conical radial light rays (single shared radial gradient per frame, no flat circle stroke!)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(easeOut * 0.18);
        const maxRayLen = 355 * (0.45 + 0.75 * easeOut);
        const rayGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, maxRayLen);
        rayGrad.addColorStop(0, '#ffffff');
        rayGrad.addColorStop(0.28, palette.main);
        rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.36 * rayAlpha;
        ctx.fillStyle = rayGrad;
        for (let i = 0; i < RAYS.length; i++) {
          const ray = RAYS[i];
          const len = ray.length * (0.45 + 0.75 * easeOut);
          const halfAng = ray.width * (0.65 + 0.35 * (1 - pBurst));
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ray.angle - halfAng) * len, Math.sin(ray.angle - halfAng) * len);
          ctx.lineTo(Math.cos(ray.angle + halfAng) * len, Math.sin(ray.angle + halfAng) * len);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Sharp starburst core flash
        if (pBurst < 0.55) {
          const cf = 1 - pBurst / 0.55;
          const starSize = 18 + easeOut * (maxRarity >= 5 ? 78 : 54);
          ctx.globalAlpha = 0.42 * cf;
          ctx.fillStyle = palette.main;
          drawDiamondStar(ctx, cx, cy, starSize * 1.45, starSize * 0.65, 0);
          ctx.globalAlpha = 0.95 * cf;
          ctx.fillStyle = '#ffffff';
          drawDiamondStar(ctx, cx, cy, starSize, starSize * 0.34, 0);
        }

        // Twin anime crescent slash arcs tearing open the portal
        drawTaperedSlash(ctx, cx, cy, -0.58, 178, 36, 11, pBurst * 1.35, palette.main);
        drawTaperedSlash(ctx, cx, cy, 0.72, 164, -30, 9.5, (pBurst - 0.06) * 1.35, palette.soft);

        // Directional velocity-aligned sparks
        for (let i = 0; i < SPARKS.length; i++) {
          const sp = SPARKS[i];
          const st = Math.max(0, (pBurst - sp.delay) / (1 - sp.delay));
          if (st <= 0 || st >= 1) continue;
          const move = 1 - Math.pow(1 - st, 2.6);
          const dist = 12 + sp.speed * move;
          const sx = cx + Math.cos(sp.angle) * dist;
          const sy = cy + Math.sin(sp.angle) * dist;
          const stretch = sp.len * (1 - st * 0.6);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(sp.angle);
          ctx.globalAlpha = (1 - st) * 0.92;
          ctx.fillStyle = i % 3 === 0 ? '#ffffff' : palette.main;
          ctx.beginPath();
          ctx.moveTo(-stretch * 0.5, 0);
          ctx.lineTo(0, -sp.width);
          ctx.lineTo(stretch * 0.5, 0);
          ctx.lineTo(0, sp.width);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();

      if (rawT < 1) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [maxRarity, reducedMotion]);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Summoning Animation"
      data-modal-dialog="gacha-summon"
      className="pointer-events-auto absolute inset-0 z-50 overflow-hidden outline-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <button
        type="button"
        aria-label="Skip summon animation"
        onClick={onSkip}
        className="ctr-font-mono absolute inset-0 flex cursor-pointer items-end justify-center bg-transparent pb-8 text-[10.5px] font-bold tracking-[0.2em] uppercase text-slate-300"
      >
        TAP TO SKIP
      </button>
    </div>
  );
}
