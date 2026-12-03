import { useEffect, useRef, useState } from 'react';
import { ART_MANIFEST, artUrl, chibiAttackUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import type { TowerRunState } from '../../game/GameTypes';
import { soundFx } from '../../game/SoundFx';
import type { GameController } from '../GameStore';
import { CutsceneVideoOverlay } from './CutsceneVideoOverlay';
import { useModalFocusTrap } from './Modal';
import { SlantedButton, SlantedPlate } from './SlantedPlate';

interface EndingCutsceneModalProps {
  run: TowerRunState;
  endingCutsceneStep: number;
  reducedMotion: boolean;
  reduceFlashes?: boolean;
  controller: GameController;
}

interface ShardSeed {
  angle: number;
  speed: number;
  w: number;
  h: number;
  spin: number;
  color: string;
}

interface EmberSeed {
  xFrac: number;
  yOffset: number;
  speed: number;
  size: number;
  drift: number;
  color: string;
}

interface RaySeed {
  angle: number;
  width: number;
  length: number;
}

const SHARDS: readonly ShardSeed[] = Array.from({ length: 26 }, (_, i) => {
  const frac = i / 26;
  const jitter = ((i * 53) % 17) / 17;
  const palette = ['#f3e600', '#00e5ff', '#ff1e6e', '#ffffff'];
  return {
    angle: frac * Math.PI * 2 + (jitter - 0.5) * 0.25,
    speed: 130 + ((i * 41) % 11) * 24,
    w: 7 + ((i * 19) % 5) * 3.2,
    h: 4 + ((i * 13) % 4) * 2.1,
    spin: (i % 2 === 0 ? 1 : -1) * (3 + ((i * 29) % 7)),
    color: palette[i % palette.length],
  };
});

const EMBERS: readonly EmberSeed[] = Array.from({ length: 30 }, (_, i) => ({
  xFrac: ((i * 37 + 11) % 100) / 100,
  yOffset: ((i * 61) % 100) / 100,
  speed: 0.14 + ((i * 19) % 7) * 0.032,
  size: 1.8 + ((i * 13) % 4) * 0.9,
  drift: ((i % 2 === 0 ? 1 : -1) * (8 + ((i * 23) % 12))),
  color: i % 3 === 0 ? '#f3e600' : i % 3 === 1 ? '#00e5ff' : '#ff1e6e',
}));

const RAYS: readonly RaySeed[] = Array.from({ length: 12 }, (_, i) => ({
  angle: (i / 12) * Math.PI * 2 + (i % 2) * 0.1,
  width: 0.04 + (i % 3) * 0.02,
  length: 340 + (i % 4) * 55,
}));

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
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

  const alpha = p < 0.2 ? p / 0.2 : Math.pow(1 - (p - 0.2) / 0.8, 1.45);
  const halfLen = reach * (0.28 + 0.72 * easeOutCubic(Math.min(1, p * 2.2)));
  const th = thickness * (p < 0.26 ? 1 : 1 - (p - 0.26) * 0.84);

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

  ctx.globalAlpha = 0.36 * alpha;
  ctx.fillStyle = accent;
  traceArc(th * 2.1);
  ctx.fill();

  ctx.globalAlpha = 0.96 * alpha;
  ctx.fillStyle = '#ffffff';
  traceArc(th * 0.78);
  ctx.fill();

  ctx.restore();
}

function drawSlantedBanner(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
): void {
  const slant = Math.round(h * 0.22);
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  ctx.save();
  // Hard comic drop shadow
  ctx.beginPath();
  ctx.moveTo(x0 + slant + 4, y0 + 4);
  ctx.lineTo(x0 + w + 4, y0 + 4);
  ctx.lineTo(x0 + w - slant + 4, y0 + h + 4);
  ctx.lineTo(x0 + 4, y0 + h + 4);
  ctx.closePath();
  ctx.fillStyle = '#050608';
  ctx.fill();

  // Main slanted plate
  ctx.beginPath();
  ctx.moveTo(x0 + slant, y0);
  ctx.lineTo(x0 + w, y0);
  ctx.lineTo(x0 + w - slant, y0 + h);
  ctx.lineTo(x0, y0 + h);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function drawSpriteContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
): void {
  if (!img || !img.complete || img.naturalWidth === 0) return;
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, cx - dw / 2, bottomY - dh, dw, dh);
}

