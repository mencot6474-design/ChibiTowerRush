import {
  STARTER_SKILL_IDS,
  getPassiveById,
  getSkillById,
  getSkillPowerMultiplier,
  getSwitchAbilityById,
} from './AbilityCatalog';
import { computeChibiStats, computeSquadResonance, getChibiById } from './ChibiCatalog';
import { applyStatModifiers, buildAllEquipmentModifiers, computeGearSigilEffects } from './EquipmentCatalog';
import type {
  AbilityEffect,
  AscensionModifierId,
  CombatSkillSlot,
  CombatState,
  CombatVisualEvent,
  ComboState,
  CoreStats,
  EnemyCombatant,
  EnemyIntent,
  EquippedChibiSlot,
  GearSigilEffects,
  OwnedEquipmentItem,
  PassiveDef,
  RunBlessingId,
  RunCurseId,
  SigilMap,
  SkillSlotMod,
  StatArchetype,
  StatModifier,
  StatusKind,
  StatusMap,
  TowerAnomalyId,
  TowerDifficulty,
  TowerPactId,
  VfxSheetId,
} from './GameTypes';
import { getRelicById } from './RelicCatalog';
import { getAscensionModifierById, getChapterModifier } from './TowerRunEngine';
import {
  SINGULARITY_LAW_ROTATION,
  getBossPassiveForChibi,
  pickEliteTrait,
} from './TowerSystemsCatalog';

export interface CreateCombatParams {
  floor: number;
  chapterId?: string;
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot];
  equippedGear?: readonly OwnedEquipmentItem[];
  skills?: readonly CombatSkillSlot[];
  runStatBonusPct?: number;
  runBonusMaxHp?: number;
  runLevel: number;
  currentHp: number;
  relicIds: string[];
  difficulty?: TowerDifficulty;
  ascensionModifiers?: AscensionModifierId[];
  activePacts?: readonly TowerPactId[];
  activeAnomalies?: readonly TowerAnomalyId[];
  activeCurses?: readonly RunCurseId[];
  activeBlessings?: readonly RunBlessingId[];
  isMimic?: boolean;
  isAmbush?: boolean;
  enemyChibiId: string;
  isBoss: boolean;
  isElite: boolean;
  rng?: () => number;
}

export const MAX_COMBAT_AP = 8;
export const MAX_BONUS_AP_PER_TURN = 4;

/**
 * Centralized AP gain pipeline with tactical economy guardrails:
 * 1) Caps bonus AP gained per turn (MAX_BONUS_AP_PER_TURN = 4) to prevent Turn-1 infinite loops.
 * 2) Caps current AP pool at MAX_COMBAT_AP (8) so players spend AP tactically instead of hoarding.
 */
function grantBonusAp(state: CombatState, rawAmount: number): CombatState {
  if (rawAmount <= 0) return state;
  const gainedSoFar = state.bonusApGainedThisTurn ?? 0;
  const turnBudget = Math.max(0, MAX_BONUS_AP_PER_TURN - gainedSoFar);
  const allowedByTurn = Math.min(rawAmount, turnBudget);
  if (allowedByTurn <= 0) return state;
  const roomToCap = Math.max(0, MAX_COMBAT_AP - state.ap);
  const actual = Math.min(allowedByTurn, roomToCap);
  if (actual <= 0) return state;
  return {
    ...state,
    ap: state.ap + actual,
    bonusApGainedThisTurn: gainedSoFar + actual,
  };
}

function hasPact(state: Pick<CombatState, 'activePacts'>, id: TowerPactId): boolean {
  return Boolean(state.activePacts?.includes(id));
}

function hasAnomaly(state: Pick<CombatState, 'activeAnomalies'>, id: TowerAnomalyId): boolean {
  return Boolean(state.activeAnomalies?.includes(id));
}

function hasCurse(state: Pick<CombatState, 'activeCurses'>, id: RunCurseId): boolean {
  return Boolean(state.activeCurses?.includes(id));
}

function hasBlessing(state: Pick<CombatState, 'activeBlessings'>, id: RunBlessingId): boolean {
  return Boolean(state.activeBlessings?.includes(id));
}

export function getEffectiveSkillApCost(
  state: Pick<CombatState, 'activePacts' | 'activeAnomalies' | 'playerActionsThisTurn'> & {
    enemy?: Pick<EnemyCombatant, 'eliteTraitId'>;
  },
  baseApCost: number,
  slot?: Pick<CombatSkillSlot, 'mod'>,
): number {
  const modCost = slot?.mod === 'broken' ? Math.max(0, baseApCost - 1) : baseApCost;
  const costlyActive = hasPact(state, 'costly-tempo') || hasAnomaly(state, 'costly-law');
  const tax = costlyActive && (state.playerActionsThisTurn ?? 0) >= 4 ? 1 : 0;
  const manaTax = state.enemy?.eliteTraitId === 'mana-tax' && (state.playerActionsThisTurn ?? 0) >= 2 ? 1 : 0;
  return modCost + tax + manaTax;
}

function tickSkillLocks(skills: readonly CombatSkillSlot[]): CombatSkillSlot[] {
  return skills.map((sk) =>
    (sk.lockedTurns ?? 0) > 1
      ? { ...sk, lockedTurns: (sk.lockedTurns ?? 0) - 1 }
      : { ...sk, lockedTurns: 0 },
  );
}

function applySlotJamToSkills(skills: readonly CombatSkillSlot[], slotIndex: number): CombatSkillSlot[] {
  if (skills.length <= 1) return [...skills];
  const safeIdx = ((slotIndex % skills.length) + skills.length) % skills.length;
  return skills.map((sk, idx) => (idx === safeIdx ? { ...sk, lockedTurns: 1 } : sk));
}

export function getEffectiveSkillCooldown(baseCooldown: number, slot?: Pick<CombatSkillSlot, 'cooldownReduction'>): number {
  if (baseCooldown <= 0) return 0;
  return Math.max(1, baseCooldown - (slot?.cooldownReduction ?? 0));
}

export function getActiveSingularityLaw(enemy: Pick<EnemyCombatant, 'bossPassiveId' | 'bossLawIndex'>) {
  if (enemy.bossPassiveId !== 'event-horizon') return null;
  return SINGULARITY_LAW_ROTATION[(enemy.bossLawIndex ?? 0) % SINGULARITY_LAW_ROTATION.length];
}

function scalePlayerGuardGain(state: Pick<CombatState, 'activeCurses'>, rawGuard: number): number {
  if (rawGuard <= 0) return 0;
  return hasCurse(state, 'cracked-aegis') ? Math.max(1, Math.round(rawGuard * 0.8)) : rawGuard;
}

function applyGlobalDirectHitModifiers(
  state: Pick<CombatState, 'activeAnomalies' | 'activePacts'>,
  rawDmg: number,
  enemyHasGuard: boolean,
): number {
  let dmg = Math.max(1, rawDmg);
  // Anomaly: Crimson Overdrive (+25% player dmg) & Pact: Glass Protocol (+30% both sides)
  if (hasAnomaly(state, 'crimson-overdrive')) {
    dmg = Math.round(dmg * 1.25);
  }
  if (hasPact(state, 'glass-protocol')) {
    dmg = Math.round(dmg * 1.3);
  }
  // Anomaly: Shield Fracture or Blood Seal Law (+20% bonus vs Enemy Guard)
  if (enemyHasGuard && (hasAnomaly(state, 'shield-fracture') || hasAnomaly(state, 'blood-seal-law'))) {
    dmg = Math.round(dmg * 1.2);
  }
  return dmg;
}

function applyTargetDirectHitModifiers(
  state: Pick<CombatState, 'enemy' | 'playerGuard'>,
  dmgAfterGlobal: number,
  stat: StatArchetype,
  hitNumber: number,
  enemyHasGuard: boolean,
): number {
  let dmg = dmgAfterGlobal;
  const enemy = state.enemy;
  // Boss Stagger Vulnerability (+25% DMG taken while Poise-Broken Stunned)
  if (enemy.isBoss && (enemy.bossStunnedTurns ?? 0) > 0) {
    dmg = Math.round(dmg * 1.25);
  }
  // Boss Passive: Cinder Shell (first 2 hits each turn -35%)
  if (enemy.bossPassiveId === 'cinder-shell' && hitNumber <= 2) {
    dmg = Math.max(1, Math.round(dmg * 0.65));
  }
  // Boss Passive: Blood Seal (+25% bonus from MHP hits or while player holds Guard)
  if (enemy.bossPassiveId === 'hemorrhage-aura' && (stat === 'MHP' || state.playerGuard > 0)) {
    dmg = Math.round(dmg * 1.25);
  }
  // Boss Passive: Solar Phase Gate (-75% DMG while Solar Barrier is active)
  if (enemy.bossPassiveId === 'radiant-aegis' && (enemy.bossInvincibleTurns ?? 0) > 0) {
    dmg = Math.max(1, Math.round(dmg * 0.25));
  }
  // Boss Passive: Prismatic Adaptation (-45% DMG from adapted stat)
  if (enemy.bossPassiveId === 'prismatic-adaptation' && enemy.bossAdaptedStat === stat) {
    dmg = Math.max(1, Math.round(dmg * 0.55));
  }
  // Elite Trait: Phase Barrier (-25% DMG while Guard holds)
  if (enemy.eliteTraitId === 'phase-barrier' && enemyHasGuard) {
    dmg = Math.max(1, Math.round(dmg * 0.75));
  }
  return dmg;
}

function computeEffectiveHealAmount(
  state: Pick<CombatState, 'playerStatuses' | 'enemy' | 'activeCurses' | 'activePacts' | 'activeAnomalies'>,
  baseHealBeforeBoost: number,
  healBoostPct: number,
): number {
  const injuryMult = (state.playerStatuses.injury ?? 0) > 0 ? 0.65 : 1;
  const bloodSealMult = state.enemy.bossPassiveId === 'hemorrhage-aura' ? 0.5 : 1;
  const curseHealMult = hasCurse(state, 'dampened-mend') ? 0.75 : 1;
  const pactHealMult = hasPact(state, 'blood-tax') ? 0.65 : 1;
  const ruleHealMult = hasAnomaly(state, 'blood-seal-law') ? 0.6 : 1;
  return Math.max(
    1,
    Math.round(
      baseHealBeforeBoost *
        (1 + healBoostPct / 100) *
        injuryMult *
        bloodSealMult *
        curseHealMult *
        pactHealMult *
        ruleHealMult,
    ),
  );
}

function resolveRelicGuardValue(maxHp: number, minFlat: number, guardPct?: number): number {
  if (guardPct && guardPct > 0) {
    return Math.max(minFlat, Math.round((maxHp * guardPct) / 100));
  }
  return minFlat;
}

function stripEnemyDebuffs(statuses: StatusMap): StatusMap {
  const next = { ...statuses };
  for (const key of DEBUFF_STATUSES) {
    delete next[key];
  }
  return next;
}

export function getBossMaxPoise(floor: number): number {
  const safeFloor = Math.max(1, Math.floor(floor));
  return Math.min(160, 100 + Math.floor(Math.max(0, safeFloor - 10) / 30) * 20);
}

const BOSS_PHASE_THRESHOLDS = [75, 50, 25] as const;

function applyStatusToEnemyWithPoise(
  enemy: EnemyCombatant,
  status: StatusKind,
  stacks: number,
  poiseReduction: number,
  events: CombatVisualEvent[],
): EnemyCombatant {
  const isCc = status === 'dizzy' || status === 'blind';
  if (!enemy.isBoss || !isCc || (enemy.bossMaxPoise ?? 0) <= 0) {
    return { ...enemy, statuses: addStatus(enemy.statuses, status, stacks) };
  }

  if ((enemy.bossCcImmuneTurns ?? 0) > 0) {
    events.push({
      type: 'bossPassive',
      name: 'CC IMMUNE',
      detail: `${status.toUpperCase()} resisted (${enemy.bossCcImmuneTurns}T left)`,
    });
    return enemy;
  }

  let nextStatuses = addStatus(enemy.statuses, status, stacks);
  let nextPoise = enemy.bossPoise ?? enemy.bossMaxPoise ?? 100;
  let nextStunned = enemy.bossStunnedTurns ?? 0;

  if (poiseReduction > 0 && nextStunned === 0) {
    nextPoise -= poiseReduction;
    if (nextPoise <= 0) {
      nextPoise = enemy.bossMaxPoise ?? 100;
      nextStunned = 1;
      events.push({
        type: 'bossPassive',
        name: 'POISE BROKEN!',
        detail: 'Boss STUNNED 1T (+25% DMG) — Poise reset!',
      });
    }
  }

  return {
    ...enemy,
    statuses: nextStatuses,
    bossPoise: nextPoise,
    bossStunnedTurns: nextStunned,
  };
}

/**
 * Enforces Boss survival/phase gates (75%/50%/25% Phase Breaks, Solaris Queen 50% Solar Barrier,
 * Singularity 40%/turn Cap, & Elysian Seraph 1x Divine Revive) across direct hits, Cross-Combo,
 * Sigil Shatter, Offensive Heal, & DoTs.
 */
function applyBossHpProtection(
  enemy: EnemyCombatant,
  intendedDamage: number,
  events: CombatVisualEvent[],
): { enemy: EnemyCombatant; actualHpLoss: number; triggeredPhasePct?: number } {
  if (intendedDamage <= 0 || enemy.hp <= 0) return { enemy, actualHpLoss: 0 };
  let dmg = intendedDamage;
  let nextEnemy = enemy;

  // Event Horizon (Singularity): cap total HP damage taken per turn to 40% Max HP
  if (nextEnemy.bossPassiveId === 'event-horizon') {
    const cap = Math.max(1, Math.ceil(nextEnemy.maxHp * 0.4));
    const alreadyTaken = nextEnemy.bossTurnDamageTaken ?? 0;
    const room = Math.max(0, cap - alreadyTaken);
    if (dmg > room) {
      dmg = room;
      if (room === 0) {
        events.push({ type: 'bossPassive', name: 'Event Horizon', detail: '40% Turn DMG Cap reached!' });
      }
    }
  }

  let nextHp = Math.max(0, nextEnemy.hp - dmg);
  const actualHpLoss = nextEnemy.hp - nextHp;

  // Universal Boss Resilience Rule #2: Phase Breaks at 75% / 50% / 25% Max HP
  // Clamps 1 threshold at a time so Turn-1 bursts cannot skip all boss phases cleanly.
  if (nextEnemy.isBoss && nextEnemy.maxHp >= 20) {
    const triggered = nextEnemy.bossThresholdsTriggered ?? [];
    for (const pct of BOSS_PHASE_THRESHOLDS) {
      if (triggered.includes(pct)) continue;
      const thresholdHp = Math.max(1, Math.floor((nextEnemy.maxHp * pct) / 100));
      if (nextEnemy.hp > thresholdHp && nextHp <= thresholdHp) {
        const shieldGain = Math.max(1, Math.round(nextEnemy.maxHp * 0.1));
        const solarGateTriggered =
          nextEnemy.bossPassiveId === 'radiant-aegis' && pct === 50 && !nextEnemy.bossPhaseTriggered;
        nextHp = thresholdHp;
        nextEnemy = {
          ...nextEnemy,
          hp: nextHp,
          guard: nextEnemy.guard + shieldGain,
          statuses: stripEnemyDebuffs(nextEnemy.statuses),
          bossStunnedTurns: 0,
          bossThresholdsTriggered: [...triggered, pct],
          ...(solarGateTriggered ? { bossPhaseTriggered: true, bossInvincibleTurns: 1 } : {}),
          bossTurnDamageTaken: (nextEnemy.bossTurnDamageTaken ?? 0) + (enemy.hp - nextHp),
        };
        events.push({
          type: 'bossPassive',
          name: solarGateTriggered ? `SOLAR PHASE ${pct}%!` : `PHASE BREAK ${pct}%!`,
          detail: solarGateTriggered
            ? `Cleansed, +${shieldGain.toLocaleString('en-US')} Shield, -75% DMG (1T) & Counter!`
            : `Cleansed, +${shieldGain.toLocaleString('en-US')} Shield & Counter Attack!`,
        });
        return {
          enemy: nextEnemy,
          actualHpLoss: enemy.hp - nextHp,
          triggeredPhasePct: pct,
        };
      }
    }
  }

  // Fallback Radiant Aegis (Solaris Queen) 50% gate if non-standard test/legacy enemy skipped threshold array
  if (
    nextEnemy.bossPassiveId === 'radiant-aegis' &&
    !nextEnemy.bossPhaseTriggered &&
    nextEnemy.hp > Math.ceil(nextEnemy.maxHp * 0.5) &&
    nextHp <= Math.ceil(nextEnemy.maxHp * 0.5)
  ) {
    nextHp = Math.ceil(nextEnemy.maxHp * 0.5);
    nextEnemy = {
      ...nextEnemy,
      hp: nextHp,
      bossPhaseTriggered: true,
      bossInvincibleTurns: 1,
      statuses: stripEnemyDebuffs(nextEnemy.statuses),
      bossTurnDamageTaken: (nextEnemy.bossTurnDamageTaken ?? 0) + (nextEnemy.hp - nextHp),
    };
    events.push({ type: 'bossPassive', name: 'Solar Phase Gate', detail: '50% Phase! Cleanse & -75% DMG (1T)' });
    return { enemy: nextEnemy, actualHpLoss: enemy.hp - nextHp };
  }

  // Sanctified Purity (Elysian Seraph): revives once upon lethal hit
  if (nextEnemy.bossPassiveId === 'sanctified-purity' && !nextEnemy.bossReviveUsed && nextHp <= 0) {
    const weakened = (nextEnemy.statuses.injury ?? 0) > 0 || (nextEnemy.statuses.curse ?? 0) > 0;
    const reviveHp = Math.max(1, Math.round(nextEnemy.maxHp * (weakened ? 0.1 : 0.18)));
    nextEnemy = {
      ...nextEnemy,
      hp: reviveHp,
      bossReviveUsed: true,
      statuses: stripEnemyDebuffs(nextEnemy.statuses),
      bossTurnDamageTaken: (nextEnemy.bossTurnDamageTaken ?? 0) + actualHpLoss,
    };
    events.push({
      type: 'bossPassive',
      name: 'Sanctified Purity',
      detail: `Divine Revive! +${reviveHp.toLocaleString('en-US')} HP`,
    });
    return { enemy: nextEnemy, actualHpLoss };
  }

  return {
    enemy: {
      ...nextEnemy,
      hp: nextHp,
      bossTurnDamageTaken: (nextEnemy.bossTurnDamageTaken ?? 0) + actualHpLoss,
    },
    actualHpLoss,
  };
}

/** Executes Boss out-of-turn Phase Break signature attack when crossing 75%/50%/25% HP. */
function executeBossPhaseBreakAttack(
  state: CombatState,
  phasePct: number | undefined,
  events: CombatVisualEvent[],
): CombatState {
  if (!phasePct || state.outcome !== 'ongoing' || state.enemy.hp <= 0) return state;
  const enemy = state.enemy;
  const enrageMult = 1 + (enemy.bossEnrageStacks ?? 0) * 0.15;
  const frenzyMult =
    (hasAnomaly(state, 'crimson-overdrive') ? 1.25 : 1) *
    (hasPact(state, 'glass-protocol') ? 1.3 : 1);
  const singLaw = getActiveSingularityLaw(enemy);
  const guardPierceFrac = Math.max(
    enemy.bossPassiveId === 'shatter-gaze' ? 0.5 : 0,
    singLaw?.id === 'pierce' ? 0.45 : 0,
    hasAnomaly(state, 'shield-fracture') ? 0.25 : 0,
  );
  const rawDmg = Math.max(1, Math.round(enemy.atk * 0.55 * enrageMult * frenzyMult));
  const pierceDmg = guardPierceFrac > 0 ? Math.floor(rawDmg * guardPierceFrac) : 0;
  const blockableDmg = rawDmg - pierceDmg;

  let playerGuard = state.playerGuard;
  const blocked = Math.min(playerGuard, blockableDmg);
  playerGuard -= blocked;
  const hpDmg = (blockableDmg - blocked) + pierceDmg;
  let playerHp = Math.max(0, state.playerHp - hpDmg);
  let lastDamageSource = hpDmg > 0 ? `${enemy.name} Phase ${phasePct}%` : state.lastDamageSource;
  let secondChanceCharges = state.secondChanceCharges ?? 0;
  let secondChanceUsed = state.secondChanceUsed ? { ...state.secondChanceUsed } : {};
  let outcome: CombatState['outcome'] = state.outcome;

  events.push({
    type: 'enemyAttack',
    damage: hpDmg,
    blocked,
    playerHpAfter: playerHp,
    playerGuardAfter: playerGuard,
  });

  const sc = tryTriggerSecondChance(
    playerHp,
    playerGuard,
    state.playerMaxHp,
    secondChanceCharges,
    state.activeSlotIndex,
    secondChanceUsed,
    events,
  );
  playerHp = sc.playerHp;
  playerGuard = sc.playerGuard;
  secondChanceCharges = sc.secondChanceCharges;
  secondChanceUsed = sc.secondChanceUsed;

  if (playerHp <= 0) {
    outcome = 'defeat';
    events.push({ type: 'defeat' });
  }

  return {
    ...state,
    playerHp,
    playerGuard,
    lastDamageSource,
    secondChanceCharges,
    secondChanceUsed,
    outcome,
  };
}

const DEBUFF_STATUSES: StatusKind[] = [
  'chill',
  'blind',
  'injury',
  'dizzy',
  'protectPierced',
  'bleed',
  'curse',
  'strVuln',
  'agiVuln',
  'intVuln',
  'mhpVuln',
];

function getStatVulnKey(stat: StatArchetype): StatusKind {
  if (stat === 'STR') return 'strVuln';
  if (stat === 'AGI') return 'agiVuln';
  if (stat === 'INT') return 'intVuln';
  return 'mhpVuln';
}

function hasRelicAllStatMaster(relicIds?: readonly string[]): boolean {
  if (!relicIds || relicIds.length === 0) return false;
  return relicIds.some((rid) => {
    const eff = getRelicById(rid).effect;
    return eff.kind === 'bonusStartAp' && Boolean(eff.allStatMaster);
  });
}

function hasRelicComboBlend(relicIds?: readonly string[]): boolean {
  if (!relicIds || relicIds.length === 0) return false;
  return relicIds.some((rid) => {
    const eff = getRelicById(rid).effect;
    return eff.kind === 'bonusAllStatsPct' && Boolean(eff.comboBlend);
  });
}

function getRelicComboPowerAmpPct(relicIds?: readonly string[]): number {
  if (!relicIds || relicIds.length === 0) return 0;
  let total = 0;
  for (const rid of relicIds) {
    const eff = getRelicById(rid).effect;
    if (eff.kind === 'bonusAllStatsPct' && eff.comboPowerAmpPct) {
      total += eff.comboPowerAmpPct;
    }
  }
  return total;
}

function getRelicExtraComboForStat(relicIds: readonly string[] | undefined, stat: StatArchetype): number {
  if (!relicIds || relicIds.length === 0) return 0;
  let extra = 0;
  for (const rid of relicIds) {
    const eff = getRelicById(rid).effect;
    if (stat === 'STR' && eff.kind === 'bonusStrPct' && eff.extraCombo) extra += eff.extraCombo;
    if (stat === 'AGI' && eff.kind === 'bonusAgiPct' && eff.extraCombo) extra += eff.extraCombo;
    if (stat === 'INT' && eff.kind === 'bonusIntPct' && eff.extraCombo) extra += eff.extraCombo;
    if (stat === 'MHP' && eff.kind === 'bonusMhpPct' && eff.extraCombo) extra += eff.extraCombo;
  }
  return extra;
}

function getPassiveExtraComboForStat(
  passives: readonly PassiveDef[] | undefined,
  stat: StatArchetype,
): number {
  if (!passives || passives.length === 0) return 0;
  const expanded = expandPassiveEffects(passives);
  let extra = 0;
  for (const p of expanded) {
    if (p.trigger !== 'statExtraCombo') continue;
    if (!p.archetype || p.archetype === stat) {
      extra += p.value;
    }
  }
  return extra;
}

export function hasStatMastery(
  state: Pick<CombatState, 'slots' | 'activeSlotIndex'> & { relicIds?: readonly string[] },
  stat: StatArchetype,
): boolean {
  if (hasRelicAllStatMaster(state.relicIds)) return true;
  const passives = getEffectivePassives(state);
  if (stat === 'STR') return passives.some((p) => p.trigger === 'strMaster');
  if (stat === 'AGI') return passives.some((p) => p.trigger === 'agiMaster');
  if (stat === 'INT') return passives.some((p) => p.trigger === 'intMaster');
  return passives.some((p) => p.trigger === 'mhpMaster');
}

export function getComboMilestoneThresholds(
  state: Pick<CombatState, 'slots' | 'activeSlotIndex'> & { relicIds?: readonly string[] },
  stat: StatArchetype,
): { minor: number; major: number } {
  const mastered = hasStatMastery(state, stat);
  if (stat === 'INT') return mastered ? { minor: 2, major: 5 } : { minor: 3, major: 6 };
  if (stat === 'AGI') return mastered ? { minor: 2, major: 5 } : { minor: 3, major: 6 };
  if (stat === 'STR') return mastered ? { minor: 3, major: 7 } : { minor: 4, major: 8 };
  return mastered ? { minor: 3, major: 7 } : { minor: 4, major: 8 };
}

export function getComboPowerMultiplier(
  combo: ComboState,
  passives?: readonly PassiveDef[],
  relicIds?: readonly string[],
): number {
  if (combo.count <= 1) return 1;
  const expanded = passives ? expandPassiveEffects(passives) : [];
  const extraPct =
    expanded.filter((p) => p.trigger === 'comboPowerAmp').reduce((acc, p) => acc + p.value, 0) +
    getRelicComboPowerAmpPct(relicIds);
  const perStack = 0.08 + extraPct / 100;
  return 1 + Math.min(20, combo.count - 1) * perStack;
}

