import { useState } from 'react';
import {
  SKILL_CATALOG,
  getSkillById,
  getSkillLevelUpCost,
  getSkillPowerMultiplier,
} from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import { formatPowerNumber } from '../../game/EquipmentCatalog';
import type { MetaSaveState, RarityTier, SkillDef } from '../../game/GameTypes';
import type { AppLang } from '../../game/I18n';
import { computeMetaCombatPower, getActivePreset } from '../../game/MetaEngine';
import type { GameController, LobbyUiState } from '../GameStore';
import { BottomNav } from '../components/BottomNav';
import { AbilityEffectPills } from '../components/EffectPills';
import { SkillIcon } from '../components/Icons';
import { SlantedPlate } from '../components/SlantedPlate';

interface SkillsScreenProps {
  save: MetaSaveState;
  lobbyUi: LobbyUiState;
  lang?: AppLang;
  controller: GameController;
}

type SkillStatFilter = 'ALL' | 'STR' | 'AGI' | 'INT' | 'MHP';

const ARCHETYPE_THEME: Record<
  SkillDef['archetype'],
  { color: string; bg: string; label: string }
> = {
  STR: { color: '#ff1e5a', bg: '#ff1e5a', label: 'STR' },
  AGI: { color: '#22c55e', bg: '#22c55e', label: 'AGI' },
  INT: { color: '#00e5ff', bg: '#00e5ff', label: 'INT' },
  MHP: { color: '#f3e600', bg: '#f3e600', label: 'MHP' },
  SKILL: { color: '#c084fc', bg: '#a855f7', label: 'ACT' },
};

const SLOT_STAIRCASE_OFFSET = ['ml-0 mr-3', 'ml-1.5 mr-1.5', 'ml-3 mr-0', 'ml-4 -mr-1'] as const;

function getStarDisplay(rarity: RarityTier): { textClass: string; hex: string } {
  if (rarity >= 7) return { textClass: 'text-[#FFD426]', hex: '#FFD426' };
  if (rarity === 6) return { textClass: 'text-sky-200', hex: '#bae6fd' };
  if (rarity === 5) return { textClass: 'text-[#F3E600]', hex: '#F3E600' };
  if (rarity === 4) return { textClass: 'text-[#A78BFA]', hex: '#A78BFA' };
  if (rarity === 3) return { textClass: 'text-[#38BDF8]', hex: '#38BDF8' };
  return { textClass: 'text-[#34D399]', hex: '#34D399' };
}

