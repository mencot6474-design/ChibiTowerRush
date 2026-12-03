import { useState, type CSSProperties } from 'react';
import { getPassiveById, getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import type { StatArchetype } from '../../game/GameTypes';
import { getRelicById } from '../../game/RelicCatalog';
import { BOSS_PASSIVE_CATALOG, SINGULARITY_LAW_ROTATION } from '../../game/TowerSystemsCatalog';
import {
  BOSS_PASSIVE_ID_LOCALE,
  COMBO_BLEND_SKILL_IDS,
  COMBO_PLAYBOOKS,
  MILESTONE_SUMMARY,
  SPECIAL_ENGINES,
  type BiText,
  type ComboBookLang,
  type ComboBookTab,
  type ComboPlaybook,
} from './ComboBookData';
import { AbilityEffectPills, PassiveTagPills, RelicEffectPill } from './EffectPills';
import { RelicIcon, SkillIcon } from './Icons';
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

interface ZineTabMeta {
  id: ComboBookTab;
  label: string;
  statIcon?: StatArchetype;
  activeBg: string;
  activeText: string;
  activeShadow: string;
}

const TAB_ROW_1: readonly ZineTabMeta[] = [
  { id: 'basics', label: 'BASICS', activeBg: '#f3e600', activeText: '#06070b', activeShadow: '#e6002e' },
  { id: 'STR', label: 'STR', statIcon: 'STR', activeBg: '#ff1e5a', activeText: '#ffffff', activeShadow: '#f3e600' },
  { id: 'AGI', label: 'AGI', statIcon: 'AGI', activeBg: '#22c55e', activeText: '#06070b', activeShadow: '#f3e600' },
  { id: 'INT', label: 'INT', statIcon: 'INT', activeBg: '#00e5ff', activeText: '#06070b', activeShadow: '#e6002e' },
];

const TAB_ROW_2: readonly ZineTabMeta[] = [
  { id: 'MHP', label: 'MHP', statIcon: 'MHP', activeBg: '#f59e0b', activeText: '#06070b', activeShadow: '#ffffff' },
  { id: 'cross', label: 'CROSS', activeBg: '#a855f7', activeText: '#ffffff', activeShadow: '#00e5ff' },
  { id: 'engines', label: 'ENGINES', activeBg: '#ff1e5a', activeText: '#ffffff', activeShadow: '#00e5ff' },
  { id: 'bosses', label: 'BOSSES', activeBg: '#e6002e', activeText: '#f3e600', activeShadow: '#ffffff' },
];

type InspectTarget =
  | null
  | { kind: 'skill'; id: string }
  | { kind: 'relic'; id: string }
  | { kind: 'chibi'; id: string };

interface ComboBookModalProps {
  open: boolean;
  lang?: ComboBookLang;
  onChangeLang?: (lang: ComboBookLang) => void;
  onClose: () => void;
}

export function ComboBookModal({ open, lang: langProp, onChangeLang, onClose }: ComboBookModalProps) {
  const [tab, setTab] = useState<ComboBookTab>('basics');
  const [localLang, setLocalLang] = useState<ComboBookLang>(readInitialLang);
  const lang = langProp ?? localLang;
  const [inspected, setInspected] = useState<InspectTarget>(null);
  const [selectedBossIdx, setSelectedBossIdx] = useState(0);
  const [showStepNotes, setShowStepNotes] = useState(false);

  if (!open) return null;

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

  const handleSelectTab = (next: ComboBookTab) => {
    setTab(next);
    setInspected(null);
  };

  const jumpToBossDossier = (bossChibiId: string) => {
    const idx = BOSS_PASSIVE_CATALOG.findIndex((b) => b.bossChibiId === bossChibiId);
    if (idx >= 0) {
      setSelectedBossIdx(idx);
    }
    setTab('bosses');
    setInspected(null);
  };

  const toggleInspect = (kind: 'skill' | 'relic' | 'chibi', id: string) => {
    setInspected((prev) => (prev && prev.kind === kind && prev.id === id ? null : { kind, id }));
  };

  const renderDockedIntelDrawer = () => {
    if (!inspected) return null;

    if (inspected.kind === 'skill') {
      const sk = getSkillById(inspected.id);
      return (
        <div className="p5-intel-drawer shrink-0 px-3 py-2.5 text-white">
          <div className="flex items-start gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#f3e600] bg-[#07080d] shadow-[2.5px_2.5px_0_#050508]">
              <SkillIcon skillId={sk.id} className="h-9 w-9 object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="ns-font-comic truncate text-[12.5px] leading-none text-[#f3e600] italic uppercase">
                  {sk.name}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="ctr-font-mono border border-[#06070b] bg-[#f3e600] px-1.5 py-[2px] text-[8px] leading-none font-black text-[#06070b]">
                    {sk.consumeAllAp ? 'ALL AP' : `${sk.apCost} AP`}
                  </span>
                  <span className="ctr-font-mono border border-white/30 bg-[#121622] px-1.5 py-[2px] text-[8px] leading-none font-bold text-sky-300">
                    CD {sk.cooldown}
                  </span>
                  <button
                    type="button"
                    aria-label="Close Intel"
                    onClick={() => setInspected(null)}
                    className="ctr-font-mono ml-0.5 flex h-5 w-5 items-center justify-center border border-white/40 bg-black/70 text-[10px] font-black text-white hover:border-[#f3e600] hover:text-[#f3e600]"
                  >
                    ×
                  </button>
                </div>
              </div>
              <div className="mt-1.5">
                <AbilityEffectPills effects={sk.effects} />
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (inspected.kind === 'relic') {
      const relic = getRelicById(inspected.id);
      return (
        <div className="p5-intel-drawer shrink-0 border-t-[#34d399] px-3 py-2.5 text-white">
          <div className="flex items-start gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#34d399] bg-[#071510] shadow-[2.5px_2.5px_0_#050508]">
              <RelicIcon relicId={relic.id} className="h-9 w-9 object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="ns-font-comic truncate text-[12.5px] leading-none text-[#34d399] italic uppercase">
                  {relic.name}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="ctr-font-mono border border-[#06070b] bg-[#34d399] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b] uppercase">
                    {relic.bossOnly ? 'BOSS RELIC' : 'ARTIFACT'}
                  </span>
                  <button
                    type="button"
                    aria-label="Close Intel"
                    onClick={() => setInspected(null)}
                    className="ctr-font-mono ml-0.5 flex h-5 w-5 items-center justify-center border border-white/40 bg-black/70 text-[10px] font-black text-white hover:border-[#34d399]"
                  >
                    ×
                  </button>
                </div>
              </div>
              <div className="mt-1.5">
                <RelicEffectPill relic={relic} />
              </div>
            </div>
          </div>
        </div>
      );
    }

    const ch = getChibiById(inspected.id);
    const passive = getPassiveById(ch.passiveId);
    return (
      <div className="p5-intel-drawer shrink-0 border-t-[#00e5ff] px-3 py-2.5 text-white">
        <div className="flex items-start gap-2.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border-2 border-[#00e5ff] bg-[#071019] shadow-[2.5px_2.5px_0_#050508]">
            <img src={chibiIdleUrl(ch.id)} alt={ch.name} className="h-11 w-11 object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="ns-font-comic truncate text-[12px] leading-none text-[#00e5ff] italic uppercase">
                {ch.name}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <span className="ctr-font-mono border border-[#06070b] bg-[#f3e600] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b]">
                  ★{ch.rarity} {ch.archetype}
                </span>
                <button
                  type="button"
                  aria-label="Close Intel"
                  onClick={() => setInspected(null)}
                  className="ctr-font-mono ml-0.5 flex h-5 w-5 items-center justify-center border border-white/40 bg-black/70 text-[10px] font-black text-white hover:border-[#00e5ff]"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="ctr-font-mono mt-0.5 text-[8.5px] font-extrabold text-[#f3e600] uppercase">
              PASSIVE · {passive.name}
            </div>
            <div className="mt-1">
              <PassiveTagPills passive={passive} />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderPlaybook = (book: ComboPlaybook) => {
    const bossDef = getChibiById(book.counterBossId);
    const featuredChibiId = book.chibiIds[0];
    const featuredChibi = getChibiById(featuredChibiId);

    return (
      <div className="flex flex-col gap-2.5 pb-1">
        {/* PERSONA 5 ROYAL HERO CUT-IN BANNER */}
        <div
          className="p5-cutin-banner shrink-0 px-3 py-2.5"
          style={{ '--p5-accent': book.accentHex } as CSSProperties}
        >
          {/* Giant Background Watermark */}
          {book.stat && (
            <img
              src={artUrl(ART_MANIFEST.stats[book.stat])}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 right-14 h-24 w-24 rotate-12 object-contain opacity-15"
            />
          )}

          {/* Featured Apex Chibi Cut-In */}
          <img
            src={chibiIdleUrl(featuredChibiId)}
            alt={featuredChibi.name}
            className="pointer-events-none absolute -right-1.5 -bottom-2 z-10 h-[96px] w-[96px] object-contain drop-shadow-[-4px_4px_0_rgba(6,7,11,0.95)]"
          />

          <div className="relative z-10 max-w-[74%]">
            <div className="flex items-center gap-1.5">
              <span
                className="p5-sticker-tag"
                style={{ backgroundColor: book.accentHex, color: book.id === 'STR' || book.id === 'cross' ? '#ffffff' : '#06070b' }}
              >
                {book.stat && (
                  <img
                    src={artUrl(ART_MANIFEST.stats[book.stat])}
                    alt={book.stat}
                    className="h-3.5 w-3.5 skew-x-10 object-contain"
                  />
                )}
                <span className="ctr-font-mono skew-x-10 text-[8px] leading-none font-black tracking-wider uppercase">
                  {book.stat ? `STYLE // ${book.stat}` : 'STYLE // RELAY'}
                </span>
              </span>
            </div>

            <h2 className="ns-font-comic ns-text-stroke-sm mt-1.5 text-[17px] leading-[1.02] font-black tracking-wide text-white italic uppercase">
              {t(book.title)}
            </h2>

            <p className="mt-1.5 border-l-2 border-[#f3e600] bg-black/65 px-2 py-1 text-[9.5px] leading-snug font-medium text-slate-100">
              {t(book.goal)}
            </p>
          </div>
        </div>

        {/* VISUAL 4-CARD BATTLE RECIPE STRIP (GUILTY GEAR × BATTLE HUD STYLE) */}
        <div className="p5-zine-panel p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2 pr-2.5">
            <span className="p5-sticker-tag bg-[#f3e600] text-[#06070b]">
              <span className="ns-font-comic skew-x-10 text-[9.5px] leading-none font-black tracking-wider uppercase">
                {lang === 'id' ? 'RESEP COMBO' : 'COMBO RECIPE'}
              </span>
            </span>
            <span className="ctr-font-mono text-[7.5px] font-bold tracking-wider text-slate-300 uppercase">
              {lang === 'id' ? 'TAP KARTU = INTEL' : 'TAP CARD = INTEL'}
            </span>
          </div>

          {/* Connected 4-Slot Horizontal Visual Flow */}
          <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-center gap-1">
            {book.steps.map((st, idx) => {
              const sk = st.skillId ? getSkillById(st.skillId) : null;
              const isSelected = Boolean(sk && inspected?.kind === 'skill' && inspected.id === sk.id);
              const apLabel = st.apTag ?? (sk ? (sk.consumeAllAp ? 'ALL' : `${sk.apCost}AP`) : '');
              const isBreak = st.comboTag.includes('10') || st.comboTag === 'CROSS' || st.comboTag === 'EoT';

              return (
                <div key={`recipe-${idx}`} className="contents">
                  <button
                    type="button"
                    disabled={!sk}
                    onClick={() => sk && toggleInspect('skill', sk.id)}
                    className={`shb-skill-card relative h-[76px] w-full p-1 text-center ${
                      isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/60' : ''
                    } ${sk ? 'cursor-pointer' : 'cursor-default opacity-95'}`}
                  >
                    {/* Top-Left Step / AP Pill */}
                    <span
                      className={`ctr-font-mono absolute top-0 left-0 px-1 py-[1px] text-[7px] leading-none font-black ${
                        apLabel === '0AP' || apLabel === '0 AP'
                          ? 'bg-[#f3e600] text-[#06070b]'
                          : 'bg-[#00e5ff] text-[#06070b]'
                      }`}
                    >
                      {apLabel || `#${idx + 1}`}
                    </span>

                    {/* Center Icon */}
                    <div className="mt-2.5 flex flex-1 items-center justify-center">
                      {sk ? (
                        <SkillIcon skillId={sk.id} className="h-9 w-9 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      ) : (
                        <div className="flex h-8 w-8 -skew-x-6 items-center justify-center border-2 border-[#c084fc] bg-[#2a1142] shadow-[2px_2px_0_#06070b]">
                          <span className="ctr-font-mono skew-x-6 text-[8.5px] leading-none font-black tracking-wider text-[#f3e600]">
                            TAG
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Bottom Combo Milestone Bar */}
                    <div
                      className={`ctr-font-mono mt-0.5 w-full py-[2px] text-[7.5px] leading-none font-black uppercase ${
                        isBreak
                          ? 'bg-[#e6002e] text-[#f3e600]'
                          : 'bg-black/85 text-white'
                      }`}
                    >
                      {st.comboTag}
                    </div>
                  </button>

                  {idx < book.steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="ns-font-comic text-[11px] leading-none font-black text-[#f3e600] drop-shadow-[1px_1px_0_#000]"
                    >
                      ▸
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Collapsible Step Notes & Pro Tip Toggle */}
          <div className="mt-2.5 flex items-center justify-between">
            <span className="ctr-font-mono text-[7.5px] font-bold text-slate-400 uppercase">
              {lang === 'id' ? 'TAP KARTU = EFEK' : 'TAP CARD = EFFECT'}
            </span>
            <button
              type="button"
              aria-expanded={showStepNotes}
              onClick={() => setShowStepNotes((v) => !v)}
              className={`ctr-font-mono inline-flex h-[20px] -skew-x-10 items-center gap-1 border px-2 text-[7.5px] font-black uppercase transition active:scale-95 ${
                showStepNotes
                  ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                  : 'border-white/35 bg-[#0d1018] text-[#00e5ff] hover:border-[#00e5ff]'
              }`}
            >
              <span className="skew-x-10">
                {showStepNotes
                  ? lang === 'id'
                    ? 'TUTUP DETAIL ▲'
                    : 'HIDE DETAILS ▲'
                  : lang === 'id'
                    ? 'DETAIL LANGKAH (i) ▼'
                    : 'STEP DETAILS (i) ▼'}
              </span>
            </button>
          </div>

          {showStepNotes && (
            <>
              {/* Detailed Zine Cast Breakdown */}
              <div className="mt-2 flex flex-col gap-1.5">
                {book.steps.map((st, idx) => {
                  const sk = st.skillId ? getSkillById(st.skillId) : null;
                  const isSelected = Boolean(sk && inspected?.kind === 'skill' && inspected.id === sk.id);
                  const apLabel = st.apTag ?? (sk ? (sk.consumeAllAp ? 'ALL AP' : `${sk.apCost} AP`) : '');
                  const isPeak = st.comboTag.includes('10') || st.comboTag === 'CROSS' || st.comboTag === 'EoT';

                  return (
                    <button
                      key={`step-${idx}`}
                      type="button"
                      disabled={!sk}
                      onClick={() => sk && toggleInspect('skill', sk.id)}
                      className={`group flex items-center gap-2 border-l-[4px] px-2 py-1.5 text-left transition ${
                        isSelected
                          ? 'border-y border-r border-[#f3e600] bg-[#211b08]'
                          : 'border-y border-r border-white/15 bg-[#0c101a]/95 hover:border-white/50'
                      } ${sk ? 'active:scale-[0.99]' : 'cursor-default'}`}
                      style={{ borderLeftColor: isPeak ? '#e6002e' : book.accentHex }}
                    >
                      <span
                        className="p5-ransom-tile ns-font-comic h-6 w-6 shrink-0 -rotate-3 text-[11px] font-black"
                        style={{
                          backgroundColor: isPeak ? '#e6002e' : '#ffffff',
                          color: isPeak ? '#f3e600' : '#06070b',
                        }}
                      >
                        0{idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="ns-font-comic truncate text-[11px] leading-none text-white italic uppercase">
                            {sk ? sk.name : st.customLabel ? t(st.customLabel) : ''}
                          </span>
                          {apLabel && (
                            <span
                              className={`ctr-font-mono shrink-0 px-1 py-[1px] text-[7.5px] leading-none font-black ${
                                apLabel === '0 AP'
                                  ? 'bg-[#f3e600] text-[#06070b]'
                                  : 'bg-sky-400/20 text-sky-300'
                              }`}
                            >
                              {apLabel}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[9px] leading-snug text-slate-200">{t(st.effect)}</div>
                      </div>

                      <span
                        className={`ctr-font-mono shrink-0 -skew-x-10 border px-1.5 py-0.5 text-[8px] leading-none font-black ${
                          isPeak
                            ? 'border-[#f3e600] bg-[#e6002e] text-[#f3e600]'
                            : 'border-white/35 bg-black/80 text-white'
                        }`}
                      >
                        <span className="inline-block skew-x-10">{st.comboTag}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Persona Yellow Memo Clipping */}
              <div className="p5-memo-strip mt-2 flex items-start gap-2 px-2.5 py-2">
                <span className="mt-0.5 inline-flex h-[18px] shrink-0 -skew-x-10 items-center justify-center border border-[#06070b] bg-[#f3e600] px-2 shadow-[1.5px_1.5px_0_#06070b]">
                  <span className="ctr-font-mono inline-block skew-x-10 text-[8.5px] leading-none font-black tracking-wider text-[#06070b] uppercase">
                    TIP
                  </span>
                </span>
                <p className="text-[9px] leading-snug text-amber-50">{t(book.tip)}</p>
              </div>
            </>
          )}
        </div>

        {/* COLLECTIBLE SQUAD & ARTIFACT SHELF */}
        <div className="p5-zine-panel p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="p5-sticker-tag bg-[#00e5ff] text-[#06070b]">
              <span className="ns-font-comic skew-x-10 text-[9.5px] leading-none font-black tracking-wider uppercase">
                {lang === 'id' ? 'SQUAD & RELIC KUNCI' : 'KEY SQUAD & RELICS'}
              </span>
            </span>
            <span className="ctr-font-mono text-[7.5px] font-bold text-slate-400 uppercase">
              {lang === 'id' ? 'TAP UNTUK EFEK' : 'TAP FOR EFFECT'}
            </span>
          </div>

          {/* 3-Column Mini Shibuya Portrait Cards */}
          <div className="grid grid-cols-3 gap-2">
            {book.chibiIds.map((cid) => {
              const ch = getChibiById(cid);
              const active = inspected?.kind === 'chibi' && inspected.id === cid;
              const theme = getChibiCardTheme(ch.rarity, ch.trait);
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => toggleInspect('chibi', cid)}
                  className={`group relative flex flex-col overflow-hidden border-2 text-left shadow-[2.5px_2.5px_0_#050508] transition active:scale-95 ${theme.foilClass} ${
                    active
                      ? 'border-[#00e5ff] ring-2 ring-[#00e5ff]/60'
                      : 'border-white/80 hover:border-[#f3e600]'
                  }`}
                  style={{ background: theme.innerBg }}
                >
                  <div className="relative flex h-[56px] w-full items-center justify-center overflow-hidden">
                    <span className="ctr-font-mono absolute top-0.5 left-0.5 z-10 bg-black/80 px-1 py-[1px] text-[7px] leading-none font-black text-[#f3e600]">
                      ★{ch.rarity}
                    </span>
                    <img
                      src={chibiIdleUrl(cid)}
                      alt={ch.name}
                      className="h-[64px] w-[64px] translate-y-1 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] transition-[transform,filter] group-hover:-translate-y-0.5 group-hover:brightness-110"
                    />
                  </div>
                  <div className="border-t border-black/80 bg-[#07080e]/95 px-1.5 py-1 text-center">
                    <div className="ns-font-comic truncate text-[8.5px] leading-none text-white italic uppercase">
                      {ch.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Tactical Relic Medal Pins */}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {book.relicIds.map((rid) => {
              const relic = getRelicById(rid);
              const active = inspected?.kind === 'relic' && inspected.id === rid;
              return (
                <button
                  key={rid}
                  type="button"
                  onClick={() => toggleInspect('relic', rid)}
                  className={`flex items-center gap-1.5 border-2 px-1.5 py-1 text-left shadow-[2px_2px_0_#050508] transition active:scale-95 ${
                    active
                      ? 'border-[#34d399] bg-[#0a231a] text-emerald-100'
                      : 'border-white/30 bg-[#0d111a] text-slate-100 hover:border-[#34d399]'
                  }`}
                >
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center border border-white/25 bg-black/75">
                    <RelicIcon relicId={rid} className="h-5 w-5 object-contain" />
                  </div>
                  <span className="truncate text-[8.5px] leading-tight font-extrabold">{relic.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* HAZARD TAPE BOSS COUNTER CALLOUT (TAPPABLE -> JUMPS TO BOSS DOSSIER!) */}
        <button
          type="button"
          onClick={() => jumpToBossDossier(book.counterBossId)}
          className="p5-hazard-strip group flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition hover:brightness-110 active:scale-[0.99]"
        >
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#ff1e5a] bg-[#09050a] shadow-[2px_2px_0_#000]">
            <img
              src={chibiIdleUrl(book.counterBossId)}
              alt={bossDef.name}
              className="h-10 w-10 object-contain"
            />
            <span className="ctr-font-mono absolute -bottom-1.5 left-1/2 -translate-x-1/2 bg-[#ff1e5a] px-1 py-[1px] text-[6.5px] leading-none font-black text-white">
              B{book.counterBossFloor}F
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="ns-font-comic text-[10px] leading-none text-[#f3e600] italic uppercase">
                ⚠ {lang === 'id' ? 'ANCAMAN: ' : 'THREAT: '}
                {bossDef.name}
              </span>
              <span className="ctr-font-mono shrink-0 text-[7.5px] font-black text-[#ff5c8a] group-hover:translate-x-0.5">
                {lang === 'id' ? 'FILE ›' : 'FILE ›'}
              </span>
            </div>
            <p className="mt-1 text-[9px] leading-snug text-rose-100">{t(book.counterNote)}</p>
          </div>
        </button>
      </div>
    );
  };

  const activeBoss = BOSS_PASSIVE_CATALOG[selectedBossIdx] ?? BOSS_PASSIVE_CATALOG[0];
  const activeBossChibi = getChibiById(activeBoss.bossChibiId);
  const activeBossFloor = (selectedBossIdx + 1) * 10;
  const activeBossLocale = BOSS_PASSIVE_ID_LOCALE[activeBoss.id];
  const activeBossDesc = lang === 'id' && activeBossLocale ? activeBossLocale.description : activeBoss.description;
  const activeBossCounter = lang === 'id' && activeBossLocale ? activeBossLocale.counterplay : activeBoss.counterplay;

  return (
    <ModalBackdrop
      onClose={onClose}
      zClass="z-50"
      paddingClass="p-2.5"
      ariaLabelledBy="combo-book-title"
      dialogId="combo-book"
      dialogClassName="p5-zine-shell nt-modal-in ctr-loadout-dialog flex w-full max-w-[420px] desktop:max-w-[820px] flex-col overflow-hidden text-white"
    >
      {/* PERSONA 5 ROYAL RANSOM-NOTE ZINE HEADER */}
      <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-2.5 py-2">
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[2.5px_2.5px_0_#06070b]">
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerBtnCombo)}
              alt=""
              aria-hidden="true"
              className="h-7 w-7 object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1
              id="combo-book-title"
              aria-label="COMBO BOOK"
              className="ns-font-comic flex items-center gap-0.5 text-[16px] leading-none font-black tracking-[0.03em] text-white italic uppercase"
            >
              <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#f3e600]">C</span>
              <span className="ns-text-stroke-sm">OMBO</span>
              <span className="p5-ransom-tile ml-1 rotate-2 bg-[#ffffff] text-[#e6002e]">B</span>
              <span className="ns-text-stroke-sm">OOK</span>
            </h1>
            <div className="ctr-font-mono mt-0.5 text-[7px] leading-none font-black tracking-[0.14em] text-[#f3e600] uppercase">
              PHANTOM FIELD ZINE // VOL.01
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
            aria-label="Close Combo Book"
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

      {/* STAGGERED PERSONA 5 ZINE BOOKMARK TABS */}
      <div className="flex shrink-0 flex-col gap-1.5 border-b-2 border-white/25 bg-[#07070c]/95 px-2.5 py-2">
        {[TAB_ROW_1, TAB_ROW_2].map((row, rIdx) => (
          <div
            key={rIdx}
            role="tablist"
            aria-label={`Combo Book Tabs Row ${rIdx + 1}`}
            className="grid grid-cols-4 gap-1.5"
          >
            {row.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectTab(item.id)}
                  className={`p5-zine-tab h-[27px] w-full px-1 ${active ? 'p5-zine-tab-active' : 'text-white'}`}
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
                    {item.statIcon && (
                      <img
                        src={artUrl(ART_MANIFEST.stats[item.statIcon])}
                        alt=""
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 object-contain"
                      />
                    )}
                    <span className="ns-font-comic text-[10px] leading-none font-black tracking-[0.04em] italic uppercase">
                      {item.label}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* SCROLLABLE ZINE PAGES */}
      <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {/* ================= TAB 1: BASICS ================= */}
        {tab === 'basics' && (
          <div className="flex flex-col gap-2.5 pb-1">
            {/* Visual Combo Escalation Flow Gauge */}
            <div className="p5-zine-panel p-2.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="p5-sticker-tag bg-[#f3e600] text-[#06070b]">
                  <span className="ns-font-comic skew-x-10 text-[9.5px] leading-none font-black uppercase">
                    {lang === 'id' ? 'ALUR COMBO CHAIN' : 'COMBO ESCALATION'}
                  </span>
                </span>
                <span className="ctr-font-mono text-[8px] font-black text-[#00e5ff]">+8% DMG / STACK</span>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1.15fr] items-center gap-1 text-center">
                {[
                  { top: '×1+', sub: 'CHAIN', bg: '#151b2b', fg: '#ffffff', border: 'rgba(255,255,255,0.4)' },
                  { top: '×3 / ×4', sub: 'MINOR', bg: '#0b2230', fg: '#00e5ff', border: '#00e5ff' },
                  { top: '×6 / ×8', sub: 'MAJOR', bg: '#261e06', fg: '#f3e600', border: '#f3e600' },
                  { top: '×10!', sub: 'BREAK', bg: '#e6002e', fg: '#f3e600', border: '#ffffff' },
                ].map((node, idx) => (
                  <div key={node.sub} className="contents">
                    <div
                      className="flex flex-col items-center justify-center border-2 py-1.5 shadow-[2px_2px_0_#050508]"
                      style={{ backgroundColor: node.bg, borderColor: node.border, color: node.fg }}
                    >
                      <span className="ns-font-comic text-[11px] leading-none font-black italic">{node.top}</span>
                      <span className="ctr-font-mono mt-0.5 text-[7px] leading-none font-extrabold opacity-90">
                        {node.sub}
                      </span>
                    </div>
                    {idx < 3 && (
                      <span aria-hidden="true" className="ns-font-comic text-[11px] font-black text-[#f3e600]">
                        ▸
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 3 Ransom-Note Core Rules */}
            <div className="flex flex-col gap-1.5">
              {[
                {
                  num: '01',
                  bg: '#f3e600',
                  fg: '#06070b',
                  rot: '-rotate-[0.6deg]',
                  text:
                    lang === 'id'
                      ? 'Cast stat sama → Combo naik (+8% power/stack, maks 20).'
                      : 'Chain the same stat → Combo climbs (+8% power/stack, max 20).',
                },
                {
                  num: '02',
                  bg: '#00e5ff',
                  fg: '#06070b',
                  rot: 'rotate-[0.5deg]',
                  text:
                    lang === 'id'
                      ? 'Hanya Passive Chibi depan yang aktif. Chibi cadangan memicu Switch (+2 Combo) saat masuk.'
                      : 'Only the front Chibi’s Passive is active. Backline Chibis fire Switch (+2 Combo) on tag-in.',
                },
                {
                  num: '03',
                  bg: '#e6002e',
                  fg: '#ffffff',
                  rot: '-rotate-[0.4deg]',
                  text:
                    lang === 'id'
                      ? 'AP maks 8 (maks +4 bonus AP/turn). Hanya INT Major (×6 / ×5 Master) & Cross Guard Break yang beri +1 AP.'
                      : 'AP caps at 8 (max +4 bonus AP/turn). Only INT Major (×6 / ×5 Master) & Cross Guard Break grant +1 AP.',
                },
              ].map((rule) => (
                <div
                  key={rule.num}
                  className={`flex items-center gap-2 border-2 border-white/85 bg-[#0c0e16] px-2 py-1.5 shadow-[3px_3px_0_#050508] ${rule.rot}`}
                >
                  <span
                    className="p5-ransom-tile ns-font-comic h-6 w-6 shrink-0 text-[11px] font-black"
                    style={{ backgroundColor: rule.bg, color: rule.fg }}
                  >
                    {rule.num}
                  </span>
                  <p className="text-[9.25px] leading-snug font-medium text-slate-100">{rule.text}</p>
                </div>
              ))}
            </div>

            {/* 2x2 Stat Stamp Cards (Watermark Emblem + Minor/Major) */}
            <div className="grid grid-cols-2 gap-2">
              {MILESTONE_SUMMARY.map((row) => (
                <button
                  key={row.stat}
                  type="button"
                  onClick={() => handleSelectTab(row.stat)}
                  className="p5-zine-panel group relative flex flex-col justify-between p-2 text-left transition hover:border-[#f3e600] active:scale-[0.98]"
                  style={{ borderTopWidth: '4px', borderTopColor: row.color }}
                >
                  {/* Translucent Giant Stat Emblem Watermark */}
                  <img
                    src={artUrl(ART_MANIFEST.stats[row.stat])}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 -bottom-2 h-14 w-14 rotate-12 object-contain opacity-12 transition group-hover:opacity-22"
                  />

                  <div className="relative z-10 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      <img
                        src={artUrl(ART_MANIFEST.stats[row.stat])}
                        alt={row.stat}
                        className="h-4 w-4 object-contain"
                      />
                      <span className="ns-font-comic text-[12px] leading-none text-white italic uppercase">
                        {row.stat}
                      </span>
                    </div>
                    <span className="ctr-font-mono bg-black/80 px-1 py-[1px] text-[7px] font-black text-slate-200">
                      {row.normal}{' '}
                      <span style={{ color: row.color }}>({row.master})</span>
                    </span>
                  </div>

                  <div className="relative z-10 mt-1.5 flex flex-col gap-1 text-[8.5px] leading-tight">
                    <div className="text-slate-300">
                      <span className="ctr-font-mono font-black text-slate-400">MIN: </span>
                      {row.minorFx}
                    </div>
                    <div className="font-semibold text-white">
                      <span className="ctr-font-mono font-black text-[#f3e600]">MAJ: </span>
                      {row.majorFx}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* PERSONA 5 CALLING CARD: x10 COMBO BREAK */}
            <div className="p5-calling-card-crimson px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="ns-font-comic ns-text-stroke-sm text-[13.5px] leading-none font-black tracking-wide text-[#f3e600] italic uppercase">
                  ×10 / ×20 / ×30 — COMBO BREAK!
                </span>
                <span className="p5-stamp ctr-font-mono bg-[#06070b] text-[7px] leading-none font-black text-[#f3e600] uppercase">
                  ALL-OUT
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {(lang === 'id'
                  ? ['EXACT ×5 HASTE', 'EXACT ×10 TRUE BREAK', 'HAPUS BUFF', 'PIERCE 2T', '×20 OVERDRIVE (-2 CD +1 AP)']
                  : ['EXACT ×5 HASTE', 'EXACT ×10 TRUE BREAK', 'DISPEL BUFFS', 'PIERCE 2T', '×20 OVERDRIVE (-2 CD +1 AP)']
                ).map((tag) => (
                  <span
                    key={tag}
                    className="ctr-font-mono border border-white/75 bg-[#06070b]/90 px-1.5 py-0.5 text-[7.5px] leading-none font-black text-white shadow-[1.5px_1.5px_0_#000]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* COMBO BLEND PIN TRAY */}
            <div className="p5-zine-panel p-2.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="p5-sticker-tag bg-[#a855f7] text-white">
                  <span className="ns-font-comic skew-x-10 text-[9px] leading-none font-black uppercase">
                    COMBO BLEND
                  </span>
                </span>
                <span className="ctr-font-mono text-[7.5px] font-bold text-violet-200 uppercase">
                  {lang === 'id' ? 'SAMBUNG STAT APA SAJA' : 'EXTENDS ANY STAT'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {COMBO_BLEND_SKILL_IDS.map((sid) => {
                  const sk = getSkillById(sid);
                  const active = inspected?.kind === 'skill' && inspected.id === sid;
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => toggleInspect('skill', sid)}
                      className={`shb-skill-card flex flex-col items-center p-1 text-center ${
                        active ? '!border-[#f3e600] ring-2 ring-[#f3e600]/60' : ''
                      }`}
                    >
                      <SkillIcon skillId={sid} className="h-8 w-8 object-contain" />
                      <span className="mt-0.5 line-clamp-1 w-full text-[7px] leading-tight font-extrabold text-white">
                        {sk.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= TABS 2–6: PLAYBOOKS ================= */}
        {(tab === 'STR' || tab === 'AGI' || tab === 'INT' || tab === 'MHP' || tab === 'cross') &&
          renderPlaybook(COMBO_PLAYBOOKS[tab])}

        {/* ================= TAB 7: SPECIAL ENGINES ================= */}
        {tab === 'engines' && (
          <div className="flex flex-col gap-3 pb-1">
            {SPECIAL_ENGINES.map((eng, idx) => {
              const bossDef = getChibiById(eng.counterBossId);
              const heroChibiId = eng.chibiIds[0];
              return (
                <div
                  key={eng.id}
                  className="p5-zine-panel p-2.5"
                  style={{ borderTopWidth: '4px', borderTopColor: eng.accentHex }}
                >
                  {/* Engine Cut-In Header */}
                  <div className="relative flex items-start justify-between gap-2 pr-16">
                    <div>
                      <span
                        className="p5-sticker-tag"
                        style={{
                          backgroundColor: eng.accentHex,
                          color: eng.id === 'sigil-bomb' ? '#ffffff' : '#06070b',
                        }}
                      >
                        <span className="ctr-font-mono skew-x-10 text-[8px] leading-none font-black uppercase">
                          TECH // 0{idx + 1}
                        </span>
                      </span>
                      <h3 className="ns-font-comic ns-text-stroke-sm mt-1 text-[14.5px] leading-tight text-white italic uppercase">
                        {t(eng.title).replace(/^\d+\.\s*/, '')}
                      </h3>
                      <p className="mt-1 text-[9.25px] leading-snug text-slate-200">{t(eng.summary)}</p>
                    </div>
                    <img
                      src={chibiIdleUrl(heroChibiId)}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 -right-1 h-16 w-16 object-contain drop-shadow-[-2px_3px_0_#000]"
                    />
                  </div>

                  {/* 2-Column SETUP vs TRIGGER Comic Boxes */}
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <div className="border-2 border-[#00e5ff]/60 bg-[#07131c] p-1.5">
                      <div className="ctr-font-mono inline-block bg-[#00e5ff] px-1 py-[1px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                        SETUP
                      </div>
                      <p className="mt-1 text-[8.5px] leading-snug text-sky-100">{t(eng.setup)}</p>
                    </div>
                    <div className="border-2 border-[#f3e600]/70 bg-[#1a1606] p-1.5">
                      <div className="ctr-font-mono inline-block bg-[#f3e600] px-1 py-[1px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                        TRIGGER
                      </div>
                      <p className="mt-1 text-[8.5px] leading-snug text-amber-50">{t(eng.payoff)}</p>
                    </div>
                  </div>

                  {/* Interactive Skill / Relic / Chibi Pins */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {eng.skillIds.map((sid) => {
                      const sk = getSkillById(sid);
                      const active = inspected?.kind === 'skill' && inspected.id === sid;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => toggleInspect('skill', sid)}
                          className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[8px] font-extrabold shadow-[1.5px_1.5px_0_#000] transition active:scale-95 ${
                            active
                              ? 'border-[#f3e600] bg-[#241e08] text-[#f3e600]'
                              : 'border-white/30 bg-[#111521] text-white hover:border-[#f3e600]'
                          }`}
                        >
                          <SkillIcon skillId={sid} className="h-4 w-4 object-contain" />
                          {sk.name}
                        </button>
                      );
                    })}
                    {eng.relicIds.map((rid) => {
                      const relic = getRelicById(rid);
                      const active = inspected?.kind === 'relic' && inspected.id === rid;
                      return (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => toggleInspect('relic', rid)}
                          className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[8px] font-extrabold shadow-[1.5px_1.5px_0_#000] transition active:scale-95 ${
                            active
                              ? 'border-[#34d399] bg-[#0b241a] text-emerald-100'
                              : 'border-[#34d399]/50 bg-[#0b1814] text-emerald-200 hover:border-[#34d399]'
                          }`}
                        >
                          <RelicIcon relicId={rid} className="h-3.5 w-3.5 object-contain" />
                          {relic.name}
                        </button>
                      );
                    })}
                    {eng.chibiIds.map((cid) => {
                      const ch = getChibiById(cid);
                      const active = inspected?.kind === 'chibi' && inspected.id === cid;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => toggleInspect('chibi', cid)}
                          className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 text-[8px] font-extrabold shadow-[1.5px_1.5px_0_#000] transition active:scale-95 ${
                            active
                              ? 'border-[#00e5ff] bg-[#0b2030] text-white'
                              : 'border-[#f3e600]/55 bg-[#1b1606] text-[#f3e600] hover:border-[#00e5ff]'
                          }`}
                        >
                          <img src={chibiIdleUrl(cid)} alt={ch.name} className="h-4 w-4 object-contain" />
                          {ch.name}
                        </button>
                      );
                    })}
                  </div>

                  {/* Clickable Boss Counter Hazard Bar */}
                  <button
                    type="button"
                    onClick={() => jumpToBossDossier(eng.counterBossId)}
                    className="p5-hazard-strip mt-2 flex w-full items-center gap-2 px-2 py-1.5 text-left transition hover:brightness-110"
                  >
                    <img
                      src={chibiIdleUrl(eng.counterBossId)}
                      alt={bossDef.name}
                      className="h-6 w-6 shrink-0 border border-[#ff1e5a] bg-black/80 object-contain"
                    />
                    <span className="min-w-0 flex-1 text-[8.75px] leading-snug text-rose-100">
                      <b className="text-[#f3e600]">
                        {bossDef.name} (B{eng.counterBossFloor}F):{' '}
                      </b>
                      {t(eng.counterNote)}
                    </span>
                    <span className="ctr-font-mono shrink-0 text-[7.5px] font-black text-[#ff5c8a]">›</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* ================= TAB 8: PERSONA 5 "MOST WANTED" BOSS DOSSIERS ================= */}
        {tab === 'bosses' && (
          <div className="flex flex-col gap-2.5 pb-1">
            {/* 6x2 Palace Ruler Mugshot Selector Grid */}
            <div className="p5-zine-panel p-2">
              <div className="mb-1.5 flex items-center justify-between pr-3">
                <span className="p5-sticker-tag bg-[#e6002e] text-[#f3e600]">
                  <span className="ns-font-comic skew-x-10 text-[9px] leading-none font-black uppercase">
                    {lang === 'id' ? 'DAFTAR TARGET BOSS (12)' : 'PALACE TARGETS (12)'}
                  </span>
                </span>
                <span className="ctr-font-mono text-[7.5px] font-extrabold text-slate-300">
                  B10F — B120F
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1">
                {BOSS_PASSIVE_CATALOG.map((bp, idx) => {
                  const bossFloor = (idx + 1) * 10;
                  const isSel = idx === selectedBossIdx;
                  const ch = getChibiById(bp.bossChibiId);
                  return (
                    <button
                      key={bp.id}
                      type="button"
                      aria-label={`B${bossFloor}F ${ch.name}`}
                      aria-pressed={isSel}
                      onClick={() => setSelectedBossIdx(idx)}
                      className={`relative flex flex-col items-center overflow-hidden border-2 pt-0.5 transition active:scale-95 ${
                        isSel
                          ? 'z-10 -translate-y-0.5 border-[#f3e600] bg-[#2a0914] shadow-[2px_2px_0_#e6002e]'
                          : 'border-white/25 bg-[#0d1018] opacity-80 hover:border-white/70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={chibiIdleUrl(bp.bossChibiId)}
                        alt={ch.name}
                        className="h-9 w-9 object-contain"
                      />
                      <span
                        className={`ctr-font-mono w-full py-[1px] text-center text-[6.5px] leading-none font-black ${
                          isSel ? 'bg-[#f3e600] text-[#06070b]' : 'bg-black/85 text-slate-200'
                        }`}
                      >
                        B{bossFloor}F
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* BIG PERSONA 5 CALLING-CARD WANTED DOSSIER */}
            <div
              className="p5-cutin-banner shrink-0 p-3"
              style={{ '--p5-accent': activeBoss.accentHex } as CSSProperties}
            >
              {/* Top Navigation Bar inside Dossier */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="p5-sticker-tag bg-[#06070b] text-[#f3e600]">
                  <span className="ctr-font-mono skew-x-10 text-[8.5px] leading-none font-black tracking-wider uppercase">
                    TARGET // B{activeBossFloor}F
                  </span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous Boss"
                    onClick={() =>
                      setSelectedBossIdx(
                        (prev) => (prev - 1 + BOSS_PASSIVE_CATALOG.length) % BOSS_PASSIVE_CATALOG.length,
                      )
                    }
                    className="ctr-font-mono flex h-6 w-6 items-center justify-center border-2 border-white/80 bg-[#06070b] text-[10px] font-black text-white hover:border-[#f3e600] hover:text-[#f3e600] active:scale-90"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    aria-label="Next Boss"
                    onClick={() =>
                      setSelectedBossIdx((prev) => (prev + 1) % BOSS_PASSIVE_CATALOG.length)
                    }
                    className="ctr-font-mono flex h-6 w-6 items-center justify-center border-2 border-white/80 bg-[#06070b] text-[10px] font-black text-white hover:border-[#f3e600] hover:text-[#f3e600] active:scale-90"
                  >
                    ▶
                  </button>
                </div>
              </div>

              {/* Hero Portrait + Name + Rubber Stamp */}
              <div className="relative z-10 mt-2 flex items-center gap-3">
                <div className="relative flex h-[96px] w-[96px] shrink-0 items-center justify-center border-2 border-white bg-[#07070c]/90 shadow-[4px_4px_0_#06070b]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-1 opacity-35 blur-md"
                    style={{ background: `radial-gradient(circle, ${activeBoss.accentHex} 0%, transparent 72%)` }}
                  />
                  <img
                    src={chibiIdleUrl(activeBoss.bossChibiId)}
                    alt={activeBossChibi.name}
                    className="relative z-10 h-[88px] w-[88px] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="ns-font-comic ns-text-stroke-sm text-[17px] leading-[1.04] font-black text-white italic uppercase">
                    {activeBossChibi.name}
                  </h2>
                  <div className="ctr-font-mono mt-1 text-[8.5px] font-black text-[#f3e600] uppercase">
                    PASSIVE · {activeBoss.name}
                  </div>
                  <div className="mt-2">
                    <span
                      className="p5-stamp ctr-font-mono bg-[#06070b]/95 text-[8px] leading-none font-black uppercase"
                      style={{ color: activeBoss.accentHex }}
                    >
                      {activeBoss.counterTag}
                    </span>
                  </div>
                </div>
              </div>

              {/* Boss Gimmick Box */}
              <div className="relative z-10 mt-3 border-2 border-white/85 bg-[#07080e]/95 p-2.5 shadow-[3px_3px_0_#050508]">
                <div className="ctr-font-mono inline-block bg-[#e6002e] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-white uppercase">
                  {lang === 'id' ? 'MEKANIK BOSS' : 'BOSS GIMMICK'}
                </div>
                <p className="mt-1.5 text-[9.5px] leading-snug font-medium text-slate-100">
                  {activeBossDesc}
                </p>
              </div>

              {/* Counterplay Calling Box */}
              <div className="p5-memo-strip relative z-10 mt-2 !border-[#34d399] !bg-[#071811] p-2.5">
                <div className="ctr-font-mono inline-block bg-[#34d399] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b] uppercase">
                  {lang === 'id' ? 'STRATEGI COUNTER' : 'COUNTER STRATEGY'}
                </div>
                <p className="mt-1.5 text-[9.5px] leading-snug font-semibold text-emerald-50">
                  {activeBossCounter}
                </p>
              </div>

              {/* Singularity B120F 4-Law Rotation Reference */}
              {activeBoss.id === 'event-horizon' && (
                <div className="relative z-10 mt-2 grid grid-cols-2 gap-1.5">
                  {SINGULARITY_LAW_ROTATION.map((law) => (
                    <div
                      key={law.id}
                      className="border border-fuchsia-400/50 bg-black/80 px-2 py-1 text-[8px] leading-tight"
                    >
                      <div className="ctr-font-mono font-black text-[#f3e600]">{law.label}</div>
                      <div className="mt-0.5 text-slate-200">{law.shortDesc}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* DOCKED BOTTOM INTEL DRAWER (APPEARS ON TAP WITHOUT SHIFTING SCROLL!) */}
      {renderDockedIntelDrawer()}
    </ModalBackdrop>
  );
}
