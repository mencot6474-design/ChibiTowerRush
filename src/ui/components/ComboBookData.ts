import type { StatArchetype } from '../../game/GameTypes';

export type ComboBookLang = 'id' | 'en';
export type ComboBookTab = 'basics' | 'STR' | 'AGI' | 'INT' | 'MHP' | 'cross' | 'engines' | 'bosses';

export interface BiText {
  id: string;
  en: string;
}

export interface CastStep {
  skillId?: string;
  customLabel?: BiText;
  apTag?: string;
  comboTag: string;
  effect: BiText;
}

export interface ComboPlaybook {
  id: Exclude<ComboBookTab, 'basics' | 'engines' | 'bosses'>;
  stat?: StatArchetype;
  accentHex: string;
  title: BiText;
  goal: BiText;
  steps: readonly CastStep[];
  tip: BiText;
  relicIds: readonly string[];
  chibiIds: readonly string[];
  counterBossId: string;
  counterBossFloor: number;
  counterNote: BiText;
}

export interface SpecialEngineGuide {
  id: string;
  accentHex: string;
  title: BiText;
  summary: BiText;
  setup: BiText;
  payoff: BiText;
  skillIds: readonly string[];
  relicIds: readonly string[];
  chibiIds: readonly string[];
  counterBossId: string;
  counterBossFloor: number;
  counterNote: BiText;
}

export const MILESTONE_SUMMARY: readonly {
  stat: StatArchetype;
  color: string;
  normal: string;
  master: string;
  minorFx: string;
  majorFx: string;
}[] = [
  {
    stat: 'INT',
    color: '#38bdf8',
    normal: '×3 / ×6',
    master: '×2 / ×5',
    minorFx: '-1 CD · +1 INT · +1 Sigil',
    majorFx: '+1 AP · 115% Pierce · INT Vuln · Switch 0 AP',
  },
  {
    stat: 'AGI',
    color: '#4ade80',
    normal: '×3 / ×6',
    master: '×2 / ×5',
    minorFx: '-1 CD · +1 AGI · +1 AGI ACT',
    majorFx: '-2 CD · +2 AGI ACT · AGI Vuln · Switch 0 AP',
  },
  {
    stat: 'STR',
    color: '#ff4d6d',
    normal: '×4 / ×8',
    master: '×3 / ×7',
    minorFx: '+2 STR · +1 STR ACT · +1 Sigil',
    majorFx: '165% Pierce · +2 STR ACT · STR Vuln',
  },
  {
    stat: 'MHP',
    color: '#fbbf24',
    normal: '×4 / ×8',
    master: '×3 / ×7',
    minorFx: 'Heal 15% · Guard 18% · +1 Sigil',
    majorFx: '30% Pierce · Guard 26% · Cleanse 1 · MHP Vuln',
  },
];

export const COMBO_BLEND_SKILL_IDS = [
  'chrono-step',
  'supplement',
  'quick-draw',
  'battle-focus',
  'celestial-blessing',
  'evasive-roll',
  'blind-flash',
  'crimson-ritual',
  'curse-brand',
  'daze-sigil',
] as const;