export function countSkillComboSteps(
  skillId: string,
  relicIds?: readonly string[],
  passives?: readonly PassiveDef[],
  slotMod?: SkillSlotMod,
): number {
  const def = getSkillById(skillId);
  const relicBonus = def.archetype === 'SKILL' ? 0 : getRelicExtraComboForStat(relicIds, def.archetype);
  const passiveBonus = def.archetype === 'SKILL' ? 0 : getPassiveExtraComboForStat(passives, def.archetype);
  const modBonus = slotMod === 'echo' ? 1 : 0;
  if (typeof def.comboGain === 'number') {
    return Math.max(0, Math.min(6, def.comboGain + relicBonus + passiveBonus + modBonus));
  }
  if (def.archetype === 'SKILL') return def.comboBlend ? 1 + modBonus : modBonus;
  let matchingSteps = 0;
  for (const eff of def.effects) {
    if ((eff.kind === 'damage' || eff.kind === 'buffScaleDamage') && eff.stat === def.archetype) {
      matchingSteps += Math.max(1, eff.kind === 'damage' ? eff.hits ?? 1 : 2);
    } else if ((eff.kind === 'guard' || eff.kind === 'heal') && eff.stat === def.archetype) {
      matchingSteps += 1;
    }
  }
  return Math.max(1, Math.min(6, Math.min(3, matchingSteps) + relicBonus + passiveBonus + modBonus));
}

function computeDamageTraitMultiplier(
  eff: Extract<AbilityEffect, { kind: 'damage' | 'buffScaleDamage' }>,
  state: Pick<CombatState, 'playerHp' | 'playerMaxHp'>,
  combo: ComboState,
): number {
  if (eff.kind !== 'damage') return 1;
  let bonusPct = 0;
  if (eff.comboScalePct && eff.comboScalePct > 0) {
    bonusPct += Math.min(30, combo.count) * eff.comboScalePct;
  }
  if (eff.grudgeMaxPct && eff.grudgeMaxPct > 0 && state.playerMaxHp > 0) {
    const missingRatio = Math.max(0, Math.min(1, (state.playerMaxHp - state.playerHp) / state.playerMaxHp));
    bonusPct += eff.grudgeMaxPct * missingRatio;
  }
  return 1 + bonusPct / 100;
}

function getVulnMultiplier(passives: readonly PassiveDef[], hasVuln: boolean): number {
  if (!hasVuln) return 1;
  const extraPct = passives
    .filter((p) => p.trigger === 'vulnMastery')
    .reduce((acc, p) => acc + p.value, 0);
  return 1.35 + extraPct / 100;
}

export function getEffectiveStat(state: CombatState, stat: StatArchetype): number {
  if (stat === 'MHP') return state.playerMaxHp;
  if (stat === 'STR') return Math.round(state.stats.str * (1 + (state.playerStatuses.strUp ?? 0) * 0.1));
  if (stat === 'AGI') return Math.round(state.stats.agi * (1 + (state.playerStatuses.agiUp ?? 0) * 0.1));
  return Math.round(state.stats.int * (1 + (state.playerStatuses.intUp ?? 0) * 0.1));
}

export interface SkillCombatPreview {
  comboRelation: 'continue' | 'cross' | 'start' | 'neutral';
  comboSteps: number;
  willGuardBreak: boolean;
  liveSummary: string;
}

function getAscensionPierceBonusPct(state: Pick<CombatState, 'ascensionModifiers'>): number {
  return (state.ascensionModifiers ?? [])
    .map((id) => getAscensionModifierById(id))
    .reduce((acc, m) => acc + (m.playerPiercePct ?? 0), 0);
}

export function getSkillCombatPreview(state: CombatState, slot: CombatSkillSlot): SkillCombatPreview {
  const def = getSkillById(slot.skillId);
  const passives = getEffectivePassives(state);
  let comboRelation: SkillCombatPreview['comboRelation'] = 'neutral';
  let previewCombo = state.combo;
  let crossVulnStat: StatArchetype | null = null;
  let willGuardBreak = false;

  const hasBlend =
    Boolean(def.comboBlend) ||
    passives.some((p) => p.trigger === 'comboBlend') ||
    hasRelicComboBlend(state.relicIds);
  const steps = countSkillComboSteps(slot.skillId, state.relicIds, passives, slot.mod);
  if (def.archetype === 'SKILL' && def.comboBlend && state.combo.activeStat) {
    comboRelation = 'continue';
    previewCombo = { ...state.combo, count: state.combo.count + steps };
  } else if (def.archetype !== 'SKILL') {
    if (state.combo.activeStat === null) {
      comboRelation = 'start';
      previewCombo = { ...state.combo, activeStat: def.archetype, count: steps };
    } else if (state.combo.activeStat === def.archetype || hasBlend) {
      comboRelation = 'continue';
      previewCombo = { ...state.combo, count: state.combo.count + steps };
    } else if (state.combo.count >= 2) {
      comboRelation = 'cross';
      crossVulnStat = def.archetype;
      const gbThreshold = getComboMilestoneThresholds(state, state.combo.activeStat).major;
      willGuardBreak = state.combo.count >= gbThreshold;
      previewCombo = { ...state.combo, activeStat: def.archetype, count: 1 };
    } else {
      comboRelation = 'start';
      previewCombo = { ...state.combo, activeStat: def.archetype, count: steps };
    }
  }

  const slotIndex = state.skills.indexOf(slot);
  const castCount = slotIndex >= 0 ? (state.skillCastsThisBattle?.[slotIndex] ?? 0) : 0;
  const powerMult =
    getSkillPowerMultiplier(slot.level, slot.runBonusPct, slot.mod, castCount) *
    getComboPowerMultiplier(previewCombo, passives, state.relicIds);
  const pierceBonusPct =
    passives
      .filter((p) => p.trigger === 'pierceBonus')
      .reduce((acc, p) => acc + p.value, 0) + getAscensionPierceBonusPct(state);
  const healBoost = getHealBoostPct(passives, state);
  let previewPlayerHp = state.playerHp;
  const parts: string[] = [];

  for (const eff of def.effects) {
    if (eff.kind === 'selfHpCost') {
      const hpLoss = Math.max(1, Math.round((state.playerMaxHp * eff.pct) / 100));
      previewPlayerHp = Math.max(1, previewPlayerHp - hpLoss);
      parts.push(`-${eff.pct}% HP`);
      continue;
    }
    if (eff.kind === 'damage' || eff.kind === 'buffScaleDamage') {
      const baseStat = getEffectiveStat(state, eff.stat);
      const hasVuln =
        (state.enemy.statuses[getStatVulnKey(eff.stat)] ?? 0) > 0 || crossVulnStat === eff.stat;
      const vulnMult = getVulnMultiplier(passives, hasVuln);
      const isOmni = passives.some((p) => p.trigger === 'omniShatter');
      const sigilStacks = getEnemySigilStacksForStat(state.enemy.statuses, eff.stat, isOmni);
      const sigilHitBoost = 1 + (sigilStacks * SIGIL_BOOST_PER_STACK_PCT) / 100;
      const crossActBonus =
        comboRelation === 'cross' && crossVulnStat === eff.stat
          ? (state.squadResonance?.crossComboActionBuff ?? 0)
          : 0;
      const activeBuffs = getActiveBuffStacks(state.playerStatuses) + crossActBonus;
      const actStacks = (state.playerStatuses[getStatActionBuffKey(eff.stat)] ?? 0) + crossActBonus;
      const effPowerMult = actStacks > 0 ? powerMult * (1 + actStacks * 0.15) : powerMult;
      const ratio =
        eff.kind === 'damage' ? eff.ratio : eff.baseRatio + activeBuffs * eff.perBuffRatio;
      const rawHits =
        eff.kind === 'damage'
          ? eff.hits ?? 1
          : Math.min(10, 2 + Math.floor(activeBuffs / (eff.hitsPerBuffs ?? 2)));
      const synergyDmgPct =
        (eff.stat === 'STR' && previewCombo.activeStat === 'STR' && previewCombo.count >= 2
          ? (state.sigilSynergy?.strComboDmgPct ?? 0)
          : 0) +
        (state.squadResonance?.dominantArchetype === eff.stat ? (state.squadResonance.archetypeDmgPct ?? 0) : 0);
      const synergyDmgMult =
        (1 + synergyDmgPct / 100) *
        computeDamageTraitMultiplier(eff, { playerHp: previewPlayerHp, playerMaxHp: state.playerMaxHp }, previewCombo);
      let dmg = Math.max(1, Math.round(baseStat * ratio * effPowerMult * vulnMult * sigilHitBoost * synergyDmgMult));
      const enemyHasGuard = willGuardBreak ? false : state.enemy.guard > 0;
      if (enemyHasGuard && pierceBonusPct > 0) {
        dmg = Math.round(dmg * (1 + pierceBonusPct / 100));
      }
      const nextHitNumber = (state.enemy.bossHitsTakenThisTurn ?? 0) + 1;
      dmg = applyTargetDirectHitModifiers(
        state,
        applyGlobalDirectHitModifiers(state, dmg, enemyHasGuard),
        eff.stat,
        nextHitNumber,
        enemyHasGuard,
      );
      const hits = rawHits > 1 ? `×${rawHits}` : '';
      const pierce =
        (eff.kind === 'damage' && Boolean(eff.pierceGuard)) ||
        (state.enemy.statuses.protectPierced ?? 0) > 0 ||
        willGuardBreak;
      parts.push(`${dmg}${hits} ${pierce ? 'PIERCE ' : ''}DMG`);
      if (eff.kind === 'damage' && eff.consumeStatus) {
        const stacks = state.enemy.statuses[eff.consumeStatus.status] ?? 0;
        if (stacks > 0) {
          const burst = Math.max(1, Math.round(baseStat * eff.consumeStatus.ratioPerStack * stacks * vulnMult));
          parts.push(`BURST ×${stacks} ${eff.consumeStatus.status.toUpperCase()} (+${burst} PIERCE)`);
        }
      }
      if (actStacks > 0) {
        parts.push(`BARRAGE ×${Math.min(10, actStacks)}`);
      }
      if (sigilStacks > 0) {
        const ampMult = getSigilBurstAmpMult(state, passives);
        const burstRatio = eff.stat === 'MHP' ? 0.04 : 0.2;
        const burstDmg = Math.max(1, Math.round(baseStat * burstRatio * sigilStacks * ampMult));
        parts.push(`DETONATE ×${sigilStacks} (+${burstDmg} PIERCE)`);
      }
    } else if (eff.kind === 'guard') {
      const actStacks = state.playerStatuses[getStatActionBuffKey(eff.stat)] ?? 0;
      const effPowerMult = actStacks > 0 ? powerMult * (1 + actStacks * 0.15) : powerMult;
      const val = scalePlayerGuardGain(
        state,
        Math.max(1, Math.round((getEffectiveStat(state, eff.stat) * eff.ratio + (eff.flat ?? 0)) * effPowerMult)),
      );
      parts.push(`+${val} Guard`);
      if (actStacks > 0) parts.push(`BARRAGE ×${Math.min(10, actStacks)}`);
    } else if (eff.kind === 'heal') {
      const actStacks = state.playerStatuses[getStatActionBuffKey(eff.stat)] ?? 0;
      const effPowerMult = actStacks > 0 ? powerMult * (1 + actStacks * 0.15) : powerMult;
      const baseRaw = (getEffectiveStat(state, eff.stat) * eff.ratio + (eff.flat ?? 0)) * effPowerMult;
      const val = computeEffectiveHealAmount(state, baseRaw, healBoost);
      const actualHeal = Math.min(state.playerMaxHp - previewPlayerHp, val);
      const overheal = Math.max(0, val - actualHeal);
      const { offensivePct: rawOffensivePct, protectivePct } = getHealConversionPcts(
        state,
        passives,
        eff.offensiveOverhealPct ?? 0,
        eff.protectivePct ?? 0,
      );
      const offensivePct = state.enemy.bossPassiveId === 'hemorrhage-aura' ? 0 : rawOffensivePct;
      parts.push(`+${val} HP`);
      if (protectivePct > 0) {
        parts.push(`+${scalePlayerGuardGain(state, Math.max(1, Math.round((val * protectivePct) / 100)))} Guard`);
      }
      if (offensivePct > 0) {
        if (overheal > 0) {
          parts.push(`OVERHEAL ${Math.max(1, Math.round((overheal * offensivePct) / 100))} PIERCE`);
        } else {
          parts.push(`${offensivePct}% Overheal→DMG`);
        }
      }
      if (actStacks > 0) parts.push(`BARRAGE ×${Math.min(10, actStacks)}`);
    } else if (eff.kind === 'applyStatus') {
      parts.push(`+${eff.stacks} ${eff.status}`);
    } else if (eff.kind === 'gainActionBuff') {
      const resolvedStat =
        eff.stat === 'ACTIVE' ? getChibiById(state.slots[state.activeSlotIndex].chibiId).archetype : eff.stat;
      parts.push(`+${eff.amount} ${resolvedStat} ACT`);
    } else if (eff.kind === 'doubleActionBuff') {
      parts.push(`2× ${eff.stat === 'ALL' ? 'ACT BUFFS' : `${eff.stat} ACT`}`);
    } else if (eff.kind === 'reduceCooldown') {
      parts.push(`-${eff.amount} CD`);
    } else if (eff.kind === 'gainAp') {
      parts.push(`+${eff.amount} AP`);
    } else if (eff.kind === 'cleanse') {
      parts.push(`Cleanse ${eff.count}`);
    } else if (eff.kind === 'gainSigil') {
      parts.push(`+${eff.amount} ${eff.stat} Sigil`);
    } else if (eff.kind === 'timeTravel') {
      const cycles = Math.max(1, Math.min(eff.maxCycles ?? 8, Math.max(1, state.ap) + (eff.bonusCycles ?? 0)));
      parts.push(`TIME SKIP ×${cycles} (EoT + DoT)`);
    }
  }

  return {
    comboRelation,
    comboSteps: steps,
    willGuardBreak,
    liveSummary: parts.join(' · ') || def.description,
  };
}

export interface BasicAttackPreview {
  damage: number;
  stat: StatArchetype;
  comboRelation: 'start' | 'continue' | 'cross';
  willGuardBreak: boolean;
}

export function getBasicAttackPreview(state: CombatState): BasicAttackPreview {
  const activeDef = getChibiById(state.slots[state.activeSlotIndex].chibiId);
  const stat = activeDef.archetype;
  const ratio = stat === 'MHP' ? 0.16 : 0.95;
  const passives = getEffectivePassives(state);
  const hasBlend =
    passives.some((p) => p.trigger === 'comboBlend') || hasRelicComboBlend(state.relicIds);
  const stepGain =
    1 +
    (hasBlessing(state, 'combo-catalyst') ? 1 : 0) +
    (hasAnomaly(state, 'resonance-surge') ? 1 : 0);

  let comboRelation: BasicAttackPreview['comboRelation'] = 'start';
  let previewCombo = state.combo;
  let crossVulnStat: StatArchetype | null = null;
  let willGuardBreak = false;

  if (state.combo.activeStat === null) {
    comboRelation = 'start';
    previewCombo = { ...state.combo, activeStat: stat, count: stepGain };
  } else if (state.combo.activeStat === stat || hasBlend) {
    comboRelation = 'continue';
    previewCombo = { ...state.combo, count: state.combo.count + stepGain };
  } else if (state.combo.count >= 2) {
    comboRelation = 'cross';
    crossVulnStat = stat;
    const gbThreshold = getComboMilestoneThresholds(state, state.combo.activeStat).major;
    willGuardBreak = state.combo.count >= gbThreshold;
    previewCombo = { ...state.combo, activeStat: stat, count: 1 };
  } else {
    comboRelation = 'start';
    previewCombo = { ...state.combo, activeStat: stat, count: stepGain };
  }

  const powerMult = getComboPowerMultiplier(previewCombo, passives, state.relicIds);
  const baseStat = getEffectiveStat(state, stat);
  const hasVuln = (state.enemy.statuses[getStatVulnKey(stat)] ?? 0) > 0 || crossVulnStat === stat;
  const vulnMult = getVulnMultiplier(passives, hasVuln);
  const isOmni = passives.some((p) => p.trigger === 'omniShatter');
  const sigilStacks = getEnemySigilStacksForStat(state.enemy.statuses, stat, isOmni);
  const sigilHitBoost = 1 + (sigilStacks * SIGIL_BOOST_PER_STACK_PCT) / 100;
  const crossActBonus =
    comboRelation === 'cross' && crossVulnStat === stat
      ? (state.squadResonance?.crossComboActionBuff ?? 0)
      : 0;
  const actStacks = (state.playerStatuses[getStatActionBuffKey(stat)] ?? 0) + crossActBonus;
  const effPowerMult = actStacks > 0 ? powerMult * (1 + actStacks * 0.15) : powerMult;
  const synergyDmgPct =
    (stat === 'STR' && previewCombo.activeStat === 'STR' && previewCombo.count >= 2
      ? (state.sigilSynergy?.strComboDmgPct ?? 0)
      : 0) +
    (state.squadResonance?.dominantArchetype === stat ? (state.squadResonance.archetypeDmgPct ?? 0) : 0);
  const synergyDmgMult = 1 + synergyDmgPct / 100;
  let damage = Math.max(1, Math.round(baseStat * ratio * effPowerMult * vulnMult * sigilHitBoost * synergyDmgMult));
  const pierceBonusPct =
    passives.filter((p) => p.trigger === 'pierceBonus').reduce((acc, p) => acc + p.value, 0) +
    getAscensionPierceBonusPct(state);
  const enemyHasGuard = willGuardBreak ? false : state.enemy.guard > 0;
  if (enemyHasGuard && pierceBonusPct > 0) {
    damage = Math.round(damage * (1 + pierceBonusPct / 100));
  }
  const nextHitNumber = (state.enemy.bossHitsTakenThisTurn ?? 0) + 1;
  damage = applyTargetDirectHitModifiers(
    state,
    applyGlobalDirectHitModifiers(state, damage, enemyHasGuard),
    stat,
    nextHitNumber,
    enemyHasGuard,
  );

  return { damage, stat, comboRelation, willGuardBreak };
}

export interface EnemyIntentPreview {
  perHitDamage: number;
  hits: number;
  totalDamage: number;
  guardGain: number;
  guardPierceFrac: number;
  guardPiercePct: number;
  perHitPierceDamage: number;
  totalPierceDamage: number;
  isBuffed: boolean;
  isWeakened: boolean;
  isStunned?: boolean;
  enrageStacks?: number;
  enragePct?: number;
}

/**
 * Single source of truth for effective enemy incoming damage & Guard Pierce
 * (used identically by endPlayerTurn resolution and BattleHudScreen NEXT: intent badge).
 */
export function getEnemyIntentPreview(
  state: CombatState,
  enemyStatusesOverride?: StatusMap,
): EnemyIntentPreview {
  const intent = state.enemy.intent;
  const enemyStatuses = enemyStatusesOverride ?? state.enemy.statuses;
  const enrageStacks = state.enemy.isBoss ? (state.enemy.bossEnrageStacks ?? 0) : 0;
  const enragePct = enrageStacks * 15;
  const isStunned = state.enemy.isBoss && (state.enemy.bossStunnedTurns ?? 0) > 0;
  const hits = intent.damage > 0 ? Math.max(1, intent.hits || 1) : 0;
  if (isStunned || intent.damage <= 0 || hits <= 0) {
    return {
      perHitDamage: 0,
      hits: 0,
      totalDamage: 0,
      guardGain: isStunned ? 0 : intent.guard,
      guardPierceFrac: 0,
      guardPiercePct: 0,
      perHitPierceDamage: 0,
      totalPierceDamage: 0,
      isBuffed: false,
      isWeakened: false,
      isStunned,
      enrageStacks,
      enragePct,
    };
  }

  const chillMult = (enemyStatuses.chill ?? 0) > 0 ? 0.75 : 1;
  const dizzyMult = (enemyStatuses.dizzy ?? 0) > 0 ? 0.65 : 1;
  const strBonus = 1 + (enemyStatuses.strUp ?? 0) * 0.1;
  const enrageMult = 1 + enrageStacks * 0.15;
  const frenzyMult =
    (hasAnomaly(state, 'crimson-overdrive') ? 1.25 : 1) *
    (hasPact(state, 'glass-protocol') ? 1.3 : 1);
  const singLaw = getActiveSingularityLaw(state.enemy);
  const guardPierceFrac = Math.max(
    state.enemy.bossPassiveId === 'shatter-gaze' ? 0.5 : 0,
    singLaw?.id === 'pierce' ? 0.45 : 0,
    state.enemy.eliteTraitId === 'shieldbreaker' ? 0.35 : 0,
    hasAnomaly(state, 'shield-fracture') ? 0.25 : 0,
  );

  const perHitDamage = Math.max(
    1,
    Math.round(intent.damage * strBonus * chillMult * dizzyMult * frenzyMult * enrageMult),
  );
  const perHitPierceDamage = guardPierceFrac > 0 ? Math.floor(perHitDamage * guardPierceFrac) : 0;

  return {
    perHitDamage,
    hits,
    totalDamage: perHitDamage * hits,
    guardGain: intent.guard,
    guardPierceFrac,
    guardPiercePct: Math.round(guardPierceFrac * 100),
    perHitPierceDamage,
    totalPierceDamage: perHitPierceDamage * hits,
    isBuffed: perHitDamage > intent.damage,
    isWeakened: perHitDamage < intent.damage,
    isStunned: false,
    enrageStacks,
    enragePct,
  };
}

export const MAX_SIGIL_STACKS = 20;
export const SIGIL_BOOST_PER_STACK_PCT = 20;

export function getStatSigilKey(stat: StatArchetype): StatusKind {
  if (stat === 'STR') return 'strSigil';
  if (stat === 'AGI') return 'agiSigil';
  if (stat === 'INT') return 'intSigil';
  return 'mhpSigil';
}

const PERSISTENT_SIGIL_KEYS = new Set<StatusKind>([
  'strSigil',
  'agiSigil',
  'intSigil',
  'mhpSigil',
  'strAction',
  'agiAction',
  'intAction',
  'mhpAction',
]);

const BUFF_STATUS_KEYS = new Set<StatusKind>([
  'strUp',
  'agiUp',
  'intUp',
  'regen',
  'counter',
  'strAction',
  'agiAction',
  'intAction',
  'mhpAction',
]);

export function getStatActionBuffKey(stat: StatArchetype): StatusKind {
  if (stat === 'STR') return 'strAction';
  if (stat === 'AGI') return 'agiAction';
  if (stat === 'INT') return 'intAction';
  return 'mhpAction';
}

function getStatNormalBuffKey(stat: StatArchetype): StatusKind {
  if (stat === 'STR') return 'strUp';
  if (stat === 'AGI') return 'agiUp';
  if (stat === 'INT') return 'intUp';
  return 'regen';
}

export function getActiveBuffStacks(statuses: StatusMap): number {
  let total = 0;
  for (const key of BUFF_STATUS_KEYS) {
    total += statuses[key] ?? 0;
  }
  return total;
}

function getBuffGainBonus(state: Pick<CombatState, 'relicIds'>, passives: readonly PassiveDef[]): number {
  let bonus = passives
    .filter((p) => p.trigger === 'buffGainBonus')
    .reduce((acc, p) => acc + p.value, 0);
  for (const rid of state.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'buffMastery') bonus += relic.effect.gainBonus;
  }
  return bonus;
}

function getBuffOverdriveMult(state: Pick<CombatState, 'relicIds' | 'sigilSynergy'>, passives: readonly PassiveDef[]): number {
  let bonusPct =
    passives.filter((p) => p.trigger === 'buffOverdrive').reduce((acc, p) => acc + p.value, 0) +
    (state.sigilSynergy?.barrageDmgPct ?? 0);
  for (const rid of state.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'buffMastery') bonusPct += relic.effect.barragePct;
  }
  return 1 + bonusPct / 100;
}

function addPlayerBuffStatus(state: CombatState, status: StatusKind, stacks: number): StatusMap {
  if (stacks <= 0) return state.playerStatuses;
  const bonus = BUFF_STATUS_KEYS.has(status) ? getBuffGainBonus(state, getEffectivePassives(state)) : 0;
  return addStatus(state.playerStatuses, status, stacks + bonus);
}

function consumeActionBuffForStat(
  statuses: StatusMap,
  stat: StatArchetype,
): { nextStatuses: StatusMap; stacks: number } {
  const key = getStatActionBuffKey(stat);
  const stacks = statuses[key] ?? 0;
  if (stacks <= 0) return { nextStatuses: statuses, stacks: 0 };
  const nextStatuses = { ...statuses };
  delete nextStatuses[key];
  return { nextStatuses, stacks };
}

export function createEmptySigils(): SigilMap {
  return { STR: 0, AGI: 0, INT: 0, MHP: 0 };
}

export function getCombatSigils(state: Pick<CombatState, 'enemy' | 'sigils'>): SigilMap {
  const st = state.enemy?.statuses;
  return {
    STR: st?.strSigil ?? state.sigils?.STR ?? 0,
    AGI: st?.agiSigil ?? state.sigils?.AGI ?? 0,
    INT: st?.intSigil ?? state.sigils?.INT ?? 0,
    MHP: st?.mhpSigil ?? state.sigils?.MHP ?? 0,
  };
}

function getEnemySigilStacksForStat(
  enemyStatuses: StatusMap,
  stat: StatArchetype,
  isOmni: boolean,
): number {
  if (isOmni) {
    return (
      (enemyStatuses.strSigil ?? 0) +
      (enemyStatuses.agiSigil ?? 0) +
      (enemyStatuses.intSigil ?? 0) +
      (enemyStatuses.mhpSigil ?? 0)
    );
  }
  return enemyStatuses[getStatSigilKey(stat)] ?? 0;
}

