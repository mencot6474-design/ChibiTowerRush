import {
  SKILL_CATALOG,
  STARTER_SKILL_IDS,
  getPassiveById,
  getSkillById,
  getSkillLevelUpCost,
  getSkillsByRarity,
} from './AbilityCatalog';
import {
  CHIBI_CATALOG,
  STARTER_CHIBI_IDS,
  computeChibiStats,
  getChibiById,
  getChibisByRarity,
} from './ChibiCatalog';
import { computeTeamStats } from './CombatEngine';
import {
  EQUIPMENT_CATALOG,
  STARTER_EQUIPMENT_DEF_IDS,
  buildAllEquipmentModifiers,
  computeCombatPowerFromStats,
  computeEquipmentPower,
  getEquipmentById,
  getEquipmentByRarity,
  getEquipmentEnhanceCost,
  getEquipmentSalvageValue,
} from './EquipmentCatalog';
import { RELIC_CATALOG, getRelicById } from './RelicCatalog';
import {
  META_SHOP_MATERIAL_GEM_PRICE,
  getMaterialById,
  getSixStarRecipe,
  mergeMaterialCounts,
} from './MaterialCatalog';
import {
  EQUIPMENT_SLOTS,
  type CombatSkillSlot,
  type CoreStats,
  type DailyMissionId,
  type DailyMissionState,
  type EquipGachaPullResult,
  type EquipmentSlot,
  type EquippedChibiSlot,
  type GachaBannerKind,
  type GachaPullResult,
  type LoadoutPreset,
  type LoginClaimResult,
  type LoginRewardDef,
  type MetaSaveState,
  type OwnedChibiState,
  type OwnedEquipmentItem,
  type OwnedSkillState,
  type RarityTier,
  type RunSummary,
  type SkillGachaPullResult,
  type TutorialStage,
} from './GameTypes';

export const META_SAVE_VERSION = 3;
export const META_STORAGE_KEY = 'chibi_tower_rush_meta_v1';
export const META_BACKUP_STORAGE_KEY = 'chibi_tower_rush_meta_v1_bak';
export const META_CORRUPT_QUARANTINE_KEY = 'chibi_tower_rush_meta_v1_corrupt_bak';

export type MetaSaveLoadStatus = 'ok' | 'new' | 'recovered_backup' | 'newer_version' | 'corrupted';

export interface MetaSaveLoadResult {
  save: MetaSaveState;
  status: MetaSaveLoadStatus;
  detectedVersion?: number;
  canOverwrite: boolean;
}

export const MAX_EQUIPMENT_CAPACITY = 170;

export const STANDARD_PULL_GOLD = 600;
export const PREMIUM_PULL_GEMS = 150;
export const SPECIAL_PULL_GOLD = 750;
export const PREMIUM_PITY_THRESHOLD = 25;

export const EQUIP_PULL_GOLD = 500;
export const EQUIP_PULL_GEMS = 120;
export const EQUIP_PITY_THRESHOLD = 25;

export const SKILL_PULL_GOLD = 500;
export const SKILL_PULL_GEMS = 120;
export const SKILL_PITY_THRESHOLD = 25;

export const SOUL_INHERIT_GOLD_COST = 400;
export const SOUL_INHERIT_ESSENCE_COST = 40;
export const ARTIFACT_FORGE_SHARD_COST = 10;

/**
 * Progressive Artifact Forge cost: starts at 10 shards (~5 Bosses) and increases +5 per unlocked Artifact
 * (total 1,375 shards across all 22 Artifacts) so Artifact progression stays meaningful for weeks.
 */
export function getArtifactForgeCost(unlockedCount: number): number {
  return ARTIFACT_FORGE_SHARD_COST + Math.max(0, Math.floor(unlockedCount)) * 5;
}

export function createDefaultSlotEnhances(): Record<EquipmentSlot, number> {
  return { weapon: 0, helm: 0, accessory: 0, armor: 0, wings: 0, core: 0 };
}

export function getSlotEnhance(
  save: Pick<MetaSaveState, 'slotEnhances'>,
  slot: EquipmentSlot,
): number {
  return Math.max(0, Math.min(100, Math.floor(Number(save.slotEnhances?.[slot]) || 0)));
}

export function resolveEquipmentWithSlotEnhance(
  save: Pick<MetaSaveState, 'slotEnhances'>,
  item: OwnedEquipmentItem,
): OwnedEquipmentItem {
  const def = getEquipmentById(item.defId);
  const slotEnh = getSlotEnhance(save, def.slot);
  return {
    ...item,
    enhance: slotEnh,
    level: Math.max(item.level, 1 + slotEnh),
  };
}

export function getSoulInheritCost(donorRarity: RarityTier): { gold: number; essence: number } {
  if (donorRarity >= 6) return { gold: 1500, essence: 150 };
  if (donorRarity >= 4) return { gold: 800, essence: 80 };
  return { gold: SOUL_INHERIT_GOLD_COST, essence: SOUL_INHERIT_ESSENCE_COST };
}

export const SECTOR_GEM_MILESTONES: readonly { floor: number; gems: number }[] = [
  { floor: 10, gems: 60 },
  { floor: 20, gems: 80 },
  { floor: 30, gems: 100 },
  { floor: 40, gems: 120 },
  { floor: 50, gems: 150 },
  { floor: 60, gems: 160 },
  { floor: 70, gems: 180 },
  { floor: 80, gems: 200 },
  { floor: 90, gems: 220 },
  { floor: 100, gems: 260 },
  { floor: 110, gems: 280 },
  { floor: 120, gems: 350 },
];

export const CHIBI_MASTERY_MILESTONES: readonly { floor: number; gems: number }[] = [
  { floor: 10, gems: 20 },
  { floor: 30, gems: 40 },
  { floor: 60, gems: 75 },
  { floor: 100, gems: 120 },
];

