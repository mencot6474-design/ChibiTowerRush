import { useEffect, useRef, useState } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import {
  computeCombatEventSchedule,
  getActivePassives,
  getActiveSingularityLaw,
  getComboMilestoneThresholds,
  getComboPowerMultiplier,
  getEffectiveSkillApCost,
  getEffectiveSkillCooldown,
  getSkillCombatPreview,
  getSwitchShatterPreview,
} from '../../game/CombatEngine';
import type { CombatState, StatArchetype, StatusKind, StatusMap, TowerRunState } from '../../game/GameTypes';
import { getFleePreview } from '../../game/TowerRunEngine';
import { getBossPassiveById, getEliteTraitById } from '../../game/TowerSystemsCatalog';
import type { BattleUiState, GameController } from '../GameStore';
import { GuideModal } from '../components/GuideModal';
import { SkillIcon } from '../components/Icons';
import { hasOpenModalDialog } from '../components/Modal';
import { LoadoutModal, RetreatConfirmModal, RunMenuModal, RunTopBar } from '../components/RunOverlays';
import {
  ShibuyaApCore,
  ShibuyaCtaButton,
  ShibuyaDeck,
  ShibuyaEnemyBar,
  ShibuyaSkillCard,
  ShibuyaSquadSlot,
} from '../components/ShibuyaUiKit';
import { SlantedButton, SlantedPlate } from '../components/SlantedPlate';

/** Short label + text tone per status. */
const STATUS_LABELS: Record<StatusKind, { text: string; tone: string }> = {
  strUp: { text: 'STR+', tone: 'text-rose-300' },
  agiUp: { text: 'AGI+', tone: 'text-amber-200' },
  intUp: { text: 'INT+', tone: 'text-violet-300' },
  regen: { text: 'REGEN', tone: 'text-emerald-300' },
  counter: { text: 'CNTR', tone: 'text-amber-200' },
  chill: { text: 'CHILL', tone: 'text-cyan-200' },
  blind: { text: 'BLIND', tone: 'text-slate-300' },
  injury: { text: 'INJ', tone: 'text-rose-300' },
  dizzy: { text: 'DIZZY', tone: 'text-amber-200' },
  protectPierced: { text: 'PIERCE', tone: 'text-orange-300' },
  bleed: { text: 'BLEED', tone: 'text-rose-300' },
  curse: { text: 'CURSE', tone: 'text-purple-300' },
  strVuln: { text: 'STR VULN', tone: 'text-rose-300' },
  agiVuln: { text: 'AGI VULN', tone: 'text-amber-200' },
  intVuln: { text: 'INT VULN', tone: 'text-violet-300' },
  mhpVuln: { text: 'MHP VULN', tone: 'text-sky-300' },
  strSigil: { text: 'STR', tone: 'text-rose-300' },
  agiSigil: { text: 'AGI', tone: 'text-amber-200' },
  intSigil: { text: 'INT', tone: 'text-violet-300' },
  mhpSigil: { text: 'MHP', tone: 'text-sky-300' },
  strAction: { text: 'STR ACT', tone: 'text-rose-300' },
  agiAction: { text: 'AGI ACT', tone: 'text-amber-200' },
  intAction: { text: 'INT ACT', tone: 'text-violet-300' },
  mhpAction: { text: 'MHP ACT', tone: 'text-sky-300' },
};

const STAT_HEX: Record<StatArchetype | 'SKILL', string> = {
  STR: '#ff1e6e',
  AGI: '#f3e600',
  INT: '#a78bfa',
  MHP: '#00e5ff',
  SKILL: '#c084fc',
};

const COMBO_MILESTONE_HINT: Record<StatArchetype, { minor: string; major: string }> = {
  STR: { minor: '+STR/ACT/SGL', major: '165% PRC/+ACT' },
  AGI: { minor: '-1 CD/ACT', major: '-2CD/+ACT/FREE' },
  INT: { minor: '-1 CD/+SGL', major: '+1 AP/PRC/FREE' },
  MHP: { minor: 'HEAL/GRD/SGL', major: '30% CRUSH/CLN' },
};

