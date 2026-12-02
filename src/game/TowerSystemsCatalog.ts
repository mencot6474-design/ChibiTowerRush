import type {
  BossPassiveDef,
  BossPassiveId,
  EliteTraitDef,
  EliteTraitId,
  PortalColor,
  PortalDef,
  RuleTier,
  RunBlessingDef,
  RunBlessingId,
  RunCurseDef,
  RunCurseId,
  TowerAnomalyDef,
  TowerAnomalyId,
  TowerPactDef,
  TowerPactId,
} from './GameTypes';

/**
 * 12 Signature Chapter Boss Passives — tailored 100% to Chibi Tower Rush's combat pillars
 * (4-Stat Combo, Cross-Combo, Sigil Marks, Action Buff Barrage, Time Travel, 3-Slot Switch,
 * Offensive/Protective Heal, & Guard). Each Boss counters 1–2 dominant archetypes while
 * offering clear, fair counterplay.
 */
export const BOSS_PASSIVE_CATALOG: readonly BossPassiveDef[] = [
  {
    id: 'cinder-shell',
    bossChibiId: 'ashen-titan',
    name: 'Cinder Shell',
    counterTag: 'ANTI-RAW BURST',
    description: 'First 2 direct hits each turn deal -35% DMG. Breaking its Guard inflicts Dizzy (1T).',
    counterplay: 'Chain multi-hit skills or Cross-Combo Guard Break to shatter its shell and stun it.',
    accentHex: '#fb923c',
  },
  {
    id: 'sovereign-thorns',
    bossChibiId: 'obsidian-sovereign',
    name: 'Obsidian Thorns',
    counterTag: 'ANTI-MULTI-HIT',
    description: 'Reflects 22% ATK back on every direct hit (Guard absorbs first; DoT & Sigil shatter bypass).',
    counterplay: 'Build Guard before striking, or lean on heavy single-hits, Bleed/Curse, and Sigil detonations.',
    accentHex: '#f43f5e',
  },
  {
    id: 'hemorrhage-aura',
    bossChibiId: 'crimson-king',
    name: 'Blood Seal',
    counterTag: 'ANTI-HEAL / OVERHEAL',
    description: 'Cuts player Healing by 50% and blocks Overheal blasts, but takes +25% DMG from Guarded/MHP hits.',
    counterplay: 'Rely on raw Guard mitigation, MHP skills, and Chill/Dizzy rather than healing loops.',
    accentHex: '#ff1e6e',
  },
  {
    id: 'permafrost-lock',
    bossChibiId: 'rime-duchess',
    name: 'Permafrost Lock',
    counterTag: 'ANTI-SWITCH SPAM',
    description: 'Each Chibi Switch raises Switch AP cost by +2 and applies Chill 1. Cross-Combo refunds +1 extra AP.',
    counterplay: 'Commit to one resilient Lead for 1–2 turns, then trigger Cross-Combo to reset Switch cost.',
    accentHex: '#38bdf8',
  },
  {
    id: 'crushing-depths',
    bossChibiId: 'abyssal-leviathan',
    name: 'Abyssal Pressure',
    counterTag: 'ANTI-STALL TURTLE',
    description: 'End of Boss turn: compresses combat Max HP by -5% (floor 50%) and inflicts Curse 1.',
    counterplay: 'Push high-tempo burst and Combo Breaks to end the fight before pressure stacks up.',
    accentHex: '#a855f7',
  },
  {
    id: 'temporal-tax',
    bossChibiId: 'chrono-sovereign',
    name: 'Temporal Tax',
    counterTag: 'ANTI-SPAM / TIME LOOP',
    description: 'After 4 player actions in one turn, gains Guard & +1 STR+ per extra action. Caps Time Travel to 1 cycle.',
    counterplay: 'Play 3–4 heavy high-value skills per turn instead of flooding 0-AP micro-casts.',
    accentHex: '#facc15',
  },
  {
    id: 'radiant-aegis',
    bossChibiId: 'solaris-queen',
    name: 'Solar Phase Gate',
    counterTag: 'ANTI-ONE-TURN NUKE',
    description: 'At 50% HP (once): clamps damage, cleanses debuffs, and activates Solar Aegis (-75% DMG taken for 1T).',
    counterplay: 'Pace cooldowns around 50% HP and keep Guard or Second Chance ready for her Supernova turn.',
    accentHex: '#fbbf24',
  },
  {
    id: 'shatter-gaze',
    bossChibiId: 'crimson-eye-sovereign',
    name: 'Shatter Gaze',
    counterTag: 'ANTI-PURE GUARD',
    description: 'Boss strikes pierce 50% of player Guard, and attacking her without any active Buff inflicts Blind 1.',
    counterplay: 'Keep at least 1 Buff active, sustain via Heal/Regen, and dampen her ATK with Chill or Dizzy.',
    accentHex: '#ec4899',
  },
  {
    id: 'astral-siphon',
    bossChibiId: 'cosmic-monarch',
    name: 'Astral Siphon',
    counterTag: 'ANTI-BUFF HOARDING',
    description: 'End of Boss turn: siphons up to 3 player Buff / Action Buff stacks into Boss Guard & +1 STR+ each.',
    counterplay: 'Detonate your Action Buffs on the same turn you generate them instead of holding across turns.',
    accentHex: '#818cf8',
  },
  {
    id: 'sanctified-purity',
    bossChibiId: 'elysian-seraph',
    name: 'Sanctified Purity',
    counterTag: 'ANTI-DOT / SIGIL HOARD',
    description: 'End of Boss turn: halves Bleed/Curse/Sigils (heals 2% MHP/stack cleansed). Revives once at 18% HP.',
    counterplay: 'Detonate Sigils on the exact turn you plant them and hold burst for her final revival bar.',
    accentHex: '#34d399',
  },
  {
    id: 'prismatic-adaptation',
    bossChibiId: 'aether-monarch',
    name: 'Prismatic Shift',
    counterTag: 'ANTI-MONO-STAT',
    description: 'Reaching Combo x5 in one stat adapts the Boss (-45% DMG from that stat) until you Cross-Combo.',
    counterplay: 'Rotate your 3-Slot Squad and weave Cross-Combos across different stats to strip adaptation.',
    accentHex: '#00e5ff',
  },
  {
    id: 'event-horizon',
    bossChibiId: 'singularity',
    name: 'Event Horizon',
    counterTag: 'ULTIMATE ADAPTIVE LAW',
    description: 'Damage taken per turn capped at 40% MHP. Rotates active Law every 2 turns (Thorns → Pierce → Siphon → Tax).',
    counterplay: 'Read the active Sovereign Law badge each turn and shift between Guard, Burst, and Cross-Combo.',
    accentHex: '#f472b6',
  },
];

