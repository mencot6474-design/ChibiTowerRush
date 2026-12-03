export type RarityTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type StatArchetype = 'STR' | 'AGI' | 'INT' | 'MHP';

export type ChibiTrait = 'crimson' | 'frost' | 'chrono' | 'abyss' | 'eclipse' | 'astral';

export type StatusKind =
  | 'strUp'
  | 'agiUp'
  | 'intUp'
  | 'regen'
  | 'counter'
  | 'chill'
  | 'blind'
  | 'injury'
  | 'dizzy'
  | 'protectPierced'
  | 'bleed'
  | 'curse'
  | 'strVuln'
  | 'agiVuln'
  | 'intVuln'
  | 'mhpVuln'
  | 'strSigil'
  | 'agiSigil'
  | 'intSigil'
  | 'mhpSigil'
  | 'strAction'
  | 'agiAction'
  | 'intAction'
  | 'mhpAction';

export type StatusMap = Partial<Record<StatusKind, number>>;

export type SigilMap = Record<StatArchetype, number>;

export interface CoreStats {
  maxHp: number;
  str: number;
  agi: number;
  int: number;
}

// === RPG MODIFIER STACK (from rpg skill Pattern 1) ===
export type StatKey = 'maxHp' | 'str' | 'agi' | 'int';
export type ModifierKind = 'flat' | 'pct';

export interface StatModifier {
  stat: StatKey;
  kind: ModifierKind;
  value: number;
  source: string;
}

// === EQUIPMENT SYSTEM (6 Soul-Strike Style Slots) ===
export type EquipmentSlot = 'weapon' | 'helm' | 'accessory' | 'armor' | 'wings' | 'core';

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'weapon',
  'helm',
  'accessory',
  'armor',
  'wings',
  'core',
] as const;

export interface EquipmentDef {
  id: string;
  name: string;
  slot: EquipmentSlot;
  rarity: RarityTier;
  setTrait: ChibiTrait;
  icon: string;
  baseStats: Partial<CoreStats>;
  pctStats?: Partial<CoreStats>;
  description: string;
}

export interface OwnedEquipmentItem {
  uid: string;
  defId: string;
  level: number;
  enhance: number;
}

export interface SynergyBonus {
  trait: ChibiTrait;
  count: number;
  tier: 0 | 2 | 4 | 6;
  label: string;
  modifiers: StatModifier[];
}

export interface LoadoutPreset {
  teamIds: [string, string, string];
  artifactId: string | null;
  gear: Partial<Record<EquipmentSlot, string | null>>;
  skills: [string | null, string | null, string | null, string | null];
}

// === OWNED SKILL PROGRESSION ===
export interface OwnedSkillState {
  skillId: string;
  level: number;
  copies: number;
}

export interface ChibiDef {
  id: string;
  name: string;
  rarity: RarityTier;
  archetype: StatArchetype;
  trait: ChibiTrait;
  isBossPool: boolean;
  baseStats: CoreStats;
  starterAbilityIds: readonly [string, string, string];
  passiveId: string;
  switchAbilityId: string;
}

export type AbilityTarget = 'enemy' | 'self';

export type AbilityEffect =
  | {
      kind: 'damage';
      stat: StatArchetype;
      ratio: number;
      hits?: number;
      pierceGuard?: boolean;
      /** Bonus power % per active Combo stack (Combo Synergy Scaling). */
      comboScalePct?: number;
      /** Max bonus power % scaling with missing HP % (Berserker Grudge). */
      grudgeMaxPct?: number;
      /** Consumes target status stacks for bonus piercing damage (Status Burst). */
      consumeStatus?: { status: 'bleed' | 'chill' | 'curse' | 'blind'; ratioPerStack: number };
    }
  | { kind: 'guard'; stat: StatArchetype; ratio: number; flat?: number }
  | {
      kind: 'heal';
      stat: StatArchetype;
      ratio: number;
      flat?: number;
      offensiveOverhealPct?: number;
      protectivePct?: number;
    }
  | { kind: 'applyStatus'; target: AbilityTarget; status: StatusKind; stacks: number }
  | { kind: 'gainAp'; amount: number }
  | { kind: 'reduceCooldown'; amount: number }
  | { kind: 'cleanse'; count: number }
  | { kind: 'gainSigil'; stat: StatArchetype; amount: number }
  | { kind: 'gainActionBuff'; stat: StatArchetype | 'ACTIVE'; amount: number }
  | { kind: 'doubleActionBuff'; stat: StatArchetype | 'ACTIVE' | 'ALL'; maxAdd?: number }
  | { kind: 'selfHpCost'; pct: number }
  | { kind: 'buffScaleDamage'; stat: StatArchetype; baseRatio: number; perBuffRatio: number; hitsPerBuffs?: number }
  | { kind: 'timeTravel'; bonusCycles?: number; maxCycles?: number };

