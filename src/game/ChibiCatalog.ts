import type {
  ChibiDef,
  ChibiTrait,
  CoreStats,
  RarityTier,
  SquadResonanceBonus,
  SquadTraitResonance,
  StatArchetype,
  StatKey,
} from './GameTypes';

export const ALL_CHIBI_IDS = [
  'abyssal-fiend',
  'abyssal-gaze',
  'abyssal-leviathan',
  'abyss-watcher',
  'aegis-wyrm',
  'aether-monarch',
  'amethyst-dracomech',
  'aqua-blitz',
  'ashen-titan',
  'astral-recruit',
  'azure-esper',
  'bramble-cat',
  'chain-arbiter',
  'chroma-quill',
  'chrono-crystallis',
  'chrono-maiden',
  'chrono-seraph',
  'chrono-sovereign',
  'cleaver-bunny',
  'clockwork-twins',
  'cosmic-monarch',
  'crimson-adjudicator',
  'crimson-clock-marshal',
  'crimson-esper',
  'crimson-eye-sovereign',
  'crimson-gaze-maiden',
  'crimson-inkweaver',
  'crimson-king',
  'crimson-ronin',
  'crimson-tarot-witch',
  'cyber-ki-brawler',
  'draconic-blademaster',
  'eclipse-monarch',
  'eclipse-seraph',
  'eclipse-warlord',
  'elysian-seraph',
  'fate-duelist',
  'frostblood',
  'frost-vanguard',
  'gilded-chainking',
  'gilded-chain-noble',
  'glacier-tide',
  'glitch-cheshire',
  'glitch-monarch',
  'glitch-warden',
  'halcyon-twins',
  'horizon-walker',
  'ink-seraph',
  'kasa-watcher',
  'lotus-frost',
  'lullaby-twins',
  'mantis-monarch',
  'maw-devourer',
  'mirror-phantasm',
  'monochrome-saint',
  'nebula-archon',
  'nebula-hex',
  'nocturne-twins',
  'null-prism',
  'null-singularity',
  'obsidian-sovereign',
  'ocular-maw',
  'pale-spiritcaller',
  'paradox-twins',
  'prism-fracture-eye',
  'prism-seraph',
  'pyre-kitsune',
  'rime-duchess',
  'scarlet-dealer',
  'scroll-wraith',
  'seraph-paladin',
  'singularity',
  'solaris-queen',
  'solar-striker',
  'spiral-nightmare',
  'spiral-ringmaster',
  'stormwraith',
  'tempest-drake',
  'thorn-maiden',
  'tidebound-corsair',
  'titan-dread',
  'trench-oracle',
  'tropic-blaze',
  'verdant-runeborn',
  'vesper-reaver',
  'vesper-ward',
  'void-asura',
  'volt-kensei',
  'vortex-mimic',
  'yukikage-twins',
  'zephyr-esper',
  'zephyr-raven',
] as const;

export const STARTER_CHIBI_IDS: readonly [string, string, string] = [
  'solar-striker',
  'frost-vanguard',
  'azure-esper',
];

/**
 * Curated ★7 Fusion Apex Chibis (12) — Exclusive via 3× ★6 Chibi Fusion.
 */
export const SEVEN_STAR_CHIBI_IDS: readonly string[] = [
  'aether-monarch',
  'amethyst-dracomech',
  'null-singularity',
  'elysian-seraph',
  'obsidian-sovereign',
  'prism-seraph',
  'nebula-hex',
  'tropic-blaze',
  'void-asura',
  'gilded-chain-noble',
  'monochrome-saint',
  'chrono-maiden',
] as const;

/**
 * Curated ★6 Crafting Overlord Chibis (21) — Exclusive via Tower Materials + Meta Shop Crafting.
 */
export const SIX_STAR_CHIBI_IDS: readonly string[] = [
  'crimson-clock-marshal',
  'aegis-wyrm',
  'chrono-crystallis',
  'zephyr-raven',
  'gilded-chainking',
  'glitch-monarch',
  'halcyon-twins',
  'clockwork-twins',
  'yukikage-twins',
  'lullaby-twins',
  'singularity',
  'glitch-cheshire',
  'ocular-maw',
  'paradox-twins',
  'nocturne-twins',
  'seraph-paladin',
  'crimson-ronin',
  'glitch-warden',
  'vesper-reaver',
  'eclipse-monarch',
  'null-prism',
] as const;