export const SINGULARITY_LAW_ROTATION = [
  { id: 'thorns', label: 'LAW I: THORNS', shortDesc: 'Direct hits reflect 18% ATK (Guard absorbs).' },
  { id: 'pierce', label: 'LAW II: PIERCE', shortDesc: 'Boss strikes pierce 45% of player Guard.' },
  { id: 'siphon', label: 'LAW III: SIPHON', shortDesc: 'End of Boss turn siphons 2 player Buffs.' },
  { id: 'tax', label: 'LAW IV: TAX', shortDesc: '5th+ player action in a turn grants Boss Guard.' },
] as const;

const BOSS_PASSIVE_BY_ID = new Map<BossPassiveId, BossPassiveDef>(
  BOSS_PASSIVE_CATALOG.map((p) => [p.id, p]),
);
const BOSS_PASSIVE_BY_CHIBI = new Map<string, BossPassiveDef>(
  BOSS_PASSIVE_CATALOG.map((p) => [p.bossChibiId, p]),
);

export function getBossPassiveById(id: BossPassiveId): BossPassiveDef {
  return BOSS_PASSIVE_BY_ID.get(id) ?? BOSS_PASSIVE_CATALOG[0];
}

export function getBossPassiveForChibi(chibiId: string): BossPassiveDef | null {
  return BOSS_PASSIVE_BY_CHIBI.get(chibiId) ?? null;
}