function consumeEnemySigils(
  enemyStatuses: StatusMap,
  stat: StatArchetype,
  isOmni: boolean,
): { nextStatuses: StatusMap; stacks: number } {
  const next = { ...enemyStatuses };
  if (isOmni) {
    let total = 0;
    for (const s of ['STR', 'AGI', 'INT', 'MHP'] as const) {
      const k = getStatSigilKey(s);
      total += next[k] ?? 0;
      delete next[k];
    }
    return { nextStatuses: next, stacks: total };
  }
  const key = getStatSigilKey(stat);
  const stacks = next[key] ?? 0;
  if (stacks > 0) delete next[key];
  return { nextStatuses: next, stacks };
}

export function getSwitchShatterPreview(
  state: Pick<CombatState, 'slots' | 'enemy' | 'sigils'>,
  slotIndex: 0 | 1 | 2,
): { stat: StatArchetype; stacks: number; bonusPct: number; isOmni: boolean } {
  const targetDef = getChibiById(state.slots[slotIndex].chibiId);
  const switchAbility = getSwitchAbilityById(targetDef.switchAbilityId);
  const passives = getEffectivePassives({ slots: state.slots, activeSlotIndex: slotIndex });
  const isOmni = passives.some((p) => p.trigger === 'omniShatter');
  const hasSwitchAttack =
    switchAbility.effects.some((e) => e.kind === 'damage') ||
    passives.some((p) => p.trigger === 'onSwitchDamage');

  if (!hasSwitchAttack) {
    return { stat: targetDef.archetype, stacks: 0, bonusPct: 0, isOmni };
  }

  const enemyStatuses = state.enemy?.statuses ?? {};
  const dmgStats = new Set<StatArchetype>();
  for (const eff of switchAbility.effects) {
    if (eff.kind === 'damage') dmgStats.add(eff.stat);
  }
  if (passives.some((p) => p.trigger === 'onSwitchDamage')) {
    dmgStats.add(targetDef.archetype);
  }

  let stacks = 0;
  if (isOmni) {
    stacks = getEnemySigilStacksForStat(enemyStatuses, targetDef.archetype, true);
  } else {
    for (const st of dmgStats) {
      stacks += enemyStatuses[getStatSigilKey(st)] ?? 0;
    }
  }

  return {
    stat: targetDef.archetype,
    stacks,
    bonusPct: stacks * SIGIL_BOOST_PER_STACK_PCT,
    isOmni,
  };
}

function plantEnemySigil(statuses: StatusMap, stat: StatArchetype, amount: number): StatusMap {
  if (amount <= 0) return statuses;
  const key = getStatSigilKey(stat);
  const current = statuses[key] ?? 0;
  const added = Math.min(MAX_SIGIL_STACKS - current, amount);
  return added > 0 ? addStatus(statuses, key, added) : statuses;
}

function getSigilBurstAmpMult(
  state: Pick<CombatState, 'relicIds' | 'sigilSynergy' | 'squadResonance'>,
  passives: readonly PassiveDef[],
): number {
  let bonusPct =
    passives
      .filter((p) => p.trigger === 'sigilPowerAmp')
      .reduce((acc, p) => acc + p.value, 0) +
    (state.sigilSynergy?.burstBonusPct ?? 0) +
    (state.squadResonance?.traitResonance?.sigilBurstPct ?? 0);
  for (const rid of state.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'sigilMastery') {
      bonusPct += relic.effect.burstPct;
    }
  }
  return 1 + bonusPct / 100;
}

function applyTurnStartSigils(
  statuses: StatusMap,
  passives: readonly PassiveDef[],
  relicIds: readonly string[],
  sigilSynergy?: GearSigilEffects,
): StatusMap {
  let next = statuses;
  for (const p of passives) {
    if (p.trigger === 'turnStartSigil') {
      next = plantEnemySigil(next, p.archetype ?? 'MHP', p.value);
    }
  }
  for (const rid of relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'turnStartSigil') {
      for (const st of relic.effect.stats) {
        next = plantEnemySigil(next, st, relic.effect.amount);
      }
    }
  }
  if (sigilSynergy?.turnStart) {
    for (const [stat, count] of Object.entries(sigilSynergy.turnStart) as [StatArchetype, number | undefined][]) {
      if (count && count > 0) {
        next = plantEnemySigil(next, stat, count);
      }
    }
  }
  return next;
}

function addStatus(map: StatusMap, status: StatusKind, stacks: number): StatusMap {
  if (stacks <= 0) return map;
  return { ...map, [status]: (map[status] ?? 0) + stacks };
}

function decayStatuses(map: StatusMap): StatusMap {
  const next: StatusMap = {};
  for (const [key, val] of Object.entries(map) as [StatusKind, number | undefined][]) {
    if (!val) continue;
    if (PERSISTENT_SIGIL_KEYS.has(key)) {
      next[key] = val;
      continue;
    }
    if (val <= 1) continue;
    next[key] = val - 1;
  }
  return next;
}

function reduceSkillCooldowns(
  skills: readonly CombatSkillSlot[],
  amount: number,
  skipIndex = -1,
): CombatSkillSlot[] {
  if (amount <= 0) return [...skills];
  return skills.map((sk, idx) =>
    idx === skipIndex ? sk : { ...sk, currentCooldown: Math.max(0, sk.currentCooldown - amount) },
  );
}

export const ECHO_INHERIT_SCALE = 0.7;
export const MAX_SECOND_CHANCE_PER_SLOT = 2;

const ECHO_BOOLEAN_TRIGGERS = new Set<PassiveDef['trigger']>([
  'comboBlend',
  'omniShatter',
  'strMaster',
  'agiMaster',
  'intMaster',
  'mhpMaster',
]);

/**
 * Echo Inherit (Sub-Passive):
 * - Strips compound secondary `bonuses` (★6 Overlord / ★7 Apex sub-bonuses remain exclusive to the original unit).
 * - Scales numeric primary potency to 70% (min 1) and caps inherited Second Chance to 1×.
 */
export function toEchoPassive(passive: PassiveDef): PassiveDef {
  let echoValue = passive.value;
  if (passive.trigger === 'secondChance') {
    echoValue = Math.min(1, passive.value);
  } else if (!ECHO_BOOLEAN_TRIGGERS.has(passive.trigger)) {
    echoValue = Math.max(1, Math.round(passive.value * ECHO_INHERIT_SCALE));
  }
  return {
    ...passive,
    value: echoValue,
    bonuses: undefined,
  };
}

export function getActivePassives(
  state: Pick<CombatState, 'slots' | 'activeSlotIndex'>,
): PassiveDef[] {
  const activeSlot = state.slots[state.activeSlotIndex] ?? state.slots[0];
  const chibi = getChibiById(activeSlot.chibiId);
  const result: PassiveDef[] = [getPassiveById(chibi.passiveId)];
  if (activeSlot.inheritedPassiveId && activeSlot.inheritedPassiveId !== chibi.passiveId) {
    try {
      result.push(toEchoPassive(getPassiveById(activeSlot.inheritedPassiveId)));
    } catch {
      // Defensive fallback if a stale/edited save contains a removed passive ID
    }
  }
  return result;
}

/**
 * Expands compound ★6 Overlord & ★7 Apex passives (primary trigger + secondary `bonuses`)
 * into a flat list of PassiveDef-shaped entries for engine trigger evaluation.
 */
export function expandPassiveEffects(passives: readonly PassiveDef[]): PassiveDef[] {
  const out: PassiveDef[] = [];
  for (const p of passives) {
    out.push(p);
    if (p.bonuses && p.bonuses.length > 0) {
      for (const b of p.bonuses) {
        out.push({
          ...p,
          trigger: b.trigger,
          value: b.value,
          archetype: b.archetype === 'ALL' ? undefined : (b.archetype ?? p.archetype),
          bonuses: undefined,
        });
      }
    }
  }
  return out;
}

function getEffectivePassives(
  state: Pick<CombatState, 'slots' | 'activeSlotIndex'>,
): PassiveDef[] {
  return expandPassiveEffects(getActivePassives(state));
}

function getSlotSecondChanceCapacity(
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot],
  slotIndex: 0 | 1 | 2,
): number {
  const raw = getEffectivePassives({ slots, activeSlotIndex: slotIndex })
    .filter((p) => p.trigger === 'secondChance')
    .reduce((acc, p) => acc + p.value, 0);
  return Math.min(MAX_SECOND_CHANCE_PER_SLOT, raw);
}

function tryTriggerSecondChance(
  playerHp: number,
  playerGuard: number,
  playerMaxHp: number,
  secondChanceCharges: number,
  activeSlotIndex: 0 | 1 | 2,
  secondChanceUsed: Partial<Record<0 | 1 | 2, number>>,
  events: CombatVisualEvent[],
): {
  playerHp: number;
  playerGuard: number;
  secondChanceCharges: number;
  secondChanceUsed: Partial<Record<0 | 1 | 2, number>>;
} {
  if (playerHp > 0 || secondChanceCharges <= 0) {
    return { playerHp, playerGuard, secondChanceCharges, secondChanceUsed };
  }
  const restoredHp = Math.max(1, Math.round(playerMaxHp * 0.25));
  const grantedGuard = 25;
  events.push({
    type: 'secondChance',
    restoredHp,
    grantedGuard,
    playerHpAfter: restoredHp,
    playerGuardAfter: playerGuard + grantedGuard,
  });
  return {
    playerHp: restoredHp,
    playerGuard: playerGuard + grantedGuard,
    secondChanceCharges: secondChanceCharges - 1,
    secondChanceUsed: {
      ...secondChanceUsed,
      [activeSlotIndex]: (secondChanceUsed[activeSlotIndex] ?? 0) + 1,
    },
  };
}

export function computeTeamStats(
  slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot],
  activeSlotIndex: 0 | 1 | 2,
  runLevel: number,
  relicIds: readonly string[],
  chapterId = 'ruins',
  gearModifiers: readonly StatModifier[] = [],
  runStatBonusPct = 0,
  runBonusMaxHp = 0,
): CoreStats {
  let maxHp = 0;
  let str = 0;
  let agi = 0;
  let int = 0;

  slots.forEach((slot, idx) => {
    const def = getChibiById(slot.chibiId);
    const s = computeChibiStats(def, runLevel, slot.stars);
    maxHp += s.maxHp;
    const weight = idx === activeSlotIndex ? 0.7 : 0.35;
    str += s.str * weight;
    agi += s.agi * weight;
    int += s.int * weight;
  });

  const base: CoreStats = {
    maxHp: Math.round(maxHp),
    str: Math.round(str),
    agi: Math.round(agi),
    int: Math.round(int),
  };

  const mods: StatModifier[] = [...gearModifiers];
  const passives = getEffectivePassives({ slots, activeSlotIndex });
  const chapter = getChapterModifier(chapterId);

  if (chapter.mhpPct) mods.push({ stat: 'maxHp', kind: 'pct', value: chapter.mhpPct, source: 'chapter' });
  if (chapter.strPct) mods.push({ stat: 'str', kind: 'pct', value: chapter.strPct, source: 'chapter' });
  if (chapter.agiPct) mods.push({ stat: 'agi', kind: 'pct', value: chapter.agiPct, source: 'chapter' });
  if (chapter.intPct) mods.push({ stat: 'int', kind: 'pct', value: chapter.intPct, source: 'chapter' });

  if (runStatBonusPct > 0) {
    mods.push({ stat: 'str', kind: 'pct', value: runStatBonusPct, source: 'run-boon' });
    mods.push({ stat: 'agi', kind: 'pct', value: runStatBonusPct, source: 'run-boon' });
    mods.push({ stat: 'int', kind: 'pct', value: runStatBonusPct, source: 'run-boon' });
  }
  if (runBonusMaxHp > 0) {
    mods.push({ stat: 'maxHp', kind: 'flat', value: runBonusMaxHp, source: 'run-event' });
  }

  const squadRes = computeSquadResonance(slots.map((s) => s.chibiId));
  if (squadRes.traitResonance) {
    if (squadRes.traitResonance.allStatsPct && squadRes.traitResonance.allStatsPct > 0) {
      for (const st of ['maxHp', 'str', 'agi', 'int'] as const) {
        mods.push({
          stat: st,
          kind: 'pct',
          value: squadRes.traitResonance.allStatsPct,
          source: 'squad-trait-prism',
        });
      }
    } else {
      mods.push({
        stat: squadRes.traitResonance.primaryStat,
        kind: 'pct',
        value: squadRes.traitResonance.statPct,
        source: `squad-trait-${squadRes.traitResonance.trait}`,
      });
    }
  }

  for (const p of passives) {
    if (p.trigger === 'mhpPercent') mods.push({ stat: 'maxHp', kind: 'pct', value: p.value, source: p.id });
    if (p.trigger === 'strPercent') mods.push({ stat: 'str', kind: 'pct', value: p.value, source: p.id });
    if (p.trigger === 'agiPercent') mods.push({ stat: 'agi', kind: 'pct', value: p.value, source: p.id });
    if (p.trigger === 'intPercent') mods.push({ stat: 'int', kind: 'pct', value: p.value, source: p.id });
    if (p.trigger === 'strMaster') mods.push({ stat: 'str', kind: 'pct', value: 10, source: p.id });
    if (p.trigger === 'agiMaster') mods.push({ stat: 'agi', kind: 'pct', value: 10, source: p.id });
    if (p.trigger === 'intMaster') mods.push({ stat: 'int', kind: 'pct', value: 10, source: p.id });
    if (p.trigger === 'mhpMaster') mods.push({ stat: 'maxHp', kind: 'pct', value: 10, source: p.id });
  }

  for (const rid of relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'bonusMhpPct') mods.push({ stat: 'maxHp', kind: 'pct', value: relic.effect.pct, source: rid });
    if (relic.effect.kind === 'bonusMhpAndGuard') mods.push({ stat: 'maxHp', kind: 'pct', value: relic.effect.mhpPct, source: rid });
    if (relic.effect.kind === 'bonusAllStatsPct') {
      mods.push({ stat: 'str', kind: 'pct', value: relic.effect.pct, source: rid });
      mods.push({ stat: 'agi', kind: 'pct', value: relic.effect.pct, source: rid });
      mods.push({ stat: 'int', kind: 'pct', value: relic.effect.pct, source: rid });
    }
    if (relic.effect.kind === 'bonusStrPct') mods.push({ stat: 'str', kind: 'pct', value: relic.effect.pct, source: rid });
    if (relic.effect.kind === 'bonusAgiPct') mods.push({ stat: 'agi', kind: 'pct', value: relic.effect.pct, source: rid });
    if (relic.effect.kind === 'bonusIntPct') mods.push({ stat: 'int', kind: 'pct', value: relic.effect.pct, source: rid });
  }

  return applyStatModifiers(base, mods);
}

function buildEnemyIntent(
  enemy: Pick<EnemyCombatant, 'chibiId' | 'atk' | 'isBoss' | 'isElite' | 'turnPatternIndex'>,
): EnemyIntent {
  const step = enemy.turnPatternIndex % 4;
  const trait = getChibiById(enemy.chibiId).trait;

  if (enemy.isBoss) {
    if (step === 0) {
      if (trait === 'chrono') {
        return { kind: 'multiAttack', damage: Math.round(enemy.atk * 0.55), hits: 3, guard: 0, label: 'Chrono Flurry x3' };
      }
      if (trait === 'frost') {
        return { kind: 'debuff', damage: Math.round(enemy.atk * 0.9), hits: 1, guard: Math.round(enemy.atk * 0.7), status: 'chill', statusStacks: 2, label: 'Glacier Crush' };
      }
      return { kind: 'multiAttack', damage: Math.round(enemy.atk * 0.7), hits: 2, guard: 0, label: 'Strike x2' };
    }
    if (step === 1) {
      const chargeLabel =
        trait === 'astral'
          ? 'Starfall Charge!'
          : trait === 'frost'
            ? 'Absolute Bastion!'
            : 'Charging Nuke!';
      const guardMult = trait === 'frost' || trait === 'astral' ? 1.75 : 1.4;
      return { kind: 'charge', damage: 0, hits: 0, guard: Math.round(enemy.atk * guardMult), status: 'strUp', statusStacks: 3, label: chargeLabel };
    }
    if (step === 2) {
      const nukeLabel =
        trait === 'crimson'
          ? 'Crimson Cataclysm'
          : trait === 'eclipse'
            ? 'Eclipse Sever'
            : trait === 'astral'
              ? 'Supernova'
              : 'Boss Nuke';
      return { kind: 'nuke', damage: Math.round(enemy.atk * 2.1), hits: 1, guard: 0, label: nukeLabel };
    }
    if (trait === 'crimson') {
      return { kind: 'debuff', damage: Math.round(enemy.atk * 0.95), hits: 1, guard: 0, status: 'bleed', statusStacks: 3, label: 'Blood Rend' };
    }
    if (trait === 'eclipse') {
      return { kind: 'debuff', damage: Math.round(enemy.atk * 0.9), hits: 1, guard: 0, status: 'blind', statusStacks: 2, label: 'Shadow Veil' };
    }
    if (trait === 'frost') {
      return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'chill', statusStacks: 3, label: 'Permafrost' };
    }
    return { kind: 'debuff', damage: Math.round(enemy.atk * 0.9), hits: 1, guard: 0, status: 'curse', statusStacks: 3, label: 'Abyssal Curse' };
  }

  if (enemy.isElite) {
    if (step === 0) {
      if (trait === 'chrono') {
        return { kind: 'multiAttack', damage: Math.round(enemy.atk * 0.62), hits: 2, guard: 0, label: 'Phase Twin x2' };
      }
      return { kind: 'attack', damage: Math.round(enemy.atk * 1.15), hits: 1, guard: 0, label: 'Heavy Blow' };
    }
    if (step === 1) {
      const gMult = trait === 'frost' || trait === 'astral' ? 1.55 : 1.3;
      return { kind: 'guard', damage: 0, hits: 0, guard: Math.round(enemy.atk * gMult), status: 'strUp', statusStacks: 2, label: trait === 'frost' ? 'Ice Wall' : 'Fortify' };
    }
    if (step === 2) {
      return { kind: 'multiAttack', damage: Math.round(enemy.atk * 0.65), hits: 2, guard: 0, label: 'Fury x2' };
    }
    if (trait === 'frost') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'chill', statusStacks: 2, label: 'Frostbite' };
    if (trait === 'abyss') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'curse', statusStacks: 2, label: 'Soul Hex' };
    if (trait === 'eclipse') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'blind', statusStacks: 2, label: 'Umbral Flash' };
    if (trait === 'astral') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.9), hits: 1, guard: 0, status: 'injury', statusStacks: 2, label: 'Star Burn' };
    return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'bleed', statusStacks: 2, label: 'Rend' };
  }

  if (step === 0) {
    if (trait === 'chrono') {
      return { kind: 'multiAttack', damage: Math.round(enemy.atk * 0.55), hits: 2, guard: 0, label: 'Quick x2' };
    }
    return { kind: 'attack', damage: enemy.atk, hits: 1, guard: 0, label: 'Attack' };
  }
  if (step === 1) {
    if (trait === 'crimson') {
      return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'bleed', statusStacks: 2, label: 'Bleed Slash' };
    }
    const gMult = trait === 'frost' || trait === 'astral' ? 1.35 : 1.1;
    return { kind: 'guard', damage: 0, hits: 0, guard: Math.round(enemy.atk * gMult), label: trait === 'frost' ? 'Frost Guard' : 'Guard' };
  }
  if (step === 2) {
    return { kind: 'attack', damage: Math.round(enemy.atk * (trait === 'crimson' ? 1.1 : 1)), hits: 1, guard: 0, label: trait === 'crimson' ? 'Fierce Cut' : 'Attack' };
  }
  if (trait === 'abyss') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.8), hits: 1, guard: 0, status: 'curse', statusStacks: 2, label: 'Void Hex' };
  if (trait === 'eclipse') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.8), hits: 1, guard: 0, status: 'blind', statusStacks: 1, label: 'Dusk Blind' };
  if (trait === 'crimson') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.85), hits: 1, guard: 0, status: 'bleed', statusStacks: 2, label: 'Lacerate' };
  if (trait === 'astral') return { kind: 'debuff', damage: Math.round(enemy.atk * 0.8), hits: 1, guard: 0, status: 'injury', statusStacks: 2, label: 'Astral Sear' };
  return { kind: 'debuff', damage: Math.round(enemy.atk * 0.8), hits: 1, guard: 0, status: 'chill', statusStacks: 1, label: 'Hex Strike' };
}

export const NIGHTMARE_HP_MULT = 5.5;
export const NIGHTMARE_ATK_MULT = 1.9;

function createEnemy(
  floor: number,
  chibiId: string,
  isBoss: boolean,
  isElite: boolean,
  chapterId = 'ruins',
  ascensionModifiers: readonly AscensionModifierId[] = [],
  difficulty: TowerDifficulty = 'normal',
  options?: {
    activePacts?: readonly TowerPactId[];
    activeAnomalies?: readonly TowerAnomalyId[];
    isMimic?: boolean;
    isAmbush?: boolean;
    rng?: () => number;
  },
): EnemyCombatant {
  const def = getChibiById(chibiId);
  const mod = getChapterModifier(chapterId);
  const ascMods = ascensionModifiers.map((id) => getAscensionModifierById(id));
  const ascHpPct = ascMods.reduce((acc, m) => acc + (m.enemyHpPct ?? 0), 0);
  const ascAtkPct = ascMods.reduce((acc, m) => acc + (m.enemyAtkPct ?? 0), 0);
  const ascCounter = ascMods.reduce((acc, m) => acc + (m.enemyStartCounter ?? 0), 0);
  const ascGuardPct = ascMods.reduce((acc, m) => acc + (m.enemyStartGuardPct ?? 0), 0);
  const nightmareHpMult = difficulty === 'nightmare' ? NIGHTMARE_HP_MULT : 1;
  const nightmareAtkMult = difficulty === 'nightmare' ? NIGHTMARE_ATK_MULT : 1;
  const pacts = options?.activePacts ?? [];
  const anomalies = options?.activeAnomalies ?? [];
  const isMimic = Boolean(options?.isMimic);
  const isAmbush = Boolean(options?.isAmbush);

  const safeFloor = Math.max(1, floor);
  const d = safeFloor - 1;
  // Polynomial scaling curve calibrated to squished gear/chibi curves so combos drive victory
  const hpScale = 1 + d * 0.24 + d * d * 0.045;
  const atkScale = 1 + d * 0.15 + d * d * 0.011;
  const pactEliteHpMult = !isBoss && isElite && pacts.includes('early-elites') ? 1.2 : 1;
  const pactEliteAtkMult = !isBoss && isElite && pacts.includes('early-elites') ? 1.2 : 1;
  const chronoEliteAtkMult = !isBoss && isElite && anomalies.includes('chrono-flow') ? 1.1 : 1;
  const baseHp = Math.round(
    64 * hpScale * (isBoss ? 3.2 : isElite ? 1.8 : 1) * (1 + ascHpPct / 100) * nightmareHpMult * pactEliteHpMult,
  );
  const atkMod = 1 + ((mod.enemyAtkPct ?? 0) + ascAtkPct) / 100;
  const baseAtk = Math.round(
    11 *
      atkScale *
      (isBoss ? 1.45 : isElite ? 1.2 : 1) *
      atkMod *
      nightmareAtkMult *
      pactEliteAtkMult *
      chronoEliteAtkMult,
  );
  const pactGuardPct = pacts.includes('iron-bastion') ? 25 : 0;
  let baseGuard =
    (isBoss ? Math.round(baseAtk * 0.8) : 0) + Math.round((baseHp * (ascGuardPct + pactGuardPct)) / 100);
  const initialStatuses: StatusMap = ascCounter > 0 ? { counter: ascCounter } : {};

  if (anomalies.includes('resonance-surge')) {
    initialStatuses.counter = (initialStatuses.counter ?? 0) + 2;
  }
  if (isMimic || isAmbush) {
    initialStatuses.strUp = (initialStatuses.strUp ?? 0) + 2;
    baseGuard += Math.round(baseAtk * 0.9);
  }

  const bossPassiveId = isBoss ? getBossPassiveForChibi(chibiId)?.id : undefined;
  const eliteTraitFloorMin = pacts.includes('early-elites') ? 1 : 11;
  const eliteTraitId =
    !isBoss && isElite && safeFloor >= eliteTraitFloorMin ? pickEliteTrait(options?.rng ?? Math.random) : undefined;
  if (eliteTraitId === 'phase-barrier') {
    baseGuard += Math.round(baseHp * 0.25);
  }

  const stub = { chibiId, atk: baseAtk, isBoss, isElite, turnPatternIndex: 0 };
  return {
    chibiId,
    name: isMimic ? `Mimic ${def.name}` : isAmbush ? `Ambush ${def.name}` : def.name,
    isBoss,
    isElite,
    ...(isMimic ? { isMimic: true } : {}),
    ...(isAmbush ? { isAmbush: true } : {}),
    ...(bossPassiveId ? { bossPassiveId } : {}),
    ...(eliteTraitId ? { eliteTraitId } : {}),
    bossPhaseTriggered: false,
    bossInvincibleTurns: 0,
    bossReviveUsed: false,
    bossAdaptedStat: null,
    bossLawIndex: 0,
    bossHitsTakenThisTurn: 0,
    bossTurnDamageTaken: 0,
    ...(isBoss
      ? {
          bossPoise: getBossMaxPoise(safeFloor),
          bossMaxPoise: getBossMaxPoise(safeFloor),
          bossStunnedTurns: 0,
          bossCcImmuneTurns: 0,
          bossThresholdsTriggered: [],
          bossEnrageStacks: 0,
        }
      : {}),
    hp: baseHp,
    maxHp: baseHp,
    guard: baseGuard,
    atk: baseAtk,
    statuses: initialStatuses,
    intent: buildEnemyIntent(stub),
    turnPatternIndex: 0,
  };
}

