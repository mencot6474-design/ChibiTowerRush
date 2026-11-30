import type { RelicDef } from './GameTypes';

export const MAX_ACTIVE_RELICS = 5;

export const RELIC_CATALOG: readonly RelicDef[] = [
  { id: 'relic-chrono-gear', name: 'Chrono Gear', rarity: 3, description: 'Start combat with +1 AP.', effect: { kind: 'bonusStartAp', amount: 1 } },
  { id: 'relic-iron-buckle', name: 'Iron Buckle', rarity: 1, description: 'Start combat with +10% Max HP Guard (min 20).', effect: { kind: 'bonusStartGuard', amount: 20, guardPct: 10 } },
  { id: 'relic-titan-heart', name: 'Titan Heart', rarity: 3, description: '+20% Max HP & MHP skills grant +1 extra MHP Combo stack.', effect: { kind: 'bonusMhpPct', pct: 20, extraCombo: 1 } },
  { id: 'relic-crimson-fang', name: 'Crimson Fang', rarity: 2, description: '+15% STR & STR skills grant +1 extra STR Combo stack.', effect: { kind: 'bonusStrPct', pct: 15, extraCombo: 1 } },
  { id: 'relic-zephyr-feather', name: 'Zephyr Feather', rarity: 2, description: '+15% AGI & AGI skills grant +1 extra AGI Combo stack.', effect: { kind: 'bonusAgiPct', pct: 15, extraCombo: 1 } },
  { id: 'relic-astral-lens', name: 'Astral Lens', rarity: 2, description: '+15% INT & INT skills grant +1 extra INT Combo stack.', effect: { kind: 'bonusIntPct', pct: 15, extraCombo: 1 } },
  { id: 'relic-tag-medallion', name: 'Tag Medallion', rarity: 2, description: 'Switching Chibi grants +8% Max HP Guard (min 16) & +1 extra Combo stack.', effect: { kind: 'onSwitchGuard', amount: 16, guardPct: 8, extraSwitchCombo: 1 } },
  { id: 'relic-relay-bell', name: 'Relay Bell', rarity: 3, description: 'Switching Chibi reduces all Skill CDs by 1; Cross-Combo resets Switch cost to 0 AP.', effect: { kind: 'onSwitchHaste', amount: 1, crossResetsSwitch: true } },
  { id: 'relic-golden-idol', name: 'Golden Idol', rarity: 2, description: '+30% Gold from battles.', effect: { kind: 'goldBonusPct', pct: 30 } },
  { id: 'relic-vampire-cup', name: 'Crimson Chalice', rarity: 3, description: 'Heal 12% Max HP after winning combat.', effect: { kind: 'onKillHealPct', pct: 12 } },
  { id: 'relic-barbed-wire', name: 'Barbed Ribbon', rarity: 2, description: 'Bleed deals +4 bonus damage per tick.', effect: { kind: 'bleedAmp', bonus: 4 } },
  { id: 'relic-hex-censer', name: 'Hex Censer', rarity: 2, description: 'Curse deals +5 bonus damage per tick.', effect: { kind: 'curseAmp', bonus: 5 } },
  { id: 'relic-frost-plate', name: 'Frost Plate', rarity: 3, description: 'Gain +6% Max HP Guard (min 12) at the start of every turn.', effect: { kind: 'turnStartGuard', amount: 12, guardPct: 6 } },
  { id: 'relic-exorcist-seal', name: 'Exorcist Seal', rarity: 3, description: 'Turn Start: Plant +1 MHP Sigil & +1 INT Sigil onto the enemy.', effect: { kind: 'turnStartSigil', stats: ['MHP', 'INT'], amount: 1 } },
  { id: 'relic-detonator-core', name: 'Detonator Core', rarity: 3, description: 'Sigil detonations deal +40% bonus damage; switching plants +1 matching Sigil.', effect: { kind: 'sigilMastery', burstPct: 40, onSwitchAmount: 1 } },
  { id: 'relic-sacred-censers', name: 'Sacred Judgment', rarity: 3, description: 'Offensive Heal: 75% of Overheal blasts the enemy as piercing damage.', effect: { kind: 'offensiveHeal', pct: 75 } },
  { id: 'relic-paladin-chalice', name: 'Aegis Chalice', rarity: 3, description: 'Protective Heal: All healing grants +55% of healed value as Guard.', effect: { kind: 'protectiveHeal', pct: 55 } },
  { id: 'relic-war-banner', name: 'Command Banner', rarity: 3, description: 'Buff Synergy: Start combat with +2 Action Buffs & +30% Buff Barrage DMG.', effect: { kind: 'buffMastery', startActionBuffs: 2, gainBonus: 0, barragePct: 30 } },
  { id: 'relic-chrono-metronome', name: 'Aura Metronome', rarity: 3, description: 'Overtime Synergy: End of Turn / Time Travel fires +1× 30% Stat Barrage hit per 2 active Buffs.', effect: { kind: 'eotBuffEcho', dmgPct: 30 } },
  { id: 'relic-boss-crown', name: 'Sovereign Crown', rarity: 5, bossOnly: true, description: '+1 Max AP every turn & All-Stat Combo Master (milestones trigger 1 stack faster).', effect: { kind: 'bonusStartAp', amount: 1, allStatMaster: true } },
  { id: 'relic-boss-aegis', name: 'Leviathan Scale', rarity: 5, bossOnly: true, description: '+20% Max HP & +15% Max HP starting Guard (min 35).', effect: { kind: 'bonusMhpAndGuard', mhpPct: 20, startGuard: 35, guardPct: 15 } },
  { id: 'relic-boss-prism', name: 'Singularity Prism', rarity: 5, bossOnly: true, description: '+15% STR/AGI/INT, Combo Blend (off-stat skills chain Combo), & +4% power per Combo stack.', effect: { kind: 'bonusAllStatsPct', pct: 15, comboBlend: true, comboPowerAmpPct: 4 } },
];

export function getRelicSalvageGold(relicId: string, floor: number): number {
  const def = getRelicById(relicId);
  const d = Math.max(0, Math.floor(floor) - 1);
  const floorScale = 1 + d * 0.145;
  return Math.round((34 + def.rarity * 12) * floorScale);
}

const RELIC_MAP = new Map(RELIC_CATALOG.map((r) => [r.id, r]));

export function getRelicById(id: string): RelicDef {
  const found = RELIC_MAP.get(id);
  if (!found) throw new Error(`Unknown relic id: ${id}`);
  return found;
}

export function pickRandomRelic(
  ownedIds: readonly string[],
  rng: () => number = Math.random,
  bossOnly = false,
): RelicDef | null {
  const owned = new Set(ownedIds);
  const candidates = RELIC_CATALOG.filter(
    (r) => !owned.has(r.id) && (bossOnly ? Boolean(r.bossOnly) : !r.bossOnly),
  );
  if (candidates.length === 0) {
    const fallback = RELIC_CATALOG.filter((r) => !owned.has(r.id));
    if (fallback.length === 0) return null;
    return fallback[Math.floor(rng() * fallback.length)];
  }
  return candidates[Math.floor(rng() * candidates.length)];
}
