import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import {
  computeCombatEventSchedule,
  getActivePassives,
  getActiveSingularityLaw,
  getBasicAttackPreview,
  getComboMilestoneThresholds,
  getComboPowerMultiplier,
  getEffectiveSkillApCost,
  getEffectiveSkillCooldown,
  getEnemyIntentPreview,
  getSkillCombatPreview,
  getSwitchShatterPreview,
} from '../../game/CombatEngine';
import type { CombatState, StatArchetype, StatusKind, StatusMap, TowerRunState } from '../../game/GameTypes';
import { type AppLang, tr } from '../../game/I18n';
import {
  type InputDeviceKind,
  type KeyBindingsMap,
  formatKeyCodeLabel,
} from '../../game/InputBindings';
import { SKILL_MOD_LABELS, getFleePreview } from '../../game/TowerRunEngine';
import { getBossPassiveById, getEliteTraitById } from '../../game/TowerSystemsCatalog';
import type { BattleUiState, GameController } from '../GameStore';
import { AbilityEffectPills } from '../components/EffectPills';
import { SkillIcon } from '../components/Icons';

const GuideModal = lazy(() =>
  import('../components/GuideModal').then((m) => ({ default: m.GuideModal })),
);
import { hasOpenModalDialog } from '../components/Modal';
import { LoadoutModal, RetreatConfirmModal, RunMenuModal, RunTopBar } from '../components/RunOverlays';
import {
  ShibuyaApPips,
  ShibuyaBoltIcon,
  ShibuyaCtaButton,
  ShibuyaDeck,
  ShibuyaEnemyBar,
  ShibuyaSpotlightSkillCard,
  ShibuyaSwapIcon,
} from '../components/ShibuyaUiKit';
import { SlantedButton, SlantedPlate } from '../components/SlantedPlate';

/** Short label + text tone per status. */
const STATUS_LABELS: Record<StatusKind, { text: string; tone: string }> = {
  strUp: { text: 'STR+', tone: 'text-rose-300' },
  agiUp: { text: 'AGI+', tone: 'text-amber-200' },
  intUp: { text: 'INT+', tone: 'text-violet-300' },
  regen: { text: 'REGEN', tone: 'text-emerald-300' },
  counter: { text: 'COUNTER', tone: 'text-amber-200' },
  chill: { text: 'CHILL', tone: 'text-cyan-200' },
  blind: { text: 'BLIND', tone: 'text-slate-300' },
  injury: { text: 'INJURY', tone: 'text-rose-300' },
  dizzy: { text: 'STUN', tone: 'text-amber-200' },
  protectPierced: { text: 'PIERCE', tone: 'text-orange-300' },
  bleed: { text: 'BLEED', tone: 'text-rose-300' },
  curse: { text: 'CURSE', tone: 'text-purple-300' },
  strVuln: { text: 'STR WEAK', tone: 'text-rose-300' },
  agiVuln: { text: 'AGI WEAK', tone: 'text-amber-200' },
  intVuln: { text: 'INT WEAK', tone: 'text-violet-300' },
  mhpVuln: { text: 'DEF WEAK', tone: 'text-sky-300' },
  strSigil: { text: 'STR', tone: 'text-rose-300' },
  agiSigil: { text: 'AGI', tone: 'text-amber-200' },
  intSigil: { text: 'INT', tone: 'text-violet-300' },
  mhpSigil: { text: 'MHP', tone: 'text-sky-300' },
  strAction: { text: 'STR BUFF', tone: 'text-rose-300' },
  agiAction: { text: 'AGI BUFF', tone: 'text-amber-200' },
  intAction: { text: 'INT BUFF', tone: 'text-violet-300' },
  mhpAction: { text: 'DEF BUFF', tone: 'text-sky-300' },
};

const STAT_HEX: Record<StatArchetype | 'SKILL', string> = {
  STR: '#ff1e6e',
  AGI: '#f3e600',
  INT: '#a78bfa',
  MHP: '#00e5ff',
  SKILL: '#c084fc',
};

const COMBO_MILESTONE_PLAIN: Record<StatArchetype, { minor: string; major: string }> = {
  STR: { minor: '+ATK', major: 'PIERCE' },
  AGI: { minor: '-1 CD', major: '-2 CD' },
  INT: { minor: '-1 CD', major: '+1 AP' },
  MHP: { minor: 'HEAL', major: 'CRUSH' },
};

function formatCompactSkillPreview(raw: string): string {
  return raw
    .replace(/\b(\d{4,})\b/g, (_, num: string) => {
      const n = Number(num);
      if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
      return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    })
    .replace(/\bPIERCE DMG\b/g, 'Pierce')
    .replace(/\bBARRAGE ×(\d+)\b/g, 'Barrage ×$1')
    .replace(/\bDETONATE ×(\d+) \(\+([^)]+) PIERCE\)/g, 'Detonate ×$1 (+$2)')
    .replace(/\bBURST ×(\d+) [A-Z]+ \(\+([^)]+) PIERCE\)/g, 'Burst ×$1 (+$2)')
    .replace(/\b2× ACT BUFFS\b/g, '2× Act Buff')
    .replace(/\b2× (STR|AGI|INT|MHP) ACT\b/g, '2× $1 Act')
    .replace(/\bTIME SKIP ×(\d+) \(EoT \+ DoT\)/g, 'Skip ×$1T')
    .replace(/\bOverheal→DMG\b/g, 'Overheal DMG')
    .replace(/\bGuard\b/g, 'Shield')
    .replace(/\bcounter\b/g, 'Counter')
    .replace(/\bstrUp\b/g, 'ATK+')
    .replace(/\bagiUp\b/g, 'AGI+')
    .replace(/\bintUp\b/g, 'INT+')
    .replace(/\bstrVuln\b/g, 'STR Weak')
    .replace(/\bagiVuln\b/g, 'AGI Weak')
    .replace(/\bintVuln\b/g, 'INT Weak')
    .replace(/\bmhpVuln\b/g, 'MHP Weak')
    .replace(/\bstrSigil\b/g, 'STR Mark')
    .replace(/\bagiSigil\b/g, 'AGI Mark')
    .replace(/\bintSigil\b/g, 'INT Mark')
    .replace(/\bmhpSigil\b/g, 'MHP Mark')
    .replace(/\bprotectPierced\b/g, 'Pierce')
    .replace(/\bCleanse (\d+)\b/g, 'Cleanse $1')
    .replace(/\bcurse\b/g, 'Curse')
    .replace(/\bbleed\b/g, 'Bleed')
    .replace(/\bchill\b/g, 'Chill')
    .replace(/\bblind\b/g, 'Blind')
    .replace(/\bdizzy\b/g, 'Dizzy')
    .replace(/\binjury\b/g, 'Injury')
    .replace(/\bregen\b/g, 'Regen');
}

/** Splits live skill preview into a clear headline metric + short live secondary tag (no prose sentences). */
function extractSpotlightCardText(
  rawSummary: string,
  archetypeLabel: string,
): { primary: string; effectLine: string } {
  const cleaned = formatCompactSkillPreview(rawSummary);
  const tokens = cleaned.split(' · ').filter(Boolean);
  const first = tokens[0] ?? '';
  const rest = tokens.slice(1).join(' · ');
  if (first) {
    return {
      primary: first.slice(0, 18),
      effectLine: rest || archetypeLabel,
    };
  }
  return {
    primary: 'SKILL',
    effectLine: archetypeLabel,
  };
}

function estimateChipWidth(label: string, countText: string, compact: boolean): number {
  const base = compact ? 30 : 34;
  const charPx = compact ? 5.6 : 6.1;
  return Math.ceil(base + (label.length + countText.length) * charPx);
}

