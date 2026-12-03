import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { ART_MANIFEST, artUrl } from '../../game/ArtManifest';
import type { StatArchetype } from '../../game/GameTypes';

/* ============================================================================
 * 1. SHIBUYA DECK — Unified Bottom Tactical Console Shell
 * ============================================================================ */
export function ShibuyaDeck({
  accentColor = '#f3e600',
  headerLeft,
  headerRight,
  className = '',
  innerClassName = '',
  children,
}: {
  accentColor?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  className?: string;
  innerClassName?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`shb-deck pointer-events-auto mx-1.5 mb-1.5 mt-auto flex shrink-0 flex-col text-white ${className}`}
      style={{ '--shb-stripe-accent': accentColor } as CSSProperties}
    >
      <div className="shb-deck-stripe shrink-0" aria-hidden="true" />
      <div className="shb-halftone-corner" aria-hidden="true" />
      {(headerLeft || headerRight) && (
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b border-white/15 bg-black/45 px-2.5 py-1.5">
          <div className="min-w-0 flex-1">{headerLeft}</div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}
      <div className={`relative z-10 flex min-h-0 flex-1 flex-col gap-2 px-2.5 py-2 ${innerClassName}`}>
        {children}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. SHIBUYA RIBBON — High-Contrast Comic Pop Section Header
 * ============================================================================ */
export type ShibuyaRibbonVariant = 'dark' | 'yellow' | 'pink' | 'cyan' | 'violet' | 'emerald';

const RIBBON_STYLE: Record<
  ShibuyaRibbonVariant,
  { bg: string; text: string; shadow: string; border: string }
> = {
  dark: {
    bg: 'linear-gradient(180deg, #161c2e 0%, #090b12 100%)',
    text: 'text-white',
    shadow: '#ff1e5a',
    border: '#ffffff',
  },
  yellow: {
    bg: 'linear-gradient(180deg, #fff238 0%, #f3e600 100%)',
    text: 'text-[#06070b]',
    shadow: '#ff1e5a',
    border: '#06070b',
  },
  pink: {
    bg: 'linear-gradient(180deg, #ff336d 0%, #d9114a 100%)',
    text: 'text-white',
    shadow: '#f3e600',
    border: '#ffffff',
  },
  cyan: {
    bg: 'linear-gradient(180deg, #4df3ff 0%, #00d4ee 100%)',
    text: 'text-[#06070b]',
    shadow: '#06070b',
    border: '#06070b',
  },
  violet: {
    bg: 'linear-gradient(180deg, #b66cff 0%, #7c3aed 100%)',
    text: 'text-white',
    shadow: '#00e5ff',
    border: '#ffffff',
  },
  emerald: {
    bg: 'linear-gradient(180deg, #4ade80 0%, #10b981 100%)',
    text: 'text-[#06070b]',
    shadow: '#06070b',
    border: '#06070b',
  },
};

export function ShibuyaRibbon({
  title,
  variant = 'dark',
  subtitle,
  size = 'md',
  className = '',
}: {
  title: ReactNode;
  variant?: ShibuyaRibbonVariant;
  subtitle?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const st = RIBBON_STYLE[variant];
  const pad =
    size === 'lg'
      ? 'h-[34px] px-5 text-[15px]'
      : size === 'sm'
        ? 'h-[26px] px-3.5 text-[11.5px]'
        : 'h-[30px] px-4 text-[13px]';

  return (
    <div className={`flex flex-col items-center gap-1 ${className}`}>
      <div
        className={`shb-ribbon ${pad}`}
        style={
          {
            background: st.bg,
            borderColor: st.border,
            '--shb-ribbon-shadow': st.shadow,
          } as CSSProperties
        }
      >
        <div
          className={`ns-font-comic relative z-10 flex h-full skew-x-9 items-center justify-center gap-1.5 whitespace-nowrap font-black tracking-[0.06em] uppercase italic ${st.text}`}
          style={{ lineHeight: 1 }}
        >
          {title}
        </div>
      </div>
      {subtitle && (
        <span className="ctr-font-mono inline-flex items-center gap-1 border border-white/25 bg-[#070a12]/90 px-2 py-[3px] text-[8px] leading-none font-extrabold tracking-[0.06em] text-slate-100 uppercase shadow-[2px_2px_0_#06070b]">
          {subtitle}
        </span>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. SHIBUYA CTA BUTTON — Tactile High-Impact Action Button
 * ============================================================================ */
export type ShibuyaCtaVariant = 'yellow' | 'pink' | 'cyan' | 'dark';

export interface ShibuyaCtaButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ShibuyaCtaVariant;
  accentBorder?: string;
  children: ReactNode;
}

export function ShibuyaCtaButton({
  variant = 'yellow',
  accentBorder,
  className = '',
  style,
  disabled,
  children,
  ...rest
}: ShibuyaCtaButtonProps) {
  const variantCls =
    variant === 'yellow'
      ? 'shb-cta-yellow'
      : variant === 'pink'
        ? 'shb-cta-pink'
        : variant === 'cyan'
          ? 'shb-cta-cyan'
          : 'shb-cta-dark';

  return (
    <button
      type="button"
      disabled={disabled}
      className={`shb-cta ${variantCls} ${disabled ? 'cursor-not-allowed opacity-45 grayscale-[40%]' : ''} ${className}`}
      style={{
        ...(accentBorder ? { borderColor: accentBorder } : null),
        ...style,
      }}
      {...rest}
    >
      <span className="relative z-10 flex w-full items-center justify-center skew-x-7">{children}</span>
    </button>
  );
}

/* ============================================================================
 * 4. SHIBUYA GATE ICON & ENCOUNTER GATE CARD — Hades-Style Crossroads Portals
 * ============================================================================ */
export type GateIconKind =
  | 'battle'
  | 'elite'
  | 'boss'
  | 'safe'
  | 'mystery'
  | 'risk'
  | 'treasure'
  | 'rest'
  | 'shop'
  | 'rift'
  | 'shrine';

export function ShibuyaGateIcon({
  kind,
  className = 'h-3 w-3 shrink-0',
}: {
  kind: GateIconKind;
  className?: string;
}) {
  switch (kind) {
    case 'battle':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M13.5 2.5L9.8 3.2L5.2 7.8L3.7 6.3L2.4 7.6L4.3 9.5L2.3 11.5L4.5 13.7L6.5 11.7L8.4 13.6L9.7 12.3L8.2 10.8L12.8 6.2L13.5 2.5Z" />
        </svg>
      );
    case 'elite':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M8 1.5L10.1 5.6L14.5 6.3L11.3 9.4L12.1 14L8 11.8L3.9 14L4.7 9.4L1.5 6.3L5.9 5.6L8 1.5Z" />
        </svg>
      );
    case 'boss':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M2 12.5L1 4.8L5 7.5L8 2.2L11 7.5L15 4.8L14 12.5H2ZM2.5 13.8H13.5V15H2.5V13.8Z" />
        </svg>
      );
    case 'safe':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M8 1.2L9.8 6.2L14.8 8L9.8 9.8L8 14.8L6.2 9.8L1.2 8L6.2 6.2L8 1.2Z" />
        </svg>
      );
    case 'rest':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M6.2 2H9.8V6.2H14V9.8H9.8V14H6.2V9.8H2V6.2H6.2V2Z" />
        </svg>
      );
    case 'treasure':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M4.2 2.5H11.8L14.5 6.4L8 14L1.5 6.4L4.2 2.5Z" />
        </svg>
      );
    case 'shop':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M8 1.8A6.2 6.2 0 1 0 8 14.2A6.2 6.2 0 1 0 8 1.8ZM8 4.4L10.6 8L8 11.6L5.4 8L8 4.4Z" />
        </svg>
      );
    case 'risk':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M8 1.6L14.8 13.6H1.2L8 1.6ZM7.1 5.8V9.6H8.9V5.8H7.1ZM7.1 10.8V12.4H8.9V10.8H7.1Z" />
        </svg>
      );
    case 'rift':
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true" className={className}>
          <circle cx="8" cy="8" r="5.2" />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'shrine':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M8 1.5L13 8L8 14.5L3 8L8 1.5Z" />
        </svg>
      );
    case 'mystery':
    default:
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M7.9 2C5.7 2 4.3 3.2 4.1 5.1H6.3C6.4 4.3 7 3.8 7.8 3.8C8.6 3.8 9.2 4.3 9.2 5C9.2 5.7 8.8 6.1 8 6.6C7.1 7.2 6.7 7.8 6.7 9.1V9.6H8.8V9.2C8.8 8.4 9.1 8 9.9 7.5C10.9 6.8 11.5 6 11.5 4.8C11.5 3.1 10 2 7.9 2ZM6.6 11.1V13.4H9V11.1H6.6Z" />
        </svg>
      );
  }
}