function formatCompactSkillPreview(raw: string): string {
  return raw
    .replace(/\b(\d{4,})\b/g, (_, num: string) => {
      const n = Number(num);
      if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
      return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    })
    .replace(/\bPIERCE DMG\b/g, 'PIERCE')
    .replace(/\bBARRAGE ×(\d+)\b/g, 'BRG ×$1')
    .replace(/\bDETONATE ×(\d+) \(\+([^)]+) PIERCE\)/g, 'DET ×$1 (+$2)')
    .replace(/\bTIME SKIP ×(\d+) \(EoT \+ DoT\)/g, 'SKIP ×$1T')
    .replace(/\bOverheal→DMG\b/g, 'OH→DMG')
    .replace(/\bGuard\b/g, 'GRD')
    .replace(/\bcounter\b/g, 'CNTR')
    .replace(/\bstrUp\b/g, 'STR+')
    .replace(/\bagiUp\b/g, 'AGI+')
    .replace(/\bintUp\b/g, 'INT+')
    .replace(/\bstrVuln\b/g, 'STR VULN')
    .replace(/\bagiVuln\b/g, 'AGI VULN')
    .replace(/\bintVuln\b/g, 'INT VULN')
    .replace(/\bmhpVuln\b/g, 'MHP VULN')
    .replace(/\bstrSigil\b/g, 'STR SGL')
    .replace(/\bagiSigil\b/g, 'AGI SGL')
    .replace(/\bintSigil\b/g, 'INT SGL')
    .replace(/\bmhpSigil\b/g, 'MHP SGL')
    .replace(/\bprotectPierced\b/g, 'PIERCE')
    .replace(/\bCleanse (\d+)\b/g, 'CLNS $1')
    .replace(/\bcurse\b/g, 'CURSE')
    .replace(/\bbleed\b/g, 'BLEED')
    .replace(/\bchill\b/g, 'CHILL')
    .replace(/\bblind\b/g, 'BLIND')
    .replace(/\bdizzy\b/g, 'DIZZY')
    .replace(/\binjury\b/g, 'INJ')
    .replace(/\bregen\b/g, 'REGEN');
}

/** Splits a live skill summary into one headline number and one short tag for the compact tile. */
function extractCompactCardMetric(rawSummary: string): { primary: string; secondary: string } {
  const tokens = formatCompactSkillPreview(rawSummary).split(' · ').filter(Boolean);
  const first = tokens[0] ?? '';
  const m = first.match(/^([+-]?[\d.]+[KM]?(?:×\d+)?)\s*(.*)$/i);
  if (m) {
    const rest = m[2].trim();
    let secondary = rest && rest !== 'DMG' ? rest : '';
    if (!secondary && tokens[1]) secondary = tokens[1].replace(/\s*\([^)]*\)/g, '').trim();
    if (!secondary) secondary = rest || 'DMG';
    return { primary: m[1], secondary: secondary.slice(0, 10) };
  }
  return { primary: first.slice(0, 10), secondary: (tokens[1] ?? '').slice(0, 10) };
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

