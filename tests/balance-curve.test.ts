import { describe, expect, it } from 'vitest';
import { SEVEN_STAR_CHIBI_IDS, SIX_STAR_CHIBI_IDS, STARTER_CHIBI_IDS } from '../src/game/ChibiCatalog';
import {
  castEquippedSkill,
  chooseAutoCombatAction,
  createCombatState,
  endPlayerTurn,
  switchActiveChibi,
  useBasicAttack,
} from '../src/game/CombatEngine';
import { EQUIPMENT_CATALOG } from '../src/game/EquipmentCatalog';
import type { ChibiTrait, CombatSkillSlot, CombatState, EquippedChibiSlot, OwnedEquipmentItem, RarityTier } from '../src/game/GameTypes';
import {
  getChapterBackdropId,
  getCheckpointScaling,
  getCombatExpReward,
  getExpToNextLevel,
  selectFloorChoice,
  startTowerRun,
} from '../src/game/TowerRunEngine';

function buildTierGear(targetRarity: RarityTier, level: number, enhance: number): OwnedEquipmentItem[] {
  const slots = ['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'] as const;
  return slots.map((slot, idx) => {
    const def =
      EQUIPMENT_CATALOG.find((e) => e.slot === slot && e.rarity === targetRarity) ??
      EQUIPMENT_CATALOG.find((e) => e.slot === slot)!;
    return { uid: `bal-${idx}`, defId: def.id, level, enhance };
  });
}

function buildSkills(level: number, runBonusPct: number): CombatSkillSlot[] {
  return ['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut'].map((skillId) => ({
    skillId,
    level,
    currentCooldown: 0,
    runBonusPct,
  }));
}

function simulateCombat(
  initial: CombatState,
  maxTurns: number,
): { turns: number; outcome: CombatState['outcome']; survivedFirstEnemyTurn: boolean } {
  let s = initial;
  let survivedFirstEnemyTurn = true;
  const rng = () => 0.5;
  for (let turn = 1; turn <= maxTurns && s.outcome === 'ongoing'; turn++) {
    // Cast offensive skills first; use Iron Guard (slot 1) only when HP < 65% or facing a boss nuke
    let acted = true;
    while (acted && s.outcome === 'ongoing') {
      acted = false;
      const needGuard = s.enemy.intent.kind === 'nuke' || s.playerHp < s.playerMaxHp * 0.65;
      const order = needGuard ? [1, 0, 3, 2] : [0, 3, 2];
      for (const idx of order) {
        const beforeAp = s.ap;
        const next = castEquippedSkill(s, idx, rng);
        if (next.ap !== beforeAp || next.outcome !== s.outcome) {
          s = next;
          acted = true;
          break;
        }
      }
      if (!acted && s.ap >= 1) {
        s = useBasicAttack(s, rng);
        acted = true;
      }
    }
    if (s.outcome !== 'ongoing') {
      return { turns: turn, outcome: s.outcome, survivedFirstEnemyTurn };
    }
    s = endPlayerTurn(s, rng);
    if (turn === 1 && s.outcome === 'defeat') {
      survivedFirstEnemyTurn = false;
    }
    if (s.outcome !== 'ongoing') {
      return { turns: turn, outcome: s.outcome, survivedFirstEnemyTurn };
    }
  }
  return { turns: maxTurns, outcome: s.outcome, survivedFirstEnemyTurn };
}

