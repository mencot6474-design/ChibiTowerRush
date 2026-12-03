import { useMemo, useState, type CSSProperties } from 'react';
import {
  PASSIVE_CATALOG,
  SKILL_CATALOG,
  getPassiveById,
  getSkillById,
  getSwitchAbilityById,
} from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiAttackUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { CHIBI_CATALOG, getChibiById } from '../../game/ChibiCatalog';
import {
  EQUIPMENT_CATALOG,
  EQUIPMENT_SLOT_META,
  TRAIT_SYNERGY_META,
  getEquipmentById,
} from '../../game/EquipmentCatalog';
import { EVENT_CATALOG, getEventById, getEventSignalTier } from '../../game/EventCatalog';
import type { EquipmentSlot, MetaSaveState, RarityTier, SignalTier, StatArchetype } from '../../game/GameTypes';
import { getCodexMilestoneStatuses } from '../../game/MetaEngine';
import { RELIC_CATALOG, getRelicById } from '../../game/RelicCatalog';
import {
  BOSS_PASSIVE_CATALOG,
  ELITE_TRAIT_CATALOG,
  TOWER_ANOMALY_CATALOG,
  TOWER_PACT_CATALOG,
  getEliteTraitById,
  getTowerPactById,
} from '../../game/TowerSystemsCatalog';
import { BOSS_PASSIVE_ID_LOCALE, type BiText, type ComboBookLang } from './ComboBookData';
import { AbilityEffectPills, PassiveTagPills, RelicEffectPill } from './EffectPills';
import { EquipmentIcon, ModifierIcon, RelicIcon, SkillIcon } from './Icons';
import { ModalBackdrop } from './Modal';
import { getChibiCardTheme } from './Rarity';

type CodexTab = 'chibis' | 'gear' | 'skills' | 'relics' | 'bestiary' | 'tower';

type BinderItem =
  | { kind: 'chibi'; id: string }
  | { kind: 'gear'; id: string }
  | { kind: 'skill'; id: string }
  | { kind: 'passive'; id: string }
  | { kind: 'relic'; id: string }
  | { kind: 'boss'; id: string }
  | { kind: 'elite'; id: string }
  | { kind: 'event'; id: string }
  | { kind: 'pact'; id: string }
  | { kind: 'anomaly'; id: string };

interface CodexTabMeta {
  id: CodexTab;
  label: BiText;
  iconRelPath: string;
  activeBg: string;
  activeText: string;
  activeShadow: string;
}

const LANG_STORAGE_KEY = 'ctr_codex_lang';

function readInitialLang(): ComboBookLang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    // ignore storage failures
  }
  return 'en';
}

const STAT_ICON_MAP: Record<StatArchetype, string> = {
  STR: ART_MANIFEST.uiKit.unitsIconStr,
  AGI: ART_MANIFEST.uiKit.unitsIconAgi,
  INT: ART_MANIFEST.uiKit.unitsIconInt,
  MHP: ART_MANIFEST.uiKit.unitsIconMhp,
};

function getStarIcon(rarity: RarityTier): { src: string; textClass: string } {
  if (rarity >= 7) return { src: ART_MANIFEST.uiKit.unitsStarApex, textClass: 'text-[#ffd426]' };
  if (rarity === 6) return { src: ART_MANIFEST.uiKit.unitsStarPrism, textClass: 'text-sky-200' };
  if (rarity === 5) return { src: ART_MANIFEST.uiKit.unitsStarRed, textClass: 'text-[#ff4d84]' };
  return { src: ART_MANIFEST.uiKit.unitsStarGold, textClass: 'text-[#f3e600]' };
}

const CODEX_TABS: readonly CodexTabMeta[] = [
  {
    id: 'chibis',
    label: { en: 'CHIBIS', id: 'CHIBI' },
    iconRelPath: ART_MANIFEST.uiKit.iconUnits,
    activeBg: '#f3e600',
    activeText: '#06070b',
    activeShadow: '#e6002e',
  },
  {
    id: 'gear',
    label: { en: 'PARTS', id: 'GEAR' },
    iconRelPath: ART_MANIFEST.uiKit.iconParts,
    activeBg: '#00e5ff',
    activeText: '#06070b',
    activeShadow: '#e6002e',
  },
  {
    id: 'skills',
    label: { en: 'SKILLS', id: 'SKILL' },
    iconRelPath: ART_MANIFEST.uiKit.iconSkills,
    activeBg: '#ff1e5a',
    activeText: '#ffffff',
    activeShadow: '#f3e600',
  },
  {
    id: 'relics',
    label: { en: 'RELICS', id: 'RELIK' },
    iconRelPath: ART_MANIFEST.relicDefault,
    activeBg: '#34d399',
    activeText: '#06070b',
    activeShadow: '#ffffff',
  },
  {
    id: 'bestiary',
    label: { en: 'BOSSES', id: 'BOSS' },
    iconRelPath: ART_MANIFEST.rooms.boss,
    activeBg: '#e6002e',
    activeText: '#f3e600',
    activeShadow: '#ffffff',
  },
  {
    id: 'tower',
    label: { en: 'TOWER', id: 'TOWER' },
    iconRelPath: ART_MANIFEST.rooms.event,
    activeBg: '#a855f7',
    activeText: '#ffffff',
    activeShadow: '#00e5ff',
  },
];

const SIGNAL_STYLES: Record<SignalTier, { label: string; accent: string; badgeBg: string; badgeText: string }> = {
  green: { label: 'GREEN', accent: '#34d399', badgeBg: 'bg-emerald-400', badgeText: 'text-[#06070b]' },
  violet: { label: 'VIOLET', accent: '#c084fc', badgeBg: 'bg-fuchsia-400', badgeText: 'text-[#06070b]' },
  crimson: { label: 'CRIMSON', accent: '#ff1e5a', badgeBg: 'bg-rose-500', badgeText: 'text-white' },
};

const EQUIPMENT_SLOTS_FILTER: readonly EquipmentSlot[] = ['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'];