function ComboReadout({ combat, activeArchetype }: { combat: CombatState; activeArchetype: StatArchetype }) {
  const { activeStat, count } = combat.combo;
  if (!activeStat || count <= 0) {
    return (
      <div
        className="shb-combo-plate flex h-[54px] min-w-0 flex-col justify-center px-2.5 py-1.5"
        style={{ borderLeftWidth: '4px', borderLeftColor: STAT_HEX[activeArchetype] }}
      >
        <div className="relative z-10 flex items-center justify-between gap-1">
          <span className="ns-font-comic text-[9.5px] leading-none tracking-[0.06em] text-[#f3e600] uppercase">
            COMBO
          </span>
          <span className="ctr-font-mono text-[7.5px] font-black tracking-wider text-[#00e5ff] uppercase">READY</span>
        </div>
        <div className="relative z-10 mt-1 truncate text-[8.5px] leading-none font-bold text-white">
          Chain <span style={{ color: STAT_HEX[activeArchetype] }}>{activeArchetype}</span> or swap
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
  const nextTarget = count + nextDist;
  const stepSpan = nextIsBreak ? 10 : nextIsMajor ? major : minor;
  const filled = Math.max(1, stepSpan - nextDist);
  const bonusLabel = nextIsBreak
    ? 'BREAK! DISPEL -1CD'
    : nextIsMajor
      ? COMBO_MILESTONE_HINT[activeStat].major
      : COMBO_MILESTONE_HINT[activeStat].minor;
  const statColor = STAT_HEX[activeStat];
  const barSegments = Math.min(6, stepSpan);
  const filledSegments =
    stepSpan <= 6 ? filled : Math.max(1, Math.min(barSegments, Math.round((filled / stepSpan) * barSegments)));

  return (
    <div
      className="shb-combo-plate flex h-[54px] min-w-0 flex-col justify-center px-2.5 py-1.5"
      style={{ borderLeftWidth: '4px', borderLeftColor: statColor }}
    >
      <div className="relative z-10 flex items-center justify-between gap-1">
        <span className="ns-font-comic truncate text-[10.5px] leading-none tracking-wide" style={{ color: statColor }}>
          {activeStat} ×{count}
        </span>
        {multPct > 0 ? (
          <span className="ctr-font-mono shrink-0 bg-[#f3e600] px-1 py-[1px] text-[7px] leading-none font-black text-[#06070b]">
            +{multPct}%
          </span>
        ) : (
          <span className="ctr-font-mono shrink-0 text-[7px] leading-none font-black text-slate-300">CHAIN</span>
        )}
      </div>
      <div className="relative z-10 mt-1 flex w-full gap-[2px]">
        {Array.from({ length: barSegments }).map((_, i) => (
          <span
            key={i}
            className="h-[4px] flex-1 -skew-x-10 border border-[#06070b]"
            style={{ background: i < filledSegments ? statColor : 'rgba(255,255,255,0.18)' }}
          />
        ))}
      </div>
      <div className="ctr-font-mono relative z-10 mt-1 truncate text-[7px] leading-none font-bold text-slate-200">
        {count}/{nextTarget} {bonusLabel}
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
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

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
  const bannerBorder =
    battleUi.lastActionTone === 'epic'
      ? 'shadow-[3px_3px_0_#f3e600] text-[#f3e600]'
      : battleUi.lastActionTone === 'crimson'
        ? 'shadow-[3px_3px_0_#ff1e6e] text-rose-300'
        : battleUi.lastActionTone === 'lime'
          ? 'shadow-[3px_3px_0_#f3e600] text-[#f3e600]'
          : 'shadow-[3px_3px_0_#00e5ff] text-sky-300';

  const activeDef = getChibiById(combat.slots[combat.activeSlotIndex].chibiId);
  const canBasic = combat.ap >= 1;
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

  const intentPrimaryIsDamage = enemy.intent.damage > 0 || isNuke;
  const intentPrimaryValueText =
    enemy.intent.damage > 0
      ? `${enemy.intent.damage.toLocaleString('en-US')}${enemy.intent.hits > 1 ? ` ×${enemy.intent.hits}` : ''}`
      : `+${enemy.intent.guard.toLocaleString('en-US')} GRD`;
  const intentPrimaryWidth = Math.ceil(40 + (enemy.intent.label.length + intentPrimaryValueText.length) * 6.2);
  const intentSecondaryLabel = enemy.intent.status
    ? STATUS_LABELS[enemy.intent.status]?.text ?? enemy.intent.status
    : '';
  const intentSecondaryWidth = enemy.intent.status
    ? Math.ceil(38 + (intentSecondaryLabel.length + String(enemy.intent.statusStacks ?? 1).length) * 6.2)
    : 0;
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
  const rightModifiersWidth =
    (bossPassive || eliteTrait ? Math.min(126, Math.ceil(38 + passiveBadgeLabel.length * 5.6)) : 0) +
    (activeAnomalies.length > 0 ? 40 : 0) +
    (activeBlessings.length > 0 ? 40 : 0) +
    (activeCurses.length > 0 ? 40 : 0);
  // Safe single-row budget for 390px viewport so Intent + Statuses + Boss Passive/Modifiers NEVER wrap to row 2
  const enemyStatusBudgetPx = Math.max(
    36,
    356 -
      intentPrimaryWidth -
      (intentSecondaryWidth > 0 ? intentSecondaryWidth + 5 : 0) -
      (rightModifiersWidth > 0 ? rightModifiersWidth + 8 : 0) -
      5,
  );

  return (
    <>
      {lowHp && <div aria-hidden="true" className="ns-low-hp-vignette" />}
      <RunTopBar run={run} scrollLabel={`B${run.floor}F`} saveNotice={battleUi.saveNotice} hideRunStrip showVitals={false} controller={controller} />

      {/* ── Enemy: Pure-Code Shibuya Vector Enemy Telemetry Bar docked snugly beneath Top Bar ── */}
      <div className="pointer-events-auto relative z-20 -mt-0.5 px-2">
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
        />

        {/* Strict Single-Row Utility Strip below Enemy Bar: Left = Intent + Statuses | Right = Boss Passive & Modifiers */}
        <div className="mt-1.5 flex flex-nowrap items-center justify-between gap-1 px-0.5">
          <div className="flex min-w-0 flex-nowrap items-center gap-1">
            <SlantedPlate
              variant={intentPrimaryIsDamage ? 'crimson' : 'sky'}
              className={`h-[21px] shrink-0 pr-2.5 pl-3.5 text-[9.5px] leading-none font-bold ${
                isNuke ? 'nt-nuke-glow' : ''
              }`}
            >
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <img
                  src={artUrl(
                    isNuke ? ART_MANIFEST.hud.enemyNuke : enemy.intent.damage > 0 ? ART_MANIFEST.stats.STR : ART_MANIFEST.stats.MHP,
                  )}
                  className="h-3 w-3 shrink-0 object-contain"
                  alt=""
                />
                <span className="text-white">{enemy.intent.label}</span>
                <span className="ctr-font-mono font-extrabold text-rose-200">{intentPrimaryValueText}</span>
              </span>
            </SlantedPlate>

            {enemy.intent.status && (
              <SlantedPlate
                variant="sky"
                className="h-[21px] shrink-0 pr-2.5 pl-3.5 text-[9.5px] leading-none font-bold"
              >
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <img
                    src={artUrl(ART_MANIFEST.statuses[enemy.intent.status])}
                    className="h-3 w-3 shrink-0 object-contain"
                    alt=""
                  />
                  <span className="text-sky-200">{intentSecondaryLabel}</span>
                  <span className="ctr-font-mono font-extrabold text-white">
                    {enemy.intent.statusStacks ?? 1}
                  </span>
                </span>
              </SlantedPlate>
            )}

            {hasEnemyStatuses && (
              <StatusRow
                statuses={enemy.statuses}
                compact
                maxItems={3}
                maxWidthPx={enemyStatusBudgetPx}
                overflowOpen={enemyStatusesOpen}
                onToggleOverflow={() => {
                  setBossIntelOpen(false);
                  setEnemyStatusesOpen((cur) => !cur);
                }}
              />
            )}
          </div>

          {(bossPassive || eliteTrait || activeAnomalies.length > 0 || activeBlessings.length > 0 || activeCurses.length > 0) && (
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
                  className={`h-[21px] min-w-0 max-w-[126px] shrink ${bossPassive ? 'pr-2.5 pl-3.5' : 'px-2.5'}`}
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
                  className="h-[21px] shrink-0 pr-2 pl-3"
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
                  className="h-[21px] shrink-0 px-2.5"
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
                  className="h-[21px] shrink-0 pr-2 pl-3"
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

        {/* Floating Enemy Statuses Tray (out-of-flow when +N is tapped) */}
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

        {/* Floating Boss / Elite Intel Overlay (out-of-flow so stage never shifts) */}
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

      {/* ── Action callout (positioned out-of-flow so dock never shifts) ── */}
      {battleUi.lastActionLabel && (
        <div className="pointer-events-none absolute inset-x-0 top-[168px] z-30 flex justify-center">
          <div className={`nt-callout ${bannerBorder}`}>
            <div className="ns-battle-callout flex flex-col items-center px-5 py-1 leading-none">
              {battleUi.lastActionTag && (
                <span className="text-[8px] font-extrabold tracking-[0.22em] uppercase opacity-85">
                  {battleUi.lastActionTag}
                </span>
              )}
              <span className="ns-font-comic mt-0.5 text-[13px] tracking-[0.08em] text-white uppercase">
                {battleUi.lastActionLabel}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Command dock ── */}
      <section className="pointer-events-auto relative mt-auto flex flex-col gap-1.5">
        {inspectedSlot && inspectedDef && inspectedPreview && (
          <div className="jm-pop-in absolute inset-x-1 bottom-full z-40 mb-1.5 flex h-[126px] flex-col border-2 border-white bg-[#090b10]/96 px-3 py-2.5 shadow-[4px_4px_0_#f3e600]">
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
                      : `${getEffectiveSkillApCost(combat, inspectedDef.apCost)} AP`}
                  </span>
                  <span>
                    · CD {getEffectiveSkillCooldown(inspectedDef.cooldown, inspectedSlot)}T
                    {(inspectedSlot.cooldownReduction ?? 0) > 0 ? '★' : ''}
                  </span>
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
            <div className="ctr-font-mono mt-1.5 shrink-0 truncate text-[10px] leading-snug font-bold text-[#f3e600]">
              {formatCompactSkillPreview(inspectedPreview.liveSummary)}
            </div>
            <div className="ctr-scroll-region mt-1 min-h-0 flex-1 overflow-y-auto text-[10px] leading-snug text-slate-200">
              {inspectedDef.description}
            </div>
            <div className="mt-1 shrink-0 text-[8.5px] font-semibold text-slate-400">
              Tap another skill to inspect · ✕ to return
            </div>
          </div>
        )}

        {fleeConfirmOpen && fleePreview.allowed && (
          <div
            data-combat-hotkey-block="true"
            className="jm-pop-in absolute inset-x-1 bottom-full z-40 mb-1.5 flex items-center justify-between gap-2 border-2 border-[#ff1e6e] bg-[#160710]/96 px-3 py-2 text-white shadow-[3px_3px_0_#070709]"
          >
            <div className="min-w-0 text-[9.5px] leading-snug">
              <div className="ns-font-comic text-[11px] text-[#ff1e6e] uppercase">TACTICAL ESCAPE?</div>
              <div className="ctr-font-mono text-[8.5px] text-slate-200">
                Cost: {fleePreview.goldCost > 0 ? `-${fleePreview.goldCost}G` : `-${fleePreview.hpCost} HP`} · Odds{' '}
                {fleePreview.successPct}% (Same floor · 0 loot · 1×/turn)
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFleeConfirmOpen(false)}
                className="ns-battle-skew-badge h-7 px-2 text-[9px] font-black text-slate-200"
              >
                <span>STAY</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFleeConfirmOpen(false);
                  controller.fleeBattle();
                }}
                className="ns-battle-skew-badge h-7 border-[#ff1e6e] bg-[#ff1e6e] px-2.5 text-[9px] font-black text-white"
              >
                <span>FLEE</span>
              </button>
            </div>
          </div>
        )}

        {/* Party relay · (player statuses above combo & AP) — unified Pure-Vector Shibuya floating bar */}
        <div className="flex items-end gap-1.5 px-1.5">
          <div className="flex shrink-0 items-end gap-1.5">
            {combat.slots.map((slot, idx) => {
              const def = getChibiById(slot.chibiId);
              const isActive = combat.activeSlotIndex === idx;
              const canSwitch = !isActive && combat.ap >= combat.switchCost;
              const shatter = getSwitchShatterPreview(combat, idx as 0 | 1 | 2);
              const hasShatter = !isActive && shatter.stacks > 0;
              const isCross =
                canSwitch &&
                combat.combo.activeStat !== null &&
                combat.combo.count >= 2 &&
                combat.combo.activeStat !== def.archetype;
              const costLabel = isActive ? 'ACTIVE' : combat.switchCost === 0 ? 'FREE' : `${combat.switchCost} AP`;

              return (
                <div
                  key={`${idx}-${slot.chibiId}`}
                  data-tutorial-target={idx === 1 ? 'squad-1' : undefined}
                  className="shrink-0"
                >
                  <ShibuyaSquadSlot
                    portraitUrl={chibiIdleUrl(slot.chibiId)}
                    alt=""
                    archetype={def.archetype}
                    isActive={isActive}
                    canSwitch={canSwitch}
                    actionLocked={battleUi.actionLocked}
                    costLabel={costLabel}
                    shatterStacks={shatter.stacks}
                    isCross={isCross}
                    ariaLabel={`${def.name} (${def.archetype}) · Switch ${combat.switchCost} AP${
                      hasShatter ? ` · Shatter ×${shatter.stacks}` : ''
                    }`}
                    onClick={() => controller.switchSlot(idx as 0 | 1 | 2)}
                  />
                </div>
              );
            })}
          </div>

          <div className="relative flex min-w-0 flex-1 flex-col gap-1">
            {playerStatusesOpen && hasPlayerStatuses && (
              <div className="jm-pop-in absolute right-0 bottom-full z-30 mb-1.5 w-[210px] border-2 border-white bg-[#090b10]/96 px-2.5 py-2 shadow-[3px_3px_0_#070709]">
                <div className="flex items-center justify-between gap-2">
                  <span className="ns-font-comic text-[10px] tracking-wider text-[#00e5ff] uppercase">
                    ACTIVE BUFFS
                  </span>
                  <button
                    type="button"
                    aria-label="Close Active Buffs"
                    onClick={() => setPlayerStatusesOpen(false)}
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
            {hasPlayerStatuses && (
              <div className="flex flex-nowrap items-center justify-end gap-1">
                <StatusRow
                  statuses={combat.playerStatuses}
                  compact
                  maxItems={3}
                  maxWidthPx={184}
                  overflowOpen={playerStatusesOpen}
                  onToggleOverflow={() => setPlayerStatusesOpen((cur) => !cur)}
                />
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <div data-tutorial-target="combo-plate" className="min-w-0 flex-1">
                <ComboReadout combat={combat} activeArchetype={activeDef.archetype} />
              </div>
              <ShibuyaApCore ap={combat.ap} />
            </div>
          </div>
        </div>

        {/* Bottom Pure-Code Shibuya Neo-Pop Command Console */}
        <ShibuyaDeck accentColor={lowHp ? '#ff1e5a' : '#f3e600'} innerClassName="gap-2">
          {/* Vitals Header Row */}
          <div>
            <div className="flex items-center gap-1.5">
              <div className="flex min-w-0 flex-1 items-baseline justify-between gap-1.5">
                <span className="ns-font-comic truncate text-[12px] leading-none tracking-wide text-white uppercase">
                  {activeDef.name}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {shownPlayerGuard > 0 && (
                    <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#00e5ff]">
                      +{shownPlayerGuard.toLocaleString('en-US')} GRD
                    </span>
                  )}
                  {lowHp && (
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="ns-low-hp-heart h-3 w-3 shrink-0 text-[#ff1e6e] drop-shadow-[0_0_4px_rgba(255,30,110,0.8)]"
                      fill="currentColor"
                    >
                      <path d="M8 14s-5.6-3.5-6.7-7.1C.5 4.4 2.2 2 4.7 2c1.4 0 2.6.8 3.3 2 .7-1.2 1.9-2 3.3-2 2.5 0 4.2 2.4 3.4 4.9C13.6 10.5 8 14 8 14Z" />
                    </svg>
                  )}
                  <span
                    className={`ctr-font-mono text-[10px] leading-none font-black ${
                      lowHp ? 'text-rose-300' : 'text-white'
                    }`}
                  >
                    {shownPlayerHp.toLocaleString('en-US')}
                    <span className="font-semibold text-white/50">/{combat.playerMaxHp.toLocaleString('en-US')}</span>
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {fleePreview.allowed && (
                  <button
                    type="button"
                    aria-label="Tactical Flee"
                    onClick={() => setFleeConfirmOpen((cur) => !cur)}
                    className={`ctr-touch-expand ctr-font-mono inline-flex h-[18px] -skew-x-10 items-center justify-center border px-1.5 text-[7.5px] leading-none font-black uppercase transition ${
                      fleeConfirmOpen
                        ? 'border-white bg-[#ff1e5a] text-white'
                        : 'border-rose-400/60 bg-[#1a0b14] text-rose-300 hover:border-rose-300 hover:text-white'
                    }`}
                  >
                    <span className="skew-x-10">FLEE</span>
                  </button>
                )}
                <span className="ctr-font-mono inline-flex h-[18px] -skew-x-10 items-center justify-center border border-white/35 bg-[#101624] px-1.5 text-[8px] leading-none font-black text-slate-100">
                  <span className="skew-x-10">T{combat.turn}</span>
                </span>
                <button
                  type="button"
                  aria-label="Skill details"
                  aria-pressed={inspectIdx !== null}
                  onClick={() => setInspectIdx((cur) => (cur !== null ? null : 0))}
                  className={`ctr-touch-expand ctr-font-mono inline-flex h-[18px] w-[20px] -skew-x-10 items-center justify-center border text-[9px] leading-none font-black italic transition ${
                    inspectIdx !== null
                      ? 'border-black bg-[#f3e600] text-[#06070b]'
                      : 'border-[#00e5ff]/60 bg-[#091826] text-[#00e5ff] hover:border-[#f3e600] hover:text-[#f3e600]'
                  }`}
                >
                  <span className="skew-x-10">i</span>
                </button>
              </div>
            </div>

            {/* Skewed Green Player HP Bar + Delayed Gold Damage Trail + Cyan Guard Overlay */}
            <div className="ns-battle-hp-track mt-1.5 h-[8px] w-full border border-white/80">
              <div className="ns-battle-hp-trail" style={{ width: `${playerTrailPct}%` }} />
              <div
                className={lowHp ? 'ns-battle-hp-fill-low' : 'ns-battle-hp-fill-player'}
                style={{ width: `${playerHpPct}%` }}
              />
              {shownPlayerGuard > 0 && (
                <div
                  className="ns-battle-guard-fill absolute bottom-0 left-0 z-[2]"
                  style={{ width: `${playerGuardPct}%`, height: '3px' }}
                />
              )}
            </div>
          </div>

          {/* 4 Pure-Code Shibuya Skill Cards */}
          <div className="grid grid-cols-4 gap-1.5">
            {combat.skills.map((slot, idx) => {
              const def = getSkillById(slot.skillId);
              const preview = getSkillCombatPreview(combat, slot);
              const metric = extractCompactCardMetric(preview.liveSummary);
              const onCd = slot.currentCooldown > 0;
              const liveApCost = getEffectiveSkillApCost(combat, def.apCost);
              const apTaxed = !def.consumeAllAp && liveApCost > def.apCost;
              const canCast = !onCd && combat.ap >= liveApCost;
              const isInspected = inspectIdx === idx;
              const accent = STAT_HEX[def.archetype];
              const highlightTone = isInspected
                ? 'inspect'
                : canCast && preview.comboRelation === 'cross'
                  ? 'cross'
                  : canCast && preview.comboRelation === 'continue'
                    ? 'chain'
                    : null;

              let comboTag: string | null = null;
              let comboTagClass = 'bg-[#f3e600] text-[#06070b]';
              if (canCast) {
                if (preview.comboRelation === 'cross') {
                  comboTag = preview.willGuardBreak ? 'BRK' : 'CRS';
                  comboTagClass = preview.willGuardBreak ? 'bg-[#ff1e5a] text-white' : 'bg-[#00e5ff] text-[#06070b]';
                } else if (def.comboBlend && preview.comboSteps > 0) {
                  comboTag = `+${preview.comboSteps}B`;
                  comboTagClass = 'bg-[#a78bfa] text-[#06070b]';
                } else if (preview.comboRelation === 'continue' || preview.comboSteps >= 2) {
                  comboTag = `+${preview.comboSteps}`;
                  comboTagClass =
                    preview.comboRelation === 'continue'
                      ? 'bg-[#f3e600] text-[#06070b]'
                      : 'bg-[#090b10]/90 text-[#f3e600]';
                }
              }

              return (
                <div
                  key={`${idx}-${slot.skillId}`}
                  data-tutorial-target={idx === 0 ? 'skill-0' : undefined}
                  className="min-w-0"
                >
                  <ShibuyaSkillCard
                    apLabel={def.consumeAllAp ? 'ALL' : String(liveApCost)}
                    apTaxed={apTaxed}
                    comboTag={comboTag}
                    comboTagClass={comboTagClass}
                    icon={
                      <SkillIcon
                        skillId={slot.skillId}
                        className="h-7 w-7 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                      />
                    }
                    cooldown={slot.currentCooldown}
                    primaryMetric={metric.primary}
                    secondaryMetric={metric.secondary}
                    accentHex={accent}
                    highlightTone={highlightTone}
                    disabled={(!canCast || battleUi.actionLocked) && inspectIdx === null}
                    dimmed={!canCast && !isInspected}
                    actionLocked={battleUi.actionLocked && !isInspected}
                    ariaLabel={`${def.name} Lv.${slot.level}: ${def.description}`}
                    onPointerDown={() => {
                      clearLongPress();
                      longPressFiredRef.current = false;
                      longPressTimerRef.current = window.setTimeout(() => {
                        longPressFiredRef.current = true;
                        setInspectIdx(idx);
                      }, 320);
                    }}
                    onPointerUp={clearLongPress}
                    onPointerCancel={clearLongPress}
                    onPointerLeave={clearLongPress}
                    onClick={() => {
                      if (longPressFiredRef.current) {
                        longPressFiredRef.current = false;
                        return;
                      }
                      if (inspectIdx !== null) {
                        setInspectIdx(idx);
                        return;
                      }
                      if (canCast && !battleUi.actionLocked) controller.castSkill(idx);
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* Dual Comic Action Bar: Cyber-Yellow STRIKE + Hot-Pink END TURN */}
          <div className="grid grid-cols-[1.45fr_1fr] gap-2 px-1 pb-1">
            <ShibuyaCtaButton
              variant="yellow"
              disabled={!canBasic || battleUi.actionLocked}
              onClick={controller.basicAttack}
              className="h-[40px] px-3"
            >
              <span className="flex w-full items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <img
                    src={artUrl(ART_MANIFEST.stats[activeDef.archetype])}
                    className="h-4 w-4 shrink-0 rounded-[2px] bg-[#06070b]/90 p-[1.5px] object-contain"
                    alt=""
                  />
                  <span className="ns-font-comic text-[13.5px] leading-none tracking-[0.04em] text-[#06070b] uppercase">
                    STRIKE
                  </span>
                </span>
                <span className="ctr-font-mono bg-[#06070b] px-1.5 py-[2px] text-[8px] leading-none font-black text-[#f3e600]">
                  1 AP
                </span>
              </span>
            </ShibuyaCtaButton>

            <ShibuyaCtaButton
              variant="pink"
              data-tutorial-target="end-turn"
              disabled={battleUi.actionLocked}
              onClick={controller.endTurn}
              className="h-[40px] px-3"
            >
              <span className="ns-font-comic flex items-center gap-1 whitespace-nowrap text-[11.5px] leading-none tracking-[0.06em] text-white uppercase">
                END TURN
                <span className="text-[#f3e600]">›</span>
              </span>
            </ShibuyaCtaButton>
          </div>
        </ShibuyaDeck>
      </section>

      <LoadoutModal run={run} combat={combat} activeTab={battleUi.backpackTab} controller={controller} />
      <RunMenuModal open={battleUi.runMenuOpen} run={run} muted={battleUi.muted} controller={controller} />
      <RetreatConfirmModal open={battleUi.retreatConfirmOpen} run={run} controller={controller} />
      <GuideModal open={battleUi.guideOpen} onClose={() => controller.toggleBattleGuide(false)} />
    </>
  );
}