export function ShibuyaEncounterCard({
  kicker,
  title,
  stakesLabel,
  plateUrl,
  isWideSpikeFrame = false,
  accentHex,
  darkKickerText = true,
  isBoss = false,
  isCenter = false,
  staggerIdx = 0,
  artwork,
  subtitle,
  onClick,
}: {
  kicker: string;
  title: string;
  stakesLabel: string;
  ctaLabel?: string;
  plateUrl?: string;
  isWideSpikeFrame?: boolean;
  accentHex: string;
  darkKickerText?: boolean;
  isBoss?: boolean;
  isCenter?: boolean;
  staggerIdx?: number;
  artwork: ReactNode;
  subtitle?: string;
  onClick: () => void;
}) {
  const resolvedFrame = plateUrl ?? artUrl(ART_MANIFEST.uiKit.runGateBattle);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shb-portal-btn group relative block min-h-[44px] bg-transparent p-0 text-center focus-visible:outline-2 focus-visible:outline-[#f3e600] ${
        isBoss
          ? 'shb-portal-boss mx-auto w-[62%] max-w-[218px]'
          : isCenter
            ? 'shb-portal-center w-full -translate-y-2.5'
            : 'shb-portal-side w-full'
      }`}
    >
      {/* Fixed-Aspect Neo-Shibuya Illustrated Portal Gate Card (integer lift + glow only -> zero text blur!) */}
      <div
        className="shb-gate-shell relative aspect-[360/518] w-full overflow-visible select-none transition-[transform,filter] duration-150 group-hover:-translate-y-1.5 group-hover:brightness-110"
        style={{
          filter: isBoss ? `drop-shadow(0 0 12px ${accentHex}66)` : undefined,
        }}
      >
        {/* Illustrated Gate Frame WebP (Boss frame expands cleanly past left/right for its comic spikes) */}
        <img
          src={resolvedFrame}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 h-full object-fill drop-shadow-[0_8px_14px_rgba(0,0,0,0.88)] ${
            isWideSpikeFrame ? '-left-[7.5%] w-[115%] max-w-none' : 'inset-x-0 w-full'
          }`}
        />

        {/* Zone 1: Top Neon Category Bar — Centered pure typography (no off-center icon) */}
        <div
          className="pointer-events-none absolute inset-x-[12%] top-[9.4%] flex h-[7.6%] items-center justify-center px-1"
          style={{
            color: darkKickerText ? '#06070b' : '#ffffff',
            textShadow: darkKickerText ? 'none' : '0 1px 0 rgba(5,6,8,0.92)',
          }}
        >
          <span
            className={`ns-font-comic truncate leading-none font-black tracking-[0.08em] uppercase italic ${
              isBoss ? 'text-[12px]' : 'text-[10px]'
            }`}
          >
            {kicker}
          </span>
        </div>

        {/* Zone 2: Center Matte Showcase Window (y: 20.5% .. 78.2%) */}
        <div className="pointer-events-none absolute inset-x-[9.5%] top-[20.5%] bottom-[21.8%] flex flex-col items-center justify-between overflow-hidden px-1.5 pt-1 pb-1.5">
          {/* Subtle Neon Accent Aura behind Sprite */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-75 transition-opacity duration-200 group-hover:opacity-100"
            style={{
              background: `radial-gradient(circle at 50% 44%, ${accentHex}44 0%, transparent 66%)`,
            }}
          />

          {/* Living Pop-Out Sprite / Room Artwork */}
          <div
            className="shb-portal-bob relative z-10 flex min-h-0 w-full flex-1 items-center justify-center"
            style={{ animationDelay: `${staggerIdx * 0.45}s` }}
          >
            {artwork}
          </div>

          {/* Native Integrated Reward Line (no pasted sticker box) */}
          {isBoss && subtitle ? (
            <div className="ctr-font-mono relative z-10 inline-flex max-w-full items-center justify-center gap-1 px-1 text-center text-[7.5px] leading-tight font-black text-rose-200 uppercase [text-shadow:0_1.5px_0_#050608]">
              <img src={artUrl(ART_MANIFEST.hud.enemyNuke)} className="h-2.5 w-2.5 shrink-0 object-contain" alt="" />
              <span className="line-clamp-2">{subtitle}</span>
            </div>
          ) : (
            <span
              className={`ctr-font-mono relative z-10 line-clamp-1 w-full px-0.5 leading-none font-black tracking-[0.03em] uppercase [text-shadow:0_1.5px_0_#050608] ${
                isBoss ? 'text-[9px]' : 'text-[7.5px]'
              }`}
              style={{ color: accentHex }}
            >
              {stakesLabel}
            </span>
          )}
        </div>

        {/* Zone 3: Bottom Dark Nameplate Pocket (y: 84.6% .. 93.0%, dead-center inside pocket) */}
        <div className="pointer-events-none absolute inset-x-[8%] top-[84.6%] flex h-[8.4%] items-center justify-center px-1">
          <span
            className={`ns-font-comic line-clamp-1 w-full text-center leading-none text-white uppercase [text-shadow:0_1.5px_0_#050608] ${
              isBoss ? 'text-[12px] tracking-wide' : 'text-[8px] tracking-tight'
            }`}
          >
            {title}
          </span>
        </div>
      </div>
    </button>
  );
}