function resolveAttackVfxId(
  skillId: string | undefined,
  stat: StatArchetype,
  effects: readonly AbilityEffect[],
): VfxSheetId {
  const id = (skillId ?? '').toLowerCase();
  const appliesChill = effects.some((e) => e.kind === 'applyStatus' && e.status === 'chill');
  if (appliesChill || id.includes('frost') || id.includes('glacier') || id.includes('chill')) {
    return 'frost-lance';
  }
  const appliesVoid = effects.some(
    (e) => e.kind === 'applyStatus' && e.target === 'enemy' && (e.status === 'curse' || e.status === 'blind'),
  );
  if (
    appliesVoid ||
    id.includes('void') ||
    id.includes('abyss') ||
    id.includes('curse') ||
    id.includes('shadow') ||
    id.includes('hex') ||
    id.includes('soul')
  ) {
    return 'void-curse';
  }
  if (stat === 'STR') return 'str-slash';
  if (stat === 'AGI') return 'agi-flurry';
  if (stat === 'INT') return 'int-plasma';
  return 'mhp-bash';
}

function getHealBoostPct(passives: readonly PassiveDef[], state?: Pick<CombatState, 'sigilSynergy'>): number {
  return (
    passives.filter((p) => p.trigger === 'healBoost').reduce((acc, p) => acc + p.value, 0) +
    (state?.sigilSynergy?.healPowerPct ?? 0)
  );
}

function getHealConversionPcts(
  state: Pick<CombatState, 'relicIds' | 'sigilSynergy'>,
  passives: readonly PassiveDef[],
  extraOffensivePct = 0,
  extraProtectivePct = 0,
): { offensivePct: number; protectivePct: number } {
  let offensivePct = extraOffensivePct + (state.sigilSynergy?.offensiveHealPct ?? 0);
  let protectivePct = extraProtectivePct + (state.sigilSynergy?.protectiveHealPct ?? 0);
  for (const p of passives) {
    if (p.trigger === 'offensiveHeal') offensivePct += p.value;
    if (p.trigger === 'protectiveHeal') protectivePct += p.value;
  }
  for (const rid of state.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'offensiveHeal') offensivePct += relic.effect.pct;
    if (relic.effect.kind === 'protectiveHeal') protectivePct += relic.effect.pct;
  }
  return { offensivePct, protectivePct };
}

/**
 * Unified healing pipeline: applies Heal Boost & Injury, fills HP up to Max HP,
 * converts total heal via Protective Heal into Guard, and converts excess Overheal
 * via Offensive Heal into direct Guard-piercing damage against the enemy.
 */
function resolvePlayerHeal(
  state: CombatState,
  baseHealBeforeBoost: number,
  options?: {
    stat?: StatArchetype;
    offensiveOverhealPct?: number;
    protectivePct?: number;
  },
): CombatState {
  if (state.outcome !== 'ongoing' || baseHealBeforeBoost <= 0) return state;
  const passives = getEffectivePassives(state);
  const healBoost = getHealBoostPct(passives, state);
  const bloodSealActive = state.enemy.bossPassiveId === 'hemorrhage-aura';
  const totalHeal = computeEffectiveHealAmount(state, baseHealBeforeBoost, healBoost);
  const actualHeal = Math.min(state.playerMaxHp - state.playerHp, totalHeal);
  const overheal = Math.max(0, totalHeal - actualHeal);

  const events: CombatVisualEvent[] = [...state.lastEvents];
  const nextHp = state.playerHp + actualHeal;
  let nextGuard = state.playerGuard;
  let nextEnemy = state.enemy;
  let nextOutcome: CombatState['outcome'] = state.outcome;

  if (actualHeal > 0) {
    events.push({ type: 'playerHeal', amount: actualHeal, playerHpAfter: nextHp, playerGuardAfter: nextGuard });
  }

  const { offensivePct: rawOffensivePct, protectivePct } = getHealConversionPcts(
    state,
    passives,
    options?.offensiveOverhealPct ?? 0,
    options?.protectivePct ?? 0,
  );
  const offensivePct = bloodSealActive ? 0 : rawOffensivePct;

  if (protectivePct > 0 && totalHeal > 0) {
    const shieldGain = scalePlayerGuardGain(state, Math.max(1, Math.round((totalHeal * protectivePct) / 100)));
    nextGuard += shieldGain;
    events.push({ type: 'playerGuard', amount: shieldGain });
  }

  if (overheal > 0 && bloodSealActive && rawOffensivePct > 0) {
    events.push({ type: 'bossPassive', name: 'Blood Seal', detail: 'Blocked Overheal blast (-50% Heal)' });
  }

  if (overheal > 0 && offensivePct > 0 && nextEnemy.hp > 0) {
    const offDmg = Math.max(1, Math.round((overheal * offensivePct) / 100));
    const guarded = applyBossHpProtection(nextEnemy, offDmg, events);
    nextEnemy = guarded.enemy;
    events.push({
      type: 'offensiveHeal',
      overheal,
      damage: guarded.actualHpLoss,
      stat: options?.stat,
      enemyHpAfter: nextEnemy.hp,
      enemyGuardAfter: nextEnemy.guard,
    });
    if (nextEnemy.hp <= 0) {
      nextOutcome = 'victory';
      events.push({ type: 'victory' });
    } else if (guarded.triggeredPhasePct) {
      const afterCounter = executeBossPhaseBreakAttack(
        {
          ...state,
          playerHp: nextHp,
          playerGuard: nextGuard,
          enemy: nextEnemy,
          outcome: nextOutcome,
        },
        guarded.triggeredPhasePct,
        events,
      );
      return { ...afterCounter, lastEvents: events };
    }
  }

  return {
    ...state,
    playerHp: nextHp,
    playerGuard: nextGuard,
    enemy: nextEnemy,
    outcome: nextOutcome,
    lastEvents: events,
  };
}

/**
 * Applies a single direct player attack hit against the enemy, evaluating all Boss Passives,
 * Elite Traits, Sector Anomalies, Thorns reflection, and Boss HP phase/revive gates.
 */
function applyDirectHitToEnemy(
  state: CombatState,
  rawDmg: number,
  stat: StatArchetype,
  opts: {
    pierce: boolean;
    crit?: boolean;
    vfxId?: VfxSheetId;
    passives: readonly PassiveDef[];
    events: CombatVisualEvent[];
    allowOverkill?: boolean;
  },
): CombatState {
  if (state.outcome === 'defeat') return state;
  const alreadyDefeated = state.outcome === 'victory' || state.enemy.hp <= 0;
  if (alreadyDefeated && !opts.allowOverkill) return state;

  let enemy = state.enemy;
  const hitNumber = (enemy.bossHitsTakenThisTurn ?? 0) + 1;
  let dmg = applyGlobalDirectHitModifiers(state, rawDmg, enemy.guard > 0);

  // Overkill continuation: enemy is already at 0 HP — still deliver full combo/barrage hit visually without
  // re-triggering boss HP gates, thorns/reflect counter-damage, or duplicate victory events.
  if (alreadyDefeated) {
    const activeChibiId = state.slots[state.activeSlotIndex].chibiId;
    opts.events.push({
      type: 'playerAttack',
      chibiId: activeChibiId,
      damage: dmg,
      pierced: opts.pierce,
      crit: opts.crit,
      overkill: true,
      stat,
      vfxId: opts.vfxId,
      enemyHpAfter: 0,
      enemyGuardAfter: enemy.guard,
    });
    return {
      ...state,
      enemy: { ...enemy, hp: 0, bossHitsTakenThisTurn: hitNumber },
      outcome: 'victory',
    };
  }

  dmg = applyTargetDirectHitModifiers(state, dmg, stat, hitNumber, enemy.guard > 0);

  const guardBefore = enemy.guard;
  let enemyGuard = enemy.guard;
  let hpDamageIntended = dmg;
  if (!opts.pierce) {
    const absorbed = Math.min(enemyGuard, dmg);
    enemyGuard -= absorbed;
    hpDamageIntended = dmg - absorbed;
  }

  let enemyStatuses = enemy.statuses;
  for (const p of opts.passives) {
    if (p.trigger === 'onAttackBleed') enemyStatuses = addStatus(enemyStatuses, 'bleed', p.value);
    if (p.trigger === 'onAttackChill') enemyStatuses = addStatus(enemyStatuses, 'chill', p.value);
    if (p.trigger === 'onAttackCurse') enemyStatuses = addStatus(enemyStatuses, 'curse', p.value);
  }

  // Cinder Shell counterplay: breaking Guard deals -35 Poise & applies Dizzy 1!
  let nextEnemyCandidate: EnemyCombatant = {
    ...enemy,
    guard: enemyGuard,
    statuses: enemyStatuses,
    bossHitsTakenThisTurn: hitNumber,
  };
  if (enemy.bossPassiveId === 'cinder-shell' && guardBefore > 0 && enemyGuard === 0) {
    nextEnemyCandidate = applyStatusToEnemyWithPoise(nextEnemyCandidate, 'dizzy', 1, 35, opts.events);
    opts.events.push({ type: 'bossPassive', name: 'Cinder Shell Shattered!', detail: 'Boss staggered (-35 Poise / Dizzy 1T)' });
  }

  const protectedRes = applyBossHpProtection(
    nextEnemyCandidate,
    hpDamageIntended,
    opts.events,
  );
  enemy = protectedRes.enemy;

  const activeChibiId = state.slots[state.activeSlotIndex].chibiId;
  opts.events.push({
    type: 'playerAttack',
    chibiId: activeChibiId,
    damage: dmg,
    pierced: opts.pierce,
    crit: opts.crit,
    stat,
    vfxId: opts.vfxId,
    enemyHpAfter: enemy.hp,
    enemyGuardAfter: enemy.guard,
  });

  let playerHp = state.playerHp;
  let playerGuard = state.playerGuard;
  let playerStatuses = state.playerStatuses;
  let secondChanceCharges = state.secondChanceCharges ?? 0;
  let secondChanceUsed = state.secondChanceUsed ? { ...state.secondChanceUsed } : {};
  let outcome: CombatState['outcome'] = state.outcome;
  let lastDamageSource = state.lastDamageSource;

  if (enemy.hp <= 0) {
    opts.events.push({ type: 'victory' });
    outcome = 'victory';
  } else {
    if (protectedRes.triggeredPhasePct) {
      const phased = executeBossPhaseBreakAttack(
        {
          ...state,
          playerHp,
          playerGuard,
          playerStatuses,
          secondChanceCharges,
          secondChanceUsed,
          lastDamageSource,
          enemy,
          outcome,
        },
        protectedRes.triggeredPhasePct,
        opts.events,
      );
      playerHp = phased.playerHp;
      playerGuard = phased.playerGuard;
      secondChanceCharges = phased.secondChanceCharges ?? 0;
      secondChanceUsed = phased.secondChanceUsed ?? secondChanceUsed;
      lastDamageSource = phased.lastDamageSource;
      outcome = phased.outcome;
    }

    // Thorns / Reflect Boss Passive & Elite Trait (Obsidian Thorns / Singularity Law I / Spiked Carapace / enemy counter status)
    const singLaw = getActiveSingularityLaw(enemy);
    let reflectFrac = 0;
    if (enemy.bossPassiveId === 'sovereign-thorns') reflectFrac = 0.22;
    else if (singLaw?.id === 'thorns') reflectFrac = 0.18;
    else if (enemy.eliteTraitId === 'spiked-carapace') reflectFrac = 0.12;

    const statusCounterDmg = (enemy.statuses.counter ?? 0) > 0
      ? Math.max(3, Math.round(enemy.atk * 0.08 * (enemy.statuses.counter ?? 0)))
      : 0;
    const reflectDmg = (reflectFrac > 0 ? Math.max(4, Math.round(enemy.atk * reflectFrac)) : 0) + statusCounterDmg;

    if (reflectDmg > 0) {
      const blocked = Math.min(playerGuard, reflectDmg);
      playerGuard -= blocked;
      const hpLoss = reflectDmg - blocked;
      if (hpLoss > 0) {
        lastDamageSource =
          enemy.bossPassiveId === 'sovereign-thorns'
            ? 'Obsidian Thorns'
            : enemy.eliteTraitId === 'spiked-carapace'
              ? 'Spiked Carapace'
              : 'Counter Reflect';
      }
      playerHp = Math.max(0, playerHp - hpLoss);
      opts.events.push({
        type: 'statusTick',
        target: 'player',
        status: 'counter',
        amount: reflectDmg,
        playerHpAfter: playerHp,
        playerGuardAfter: playerGuard,
      });

      const sc = tryTriggerSecondChance(
        playerHp,
        playerGuard,
        state.playerMaxHp,
        secondChanceCharges,
        state.activeSlotIndex,
        secondChanceUsed,
        opts.events,
      );
      playerHp = sc.playerHp;
      playerGuard = sc.playerGuard;
      secondChanceCharges = sc.secondChanceCharges;
      secondChanceUsed = sc.secondChanceUsed;

      if (playerHp <= 0) {
        opts.events.push({ type: 'defeat' });
        outcome = 'defeat';
      }
    }

    // Shatter Gaze (Crimson Eye Sovereign): attacking without any active Buff inflicts Blind 1 (once per turn)
    if (
      outcome === 'ongoing' &&
      enemy.bossPassiveId === 'shatter-gaze' &&
      hitNumber === 1 &&
      getActiveBuffStacks(playerStatuses) === 0
    ) {
      playerStatuses = addStatus(playerStatuses, 'blind', 1);
      opts.events.push({ type: 'bossPassive', name: 'Shatter Gaze', detail: 'No Buff active → Blind 1' });
    }
  }

  return {
    ...state,
    playerHp,
    playerGuard,
    playerStatuses,
    secondChanceCharges,
    secondChanceUsed,
    lastDamageSource,
    enemy,
    outcome,
  };
}

/**
 * Unleashes a multi-hit Barrage volley (used by Action Buff explosions & Overtime Buff Synergy).
 */
function unleashBuffBarrageVolley(
  state: CombatState,
  stat: StatArchetype,
  hits: number,
  ratioPerHit: number,
  powerMult: number,
  rng: () => number,
  meta: { stacksLabel: number; isOvertime: boolean; applyOverdrive?: boolean; allowOverkill?: boolean },
): CombatState {
  if (hits <= 0 || state.outcome === 'defeat') return state;
  if (!meta.allowOverkill && (state.outcome !== 'ongoing' || state.enemy.hp <= 0)) return state;
  let s = state;
  const passives = getEffectivePassives(s);
  const baseStat = getEffectiveStat(s, stat);
  const vulnMult = getVulnMultiplier(passives, (s.enemy.statuses[getStatVulnKey(stat)] ?? 0) > 0);
  const overdriveMult = meta.applyOverdrive === false ? 1 : getBuffOverdriveMult(s, passives);
  const critChance = passives
    .filter((p) => p.trigger === 'critStrike')
    .reduce((acc, p) => acc + p.value, 0);
  const vfxId = resolveAttackVfxId(undefined, stat, []);
  const events: CombatVisualEvent[] = [...s.lastEvents];
  let totalDamage = 0;
  let executedHits = 0;

  for (let i = 0; i < hits; i++) {
    if (s.outcome === 'defeat') break;
    let dmg = Math.max(1, Math.round(baseStat * ratioPerHit * powerMult * vulnMult * overdriveMult));
    const crit = critChance > 0 && rng() * 100 < critChance;
    if (crit) dmg = Math.round(dmg * 1.5);

    s = applyDirectHitToEnemy(s, dmg, stat, {
      pierce: false,
      crit,
      vfxId,
      passives,
      events,
      allowOverkill: true,
    });
    totalDamage += dmg;
    executedHits += 1;
    if (s.outcome === 'defeat') break;
  }

  if (executedHits > 0) {
    events.push({
      type: 'buffBarrage',
      stat,
      stacks: meta.stacksLabel,
      hits: executedHits,
      totalDamage,
      isOvertime: meta.isOvertime,
    });
  }

  return { ...s, lastEvents: events };
}

function applyEffects(
  state: CombatState,
  effects: readonly AbilityEffect[],
  powerMult: number,
  rng: () => number,
  skillId?: string,
  sourceSkillIndex = -1,
  apSpentOnCast = 0,
  consumeActionBuffs = true,
): CombatState {
  let s = state;
  const startedWithLiveEnemy = state.outcome === 'ongoing' && state.enemy.hp > 0;
  const passives = getEffectivePassives(s);
  const activeChibiId = s.slots[s.activeSlotIndex].chibiId;
  const events: CombatVisualEvent[] = [...s.lastEvents];
  let emittedPrimaryVfx = false;
  const pendingActionBarrages: Array<{ stat: StatArchetype; stacks: number; effPowerMult: number }> = [];

  for (const eff of effects) {
    if (s.outcome !== 'ongoing') break;

    if (eff.kind === 'damage' || eff.kind === 'buffScaleDamage') {
      emittedPrimaryVfx = true;
      const vfxId = resolveAttackVfxId(skillId, eff.stat, effects);
      const activeBuffsBefore = getActiveBuffStacks(s.playerStatuses);
      let effPowerMult = powerMult;
      if (consumeActionBuffs) {
        const consumedAct = consumeActionBuffForStat(s.playerStatuses, eff.stat);
        if (consumedAct.stacks > 0) {
          s = { ...s, playerStatuses: consumedAct.nextStatuses };
          effPowerMult = powerMult * (1 + consumedAct.stacks * 0.15);
          pendingActionBarrages.push({ stat: eff.stat, stacks: consumedAct.stacks, effPowerMult });
        }
      }

      const hits =
        eff.kind === 'damage'
          ? eff.hits ?? 1
          : Math.min(10, 2 + Math.floor(activeBuffsBefore / (eff.hitsPerBuffs ?? 2)));
      const ratio =
        eff.kind === 'damage' ? eff.ratio : eff.baseRatio + activeBuffsBefore * eff.perBuffRatio;

      const baseStat = getEffectiveStat(s, eff.stat);
      const vulnKey = getStatVulnKey(eff.stat);
      const vulnMult = getVulnMultiplier(passives, (s.enemy.statuses[vulnKey] ?? 0) > 0);
      const pierce =
        (eff.kind === 'damage' && Boolean(eff.pierceGuard)) || (s.enemy.statuses.protectPierced ?? 0) > 0;
      const pierceBonusPct =
        passives
          .filter((p) => p.trigger === 'pierceBonus')
          .reduce((acc, p) => acc + p.value, 0) + getAscensionPierceBonusPct(s);
      const critChance = passives
        .filter((p) => p.trigger === 'critStrike')
        .reduce((acc, p) => acc + p.value, 0);

      // Sigil Detonation: matching stat damage (or Omni Detonator) triggers stacked enemy Sigils!
      const isOmni = passives.some((p) => p.trigger === 'omniShatter');
      const consumed = consumeEnemySigils(s.enemy.statuses, eff.stat, isOmni);
      const detonatedStacks = consumed.stacks;
      const sigilHitBoost = 1 + (detonatedStacks * SIGIL_BOOST_PER_STACK_PCT) / 100;
      if (detonatedStacks > 0) {
        s = { ...s, enemy: { ...s.enemy, statuses: consumed.nextStatuses } };
      }

      const synergyDmgPct =
        (eff.stat === 'STR' && s.combo.activeStat === 'STR' && s.combo.count >= 2
          ? (s.sigilSynergy?.strComboDmgPct ?? 0)
          : 0) +
        (s.squadResonance?.dominantArchetype === eff.stat ? (s.squadResonance.archetypeDmgPct ?? 0) : 0);
      const synergyDmgMult = (1 + synergyDmgPct / 100) * computeDamageTraitMultiplier(eff, s, s.combo);

      for (let h = 0; h < hits; h++) {
        if (s.outcome === 'defeat') break;
        if (h === 0 && (s.outcome !== 'ongoing' || s.enemy.hp <= 0)) break;
        let dmg = Math.max(1, Math.round(baseStat * ratio * effPowerMult * vulnMult * sigilHitBoost * synergyDmgMult));
        if (s.enemy.guard > 0 && pierceBonusPct > 0) {
          dmg = Math.round(dmg * (1 + pierceBonusPct / 100));
        }
        const crit = critChance > 0 && rng() * 100 < critChance;
        if (crit) dmg = Math.round(dmg * 1.5);

        s = applyDirectHitToEnemy(s, dmg, eff.stat, {
          pierce,
          crit,
          vfxId,
          passives,
          events,
          allowOverkill: h > 0 && startedWithLiveEnemy,
        });

        if (s.outcome === 'defeat') break;
      }

      // Status-Consume Detonation: consume enemy status stacks for piercing burst!
      if (eff.kind === 'damage' && eff.consumeStatus && s.enemy.hp > 0 && s.outcome === 'ongoing') {
        const cStatus = eff.consumeStatus.status;
        const cStacks = s.enemy.statuses[cStatus] ?? 0;
        if (cStacks > 0) {
          const nextEnemyStatuses = { ...s.enemy.statuses };
          delete nextEnemyStatuses[cStatus];
          s = { ...s, enemy: { ...s.enemy, statuses: nextEnemyStatuses } };
          const burstDmg = Math.max(
            1,
            Math.round(baseStat * eff.consumeStatus.ratioPerStack * cStacks * vulnMult),
          );
          s = applyDirectHitToEnemy(s, burstDmg, eff.stat, {
            pierce: true,
            crit: false,
            vfxId: 'cross-combo',
            passives,
            events,
            allowOverkill: true,
          });
        }
      }

      if (detonatedStacks > 0) {
        const ampMult = getSigilBurstAmpMult(s, passives);
        const burstRatio = eff.stat === 'MHP' ? 0.04 : 0.2;
        const burstDmg = Math.max(1, Math.round(baseStat * burstRatio * detonatedStacks * ampMult));
        const maxOverbreak = detonatedStacks >= 5;
        let nextStatuses = s.enemy.statuses;
        if (maxOverbreak) {
          const stripped = { ...nextStatuses };
          delete stripped.strUp;
          nextStatuses = addStatus(addStatus(stripped, 'protectPierced', 2), getStatVulnKey(eff.stat), 2);
        }

        let sigilPhaseTriggered: number | undefined;
        if (s.enemy.hp > 0 && s.outcome === 'ongoing') {
          const guardedBurst = applyBossHpProtection({ ...s.enemy, statuses: nextStatuses }, burstDmg, events);
          sigilPhaseTriggered = guardedBurst.triggeredPhasePct;
          events.push({
            type: 'playerAttack',
            chibiId: activeChibiId,
            damage: guardedBurst.actualHpLoss,
            pierced: true,
            stat: eff.stat,
            vfxId: 'cross-combo',
            enemyHpAfter: guardedBurst.enemy.hp,
            enemyGuardAfter: guardedBurst.enemy.guard,
          });
          s = {
            ...s,
            enemy: guardedBurst.enemy,
          };
        }

        events.push({
          type: 'sigilShatter',
          stat: eff.stat,
          stacks: detonatedStacks,
          bonusPct: detonatedStacks * SIGIL_BOOST_PER_STACK_PCT,
          damage: burstDmg,
          maxOverbreak,
        });

        if (detonatedStacks >= 3 && passives.some((p) => p.trigger === 'onSwitchShatterAp')) {
          s = grantBonusAp(s, 1);
        }
        if (s.enemy.hp <= 0 && s.outcome === 'ongoing') {
          events.push({ type: 'victory' });
          s = { ...s, outcome: 'victory' };
        } else if (sigilPhaseTriggered && s.outcome === 'ongoing') {
          s = executeBossPhaseBreakAttack(s, sigilPhaseTriggered, events);
        }
      }
    } else if (eff.kind === 'guard') {
      emittedPrimaryVfx = true;
      let effPowerMult = powerMult;
      if (consumeActionBuffs) {
        const consumedAct = consumeActionBuffForStat(s.playerStatuses, eff.stat);
        if (consumedAct.stacks > 0) {
          s = { ...s, playerStatuses: consumedAct.nextStatuses };
          effPowerMult = powerMult * (1 + consumedAct.stacks * 0.15);
          pendingActionBarrages.push({ stat: eff.stat, stacks: consumedAct.stacks, effPowerMult });
        }
      }
      const val = scalePlayerGuardGain(
        s,
        Math.max(1, Math.round((getEffectiveStat(s, eff.stat) * eff.ratio + (eff.flat ?? 0)) * effPowerMult)),
      );
      events.push({ type: 'playerGuard', amount: val });
      s = { ...s, playerGuard: s.playerGuard + val };
    } else if (eff.kind === 'heal') {
      emittedPrimaryVfx = true;
      let effPowerMult = powerMult;
      if (consumeActionBuffs) {
        const consumedAct = consumeActionBuffForStat(s.playerStatuses, eff.stat);
        if (consumedAct.stacks > 0) {
          s = { ...s, playerStatuses: consumedAct.nextStatuses };
          effPowerMult = powerMult * (1 + consumedAct.stacks * 0.15);
          pendingActionBarrages.push({ stat: eff.stat, stacks: consumedAct.stacks, effPowerMult });
        }
      }
      const baseHeal = (getEffectiveStat(s, eff.stat) * eff.ratio + (eff.flat ?? 0)) * effPowerMult;
      s = { ...s, lastEvents: events };
      s = resolvePlayerHeal(s, baseHeal, {
        stat: eff.stat,
        offensiveOverhealPct: eff.offensiveOverhealPct,
        protectivePct: eff.protectivePct,
      });
      events.length = 0;
      events.push(...s.lastEvents);
    } else if (eff.kind === 'applyStatus') {
      if (eff.target === 'enemy') {
        const poiseDmg =
          eff.status === 'dizzy'
            ? 40 * Math.max(1, eff.stacks)
            : eff.status === 'blind'
              ? 25 * Math.max(1, eff.stacks)
              : 0;
        s = {
          ...s,
          enemy: applyStatusToEnemyWithPoise(s.enemy, eff.status, eff.stacks, poiseDmg, events),
        };
      } else {
        s = { ...s, playerStatuses: addPlayerBuffStatus(s, eff.status, eff.stacks) };
      }
    } else if (eff.kind === 'gainActionBuff') {
      const targetStat =
        eff.stat === 'ACTIVE' ? getChibiById(s.slots[s.activeSlotIndex].chibiId).archetype : eff.stat;
      s = { ...s, playerStatuses: addPlayerBuffStatus(s, getStatActionBuffKey(targetStat), eff.amount) };
    } else if (eff.kind === 'doubleActionBuff') {
      const activeArch = getChibiById(s.slots[s.activeSlotIndex].chibiId).archetype;
      const targets: StatArchetype[] =
        eff.stat === 'ALL'
          ? ['STR', 'AGI', 'INT', 'MHP']
          : [eff.stat === 'ACTIVE' ? activeArch : eff.stat];
      const cap = eff.maxAdd ?? 8;
      let nextStatuses = s.playerStatuses;
      for (const st of targets) {
        const key = getStatActionBuffKey(st);
        const cur = nextStatuses[key] ?? 0;
        if (cur > 0) {
          nextStatuses = addPlayerBuffStatus({ ...s, playerStatuses: nextStatuses }, key, Math.min(cap, cur));
        }
      }
      s = { ...s, playerStatuses: nextStatuses };
    } else if (eff.kind === 'selfHpCost') {
      const hpLoss = Math.max(1, Math.round((s.playerMaxHp * eff.pct) / 100));
      s = { ...s, playerHp: Math.max(1, s.playerHp - hpLoss) };
    } else if (eff.kind === 'reduceCooldown') {
      s = { ...s, skills: reduceSkillCooldowns(s.skills, eff.amount, sourceSkillIndex) };
    } else if (eff.kind === 'gainAp') {
      s = grantBonusAp(s, eff.amount);
    } else if (eff.kind === 'gainSigil') {
      s = { ...s, enemy: { ...s.enemy, statuses: plantEnemySigil(s.enemy.statuses, eff.stat, eff.amount) } };
    } else if (eff.kind === 'cleanse') {
      const nextStatuses = { ...s.playerStatuses };
      let remaining = eff.count;
      for (const debuff of DEBUFF_STATUSES) {
        if (remaining <= 0) break;
        if (nextStatuses[debuff]) {
          delete nextStatuses[debuff];
          remaining -= 1;
        }
      }
      s = { ...s, playerStatuses: nextStatuses };
    } else if (eff.kind === 'timeTravel') {
      emittedPrimaryVfx = true;
      s = { ...s, lastEvents: events };
      s = runTimeTravel(s, apSpentOnCast, eff.bonusCycles ?? 0, eff.maxCycles ?? 8, sourceSkillIndex, rng);
      events.length = 0;
      events.push(...s.lastEvents);
    }
  }

  if (!emittedPrimaryVfx && effects.length > 0 && s.outcome === 'ongoing') {
    const hasEnemyDebuff = effects.some((e) => e.kind === 'applyStatus' && e.target === 'enemy');
    events.push({
      type: 'skillVfx',
      target: hasEnemyDebuff ? 'enemy' : 'player',
      vfxId: hasEnemyDebuff ? 'void-curse' : 'buff-surge',
    });
  }

  let outState: CombatState = { ...s, lastEvents: events };
  for (const b of pendingActionBarrages) {
    if (!startedWithLiveEnemy || outState.outcome === 'defeat') break;
    const barrageHits = Math.min(10, b.stacks);
    const ratioPerHit = b.stat === 'MHP' ? 0.06 : 0.34;
    outState = unleashBuffBarrageVolley(outState, b.stat, barrageHits, ratioPerHit, b.effPowerMult, rng, {
      stacksLabel: b.stacks,
      isOvertime: false,
      allowOverkill: true,
    });
  }

  return outState;
}