export interface SkillDef {
  id: string;
  name: string;
  archetype: StatArchetype | 'SKILL';
  apCost: number;
  consumeAllAp?: boolean;
  cooldown: number;
  rarity: RarityTier;
  icon: string;
  description: string;
  comboGain?: number;
  comboBlend?: boolean;
  effects: readonly AbilityEffect[];
}

export type AbilityCardDef = SkillDef;

/** In-run Skill Forge mutators for 4-slot skill bars. */
export type SkillSlotMod = 'broken' | 'momentum' | 'autoRelay' | 'firstStrike' | 'echo';

export interface CombatSkillSlot {
  skillId: string;
  level: number;
  currentCooldown: number;
  runBonusPct: number;
  /** Permanent in-run cooldown reduction (e.g., from Tech Shrine / Boon), clamped to min 1T when base > 0. */
  cooldownReduction?: number;
  /** In-run Trait Mod infused at Tech Shrine (Broken, Momentum, Auto-Relay, First Strike, Echo). */
  mod?: SkillSlotMod;
  /** Temporary enemy Jam/Lock turns blocking this slot from being cast. */
  lockedTurns?: number;
}

export type PassiveTrigger =
  | 'combatStartGuard'
  | 'combatStartAp'
  | 'turnStartHaste'
  | 'turnStartRegen'
  | 'onAttackBleed'
  | 'onAttackChill'
  | 'onAttackCurse'
  | 'onSwitchGuard'
  | 'onSwitchDamage'
  | 'onSwitchAp'
  | 'onSwitchHaste'
  | 'onSwitchCombo'
  | 'strPercent'
  | 'agiPercent'
  | 'intPercent'
  | 'mhpPercent'
  | 'counterThorns'
  | 'protectCounter'
  | 'pierceBonus'
  | 'healBoost'
  | 'critStrike'
  | 'strMaster'
  | 'agiMaster'
  | 'intMaster'
  | 'mhpMaster'
  | 'comboPowerAmp'
  | 'onCrossComboBurst'
  | 'onCrossComboAp'
  | 'onCrossComboHaste'
  | 'onCrossComboGuard'
  | 'eoaDamage'
  | 'eoaBarrage'
  | 'eoaGuard'
  | 'eoaHeal'
  | 'eotDamage'
  | 'eotApBarrage'
  | 'eotGuard'
  | 'eotHeal'
  | 'eotBleed'
  | 'eotCurse'
  | 'eotBuffBarrage'
  | 'offensiveHeal'
  | 'protectiveHeal'
  | 'buffGainBonus'
  | 'onSwitchActionBuff'
  | 'buffOverdrive'
  | 'comboSwitchReset'
  | 'comboBlend'
  | 'bleedMastery'
  | 'curseMastery'
  | 'vulnMastery'
  | 'secondChance'
  | 'sigilPowerAmp'
  | 'bonusSigilGain'
  | 'onSwitchShatterAp'
  | 'omniShatter'
  | 'turnStartSigil'
  | 'onSwitchPlantSigil'
  | 'statExtraCombo';

export interface PassiveBonusEffect {
  trigger: PassiveTrigger;
  value: number;
  archetype?: StatArchetype | 'ALL';
}

export interface PassiveDef {
  id: string;
  name: string;
  trait: ChibiTrait;
  archetype?: StatArchetype;
  category?: 'mastery' | 'combo' | 'switch' | 'eoa' | 'eot' | 'defense' | 'status' | 'stat';
  description: string;
  trigger: PassiveTrigger;
  value: number;
  /** Optional secondary passive effects for ★6 Overlord & ★7 Apex compound Combo engines. */
  bonuses?: readonly PassiveBonusEffect[];
}

export interface SwitchAbilityDef {
  id: string;
  name: string;
  description: string;
  comboGain?: number;
  effects: readonly AbilityEffect[];
}

