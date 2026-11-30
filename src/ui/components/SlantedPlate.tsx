import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';

export type SlantedVariant =
  | 'dark'
  | 'yellow'
  | 'cyan'
  | 'pink'
  | 'violet'
  | 'status'
  | 'lead'
  | 'goldOutline'
  | 'crimson'
  | 'sky'
  | 'emerald'
  | 'overlord'
  | 'apex';

interface VariantColors {
  fill: string;
  /** Rich multi-stop SVG gradient stops for custom Neo-Shibuya metallic/neon sheen. */
  gradStops: readonly [string, string, ...string[]];
  stroke: string;
  shadow: string;
  strokeWidth: number;
  accentLeft?: string;
  glintOpacity?: number;
}

const VARIANT_PALETTE: Record<SlantedVariant, VariantColors> = {
  dark: {
    fill: '#0b0e14',
    gradStops: ['#1b2234', '#0d111b', '#07090f'],
    stroke: '#ffffff',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.16,
  },
  yellow: {
    fill: '#f3e600',
    gradStops: ['#fff25c', '#f3e600', '#d9a400'],
    stroke: '#070709',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.32,
  },
  cyan: {
    fill: '#00e5ff',
    gradStops: ['#7ef4ff', '#00e5ff', '#0284c7'],
    stroke: '#070709',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.3,
  },
  pink: {
    fill: '#ff1e5a',
    gradStops: ['#ff4d84', '#ff1e5a', '#b91046'],
    stroke: '#070709',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.24,
  },
  violet: {
    fill: '#8b5cf6',
    gradStops: ['#b084ff', '#8b5cf6', '#5b21b6'],
    stroke: '#070709',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.24,
  },
  status: {
    fill: '#0b0e16',
    gradStops: ['#1a2133', '#0e131e', '#080a10'],
    stroke: 'rgba(255, 255, 255, 0.86)',
    shadow: '#050608',
    strokeWidth: 2,
    glintOpacity: 0.15,
  },
  lead: {
    fill: '#0b0e14',
    gradStops: ['#1c2235', '#0e121e', '#080a10'],
    stroke: '#ffffff',
    shadow: '#000000',
    strokeWidth: 2,
    accentLeft: '#f3e600',
    glintOpacity: 0.16,
  },
  goldOutline: {
    fill: '#0b0e14',
    gradStops: ['#241e0d', '#11100d', '#08090e'],
    stroke: '#f3e600',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.2,
  },
  crimson: {
    fill: '#310916',
    gradStops: ['#4f0e25', '#2a0915', '#15060d'],
    stroke: '#ff1e5a',
    shadow: '#050608',
    strokeWidth: 2,
    accentLeft: '#ff1e5a',
    glintOpacity: 0.18,
  },
  sky: {
    fill: '#091a2a',
    gradStops: ['#10324e', '#0b1d30', '#06101b'],
    stroke: '#38bdf8',
    shadow: '#050608',
    strokeWidth: 2,
    accentLeft: '#38bdf8',
    glintOpacity: 0.2,
  },
  emerald: {
    fill: '#08241c',
    gradStops: ['#0f4332', '#0a261d', '#061410'],
    stroke: '#34d399',
    shadow: '#050608',
    strokeWidth: 2,
    accentLeft: '#34d399',
    glintOpacity: 0.2,
  },
  overlord: {
    fill: '#ff1e6e',
    gradStops: ['#ff2e7a', '#ff1e5a', '#f59e0b'],
    stroke: '#ffd426',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.3,
  },
  apex: {
    fill: '#f3e600',
    gradStops: ['#f3e600', '#00e5ff', '#c084fc'],
    stroke: '#ffffff',
    shadow: '#000000',
    strokeWidth: 2,
    glintOpacity: 0.36,
  },
};

function buildParallelogramPoints(w: number, h: number, slant: number, inset: number, dx = 0, dy = 0): string {
  const x1 = slant + inset + dx;
  const y1 = inset + dy;
  const x2 = w - inset + dx;
  const y2 = inset + dy;
  const x3 = w - slant - inset + dx;
  const y3 = h - inset + dy;
  const x4 = inset + dx;
  const y4 = h - inset + dy;
  return `${x1},${y1} ${x2},${y2} ${x3},${y3} ${x4},${y4}`;
}