function triggerComboMilestone(
  state: CombatState,
  stat: StatArchetype,
  nextCount: number,
  rng: () => number,
): CombatState {
  const { minor, major } = getComboMilestoneThresholds(state, stat);
  let s = state;

  const applyMilestoneSwitchReset = (nextState: CombatState): CombatState => {
    const activePassives = getEffectivePassives(nextState);
    const resetHaste = activePassives
      .filter((p) => p.trigger === 'comboSwitchReset')
      .reduce((acc, p) => acc + p.value, 0);
    if (resetHaste <= 0) return nextState;
    return {
      ...nextState,
      switchCost: 0,
      skills: reduceSkillCooldowns(nextState.skills, resetHaste),
    };
  };

  // Universal 10-Combo Break (x10, x20, x30...) & 20-Combo Overdrive Reset
  const applyTenComboBreak = (nextState: CombatState): CombatState => {
    if (nextCount <= 0 || nextCount % 10 !== 0 || nextState.outcome !== 'ongoing') return nextState;
    const stripped: StatusMap = { ...nextState.enemy.statuses };
    delete stripped.strUp;
    delete stripped.counter;
    delete stripped.regen;
    const brokenStatuses = addStatus(addStatus(stripped, 'protectPierced', 2), 'dizzy', 1);
    const isTwentyOverdrive = nextCount % 20 === 0;
    const cdDrop = isTwentyOverdrive ? 2 : 1;
    let out: CombatState = {
      ...nextState,
      switchCost: 0,
      skills: reduceSkillCooldowns(nextState.skills, cdDrop),
      enemy: { ...nextState.enemy, statuses: brokenStatuses },
      lastEvents: [
        ...nextState.lastEvents,
        {
          type: 'comboMilestone',
          stat,
          count: nextCount,
          label: isTwentyOverdrive
            ? `OVERDRIVE x${nextCount}! SWITCH RESET +1 AP`
            : `COMBO BREAK x${nextCount}! DISPEL -1 CD`,
        },
      ],
    };
    if (isTwentyOverdrive) {
      out = grantBonusAp(out, 1);
    }
    return out;
  };

  if (nextCount > 0 && nextCount % major === 0) {
    if (stat === 'STR') {
      s = {
        ...s,
        lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `STR OVERDRIVE x${nextCount}! 165% PIERCE` }],
      };
      return applyTenComboBreak(
        applyMilestoneSwitchReset(
          applyEffects(
            s,
            [
              { kind: 'damage', stat: 'STR', ratio: 1.65, pierceGuard: true },
              { kind: 'applyStatus', target: 'enemy', status: 'strVuln', stacks: 2 },
              { kind: 'gainActionBuff', stat: 'STR', amount: 2 },
            ],
            1,
            rng,
          ),
        ),
      );
    }
    if (stat === 'AGI') {
      s = {
        ...s,
        switchCost: 0,
        lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `AGI RUSH x${nextCount}! -2 CD +ACT` }],
      };
      return applyTenComboBreak(
        applyMilestoneSwitchReset(
          applyEffects(
            s,
            [
              { kind: 'reduceCooldown', amount: 2 },
              { kind: 'gainActionBuff', stat: 'AGI', amount: 2 },
              { kind: 'applyStatus', target: 'enemy', status: 'agiVuln', stacks: 2 },
            ],
            1,
            rng,
          ),
        ),
      );
    }
    if (stat === 'INT') {
      s = {
        ...s,
        switchCost: 0,
        lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `INT SURGE x${nextCount}! +1 AP PIERCE` }],
      };
      return applyTenComboBreak(
        applyMilestoneSwitchReset(
          applyEffects(
            s,
            [
              { kind: 'damage', stat: 'INT', ratio: 1.15, pierceGuard: true },
              { kind: 'gainAp', amount: 1 },
              { kind: 'applyStatus', target: 'enemy', status: 'intVuln', stacks: 2 },
            ],
            1,
            rng,
          ),
        ),
      );
    }
    s = {
      ...s,
      lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `MHP TITAN x${nextCount}! 30% CRUSH` }],
    };
    return applyTenComboBreak(
      applyMilestoneSwitchReset(
        applyEffects(
          s,
          [
            { kind: 'damage', stat: 'MHP', ratio: 0.3, pierceGuard: true },
            { kind: 'guard', stat: 'MHP', ratio: 0.26, flat: 12 },
            { kind: 'cleanse', count: 1 },
            { kind: 'applyStatus', target: 'enemy', status: 'mhpVuln', stacks: 2 },
          ],
          1,
          rng,
        ),
      ),
    );
  }

  if (nextCount > 0 && nextCount % minor === 0) {
    if (stat === 'STR') {
      s = {
        ...s,
        lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `STR COMBO x${nextCount}! +ACT` }],
      };
      return applyTenComboBreak(
        applyMilestoneSwitchReset(
          applyEffects(
            s,
            [
              { kind: 'applyStatus', target: 'self', status: 'strUp', stacks: 2 },
              { kind: 'gainActionBuff', stat: 'STR', amount: 1 },
              { kind: 'gainSigil', stat: 'STR', amount: 1 },
            ],
            1,
            rng,
          ),
        ),
      );
    }
    if (stat === 'AGI') {
      s = {
        ...s,
        lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `AGI COMBO x${nextCount}! -1 CD` }],
      };
      return applyTenComboBreak(
        applyMilestoneSwitchReset(
          applyEffects(
            s,
            [
              { kind: 'reduceCooldown', amount: 1 },
              { kind: 'applyStatus', target: 'self', status: 'agiUp', stacks: 1 },
              { kind: 'gainActionBuff', stat: 'AGI', amount: 1 },
            ],
            1,
            rng,
          ),
        ),
      );
    }
    if (stat === 'INT') {
      s = {
        ...s,
        lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `INT COMBO x${nextCount}! -1 CD +SGL` }],
      };
      return applyTenComboBreak(
        applyMilestoneSwitchReset(
          applyEffects(
            s,
            [
              { kind: 'reduceCooldown', amount: 1 },
              { kind: 'applyStatus', target: 'self', status: 'intUp', stacks: 1 },
              { kind: 'gainSigil', stat: 'INT', amount: 1 },
            ],
            1,
            rng,
          ),
        ),
      );
    }
    s = {
      ...s,
      lastEvents: [...s.lastEvents, { type: 'comboMilestone', stat, count: nextCount, label: `MHP COMBO x${nextCount}! +HEAL/GRD` }],
    };
    return applyTenComboBreak(
      applyMilestoneSwitchReset(
        applyEffects(
          s,
          [
            { kind: 'heal', stat: 'MHP', ratio: 0.15, flat: 6 },
            { kind: 'guard', stat: 'MHP', ratio: 0.18, flat: 6 },
            { kind: 'gainSigil', stat: 'MHP', amount: 1 },
          ],
          1,
          rng,
        ),
      ),
    );
  }

  return applyTenComboBreak(s);
}

function advanceCombo(
  state: CombatState,
  stat: StatArchetype,
  rng: () => number,
  steps = 1,
  options?: { allowBlend?: boolean; resetOnCross?: boolean },
): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const prev = state.combo;
  const safeSteps = Math.max(1, steps);
  const effectiveStat = options?.allowBlend && prev.activeStat !== null ? prev.activeStat : stat;

  if (prev.activeStat === null || prev.activeStat === effectiveStat) {
    let s = state;
    for (let i = 0; i < safeSteps; i++) {
      if (s.outcome !== 'ongoing') break;
      const nextCount = s.combo.count + 1;
      s = {
        ...s,
        combo: {
          ...s.combo,
          activeStat: effectiveStat,
          count: nextCount,
          maxStreak: Math.max(s.combo.maxStreak, nextCount),
        },
      };
      // Boss Passive: Prismatic Shift (Aether Monarch) adapts at Combo x5 in a single stat
      if (
        s.enemy.bossPassiveId === 'prismatic-adaptation' &&
        nextCount >= 5 &&
        s.enemy.bossAdaptedStat !== effectiveStat
      ) {
        s = {
          ...s,
          enemy: { ...s.enemy, bossAdaptedStat: effectiveStat },
          lastEvents: [
            ...s.lastEvents,
            { type: 'bossPassive', name: 'Prismatic Shift', detail: `Adapted to ${effectiveStat} (-45% DMG)!` },
          ],
        };
      }
      s = triggerComboMilestone(s, effectiveStat, nextCount, rng);
    }
    return s;
  }

  if (prev.count < 2) {
    let s: CombatState = {
      ...state,
      combo: {
        ...prev,
        activeStat: stat,
        count: 0,
      },
    };
    for (let i = 0; i < safeSteps; i++) {
      if (s.outcome !== 'ongoing') break;
      const nextCount = s.combo.count + 1;
      s = {
        ...s,
        combo: {
          ...s.combo,
          activeStat: stat,
          count: nextCount,
          maxStreak: Math.max(s.combo.maxStreak, nextCount),
        },
      };
      s = triggerComboMilestone(s, stat, nextCount, rng);
    }
    return s;
  }

  // CROSS COMBO (Exact x5/x10/Major Tiered Payoffs + Seamless Handoff to incoming stat at count=1)
  const passives = getEffectivePassives(state);
  const fromStat = prev.activeStat;
  const prevCount = prev.count;
  const nextCrossCount = prev.crossCount + 1;
  const baseStatVal = getEffectiveStat(state, stat);
  const ratioPerStack = stat === 'MHP' ? 0.06 : 0.24;
  const crossBurstPct =
    passives.filter((p) => p.trigger === 'onCrossComboBurst').reduce((acc, p) => acc + p.value, 0) +
    (state.sigilSynergy?.crossComboDmgPct ?? 0) +
    (state.squadResonance?.crossComboDmgPct ?? 0);
  const burstDmg = Math.max(
    6,
    Math.round(baseStatVal * ratioPerStack * prevCount * (1 + crossBurstPct / 100)),
  );
  const guardBreakThreshold = getComboMilestoneThresholds(state, fromStat).major;
  const guardBroken = prevCount >= guardBreakThreshold;
  const tierFiveReached = prevCount >= 5;
  const exactTenCross = prevCount > 0 && prevCount % 10 === 0;
  const exactFiveCross = prevCount > 0 && prevCount % 5 === 0 && !exactTenCross;
  const relicResetsSwitch = state.relicIds.some((rid) => {
    const eff = getRelicById(rid).effect;
    return eff.kind === 'onSwitchHaste' && Boolean(eff.crossResetsSwitch);
  });
  const resetSwitch = tierFiveReached || guardBroken || nextCrossCount % 2 === 0 || relicResetsSwitch;

  let enemyGuard = guardBroken ? 0 : state.enemy.guard;
  let hpDmgIntended = burstDmg;
  if (!guardBroken) {
    const absorbed = Math.min(enemyGuard, burstDmg);
    enemyGuard -= absorbed;
    hpDmgIntended = burstDmg - absorbed;
  }

  const events: CombatVisualEvent[] = [...state.lastEvents];
  let crossEnemy: EnemyCombatant = addStatus(state.enemy.statuses, getStatVulnKey(stat), guardBroken ? 3 : 2)
    ? { ...state.enemy, statuses: addStatus(state.enemy.statuses, getStatVulnKey(stat), guardBroken ? 3 : 2) }
    : state.enemy;
  if (guardBroken) {
    const stripped = { ...crossEnemy.statuses };
    delete stripped.strUp;
    delete stripped.counter;
    delete stripped.regen;
    crossEnemy = { ...crossEnemy, statuses: addStatus(stripped, 'protectPierced', 2) };
    crossEnemy = applyStatusToEnemyWithPoise(crossEnemy, 'dizzy', 2, 35, events);
  }
  const enemyStatuses = crossEnemy.statuses;

  const crossEventIdx = events.length;
  events.push({
    type: 'crossCombo',
    fromStat,
    toStat: stat,
    count: prevCount,
    damage: burstDmg,
    guardBroken,
  });

  // Clear Prismatic Adaptation on Cross-Combo!
  const clearedAdapt = state.enemy.bossPassiveId === 'prismatic-adaptation' && state.enemy.bossAdaptedStat !== null;
  if (clearedAdapt) {
    events.push({ type: 'bossPassive', name: 'Prismatic Shift Shattered', detail: 'Cross-Combo cleared stat resistance!' });
  }
  // Exact x10 Cross-Combo True Break: shatters active Boss Phase Invulnerability (e.g. Solar Aegis)!
  const shatteredInvuln = exactTenCross && (state.enemy.bossInvincibleTurns ?? 0) > 0;
  if (shatteredInvuln) {
    events.push({ type: 'bossPassive', name: 'TRUE COMBO BREAK!', detail: `Exact x${prevCount} shattered boss phase shield!` });
  } else if (exactFiveCross) {
    events.push({ type: 'comboMilestone', stat: fromStat, count: prevCount, label: `EXACT ×${prevCount} HERO HASTE!` });
  }

  const guardedCross = applyBossHpProtection(
    {
      ...crossEnemy,
      guard: enemyGuard,
      statuses: enemyStatuses,
      bossAdaptedStat: clearedAdapt ? null : crossEnemy.bossAdaptedStat,
      bossInvincibleTurns: shatteredInvuln ? 0 : crossEnemy.bossInvincibleTurns,
    },
    hpDmgIntended,
    events,
  );
  const nextEnemyAfterCross = guardedCross.enemy;
  events[crossEventIdx] = {
    type: 'crossCombo',
    fromStat,
    toStat: stat,
    count: prevCount,
    damage: burstDmg,
    guardBroken,
    enemyHpAfter: nextEnemyAfterCross.hp,
    enemyGuardAfter: nextEnemyAfterCross.guard,
  };

  const crossApBonus =
    passives.filter((p) => p.trigger === 'onCrossComboAp').reduce((acc, p) => acc + p.value, 0) +
    (state.enemy.bossPassiveId === 'permafrost-lock' ? 1 : 0);
  const crossHasteBonus = passives
    .filter((p) => p.trigger === 'onCrossComboHaste')
    .reduce((acc, p) => acc + p.value, 0);
  const crossGuardPassive = passives
    .filter((p) => p.trigger === 'onCrossComboGuard')
    .reduce((acc, p) => acc + p.value, 0);
  const tierFiveGuard = tierFiveReached ? Math.max(10, Math.round(state.playerMaxHp * 0.14)) : 0;
  const totalCrossGuard = scalePlayerGuardGain(state, crossGuardPassive + tierFiveGuard);

  if (totalCrossGuard > 0) {
    events.push({ type: 'playerGuard', amount: totalCrossGuard });
  }

  let outcome: CombatState['outcome'] = state.outcome;
  if (nextEnemyAfterCross.hp <= 0) {
    outcome = 'victory';
    events.push({ type: 'victory' });
  }

  // Only Major+ Guard Break refunds +1 base AP (prevents infinite Cross-Combo AP flood)
  const baseApRefund = guardBroken ? 1 : 0;
  // Base Cross-Combo grants -1 CD (-2 CD at x5+, -3 CD at Exact x10 True Break); Exact x5 drops highest CD by 1 extra
  const totalHaste = (tierFiveReached ? 2 : 1) + (exactTenCross ? 1 : 0) + crossHasteBonus;
  let nextSkills = totalHaste > 0 ? reduceSkillCooldowns(state.skills, totalHaste) : state.skills;
  if (exactFiveCross) {
    let bestIdx = -1;
    let bestCd = 0;
    nextSkills.forEach((sk, idx) => {
      if (sk.currentCooldown > bestCd) {
        bestCd = sk.currentCooldown;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0) {
      nextSkills = nextSkills.map((sk, idx) =>
        idx === bestIdx ? { ...sk, currentCooldown: Math.max(0, sk.currentCooldown - 1) } : sk,
      );
    }
  }

  const crossActionBuff = state.squadResonance?.crossComboActionBuff ?? 0;
  const nextPlayerStatusesAfterCross =
    crossActionBuff > 0
      ? addStatus(state.playerStatuses, getStatActionBuffKey(stat), crossActionBuff)
      : state.playerStatuses;

  let afterCross = grantBonusAp(
    {
      ...state,
      playerGuard: state.playerGuard + totalCrossGuard,
      playerStatuses: nextPlayerStatusesAfterCross,
      switchCost: resetSwitch ? 0 : state.switchCost,
      skills: nextSkills,
      combo: {
        activeStat: stat,
        count: 1,
        crossCount: nextCrossCount,
        maxStreak: Math.max(prev.maxStreak, prevCount),
      },
      enemy: nextEnemyAfterCross,
      outcome,
      lastEvents: events,
    },
    baseApRefund + crossApBonus,
  );
  if (guardedCross.triggeredPhasePct && afterCross.outcome === 'ongoing') {
    afterCross = executeBossPhaseBreakAttack(afterCross, guardedCross.triggeredPhasePct, events);
    afterCross = { ...afterCross, lastEvents: events };
  }
  return afterCross;
}

export function createCombatState(params: CreateCombatParams): CombatState {
  const chapterId = params.chapterId ?? 'ruins';
  const mod = getChapterModifier(chapterId);
  const gearModifiers = params.equippedGear
    ? buildAllEquipmentModifiers(params.equippedGear, {
        floor: params.floor,
        difficulty: params.difficulty ?? 'normal',
      })
    : [];
  const sigilSynergy = params.equippedGear ? computeGearSigilEffects(params.equippedGear) : undefined;
  const squadResonance = computeSquadResonance(params.slots.map((s) => s.chibiId));
  const runStatBonusPct = params.runStatBonusPct ?? 0;
  const runBonusMaxHp = params.runBonusMaxHp ?? 0;
  const stats = computeTeamStats(
    params.slots,
    0,
    params.runLevel,
    params.relicIds,
    chapterId,
    gearModifiers,
    runStatBonusPct,
    runBonusMaxHp,
  );
  const passives = getEffectivePassives({ slots: params.slots, activeSlotIndex: 0 });

  const activePacts = [...(params.activePacts ?? [])];
  const activeAnomalies = [...(params.activeAnomalies ?? [])];
  const activeCurses = [...(params.activeCurses ?? [])];
  const activeBlessings = [...(params.activeBlessings ?? [])];

  const ascMods = (params.ascensionModifiers ?? []).map((id) => getAscensionModifierById(id));
  let maxAp =
    3 +
    (mod.startAp ?? 0) +
    ascMods.reduce((acc, m) => acc + (m.playerBonusAp ?? 0), 0) +
    (activeBlessings.includes('vanguard-vigor') ? 1 : 0);
  let startGuard = mod.startGuard
    ? Math.max(mod.startGuard, Math.round(stats.maxHp * (mod.startGuard / 120)))
    : 0;
  if (activeBlessings.includes('aegis-shield')) {
    startGuard += Math.round(stats.maxHp * 0.25);
  }
  let startCounter = 0;
  const secondChanceCharges = getSlotSecondChanceCapacity(params.slots, 0);

  for (const p of passives) {
    if (p.trigger === 'combatStartAp') maxAp += p.value;
    if (p.trigger === 'combatStartGuard') startGuard += p.value;
    if (p.trigger === 'counterThorns') startCounter += p.value;
  }

  for (const rid of params.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'bonusStartAp') maxAp += relic.effect.amount;
    if (relic.effect.kind === 'bonusStartGuard') {
      startGuard += resolveRelicGuardValue(stats.maxHp, relic.effect.amount, relic.effect.guardPct);
    }
    if (relic.effect.kind === 'bonusMhpAndGuard') {
      startGuard += resolveRelicGuardValue(stats.maxHp, relic.effect.startGuard, relic.effect.guardPct);
    }
    if (relic.effect.kind === 'turnStartGuard') {
      startGuard += resolveRelicGuardValue(stats.maxHp, relic.effect.amount, relic.effect.guardPct);
    }
  }
  if (sigilSynergy?.turnStartGuardPct && sigilSynergy.turnStartGuardPct > 0) {
    startGuard += Math.max(12, Math.round((stats.maxHp * sigilSynergy.turnStartGuardPct) / 100));
  }
  if (squadResonance.traitResonance?.startGuardPct && squadResonance.traitResonance.startGuardPct > 0) {
    startGuard += Math.max(10, Math.round((stats.maxHp * squadResonance.traitResonance.startGuardPct) / 100));
  }
  if (activeCurses.includes('cracked-aegis') && startGuard > 0) {
    startGuard = Math.max(1, Math.round(startGuard * 0.8));
  }

  const combatSkills: CombatSkillSlot[] =
    params.skills && params.skills.length > 0
      ? params.skills.map((sk) => ({ ...sk, currentCooldown: 0 }))
      : STARTER_SKILL_IDS.map((skillId) => ({
          skillId,
          level: 1,
          currentCooldown: 0,
          runBonusPct: 0,
        }));

  const clampedHp = Math.min(stats.maxHp, Math.max(1, params.currentHp));
  let initialStatuses: StatusMap = startCounter > 0 ? { counter: startCounter } : {};
  if (activeCurses.includes('static-bleed')) {
    initialStatuses = addStatus(initialStatuses, 'bleed', 2);
  }
  if (activeBlessings.includes('vanguard-vigor')) {
    initialStatuses = addStatus(initialStatuses, 'regen', 2);
  }
  const activeStartStat = getChibiById(params.slots[0].chibiId).archetype;
  for (const rid of params.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'buffMastery' && relic.effect.startActionBuffs > 0) {
      const gainBonus = getBuffGainBonus({ relicIds: params.relicIds }, passives);
      initialStatuses = addStatus(
        initialStatuses,
        getStatActionBuffKey(activeStartStat),
        relic.effect.startActionBuffs + gainBonus,
      );
    }
  }
  if (sigilSynergy?.startAgiActionBuffs && sigilSynergy.startAgiActionBuffs > 0) {
    initialStatuses = addStatus(initialStatuses, getStatActionBuffKey('AGI'), sigilSynergy.startAgiActionBuffs);
  }
  for (const [arch, amt] of Object.entries(squadResonance.startActionBuffs) as [StatArchetype, number | undefined][]) {
    if (amt && amt > 0) {
      initialStatuses = addStatus(initialStatuses, getStatActionBuffKey(arch), amt);
    }
  }
  if (squadResonance.traitResonance?.startActionBuff) {
    const ab = squadResonance.traitResonance.startActionBuff;
    initialStatuses = addStatus(initialStatuses, getStatActionBuffKey(ab.stat), ab.amount);
  }

  const enemy = createEnemy(
    params.floor,
    params.enemyChibiId,
    params.isBoss,
    params.isElite,
    chapterId,
    params.ascensionModifiers ?? [],
    params.difficulty ?? 'normal',
    {
      activePacts,
      activeAnomalies,
      isMimic: params.isMimic,
      isAmbush: params.isAmbush,
      rng: params.rng,
    },
  );
  let startSwitchCost =
    (activeCurses.includes('tag-lag') ? 1 : 0) + (activePacts.includes('relay-desync') ? 1 : 0);
  if (enemy.eliteTraitId === 'tempo-drain') {
    startSwitchCost += 1;
    initialStatuses = addStatus(initialStatuses, 'chill', 1);
  }
  if (sigilSynergy?.freeFirstSwitchPerTurn) {
    startSwitchCost = 0;
  }
  let turn1EnemyStatuses = applyTurnStartSigils(enemy.statuses, passives, params.relicIds, sigilSynergy);
  if (activeBlessings.includes('sigil-echo')) {
    turn1EnemyStatuses = plantEnemySigil(turn1EnemyStatuses, activeStartStat, 2);
  }
  if (squadResonance.traitResonance?.startSigil) {
    const sg = squadResonance.traitResonance.startSigil;
    turn1EnemyStatuses = plantEnemySigil(turn1EnemyStatuses, sg.stat, sg.amount);
  }

  const initialCombat: CombatState = {
    floor: params.floor,
    chapterId,
    turn: 1,
    actionSeq: 0,
    slots: params.slots,
    activeSlotIndex: 0,
    runLevel: params.runLevel,
    playerHp: clampedHp,
    playerMaxHp: stats.maxHp,
    playerGuard: startGuard,
    playerStatuses: initialStatuses,
    secondChanceCharges,
    secondChanceUsed: {},
    stats,
    gearModifiers,
    sigilSynergy,
    squadResonance,
    runStatBonusPct,
    runBonusMaxHp,
    ap: Math.min(MAX_COMBAT_AP, maxAp),
    maxAp,
    bonusApGainedThisTurn: 0,
    switchCost: startSwitchCost,
    combo: squadResonance.startCombo
      ? {
          activeStat: squadResonance.startCombo.stat,
          count: squadResonance.startCombo.stacks,
          crossCount: 0,
          maxStreak: squadResonance.startCombo.stacks,
        }
      : {
          activeStat: null,
          count: 0,
          crossCount: 0,
          maxStreak: 0,
        },
    sigils: createEmptySigils(),
    skills: combatSkills,
    relicIds: [...params.relicIds],
    difficulty: params.difficulty ?? 'normal',
    ascensionModifiers: [...(params.ascensionModifiers ?? [])],
    activePacts,
    activeAnomalies,
    activeCurses,
    activeBlessings,
    playerActionsThisTurn: 0,
    skillCastsThisBattle: {},
    enemy: {
      ...enemy,
      statuses: turn1EnemyStatuses,
    },
    outcome: 'ongoing',
    lastEvents: [],
  };
  const afterOpener = applyFirstStrikeOpeners(initialCombat, params.rng ?? Math.random);
  if (afterOpener.enemy.eliteTraitId === 'slot-jammer' && afterOpener.skills.length > 1 && afterOpener.outcome === 'ongoing') {
    const jamIdx = params.floor % afterOpener.skills.length;
    return {
      ...afterOpener,
      skills: applySlotJamToSkills(afterOpener.skills, jamIdx),
    };
  }
  return afterOpener;
}

