import type { ReactNode } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { computeSquadResonance, getChibiById } from '../../game/ChibiCatalog';
import { getEffectiveSkillCooldown, getEffectiveStat } from '../../game/CombatEngine';
import {
  SECTOR_PACING_BEATS,
  SKILL_MOD_LABELS,
  getAscensionModifierById,
  getChapterModifier,
  getExtractionRetention,
  getShrineSkillModForSlot,
  getShrineTransmutedSkillId,
} from '../../game/TowerRunEngine';
import { computeSynergyBonuses, getEquipmentById, TRAIT_SYNERGY_META } from '../../game/EquipmentCatalog';
import type { CombatState, TowerRunState } from '../../game/GameTypes';
import { MAX_ACTIVE_RELICS, getRelicById } from '../../game/RelicCatalog';
import {
  computePactLootBonusPct,
  getRunBlessingById,
  getRunCurseById,
  getTowerAnomalyById,
  getTowerPactById,
} from '../../game/TowerSystemsCatalog';
import type { BackpackTab, GameController, SkillPickerMode } from '../GameStore';
import { AbilityEffectPills, RelicEffectPill } from './EffectPills';
import { EquipmentIcon, ModifierIcon, RelicIcon, SkillIcon } from './Icons';
import { ModalBackdrop } from './Modal';
import { ShibuyaChoiceRow, ShibuyaCtaButton, ShibuyaDeck, ShibuyaRibbon } from './ShibuyaUiKit';
import { SlantedButton, SlantedPlate } from './SlantedPlate';

const SECTOR_BEAT_COLOR: Record<(typeof SECTOR_PACING_BEATS)[number]['anchor'], string> = {
  opener: '#38bdf8',
  shop: '#f3e600',
  elite: '#fb923c',
  rest: '#34d399',
  boss: '#ff1e5a',
  flex: '#64748b',
};