export interface RelicDef {
  id: string;
  name: string;
  rarity: RarityTier;
  bossOnly?: boolean;
  description: string;
  effect:
    | { kind: 'bonusStartAp'; amount: number; allStatMaster?: boolean }
    | { kind: 'bonusStartGuard'; amount: number; guardPct?: number }
    | { kind: 'bonusMhpPct'; pct: number; extraCombo?: number }
    | { kind: 'bonusMhpAndGuard'; mhpPct: number; startGuard: number; guardPct?: number }
    | { kind: 'bonusAllStatsPct'; pct: number; comboBlend?: boolean; comboPowerAmpPct?: number }
    | { kind: 'bonusStrPct'; pct: number; extraCombo?: number }
    | { kind: 'bonusAgiPct'; pct: number; extraCombo?: number }
    | { kind: 'bonusIntPct'; pct: number; extraCombo?: number }
    | { kind: 'onSwitchGuard'; amount: number; guardPct?: number; extraSwitchCombo?: number }
    | { kind: 'onSwitchHaste'; amount: number; crossResetsSwitch?: boolean }
    | { kind: 'goldBonusPct'; pct: number }
    | { kind: 'onKillHealPct'; pct: number }
    | { kind: 'bleedAmp'; bonus: number }
    | { kind: 'curseAmp'; bonus: number }
    | { kind: 'turnStartGuard'; amount: number; guardPct?: number }
    | { kind: 'turnStartSigil'; stats: readonly StatArchetype[]; amount: number }
    | { kind: 'sigilMastery'; burstPct: number; onSwitchAmount: number }
    | { kind: 'offensiveHeal'; pct: number }
    | { kind: 'protectiveHeal'; pct: number }
    | { kind: 'buffMastery'; startActionBuffs: number; gainBonus: number; barragePct: number }
    | { kind: 'eotBuffEcho'; dmgPct: number };
}

export type BossPassiveId =
  | 'cinder-shell'
  | 'sovereign-thorns'
  | 'hemorrhage-aura'
  | 'permafrost-lock'
  | 'crushing-depths'
  | 'temporal-tax'
  | 'radiant-aegis'
  | 'shatter-gaze'
  | 'astral-siphon'
  | 'sanctified-purity'
  | 'prismatic-adaptation'
  | 'event-horizon';

export interface BossPassiveDef {
  id: BossPassiveId;
  bossChibiId: string;
  name: string;
  counterTag: string;
  description: string;
  counterplay: string;
  accentHex: string;
}

export type EliteTraitId =
  | 'spiked-carapace'
  | 'shieldbreaker'
  | 'hex-leech'
  | 'phase-barrier'
  | 'tempo-drain'
  | 'slot-jammer'
  | 'mana-tax'
  | 'buff-pilfer';

export interface EliteTraitDef {
  id: EliteTraitId;
  name: string;
  shortDesc: string;
  accentHex: string;
}

export type RuleTier = 'green' | 'gold' | 'red';
export type SignalTier = 'green' | 'violet' | 'crimson';

export type TowerPactId =
  | 'costly-tempo'
  | 'iron-bastion'
  | 'blood-tax'
  | 'relay-desync'
  | 'early-elites'
  | 'glass-protocol'
  | 'signal-fog'
  | 'black-market';

export interface TowerPactDef {
  id: TowerPactId;
  name: string;
  tier: 'gold' | 'red';
  shortDesc: string;
  lootBonusPct: number;
  accentHex: string;
  icon: string;
}

export type TowerAnomalyId =
  | 'signal-scramble'
  | 'crimson-overdrive'
  | 'mimic-protocol'
  | 'ambush-alert'
  | 'shield-fracture'
  | 'resonance-surge'
  | 'black-market-flux'
  | 'chrono-flow'
  | 'bounty-horizon'
  | 'costly-law'
  | 'turn-pressure'
  | 'blood-seal-law';

export interface TowerAnomalyDef {
  id: TowerAnomalyId;
  name: string;
  badge: string;
  tier: RuleTier;
  hazardText: string;
  boonText: string;
  accentHex: string;
  icon: string;
}

export type RunCurseId =
  | 'market-tax'
  | 'tag-lag'
  | 'cracked-aegis'
  | 'static-bleed'
  | 'signal-fog'
  | 'dampened-mend';

export interface RunCurseDef {
  id: RunCurseId;
  name: string;
  shortDesc: string;
  accentHex: string;
}

export type RunBlessingId =
  | 'haste-overclock'
  | 'bounty-signal'
  | 'aegis-shield'
  | 'combo-catalyst'
  | 'sigil-echo'
  | 'vanguard-vigor';

