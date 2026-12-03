import { SKILL_CATALOG, getSkillById } from '../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl, getAllManifestPaths } from '../game/ArtManifest';
import { assetUrl } from '../game/AssetUrl';
import { CHIBI_CATALOG, getChibiById } from '../game/ChibiCatalog';
import { customEquipmentIconPath, customRelicIconPath, customSkillIconPath } from '../game/IconRegistry';
import { readStoredLang, writeStoredLang, type AppLang } from '../game/I18n';
import {
  cloneDefaultKeyBindings,
  loadKeyBindings,
  rebindInputAction,
  saveKeyBindings,
  swapAndRebindInputAction,
  type CombatInputAction,
  type InputDeviceKind,
  type KeyBindingsMap,
} from '../game/InputBindings';
import {
  castEquippedSkill,
  chooseAutoCombatAction,
  computeCombatEventSchedule,
  endPlayerTurn,
  getEffectiveSkillApCost,
  switchActiveChibi,
  useBasicAttack,
} from '../game/CombatEngine';
import type {
  AscensionModifierId,
  DailyMissionId,
  EquipmentSlot,
  GachaBannerKind,
  GachaCategory,
  GachaPullResult,
  EquipGachaPullResult,
  SkillGachaPullResult,
  LoginClaimResult,
  MetaSaveState,
  RarityTier,
  StatArchetype,
  TowerDifficulty,
  TowerPactId,
  TowerRunState,
  TutorialStage,
} from '../game/GameTypes';
import { MATERIAL_CATALOG, getMaterialById } from '../game/MaterialCatalog';
import {
  META_BACKUP_STORAGE_KEY,
  META_CORRUPT_QUARANTINE_KEY,
  META_STORAGE_KEY,
  applyRunCompletion,
  autoEquipBestGear,
  autoEquipBestSkills,
  autoEquipBestTeam,
  awakenChibi,
  buildEquippedSlots,
  buyShopMaterial,
  claimAllDailyMissionRewards,
  claimCodexMilestone,
  claimDailyMissionReward,
  claimSevenDayLoginReward,
  computeMetaCombatPower,
  craftSixStarChibi,
  createInitialMetaSave,
  encodeLoadoutPresetCode,
  enhanceGearItem,
  equipGearItem,
  equipSkillSlot,
  equipSoulInherit,
  forgeArtifact,
  fuseSevenStarChibi,
  getEquippedCombatSkills,
  getEquippedGearItems,
  grantTutorialCompletionReward,
  importLoadoutPresetCode,
  levelUpSkill,
  loadMetaSaveSafe,
  previewRunMilestoneGems,
  pullEquipmentGacha,
  pullGacha,
  pullSkillGacha,
  recordDailyMissionProgress,
  salvageGearItem,
  serializeMetaSave,
  setActivePreset,
  setEquippedArtifact,
  setTeamSlot,
  unequipGearSlot,
  unequipSkillSlot,
} from '../game/MetaEngine';
import { soundFx } from '../game/SoundFx';
import { submitLeaderboardScore } from '../game/LeaderboardService';
import {
  RUN_BACKUP_STORAGE_KEY,
  RUN_STORAGE_KEY,
  buyShopItem,
  chooseAscensionModifier,
  chooseSectorRoute,
  claimTowerVictory,
  createSeededRng,
  deriveSubSeed,
  fleeCombat,
  getChapterBackdropId,
  getChapterEnemyPool,
  getStartingRunGold,
  leaveShop,
  loadTowerRun,
  loadTowerRunSafe,
  pickRewardBoon,
  rerollShop,
  resolveCombatDefeat,
  resolveCombatVictory,
  resolveEventChoice,
  resolvePendingRelicOffer,
  resolveRestAction,
  resolveShrineAction,
  resolveVaultAction,
  retreatFromRun,
  safeExtractFromRun,
  selectFloorChoice,
  serializeTowerRun,
  startTowerRun,
  type CheckpointFloor,
  type RelicOfferAction,
} from '../game/TowerRunEngine';
import { assetPrewarmer } from '../render/AssetPrewarmer';
import type { TowerPixiStage } from '../render/PixiApp';
import { hasOpenModalDialog } from './components/Modal';
import { startGamepadPolling, type PadDirection } from './GamepadSupport';
import {
  cgGameplayStart,
  cgGameplayStop,
  cgHappytime,
  cgIsMuteAudio,
  cgOnSettingsChange,
  isCrazyGamesEnv,
} from '../sdk/crazygames';

export type LobbyTab = 'tower' | 'units' | 'skills' | 'parts' | 'gacha' | 'forge';
export type NewRunPopupTab = 'roster' | 'artifact' | 'pacts';
export type RosterStatFilter = 'ALL' | StatArchetype;
export type EquipSlotFilter = 'ALL' | EquipmentSlot;
export type EquipSortMode = 'power' | 'rarity' | 'enhance';
export type ForgeSubTab = 'craft6' | 'fuse7' | 'shop';
export type ActionBannerTone = 'lime' | 'cyan' | 'crimson' | 'epic';
export type BackpackTab = 'gear' | 'skills' | 'relics' | 'status';

export type SkillPickerMode =
  | null
  | { kind: 'rest-overclock' }
  | { kind: 'shop-empower'; itemId: string; cost: number }
  | { kind: 'shop-swap-skill'; itemId: string; newSkillId: string; cost: number }
  | { kind: 'reward-swap-skill'; boonId: string; newSkillId: string }
  | { kind: 'shrine-cd'; cost: number }
  | { kind: 'shrine-mod'; cost: number }
  | { kind: 'shrine-transmute-skill'; cost: number };

export interface LobbyUiState {
  tab: LobbyTab;
  selectedSlot: 0 | 1 | 2;
  inspectedChibiId: string | null;
  inheritModeTargetId: string | null;
  // Soul Parts (Equipment) state
  equipSlotFilter: EquipSlotFilter;
  equipSortMode: EquipSortMode;
  selectedEquipUid: string | null;
  synergyModalOpen: boolean;
  // Skills state
  selectedSkillSlot: 0 | 1 | 2 | 3;
  selectedSkillId: string | null;
  // Units state
  rosterFilter: RosterStatFilter;
  rosterRarityFilter: 'ALL' | RarityTier;
  rosterShowLocked: boolean;
  // Gacha state
  gachaCategory: GachaCategory;
  gachaCurrency: 'gold' | 'gems';
  activeGachaBanner: GachaBannerKind;
  lastPullResults: GachaPullResult[];
  lastEquipPullResults: EquipGachaPullResult[];
  lastSkillPullResults: SkillGachaPullResult[];
  gachaSummoning: boolean;
  gachaRatesOpen: boolean;
  // New Run modal state
  newRunModalOpen: boolean;
  newRunTab: NewRunPopupTab;
  selectedDifficulty: TowerDifficulty;
  selectedCheckpointFloor: CheckpointFloor;
  selectedPacts: TowerPactId[];
  lastForgedArtifactId: string | null;
  // Misc
  guideOpen: boolean;
  loginModalOpen: boolean;
  comboBookOpen: boolean;
  leaderboardOpen: boolean;
  codexOpen: boolean;
  missionsOpen: boolean;
  lastLoginClaim: LoginClaimResult | null;
  saveNotice: string | null;
  // Forge state
  forgeSubTab: ForgeSubTab;
  forgeSacrifices: string[];
  forgeInspectedRecipeId: string | null;
  forgeNotice: string | null;
}

export interface BattleUiState {
  backpackTab: BackpackTab | null;
  runMenuOpen: boolean;
  retreatConfirmOpen: boolean;
  guideOpen: boolean;
  lastActionLabel: string | null;
  lastActionTag: string | null;
  lastActionTone: ActionBannerTone;
  actionLocked: boolean;
  autoBattle: boolean;
  battleSpeed: 1 | 1.5;
  muted: boolean;
  reducedMotion: boolean;
  shakeStrength: number;
  reduceFlashes: boolean;
  lang: AppLang;
  lastInputDevice: InputDeviceKind;
  keyBindings: KeyBindingsMap;
  saveNotice: string | null;
}

export type UiTextScale = 1 | 1.25 | 1.5 | 2;

export interface SettingsUiState {
  open: boolean;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  uiVolume: number;
  reducedMotion: boolean;
  shakeStrength: number;
  reduceFlashes: boolean;
  textScale: UiTextScale;
  lang: AppLang;
  keyBindings: KeyBindingsMap;
  lastInputDevice: InputDeviceKind;
  saveReadOnly: boolean;
  resetConfirmArmed: boolean;
  crazyGamesEnv: boolean;
}

export type ScreenModuleKey =
  | LobbyTab
  | 'runPhases'
  | 'battleHud'
  | 'endingCutscene';

export interface TowerLoadingState {
  active: boolean;
  fading: boolean;
  scope: 'lobby' | 'tower';
  title: string;
  phase: string;
  progress: number;
}

export interface GameUiSnapshot {
  save: MetaSaveState;
  savedRun: TowerRunState | null;
  run: TowerRunState | null;
  lobbyUi: LobbyUiState;
  battleUi: BattleUiState;
  settings: SettingsUiState;
  skillPicker: SkillPickerMode;
  endingCutsceneStep: number;
  towerLoading: TowerLoadingState | null;
}

const LOBBY_TAB_BACKDROP: Record<LobbyTab, string> = {
  tower: 'lobby-sanctum',
  units: 'bg-units',
  skills: 'bg-skills',
  parts: 'bg-parts',
  gacha: 'bg-gacha',
  forge: 'bg-forge',
};

const LOBBY_TAB_LOAD_TITLE: Record<LobbyTab, string> = {
  tower: 'LOADING TOWER LOBBY',
  units: 'LOADING UNITS ROSTER',
  skills: 'LOADING SKILLS ARCHIVE',
  parts: 'LOADING SOUL PARTS',
  gacha: 'LOADING SUMMON GATE',
  forge: 'LOADING SOUL FORGE',
};

const REDUCED_MOTION_STORAGE_KEY = 'chibi_tower_rush_reduced_motion_v1';
const SHAKE_STRENGTH_STORAGE_KEY = 'chibi_tower_rush_shake_strength_v1';
const REDUCE_FLASHES_STORAGE_KEY = 'chibi_tower_rush_reduce_flashes_v1';
const TEXT_SCALE_STORAGE_KEY = 'chibi_tower_rush_text_scale_v1';
const BATTLE_SPEED_STORAGE_KEY = 'chibi_tower_rush_battle_speed_v1';
const AUTO_BATTLE_STORAGE_KEY = 'chibi_tower_rush_auto_battle_v1';

export class GameController {
  private readonly stage: TowerPixiStage;
  private readonly listeners = new Set<() => void>();

  private save: MetaSaveState;
  private saveCanOverwrite = true;
  private runCanOverwrite = true;
  private lastValidMetaJson: string | null = null;
  private lastValidRunJson: string | null = null;
  private savedRun: TowerRunState | null = null;
  private run: TowerRunState | null = null;
  private skillPicker: SkillPickerMode = null;
  private endingCutsceneStep = 0;
  private towerLoading: TowerLoadingState | null = null;
  private towerEntrySeq = 0;
  private summonGateSeq = 0;
  private summonReadyWaiter: (() => void) | null = null;
  private cutsceneReadyFired = false;
  private lastSyncPromise: Promise<void> = Promise.resolve();
  private lastPreparedLobbyTab: LobbyTab = 'tower';
  private readonly visitedLobbyTabs = new Set<LobbyTab>(['tower']);
  private lastPreparedRaidSortie = false;
  private visitedRaidSortie = false;
  private lastPreparedRunFloor = -1;
  private lastPreparedRunPhase: string | null = null;
  private lastPreparedRunDifficulty: TowerDifficulty | null = null;
  private readonly loadedScreenModules = new Set<ScreenModuleKey>(['tower']);
  private readonly inflightModuleLoads = new Map<ScreenModuleKey, Promise<unknown>>();

  private lobbyUi: LobbyUiState = {
    tab: 'tower',
    selectedSlot: 0,
    inspectedChibiId: null,
    inheritModeTargetId: null,
    equipSlotFilter: 'ALL',
    equipSortMode: 'power',
    selectedEquipUid: null,
    synergyModalOpen: false,
    selectedSkillSlot: 0,
    selectedSkillId: null,
    rosterFilter: 'ALL',
    rosterRarityFilter: 'ALL',
    rosterShowLocked: false,
    gachaCategory: 'equip',
    gachaCurrency: 'gold',
    activeGachaBanner: 'standard',
    lastPullResults: [],
    lastEquipPullResults: [],
    lastSkillPullResults: [],
    gachaSummoning: false,
    gachaRatesOpen: false,
    newRunModalOpen: false,
    newRunTab: 'roster',
    selectedDifficulty: 'normal',
    selectedCheckpointFloor: 1,
    selectedPacts: [],
    lastForgedArtifactId: null,
    guideOpen: false,
    loginModalOpen: false,
    comboBookOpen: false,
    leaderboardOpen: false,
    codexOpen: false,
    missionsOpen: false,
    lastLoginClaim: null,
    saveNotice: null,
    forgeSubTab: 'craft6',
    forgeSacrifices: [],
    forgeInspectedRecipeId: null,
    forgeNotice: null,
  };

  private battleUi: BattleUiState = {
    backpackTab: null,
    runMenuOpen: false,
    retreatConfirmOpen: false,
    guideOpen: false,
    lastActionLabel: null,
    lastActionTag: null,
    lastActionTone: 'cyan',
    actionLocked: false,
    autoBattle: false,
    battleSpeed: 1,
    muted: soundFx.isMuted(),
    reducedMotion: false,
    shakeStrength: 1,
    reduceFlashes: false,
    lang: 'en',
    lastInputDevice: 'pointer',
    keyBindings: cloneDefaultKeyBindings(),
    saveNotice: null,
  };

  private textScale: UiTextScale = 1;
  private stopGamepad: (() => void) | null = null;

  private settingsOpen = false;
  private resetConfirmArmed = false;
  private keyHandlerBound = false;
  private cgMuted = false;
  private bannerTimeoutId: number | null = null;
  private outcomeTimeoutId: number | null = null;
  private actionLockTimeoutId: number | null = null;
  private victoryBannerTimeoutId: number | null = null;
  private gachaTimeoutId: number | null = null;
  private autoBattleTimeoutId: number | null = null;
  private lastSliderPreviewAt = 0;
  private combatResolving = false;
  private bufferedCombatAction: { expiresAt: number; run: () => void } | null = null;
  private runCompletionCommitted = false;
  private pendingCombatActionSeq = 0;
  private snapshot: GameUiSnapshot;

