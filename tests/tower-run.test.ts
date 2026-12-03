import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_CHIBI_IDS, STARTER_CHIBI_IDS } from '../src/game/ChibiCatalog';
import { createCombatState, endPlayerTurn, getEffectiveSkillApCost } from '../src/game/CombatEngine';
import { EVENT_CATALOG, getEventSignalTier } from '../src/game/EventCatalog';
import type { EquippedChibiSlot } from '../src/game/GameTypes';
import { applyRunCompletion, createInitialMetaSave, previewRunMilestoneGems, serializeMetaSave, loadMetaSaveSafe } from '../src/game/MetaEngine';
import {
  ASCENSION_MODIFIER_CATALOG,
  CHAPTER_ENEMY_POOLS,
  WORLD_BACKDROPS,
  applySkillDraftOrUpgrade,
  buyShopItem,
  chooseAscensionModifier,
  chooseSectorRoute,
  claimTowerVictory,
  computeExtractionDepthGems,
  createSeededRng,
  fleeCombat,
  formatRunSeed,
  generateFloorChoices,
  getChapterBackdropId,
  getChapterEnemyPool,
  getDailyRunSeed,
  getExpToNextLevel,
  getFleePreview,
  getSectorPriceScale,
  getShrinePrices,
  getShrineTransmutedSkillId,
  getStartingRunGold,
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
} from '../src/game/TowerRunEngine';
import {
  TOWER_ANOMALY_CATALOG,
  TOWER_PACT_CATALOG,
  computePactLootBonusPct,
  getTowerAnomalyById,
} from '../src/game/TowerSystemsCatalog';

function makeSlots(): [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] {
  return [
    { chibiId: STARTER_CHIBI_IDS[0], stars: 1, inheritedPassiveId: null },
    { chibiId: STARTER_CHIBI_IDS[1], stars: 1, inheritedPassiveId: null },
    { chibiId: STARTER_CHIBI_IDS[2], stars: 1, inheritedPassiveId: null },
  ];
}