/** Crisp geometric SVG Neo-Shibuya status chip row: width-budgeted so no badge ever clips or overflows. */
function StatusRow({
  statuses,
  compact = false,
  maxItems = 8,
  maxWidthPx,
  overflowOpen = false,
  onToggleOverflow,
}: {
  statuses: StatusMap;
  compact?: boolean;
  maxItems?: number;
  maxWidthPx?: number;
  overflowOpen?: boolean;
  onToggleOverflow?: () => void;
}) {
  const entries = (Object.entries(statuses) as [StatusKind, number | undefined][]).filter(([, v]) => (v ?? 0) > 0);
  if (entries.length === 0) return null;

  let visibleCount = Math.min(entries.length, maxItems);
  if (typeof maxWidthPx === 'number') {
    const gap = 4;
    const widths = entries.map(([k, v]) => {
      const meta = STATUS_LABELS[k] ?? { text: k, tone: 'text-slate-300' };
      return estimateChipWidth(meta.text, String(v ?? 0), compact);
    });
    const totalAll = widths.reduce((sum, w, idx) => sum + w + (idx > 0 ? gap : 0), 0);
    if (entries.length <= maxItems && totalAll <= maxWidthPx) {
      visibleCount = entries.length;
    } else {
      // Reserve space for the +N badge so it never clips past the right edge
      const overflowBadgeWidth = 38;
      const limit = Math.max(0, maxWidthPx - overflowBadgeWidth - gap);
      let used = 0;
      let count = 0;
      for (let i = 0; i < Math.min(entries.length, maxItems); i += 1) {
        const nextCost = widths[i] + (count > 0 ? gap : 0);
        if (used + nextCost > limit) break;
        used += nextCost;
        count += 1;
      }
      visibleCount = count;
    }
  }

  const visible = entries.slice(0, visibleCount);
  const overflow = entries.length - visible.length;

  return (
    <>
      {visible.map(([k, v]) => {
        const meta = STATUS_LABELS[k] ?? { text: k, tone: 'text-slate-300' };
        return (
          <SlantedPlate
            key={k}
            variant="status"
            aria-label={`${meta.text} ${v}`}
            className={`shrink-0 font-bold leading-none ${
              compact ? 'h-[20px] px-2 text-[9px]' : 'h-[21px] px-2.5 text-[9.5px]'
            }`}
          >
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <img
                src={artUrl(ART_MANIFEST.statuses[k])}
                className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} shrink-0 object-contain`}
                alt=""
              />
              <span className={meta.tone}>{meta.text}</span>
              <span className="ctr-font-mono font-extrabold text-white">{v}</span>
            </span>
          </SlantedPlate>
        );
      })}
      {overflow > 0 &&
        (onToggleOverflow ? (
          <SlantedButton
            variant={overflowOpen ? 'yellow' : 'goldOutline'}
            onClick={onToggleOverflow}
            aria-label={`Show ${overflow} more active statuses`}
            aria-expanded={overflowOpen}
            className={`shrink-0 px-2 font-black leading-none ${
              compact ? 'h-[20px] text-[9px]' : 'h-[21px] text-[9px]'
            }`}
          >
            <span className={`ctr-font-mono whitespace-nowrap ${overflowOpen ? 'text-[#070709]' : 'text-[#f3e600]'}`}>
              +{overflow}
            </span>
          </SlantedButton>
        ) : (
          <SlantedPlate
            variant="status"
            className={`shrink-0 px-2 font-black leading-none text-[#f3e600] ${
              compact ? 'h-[20px] text-[9px]' : 'h-[21px] text-[9px]'
            }`}
          >
            <span className="ctr-font-mono whitespace-nowrap">+{overflow}</span>
          </SlantedPlate>
        ))}
    </>
  );
}

function ComboCoachStrip({
  combat,
  activeArchetype,
  crossSwapReady,
}: {
  combat: CombatState;
  activeArchetype: StatArchetype;
  crossSwapReady: boolean;
}) {
  const { activeStat, count } = combat.combo;
  if (!activeStat || count <= 0) {
    return (
      <div
        className="flex h-[24px] min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden border border-white/25 bg-[#0c101c]/90 px-2"
        style={{ borderLeftWidth: '3px', borderLeftColor: STAT_HEX[activeArchetype] }}
      >
        <div className="flex items-center gap-1.5">
          <img
            src={artUrl(ART_MANIFEST.stats[activeArchetype])}
            alt={activeArchetype}
            className="h-3.5 w-3.5 shrink-0 object-contain"
          />
          <span className="ns-font-comic text-[9px] leading-none tracking-wide text-[#f3e600] uppercase">
            COMBO 0
          </span>
        </div>
        <div className="grid w-[72px] grid-cols-5 gap-0.5" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <span key={i} className="h-[5px] -skew-x-10 bg-white/15" />
          ))}
        </div>
      </div>
    );
  }

  const passives = getActivePassives(combat);
  const multPct = Math.round((getComboPowerMultiplier(combat.combo, passives, combat.relicIds) - 1) * 100);
  const { minor, major } = getComboMilestoneThresholds(combat, activeStat);
  const distToMinor = minor - (count % minor);
  const distToMajor = major - (count % major);
  const distToBreak = 10 - (count % 10);
  const nextIsBreak = distToBreak < distToMinor && distToBreak < distToMajor;
  const nextIsMajor = !nextIsBreak && distToMajor <= distToMinor;
  const nextDist = nextIsBreak ? distToBreak : nextIsMajor ? distToMajor : distToMinor;
  const cycleSpan = nextIsBreak ? 10 : nextIsMajor ? major : minor;
  const cycleProgress = cycleSpan > 0 ? Math.max(1, cycleSpan - nextDist) : 1;
  const bonusLabel = nextIsBreak
    ? 'BREAK! -1 CD'
    : nextIsMajor
      ? COMBO_MILESTONE_PLAIN[activeStat].major
      : COMBO_MILESTONE_PLAIN[activeStat].minor;
  const statColor = STAT_HEX[activeStat];

  return (
    <div
      className={`flex h-[24px] min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden border px-2.5 transition-colors ${
        crossSwapReady ? 'border-[#00e5ff] bg-[#081b26]' : 'border-white/35 bg-[#0e1322]'
      }`}
      style={{ borderLeftWidth: '3px', borderLeftColor: crossSwapReady ? '#00e5ff' : statColor }}
    >
      <div className="flex shrink-0 items-baseline gap-1.5">
        <span className="ns-font-comic text-[10px] leading-none" style={{ color: statColor }}>
          {activeStat} ×{count}
        </span>
        {multPct > 0 && (
          <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#f3e600]">
            +{multPct}%
          </span>
        )}
      </div>

      {/* Segmented Combo Milestone Progress Track (fills dead air on wide Desktop bar) */}
      <div
        className="hidden min-w-[44px] max-w-[140px] flex-1 items-center gap-0.5 desktop:grid"
        style={{ gridTemplateColumns: `repeat(${Math.min(10, Math.max(2, cycleSpan))}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {Array.from({ length: Math.min(10, Math.max(2, cycleSpan)) }).map((_, segIdx) => {
          const lit = segIdx < cycleProgress;
          return (
            <span
              key={segIdx}
              className="h-[5px] -skew-x-12 transition-colors"
              style={{
                backgroundColor: lit
                  ? crossSwapReady
                    ? '#00e5ff'
                    : statColor
                  : 'rgba(255,255,255,0.14)',
                boxShadow: lit ? `0 0 6px ${crossSwapReady ? '#00e5ff' : statColor}` : 'none',
              }}
            />
          );
        })}
      </div>

      <span
        className={`ctr-font-mono min-w-0 truncate text-right text-[7.5px] leading-none font-black uppercase ${
          crossSwapReady ? 'text-[#00e5ff]' : 'text-slate-300'
        }`}
      >
        {crossSwapReady ? 'SWAP = CROSS!' : `${nextDist} HIT → ${bonusLabel}`}
      </span>
    </div>
  );
}

function BenchSwapCards({
  combat,
  benchSlotIndices,
  canSwitchAny,
  actionLocked,
  crossSwapReady,
  chibiSwipeTargetIdx,
  isSlotCrossReady,
  hasPlayerStatuses,
  playerStatusesOpen,
  onTogglePlayerStatuses,
  onSwitchSlot,
  compact = false,
  lang = 'en',
  lastInputDevice = 'pointer',
  keyBindings,
}: {
  combat: CombatState;
  benchSlotIndices: readonly (0 | 1 | 2)[];
  canSwitchAny: boolean;
  actionLocked: boolean;
  crossSwapReady: boolean;
  chibiSwipeTargetIdx: (0 | 1 | 2) | null;
  isSlotCrossReady: (idx: 0 | 1 | 2) => boolean;
  hasPlayerStatuses: boolean;
  playerStatusesOpen: boolean;
  onTogglePlayerStatuses: () => void;
  onSwitchSlot: (idx: 0 | 1 | 2) => void;
  compact?: boolean;
  lang?: AppLang;
  lastInputDevice?: InputDeviceKind;
  keyBindings?: KeyBindingsMap;
}) {
  return (
    <div className="relative flex flex-col gap-1">
      {playerStatusesOpen && hasPlayerStatuses && (
        <div
          className={`jm-pop-in absolute bottom-full z-30 mb-1.5 w-[210px] border-2 border-white bg-[#090b10]/96 px-2.5 py-2 shadow-[3px_3px_0_#070709] ${
            compact ? 'left-0' : 'right-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="ns-font-comic text-[10px] tracking-wider text-[#00e5ff] uppercase">ACTIVE BUFFS</span>
            <button
              type="button"
              aria-label="Close Active Buffs"
              onClick={onTogglePlayerStatuses}
              className="ns-battle-skew-badge h-4 w-4 shrink-0 text-[9px] font-black text-white hover:text-[#f3e600]"
            >
              <span>✕</span>
            </button>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <StatusRow statuses={combat.playerStatuses} compact maxItems={24} />
          </div>
        </div>
      )}

      {/* Slim top cue row: Left = Squad Dots + Swipe Cue | Right = Active Player Buffs */}
      <div className="flex items-center justify-between gap-1.5 px-0.5">
        <div className="inline-flex items-center gap-1.5 border border-white/25 bg-[#090c14]/85 px-2 py-0.5 shadow-[2px_2px_0_#06070b]">
          <div className="flex items-center gap-1" aria-hidden="true">
            {combat.slots.map((_, sIdx) => (
              <span
                key={sIdx}
                className={`h-[4px] -skew-x-12 transition-all ${
                  sIdx === combat.activeSlotIndex ? 'w-3.5 bg-[#f3e600]' : 'w-1.5 bg-white/30'
                }`}
              />
            ))}
          </div>
          <span
            className={`ctr-font-mono inline-flex items-center gap-1 text-[7.5px] leading-none font-black uppercase ${
              crossSwapReady ? 'text-[#00e5ff]' : combat.switchCost === 0 ? 'text-[#f3e600]' : 'text-slate-300'
            }`}
          >
            <ShibuyaSwapIcon className="h-2.5 w-2.5" />
            <span>
              {crossSwapReady
                ? tr(lang, 'CROSS READY!', 'SIAP CROSS!')
                : combat.switchCost === 0
                  ? tr(lang, 'FREE SWAP', 'TUKAR GRATIS')
                  : `${tr(lang, 'SWAP', 'TUKAR')} · ${combat.switchCost} AP`}
            </span>
          </span>
        </div>

        {hasPlayerStatuses && (
          <div className="flex flex-nowrap items-center justify-end gap-1">
            <StatusRow
              statuses={combat.playerStatuses}
              compact
              maxItems={compact ? 2 : 2}
              maxWidthPx={compact ? 148 : 156}
              overflowOpen={playerStatusesOpen}
              onToggleOverflow={onTogglePlayerStatuses}
            />
          </div>
        )}
      </div>

      {/* 2 Horizontal Pop-Out Chibi Tag-In Cards */}
      <div className={`grid grid-cols-2 ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {benchSlotIndices.map((slotIdx, bIdx) => {
          const slot = combat.slots[slotIdx];
          const def = getChibiById(slot.chibiId);
          const shatter = getSwitchShatterPreview(combat, slotIdx);
          const isCross = isSlotCrossReady(slotIdx);
          const isSwipeTarget = chibiSwipeTargetIdx === slotIdx;
          const disabled = !canSwitchAny || actionLocked;
          const dirArrow = bIdx === 0 ? '‹' : '›';

          return (
            <button
              key={`${slotIdx}-${slot.chibiId}`}
              type="button"
              data-tutorial-target={slotIdx === 1 ? 'squad-1' : undefined}
              disabled={disabled}
              aria-label={`Swap to ${def.name} (${def.archetype}) · ${
                combat.switchCost === 0 ? 'Free' : `${combat.switchCost} AP`
              }${shatter.stacks > 0 ? ` · Shatter ×${shatter.stacks}` : ''}`}
              onClick={() => onSwitchSlot(slotIdx)}
              className={`group relative flex w-full items-center gap-1 overflow-visible border-2 pr-1.5 pl-1 text-left shadow-[3px_3px_0_#06070b] transition ${
                compact ? 'h-[52px]' : 'h-[56px]'
              } ${disabled ? 'cursor-not-allowed' : 'active:scale-96'} ${
                isSwipeTarget
                  ? 'border-[#f3e600] brightness-110'
                  : isCross && !disabled
                    ? 'shb-cross-pulse border-[#00e5ff]'
                    : canSwitchAny
                      ? 'border-white/85 hover:border-[#f3e600]'
                      : 'border-slate-600/85'
              }`}
              style={{
                borderLeftWidth: '4px',
                borderLeftColor: disabled ? '#475569' : isCross ? '#00e5ff' : STAT_HEX[def.archetype],
                background: disabled
                  ? 'repeating-linear-gradient(-45deg, #101420 0px, #101420 6px, #0b0e17 6px, #0b0e17 12px)'
                  : 'linear-gradient(90deg, #13192b 0%, #0d1220 55%, #090c16 100%)',
              }}
            >
              <span
                className={`relative flex shrink-0 items-end justify-center overflow-visible ${
                  compact ? '-mt-1 h-[44px] w-[34px]' : '-mt-2 h-[58px] w-[54px]'
                }`}
              >
                <img
                  src={chibiIdleUrl(slot.chibiId)}
                  alt=""
                  className={`object-contain object-bottom drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)] transition-[transform,filter] duration-150 ${
                    compact ? 'h-[44px] w-[34px]' : 'h-[60px] w-[56px]'
                  } ${disabled ? 'brightness-[0.55] grayscale-[70%]' : 'group-hover:-translate-y-0.5'}`}
                />
                {shatter.stacks > 0 && (
                  <span
                    className={`ctr-font-mono absolute top-1 left-0 inline-flex items-center border border-[#06070b] px-1.5 py-[3px] text-[7px] leading-none font-black shadow-[1px_1px_0_#06070b] ${
                      disabled ? 'bg-slate-700 text-slate-300' : 'bg-[#ff1e5a] text-white'
                    }`}
                  >
                    ×{shatter.stacks}
                  </span>
                )}
              </span>

              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`ns-font-comic truncate leading-none tracking-normal uppercase ${
                      compact ? 'text-[8.5px]' : 'text-[9.5px]'
                    } ${disabled ? 'text-slate-400' : 'text-white'}`}
                  >
                    {def.name}
                  </span>
                  {!compact && (
                    <span
                      className={`ctr-font-mono shrink-0 text-[10px] leading-none font-black ${
                        disabled ? 'text-slate-600' : 'text-white/55'
                      }`}
                    >
                      {dirArrow}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      className={`ctr-font-mono inline-flex shrink-0 items-center px-1 py-[2.5px] text-[6.5px] leading-none font-black uppercase ${
                        disabled ? 'bg-slate-700 text-slate-300' : 'text-[#06070b]'
                      }`}
                      style={disabled ? undefined : { backgroundColor: STAT_HEX[def.archetype] }}
                    >
                      {def.archetype}
                    </span>
                    <span
                      className={`ctr-font-mono inline-flex shrink-0 items-center gap-0.5 -skew-x-8 border border-[#06070b] px-1.5 py-[2.5px] text-[7px] leading-none font-black uppercase shadow-[1.5px_1.5px_0_#06070b] ${
                        disabled
                          ? 'bg-[#1a2030] text-slate-300'
                          : isCross
                            ? 'bg-[#00e5ff] text-[#06070b]'
                            : combat.switchCost === 0
                              ? 'bg-[#f3e600] text-[#06070b]'
                              : 'bg-[#1a2238] text-slate-100'
                      }`}
                    >
                      <span className="inline-flex skew-x-8 items-center gap-0.5 whitespace-nowrap">
                        {disabled ? (
                          <span>{compact ? `${combat.switchCost}AP` : `${combat.switchCost} AP`}</span>
                        ) : isCross ? (
                          <>
                            <ShibuyaBoltIcon className="h-2.5 w-2.5 text-[#06070b]" />
                            <span>{compact ? 'CROSS' : 'CROSS!'}</span>
                          </>
                        ) : combat.switchCost === 0 ? (
                          <>
                            {!compact && <ShibuyaSwapIcon className="h-2.5 w-2.5 text-[#06070b]" />}
                            <span>{tr(lang, 'FREE', 'GRATIS')}</span>
                          </>
                        ) : (
                          <>
                            <ShibuyaBoltIcon className="h-2.5 w-2.5 text-[#f3e600]" />
                            <span>{compact ? `${combat.switchCost}AP` : `${combat.switchCost} AP`}</span>
                          </>
                        )}
                      </span>
                    </span>
                  </div>
                  {compact && (
                    <kbd className="ctr-keycap shrink-0 !h-[15px] !min-w-[15px] !px-1 !text-[7px]">
                      {lastInputDevice === 'gamepad'
                        ? bIdx === 0
                          ? 'LB'
                          : 'RB'
                        : keyBindings
                          ? formatKeyCodeLabel(
                              keyBindings[(['switch1', 'switch2', 'switch3'] as const)[slotIdx]],
                            )
                          : slotIdx + 1}
                    </kbd>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BattleHudScreen({
  run,
  combat,
  battleUi,
  controller,
}: {
  run: TowerRunState;
  combat: CombatState;
  battleUi: BattleUiState;
  controller: GameController;
}) {
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);
  const [bossIntelOpen, setBossIntelOpen] = useState(false);
  const [enemyStatusesOpen, setEnemyStatusesOpen] = useState(false);
  const [playerStatusesOpen, setPlayerStatusesOpen] = useState(false);
  const [fleeConfirmOpen, setFleeConfirmOpen] = useState(false);
  const [focusedSkillIdx, setFocusedSkillIdx] = useState(0);
  const [cardDragX, setCardDragX] = useState(0);
  const [cardDragY, setCardDragY] = useState(0);
  const [cardDragAxis, setCardDragAxis] = useState<'none' | 'horizontal' | 'vertical'>('none');
  const [chibiSwipeDx, setChibiSwipeDx] = useState(0);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const cardGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    cardIdx: number;
    axis: 'none' | 'horizontal' | 'vertical';
    moved: boolean;
  } | null>(null);
  const chibiGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    axis: 'none' | 'horizontal' | 'vertical';
  } | null>(null);

  // Dismiss inline Battle HUD popovers on Escape when no ModalBackdrop is above them
  useEffect(() => {
    const anyInlineOpen =
      fleeConfirmOpen || bossIntelOpen || enemyStatusesOpen || playerStatusesOpen || inspectIdx !== null;
    if (!anyInlineOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || hasOpenModalDialog()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (fleeConfirmOpen) setFleeConfirmOpen(false);
      else if (bossIntelOpen) setBossIntelOpen(false);
      else if (enemyStatusesOpen) setEnemyStatusesOpen(false);
      else if (playerStatusesOpen) setPlayerStatusesOpen(false);
      else if (inspectIdx !== null) setInspectIdx(null);
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [fleeConfirmOpen, bossIntelOpen, enemyStatusesOpen, playerStatusesOpen, inspectIdx]);

  const enemy = combat.enemy;
  const enemyKey = `${run.floor}:${enemy.chibiId}:${enemy.maxHp}`;
  const [shownEnemyHp, setShownEnemyHp] = useState(enemy.hp);
  const [trailEnemyHp, setTrailEnemyHp] = useState(enemy.hp);
  const [shownEnemyGuard, setShownEnemyGuard] = useState(enemy.guard);
  const prevEnemyKeyRef = useRef(enemyKey);
  const prevEnemyHpRef = useRef(enemy.hp);
  const lastAnimEventsRef = useRef(combat.lastEvents);

  useEffect(() => {
    const timers: number[] = [];
    const clearAll = () => {
      for (const id of timers) window.clearTimeout(id);
    };

    if (prevEnemyKeyRef.current !== enemyKey) {
      prevEnemyKeyRef.current = enemyKey;
      prevEnemyHpRef.current = enemy.hp;
      lastAnimEventsRef.current = combat.lastEvents;
      setShownEnemyHp(enemy.hp);
      setTrailEnemyHp(enemy.hp);
      setShownEnemyGuard(enemy.guard);
      return clearAll;
    }

    const startHp = prevEnemyHpRef.current;
    prevEnemyHpRef.current = enemy.hp;

    if (battleUi.reducedMotion || combat.lastEvents === lastAnimEventsRef.current) {
      setShownEnemyHp(enemy.hp);
      setTrailEnemyHp(enemy.hp);
      setShownEnemyGuard(enemy.guard);
      return clearAll;
    }

    lastAnimEventsRef.current = combat.lastEvents;
    const schedule = computeCombatEventSchedule(combat.lastEvents, false);
    const checkpoints: Array<{ delayMs: number; hp: number; guard: number; dmg: number }> = [];
    for (let i = 0; i < combat.lastEvents.length; i++) {
      const ev = combat.lastEvents[i];
      if (
        (ev.type === 'playerAttack' ||
          ev.type === 'crossCombo' ||
          ev.type === 'offensiveHeal' ||
          (ev.type === 'statusTick' && ev.target === 'enemy')) &&
        typeof ev.enemyHpAfter === 'number'
      ) {
        const dmg = ev.type === 'statusTick' ? ev.amount : ev.damage;
        checkpoints.push({
          delayMs: Math.round((schedule.delays[i] ?? 0) * 1000),
          hp: ev.enemyHpAfter,
          guard: ev.enemyGuardAfter ?? enemy.guard,
          dmg: Math.max(1, dmg),
        });
      }
    }

    if (checkpoints.length === 0) {
      setShownEnemyHp(enemy.hp);
      setShownEnemyGuard(enemy.guard);
      if (enemy.hp < startHp) {
        timers.push(window.setTimeout(() => setTrailEnemyHp(enemy.hp), 240));
      } else {
        setTrailEnemyHp(enemy.hp);
      }
      return clearAll;
    }

    // When a lethal multi-hit / overkill barrage finishes the enemy, distribute the visual HP drain
    // across every hit proportionally so each slash visibly shreds a chunk down to 0 on the final hit!
    if (enemy.hp === 0 && startHp > 0 && checkpoints.length >= 2) {
      const zeroCount = checkpoints.filter((c) => c.hp === 0).length;
      if (zeroCount >= 2) {
        const totalDmg = checkpoints.reduce((acc, c) => acc + c.dmg, 0);
        let cum = 0;
        for (let k = 0; k < checkpoints.length; k++) {
          cum += checkpoints[k].dmg;
          checkpoints[k].hp =
            k === checkpoints.length - 1
              ? 0
              : Math.max(1, Math.round(startHp * (1 - cum / Math.max(1, totalDmg))));
        }
      }
    }

    // Hold gold damage trail at pre-combo HP so the total barrage chunk shines behind the draining red bar
    if (enemy.hp < startHp) {
      setTrailEnemyHp((cur) => Math.max(cur, startHp));
    } else {
      setTrailEnemyHp(enemy.hp);
    }

    let maxDelayMs = 0;
    for (const cp of checkpoints) {
      if (cp.delayMs > maxDelayMs) maxDelayMs = cp.delayMs;
      if (cp.delayMs <= 0) {
        setShownEnemyHp(cp.hp);
        setShownEnemyGuard(cp.guard);
      } else {
        timers.push(
          window.setTimeout(() => {
            setShownEnemyHp(cp.hp);
            setShownEnemyGuard(cp.guard);
          }, cp.delayMs),
        );
      }
    }

    timers.push(
      window.setTimeout(() => {
        setShownEnemyHp(enemy.hp);
        setShownEnemyGuard(enemy.guard);
      }, maxDelayMs + 40),
    );
    timers.push(
      window.setTimeout(() => {
        setTrailEnemyHp(enemy.hp);
      }, maxDelayMs + 280),
    );

    return clearAll;
  }, [enemyKey, enemy.hp, enemy.guard, combat.lastEvents, battleUi.reducedMotion]);

  const [shownPlayerHp, setShownPlayerHp] = useState(combat.playerHp);
  const [trailPlayerHp, setTrailPlayerHp] = useState(combat.playerHp);
  const [shownPlayerGuard, setShownPlayerGuard] = useState(combat.playerGuard);
  const prevPlayerCombatKeyRef = useRef(enemyKey);
  const prevPlayerHpRef = useRef(combat.playerHp);
  const lastPlayerAnimEventsRef = useRef(combat.lastEvents);

  useEffect(() => {
    const timers: number[] = [];
    const clearAll = () => {
      for (const id of timers) window.clearTimeout(id);
    };

    if (prevPlayerCombatKeyRef.current !== enemyKey) {
      prevPlayerCombatKeyRef.current = enemyKey;
      prevPlayerHpRef.current = combat.playerHp;
      lastPlayerAnimEventsRef.current = combat.lastEvents;
      setShownPlayerHp(combat.playerHp);
      setTrailPlayerHp(combat.playerHp);
      setShownPlayerGuard(combat.playerGuard);
      return clearAll;
    }

    const startHp = prevPlayerHpRef.current;
    prevPlayerHpRef.current = combat.playerHp;

    if (battleUi.reducedMotion || combat.lastEvents === lastPlayerAnimEventsRef.current) {
      setShownPlayerHp(combat.playerHp);
      setTrailPlayerHp(combat.playerHp);
      setShownPlayerGuard(combat.playerGuard);
      return clearAll;
    }

    lastPlayerAnimEventsRef.current = combat.lastEvents;
    const schedule = computeCombatEventSchedule(combat.lastEvents, false);
    const checkpoints: Array<{ delayMs: number; hp: number; guard: number }> = [];
    for (let i = 0; i < combat.lastEvents.length; i++) {
      const ev = combat.lastEvents[i];
      if (
        (ev.type === 'enemyAttack' ||
          ev.type === 'secondChance' ||
          ev.type === 'playerHeal' ||
          (ev.type === 'statusTick' && ev.target === 'player')) &&
        typeof ev.playerHpAfter === 'number'
      ) {
        checkpoints.push({
          delayMs: Math.round((schedule.delays[i] ?? 0) * 1000),
          hp: ev.playerHpAfter,
          guard: ev.playerGuardAfter ?? combat.playerGuard,
        });
      }
    }

    if (checkpoints.length === 0) {
      setShownPlayerHp(combat.playerHp);
      setShownPlayerGuard(combat.playerGuard);
      if (combat.playerHp < startHp) {
        timers.push(window.setTimeout(() => setTrailPlayerHp(combat.playerHp), 240));
      } else {
        setTrailPlayerHp(combat.playerHp);
      }
      return clearAll;
    }

    const minHpInBatch = checkpoints.reduce((m, c) => Math.min(m, c.hp), combat.playerHp);
    if (minHpInBatch < startHp) {
      setTrailPlayerHp((cur) => Math.max(cur, startHp));
    } else {
      setTrailPlayerHp(combat.playerHp);
    }

    let maxDelayMs = 0;
    for (const cp of checkpoints) {
      if (cp.delayMs > maxDelayMs) maxDelayMs = cp.delayMs;
      if (cp.delayMs <= 0) {
        setShownPlayerHp(cp.hp);
        setShownPlayerGuard(cp.guard);
      } else {
        timers.push(
          window.setTimeout(() => {
            setShownPlayerHp(cp.hp);
            setShownPlayerGuard(cp.guard);
          }, cp.delayMs),
        );
      }
    }

    timers.push(
      window.setTimeout(() => {
        setShownPlayerHp(combat.playerHp);
        setShownPlayerGuard(combat.playerGuard);
      }, maxDelayMs + 40),
    );
    timers.push(
      window.setTimeout(() => {
        setTrailPlayerHp(combat.playerHp);
      }, maxDelayMs + 280),
    );

    return clearAll;
  }, [enemyKey, combat.playerHp, combat.playerGuard, combat.lastEvents, battleUi.reducedMotion]);

  const bossPassive = enemy.bossPassiveId ? getBossPassiveById(enemy.bossPassiveId) : null;
  const eliteTrait = !bossPassive && enemy.eliteTraitId ? getEliteTraitById(enemy.eliteTraitId) : null;
  const activeLaw = getActiveSingularityLaw(enemy);
  const fleePreview = getFleePreview(run);
  const enemyHpPct = Math.max(0, Math.min(100, (shownEnemyHp / Math.max(1, enemy.maxHp)) * 100));
  const enemyTrailPct = Math.max(enemyHpPct, Math.min(100, (trailEnemyHp / Math.max(1, enemy.maxHp)) * 100));
  const enemyGuardPct = Math.min(100, (shownEnemyGuard / Math.max(1, Math.round(enemy.maxHp * 0.5))) * 100);
  const playerHpPct = Math.max(0, Math.min(100, (shownPlayerHp / Math.max(1, combat.playerMaxHp)) * 100));
  const playerTrailPct = Math.max(playerHpPct, Math.min(100, (trailPlayerHp / Math.max(1, combat.playerMaxHp)) * 100));
  const playerGuardPct = Math.min(100, (shownPlayerGuard / Math.max(1, Math.round(combat.playerMaxHp * 0.5))) * 100);
  const lowHp = playerHpPct <= 25 && shownPlayerHp > 0;

  const isNuke = enemy.intent.kind === 'nuke' || enemy.intent.kind === 'charge';
  const bannerTone = battleUi.lastActionTone;

  const activeDef = getChibiById(combat.slots[combat.activeSlotIndex].chibiId);
  const canBasic = combat.ap >= 1;
  const basicPreview = getBasicAttackPreview(combat);
  const hasEnemyStatuses = Object.values(enemy.statuses).some((v) => (v ?? 0) > 0);
  const hasPlayerStatuses = Object.values(combat.playerStatuses).some((v) => (v ?? 0) > 0);
  const specialTierBadge = enemy.isBoss
    ? { label: 'BOSS', cls: 'bg-[#ff1e5a] text-white' }
    : enemy.isMimic
      ? { label: 'MIMIC', cls: 'bg-[#a855f7] text-white' }
      : enemy.isAmbush
        ? { label: 'AMBUSH', cls: 'bg-[#ff9500] text-[#070709]' }
        : enemy.isElite
          ? { label: 'ELITE', cls: 'bg-[#f3e600] text-[#070709]' }
          : null;

  const inspectedSlot = inspectIdx !== null ? combat.skills[inspectIdx] ?? null : null;
  const inspectedDef = inspectedSlot ? getSkillById(inspectedSlot.skillId) : null;
  const inspectedPreview = inspectedSlot ? getSkillCombatPreview(combat, inspectedSlot) : null;

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => () => clearLongPress(), []);

  // Reset carousel focus to slot 0 on a brand-new encounter (preserves tutorial skill-0 spotlight)
  useEffect(() => {
    setFocusedSkillIdx(0);
    setCardDragX(0);
    setCardDragY(0);
    setCardDragAxis('none');
    setChibiSwipeDx(0);
  }, [enemyKey]);

  // Smart Auto-Focus: if the centered skill goes on CD or lacks AP, gently focus the best castable skill
  const skillCdSig = combat.skills.map((s) => `${s.skillId}:${s.currentCooldown}`).join('|');
  useEffect(() => {
    if (inspectIdx !== null || cardDragAxis !== 'none') return;
    const count = combat.skills.length;
    if (count === 0) return;
    const safeIdx = ((focusedSkillIdx % count) + count) % count;
    const curSlot = combat.skills[safeIdx];
    const curDef = getSkillById(curSlot.skillId);
    const curCost = getEffectiveSkillApCost(combat, curDef.apCost);
    const curCastable = curSlot.currentCooldown === 0 && combat.ap >= curCost;
    if (curCastable) return;

    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < count; i++) {
      const slot = combat.skills[i];
      const def = getSkillById(slot.skillId);
      const cost = getEffectiveSkillApCost(combat, def.apCost);
      if (slot.currentCooldown > 0 || combat.ap < cost) continue;
      const pv = getSkillCombatPreview(combat, slot);
      const score = pv.willGuardBreak
        ? 4
        : pv.comboRelation === 'cross'
          ? 3
          : pv.comboRelation === 'continue'
            ? 2
            : 1;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestIdx !== safeIdx) {
      setFocusedSkillIdx(bestIdx);
    }
  }, [skillCdSig, combat.ap, combat.turn, combat.activeSlotIndex, inspectIdx, cardDragAxis]);

  const intentPreview = getEnemyIntentPreview(combat);
  const intentIsStunned = Boolean(intentPreview.isStunned);
  const intentPrimaryIsDamage = !intentIsStunned && (intentPreview.perHitDamage > 0 || isNuke);
  const totalIncomingDamage = intentPreview.totalDamage;
  const intentBlocked =
    !intentIsStunned &&
    totalIncomingDamage > 0 &&
    intentPreview.totalPierceDamage === 0 &&
    shownPlayerGuard >= totalIncomingDamage;
  const enemyThreatHeavy = !intentIsStunned && (isNuke || totalIncomingDamage >= Math.round(combat.playerMaxHp * 0.22));
  const intentPrimaryValueText = intentIsStunned
    ? 'STUNNED (SKIP)'
    : intentPreview.perHitDamage > 0
      ? `${intentPreview.perHitDamage.toLocaleString('en-US')}${intentPreview.hits > 1 ? ` ×${intentPreview.hits}` : ''} DMG`
      : `+${intentPreview.guardGain.toLocaleString('en-US')} SHIELD`;
  const intentSecondaryLabel = enemy.intent.status
    ? STATUS_LABELS[enemy.intent.status]?.text ?? enemy.intent.status
    : '';

  const activeAnomalies = run.activeAnomalies ?? [];
  const activeCurses = run.curses ?? [];
  const activeBlessings = (run.blessings ?? []).filter((b) => b.remainingCombats > 0);
  const passiveBadgeLabel = activeLaw
    ? activeLaw.label
    : enemy.bossAdaptedStat
      ? `ADAPT ${enemy.bossAdaptedStat}`
      : (enemy.bossInvincibleTurns ?? 0) > 0
        ? 'AEGIS -75%'
        : (bossPassive ?? eliteTrait)?.name ?? '';
  const hasTopUtilityRow =
    hasEnemyStatuses ||
    Boolean(bossPassive || eliteTrait) ||
    activeAnomalies.length > 0 ||
    activeBlessings.length > 0 ||
    activeCurses.length > 0;
  const rightModifiersWidth =
    (bossPassive || eliteTrait ? Math.min(132, Math.ceil(38 + passiveBadgeLabel.length * 5.6)) : 0) +
    (activeAnomalies.length > 0 ? 40 : 0) +
    (activeBlessings.length > 0 ? 40 : 0) +
    (activeCurses.length > 0 ? 40 : 0);
  const enemyStatusBudgetPx = Math.max(72, 356 - (rightModifiersWidth > 0 ? rightModifiersWidth + 8 : 0));

  // Squad swipe neighbors: swipe RIGHT pulls prevSlotIdx in from left; swipe LEFT pulls nextSlotIdx in from right
  const prevSlotIdx = ((combat.activeSlotIndex + 2) % 3) as 0 | 1 | 2;
  const nextSlotIdx = ((combat.activeSlotIndex + 1) % 3) as 0 | 1 | 2;
  const benchSlotIndices: readonly (0 | 1 | 2)[] = [prevSlotIdx, nextSlotIdx];
  const canSwitchAny = combat.ap >= combat.switchCost;
  const isSlotCrossReady = (idx: 0 | 1 | 2): boolean => {
    if (idx === combat.activeSlotIndex || !canSwitchAny) return false;
    const def = getChibiById(combat.slots[idx].chibiId);
    return (
      combat.combo.activeStat !== null &&
      combat.combo.count >= 2 &&
      combat.combo.activeStat !== def.archetype
    );
  };
  const crossSwapReady = benchSlotIndices.some((idx) => isSlotCrossReady(idx));
  const chibiSwipeTargetIdx: (0 | 1 | 2) | null =
    Math.abs(chibiSwipeDx) >= 10 ? (chibiSwipeDx > 0 ? prevSlotIdx : nextSlotIdx) : null;
  const chibiSwipeTargetDef =
    chibiSwipeTargetIdx !== null ? getChibiById(combat.slots[chibiSwipeTargetIdx].chibiId) : null;
  const chibiSwipeTargetCross = chibiSwipeTargetIdx !== null ? isSlotCrossReady(chibiSwipeTargetIdx) : false;

  // Turn-spent detection: highlight END TURN brightly when AP = 0
  const turnSpent = combat.ap <= 0;

  // ── Chibi Arena Swipe Handlers ──
  const handleChibiPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    chibiGestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      axis: 'none',
    };
    setChibiSwipeDx(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
  };

  const handleChibiPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = chibiGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.axis === 'none') {
      if (Math.hypot(dx, dy) < 8) return;
      g.axis = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
    }
    if (g.axis === 'horizontal') {
      setChibiSwipeDx(Math.max(-96, Math.min(96, dx)));
    }
  };

  const handleChibiPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = chibiGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    chibiGestureRef.current = null;
    setChibiSwipeDx(0);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (g.axis === 'horizontal' && Math.abs(dx) >= 34 && !battleUi.actionLocked && canSwitchAny) {
      const targetIdx = dx > 0 ? prevSlotIdx : nextSlotIdx;
      controller.switchSlot(targetIdx);
    }
  };

  // ── Skill Carousel Swipe + Swipe-Up-to-Cast Handlers ──
  const skillCount = combat.skills.length;
  const safeFocusedIdx = skillCount > 0 ? ((focusedSkillIdx % skillCount) + skillCount) % skillCount : 0;

  const handleCarouselPointerDown = (e: ReactPointerEvent<HTMLDivElement>, cardIdx: number) => {
    clearLongPress();
    longPressFiredRef.current = false;
    cardGestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      cardIdx,
      axis: 'none',
      moved: false,
    };
    setCardDragX(0);
    setCardDragY(0);
    setCardDragAxis('none');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      cardGestureRef.current = null;
      setCardDragX(0);
      setCardDragY(0);
      setCardDragAxis('none');
      setInspectIdx(cardIdx);
    }, 340);
  };

  const handleCarouselPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = cardGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.axis === 'none') {
      if (Math.hypot(dx, dy) < 9) return;
      clearLongPress();
      g.moved = true;
      if (dy < 0 && Math.abs(dy) > Math.abs(dx) * 1.05 && g.cardIdx === safeFocusedIdx) {
        g.axis = 'vertical';
        setCardDragAxis('vertical');
      } else {
        g.axis = 'horizontal';
        setCardDragAxis('horizontal');
      }
    }
    if (g.axis === 'horizontal') {
      setCardDragX(Math.max(-130, Math.min(130, dx)));
    } else if (g.axis === 'vertical') {
      setCardDragY(Math.max(-72, Math.min(12, dy)));
    }
  };

  const handleCarouselPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    clearLongPress();
    const g = cardGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    cardGestureRef.current = null;
    setCardDragX(0);
    setCardDragY(0);
    setCardDragAxis('none');
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }

    if (g.axis === 'horizontal') {
      if (dx <= -30 && skillCount > 1) {
        setFocusedSkillIdx((cur) => (cur + 1) % skillCount);
      } else if (dx >= 30 && skillCount > 1) {
        setFocusedSkillIdx((cur) => (cur + skillCount - 1) % skillCount);
      }
      return;
    }

    if (g.axis === 'vertical') {
      const slot = combat.skills[g.cardIdx];
      if (!slot) return;
      const def = getSkillById(slot.skillId);
      const liveCost = getEffectiveSkillApCost(combat, def.apCost);
      const canCastNow = slot.currentCooldown === 0 && combat.ap >= liveCost;
      if (dy <= -40 && canCastNow && !battleUi.actionLocked) {
        controller.castSkill(g.cardIdx);
      }
      return;
    }

    // Tap (no drag): inspect if inspect mode open; on mobile focus flank card first, on desktop 1-click cast directly
    if (inspectIdx !== null) {
      setInspectIdx(g.cardIdx);
      setFocusedSkillIdx(g.cardIdx);
      return;
    }
    const isDesktopLayout =
      typeof window !== 'undefined' && window.innerWidth >= 900 && window.innerWidth > window.innerHeight;
    if (!isDesktopLayout && g.cardIdx !== safeFocusedIdx) {
      setFocusedSkillIdx(g.cardIdx);
      return;
    }
    setFocusedSkillIdx(g.cardIdx);
    const slot = combat.skills[g.cardIdx];
    if (!slot) return;
    const def = getSkillById(slot.skillId);
    const liveCost = getEffectiveSkillApCost(combat, def.apCost, slot);
    if (slot.currentCooldown === 0 && (slot.lockedTurns ?? 0) === 0 && combat.ap >= liveCost && !battleUi.actionLocked) {
      controller.castSkill(g.cardIdx);
    }
  };

  return (
    <>
      {lowHp && <div aria-hidden="true" className="ns-low-hp-vignette" />}
      <RunTopBar
        run={run}
        scrollLabel={`B${run.floor}F`}
        saveNotice={battleUi.saveNotice}
        hideRunStrip
        showVitals={false}
        controller={controller}
      />

      {/* ── Top Enemy Bar + Conditional Status / Boss Passive Row ── */}
      <div className="pointer-events-auto relative z-20 -mt-0.5 px-2 desktop:mx-auto desktop:w-full desktop:max-w-[540px]">
        <ShibuyaEnemyBar
          name={enemy.name}
          tierBadge={specialTierBadge}
          accentHex={enemy.isBoss ? '#ff1e5a' : enemy.isElite ? '#fbbf24' : '#ff1e5a'}
          shownHp={shownEnemyHp}
          maxHp={enemy.maxHp}
          hpPct={enemyHpPct}
          trailPct={enemyTrailPct}
          shownGuard={shownEnemyGuard}
          guardPct={enemyGuardPct}
          phaseThresholds={enemy.isBoss ? [25, 50, 75] : undefined}
          triggeredThresholds={enemy.bossThresholdsTriggered}
          poise={
            enemy.isBoss && (enemy.bossMaxPoise ?? 0) > 0
              ? {
                  current: enemy.bossPoise ?? enemy.bossMaxPoise ?? 100,
                  max: enemy.bossMaxPoise ?? 100,
                  stunnedTurns: enemy.bossStunnedTurns ?? 0,
                  ccImmuneTurns: enemy.bossCcImmuneTurns ?? 0,
                }
              : null
          }
          enragePct={intentPreview.enragePct ?? 0}
        />

        {hasTopUtilityRow && (
          <div className="mt-1 flex flex-nowrap items-center justify-between gap-1 px-0.5">
            <div className="flex min-w-0 flex-nowrap items-center gap-1">
              {hasEnemyStatuses && (
                <StatusRow
                  statuses={enemy.statuses}
                  compact
                  maxItems={4}
                  maxWidthPx={enemyStatusBudgetPx}
                  overflowOpen={enemyStatusesOpen}
                  onToggleOverflow={() => {
                    setBossIntelOpen(false);
                    setEnemyStatusesOpen((cur) => !cur);
                  }}
                />
              )}
            </div>

            {(bossPassive ||
              eliteTrait ||
              activeAnomalies.length > 0 ||
              activeBlessings.length > 0 ||
              activeCurses.length > 0) && (
              <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-1">
                {(bossPassive || eliteTrait) && (
                  <SlantedButton
                    variant={bossPassive ? 'crimson' : 'violet'}
                    strokeColor={(bossPassive ?? eliteTrait)!.accentHex}
                    onClick={() => {
                      setEnemyStatusesOpen(false);
                      setBossIntelOpen((cur) => !cur);
                    }}
                    aria-label="Inspect Boss Passive and Counterplay"
                    className={`h-[20px] min-w-0 max-w-[132px] shrink ${bossPassive ? 'pr-2.5 pl-3.5' : 'px-2.5'}`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <img
                        src={artUrl(bossPassive ? ART_MANIFEST.hud.enemyNuke : ART_MANIFEST.stats.SKILL)}
                        className="h-3 w-3 shrink-0 object-contain"
                        alt=""
                      />
                      <span className="ns-font-comic truncate text-[8.5px] leading-none tracking-wide text-white uppercase">
                        {passiveBadgeLabel}
                      </span>
                      <span className="ctr-font-mono shrink-0 text-[7.5px] font-black text-[#f3e600]">
                        {bossIntelOpen ? '✕' : 'i'}
                      </span>
                    </span>
                  </SlantedButton>
                )}

                {activeAnomalies.length > 0 && (
                  <SlantedButton
                    variant="sky"
                    onClick={() => controller.openBackpack('status')}
                    aria-label={`${activeAnomalies.length} active Sector Anomalies`}
                    className="h-[20px] shrink-0 pr-2 pl-3"
                  >
                    <span className="inline-flex items-center gap-1">
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.accentLightningYellow)}
                        className="h-3 w-3 shrink-0 object-contain"
                        alt=""
                      />
                      <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#f3e600]">
                        {activeAnomalies.length}
                      </span>
                    </span>
                  </SlantedButton>
                )}

                {activeBlessings.length > 0 && (
                  <SlantedButton
                    variant="goldOutline"
                    onClick={() => controller.openBackpack('status')}
                    aria-label={`${activeBlessings.length} active Overclock Blessings`}
                    className="h-[20px] shrink-0 px-2.5"
                  >
                    <span className="inline-flex items-center gap-1">
                      <img src={artUrl(ART_MANIFEST.soulInherit)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                      <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#00e5ff]">
                        {activeBlessings.length}
                      </span>
                    </span>
                  </SlantedButton>
                )}

                {activeCurses.length > 0 && (
                  <SlantedButton
                    variant="crimson"
                    onClick={() => controller.openBackpack('status')}
                    aria-label={`${activeCurses.length} active Corruptions`}
                    className="h-[20px] shrink-0 pr-2 pl-3"
                  >
                    <span className="inline-flex items-center gap-1">
                      <img src={artUrl(ART_MANIFEST.statuses.curse)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                      <span className="ctr-font-mono text-[8.5px] leading-none font-black text-rose-200">
                        {activeCurses.length}
                      </span>
                    </span>
                  </SlantedButton>
                )}
              </div>
            )}
          </div>
        )}

        {/* Floating Enemy Statuses Tray */}
        {enemyStatusesOpen && hasEnemyStatuses && (
          <div className="jm-pop-in absolute inset-x-1 top-full z-30 mt-1.5 border-2 border-white bg-[#090b10]/96 px-3 py-2 shadow-[4px_4px_0_#070709]">
            <div className="flex items-center justify-between gap-2">
              <span className="ns-font-comic text-[10.5px] tracking-wider text-[#f3e600] uppercase">
                ENEMY STATUSES
              </span>
              <button
                type="button"
                aria-label="Close Enemy Statuses"
                onClick={() => setEnemyStatusesOpen(false)}
                className="ns-battle-skew-badge h-5 w-5 shrink-0 text-[10px] font-black text-white hover:text-[#f3e600]"
              >
                <span>✕</span>
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <StatusRow statuses={enemy.statuses} compact maxItems={24} />
            </div>
          </div>
        )}

        {/* Floating Boss / Elite Intel Overlay */}
        {bossIntelOpen && (bossPassive || eliteTrait) && (
          <div
            className="jm-pop-in absolute inset-x-1 top-full z-30 mt-1.5 border-2 border-white bg-[#090b10]/96 px-3 py-2.5 text-[9.5px] leading-snug text-slate-200 shadow-[4px_4px_0_#070709]"
            style={{ borderLeftWidth: '5px', borderLeftColor: (bossPassive ?? eliteTrait)!.accentHex }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <img
                  src={artUrl(bossPassive ? ART_MANIFEST.hud.enemyNuke : ART_MANIFEST.stats.SKILL)}
                  className="h-4 w-4 shrink-0 object-contain"
                  alt=""
                />
                <span
                  className="ns-font-comic truncate text-[12px] leading-none uppercase"
                  style={{ color: (bossPassive ?? eliteTrait)!.accentHex }}
                >
                  {(bossPassive ?? eliteTrait)!.name}
                </span>
                {bossPassive && (
                  <SlantedPlate variant="yellow" className="h-[17px] shrink-0 px-2">
                    <span className="ctr-font-mono text-[7.5px] font-black text-[#070709] uppercase">
                      {bossPassive.counterTag}
                    </span>
                  </SlantedPlate>
                )}
              </div>
              <button
                type="button"
                aria-label="Close Boss Intel"
                onClick={() => setBossIntelOpen(false)}
                className="ns-battle-skew-badge h-5 w-5 shrink-0 text-[10px] font-black text-white hover:text-[#f3e600]"
              >
                <span>✕</span>
              </button>
            </div>
            <div className="mt-1.5 font-bold text-white">
              {bossPassive ? bossPassive.description : eliteTrait!.shortDesc}
            </div>
            {activeLaw && (
              <div className="ctr-font-mono mt-1 text-[8.5px] font-bold text-[#f3e600]">
                ACTIVE: {activeLaw.label} — {activeLaw.shortDesc}
              </div>
            )}
            {bossPassive && (
              <div className="mt-1.5 border-t border-white/15 pt-1 text-[9px] text-[#00e5ff]">
                <span className="font-black uppercase">COUNTERPLAY: </span>
                {bossPassive.counterplay}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Razor Cut-In Action Banner (centered out-of-flow, ZZZ / P5R kinetic ribbon) ── */}
      {battleUi.lastActionLabel && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-30 flex justify-center px-3 ${
            enemy.isBoss ? 'top-[164px]' : 'top-[146px]'
          }`}
        >
          <div
            key={`${battleUi.lastActionTag ?? ''}-${battleUi.lastActionLabel}`}
            data-tone={bannerTone}
            className="nt-callout"
          >
            <span aria-hidden="true" className="ns-battle-callout-shadow" />
            <div className="ns-battle-callout">
              <span aria-hidden="true" className="ns-battle-callout-wedge" />
              <div className="relative z-10 flex items-center gap-2 pr-3.5 pl-4 py-1 leading-none">
                {battleUi.lastActionTag && (
                  <span className="ns-battle-callout-tag ctr-font-mono">
                    {battleUi.lastActionTag}
                  </span>
                )}
                <span className="ns-battle-callout-title ns-font-comic">
                  {battleUi.lastActionLabel}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Middle Open Living Arena: Diegetic Enemy Intent (Top-Right) + Large Chibi Swipe Zone (Lower-Left/Full) ── */}
      <div
        data-chibi-swipe-zone="true"
        onPointerDown={handleChibiPointerDown}
        onPointerMove={handleChibiPointerMove}
        onPointerUp={handleChibiPointerEnd}
        onPointerCancel={handleChibiPointerEnd}
        className="pointer-events-auto relative flex min-h-0 flex-1 flex-col justify-between px-2 pt-2 pb-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[1080px] desktop:px-6"
        style={{ touchAction: 'pan-y' }}
      >
        {/* Upper Arena Row: Left = AUTO & 2× Speed Controls | Right = Diegetic Floating Enemy Intent */}
        <div className="flex items-start justify-between gap-2">
          <div
            className="pointer-events-auto flex items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Toggle Auto Battle"
              aria-pressed={battleUi.autoBattle}
              onClick={controller.toggleAutoBattle}
              className={`shb-hud-chip ctr-touch-expand h-[25px] px-2.5 ${
                battleUi.autoBattle ? 'shb-hud-chip-yellow' : 'hover:border-[#f3e600]'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                {battleUi.autoBattle ? (
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff1e5a]" aria-hidden="true" />
                ) : (
                  <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" fill="currentColor" aria-hidden="true">
                    <path d="M7 1L2.5 7h3L5 11l4.5-6h-3L7 1z" />
                  </svg>
                )}
                <span className="ns-font-comic text-[9.5px] leading-none tracking-[0.05em] uppercase italic">
                  AUTO
                </span>
              </span>
            </button>
            <button
              type="button"
              aria-label="Toggle Battle Speed"
              aria-pressed={battleUi.battleSpeed > 1}
              onClick={controller.toggleBattleSpeed}
              className={`shb-hud-chip ctr-touch-expand h-[25px] min-w-[38px] px-2 ${
                battleUi.battleSpeed === 1.5 ? 'shb-hud-chip-cyan' : 'hover:border-[#00e5ff]'
              }`}
            >
              <span className="inline-flex items-center gap-0.5">
                <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" fill="currentColor" aria-hidden="true">
                  <path d="M1.5 2.5L6 6l-4.5 3.5V2.5zm5 0L11 6l-4.5 3.5V2.5z" />
                </svg>
                <span className="ns-font-comic text-[9.5px] leading-none tracking-tight uppercase italic">
                  {battleUi.battleSpeed}×
                </span>
              </span>
            </button>
          </div>

          <div className="pointer-events-none flex flex-col items-end gap-1">
          <div
            aria-label={`Enemy next action: ${enemy.intent.label} ${intentPrimaryValueText}`}
            className={`shb-intent-bubble inline-flex items-center gap-1.5 px-2.5 py-1 ${
              intentIsStunned
                ? 'border-[#00e5ff]'
                : isNuke
                  ? 'nt-nuke-glow border-[#ff1e5a]'
                  : intentPrimaryIsDamage
                    ? 'border-[#ff1e5a]'
                    : 'border-[#00e5ff]'
            }`}
          >
            <img
              src={artUrl(
                intentIsStunned
                  ? ART_MANIFEST.statuses.dizzy
                  : isNuke
                    ? ART_MANIFEST.hud.enemyNuke
                    : enemy.intent.damage > 0
                      ? ART_MANIFEST.stats.STR
                      : ART_MANIFEST.stats.MHP,
              )}
              className="h-3.5 w-3.5 shrink-0 object-contain"
              alt=""
            />
            <span className="ctr-font-mono text-[8.5px] leading-none font-bold text-slate-300 uppercase">
              NEXT:
            </span>
            <span
              className={`ctr-font-mono text-[10.5px] leading-none font-black ${
                intentIsStunned
                  ? 'text-[#00e5ff]'
                  : intentBlocked
                    ? 'text-emerald-300'
                    : intentPrimaryIsDamage
                      ? 'text-rose-200'
                      : 'text-sky-200'
              }`}
            >
              {intentPrimaryValueText}
            </span>
            {intentBlocked && (
              <span className="ctr-font-mono inline-flex items-center bg-[#34d399] px-1.5 py-[3px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                ✓ BLOCKED
              </span>
            )}
            {intentPreview.guardPiercePct > 0 && intentPreview.perHitDamage > 0 && (
              <span className="ctr-font-mono inline-flex items-center bg-[#ff1e5a] px-1.5 py-[3px] text-[7px] leading-none font-black text-white uppercase">
                PIERCE {intentPreview.guardPiercePct}%
              </span>
            )}
          </div>

          {!intentIsStunned && enemy.intent.status && (
            <div className="shb-intent-bubble inline-flex items-center gap-1 border-[#00e5ff]/85 px-2 py-0.5 text-[8.5px] leading-none font-bold">
              <img
                src={artUrl(ART_MANIFEST.statuses[enemy.intent.status])}
                className="h-3 w-3 shrink-0 object-contain"
                alt=""
              />
              <span className="text-sky-200">+{enemy.intent.statusStacks ?? 1} {intentSecondaryLabel}</span>
            </div>
          )}
          </div>
        </div>

        {/* Live Directional Chibi Swipe Preview Ghost Pill (appears while dragging horizontally across arena) */}
        {chibiSwipeTargetDef && chibiSwipeTargetIdx !== null && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[25] flex -translate-y-1/2 justify-center">
            <div
              className={`flex items-center gap-2 border-2 px-3 py-1.5 shadow-[4px_4px_0_#06070b] ${
                !canSwitchAny
                  ? 'border-rose-400 bg-[#1a0912]/95 text-rose-200'
                  : chibiSwipeTargetCross
                    ? 'border-[#00e5ff] bg-[#071a26]/95 text-white'
                    : 'border-[#f3e600] bg-[#101422]/95 text-white'
              }`}
              style={{ transform: `translateX(${Math.round(chibiSwipeDx * 0.25)}px)` }}
            >
              <img
                src={chibiIdleUrl(combat.slots[chibiSwipeTargetIdx].chibiId)}
                alt=""
                className="h-10 w-10 shrink-0 object-contain"
              />
              <div className="flex flex-col">
                <span className="ns-font-comic inline-flex items-center gap-1 text-[11.5px] leading-none uppercase">
                  <ShibuyaSwapIcon className="h-3 w-3 text-[#f3e600]" />
                  <span>{chibiSwipeTargetDef.name}</span>
                </span>
                <span
                  className={`ctr-font-mono mt-1 text-[8px] leading-none font-black uppercase ${
                    !canSwitchAny
                      ? 'text-rose-300'
                      : chibiSwipeTargetCross
                        ? 'text-[#00e5ff]'
                        : 'text-[#f3e600]'
                  }`}
                >
                  {!canSwitchAny
                    ? `NEED ${combat.switchCost} AP`
                    : chibiSwipeTargetCross
                      ? 'CROSS COMBO READY!'
                      : combat.switchCost === 0
                        ? 'FREE TAG-IN'
                        : `SWAP · ${combat.switchCost} AP`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Lower Arena (Mobile Only): Active Buffs + 2 Pop-Out Chibi Tag-In Cards; on Desktop this sits inside Left Wing of bottom bar! */}
        <div className="desktop:hidden">
          <BenchSwapCards
            combat={combat}
            benchSlotIndices={benchSlotIndices}
            canSwitchAny={canSwitchAny}
            actionLocked={battleUi.actionLocked}
            crossSwapReady={crossSwapReady}
            chibiSwipeTargetIdx={chibiSwipeTargetIdx}
            isSlotCrossReady={isSlotCrossReady}
            hasPlayerStatuses={hasPlayerStatuses}
            playerStatusesOpen={playerStatusesOpen}
            onTogglePlayerStatuses={() => setPlayerStatusesOpen((cur) => !cur)}
            onSwitchSlot={controller.switchSlot}
            lang={battleUi.lang}
            lastInputDevice={battleUi.lastInputDevice}
            keyBindings={battleUi.keyBindings}
          />
        </div>
      </div>

      {/* ── Command Dock: Mobile = 3-Layer Stack | Desktop = Sleek Edge-to-Edge 3-Column Bottom Rail ── */}
      <section className="pointer-events-auto relative mt-auto flex flex-col desktop:w-full desktop:max-w-none">
        {/* Full Skill Detail Drawer (on long-press or `i` button) */}
        {inspectedSlot && inspectedDef && inspectedPreview && (
          <div className="jm-pop-in absolute inset-x-1 bottom-full z-40 mb-1.5 flex h-[126px] flex-col border-2 border-white bg-[#090b10]/96 px-3 py-2.5 shadow-[4px_4px_0_#f3e600] desktop:left-1/2 desktop:right-auto desktop:w-[540px] desktop:-translate-x-1/2">
            <div className="flex shrink-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="ns-font-comic truncate text-[13px] tracking-wide text-white">{inspectedDef.name}</div>
                <div className="ctr-font-mono mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[9.5px] font-bold text-slate-300">
                  <span>Lv.{inspectedSlot.level}</span>
                  {(inspectedSlot.runBonusPct ?? 0) > 0 && (
                    <span className="text-[#00e5ff]">· OC +{inspectedSlot.runBonusPct}%</span>
                  )}
                  <span>
                    ·{' '}
                    {inspectedDef.consumeAllAp
                      ? 'All AP'
                      : `${getEffectiveSkillApCost(combat, inspectedDef.apCost, inspectedSlot)} AP`}
                  </span>
                  <span>
                    · CD {getEffectiveSkillCooldown(inspectedDef.cooldown, inspectedSlot)}T
                    {(inspectedSlot.cooldownReduction ?? 0) > 0 ? '★' : ''}
                  </span>
                  {inspectedSlot.mod && (
                    <span className="text-[#ff1e6e]">· [{SKILL_MOD_LABELS[inspectedSlot.mod].name}]</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close skill details"
                onClick={() => setInspectIdx(null)}
                className="ctr-touch-expand ns-battle-skew-badge h-6 w-6 text-[11px] font-black text-white hover:text-[#f3e600]"
              >
                <span>✕</span>
              </button>
            </div>
            <div className="mt-1.5 shrink-0">
              <AbilityEffectPills effects={inspectedDef.effects} />
            </div>
            <div className="ctr-scroll-region mt-1 min-h-0 flex-1 overflow-y-auto text-[9.5px] leading-snug text-slate-300">
              {inspectedDef.description}
            </div>
          </div>
        )}

        {/* Tactical Flee Confirm */}
        {fleeConfirmOpen && fleePreview.allowed && (
          <div
            data-combat-hotkey-block="true"
            className="jm-pop-in absolute inset-x-1 bottom-full z-40 mb-1.5 flex items-center justify-between gap-2 border-2 border-[#ff1e6e] bg-[#160710]/96 px-3 py-2 text-white shadow-[3px_3px_0_#070709] desktop:left-1/2 desktop:right-auto desktop:w-[460px] desktop:-translate-x-1/2"
          >
            <div className="min-w-0 text-[9.5px] leading-snug">
              <div className="ns-font-comic text-[11px] text-[#ff1e6e] uppercase">
                {tr(battleUi.lang, 'TACTICAL ESCAPE?', 'KABUR TAKTIS?')}
              </div>
              <div className="ctr-font-mono text-[8.5px] text-slate-200">
                {tr(battleUi.lang, 'Cost:', 'Biaya:')}{' '}
                {fleePreview.goldCost > 0 ? `-${fleePreview.goldCost}G` : `-${fleePreview.hpCost} HP`} ·{' '}
                {tr(battleUi.lang, 'Odds', 'Peluang')} {fleePreview.successPct}%{' '}
                {tr(battleUi.lang, '(Same floor · 0 loot · 1×/turn)', '(Lantai sama · 0 jarahan · 1×/giliran)')}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFleeConfirmOpen(false)}
                className="ns-battle-skew-badge h-7 px-2 text-[9px] font-black text-slate-200"
              >
                <span>{tr(battleUi.lang, 'STAY', 'BERTAHAN')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFleeConfirmOpen(false);
                  controller.fleeBattle();
                }}
                className="ns-battle-skew-badge h-7 border-[#ff1e6e] bg-[#ff1e6e] px-2.5 text-[9px] font-black text-white"
              >
                <span>{tr(battleUi.lang, 'FLEE', 'KABUR')}</span>
              </button>
            </div>
          </div>
        )}

        <ShibuyaDeck
          accentColor={lowHp ? '#ff1e5a' : turnSpent ? '#ff1e5a' : '#f3e600'}
          className="!overflow-x-clip !overflow-y-visible desktop:!mx-0 desktop:!mb-0 desktop:!border-x-0 desktop:!border-b-0 desktop:!border-t-2 desktop:!border-t-white/80 desktop:!bg-[#070910]/94 desktop:!shadow-[0_-10px_28px_rgba(0,0,0,0.88)]"
          innerClassName="gap-1.5 !pt-1.5 !pb-2 desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1200px] desktop:grid-cols-[284px_minmax(0,1fr)_216px] desktop:items-stretch desktop:gap-x-3 desktop:gap-y-1.5 desktop:!px-4 desktop:!py-2"
        >
          {/* Left Wing Row 1 (Desktop) / Layer 0 (Mobile): Clean Armored Hero Vitals Card (zero overflow!) */}
          <div
            className="shb-hero-vitals-inline flex min-w-0 flex-col justify-center gap-1 overflow-hidden border border-white/20 bg-[#0b101d]/92 px-2 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] desktop:col-start-1 desktop:row-start-1"
            style={{ borderLeftWidth: '3px', borderLeftColor: STAT_HEX[activeDef.archetype] }}
          >
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <span
                className="ns-font-comic min-w-0 flex-1 truncate text-[10px] leading-none tracking-wide text-white uppercase desktop:text-[10.5px]"
                data-active-hero-name="true"
              >
                {activeDef.name}
              </span>

              <div className="flex shrink-0 items-baseline gap-1 leading-none">
                {shownPlayerGuard > 0 && (
                  <span className="ctr-font-mono text-[8px] font-black text-[#00e5ff]">
                    +{shownPlayerGuard.toLocaleString('en-US')}
                  </span>
                )}
                <span
                  className={`ctr-font-mono text-[9.5px] font-black ${
                    lowHp ? 'text-rose-300' : 'text-white'
                  }`}
                >
                  {shownPlayerHp.toLocaleString('en-US')}
                  <span className="text-[7.5px] font-semibold text-white/50">
                    /{combat.playerMaxHp.toLocaleString('en-US')}
                  </span>
                </span>
              </div>

              {/* Mobile-only inline utility strip; on Desktop this sits cleanly in Right Wing Row 1 */}
              <div className="flex shrink-0 items-center gap-1 desktop:hidden">
                {fleePreview.allowed && (
                  <button
                    type="button"
                    aria-label="Tactical Flee"
                    onClick={() => setFleeConfirmOpen((cur) => !cur)}
                    className={`ctr-touch-expand ctr-font-mono inline-flex h-[18px] -skew-x-10 items-center justify-center border px-1.5 text-[7px] leading-none font-black uppercase transition ${
                      fleeConfirmOpen
                        ? 'border-white bg-[#ff1e5a] text-white'
                        : 'border-rose-400/60 bg-[#1a0b14] text-rose-300 hover:border-rose-300 hover:text-white'
                    }`}
                  >
                    <span className="skew-x-10">{tr(battleUi.lang, 'FLEE', 'KABUR')}</span>
                  </button>
                )}
                <span className="ctr-font-mono inline-flex h-[18px] -skew-x-10 items-center justify-center border border-white/30 bg-[#101624] px-1.5 text-[7.5px] leading-none font-black text-slate-200">
                  <span className="skew-x-10">T{combat.turn}</span>
                </span>
                <button
                  type="button"
                  aria-label="Skill details"
                  aria-pressed={inspectIdx !== null}
                  onClick={() => setInspectIdx((cur) => (cur !== null ? null : safeFocusedIdx))}
                  className={`ctr-touch-expand ctr-font-mono inline-flex h-[18px] w-[19px] -skew-x-10 items-center justify-center border text-[8.5px] leading-none font-black italic transition ${
                    inspectIdx !== null
                      ? 'border-black bg-[#f3e600] text-[#06070b]'
                      : 'border-[#00e5ff]/60 bg-[#091826] text-[#00e5ff] hover:border-[#f3e600] hover:text-[#f3e600]'
                  }`}
                >
                  <span className="skew-x-10">i</span>
                </button>
              </div>
            </div>

            {/* Full-width Skewed HP + Trail + Guard Bar */}
            <div className="ns-battle-hp-track relative h-[6px] w-full border border-white/75">
              <div className="ns-battle-hp-trail" style={{ width: `${playerTrailPct}%` }} />
              <div
                className={lowHp ? 'ns-battle-hp-fill-low' : 'ns-battle-hp-fill-player'}
                style={{ width: `${playerHpPct}%` }}
              />
              {shownPlayerGuard > 0 && (
                <div
                  className="ns-battle-guard-fill absolute bottom-0 left-0 z-[2]"
                  style={{ width: `${playerGuardPct}%`, height: '2.5px' }}
                />
              )}
            </div>
          </div>

          {/* Left Wing Row 2 (Desktop Only): Squad Bench Tag-In + Active Player Buffs */}
          <div className="hidden desktop:col-start-1 desktop:row-start-2 desktop:flex desktop:flex-col desktop:justify-end">
            <BenchSwapCards
              combat={combat}
              benchSlotIndices={benchSlotIndices}
              canSwitchAny={canSwitchAny}
              actionLocked={battleUi.actionLocked}
              crossSwapReady={crossSwapReady}
              chibiSwipeTargetIdx={chibiSwipeTargetIdx}
              isSlotCrossReady={isSlotCrossReady}
              hasPlayerStatuses={hasPlayerStatuses}
              playerStatusesOpen={playerStatusesOpen}
              onTogglePlayerStatuses={() => setPlayerStatusesOpen((cur) => !cur)}
              onSwitchSlot={controller.switchSlot}
              compact
              lang={battleUi.lang}
              lastInputDevice={battleUi.lastInputDevice}
              keyBindings={battleUi.keyBindings}
            />
          </div>

          {/* Center Wing Row 1 (Desktop) / Layer 1 (Mobile): AP Pips + Combo Coach Strip */}
          <div className="flex items-center gap-1.5 desktop:col-start-2 desktop:row-start-1 desktop:self-center">
            <ShibuyaApPips ap={combat.ap} />

            <div data-tutorial-target="combo-plate" className="min-w-0 flex-1">
              <ComboCoachStrip
                combat={combat}
                activeArchetype={activeDef.archetype}
                crossSwapReady={crossSwapReady}
              />
            </div>
          </div>

          {/* Center Wing Row 2 (Desktop) / Layer 2 (Mobile): 4-Card Row on Desktop | Spotlight Carousel on Mobile */}
          <div
            className={`flex flex-col items-center desktop:col-start-2 desktop:row-start-2 desktop:items-stretch desktop:justify-end ${
              cardDragAxis === 'vertical' ? 'relative z-30' : ''
            }`}
          >
            <div
              data-skill-carousel="true"
              className="relative h-[98px] w-full overflow-visible desktop:grid desktop:h-auto desktop:grid-cols-4 desktop:gap-2"
              style={{ touchAction: 'none' }}
            >
              {combat.skills.map((slot, idx) => {
                const def = getSkillById(slot.skillId);
                const preview = getSkillCombatPreview(combat, slot);
                const cardText = extractSpotlightCardText(preview.liveSummary, def.archetype);
                const onCd = slot.currentCooldown > 0;
                const isJammed = (slot.lockedTurns ?? 0) > 0;
                const liveApCost = getEffectiveSkillApCost(combat, def.apCost, slot);
                const apTaxed = !def.consumeAllAp && liveApCost > def.apCost;
                const canCast = !onCd && !isJammed && combat.ap >= liveApCost;
                const isCenter = idx === safeFocusedIdx;
                const isInspected = inspectIdx === idx;
                const accent = STAT_HEX[def.archetype];

                const isDefensiveSkill = def.effects.some((e) => e.kind === 'guard' || e.kind === 'heal');
                let coachTag: string | null = null;
                let coachTone: 'yellow' | 'cyan' | 'pink' | 'mint' | 'violet' = 'yellow';
                let highlightTone: 'cross' | 'chain' | 'block' | 'inspect' | null = isInspected ? 'inspect' : null;

                if (canCast) {
                  if (preview.comboRelation === 'cross') {
                    coachTag = preview.willGuardBreak ? 'BREAK GUARD!' : 'CROSS COMBO!';
                    coachTone = preview.willGuardBreak ? 'pink' : 'cyan';
                    highlightTone = isInspected ? 'inspect' : 'cross';
                  } else if (enemyThreatHeavy && !intentBlocked && isDefensiveSkill) {
                    coachTag = 'BLOCK HIT';
                    coachTone = 'mint';
                    highlightTone = isInspected ? 'inspect' : 'block';
                  } else if (def.comboBlend && preview.comboSteps > 0) {
                    coachTag = `BLEND +${preview.comboSteps}`;
                    coachTone = 'violet';
                    highlightTone = isInspected ? 'inspect' : 'chain';
                  } else if (preview.comboRelation === 'continue') {
                    coachTag = `COMBO +${preview.comboSteps}`;
                    coachTone = 'yellow';
                    highlightTone = isInspected ? 'inspect' : 'chain';
                  } else if (
                    preview.comboRelation === 'start' &&
                    combat.combo.count === 0 &&
                    def.archetype === activeDef.archetype
                  ) {
                    coachTag = 'STARTER';
                    coachTone = 'yellow';
                    highlightTone = isInspected ? 'inspect' : 'chain';
                  }
                }
                if (!coachTag && slot.mod) {
                  coachTag = SKILL_MOD_LABELS[slot.mod].short;
                  coachTone = 'violet';
                }

                // Circular coverflow position relative to safeFocusedIdx: -1 (left), 0 (center), +1 (right), 2 (back)
                const rawDiff = skillCount > 0 ? (idx - safeFocusedIdx + skillCount) % skillCount : 0;
                const relPos = rawDiff === skillCount - 1 && skillCount > 2 ? -1 : rawDiff;
                const isBack = relPos >= 2 || relPos <= -2;
                const horizDragShift = cardDragAxis === 'horizontal' ? cardDragX * 0.52 : 0;
                const baseTranslateX = relPos === 0 ? 0 : relPos === -1 ? -144 : relPos === 1 ? 144 : 0;
                const translateX = baseTranslateX + (isBack ? 0 : horizDragShift);
                const translateY = isCenter && cardDragAxis === 'vertical' ? cardDragY : isCenter ? 0 : 6;
                const scale = isCenter ? (cardDragAxis === 'vertical' ? 1.03 : 1) : isBack ? 0.68 : 0.84;
                const swipeCastReady = isCenter && cardDragAxis === 'vertical' && cardDragY <= -40 && canCast;

                return (
                  <div
                    key={`${idx}-${slot.skillId}`}
                    data-tutorial-target={idx === 0 ? 'skill-0' : undefined}
                    data-skill-slot={idx}
                    data-skill-focused={isCenter ? 'true' : 'false'}
                    onPointerDown={(e) => handleCarouselPointerDown(e, idx)}
                    onPointerMove={handleCarouselPointerMove}
                    onPointerUp={handleCarouselPointerEnd}
                    onPointerCancel={handleCarouselPointerEnd}
                    className="desktop:!static desktop:!w-full desktop:!transform-none desktop:!opacity-100 desktop:!filter-none desktop:!pointer-events-auto absolute top-0 left-1/2 w-[196px]"
                    style={{
                      transform: `translate3d(calc(-50% + ${Math.round(translateX)}px), ${Math.round(translateY)}px, 0) scale(${scale})`,
                      zIndex: isCenter ? 20 : isBack ? 1 : 10,
                      opacity: isBack ? 0 : 1,
                      filter: isCenter ? 'none' : 'brightness(0.68)',
                      pointerEvents: isBack ? 'none' : 'auto',
                      transition:
                        cardDragAxis !== 'none' || battleUi.reducedMotion
                          ? 'none'
                          : 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease, filter 0.18s ease',
                    }}
                  >
                    <ShibuyaSpotlightSkillCard
                      name={def.name}
                      apLabel={def.consumeAllAp ? 'ALL' : String(liveApCost)}
                      apTaxed={apTaxed}
                      coachTag={coachTag}
                      coachTone={coachTone}
                      hotkey={
                        battleUi.lastInputDevice === 'gamepad'
                          ? isCenter
                            ? 'A'
                            : undefined
                          : formatKeyCodeLabel(
                              battleUi.keyBindings[(['skill0', 'skill1', 'skill2', 'skill3'] as const)[idx]],
                            )
                      }
                      icon={
                        <SkillIcon
                          skillId={slot.skillId}
                          className="h-7 w-7 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                        />
                      }
                      cooldown={slot.currentCooldown}
                      lockedTurns={slot.lockedTurns ?? 0}
                      primaryMetric={cardText.primary}
                      effectLine={cardText.effectLine}
                      accentHex={accent}
                      highlightTone={highlightTone}
                      isCenter={isCenter}
                      swipeCastReady={swipeCastReady}
                      canCast={canCast}
                      dimmed={!canCast && !isInspected}
                      actionLocked={battleUi.actionLocked && !isInspected}
                      ariaLabel={`${def.name} Lv.${slot.level}: ${def.description}`}
                    />
                  </div>
                );
              })}
            </div>

            {/* 4 Quick-Tap Dot Indicators under Carousel (Mobile Only) */}
            <div className="mt-1 flex items-center justify-center gap-2 desktop:hidden" role="tablist" aria-label="Skill cards">
              {combat.skills.map((slot, idx) => {
                const def = getSkillById(slot.skillId);
                const active = idx === safeFocusedIdx;
                const onCd = slot.currentCooldown > 0;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Select skill ${idx + 1}: ${def.name}`}
                    onClick={() => setFocusedSkillIdx(idx)}
                    className="ctr-touch-expand flex h-3 items-center justify-center px-1"
                  >
                    <span
                      className={`h-[5px] -skew-x-12 transition-all duration-150 ${
                        active ? 'w-5' : 'w-2'
                      }`}
                      style={{
                        backgroundColor: active
                          ? STAT_HEX[def.archetype]
                          : onCd
                            ? 'rgba(148,163,184,0.28)'
                            : 'rgba(255,255,255,0.4)',
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Wing Row 1 (Desktop Only): Tactical Utility Strip (FLEE · TURN · SKILL INTEL) */}
          <div className="hidden desktop:col-start-3 desktop:row-start-1 desktop:flex desktop:items-center desktop:justify-end desktop:gap-1.5 desktop:self-center">
            {fleePreview.allowed && (
              <button
                type="button"
                aria-label="Tactical Flee"
                onClick={() => setFleeConfirmOpen((cur) => !cur)}
                className={`ctr-font-mono inline-flex h-[24px] -skew-x-10 items-center justify-center border px-2.5 text-[8px] leading-none font-black uppercase transition ${
                  fleeConfirmOpen
                    ? 'border-white bg-[#ff1e5a] text-white'
                    : 'border-rose-400/65 bg-[#1a0b14] text-rose-300 hover:border-rose-300 hover:text-white'
                }`}
              >
                <span className="skew-x-10">{tr(battleUi.lang, 'FLEE', 'KABUR')}</span>
              </button>
            )}
            <span className="ctr-font-mono inline-flex h-[24px] -skew-x-10 items-center justify-center border border-white/30 bg-[#101624] px-2.5 text-[8.5px] leading-none font-black text-slate-200">
              <span className="skew-x-10">TURN {combat.turn}</span>
            </span>
            <button
              type="button"
              aria-label="Skill details"
              aria-pressed={inspectIdx !== null}
              onClick={() => setInspectIdx((cur) => (cur !== null ? null : safeFocusedIdx))}
              className={`ctr-font-mono inline-flex h-[24px] w-[26px] -skew-x-10 items-center justify-center border text-[9.5px] leading-none font-black italic transition ${
                inspectIdx !== null
                  ? 'border-black bg-[#f3e600] text-[#06070b]'
                  : 'border-[#00e5ff]/65 bg-[#091826] text-[#00e5ff] hover:border-[#f3e600] hover:text-[#f3e600]'
              }`}
            >
              <span className="skew-x-10">i</span>
            </button>
          </div>

          {/* Right Wing Row 2 (Desktop) / Layer 3 (Mobile): Live-Damage STRIKE + Smart-Pulse END TURN */}
          <div className="grid grid-cols-[1.35fr_1fr] gap-2 px-0.5 pt-0.5 desktop:col-start-3 desktop:row-start-2 desktop:flex desktop:flex-col desktop:justify-end desktop:gap-2 desktop:px-0 desktop:pt-0">
            <ShibuyaCtaButton
              variant="yellow"
              disabled={!canBasic || battleUi.actionLocked}
              onClick={controller.basicAttack}
              className="h-[36px] px-2.5 desktop:h-[50px]"
            >
              <span className="flex w-full items-center justify-between gap-1.5">
                <span className="flex min-w-0 items-center gap-1.5">
                  <img
                    src={artUrl(ART_MANIFEST.stats[activeDef.archetype])}
                    className="h-4 w-4 shrink-0 rounded-[2px] bg-[#06070b]/90 p-[1.5px] object-contain"
                    alt=""
                  />
                  <span className="ns-font-comic truncate text-[12px] leading-none tracking-[0.03em] text-[#06070b] uppercase">
                    {tr(battleUi.lang, 'STRIKE', 'SERANG')} · {basicPreview.damage} DMG
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <kbd className="ctr-keycap hidden !border-[#06070b] !bg-[#06070b]/90 !px-1 !py-[1.5px] !text-[7px] !text-[#f3e600] desktop:inline-flex">
                    {battleUi.lastInputDevice === 'gamepad'
                      ? 'X'
                      : formatKeyCodeLabel(battleUi.keyBindings.basicAttack)}
                  </kbd>
                  <span className="ctr-font-mono inline-flex shrink-0 items-center gap-0.5 bg-[#06070b] px-1.5 py-[3px] text-[8px] leading-none font-black text-[#f3e600]">
                    <ShibuyaBoltIcon className="h-2.5 w-2.5 text-[#f3e600]" />
                    <span>1</span>
                  </span>
                </span>
              </span>
            </ShibuyaCtaButton>

            <ShibuyaCtaButton
              variant={turnSpent ? 'pink' : 'dark'}
              accentBorder={turnSpent ? undefined : 'rgba(255,255,255,0.55)'}
              data-tutorial-target="end-turn"
              disabled={battleUi.actionLocked}
              onClick={controller.endTurn}
              className={`h-[36px] px-3 desktop:h-[38px] ${turnSpent && !battleUi.actionLocked ? 'shb-endturn-pulse' : ''}`}
            >
              <span className="flex w-full items-center justify-between gap-1.5 desktop:justify-center">
                <span
                  className={`ns-font-comic flex items-center gap-1 whitespace-nowrap text-[11.5px] leading-none tracking-[0.06em] uppercase ${
                    turnSpent ? 'text-white' : 'text-slate-200'
                  }`}
                >
                  {tr(battleUi.lang, 'END TURN', 'AKHIR GILIR')}
                  <span className={turnSpent ? 'text-[#f3e600]' : 'text-slate-400'}>›</span>
                </span>
                <kbd className="ctr-keycap hidden !px-1.5 !py-[1.5px] !text-[7.5px] desktop:inline-flex">
                  {battleUi.lastInputDevice === 'gamepad'
                    ? 'Y'
                    : formatKeyCodeLabel(battleUi.keyBindings.endTurn)}
                </kbd>
              </span>
            </ShibuyaCtaButton>
          </div>
        </ShibuyaDeck>
      </section>

      <LoadoutModal run={run} combat={combat} activeTab={battleUi.backpackTab} controller={controller} />
      <RunMenuModal open={battleUi.runMenuOpen} run={run} muted={battleUi.muted} controller={controller} />
      <RetreatConfirmModal open={battleUi.retreatConfirmOpen} run={run} controller={controller} />
      {battleUi.guideOpen && (
        <Suspense fallback={null}>
          <GuideModal
            open={battleUi.guideOpen}
            lang={battleUi.lang}
            onChangeLang={controller.setLanguage}
            onClose={() => controller.toggleBattleGuide(false)}
          />
        </Suspense>
      )}
    </>
  );
}
