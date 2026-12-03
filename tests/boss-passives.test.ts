import { describe, expect, it } from 'vitest';
import { STARTER_CHIBI_IDS } from '../src/game/ChibiCatalog';
import {
  castEquippedSkill,
  createCombatState,
  endPlayerTurn,
  getActiveSingularityLaw,
  switchActiveChibi,
  useBasicAttack,
} from '../src/game/CombatEngine';
import type { CombatSkillSlot, EquippedChibiSlot, RunBlessingId, RunCurseId, TowerAnomalyId } from '../src/game/GameTypes';
import { BOSS_PASSIVE_CATALOG, ELITE_TRAIT_CATALOG, getBossPassiveForChibi } from '../src/game/TowerSystemsCatalog';

function makeSlots(): [EquippedChibiSlot, EquippedChibiSlot, EquippedChibiSlot] {
  return [
    { chibiId: STARTER_CHIBI_IDS[0], stars: 4, inheritedPassiveId: null }, // STR
    { chibiId: STARTER_CHIBI_IDS[1], stars: 4, inheritedPassiveId: null }, // MHP
    { chibiId: STARTER_CHIBI_IDS[2], stars: 4, inheritedPassiveId: null }, // INT
  ];
}

function makeSkills(ids: string[]): CombatSkillSlot[] {
  return ids.map((skillId) => ({
    skillId,
    level: 5,
    currentCooldown: 0,
    runBonusPct: 0,
  }));
}

function makeBossCombat(
  bossId: string,
  extra?: {
    skills?: CombatSkillSlot[];
    relicIds?: string[];
    activeAnomalies?: TowerAnomalyId[];
    activeCurses?: RunCurseId[];
    activeBlessings?: RunBlessingId[];
    floor?: number;
  },
) {
  return createCombatState({
    floor: extra?.floor ?? 10,
    chapterId: 'ruins',
    slots: makeSlots(),
    skills: extra?.skills ?? makeSkills(['slash-strike', 'iron-guard', 'arcane-bolt', 'swift-cut']),
    runLevel: 20,
    runStatBonusPct: 60,
    currentHp: 5000,
    relicIds: extra?.relicIds ?? [],
    activeAnomalies: extra?.activeAnomalies,
    activeCurses: extra?.activeCurses,
    activeBlessings: extra?.activeBlessings,
    enemyChibiId: bossId,
    isBoss: true,
    isElite: false,
    rng: () => 0.5,
  });
}