const SEVEN_STAR_SET = new Set<string>(SEVEN_STAR_CHIBI_IDS);
const SIX_STAR_SET = new Set<string>(SIX_STAR_CHIBI_IDS);

// Deterministic exact distribution for the remaining 59 Gacha Chibis:
// ★1 = 10, ★2 = 10 (incl. 3 Starters), ★3 = 10, ★4 = 10, ★5 = 19  (Total = 59 + 21 + 12 = 92)
const GACHA_TIER_OVERRIDES = (() => {
  const map = new Map<string, RarityTier>();
  for (const id of SEVEN_STAR_CHIBI_IDS) map.set(id, 7);
  for (const id of SIX_STAR_CHIBI_IDS) map.set(id, 6);
  for (const id of STARTER_CHIBI_IDS) map.set(id, 2);

  const remaining = ALL_CHIBI_IDS.filter((id) => !map.has(id));
  // Rank remaining by iconic weight so strongest visuals land in ★5 (19) & ★4 (10)
  const score = (id: string): number => {
    if (/monarch|sovereign|leviathan|queen|archon|seraph|adjudicator|king|warlord|duchess/.test(id)) return 5;
    if (/titan|blademaster|kitsune|oracle|drake|kensei|reaver|nightmare|ringmaster/.test(id)) return 4;
    if (/witch|arbiter|duelist|twins|esper|maiden|runeborn|corsair|dealer/.test(id)) return 3;
    if (/vanguard|blitz|frost|glacier|flame|blaze|striker|brawler/.test(id)) return 2;
    return 1;
  };
  const sorted = [...remaining].sort((a, b) => score(b) - score(a) || a.localeCompare(b));
  // Allocate from top down: 19 → ★5, 10 → ★4, 10 → ★3, 7 → ★2 (+3 starters = 10), 10 → ★1
  let cursor = 0;
  for (let i = 0; i < 19 && cursor < sorted.length; i++, cursor++) map.set(sorted[cursor], 5);
  for (let i = 0; i < 10 && cursor < sorted.length; i++, cursor++) map.set(sorted[cursor], 4);
  for (let i = 0; i < 10 && cursor < sorted.length; i++, cursor++) map.set(sorted[cursor], 3);
  for (let i = 0; i < 7 && cursor < sorted.length; i++, cursor++) map.set(sorted[cursor], 2);
  while (cursor < sorted.length) {
    map.set(sorted[cursor], 1);
    cursor++;
  }
  return map;
})();