describe('TowerRunEngine (Skill Bar + Boons)', () => {
  it('starts at Floor 1, Level 1 with 4 equipped skills and 3 room choices', () => {
    const run = startTowerRun(makeSlots(), 100, () => 0.3);
    expect(run.floor).toBe(1);
    expect(run.runLevel).toBe(1);
    expect(run.phase).toBe('picker');
    expect(run.equippedSkills).toHaveLength(4);
    expect(run.roomChoices).toHaveLength(3);
  });

  it('forces Boss on every 10th floor, awards Boons/Shards, and switches chapter backdrop on floor 11', () => {
    const f10 = generateFloorChoices(10, () => 0.4);
    expect(f10).toHaveLength(1);
    expect(f10[0].kind).toBe('boss');
    expect(getChapterBackdropId(1)).not.toBe(getChapterBackdropId(11));

    let run = startTowerRun(makeSlots(), 100, () => 0.4);
    run = { ...run, floor: 10, roomChoices: f10 };
    run = selectFloorChoice(run, 0, () => 0.4);
    expect(run.phase).toBe('combat');
    expect(run.combat?.enemy.isBoss).toBe(true);

    const wonCombat = { ...run.combat!, enemy: { ...run.combat!.enemy, hp: 0 }, outcome: 'victory' as const };
    run = resolveCombatVictory(run, wonCombat, () => 0.4);
    expect(run.phase).toBe('reward');
    expect(run.rewardBoons).toHaveLength(3);
    expect(run.rewardRelicId).not.toBeNull();
    expect(run.lastBossArtifactShards).toBeGreaterThanOrEqual(1);
    expect(run.lastBossArtifactShards).toBeLessThanOrEqual(3);

    run = pickRewardBoon(run, run.rewardBoons[0].id, () => 0.4);
    expect(run.phase).toBe('route');
    expect(run.pendingRouteChoices).toHaveLength(3);
    expect(run.pendingRouteChoices?.[0].backdropId).toBe(getChapterBackdropId(11));

    run = chooseSectorRoute(run, 0, () => 0.4);
    expect(run.floor).toBe(11);
    expect(run.phase).toBe('picker');
    expect(run.backdropId).toBe(getChapterBackdropId(11));
    expect((run.activeAnomalies ?? []).length).toBeGreaterThanOrEqual(1);
  });

  it('handles rest (heal, temper, overclock), shop purchases, and events without cards', () => {
    let run = startTowerRun(makeSlots(), 300, () => 0.5);
    run = { ...run, hp: 50, phase: 'rest' };
    run = resolveRestAction(run, 'heal', undefined, () => 0.5);
    expect(run.hp).toBeGreaterThan(50);

    run = resolveRestAction({ ...run, phase: 'rest' }, 'temper', undefined, () => 0.5);
    expect(run.runStatBonusPct).toBe(12);

    run = resolveRestAction({ ...run, phase: 'rest' }, 'overclock', 1, () => 0.5);
    expect(run.equippedSkills[1].runBonusPct).toBe(30);

    run = selectFloorChoice(
      { ...run, phase: 'picker', roomChoices: [{ id: 's1', kind: 'shop', title: 'Shop', subtitle: 'Buy' }] },
      0,
      () => 0.5,
    );
    expect(run.phase).toBe('shop');
    const firstItem = run.shopItems[0];
    const goldBefore = run.gold;
    run = buyShopItem(run, firstItem.id);
    expect(run.gold).toBe(goldBefore - firstItem.cost);
    expect(run.shopItems[0].sold).toBe(true);

    run = selectFloorChoice(
      { ...run, phase: 'picker', roomChoices: [{ id: 'e1', kind: 'event', title: 'Event', subtitle: 'Mystery' }] },
      0,
      () => 0.2,
    );
    expect(run.phase).toBe('event');
    run = resolveEventChoice(run, 1, () => 0.2);
    expect(run.phase).toBe('picker');
  });

  it('serializes and restores active v2 runs, migrates v1 run fixtures, and rejects corrupt/invalid/newer/finished saves', () => {
    const run = startTowerRun(makeSlots(), 300, () => 0.3, ['relic-iron-buckle']);
    const restored = loadTowerRun(serializeTowerRun(run));
    expect(restored).not.toBeNull();
    expect(restored?.floor).toBe(1);
    expect(restored?.relicIds).toEqual(['relic-iron-buckle']);

    expect(loadTowerRun('{corrupt')).toBeNull();
    expect(loadTowerRun(JSON.stringify({ version: 0, run }))).toBeNull();
    expect(loadTowerRun(JSON.stringify({ version: 999, run }))).toBeNull();
    expect(loadTowerRun(serializeTowerRun(retreatFromRun(run)))).toBeNull();

    // Migrate shipped v1 run fixture cleanly to v2 schema without losing progress
    const v1Raw = readFileSync(resolve(process.cwd(), 'tests/fixtures/run-save-v1.json'), 'utf8');
    const migrated = loadTowerRunSafe(v1Raw);
    expect(migrated.status).toBe('ok');
    expect(migrated.run).not.toBeNull();
    expect(migrated.run?.floor).toBe(4);
    expect(migrated.run?.difficulty).toBe('normal');
    expect(migrated.run?.startingFloor).toBe(1);
    expect(migrated.run?.floorsCleared).toBe(3);
    expect(migrated.run?.relicIds).toEqual(['relic-iron-buckle']);
    expect(migrated.run?.activePacts).toEqual([]);
    expect(migrated.run?.expToNext).toBe(getExpToNextLevel(3));
    expect(loadTowerRun(serializeTowerRun(migrated.run!))?.floor).toBe(4);
  });

  it('persists gainMaxHp event bonus into combat stats and across save/load round-trips', () => {
    const maxHpEvent = EVENT_CATALOG.find((ev) => ev.options.some((o) => o.outcome.kind === 'gainMaxHp'));
    expect(maxHpEvent).toBeDefined();
    const optIdx = maxHpEvent!.options.findIndex((o) => o.outcome.kind === 'gainMaxHp');
    const expectedGain =
      maxHpEvent!.options[optIdx].outcome.kind === 'gainMaxHp' ? maxHpEvent!.options[optIdx].outcome.amount : 0;

    let run = startTowerRun(makeSlots(), 100, () => 0.3);
    const baseMaxHp = run.maxHp;

    run = resolveEventChoice({ ...run, phase: 'event', activeEventId: maxHpEvent!.id }, optIdx, () => 0.3);
    expect(run.runBonusMaxHp).toBe(expectedGain);
    expect(run.maxHp).toBeGreaterThanOrEqual(baseMaxHp + expectedGain);

    // Enter combat and verify the event Max HP bonus is preserved in CombatState
    const combatChoiceIdx = run.roomChoices.findIndex((c) => c.kind === 'combat');
    const inCombat = selectFloorChoice(run, combatChoiceIdx, () => 0.3);
    expect(inCombat.phase).toBe('combat');
    expect(inCombat.combat?.playerMaxHp).toBeGreaterThanOrEqual(baseMaxHp + expectedGain);

    // Round-trip serialization preserves runBonusMaxHp
    const restored = loadTowerRun(serializeTowerRun(inCombat));
    expect(restored?.runBonusMaxHp).toBe(expectedGain);
  });

  it('generates identical floor layouts for the same runSeed even after different actions', () => {
    const runA = startTowerRun(makeSlots(), 100, undefined, [], [], undefined, 424242);
    const runB = startTowerRun(makeSlots(), 100, undefined, [], [], undefined, 424242);
    expect(runA.runSeed).toBe(424242);
    expect(runA.roomChoices).toEqual(runB.roomChoices);

    // Advance floor 1 -> 2 in both runs and verify floor 2 choices match deterministically
    const nextA = resolveRestAction({ ...runA, phase: 'rest' }, 'heal');
    const nextB = resolveRestAction({ ...runB, phase: 'rest' }, 'temper');
    expect(nextA.floor).toBe(2);
    expect(nextA.roomChoices).toEqual(nextB.roomChoices);
  });

  it('keeps run.maxHp synchronized with chapter mhpPct modifiers (e.g. Elysium Floor 91)', () => {
    let run = startTowerRun(makeSlots(), 100, () => 0.4);
    const ruinsMaxHp = run.maxHp;
    // Floor 90 (astral) -> Floor 91 (elysium: +15% Max HP)
    run = { ...run, floor: 90, backdropId: getChapterBackdropId(90), phase: 'rest' };
    const enteredElysium = resolveRestAction(run, 'heal', undefined, () => 0.4);
    expect(enteredElysium.floor).toBe(91);
    expect(enteredElysium.backdropId).toBe('elysium');
    expect(enteredElysium.maxHp).toBeGreaterThan(ruinsMaxHp);

    const combatIdx = enteredElysium.roomChoices.findIndex((c) => c.kind === 'combat');
    const inCombat = selectFloorChoice(enteredElysium, combatIdx, () => 0.4);
    expect(inCombat.combat?.playerMaxHp).toBe(enteredElysium.maxHp);
  });

  it('produces deterministic UTC Daily Run seeds and preserves runSeed in summary', () => {
    const day1a = getDailyRunSeed(new Date('2026-11-27T01:00:00Z'));
    const day1b = getDailyRunSeed(new Date('2026-11-27T23:59:59Z'));
    const day2 = getDailyRunSeed(new Date('2026-11-28T00:00:00Z'));

    expect(day1a.dateKey).toBe('2026-11-27');
    expect(day1a.seed).toBe(day1b.seed);
    expect(day1a.seed).not.toBe(day2.seed);
    expect(formatRunSeed(day1a.seed)).toMatch(/^[0-9A-F]{8}$/);

    const run = startTowerRun(makeSlots(), 100, undefined, [], [], undefined, day1a.seed);
    const retired = retreatFromRun(run);
    expect(retired.summary?.runSeed).toBe(day1a.seed);
  });

  it('recovers active run from backup when primary run storage is corrupted and protects newer versions', () => {
    const run = startTowerRun(makeSlots(), 250, () => 0.35, ['relic-iron-buckle']);
    const rawBackup = serializeTowerRun(run);

    const recovered = loadTowerRunSafe('{broken-json', rawBackup);
    expect(recovered.recoveredFromBackup).toBe(true);
    expect(recovered.status).toBe('recovered_backup');
    expect(recovered.canOverwrite).toBe(true);
    expect(recovered.run?.floor).toBe(1);
    expect(recovered.run?.gold).toBe(250);

    const newerPrimary = loadTowerRunSafe(JSON.stringify({ version: 99, run }), rawBackup);
    expect(newerPrimary.run).toBeNull();
    expect(newerPrimary.status).toBe('newer_version');
    expect(newerPrimary.detectedVersion).toBe(99);
    expect(newerPrimary.canOverwrite).toBe(false);

    const newerBackup = loadTowerRunSafe('{broken-json', JSON.stringify({ version: 7, run }));
    expect(newerBackup.run).toBeNull();
    expect(newerBackup.status).toBe('newer_version');
    expect(newerBackup.detectedVersion).toBe(7);
    expect(newerBackup.canOverwrite).toBe(false);

    const bothBroken = loadTowerRunSafe('{broken', '{also-broken');
    expect(bothBroken.run).toBeNull();
    expect(bothBroken.status).toBe('corrupted');
    expect(bothBroken.canOverwrite).toBe(true);
    expect(bothBroken.recoveredFromBackup).toBe(false);
  });

  it('partitions all 92 chibis disjointly across Chapters 1-12, loops at Floor 121+, and avoids same-floor duplicates', () => {
    const seen = new Set<string>();
    for (const chapterId of WORLD_BACKDROPS) {
      const pool = CHAPTER_ENEMY_POOLS[chapterId];
      expect(pool.enemyIds.length).toBeGreaterThanOrEqual(6);
      expect(seen.has(pool.bossId)).toBe(false);
      seen.add(pool.bossId);
      for (const eid of pool.enemyIds) {
        expect(seen.has(eid)).toBe(false);
        seen.add(eid);
      }
    }
    expect(seen.size).toBe(ALL_CHIBI_IDS.length);
    for (const id of ALL_CHIBI_IDS) {
      expect(seen.has(id)).toBe(true);
    }

    // Verify Chapter 1 (Floor 1-10), Chapter 12 (Floor 111-120), and endless loop at Floor 121+ (back to Chapter 1)
    expect(getChapterBackdropId(1)).toBe('ruins');
    expect(getChapterBackdropId(111)).toBe('singularity');
    expect(getChapterBackdropId(121)).toBe('ruins');
    expect(getChapterBackdropId(130)).toBe('ruins');

    const f10Boss = generateFloorChoices(10, () => 0.2)[0];
    const f120Boss = generateFloorChoices(120, () => 0.2)[0];
    const f130Boss = generateFloorChoices(130, () => 0.2)[0];
    expect(f10Boss.enemyId).toBe(getChapterEnemyPool('ruins').bossId);
    expect(f120Boss.enemyId).toBe(getChapterEnemyPool('singularity').bossId);
    expect(f130Boss.enemyId).toBe(getChapterEnemyPool('ruins').bossId);

    // Floor 5 always spawns both combat and elite; they must be from Chapter 1 and never identical
    const f5 = generateFloorChoices(5, () => 0);
    const combat = f5.find((c) => c.kind === 'combat')!;
    const elite = f5.find((c) => c.kind === 'elite')!;
    const ruinsPool = getChapterEnemyPool('ruins').enemyIds;
    expect(ruinsPool).toContain(combat.enemyId);
    expect(ruinsPool).toContain(elite.enemyId);
    expect(combat.enemyId).not.toBe(elite.enemyId);
  });

  it('triggers Floor 120 ending cutscene & Ascension Modifier picker every 120 floors, applies modifier in combat, and supports Claim Victory', () => {
    let run = startTowerRun(makeSlots(), 500, () => 0.4);
    run = {
      ...run,
      floor: 120,
      chapter: 12,
      backdropId: 'singularity',
      phase: 'reward',
      hp: 50,
      rewardBoons: [
        { id: 'b1', kind: 'goldCache', name: 'Cache', description: '+50 Gold', value: 50 },
      ],
    };

    const atAscension = pickRewardBoon(run, 'b1', () => 0.3);
    expect(atAscension.phase).toBe('ascension');
    expect(atAscension.endingCutsceneSeen).toBeFalsy();
    expect(atAscension.pendingAscensionChoices).toHaveLength(3);

    // Path A: Claim Tower Victory right after B120F cutscene
    const claimed = claimTowerVictory(atAscension);
    expect(claimed.phase).toBe('summary');
    expect(claimed.summary?.victory).toBe(true);
    expect(claimed.summary?.reachedFloor).toBe(120);

    // Path B: Pick Ascension Modifier ('enemy-atk-frenzy' -> +1 Max AP & +25% enemy ATK) and enter B121F
    const cycle2 = chooseAscensionModifier(atAscension, 'enemy-atk-frenzy', () => 0.3);
    expect(cycle2.phase).toBe('picker');
    expect(cycle2.floor).toBe(121);
    expect(cycle2.ascensionCycle).toBe(1);
    expect(cycle2.ascensionModifiers).toEqual(['enemy-atk-frenzy']);
    expect(cycle2.endingCutsceneSeen).toBe(true);
    expect(cycle2.hp).toBe(cycle2.maxHp);

    // Verify modifier takes effect in B121F combat (+1 Max AP)
    const combatIdx = cycle2.roomChoices.findIndex((c) => c.kind === 'combat' || c.kind === 'elite');
    const inCombat = selectFloorChoice(cycle2, combatIdx >= 0 ? combatIdx : 0, () => 0.3);
    expect(inCombat.phase).toBe('combat');
    expect(inCombat.combat?.ascensionModifiers).toEqual(['enemy-atk-frenzy']);
    expect(inCombat.combat?.maxAp).toBeGreaterThanOrEqual(4);

    // Clearing B120F unlocks Nightmare Tower (5.5x enemy HP, 1.9x ATK, boosted rewards)
    const metaBefore = createInitialMetaSave();
    expect(metaBefore.nightmareUnlocked).toBeFalsy();
    const metaAfter120 = applyRunCompletion(metaBefore, claimed.summary!, claimed.gold);
    expect(metaAfter120.nightmareUnlocked).toBe(true);

    const normalRun = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 4242, undefined, 'normal');
    const nightmareRun = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 4242, undefined, 'nightmare');
    const cIdx = normalRun.roomChoices.findIndex((c) => c.kind === 'combat' || c.kind === 'elite');
    const normalCombat = selectFloorChoice(normalRun, cIdx >= 0 ? cIdx : 0, () => 0.25).combat!;
    const nmCombat = selectFloorChoice(nightmareRun, cIdx >= 0 ? cIdx : 0, () => 0.25).combat!;
    expect(nmCombat.enemy.maxHp).toBeGreaterThanOrEqual(Math.round(normalCombat.enemy.maxHp * 5.3));
    expect(nmCombat.enemy.maxHp).toBeLessThanOrEqual(Math.round(normalCombat.enemy.maxHp * 5.7));
    expect(nmCombat.enemy.atk).toBeGreaterThanOrEqual(Math.round(normalCombat.enemy.atk * 1.8));
    expect(nmCombat.enemy.atk).toBeLessThanOrEqual(Math.round(normalCombat.enemy.atk * 2.0));

    // Both Normal and Nightmare checkpoints (10, 50, 100) start at the chosen floor with scaled stats & skills; Daily Run ignores checkpoints
    const cp50 = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 5050, undefined, 'normal', 50);
    expect(cp50.floor).toBe(50);
    expect(cp50.chapter).toBe(5);
    expect(cp50.runLevel).toBeGreaterThan(1);
    expect(cp50.runStatBonusPct).toBe(140);
    expect(cp50.runBonusMaxHp).toBe(450);
    expect(cp50.equippedSkills[0].runBonusPct).toBe(75);

    const cp100 = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 9090, undefined, 'normal', 100);
    expect(cp100.floor).toBe(100);
    expect(cp100.chapter).toBe(10);
    expect(cp100.runStatBonusPct).toBe(280);
    expect(cp100.runBonusMaxHp).toBe(1200);
    expect(cp100.equippedSkills[0].runBonusPct).toBe(150);

    const nmCp50 = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 5050, undefined, 'nightmare', 50);
    expect(nmCp50.difficulty).toBe('nightmare');
    expect(nmCp50.floor).toBe(50);
    expect(nmCp50.chapter).toBe(5);
    expect(nmCp50.runStatBonusPct).toBe(140);
    expect(nmCp50.runBonusMaxHp).toBe(450);
    expect(nmCp50.equippedSkills[0].runBonusPct).toBe(75);
    expect(nmCp50.lastEventMessage).toContain('NM CHECKPOINT B50F');

    const nmCp100 = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 9090, undefined, 'nightmare', 100);
    expect(nmCp100.difficulty).toBe('nightmare');
    expect(nmCp100.floor).toBe(100);
    expect(nmCp100.chapter).toBe(10);
    expect(nmCp100.runStatBonusPct).toBe(280);
    expect(nmCp100.runBonusMaxHp).toBe(1200);
    expect(nmCp100.equippedSkills[0].runBonusPct).toBe(150);

    const dailyCpIgnored = startTowerRun(makeSlots(), 100, () => 0.25, [], [], undefined, 9090, '2026-11-28', 'normal', 100);
    expect(dailyCpIgnored.floor).toBe(1);
    expect(dailyCpIgnored.runStatBonusPct).toBe(0);
  });

  it('passes floor acceptance checks across 500+ seeds (no duplicate enemies, valid pools, boss every 10th floor)', () => {
    const sampleFloors = [1, 5, 9, 10, 15, 20, 50, 100, 120, 125];
    const allIdsSet = new Set<string>(ALL_CHIBI_IDS);
    for (let seed = 1; seed <= 500; seed++) {
      for (const floor of sampleFloors) {
        const run = startTowerRun(makeSlots(), 100, undefined, [], [], undefined, seed * 2654435761);
        const choices = generateFloorChoices(floor, () => {
          const x = Math.sin(seed * 12.9898 + floor * 78.233) * 43758.5453;
          return x - Math.floor(x);
        });
        const backdropId = getChapterBackdropId(floor);
        const pool = getChapterEnemyPool(backdropId);
        expect(WORLD_BACKDROPS).toContain(backdropId as (typeof WORLD_BACKDROPS)[number]);

        if (floor % 10 === 0) {
          expect(choices).toHaveLength(1);
          expect(choices[0].kind).toBe('boss');
          expect(choices[0].enemyId).toBe(pool.bossId);
          expect(allIdsSet.has(choices[0].enemyId!)).toBe(true);
        } else {
          expect(choices).toHaveLength(3);
          const combatChoices = choices.filter((c) => c.kind === 'combat' || c.kind === 'elite');
          expect(combatChoices.length).toBeGreaterThanOrEqual(1);
          const enemyIds = combatChoices.map((c) => c.enemyId!);
          expect(new Set(enemyIds).size).toBe(enemyIds.length);
          for (const eid of enemyIds) {
            expect(pool.enemyIds).toContain(eid);
            expect(allIdsSet.has(eid)).toBe(true);
          }
          if (floor % 10 === 9) {
            expect(choices[2].kind).toBe('rest');
          }
        }
        expect(run.roomChoices.length).toBe(3);
      }
    }
  });

  it('supports Interactive Vaults (safe, power mimic ambush, salvage), 4 Colored Rift Portals, and Tech Shrine services', () => {
    // 1. Vault: Salvage, Safe, and Power Mimic Ambush
    let run = startTowerRun(makeSlots(), 300, () => 0.5);
    const inVault = selectFloorChoice(
      { ...run, roomChoices: [{ id: 'v1', kind: 'treasure', title: 'Vault', subtitle: 'Loot' }] },
      0,
      () => 0.5,
    );
    expect(inVault.phase).toBe('vault');
    expect(inVault.pendingVault).not.toBeNull();

    const salvaged = resolveVaultAction({ ...inVault, hp: 50 }, 'salvage', () => 0.5);
    expect(salvaged.phase).toBe('picker');
    expect(salvaged.floor).toBe(2);
    expect(salvaged.gold).toBeGreaterThan(inVault.gold);
    expect(salvaged.hp).toBeGreaterThan(50);

    // Power pry with low rng (< powerRiskPct) triggers Mimic Ambush combat
    const mimicFight = resolveVaultAction(inVault, 'power', () => 0.05);
    expect(mimicFight.phase).toBe('combat');
    expect(mimicFight.combat?.enemy.isMimic).toBe(true);
    expect(mimicFight.combat?.enemy.isAmbush).toBe(true);

    // Power pry with high rng succeeds with 2x Gold + Pending Relic Offer + Materials
    const powerJackpot = resolveVaultAction(inVault, 'power', () => 0.9);
    expect(powerJackpot.phase).toBe('picker');
    expect(powerJackpot.gold).toBe(inVault.gold + inVault.pendingVault!.bonusGold * 2);
    expect(powerJackpot.pendingRelicOffers?.length ?? 0).toBe(1);
    const equippedJackpot = resolvePendingRelicOffer(powerJackpot, { kind: 'equip' });
    expect(equippedJackpot.relicIds.length).toBe(inVault.relicIds.length + 1);
    expect(equippedJackpot.pendingRelicOffers).toEqual([]);

    // 5-Slot Active Relic cap: when 5/5 active, equip is blocked; player can SWAP (+Gold) or TRASH (+Gold)
    const fiveRelics = [
      'relic-iron-buckle',
      'relic-crimson-fang',
      'relic-zephyr-feather',
      'relic-astral-lens',
      'relic-golden-idol',
    ];
    const fullRun = { ...powerJackpot, relicIds: fiveRelics, pendingRelicOffers: ['relic-frost-plate', 'relic-relay-bell'] };
    const blockedEquip = resolvePendingRelicOffer(fullRun, { kind: 'equip' });
    expect(blockedEquip.relicIds).toHaveLength(5);
    expect(blockedEquip.pendingRelicOffers).toHaveLength(2);

    const swapped = resolvePendingRelicOffer(fullRun, { kind: 'swap', replaceIndex: 0 });
    expect(swapped.relicIds).toHaveLength(5);
    expect(swapped.relicIds[0]).toBe('relic-frost-plate');
    expect(swapped.gold).toBeGreaterThan(fullRun.gold);
    expect(swapped.pendingRelicOffers).toEqual(['relic-relay-bell']);

    const trashed = resolvePendingRelicOffer(swapped, { kind: 'trash' });
    expect(trashed.relicIds).toHaveLength(5);
    expect(trashed.relicIds).not.toContain('relic-relay-bell');
    expect(trashed.gold).toBeGreaterThan(swapped.gold);
    expect(trashed.pendingRelicOffers).toEqual([]);

    // 2. Colored Rift Portals: Emerald (Loop), Gold (Vault), Amber (Boss + Aegis), Violet (Singularity Boss)
    const f6Run = { ...run, floor: 6, chapter: 1 };
    const emerald = selectFloorChoice(
      { ...f6Run, roomChoices: [{ id: 'p-e', kind: 'portal', portalColor: 'emerald', title: 'Loop', subtitle: 'Loop' }] },
      0,
      () => 0.4,
    );
    expect(emerald.phase).toBe('picker');
    expect(emerald.floor).toBe(1);
    expect(emerald.loopPortalUsedChapter).toBe(1);

    const goldPortal = selectFloorChoice(
      { ...f6Run, roomChoices: [{ id: 'p-g', kind: 'portal', portalColor: 'gold', title: 'Vault', subtitle: 'Vault' }] },
      0,
      () => 0.4,
    );
    expect(goldPortal.phase).toBe('vault');
    expect(goldPortal.pendingVault?.fromPortal).toBe(true);

    const amber = selectFloorChoice(
      { ...f6Run, roomChoices: [{ id: 'p-a', kind: 'portal', portalColor: 'amber', title: 'Boss', subtitle: 'Boss' }] },
      0,
      () => 0.4,
    );
    expect(amber.phase).toBe('picker');
    expect(amber.floor).toBe(10);
    expect(amber.blessings?.some((b) => b.id === 'aegis-shield')).toBe(true);

    const violet = selectFloorChoice(
      { ...f6Run, roomChoices: [{ id: 'p-v', kind: 'portal', portalColor: 'violet', title: 'Apex', subtitle: 'Apex' }] },
      0,
      () => 0.4,
    );
    expect(violet.phase).toBe('combat');
    expect(violet.combat?.enemy.isBoss).toBe(true);
    expect(violet.pendingCombatMeta?.guaranteedBossRelic).toBe(true);

    // 3. Tech Shrine: Train (+3 LV), Cooldown Forge (-1T CD), Transmute Relic, Purify & Embrace Corruption
    const shrineRun = selectFloorChoice(
      {
        ...run,
        gold: 500,
        relicIds: ['relic-iron-buckle'],
        curses: ['market-tax', 'tag-lag'],
        roomChoices: [{ id: 'sh1', kind: 'shrine', title: 'Shrine', subtitle: 'Tech' }],
      },
      0,
      () => 0.5,
    );
    expect(shrineRun.phase).toBe('shrine');
    const prices = getShrinePrices(shrineRun);
    expect(prices.train).toBeGreaterThan(70); // market-tax +30%

    const trained = resolveShrineAction(shrineRun, 'train', 0, () => 0.5);
    expect(trained.runLevel).toBe(4);
    expect(trained.gold).toBe(shrineRun.gold - prices.train);

    const cdTargetIdx = trained.equippedSkills.findIndex((s) => s.skillId !== 'basic');
    const forged = resolveShrineAction(trained, 'forgeCd', cdTargetIdx >= 0 ? cdTargetIdx : 0, () => 0.5);
    expect(forged.equippedSkills[0].cooldownReduction ?? 0).toBeGreaterThanOrEqual(0);

    const transmuted = resolveShrineAction(trained, 'transmuteRelic', 0, () => 0.2);
    expect(transmuted.relicIds).toHaveLength(1);
    expect(transmuted.relicIds[0]).not.toBe('relic-iron-buckle');

    const embraced = resolveShrineAction(trained, 'embraceCurse', 0, () => 0.5);
    expect(embraced.runStatBonusPct).toBe(trained.runStatBonusPct + 30); // 2 curses * 15%

    const purified = resolveShrineAction(embraced, 'purify', 0, () => 0.5);
    expect(purified.curses).toHaveLength(1);

    const leftShrine = resolveShrineAction(purified, 'leave', 0, () => 0.5);
    expect(leftShrine.phase).toBe('picker');
    expect(leftShrine.floor).toBe(2);
  });

  it('supports Shop Reroll, Risky Deep Rest, Tactical Flee, 24+ Dynamic Events, and round-trip persistence', () => {
    const run = startTowerRun(makeSlots(), 400, () => 0.5);

    // Shop Reroll
    const inShop = selectFloorChoice(
      { ...run, roomChoices: [{ id: 's1', kind: 'shop', title: 'Shop', subtitle: 'Buy' }] },
      0,
      () => 0.5,
    );
    const rerollCost = inShop.shopRerollCost ?? 35;
    const rerolled = rerollShop(inShop, () => 0.7);
    expect(rerolled.gold).toBe(inShop.gold - rerollCost);
    expect(rerolled.shopRerollCost).toBe(rerollCost + 25);

    // Deep Rest (Ambush on low roll, peaceful 70% heal on high roll)
    const deepAmbush = resolveRestAction({ ...run, hp: 30, phase: 'rest' }, 'deepRest', undefined, () => 0.05);
    expect(deepAmbush.phase).toBe('combat');
    expect(deepAmbush.combat?.enemy.isAmbush).toBe(true);

    const deepSafe = resolveRestAction({ ...run, hp: 30, phase: 'rest' }, 'deepRest', undefined, () => 0.9);
    expect(deepSafe.phase).toBe('picker');
    expect(deepSafe.hp).toBeGreaterThan(30);

    // Tactical Flee: anti-skip (stays on SAME floor & removes escaped node), 1x/turn lock on fail, blocked on Boss
    const inCombat = selectFloorChoice(run, 0, () => 0.4);
    expect(getFleePreview(inCombat).allowed).toBe(true);
    const failedFlee = fleeCombat(inCombat, () => 0.95);
    expect(failedFlee.phase).toBe('combat');
    expect(failedFlee.combat?.fleeAttempted).toBe(true);
    expect(getFleePreview(failedFlee).allowed).toBe(false);

    const fled = fleeCombat(inCombat, () => 0.2);
    expect(fled.phase).toBe('picker');
    expect(fled.floor).toBe(1); // Does NOT skip floor for free!
    expect(fled.roomChoices.length).toBeLessThan(inCombat.roomChoices.length);
    expect(fled.gold).toBeLessThan(inCombat.gold);

    const bossRun = selectFloorChoice(
      { ...run, floor: 10, roomChoices: generateFloorChoices(10, () => 0.4) },
      0,
      () => 0.4,
    );
    expect(getFleePreview(bossRun).allowed).toBe(false);
    expect(fleeCombat(bossRun, () => 0.2).phase).toBe('combat');

    // 25-Event catalog including Extraction Beacon (Safe Extract 100%) & floor-scaled Gold
    expect(EVENT_CATALOG.length).toBeGreaterThanOrEqual(25);
    const beaconExtract = resolveEventChoice(
      { ...run, phase: 'event', activeEventId: 'event-extraction-beacon', earnedGold: 200, earnedGems: 20 },
      0,
      () => 0.4,
    );
    expect(beaconExtract.phase).toBe('summary');
    expect(beaconExtract.summary?.extractionMode).toBe('safe');
    expect(beaconExtract.summary?.earnedGold).toBe(200);
    const pactEv = resolveEventChoice({ ...run, phase: 'event', activeEventId: 'event-black-pact' }, 0, () => 0.4);
    expect((pactEv.curses ?? []).length).toBe(1);
    expect(pactEv.runStatBonusPct).toBe(18);

    const gambleWin = resolveEventChoice({ ...run, phase: 'event', activeEventId: 'event-neon-roulette' }, 0, () => 0.1);
    expect(gambleWin.gold).toBeGreaterThan(run.gold);
    const gambleLose = resolveEventChoice({ ...run, phase: 'event', activeEventId: 'event-neon-roulette' }, 0, () => 0.95);
    expect((gambleLose.curses ?? []).length).toBe(1);

    const ambushEv = resolveEventChoice({ ...run, phase: 'event', activeEventId: 'event-mimic-signal' }, 0, () => 0.4);
    expect(ambushEv.phase).toBe('combat');
    expect(ambushEv.combat?.enemy.isAmbush).toBe(true);

    const blessEv = resolveEventChoice({ ...run, phase: 'event', activeEventId: 'event-purifier-pod' }, 1, () => 0.4);
    expect(blessEv.blessings?.some((b) => b.id === 'haste-overclock')).toBe(true);

    // Save/load preserves curses, blessings, anomalies
    const stateful = {
      ...blessEv,
      curses: ['tag-lag'] as const,
      activeAnomalies: ['crimson-overdrive'] as const,
    };
    const restored = loadTowerRun(serializeTowerRun({ ...stateful, curses: [...stateful.curses], activeAnomalies: [...stateful.activeAnomalies] }));
    expect(restored?.curses).toEqual(['tag-lag']);
    expect(restored?.activeAnomalies).toEqual(['crimson-overdrive']);
    expect(restored?.blessings?.some((b) => b.id === 'haste-overclock')).toBe(true);
  });

  it('decouples Run Gold from Lobby Gold and scales Shop/Shrine/Reroll prices cleanly by Sector', () => {
    expect(getStartingRunGold(1)).toBe(0);
    expect(getStartingRunGold(10)).toBe(160);
    expect(getStartingRunGold(50)).toBe(580);
    expect(getStartingRunGold(100)).toBe(1150);

    // Fresh Floor 1 run starts at 0 Run Gold; continuous per-floor scaling (+14.5%/floor, uncapped)
    const f1Run = startTowerRun(makeSlots(), getStartingRunGold(1), () => 0.5);
    expect(f1Run.gold).toBe(0);
    expect(getSectorPriceScale(1)).toBe(1);
    expect(getSectorPriceScale(2)).toBeGreaterThan(getSectorPriceScale(1));
    expect(getSectorPriceScale(10)).toBeCloseTo(2.305, 3);
    expect(getSectorPriceScale(50)).toBeCloseTo(8.105, 3);
    expect(getSectorPriceScale(120)).toBeGreaterThan(getSectorPriceScale(100));

    // Normal & Nightmare award IDENTICAL in-run Tower Coins (`gold`), while Lobby extraction (`earnedGold`) converts at 30% (2x in Nightmare)!
    const normFight = selectFloorChoice(
      { ...f1Run, floor: 20, difficulty: 'normal', roomChoices: [{ id: 'c1', kind: 'combat', title: 'Mob', subtitle: 'Fight', enemyId: 'bramble-cat' }] },
      0,
      () => 0.5,
    );
    const nmFight = selectFloorChoice(
      { ...f1Run, floor: 20, difficulty: 'nightmare', roomChoices: [{ id: 'c1', kind: 'combat', title: 'Mob', subtitle: 'Fight', enemyId: 'bramble-cat' }] },
      0,
      () => 0.5,
    );
    const normWin = resolveCombatVictory(normFight, { ...normFight.combat!, outcome: 'victory' }, () => 0.5);
    const nmWin = resolveCombatVictory(nmFight, { ...nmFight.combat!, outcome: 'victory' }, () => 0.5);
    expect(nmWin.gold).toBe(normWin.gold);
    expect(normWin.earnedGold).toBeLessThan(normWin.gold);
    expect(nmWin.earnedGold).toBe(normWin.earnedGold * 2);

    const shopF1 = selectFloorChoice(
      { ...f1Run, floor: 1, roomChoices: [{ id: 's1', kind: 'shop', title: 'Shop', subtitle: 'Shop' }] },
      0,
      () => 0.5,
    );
    const shopF55 = selectFloorChoice(
      { ...f1Run, floor: 55, roomChoices: [{ id: 's55', kind: 'shop', title: 'Shop', subtitle: 'Shop' }] },
      0,
      () => 0.5,
    );
    const elixirF1 = shopF1.shopItems.find((i) => i.kind === 'heal')!;
    const elixirF55 = shopF55.shopItems.find((i) => i.kind === 'heal')!;
    expect(elixirF55.cost).toBeGreaterThan(elixirF1.cost * 2);
    expect(getShrinePrices({ floor: 55, curses: [], activeAnomalies: [] }).train).toBeGreaterThan(
      getShrinePrices({ floor: 1, curses: [], activeAnomalies: [] }).train * 2,
    );

    // Safe Extract keeps 100% Loot & Depth Gems; Forced Abort & Defeat incur resource penalties!
    const meta = { ...createInitialMetaSave(), gold: 10000 };
    const richRun = {
      ...f1Run,
      floor: 18,
      floorsCleared: 17,
      gold: 15,
      earnedGold: 420,
      earnedGems: 40,
      earnedEssence: 100,
      earnedMaterials: { 'mat-enemy-crimson': 10 },
    };
    const safeOut = safeExtractFromRun(richRun);
    expect(safeOut.summary?.extractionMode).toBe('safe');
    expect(safeOut.summary?.earnedGold).toBe(420);
    expect(safeOut.summary?.extractionDepthGems).toBe(30);
    const afterSafeMeta = applyRunCompletion(meta, safeOut.summary!, safeOut.gold);
    expect(afterSafeMeta.gold).toBe(10420);

    // Forced Abort outside combat keeps 70% Gold/Essence, 65% Gems/Mats, 0 Depth Gems
    const abortRun = retreatFromRun(richRun);
    expect(abortRun.summary?.extractionMode).toBe('abort-run');
    expect(abortRun.summary?.earnedGold).toBe(Math.floor(420 * 0.7));
    expect(abortRun.summary?.extractionDepthGems).toBe(0);

    // Forced Abort mid-combat incurs heavier 50% penalty (anti rage-abort vs Defeat 65%/60%)
    const abortCombat = retreatFromRun({ ...richRun, phase: 'combat' });
    expect(abortCombat.summary?.extractionMode).toBe('abort-combat');
    expect(abortCombat.summary?.earnedGold).toBe(210);
    expect(abortCombat.summary?.extractionDepthGems).toBe(0);

    const defeatOut = resolveCombatDefeat({ ...richRun, phase: 'combat' });
    expect(defeatOut.summary?.extractionMode).toBe('defeat');
    expect(defeatOut.summary?.earnedGold).toBe(Math.floor(420 * 0.65));
    expect(defeatOut.summary?.extractionDepthGems).toBe(15);
  });

  it('awards Gems from Elites, Power Vaults, Deep Extraction, First-Clear Milestones (Normal & Nightmare), and Per-Chibi Mastery with anti-exploit guard', () => {
    const slots = makeSlots();
    let run = startTowerRun(slots, 0, () => 0.4);

    // 1. Elite combat drops Gems
    const eliteRoom = selectFloorChoice(
      { ...run, floor: 12, roomChoices: [{ id: 'el1', kind: 'elite', title: 'Elite', subtitle: 'Elite', enemyId: 'bramble-cat' }] },
      0,
      () => 0.4,
    );
    const wonElite = { ...eliteRoom.combat!, enemy: { ...eliteRoom.combat!.enemy, hp: 0 }, outcome: 'victory' as const };
    const afterElite = resolveCombatVictory(eliteRoom, wonElite, () => 0.4);
    expect(afterElite.earnedGems).toBeGreaterThanOrEqual(3); // 3 + floor(12/15) = 3
    expect(afterElite.combatWins).toBe(1);

    // 2. Power Vault Jackpot drops Gems
    const inVault = selectFloorChoice(
      { ...run, floor: 10, roomChoices: [{ id: 'v1', kind: 'treasure', title: 'Vault', subtitle: 'Vault' }] },
      0,
      () => 0.5,
    );
    const powerWin = resolveVaultAction(inVault, 'power', () => 0.9);
    expect(powerWin.earnedGems).toBeGreaterThanOrEqual(9); // 8 + floor(10/10) = 9

    // 3. Deep Extraction Bonus requires >= 3 floorsCleared (prevents Checkpoint-start immediate abort exploit!)
    expect(computeExtractionDepthGems({ floor: 100, floorsCleared: 0, difficulty: 'normal' })).toBe(0);
    expect(computeExtractionDepthGems({ floor: 18, floorsCleared: 17, difficulty: 'normal' })).toBe(30);
    expect(computeExtractionDepthGems({ floor: 18, floorsCleared: 17, difficulty: 'nightmare' })).toBe(60);

    // 4. First-Clear Milestones & Per-Chibi Mastery Gems (one-time claim + anti-exploit on 0 progress)
    let meta = createInitialMetaSave();
    const startGems = meta.gems;

    // Anti-exploit: Checkpoint B100F start + immediate abort (floorsCleared=0, combatWins=0, defeatedBosses=0) yields 0 milestone gems
    const exploitAbort = retreatFromRun(startTowerRun(slots, 0, () => 0.4, [], [], undefined, 99, undefined, 'normal', 100));
    const exploitPreview = previewRunMilestoneGems(meta, exploitAbort.summary!);
    expect(exploitPreview.firstClearGems).toBe(0);
    expect(exploitPreview.chibiMasteryGems).toBe(0);

    // Genuine climb to B10F with 3 starter Chibis awards First-Clear B10F (+60) + 3x Chibi Mastery B10F (+60)
    const realRun = retreatFromRun({
      ...run,
      floor: 10,
      floorsCleared: 9,
      combatWins: 6,
      defeatedBosses: 1,
      earnedGems: 35,
    });
    const preview1 = previewRunMilestoneGems(meta, realRun.summary!);
    expect(preview1.firstClearFloors).toEqual([10]);
    expect(preview1.firstClearGems).toBe(60);
    expect(preview1.chibiMasteryCount).toBe(3);
    expect(preview1.chibiMasteryGems).toBe(60);

    meta = applyRunCompletion(meta, realRun.summary!);
    expect(meta.gems).toBe(startGems + realRun.summary!.earnedGems + 60 + 60);
    expect(meta.claimedFloorMilestones).toEqual([10]);
    expect(meta.owned[slots[0].chibiId].bestFloor).toBe(10);
    expect(meta.owned[slots[0].chibiId].claimedMilestones).toEqual([10]);

    // Repeating B10F with the SAME 3 Chibis does NOT re-award already claimed milestones
    const previewRepeat = previewRunMilestoneGems(meta, realRun.summary!);
    expect(previewRepeat.firstClearGems).toBe(0);
    expect(previewRepeat.chibiMasteryGems).toBe(0);

    // Nightmare B10F claims the separate Nightmare First-Clear track at 2x Gems (+120)!
    const nmRun = retreatFromRun({
      ...run,
      difficulty: 'nightmare',
      floor: 10,
      floorsCleared: 9,
      combatWins: 6,
      defeatedBosses: 1,
      earnedGems: 105,
    });
    const nmPreview = previewRunMilestoneGems(meta, nmRun.summary!);
    expect(nmPreview.firstClearGems).toBe(120);
    meta = applyRunCompletion(meta, nmRun.summary!);

    // Save/load round-trip preserves claimedFloorMilestones, claimedNightmareMilestones, and per-Chibi bestFloor/claimedMilestones
    const reloaded = loadMetaSaveSafe(serializeMetaSave(meta));
    expect(reloaded.save.claimedFloorMilestones).toEqual([10]);
    expect(reloaded.save.claimedNightmareMilestones).toEqual([10]);
    expect(reloaded.save.owned[slots[0].chibiId].bestFloor).toBe(10);
    expect(reloaded.save.owned[slots[0].chibiId].claimedMilestones).toEqual([10]);
  });

  it('enforces 10-Floor Sector Pacing (anchored Shop x3/x7, Elite x5, Rest x9, Boss x10, zero same-floor duplicates, signal tiers)', () => {
    const slots = makeSlots();
    for (let seed = 1; seed <= 80; seed++) {
      const rng = createSeededRng(seed * 7919);
      let prevKinds: ('combat' | 'elite' | 'event' | 'rest' | 'shop' | 'treasure' | 'boss' | 'portal' | 'shrine')[] = [];
      for (let floor = 1; floor <= 30; floor++) {
        const choices = generateFloorChoices(floor, rng, { prevFloorKinds: prevKinds });
        const pos = ((floor - 1) % 10) + 1;
        if (pos === 10) {
          expect(choices).toHaveLength(1);
          expect(choices[0].kind).toBe('boss');
          prevKinds = [];
          continue;
        }
        expect(choices).toHaveLength(3);
        expect(choices[0].kind).toBe('combat');
        // Zero duplicate room kinds on the same floor
        expect(choices[1].kind).not.toBe(choices[2].kind);
        expect(choices[1].kind).not.toBe('combat');
        expect(choices[2].kind).not.toBe('combat');

        // B1F opener: never dead 0-Gold Shop or 100%-HP Rest
        if (floor === 1) {
          expect(choices[1].kind).toBe('event');
          expect(choices[2].kind).toBe('treasure');
        }
        if (pos === 3 || pos === 7) {
          expect(choices[2].kind).toBe('shop');
        }
        if (pos === 5) {
          expect(choices[1].kind).toBe('elite');
        }
        if (pos === 9) {
          expect(choices[2].kind).toBe('rest');
          expect(['shop', 'shrine']).toContain(choices[1].kind);
        }

        for (const c of choices) {
          if (c.kind === 'event') {
            expect(['green', 'violet', 'crimson']).toContain(c.signalTier);
          }
        }
        prevKinds = [choices[1].kind, choices[2].kind];
      }
    }

    // Signal Tier selection pulls a matching Event from EventCatalog
    const baseRun = startTowerRun(slots, 0, () => 0.4, [], [], undefined, 505);
    for (const tier of ['green', 'violet', 'crimson'] as const) {
      const entered = selectFloorChoice(
        {
          ...baseRun,
          roomChoices: [{ id: `ev-${tier}`, kind: 'event', title: 'Signal', subtitle: 'Sub', signalTier: tier }],
        },
        0,
        () => 0.3,
      );
      expect(entered.phase).toBe('event');
      expect(entered.activeEventId).toBeTruthy();
      expect(getEventSignalTier(entered.activeEventId!)).toBe(tier);
    }
  });

  it('wires 8 Pre-Run Tower Pacts, Color-Coded Sector Rules (Green/Gold/Red), and B30F Escalating Tower Laws', () => {
    const slots = makeSlots();

    // 1. Pact loot bonus sums and caps cleanly at +100%
    expect(computePactLootBonusPct([])).toBe(0);
    expect(computePactLootBonusPct(['costly-tempo', 'iron-bastion'])).toBe(45);
    expect(computePactLootBonusPct(TOWER_PACT_CATALOG.map((p) => p.id))).toBe(100);

    // 2. Combat effects of Pacts & Red Rules
    const combatWithPacts = createCombatState({
      floor: 1,
      slots,
      runLevel: 1,
      currentHp: 200,
      relicIds: [],
      activePacts: ['early-elites', 'iron-bastion', 'relay-desync', 'costly-tempo', 'glass-protocol'],
      activeAnomalies: ['turn-pressure'],
      enemyChibiId: STARTER_CHIBI_IDS[0],
      isBoss: false,
      isElite: true,
      rng: () => 0.3,
    });
    expect(combatWithPacts.enemy.eliteTraitId).toBeDefined(); // early-elites enables Traits on B1F
    expect(combatWithPacts.enemy.guard).toBeGreaterThanOrEqual(Math.round(combatWithPacts.enemy.maxHp * 0.25));
    expect(combatWithPacts.switchCost).toBeGreaterThanOrEqual(1); // relay-desync starts Switch at 1 AP
    expect(getEffectiveSkillApCost({ ...combatWithPacts, playerActionsThisTurn: 3 }, 1)).toBe(1);
    expect(getEffectiveSkillApCost({ ...combatWithPacts, playerActionsThisTurn: 4 }, 1)).toBe(2); // 5th+ skill taxed +1 AP

    // Turn Pressure adds +1 STR+ to enemy at end of enemy turn
    const afterEnemyTurn = endPlayerTurn(combatWithPacts, () => 0.5);
    if (afterEnemyTurn.outcome === 'ongoing') {
      expect(afterEnemyTurn.enemy.statuses.strUp ?? 0).toBeGreaterThanOrEqual(1);
    }

    // 3. Famine Market Pact raises Shop/Shrine prices by +25%
    const normalRun = startTowerRun(slots, 500, () => 0.4, [], [], undefined, 1001, undefined, 'normal', 1, []);
    const marketRun = startTowerRun(slots, 500, () => 0.4, [], [], undefined, 1001, undefined, 'normal', 1, ['black-market']);
    expect(getShrinePrices(marketRun).train).toBeGreaterThan(getShrinePrices(normalRun).train);

    // 4. Blood Tax Pact & Blood Seal Red Rule cut Rest healing cleanly
    const restNormal = resolveRestAction({ ...normalRun, phase: 'rest', hp: 10, maxHp: 1000 }, 'heal', undefined, () => 0.9);
    const restBloodTax = resolveRestAction(
      { ...normalRun, phase: 'rest', hp: 10, maxHp: 1000, activePacts: ['blood-tax'], activeAnomalies: ['blood-seal-law'] },
      'heal',
      undefined,
      () => 0.9,
    );
    expect(restBloodTax.hp).toBeLessThan(restNormal.hp);

    // 5. B30F Boss triggers Escalating Tower Law (pendingLawBeforeRoute) -> then 3 Color-Coded Mirror Route Portals (Green/Gold/Red)
    const f30BossRun = selectFloorChoice(
      {
        ...normalRun,
        floor: 30,
        chapter: 3,
        roomChoices: [{ id: 'b30', kind: 'boss', title: 'Boss', subtitle: 'B30F', enemyId: 'crimson-king' }],
      },
      0,
      () => 0.4,
    );
    const f30Won = resolveCombatVictory(f30BossRun, { ...f30BossRun.combat!, outcome: 'victory' }, () => 0.4);
    const afterBoon = pickRewardBoon(f30Won, f30Won.rewardBoons[0].id, () => 0.4);
    expect(afterBoon.phase).toBe('ascension');
    expect(afterBoon.pendingLawBeforeRoute).toBe(true);
    expect(afterBoon.pendingAscensionChoices?.length).toBe(3);

    const afterLaw = chooseAscensionModifier(afterBoon, afterBoon.pendingAscensionChoices![0], () => 0.4);
    expect(afterLaw.phase).toBe('route');
    expect(afterLaw.pendingLawBeforeRoute).toBe(false);
    expect(afterLaw.ascensionModifiers?.length).toBe(1);
    expect(afterLaw.pendingRouteChoices?.length).toBe(3);

    // Verify Portal 0 = Green (+0%), Portal 1 = Gold (+25%), Portal 2 = Red (+45%)
    const [rt0, rt1, rt2] = afterLaw.pendingRouteChoices!;
    expect(getTowerAnomalyById(rt0.anomalyId).tier).toBe('green');
    expect(rt0.rewardBonusPct).toBe(0);
    expect(getTowerAnomalyById(rt1.anomalyId).tier).toBe('gold');
    expect(rt1.rewardBonusPct).toBe(25);
    expect(getTowerAnomalyById(rt2.anomalyId).tier).toBe('red');
    expect(rt2.rewardBonusPct).toBe(45);
  });

  it('ships all 29 generated modifier, rule, law, and signal icon PNGs in public/modifiers/', () => {
    const expectedFiles = [
      ...TOWER_PACT_CATALOG.map((p) => p.icon),
      ...TOWER_ANOMALY_CATALOG.map((a) => a.icon),
      ...ASCENSION_MODIFIER_CATALOG.map((m) => m.icon!),
      'modifiers/signal-green.webp',
      'modifiers/signal-violet.webp',
      'modifiers/signal-crimson.webp',
    ];
    expect(expectedFiles).toHaveLength(29);
    for (const rel of expectedFiles) {
      const fullPath = resolve(process.cwd(), 'public', rel);
      expect(existsSync(fullPath), `Missing icon file: public/${rel}`).toBe(true);
    }
  });

  it('sanitizes invalid inheritedPassiveId in run saves and rejects corrupted combat enemy IDs', () => {
    const run = startTowerRun(makeSlots(), 200, () => 0.4);
    const inCombat = selectFloorChoice(run, 0, () => 0.4);
    expect(inCombat.phase).toBe('combat');
    expect(inCombat.combat).not.toBeNull();

    const withBadPassive = {
      ...inCombat,
      slots: [
        { ...inCombat.slots[0], inheritedPassiveId: 'deleted-passive-id' },
        inCombat.slots[1],
        inCombat.slots[2],
      ] as typeof inCombat.slots,
      combat: {
        ...inCombat.combat!,
        slots: [
          { ...inCombat.combat!.slots[0], inheritedPassiveId: 'deleted-passive-id' },
          inCombat.combat!.slots[1],
          inCombat.combat!.slots[2],
        ] as typeof inCombat.slots,
      },
    };
    const loadedGood = loadTowerRunSafe(serializeTowerRun(withBadPassive));
    expect(loadedGood.status).toBe('ok');
    expect(loadedGood.run?.slots[0].inheritedPassiveId).toBeNull();
    expect(loadedGood.run?.combat?.slots[0].inheritedPassiveId).toBeNull();

    const withBadEnemy = {
      ...inCombat,
      combat: {
        ...inCombat.combat!,
        enemy: {
          ...inCombat.combat!.enemy,
          chibiId: 'removed-enemy-id',
        },
      },
    };
    const loadedBad = loadTowerRunSafe(serializeTowerRun(withBadEnemy));
    expect(loadedBad.status).toBe('corrupted');
    expect(loadedBad.run).toBeNull();
  });

  it('supports in-run Duplicate Skill Mastery (+3 LV / -1T CD), Skill Draft swap, and Tech Shrine transmuteSkill', () => {
    const run = startTowerRun(makeSlots(), 500, () => 0.4, [], [], [
      { skillId: 'slash-strike', level: 1, currentCooldown: 0, runBonusPct: 40, mod: 'broken' },
      { skillId: 'obsidian-fortress', level: 1, currentCooldown: 0, runBonusPct: 20, mod: 'echo' },
      { skillId: 'arcane-bolt', level: 1, currentCooldown: 0, runBonusPct: 0 },
      { skillId: 'shield-bash', level: 1, currentCooldown: 0, runBonusPct: 0 },
    ], 54321);

    // 1. Duplicate Skill Mastery: obsidian-fortress has CD 2 -> gains +3 LV & -1T CD
    const dupRes = applySkillDraftOrUpgrade(run.equippedSkills, 'obsidian-fortress', 0);
    expect(dupRes.upgraded).toBe(true);
    expect(dupRes.nextSkills[1].level).toBe(4);
    expect(dupRes.nextSkills[1].cooldownReduction).toBe(1);

    // 2. New Skill Draft via pickRewardBoon preserves Slot Mod & 50% runBonusPct on replaced slot
    const draftRun = {
      ...run,
      phase: 'reward' as const,
      rewardBoons: [
        {
          id: 'boon-draft-test',
          kind: 'draftSkill' as const,
          skillId: 'phantom-slash',
          name: 'Draft: Phantom Slash',
          description: 'Swap slot',
          value: 2,
        },
      ],
    };
    const afterDraft = pickRewardBoon(draftRun, 'boon-draft-test', () => 0.5, 0);
    expect(afterDraft.equippedSkills[0].skillId).toBe('phantom-slash');
    expect(afterDraft.equippedSkills[0].level).toBe(2);
    expect(afterDraft.equippedSkills[0].mod).toBe('broken');
    expect(afterDraft.equippedSkills[0].runBonusPct).toBe(20);

    // 3. Tech Shrine transmuteSkill swaps slot deterministically matching getShrineTransmutedSkillId
    const expectedTransmuteId = getShrineTransmutedSkillId(afterDraft, 1);
    const shrinePrice = getShrinePrices(afterDraft).transmuteSkill;
    const afterTransmute = resolveShrineAction(
      { ...afterDraft, phase: 'shrine', gold: 500, shrineUsedServices: [] },
      'transmuteSkill',
      1,
    );
    expect(afterTransmute.gold).toBe(500 - shrinePrice);
    expect(afterTransmute.equippedSkills[1].skillId).toBe(expectedTransmuteId);
    expect(afterTransmute.equippedSkills[1].mod).toBe('echo');
    expect(afterTransmute.shrineUsedServices).toContain('transmuteSkill');
  });

  it('records defeatCause with floor, enemy info, and damage source on resolveCombatDefeat', () => {
    const run = startTowerRun(makeSlots(), 500, () => 0.4, undefined, undefined, undefined, 777);
    const entered = selectFloorChoice(run, 0, () => 0.4);
    const combat = createCombatState({
      floor: 1,
      slots: makeSlots(),
      skills: run.equippedSkills,
      runLevel: 1,
      currentHp: 1,
      relicIds: [],
      enemyChibiId: 'bramble-cat',
      isBoss: false,
      isElite: false,
      rng: () => 0.5,
    });
    const resolved = endPlayerTurn(
      {
        ...combat,
        enemy: {
          ...combat.enemy,
          intent: { kind: 'attack', damage: 250, hits: 1, guard: 0, label: 'Briar Claw' },
        },
      },
      () => 0.5,
    );
    expect(resolved.outcome).toBe('defeat');
    const finalSummary = resolveCombatDefeat(entered, resolved);
    expect(finalSummary.summary?.defeatCause).toEqual({
      floor: entered.floor,
      enemyId: resolved.enemy.chibiId,
      enemyName: resolved.enemy.name,
      isBoss: false,
      isElite: false,
      sourceLabel: resolved.lastDamageSource,
    });
  });
});