/**
 * Shared skill-execution pipeline used by castEquippedSkill, First Strike (T1), and Auto-Relay (on Switch).
 */
function executeSkillSlotEffect(
  state: CombatState,
  slot: CombatSkillSlot,
  skillIndex: number,
  apSpent: number,
  powerScale: number,
  rng: () => number,
): CombatState {
  const def = getSkillById(slot.skillId);
  let next = state;
  const passivesBeforeCast = getEffectivePassives(next);
  const hasBlend =
    Boolean(def.comboBlend) ||
    passivesBeforeCast.some((p) => p.trigger === 'comboBlend') ||
    hasRelicComboBlend(next.relicIds);
  const runComboBonus =
    (hasBlessing(next, 'combo-catalyst') ? 1 : 0) + (hasAnomaly(next, 'resonance-surge') ? 1 : 0);
  const crimsonExtraCombo =
    def.archetype === 'STR' &&
    (next.sigilSynergy?.strExtraComboPerTurn ?? 0) > 0 &&
    next.crimsonGearExtraComboUsedTurn !== next.turn
      ? (next.sigilSynergy?.strExtraComboPerTurn ?? 0)
      : 0;
  if (crimsonExtraCombo > 0) {
    next = { ...next, crimsonGearExtraComboUsedTurn: next.turn };
  }
  const comboSteps =
    countSkillComboSteps(def.id, next.relicIds, passivesBeforeCast, slot.mod) +
    (def.archetype !== 'SKILL' ? runComboBonus + crimsonExtraCombo : 0);
  if (def.archetype === 'SKILL' && def.comboBlend && next.combo.activeStat) {
    next = advanceCombo(next, next.combo.activeStat, rng, comboSteps, { allowBlend: true });
  } else if (def.archetype !== 'SKILL') {
    next = advanceCombo(next, def.archetype, rng, comboSteps, {
      allowBlend: hasBlend,
    });
  }

  const passives = getEffectivePassives(next);
  const castCount = next.skillCastsThisBattle?.[skillIndex] ?? 0;
  const powerMult =
    getSkillPowerMultiplier(slot.level, slot.runBonusPct, slot.mod, castCount) *
    getComboPowerMultiplier(next.combo, passives, next.relicIds) *
    powerScale;

  if (next.outcome === 'ongoing') {
    next = applyEffects(next, def.effects, powerMult, rng, def.id, skillIndex, apSpent);
  }

  // Sigil Weaver passive plants +1 matching Sigil AFTER hitting
  const extraSigil = passives
    .filter((p) => p.trigger === 'bonusSigilGain')
    .reduce((acc, p) => acc + p.value, 0);
  if (extraSigil > 0 && next.outcome === 'ongoing') {
    const activeStat = getChibiById(next.slots[next.activeSlotIndex].chibiId).archetype;
    next = {
      ...next,
      enemy: { ...next.enemy, statuses: plantEnemySigil(next.enemy.statuses, activeStat, extraSigil) },
    };
  }

  return {
    ...next,
    skillCastsThisBattle: {
      ...(next.skillCastsThisBattle ?? {}),
      [skillIndex]: castCount + 1,
    },
  };
}

/** Triggers any Turn-1 First Strike modded skills automatically on combat start. */
function applyFirstStrikeOpeners(state: CombatState, rng: () => number): CombatState {
  let next = state;
  for (let i = 0; i < next.skills.length; i++) {
    if (next.outcome !== 'ongoing') break;
    const sk = next.skills[i];
    if (sk.mod === 'firstStrike') {
      next = executeSkillSlotEffect(next, sk, i, 0, 0.65, rng);
    }
  }
  return next;
}

function triggerEndOfActionPassives(state: CombatState, rng: () => number): CombatState {
  if (state.outcome !== 'ongoing') return state;
  let next = state;
  const passives = getEffectivePassives(next);
  const activeArchetype = getChibiById(next.slots[next.activeSlotIndex].chibiId).archetype;

  for (const p of passives) {
    if (next.outcome !== 'ongoing') break;
    if (p.trigger === 'eoaDamage') {
      const statForEoA: StatArchetype = p.archetype ?? (activeArchetype === 'MHP' ? 'STR' : activeArchetype);
      next = advanceCombo(next, statForEoA, rng, 1, { resetOnCross: true });
      if (next.outcome !== 'ongoing') break;
      next = applyEffects(
        next,
        [{ kind: 'damage', stat: statForEoA, ratio: p.value / 100 }],
        getComboPowerMultiplier(next.combo, passives),
        rng,
      );
    } else if (p.trigger === 'eoaBarrage') {
      const statForEoA: StatArchetype = p.archetype ?? 'AGI';
      next = advanceCombo(next, statForEoA, rng, 3, { resetOnCross: true });
      if (next.outcome !== 'ongoing') break;
      next = applyEffects(
        next,
        [{ kind: 'damage', stat: statForEoA, ratio: p.value / 100, hits: 3 }],
        getComboPowerMultiplier(next.combo, passives),
        rng,
      );
    } else if (p.trigger === 'eoaGuard') {
      const gVal = scalePlayerGuardGain(next, Math.max(3, Math.round((next.playerMaxHp * p.value) / 100)));
      next = {
        ...next,
        playerGuard: next.playerGuard + gVal,
        lastEvents: [...next.lastEvents, { type: 'playerGuard', amount: gVal }],
      };
    } else if (p.trigger === 'eoaHeal') {
      const healStat: StatArchetype = p.archetype ?? 'INT';
      const baseHeal = getEffectiveStat(next, healStat) * (p.value / 100);
      next = resolvePlayerHeal(next, baseHeal, { stat: healStat });
    }
  }
  return next;
}

function recordPlayerActionAndTax(state: CombatState): CombatState {
  const count = (state.playerActionsThisTurn ?? 0) + 1;
  let next: CombatState = { ...state, playerActionsThisTurn: count };
  if (next.outcome !== 'ongoing' || next.enemy.hp <= 0) return next;
  const isTemporalTax = next.enemy.bossPassiveId === 'temporal-tax';
  const isSingTax = getActiveSingularityLaw(next.enemy)?.id === 'tax';
  if ((isTemporalTax || isSingTax) && count >= 5) {
    const guardGain = Math.max(8, Math.round(next.enemy.atk * (isTemporalTax ? 0.45 : 0.35)));
    next = {
      ...next,
      enemy: {
        ...next.enemy,
        guard: next.enemy.guard + guardGain,
        statuses: isTemporalTax ? addStatus(next.enemy.statuses, 'strUp', 1) : next.enemy.statuses,
      },
      lastEvents: [
        ...next.lastEvents,
        {
          type: 'bossPassive',
          name: isTemporalTax ? 'Temporal Tax' : 'Event Horizon: Law IV',
          detail: `Action #${count} taxed → Boss +${guardGain} GRD${isTemporalTax ? ' & STR+' : ''}`,
        },
      ],
    };
  }
  return next;
}

export function castEquippedSkill(
  state: CombatState,
  skillIndex: number,
  rng: () => number = Math.random,
): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const slot = state.skills[skillIndex];
  if (!slot || slot.currentCooldown > 0 || (slot.lockedTurns ?? 0) > 0) return state;

  const def = getSkillById(slot.skillId);
  const effectiveApCost = getEffectiveSkillApCost(state, def.apCost, slot);
  if (state.ap < effectiveApCost) return state;

  const apSpent = def.consumeAllAp ? Math.max(effectiveApCost, state.ap) : effectiveApCost;
  let next: CombatState = {
    ...state,
    ap: state.ap - apSpent,
    lastEvents: [],
  };

  next = executeSkillSlotEffect(next, slot, skillIndex, apSpent, 1, rng);

  next = triggerEndOfActionPassives(next, rng);
  next = recordPlayerActionAndTax(next);

  // Set effective cooldown (respecting in-run Cooldown Forge reduction, Chrono 6pc & Chrono Flow Sector Rule Turn-1 Haste)
  const rawEffectiveCd = getEffectiveSkillCooldown(def.cooldown, slot);
  const turn1Haste =
    next.turn === 1
      ? (next.sigilSynergy?.turn1CdHaste ?? 0) + (hasAnomaly(next, 'chrono-flow') ? 1 : 0)
      : 0;
  const effectiveCd = rawEffectiveCd > 1 && turn1Haste > 0 ? Math.max(1, rawEffectiveCd - turn1Haste) : rawEffectiveCd;
  const nextSkills = next.skills.map((sk, idx) =>
    idx === skillIndex ? { ...sk, currentCooldown: effectiveCd } : sk,
  );
  return { ...next, skills: nextSkills };
}

export function useBasicAttack(
  state: CombatState,
  rng: () => number = Math.random,
): CombatState {
  if (state.outcome !== 'ongoing') return state;
  if (state.ap < 1) return state;

  const activeDef = getChibiById(state.slots[state.activeSlotIndex].chibiId);
  const stat = activeDef.archetype;
  const ratio = stat === 'MHP' ? 0.16 : 0.95;

  let next: CombatState = {
    ...state,
    ap: state.ap - 1,
    lastEvents: [],
  };

  const basicComboBonus =
    (hasBlessing(next, 'combo-catalyst') ? 1 : 0) + (hasAnomaly(next, 'resonance-surge') ? 1 : 0);
  next = advanceCombo(next, stat, rng, 1 + basicComboBonus);

  const passives = getEffectivePassives(next);
  const powerMult = getComboPowerMultiplier(next.combo, passives, next.relicIds);

  if (next.outcome === 'ongoing') {
    next = applyEffects(next, [{ kind: 'damage', stat, ratio }], powerMult, rng, 'basic-attack');
  }

  const extraSigil = passives
    .filter((p) => p.trigger === 'bonusSigilGain')
    .reduce((acc, p) => acc + p.value, 0);
  if (extraSigil > 0 && next.outcome === 'ongoing') {
    next = {
      ...next,
      enemy: { ...next.enemy, statuses: plantEnemySigil(next.enemy.statuses, stat, extraSigil) },
    };
  }

  next = triggerEndOfActionPassives(next, rng);
  next = recordPlayerActionAndTax(next);
  return next;
}

export function switchActiveChibi(
  state: CombatState,
  targetSlotIndex: 0 | 1 | 2,
  rng: () => number = Math.random,
): CombatState {
  if (state.outcome !== 'ongoing') return state;
  if (targetSlotIndex === state.activeSlotIndex) return state;
  if (state.ap < state.switchCost) return state;

  const fromId = state.slots[state.activeSlotIndex].chibiId;
  const targetSlot = state.slots[targetSlotIndex];
  const targetDef = getChibiById(targetSlot.chibiId);
  const switchAbility = getSwitchAbilityById(targetDef.switchAbilityId);

  const nextStats = computeTeamStats(
    state.slots,
    targetSlotIndex,
    state.runLevel,
    state.relicIds,
    state.chapterId,
    state.gearModifiers,
    state.runStatBonusPct,
    state.runBonusMaxHp ?? 0,
  );
  const apSpent = state.switchCost;
  const isFirstSwitch = state.switchCost === 0;
  const nextMaxHp = nextStats.maxHp;
  const nextHp =
    nextMaxHp === state.playerMaxHp
      ? state.playerHp
      : Math.max(1, Math.min(nextMaxHp, Math.round((state.playerHp / Math.max(1, state.playerMaxHp)) * nextMaxHp)));

  const slotSecondChanceCap = getSlotSecondChanceCapacity(state.slots, targetSlotIndex);
  const slotSecondChanceUsed = state.secondChanceUsed?.[targetSlotIndex] ?? 0;

  const permafrostActive = state.enemy.bossPassiveId === 'permafrost-lock';
  let next: CombatState = {
    ...state,
    activeSlotIndex: targetSlotIndex,
    playerHp: nextHp,
    playerMaxHp: nextMaxHp,
    playerStatuses: permafrostActive ? addStatus(state.playerStatuses, 'chill', 1) : state.playerStatuses,
    secondChanceCharges: Math.max(0, slotSecondChanceCap - slotSecondChanceUsed),
    stats: nextStats,
    ap: state.ap - apSpent,
    switchCost: state.switchCost + (permafrostActive ? 2 : 1),
    lastEvents: [
      { type: 'switchChibi', fromId, toId: targetSlot.chibiId, slotIndex: targetSlotIndex, apSpent },
      ...(permafrostActive
        ? [{ type: 'bossPassive' as const, name: 'Permafrost Lock', detail: 'Switch AP +2 & Chill 1' }]
        : []),
    ],
  };

  const passives = getEffectivePassives(next);
  const baseSwitchCombo = Math.max(1, switchAbility.comboGain ?? 1);
  const extraSwitchCombo =
    passives.filter((p) => p.trigger === 'onSwitchCombo').reduce((acc, p) => acc + p.value, 0) +
    next.relicIds.reduce((acc, rid) => {
      const eff = getRelicById(rid).effect;
      return eff.kind === 'onSwitchGuard' && eff.extraSwitchCombo ? acc + eff.extraSwitchCombo : acc;
    }, 0) +
    (hasBlessing(next, 'combo-catalyst') ? 1 : 0) +
    (hasAnomaly(next, 'resonance-surge') ? 1 : 0);
  // Advance Combo / Cross-Combo FIRST so the incoming Switch Ability benefits from Cross-Combo Guard Break & Stat Vuln!
  if (next.outcome === 'ongoing') {
    next = advanceCombo(next, targetDef.archetype, rng, baseSwitchCombo + extraSwitchCombo);
  }

  if (next.outcome === 'ongoing') {
    const switchMult =
      (1 + (Math.max(1, targetSlot.stars) - 1) * 0.15) *
      getComboPowerMultiplier(next.combo, passives, next.relicIds);
    next = applyEffects(next, switchAbility.effects, switchMult, rng);
  }

  for (const p of passives) {
    if (next.outcome !== 'ongoing') break;
    if (p.trigger === 'onSwitchGuard') {
      const guardGain = scalePlayerGuardGain(next, Math.max(18, Math.round((next.playerMaxHp * p.value) / 100)));
      next = {
        ...next,
        playerGuard: next.playerGuard + guardGain,
        lastEvents: [...next.lastEvents, { type: 'playerGuard', amount: guardGain }],
      };
    } else if (p.trigger === 'onSwitchDamage') {
      const isOmni = passives.some((ps) => ps.trigger === 'omniShatter');
      const consumed = consumeEnemySigils(next.enemy.statuses, targetDef.archetype, isOmni);
      const detonatedStacks = consumed.stacks;
      const sigilBoost = 1 + (detonatedStacks * SIGIL_BOOST_PER_STACK_PCT) / 100;
      const statVal = getEffectiveStat(next, targetDef.archetype);
      const rawSwitchDmg = Math.max(
        16,
        Math.round(statVal * (targetDef.archetype === 'MHP' ? (p.value / 100) * 0.2 : p.value / 100)),
      );
      const scaledSwitchDmg = Math.round(
        rawSwitchDmg * sigilBoost * getComboPowerMultiplier(next.combo, passives, next.relicIds),
      );
      const swEvents = [...next.lastEvents];
      const swRes = applyBossHpProtection({ ...next.enemy, statuses: consumed.nextStatuses }, scaledSwitchDmg, swEvents);
      swEvents.push({
        type: 'playerAttack',
        chibiId: targetSlot.chibiId,
        damage: swRes.actualHpLoss,
        pierced: true,
        enemyHpAfter: swRes.enemy.hp,
        enemyGuardAfter: swRes.enemy.guard,
      });
      next = {
        ...next,
        enemy: swRes.enemy,
        lastEvents: swEvents,
      };
      if (detonatedStacks > 0 && next.enemy.hp > 0) {
        const ampMult = getSigilBurstAmpMult(next, passives);
        const burstBase = getEffectiveStat(next, targetDef.archetype);
        const burstRatio = targetDef.archetype === 'MHP' ? 0.04 : 0.2;
        const burstDmg = Math.max(1, Math.round(burstBase * burstRatio * detonatedStacks * ampMult));
        const bEvents = [...next.lastEvents];
        const bRes = applyBossHpProtection(next.enemy, burstDmg, bEvents);
        bEvents.push({
          type: 'sigilShatter',
          stat: targetDef.archetype,
          stacks: detonatedStacks,
          bonusPct: detonatedStacks * SIGIL_BOOST_PER_STACK_PCT,
          damage: bRes.actualHpLoss,
          maxOverbreak: detonatedStacks >= 5,
        });
        next = {
          ...next,
          enemy: bRes.enemy,
          lastEvents: bEvents,
        };
      }
      if (next.enemy.hp <= 0) {
        next = { ...next, outcome: 'victory', lastEvents: [...next.lastEvents, { type: 'victory' }] };
      }
    } else if (p.trigger === 'onSwitchAp' && isFirstSwitch) {
      next = grantBonusAp(next, p.value);
    } else if (p.trigger === 'onSwitchHaste') {
      next = { ...next, skills: reduceSkillCooldowns(next.skills, p.value) };
    } else if (p.trigger === 'onSwitchPlantSigil') {
      next = {
        ...next,
        enemy: {
          ...next.enemy,
          statuses: plantEnemySigil(next.enemy.statuses, p.archetype ?? targetDef.archetype, p.value),
        },
      };
    } else if (p.trigger === 'onSwitchActionBuff') {
      next = {
        ...next,
        playerStatuses: addPlayerBuffStatus(next, getStatActionBuffKey(targetDef.archetype), p.value),
      };
      next = {
        ...next,
        playerStatuses: addPlayerBuffStatus(next, getStatNormalBuffKey(targetDef.archetype), 1),
      };
    }
  }

  for (const rid of next.relicIds) {
    if (next.outcome !== 'ongoing') break;
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'onSwitchGuard') {
      const guardGain = scalePlayerGuardGain(
        next,
        resolveRelicGuardValue(next.playerMaxHp, relic.effect.amount, relic.effect.guardPct),
      );
      next = {
        ...next,
        playerGuard: next.playerGuard + guardGain,
        lastEvents: [...next.lastEvents, { type: 'playerGuard', amount: guardGain }],
      };
    } else if (relic.effect.kind === 'onSwitchHaste') {
      next = { ...next, skills: reduceSkillCooldowns(next.skills, relic.effect.amount) };
    } else if (relic.effect.kind === 'sigilMastery' && relic.effect.onSwitchAmount > 0) {
      next = {
        ...next,
        enemy: {
          ...next.enemy,
          statuses: plantEnemySigil(next.enemy.statuses, targetDef.archetype, relic.effect.onSwitchAmount),
        },
      };
    }
  }

  const prismSwitchSigil = next.squadResonance?.traitResonance?.onSwitchSigil ?? 0;
  if (next.outcome === 'ongoing' && prismSwitchSigil > 0) {
    next = {
      ...next,
      enemy: {
        ...next.enemy,
        statuses: plantEnemySigil(next.enemy.statuses, targetDef.archetype, prismSwitchSigil),
      },
    };
  }

  if (next.outcome === 'ongoing' && next.sigilSynergy?.onSwitch) {
    let sygStatuses = next.enemy.statuses;
    for (const [stat, count] of Object.entries(next.sigilSynergy.onSwitch) as [StatArchetype, number | undefined][]) {
      if (count && count > 0) {
        sygStatuses = plantEnemySigil(sygStatuses, stat, count);
      }
    }
    next = { ...next, enemy: { ...next.enemy, statuses: sygStatuses } };
  }

  // Auto-Relay: ready skills infused with autoRelay fire at 50% power on Switch for 0 AP!
  for (let i = 0; i < next.skills.length; i++) {
    if (next.outcome !== 'ongoing') break;
    const sk = next.skills[i];
    if (sk.mod === 'autoRelay' && sk.currentCooldown === 0 && (sk.lockedTurns ?? 0) === 0) {
      next = executeSkillSlotEffect(next, sk, i, 0, 0.5, rng);
    }
  }

  next = triggerEndOfActionPassives(next, rng);
  next = recordPlayerActionAndTax(next);

  return next;
}

/**
 * Executes End-of-Turn (EoT) passives (EoT Damage/Barrage, EoT Heal, EoT Guard, EoT Bleed/Curse).
 */
function runPlayerEotPassives(
  state: CombatState,
  rng: () => number,
  options: { includeApBarrage: boolean },
): CombatState {
  let s = state;
  const eotPassives = getEffectivePassives(s);
  for (const p of eotPassives) {
    if (s.enemy.hp <= 0 || s.outcome !== 'ongoing') break;
    if (p.trigger === 'eotDamage') {
      const eotStat: StatArchetype = p.archetype ?? 'INT';
      s = advanceCombo(s, eotStat, rng, 1, { resetOnCross: true });
      if (s.outcome === 'ongoing' && s.enemy.hp > 0) {
        s = applyEffects(
          s,
          [{ kind: 'damage', stat: eotStat, ratio: p.value / 100, pierceGuard: eotStat === 'INT' }],
          getComboPowerMultiplier(s.combo, eotPassives),
          rng,
          undefined,
          -1,
          0,
          false,
        );
      }
    } else if (options.includeApBarrage && p.trigger === 'eotApBarrage' && s.ap > 0) {
      const eotStat: StatArchetype = p.archetype ?? 'STR';
      const barrageHits = Math.min(12, s.ap * 3);
      s = advanceCombo(s, eotStat, rng, Math.min(6, barrageHits), { resetOnCross: true });
      if (s.outcome === 'ongoing' && s.enemy.hp > 0) {
        s = applyEffects(
          s,
          [{ kind: 'damage', stat: eotStat, ratio: p.value / 100, hits: barrageHits }],
          getComboPowerMultiplier(s.combo, eotPassives),
          rng,
          undefined,
          -1,
          0,
          false,
        );
      }
    } else if (p.trigger === 'eotBuffBarrage') {
      const activeBuffs = getActiveBuffStacks(s.playerStatuses);
      if (activeBuffs > 0) {
        const activeStat = getChibiById(s.slots[s.activeSlotIndex].chibiId).archetype;
        const barrageStat: StatArchetype = p.archetype ?? activeStat;
        const hits = Math.min(12, activeBuffs);
        const ratio = barrageStat === 'MHP' ? (p.value / 100) * 0.2 : p.value / 100;
        s = unleashBuffBarrageVolley(
          s,
          barrageStat,
          hits,
          ratio,
          getComboPowerMultiplier(s.combo, eotPassives),
          rng,
          { stacksLabel: activeBuffs, isOvertime: true },
        );
      }
    } else if (p.trigger === 'eotGuard') {
      const eotG = Math.max(6, Math.round((s.playerMaxHp * p.value) / 100));
      s = {
        ...s,
        playerGuard: s.playerGuard + eotG,
        lastEvents: [...s.lastEvents, { type: 'playerGuard', amount: eotG }],
      };
    } else if (p.trigger === 'eotHeal') {
      const healStat: StatArchetype = p.archetype ?? 'INT';
      const baseHeal = getEffectiveStat(s, healStat) * (p.value / 100);
      s = resolvePlayerHeal(s, baseHeal, { stat: healStat });
    } else if (p.trigger === 'eotBleed') {
      s = {
        ...s,
        enemy: { ...s.enemy, statuses: addStatus(s.enemy.statuses, 'bleed', p.value) },
      };
    } else if (p.trigger === 'eotCurse') {
      s = {
        ...s,
        enemy: { ...s.enemy, statuses: addStatus(s.enemy.statuses, 'curse', p.value) },
      };
    }
  }

  for (const rid of s.relicIds) {
    if (s.enemy.hp <= 0 || s.outcome !== 'ongoing') break;
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'eotBuffEcho') {
      const activeBuffs = getActiveBuffStacks(s.playerStatuses);
      const hits = Math.min(6, Math.floor(activeBuffs / 2));
      if (hits > 0) {
        const barrageStat = getChibiById(s.slots[s.activeSlotIndex].chibiId).archetype;
        const ratio = barrageStat === 'MHP' ? (relic.effect.dmgPct / 100) * 0.2 : relic.effect.dmgPct / 100;
        s = unleashBuffBarrageVolley(
          s,
          barrageStat,
          hits,
          ratio,
          getComboPowerMultiplier(s.combo, eotPassives),
          rng,
          { stacksLabel: activeBuffs, isOvertime: true },
        );
      }
    }
  }
  return s;
}

