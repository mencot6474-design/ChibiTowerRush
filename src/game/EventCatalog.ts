import type { EventDef, SignalTier } from './GameTypes';

/**
 * 24 Neo-Shibuya Tower Encounter Events:
 * Mix of classic risk/reward trades, 50/50 gambles, ambush combats, Corruption pacts,
 * Overclock Blessings, Relic transmutation, Neural level boosts, Purify shrines, and Rift Portals.
 */
export const EVENT_CATALOG: readonly EventDef[] = [
  {
    id: 'event-blood-altar',
    title: 'Crimson Altar',
    tag: 'CURSE',
    prompt: 'A glowing spire pulses with forbidden signal resonance, offering a Relic in exchange for vitality.',
    options: [
      { label: 'Offer Vitality (-20% HP)', description: 'Lose 20% HP, claim a random Relic.', outcome: { kind: 'tradeHpForRelic', hpCostPct: 20 } },
      { label: 'Rest Beside It', description: 'Recover 20% Max HP safely.', outcome: { kind: 'healPct', pct: 20 } },
    ],
  },
  {
    id: 'event-gilded-chest',
    title: 'Gilded Vault',
    tag: 'GAMBLE',
    prompt: 'A laser-rigged vault gleams with tower coins — but motion sensors flicker inside.',
    options: [
      { label: 'Pry Open (-12% HP)', description: 'Take 12% HP shock damage, claim scaled Tower Gold.', outcome: { kind: 'tradeHpForGold', hpCostPct: 12, gold: 80 } },
      { label: 'Take Loose Coins', description: 'Safely pocket scaled loose coins.', outcome: { kind: 'gainGold', gold: 35 } },
    ],
  },
  {
    id: 'event-astral-fountain',
    title: 'Astral Spring',
    tag: 'SHRINE',
    prompt: 'Starlight coolant shimmers in a cracked marble basin.',
    options: [
      { label: 'Drink Deeply', description: 'Restore 35% Max HP.', outcome: { kind: 'healPct', pct: 35 } },
      { label: 'Bless Your Vessel', description: 'Gain +25 Max HP permanently for this run.', outcome: { kind: 'gainMaxHp', amount: 25 } },
    ],
  },
  {
    id: 'event-ancient-library',
    title: 'Tome of Echoes',
    tag: 'BOON',
    prompt: 'Floating holo-grimoires whisper forgotten Neo-Shibuya combat protocols.',
    options: [
      { label: 'Empower Skill', description: 'Boost a random equipped Skill by +25% power this run.', outcome: { kind: 'empowerSkill', bonusPct: 25 } },
      { label: 'Channel Resonance', description: 'Gain +10% All Stats for this run.', outcome: { kind: 'boostAllStats', pct: 10 } },
    ],
  },
  {
    id: 'event-void-mirror',
    title: 'Mirror of Null',
    tag: 'BOON',
    prompt: 'Your holographic reflection offers to sharpen your combat stance.',
    options: [
      { label: 'Overclock Stance (-10% HP)', description: 'Lose 10% HP to gain +15% All Stats this run.', outcome: { kind: 'boostAllStats', pct: 15, hpCostPct: 10 } },
      { label: 'Absorb Reflection', description: 'Gain 65 Gold.', outcome: { kind: 'gainGold', gold: 65 } },
    ],
  },
  {
    id: 'event-chrono-anvil',
    title: 'Chrono Anvil',
    tag: 'SHRINE',
    prompt: 'A spectral smith strikes sparks out of frozen time.',
    options: [
      { label: 'Temper Skills (-10% HP)', description: 'Lose 10% HP to empower an equipped Skill (+30%).', outcome: { kind: 'empowerSkill', bonusPct: 30, hpCostPct: 10 } },
      { label: 'Collect Shards', description: 'Gain 60 Gold.', outcome: { kind: 'gainGold', gold: 60 } },
    ],
  },
  {
    id: 'event-frost-shrine',
    title: 'Rime Shrine',
    tag: 'SHRINE',
    prompt: 'Ice crystals hum with protective energy around an ancient core.',
    options: [
      { label: 'Embrace Cold (-10% HP)', description: 'Gain +35 Max HP (-10% current HP).', outcome: { kind: 'gainMaxHp', amount: 35, hpCostPct: 10 } },
      { label: 'Warm Fire', description: 'Restore 25% Max HP.', outcome: { kind: 'healPct', pct: 25 } },
    ],
  },
  {
    id: 'event-merchant-ghost',
    title: 'Wandering Appraiser',
    tag: 'BOON',
    prompt: 'A hooded spirit drops a sealed black-market case at your feet.',
    options: [
      { label: 'Accept Relic (-15% HP)', description: 'Lose 15% HP, claim a random Relic.', outcome: { kind: 'tradeHpForRelic', hpCostPct: 15 } },
      { label: 'Ask for Coin', description: 'Gain 75 Gold.', outcome: { kind: 'gainGold', gold: 75 } },
    ],
  },
  {
    id: 'event-eclipse-duel',
    title: 'Eclipse Pedestal',
    tag: 'BOON',
    prompt: 'A cracked blade radiates fierce tactical energy.',
    options: [
      { label: 'Absorb Edge', description: 'Gain +12% All Stats for this run.', outcome: { kind: 'boostAllStats', pct: 12 } },
      { label: 'Salvage Hilt', description: 'Gain 55 Gold.', outcome: { kind: 'gainGold', gold: 55 } },
    ],
  },
  {
    id: 'event-lullaby-bell',
    title: 'Lullaby Bell',
    tag: 'SHRINE',
    prompt: 'A gentle chime echoes across the stairwell, soothing worn neural links.',
    options: [
      { label: 'Listen & Rest', description: 'Heal 30% Max HP.', outcome: { kind: 'healPct', pct: 30 } },
      { label: 'Ring for Fortune', description: 'Gain 70 Gold.', outcome: { kind: 'gainGold', gold: 70 } },
    ],
  },
  {
    id: 'event-starwell-rift',
    title: 'Starwell Rift',
    tag: 'BOON',
    prompt: 'Cosmic dust swirls around a floating combat sigil.',
    options: [
      { label: 'Empower Skill', description: 'Boost a random equipped Skill by +25% this run.', outcome: { kind: 'empowerSkill', bonusPct: 25 } },
      { label: 'Fortify Vessel', description: 'Gain +25 Max HP.', outcome: { kind: 'gainMaxHp', amount: 25 } },
    ],
  },
  {
    id: 'event-abyss-bargain',
    title: 'Abyssal Bargain',
    tag: 'CURSE',
    prompt: 'Shadows whisper a shortcut to raw wealth at the cost of your blood.',
    options: [
      { label: 'Sign Pact (-18% HP)', description: 'Lose 18% HP, gain a scaled Gold cache.', outcome: { kind: 'tradeHpForGold', hpCostPct: 18, gold: 95 } },
      { label: 'Decline Politely', description: 'Heal 15% Max HP.', outcome: { kind: 'healPct', pct: 15 } },
    ],
  },
  // === NEW HIGH-STAKES NEO-SHIBUYA EVENTS (GAMBLE / AMBUSH / CURSE / BLESSING / RIFT / TRANSMUTE / EXTRACT) ===
  {
    id: 'event-neon-roulette',
    title: 'Neon Roulette',
    tag: 'GAMBLE',
    prompt: 'A street-arcade wheel spins in neon pink & gold. "One tap for glory — or static corruption!"',
    options: [
      {
        label: 'Spin Jackpot (55% Win)',
        description: '55%: Gain a Relic + Gold + 10 Gems. Fail: -15% HP & 1 Corruption.',
        outcome: { kind: 'gamble', winChance: 0.55, winGold: 75, winGems: 10, winRelic: true, loseHpPct: 15, loseCurse: true },
      },
      {
        label: 'Bet on Power (65% Win)',
        description: '65%: +18% All Stats. Fail: -12% HP.',
        outcome: { kind: 'gamble', winChance: 0.65, winStatsPct: 18, loseHpPct: 12 },
      },
      { label: 'Pocket Arcade Tokens', description: 'Play it safe and take scaled Gold.', outcome: { kind: 'gainGold', gold: 32 } },
    ],
  },
  {
    id: 'event-mimic-signal',
    title: 'Locked Blackbox',
    tag: 'HAZARD',
    prompt: 'An armed containment crate hums with Elite bio-signatures and rare Gems inside.',
    options: [
      {
        label: 'Crack Containment (AMBUSH!)',
        description: 'Fight an Elite Ambush! Win for +100% Gold, Relic & +12 Gems.',
        outcome: { kind: 'triggerAmbush', isElite: true, rewardBonusPct: 100, bonusGems: 12 },
      },
      { label: 'Skim Outer Casing', description: 'Avoid the fight and collect scaled Gold.', outcome: { kind: 'gainGold', gold: 38 } },
    ],
  },
  {
    id: 'event-black-pact',
    title: 'Forbidden Overclock',
    tag: 'CURSE',
    prompt: 'A rogue daemon offers illegal combat firmware — unmatched power, guaranteed Corruption.',
    options: [
      {
        label: 'Install Firmware (+CURSE)',
        description: 'Gain 1 Corruption, but claim a Relic, +18% All Stats & +15 Gems!',
        outcome: { kind: 'inflictCurseForJackpot', relic: true, statsPct: 18, gems: 15 },
      },
      { label: 'Purge Terminal', description: 'Safely recover 20% Max HP.', outcome: { kind: 'healPct', pct: 20 } },
    ],
  },
  {
    id: 'event-purifier-pod',
    title: 'Sanctum Purifier',
    tag: 'SHRINE',
    prompt: 'A humming white decontamination pod offers clean neural resets or overdrive capacitors.',
    options: [
      {
        label: 'Purify Corruption',
        description: 'Remove 1 active Corruption & restore 25% Max HP.',
        outcome: { kind: 'purifyCurse', healPct: 25 },
      },
      {
        label: 'Charge Chrono Overclock',
        description: 'Gain Chrono Overclock Blessing (-1 Skill CD/turn for 4 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'haste-overclock' },
      },
    ],
  },
  {
    id: 'event-cyber-alchemist',
    title: 'Relic Synthesizer',
    tag: 'SHRINE',
    prompt: 'A masked broker spins holographic Relics over a neon forge.',
    options: [
      {
        label: 'Transmute 1 Relic',
        description: 'Trade 1 non-Boss Relic for a new Relic (50% Boss Relic! Or +110G if none).',
        outcome: { kind: 'transmuteRelic', fallbackGold: 110 },
      },
      {
        label: 'Sync Aegis Protocol',
        description: 'Gain Aegis Protocol Blessing (+25% MHP Guard start, 3 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'aegis-shield' },
      },
    ],
  },
  {
    id: 'event-training-sim',
    title: 'Combat Dojo Sim',
    tag: 'BOON',
    prompt: 'An intense virtual spar simulator boots up in the corridor.',
    options: [
      {
        label: 'Extreme Spar (-12% HP)',
        description: 'Lose 12% HP to jump +3 Run Levels immediately!',
        outcome: { kind: 'levelBoost', levels: 3, hpCostPct: 12 },
      },
      {
        label: 'Combo Calibration',
        description: 'Gain Combo Catalyst Blessing (+1 extra Combo stack, 3 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'combo-catalyst' },
      },
    ],
  },
  {
    id: 'event-emerald-rift',
    title: 'Unstable Loop Beacon',
    tag: 'RIFT',
    prompt: 'An emerald temporal tear offers to rewind you to the start of this Sector for more farming.',
    options: [
      {
        label: 'Enter Loop Rift',
        description: 'Rewind to Sector start floor (keep Level, Relics & Loot).',
        outcome: { kind: 'openPortal', portalColor: 'emerald' },
      },
      {
        label: 'Harvest Bounty Signal',
        description: 'Gain Golden Signal Blessing (+75% Gold & +1 Mat, 4 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'bounty-signal' },
      },
    ],
  },
  {
    id: 'event-apex-rift',
    title: 'Boss Express Elevator',
    tag: 'RIFT',
    prompt: 'An amber express shaft rockets straight to the Sector Guardian Chamber.',
    options: [
      {
        label: 'Warp to Sector Boss',
        description: 'Jump directly to Boss floor with Aegis Protocol Blessing!',
        outcome: { kind: 'openPortal', portalColor: 'amber' },
      },
      {
        label: 'Siphon Drive Core',
        description: 'Empower a random equipped Skill by +30% this run.',
        outcome: { kind: 'empowerSkill', bonusPct: 30 },
      },
    ],
  },
  {
    id: 'event-shadow-ambush',
    title: 'Rogue Squad Signal',
    tag: 'HAZARD',
    prompt: 'You spot a rival squad guarding a glowing crate of Sector crystals.',
    options: [
      {
        label: 'Engage Squad (AMBUSH!)',
        description: 'Fight an Ambush battle for +85% Gold & +8 Gems!',
        outcome: { kind: 'triggerAmbush', isElite: false, rewardBonusPct: 85, bonusGems: 8 },
      },
      {
        label: 'Inscribe Sigil Echo',
        description: 'Avoid combat and gain Sigil Echo Blessing (+2 Turn-1 Sigils, 3 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'sigil-echo' },
      },
    ],
  },
  {
    id: 'event-sigil-obelisk',
    title: 'Vanguard Obelisk',
    tag: 'BOON',
    prompt: 'Twin resonance pillars offer either raw AP vigor or lethal Sigil echoes.',
    options: [
      {
        label: 'Vanguard Vigor (-10% HP)',
        description: 'Lose 10% HP for +1 Max AP & Regen 2 Blessing (3 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'vanguard-vigor', hpCostPct: 10 },
      },
      {
        label: 'Sigil Echo',
        description: 'Free Sigil Echo Blessing (+2 matching Sigils on Turn 1, 3 fights).',
        outcome: { kind: 'grantBlessing', blessingId: 'sigil-echo' },
      },
    ],
  },
  {
    id: 'event-smuggler-cache',
    title: 'Smuggler Dead-Drop',
    tag: 'GAMBLE',
    prompt: 'An unmarked syndicate satchel sits under a flickering streetlamp.',
    options: [
      {
        label: 'Crack Syndicate Lock (60%)',
        description: '60%: Scaled Gold Jackpot & +12 Gems! Fail: -14% HP & 1 Corruption.',
        outcome: { kind: 'gamble', winChance: 0.6, winGold: 110, winGems: 12, loseHpPct: 14, loseCurse: true },
      },
      { label: 'Take Loose Credits', description: 'Safely pocket scaled Gold.', outcome: { kind: 'gainGold', gold: 45 } },
    ],
  },
  {
    id: 'event-crimson-core',
    title: 'Unstable Reactor',
    tag: 'CURSE',
    prompt: 'A cracking Sector reactor leaks pure EXP energy alongside toxic static.',
    options: [
      {
        label: 'Absorb Surge (+CURSE)',
        description: 'Accept 1 Corruption to gain +3 Run Levels & scaled Gold!',
        outcome: { kind: 'inflictCurseForJackpot', levelUp: 3, gold: 80 },
      },
      { label: 'Vent Safely', description: 'Restore 30% Max HP.', outcome: { kind: 'healPct', pct: 30 } },
    ],
  },
  {
    id: 'event-extraction-beacon',
    title: 'Extraction Beacon',
    tag: 'EXTRACT',
    prompt: 'A pristine Neo-Shibuya evac transponder locks onto your squad. Evacuate with 100% loot, or overload it for combat power!',
    options: [
      {
        label: 'Safe Extract (100% Loot)',
        description: 'End run safely right now with 100% Gold, Gems, Essence, Mats & full Depth Gems.',
        outcome: { kind: 'safeExtract' },
      },
      {
        label: 'Overcharge Beacon',
        description: 'Stay in the Tower and claim +10% All Stats for this run.',
        outcome: { kind: 'boostAllStats', pct: 10 },
      },
    ],
  },
];