export const COMBO_PLAYBOOKS: Record<ComboPlaybook['id'], ComboPlaybook> = {
  STR: {
    id: 'STR',
    stat: 'STR',
    accentHex: '#ff3358',
    title: { id: 'STR Burst & AP-Dump', en: 'STR Burst & AP-Dump' },
    goal: {
      id: 'Pakai 2 skill 0-AP di awal buat tembus STR Major, lalu tutup dengan damage berat.',
      en: 'Open with two 0-AP catalysts to hit STR Major, then close with heavy damage.',
    },
    steps: [
      {
        skillId: 'blood-surge',
        comboTag: '×3',
        effect: { id: '+2 STR Sigil · +2 STR · -1 CD (STR Minor jika Master)', en: '+2 STR Sigil · +2 STR · -1 CD (STR Minor if Master)' },
      },
      {
        skillId: 'overdrive-stance',
        comboTag: '×5',
        effect: { id: '+2 STR ACT (simpan buat Barrage) · +Guard', en: '+2 STR ACT (primes Barrage) · +Guard' },
      },
      {
        skillId: 'piercing-thrust',
        comboTag: '×7',
        effect: { id: 'Tembus Guard · ledakkan Sigil + ACT · STR Major (165% Pierce)', en: 'Pierces Guard · pops Sigil + ACT · STR Major (165% Pierce)' },
      },
      {
        skillId: 'overdrive-slash',
        comboTag: '×10',
        effect: { id: 'Tembus ×10 Break (Dispel, Dizzy, -1 CD) + 4 Bleed', en: 'Hits ×10 Break (Dispel, Dizzy, -1 CD) + 4 Bleed' },
      },
    ],
    tip: {
      id: 'Varian AP-Dump: kalau pakai Void Asura / passive Overclock Discharge, sisakan AP lalu End Turn biar EoT menembak 3× per sisa AP.',
      en: 'AP-Dump variant: with Void Asura or Overclock Discharge, leave AP unspent and End Turn to fire 3× hits per leftover AP.',
    },
    relicIds: ['relic-crimson-fang', 'relic-war-banner', 'relic-detonator-core', 'relic-boss-crown'],
    chibiIds: ['tropic-blaze', 'void-asura', 'gilded-chain-noble'],
    counterBossId: 'obsidian-sovereign',
    counterBossFloor: 20,
    counterNote: {
      id: 'Mantulin damage tiap hit. Pakai Guard dulu atau pilih 1-hit berat (Eclipse Breaker).',
      en: 'Reflects damage per hit. Stack Guard first or lean on heavy single-hits (Eclipse Breaker).',
    },
  },

  AGI: {
    id: 'AGI',
    stat: 'AGI',
    accentHex: '#22c55e',
    title: { id: 'AGI Cooldown & Barrage', en: 'AGI Cooldown & Barrage' },
    goal: {
      id: 'Kejar ×3 / ×6 buat pangkas CD terus-menerus, tumpuk Buff, lalu ledakkan Harmonic Barrage.',
      en: 'Hit ×3 / ×6 to loop cooldown reductions, stack Buffs, then unleash Harmonic Barrage.',
    },
    steps: [
      {
        skillId: 'zero-spark',
        comboTag: '×3',
        effect: { id: '+1 AP · -1 CD · langsung picu AGI Minor (-1 CD lagi)', en: '+1 AP · -1 CD · triggers AGI Minor (-1 more CD)' },
      },
      {
        skillId: 'crimson-feint',
        comboTag: '×5',
        effect: { id: '+2 Bleed · AGI Major jika Master (-2 CD, +2 ACT, Switch 0 AP)', en: '+2 Bleed · AGI Major if Master (-2 CD, +2 ACT, 0-AP Switch)' },
      },
      {
        skillId: 'celestial-blessing',
        comboTag: '×7',
        effect: { id: 'Combo Blend (+2) · +3 AGI ACT · +3 Stat Buff & Regen', en: 'Combo Blend (+2) · +3 AGI ACT · +3 Stat Buffs & Regen' },
      },
      {
        skillId: 'harmonic-barrage',
        comboTag: '×10',
        effect: { id: 'Hit naik per 2 Buff · ledakkan semua ACT · ×10 Break', en: 'Extra hits per 2 Buffs · pops all ACT · ×10 Break' },
      },
    ],
    tip: {
      id: 'Belum punya Harmonic Barrage? Pakai Phantom Slash (+3 Combo) + Tempest Haste (-2 CD, 0 AP).',
      en: 'Missing Harmonic Barrage? Swap in Phantom Slash (+3 Combo) + Tempest Haste (-2 CD, 0 AP).',
    },
    relicIds: ['relic-zephyr-feather', 'relic-relay-bell', 'relic-war-banner', 'relic-boss-prism'],
    chibiIds: ['aether-monarch', 'prism-seraph', 'chrono-maiden'],
    counterBossId: 'chrono-sovereign',
    counterBossFloor: 60,
    counterNote: {
      id: 'Aksi ke-5+ dalam 1 turn bikin Boss dapat Guard & STR+. Batasi 3–4 cast per turn.',
      en: '5th+ action per turn buffs the Boss. Stick to 3–4 high-value casts per turn.',
    },
  },

  INT: {
    id: 'INT',
    stat: 'INT',
    accentHex: '#00e5ff',
    title: { id: 'INT AP-Loop & Time Travel', en: 'INT AP-Loop & Time Travel' },
    goal: {
      id: 'INT satu-satunya stat yang cetak +1 AP di Major (×6 / ×5 Master). Kumpulkan AP lalu bakar di Time Travel atau Nuke.',
      en: 'INT is the only stat that grants +1 AP at Major (×6 / ×5 Master). Bank AP then dump it into Time Travel or a Nuke.',
    },
    steps: [
      {
        skillId: 'mana-surge',
        comboTag: '×2',
        effect: { id: '+2 AP · +1 Sigil · INT Minor jika Master (-1 CD & +1 Sigil)', en: '+2 AP · +1 Sigil · INT Minor if Master (-1 CD & +1 Sigil)' },
      },
      {
        skillId: 'chrono-pulse',
        comboTag: '×4',
        effect: { id: '1 AP tapi refund +1 AP (gratis) · ledakkan INT Sigil', en: 'Costs 1 AP, refunds +1 AP (net 0) · pops INT Sigil' },
      },
      {
        skillId: 'chrono-step',
        comboTag: '×6',
        effect: { id: '+1 AP · -1 CD · INT Major (+1 AP, 115% Pierce, Switch 0 AP)', en: '+1 AP · -1 CD · INT Major (+1 AP, 115% Pierce, 0-AP Switch)' },
      },
      {
        skillId: 'time-travel',
        comboTag: 'EoT',
        effect: { id: 'Bakar sisa AP (cap 8 AP) → jalankan EoT, Curse, & Regen tanpa dibalas', en: 'Spends all AP (cap 8) → runs EoT, Curse, & Regen safely' },
      },
    ],
    tip: {
      id: 'Kalau tidak main EoT/Curse/Overheal, ganti Time Travel ke Abyssal Judgment (240% Pierce).',
      en: 'Without EoT/Curse/Overheal passives, swap Time Travel for Abyssal Judgment (240% Pierce).',
    },
    relicIds: ['relic-astral-lens', 'relic-boss-crown', 'relic-chrono-metronome', 'relic-sacred-censers'],
    chibiIds: ['chrono-maiden', 'null-singularity', 'monochrome-saint'],
    counterBossId: 'aether-monarch',
    counterBossFloor: 110,
    counterNote: {
      id: 'Di Combo ×5 Boss kebal -45% INT. Wajib Switch / Cross-Combo ke stat lain buat hapus kebalnya.',
      en: 'At ×5 Combo Boss resists -45% INT. Switch or Cross-Combo to another stat to clear it.',
    },
  },

  MHP: {
    id: 'MHP',
    stat: 'MHP',
    accentHex: '#f59e0b',
    title: { id: 'MHP Guard & Counter', en: 'MHP Guard & Counter' },
    goal: {
      id: 'Tumpuk Guard & Sigil di awal, picu MHP Major buat damage Pierce + Cleanse, lalu pantulkan serangan.',
      en: 'Stack Guard & Sigils early, hit MHP Major for Pierce + Cleanse, then reflect hits with Guard.',
    },
    steps: [
      {
        skillId: 'vital-fortify',
        comboTag: '×3',
        effect: { id: '+2 MHP Sigil · Guard 12% · Cleanse 1 (MHP Minor jika Master)', en: '+2 MHP Sigil · 12% Guard · Cleanse 1 (MHP Minor if Master)' },
      },
      {
        skillId: 'eternal-aegis',
        comboTag: '×6',
        effect: { id: 'Guard 38% MHP · +4 Counter · +3 Regen', en: '38% MHP Guard · +4 Counter · +3 Regen' },
      },
      {
        skillId: 'shield-bash',
        comboTag: '×8',
        effect: { id: '0 CD · ledakkan Sigil · MHP Major (30% Pierce, Guard 26%, Cleanse)', en: '0 CD · pops Sigils · MHP Major (30% Pierce, 26% Guard, Cleanse)' },
      },
      {
        skillId: 'retribution-slam',
        comboTag: '×10',
        effect: { id: '36% MHP damage · ×10 Break · Protect Counter pantulkan Guard', en: '36% MHP hit · ×10 Break · Protect Counter reflects Guard' },
      },
    ],
    tip: {
      id: 'MHP dihitung dari total HP ketiga Chibi. Early-game bisa pakai Iron Guard & Sanctuary Aegis.',
      en: 'MHP scales off all 3 Chibis combined. Early on, Iron Guard & Sanctuary Aegis work great.',
    },
    relicIds: ['relic-titan-heart', 'relic-boss-aegis', 'relic-paladin-chalice', 'relic-exorcist-seal'],
    chibiIds: ['obsidian-sovereign', 'elysian-seraph', 'amethyst-dracomech'],
    counterBossId: 'abyssal-leviathan',
    counterBossFloor: 50,
    counterNote: {
      id: 'Max HP dipotong -5% tiap turn Boss. Jangan terlalu lama bertahan, cepat tutup pakai MHP Major.',
      en: 'Shrinks Max HP by -5% each Boss turn. Push MHP Major bursts instead of stalling.',
    },
  },

  cross: {
    id: 'cross',
    accentHex: '#c084fc',
    title: { id: 'Cross-Combo & Switch Relay', en: 'Cross-Combo & Switch Relay' },
    goal: {
      id: 'Naikkan stat 1 sampai ×5 / Major, lalu Switch ke Chibi beda stat buat pecah Guard + dapat +1 AP.',
      en: 'Build Stat #1 to ×5 / Major, then Switch to another stat for Guard Break + +1 AP.',
    },
    steps: [
      {
        skillId: 'mana-surge',
        comboTag: '×2→×5',
        effect: { id: 'Pompa stat pertama cepat sampai ×5 atau Major', en: 'Push your first stat up to ×5 or Major cheaply' },
      },
      {
        customLabel: { id: 'SWITCH ke Chibi Stat #2', en: 'SWITCH to Stat #2 Chibi' },
        apTag: '0 AP',
        comboTag: 'CROSS',
        effect: { id: 'Guard Break penuh · Dizzy 2T · +1 AP · -2 CD · Switch Skill langsung kena Vuln', en: 'Full Guard Break · Dizzy 2T · +1 AP · -2 CD · Switch Skill hits into Vuln' },
      },
      {
        skillId: 'blood-surge',
        comboTag: '×3→×6',
        effect: { id: 'Stat #2 sudah mulai di ×3 (+1 handoff +2 Switch) → 1 Catalyst langsung ×5+', en: 'Stat #2 already starts at ×3 (+1 handoff +2 Switch) → 1 Catalyst hits ×5+' },
      },
      {
        customLabel: { id: 'SWITCH ke Chibi Stat #3', en: 'SWITCH to Stat #3 Chibi' },
        apTag: '0 AP',
        comboTag: 'CROSS',
        effect: { id: 'Switch sudah reset 0 AP dari Cross ×5+ → ulangi ping-pong dalam 1 turn', en: 'Switch reset to 0 AP from ×5+ Cross → keep chaining in the same turn' },
      },
    ],
    tip: {
      id: 'Tier Cross-Combo: ×2+ (-1 CD & Vuln) · ×5+ (-2 CD, Guard, Switch 0 AP) · Major+ (Guard Break, Dispel, Dizzy 2T, +1 AP).',
      en: 'Cross tiers: ×2+ (-1 CD & Vuln) · ×5+ (-2 CD, Guard, 0-AP Switch) · Major+ (Guard Break, Dispel, Dizzy 2T, +1 AP).',
    },
    relicIds: ['relic-relay-bell', 'relic-tag-medallion', 'relic-detonator-core', 'relic-boss-prism'],
    chibiIds: ['prism-seraph', 'chrono-maiden', 'aether-monarch'],
    counterBossId: 'rime-duchess',
    counterBossFloor: 40,
    counterNote: {
      id: 'Biaya Switch naik +2 AP tiap swap, tapi Cross-Combo ×5+ tetap reset ke 0 AP + bonus +1 AP.',
      en: 'Switch cost rises +2 AP per swap, but ×5+ Cross-Combo resets it to 0 AP + grants +1 bonus AP.',
    },
  },
};