function SlantedSvgBackdrop({
  width,
  height,
  variant,
  fillOverride,
  strokeOverride,
  shadowOffset = 2,
}: {
  width: number;
  height: number;
  variant: SlantedVariant;
  fillOverride?: string;
  strokeOverride?: string;
  shadowOffset?: number;
}) {
  const gradId = useId();
  const palette = VARIANT_PALETTE[variant];
  const useGrad = !fillOverride && palette.gradStops.length >= 2;
  const fill = fillOverride ?? (useGrad ? `url(#${gradId})` : palette.fill);
  const stroke = strokeOverride ?? palette.stroke;
  const strokeWidth = palette.strokeWidth;
  const w = Math.max(18, width);
  const h = Math.max(14, height);
  // Crisp ~7.5 deg slant (tan(7.5deg) ≈ 0.132), clamped so narrow chips stay well-proportioned
  const slant = Math.max(3, Math.min(9, Math.round(h * 0.132)));
  const inset = strokeWidth / 2;
  const isHorizontalGrad = variant === 'apex' || variant === 'overlord';

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      shapeRendering="geometricPrecision"
    >
      {useGrad && (
        <defs>
          <linearGradient
            id={gradId}
            x1="0%"
            y1="0%"
            x2={isHorizontalGrad ? '100%' : '18%'}
            y2={isHorizontalGrad ? '15%' : '100%'}
          >
            {palette.gradStops.map((stopColor, idx) => (
              <stop
                key={idx}
                offset={`${Math.round((idx / (palette.gradStops.length - 1)) * 100)}%`}
                stopColor={stopColor}
              />
            ))}
          </linearGradient>
        </defs>
      )}
      {shadowOffset > 0 && (
        <polygon
          points={buildParallelogramPoints(w, h, slant, inset, shadowOffset, shadowOffset)}
          fill={palette.shadow}
        />
      )}
      <polygon
        points={buildParallelogramPoints(w, h, slant, inset)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="miter"
        vectorEffect="non-scaling-stroke"
      />
      {/* Crisp subtle top specular edge glint for metallic UI Kit depth */}
      {(palette.glintOpacity ?? 0) > 0 && (
        <line
          x1={slant + inset + 2}
          y1={inset + 1.5}
          x2={w - inset - 2}
          y2={inset + 1.5}
          stroke="#ffffff"
          strokeOpacity={palette.glintOpacity}
          strokeWidth={1.1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {palette.accentLeft && (
        <polygon
          points={`${slant + inset},${inset} ${slant + inset + 5},${inset} ${inset + 5},${h - inset} ${inset},${h - inset}`}
          fill={palette.accentLeft}
        />
      )}
    </svg>
  );
}

function useElementSize<T extends HTMLElement>(ref: React.RefObject<T | null>, fallbackW = 96, fallbackH = 24) {
  const [size, setSize] = useState({ w: fallbackW, h: fallbackH });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nw = el.offsetWidth > 0 ? el.offsetWidth : Math.round(rect.width);
      const nh = el.offsetHeight > 0 ? el.offsetHeight : Math.round(rect.height);
      if (nw > 0 && nh > 0) {
        setSize((prev) => (prev.w === nw && prev.h === nh ? prev : { w: nw, h: nh }));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref]);

  return size;
}

export interface SlantedPlateProps extends HTMLAttributes<HTMLDivElement> {
  variant?: SlantedVariant;
  fillColor?: string;
  strokeColor?: string;
  shadowOffset?: number;
  children: ReactNode;
}

/**
 * Geometric SVG slanted plate/pill/header bar.
 * Renders mathematically smooth diagonal edges at 1x/2x/3x DPI while keeping
 * inner text and icons 100% untransformed (zero skew blur or stair-step aliasing).
 */
export function SlantedPlate({
  variant = 'dark',
  fillColor,
  strokeColor,
  shadowOffset = 2,
  className = '',
  children,
  ...rest
}: SlantedPlateProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { w, h } = useElementSize(ref);

  return (
    <div
      ref={ref}
      className={`relative inline-flex items-center justify-center ${className}`}
      {...rest}
    >
      <SlantedSvgBackdrop
        width={w}
        height={h}
        variant={variant}
        fillOverride={fillColor}
        strokeOverride={strokeColor}
        shadowOffset={shadowOffset}
      />
      <span className="ns-slanted-inner relative z-10 flex w-full min-w-0 items-center justify-center">
        {children}
      </span>
    </div>
  );
}

export interface SlantedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SlantedVariant;
  fillColor?: string;
  strokeColor?: string;
  shadowOffset?: number;
  children: ReactNode;
}

/**
 * Interactive geometric SVG slanted button/chip/filter pill/LEAD bar.
 */
export function SlantedButton({
  variant = 'dark',
  fillColor,
  strokeColor,
  shadowOffset = 2,
  className = '',
  type = 'button',
  children,
  ...rest
}: SlantedButtonProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const { w, h } = useElementSize(ref);

  return (
    <button
      ref={ref}
      type={type}
      className={`relative inline-flex cursor-pointer items-center justify-center transition-[transform,filter] duration-100 hover:brightness-110 active:scale-[0.96] disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      <SlantedSvgBackdrop
        width={w}
        height={h}
        variant={variant}
        fillOverride={fillColor}
        strokeOverride={strokeColor}
        shadowOffset={shadowOffset}
      />
      <span className="ns-slanted-inner relative z-10 flex w-full min-w-0 items-center justify-center">
        {children}
      </span>
    </button>
  );
}
