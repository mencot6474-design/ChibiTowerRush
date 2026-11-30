import type {
  ChibiTrait,
  CoreStats,
  EquipmentDef,
  EquipmentSlot,
  GearSigilEffects,
  OwnedEquipmentItem,
  RarityTier,
  StatArchetype,
  StatKey,
  StatModifier,
  SynergyBonus,
  TowerDifficulty,
} from './GameTypes';

export const EQUIPMENT_SLOT_META: Record<
  EquipmentSlot,
  { label: string; shortLabel: string; icon: string }
> = {
  weapon: { label: 'Weapon', shortLabel: 'WPN', icon: 'equipment/eq-wpn-iron-blade.webp' },
  helm: { label: 'Helm', shortLabel: 'HLM', icon: 'equipment/eq-hlm-glacier-crest.webp' },
  accessory: { label: 'Visor', shortLabel: 'VSR', icon: 'equipment/eq-acc-chrono-compass.webp' },
  armor: { label: 'Armor', shortLabel: 'ARM', icon: 'equipment/eq-arm-vanguard-vest.webp' },
  wings: { label: 'Wings', shortLabel: 'WNG', icon: 'equipment/eq-wng-solaris-halo.webp' },
  core: { label: 'Soul Core', shortLabel: 'COR', icon: 'equipment/eq-cor-prism-heart.webp' },
};

export const TRAIT_SYNERGY_META: Record<
  ChibiTrait,
  {
    name: string;
    primaryStat: StatKey;
    secondaryStat: StatKey;
    color: string;
    icon: string;
  }
> = {
  crimson: {
    name: 'Crimson Fury',
    primaryStat: 'str',
    secondaryStat: 'maxHp',
    color: '#ff3358',
    icon: 'enchants/blazing.webp',
  },
  frost: {
    name: 'Glacier Bastion',
    primaryStat: 'maxHp',
    secondaryStat: 'int',
    color: '#38bdf8',
    icon: 'enchants/glacial.webp',
  },
  chrono: {
    name: 'Chrono Tempo',
    primaryStat: 'agi',
    secondaryStat: 'int',
    color: '#d8ff00',
    icon: 'enchants/timeless.webp',
  },
  abyss: {
    name: 'Abyssal Arcana',
    primaryStat: 'int',
    secondaryStat: 'str',
    color: '#c084fc',
    icon: 'enchants/cataclysmic.webp',
  },
  eclipse: {
    name: 'Eclipse Edge',
    primaryStat: 'str',
    secondaryStat: 'agi',
    color: '#f59e0b',
    icon: 'enchants/sundering.webp',
  },
  astral: {
    name: 'Astral Radiance',
    primaryStat: 'int',
    secondaryStat: 'maxHp',
    color: '#00f0ff',
    icon: 'enchants/radiant.webp',
  },
};