function stripModifierKey(iconPath: string): string {
  return iconPath.replace(/^modifiers\//, '').replace(/\.(webp|png)$/i, '');
}

interface CodexModalProps {
  open: boolean;
  save: MetaSaveState;
  lang?: ComboBookLang;
  onChangeLang?: (lang: ComboBookLang) => void;
  onClaimMilestone?: (milestoneId: string) => void;
  onClose: () => void;
}

export function CodexModal({ open, save, lang: langProp, onChangeLang, onClaimMilestone, onClose }: CodexModalProps) {
  const [tab, setTab] = useState<CodexTab>('chibis');
  const [localLang, setLocalLang] = useState<ComboBookLang>(readInitialLang);
  const lang = langProp ?? localLang;
  const [filter, setFilter] = useState<string>('ALL');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [chibiStageMode, setChibiStageMode] = useState<'stats' | 'kit'>('stats');
  const [chibiPose, setChibiPose] = useState<'idle' | 'attack'>('idle');
  const [showCodexDesc, setShowCodexDesc] = useState(false);

  const ownedGearDefIds = useMemo(
    () => new Set(save.equipmentInventory.map((item) => item.defId)),
    [save.equipmentInventory],
  );

  const ownedGearCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of save.equipmentInventory) {
      counts.set(item.defId, (counts.get(item.defId) ?? 0) + 1);
    }
    return counts;
  }, [save.equipmentInventory]);

  const ownedChibiCount = useMemo(
    () => CHIBI_CATALOG.filter((c) => Boolean(save.owned[c.id])).length,
    [save.owned],
  );
  const ownedGearCount = useMemo(
    () => EQUIPMENT_CATALOG.filter((e) => ownedGearDefIds.has(e.id)).length,
    [ownedGearDefIds],
  );
  const ownedSkillCount = useMemo(
    () => SKILL_CATALOG.filter((s) => Boolean(save.ownedSkills[s.id])).length,
    [save.ownedSkills],
  );

  const binderItems: BinderItem[] = useMemo(() => {
    if (tab === 'chibis') {
      return [...CHIBI_CATALOG]
        .sort((a, b) => {
          const aOwned = save.owned[a.id] ? 1 : 0;
          const bOwned = save.owned[b.id] ? 1 : 0;
          if (bOwned !== aOwned) return bOwned - aOwned;
          return b.rarity - a.rarity || a.name.localeCompare(b.name);
        })
        .filter((ch) => {
          if (filter === 'OWNED') return Boolean(save.owned[ch.id]);
          if (filter === 'HIGH') return ch.rarity >= 6;
          if (filter === 'STR' || filter === 'AGI' || filter === 'INT' || filter === 'MHP') {
            return ch.archetype === filter;
          }
          return true;
        })
        .map((ch) => ({ kind: 'chibi', id: ch.id }));
    }

    if (tab === 'gear') {
      return EQUIPMENT_CATALOG.filter((eq) => {
        if (filter === 'OWNED') return ownedGearDefIds.has(eq.id);
        if (filter !== 'ALL') return eq.slot === filter;
        return true;
      }).map((eq) => ({ kind: 'gear', id: eq.id }));
    }

    if (tab === 'skills') {
      const skills: BinderItem[] =
        filter === 'PASSIVE'
          ? []
          : SKILL_CATALOG.filter((sk) => {
              if (filter === 'OWNED') return Boolean(save.ownedSkills[sk.id]);
              if (
                filter === 'STR' ||
                filter === 'AGI' ||
                filter === 'INT' ||
                filter === 'MHP' ||
                filter === 'SKILL'
              ) {
                return sk.archetype === filter;
              }
              return true;
            }).map((sk) => ({ kind: 'skill', id: sk.id }));

      const passives: BinderItem[] =
        filter === 'OWNED' || filter === 'SKILL'
          ? []
          : PASSIVE_CATALOG.filter((ps) => {
              if (filter === 'STR' || filter === 'AGI' || filter === 'INT' || filter === 'MHP') {
                return ps.archetype === filter;
              }
              return true;
            }).map((ps) => ({ kind: 'passive', id: ps.id }));

      return [...skills, ...passives];
    }

    if (tab === 'relics') {
      return RELIC_CATALOG.filter((rl) => {
        if (filter === 'STANDARD') return !rl.bossOnly;
        if (filter === 'BOSS') return Boolean(rl.bossOnly);
        return true;
      }).map((rl) => ({ kind: 'relic', id: rl.id }));
    }

    if (tab === 'bestiary') {
      const bosses: BinderItem[] =
        filter === 'ELITE' ? [] : BOSS_PASSIVE_CATALOG.map((bp) => ({ kind: 'boss', id: bp.bossChibiId }));
      const elites: BinderItem[] =
        filter === 'BOSS' ? [] : ELITE_TRAIT_CATALOG.map((el) => ({ kind: 'elite', id: el.id }));
      return [...bosses, ...elites];
    }

    const events: BinderItem[] =
      filter === 'PACTS' || filter === 'RULES' ? [] : EVENT_CATALOG.map((ev) => ({ kind: 'event', id: ev.id }));
    const pacts: BinderItem[] =
      filter === 'EVENTS' || filter === 'RULES' ? [] : TOWER_PACT_CATALOG.map((pk) => ({ kind: 'pact', id: pk.id }));
    const rules: BinderItem[] =
      filter === 'EVENTS' || filter === 'PACTS'
        ? []
        : TOWER_ANOMALY_CATALOG.map((an) => ({ kind: 'anomaly', id: an.id }));
    return [...events, ...pacts, ...rules];
  }, [tab, filter, save.owned, save.ownedSkills, ownedGearDefIds]);

  const milestoneStatuses = useMemo(() => getCodexMilestoneStatuses(save), [save]);
  const activeMilestone = useMemo(() => {
    const claimable = milestoneStatuses.find((m) => m.claimable);
    if (claimable) return claimable;
    const cat = tab === 'gear' ? 'gear' : tab === 'skills' ? 'skills' : 'chibis';
    return (
      milestoneStatuses.find((m) => m.category === cat && !m.claimed) ??
      milestoneStatuses.find((m) => !m.claimed) ??
      null
    );
  }, [milestoneStatuses, tab]);

  if (!open) return null;

  const t = (text: BiText) => text[lang];
  const itemKey = (it: BinderItem) => `${it.kind}:${it.id}`;

  const activeIndex = Math.max(
    0,
    binderItems.findIndex((it) => itemKey(it) === selectedKey),
  );
  const activeItem: BinderItem | null = binderItems[activeIndex] ?? binderItems[0] ?? null;

  const stepActiveItem = (delta: -1 | 1) => {
    if (binderItems.length === 0) return;
    const nextIdx = (activeIndex + delta + binderItems.length) % binderItems.length;
    setSelectedKey(itemKey(binderItems[nextIdx]));
  };

  const handleSetLang = (next: ComboBookLang) => {
    setLocalLang(next);
    onChangeLang?.(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  const handleSelectTab = (next: CodexTab) => {
    setTab(next);
    setFilter('ALL');
    setSelectedKey(null);
  };

  const filterChips: { id: string; label: string; icon?: string }[] = (() => {
    switch (tab) {
      case 'chibis':
        return [
          { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
          { id: 'OWNED', label: lang === 'id' ? 'MILIK' : 'OWNED' },
          { id: 'STR', label: 'STR', icon: STAT_ICON_MAP.STR },
          { id: 'AGI', label: 'AGI', icon: STAT_ICON_MAP.AGI },
          { id: 'INT', label: 'INT', icon: STAT_ICON_MAP.INT },
          { id: 'MHP', label: 'MHP', icon: STAT_ICON_MAP.MHP },
          { id: 'HIGH', label: '★6-7', icon: ART_MANIFEST.uiKit.unitsStarApex },
        ];
      case 'gear':
        return [
          { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
          { id: 'OWNED', label: lang === 'id' ? 'MILIK' : 'OWNED' },
          ...EQUIPMENT_SLOTS_FILTER.map((sl) => ({ id: sl, label: EQUIPMENT_SLOT_META[sl].shortLabel })),
        ];
      case 'skills':
        return [
          { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
          { id: 'OWNED', label: lang === 'id' ? 'MILIK' : 'OWNED' },
          { id: 'STR', label: 'STR', icon: STAT_ICON_MAP.STR },
          { id: 'AGI', label: 'AGI', icon: STAT_ICON_MAP.AGI },
          { id: 'INT', label: 'INT', icon: STAT_ICON_MAP.INT },
          { id: 'MHP', label: 'MHP', icon: STAT_ICON_MAP.MHP },
          { id: 'SKILL', label: 'BLEND' },
          { id: 'PASSIVE', label: 'PASIF' },
        ];
      case 'relics':
        return [
          { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
          { id: 'STANDARD', label: lang === 'id' ? 'STANDAR' : 'STANDARD' },
          { id: 'BOSS', label: 'BOSS' },
        ];
      case 'bestiary':
        return [
          { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
          { id: 'BOSS', label: 'BOSS' },
          { id: 'ELITE', label: 'ELITE' },
        ];
      case 'tower':
        return [
          { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
          { id: 'EVENTS', label: 'EVENT' },
          { id: 'PACTS', label: 'PACT' },
          { id: 'RULES', label: 'RULE' },
        ];
    }
  })();

  const collectionBadge = (() => {
    switch (tab) {
      case 'chibis':
        return `${ownedChibiCount}/${CHIBI_CATALOG.length}`;
      case 'gear':
        return `${ownedGearCount}/${EQUIPMENT_CATALOG.length}`;
      case 'skills':
        return `${ownedSkillCount}/${SKILL_CATALOG.length}`;
      case 'relics':
        return `${RELIC_CATALOG.length} RELIK`;
      case 'bestiary':
        return `${BOSS_PASSIVE_CATALOG.length}B · ${ELITE_TRAIT_CATALOG.length}E`;
      case 'tower':
        return `${EVENT_CATALOG.length + TOWER_PACT_CATALOG.length + TOWER_ANOMALY_CATALOG.length} DATA`;
    }
  })();

  const renderShowcaseStage = () => {
    if (!activeItem) {
      return (
        <div className="p5-cutin-banner mx-2.5 mt-2 flex h-[156px] shrink-0 items-center justify-center p-3 text-center">
          <span className="ns-font-comic text-[13px] font-black text-[#f3e600] uppercase">
            {lang === 'id' ? 'TIDAK ADA ITEM DI FILTER INI' : 'NO ENTRIES IN THIS FILTER'}
          </span>
        </div>
      );
    }

    const indexLabel = `#${String(activeIndex + 1).padStart(2, '0')}/${String(binderItems.length).padStart(2, '0')}`;

    const stepperBar = (accentHex: string, tagLabel: string) => (
      <div className="relative z-20 flex items-center justify-between gap-1.5">
        <span
          className="p5-sticker-tag py-[2px]"
          style={{ backgroundColor: accentHex, color: accentHex === '#e6002e' || accentHex === '#a855f7' ? '#ffffff' : '#06070b' }}
        >
          <span className="ctr-font-mono skew-x-10 text-[7.5px] leading-none font-black tracking-wider uppercase">
            {indexLabel} // {tagLabel}
          </span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-expanded={showCodexDesc}
            aria-label="Toggle Description"
            onClick={() => setShowCodexDesc((v) => !v)}
            className={`ctr-font-mono flex h-5 w-6 items-center justify-center border text-[8.5px] font-black transition active:scale-90 ${
              showCodexDesc
                ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                : 'border-white/50 bg-[#06070b] text-[#00e5ff] hover:border-[#00e5ff]'
            }`}
          >
            i
          </button>
          <button
            type="button"
            aria-label="Previous Entry"
            onClick={() => stepActiveItem(-1)}
            className="ctr-font-mono flex h-5 w-6 items-center justify-center border border-white/75 bg-[#06070b] text-[9px] font-black text-white hover:border-[#f3e600] hover:text-[#f3e600] active:scale-90"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Next Entry"
            onClick={() => stepActiveItem(1)}
            className="ctr-font-mono flex h-5 w-6 items-center justify-center border border-white/75 bg-[#06070b] text-[9px] font-black text-white hover:border-[#f3e600] hover:text-[#f3e600] active:scale-90"
          >
            ▶
          </button>
        </div>
      </div>
    );

    if (activeItem.kind === 'chibi') {
      const ch = getChibiById(activeItem.id);
      const owned = save.owned[ch.id];
      const stars = (owned ? owned.stars : ch.rarity) as RarityTier;
      const star = getStarIcon(stars);
      const passive = getPassiveById(ch.passiveId);
      const sw = getSwitchAbilityById(ch.switchAbilityId);
      const traitMeta = TRAIT_SYNERGY_META[ch.trait];
      const statBars = [
        { k: 'HP', val: ch.baseStats.maxHp, max: 320, icon: STAT_ICON_MAP.MHP, color: '#fbbf24' },
        { k: 'STR', val: ch.baseStats.str, max: 46, icon: STAT_ICON_MAP.STR, color: '#ff1e5a' },
        { k: 'AGI', val: ch.baseStats.agi, max: 46, icon: STAT_ICON_MAP.AGI, color: '#22c55e' },
        { k: 'INT', val: ch.baseStats.int, max: 46, icon: STAT_ICON_MAP.INT, color: '#00e5ff' },
      ];

      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': traitMeta.color } as CSSProperties}
        >
          {stepperBar(traitMeta.color, traitMeta.name)}

          <div className="relative z-10 mt-1.5 flex items-center gap-2.5">
            {/* LEFT HERO PEDESTAL STAGE */}
            <div className="relative flex h-[112px] w-[104px] shrink-0 flex-col items-center justify-end pb-1">
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-1/2 z-0 w-[84px] -translate-x-1/2 object-contain opacity-45"
              />
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsPedestalRing)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/2 z-[1] w-[96px] -translate-x-1/2 object-contain opacity-95"
              />
              <img
                src={chibiPose === 'attack' ? chibiAttackUrl(ch.id) : chibiIdleUrl(ch.id)}
                alt={ch.name}
                className={`relative z-10 mb-[14px] h-[84px] w-[84px] object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.95)] ${
                  owned ? '' : 'brightness-90 saturate-75'
                }`}
              />
              <span
                className={`p5-stamp ctr-font-mono absolute top-0 left-0 z-20 px-1.5 py-[2px] text-[7px] leading-none font-black uppercase ${
                  owned ? 'bg-[#06070b] text-[#34d399]' : 'bg-[#1a050b] text-[#ff4d84]'
                }`}
              >
                {owned ? (lang === 'id' ? `MILIK ★${owned.stars}` : `OWNED ★${owned.stars}`) : 'LOCKED'}
              </span>
              <button
                type="button"
                onClick={() => setChibiPose((p) => (p === 'idle' ? 'attack' : 'idle'))}
                className={`ctr-font-mono absolute right-0 bottom-0.5 z-20 border px-1.5 py-[2px] text-[7px] leading-none font-black uppercase transition active:scale-90 ${
                  chibiPose === 'attack'
                    ? 'border-[#06070b] bg-[#ff1e5a] text-white'
                    : 'border-white/50 bg-[#06070b]/90 text-[#00e5ff] hover:border-[#f3e600]'
                }`}
              >
                {chibiPose === 'attack' ? 'ATK' : 'IDLE'}
              </button>
            </div>

            {/* RIGHT DOSSIER READOUT */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1">
                  <img src={artUrl(STAT_ICON_MAP[ch.archetype])} alt={ch.archetype} className="h-3.5 w-3.5 shrink-0 object-contain" />
                  <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[15px] leading-none font-black text-white italic uppercase">
                    {ch.name}
                  </h2>
                </div>
                <span className="flex shrink-0 items-center gap-0.5 bg-black/80 px-1.5 py-0.5">
                  <img src={artUrl(star.src)} alt="" className="h-3 w-3 object-contain" />
                  <span className={`ctr-font-mono text-[8.5px] leading-none font-black ${star.textClass}`}>
                    {stars}
                  </span>
                </span>
              </div>

              {/* Mini Toggle: STATS vs KIT */}
              <div className="mt-1.5 flex items-center gap-1">
                {(['stats', 'kit'] as const).map((mode) => {
                  const active = chibiStageMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setChibiStageMode(mode)}
                      className={`ctr-font-mono h-5 -skew-x-10 border px-2 text-[7.5px] leading-none font-black uppercase transition ${
                        active
                          ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                          : 'border-white/35 bg-black/70 text-slate-200 hover:border-white'
                      }`}
                    >
                      <span className="inline-block skew-x-10">
                        {mode === 'stats' ? 'STATS' : lang === 'id' ? 'SKILL & PASIF' : 'KIT & PASSIVE'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {chibiStageMode === 'stats' ? (
                <div className="mt-1.5 space-y-1 bg-black/65 p-1.5 border border-white/20">
                  {statBars.map((sb) => (
                    <div key={sb.k} className="flex items-center gap-1.5">
                      <img src={artUrl(sb.icon)} alt={sb.k} className="h-3 w-3 shrink-0 object-contain" />
                      <span className="ctr-font-mono w-6 shrink-0 text-[7.5px] font-black text-slate-200">{sb.k}</span>
                      <div className="h-1.5 flex-1 overflow-hidden bg-white/15">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.min(100, Math.round((sb.val / sb.max) * 100))}%`,
                            backgroundColor: sb.color,
                          }}
                        />
                      </div>
                      <span className="ctr-font-mono w-7 shrink-0 text-right text-[7.5px] font-black text-white">
                        {sb.val}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-1.5 space-y-1">
                  <div className="border border-[#00e5ff]/50 bg-black/75 px-1.5 py-1 text-[8px] leading-tight text-slate-100">
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="ctr-font-mono font-black text-[#00e5ff]">PASSIVE · {passive.name}</span>
                    </div>
                    <PassiveTagPills passive={passive} maxItems={2} />
                    {showCodexDesc && <div className="mt-1 text-slate-200">{passive.description}</div>}
                  </div>
                  <div className="border border-[#f3e600]/50 bg-black/75 px-1.5 py-1 text-[8px] leading-tight text-amber-50">
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="ctr-font-mono font-black text-[#f3e600]">SWAP · {sw.name}</span>
                    </div>
                    <AbilityEffectPills effects={sw.effects} compact />
                    {showCodexDesc && <div className="mt-1 text-amber-100">{sw.description}</div>}
                  </div>
                  <div className="flex items-center gap-1">
                    {ch.starterAbilityIds.map((sid) => {
                      const sk = getSkillById(sid);
                      return (
                        <div
                          key={sid}
                          title={sk.name}
                          className="flex min-w-0 flex-1 items-center gap-1 border border-white/30 bg-[#0b0e16] px-1 py-0.5"
                        >
                          <SkillIcon skillId={sk.id} className="h-4 w-4 shrink-0 object-contain" />
                          <span className="truncate text-[7px] font-bold text-white">{sk.name}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'gear') {
      const eq = getEquipmentById(activeItem.id);
      const count = ownedGearCounts.get(eq.id) ?? 0;
      const slotMeta = EQUIPMENT_SLOT_META[eq.slot];
      const traitMeta = TRAIT_SYNERGY_META[eq.setTrait];
      const star = getStarIcon(eq.rarity);
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': traitMeta.color } as CSSProperties}
        >
          {stepperBar(traitMeta.color, `${slotMeta.label} · ${traitMeta.name}`)}
          <div className="relative z-10 mt-2 flex items-center gap-2.5">
            <div className="relative flex h-[78px] w-[82px] shrink-0 items-center justify-center">
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              <EquipmentIcon defId={eq.id} className="relative z-10 h-11 w-11 object-contain drop-shadow-[0_4px_6px_#000]" />
              {count > 0 && (
                <span className="ctr-font-mono absolute -bottom-1 right-0 z-20 border border-black bg-[#34d399] px-1.5 py-[1px] text-[7.5px] font-black text-black">
                  ×{count}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14.5px] leading-none font-black text-white italic uppercase">
                  {eq.name}
                </h2>
                <span className="flex shrink-0 items-center gap-0.5 bg-black/80 px-1.5 py-0.5">
                  <img src={artUrl(star.src)} alt="" className="h-3 w-3 object-contain" />
                  <span className={`ctr-font-mono text-[8px] font-black ${star.textClass}`}>{eq.rarity}</span>
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {Object.entries(eq.baseStats).map(([st, val]) => (
                  <span key={st} className="ctr-font-mono border border-emerald-400/45 bg-black/80 px-1.5 py-0.5 text-[7.5px] font-black text-emerald-300">
                    +{val} {st.toUpperCase()}
                  </span>
                ))}
                {eq.pctStats &&
                  Object.entries(eq.pctStats).map(([st, val]) => (
                    <span key={`p-${st}`} className="ctr-font-mono border border-[#f3e600]/60 bg-black/80 px-1.5 py-0.5 text-[7.5px] font-black text-[#f3e600]">
                      +{val}% {st.toUpperCase()}
                    </span>
                  ))}
              </div>
              {showCodexDesc && (
                <p className="mt-1.5 bg-black/65 px-1.5 py-1 text-[8.5px] leading-snug text-slate-100">
                  {eq.description}
                </p>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'skill') {
      const sk = getSkillById(activeItem.id);
      const owned = save.ownedSkills[sk.id];
      const star = getStarIcon(sk.rarity);
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': '#ff1e5a' } as CSSProperties}
        >
          {stepperBar('#f3e600', `${sk.archetype} · ${sk.consumeAllAp ? 'ALL AP' : `${sk.apCost} AP`}`)}
          <div className="relative z-10 mt-2 flex items-center gap-2.5">
            <div className="relative flex h-[78px] w-[82px] shrink-0 items-center justify-center">
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              <SkillIcon skillId={sk.id} className="relative z-10 h-11 w-11 object-contain drop-shadow-[0_4px_6px_#000]" />
              <span className="ctr-font-mono absolute -bottom-1 left-0 z-20 border border-black bg-[#f3e600] px-1.5 py-[1px] text-[7.5px] font-black text-black">
                CD {sk.cooldown}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14.5px] leading-none font-black text-white italic uppercase">
                  {sk.name}
                </h2>
                <span className="flex shrink-0 items-center gap-0.5 bg-black/80 px-1.5 py-0.5">
                  <img src={artUrl(star.src)} alt="" className="h-3 w-3 object-contain" />
                  <span className={`ctr-font-mono text-[8px] font-black ${star.textClass}`}>{sk.rarity}</span>
                </span>
              </div>
              <div className="ctr-font-mono mt-1 flex flex-wrap gap-1 text-[7.5px] font-black uppercase">
                <span className="border border-amber-400/50 bg-black/80 px-1.5 py-0.5 text-amber-300">
                  +{sk.comboGain ?? 1} COMBO
                </span>
                {sk.comboBlend && (
                  <span className="border border-violet-400/60 bg-violet-500/25 px-1.5 py-0.5 text-violet-200">
                    COMBO BLEND
                  </span>
                )}
                {owned && (
                  <span className="border border-emerald-400/60 bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                    LV.{owned.level}
                  </span>
                )}
              </div>
              <div className="mt-1.5">
                <AbilityEffectPills effects={sk.effects} />
              </div>
              {showCodexDesc && (
                <p className="mt-1.5 bg-black/70 px-1.5 py-1 text-[8.5px] leading-snug text-slate-100">
                  {sk.description}
                </p>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'passive') {
      const ps = getPassiveById(activeItem.id);
      const traitMeta = TRAIT_SYNERGY_META[ps.trait];
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': traitMeta.color } as CSSProperties}
        >
          {stepperBar(traitMeta.color, `${ps.trait} · ${ps.category ?? 'PASSIVE'}`)}
          <div className="relative z-10 mt-2 flex items-center gap-2.5">
            <div className="relative flex h-[74px] w-[78px] shrink-0 items-center justify-center">
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              <img
                src={artUrl(ps.archetype ? STAT_ICON_MAP[ps.archetype] : ART_MANIFEST.uiKit.iconSkills)}
                alt=""
                className="relative z-10 h-10 w-10 object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14.5px] leading-none font-black text-[#00e5ff] italic uppercase">
                {ps.name}
              </h2>
              <div className="mt-1.5">
                <PassiveTagPills passive={ps} />
              </div>
              {showCodexDesc && (
                <p className="mt-1.5 bg-black/75 px-2 py-1.5 text-[8.5px] leading-snug text-slate-100">
                  {ps.description}
                </p>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'relic') {
      const rl = getRelicById(activeItem.id);
      const star = getStarIcon(rl.rarity);
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': '#34d399' } as CSSProperties}
        >
          {stepperBar('#34d399', rl.bossOnly ? 'BOSS RELIC' : 'TOWER ARTIFACT')}
          <div className="relative z-10 mt-2 flex items-center gap-2.5">
            <div className="relative flex h-[78px] w-[82px] shrink-0 items-center justify-center">
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-50"
              />
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              <RelicIcon relicId={rl.id} className="relative z-10 h-11 w-11 object-contain drop-shadow-[0_4px_6px_#000]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14.5px] leading-none font-black text-[#34d399] italic uppercase">
                  {rl.name}
                </h2>
                <span className="flex shrink-0 items-center gap-0.5 bg-black/80 px-1.5 py-0.5">
                  <img src={artUrl(star.src)} alt="" className="h-3 w-3 object-contain" />
                  <span className={`ctr-font-mono text-[8px] font-black ${star.textClass}`}>{rl.rarity}</span>
                </span>
              </div>
              <div className="mt-1.5">
                <RelicEffectPill relic={rl} />
              </div>
              {showCodexDesc && (
                <p className="mt-1.5 bg-black/75 px-2 py-1.5 text-[9px] leading-snug text-emerald-50">
                  {rl.description}
                </p>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'boss') {
      const bossIdx = BOSS_PASSIVE_CATALOG.findIndex((b) => b.bossChibiId === activeItem.id);
      const bp = BOSS_PASSIVE_CATALOG[bossIdx] ?? BOSS_PASSIVE_CATALOG[0];
      const ch = getChibiById(bp.bossChibiId);
      const locale = BOSS_PASSIVE_ID_LOCALE[bp.id];
      const desc = lang === 'id' && locale ? locale.description : bp.description;
      const counter = lang === 'id' && locale ? locale.counterplay : bp.counterplay;
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': bp.accentHex } as CSSProperties}
        >
          {stepperBar('#e6002e', `WANTED // B${(bossIdx + 1) * 10}F`)}
          <div className="relative z-10 mt-1.5 flex items-center gap-2.5">
            <div className="relative flex h-[98px] w-[90px] shrink-0 flex-col items-center justify-end pb-1">
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsPedestalRing)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/2 z-0 w-[86px] -translate-x-1/2 object-contain"
              />
              <img
                src={chibiPose === 'attack' ? chibiAttackUrl(ch.id) : chibiIdleUrl(ch.id)}
                alt={ch.name}
                className="relative z-10 mb-[12px] h-[78px] w-[78px] object-contain drop-shadow-[0_6px_8px_#000]"
              />
              <button
                type="button"
                onClick={() => setChibiPose((p) => (p === 'idle' ? 'attack' : 'idle'))}
                className={`ctr-font-mono absolute right-0 bottom-0.5 z-20 border px-1.5 py-[2px] text-[7px] leading-none font-black uppercase transition active:scale-90 ${
                  chibiPose === 'attack'
                    ? 'border-[#06070b] bg-[#ff1e5a] text-white'
                    : 'border-white/50 bg-[#06070b]/90 text-[#00e5ff] hover:border-[#f3e600]'
                }`}
              >
                {chibiPose === 'attack' ? 'ATK' : 'IDLE'}
              </button>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14px] leading-none font-black text-white italic uppercase">
                  {ch.name}
                </h2>
              </div>
              <span className="p5-stamp ctr-font-mono bg-[#06070b] px-1.5 py-[2px] text-[7px] leading-none font-black uppercase" style={{ color: bp.accentHex }}>
                {bp.name} · {bp.counterTag}
              </span>
              <p className="line-clamp-2 bg-black/75 px-1.5 py-1 text-[8px] leading-snug text-slate-100">{desc}</p>
              <p className="line-clamp-2 border border-emerald-400/50 bg-[#071811] px-1.5 py-1 text-[8px] leading-snug text-emerald-100">
                <span className="ctr-font-mono font-black text-[#34d399]">COUNTER: </span>
                {counter}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'elite') {
      const el = getEliteTraitById(activeItem.id as never);
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': el.accentHex } as CSSProperties}
        >
          {stepperBar(el.accentHex, 'ELITE TRAIT')}
          <div className="relative z-10 mt-2 flex items-center gap-2.5">
            <img
              src={artUrl(ART_MANIFEST.rooms.elite)}
              alt=""
              className="h-14 w-14 shrink-0 border-2 border-white/60 bg-black p-1 object-contain"
            />
            <div className="min-w-0 flex-1">
              <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14.5px] leading-none font-black italic uppercase" style={{ color: el.accentHex }}>
                {el.name}
              </h2>
              <p className="mt-1.5 bg-black/75 px-2 py-1.5 text-[9px] leading-snug text-slate-100">{el.shortDesc}</p>
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'event') {
      const ev = getEventById(activeItem.id);
      const tier = getEventSignalTier(ev.id);
      const st = SIGNAL_STYLES[tier];
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': st.accent } as CSSProperties}
        >
          {stepperBar(st.accent, `${st.label} SIGNAL`)}
          <div className="relative z-10 mt-1.5">
            <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14px] leading-none font-black text-[#f3e600] italic uppercase">
              {ev.title}
            </h2>
            <p className="mt-1 line-clamp-2 text-[8.5px] leading-snug text-slate-100">{ev.prompt}</p>
            <div className="mt-1.5 grid grid-cols-1 gap-1">
              {ev.options.slice(0, 2).map((opt, idx) => (
                <div key={idx} className="truncate border border-white/25 bg-black/75 px-1.5 py-0.5 text-[8px] text-slate-200">
                  <span className="ctr-font-mono font-black text-[#00e5ff]">{opt.label}: </span>
                  {opt.description}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'pact') {
      const pk = getTowerPactById(activeItem.id as never);
      return (
        <div
          className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
          style={{ '--p5-accent': pk.accentHex } as CSSProperties}
        >
          {stepperBar('#ff1e5a', `TOWER PACT · +${pk.lootBonusPct}% LOOT`)}
          <div className="relative z-10 mt-2 flex items-center gap-2.5">
            <div className="relative flex h-[70px] w-[74px] shrink-0 items-center justify-center">
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              <ModifierIcon modifierKey={stripModifierKey(pk.icon)} className="relative z-10 h-10 w-10 object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14.5px] leading-none font-black italic uppercase" style={{ color: pk.accentHex }}>
                {pk.name}
              </h2>
              <p className="mt-1.5 bg-black/75 px-2 py-1.5 text-[9px] leading-snug text-slate-100">{pk.shortDesc}</p>
            </div>
          </div>
        </div>
      );
    }

    const an = TOWER_ANOMALY_CATALOG.find((a) => a.id === activeItem.id);
    if (!an) return null;
    return (
      <div
        className="p5-cutin-banner mx-2.5 mt-2 shrink-0 px-2.5 py-2"
        style={{ '--p5-accent': an.accentHex } as CSSProperties}
      >
        {stepperBar(an.accentHex, `${an.tier.toUpperCase()} RULE · ${an.badge}`)}
        <div className="relative z-10 mt-2 flex items-center gap-2.5">
          <div className="relative flex h-[70px] w-[74px] shrink-0 items-center justify-center">
            <img
              src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
            <ModifierIcon modifierKey={stripModifierKey(an.icon)} className="relative z-10 h-10 w-10 object-contain" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 text-[8px] leading-snug">
            <h2 className="ns-font-comic ns-text-stroke-sm truncate text-[14px] leading-none font-black italic uppercase" style={{ color: an.accentHex }}>
              {an.name}
            </h2>
            <div className="line-clamp-1 bg-black/75 px-1.5 py-0.5 text-rose-200">
              <span className="ctr-font-mono font-black text-[#ff4d6d]">HAZARD: </span>
              {an.hazardText}
            </div>
            <div className="line-clamp-1 bg-black/75 px-1.5 py-0.5 text-emerald-200">
              <span className="ctr-font-mono font-black text-[#34d399]">BOON: </span>
              {an.boonText}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderBinderTile = (item: BinderItem) => {
    const key = itemKey(item);
    const isSelected = activeItem !== null && itemKey(activeItem) === key;

    if (item.kind === 'chibi') {
      const ch = getChibiById(item.id);
      const owned = save.owned[ch.id];
      const stars = (owned ? owned.stars : ch.rarity) as RarityTier;
      const star = getStarIcon(stars);
      const theme = getChibiCardTheme(ch.rarity, ch.trait);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`zzz-poster-card group relative flex h-[106px] flex-col items-center justify-between overflow-hidden p-1 ${
            isSelected
              ? '!border-[#f3e600] ring-2 ring-[#f3e600]/75'
              : owned
                ? 'hover:!border-[#00e5ff]'
                : 'opacity-70 hover:opacity-100'
          }`}
          style={{ background: theme.innerBg }}
        >
          <div className="relative z-10 flex w-full items-center justify-between px-0.5">
            <span className="flex items-center gap-0.5 bg-black/85 px-1 py-[1px]">
              <img src={artUrl(star.src)} alt="" className="h-2.5 w-2.5 object-contain" />
              <span className={`ctr-font-mono text-[7.5px] leading-none font-black ${star.textClass}`}>
                {stars}
              </span>
            </span>
            <img
              src={artUrl(STAT_ICON_MAP[ch.archetype])}
              alt={ch.archetype}
              className="h-3.5 w-3.5 object-contain drop-shadow-[0_1px_2px_#000]"
            />
          </div>

          <img
            src={chibiIdleUrl(ch.id)}
            alt={ch.name}
            className={`relative z-10 h-[58px] w-[58px] object-contain drop-shadow-[0_4px_5px_#000] transition-transform duration-150 group-hover:scale-105 ${
              owned ? '' : 'grayscale brightness-75'
            }`}
          />

          <div
            className="relative z-20 flex h-[20px] w-full items-center justify-center bg-[#070709] px-1"
            style={{ borderTop: `2px solid ${isSelected ? '#f3e600' : owned ? '#00e5ff' : 'rgba(255,255,255,0.35)'}` }}
          >
            <span className="line-clamp-1 text-[7.5px] leading-none font-extrabold text-white uppercase">
              {ch.name}
            </span>
          </div>
        </button>
      );
    }

    if (item.kind === 'gear') {
      const eq = getEquipmentById(item.id);
      const count = ownedGearCounts.get(eq.id) ?? 0;
      const star = getStarIcon(eq.rarity);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`relative flex h-[84px] flex-col items-center justify-center p-1 transition hover:brightness-115 active:scale-95 ${
            count === 0 ? 'opacity-65 hover:opacity-100' : ''
          }`}
          style={
            isSelected
              ? { filter: 'drop-shadow(0 0 8px rgba(243,230,0,0.9))' }
              : { filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.85))' }
          }
        >
          <img
            src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
          <span className="ctr-font-mono absolute top-0.5 left-1 z-20 flex items-center gap-0.5 bg-black/90 px-1 py-[1px] text-[7px] font-black">
            <img src={artUrl(star.src)} alt="" className="h-2 w-2 object-contain" />
            <span className={star.textClass}>{eq.rarity}</span>
          </span>
          <EquipmentIcon defId={eq.id} className="relative z-10 h-10 w-10 object-contain" />
          <span className="ctr-font-mono absolute -bottom-0.5 left-1/2 z-20 -translate-x-1/2 border border-white/40 bg-[#06070b] px-1.5 py-[1px] text-[6.5px] leading-none font-black text-[#00e5ff] uppercase">
            {count > 0 ? `${EQUIPMENT_SLOT_META[eq.slot].shortLabel} ×${count}` : EQUIPMENT_SLOT_META[eq.slot].shortLabel}
          </span>
        </button>
      );
    }

    if (item.kind === 'skill') {
      const sk = getSkillById(item.id);
      const owned = save.ownedSkills[sk.id];
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`shb-skill-card relative flex h-[86px] flex-col items-center justify-between p-1.5 text-center ${
            isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/75' : owned ? '' : 'opacity-70 hover:opacity-100'
          }`}
        >
          <span className="ctr-font-mono absolute top-0 left-0 bg-[#f3e600] px-1 py-[1px] text-[7px] leading-none font-black text-[#06070b]">
            {sk.consumeAllAp ? 'ALL' : `${sk.apCost}AP`}
          </span>
          {owned && (
            <span className="ctr-font-mono absolute top-0 right-0 bg-[#0b2a1e] px-1 py-[1px] text-[6.5px] leading-none font-black text-[#34d399]">
              L{owned.level}
            </span>
          )}
          <div className="mt-2 flex h-10 w-10 items-center justify-center">
            <SkillIcon skillId={sk.id} className="h-9 w-9 object-contain drop-shadow-[0_3px_4px_#000]" />
          </div>
          <span className="line-clamp-1 w-full text-[7.5px] leading-none font-extrabold text-white uppercase">
            {sk.name}
          </span>
        </button>
      );
    }

    if (item.kind === 'passive') {
      const ps = getPassiveById(item.id);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`shb-skill-card relative flex h-[86px] flex-col items-center justify-between p-1.5 text-center ${
            isSelected ? '!border-[#00e5ff] ring-2 ring-[#00e5ff]/75' : ''
          }`}
        >
          <span className="ctr-font-mono absolute top-0 left-0 bg-[#00e5ff] px-1 py-[1px] text-[6.5px] leading-none font-black text-[#06070b] uppercase">
            PASIF
          </span>
          <div className="mt-2 flex h-10 w-10 items-center justify-center">
            <img
              src={artUrl(ps.archetype ? STAT_ICON_MAP[ps.archetype] : ART_MANIFEST.uiKit.iconSkills)}
              alt=""
              className="h-8 w-8 object-contain"
            />
          </div>
          <span className="line-clamp-1 w-full text-[7.5px] leading-none font-extrabold text-[#00e5ff] uppercase">
            {ps.name}
          </span>
        </button>
      );
    }

    if (item.kind === 'relic') {
      const rl = getRelicById(item.id);
      const star = getStarIcon(rl.rarity);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className="relative flex h-[84px] flex-col items-center justify-center p-1 transition hover:brightness-115 active:scale-95"
          style={
            isSelected
              ? { filter: 'drop-shadow(0 0 8px rgba(52,211,153,0.95))' }
              : { filter: 'drop-shadow(0 3px 5px rgba(0,0,0,0.85))' }
          }
        >
          <img
            src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
          <span className="ctr-font-mono absolute top-0.5 left-1 z-20 flex items-center gap-0.5 bg-black/90 px-1 py-[1px] text-[7px] font-black">
            <img src={artUrl(star.src)} alt="" className="h-2 w-2 object-contain" />
            <span className={star.textClass}>{rl.rarity}</span>
          </span>
          <RelicIcon relicId={rl.id} className="relative z-10 h-10 w-10 object-contain" />
          <span className="ctr-font-mono absolute -bottom-0.5 left-1/2 z-20 max-w-[92%] -translate-x-1/2 truncate border border-[#34d399]/60 bg-[#06070b] px-1 py-[1px] text-[6.5px] leading-none font-black text-[#34d399] uppercase">
            {rl.bossOnly ? 'BOSS' : rl.name.split(' ')[0]}
          </span>
        </button>
      );
    }

    if (item.kind === 'boss') {
      const bossIdx = BOSS_PASSIVE_CATALOG.findIndex((b) => b.bossChibiId === item.id);
      const bp = BOSS_PASSIVE_CATALOG[bossIdx] ?? BOSS_PASSIVE_CATALOG[0];
      const ch = getChibiById(bp.bossChibiId);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`p5-cutin-banner flex h-[96px] flex-col items-center justify-between p-1 text-center ${
            isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/80' : 'hover:!border-[#f3e600]'
          }`}
          style={{ '--p5-accent': bp.accentHex } as CSSProperties}
        >
          <span className="ctr-font-mono relative z-10 self-start bg-[#e6002e] px-1 py-[1px] text-[7px] leading-none font-black text-white">
            B{(bossIdx + 1) * 10}F
          </span>
          <img
            src={chibiIdleUrl(ch.id)}
            alt={ch.name}
            className="relative z-10 h-[56px] w-[56px] object-contain drop-shadow-[0_3px_5px_#000]"
          />
          <span className="relative z-10 line-clamp-1 w-full bg-black/85 px-1 py-[2px] text-[7px] leading-none font-extrabold text-[#f3e600] uppercase">
            {ch.name}
          </span>
        </button>
      );
    }

    if (item.kind === 'elite') {
      const el = getEliteTraitById(item.id as never);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`shb-skill-card flex h-[96px] flex-col items-center justify-between p-1.5 text-center ${
            isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/80' : ''
          }`}
        >
          <span className="ctr-font-mono self-start bg-[#fb7185] px-1 py-[1px] text-[6.5px] leading-none font-black text-black">
            ELITE
          </span>
          <img src={artUrl(ART_MANIFEST.rooms.elite)} alt="" className="h-10 w-10 object-contain" />
          <span className="line-clamp-1 w-full text-[7.5px] leading-none font-extrabold uppercase" style={{ color: el.accentHex }}>
            {el.name}
          </span>
        </button>
      );
    }

    if (item.kind === 'event') {
      const ev = getEventById(item.id);
      const tier = getEventSignalTier(ev.id);
      const st = SIGNAL_STYLES[tier];
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`shb-skill-card flex h-[86px] flex-col items-center justify-between p-1.5 text-center ${
            isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/80' : ''
          }`}
        >
          <span className={`ctr-font-mono self-start px-1 py-[1px] text-[6.5px] leading-none font-black ${st.badgeBg} ${st.badgeText}`}>
            {st.label}
          </span>
          <img src={artUrl(ART_MANIFEST.rooms.event)} alt="" className="h-9 w-9 object-contain" />
          <span className="line-clamp-1 w-full text-[7.5px] leading-none font-extrabold text-white uppercase">
            {ev.title}
          </span>
        </button>
      );
    }

    if (item.kind === 'pact') {
      const pk = getTowerPactById(item.id as never);
      return (
        <button
          key={key}
          type="button"
          onClick={() => setSelectedKey(key)}
          className={`shb-skill-card flex h-[86px] flex-col items-center justify-between p-1.5 text-center ${
            isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/80' : ''
          }`}
        >
          <span className="ctr-font-mono self-start bg-[#ff1e5a] px-1 py-[1px] text-[6.5px] leading-none font-black text-white">
            +{pk.lootBonusPct}%
          </span>
          <ModifierIcon modifierKey={stripModifierKey(pk.icon)} className="h-9 w-9 object-contain" />
          <span className="line-clamp-1 w-full text-[7.5px] leading-none font-extrabold uppercase" style={{ color: pk.accentHex }}>
            {pk.name}
          </span>
        </button>
      );
    }

    const an = TOWER_ANOMALY_CATALOG.find((a) => a.id === item.id);
    if (!an) return null;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setSelectedKey(key)}
        className={`shb-skill-card flex h-[86px] flex-col items-center justify-between p-1.5 text-center ${
          isSelected ? '!border-[#f3e600] ring-2 ring-[#f3e600]/80' : ''
        }`}
      >
        <span className="ctr-font-mono self-start bg-black/90 px-1 py-[1px] text-[6.5px] leading-none font-black text-[#f3e600] uppercase">
          {an.tier}
        </span>
        <ModifierIcon modifierKey={stripModifierKey(an.icon)} className="h-9 w-9 object-contain" />
        <span className="line-clamp-1 w-full text-[7.5px] leading-none font-extrabold uppercase" style={{ color: an.accentHex }}>
          {an.name}
        </span>
      </button>
    );
  };

  const gridColsClass = tab === 'gear' || tab === 'relics' ? 'grid-cols-4 gap-1.5' : 'grid-cols-3 gap-1.5';

  return (
    <ModalBackdrop
      onClose={onClose}
      zClass="z-50"
      paddingClass="p-2.5"
      ariaLabelledBy="codex-modal-title"
      dialogId="codex-modal"
      dialogClassName="p5-zine-shell nt-modal-in ctr-loadout-dialog flex w-full max-w-[420px] desktop:max-w-[820px] flex-col overflow-hidden text-white"
    >
      {/* PERSONA 5 ROYAL × SHIBUYA ZINE HEADER */}
      <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-2.5 py-2">
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center border-2 border-[#06070b] bg-[#00e5ff] shadow-[2.5px_2.5px_0_#06070b]">
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerBtnCodex)}
              alt=""
              aria-hidden="true"
              className="h-7 w-7 object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1
              id="codex-modal-title"
              aria-label="TOWER CODEX"
              className="ns-font-comic flex items-center gap-0.5 text-[16px] leading-none font-black tracking-[0.03em] text-white italic uppercase"
            >
              <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#00e5ff]">T</span>
              <span className="ns-text-stroke-sm">OWER</span>
              <span className="p5-ransom-tile ml-1 rotate-2 bg-[#f3e600] text-[#06070b]">C</span>
              <span className="ns-text-stroke-sm">ODEX</span>
            </h1>
            <div className="ctr-font-mono mt-0.5 truncate text-[7px] leading-none font-black tracking-[0.12em] text-[#f3e600] uppercase">
              VELVET ARCHIVE // {collectionBadge}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <div role="group" aria-label="Codex Language" className="flex items-center gap-1">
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
            aria-label="Close Codex"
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

      {/* 2x3 ZINE BOOKMARK TABS WITH GAME ICONS */}
      <div
        role="tablist"
        aria-label="Codex Categories"
        className="grid shrink-0 grid-cols-3 gap-1.5 border-b-2 border-white/25 bg-[#07070c]/95 px-2.5 py-2"
      >
        {CODEX_TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectTab(item.id)}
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
                <img
                  src={artUrl(item.iconRelPath)}
                  alt=""
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 object-contain"
                />
                <span className="ns-font-comic text-[9.5px] leading-none font-black tracking-[0.04em] italic uppercase">
                  {t(item.label)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* CODEX MILESTONE REWARD BAR */}
      {activeMilestone && (
        <div className="mx-2.5 mt-1.5 flex shrink-0 items-center justify-between gap-2 border border-white/25 bg-[#0a0d16] px-2.5 py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <img
              src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
              alt=""
              className="h-3.5 w-3.5 shrink-0 object-contain"
            />
            <span className="ctr-font-mono truncate text-[8px] font-black text-slate-200 uppercase">
              {activeMilestone.category === 'chibis'
                ? 'CHIBIS'
                : activeMilestone.category === 'gear'
                  ? 'PARTS'
                  : 'SKILLS'}{' '}
              {Math.min(activeMilestone.current, activeMilestone.threshold)}/{activeMilestone.threshold}
            </span>
          </div>
          {activeMilestone.claimable && onClaimMilestone ? (
            <button
              type="button"
              onClick={() => onClaimMilestone(activeMilestone.id)}
              className="ctr-font-mono shrink-0 -skew-x-10 border border-black bg-[#f3e600] px-2 py-0.5 text-[8px] leading-none font-black text-[#06070b] shadow-[2px_2px_0_#e6002e] active:scale-95"
            >
              <span className="inline-block skew-x-10">CLAIM +{activeMilestone.gemReward} GEMS</span>
            </button>
          ) : (
            <span className="ctr-font-mono shrink-0 text-[8px] font-black text-[#00e5ff]">
              +{activeMilestone.gemReward} GEMS
            </span>
          )}
        </div>
      )}

      {/* ALWAYS-LIVE HERO SHOWCASE STAGE */}
      {renderShowcaseStage()}

      {/* HAZARD TAPE DIVIDER */}
      <div aria-hidden="true" className="zzz-hazard-trim mt-2 shrink-0" />

      {/* ZZZ SKEWED GAME FILTER CHIPS */}
      <div className="ctr-scroll-region flex shrink-0 items-center gap-1 overflow-x-auto bg-[#080a10] px-2.5 py-1.5">
        {filterChips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setFilter(chip.id);
                setSelectedKey(null);
              }}
              className={`zzz-filter-chip h-[22px] shrink-0 px-2 active:scale-95 ${
                active ? 'zzz-filter-chip-active' : 'hover:border-white/75'
              }`}
            >
              <span className="ctr-font-mono flex items-center gap-1 text-[7.5px] leading-none font-black uppercase">
                {chip.icon && <img src={artUrl(chip.icon)} alt="" className="h-2.5 w-2.5 object-contain" />}
                <span>{chip.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* VISUAL CARD BINDER SHELF (ZERO WEB LIST TEXT WALLS) */}
      <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto bg-[#05070c] px-2.5 py-2">
        <div className={`grid ${gridColsClass} pb-1`}>{binderItems.map(renderBinderTile)}</div>
      </div>
    </ModalBackdrop>
  );
}