export const SPECIAL_ENGINES: readonly SpecialEngineGuide[] = [
  {
    id: 'sigil-bomb',
    accentHex: '#ff4d6d',
    title: { id: '1. Sigil Bomb', en: '1. Sigil Bomb' },
    summary: {
      id: 'Tanda Sigil di musuh tidak hilang saat ganti turn (maks 20). Meledak tembus Guard saat diserang stat yang cocok.',
      en: 'Sigil marks never decay at turn end (max 20). Detonate piercing Guard on matching-stat hits.',
    },
    setup: {
      id: 'Tanam lewat Blood Surge, Iron Guard, Abyss Thorns, Daze Sigil, Relic Exorcist Seal, atau Set Gear 4pc/6pc.',
      en: 'Plant via Blood Surge, Iron Guard, Abyss Thorns, Daze Sigil, Exorcist Seal, or 4pc/6pc Gear Sets.',
    },
    payoff: {
      id: 'Serang stat cocok (≥5 stack = Overbreak). Pakai Omni Detonator buat ledakkan 4 warna sekaligus.',
      en: 'Hit with matching stat (≥5 stacks = Overbreak). Omni Detonator pops all 4 colors at once.',
    },
    skillIds: ['blood-surge', 'iron-guard', 'abyss-thorns', 'daze-sigil'],
    relicIds: ['relic-exorcist-seal', 'relic-detonator-core'],
    chibiIds: ['amethyst-dracomech', 'gilded-chain-noble'],
    counterBossId: 'elysian-seraph',
    counterBossFloor: 100,
    counterNote: {
      id: 'Membersihkan setengah Sigil di akhir turn. Ledakkan di turn yang sama.',
      en: 'Cleanses half of Sigils at turn end. Detonate on the same turn you plant.',
    },
  },
  {
    id: 'overheal-laser',
    accentHex: '#34d399',
    title: { id: '2. Overheal & Protective Heal', en: '2. Overheal & Protective Heal' },
    summary: {
      id: 'Heal saat HP penuh berubah jadi damage Pierce Guard (Offensive Heal) dan Guard tambahan (Protective Heal).',
      en: 'Healing at full HP turns into Guard-piercing damage (Offensive Heal) and extra Guard (Protective Heal).',
    },
    setup: {
      id: 'Jaga HP 100% pakai Regen, EoA Heal (Saint Cadence), EoT Heal (Hymn of Eternity), atau Radiant Verdict.',
      en: 'Stay at 100% HP with Regen, EoA Heal (Saint Cadence), EoT Heal (Hymn of Eternity), or Radiant Verdict.',
    },
    payoff: {
      id: 'Tutup turn pakai Time Travel: tiap siklus EoT memicu Regen + EoT Heal → damage Pierce & Guard otomatis.',
      en: 'Cast Time Travel: every EoT cycle fires Regen + EoT Heal → free piercing hits & Guard.',
    },
    skillIds: ['radiant-verdict', 'sanctuary-aegis', 'star-mend', 'time-travel'],
    relicIds: ['relic-sacred-censers', 'relic-paladin-chalice'],
    chibiIds: ['monochrome-saint', 'elysian-seraph'],
    counterBossId: 'crimson-king',
    counterBossFloor: 30,
    counterNote: {
      id: 'Memotong Heal 50% & memblokir Overheal. Pindah ke Guard murni + skill MHP.',
      en: 'Cuts healing 50% & blocks Overheal blasts. Pivot to raw Guard + MHP skills.',
    },
  },
  {
    id: 'action-barrage',
    accentHex: '#f3e600',
    title: { id: '3. Action Buff Barrage', en: '3. Action Buff Barrage' },
    summary: {
      id: 'Action Buff (STR/AGI/INT/MHP ACT) tidak hangus saat End Turn. Meledak jadi multi-hit saat menyerang stat cocok.',
      en: 'Action Buffs never expire at turn end. Detonate into multi-hit volleys on matching-stat attacks.',
    },
    setup: {
      id: 'Kumpulkan dari Overdrive Stance, Celestial Blessing, Switch War Cry / Tactical Catalyst, atau Command Banner.',
      en: 'Build stacks via Overdrive Stance, Celestial Blessing, War Cry / Tactical Catalyst, or Command Banner.',
    },
    payoff: {
      id: 'Ledakkan pakai Harmonic Barrage, atau gabung Aura Barrage + Aura Metronome + Time Travel buat barrage EoT.',
      en: 'Detonate with Harmonic Barrage, or pair Aura Barrage + Aura Metronome + Time Travel for EoT volleys.',
    },
    skillIds: ['overdrive-stance', 'celestial-blessing', 'harmonic-barrage', 'time-travel'],
    relicIds: ['relic-war-banner', 'relic-chrono-metronome'],
    chibiIds: ['tropic-blaze', 'aether-monarch'],
    counterBossId: 'cosmic-monarch',
    counterBossFloor: 90,
    counterNote: {
      id: 'Mencuri 3 Buff di akhir turn Boss. Jangan simpan Action Buff lewat turn.',
      en: 'Steals 3 Buffs at Boss turn end. Detonate Action Buffs on the same turn.',
    },
  },
  {
    id: 'overdrive-forge',
    accentHex: '#00e5ff',
    title: { id: '4. Exact Break, ×20 & Trait Forge', en: '4. Exact Break, ×20 & Trait Forge' },
    summary: {
      id: 'Mencapai Exact ×5 / ×10 Cross-Combo, ×20 Overdrive Reset, Skill Status-BURST, dan Tech Shrine Forge Mod.',
      en: 'Master Exact ×5/×10 Cross-Combo Breaks, ×20 Overdrive Resets, Status-BURST skills, and Tech Shrine Mods.',
    },
    setup: {
      id: 'Draft/Duplikat Skill (+3 LV & -CD) + Tech Shrine Forge Mod (Broken -1 AP, Momentum, Auto-Relay, First Strike, Echo).',
      en: 'Draft/Duplicate Skills (+3 LV & -CD) + Tech Shrine Forge Mods (Broken -1 AP, Momentum, Auto-Relay, 1st Strike, Echo).',
    },
    payoff: {
      id: 'Exact ×5 → Hero Haste · Exact ×10 → True Break (Invuln Boss) · ×20 Overdrive → Reset Switch 0 AP, -2 CD, +1 AP!',
      en: 'Exact ×5 → Hero Haste · Exact ×10 → True Break (Boss Invuln) · ×20 Overdrive → 0-AP Switch, -2 CD, +1 AP!',
    },
    skillIds: ['crimson-ritual', 'shadow-fang', 'blood-aegis', 'phantom-slash'],
    relicIds: ['relic-boss-prism', 'relic-detonator-core'],
    chibiIds: ['crimson-clock-marshal', 'singularity'],
    counterBossId: 'aether-monarch',
    counterBossFloor: 110,
    counterNote: {
      id: 'Waspadai Elite Slot Jam (kunci 1 slot), Mana Vortex (+1 AP 3rd+ aksi), & Soul Pilfer (curi 1 buff).',
      en: 'Watch Elite Slot Jam (locks 1 slot), Mana Vortex (+1 AP 3rd+ action), & Soul Pilfer (steals 1 buff).',
    },
  },
];