/**
 * 5 Compact Elite Traits (active on Elites from B11F+) so Elite nodes demand tactical respect.
 */
export const ELITE_TRAIT_CATALOG: readonly EliteTraitDef[] = [
  {
    id: 'spiked-carapace',
    name: 'Spiked Carapace',
    shortDesc: 'Reflects 12% ATK back on every direct hit (Guard absorbs).',
    accentHex: '#fb7185',
  },
  {
    id: 'shieldbreaker',
    name: 'Shieldbreaker',
    shortDesc: 'Strikes pierce 35% of player Guard.',
    accentHex: '#f97316',
  },
  {
    id: 'hex-leech',
    name: 'Hex Leech',
    shortDesc: 'Heals 30% of HP damage dealt & applies Curse 1.',
    accentHex: '#c084fc',
  },
  {
    id: 'phase-barrier',
    name: 'Phase Barrier',
    shortDesc: 'Starts with +25% MHP Guard & takes -25% DMG while Guard holds.',
    accentHex: '#38bdf8',
  },
  {
    id: 'tempo-drain',
    name: 'Tempo Drain',
    shortDesc: 'First Switch costs +1 AP & starts combat with Chill 1.',
    accentHex: '#facc15',
  },
  {
    id: 'slot-jammer',
    name: 'Slot Jam',
    shortDesc: 'Locks 1 random Skill slot for 1T at Turn 1 & End of Enemy Turn.',
    accentHex: '#e879f9',
  },
  {
    id: 'mana-tax',
    name: 'Mana Vortex',
    shortDesc: 'Your 3rd+ Skill cast each turn costs +1 AP.',
    accentHex: '#38bdf8',
  },
  {
    id: 'buff-pilfer',
    name: 'Soul Pilfer',
    shortDesc: 'Enemy hits steal 1 Player Buff/ACT into Boss Guard & +1 STR+.',
    accentHex: '#f43f5e',
  },
];

const ELITE_TRAIT_MAP = new Map<EliteTraitId, EliteTraitDef>(ELITE_TRAIT_CATALOG.map((t) => [t.id, t]));

export function getEliteTraitById(id: EliteTraitId): EliteTraitDef {
  return ELITE_TRAIT_MAP.get(id) ?? ELITE_TRAIT_CATALOG[0];
}

export function pickEliteTrait(rng: () => number): EliteTraitId {
  return ELITE_TRAIT_CATALOG[Math.floor(rng() * ELITE_TRAIT_CATALOG.length)].id;
}

/**
 * 8 Pre-Run Tower Pacts (Lobby Challenge Modifiers).
 * Players can freely toggle 0–5+ Pacts before entering the Tower to scale Meta Gold, Gems & Material rewards (capped at +100%).
 */
export const MAX_PACT_LOOT_BONUS_PCT = 100;