export interface RunBlessingDef {
  id: RunBlessingId;
  name: string;
  shortDesc: string;
  defaultCharges: number;
  accentHex: string;
}

export interface ActiveRunBlessing {
  id: RunBlessingId;
  remainingCombats: number;
}

export type PortalColor = 'emerald' | 'gold' | 'amber' | 'violet';

export interface PortalDef {
  color: PortalColor;
  name: string;
  kicker: string;
  subtitle: string;
  accentHex: string;
}

export interface SectorRouteOption {
  backdropId: string;
  chapterName: string;
  bossId: string;
  bossPassiveId: BossPassiveId;
  bossMaterialId: string;
  anomalyId: TowerAnomalyId;
  riskTier: 'standard' | 'hazard' | 'apex';
  rewardBonusPct: number;
}

export interface PendingVaultState {
  powerRiskPct: number;
  bonusGold: number;
  fromPortal?: boolean;
}

export interface PendingCombatMeta {
  choiceId?: string;
  isMimic?: boolean;
  isAmbush?: boolean;
  rewardBonusPct?: number;
  skipToFloor?: number;
  bonusGems?: number;
  guaranteedBossRelic?: boolean;
}

export interface EventOptionDef {
  label: string;
  description: string;
  outcome:
    | { kind: 'healPct'; pct: number }
    | { kind: 'tradeHpForRelic'; hpCostPct: number }
    | { kind: 'tradeHpForGold'; hpCostPct: number; gold: number }
    | { kind: 'boostAllStats'; pct: number; hpCostPct?: number }
    | { kind: 'gainGold'; gold: number }
    | { kind: 'empowerSkill'; bonusPct: number; hpCostPct?: number }
    | { kind: 'gainMaxHp'; amount: number; hpCostPct?: number }
    | { kind: 'triggerAmbush'; isElite?: boolean; rewardBonusPct: number; bonusGems?: number }
    | {
        kind: 'gamble';
        winChance: number;
        winGold?: number;
        winGems?: number;
        winRelic?: boolean;
        winStatsPct?: number;
        loseHpPct: number;
        loseCurse?: boolean;
      }
    | { kind: 'grantBlessing'; blessingId: RunBlessingId; hpCostPct?: number; goldCost?: number }
    | {
        kind: 'inflictCurseForJackpot';
        curseId?: RunCurseId;
        gold?: number;
        gems?: number;
        relic?: boolean;
        statsPct?: number;
        levelUp?: number;
      }
    | { kind: 'purifyCurse'; healPct?: number; goldCost?: number }
    | { kind: 'transmuteRelic'; fallbackGold: number }
    | { kind: 'levelBoost'; levels: number; hpCostPct?: number; goldCost?: number }
    | { kind: 'openPortal'; portalColor: PortalColor }
    | { kind: 'safeExtract' };
}

export interface EventDef {
  id: string;
  title: string;
  prompt: string;
  tag?: 'HAZARD' | 'GAMBLE' | 'SHRINE' | 'RIFT' | 'CURSE' | 'BOON' | 'EXTRACT';
  signalTier?: SignalTier;
  options: readonly EventOptionDef[];
}

export type FloorNodeKind = 'combat' | 'elite' | 'event' | 'rest' | 'shop' | 'treasure' | 'boss' | 'portal' | 'shrine';

export interface RoomChoice {
  id: string;
  kind: FloorNodeKind;
  title: string;
  subtitle: string;
  enemyId?: string;
  portalColor?: PortalColor;
  /** Unknown signal color tier for 'event' nodes (green/violet/crimson). */
  signalTier?: SignalTier;
  /** Masked by Signal Scramble / Signal Fog anomaly (+50% reward bonus when entered). */
  masked?: boolean;
}

export type EnemyIntentKind = 'attack' | 'multiAttack' | 'guard' | 'buff' | 'debuff' | 'charge' | 'nuke';

export interface EnemyIntent {
  kind: EnemyIntentKind;
  damage: number;
  hits: number;
  guard: number;
  status?: StatusKind;
  statusStacks?: number;
  label: string;
}