export const BOSS_PASSIVE_ID_LOCALE: Record<string, { description: string; counterplay: string }> = {
  'cinder-shell': {
    description: '2 hit langsung pertama tiap turn kena -35% DMG. Memecah Guard-nya memberi Dizzy (1T).',
    counterplay: 'Rangkai skill multi-hit atau picu Cross-Combo Guard Break buat hancurkan tameng & stun Boss.',
  },
  'sovereign-thorns': {
    description: 'Memantulkan 22% ATK tiap hit langsung (Guard menahan dulu; DoT & ledakan Sigil tembus).',
    counterplay: 'Bangun Guard sebelum menyerang, atau andalkan 1-hit berat, Bleed/Curse, dan ledakan Sigil.',
  },
  'hemorrhage-aura': {
    description: 'Memotong Heal pemain 50% & memblokir Overheal, tapi kena +25% DMG dari serangan ber-Guard/MHP.',
    counterplay: 'Andalkan Guard murni, skill MHP, serta Chill/Dizzy daripada loop Heal.',
  },
  'permafrost-lock': {
    description: 'Tiap Switch menaikkan biaya Switch +2 AP & memberi Chill 1. Cross-Combo mengembalikan +1 AP ekstra.',
    counterplay: 'Tahan 1 Lead kuat selama 1–2 turn, lalu picu Cross-Combo untuk reset biaya Switch ke 0 AP.',
  },
  'crushing-depths': {
    description: 'Akhir turn Boss: memotong Max HP combat -5% (batas 50%) dan memberi Curse 1.',
    counterplay: 'Dorong tempo burst cepat & Combo Break agar pertarungan selesai sebelum HP makin tipis.',
  },
  'temporal-tax': {
    description: 'Setelah 4 aksi pemain dalam 1 turn, Boss dapat Guard & +1 STR+ per aksi ekstra. Time Travel dibatasi 1 siklus.',
    counterplay: 'Mainkan 3–4 skill bernilai tinggi per turn daripada spam micro-cast 0-AP.',
  },
  'radiant-aegis': {
    description: 'Di 50% HP (1×): menahan damage berlebih, bersih debuff, & aktifkan Solar Aegis (-75% DMG selama 1T).',
    counterplay: 'Atur cooldown dekat 50% HP dan simpan Guard atau Second Chance untuk giliran Supernova-nya.',
  },
  'shatter-gaze': {
    description: 'Serangan Boss menembus 50% Guard pemain; menyerangnya tanpa Buff aktif memicu Blind 1.',
    counterplay: 'Pastikan minimal 1 Buff aktif, sustain pakai Heal/Regen, dan redam ATK-nya dengan Chill/Dizzy.',
  },
  'astral-siphon': {
    description: 'Akhir turn Boss: menyedot hingga 3 stack Buff / Action Buff pemain jadi Boss Guard & +1 STR+ tiap stack.',
    counterplay: 'Ledakkan Action Buff di turn yang sama saat dibuat — jangan ditimbun lewat turn.',
  },
  'sanctified-purity': {
    description: 'Akhir turn Boss: memangkas setengah Bleed/Curse/Sigil (+2% MHP heal/stack). Hidup kembali 1× di 18% HP.',
    counterplay: 'Ledakkan Sigil di turn yang sama saat ditanam & simpan burst untuk bar nyawa keduanya.',
  },
  'prismatic-adaptation': {
    description: 'Mencapai Combo ×5 di 1 stat membuat Boss kebal -45% DMG dari stat itu sampai kamu Cross-Combo.',
    counterplay: 'Rotasi 3-Slot Squad dan anyam Cross-Combo lintas stat untuk menghapus adaptasinya.',
  },
  'event-horizon': {
    description: 'Damage per turn dibatasi 40% MHP. Merotasi Hukum aktif tiap 2 turn (Thorns → Pierce → Siphon → Tax).',
    counterplay: 'Baca badge Sovereign Law aktif tiap turn lalu sesuaikan ritme antara Guard, Burst, dan Cross-Combo.',
  },
};