export const TOWER_PACT_CATALOG: readonly TowerPactDef[] = [
  {
    id: 'costly-tempo',
    name: 'Costly Tempo',
    tier: 'red',
    shortDesc: '5th+ Skill cast in a single turn costs +1 AP.',
    lootBonusPct: 25,
    accentHex: '#ff1e6e',
    icon: 'modifiers/pact-costly-tempo.webp',
  },
  {
    id: 'iron-bastion',
    name: 'Iron Bastion',
    tier: 'red',
    shortDesc: 'All enemies begin combat with +25% MHP Guard.',
    lootBonusPct: 20,
    accentHex: '#fb7185',
    icon: 'modifiers/pact-iron-bastion.webp',
  },
  {
    id: 'blood-tax',
    name: 'Blood Tax',
    tier: 'red',
    shortDesc: 'Combat & Safehouse healing reduced by 35%.',
    lootBonusPct: 20,
    accentHex: '#f43f5e',
    icon: 'modifiers/pact-blood-tax.webp',
  },
  {
    id: 'relay-desync',
    name: 'Relay Desync',
    tier: 'red',
    shortDesc: 'First Chibi Switch starts at 1 AP instead of 0 AP.',
    lootBonusPct: 20,
    accentHex: '#ec4899',
    icon: 'modifiers/pact-relay-desync.webp',
  },
  {
    id: 'early-elites',
    name: 'Apex Vendetta',
    tier: 'red',
    shortDesc: 'Elites +20% HP/ATK & Elite Traits active from B1F.',
    lootBonusPct: 25,
    accentHex: '#ff1e6e',
    icon: 'modifiers/pact-early-elites.webp',
  },
  {
    id: 'glass-protocol',
    name: 'Glass Protocol',
    tier: 'gold',
    shortDesc: 'All combat damage +30% for both Player & Enemies.',
    lootBonusPct: 20,
    accentHex: '#f3e600',
    icon: 'modifiers/pact-glass-protocol.webp',
  },
  {
    id: 'signal-fog',
    name: 'Blackout Fog',
    tier: 'gold',
    shortDesc: '1 choice per floor masked as ??? (+30% Gold when entered).',
    lootBonusPct: 15,
    accentHex: '#fbbf24',
    icon: 'modifiers/pact-signal-fog.webp',
  },
  {
    id: 'black-market',
    name: 'Famine Market',
    tier: 'gold',
    shortDesc: 'Shop & Shrine prices +25%, Bosses drop +1 extra Shard.',
    lootBonusPct: 20,
    accentHex: '#f59e0b',
    icon: 'modifiers/pact-black-market.webp',
  },
];

const PACT_MAP = new Map<TowerPactId, TowerPactDef>(TOWER_PACT_CATALOG.map((p) => [p.id, p]));

export function getTowerPactById(id: TowerPactId): TowerPactDef {
  return PACT_MAP.get(id) ?? TOWER_PACT_CATALOG[0];
}

export function computePactLootBonusPct(pacts?: readonly TowerPactId[]): number {
  if (!pacts || pacts.length === 0) return 0;
  const unique = new Set(pacts);
  let total = 0;
  for (const id of unique) {
    total += getTowerPactById(id).lootBonusPct;
  }
  return Math.min(MAX_PACT_LOOT_BONUS_PCT, total);
}

export function getThreatRank(pactCount: number): { label: string; colorHex: string } {
  if (pactCount >= 5) return { label: 'SINGULARITY', colorHex: '#ff1e6e' };
  if (pactCount >= 3) return { label: 'OVERDRIVE', colorHex: '#fb923c' };
  if (pactCount >= 1) return { label: 'HAZARD', colorHex: '#f3e600' };
  return { label: 'STANDARD', colorHex: '#34d399' };
}

/**
 * 12 Color-Coded Tower Sector Rules (Green · Gold · Red Rules on Mirror Glass Portals).
 * - GREEN (3): Safe / Tempo-enhancing rules on Portal 1 (+0% bonus loot)
 * - GOLD (5): Symmetrical risk-reward rules on Portal 2 (+25% bonus loot)
 * - RED (4): Hard anti-cheese / high-stakes laws on Portal 3 (+45% bonus loot)
 */