export function RunTopBar({
  run,
  scrollLabel,
  saveNotice,
  eventNotice,
  hideRunStrip = false,
  showVitals = false,
  controller,
}: {
  run: TowerRunState;
  scrollLabel?: string;
  saveNotice?: string | null;
  eventNotice?: string | null;
  hideRunStrip?: boolean;
  showVitals?: boolean;
  controller: GameController;
}) {
  const isNightmare = run.difficulty === 'nightmare';
  const floorText = `${isNightmare ? 'NM·' : ''}${scrollLabel ?? `B${run.floor}F`}`;
  const hpPct = Math.max(0, Math.min(100, Math.round((run.hp / Math.max(1, run.maxHp)) * 100)));
  const chapterMod = getChapterModifier(run.backdropId);
  const cycleLabel = (run.ascensionCycle ?? 0) > 0 ? `·C${(run.ascensionCycle ?? 0) + 1}` : '';
  const chapterBase = (run.chapter - 1) * 10;
  const curPos = ((run.floor - 1) % 10) + 1;
  const nextAnchor = SECTOR_PACING_BEATS.find(
    (b) => b.pos > curPos && b.anchor !== 'flex' && b.anchor !== 'opener',
  );

  return (
    <div className="shb-top-scrim pointer-events-none relative z-20 flex shrink-0 flex-col gap-1.5 px-2 pt-1.5 pb-2 desktop:px-6 desktop:pt-2.5">
      {/* Row 1: Uniform 30px Top Telemetry Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[1080px]">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {/* Neo-Shibuya Armored Floor Emblem */}
          <div
            className={`relative flex h-[30px] shrink-0 -skew-x-10 items-center justify-center border-2 px-2.5 shadow-[2.5px_2.5px_0_#06070b] ${
              isNightmare
                ? 'border-[#ff1e5a] bg-[#240914]'
                : 'border-[#06070b] bg-[#f3e600]'
            }`}
          >
            <span
              className={`ns-font-comic skew-x-10 whitespace-nowrap leading-none tracking-tight uppercase italic ${
                isNightmare
                  ? 'text-[11px] text-[#ff4d7d]'
                  : floorText.length >= 5
                    ? 'text-[11px] text-[#06070b]'
                    : 'text-[13px] text-[#06070b]'
              }`}
            >
              {floorText}
            </span>
          </div>

          {/* Unified Neo-Shibuya Slanted Currency Deck */}
          <div className="tower-hud-currency h-[30px] min-w-0 flex-1 justify-around px-2.5 desktop:max-w-[360px]">
            <div className="ctr-font-mono flex w-full items-center justify-around gap-1.5 text-[9.5px] font-black leading-none">
              <span className="flex min-w-0 items-center gap-1 text-[#f3e600]">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.iconGold)}
                  className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                  alt="Gold"
                />
                <span className="truncate">{run.gold.toLocaleString('en-US')}</span>
              </span>
              <span className="h-3 w-px shrink-0 bg-white/20" />
              <span className="flex min-w-0 items-center gap-0.5 text-[#00e5ff]">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                  className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                  alt="Gems"
                />
                <span className="truncate">+{run.earnedGems.toLocaleString('en-US')}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right Action Buttons: Tactile Armored Bag & Pause Menu */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Inspect Loadout and Stats"
            onClick={() => controller.openBackpack('gear')}
            className="tower-hud-icon-btn ctr-touch-expand flex h-[30px] items-center gap-1 px-2 hover:border-[#00e5ff] hover:brightness-115"
          >
            <img
              src={artUrl(ART_MANIFEST.hud.backpack)}
              alt=""
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 object-contain"
            />
            <span className="ctr-font-mono text-[9.5px] font-black leading-none text-white">
              {run.equippedGear.length}/6
            </span>
          </button>

          <button
            type="button"
            aria-label="Mission Menu"
            onClick={() => controller.toggleRunMenu(true)}
            className="tower-hud-icon-btn ctr-touch-expand h-[30px] w-[30px] hover:border-[#f3e600] hover:brightness-115"
          >
            <span className="flex flex-col items-center justify-center gap-[2.5px]">
              <span className="h-[2px] w-3.5 bg-white" />
              <span className="h-[2px] w-3.5 bg-[#f3e600]" />
              <span className="h-[2px] w-3.5 bg-white" />
            </span>
          </button>
        </div>
      </header>

      {/* Row 2: Unified Squad Vitals & 10-Beat Sector Progress Strip (Inverted Thumb-Zone Architecture) */}
      {showVitals && (
        <section
          aria-label="Squad Status and Sector Progress"
          className="shb-vitals-bar pointer-events-auto flex flex-col gap-1.5 px-2 py-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[780px]"
        >
          <div className="flex items-center gap-2">
            {/* Compact Squad Portraits — tap to inspect full loadout */}
            <button
              type="button"
              aria-label="Inspect Squad Loadout"
              onClick={() => controller.openBackpack('gear')}
              className="flex shrink-0 items-end gap-1 transition hover:brightness-115 active:scale-95"
            >
              {run.slots.map((slot, idx) => {
                const def = getChibiById(slot.chibiId);
                const isLead = idx === 0;
                return (
                  <span
                    key={`${idx}-${slot.chibiId}`}
                    className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[#070910] shadow-[1.5px_1.5px_0_#06070b] ${
                      isLead
                        ? 'h-[32px] w-[32px] border-2 border-[#f3e600]'
                        : 'h-[26px] w-[26px] border border-white/65 opacity-90'
                    }`}
                  >
                    <img
                      src={chibiIdleUrl(slot.chibiId)}
                      className="h-[118%] w-[118%] translate-y-[4%] object-contain object-top"
                      alt={def.name}
                    />
                  </span>
                );
              })}
            </button>

            {/* LV, Chapter Name, HP Readout & Skewed HP Bar */}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-1.5 leading-none">
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="ns-font-comic shrink-0 text-[10.5px] tracking-wider text-white uppercase">
                    LV <span className="text-[#f3e600]">{run.runLevel}</span>
                  </span>
                  <span className="ctr-font-mono inline-flex shrink-0 items-center bg-[#f3e600] px-1.5 py-[3px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                    CH.{run.chapter}
                    {cycleLabel}
                  </span>
                  <span className="truncate text-[8.5px] font-bold text-slate-200">{chapterMod.name}</span>
                </div>
                <span className="ctr-font-mono shrink-0 text-[9.5px] font-black text-white">
                  {run.hp.toLocaleString('en-US')}
                  <span className="font-semibold text-white/55">/{run.maxHp.toLocaleString('en-US')}</span>
                </span>
              </div>

              <div className="ns-run-hp-track mt-1 h-[7px]">
                <div
                  className={`ns-run-hp-fill ${
                    hpPct <= 25 ? 'ns-run-hp-fill-low' : 'ns-run-hp-fill-healthy'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 10-Beat Sector Pacing Bar + Next Anchor (guaranteed clear layout, zero clipping) */}
          <div data-tutorial-target="sector-gauge" className="flex items-center gap-2 border-t border-white/12 pt-1">
            <div
              aria-label={`Sector ${run.chapter} progress: ${curPos} of 10`}
              className="grid min-w-0 flex-1 grid-cols-10 gap-[3px]"
            >
              {SECTOR_PACING_BEATS.map((beat) => {
                const isCur = beat.pos === curPos;
                const isPast = beat.pos < curPos;
                const col = SECTOR_BEAT_COLOR[beat.anchor];
                return (
                  <span
                    key={beat.pos}
                    title={`B${chapterBase + beat.pos}F · ${beat.shortLabel}`}
                    className={`-skew-x-12 transition-all ${
                      isCur ? 'h-[6px] ring-1 ring-white' : 'h-[4px] self-center'
                    }`}
                    style={{
                      backgroundColor: isCur ? '#ffffff' : isPast ? 'rgba(148,163,184,0.28)' : col,
                      opacity: isPast ? 0.45 : isCur ? 1 : beat.anchor === 'flex' ? 0.55 : 0.95,
                    }}
                  />
                );
              })}
            </div>
            <span className="ctr-font-mono shrink-0 text-[7.5px] leading-none font-black tracking-wide uppercase">
              {nextAnchor ? (
                <span style={{ color: SECTOR_BEAT_COLOR[nextAnchor.anchor] }}>
                  NEXT {nextAnchor.shortLabel} B{chapterBase + nextAnchor.pos}F
                </span>
              ) : (
                <span className="text-[#ff1e5a]">BOSS B{run.floor}F</span>
              )}
            </span>
          </div>
        </section>
      )}

      {/* Row 3: Active Run Modifiers Strip (Pacts / Rules / Laws / Blessings / Curses) */}
      {!hideRunStrip && (() => {
        const pacts = run.activePacts ?? [];
        const laws = run.ascensionModifiers ?? [];
        const anomalies = run.activeAnomalies ?? [];
        const curses = run.curses ?? [];
        const blessings = (run.blessings ?? []).filter((b) => b.remainingCombats > 0);
        if (
          pacts.length === 0 &&
          laws.length === 0 &&
          anomalies.length === 0 &&
          curses.length === 0 &&
          blessings.length === 0
        ) {
          return null;
        }
        return (
          <div className="pointer-events-auto flex w-full flex-wrap items-center gap-1 px-0.5 desktop:mx-auto desktop:max-w-[780px] desktop:justify-center">
            {pacts.length > 0 && (
              <SlantedButton
                variant="crimson"
                strokeColor="#ff1e6e"
                onClick={() => controller.openBackpack('status')}
                aria-label={`Active Tower Pacts: ${pacts.length} (+${computePactLootBonusPct(pacts)}% Loot)`}
                className="h-[22px] pr-2.5 pl-3"
              >
                <span className="inline-flex items-center gap-1">
                  <ModifierIcon
                    modifierKey={getTowerPactById(pacts[0]).icon}
                    className="h-3.5 w-3.5 shrink-0 object-contain"
                    alt="Pacts"
                  />
                  <span className="ns-font-comic text-[9px] leading-none tracking-wide text-[#ffd426] uppercase">
                    {pacts.length}P +{computePactLootBonusPct(pacts)}%
                  </span>
                </span>
              </SlantedButton>
            )}
            {anomalies.map((aid) => {
              const a = getTowerAnomalyById(aid);
              return (
                <SlantedButton
                  key={aid}
                  variant="sky"
                  strokeColor={a.accentHex}
                  onClick={() => controller.openBackpack('status')}
                  aria-label={`Sector Rule: ${a.name}`}
                  className="h-[22px] pr-2.5 pl-3"
                >
                  <span className="inline-flex items-center gap-1">
                    <ModifierIcon
                      modifierKey={a.icon}
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                      alt={a.name}
                    />
                    <span className="ns-font-comic text-[9px] leading-none tracking-wide uppercase" style={{ color: a.accentHex }}>
                      {a.badge}
                    </span>
                  </span>
                </SlantedButton>
              );
            })}
            {laws.map((lid) => {
              const law = getAscensionModifierById(lid);
              return (
                <SlantedButton
                  key={lid}
                  variant="goldOutline"
                  strokeColor="#f472b6"
                  onClick={() => controller.openBackpack('status')}
                  aria-label={`Tower Law: ${law.name}`}
                  className="h-[22px] px-2.5"
                >
                  <span className="inline-flex items-center gap-1">
                    <ModifierIcon
                      modifierKey={law.icon ?? `law-${law.id}`}
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                      alt={law.name}
                    />
                    <span className="ns-font-comic text-[8.5px] leading-none tracking-wide text-pink-200 uppercase">
                      {law.name.split(' ')[0]}
                    </span>
                  </span>
                </SlantedButton>
              );
            })}
            {blessings.map((b) => {
              const def = getRunBlessingById(b.id);
              return (
                <SlantedButton
                  key={b.id}
                  variant="goldOutline"
                  strokeColor={def.accentHex}
                  onClick={() => controller.openBackpack('status')}
                  aria-label={`Overclock Blessing: ${def.name}`}
                  className="h-[22px] px-2.5"
                >
                  <span className="inline-flex items-center gap-1">
                    <img src={artUrl(ART_MANIFEST.soulInherit)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                    <span className="ns-font-comic text-[9px] leading-none tracking-wide uppercase" style={{ color: def.accentHex }}>
                      {def.name.split(' ')[0]}
                    </span>
                    <span className="ctr-font-mono text-[8.5px] leading-none font-black text-white">
                      {b.remainingCombats}
                    </span>
                  </span>
                </SlantedButton>
              );
            })}
            {curses.map((cid) => {
              const c = getRunCurseById(cid);
              return (
                <SlantedButton
                  key={cid}
                  variant="crimson"
                  onClick={() => controller.openBackpack('status')}
                  aria-label={`Corruption: ${c.name}`}
                  className="h-[22px] pr-2.5 pl-3.5"
                >
                  <span className="inline-flex items-center gap-1">
                    <img src={artUrl(ART_MANIFEST.statuses.curse)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                    <span className="ns-font-comic text-[9px] leading-none tracking-wide text-rose-200 uppercase">
                      {c.name.split(' ')[0]}
                    </span>
                  </span>
                </SlantedButton>
              );
            })}
          </div>
        );
      })()}

      {/* Row 4: Slim Docked Event Toast & Save Notice Alert */}
      {eventNotice && (
        <div className="shb-toast pointer-events-none flex items-center gap-1.5 px-2.5 py-1 desktop:mx-auto desktop:w-fit desktop:max-w-[620px] desktop:px-3.5 desktop:py-1.5">
          <img
            src={artUrl(ART_MANIFEST.uiKit.accentLightningYellow)}
            className="h-3 w-3 shrink-0 object-contain desktop:h-3.5 desktop:w-3.5"
            alt=""
          />
          <span className="ctr-font-mono min-w-0 truncate text-[9px] leading-none font-bold tracking-wide text-white desktop:text-[10.5px]">
            {eventNotice}
          </span>
        </div>
      )}

      {saveNotice && (
        <div
          role="alert"
          className="pointer-events-auto flex items-center justify-between gap-2 border border-amber-400/70 bg-[#1a1208]/95 px-2.5 py-1 text-[9.5px] font-bold text-amber-200 shadow-[2px_2px_0_#070709] desktop:mx-auto desktop:w-fit desktop:max-w-[620px]"
        >
          <span className="min-w-0 leading-tight">{saveNotice}</span>
          <button
            type="button"
            aria-label="Dismiss storage warning"
            onClick={controller.dismissSaveNotice}
            className="ctr-touch-expand shrink-0 px-1 text-[10px] font-black text-amber-300 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

/** Pure-Code Shibuya Neo-Pop Comic Bottom Deck (replaces stretched pop-panel-frame.webp). */
export function PopComicDeck({
  accentColor = '#f3e600',
  headerLeft,
  headerRight,
  className = '',
  innerClassName = '',
  children,
}: {
  accentColor?: string;
  headerLeft?: ReactNode;
  headerRight?: ReactNode;
  className?: string;
  innerClassName?: string;
  children: ReactNode;
}) {
  return (
    <ShibuyaDeck
      accentColor={accentColor}
      headerLeft={headerLeft}
      headerRight={headerRight}
      className={className}
      innerClassName={innerClassName}
    >
      {children}
    </ShibuyaDeck>
  );
}

export function PersistentHeroDesk({
  run,
  children,
}: {
  run: TowerRunState;
  children: ReactNode;
}) {
  const hpPct = Math.max(0, Math.min(100, Math.round((run.hp / Math.max(1, run.maxHp)) * 100)));

  return (
    <ShibuyaDeck accentColor="#f3e600">
      <div className="flex items-end gap-2">
        <div className="flex shrink-0 items-end gap-1">
          {run.slots.map((slot, idx) => {
            const def = getChibiById(slot.chibiId);
            const isLead = idx === 0;
            return (
              <div
                key={`${idx}-${slot.chibiId}`}
                className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[#080b12] shadow-[2px_2px_0_#06070b] ${
                  isLead ? 'h-[40px] w-[40px] border-2 border-[#f3e600]' : 'h-[34px] w-[34px] border border-white/65'
                }`}
              >
                <img
                  src={chibiIdleUrl(slot.chibiId)}
                  className="h-[118%] w-[118%] translate-y-[4%] object-contain object-top"
                  alt={def.name}
                />
              </div>
            );
          })}
        </div>

        <div className="min-w-0 flex-1 pb-0.5">
          <div className="flex items-baseline justify-between gap-2 leading-none">
            <span className="ns-font-comic text-[11px] tracking-wider text-white uppercase">
              LV <span className="text-[12px] text-[#f3e600]">{run.runLevel}</span>
            </span>
            <span className="ctr-font-mono text-[9.5px] font-black text-white">
              {run.hp.toLocaleString('en-US')}
              <span className="font-semibold text-white/55">/{run.maxHp.toLocaleString('en-US')}</span>
            </span>
          </div>
          <div className="ns-run-hp-track mt-1">
            <div
              className={`ns-run-hp-fill ${
                hpPct <= 25 ? 'ns-run-hp-fill-low' : 'ns-run-hp-fill-healthy'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="border-t border-white/15 pt-1.5 text-slate-100">{children}</div>
    </ShibuyaDeck>
  );
}

export function LoadoutModal({
  run,
  combat,
  activeTab,
  controller,
}: {
  run: TowerRunState;
  combat: CombatState | null;
  activeTab: BackpackTab | null;
  controller: GameController;
}) {
  if (!activeTab) return null;

  const statusCount =
    (run.activePacts?.length ?? 0) +
    (run.ascensionModifiers?.length ?? 0) +
    (run.activeAnomalies?.length ?? 0) +
    (run.curses?.length ?? 0) +
    (run.blessings?.filter((b) => b.remainingCombats > 0).length ?? 0);
  const tabs: Array<{ id: BackpackTab; label: string; count: number | string }> = [
    { id: 'gear', label: 'GEAR', count: run.equippedGear.length },
    { id: 'skills', label: 'SKILLS', count: run.equippedSkills.length },
    { id: 'relics', label: 'RELICS', count: `${run.relicIds.length}/${MAX_ACTIVE_RELICS}` },
    { id: 'status', label: 'RUN', count: statusCount },
  ];
  const safeTab: BackpackTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'gear';
  const synergies = computeSynergyBonuses(run.equippedGear).filter((s) => s.tier > 0);
  const squadResonance = computeSquadResonance(run.slots.map((s) => s.chibiId));

  return (
    <ModalBackdrop
      onClose={() => controller.openBackpack(null)}
      zClass="z-30"
      ariaLabel="Loadout Inspector"
      dialogId="backpack"
      dialogClassName="pop-comic-modal nt-modal-in flex h-[min(84%,560px)] max-h-[88%] w-full max-w-[366px] desktop:max-w-[780px] desktop:h-[min(88%,540px)] flex-col overflow-hidden p-0 pt-[7px] text-white"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-white/85 bg-[#07090f] px-3 py-2">
        <ShibuyaRibbon
          variant="pink"
          size="sm"
          title={
            <span className="inline-flex items-center gap-1.5">
              <img src={artUrl(ART_MANIFEST.hud.backpack)} className="h-3.5 w-3.5 object-contain" alt="" />
              <span>LOADOUT</span>
            </span>
          }
        />
        <button
          type="button"
          aria-label="Close Loadout"
          onClick={() => controller.openBackpack(null)}
          className="ctr-touch-expand relative h-8 w-8 shrink-0 transition hover:brightness-110 active:scale-95"
        >
          <img src={artUrl(ART_MANIFEST.uiKit.loadoutBtnClose)} className="h-full w-full object-contain" alt="" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
        {combat ? (
          <div className="pop-comic-speech flex shrink-0 items-center justify-between gap-2 px-2.5 py-1.5 text-[9.5px] font-extrabold shadow-[3px_3px_0_#f3e600]">
            <div className="flex items-center gap-1.5">
              <span className="ctr-font-mono text-white">LV.{run.runLevel}</span>
              {run.runStatBonusPct > 0 && (
                <span className="ctr-font-mono bg-[#f3e600] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#070709]">
                  +{run.runStatBonusPct}%
                </span>
              )}
            </div>
            <div className="ctr-font-mono flex items-center gap-2.5">
              <span className="flex items-center gap-1 text-rose-300">
                <img src={artUrl(ART_MANIFEST.stats.STR)} className="h-3.5 w-3.5 object-contain" alt="" />
                {getEffectiveStat(combat, 'STR')}
                {(combat.playerStatuses.strUp ?? 0) > 0 ? '↑' : ''}
              </span>
              <span className="flex items-center gap-1 text-[#f3e600]">
                <img src={artUrl(ART_MANIFEST.stats.AGI)} className="h-3.5 w-3.5 object-contain" alt="" />
                {getEffectiveStat(combat, 'AGI')}
                {(combat.playerStatuses.agiUp ?? 0) > 0 ? '↑' : ''}
              </span>
              <span className="flex items-center gap-1 text-[#00e5ff]">
                <img src={artUrl(ART_MANIFEST.stats.INT)} className="h-3.5 w-3.5 object-contain" alt="" />
                {getEffectiveStat(combat, 'INT')}
                {(combat.playerStatuses.intUp ?? 0) > 0 ? '↑' : ''}
              </span>
            </div>
          </div>
        ) : run.runStatBonusPct > 0 ? (
          <div className="pop-comic-speech flex shrink-0 items-center justify-between gap-2 px-2.5 py-1.5 shadow-[3px_3px_0_#f3e600]">
            <span className="ctr-font-mono text-[9.5px] font-extrabold tracking-wide text-slate-200 uppercase">
              RUN LEVEL <span className="text-white">{run.runLevel}</span>
            </span>
            <span className="ctr-font-mono bg-[#f3e600] px-2 py-0.5 text-[8.5px] leading-none font-black text-[#070709]">
              +{run.runStatBonusPct}% ALL STATS
            </span>
          </div>
        ) : null}

        <div role="tablist" aria-label="Loadout Sections" className="grid shrink-0 grid-cols-4 gap-1.5 px-0.5">
          {tabs.map((t) => {
            const isSel = safeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={isSel}
                onClick={() => controller.openBackpack(t.id)}
                className={`flex h-8 -skew-x-8 items-center justify-center border-2 px-1 text-[8px] font-black tracking-tight uppercase transition active:scale-[0.97] ${
                  isSel
                    ? 'border-[#070709] bg-[#f3e600] text-[#070709] shadow-[2.5px_2.5px_0_#ff1e5a]'
                    : 'border-white/75 bg-[#0c1018] text-slate-200 shadow-[2px_2px_0_#070709] hover:border-[#f3e600] hover:text-white'
                }`}
              >
                <span className="ctr-font-mono skew-x-8 truncate">
                  {t.label} ({t.count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto pr-0.5">
          {safeTab === 'gear' && (
            <>
              <div className="pop-comic-speech mb-2.5 flex flex-col gap-1.5 px-2.5 py-2 shadow-[3px_3px_0_#00e5ff]">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="ctr-font-mono text-[8.5px] leading-none font-black tracking-wider text-[#00e5ff] uppercase">
                      {squadResonance.archetypeLabel}
                    </span>
                    <span className="ctr-font-mono text-[7.5px] leading-none font-bold text-slate-400 uppercase">
                      SQUAD RESONANCE
                    </span>
                  </div>
                  <div className="text-[8.5px] leading-snug text-slate-200">{squadResonance.archetypeDesc}</div>
                </div>

                {squadResonance.traitResonance && (
                  <div className="border-t border-white/15 pt-1.5">
                    <div className="ctr-font-mono text-[8.5px] leading-none font-black text-amber-300 uppercase">
                      {squadResonance.traitResonance.label}
                    </div>
                    <div className="mt-0.5 text-[8.5px] leading-snug text-slate-200">
                      {squadResonance.traitResonance.desc}
                    </div>
                  </div>
                )}

                {synergies.length > 0 && (
                  <div className="flex flex-wrap gap-1 border-t border-white/15 pt-1.5">
                    {synergies.map((s) => (
                      <span
                        key={s.trait}
                        className="ctr-font-mono border border-[#f3e600] bg-[#1b1706] px-1.5 py-0.5 text-[8px] leading-tight font-extrabold text-[#f3e600]"
                      >
                        {s.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {run.equippedGear.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {run.equippedGear.map((it) => {
                    const def = getEquipmentById(it.defId);
                    const traitMeta = TRAIT_SYNERGY_META[def.setTrait];
                    return (
                      <div
                        key={it.uid}
                        className="pop-comic-choice flex flex-col gap-1.5 p-2"
                        style={{ borderLeftWidth: '4px', borderLeftColor: traitMeta.color }}
                      >
                        <div className="flex items-center gap-2">
                          <EquipmentIcon
                            defId={it.defId}
                            className="h-9 w-9 shrink-0 border-2 border-white/35 bg-[#07090f] p-1 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="ns-font-comic truncate text-[10px] uppercase text-white">{def.name}</div>
                            <div className="ctr-font-mono mt-0.5 flex items-center gap-1 text-[8px] font-extrabold">
                              <span className="text-[#f3e600]">{'★'.repeat(def.rarity)}</span>
                              {it.enhance > 0 && <span className="text-amber-300">+{it.enhance}</span>}
                            </div>
                          </div>
                        </div>
                        <div className="ctr-font-mono flex items-center justify-between border-t border-white/15 pt-1 text-[8px] font-bold">
                          <span className="text-slate-300">
                            Lv.{it.level} · {def.slot.toUpperCase()}
                          </span>
                          <span className="truncate" style={{ color: traitMeta.color }}>
                            {traitMeta.name.split(' ')[0]}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="ctr-font-mono py-8 text-center text-[10px] font-bold uppercase text-slate-400">
                  NO GEAR EQUIPPED
                </div>
              )}
            </>
          )}

          {safeTab === 'skills' && (
            <div className="flex flex-col gap-2">
              {run.equippedSkills.map((sk) => {
                const def = getSkillById(sk.skillId);
                return (
                  <div
                    key={sk.skillId}
                    className="pop-comic-choice flex min-h-[58px] items-center gap-2.5 px-2.5 py-1.5"
                    style={{ borderLeftWidth: '5px', borderLeftColor: '#00e5ff' }}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#00e5ff]/75 bg-[#07090f] p-1">
                      <SkillIcon skillId={sk.skillId} className="h-7 w-7 object-contain" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="ns-font-comic truncate text-[11px] uppercase text-white">{def.name}</span>
                        <span className="inline-flex items-center bg-[#f3e600] px-1.5 py-[3px] text-[7.5px] leading-none font-black text-[#06070b]">
                          LV.{sk.level}
                        </span>
                        {sk.runBonusPct > 0 && (
                          <span className="inline-flex items-center bg-[#00e5ff] px-1.5 py-[3px] text-[7.5px] leading-none font-black text-[#06070b]">
                            +{sk.runBonusPct}%
                          </span>
                        )}
                      </div>
                      <div className="mt-1">
                        <AbilityEffectPills effects={def.effects} compact />
                      </div>
                    </div>
                    <div className="ctr-font-mono flex shrink-0 flex-col items-end gap-0.5 pr-1 text-[8.5px] font-extrabold">
                      <span className="text-[#00e5ff]">{def.consumeAllAp ? 'ALL AP' : `${def.apCost} AP`}</span>
                      <span className="text-slate-400">
                        CD {getEffectiveSkillCooldown(def.cooldown, sk)}
                        {(sk.cooldownReduction ?? 0) > 0 ? '★' : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {safeTab === 'relics' &&
            (run.relicIds.length > 0 ? (
              <div className="flex flex-col gap-2">
                {run.relicIds.map((rid, idx) => {
                  const r = getRelicById(rid);
                  return (
                    <div
                      key={`${rid}-${idx}`}
                      className="pop-comic-choice flex min-h-[58px] items-center gap-2.5 px-2.5 py-1.5"
                      style={{ borderLeftWidth: '5px', borderLeftColor: '#f3e600' }}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#f3e600]/80 bg-[#07090f] p-1">
                        <RelicIcon relicId={rid} className="h-7 w-7 object-contain" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="ns-font-comic text-[11px] uppercase text-[#f3e600]">{r.name}</div>
                        <div className="mt-1">
                          <RelicEffectPill relic={r} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="ctr-font-mono py-8 text-center text-[10px] font-bold uppercase text-slate-400">
                NO RELICS ACQUIRED YET
              </div>
            ))}

          {safeTab === 'status' && (() => {
            const pacts = run.activePacts ?? [];
            const laws = run.ascensionModifiers ?? [];
            const anomalies = run.activeAnomalies ?? [];
            const curses = run.curses ?? [];
            const blessings = (run.blessings ?? []).filter((b) => b.remainingCombats > 0);
            if (
              pacts.length === 0 &&
              laws.length === 0 &&
              anomalies.length === 0 &&
              curses.length === 0 &&
              blessings.length === 0
            ) {
              return (
                <div className="ctr-font-mono py-8 text-center text-[10px] font-bold uppercase text-slate-400">
                  NO ACTIVE PACTS, RULES, LAWS OR CORRUPTIONS
                </div>
              );
            }
            return (
              <div className="flex flex-col gap-2.5">
                {pacts.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="ctr-font-mono flex items-center justify-between text-[8.5px] font-black tracking-widest text-[#ff5d94] uppercase">
                      <span>ACTIVE TOWER PACTS</span>
                      <span className="text-[#ffd426]">+{computePactLootBonusPct(pacts)}% META LOOT</span>
                    </div>
                    {pacts.map((pid) => {
                      const p = getTowerPactById(pid);
                      return (
                        <div key={pid} className="pop-comic-choice p-2" style={{ borderLeftWidth: '5px', borderLeftColor: p.accentHex }}>
                          <div className="flex items-center justify-between gap-2 pr-1">
                            <span className="ns-font-comic inline-flex items-center gap-1.5 text-[11px] uppercase" style={{ color: p.accentHex }}>
                              <ModifierIcon modifierKey={p.icon} className="h-4.5 w-4.5 object-contain" alt={p.name} />
                              <span>{p.name}</span>
                            </span>
                            <SlantedPlate variant="dark" strokeColor={p.accentHex} className="h-[18px] px-2">
                              <span className="ctr-font-mono text-[7.5px] font-black text-[#ffd426] uppercase">+{p.lootBonusPct}%</span>
                            </SlantedPlate>
                          </div>
                          <div className="mt-1 text-[9px] text-slate-200">{p.shortDesc}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {anomalies.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="ctr-font-mono text-[8.5px] font-black tracking-widest text-violet-300 uppercase">
                      SECTOR RULES
                    </div>
                    {anomalies.map((aid) => {
                      const a = getTowerAnomalyById(aid);
                      return (
                        <div key={aid} className="pop-comic-choice p-2" style={{ borderLeftWidth: '5px', borderLeftColor: a.accentHex }}>
                          <div className="flex items-center justify-between gap-2 pr-1">
                            <span className="ns-font-comic inline-flex items-center gap-1.5 text-[11px] uppercase" style={{ color: a.accentHex }}>
                              <ModifierIcon modifierKey={a.icon} className="h-4.5 w-4.5 object-contain" alt={a.name} />
                              <span>{a.name}</span>
                            </span>
                            <SlantedPlate variant="dark" strokeColor={a.accentHex} className="h-[18px] px-2">
                              <span className="ctr-font-mono text-[7.5px] font-black text-white uppercase">{a.badge}</span>
                            </SlantedPlate>
                          </div>
                          <div className="mt-1 text-[9px] text-rose-300">▲ {a.hazardText}</div>
                          <div className="mt-0.5 text-[9px] text-[#f3e600]">✦ {a.boonText}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {laws.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="ctr-font-mono text-[8.5px] font-black tracking-widest text-pink-300 uppercase">
                      PERMANENT TOWER LAWS
                    </div>
                    {laws.map((lid, lIdx) => {
                      const law = getAscensionModifierById(lid);
                      return (
                        <div key={`${lid}-${lIdx}`} className="pop-comic-choice p-2" style={{ borderLeftWidth: '5px', borderLeftColor: '#f472b6' }}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="ns-font-comic inline-flex items-center gap-1.5 text-[11px] text-pink-200 uppercase">
                              <ModifierIcon
                                modifierKey={law.icon ?? `law-${law.id}`}
                                className="h-4.5 w-4.5 object-contain"
                                alt={law.name}
                              />
                              <span>{law.name}</span>
                            </span>
                          </div>
                          <div className="mt-1 text-[9px] text-rose-300">▲ {law.hazardText}</div>
                          <div className="mt-0.5 text-[9px] text-[#f3e600]">✦ {law.boonText}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {blessings.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="ctr-font-mono text-[8.5px] font-black tracking-widest text-[#00e5ff] uppercase">
                      OVERCLOCK BLESSINGS
                    </div>
                    {blessings.map((b) => {
                      const def = getRunBlessingById(b.id);
                      return (
                        <div key={b.id} className="pop-comic-choice p-2" style={{ borderLeftWidth: '5px', borderLeftColor: def.accentHex }}>
                          <div className="flex items-center justify-between gap-2 pr-1">
                            <span className="ns-font-comic inline-flex items-center gap-1.5 text-[11px] uppercase" style={{ color: def.accentHex }}>
                              <img src={artUrl(ART_MANIFEST.soulInherit)} className="h-3.5 w-3.5 object-contain" alt="" />
                              <span>{def.name}</span>
                            </span>
                            <SlantedPlate variant="cyan" className="h-[18px] px-2">
                              <span className="ctr-font-mono text-[7.5px] font-black text-[#070709] uppercase">
                                {b.remainingCombats} FIGHTS
                              </span>
                            </SlantedPlate>
                          </div>
                          <div className="mt-0.5 text-[9px] text-slate-200">{def.shortDesc}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {curses.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <div className="ctr-font-mono text-[8.5px] font-black tracking-widest text-rose-400 uppercase">
                      ACTIVE CORRUPTIONS (PURGE AT SHRINE / SHOP / REST)
                    </div>
                    {curses.map((cid) => {
                      const c = getRunCurseById(cid);
                      return (
                        <div key={cid} className="pop-comic-choice p-2" style={{ borderLeftWidth: '5px', borderLeftColor: '#ff1e6e' }}>
                          <div className="ns-font-comic inline-flex items-center gap-1.5 text-[11px] text-rose-300 uppercase">
                            <img src={artUrl(ART_MANIFEST.statuses.curse)} className="h-3.5 w-3.5 object-contain" alt="" />
                            <span>{c.name}</span>
                          </div>
                          <div className="mt-0.5 text-[9px] text-slate-200">{c.shortDesc}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </ModalBackdrop>
  );
}

export function RunMenuModal({
  open,
  run,
  muted,
  controller,
}: {
  open: boolean;
  run: TowerRunState;
  muted: boolean;
  controller: GameController;
}) {
  if (!open) return null;

  return (
    <ModalBackdrop
      onClose={() => controller.toggleRunMenu(false)}
      zClass="z-40"
      paddingClass="p-3"
      ariaLabel="Mission Menu"
      dialogId="run-menu"
      dialogClassName="pop-comic-modal nt-modal-in flex w-full max-w-[356px] desktop:max-w-[480px] flex-col overflow-hidden pt-[7px] text-white"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-white/85 bg-[#07090f] px-3 py-2">
        <div className="min-w-0">
          <div className="ns-font-comic truncate text-[14px] leading-none tracking-wider text-[#f3e600] uppercase">
            MISSION MENU
          </div>
          <div className="ctr-font-mono mt-1 text-[8px] leading-none font-bold text-[#00e5ff] uppercase">
            B{run.floor}F · LV.{run.runLevel} · RELICS {run.relicIds.length}/{MAX_ACTIVE_RELICS}
          </div>
        </div>
        <button
          type="button"
          aria-label="Close Mission Menu"
          onClick={() => controller.toggleRunMenu(false)}
          className="ctr-touch-expand relative h-7 w-7 shrink-0 transition hover:brightness-110 active:scale-95"
        >
          <img src={artUrl(ART_MANIFEST.uiKit.loadoutBtnClose)} className="h-full w-full object-contain" alt="" />
        </button>
      </div>

      <div className="flex flex-col gap-2.5 p-3">
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={controller.toggleMute}
            className="pop-comic-choice flex h-[38px] items-center justify-between px-3 text-[10px] font-extrabold uppercase"
            style={{ borderLeftWidth: '5px', borderLeftColor: '#f3e600' }}
          >
            <span className="ctr-font-mono text-white">SOUND EFFECTS</span>
            <span className={`ctr-font-mono pr-1 font-black ${muted ? 'text-slate-400' : 'text-[#f3e600]'}`}>
              {muted ? 'OFF' : 'ON'}
            </span>
          </button>
          <button
            type="button"
            onClick={controller.openSettings}
            className="pop-comic-choice flex h-[38px] items-center justify-between px-3 text-[10px] font-extrabold uppercase text-white"
            style={{ borderLeftWidth: '5px', borderLeftColor: '#00e5ff' }}
          >
            <span className="flex items-center gap-2">
              <img src={artUrl(ART_MANIFEST.hud.settings)} className="h-3.5 w-3.5 object-contain" alt="" />
              <span className="ctr-font-mono">SYSTEM SETTINGS</span>
            </span>
            <span className="pr-1 text-[#00e5ff]">›</span>
          </button>
          <button
            type="button"
            onClick={() => controller.toggleBattleGuide(true)}
            className="pop-comic-choice flex h-[38px] items-center justify-between px-3 text-[10px] font-extrabold uppercase text-[#f3e600]"
            style={{ borderLeftWidth: '5px', borderLeftColor: '#a855f7' }}
          >
            <span className="ctr-font-mono">TACTICAL FIELD GUIDE</span>
            <span className="ctr-font-mono pr-1 text-violet-300">?</span>
          </button>
        </div>

        <ShibuyaCtaButton variant="pink" onClick={controller.requestRetreat} className="h-[38px] w-full">
          <span className="ns-font-comic text-[11px] leading-none tracking-wider text-white uppercase">
            ABORT MISSION
          </span>
        </ShibuyaCtaButton>
      </div>
    </ModalBackdrop>
  );
}

export function RetreatConfirmModal({
  open,
  run,
  controller,
}: {
  open: boolean;
  run: TowerRunState;
  controller: GameController;
}) {
  if (!open) return null;
  const inCombat = run.phase === 'combat';
  const retention = getExtractionRetention(inCombat ? 'abort-combat' : 'abort-run');

  return (
    <ModalBackdrop
      onClose={controller.cancelRetreat}
      zClass="z-40"
      paddingClass="p-3"
      ariaLabel="Confirm Abort Run"
      dialogId="retreat"
      dialogClassName="pop-comic-modal nt-modal-in flex w-full max-w-[356px] desktop:max-w-[480px] flex-col overflow-hidden pt-[7px] text-center text-white"
    >
      <div className="flex flex-col items-center gap-0.5 border-b-2 border-white/85 bg-[#1a0710] px-3 py-2.5">
        <div className="ns-font-comic text-[15px] leading-none tracking-wider text-[#ff1e5a] uppercase">
          FORCED ABORT?
        </div>
        <div className="ctr-font-mono text-[8px] font-black tracking-[0.14em] text-[#f3e600] uppercase">
          {retention.label} · B{run.floor}F{inCombat ? ' (COMBAT)' : ''}
        </div>
      </div>

      <div className="flex flex-col gap-3 p-3">
        <div className="pop-comic-speech px-2.5 py-2 text-left text-[9px] leading-relaxed font-bold text-rose-100 shadow-[3px_3px_0_#ff1e5a]">
          <div className="ctr-font-mono">
            • Keep <span className="text-[#f3e600]">{retention.goldEssencePct}%</span> Gold &amp; Essence
          </div>
          <div className="ctr-font-mono">
            • Keep <span className="text-[#f3e600]">{retention.gemsMatPct}%</span> Gems &amp; Materials
          </div>
          <div className="ctr-font-mono">• No Depth Bonus Gems</div>
          <div className="mt-1 border-t border-white/15 pt-1 text-[8.5px] leading-snug text-emerald-300">
            100% Safe Extract is available at <b>Rest</b> &amp; <b>Boss</b> floors.
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <ShibuyaCtaButton
            variant="dark"
            accentBorder="#00e5ff"
            onClick={controller.cancelRetreat}
            className="h-[38px] w-full"
          >
            <span className="ns-font-comic text-[10.5px] leading-none font-black text-white uppercase">
              CANCEL
            </span>
          </ShibuyaCtaButton>
          <ShibuyaCtaButton variant="pink" onClick={controller.confirmRetreat} className="h-[38px] w-full">
            <span className="ns-font-comic text-[10.5px] leading-none font-black text-white uppercase">
              ABORT RUN
            </span>
          </ShibuyaCtaButton>
        </div>
      </div>
    </ModalBackdrop>
  );
}

export function SkillPickerModal({
  run,
  mode,
  controller,
}: {
  run: TowerRunState;
  mode: SkillPickerMode;
  controller: GameController;
}) {
  if (!mode) return null;
  const isShop = mode.kind === 'shop-empower';
  const isShrineCd = mode.kind === 'shrine-cd';
  const isShrineMod = mode.kind === 'shrine-mod';
  const isShrineTransmute = mode.kind === 'shrine-transmute-skill';
  const isSwap = mode.kind === 'reward-swap-skill' || mode.kind === 'shop-swap-skill';
  const fixedDraftDef = isSwap ? getSkillById(mode.newSkillId) : null;
  const bonusPct = isShop ? 25 : 30;

  return (
    <ModalBackdrop
      onClose={() => controller.openSkillPicker(null)}
      zClass="z-40"
      ariaLabel={
        isShrineTransmute
          ? 'Select Skill Slot to Transmute'
          : isSwap
            ? 'Select Skill Slot to Replace'
            : isShrineMod
              ? 'Select Skill to Infuse Trait Mod'
              : isShrineCd
                ? 'Select Skill to Reduce Cooldown'
                : 'Select Skill to Overclock'
      }
      dialogId="skill-picker"
      dialogClassName="pop-comic-modal nt-modal-in flex h-[min(80%,520px)] max-h-[86%] w-full max-w-[366px] desktop:max-w-[740px] desktop:h-[min(88%,540px)] flex-col overflow-hidden p-0 pt-[7px] text-white"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-white/85 bg-[#07090f] px-3 py-2">
        <ShibuyaRibbon
          variant={isShrineCd || isShrineTransmute ? 'cyan' : isShrineMod || isSwap ? 'pink' : 'yellow'}
          size="sm"
          title={
            isShrineTransmute
              ? 'SKILL FORGE · TRANSMUTE'
              : isSwap
                ? `REPLACE WITH ${fixedDraftDef?.name.toUpperCase() ?? 'SKILL'}`
                : isShrineMod
                  ? 'TRAIT FORGE · PICK SKILL'
                  : isShrineCd
                    ? 'CD FORGE · PICK SKILL'
                    : 'OVERCLOCK · PICK SKILL'
          }
        />
        <button
          type="button"
          aria-label="Close Skill Picker"
          onClick={() => controller.openSkillPicker(null)}
          className="ctr-touch-expand relative h-8 w-8 shrink-0 transition hover:brightness-110 active:scale-95"
        >
          <img src={artUrl(ART_MANIFEST.uiKit.loadoutBtnClose)} className="h-full w-full object-contain" alt="" />
        </button>
      </div>

      <div className="px-3 pt-2.5">
        <div className="pop-comic-speech ctr-font-mono px-2.5 py-1.5 text-[9px] font-bold text-[#00e5ff] shadow-[3px_3px_0_#f3e600]">
          {isShrineTransmute
            ? `Pick 1 Slot to Transmute (${mode.cost}G · Keeps Slot Mod & 50% OC Bonus)`
            : isSwap && fixedDraftDef
              ? `Pick 1 Slot to replace with [${fixedDraftDef.name}] (LV.2 · Keeps Mod & 50% OC Bonus)`
              : isShrineMod
                ? `Pick 1 Skill: Infuse Trait Mod (${mode.cost}G · Broken/Momentum/Relay/1st/Echo)`
                : isShrineCd
                  ? `Pick 1 Skill: -1T Cooldown (${mode.cost}G · min 1T)`
                  : isShop
                    ? `Pick 1 Skill: +25% Power (${mode.cost}G)`
                    : 'Pick 1 Skill: +30% Power (this run)'}
        </div>
      </div>

      <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        {run.equippedSkills.map((sk, idx) => {
          const def = getSkillById(sk.skillId);
          const curBonus = sk.runBonusPct ?? 0;
          const nextBonus = curBonus + bonusPct;
          const effCd = getEffectiveSkillCooldown(def.cooldown, sk);
          const cdBlocked = isShrineCd && effCd <= 1;
          const previewMod = isShrineMod ? getShrineSkillModForSlot(run, idx) : null;
          const previewModMeta = previewMod ? SKILL_MOD_LABELS[previewMod] : null;
          const previewSwapDef = isShrineTransmute
            ? getSkillById(getShrineTransmutedSkillId(run, idx))
            : fixedDraftDef;
          const curModMeta = sk.mod ? SKILL_MOD_LABELS[sk.mod] : null;
          return (
            <ShibuyaChoiceRow
              key={`${sk.skillId}-${idx}`}
              accentHex={isShrineMod ? '#ff1e6e' : isShrineCd || isShrineTransmute ? '#00e5ff' : isSwap ? '#c084fc' : '#f3e600'}
              disabled={cdBlocked}
              onClick={() => controller.pickSkillForPicker(idx)}
              icon={<SkillIcon skillId={sk.skillId} className="h-7 w-7 object-contain" />}
              title={def.name}
              titleRight={
                <>
                  <span className="ctr-font-mono inline-flex items-center border border-white/25 bg-[#090b10] px-1.5 py-[3px] text-[7px] leading-none font-extrabold text-slate-300">
                    LV.{sk.level}
                  </span>
                  {curModMeta && (
                    <span className="ctr-font-mono inline-flex items-center bg-[#ff1e5a] px-1.5 py-[3px] text-[7px] leading-none font-black text-white">
                      {curModMeta.short}
                    </span>
                  )}
                  {curBonus > 0 && (
                    <span className="ctr-font-mono inline-flex items-center bg-[#00e5ff] px-1.5 py-[3px] text-[7px] leading-none font-black text-[#06070b]">
                      OC +{curBonus}%
                    </span>
                  )}
                </>
              }
              description={
                previewSwapDef ? (
                  <AbilityEffectPills effects={previewSwapDef.effects} compact />
                ) : previewModMeta ? (
                  `${previewModMeta.name}: ${previewModMeta.desc}`
                ) : (
                  <AbilityEffectPills effects={def.effects} compact />
                )
              }
              rightContent={
                isShrineTransmute && previewSwapDef ? (
                  <span className="ctr-font-mono border border-[#00e5ff] bg-[#00e5ff] px-1.5 py-0.5 text-[7.5px] leading-none font-black text-[#06070b]">
                    → {previewSwapDef.archetype}
                  </span>
                ) : isSwap && previewSwapDef ? (
                  <span className="ctr-font-mono border border-[#c084fc] bg-[#c084fc] px-1.5 py-0.5 text-[7.5px] leading-none font-black text-[#06070b]">
                    REPLACE
                  </span>
                ) : isShrineMod && previewModMeta ? (
                  <span className="ctr-font-mono border border-[#ff1e6e] bg-[#ff1e6e] px-1.5 py-0.5 text-[8px] leading-none font-black text-white">
                    → {previewModMeta.short}
                  </span>
                ) : isShrineCd ? (
                  <span
                    className={`ctr-font-mono border px-1.5 py-0.5 text-[8px] leading-none font-black ${
                      cdBlocked
                        ? 'border-white/20 bg-[#090b10] text-slate-400'
                        : 'border-[#00e5ff] bg-[#00e5ff] text-[#06070b]'
                    }`}
                  >
                    {cdBlocked ? 'MIN 1T' : `CD ${effCd}→${effCd - 1}T`}
                  </span>
                ) : (
                  <>
                    <span className="ctr-font-mono bg-[#f3e600] px-1.5 py-[2px] text-[8px] leading-none font-black text-[#06070b]">
                      +{curBonus}%→+{nextBonus}%
                    </span>
                    <span className="ctr-font-mono text-[7px] leading-none font-bold text-slate-300">
                      CD {effCd}T
                    </span>
                  </>
                )
              }
            />
          );
        })}
      </div>
    </ModalBackdrop>
  );
}