function simulateTacticalCombat(
  initial: CombatState,
  maxTurns: number,
): { turns: number; outcome: CombatState['outcome']; survivedFirstEnemyTurn: boolean } {
  let s = initial;
  let survivedFirstEnemyTurn = true;
  const rng = () => 0.5;
  for (let turn = 1; turn <= maxTurns && s.outcome === 'ongoing'; turn++) {
    let steps = 0;
    while (s.outcome === 'ongoing' && steps < 24) {
      steps += 1;
      const action = chooseAutoCombatAction(s);
      if (action.kind === 'switch') {
        s = switchActiveChibi(s, action.slotIndex, rng);
      } else if (action.kind === 'skill') {
        s = castEquippedSkill(s, action.skillIndex, rng);
      } else if (action.kind === 'basic') {
        s = useBasicAttack(s, rng);
      } else {
        break;
      }
    }
    if (s.outcome !== 'ongoing') {
      return { turns: turn, outcome: s.outcome, survivedFirstEnemyTurn };
    }
    s = endPlayerTurn(s, rng);
    if (turn === 1 && s.outcome === 'defeat') {
      survivedFirstEnemyTurn = false;
    }
    if (s.outcome !== 'ongoing') {
      return { turns: turn, outcome: s.outcome, survivedFirstEnemyTurn };
    }
  }
  return { turns: maxTurns, outcome: s.outcome, survivedFirstEnemyTurn };
}