export interface EnemyCombatant {
  chibiId: string;
  name: string;
  isBoss: boolean;
  isElite: boolean;
  isMimic?: boolean;
  isAmbush?: boolean;
  bossPassiveId?: BossPassiveId;
  eliteTraitId?: EliteTraitId;
  bossPhaseTriggered?: boolean;
  bossInvincibleTurns?: number;
  bossReviveUsed?: boolean;
  bossAdaptedStat?: StatArchetype | null;
  bossLawIndex?: number;
  bossHitsTakenThisTurn?: number;
  bossTurnDamageTaken?: number;
  /** Boss Resilience: stagger meter (`0` -> 1T full stun + full reset + 2T CC immunity) */
  bossPoise?: number;
  bossMaxPoise?: number;
  bossStunnedTurns?: number;
  bossCcImmuneTurns?: number;
  /** Crossed HP % Phase Break gates (`75`, `50`, `25`) */
  bossThresholdsTriggered?: number[];
  /** Soft Enrage stacks starting Turn 6 (`+15%` DMG per stack) */
  bossEnrageStacks?: number;
  hp: number;
  maxHp: number;
  guard: number;
  atk: number;
  statuses: StatusMap;
  intent: EnemyIntent;
  turnPatternIndex: number;
}

export interface EquippedChibiSlot {
  chibiId: string;
  stars: number;
  inheritedPassiveId: string | null;
}

export type VfxSheetId =
  | 'str-slash'
  | 'agi-flurry'
  | 'int-plasma'
  | 'frost-lance'
  | 'void-curse'
  | 'mhp-bash'
  | 'guard-aegis'
  | 'heal-mend'
  | 'buff-surge'
  | 'cross-combo';

export type CombatVisualEvent =
  | {
      type: 'playerAttack';
      chibiId: string;
      damage: number;
      pierced: boolean;
      crit?: boolean;
      overkill?: boolean;
      stat?: StatArchetype;
      vfxId?: VfxSheetId;
      enemyHpAfter?: number;
      enemyGuardAfter?: number;
    }
  | {
      type: 'enemyAttack';
      damage: number;
      blocked: number;
      missed?: boolean;
      playerHpAfter?: number;
      playerGuardAfter?: number;
    }
  | { type: 'switchChibi'; fromId: string; toId: string; slotIndex: 0 | 1 | 2; apSpent: number }
  | { type: 'playerGuard'; amount: number }
  | { type: 'playerHeal'; amount: number; playerHpAfter?: number; playerGuardAfter?: number }
  | {
      type: 'offensiveHeal';
      overheal: number;
      damage: number;
      stat?: StatArchetype;
      enemyHpAfter?: number;
      enemyGuardAfter?: number;
    }
  | { type: 'buffBarrage'; stat: StatArchetype; stacks: number; hits: number; totalDamage: number; isOvertime: boolean }
  | { type: 'timeTravel'; cycles: number; spentAp: number }
  | { type: 'skillVfx'; target: 'player' | 'enemy'; vfxId: VfxSheetId }
  | {
      type: 'statusTick';
      target: 'player' | 'enemy';
      status: StatusKind;
      amount: number;
      enemyHpAfter?: number;
      enemyGuardAfter?: number;
      playerHpAfter?: number;
      playerGuardAfter?: number;
    }
  | { type: 'comboMilestone'; stat: StatArchetype; count: number; label: string }
  | {
      type: 'crossCombo';
      fromStat: StatArchetype;
      toStat: StatArchetype;
      count: number;
      damage: number;
      guardBroken: boolean;
      enemyHpAfter?: number;
      enemyGuardAfter?: number;
    }
  | { type: 'sigilShatter'; stat: StatArchetype; stacks: number; bonusPct: number; damage: number; maxOverbreak: boolean }
  | {
      type: 'secondChance';
      restoredHp: number;
      grantedGuard: number;
      playerHpAfter?: number;
      playerGuardAfter?: number;
    }
  | { type: 'bossPassive'; name: string; detail: string }
  | { type: 'victory' }
  | { type: 'defeat' };

export interface ComboState {
  activeStat: StatArchetype | null;
  count: number;
  crossCount: number;
  maxStreak: number;
}

export interface GearSigilEffects {
  turnStart: Partial<Record<StatArchetype, number>>;
  onSwitch: Partial<Record<StatArchetype, number>>;
  burstBonusPct: number;
  /** Crimson Fury 4pc/6pc: STR Combo & Bleed burst synergy */
  strComboDmgPct?: number;
  strExtraComboPerTurn?: number;
  bleedDmgPct?: number;
  /** Glacier Bastion 4pc/6pc: Turn-start Guard & Heal-to-Guard/Overheal synergy */
  turnStartGuardPct?: number;
  protectiveHealPct?: number;
  offensiveHealPct?: number;
  /** Chrono Tempo 4pc/6pc: Action Buff, Barrage/EoT & Turn-1 CD Haste synergy */
  startAgiActionBuffs?: number;
  barrageDmgPct?: number;
  turn1CdHaste?: number;
  /** Abyssal Arcana 4pc/6pc: Curse & Sigil detonation amp */
  curseDmgPct?: number;
  /** Eclipse Edge 4pc/6pc: Switch Relay & Cross-Combo amp */
  crossComboDmgPct?: number;
  freeFirstSwitchPerTurn?: boolean;
  /** Astral Radiance 4pc/6pc: Dual Sigil & Heal power amp */
  healPowerPct?: number;
}