function formatName(id: string): string {
  return id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function inferTrait(id: string): ChibiTrait {
  if (/crimson|scarlet|pyre|solar|tropic|blademaster|cleaver|ronin/.test(id)) return 'crimson';
  if (/frost|glacier|rime|aqua|tide|trench|yukikage|lotus-frost/.test(id)) return 'frost';
  if (/chrono|clock|paradox|glitch|volt|zephyr|horizon|storm|tempest/.test(id)) return 'chrono';
  if (/abyss|void|maw|nightmare|wraith|spirit|null|singularity|vortex|dread/.test(id)) return 'abyss';
  if (/eclipse|vesper|nocturne|obsidian|chain|ashen|titan|mantis|gilded/.test(id)) return 'eclipse';
  return 'astral';
}

function inferArchetype(id: string, index: number): StatArchetype {
  if (id === 'solar-striker' || id === 'crimson-ronin' || id === 'tropic-blaze') return 'STR';
  if (id === 'frost-vanguard' || id === 'elysian-seraph') return 'MHP';
  if (id === 'prism-seraph') return 'AGI';
  if (id === 'azure-esper' || id === 'chrono-maiden' || id === 'null-singularity') return 'INT';
  if (/vanguard|aegis|titan|warden|paladin|ward|dracomech|obsidian|ashen|king|sovereign/.test(id)) return 'MHP';
  if (/ronin|brawler|blademaster|cleaver|warlord|striker|reaver|kensei|asura|corsair|drake|duelist/.test(id)) return 'STR';
  if (/twins|blitz|cat|cheshire|raven|walker|dealer|ringmaster|mantis|mimic|kitsune/.test(id)) return 'AGI';
  if (/witch|esper|maiden|seraph|oracle|saint|archon|hex|prism|quill|inkweaver|spiritcaller|duchess|queen|runeborn/.test(id)) return 'INT';
  const cycle: StatArchetype[] = ['STR', 'AGI', 'INT', 'MHP'];
  return cycle[index % cycle.length];
}

function inferRarity(id: string): RarityTier {
  return GACHA_TIER_OVERRIDES.get(id) ?? 1;
}

const STARTER_DECK_BY_COMBO: Record<`${StatArchetype}:${ChibiTrait}`, readonly [string, string, string]> = {
  'STR:crimson': ['slash-strike', 'crimson-cleave', 'blood-surge'],
  'STR:frost': ['slash-strike', 'frost-rend', 'iron-guard'],
  'STR:chrono': ['slash-strike', 'quick-flurry', 'chrono-step'],
  'STR:abyss': ['slash-strike', 'abyssal-bite', 'curse-brand'],
  'STR:eclipse': ['slash-strike', 'eclipse-breaker', 'piercing-thrust'],
  'STR:astral': ['slash-strike', 'astral-lance', 'battle-focus'],

  'AGI:crimson': ['swift-cut', 'crimson-feint', 'bleed-dart'],
  'AGI:frost': ['swift-cut', 'chill-needle', 'evasive-roll'],
  'AGI:chrono': ['swift-cut', 'time-flicker', 'supplement'],
  'AGI:abyss': ['swift-cut', 'shadow-fang', 'hex-dart'],
  'AGI:eclipse': ['swift-cut', 'phantom-slash', 'blind-flash'],
  'AGI:astral': ['swift-cut', 'starlight-dash', 'quick-draw'],

  'INT:crimson': ['arcane-bolt', 'ember-burst', 'crimson-ritual'],
  'INT:frost': ['arcane-bolt', 'glacier-lance', 'frost-barrier'],
  'INT:chrono': ['arcane-bolt', 'chrono-pulse', 'mend-light'],
  'INT:abyss': ['arcane-bolt', 'void-curse', 'soul-siphon'],
  'INT:eclipse': ['arcane-bolt', 'eclipse-nova', 'daze-sigil'],
  'INT:astral': ['arcane-bolt', 'star-mend', 'mana-surge'],

  'MHP:crimson': ['shield-bash', 'iron-guard', 'blood-aegis'],
  'MHP:frost': ['shield-bash', 'glacier-wall', 'frost-counter'],
  'MHP:chrono': ['shield-bash', 'stasis-guard', 'time-mend'],
  'MHP:abyss': ['shield-bash', 'dread-bulwark', 'abyss-thorns'],
  'MHP:eclipse': ['shield-bash', 'obsidian-fortress', 'retribution-slam'],
  'MHP:astral': ['shield-bash', 'aegis-blessing', 'vital-fortify'],
};

// Combo-synergistic Passive pools mapped by Archetype:Trait (Zero Flat Stat Sticks)
// Index 0 = ★1-★2 Starter/Enabler, Index 1 = ★3 Core Engine, Index 2 = ★4 Mastery/Specialty
const PASSIVE_BY_COMBO: Record<`${StatArchetype}:${ChibiTrait}`, readonly [string, string, string]> = {
  'STR:crimson': ['passive-eoa-strike', 'passive-eot-bleed', 'passive-crimson-sigil'],
  'STR:frost': ['passive-cross-guard', 'passive-frost-sigil', 'passive-str-master'],
  'STR:chrono': ['passive-switch-reset', 'passive-switch-action-buff', 'passive-sigil-amp'],
  'STR:abyss': ['passive-str-extra-combo', 'passive-eot-ap-barrage', 'passive-cross-burst'],
  'STR:eclipse': ['passive-switch-burst', 'passive-eot-buff-barrage', 'passive-cross-burst'],
  'STR:astral': ['passive-combo-blend', 'passive-buff-amp', 'passive-second-chance'],

  'AGI:crimson': ['passive-switch-combo', 'passive-buff-overdrive', 'passive-agi-master'],
  'AGI:frost': ['passive-eoa-agi-flurry', 'passive-switch-draw', 'passive-cross-draw'],
  'AGI:chrono': ['passive-switch-ap', 'passive-eoa-barrage', 'passive-agi-master'],
  'AGI:abyss': ['passive-agi-extra-combo', 'passive-cross-ap', 'passive-agi-master'],
  'AGI:eclipse': ['passive-eclipse-sigil', 'passive-eot-buff-barrage', 'passive-cross-burst'],
  'AGI:astral': ['passive-switch-reset', 'passive-sigil-weaver', 'passive-agi-master'],

  'INT:crimson': ['passive-eoa-int-pulse', 'passive-eot-bleed', 'passive-eot-nova'],
  'INT:frost': ['passive-cross-guard', 'passive-protective-heal', 'passive-int-master'],
  'INT:chrono': ['passive-chrono-draw', 'passive-eot-mend', 'passive-int-master'],
  'INT:abyss': ['passive-abyss-sigil', 'passive-eot-curse', 'passive-eot-nova'],
  'INT:eclipse': ['passive-sigil-ap', 'passive-buff-overdrive', 'passive-cross-ap'],
  'INT:astral': ['passive-int-extra-combo', 'passive-eoa-mend', 'passive-offensive-heal'],

  'MHP:crimson': ['passive-eoa-mhp-crush', 'passive-bleed-master', 'passive-mhp-master'],
  'MHP:frost': ['passive-eoa-guard', 'passive-protect-counter', 'passive-frost-sigil'],
  'MHP:chrono': ['passive-switch-guard', 'passive-eot-mhp-mend', 'passive-sigil-omni'],
  'MHP:abyss': ['passive-abyss-sigil', 'passive-eot-curse', 'passive-curse-master'],
  'MHP:eclipse': ['passive-eoa-guard', 'passive-protect-counter', 'passive-second-chance'],
  'MHP:astral': ['passive-mhp-extra-combo', 'passive-buff-amp', 'passive-second-chance'],
};

// 19 Bespoke ★5 Gacha Signature Passives (Unique Archetype Signatures)
const FIVE_STAR_SIGNATURE_PASSIVES: Record<string, string> = {
  'abyssal-leviathan': 'sig-abyssal-leviathan',
  'ashen-titan': 'sig-ashen-titan',
  'chrono-seraph': 'sig-chrono-seraph',
  'chrono-sovereign': 'sig-chrono-sovereign',
  'cosmic-monarch': 'sig-cosmic-monarch',
  'crimson-adjudicator': 'sig-crimson-adjudicator',
  'crimson-eye-sovereign': 'sig-crimson-eye-sovereign',
  'crimson-king': 'sig-crimson-king',
  'draconic-blademaster': 'sig-draconic-blademaster',
  'eclipse-seraph': 'sig-eclipse-seraph',
  'eclipse-warlord': 'sig-eclipse-warlord',
  'ink-seraph': 'sig-ink-seraph',
  'mantis-monarch': 'sig-mantis-monarch',
  'nebula-archon': 'sig-nebula-archon',
  'pyre-kitsune': 'sig-pyre-kitsune',
  'rime-duchess': 'sig-rime-duchess',
  'solaris-queen': 'sig-solaris-queen',
  'spiral-nightmare': 'sig-spiral-nightmare',
  'spiral-ringmaster': 'sig-spiral-ringmaster',
};

const OVERLORD_PASSIVE_BY_ARCHETYPE: Record<StatArchetype, readonly string[]> = {
  STR: ['overlord-str-dominion', 'overlord-eoa-phantom', 'overlord-cross-cataclysm', 'overlord-pierce-annihilator'],
  AGI: ['overlord-agi-tempest', 'overlord-crit-execution', 'overlord-combo-overdrive', 'overlord-agi-conductor'],
  INT: ['overlord-int-singularity', 'overlord-eot-eclipse', 'overlord-chrono-surge', 'overlord-int-seraph'],
  MHP: ['overlord-mhp-citadel', 'overlord-protect-retribution', 'overlord-mhp-exorcist', 'overlord-mhp-sanctuary'],
};

const SIX_STAR_PASSIVE_OVERRIDES: Record<string, string> = {
  'crimson-ronin': 'overlord-eoa-phantom',
  'eclipse-monarch': 'overlord-cross-cataclysm',
  'vesper-reaver': 'overlord-pierce-annihilator',
  'chrono-crystallis': 'overlord-chrono-surge',
  'crimson-clock-marshal': 'overlord-int-seraph',
  'null-prism': 'overlord-eot-eclipse',
  'clockwork-twins': 'overlord-agi-tempest',
  'glitch-cheshire': 'overlord-combo-overdrive',
  'halcyon-twins': 'overlord-agi-tempest',
  'lullaby-twins': 'overlord-combo-overdrive',
  'nocturne-twins': 'overlord-crit-execution',
  'ocular-maw': 'overlord-crit-execution',
  'paradox-twins': 'overlord-agi-conductor',
  'yukikage-twins': 'overlord-agi-tempest',
  'zephyr-raven': 'overlord-agi-conductor',
  'aegis-wyrm': 'overlord-mhp-citadel',
  'gilded-chainking': 'overlord-protect-retribution',
  'glitch-monarch': 'overlord-mhp-sanctuary',
  'glitch-warden': 'overlord-mhp-citadel',
  'seraph-paladin': 'overlord-mhp-exorcist',
  'singularity': 'overlord-protect-retribution',
};

function selectSynergisticPassive(
  id: string,
  archetype: StatArchetype,
  trait: ChibiTrait,
  rarity: RarityTier,
  idx: number,
): string {
  // ★7 Fusion Apex Chibis each own a unique signature Apex Passive
  if (SEVEN_STAR_SET.has(id)) {
    return `apex-${id}`;
  }
  // ★6 Craftable Overlord Chibis receive evenly distributed Overlord Passives
  if (SIX_STAR_SET.has(id)) {
    return SIX_STAR_PASSIVE_OVERRIDES[id] ?? OVERLORD_PASSIVE_BY_ARCHETYPE[archetype][idx % 4];
  }
  // ★5 Gacha Signature Heroes each carry a bespoke compound passive
  const sigPassive = FIVE_STAR_SIGNATURE_PASSIVES[id];
  if (sigPassive) {
    return sigPassive;
  }
  // Keep starter trio deterministic & showcasing EoT Combo / Guard / Haste
  if (id === 'solar-striker') return 'passive-eot-str-echo';
  if (id === 'frost-vanguard') return 'passive-start-guard';
  if (id === 'azure-esper') return 'passive-chrono-draw';

  const trio = PASSIVE_BY_COMBO[`${archetype}:${trait}`];
  if (rarity >= 4) return trio[2];
  if (rarity >= 3) return trio[1];
  return trio[0];
}

const SWITCH_BY_COMBO: Record<`${StatArchetype}:${ChibiTrait}`, string> = {
  'STR:crimson': 'switch-crimson-rush',
  'STR:frost': 'switch-war-cry',
  'STR:chrono': 'switch-war-cry',
  'STR:abyss': 'switch-pierce-strike',
  'STR:eclipse': 'switch-pierce-strike',
  'STR:astral': 'switch-crimson-rush',

  'AGI:crimson': 'switch-blind-step',
  'AGI:frost': 'switch-chrono-draw',
  'AGI:chrono': 'switch-ap-spark',
  'AGI:abyss': 'switch-blind-step',
  'AGI:eclipse': 'switch-blind-step',
  'AGI:astral': 'switch-chrono-draw',

  'INT:crimson': 'switch-arcane-pulse',
  'INT:frost': 'switch-mend-wave',
  'INT:chrono': 'switch-arcane-pulse',
  'INT:abyss': 'switch-curse-hex',
  'INT:eclipse': 'switch-curse-hex',
  'INT:astral': 'switch-mend-wave',

  'MHP:crimson': 'switch-counter-stance',
  'MHP:frost': 'switch-frost-bulwark',
  'MHP:chrono': 'switch-iron-aegis',
  'MHP:abyss': 'switch-counter-stance',
  'MHP:eclipse': 'switch-iron-aegis',
  'MHP:astral': 'switch-frost-bulwark',
};

function computeBaseStats(archetype: StatArchetype, rarity: RarityTier): CoreStats {
  const mult = rarity === 7 ? 1.96 : rarity === 6 ? 1.55 : 1 + (rarity - 1) * 0.08;
  const templates: Record<StatArchetype, CoreStats> = {
    STR: { maxHp: 68, str: 16, agi: 11, int: 8 },
    AGI: { maxHp: 62, str: 11, agi: 17, int: 10 },
    INT: { maxHp: 60, str: 8, agi: 11, int: 17 },
    MHP: { maxHp: 88, str: 11, agi: 9, int: 10 },
  };
  const t = templates[archetype];
  return {
    maxHp: Math.round(t.maxHp * mult),
    str: Math.round(t.str * mult),
    agi: Math.round(t.agi * mult),
    int: Math.round(t.int * mult),
  };
}

export const CHIBI_CATALOG: readonly ChibiDef[] = ALL_CHIBI_IDS.map((id, idx) => {
  const trait = inferTrait(id);
  const archetype = inferArchetype(id, idx);
  const rarity = inferRarity(id);

  return {
    id,
    name: formatName(id),
    rarity,
    archetype,
    trait,
    isBossPool: rarity >= 5,
    baseStats: computeBaseStats(archetype, rarity),
    starterAbilityIds: STARTER_DECK_BY_COMBO[`${archetype}:${trait}`],
    passiveId: selectSynergisticPassive(id, archetype, trait, rarity, idx),
    switchAbilityId: SWITCH_BY_COMBO[`${archetype}:${trait}`],
  };
});

const CHIBI_MAP = new Map<string, ChibiDef>(CHIBI_CATALOG.map((c) => [c.id, c]));

export const BOSS_CHIBI_IDS: readonly string[] = CHIBI_CATALOG.filter((c) => c.isBossPool).map((c) => c.id);

export function getChibiById(id: string): ChibiDef {
  const found = CHIBI_MAP.get(id);
  if (!found) {
    throw new Error(`Unknown chibi id: ${id}`);
  }
  return found;
}

export function getChibisByRarity(rarity: RarityTier): ChibiDef[] {
  return CHIBI_CATALOG.filter((c) => c.rarity === rarity);
}

export function getMaxLevelCapForStars(stars: number): number {
  const safeStars = Math.max(1, Math.min(7, Math.floor(stars)));
  return 10 + (safeStars - 1) * 10;
}

export function computeChibiStats(def: ChibiDef, runLevel: number, stars: number): CoreStats {
  const lv = Math.max(1, Math.floor(runLevel));
  const starMult = 1 + (Math.max(1, Math.min(7, stars)) - 1) * 0.1;
  const lvMult = 1 + (lv - 1) * 0.14;
  const total = starMult * lvMult;
  return {
    maxHp: Math.round(def.baseStats.maxHp * total),
    str: Math.round(def.baseStats.str * total),
    agi: Math.round(def.baseStats.agi * total),
    int: Math.round(def.baseStats.int * total),
  };
}

const SQUAD_TRAIT_META: Record<
  ChibiTrait,
  {
    name: string;
    primaryStat: StatKey;
    startSigil?: StatArchetype;
    startGuardPct?: number;
    startActionBuff?: StatArchetype;
  }
> = {
  crimson: { name: 'Crimson Pact', primaryStat: 'str', startActionBuff: 'STR' },
  frost: { name: 'Glacier Pact', primaryStat: 'maxHp', startGuardPct: 8 },
  chrono: { name: 'Chrono Pact', primaryStat: 'agi', startActionBuff: 'AGI' },
  abyss: { name: 'Abyssal Pact', primaryStat: 'int', startSigil: 'INT' },
  eclipse: { name: 'Eclipse Pact', primaryStat: 'str', startSigil: 'STR' },
  astral: { name: 'Astral Pact', primaryStat: 'int', startActionBuff: 'INT' },
};

/**
 * Tactically curated 3-Unit Squad Resonance:
 * Rewards intentional team building across both Stat Archetypes (Tri-Style Relay vs Dual Focus vs Mono Sovereign)
 * and shared Chibi Traits (2/3 or 3/3 Trait Pact) without introducing runaway stat inflation.
 */
export function computeSquadResonance(chibiIds: readonly string[]): SquadResonanceBonus {
  const defs = chibiIds
    .slice(0, 3)
    .map((id) => {
      try {
        return getChibiById(id);
      } catch {
        return null;
      }
    })
    .filter((d): d is ChibiDef => d !== null);

  const archCounts = new Map<StatArchetype, number>();
  const traitCounts = new Map<ChibiTrait, number>();
  for (const d of defs) {
    archCounts.set(d.archetype, (archCounts.get(d.archetype) ?? 0) + 1);
    traitCounts.set(d.trait, (traitCounts.get(d.trait) ?? 0) + 1);
  }

  let dominantArch: StatArchetype | undefined;
  let maxArchCount = 0;
  for (const [arch, cnt] of archCounts.entries()) {
    if (cnt > maxArchCount) {
      maxArchCount = cnt;
      dominantArch = arch;
    }
  }

  let traitResonance: SquadTraitResonance | undefined;
  for (const [trait, cnt] of traitCounts.entries()) {
    if (cnt >= 2) {
      const count: 2 | 3 = cnt >= 3 ? 3 : 2;
      const meta = SQUAD_TRAIT_META[trait];
      const statPct = count === 3 ? 12 : 6;
      const statTxt = meta.primaryStat === 'maxHp' ? 'HP' : meta.primaryStat.toUpperCase();
      let mechTxt = '';
      const res: SquadTraitResonance = {
        trait,
        count,
        label: `${meta.name} (${count}/3)`,
        desc: '',
        statPct,
        primaryStat: meta.primaryStat,
      };
      if (meta.startSigil) {
        const amt = count === 3 ? 2 : 1;
        res.startSigil = { stat: meta.startSigil, amount: amt };
        mechTxt = `+${amt} ${meta.startSigil} Sigil T1`;
      } else if (meta.startGuardPct) {
        const pct = count === 3 ? 14 : 8;
        res.startGuardPct = pct;
        mechTxt = `+${pct}% HP Guard T1`;
      } else if (meta.startActionBuff) {
        const amt = count === 3 ? 2 : 1;
        res.startActionBuff = { stat: meta.startActionBuff, amount: amt };
        mechTxt = `+${amt} ${meta.startActionBuff} ACT T1`;
      }
      res.desc = `+${statPct}% ${statTxt} · ${mechTxt}`;
      traitResonance = res;
      break;
    }
  }

  // Tri-Trait Prism Pact: when all 3 squad Chibis carry distinct Traits
  if (!traitResonance && defs.length === 3 && traitCounts.size === 3) {
    traitResonance = {
      trait: 'prism',
      count: 3,
      label: 'Prism Pact (3 Traits)',
      desc: '+5% All Stats · Switch +1 Sigil · +20% Sigil Burst',
      statPct: 5,
      primaryStat: 'str',
      allStatsPct: 5,
      onSwitchSigil: 1,
      sigilBurstPct: 20,
    };
  }

  if (maxArchCount >= 3 && dominantArch) {
    return {
      archetypeKind: 'mono-sovereign',
      archetypeLabel: `MONO ${dominantArch} (3/3)`,
      archetypeDesc: `+18% ${dominantArch} Skill DMG · Start +2 ${dominantArch} ACT & ×1 ${dominantArch} Combo`,
      dominantArchetype: dominantArch,
      archetypeDmgPct: 18,
      crossComboDmgPct: 0,
      crossComboActionBuff: 0,
      startActionBuffs: { [dominantArch]: 2 },
      startCombo: { stat: dominantArch, stacks: 1 },
      traitResonance,
    };
  }

  if (maxArchCount === 2 && dominantArch) {
    return {
      archetypeKind: 'dual-focus',
      archetypeLabel: `DUAL ${dominantArch} (2/3)`,
      archetypeDesc: `+10% ${dominantArch} Skill DMG · Start +1 ${dominantArch} ACT`,
      dominantArchetype: dominantArch,
      archetypeDmgPct: 10,
      crossComboDmgPct: 0,
      crossComboActionBuff: 0,
      startActionBuffs: { [dominantArch]: 1 },
      traitResonance,
    };
  }

  return {
    archetypeKind: 'tri-style',
    archetypeLabel: 'TRI-STYLE RELAY (3)',
    archetypeDesc: '+20% Cross-Combo DMG · Cross-Combo grants +1 matching ACT',
    archetypeDmgPct: 0,
    crossComboDmgPct: 20,
    crossComboActionBuff: 1,
    startActionBuffs: {},
    traitResonance,
  };
}