describe('RPG Balance Curve (Floors 1 to 120, Checkpoints, Nightmare & Ascension)', () => {
  const milestones = [
    { floor: 1, stars: 1, runLevel: 1, gearRarity: 1 as RarityTier, gearLv: 1, enhance: 0, skillLv: 1, runStatPct: 0, bonusHp: 0 },
    { floor: 10, stars: 2, runLevel: 8, gearRarity: 2 as RarityTier, gearLv: 6, enhance: 4, skillLv: 2, runStatPct: 24, bonusHp: 60 },
    { floor: 20, stars: 3, runLevel: 18, gearRarity: 3 as RarityTier, gearLv: 12, enhance: 10, skillLv: 4, runStatPct: 56, bonusHp: 150 },
    { floor: 30, stars: 4, runLevel: 28, gearRarity: 4 as RarityTier, gearLv: 20, enhance: 18, skillLv: 7, runStatPct: 90, bonusHp: 250 },
    { floor: 50, stars: 5, runLevel: 45, gearRarity: 5 as RarityTier, gearLv: 30, enhance: 30, skillLv: 12, runStatPct: 140, bonusHp: 450 },
    { floor: 100, stars: 6, runLevel: 60, gearRarity: 5 as RarityTier, gearLv: 60, enhance: 60, skillLv: 16, runStatPct: 280, bonusHp: 1200 },
    { floor: 120, stars: 7, runLevel: 70, gearRarity: 5 as RarityTier, gearLv: 80, enhance: 80, skillLv: 20, runStatPct: 360, bonusHp: 1800 },
  ];

  it('keeps normal enemy hits-to-kill, boss hits-to-kill, and player survivability within playable bounds from B1F to B120F', () => {
    for (const m of milestones) {
      const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
        { chibiId: STARTER_CHIBI_IDS[0], stars: m.stars, inheritedPassiveId: null },
        { chibiId: STARTER_CHIBI_IDS[1], stars: m.stars, inheritedPassiveId: null },
        { chibiId: STARTER_CHIBI_IDS[2], stars: m.stars, inheritedPassiveId: null },
      ];
      const gear = buildTierGear(m.gearRarity, m.gearLv, m.enhance);
      const skills = buildSkills(m.skillLv, Math.floor(m.floor * 1.5));
      const chapterId = getChapterBackdropId(m.floor);

      const normal = createCombatState({
        floor: m.floor,
        chapterId,
        slots,
        equippedGear: gear,
        skills,
        runStatBonusPct: m.runStatPct,
        runBonusMaxHp: m.bonusHp,
        runLevel: m.runLevel,
        currentHp: 999999,
        relicIds: [],
        enemyChibiId: 'bramble-cat',
        isBoss: false,
        isElite: false,
      });

      const boss = createCombatState({
        floor: m.floor,
        chapterId,
        slots,
        equippedGear: gear,
        skills,
        runStatBonusPct: m.runStatPct,
        runBonusMaxHp: m.bonusHp,
        runLevel: m.runLevel,
        currentHp: 999999,
        relicIds: [],
        enemyChibiId: 'abyssal-leviathan',
        isBoss: true,
        isElite: false,
      });

      const normalSim = simulateCombat(normal, 12);
      const bossSim = simulateCombat(boss, 28);

      // Normal enemies should be defeated within 1-8 real combat turns (no bullet sponges)
      expect(normalSim.outcome).toBe('victory');
      expect(normalSim.turns).toBeGreaterThanOrEqual(1);
      expect(normalSim.turns).toBeLessThanOrEqual(8);

      // Bosses should be beatable within 1-24 turns and player must never be 1-shot on Turn 1
      expect(bossSim.survivedFirstEnemyTurn).toBe(true);
      expect(bossSim.outcome).toBe('victory');
      expect(bossSim.turns).toBeGreaterThanOrEqual(1);
      expect(bossSim.turns).toBeLessThanOrEqual(24);
    }
  });

  it('keeps Normal Checkpoints (B10F, B50F, B100F), Nightmare Tower (x10), and Ascension Cycle 2 playable', () => {
    // 1. Normal Checkpoint Starts (B10F, B50F, B100F)
    const checkpoints = [
      { floor: 10, stars: 2, gearRarity: 2 as RarityTier, gearLv: 6, enhance: 4, skillLv: 2 },
      { floor: 50, stars: 5, gearRarity: 5 as RarityTier, gearLv: 30, enhance: 30, skillLv: 12 },
      { floor: 100, stars: 6, gearRarity: 5 as RarityTier, gearLv: 60, enhance: 60, skillLv: 16 },
    ] as const;

    for (const cp of checkpoints) {
      const slots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
        { chibiId: STARTER_CHIBI_IDS[0], stars: cp.stars, inheritedPassiveId: null },
        { chibiId: STARTER_CHIBI_IDS[1], stars: cp.stars, inheritedPassiveId: null },
        { chibiId: STARTER_CHIBI_IDS[2], stars: cp.stars, inheritedPassiveId: null },
      ];
      const gear = buildTierGear(cp.gearRarity, cp.gearLv, cp.enhance);
      const skills = buildSkills(cp.skillLv, 0);
      const run = startTowerRun(slots, 200, () => 0.4, [], gear, skills, 7777, undefined, 'normal', cp.floor);
      const inCombat = selectFloorChoice(run, 0, () => 0.4);
      expect(inCombat.combat).not.toBeNull();
      const sim = simulateCombat(inCombat.combat!, 24);
      expect(sim.survivedFirstEnemyTurn).toBe(true);
      expect(sim.outcome).toBe('victory');
    }

    // 2. Nightmare Tower (x10) on Floor 1 & Floor 10 with post-B120F Endgame Squad
    const endgameSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 7, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 7, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 7, inheritedPassiveId: null },
    ];
    const endgameGear = buildTierGear(5, 80, 80);
    const endgameSkills = buildSkills(20, 40);

    const nmFloor1 = createCombatState({
      floor: 1,
      chapterId: 'ruins',
      slots: endgameSlots,
      equippedGear: endgameGear,
      skills: endgameSkills,
      runStatBonusPct: 0,
      runLevel: 1,
      currentHp: 999999,
      relicIds: [],
      difficulty: 'nightmare',
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
    });
    const nmSim1 = simulateCombat(nmFloor1, 15);
    expect(nmSim1.survivedFirstEnemyTurn).toBe(true);
    expect(nmSim1.outcome).toBe('victory');

    // 2b. Nightmare Checkpoints (B10F, B50F, B100F) with realistic 1-Artifact endgame lobby squad (skill cap Lv.20)
    const nmCheckpoints = [
      { floor: 10 as const, gearLv: 80, enhance: 80, skillLv: 20, relics: [] as string[] },
      { floor: 50 as const, gearLv: 90, enhance: 90, skillLv: 20, relics: ['relic-boss-aegis'] },
      { floor: 100 as const, gearLv: 100, enhance: 100, skillLv: 20, relics: ['relic-boss-aegis'] },
    ];
    for (const ncp of nmCheckpoints) {
      const gear = buildTierGear(5, ncp.gearLv, ncp.enhance);
      const skills = buildSkills(ncp.skillLv, 0);
      const run = startTowerRun(endgameSlots, 500, () => 0.4, ncp.relics, gear, skills, 8888, undefined, 'nightmare', ncp.floor);
      const inCombat = selectFloorChoice(run, 0, () => 0.4);
      expect(inCombat.combat).not.toBeNull();
      expect(inCombat.combat!.difficulty).toBe('nightmare');
      expect(inCombat.combat!.enemy.isBoss).toBe(true);
      const sim = simulateTacticalCombat(inCombat.combat!, 30);
      expect(
        sim.survivedFirstEnemyTurn,
        `NM B${ncp.floor}F Turn-1 survive failed (playerMaxHp=${inCombat.combat!.playerMaxHp}, enemyAtk=${inCombat.combat!.enemy.atk}, enemyHp=${inCombat.combat!.enemy.maxHp})`,
      ).toBe(true);
      expect(
        sim.outcome,
        `NM B${ncp.floor}F outcome=${sim.outcome} turns=${sim.turns} (playerMaxHp=${inCombat.combat!.playerMaxHp}, enemyAtk=${inCombat.combat!.enemy.atk}, enemyHp=${inCombat.combat!.enemy.maxHp})`,
      ).toBe('victory');
    }

    // 3. Ascension Cycle 2 (B121F) with stacking Ascension Modifiers
    const ascCombat = createCombatState({
      floor: 121,
      chapterId: getChapterBackdropId(121),
      slots: endgameSlots,
      equippedGear: endgameGear,
      skills: buildSkills(20, 180),
      runStatBonusPct: 380,
      runBonusMaxHp: 1800,
      runLevel: 70,
      currentHp: 999999,
      relicIds: [],
      ascensionModifiers: ['enemy-hp-surge', 'enemy-atk-frenzy'],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
    });
    const ascSim = simulateCombat(ascCombat, 20);
    expect(ascSim.survivedFirstEnemyTurn).toBe(true);
    expect(ascSim.outcome).toBe('victory');
  });

  it('scales run EXP smoothly from B1F to B120F so organic climbs match B10F/B50F/B100F checkpoint pacing', () => {
    let runLevel = 1;
    let exp = 0;
    let expToNext = getExpToNextLevel(1);
    const levelAtFloor: Record<number, number> = {};

    // Simulate realistic climb (~75% combat floors, rest/shop/events on every 4th non-boss/non-elite floor)
    for (let floor = 1; floor <= 120; floor++) {
      const isBoss = floor % 10 === 0;
      const isElite = !isBoss && floor % 5 === 0;
      const isCombat = isBoss || isElite || floor % 4 !== 0;
      if (isCombat) {
        exp += getCombatExpReward(floor, isElite, isBoss);
        while (exp >= expToNext && runLevel < 70) {
          exp -= expToNext;
          runLevel += 1;
          expToNext = getExpToNextLevel(runLevel);
        }
      }
      if (floor === 10 || floor === 50 || floor === 100 || floor === 120) {
        levelAtFloor[floor] = runLevel;
      }
    }

    // Organic climb must closely match Checkpoint B10F (Lv.8), B50F (Lv.45), and B100F (Lv.70)
    expect(levelAtFloor[10]).toBeGreaterThanOrEqual(getCheckpointScaling(10).runLevel - 2);
    expect(levelAtFloor[10]).toBeLessThanOrEqual(getCheckpointScaling(10).runLevel + 4);
    expect(levelAtFloor[50]).toBeGreaterThanOrEqual(getCheckpointScaling(50).runLevel - 5);
    expect(levelAtFloor[50]).toBeLessThanOrEqual(getCheckpointScaling(50).runLevel + 5);
    expect(levelAtFloor[100]).toBeGreaterThanOrEqual(60);
    expect(levelAtFloor[120]).toBe(70);

    // Checkpoint start expToNext must match getExpToNextLevel(initialRunLevel)
    const cpSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: STARTER_CHIBI_IDS[0], stars: 7, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[1], stars: 7, inheritedPassiveId: null },
      { chibiId: STARTER_CHIBI_IDS[2], stars: 7, inheritedPassiveId: null },
    ];
    const cp50 = startTowerRun(cpSlots, 100, () => 0.4, [], [], undefined, 5050, undefined, 'normal', 50);
    expect(cp50.expToNext).toBe(getExpToNextLevel(cp50.runLevel));
  });

  it('stress-tests ★6/★7 Apex + 6pc Set Synergy + 5 Relics at B120F Normal and B100F Nightmare under extreme RNG', () => {
    const build6pcGear = (trait: ChibiTrait, level: number, enhance: number): OwnedEquipmentItem[] => {
      const slots = ['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'] as const;
      return slots.map((slot, idx) => {
        const def = EQUIPMENT_CATALOG.find((e) => e.slot === slot && e.setTrait === trait)!;
        return { uid: `set-${trait}-${idx}`, defId: def.id, level, enhance };
      });
    };

    const apexSlots: [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] = [
      { chibiId: SEVEN_STAR_CHIBI_IDS[0], stars: 7, inheritedPassiveId: null },
      { chibiId: SIX_STAR_CHIBI_IDS[0], stars: 6, inheritedPassiveId: null },
      { chibiId: SIX_STAR_CHIBI_IDS[1], stars: 6, inheritedPassiveId: null },
    ];
    const crimson6pc = build6pcGear('crimson', 90, 90);
    const endgameSkills: CombatSkillSlot[] = [
      { skillId: 'crimson-cleave', level: 20, currentCooldown: 0, runBonusPct: 180 },
      { skillId: 'blood-surge', level: 20, currentCooldown: 0, runBonusPct: 180 },
      { skillId: 'eclipse-breaker', level: 20, currentCooldown: 0, runBonusPct: 180 },
      { skillId: 'frost-barrier', level: 20, currentCooldown: 0, runBonusPct: 180 },
    ];
    const relics = [
      'relic-crimson-fang',
      'relic-titan-heart',
      'relic-chrono-gear',
      'relic-detonator-core',
      'relic-frost-plate',
    ];

    for (const rngVal of [0.05, 0.95]) {
      const rng = () => rngVal;
      const b120Boss = createCombatState({
        floor: 120,
        chapterId: getChapterBackdropId(120),
        slots: apexSlots,
        equippedGear: crimson6pc,
        skills: endgameSkills,
        runStatBonusPct: 360,
        runBonusMaxHp: 1800,
        runLevel: 70,
        currentHp: 999999,
        relicIds: relics,
        enemyChibiId: 'abyssal-leviathan',
        isBoss: true,
        isElite: false,
      });

      let s = b120Boss;
      let turns = 0;
      while (s.outcome === 'ongoing' && turns < 25) {
        turns += 1;
        let acted = true;
        while (acted && s.outcome === 'ongoing') {
          acted = false;
          for (const idx of [1, 0, 2, 3]) {
            const beforeAp = s.ap;
            const next = castEquippedSkill(s, idx, rng);
            if (next.ap !== beforeAp || next.outcome !== s.outcome) {
              s = next;
              acted = true;
              break;
            }
          }
          if (!acted && s.ap >= 1) {
            s = useBasicAttack(s, rng);
            acted = true;
          }
        }
        if (s.outcome === 'ongoing') {
          s = endPlayerTurn(s, rng);
        }
      }
      expect(s.outcome).toBe('victory');
      expect(turns).toBeGreaterThanOrEqual(1);
      expect(turns).toBeLessThanOrEqual(18);

      const nm100Run = startTowerRun(
        apexSlots,
        500,
        rng,
        relics,
        crimson6pc,
        endgameSkills,
        9090,
        undefined,
        'nightmare',
        100,
      );
      const nmCombat = selectFloorChoice(nm100Run, 0, rng);
      expect(nmCombat.combat).not.toBeNull();
      const nmSim = simulateCombat(nmCombat.combat!, 30);
      expect(nmSim.survivedFirstEnemyTurn).toBe(true);
      expect(nmSim.outcome).toBe('victory');
    }
  });
});