/**
 * Ticks all Overtime enemy debuffs (Bleed & Curse) once. Shared by End-of-Turn and Time Travel.
 */
function tickEnemyOvertimeDots(state: CombatState): CombatState {
  if (state.outcome !== 'ongoing' || state.enemy.hp <= 0) return state;
  let s = state;
  const passives = getEffectivePassives(s);
  const mod = getChapterModifier(s.chapterId ?? 'ruins');
  const bleedAmp =
    (mod.bleedBonus ?? 0) +
    s.relicIds
      .map((id) => getRelicById(id))
      .filter((r) => r.effect.kind === 'bleedAmp')
      .reduce((acc, r) => acc + (r.effect.kind === 'bleedAmp' ? r.effect.bonus : 0), 0);
  const curseAmp =
    (mod.curseBonus ?? 0) +
    s.relicIds
      .map((id) => getRelicById(id))
      .filter((r) => r.effect.kind === 'curseAmp')
      .reduce((acc, r) => acc + (r.effect.kind === 'curseAmp' ? r.effect.bonus : 0), 0);
  const bleedMasteryMult =
    1 +
    (passives.filter((p) => p.trigger === 'bleedMastery').reduce((acc, p) => acc + p.value, 0) +
      (s.sigilSynergy?.bleedDmgPct ?? 0)) /
      100;
  const curseMasteryMult =
    1 +
    (passives.filter((p) => p.trigger === 'curseMastery').reduce((acc, p) => acc + p.value, 0) +
      (s.sigilSynergy?.curseDmgPct ?? 0)) /
      100;

  const floorAmpScale = 1 + Math.max(0, s.floor - 1) * 0.12;
  const events = [...s.lastEvents];
  let nextEnemy = s.enemy;

  if ((nextEnemy.statuses.bleed ?? 0) > 0 && nextEnemy.hp > 0) {
    const bleedPerStack = Math.max(4, Math.round(getEffectiveStat(s, 'STR') * 0.22));
    const bleedDmg = Math.round(((nextEnemy.statuses.bleed ?? 0) * bleedPerStack + bleedAmp * floorAmpScale) * bleedMasteryMult);
    const res = applyBossHpProtection(nextEnemy, bleedDmg, events);
    nextEnemy = res.enemy;
    events.push({
      type: 'statusTick',
      target: 'enemy',
      status: 'bleed',
      amount: res.actualHpLoss,
      enemyHpAfter: nextEnemy.hp,
      enemyGuardAfter: nextEnemy.guard,
    });
  }

  if (nextEnemy.hp > 0 && (nextEnemy.statuses.curse ?? 0) > 0) {
    const cursePerStack = Math.max(5, Math.round(getEffectiveStat(s, 'INT') * 0.26));
    const curseDmg = Math.round(((nextEnemy.statuses.curse ?? 0) * cursePerStack + curseAmp * floorAmpScale) * curseMasteryMult);
    const res = applyBossHpProtection(nextEnemy, curseDmg, events);
    nextEnemy = res.enemy;
    events.push({
      type: 'statusTick',
      target: 'enemy',
      status: 'curse',
      amount: res.actualHpLoss,
      enemyHpAfter: nextEnemy.hp,
      enemyGuardAfter: nextEnemy.guard,
    });
  }

  const victory = nextEnemy.hp <= 0;
  if (victory) {
    events.push({ type: 'victory' });
  }
  return {
    ...s,
    enemy: nextEnemy,
    outcome: victory ? 'victory' : s.outcome,
    lastEvents: events,
  };
}

function computeRegenTurnHeal(state: CombatState, statusesForRegen: StatusMap): number {
  const mod = getChapterModifier(state.chapterId ?? 'ruins');
  const passives = getEffectivePassives(state);
  const regenPerStack = Math.max(5, Math.round(state.playerMaxHp * 0.03));
  const chapterRegen = mod.turnRegen ? Math.max(mod.turnRegen, Math.round(state.playerMaxHp * 0.035)) : 0;
  let turnHeal = (statusesForRegen.regen ?? 0) * regenPerStack + chapterRegen;
  for (const p of passives) {
    if (p.trigger === 'turnStartRegen') turnHeal += p.value;
  }
  return turnHeal;
}

/**
 * Time Travel: consumes spent AP to fast-forward `cycles` skipped turns.
 * Each skipped cycle runs EoT passives, Enemy Bleed/Curse overtime, Player Regen/Overheal
 * (feeding Offensive & Protective Heal), turn-start Sigils/Guard, and -1 skill CD without enemy attacks.
 */
function runTimeTravel(
  state: CombatState,
  spentAp: number,
  bonusCycles: number,
  maxCycles: number,
  sourceSkillIndex: number,
  rng: () => number,
): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const rawCycles = Math.max(1, Math.min(maxCycles, Math.max(1, spentAp) + bonusCycles));
  const temporalCapped = state.enemy.bossPassiveId === 'temporal-tax' && rawCycles > 1;
  const cycles = temporalCapped ? 1 : rawCycles;
  let s: CombatState = {
    ...state,
    lastEvents: [
      ...state.lastEvents,
      { type: 'timeTravel', cycles, spentAp },
      ...(temporalCapped
        ? [{ type: 'bossPassive' as const, name: 'Temporal Tax', detail: 'Time Travel capped to 1 cycle!' }]
        : []),
    ],
  };

  for (let i = 0; i < cycles; i++) {
    if (s.outcome !== 'ongoing' || s.enemy.hp <= 0) break;

    s = runPlayerEotPassives(s, rng, { includeApBarrage: false });
    if (s.outcome !== 'ongoing' || s.enemy.hp <= 0) break;

    s = tickEnemyOvertimeDots(s);
    if (s.outcome !== 'ongoing' || s.enemy.hp <= 0) break;

    const regenHeal = computeRegenTurnHeal(s, s.playerStatuses);
    if (regenHeal > 0) {
      s = resolvePlayerHeal(s, regenHeal, { stat: 'MHP' });
      if (s.outcome !== 'ongoing' || s.enemy.hp <= 0) break;
    }

    const passives = getEffectivePassives(s);
    const ascHaste = (s.ascensionModifiers ?? [])
      .map((id) => getAscensionModifierById(id))
      .reduce((acc, m) => acc + (m.playerTurnStartHaste ?? 0), 0);
    let extraHaste = (getChapterModifier(s.chapterId ?? 'ruins').turnHaste ?? 0) + ascHaste;
    for (const p of passives) {
      if (p.trigger === 'turnStartHaste') extraHaste += p.value;
    }

    let turnGuard = s.playerGuard;
    for (const rid of s.relicIds) {
      const relic = getRelicById(rid);
      if (relic.effect.kind === 'turnStartGuard') {
        turnGuard += scalePlayerGuardGain(
          s,
          resolveRelicGuardValue(s.playerMaxHp, relic.effect.amount, relic.effect.guardPct),
        );
      }
    }

    const decayedEnemyStatuses = decayStatuses(s.enemy.statuses);
    const decayedPlayerStatuses = decayStatuses(s.playerStatuses);
    const nextEnemyStatuses = applyTurnStartSigils(decayedEnemyStatuses, passives, s.relicIds, s.sigilSynergy);

    s = {
      ...s,
      turn: s.turn + 1,
      playerGuard: turnGuard,
      playerStatuses: decayedPlayerStatuses,
      skills: reduceSkillCooldowns(s.skills, 1 + extraHaste, sourceSkillIndex),
      enemy: {
        ...s.enemy,
        statuses: nextEnemyStatuses,
      },
    };
  }

  return s;
}

export function endPlayerTurn(
  state: CombatState,
  rng: () => number = Math.random,
): CombatState {
  if (state.outcome !== 'ongoing') return state;

  const events: CombatVisualEvent[] = [];
  let s: CombatState = {
    ...state,
    lastEvents: [],
  };

  // 0. End-of-Turn (EoT) Passives (active Chibi only; EoT damage feeds into Combo / Cross-Combo!)
  s = runPlayerEotPassives(s, rng, { includeApBarrage: true });
  events.push(...s.lastEvents);
  s = { ...s, lastEvents: [] };

  if (s.enemy.hp <= 0 || s.outcome === 'victory') {
    if (!events.some((e) => e.type === 'victory')) {
      events.push({ type: 'victory' });
    }
    return { ...s, outcome: 'victory', lastEvents: events };
  }

  // 1. Enemy DoT ticks (Bleed & Curse overtime)
  s = tickEnemyOvertimeDots(s);
  events.push(...s.lastEvents);
  s = { ...s, lastEvents: [] };

  if (s.enemy.hp <= 0 || s.outcome === 'victory') {
    return { ...s, outcome: 'victory', lastEvents: events };
  }

  // 2. Enemy executes telegraphed intent (or skips full turn if Poise-Broken Stunned!)
  const eotPassives = getEffectivePassives(s);
  const mod = getChapterModifier(s.chapterId ?? 'ruins');
  const intent = s.enemy.intent;
  const bossStunnedThisTurn = s.enemy.isBoss && (s.enemy.bossStunnedTurns ?? 0) > 0;
  let nextBossStunned = 0;
  let nextBossCcImmune =
    s.enemy.isBoss && !bossStunnedThisTurn ? Math.max(0, (s.enemy.bossCcImmuneTurns ?? 0) - 1) : 0;
  let enemyGuard = Math.floor(s.enemy.guard * 0.5) + (bossStunnedThisTurn ? 0 : intent.guard);
  let enemyStatuses = s.enemy.statuses;
  let playerHp = s.playerHp;
  let playerGuard = s.playerGuard;
  let playerStatuses = s.playerStatuses;
  let lastDamageSource = s.lastDamageSource;
  let secondChanceCharges = s.secondChanceCharges ?? 0;
  let secondChanceUsed: Partial<Record<0 | 1 | 2, number>> = { ...(s.secondChanceUsed ?? {}) };
  const protectCounterPct = eotPassives
    .filter((p) => p.trigger === 'protectCounter')
    .reduce((acc, p) => acc + p.value, 0);

  if (bossStunnedThisTurn) {
    nextBossCcImmune = 2;
    const clearedCc = { ...enemyStatuses };
    delete clearedCc.dizzy;
    delete clearedCc.blind;
    enemyStatuses = clearedCc;
    events.push({
      type: 'bossPassive',
      name: 'STUNNED!',
      detail: 'Poise Break skipped Boss turn (+2T CC Immune next)!',
    });
  } else {
    if (intent.kind === 'charge' || intent.kind === 'guard') {
      if (intent.status && intent.statusStacks) {
        enemyStatuses = addStatus(enemyStatuses, intent.status, intent.statusStacks);
      }
    }

    if (intent.damage > 0 && intent.hits > 0) {
    const intentEval = getEnemyIntentPreview(s, enemyStatuses);

    for (let h = 0; h < intent.hits; h++) {
      const blindMiss = (enemyStatuses.blind ?? 0) > 0 && rng() < 0.35;
      if (blindMiss) {
        events.push({
          type: 'enemyAttack',
          damage: 0,
          blocked: 0,
          missed: true,
          playerHpAfter: playerHp,
          playerGuardAfter: playerGuard,
        });
        continue;
      }

      const guardBeforeHit = playerGuard;
      const rawDmg = intentEval.perHitDamage;
      const directPierceDmg = intentEval.perHitPierceDamage;
      const blockableDmg = rawDmg - directPierceDmg;
      const blocked = Math.min(playerGuard, blockableDmg);
      playerGuard -= blocked;
      const hpDmg = (blockableDmg - blocked) + directPierceDmg;
      if (hpDmg > 0) {
        lastDamageSource = intent.label;
      }
      playerHp = Math.max(0, playerHp - hpDmg);
      events.push({
        type: 'enemyAttack',
        damage: hpDmg,
        blocked,
        playerHpAfter: playerHp,
        playerGuardAfter: playerGuard,
      });

      // Elite Trait: Hex Leech heals 30% of HP damage dealt & applies Curse 1 (survives into player's next turn)
      if (s.enemy.eliteTraitId === 'hex-leech' && hpDmg > 0 && s.enemy.hp > 0) {
        const leechHeal = Math.max(1, Math.round(hpDmg * 0.3));
        s = { ...s, enemy: { ...s.enemy, hp: Math.min(s.enemy.maxHp, s.enemy.hp + leechHeal) } };
        playerStatuses = addStatus(playerStatuses, 'curse', 2);
      }

      if ((playerStatuses.counter ?? 0) > 0 && s.enemy.hp > 0) {
        const thornsPerStack = Math.max(5, Math.round(s.playerMaxHp * 0.025));
        const thorns = (playerStatuses.counter ?? 0) * thornsPerStack;
        const res = applyBossHpProtection(s.enemy, thorns, events);
        s = { ...s, enemy: res.enemy };
        events.push({
          type: 'statusTick',
          target: 'enemy',
          status: 'counter',
          amount: res.actualHpLoss,
          enemyHpAfter: s.enemy.hp,
          enemyGuardAfter: s.enemy.guard,
        });
      }

      if (protectCounterPct > 0 && guardBeforeHit > 0 && s.enemy.hp > 0) {
        const reflectDmg = Math.max(6, Math.round((guardBeforeHit * protectCounterPct) / 100));
        const res = applyBossHpProtection(s.enemy, reflectDmg, events);
        s = { ...s, enemy: res.enemy };
        events.push({
          type: 'statusTick',
          target: 'enemy',
          status: 'counter',
          amount: res.actualHpLoss,
          enemyHpAfter: s.enemy.hp,
          enemyGuardAfter: s.enemy.guard,
        });
      }

      if (s.enemy.hp <= 0) break;

      const scAfterHit = tryTriggerSecondChance(
        playerHp,
        playerGuard,
        s.playerMaxHp,
        secondChanceCharges,
        s.activeSlotIndex,
        secondChanceUsed,
        events,
      );
      playerHp = scAfterHit.playerHp;
      playerGuard = scAfterHit.playerGuard;
      secondChanceCharges = scAfterHit.secondChanceCharges;
      secondChanceUsed = scAfterHit.secondChanceUsed;

      if (playerHp <= 0) break;
    }

    if (playerHp > 0 && s.enemy.hp > 0 && intent.status && intent.statusStacks && intent.kind === 'debuff') {
      playerStatuses = addStatus(playerStatuses, intent.status, intent.statusStacks);
    }
    }
  }

  // Boss End-of-Turn Signature Passives (when both sides survive the attack phase)
  let nextPlayerMaxHp = s.playerMaxHp;
  let nextBossInvincible = s.enemy.bossInvincibleTurns ?? 0;
  let nextBossLawIndex = s.enemy.bossLawIndex ?? 0;
  let postDecayPlayerCurse = 0;
  let postDecayEnemyStrUp = 0;
  if (s.enemy.hp > 0 && playerHp > 0) {
    // 1. Abyssal Pressure (Abyssal Leviathan): -5% combat Max HP (floor 50% base) & Curse 1 (applied post-decay so player can cleanse)
    if (s.enemy.bossPassiveId === 'crushing-depths') {
      const floorMaxHp = Math.max(10, Math.round(s.stats.maxHp * 0.5));
      const reducedMaxHp = Math.max(floorMaxHp, Math.round(nextPlayerMaxHp * 0.95));
      const delta = nextPlayerMaxHp - reducedMaxHp;
      nextPlayerMaxHp = reducedMaxHp;
      playerHp = Math.min(nextPlayerMaxHp, playerHp);
      postDecayPlayerCurse += 1;
      events.push({
        type: 'bossPassive',
        name: 'Abyssal Pressure',
        detail: delta > 0 ? `-${delta} Combat MHP & Curse 1` : 'Curse 1 inflicted',
      });
    }

    // 2. Astral Siphon (Cosmic Monarch), Singularity Law III (Siphon), or Elite Soul Pilfer: steal player Buffs into Guard & STR+
    const singLawEot = getActiveSingularityLaw(s.enemy);
    const siphonCap =
      s.enemy.bossPassiveId === 'astral-siphon'
        ? 3
        : singLawEot?.id === 'siphon'
          ? 2
          : s.enemy.eliteTraitId === 'buff-pilfer' && intent.damage > 0
            ? 1
            : 0;
    if (siphonCap > 0) {
      const buffKeys: StatusKind[] = ['strAction', 'agiAction', 'intAction', 'mhpAction', 'strUp', 'agiUp', 'intUp'];
      const nextPStatuses = { ...playerStatuses };
      let stolen = 0;
      for (const k of buffKeys) {
        if (stolen >= siphonCap) break;
        const cur = nextPStatuses[k] ?? 0;
        if (cur > 0) {
          const take = Math.min(cur, siphonCap - stolen);
          if (cur - take <= 0) delete nextPStatuses[k];
          else nextPStatuses[k] = cur - take;
          stolen += take;
        }
      }
      if (stolen > 0) {
        playerStatuses = nextPStatuses;
        const siphonGuard = Math.max(8, Math.round(s.enemy.atk * 0.35 * stolen));
        enemyGuard += siphonGuard;
        if (s.enemy.eliteTraitId === 'buff-pilfer') {
          postDecayEnemyStrUp += stolen;
        } else {
          enemyStatuses = addStatus(enemyStatuses, 'strUp', stolen);
        }
        events.push({
          type: 'bossPassive',
          name:
            s.enemy.bossPassiveId === 'astral-siphon'
              ? 'Astral Siphon'
              : s.enemy.eliteTraitId === 'buff-pilfer'
                ? 'Soul Pilfer'
                : 'Event Horizon: Law III',
          detail: `Stole ${stolen} Buffs → +${siphonGuard} GRD & STR+${stolen}`,
        });
      }
    }

    // 3. Sanctified Purity (Elysian Seraph): halves Bleed/Curse/Sigils on Boss and heals 2% MHP/stack removed
    if (s.enemy.bossPassiveId === 'sanctified-purity') {
      const cleanseKeys: StatusKind[] = ['bleed', 'curse', 'strSigil', 'agiSigil', 'intSigil', 'mhpSigil'];
      const nextEStatuses = { ...enemyStatuses };
      let removed = 0;
      for (const k of cleanseKeys) {
        const cur = nextEStatuses[k] ?? 0;
        if (cur > 0) {
          const drop = Math.ceil(cur / 2);
          const left = cur - drop;
          if (left <= 0) delete nextEStatuses[k];
          else nextEStatuses[k] = left;
          removed += drop;
        }
      }
      if (removed > 0) {
        enemyStatuses = nextEStatuses;
        const healAmt = Math.max(1, Math.round(s.enemy.maxHp * 0.02 * removed));
        s = { ...s, enemy: { ...s.enemy, hp: Math.min(s.enemy.maxHp, s.enemy.hp + healAmt) } };
        events.push({
          type: 'bossPassive',
          name: 'Sanctified Purity',
          detail: `Purged ${removed} marks & healed +${healAmt.toLocaleString('en-US')}`,
        });
      }
    }

    // 4. Radiant Aegis countdown
    if (nextBossInvincible > 0) {
      nextBossInvincible = Math.max(0, nextBossInvincible - 1);
    }

    // 5. Singularity Event Horizon Law Rotation every 2 turns
    if (s.enemy.bossPassiveId === 'event-horizon' && (s.enemy.turnPatternIndex + 1) % 2 === 0) {
      nextBossLawIndex = (nextBossLawIndex + 1) % SINGULARITY_LAW_ROTATION.length;
      const nextLaw = SINGULARITY_LAW_ROTATION[nextBossLawIndex];
      events.push({
        type: 'bossPassive',
        name: nextLaw.label,
        detail: nextLaw.shortDesc,
      });
    }
  }

  // Player DoT ticks (only if enemy is still alive; scales with enemy ATK)
  if (s.enemy.hp > 0) {
    if (playerHp > 0 && (playerStatuses.bleed ?? 0) > 0) {
      const bleedPerStack = Math.max(3, Math.round(s.enemy.atk * 0.12));
      const dmg = (playerStatuses.bleed ?? 0) * bleedPerStack;
      if (dmg > 0) lastDamageSource = 'Bleed DoT';
      playerHp = Math.max(0, playerHp - dmg);
      events.push({
        type: 'statusTick',
        target: 'player',
        status: 'bleed',
        amount: dmg,
        playerHpAfter: playerHp,
        playerGuardAfter: playerGuard,
      });
    }
    if (playerHp > 0 && (playerStatuses.curse ?? 0) > 0) {
      const cursePerStack = Math.max(4, Math.round(s.enemy.atk * 0.16));
      const dmg = (playerStatuses.curse ?? 0) * cursePerStack;
      if (dmg > 0) lastDamageSource = 'Curse DoT';
      playerHp = Math.max(0, playerHp - dmg);
      events.push({
        type: 'statusTick',
        target: 'player',
        status: 'curse',
        amount: dmg,
        playerHpAfter: playerHp,
        playerGuardAfter: playerGuard,
      });
    }

    const scAfterDot = tryTriggerSecondChance(
      playerHp,
      playerGuard,
      s.playerMaxHp,
      secondChanceCharges,
      s.activeSlotIndex,
      secondChanceUsed,
      events,
    );
    playerHp = scAfterDot.playerHp;
    playerGuard = scAfterDot.playerGuard;
    secondChanceCharges = scAfterDot.secondChanceCharges;
    secondChanceUsed = scAfterDot.secondChanceUsed;
  }

  if (s.enemy.hp <= 0) {
    events.push({ type: 'victory' });
    return {
      ...s,
      playerHp,
      playerGuard,
      playerStatuses,
      secondChanceCharges,
      secondChanceUsed,
      outcome: 'victory',
      lastEvents: events,
    };
  }

  if (playerHp <= 0) {
    events.push({ type: 'defeat' });
    return {
      ...s,
      playerHp: 0,
      playerGuard,
      playerStatuses,
      lastDamageSource,
      secondChanceCharges,
      secondChanceUsed,
      outcome: 'defeat',
      lastEvents: events,
    };
  }

  // 3. Prepare next player turn (tick skill cooldowns + AP refill)
  const nextPatternIndex = s.enemy.turnPatternIndex + 1;
  const passives = getEffectivePassives(s);
  // Evaluate Regen before status decay so the final stack always heals (matches Time Travel)
  const turnHeal = computeRegenTurnHeal(s, playerStatuses);
  const decayedEnemyStatusesBase = decayStatuses(enemyStatuses);
  // Red Sector Rule: Turn Pressure (+1 STR+ on enemy at end of every enemy turn)
  let decayedEnemyStatuses =
    s.enemy.hp > 0 && playerHp > 0 && hasAnomaly(s, 'turn-pressure')
      ? addStatus(decayedEnemyStatusesBase, 'strUp', 1)
      : decayedEnemyStatusesBase;
  if (postDecayEnemyStrUp > 0) {
    decayedEnemyStatuses = addStatus(decayedEnemyStatuses, 'strUp', postDecayEnemyStrUp);
  }
  let decayedPlayerStatuses = decayStatuses(playerStatuses);
  if (postDecayPlayerCurse > 0) {
    decayedPlayerStatuses = addStatus(decayedPlayerStatuses, 'curse', postDecayPlayerCurse);
  }
  const ascHaste = (s.ascensionModifiers ?? [])
    .map((id) => getAscensionModifierById(id))
    .reduce((acc, m) => acc + (m.playerTurnStartHaste ?? 0), 0);
  let extraHaste =
    (mod.turnHaste ?? 0) + ascHaste + (hasBlessing(s, 'haste-overclock') ? 1 : 0);
  for (const p of passives) {
    if (p.trigger === 'turnStartHaste') extraHaste += p.value;
  }

  let turnGuard = Math.floor(playerGuard * 0.4);
  for (const rid of s.relicIds) {
    const relic = getRelicById(rid);
    if (relic.effect.kind === 'turnStartGuard') {
      turnGuard += scalePlayerGuardGain(
        s,
        resolveRelicGuardValue(nextPlayerMaxHp, relic.effect.amount, relic.effect.guardPct),
      );
    }
  }
  if (s.sigilSynergy?.turnStartGuardPct && s.sigilSynergy.turnStartGuardPct > 0) {
    turnGuard += scalePlayerGuardGain(
      s,
      Math.max(12, Math.round((nextPlayerMaxHp * s.sigilSynergy.turnStartGuardPct) / 100)),
    );
  }

  const cooledSkills = tickSkillLocks(reduceSkillCooldowns(s.skills, 1 + extraHaste));
  let nextSkills = cooledSkills;
  if (s.enemy.eliteTraitId === 'slot-jammer' && s.enemy.hp > 0 && cooledSkills.length > 1) {
    const jamIdx = (s.turn + nextPatternIndex) % cooledSkills.length;
    nextSkills = applySlotJamToSkills(cooledSkills, jamIdx);
    events.push({
      type: 'bossPassive',
      name: 'Slot Jam',
      detail: `Jammed ${getSkillById(cooledSkills[jamIdx].skillId).name} for 1T`,
    });
  }
  const nextIntent = buildEnemyIntent({
    chibiId: s.enemy.chibiId,
    atk: s.enemy.atk,
    isBoss: s.enemy.isBoss,
    isElite: s.enemy.isElite,
    turnPatternIndex: nextPatternIndex,
  });

  const nextEnemyStatusesWithTurnSigils = applyTurnStartSigils(
    decayedEnemyStatuses,
    passives,
    s.relicIds,
    s.sigilSynergy,
  );

  const nextTurnNumber = s.turn + 1;
  const nextBossEnrage = s.enemy.isBoss && s.enemy.hp > 0 ? Math.max(0, nextTurnNumber - 5) : 0;
  if (s.enemy.isBoss && s.enemy.hp > 0 && playerHp > 0 && nextBossEnrage === 1) {
    events.push({
      type: 'bossPassive',
      name: 'BOSS ENRAGE!',
      detail: 'Turn 6+: +15% Boss DMG stacking each turn!',
    });
  }

  let nextTurnState: CombatState = {
    ...s,
    turn: nextTurnNumber,
    playerHp,
    playerMaxHp: nextPlayerMaxHp,
    playerGuard: turnGuard,
    playerStatuses: decayedPlayerStatuses,
    lastDamageSource,
    secondChanceCharges,
    secondChanceUsed,
    ap: Math.min(MAX_COMBAT_AP, s.maxAp),
    bonusApGainedThisTurn: 0,
    switchCost: s.sigilSynergy?.freeFirstSwitchPerTurn ? 0 : s.switchCost,
    playerActionsThisTurn: 0,
    fleeAttempted: false,
    skills: nextSkills,
    enemy: {
      ...s.enemy,
      guard: enemyGuard,
      statuses: nextEnemyStatusesWithTurnSigils,
      turnPatternIndex: nextPatternIndex,
      intent: nextIntent,
      bossInvincibleTurns: nextBossInvincible,
      bossLawIndex: nextBossLawIndex,
      bossStunnedTurns: nextBossStunned,
      bossCcImmuneTurns: nextBossCcImmune,
      bossEnrageStacks: nextBossEnrage,
      bossHitsTakenThisTurn: 0,
      bossTurnDamageTaken: 0,
    },
    lastEvents: events,
  };

  if (turnHeal > 0) {
    nextTurnState = resolvePlayerHeal(nextTurnState, turnHeal, { stat: 'MHP' });
  }

  return nextTurnState;
}

