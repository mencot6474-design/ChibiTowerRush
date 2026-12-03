import { useRef, useState } from 'react';
import { getPassiveById, getSwitchAbilityById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { CHIBI_CATALOG, computeChibiStats, computeSquadResonance, getChibiById } from '../../game/ChibiCatalog';
import { formatPowerNumber } from '../../game/EquipmentCatalog';
import type { MetaSaveState, RarityTier, StatArchetype } from '../../game/GameTypes';
import type { AppLang } from '../../game/I18n';
import { computeMetaCombatPower } from '../../game/MetaEngine';
import type { GameController, LobbyUiState, RosterStatFilter } from '../GameStore';
import { BottomNav } from '../components/BottomNav';
import { useModalFocusTrap } from '../components/Modal';
import { getChibiCardTheme } from '../components/Rarity';
import { SlantedPlate } from '../components/SlantedPlate';
import { UnitDetailModal } from '../components/UnitDetailModal';

interface UnitsScreenProps {
  save: MetaSaveState;
  lobbyUi: LobbyUiState;
  lang?: AppLang;
  controller: GameController;
}

const RARITY_CYCLE: readonly ('ALL' | RarityTier)[] = ['ALL', 7, 6, 5, 4, 3, 2, 1];
const STAT_FILTERS: readonly RosterStatFilter[] = ['ALL', 'STR', 'AGI', 'INT', 'MHP'];

const STAT_ICON_MAP: Record<StatArchetype, string> = {
  STR: ART_MANIFEST.uiKit.unitsIconStr,
  AGI: ART_MANIFEST.uiKit.unitsIconAgi,
  INT: ART_MANIFEST.uiKit.unitsIconInt,
  MHP: ART_MANIFEST.uiKit.unitsIconMhp,
};

const ARCHETYPE_ACCENT: Record<StatArchetype, string> = {
  STR: '#ff1e5a',
  AGI: '#22c55e',
  INT: '#00e5ff',
  MHP: '#f3e600',
};

// Visual V-Formation Podium Order: Left = 02 SUB, Center Front = 01 LEAD, Right = 03 SUB
const PODIUM_SLOT_ORDER: readonly (0 | 1 | 2)[] = [1, 0, 2];

function getStarDisplay(rarity: RarityTier): { src: string; textClass: string; sizeClass: string } {
  if (rarity >= 7) {
    return { src: ART_MANIFEST.uiKit.unitsStarApex, textClass: 'text-[#ffd426]', sizeClass: 'h-3.5 w-3.5' };
  }
  if (rarity === 6) {
    return { src: ART_MANIFEST.uiKit.unitsStarPrism, textClass: 'text-sky-200', sizeClass: 'h-3 w-3' };
  }
  if (rarity === 5) {
    return { src: ART_MANIFEST.uiKit.unitsStarRed, textClass: 'text-[#ff3b6b]', sizeClass: 'h-2.5 w-2.5' };
  }
  return { src: ART_MANIFEST.uiKit.unitsStarGold, textClass: 'text-[#f3e600]', sizeClass: 'h-2.5 w-2.5' };
}

export function UnitsScreen({ save, lobbyUi, lang = 'en', controller }: UnitsScreenProps) {
  const [leadExpanded, setLeadExpanded] = useState(false);
  const leadPopoverRef = useRef<HTMLDivElement | null>(null);
  useModalFocusTrap(leadPopoverRef, leadExpanded, {
    onClose: () => setLeadExpanded(false),
    closeOnEscape: true,
  });
  const combatPower = computeMetaCombatPower(save);

  const ownedIds = Object.keys(save.owned).sort((a, b) => {
    const ca = getChibiById(a);
    const cb = getChibiById(b);
    return cb.rarity - ca.rarity || ca.name.localeCompare(cb.name);
  });

  const allSortedIds = [...CHIBI_CATALOG]
    .sort((a, b) => {
      const aOwned = save.owned[a.id] ? 1 : 0;
      const bOwned = save.owned[b.id] ? 1 : 0;
      if (bOwned !== aOwned) return bOwned - aOwned;
      return b.rarity - a.rarity || a.name.localeCompare(b.name);
    })
    .map((c) => c.id);

  const basePool = lobbyUi.rosterShowLocked ? allSortedIds : ownedIds;
  const filteredUnits = basePool.filter((id) => {
    const def = getChibiById(id);
    if (lobbyUi.rosterFilter !== 'ALL' && def.archetype !== lobbyUi.rosterFilter) return false;
    if (lobbyUi.rosterRarityFilter !== 'ALL' && def.rarity !== lobbyUi.rosterRarityFilter) return false;
    return true;
  });

  const nextRarity =
    RARITY_CYCLE[(RARITY_CYCLE.indexOf(lobbyUi.rosterRarityFilter) + 1) % RARITY_CYCLE.length];

  const leadDef = getChibiById(save.teamIds[0]);
  const leadPassive = getPassiveById(leadDef.passiveId);
  const squadResonance = computeSquadResonance(save.teamIds);
  const selectedSlotId = save.teamIds[lobbyUi.selectedSlot] ?? save.teamIds[0];
  const selectedSlotDef = getChibiById(selectedSlotId);
  const selectedSlotOwn = save.owned[selectedSlotId];
  const selectedSlotStats = computeChibiStats(
    selectedSlotDef,
    1,
    selectedSlotOwn?.stars ?? selectedSlotDef.rarity,
  );
  const selectedSlotSwitch = getSwitchAbilityById(selectedSlotDef.switchAbilityId);
  const selectedSlotPassive = getPassiveById(selectedSlotDef.passiveId);
  const featuredLockedUnits = !lobbyUi.rosterShowLocked && filteredUnits.length <= 6
    ? allSortedIds.filter((id) => !save.owned[id]).slice(0, 10)
    : [];

  return (
    <div className="zzz-units-backdrop pointer-events-auto flex h-full w-full flex-col overflow-hidden text-white select-none">
      {/* TOP BAR: ZZZ Yellow SQUAD Plate + Owned Counter + CP/Gold/Essence */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 pt-2 pb-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[1240px] desktop:px-6 desktop:pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <SlantedPlate variant="yellow" className="h-[24px] shrink-0 px-3.5">
            <h1 className="ns-font-comic whitespace-nowrap text-[11px] leading-none font-black tracking-[0.06em] text-[#070709] italic uppercase">
              SQUAD
            </h1>
          </SlantedPlate>

          <SlantedPlate variant="dark" className="h-[22px] shrink-0 px-2.5">
            <span className="ctr-font-mono text-[8.5px] leading-none font-extrabold">
              <span className="text-[#f3e600]">{ownedIds.length}</span>
              <span className="text-slate-400">/{CHIBI_CATALOG.length}</span>
            </span>
          </SlantedPlate>
        </div>

        <SlantedPlate variant="dark" className="h-[24px] shrink-0 px-2.5">
          <div className="flex items-center gap-2">
            <span className="ctr-font-mono flex items-center gap-1 text-[8.5px] leading-none font-extrabold text-[#f3e600]">
              <span className="text-[7px] text-slate-400">CP</span>
              <span>{formatPowerNumber(combatPower)}</span>
            </span>
            <span className="h-2.5 w-px bg-white/25" />
            <span className="ctr-font-mono flex items-center gap-1 text-[8.5px] leading-none font-extrabold text-white">
              <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-2.5 w-2.5 object-contain" alt="" />
              <span>{save.gold.toLocaleString('en-US')}</span>
            </span>
            <span className="h-2.5 w-px bg-white/25" />
            <span className="ctr-font-mono flex items-center gap-1 text-[8.5px] leading-none font-extrabold text-violet-300">
              <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} className="h-2.5 w-2.5 object-contain" alt="" />
              <span>{save.essence.toLocaleString('en-US')}</span>
            </span>
          </div>
        </SlantedPlate>
      </header>

      <div className="flex min-h-0 flex-1 flex-col desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1240px] desktop:grid-cols-[420px_1fr] desktop:gap-5 desktop:px-6 desktop:pb-3">
      <div className="flex shrink-0 flex-col desktop:h-full desktop:min-h-0 desktop:gap-3">
      {/* UPPER STAGE: ZZZ URBAN 3-CHIBI V-FORMATION LINEUP STAGE */}
      <section
        aria-label="Active Squad"
        className="zzz-lineup-stage relative z-30 flex shrink-0 flex-col overflow-visible desktop:border-2 desktop:border-white/20 desktop:shadow-[4px_4px_0_#000]"
      >
        {/* Stage Header Micro-Tags */}
        <div className="relative z-20 flex items-center justify-between px-3 pt-2">
          <div className="flex items-center gap-1.5">
            <span className="ns-label-tag text-[7.5px]">
              LINEUP · SLOT 0{lobbyUi.selectedSlot + 1}
            </span>
          </div>
          <span className="ctr-font-mono inline-flex h-[18px] items-center justify-center border border-[#00e5ff]/60 bg-[#070b14]/90 px-2 text-[7.5px] leading-none font-black text-[#00e5ff] uppercase">
            <span className="leading-none">TAP AGAIN FOR DETAIL</span>
          </span>
        </div>

        {/* 3-Chibi V-Formation Podium (02 SUB Left | 01 LEAD Big Center Front | 03 SUB Right) */}
        <div className="relative z-20 grid grid-cols-[1fr_1.18fr_1fr] items-end gap-1.5 px-2.5 pt-2 pb-2.5 desktop:gap-2.5 desktop:px-3.5 desktop:pt-3 desktop:pb-3">
          {PODIUM_SLOT_ORDER.map((sIdx) => {
            const cid = save.teamIds[sIdx];
            const cDef = getChibiById(cid);
            const theme = getChibiCardTheme(cDef.rarity, cDef.trait);
            const isTarget = lobbyUi.selectedSlot === sIdx;
            const isLead = sIdx === 0;
            const star = getStarDisplay(cDef.rarity);
            const archColor = ARCHETYPE_ACCENT[cDef.archetype];

            return (
              <button
                key={sIdx}
                type="button"
                aria-pressed={isTarget}
                aria-label={`${isLead ? '01 Lead' : `0${sIdx + 1} Sub`}: ${cDef.name}`}
                onClick={() => {
                  if (isTarget) {
                    controller.inspectChibi(cid);
                  } else {
                    controller.selectSlot(sIdx);
                  }
                }}
                className={`zzz-podium-slot group active:scale-[0.97] ${
                  isLead ? 'z-20 h-[158px] desktop:h-[184px]' : 'z-10 h-[136px] pb-1.5 desktop:h-[158px]'
                }`}
              >
                {/* Target Floating Chevron Indicator */}
                {isTarget && (
                  <span className="ctr-font-mono absolute -top-1 left-1/2 z-30 inline-flex h-[15px] -translate-x-1/2 items-center justify-center bg-[#00e5ff] px-1.5 text-[7px] leading-none font-black text-[#070709] uppercase shadow-[1.5px_1.5px_0_#000]">
                    <span className="leading-none">▼ TARGET</span>
                  </span>
                )}

                {/* Street Poster Backdrop Behind Chibi (shorter than Chibi so Chibi breaks out above!) */}
                <div
                  className={`zzz-poster-backdrop ${theme.foilClass} ${
                    isTarget
                      ? 'zzz-poster-backdrop-target'
                      : isLead
                        ? 'zzz-poster-backdrop-lead'
                        : ''
                  }`}
                  style={{
                    top: isLead ? '14px' : '18px',
                    background: theme.innerBg,
                  }}
                >
                  {/* Oversized ZZZ Stencil Number Watermark */}
                  <span
                    aria-hidden="true"
                    className="ns-font-comic pointer-events-none absolute -right-1 -top-2 z-0 text-[42px] leading-none font-black text-white/[0.11] italic"
                  >
                    0{sIdx + 1}
                  </span>

                  {/* Subtle bottom radial glow behind feet */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-5 h-8 opacity-45"
                    style={{
                      background: `radial-gradient(ellipse at 50% 80%, ${archColor}66 0%, transparent 72%)`,
                    }}
                  />
                </div>

                {/* Top Role Tag + Archetype Icon pinned ABOVE Chibi sprite (z-30) so wide effects never hide it */}
                <div
                  className="pointer-events-none absolute inset-x-[7px] z-30 flex items-center justify-between"
                  style={{ top: isLead ? '19px' : '23px' }}
                >
                  <span
                    className={`ctr-font-mono inline-flex h-[15px] items-center justify-center px-1.5 text-[7px] leading-none font-black uppercase shadow-[1.5px_1.5px_0_#000] ${
                      isLead
                        ? 'bg-[#f3e600] text-[#070709]'
                        : isTarget
                          ? 'bg-[#00e5ff] text-[#070709]'
                          : 'bg-white text-[#070709]'
                    }`}
                  >
                    <span className="leading-none">{isLead ? '01 LEAD' : `0${sIdx + 1} SUB`}</span>
                  </span>

                  <img
                    src={artUrl(STAT_ICON_MAP[cDef.archetype])}
                    className="h-3.5 w-3.5 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                    alt={cDef.archetype}
                  />
                </div>

                {/* Break-Out Chibi Sprite Standing Proud Over Poster (+ Illustrated Neo-Shibuya Podium for Lead!) */}
                <div
                  className={`pointer-events-none relative z-20 flex w-full items-end justify-center ${
                    isLead ? 'mb-[21px]' : 'mb-[20px]'
                  }`}
                >
                  {isLead ? (
                    <>
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.unitsPodiumBase)}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-[3px] left-1/2 z-0 w-[112px] max-w-none -translate-x-1/2 object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)] desktop:w-[132px]"
                      />
                      {/* Ground contact shadow directly on the flat dark top deck */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[26px] left-1/2 z-[5] h-[9px] w-[46px] -translate-x-1/2 rounded-full bg-black/75 blur-[2px] desktop:bottom-[30px]"
                      />
                    </>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-[1px] left-1/2 z-[5] h-[8px] w-[44px] -translate-x-1/2 rounded-full bg-black/70 blur-[2px]"
                    />
                  )}
                  <img
                    src={chibiIdleUrl(cid)}
                    alt={cDef.name}
                    className={`relative z-10 object-contain object-bottom drop-shadow-[0_5px_6px_rgba(0,0,0,0.92)] transition-transform duration-150 group-hover:-translate-y-0.5 ${
                      isLead
                        ? 'mb-[29px] h-[90px] w-[90px] desktop:mb-[34px] desktop:h-[108px] desktop:w-[108px]'
                        : 'mb-[3px] h-[78px] w-[78px] desktop:h-[92px] desktop:w-[92px]'
                    }`}
                  />
                </div>

                {/* Grounded Streetwear Nameplate Bar at Bottom of Poster */}
                <div
                  className="absolute inset-x-[2px] bottom-0 z-30 flex h-[22px] items-center justify-between gap-1 bg-[#070709] px-1.5"
                  style={{
                    borderTop: `2px solid ${isTarget ? '#00e5ff' : isLead ? '#f3e600' : 'rgba(255,255,255,0.45)'}`,
                  }}
                >
                  <span
                    className={`line-clamp-1 min-w-0 flex-1 text-left text-[7px] leading-none font-extrabold uppercase min-[390px]:text-[7.5px] ${
                      isLead ? 'text-[#f3e600]' : 'text-white'
                    }`}
                  >
                    {cDef.name}
                  </span>
                  <span className="flex shrink-0 items-center gap-0.5">
                    <img src={artUrl(star.src)} className={`${star.sizeClass} object-contain`} alt="" />
                    <span className={`ctr-font-mono text-[8px] leading-none font-black ${star.textClass}`}>
                      {cDef.rarity}
                    </span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* ZZZ Yellow-Black Hazard Tape Trim */}
        <div aria-hidden="true" className="zzz-hazard-trim relative z-20" />

        {/* Streetwear Ticket-Stub Bar: LEAD PASSIVE + SQUAD RESONANCE + Popover */}
        <div className="relative z-50 bg-[#080a10]/95 px-2.5 py-2">
          <button
            type="button"
            aria-expanded={leadExpanded}
            onClick={() => setLeadExpanded((v) => !v)}
            className="zzz-ticket-bar h-[28px] w-full px-2.5 text-left transition hover:brightness-115 active:scale-[0.99]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="ctr-font-mono inline-flex h-[16px] shrink-0 items-center justify-center bg-[#f3e600] px-1.5 text-[7.5px] leading-none font-black text-[#070709] uppercase">
                <span className="leading-none">LEAD</span>
              </span>
              <span className="ns-font-comic truncate text-[10.5px] leading-none font-black text-white uppercase">
                {leadPassive.name}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span className="ctr-font-mono inline-flex h-[17px] items-center justify-center border border-[#00e5ff]/75 bg-[#00e5ff]/15 px-1.5 text-[7.5px] leading-none font-black text-[#00e5ff] uppercase">
                <span className="leading-none">{squadResonance.archetypeLabel}</span>
              </span>
              <span className="ctr-font-mono text-[9px] leading-none font-black text-[#f3e600]">
                {leadExpanded ? '▴' : '▾'}
              </span>
            </div>
          </button>

          {leadExpanded && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setLeadExpanded(false)}
                className="fixed inset-0 z-40"
              />
              <div
                ref={leadPopoverRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label="Lead Passive and Squad Resonance Details"
                className="ns-lead-popover absolute top-[calc(100%+4px)] right-2.5 left-2.5 z-50 box-border p-2.5 outline-none"
              >
                <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="inline-flex h-[17px] shrink-0 -skew-x-7 items-center justify-center bg-[#f3e600] px-2">
                      <span className="ns-font-comic skew-x-7 text-[8px] leading-none font-black text-[#070709] uppercase">
                        LEAD
                      </span>
                    </span>
                    <span className="ns-font-comic min-w-0 flex-1 text-[11px] leading-snug font-black whitespace-normal break-words text-[#f3e600] italic uppercase">
                      {leadPassive.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close Lead Passive"
                    onClick={() => setLeadExpanded(false)}
                    className="ns-parts-plate ctr-touch-expand h-6 w-6 shrink-0 transition hover:brightness-125 active:scale-95"
                  >
                    <span className="ns-font-comic text-[10px] leading-none font-black text-white">✕</span>
                  </button>
                </div>
                <div className="mt-2 flex items-start gap-2.5">
                  <img
                    src={chibiIdleUrl(leadDef.id)}
                    className="h-10 w-10 shrink-0 border border-white/25 bg-[#090b10] object-contain p-0.5"
                    alt={leadDef.name}
                  />
                  <div className="min-w-0 flex-1 text-[10px] leading-snug whitespace-normal break-words text-slate-100">
                    {leadPassive.description}
                  </div>
                </div>
                <div className="mt-2 border-t border-white/15 pt-2">
                  <div className="ctr-font-mono flex items-center justify-between text-[8.5px] font-black text-[#00e5ff] uppercase">
                    <span>SQUAD SYNERGY · {squadResonance.archetypeLabel}</span>
                  </div>
                  <div className="mt-0.5 text-[9.5px] leading-snug text-slate-200">
                    {squadResonance.archetypeDesc}
                  </div>
                  {squadResonance.traitResonance && (
                    <div className="ctr-font-mono mt-1.5 border-l-2 border-[#f3e600] bg-white/[0.04] px-2 py-1 text-[8.5px] font-bold text-[#f3e600]">
                      {squadResonance.traitResonance.label}: {squadResonance.traitResonance.desc}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* DESKTOP LEFT PANEL FILLER: Targeted Slot Stats, Passives & Live Squad Resonance */}
      <div className="hidden min-h-0 flex-1 flex-col justify-between gap-2.5 border-2 border-white/15 bg-[#07090f]/85 p-3.5 shadow-[4px_4px_0_#000] desktop:flex">
        <div className="flex items-start gap-3 border-b border-white/15 pb-3">
          <button
            type="button"
            onClick={() => controller.inspectChibi(selectedSlotId)}
            className="group relative flex h-16 w-16 shrink-0 items-center justify-center border-2 border-[#00e5ff] bg-[#0b101d] p-1 shadow-[2px_2px_0_#000] transition hover:brightness-110"
          >
            <img
              src={chibiIdleUrl(selectedSlotId)}
              alt={selectedSlotDef.name}
              className="h-full w-full object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]"
            />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="ctr-font-mono inline-flex h-[16px] shrink-0 items-center bg-[#00e5ff] px-1.5 text-[7.5px] leading-none font-black text-[#070709] uppercase">
                  SLOT 0{lobbyUi.selectedSlot + 1}
                </span>
                <span className="ns-font-comic truncate text-[13px] leading-none font-black text-white italic uppercase">
                  {selectedSlotDef.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => controller.inspectChibi(selectedSlotId)}
                className="ctr-font-mono inline-flex shrink-0 items-center border border-[#f3e600] bg-[#f3e600] px-2 py-1 text-[8px] leading-none font-black text-[#070709] uppercase shadow-[2px_2px_0_#000] transition hover:brightness-110 active:scale-95 desktop:h-[26px] desktop:px-3 desktop:text-[9px]"
              >
                INSPECT ›
              </button>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[
                { label: 'HP', val: selectedSlotStats.maxHp, color: '#22c55e' },
                { label: 'STR', val: selectedSlotStats.str, color: '#ff1e5a' },
                { label: 'AGI', val: selectedSlotStats.agi, color: '#f3e600' },
                { label: 'INT', val: selectedSlotStats.int, color: '#00e5ff' },
              ].map((st) => (
                <div
                  key={st.label}
                  className="border border-white/15 bg-[#0d121f] px-1.5 py-1 text-center"
                  style={{ borderBottom: `2px solid ${st.color}` }}
                >
                  <div className="ctr-font-mono text-[6.5px] font-black text-slate-400">{st.label}</div>
                  <div className="ctr-font-mono text-[10px] leading-tight font-black text-white">{st.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-center gap-2">
          <div className="border-l-2 border-[#f3e600] bg-white/[0.03] px-2.5 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="ctr-font-mono bg-[#f3e600] px-1.5 py-0.5 text-[6.5px] leading-none font-black text-[#070709] uppercase">
                PASSIVE
              </span>
              <span className="ns-font-comic truncate text-[10px] leading-none font-black text-[#f3e600] uppercase">
                {selectedSlotPassive.name}
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[9px] leading-snug text-slate-200">
              {selectedSlotPassive.description}
            </p>
          </div>

          <div className="border-l-2 border-[#00e5ff] bg-white/[0.03] px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="ctr-font-mono bg-[#00e5ff] px-1.5 py-0.5 text-[6.5px] leading-none font-black text-[#070709] uppercase">
                SWITCH
              </span>
              <span className="ns-font-comic min-w-0 flex-1 truncate text-[10px] leading-none font-black text-white uppercase">
                {selectedSlotSwitch.name}
              </span>
              <span className="ctr-font-mono text-[7.5px] font-black text-[#00e5ff] uppercase">
                SYNERGY: {squadResonance.archetypeLabel}
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[9px] leading-snug text-slate-300">
              {selectedSlotSwitch.description}
            </p>
          </div>
        </div>
      </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col desktop:border-2 desktop:border-white/15 desktop:bg-[#07090f]/75 desktop:shadow-[4px_4px_0_#000]">
      {/* FILTER TAPE: ZZZ Urban Skew Chips (OWNED/DEX | ALL/STR/AGI/INT/MHP | ★) */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5 px-3 pt-2 pb-1.5">
        <button
          type="button"
          onClick={() => controller.toggleRosterShowLocked(!lobbyUi.rosterShowLocked)}
          className={`zzz-filter-chip ctr-touch-expand h-[24px] w-[54px] shrink-0 px-1.5 active:scale-95 ${
            lobbyUi.rosterShowLocked
              ? 'zzz-filter-chip-active'
              : '!border-[#00e5ff] !text-[#00e5ff]'
          }`}
        >
          <span className="ctr-font-mono whitespace-nowrap text-[8px] leading-none font-black uppercase">
            {lobbyUi.rosterShowLocked ? `ALL ${CHIBI_CATALOG.length}` : 'OWNED'}
          </span>
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1">
          {STAT_FILTERS.map((f) => {
            const active = lobbyUi.rosterFilter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => controller.setRosterFilter(f)}
                className={`zzz-filter-chip ctr-touch-expand h-[24px] px-1 active:scale-95 ${
                  f === 'ALL' ? 'w-[34px] shrink-0' : 'min-w-0 flex-1'
                } ${active ? 'zzz-filter-chip-active' : 'hover:border-white/75'}`}
              >
                <span className="ctr-font-mono flex items-center justify-center gap-0.5 whitespace-nowrap text-[7.5px] leading-none font-black uppercase">
                  {f !== 'ALL' && (
                    <img src={artUrl(STAT_ICON_MAP[f])} className="h-2.5 w-2.5 shrink-0 object-contain" alt="" />
                  )}
                  <span className="leading-none">{f}</span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="Cycle Rarity Filter"
          onClick={() => controller.setRosterRarityFilter(nextRarity)}
          className={`zzz-filter-chip ctr-touch-expand h-[24px] w-[44px] shrink-0 px-1 active:scale-95 ${
            lobbyUi.rosterRarityFilter !== 'ALL' ? 'zzz-filter-chip-active' : 'hover:border-white/75'
          }`}
        >
          <span className="ctr-font-mono whitespace-nowrap text-[8px] leading-none font-black">
            {lobbyUi.rosterRarityFilter === 'ALL' ? '★ ALL' : `★${lobbyUi.rosterRarityFilter}`}
          </span>
        </button>
      </div>

      {/* LOWER ROSTER: ZZZ Street Poster Sticker Cards */}
      <div className="ctr-scroll-region relative z-10 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 pb-3">
        {filteredUnits.length > 0 ? (
          <>
            <div className="grid auto-rows-max grid-cols-3 gap-2 desktop:grid-cols-4 desktop:gap-2.5">
              {filteredUnits.map((id) => {
                const cDef = getChibiById(id);
                const own = save.owned[id];
                const teamIdx = save.teamIds.indexOf(id);
                const inSquad = teamIdx !== -1;
                const theme = getChibiCardTheme(cDef.rarity, cDef.trait);
                const star = getStarDisplay(cDef.rarity);
                const archColor = ARCHETYPE_ACCENT[cDef.archetype];

                const borderColor = inSquad
                  ? '#00e5ff'
                  : cDef.rarity >= 7
                    ? '#f3e600'
                    : cDef.rarity === 6
                      ? '#ff1e5a'
                      : 'rgba(255,255,255,0.72)';

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => controller.inspectChibi(id)}
                    className={`zzz-poster-card ${own ? theme.foilClass : ''} flex aspect-[184/224] w-full flex-col justify-between text-left hover:brightness-110 active:scale-95 ${
                      own ? '' : 'opacity-70'
                    }`}
                    style={{
                      background: theme.innerBg,
                      borderColor,
                    }}
                  >
                    {/* Ghosted Stencil Archetype Watermark */}
                    <span
                      aria-hidden="true"
                      className="ns-font-comic pointer-events-none absolute right-1 bottom-6 z-0 text-[22px] leading-none font-black text-white/[0.09] italic uppercase"
                    >
                      {cDef.archetype}
                    </span>

                    {/* Left Vertical Archetype Color Bar */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px]"
                      style={{ backgroundColor: inSquad ? '#00e5ff' : archColor }}
                    />

                    {/* Top Row: Archetype Icon + Slot Tag LEFT | Rarity RIGHT */}
                    <div className="relative z-10 flex w-full items-center justify-between px-1.5 pt-1.5">
                      <div className="flex items-center gap-1">
                        <img
                          src={artUrl(STAT_ICON_MAP[cDef.archetype])}
                          className="h-3.5 w-3.5 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                          alt={cDef.archetype}
                        />
                        {inSquad && (
                          <span className="ctr-font-mono inline-flex h-[15px] items-center justify-center bg-[#00e5ff] px-1 text-[7.5px] leading-none font-black text-[#070709] shadow-[1px_1px_0_#000]">
                            <span className="leading-none">0{teamIdx + 1}</span>
                          </span>
                        )}
                      </div>

                      {theme.signatureBadge ? (
                        <span
                          className="ctr-font-mono inline-flex h-[15px] items-center justify-center border px-1 text-[6.5px] leading-none font-black uppercase shadow-[1px_1px_0_#000]"
                          style={{
                            background: theme.signatureBadge.bg,
                            color: theme.signatureBadge.text,
                            borderColor: theme.signatureBadge.border,
                          }}
                        >
                          <span className="leading-none">{theme.signatureBadge.short} ★{cDef.rarity}</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 pr-1">
                          <img src={artUrl(star.src)} className={`${star.sizeClass} object-contain`} alt="" />
                          <span
                            className={`ctr-font-mono text-[8.5px] leading-none font-black drop-shadow-[0_1px_2px_rgba(0,0,0,1)] ${star.textClass}`}
                          >
                            {cDef.rarity}
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Center Chibi Sprite */}
                    <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-1">
                      <img
                        src={chibiIdleUrl(id)}
                        className={`h-full w-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.92)] ${
                          own ? '' : 'grayscale'
                        }`}
                        alt=""
                      />
                      {!own && (
                        <span className="ctr-font-mono absolute bottom-1 left-1/2 z-20 inline-flex h-[16px] -translate-x-1/2 -skew-x-7 items-center justify-center border border-white/80 bg-[#070709]/95 px-2 text-[7px] leading-none font-black tracking-widest text-white uppercase shadow-[1.5px_1.5px_0_#000]">
                          <span className="skew-x-7 leading-none">LOCKED</span>
                        </span>
                      )}
                    </div>

                    {/* Bottom Nameplate */}
                    <div
                      className="relative z-20 flex h-[20px] shrink-0 items-center justify-center bg-[#070709] px-1 desktop:h-[22px]"
                      style={{ borderTop: `1.5px solid ${inSquad ? '#00e5ff' : 'rgba(255,255,255,0.22)'}` }}
                    >
                      <span className="line-clamp-1 text-center text-[7px] leading-none font-extrabold tracking-tight text-white uppercase min-[390px]:text-[7.5px] desktop:text-[8.5px]">
                        {cDef.name}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ZZZ Urban Dex Banner when player has few owned units so lower canvas feels intentional */}
            {!lobbyUi.rosterShowLocked && filteredUnits.length <= 6 && (
              <>
                <button
                  type="button"
                  onClick={() => controller.toggleRosterShowLocked(true)}
                  className="group relative mt-1 flex items-center justify-between gap-2 border-2 border-dashed border-white/25 bg-[#0c101a]/85 px-3 py-2.5 text-left transition hover:border-[#f3e600] active:scale-[0.99]"
                >
                  <div className="min-w-0">
                    <div className="ns-font-comic text-[10.5px] leading-none font-black tracking-wide text-[#f3e600] uppercase">
                      CHIBI DEX · {ownedIds.length}/{CHIBI_CATALOG.length} COLLECTED
                    </div>
                    <div className="mt-1 text-[8.5px] leading-snug font-semibold text-slate-300">
                      Preview all {CHIBI_CATALOG.length} Chibis, ★6 Overlords & ★7 Apex units.
                    </div>
                  </div>
                  <span className="ctr-font-mono inline-flex h-[24px] shrink-0 -skew-x-7 items-center justify-center bg-[#f3e600] px-2.5 text-[8px] leading-none font-black text-[#070709] uppercase shadow-[2px_2px_0_#000] transition group-hover:brightness-110">
                    <span className="skew-x-7 leading-none">VIEW DEX ›</span>
                  </span>
                </button>

                {featuredLockedUnits.length > 0 && (
                  <div className="hidden flex-col gap-2 pt-1 desktop:flex">
                    <div className="flex items-center justify-between">
                      <span className="ctr-font-mono text-[8.5px] font-black tracking-wider text-slate-300 uppercase">
                        LOCKED DEX PREVIEW · TAP TO INSPECT ★7 APEX & ★6 OVERLORDS
                      </span>
                      <span className="ctr-font-mono text-[8px] font-bold text-[#00e5ff] uppercase">
                        +{CHIBI_CATALOG.length - ownedIds.length} TO UNLOCK
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2.5">
                      {featuredLockedUnits.map((id) => {
                        const cDef = getChibiById(id);
                        const theme = getChibiCardTheme(cDef.rarity, cDef.trait);
                        const star = getStarDisplay(cDef.rarity);
                        const archColor = ARCHETYPE_ACCENT[cDef.archetype];
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => controller.inspectChibi(id)}
                            className="zzz-poster-card flex aspect-[184/224] w-full flex-col justify-between text-left opacity-80 transition hover:opacity-100 hover:brightness-110 active:scale-95"
                            style={{
                              background: theme.innerBg,
                              borderColor: cDef.rarity >= 7 ? '#f3e600' : '#ff1e5a',
                            }}
                          >
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[3px]"
                              style={{ backgroundColor: archColor }}
                            />
                            <div className="relative z-10 flex w-full items-center justify-between px-1.5 pt-1.5">
                              <img
                                src={artUrl(STAT_ICON_MAP[cDef.archetype])}
                                className="h-3.5 w-3.5 object-contain"
                                alt={cDef.archetype}
                              />
                              <span className="flex items-center gap-0.5 pr-1">
                                <img src={artUrl(star.src)} className={`${star.sizeClass} object-contain`} alt="" />
                                <span className={`ctr-font-mono text-[8.5px] leading-none font-black ${star.textClass}`}>
                                  {cDef.rarity}
                                </span>
                              </span>
                            </div>
                            <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-1">
                              <img
                                src={chibiIdleUrl(id)}
                                className="h-full w-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.92)] grayscale-[45%]"
                                alt=""
                              />
                              <span className="ctr-font-mono absolute bottom-1 left-1/2 z-20 inline-flex h-[15px] -translate-x-1/2 -skew-x-7 items-center justify-center border border-white/75 bg-[#070709]/95 px-1.5 text-[6.5px] leading-none font-black tracking-widest text-white uppercase">
                                <span className="skew-x-7 leading-none">LOCKED</span>
                              </span>
                            </div>
                            <div className="relative z-20 flex h-[20px] shrink-0 items-center justify-center border-t border-white/20 bg-[#070709] px-1 desktop:h-[22px]">
                              <span className="line-clamp-1 text-center text-[7px] leading-none font-extrabold tracking-tight text-white uppercase desktop:text-[8.5px]">
                                {cDef.name}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div className="ctr-font-mono py-10 text-center text-[10px] font-bold text-slate-300">
            NO CHIBIS MATCH THIS FILTER
          </div>
        )}
      </div>
      </div>
      </div>

      <BottomNav activeTab={lobbyUi.tab} save={save} lang={lang} onChangeTab={controller.changeTab} />

      <UnitDetailModal save={save} lobbyUi={lobbyUi} ownedIds={ownedIds} controller={controller} />
    </div>
  );
}