const EVENT_SIGNAL_TIERS: Record<string, SignalTier> = {
  // 🟢 Green Signal (Safe / Boon / Purify / Safe Extract — 9 events)
  'event-astral-fountain': 'green',
  'event-ancient-library': 'green',
  'event-eclipse-duel': 'green',
  'event-lullaby-bell': 'green',
  'event-starwell-rift': 'green',
  'event-purifier-pod': 'green',
  'event-cyber-alchemist': 'green',
  'event-sigil-obelisk': 'green',
  'event-extraction-beacon': 'green',
  // 🟣 Violet Signal (HP Trade-Off / Shrine Pact / Rift — 9 events)
  'event-blood-altar': 'violet',
  'event-void-mirror': 'violet',
  'event-chrono-anvil': 'violet',
  'event-frost-shrine': 'violet',
  'event-merchant-ghost': 'violet',
  'event-abyss-bargain': 'violet',
  'event-training-sim': 'violet',
  'event-emerald-rift': 'violet',
  'event-apex-rift': 'violet',
  // 🔴 Crimson Signal (Ambush / Roulette Gamble / Forbidden Jackpot — 7 events)
  'event-gilded-chest': 'crimson',
  'event-neon-roulette': 'crimson',
  'event-mimic-signal': 'crimson',
  'event-black-pact': 'crimson',
  'event-shadow-ambush': 'crimson',
  'event-smuggler-cache': 'crimson',
  'event-crimson-core': 'crimson',
};

export function getEventSignalTier(eventId: string): SignalTier {
  return EVENT_SIGNAL_TIERS[eventId] ?? 'violet';
}

const EVENT_MAP = new Map(
  EVENT_CATALOG.map((e) => [e.id, { ...e, signalTier: e.signalTier ?? getEventSignalTier(e.id) }]),
);

export function getEventById(id: string): EventDef {
  const found = EVENT_MAP.get(id);
  if (!found) throw new Error(`Unknown event id: ${id}`);
  return found;
}

export function pickRandomEvent(
  rng: () => number = Math.random,
  signalTier?: SignalTier,
): EventDef {
  if (signalTier) {
    const matching = EVENT_CATALOG.filter((e) => getEventSignalTier(e.id) === signalTier);
    if (matching.length > 0) {
      const picked = matching[Math.floor(rng() * matching.length)];
      return getEventById(picked.id);
    }
  }
  const picked = EVENT_CATALOG[Math.floor(rng() * EVENT_CATALOG.length)];
  return getEventById(picked.id);
}