let equipUidSeq = 1;
function makeEquipUid(prefix = 'eq'): string {
  equipUidSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${equipUidSeq}`;
}

export function getAwakenCost(
  currentStars: number,
  rarity: RarityTier = 1,
): { shards: number; gold: number; essence: number } {
  const step = Math.max(0, Math.min(3, Math.floor(currentStars) - 1));
  const shardCurve =
    rarity >= 5 ? [1, 1, 1, 2] : rarity === 4 ? [1, 1, 2, 2] : [1, 2, 3, 4];
  const baseGoldCurve = [300, 700, 1400, 2500];
  const baseEssenceCurve = [25, 60, 120, 220];
  const mult = rarity >= 5 ? 1.6 : rarity === 4 ? 1.3 : 1;
  return {
    shards: shardCurve[step],
    gold: Math.round(baseGoldCurve[step] * mult),
    essence: Math.round(baseEssenceCurve[step] * mult),
  };
}

function createStarterEquipment(): {
  inventory: OwnedEquipmentItem[];
  equippedGear: Partial<Record<EquipmentSlot, string | null>>;
} {
  const inventory: OwnedEquipmentItem[] = [];
  const equippedGear: Partial<Record<EquipmentSlot, string | null>> = {};
  STARTER_EQUIPMENT_DEF_IDS.forEach((defId, idx) => {
    const def = getEquipmentById(defId);
    const uid = `starter-eq-${idx + 1}`;
    inventory.push({ uid, defId, level: 1, enhance: 0 });
    equippedGear[def.slot] = uid;
  });
  return { inventory, equippedGear };
}

function createStarterSkills(): {
  ownedSkills: Record<string, OwnedSkillState>;
  equippedSkills: [string | null, string | null, string | null, string | null];
} {
  const ownedSkills: Record<string, OwnedSkillState> = {};
  for (const sid of STARTER_SKILL_IDS) {
    ownedSkills[sid] = { skillId: sid, level: 1, copies: 0 };
  }
  return {
    ownedSkills,
    equippedSkills: [...STARTER_SKILL_IDS] as [string | null, string | null, string | null, string | null],
  };
}

function sanitizeTeamIds(
  rawTeam: unknown,
  owned: Record<string, OwnedChibiState>,
  fallbackTeam: readonly string[] = STARTER_CHIBI_IDS,
): [string, string, string] {
  const validTeam = Array.isArray(rawTeam)
    ? rawTeam.filter((id): id is string => typeof id === 'string' && Boolean(owned[id]))
    : [];
  const dedupTeam: string[] = [];
  for (const id of [...validTeam, ...fallbackTeam, ...STARTER_CHIBI_IDS, ...Object.keys(owned)]) {
    if (owned[id] && !dedupTeam.includes(id)) dedupTeam.push(id);
    if (dedupTeam.length === 3) break;
  }
  return [dedupTeam[0], dedupTeam[1], dedupTeam[2]];
}

function clonePreset(p: LoadoutPreset): LoadoutPreset {
  return {
    teamIds: [...p.teamIds] as [string, string, string],
    artifactId: p.artifactId ?? null,
    gear: { ...p.gear },
    skills: [...p.skills] as [string | null, string | null, string | null, string | null],
  };
}

export function createInitialMetaSave(): MetaSaveState {
  const owned: Record<string, OwnedChibiState> = {};
  for (const id of STARTER_CHIBI_IDS) {
    owned[id] = {
      chibiId: id,
      stars: 1,
      shards: 0,
      inheritedPassiveId: null,
    };
  }
  const starterGear = createStarterEquipment();
  const starterSkills = createStarterSkills();
  const basePreset: LoadoutPreset = {
    teamIds: [...STARTER_CHIBI_IDS] as [string, string, string],
    artifactId: null,
    gear: starterGear.equippedGear,
    skills: starterSkills.equippedSkills,
  };

  return {
    version: META_SAVE_VERSION,
    gold: 0,
    gems: 0,
    essence: 40,
    artifactShards: 0,
    materials: {},
    unlockedArtifactIds: [],
    equippedArtifactId: null,
    bestFloor: 0,
    nightmareUnlocked: false,
    nightmareBestFloor: 0,
    claimedFloorMilestones: [],
    claimedNightmareMilestones: [],
    lastDailyDateKey: null,
    dailyBestFloor: 0,
    loginDaysClaimed: 0,
    lastLoginClaimDateKey: null,
    tutorialStage: 'prologue_story',
    tutorialRewardClaimed: false,
    seenLobbyTips: [],
    totalRuns: 0,
    premiumPity: 0,
    equipPity: 0,
    skillPity: 0,
    owned,
    teamIds: [...STARTER_CHIBI_IDS] as [string, string, string],
    equipmentInventory: starterGear.inventory,
    slotEnhances: createDefaultSlotEnhances(),
    ownedSkills: starterSkills.ownedSkills,
    activePresetIndex: 0,
    presets: [clonePreset(basePreset), clonePreset(basePreset), clonePreset(basePreset)],
    specialGachaPool: [],
    specialGachaPullsLeft: 0,
  };
}

export function serializeMetaSave(save: MetaSaveState): string {
  return JSON.stringify(save);
}

type ParseMetaSaveOutcome =
  | { ok: true; save: MetaSaveState }
  | { ok: false; reason: 'newer_version' | 'corrupted'; detectedVersion?: number };

function parseMetaSaveStrict(rawJson: string): ParseMetaSaveOutcome {
  try {
    const parsed = JSON.parse(rawJson) as Partial<MetaSaveState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.owned || !Array.isArray(parsed.teamIds)) {
      return { ok: false, reason: 'corrupted' };
    }
    const ver = Number(parsed.version ?? 1);
    if (!Number.isFinite(ver) || ver < 1) {
      return { ok: false, reason: 'corrupted' };
    }
    if (ver > META_SAVE_VERSION) {
      return { ok: false, reason: 'newer_version', detectedVersion: ver };
    }

    const base = createInitialMetaSave();
    const owned: Record<string, OwnedChibiState> = { ...base.owned };
    for (const [id, entry] of Object.entries(parsed.owned)) {
      try {
        getChibiById(id);
        if (entry && typeof entry === 'object') {
          let validInheritedPassiveId: string | null = null;
          if (typeof entry.inheritedPassiveId === 'string') {
            try {
              getPassiveById(entry.inheritedPassiveId);
              validInheritedPassiveId = entry.inheritedPassiveId;
            } catch {
              validInheritedPassiveId = null;
            }
          }
          owned[id] = {
            chibiId: id,
            stars: Math.max(1, Math.min(7, Number(entry.stars) || 1)),
            shards: Math.max(0, Number(entry.shards) || 0),
            inheritedPassiveId: validInheritedPassiveId,
            ...(typeof entry.bestFloor === 'number' && entry.bestFloor > 0
              ? { bestFloor: Math.floor(entry.bestFloor) }
              : {}),
            ...(Array.isArray(entry.claimedMilestones)
              ? {
                  claimedMilestones: Array.from(
                    new Set(
                      entry.claimedMilestones
                        .map((n) => Math.floor(Number(n)))
                        .filter((n) => Number.isFinite(n) && n > 0),
                    ),
                  ),
                }
              : {}),
          };
        }
      } catch {
        // Ignore unknown IDs from stale saves
      }
    }

    const dedupTeam = sanitizeTeamIds(parsed.teamIds, owned);

    const unlockedArtifactIds = Array.isArray(parsed.unlockedArtifactIds)
      ? Array.from(
          new Set(
            parsed.unlockedArtifactIds.filter((id): id is string => {
              if (typeof id !== 'string') return false;
              try {
                getRelicById(id);
                return true;
              } catch {
                return false;
              }
            }),
          ),
        )
      : [];

    const equippedArtifactId =
      typeof parsed.equippedArtifactId === 'string' && unlockedArtifactIds.includes(parsed.equippedArtifactId)
        ? parsed.equippedArtifactId
        : null;

    // Migrate / validate equipment inventory
    let equipmentInventory: OwnedEquipmentItem[] = [];
    if (Array.isArray(parsed.equipmentInventory) && parsed.equipmentInventory.length > 0) {
      const seenUid = new Set<string>();
      for (const item of parsed.equipmentInventory) {
        if (!item || typeof item !== 'object' || typeof item.uid !== 'string' || typeof item.defId !== 'string') continue;
        if (seenUid.has(item.uid)) continue;
        try {
          getEquipmentById(item.defId);
          seenUid.add(item.uid);
          equipmentInventory.push({
            uid: item.uid,
            defId: item.defId,
            level: Math.max(1, Math.floor(Number(item.level) || 1)),
            enhance: Math.max(0, Math.min(100, Math.floor(Number(item.enhance) || 0))),
          });
        } catch {
          // Skip invalid item def
        }
      }
    }
    if (equipmentInventory.length === 0) {
      equipmentInventory = base.equipmentInventory;
    }
    const validEquipUids = new Set(equipmentInventory.map((i) => i.uid));

    // Migrate / validate per-slot Equipment Enhances (Option A: Slot Enhance)
    const slotEnhances = createDefaultSlotEnhances();
    if (parsed.slotEnhances && typeof parsed.slotEnhances === 'object') {
      for (const slot of EQUIPMENT_SLOTS) {
        const rawVal = Number(parsed.slotEnhances[slot]);
        if (Number.isFinite(rawVal) && rawVal > 0) {
          slotEnhances[slot] = Math.max(0, Math.min(100, Math.floor(rawVal)));
        }
      }
    } else {
      // Seamless migration from legacy item-based saves: preserve each slot's highest item enhance
      for (const item of equipmentInventory) {
        if (item.enhance > 0) {
          const sl = getEquipmentById(item.defId).slot;
          if (item.enhance > slotEnhances[sl]) {
            slotEnhances[sl] = Math.min(100, item.enhance);
          }
        }
      }
    }

    // Migrate / validate owned skills
    const ownedSkills: Record<string, OwnedSkillState> = { ...base.ownedSkills };
    if (parsed.ownedSkills && typeof parsed.ownedSkills === 'object') {
      for (const [sid, entry] of Object.entries(parsed.ownedSkills)) {
        try {
          getSkillById(sid);
          if (entry && typeof entry === 'object') {
            ownedSkills[sid] = {
              skillId: sid,
              level: Math.max(1, Math.min(20, Math.floor(Number(entry.level) || 1))),
              copies: Math.max(0, Math.floor(Number(entry.copies) || 0)),
            };
          }
        } catch {
          // Skip invalid skill
        }
      }
    }

    // Migrate / validate 3 presets
    const sanitizePreset = (raw: Partial<LoadoutPreset> | undefined): LoadoutPreset => {
      const teamIds =
        Array.isArray(raw?.teamIds) && raw.teamIds.length > 0
          ? sanitizeTeamIds(raw.teamIds, owned, dedupTeam)
          : ([dedupTeam[0], dedupTeam[1], dedupTeam[2]] as [string, string, string]);

      const artifactId =
        raw && 'artifactId' in raw
          ? typeof raw.artifactId === 'string' && unlockedArtifactIds.includes(raw.artifactId)
            ? raw.artifactId
            : null
          : equippedArtifactId;

      const gear: Partial<Record<EquipmentSlot, string | null>> = {};
      if (raw?.gear && typeof raw.gear === 'object') {
        for (const slot of EQUIPMENT_SLOTS) {
          const uid = raw.gear[slot];
          if (typeof uid === 'string' && validEquipUids.has(uid)) {
            const item = equipmentInventory.find((e) => e.uid === uid);
            if (item && getEquipmentById(item.defId).slot === slot) {
              gear[slot] = uid;
            }
          }
        }
      } else {
        Object.assign(gear, base.presets[0].gear);
      }

      const rawSkills = Array.isArray(raw?.skills) ? raw.skills : base.presets[0].skills;
      const skills: [string | null, string | null, string | null, string | null] = [null, null, null, null];
      const usedSkills = new Set<string>();
      for (let i = 0; i < 4; i++) {
        const sid = rawSkills[i];
        if (typeof sid === 'string' && ownedSkills[sid] && !usedSkills.has(sid)) {
          skills[i] = sid;
          usedSkills.add(sid);
        }
      }
      if (usedSkills.size === 0) {
        return {
          teamIds,
          artifactId,
          gear,
          skills: [...STARTER_SKILL_IDS] as [string | null, string | null, string | null, string | null],
        };
      }
      return { teamIds, artifactId, gear, skills };
    };

    const rawPresets = Array.isArray(parsed.presets) ? parsed.presets : [];
    const presets: [LoadoutPreset, LoadoutPreset, LoadoutPreset] = [
      sanitizePreset(rawPresets[0]),
      sanitizePreset(rawPresets[1]),
      sanitizePreset(rawPresets[2]),
    ];

    const rawPresetIdx = Number(parsed.activePresetIndex);
    const activePresetIndex: 0 | 1 | 2 = rawPresetIdx === 1 ? 1 : rawPresetIdx === 2 ? 2 : 0;
    const syncedActivePreset = presets[activePresetIndex];

    const materials: Record<string, number> = {};
    if (parsed.materials && typeof parsed.materials === 'object') {
      for (const [mid, qty] of Object.entries(parsed.materials)) {
        try {
          getMaterialById(mid);
          const n = Math.max(0, Math.floor(Number(qty) || 0));
          if (n > 0) materials[mid] = n;
        } catch {
          // Skip unknown material IDs
        }
      }
    }

    const bestFloor = Math.max(0, Number(parsed.bestFloor) || 0);
    const totalRuns = Math.max(0, Number(parsed.totalRuns) || 0);
    const validTutorialStages: ReadonlySet<string> = new Set([
      'prologue_video',
      'prologue_story',
      'combat_skill',
      'combat_combo',
      'combat_switch',
      'combat_endturn',
      'picker_sector',
      'reward_popup',
      'lobby_gacha',
      'done',
    ]);
    const isVeteranLegacySave = parsed.tutorialStage === undefined && (totalRuns > 0 || bestFloor > 0);
    const rawTutorialStage =
      parsed.tutorialStage === 'prologue_video' ? 'prologue_story' : parsed.tutorialStage;
    const tutorialStage: TutorialStage = isVeteranLegacySave
      ? 'done'
      : typeof rawTutorialStage === 'string' && validTutorialStages.has(rawTutorialStage)
        ? (rawTutorialStage as TutorialStage)
        : 'prologue_story';
    const tutorialRewardClaimed = Boolean(parsed.tutorialRewardClaimed || isVeteranLegacySave);
    const seenLobbyTips = Array.isArray(parsed.seenLobbyTips)
      ? Array.from(new Set(parsed.seenLobbyTips.filter((t): t is string => typeof t === 'string')))
      : [];
    return {
      ok: true,
      save: {
        version: META_SAVE_VERSION,
        gold: Math.max(0, Number(parsed.gold) || 0),
        gems: Math.max(0, Number(parsed.gems) || 0),
        essence: Math.max(0, Number(parsed.essence) || 0),
        artifactShards: Math.max(0, Math.floor(Number(parsed.artifactShards) || 0)),
        materials,
        unlockedArtifactIds,
        equippedArtifactId: syncedActivePreset.artifactId,
        bestFloor,
        nightmareUnlocked: Boolean(parsed.nightmareUnlocked || bestFloor >= 120),
        nightmareBestFloor: Math.max(0, Math.floor(Number(parsed.nightmareBestFloor) || 0)),
        claimedFloorMilestones: Array.isArray(parsed.claimedFloorMilestones)
          ? Array.from(
              new Set(
                parsed.claimedFloorMilestones
                  .map((n) => Math.floor(Number(n)))
                  .filter((n) => Number.isFinite(n) && n > 0),
              ),
            )
          : [],
        claimedNightmareMilestones: Array.isArray(parsed.claimedNightmareMilestones)
          ? Array.from(
              new Set(
                parsed.claimedNightmareMilestones
                  .map((n) => Math.floor(Number(n)))
                  .filter((n) => Number.isFinite(n) && n > 0),
              ),
            )
          : [],
        claimedCodexMilestones: Array.isArray(parsed.claimedCodexMilestones)
          ? Array.from(
              new Set(parsed.claimedCodexMilestones.filter((id): id is string => typeof id === 'string')),
            )
          : [],
        dailyMissions:
          parsed.dailyMissions &&
          typeof parsed.dailyMissions === 'object' &&
          typeof (parsed.dailyMissions as DailyMissionState).dateKey === 'string'
            ? {
                dateKey: (parsed.dailyMissions as DailyMissionState).dateKey,
                progress:
                  (parsed.dailyMissions as DailyMissionState).progress &&
                  typeof (parsed.dailyMissions as DailyMissionState).progress === 'object'
                    ? { ...(parsed.dailyMissions as DailyMissionState).progress }
                    : {},
                claimed: Array.isArray((parsed.dailyMissions as DailyMissionState).claimed)
                  ? (parsed.dailyMissions as DailyMissionState).claimed.filter(
                      (id): id is DailyMissionId =>
                        id === 'clear_floors' ||
                        id === 'defeat_boss' ||
                        id === 'combat_actions' ||
                        id === 'upgrade_or_summon',
                    )
                  : [],
              }
            : undefined,
        lastDailyDateKey: typeof parsed.lastDailyDateKey === 'string' ? parsed.lastDailyDateKey : null,
        dailyBestFloor: Math.max(0, Math.floor(Number(parsed.dailyBestFloor) || 0)),
        totalRuns,
        premiumPity: Math.max(0, Number(parsed.premiumPity) || 0),
        equipPity: Math.max(0, Number(parsed.equipPity) || 0),
        skillPity: Math.max(0, Number(parsed.skillPity) || 0),
        owned,
        teamIds: [...syncedActivePreset.teamIds] as [string, string, string],
        equipmentInventory,
        slotEnhances,
        ownedSkills,
        activePresetIndex,
        presets,
        specialGachaPool: Array.isArray(parsed.specialGachaPool)
          ? parsed.specialGachaPool.filter((id): id is string => typeof id === 'string')
          : [],
        specialGachaPullsLeft: Math.max(0, Number(parsed.specialGachaPullsLeft) || 0),
        loginDaysClaimed: Math.max(0, Math.min(7, Math.floor(Number(parsed.loginDaysClaimed) || 0))),
        lastLoginClaimDateKey:
          typeof parsed.lastLoginClaimDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastLoginClaimDateKey)
            ? parsed.lastLoginClaimDateKey
            : null,
        tutorialStage,
        tutorialRewardClaimed,
        seenLobbyTips,
      },
    };
  } catch {
    return { ok: false, reason: 'corrupted' };
  }
}

export function loadMetaSaveSafe(
  primaryRaw: string | null,
  backupRaw: string | null = null,
): MetaSaveLoadResult {
  if (!primaryRaw && !backupRaw) {
    return { save: createInitialMetaSave(), status: 'new', canOverwrite: true };
  }

  if (primaryRaw) {
    const primary = parseMetaSaveStrict(primaryRaw);
    if (primary.ok) {
      return { save: primary.save, status: 'ok', canOverwrite: true };
    }
    if (primary.reason === 'newer_version') {
      return {
        save: createInitialMetaSave(),
        status: 'newer_version',
        detectedVersion: primary.detectedVersion,
        canOverwrite: false,
      };
    }
  }

  if (backupRaw) {
    const backup = parseMetaSaveStrict(backupRaw);
    if (backup.ok) {
      return { save: backup.save, status: 'recovered_backup', canOverwrite: true };
    }
    if (backup.reason === 'newer_version') {
      return {
        save: createInitialMetaSave(),
        status: 'newer_version',
        detectedVersion: backup.detectedVersion,
        canOverwrite: false,
      };
    }
  }

  return { save: createInitialMetaSave(), status: 'corrupted', canOverwrite: true };
}

export function loadMetaSave(rawJson: string | null): MetaSaveState {
  return loadMetaSaveSafe(rawJson).save;
}

export function getActivePreset(save: MetaSaveState): LoadoutPreset {
  return save.presets[save.activePresetIndex];
}

export function getEquippedGearItems(save: MetaSaveState): OwnedEquipmentItem[] {
  const preset = getActivePreset(save);
  const byUid = new Map(save.equipmentInventory.map((i) => [i.uid, i]));
  const items: OwnedEquipmentItem[] = [];
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = preset.gear[slot];
    if (uid) {
      const found = byUid.get(uid);
      if (found) items.push(resolveEquipmentWithSlotEnhance(save, found));
    }
  }
  return items;
}

export function getEquippedGearBySlot(save: MetaSaveState, slot: EquipmentSlot): OwnedEquipmentItem | null {
  const uid = getActivePreset(save).gear[slot];
  if (!uid) return null;
  const found = save.equipmentInventory.find((i) => i.uid === uid);
  return found ? resolveEquipmentWithSlotEnhance(save, found) : null;
}

export function getEquippedCombatSkills(save: MetaSaveState): CombatSkillSlot[] {
  const preset = getActivePreset(save);
  const result: CombatSkillSlot[] = [];
  for (const sid of preset.skills) {
    if (!sid) continue;
    const owned = save.ownedSkills[sid];
    if (!owned) continue;
    result.push({
      skillId: sid,
      level: owned.level,
      currentCooldown: 0,
      runBonusPct: 0,
    });
  }
  if (result.length === 0) {
    return STARTER_SKILL_IDS.map((skillId) => ({
      skillId,
      level: save.ownedSkills[skillId]?.level ?? 1,
      currentCooldown: 0,
      runBonusPct: 0,
    }));
  }
  return result;
}

export function computeMetaTeamStats(save: MetaSaveState): CoreStats {
  const slots = buildEquippedSlots(save);
  const gearModifiers = buildAllEquipmentModifiers(getEquippedGearItems(save));
  const relicIds = save.equippedArtifactId ? [save.equippedArtifactId] : [];
  // Single source of truth with CombatEngine (includes Lead passives, Echo Inherit, Squad Resonance, Gear & Artifact)
  return computeTeamStats(slots, 0, 1, relicIds, 'ruins', gearModifiers, 0, 0);
}

export function computeMetaCombatPower(save: MetaSaveState): number {
  const stats = computeMetaTeamStats(save);
  const skillLevelsSum = getEquippedCombatSkills(save).reduce((acc, s) => acc + s.level, 0);
  return computeCombatPowerFromStats(stats, skillLevelsSum);
}

function updateActivePreset(save: MetaSaveState, updater: (p: LoadoutPreset) => LoadoutPreset): MetaSaveState {
  const nextPresets: [LoadoutPreset, LoadoutPreset, LoadoutPreset] = [
    save.presets[0],
    save.presets[1],
    save.presets[2],
  ];
  nextPresets[save.activePresetIndex] = updater(clonePreset(save.presets[save.activePresetIndex]));
  return { ...save, presets: nextPresets };
}

export function setActivePreset(save: MetaSaveState, index: 0 | 1 | 2): MetaSaveState {
  if (save.activePresetIndex === index) return save;
  const target = save.presets[index];
  return {
    ...save,
    activePresetIndex: index,
    teamIds: [...target.teamIds] as [string, string, string],
    equippedArtifactId: target.artifactId ?? null,
  };
}

export function equipGearItem(save: MetaSaveState, itemUid: string): MetaSaveState {
  const item = save.equipmentInventory.find((i) => i.uid === itemUid);
  if (!item) return save;
  const def = getEquipmentById(item.defId);
  return updateActivePreset(save, (p) => ({
    ...p,
    gear: { ...p.gear, [def.slot]: item.uid },
  }));
}

export function unequipGearSlot(save: MetaSaveState, slot: EquipmentSlot): MetaSaveState {
  return updateActivePreset(save, (p) => ({
    ...p,
    gear: { ...p.gear, [slot]: null },
  }));
}

export function enhanceGearSlot(save: MetaSaveState, slot: EquipmentSlot): MetaSaveState {
  const currentEnh = getSlotEnhance(save, slot);
  if (currentEnh >= 100) return save;
  const cost = getEquipmentEnhanceCost(currentEnh, 1);
  if (save.gold < cost.gold || save.essence < cost.essence) return save;

  const nextSlotEnhances: Record<EquipmentSlot, number> = {
    ...createDefaultSlotEnhances(),
    ...save.slotEnhances,
    [slot]: currentEnh + 1,
  };
  return {
    ...save,
    gold: save.gold - cost.gold,
    essence: save.essence - cost.essence,
    slotEnhances: nextSlotEnhances,
  };
}

export function enhanceGearItem(save: MetaSaveState, itemUid: string): MetaSaveState {
  const item = save.equipmentInventory.find((i) => i.uid === itemUid);
  if (!item) return save;
  const def = getEquipmentById(item.defId);
  return enhanceGearSlot(save, def.slot);
}

export function salvageGearItem(save: MetaSaveState, itemUid: string): MetaSaveState {
  const item = save.equipmentInventory.find((i) => i.uid === itemUid);
  if (!item) return save;
  // Prevent salvaging if equipped in active preset
  const activeGear = Object.values(getActivePreset(save).gear);
  if (activeGear.includes(itemUid)) return save;

  const value = getEquipmentSalvageValue(item);
  const nextInventory = save.equipmentInventory.filter((i) => i.uid !== itemUid);
  const nextPresets = save.presets.map((p) => {
    const nextGear = { ...p.gear };
    for (const slot of EQUIPMENT_SLOTS) {
      if (nextGear[slot] === itemUid) nextGear[slot] = null;
    }
    return { ...p, gear: nextGear };
  }) as [LoadoutPreset, LoadoutPreset, LoadoutPreset];

  return {
    ...save,
    gold: save.gold + value.gold,
    essence: save.essence + value.essence,
    equipmentInventory: nextInventory,
    presets: nextPresets,
  };
}

export function autoEquipBestGear(save: MetaSaveState): MetaSaveState {
  const bestBySlot: Partial<Record<EquipmentSlot, string | null>> = {};
  for (const slot of EQUIPMENT_SLOTS) {
    const candidates = save.equipmentInventory
      .filter((it) => getEquipmentById(it.defId).slot === slot)
      .sort(
        (a, b) =>
          computeEquipmentPower(resolveEquipmentWithSlotEnhance(save, b)) -
          computeEquipmentPower(resolveEquipmentWithSlotEnhance(save, a)),
      );
    bestBySlot[slot] = candidates[0]?.uid ?? null;
  }
  return updateActivePreset(save, (p) => ({
    ...p,
    gear: bestBySlot,
  }));
}

export function autoEquipBestTeam(save: MetaSaveState): MetaSaveState {
  const ranked = Object.values(save.owned)
    .sort((a, b) => {
      const defA = getChibiById(a.chibiId);
      const defB = getChibiById(b.chibiId);
      const statsA = computeChibiStats(defA, a.stars, 1);
      const statsB = computeChibiStats(defB, b.stars, 1);
      const scoreA = defA.rarity * 10000 + a.stars * 1200 + statsA.maxHp * 0.4 + statsA.str + statsA.agi + statsA.int;
      const scoreB = defB.rarity * 10000 + b.stars * 1200 + statsB.maxHp * 0.4 + statsB.str + statsB.agi + statsB.int;
      return scoreB - scoreA;
    })
    .map((o) => o.chibiId);

  const nextTeam = sanitizeTeamIds(ranked.slice(0, 3), save.owned, save.teamIds);
  const withPreset = updateActivePreset(save, (p) => ({
    ...p,
    teamIds: nextTeam,
  }));
  return {
    ...withPreset,
    teamIds: nextTeam,
  };
}

export function equipSkillSlot(
  save: MetaSaveState,
  slotIndex: 0 | 1 | 2 | 3,
  skillId: string,
): MetaSaveState {
  if (!save.ownedSkills[skillId]) return save;
  return updateActivePreset(save, (p) => {
    const nextSkills = [...p.skills] as [string | null, string | null, string | null, string | null];
    const existingIdx = nextSkills.indexOf(skillId);
    if (existingIdx === slotIndex) return p;
    if (existingIdx !== -1) {
      const prev = nextSkills[slotIndex];
      nextSkills[slotIndex] = skillId;
      nextSkills[existingIdx] = prev;
    } else {
      nextSkills[slotIndex] = skillId;
    }
    return { ...p, skills: nextSkills };
  });
}

export function unequipSkillSlot(save: MetaSaveState, slotIndex: 0 | 1 | 2 | 3): MetaSaveState {
  const current = getActivePreset(save).skills;
  const filledCount = current.filter(Boolean).length;
  if (filledCount <= 1) return save;
  return updateActivePreset(save, (p) => {
    const nextSkills = [...p.skills] as [string | null, string | null, string | null, string | null];
    nextSkills[slotIndex] = null;
    return { ...p, skills: nextSkills };
  });
}

export function levelUpSkill(save: MetaSaveState, skillId: string): MetaSaveState {
  const owned = save.ownedSkills[skillId];
  if (!owned || owned.level >= 20) return save;
  const cost = getSkillLevelUpCost(owned.level);
  if (owned.copies < cost.copies || save.gold < cost.gold) return save;

  return {
    ...save,
    gold: save.gold - cost.gold,
    ownedSkills: {
      ...save.ownedSkills,
      [skillId]: {
        ...owned,
        level: owned.level + 1,
        copies: owned.copies - cost.copies,
      },
    },
  };
}

export function autoEquipBestSkills(save: MetaSaveState): MetaSaveState {
  const sorted = Object.values(save.ownedSkills).sort((a, b) => {
    const da = getSkillById(a.skillId);
    const db = getSkillById(b.skillId);
    return db.rarity - da.rarity || b.level - a.level || da.name.localeCompare(db.name);
  });
  const nextSkills: [string | null, string | null, string | null, string | null] = [
    sorted[0]?.skillId ?? null,
    sorted[1]?.skillId ?? null,
    sorted[2]?.skillId ?? null,
    sorted[3]?.skillId ?? null,
  ];
  return updateActivePreset(save, (p) => ({
    ...p,
    skills: nextSkills,
  }));
}

export function buildEquippedSlots(save: MetaSaveState): [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] {
  return save.teamIds.map((chibiId) => {
    const owned = save.owned[chibiId] ?? { chibiId, stars: 1, shards: 0, inheritedPassiveId: null };
    return {
      chibiId,
      stars: owned.stars,
      inheritedPassiveId: owned.inheritedPassiveId,
    };
  }) as [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot];
}

export interface RunMilestoneGemPreview {
  firstClearGems: number;
  firstClearFloors: number[];
  chibiMasteryGems: number;
  chibiMasteryCount: number;
  chibiAwardsById: Record<string, number[]>;
}

/**
 * Computes newly unlocked First-Clear Sector Milestones (Normal & Nightmare x2)
 * and Per-Chibi Mastery Milestones (B10F/B30F/B60F/B100F) without mutating save.
 * Anti-exploit: when floorsCleared/combatWins are tracked, requires at least 1 real clear/win.
 */
export function previewRunMilestoneGems(
  save: MetaSaveState,
  summary: RunSummary,
): RunMilestoneGemPreview {
  const hasProgressTracking = summary.floorsCleared !== undefined || summary.combatWins !== undefined;
  const madeRealProgress =
    !hasProgressTracking ||
    (summary.combatWins ?? 0) >= 1 ||
    (summary.floorsCleared ?? 0) >= 1 ||
    summary.defeatedBosses >= 1;

  if (!madeRealProgress) {
    return {
      firstClearGems: 0,
      firstClearFloors: [],
      chibiMasteryGems: 0,
      chibiMasteryCount: 0,
      chibiAwardsById: {},
    };
  }

  const isNightmare = summary.difficulty === 'nightmare';
  const claimedSet = new Set<number>(
    isNightmare ? (save.claimedNightmareMilestones ?? []) : (save.claimedFloorMilestones ?? []),
  );
  const firstClearFloors: number[] = [];
  let firstClearGems = 0;
  for (const m of SECTOR_GEM_MILESTONES) {
    if (summary.reachedFloor >= m.floor && !claimedSet.has(m.floor)) {
      firstClearFloors.push(m.floor);
      firstClearGems += m.gems * (isNightmare ? 2 : 1);
    }
  }

  const chibiAwardsById: Record<string, number[]> = {};
  let chibiMasteryGems = 0;
  let chibiMasteryCount = 0;
  const uniqueSquad = Array.from(new Set(summary.squadChibiIds ?? []));
  for (const chibiId of uniqueSquad) {
    const ownedEntry = save.owned[chibiId];
    if (!ownedEntry) continue;
    const claimed = new Set<number>(ownedEntry.claimedMilestones ?? []);
    const newlyClaimed: number[] = [];
    for (const m of CHIBI_MASTERY_MILESTONES) {
      if (summary.reachedFloor >= m.floor && !claimed.has(m.floor)) {
        newlyClaimed.push(m.floor);
        chibiMasteryGems += m.gems;
        chibiMasteryCount += 1;
      }
    }
    if (newlyClaimed.length > 0) {
      chibiAwardsById[chibiId] = newlyClaimed;
    }
  }

  return {
    firstClearGems,
    firstClearFloors,
    chibiMasteryGems,
    chibiMasteryCount,
    chibiAwardsById,
  };
}

export function applyRunCompletion(
  save: MetaSaveState,
  summary: RunSummary,
  _legacyFinalRunGold?: number,
): MetaSaveState {
  const validEncountered = summary.encounteredEnemyIds.filter((id) => {
    try {
      return getChibiById(id).rarity <= 5;
    } catch {
      return false;
    }
  });

  const specialPool =
    validEncountered.length > 0
      ? validEncountered
      : CHIBI_CATALOG.filter((c) => c.rarity <= 3)
          .slice(0, 6)
          .map((c) => c.id);

  // Lobby Gold is strictly decoupled from in-run spending: all Gold earned during the run is added to Lobby balance.
  const nextGold = save.gold + Math.max(0, Math.floor(summary.earnedGold));

  const milestonePreview = previewRunMilestoneGems(save, summary);
  const isNightmare = summary.difficulty === 'nightmare';
  const nextClaimedNormal = isNightmare
    ? [...(save.claimedFloorMilestones ?? [])]
    : Array.from(new Set([...(save.claimedFloorMilestones ?? []), ...milestonePreview.firstClearFloors]));
  const nextClaimedNightmare = isNightmare
    ? Array.from(new Set([...(save.claimedNightmareMilestones ?? []), ...milestonePreview.firstClearFloors]))
    : [...(save.claimedNightmareMilestones ?? [])];

  // Update per-Chibi bestFloor & claimed mastery milestones (requires real progress to prevent checkpoint-abort exploit)
  const hasProgressTracking = summary.floorsCleared !== undefined || summary.combatWins !== undefined;
  const madeRealProgress =
    !hasProgressTracking ||
    (summary.combatWins ?? 0) >= 1 ||
    (summary.floorsCleared ?? 0) >= 1 ||
    summary.defeatedBosses >= 1;
  const nextOwned: Record<string, OwnedChibiState> = { ...save.owned };
  if (madeRealProgress && summary.squadChibiIds) {
    for (const chibiId of Array.from(new Set(summary.squadChibiIds))) {
      const cur = nextOwned[chibiId];
      if (!cur) continue;
      const awarded = milestonePreview.chibiAwardsById[chibiId] ?? [];
      nextOwned[chibiId] = {
        ...cur,
        bestFloor: Math.max(cur.bestFloor ?? 0, summary.reachedFloor),
        claimedMilestones: Array.from(new Set([...(cur.claimedMilestones ?? []), ...awarded])),
      };
    }
  }

  const dailyKey = summary.dailyDateKey;
  const nextLastDailyDateKey = dailyKey ?? save.lastDailyDateKey ?? null;
  const nextDailyBestFloor = dailyKey
    ? save.lastDailyDateKey === dailyKey
      ? Math.max(save.dailyBestFloor ?? 0, summary.reachedFloor)
      : summary.reachedFloor
    : (save.dailyBestFloor ?? 0);

  const nextBestFloor =
    summary.difficulty === 'nightmare'
      ? save.bestFloor
      : Math.max(save.bestFloor, summary.reachedFloor);
  const nightmareUnlocked = Boolean(save.nightmareUnlocked || nextBestFloor >= 120);
  const nextNightmareBestFloor =
    summary.difficulty === 'nightmare'
      ? Math.max(save.nightmareBestFloor ?? 0, summary.reachedFloor)
      : (save.nightmareBestFloor ?? 0);

  return {
    ...save,
    gold: nextGold,
    gems:
      save.gems +
      Math.max(0, Math.floor(summary.earnedGems)) +
      milestonePreview.firstClearGems +
      milestonePreview.chibiMasteryGems,
    essence: save.essence + Math.max(0, Math.floor(summary.earnedEssence)),
    artifactShards: save.artifactShards + Math.max(0, Math.floor(summary.earnedArtifactShards ?? 0)),
    materials: mergeMaterialCounts(save.materials, summary.earnedMaterials),
    owned: nextOwned,
    bestFloor: nextBestFloor,
    nightmareUnlocked,
    nightmareBestFloor: nextNightmareBestFloor,
    claimedFloorMilestones: nextClaimedNormal,
    claimedNightmareMilestones: nextClaimedNightmare,
    lastDailyDateKey: nextLastDailyDateKey,
    dailyBestFloor: nextDailyBestFloor,
    totalRuns: save.totalRuns + 1,
    specialGachaPool: madeRealProgress ? specialPool : save.specialGachaPool,
    specialGachaPullsLeft: madeRealProgress
      ? Math.min(5, Math.max(2, Math.floor(summary.reachedFloor / 3) + 2))
      : save.specialGachaPullsLeft,
  };
}

function rollRarity(banner: GachaBannerKind, pity: number, rng: () => number): RarityTier {
  const r = rng();
  if (banner === 'premium') {
    if (pity >= PREMIUM_PITY_THRESHOLD - 1) return r < 0.35 ? 5 : 4;
    if (r < 0.08) return 5;
    if (r < 0.28) return 4;
    if (r < 0.65) return 3;
    return 2;
  }
  if (banner === 'special') {
    if (r < 0.02) return 5;
    if (r < 0.12) return 4;
    if (r < 0.40) return 3;
    if (r < 0.75) return 2;
    return 1;
  }
  if (r < 0.03) return 4;
  if (r < 0.18) return 3;
  if (r < 0.58) return 2;
  return 1;
}

function rollEquipOrSkillRarity(currency: 'gold' | 'gems', pity: number, pityThreshold: number, rng: () => number): RarityTier {
  const r = rng();
  if (currency === 'gems') {
    if (pity >= pityThreshold - 1) return r < 0.35 ? 5 : 4;
    if (r < 0.09) return 5;
    if (r < 0.30) return 4;
    if (r < 0.68) return 3;
    return 2;
  }
  if (r < 0.04) return 4;
  if (r < 0.20) return 3;
  if (r < 0.58) return 2;
  return 1;
}

export function pullEquipmentGacha(
  save: MetaSaveState,
  currency: 'gold' | 'gems',
  count: 1 | 10,
  rng: () => number = Math.random,
): { save: MetaSaveState; results: EquipGachaPullResult[] } {
  const discount = count === 10 ? 0.9 : 1;
  const unitCost = currency === 'gems' ? EQUIP_PULL_GEMS : EQUIP_PULL_GOLD;
  const totalCost = Math.round(unitCost * count * discount);

  if (currency === 'gems' && save.gems < totalCost) return { save, results: [] };
  if (currency === 'gold' && save.gold < totalCost) return { save, results: [] };
  if (save.equipmentInventory.length + count > MAX_EQUIPMENT_CAPACITY) return { save, results: [] };

  let gold = currency === 'gold' ? save.gold - totalCost : save.gold;
  let gems = currency === 'gems' ? save.gems - totalCost : save.gems;
  let equipPity = save.equipPity;
  const existingDefIds = new Set(save.equipmentInventory.map((i) => i.defId));
  const nextInventory = [...save.equipmentInventory];
  const results: EquipGachaPullResult[] = [];

  for (let i = 0; i < count; i++) {
    const rarity = rollEquipOrSkillRarity(currency, equipPity, EQUIP_PITY_THRESHOLD, rng);
    const pool = getEquipmentByRarity(rarity);
    const candidates = pool.length > 0 ? pool : EQUIPMENT_CATALOG;
    const def = candidates[Math.floor(rng() * candidates.length)];
    if (currency === 'gems') {
      equipPity = rarity >= 4 ? 0 : equipPity + 1;
    }

    const item: OwnedEquipmentItem = {
      uid: makeEquipUid('eq'),
      defId: def.id,
      level: Math.max(
        1,
        Math.min(100, 1 + Math.floor(Math.max(save.bestFloor, save.nightmareBestFloor ?? 0) / 2)),
      ),
      enhance: 0,
    };
    const isNew = !existingDefIds.has(def.id);
    existingDefIds.add(def.id);
    nextInventory.push(item);
    results.push({
      item,
      defId: def.id,
      rarity: def.rarity,
      slot: def.slot,
      isNew,
    });
  }

  return {
    save: {
      ...save,
      gold,
      gems,
      equipPity,
      equipmentInventory: nextInventory,
    },
    results,
  };
}

export function pullSkillGacha(
  save: MetaSaveState,
  currency: 'gold' | 'gems',
  count: 1 | 10,
  rng: () => number = Math.random,
): { save: MetaSaveState; results: SkillGachaPullResult[] } {
  const discount = count === 10 ? 0.9 : 1;
  const unitCost = currency === 'gems' ? SKILL_PULL_GEMS : SKILL_PULL_GOLD;
  const totalCost = Math.round(unitCost * count * discount);

  if (currency === 'gems' && save.gems < totalCost) return { save, results: [] };
  if (currency === 'gold' && save.gold < totalCost) return { save, results: [] };

  let gold = currency === 'gold' ? save.gold - totalCost : save.gold;
  let gems = currency === 'gems' ? save.gems - totalCost : save.gems;
  let skillPity = save.skillPity;
  const ownedSkills: Record<string, OwnedSkillState> = { ...save.ownedSkills };
  const results: SkillGachaPullResult[] = [];

  for (let i = 0; i < count; i++) {
    const rarity = rollEquipOrSkillRarity(currency, skillPity, SKILL_PITY_THRESHOLD, rng);
    const pool = getSkillsByRarity(rarity);
    const candidates = pool.length > 0 ? pool : SKILL_CATALOG;
    const def = candidates[Math.floor(rng() * candidates.length)];
    if (currency === 'gems') {
      skillPity = rarity >= 4 ? 0 : skillPity + 1;
    }

    const existing = ownedSkills[def.id];
    if (!existing) {
      ownedSkills[def.id] = { skillId: def.id, level: 1, copies: 0 };
      results.push({
        skillId: def.id,
        rarity: def.rarity,
        isNew: true,
        copiesGained: 0,
        newLevel: 1,
      });
    } else {
      const updated = { ...existing, copies: existing.copies + 1 };
      ownedSkills[def.id] = updated;
      results.push({
        skillId: def.id,
        rarity: def.rarity,
        isNew: false,
        copiesGained: 1,
        newLevel: updated.level,
      });
    }
  }

  return {
    save: {
      ...save,
      gold,
      gems,
      skillPity,
      ownedSkills,
    },
    results,
  };
}

export function pullGacha(
  save: MetaSaveState,
  banner: GachaBannerKind,
  count: 1 | 10,
  rng: () => number = Math.random,
): { save: MetaSaveState; results: GachaPullResult[] } {
  const actualCount =
    banner === 'special' ? Math.min(count, save.specialGachaPullsLeft) : count;
  if (actualCount <= 0) return { save, results: [] };

  const discount = actualCount === 10 ? 0.9 : 1;
  const unitCost =
    banner === 'premium'
      ? PREMIUM_PULL_GEMS
      : banner === 'special'
        ? SPECIAL_PULL_GOLD
        : STANDARD_PULL_GOLD;
  const totalCost = Math.round(unitCost * actualCount * discount);

  if (banner === 'premium' && save.gems < totalCost) return { save, results: [] };
  if (banner !== 'premium' && save.gold < totalCost) return { save, results: [] };
  if (banner === 'special' && save.specialGachaPool.length === 0) return { save, results: [] };

  let gold = banner === 'premium' ? save.gold : save.gold - totalCost;
  let gems = banner === 'premium' ? save.gems - totalCost : save.gems;
  let essence = save.essence;
  let premiumPity = save.premiumPity;
  const owned: Record<string, OwnedChibiState> = { ...save.owned };
  const results: GachaPullResult[] = [];

  for (let i = 0; i < actualCount; i++) {
    let chibiId: string;
    if (banner === 'special') {
      const rarity = rollRarity('special', 0, rng);
      const encounteredSameRarity = save.specialGachaPool.filter((id) => {
        try {
          return getChibiById(id).rarity === rarity;
        } catch {
          return false;
        }
      });
      if (encounteredSameRarity.length > 0) {
        chibiId = encounteredSameRarity[Math.floor(rng() * encounteredSameRarity.length)];
      } else {
        const pool = getChibisByRarity(rarity);
        const fallbackPool = pool.length > 0 ? pool : CHIBI_CATALOG.filter((c) => c.rarity <= 4);
        chibiId = fallbackPool[Math.floor(rng() * fallbackPool.length)].id;
      }
    } else {
      const rarity = rollRarity(banner, premiumPity, rng);
      const pool = getChibisByRarity(rarity);
      const fallbackPool = pool.length > 0 ? pool : CHIBI_CATALOG.filter((c) => c.rarity <= 5);
      chibiId = fallbackPool[Math.floor(rng() * fallbackPool.length)].id;
      if (banner === 'premium') {
        premiumPity = rarity >= 4 ? 0 : premiumPity + 1;
      }
    }

    const def = getChibiById(chibiId);
    const existing = owned[chibiId];
    if (!existing) {
      owned[chibiId] = {
        chibiId,
        stars: 1,
        shards: 0,
        inheritedPassiveId: null,
      };
      results.push({ chibiId, rarity: def.rarity, isNew: true, shardsGained: 0, essenceGained: 0 });
    } else if (existing.stars >= 5) {
      const ess = def.rarity * 6;
      essence += ess;
      results.push({ chibiId, rarity: def.rarity, isNew: false, shardsGained: 0, essenceGained: ess });
    } else {
      const shards = 1;
      owned[chibiId] = { ...existing, shards: existing.shards + shards };
      results.push({ chibiId, rarity: def.rarity, isNew: false, shardsGained: shards, essenceGained: 0 });
    }
  }

  return {
    save: {
      ...save,
      gold,
      gems,
      essence,
      premiumPity,
      owned,
      specialGachaPullsLeft:
        banner === 'special' ? save.specialGachaPullsLeft - actualCount : save.specialGachaPullsLeft,
    },
    results,
  };
}

export function awakenChibi(save: MetaSaveState, chibiId: string): MetaSaveState {
  const entry = save.owned[chibiId];
  if (!entry) return save;
  const def = getChibiById(chibiId);
  const maxStars = Math.max(5, def.rarity);
  if (entry.stars >= maxStars) return save;
  const cost = getAwakenCost(entry.stars, def.rarity);
  if (entry.shards < cost.shards || save.gold < cost.gold || save.essence < cost.essence) return save;

  return {
    ...save,
    gold: save.gold - cost.gold,
    essence: save.essence - cost.essence,
    owned: {
      ...save.owned,
      [chibiId]: {
        ...entry,
        stars: entry.stars + 1,
        shards: entry.shards - cost.shards,
      },
    },
  };
}

export function buyShopMaterial(save: MetaSaveState, materialId: string): MetaSaveState {
  const mat = getMaterialById(materialId);
  if (mat.kind !== 'shop') return save;
  const price = mat.gemPrice ?? META_SHOP_MATERIAL_GEM_PRICE;
  if (save.gems < price) return save;
  return {
    ...save,
    gems: save.gems - price,
    materials: mergeMaterialCounts(save.materials, { [materialId]: 1 }),
  };
}

export function canCraftSixStarChibi(save: MetaSaveState, chibiId: string): boolean {
  const recipe = getSixStarRecipe(chibiId);
  if (!recipe) return false;
  if (save.gold < recipe.goldCost) return false;
  for (const ing of recipe.ingredients) {
    if ((save.materials[ing.materialId] ?? 0) < ing.count) return false;
  }
  return true;
}

export function craftSixStarChibi(
  save: MetaSaveState,
  chibiId: string,
): { save: MetaSaveState; crafted: boolean; isDuplicate: boolean } {
  const recipe = getSixStarRecipe(chibiId);
  if (!recipe || !canCraftSixStarChibi(save, chibiId)) {
    return { save, crafted: false, isDuplicate: false };
  }
  const nextMaterials: Record<string, number> = { ...save.materials };
  for (const ing of recipe.ingredients) {
    const rem = (nextMaterials[ing.materialId] ?? 0) - ing.count;
    if (rem <= 0) delete nextMaterials[ing.materialId];
    else nextMaterials[ing.materialId] = rem;
  }
  const existing = save.owned[chibiId];
  const isDuplicate = Boolean(existing);
  const nextOwned: Record<string, OwnedChibiState> = isDuplicate
    ? save.owned
    : {
        ...save.owned,
        [chibiId]: { chibiId, stars: 6, shards: 0, inheritedPassiveId: null },
      };
  return {
    save: {
      ...save,
      gold: save.gold - recipe.goldCost,
      essence: save.essence + (isDuplicate ? 80 : 0),
      materials: nextMaterials,
      owned: nextOwned,
    },
    crafted: true,
    isDuplicate,
  };
}

export function fuseSevenStarChibi(
  save: MetaSaveState,
  targetChibiId: string,
  sacrificeIds: readonly [string, string, string],
): { save: MetaSaveState; fused: boolean; isDuplicate: boolean } {
  let targetDef;
  try {
    targetDef = getChibiById(targetChibiId);
  } catch {
    return { save, fused: false, isDuplicate: false };
  }
  if (targetDef.rarity !== 7) return { save, fused: false, isDuplicate: false };

  const uniqueSac = new Set(sacrificeIds);
  if (uniqueSac.size !== 3) return { save, fused: false, isDuplicate: false };

  for (const sid of sacrificeIds) {
    if (!save.owned[sid]) return { save, fused: false, isDuplicate: false };
    if (getChibiById(sid).rarity !== 6) return { save, fused: false, isDuplicate: false };
    if (save.teamIds.includes(sid)) return { save, fused: false, isDuplicate: false };
  }

  const nextOwned: Record<string, OwnedChibiState> = { ...save.owned };
  for (const sid of sacrificeIds) {
    delete nextOwned[sid];
  }
  const existing = nextOwned[targetChibiId];
  const isDuplicate = Boolean(existing);
  if (!isDuplicate) {
    nextOwned[targetChibiId] = { chibiId: targetChibiId, stars: 7, shards: 0, inheritedPassiveId: null };
  }

  const nextPresets = save.presets.map((p) => ({
    ...p,
    teamIds: sanitizeTeamIds(p.teamIds, nextOwned, save.teamIds),
  })) as [LoadoutPreset, LoadoutPreset, LoadoutPreset];

  return {
    save: {
      ...save,
      essence: save.essence + (isDuplicate ? 150 : 0),
      owned: nextOwned,
      presets: nextPresets,
    },
    fused: true,
    isDuplicate,
  };
}

export function equipSoulInherit(
  save: MetaSaveState,
  targetChibiId: string,
  donorChibiId: string,
): MetaSaveState {
  if (targetChibiId === donorChibiId) return save;
  const target = save.owned[targetChibiId];
  const donor = save.owned[donorChibiId];
  if (!target || !donor) return save;

  const targetDef = getChibiById(targetChibiId);
  const donorDef = getChibiById(donorChibiId);
  if (targetDef.passiveId === donorDef.passiveId) return save;
  const cost = getSoulInheritCost(donorDef.rarity);
  if (save.gold < cost.gold || save.essence < cost.essence) return save;

  return {
    ...save,
    gold: save.gold - cost.gold,
    essence: save.essence - cost.essence,
    owned: {
      ...save.owned,
      [targetChibiId]: {
        ...target,
        inheritedPassiveId: donorDef.passiveId,
      },
    },
  };
}

export function setTeamSlot(
  save: MetaSaveState,
  slotIndex: 0 | 1 | 2,
  chibiId: string,
): MetaSaveState {
  if (!save.owned[chibiId]) return save;
  const nextTeam: [string, string, string] = [...save.teamIds] as [string, string, string];
  const existingIdx = nextTeam.indexOf(chibiId);
  if (existingIdx === slotIndex) return save;
  if (existingIdx !== -1) {
    const prev = nextTeam[slotIndex];
    nextTeam[slotIndex] = chibiId;
    nextTeam[existingIdx] = prev;
  } else {
    nextTeam[slotIndex] = chibiId;
  }
  const withPreset = updateActivePreset(save, (p) => ({
    ...p,
    teamIds: nextTeam,
  }));
  return {
    ...withPreset,
    teamIds: nextTeam,
  };
}

export function forgeArtifact(
  save: MetaSaveState,
  rng: () => number = Math.random,
): { save: MetaSaveState; relicId: string | null } {
  const shardCost = getArtifactForgeCost(save.unlockedArtifactIds.length);
  if (save.artifactShards < shardCost) {
    return { save, relicId: null };
  }
  const unlockedSet = new Set(save.unlockedArtifactIds);
  const locked = RELIC_CATALOG.filter((r) => !unlockedSet.has(r.id));
  if (locked.length === 0) {
    return { save, relicId: null };
  }
  const picked = locked[Math.floor(rng() * locked.length)];
  const nextUnlocked = [...save.unlockedArtifactIds, picked.id];
  const nextArtifactId = save.equippedArtifactId ?? picked.id;
  const withPreset = updateActivePreset(save, (p) => ({
    ...p,
    artifactId: p.artifactId ?? nextArtifactId,
  }));
  return {
    save: {
      ...withPreset,
      artifactShards: save.artifactShards - shardCost,
      unlockedArtifactIds: nextUnlocked,
      equippedArtifactId: nextArtifactId,
    },
    relicId: picked.id,
  };
}

export function setEquippedArtifact(save: MetaSaveState, relicId: string | null): MetaSaveState {
  if (relicId !== null && !save.unlockedArtifactIds.includes(relicId)) {
    return save;
  }
  const withPreset = updateActivePreset(save, (p) => ({
    ...p,
    artifactId: relicId,
  }));
  return {
    ...withPreset,
    equippedArtifactId: relicId,
  };
}

export const SEVEN_DAY_LOGIN_REWARDS: readonly LoginRewardDef[] = [
  {
    day: 1,
    iconKey: 'loginRewardSupply',
    titleId: '1.000 Gold + 150 Gems',
    titleEn: '1,000 Gold + 150 Gems',
    gold: 1000,
    gems: 150,
  },
  {
    day: 2,
    iconKey: 'loginRewardSupply',
    titleId: '1.500 Gold + 100 Ess + 10 Shards',
    titleEn: '1,500 Gold + 100 Ess + 10 Shards',
    gold: 1500,
    essence: 100,
    artifactShards: 10,
  },
  {
    day: 3,
    iconKey: 'loginRewardTicket',
    titleId: 'Skill ★4 Pasti + 250 Gems',
    titleEn: '★4 Skill + 250 Gems',
    gems: 250,
    guaranteedSkillRarity: 4,
  },
  {
    day: 4,
    iconKey: 'loginRewardChest',
    titleId: 'Gear ★4 Pasti + 2.000 Gold',
    titleEn: '★4 Gear + 2,000 Gold',
    gold: 2000,
    guaranteedEquipRarity: 4,
  },
  {
    day: 5,
    iconKey: 'loginRewardTicket',
    titleId: '300 Gems + 150 Ess + 15 Shards',
    titleEn: '300 Gems + 150 Ess + 15 Shards',
    gems: 300,
    essence: 150,
    artifactShards: 15,
  },
  {
    day: 6,
    iconKey: 'loginRewardChest',
    titleId: 'Gear ★5 Mythic + 2.500 Gold',
    titleEn: '★5 Mythic Gear + 2,500 Gold',
    gold: 2500,
    guaranteedEquipRarity: 5,
  },
  {
    day: 7,
    iconKey: 'loginRewardDay7',
    titleId: 'Chibi ★5 Pasti + 500 Gems + 3.000 Gold',
    titleEn: 'Guaranteed ★5 Chibi + 500 Gems + 3,000 Gold',
    gold: 3000,
    gems: 500,
    guaranteedChibiRarity: 5,
  },
];

export function getUtcLoginDateKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface SevenDayLoginStatus {
  claimedCount: number;
  totalDays: number;
  nextDay: number | null;
  canClaimToday: boolean;
  claimedToday: boolean;
  isCompleted: boolean;
  todayUtc: string;
}

export function getSevenDayLoginStatus(
  save: Pick<MetaSaveState, 'loginDaysClaimed' | 'lastLoginClaimDateKey'>,
  todayUtc: string = getUtcLoginDateKey(),
): SevenDayLoginStatus {
  const totalDays = SEVEN_DAY_LOGIN_REWARDS.length;
  const claimedCount = Math.max(0, Math.min(totalDays, Math.floor(save.loginDaysClaimed ?? 0)));
  const isCompleted = claimedCount >= totalDays;
  const claimedToday = save.lastLoginClaimDateKey === todayUtc;
  const canClaimToday = !isCompleted && !claimedToday;
  return {
    claimedCount,
    totalDays,
    nextDay: isCompleted ? null : claimedCount + 1,
    canClaimToday,
    claimedToday,
    isCompleted,
    todayUtc,
  };
}

export function claimSevenDayLoginReward(
  save: MetaSaveState,
  todayUtc: string = getUtcLoginDateKey(),
  rng: () => number = Math.random,
): { save: MetaSaveState; claimed: boolean; result: LoginClaimResult | null } {
  const status = getSevenDayLoginStatus(save, todayUtc);
  if (!status.canClaimToday || status.nextDay === null) {
    return { save, claimed: false, result: null };
  }

  const reward = SEVEN_DAY_LOGIN_REWARDS[status.nextDay - 1];
  let gold = save.gold + (reward.gold ?? 0);
  const gems = save.gems + (reward.gems ?? 0);
  let essence = save.essence + (reward.essence ?? 0);
  const artifactShards = save.artifactShards + (reward.artifactShards ?? 0);
  let equipmentInventory = save.equipmentInventory;
  let ownedSkills = save.ownedSkills;
  let owned = save.owned;

  const result: LoginClaimResult = {
    day: reward.day,
    reward,
    goldGained: reward.gold ?? 0,
    gemsGained: reward.gems ?? 0,
    essenceGained: reward.essence ?? 0,
    shardsGained: reward.artifactShards ?? 0,
  };

  if (reward.guaranteedEquipRarity) {
    const pool = getEquipmentByRarity(reward.guaranteedEquipRarity);
    const picked = pool[Math.floor(rng() * pool.length)] ?? EQUIPMENT_CATALOG[0];
    const slotEnh = getSlotEnhance(save, picked.slot);
    const item: OwnedEquipmentItem = {
      uid: makeEquipUid('login'),
      defId: picked.id,
      level: 1 + slotEnh,
      enhance: slotEnh,
    };
    if (equipmentInventory.length < MAX_EQUIPMENT_CAPACITY) {
      equipmentInventory = [...equipmentInventory, item];
    } else {
      const salvage = getEquipmentSalvageValue(item);
      gold += salvage.gold;
      essence += salvage.essence;
      result.goldGained += salvage.gold;
      result.essenceGained += salvage.essence;
    }
    result.grantedEquipName = picked.name;
    result.grantedEquipDefId = picked.id;
    result.grantedEquipRarity = picked.rarity;
  }

  if (reward.guaranteedSkillRarity) {
    const pool = getSkillsByRarity(reward.guaranteedSkillRarity);
    const unowned = pool.filter((s) => !ownedSkills[s.id]);
    const sourcePool = unowned.length > 0 ? unowned : pool;
    const picked = sourcePool[Math.floor(rng() * sourcePool.length)] ?? SKILL_CATALOG[0];
    const existing = ownedSkills[picked.id];
    ownedSkills = {
      ...ownedSkills,
      [picked.id]: existing
        ? { ...existing, copies: existing.copies + 1 }
        : { skillId: picked.id, level: 1, copies: 0 },
    };
    result.grantedSkillName = picked.name;
    result.grantedSkillId = picked.id;
    result.grantedSkillRarity = picked.rarity;
  }

  if (reward.guaranteedChibiRarity) {
    const pool = getChibisByRarity(reward.guaranteedChibiRarity);
    const unowned = pool.filter((c) => !owned[c.id]);
    const sourcePool = unowned.length > 0 ? unowned : pool;
    const picked = sourcePool[Math.floor(rng() * sourcePool.length)] ?? CHIBI_CATALOG[0];
    const existing = owned[picked.id];
    if (existing) {
      owned = {
        ...owned,
        [picked.id]: { ...existing, shards: existing.shards + 3 },
      };
      essence += 200;
      result.essenceGained += 200;
      result.grantedChibiIsNew = false;
    } else {
      owned = {
        ...owned,
        [picked.id]: { chibiId: picked.id, stars: 1, shards: 0, inheritedPassiveId: null },
      };
      result.grantedChibiIsNew = true;
    }
    result.grantedChibiId = picked.id;
    result.grantedChibiName = picked.name;
    result.grantedChibiRarity = picked.rarity;
  }

  const nextSave: MetaSaveState = {
    ...save,
    gold,
    gems,
    essence,
    artifactShards,
    equipmentInventory,
    ownedSkills,
    owned,
    loginDaysClaimed: status.claimedCount + 1,
    lastLoginClaimDateKey: todayUtc,
  };

  return { save: nextSave, claimed: true, result };
}

export const TUTORIAL_COMPLETION_GEMS = 5000;
export const TUTORIAL_COMPLETION_GOLD = 10000;

export function grantTutorialCompletionReward(save: MetaSaveState): {
  save: MetaSaveState;
  grantedGems: number;
  grantedGold: number;
} {
  if (save.tutorialRewardClaimed) {
    return { save, grantedGems: 0, grantedGold: 0 };
  }
  return {
    save: {
      ...save,
      gems: save.gems + TUTORIAL_COMPLETION_GEMS,
      gold: save.gold + TUTORIAL_COMPLETION_GOLD,
      tutorialRewardClaimed: true,
    },
    grantedGems: TUTORIAL_COMPLETION_GEMS,
    grantedGold: TUTORIAL_COMPLETION_GOLD,
  };
}

// === CODEX COLLECTION MILESTONES ===
export type CodexMilestoneCategory = 'chibis' | 'gear' | 'skills';

export interface CodexMilestoneDef {
  id: string;
  category: CodexMilestoneCategory;
  threshold: number;
  gemReward: number;
}

export interface CodexMilestoneStatus extends CodexMilestoneDef {
  current: number;
  claimed: boolean;
  claimable: boolean;
}

export const CODEX_MILESTONES: readonly CodexMilestoneDef[] = [
  { id: 'chibi_10', category: 'chibis', threshold: 10, gemReward: 150 },
  { id: 'chibi_25', category: 'chibis', threshold: 25, gemReward: 300 },
  { id: 'chibi_50', category: 'chibis', threshold: 50, gemReward: 600 },
  { id: 'chibi_75', category: 'chibis', threshold: 75, gemReward: 1000 },
  { id: 'chibi_92', category: 'chibis', threshold: 92, gemReward: 2000 },
  { id: 'gear_6', category: 'gear', threshold: 6, gemReward: 100 },
  { id: 'gear_12', category: 'gear', threshold: 12, gemReward: 200 },
  { id: 'gear_24', category: 'gear', threshold: 24, gemReward: 400 },
  { id: 'gear_36', category: 'gear', threshold: 36, gemReward: 800 },
  { id: 'skill_10', category: 'skills', threshold: 10, gemReward: 100 },
  { id: 'skill_25', category: 'skills', threshold: 25, gemReward: 250 },
  { id: 'skill_45', category: 'skills', threshold: 45, gemReward: 500 },
  { id: 'skill_61', category: 'skills', threshold: 61, gemReward: 1000 },
];

export function getCodexOwnedCounts(
  save: Pick<MetaSaveState, 'owned' | 'equipmentInventory' | 'ownedSkills'>,
): Record<CodexMilestoneCategory, number> {
  const uniqueGear = new Set(save.equipmentInventory.map((it) => it.defId));
  return {
    chibis: CHIBI_CATALOG.filter((c) => Boolean(save.owned[c.id])).length,
    gear: EQUIPMENT_CATALOG.filter((e) => uniqueGear.has(e.id)).length,
    skills: SKILL_CATALOG.filter((s) => Boolean(save.ownedSkills[s.id])).length,
  };
}

export function getCodexMilestoneStatuses(save: MetaSaveState): CodexMilestoneStatus[] {
  const counts = getCodexOwnedCounts(save);
  const claimedSet = new Set(save.claimedCodexMilestones ?? []);
  return CODEX_MILESTONES.map((def) => {
    const current = counts[def.category];
    const claimed = claimedSet.has(def.id);
    return {
      ...def,
      current,
      claimed,
      claimable: !claimed && current >= def.threshold,
    };
  });
}

export function hasClaimableCodexMilestone(save: MetaSaveState): boolean {
  return getCodexMilestoneStatuses(save).some((m) => m.claimable);
}

export function claimCodexMilestone(
  save: MetaSaveState,
  milestoneId: string,
): { save: MetaSaveState; claimed: boolean; gemsGained: number } {
  const status = getCodexMilestoneStatuses(save).find((m) => m.id === milestoneId);
  if (!status || !status.claimable) {
    return { save, claimed: false, gemsGained: 0 };
  }
  const prevClaimed = save.claimedCodexMilestones ?? [];
  return {
    save: {
      ...save,
      gems: save.gems + status.gemReward,
      claimedCodexMilestones: [...prevClaimed, status.id],
    },
    claimed: true,
    gemsGained: status.gemReward,
  };
}

// === DAILY MISSIONS (UTC RESET) ===
export interface DailyMissionDef {
  id: DailyMissionId;
  target: number;
  titleEn: string;
  titleId: string;
  goldReward: number;
  gemsReward: number;
  essenceReward: number;
}

export interface DailyMissionStatus extends DailyMissionDef {
  progress: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
}

export const DAILY_MISSION_DEFS: readonly DailyMissionDef[] = [
  {
    id: 'clear_floors',
    target: 10,
    titleEn: 'Clear 10 Tower Floors',
    titleId: 'Selesaikan 10 Lantai Tower',
    goldReward: 0,
    gemsReward: 250,
    essenceReward: 0,
  },
  {
    id: 'defeat_boss',
    target: 1,
    titleEn: 'Defeat 1 Sector Boss',
    titleId: 'Kalahkan 1 Boss Sektor',
    goldReward: 0,
    gemsReward: 300,
    essenceReward: 20,
  },
  {
    id: 'combat_actions',
    target: 15,
    titleEn: 'Use 15 Skills or Tag Switches',
    titleId: 'Gunakan 15 Skill atau Tag Switch',
    goldReward: 1500,
    gemsReward: 0,
    essenceReward: 0,
  },
  {
    id: 'upgrade_or_summon',
    target: 1,
    titleEn: 'Enhance Gear, Level Skill, or Summon',
    titleId: 'Enhance Gear, Upgrade Skill, atau Gacha',
    goldReward: 1500,
    gemsReward: 0,
    essenceReward: 15,
  },
];

function resolveDailyMissionState(
  save: Pick<MetaSaveState, 'dailyMissions'>,
  todayUtc: string = getUtcLoginDateKey(),
): DailyMissionState {
  const existing = save.dailyMissions;
  if (existing && existing.dateKey === todayUtc) {
    return {
      dateKey: todayUtc,
      progress: { ...existing.progress },
      claimed: [...existing.claimed],
    };
  }
  return {
    dateKey: todayUtc,
    progress: {},
    claimed: [],
  };
}

export function getDailyMissionsStatus(
  save: Pick<MetaSaveState, 'dailyMissions'>,
  todayUtc: string = getUtcLoginDateKey(),
): DailyMissionStatus[] {
  const state = resolveDailyMissionState(save, todayUtc);
  const claimedSet = new Set(state.claimed);
  return DAILY_MISSION_DEFS.map((def) => {
    const raw = Math.max(0, Math.floor(state.progress[def.id] ?? 0));
    const progress = Math.min(def.target, raw);
    const completed = progress >= def.target;
    const claimed = claimedSet.has(def.id);
    return {
      ...def,
      progress,
      completed,
      claimed,
      claimable: completed && !claimed,
    };
  });
}

export function hasClaimableDailyMission(
  save: Pick<MetaSaveState, 'dailyMissions'>,
  todayUtc: string = getUtcLoginDateKey(),
): boolean {
  return getDailyMissionsStatus(save, todayUtc).some((m) => m.claimable);
}

export function recordDailyMissionProgress(
  save: MetaSaveState,
  missionId: DailyMissionId,
  amount = 1,
  todayUtc: string = getUtcLoginDateKey(),
): MetaSaveState {
  const delta = Math.max(0, Math.floor(amount));
  if (delta === 0) return save;
  const def = DAILY_MISSION_DEFS.find((m) => m.id === missionId);
  if (!def) return save;
  const state = resolveDailyMissionState(save, todayUtc);
  const prev = Math.max(0, Math.floor(state.progress[missionId] ?? 0));
  const next = Math.min(def.target, prev + delta);
  if (next === prev && save.dailyMissions?.dateKey === todayUtc) return save;
  return {
    ...save,
    dailyMissions: {
      dateKey: todayUtc,
      progress: { ...state.progress, [missionId]: next },
      claimed: state.claimed,
    },
  };
}

export function claimDailyMissionReward(
  save: MetaSaveState,
  missionId: DailyMissionId,
  todayUtc: string = getUtcLoginDateKey(),
): {
  save: MetaSaveState;
  claimed: boolean;
  goldGained: number;
  gemsGained: number;
  essenceGained: number;
} {
  const status = getDailyMissionsStatus(save, todayUtc).find((m) => m.id === missionId);
  if (!status || !status.claimable) {
    return { save, claimed: false, goldGained: 0, gemsGained: 0, essenceGained: 0 };
  }
  const state = resolveDailyMissionState(save, todayUtc);
  return {
    save: {
      ...save,
      gold: save.gold + status.goldReward,
      gems: save.gems + status.gemsReward,
      essence: save.essence + status.essenceReward,
      dailyMissions: {
        dateKey: todayUtc,
        progress: state.progress,
        claimed: [...state.claimed, status.id],
      },
    },
    claimed: true,
    goldGained: status.goldReward,
    gemsGained: status.gemsReward,
    essenceGained: status.essenceReward,
  };
}

export function claimAllDailyMissionRewards(
  save: MetaSaveState,
  todayUtc: string = getUtcLoginDateKey(),
): {
  save: MetaSaveState;
  claimedCount: number;
  goldGained: number;
  gemsGained: number;
  essenceGained: number;
} {
  let nextSave = save;
  let claimedCount = 0;
  let goldGained = 0;
  let gemsGained = 0;
  let essenceGained = 0;
  for (const m of getDailyMissionsStatus(save, todayUtc)) {
    if (!m.claimable) continue;
    const res = claimDailyMissionReward(nextSave, m.id, todayUtc);
    if (res.claimed) {
      nextSave = res.save;
      claimedCount += 1;
      goldGained += res.goldGained;
      gemsGained += res.gemsGained;
      essenceGained += res.essenceGained;
    }
  }
  return { save: nextSave, claimedCount, goldGained, gemsGained, essenceGained };
}

// === LOADOUT PRESET SHARE / IMPORT CODE ===
const PRESET_CODE_PREFIX = 'CTR1:';

interface SharedPresetPayload {
  t: [string, string, string];
  a: string | null;
  g: Partial<Record<EquipmentSlot, string | null>>;
  s: [string | null, string | null, string | null, string | null];
}

function encodeUtf8Base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeUtf8Base64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeLoadoutPresetCode(save: MetaSaveState, presetIndex: 0 | 1 | 2 = save.activePresetIndex): string {
  const preset = save.presets[presetIndex] ?? save.presets[0];
  const gearDefIds: Partial<Record<EquipmentSlot, string | null>> = {};
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = preset.gear?.[slot] ?? null;
    if (!uid) {
      gearDefIds[slot] = null;
      continue;
    }
    const found = save.equipmentInventory.find((it) => it.uid === uid);
    gearDefIds[slot] = found ? found.defId : null;
  }
  const payload: SharedPresetPayload = {
    t: [...preset.teamIds] as [string, string, string],
    a: preset.artifactId ?? null,
    g: gearDefIds,
    s: [...preset.skills] as [string | null, string | null, string | null, string | null],
  };
  return PRESET_CODE_PREFIX + encodeUtf8Base64Url(JSON.stringify(payload));
}

export function importLoadoutPresetCode(
  save: MetaSaveState,
  rawCode: string,
  targetPresetIndex: 0 | 1 | 2 = save.activePresetIndex,
): { save: MetaSaveState; ok: boolean; message: string; missingCount: number } {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(PRESET_CODE_PREFIX)) {
    return { save, ok: false, message: 'Invalid code format (must start with CTR1:).', missingCount: 0 };
  }

  let parsed: SharedPresetPayload;
  try {
    parsed = JSON.parse(decodeUtf8Base64Url(trimmed.slice(PRESET_CODE_PREFIX.length))) as SharedPresetPayload;
  } catch {
    return { save, ok: false, message: 'Corrupted or unreadable preset code.', missingCount: 0 };
  }

  if (!parsed || !Array.isArray(parsed.t) || parsed.t.length < 3 || !Array.isArray(parsed.s)) {
    return { save, ok: false, message: 'Incomplete preset payload.', missingCount: 0 };
  }

  let missingCount = 0;
  const ownedChibiIds = Object.keys(save.owned);
  const nextTeam: string[] = [];
  for (let i = 0; i < 3; i++) {
    const cid = parsed.t[i];
    if (typeof cid === 'string' && save.owned[cid] && !nextTeam.includes(cid)) {
      nextTeam.push(cid);
    } else {
      missingCount += 1;
      const fallback = ownedChibiIds.find((id) => !nextTeam.includes(id)) ?? save.teamIds[i] ?? STARTER_CHIBI_IDS[i];
      nextTeam.push(fallback);
    }
  }

  let nextArtifact: string | null = null;
  if (typeof parsed.a === 'string') {
    if (save.unlockedArtifactIds.includes(parsed.a)) {
      nextArtifact = parsed.a;
    } else {
      missingCount += 1;
      nextArtifact = save.equippedArtifactId;
    }
  }

  const nextGear: Partial<Record<EquipmentSlot, string | null>> = {};
  for (const slot of EQUIPMENT_SLOTS) {
    const defId = parsed.g?.[slot] ?? null;
    if (!defId) {
      nextGear[slot] = null;
      continue;
    }
    const matching = save.equipmentInventory
      .filter((it) => it.defId === defId)
      .sort((a, b) => computeEquipmentPower(b) - computeEquipmentPower(a));
    if (matching.length > 0) {
      nextGear[slot] = matching[0].uid;
    } else {
      missingCount += 1;
      nextGear[slot] = save.presets[targetPresetIndex]?.gear?.[slot] ?? null;
    }
  }

  const nextSkills: [string | null, string | null, string | null, string | null] = [null, null, null, null];
  const usedSkills = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const sid = parsed.s[i];
    if (typeof sid === 'string' && save.ownedSkills[sid] && !usedSkills.has(sid)) {
      nextSkills[i] = sid;
      usedSkills.add(sid);
    } else if (sid) {
      missingCount += 1;
    }
  }

  const nextPresets: [LoadoutPreset, LoadoutPreset, LoadoutPreset] = [
    save.presets[0],
    save.presets[1],
    save.presets[2],
  ];
  nextPresets[targetPresetIndex] = {
    teamIds: nextTeam as [string, string, string],
    artifactId: nextArtifact,
    gear: nextGear,
    skills: nextSkills,
  };

  const nextSave: MetaSaveState = {
    ...save,
    activePresetIndex: targetPresetIndex,
    teamIds: nextTeam as [string, string, string],
    equippedArtifactId: nextArtifact,
    presets: nextPresets,
  };

  return {
    save: nextSave,
    ok: true,
    message:
      missingCount === 0
        ? `Imported build into Preset P${targetPresetIndex + 1}!`
        : `Imported P${targetPresetIndex + 1} (${missingCount} unowned item(s) substituted).`,
    missingCount,
  };
}