/**
 * 5.4-second 60fps HiDPI Canvas 2D Anime Ending Movie:
 *  - Act I  (0.00–1.25s): The Sovereign Seal fractures under rising spirit pressure
 *  - Act II (1.25–2.55s): Triple Chibi anime cut-ins + colossal golden finishing slash + 26-shard shatter
 *  - Act III(2.55–4.25s): Summit sunrise + 3-Chibi victory landing + "TOWER CONQUERED" comic slam
 *  - Act IV (4.25–5.40s): Nightmare ×10 rift pulse + smooth fade into the 3-Act Interactive Epilogue
 */
function EndingCinematicCanvas({
  run,
  reducedMotion,
  reduceFlashes = false,
  onComplete,
  onReady,
}: {
  run: TowerRunState;
  reducedMotion: boolean;
  reduceFlashes?: boolean;
  onComplete: () => void;
  onReady?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  useModalFocusTrap(dialogRef, true, { onClose: () => onCompleteRef.current(), closeOnEscape: true });

  useEffect(() => {
    onReadyRef.current?.();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const leadSlot = run.slots[0];
    const ally1Slot = run.slots[1] ?? leadSlot;
    const ally2Slot = run.slots[2] ?? leadSlot;
    const leadDef = getChibiById(leadSlot.chibiId);

    const loadImg = (src: string): HTMLImageElement => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      return img;
    };

    const leadIdle = loadImg(chibiIdleUrl(leadSlot.chibiId));
    const leadAtk = loadImg(chibiAttackUrl(leadSlot.chibiId));
    const ally1Idle = loadImg(chibiIdleUrl(ally1Slot.chibiId));
    const ally1Atk = loadImg(chibiAttackUrl(ally1Slot.chibiId));
    const ally2Idle = loadImg(chibiIdleUrl(ally2Slot.chibiId));
    const ally2Atk = loadImg(chibiAttackUrl(ally2Slot.chibiId));

    const durationMs = reducedMotion ? 900 : 5400;
    const startTime = performance.now();
    let rafId = 0;
    let finished = false;

    const firedSfx = {
      charge: false,
      cut1: false,
      cut2: false,
      shatter: false,
      victory: false,
    };

    let logicalW = 390;
    let logicalH = 693;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      logicalW = Math.max(320, Math.round(canvas.clientWidth || rect.width || 390));
      logicalH = Math.max(480, Math.round(canvas.clientHeight || rect.height || 693));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(logicalW * dpr);
      const th = Math.round(logicalH * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(canvas);

    const render = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, Math.max(0, elapsed / durationMs));
      const sec = elapsed / 1000;
      const w = logicalW;
      const h = logicalH;
      const cx = w * 0.5;
      const cy = h * 0.46;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Reduced-motion condensed celebratory banner
      if (reducedMotion) {
        ctx.fillStyle = '#070910';
        ctx.fillRect(0, 0, w, h);
        const a = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2;
        ctx.globalAlpha = a;
        drawSpriteContain(ctx, leadIdle, cx, cy + 75, 165, 165);
        drawSlantedBanner(ctx, cx, cy - 115, 290, 44, '#f3e600', '#070709');
        ctx.fillStyle = '#070709';
        ctx.font = 'italic 900 22px Kanit, Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TOWER CONQUERED', cx, cy - 114);
        ctx.globalAlpha = 1;
        if (t >= 1) {
          if (!finished) {
            finished = true;
            onCompleteRef.current();
          }
          return;
        }
        rafId = requestAnimationFrame(render);
        return;
      }

      // Synchronized SFX choreography
      if (!firedSfx.charge && sec >= 0.12) {
        firedSfx.charge = true;
        soundFx.playComboMilestone(4);
      }
      if (!firedSfx.cut1 && sec >= 1.28) {
        firedSfx.cut1 = true;
        soundFx.playSwitch();
      }
      if (!firedSfx.cut2 && sec >= 1.54) {
        firedSfx.cut2 = true;
        soundFx.playSwitch();
      }
      if (!firedSfx.shatter && sec >= 1.94) {
        firedSfx.shatter = true;
        soundFx.playCrossCombo();
      }
      if (!firedSfx.victory && sec >= 2.68) {
        firedSfx.victory = true;
        soundFx.playVictory();
      }

      // Camera shake (shatter @ 1.94..2.45s + title slam @ 2.85..3.08s)
      let shakeX = 0;
      let shakeY = 0;
      if (sec >= 1.94 && sec <= 2.45) {
        const s = 1 - (sec - 1.94) / 0.51;
        const amp = 9 * s * s;
        shakeX = Math.sin(sec * 165) * amp;
        shakeY = Math.cos(sec * 205) * amp;
      } else if (sec >= 2.85 && sec <= 3.08) {
        const s = 1 - (sec - 2.85) / 0.23;
        const amp = 4.5 * s * s;
        shakeX = Math.sin(sec * 190) * amp;
        shakeY = Math.cos(sec * 220) * amp;
      }

      // ── Backdrop Gradient (shifts from midnight void to summit sunrise after shatter) ──
      const dawnBlend = sec < 2.15 ? 0 : easeOutCubic((sec - 2.15) / 0.9);
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      if (dawnBlend < 0.05) {
        bgGrad.addColorStop(0, '#05070f');
        bgGrad.addColorStop(0.55, '#0c1022');
        bgGrad.addColorStop(1, '#14091b');
      } else {
        bgGrad.addColorStop(0, '#090d1c');
        bgGrad.addColorStop(0.5, '#13223b');
        bgGrad.addColorStop(0.82, '#2b1936');
        bgGrad.addColorStop(1, '#08090e');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // ── Rising Ambient Embers across all acts ──
      for (const e of EMBERS) {
        const py = ((1 - ((e.yOffset + sec * e.speed) % 1)) * h);
        const px = e.xFrac * w + Math.sin(sec * 2.5 + e.yOffset * 12) * e.drift;
        ctx.globalAlpha = dawnBlend > 0.3 ? 0.65 : 0.4;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(px, py, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // ═══════════════════════════════════════════════════════════════
      // ACT I (0.00 – 1.98s): THE SOVEREIGN SEAL OVERLOADING
      // ═══════════════════════════════════════════════════════════════
      if (sec < 2.02) {
        const pressure = Math.min(1, sec / 1.9);
        const pulse = 1 + Math.sin(sec * (8 + pressure * 24)) * (0.03 + pressure * 0.05);
        const sealRadius = 74 * pulse;

        // Subtle radial core glow
        const coreGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, sealRadius * 1.9);
        coreGlow.addColorStop(0, 'rgba(255, 30, 110, 0.55)');
        coreGlow.addColorStop(0.45, 'rgba(0, 229, 255, 0.22)');
        coreGlow.addColorStop(1, 'rgba(5, 7, 15, 0)');
        ctx.fillStyle = coreGlow;
        ctx.fillRect(cx - sealRadius * 2, cy - sealRadius * 2, sealRadius * 4, sealRadius * 4);

        // Rotating outer geometric seal ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sec * (0.8 + pressure * 2.6));
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * sealRadius;
          const y = Math.sin(a) * sealRadius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // Counter-rotating inner crimson triangle lock
        ctx.rotate(-sec * (1.8 + pressure * 4.5));
        ctx.strokeStyle = '#ff1e6e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 3; i += 1) {
          const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(a) * (sealRadius * 0.72);
          const y = Math.sin(a) * (sealRadius * 0.72);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // Central Sovereign prism core
        ctx.fillStyle = pressure > 0.75 ? '#ffffff' : '#f3e600';
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(18, 0);
        ctx.lineTo(0, 24);
        ctx.lineTo(-18, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Jagged fracture lightning cracks building from 0.45s -> 1.95s
        if (sec > 0.45) {
          const crackP = Math.min(1, (sec - 0.45) / 1.4);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.strokeStyle = '#f3e600';
          ctx.lineWidth = 2 + crackP * 1.5;
          for (let i = 0; i < 5; i += 1) {
            const ang = i * 1.25 + 0.35;
            const len = (26 + crackP * 95) * (i % 2 === 0 ? 1 : 0.78);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(ang - 0.14) * len * 0.5, Math.sin(ang - 0.14) * len * 0.5);
            ctx.lineTo(Math.cos(ang + 0.08) * len, Math.sin(ang + 0.08) * len);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Act I tension subtitle
        if (sec < 1.28) {
          const tagAlpha = Math.min(1, sec / 0.35) * (sec > 1.05 ? 1 - (sec - 1.05) / 0.23 : 1);
          ctx.globalAlpha = Math.max(0, tagAlpha);
          ctx.fillStyle = '#00e5ff';
          ctx.font = '800 10.5px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('SECTOR XII · FLOOR B120F // SOVEREIGN SEAL CRITICAL', cx, cy + 128);
          ctx.globalAlpha = 1;
        }
      }

      // ═══════════════════════════════════════════════════════════════
      // ACT II (1.25 – 2.55s): TRIPLE CHIBI ANIME CUT-INS + FINISHING SLASH
      // ═══════════════════════════════════════════════════════════════
      const drawCutIn = (
        startS: number,
        endS: number,
        bandY: number,
        bandH: number,
        color: string,
        fromRight: boolean,
        img: HTMLImageElement,
        label: string,
      ) => {
        if (sec < startS || sec > endS) return;
        const local = (sec - startS) / (endS - startS);
        const enter = easeOutCubic(Math.min(1, local / 0.28));
        const exit = local > 0.78 ? 1 - (local - 0.78) / 0.22 : 1;
        const slideOffset = (1 - enter) * (fromRight ? w : -w);

        ctx.save();
        ctx.globalAlpha = Math.max(0, exit);
        ctx.translate(slideOffset, 0);

        // Diagonal Persona-style speed ribbon
        ctx.beginPath();
        ctx.moveTo(-20, bandY - bandH * 0.5 + 12);
        ctx.lineTo(w + 20, bandY - bandH * 0.5 - 12);
        ctx.lineTo(w + 20, bandY + bandH * 0.5 - 12);
        ctx.lineTo(-20, bandY + bandH * 0.5 + 12);
        ctx.closePath();
        ctx.fillStyle = '#070910';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = color;
        ctx.stroke();

        // Inner neon accent bar
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.22 * exit;
        ctx.fill();
        ctx.globalAlpha = Math.max(0, exit);

        // Chibi attack sprite inside the cut-in strip
        const spriteX = fromRight ? w * 0.7 : w * 0.3;
        drawSpriteContain(ctx, img.complete && img.naturalWidth > 0 ? img : leadIdle, spriteX, bandY + bandH * 0.48, 128, 128);

        // Comic callout label
        ctx.fillStyle = color;
        ctx.font = 'italic 900 18px Kanit, Impact, sans-serif';
        ctx.textAlign = fromRight ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, fromRight ? 24 : w - 24, bandY);
        ctx.restore();
      };

      drawCutIn(1.26, 1.94, h * 0.27, 82, '#00e5ff', false, ally1Atk.naturalWidth ? ally1Atk : ally1Idle, 'SYNC BREAK!');
      drawCutIn(1.52, 1.98, h * 0.67, 82, '#ff1e6e', true, ally2Atk.naturalWidth ? ally2Atk : ally2Idle, 'FULL OVERDRIVE!');
      drawCutIn(1.74, 2.08, h * 0.47, 106, '#f3e600', false, leadAtk.naturalWidth ? leadAtk : leadIdle, `${leadDef.name.toUpperCase()}!`);

      // 1.94s: Colossal Golden Finishing Slash + Shockwave + 26-Shard Explosion
      if (sec >= 1.94 && sec <= 2.95) {
        const sp = (sec - 1.94) / 0.55;
        if (sp < 1) {
          drawTaperedSlash(ctx, cx, cy, -0.58, w * 0.72, 34, 22, sp, '#f3e600');
          drawTaperedSlash(ctx, cx, cy, 0.44, w * 0.56, -24, 14, Math.max(0, sp - 0.08) / 0.92, '#00e5ff');
        }

        // Expanding shockwave ring
        const rp = Math.min(1, (sec - 1.94) / 0.68);
        const radius = 22 + easeOutCubic(rp) * 280;
        ctx.save();
        ctx.globalAlpha = (1 - rp) * 0.85;
        ctx.strokeStyle = '#f3e600';
        ctx.lineWidth = Math.max(1.5, 10 * (1 - rp));
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 26 Shattering Seal Shards
        const shardT = Math.min(1, (sec - 1.94) / 0.98);
        for (const sh of SHARDS) {
          const dist = easeOutCubic(shardT) * sh.speed * 1.45;
          const sx = cx + Math.cos(sh.angle) * dist;
          const sy = cy + Math.sin(sh.angle) * dist + shardT * shardT * 42;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(sh.angle + shardT * sh.spin);
          ctx.globalAlpha = Math.max(0, 1 - shardT * 1.05);
          ctx.fillStyle = sh.color;
          ctx.beginPath();
          ctx.moveTo(-sh.w / 2, 0);
          ctx.lineTo(0, -sh.h / 2);
          ctx.lineTo(sh.w / 2, 0);
          ctx.lineTo(0, sh.h / 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // Brief crisp impact flash right on shatter (suppressed under reducedMotion / reduceFlashes)
      if (!reducedMotion && !reduceFlashes && sec >= 1.94 && sec <= 2.22) {
        const fp = 1 - (sec - 1.94) / 0.28;
        ctx.fillStyle = `rgba(255, 252, 230, ${0.52 * fp * fp})`;
        ctx.fillRect(-12, -12, w + 24, h + 24);
      }

      // ═══════════════════════════════════════════════════════════════
      // ACT III & IV (2.30 – 5.40s): SUMMIT SUNRISE + SQUAD LANDING + TITLE SLAM
      // ═══════════════════════════════════════════════════════════════
      if (sec >= 2.28) {
        const act3T = sec - 2.28;
        const sunriseAlpha = Math.min(1, act3T / 0.55);

        // Rotating golden Neo-Shibuya sunrise beams behind the squad
        ctx.save();
        ctx.translate(cx, h * 0.56);
        ctx.rotate(sec * 0.14);
        for (const ray of RAYS) {
          ctx.globalAlpha = 0.085 * sunriseAlpha;
          ctx.fillStyle = '#f3e600';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, ray.length, ray.angle - ray.width, ray.angle + ray.width);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Glowing summit horizon platform
        const floorY = h * 0.69;
        const platGrad = ctx.createRadialGradient(cx, floorY, 12, cx, floorY, 175);
        platGrad.addColorStop(0, `rgba(0, 229, 255, ${0.34 * sunriseAlpha})`);
        platGrad.addColorStop(0.6, `rgba(243, 230, 0, ${0.14 * sunriseAlpha})`);
        platGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = platGrad;
        ctx.beginPath();
        ctx.ellipse(cx, floorY, 175, 34, 0, 0, Math.PI * 2);
        ctx.fill();

        // Neon floor horizon line
        ctx.save();
        ctx.globalAlpha = 0.7 * sunriseAlpha;
        ctx.strokeStyle = '#f3e600';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.12, floorY);
        ctx.lineTo(w * 0.88, floorY);
        ctx.stroke();
        ctx.restore();

        // Squad victory drop-in (Ally 1 left, Ally 2 right, LEAD front-center with hero hover)
        const allyDrop = easeOutBack(Math.min(1, Math.max(0, (act3T - 0.16) / 0.52)));
        const leadDrop = easeOutBack(Math.min(1, Math.max(0, (act3T - 0.05) / 0.52)));
        const breathe = Math.sin(sec * 3.4) * 2.5;

        // Flanking Allies
        if (act3T >= 0.14) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, (act3T - 0.14) / 0.22);
          const ay = floorY - 8 - (1 - allyDrop) * 140 + breathe * 0.6;
          drawSpriteContain(ctx, ally1Idle, cx - 102, ay, 118, 118);
          drawSpriteContain(ctx, ally2Idle, cx + 102, ay, 118, 118);
          ctx.restore();
        }

        // Center Lead Hero
        if (act3T >= 0.04) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, (act3T - 0.04) / 0.22);
          const ly = floorY + 10 - (1 - leadDrop) * 165 + breathe;
          // Hero spotlight aura
          const heroAura = ctx.createRadialGradient(cx, ly - 70, 8, cx, ly - 70, 96);
          heroAura.addColorStop(0, 'rgba(243, 230, 0, 0.32)');
          heroAura.addColorStop(1, 'rgba(243, 230, 0, 0)');
          ctx.fillStyle = heroAura;
          ctx.fillRect(cx - 100, ly - 170, 200, 190);
          drawSpriteContain(ctx, leadIdle, cx, ly, 162, 162);
          ctx.restore();
        }

        // 2.82s: Giant Comic Title Slam ("TOWER CONQUERED")
        if (sec >= 2.8) {
          const titleP = easeOutBack(Math.min(1, (sec - 2.8) / 0.36));
          const titleScale = 1.45 - 0.45 * titleP;
          const titleAlpha = Math.min(1, (sec - 2.8) / 0.16);
          ctx.save();
          ctx.translate(cx, h * 0.22);
          ctx.scale(titleScale, titleScale);
          ctx.globalAlpha = titleAlpha;

          drawSlantedBanner(ctx, 0, 0, 312, 48, '#f3e600', '#070709');
          ctx.fillStyle = '#070709';
          ctx.font = 'italic 900 24px Kanit, Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('TOWER CONQUERED', 0, 1);

          // Subtitle strip
          drawSlantedBanner(ctx, 0, 38, 250, 24, '#0b0f19', '#00e5ff');
          ctx.fillStyle = '#00e5ff';
          ctx.font = '800 10.5px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText('FLOOR B120F · ALL 12 SECTORS CLEARED', 0, 39);
          ctx.restore();
        }

        // 3.95s: Nightmare ×10 Teaser Pulse Pill at Bottom
        if (sec >= 3.95) {
          const nmAlpha = Math.min(1, (sec - 3.95) / 0.3);
          const nmPulse = 1 + Math.sin((sec - 3.95) * 9) * 0.03;
          ctx.save();
          ctx.translate(cx, h * 0.8);
          ctx.scale(nmPulse, nmPulse);
          ctx.globalAlpha = nmAlpha;
          drawSlantedBanner(ctx, 0, 0, 276, 30, '#2a0814', '#ff1e6e');
          ctx.fillStyle = '#ff6b9d';
          ctx.font = 'italic 900 12.5px Kanit, Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('NIGHTMARE TOWER ×10 UNLOCKED', 0, 1);
          ctx.restore();
        }
      }

      ctx.restore();

      // ── Cinematic Letterbox Bars (top & bottom) ──
      const barEnter = easeOutCubic(Math.min(1, sec / 0.38));
      const barH = Math.round(44 * barEnter);
      ctx.fillStyle = '#040508';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      // Thin cinematic progress bar along the bottom letterbox edge
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(16, h - 10, w - 32, 3);
      ctx.fillStyle = '#f3e600';
      ctx.fillRect(16, h - 10, (w - 32) * t, 3);

      // Smooth fade-out into Stage 2 Epilogue during final 0.45s
      if (sec >= 4.95) {
        const outP = Math.min(1, (sec - 4.95) / 0.45);
        ctx.fillStyle = `rgba(6, 8, 14, ${outP * 0.88})`;
        ctx.fillRect(0, 0, w, h);
      }

      if (t >= 1) {
        if (!finished) {
          finished = true;
          onCompleteRef.current();
        }
        return;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [run, reducedMotion, reduceFlashes]);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Tower Conquered Ending Cinematic"
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#05070e] outline-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="pointer-events-auto absolute top-3 right-3 z-50">
        <SlantedButton
          variant="dark"
          strokeColor="#f3e600"
          onClick={onComplete}
          className="h-[26px] px-3"
        >
          <span className="ctr-font-mono text-[9px] font-black tracking-[0.14em] text-[#f3e600] uppercase">
            SKIP CINEMATIC ›
          </span>
        </SlantedButton>
      </div>
    </div>
  );
}

export function EndingCutsceneModal({
  run,
  endingCutsceneStep,
  reducedMotion,
  reduceFlashes = false,
  controller,
}: EndingCutsceneModalProps) {
  const [playingMovie, setPlayingMovie] = useState(true);
  const [movieKey, setMovieKey] = useState(0);
  const [useCanvasFallback, setUseCanvasFallback] = useState(false);
  const prevDifficultyRef = useRef(run.difficulty);
  const victoryPlayedRef = useRef(false);

  const isNightmare = run.difficulty === 'nightmare';

  useEffect(() => {
    if (prevDifficultyRef.current === run.difficulty) return;
    prevDifficultyRef.current = run.difficulty;
    victoryPlayedRef.current = false;
    setPlayingMovie(true);
    setUseCanvasFallback(false);
  }, [run.difficulty]);

  const handleMovieReady = () => {
    controller.markSummonCutsceneReady();
    if (!victoryPlayedRef.current && !reducedMotion && !useCanvasFallback) {
      victoryPlayedRef.current = true;
      soundFx.playVictory(0.15);
    }
  };

  if (playingMovie) {
    if (!useCanvasFallback && !reducedMotion) {
      return (
        <CutsceneVideoOverlay
          key={`${run.difficulty}-${movieKey}`}
          videoId={isNightmare ? 'tower-ending-nightmare' : 'tower-ending-b120'}
          label={isNightmare ? 'NIGHTMARE B120F · CONQUERED!' : 'MEGATOWER B120F · CONQUERED!'}
          reducedMotion={reducedMotion}
          zClass="z-50"
          watchdogMs={14000}
          onReady={handleMovieReady}
          onComplete={() => setPlayingMovie(false)}
          onFallback={() => setUseCanvasFallback(true)}
        />
      );
    }

    return (
      <EndingCinematicCanvas
        key={movieKey}
        run={run}
        reducedMotion={reducedMotion}
        reduceFlashes={reduceFlashes}
        onReady={handleMovieReady}
        onComplete={() => setPlayingMovie(false)}
      />
    );
  }

  const nextCycleNum = (run.ascensionCycle ?? 0) + 2;
  const leadDef = getChibiById(run.slots[0].chibiId);
  const goldFmt = run.earnedGold.toLocaleString('en-US');
  const gemsFmt = run.earnedGems.toLocaleString('en-US');

  const slides = [
    {
      stepLabel: '01 / 03',
      badge: 'FLOOR B120F CLEARED',
      channel: 'TOWER CORE OVERRIDE',
      title: 'The Sovereign Seal Shatters',
      body: `Twelve chapters. Twelve guardians. Every chain binding the Tower has finally snapped beneath ${leadDef.name}'s squad — and the summit sky is yours.`,
      highlights: [
        { label: '12 / 12 SECTORS CLEARED', tone: 'sky' as const },
        { label: `LEAD: ${leadDef.name.toUpperCase()}`, tone: 'goldOutline' as const },
      ],
    },
    {
      stepLabel: '02 / 03',
      badge: 'TOWER CONQUERED',
      channel: 'VICTORY BROADCAST',
      title: 'Nightmare Mode Unlocked!',
      body: `Your squad felled ${run.defeatedBosses} Bosses on the ascent to B120F, seizing +${goldFmt} Gold and +${gemsFmt} Gems. Your triumph echoed down the spire — Nightmare Tower (5.5× HP · 1.9× ATK · ×2 Rewards) is now open!`,
      highlights: [
        { label: 'NIGHTMARE UNLOCKED', tone: 'crimson' as const },
        { label: '×2 GOLD & GEMS', tone: 'goldOutline' as const },
      ],
    },
    {
      stepLabel: '03 / 03',
      badge: 'ENDLESS SINGULARITY',
      channel: 'ASCENSION GATE',
      title: 'The Infinite Spire Calls',
      body: `Beyond the shattered crown lies the Endless Singularity. Extract now to cement your B120F legend — or draft a stackable Ascension Modifier and push into Cycle ${nextCycleNum} (B121F+).`,
      highlights: [
        { label: `CYCLE ${nextCycleNum} READY`, tone: 'violet' as const },
        { label: 'B121F+ ENDLESS SCALING', tone: 'sky' as const },
      ],
    },
  ];

  const slide = slides[Math.min(2, Math.max(0, endingCutsceneStep))];
  const podiumOrder = [1, 0, 2].filter((idx) => idx < run.slots.length);

  return (
    <div className="ns-loadout-shell nt-modal-in pointer-events-auto my-auto flex max-h-[90%] w-full flex-col gap-3 overflow-y-auto p-3.5 text-white">
      {/* Top Transmission Meta Bar */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <SlantedPlate variant="sky" className="h-[22px] pr-2.5 pl-3.5">
          <span className="ctr-font-mono text-[8.5px] font-black tracking-[0.12em] text-sky-200 uppercase">
            ACT {slide.stepLabel}
          </span>
        </SlantedPlate>
        <div className="flex items-center gap-1.5">
          <SlantedButton
            variant="dark"
            strokeColor="#00e5ff"
            onClick={() => {
              setMovieKey((k) => k + 1);
              setPlayingMovie(true);
            }}
            aria-label="Replay Ending Cinematic"
            className="h-[22px] px-2.5"
          >
            <span className="ctr-font-mono text-[8px] font-black tracking-[0.1em] text-[#00e5ff] uppercase">
              ▶ REPLAY
            </span>
          </SlantedButton>
          <SlantedPlate variant="goldOutline" className="h-[22px] px-2.5">
            <span className="ctr-font-mono text-[8.5px] font-black tracking-[0.1em] text-[#f3e600] uppercase">
              {slide.badge}
            </span>
          </SlantedPlate>
        </div>
      </div>

      {/* Crisp Geometric Comic Title Banner */}
      <SlantedPlate variant="yellow" className="w-full px-5 py-2.5">
        <span className="ns-font-comic text-center text-[14.5px] leading-none tracking-[0.06em] text-[#070709] uppercase">
          {slide.title}
        </span>
      </SlantedPlate>

      {/* Symmetrical Squad Victory Podium Stage */}
      <div className="relative overflow-hidden border-2 border-white/15 bg-[radial-gradient(ellipse_at_50%_70%,rgba(0,229,255,0.18),rgba(10,13,22,0.94)_72%)] px-3 pt-4 pb-3 shadow-[inset_0_-10px_24px_rgba(0,0,0,0.65)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 bottom-2 h-[2px] bg-gradient-to-r from-transparent via-[#f3e600]/75 to-transparent"
        />
        <div className="relative z-10 flex items-end justify-center gap-3">
          {podiumOrder.map((slotIdx) => {
            const slot = run.slots[slotIdx];
            const def = getChibiById(slot.chibiId);
            const isLead = slotIdx === 0;
            return (
              <div key={`${slotIdx}-${slot.chibiId}`} className="flex flex-col items-center">
                <div
                  className={`relative shrink-0 ${
                    isLead
                      ? 'h-[86px] w-[80px] -translate-y-1 drop-shadow-[0_6px_14px_rgba(243,230,0,0.28)]'
                      : 'h-[70px] w-[65px] drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]'
                  }`}
                >
                  <div
                    className={`absolute inset-x-[11%] top-[8%] z-10 flex items-center justify-center overflow-hidden bg-[#0c0e15] ${
                      isLead ? 'bottom-[26%]' : 'bottom-[22%]'
                    }`}
                  >
                    <img
                      src={chibiIdleUrl(slot.chibiId)}
                      className="h-[114%] w-[114%] translate-y-[4%] object-contain object-top drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                      alt={def.name}
                    />
                  </div>
                  <img
                    src={artUrl(
                      isLead ? ART_MANIFEST.uiKit.battlePartyFrameActive : ART_MANIFEST.uiKit.battlePartyFrameReady,
                    )}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 h-full w-full object-fill"
                  />
                  <span className="pointer-events-none absolute top-[82%] right-[25%] bottom-[3.8%] left-[13%] z-30 flex items-center justify-center">
                    <span
                      className={`ns-font-comic whitespace-nowrap leading-none tracking-tight text-[#070709] uppercase ${
                        isLead ? 'text-[9px]' : 'text-[8px]'
                      }`}
                    >
                      {isLead ? 'LEAD' : def.archetype}
                    </span>
                  </span>
                  <span
                    className="ns-battle-arch-pip pointer-events-none absolute -top-1.5 right-[2px] z-30 h-[16px] w-[16px] p-[2px]"
                    style={{ border: `1.5px solid ${isLead ? '#f3e600' : '#00e5ff'}` }}
                  >
                    <img
                      src={artUrl(ART_MANIFEST.stats[def.archetype])}
                      className="h-full w-full object-contain"
                      alt=""
                    />
                  </span>
                </div>
                <span
                  className={`mt-1 max-w-[82px] truncate text-[8.5px] font-extrabold tracking-wide ${
                    isLead ? 'text-[#f3e600]' : 'text-slate-300'
                  }`}
                >
                  {def.name}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Comic Transmission Dialogue Box (100% English) */}
      <div
        key={endingCutsceneStep}
        className="jm-pop-in border-2 border-white/20 border-l-4 border-l-[#f3e600] bg-[#0b0f19]/95 px-3.5 py-2.5 text-left shadow-[3px_3px_0_#050608]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1">
          <span className="ctr-font-mono text-[8.5px] font-extrabold tracking-[0.16em] text-[#00e5ff] uppercase">
            // {slide.channel}
          </span>
          <span className="ctr-font-mono text-[8.5px] font-bold text-slate-400">B{run.floor}F</span>
        </div>
        <p className="mt-2 text-[11px] leading-[1.55] font-medium text-slate-100 [text-wrap:pretty]">{slide.body}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {slide.highlights.map((h) => (
            <SlantedPlate
              key={h.label}
              variant={h.tone}
              className={`h-[20px] ${h.tone === 'sky' || h.tone === 'crimson' ? 'pr-2.5 pl-3.5' : 'px-2.5'}`}
            >
              <span className="ctr-font-mono text-[8px] font-black tracking-wider text-white uppercase">
                {h.label}
              </span>
            </SlantedPlate>
          ))}
        </div>
      </div>

      {/* Clean Geometric Step Indicator */}
      <div className="flex items-center justify-center gap-2 py-0.5">
        {[0, 1, 2].map((idx) => {
          const isCurrent = idx === endingCutsceneStep;
          const isDone = idx < endingCutsceneStep;
          return (
            <span
              key={idx}
              className={`h-[6px] transition-all duration-200 ${
                isCurrent
                  ? 'w-9 bg-[#f3e600] shadow-[0_0_8px_rgba(243,230,0,0.65)]'
                  : isDone
                    ? 'w-4 bg-[#00e5ff]'
                    : 'w-3 bg-white/20'
              }`}
            />
          );
        })}
      </div>

      {/* Crisp Vector Slanted Action Buttons */}
      <div className="grid grid-cols-[1fr_1.65fr] gap-2.5 pt-0.5">
        <SlantedButton variant="crimson" onClick={controller.skipCutscene} className="h-10 w-full pr-3 pl-4">
          <span className="ns-font-comic text-[11.5px] leading-none tracking-[0.1em] text-white uppercase">SKIP</span>
        </SlantedButton>
        <SlantedButton variant="yellow" onClick={controller.nextCutsceneStep} className="h-10 w-full px-4">
          <span className="ns-font-comic whitespace-nowrap text-[12px] leading-none tracking-[0.08em] text-[#070709] uppercase">
            {endingCutsceneStep < 2 ? 'NEXT ›' : 'CHOOSE MODIFIER ›'}
          </span>
        </SlantedButton>
      </div>
    </div>
  );
}