export const EQUIPMENT_CATALOG: readonly EquipmentDef[] = [
  // === WEAPONS (6 — 1 per Set Trait) ===
  {
    id: 'eq-wpn-iron-blade',
    name: 'Iron Edge',
    slot: 'weapon',
    rarity: 1,
    setTrait: 'astral',
    icon: 'research/strike.webp',
    baseStats: { str: 8, agi: 3 },
    description: 'Standard forged blade tuned with radiant starter resonance.',
  },
  {
    id: 'eq-wpn-frost-fang',
    name: 'Rime Cleaver',
    slot: 'weapon',
    rarity: 2,
    setTrait: 'frost',
    icon: 'enchants/glacial.webp',
    baseStats: { str: 12, maxHp: 22 },
    description: 'Crystalline axe that bolsters vitality alongside impact.',
  },
  {
    id: 'eq-wpn-chrono-dagger',
    name: 'Chrono Needle',
    slot: 'weapon',
    rarity: 3,
    setTrait: 'chrono',
    icon: 'enchants/thundering.webp',
    baseStats: { agi: 20, str: 10 },
    pctStats: { agi: 6 },
    description: 'Phase-shifted blade accelerating every flurry.',
  },
  {
    id: 'eq-wpn-abyss-scepter',
    name: 'Abyssal Conduit',
    slot: 'weapon',
    rarity: 4,
    setTrait: 'abyss',
    icon: 'enchants/cataclysmic.webp',
    baseStats: { int: 32, str: 14 },
    pctStats: { int: 10 },
    description: 'Void-forged staff channeling raw astral devastation.',
  },
  {
    id: 'eq-wpn-ember-gauntlet',
    name: 'Crimson Cataclysm',
    slot: 'weapon',
    rarity: 5,
    setTrait: 'crimson',
    icon: 'relics/ember_gauntlet.webp',
    baseStats: { str: 48, agi: 18, maxHp: 45 },
    pctStats: { str: 16 },
    description: 'Mythic war gauntlet burning with sovereign flame.',
  },
  {
    id: 'eq-wpn-eclipse-reaver',
    name: 'Eclipse Severer',
    slot: 'weapon',
    rarity: 5,
    setTrait: 'eclipse',
    icon: 'enchants/sundering.webp',
    baseStats: { str: 44, agi: 28 },
    pctStats: { str: 12, agi: 10 },
    description: 'Twin-edge mythic sabre that cleaves through guard.',
  },

  // === HELMS (6) ===
  {
    id: 'eq-hlm-scout-cap',
    name: 'Recruit Visor',
    slot: 'helm',
    rarity: 1,
    setTrait: 'chrono',
    icon: 'hud/stats.webp',
    baseStats: { agi: 6, maxHp: 18 },
    description: 'Lightweight tactical headgear for tower scouts.',
  },
  {
    id: 'eq-hlm-glacier-crest',
    name: 'Frostguard Helm',
    slot: 'helm',
    rarity: 2,
    setTrait: 'frost',
    icon: 'relics/frostmoon_chalice.webp',
    baseStats: { maxHp: 38, int: 8 },
    description: 'Reinforced ice-steel crest protecting against heavy blows.',
  },
  {
    id: 'eq-hlm-crimson-horns',
    name: 'Warlord Horns',
    slot: 'helm',
    rarity: 3,
    setTrait: 'crimson',
    icon: 'enchants/blazing.webp',
    baseStats: { str: 16, maxHp: 46 },
    pctStats: { str: 5 },
    description: 'Horned battle helm resonating with berserk fury.',
  },
  {
    id: 'eq-hlm-eclipse-mask',
    name: 'Umbral Diadem',
    slot: 'helm',
    rarity: 4,
    setTrait: 'eclipse',
    icon: 'relics/overlord_sigil.webp',
    baseStats: { str: 24, agi: 20, maxHp: 55 },
    pctStats: { str: 8, agi: 6 },
    description: 'Shadow-forged crown granting lethal precision.',
  },
  {
    id: 'eq-hlm-starwell-crown',
    name: 'Starwell Sovereign',
    slot: 'helm',
    rarity: 5,
    setTrait: 'astral',
    icon: 'relics/starwell_crown.webp',
    baseStats: { int: 42, maxHp: 95, agi: 16 },
    pctStats: { int: 14, maxHp: 10 },
    description: 'Celestial diadem worn by astral tower rulers.',
  },
  {
    id: 'eq-hlm-abyss-gaze',
    name: 'Abyssal Cowl',
    slot: 'helm',
    rarity: 3,
    setTrait: 'abyss',
    icon: 'enchants/spellbound.webp',
    baseStats: { int: 20, maxHp: 36 },
    pctStats: { int: 6 },
    description: 'Hood woven from rift threads to amplify arcane force.',
  },

  // === ACCESSORY / VISOR (6 — 1 per Set Trait) ===
  {
    id: 'eq-acc-miner-lantern',
    name: 'Delver Charm',
    slot: 'accessory',
    rarity: 1,
    setTrait: 'frost',
    icon: 'relics/miner_lantern.webp',
    baseStats: { int: 6, maxHp: 16 },
    description: 'Frosted guiding talisman that steadies focus in dark floors.',
  },
  {
    id: 'eq-acc-chrono-compass',
    name: 'Abyssal Compass',
    slot: 'accessory',
    rarity: 2,
    setTrait: 'abyss',
    icon: 'relics/chrono_compass.webp',
    baseStats: { int: 14, str: 8 },
    description: 'Void-brass dial tuned to arcane rift currents.',
  },
  {
    id: 'eq-acc-storm-bell',
    name: 'Crimson Chime',
    slot: 'accessory',
    rarity: 3,
    setTrait: 'crimson',
    icon: 'relics/storm_bell.webp',
    baseStats: { str: 22, maxHp: 28 },
    pctStats: { str: 8 },
    description: 'Resonant war-bell that ignites relentless frontline combos.',
  },
  {
    id: 'eq-acc-astral-orrery',
    name: 'Astral Orrery',
    slot: 'accessory',
    rarity: 4,
    setTrait: 'astral',
    icon: 'relics/astral_orrery.webp',
    baseStats: { int: 30, maxHp: 48 },
    pctStats: { int: 10 },
    description: 'Miniature star-map orbiting its bearer.',
  },
  {
    id: 'eq-acc-chrono-astrolabe',
    name: 'Eternal Astrolabe',
    slot: 'accessory',
    rarity: 5,
    setTrait: 'chrono',
    icon: 'relics/chrono_astrolabe.webp',
    baseStats: { agi: 44, int: 26, str: 14 },
    pctStats: { agi: 16 },
    description: 'Mythic timekeeper bending turn cadence to your will.',
  },
  {
    id: 'eq-acc-gem-magnet',
    name: 'Eclipse Talisman',
    slot: 'accessory',
    rarity: 3,
    setTrait: 'eclipse',
    icon: 'relics/gem_magnet.webp',
    baseStats: { str: 15, agi: 15 },
    pctStats: { str: 6 },
    description: 'Polarized emblem empowering aggressive strikes.',
  },

  // === ARMOR (6 — 1 per Set Trait) ===
  {
    id: 'eq-arm-vanguard-vest',
    name: 'Vanguard Plate',
    slot: 'armor',
    rarity: 1,
    setTrait: 'chrono',
    icon: 'art/stat-guard.webp',
    baseStats: { maxHp: 36, agi: 4 },
    description: 'Agile tower plating built to absorb chip damage without slowing tempo.',
  },
  {
    id: 'eq-arm-crimson-mail',
    name: 'Bloodsteel Coat',
    slot: 'armor',
    rarity: 2,
    setTrait: 'crimson',
    icon: 'research/chibi_power.webp',
    baseStats: { maxHp: 54, str: 10 },
    description: 'Reinforced crimson lamellar for frontline brawlers.',
  },
  {
    id: 'eq-arm-frost-mantle',
    name: 'Glacier Mantle',
    slot: 'armor',
    rarity: 3,
    setTrait: 'frost',
    icon: 'enchants/quaking.webp',
    baseStats: { maxHp: 82, int: 12 },
    pctStats: { maxHp: 8 },
    description: 'Dense frostweave armor radiating a protective ward.',
  },
  {
    id: 'eq-arm-commander-plate',
    name: 'Sovereign Cuirass',
    slot: 'armor',
    rarity: 4,
    setTrait: 'eclipse',
    icon: 'relics/commander_banner.webp',
    baseStats: { maxHp: 110, str: 22, agi: 14 },
    pctStats: { maxHp: 10 },
    description: 'Ceremonial heavy armor forged for elite commanders.',
  },
  {
    id: 'eq-arm-abyss-shroud',
    name: 'Abyssal Aegis',
    slot: 'armor',
    rarity: 5,
    setTrait: 'abyss',
    icon: 'relics/abyssal_heart.webp',
    baseStats: { maxHp: 165, int: 32, str: 18 },
    pctStats: { maxHp: 16, int: 8 },
    description: 'Living void-shell that converts malice into fortitude.',
  },
  {
    id: 'eq-arm-astral-robe',
    name: 'Starlight Vestment',
    slot: 'armor',
    rarity: 3,
    setTrait: 'astral',
    icon: 'enchants/radiant.webp',
    baseStats: { maxHp: 68, int: 18 },
    pctStats: { maxHp: 6 },
    description: 'Luminous battle robe woven from astral filaments.',
  },

  // === WINGS / BACK (6) ===
  {
    id: 'eq-wng-scout-cloak',
    name: 'Breeze Cloak',
    slot: 'wings',
    rarity: 1,
    setTrait: 'chrono',
    icon: 'enchants/surging.webp',
    baseStats: { agi: 7, maxHp: 14 },
    description: 'Billowing mantle that lightens every step.',
  },
  {
    id: 'eq-wng-crimson-cape',
    name: 'Ember Mantle',
    slot: 'wings',
    rarity: 2,
    setTrait: 'crimson',
    icon: 'enchants/blazing.webp',
    baseStats: { str: 11, agi: 8, maxHp: 24 },
    description: 'Scorched banner-cape carried by crimson vanguard.',
  },
  {
    id: 'eq-wng-frost-plumes',
    name: 'Rime Pinions',
    slot: 'wings',
    rarity: 3,
    setTrait: 'frost',
    icon: 'enchants/glacial.webp',
    baseStats: { maxHp: 58, int: 16 },
    pctStats: { maxHp: 6 },
    description: 'Crystalline frost wings radiating cooling mist.',
  },
  {
    id: 'eq-wng-void-wings',
    name: 'Rift Wings',
    slot: 'wings',
    rarity: 4,
    setTrait: 'abyss',
    icon: 'hud/rift_shard.webp',
    baseStats: { int: 28, agi: 20, maxHp: 40 },
    pctStats: { int: 9 },
    description: 'Spectral void pinions pulsing with dark energy.',
  },
  {
    id: 'eq-wng-solaris-halo',
    name: 'Solaris Elysium Wings',
    slot: 'wings',
    rarity: 5,
    setTrait: 'astral',
    icon: 'relics/solaris_elysium_halo.webp',
    baseStats: { int: 38, agi: 32, maxHp: 85 },
    pctStats: { int: 12, agi: 12 },
    description: 'Radiant seraphic wings crowned with solar light.',
  },
  {
    id: 'eq-wng-eclipse-thrusters',
    name: 'Eclipse Thrusters',
    slot: 'wings',
    rarity: 4,
    setTrait: 'eclipse',
    icon: 'enchants/sundering.webp',
    baseStats: { str: 26, agi: 24 },
    pctStats: { agi: 9 },
    description: 'Armored dark-alloy stabilizers built for rapid dives.',
  },

  // === SOUL CORE / RING (6) ===
  {
    id: 'eq-cor-quartz-seal',
    name: 'Quartz Core',
    slot: 'core',
    rarity: 1,
    setTrait: 'abyss',
    icon: 'hud/sparkle.webp',
    baseStats: { int: 7, maxHp: 15 },
    description: 'Unrefined soul crystal humming with faint resonance.',
  },
  {
    id: 'eq-cor-hourglass',
    name: 'Celestial Hourglass',
    slot: 'core',
    rarity: 2,
    setTrait: 'chrono',
    icon: 'relics/celestial_hourglass.webp',
    baseStats: { agi: 12, int: 10, maxHp: 20 },
    description: 'Condensed sand of timeless corridors.',
  },
  {
    id: 'eq-cor-frost-sigil',
    name: 'Glacier Sigil',
    slot: 'core',
    rarity: 3,
    setTrait: 'frost',
    icon: 'hud/enchant.webp',
    baseStats: { maxHp: 64, str: 10, int: 10 },
    pctStats: { maxHp: 8 },
    description: 'Frozen core stabilizing defense in prolonged fights.',
  },
  {
    id: 'eq-cor-prism-heart',
    name: 'Prism Heart',
    slot: 'core',
    rarity: 4,
    setTrait: 'astral',
    icon: 'relics/prism_heart.webp',
    baseStats: { maxHp: 75, str: 18, agi: 18, int: 24 },
    pctStats: { int: 8, maxHp: 6 },
    description: 'Refractive crystal amplifying every combat stat.',
  },
  {
    id: 'eq-cor-nightmare-core',
    name: 'Eclipse Nightmare Core',
    slot: 'core',
    rarity: 5,
    setTrait: 'eclipse',
    icon: 'relics/eclipse_nightmare_core.webp',
    baseStats: { str: 38, agi: 32, int: 24, maxHp: 90 },
    pctStats: { str: 12, agi: 10, int: 10 },
    description: 'Mythic singularity core harvested from eclipse sovereigns.',
  },
  {
    id: 'eq-cor-crimson-spark',
    name: 'Crimson Reactor',
    slot: 'core',
    rarity: 4,
    setTrait: 'crimson',
    icon: 'enchants/blazing.webp',
    baseStats: { str: 30, maxHp: 65 },
    pctStats: { str: 10 },
    description: 'Volatile ruby core driving relentless assault.',
  },
];

