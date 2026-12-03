import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { STARTER_CHIBI_IDS, getChibiById } from '../../game/ChibiCatalog';
import { STARTER_EQUIPMENT_DEF_IDS } from '../../game/EquipmentCatalog';
import type { ComboBookLang } from './ComboBookData';
import { EquipmentIcon, SkillIcon } from './Icons';
import { ModalBackdrop } from './Modal';
import { getChibiCardTheme } from './Rarity';

const LANG_STORAGE_KEY = 'ctr_combo_book_lang';

function readInitialLang(): ComboBookLang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    // ignore storage failures
  }
  return 'en';
}

interface BiText {
  id: string;
  en: string;
}

interface GuideSlideMeta {
  id: string;
  num: string;
  shortLabel: string;
  title: BiText;
  accentHex: string;
  activeBg: string;
  activeText: string;
  activeShadow: string;
  flowChips: readonly [{ en: string; id: string }, { en: string; id: string }, { en: string; id: string }];
  bullets: readonly [BiText, BiText];
  tip: BiText;
}

const GUIDE_SLIDES: readonly GuideSlideMeta[] = [
  {
    id: 'parts',
    num: '01',
    shortLabel: 'PARTS',
    title: { id: 'SOUL PARTS & SET BONUS', en: 'SOUL PARTS & SET BONUSES' },
    accentHex: '#f3e600',
    activeBg: '#f3e600',
    activeText: '#06070b',
    activeShadow: '#e6002e',
    flowChips: [
      { id: 'PASANG 6 GEAR', en: 'EQUIP 6 PARTS' },
      { id: '2 / 4 / 6 SET AKTIF', en: '2 / 4 / 6 SET BONUS' },
      { id: 'ENHANCE PERMANEN', en: 'PERMANENT ENHANCE' },
    ],
    bullets: [
      {
        id: 'Pasang 6 slot di menu Parts. Level Enhance (+100) melekat permanen pada slot meski ganti gear.',
        en: 'Equip 6 slots in Parts. Slot Enhance (+100) stays permanently on the slot when swapping gear.',
      },
      {
        id: 'Cocokkan 2 / 4 / 6 item bertema sama untuk membuka bonus stat dan efek Set unik.',
        en: 'Match 2 / 4 / 6 same-trait items to unlock huge stat bonuses and unique Set mechanics.',
      },
    ],
    tip: {
      id: 'Di Normal Tower (B1F–B60F), Gear Sync menyesuaikan kekuatan agar progres lantai tetap seimbang.',
      en: 'In Normal Tower (B1F–B60F), Gear Sync scales gear power cleanly; Nightmare Tower is 100% uncapped.',
    },
  },
  {
    id: 'skills',
    num: '02',
    shortLabel: 'SKILLS',
    title: { id: 'SKILLS, AP & COOLDOWN', en: 'SKILLS, AP & COOLDOWNS' },
    accentHex: '#00e5ff',
    activeBg: '#00e5ff',
    activeText: '#06070b',
    activeShadow: '#e6002e',
    flowChips: [
      { id: '4 SLOT SKILL', en: '4 SKILL SLOTS' },
      { id: 'PAKAI AP + CD', en: 'USES AP + CD' },
      { id: 'DUPLIKAT = LV UP', en: 'DUPLICATE = LV UP' },
    ],
    bullets: [
      {
        id: 'Bawa 4 Skill aktif memakai AP + Turn Cooldown. Basic Strike selalu siap (1 AP, 0 CD).',
        en: 'Equip 4 active Skills using AP + Turn Cooldown. Basic Strike is always ready (1 AP, 0 CD).',
      },
      {
        id: 'Draft/Duplikat Skill di Reward, Shop, & Shrine langsung menaikkan Level (+3 LV & -CD) atau swap slot, plus Forge Mod (Broken, Momentum, Auto-Relay, 1st Strike, Echo).',
        en: 'Draft/Duplicate Skills in Rewards, Shop & Shrine boost Mastery (+3 LV & -CD) or swap slots, plus Engineer Mods (Broken, Momentum, Auto-Relay, 1st Strike, Echo).',
      },
    ],
    tip: {
      id: 'Semua 10 kartu SKILL memakai Combo Blend, plus skill Status-BURST (Curse/Bleed), 2× ACT Buff, & Self-HP Pact.',
      en: 'All 10 SKILL cards feature Combo Blend, alongside Status-BURST finishers, 2× ACT Buff doublers, & Self-HP Pacts.',
    },
  },
  {
    id: 'combo',
    num: '03',
    shortLabel: 'COMBO',
    title: { id: 'COMBO, CROSS & SIGILS', en: 'COMBO, CROSS & SIGILS' },
    accentHex: '#ff1e5a',
    activeBg: '#ff1e5a',
    activeText: '#ffffff',
    activeShadow: '#f3e600',
    flowChips: [
      { id: 'STAT SAMA = COMBO', en: 'SAME STAT = COMBO' },
      { id: '×10 = STUN BOSS', en: '×10 = STUN BOSS' },
      { id: 'TUKAR CHIBI = CROSS', en: 'SWAP CHIBI = CROSS' },
    ],
    bullets: [
      {
        id: 'Rangkai stat sama hingga ×10 BREAK & ×20 OVERDRIVE RESET (Switch 0 AP, -2 CD, +1 AP)!',
        en: 'Chain matching stats up to ×10 BREAK & ×20 OVERDRIVE RESET (0-AP Switch, -2 CD, +1 AP)!',
      },
      {
        id: 'Cross di ×5+ memicu Guard Break (Exact ×5 = Hero Haste; Exact ×10 = True Break tembus Invuln Boss).',
        en: 'Cross-Combo at ×5+ breaks Guard (Exact ×5 = Hero Haste; Exact ×10 = True Break vs Boss Invuln).',
      },
    ],
    tip: {
      id: 'Buka COMBO BOOK di Lobby kapan saja untuk resep lengkap 4-skill tiap stat & counter 12 Boss.',
      en: 'Open the COMBO BOOK in the Lobby anytime for full 4-skill recipes and all 12 Boss counters.',
    },
  },
  {
    id: 'squad',
    num: '04',
    shortLabel: 'SQUAD',
    title: { id: 'SQUAD & SWITCH RELAY', en: 'SQUAD & SWITCH RELAY' },
    accentHex: '#a855f7',
    activeBg: '#a855f7',
    activeText: '#ffffff',
    activeShadow: '#00e5ff',
    flowChips: [
      { id: 'CHIBI DEPAN = PASSIVE', en: 'FRONT = PASSIVE' },
      { id: 'SWAP 1× = GRATIS', en: '1ST SWAP = FREE' },
      { id: 'MASUK = SWITCH SKILL', en: 'TAG IN = BONUS SKILL' },
    ],
    bullets: [
      {
        id: 'Hanya Passive (+Echo Inherit) milik Chibi yang sedang aktif di depan yang berjalan saat battle.',
        en: 'Only the currently active front Chibi’s Passive (+Echo Inherit) runs during combat.',
      },
      {
        id: 'Tap Chibi cadangan untuk Tag-In: langsung memicu Switch Skill (+2 Combo) & Cross-Combo otomatis!',
        en: 'Tap a backline Chibi to Tag-In: fires their Switch Skill (+2 Combo) and triggers Cross-Combo!',
      },
    ],
    tip: {
      id: 'Switch pertama tiap turn GRATIS (0 AP). Picu AGI/INT Major atau Cross ×5+ untuk reset biaya Switch ke 0 AP.',
      en: 'Your first Switch is FREE (0 AP). Hit AGI/INT Major or Cross ×5+ to reset Switch cost back to 0 AP.',
    },
  },
  {
    id: 'overheal',
    num: '05',
    shortLabel: 'HEAL/TT',
    title: { id: 'OVERHEAL & TIME TRAVEL', en: 'OVERHEAL & TIME TRAVEL' },
    accentHex: '#22c55e',
    activeBg: '#22c55e',
    activeText: '#06070b',
    activeShadow: '#f3e600',
    flowChips: [
      { id: 'HP PENUH + HEAL', en: 'FULL HP + HEAL' },
      { id: 'SISA = DMG / SHIELD', en: 'EXCESS = DMG / SHIELD' },
      { id: 'TIME = SKIP KE END', en: 'TIME = FAST FORWARD' },
    ],
    bullets: [
      {
        id: 'Offensive Heal mengubah sisa HP berlebih jadi damage Pierce Guard; Protective Heal menambah Guard.',
        en: 'Offensive Heal turns excess HP into Guard-piercing DMG; Protective Heal converts healing into Guard.',
      },
      {
        id: 'Time Travel membakar sisa AP untuk memajukan siklus End-of-Turn (Regen, Curse, EoT) tanpa dibalas musuh.',
        en: 'Time Travel burns remaining AP to fast-forward End-of-Turn cycles (Regen, Curse, EoT) safely.',
      },
    ],
    tip: {
      id: 'Waspada vs Crimson King (B30F) yang memotong Heal 50% & memblokir Overheal — beralih ke Guard murni.',
      en: 'Watch out vs Crimson King (B30F), who cuts Heal by 50% & blocks Overheal — pivot to raw Guard.',
    },
  },
  {
    id: 'barrage',
    num: '06',
    shortLabel: 'BARRAGE',
    title: { id: 'ACTION BUFFS & BARRAGE', en: 'ACTION BUFFS & BARRAGE' },
    accentHex: '#f59e0b',
    activeBg: '#f59e0b',
    activeText: '#06070b',
    activeShadow: '#e6002e',
    flowChips: [
      { id: 'TUMPUK BUFF', en: 'STACK BUFFS' },
      { id: 'TIDAK HILANG', en: 'KEEPS NEXT TURN' },
      { id: 'SERANG = MULTI-HIT', en: 'ATTACK = MULTI-HIT' },
    ],
    bullets: [
      {
        id: 'Action Buff (STR/AGI/INT/MHP ACT) tidak hilang saat End Turn — tumpuk dulu sebelum menyerang.',
        en: 'Action Buffs (STR/AGI/INT/MHP ACT) never expire at turn end — stack them up before striking.',
      },
      {
        id: 'Serangan stat yang cocok langsung mengonsumsi seluruh stack ACT jadi rentetan multi-hit Barrage!',
        en: 'A matching-stat attack consumes all ACT stacks to unleash a multi-hit Barrage Volley!',
      },
    ],
    tip: {
      id: 'Hati-hati vs Obsidian Sovereign (B20F) yang memantulkan tiap hit — pasang Guard dulu sebelum Barrage.',
      en: 'Watch out vs Obsidian Sovereign (B20F), who reflects every hit — stack Guard before unleashing Barrage.',
    },
  },
];