export const TOWER_ANOMALY_CATALOG: readonly TowerAnomalyDef[] = [
  // === 3 GREEN RULES ===
  {
    id: 'resonance-surge',
    name: 'Resonance Surge',
    badge: 'COMBO+',
    tier: 'green',
    hazardText: 'Enemies begin combat with +2 Counter Thorns',
    boonText: 'Every Skill & Switch grants +1 extra Combo stack',
    accentHex: '#34d399',
    icon: 'modifiers/rule-resonance-surge.webp',
  },
  {
    id: 'chrono-flow',
    name: 'Chrono Flow',
    badge: 'HASTE+',
    tier: 'green',
    hazardText: 'Enemies act sharply (+10% ATK on Elites)',
    boonText: 'Turn 1 grants -1 Skill CD Haste & +15% Combat EXP',
    accentHex: '#10b981',
    icon: 'modifiers/rule-chrono-flow.webp',
  },
  {
    id: 'bounty-horizon',
    name: 'Bounty Horizon',
    badge: 'BOUNTY+',
    tier: 'green',
    hazardText: 'Vaults & Shops charge standard Sector rates',
    boonText: '+35% Battle Gold & +1 bonus Trait Material per win',
    accentHex: '#4ade80',
    icon: 'modifiers/rule-bounty-horizon.webp',
  },
  // === 5 GOLD WILD RULES ===
  {
    id: 'crimson-overdrive',
    name: 'Crimson Overdrive',
    badge: 'FRENZY',
    tier: 'gold',
    hazardText: 'All combat damage +25% (Player & Enemies)',
    boonText: '+35% Gold & +1 bonus Trait Material per battle',
    accentHex: '#f3e600',
    icon: 'modifiers/rule-crimson-overdrive.webp',
  },
  {
    id: 'mimic-protocol',
    name: 'Mimic Protocol',
    badge: 'VAULT+',
    tier: 'gold',
    hazardText: 'Power Vault Mimic chance +15%',
    boonText: 'Vault Chambers spawn more often with +45% Gold',
    accentHex: '#fbbf24',
    icon: 'modifiers/rule-mimic-protocol.webp',
  },
  {
    id: 'shield-fracture',
    name: 'Shield Fracture',
    badge: 'PIERCE',
    tier: 'gold',
    hazardText: 'Player Guard absorbs 75% efficiency in this Sector',
    boonText: 'Player attacks gain +20% Pierce Bonus vs Enemy Guard',
    accentHex: '#38bdf8',
    icon: 'modifiers/rule-shield-fracture.webp',
  },
  {
    id: 'black-market-flux',
    name: 'Black Market Flux',
    badge: 'SMUGGLER',
    tier: 'gold',
    hazardText: 'Merchant prices +20% (unless holding a Corruption)',
    boonText: 'Shops stock 2 Relics & cheaper Rerolls',
    accentHex: '#f59e0b',
    icon: 'modifiers/rule-black-market-flux.webp',
  },
  {
    id: 'signal-scramble',
    name: 'Signal Scramble',
    badge: 'FOG ???',
    tier: 'gold',
    hazardText: '1 path choice per floor is masked as ???',
    boonText: 'Entering masked nodes grants +50% Gold & bonus loot',
    accentHex: '#c084fc',
    icon: 'modifiers/rule-signal-scramble.webp',
  },
  // === 4 RED RULES ===
  {
    id: 'ambush-alert',
    name: 'Ambush Alert',
    badge: 'HAZARD REST',
    tier: 'red',
    hazardText: 'Safehouse Healing carries 30% Ambush risk',
    boonText: 'Safehouse Heal restores +20% extra HP & Ambush drops Relic',
    accentHex: '#fb7185',
    icon: 'modifiers/rule-ambush-alert.webp',
  },
  {
    id: 'costly-law',
    name: 'Costly Law',
    badge: 'AP TAX',
    tier: 'red',
    hazardText: '5th+ Skill cast in a single turn costs +1 AP',
    boonText: '+45% Sector Loot & +1 bonus Trait Material per win',
    accentHex: '#ff1e6e',
    icon: 'modifiers/rule-costly-law.webp',
  },
  {
    id: 'turn-pressure',
    name: 'Turn Pressure',
    badge: 'ENRAGE',
    tier: 'red',
    hazardText: 'Enemies gain +1 STR+ at the end of every enemy turn',
    boonText: '+45% Sector Loot & +15% Combat EXP',
    accentHex: '#f43f5e',
    icon: 'modifiers/rule-turn-pressure.webp',
  },
  {
    id: 'blood-seal-law',
    name: 'Blood Seal Law',
    badge: 'ANTI-HEAL',
    tier: 'red',
    hazardText: 'Combat & Safehouse healing cut by 40%',
    boonText: '+45% Sector Loot & +20% Pierce Bonus vs Guard',
    accentHex: '#e11d48',
    icon: 'modifiers/rule-blood-seal-law.webp',
  },
];