const EQUIPMENT_MAP = new Map(EQUIPMENT_CATALOG.map((e) => [e.id, e]));

export const STARTER_EQUIPMENT_DEF_IDS: readonly string[] = [
  'eq-wpn-iron-blade',
  'eq-hlm-scout-cap',
  'eq-acc-miner-lantern',
  'eq-arm-vanguard-vest',
  'eq-wng-scout-cloak',
  'eq-cor-quartz-seal',
];

export function getEquipmentById(id: string): EquipmentDef {
  const found = EQUIPMENT_MAP.get(id);
  if (!found) throw new Error(`Unknown equipment id: ${id}`);
  return found;
}

export function getEquipmentByRarity(rarity: RarityTier): EquipmentDef[] {
  return EQUIPMENT_CATALOG.filter((e) => e.rarity === rarity);
}

/**
 * Slot-based Equipment Enhance cost curve (+0..+100):
 * Permanent per-slot upgrade shared across all current & future gear in that slot,
 * with a quadratic curve past +20 so +100 is a true multi-week progression goal.
 */
export function getEquipmentEnhanceCost(enhance: number, _rarity: RarityTier = 1): { gold: number; essence: number } {
  const safeEnh = Math.max(0, Math.floor(enhance));
  return {
    gold: Math.round(90 + safeEnh * 65 + safeEnh * safeEnh * 3.2),
    essence: Math.max(3, Math.round(4 + safeEnh * 0.9 + safeEnh * safeEnh * 0.018)),
  };
}