export function SkillsScreen({ save, lobbyUi, lang = 'en', controller }: SkillsScreenProps) {
  const [statFilter, setStatFilter] = useState<SkillStatFilter>('ALL');
  const [showDesc, setShowDesc] = useState(false);
  const [previewLockedId, setPreviewLockedId] = useState<string | null>(null);

  const preset = getActivePreset(save);
  const combatPower = computeMetaCombatPower(save);
  const leadChibiId = save.teamIds[0];
  const leadDef = getChibiById(leadChibiId);

  const ownedSkillList = Object.values(save.ownedSkills).sort((a, b) => {
    const eqA = preset.skills.indexOf(a.skillId);
    const eqB = preset.skills.indexOf(b.skillId);
    if ((eqA !== -1) !== (eqB !== -1)) return eqA !== -1 ? -1 : 1;
    if (eqA !== -1 && eqB !== -1) return eqA - eqB;
    const defA = getSkillById(a.skillId);
    const defB = getSkillById(b.skillId);
    if (defB.rarity !== defA.rarity) return defB.rarity - defA.rarity;
    if (b.level !== a.level) return b.level - a.level;
    return defA.name.localeCompare(defB.name);
  });

  const filteredSkills = ownedSkillList.filter((own) => {
    if (statFilter === 'ALL') return true;
    return getSkillById(own.skillId).archetype === statFilter;
  });

  const lockedSkillList = SKILL_CATALOG.filter(
    (def) => !save.ownedSkills[def.id] && (statFilter === 'ALL' || def.archetype === statFilter),
  ).sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));

  // Always keep the Calling-Card Inspector alive: previewed locked skill -> selected owned skill -> active slot skill -> first owned skill
  const activePreviewLockedDef =
    previewLockedId && !save.ownedSkills[previewLockedId] ? getSkillById(previewLockedId) : null;
  const targetSlotSkillId = preset.skills[lobbyUi.selectedSkillSlot] ?? null;
  const focusedSkillId =
    (lobbyUi.selectedSkillId && save.ownedSkills[lobbyUi.selectedSkillId] ? lobbyUi.selectedSkillId : null) ??
    (targetSlotSkillId && save.ownedSkills[targetSlotSkillId] ? targetSlotSkillId : null) ??
    ownedSkillList[0]?.skillId ??
    null;

  const focusedOwn = activePreviewLockedDef ? null : focusedSkillId ? save.ownedSkills[focusedSkillId] ?? null : null;
  const focusedDef = activePreviewLockedDef ?? (focusedOwn ? getSkillById(focusedOwn.skillId) : null);
  const focusedEqIdx = focusedOwn ? preset.skills.indexOf(focusedOwn.skillId) : -1;
  const focusedUpCost = focusedOwn ? getSkillLevelUpCost(focusedOwn.level) : null;

  return (
    <div className="p5-skills-backdrop pointer-events-auto flex h-full w-full flex-col overflow-hidden text-white select-none">
      {/* TOP BAR: Crimson-Cut SKILLS Header + Collection Counter + CP/Gold */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 pt-2 pb-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[1240px] desktop:px-6 desktop:pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <SlantedPlate variant="pink" className="h-[24px] shrink-0 px-3.5">
            <h1 className="ns-font-comic whitespace-nowrap text-[11px] leading-none font-black tracking-[0.06em] text-white italic uppercase">
              SKILLS
            </h1>
          </SlantedPlate>

          <SlantedPlate variant="dark" className="h-[22px] shrink-0 px-2.5">
            <span className="ctr-font-mono text-[8.5px] leading-none font-extrabold">
              <span className="text-[#f3e600]">{ownedSkillList.length}</span>
              <span className="text-slate-400">/{SKILL_CATALOG.length}</span>
            </span>
          </SlantedPlate>
        </div>

        <SlantedPlate variant="dark" className="h-[24px] shrink-0 px-3">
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
          </div>
        </SlantedPlate>
      </header>

      <div className="flex min-h-0 flex-1 flex-col desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1240px] desktop:grid-cols-[410px_1fr] desktop:gap-5 desktop:px-6 desktop:pb-3">
      <div className="flex shrink-0 flex-col desktop:h-full desktop:min-h-0 desktop:gap-3">
      {/* UPPER STAGE: Persona 5 Diagonal Crimson Split (4 Staircase Slots Left + Break-Out Lead Chibi Right) */}
      <section
        aria-label="Active Skill Deck"
        className="p5-upper-stage relative z-10 flex shrink-0 items-stretch justify-between gap-2 px-3 py-2.5 desktop:border-2 desktop:border-white/20 desktop:px-4 desktop:py-3.5 desktop:shadow-[4px_4px_0_#000]"
      >
        {/* LEFT: 4 Staggered Diagonal Calling-Card Skill Slots (S1 -> S4) */}
        <div className="relative z-10 flex min-w-0 flex-[1.38] flex-col justify-between gap-[6px]">
          <div className="flex items-center gap-1.5">
            <span className="ns-label-tag ns-label-tag-pink text-[7.5px]">
              ACTIVE DECK
            </span>
            <span className="ctr-font-mono inline-flex h-[18px] items-center justify-center bg-[#f3e600] px-2 text-[8px] leading-none font-black text-[#070709] shadow-[1.5px_1.5px_0_#000]">
              <span className="leading-none">TARGET S{lobbyUi.selectedSkillSlot + 1}</span>
            </span>
          </div>

          <div className="flex flex-col gap-[5px]">
            {([0, 1, 2, 3] as const).map((sIdx) => {
              const sId = preset.skills[sIdx];
              const def = sId ? getSkillById(sId) : null;
              const own = sId ? save.ownedSkills[sId] : null;
              const isTarget = lobbyUi.selectedSkillSlot === sIdx;
              const arch = def ? ARCHETYPE_THEME[def.archetype] : null;
              const apLabel = def ? (def.consumeAllAp ? 'ALL' : `${def.apCost}AP`) : '—';

              return (
                <button
                  key={sIdx}
                  type="button"
                  aria-pressed={isTarget}
                  aria-label={def ? `Active Skill Slot ${sIdx + 1}: ${def.name}` : `Active Skill Slot ${sIdx + 1} (Empty)`}
                  onClick={() => {
                    setPreviewLockedId(null);
                    controller.selectSkillSlot(sIdx);
                    if (sId) controller.selectSkillItem(sId);
                  }}
                  className={`p5-slot-strip h-[34px] pl-1.5 pr-2 text-left active:scale-[0.98] desktop:h-[40px] ${
                    SLOT_STAIRCASE_OFFSET[sIdx]
                  } ${isTarget ? 'p5-slot-strip-active translate-x-[3px]' : 'hover:brightness-115'}`}
                  style={
                    !isTarget && arch
                      ? { borderLeft: `5px solid ${arch.color}` }
                      : isTarget
                        ? { borderLeft: '5px solid #e60039' }
                        : { borderLeft: '5px solid rgba(255,255,255,0.35)' }
                  }
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {/* Slot Index Pill */}
                      <span
                        className={`ctr-font-mono inline-flex h-[18px] w-[20px] shrink-0 items-center justify-center text-[8px] leading-none font-black ${
                          isTarget
                            ? 'bg-[#070709] text-[#f3e600]'
                            : 'bg-[#e60039] text-white'
                        }`}
                      >
                        S{sIdx + 1}
                      </span>

                      {def ? (
                        <>
                          <SkillIcon
                            skillId={def.id}
                            className="h-6 w-6 shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={`ns-font-comic truncate text-[10px] leading-none font-black uppercase ${
                                isTarget ? 'text-[#070709]' : 'text-white'
                              }`}
                            >
                              {def.name}
                            </div>
                            <div
                              className={`ctr-font-mono mt-0.5 flex items-center gap-1 text-[7px] leading-none font-extrabold uppercase ${
                                isTarget ? 'text-[#070709]/80' : 'text-slate-300'
                              }`}
                            >
                              <span>Lv.{own?.level ?? 1}</span>
                              <span>·</span>
                              <span style={!isTarget && arch ? { color: arch.color } : undefined}>
                                {arch?.label}
                              </span>
                            </div>
                          </div>
                        </>
                      ) : (
                        <span
                          className={`ctr-font-mono text-[8.5px] leading-none font-black tracking-wider uppercase ${
                            isTarget ? 'text-[#070709]' : 'text-slate-400'
                          }`}
                        >
                          + EMPTY SLOT
                        </span>
                      )}
                    </div>

                    {/* Right AP Cutout */}
                    {def && (
                      <span
                        className={`ctr-font-mono inline-flex h-[18px] shrink-0 items-center justify-center px-1.5 text-[8px] leading-none font-black ${
                          isTarget
                            ? 'bg-[#e60039] text-white'
                            : 'border border-white/25 bg-[#151924] text-[#f3e600]'
                        }`}
                      >
                        <span className="leading-none">{apLabel}</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Break-Out Lead Chibi Showcase + Preset 1-2-3 & AUTO Controls */}
        <div className="relative z-10 flex w-[132px] shrink-0 flex-col items-center justify-between desktop:w-[152px]">
          {/* Lead Chibi bursting over Crimson Halftone Slash */}
          <div className="relative flex h-[126px] w-full items-center justify-center desktop:h-[138px]">
            <div aria-hidden="true" className="p5-chibi-burst" />
            <span
              aria-hidden="true"
              className="ns-font-comic pointer-events-none absolute top-0.5 right-0 text-[8px] leading-none tracking-widest text-white/40 uppercase"
            >
              P5·DECK
            </span>
            <img
              src={chibiIdleUrl(leadChibiId)}
              alt={leadDef.name}
              className="relative z-10 h-[118px] w-[118px] object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.92)] desktop:h-[130px] desktop:w-[130px]"
            />
          </div>

          {/* Compact Preset 1-2-3 + AUTO EQUIP Controls */}
          <div className="relative z-20 flex w-full flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1 bg-[#070709]/92 px-1.5 py-1 border-2 border-white shadow-[2px_2px_0_#000]">
              <span className="ctr-font-mono text-[7px] leading-none font-black text-slate-300 uppercase">
                SET
              </span>
              <div className="flex items-center gap-1">
                {([0, 1, 2] as const).map((pIdx) => {
                  const active = save.activePresetIndex === pIdx;
                  return (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => controller.selectPreset(pIdx)}
                      aria-label={`Select Preset ${pIdx + 1}`}
                      className={`ctr-touch-expand ctr-font-mono inline-flex h-[18px] w-[22px] items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                        active
                          ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                          : 'border-white/30 bg-[#151924] text-white hover:border-white/75'
                      }`}
                    >
                      <span className="leading-none">{pIdx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={controller.autoEquipSkills}
              className="ns-vec-btn-cyan ctr-touch-expand h-[24px] w-full transition hover:brightness-110 active:scale-95"
            >
              <span className="ns-font-comic whitespace-nowrap text-[9px] leading-none font-black tracking-wide text-[#070709] italic uppercase">
                AUTO EQUIP
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* MIDDLE: LIVE CALLING-CARD INSPECTOR (Zero Modal Needed — Instant Read, Equip & Level Up!) */}
      {focusedDef && (() => {
        const arch = ARCHETYPE_THEME[focusedDef.archetype];
        const star = getStarDisplay(focusedDef.rarity);
        const isLockedPreview = !focusedOwn || !focusedUpCost;
        const multPct = focusedOwn ? Math.round(getSkillPowerMultiplier(focusedOwn.level) * 100) : 100;
        const nextMultPct =
          focusedOwn && focusedOwn.level < 20
            ? Math.round(getSkillPowerMultiplier(focusedOwn.level + 1) * 100)
            : null;
        const canLvUp =
          Boolean(focusedOwn && focusedUpCost) &&
          focusedOwn!.copies >= focusedUpCost!.copies &&
          save.gold >= focusedUpCost!.gold &&
          focusedOwn!.level < 20;
        const isInTargetSlot = !isLockedPreview && focusedEqIdx === lobbyUi.selectedSkillSlot;

        return (
          <section
            aria-label="Focused Skill Calling Card"
            className="relative z-10 mx-2.5 mt-2 shrink-0 desktop:mx-0 desktop:mt-0 desktop:flex desktop:min-h-0 desktop:flex-1 desktop:flex-col"
          >
            <div
              className="p5-calling-card px-2.5 py-2 desktop:flex desktop:flex-1 desktop:flex-col desktop:justify-between desktop:p-4"
              style={{ borderLeftColor: arch.color }}
            >
              {/* Top Row: Icon + Name + Meta Stamps */}
              <div className="relative z-10 flex items-center gap-2 pr-4">
                <div
                  className="flex h-10 w-10 shrink-0 -rotate-3 items-center justify-center border-2 bg-[#070709] p-1 shadow-[2px_2px_0_#000] desktop:h-12 desktop:w-12"
                  style={{ borderColor: arch.color }}
                >
                  <SkillIcon skillId={focusedDef.id} className="h-full w-full object-contain" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="ns-font-comic text-[13px] leading-none font-black tracking-wide text-white italic uppercase desktop:text-[14.5px]">
                      {focusedDef.name}
                    </h2>
                    <span
                      className="ctr-font-mono inline-flex h-[16px] items-center justify-center px-1.5 text-[7.5px] leading-none font-black text-[#070709] uppercase"
                      style={{ backgroundColor: arch.color }}
                    >
                      <span className="leading-none">{arch.label}</span>
                    </span>
                    <span className={`ctr-font-mono text-[8.5px] leading-none font-black ${star.textClass}`}>
                      ★{focusedDef.rarity}
                    </span>
                    {isLockedPreview && (
                      <span className="ctr-font-mono inline-flex h-[15px] items-center border border-white/60 bg-[#070709] px-1.5 text-[7px] leading-none font-black text-slate-200 uppercase">
                        LOCKED PREVIEW
                      </span>
                    )}
                  </div>

                  {/* Ransom-Note Stat Cutouts */}
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="ns-stat-chip border-[#00e5ff]/75 text-[7.5px] text-[#00e5ff]">
                      {focusedDef.consumeAllAp ? 'ALL AP' : `${focusedDef.apCost} AP`}
                    </span>
                    <span className="ns-stat-chip border-[#f3e600]/75 text-[7.5px] text-[#f3e600]">
                      {focusedDef.cooldown > 0 ? `CD ${focusedDef.cooldown} TURN` : 'NO COOLDOWN'}
                    </span>
                    {!isLockedPreview && focusedOwn && focusedUpCost ? (
                      <>
                        <span className="ns-stat-chip border-white/30 text-[7.5px] text-white">
                          LV.{focusedOwn.level}/20 · ×{multPct}%
                          {nextMultPct !== null && (
                            <span className="hidden text-emerald-300 desktop:inline"> → ×{nextMultPct}%</span>
                          )}
                        </span>
                        <span
                          className={`ns-stat-chip text-[7.5px] ${
                            focusedOwn.copies >= focusedUpCost.copies
                              ? 'border-emerald-400/80 text-emerald-300'
                              : 'border-white/25 text-slate-300'
                          }`}
                        >
                          {focusedOwn.level >= 20 ? 'MAX' : `${focusedOwn.copies}/${focusedUpCost.copies} COPY`}
                        </span>
                      </>
                    ) : (
                      <span className="ns-stat-chip border-white/25 text-[7.5px] text-slate-300">
                        BASE ×100% POWER
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Structured Effect Pills + Collapsible (i) Text Toggle on mobile / Always visible on Desktop */}
              <div className="relative z-10 mt-1.5 border-t border-white/12 pt-1.5 desktop:mt-2.5 desktop:pt-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <AbilityEffectPills effects={focusedDef.effects} />
                  </div>
                  <button
                    type="button"
                    aria-expanded={showDesc}
                    aria-label="Toggle Skill Description"
                    onClick={() => setShowDesc((v) => !v)}
                    className={`ctr-font-mono inline-flex h-[18px] w-[20px] shrink-0 items-center justify-center border text-[8.5px] leading-none font-black transition active:scale-95 desktop:hidden ${
                      showDesc
                        ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                        : 'border-white/35 bg-[#090c14] text-[#00e5ff] hover:border-[#00e5ff]'
                    }`}
                  >
                    i
                  </button>
                </div>
                <p
                  className={`mt-1.5 border-l-2 border-[#00e5ff] bg-black/55 px-2.5 py-1.5 text-[9px] leading-snug font-semibold text-slate-200 desktop:block desktop:text-[10px] ${
                    showDesc ? 'block' : 'hidden'
                  }`}
                >
                  {focusedDef.description}
                </p>
              </div>

              {/* Inline Action Buttons: Instant EQUIP / REMOVE + LV UP (or Unlock CTA if Locked Preview) */}
              {isLockedPreview ? (
                <div className="relative z-10 mt-2">
                  <button
                    type="button"
                    onClick={() => controller.changeTab('gacha')}
                    className="ctr-touch-expand flex h-[32px] w-full -skew-x-7 items-center justify-center border-2 border-[#070709] bg-[#00e5ff] px-3 shadow-[2.5px_2.5px_0_#e60039] transition hover:brightness-110 active:scale-95"
                  >
                    <span className="ns-font-comic skew-x-7 whitespace-nowrap text-[10px] leading-none font-black tracking-wide text-[#070709] uppercase">
                      UNLOCK VIA GACHA SUMMONS ›
                    </span>
                  </button>
                </div>
              ) : (
                <div className="relative z-10 mt-2 grid grid-cols-[1.15fr_1fr] gap-2">
                  {isInTargetSlot ? (
                    <button
                      type="button"
                      onClick={() => controller.unequipSkill(focusedEqIdx as 0 | 1 | 2 | 3)}
                      className="ctr-touch-expand flex h-[30px] -skew-x-7 items-center justify-center border-2 border-[#ff1e5a] bg-[#2a0d17] px-2 shadow-[2px_2px_0_#000] transition hover:bg-[#3d1221] active:scale-95"
                    >
                      <span className="ns-font-comic skew-x-7 whitespace-nowrap text-[9.5px] leading-none font-black tracking-wide text-rose-200 uppercase">
                        UNEQUIP S{focusedEqIdx + 1}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => controller.equipSkill(lobbyUi.selectedSkillSlot, focusedOwn!.skillId)}
                      className="ctr-touch-expand flex h-[30px] -skew-x-7 items-center justify-center border-2 border-[#070709] bg-[#f3e600] px-2 shadow-[2.5px_2.5px_0_#e60039] transition hover:brightness-105 active:scale-95"
                    >
                      <span className="ns-font-comic skew-x-7 whitespace-nowrap text-[10px] leading-none font-black tracking-wide text-[#070709] uppercase">
                        {focusedEqIdx !== -1
                          ? `MOVE S${focusedEqIdx + 1} → S${lobbyUi.selectedSkillSlot + 1}`
                          : `EQUIP → S${lobbyUi.selectedSkillSlot + 1}`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!canLvUp}
                    onClick={() => controller.levelUpSkill(focusedOwn!.skillId)}
                    className={`ctr-touch-expand flex h-[30px] -skew-x-7 items-center justify-center border-2 px-2 shadow-[2px_2px_0_#000] transition ${
                      canLvUp
                        ? 'cursor-pointer border-white bg-[#e60039] text-white hover:brightness-115 active:scale-95'
                        : 'cursor-not-allowed border-white/25 bg-[#161b26] text-slate-400'
                    }`}
                  >
                    <span className="ctr-font-mono skew-x-7 inline-flex items-center gap-1 whitespace-nowrap text-[8.5px] leading-none font-black uppercase">
                      {focusedOwn!.level >= 20 ? (
                        <span>MAX LV</span>
                      ) : (
                        <>
                          <span>LV UP</span>
                          <span className={canLvUp ? 'text-[#f3e600]' : 'text-slate-400'}>
                            · {focusedUpCost!.gold.toLocaleString('en-US')}G
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </section>
        );
      })()}

      </div>

      <div className="flex min-h-0 flex-1 flex-col desktop:border-2 desktop:border-white/15 desktop:bg-[#07090f]/75 desktop:shadow-[4px_4px_0_#000]">
      {/* STAT ARCHETYPE FILTER BAR (Ransom-Note Slanted Tabs) */}
      <div className="relative z-10 flex shrink-0 items-center justify-between gap-1.5 px-3 pt-2 pb-1">
        <div className="flex items-center gap-1.5">
          {(['ALL', 'STR', 'AGI', 'INT', 'MHP'] as const).map((f) => {
            const active = statFilter === f;
            const accent = f === 'ALL' ? '#e60039' : ARCHETYPE_THEME[f].color;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => setStatFilter(f)}
                className={`p5-filter-pill h-[22px] px-2.5 text-[8px] leading-none font-black uppercase active:scale-95 ${
                  active ? 'p5-filter-pill-active' : 'hover:border-white/70'
                }`}
                style={active && f !== 'ALL' ? { backgroundColor: accent, color: '#070709', borderColor: '#070709' } : undefined}
              >
                <span className="ctr-font-mono leading-none">{f}</span>
              </button>
            );
          })}
        </div>

        <span className="ns-label-tag text-[7.5px]">
          {filteredSkills.length} SKILL{filteredSkills.length === 1 ? '' : 'S'}
        </span>
      </div>

      {/* LOWER COLLECTION: Persona 5 Staggered Cut-Paper Skill Strips (Grid on Desktop) */}
      <div className="ctr-scroll-region relative z-10 flex min-h-0 flex-1 flex-col gap-[7px] overflow-y-auto px-3 pt-1 pb-3 desktop:grid desktop:auto-rows-max desktop:grid-cols-2 desktop:gap-2.5">
        {filteredSkills.length === 0 ? (
          <div className="ctr-font-mono flex flex-col items-center justify-center gap-2 py-10 text-center text-[10px] font-bold text-slate-300 desktop:col-span-full desktop:py-6">
            <img
              src={artUrl(ART_MANIFEST.uiKit.iconSkills)}
              alt=""
              className="h-9 w-9 object-contain opacity-55"
            />
            <span>NO {statFilter === 'ALL' ? '' : `${statFilter} `}SKILLS UNLOCKED</span>
          </div>
        ) : (
          filteredSkills.map((own, idx) => {
            const def = getSkillById(own.skillId);
            const eqIdx = preset.skills.indexOf(own.skillId);
            const isEq = eqIdx !== -1;
            const isSel = !activePreviewLockedDef && focusedSkillId === own.skillId;
            const upCost = getSkillLevelUpCost(own.level);
            const canLvUp = own.copies >= upCost.copies && save.gold >= upCost.gold && own.level < 20;
            const arch = ARCHETYPE_THEME[def.archetype];
            const star = getStarDisplay(def.rarity);
            const apLabel = def.consumeAllAp ? 'ALL' : `${def.apCost}AP`;
            // Subtle Persona 5 zig-zag horizontal cadence across rows
            const staggerClass = idx % 2 === 0 ? 'mr-1.5 ml-0' : 'ml-1.5 mr-0';

            return (
              <button
                key={own.skillId}
                type="button"
                aria-pressed={isSel}
                onClick={() => {
                  setPreviewLockedId(null);
                  controller.selectSkillItem(own.skillId);
                }}
                className={`p5-skill-strip min-h-[54px] shrink-0 py-1.5 pl-2 pr-2 text-left active:scale-[0.985] ${staggerClass} desktop:mx-0 ${
                  isSel ? 'p5-skill-strip-selected translate-x-[2px]' : 'hover:border-white/60'
                }`}
                style={{
                  borderLeft: `6px solid ${isSel ? '#e60039' : arch.color}`,
                }}
              >
                <div className="flex w-full min-w-0 items-center justify-between gap-2">
                  {/* Left: Oversized Icon Breaking Slightly Out + Name & Effect Preview */}
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <div
                      className={`relative flex h-10 w-10 shrink-0 items-center justify-center border-2 p-1 shadow-[2px_2px_0_#000] ${
                        isSel ? 'border-[#070709] bg-[#070709] -rotate-3' : 'border-white/25 bg-[#070709]'
                      }`}
                    >
                      <SkillIcon
                        skillId={def.id}
                        className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                      />
                      {canLvUp && (
                        <span
                          aria-label="Upgrade Available"
                          className="absolute -top-1.5 -right-1.5 h-3 w-3 rounded-full border-2 border-[#070709] bg-[#f3e600]"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`ns-font-comic truncate text-[11.5px] leading-none font-black uppercase ${
                            isSel ? 'text-[#070709]' : 'text-white'
                          }`}
                        >
                          {def.name}
                        </span>
                        <span
                          className={`ctr-font-mono inline-flex shrink-0 items-center justify-center px-1 py-[2.5px] text-[6.5px] leading-none font-black uppercase desktop:hidden ${
                            isSel ? 'bg-[#070709] text-[#f3e600]' : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          Lv.{own.level}
                        </span>
                        <span
                          className="ctr-font-mono shrink-0 text-[7.5px] leading-none font-black desktop:hidden"
                          style={{ color: isSel ? '#b8002e' : star.hex }}
                        >
                          ★{def.rarity}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span
                          className={`ctr-font-mono hidden shrink-0 items-center justify-center px-1.5 py-[2.5px] text-[7.5px] leading-none font-black uppercase desktop:inline-flex ${
                            isSel ? 'bg-[#070709] text-[#f3e600]' : 'bg-white/12 text-slate-200'
                          }`}
                        >
                          Lv.{own.level} · ★{def.rarity}
                        </span>
                        <AbilityEffectPills
                          effects={def.effects}
                          compact
                          tone={isSel ? 'light' : 'dark'}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right: Equipped Slot Tag + Chunky Ransom-Note AP Stamp */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isEq && (
                      <span
                        className={`ctr-font-mono inline-flex h-[20px] -skew-x-7 items-center justify-center border-2 px-1.5 text-[8px] leading-none font-black ${
                          isSel
                            ? 'border-[#070709] bg-[#e60039] text-white'
                            : 'border-[#070709] bg-[#00e5ff] text-[#070709]'
                        }`}
                      >
                        <span className="skew-x-7 leading-none">S{eqIdx + 1}</span>
                      </span>
                    )}

                    <div
                      className={`p5-ap-stamp min-w-[38px] px-1.5 py-[4px] ${
                        isSel
                          ? 'bg-[#070709] text-[#f3e600]'
                          : 'bg-[#f8fafc] text-[#070709]'
                      }`}
                    >
                      <span className="ctr-font-mono text-[8.5px] leading-none font-black uppercase">
                        {apLabel}
                      </span>
                      {def.cooldown > 0 && (
                        <span
                          className={`ctr-font-mono mt-[2px] text-[6.5px] leading-none font-extrabold ${
                            isSel ? 'text-rose-300' : 'text-[#e60039]'
                          }`}
                        >
                          CD {def.cooldown}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })
        )}

        {/* DESKTOP LOCKED SKILL GRIMOIRE: Fill right column cleanly with inspectable unlockable skills */}
        {lockedSkillList.length > 0 && (
          <div className="hidden col-span-full mt-1 border-t border-white/15 pt-2.5 desktop:block">
            <div className="mb-2 flex items-center justify-between px-0.5">
              <span className="ctr-font-mono text-[8.5px] font-black tracking-wider text-slate-300 uppercase">
                SKILL GRIMOIRE · TAP TO PREVIEW ({lockedSkillList.length} UNLOCKABLE)
              </span>
              <span className="ctr-font-mono text-[8px] font-bold text-[#00e5ff] uppercase">
                GACHA SUMMONS
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {lockedSkillList.map((def) => {
                const isSel = activePreviewLockedDef?.id === def.id;
                const arch = ARCHETYPE_THEME[def.archetype];
                const star = getStarDisplay(def.rarity);
                const apLabel = def.consumeAllAp ? 'ALL' : `${def.apCost}AP`;

                return (
                  <button
                    key={def.id}
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => setPreviewLockedId(def.id)}
                    className={`p5-skill-strip min-h-[52px] py-1.5 pr-2 pl-2 text-left transition active:scale-[0.985] ${
                      isSel
                        ? 'p5-skill-strip-selected translate-x-[2px] opacity-100'
                        : 'opacity-75 hover:border-white/60 hover:opacity-100'
                    }`}
                    style={{
                      borderLeft: `6px solid ${isSel ? '#00e5ff' : arch.color}`,
                    }}
                  >
                    <div className="flex w-full min-w-0 items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-white/20 bg-[#070709] p-1">
                          <SkillIcon
                            skillId={def.id}
                            className={`h-full w-full object-contain ${isSel ? '' : 'grayscale-[50%]'}`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`ns-font-comic truncate text-[11px] leading-none font-black uppercase ${
                                isSel ? 'text-[#070709]' : 'text-white'
                              }`}
                            >
                              {def.name}
                            </span>
                            <span
                              className="ctr-font-mono shrink-0 text-[7.5px] leading-none font-black desktop:hidden"
                              style={{ color: isSel ? '#b8002e' : star.hex }}
                            >
                              ★{def.rarity}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span
                              className="ctr-font-mono hidden shrink-0 text-[8px] leading-none font-black desktop:inline"
                              style={{ color: isSel ? '#b8002e' : star.hex }}
                            >
                              ★{def.rarity}
                            </span>
                            <AbilityEffectPills
                              effects={def.effects}
                              compact
                              tone={isSel ? 'light' : 'dark'}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <span className="ctr-font-mono inline-flex h-[17px] items-center border border-white/30 bg-[#070709]/90 px-1.5 text-[7px] leading-none font-black text-slate-300 uppercase desktop:hidden">
                          LOCKED
                        </span>
                        <div
                          className={`p5-ap-stamp min-w-[36px] px-1.5 py-[3px] ${
                            isSel ? 'bg-[#070709] text-[#f3e600]' : 'bg-[#e2e8f0] text-[#070709]'
                          }`}
                        >
                          <span className="ctr-font-mono text-[8px] leading-none font-black uppercase">
                            {apLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      </div>
      </div>

      <BottomNav activeTab={lobbyUi.tab} save={save} lang={lang} onChangeTab={controller.changeTab} />
    </div>
  );
}