const GEAR_SLOT_TAGS = ['WPN', 'HLM', 'ACC', 'ARM', 'WNG', 'COR'] as const;
const DEMO_SKILLS = ['slash-strike', 'swift-cut', 'arcane-bolt', 'iron-guard'] as const;

interface GuideModalProps {
  open: boolean;
  lang?: ComboBookLang;
  onChangeLang?: (lang: ComboBookLang) => void;
  onClose: () => void;
}

export function GuideModal({ open, lang: langProp, onChangeLang, onClose }: GuideModalProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [localLang, setLocalLang] = useState<ComboBookLang>(readInitialLang);
  const lang = langProp ?? localLang;
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSlideIdx((prev) => Math.min(GUIDE_SLIDES.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIdx((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const slide = GUIDE_SLIDES[slideIdx] ?? GUIDE_SLIDES[0];
  const isFirst = slideIdx === 0;
  const isLast = slideIdx === GUIDE_SLIDES.length - 1;
  const t = (text: BiText) => text[lang];

  const handleSetLang = (next: ComboBookLang) => {
    setLocalLang(next);
    onChangeLang?.(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  const renderVisualStage = (): ReactNode => {
    switch (slide.id) {
      case 'parts':
        return (
          <div className="relative z-10 flex flex-col gap-2">
            {/* 6-Slot Real Equipment Grid */}
            <div className="grid grid-cols-6 gap-1">
              {STARTER_EQUIPMENT_DEF_IDS.slice(0, 6).map((defId, idx) => (
                <div
                  key={defId}
                  className="flex flex-col items-center border-2 border-white/75 bg-[#090c14]/95 p-1 shadow-[2px_2px_0_#050508]"
                >
                  <EquipmentIcon defId={defId} className="h-8 w-8 object-contain" />
                  <span className="ctr-font-mono mt-0.5 text-[6.5px] leading-none font-black text-[#f3e600]">
                    {GEAR_SLOT_TAGS[idx]}
                  </span>
                </div>
              ))}
            </div>
            {/* Set Bonus Progression + Permanent Enhance Pill */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {[
                  { label: '2 SET', bg: '#152033', fg: '#38bdf8' },
                  { label: '4 SET', bg: '#271a07', fg: '#f3e600' },
                  { label: '6 SET MAX', bg: '#e6002e', fg: '#ffffff' },
                ].map((tier, idx) => (
                  <div key={tier.label} className="contents">
                    <span
                      className="ctr-font-mono border border-white/70 px-1.5 py-0.5 text-[7.5px] leading-none font-black shadow-[1.5px_1.5px_0_#000]"
                      style={{ backgroundColor: tier.bg, color: tier.fg }}
                    >
                      {tier.label}
                    </span>
                    {idx < 2 && <span className="text-[9px] font-black text-[#f3e600]">▸</span>}
                  </div>
                ))}
              </div>
              <span className="ctr-font-mono border border-[#f3e600] bg-[#1d1806] px-1.5 py-0.5 text-[7px] leading-none font-black text-[#f3e600] uppercase">
                SLOT +100 LOCK
              </span>
            </div>
          </div>
        );

      case 'skills':
        return (
          <div className="relative z-10 flex flex-col gap-2">
            {/* Mini 4-Slot Battle Skill Bar */}
            <div className="grid grid-cols-4 gap-1.5">
              {DEMO_SKILLS.map((sid) => {
                const sk = getSkillById(sid);
                return (
                  <div key={sid} className="shb-skill-card h-[64px] p-1">
                    <span className="ctr-font-mono absolute top-0 left-0 bg-[#f3e600] px-1 py-[1px] text-[7px] leading-none font-black text-[#06070b]">
                      {sk.apCost}AP
                    </span>
                    <div className="mt-2 flex flex-1 items-center justify-center">
                      <SkillIcon skillId={sid} className="h-8 w-8 object-contain" />
                    </div>
                    <span className="ctr-font-mono w-full bg-black/85 py-[1.5px] text-center text-[6.5px] leading-none font-black text-[#00e5ff]">
                      CD {sk.cooldown}
                    </span>
                  </div>
                );
              })}
            </div>
            {/* Duplicate Upgrade Formula Strip */}
            <div className="flex items-center justify-center gap-1.5 border border-[#00e5ff]/60 bg-black/75 px-2 py-1">
              <span className="ctr-font-mono text-[8px] font-black text-white uppercase">
                {lang === 'id' ? 'DUPLIKAT SKILL' : 'DUPLICATE PULL'}
              </span>
              <span className="text-[10px] font-black text-[#f3e600]">▸</span>
              <span className="ctr-font-mono bg-[#00e5ff] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b]">
                LV UP · +5% POWER / LV
              </span>
            </div>
          </div>
        );

      case 'combo':
        return (
          <div className="relative z-10 flex flex-col gap-2">
            {/* 4-Stat Emblem Grid */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {[
                { stat: 'INT' as const, fx: '+1 AP', color: '#00e5ff' },
                { stat: 'AGI' as const, fx: '-2 CD', color: '#4ade80' },
                { stat: 'STR' as const, fx: 'PIERCE', color: '#ff3358' },
                { stat: 'MHP' as const, fx: 'HEAL+SHIELD', color: '#fbbf24' },
              ].map((item) => (
                <div
                  key={item.stat}
                  className="flex flex-col items-center border-2 border-white/75 bg-[#090c14]/95 py-1.5 shadow-[2px_2px_0_#050508]"
                  style={{ borderTopColor: item.color, borderTopWidth: '3px' }}
                >
                  <img
                    src={artUrl(ART_MANIFEST.stats[item.stat])}
                    alt={item.stat}
                    className="h-6 w-6 object-contain"
                  />
                  <span className="ns-font-comic mt-0.5 text-[9.5px] leading-none text-white italic">
                    {item.stat}
                  </span>
                  <span
                    className="ctr-font-mono mt-0.5 text-[7px] leading-none font-black"
                    style={{ color: item.color }}
                  >
                    {item.fx}
                  </span>
                </div>
              ))}
            </div>
            {/* Calling Card Triggers Strip */}
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="border-2 border-[#f3e600] bg-[#e6002e] py-1 shadow-[2px_2px_0_#050508]">
                <div className="ns-font-comic text-[9.5px] leading-none font-black text-[#f3e600] italic">
                  ×10 BREAK!
                </div>
                <div className="ctr-font-mono mt-0.5 text-[6.5px] font-bold text-white">DISPEL · STUN</div>
              </div>
              <div className="border-2 border-[#c084fc] bg-[#210d35] py-1 shadow-[2px_2px_0_#050508]">
                <div className="ns-font-comic text-[9.5px] leading-none font-black text-[#e9d5ff] italic">
                  ×2+ CROSS
                </div>
                <div className="ctr-font-mono mt-0.5 text-[6.5px] font-bold text-sky-200">GUARD BREAK</div>
              </div>
              <div className="border-2 border-[#ff4d6d] bg-[#240a14] py-1 shadow-[2px_2px_0_#050508]">
                <div className="ns-font-comic text-[9.5px] leading-none font-black text-[#ff8fa3] italic">
                  SIGIL POP
                </div>
                <div className="ctr-font-mono mt-0.5 text-[6.5px] font-bold text-white">PIERCE DMG</div>
              </div>
            </div>
          </div>
        );

      case 'squad':
        return (
          <div className="relative z-10 grid grid-cols-[1.15fr_auto_1fr_1fr] items-center gap-1.5">
            {STARTER_CHIBI_IDS.map((cid, idx) => {
              const ch = getChibiById(cid);
              const isLead = idx === 0;
              const theme = getChibiCardTheme(ch.rarity, ch.trait);
              return (
                <div key={cid} className="contents">
                  <div
                    className={`relative flex flex-col overflow-hidden border-2 shadow-[2.5px_2.5px_0_#050508] ${
                      isLead ? 'border-[#f3e600] ring-2 ring-[#f3e600]/45' : 'border-white/75 opacity-95'
                    }`}
                    style={{ background: theme.innerBg }}
                  >
                    <div className="flex h-[58px] items-center justify-center overflow-hidden">
                      <img
                        src={chibiIdleUrl(cid)}
                        alt={ch.name}
                        className="h-[66px] w-[66px] translate-y-1 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                      />
                    </div>
                    <div
                      className={`py-1 text-center ${
                        isLead ? 'bg-[#f3e600] text-[#06070b]' : 'bg-[#07090f]/95 text-[#00e5ff]'
                      }`}
                    >
                      <div className="ctr-font-mono text-[7px] leading-none font-black uppercase">
                        {isLead ? 'ACTIVE · PASSIVE' : 'TAG · +2 COMBO'}
                      </div>
                    </div>
                  </div>
                  {idx === 0 && (
                    <div className="flex flex-col items-center justify-center">
                      <span className="ns-font-comic text-[14px] leading-none font-black text-[#00e5ff] drop-shadow-[1px_1px_0_#000]">
                        ⇄
                      </span>
                      <span className="ctr-font-mono mt-0.5 bg-[#06070b] px-1 py-[1px] text-[6.5px] font-black text-[#f3e600]">
                        0 AP
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );

      case 'overheal':
        return (
          <div className="relative z-10 flex flex-col gap-1.5">
            {/* Track A: Overheal */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 border-2 border-[#22c55e]/75 bg-[#071810]/95 p-1.5 shadow-[2px_2px_0_#050508]">
              <div className="flex items-center gap-1.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#22c55e] bg-black/80">
                  <SkillIcon skillId="radiant-verdict" className="h-7 w-7 object-contain" />
                </div>
                <div className="min-w-0">
                  <div className="ctr-font-mono text-[7.5px] leading-none font-black text-[#4ade80]">
                    100% HP + HEAL
                  </div>
                  <div className="mt-0.5 text-[7.5px] leading-tight text-emerald-100">OVERHEAL</div>
                </div>
              </div>
              <span className="ns-font-comic text-[12px] font-black text-[#f3e600]">▸</span>
              <div className="flex flex-col gap-0.5 text-right">
                <span className="ctr-font-mono inline-block self-end bg-[#e6002e] px-1.5 py-[2px] text-[7px] leading-none font-black text-white">
                  PIERCE DMG
                </span>
                <span className="ctr-font-mono inline-block self-end bg-[#00e5ff] px-1.5 py-[2px] text-[7px] leading-none font-black text-[#06070b]">
                  +GUARD
                </span>
              </div>
            </div>

            {/* Track B: Time Travel */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 border-2 border-[#00e5ff]/75 bg-[#07131d]/95 p-1.5 shadow-[2px_2px_0_#050508]">
              <div className="flex items-center gap-1.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#00e5ff] bg-black/80">
                  <SkillIcon skillId="time-travel" className="h-7 w-7 object-contain" />
                </div>
                <div className="min-w-0">
                  <div className="ctr-font-mono text-[7.5px] leading-none font-black text-[#00e5ff]">
                    TIME TRAVEL
                  </div>
                  <div className="mt-0.5 text-[7.5px] leading-tight text-sky-100">BURN AP</div>
                </div>
              </div>
              <span className="ns-font-comic text-[12px] font-black text-[#f3e600]">▸</span>
              <div className="flex items-center justify-end gap-1">
                <img src={artUrl(ART_MANIFEST.statuses.regen)} alt="Regen" className="h-4 w-4 object-contain" />
                <img src={artUrl(ART_MANIFEST.statuses.curse)} alt="Curse" className="h-4 w-4 object-contain" />
                <span className="ctr-font-mono bg-[#f3e600] px-1.5 py-[2px] text-[7px] leading-none font-black text-[#06070b]">
                  ×N TURN END
                </span>
              </div>
            </div>
          </div>
        );

      case 'barrage':
      default:
        return (
          <div className="relative z-10 grid grid-cols-[1fr_auto_1fr_auto_1.15fr] items-center gap-1 text-center">
            <div className="shb-skill-card h-[72px] p-1">
              <span className="ctr-font-mono bg-[#f3e600] px-1 py-[1px] text-[6.5px] leading-none font-black text-[#06070b]">
                STACK BUFF
              </span>
              <SkillIcon skillId="overdrive-stance" className="h-8 w-8 object-contain" />
              <span className="ctr-font-mono text-[6.5px] leading-none font-bold text-amber-200">+2 BUFF</span>
            </div>

            <span className="ns-font-comic text-[11px] font-black text-[#f3e600]">▸</span>

            <div className="flex h-[72px] flex-col items-center justify-center border-2 border-[#00e5ff] bg-[#081520]/95 p-1 shadow-[2px_2px_0_#050508]">
              <img src={artUrl(ART_MANIFEST.statuses.strUp)} alt="Buff" className="h-6 w-6 object-contain" />
              <span className="ctr-font-mono mt-1 text-[7px] leading-tight font-black text-[#00e5ff] uppercase">
                {lang === 'id' ? 'AMAN SAAT' : 'KEEPS ON'}
                <br />
                END TURN
              </span>
            </div>

            <span className="ns-font-comic text-[11px] font-black text-[#f3e600]">▸</span>

            <div className="shb-skill-card h-[72px] !border-[#f3e600] p-1">
              <span className="ctr-font-mono bg-[#e6002e] px-1 py-[1px] text-[6.5px] leading-none font-black text-[#f3e600]">
                BARRAGE!
              </span>
              <SkillIcon skillId="harmonic-barrage" className="h-8 w-8 object-contain" />
              <span className="ctr-font-mono text-[6.5px] leading-none font-black text-white">MULTI-HIT</span>
            </div>
          </div>
        );
    }
  };

  return (
    <ModalBackdrop
      onClose={onClose}
      zClass="z-50"
      paddingClass="p-2.5"
      ariaLabelledBy="field-guide-title"
      dialogId="guide"
      dialogClassName="p5-zine-shell nt-modal-in flex h-[min(92%,640px)] max-h-[94%] w-full max-w-[396px] desktop:max-w-[780px] desktop:h-auto desktop:max-h-[86%] flex-col overflow-hidden text-white"
    >
      {/* PERSONA 5 ROYAL RANSOM-NOTE HEADER */}
      <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-2.5 py-2">
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[2.5px_2.5px_0_#06070b]">
            <span className="ns-font-comic text-[18px] leading-none font-black text-[#06070b]">?</span>
          </div>
          <div className="min-w-0">
            <h1
              id="field-guide-title"
              aria-label="TACTICAL FIELD GUIDE"
              className="ns-font-comic flex items-center gap-0.5 text-[15.5px] leading-none font-black tracking-[0.03em] text-white italic uppercase"
            >
              <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#f3e600]">F</span>
              <span className="ns-text-stroke-sm">IELD</span>
              <span className="p5-ransom-tile ml-1 rotate-2 bg-[#ffffff] text-[#e6002e]">G</span>
              <span className="ns-text-stroke-sm">UIDE</span>
            </h1>
            <div className="ctr-font-mono mt-0.5 text-[7px] leading-none font-black tracking-[0.14em] text-[#f3e600] uppercase">
              TACTICAL MANUAL // {slide.num} OF 0{GUIDE_SLIDES.length}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <div role="group" aria-label="Guide Language" className="flex items-center gap-1">
            {(['en', 'id'] as const).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSetLang(code)}
                  className={`ctr-font-mono inline-flex h-6 w-7 -skew-x-10 items-center justify-center border-2 text-[8.5px] leading-none font-black uppercase shadow-[2px_2px_0_#06070b] transition active:scale-95 ${
                    active
                      ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                      : 'border-white/55 bg-[#0d1018] text-white hover:border-[#f3e600]'
                  }`}
                >
                  <span className="inline-block skew-x-10 leading-none">{code}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Close Guide"
            onClick={onClose}
            className="ctr-touch-expand relative flex h-8 w-8 shrink-0 items-center justify-center transition-[transform,filter] duration-100 hover:-translate-y-0.5 hover:brightness-115 active:scale-90"
          >
            <img
              src={artUrl(ART_MANIFEST.uiKit.loadoutBtnClose)}
              alt="Close"
              className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
            />
          </button>
        </div>
      </div>

      {/* 2x3 QUICK-JUMP CHAPTER BOOKMARK STRIP */}
      <div
        role="tablist"
        aria-label="Field Guide Topics"
        className="grid shrink-0 grid-cols-3 gap-1.5 border-b-2 border-white/25 bg-[#07070c]/95 px-2.5 py-2"
      >
        {GUIDE_SLIDES.map((item, idx) => {
          const active = idx === slideIdx;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSlideIdx(idx)}
              className={`p5-zine-tab h-[26px] w-full px-1 ${active ? 'p5-zine-tab-active' : 'text-white'}`}
              style={
                active
                  ? ({
                      backgroundColor: item.activeBg,
                      color: item.activeText,
                      '--p5-tab-shadow': item.activeShadow,
                    } as CSSProperties)
                  : undefined
              }
            >
              <span className="inline-flex skew-x-9 items-center justify-center gap-1">
                <span className="ctr-font-mono text-[7.5px] leading-none font-black opacity-85">
                  {item.num}
                </span>
                <span className="ns-font-comic text-[9.5px] leading-none font-black tracking-[0.04em] italic uppercase">
                  {item.shortLabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* ILLUSTRATED TUTORIAL SLIDE BODY */}
      <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 py-2.5">
        {/* TOP VISUAL DIAGRAM STAGE */}
        <div
          className="p5-cutin-banner shrink-0 px-3 py-2.5"
          style={{ '--p5-accent': slide.accentHex } as CSSProperties}
        >
          <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
            <span
              className="p5-sticker-tag"
              style={{ backgroundColor: slide.activeBg, color: slide.activeText }}
            >
              <span className="ctr-font-mono skew-x-10 text-[8px] leading-none font-black tracking-wider uppercase">
                BRIEFING // {slide.num}
              </span>
            </span>
            <span className="ctr-font-mono bg-black/75 px-1.5 py-0.5 text-[7.5px] leading-none font-black text-white">
              {slideIdx + 1} / {GUIDE_SLIDES.length}
            </span>
          </div>

          <h2 className="ns-font-comic ns-text-stroke-sm relative z-10 mb-2 text-[16px] leading-none font-black tracking-wide text-white italic uppercase">
            {t(slide.title)}
          </h2>

          <div className="relative z-10 flex min-h-[122px] flex-col justify-center">
            {renderVisualStage()}
          </div>
        </div>

        {/* 3 VISUAL COMIC FLOW CHIPS (Zero Wall-of-Text Default!) */}
        <div className="grid shrink-0 grid-cols-3 gap-1.5">
          {slide.flowChips.map((chip, cIdx) => (
            <div
              key={cIdx}
              className="p5-zine-panel flex flex-col items-center justify-center px-1.5 py-2 text-center"
            >
              <span
                className="p5-ransom-tile ctr-font-mono mb-1 h-4 w-4 text-[8px] font-black"
                style={{
                  backgroundColor: cIdx === 0 ? slide.activeBg : '#ffffff',
                  color: cIdx === 0 ? slide.activeText : '#06070b',
                }}
              >
                {cIdx + 1}
              </span>
              <span className="ctr-font-mono text-[7.5px] leading-tight font-black text-white uppercase">
                {chip[lang]}
              </span>
            </div>
          ))}
        </div>

        {/* Optional Collapsible Detail Toggle */}
        <div className="flex shrink-0 justify-end">
          <button
            type="button"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
            className={`ctr-font-mono inline-flex h-[22px] -skew-x-10 items-center gap-1 border px-2.5 text-[8px] font-black uppercase transition active:scale-95 ${
              showDetails
                ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                : 'border-white/35 bg-[#0d1018] text-[#00e5ff] hover:border-[#00e5ff]'
            }`}
          >
            <span className="skew-x-10">
              {showDetails
                ? lang === 'id'
                  ? 'TUTUP DETAIL ▲'
                  : 'HIDE DETAILS ▲'
                : lang === 'id'
                  ? 'DETAIL LENGKAP (i) ▼'
                  : 'FULL DETAILS (i) ▼'}
            </span>
          </button>
        </div>

        {showDetails && (
          <>
            {/* 2 CRISP RANSOM-NOTE BRIEFING POINTS */}
            <div className="flex shrink-0 flex-col gap-1.5">
              {slide.bullets.map((line, bIdx) => (
                <div
                  key={bIdx}
                  className="p5-zine-panel flex items-start gap-2 px-2.5 py-2"
                >
                  <span
                    className="p5-ransom-tile ctr-font-mono mt-0.5 h-5 w-5 shrink-0 text-[9px] font-black"
                    style={{
                      backgroundColor: bIdx === 0 ? slide.activeBg : '#ffffff',
                      color: bIdx === 0 ? slide.activeText : '#06070b',
                    }}
                  >
                    {bIdx + 1}
                  </span>
                  <p className="pr-2 text-[9.75px] leading-snug font-medium text-slate-100">{t(line)}</p>
                </div>
              ))}
            </div>

            {/* CRISP UN-SKEWED PRO TIP MEMO */}
            <div className="p5-memo-strip flex shrink-0 items-start gap-2 px-2.5 py-2">
              <span className="mt-0.5 inline-flex h-[18px] shrink-0 -skew-x-10 items-center justify-center border border-[#06070b] bg-[#f3e600] px-2 shadow-[1.5px_1.5px_0_#06070b]">
                <span className="ctr-font-mono inline-block skew-x-10 text-[8.5px] leading-none font-black tracking-wider text-[#06070b] uppercase">
                  TIP
                </span>
              </span>
              <p className="text-[9.25px] leading-snug text-amber-50">{t(slide.tip)}</p>
            </div>
          </>
        )}
      </div>

      {/* BOTTOM THUMB-FRIENDLY PAGER BAR */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-white/25 bg-[#07070c] px-2.5 py-2">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => setSlideIdx((prev) => Math.max(0, prev - 1))}
          className={`inline-flex h-[32px] min-w-[84px] -skew-x-10 items-center justify-center border-2 px-3 shadow-[2.5px_2.5px_0_#050508] transition ${
            isFirst
              ? 'cursor-not-allowed border-white/20 bg-[#0d1018] text-slate-500 opacity-50'
              : 'border-white/80 bg-[#131826] text-white hover:border-[#f3e600] active:scale-95'
          }`}
        >
          <span className="inline-flex skew-x-10 items-center justify-center gap-1.5">
            <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0 fill-current">
              <polygon points="8,1 2,5 8,9" />
            </svg>
            <span className="ctr-font-mono text-[9.5px] leading-none font-black tracking-[0.06em] uppercase">
              {lang === 'id' ? 'SEBELUM' : 'PREV'}
            </span>
          </span>
        </button>

        {/* Progress Pips */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {GUIDE_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              tabIndex={-1}
              onClick={() => setSlideIdx(idx)}
              className={`h-2 -skew-x-12 border border-black transition-all ${
                idx === slideIdx ? 'w-5 bg-[#f3e600]' : 'w-2 bg-white/30 hover:bg-white/60'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isLast) onClose();
            else setSlideIdx((prev) => Math.min(GUIDE_SLIDES.length - 1, prev + 1));
          }}
          className="inline-flex h-[32px] min-w-[84px] -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-3 text-[#06070b] shadow-[2.5px_2.5px_0_#e6002e] transition hover:brightness-110 active:scale-95"
        >
          <span className="inline-flex skew-x-10 items-center justify-center gap-1.5">
            <span className="ctr-font-mono text-[9.5px] leading-none font-black tracking-[0.06em] uppercase">
              {isLast ? (lang === 'id' ? 'PAHAM' : 'GOT IT') : lang === 'id' ? 'LANJUT' : 'NEXT'}
            </span>
            {isLast ? (
              <svg aria-hidden="true" viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0 fill-none stroke-current" strokeWidth="2.4" strokeLinecap="square">
                <polyline points="2,6.5 5,9.5 10,2.5" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0 fill-current">
                <polygon points="2,1 8,5 2,9" />
              </svg>
            )}
          </span>
        </button>
      </div>
    </ModalBackdrop>
  );
}