export function getEquipmentSalvageValue(item: OwnedEquipmentItem): { gold: number; essence: number } {
  const def = getEquipmentById(item.defId);
  return {
    gold: Math.round(def.rarity * 30),
    essence: Math.round(def.rarity * 5),
  };
}

/**
 * Normal Tower Gear Sync: gradually unlocks flat Equipment power from 35% at B1F to 100% at B60F+
 * so early/mid Normal runs preserve roguelike leveling & combo tension while Nightmare stays 100% uncapped.
 */
export function getTowerGearSyncMultiplier(floor: number, difficulty: TowerDifficulty = 'normal'): number {
  if (difficulty === 'nightmare') return 1;
  const clampedFloor = Math.max(1, Math.floor(floor));
  return Math.min(1, 0.35 + ((clampedFloor - 1) / 59) * 0.65);
}

/**
 * Pattern 1 (rpg skill): Each equipped item pushes source-tagged flat & pct modifiers.
 * Additive + diminishing scaling prevents quadratic runaway at high level/enhance while keeping upgrades rewarding.
 */
export function getEquipmentItemModifiers(item: OwnedEquipmentItem, syncMult = 1): StatModifier[] {
  const def = getEquipmentById(item.defId);
  const lv = Math.max(1, item.level);
  const enh = Math.max(0, item.enhance);
  const scale = 1 + (lv - 1) * 0.015 + Math.min(30, enh) * 0.035 + Math.max(0, enh - 30) * 0.0175;
  const safeSync = Math.max(0.25, Math.min(1, syncMult));
  const mods: StatModifier[] = [];
  const statKeys: StatKey[] = ['maxHp', 'str', 'agi', 'int'];

  for (const key of statKeys) {
    const flat = def.baseStats[key];
    if (flat && flat > 0) {
      const scaled = flat * scale * safeSync;
      mods.push({
        stat: key,
        kind: 'flat',
        value: Math.max(1, enh > 0 ? Math.ceil(scaled) : Math.round(scaled)),
        source: item.uid,
      });
    }
    const pct = def.pctStats?.[key];
    if (pct && pct > 0) {
      mods.push({
        stat: key,
        kind: 'pct',
        value: pct + Math.floor(enh / 15),
        source: item.uid,
      });
    }
  }
  return mods;
}