/* ============================================================================
 * 5. SHIBUYA CHOICE ROW — Unified Comic Choice / Boon / Shrine / Event Row
 * ============================================================================ */
export function ShibuyaChoiceRow({
  accentHex = '#f3e600',
  icon,
  title,
  titleRight,
  description,
  rightContent,
  disabled = false,
  onClick,
  className = '',
}: {
  accentHex?: string;
  icon?: ReactNode;
  title: ReactNode;
  titleRight?: ReactNode;
  description?: ReactNode;
  rightContent?: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`pop-comic-choice flex min-h-[54px] w-full shrink-0 items-center gap-2.5 px-2.5 py-1.5 text-left text-white ${
        disabled ? 'cursor-not-allowed opacity-50 grayscale-[35%]' : ''
      } ${className}`}
      style={{ borderLeftWidth: '5px', borderLeftColor: accentHex }}
    >
      {icon && (
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center border-2 bg-[#07090f] p-1 shadow-[1.5px_1.5px_0_#000]"
          style={{ borderColor: `${accentHex}aa` }}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="ns-font-comic truncate text-[11px] leading-tight tracking-wide text-white uppercase">
            {title}
          </span>
          {titleRight}
        </div>
        {description && (
          <div className="mt-0.5 line-clamp-2 text-[8.5px] leading-snug text-slate-300">{description}</div>
        )}
      </div>
      {rightContent && <div className="flex shrink-0 flex-col items-end gap-0.5 pr-1 text-right">{rightContent}</div>}
    </button>
  );
}

/* ============================================================================
 * 5B. SHIBUYA ZINE RIBBON CHOICE — Konsep 3 Staggered P5R Comic Choice Strip
 * ============================================================================ */
export function ShibuyaZineRibbonChoice({
  index,
  accentHex = '#f3e600',
  icon,
  categoryTag,
  title,
  titleRight,
  description,
  badge,
  badgeTone = 'accent',
  staggered = true,
  compact = false,
  disabled = false,
  sold = false,
  onClick,
  className = '',
}: {
  index: number;
  accentHex?: string;
  icon?: ReactNode;
  categoryTag?: string;
  title: ReactNode;
  titleRight?: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  badgeTone?: 'accent' | 'yellow' | 'emerald' | 'danger' | 'muted';
  staggered?: boolean;
  compact?: boolean;
  disabled?: boolean;
  sold?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const numLabel = String(index + 1).padStart(2, '0');
  const badgeStyle: CSSProperties | undefined =
    badgeTone === 'accent' ? { backgroundColor: accentHex, color: '#06070b' } : undefined;
  const badgeCls =
    badgeTone === 'yellow'
      ? 'bg-[#f3e600] text-[#06070b] border border-[#06070b]'
      : badgeTone === 'emerald'
        ? 'bg-emerald-400 text-[#06070b] border border-[#06070b]'
        : badgeTone === 'danger'
          ? 'border border-[#ff1e5a] bg-[#2a0a16] text-rose-300'
          : badgeTone === 'muted'
            ? 'border border-white/25 bg-[#090c15] text-slate-300'
            : 'border border-[#06070b] font-black';

  return (
    <button
      type="button"
      disabled={disabled || sold}
      onClick={onClick}
      className={`shb-zine-ribbon ${staggered && index % 2 === 1 ? 'shb-zine-ribbon-stagger' : ''} ${
        compact ? 'min-h-[46px] px-2 py-1' : 'min-h-[54px] px-2.5 py-1.5'
      } ${
        sold
          ? 'cursor-not-allowed opacity-45 grayscale-[65%]'
          : disabled
            ? 'cursor-not-allowed opacity-55 grayscale-[35%]'
            : ''
      } ${className}`}
      style={{ '--shb-zine-accent': accentHex } as CSSProperties}
    >
      <span
        className="ns-font-comic relative z-10 inline-block w-4 shrink-0 skew-x-7 text-center text-[11px] leading-none font-black"
        style={{ color: accentHex }}
      >
        {numLabel}
      </span>

      {icon && (
        <span
          className={`relative z-10 flex shrink-0 skew-x-7 items-center justify-center border bg-[#07090f] p-0.5 shadow-[1.5px_1.5px_0_#000] ${
            compact ? 'h-7 w-7' : 'h-8 w-8'
          }`}
          style={{ borderColor: `${accentHex}bb` }}
        >
          {icon}
        </span>
      )}

      <div className="relative z-10 min-w-0 flex-1 skew-x-7">
        <div className="flex flex-wrap items-center gap-1.5">
          {categoryTag && (
            <span
              className="ctr-font-mono inline-flex items-center px-1.5 py-[3px] text-[7.5px] leading-none font-black text-[#06070b] uppercase"
              style={{ backgroundColor: accentHex }}
            >
              {categoryTag}
            </span>
          )}
          <span className="ns-font-comic truncate text-[11px] leading-tight tracking-wide text-white uppercase">
            {title}
          </span>
          {titleRight}
        </div>
        {description && (
          <div className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-slate-200">{description}</div>
        )}
      </div>

      {badge && (
        <span
          className={`ctr-font-mono relative z-10 inline-flex shrink-0 skew-x-7 items-center px-2 py-[4px] text-[8.5px] leading-none font-black uppercase shadow-[1.5px_1.5px_0_#06070b] ${badgeCls}`}
          style={badgeStyle}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

/* ============================================================================
 * 6. SHIBUYA MERCH CARD — Clean 2×2 Comic Shop Item Card
 * ============================================================================ */
export function ShibuyaMerchCard({
  cost,
  canBuy,
  sold,
  compact = false,
  categoryTag,
  accentHex,
  artwork,
  name,
  description,
  onClick,
}: {
  cost: number;
  canBuy: boolean;
  sold: boolean;
  compact?: boolean;
  categoryTag: string;
  accentHex: string;
  artwork: ReactNode;
  name: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!canBuy}
      onClick={onClick}
      className={`shb-merch-card w-full text-left ${
        compact ? 'h-[130px]' : 'h-[154px]'
      } ${!canBuy && !sold ? 'brightness-[0.82]' : ''}`}
      style={{
        borderColor: sold
          ? 'rgba(148,163,184,0.4)'
          : canBuy
            ? 'rgba(255,255,255,0.92)'
            : 'rgba(148,163,184,0.45)',
      }}
    >
      {/* Top Row: Yellow Angled Price Tag Left + Category Tag Right */}
      <div className="relative z-10 flex items-center justify-between gap-1 px-1.5 pt-1.5">
        <span
          className={`ctr-font-mono inline-flex -skew-x-8 items-center border border-[#06070b] px-1.5 py-[3px] text-[8.5px] leading-none font-black shadow-[1.5px_1.5px_0_#06070b] ${
            canBuy ? 'bg-[#f3e600] text-[#06070b]' : 'bg-[#2a0c16] text-rose-300'
          }`}
        >
          <span className="inline-block skew-x-8">{!canBuy && !sold ? `NEED ${cost}G` : `${cost}G`}</span>
        </span>
        <span
          className="ctr-font-mono inline-flex items-center truncate px-1.5 py-[3px] text-[7px] leading-none font-black text-[#06070b] uppercase"
          style={{ backgroundColor: accentHex }}
        >
          {categoryTag}
        </span>
      </div>

      {/* Center Glowing Artwork */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center py-0.5">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute rounded-full opacity-55 blur-md ${
            compact ? 'h-9 w-9' : 'h-11 w-11'
          }`}
          style={{ background: `radial-gradient(circle, ${accentHex} 0%, transparent 72%)` }}
        />
        <div className={`relative z-10 flex items-center justify-center ${sold ? 'opacity-35 grayscale' : ''}`}>
          {artwork}
        </div>
      </div>

      {/* Bottom Name & Effect */}
      <div
        className={`relative z-10 bg-[#070910]/96 px-1.5 text-center ${compact ? 'py-1' : 'py-1.5'}`}
        style={{ borderTop: `2px solid ${accentHex}99` }}
      >
        <div className="ns-font-comic line-clamp-1 text-[10.5px] leading-tight tracking-wide text-white uppercase">
          {name}
        </div>
        <div className="mt-0.5 line-clamp-2 text-[8.5px] leading-tight font-semibold text-slate-200">
          {description}
        </div>
      </div>

      {sold && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#070910]/78">
          <span className="ns-font-comic -rotate-12 border-2 border-[#ff1e5a] bg-[#090b10] px-2.5 py-0.5 text-[11px] font-black tracking-widest text-[#ff1e5a] uppercase shadow-[3px_3px_0_#000]">
            SOLD OUT
          </span>
        </div>
      )}
    </button>
  );
}

/* ============================================================================
 * 7. SHIBUYA SQUAD SLOT — Pure Vector Battle Relay Portrait Tile
 * ============================================================================ */
export function ShibuyaSquadSlot({
  portraitUrl,
  alt,
  archetype,
  isActive,
  canSwitch,
  actionLocked,
  costLabel,
  shatterStacks = 0,
  isCross = false,
  ariaLabel,
  onClick,
}: {
  portraitUrl: string;
  alt: string;
  archetype: StatArchetype;
  isActive: boolean;
  canSwitch: boolean;
  actionLocked: boolean;
  costLabel: string;
  shatterStacks?: number;
  isCross?: boolean;
  ariaLabel: string;
  onClick: () => void;
}) {
  const hasShatter = !isActive && shatterStacks > 0;
  return (
    <button
      type="button"
      disabled={isActive || !canSwitch || actionLocked}
      aria-label={ariaLabel}
      onClick={onClick}
      className={`shb-squad-slot ctr-touch-expand group h-[54px] w-[48px] shrink-0 active:scale-95 ${
        isActive ? 'shb-squad-slot-active' : ''
      } ${
        !isActive && !canSwitch
          ? 'opacity-45 grayscale-[30%]'
          : !isActive && actionLocked
            ? 'cursor-wait brightness-90'
            : ''
      }`}
    >
      {/* Portrait Cutout */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0a0d16]">
        <img
          src={portraitUrl}
          className="h-[115%] w-[115%] translate-y-[4%] object-contain object-top drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
          alt={alt}
        />
      </div>

      {/* Bottom Integrated Tag Bar */}
      <div
        className={`flex h-[14px] w-full shrink-0 items-center justify-center border-t border-[#06070b] ${
          isActive
            ? 'bg-[#f3e600] text-[#060709]'
            : costLabel === 'FREE'
              ? 'bg-[#00e5ff] text-[#060709]'
              : 'bg-[#171e30] text-white'
        }`}
      >
        <span className="ns-font-comic whitespace-nowrap text-[7.5px] leading-none font-black tracking-tight uppercase">
          {costLabel}
        </span>
      </div>

      {/* Archetype Icon Corner Badge */}
      <img
        src={artUrl(ART_MANIFEST.stats[archetype])}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 -right-1.5 z-30 h-[18px] w-[18px] object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.98)]"
      />

      {/* Cross-Combo Indicator */}
      {isCross && !hasShatter && (
        <span className="pointer-events-none absolute -top-1.5 -left-1 z-30 h-2.5 w-2.5 rotate-45 border border-[#06070b] bg-[#00e5ff] shadow-[1px_1px_0_#06070b]" />
      )}

      {/* Sigil Shatter Stack Badge */}
      {hasShatter && (
        <span
          className={`ctr-font-mono pointer-events-none absolute -top-2 -left-1 z-30 -skew-x-7 border border-[#06070b] bg-[#090b10] px-1 text-[8px] leading-[12px] font-black shadow-[1.5px_1.5px_0_#06070b] ${
            shatterStacks >= 5 ? 'text-rose-300' : 'text-[#f3e600]'
          }`}
        >
          ×{shatterStacks}
        </span>
      )}
    </button>
  );
}

/* ============================================================================
 * 8. SHIBUYA SKILL CARD — Pure Vector Battle Cooldown Skill Card
 * ============================================================================ */
export function ShibuyaSkillCard({
  apLabel,
  apTaxed,
  comboTag,
  comboTagClass,
  icon,
  cooldown,
  primaryMetric,
  secondaryMetric,
  accentHex,
  highlightTone,
  disabled,
  dimmed,
  actionLocked,
  ariaLabel,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onClick,
}: {
  apLabel: string;
  apTaxed: boolean;
  comboTag: string | null;
  comboTagClass?: string;
  icon: ReactNode;
  cooldown: number;
  primaryMetric: string;
  secondaryMetric: string;
  accentHex: string;
  highlightTone: 'cross' | 'chain' | 'inspect' | null;
  disabled: boolean;
  dimmed: boolean;
  actionLocked: boolean;
  ariaLabel: string;
  onPointerDown?: () => void;
  onPointerUp?: () => void;
  onPointerCancel?: () => void;
  onPointerLeave?: () => void;
  onClick: () => void;
}) {
  const onCd = cooldown > 0;
  const glowStyle: CSSProperties =
    highlightTone === 'cross'
      ? { borderColor: '#00e5ff', boxShadow: '2.5px 2.5px 0 #06070b, 0 0 10px rgba(0,229,255,0.55)' }
      : highlightTone === 'chain' || highlightTone === 'inspect'
        ? { borderColor: '#f3e600', boxShadow: '2.5px 2.5px 0 #06070b, 0 0 10px rgba(243,230,0,0.55)' }
        : {};

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={onPointerLeave}
      onClick={onClick}
      className={`shb-skill-card h-[90px] w-full pb-1.5 ${
        dimmed
          ? 'opacity-45 grayscale-[35%]'
          : actionLocked
            ? 'cursor-wait brightness-90'
            : ''
      }`}
      style={glowStyle}
    >
      {/* Top Strip: Left AP Badge + Right Combo Tag */}
      <div className="flex w-full items-start justify-between">
        <span
          className={`ns-font-comic inline-flex min-w-[20px] items-center justify-center border-r-2 border-b-2 border-[#06070b] px-1 py-[2px] text-[10px] leading-none font-black ${
            apTaxed ? 'bg-[#ff1e5a] text-white' : 'bg-[#f3e600] text-[#06070b]'
          }`}
        >
          {apLabel}
        </span>
        {comboTag && (
          <span
            className={`ctr-font-mono mt-0.5 mr-0.5 inline-flex items-center px-1.5 py-[3px] text-[6.5px] leading-none font-black uppercase shadow-[1px_1px_0_#06070b] ${
              comboTagClass ?? 'bg-[#f3e600] text-[#06070b]'
            }`}
          >
            {comboTag}
          </span>
        )}
      </div>

      {/* Center Skill Icon */}
      <span className="relative z-10 flex h-8 w-8 items-center justify-center">
        <span className={onCd ? 'opacity-28 grayscale' : ''}>{icon}</span>
        {onCd && (
          <span className="ns-font-comic ns-text-stroke absolute inset-0 flex items-center justify-center text-[16px] text-white">
            {cooldown}
          </span>
        )}
      </span>

      {/* Metric Readout */}
      <div className="relative z-10 flex w-full flex-col items-center px-1 leading-none">
        <span className="ctr-font-mono w-full truncate text-center text-[10px] font-black text-white">
          {onCd ? `${cooldown}T` : primaryMetric}
        </span>
        <span className="mt-[2px] w-full truncate text-center text-[7px] font-bold tracking-wide text-slate-200 uppercase">
          {onCd ? 'COOLDOWN' : secondaryMetric}
        </span>
      </div>

      {/* Bottom Archetype Neon Rail */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
        style={{ background: accentHex, boxShadow: `0 0 6px ${accentHex}` }}
      />
    </button>
  );
}

/* ============================================================================
 * 9. SHIBUYA AP CORE — Crisp Geometric SVG Starburst Action-Point Badge
 * ============================================================================ */
export function ShibuyaApCore({ ap }: { ap: number }) {
  return (
    <div
      aria-label={`Action points ${ap}`}
      className="relative flex h-[54px] w-[54px] shrink-0 flex-col items-center justify-center"
    >
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        shapeRendering="geometricPrecision"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[2.5px_2.5px_0_#06070b]"
      >
        <defs>
          <linearGradient id="shb-ap-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b2238" />
            <stop offset="100%" stopColor="#090b12" />
          </linearGradient>
        </defs>
        {/* Pop Magenta Offset Star */}
        <polygon
          points="32,2 40,12 54,10 52,24 62,32 52,40 54,54 40,52 32,62 24,52 10,54 12,40 2,32 12,24 10,10 24,12"
          fill="#ff1e5a"
          transform="translate(2,2)"
        />
        {/* Main Dark Inked Starburst with Cyber-Yellow Rim */}
        <polygon
          points="32,2 40,12 54,10 52,24 62,32 52,40 54,54 40,52 32,62 24,52 10,54 12,40 2,32 12,24 10,10 24,12"
          fill="url(#shb-ap-bg)"
          stroke="#f3e600"
          strokeWidth="2.5"
          strokeLinejoin="miter"
        />
      </svg>
      <span
        className="ns-font-comic relative z-10 text-[24px] font-black text-[#f3e600] drop-shadow-[0_1.5px_0_#06070b]"
        style={{ lineHeight: 1 }}
      >
        {ap}
      </span>
    </div>
  );
}

/* ============================================================================
 * 10. SHIBUYA ENEMY BAR — Asymmetric Vector Enemy Telemetry Header (Battle)
 * ============================================================================ */
export function ShibuyaEnemyBar({
  name,
  tierBadge,
  accentHex = '#ff1e5a',
  shownHp,
  maxHp,
  hpPct,
  trailPct,
  shownGuard,
  guardPct,
  phaseThresholds,
  triggeredThresholds,
  poise,
  enragePct = 0,
}: {
  name: string;
  tierBadge: { label: string; cls: string } | null;
  accentHex?: string;
  shownHp: number;
  maxHp: number;
  hpPct: number;
  trailPct: number;
  shownGuard: number;
  guardPct: number;
  phaseThresholds?: readonly number[];
  triggeredThresholds?: readonly number[];
  poise?: {
    current: number;
    max: number;
    stunnedTurns: number;
    ccImmuneTurns: number;
  } | null;
  enragePct?: number;
}) {
  const showResilienceRow = Boolean(poise && poise.max > 0) || enragePct > 0;
  const poisePct =
    poise && poise.max > 0 ? Math.max(0, Math.min(100, (poise.current / poise.max) * 100)) : 0;

  return (
    <div
      className="shb-enemy-bar w-full px-2.5 py-2"
      style={{ '--shb-enemy-accent': accentHex } as CSSProperties}
    >
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {tierBadge && (
            <span
              className={`ctr-font-mono inline-flex shrink-0 -skew-x-8 items-center px-1.5 py-[3px] text-[7px] leading-none font-black uppercase shadow-[1.5px_1.5px_0_#06070b] ${tierBadge.cls}`}
            >
              <span className="inline-block skew-x-8">{tierBadge.label}</span>
            </span>
          )}
          <span className="ns-font-comic min-w-0 truncate text-[12.5px] leading-none tracking-wide text-white uppercase drop-shadow-[0_1.5px_0_#06070b]">
            {name}
          </span>
        </div>
        <div className="flex shrink-0 items-baseline gap-1.5 leading-none">
          {shownGuard > 0 && (
            <span className="ctr-font-mono text-[8.5px] font-black text-[#00e5ff]">
              +{shownGuard.toLocaleString('en-US')} GRD
            </span>
          )}
          <span className="ctr-font-mono text-[10px] font-black text-white">
            {shownHp.toLocaleString('en-US')}
            <span className="font-semibold text-white/55">/{maxHp.toLocaleString('en-US')}</span>
          </span>
        </div>
      </div>

      {/* Skewed Crimson HP Track + Delayed Gold Damage Trail + Phase Break Ticks + Cyan Guard */}
      <div
        className={`ns-battle-hp-track relative mt-1.5 h-[9px] w-full ${
          shownGuard > 0 ? 'border border-sky-300/85' : 'border border-white/70'
        }`}
      >
        <div className="ns-battle-hp-trail" style={{ width: `${trailPct}%` }} />
        <div className="ns-battle-hp-fill-enemy" style={{ width: `${hpPct}%` }} />
        {phaseThresholds?.map((pct) => {
          const crossed = triggeredThresholds?.includes(pct) ?? false;
          return (
            <span
              key={pct}
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 bottom-0 z-[3] w-[1.5px] ${
                crossed ? 'bg-black/55' : 'bg-[#f3e600] shadow-[0_0_4px_rgba(243,230,0,0.85)]'
              }`}
              style={{ left: `${pct}%` }}
            />
          );
        })}
        {shownGuard > 0 && (
          <div
            className="ns-battle-guard-fill absolute bottom-0 left-0 z-[2]"
            style={{ width: `${guardPct}%`, height: '3px' }}
          />
        )}
      </div>

      {/* Compact Boss Resilience Strip: Poise / Staggered Stun / CC Immunity + Soft Enrage */}
      {showResilienceRow && (
        <div className="relative z-10 mt-1 flex flex-nowrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {poise && poise.max > 0 && (
              poise.stunnedTurns > 0 ? (
                <span className="ctr-font-mono inline-flex shrink-0 items-center gap-1 border border-[#00e5ff] bg-[#00e5ff]/20 px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#00e5ff] uppercase animate-pulse">
                  STUNNED {poise.stunnedTurns}T · +25% DMG
                </span>
              ) : (
                <>
                  <span className="ctr-font-mono shrink-0 text-[7px] leading-none font-black tracking-wider text-amber-300 uppercase">
                    POISE
                  </span>
                  <div
                    className={`relative h-[5px] min-w-[44px] flex-1 max-w-[138px] overflow-hidden border bg-[#06080f] ${
                      poise.ccImmuneTurns > 0 ? 'border-slate-500/60 opacity-65' : 'border-amber-400/70'
                    }`}
                  >
                    <div
                      className="h-full transition-[width] duration-150"
                      style={{
                        width: `${poisePct}%`,
                        background:
                          poise.ccImmuneTurns > 0
                            ? '#94a3b8'
                            : 'linear-gradient(90deg, #f97316 0%, #f3e600 100%)',
                      }}
                    />
                  </div>
                  <span className="ctr-font-mono shrink-0 text-[7.5px] leading-none font-black text-amber-200 tabular-nums">
                    {poise.current}/{poise.max}
                  </span>
                  {poise.ccImmuneTurns > 0 && (
                    <span className="ctr-font-mono shrink-0 border border-violet-300/70 bg-violet-950/85 px-1 py-[1.5px] text-[6.8px] leading-none font-black text-violet-200 uppercase">
                      CC IMM {poise.ccImmuneTurns}T
                    </span>
                  )}
                </>
              )
            )}
          </div>

          {enragePct > 0 && (
            <span className="ctr-font-mono shrink-0 border border-[#ff1e5a] bg-[#ff1e5a]/25 px-1.5 py-[2px] text-[7.5px] leading-none font-black text-rose-200 uppercase">
              ENRAGE +{enragePct}%
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 11. SHIBUYA VECTOR MICRO-ICONS & AP PIPS (Zero Ugly OS Emojis!)
 * ============================================================================ */
export function ShibuyaBoltIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      fill="none"
    >
      <path
        d="M9.6 1.2L3.2 9.1H7.4L6.2 14.8L12.8 6.9H8.6L9.6 1.2Z"
        fill="currentColor"
        stroke="#06070b"
        strokeWidth="1.25"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ShibuyaSwapIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      fill="none"
    >
      <path
        d="M2.5 5.5H12.5M12.5 5.5L9.8 2.8M12.5 5.5L9.8 8.2M13.5 10.5H3.5M3.5 10.5L6.2 7.8M3.5 10.5L6.2 13.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ShibuyaApPips({ ap, maxBaseAp = 3 }: { ap: number; maxBaseAp?: number }) {
  const displaySlots = Math.max(maxBaseAp, Math.min(5, ap));
  const overflowMode = ap > 5;
  const empty = ap <= 0;

  return (
    <div
      aria-label={`Action Points: ${ap} available`}
      className={`inline-flex h-[24px] shrink-0 items-center gap-1 border-2 px-1.5 shadow-[2px_2px_0_#06070b] transition-colors ${
        empty
          ? 'border-white/25 bg-[#0b0e16]/85 text-slate-400'
          : 'border-[#f3e600] bg-[#131726] text-[#f3e600]'
      }`}
    >
      <img
        src={artUrl(ART_MANIFEST.hud.apOrb)}
        alt=""
        aria-hidden="true"
        className={`h-4 w-4 shrink-0 object-contain drop-shadow-[0_1px_2px_#000] ${empty ? 'opacity-40 grayscale' : ''}`}
      />
      {overflowMode ? (
        <span className="ctr-font-mono text-[10px] leading-none font-black text-[#f3e600]">
          ×{ap} AP
        </span>
      ) : (
        <>
          <span className="flex items-center gap-[3px]">
            {Array.from({ length: displaySlots }).map((_, i) => {
              const filled = i < ap;
              return (
                <span
                  key={i}
                  className={`h-[10px] w-[7px] -skew-x-12 border transition-all duration-150 ${
                    filled
                      ? 'border-[#06070b] bg-[#f3e600] shadow-[0_0_6px_rgba(243,230,0,0.7)]'
                      : 'border-white/30 bg-white/10'
                  }`}
                />
              );
            })}
          </span>
          <span
            className={`ctr-font-mono ml-0.5 text-[9px] leading-none font-black ${
              empty ? 'text-slate-400' : 'text-white'
            }`}
          >
            {ap}
            <span className="text-[7.5px] font-bold text-slate-400"> AP</span>
          </span>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 12. SHIBUYA SPOTLIGHT SKILL CARD — Wide Center-Focus Swipe-Up Skill Card
 * ============================================================================ */
export function ShibuyaSpotlightSkillCard({
  name,
  apLabel,
  apTaxed,
  coachTag,
  coachTone,
  icon,
  cooldown,
  lockedTurns = 0,
  primaryMetric,
  effectLine,
  accentHex,
  highlightTone,
  isCenter,
  swipeCastReady,
  canCast,
  dimmed,
  actionLocked,
  hotkey,
  ariaLabel,
  onClick,
}: {
  name: string;
  apLabel: string;
  apTaxed: boolean;
  coachTag: string | null;
  coachTone?: 'yellow' | 'cyan' | 'pink' | 'mint' | 'violet';
  icon: ReactNode;
  cooldown: number;
  lockedTurns?: number;
  primaryMetric: string;
  effectLine: string;
  accentHex: string;
  highlightTone: 'cross' | 'chain' | 'block' | 'inspect' | null;
  isCenter: boolean;
  swipeCastReady?: boolean;
  canCast: boolean;
  dimmed: boolean;
  actionLocked: boolean;
  hotkey?: string;
  ariaLabel: string;
  onClick?: () => void;
}) {
  const onCd = cooldown > 0;
  const isJammed = lockedTurns > 0;
  const coachClass =
    coachTone === 'cyan'
      ? 'bg-[#00e5ff] text-[#06070b]'
      : coachTone === 'pink'
        ? 'bg-[#ff1e5a] text-white'
        : coachTone === 'mint'
          ? 'bg-[#34d399] text-[#06070b]'
          : coachTone === 'violet'
            ? 'bg-[#a78bfa] text-[#06070b]'
            : 'bg-[#f3e600] text-[#06070b]';

  const glowStyle: CSSProperties = swipeCastReady
    ? {
        borderColor: '#f3e600',
        boxShadow: '0 0 0 2px #06070b, 0 0 20px rgba(243,230,0,0.85), 4px 4px 0 #ff1e5a',
      }
    : !isCenter
      ? { borderColor: 'rgba(255,255,255,0.42)' }
      : dimmed
        ? {
            borderColor: 'rgba(148,163,184,0.6)',
            background:
              'repeating-linear-gradient(-32deg, rgba(255,255,255,0.03) 0 6px, transparent 6px 14px), linear-gradient(165deg, #12151f 0%, #0a0c12 100%)',
          }
        : highlightTone === 'cross'
          ? { borderColor: '#00e5ff', boxShadow: '3px 3px 0 #06070b, 0 0 14px rgba(0,229,255,0.55)' }
          : highlightTone === 'block'
            ? { borderColor: '#34d399', boxShadow: '3px 3px 0 #06070b, 0 0 12px rgba(52,211,153,0.5)' }
            : highlightTone === 'chain' || highlightTone === 'inspect'
              ? { borderColor: '#f3e600', boxShadow: '3px 3px 0 #06070b, 0 0 14px rgba(243,230,0,0.55)' }
              : { borderColor: 'rgba(255,255,255,0.92)' };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={`shb-spotlight-card relative flex h-[96px] w-full flex-col justify-between overflow-hidden text-left select-none desktop:h-[94px] ${
        canCast && !actionLocked ? 'hover:-translate-y-0.5 hover:brightness-110' : ''
      } ${actionLocked ? 'cursor-wait brightness-90' : ''} ${swipeCastReady ? 'shb-swipe-cast-ready' : ''}`}
      style={glowStyle}
    >
      {/* Top Row: Skill Name + Crisp AP Cost Pill (hotkey moves to bottom-right on desktop so title never clips!) */}
      <div className="relative z-10 flex w-full items-center justify-between gap-1 border-b border-white/12 bg-[#0a0d17] px-2 py-1 desktop:px-2">
        <span className="flex min-w-0 items-center gap-1">
          <span
            aria-hidden="true"
            className="h-2 w-[3px] shrink-0"
            style={{ backgroundColor: dimmed ? '#64748b' : accentHex }}
          />
          <span
            className={`ns-font-comic min-w-0 truncate text-[10.5px] leading-none tracking-wide uppercase desktop:text-[10px] ${
              dimmed ? 'text-slate-400' : 'text-white'
            }`}
          >
            {name}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span
            className={`ctr-font-mono inline-flex shrink-0 items-center gap-0.5 -skew-x-10 border border-[#06070b] px-1.5 py-[3px] text-[8.5px] leading-none font-black shadow-[1.5px_1.5px_0_#06070b] ${
              apTaxed
                ? 'bg-[#ff1e5a] text-white'
                : canCast
                  ? 'bg-[#f3e600] text-[#06070b]'
                  : 'bg-[#1c2233] text-slate-400'
            }`}
          >
            <span className="inline-flex skew-x-10 items-center gap-0.5">
              <ShibuyaBoltIcon
                className={`h-2.5 w-2.5 ${apTaxed ? 'text-[#f3e600]' : canCast ? 'text-[#06070b]' : 'text-slate-400'}`}
              />
              <span>{apLabel}</span>
            </span>
          </span>
        </span>
      </div>

      {/* Middle Row: Skill Icon + Clear Metric & Effect Line */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center gap-2 px-2 py-1 desktop:gap-1.5 desktop:px-2">
        <span
          className="relative flex h-[40px] w-[40px] shrink-0 items-center justify-center border-2 bg-[#070910] shadow-[2px_2px_0_#06070b] desktop:h-[36px] desktop:w-[36px]"
          style={{ borderColor: isJammed ? '#e879f9' : onCd || dimmed ? 'rgba(148,163,184,0.38)' : `${accentHex}cc` }}
        >
          <span className={isJammed || onCd || dimmed ? 'opacity-28 grayscale' : ''}>{icon}</span>
          {(onCd || isJammed) && (
            <span className={`ns-font-comic ns-text-stroke absolute inset-0 flex items-center justify-center ${isJammed ? 'text-[10px] text-[#e879f9]' : 'text-[17px] text-white'}`}>
              {isJammed ? 'LOCK' : cooldown}
            </span>
          )}
        </span>

        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div
            className={`ctr-font-mono truncate text-[12.5px] leading-tight font-black desktop:text-[11.5px] ${
              isJammed ? 'text-[#f0abfc]' : dimmed ? 'text-slate-300' : 'text-white'
            }`}
          >
            {isJammed ? `LOCKED ${lockedTurns}` : onCd ? `CD ${cooldown}` : primaryMetric}
          </div>
          {(isJammed || onCd || effectLine) && (
            <div
              className={`mt-0.5 line-clamp-1 text-[8.5px] leading-tight font-semibold desktop:text-[8.5px] ${
                dimmed ? 'text-slate-400' : 'text-slate-200'
              }`}
            >
              {isJammed ? 'JAMMED' : onCd ? `WAIT ${cooldown} TURN` : effectLine}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Plain Coaching Badge + Desktop Hotkey / Mobile Swipe Cue */}
      <div className="relative z-10 flex w-full items-center justify-between gap-1 px-2 pb-1.5">
        {coachTag ? (
          <span
            className={`ctr-font-mono inline-flex -skew-x-8 items-center px-1.5 py-[3px] text-[7.5px] leading-none font-black uppercase shadow-[1.5px_1.5px_0_#06070b] ${coachClass}`}
          >
            <span className="skew-x-8">{coachTag}</span>
          </span>
        ) : (
          <span
            className="ctr-font-mono text-[7.5px] leading-none font-black uppercase"
            style={{ color: isJammed ? '#e879f9' : dimmed ? '#94a3b8' : accentHex }}
          >
            {isJammed ? 'JAMMED' : onCd ? 'COOLDOWN' : canCast ? 'READY' : 'NEED AP'}
          </span>
        )}

        {hotkey && (
          <kbd className="ctr-keycap hidden !h-[15px] !min-w-[15px] !px-1 !text-[7.5px] desktop:inline-flex">
            {hotkey}
          </kbd>
        )}

        {isCenter && canCast && !actionLocked && (
          <span
            className={`ctr-font-mono shrink-0 text-[8px] leading-none font-black uppercase desktop:hidden ${
              swipeCastReady ? 'text-[#f3e600]' : 'text-slate-400'
            }`}
          >
            {swipeCastReady ? '▲ RELEASE!' : '▲'}
          </span>
        )}
      </div>

      {/* Bottom Archetype Neon Rail */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
        style={{
          background: dimmed ? 'rgba(148,163,184,0.45)' : accentHex,
          boxShadow: dimmed ? 'none' : `0 0 8px ${accentHex}`,
        }}
      />
    </button>
  );
}
