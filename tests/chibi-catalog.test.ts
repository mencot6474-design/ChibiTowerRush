import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOSS_CHIBI_IDS,
  CHIBI_CATALOG,
  SEVEN_STAR_CHIBI_IDS,
  SIX_STAR_CHIBI_IDS,
  STARTER_CHIBI_IDS,
  computeChibiStats,
  getChibiById,
} from '../src/game/ChibiCatalog';
import { getPassiveById } from '../src/game/AbilityCatalog';
import { expandPassiveEffects } from '../src/game/CombatEngine';

describe('ChibiCatalog', () => {
  it('registers every folder in public/chibi (92 unique chibis)', () => {
    const folders = fs
      .readdirSync(path.resolve(process.cwd(), 'public/chibi'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    const catalogIds = CHIBI_CATALOG.map((c) => c.id).sort();
    expect(catalogIds.length).toBe(92);
    expect(catalogIds).toEqual(folders);
  });

  it('provides 3 valid starter chibis covering Offense, Magic/Utility, and Guard', () => {
    expect(STARTER_CHIBI_IDS).toHaveLength(3);
    const archetypes = STARTER_CHIBI_IDS.map((id) => getChibiById(id).archetype);
    expect(new Set(archetypes).size).toBe(3);
    expect(archetypes).toContain('MHP');
  });

  it('has boss pool and scales stats with level and awakening stars', () => {
    expect(BOSS_CHIBI_IDS.length).toBeGreaterThanOrEqual(10);
    const starter = getChibiById(STARTER_CHIBI_IDS[0]);
    const lv1 = computeChibiStats(starter, 1, 1);
    const lv10s3 = computeChibiStats(starter, 10, 3);
    expect(lv10s3.maxHp).toBeGreaterThan(lv1.maxHp);
    expect(lv10s3.str + lv10s3.agi + lv10s3.int).toBeGreaterThan(lv1.str + lv1.agi + lv1.int);
  });

  it('enforces exact ★1-★7 rarity distribution (10/10/10/10/19/21/12 = 92) with unique ★7 apex passives', () => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
    for (const c of CHIBI_CATALOG) {
      counts[c.rarity] = (counts[c.rarity] ?? 0) + 1;
    }
    expect(counts[1]).toBe(10);
    expect(counts[2]).toBe(10);
    expect(counts[3]).toBe(10);
    expect(counts[4]).toBe(10);
    expect(counts[5]).toBe(19);
    expect(counts[6]).toBe(21);
    expect(counts[7]).toBe(12);
    expect(SIX_STAR_CHIBI_IDS).toHaveLength(21);
    expect(SEVEN_STAR_CHIBI_IDS).toHaveLength(12);
    for (const id of SEVEN_STAR_CHIBI_IDS) {
      expect(getChibiById(id).passiveId).toBe(`apex-${id}`);
    }
  });

  it('gives all 19 ★5 chibis bespoke compound signatures and eliminates flat stat-stick passives across ★1-★5', () => {
    const FLAT_STAT_STICKS = new Set([
      'passive-str-might',
      'passive-int-focus',
      'passive-agi-grace',
      'passive-mhp-titan',
      'passive-turn-regen',
      'passive-crit-edge',
      'passive-heal-boost',
      'passive-pierce-edge',
      'passive-frost-chill',
      'passive-abyss-curse',
      'passive-counter-thorns',
    ]);
    const fiveStars = CHIBI_CATALOG.filter((c) => c.rarity === 5);
    expect(fiveStars).toHaveLength(19);
    const sigIds = new Set<string>();
    for (const c of fiveStars) {
      expect(c.passiveId).toBe(`sig-${c.id}`);
      sigIds.add(c.passiveId);
      const expanded = expandPassiveEffects([getPassiveById(c.passiveId)]);
      expect(expanded.length, `★5 ${c.id} should have compound signature passive`).toBeGreaterThanOrEqual(2);
    }
    expect(sigIds.size).toBe(19);

    for (const c of CHIBI_CATALOG.filter((ch) => ch.rarity <= 5)) {
      expect(FLAT_STAT_STICKS.has(c.passiveId), `${c.id} must not use flat passive ${c.passiveId}`).toBe(false);
    }
  });
});
