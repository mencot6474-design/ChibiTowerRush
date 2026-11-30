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
 * 4. SHIBUYA ENCOUNTER CARD — Tall Vertical Path Picker Card (Thumb Zone)
 * ============================================================================ */
export function ShibuyaEncounterCard({
  kicker,
  title,
  stakesLabel,
  accentHex,
  darkKickerText = true,
  isBoss = false,
  isCenter = false,
  artwork,
  subtitle,
  onClick,
}: {
  kicker: string;
  title: string;
  stakesLabel: string;
  accentHex: string;
  darkKickerText?: boolean;
  isBoss?: boolean;
  isCenter?: boolean;
  artwork: ReactNode;
  subtitle?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shb-encounter-card group min-h-[44px] text-center focus-visible:outline-2 focus-visible:outline-[#f3e600] ${
        isBoss
          ? 'mx-auto h-[206px] w-[76%] max-w-[264px]'
          : isCenter
            ? 'h-[188px] w-full -translate-y-1.5'
            : 'h-[182px] w-full'
      }`}
      style={{
        borderColor: isBoss || isCenter ? accentHex : 'rgba(255,255,255,0.9)',
        boxShadow: isBoss
          ? `4px 4px 0 #06070b, 0 0 22px ${accentHex}55`
          : isCenter
            ? `3.5px 3.5px 0 #06070b, 0 0 14px ${accentHex}44`
            : '3px 3px 0 #06070b, 0 8px 16px rgba(0,0,0,0.82)',
      }}
    >
      {/* Top Category Strip */}
      <div
        className="relative z-20 flex h-[22px] w-full shrink-0 items-center justify-between px-1.5"
        style={{
          background: `linear-gradient(90deg, ${accentHex} 0%, ${accentHex}dd 100%)`,
          borderBottom: '2px solid #06070b',
          color: darkKickerText ? '#06070b' : '#ffffff',
        }}
      >
        <span className="ns-font-comic truncate text-[9px] leading-none font-black tracking-[0.06em] uppercase italic">
          {kicker}
        </span>
        <span className="ctr-font-mono text-[8px] leading-none font-black opacity-80">›</span>
      </div>

      {/* Visual Stage Window */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-1 py-1.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-75 transition-opacity group-hover:opacity-100"
          style={{
            background: `radial-gradient(circle at 50% 56%, ${accentHex}38 0%, rgba(9,11,18,0.18) 58%, rgba(6,7,11,0.72) 100%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="jm-ground-shadow pointer-events-none absolute bottom-1.5 left-1/2 h-3 w-[68%] -translate-x-1/2"
        />
        <div className="relative z-10 flex h-full w-full items-center justify-center transition-transform duration-150 group-hover:-translate-y-1">
          {artwork}
        </div>
      </div>

      {/* Bottom Nameplate + Stakes Micro-Tag */}
      <div
        className="relative z-20 flex shrink-0 flex-col items-center justify-center gap-0.5 bg-[#070910]/96 px-1.5 pt-1.5 pb-1.5"
        style={{ borderTop: `2px solid ${accentHex}aa` }}
      >
        <div
          className={`ns-font-comic line-clamp-2 flex min-h-[22px] w-full items-center justify-center text-center leading-[1.08] tracking-wide text-white uppercase ${
            isBoss ? 'text-[12.5px]' : 'text-[9.5px]'
          }`}
        >
          {title}
        </div>
        {isBoss && subtitle ? (
          <div className="ctr-font-mono inline-flex max-w-full items-center gap-1 border border-[#ff1e5a]/70 bg-[#240914] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-rose-200 uppercase">
            <img src={artUrl(ART_MANIFEST.hud.enemyNuke)} className="h-2.5 w-2.5 shrink-0 object-contain" alt="" />
            <span className="truncate">{subtitle}</span>
          </div>
        ) : (
          <span
            className="ctr-font-mono truncate text-[7.5px] leading-none font-black tracking-wider uppercase"
            style={{ color: accentHex }}
          >
            {stakesLabel}
          </span>
        )}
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
          className={`ctr-font-mono -skew-x-8 border border-[#06070b] px-1.5 py-[2px] text-[8.5px] leading-none font-black shadow-[1.5px_1.5px_0_#06070b] ${
            canBuy ? 'bg-[#f3e600] text-[#06070b]' : 'bg-[#2a0c16] text-rose-300'
          }`}
        >
          <span className="inline-block skew-x-8">{cost}G</span>
        </span>
        <span
          className="ctr-font-mono truncate px-1.5 py-[2px] text-[6.8px] leading-none font-black text-[#06070b] uppercase"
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
        <div className="ns-font-comic line-clamp-1 text-[9.5px] leading-tight tracking-wide text-white uppercase">
          {name}
        </div>
        <div className="mt-0.5 line-clamp-2 text-[7.5px] leading-tight font-semibold text-slate-300">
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
            className={`ctr-font-mono mt-0.5 mr-0.5 px-1 py-[1px] text-[6.5px] leading-none font-black uppercase shadow-[1px_1px_0_#06070b] ${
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
}) {
  return (
    <div
      className="shb-enemy-bar w-full px-2.5 py-2"
      style={{ '--shb-enemy-accent': accentHex } as CSSProperties}
    >
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {tierBadge && (
            <span
              className={`ctr-font-mono shrink-0 -skew-x-8 px-1.5 py-[2px] text-[7px] leading-none font-black uppercase shadow-[1.5px_1.5px_0_#06070b] ${tierBadge.cls}`}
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

      {/* Skewed Crimson HP Track + Delayed Gold Damage Trail + Cyan Guard */}
      <div
        className={`ns-battle-hp-track relative mt-1.5 h-[9px] w-full ${
          shownGuard > 0 ? 'border border-sky-300/85' : 'border border-white/70'
        }`}
      >
        <div className="ns-battle-hp-trail" style={{ width: `${trailPct}%` }} />
        <div className="ns-battle-hp-fill-enemy" style={{ width: `${hpPct}%` }} />
        {shownGuard > 0 && (
          <div
            className="ns-battle-guard-fill absolute bottom-0 left-0 z-[2]"
            style={{ width: `${guardPct}%`, height: '3px' }}
          />
        )}
      </div>
    </div>
  );
}