export interface SquadTraitResonance {
  trait: ChibiTrait | 'prism';
  count: 2 | 3;
  label: string;
  desc: string;
  statPct: number;
  primaryStat: StatKey;
  allStatsPct?: number;
  startSigil?: { stat: StatArchetype; amount: number };
  startGuardPct?: number;
  startActionBuff?: { stat: StatArchetype; amount: number };
  onSwitchSigil?: number;
  sigilBurstPct?: number;
}

export interface SquadResonanceBonus {
  archetypeKind: 'tri-style' | 'dual-focus' | 'mono-sovereign';
  archetypeLabel: string;
  archetypeDesc: string;
  dominantArchetype?: StatArchetype;
  archetypeDmgPct: number;
  crossComboDmgPct: number;
  crossComboActionBuff: number;
  startActionBuffs: Partial<Record<StatArchetype, number>>;
  startCombo?: { stat: StatArchetype; stacks: number };
  traitResonance?: SquadTraitResonance;
}

export interface CombatState {
  floor: number;
  chapterId?: string;
  turn: number;
  actionSeq?: number;
  lastDamageSource?: string;
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot];
  activeSlotIndex: 0 | 1 | 2;
  runLevel: number;
  playerHp: number;
  playerMaxHp: number;
  playerGuard: number;
  playerStatuses: StatusMap;
  secondChanceCharges?: number;
  secondChanceUsed?: Partial<Record<0 | 1 | 2, number>>;
  stats: CoreStats;
  gearModifiers: StatModifier[];
  sigilSynergy?: GearSigilEffects;
  squadResonance?: SquadResonanceBonus;
  crimsonGearExtraComboUsedTurn?: number;
  eclipseFreeSwitchUsedTurn?: number;
  triStyleFirstSwitchUsed?: boolean;
  runStatBonusPct: number;
  runBonusMaxHp?: number;
  ap: number;
  maxAp: number;
  /** Tracks total bonus AP gained during the current player turn (capped by MAX_BONUS_AP_PER_TURN). */
  bonusApGainedThisTurn?: number;
  switchCost: number;
  combo: ComboState;
  sigils?: SigilMap;
  skills: CombatSkillSlot[];
  relicIds: string[];
  difficulty?: TowerDifficulty;
  ascensionModifiers?: AscensionModifierId[];
  activePacts?: TowerPactId[];
  activeAnomalies?: TowerAnomalyId[];
  activeCurses?: RunCurseId[];
  activeBlessings?: RunBlessingId[];
  playerActionsThisTurn?: number;
  skillCastsThisBattle?: Record<number, number>;
  fleeAttempted?: boolean;
  enemy: EnemyCombatant;
  outcome: 'ongoing' | 'victory' | 'defeat';
  lastEvents: CombatVisualEvent[];
}

export interface RewardBoon {
  id: string;
  kind:
    | 'statBoost'
    | 'empowerSkill'
    | 'goldCache'
    | 'healPct'
    | 'maxHpPct'
    | 'runLevel'
    | 'skillCd'
    | 'draftSkill'
    | 'blessing'
    | 'purifyCurse'
    | 'cursePower'
    | 'materialCrate';
  name: string;
  description: string;
  stat?: StatArchetype;
  value: number;
  skillIndex?: number;
  skillId?: string;
  blessingId?: RunBlessingId;
}

export interface ShopItem {
  id: string;
  kind: 'statBoost' | 'relic' | 'heal' | 'empowerSkill' | 'purifyCurse' | 'levelUp' | 'blessing' | 'skillCd' | 'draftSkill';
  refId?: string;
  skillId?: string;
  blessingId?: RunBlessingId;
  name: string;
  description: string;
  cost: number;
  value?: number;
  sold: boolean;
}

export type TowerDifficulty = 'normal' | 'nightmare';

