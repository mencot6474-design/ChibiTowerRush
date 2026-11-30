import type { ChibiTrait, RarityTier } from '../../game/GameTypes';

export interface RarityTileStyle {
  border: string;
  accentBar: string;
  bg: string;
  star: string;
  badge: string;
}

export interface ChibiCardVisualTheme {
  /** Custom rich inner gradient replacing flat grey PNG centers behind chibi sprites. */
  innerBg: string;
  /** Radiant ambient aura behind sprite. */
  glowBg: string;
  /** Accent hex for borders/highlights. */
  accentHex: string;
  /** Optional GPU-only foil sweep class ('ns-foil-apex' for ★7, 'ns-foil-overlord' for ★6). */
  foilClass: string;
  /** Unmistakable signature badge for ★6 OVERLORD & ★7 APEX units (null for ★1–★5). */
  signatureBadge: {
    label: string;
    short: string;
    bg: string;
    text: string;
    border: string;
  } | null;
}

const TRAIT_HEX_MAP: Record<ChibiTrait, { hi: string; mid: string; lo: string }> = {
  crimson: { hi: '#ff2a6d', mid: '#63102b', lo: '#12070d' },
  frost: { hi: '#38bdf8', mid: '#0d3659', lo: '#070f18' },
  chrono: { hi: '#c9f31d', mid: '#38460e', lo: '#0d1107' },
  abyss: { hi: '#a855f7', mid: '#3b1566', lo: '#0d0716' },
  eclipse: { hi: '#fb923c', mid: '#56220e', lo: '#120a07' },
  astral: { hi: '#00e5ff', mid: '#0c3b54', lo: '#070f17' },
};

/**
 * Generates custom, high-contrast Neo-Shibuya card inner coloring per Rarity + Trait
 * so UI Kit frames never look flat grey, and ★6 Overlords & ★7 Apex Gods have an
 * unmistakable signature visual identity everywhere they appear.
 */
export function getChibiCardTheme(rarity: RarityTier, trait: ChibiTrait): ChibiCardVisualTheme {
  const t = TRAIT_HEX_MAP[trait] ?? TRAIT_HEX_MAP.astral;

  if (rarity >= 7) {
    return {
      innerBg: `radial-gradient(ellipse 95% 70% at 50% 24%, ${t.hi}58 0%, rgba(139,92,246,0.34) 44%, rgba(14,10,28,0.96) 86%), linear-gradient(150deg, #2b1d0a 0%, #1c1038 52%, #071926 100%)`,
      glowBg: `radial-gradient(circle, rgba(243,230,0,0.42) 0%, ${t.hi}38 45%, transparent 74%)`,
      accentHex: '#ffd426',
      foilClass: 'ns-foil-apex',
      signatureBadge: {
        label: '★7 APEX',
        short: 'APEX',
        bg: 'linear-gradient(95deg, #f3e600 0%, #00e5ff 52%, #c084fc 100%)',
        text: '#070709',
        border: '#ffffff',
      },
    };
  }

  if (rarity === 6) {
    return {
      innerBg: `radial-gradient(ellipse 90% 68% at 50% 28%, rgba(255,30,110,0.44) 0%, ${t.mid}cc 52%, #0e0710 92%), linear-gradient(155deg, #3c0b1e 0%, #1a0b15 62%, #0b0810 100%)`,
      glowBg: `radial-gradient(circle, rgba(255,30,110,0.44) 0%, rgba(245,158,11,0.22) 48%, transparent 74%)`,
      accentHex: '#ff1e6e',
      foilClass: 'ns-foil-overlord',
      signatureBadge: {
        label: '★6 OVERLORD',
        short: 'OVL',
        bg: 'linear-gradient(95deg, #ff1e6e 0%, #f97316 100%)',
        text: '#ffffff',
        border: '#ffd426',
      },
    };
  }

  if (rarity === 5) {
    return {
      innerBg: `radial-gradient(ellipse 88% 64% at 50% 30%, rgba(243,230,0,0.28) 0%, ${t.mid}aa 56%, ${t.lo} 94%)`,
      glowBg: `radial-gradient(circle, rgba(243,230,0,0.34) 0%, transparent 70%)`,
      accentHex: '#f3e600',
      foilClass: '',
      signatureBadge: null,
    };
  }

  if (rarity === 4) {
    return {
      innerBg: `radial-gradient(ellipse 85% 62% at 50% 32%, rgba(168,85,247,0.30) 0%, ${t.mid}88 58%, ${t.lo} 95%)`,
      glowBg: `radial-gradient(circle, rgba(168,85,247,0.28) 0%, transparent 70%)`,
      accentHex: '#c084fc',
      foilClass: '',
      signatureBadge: null,
    };
  }

  if (rarity === 3) {
    return {
      innerBg: `radial-gradient(ellipse 85% 62% at 50% 32%, rgba(56,189,248,0.24) 0%, ${t.mid}78 60%, ${t.lo} 96%)`,
      glowBg: `radial-gradient(circle, rgba(56,189,248,0.22) 0%, transparent 70%)`,
      accentHex: '#38bdf8',
      foilClass: '',
      signatureBadge: null,
    };
  }

  return {
    innerBg: `radial-gradient(ellipse 85% 62% at 50% 35%, ${t.hi}22 0%, ${t.mid}55 58%, ${t.lo} 96%)`,
    glowBg: `radial-gradient(circle, ${t.hi}18 0%, transparent 70%)`,
    accentHex: t.hi,
    foilClass: '',
    signatureBadge: null,
  };
}