  constructor(stage: TowerPixiStage) {
    this.stage = stage;
    const rawPrimary = this.readStorage();
    const rawBackup = this.readBackupStorage();
    const loaded = loadMetaSaveSafe(rawPrimary, rawBackup);
    this.save = loaded.save;
    this.saveCanOverwrite = loaded.canOverwrite;
    if (loaded.status === 'ok' && rawPrimary) {
      this.lastValidMetaJson = rawPrimary;
    }

    if (loaded.status === 'newer_version') {
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: `Save v${loaded.detectedVersion ?? '?'} is newer · Autosave paused.`,
      };
    } else if (loaded.status === 'recovered_backup') {
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: 'Save recovered from backup.',
      };
    } else if (loaded.status === 'corrupted') {
      this.quarantineCorruptSave(rawPrimary ?? rawBackup);
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: 'Save unreadable · Started fresh profile.',
      };
    }

    const rawRunPrimary = this.readRunStorage();
    const loadedRun = loadTowerRunSafe(rawRunPrimary, this.readRunBackupStorage());
    this.savedRun = loadedRun.run;
    this.runCanOverwrite = loadedRun.canOverwrite;
    if (loadedRun.status === 'ok' && rawRunPrimary) {
      this.lastValidRunJson = rawRunPrimary;
    }
    if (loadedRun.status === 'newer_version' && !this.lobbyUi.saveNotice) {
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: `Run save v${loadedRun.detectedVersion ?? '?'} is newer · Run autosave paused.`,
      };
    } else if (loadedRun.recoveredFromBackup && !this.lobbyUi.saveNotice) {
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: 'Run autosave recovered from backup.',
      };
    }

    const initialReducedMotion = this.readReducedMotionPref();
    const initialShakeStrength = this.readShakeStrengthPref();
    const initialReduceFlashes = this.readReduceFlashesPref();
    const initialTextScale = this.readTextScalePref();
    const initialLang = readStoredLang();
    const initialKeyBindings = loadKeyBindings();
    const initialBattleSpeed = this.readBattleSpeedPref();
    const initialAutoBattle = this.readAutoBattlePref();
    this.textScale = initialTextScale;
    this.battleUi = {
      ...this.battleUi,
      reducedMotion: initialReducedMotion,
      shakeStrength: initialShakeStrength,
      reduceFlashes: initialReduceFlashes,
      lang: initialLang,
      keyBindings: initialKeyBindings,
      battleSpeed: initialBattleSpeed,
      autoBattle: initialAutoBattle,
    };
    this.applyReducedMotion(initialReducedMotion);
    this.applyShakeStrength(initialShakeStrength);
    this.applyReduceFlashes(initialReduceFlashes);
    this.applyTextScale(initialTextScale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = initialLang;
    }
    this.stage.setBattleSpeed(initialBattleSpeed);
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): GameUiSnapshot => this.snapshot;

  private buildSnapshot(): GameUiSnapshot {
    return {
      save: this.save,
      savedRun: this.savedRun,
      run: this.run,
      lobbyUi: this.lobbyUi,
      battleUi: this.battleUi,
      settings: {
        open: this.settingsOpen,
        muted: soundFx.isMuted(),
        musicVolume: soundFx.getMusicVolume(),
        sfxVolume: soundFx.getSfxVolume(),
        uiVolume: soundFx.getUiVolume(),
        reducedMotion: this.battleUi.reducedMotion,
        shakeStrength: this.battleUi.shakeStrength,
        reduceFlashes: this.battleUi.reduceFlashes,
        textScale: this.textScale,
        lang: this.battleUi.lang,
        keyBindings: this.battleUi.keyBindings,
        lastInputDevice: this.battleUi.lastInputDevice,
        saveReadOnly: !this.saveCanOverwrite,
        resetConfirmArmed: this.resetConfirmArmed,
        crazyGamesEnv: isCrazyGamesEnv(),
      },
      skillPicker: this.skillPicker,
      endingCutsceneStep: this.endingCutsceneStep,
      towerLoading: this.towerLoading,
    };
  }

  private emitSnapshotOnly(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  private loadScreenModule(key: ScreenModuleKey): Promise<unknown> {
    if (this.loadedScreenModules.has(key)) return Promise.resolve();
    const existing = this.inflightModuleLoads.get(key);
    if (existing) return existing;

    let promise: Promise<unknown>;
    switch (key) {
      case 'tower':
        promise = Promise.resolve();
        break;
      case 'units':
        promise = import('./screens/UnitsScreen');
        break;
      case 'skills':
        promise = import('./screens/SkillsScreen');
        break;
      case 'parts':
        promise = import('./screens/SoulPartsScreen');
        break;
      case 'gacha':
        promise = import('./screens/GachaScreen');
        break;
      case 'forge':
        promise = import('./screens/ForgeScreen');
        break;
      case 'runPhases':
        promise = import('./screens/RunPhasesScreen');
        break;
      case 'battleHud':
        promise = import('./screens/BattleHudScreen');
        break;
      case 'endingCutscene':
        promise = import('./components/EndingCutsceneModal');
        break;
    }

    const wrapped = promise
      .then((mod) => {
        this.loadedScreenModules.add(key);
        this.inflightModuleLoads.delete(key);
        return mod;
      })
      .catch((err) => {
        this.inflightModuleLoads.delete(key);
        throw err;
      });
    this.inflightModuleLoads.set(key, wrapped);
    return wrapped;
  }

  private waitNextPaint(capMs = 120): Promise<void> {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(capTimer);
        resolve();
      };
      const capTimer = window.setTimeout(done, capMs);
      window.requestAnimationFrame(() => window.requestAnimationFrame(done));
    });
  }

  private isLobbyTabReady(tab: LobbyTab): boolean {
    return (
      this.loadedScreenModules.has(tab) &&
      this.stage.hasBackdropCached(LOBBY_TAB_BACKDROP[tab])
    );
  }

  private emit(): void {
    let pendingLobbyTabPrep: LobbyTab | null = null;
    let pendingRaidSortiePrep = false;
    let pendingAscensionPrep: { difficulty: TowerDifficulty } | null = null;
    let pendingTowerPhasePrep: { title: string; modules: ScreenModuleKey[] } | null = null;

    if (!this.run) {
      this.lastPreparedRunFloor = -1;
      this.lastPreparedRunPhase = null;
      this.lastPreparedRunDifficulty = null;
      if (this.towerLoading?.scope === 'tower') {
        this.towerLoading = null;
        this.towerEntrySeq += 1;
      }

      const tab = this.lobbyUi.tab;
      if (tab !== this.lastPreparedLobbyTab) {
        this.lastPreparedLobbyTab = tab;
        const firstVisit = !this.visitedLobbyTabs.has(tab);
        this.visitedLobbyTabs.add(tab);
        if ((firstVisit || !this.isLobbyTabReady(tab)) && !this.towerLoading) {
          this.towerLoading = {
            active: true,
            fading: false,
            scope: 'lobby',
            title: LOBBY_TAB_LOAD_TITLE[tab],
            phase: 'LOADING SCREEN & ARTWORK...',
            progress: 18,
          };
          pendingLobbyTabPrep = tab;
        }
      }

      if (this.lobbyUi.newRunModalOpen) {
        if (!this.lastPreparedRaidSortie) {
          this.lastPreparedRaidSortie = true;
          const firstSortie = !this.visitedRaidSortie;
          this.visitedRaidSortie = true;
          if (firstSortie && !this.towerLoading) {
            this.towerLoading = {
              active: true,
              fading: false,
              scope: 'lobby',
              title: 'PREPARING RAID SORTIE',
              phase: 'DECODING SQUAD & RELICS...',
              progress: 24,
            };
            pendingRaidSortiePrep = true;
          }
        }
      } else {
        this.lastPreparedRaidSortie = false;
      }
    } else {
      const prevRunPhase = this.lastPreparedRunPhase;
      const prevDifficulty = this.lastPreparedRunDifficulty;
      const floorChanged =
        this.run.floor !== this.lastPreparedRunFloor || this.run.phase !== prevRunPhase;
      const difficultyChanged = (this.run.difficulty ?? 'normal') !== prevDifficulty;
      const enteringBattle = prevRunPhase !== 'combat' && this.run.phase === 'combat';
      const enteringAscensionCutscene =
        this.run.phase === 'ascension' &&
        !this.run.endingCutsceneSeen &&
        this.endingCutsceneStep < 3 &&
        (floorChanged || difficultyChanged);
      this.lastPreparedRunFloor = this.run.floor;
      this.lastPreparedRunPhase = this.run.phase;
      this.lastPreparedRunDifficulty = this.run.difficulty ?? 'normal';
      if (enteringAscensionCutscene) {
        this.cutsceneReadyFired = false;
        const diff = this.run.difficulty ?? 'normal';
        this.towerLoading = {
          active: true,
          fading: false,
          scope: 'tower',
          title: diff === 'nightmare' ? 'NIGHTMARE B120F · SUMMIT' : 'MEGATOWER B120F · SUMMIT',
          phase: 'BUFFERING ENDING CUTSCENE...',
          progress: 20,
        };
        pendingAscensionPrep = { difficulty: diff };
      } else if (floorChanged && !this.towerLoading) {
        const modKey: ScreenModuleKey = this.run.phase === 'combat' ? 'battleHud' : 'runPhases';
        const needsPrep =
          enteringBattle ||
          !this.loadedScreenModules.has(modKey) ||
          !this.stage.hasBackdropCached(this.run.backdropId) ||
          !assetPrewarmer.areAllReady(this.getInitialVisibleAssetUrls());
        if (needsPrep) {
          const title =
            this.run.phase === 'combat' && this.run.combat?.enemy
              ? `ENGAGING ${this.run.combat.enemy.name.toUpperCase()}`
              : `ENTERING FLOOR B${this.run.floor}F`;
          this.towerLoading = {
            active: true,
            fading: false,
            scope: 'tower',
            title,
            phase: enteringBattle ? 'SYNCING BATTLE STAGE...' : 'LOADING ARENA & ARTWORK...',
            progress: 22,
          };
          pendingTowerPhasePrep = { title, modules: [modKey] };
        }
      }
    }

    const tut = this.save.tutorialStage;
    if (
      this.run?.phase === 'picker' &&
      this.run.floor >= 2 &&
      !this.save.tutorialRewardClaimed
    ) {
      const res = grantTutorialCompletionReward(this.save);
      this.save = { ...res.save, tutorialStage: 'reward_popup' };
      soundFx.playVictory(0.04);
      this.persistSave();
    } else if (
      this.run?.phase === 'picker' &&
      this.run.floor >= 2 &&
      (tut === 'combat_skill' || tut === 'combat_combo' || tut === 'combat_switch' || tut === 'combat_endturn')
    ) {
      this.save = { ...this.save, tutorialStage: 'picker_sector' };
      this.persistSave();
    }
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
    this.lastSyncPromise = this.syncStage();
    this.scheduleAutoBattleTick();

    if (pendingLobbyTabPrep) {
      void this.prepareLobbyTabEntry(pendingLobbyTabPrep);
    } else if (pendingRaidSortiePrep) {
      void this.prepareRaidSortie();
    } else if (pendingAscensionPrep) {
      void this.prepareAscensionCutscene(pendingAscensionPrep.difficulty);
    } else if (pendingTowerPhasePrep) {
      void this.prepareTowerEntry(pendingTowerPhasePrep.title, pendingTowerPhasePrep.modules);
    }
  }

  private async prepareScreenEntry(opts: {
    scope: 'lobby' | 'tower';
    title: string;
    modules: ScreenModuleKey[];
    urls: string[];
    minDisplayMs?: number;
    stillValid: () => boolean;
  }): Promise<void> {
    if (!opts.stillValid()) return;
    const seq = ++this.towerEntrySeq;
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const setLoader = (progress: number, phase: string, fading = false) => {
      if (seq !== this.towerEntrySeq || !opts.stillValid()) return;
      this.towerLoading = {
        active: true,
        fading,
        scope: opts.scope,
        title: opts.title,
        phase,
        progress,
      };
      this.emitSnapshotOnly();
    };

    try {
      if (opts.modules.length > 0) {
        setLoader(22, 'LOADING SCREEN MODULE...');
        await Promise.all(opts.modules.map((m) => this.loadScreenModule(m)));
        if (seq !== this.towerEntrySeq || !opts.stillValid()) return;
      }

      setLoader(48, 'RENDERING 2D STAGE...');
      if (typeof window !== 'undefined') {
        await Promise.race([
          this.lastSyncPromise,
          new Promise<void>((resolve) => window.setTimeout(resolve, 2400)),
        ]);
      } else {
        await this.lastSyncPromise;
      }
      if (seq !== this.towerEntrySeq || !opts.stillValid()) return;

      setLoader(68, 'DECODING SCREEN ARTWORK...');
      await assetPrewarmer.preloadAndWait(
        opts.urls,
        (done, total) => {
          const frac = total > 0 ? done / total : 1;
          setLoader(Math.round(68 + frac * 28), 'DECODING SCREEN ARTWORK...');
        },
        2400,
      );
      if (seq !== this.towerEntrySeq || !opts.stillValid()) return;

      const minMs = opts.minDisplayMs ?? 0;
      if (minMs > 0 && typeof window !== 'undefined') {
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        if (elapsed < minMs) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, Math.ceil(minMs - elapsed)));
          if (seq !== this.towerEntrySeq || !opts.stillValid()) return;
        }
      }

      setLoader(100, 'READY!');
      await this.waitNextPaint(120);
      if (seq !== this.towerEntrySeq || !opts.stillValid()) return;

      this.towerLoading = {
        active: true,
        fading: true,
        scope: opts.scope,
        title: opts.title,
        phase: 'READY!',
        progress: 100,
      };
      this.emitSnapshotOnly();
      if (typeof window !== 'undefined') {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
      }
    } finally {
      if (seq === this.towerEntrySeq) {
        this.towerLoading = null;
        this.emitSnapshotOnly();
        this.scheduleAutoBattleTick();
      }
    }
  }

  private prepareLobbyTabEntry(tab: LobbyTab): Promise<void> {
    return this.prepareScreenEntry({
      scope: 'lobby',
      title: LOBBY_TAB_LOAD_TITLE[tab],
      modules: [tab],
      urls: this.getLobbyTabAssetUrls(tab),
      minDisplayMs: 240,
      stillValid: () => !this.run && this.lobbyUi.tab === tab,
    });
  }

  private prepareRaidSortie(): Promise<void> {
    return this.prepareScreenEntry({
      scope: 'lobby',
      title: 'PREPARING RAID SORTIE',
      modules: [],
      urls: this.getRaidSortieAssetUrls(),
      minDisplayMs: 220,
      stillValid: () => !this.run && this.lobbyUi.newRunModalOpen,
    });
  }

  private prepareTowerEntry(
    title: string,
    modules: ScreenModuleKey[] = ['runPhases', 'battleHud'],
  ): Promise<void> {
    if (this.run) {
      this.lastPreparedRunFloor = this.run.floor;
      this.lastPreparedRunPhase = this.run.phase;
    }
    return this.prepareScreenEntry({
      scope: 'tower',
      title,
      modules,
      urls: this.getInitialVisibleAssetUrls(),
      minDisplayMs: 260,
      stillValid: () => Boolean(this.run),
    });
  }

  private async prepareAscensionCutscene(difficulty: TowerDifficulty): Promise<void> {
    if (!this.run || this.run.phase !== 'ascension') return;
    const seq = ++this.towerEntrySeq;
    const gateSeq = ++this.summonGateSeq;
    const isNightmare = difficulty === 'nightmare';
    const title = isNightmare ? 'NIGHTMARE B120F · SUMMIT' : 'MEGATOWER B120F · SUMMIT';
    const videoUrl = assetUrl(
      isNightmare ? 'cutscenes/tower-ending-nightmare.mp4' : 'cutscenes/tower-ending-b120.mp4',
    );
    const setLoader = (progress: number, phase: string, fading = false) => {
      if (seq !== this.towerEntrySeq || gateSeq !== this.summonGateSeq) return;
      if (!this.run || this.run.phase !== 'ascension') return;
      this.towerLoading = {
        active: true,
        fading,
        scope: 'tower',
        title,
        phase,
        progress,
      };
      this.emitSnapshotOnly();
    };

    try {
      setLoader(28, 'LOADING ENDING MODULE...');
      await Promise.all([
        this.loadScreenModule('runPhases'),
        this.loadScreenModule('endingCutscene'),
      ]);
      if (seq !== this.towerEntrySeq || !this.run || this.run.phase !== 'ascension') return;

      setLoader(46, 'SYNCING TOWER STAGE...');
      await this.lastSyncPromise;
      if (seq !== this.towerEntrySeq || !this.run || this.run.phase !== 'ascension') return;

      let videoDone = false;
      let artDone = false;
      const syncProgress = () => {
        const pct = 46 + (videoDone ? 28 : 10) + (artDone ? 12 : 4);
        setLoader(Math.min(86, pct), 'BUFFERING ENDING CUTSCENE...');
      };
      setLoader(50, 'BUFFERING ENDING CUTSCENE...');
      await Promise.all([
        assetPrewarmer.preloadVideoUrl(videoUrl, 6000).then(() => {
          videoDone = true;
          syncProgress();
        }),
        assetPrewarmer.preloadAndWait(this.getInitialVisibleAssetUrls(), undefined, 3500).then(() => {
          artDone = true;
          syncProgress();
        }),
      ]);
      if (seq !== this.towerEntrySeq || !this.run || this.run.phase !== 'ascension') return;

      setLoader(90, 'PRIMING VIDEO FRAME...');
      if (!this.cutsceneReadyFired && typeof window !== 'undefined') {
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(capTimer);
            if (this.summonReadyWaiter === done) {
              this.summonReadyWaiter = null;
            }
            resolve();
          };
          const capTimer = window.setTimeout(done, this.battleUi.reducedMotion ? 80 : 1500);
          this.summonReadyWaiter = done;
        });
      }
      if (seq !== this.towerEntrySeq || !this.run || this.run.phase !== 'ascension') return;

      setLoader(100, 'READY!');
      await this.waitNextPaint(120);
      if (seq !== this.towerEntrySeq || !this.run || this.run.phase !== 'ascension') return;
      setLoader(100, 'READY!', true);
      if (typeof window !== 'undefined') {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
      }
    } finally {
      if (seq === this.towerEntrySeq) {
        this.towerLoading = null;
        this.emitSnapshotOnly();
      }
    }
  }

  private async syncStage(): Promise<void> {
    if (!this.run) {
      soundFx.setBgm('lobby');
      this.stage.pinSquadTextures(this.save.teamIds);
      if (this.lobbyUi.tab === 'tower') {
        if (this.lobbyUi.newRunModalOpen) {
          if (this.lobbyUi.newRunTab === 'roster') {
            await this.stage.showLobbyPreview(
              [this.save.teamIds[1], this.save.teamIds[0], this.save.teamIds[2]],
              'lobby-sanctum',
              'sortie',
            );
          } else {
            await this.stage.showLobbyPreview([], 'lobby-sanctum', 'lobby');
          }
        } else {
          await this.stage.showLobbyPreview(
            [this.save.teamIds[1], this.save.teamIds[0], this.save.teamIds[2]],
            'lobby-sanctum',
            'lobby',
          );
        }
      } else if (this.lobbyUi.tab === 'units') {
        await this.stage.showLobbyPreview([], 'bg-units');
      } else if (this.lobbyUi.tab === 'skills') {
        await this.stage.showLobbyPreview([], 'bg-skills');
      } else if (this.lobbyUi.tab === 'parts') {
        await this.stage.showLobbyPreview([], 'bg-parts');
      } else if (this.lobbyUi.tab === 'gacha') {
        await this.stage.showLobbyPreview([], 'bg-gacha');
      } else {
        await this.stage.showLobbyPreview([], 'bg-forge');
      }
      return;
    }

    const squadIds = this.run.slots.map((s) => s.chibiId);
    const immediateEnemyIds = this.run.roomChoices
      .map((r) => r.enemyId)
      .filter((id): id is string => Boolean(id));
    const sectorPool = getChapterEnemyPool(this.run.backdropId);
    const sectorEnemyIds = Array.from(
      new Set([...immediateEnemyIds, ...sectorPool.enemyIds, sectorPool.bossId]),
    );
    const upcomingBackdrops = Array.from(
      new Set([
        this.run.backdropId,
        ...(this.run.pendingRouteChoices ?? []).map((r) => r.backdropId),
        getChapterBackdropId(this.run.floor + 10),
      ]),
    );

    // Warm active run/combat UI illustrations once per session so floor switches never pop in progressively
    this.stage.warmDomImages(
      [
        artUrl(ART_MANIFEST.uiKit.runGateBattle),
        artUrl(ART_MANIFEST.uiKit.runGateSafe),
        artUrl(ART_MANIFEST.uiKit.runGateTreasure),
        artUrl(ART_MANIFEST.uiKit.runGateMystery),
        artUrl(ART_MANIFEST.uiKit.runGateBoss),
        artUrl(ART_MANIFEST.uiKit.runRoomEvent),
        artUrl(ART_MANIFEST.uiKit.runRoomShop),
        artUrl(ART_MANIFEST.uiKit.runRoomRest),
        artUrl(ART_MANIFEST.uiKit.runRoomTreasure),
        artUrl(ART_MANIFEST.uiKit.runRoomShrine),
        artUrl(ART_MANIFEST.uiKit.runPathBanner),
        artUrl(ART_MANIFEST.uiKit.runPathSigil),
        artUrl(ART_MANIFEST.uiKit.battleBtnStrikeV2),
        artUrl(ART_MANIFEST.uiKit.battleBtnEndturn),
      ],
      true,
    );

    if (this.run.phase === 'combat' && this.run.combat) {
      soundFx.setBgm(this.run.combat.enemy.isBoss ? 'boss' : 'combat');
      this.stage.pinSquadTextures(squadIds);
      await this.stage.syncCombat(this.run.combat, this.run.backdropId);
      this.stage.prefetchRunAssets(squadIds, sectorEnemyIds, upcomingBackdrops);
      return;
    }

    soundFx.setBgm(this.run.phase === 'ascension' ? 'boss' : 'run');
    // Only the multi-path Floor Picker displays the living PixiJS Lead Hero + Crossroads Sigil.
    // Boss Chamber (single oversized Boss Gate) and all other non-combat phases render cleanly over the world backdrop.
    const isSingleBossGate = this.run.floor % 10 === 0 || this.run.roomChoices.length <= 1;
    if (this.run.phase !== 'picker' || isSingleBossGate) {
      await this.stage.showLobbyPreview([], this.run.backdropId);
      this.stage.prefetchRunAssets(squadIds, sectorEnemyIds, upcomingBackdrops);
      return;
    }
    const portalColors = this.run.roomChoices.map((choice) => {
      if (choice.masked) return 0xc084fc;
      if (choice.kind === 'boss') return 0xff1e5a;
      if (choice.kind === 'elite') return 0xfbbf24;
      if (choice.kind === 'combat') return 0x00e5ff;
      if (choice.kind === 'treasure' || choice.kind === 'shop') return 0xf3e600;
      if (choice.kind === 'rest' || choice.kind === 'shrine') return 0x34d399;
      if (choice.kind === 'event') {
        if (choice.signalTier === 'green') return 0x34d399;
        if (choice.signalTier === 'crimson') return 0xff1e5a;
        return 0xc084fc;
      }
      return 0x00e5ff;
    });
    await this.stage.showRunStage(this.run.slots[0].chibiId, this.run.backdropId, portalColors);
    this.stage.prefetchRunAssets(squadIds, sectorEnemyIds, upcomingBackdrops);
  }

  private getInitialVisibleAssetUrls(): string[] {
    const urls = new Set<string>([
      artUrl(ART_MANIFEST.uiKit.logo),
      artUrl(ART_MANIFEST.currencies.gold),
      artUrl(ART_MANIFEST.currencies.gem),
      artUrl(ART_MANIFEST.currencies.essence),
      artUrl(ART_MANIFEST.uiKit.iconSettings),
    ]);

    for (const cid of this.save.teamIds) {
      urls.add(chibiIdleUrl(cid));
      const cDef = getChibiById(cid);
      urls.add(artUrl(ART_MANIFEST.stats[cDef.archetype]));
    }

    if (!this.run) {
      for (const path of [
        ART_MANIFEST.uiKit.iconTower,
        ART_MANIFEST.uiKit.iconUnits,
        ART_MANIFEST.uiKit.iconSkills,
        ART_MANIFEST.uiKit.iconParts,
        ART_MANIFEST.uiKit.iconGacha,
        ART_MANIFEST.uiKit.iconForge,
        ART_MANIFEST.uiKit.towerBtnRank,
        ART_MANIFEST.uiKit.towerBtnCodex,
        ART_MANIFEST.uiKit.towerBtnDaily,
        ART_MANIFEST.uiKit.towerBtnCombo,
        ART_MANIFEST.uiKit.towerBtnLogin,
        ART_MANIFEST.uiKit.towerPresetBar,
        ART_MANIFEST.uiKit.towerMissionTicket,
        ART_MANIFEST.uiKit.btnDeployBase,
        ART_MANIFEST.uiKit.accentHazardStripe,
        ART_MANIFEST.uiKit.iconDeploySword,
        ART_MANIFEST.uiKit.accentLightningYellow,
        ART_MANIFEST.uiKit.gachaIconCrystal,
      ]) {
        urls.add(artUrl(path));
      }
      return Array.from(urls);
    }

    for (const path of [
      ART_MANIFEST.uiKit.logo,
      ART_MANIFEST.hud.apOrb,
      ART_MANIFEST.hud.backpack,
      ART_MANIFEST.hud.crossCombo,
      ART_MANIFEST.hud.switchJob,
      ART_MANIFEST.hud.enemyNuke,
      ART_MANIFEST.uiKit.runBannerHeader,
      ART_MANIFEST.uiKit.runHeaderGold,
      ART_MANIFEST.uiKit.battleBtnStrike,
      ART_MANIFEST.uiKit.battleBtnStrikeV2,
      ART_MANIFEST.uiKit.battleBtnEndturn,
      ART_MANIFEST.uiKit.battleSkillCard,
      ART_MANIFEST.uiKit.popSkillCard,
      ART_MANIFEST.uiKit.popEnemyBar,
      ART_MANIFEST.uiKit.battlePartyFrameActive,
      ART_MANIFEST.uiKit.battlePartyFrameReady,
      ART_MANIFEST.uiKit.runPathBanner,
      ART_MANIFEST.uiKit.runPathSigil,
      ART_MANIFEST.uiKit.runGateBattle,
      ART_MANIFEST.uiKit.runGateSafe,
      ART_MANIFEST.uiKit.runGateTreasure,
      ART_MANIFEST.uiKit.runGateMystery,
      ART_MANIFEST.uiKit.runGateBoss,
      ART_MANIFEST.uiKit.runRoomEvent,
      ART_MANIFEST.uiKit.runRoomShop,
      ART_MANIFEST.uiKit.runRoomRest,
      ART_MANIFEST.uiKit.runRoomTreasure,
      ART_MANIFEST.uiKit.runRoomShrine,
    ]) {
      urls.add(artUrl(path));
    }
    for (const slot of this.run.combat?.slots ?? this.run.slots ?? []) {
      urls.add(chibiIdleUrl(slot.chibiId));
      const cDef = getChibiById(slot.chibiId);
      urls.add(artUrl(ART_MANIFEST.stats[cDef.archetype]));
    }
    for (const skill of this.run.combat?.skills ?? this.run.equippedSkills ?? []) {
      urls.add(artUrl(customSkillIconPath(skill.skillId)));
    }
    for (const room of this.run.roomChoices ?? []) {
      if (room.enemyId) {
        urls.add(chibiIdleUrl(room.enemyId));
      }
    }
    if (this.run.combat?.enemy?.chibiId) {
      urls.add(chibiIdleUrl(this.run.combat.enemy.chibiId));
    }
    return Array.from(urls);
  }

  private getLobbyTabAssetUrls(tab: LobbyTab): string[] {
    const urls = new Set<string>([
      artUrl(ART_MANIFEST.uiKit.logo),
      artUrl(ART_MANIFEST.currencies.gold),
      artUrl(ART_MANIFEST.currencies.gem),
      artUrl(ART_MANIFEST.currencies.essence),
      artUrl(ART_MANIFEST.uiKit.iconTower),
      artUrl(ART_MANIFEST.uiKit.iconUnits),
      artUrl(ART_MANIFEST.uiKit.iconSkills),
      artUrl(ART_MANIFEST.uiKit.iconParts),
      artUrl(ART_MANIFEST.uiKit.iconGacha),
      artUrl(ART_MANIFEST.uiKit.iconForge),
      artUrl(ART_MANIFEST.stats.STR),
      artUrl(ART_MANIFEST.stats.AGI),
      artUrl(ART_MANIFEST.stats.INT),
      artUrl(ART_MANIFEST.stats.MHP),
      artUrl(ART_MANIFEST.stats.SKILL),
    ]);

    if (tab === 'tower') {
      return this.getInitialVisibleAssetUrls();
    }

    if (tab === 'units') {
      for (const path of [
        ART_MANIFEST.uiKit.unitsStarGold,
        ART_MANIFEST.uiKit.unitsStarRed,
        ART_MANIFEST.uiKit.unitsStarPrism,
        ART_MANIFEST.uiKit.unitsStarApex,
        ART_MANIFEST.uiKit.unitsIconStr,
        ART_MANIFEST.uiKit.unitsIconAgi,
        ART_MANIFEST.uiKit.unitsIconInt,
        ART_MANIFEST.uiKit.unitsIconMhp,
        ART_MANIFEST.uiKit.unitsPodiumBase,
        ART_MANIFEST.uiKit.loadoutRosterCard,
        ART_MANIFEST.uiKit.loadoutRosterCardActive,
      ]) {
        urls.add(artUrl(path));
      }
      for (const c of CHIBI_CATALOG) {
        if (this.save.owned[c.id] || urls.size < 28) {
          urls.add(chibiIdleUrl(c.id));
        }
      }
      assetPrewarmer.enqueue(CHIBI_CATALOG.map((c) => chibiIdleUrl(c.id)));
      return Array.from(urls);
    }

    if (tab === 'skills') {
      for (const path of [
        ART_MANIFEST.uiKit.battleSkillCard,
        ART_MANIFEST.uiKit.popSkillCard,
        ART_MANIFEST.uiKit.loadoutPillActive,
        ART_MANIFEST.uiKit.loadoutTabActive,
      ]) {
        urls.add(artUrl(path));
      }
      for (const sk of SKILL_CATALOG) {
        if (this.save.ownedSkills[sk.id] || urls.size < 28) {
          urls.add(artUrl(customSkillIconPath(sk.id)));
        }
      }
      assetPrewarmer.enqueue(SKILL_CATALOG.map((sk) => artUrl(customSkillIconPath(sk.id))));
      return Array.from(urls);
    }

    if (tab === 'parts') {
      for (const path of [
        ART_MANIFEST.uiKit.partsIconDiamond,
        ART_MANIFEST.uiKit.partsIconSparkle,
        ART_MANIFEST.uiKit.partsSlotWeapon,
        ART_MANIFEST.uiKit.partsSlotHelm,
        ART_MANIFEST.uiKit.partsSlotAccessory,
        ART_MANIFEST.uiKit.partsSlotArmor,
        ART_MANIFEST.uiKit.partsSlotWings,
        ART_MANIFEST.uiKit.partsSlotCore,
        ART_MANIFEST.uiKit.partsSigilFire,
        ART_MANIFEST.uiKit.partsSigilCrimson,
        ART_MANIFEST.uiKit.partsSigilCrown,
        ART_MANIFEST.uiKit.partsPedestalRing,
        ART_MANIFEST.uiKit.partsSocketFrame,
        ART_MANIFEST.uiKit.partsPassivePlate,
      ]) {
        urls.add(artUrl(path));
      }
      urls.add(chibiIdleUrl(this.save.teamIds[0]));
      for (const item of this.save.equipmentInventory ?? []) {
        if (urls.size < 28) {
          urls.add(artUrl(customEquipmentIconPath(item.defId)));
        }
      }
      assetPrewarmer.enqueue(
        (this.save.equipmentInventory ?? []).map((item) => artUrl(customEquipmentIconPath(item.defId))),
      );
      return Array.from(urls);
    }

    if (tab === 'gacha') {
      for (const path of [
        ART_MANIFEST.uiKit.gachaBgCosmic,
        ART_MANIFEST.uiKit.gachaTitleSlash,
        ART_MANIFEST.uiKit.gachaSparkleCluster,
        ART_MANIFEST.uiKit.gachaIconCrystal,
        ART_MANIFEST.uiKit.loadoutDiffNormal,
        ART_MANIFEST.uiKit.loadoutDiffNightmare,
      ]) {
        urls.add(artUrl(path));
      }
      return Array.from(urls);
    }

    // tab === 'forge'
    for (const path of [
      ART_MANIFEST.uiKit.forgeCheckmark,
      ART_MANIFEST.uiKit.loadoutRosterCard,
      ART_MANIFEST.uiKit.loadoutRosterCardActive,
      ART_MANIFEST.uiKit.loadoutTabActive,
      ART_MANIFEST.uiKit.loadoutTabInactive,
    ]) {
      urls.add(artUrl(path));
    }
    for (const c of CHIBI_CATALOG) {
      if (c.rarity >= 6 && urls.size < 28) urls.add(chibiIdleUrl(c.id));
    }
    for (const mat of MATERIAL_CATALOG) {
      urls.add(artUrl(mat.icon));
    }
    assetPrewarmer.enqueue(
      CHIBI_CATALOG.filter((c) => c.rarity >= 6).map((c) => chibiIdleUrl(c.id)),
    );
    return Array.from(urls);
  }

  private getRaidSortieAssetUrls(): string[] {
    const urls = new Set<string>([
      artUrl(ART_MANIFEST.uiKit.logo),
      artUrl(ART_MANIFEST.uiKit.sortieDeckFrame),
      artUrl(ART_MANIFEST.uiKit.sortieFloorRail),
      artUrl(ART_MANIFEST.uiKit.sortiePactChip),
      artUrl(ART_MANIFEST.uiKit.loadoutRosterCard),
      artUrl(ART_MANIFEST.uiKit.loadoutRosterCardActive),
      artUrl(ART_MANIFEST.uiKit.loadoutTabActive),
      artUrl(ART_MANIFEST.uiKit.loadoutTabInactive),
      artUrl(ART_MANIFEST.uiKit.loadoutBtnClose),
      artUrl(ART_MANIFEST.uiKit.loadoutBtnDeploy),
      artUrl(ART_MANIFEST.uiKit.loadoutBoltYellow),
      artUrl(ART_MANIFEST.uiKit.loadoutSparkleYellow),
      artUrl(ART_MANIFEST.uiKit.loadoutHeaderSlash),
      artUrl(ART_MANIFEST.stats.STR),
      artUrl(ART_MANIFEST.stats.AGI),
      artUrl(ART_MANIFEST.stats.INT),
      artUrl(ART_MANIFEST.stats.MHP),
    ]);
    for (const id of Object.keys(this.save.owned)) {
      urls.add(chibiIdleUrl(id));
    }
    for (const rid of this.save.unlockedArtifactIds ?? []) {
      urls.add(artUrl(customRelicIconPath(rid)));
    }
    return Array.from(urls);
  }

  private schedulePostBootPrewarm(): void {
    if (typeof window === 'undefined') return;
    // Start strictly AFTER initial boot & cgGameplayStart so CrazyGames initial load metrics stay lean,
    // while all Lobby lazy chunks, backdrops, & core icons decode silently in RAM.
    window.setTimeout(() => {
      this.stage.prewarmLobbyBackdrops();
      for (const mod of [
        'units',
        'skills',
        'parts',
        'gacha',
        'forge',
        'runPhases',
        'battleHud',
        'endingCutscene',
      ] as const) {
        void this.loadScreenModule(mod);
      }

      const uiKitUrls = Object.values(ART_MANIFEST.uiKit).map((p) => artUrl(p));
      const manifestUrls = getAllManifestPaths().map((p) => artUrl(p));
      const allChibiUrls = CHIBI_CATALOG.map((c) => chibiIdleUrl(c.id));
      const allSkillUrls = SKILL_CATALOG.map((s) => artUrl(customSkillIconPath(s.id)));
      const allMaterialUrls = MATERIAL_CATALOG.map((m) => artUrl(m.icon));
      const ownedEquipUrls = Array.from(
        new Set(
          (this.save.equipmentInventory ?? []).map((item) => artUrl(customEquipmentIconPath(item.defId))),
        ),
      );
      const relicUrls = (this.save.unlockedArtifactIds ?? []).map((id) => artUrl(customRelicIconPath(id)));

      this.stage.warmDomImages([
        ...uiKitUrls,
        ...manifestUrls,
        ...allChibiUrls,
        ...allSkillUrls,
        ...allMaterialUrls,
        ...ownedEquipUrls,
        ...relicUrls,
      ]);
      void assetPrewarmer.preloadVideoUrl(assetUrl('cutscenes/summon-standard.mp4'));
      void assetPrewarmer.preloadVideoUrl(assetUrl('cutscenes/summon-mythic.mp4'));
      void assetPrewarmer.preloadVideoUrl(assetUrl('cutscenes/tower-ending-b120.mp4'));
      void assetPrewarmer.preloadVideoUrl(assetUrl('cutscenes/tower-ending-nightmare.mp4'));
    }, 1200);
  }

  async init(onBootProgress?: (pct: number, phase: string) => void): Promise<void> {
    if (!this.keyHandlerBound && typeof window !== 'undefined') {
      this.keyHandlerBound = true;
      window.addEventListener('keydown', (e) => this.handleKeyDown(e));
      window.addEventListener(
        'pointerdown',
        () => {
          this.setLastInputDevice('pointer');
        },
        { passive: true },
      );

      this.stopGamepad = startGamepadPolling({
        onGamepadActive: () => this.setLastInputDevice('gamepad'),
        onButtonPress: (btn) => this.handleGamepadButton(btn),
        onDirection: (dir) => this.handleGamepadDirection(dir),
      });

      const warmAudio = () => soundFx.warmUp();
      window.addEventListener('pointerdown', warmAudio, { once: true, passive: true });
      window.addEventListener('keydown', warmAudio, { once: true, passive: true });

      this.cgMuted = cgIsMuteAudio();
      this.syncExternalMute();
      cgOnSettingsChange((s) => {
        this.cgMuted = s.muteAudio;
        this.syncExternalMute();
      });
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => this.syncExternalMute());
      }
      if (import.meta.env.DEV) {
        Object.assign(window, {
          previewEnding: (difficulty: TowerDifficulty = 'normal') => this.previewEndingDev(difficulty),
        });
      }
    }
    onBootProgress?.(45, 'SYNCING 2D ARENA & SQUAD...');
    await this.syncStage();
    onBootProgress?.(62, 'DECODING HUD ARTWORK...');
    const initialUrls = this.getInitialVisibleAssetUrls();
    await assetPrewarmer.preloadAndWait(
      initialUrls,
      (done, total) => {
        const frac = total > 0 ? done / total : 1;
        const pct = Math.round(62 + frac * 35);
        onBootProgress?.(pct, 'DECODING HUD ARTWORK...');
      },
      2800,
    );
    onBootProgress?.(98, 'FINALIZING RENDER...');
    this.schedulePostBootPrewarm();
  }

  dispose(): void {
    this.stopGamepad?.();
    this.stopGamepad = null;
  }

  private setLastInputDevice(device: InputDeviceKind): void {
    if (this.battleUi.lastInputDevice === device) return;
    this.battleUi = { ...this.battleUi, lastInputDevice: device };
    this.emit();
  }

  private previewEndingDev(difficulty: TowerDifficulty): void {
    const slots = buildEquippedSlots(this.save);
    const gear = getEquippedGearItems(this.save);
    const skills = getEquippedCombatSkills(this.save);
    const demoRun = startTowerRun(slots, 0, Math.random, [], gear, skills, 120120, undefined, difficulty, 100);
    this.run = {
      ...demoRun,
      floor: 120,
      phase: 'ascension',
      endingCutsceneSeen: false,
      defeatedBosses: 12,
      earnedGold: 12000,
      earnedGems: difficulty === 'nightmare' ? 1200 : 600,
      earnedEssence: 450,
      earnedArtifactShards: 30,
    };
    this.endingCutsceneStep = 0;
    this.lastPreparedRunPhase = null;
    this.lastPreparedRunDifficulty = null;
    this.emit();
  }

  private syncExternalMute(): void {
    const hidden = typeof document !== 'undefined' && document.hidden;
    soundFx.setExternalMute(this.cgMuted || hidden);
  }

  private readReducedMotionPref(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const stored = window.localStorage.getItem(REDUCED_MOTION_STORAGE_KEY);
      if (stored === '1') return true;
      if (stored === '0') return false;
    } catch {
      // Ignore storage errors
    }
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  private readShakeStrengthPref(): number {
    if (typeof window === 'undefined') return 1;
    try {
      const raw = window.localStorage.getItem(SHAKE_STRENGTH_STORAGE_KEY);
      if (raw === null) return 1;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
    } catch {
      return 1;
    }
  }

  private readReduceFlashesPref(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(REDUCE_FLASHES_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private readTextScalePref(): UiTextScale {
    if (typeof window === 'undefined') return 1;
    try {
      const n = Number(window.localStorage.getItem(TEXT_SCALE_STORAGE_KEY));
      if (n === 1.25 || n === 1.5 || n === 2) return n;
      return 1;
    } catch {
      return 1;
    }
  }

  private applyShakeStrength(strength01: number): void {
    this.stage.setShakeStrength(strength01);
  }

  private applyReduceFlashes(enabled: boolean): void {
    this.stage.setReduceFlashes(enabled);
  }

  private applyTextScale(scale: UiTextScale): void {
    if (typeof document === 'undefined') return;
    document.documentElement.style.setProperty('--ctr-text-scale', String(scale));
    document.documentElement.classList.toggle('ctr-scaled-text', scale > 1);
  }

  private readBattleSpeedPref(): 1 | 1.5 {
    if (typeof window === 'undefined') return 1;
    try {
      const val = window.localStorage.getItem(BATTLE_SPEED_STORAGE_KEY);
      if (val === '1.5') return 1.5;
      return 1;
    } catch {
      return 1;
    }
  }

  private readAutoBattlePref(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(AUTO_BATTLE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private applyReducedMotion(enabled: boolean): void {
    this.stage.setReducedMotion(enabled);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('ctr-reduced-motion', enabled);
    }
  }

  private readStorage(): string | null {
    try {
      return window.localStorage.getItem(META_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private readBackupStorage(): string | null {
    try {
      return window.localStorage.getItem(META_BACKUP_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private quarantineCorruptSave(raw: string | null): void {
    if (!raw) return;
    try {
      window.localStorage.setItem(META_CORRUPT_QUARANTINE_KEY, raw);
    } catch {
      // Ignore storage quota errors
    }
  }

  private readRunStorage(): string | null {
    try {
      return window.localStorage.getItem(RUN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private readRunBackupStorage(): string | null {
    try {
      return window.localStorage.getItem(RUN_BACKUP_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private persistSave(): void {
    if (!this.saveCanOverwrite) return;
    try {
      const prev = window.localStorage.getItem(META_STORAGE_KEY);
      if (prev && (prev === this.lastValidMetaJson || loadMetaSaveSafe(prev).status === 'ok')) {
        window.localStorage.setItem(META_BACKUP_STORAGE_KEY, prev);
      }
      const serialized = serializeMetaSave(this.save);
      window.localStorage.setItem(META_STORAGE_KEY, serialized);
      this.lastValidMetaJson = serialized;
    } catch {
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: 'Storage full · Could not save profile.',
      };
    }
  }

  private persistRun(overrideRun?: TowerRunState | null): void {
    if (!this.runCanOverwrite) return;
    const targetRun = overrideRun !== undefined ? overrideRun : this.run;
    try {
      if (targetRun && targetRun.phase !== 'summary') {
        const prev = window.localStorage.getItem(RUN_STORAGE_KEY);
        if (prev && (prev === this.lastValidRunJson || loadTowerRun(prev))) {
          window.localStorage.setItem(RUN_BACKUP_STORAGE_KEY, prev);
        }
        const serialized = serializeTowerRun(targetRun);
        window.localStorage.setItem(RUN_STORAGE_KEY, serialized);
        this.lastValidRunJson = serialized;
        this.savedRun = targetRun;
      } else {
        window.localStorage.removeItem(RUN_STORAGE_KEY);
        window.localStorage.removeItem(RUN_BACKUP_STORAGE_KEY);
        this.lastValidRunJson = null;
        this.savedRun = null;
      }
    } catch {
      this.lobbyUi = {
        ...this.lobbyUi,
        saveNotice: 'Storage full · Run autosave failed.',
      };
      this.battleUi = {
        ...this.battleUi,
        saveNotice: 'Storage full · Run autosave failed.',
      };
    }
  }

  private getCombatActionRng(): () => number {
    const run = this.run;
    const combat = run?.combat;
    if (!run || !combat || typeof run.runSeed !== 'number' || !Number.isFinite(run.runSeed)) {
      return Math.random;
    }
    const nextSeq = (combat.actionSeq ?? 0) + 1;
    this.pendingCombatActionSeq = nextSeq;
    const salt = (9000 + Math.imul(combat.turn, 0x10001) + nextSeq) >>> 0;
    return createSeededRng(deriveSubSeed(run.runSeed, run.floor, salt));
  }

  private commitRunSummaryToMeta(summaryRun: TowerRunState): TowerRunState {
    if (this.runCompletionCommitted || !summaryRun.summary) return summaryRun;
    this.runCompletionCommitted = true;
    const prevSave = this.save;
    const preview = previewRunMilestoneGems(prevSave, summaryRun.summary);
    const nextSave = applyRunCompletion(prevSave, summaryRun.summary);
    this.save = nextSave;

    const newlyUnlocked: string[] = [];
    if (!prevSave.nightmareUnlocked && nextSave.nightmareUnlocked) {
      newlyUnlocked.push('Nightmare Tower Unlocked!');
    }
    const isNm = summaryRun.summary.difficulty === 'nightmare';
    if (!isNm && nextSave.bestFloor > prevSave.bestFloor) {
      newlyUnlocked.push(`New Best Floor: B${nextSave.bestFloor}F`);
    } else if (isNm && (nextSave.nightmareBestFloor ?? 0) > (prevSave.nightmareBestFloor ?? 0)) {
      newlyUnlocked.push(`New Nightmare Best: B${nextSave.nightmareBestFloor}F`);
    }
    if (preview.firstClearFloors.length > 0) {
      newlyUnlocked.push(`First Clear Bonus (${preview.firstClearFloors.map((f) => `B${f}F`).join(', ')})`);
    }
    if (preview.chibiMasteryCount > 0) {
      newlyUnlocked.push(`Chibi Mastery Milestone ×${preview.chibiMasteryCount}`);
    }

    const enrichedSummary = {
      ...summaryRun.summary,
      firstClearMilestoneGems: preview.firstClearGems,
      firstClearFloors: preview.firstClearFloors,
      chibiMasteryGems: preview.chibiMasteryGems,
      chibiMasteryCount: preview.chibiMasteryCount,
      ...(newlyUnlocked.length > 0 ? { newlyUnlocked } : {}),
    };
    this.persistSave();
    if (
      summaryRun.summary.reachedFloor >= 1 &&
      (summaryRun.summary.floorsCleared ?? 1) >= 1
    ) {
      void submitLeaderboardScore({
        difficulty: summaryRun.summary.difficulty ?? 'normal',
        bestFloor: summaryRun.summary.reachedFloor,
        floorsCleared: summaryRun.summary.floorsCleared ?? 1,
        squadChibiIds: summaryRun.summary.squadChibiIds ?? this.save.teamIds,
        combatPower: computeMetaCombatPower(this.save),
      });
    }
    return { ...summaryRun, summary: enrichedSummary };
  }

  private setActionBanner(
    label: string | null,
    tag: string | null = null,
    tone: ActionBannerTone = 'cyan',
    durationMs = 920,
  ): void {
    if (this.bannerTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }
    this.battleUi = {
      ...this.battleUi,
      lastActionLabel: label,
      lastActionTag: tag,
      lastActionTone: tone,
    };
    if (label && typeof window !== 'undefined') {
      this.bannerTimeoutId = window.setTimeout(() => {
        this.bannerTimeoutId = null;
        if (this.battleUi.lastActionLabel === label) {
          this.battleUi = { ...this.battleUi, lastActionLabel: null, lastActionTag: null };
          this.emit();
        }
      }, durationMs);
    }
  }

  private getTopOverlay():
    | 'settings'
    | 'gacha-summon'
    | 'gacha-results'
    | 'lobby-detail'
    | 'forge-recipe'
    | 'gacha-rates'
    | 'combo-book'
    | 'leaderboard'
    | 'codex'
    | 'missions'
    | 'login-modal'
    | 'lobby-guide'
    | 'new-run'
    | 'battle-guide'
    | 'skill-picker'
    | 'retreat-confirm'
    | 'run-menu'
    | 'backpack'
    | null {
    if (this.settingsOpen) return 'settings';
    if (!this.run) {
      if (this.lobbyUi.gachaSummoning) return 'gacha-summon';
      if (
        this.lobbyUi.synergyModalOpen ||
        this.lobbyUi.selectedEquipUid ||
        this.lobbyUi.selectedSkillId ||
        this.lobbyUi.inspectedChibiId
      ) {
        return 'lobby-detail';
      }
      if (
        this.lobbyUi.tab === 'gacha' &&
        (this.lobbyUi.lastPullResults.length > 0 ||
          this.lobbyUi.lastEquipPullResults.length > 0 ||
          this.lobbyUi.lastSkillPullResults.length > 0)
      ) {
        return 'gacha-results';
      }
      if (this.lobbyUi.forgeInspectedRecipeId) return 'forge-recipe';
      if (this.lobbyUi.gachaRatesOpen) return 'gacha-rates';
      if (this.lobbyUi.comboBookOpen) return 'combo-book';
      if (this.lobbyUi.leaderboardOpen) return 'leaderboard';
      if (this.lobbyUi.codexOpen) return 'codex';
      if (this.lobbyUi.missionsOpen) return 'missions';
      if (this.lobbyUi.loginModalOpen) return 'login-modal';
      if (this.lobbyUi.guideOpen) return 'lobby-guide';
      if (this.lobbyUi.newRunModalOpen) return 'new-run';
      return null;
    }
    if (this.battleUi.guideOpen) return 'battle-guide';
    if (this.skillPicker) return 'skill-picker';
    if (this.battleUi.retreatConfirmOpen) return 'retreat-confirm';
    if (this.battleUi.runMenuOpen) return 'run-menu';
    if (this.battleUi.backpackTab) return 'backpack';
    return null;
  }

  private dismissTopOverlay(): boolean {
    const top = this.getTopOverlay();
    if (!top) return false;
    if (top === 'settings') {
      this.settingsOpen = false;
      this.resetConfirmArmed = false;
    } else if (top === 'gacha-summon') {
      if (this.gachaTimeoutId !== null && typeof window !== 'undefined') {
        window.clearTimeout(this.gachaTimeoutId);
        this.gachaTimeoutId = null;
      }
      this.lobbyUi = { ...this.lobbyUi, gachaSummoning: false };
    } else if (top === 'gacha-results') {
      this.lobbyUi = {
        ...this.lobbyUi,
        lastPullResults: [],
        lastEquipPullResults: [],
        lastSkillPullResults: [],
      };
    } else if (top === 'lobby-detail') {
      this.lobbyUi = {
        ...this.lobbyUi,
        synergyModalOpen: false,
        selectedEquipUid: null,
        selectedSkillId: null,
        inspectedChibiId: null,
        inheritModeTargetId: null,
      };
    } else if (top === 'forge-recipe') {
      this.lobbyUi = { ...this.lobbyUi, forgeInspectedRecipeId: null };
    } else if (top === 'gacha-rates') {
      this.lobbyUi = { ...this.lobbyUi, gachaRatesOpen: false };
    } else if (top === 'combo-book') {
      this.lobbyUi = { ...this.lobbyUi, comboBookOpen: false };
    } else if (top === 'leaderboard') {
      this.lobbyUi = { ...this.lobbyUi, leaderboardOpen: false };
    } else if (top === 'codex') {
      this.lobbyUi = { ...this.lobbyUi, codexOpen: false };
    } else if (top === 'missions') {
      this.lobbyUi = { ...this.lobbyUi, missionsOpen: false };
    } else if (top === 'login-modal') {
      this.lobbyUi = { ...this.lobbyUi, loginModalOpen: false, lastLoginClaim: null };
    } else if (top === 'lobby-guide') {
      this.lobbyUi = { ...this.lobbyUi, guideOpen: false };
    } else if (top === 'new-run') {
      this.lobbyUi = { ...this.lobbyUi, newRunModalOpen: false, lastForgedArtifactId: null };
    } else if (top === 'battle-guide') {
      this.battleUi = { ...this.battleUi, guideOpen: false };
    } else if (top === 'skill-picker') {
      this.skillPicker = null;
    } else if (top === 'retreat-confirm') {
      this.battleUi = { ...this.battleUi, retreatConfirmOpen: false };
    } else if (top === 'run-menu') {
      this.battleUi = { ...this.battleUi, runMenuOpen: false };
    } else if (top === 'backpack') {
      this.battleUi = { ...this.battleUi, backpackTab: null };
    }
    this.emit();
    return true;
  }

  private bufferCombatAction(run: () => void): void {
    this.bufferedCombatAction = { expiresAt: Date.now() + 180, run };
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.towerLoading?.active) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    this.setLastInputDevice('keyboard');

    if (e.key === 'Escape') {
      if (this.dismissTopOverlay()) return;
    }
    if (!this.run && this.lobbyUi.gachaSummoning && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      this.dismissTopOverlay();
      return;
    }

    const kb = this.battleUi.keyBindings;
    const roomIdx =
      e.code === kb.room1 || (kb.room1 === 'Digit1' && e.code === 'Numpad1')
        ? 0
        : e.code === kb.room2 || (kb.room2 === 'Digit2' && e.code === 'Numpad2')
          ? 1
          : e.code === kb.room3 || (kb.room3 === 'Digit3' && e.code === 'Numpad3')
            ? 2
            : -1;

    if (
      this.run &&
      this.run.phase === 'picker' &&
      !this.combatResolving &&
      this.getTopOverlay() === null &&
      !hasOpenModalDialog() &&
      roomIdx >= 0
    ) {
      if (roomIdx < this.run.roomChoices.length) {
        e.preventDefault();
        this.selectRoom(roomIdx);
        return;
      }
    }

    if (
      !this.run ||
      this.run.phase !== 'combat' ||
      !this.run.combat ||
      this.run.combat.outcome !== 'ongoing' ||
      this.getTopOverlay() !== null ||
      hasOpenModalDialog() ||
      (typeof document !== 'undefined' && Boolean(document.querySelector('[data-combat-hotkey-block="true"]')))
    ) {
      return;
    }

    const runOrBuffer = (fn: () => void): void => {
      if (this.combatResolving) {
        this.bufferCombatAction(fn);
      } else {
        fn();
      }
    };

    const switchIdx =
      e.code === kb.switch1 || (kb.switch1 === 'Digit1' && e.code === 'Numpad1')
        ? 0
        : e.code === kb.switch2 || (kb.switch2 === 'Digit2' && e.code === 'Numpad2')
          ? 1
          : e.code === kb.switch3 || (kb.switch3 === 'Digit3' && e.code === 'Numpad3')
            ? 2
            : -1;

    if (e.code === kb.skill0) {
      runOrBuffer(() => this.castSkill(0));
    } else if (e.code === kb.skill1) {
      runOrBuffer(() => this.castSkill(1));
    } else if (e.code === kb.skill2) {
      runOrBuffer(() => this.castSkill(2));
    } else if (e.code === kb.skill3) {
      runOrBuffer(() => this.castSkill(3));
    } else if (e.code === kb.basicAttack) {
      e.preventDefault();
      runOrBuffer(() => this.basicAttack());
    } else if (switchIdx >= 0) {
      const slot = switchIdx as 0 | 1 | 2;
      runOrBuffer(() => {
        const liveCombat = this.run?.combat;
        if (liveCombat && slot !== liveCombat.activeSlotIndex && liveCombat.ap >= liveCombat.switchCost) {
          this.switchSlot(slot);
        }
      });
    } else if (e.code === kb.endTurn || e.code === 'Enter') {
      e.preventDefault();
      runOrBuffer(() => this.endTurn());
    }
  }

  private getFocusableInActiveScope(): HTMLElement[] {
    if (typeof document === 'undefined') return [];
    const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
    const scope = dialogs.length > 0 ? dialogs[dialogs.length - 1] : document.getElementById('hudRoot');
    if (!scope) return [];
    const nodes = Array.from(
      scope.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    return nodes.filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
  }

  private handleGamepadDirection(dir: PadDirection): void {
    if (this.towerLoading?.active) return;
    const items = this.getFocusableInActiveScope();
    if (items.length === 0) return;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const currentIdx = active ? items.indexOf(active) : -1;
    if (currentIdx === -1) {
      items[0].focus({ preventScroll: true });
      return;
    }
    const delta = dir === 'left' || dir === 'up' ? -1 : 1;
    const nextIdx = (currentIdx + delta + items.length) % items.length;
    items[nextIdx].focus({ preventScroll: true });
  }

  private handleGamepadButton(btn: number): void {
    if (this.towerLoading?.active) return;
    const modalOpen = this.getTopOverlay() !== null || hasOpenModalDialog();
    // B (1): Cancel / Back / Dismiss overlay
    if (btn === 1) {
      if (this.dismissTopOverlay()) {
        soundFx.playUiBack();
        return;
      }
      if (typeof window !== 'undefined' && hasOpenModalDialog()) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      }
      return;
    }

    // Start (9): Toggle Run Menu or Settings
    if (btn === 9) {
      if (this.run && this.run.phase !== 'summary') {
        this.toggleRunMenu(!this.battleUi.runMenuOpen);
      } else if (!this.settingsOpen) {
        this.openSettings();
      } else {
        this.closeSettings();
      }
      return;
    }

    // A (0): Click currently focused control (or focus first control)
    if (btn === 0) {
      const items = this.getFocusableInActiveScope();
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (active && items.includes(active)) {
        active.click();
      } else if (items.length > 0) {
        items[0].focus({ preventScroll: true });
      }
      return;
    }

    if (modalOpen) return;

    // Lobby LB (4) / RB (5): Cycle bottom nav tabs
    if (!this.run && (btn === 4 || btn === 5)) {
      const order: readonly LobbyTab[] = ['tower', 'units', 'skills', 'parts', 'gacha', 'forge'];
      const cur = order.indexOf(this.lobbyUi.tab);
      const next = (cur + (btn === 5 ? 1 : -1) + order.length) % order.length;
      this.changeTab(order[next]);
      return;
    }

    // Combat direct shortcuts: X (2)=Strike, Y (3)=End Turn, LB (4)/RB (5)=Switch Bench Slot
    if (this.run?.phase === 'combat' && this.run.combat?.outcome === 'ongoing') {
      const runOrBuffer = (fn: () => void): void => {
        if (this.combatResolving) {
          this.bufferCombatAction(fn);
        } else {
          fn();
        }
      };
      if (btn === 2) {
        runOrBuffer(() => this.basicAttack());
      } else if (btn === 3) {
        runOrBuffer(() => this.endTurn());
      } else if (btn === 4 || btn === 5) {
        const combat = this.run.combat;
        const bench = ([0, 1, 2] as const).filter((i) => i !== combat.activeSlotIndex);
        const target = btn === 4 ? bench[0] : bench[1];
        if (typeof target === 'number' && combat.ap >= combat.switchCost) {
          runOrBuffer(() => this.switchSlot(target));
        }
      }
    }
  }

  // === SETTINGS ACTIONS ===
  openSettings = (): void => {
    this.bufferedCombatAction = null;
    this.settingsOpen = true;
    this.resetConfirmArmed = false;
    if (this.battleUi.runMenuOpen) {
      this.battleUi = { ...this.battleUi, runMenuOpen: false };
    }
    if (this.run && this.run.phase !== 'summary') {
      cgGameplayStop();
    }
    this.emit();
  };

  closeSettings = (): void => {
    this.settingsOpen = false;
    this.resetConfirmArmed = false;
    if (this.run && this.run.phase !== 'summary') {
      cgGameplayStart();
    }
    this.emit();
  };

  toggleMute = (): void => {
    const muted = soundFx.toggleMute();
    this.battleUi = { ...this.battleUi, muted };
    this.emit();
  };

  changeMusicVolume = (vol01: number): void => {
    soundFx.setMusicVolume(vol01);
    this.emit();
  };

  changeSfxVolume = (vol01: number): void => {
    soundFx.setSfxVolume(vol01);
    const now = Date.now();
    if (now - this.lastSliderPreviewAt >= 120) {
      this.lastSliderPreviewAt = now;
      soundFx.playSfxPreview();
    }
    this.emit();
  };

  changeUiVolume = (vol01: number): void => {
    soundFx.setUiVolume(vol01);
    const now = Date.now();
    if (now - this.lastSliderPreviewAt >= 120) {
      this.lastSliderPreviewAt = now;
      soundFx.playCardCycle();
    }
    this.emit();
  };

  toggleReducedMotion = (): void => {
    const next = !this.battleUi.reducedMotion;
    this.battleUi = { ...this.battleUi, reducedMotion: next };
    this.applyReducedMotion(next);
    try {
      window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    this.emit();
  };

  setShakeStrength = (strength01: number): void => {
    const clamped = Math.max(0, Math.min(1, Math.round(strength01 * 20) / 20));
    this.battleUi = { ...this.battleUi, shakeStrength: clamped };
    this.applyShakeStrength(clamped);
    try {
      window.localStorage.setItem(SHAKE_STRENGTH_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
    this.emit();
  };

  toggleReduceFlashes = (): void => {
    const next = !this.battleUi.reduceFlashes;
    this.battleUi = { ...this.battleUi, reduceFlashes: next };
    this.applyReduceFlashes(next);
    try {
      window.localStorage.setItem(REDUCE_FLASHES_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    this.emit();
  };

  setTextScale = (scale: UiTextScale): void => {
    this.textScale = scale;
    this.applyTextScale(scale);
    try {
      window.localStorage.setItem(TEXT_SCALE_STORAGE_KEY, String(scale));
    } catch {
      // Ignore storage errors
    }
    this.emit();
  };

  setLanguage = (lang: AppLang): void => {
    if (this.battleUi.lang === lang) return;
    writeStoredLang(lang);
    this.battleUi = { ...this.battleUi, lang };
    this.emit();
  };

  rebindKeyAction = (
    action: CombatInputAction,
    code: string,
    allowSwap = true,
  ): { ok: boolean; swappedWith?: CombatInputAction; reason?: 'reserved' | 'conflict' } => {
    const direct = rebindInputAction(this.battleUi.keyBindings, action, code);
    if (direct.ok) {
      saveKeyBindings(direct.bindings);
      this.battleUi = { ...this.battleUi, keyBindings: direct.bindings };
      this.emit();
      return { ok: true };
    }
    if (allowSwap && direct.reason === 'conflict') {
      const swapped = swapAndRebindInputAction(this.battleUi.keyBindings, action, code);
      if (swapped.ok) {
        saveKeyBindings(swapped.bindings);
        this.battleUi = { ...this.battleUi, keyBindings: swapped.bindings };
        this.emit();
        return { ok: true, swappedWith: swapped.swappedWith };
      }
    }
    return { ok: false, reason: direct.reason };
  };

  resetKeyBindings = (): void => {
    const defaults = cloneDefaultKeyBindings();
    saveKeyBindings(defaults);
    this.battleUi = { ...this.battleUi, keyBindings: defaults };
    this.emit();
  };

  armResetSave = (armed: boolean): void => {
    this.resetConfirmArmed = armed;
    this.emit();
  };

  private clearPendingOutcome(): void {
    if (this.outcomeTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.outcomeTimeoutId);
      this.outcomeTimeoutId = null;
    }
    if (this.actionLockTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.actionLockTimeoutId);
      this.actionLockTimeoutId = null;
    }
    if (this.victoryBannerTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.victoryBannerTimeoutId);
      this.victoryBannerTimeoutId = null;
    }
    if (this.bannerTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bannerTimeoutId);
      this.bannerTimeoutId = null;
    }
    if (this.autoBattleTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.autoBattleTimeoutId);
      this.autoBattleTimeoutId = null;
    }
    this.combatResolving = false;
    this.bufferedCombatAction = null;
    if (this.battleUi.actionLocked) {
      this.battleUi = { ...this.battleUi, actionLocked: false };
    }
  }

  confirmResetSave = (): void => {
    this.clearPendingOutcome();
    try {
      window.localStorage.removeItem(META_STORAGE_KEY);
      window.localStorage.removeItem(META_BACKUP_STORAGE_KEY);
      window.localStorage.removeItem(RUN_STORAGE_KEY);
      window.localStorage.removeItem(RUN_BACKUP_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    this.save = createInitialMetaSave();
    this.saveCanOverwrite = true;
    this.runCanOverwrite = true;
    this.lastValidMetaJson = null;
    this.lastValidRunJson = null;
    this.run = null;
    this.savedRun = null;
    this.runCompletionCommitted = false;
    this.settingsOpen = false;
    this.resetConfirmArmed = false;
    this.lobbyUi = { ...this.lobbyUi, tab: 'tower', saveNotice: null };
    this.battleUi = { ...this.battleUi, saveNotice: null };
    cgGameplayStop();
    this.persistSave();
    this.emit();
  };

  exportSaveJson = (): string => serializeMetaSave(this.save);

  importSaveJson = (rawJson: string): { ok: boolean; message: string } => {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      return { ok: false, message: 'Import file is empty.' };
    }
    const loaded = loadMetaSaveSafe(trimmed);
    if (loaded.status === 'newer_version') {
      return {
        ok: false,
        message: `Save v${loaded.detectedVersion ?? '?'} is from a newer build and cannot be imported here.`,
      };
    }
    if (loaded.status !== 'ok') {
      return { ok: false, message: 'Invalid or corrupted save JSON file.' };
    }
    this.clearPendingOutcome();
    this.save = loaded.save;
    this.saveCanOverwrite = true;
    this.runCanOverwrite = true;
    this.lastValidMetaJson = null;
    this.lastValidRunJson = null;
    this.run = null;
    this.savedRun = null;
    this.runCompletionCommitted = false;
    this.resetConfirmArmed = false;
    try {
      window.localStorage.removeItem(RUN_STORAGE_KEY);
      window.localStorage.removeItem(RUN_BACKUP_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    this.persistSave();
    this.lobbyUi = {
      ...this.lobbyUi,
      tab: 'tower',
      saveNotice: `Imported profile save (Best B${loaded.save.bestFloor}F).`,
    };
    this.battleUi = { ...this.battleUi, saveNotice: null };
    cgGameplayStop();
    this.emit();
    return { ok: true, message: `Imported profile (Best B${loaded.save.bestFloor}F).` };
  };

  // === LOBBY NAVIGATION & RUN LAUNCH ===
  changeTab = (tab: LobbyTab): void => {
    if (this.towerLoading?.active) return;
    const prevTab = this.lobbyUi.tab;
    if (prevTab !== tab) {
      const order: readonly LobbyTab[] = ['tower', 'units', 'skills', 'parts', 'gacha', 'forge'];
      const dir: 1 | -1 = order.indexOf(tab) >= order.indexOf(prevTab) ? 1 : -1;
      soundFx.playTabSwipe(dir);
    }
    this.lobbyUi = {
      ...this.lobbyUi,
      tab,
      newRunModalOpen: false,
      inheritModeTargetId: null,
      selectedEquipUid: null,
      selectedSkillId: null,
      inspectedChibiId: null,
      synergyModalOpen: false,
      forgeInspectedRecipeId: null,
      gachaRatesOpen: false,
      lastForgedArtifactId: null,
    };
    if (tab === 'gacha' && this.save.tutorialStage === 'lobby_gacha') {
      this.save = { ...this.save, tutorialStage: 'done' };
      this.persistSave();
    }
    this.emit();
  };

  // === INTERACTIVE PROLOGUE & TUTORIAL FLOW ===
  setTutorialStage = (stage: TutorialStage): void => {
    this.save = { ...this.save, tutorialStage: stage };
    this.persistSave();
    this.emit();
  };

  claimStarterAndOpenGacha = (): void => {
    const res = grantTutorialCompletionReward(this.save);
    this.save = { ...res.save, tutorialStage: 'done' };
    this.lobbyUi = {
      ...this.lobbyUi,
      tab: 'gacha',
      gachaCategory: 'unit',
      activeGachaBanner: 'premium',
      newRunModalOpen: false,
      lastPullResults: [],
      lastEquipPullResults: [],
      lastSkillPullResults: [],
    };
    soundFx.playVictory(0.03);
    this.persistSave();
    this.emit();
  };

  startTutorialBattle = (): void => {
    this.save = { ...this.save, tutorialStage: 'combat_skill' };
    this.lobbyUi = {
      ...this.lobbyUi,
      tab: 'tower',
      selectedDifficulty: 'normal',
      selectedCheckpointFloor: 1,
      selectedPacts: [],
      newRunModalOpen: false,
    };
    this.launchTowerRun(undefined, true);
    this.save = { ...this.save, tutorialStage: 'combat_skill' };
    this.persistSave();
    if (this.run && this.run.phase === 'picker' && this.run.roomChoices.length > 0) {
      const combatIdx = this.run.roomChoices.findIndex((r) => r.kind === 'combat');
      this.selectRoom(combatIdx >= 0 ? combatIdx : 0);
    } else if (!this.towerLoading) {
      const title = `DEPLOYING FLOOR B${this.run?.floor ?? 1}F`;
      this.towerLoading = {
        active: true,
        fading: false,
        scope: 'tower',
        title,
        phase: 'ENTERING TOWER...',
        progress: 14,
      };
      this.emit();
      void this.prepareTowerEntry(title);
    }
  };

  completeTutorialTraining = (): void => {
    const res = grantTutorialCompletionReward(this.save);
    this.save = { ...res.save, tutorialStage: 'reward_popup' };
    soundFx.playVictory(0.04);
    this.persistSave();
    this.emit();
  };

  dismissTutorialReward = (openGacha = true): void => {
    this.save = { ...this.save, tutorialStage: 'done' };
    if (openGacha) {
      this.clearPendingOutcome();
      if (this.run) {
        this.persistRun(this.run);
        this.savedRun = this.run;
      }
      this.run = null;
      this.runCompletionCommitted = false;
      this.pendingCombatActionSeq = 0;
      this.skillPicker = null;
      this.endingCutsceneStep = 0;
      cgGameplayStop();
      this.lobbyUi = {
        ...this.lobbyUi,
        tab: 'gacha',
        gachaCategory: 'unit',
        activeGachaBanner: 'premium',
        newRunModalOpen: false,
        lastPullResults: [],
        lastEquipPullResults: [],
        lastSkillPullResults: [],
      };
    }
    soundFx.playCardCycle();
    this.persistSave();
    this.emit();
  };

  skipTutorial = (): void => {
    const res = grantTutorialCompletionReward(this.save);
    if (this.run) {
      this.clearPendingOutcome();
      this.run = null;
      this.runCompletionCommitted = false;
      this.pendingCombatActionSeq = 0;
      this.skillPicker = null;
      this.endingCutsceneStep = 0;
      this.persistRun();
      cgGameplayStop();
      this.lobbyUi = {
        ...this.lobbyUi,
        tab: 'tower',
        newRunModalOpen: false,
      };
    }
    this.save = { ...res.save, tutorialStage: 'done' };
    soundFx.playCardCycle();
    this.persistSave();
    this.emit();
  };

  markLobbyTipSeen = (tipId: string): void => {
    const seen = this.save.seenLobbyTips ?? [];
    if (seen.includes(tipId)) return;
    this.save = { ...this.save, seenLobbyTips: [...seen, tipId] };
    soundFx.playCardCycle();
    this.persistSave();
    this.emit();
  };

  dismissSaveNotice = (): void => {
    this.lobbyUi = { ...this.lobbyUi, saveNotice: null };
    this.battleUi = { ...this.battleUi, saveNotice: null };
    this.emit();
  };

  toggleLobbyGuide = (open: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, guideOpen: open };
    this.emit();
  };

  toggleComboBook = (open: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, comboBookOpen: open };
    this.emit();
  };

  toggleLeaderboard = (open: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, leaderboardOpen: open };
    this.emit();
  };

  toggleCodex = (open: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, codexOpen: open };
    this.emit();
  };

  toggleMissions = (open: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, missionsOpen: open };
    this.emit();
  };

  toggleLoginModal = (open: boolean): void => {
    this.lobbyUi = {
      ...this.lobbyUi,
      loginModalOpen: open,
      lastLoginClaim: open ? this.lobbyUi.lastLoginClaim : null,
    };
    this.emit();
  };

  claimDailyLogin = (): void => {
    const res = claimSevenDayLoginReward(this.save);
    if (!res.claimed || !res.result) return;
    this.save = res.save;
    this.persistSave();
    soundFx.playGachaSummon(res.result.day >= 7 ? 5 : 4);
    this.lobbyUi = {
      ...this.lobbyUi,
      lastLoginClaim: res.result,
    };
    this.emit();
  };

  dismissLoginClaimPopup = (): void => {
    this.lobbyUi = {
      ...this.lobbyUi,
      lastLoginClaim: null,
    };
    this.emit();
  };

  openNewRunModal = (open: boolean, tab?: NewRunPopupTab): void => {
    if (open && this.towerLoading?.active) return;
    this.lobbyUi = {
      ...this.lobbyUi,
      newRunModalOpen: open,
      newRunTab: tab ?? this.lobbyUi.newRunTab,
      lastForgedArtifactId: null,
    };
    this.emit();
  };

  setNewRunTab = (newRunTab: NewRunPopupTab): void => {
    this.lobbyUi = { ...this.lobbyUi, newRunTab, lastForgedArtifactId: null };
    this.emit();
  };

  selectDifficulty = (selectedDifficulty: TowerDifficulty): void => {
    const diffBest =
      selectedDifficulty === 'nightmare'
        ? (this.save.nightmareBestFloor ?? 0)
        : this.save.bestFloor;
    const curCp = this.lobbyUi.selectedCheckpointFloor ?? 1;
    const nextCp: CheckpointFloor = curCp === 1 || diffBest >= curCp ? curCp : 1;
    this.lobbyUi = {
      ...this.lobbyUi,
      selectedDifficulty,
      selectedCheckpointFloor: nextCp,
    };
    this.emit();
  };

  selectCheckpoint = (selectedCheckpointFloor: CheckpointFloor): void => {
    this.lobbyUi = { ...this.lobbyUi, selectedCheckpointFloor };
    this.emit();
  };

  togglePact = (pactId: TowerPactId): void => {
    const cur = this.lobbyUi.selectedPacts ?? [];
    const next = cur.includes(pactId) ? cur.filter((id) => id !== pactId) : [...cur, pactId];
    this.lobbyUi = { ...this.lobbyUi, selectedPacts: next };
    this.emit();
  };

  clearPacts = (): void => {
    if ((this.lobbyUi.selectedPacts ?? []).length === 0) return;
    this.lobbyUi = { ...this.lobbyUi, selectedPacts: [] };
    this.emit();
  };

  continueRun = (): void => {
    if (!this.savedRun) return;
    this.clearPendingOutcome();
    this.lobbyUi = { ...this.lobbyUi, newRunModalOpen: false, lastForgedArtifactId: null, guideOpen: false };
    this.run = this.savedRun;
    this.runCompletionCommitted = false;
    this.pendingCombatActionSeq = this.savedRun.combat?.actionSeq ?? 0;
    this.skillPicker = null;
    this.battleUi = {
      ...this.battleUi,
      backpackTab: null,
      runMenuOpen: false,
      retreatConfirmOpen: false,
      guideOpen: false,
      lastActionLabel: null,
      lastActionTag: null,
      saveNotice: null,
      muted: soundFx.isMuted(),
    };
    cgGameplayStart();
    const title =
      this.run.difficulty === 'nightmare'
        ? `RESUMING NIGHTMARE B${this.run.floor}F`
        : `RESUMING FLOOR B${this.run.floor}F`;
    this.towerLoading = {
      active: true,
      fading: false,
      scope: 'tower',
      title,
      phase: 'RESUMING SECTOR...',
      progress: 14,
    };
    this.emit();
    void this.prepareTowerEntry(title);
  };

  launchTowerRun = (seed?: number, deferPrepare = false): void => {
    this.clearPendingOutcome();
    const slots = buildEquippedSlots(this.save);
    const startingRelics = this.save.equippedArtifactId ? [this.save.equippedArtifactId] : [];
    const equippedGear = getEquippedGearItems(this.save);
    const equippedSkills = getEquippedCombatSkills(this.save);
    const nmUnlocked = Boolean(this.save.nightmareUnlocked || this.save.bestFloor >= 120);
    const difficulty = nmUnlocked && this.lobbyUi.selectedDifficulty === 'nightmare' ? 'nightmare' : 'normal';
    const cp = this.lobbyUi.selectedCheckpointFloor ?? 1;
    const diffBestFloor =
      difficulty === 'nightmare' ? (this.save.nightmareBestFloor ?? 0) : this.save.bestFloor;
    const startingFloor = cp === 1 || diffBestFloor >= cp ? cp : 1;

    this.lobbyUi = { ...this.lobbyUi, newRunModalOpen: false, lastForgedArtifactId: null };
    this.run = startTowerRun(
      slots,
      getStartingRunGold(startingFloor),
      undefined,
      startingRelics,
      equippedGear,
      equippedSkills,
      seed,
      undefined,
      difficulty,
      startingFloor,
      this.lobbyUi.selectedPacts ?? [],
    );
    this.runCompletionCommitted = false;
    this.pendingCombatActionSeq = 0;
    this.skillPicker = null;
    this.endingCutsceneStep = 0;
    this.persistRun();
    cgGameplayStart();
    this.battleUi = {
      ...this.battleUi,
      backpackTab: null,
      runMenuOpen: false,
      retreatConfirmOpen: false,
      guideOpen: false,
      lastActionLabel: null,
      lastActionTag: null,
      saveNotice: null,
      muted: soundFx.isMuted(),
    };
    if (!deferPrepare) {
      const title =
        difficulty === 'nightmare'
          ? `DEPLOYING NIGHTMARE B${startingFloor}F`
          : `DEPLOYING FLOOR B${startingFloor}F`;
      this.towerLoading = {
        active: true,
        fading: false,
        scope: 'tower',
        title,
        phase: 'ENTERING TOWER...',
        progress: 14,
      };
      this.emit();
      void this.prepareTowerEntry(title);
    } else {
      this.emit();
    }
  };

  // === UNITS ACTIONS ===
  selectSlot = (slot: 0 | 1 | 2): void => {
    if (this.lobbyUi.tab === 'tower') {
      this.lobbyUi = {
        ...this.lobbyUi,
        selectedSlot: slot,
        newRunModalOpen: true,
        newRunTab: 'roster',
        lastForgedArtifactId: null,
      };
    } else {
      this.lobbyUi = { ...this.lobbyUi, selectedSlot: slot };
    }
    this.emit();
  };

  equipChibi = (slot: 0 | 1 | 2, chibiId: string): void => {
    this.save = setTeamSlot(this.save, slot, chibiId);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, inspectedChibiId: null };
    this.emit();
  };

  equipArtifact = (relicId: string | null): void => {
    this.save = setEquippedArtifact(this.save, relicId);
    soundFx.playCardCycle();
    this.persistSave();
    this.emit();
  };

  forgeArtifact = (): void => {
    const res = forgeArtifact(this.save);
    this.save = res.save;
    if (res.relicId) soundFx.playBurnAp();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, lastForgedArtifactId: res.relicId };
    this.emit();
  };

  inspectChibi = (chibiId: string | null): void => {
    this.lobbyUi = {
      ...this.lobbyUi,
      inspectedChibiId: chibiId,
      inheritModeTargetId: null,
      selectedEquipUid: null,
      selectedSkillId: null,
      synergyModalOpen: false,
    };
    this.emit();
  };

  setRosterFilter = (rosterFilter: RosterStatFilter): void => {
    this.lobbyUi = { ...this.lobbyUi, rosterFilter };
    this.emit();
  };

  setRosterRarityFilter = (rosterRarityFilter: 'ALL' | RarityTier): void => {
    this.lobbyUi = { ...this.lobbyUi, rosterRarityFilter };
    this.emit();
  };

  toggleRosterShowLocked = (rosterShowLocked: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, rosterShowLocked };
    this.emit();
  };

  awakenChibi = (chibiId: string): void => {
    const prevStars = this.save.owned[chibiId]?.stars ?? 0;
    this.save = awakenChibi(this.save, chibiId);
    if ((this.save.owned[chibiId]?.stars ?? 0) > prevStars) soundFx.playBurnAp();
    this.persistSave();
    this.emit();
  };

  startInheritMode = (targetId: string | null): void => {
    this.lobbyUi = { ...this.lobbyUi, inheritModeTargetId: targetId };
    this.emit();
  };

  confirmInherit = (targetId: string, donorId: string): void => {
    const prev = this.save.owned[targetId]?.inheritedPassiveId;
    this.save = equipSoulInherit(this.save, targetId, donorId);
    if (this.save.owned[targetId]?.inheritedPassiveId !== prev) soundFx.playBurnAp();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, inheritModeTargetId: null };
    this.emit();
  };

  // === SOUL PARTS (EQUIPMENT) ACTIONS ===
  setEquipSlotFilter = (equipSlotFilter: EquipSlotFilter): void => {
    this.lobbyUi = { ...this.lobbyUi, equipSlotFilter };
    this.emit();
  };

  cycleEquipSort = (): void => {
    const order: EquipSortMode[] = ['power', 'rarity', 'enhance'];
    const next = order[(order.indexOf(this.lobbyUi.equipSortMode) + 1) % order.length];
    this.lobbyUi = { ...this.lobbyUi, equipSortMode: next };
    this.emit();
  };

  selectEquipItem = (selectedEquipUid: string | null): void => {
    this.lobbyUi = {
      ...this.lobbyUi,
      synergyModalOpen: false,
      selectedEquipUid,
      selectedSkillId: null,
      inspectedChibiId: null,
    };
    this.emit();
  };

  toggleSynergyModal = (open: boolean): void => {
    if (open) soundFx.playCardCycle();
    this.lobbyUi = {
      ...this.lobbyUi,
      synergyModalOpen: open,
      selectedEquipUid: null,
      selectedSkillId: null,
      inspectedChibiId: null,
    };
    this.emit();
  };

  equipGear = (uid: string): void => {
    this.save = equipGearItem(this.save, uid);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, selectedEquipUid: null };
    this.emit();
  };

  unequipGear = (slot: EquipmentSlot): void => {
    this.save = unequipGearSlot(this.save, slot);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, selectedEquipUid: null };
    this.emit();
  };

  enhanceGear = (uid: string): void => {
    const item = this.save.equipmentInventory.find((i) => i.uid === uid);
    if (!item) return;
    const prevGold = this.save.gold;
    this.save = enhanceGearItem(this.save, uid);
    if (this.save.gold < prevGold) {
      soundFx.playBurnAp();
      this.save = recordDailyMissionProgress(this.save, 'upgrade_or_summon', 1);
    }
    this.persistSave();
    this.emit();
  };

  salvageGear = (uid: string): void => {
    this.save = salvageGearItem(this.save, uid);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, selectedEquipUid: null };
    this.emit();
  };

  autoEquipGear = (): void => {
    this.save = autoEquipBestGear(this.save);
    soundFx.playCardCycle();
    this.persistSave();
    this.emit();
  };

  selectPreset = (idx: 0 | 1 | 2): void => {
    this.save = setActivePreset(this.save, idx);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, selectedEquipUid: null, selectedSkillId: null, inspectedChibiId: null };
    this.emit();
  };

  exportActivePresetCode = (): string => encodeLoadoutPresetCode(this.save, this.save.activePresetIndex);

  importPresetCode = (rawCode: string): { ok: boolean; message: string } => {
    const res = importLoadoutPresetCode(this.save, rawCode, this.save.activePresetIndex);
    if (!res.ok) {
      soundFx.playCardCycle();
      return { ok: false, message: res.message };
    }
    this.save = res.save;
    soundFx.playBurnAp();
    this.persistSave();
    this.lobbyUi = {
      ...this.lobbyUi,
      selectedEquipUid: null,
      selectedSkillId: null,
      inspectedChibiId: null,
      saveNotice: res.message,
    };
    this.emit();
    return { ok: true, message: res.message };
  };

  claimCodexMilestone = (milestoneId: string): void => {
    const res = claimCodexMilestone(this.save, milestoneId);
    if (!res.claimed) return;
    this.save = res.save;
    soundFx.playBurnAp();
    this.persistSave();
    this.emit();
  };

  claimDailyMission = (missionId: DailyMissionId): void => {
    const res = claimDailyMissionReward(this.save, missionId);
    if (!res.claimed) return;
    this.save = res.save;
    soundFx.playBurnAp();
    this.persistSave();
    this.emit();
  };

  claimAllDailyMissions = (): void => {
    const res = claimAllDailyMissionRewards(this.save);
    if (res.claimedCount === 0) return;
    this.save = res.save;
    soundFx.playBurnAp();
    this.persistSave();
    this.emit();
  };

  // === SKILLS ACTIONS ===
  selectSkillSlot = (selectedSkillSlot: 0 | 1 | 2 | 3): void => {
    this.lobbyUi = { ...this.lobbyUi, selectedSkillSlot };
    this.emit();
  };

  selectSkillItem = (selectedSkillId: string | null): void => {
    this.lobbyUi = {
      ...this.lobbyUi,
      selectedSkillId,
      selectedEquipUid: null,
      inspectedChibiId: null,
      synergyModalOpen: false,
    };
    this.emit();
  };

  equipSkill = (slot: 0 | 1 | 2 | 3, skillId: string): void => {
    this.save = equipSkillSlot(this.save, slot, skillId);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, selectedSkillId: null };
    this.emit();
  };

  unequipSkill = (slot: 0 | 1 | 2 | 3): void => {
    this.save = unequipSkillSlot(this.save, slot);
    soundFx.playCardCycle();
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, selectedSkillId: null };
    this.emit();
  };

  levelUpSkill = (skillId: string): void => {
    const prevLv = this.save.ownedSkills[skillId]?.level ?? 0;
    this.save = levelUpSkill(this.save, skillId);
    if ((this.save.ownedSkills[skillId]?.level ?? 0) > prevLv) {
      soundFx.playBurnAp();
      this.save = recordDailyMissionProgress(this.save, 'upgrade_or_summon', 1);
    }
    this.persistSave();
    this.emit();
  };

  autoEquipSkills = (): void => {
    this.save = autoEquipBestSkills(this.save);
    soundFx.playCardCycle();
    this.persistSave();
    this.emit();
  };

  // === GACHA ACTIONS ===
  markSummonCutsceneReady = (): void => {
    this.cutsceneReadyFired = true;
    const waiter = this.summonReadyWaiter;
    this.summonReadyWaiter = null;
    waiter?.();
  };

  private cancelSummonGateLoader(): void {
    this.summonGateSeq += 1;
    this.cutsceneReadyFired = false;
    const waiter = this.summonReadyWaiter;
    this.summonReadyWaiter = null;
    waiter?.();
    if (
      this.towerLoading &&
      (this.towerLoading.title === 'MYTHIC SUMMON SIGNAL' ||
        this.towerLoading.title === 'OPENING SUMMON GATE')
    ) {
      this.towerLoading = null;
      this.towerEntrySeq += 1;
    }
  }

  private triggerGachaPortal(maxRarity: number, resultArtUrls: readonly string[] = []): void {
    if (this.gachaTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.gachaTimeoutId);
      this.gachaTimeoutId = null;
    }
    this.cancelSummonGateLoader();

    if (typeof window === 'undefined') {
      soundFx.playGachaSummon(maxRarity);
      this.lobbyUi = { ...this.lobbyUi, gachaSummoning: true };
      this.emit();
      return;
    }

    const gateSeq = ++this.summonGateSeq;
    const seq = ++this.towerEntrySeq;
    const title = maxRarity >= 5 ? 'MYTHIC SUMMON SIGNAL' : 'OPENING SUMMON GATE';
    const videoUrl = assetUrl(
      maxRarity >= 5 ? 'cutscenes/summon-mythic.mp4' : 'cutscenes/summon-standard.mp4',
    );
    const setLoader = (progress: number, phase: string, fading = false) => {
      if (gateSeq !== this.summonGateSeq || seq !== this.towerEntrySeq) return;
      this.towerLoading = {
        active: true,
        fading,
        scope: 'lobby',
        title,
        phase,
        progress,
      };
      this.emitSnapshotOnly();
    };

    this.lobbyUi = { ...this.lobbyUi, gachaSummoning: false };
    this.emit();
    setLoader(20, 'BUFFERING SUMMON PORTAL...');

    void (async () => {
      const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
      let videoDone = false;
      let artDone = resultArtUrls.length === 0;
      const syncBufferProgress = () => {
        const pct = 20 + (videoDone ? 38 : 16) + (artDone ? 24 : 8);
        setLoader(Math.min(82, pct), 'BUFFERING SUMMON PORTAL...');
      };

      await Promise.all([
        assetPrewarmer.preloadVideoUrl(videoUrl, 6000).then(() => {
          videoDone = true;
          syncBufferProgress();
        }),
        assetPrewarmer.preloadAndWait(resultArtUrls, undefined, 3500).then(() => {
          artDone = true;
          syncBufferProgress();
        }),
      ]);
      if (gateSeq !== this.summonGateSeq || seq !== this.towerEntrySeq) return;

      setLoader(86, 'PRIMING VIDEO FRAME...');
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(capTimer);
          if (this.summonReadyWaiter === done) {
            this.summonReadyWaiter = null;
          }
          resolve();
        };
        const capTimer = window.setTimeout(done, this.battleUi.reducedMotion ? 80 : 1400);
        this.summonReadyWaiter = done;
        this.lobbyUi = { ...this.lobbyUi, gachaSummoning: true };
        this.emit();
      });
      if (gateSeq !== this.summonGateSeq || seq !== this.towerEntrySeq) return;

      const minDisplayMs = this.battleUi.reducedMotion ? 100 : 320;
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      if (elapsed < minDisplayMs) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, Math.ceil(minDisplayMs - elapsed)));
        if (gateSeq !== this.summonGateSeq || seq !== this.towerEntrySeq) return;
      }

      await this.waitNextPaint(120);
      if (gateSeq !== this.summonGateSeq || seq !== this.towerEntrySeq) return;

      soundFx.playGachaSummon(maxRarity);
      const delayMs = this.battleUi.reducedMotion ? 160 : 7500;
      this.gachaTimeoutId = window.setTimeout(() => {
        this.gachaTimeoutId = null;
        this.lobbyUi = { ...this.lobbyUi, gachaSummoning: false };
        this.emit();
      }, delayMs);

      setLoader(100, 'SUMMON READY!');
      setLoader(100, 'SUMMON READY!', true);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 160));
      if (gateSeq === this.summonGateSeq && seq === this.towerEntrySeq) {
        this.towerLoading = null;
        this.emitSnapshotOnly();
      }
    })();
  }

  selectGachaCategory = (gachaCategory: GachaCategory): void => {
    this.cancelSummonGateLoader();
    if (this.lobbyUi.gachaCategory !== gachaCategory) {
      soundFx.playCardCycle();
    }
    this.lobbyUi = {
      ...this.lobbyUi,
      gachaCategory,
      lastPullResults: [],
      lastEquipPullResults: [],
      lastSkillPullResults: [],
      gachaSummoning: false,
    };
    this.emit();
  };

  selectGachaCurrency = (gachaCurrency: 'gold' | 'gems'): void => {
    this.lobbyUi = {
      ...this.lobbyUi,
      gachaCurrency,
      lastEquipPullResults: [],
      lastSkillPullResults: [],
    };
    this.emit();
  };

  selectGachaBanner = (activeGachaBanner: GachaBannerKind): void => {
    this.cancelSummonGateLoader();
    if (this.gachaTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.gachaTimeoutId);
      this.gachaTimeoutId = null;
    }
    this.lobbyUi = { ...this.lobbyUi, activeGachaBanner, lastPullResults: [], gachaSummoning: false };
    this.emit();
  };

  pullUnitGacha = (banner: GachaBannerKind, count: 1 | 10): void => {
    const res = pullGacha(this.save, banner, count);
    if (res.results.length === 0) return;
    this.save = recordDailyMissionProgress(res.save, 'upgrade_or_summon', 1);
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, lastPullResults: res.results };
    const resultUrls = Array.from(new Set(res.results.map((r) => chibiIdleUrl(r.chibiId))));
    this.triggerGachaPortal(
      res.results.reduce((m, r) => Math.max(m, r.rarity), 1),
      resultUrls,
    );
  };

  pullEquipGacha = (currency: 'gold' | 'gems', count: 1 | 10): void => {
    const res = pullEquipmentGacha(this.save, currency, count);
    if (res.results.length === 0) return;
    this.save = recordDailyMissionProgress(res.save, 'upgrade_or_summon', 1);
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, lastEquipPullResults: res.results };
    const resultUrls = Array.from(new Set(res.results.map((r) => artUrl(customEquipmentIconPath(r.defId)))));
    this.triggerGachaPortal(
      res.results.reduce((m, r) => Math.max(m, r.rarity), 1),
      resultUrls,
    );
  };

  pullSkillGacha = (currency: 'gold' | 'gems', count: 1 | 10): void => {
    const res = pullSkillGacha(this.save, currency, count);
    if (res.results.length === 0) return;
    this.save = recordDailyMissionProgress(res.save, 'upgrade_or_summon', 1);
    this.persistSave();
    this.lobbyUi = { ...this.lobbyUi, lastSkillPullResults: res.results };
    const resultUrls = Array.from(new Set(res.results.map((r) => artUrl(customSkillIconPath(r.skillId)))));
    this.triggerGachaPortal(
      res.results.reduce((m, r) => Math.max(m, r.rarity), 1),
      resultUrls,
    );
  };

  skipGachaAnim = (): void => {
    this.cancelSummonGateLoader();
    if (this.gachaTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.gachaTimeoutId);
      this.gachaTimeoutId = null;
    }
    this.lobbyUi = { ...this.lobbyUi, gachaSummoning: false };
    this.emit();
  };

  toggleGachaRates = (gachaRatesOpen: boolean): void => {
    this.lobbyUi = { ...this.lobbyUi, gachaRatesOpen };
    this.emit();
  };

  inspectFromGacha = (chibiId: string): void => {
    this.cancelSummonGateLoader();
    this.lobbyUi = {
      ...this.lobbyUi,
      tab: 'units',
      inspectedChibiId: chibiId,
      inheritModeTargetId: null,
      gachaSummoning: false,
    };
    this.emit();
  };

  clearPullResults = (): void => {
    this.cancelSummonGateLoader();
    this.lobbyUi = {
      ...this.lobbyUi,
      lastPullResults: [],
      lastEquipPullResults: [],
      lastSkillPullResults: [],
      gachaSummoning: false,
    };
    this.emit();
  };

  autoEquipAfterGacha = (category: GachaCategory, goTower = true): void => {
    this.cancelSummonGateLoader();
    if (category === 'unit') {
      this.save = autoEquipBestTeam(this.save);
    } else if (category === 'equip') {
      this.save = autoEquipBestGear(this.save);
    } else {
      this.save = autoEquipBestSkills(this.save);
    }
    soundFx.playBurnAp();
    this.persistSave();
    this.lobbyUi = {
      ...this.lobbyUi,
      tab: goTower ? 'tower' : this.lobbyUi.tab,
      lastPullResults: [],
      lastEquipPullResults: [],
      lastSkillPullResults: [],
      gachaSummoning: false,
      saveNotice:
        category === 'unit'
          ? 'Top 3 Squad auto-equipped!'
          : category === 'equip'
            ? 'Best Soul Gear auto-equipped!'
            : 'Best Skills auto-equipped!',
    };
    this.emit();
  };

  // === FORGE & META SHOP ACTIONS ===
  changeForgeSubTab = (forgeSubTab: ForgeSubTab): void => {
    if (this.lobbyUi.forgeSubTab !== forgeSubTab) {
      soundFx.playCardCycle();
    }
    this.lobbyUi = { ...this.lobbyUi, forgeSubTab, forgeInspectedRecipeId: null, forgeNotice: null };
    this.emit();
  };

  inspectForgeRecipe = (forgeInspectedRecipeId: string | null): void => {
    this.lobbyUi = { ...this.lobbyUi, forgeInspectedRecipeId };
    this.emit();
  };

  buyShopMaterial = (materialId: string): void => {
    const prevGems = this.save.gems;
    this.save = buyShopMaterial(this.save, materialId);
    if (this.save.gems !== prevGems) {
      soundFx.playCardCycle();
      this.persistSave();
      this.lobbyUi = {
        ...this.lobbyUi,
        forgeNotice: `Purchased ${getMaterialById(materialId).name}!`,
      };
      this.emit();
    }
  };

  craftSixStar = (chibiId: string): void => {
    const res = craftSixStarChibi(this.save, chibiId);
    if (!res.crafted) return;
    this.save = res.save;
    soundFx.playGachaSummon(5);
    this.persistSave();
    const name = getChibiById(chibiId).name;
    this.lobbyUi = {
      ...this.lobbyUi,
      forgeNotice: res.isDuplicate ? `Crafted ${name} ★6 (+80 Essence)!` : `Forged ★6 Overlord: ${name}!`,
    };
    this.emit();
  };

  toggleForgeSacrifice = (chibiId: string): void => {
    const current = this.lobbyUi.forgeSacrifices;
    let next: string[];
    if (current.includes(chibiId)) {
      next = current.filter((id) => id !== chibiId);
    } else if (current.length < 3) {
      next = [...current, chibiId];
    } else {
      next = [...current.slice(1), chibiId];
    }
    this.lobbyUi = { ...this.lobbyUi, forgeSacrifices: next, forgeNotice: null };
    this.emit();
  };

  fuseSevenStar = (targetChibiId: string): void => {
    const sac = this.lobbyUi.forgeSacrifices;
    if (sac.length !== 3) return;
    const res = fuseSevenStarChibi(this.save, targetChibiId, [sac[0], sac[1], sac[2]]);
    if (!res.fused) return;
    this.save = res.save;
    soundFx.playGachaSummon(5);
    this.persistSave();
    const name = getChibiById(targetChibiId).name;
    this.lobbyUi = {
      ...this.lobbyUi,
      forgeSacrifices: [],
      forgeNotice: res.isDuplicate
        ? `Apex Fusion complete: ${name} ★7 (+150 Essence)!`
        : `APEX FUSION AWAKENED: ${name} ★7!`,
    };
    this.emit();
  };

  // === COMBAT & RUN ACTIONS ===
  castSkill = (skillIndex: number): void => {
    const combat = this.run?.combat;
    if (!combat || this.combatResolving || this.towerLoading?.active) return;
    const slot = combat.skills[skillIndex];
    if (!slot || slot.currentCooldown > 0 || (slot.lockedTurns ?? 0) > 0) return;
    const def = getSkillById(slot.skillId);
    const skillSlot = combat.skills[skillIndex];
    const liveApCost = def.consumeAllAp ? 1 : getEffectiveSkillApCost(combat, def.apCost, skillSlot);
    if (combat.ap < liveApCost) return;
    const nextCombat = castEquippedSkill(combat, skillIndex, this.getCombatActionRng());
    if (nextCombat === combat) return;
    const tone: ActionBannerTone = def.archetype === 'STR' ? 'crimson' : def.archetype === 'AGI' ? 'lime' : 'cyan';
    this.setActionBanner(def.name, def.archetype, tone);
    if (this.save.tutorialStage === 'combat_skill' || this.save.tutorialStage === 'combat_combo') {
      this.save = { ...this.save, tutorialStage: 'combat_switch' };
    }
    this.save = recordDailyMissionProgress(this.save, 'combat_actions', 1);
    this.persistSave();
    this.handleCombatTransition(nextCombat);
  };

  basicAttack = (): void => {
    const combat = this.run?.combat;
    if (!combat || this.combatResolving || this.towerLoading?.active) return;
    if (combat.ap < 1) return;
    const nextCombat = useBasicAttack(combat, this.getCombatActionRng());
    if (nextCombat === combat) return;
    this.setActionBanner('STRIKE', 'BASIC', 'lime');
    if (this.save.tutorialStage === 'combat_skill' || this.save.tutorialStage === 'combat_combo') {
      this.save = { ...this.save, tutorialStage: 'combat_switch' };
      this.persistSave();
    }
    this.handleCombatTransition(nextCombat);
  };

  switchSlot = (slotIndex: 0 | 1 | 2): void => {
    const combat = this.run?.combat;
    if (!combat || this.combatResolving || this.towerLoading?.active) return;
    const nextCombat = switchActiveChibi(combat, slotIndex, this.getCombatActionRng());
    if (nextCombat === combat) return;
    this.setActionBanner('UNIT SWITCH', 'TACTICAL', 'lime');
    if (this.save.tutorialStage === 'combat_switch' || this.save.tutorialStage === 'combat_endturn') {
      this.save = { ...this.save, tutorialStage: 'done' };
    }
    this.save = recordDailyMissionProgress(this.save, 'combat_actions', 1);
    this.persistSave();
    this.handleCombatTransition(nextCombat);
  };

  endTurn = (): void => {
    const combat = this.run?.combat;
    if (!combat || this.combatResolving || this.towerLoading?.active) return;
    const nextCombat = endPlayerTurn(combat, this.getCombatActionRng());
    if (nextCombat === combat) return;
    this.setActionBanner('ENEMY PHASE', 'TURN END', 'crimson');
    if (this.save.tutorialStage === 'combat_endturn') {
      this.save = { ...this.save, tutorialStage: 'picker_sector' };
      this.persistSave();
    }
    this.handleCombatTransition(nextCombat);
  };

  openBackpack = (backpackTab: BackpackTab | null): void => {
    this.battleUi = { ...this.battleUi, backpackTab, runMenuOpen: false };
    this.emit();
  };

  toggleRunMenu = (runMenuOpen: boolean): void => {
    this.battleUi = { ...this.battleUi, runMenuOpen };
    this.emit();
  };

  toggleAutoBattle = (): void => {
    const next = !this.battleUi.autoBattle;
    if (!next && this.autoBattleTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.autoBattleTimeoutId);
      this.autoBattleTimeoutId = null;
    }
    this.battleUi = { ...this.battleUi, autoBattle: next };
    soundFx.playCardCycle();
    try {
      window.localStorage.setItem(AUTO_BATTLE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    this.emit();
  };

  toggleBattleSpeed = (): void => {
    const next: 1 | 1.5 = this.battleUi.battleSpeed === 1 ? 1.5 : 1;
    this.battleUi = { ...this.battleUi, battleSpeed: next };
    this.stage.setBattleSpeed(next);
    soundFx.playCardCycle();
    try {
      window.localStorage.setItem(BATTLE_SPEED_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
    this.emit();
  };

  private scheduleAutoBattleTick(): void {
    if (typeof window === 'undefined') return;
    if (!this.battleUi.autoBattle) return;
    if (this.autoBattleTimeoutId !== null) return;
    const tut = this.save.tutorialStage;
    if (
      tut === 'combat_skill' ||
      tut === 'combat_combo' ||
      tut === 'combat_switch' ||
      tut === 'combat_endturn' ||
      tut === 'reward_popup'
    ) {
      return;
    }
    if (
      !this.run ||
      this.run.phase !== 'combat' ||
      !this.run.combat ||
      this.run.combat.outcome !== 'ongoing' ||
      this.combatResolving ||
      this.battleUi.actionLocked ||
      this.towerLoading?.active ||
      this.getTopOverlay() !== null ||
      hasOpenModalDialog()
    ) {
      return;
    }

    const delayMs = this.battleUi.battleSpeed === 1.5 ? 105 : 140;
    this.autoBattleTimeoutId = window.setTimeout(() => {
      this.autoBattleTimeoutId = null;
      if (
        !this.battleUi.autoBattle ||
        !this.run ||
        this.run.phase !== 'combat' ||
        !this.run.combat ||
        this.run.combat.outcome !== 'ongoing' ||
        this.combatResolving ||
        this.battleUi.actionLocked ||
        this.towerLoading?.active ||
        this.getTopOverlay() !== null ||
        hasOpenModalDialog()
      ) {
        return;
      }
      const action = chooseAutoCombatAction(this.run.combat);
      if (action.kind === 'switch') {
        this.switchSlot(action.slotIndex);
      } else if (action.kind === 'skill') {
        this.castSkill(action.skillIndex);
      } else if (action.kind === 'basic') {
        this.basicAttack();
      } else {
        this.endTurn();
      }
    }, delayMs);
  }

  toggleBattleGuide = (guideOpen: boolean): void => {
    this.battleUi = { ...this.battleUi, runMenuOpen: false, guideOpen };
    this.emit();
  };

  requestRetreat = (): void => {
    if (!this.run) return;
    this.battleUi = { ...this.battleUi, runMenuOpen: false, retreatConfirmOpen: true };
    this.emit();
  };

  cancelRetreat = (): void => {
    this.battleUi = { ...this.battleUi, retreatConfirmOpen: false };
    this.emit();
  };

  safeExtractRun = (): void => {
    if (!this.run) return;
    this.clearPendingOutcome();
    this.battleUi = {
      ...this.battleUi,
      runMenuOpen: false,
      retreatConfirmOpen: false,
      backpackTab: null,
      guideOpen: false,
    };
    this.skillPicker = null;
    soundFx.playBurnAp();
    this.run = this.commitRunSummaryToMeta(safeExtractFromRun(this.run));
    this.persistRun();
    cgGameplayStop();
    this.emit();
  };

  confirmRetreat = (): void => {
    if (!this.run) return;
    this.clearPendingOutcome();
    this.battleUi = {
      ...this.battleUi,
      runMenuOpen: false,
      retreatConfirmOpen: false,
      backpackTab: null,
      guideOpen: false,
    };
    this.skillPicker = null;
    this.run = this.commitRunSummaryToMeta(retreatFromRun(this.run));
    this.persistRun();
    cgGameplayStop();
    this.emit();
  };

  selectRoom = (idx: number): void => {
    if (!this.run) return;
    soundFx.playPortalEnter();
    this.skillPicker = null;
    this.battleUi = {
      ...this.battleUi,
      backpackTab: null,
      runMenuOpen: false,
      retreatConfirmOpen: false,
      guideOpen: false,
      lastActionLabel: null,
      lastActionTag: null,
      muted: soundFx.isMuted(),
    };
    this.run = selectFloorChoice(this.run, idx);
    this.persistRun();
    this.emit();
  };

  private finalizeRewardBoonPick(boonId: string | null, skillIndex?: number): void {
    if (!this.run) return;
    if (boonId) {
      soundFx.playBurnAp();
    } else {
      soundFx.playCardCycle();
    }
    this.run = pickRewardBoon(this.run, boonId, undefined, skillIndex);
    if (this.run.phase === 'ascension') {
      this.endingCutsceneStep = 0;
      if (!this.save.nightmareUnlocked && this.run.floor >= 120) {
        this.save = {
          ...this.save,
          nightmareUnlocked: true,
          bestFloor:
            this.run.difficulty === 'nightmare'
              ? this.save.bestFloor
              : Math.max(this.save.bestFloor, this.run.floor),
        };
        this.persistSave();
      }
      cgHappytime();
    }
    this.persistRun();
    this.emit();
  }

  pickRewardBoon = (boonId: string | null): void => {
    if (!this.run) return;
    const boon = boonId ? this.run.rewardBoons.find((b) => b.id === boonId) : null;
    if (boon?.kind === 'draftSkill' && boon.skillId) {
      const alreadyOwned = this.run.equippedSkills.some((sk) => sk.skillId === boon.skillId);
      if (!alreadyOwned) {
        this.openSkillPicker({ kind: 'reward-swap-skill', boonId: boon.id, newSkillId: boon.skillId });
        return;
      }
    }
    this.finalizeRewardBoonPick(boonId);
  };

  nextCutsceneStep = (): void => {
    this.endingCutsceneStep += 1;
    this.emit();
  };

  skipCutscene = (): void => {
    this.endingCutsceneStep = 3;
    this.emit();
  };

  pickAscensionModifier = (modId: AscensionModifierId): void => {
    if (!this.run) return;
    soundFx.playBurnAp();
    this.endingCutsceneStep = 0;
    this.run = chooseAscensionModifier(this.run, modId);
    this.persistRun();
    this.emit();
  };

  claimTowerVictory = (): void => {
    if (!this.run) return;
    soundFx.playBurnAp();
    this.endingCutsceneStep = 0;
    this.run = this.commitRunSummaryToMeta(claimTowerVictory(this.run));
    this.persistRun();
    cgGameplayStop();
    this.emit();
  };

  buyShopItem = (itemId: string): void => {
    if (!this.run) return;
    const item = this.run.shopItems.find((i) => i.id === itemId);
    if (item && !item.sold && this.run.gold >= item.cost && item.kind === 'draftSkill' && item.skillId) {
      const alreadyOwned = this.run.equippedSkills.some((sk) => sk.skillId === item.skillId);
      if (!alreadyOwned) {
        this.openSkillPicker({
          kind: 'shop-swap-skill',
          itemId: item.id,
          newSkillId: item.skillId,
          cost: item.cost,
        });
        return;
      }
    }
    const prevRun = this.run;
    const nextRun = buyShopItem(this.run, itemId);
    if (nextRun !== prevRun) {
      soundFx.playBurnAp();
    } else {
      soundFx.playCardCycle();
    }
    this.run = nextRun;
    this.persistRun();
    this.emit();
  };

  rerollShop = (): void => {
    if (!this.run) return;
    const prevGold = this.run.gold;
    this.run = rerollShop(this.run);
    if (this.run.gold !== prevGold) soundFx.playCardCycle();
    this.persistRun();
    this.emit();
  };

  leaveShop = (): void => {
    if (!this.run) return;
    soundFx.playCardCycle();
    this.skillPicker = null;
    this.run = leaveShop(this.run);
    this.persistRun();
    this.emit();
  };

  restAction = (action: 'heal' | 'deepRest' | 'temper' | 'overclock' | 'purify' | 'extract'): void => {
    if (!this.run) return;
    if (action === 'heal' || action === 'deepRest') {
      soundFx.playHeal();
    } else {
      soundFx.playBurnAp();
    }
    this.skillPicker = null;
    const nextRun = resolveRestAction(this.run, action);
    this.run = nextRun.phase === 'summary' ? this.commitRunSummaryToMeta(nextRun) : nextRun;
    if (this.run.phase === 'summary') cgGameplayStop();
    this.persistRun();
    this.emit();
  };

  resolveVault = (action: 'safe' | 'power' | 'salvage'): void => {
    if (!this.run) return;
    soundFx.playBurnAp();
    this.run = resolveVaultAction(this.run, action);
    this.persistRun();
    this.emit();
  };

  resolveShrine = (action: 'train' | 'forgeCd' | 'forgeMod' | 'transmuteSkill' | 'transmuteRelic' | 'purify' | 'embraceCurse' | 'leave'): void => {
    if (!this.run) return;
    if (action === 'leave') {
      soundFx.playCardCycle();
    } else {
      soundFx.playBurnAp();
    }
    this.run = resolveShrineAction(this.run, action);
    this.persistRun();
    this.emit();
  };

  chooseRoute = (routeIndex: number): void => {
    if (!this.run) return;
    soundFx.playBurnAp();
    this.run = chooseSectorRoute(this.run, routeIndex);
    this.persistRun();
    this.emit();
  };

  fleeBattle = (): void => {
    if (!this.run || this.combatResolving) return;
    const nextRun = fleeCombat(this.run);
    if (nextRun === this.run) return;
    soundFx.playCardCycle();
    if (nextRun.phase === 'combat' && nextRun.combat) {
      this.setActionBanner('FLEE FAILED!', 'LOCKED 1T', 'crimson', 1200);
    } else {
      this.setActionBanner(null);
    }
    this.run = nextRun;
    this.persistRun();
    this.emit();
  };

  openSkillPicker = (mode: SkillPickerMode): void => {
    this.skillPicker = mode;
    this.emit();
  };

  pickSkillForPicker = (skillIndex: number): void => {
    if (!this.run || !this.skillPicker) return;
    const mode = this.skillPicker;
    this.skillPicker = null;
    if (mode.kind === 'reward-swap-skill') {
      this.finalizeRewardBoonPick(mode.boonId, skillIndex);
      return;
    }
    if (mode.kind === 'rest-overclock') {
      this.run = resolveRestAction(this.run, 'overclock', skillIndex);
    } else if (mode.kind === 'shop-empower' || mode.kind === 'shop-swap-skill') {
      this.run = buyShopItem(this.run, mode.itemId, skillIndex);
    } else if (mode.kind === 'shrine-cd') {
      this.run = resolveShrineAction(this.run, 'forgeCd', skillIndex);
    } else if (mode.kind === 'shrine-mod') {
      this.run = resolveShrineAction(this.run, 'forgeMod', skillIndex);
    } else if (mode.kind === 'shrine-transmute-skill') {
      this.run = resolveShrineAction(this.run, 'transmuteSkill', skillIndex);
    }
    soundFx.playBurnAp();
    this.persistRun();
    this.emit();
  };

  resolveEventOption = (optIdx: number): void => {
    if (!this.run) return;
    const nextRun = resolveEventChoice(this.run, optIdx);
    if (nextRun.phase === 'combat') {
      soundFx.playPortalEnter();
    } else {
      soundFx.playCardCycle();
    }
    this.run = nextRun.phase === 'summary' ? this.commitRunSummaryToMeta(nextRun) : nextRun;
    if (this.run.phase === 'summary') cgGameplayStop();
    this.persistRun();
    this.emit();
  };

  finishSummary = (openGacha: boolean): void => {
    this.clearPendingOutcome();
    if (this.run?.summary) {
      this.commitRunSummaryToMeta(this.run);
    }
    this.run = null;
    this.runCompletionCommitted = false;
    this.skillPicker = null;
    this.persistRun();
    cgGameplayStop();
    this.lobbyUi = {
      ...this.lobbyUi,
      tab: openGacha ? 'gacha' : 'tower',
      gachaCategory: openGacha ? 'equip' : this.lobbyUi.gachaCategory,
      lastPullResults: [],
      lastEquipPullResults: [],
      lastSkillPullResults: [],
    };
    this.emit();
  };

  replaySeed = (seed: number): void => {
    if (this.run?.summary) {
      this.commitRunSummaryToMeta(this.run);
    }
    this.launchTowerRun(seed);
  };

  resolveRelicOffer = (action: RelicOfferAction): void => {
    if (!this.run) return;
    const before = this.run;
    const next = resolvePendingRelicOffer(before, action);
    if (next === before) return;
    soundFx.playCardCycle();
    this.run = next;
    this.persistRun();
    this.emit();
  };

  private handleCombatTransition(rawNextCombat: NonNullable<TowerRunState['combat']>): void {
    if (!this.run) return;
    const nextCombat =
      this.pendingCombatActionSeq > (rawNextCombat.actionSeq ?? 0)
        ? { ...rawNextCombat, actionSeq: this.pendingCombatActionSeq }
        : rawNextCombat;
    const schedule = computeCombatEventSchedule(
      nextCombat.lastEvents,
      this.battleUi.reducedMotion,
      this.battleUi.battleSpeed,
    );
    soundFx.playEvents(nextCombat.lastEvents, nextCombat.combo.count, schedule.delays);

    const secondChanceEv = nextCombat.lastEvents.find((e) => e.type === 'secondChance');
    const bossPassiveEv = nextCombat.lastEvents.find((e) => e.type === 'bossPassive');
    const timeTravelEv = nextCombat.lastEvents.find((e) => e.type === 'timeTravel');
    const buffBarrageEv = nextCombat.lastEvents.find((e) => e.type === 'buffBarrage');
    const sigilEv = nextCombat.lastEvents.find((e) => e.type === 'sigilShatter');
    const offHealEv = nextCombat.lastEvents.find((e) => e.type === 'offensiveHeal');
    const crossEv = nextCombat.lastEvents.find((e) => e.type === 'crossCombo');
    const milestoneEv = nextCombat.lastEvents.find((e) => e.type === 'comboMilestone');
    const highlightDurationMs = Math.max(1250, Math.round(schedule.lockDurationSec * 1000) + 320);
    let showedSpecialBanner = false;
    if (secondChanceEv && secondChanceEv.type === 'secondChance') {
      showedSpecialBanner = true;
      this.setActionBanner('SECOND CHANCE!', `+${secondChanceEv.restoredHp} HP`, 'epic', highlightDurationMs);
    } else if (bossPassiveEv && bossPassiveEv.type === 'bossPassive') {
      showedSpecialBanner = true;
      this.setActionBanner(bossPassiveEv.name, bossPassiveEv.detail, 'crimson', highlightDurationMs);
    } else if (timeTravelEv && timeTravelEv.type === 'timeTravel') {
      showedSpecialBanner = true;
      this.setActionBanner(`TIME TRAVEL ×${timeTravelEv.cycles}T`, `${timeTravelEv.spentAp} AP OVERTIME`, 'cyan', highlightDurationMs);
    } else if (buffBarrageEv && buffBarrageEv.type === 'buffBarrage') {
      showedSpecialBanner = true;
      this.setActionBanner(
        buffBarrageEv.isOvertime
          ? `OVERTIME BARRAGE ×${buffBarrageEv.hits}!`
          : `${buffBarrageEv.stat} BUFF BARRAGE ×${buffBarrageEv.hits}!`,
        `-${buffBarrageEv.totalDamage} DMG`,
        'epic',
        highlightDurationMs,
      );
    } else if (sigilEv && sigilEv.type === 'sigilShatter') {
      showedSpecialBanner = true;
      this.setActionBanner(
        sigilEv.maxOverbreak ? `${sigilEv.stat} OVERBREAK ×${sigilEv.stacks}!` : `${sigilEv.stat} SIGIL SHATTER ×${sigilEv.stacks}`,
        `+${sigilEv.bonusPct}% SWITCH`,
        'epic',
        highlightDurationMs,
      );
    } else if (offHealEv && offHealEv.type === 'offensiveHeal') {
      showedSpecialBanner = true;
      this.setActionBanner('OFFENSIVE HEAL', `-${offHealEv.damage} PIERCE`, 'lime', highlightDurationMs);
    } else if (crossEv && crossEv.type === 'crossCombo') {
      showedSpecialBanner = true;
      this.setActionBanner(
        crossEv.guardBroken ? 'GUARD BREAK!' : `${crossEv.fromStat} → ${crossEv.toStat}`,
        'CROSS SYNC',
        'epic',
        highlightDurationMs,
      );
    } else if (milestoneEv && milestoneEv.type === 'comboMilestone') {
      showedSpecialBanner = true;
      this.setActionBanner(milestoneEv.label, 'COMBO MILESTONE', 'epic', highlightDurationMs);
    }

    if (this.actionLockTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.actionLockTimeoutId);
      this.actionLockTimeoutId = null;
    }
    if (this.victoryBannerTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.victoryBannerTimeoutId);
      this.victoryBannerTimeoutId = null;
    }

    if (nextCombat.outcome === 'victory' || nextCombat.outcome === 'defeat') {
      const isVictory = nextCombat.outcome === 'victory';
      this.combatResolving = true;
      this.bufferedCombatAction = null;
      this.battleUi = { ...this.battleUi, actionLocked: true };
      if (isVictory && nextCombat.enemy.isBoss) {
        cgHappytime();
      } else if (!isVictory) {
        cgGameplayStop();
      }
      let resolvedRun = isVictory
        ? resolveCombatVictory(this.run, nextCombat)
        : resolveCombatDefeat(this.run, nextCombat);

      if (isVictory) {
        this.save = recordDailyMissionProgress(this.save, 'clear_floors', 1);
        if (nextCombat.enemy.isBoss) {
          this.save = recordDailyMissionProgress(this.save, 'defeat_boss', 1);
        }
        this.persistSave();
        this.persistRun(resolvedRun);
      } else {
        resolvedRun = this.commitRunSummaryToMeta(resolvedRun);
        this.persistRun(null);
      }

      this.run = { ...this.run, combat: nextCombat, hp: nextCombat.playerHp, maxHp: nextCombat.playerMaxHp };

      const outcomeDelayMs = Math.round(schedule.outcomeDelaySec * 1000);
      const baseSettleMs = 960;
      const settleMs =
        this.battleUi.battleSpeed === 1.5 ? Math.round(baseSettleMs * 0.72) : baseSettleMs;
      const totalOutcomeMs = outcomeDelayMs + settleMs;

      if (showedSpecialBanner && outcomeDelayMs > 320 && typeof window !== 'undefined') {
        this.victoryBannerTimeoutId = window.setTimeout(() => {
          this.victoryBannerTimeoutId = null;
          if (!this.run) return;
          this.setActionBanner(
            isVictory ? 'TARGET ELIMINATED' : 'UNIT DOWN',
            isVictory ? 'VICTORY' : 'SIGNAL LOST',
            isVictory ? 'epic' : 'crimson',
            settleMs,
          );
          this.emit();
        }, outcomeDelayMs);
      } else {
        this.setActionBanner(
          isVictory ? 'TARGET ELIMINATED' : 'UNIT DOWN',
          isVictory ? 'VICTORY' : 'SIGNAL LOST',
          isVictory ? 'epic' : 'crimson',
          totalOutcomeMs,
        );
      }
      this.emit();

      if (this.outcomeTimeoutId !== null && typeof window !== 'undefined') {
        window.clearTimeout(this.outcomeTimeoutId);
      }
      this.outcomeTimeoutId = window.setTimeout(() => {
        this.outcomeTimeoutId = null;
        this.combatResolving = false;
        this.battleUi = { ...this.battleUi, actionLocked: false };
        if (!this.run) return;
        this.setActionBanner(null);
        this.run = resolvedRun;
        this.persistRun();
        this.emit();
      }, totalOutcomeMs);
      return;
    }

    // Ongoing combat: enforce 0.5s+ action pacing lock synchronized with staggered multi-hit / enemy animations
    this.run = { ...this.run, combat: nextCombat, hp: nextCombat.playerHp, maxHp: nextCombat.playerMaxHp };
    this.persistRun();
    if (typeof window !== 'undefined') {
      const lockMs = Math.round(schedule.lockDurationSec * 1000);
      this.combatResolving = true;
      this.battleUi = { ...this.battleUi, actionLocked: true };
      this.emit();
      this.actionLockTimeoutId = window.setTimeout(() => {
        this.actionLockTimeoutId = null;
        this.combatResolving = false;
        if (this.battleUi.actionLocked) {
          this.battleUi = { ...this.battleUi, actionLocked: false };
          this.emit();
        }
        const pending = this.bufferedCombatAction;
        this.bufferedCombatAction = null;
        if (
          pending &&
          Date.now() <= pending.expiresAt &&
          this.run?.phase === 'combat' &&
          this.run.combat?.outcome === 'ongoing' &&
          this.getTopOverlay() === null &&
          !hasOpenModalDialog()
        ) {
          pending.run();
        }
      }, lockMs);
    } else {
      this.emit();
    }
  }
}
