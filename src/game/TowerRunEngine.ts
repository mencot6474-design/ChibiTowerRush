import { SKILL_CATALOG, STARTER_SKILL_IDS, getPassiveById, getSkillById } from './AbilityCatalog';
import {
  getChibiById,
  getMaxLevelCapForStars,
} from './ChibiCatalog';
import { computeTeamStats, createCombatState, getEffectiveSkillCooldown } from './CombatEngine';
import { buildAllEquipmentModifiers, getEquipmentById } from './EquipmentCatalog';
import { getEventById, pickRandomEvent } from './EventCatalog';
import type {
  ActiveRunBlessing,
  AscensionModifierDef,
  AscensionModifierId,
  CombatSkillSlot,
  CombatState,
  DefeatCauseSummary,
  EquippedChibiSlot,
  FloorNodeKind,
  OwnedEquipmentItem,
  PortalColor,
  RewardBoon,
  RoomChoice,
  RunBlessingId,
  RunCurseId,
  RunSummary,
  SectorRouteOption,
  ShopItem,
  SignalTier,
  SkillSlotMod,
  TowerAnomalyId,
  TowerDifficulty,
  TowerPactId,
  TowerRunState,
} from './GameTypes';
import {
  MAX_ACTIVE_RELICS,
  getRelicById,
  getRelicSalvageGold,
  pickRandomRelic,
} from './RelicCatalog';
import {
  getBossMaterialIdForChapter,
  getEnemyMaterialIdForTrait,
  mergeMaterialCounts,
} from './MaterialCatalog';
import {
  computePactLootBonusPct,
  getBossPassiveForChibi,
  getPortalByColor,
  getRunBlessingById,
  getRunCurseById,
  getTowerAnomalyById,
  pickRandomBlessing,
  pickRandomCurse,
  pickTowerAnomaly,
  pickTowerAnomalyByTier,
} from './TowerSystemsCatalog';

export const ASCENSION_FLOOR_INTERVAL = 120;
export const TOWER_LAW_INTERVAL = 30;
export const CHECKPOINT_FLOORS = [1, 10, 50, 100] as const;
export const NORMAL_CHECKPOINT_FLOORS = CHECKPOINT_FLOORS;
export type CheckpointFloor = (typeof CHECKPOINT_FLOORS)[number];

export interface CheckpointScaling {
  runLevel: number;
  runStatBonusPct: number;
  runBonusMaxHp: number;
  skillBonusPct: number;
}

export function getCheckpointScaling(floor: number): CheckpointScaling {
  if (floor >= 100) {
    return { runLevel: 70, runStatBonusPct: 280, runBonusMaxHp: 1200, skillBonusPct: 150 };
  }
  if (floor >= 50) {
    return { runLevel: 45, runStatBonusPct: 140, runBonusMaxHp: 450, skillBonusPct: 75 };
  }
  if (floor >= 10) {
    return { runLevel: 8, runStatBonusPct: 24, runBonusMaxHp: 60, skillBonusPct: 15 };
  }
  return { runLevel: 1, runStatBonusPct: 0, runBonusMaxHp: 0, skillBonusPct: 0 };
}

/**
 * Isolated per-run starting Gold (strictly decoupled from Lobby Meta Gold).
 * Fresh Floor 1 runs always start at 0 Run Gold; Checkpoints receive a calibrated ~3-combat stipend.
 */
export function getStartingRunGold(startingFloor = 1): number {
  if (startingFloor >= 100) return 1150;
  if (startingFloor >= 50) return 580;
  if (startingFloor >= 10) return 160;
  return 0;
}

/**
 * Continuous per-floor economy scaling (+14.5% per floor, uncapped for endless climbs)
 * so Shop, Tech Shrine, Reroll, and Salvage stay tightly proportioned to combat Coin income at every floor.
 */
export function getSectorPriceScale(floor: number): number {
  const d = Math.max(0, Math.floor(floor) - 1);
  return Number((1 + d * 0.145).toFixed(3));
}

export function scaleEventGold(baseGold: number, floor: number): number {
  return Math.max(10, Math.round(baseGold * getSectorPriceScale(floor)));
}

export function scaleEventMaxHp(baseAmount: number, currentMaxHp: number): number {
  const pct = baseAmount >= 30 ? 0.12 : 0.08;
  return Math.max(baseAmount, Math.round(currentMaxHp * pct));
}

/**
 * Polynomial run EXP curve (rpg skill): keeps early levels snappy and late-tower
 * leveling aligned with B10F / B50F / B100F checkpoints without exponential runaway.
 */
export function getExpToNextLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return Math.round(25 + (lv - 1) * 14 + (lv - 1) * (lv - 1) * 0.45);
}

export function getCombatExpReward(floor: number, isElite: boolean, isBoss: boolean): number {
  const f = Math.max(1, Math.floor(floor));
  const base = 18 + (f - 1) * 11 + (f - 1) * (f - 1) * 0.28;
  return Math.round(base * (isBoss ? 2.4 : isElite ? 1.55 : 1));
}

export const ASCENSION_MODIFIER_CATALOG: readonly AscensionModifierDef[] = [
  {
    id: 'enemy-hp-surge',
    name: 'TITAN VITALITY PROTOCOL',
    hazardText: 'Enemies +35% Max HP',
    boonText: '+40% Gold & Gems from combat',
    icon: 'modifiers/law-enemy-hp-surge.webp',
    enemyHpPct: 35,
    rewardBonusPct: 40,
  },
  {
    id: 'enemy-atk-frenzy',
    name: 'OVERCLOCK FRENZY',
    hazardText: 'Enemies +25% ATK',
    boonText: 'Player +1 Max AP every combat',
    icon: 'modifiers/law-enemy-atk-frenzy.webp',
    enemyAtkPct: 25,
    playerBonusAp: 1,
  },
  {
    id: 'thorns-protocol',
    name: 'BRAMBLE MATRIX',
    hazardText: 'Enemies start with +4 Counter Thorns',
    boonText: 'Player +20% All Stats',
    icon: 'modifiers/law-thorns-protocol.webp',
    enemyStartCounter: 4,
    playerAllStatsPct: 20,
  },
  {
    id: 'iron-citadel',
    name: 'AEGIS CITADEL',
    hazardText: 'Enemies start with +30% Max HP Guard',
    boonText: 'Player +20% Pierce Bonus vs Guard',
    icon: 'modifiers/law-iron-citadel.webp',
    enemyStartGuardPct: 30,
    playerPiercePct: 20,
  },
  {
    id: 'chrono-overdrive',
    name: 'CHRONO OVERDRIVE',
    hazardText: 'Enemies +20% HP & +15% ATK',
    boonText: 'Player -1 Skill CD every turn start',
    icon: 'modifiers/law-chrono-overdrive.webp',
    enemyHpPct: 20,
    enemyAtkPct: 15,
    playerTurnStartHaste: 1,
  },
  {
    id: 'void-singularity',
    name: 'VOID SINGULARITY',
    hazardText: 'Enemies +45% HP & +20% ATK',
    boonText: '+75% Gold/Gems & +1 Boss Shard',
    icon: 'modifiers/law-void-singularity.webp',
    enemyHpPct: 45,
    enemyAtkPct: 20,
    rewardBonusPct: 75,
    bossShardBonus: 1,
  },
];

const ASCENSION_MOD_MAP = new Map<AscensionModifierId, AscensionModifierDef>(
  ASCENSION_MODIFIER_CATALOG.map((m) => [m.id, m]),
);

export function getAscensionModifierById(id: AscensionModifierId): AscensionModifierDef {
  return ASCENSION_MOD_MAP.get(id) ?? ASCENSION_MODIFIER_CATALOG[0];
}