describe('12 Signature Chapter Boss Passives, 5 Elite Traits & Tower Run Modifiers', () => {
  it('maps every Chapter 1-12 Boss to a unique Boss Passive definition', () => {
    expect(BOSS_PASSIVE_CATALOG).toHaveLength(12);
    const ids = new Set(BOSS_PASSIVE_CATALOG.map((b) => b.id));
    const chibis = new Set(BOSS_PASSIVE_CATALOG.map((b) => b.bossChibiId));
    expect(ids.size).toBe(12);
    expect(chibis.size).toBe(12);
    for (const def of BOSS_PASSIVE_CATALOG) {
      expect(getBossPassiveForChibi(def.bossChibiId)?.id).toBe(def.id);
    }
  });

  it('Ch.1 Ashen Titan (Cinder Shell): reduces first 2 hits by 35% and stuns Boss (Dizzy) when Guard breaks', () => {
    const base = makeBossCombat('ashen-titan');
    expect(base.enemy.bossPassiveId).toBe('cinder-shell');

    // Hit 1 vs Hit 3 on zero-guard boss to prove first 2 hits are mitigated
    const s0 = { ...base, ap: 10, enemy: { ...base.enemy, guard: 0, hp: 99999, maxHp: 99999 } };
    const after1 = useBasicAttack(s0, () => 0.5);
    const dmg1 = s0.enemy.hp - after1.enemy.hp;
    const after2 = useBasicAttack(after1, () => 0.5);
    const after3 = useBasicAttack(after2, () => 0.5);
    const dmg3 = after2.enemy.hp - after3.enemy.hp;
    expect(dmg3).toBeGreaterThan(dmg1);

    // Breaking Guard applies Dizzy 1
    const withTinyGuard = { ...base, enemy: { ...base.enemy, guard: 5 } };
    const broke = useBasicAttack(withTinyGuard, () => 0.5);
    expect(broke.enemy.guard).toBe(0);
    expect(broke.enemy.statuses.dizzy ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('Ch.2 Obsidian Sovereign (Obsidian Thorns): reflects direct hits (Guard absorbs first)', () => {
    const base = makeBossCombat('obsidian-sovereign');
    expect(base.enemy.bossPassiveId).toBe('sovereign-thorns');

    // Unguarded hit reflects to HP
    const unguarded = { ...base, playerGuard: 0 };
    const afterUnguarded = useBasicAttack(unguarded, () => 0.5);
    expect(afterUnguarded.playerHp).toBeLessThan(unguarded.playerHp);

    // Guarded hit absorbs thorns cleanly without HP loss
    const guarded = { ...base, playerGuard: 500 };
    const afterGuarded = useBasicAttack(guarded, () => 0.5);
    expect(afterGuarded.playerHp).toBe(guarded.playerHp);
    expect(afterGuarded.playerGuard).toBeLessThan(500);
  });

  it('Ch.3 Crimson King (Blood Seal): cuts Healing by 50% and blocks Offensive Overheal blasts', () => {
    const king = makeBossCombat('crimson-king', {
      skills: makeSkills(['mend-light', 'iron-guard', 'slash-strike', 'swift-cut']),
      relicIds: ['relic-sacred-censers'], // Offensive Heal 75%
    });
    expect(king.enemy.bossPassiveId).toBe('hemorrhage-aura');

    // Full HP + Mend Light should NOT deal Offensive Overheal damage to Crimson King
    const hpBefore = king.enemy.hp;
    const afterHeal = castEquippedSkill(king, 0, () => 0.5);
    expect(afterHeal.enemy.hp).toBe(hpBefore);
    expect(afterHeal.lastEvents.some((e) => e.type === 'bossPassive' && e.name === 'Blood Seal')).toBe(true);
  });

  it('Ch.4 Rime Duchess (Permafrost Lock): increases Switch AP cost by +2 and inflicts Chill on Switch', () => {
    const rime = makeBossCombat('rime-duchess');
    expect(rime.enemy.bossPassiveId).toBe('permafrost-lock');

    const switched = switchActiveChibi(rime, 1, () => 0.5);
    expect(switched.switchCost).toBe(2);
    expect(switched.playerStatuses.chill ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('Ch.5 Abyssal Leviathan (Abyssal Pressure): compresses combat Max HP and inflicts Curse at Boss turn end', () => {
    const lev = makeBossCombat('abyssal-leviathan');
    expect(lev.enemy.bossPassiveId).toBe('crushing-depths');

    const maxBefore = lev.playerMaxHp;
    const next = endPlayerTurn(lev, () => 0.5);
    expect(next.playerMaxHp).toBeLessThan(maxBefore);
    expect(next.playerStatuses.curse ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('Ch.6 Chrono Sovereign (Temporal Tax): taxes 5th+ player action in one turn and caps Time Travel to 1 cycle', () => {
    const chrono = makeBossCombat('chrono-sovereign', {
      skills: makeSkills(['time-travel', 'slash-strike', 'iron-guard', 'swift-cut']),
    });
    expect(chrono.enemy.bossPassiveId).toBe('temporal-tax');

    // Time Travel with 4 AP should be capped to 1 cycle
    const tt = castEquippedSkill({ ...chrono, ap: 4 }, 0, () => 0.5);
    const ttEv = tt.lastEvents.find((e) => e.type === 'timeTravel');
    expect(ttEv && ttEv.type === 'timeTravel' ? ttEv.cycles : 0).toBe(1);

    // 5th action in a single turn grants Boss Guard & STR+
    let s = { ...chrono, ap: 10, enemy: { ...chrono.enemy, guard: 0, hp: 99999, maxHp: 99999 } };
    for (let i = 0; i < 4; i++) s = useBasicAttack(s, () => 0.5);
    const guardBefore5th = s.enemy.guard;
    const after5th = useBasicAttack(s, () => 0.5);
    expect(after5th.enemy.guard).toBeGreaterThan(guardBefore5th);
    expect(after5th.enemy.statuses.strUp ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('Ch.7 Solaris Queen (Solar Phase Gate): clamps lethal burst at 75% then 50% HP and activates 1T Solar Barrier', () => {
    const solaris = makeBossCombat('solaris-queen');
    expect(solaris.enemy.bossPassiveId).toBe('radiant-aegis');

    // First massive hit stops cleanly at 75% Phase Break (cleanses & grants +10% Shield)
    const buffed = {
      ...solaris,
      ap: 5,
      stats: { ...solaris.stats, str: 50000 },
      playerMaxHp: 999999,
      playerHp: 999999,
      enemy: { ...solaris.enemy, guard: 0, hp: 1000, maxHp: 1000, statuses: { bleed: 5 } },
    };
    const after75 = useBasicAttack(buffed, () => 0.5);
    expect(after75.outcome).toBe('ongoing');
    expect(after75.enemy.hp).toBe(750);
    expect(after75.enemy.statuses.bleed ?? 0).toBe(0);

    // Second massive hit crosses 50% -> activates Solar Phase Gate (bossPhaseTriggered + bossInvincibleTurns = 1)
    const after50 = useBasicAttack(
      { ...after75, enemy: { ...after75.enemy, guard: 0, statuses: { bleed: 4 } } },
      () => 0.5,
    );
    expect(after50.outcome).toBe('ongoing');
    expect(after50.enemy.hp).toBe(500);
    expect(after50.enemy.bossPhaseTriggered).toBe(true);
    expect(after50.enemy.bossInvincibleTurns).toBe(1);
    expect(after50.enemy.statuses.bleed ?? 0).toBe(0); // debuffs cleansed!
  });

  it('Ch.8 Crimson Eye Sovereign (Shatter Gaze): pierces 50% of player Guard and inflicts Blind when unbuffed', () => {
    const eye = makeBossCombat('crimson-eye-sovereign');
    expect(eye.enemy.bossPassiveId).toBe('shatter-gaze');

    // Attacking with 0 active buffs inflicts Blind 1
    const attacked = useBasicAttack({ ...eye, playerStatuses: {} }, () => 0.5);
    expect(attacked.playerStatuses.blind ?? 0).toBeGreaterThanOrEqual(1);

    // Even with huge Guard, Boss hit pierces 50% into HP
    const guarded = { ...eye, playerGuard: 50000, playerHp: 2000, playerMaxHp: 2000 };
    const afterEnemyTurn = endPlayerTurn(guarded, () => 0.5);
    expect(afterEnemyTurn.playerHp).toBeLessThan(2000);
  });

  it('Ch.9 Cosmic Monarch (Astral Siphon): siphons up to 3 player buffs into Boss Guard & STR+', () => {
    const cosmic = makeBossCombat('cosmic-monarch');
    expect(cosmic.enemy.bossPassiveId).toBe('astral-siphon');

    const buffedPlayer = {
      ...cosmic,
      playerStatuses: { strAction: 2, strUp: 2 },
      enemy: { ...cosmic.enemy, guard: 0 },
    };
    const afterTurn = endPlayerTurn(buffedPlayer, () => 0.5);
    // 3 stacks stolen (2 strAction + 1 strUp -> remaining 1 strUp decays to 0 at turn end)
    expect(afterTurn.playerStatuses.strAction ?? 0).toBe(0);
    expect(afterTurn.enemy.guard).toBeGreaterThan(0);
    expect(afterTurn.lastEvents.some((e) => e.type === 'bossPassive' && e.name === 'Astral Siphon')).toBe(true);
  });

  it('Ch.10 Elysian Seraph (Sanctified Purity): halves DoT/Sigils at turn end and revives once on lethal hit', () => {
    const seraph = makeBossCombat('elysian-seraph');
    expect(seraph.enemy.bossPassiveId).toBe('sanctified-purity');

    // End of turn halves debuff/sigil stacks & heals (use intSigil so STR lead's EoT strike doesn't detonate it first)
    const marked = {
      ...seraph,
      ap: 0,
      enemy: { ...seraph.enemy, hp: Math.floor(seraph.enemy.maxHp * 0.5), statuses: { bleed: 6, intSigil: 4 } },
    };
    const afterEot = endPlayerTurn(marked, () => 0.5);
    expect(afterEot.enemy.statuses.intSigil ?? 0).toBe(2);

    // First lethal hit revives once; second lethal hit wins
    const lethalReady = {
      ...seraph,
      stats: { ...seraph.stats, str: 50000 },
      enemy: { ...seraph.enemy, guard: 0, hp: 10 },
    };
    const revived = useBasicAttack(lethalReady, () => 0.5);
    expect(revived.outcome).toBe('ongoing');
    expect(revived.enemy.bossReviveUsed).toBe(true);
    expect(revived.enemy.hp).toBeGreaterThan(0);

    const killed = useBasicAttack({ ...revived, ap: 3 }, () => 0.5);
    expect(killed.outcome).toBe('victory');
  });

  it('Ch.11 Aether Monarch (Prismatic Shift): adapts at Combo x5 and clears adaptation on Cross-Combo', () => {
    const aether = makeBossCombat('aether-monarch');
    expect(aether.enemy.bossPassiveId).toBe('prismatic-adaptation');

    let s = { ...aether, ap: 10, enemy: { ...aether.enemy, guard: 0, hp: 99999, maxHp: 99999 } };
    for (let i = 0; i < 5; i++) s = useBasicAttack(s, () => 0.5);
    expect(s.enemy.bossAdaptedStat).toBe('STR');

    // Cross-Combo via switching to MHP slot clears adaptation!
    const crossed = switchActiveChibi(s, 1, () => 0.5);
    expect(crossed.enemy.bossAdaptedStat).toBeNull();
  });

  it('Ch.12 Singularity (Event Horizon): caps single-turn damage at 40% MHP and rotates Sovereign Laws every 2 turns', () => {
    const sing = makeBossCombat('singularity');
    expect(sing.enemy.bossPassiveId).toBe('event-horizon');
    expect(getActiveSingularityLaw(sing.enemy)?.id).toBe('thorns');

    // Hit 1 clamps at 75% Phase Break (750 HP); Hit 2 pushes down to the 40% turn cap floor (600 HP)
    const hit1 = useBasicAttack(
      {
        ...sing,
        ap: 5,
        playerMaxHp: 999999,
        playerHp: 999999,
        stats: { ...sing.stats, str: 99999 },
        enemy: { ...sing.enemy, guard: 0, hp: 1000, maxHp: 1000 },
      },
      () => 0.5,
    );
    expect(hit1.enemy.hp).toBe(750);
    const hit2 = useBasicAttack({ ...hit1, enemy: { ...hit1.enemy, guard: 0 } }, () => 0.5);
    expect(hit2.enemy.hp).toBe(600);

    // After 2 enemy turns, Law rotates from Law I (thorns) -> Law II (pierce)
    const t2 = endPlayerTurn(sing, () => 0.5);
    const t3 = endPlayerTurn(t2, () => 0.5);
    expect(getActiveSingularityLaw(t3.enemy)?.id).toBe('pierce');
  });

  it('Boss Resilience: Poise Break stuns Boss 1T (+25% Stagger DMG), resets Poise, & grants 2T CC Immunity', () => {
    // Use eclipse-nova (INT, dizzy 1) -> -40 Poise per cast; 3 casts drop 100 -> 0
    const bossCombat = makeBossCombat('ashen-titan', {
      floor: 10,
      skills: makeSkills(['eclipse-nova', 'slash-strike', 'iron-guard', 'swift-cut']),
    });
    expect(bossCombat.enemy.bossMaxPoise).toBe(100);
    expect(bossCombat.enemy.bossPoise).toBe(100);

    const hp100 = {
      ...bossCombat,
      ap: 12,
      enemy: { ...bossCombat.enemy, guard: 0, hp: 500000, maxHp: 500000 },
    };
    // Cast 1: -40 Poise -> 60 left
    const c1 = castEquippedSkill(hp100, 0, () => 0.5);
    expect(c1.enemy.bossPoise).toBe(60);
    expect(c1.enemy.bossStunnedTurns).toBe(0);

    // Cast 2 (reset CD): -40 Poise -> 20 left
    const c2 = castEquippedSkill(
      { ...c1, skills: c1.skills.map((sk) => ({ ...sk, currentCooldown: 0 })) },
      0,
      () => 0.5,
    );
    expect(c2.enemy.bossPoise).toBe(20);

    // Cast 3: Poise hits <= 0 -> Stunned 1T + Poise reset to 100!
    const c3 = castEquippedSkill(
      { ...c2, skills: c2.skills.map((sk) => ({ ...sk, currentCooldown: 0 })) },
      0,
      () => 0.5,
    );
    expect(c3.enemy.bossStunnedTurns).toBe(1);
    expect(c3.enemy.bossPoise).toBe(100);

    // Staggered hit deals +25% bonus DMG vs non-stunned basic hit
    const staggeredHit = useBasicAttack(c3, () => 0.5);
    const baselineHit = useBasicAttack(hp100, () => 0.5);
    expect(staggeredHit.enemy.hp).toBeLessThan(c3.enemy.hp);
    expect(c3.enemy.hp - staggeredHit.enemy.hp).toBeGreaterThan(
      hp100.enemy.hp - baselineHit.enemy.hp,
    );

    // Ending turn while Stunned skips Boss attack completely & activates 2T CC Immunity
    const hpBeforeTurn = staggeredHit.playerHp;
    const afterStunSkip = endPlayerTurn(staggeredHit, () => 0.5);
    expect(afterStunSkip.playerHp).toBe(hpBeforeTurn);
    expect(afterStunSkip.enemy.bossStunnedTurns).toBe(0);
    expect(afterStunSkip.enemy.bossCcImmuneTurns).toBe(2);

    // New dizzy during 2T CC Immunity does NOT reduce Poise
    const blockedCc = castEquippedSkill(
      { ...afterStunSkip, ap: 6, skills: afterStunSkip.skills.map((sk) => ({ ...sk, currentCooldown: 0 })) },
      0,
      () => 0.5,
    );
    expect(blockedCc.enemy.bossPoise).toBe(100);
    expect(blockedCc.enemy.statuses.dizzy ?? 0).toBe(0);
  });

  it('Boss Resilience: Phase Break (75/50/25%) cleanses, grants 10% Shield, counters out-of-turn & Enrages at Turn 6+', () => {
    const bossCombat = makeBossCombat('abyssal-leviathan', { floor: 50 });
    const start = {
      ...bossCombat,
      ap: 8,
      playerGuard: 0,
      playerMaxHp: 20000,
      playerHp: 20000,
      stats: { ...bossCombat.stats, str: 8000 },
      enemy: {
        ...bossCombat.enemy,
        guard: 0,
        hp: 10000,
        maxHp: 10000,
        atk: 400,
        statuses: { bleed: 6, curse: 4 },
      },
    };
    const afterPhase75 = useBasicAttack(start, () => 0.5);
    expect(afterPhase75.enemy.hp).toBe(7500);
    expect(afterPhase75.enemy.guard).toBe(1000); // 10% Max HP Shield
    expect(afterPhase75.enemy.statuses.bleed ?? 0).toBe(0); // Cleansed!
    expect(afterPhase75.enemy.statuses.curse ?? 0).toBe(0);
    expect(afterPhase75.enemy.bossThresholdsTriggered).toEqual([75]);
    expect(afterPhase75.playerHp).toBeLessThan(20000); // Counter attack landed out-of-turn!

    // Advance turns to Turn 6 and verify Soft Enrage (+15%/turn starting Turn 6)
    let turnState = makeBossCombat('obsidian-sovereign', { floor: 20 });
    turnState = { ...turnState, playerMaxHp: 999999, playerHp: 999999, ap: 0 };
    for (let t = 1; t <= 4; t++) {
      turnState = endPlayerTurn(turnState, () => 0.5);
      expect(turnState.enemy.bossEnrageStacks ?? 0).toBe(0);
    }
    // Ending Turn 5 -> enters Turn 6 -> Enrage Stack 1 (+15% DMG)
    const turn6 = endPlayerTurn(turnState, () => 0.5);
    expect(turn6.turn).toBe(6);
    expect(turn6.enemy.bossEnrageStacks).toBe(1);
    const turn7 = endPlayerTurn(turn6, () => 0.5);
    expect(turn7.turn).toBe(7);
    expect(turn7.enemy.bossEnrageStacks).toBe(2);
  });

  it('applies Elite Traits on B11F+ Elites and Tower Anomalies / Curses / Blessings in Combat', () => {
    expect(ELITE_TRAIT_CATALOG).toHaveLength(8);

    const elite = createCombatState({
      floor: 15,
      chapterId: 'underground',
      slots: makeSlots(),
      runLevel: 15,
      currentHp: 1000,
      relicIds: [],
      activeAnomalies: ['resonance-surge', 'crimson-overdrive'],
      activeCurses: ['tag-lag', 'static-bleed', 'cracked-aegis'],
      activeBlessings: ['vanguard-vigor', 'aegis-shield', 'sigil-echo'],
      enemyChibiId: 'chain-arbiter',
      isBoss: false,
      isElite: true,
      rng: () => 0.1,
    });

    expect(elite.enemy.eliteTraitId).toBeDefined();
    expect(elite.enemy.statuses.counter ?? 0).toBeGreaterThanOrEqual(2); // resonance-surge
    expect(elite.switchCost).toBeGreaterThanOrEqual(1); // tag-lag
    expect(elite.playerStatuses.bleed ?? 0).toBe(2); // static-bleed
    expect(elite.playerStatuses.regen ?? 0).toBe(2); // vanguard-vigor
    expect(elite.maxAp).toBeGreaterThanOrEqual(4); // vanguard-vigor +1 AP
    expect(elite.playerGuard).toBeGreaterThan(0); // aegis-shield
    expect(elite.enemy.statuses.strSigil ?? 0).toBe(2); // sigil-echo for STR lead
  });
});