export const TRAIT_SIGIL_SYNERGY: Record<
  ChibiTrait,
  {
    roleTag: string;
    mode: 'turnStart' | 'onSwitch';
    stat4: StatArchetype;
    stat6Secondary?: StatArchetype;
    text4: string;
    text6: string;
  }
> = {
  crimson: {
    roleTag: 'COMBO & BLEED',
    mode: 'turnStart',
    stat4: 'STR',
    text4: '+1 STR Sigil/turn · +12% STR Combo DMG',
    text6: '+1 STR Sigil/turn · +1 STR Combo (1×/turn) · +25% STR Combo & Bleed DMG',
  },
  frost: {
    roleTag: 'GUARD & HEAL',
    mode: 'turnStart',
    stat4: 'MHP',
    text4: '+8% Max HP Guard/turn · +25% Protective Heal',
    text6: '+14% Max HP Guard/turn · +45% Protective & +35% Offensive Heal',
  },
  chrono: {
    roleTag: 'BUFF & OVERTIME',
    mode: 'turnStart',
    stat4: 'AGI',
    text4: 'Start +2 AGI ACT · +25% Barrage/EoT DMG',
    text6: 'Start +3 AGI ACT · +45% Barrage/EoT DMG · -1 Skill CD on Turn 1',
  },
  abyss: {
    roleTag: 'SIGIL & CURSE',
    mode: 'turnStart',
    stat4: 'INT',
    text4: '+1 INT Sigil/turn · +20% Sigil & Curse DMG',
    text6: '+2 INT Sigil/turn · +40% Sigil & Curse DMG',
  },
  eclipse: {
    roleTag: 'SWITCH & CROSS',
    mode: 'onSwitch',
    stat4: 'STR',
    stat6Secondary: 'AGI',
    text4: '+1 STR Sigil on Switch · +20% Cross-Combo DMG',
    text6: '+1 STR & +1 AGI Sigil on Switch · +40% Cross-Combo · 1st Switch 0 AP/turn',
  },
  astral: {
    roleTag: 'DUAL SIGIL & MEND',
    mode: 'onSwitch',
    stat4: 'INT',
    stat6Secondary: 'MHP',
    text4: '+1 INT Sigil on Switch · +15% Sigil & Heal Power',
    text6: '+1 INT & +1 MHP Sigil on Switch · +30% Sigil DMG & +25% Heal Power',
  },
};