function pickAscensionChoices(
  existing: readonly AscensionModifierId[],
  rng: () => number,
): AscensionModifierId[] {
  const unseen = ASCENSION_MODIFIER_CATALOG.map((m) => m.id).filter((id) => !existing.includes(id));
  const pool = unseen.length >= 3 ? [...unseen] : ASCENSION_MODIFIER_CATALOG.map((m) => m.id);
  const picked: AscensionModifierId[] = [];
  while (picked.length < 3 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

export const RUN_SAVE_VERSION = 2;
export const RUN_STORAGE_KEY = 'chibi_tower_rush_run_v1';
export const RUN_BACKUP_STORAGE_KEY = 'chibi_tower_rush_run_v1_bak';

/**
 * Deterministic Mulberry32 PRNG + per-floor/per-purpose sub-seed derivation (roguelike skill).
 * Ensures the same runSeed produces identical floor layouts regardless of combat RNG consumption.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deriveSubSeed(runSeed: number, floor: number, purposeSalt: number): number {
  let h = (runSeed >>> 0) ^ Math.imul(floor >>> 0, 0x9e3779b1) ^ Math.imul(purposeSalt >>> 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * Deterministic Daily Run seed derived from UTC calendar date (YYYY-MM-DD) via FNV-1a.
 */
export function getDailyRunSeed(date: Date = new Date()): { seed: number; dateKey: string } {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const dateKey = `${yyyy}-${mm}-${dd}`;
  const input = `chibi-tower-rush:daily:${dateKey}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return { seed: h >>> 0, dateKey };
}

export function formatRunSeed(seed?: number): string {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) return 'RANDOM';
  return (seed >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

function getFloorRng(run: Pick<TowerRunState, 'runSeed' | 'floor'>, purposeSalt: number, overrideRng?: () => number): () => number {
  if (overrideRng) return overrideRng;
  if (typeof run.runSeed === 'number' && Number.isFinite(run.runSeed)) {
    return createSeededRng(deriveSubSeed(run.runSeed, run.floor, purposeSalt));
  }
  return Math.random;
}

export const WORLD_BACKDROPS = [
  'ruins',
  'underground',
  'magma',
  'crystal',
  'abyssal',
  'chrono',
  'solaris',
  'nightmare',
  'astral',
  'elysium',
  'starwell',
  'singularity',
] as const;

export interface ChapterModifier {
  id: (typeof WORLD_BACKDROPS)[number];
  name: string;
  summary: string;
  startAp?: number;
  startGuard?: number;
  strPct?: number;
  agiPct?: number;
  intPct?: number;
  mhpPct?: number;
  turnHaste?: number;
  bleedBonus?: number;
  curseBonus?: number;
  turnRegen?: number;
  enemyAtkPct?: number;
}

export const CHAPTER_MODIFIERS: Record<(typeof WORLD_BACKDROPS)[number], ChapterModifier> = {
  ruins: { id: 'ruins', name: 'Ancient Echoes', summary: 'Balanced Climb' },
  underground: { id: 'underground', name: 'Subterranean Guard', summary: 'Start +12 Guard', startGuard: 12 },
  magma: { id: 'magma', name: 'Molten Fury', summary: '+12% STR · Bleed +2', strPct: 12, bleedBonus: 2 },
  crystal: { id: 'crystal', name: 'Prismatic Focus', summary: '+12% INT · +8 Guard', intPct: 12, startGuard: 8 },
  abyssal: { id: 'abyssal', name: 'Abyssal Resonance', summary: '+8% INT · Curse +3', intPct: 8, curseBonus: 3 },
  chrono: { id: 'chrono', name: 'Time Dilation', summary: '+12% AGI · +1 Haste', agiPct: 12, turnHaste: 1 },
  solaris: { id: 'solaris', name: 'Solar Radiance', summary: '+6 HP Regen / Turn', turnRegen: 6 },
  nightmare: { id: 'nightmare', name: 'Nightmare Pressure', summary: '+15% Stats · Foes +10% ATK', strPct: 15, agiPct: 15, intPct: 15, enemyAtkPct: 10 },
  astral: { id: 'astral', name: 'Astral Surge', summary: 'Start +1 Max AP', startAp: 1 },
  elysium: { id: 'elysium', name: 'Elysian Aegis', summary: '+15% HP · +15 Guard', mhpPct: 15, startGuard: 15 },
  starwell: { id: 'starwell', name: 'Starwell Flux', summary: '+15% INT/AGI · +1 Haste', agiPct: 15, intPct: 15, turnHaste: 1 },
  singularity: { id: 'singularity', name: 'Event Horizon', summary: '+1 AP · +20% Stats · Foes +15%', startAp: 1, strPct: 20, agiPct: 20, intPct: 20, enemyAtkPct: 15 },
};

export function getChapterModifier(backdropId: string): ChapterModifier {
  return CHAPTER_MODIFIERS[backdropId as (typeof WORLD_BACKDROPS)[number]] ?? CHAPTER_MODIFIERS.ruins;
}

export interface ChapterEnemyPool {
  bossId: string;
  enemyIds: readonly string[];
}

/**
 * Disjoint 12-Chapter Enemy & Boss Roster covering all 92 Chibis (80 chapter combatants + 12 chapter bosses).
 * Floors 1-120 progress through Chapters 1-12 with zero overlap; Floors 121+ loop back to Chapter 1
 * while floor numbers and enemy scaling continue climbing endlessly.
 */
export const CHAPTER_ENEMY_POOLS: Record<(typeof WORLD_BACKDROPS)[number], ChapterEnemyPool> = {
  ruins: {
    bossId: 'ashen-titan',
    enemyIds: ['bramble-cat', 'thorn-maiden', 'verdant-runeborn', 'kasa-watcher', 'scroll-wraith', 'cleaver-bunny', 'mantis-monarch'],
  },
  underground: {
    bossId: 'obsidian-sovereign',
    enemyIds: ['chain-arbiter', 'gilded-chain-noble', 'gilded-chainking', 'trench-oracle', 'titan-dread', 'vesper-ward', 'aegis-wyrm'],
  },
  magma: {
    bossId: 'crimson-king',
    enemyIds: ['crimson-ronin', 'crimson-esper', 'crimson-gaze-maiden', 'crimson-inkweaver', 'crimson-tarot-witch', 'draconic-blademaster', 'crimson-adjudicator'],
  },
  crystal: {
    bossId: 'rime-duchess',
    enemyIds: ['frost-vanguard', 'frostblood', 'glacier-tide', 'lotus-frost', 'aqua-blitz', 'tidebound-corsair', 'yukikage-twins'],
  },
  abyssal: {
    bossId: 'abyssal-leviathan',
    enemyIds: ['abyssal-fiend', 'abyssal-gaze', 'abyss-watcher', 'maw-devourer', 'ocular-maw', 'pale-spiritcaller', 'vortex-mimic'],
  },
  chrono: {
    bossId: 'chrono-sovereign',
    enemyIds: ['chrono-maiden', 'chrono-crystallis', 'clockwork-twins', 'paradox-twins', 'crimson-clock-marshal', 'chrono-seraph', 'volt-kensei'],
  },
  solaris: {
    bossId: 'solaris-queen',
    enemyIds: ['solar-striker', 'pyre-kitsune', 'tropic-blaze', 'scarlet-dealer', 'cyber-ki-brawler', 'fate-duelist'],
  },
  nightmare: {
    bossId: 'crimson-eye-sovereign',
    enemyIds: ['spiral-nightmare', 'spiral-ringmaster', 'nocturne-twins', 'vesper-reaver', 'eclipse-warlord', 'eclipse-seraph', 'eclipse-monarch'],
  },
  astral: {
    bossId: 'cosmic-monarch',
    enemyIds: ['astral-recruit', 'azure-esper', 'nebula-hex', 'nebula-archon', 'stormwraith', 'tempest-drake', 'zephyr-esper'],
  },
  elysium: {
    bossId: 'elysian-seraph',
    enemyIds: ['seraph-paladin', 'halcyon-twins', 'lullaby-twins', 'monochrome-saint', 'ink-seraph', 'zephyr-raven'],
  },
  starwell: {
    bossId: 'aether-monarch',
    enemyIds: ['prism-seraph', 'prism-fracture-eye', 'amethyst-dracomech', 'chroma-quill', 'mirror-phantasm', 'horizon-walker'],
  },
  singularity: {
    bossId: 'singularity',
    enemyIds: ['null-singularity', 'null-prism', 'void-asura', 'glitch-cheshire', 'glitch-warden', 'glitch-monarch'],
  },
};

export function getChapterEnemyPool(backdropId: string): ChapterEnemyPool {
  return CHAPTER_ENEMY_POOLS[backdropId as (typeof WORLD_BACKDROPS)[number]] ?? CHAPTER_ENEMY_POOLS.ruins;
}

export function getChapterBackdropId(floor: number): string {
  const chapterIdx = Math.floor(Math.max(1, floor - 1) / 10);
  return WORLD_BACKDROPS[chapterIdx % WORLD_BACKDROPS.length];
}

function pickEnemyId(
  floor: number,
  isBoss: boolean,
  rng: () => number,
  excludeId?: string,
  backdropOverride?: string,
): string {
  const pool = getChapterEnemyPool(backdropOverride ?? getChapterBackdropId(floor));
  if (isBoss) {
    return pool.bossId;
  }
  const candidates = excludeId
    ? pool.enemyIds.filter((id) => id !== excludeId)
    : pool.enemyIds;
  const list = candidates.length > 0 ? candidates : pool.enemyIds;
  return list[Math.floor(rng() * list.length)];
}

function hasRunPact(run: Pick<TowerRunState, 'activePacts'>, id: TowerPactId): boolean {
  return Boolean(run.activePacts?.includes(id));
}

function hasRunAnomaly(run: Pick<TowerRunState, 'activeAnomalies'>, id: TowerAnomalyId): boolean {
  return Boolean(run.activeAnomalies?.includes(id));
}

function hasRunCurse(run: Pick<TowerRunState, 'curses'>, id: RunCurseId): boolean {
  return Boolean(run.curses?.includes(id));
}

function hasRunBlessing(run: Pick<TowerRunState, 'blessings'>, id: RunBlessingId): boolean {
  return Boolean(run.blessings?.some((b) => b.id === id && b.remainingCombats > 0));
}

function grantRunBlessing(
  existing: readonly ActiveRunBlessing[] | undefined,
  blessingId: RunBlessingId,
): ActiveRunBlessing[] {
  const def = getRunBlessingById(blessingId);
  const list = [...(existing ?? [])];
  const idx = list.findIndex((b) => b.id === blessingId);
  if (idx >= 0) {
    list[idx] = { id: blessingId, remainingCombats: Math.min(8, list[idx].remainingCombats + def.defaultCharges) };
  } else {
    list.push({ id: blessingId, remainingCombats: def.defaultCharges });
  }
  return list;
}

function addRunCurse(existing: readonly RunCurseId[] | undefined, curseId: RunCurseId): RunCurseId[] {
  const list = [...(existing ?? [])];
  if (!list.includes(curseId)) list.push(curseId);
  return list;
}

function removeOneRunCurse(existing: readonly RunCurseId[] | undefined): { next: RunCurseId[]; removed: RunCurseId | null } {
  const list = [...(existing ?? [])];
  if (list.length === 0) return { next: list, removed: null };
  const removed = list.shift() ?? null;
  return { next: list, removed };
}

function queueRelicOffer(
  existingOffers: readonly string[] | undefined,
  relicId: string | null | undefined,
): string[] {
  const list = [...(existingOffers ?? [])];
  if (relicId && !list.includes(relicId)) list.push(relicId);
  return list;
}

function getExcludedRelicIds(run: Pick<TowerRunState, 'relicIds' | 'pendingRelicOffers'>): string[] {
  return [...run.relicIds, ...(run.pendingRelicOffers ?? [])];
}

export type RelicOfferAction =
  | { kind: 'equip' }
  | { kind: 'swap'; replaceIndex: number }
  | { kind: 'trash' };

/**
 * Converts inflated in-run Tower Coins into stable Lobby Meta Gold on extraction:
 * prevents deep-floor Shop coin inflation from flooding Lobby Gacha (Dungeon Coin vs Meta Gold split).
 */
export function toMetaGoldReward(runGold: number, difficulty: TowerDifficulty = 'normal'): number {
  if (runGold <= 0) return 0;
  const base = Math.max(1, Math.round(runGold * 0.3));
  return difficulty === 'nightmare' ? base * 2 : base;
}

/**
 * Resolves the head of `run.pendingRelicOffers` from the Mini Relic Loot Popup:
 * - `equip`: equips into an open Active Relic Slot (max MAX_ACTIVE_RELICS = 5)
 * - `swap`: replaces an active slot and salvages the replaced Relic for Run Gold
 * - `trash`: salvages the offered Relic immediately for Run Gold
 */
export function resolvePendingRelicOffer(
  run: TowerRunState,
  action: RelicOfferAction,
): TowerRunState {
  const offers = run.pendingRelicOffers ?? [];
  if (offers.length === 0) return run;
  const [offerId, ...restOffers] = offers;
  const offerDef = getRelicById(offerId);

  let nextRelics = [...run.relicIds];
  let nextGold = run.gold;
  let nextEarnedGold = run.earnedGold;
  let msg = '';

  if (action.kind === 'equip') {
    if (nextRelics.length >= MAX_ACTIVE_RELICS || nextRelics.includes(offerId)) {
      return run;
    }
    nextRelics.push(offerId);
    msg = `Equipped Relic: ${offerDef.name} (${nextRelics.length}/${MAX_ACTIVE_RELICS})!`;
  } else if (action.kind === 'swap') {
    const idx = Math.floor(action.replaceIndex);
    if (idx < 0 || idx >= nextRelics.length) return run;
    const oldId = nextRelics[idx];
    const oldDef = getRelicById(oldId);
    const salvage = getRelicSalvageGold(oldId, run.floor);
    nextRelics[idx] = offerId;
    nextGold += salvage;
    nextEarnedGold += toMetaGoldReward(salvage, run.difficulty ?? 'normal');
    msg = `Swapped ${oldDef.name} (+${salvage}G) → ${offerDef.name}!`;
  } else {
    const salvage = getRelicSalvageGold(offerId, run.floor);
    nextGold += salvage;
    nextEarnedGold += toMetaGoldReward(salvage, run.difficulty ?? 'normal');
    msg = `Salvaged ${offerDef.name} for +${salvage} Gold!`;
  }

  const nextMaxHp = computeRunMaxHp(
    run.slots,
    run.runLevel,
    nextRelics,
    run.equippedGear,
    run.runStatBonusPct,
    run.runBonusMaxHp ?? 0,
    run.backdropId,
    run.floor,
    run.difficulty ?? 'normal',
  );
  const nextHp = Math.max(1, Math.min(nextMaxHp, run.hp + Math.max(0, nextMaxHp - run.maxHp)));

  return {
    ...run,
    relicIds: nextRelics,
    pendingRelicOffers: restOffers,
    gold: nextGold,
    earnedGold: nextEarnedGold,
    maxHp: nextMaxHp,
    hp: nextHp,
    lastEventMessage: msg,
  };
}

function applyPriceModifier(
  run: Pick<TowerRunState, 'floor' | 'curses' | 'activeAnomalies' | 'activePacts'>,
  baseCost: number,
): number {
  let mult = getSectorPriceScale(run.floor);
  if (hasRunCurse(run, 'market-tax')) mult *= 1.3;
  if (hasRunPact(run, 'black-market')) mult *= 1.25;
  if (hasRunAnomaly(run, 'black-market-flux')) {
    mult *= (run.curses?.length ?? 0) > 0 ? 0.9 : 1.2;
  }
  return Math.max(15, Math.round(baseCost * mult));
}

function pickPortalColorForFloor(
  floor: number,
  rng: () => number,
  loopPortalUsedChapter?: number,
): PortalColor {
  const chapter = Math.floor((floor - 1) / 10) + 1;
  const chapterStart = (chapter - 1) * 10 + 1;
  const canLoop = floor > chapterStart + 1 && loopPortalUsedChapter !== chapter;
  const roll = rng();
  if (canLoop && roll < 0.28) return 'emerald';
  if (roll < 0.58) return 'gold';
  if (floor % 10 <= 7 && roll < 0.82) return 'amber';
  return 'violet';
}

export interface SectorPacingBeat {
  pos: number;
  tag: string;
  anchor: 'opener' | 'shop' | 'elite' | 'rest' | 'boss' | 'flex';
  shortLabel: string;
}

/**
 * Structured 10-Floor Sector Pacing Blueprint (single source of truth for generator + Mini Pacing Strip UI).
 */
export const SECTOR_PACING_BEATS: readonly SectorPacingBeat[] = [
  { pos: 1, tag: 'OPEN', anchor: 'opener', shortLabel: 'Loot' },
  { pos: 2, tag: 'BUILD', anchor: 'flex', shortLabel: 'Flex' },
  { pos: 3, tag: 'SHOP', anchor: 'shop', shortLabel: 'Shop' },
  { pos: 4, tag: 'PREP', anchor: 'flex', shortLabel: 'Prep' },
  { pos: 5, tag: 'ELITE', anchor: 'elite', shortLabel: 'Elite' },
  { pos: 6, tag: 'RECV', anchor: 'flex', shortLabel: 'Recv' },
  { pos: 7, tag: 'SHOP', anchor: 'shop', shortLabel: 'Shop' },
  { pos: 8, tag: 'GAUNT', anchor: 'flex', shortLabel: 'Risk' },
  { pos: 9, tag: 'CAMP', anchor: 'rest', shortLabel: 'Rest' },
  { pos: 10, tag: 'BOSS', anchor: 'boss', shortLabel: 'Boss' },
];

export interface FloorGenOptions {
  backdropId?: string;
  activePacts?: readonly TowerPactId[];
  activeAnomalies?: readonly TowerAnomalyId[];
  curses?: readonly RunCurseId[];
  loopPortalUsedChapter?: number;
  prevFloorKinds?: readonly FloorNodeKind[];
}

function pickWeightedKind(
  entries: ReadonlyArray<{ kind: FloorNodeKind; weight: number }>,
  rng: () => number,
  exclude: readonly FloorNodeKind[],
  recent: readonly FloorNodeKind[],
): FloorNodeKind {
  const filtered = entries.filter((e) => !exclude.includes(e.kind) && e.weight > 0);
  const pool = filtered.length > 0 ? filtered : entries;
  // Anti-streak guardrail: dampens recently seen non-anchor rooms to 20% weight on consecutive floors
  const weighted = pool.map((e) => ({
    kind: e.kind,
    weight: recent.includes(e.kind) ? Math.max(1, e.weight * 0.2) : e.weight,
  }));
  const total = weighted.reduce((acc, e) => acc + e.weight, 0);
  let r = rng() * total;
  for (const e of weighted) {
    r -= e.weight;
    if (r <= 0) return e.kind;
  }
  return weighted[weighted.length - 1].kind;
}

function pickSignalTierForFloor(floor: number, rng: () => number): SignalTier {
  const r = rng();
  if (floor <= 2) {
    if (r < 0.55) return 'green';
    if (r < 0.9) return 'violet';
    return 'crimson';
  }
  if (r < 0.34) return 'green';
  if (r < 0.72) return 'violet';
  return 'crimson';
}

function buildNodeChoice(
  kind: FloorNodeKind,
  safeFloor: number,
  slotIdx: 1 | 2,
  rng: () => number,
  backdropId: string,
  combatEnemyId: string,
  options?: FloorGenOptions,
): RoomChoice {
  if (kind === 'elite') {
    const eliteId = pickEnemyId(safeFloor, false, rng, combatEnemyId, backdropId);
    const hasEarlyTrait = safeFloor >= 11 || Boolean(options?.activePacts?.includes('early-elites'));
    return {
      id: `f${safeFloor}-elite-${slotIdx}`,
      kind: 'elite',
      title: `Elite ${getChibiById(eliteId).name}`,
      subtitle: hasEarlyTrait ? 'Trait Elite · Relic & Essence' : 'High Risk · Relic & Essence',
      enemyId: eliteId,
    };
  }
  if (kind === 'portal') {
    const pColor = pickPortalColorForFloor(safeFloor, rng, options?.loopPortalUsedChapter);
    const portal = getPortalByColor(pColor);
    return {
      id: `f${safeFloor}-portal-${slotIdx}`,
      kind: 'portal',
      title: portal.name,
      subtitle: portal.subtitle,
      portalColor: pColor,
    };
  }
  if (kind === 'event') {
    const signalTier = pickSignalTierForFloor(safeFloor, rng);
    const signalMeta: Record<SignalTier, { title: string; subtitle: string }> = {
      green: { title: 'Green Signal', subtitle: 'Safe Boon · Purify · Evac Beacon' },
      violet: { title: 'Violet Signal', subtitle: 'Mysterious Pact · Shrine · Rift' },
      crimson: { title: 'Crimson Signal', subtitle: 'High-Stakes Gamble · Ambush · Jackpot' },
    };
    return {
      id: `f${safeFloor}-event-${slotIdx}`,
      kind: 'event',
      title: signalMeta[signalTier].title,
      subtitle: signalMeta[signalTier].subtitle,
      signalTier,
    };
  }
  const meta: Record<string, { title: string; subtitle: string }> = {
    shop: { title: 'Tower Shop', subtitle: 'Relics, Talismans, Purge & Reroll' },
    rest: { title: 'Safehouse Rest', subtitle: 'Heal, Deep Rest, Temper or Safe Extract' },
    treasure: { title: 'Overclock Vault', subtitle: 'Safe Open or High-Risk Power Pry' },
    shrine: { title: 'Tech Shrine', subtitle: 'Neural Train · CD Forge · Transmute' },
  };
  const info = meta[kind] ?? { title: 'Strange Signal', subtitle: 'Unknown Fate Awaits' };
  return {
    id: `f${safeFloor}-${kind}-${slotIdx}`,
    kind,
    title: info.title,
    subtitle: info.subtitle,
  };
}

export function generateFloorChoices(
  floor: number,
  rng: () => number = Math.random,
  options?: FloorGenOptions,
): RoomChoice[] {
  const safeFloor = Math.max(1, Math.floor(floor));
  const backdropId = options?.backdropId ?? getChapterBackdropId(safeFloor);

  if (safeFloor % 10 === 0) {
    const bossId = pickEnemyId(safeFloor, true, rng, undefined, backdropId);
    const boss = getChibiById(bossId);
    const passive = getBossPassiveForChibi(bossId);
    return [
      {
        id: `f${safeFloor}-boss`,
        kind: 'boss',
        title: `BOSS: ${boss.name}`,
        subtitle: passive
          ? `${passive.name} (${passive.counterTag})`
          : `Floor ${safeFloor} Guardian · Gems & Boss Relic`,
        enemyId: bossId,
      },
    ];
  }

  const pacts = options?.activePacts ?? [];
  const anomalies = options?.activeAnomalies ?? [];
  const curses = options?.curses ?? [];
  const recent = options?.prevFloorKinds ?? [];
  const mimicBonus = anomalies.includes('mimic-protocol') ? 35 : 0;
  const pos = ((safeFloor - 1) % 10) + 1;
  const isChapter1 = safeFloor <= 10;

  const choices: RoomChoice[] = [];
  const combatEnemyId = pickEnemyId(safeFloor, false, rng, undefined, backdropId);
  choices.push({
    id: `f${safeFloor}-combat-0`,
    kind: 'combat',
    title: getChibiById(combatEnemyId).name,
    subtitle: 'Battle · EXP, Gold & Boon',
    enemyId: combatEnemyId,
  });

  // Structured 10-Floor Sector Pacing:
  // Slot 2 = Risk / Twist · Slot 3 = Economy / Sustain · Zero duplicate kinds on the same floor!
  let kind2: FloorNodeKind = 'event';
  let kind3: FloorNodeKind = 'treasure';

  if (pos === 1) {
    // x1F Opener: never waste B1F on 0-Gold Shop or 100%-HP Rest; Ch2+ allows Rest after previous Boss
    kind2 = isChapter1
      ? 'event'
      : pickWeightedKind(
          [
            { kind: 'event', weight: 70 },
            { kind: 'portal', weight: 30 },
          ],
          rng,
          [],
          recent,
        );
    kind3 = isChapter1
      ? 'treasure'
      : pickWeightedKind(
          [
            { kind: 'treasure', weight: 65 + mimicBonus },
            { kind: 'rest', weight: 35 },
          ],
          rng,
          [kind2],
          recent,
        );
  } else if (pos === 2) {
    // x2F Momentum
    kind2 = pickWeightedKind(
      [
        { kind: 'event', weight: 55 },
        { kind: 'shrine', weight: 45 },
      ],
      rng,
      [],
      recent,
    );
    kind3 = pickWeightedKind(
      [
        { kind: 'treasure', weight: 55 + mimicBonus },
        { kind: 'shrine', weight: 25 },
        { kind: 'portal', weight: 20 },
      ],
      rng,
      [kind2],
      recent,
    );
  } else if (pos === 3) {
    // x3F Early Shop Checkpoint (Guaranteed Shop right after x1-x2 Gold buildup!)
    kind3 = 'shop';
    kind2 = pickWeightedKind(
      [
        { kind: 'elite', weight: 55 },
        { kind: 'event', weight: 45 },
      ],
      rng,
      [kind3],
      recent,
    );
  } else if (pos === 4) {
    // x4F Pre-Midboss Prep
    kind2 = pickWeightedKind(
      [
        { kind: 'shrine', weight: 45 },
        { kind: 'event', weight: 35 },
        { kind: 'portal', weight: 20 },
      ],
      rng,
      [],
      recent,
    );
    kind3 = pickWeightedKind(
      [
        { kind: 'rest', weight: 55 },
        { kind: 'treasure', weight: 45 + mimicBonus },
      ],
      rng,
      [kind2],
      recent,
    );
  } else if (pos === 5) {
    // x5F Mid-Sector Mini-Boss (Guaranteed Elite + Loot Vault / Shrine)
    kind2 = 'elite';
    kind3 = pickWeightedKind(
      [
        { kind: 'treasure', weight: 75 + mimicBonus },
        { kind: 'shrine', weight: 25 },
      ],
      rng,
      [kind2],
      recent,
    );
  } else if (pos === 6) {
    // x6F Post-Midboss Recovery / Utility
    kind2 = pickWeightedKind(
      [
        { kind: 'portal', weight: 40 },
        { kind: 'event', weight: 35 },
        { kind: 'shrine', weight: 25 },
      ],
      rng,
      [],
      recent,
    );
    kind3 = pickWeightedKind(
      [
        { kind: 'rest', weight: 60 },
        { kind: 'shrine', weight: 40 },
      ],
      rng,
      [kind2],
      recent,
    );
  } else if (pos === 7) {
    // x7F Late Shop Checkpoint (Guaranteed Shop to spend mid-sector Gold before final stretch!)
    kind3 = 'shop';
    kind2 = pickWeightedKind(
      [
        { kind: 'elite', weight: 50 },
        { kind: 'portal', weight: 30 },
        { kind: 'event', weight: 20 },
      ],
      rng,
      [kind3],
      recent,
    );
  } else if (pos === 8) {
    // x8F High-Stakes Gauntlet
    kind2 = pickWeightedKind(
      [
        { kind: 'elite', weight: 55 },
        { kind: 'portal', weight: 45 },
      ],
      rng,
      [],
      recent,
    );
    kind3 = pickWeightedKind(
      [
        { kind: 'shrine', weight: 45 },
        { kind: 'treasure', weight: 35 + mimicBonus },
        { kind: 'event', weight: 20 },
      ],
      rng,
      [kind2],
      recent,
    );
  } else {
    // x9F Pre-Boss Camp (Last-minute Shop/Shrine + Guaranteed Safehouse Rest / Safe Extract!)
    kind3 = 'rest';
    kind2 = pickWeightedKind(
      [
        { kind: 'shop', weight: 50 },
        { kind: 'shrine', weight: 50 },
      ],
      rng,
      [kind3],
      recent,
    );
  }

  choices.push(buildNodeChoice(kind2, safeFloor, 1, rng, backdropId, combatEnemyId, options));
  choices.push(buildNodeChoice(kind3, safeFloor, 2, rng, backdropId, combatEnemyId, options));

  // Signal Scramble anomaly, Signal Blindness curse, or Blackout Fog Pact masks 1 non-boss path choice (index 1 or 2)
  const fogActive =
    anomalies.includes('signal-scramble') || curses.includes('signal-fog') || pacts.includes('signal-fog');
  if (fogActive && safeFloor % 10 !== 9) {
    const maskIdx = rng() < 0.5 ? 1 : 2;
    choices[maskIdx] = { ...choices[maskIdx], masked: true };
  }

  return choices;
}

function computeRunMaxHp(
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot],
  runLevel: number,
  relicIds: readonly string[],
  equippedGear: readonly OwnedEquipmentItem[],
  runStatBonusPct: number,
  runBonusMaxHp = 0,
  chapterId = 'ruins',
  floor = 60,
  difficulty: TowerDifficulty = 'normal',
): number {
  const gearMods = buildAllEquipmentModifiers(equippedGear, { floor, difficulty });
  return computeTeamStats(slots, 0, runLevel, relicIds, chapterId, gearMods, runStatBonusPct, runBonusMaxHp).maxHp;
}

export function startTowerRun(
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot],
  startingGold: number,
  rng?: () => number,
  startingRelicIds: readonly string[] = [],
  equippedGear: readonly OwnedEquipmentItem[] = [],
  equippedSkills?: readonly CombatSkillSlot[],
  runSeed?: number,
  dailyDateKey?: string,
  difficulty: TowerDifficulty = 'normal',
  startingFloor = 1,
  activePacts: readonly TowerPactId[] = [],
): TowerRunState {
  const resolvedSeed =
    typeof runSeed === 'number' && Number.isFinite(runSeed)
      ? runSeed >>> 0
      : Math.floor((rng ? rng() : Math.random()) * 0xffffffff) >>> 0;
  const resolvedFloor =
    !dailyDateKey && (startingFloor === 10 || startingFloor === 50 || startingFloor === 100)
      ? startingFloor
      : 1;
  const floor1Rng = rng ?? createSeededRng(deriveSubSeed(resolvedSeed, resolvedFloor, 101));
  const validRelicIds: string[] = [];
  for (const rid of startingRelicIds) {
    if (!validRelicIds.includes(rid) && validRelicIds.length < MAX_ACTIVE_RELICS) {
      getRelicById(rid);
      validRelicIds.push(rid);
    }
  }

  const cpScaling = getCheckpointScaling(resolvedFloor);
  const skills: CombatSkillSlot[] =
    equippedSkills && equippedSkills.length > 0
      ? equippedSkills.map((sk) => ({
          ...sk,
          currentCooldown: 0,
          runBonusPct: (sk.runBonusPct ?? 0) + cpScaling.skillBonusPct,
        }))
      : STARTER_SKILL_IDS.map((skillId) => ({
          skillId,
          level: 1,
          currentCooldown: 0,
          runBonusPct: cpScaling.skillBonusPct,
        }));

  const maxLevelCap = Math.max(...slots.map((s) => getMaxLevelCapForStars(s.stars)));
  const initialRunLevel = Math.min(maxLevelCap, cpScaling.runLevel);
  const initialBackdropId = getChapterBackdropId(resolvedFloor);
  const maxHp = computeRunMaxHp(
    slots,
    initialRunLevel,
    validRelicIds,
    equippedGear,
    cpScaling.runStatBonusPct,
    cpScaling.runBonusMaxHp,
    initialBackdropId,
    resolvedFloor,
    difficulty,
  );

  const uniquePacts = Array.from(new Set(activePacts));
  const initialChoices = generateFloorChoices(resolvedFloor, floor1Rng, {
    backdropId: initialBackdropId,
    activePacts: uniquePacts,
  });

  return {
    runSeed: resolvedSeed,
    ...(dailyDateKey ? { dailyDateKey } : {}),
    difficulty,
    floor: resolvedFloor,
    chapter: Math.floor((resolvedFloor - 1) / 10) + 1,
    backdropId: initialBackdropId,
    phase: 'picker',
    activePacts: uniquePacts,
    prevFloorKinds: initialChoices.slice(1).map((c) => c.kind),
    curses: [],
    blessings: [],
    activeAnomalies: [],
    visitedBackdrops: [initialBackdropId],
    pendingRouteChoices: [],
    pendingVault: null,
    pendingCombatMeta: null,
    shopRerollCost: 35,
    shrineUsedServices: [],
    sectorRewardBonusPct: 0,
    startingFloor: resolvedFloor,
    floorsCleared: 0,
    combatWins: 0,
    slots,
    equippedGear: [...equippedGear],
    equippedSkills: skills,
    runStatBonusPct: cpScaling.runStatBonusPct,
    runBonusMaxHp: cpScaling.runBonusMaxHp,
    runLevel: initialRunLevel,
    maxLevelCap,
    exp: 0,
    expToNext: getExpToNextLevel(initialRunLevel),
    hp: maxHp,
    maxHp,
    gold: Math.max(0, Math.floor(startingGold)),
    earnedGold: 0,
    earnedGems: 0,
    earnedEssence: 0,
    earnedArtifactShards: 0,
    lastBossArtifactShards: 0,
    earnedMaterials: {},
    lastCombatMaterials: {},
    defeatedBosses: 0,
    relicIds: validRelicIds,
    pendingRelicOffers: [],
    encounteredEnemyIds: [],
    roomChoices: initialChoices,
    combat: null,
    rewardBoons: [],
    rewardRelicId: null,
    shopItems: [],
    activeEventId: null,
    lastEventMessage:
      resolvedFloor > 1
        ? `${difficulty === 'nightmare' ? 'NM ' : ''}CHECKPOINT B${resolvedFloor}F · LV.${initialRunLevel} · +${cpScaling.runStatBonusPct}% STATS · +${cpScaling.skillBonusPct}% SKILL`
        : null,
    summary: null,
  };
}

/**
 * Picks a Skill Draft candidate weighted toward squad archetypes + SKILL cards
 * and rarity >= 2, allowing duplicates to drop for in-run Mastery upgrades.
 */
function pickDraftSkillId(
  run: Pick<TowerRunState, 'slots' | 'equippedSkills'>,
  isBoss: boolean,
  rng: () => number,
): string {
  const squadArchs = new Set<string>(
    run.slots.map((s) => getChibiById(s.chibiId).archetype),
  );
  squadArchs.add('SKILL');
  const pool = SKILL_CATALOG.filter((sk) =>
    isBoss ? sk.rarity >= 2 && squadArchs.has(sk.archetype) : squadArchs.has(sk.archetype),
  );
  const candidates = pool.length > 0 ? pool : SKILL_CATALOG;
  return candidates[Math.floor(rng() * candidates.length)].id;
}

/**
 * Applies a drafted Skill ID: if already equipped, merges as a Duplicate Mastery upgrade
 * (+3 LV / +15% power, plus -1T CD or +15% run bonus); otherwise swaps into `targetSlotIndex`
 * while preserving existing Slot Mod & 50% of runBonusPct.
 */
export function applySkillDraftOrUpgrade(
  equippedSkills: readonly CombatSkillSlot[],
  skillId: string,
  targetSlotIndex = 0,
): { nextSkills: CombatSkillSlot[]; upgraded: boolean; skillName: string } {
  const def = getSkillById(skillId);
  const dupIdx = equippedSkills.findIndex((s) => s.skillId === skillId);
  if (dupIdx !== -1) {
    const nextSkills = equippedSkills.map((sk, idx) => {
      if (idx !== dupIdx) return sk;
      const canDropCd = getEffectiveSkillCooldown(def.cooldown, sk) > 1;
      return {
        ...sk,
        level: sk.level + 3,
        cooldownReduction: canDropCd ? (sk.cooldownReduction ?? 0) + 1 : sk.cooldownReduction,
        runBonusPct: canDropCd ? sk.runBonusPct : sk.runBonusPct + 15,
      };
    });
    return { nextSkills, upgraded: true, skillName: def.name };
  }
  const safeIdx = Math.max(0, Math.min(equippedSkills.length - 1, targetSlotIndex));
  const nextSkills = equippedSkills.map((sk, idx) =>
    idx === safeIdx
      ? {
          skillId,
          level: 2,
          currentCooldown: 0,
          runBonusPct: Math.round((sk.runBonusPct ?? 0) * 0.5),
          mod: sk.mod,
        }
      : sk,
  );
  return { nextSkills, upgraded: false, skillName: def.name };
}

export function getShrineTransmutedSkillId(
  run: Pick<TowerRunState, 'floor' | 'runSeed' | 'slots' | 'equippedSkills'>,
  skillIndex: number,
): string {
  const equippedIds = new Set(run.equippedSkills.map((s) => s.skillId));
  const squadArchs = new Set<string>(
    run.slots.map((s) => getChibiById(s.chibiId).archetype),
  );
  squadArchs.add('SKILL');
  const preferred = SKILL_CATALOG.filter(
    (sk) => !equippedIds.has(sk.id) && sk.rarity >= 2 && squadArchs.has(sk.archetype),
  );
  const unowned = SKILL_CATALOG.filter((sk) => !equippedIds.has(sk.id) && sk.rarity >= 2);
  const pool = preferred.length > 0 ? preferred : unowned.length > 0 ? unowned : SKILL_CATALOG;
  const seed = ((run.runSeed ?? 1) + run.floor * 29 + skillIndex * 13) >>> 0;
  return pool[seed % pool.length].id;
}

/**
 * Dynamic 10-type Victory Boon Pool — always drafts 3 distinct, build-defining options!
 */
function buildRewardBoons(run: TowerRunState, isBoss: boolean, rng: () => number): RewardBoon[] {
  const skillIdx = Math.floor(rng() * Math.max(1, run.equippedSkills.length));
  const targetSkill = run.equippedSkills[skillIdx];
  const skillDef = targetSkill ? getSkillById(targetSkill.skillId) : null;
  const skillBonus = isBoss ? 35 : 22;
  const statBonus = isBoss ? 16 : 9;
  const goldAmt = isBoss ? 125 : 55 + run.floor * 5;
  const maxHpPct = isBoss ? 18 : 10;
  const cursesCount = run.curses?.length ?? 0;

  // Slot 1: Skill / Tempo / Blessing boon
  const cdEligibleIndices = run.equippedSkills
    .map((sk, idx) => ({ idx, effCd: getEffectiveSkillCooldown(getSkillById(sk.skillId).cooldown, sk) }))
    .filter((entry) => entry.effCd > 1);
  const slot1Pool: RewardBoon[] = [
    {
      id: 'boon-empower-skill',
      kind: 'empowerSkill',
      name: skillDef ? `Overclock: ${skillDef.name}` : 'Overclock Skill',
      description: `Permanently boost ${skillDef?.name ?? 'Skill'} by +${skillBonus}% power for this run.`,
      value: skillBonus,
      skillIndex: skillIdx,
    },
  ];
  if (cdEligibleIndices.length > 0 && (isBoss || rng() < 0.35)) {
    const pick = cdEligibleIndices[Math.floor(rng() * cdEligibleIndices.length)];
    const cdDef = getSkillById(run.equippedSkills[pick.idx].skillId);
    slot1Pool.push({
      id: 'boon-skill-cd',
      kind: 'skillCd',
      name: `CD Tune: ${cdDef.name}`,
      description: `Reduce ${cdDef.name} base Cooldown by -1T for this run (min 1T).`,
      value: 1,
      skillIndex: pick.idx,
    });
  }
  const randBless = pickRandomBlessing(rng);
  slot1Pool.push({
    id: `boon-blessing-${randBless.id}`,
    kind: 'blessing',
    blessingId: randBless.id,
    name: `Blessing: ${randBless.name}`,
    description: randBless.shortDesc,
    value: randBless.defaultCharges,
  });
  const draftId = pickDraftSkillId(run, isBoss, rng);
  const draftDef = getSkillById(draftId);
  const dupSlot = run.equippedSkills.find((s) => s.skillId === draftId);
  const dupCanCd = dupSlot ? getEffectiveSkillCooldown(draftDef.cooldown, dupSlot) > 1 : false;
  slot1Pool.push({
    id: `boon-draft-skill-${draftId}`,
    kind: 'draftSkill',
    skillId: draftId,
    name: dupSlot ? `Master: ${draftDef.name} (+3 LV)` : `Draft: ${draftDef.name}`,
    description: dupSlot
      ? `Duplicate! ${draftDef.name} → LV.${dupSlot.level + 3} (+15% Power${dupCanCd ? ' & -1T CD' : ' & +15% Bonus'}).`
      : `Swap 1 slot → ${draftDef.name} (LV.2, keeps Mod & 50% Bonus).`,
    value: dupSlot ? 3 : 2,
  });
  const boon1 = slot1Pool[Math.floor(rng() * slot1Pool.length)];

  // Slot 2: Scaling / Level / Vitality / Hex Power
  const slot2Pool: RewardBoon[] = [
    {
      id: 'boon-stat-boost',
      kind: 'statBoost',
      name: 'Combat Resonance',
      description: `Gain +${statBonus}% STR, AGI & INT for the rest of this run.`,
      value: statBonus,
    },
    {
      id: 'boon-max-hp',
      kind: 'maxHpPct',
      name: 'Vessel Reinforcement',
      description: `Increase Max HP by +${maxHpPct}% (and heal the gained HP) for this run.`,
      value: maxHpPct,
    },
  ];
  if (run.runLevel < run.maxLevelCap) {
    const lvGain = isBoss ? 3 : 2;
    slot2Pool.push({
      id: 'boon-run-level',
      kind: 'runLevel',
      name: `Neural Surge +${lvGain} LV`,
      description: `Immediately jump +${lvGain} Run Levels for higher base stats & Max HP.`,
      value: lvGain,
    });
  }
  if (cursesCount > 0) {
    slot2Pool.push({
      id: 'boon-curse-power',
      kind: 'cursePower',
      name: 'Hex Resonance',
      description: `Convert your ${cursesCount} Corruption(s) into +${cursesCount * 14}% All Stats!`,
      value: cursesCount * 14,
    });
  }
  const boon2 = slot2Pool[Math.floor(rng() * slot2Pool.length)];

  // Slot 3: Economy / Purify / Material Crate / Field Repair
  const slot3Pool: RewardBoon[] = [
    {
      id: 'boon-gold-cache',
      kind: 'goldCache',
      name: 'Tower Spoils',
      description: `Claim +${goldAmt} Gold immediately for Shop, Shrine & Gacha.`,
      value: goldAmt,
    },
    {
      id: 'boon-material-crate',
      kind: 'materialCrate',
      name: 'Forge Material Crate',
      description: `Extract +${isBoss ? 3 : 2} Sector Trait Materials for ★6 Overlord crafting.`,
      value: isBoss ? 3 : 2,
    },
  ];
  if (cursesCount > 0) {
    slot3Pool.push({
      id: 'boon-purify-curse',
      kind: 'purifyCurse',
      name: 'Purify & Mend',
      description: 'Cleanse 1 active Corruption and restore 20% Max HP.',
      value: 20,
    });
  } else if (run.hp < run.maxHp * 0.7) {
    slot3Pool.push({
      id: 'boon-field-heal',
      kind: 'healPct',
      name: 'Nano Repair Kit',
      description: 'Restore 30% Max HP immediately.',
      value: 30,
    });
  }
  const boon3 = slot3Pool[Math.floor(rng() * slot3Pool.length)];

  return [boon1, boon2, boon3];
}

function buildShopItems(run: TowerRunState, rng: () => number): ShopItem[] {
  const isBlackMarket = hasRunAnomaly(run, 'black-market-flux');
  const items: ShopItem[] = [];
  const usedRelics = [...run.relicIds];

  const relic1 = pickRandomRelic(usedRelics, rng, false);
  if (relic1) {
    usedRelics.push(relic1.id);
    items.push({
      id: `shop-relic-${relic1.id}`,
      kind: 'relic',
      refId: relic1.id,
      name: relic1.name,
      description: relic1.description,
      cost: applyPriceModifier(run, 95 + relic1.rarity * 25),
      sold: false,
    });
  }

  if (isBlackMarket) {
    const relic2 = pickRandomRelic(usedRelics, rng, false);
    if (relic2) {
      items.push({
        id: `shop-relic-bm-${relic2.id}`,
        kind: 'relic',
        refId: relic2.id,
        name: relic2.name,
        description: relic2.description,
        cost: applyPriceModifier(run, 105 + relic2.rarity * 25),
        sold: false,
      });
    }
  }

  items.push({
    id: 'shop-boost-stats',
    kind: 'statBoost',
    name: 'Tactical Core',
    description: '+12% STR, AGI & INT for this run.',
    cost: applyPriceModifier(run, 65),
    value: 12,
    sold: false,
  });
  items.push({
    id: 'shop-empower-skill',
    kind: 'empowerSkill',
    name: 'Skill Amplifier',
    description: 'Boost 1 equipped Skill by +25% power this run.',
    cost: applyPriceModifier(run, 60),
    value: 25,
    sold: false,
  });
  items.push({
    id: 'shop-heal',
    kind: 'heal',
    name: 'Tower Elixir',
    description: 'Restore 35% Max HP.',
    cost: applyPriceModifier(run, 45),
    sold: false,
  });

  // Dynamic 5th/6th tactical service slots
  const bless = pickRandomBlessing(rng);
  items.push({
    id: `shop-blessing-${bless.id}`,
    kind: 'blessing',
    blessingId: bless.id,
    name: `Talisman: ${bless.name}`,
    description: bless.shortDesc,
    cost: applyPriceModifier(run, 75),
    value: bless.defaultCharges,
    sold: false,
  });

  if ((run.curses?.length ?? 0) > 0) {
    items.push({
      id: 'shop-purify',
      kind: 'purifyCurse',
      name: 'Purify Injector',
      description: 'Cleanse 1 active Corruption immediately.',
      cost: applyPriceModifier(run, 55),
      sold: false,
    });
  } else if (run.runLevel < run.maxLevelCap) {
    items.push({
      id: 'shop-levelup',
      kind: 'levelUp',
      name: 'Neural Booster',
      description: 'Gain +2 Run Levels immediately.',
      cost: applyPriceModifier(run, 70),
      value: 2,
      sold: false,
    });
  }

  const shopDraftId = pickDraftSkillId(run, isBlackMarket, rng);
  const shopDraftDef = getSkillById(shopDraftId);
  const shopDup = run.equippedSkills.find((s) => s.skillId === shopDraftId);
  items.push({
    id: `shop-draft-${shopDraftId}`,
    kind: 'draftSkill',
    skillId: shopDraftId,
    name: shopDup ? `Master: ${shopDraftDef.name}` : `Scroll: ${shopDraftDef.name}`,
    description: shopDup
      ? `Duplicate Upgrade: ${shopDraftDef.name} +3 LV (+15% Power / -1T CD).`
      : `Replace 1 slot with ${shopDraftDef.name} (LV.2, keeps Mod).`,
    cost: applyPriceModifier(run, 75),
    value: shopDup ? 3 : 2,
    sold: false,
  });

  return items;
}

export function getShrinePrices(run: Pick<TowerRunState, 'floor' | 'curses' | 'activeAnomalies'>) {
  return {
    train: applyPriceModifier(run, 70),
    forgeCd: applyPriceModifier(run, 85),
    forgeMod: applyPriceModifier(run, 95),
    transmuteSkill: applyPriceModifier(run, 75),
    purify: applyPriceModifier(run, 55),
  };
}

export const SKILL_MOD_LABELS: Record<SkillSlotMod, { short: string; name: string; desc: string }> = {
  broken: { short: 'BRK', name: 'Broken', desc: '-1 AP Cost (min 0 AP)' },
  momentum: { short: 'MOM', name: 'Momentum', desc: '+15% Power per cast in battle (max +75%)' },
  autoRelay: { short: 'RLY', name: 'Auto-Relay', desc: 'Auto-cast @ 50% power on Switch if CD=0' },
  firstStrike: { short: '1ST', name: 'First Strike', desc: 'Auto-cast @ 65% power at Turn 1 start' },
  echo: { short: 'ECH', name: 'Echo', desc: '+1 extra Combo stack when cast' },
};

export function getShrineSkillModForSlot(
  run: Pick<TowerRunState, 'floor' | 'runSeed' | 'equippedSkills'>,
  skillIndex: number,
): SkillSlotMod {
  const slot = run.equippedSkills[skillIndex];
  if (!slot) return 'echo';
  const def = getSkillById(slot.skillId);
  const candidates: SkillSlotMod[] = ['momentum', 'autoRelay', 'firstStrike', 'echo'];
  if (def.apCost >= 1 && !def.consumeAllAp) {
    candidates.unshift('broken');
  }
  const filtered = candidates.filter((m) => m !== slot.mod);
  const pool = filtered.length > 0 ? filtered : candidates;
  const seed = ((run.runSeed ?? 1) + run.floor * 31 + skillIndex * 17) >>> 0;
  return pool[seed % pool.length];
}

function buildSectorRouteChoices(run: TowerRunState, rng: () => number): SectorRouteOption[] {
  const nextFloor = run.floor + 1;
  const canonicalBackdrop = getChapterBackdropId(nextFloor);
  const visited = new Set(run.visitedBackdrops ?? [run.backdropId]);
  const unvisited = WORLD_BACKDROPS.filter((b) => b !== canonicalBackdrop && !visited.has(b));
  const fallbackPool = WORLD_BACKDROPS.filter((b) => b !== canonicalBackdrop);
  const candidatePool = unvisited.length >= 2 ? [...unvisited] : [...fallbackPool];

  const pickedBackdrops: string[] = [canonicalBackdrop];
  while (pickedBackdrops.length < 3 && candidatePool.length > 0) {
    const idx = Math.floor(rng() * candidatePool.length);
    const chosen = candidatePool.splice(idx, 1)[0];
    if (!pickedBackdrops.includes(chosen)) pickedBackdrops.push(chosen);
  }

  const usedAnomalies: TowerAnomalyId[] = [];
  const tiers: Array<{
    riskTier: SectorRouteOption['riskTier'];
    ruleTier: 'green' | 'gold' | 'red';
    rewardBonusPct: number;
  }> = [
    { riskTier: 'standard', ruleTier: 'green', rewardBonusPct: 0 },
    { riskTier: 'hazard', ruleTier: 'gold', rewardBonusPct: 25 },
    { riskTier: 'apex', ruleTier: 'red', rewardBonusPct: 45 },
  ];

  return pickedBackdrops.map((backdropId, idx) => {
    const mod = getChapterModifier(backdropId);
    const pool = getChapterEnemyPool(backdropId);
    const bossPassive = getBossPassiveForChibi(pool.bossId);
    const tier = tiers[idx] ?? tiers[0];
    const anomalyId = pickTowerAnomalyByTier(tier.ruleTier, rng, usedAnomalies);
    usedAnomalies.push(anomalyId);
    return {
      backdropId,
      chapterName: mod.name,
      bossId: pool.bossId,
      bossPassiveId: bossPassive?.id ?? 'cinder-shell',
      bossMaterialId: getBossMaterialIdForChapter(backdropId),
      anomalyId,
      riskTier: tier.riskTier,
      rewardBonusPct: tier.rewardBonusPct,
    };
  });
}

function advanceToNextFloor(
  run: TowerRunState,
  rng?: () => number,
  options?: {
    targetFloor?: number;
    overrideBackdropId?: string;
    overrideAnomalies?: TowerAnomalyId[];
    overrideSectorBonusPct?: number;
    skipClearedIncrement?: boolean;
  },
): TowerRunState {
  const nextFloor = options?.targetFloor ?? run.floor + 1;
  const nextChapter = Math.floor((nextFloor - 1) / 10) + 1;
  const crossedChapterBoundary = nextChapter !== run.chapter;
  const nextBackdropId =
    options?.overrideBackdropId ??
    (crossedChapterBoundary ? getChapterBackdropId(nextFloor) : run.backdropId);
  const floorRng = getFloorRng({ runSeed: run.runSeed, floor: nextFloor }, 101, rng);

  let nextAnomalies = options?.overrideAnomalies ?? run.activeAnomalies ?? [];
  if (!options?.overrideAnomalies && crossedChapterBoundary && nextFloor >= 11 && nextAnomalies.length === 0) {
    nextAnomalies = [pickTowerAnomaly(floorRng)];
  }

  let nextMaxHp = run.maxHp;
  let nextHp = run.hp;
  const syncChanged = (run.difficulty ?? 'normal') !== 'nightmare' && (run.floor < 60 || nextFloor <= 60);
  if (nextBackdropId !== run.backdropId || syncChanged) {
    nextMaxHp = computeRunMaxHp(
      run.slots,
      run.runLevel,
      run.relicIds,
      run.equippedGear,
      run.runStatBonusPct,
      run.runBonusMaxHp ?? 0,
      nextBackdropId,
      nextFloor,
      run.difficulty ?? 'normal',
    );
    nextHp = Math.max(1, Math.min(nextMaxHp, run.hp + Math.max(0, nextMaxHp - run.maxHp)));
  }

  const visited = new Set(run.visitedBackdrops ?? [run.backdropId]);
  visited.add(nextBackdropId);

  const nextRoomChoices = generateFloorChoices(nextFloor, floorRng, {
    backdropId: nextBackdropId,
    activePacts: run.activePacts,
    activeAnomalies: nextAnomalies,
    curses: run.curses,
    loopPortalUsedChapter: run.loopPortalUsedChapter,
    prevFloorKinds: run.roomChoices.slice(1).map((c) => c.kind),
  });

  return {
    ...run,
    floor: nextFloor,
    floorsCleared:
      (run.floorsCleared ?? 0) +
      (!options?.skipClearedIncrement && nextFloor > run.floor ? nextFloor - run.floor : 0),
    chapter: nextChapter,
    backdropId: nextBackdropId,
    activeAnomalies: nextAnomalies,
    visitedBackdrops: Array.from(visited),
    prevFloorKinds: run.roomChoices.slice(1).map((c) => c.kind),
    sectorRewardBonusPct:
      options?.overrideSectorBonusPct !== undefined
        ? options.overrideSectorBonusPct
        : crossedChapterBoundary
          ? 0
          : (run.sectorRewardBonusPct ?? 0),
    hp: nextHp,
    maxHp: nextMaxHp,
    phase: 'picker',
    combat: null,
    rewardBoons: [],
    rewardRelicId: null,
    pendingVault: null,
    pendingCombatMeta: null,
    pendingRouteChoices: [],
    pendingLawBeforeRoute: false,
    shrineUsedServices: [],
    lastBossArtifactShards: 0,
    lastCombatMaterials: {},
    shopItems: [],
    activeEventId: null,
    roomChoices: nextRoomChoices,
  };
}

function launchSpecialCombat(
  run: TowerRunState,
  opts: {
    choiceId?: string;
    enemyId: string;
    floor?: number;
    isBoss: boolean;
    isElite: boolean;
    isMimic?: boolean;
    isAmbush?: boolean;
    rewardBonusPct?: number;
    bonusGems?: number;
    guaranteedBossRelic?: boolean;
    skipToFloor?: number;
    message?: string;
    rng: () => number;
  },
): TowerRunState {
  const encountered = run.encounteredEnemyIds.includes(opts.enemyId)
    ? run.encounteredEnemyIds
    : [...run.encounteredEnemyIds, opts.enemyId];
  const combat = createCombatState({
    floor: opts.floor ?? run.floor,
    chapterId: run.backdropId,
    slots: run.slots,
    equippedGear: run.equippedGear,
    skills: run.equippedSkills,
    runStatBonusPct: run.runStatBonusPct,
    runBonusMaxHp: run.runBonusMaxHp ?? 0,
    runLevel: run.runLevel,
    currentHp: run.hp,
    relicIds: run.relicIds,
    difficulty: run.difficulty ?? 'normal',
    ascensionModifiers: run.ascensionModifiers ?? [],
    activePacts: run.activePacts ?? [],
    activeAnomalies: run.activeAnomalies ?? [],
    activeCurses: run.curses ?? [],
    activeBlessings: (run.blessings ?? []).filter((b) => b.remainingCombats > 0).map((b) => b.id),
    isMimic: opts.isMimic,
    isAmbush: opts.isAmbush,
    enemyChibiId: opts.enemyId,
    isBoss: opts.isBoss,
    isElite: opts.isElite,
    rng: opts.rng,
  });
  return {
    ...run,
    phase: 'combat',
    combat,
    pendingVault: null,
    activeEventId: null,
    pendingCombatMeta: {
      choiceId: opts.choiceId,
      isMimic: opts.isMimic,
      isAmbush: opts.isAmbush,
      rewardBonusPct: opts.rewardBonusPct,
      bonusGems: opts.bonusGems,
      guaranteedBossRelic: opts.guaranteedBossRelic,
      skipToFloor: opts.skipToFloor,
    },
    encounteredEnemyIds: encountered,
    lastEventMessage: opts.message ?? null,
  };
}

function enterPortal(run: TowerRunState, portalColor: PortalColor, rng: () => number): TowerRunState {
  const chapterStart = (run.chapter - 1) * 10 + 1;
  const bossFloor = run.chapter * 10;

  if (portalColor === 'emerald') {
    const targetFloor = Math.max(1, chapterStart);
    return advanceToNextFloor(
      {
        ...run,
        loopPortalUsedChapter: run.chapter,
        lastEventMessage: `LOOP RIFT · Rewound to B${targetFloor}F! Keep all Levels, Gold & Relics.`,
      },
      rng,
      { targetFloor, overrideBackdropId: run.backdropId, overrideAnomalies: run.activeAnomalies ?? [] },
    );
  }

  if (portalColor === 'gold') {
    const bonusGold = Math.round(70 * getSectorPriceScale(run.floor) * 1.25);
    return {
      ...run,
      phase: 'vault',
      activeEventId: null,
      pendingVault: {
        powerRiskPct: hasRunAnomaly(run, 'mimic-protocol') ? 55 : 42,
        bonusGold,
        fromPortal: true,
      },
      lastEventMessage: 'VAULT RIFT · Warped into a High-Security Overclock Vault!',
    };
  }

  if (portalColor === 'amber') {
    const nextBlessings = grantRunBlessing(run.blessings, 'aegis-shield');
    return advanceToNextFloor(
      {
        ...run,
        blessings: nextBlessings,
        lastEventMessage: `APEX RIFT · Warped to Boss B${bossFloor}F with Aegis Protocol!`,
      },
      rng,
      { targetFloor: bossFloor, overrideBackdropId: run.backdropId, overrideAnomalies: run.activeAnomalies ?? [] },
    );
  }

  // Violet: Singularity Rift — immediate high-risk Dimensional Boss! Win skips up to +5 floors + Boss Relic + Gems
  const otherBackdrops = WORLD_BACKDROPS.filter((b) => b !== run.backdropId);
  const dimBackdrop = otherBackdrops[Math.floor(rng() * otherBackdrops.length)] ?? run.backdropId;
  const dimBossId = getChapterEnemyPool(dimBackdrop).bossId;
  const skipTarget = Math.min(bossFloor - 1, run.floor + 5);
  return launchSpecialCombat(run, {
    enemyId: dimBossId,
    floor: run.floor + 5,
    isBoss: true,
    isElite: false,
    isAmbush: true,
    rewardBonusPct: 80,
    bonusGems: 25 + run.chapter * 6,
    guaranteedBossRelic: true,
    skipToFloor: skipTarget > run.floor ? skipTarget : undefined,
    message: `SINGULARITY RIFT · Defeat ${getChibiById(dimBossId).name} for Boss Relic & Warp!`,
    rng,
  });
}

export function selectFloorChoice(
  run: TowerRunState,
  choiceIndex: number,
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'picker') return run;
  const choice = run.roomChoices[choiceIndex];
  if (!choice) return run;
  const nodeRng = getFloorRng(run, 202 + choiceIndex, rng);
  const maskedBonusPct = choice.masked
    ? hasRunAnomaly(run, 'signal-scramble')
      ? 50
      : hasRunPact(run, 'signal-fog')
        ? 30
        : 50
    : 0;

  if (choice.kind === 'combat' || choice.kind === 'elite' || choice.kind === 'boss') {
    const enemyId = choice.enemyId ?? pickEnemyId(run.floor, choice.kind === 'boss', nodeRng, undefined, run.backdropId);
    return launchSpecialCombat(run, {
      choiceId: choice.id,
      enemyId,
      isBoss: choice.kind === 'boss',
      isElite: choice.kind === 'elite',
      rewardBonusPct: maskedBonusPct > 0 ? maskedBonusPct : undefined,
      message: maskedBonusPct > 0 ? 'SIGNAL UNMASKED · +50% Bounty active for this battle!' : undefined,
      rng: nodeRng,
    });
  }

  if (choice.kind === 'shop') {
    const baseReroll = hasRunAnomaly(run, 'black-market-flux') ? 20 : 35;
    return {
      ...run,
      phase: 'shop',
      shopItems: buildShopItems(run, nodeRng),
      shopRerollCost: applyPriceModifier(run, baseReroll),
      lastEventMessage: choice.masked ? 'SIGNAL UNMASKED · Hidden Black-Market Terminal found!' : null,
    };
  }

  if (choice.kind === 'rest') {
    return {
      ...run,
      phase: 'rest',
      lastEventMessage: choice.masked ? 'SIGNAL UNMASKED · Hidden Safehouse discovered!' : null,
    };
  }

  if (choice.kind === 'shrine') {
    return {
      ...run,
      phase: 'shrine',
      shrineUsedServices: [],
      lastEventMessage: choice.masked ? 'SIGNAL UNMASKED · Secret Cyber Tech Shrine found!' : null,
    };
  }

  if (choice.kind === 'portal') {
    const pColor = choice.portalColor ?? pickPortalColorForFloor(run.floor, nodeRng, run.loopPortalUsedChapter);
    return enterPortal(run, pColor, nodeRng);
  }

  if (choice.kind === 'treasure') {
    const mimicBoost = hasRunAnomaly(run, 'mimic-protocol');
    const bonusGold = Math.round(52 * getSectorPriceScale(run.floor) * (mimicBoost ? 1.45 : 1) * (choice.masked ? 1.5 : 1));
    return {
      ...run,
      phase: 'vault',
      pendingVault: {
        powerRiskPct: mimicBoost ? 55 : 40,
        bonusGold,
        fromPortal: false,
      },
      lastEventMessage: choice.masked ? 'SIGNAL UNMASKED · +50% Vault Gold Cache!' : null,
    };
  }

  const ev = pickRandomEvent(nodeRng, choice.signalTier);
  return {
    ...run,
    phase: 'event',
    activeEventId: ev.id,
    lastEventMessage: choice.masked ? 'SIGNAL UNMASKED · Hidden Signal Encounter!' : null,
  };
}

export function resolveVaultAction(
  run: TowerRunState,
  action: 'safe' | 'power' | 'salvage',
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'vault') return run;
  const vault = run.pendingVault ?? { powerRiskPct: 40, bonusGold: 45 + run.floor * 5 };
  const vRng = getFloorRng(run, 515, rng);

  if (action === 'salvage') {
    const safeGold = Math.max(20, Math.round(vault.bonusGold * 0.5));
    const healMult =
    (hasRunCurse(run, 'dampened-mend') ? 0.75 : 1) *
    (hasRunPact(run, 'blood-tax') ? 0.65 : 1) *
    (hasRunAnomaly(run, 'blood-seal-law') ? 0.6 : 1);
    const healAmt = Math.round(run.maxHp * 0.15 * healMult);
    const nextHp = Math.min(run.maxHp, run.hp + healAmt);
    return advanceToNextFloor(
      {
        ...run,
        gold: run.gold + safeGold,
        earnedGold: run.earnedGold + toMetaGoldReward(safeGold, run.difficulty ?? 'normal'),
        hp: nextHp,
        pendingVault: null,
        lastEventMessage: `Salvaged +${safeGold} Gold & restored +${nextHp - run.hp} HP safely.`,
      },
      rng,
    );
  }

  if (action === 'safe') {
    const mimicRoll = vRng();
    if (mimicRoll < 0.1) {
      const mimicId = pickEnemyId(run.floor, false, vRng, undefined, run.backdropId);
      return launchSpecialCombat(run, {
        enemyId: mimicId,
        isBoss: false,
        isElite: true,
        isMimic: true,
        isAmbush: true,
        rewardBonusPct: 90,
        message: 'MIMIC AMBUSH! Defeat the Mimic to claim its Relic & double Gold!',
        rng: vRng,
      });
    }
    const relic = pickRandomRelic(getExcludedRelicIds(run), vRng, false);
    const nextOffers = queueRelicOffer(run.pendingRelicOffers, relic?.id);
    return advanceToNextFloor(
      {
        ...run,
        gold: run.gold + vault.bonusGold,
        earnedGold: run.earnedGold + toMetaGoldReward(vault.bonusGold, run.difficulty ?? 'normal'),
        pendingRelicOffers: nextOffers,
        pendingVault: null,
        lastEventMessage: relic
          ? `Vault Unlocked: Found ${relic.name} + ${vault.bonusGold} Gold!`
          : `Vault Unlocked: +${vault.bonusGold} Gold!`,
      },
      rng,
    );
  }

  // Power Pry: high reward (2x Gold + Relic + 2 Mats), high Mimic Ambush risk!
  const riskRoll = vRng() * 100;
  if (riskRoll < vault.powerRiskPct) {
    const mimicId = pickEnemyId(run.floor, false, vRng, undefined, run.backdropId);
    return launchSpecialCombat(run, {
      enemyId: mimicId,
      isBoss: false,
      isElite: true,
      isMimic: true,
      isAmbush: true,
      rewardBonusPct: 120,
      bonusGems: 10,
      message: 'POWER VAULT MIMIC! Survive the ambush for 2.2× Gold, +10 Gems & Relic!',
      rng: vRng,
    });
  }

  const powerGold = Math.round(vault.bonusGold * 2);
  const powerGems = (vault.fromPortal ? 14 : 8) + Math.floor(run.floor / 10);
  const relic = pickRandomRelic(getExcludedRelicIds(run), vRng, Boolean(vault.fromPortal));
  const nextOffers = queueRelicOffer(run.pendingRelicOffers, relic?.id);
  const enemySample = getChibiById(getChapterEnemyPool(run.backdropId).enemyIds[0]);
  const matId = getEnemyMaterialIdForTrait(enemySample.trait);
  const gainedMats = { [matId]: 2 };
  const gotCurse = vRng() < 0.25;
  const curseId = gotCurse ? pickRandomCurse(run.curses ?? [], vRng) : null;
  const nextCurses = curseId ? addRunCurse(run.curses, curseId) : (run.curses ?? []);
  return advanceToNextFloor(
    {
      ...run,
      gold: run.gold + powerGold,
      earnedGold: run.earnedGold + toMetaGoldReward(powerGold, run.difficulty ?? 'normal'),
      earnedGems: run.earnedGems + powerGems,
      pendingRelicOffers: nextOffers,
      curses: nextCurses,
      earnedMaterials: mergeMaterialCounts(run.earnedMaterials, gainedMats),
      pendingVault: null,
      lastEventMessage:
        `POWER VAULT JACKPOT! +${powerGold}G · +${powerGems} Gems${relic ? ` · Found ${relic.name}` : ''} · +2 Mats` +
        (curseId ? ` · Corrupted: ${getRunCurseById(curseId).name}` : ''),
    },
    rng,
  );
}

export function resolveShrineAction(
  run: TowerRunState,
  action: 'train' | 'forgeCd' | 'forgeMod' | 'transmuteSkill' | 'transmuteRelic' | 'purify' | 'embraceCurse' | 'leave',
  skillIndex = 0,
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'shrine') return run;
  if (action === 'leave') {
    return advanceToNextFloor(run, rng);
  }
  const used = run.shrineUsedServices ?? [];
  if (used.includes(action)) return run;
  const sRng = getFloorRng(run, 616 + used.length, rng);
  const prices = getShrinePrices(run);

  if (action === 'train') {
    if (run.gold < prices.train || run.runLevel >= run.maxLevelCap) return run;
    const nextLevel = Math.min(run.maxLevelCap, run.runLevel + 3);
    const nextMaxHp = computeRunMaxHp(
      run.slots,
      nextLevel,
      run.relicIds,
      run.equippedGear,
      run.runStatBonusPct,
      run.runBonusMaxHp ?? 0,
      run.backdropId,
      run.floor,
      run.difficulty ?? 'normal',
    );
    return {
      ...run,
      gold: run.gold - prices.train,
      runLevel: nextLevel,
      expToNext: getExpToNextLevel(nextLevel),
      maxHp: nextMaxHp,
      hp: Math.min(nextMaxHp, run.hp + Math.max(0, nextMaxHp - run.maxHp)),
      shrineUsedServices: [...used, 'train'],
      lastEventMessage: `Neural Training complete! Run Level → LV.${nextLevel}`,
    };
  }

  if (action === 'forgeCd') {
    if (run.gold < prices.forgeCd || run.equippedSkills.length === 0) return run;
    const safeIdx = Math.max(0, Math.min(run.equippedSkills.length - 1, skillIndex));
    const slot = run.equippedSkills[safeIdx];
    const def = getSkillById(slot.skillId);
    if (getEffectiveSkillCooldown(def.cooldown, slot) <= 1) return run;
    const nextSkills = run.equippedSkills.map((sk, i) =>
      i === safeIdx ? { ...sk, cooldownReduction: (sk.cooldownReduction ?? 0) + 1 } : sk,
    );
    return {
      ...run,
      gold: run.gold - prices.forgeCd,
      equippedSkills: nextSkills,
      shrineUsedServices: [...used, 'forgeCd'],
      lastEventMessage: `Cooldown Forged: ${def.name} (-1T Base CD)!`,
    };
  }

  if (action === 'forgeMod') {
    if (run.gold < prices.forgeMod || run.equippedSkills.length === 0) return run;
    const safeIdx = Math.max(0, Math.min(run.equippedSkills.length - 1, skillIndex));
    const slot = run.equippedSkills[safeIdx];
    const def = getSkillById(slot.skillId);
    const nextMod = getShrineSkillModForSlot(run, safeIdx);
    const nextSkills = run.equippedSkills.map((sk, i) => (i === safeIdx ? { ...sk, mod: nextMod } : sk));
    const modMeta = SKILL_MOD_LABELS[nextMod];
    return {
      ...run,
      gold: run.gold - prices.forgeMod,
      equippedSkills: nextSkills,
      shrineUsedServices: [...used, 'forgeMod'],
      lastEventMessage: `Trait Infused: ${def.name} → [${modMeta.name}] (${modMeta.desc})!`,
    };
  }

  if (action === 'transmuteSkill') {
    if (run.gold < prices.transmuteSkill || run.equippedSkills.length === 0) return run;
    const safeIdx = Math.max(0, Math.min(run.equippedSkills.length - 1, skillIndex));
    const oldDef = getSkillById(run.equippedSkills[safeIdx].skillId);
    const nextSkillId = getShrineTransmutedSkillId(run, safeIdx);
    const { nextSkills, skillName } = applySkillDraftOrUpgrade(run.equippedSkills, nextSkillId, safeIdx);
    return {
      ...run,
      gold: run.gold - prices.transmuteSkill,
      equippedSkills: nextSkills,
      shrineUsedServices: [...used, 'transmuteSkill'],
      lastEventMessage: `Skill Transmuted: ${oldDef.name} → ${skillName} (LV.2)!`,
    };
  }

  if (action === 'transmuteRelic') {
    const nonBossIdx = run.relicIds.findIndex((id) => !getRelicById(id).bossOnly);
    if (nonBossIdx === -1) return run;
    const sacrificedId = run.relicIds[nonBossIdx];
    const remaining = run.relicIds.filter((_, i) => i !== nonBossIdx);
    const wantBoss = sRng() < 0.5;
    const newRelic = pickRandomRelic([...remaining, sacrificedId], sRng, wantBoss) ?? pickRandomRelic(remaining, sRng, false);
    const nextRelics = newRelic ? [...remaining, newRelic.id] : remaining;
    const nextMaxHp = computeRunMaxHp(
      run.slots,
      run.runLevel,
      nextRelics,
      run.equippedGear,
      run.runStatBonusPct,
      run.runBonusMaxHp ?? 0,
      run.backdropId,
      run.floor,
      run.difficulty ?? 'normal',
    );
    return {
      ...run,
      relicIds: nextRelics,
      maxHp: nextMaxHp,
      hp: Math.max(1, Math.min(nextMaxHp, run.hp + Math.max(0, nextMaxHp - run.maxHp))),
      shrineUsedServices: [...used, 'transmuteRelic'],
      lastEventMessage: newRelic
        ? `Transmuted ${getRelicById(sacrificedId).name} → ${newRelic.name}!`
        : 'Transmutation complete.',
    };
  }

  if (action === 'purify') {
    if (run.gold < prices.purify || (run.curses?.length ?? 0) === 0) return run;
    const { next, removed } = removeOneRunCurse(run.curses);
    const healAmt = Math.round(run.maxHp * 0.15);
    return {
      ...run,
      gold: run.gold - prices.purify,
      curses: next,
      hp: Math.min(run.maxHp, run.hp + healAmt),
      shrineUsedServices: [...used, 'purify'],
      lastEventMessage: removed
        ? `Purified ${getRunCurseById(removed).name} & restored +${healAmt} HP!`
        : 'Purified.',
    };
  }

  // embraceCurse: convert existing Corruptions into raw stat resonance!
  const curseCount = run.curses?.length ?? 0;
  if (curseCount <= 0) return run;
  const gainPct = curseCount * 15;
  return {
    ...run,
    runStatBonusPct: run.runStatBonusPct + gainPct,
    cursePowerStacks: (run.cursePowerStacks ?? 0) + curseCount,
    shrineUsedServices: [...used, 'embraceCurse'],
    lastEventMessage: `Hex Resonance! Channeled ${curseCount} Corruption(s) into +${gainPct}% All Stats!`,
  };
}

export function getFleePreview(run: TowerRunState): {
  allowed: boolean;
  lockedThisTurn: boolean;
  goldCost: number;
  hpCost: number;
  successPct: number;
} {
  const combat = run.combat;
  if (!combat || combat.outcome !== 'ongoing' || combat.enemy.isBoss) {
    return { allowed: false, lockedThisTurn: false, goldCost: 0, hpCost: 0, successPct: 0 };
  }
  const lockedThisTurn = Boolean(combat.fleeAttempted);
  const hasGold = run.gold >= 20;
  const scaledMinGold = Math.round(15 * getSectorPriceScale(run.floor));
  const goldCost = hasGold ? Math.min(run.gold, Math.max(scaledMinGold, Math.round(run.gold * 0.2))) : 0;
  const hpCost = hasGold ? 0 : Math.max(1, Math.round(combat.playerMaxHp * 0.15));
  const isHard = Boolean(combat.enemy.isElite || run.pendingCombatMeta?.isAmbush || run.pendingCombatMeta?.isMimic);
  const cursed = hasRunCurse(run, 'signal-fog') || hasRunCurse(run, 'tag-lag');
  const successPct = Math.max(25, (isHard ? 65 : 85) - (cursed ? 20 : 0));
  return {
    allowed: !lockedThisTurn,
    lockedThisTurn,
    goldCost,
    hpCost,
    successPct,
  };
}

export function fleeCombat(run: TowerRunState, rng?: () => number): TowerRunState {
  if (run.phase !== 'combat' || !run.combat || run.combat.outcome !== 'ongoing') return run;
  if (run.combat.enemy.isBoss || run.combat.fleeAttempted) return run;
  const preview = getFleePreview(run);
  const fRng = getFloorRng(run, 818 + (run.combat.turn ?? 1), rng);

  if (fRng() * 100 >= preview.successPct) {
    const failDmg = Math.max(1, Math.round(run.combat.playerMaxHp * 0.12));
    const nextHp = Math.max(1, run.combat.playerHp - failDmg);
    return {
      ...run,
      combat: {
        ...run.combat,
        playerHp: nextHp,
        fleeAttempted: true,
        lastEvents: [
          ...run.combat.lastEvents,
          { type: 'bossPassive', name: 'Flee Failed!', detail: `Escape blocked (-${failDmg} HP · locked this turn)` },
        ],
      },
      lastEventMessage: `Escape blocked (-${failDmg} HP)! Locked until next turn.`,
    };
  }

  const nextGold = Math.max(0, run.gold - preview.goldCost);
  const carriedHp = Math.max(1, Math.min(run.maxHp, run.combat.playerHp - preview.hpCost));
  const costText = preview.goldCost > 0 ? `-${preview.goldCost} Gold` : `-${preview.hpCost} HP`;
  const escapedChoiceId = run.pendingCombatMeta?.choiceId;
  const remainingChoices = escapedChoiceId
    ? run.roomChoices.filter((c) => c.id !== escapedChoiceId)
    : run.roomChoices.filter((c) => c.kind !== 'combat' && c.kind !== 'elite');

  // Tactical anti-skip: fleeing returns to the SAME floor's remaining nodes (never grants free floor progress).
  if (remainingChoices.length > 0) {
    return {
      ...run,
      phase: 'picker',
      gold: nextGold,
      hp: carriedHp,
      combat: null,
      pendingCombatMeta: null,
      roomChoices: remainingChoices,
      lastEventMessage: `Escaped ${run.combat.enemy.name} (${costText})! Choose another route on B${run.floor}F.`,
    };
  }

  return advanceToNextFloor(
    {
      ...run,
      gold: nextGold,
      hp: carriedHp,
      pendingCombatMeta: null,
      lastEventMessage: `Escaped ${run.combat.enemy.name} (${costText}) — no routes left, slipped past with 0 loot.`,
    },
    rng,
    { skipClearedIncrement: true },
  );
}

export function resolveCombatVictory(
  run: TowerRunState,
  combat: CombatState,
  rng?: () => number,
): TowerRunState {
  if (combat.outcome !== 'victory') return run;
  const rewardRng = getFloorRng(run, 303, rng);

  const isBoss = combat.enemy.isBoss;
  const isElite = combat.enemy.isElite;
  const meta = run.pendingCombatMeta;

  const goldBonusPct = run.relicIds
    .map((id) => getRelicById(id))
    .filter((r) => r.effect.kind === 'goldBonusPct')
    .reduce((acc, r) => acc + (r.effect.kind === 'goldBonusPct' ? r.effect.pct : 0), 0);

  const isNightmare = run.difficulty === 'nightmare';
  const ascMods = (run.ascensionModifiers ?? []).map((id) => getAscensionModifierById(id));
  const ascRewardBonusPct = ascMods.reduce((acc, m) => acc + (m.rewardBonusPct ?? 0), 0);
  const ascBossShardBonus = ascMods.reduce((acc, m) => acc + (m.bossShardBonus ?? 0), 0);
  const pactLootBonusPct = computePactLootBonusPct(run.activePacts);
  const pactBossShardBonus = isBoss && hasRunPact(run, 'black-market') ? 1 : 0;
  const blessingGoldPct = hasRunBlessing(run, 'bounty-signal') ? 75 : 0;
  const anomalyGoldPct =
    (hasRunAnomaly(run, 'crimson-overdrive') ? 35 : 0) +
    (hasRunAnomaly(run, 'bounty-horizon') ? 35 : 0);
  const extraRewardPct =
    goldBonusPct +
    ascRewardBonusPct +
    Math.round(pactLootBonusPct * 0.5) +
    blessingGoldPct +
    anomalyGoldPct +
    (run.sectorRewardBonusPct ?? 0) +
    (meta?.rewardBonusPct ?? 0);

  const nmRewardMult = isNightmare ? 2 : 1;
  // In-run Tower Coin income is IDENTICAL across Normal & Nightmare so Nightmare isn't shop-spam easier.
  // Lobby Meta Gold (earnedGold) converts via toMetaGoldReward (30% * 2x NM) + Lobby Pact Loot Bonus!
  const baseGold = (20 + Math.max(0, run.floor - 1) * 3.2) * (isBoss ? 2.4 : isElite ? 1.5 : 1);
  const runGoldGain = Math.round(baseGold * (1 + extraRewardPct / 100));
  const gemMultPct = ascRewardBonusPct + pactLootBonusPct + (run.sectorRewardBonusPct ?? 0);
  const baseBossGems = isBoss ? 15 + Math.floor(run.floor / 10) * 5 : 0;
  const baseEliteGems = !isBoss && isElite ? 3 + Math.floor(run.floor / 15) : 0;
  const gemsGain =
    Math.round((baseBossGems + baseEliteGems) * nmRewardMult * (1 + gemMultPct / 100)) + (meta?.bonusGems ?? 0);
  const essenceGain = Math.round(
    (isBoss ? 18 : isElite ? 7 : 2) * (isNightmare ? 2 : 1) * (1 + pactLootBonusPct / 100),
  );
  const artifactShardsGain = isBoss
    ? 1 + Math.floor(rewardRng() * 3) + ascBossShardBonus + pactBossShardBonus + (isNightmare ? 2 : 0)
    : 0;
  const enemyDef = getChibiById(combat.enemy.chibiId);
  const droppedMaterials: Record<string, number> = {};
  const traitMatId = getEnemyMaterialIdForTrait(enemyDef.trait);
  const matMult = isNightmare ? 2 : 1;
  const extraMat =
    (hasRunBlessing(run, 'bounty-signal') ? 1 : 0) +
    (hasRunAnomaly(run, 'crimson-overdrive') ? 1 : 0) +
    (hasRunAnomaly(run, 'bounty-horizon') ? 1 : 0) +
    (hasRunAnomaly(run, 'costly-law') ? 1 : 0) +
    (pactLootBonusPct >= 50 ? 1 : 0);
  droppedMaterials[traitMatId] =
    (droppedMaterials[traitMatId] ?? 0) + (isBoss || isElite ? 2 : 1) * matMult + extraMat;
  if (isBoss) {
    const bossMatId = getBossMaterialIdForChapter(run.backdropId);
    droppedMaterials[bossMatId] = (droppedMaterials[bossMatId] ?? 0) + 1 * matMult;
  }
  const expBoostMult =
    hasRunAnomaly(run, 'chrono-flow') || hasRunAnomaly(run, 'turn-pressure') ? 1.15 : 1;
  const expGain = Math.round(getCombatExpReward(run.floor, isElite, isBoss) * expBoostMult);

  let runLevel = run.runLevel;
  let exp = run.exp + expGain;
  let expToNext = getExpToNextLevel(runLevel);
  while (exp >= expToNext && runLevel < run.maxLevelCap) {
    exp -= expToNext;
    runLevel += 1;
    expToNext = getExpToNextLevel(runLevel);
  }

  const eliteDropsRelic = isElite && rewardRng() < 0.55;
  const rewardRelic =
    isBoss || meta?.guaranteedBossRelic
      ? pickRandomRelic(getExcludedRelicIds(run), rewardRng, true)
      : meta?.isMimic || meta?.isAmbush || eliteDropsRelic
        ? pickRandomRelic(getExcludedRelicIds(run), rewardRng, false)
        : null;
  // When an Elite rolls no Relic, compensate with bonus Gold & Essence so Elites stay rewarding without Relic flood
  const eliteNoRelicGold = !isBoss && isElite && !rewardRelic ? Math.round(runGoldGain * 0.25) : 0;
  const eliteNoRelicEssence = !isBoss && isElite && !rewardRelic ? 3 * (isNightmare ? 2 : 1) : 0;
  const totalRunGoldGain = runGoldGain + eliteNoRelicGold;
  const totalMetaGoldGain = Math.round(
    toMetaGoldReward(totalRunGoldGain, run.difficulty ?? 'normal') * (1 + pactLootBonusPct / 100),
  );

  const nextOffers = queueRelicOffer(run.pendingRelicOffers, rewardRelic?.id);
  const nextMaxHp = computeRunMaxHp(
    run.slots,
    runLevel,
    run.relicIds,
    run.equippedGear,
    run.runStatBonusPct,
    run.runBonusMaxHp ?? 0,
    run.backdropId,
    run.floor,
    run.difficulty ?? 'normal',
  );

  let healPct = isBoss ? 30 : 0;
  for (const rid of run.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'onKillHealPct') healPct += relic.effect.pct;
  }
  const healMult =
    (hasRunCurse(run, 'dampened-mend') ? 0.75 : 1) *
    (hasRunPact(run, 'blood-tax') ? 0.65 : 1) *
    (hasRunAnomaly(run, 'blood-seal-law') ? 0.6 : 1);
  // Restore combat Max HP compression (e.g., Abyssal Leviathan) cleanly using HP ratio if compressed
  const postCombatHp = Math.min(nextMaxHp, Math.max(1, combat.playerHp));
  const healedHp = Math.min(nextMaxHp, postCombatHp + Math.round((nextMaxHp * healPct * healMult) / 100));

  // Decrement active Overclock Blessing charges after winning a combat
  const nextBlessings = (run.blessings ?? [])
    .map((b) => ({ ...b, remainingCombats: b.remainingCombats - 1 }))
    .filter((b) => b.remainingCombats > 0);

  const rewardBoons = buildRewardBoons({ ...run, runLevel }, isBoss, rewardRng);

  return {
    ...run,
    phase: 'reward',
    combat: null,
    runLevel,
    exp,
    expToNext,
    hp: healedHp,
    maxHp: nextMaxHp,
    gold: run.gold + totalRunGoldGain,
    earnedGold: run.earnedGold + totalMetaGoldGain,
    earnedGems: run.earnedGems + gemsGain,
    earnedEssence: run.earnedEssence + essenceGain + eliteNoRelicEssence,
    earnedArtifactShards: run.earnedArtifactShards + artifactShardsGain,
    lastBossArtifactShards: artifactShardsGain,
    earnedMaterials: mergeMaterialCounts(run.earnedMaterials, droppedMaterials),
    lastCombatMaterials: droppedMaterials,
    defeatedBosses: run.defeatedBosses + (isBoss ? 1 : 0),
    combatWins: (run.combatWins ?? 0) + 1,
    pendingRelicOffers: nextOffers,
    blessings: nextBlessings,
    rewardBoons,
    rewardRelicId: rewardRelic?.id ?? null,
  };
}

/**
 * Deep Extraction Gems bonus awarded at run end (requires clearing at least 3 floors in this run
 * so starting at a Checkpoint and immediately aborting cannot be exploited).
 */
export function computeExtractionDepthGems(run: Pick<TowerRunState, 'floor' | 'floorsCleared' | 'difficulty'>): number {
  const cleared = Math.max(0, Math.floor(run.floorsCleared ?? 0));
  if (cleared < 3) return 0;
  const isNightmare = run.difficulty === 'nightmare';
  const base = Math.min(120, Math.round(cleared * 1.5 + run.floor * 0.25));
  return base * (isNightmare ? 2 : 1);
}

export type ExtractionMode = 'safe' | 'defeat' | 'abort-combat' | 'abort-run';

export function getExtractionRetention(mode: ExtractionMode): {
  goldEssencePct: number;
  gemsMatPct: number;
  depthGemsPct: number;
  label: string;
} {
  if (mode === 'safe') {
    return { goldEssencePct: 100, gemsMatPct: 100, depthGemsPct: 100, label: 'SAFE EXTRACT · 100% LOOT' };
  }
  if (mode === 'defeat') {
    return { goldEssencePct: 65, gemsMatPct: 60, depthGemsPct: 50, label: 'DEFEAT · PARTIAL RECOVERY' };
  }
  if (mode === 'abort-combat') {
    return { goldEssencePct: 50, gemsMatPct: 50, depthGemsPct: 0, label: 'COMBAT ABORT · -50% PENALTY' };
  }
  return { goldEssencePct: 70, gemsMatPct: 65, depthGemsPct: 0, label: 'FORCED ABORT · LOOT PENALTY' };
}

function scaleMaterialsByPct(
  mats: Record<string, number> | undefined,
  pct: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!mats) return out;
  for (const [id, qty] of Object.entries(mats)) {
    const kept = pct >= 100 ? qty : Math.floor((qty * pct) / 100);
    if (kept > 0) out[id] = kept;
  }
  return out;
}

function buildFinalRunSummary(
  run: TowerRunState,
  victory: boolean,
  mode: ExtractionMode = 'safe',
  defeatCause?: DefeatCauseSummary,
): RunSummary {
  const retention = getExtractionRetention(mode);
  const rawDepthGems = computeExtractionDepthGems(run);
  const depthGems = Math.floor((rawDepthGems * retention.depthGemsPct) / 100);
  const keptGold = Math.floor((run.earnedGold * retention.goldEssencePct) / 100);
  const keptGems = Math.floor((run.earnedGems * retention.gemsMatPct) / 100);
  const keptEssence = Math.floor((run.earnedEssence * retention.goldEssencePct) / 100);
  const keptMats = scaleMaterialsByPct(run.earnedMaterials, retention.gemsMatPct);

  return {
    runSeed: run.runSeed,
    ...(run.dailyDateKey ? { dailyDateKey: run.dailyDateKey } : {}),
    difficulty: run.difficulty ?? 'normal',
    reachedFloor: run.floor,
    floorsCleared: run.floorsCleared ?? 0,
    combatWins: run.combatWins ?? 0,
    squadChibiIds: [run.slots[0].chibiId, run.slots[1].chibiId, run.slots[2].chibiId],
    defeatedBosses: run.defeatedBosses,
    earnedGold: keptGold,
    earnedGems: keptGems + depthGems,
    extractionDepthGems: depthGems,
    earnedEssence: keptEssence,
    earnedArtifactShards: run.earnedArtifactShards,
    earnedMaterials: keptMats,
    encounteredEnemyIds: [...run.encounteredEnemyIds],
    victory,
    extractionMode: mode,
    lootRetentionPct: retention.goldEssencePct,
    ...(defeatCause ? { defeatCause } : {}),
    ...(run.activePacts && run.activePacts.length > 0
      ? {
          activePacts: [...run.activePacts],
          pactLootBonusPct: computePactLootBonusPct(run.activePacts),
        }
      : {}),
  };
}

/**
 * Safe Extraction (100% Resource Retention):
 * Available at Safehouse Rest, Post-Boss Sector Route Fork, Ending/Ascension, and Extraction Beacon Event.
 */
export function safeExtractFromRun(run: TowerRunState): TowerRunState {
  const summary = buildFinalRunSummary(run, run.defeatedBosses > 0 || run.floor >= 10, 'safe');
  return {
    ...run,
    earnedGold: summary.earnedGold,
    earnedGems: summary.earnedGems,
    earnedEssence: summary.earnedEssence,
    earnedMaterials: summary.earnedMaterials,
    phase: 'summary',
    combat: null,
    summary,
  };
}

export function resolveCombatDefeat(run: TowerRunState, combatOverride?: CombatState | null): TowerRunState {
  const combat = combatOverride ?? run.combat;
  const defeatCause: DefeatCauseSummary | undefined = combat
    ? {
        floor: run.floor,
        enemyId: combat.enemy.chibiId,
        enemyName: combat.enemy.name,
        isBoss: Boolean(combat.enemy.isBoss),
        isElite: Boolean(combat.enemy.isElite),
        ...(combat.lastDamageSource ? { sourceLabel: combat.lastDamageSource } : {}),
      }
    : undefined;
  const summary = buildFinalRunSummary(run, false, 'defeat', defeatCause);
  return {
    ...run,
    hp: 0,
    earnedGold: summary.earnedGold,
    earnedGems: summary.earnedGems,
    earnedEssence: summary.earnedEssence,
    earnedMaterials: summary.earnedMaterials,
    phase: 'summary',
    combat: null,
    summary,
  };
}

/**
 * Forced Abort from Menu outside safe points: applies standard resource penalty
 * (50% during combat to prevent rage-abort cheesing defeat; 70% Gold/Essence & 65% Gems/Mats outside combat, 0 Depth Gems).
 */
export function retreatFromRun(run: TowerRunState): TowerRunState {
  const mode: ExtractionMode = run.phase === 'combat' ? 'abort-combat' : 'abort-run';
  const defeatCause: DefeatCauseSummary | undefined =
    run.phase === 'combat' && run.combat
      ? {
          floor: run.floor,
          enemyId: run.combat.enemy.chibiId,
          enemyName: run.combat.enemy.name,
          isBoss: Boolean(run.combat.enemy.isBoss),
          isElite: Boolean(run.combat.enemy.isElite),
          sourceLabel: 'Combat Retreat',
        }
      : undefined;
  const summary = buildFinalRunSummary(run, false, mode, defeatCause);
  return {
    ...run,
    earnedGold: summary.earnedGold,
    earnedGems: summary.earnedGems,
    earnedEssence: summary.earnedEssence,
    earnedMaterials: summary.earnedMaterials,
    phase: 'summary',
    combat: null,
    summary,
  };
}

export function pickRewardBoon(
  run: TowerRunState,
  boonId: string | null,
  rng?: () => number,
  skillIndex?: number,
): TowerRunState {
  if (run.phase !== 'reward') return run;
  let nextGold = run.gold;
  let nextEarnedGold = run.earnedGold;
  let nextStatBonus = run.runStatBonusPct;
  let nextBonusMaxHp = run.runBonusMaxHp ?? 0;
  let nextRunLevel = run.runLevel;
  let nextExpToNext = run.expToNext;
  let nextSkills = run.equippedSkills;
  let nextHp = run.hp;
  let nextMaxHp = run.maxHp;
  let nextCurses = run.curses ?? [];
  let nextBlessings = run.blessings ?? [];
  let nextMaterials = run.earnedMaterials ?? {};
  let msg = '';

  const boon = boonId ? run.rewardBoons.find((b) => b.id === boonId) : null;
  if (boon) {
    if (boon.kind === 'empowerSkill') {
      const idx = boon.skillIndex ?? 0;
      nextSkills = run.equippedSkills.map((sk, i) =>
        i === idx ? { ...sk, runBonusPct: sk.runBonusPct + boon.value } : sk,
      );
      msg = `Empowered skill (+${boon.value}% power)!`;
    } else if (boon.kind === 'skillCd') {
      const idx = boon.skillIndex ?? 0;
      nextSkills = run.equippedSkills.map((sk, i) =>
        i === idx ? { ...sk, cooldownReduction: (sk.cooldownReduction ?? 0) + boon.value } : sk,
      );
      msg = `Tuned ${getSkillById(run.equippedSkills[idx].skillId).name} (-1T Base CD)!`;
    } else if (boon.kind === 'draftSkill' && boon.skillId) {
      const res = applySkillDraftOrUpgrade(run.equippedSkills, boon.skillId, skillIndex ?? boon.skillIndex ?? 0);
      nextSkills = res.nextSkills;
      msg = res.upgraded
        ? `Mastery Upgraded: ${res.skillName} (+3 LV)!`
        : `Skill Swapped → ${res.skillName} (LV.2)!`;
    } else if (boon.kind === 'statBoost' || boon.kind === 'cursePower') {
      nextStatBonus += boon.value;
      msg = `Gained +${boon.value}% All Stats!`;
    } else if (boon.kind === 'goldCache') {
      nextGold += boon.value;
      nextEarnedGold += toMetaGoldReward(boon.value, run.difficulty ?? 'normal');
      msg = `Claimed +${boon.value} Gold!`;
    } else if (boon.kind === 'healPct') {
      const gain = Math.round((nextMaxHp * boon.value) / 100);
      nextHp = Math.min(nextMaxHp, nextHp + gain);
      msg = `Recovered ${gain} HP!`;
    } else if (boon.kind === 'maxHpPct') {
      const hpAdd = Math.max(20, Math.round((nextMaxHp * boon.value) / 100));
      nextBonusMaxHp += hpAdd;
      const prevMax = nextMaxHp;
      nextMaxHp = computeRunMaxHp(run.slots, nextRunLevel, run.relicIds, run.equippedGear, nextStatBonus, nextBonusMaxHp, run.backdropId, run.floor, run.difficulty ?? 'normal');
      nextHp = Math.min(nextMaxHp, nextHp + Math.max(0, nextMaxHp - prevMax));
      msg = `Vessel Reinforced (+${hpAdd} Max HP)!`;
    } else if (boon.kind === 'runLevel') {
      nextRunLevel = Math.min(run.maxLevelCap, nextRunLevel + boon.value);
      nextExpToNext = getExpToNextLevel(nextRunLevel);
      const prevMax = nextMaxHp;
      nextMaxHp = computeRunMaxHp(run.slots, nextRunLevel, run.relicIds, run.equippedGear, nextStatBonus, nextBonusMaxHp, run.backdropId, run.floor, run.difficulty ?? 'normal');
      nextHp = Math.min(nextMaxHp, nextHp + Math.max(0, nextMaxHp - prevMax));
      msg = `Neural Surge! Reached LV.${nextRunLevel}!`;
    } else if (boon.kind === 'blessing' && boon.blessingId) {
      nextBlessings = grantRunBlessing(nextBlessings, boon.blessingId);
      msg = `Activated Blessing: ${getRunBlessingById(boon.blessingId).name}!`;
    } else if (boon.kind === 'purifyCurse') {
      const res = removeOneRunCurse(nextCurses);
      nextCurses = res.next;
      const gain = Math.round((nextMaxHp * boon.value) / 100);
      nextHp = Math.min(nextMaxHp, nextHp + gain);
      msg = res.removed ? `Purified ${getRunCurseById(res.removed).name} & healed +${gain} HP!` : `Healed +${gain} HP!`;
    } else if (boon.kind === 'materialCrate') {
      const sample = getChibiById(getChapterEnemyPool(run.backdropId).enemyIds[0]);
      const matId = getEnemyMaterialIdForTrait(sample.trait);
      nextMaterials = mergeMaterialCounts(nextMaterials, { [matId]: boon.value });
      msg = `Extracted +${boon.value} Forge Materials!`;
    }
  } else {
    nextGold += 25;
    nextEarnedGold += 25;
  }

  const skipFloor = run.pendingCombatMeta?.skipToFloor;
  const updatedRun: TowerRunState = {
    ...run,
    gold: nextGold,
    earnedGold: nextEarnedGold,
    runStatBonusPct: nextStatBonus,
    runBonusMaxHp: nextBonusMaxHp,
    runLevel: nextRunLevel,
    expToNext: nextExpToNext,
    equippedSkills: nextSkills,
    hp: nextHp,
    maxHp: nextMaxHp,
    curses: nextCurses,
    blessings: nextBlessings,
    earnedMaterials: nextMaterials,
    pendingCombatMeta: null,
    lastEventMessage: msg || run.lastEventMessage,
  };

  // Every 120 floors (B120F, B240F, B360F...): trigger Ending Cutscene & Endless Ascension Modifier Picker!
  if (run.floor > 0 && run.floor % ASCENSION_FLOOR_INTERVAL === 0) {
    const ascRng = getFloorRng(updatedRun, 777, rng);
    return {
      ...updatedRun,
      phase: 'ascension',
      pendingLawBeforeRoute: false,
      rewardBoons: [],
      rewardRelicId: null,
      pendingAscensionChoices: pickAscensionChoices(updatedRun.ascensionModifiers ?? [], ascRng),
    };
  }

  // Every 30 floors (B30F, B60F, B90F...): Escalating Permanent Tower Law choice BEFORE the 3 Mirror Glass Route Portals!
  if (run.floor > 0 && run.floor % TOWER_LAW_INTERVAL === 0) {
    const lawRng = getFloorRng(updatedRun, 733, rng);
    return {
      ...updatedRun,
      phase: 'ascension',
      pendingLawBeforeRoute: true,
      rewardBoons: [],
      rewardRelicId: null,
      pendingAscensionChoices: pickAscensionChoices(updatedRun.ascensionModifiers ?? [], lawRng),
    };
  }

  // Every other Boss floor (B10F, B20F, B40F...): open Sector Route Fork so player counter-picks next Biome & Boss!
  if (run.floor > 0 && run.floor % 10 === 0) {
    const routeRng = getFloorRng(updatedRun, 707, rng);
    return {
      ...updatedRun,
      phase: 'route',
      rewardBoons: [],
      rewardRelicId: null,
      pendingRouteChoices: buildSectorRouteChoices(updatedRun, routeRng),
    };
  }

  return advanceToNextFloor(updatedRun, rng, skipFloor && skipFloor > run.floor ? { targetFloor: skipFloor } : undefined);
}

export function chooseSectorRoute(
  run: TowerRunState,
  routeIndex: number,
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'route') return run;
  const routes = run.pendingRouteChoices ?? [];
  const chosen = routes[routeIndex] ?? routes[0];
  if (!chosen) return advanceToNextFloor(run, rng);

  const routeRng = getFloorRng(run, 709 + routeIndex, rng);
  // Stack 1 Sector Anomaly on B11F..B50F, and up to 2 Anomalies on B51F+ or Nightmare for deep-tower tension!
  const anomalies: TowerAnomalyId[] = [chosen.anomalyId];
  if (run.floor + 1 >= 51 || run.difficulty === 'nightmare') {
    const second = pickTowerAnomaly(routeRng, anomalies);
    if (!anomalies.includes(second)) anomalies.push(second);
  }

  const anomalyDef = getTowerAnomalyById(chosen.anomalyId);
  return advanceToNextFloor(
    {
      ...run,
      lastEventMessage: `SECTOR ${run.chapter + 1}: ${chosen.chapterName.toUpperCase()} · ${anomalyDef.name} (${anomalyDef.badge})${
        chosen.rewardBonusPct > 0 ? ` · +${chosen.rewardBonusPct}% LOOT` : ''
      }`,
    },
    rng,
    {
      overrideBackdropId: chosen.backdropId,
      overrideAnomalies: anomalies,
      overrideSectorBonusPct: chosen.rewardBonusPct,
    },
  );
}

export function chooseAscensionModifier(
  run: TowerRunState,
  modId: AscensionModifierId,
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'ascension') return run;
  const def = getAscensionModifierById(modId);
  const nextMods = [...(run.ascensionModifiers ?? []), modId];
  const nextStatBonus = run.runStatBonusPct + (def.playerAllStatsPct ?? 0);
  const nextMaxHp = computeRunMaxHp(
    run.slots,
    run.runLevel,
    run.relicIds,
    run.equippedGear,
    nextStatBonus,
    run.runBonusMaxHp ?? 0,
    run.backdropId,
    run.floor,
    run.difficulty ?? 'normal',
  );

  // Mid-climb Escalating Tower Law (B30F / B60F / B90F): apply Law & immediately open the 3 Mirror Glass Route Portals!
  if (run.pendingLawBeforeRoute) {
    const routeRng = getFloorRng(run, 707, rng);
    const healGain = Math.round(nextMaxHp * 0.35);
    const nextHp = Math.min(nextMaxHp, run.hp + Math.max(healGain, Math.max(0, nextMaxHp - run.maxHp)));
    const withLaw: TowerRunState = {
      ...run,
      ascensionModifiers: nextMods,
      pendingAscensionChoices: [],
      pendingLawBeforeRoute: false,
      runStatBonusPct: nextStatBonus,
      maxHp: nextMaxHp,
      hp: nextHp,
      phase: 'route',
      lastEventMessage: `TOWER LAW SEALED · ${def.name} (${def.boonText})`,
    };
    return {
      ...withLaw,
      pendingRouteChoices: buildSectorRouteChoices(withLaw, routeRng),
    };
  }

  const nextCycle = (run.ascensionCycle ?? 0) + 1;
  return advanceToNextFloor(
    {
      ...run,
      ascensionCycle: nextCycle,
      ascensionModifiers: nextMods,
      pendingAscensionChoices: [],
      pendingLawBeforeRoute: false,
      visitedBackdrops: [],
      endingCutsceneSeen: true,
      runStatBonusPct: nextStatBonus,
      maxHp: nextMaxHp,
      hp: nextMaxHp,
      lastEventMessage: `CYCLE ${nextCycle + 1} ACTIVE · ${def.name} (${def.boonText})`,
    },
    rng,
  );
}

export function claimTowerVictory(run: TowerRunState): TowerRunState {
  const summary = buildFinalRunSummary(run, true, 'safe');
  return {
    ...run,
    earnedGold: summary.earnedGold,
    earnedGems: summary.earnedGems,
    earnedEssence: summary.earnedEssence,
    earnedMaterials: summary.earnedMaterials,
    endingCutsceneSeen: true,
    pendingAscensionChoices: [],
    phase: 'summary',
    combat: null,
    summary,
  };
}

export function rerollShop(run: TowerRunState, rng?: () => number): TowerRunState {
  if (run.phase !== 'shop') return run;
  const cost = run.shopRerollCost ?? applyPriceModifier(run, 35);
  if (run.gold < cost) return run;
  const rRng = getFloorRng(run, 333 + cost, rng);
  const stepIncrease = Math.max(25, Math.round(cost * 0.6));
  return {
    ...run,
    gold: run.gold - cost,
    shopItems: buildShopItems(run, rRng),
    shopRerollCost: cost + stepIncrease,
    lastEventMessage: `Merchant restocked inventory (-${cost} Gold).`,
  };
}

export function buyShopItem(run: TowerRunState, itemId: string, skillIndex = 0): TowerRunState {
  if (run.phase !== 'shop') return run;
  const idx = run.shopItems.findIndex((i) => i.id === itemId);
  if (idx === -1) return run;
  const item = run.shopItems[idx];
  if (item.sold || run.gold < item.cost) return run;

  const nextItems = run.shopItems.map((it, i) => (i === idx ? { ...it, sold: true } : it));
  let nextRelics = run.relicIds;
  let nextOffers = run.pendingRelicOffers ?? [];
  let nextHp = run.hp;
  let nextMaxHp = run.maxHp;
  let nextStatBonus = run.runStatBonusPct;
  let nextSkills = run.equippedSkills;
  let nextCurses = run.curses ?? [];
  let nextBlessings = run.blessings ?? [];
  let nextRunLevel = run.runLevel;
  let nextExpToNext = run.expToNext;

  if (item.kind === 'relic' && item.refId) {
    if (run.relicIds.length < MAX_ACTIVE_RELICS) {
      nextRelics = [...run.relicIds, item.refId];
      nextMaxHp = computeRunMaxHp(
        run.slots,
        nextRunLevel,
        nextRelics,
        run.equippedGear,
        nextStatBonus,
        run.runBonusMaxHp ?? 0,
        run.backdropId,
        run.floor,
        run.difficulty ?? 'normal',
      );
      nextHp = Math.min(nextMaxHp, nextHp + Math.max(0, nextMaxHp - run.maxHp));
    } else {
      nextOffers = queueRelicOffer(nextOffers, item.refId);
    }
  } else if (item.kind === 'heal') {
    const mult = hasRunCurse(run, 'dampened-mend') ? 0.75 : 1;
    nextHp = Math.min(nextMaxHp, nextHp + Math.round(nextMaxHp * 0.35 * mult));
  } else if (item.kind === 'statBoost') {
    nextStatBonus += item.value ?? 12;
  } else if (item.kind === 'empowerSkill') {
    const safeIdx = Math.max(0, Math.min(run.equippedSkills.length - 1, skillIndex));
    nextSkills = run.equippedSkills.map((sk, i) =>
      i === safeIdx ? { ...sk, runBonusPct: sk.runBonusPct + (item.value ?? 25) } : sk,
    );
  } else if (item.kind === 'skillCd') {
    const safeIdx = Math.max(0, Math.min(run.equippedSkills.length - 1, skillIndex));
    nextSkills = run.equippedSkills.map((sk, i) =>
      i === safeIdx ? { ...sk, cooldownReduction: (sk.cooldownReduction ?? 0) + 1 } : sk,
    );
  } else if (item.kind === 'draftSkill' && item.skillId) {
    nextSkills = applySkillDraftOrUpgrade(run.equippedSkills, item.skillId, skillIndex).nextSkills;
  } else if (item.kind === 'purifyCurse') {
    nextCurses = removeOneRunCurse(nextCurses).next;
  } else if (item.kind === 'blessing' && item.blessingId) {
    nextBlessings = grantRunBlessing(nextBlessings, item.blessingId);
  } else if (item.kind === 'levelUp') {
    nextRunLevel = Math.min(run.maxLevelCap, nextRunLevel + (item.value ?? 2));
    nextExpToNext = getExpToNextLevel(nextRunLevel);
    const prevMax = nextMaxHp;
    nextMaxHp = computeRunMaxHp(
      run.slots,
      nextRunLevel,
      nextRelics,
      run.equippedGear,
      nextStatBonus,
      run.runBonusMaxHp ?? 0,
      run.backdropId,
      run.floor,
      run.difficulty ?? 'normal',
    );
    nextHp = Math.min(nextMaxHp, nextHp + Math.max(0, nextMaxHp - prevMax));
  }

  return {
    ...run,
    gold: run.gold - item.cost,
    relicIds: nextRelics,
    pendingRelicOffers: nextOffers,
    hp: nextHp,
    maxHp: nextMaxHp,
    runLevel: nextRunLevel,
    expToNext: nextExpToNext,
    runStatBonusPct: nextStatBonus,
    equippedSkills: nextSkills,
    curses: nextCurses,
    blessings: nextBlessings,
    shopItems: nextItems,
  };
}

export function leaveShop(run: TowerRunState, rng?: () => number): TowerRunState {
  if (run.phase !== 'shop') return run;
  return advanceToNextFloor(run, rng);
}

export function resolveRestAction(
  run: TowerRunState,
  action: 'heal' | 'deepRest' | 'temper' | 'overclock' | 'purify' | 'extract',
  skillIndex?: number,
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'rest') return run;
  if (action === 'extract') {
    return safeExtractFromRun(run);
  }
  const rRng = getFloorRng(run, 606, rng);
  let nextHp = run.hp;
  let nextStatBonus = run.runStatBonusPct;
  let nextSkills = run.equippedSkills;
  let nextCurses = run.curses ?? [];
  let msg = '';
  const healMult =
    (hasRunCurse(run, 'dampened-mend') ? 0.75 : 1) *
    (hasRunPact(run, 'blood-tax') ? 0.65 : 1) *
    (hasRunAnomaly(run, 'blood-seal-law') ? 0.6 : 1);
  const ambushAlert = hasRunAnomaly(run, 'ambush-alert');

  if (action === 'heal') {
    const basePct = ambushAlert ? 0.55 : 0.35;
    const gain = Math.round(run.maxHp * basePct * healMult);
    nextHp = Math.min(run.maxHp, run.hp + gain);
    if (ambushAlert && rRng() < 0.3) {
      const ambushId = pickEnemyId(run.floor, false, rRng, undefined, run.backdropId);
      return launchSpecialCombat({ ...run, hp: nextHp }, {
        enemyId: ambushId,
        isBoss: false,
        isElite: false,
        isAmbush: true,
        rewardBonusPct: 60,
        message: 'SAFEHOUSE AMBUSH! Healed first, but enemies breached the perimeter!',
        rng: rRng,
      });
    }
    msg = `Rested and recovered ${nextHp - run.hp} HP.`;
  } else if (action === 'deepRest') {
    const gain = Math.round(run.maxHp * 0.7 * healMult);
    nextHp = Math.min(run.maxHp, run.hp + gain);
    const ambushChance = ambushAlert ? 0.45 : 0.25;
    if (rRng() < ambushChance) {
      const ambushId = pickEnemyId(run.floor, false, rRng, undefined, run.backdropId);
      return launchSpecialCombat({ ...run, hp: nextHp }, {
        enemyId: ambushId,
        isBoss: false,
        isElite: true,
        isAmbush: true,
        rewardBonusPct: 80,
        message: 'DEEP REST AMBUSH! Woke up healed (+70% HP), fight for a bonus Relic!',
        rng: rRng,
      });
    }
    msg = `Deep Slumber succeeded! Restored ${nextHp - run.hp} HP peacefully.`;
  } else if (action === 'temper') {
    nextStatBonus += 12;
    msg = 'Tempered Gear: +12% All Stats for this run!';
  } else if (action === 'overclock' && run.equippedSkills.length > 0) {
    const idx =
      skillIndex !== undefined && run.equippedSkills[skillIndex] ? skillIndex : 0;
    nextSkills = run.equippedSkills.map((sk, i) =>
      i === idx ? { ...sk, runBonusPct: sk.runBonusPct + 30 } : sk,
    );
    msg = `Overclocked ${getSkillById(run.equippedSkills[idx].skillId).name} (+30% power)!`;
  } else if (action === 'purify') {
    const res = removeOneRunCurse(nextCurses);
    nextCurses = res.next;
    const gain = Math.round(run.maxHp * 0.15 * healMult);
    nextHp = Math.min(run.maxHp, run.hp + gain);
    msg = res.removed
      ? `Purified ${getRunCurseById(res.removed).name} & restored +${nextHp - run.hp} HP.`
      : `Meditated safely (+${nextHp - run.hp} HP).`;
  }

  return advanceToNextFloor(
    {
      ...run,
      hp: nextHp,
      runStatBonusPct: nextStatBonus,
      equippedSkills: nextSkills,
      curses: nextCurses,
      lastEventMessage: msg,
    },
    rng,
  );
}

export function resolveEventChoice(
  run: TowerRunState,
  optionIndex: number,
  rng?: () => number,
): TowerRunState {
  if (run.phase !== 'event' || !run.activeEventId) return run;
  const ev = getEventById(run.activeEventId);
  const opt = ev.options[optionIndex];
  if (!opt) return run;
  const evRng = getFloorRng(run, 404 + optionIndex, rng);

  let hp = run.hp;
  let maxHp = run.maxHp;
  let gold = run.gold;
  let earnedGold = run.earnedGold;
  let earnedGems = run.earnedGems;
  let relicIds = run.relicIds;
  let pendingRelicOffers = [...(run.pendingRelicOffers ?? [])];
  let runStatBonusPct = run.runStatBonusPct;
  let runBonusMaxHp = run.runBonusMaxHp ?? 0;
  let runLevel = run.runLevel;
  let expToNext = run.expToNext;
  let equippedSkills = run.equippedSkills;
  let curses = run.curses ?? [];
  let blessings = run.blessings ?? [];
  let msg = opt.label;

  const out = opt.outcome;
  if (out.kind === 'triggerAmbush') {
    const enemyId = pickEnemyId(run.floor, false, evRng, undefined, run.backdropId);
    return launchSpecialCombat(run, {
      enemyId,
      isBoss: false,
      isElite: Boolean(out.isElite),
      isAmbush: true,
      rewardBonusPct: out.rewardBonusPct,
      bonusGems: out.bonusGems,
      message: `${ev.title.toUpperCase()} AMBUSH! Win for +${out.rewardBonusPct}% Gold${out.bonusGems ? ` & +${out.bonusGems} Gems` : ''}!`,
      rng: evRng,
    });
  }

  if (out.kind === 'openPortal') {
    return enterPortal(run, out.portalColor, evRng);
  }

  if (out.kind === 'safeExtract') {
    return safeExtractFromRun(run);
  }

  if (out.kind === 'healPct') {
    const mult = hasRunCurse(run, 'dampened-mend') ? 0.75 : 1;
    const gain = Math.round((maxHp * out.pct * mult) / 100);
    hp = Math.min(maxHp, hp + gain);
    msg = `Recovered ${gain} HP.`;
  } else if (out.kind === 'gainGold') {
    const scaledG = scaleEventGold(out.gold, run.floor);
    gold += scaledG;
    earnedGold += toMetaGoldReward(scaledG, run.difficulty ?? 'normal');
    msg = `Gained ${scaledG} Gold.`;
  } else if (out.kind === 'tradeHpForGold') {
    const scaledG = scaleEventGold(out.gold, run.floor);
    hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    gold += scaledG;
    earnedGold += toMetaGoldReward(scaledG, run.difficulty ?? 'normal');
    msg = `Braved the trap for ${scaledG} Gold!`;
  } else if (out.kind === 'tradeHpForRelic') {
    hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    const relic = pickRandomRelic([...relicIds, ...pendingRelicOffers], evRng, false);
    if (relic) {
      pendingRelicOffers = queueRelicOffer(pendingRelicOffers, relic.id);
      msg = `Found Relic: ${relic.name}!`;
    } else {
      const fbGold = scaleEventGold(60, run.floor);
      gold += fbGold;
      earnedGold += toMetaGoldReward(fbGold, run.difficulty ?? 'normal');
      msg = `No relics left — gained ${fbGold} Gold!`;
    }
  } else if (out.kind === 'boostAllStats') {
    if (out.hpCostPct) hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    runStatBonusPct += out.pct;
    msg = `All Stats boosted by +${out.pct}%!`;
  } else if (out.kind === 'empowerSkill') {
    if (out.hpCostPct) hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    if (equippedSkills.length > 0) {
      const idx = Math.floor(evRng() * equippedSkills.length);
      equippedSkills = equippedSkills.map((sk, i) =>
        i === idx ? { ...sk, runBonusPct: sk.runBonusPct + out.bonusPct } : sk,
      );
      msg = `Empowered ${getSkillById(equippedSkills[idx].skillId).name} (+${out.bonusPct}%)!`;
    }
  } else if (out.kind === 'gainMaxHp') {
    if (out.hpCostPct) hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    const gainAmt = scaleEventMaxHp(out.amount, maxHp);
    runBonusMaxHp += gainAmt;
    const prevMaxHp = maxHp;
    maxHp = computeRunMaxHp(run.slots, runLevel, relicIds, run.equippedGear, runStatBonusPct, runBonusMaxHp, run.backdropId, run.floor, run.difficulty ?? 'normal');
    hp = Math.min(maxHp, hp + Math.max(0, maxHp - prevMaxHp));
    msg = `Max HP increased by +${gainAmt}!`;
  } else if (out.kind === 'gamble') {
    const won = evRng() < out.winChance;
    if (won) {
      const parts: string[] = [];
      if (out.winGold) {
        const scaledG = scaleEventGold(out.winGold, run.floor);
        gold += scaledG;
        earnedGold += toMetaGoldReward(scaledG, run.difficulty ?? 'normal');
        parts.push(`+${scaledG}G`);
      }
      if (out.winGems) {
        earnedGems += out.winGems;
        parts.push(`+${out.winGems} Gems`);
      }
      if (out.winStatsPct) {
        runStatBonusPct += out.winStatsPct;
        parts.push(`+${out.winStatsPct}% Stats`);
      }
      if (out.winRelic) {
        const relic = pickRandomRelic([...relicIds, ...pendingRelicOffers], evRng, false);
        if (relic) {
          pendingRelicOffers = queueRelicOffer(pendingRelicOffers, relic.id);
          parts.push(`Found ${relic.name}`);
        }
      }
      msg = `JACKPOT! Won ${parts.join(' · ')}!`;
    } else {
      hp = Math.max(1, hp - Math.round((maxHp * out.loseHpPct) / 100));
      let curseTxt = '';
      if (out.loseCurse) {
        const cid = pickRandomCurse(curses, evRng);
        curses = addRunCurse(curses, cid);
        curseTxt = ` & Corrupted (${getRunCurseById(cid).name})`;
      }
      msg = `BUST! Lost ${out.loseHpPct}% HP${curseTxt}.`;
    }
  } else if (out.kind === 'grantBlessing') {
    if (out.hpCostPct) hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    if (out.goldCost && gold >= out.goldCost) gold -= out.goldCost;
    blessings = grantRunBlessing(blessings, out.blessingId);
    msg = `Overclock Blessing active: ${getRunBlessingById(out.blessingId).name}!`;
  } else if (out.kind === 'inflictCurseForJackpot') {
    const cid = out.curseId ?? pickRandomCurse(curses, evRng);
    curses = addRunCurse(curses, cid);
    const parts: string[] = [];
    if (out.gold) {
      const scaledG = scaleEventGold(out.gold, run.floor);
      gold += scaledG;
      earnedGold += toMetaGoldReward(scaledG, run.difficulty ?? 'normal');
      parts.push(`+${scaledG}G`);
    }
    if (out.gems) {
      earnedGems += out.gems;
      parts.push(`+${out.gems} Gems`);
    }
    if (out.statsPct) {
      runStatBonusPct += out.statsPct;
      parts.push(`+${out.statsPct}% Stats`);
    }
    if (out.levelUp) {
      runLevel = Math.min(run.maxLevelCap, runLevel + out.levelUp);
      expToNext = getExpToNextLevel(runLevel);
      parts.push(`LV.${runLevel}`);
    }
    if (out.relic) {
      const relic = pickRandomRelic([...relicIds, ...pendingRelicOffers], evRng, false);
      if (relic) {
        pendingRelicOffers = queueRelicOffer(pendingRelicOffers, relic.id);
        parts.push(`Found ${relic.name}`);
      }
    }
    const prevMax = maxHp;
    maxHp = computeRunMaxHp(run.slots, runLevel, relicIds, run.equippedGear, runStatBonusPct, runBonusMaxHp, run.backdropId, run.floor, run.difficulty ?? 'normal');
    hp = Math.min(maxHp, hp + Math.max(0, maxHp - prevMax));
    msg = `Pact Sealed (${getRunCurseById(cid).name}) → ${parts.join(' · ')}!`;
  } else if (out.kind === 'purifyCurse') {
    const res = removeOneRunCurse(curses);
    curses = res.next;
    const gain = out.healPct ? Math.round((maxHp * out.healPct) / 100) : 0;
    hp = Math.min(maxHp, hp + gain);
    msg = res.removed
      ? `Purified ${getRunCurseById(res.removed).name}${gain > 0 ? ` & +${gain} HP` : ''}!`
      : `Purifier restored +${gain} HP!`;
  } else if (out.kind === 'transmuteRelic') {
    const nonBossIdx = relicIds.findIndex((id) => !getRelicById(id).bossOnly);
    if (nonBossIdx >= 0) {
      const sacrificed = relicIds[nonBossIdx];
      const remaining = relicIds.filter((_, i) => i !== nonBossIdx);
      const newRelic = pickRandomRelic([...remaining, sacrificed], evRng, evRng() < 0.5) ?? pickRandomRelic(remaining, evRng, false);
      relicIds = newRelic ? [...remaining, newRelic.id] : remaining;
      const prevMax = maxHp;
      maxHp = computeRunMaxHp(run.slots, runLevel, relicIds, run.equippedGear, runStatBonusPct, runBonusMaxHp, run.backdropId, run.floor, run.difficulty ?? 'normal');
      hp = Math.max(1, Math.min(maxHp, hp + Math.max(0, maxHp - prevMax)));
      msg = newRelic ? `Transmuted ${getRelicById(sacrificed).name} → ${newRelic.name}!` : 'Transmutation complete.';
    } else {
      const fbGold = scaleEventGold(out.fallbackGold, run.floor);
      gold += fbGold;
      earnedGold += toMetaGoldReward(fbGold, run.difficulty ?? 'normal');
      msg = `No tradeable Relic — received +${fbGold} Gold!`;
    }
  } else if (out.kind === 'levelBoost') {
    if (out.hpCostPct) hp = Math.max(1, hp - Math.round((maxHp * out.hpCostPct) / 100));
    runLevel = Math.min(run.maxLevelCap, runLevel + out.levels);
    expToNext = getExpToNextLevel(runLevel);
    const prevMax = maxHp;
    maxHp = computeRunMaxHp(run.slots, runLevel, relicIds, run.equippedGear, runStatBonusPct, runBonusMaxHp, run.backdropId, run.floor, run.difficulty ?? 'normal');
    hp = Math.min(maxHp, hp + Math.max(0, maxHp - prevMax));
    msg = `Training complete! Run Level → LV.${runLevel}!`;
  }

  return advanceToNextFloor(
    {
      ...run,
      hp,
      maxHp,
      gold,
      earnedGold,
      earnedGems,
      relicIds,
      pendingRelicOffers,
      runLevel,
      expToNext,
      runStatBonusPct,
      runBonusMaxHp,
      equippedSkills,
      curses,
      blessings,
      lastEventMessage: msg,
    },
    rng,
  );
}

export type RunSaveLoadStatus = 'ok' | 'none' | 'recovered_backup' | 'newer_version' | 'corrupted';

export interface RunSaveLoadResult {
  run: TowerRunState | null;
  recoveredFromBackup: boolean;
  status: RunSaveLoadStatus;
  detectedVersion?: number;
  canOverwrite: boolean;
}

type ParseTowerRunOutcome =
  | { ok: true; run: TowerRunState }
  | { ok: false; reason: 'newer_version' | 'corrupted'; detectedVersion?: number };

export function serializeTowerRun(run: TowerRunState): string {
  return JSON.stringify({ version: RUN_SAVE_VERSION, run });
}

function migrateTowerRunV1ToV2(raw: Partial<TowerRunState>): Partial<TowerRunState> {
  const floor = Math.max(1, Math.floor(Number(raw.floor) || 1));
  const runLevel = Math.max(1, Math.floor(Number(raw.runLevel) || 1));
  const backdropId = typeof raw.backdropId === 'string' && raw.backdropId ? raw.backdropId : getChapterBackdropId(floor);
  return {
    ...raw,
    floor,
    chapter: Math.max(1, Math.floor(Number(raw.chapter) || Math.ceil(floor / 10))),
    backdropId,
    difficulty: raw.difficulty === 'nightmare' ? 'nightmare' : 'normal',
    startingFloor: Math.max(1, Math.floor(Number(raw.startingFloor) || 1)),
    floorsCleared: Math.max(0, Math.floor(Number(raw.floorsCleared) || Math.max(0, floor - 1))),
    combatWins: Math.max(0, Math.floor(Number(raw.combatWins) || 0)),
    ascensionCycle: Math.max(0, Math.floor(Number(raw.ascensionCycle) || 0)),
    ascensionModifiers: Array.isArray(raw.ascensionModifiers) ? raw.ascensionModifiers : [],
    activePacts: Array.isArray(raw.activePacts) ? raw.activePacts : [],
    activeAnomalies: Array.isArray(raw.activeAnomalies) ? raw.activeAnomalies : [],
    prevFloorKinds: Array.isArray(raw.prevFloorKinds) ? raw.prevFloorKinds : [],
    curses: Array.isArray(raw.curses) ? raw.curses : [],
    blessings: Array.isArray(raw.blessings) ? raw.blessings : [],
    visitedBackdrops: Array.isArray(raw.visitedBackdrops) && raw.visitedBackdrops.length > 0 ? raw.visitedBackdrops : [backdropId],
    pendingRouteChoices: Array.isArray(raw.pendingRouteChoices) ? raw.pendingRouteChoices : [],
    shrineUsedServices: Array.isArray(raw.shrineUsedServices) ? raw.shrineUsedServices : [],
    pendingRelicOffers: Array.isArray(raw.pendingRelicOffers) ? raw.pendingRelicOffers : [],
    runLevel,
    maxLevelCap: Math.max(runLevel, Math.floor(Number(raw.maxLevelCap) || 50)),
    exp: Math.max(0, Math.floor(Number(raw.exp) || 0)),
    expToNext: Math.max(1, Math.floor(Number(raw.expToNext) || getExpToNextLevel(runLevel))),
    encounteredEnemyIds: Array.isArray(raw.encounteredEnemyIds) ? raw.encounteredEnemyIds : [],
    roomChoices: Array.isArray(raw.roomChoices) ? raw.roomChoices : [],
    rewardBoons: Array.isArray(raw.rewardBoons) ? raw.rewardBoons : [],
    rewardRelicId: raw.rewardRelicId ?? null,
    shopItems: Array.isArray(raw.shopItems) ? raw.shopItems : [],
    activeEventId: raw.activeEventId ?? null,
    lastEventMessage: raw.lastEventMessage ?? null,
    summary: null,
  };
}

function parseTowerRunStrict(rawJson: string): ParseTowerRunOutcome {
  try {
    const parsed = JSON.parse(rawJson) as { version?: unknown; run?: Partial<TowerRunState> };
    if (!parsed || typeof parsed !== 'object') return { ok: false, reason: 'corrupted' };
    let ver = Math.floor(Number(parsed.version));
    if (!Number.isFinite(ver) || ver < 1) {
      return { ok: false, reason: 'corrupted' };
    }
    if (ver > RUN_SAVE_VERSION) {
      return { ok: false, reason: 'newer_version', detectedVersion: ver };
    }
    let r = parsed.run;
    if (!r || typeof r !== 'object') return { ok: false, reason: 'corrupted' };
    while (ver < RUN_SAVE_VERSION) {
      if (ver === 1) {
        r = migrateTowerRunV1ToV2(r);
      }
      ver += 1;
    }
    if (r.phase === 'summary' || !r.phase) return { ok: false, reason: 'corrupted' };
    if (!Array.isArray(r.slots) || r.slots.length !== 3) return { ok: false, reason: 'corrupted' };
    if (!Array.isArray(r.equippedSkills) || r.equippedSkills.length === 0) return { ok: false, reason: 'corrupted' };
    if (typeof r.floor !== 'number' || r.floor < 1) return { ok: false, reason: 'corrupted' };

    const sanitizeSlot = (slot: EquippedChibiSlot): EquippedChibiSlot => {
      getChibiById(slot.chibiId);
      let inheritedPassiveId: string | null = null;
      if (typeof slot.inheritedPassiveId === 'string') {
        try {
          getPassiveById(slot.inheritedPassiveId);
          inheritedPassiveId = slot.inheritedPassiveId;
        } catch {
          inheritedPassiveId = null;
        }
      }
      return {
        ...slot,
        inheritedPassiveId,
      };
    };

    const sanitizedSlots = [
      sanitizeSlot(r.slots[0]),
      sanitizeSlot(r.slots[1]),
      sanitizeSlot(r.slots[2]),
    ] as [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot];
    for (const sk of r.equippedSkills) {
      getSkillById(sk.skillId);
    }
    const equippedGear = Array.isArray(r.equippedGear)
      ? r.equippedGear.filter((it) => {
          try {
            getEquipmentById(it.defId);
            return true;
          } catch {
            return false;
          }
        })
      : [];
    const relicIds = Array.isArray(r.relicIds)
      ? r.relicIds.filter((rid): rid is string => {
          if (typeof rid !== 'string') return false;
          try {
            getRelicById(rid);
            return true;
          } catch {
            return false;
          }
        })
      : [];

    const pendingRelicOffers = Array.isArray(r.pendingRelicOffers)
      ? r.pendingRelicOffers.filter((rid): rid is string => {
          if (typeof rid !== 'string') return false;
          try {
            getRelicById(rid);
            return true;
          } catch {
            return false;
          }
        })
      : [];

    let sanitizedCombat = r.combat ?? null;
    if (r.phase === 'combat') {
      if (!r.combat || r.combat.outcome !== 'ongoing') {
        return { ok: false, reason: 'corrupted' };
      }
      if (!r.combat.enemy || typeof r.combat.enemy.chibiId !== 'string') {
        return { ok: false, reason: 'corrupted' };
      }
      getChibiById(r.combat.enemy.chibiId);
      if (!Array.isArray(r.combat.slots) || r.combat.slots.length !== 3) {
        return { ok: false, reason: 'corrupted' };
      }
      sanitizedCombat = {
        ...r.combat,
        slots: [
          sanitizeSlot(r.combat.slots[0]),
          sanitizeSlot(r.combat.slots[1]),
          sanitizeSlot(r.combat.slots[2]),
        ],
      };
    }

    return {
      ok: true,
      run: {
        ...(r as TowerRunState),
        slots: sanitizedSlots,
        combat: sanitizedCombat,
        equippedGear,
        relicIds,
        pendingRelicOffers,
        curses: Array.isArray(r.curses) ? r.curses : [],
        blessings: Array.isArray(r.blessings) ? r.blessings : [],
        activePacts: Array.isArray(r.activePacts) ? r.activePacts : [],
        prevFloorKinds: Array.isArray(r.prevFloorKinds) ? r.prevFloorKinds : [],
        activeAnomalies: Array.isArray(r.activeAnomalies) ? r.activeAnomalies : [],
        visitedBackdrops: Array.isArray(r.visitedBackdrops) ? r.visitedBackdrops : [r.backdropId ?? 'ruins'],
        pendingRouteChoices: Array.isArray(r.pendingRouteChoices) ? r.pendingRouteChoices : [],
        shrineUsedServices: Array.isArray(r.shrineUsedServices) ? r.shrineUsedServices : [],
        runStatBonusPct: Math.max(0, Number(r.runStatBonusPct) || 0),
        runBonusMaxHp: Math.max(0, Number(r.runBonusMaxHp) || 0),
        earnedArtifactShards: Math.max(0, Number(r.earnedArtifactShards) || 0),
        lastBossArtifactShards: Math.max(0, Number(r.lastBossArtifactShards) || 0),
      },
    };
  } catch {
    return { ok: false, reason: 'corrupted' };
  }
}

export function loadTowerRun(rawJson: string | null): TowerRunState | null {
  if (!rawJson) return null;
  const parsed = parseTowerRunStrict(rawJson);
  return parsed.ok ? parsed.run : null;
}

export function loadTowerRunSafe(
  primaryRaw: string | null,
  backupRaw: string | null = null,
): RunSaveLoadResult {
  if (!primaryRaw && !backupRaw) {
    return { run: null, recoveredFromBackup: false, status: 'none', canOverwrite: true };
  }

  if (primaryRaw) {
    const primary = parseTowerRunStrict(primaryRaw);
    if (primary.ok) {
      return { run: primary.run, recoveredFromBackup: false, status: 'ok', canOverwrite: true };
    }
    if (primary.reason === 'newer_version') {
      return {
        run: null,
        recoveredFromBackup: false,
        status: 'newer_version',
        detectedVersion: primary.detectedVersion,
        canOverwrite: false,
      };
    }
  }

  if (backupRaw) {
    const backup = parseTowerRunStrict(backupRaw);
    if (backup.ok) {
      return { run: backup.run, recoveredFromBackup: true, status: 'recovered_backup', canOverwrite: true };
    }
    if (backup.reason === 'newer_version') {
      return {
        run: null,
        recoveredFromBackup: false,
        status: 'newer_version',
        detectedVersion: backup.detectedVersion,
        canOverwrite: false,
      };
    }
  }

  return { run: null, recoveredFromBackup: false, status: 'corrupted', canOverwrite: true };
}