export const COMBAT_ACTION_PACING_SEC = 0.3;
export const COMBAT_REDUCED_MOTION_PACING_SEC = 0.16;

export interface CombatEventSchedule {
  /** Per-event start delay in seconds, aligned 1:1 with `events`. */
  delays: number[];
  /** Hit cadence (seconds) between consecutive player attacks in this batch. */
  playerHitStepSec: number;
  /** Minimum total lockout duration (seconds) before next combat click is accepted. */
  lockDurationSec: number;
  /** Delay (seconds) when victory/defeat shatter starts (always after all barrage hits land). */
  outcomeDelaySec: number;
}

/**
 * Computes a single synchronized animation/audio/input-lock timeline for a combat event batch.
 * - Guarantees at least 0.5s pacing per action so taps never feel like spam.
 * - Spaces multi-hit / Barrage attacks rhythmically instead of machine-gun overlapping.
 * - Defers Victory/Defeat shatter until the full overkill combo/barrage finishes.
 */
export function computeCombatEventSchedule(
  events: readonly CombatVisualEvent[],
  _reducedMotion = false,
  speedMultiplier: 1 | 1.5 = 1,
): CombatEventSchedule {
  // Calm Mode (reducedMotion) softens camera shake/flashes/arcs visually,
  // never skipping combat pacing or action lockouts (prevents auto-farm speed exploits).
  const speedDiv = speedMultiplier > 1 ? speedMultiplier : 1;
  const n = events.length;
  if (n === 0) {
    return {
      delays: [],
      playerHitStepSec: 0,
      lockDurationSec: Math.max(COMBAT_REDUCED_MOTION_PACING_SEC, COMBAT_ACTION_PACING_SEC / speedDiv),
      outcomeDelaySec: 0,
    };
  }

  let totalPlayerHits = 0;
  for (const ev of events) {
    if (ev.type === 'playerAttack') totalPlayerHits += 1;
  }

  // Rhythmic per-hit spacing tuned to a crisp 0.3s base beat:
  // 0.22s for 2-3 hit skills, 0.15s for 4-6 hit barrages, and 0.11-0.14s for 7-12+ mega-barrages.
  const playerHitStepSec =
    totalPlayerHits <= 1
      ? 0
      : totalPlayerHits <= 3
        ? 0.22
        : totalPlayerHits <= 6
          ? 0.15
          : Math.max(0.11, Math.min(0.14, 1.3 / (totalPlayerHits - 1)));

  const delays = new Array<number>(n).fill(0);
  let cursorSec = 0;
  let playerHitCount = 0;
  let lastPlayerHitSec = 0;
  let enemyHitCount = 0;
  let lastEnemyHitSec = 0;
  const deferredOutcomeIndices: number[] = [];

  for (let i = 0; i < n; i++) {
    const ev = events[i];
    if (ev.type === 'victory' || ev.type === 'defeat') {
      deferredOutcomeIndices.push(i);
      continue;
    }

    if (ev.type === 'switchChibi') {
      delays[i] = cursorSec;
      cursorSec += 0.16;
    } else if (ev.type === 'playerAttack') {
      const t = playerHitCount === 0 ? cursorSec : Math.max(cursorSec, lastPlayerHitSec + playerHitStepSec);
      delays[i] = t;
      lastPlayerHitSec = t;
      playerHitCount += 1;
      cursorSec = t;
    } else if (ev.type === 'buffBarrage') {
      const t = playerHitCount > 0 ? Math.max(cursorSec, lastPlayerHitSec + 0.13) : cursorSec;
      delays[i] = t;
      cursorSec = t + 0.18;
    } else if (ev.type === 'crossCombo' || ev.type === 'sigilShatter') {
      const t = playerHitCount > 0 ? Math.max(cursorSec, lastPlayerHitSec + 0.18) : cursorSec;
      delays[i] = t;
      cursorSec = t + 0.18;
    } else if (ev.type === 'comboMilestone') {
      const t = playerHitCount > 0 ? Math.max(cursorSec, lastPlayerHitSec + 0.1) : cursorSec;
      delays[i] = t;
      cursorSec = Math.max(cursorSec, t + 0.12);
    } else if (ev.type === 'timeTravel') {
      delays[i] = cursorSec;
      cursorSec += 0.2;
    } else if (ev.type === 'offensiveHeal') {
      const t = cursorSec > 0 ? cursorSec + 0.13 : 0;
      delays[i] = t;
      cursorSec = t + 0.16;
    } else if (ev.type === 'enemyAttack') {
      const t =
        enemyHitCount === 0
          ? cursorSec > 0
            ? cursorSec + 0.24
            : 0.06
          : Math.max(cursorSec, lastEnemyHitSec + 0.28);
      delays[i] = t;
      lastEnemyHitSec = t;
      enemyHitCount += 1;
      cursorSec = t + 0.18;
    } else if (ev.type === 'secondChance') {
      const t = Math.max(cursorSec, lastEnemyHitSec + 0.18);
      delays[i] = t;
      cursorSec = t + 0.24;
    } else if (ev.type === 'statusTick') {
      const t = cursorSec > 0 ? cursorSec + 0.12 : 0;
      delays[i] = t;
      cursorSec = t + 0.12;
    } else if (ev.type === 'bossPassive') {
      const t = cursorSec > 0 ? cursorSec + 0.1 : 0;
      delays[i] = t;
      cursorSec = Math.max(cursorSec, t + 0.14);
    } else {
      // playerGuard, playerHeal, skillVfx
      delays[i] = cursorSec;
      cursorSec = Math.max(cursorSec, cursorSec + 0.08);
    }
  }

  let maxNonOutcomeDelay = 0;
  for (let i = 0; i < n; i++) {
    if (events[i].type === 'victory' || events[i].type === 'defeat') continue;
    if (delays[i] > maxNonOutcomeDelay) maxNonOutcomeDelay = delays[i];
  }

  let outcomeDelaySec = 0;
  if (deferredOutcomeIndices.length > 0) {
    outcomeDelaySec =
      maxNonOutcomeDelay > 0 || totalPlayerHits > 0
        ? maxNonOutcomeDelay + (totalPlayerHits > 1 ? 0.24 : 0.18)
        : 0;
    for (const idx of deferredOutcomeIndices) {
      delays[idx] = outcomeDelaySec / speedDiv;
    }
  }

  if (speedDiv > 1) {
    for (let i = 0; i < n; i++) {
      if (!deferredOutcomeIndices.includes(i)) {
        delays[i] = delays[i] / speedDiv;
      }
    }
  }

  const rawLockSec = Math.max(COMBAT_ACTION_PACING_SEC, maxNonOutcomeDelay + 0.28);
  const lockDurationSec =
    speedDiv > 1
      ? Math.max(COMBAT_REDUCED_MOTION_PACING_SEC, rawLockSec / speedDiv)
      : rawLockSec;
  return {
    delays,
    playerHitStepSec: playerHitStepSec / speedDiv,
    lockDurationSec,
    outcomeDelaySec: outcomeDelaySec / speedDiv,
  };
}

export type AutoCombatAction =
  | { kind: 'switch'; slotIndex: 0 | 1 | 2 }
  | { kind: 'skill'; skillIndex: number }
  | { kind: 'basic' }
  | { kind: 'endTurn' };

const TIME_TRAVEL_EOT_TRIGGERS: ReadonlySet<PassiveDef['trigger']> = new Set([
  'eotDamage',
  'eotBuffBarrage',
  'eotGuard',
  'eotHeal',
  'eotBleed',
  'eotCurse',
]);

function hasTimeTravelEotPassive(passives: readonly PassiveDef[]): boolean {
  return passives.some((p) => TIME_TRAVEL_EOT_TRIGGERS.has(p.trigger));
}

/**
 * Selects the next high-value tactical action for AUTO-battle mode using live combat previews:
 * - Builds Combo streaks cleanly toward Minor / Major / x10 milestones instead of breaking at x1
 * - Triggers Cross-Combo Switches at Major+ Guard Break, Prismatic Shift, x5+ CD Haste, or 5+ Sigil Shatter
 * - Triggers Time Travel ONLY when active Chibi has an EoT passive (and tags into bench EoT Chibis when ready)
 * - Prioritizes Sigil detonations, Action Buff Barrages, comboBlend extensions, and defensive Guard vs lethal intents
 * - Respects Boss Counter-Passives (Temporal Tax, Obsidian Thorns, Solar Phase Gate, Astral Siphon, Permafrost Lock)
 */
export function chooseAutoCombatAction(state: CombatState): AutoCombatAction {
  if (state.outcome !== 'ongoing') {
    return { kind: 'endTurn' };
  }

  const activeComboStat = state.combo.activeStat;
  const comboCount = state.combo.count;
  const thresholds = activeComboStat ? getComboMilestoneThresholds(state, activeComboStat) : null;
  const sigils = getCombatSigils(state);
  const intent = getEnemyIntentPreview(state);
  const lowHp = state.playerHp / Math.max(1, state.playerMaxHp) < 0.5;
  const lethalThreat = intent.totalDamage > state.playerGuard + Math.round(state.playerHp * 0.35);
  const incomingThreat = intent.totalDamage > state.playerGuard && (lowHp || lethalThreat);

  const singLaw = getActiveSingularityLaw(state.enemy)?.id ?? null;
  const isTemporalTax = state.enemy.bossPassiveId === 'temporal-tax' || singLaw === 'tax';
  const isSiphonBoss = state.enemy.bossPassiveId === 'astral-siphon' || singLaw === 'siphon';
  const isThornsBoss = state.enemy.bossPassiveId === 'sovereign-thorns' || singLaw === 'thorns';
  const hasCounterThreat =
    isThornsBoss ||
    state.enemy.eliteTraitId === 'spiked-carapace' ||
    (state.enemy.statuses.counter ?? 0) > 0;
  const isBloodSealBoss = state.enemy.bossPassiveId === 'hemorrhage-aura';
  const isPermafrostBoss = state.enemy.bossPassiveId === 'permafrost-lock';
  const isBossInvuln = (state.enemy.bossInvincibleTurns ?? 0) > 0;
  const adaptedStat = state.enemy.bossAdaptedStat ?? null;
  const actionsTaken = state.playerActionsThisTurn ?? 0;
  const needCounterShield = hasCounterThreat && state.playerGuard === 0;
  const needDefense = needCounterShield || incomingThreat || (lowHp && state.playerGuard < Math.max(20, intent.totalDamage));
  const activeUnitArch = getChibiById(state.slots[state.activeSlotIndex].chibiId).archetype;
  const activeHasEot = hasTimeTravelEotPassive(getEffectivePassives(state));
  const timeTravelReady = state.skills.some((slot) => {
    if (slot.currentCooldown > 0 || (slot.lockedTurns ?? 0) > 0) return false;
    return getSkillById(slot.skillId).effects.some((e) => e.kind === 'timeTravel') && state.ap >= 1;
  });
  const hasFreeNonTimeTravelSkill = state.skills.some((slot) => {
    if (slot.currentCooldown > 0 || (slot.lockedTurns ?? 0) > 0) return false;
    const sDef = getSkillById(slot.skillId);
    if (sDef.effects.some((e) => e.kind === 'timeTravel')) return false;
    return sDef.cooldown > 0 && getEffectiveSkillApCost(state, sDef.apCost, slot) === 0;
  });

  // Evaluate usable skills first so Switch logic knows whether the streak can still be extended
  interface ScoredSkill {
    idx: number;
    score: number;
    relation: SkillCombatPreview['comboRelation'];
    apCost: number;
  }
  const scoredSkills: ScoredSkill[] = [];
  let hasUsableContinue = false;
  let hasCheaperSetup = false;

  for (let i = 0; i < state.skills.length; i++) {
    const slot = state.skills[i];
    if (slot.currentCooldown > 0 || (slot.lockedTurns ?? 0) > 0) continue;
    const def = getSkillById(slot.skillId);
    const hasTimeTravel = def.effects.some((e) => e.kind === 'timeTravel');
    if (hasTimeTravel && !activeHasEot) continue;
    const apCost = getEffectiveSkillApCost(state, def.apCost, slot);
    if (def.consumeAllAp) {
      if (state.ap <= 0) continue;
    } else if (state.ap < apCost) {
      continue;
    }

    const preview = getSkillCombatPreview(state, slot);
    if (preview.comboRelation === 'continue') hasUsableContinue = true;
    if (!def.consumeAllAp && apCost <= 1 && preview.comboSteps > 0) hasCheaperSetup = true;

    let score = apCost === 0 ? 24 : apCost * 4 + def.effects.length * 3;
    const isSustain = def.effects.some((e) => e.kind === 'heal' || e.kind === 'guard');
    const isGuard = def.effects.some((e) => e.kind === 'guard');
    const isDamage = def.effects.some((e) => e.kind === 'damage' || e.kind === 'buffScaleDamage');
    const totalHits = def.effects.reduce((acc, e) => (e.kind === 'damage' ? acc + (e.hits ?? 1) : acc), 0);

    // 1. Combo streak alignment & Milestone sniping
    if (preview.comboRelation === 'continue') {
      score += 28 + preview.comboSteps * 5;
      if (thresholds) {
        const nextCount = comboCount + preview.comboSteps;
        if (comboCount < thresholds.minor && nextCount >= thresholds.minor) score += 26;
        if (comboCount < thresholds.major && nextCount >= thresholds.major) score += 34;
      }
      if (comboCount < 10 && comboCount + preview.comboSteps >= 10) score += 42;
      if (adaptedStat && def.archetype === adaptedStat) score -= 28;
    } else if (preview.comboRelation === 'cross') {
      if (preview.willGuardBreak && state.enemy.guard > 0) score += 56;
      if (adaptedStat && adaptedStat === activeComboStat) score += 62;
      if (comboCount >= 5) score += 40;
      else if (thresholds && comboCount < thresholds.minor) score -= 24;
      else score += 16;
    } else if (preview.comboRelation === 'start') {
      const activeArch = getChibiById(state.slots[state.activeSlotIndex].chibiId).archetype;
      score += def.archetype === activeArch ? 18 : 10;
    }

    // 2. Sigil Detonation & Action Buff Barrage
    if (def.archetype !== 'SKILL') {
      const sigilCount = sigils[def.archetype] ?? 0;
      if (sigilCount >= 5) score += 42 + sigilCount * 3;
      else if (sigilCount >= 2) score += 16 + sigilCount * 2;

      const actStacks = state.playerStatuses[getStatActionBuffKey(def.archetype)] ?? 0;
      if (actStacks >= 1) {
        score += 22 + actStacks * 6 + (isSiphonBoss ? 18 : 0);
      }
    }

    // 3. Balanced Survival vs Offense (defend when low HP / lethal / 0 Guard vs Counter; otherwise press damage!)
    if (needDefense && isSustain) score += incomingThreat || needCounterShield ? 42 : 28;
    else if (!needDefense && isGuard && !isDamage && apCost > 0) score -= 18;
    if (needCounterShield) {
      if (isGuard) score += 46;
      else if (isDamage) score -= totalHits >= 2 ? 38 : 22;
    }
    if (isBloodSealBoss && (def.archetype === 'MHP' || state.playerGuard > 0) && isDamage) score += 16;
    if (isTemporalTax && actionsTaken >= 4) {
      if (apCost === 0 && !preview.willGuardBreak) score -= 45;
      else if (apCost <= 1 && isDamage) score -= 18;
    }
    if (isBossInvuln) {
      if (isDamage && !preview.willGuardBreak && apCost >= 2) score -= 35;
      if (isSustain || apCost === 0) score += 16;
    }

    // 4. Special skills (Time Travel for EoT-passive Chibis, ConsumeAllAp finishers)
    if (hasTimeTravel) {
      if (isTemporalTax) {
        score = -20;
      } else {
        score = state.ap >= 3 ? 130 : state.ap === 2 ? 96 : 34;
        if (hasFreeNonTimeTravelSkill) {
          score -= 95; // fire free 0-AP setup/buff skills first before spending remaining AP on Time Travel
        }
      }
    } else if (def.consumeAllAp) {
      score += comboCount >= 5 || !hasCheaperSetup ? 26 : -24;
    }
    if (isDamage) score += 8;

    scoredSkills.push({ idx: i, score, relation: preview.comboRelation, apCost });
  }

  scoredSkills.sort((a, b) => b.score - a.score);
  const bestSkill = scoredSkills[0] ?? null;

  // Evaluate Switch candidates with strict anti-break guards
  let bestSwitchSlot: (0 | 1 | 2) | null = null;
  let bestSwitchScore = 0;

  const anyBenchHasEot =
    timeTravelReady &&
    !activeHasEot &&
    state.slots.some(
      (_s, i) => i !== state.activeSlotIndex && hasTimeTravelEotPassive(getEffectivePassives({ slots: state.slots, activeSlotIndex: i as 0 | 1 | 2 })),
    );
  if (state.slots.length > 1 && state.ap >= state.switchCost && (!isTemporalTax || actionsTaken < 4)) {
    const canAffordFreeOrForced =
      state.switchCost === 0 ||
      (state.switchCost <= 1 &&
        ((adaptedStat !== null && adaptedStat === activeComboStat) ||
          (isBossInvuln && comboCount === 10) ||
          needCounterShield ||
          incomingThreat ||
          (anyBenchHasEot && !isTemporalTax && state.ap >= 3)));

    if (canAffordFreeOrForced) {
      const hasOnSwitchGuardRelic = state.relicIds.some((rid) => getRelicById(rid).effect.kind === 'onSwitchGuard');
      for (let i = 0; i < state.slots.length; i++) {
        if (i === state.activeSlotIndex) continue;
        const slotIdx = i as 0 | 1 | 2;
        const switchDef = getChibiById(state.slots[i].chibiId);
        const switchArch = switchDef.archetype;
        const switchAbility = getSwitchAbilityById(switchDef.switchAbilityId);
        const switchPassives = getEffectivePassives({ slots: state.slots, activeSlotIndex: slotIdx });
        const switchHasEot = hasTimeTravelEotPassive(switchPassives);
        const apAfterSwitch = state.ap - state.switchCost;
        const eotTagReady =
          timeTravelReady && !activeHasEot && switchHasEot && !isTemporalTax && apAfterSwitch >= 2;
        const grantsSwitchGuard =
          hasOnSwitchGuardRelic ||
          switchAbility.effects.some((e) => e.kind === 'guard') ||
          switchPassives.some((p) => p.trigger === 'onSwitchGuard');
        const grantsChillOrCounter = switchAbility.effects.some(
          (e) => e.kind === 'applyStatus' && (e.status === 'chill' || e.status === 'counter'),
        );
        const isDpsUnit = switchArch === 'STR' || switchArch === 'AGI' || switchArch === 'INT';
        const shatter = getSwitchShatterPreview(state, slotIdx);
        let swScore = 0;

        // 1. Defense trigger: Switch to MHP / Shield unit ONLY when 0-Guard vs Counter, low HP, or lethal threat
        if (needDefense && grantsSwitchGuard) {
          swScore += needCounterShield ? 115 : incomingThreat ? 95 : 72;
          if (grantsChillOrCounter) swScore += 12;
          if (switchArch === 'MHP') swScore += 14;
        }

        // 2. Offense handoff: when safe (!needDefense) and currently on MHP, switch back to a DPS unit (STR/AGI/INT),
        // unless the active MHP unit is about to fire Time Travel with its own EoT passive!
        if (
          !needDefense &&
          activeUnitArch === 'MHP' &&
          isDpsUnit &&
          state.switchCost === 0 &&
          !(activeHasEot && timeTravelReady && !isTemporalTax && state.ap >= 2)
        ) {
          if (activeComboStat === switchArch) {
            swScore += 108; // extends existing DPS combo with DPS unit passives!
          } else if (activeComboStat === 'MHP' && comboCount >= 2) {
            swScore += 98; // Cross-Combo off MHP into DPS!
          } else if (state.ap > 0) {
            swScore += 90; // tag into DPS unit while AP remains!
          }
        }

        // 3. Time Travel + EoT Passive synergy: tag into a bench EoT Chibi when Time Travel is ready
        if (
          eotTagReady &&
          (!needDefense || grantsSwitchGuard) &&
          (comboCount === 0 || !thresholds || comboCount >= thresholds.minor || !hasUsableContinue)
        ) {
          swScore += apAfterSwitch >= 3 ? 76 : 60;
        }

        if (activeComboStat !== null && switchArch !== activeComboStat) {
          const pastMinor = !thresholds || comboCount >= thresholds.minor;
          const pastMajor = Boolean(thresholds && comboCount >= thresholds.major);

          if (isBossInvuln && comboCount === 10) swScore += 200;
          if (adaptedStat === activeComboStat) swScore += 130;
          if (pastMajor && state.enemy.guard > 0) swScore += 115 + (isDpsUnit && !needDefense ? 20 : 0);
          else if (pastMajor || comboCount >= 5) swScore += !needDefense ? (isDpsUnit ? 98 : 30) : 85;
          else if (!hasUsableContinue && pastMinor && comboCount >= 2) swScore += !needDefense ? (isDpsUnit ? 68 : 15) : 55;
          else if (
            !pastMinor &&
            adaptedStat !== activeComboStat &&
            shatter.stacks < 5 &&
            !(grantsSwitchGuard && needDefense) &&
            !(activeUnitArch === 'MHP' && isDpsUnit && !needDefense) &&
            !eotTagReady
          ) {
            swScore -= 40;
          }
        } else if (comboCount === 0 && state.switchCost === 0) {
          if (shatter.stacks >= 3) swScore += 44;
          if (grantsSwitchGuard && needDefense) swScore += 55;
        }

        // When safe (!needDefense), never randomly tag into MHP over DPS units unless breaking invuln, 5+ Sigils, or EoT Time Travel tag
        if (!needDefense && switchArch === 'MHP' && shatter.stacks < 5 && !(isBossInvuln && comboCount === 10) && !eotTagReady) {
          swScore -= 35;
        }

        if (shatter.stacks >= 5) swScore += 70 + shatter.stacks * 4;
        else if (shatter.stacks >= 2 && swScore > 0) swScore += shatter.stacks * 5;

        if (isPermafrostBoss && comboCount < 5 && adaptedStat !== activeComboStat && !needCounterShield) {
          swScore -= 55;
        }
        if (state.switchCost > 0) swScore -= state.switchCost * 20;

        if (swScore > bestSwitchScore) {
          bestSwitchScore = swScore;
          bestSwitchSlot = slotIdx;
        }
      }
    }
  }

  if (bestSwitchSlot !== null && bestSwitchScore >= 40 && (!bestSkill || bestSwitchScore > bestSkill.score)) {
    return { kind: 'switch', slotIndex: bestSwitchSlot };
  }

  if (bestSkill) {
    return { kind: 'skill', skillIndex: bestSkill.idx };
  }

  // Fallback to Basic Strike if AP >= 1 (avoid feeding Temporal Tax or wasting AP on Boss Invuln)
  if (state.ap >= 1 && !(isBossInvuln && !isThornsBoss)) {
    const basicDmg = getBasicAttackPreview(state).damage;
    if (!(isTemporalTax && actionsTaken >= 4 && state.enemy.hp > basicDmg)) {
      return { kind: 'basic' };
    }
  }

  return { kind: 'endTurn' };
}