export function computeGearSigilEffects(equippedItems: readonly OwnedEquipmentItem[]): GearSigilEffects {
  const result: GearSigilEffects = { turnStart: {}, onSwitch: {}, burstBonusPct: 0 };
  const counts = new Map<ChibiTrait, number>();
  for (const item of equippedItems) {
    const def = getEquipmentById(item.defId);
    counts.set(def.setTrait, (counts.get(def.setTrait) ?? 0) + 1);
  }
  for (const [trait, count] of counts.entries()) {
    if (count < 4) continue;
    const is6 = count >= 6;
    if (trait === 'crimson') {
      result.turnStart.STR = (result.turnStart.STR ?? 0) + 1;
      result.strComboDmgPct = (result.strComboDmgPct ?? 0) + (is6 ? 25 : 12);
      if (is6) {
        result.strExtraComboPerTurn = (result.strExtraComboPerTurn ?? 0) + 1;
        result.bleedDmgPct = (result.bleedDmgPct ?? 0) + 25;
      }
    } else if (trait === 'frost') {
      result.turnStartGuardPct = (result.turnStartGuardPct ?? 0) + (is6 ? 14 : 8);
      result.protectiveHealPct = (result.protectiveHealPct ?? 0) + (is6 ? 45 : 25);
      if (is6) {
        result.offensiveHealPct = (result.offensiveHealPct ?? 0) + 35;
      }
    } else if (trait === 'chrono') {
      result.startAgiActionBuffs = (result.startAgiActionBuffs ?? 0) + (is6 ? 3 : 2);
      result.barrageDmgPct = (result.barrageDmgPct ?? 0) + (is6 ? 45 : 25);
      if (is6) {
        result.turn1CdHaste = (result.turn1CdHaste ?? 0) + 1;
      }
    } else if (trait === 'abyss') {
      result.turnStart.INT = (result.turnStart.INT ?? 0) + (is6 ? 2 : 1);
      result.burstBonusPct += is6 ? 40 : 20;
      result.curseDmgPct = (result.curseDmgPct ?? 0) + (is6 ? 40 : 20);
    } else if (trait === 'eclipse') {
      result.onSwitch.STR = (result.onSwitch.STR ?? 0) + 1;
      if (is6) {
        result.onSwitch.AGI = (result.onSwitch.AGI ?? 0) + 1;
        result.freeFirstSwitchPerTurn = true;
      }
      result.crossComboDmgPct = (result.crossComboDmgPct ?? 0) + (is6 ? 40 : 20);
    } else if (trait === 'astral') {
      result.onSwitch.INT = (result.onSwitch.INT ?? 0) + 1;
      if (is6) {
        result.onSwitch.MHP = (result.onSwitch.MHP ?? 0) + 1;
      }
      result.burstBonusPct += is6 ? 30 : 15;
      result.healPowerPct = (result.healPowerPct ?? 0) + (is6 ? 25 : 15);
    }
  }
  return result;
}

