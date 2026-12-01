import { describe, expect, it } from 'vitest';
import { getPassiveById, PASSIVE_CATALOG, SKILL_CATALOG, SWITCH_ABILITY_CATALOG } from '../src/game/AbilityCatalog';
import { CHIBI_CATALOG, getChibiById, SEVEN_STAR_CHIBI_IDS, SIX_STAR_CHIBI_IDS, STARTER_CHIBI_IDS } from '../src/game/ChibiCatalog';
import { EQUIPMENT_CATALOG } from '../src/game/EquipmentCatalog';
import type { CombatSkillSlot, EquippedChibiSlot, OwnedEquipmentItem, PassiveTrigger } from '../src/game/GameTypes';
import {
  COMBAT_ACTION_PACING_SEC,
  castEquippedSkill,
  computeCombatEventSchedule,
  countSkillComboSteps,
  createCombatState,
  endPlayerTurn,
  expandPassiveEffects,
  getActiveBuffStacks,
  getActivePassives,
  getBasicAttackPreview,
  getCombatSigils,
  getComboMilestoneThresholds,
  getComboPowerMultiplier,
  getSkillCombatPreview,
  getSwitchShatterPreview,
  switchActiveChibi,
  toEchoPassive,
  useBasicAttack,
} from '../src/game/CombatEngine';

