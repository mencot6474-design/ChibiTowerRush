import { describe, expect, it } from 'vitest';
import { CHIBI_CATALOG } from '../src/game/ChibiCatalog';
import {
  PASSIVE_CATALOG,
  SKILL_CATALOG,
  getPassiveById,
  getSkillById,
  getSwitchAbilityById,
} from '../src/game/AbilityCatalog';
import { EQUIPMENT_CATALOG } from '../src/game/EquipmentCatalog';
import { EQUIPMENT_SLOTS } from '../src/game/GameTypes';
import { RELIC_CATALOG } from '../src/game/RelicCatalog';
import { EVENT_CATALOG } from '../src/game/EventCatalog';

describe('Catalog Integrity', () => {
  it('resolves every starter skill, passive, and switch ability referenced by all 92 chibis', () => {
    for (const chibi of CHIBI_CATALOG) {
      expect(chibi.starterAbilityIds).toHaveLength(3);
      for (const abId of chibi.starterAbilityIds) {
        expect(getSkillById(abId).id).toBe(abId);
      }
      expect(getPassiveById(chibi.passiveId).id).toBe(chibi.passiveId);
      expect(getSwitchAbilityById(chibi.switchAbilityId).id).toBe(chibi.switchAbilityId);
    }
  });

  it('contains rich pools of skills, equipment across all 6 slots, passives, relics, and events without card draw', () => {
    expect(SKILL_CATALOG.length).toBeGreaterThanOrEqual(40);
    expect(EQUIPMENT_CATALOG.length).toBeGreaterThanOrEqual(36);
    expect(PASSIVE_CATALOG.length).toBeGreaterThanOrEqual(36);
    expect(RELIC_CATALOG.length).toBeGreaterThanOrEqual(16);
    expect(EVENT_CATALOG.length).toBeGreaterThanOrEqual(12);

    // Every equipment slot has all 6 Set Traits (1-to-1 bijection so every Set can reach 6pc!)
    const allTraits = ['crimson', 'frost', 'chrono', 'abyss', 'eclipse', 'astral'] as const;
    for (const slot of EQUIPMENT_SLOTS) {
      const items = EQUIPMENT_CATALOG.filter((e) => e.slot === slot);
      expect(items.length).toBe(6);
      for (const trait of allTraits) {
        expect(
          items.filter((i) => i.setTrait === trait).length,
          `slot ${slot} must have 1 ${trait} piece for 6pc`,
        ).toBe(1);
      }
    }

    // Verify no skill uses legacy 'draw' effect
    for (const sk of SKILL_CATALOG) {
      expect(sk.effects.some((e) => (e as { kind: string }).kind === 'draw')).toBe(false);
    }
  });
});