export function computeSynergyBonuses(equippedItems: readonly OwnedEquipmentItem[]): SynergyBonus[] {
  const counts = new Map<ChibiTrait, number>();
  for (const item of equippedItems) {
    const def = getEquipmentById(item.defId);
    counts.set(def.setTrait, (counts.get(def.setTrait) ?? 0) + 1);
  }

  const bonuses: SynergyBonus[] = [];
  for (const [trait, count] of counts.entries()) {
    const meta = TRAIT_SYNERGY_META[trait];
    const sigilMeta = TRAIT_SIGIL_SYNERGY[trait];
    const tier: 0 | 2 | 4 | 6 = count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
    const mods: StatModifier[] = [];
    let label = `${meta.name} (${count}/2)`;

    if (tier === 2) {
      mods.push({ stat: meta.primaryStat, kind: 'pct', value: 10, source: `synergy-${trait}` });
      label = `${meta.name} 2pc: +10% ${meta.primaryStat.toUpperCase()}`;
    } else if (tier === 4) {
      mods.push({ stat: meta.primaryStat, kind: 'pct', value: 22, source: `synergy-${trait}` });
      mods.push({ stat: 'maxHp', kind: 'pct', value: 10, source: `synergy-${trait}` });
      label = `${meta.name} 4pc: +22% ${meta.primaryStat.toUpperCase()}, +10% HP · ${sigilMeta.text4}`;
    } else if (tier === 6) {
      mods.push({ stat: meta.primaryStat, kind: 'pct', value: 38, source: `synergy-${trait}` });
      mods.push({ stat: 'maxHp', kind: 'pct', value: 20, source: `synergy-${trait}` });
      mods.push({ stat: meta.secondaryStat, kind: 'pct', value: 15, source: `synergy-${trait}` });
      label = `${meta.name} 6pc: +38% ${meta.primaryStat.toUpperCase()}, +20% HP, +15% ${meta.secondaryStat.toUpperCase()} · ${sigilMeta.text6}`;
    }

    bonuses.push({ trait, count, tier, label, modifiers: mods });
  }

  return bonuses.sort((a, b) => b.count - a.count || a.trait.localeCompare(b.trait));
}

export function buildAllEquipmentModifiers(
  equippedItems: readonly OwnedEquipmentItem[],
  options?: { floor?: number; difficulty?: TowerDifficulty },
): StatModifier[] {
  const syncMult =
    typeof options?.floor === 'number'
      ? getTowerGearSyncMultiplier(options.floor, options.difficulty ?? 'normal')
      : 1;
  const mods: StatModifier[] = [];
  for (const item of equippedItems) {
    mods.push(...getEquipmentItemModifiers(item, syncMult));
  }
  for (const syn of computeSynergyBonuses(equippedItems)) {
    mods.push(...syn.modifiers);
  }
  return mods;
}

/**
 * Pure modifier-stack evaluator (rpg skill Pattern 1):
 * Derived = round((Base + sum(flat)) * (1 + sum(pct) / 100))
 */
export function applyStatModifiers(base: CoreStats, modifiers: readonly StatModifier[]): CoreStats {
  const computeOne = (key: StatKey): number => {
    let flat = 0;
    let pct = 0;
    for (const m of modifiers) {
      if (m.stat !== key) continue;
      if (m.kind === 'flat') flat += m.value;
      else pct += m.value;
    }
    return Math.max(1, Math.round((base[key] + flat) * (1 + pct / 100)));
  };

  return {
    maxHp: computeOne('maxHp'),
    str: computeOne('str'),
    agi: computeOne('agi'),
    int: computeOne('int'),
  };
}

export function computeEquipmentPower(item: OwnedEquipmentItem): number {
  const mods = getEquipmentItemModifiers(item);
  let score = 0;
  for (const m of mods) {
    if (m.kind === 'flat') {
      score += m.stat === 'maxHp' ? m.value * 1.4 : m.value * 4.5;
    } else {
      score += m.value * 14;
    }
  }
  return Math.round(score);
}

export function computeCombatPowerFromStats(stats: CoreStats, skillLevelsSum = 0): number {
  return Math.round(stats.maxHp * 1.8 + (stats.str + stats.agi + stats.int) * 6.5 + skillLevelsSum * 45);
}

export function formatPowerNumber(power: number): string {
  if (power >= 1_000_000) return `${(power / 1_000_000).toFixed(1)}M`;
  if (power >= 10_000) return `${(power / 1_000).toFixed(1)}K`;
  return power.toLocaleString('en-US');
}
