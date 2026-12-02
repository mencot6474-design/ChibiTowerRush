import { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../../game/AssetUrl';
import { useModalFocusTrap } from './Modal';

export type CutsceneVideoId =
  | 'summon-standard'
  | 'summon-mythic'
  | 'tower-ending-b120'
  | 'tower-ending-nightmare';

interface CutsceneVideoOverlayProps {
  videoId: CutsceneVideoId;
  label?: string;
  reducedMotion?: boolean;
  zClass?: string;
  watchdogMs?: number;
  onComplete: () => void;
  onFallback?: () => void;
}

export function CutsceneVideoOverlay({
  videoId,
  label,
  reducedMotion = false,
  zClass = 'z-[70]',
  watchdogMs = 7200,
  onComplete,
  onFallback,
}: CutsceneVideoOverlayProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const mountedRef = useRef(true);
  const [failed, setFailed] = useState(false);

  const finishOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onComplete();
  };

  useModalFocusTrap(dialogRef, !failed, { onClose: finishOnce, closeOnEscape: true });

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    finishedRef.current = false;
    setFailed(false);

    if (reducedMotion) {
      const id = window.setTimeout(finishOnce, 120);
      return () => {
        cancelled = true;
        mountedRef.current = false;
        window.clearTimeout(id);
      };
    }

    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = 0;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (cancelled || !mountedRef.current) return;
          if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError') {
            return;
          }
          // If autoplay is blocked or decode fails, fall back or reveal cleanly
          if (onFallback) {
            setFailed(true);
            onFallback();
          } else {
            finishOnce();
          }
        });
      }
    }

    // Safety watchdog so slow devices never stall indefinitely
    const watchdog = window.setTimeout(() => {
      if (!cancelled && mountedRef.current) finishOnce();
    }, watchdogMs);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      window.clearTimeout(watchdog);
    };
  }, [videoId, reducedMotion, watchdogMs]);

  if (failed) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label ? `${label} Cutscene` : 'Cutscene Video'}
      onClick={finishOnce}
      className={`pointer-events-auto absolute inset-0 ${zClass} overflow-hidden bg-[#05060a] outline-none`}
    >
      <video
        ref={videoRef}
        src={assetUrl(`cutscenes/${videoId}.mp4`)}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={finishOnce}
        onError={() => {
          if (!mountedRef.current) return;
          if (onFallback) {
            setFailed(true);
            onFallback();
          } else {
            finishOnce();
          }
        }}
        className="absolute inset-0 h-full w-full object-cover"
      />

      {/* Subtle Persona 5 Top-Left Tag (if provided) */}
      {label && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex h-[24px] -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-2.5 shadow-[2.5px_2.5px_0_#e6002e]">
          <span className="ns-font-comic inline-block skew-x-10 text-[9.5px] leading-none font-black tracking-wider text-[#06070b] italic uppercase">
            {label}
          </span>
        </div>
      )}

      {/* Crisp Persona 5 Slanted SKIP Button */}
      <button
        type="button"
        aria-label="Skip Cutscene"
        onClick={(e) => {
          e.stopPropagation();
          finishOnce();
        }}
        className="absolute top-3 right-3 z-20 inline-flex h-[30px] -skew-x-10 items-center justify-center border-2 border-white/90 bg-[#06070b]/85 px-3 text-white shadow-[2.5px_2.5px_0_#e6002e] transition hover:border-[#f3e600] hover:text-[#f3e600] active:scale-95"
      >
        <span className="ctr-font-mono inline-flex skew-x-10 items-center gap-1 text-[9.5px] leading-none font-black tracking-wider uppercase">
          <span>SKIP</span>
          <svg aria-hidden="true" viewBox="0 0 14 10" className="h-2.5 w-3 fill-current">
            <polygon points="1,1 7,5 1,9" />
            <polygon points="7,1 13,5 7,9" />
          </svg>
        </span>
      </button>

      {/* Bottom Tap Hint */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
        <span className="ctr-font-mono bg-black/65 px-2.5 py-1 text-[8px] font-bold tracking-[0.16em] text-white/80 uppercase">
          TAP ANYWHERE TO SKIP
        </span>
      </div>
    </div>
  );
}