const ANOMALY_MAP = new Map<TowerAnomalyId, TowerAnomalyDef>(TOWER_ANOMALY_CATALOG.map((a) => [a.id, a]));

export function getTowerAnomalyById(id: TowerAnomalyId): TowerAnomalyDef {
  return ANOMALY_MAP.get(id) ?? TOWER_ANOMALY_CATALOG[0];
}

export function pickTowerAnomaly(rng: () => number, exclude: readonly TowerAnomalyId[] = []): TowerAnomalyId {
  const pool = TOWER_ANOMALY_CATALOG.filter((a) => !exclude.includes(a.id));
  const list = pool.length > 0 ? pool : TOWER_ANOMALY_CATALOG;
  return list[Math.floor(rng() * list.length)].id;
}

export function pickTowerAnomalyByTier(
  tier: RuleTier,
  rng: () => number,
  exclude: readonly TowerAnomalyId[] = [],
): TowerAnomalyId {
  const tierPool = TOWER_ANOMALY_CATALOG.filter((a) => a.tier === tier && !exclude.includes(a.id));
  if (tierPool.length > 0) {
    return tierPool[Math.floor(rng() * tierPool.length)].id;
  }
  const anyTier = TOWER_ANOMALY_CATALOG.filter((a) => a.tier === tier);
  if (anyTier.length > 0) {
    return anyTier[Math.floor(rng() * anyTier.length)].id;
  }
  return pickTowerAnomaly(rng, exclude);
}

/**
 * 6 Run Corruptions (Curses) — acquired from greedy vaults, failed gambles, or dark pacts.
 * Can be Purged at Tech Shrines / Shops / Rests OR converted into raw stats via Hex Resonance!
 */
export const RUN_CURSE_CATALOG: readonly RunCurseDef[] = [
  {
    id: 'market-tax',
    name: 'Smuggler Tax',
    shortDesc: 'Shop & Shrine Gold costs increased by +30%.',
    accentHex: '#f59e0b',
  },
  {
    id: 'tag-lag',
    name: 'Relay Desync',
    shortDesc: 'Chibi Switch begins combat at 1 AP instead of 0 AP.',
    accentHex: '#a855f7',
  },
  {
    id: 'cracked-aegis',
    name: 'Cracked Aegis',
    shortDesc: 'All Guard gained during combat is reduced by 20%.',
    accentHex: '#38bdf8',
  },
  {
    id: 'static-bleed',
    name: 'Static Hemorrhage',
    shortDesc: 'Start every combat afflicted with Bleed 2.',
    accentHex: '#ff1e6e',
  },
  {
    id: 'signal-fog',
    name: 'Signal Blindness',
    shortDesc: 'Masks 1 path choice per floor & lowers Flee odds.',
    accentHex: '#94a3b8',
  },
  {
    id: 'dampened-mend',
    name: 'Dampened Mend',
    shortDesc: 'Combat & Safehouse healing reduced by 25%.',
    accentHex: '#fb7185',
  },
];

const CURSE_MAP = new Map<RunCurseId, RunCurseDef>(RUN_CURSE_CATALOG.map((c) => [c.id, c]));