export interface DefeatCauseSummary {
  floor: number;
  enemyId: string;
  enemyName: string;
  isBoss: boolean;
  isElite: boolean;
  sourceLabel?: string;
}

export interface RunSummary {
  runSeed?: number;
  dailyDateKey?: string;
  difficulty?: TowerDifficulty;
  reachedFloor: number;
  floorsCleared?: number;
  combatWins?: number;
  squadChibiIds?: [string, string, string];
  defeatedBosses: number;
  earnedGold: number;
  earnedGems: number;
  extractionDepthGems?: number;
  firstClearMilestoneGems?: number;
  firstClearFloors?: number[];
  chibiMasteryGems?: number;
  chibiMasteryCount?: number;
  earnedEssence: number;
  earnedArtifactShards?: number;
  earnedMaterials?: Record<string, number>;
  encounteredEnemyIds: string[];
  victory: boolean;
  extractionMode?: 'safe' | 'defeat' | 'abort-combat' | 'abort-run';
  lootRetentionPct?: number;
  activePacts?: TowerPactId[];
  pactLootBonusPct?: number;
  defeatCause?: DefeatCauseSummary;
  newlyUnlocked?: string[];
}

export type AscensionModifierId =
  | 'enemy-hp-surge'
  | 'enemy-atk-frenzy'
  | 'thorns-protocol'
  | 'iron-citadel'
  | 'chrono-overdrive'
  | 'void-singularity';

export interface AscensionModifierDef {
  id: AscensionModifierId;
  name: string;
  hazardText: string;
  boonText: string;
  icon?: string;
  enemyHpPct?: number;
  enemyAtkPct?: number;
  enemyStartCounter?: number;
  enemyStartGuardPct?: number;
  playerBonusAp?: number;
  playerAllStatsPct?: number;
  playerPiercePct?: number;
  playerTurnStartHaste?: number;
  rewardBonusPct?: number;
  bossShardBonus?: number;
}

export type TowerRunPhase =
  | 'picker'
  | 'combat'
  | 'reward'
  | 'shop'
  | 'rest'
  | 'event'
  | 'vault'
  | 'shrine'
  | 'route'
  | 'ascension'
  | 'summary';

export interface TowerRunState {
  runSeed?: number;
  dailyDateKey?: string;
  difficulty?: TowerDifficulty;
  floor: number;
  chapter: number;
  backdropId: string;
  phase: TowerRunPhase;
  ascensionCycle?: number;
  ascensionModifiers?: AscensionModifierId[];
  pendingAscensionChoices?: AscensionModifierId[];
  /** When true, picking a Tower Law at B30F/B60F/B90F continues into the 3 Mirror Glass Route Portals. */
  pendingLawBeforeRoute?: boolean;
  endingCutsceneSeen?: boolean;
  activePacts?: TowerPactId[];
  prevFloorKinds?: FloorNodeKind[];
  curses?: RunCurseId[];
  blessings?: ActiveRunBlessing[];
  activeAnomalies?: TowerAnomalyId[];
  visitedBackdrops?: string[];
  pendingRouteChoices?: SectorRouteOption[];
  pendingVault?: PendingVaultState | null;
  pendingCombatMeta?: PendingCombatMeta | null;
  shopRerollCost?: number;
  loopPortalUsedChapter?: number;
  cursePowerStacks?: number;
  shrineUsedServices?: string[];
  sectorRewardBonusPct?: number;
  startingFloor?: number;
  floorsCleared?: number;
  combatWins?: number;
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot];
  equippedGear: OwnedEquipmentItem[];
  equippedSkills: CombatSkillSlot[];
  runStatBonusPct: number;
  runBonusMaxHp: number;
  runLevel: number;
  maxLevelCap: number;
  exp: number;
  expToNext: number;
  hp: number;
  maxHp: number;
  gold: number;
  earnedGold: number;
  earnedGems: number;
  earnedEssence: number;
  earnedArtifactShards: number;
  lastBossArtifactShards: number;
  earnedMaterials?: Record<string, number>;
  lastCombatMaterials?: Record<string, number>;
  defeatedBosses: number;
  relicIds: string[];
  /** Newly dropped Relics awaiting player choice (Equip / Swap / Trash for Gold) via Mini Relic Popup. */
  pendingRelicOffers?: string[];
  encounteredEnemyIds: string[];
  roomChoices: RoomChoice[];
  combat: CombatState | null;
  rewardBoons: RewardBoon[];
  rewardRelicId: string | null;
  shopItems: ShopItem[];
  activeEventId: string | null;
  lastEventMessage: string | null;
  summary: RunSummary | null;
}