function makeSlots(): [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] {
  return [
    { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-start-ap' },
    { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: null },
    { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
  ];
}

function makeSkills(skillIds: string[]): CombatSkillSlot[] {
  return skillIds.map((skillId) => ({
    skillId,
    level: 1,
    currentCooldown: 0,
    runBonusPct: 0,
  }));
}

describe('CombatEngine (Skill Bar + Equipment Modifiers)', () => {
  it('activates passives only from the active chibi plus its Soul Inherit slot and applies gear modifiers', () => {
    const gear: OwnedEquipmentItem[] = [
      { uid: 'g-1', defId: EQUIPMENT_CATALOG[4].id, level: 10, enhance: 5 },
    ];
    const baseState = createCombatState({
      floor: 1,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 1,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.4,
    });
    const gearedState = createCombatState({
      floor: 1,
      slots: makeSlots(),
      equippedGear: gear,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 1,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.4,
    });

    // Only active slot (0) + its inheritedPassiveId are active (2 total, not 4)
    expect(getActivePassives(baseState)).toHaveLength(2);
    expect(baseState.switchCost).toBe(0);
    expect(baseState.ap).toBeGreaterThanOrEqual(4);
    expect(baseState.skills).toHaveLength(4);
    expect(gearedState.stats.str).toBeGreaterThan(baseState.stats.str);
    expect(gearedState.playerMaxHp).toBeGreaterThan(baseState.playerMaxHp);

    // Switching to slot 1 swaps active passives to slot 1 (no inherited passive -> 1 active passive)
    const afterSwitch = switchActiveChibi(baseState, 1, () => 0.4);
    expect(getActivePassives(afterSwitch)).toHaveLength(1);
  });

  it('enforces skill AP cost, cooldowns, cooldown ticking on turn end, and haste reduction', () => {
    let state = createCombatState({
      floor: 1,
      slots: makeSlots(),
      skills: makeSkills(['eclipse-breaker', 'quick-draw', 'slash-strike', 'iron-guard']),
      runLevel: 2,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });

    // Cast Eclipse Breaker (2 AP, 2T CD)
    const apBefore = state.ap;
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.ap).toBe(apBefore - 2);
    expect(state.skills[0].currentCooldown).toBe(2);

    // Cannot recast while on cooldown
    const blocked = castEquippedSkill(state, 0, () => 0.5);
    expect(blocked.ap).toBe(state.ap);

    // Cast Tempest Haste (quick-draw: 0 AP, -2 CD to other skills)
    state = castEquippedSkill(state, 1, () => 0.5);
    expect(state.skills[0].currentCooldown).toBe(0);
    expect(state.skills[1].currentCooldown).toBe(2);

    // End turn ticks cooldowns down
    state = endPlayerTurn(state, () => 0.5);
    expect(state.turn).toBe(2);
    expect(state.skills[1].currentCooldown).toBeLessThan(2);
  });

  it('supports Basic Strike (1 AP, 0 CD) and escalating switch AP cost (0 -> 1 -> 2)', () => {
    let state = createCombatState({
      floor: 1,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 1,
      currentHp: 250,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.4,
    });

    const hpBefore = state.enemy.hp;
    const apBefore = state.ap;
    state = useBasicAttack(state, () => 0.4);
    expect(state.ap).toBe(apBefore - 1);
    expect(state.enemy.hp).toBeLessThan(hpBefore);
    expect(state.combo.count).toBe(1);

    // Switch to slot 1 (0 AP -> switchCost becomes 1)
    state = switchActiveChibi(state, 1, () => 0.4);
    expect(state.activeSlotIndex).toBe(1);
    expect(state.switchCost).toBe(1);

    // Switch to slot 2 (1 AP -> switchCost becomes 2)
    const apMid = state.ap;
    state = switchActiveChibi(state, 2, () => 0.4);
    expect(state.activeSlotIndex).toBe(2);
    expect(state.ap).toBe(apMid - 1);
    expect(state.switchCost).toBe(2);
  });

  it('builds 4-stat combos, triggers milestones, and executes Cross-Combo Guard Break & Buff Strip', () => {
    const masterSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-int-master' },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: 'passive-cross-ap' },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
    ];

    expect(countSkillComboSteps('shield-bash')).toBe(2);
    expect(countSkillComboSteps('arcane-bolt')).toBe(1);

    let state = createCombatState({
      floor: 5,
      slots: masterSlots,
      skills: makeSkills(['arcane-bolt', 'slash-strike', 'quick-draw', 'shield-bash']),
      runLevel: 4,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });

    expect(getComboMilestoneThresholds(state, 'INT')).toEqual({ minor: 2, major: 5 });
    expect(getComboMilestoneThresholds(state, 'AGI')).toEqual({ minor: 3, major: 6 });
    expect(getComboMilestoneThresholds(state, 'STR')).toEqual({ minor: 4, major: 8 });
    expect(getComboMilestoneThresholds(state, 'MHP')).toEqual({ minor: 4, major: 8 });

    state = {
      ...state,
      ap: 6,
      enemy: { ...state.enemy, hp: 5000, maxHp: 5000, guard: 120, statuses: { strUp: 3 } },
    };

    // Cast Arcane Bolt twice -> INT x2 minor milestone (-1 CD, +1 INT Up, +1 INT Sigil which immediately detonates!)
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.combo.count).toBe(1);
    const apBeforeSecond = state.ap;
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.combo.count).toBe(2);
    expect(state.ap).toBe(apBeforeSecond - 1);
    expect(state.playerStatuses.intUp).toBeGreaterThanOrEqual(1);
    expect(state.lastEvents.some((e) => e.type === 'comboMilestone' && e.stat === 'INT')).toBe(true);
    expect(getComboPowerMultiplier(state.combo)).toBeGreaterThan(1);

    // Push to INT x5 major with INT Master -> grants +1 AP (exclusive to INT combo!) & Free Switch
    state = { ...state, ap: 3, bonusApGainedThisTurn: 0, combo: { activeStat: 'INT', count: 4, crossCount: 0, maxStreak: 4 } };
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.combo.count).toBe(5);
    expect(state.ap).toBe(3); // -1 cost +1 INT Major AP refund
    expect(state.switchCost).toBe(0);

    // At x5 INT with INT Master, switching to STR triggers Guard Break & strips enemy strUp
    state = {
      ...state,
      ap: 2,
      combo: { activeStat: 'INT', count: 5, crossCount: 0, maxStreak: 5 },
    };
    const preview = getSkillCombatPreview(state, state.skills[1]);
    expect(preview.comboRelation).toBe('cross');

    state = castEquippedSkill(state, 1, () => 0.5);
    expect(state.enemy.guard).toBe(0);
    expect(state.enemy.statuses.strUp).toBeUndefined();
    expect(state.switchCost).toBe(0);
    expect(state.combo.crossCount).toBe(1);
  });

  it('triggers EoA, Protect Counter, and Second Chance lethal revive on the active chibi', () => {
    const eoaSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-eoa-guard' },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: 'passive-protect-counter' },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: 'passive-second-chance' },
    ];

    let state = createCombatState({
      floor: 3,
      slots: eoaSlots,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 3,
      currentHp: 200,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });

    const guardBefore = state.playerGuard;
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.playerGuard).toBeGreaterThan(guardBefore);

    // Active chibi with Second Chance & Protect Counter
    const reviveSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-protect-counter' },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
    ];
    let reviveState = createCombatState({
      floor: 3,
      slots: reviveSlots,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 3,
      currentHp: 200,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    reviveState = {
      ...reviveState,
      secondChanceCharges: 1,
      playerHp: 10,
      playerGuard: 40,
      enemy: {
        ...reviveState.enemy,
        intent: { kind: 'nuke', damage: 500, hits: 1, guard: 0, label: 'Lethal Nuke' },
      },
    };
    const enemyHpBefore = reviveState.enemy.hp;
    const afterTurn = endPlayerTurn(reviveState, () => 0.5);
    expect(afterTurn.outcome).toBe('ongoing');
    expect(afterTurn.playerHp).toBeGreaterThan(0);
    expect(afterTurn.secondChanceCharges).toBe(0);
    expect(afterTurn.enemy.hp).toBeLessThan(enemyHpBefore);
    expect(afterTurn.lastEvents.some((e) => e.type === 'secondChance')).toBe(true);
  });

  it('keeps getSkillCombatPreview damage and heal numbers synchronized with actual combat execution', () => {
    const healSkill = SKILL_CATALOG.find((s) => s.effects.some((e) => e.kind === 'heal'))!;
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-pierce-edge' },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: 'passive-heal-boost' },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 1,
      slots,
      skills: makeSkills(['slash-strike', healSkill.id, 'arcane-bolt', 'swift-cut']),
      runLevel: 2,
      currentHp: 120,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.99,
    });
    state = { ...state, ap: 5, enemy: { ...state.enemy, guard: 40, hp: 500, maxHp: 500 } };

    // Preview damage with enemy guard + pierceBonus must match actual damage
    const dmgPreview = getSkillCombatPreview(state, state.skills[0]);
    const dmgMatch = dmgPreview.liveSummary.match(/(\d+)\s+(?:PIERCE\s+)?DMG/);
    expect(dmgMatch).not.toBeNull();
    const afterDmg = castEquippedSkill(state, 0, () => 0.99);
    const attackEv = afterDmg.lastEvents.find((e) => e.type === 'playerAttack');
    expect(attackEv && attackEv.type === 'playerAttack' ? attackEv.damage : -1).toBe(Number(dmgMatch![1]));

    // Preview heal with healBoost must match actual heal
    const healPreview = getSkillCombatPreview(afterDmg, afterDmg.skills[1]);
    const healMatch = healPreview.liveSummary.match(/\+(\d+)\s+HP/);
    expect(healMatch).not.toBeNull();
    const afterHeal = castEquippedSkill(afterDmg, 1, () => 0.99);
    const healEv = afterHeal.lastEvents.find((e) => e.type === 'playerHeal');
    expect(healEv && healEv.type === 'playerHeal' ? healEv.amount : -1).toBe(Number(healMatch![1]));
  });

  it('scales Bleed, Curse, Counter thorns, and Regen with stats/floor so late-tower DoTs stay relevant', () => {
    const slots = makeSlots();
    const highGear: OwnedEquipmentItem[] = [
      { uid: 'hg-1', defId: EQUIPMENT_CATALOG[4].id, level: 40, enhance: 30 },
    ];
    let f1 = createCombatState({
      floor: 1,
      slots,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 1,
      currentHp: 150,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
    });
    f1 = {
      ...f1,
      playerStatuses: { counter: 2, regen: 2 },
      enemy: { ...f1.enemy, hp: 5000, maxHp: 5000, statuses: { bleed: 2, curse: 2 } },
    };
    const f1After = endPlayerTurn(f1, () => 0.99);
    const f1Bleed = f1After.lastEvents.find((e) => e.type === 'statusTick' && e.target === 'enemy' && e.status === 'bleed');
    const f1Curse = f1After.lastEvents.find((e) => e.type === 'statusTick' && e.target === 'enemy' && e.status === 'curse');

    let f40 = createCombatState({
      floor: 40,
      slots,
      equippedGear: highGear,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 35,
      runStatBonusPct: 100,
      currentHp: 1500,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
    });
    f40 = {
      ...f40,
      playerStatuses: { counter: 2, regen: 2 },
      enemy: { ...f40.enemy, hp: 50000, maxHp: 50000, statuses: { bleed: 2, curse: 2 } },
    };
    const f40After = endPlayerTurn(f40, () => 0.99);
    const f40Bleed = f40After.lastEvents.find((e) => e.type === 'statusTick' && e.target === 'enemy' && e.status === 'bleed');
    const f40Curse = f40After.lastEvents.find((e) => e.type === 'statusTick' && e.target === 'enemy' && e.status === 'curse');
    const f40Thorns = f40After.lastEvents.find((e) => e.type === 'statusTick' && e.target === 'enemy' && e.status === 'counter');

    expect(f1Bleed && f1Bleed.type === 'statusTick' ? f1Bleed.amount : 0).toBeGreaterThanOrEqual(8);
    expect(f40Bleed && f40Bleed.type === 'statusTick' ? f40Bleed.amount : 0).toBeGreaterThan(
      (f1Bleed && f1Bleed.type === 'statusTick' ? f1Bleed.amount : 0) * 5,
    );
    expect(f40Curse && f40Curse.type === 'statusTick' ? f40Curse.amount : 0).toBeGreaterThan(
      (f1Curse && f1Curse.type === 'statusTick' ? f1Curse.amount : 0) * 5,
    );
    expect(f40Thorns && f40Thorns.type === 'statusTick' ? f40Thorns.amount : 0).toBeGreaterThan(20);
  });

  it('shows PIERCE in skill combat preview when enemy has protectPierced status', () => {
    const state = createCombatState({
      floor: 3,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 2,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
    });

    const normalPreview = getSkillCombatPreview(state, state.skills[0]);
    expect(normalPreview.liveSummary).not.toContain('PIERCE');

    const piercedState = {
      ...state,
      enemy: { ...state.enemy, guard: 40, statuses: { ...state.enemy.statuses, protectPierced: 2 } },
    };
    const piercedPreview = getSkillCombatPreview(piercedState, piercedState.skills[0]);
    expect(piercedPreview.liveSummary).toContain('PIERCE DMG');
  });

  it('matches skill combat preview to actual damage on Cross-Combo and Guard-Break Cross-Combo', () => {
    let state = createCombatState({
      floor: 3,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 2,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.99,
    });
    // Set up STR combo x2 so casting arcane-bolt (INT) triggers Cross-Combo + intVuln
    state = {
      ...state,
      ap: 5,
      combo: { activeStat: 'STR', count: 2, crossCount: 0, maxStreak: 2 },
      enemy: { ...state.enemy, hp: 500, maxHp: 500, guard: 40 },
    };

    const crossPreview = getSkillCombatPreview(state, state.skills[2]);
    expect(crossPreview.comboRelation).toBe('cross');
    const crossMatch = crossPreview.liveSummary.match(/(\d+)\s+(?:PIERCE\s+)?DMG/);
    expect(crossMatch).not.toBeNull();
    const afterCross = castEquippedSkill(state, 2, () => 0.99);
    const crossAttackEv = afterCross.lastEvents.find((e) => e.type === 'playerAttack');
    expect(crossAttackEv && crossAttackEv.type === 'playerAttack' ? crossAttackEv.damage : -1).toBe(
      Number(crossMatch![1]),
    );

    // Set up STR combo x8 so casting arcane-bolt (INT) triggers Guard-Break Cross-Combo (PIERCE)
    const gbState = {
      ...state,
      combo: { activeStat: 'STR' as const, count: 8, crossCount: 0, maxStreak: 8 },
    };
    const gbPreview = getSkillCombatPreview(gbState, gbState.skills[2]);
    expect(gbPreview.comboRelation).toBe('cross');
    expect(gbPreview.liveSummary).toContain('PIERCE DMG');
    const gbMatch = gbPreview.liveSummary.match(/(\d+)\s+PIERCE\s+DMG/);
    expect(gbMatch).not.toBeNull();
    const afterGb = castEquippedSkill(gbState, 2, () => 0.99);
    const gbAttackEv = afterGb.lastEvents.find((e) => e.type === 'playerAttack');
    expect(gbAttackEv && gbAttackEv.type === 'playerAttack' ? gbAttackEv.damage : -1).toBe(
      Number(gbMatch![1]),
    );
  });

  it('supports 3-hit barrage combo stacks, EoA Barrage, Switch Cross-Combo reset to 0, and EoT STR Cross-Combo', () => {
    const threeHitSkill = SKILL_CATALOG.find((s) =>
      s.effects.some((e) => e.kind === 'damage' && (e.hits ?? 1) >= 3),
    );
    expect(threeHitSkill).toBeDefined();
    expect(countSkillComboSteps(threeHitSkill!.id)).toBe(3);

    // Slot 0: STR chibi with EoA Barrage (AGI 3x hit); Slot 1: MHP chibi with EoT 25% STR dmg
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-eoa-barrage' },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: 'passive-eot-str-echo' },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: 'passive-eot-ap-barrage' },
    ];
    let state = createCombatState({
      floor: 5,
      slots,
      skills: makeSkills(['swift-cut', 'slash-strike', 'arcane-bolt', 'iron-guard']),
      runLevel: 4,
      currentHp: 400,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = { ...state, ap: 6, enemy: { ...state.enemy, hp: 5000, maxHp: 5000 } };

    // Cast AGI skill -> +1 AGI + EoA Barrage (+3 AGI & 3 hits!) = AGI x4
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.combo.activeStat).toBe('AGI');
    expect(state.combo.count).toBeGreaterThanOrEqual(4);
    expect(state.lastEvents.filter((e) => e.type === 'playerAttack').length).toBeGreaterThanOrEqual(4);

    // Switch to Slot 1 (MHP archetype) -> detonates Cross-Combo & hands off seamlessly to MHP x1!
    state = switchActiveChibi(state, 1, () => 0.5);
    expect(state.combo.crossCount).toBe(1);
    expect(state.combo.count).toBe(1);
    expect(state.combo.activeStat).toBe('MHP');

    // Build AGI x2 while on Slot 1 (which has EoT 25% STR dmg), then End Turn -> EoT STR breaks AGI x2 into Cross-Combo & hands off to STR x1!
    state = { ...state, combo: { activeStat: 'AGI', count: 2, crossCount: 1, maxStreak: 4 } };
    const afterEnd = endPlayerTurn(state, () => 0.5);
    expect(afterEnd.lastEvents.some((e) => e.type === 'crossCombo' && e.fromStat === 'AGI' && e.toStat === 'STR')).toBe(true);
    expect(afterEnd.combo.count).toBe(1);
    expect(afterEnd.combo.activeStat).toBe('STR');
  });

  it('applies iron-citadel Ascension playerPiercePct bonus to both preview and actual damage vs guarded enemies', () => {
    const baseState = createCombatState({
      floor: 5,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 4,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.99,
    });
    const guardedBase = {
      ...baseState,
      enemy: { ...baseState.enemy, hp: 500, maxHp: 500, guard: 80 },
    };
    const citadelState = createCombatState({
      floor: 5,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 4,
      currentHp: 300,
      relicIds: [],
      ascensionModifiers: ['iron-citadel'],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.99,
    });
    const guardedCitadel = {
      ...citadelState,
      enemy: { ...citadelState.enemy, hp: 500, maxHp: 500, guard: 80 },
    };

    const basePreview = getSkillCombatPreview(guardedBase, guardedBase.skills[0]);
    const citadelPreview = getSkillCombatPreview(guardedCitadel, guardedCitadel.skills[0]);
    const basePreviewDmg = Number(basePreview.liveSummary.match(/(\d+)\s+(?:PIERCE\s+)?DMG/)![1]);
    const citadelPreviewDmg = Number(citadelPreview.liveSummary.match(/(\d+)\s+(?:PIERCE\s+)?DMG/)![1]);
    expect(citadelPreviewDmg).toBeGreaterThan(basePreviewDmg);

    const afterCitadel = castEquippedSkill(guardedCitadel, 0, () => 0.99);
    const atkEv = afterCitadel.lastEvents.find((e) => e.type === 'playerAttack');
    expect(atkEv && atkEv.type === 'playerAttack' ? atkEv.damage : -1).toBe(citadelPreviewDmg);
  });

  it('updates playerMaxHp and preserves HP ratio when switching to/from a chibi with MHP% passive', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: 'passive-mhp-master' },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 3,
      slots,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 3,
      currentHp: 9999,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });
    // Drop HP to 50%
    const initialMaxHp = state.playerMaxHp;
    const halfHp = Math.round(initialMaxHp * 0.5);
    state = { ...state, ap: 5, playerHp: halfHp };

    // Switch to Slot 1 (has mhpMaster +10% MHP)
    const onTank = switchActiveChibi(state, 1, () => 0.5);
    expect(onTank.playerMaxHp).toBeGreaterThan(initialMaxHp);
    expect(onTank.playerMaxHp).toBe(onTank.stats.maxHp);
    expect(Math.abs(onTank.playerHp / onTank.playerMaxHp - 0.5)).toBeLessThan(0.02);

    // Switch back to Slot 0 -> returns to original maxHp and ~50% HP (no free heal exploit)
    const backToLead = switchActiveChibi(onTank, 0, () => 0.5);
    expect(backToLead.playerMaxHp).toBe(initialMaxHp);
    expect(Math.abs(backToLead.playerHp - halfHp)).toBeLessThanOrEqual(1);
  });

  it('stops multi-hit enemy attacks immediately when the enemy dies to Counter / Protect Counter', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: 'passive-protect-counter' },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 3,
      slots,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 3,
      currentHp: 200,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });
    state = {
      ...state,
      playerHp: 100,
      playerGuard: 120,
      playerStatuses: { bleed: 2 },
      enemy: {
        ...state.enemy,
        hp: 10,
        intent: {
          kind: 'debuff',
          damage: 30,
          hits: 3,
          guard: 0,
          status: 'curse',
          statusStacks: 2,
          label: 'Tri-Strike Hex',
        },
      },
    };

    const afterTurn = endPlayerTurn(state, () => 0.5);
    expect(afterTurn.outcome).toBe('victory');
    expect(afterTurn.enemy.hp).toBe(0);
    // Only the 1st hit occurred before protect-counter killed the enemy
    const enemyAttackEvents = afterTurn.lastEvents.filter((e) => e.type === 'enemyAttack');
    expect(enemyAttackEvents).toHaveLength(1);
    // No post-mortem debuff or player DoT tick after enemy died
    expect(afterTurn.playerStatuses.curse).toBeUndefined();
    expect(afterTurn.playerHp).toBe(100);
  });

  it('syncs Second Chance charges with the active chibi slot without infinite revive on re-switch', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: 'passive-second-chance' },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 3,
      slots,
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 3,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    // Slot 0 has no Second Chance
    expect(state.secondChanceCharges).toBe(0);

    // Switch to Slot 1 -> gains Second Chance (1 charge)
    state = { ...state, ap: 5 };
    state = switchActiveChibi(state, 1, () => 0.5);
    expect(state.secondChanceCharges).toBe(1);

    // Switch to Slot 2 (no Second Chance) -> active charges become 0
    state = switchActiveChibi(state, 2, () => 0.5);
    expect(state.secondChanceCharges).toBe(0);

    // Switch back to Slot 1 (unused) -> charge is restored (1)
    state = switchActiveChibi(state, 1, () => 0.5);
    expect(state.secondChanceCharges).toBe(1);

    // Consume Slot 1's Second Chance on lethal enemy turn
    state = {
      ...state,
      playerHp: 5,
      playerGuard: 0,
      enemy: {
        ...state.enemy,
        intent: { kind: 'nuke', damage: 500, hits: 1, guard: 0, label: 'Lethal Nuke' },
      },
    };
    state = endPlayerTurn(state, () => 0.5);
    expect(state.outcome).toBe('ongoing');
    expect(state.secondChanceCharges).toBe(0);

    // Switching away and back to Slot 1 must NOT refresh spent Second Chance charges
    state = { ...state, ap: 5 };
    state = switchActiveChibi(state, 0, () => 0.5);
    state = switchActiveChibi(state, 1, () => 0.5);
    expect(state.secondChanceCharges).toBe(0);
  });

  it('keeps Combo separate from Jobmania Sigils, stacks Sigils on enemy persistently, and detonates on matching stat damage', () => {
    // Slot 0: azure-esper (INT), Slot 1: solar-striker (STR, Switch = Crimson Rush STR dmg), Slot 2: frost-vanguard (MHP, Switch = Iron Aegis Guard only)
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'azure-esper', stars: 1, inheritedPassiveId: null },
      { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: null },
      { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 3,
      slots,
      skills: makeSkills(['slash-strike', 'blood-surge', 'battle-focus', 'iron-guard']),
      runLevel: 5,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = {
      ...state,
      ap: 8,
      enemy: { ...state.enemy, hp: 5000, maxHp: 5000, guard: 200 },
    };

    // 1. Regular skill (slash-strike) and Basic Strike build Combo, NOT Sigils!
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.combo.count).toBe(1);
    expect(getCombatSigils(state)).toEqual({ STR: 0, AGI: 0, INT: 0, MHP: 0 });
    state = useBasicAttack(state, () => 0.5);
    expect(getCombatSigils(state)).toEqual({ STR: 0, AGI: 0, INT: 0, MHP: 0 });

    // 2. Sigil skills stack marks on enemy.statuses (Blood Surge +3 STR Combo hits STR x4 milestone +1 Sigil & plants +2 STR, Battle Focus +2 STR, Iron Guard +2 MHP)
    expect(getSkillCombatPreview(state, state.skills[1]).liveSummary).toContain('+2 STR Sigil');
    state = castEquippedSkill(state, 1, () => 0.5); // +2 STR Sigil (+1 from STR x4 milestone = 3)
    state = castEquippedSkill(state, 2, () => 0.5); // +2 STR Sigil -> 5 total
    state = castEquippedSkill(state, 3, () => 0.5); // +2 MHP Sigil
    expect(state.enemy.statuses.strSigil).toBe(5);
    expect(state.enemy.statuses.mhpSigil).toBe(2);

    // Sigils do NOT decay at end of turn!
    state = endPlayerTurn(state, () => 0.5);
    expect(state.enemy.statuses.strSigil).toBe(5);
    expect(state.enemy.statuses.mhpSigil).toBe(2);

    // Cast Blood Surge again after cooldown ticks -> stacks up to 7 STR Sigils!
    state = endPlayerTurn(state, () => 0.5);
    state = castEquippedSkill(state, 1, () => 0.5); // +2 STR Sigil -> 7 total
    expect(state.enemy.statuses.strSigil).toBe(7);

    // 3. Switching to frost-vanguard (Iron Aegis = Guard +2 MHP Sigil, NO MHP damage) must NOT waste MHP Sigils and adds +2 MHP Sigil!
    expect(getSwitchShatterPreview(state, 2).stacks).toBe(0);
    state = switchActiveChibi(state, 2, () => 0.5);
    expect(state.enemy.statuses.mhpSigil).toBe(4);
    expect(state.enemy.statuses.strSigil).toBe(7);

    // 4. Switching to solar-striker (Crimson Rush = STR dmg) DETONATES all 7 STR Sigils & pierces Guard!
    expect(getSwitchShatterPreview(state, 1)).toEqual({ stat: 'STR', stacks: 7, bonusPct: 140, isOmni: false });
    const guardBefore = state.enemy.guard;
    const afterDetonate = switchActiveChibi(state, 1, () => 0.5);
    expect(afterDetonate.enemy.statuses.strSigil).toBeUndefined();
    expect(afterDetonate.enemy.statuses.mhpSigil).toBe(4); // untouched!
    expect(
      afterDetonate.lastEvents.some(
        (e) =>
          e.type === 'sigilShatter' &&
          e.stat === 'STR' &&
          e.stacks === 7 &&
          e.maxOverbreak === true &&
          e.damage > 0,
      ),
    ).toBe(true);
    // Detonation burst bypassed enemy Guard!
    const pierceBurst = afterDetonate.lastEvents.find((e) => e.type === 'playerAttack' && e.pierced);
    expect(pierceBurst).toBeDefined();
    expect(afterDetonate.enemy.guard).toBeLessThanOrEqual(guardBefore);
  });

  it('detonates MHP Sigils at ~4% MHP/stack piercing Guard and supports Sigil Weaver, Overcharge, Conduit & Omni Detonator', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: 'passive-sigil-weaver' },
      { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: 'passive-sigil-amp' },
      { chibiId: 'chrono-maiden', stars: 1, inheritedPassiveId: 'passive-sigil-omni' },
    ];
    let state = createCombatState({
      floor: 4,
      slots,
      skills: makeSkills(['iron-guard', 'retribution-slam', 'evasive-roll', 'blood-surge']),
      runLevel: 5,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = { ...state, ap: 10, enemy: { ...state.enemy, hp: 5000, maxHp: 5000, guard: 500 } };

    // Basic Strike with Sigil Weaver hits first, then plants +1 STR Sigil
    state = useBasicAttack(state, () => 0.5);
    expect(state.enemy.statuses.strSigil).toBe(1);

    // Iron Guard plants +2 MHP Sigil (twice -> stackable, plus Retribution Slam detonates MHP Sigils then plants +2!)
    state = castEquippedSkill(state, 0, () => 0.5); // +2 MHP Sigil
    expect(state.enemy.statuses.mhpSigil).toBe(2);

    // Switch to Slot 1 (Sigil Overcharge +50% + Iron Aegis +2 MHP Combo hits MHP x4 minor +1 MHP Sigil & +2 MHP Sigil -> 5 total!)
    state = switchActiveChibi(state, 1, () => 0.5);
    const preview = getSkillCombatPreview(state, state.skills[1]);
    expect(preview.liveSummary).toContain('DETONATE ×5');
    state = castEquippedSkill(state, 1, () => 0.5);
    // 5 MHP Sigils detonated, then Retribution Slam planted 2 new MHP Sigils!
    expect(state.enemy.statuses.mhpSigil).toBe(2);
    expect(state.lastEvents.some((e) => e.type === 'sigilShatter' && e.stat === 'MHP' && e.stacks === 5)).toBe(true);

    // Also add +2 AGI Sigil, then switch to Slot 2 (Omni Detonator + Arcane Pulse INT dmg) -> detonates ALL remaining Sigils (STR + MHP + AGI)!
    state = castEquippedSkill(state, 2, () => 0.5); // +2 AGI Sigil
    const omniPreview = getSwitchShatterPreview(state, 2);
    expect(omniPreview.isOmni).toBe(true);
    expect(omniPreview.stacks).toBeGreaterThanOrEqual(5);

    // Omni Detonator detonated all existing STR+MHP+AGI Sigils, then Arcane Pulse planted +1 fresh INT Sigil!
    const afterOmni = switchActiveChibi(state, 2, () => 0.5);
    expect(getCombatSigils(afterOmni)).toEqual({ STR: 0, AGI: 0, INT: 1, MHP: 0 });
    expect(afterOmni.lastEvents.some((e) => e.type === 'sigilShatter' && e.maxOverbreak)).toBe(true);
  });

  it('triggers Sigil marks across Equipment Set Synergies, Relics, and reworked Trait Passives / Switch Skills', () => {
    // 4pc Crimson Fury gear plants +1 STR Sigil/turn; relic-exorcist-seal plants +1 MHP & +1 INT Sigil/turn;
    // Slot 0 has passive-frost-sigil (+2 MHP Sigil/turn), Slot 1 has passive-abyss-sigil (+2 INT Sigil on Switch In),
    // Slot 2 is frost-vanguard (Iron Aegis plants +2 MHP Sigil on Switch In!)
    const crimsonGear: OwnedEquipmentItem[] = EQUIPMENT_CATALOG.filter((e) => e.setTrait === 'crimson')
      .slice(0, 4)
      .map((e, idx) => ({ uid: `crim-${idx}`, defId: e.id, level: 5, enhance: 0 }));

    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: 'passive-frost-sigil' },
      { chibiId: 'azure-esper', stars: 1, inheritedPassiveId: 'passive-abyss-sigil' },
      { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: null },
    ];

    let state = createCombatState({
      floor: 3,
      slots,
      equippedGear: crimsonGear,
      skills: makeSkills(['slash-strike', 'arcane-bolt', 'shield-bash', 'swift-cut']),
      runLevel: 4,
      currentHp: 400,
      relicIds: ['relic-exorcist-seal', 'relic-detonator-core'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });

    // Turn 1 Start: 4pc Crimson (+1 STR) + Echo passive-frost-sigil (+1 MHP @ 70%) + relic-exorcist-seal (+1 MHP, +1 INT)
    expect(state.enemy.statuses.strSigil).toBe(1);
    expect(state.enemy.statuses.mhpSigil).toBe(2);
    expect(state.enemy.statuses.intSigil).toBe(1);

    // Switch to Slot 1 (azure-esper: Mend Wave [+2 INT Combo, +2 INT Sigil] + Echo Abyssal Seal [+1 INT Sigil] + Detonator Core [+1 INT Sigil] = 5 INT Sigils!)
    state = { ...state, ap: 6, enemy: { ...state.enemy, hp: 5000, maxHp: 5000 } };
    state = switchActiveChibi(state, 1, () => 0.5);
    expect(state.enemy.statuses.intSigil).toBe(5);

    // Cast Arcane Bolt -> advances INT x3 (+1 INT Sigil -> 6) and detonates all 6 INT Sigils with +40% Detonator Core burst bonus!
    const afterInt = castEquippedSkill(state, 1, () => 0.5);
    expect(afterInt.enemy.statuses.intSigil).toBeUndefined();
    expect(afterInt.lastEvents.some((e) => e.type === 'sigilShatter' && e.stat === 'INT' && e.stacks === 6)).toBe(true);

    // Switch to Slot 2 (frost-vanguard with Iron Aegis [+2 MHP] + relic-detonator-core [+1 MHP]) -> stacks MHP Sigils to 5!
    const afterTankSwitch = switchActiveChibi(afterInt, 2, () => 0.5);
    expect(afterTankSwitch.enemy.statuses.mhpSigil).toBe(5);
  });

  it('converts healing into Guard (Protective Heal) and excess Overheal into piercing damage (Offensive Heal) including Injury & EoA', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'azure-esper', stars: 3, inheritedPassiveId: 'passive-offensive-heal' },
      { chibiId: 'frost-vanguard', stars: 3, inheritedPassiveId: 'passive-protective-heal' },
      { chibiId: 'solar-striker', stars: 3, inheritedPassiveId: 'passive-eoa-mend' },
    ];
    let state = createCombatState({
      floor: 4,
      slots,
      skills: makeSkills(['mend-light', 'radiant-verdict', 'sanctuary-aegis', 'time-travel']),
      runLevel: 5,
      currentHp: 120,
      relicIds: ['relic-sacred-censers', 'relic-paladin-chalice'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = {
      ...state,
      ap: 8,
      playerHp: Math.max(10, state.playerMaxHp - 200),
      playerGuard: 0,
      enemy: { ...state.enemy, hp: 5000, maxHp: 5000, guard: 400 },
    };

    // Missing 200 HP: Mend Light heals HP and Protective Heal grants Guard, no Overheal yet
    const injuredMissingBefore = state.playerHp;
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.playerHp).toBeGreaterThan(injuredMissingBefore);
    expect(state.playerGuard).toBeGreaterThan(0);

    // At Full HP: Radiant Verdict produces pure Overheal -> Offensive Heal blasts enemy HP bypassing Guard!
    state = {
      ...state,
      playerHp: state.playerMaxHp,
      playerGuard: 0,
      enemy: { ...state.enemy, hp: 5000, maxHp: 5000, guard: 400 },
    };
    const previewFull = getSkillCombatPreview(state, state.skills[1]);
    expect(previewFull.liveSummary).toContain('OVERHEAL');
    expect(previewFull.liveSummary).toContain('PIERCE');

    const enemyHpBefore = state.enemy.hp;
    const afterVerdict = castEquippedSkill(state, 1, () => 0.5);
    const offEv = afterVerdict.lastEvents.find((e) => e.type === 'offensiveHeal');
    expect(offEv).toBeDefined();
    expect(offEv && offEv.type === 'offensiveHeal' ? offEv.damage : 0).toBeGreaterThan(0);
    expect(afterVerdict.enemy.hp).toBe(enemyHpBefore - (offEv && offEv.type === 'offensiveHeal' ? offEv.damage : 0));
    // Piercing overheal leaves enemy Guard intact
    expect(afterVerdict.enemy.guard).toBe(400);
    expect(afterVerdict.playerGuard).toBeGreaterThan(0);

    // Injury reduces heal & thus Offensive Heal output
    const injuredState = {
      ...state,
      playerStatuses: { injury: 2 },
      skills: makeSkills(['mend-light', 'radiant-verdict', 'sanctuary-aegis', 'time-travel']),
    };
    const afterInjuredVerdict = castEquippedSkill(injuredState, 1, () => 0.5);
    const injuredOffEv = afterInjuredVerdict.lastEvents.find((e) => e.type === 'offensiveHeal');
    expect(injuredOffEv && injuredOffEv.type === 'offensiveHeal' ? injuredOffEv.damage : 999999).toBeLessThan(
      offEv && offEv.type === 'offensiveHeal' ? offEv.damage : 0,
    );

    // Switching to Slot 2 (passive-eoa-mend) at Full HP triggers EoA Heal -> Relic Offensive Heal + Relic Protective Guard
    const afterEoASwitch = switchActiveChibi(afterVerdict, 2, () => 0.5);
    expect(afterEoASwitch.lastEvents.some((e) => e.type === 'offensiveHeal')).toBe(true);
    expect(afterEoASwitch.playerGuard).toBeGreaterThan(afterVerdict.playerGuard);
  });

  it('Time Travel consumes all remaining AP to run N cycles of EoT passives, Regen/Overheal, Bleed/Curse overtime, and CD reduction without enemy retaliation', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 4, inheritedPassiveId: 'passive-eot-mend' }, // eot-str-echo (EoT DMG) + eot-mend (EoT Heal)
      { chibiId: 'azure-esper', stars: 4, inheritedPassiveId: 'passive-eot-bleed' },
      { chibiId: 'frost-vanguard', stars: 4, inheritedPassiveId: 'passive-eot-curse' },
    ];
    let state = createCombatState({
      floor: 5,
      slots,
      skills: makeSkills(['time-travel', 'crimson-cleave', 'void-curse', 'star-mend']),
      runLevel: 6,
      currentHp: 500,
      relicIds: ['relic-sacred-censers', 'relic-paladin-chalice'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    // Full HP, 4 AP, enemy has Bleed 3 & Curse 3, other skills on 3-turn cooldown
    state = {
      ...state,
      ap: 4,
      turn: 1,
      playerHp: state.playerMaxHp,
      playerGuard: 0,
      playerStatuses: { regen: 3 },
      skills: state.skills.map((sk, idx) => (idx === 0 ? sk : { ...sk, currentCooldown: 3 })),
      enemy: {
        ...state.enemy,
        hp: 8000,
        maxHp: 8000,
        guard: 300,
        statuses: { bleed: 3, curse: 3 },
      },
    };

    const preview = getSkillCombatPreview(state, state.skills[0]);
    expect(preview.liveSummary).toContain('TIME SKIP ×4');

    const afterTT = castEquippedSkill(state, 0, () => 0.5);
    // Consumed all 4 AP -> ap becomes 0, turn skipped 4 times -> turn 5
    expect(afterTT.ap).toBe(0);
    expect(afterTT.turn).toBe(5);
    // Player took zero enemy damage while enemy took EoT Damage + Bleed/Curse ticks + Offensive Heal Overheal ticks!
    expect(afterTT.playerHp).toBe(state.playerMaxHp);
    expect(afterTT.playerGuard).toBeGreaterThan(0);
    expect(afterTT.lastEvents.some((e) => e.type === 'timeTravel' && e.cycles === 4 && e.spentAp === 4)).toBe(true);
    expect(afterTT.lastEvents.filter((e) => e.type === 'offensiveHeal').length).toBeGreaterThanOrEqual(4);
    expect(afterTT.lastEvents.filter((e) => e.type === 'statusTick' && e.status === 'bleed').length).toBeGreaterThanOrEqual(3);
    expect(afterTT.lastEvents.filter((e) => e.type === 'statusTick' && e.status === 'curse').length).toBeGreaterThanOrEqual(3);
    expect(afterTT.lastEvents.some((e) => e.type === 'enemyAttack')).toBe(false);
    // Other skills reduced cooldowns by 4 -> 0, while Time Travel itself stays on its 3T cooldown
    expect(afterTT.skills[0].currentCooldown).toBe(3);
    expect(afterTT.skills[1].currentCooldown).toBe(0);
    expect(afterTT.skills[2].currentCooldown).toBe(0);
  });

  it('stacks non-decaying Action Buffs, amplifies via Blessing Amplifier / Command Banner, and detonates into a multi-hit Barrage', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 3, inheritedPassiveId: 'passive-buff-amp' },
      { chibiId: 'frost-vanguard', stars: 3, inheritedPassiveId: 'passive-buff-overdrive' },
      { chibiId: 'azure-esper', stars: 3, inheritedPassiveId: 'passive-switch-action-buff' },
    ];
    let state = createCombatState({
      floor: 4,
      slots,
      skills: makeSkills(['overdrive-stance', 'slash-strike', 'celestial-blessing', 'harmonic-barrage']),
      runLevel: 5,
      currentHp: 400,
      relicIds: ['relic-war-banner'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = { ...state, ap: 6, enemy: { ...state.enemy, hp: 6000, maxHp: 6000, guard: 50 } };

    // relic-war-banner (+2 start Action Buff) + gainBonus (+1 buff-amp) = 3 STR ACT at start!
    expect(state.playerStatuses.strAction).toBe(3);

    // Overdrive Stance (+2 STR ACT +1 gainBonus = +3, +2 STR Up +1 gainBonus = +3, +Guard) does NOT consume STR ACT!
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.playerStatuses.strAction).toBe(6);
    expect(state.playerStatuses.strUp).toBe(3);

    // Passing turn keeps STR Action Buff intact while Normal Buff strUp decays by 1
    state = endPlayerTurn(state, () => 0.99);
    expect(state.playerStatuses.strAction).toBe(6);
    expect(state.playerStatuses.strUp).toBe(2);

    // Preview shows BARRAGE ×6 on Slash Strike
    const slashPreview = getSkillCombatPreview(state, state.skills[1]);
    expect(slashPreview.liveSummary).toContain('BARRAGE ×6');

    // Casting Slash Strike reaches STR x4 milestone (+1 STR ACT amplified by +1 gainBonus -> 8 total Barrage hits!)
    const afterSlash = castEquippedSkill(state, 1, () => 0.5);
    expect(afterSlash.playerStatuses.strAction).toBeUndefined();
    const atkEvents = afterSlash.lastEvents.filter((e) => e.type === 'playerAttack');
    expect(atkEvents.length).toBeGreaterThanOrEqual(7);
    const barrageEv = afterSlash.lastEvents.find((e) => e.type === 'buffBarrage');
    expect(barrageEv).toBeDefined();
    expect(barrageEv && barrageEv.type === 'buffBarrage' ? barrageEv.hits : 0).toBe(8);
    expect(barrageEv && barrageEv.type === 'buffBarrage' ? barrageEv.isOvertime : true).toBe(false);
  });

  it('triggers Overtime Buff Barrage on Time Travel without consuming Action Buffs, then detonates Harmonic Barrage finisher', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 4, inheritedPassiveId: 'passive-eot-buff-barrage' },
      { chibiId: 'azure-esper', stars: 4, inheritedPassiveId: 'passive-switch-action-buff' },
      { chibiId: 'frost-vanguard', stars: 4, inheritedPassiveId: 'passive-buff-overdrive' },
    ];
    let state = createCombatState({
      floor: 5,
      slots,
      skills: makeSkills(['celestial-blessing', 'time-travel', 'harmonic-barrage', 'overdrive-stance']),
      runLevel: 6,
      currentHp: 500,
      relicIds: ['relic-chrono-metronome'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = { ...state, ap: 6, enemy: { ...state.enemy, hp: 9000, maxHp: 9000 } };

    // Celestial Blessing (+3 STR ACT, +1 STR/AGI/INT Up, +2 Regen) -> 8 total buff stacks!
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(getActiveBuffStacks(state.playerStatuses)).toBeGreaterThanOrEqual(8);

    // Set remaining AP = 3 and cast Time Travel -> 3 cycles of Overtime Aura Barrage + Aura Metronome without eating strAction!
    state = { ...state, ap: 3 };
    const afterTT = castEquippedSkill(state, 1, () => 0.5);
    const otBarrages = afterTT.lastEvents.filter((e) => e.type === 'buffBarrage' && e.isOvertime);
    expect(otBarrages.length).toBeGreaterThanOrEqual(3);
    // strAction remained unconsumed during Time Travel!
    expect(afterTT.playerStatuses.strAction).toBe(3);

    // Switch to Slot 1 (Echo Tactical Catalyst @ 70% -> +2 INT ACT total) then cast Harmonic Barrage with buff stacks!
    state = { ...afterTT, ap: 4 };
    state = switchActiveChibi(state, 1, () => 0.5);
    expect(state.playerStatuses.intAction).toBe(2);

    // Grant AGI ACT & cast Harmonic Barrage (AGI) -> hits scale from activeBuffs + AGI ACT Barrage overload!
    state = { ...state, playerStatuses: { ...state.playerStatuses, agiAction: 3 } };
    const hbPreview = getSkillCombatPreview(state, state.skills[2]);
    expect(hbPreview.liveSummary).toContain('BARRAGE ×3');
    const afterHB = castEquippedSkill(state, 2, () => 0.5);
    expect(afterHB.playerStatuses.agiAction).toBeUndefined();
    expect(afterHB.lastEvents.some((e) => e.type === 'buffBarrage' && e.stat === 'AGI' && !e.isOvertime)).toBe(true);
  });

  it('heals from the final stack of regen on normal turn end before decaying regen to 0 (consistent with Time Travel)', () => {
    let state = createCombatState({
      floor: 2,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 2,
      currentHp: 120,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });
    // Enemy guards instead of dealing damage so we can isolate regen healing cleanly
    state = {
      ...state,
      playerHp: Math.max(10, state.playerMaxHp - 60),
      playerStatuses: { regen: 1 },
      enemy: {
        ...state.enemy,
        intent: { kind: 'guard', damage: 0, hits: 0, guard: 20, label: 'Guard' },
      },
    };
    const hpBefore = state.playerHp;
    const afterTurn = endPlayerTurn(state, () => 0.5);

    expect(afterTurn.playerHp).toBeGreaterThan(hpBefore);
    expect(afterTurn.playerStatuses.regen).toBeUndefined();
    expect(afterTurn.lastEvents.some((e) => e.type === 'playerHeal' && e.amount > 0)).toBe(true);
  });

  it('enforces MAX_SIGIL_STACKS (20) on bonusSigilGain passives during basic attack and skill casts', () => {
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: 'passive-sigil-weaver' },
      { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: null },
      { chibiId: 'azure-esper', stars: 1, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 3,
      slots,
      skills: makeSkills(['iron-guard', 'slash-strike', 'arcane-bolt', 'swift-cut']),
      runLevel: 3,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    // Start at 20 STR Sigils and cast a non-STR skill (iron-guard) so STR Sigils aren't detonated, then Sigil Weaver tries to plant +1 STR Sigil
    state = {
      ...state,
      ap: 5,
      enemy: { ...state.enemy, hp: 5000, maxHp: 5000, statuses: { strSigil: 20 } },
    };
    const afterCast = castEquippedSkill(state, 0, () => 0.5);
    expect(afterCast.enemy.statuses.strSigil).toBe(20);
  });

  it('supports Jobmania 0-AP Catalysts, Artifact Combo Synergies, 10-Combo Break, and Seamless Cross-Combo Handoff', () => {
    const slots = makeSlots();
    // Crimson Fang (+1 STR Combo) + Sovereign Crown (All-Stat Master)
    expect(countSkillComboSteps('blood-surge')).toBe(3);
    expect(countSkillComboSteps('blood-surge', ['relic-crimson-fang'])).toBe(4);
    expect(countSkillComboSteps('vital-fortify', ['relic-titan-heart'])).toBe(4);

    let state = createCombatState({
      floor: 10,
      slots,
      skills: makeSkills(['blood-surge', 'zero-spark', 'vital-fortify', 'slash-strike']),
      runLevel: 8,
      currentHp: 600,
      relicIds: ['relic-crimson-fang', 'relic-boss-crown'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    // Sovereign Crown grants All-Stat Master (-1 to all 4 stat thresholds)
    expect(getComboMilestoneThresholds(state, 'STR')).toEqual({ minor: 3, major: 7 });
    expect(getComboMilestoneThresholds(state, 'MHP')).toEqual({ minor: 3, major: 7 });
    expect(getComboMilestoneThresholds(state, 'INT')).toEqual({ minor: 2, major: 5 });

    // Cast 0-AP Blood Surge (+4 STR Combo with Crimson Fang) -> hits STR x3 minor (+2 STR Up, +1 STR ACT, +1 STR Sigil)
    state = {
      ...state,
      enemy: { ...state.enemy, hp: 50000, maxHp: 50000, guard: 200, statuses: { strUp: 2, counter: 3 } },
    };
    const apStart = state.ap;
    state = castEquippedSkill(state, 0, () => 0.5);
    expect(state.ap).toBe(apStart);
    expect(state.combo).toMatchObject({ activeStat: 'STR', count: 4 });
    expect(state.playerStatuses.strAction).toBeGreaterThanOrEqual(1);

    // Push to x10 Combo -> Universal Jobmania 10-Combo Break strips enemy buffs, inflicts Pierce+Dizzy, -1 CD & Free Switch
    state = { ...state, combo: { activeStat: 'STR', count: 9, crossCount: 0, maxStreak: 9 } };
    const apBeforeTen = state.ap;
    state = castEquippedSkill(state, 3, () => 0.5); // slash-strike (+1 base +1 Crimson Fang = +2 -> crosses 10!)
    expect(state.combo.count).toBe(11);
    expect(state.enemy.statuses.strUp).toBeUndefined();
    expect(state.enemy.statuses.counter).toBeUndefined();
    expect(state.enemy.statuses.protectPierced).toBeGreaterThanOrEqual(2);
    expect(state.enemy.statuses.dizzy).toBeGreaterThanOrEqual(1);
    expect(state.switchCost).toBe(0);
    expect(state.ap).toBe(apBeforeTen - 1); // x10 Break dispels & resets switch/CD without flooding AP

    // Verify AP economy guardrails: MAX_COMBAT_AP (8) & MAX_BONUS_AP_PER_TURN (4)
    let capState = createCombatState({
      floor: 10,
      slots,
      skills: makeSkills(['mana-surge', 'chrono-step', 'supplement', 'zero-spark']),
      runLevel: 8,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
    });
    capState = { ...capState, enemy: { ...capState.enemy, hp: 50000, maxHp: 50000 } };
    // Cast Mana Surge (+2 AP), Chrono Step (+1 AP), Overclock Pulse (+1 AP), Zero Spark (+1 AP) = +5 raw -> capped to +4/turn and <= 8 total
    capState = castEquippedSkill(capState, 0, () => 0.5);
    capState = castEquippedSkill(capState, 1, () => 0.5);
    capState = castEquippedSkill(capState, 2, () => 0.5);
    capState = castEquippedSkill(capState, 3, () => 0.5);
    expect(capState.bonusApGainedThisTurn).toBeLessThanOrEqual(4);
    expect(capState.ap).toBeLessThanOrEqual(8);

    // Seamless Cross-Combo Handoff: cast 0-AP Zero Spark (AGI) onto STR x11 -> Guard Break Cross + hands off to AGI x1!
    const crossPreview = getSkillCombatPreview(state, state.skills[1]);
    expect(crossPreview.comboRelation).toBe('cross');
    expect(crossPreview.willGuardBreak).toBe(true);
    state = castEquippedSkill(state, 1, () => 0.5);
    expect(state.enemy.guard).toBe(0);
    expect(state.combo.activeStat).toBe('AGI');
    expect(state.combo.count).toBe(1);
    expect(state.combo.crossCount).toBe(1);

    // Singularity Prism grants Combo Blend & +5%/stack combo power amp
    const prismState = createCombatState({
      floor: 10,
      slots,
      skills: makeSkills(['slash-strike', 'swift-cut', 'arcane-bolt', 'shield-bash']),
      runLevel: 8,
      currentHp: 600,
      relicIds: ['relic-boss-prism'],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    const blended = {
      ...prismState,
      combo: { activeStat: 'STR' as const, count: 3, crossCount: 0, maxStreak: 3 },
      enemy: { ...prismState.enemy, hp: 50000, maxHp: 50000 },
    };
    expect(getSkillCombatPreview(blended, blended.skills[1]).comboRelation).toBe('continue');
    expect(getComboPowerMultiplier(blended.combo, [], ['relic-boss-prism'])).toBeCloseTo(1 + 2 * 0.12, 4);
  });

  it('guarantees every ★6 Overlord (21) and ★7 Apex (12) passive has direct Combo synergy and executes compound bonuses in combat', () => {
    const COMBO_TRIGGERS = new Set<PassiveTrigger>([
      'strMaster',
      'agiMaster',
      'intMaster',
      'mhpMaster',
      'statExtraCombo',
      'comboPowerAmp',
      'comboBlend',
      'comboSwitchReset',
      'onCrossComboBurst',
      'onCrossComboAp',
      'onCrossComboHaste',
      'onCrossComboGuard',
      'eoaDamage',
      'eoaBarrage',
      'eotDamage',
      'eotApBarrage',
      'eotBuffBarrage',
    ]);

    for (const id of SIX_STAR_CHIBI_IDS) {
      const def = getChibiById(id);
      const passive = getPassiveById(def.passiveId);
      const expanded = expandPassiveEffects([passive]);
      expect(expanded.length, `★6 ${id} (${passive.id}) should have compound synergy`).toBeGreaterThanOrEqual(2);
      expect(
        expanded.some((e) => COMBO_TRIGGERS.has(e.trigger)),
        `★6 ${id} (${passive.id}) must connect to at least one Jobmania Combo engine`,
      ).toBe(true);
    }

    for (const id of SEVEN_STAR_CHIBI_IDS) {
      const def = getChibiById(id);
      const passive = getPassiveById(def.passiveId);
      const expanded = expandPassiveEffects([passive]);
      expect(passive.archetype, `★7 ${id} passive archetype must match chibi archetype`).toBe(def.archetype);
      expect(expanded.length, `★7 ${id} (${passive.id}) must have 3+ compound Apex effects`).toBeGreaterThanOrEqual(3);
      expect(
        expanded.some((e) => COMBO_TRIGGERS.has(e.trigger)),
        `★7 ${id} (${passive.id}) must connect to a Jobmania Combo engine`,
      ).toBe(true);
    }

    // Live combat check: ★7 Monochrome Saint (INT Overheal God: 140% Overheal + +60% Heal + EoA 65% INT Heal + INT Master + +1 INT Combo)
    const saintSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'monochrome-saint', stars: 7, inheritedPassiveId: null },
      { chibiId: 'amethyst-dracomech', stars: 7, inheritedPassiveId: null },
      { chibiId: 'prism-seraph', stars: 7, inheritedPassiveId: null },
    ];
    let state = createCombatState({
      floor: 10,
      slots: saintSlots,
      skills: makeSkills(['arcane-bolt', 'radiant-verdict', 'slash-strike', 'shield-bash']),
      runLevel: 20,
      currentHp: 999999,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    // INT Master active -> INT thresholds are 2/5; Arcane Bolt gains +1 INT Combo -> +2 INT Combo!
    expect(getComboMilestoneThresholds(state, 'INT')).toEqual({ minor: 2, major: 5 });
    expect(countSkillComboSteps('arcane-bolt', [], getActivePassives(state))).toBe(2);
    state = { ...state, enemy: { ...state.enemy, hp: 50000, maxHp: 50000, guard: 500 } };
    // Arcane Bolt (+2 INT Combo) + EoA 65% INT Heal (+1 INT Combo) = INT x3 in a single cast!
    const afterBolt = castEquippedSkill(state, 0, () => 0.5);
    expect(afterBolt.combo).toMatchObject({ activeStat: 'INT', count: 3 });
    // EoA 65% INT Heal at full HP triggers 140% Offensive Overheal piercing damage!
    expect(afterBolt.lastEvents.some((e) => e.type === 'offensiveHeal' && e.damage > 0)).toBe(true);

    // Switch to ★7 Amethyst Dracomech (MHP Omni-Sigil + MHP Master + +1 MHP Combo) -> MHP thresholds 3/7 & Shield Bash = +3 MHP Combo
    const afterSwitch = switchActiveChibi(afterBolt, 1, () => 0.5);
    expect(getComboMilestoneThresholds(afterSwitch, 'MHP')).toEqual({ minor: 3, major: 7 });
    expect(countSkillComboSteps('shield-bash', [], getActivePassives(afterSwitch))).toBe(3);
  });

  it('connects all 12 Switch Abilities (+2/+3 Combo) and all Switch Passives to Combo, executing Cross-Combo before Switch Attack', () => {
    for (const sw of SWITCH_ABILITY_CATALOG) {
      expect(sw.comboGain ?? 0, `Switch ability ${sw.id} must grant >= 2 Combo`).toBeGreaterThanOrEqual(2);
    }
    const switchPassives = PASSIVE_CATALOG.filter((p) => p.category === 'switch');
    expect(switchPassives.length).toBeGreaterThanOrEqual(12);
    for (const sp of switchPassives) {
      const expanded = expandPassiveEffects([sp]);
      const connected = expanded.some((e) =>
        [
          'onSwitchCombo',
          'comboSwitchReset',
          'onCrossComboAp',
          'onCrossComboHaste',
          'sigilPowerAmp',
          'onSwitchShatterAp',
          'omniShatter',
        ].includes(e.trigger),
      );
      expect(connected, `Switch passive ${sp.id} must connect to Combo/Cross-Combo/Sigil`).toBe(true);
    }

    // Switching from STR x8 into INT (Arcane Pulse) breaks enemy Guard via Cross-Combo BEFORE Arcane Pulse hits!
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 3, inheritedPassiveId: null },
      { chibiId: 'azure-esper', stars: 3, inheritedPassiveId: 'passive-switch-burst' },
      { chibiId: 'frost-vanguard', stars: 3, inheritedPassiveId: 'passive-switch-guard' },
    ];
    let state = createCombatState({
      floor: 15,
      slots,
      skills: makeSkills(['slash-strike', 'swift-cut', 'arcane-bolt', 'shield-bash']),
      runLevel: 20,
      currentHp: 800,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    state = {
      ...state,
      combo: { activeStat: 'STR', count: 8, crossCount: 0, maxStreak: 8 },
      enemy: { ...state.enemy, hp: 50000, maxHp: 50000, guard: 500 },
    };
    const afterCrossSwitch = switchActiveChibi(state, 1, () => 0.5);
    const crossIdx = afterCrossSwitch.lastEvents.findIndex((e) => e.type === 'crossCombo' && e.guardBroken);
    const switchAtkIdx = afterCrossSwitch.lastEvents.findIndex((e) => e.type === 'playerAttack');
    expect(crossIdx).toBeGreaterThanOrEqual(0);
    expect(switchAtkIdx).toBeGreaterThan(crossIdx);
    expect(afterCrossSwitch.enemy.guard).toBe(0);
    expect(afterCrossSwitch.enemy.statuses.intVuln).toBeGreaterThanOrEqual(3);

    // Echo Vanguard Tag (% MHP Guard @ 70% = 15%, sub-bonus stripped) still scales with playerMaxHp alongside Iron Aegis!
    const afterGuardSwitch = switchActiveChibi({ ...afterCrossSwitch, switchCost: 0, combo: { activeStat: 'MHP', count: 0, crossCount: 1, maxStreak: 8 } }, 2, () => 0.5);
    expect(afterGuardSwitch.combo).toMatchObject({ activeStat: 'MHP', count: 2 }); // Iron Aegis (+2)
    expect(afterGuardSwitch.playerGuard).toBeGreaterThan(Math.round(afterGuardSwitch.playerMaxHp * 0.25));
  });

  it('applies Echo Inherit (primary effect @ 70%, strips ★6/★7 compound sub-bonuses, caps Second Chance at 2x/slot)', () => {
    const seraphPassive = getPassiveById('apex-elysian-seraph'); // 2x Second Chance + 3 compound bonuses
    const seraphEcho = toEchoPassive(seraphPassive);
    expect(seraphEcho.value).toBe(1); // Capped to 1x when inherited
    expect(seraphEcho.bonuses).toBeUndefined(); // Sub-bonuses stripped

    const saintPassive = getPassiveById('apex-monochrome-saint'); // 105% Overheal + 4 compound bonuses
    const saintEcho = toEchoPassive(saintPassive);
    expect(saintEcho.value).toBe(Math.round(105 * 0.7)); // 74%
    expect(saintEcho.bonuses).toBeUndefined();

    // Inheriting ★7 Immortal Seraph onto ★7 Immortal Seraph's sibling or another Second Chance unit caps slot at 2x
    const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'elysian-seraph', stars: 7, inheritedPassiveId: 'passive-second-chance' },
      { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: 'apex-monochrome-saint' },
      { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: null },
    ];
    const combat = createCombatState({
      floor: 10,
      slots,
      skills: makeSkills(['slash-strike', 'swift-cut', 'arcane-bolt', 'shield-bash']),
      runLevel: 10,
      currentHp: 1000,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });
    expect(combat.secondChanceCharges).toBe(2); // Hard cap MAX_SECOND_CHANCE_PER_SLOT = 2 (not 3!)

    // Duplicate native passive in inheritedPassiveId is ignored automatically
    const dupActive = getActivePassives({
      slots: [
        { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: getChibiById('solar-striker').passiveId },
        { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: null },
        { chibiId: 'azure-esper', stars: 1, inheritedPassiveId: null },
      ],
      activeSlotIndex: 0,
    });
    expect(dupActive).toHaveLength(1);
  });

  it('activates distinct 6pc Equipment Set synergies and 3-unit Squad Resonance (Tri-Style / Mono / Trait Pact)', () => {
    const makeFullSet = (trait: 'crimson' | 'frost' | 'chrono' | 'abyss' | 'eclipse' | 'astral'): OwnedEquipmentItem[] =>
      EQUIPMENT_CATALOG.filter((e) => e.setTrait === trait).map((e, idx) => ({
        uid: `${trait}-${idx}`,
        defId: e.id,
        level: 5,
        enhance: 0,
      }));

    // 1. Every Set Trait has 6 pieces across all 6 distinct slots
    for (const t of ['crimson', 'frost', 'chrono', 'abyss', 'eclipse', 'astral'] as const) {
      expect(makeFullSet(t)).toHaveLength(6);
    }

    // 2. Glacier 6pc grants turn-start Guard + Protective/Offensive Heal; Mono MHP Squad starts with +2 MHP ACT & x1 MHP Combo
    const monoMhpChibis = CHIBI_CATALOG.filter((c) => c.archetype === 'MHP').slice(0, 3);
    const monoSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: monoMhpChibis[0].id, stars: 1, inheritedPassiveId: null },
      { chibiId: monoMhpChibis[1].id, stars: 1, inheritedPassiveId: null },
      { chibiId: monoMhpChibis[2].id, stars: 1, inheritedPassiveId: null },
    ];
    const frostState = createCombatState({
      floor: 5,
      slots: monoSlots,
      equippedGear: makeFullSet('frost'),
      skills: makeSkills(['shield-bash', 'vital-fortify', 'slash-strike', 'arcane-bolt']),
      runLevel: 5,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });
    expect(frostState.squadResonance?.archetypeKind).toBe('mono-sovereign');
    expect(frostState.combo).toMatchObject({ activeStat: 'MHP', count: 1 });
    expect(frostState.playerStatuses.mhpAction).toBeGreaterThanOrEqual(2);
    expect(frostState.playerGuard).toBeGreaterThanOrEqual(Math.round(frostState.playerMaxHp * 0.14));

    // 3. Chrono 6pc starts with +3 AGI ACT and reduces Turn-1 skill cooldown by 1 (min 1)
    const triSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: 'solar-striker', stars: 1, inheritedPassiveId: null },
      { chibiId: 'frost-vanguard', stars: 1, inheritedPassiveId: null },
      { chibiId: 'azure-esper', stars: 1, inheritedPassiveId: null },
    ];
    const chronoState = createCombatState({
      floor: 5,
      slots: triSlots,
      equippedGear: makeFullSet('chrono'),
      skills: makeSkills(['slash-strike', 'overdrive-slash', 'arcane-bolt', 'shield-bash']),
      runLevel: 5,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    expect(chronoState.squadResonance?.archetypeKind).toBe('tri-style');
    expect(chronoState.playerStatuses.agiAction).toBeGreaterThanOrEqual(3);
    const afterT1Cast = castEquippedSkill(chronoState, 1, () => 0.5); // overdrive-slash base CD 2 -> 1 on Turn 1!
    expect(afterT1Cast.skills[1].currentCooldown).toBe(1);

    // 4. Eclipse 6pc resets first Switch to 0 AP every turn & boosts Cross-Combo DMG
    const eclipseState = createCombatState({
      floor: 5,
      slots: triSlots,
      equippedGear: makeFullSet('eclipse'),
      skills: makeSkills(['slash-strike', 'swift-cut', 'arcane-bolt', 'shield-bash']),
      runLevel: 5,
      currentHp: 500,
      relicIds: [],
      enemyChibiId: 'abyssal-leviathan',
      isBoss: true,
      isElite: false,
      rng: () => 0.5,
    });
    const afterSwitch1 = switchActiveChibi(eclipseState, 1, () => 0.5);
    expect(afterSwitch1.switchCost).toBeGreaterThan(0);
    const nextTurnEclipse = endPlayerTurn(afterSwitch1, () => 0.5);
    expect(nextTurnEclipse.switchCost).toBe(0);
  });

  it('completes full multi-hit & Action Buff Barrage through enemy defeat (overkill) without phantom thorns, and paces animations >= 0.5s', () => {
    const base = createCombatState({
      floor: 1,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'swift-cut', 'arcane-bolt', 'iron-guard']),
      runLevel: 5,
      currentHp: 400,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });

    // Enemy has 1 HP and Thorns/Counter status; player holds 5 STR Action Buffs -> 1 primary hit + 5 Barrage hits = 6 total hits!
    const primed = {
      ...base,
      playerStatuses: { ...base.playerStatuses, strAction: 5 },
      enemy: {
        ...base.enemy,
        hp: 1,
        guard: 0,
        statuses: { ...base.enemy.statuses, counter: 3 },
      },
    };

    const hpBefore = primed.playerHp;
    const afterBarrage = castEquippedSkill(primed, 0, () => 0.5);
    expect(afterBarrage.outcome).toBe('victory');
    expect(afterBarrage.enemy.hp).toBe(0);
    // Player takes zero thorns damage because enemy died on hit 1 and overkill hits never trigger reflect
    expect(afterBarrage.playerHp).toBe(hpBefore);

    const playerAttacks = afterBarrage.lastEvents.filter((e) => e.type === 'playerAttack');
    expect(playerAttacks.length).toBe(6);
    expect(playerAttacks[0].type === 'playerAttack' && playerAttacks[0].overkill).toBeFalsy();
    for (let i = 1; i < playerAttacks.length; i++) {
      expect(playerAttacks[i].type === 'playerAttack' && playerAttacks[i].overkill).toBe(true);
    }

    const barrageEv = afterBarrage.lastEvents.find((e) => e.type === 'buffBarrage');
    expect(barrageEv && barrageEv.type === 'buffBarrage' ? barrageEv.hits : 0).toBe(5);
    // Exactly one victory event emitted
    expect(afterBarrage.lastEvents.filter((e) => e.type === 'victory')).toHaveLength(1);

    // Pacing schedule: single hit locks >= 0.5s; multi-hit barrage spaces hits rhythmically and defers victory past final hit
    const singleSchedule = computeCombatEventSchedule(
      [{ type: 'playerAttack', chibiId: 'solar-striker', damage: 50, pierced: false, stat: 'STR' }],
      false,
    );
    expect(singleSchedule.lockDurationSec).toBeGreaterThanOrEqual(COMBAT_ACTION_PACING_SEC);

    const barrageSchedule = computeCombatEventSchedule(afterBarrage.lastEvents, false);
    const victoryIdx = afterBarrage.lastEvents.findIndex((e) => e.type === 'victory');
    const barrageIdx = afterBarrage.lastEvents.findIndex((e) => e.type === 'buffBarrage');
    expect(barrageSchedule.playerHitStepSec).toBeGreaterThanOrEqual(0.11);
    expect(barrageSchedule.delays[victoryIdx]).toBeGreaterThan(barrageSchedule.delays[barrageIdx]);
    expect(barrageSchedule.outcomeDelaySec).toBe(barrageSchedule.delays[victoryIdx]);
    expect(barrageSchedule.lockDurationSec).toBeGreaterThan(barrageSchedule.delays[barrageIdx]);
  });

  it('computes live basic attack preview matching active unit archetype and combo relation', () => {
    const state = createCombatState({
      floor: 1,
      slots: makeSlots(),
      skills: makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
      runLevel: 1,
      currentHp: 300,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.4,
    });
    const preview = getBasicAttackPreview(state);
    expect(preview.stat).toBe(getChibiById(state.slots[0].chibiId).archetype);
    expect(preview.damage).toBeGreaterThan(0);
    expect(preview.comboRelation).toBe('start');

    const withCombo = { ...state, combo: { ...state.combo, activeStat: preview.stat, count: 2 } };
    expect(getBasicAttackPreview(withCombo).comboRelation).toBe('continue');
    expect(getBasicAttackPreview(withCombo).damage).toBeGreaterThanOrEqual(preview.damage);
  });
});