export function rarityTileClasses(rarity: RarityTier): RarityTileStyle {
  if (rarity >= 7) {
    return {
      border: 'border-amber-300/40',
      accentBar: 'bg-gradient-to-r from-amber-300 via-rose-300 to-sky-300',
      bg: 'bg-gradient-to-b from-[#2b2112] via-[#1b1628] to-[#0f131d]',
      star: 'text-amber-200',
      badge: 'bg-amber-300 text-[#140e04]',
    };
  }
  if (rarity === 6) {
    return {
      border: 'border-rose-400/38',
      accentBar: 'bg-rose-400',
      bg: 'bg-gradient-to-b from-[#28131d] to-[#110d15]',
      star: 'text-rose-300',
      badge: 'bg-rose-500 text-white',
    };
  }
  if (rarity === 5) {
    return {
      border: 'border-amber-400/36',
      accentBar: 'bg-amber-400',
      bg: 'bg-gradient-to-b from-[#251d10] to-[#110f0c]',
      star: 'text-amber-300',
      badge: 'bg-amber-400 text-[#120d06]',
    };
  }
  if (rarity === 4) {
    return {
      border: 'border-violet-400/34',
      accentBar: 'bg-violet-400',
      bg: 'bg-gradient-to-b from-[#1e162e] to-[#100e19]',
      star: 'text-violet-300',
      badge: 'bg-violet-400 text-[#12091d]',
    };
  }
  if (rarity === 3) {
    return {
      border: 'border-sky-400/32',
      accentBar: 'bg-sky-400',
      bg: 'bg-gradient-to-b from-[#102232] to-[#0c121b]',
      star: 'text-sky-300',
      badge: 'bg-sky-400 text-[#06131c]',
    };
  }
  if (rarity === 2) {
    return {
      border: 'border-emerald-400/30',
      accentBar: 'bg-emerald-400',
      bg: 'bg-gradient-to-b from-[#10231c] to-[#0c1311]',
      star: 'text-emerald-300',
      badge: 'bg-emerald-400 text-[#06150f]',
    };
  }
  return {
    border: 'border-white/12',
    accentBar: 'bg-slate-400',
    bg: 'bg-gradient-to-b from-[#19202e] to-[#0e121b]',
    star: 'text-slate-300',
    badge: 'bg-slate-400 text-[#0b0e14]',
  };
}