export function getRunCurseById(id: RunCurseId): RunCurseDef {
  return CURSE_MAP.get(id) ?? RUN_CURSE_CATALOG[0];
}

export function pickRandomCurse(existing: readonly RunCurseId[], rng: () => number): RunCurseId {
  const pool = RUN_CURSE_CATALOG.filter((c) => !existing.includes(c.id));
  const list = pool.length > 0 ? pool : RUN_CURSE_CATALOG;
  return list[Math.floor(rng() * list.length)].id;
}

/**
 * 6 Overclock Blessings — high-impact tactical buffs lasting 3–4 combats.
 */
export const RUN_BLESSING_CATALOG: readonly RunBlessingDef[] = [
  {
    id: 'haste-overclock',
    name: 'Chrono Overclock',
    shortDesc: '-1 Skill CD every turn start (4 combats).',
    defaultCharges: 4,
    accentHex: '#00e5ff',
  },
  {
    id: 'bounty-signal',
    name: 'Golden Signal',
    shortDesc: '+75% Gold & +1 bonus Material from battles (4 combats).',
    defaultCharges: 4,
    accentHex: '#f3e600',
  },
  {
    id: 'aegis-shield',
    name: 'Aegis Protocol',
    shortDesc: 'Start combat with +25% Max HP Guard (3 combats).',
    defaultCharges: 3,
    accentHex: '#38bdf8',
  },
  {
    id: 'combo-catalyst',
    name: 'Combo Catalyst',
    shortDesc: '+1 extra Combo stack on every Skill & Switch (3 combats).',
    defaultCharges: 3,
    accentHex: '#ff1e6e',
  },
  {
    id: 'sigil-echo',
    name: 'Sigil Echo',
    shortDesc: 'Start combat planting +2 matching Sigils on enemy (3 combats).',
    defaultCharges: 3,
    accentHex: '#c084fc',
  },
  {
    id: 'vanguard-vigor',
    name: 'Vanguard Vigor',
    shortDesc: 'Start combat with +1 Max AP & Regen 2 (3 combats).',
    defaultCharges: 3,
    accentHex: '#4ade80',
  },
];

const BLESSING_MAP = new Map<RunBlessingId, RunBlessingDef>(RUN_BLESSING_CATALOG.map((b) => [b.id, b]));

export function getRunBlessingById(id: RunBlessingId): RunBlessingDef {
  return BLESSING_MAP.get(id) ?? RUN_BLESSING_CATALOG[0];
}

export function pickRandomBlessing(rng: () => number): RunBlessingDef {
  return RUN_BLESSING_CATALOG[Math.floor(rng() * RUN_BLESSING_CATALOG.length)];
}

/**
 * 4 Neo-Shibuya Sector Rift Portals (Loop / Vault / Apex Boss / Singularity Dimension).
 */
export const PORTAL_CATALOG: Record<PortalColor, PortalDef> = {
  emerald: {
    color: 'emerald',
    name: 'Loop Rift',
    kicker: 'LOOP RIFT',
    subtitle: 'Rewind to Sector start for extra EXP, Relics & Mats',
    accentHex: '#34d399',
  },
  gold: {
    color: 'gold',
    name: 'Vault Rift',
    kicker: 'VAULT RIFT',
    subtitle: 'Warp straight into an Overclock Power Vault',
    accentHex: '#f3e600',
  },
  amber: {
    color: 'amber',
    name: 'Apex Rift',
    kicker: 'BOSS WARP',
    subtitle: 'Jump to Sector Boss with +Aegis Protocol Blessing',
    accentHex: '#fb923c',
  },
  violet: {
    color: 'violet',
    name: 'Singularity Rift',
    kicker: 'APEX GATE',
    subtitle: 'High-Risk Boss now · Win: +5 Floors, Boss Relic & Gems',
    accentHex: '#c084fc',
  },
};

export function getPortalByColor(color: PortalColor): PortalDef {
  return PORTAL_CATALOG[color];
}