export type MaterialKind = 'boss' | 'enemy' | 'shop';

export interface MaterialDef {
  id: string;
  name: string;
  kind: MaterialKind;
  chapterId?: string;
  trait?: ChibiTrait;
  gemPrice?: number;
  icon: string;
  color: string;
  description: string;
}

export interface MaterialStack {
  materialId: string;
  count: number;
}

export interface SixStarRecipe {
  chibiId: string;
  ingredients: readonly MaterialStack[];
  goldCost: number;
}

export interface OwnedChibiState {
  chibiId: string;
  stars: number;
  shards: number;
  inheritedPassiveId: string | null;
  bestFloor?: number;
  claimedMilestones?: number[];
}

export type GachaCategory = 'equip' | 'skill' | 'unit';
export type GachaBannerKind = 'standard' | 'premium' | 'special';

export interface GachaPullResult {
  chibiId: string;
  rarity: RarityTier;
  isNew: boolean;
  shardsGained: number;
  essenceGained: number;
}

export interface EquipGachaPullResult {
  item: OwnedEquipmentItem;
  defId: string;
  rarity: RarityTier;
  slot: EquipmentSlot;
  isNew: boolean;
}

export interface SkillGachaPullResult {
  skillId: string;
  rarity: RarityTier;
  isNew: boolean;
  copiesGained: number;
  newLevel: number;
}

export interface LoginRewardDef {
  day: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  iconKey: 'loginRewardSupply' | 'loginRewardTicket' | 'loginRewardChest' | 'loginRewardDay7';
  titleId: string;
  titleEn: string;
  gold?: number;
  gems?: number;
  essence?: number;
  artifactShards?: number;
  guaranteedEquipRarity?: RarityTier;
  guaranteedSkillRarity?: RarityTier;
  guaranteedChibiRarity?: RarityTier;
}

export interface LoginClaimResult {
  day: number;
  reward: LoginRewardDef;
  goldGained: number;
  gemsGained: number;
  essenceGained: number;
  shardsGained: number;
  grantedEquipName?: string;
  grantedEquipDefId?: string;
  grantedEquipRarity?: RarityTier;
  grantedSkillName?: string;
  grantedSkillId?: string;
  grantedSkillRarity?: RarityTier;
  grantedChibiId?: string;
  grantedChibiName?: string;
  grantedChibiRarity?: RarityTier;
  grantedChibiIsNew?: boolean;
}

export type TutorialStage =
  | 'prologue_video'
  | 'prologue_story'
  | 'combat_skill'
  | 'combat_combo'
  | 'combat_switch'
  | 'combat_endturn'
  | 'picker_sector'
  | 'reward_popup'
  | 'lobby_gacha'
  | 'done';

export type DailyMissionId = 'clear_floors' | 'defeat_boss' | 'combat_actions' | 'upgrade_or_summon';

export interface DailyMissionState {
  dateKey: string;
  progress: Partial<Record<DailyMissionId, number>>;
  claimed: DailyMissionId[];
}

export interface MetaSaveState {
  version: number;
  gold: number;
  gems: number;
  essence: number;
  artifactShards: number;
  materials: Record<string, number>;
  unlockedArtifactIds: string[];
  equippedArtifactId: string | null;
  bestFloor: number;
  nightmareUnlocked?: boolean;
  nightmareBestFloor?: number;
  claimedFloorMilestones?: number[];
  claimedNightmareMilestones?: number[];
  claimedCodexMilestones?: string[];
  dailyMissions?: DailyMissionState;
  lastDailyDateKey?: string | null;
  dailyBestFloor?: number;
  loginDaysClaimed?: number;
  lastLoginClaimDateKey?: string | null;
  tutorialStage?: TutorialStage;
  tutorialRewardClaimed?: boolean;
  seenLobbyTips?: string[];
  totalRuns: number;
  premiumPity: number;
  equipPity: number;
  skillPity: number;
  owned: Record<string, OwnedChibiState>;
  teamIds: [string, string, string];
  equipmentInventory: OwnedEquipmentItem[];
  slotEnhances?: Partial<Record<EquipmentSlot, number>>;
  ownedSkills: Record<string, OwnedSkillState>;
  activePresetIndex: 0 | 1 | 2;
  presets: [LoadoutPreset, LoadoutPreset, LoadoutPreset];
  specialGachaPool: string[];
  specialGachaPullsLeft: number;
}
