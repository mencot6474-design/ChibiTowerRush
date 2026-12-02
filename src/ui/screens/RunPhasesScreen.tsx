import { Suspense, lazy, useState } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import { getEffectiveSkillCooldown } from '../../game/CombatEngine';
import { getEventById, getEventSignalTier } from '../../game/EventCatalog';
import type { EventOptionDef, SignalTier, TowerRunState } from '../../game/GameTypes';
import { getMaterialById } from '../../game/MaterialCatalog';
import { MAX_ACTIVE_RELICS, getRelicById } from '../../game/RelicCatalog';
import {
  formatRunSeed,
  getAscensionModifierById,
  getChapterModifier,
  getExtractionRetention,
  getSectorPriceScale,
  getShrinePrices,
  scaleEventGold,
  scaleEventMaxHp,
} from '../../game/TowerRunEngine';
import {
  getBossPassiveById,
  getPortalByColor,
  getTowerAnomalyById,
} from '../../game/TowerSystemsCatalog';
import type { BattleUiState, GameController, SkillPickerMode } from '../GameStore';
import { MaterialIcon, ModifierIcon, RelicIcon, SkillIcon } from '../components/Icons';

const EndingCutsceneModal = lazy(() =>
  import('../components/EndingCutsceneModal').then((m) => ({ default: m.EndingCutsceneModal })),
);
const GuideModal = lazy(() =>
  import('../components/GuideModal').then((m) => ({ default: m.GuideModal })),
);
import { rarityTileClasses } from '../components/Rarity';
import {
  LoadoutModal,
  RetreatConfirmModal,
  RunMenuModal,
  RunTopBar,
  SkillPickerModal,
} from '../components/RunOverlays';
import {
  type GateIconKind,
  ShibuyaChoiceRow,
  ShibuyaCtaButton,
  ShibuyaDeck,
  ShibuyaEncounterCard,
  ShibuyaMerchCard,
  ShibuyaRibbon,
} from '../components/ShibuyaUiKit';
import { SlantedPlate } from '../components/SlantedPlate';

function formatFirstClearFloorsLabel(floors?: number[]): string {
  if (!floors || floors.length === 0) return '';
  const sorted = [...new Set(floors)].sort((a, b) => a - b);
  if (sorted.length === 1) return `B${sorted[0]}F`;
  if (sorted.length === 2) return `B${sorted[0]}F · B${sorted[1]}F`;
  return `B${sorted[0]}F–B${sorted[sorted.length - 1]}F (${sorted.length}×)`;
}

function getEventOptionVisual(opt: EventOptionDef, floor: number, maxHp: number) {
  const o = opt.outcome;
  const hpCostPct = 'hpCostPct' in o && typeof o.hpCostPct === 'number' ? o.hpCostPct : 0;
  const cleanTitle = opt.label.replace(/\s*\(-\d+%\s*HP\)$/i, '');

  if (o.kind === 'safeExtract') {
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: ART_MANIFEST.currencies.gem,
      kickerTone: 'text-[#f3e600]',
      borderColor: '#f3e600',
      rewardBadge: '100% EXTRACT',
      desc: opt.description,
    };
  }
  if (o.kind === 'healPct') {
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.rooms.rest,
      kickerTone: 'text-emerald-300',
      borderColor: '#34d399',
      rewardBadge: `+${o.pct}% HP`,
      desc: opt.description,
    };
  }
  if (o.kind === 'gainMaxHp') {
    const scaledHp = scaleEventMaxHp(o.amount, maxHp);
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.stats.MHP,
      kickerTone: hpCostPct > 0 ? 'text-rose-300' : 'text-sky-300',
      borderColor: hpCostPct > 0 ? '#fb7185' : '#38bdf8',
      rewardBadge: `+${scaledHp} MHP`,
      desc: `Gain +${scaledHp} Max HP permanently for this run${hpCostPct > 0 ? ` (-${hpCostPct}% current HP)` : ''}.`,
    };
  }
  if (o.kind === 'tradeHpForRelic') {
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.relicDefault,
      kickerTone: 'text-[#f3e600]',
      borderColor: '#ff1e6e',
      rewardBadge: 'RELIC',
      desc: opt.description,
    };
  }
  if (o.kind === 'empowerSkill') {
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.stats.SKILL,
      kickerTone: hpCostPct > 0 ? 'text-rose-300' : 'text-violet-300',
      borderColor: hpCostPct > 0 ? '#fb7185' : '#a78bfa',
      rewardBadge: `+${o.bonusPct}% SKILL`,
      desc: opt.description,
    };
  }
  if (o.kind === 'boostAllStats') {
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.stats.STR,
      kickerTone: hpCostPct > 0 ? 'text-rose-300' : 'text-[#f3e600]',
      borderColor: hpCostPct > 0 ? '#fb7185' : '#f3e600',
      rewardBadge: `+${o.pct}% STATS`,
      desc: opt.description,
    };
  }
  if (o.kind === 'triggerAmbush') {
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: o.isElite ? ART_MANIFEST.rooms.elite : ART_MANIFEST.rooms.combat,
      kickerTone: 'text-[#ff1e6e]',
      borderColor: '#ff1e6e',
      rewardBadge: `AMBUSH +${o.rewardBonusPct}%`,
      desc: opt.description,
    };
  }
  if (o.kind === 'gamble') {
    const winGoldTxt = o.winGold ? `+${scaleEventGold(o.winGold, floor)}G` : '';
    const winParts = [
      o.winRelic ? 'Relic' : '',
      winGoldTxt,
      o.winGems ? `+${o.winGems} Gems` : '',
      o.winStatsPct ? `+${o.winStatsPct}% Stats` : '',
    ].filter(Boolean);
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: ART_MANIFEST.currencies.gold,
      kickerTone: 'text-[#f3e600]',
      borderColor: '#f3e600',
      rewardBadge: `${Math.round(o.winChance * 100)}% WIN`,
      desc: `${Math.round(o.winChance * 100)}%: ${winParts.join(' · ')}. Fail: -${o.loseHpPct}% HP${o.loseCurse ? ' & +1 Curse' : ''}.`,
    };
  }
  if (o.kind === 'grantBlessing') {
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.soulInherit,
      kickerTone: 'text-[#00e5ff]',
      borderColor: '#00e5ff',
      rewardBadge: 'BLESSING',
      desc: opt.description,
    };
  }
  if (o.kind === 'inflictCurseForJackpot') {
    const goldPart = o.gold ? `+${scaleEventGold(o.gold, floor)}G` : '';
    const parts = [
      o.relic ? 'Relic' : '',
      o.statsPct ? `+${o.statsPct}% Stats` : '',
      o.levelUp ? `+${o.levelUp} LV` : '',
      goldPart,
      o.gems ? `+${o.gems} Gems` : '',
    ].filter(Boolean);
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: ART_MANIFEST.statuses.curse,
      kickerTone: 'text-rose-300',
      borderColor: '#c084fc',
      rewardBadge: '+CURSE',
      desc: `Accept 1 Corruption → ${parts.join(' · ')}.`,
    };
  }
  if (o.kind === 'purifyCurse') {
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: ART_MANIFEST.rooms.rest,
      kickerTone: 'text-emerald-300',
      borderColor: '#34d399',
      rewardBadge: 'PURIFY',
      desc: opt.description,
    };
  }
  if (o.kind === 'transmuteRelic') {
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: ART_MANIFEST.relicDefault,
      kickerTone: 'text-violet-300',
      borderColor: '#a78bfa',
      rewardBadge: 'TRANSMUTE',
      desc: `Trade 1 non-Boss Relic for a new Relic (50% Boss! Or +${scaleEventGold(o.fallbackGold, floor)}G).`,
    };
  }
  if (o.kind === 'levelBoost') {
    return {
      cleanTitle,
      hpCostPct,
      icon: ART_MANIFEST.stats.AGI,
      kickerTone: 'text-[#f3e600]',
      borderColor: '#f3e600',
      rewardBadge: `+${o.levels} LV`,
      desc: opt.description,
    };
  }
  if (o.kind === 'openPortal') {
    const portal = getPortalByColor(o.portalColor);
    return {
      cleanTitle,
      hpCostPct: 0,
      icon: ART_MANIFEST.soulInherit,
      kickerTone: 'text-[#00e5ff]',
      borderColor: '#00e5ff',
      rewardBadge: portal.kicker,
      desc: opt.description,
    };
  }
  const scaledG = scaleEventGold(o.gold, floor);
  return {
    cleanTitle,
    hpCostPct,
    icon: ART_MANIFEST.currencies.gold,
    kickerTone: 'text-[#f3e600]',
    borderColor: hpCostPct > 0 ? '#fb7185' : '#34d399',
    rewardBadge: `+${scaledG}G`,
    desc: hpCostPct > 0 ? `Lose ${hpCostPct}% HP, claim +${scaledG} Gold.` : `Safely pocket +${scaledG} Gold.`,
  };
}

interface RunPhasesScreenProps {
  run: TowerRunState;
  battleUi: BattleUiState;
  skillPicker: SkillPickerMode;
  endingCutsceneStep: number;
  reducedMotion: boolean;
  controller: GameController;
}

export function RunPhasesScreen({
  run,
  battleUi,
  skillPicker,
  endingCutsceneStep,
  reducedMotion,
  controller,
}: RunPhasesScreenProps) {
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(1);

  const overlays = (
    <>
      <LoadoutModal run={run} combat={null} activeTab={battleUi.backpackTab} controller={controller} />
      <RunMenuModal open={battleUi.runMenuOpen} run={run} muted={battleUi.muted} controller={controller} />
      <RetreatConfirmModal open={battleUi.retreatConfirmOpen} run={run} controller={controller} />
      <SkillPickerModal run={run} mode={skillPicker} controller={controller} />
      {battleUi.guideOpen && (
        <Suspense fallback={null}>
          <GuideModal open={battleUi.guideOpen} onClose={() => controller.toggleBattleGuide(false)} />
        </Suspense>
      )}
    </>
  );

  // === FLOOR PICKER (DIEGETIC IN-WORLD PORTALS + ILLUSTRATED COMIC PLATES + PIXI GLOWING STONE PATHS) ===
  if (run.phase === 'picker') {
    const isBossFloor = run.floor % 10 === 0;
    const chapterMod = getChapterModifier(run.backdropId);
    const nextBossFloor = Math.ceil(run.floor / 10) * 10;

    const kindMeta: Record<
      TowerRunState['roomChoices'][number]['kind'],
      {
        kicker: string;
        icon: GateIconKind;
        color: string;
        darkKicker: boolean;
        stakes: string;
        plate: string;
        wideSpike?: boolean;
      }
    > = {
      boss: {
        kicker: 'BOSS',
        icon: 'boss',
        color: '#ff1e5a',
        darkKicker: false,
        stakes: '★6 Mat · Boss Relic',
        plate: ART_MANIFEST.uiKit.runGateBoss,
        wideSpike: true,
      },
      elite: {
        kicker: 'ELITE!',
        icon: 'elite',
        color: '#ff1e5a',
        darkKicker: false,
        stakes: 'Hard · +Relic',
        plate: ART_MANIFEST.uiKit.runGateBoss,
        wideSpike: true,
      },
      combat: {
        kicker: 'BATTLE',
        icon: 'battle',
        color: '#00e5ff',
        darkKicker: true,
        stakes: '+Gold & Buff',
        plate: ART_MANIFEST.uiKit.runGateBattle,
      },
      treasure: {
        kicker: 'TREASURE',
        icon: 'treasure',
        color: '#f3e600',
        darkKicker: true,
        stakes: 'Free Relic & Loot',
        plate: ART_MANIFEST.uiKit.runGateTreasure,
      },
      rest: {
        kicker: 'REST',
        icon: 'rest',
        color: '#34d399',
        darkKicker: true,
        stakes: 'Heal HP or Exit',
        plate: ART_MANIFEST.uiKit.runGateSafe,
      },
      shop: {
        kicker: 'SHOP',
        icon: 'shop',
        color: '#f3e600',
        darkKicker: true,
        stakes: 'Buy Gear & Relics',
        plate: ART_MANIFEST.uiKit.runGateTreasure,
      },
      event: {
        kicker: 'MYSTERY',
        icon: 'mystery',
        color: '#c084fc',
        darkKicker: false,
        stakes: 'Random Event',
        plate: ART_MANIFEST.uiKit.runGateMystery,
      },
      portal: {
        kicker: 'RIFT',
        icon: 'rift',
        color: '#c084fc',
        darkKicker: false,
        stakes: 'Bonus Rift Room',
        plate: ART_MANIFEST.uiKit.runGateMystery,
      },
      shrine: {
        kicker: 'SHRINE',
        icon: 'shrine',
        color: '#34d399',
        darkKicker: true,
        stakes: 'Upgrade & Boost',
        plate: ART_MANIFEST.uiKit.runGateSafe,
      },
    };

    const runRoomFallback: Record<TowerRunState['roomChoices'][number]['kind'], string> = {
      combat: ART_MANIFEST.rooms.combat,
      elite: ART_MANIFEST.rooms.elite,
      boss: ART_MANIFEST.rooms.boss,
      event: ART_MANIFEST.uiKit.runRoomEvent,
      rest: ART_MANIFEST.uiKit.runRoomRest,
      shop: ART_MANIFEST.uiKit.runRoomShop,
      treasure: ART_MANIFEST.uiKit.runRoomTreasure,
      portal: ART_MANIFEST.soulInherit,
      shrine: ART_MANIFEST.uiKit.runRoomShrine,
    };

    const signalStyle: Record<
      SignalTier,
      {
        kicker: string;
        icon: GateIconKind;
        title: string;
        color: string;
        darkKicker: boolean;
        iconKey: string;
        stakes: string;
        plate: string;
        wideSpike?: boolean;
      }
    > = {
      green: {
        kicker: 'SAFE!',
        icon: 'safe',
        title: 'Safe Gift',
        color: '#34d399',
        darkKicker: true,
        iconKey: 'signal-green',
        stakes: 'No Fight · Free Buff',
        plate: ART_MANIFEST.uiKit.runGateSafe,
      },
      violet: {
        kicker: 'MYSTERY',
        icon: 'mystery',
        title: 'Mystery Room',
        color: '#c084fc',
        darkKicker: false,
        iconKey: 'signal-violet',
        stakes: 'Trade or Luck',
        plate: ART_MANIFEST.uiKit.runGateMystery,
      },
      crimson: {
        kicker: 'RISK!',
        icon: 'risk',
        title: 'Danger Gamble',
        color: '#ff1e5a',
        darkKicker: false,
        iconKey: 'signal-crimson',
        stakes: 'High Risk · Big Loot',
        plate: ART_MANIFEST.uiKit.runGateBoss,
        wideSpike: true,
      },
    };

    const resolvedChoices = run.roomChoices.map((choice, idx) => {
      const isMasked = Boolean(choice.masked);
      const portalInfo =
        choice.kind === 'portal' && choice.portalColor ? getPortalByColor(choice.portalColor) : null;
      const signalTier: SignalTier | null =
        !isMasked && choice.kind === 'event' ? (choice.signalTier ?? 'violet') : null;
      const baseMeta = kindMeta[choice.kind];
      const meta = isMasked
        ? {
            kicker: run.activeAnomalies?.includes('signal-scramble') ? '??? +50%' : '??? +30%',
            icon: 'mystery' as GateIconKind,
            color: '#c084fc',
            darkKicker: false,
            stakes: 'Hidden · Bonus Loot',
            plate: ART_MANIFEST.uiKit.runGateMystery,
            wideSpike: false,
          }
        : portalInfo
          ? {
              kicker: portalInfo.kicker,
              icon: 'rift' as GateIconKind,
              color: portalInfo.accentHex,
              darkKicker: false,
              stakes: 'Bonus Rift Room',
              plate: ART_MANIFEST.uiKit.runGateMystery,
              wideSpike: false,
            }
          : signalTier
            ? {
                kicker: signalStyle[signalTier].kicker,
                icon: signalStyle[signalTier].icon,
                color: signalStyle[signalTier].color,
                darkKicker: signalStyle[signalTier].darkKicker,
                stakes: signalStyle[signalTier].stakes,
                plate: signalStyle[signalTier].plate,
                wideSpike: Boolean(signalStyle[signalTier].wideSpike),
              }
            : { ...baseMeta, wideSpike: Boolean(baseMeta.wideSpike) };

      const displayTitle = isMasked
        ? 'Hidden Gate'
        : signalTier
          ? signalStyle[signalTier].title
          : choice.kind === 'elite'
            ? choice.title.replace(/^ELITE\s+/i, '')
            : choice.kind === 'boss'
              ? choice.title.replace(/^BOSS:\s*/i, '')
              : choice.title;

      const iconUrl = isMasked
        ? artUrl(ART_MANIFEST.uiKit.runRoomEvent)
        : choice.enemyId
          ? chibiIdleUrl(choice.enemyId)
          : artUrl(runRoomFallback[choice.kind]);

      return { choice, idx, isMasked, signalTier, meta, displayTitle, iconUrl };
    });

    const gateCount = resolvedChoices.length;
    const isSingleGate = isBossFloor || gateCount === 1;

    return (
      <>
        <RunTopBar
          run={run}
          scrollLabel={`B${run.floor}F`}
          saveNotice={battleUi.saveNotice}
          eventNotice={run.lastEventMessage}
          showVitals
          controller={controller}
        />

        {/* Upper-Center Crossroads Stage (or vertically centered Boss Chamber stage when single Boss Gate) */}
        <section
          aria-label={isBossFloor ? 'Boss Chamber' : 'Choose Your Path'}
          className={`shb-crossroads-stage pointer-events-none flex shrink-0 flex-col items-center px-1.5 ${
            isSingleGate ? 'my-auto py-2' : 'pt-2'
          }`}
        >
          {/* Unified Illustrated Neo-Shibuya Header Banner (Title + Tap Hint integrated inside banner) */}
          <div className="shb-picker-banner relative flex h-[62px] w-[316px] shrink-0 items-center justify-center select-none">
            <img
              src={artUrl(ART_MANIFEST.uiKit.runPathBanner)}
              alt=""
              aria-hidden="true"
              className="pointer-events-none h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.92)]"
            />
            <div className="pointer-events-none absolute inset-y-[18%] left-[15%] right-[22%] flex flex-col items-center justify-center gap-[3px]">
              <span
                className={`ns-font-comic ns-text-stroke-sm leading-none tracking-[0.08em] uppercase ${
                  isBossFloor ? 'text-[14.5px] text-[#ff8aa8]' : 'text-[14.5px] text-white'
                }`}
              >
                {isBossFloor ? 'BOSS CHAMBER' : 'CHOOSE YOUR PATH'}
              </span>
              <span className="ctr-font-mono flex items-center gap-1.5 text-[8px] leading-none font-black tracking-[0.12em] uppercase">
                <span className="text-[#f3e600]">
                  {isBossFloor ? 'TAP BOSS GATE' : 'TAP 1 GATE TO ENTER'}
                </span>
                <span className="text-white/40">·</span>
                <span className="text-[#00e5ff]">B{run.floor}F</span>
              </span>
            </div>
          </div>

          {/* 1 / 2 / 3 Neo-Shibuya Illustrated Portal Gate Cards */}
          <div
            className={`shb-gate-grid pointer-events-auto mx-auto mt-4 w-full max-w-[408px] px-0.5 ${
              isSingleGate
                ? 'flex justify-center'
                : gateCount === 2
                  ? 'grid max-w-[262px] grid-cols-2 items-end gap-2.5'
                  : 'grid grid-cols-3 items-end gap-1.5'
            }`}
          >
            {resolvedChoices.map(({ choice, idx, signalTier, meta, displayTitle, iconUrl }) => {
              const isCenter = !isSingleGate && gateCount === 3 && idx === 1;
              const artworkNode = signalTier ? (
                <ModifierIcon
                  modifierKey={signalStyle[signalTier].iconKey}
                  fallbackRelPath={ART_MANIFEST.uiKit.runRoomEvent}
                  alt={displayTitle}
                  className="shb-gate-art max-h-[78%] max-w-[78%] object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.95)]"
                />
              ) : (
                <img
                  src={iconUrl}
                  alt=""
                  className="shb-gate-art max-h-[86%] max-w-[86%] object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.95)]"
                />
              );

              return (
                <ShibuyaEncounterCard
                  key={choice.id ?? idx}
                  kicker={meta.kicker}
                  title={displayTitle}
                  stakesLabel={meta.stakes}
                  plateUrl={artUrl(meta.plate)}
                  isWideSpikeFrame={meta.wideSpike}
                  accentHex={meta.color}
                  darkKickerText={meta.darkKicker}
                  isBoss={isSingleGate}
                  isCenter={isCenter}
                  staggerIdx={idx}
                  artwork={artworkNode}
                  subtitle={isBossFloor ? choice.subtitle : undefined}
                  onClick={() => controller.selectRoom(idx)}
                />
              );
            })}
          </div>
        </section>

        {/* Open Lower Crossroads Stage — Painted PixiJS Tactical Sigil + Living Hero (omitted on centered Boss Chamber) */}
        {!isSingleGate && <div className="pointer-events-none min-h-0 flex-1" aria-hidden="true" />}

        {/* Slim Bottom Chapter Caption Pill */}
        <footer className="pointer-events-none flex shrink-0 items-center justify-center px-2.5 pb-2">
          <div className="ctr-font-mono inline-flex max-w-full items-center gap-1.5 border border-white/20 bg-[#070910]/90 px-2.5 py-1 text-[8.5px] leading-none font-black tracking-wide text-slate-200 uppercase shadow-[2px_2px_0_#050608]">
            <span className="text-[#f3e600]">CH.{run.chapter}</span>
            <span className="text-white/35">·</span>
            <span className="truncate text-[#00e5ff]">{chapterMod.summary}</span>
            <span className="text-white/35">·</span>
            <span className="shrink-0 text-rose-300">
              {isBossFloor ? 'BOSS FLOOR' : `BOSS B${nextBossFloor}F`}
            </span>
          </div>
        </footer>
        {overlays}
      </>
    );
  }

  // === SHOP (TOP VITALS · RESPONSIVE SCROLL-SAFE SHIBUYA MERCH GRID · COMPACT ACTION DECK) ===
  if (run.phase === 'shop') {
    const rerollCost = run.shopRerollCost ?? 35;
    const canReroll = run.gold >= rerollCost;
    const priceScale = getSectorPriceScale(run.floor);
    const isCompactShop = run.shopItems.length > 4;

    return (
      <>
        <RunTopBar
          run={run}
          scrollLabel={`B${run.floor}F`}
          saveNotice={battleUi.saveNotice}
          eventNotice={run.lastEventMessage}
          showVitals
          controller={controller}
        />

        <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-hidden px-2.5 pt-0.5 pb-1.5">
          <ShibuyaRibbon
            variant="yellow"
            size="sm"
            className="shrink-0"
            title={`BLACK MARKET · B${run.floor}F`}
            subtitle={`RATE ×${priceScale.toFixed(1)} · RELICS ${run.relicIds.length}/${MAX_ACTIVE_RELICS} · TAP ITEM`}
          />

          <div className="ctr-scroll-region pointer-events-auto min-h-0 w-full max-w-[366px] flex-1 overflow-y-auto px-0.5 pb-1">
            <div className="grid grid-cols-2 gap-1.5">
              {run.shopItems.map((it) => {
                const isEmpower = it.kind === 'empowerSkill';
                const canBuy = !it.sold && run.gold >= it.cost;
                const relicDef = it.kind === 'relic' && it.refId ? getRelicById(it.refId) : null;
                const catMeta =
                  it.kind === 'relic'
                    ? {
                        tag: `RELIC ${relicDef ? '★'.repeat(relicDef.rarity) : ''}`,
                        accent: '#f3e600',
                        icon: ART_MANIFEST.relicDefault,
                      }
                    : it.kind === 'heal' || it.kind === 'purifyCurse'
                      ? {
                          tag: it.kind === 'purifyCurse' ? 'CLEANSE' : 'HEAL HP',
                          accent: '#34d399',
                          icon: ART_MANIFEST.rooms.rest,
                        }
                      : it.kind === 'blessing'
                        ? { tag: 'TEMP BUFF', accent: '#c084fc', icon: ART_MANIFEST.soulInherit }
                        : it.kind === 'draftSkill'
                          ? {
                              tag: run.equippedSkills.some((sk) => sk.skillId === it.skillId) ? 'SKILL +3 LV' : 'NEW SKILL',
                              accent: '#c084fc',
                              icon: ART_MANIFEST.stats.SKILL,
                            }
                          : it.kind === 'levelUp'
                            ? { tag: 'LEVEL UP', accent: '#00e5ff', icon: ART_MANIFEST.stats.AGI }
                            : {
                                tag: isEmpower ? 'BOOST SKILL' : 'STAT UP',
                                accent: '#38bdf8',
                                icon: isEmpower ? ART_MANIFEST.stats.SKILL : ART_MANIFEST.stats.STR,
                              };

                const artSizeCls = isCompactShop ? 'h-9 w-9' : 'h-11 w-11';
                return (
                  <ShibuyaMerchCard
                    key={it.id}
                    cost={it.cost}
                    canBuy={canBuy}
                    sold={it.sold}
                    compact={isCompactShop}
                    categoryTag={catMeta.tag}
                    accentHex={catMeta.accent}
                    name={it.name}
                    description={it.description}
                    artwork={
                      it.kind === 'relic' && it.refId ? (
                        <RelicIcon
                          relicId={it.refId}
                          className={`${artSizeCls} object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]`}
                        />
                      ) : it.kind === 'draftSkill' && it.skillId ? (
                        <SkillIcon
                          skillId={it.skillId}
                          className={`${artSizeCls} object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]`}
                        />
                      ) : (
                        <img
                          src={artUrl(catMeta.icon)}
                          className={`${artSizeCls} object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]`}
                          alt=""
                        />
                      )
                    }
                    onClick={() =>
                      isEmpower
                        ? controller.openSkillPicker({ kind: 'shop-empower', itemId: it.id, cost: it.cost })
                        : controller.buyShopItem(it.id)
                    }
                  />
                );
              })}
            </div>
          </div>
        </div>

        <ShibuyaDeck
          accentColor="#f3e600"
          headerLeft={
            <span className="inline-flex items-center gap-1.5">
              <img src={artUrl(ART_MANIFEST.uiKit.runRoomShop)} className="h-4 w-4 shrink-0 object-contain" alt="" />
              <span className="ctr-font-mono text-[10.5px] leading-none font-black text-[#f3e600]">
                {run.gold.toLocaleString('en-US')}G AVAILABLE
              </span>
            </span>
          }
          headerRight={
            <span className="ctr-font-mono text-[8.5px] leading-none font-black text-slate-300 uppercase">
              RELICS {run.relicIds.length}/{MAX_ACTIVE_RELICS}
            </span>
          }
        >
          <div className="grid grid-cols-[1fr_1.2fr] gap-2">
            <ShibuyaCtaButton
              variant={canReroll ? 'cyan' : 'dark'}
              disabled={!canReroll}
              onClick={controller.rerollShop}
              className="h-[38px] px-2"
            >
              <span
                className={`ctr-font-mono text-[9.5px] leading-none font-black uppercase ${
                  canReroll ? 'text-[#06070b]' : 'text-slate-400'
                }`}
              >
                ↻ REROLL · {rerollCost}G
              </span>
            </ShibuyaCtaButton>
            <ShibuyaCtaButton variant="pink" onClick={controller.leaveShop} className="h-[38px] px-3">
              <span className="ns-font-comic text-[11px] leading-none font-black tracking-wider text-white uppercase">
                LEAVE SHOP ›
              </span>
            </ShibuyaCtaButton>
          </div>
        </ShibuyaDeck>
        {overlays}
      </>
    );
  }

  return (
    <>
      <RunTopBar
        run={run}
        scrollLabel={`B${run.floor}F`}
        saveNotice={battleUi.saveNotice}
        eventNotice={run.phase !== 'summary' ? run.lastEventMessage : null}
        showVitals={run.phase !== 'summary'}
        hideRunStrip={run.phase === 'summary'}
        controller={controller}
      />

      {/* REWARD BOON PICKER */}
      {run.phase === 'reward' && (() => {
        const matEntries = Object.entries(run.lastCombatMaterials ?? {}).filter(([, qty]) => qty > 0);
        const rewardRelic = run.rewardRelicId ? getRelicById(run.rewardRelicId) : null;
        const rewardRelicCls = rewardRelic ? rarityTileClasses(rewardRelic.rarity) : null;
        const isBossVictory = run.floor % 10 === 0 || run.lastBossArtifactShards > 0;
        const hasLoot = run.lastBossArtifactShards > 0 || matEntries.length > 0 || Boolean(rewardRelic);

        return (
          <>
            {/* Open Living Victory Stage over Full-Bleed Arena */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-end px-3 pb-2 text-white">
              <div className="mb-auto mt-1">
                <ShibuyaRibbon
                  variant={isBossVictory ? 'pink' : 'yellow'}
                  size="md"
                  title={isBossVictory ? 'BOSS CLEARED' : 'VICTORY'}
                  subtitle={`B${run.floor}F CLEARED · PICK 1 COMBAT BOON`}
                />
              </div>

              {/* Squad Victory Pose on Open Arena (Lead centered & heroic, Subs flanking) */}
              <div className="relative mb-1.5 flex items-end justify-center -space-x-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-8 -bottom-2 h-18 rounded-full opacity-80 blur-xl"
                  style={{
                    background: isBossVictory
                      ? 'radial-gradient(circle, rgba(255,30,110,0.44) 0%, transparent 72%)'
                      : 'radial-gradient(circle, rgba(243,230,0,0.38) 0%, transparent 72%)',
                  }}
                />
                {[1, 0, 2]
                  .filter((slotIdx) => slotIdx < run.slots.length)
                  .map((slotIdx) => {
                    const slot = run.slots[slotIdx];
                    const isLead = slotIdx === 0;
                    const sizeCls = rewardRelic
                      ? isLead
                        ? 'h-[112px] w-[112px]'
                        : 'h-[90px] w-[90px] opacity-95'
                      : isLead
                        ? 'h-[132px] w-[132px]'
                        : 'h-[106px] w-[106px] opacity-95';
                    return (
                      <div
                        key={`${slotIdx}-${slot.chibiId}`}
                        className={`ns-mirror-float relative flex flex-col items-center ${
                          isLead ? 'z-20' : 'z-10 -mb-0.5'
                        }`}
                      >
                        <span
                          className={`jm-ground-shadow absolute -bottom-1 h-3 ${
                            isLead ? 'w-20' : 'w-15'
                          }`}
                        />
                        <img
                          src={chibiIdleUrl(slot.chibiId)}
                          alt=""
                          className={`relative z-10 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.92)] ${sizeCls}`}
                        />
                      </div>
                    );
                  })}
              </div>

              {/* Floating Loot Drops (Shards, Materials & Relic) */}
              {hasLoot && (
                <div className="pointer-events-auto flex w-full max-w-[356px] flex-col items-center gap-1.5">
                  {(run.lastBossArtifactShards > 0 || matEntries.length > 0) && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {run.lastBossArtifactShards > 0 && (
                        <div className="pop-comic-speech inline-flex items-center gap-1.5 px-2.5 py-1 text-[9.5px] leading-none font-bold text-sky-200 shadow-[3px_3px_0_#00e5ff]">
                          <img src={artUrl(ART_MANIFEST.soulInherit)} className="h-3.5 w-3.5 shrink-0 object-contain" alt="" />
                          <span>SHARDS</span>
                          <span className="ctr-font-mono font-extrabold text-[#f3e600]">
                            +{run.lastBossArtifactShards}
                          </span>
                        </div>
                      )}
                      {matEntries.map(([mid, qty]) => {
                        const mat = getMaterialById(mid);
                        return (
                          <div
                            key={mid}
                            className="pop-comic-speech inline-flex items-center gap-1.5 px-2.5 py-1 text-[9.5px] leading-none font-bold text-slate-100 shadow-[3px_3px_0_#f3e600]"
                          >
                            <MaterialIcon materialId={mid} className="h-3.5 w-3.5 shrink-0 object-contain" />
                            <span>{mat.name}</span>
                            <span className="ctr-font-mono font-extrabold text-[#f3e600]">+{qty}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {rewardRelic && rewardRelicCls && (
                    <div className="pop-comic-speech flex w-full items-center gap-2.5 px-3 py-2 shadow-[4px_4px_0_#f3e600]">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[#f3e600] bg-[#090b10] p-1">
                        <RelicIcon relicId={rewardRelic.id} className="h-full w-full object-contain" />
                      </span>
                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-baseline gap-2">
                          <span className="ns-font-comic truncate text-[11.5px] text-[#f3e600] uppercase">
                            {rewardRelic.name}
                          </span>
                          <span className={`ctr-font-mono shrink-0 text-[8.5px] font-bold ${rewardRelicCls.star}`}>
                            {'★'.repeat(rewardRelic.rarity)}
                          </span>
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[8.5px] leading-snug text-slate-200">
                          {rewardRelic.description}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Shibuya Neo-Pop Bottom Boon Deck */}
            <ShibuyaDeck
              accentColor={isBossVictory ? '#ff1e5a' : '#f3e600'}
              className="max-h-[46dvh]"
              headerLeft={
                <span className="ns-font-comic text-[11.5px] leading-none tracking-wider text-[#f3e600] uppercase">
                  CHOOSE 1 BOON
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#00e5ff] uppercase">
                  B{run.floor}F SPOILS
                </span>
              }
            >
              <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {run.rewardBoons.map((boon) => {
                  const targetSkill =
                    (boon.kind === 'empowerSkill' || boon.kind === 'skillCd') && typeof boon.skillIndex === 'number'
                      ? run.equippedSkills[boon.skillIndex] ?? null
                      : null;
                  const targetSkillDef = targetSkill ? getSkillById(targetSkill.skillId) : null;
                  const isGoldCard =
                    boon.kind === 'statBoost' ||
                    boon.kind === 'empowerSkill' ||
                    boon.kind === 'skillCd' ||
                    boon.kind === 'runLevel' ||
                    boon.kind === 'cursePower';

                  const meta =
                    boon.kind === 'empowerSkill'
                      ? {
                          title: targetSkillDef ? `Overclock: ${targetSkillDef.name}` : boon.name,
                          value: `+${boon.value}%`,
                          valueTone: 'text-[#f3e600]',
                          accent: '#f3e600',
                          icon: ART_MANIFEST.stats.SKILL,
                        }
                      : boon.kind === 'skillCd'
                        ? {
                            title: boon.name,
                            value: `-1T CD`,
                            valueTone: 'text-[#00e5ff]',
                            accent: '#00e5ff',
                            icon: ART_MANIFEST.stats.SKILL,
                          }
                        : boon.kind === 'draftSkill'
                          ? {
                              title: boon.name,
                              value: run.equippedSkills.some((sk) => sk.skillId === boon.skillId) ? 'MASTER' : 'DRAFT',
                              valueTone: 'text-[#c084fc]',
                              accent: '#c084fc',
                              icon: ART_MANIFEST.stats.SKILL,
                            }
                          : boon.kind === 'statBoost' || boon.kind === 'cursePower'
                          ? {
                              title: boon.name,
                              value: `+${boon.value}%`,
                              valueTone: 'text-rose-300',
                              accent: '#ff1e5a',
                              icon: ART_MANIFEST.stats.STR,
                            }
                          : boon.kind === 'maxHpPct'
                            ? {
                                title: boon.name,
                                value: `+${boon.value}% HP`,
                                valueTone: 'text-sky-300',
                                accent: '#38bdf8',
                                icon: ART_MANIFEST.stats.MHP,
                              }
                            : boon.kind === 'runLevel'
                              ? {
                                  title: boon.name,
                                  value: `+${boon.value} LV`,
                                  valueTone: 'text-[#f3e600]',
                                  accent: '#f3e600',
                                  icon: ART_MANIFEST.stats.AGI,
                                }
                              : boon.kind === 'blessing'
                                ? {
                                    title: boon.name,
                                    value: `${boon.value} FIGHTS`,
                                    valueTone: 'text-[#00e5ff]',
                                    accent: '#00e5ff',
                                    icon: ART_MANIFEST.soulInherit,
                                  }
                                : boon.kind === 'purifyCurse'
                                  ? {
                                      title: boon.name,
                                      value: 'PURIFY',
                                      valueTone: 'text-emerald-300',
                                      accent: '#34d399',
                                      icon: ART_MANIFEST.rooms.rest,
                                    }
                                  : boon.kind === 'healPct'
                                    ? {
                                        title: boon.name,
                                        value: `+${boon.value}% HP`,
                                        valueTone: 'text-emerald-300',
                                        accent: '#34d399',
                                        icon: ART_MANIFEST.rooms.rest,
                                      }
                                    : boon.kind === 'materialCrate'
                                      ? {
                                          title: boon.name,
                                          value: `+${boon.value} MAT`,
                                          valueTone: 'text-violet-300',
                                          accent: '#a855f7',
                                          icon: ART_MANIFEST.currencies.essence,
                                        }
                                      : {
                                          title: boon.name,
                                          value: `+${boon.value}G`,
                                          valueTone: 'text-[#f3e600]',
                                          accent: isGoldCard ? '#f3e600' : '#00e5ff',
                                          icon: ART_MANIFEST.currencies.gold,
                                        };

                  return (
                    <ShibuyaChoiceRow
                      key={boon.id}
                      accentHex={meta.accent}
                      onClick={() => controller.pickRewardBoon(boon.id)}
                      icon={
                        targetSkill ? (
                          <SkillIcon skillId={targetSkill.skillId} className="h-7 w-7 object-contain" />
                        ) : boon.kind === 'draftSkill' && boon.skillId ? (
                          <SkillIcon skillId={boon.skillId} className="h-7 w-7 object-contain" />
                        ) : (
                          <img src={artUrl(meta.icon)} className="h-7 w-7 object-contain" alt="" />
                        )
                      }
                      title={meta.title}
                      description={boon.description}
                      rightContent={
                        <span className={`ctr-font-mono text-[10px] font-black uppercase ${meta.valueTone}`}>
                          {meta.value}
                        </span>
                      }
                    />
                  );
                })}
              </div>
            </ShibuyaDeck>
          </>
        );
      })()}

      {/* REST (OPEN TOWER SAFEHOUSE STAGE + LIVE HP PREVIEW + SAFE EXTRACT 100%) */}
      {run.phase === 'rest' && (() => {
        const ambushAlert = Boolean(run.activeAnomalies?.includes('ambush-alert'));
        const healMult =
          (run.curses?.includes('dampened-mend') ? 0.75 : 1) *
          (run.activePacts?.includes('blood-tax') ? 0.65 : 1) *
          (run.activeAnomalies?.includes('blood-seal-law') ? 0.6 : 1);
        const safeHealPct = Math.round((ambushAlert ? 55 : 35) * healMult);
        const deepHealPct = Math.round(70 * healMult);
        const healAmt = Math.round((run.maxHp * safeHealPct) / 100);
        const deepAmt = Math.round((run.maxHp * deepHealPct) / 100);
        const hpNowPct = Math.max(0, Math.min(100, Math.round((run.hp / Math.max(1, run.maxHp)) * 100)));
        const hpPreviewPct = Math.min(100 - hpNowPct, safeHealPct);
        const hasCurses = (run.curses?.length ?? 0) > 0;
        const restOptions = [
          {
            id: 'heal',
            title: ambushAlert ? 'Perimeter Heal' : 'Safe Recover',
            desc: ambushAlert
              ? `+${healAmt.toLocaleString('en-US')} HP · 30% Ambush`
              : `+${healAmt.toLocaleString('en-US')} HP · Safe`,
            badge: `+${safeHealPct}% HP`,
            border: ambushAlert ? '#fb7185' : '#34d399',
            bg: ambushAlert ? 'bg-[#22121a]' : 'bg-[#0f1f1b]',
            tone: ambushAlert ? 'text-rose-300' : 'text-emerald-300',
            onClick: () => controller.restAction('heal'),
          },
          {
            id: 'deepRest',
            title: 'Deep Slumber',
            desc: `+${deepAmt.toLocaleString('en-US')} HP · ${ambushAlert ? '45%' : '25%'} Elite Ambush`,
            badge: `+${deepHealPct}% · RISK`,
            border: '#ff1e6e',
            bg: 'bg-[#231119]',
            tone: 'text-amber-300',
            onClick: () => controller.restAction('deepRest'),
          },
          {
            id: 'temper',
            title: 'Power Up (+12%)',
            desc: '+12% All Stats · 100% Safe',
            badge: '+12% STATS',
            border: '#f3e600',
            bg: 'bg-[#1d1a0f]',
            tone: 'text-[#f3e600]',
            onClick: () => controller.restAction('temper'),
          },
          {
            id: 'overclock',
            title: 'Boost Skill (+30%)',
            desc: '1 Skill +30% DMG · Safe',
            badge: '+30% DMG',
            border: '#00e5ff',
            bg: 'bg-[#0e1924]',
            tone: 'text-[#00e5ff]',
            onClick: () => controller.openSkillPicker({ kind: 'rest-overclock' }),
          },
        ];

        return (
          <>
            {/* Open Living Safehouse Stage over Tower Backdrop */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-end px-3 pb-2">
              <div className="mb-auto mt-1">
                <ShibuyaRibbon
                  variant="emerald"
                  size="md"
                  title={`SAFEHOUSE · B${run.floor}F`}
                  subtitle="SAFE EXTRACT READY"
                />
              </div>

              {/* Squad resting under warm emerald beacon (Lead centered & heroic, Subs flanking) */}
              <div className="relative mb-1.5 flex items-end justify-center -space-x-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-8 -bottom-2 h-18 rounded-full opacity-80 blur-xl"
                  style={{ background: 'radial-gradient(circle, rgba(52,211,153,0.42) 0%, transparent 72%)' }}
                />
                {[1, 0, 2]
                  .filter((slotIdx) => slotIdx < run.slots.length)
                  .map((slotIdx) => {
                    const slot = run.slots[slotIdx];
                    const isLead = slotIdx === 0;
                    return (
                      <div
                        key={`${slotIdx}-${slot.chibiId}`}
                        className={`ns-mirror-float relative flex flex-col items-center ${
                          isLead ? 'z-20' : 'z-10 -mb-0.5'
                        }`}
                      >
                        <span
                          className={`jm-ground-shadow absolute -bottom-1 h-3 ${
                            isLead ? 'w-20' : 'w-15'
                          }`}
                        />
                        <img
                          src={chibiIdleUrl(slot.chibiId)}
                          alt=""
                          className={`relative z-10 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.92)] ${
                            isLead ? 'h-[132px] w-[132px]' : 'h-[106px] w-[106px] opacity-95'
                          }`}
                        />
                      </div>
                    );
                  })}
              </div>

              {/* Floating Comic Live HP Telemetry Bar with Heal Preview */}
              <div className="pop-comic-speech w-full max-w-[336px] px-3 py-1.5 shadow-[4px_4px_0_#34d399]">
                <div className="ctr-font-mono mb-1 flex items-center justify-between text-[8.5px] font-extrabold">
                  <span className="text-emerald-300 uppercase">HEAL PREVIEW</span>
                  <span className="text-white">
                    {run.hp.toLocaleString('en-US')}{' '}
                    <span className="text-emerald-400">
                      → {Math.min(run.maxHp, run.hp + healAmt).toLocaleString('en-US')}
                    </span>{' '}
                    / {run.maxHp.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden border border-white/40 bg-black">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${hpNowPct}%` }} />
                  <div className="h-full bg-emerald-300/65" style={{ width: `${hpPreviewPct}%` }} />
                </div>
              </div>
            </div>

            {/* Bottom Shibuya Safehouse Deck */}
            <ShibuyaDeck
              accentColor="#34d399"
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider text-emerald-300 uppercase">
                  SAFEHOUSE ACTIONS
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#f3e600] uppercase">
                  +{run.earnedGold}G · +{run.earnedGems}GEMS
                </span>
              }
            >
              <div className="grid grid-cols-2 gap-1.5">
                {restOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={opt.onClick}
                    className="pop-comic-choice flex flex-col justify-between p-2 text-left text-white"
                    style={{ borderLeftWidth: '5px', borderLeftColor: opt.border }}
                  >
                    <div className="flex items-center justify-between gap-1 pr-1.5">
                      <span className="ns-font-comic truncate text-[10.5px] leading-none text-white uppercase">
                        {opt.title}
                      </span>
                      <span className={`ctr-font-mono shrink-0 text-[8px] font-black ${opt.tone}`}>{opt.badge}</span>
                    </div>
                    <div className="mt-1 line-clamp-2 text-[9px] leading-snug text-slate-200">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {hasCurses && (
                <button
                  type="button"
                  onClick={() => controller.restAction('purify')}
                  className="pop-comic-choice flex items-center justify-between px-2.5 py-1.5 text-left"
                  style={{ borderLeftWidth: '5px', borderLeftColor: '#34d399' }}
                >
                  <div className="min-w-0 pr-2">
                    <div className="ns-font-comic truncate text-[10px] leading-none text-emerald-300 uppercase">
                      PURIFY CORRUPTION ({run.curses?.length} ACTIVE)
                    </div>
                    <div className="mt-0.5 truncate text-[8px] text-slate-300">Cleanse 1 Curse &amp; +15% Max HP safely.</div>
                  </div>
                  <span className="ctr-font-mono shrink-0 bg-emerald-400 px-2 py-0.5 text-[8px] font-black text-[#06070b]">
                    PURIFY
                  </span>
                </button>
              )}

              <ShibuyaCtaButton variant="yellow" onClick={controller.safeExtractRun} className="h-[40px] w-full shrink-0">
                <span className="flex items-center gap-2">
                  <span className="ns-font-comic text-[11.5px] leading-none tracking-wider text-[#06070b] uppercase">
                    SAFE EXTRACT · 100% LOOT
                  </span>
                  <span className="ctr-font-mono bg-[#06070b] px-1.5 py-0.5 text-[8px] font-black text-[#f3e600]">
                    EXIT ›
                  </span>
                </span>
              </ShibuyaCtaButton>
            </ShibuyaDeck>
          </>
        );
      })()}

      {/* EVENT (OPEN TOWER SIGNAL ENCOUNTER + COMIC DIALOGUE + RISK-CODED CHOICES) */}
      {run.phase === 'event' && run.activeEventId && (() => {
        const ev = getEventById(run.activeEventId);
        const leadId = run.slots[0]?.chibiId;
        const tagMeta: Record<string, { color: string; label: string }> = {
          GAMBLE: { color: '#f3e600', label: 'GAMBLE SIGNAL' },
          CURSE: { color: '#c084fc', label: 'FORBIDDEN PACT' },
          HAZARD: { color: '#ff1e6e', label: 'HAZARD ALERT' },
          RIFT: { color: '#00e5ff', label: 'DIMENSIONAL RIFT' },
          SHRINE: { color: '#34d399', label: 'SHRINE SIGNAL' },
          EXTRACT: { color: '#f3e600', label: 'EVAC BEACON' },
          BOON: { color: '#38bdf8', label: 'SIGNAL BOON' },
        };
        const tMeta = tagMeta[ev.tag ?? 'BOON'] ?? tagMeta.BOON;

        return (
          <>
            {/* Open Living Encounter Stage over Tower Backdrop */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-end px-3 pb-2">
              <div className="mb-auto mt-1">
                <ShibuyaRibbon variant="dark" size="sm" title={`${tMeta.label} · B${run.floor}F`} />
              </div>

              <div className="mb-2 flex w-full max-w-[330px] items-end justify-between px-4">
                {leadId && (
                  <div className="ns-mirror-float relative">
                    <span className="jm-ground-shadow absolute -bottom-1 left-1/2 h-3 w-16 -translate-x-1/2" />
                    <img
                      src={chibiIdleUrl(leadId)}
                      alt=""
                      className="relative z-10 h-22 w-22 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.92)]"
                    />
                  </div>
                )}

                <div className="relative flex flex-col items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-4 rounded-full opacity-80 blur-xl"
                    style={{ background: `radial-gradient(circle, ${tMeta.color}55 0%, transparent 72%)` }}
                  />
                  <ModifierIcon
                    modifierKey={`signal-${ev.signalTier ?? getEventSignalTier(ev.id)}`}
                    fallbackRelPath={ART_MANIFEST.uiKit.runRoomEvent}
                    alt={ev.title}
                    className="ns-mirror-float relative z-10 h-20 w-20 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.95)]"
                  />
                </div>
              </div>

              {/* Pure Pop-Comic Transmission Speech Box */}
              <div
                className="pop-comic-speech w-full max-w-[348px] px-3 py-2"
                style={{ boxShadow: `4px 4px 0 ${tMeta.color}` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="ns-font-comic text-[13px] leading-none tracking-wide uppercase" style={{ color: tMeta.color }}>
                    {ev.title}
                  </span>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-snug text-slate-100 [text-wrap:pretty]">{ev.prompt}</p>
              </div>
            </div>

            {/* Bottom Shibuya Risk-Coded Choice Deck */}
            <ShibuyaDeck
              accentColor={tMeta.color}
              className="max-h-[46dvh]"
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider uppercase" style={{ color: tMeta.color }}>
                  CHOOSE RESPONSE
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8.5px] leading-none font-black text-white/75 uppercase">
                  {ev.options.length} OPTIONS
                </span>
              }
            >
              <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {ev.options.map((opt, idx) => {
                  const v = getEventOptionVisual(opt, run.floor, run.maxHp);
                  return (
                    <ShibuyaChoiceRow
                      key={idx}
                      accentHex={v.borderColor}
                      onClick={() => controller.resolveEventOption(idx)}
                      icon={<img src={artUrl(v.icon)} className="h-full w-full object-contain" alt="" />}
                      title={v.cleanTitle}
                      titleRight={
                        v.hpCostPct > 0 ? (
                          <span className="ctr-font-mono border border-[#ff1e5a] bg-[#2a0a16] px-1.5 py-[1px] text-[7.5px] leading-none font-black text-rose-300 uppercase">
                            PAY -{v.hpCostPct}% HP
                          </span>
                        ) : undefined
                      }
                      description={v.desc}
                      rightContent={
                        <span
                          className={`ctr-font-mono border border-current/40 bg-[#07090f] px-1.5 py-0.5 text-[8.5px] font-black uppercase ${v.kickerTone}`}
                        >
                          {v.rewardBadge}
                        </span>
                      }
                    />
                  );
                })}
              </div>
            </ShibuyaDeck>
          </>
        );
      })()}

      {/* INTERACTIVE VAULT CHAMBER (VISUAL 3-CARD RISK-REWARD CHEST CHOICES) */}
      {run.phase === 'vault' && (() => {
        const vault = run.pendingVault ?? { powerRiskPct: 40, bonusGold: 45 + run.floor * 5, fromPortal: false };
        const vaultOpts = [
          {
            id: 'salvage' as const,
            tag: 'SAFE',
            title: 'Safe Salvage',
            desc: `+${Math.round(vault.bonusGold * 0.5)}G & +15% Heal`,
            badge: '0% RISK',
            border: '#38bdf8',
            tone: 'text-sky-300',
            icon: ART_MANIFEST.currencies.gold,
          },
          {
            id: 'safe' as const,
            tag: 'BALANCED',
            title: 'Careful Unlock',
            desc: `+${vault.bonusGold}G + 1 Relic`,
            badge: '10% TRAP',
            border: '#34d399',
            tone: 'text-emerald-300',
            icon: ART_MANIFEST.rooms.treasure,
          },
          {
            id: 'power' as const,
            tag: 'JACKPOT!',
            title: 'Force Open!',
            desc: `+${vault.bonusGold * 2}G · Gems · ${vault.fromPortal ? 'Boss ' : ''}Relic + Mats`,
            badge: `${vault.powerRiskPct}% TRAP`,
            border: '#ff1e6e',
            tone: 'text-rose-300',
            icon: ART_MANIFEST.relicDefault,
          },
        ];

        return (
          <>
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-center px-3 pb-2">
              <div className="mb-auto mt-1">
                <ShibuyaRibbon
                  variant="yellow"
                  size="md"
                  title={vault.fromPortal ? 'RIFT POWER VAULT' : 'TREASURE VAULT'}
                  subtitle={`RELICS ${run.relicIds.length}/${MAX_ACTIVE_RELICS} · PICK 1 WAY TO OPEN`}
                />
              </div>

              <div className="relative my-auto flex flex-col items-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-6 rounded-full opacity-80 blur-2xl"
                  style={{ background: 'radial-gradient(circle, rgba(243,230,0,0.42) 0%, transparent 70%)' }}
                />
                <img
                  src={artUrl(ART_MANIFEST.uiKit.runRoomTreasure)}
                  alt=""
                  className="ns-mirror-float relative z-10 h-28 w-28 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.95)]"
                />
              </div>
            </div>

            <ShibuyaDeck
              accentColor="#f3e600"
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider text-[#f3e600] uppercase">
                  OPEN TREASURE VAULT
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8.5px] leading-none font-black text-white/75 uppercase">
                  TAP 1 OPTION
                </span>
              }
            >
              <div className="flex flex-col gap-1.5">
                {vaultOpts.map((opt) => (
                  <ShibuyaChoiceRow
                    key={opt.id}
                    accentHex={opt.border}
                    onClick={() => controller.resolveVault(opt.id)}
                    icon={<img src={artUrl(opt.icon)} className="h-full w-full object-contain" alt="" />}
                    title={opt.title}
                    titleRight={
                      <span
                        className="ctr-font-mono -skew-x-8 px-1.5 py-[1.5px] text-[7.5px] leading-none font-black text-[#06070b] uppercase"
                        style={{ backgroundColor: opt.border }}
                      >
                        <span className="inline-block skew-x-8">{opt.tag}</span>
                      </span>
                    }
                    description={opt.desc}
                    rightContent={
                      <span
                        className={`ctr-font-mono border border-current/45 bg-[#07090f] px-1.5 py-0.5 text-[8.5px] font-black uppercase ${opt.tone}`}
                      >
                        {opt.badge}
                      </span>
                    }
                  />
                ))}
              </div>
            </ShibuyaDeck>
          </>
        );
      })()}

      {/* TECH SHRINE — COMPACT SHRINE ALTAR + VISUAL 2-COLUMN OFFERING GRID */}
      {run.phase === 'shrine' && (() => {
        const prices = getShrinePrices(run);
        const used = run.shrineUsedServices ?? [];
        const hasTradeableRelic = run.relicIds.some((id) => !getRelicById(id).bossOnly);
        const hasCdTarget = run.equippedSkills.some(
          (sk) => getEffectiveSkillCooldown(getSkillById(sk.skillId).cooldown, sk) > 1,
        );
        const cursesCount = run.curses?.length ?? 0;

        const services = [
          {
            id: 'train' as const,
            tag: 'LEVEL UP',
            title: '+3 Level Up',
            desc: `LV.${run.runLevel} → LV.${Math.min(run.maxLevelCap, run.runLevel + 3)} (+Stats & HP)`,
            badge: used.includes('train')
              ? 'DONE ✓'
              : run.runLevel >= run.maxLevelCap
                ? 'MAX LV'
                : `${prices.train}G`,
            canAfford: run.gold >= prices.train,
            disabled: used.includes('train') || run.gold < prices.train || run.runLevel >= run.maxLevelCap,
            icon: ART_MANIFEST.stats.AGI,
            accent: '#f3e600',
            onClick: () => controller.resolveShrine('train'),
          },
          {
            id: 'forgeCd' as const,
            tag: 'COOLDOWN',
            title: 'Faster Skill (-1T)',
            desc: hasCdTarget ? '1 Skill Cooldown -1 Turn' : 'Skills already at min 1T CD',
            badge: used.includes('forgeCd') ? 'DONE ✓' : !hasCdTarget ? 'MAXED' : `${prices.forgeCd}G`,
            canAfford: run.gold >= prices.forgeCd && hasCdTarget,
            disabled: used.includes('forgeCd') || run.gold < prices.forgeCd || !hasCdTarget,
            icon: ART_MANIFEST.stats.SKILL,
            accent: '#00e5ff',
            onClick: () => controller.openSkillPicker({ kind: 'shrine-cd', cost: prices.forgeCd }),
          },
          {
            id: 'forgeMod' as const,
            tag: 'TRAIT MOD',
            title: 'Mod 1 Skill',
            desc: 'Add -1 AP, Echo, or Bonus Trait',
            badge: used.includes('forgeMod') ? 'DONE ✓' : `${prices.forgeMod}G`,
            canAfford: run.gold >= prices.forgeMod,
            disabled: used.includes('forgeMod') || run.gold < prices.forgeMod,
            icon: ART_MANIFEST.stats.STR,
            accent: '#ff1e6e',
            onClick: () => controller.openSkillPicker({ kind: 'shrine-mod', cost: prices.forgeMod }),
          },
          {
            id: 'transmuteSkill' as const,
            tag: 'REFORGE',
            title: 'Upgrade Skill',
            desc: 'Swap 1 Skill to higher tier LV.2',
            badge: used.includes('transmuteSkill') ? 'DONE ✓' : `${prices.transmuteSkill}G`,
            canAfford: run.gold >= prices.transmuteSkill,
            disabled: used.includes('transmuteSkill') || run.gold < prices.transmuteSkill,
            icon: ART_MANIFEST.stats.SKILL,
            accent: '#c084fc',
            onClick: () => controller.openSkillPicker({ kind: 'shrine-transmute-skill', cost: prices.transmuteSkill }),
          },
          {
            id: 'transmuteRelic' as const,
            tag: 'FREE SWAP',
            title: 'Trade Relic',
            desc: hasTradeableRelic ? 'Swap 1 Relic (50% Boss Relic!)' : 'Need 1 non-boss Relic first',
            badge: used.includes('transmuteRelic') ? 'DONE ✓' : !hasTradeableRelic ? 'NO RELIC' : 'FREE',
            canAfford: hasTradeableRelic,
            disabled: used.includes('transmuteRelic') || !hasTradeableRelic,
            icon: ART_MANIFEST.relicDefault,
            accent: '#34d399',
            onClick: () => controller.resolveShrine('transmuteRelic'),
          },
          ...(cursesCount > 0
            ? [
                {
                  id: 'purify' as const,
                  tag: 'CLEANSE',
                  title: 'Purify Curse',
                  desc: 'Remove 1 Curse & +15% HP',
                  badge: used.includes('purify') ? 'DONE ✓' : `${prices.purify}G`,
                  canAfford: run.gold >= prices.purify,
                  disabled: used.includes('purify') || run.gold < prices.purify,
                  icon: ART_MANIFEST.rooms.rest,
                  accent: '#34d399',
                  onClick: () => controller.resolveShrine('purify'),
                },
                {
                  id: 'embraceCurse' as const,
                  tag: 'POWER PACT',
                  title: `Curse → +${cursesCount * 15}%`,
                  desc: `Convert ${cursesCount} Curse(s) into +Stats`,
                  badge: used.includes('embraceCurse') ? 'DONE ✓' : 'FREE',
                  canAfford: true,
                  disabled: used.includes('embraceCurse'),
                  icon: ART_MANIFEST.statuses.curse,
                  accent: '#ff1e6e',
                  onClick: () => controller.resolveShrine('embraceCurse'),
                },
              ]
            : []),
        ];

        return (
          <>
            {/* Compact Living Shrine Altar Header */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-center px-3 pb-1">
              <div className="mt-1">
                <ShibuyaRibbon
                  variant="cyan"
                  size="sm"
                  title={`TECH SHRINE · B${run.floor}F`}
                  subtitle="CHOOSE UPGRADES BELOW · LEAVE WHEN DONE"
                />
              </div>

              <div className="relative my-auto flex items-center justify-center py-1">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-5 rounded-full opacity-75 blur-2xl"
                  style={{ background: 'radial-gradient(circle, rgba(0,229,255,0.42) 0%, transparent 72%)' }}
                />
                <img
                  src={artUrl(ART_MANIFEST.uiKit.runRoomShrine)}
                  alt=""
                  className="ns-mirror-float relative z-10 h-22 w-22 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.95)]"
                />
              </div>
            </div>

            {/* Bottom 2-Column Visual Shrine Offering Grid (Thumb-Zone!) */}
            <ShibuyaDeck
              accentColor="#00e5ff"
              className="max-h-[60dvh]"
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider text-[#00e5ff] uppercase">
                  SHRINE UPGRADES
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[9.5px] leading-none font-black text-[#f3e600]">
                  {run.gold.toLocaleString('en-US')}G AVAILABLE
                </span>
              }
            >
              <div className="ctr-scroll-region grid min-h-0 flex-1 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                {services.map((srv) => {
                  const isDone = used.includes(srv.id);
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      disabled={srv.disabled}
                      onClick={srv.onClick}
                      className={`pop-comic-choice relative flex min-h-[82px] flex-col justify-between p-2 text-left text-white transition ${
                        srv.disabled ? 'cursor-not-allowed opacity-55 grayscale-[30%]' : 'hover:brightness-110 active:scale-[0.98]'
                      }`}
                      style={{ borderLeftWidth: '4px', borderLeftColor: srv.accent }}
                    >
                      {/* Top Row: Price/Status Badge + Category Pill */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`ctr-font-mono -skew-x-8 border border-[#06070b] px-1.5 py-[2px] text-[8px] leading-none font-black uppercase ${
                            isDone
                              ? 'bg-emerald-400 text-[#06070b]'
                              : srv.badge === 'FREE'
                                ? 'bg-[#34d399] text-[#06070b]'
                                : srv.canAfford
                                  ? 'bg-[#f3e600] text-[#06070b]'
                                  : 'bg-[#2a0c16] text-rose-300'
                          }`}
                        >
                          <span className="inline-block skew-x-8">{srv.badge}</span>
                        </span>
                        <span
                          className="ctr-font-mono truncate px-1 py-[1.5px] text-[6.8px] leading-none font-black text-[#06070b] uppercase"
                          style={{ backgroundColor: srv.accent }}
                        >
                          {srv.tag}
                        </span>
                      </div>

                      {/* Middle: Icon + Clear Title & Effect */}
                      <div className="mt-1.5 flex items-center gap-2">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center border bg-[#07090f] p-1"
                          style={{ borderColor: `${srv.accent}aa` }}
                        >
                          <img src={artUrl(srv.icon)} className="h-full w-full object-contain" alt="" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="ns-font-comic line-clamp-1 text-[10.5px] leading-tight text-white uppercase">
                            {srv.title}
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[8px] leading-snug text-slate-200">
                            {srv.desc}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <ShibuyaCtaButton
                variant="pink"
                onClick={() => controller.resolveShrine('leave')}
                className="h-[38px] w-full shrink-0"
              >
                <span className="ns-font-comic text-[11px] leading-none font-black tracking-wider text-white uppercase">
                  LEAVE SHRINE ›
                </span>
              </ShibuyaCtaButton>
            </ShibuyaDeck>
          </>
        );
      })()}

      {/* SECTOR ROUTE FORK — 3 DIMENSIONAL MIRROR GLASS PORTALS ON OPEN TOWER STAGE (NO MODAL BOX!) */}
      {run.phase === 'route' && (() => {
        const routes = run.pendingRouteChoices ?? [];
        const safeIdx = Math.max(0, Math.min(routes.length - 1, selectedRouteIdx));
        const activeRoute = routes[safeIdx] ?? routes[0];
        const activeBoss = activeRoute ? getChibiById(activeRoute.bossId) : null;
        const activePassive = activeRoute ? getBossPassiveById(activeRoute.bossPassiveId) : null;
        const activeAnomaly = activeRoute ? getTowerAnomalyById(activeRoute.anomalyId) : null;
        const activeMat = activeRoute ? getMaterialById(activeRoute.bossMaterialId) : null;

        return (
          <>
            {/* Open Living Mirror Rift Stage directly over Tower Backdrop */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-between px-2 pt-1 pb-2">
              <ShibuyaRibbon
                variant="pink"
                size="sm"
                title={`SECTOR MIRROR RIFT · B${run.floor + 1}F–B${run.floor + 10}F`}
                subtitle="PICK A PORTAL OR SAFE EXTRACT (100%)"
              />

              {/* 3 Centered Neo-Shibuya Dimensional Rift Cards */}
              <div className="pointer-events-auto my-auto grid w-full grid-cols-3 items-center gap-2 px-0.5">
                {routes.map((rt, idx) => {
                  const boss = getChibiById(rt.bossId);
                  const bossPassive = getBossPassiveById(rt.bossPassiveId);
                  const rtRule = getTowerAnomalyById(rt.anomalyId);
                  const bossMat = getMaterialById(rt.bossMaterialId);
                  const isSel = idx === safeIdx;
                  const tierBg =
                    rtRule.tier === 'red'
                      ? '#ff1e6e'
                      : rtRule.tier === 'gold'
                        ? '#f3e600'
                        : '#34d399';
                  const tierText = rtRule.tier === 'red' ? '#ffffff' : '#070709';
                  const tierLabel = rt.rewardBonusPct > 0 ? `+${rt.rewardBonusPct}% LOOT` : 'STANDARD';

                  return (
                    <button
                      key={`${rt.backdropId}-${idx}`}
                      type="button"
                      aria-pressed={isSel}
                      onClick={() => setSelectedRouteIdx(idx)}
                      className={`group relative flex flex-col items-center transition-transform duration-200 focus:outline-none ${
                        isSel ? 'z-20 -translate-y-2.5 scale-[1.04]' : 'z-10 scale-[0.97] hover:-translate-y-1'
                      }`}
                    >
                      {/* Outer Dimensional Neon Rift Aura */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute -inset-2 rounded-lg blur-lg transition-opacity duration-200 ${
                          isSel ? 'opacity-90' : 'opacity-25 group-hover:opacity-60'
                        }`}
                        style={{
                          background: `radial-gradient(circle, ${tierBg}88 0%, transparent 72%)`,
                        }}
                      />

                      {/* Sharp Neo-Shibuya Dimensional Portal Card */}
                      <div
                        className="ns-mirror-portal relative z-10 flex h-[196px] w-full flex-col justify-between overflow-hidden bg-[#080b12]"
                        style={{
                          border: isSel ? `2.5px solid #f3e600` : `2px solid ${tierBg}cc`,
                          filter: isSel ? 'brightness(1.08)' : 'brightness(0.84)',
                          boxShadow: isSel
                            ? `0 10px 24px rgba(0,0,0,0.9), 4px 4px 0 #000, 0 0 18px ${tierBg}77`
                            : `0 6px 14px rgba(0,0,0,0.8), 3px 3px 0 #000`,
                        }}
                      >
                        {/* Real Biome World Backdrop Reflected Inside Portal */}
                        <img
                          src={artUrl(`worlds/${rt.backdropId}.webp`)}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover brightness-105 saturate-115"
                        />
                        {/* Atmospheric Depth Vignette + Boss Spotlight */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: `radial-gradient(circle at 50% 48%, ${bossPassive.accentHex}38 0%, rgba(7,9,15,0.42) 56%, rgba(6,8,14,0.92) 100%)`,
                          }}
                        />

                        {/* Subtle Specular Sheen Sweep */}
                        <div className="ns-mirror-sheen opacity-55" />

                        {/* Integrated Top Tier Header Bar */}
                        <div
                          className="relative z-20 flex h-[22px] w-full shrink-0 items-center justify-between px-1.5"
                          style={{
                            background: `linear-gradient(90deg, ${tierBg} 0%, ${tierBg}dd 100%)`,
                            color: tierText,
                            borderBottom: '2px solid #070709',
                          }}
                        >
                          <span className="ctr-font-mono truncate text-[7.5px] leading-none font-black tracking-wide uppercase">
                            {tierLabel}
                          </span>
                          <span className="ctr-font-mono text-[7px] leading-none font-black opacity-85">
                            {isSel ? '●' : '○'}
                          </span>
                        </div>

                        {/* Top-Right Sector Rule Icon Badge (cleanly docked below header bar) */}
                        <div
                          className="pointer-events-none absolute top-[27px] right-1.5 z-20 flex h-6 w-6 items-center justify-center border bg-[#07090f]/90 p-0.5 shadow-[2px_2px_0_#000]"
                          style={{ borderColor: tierBg }}
                        >
                          <ModifierIcon
                            modifierKey={rtRule.icon}
                            className="h-full w-full object-contain"
                            alt={rtRule.name}
                          />
                        </div>

                        {/* Boss Sprite Showcase with Grounded Shadow */}
                        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-1 pt-2 pb-1">
                          <img
                            src={chibiIdleUrl(rt.bossId)}
                            alt={boss.name}
                            className="relative z-10 h-[96px] w-[96px] object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.95)]"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none -mt-2 h-2.5 w-14 rounded-full bg-black/70 blur-[2px]"
                          />
                        </div>

                        {/* Crisp Comic Footer Plate */}
                        <div
                          className="relative z-20 w-full bg-[#07090f]/94 px-1.5 py-1.5 text-center"
                          style={{
                            borderTop: `2px solid ${isSel ? '#f3e600' : 'rgba(255,255,255,0.28)'}`,
                          }}
                        >
                          <div className="ns-font-comic truncate text-[9.5px] leading-tight tracking-wide text-white uppercase">
                            {rt.chapterName}
                          </div>
                          <div className="ctr-font-mono mt-0.5 flex items-center justify-center gap-1 truncate text-[7.5px] font-extrabold text-[#f3e600]">
                            <MaterialIcon materialId={rt.bossMaterialId} className="h-3 w-3 shrink-0 object-contain" />
                            <span className="truncate">{bossMat.name.split(' ')[0]}</span>
                          </div>
                        </div>

                        {/* Bottom Neon Tier Bar */}
                        <span
                          aria-hidden="true"
                          className="relative z-20 block h-[3.5px] w-full shrink-0"
                          style={{ backgroundColor: isSel ? '#f3e600' : tierBg }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Shibuya Mirror Intel + Safe Extract & Enter Portal Deck */}
            {activeRoute && activeBoss && activePassive && activeAnomaly && activeMat && (
              <ShibuyaDeck accentColor="#ff1e5a">
                <div className="flex min-h-[62px] items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="ns-font-comic text-[11.5px] leading-none tracking-wide text-white uppercase">
                        {activeBoss.name}
                      </span>
                      <span
                        className="ctr-font-mono border px-1.5 py-0.5 text-[7px] leading-none font-black uppercase"
                        style={{
                          borderColor: activePassive.accentHex,
                          color: activePassive.accentHex,
                          backgroundColor: '#07090f',
                        }}
                      >
                        {activePassive.counterTag}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className="ctr-font-mono inline-flex items-center gap-1 border px-1.5 py-0.5 text-[7px] leading-none font-black uppercase"
                        style={{
                          borderColor: activeAnomaly.accentHex,
                          color: activeAnomaly.accentHex,
                          backgroundColor: '#07090f',
                        }}
                      >
                        <ModifierIcon
                          modifierKey={activeAnomaly.icon}
                          className="h-3 w-3 shrink-0 object-contain"
                          alt={activeAnomaly.name}
                        />
                        <span>{activeAnomaly.badge}</span>
                      </span>
                      <span className="text-[8.5px] font-bold leading-snug text-slate-100">
                        {activeAnomaly.tier === 'green' ? activeAnomaly.boonText : activeAnomaly.hazardText}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className="ctr-font-mono text-[7px] font-black tracking-wider text-[#f3e600] uppercase">
                      ★6 DROP
                    </span>
                    <span className="ctr-font-mono inline-flex items-center gap-1 border border-[#f3e600]/80 bg-[#07090f] px-1.5 py-0.5 text-[7.5px] font-black text-[#f3e600]">
                      <MaterialIcon materialId={activeRoute.bossMaterialId} className="h-3 w-3 object-contain" />
                      <span>{activeMat.name.split(' ')[0]}</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_1.35fr] items-center gap-2">
                  <ShibuyaCtaButton
                    variant="dark"
                    accentBorder="#f3e600"
                    onClick={controller.safeExtractRun}
                    className="h-[40px] px-2"
                  >
                    <span className="flex flex-col items-center gap-[2px] leading-none">
                      <span className="ns-font-comic text-[9px] font-black text-[#f3e600] uppercase">
                        SAFE EXTRACT
                      </span>
                      <span className="ctr-font-mono text-[6.5px] font-extrabold text-emerald-300">100% LOOT</span>
                    </span>
                  </ShibuyaCtaButton>
                  <ShibuyaCtaButton
                    variant="yellow"
                    onClick={() => controller.chooseRoute(safeIdx)}
                    className="h-[40px] w-full px-3"
                  >
                    <span className="ns-font-comic truncate text-[11px] leading-none font-black text-[#06070b] uppercase">
                      ENTER {activeRoute.chapterName.split(' ')[0]} ›
                    </span>
                  </ShibuyaCtaButton>
                </div>
              </ShibuyaDeck>
            )}
          </>
        );
      })()}

      {/* ASCENSION / FLOOR 120 CUTSCENE */}
      {run.phase === 'ascension' && (() => {
        const showCutscene = run.floor === 120 && !run.endingCutsceneSeen && endingCutsceneStep < 3;
        const nextCycleNum = (run.ascensionCycle ?? 0) + 2;

        if (showCutscene) {
          return (
            <Suspense fallback={null}>
              <EndingCutsceneModal
                run={run}
                endingCutsceneStep={endingCutsceneStep}
                reducedMotion={reducedMotion}
                controller={controller}
              />
            </Suspense>
          );
        }

        const choices = (run.pendingAscensionChoices ?? []).map((id) => getAscensionModifierById(id));
        const activeCount = (run.ascensionModifiers ?? []).length;
        const isMidLaw = Boolean(run.pendingLawBeforeRoute);
        return (
          <>
            {/* Open Living Ascension Stage over Tower Backdrop */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-end px-3 pb-3 text-white">
              <div className="mb-auto mt-1">
                <ShibuyaRibbon
                  variant={isMidLaw ? 'pink' : 'violet'}
                  size="md"
                  title={isMidLaw ? 'SEAL ESCALATING TOWER LAW' : 'SELECT ASCENSION'}
                  subtitle={
                    isMidLaw
                      ? `B${run.floor}F MILESTONE · +35% HP & PERMANENT LAW`
                      : `B${run.floor}F CONQUERED · CYCLE ${nextCycleNum}`
                  }
                />
              </div>

              <div className="relative flex flex-col items-center pb-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-6 rounded-full opacity-80 blur-2xl"
                  style={{
                    background: isMidLaw
                      ? 'radial-gradient(circle, rgba(255,30,110,0.45) 0%, transparent 72%)'
                      : 'radial-gradient(circle, rgba(168,85,247,0.45) 0%, transparent 72%)',
                  }}
                />
                <img
                  src={artUrl(ART_MANIFEST.soulInherit)}
                  alt=""
                  className="ns-mirror-float relative z-10 h-20 w-20 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.95)]"
                />
              </div>
            </div>

            {/* Bottom Shibuya Law Choice Deck */}
            <ShibuyaDeck
              accentColor={isMidLaw ? '#ff1e5a' : '#a855f7'}
              className="max-h-[50dvh]"
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider text-[#f3e600] uppercase">
                  CHOOSE 1 LAW
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8.5px] leading-none font-black text-sky-300 uppercase">
                  {isMidLaw ? `LAWS ${activeCount} → ${activeCount + 1}` : `MODS ${activeCount} → ${activeCount + 1}`}
                </span>
              }
            >
              <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {choices.map((m) => (
                  <ShibuyaChoiceRow
                    key={m.id}
                    accentHex={isMidLaw ? '#ff1e5a' : '#f3e600'}
                    onClick={() => controller.pickAscensionModifier(m.id)}
                    icon={
                      <ModifierIcon
                        modifierKey={m.icon ?? `law-${m.id}`}
                        fallbackRelPath={ART_MANIFEST.uiKit.accentLightningYellow}
                        alt={m.name}
                        className="h-7 w-7 object-contain"
                      />
                    }
                    title={m.name}
                    description={
                      <span className="flex flex-col gap-0.5">
                        <span className="font-bold text-rose-300">▲ {m.hazardText}</span>
                        <span className="font-bold text-[#f3e600]">✦ {m.boonText}</span>
                      </span>
                    }
                  />
                ))}
              </div>

              <ShibuyaCtaButton
                variant="cyan"
                onClick={isMidLaw ? controller.safeExtractRun : controller.claimTowerVictory}
                className="h-[38px] w-full shrink-0"
              >
                <span className="ns-font-comic whitespace-nowrap text-[10.5px] leading-none tracking-[0.06em] text-[#06070b] uppercase">
                  {isMidLaw ? `SAFE EXTRACT B${run.floor}F (100% LOOT)` : `CLAIM B${run.floor}F VICTORY & EXTRACT`}
                </span>
              </ShibuyaCtaButton>
            </ShibuyaDeck>
          </>
        );
      })()}

      {/* SUMMARY */}
      {run.phase === 'summary' && run.summary && (() => {
        const s = run.summary;
        const seedVal = s.runSeed ?? run.runSeed;
        const isNightmare = s.difficulty === 'nightmare';
        const isDaily = Boolean(s.dailyDateKey);
        const modeLabel = isDaily ? 'Daily Run' : isNightmare ? 'Nightmare Tower' : 'Normal Tower';
        const extractionMode = s.extractionMode ?? (s.victory ? 'safe' : 'defeat');
        const retentionInfo = getExtractionRetention(extractionMode);
        const totalMats = Object.values(s.earnedMaterials ?? {}).reduce((acc, n) => acc + n, 0);
        const totalGemsAwarded =
          s.earnedGems + (s.firstClearMilestoneGems ?? 0) + (s.chibiMasteryGems ?? 0);
        const hasGemBreakdown =
          (s.extractionDepthGems ?? 0) > 0 ||
          (s.firstClearMilestoneGems ?? 0) > 0 ||
          (s.chibiMasteryGems ?? 0) > 0;

        const spoilCards = [
          {
            label: 'Gold',
            value: `+${s.earnedGold.toLocaleString('en-US')}`,
            icon: ART_MANIFEST.currencies.gold,
            tone: 'text-[#f3e600]',
          },
          {
            label: 'Gems',
            value: `+${totalGemsAwarded.toLocaleString('en-US')}`,
            icon: ART_MANIFEST.currencies.gem,
            tone: 'text-sky-300',
          },
          {
            label: 'Essence',
            value: `+${s.earnedEssence.toLocaleString('en-US')}`,
            icon: ART_MANIFEST.currencies.essence,
            tone: 'text-violet-300',
          },
          {
            label: 'Shards',
            value: `+${(s.earnedArtifactShards ?? 0).toLocaleString('en-US')}`,
            icon: ART_MANIFEST.soulInherit,
            tone: 'text-white',
          },
        ] as const;

        return (
          <>
            {/* Open Living Extraction / Mission Summary Stage */}
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-end px-3 pb-3 text-center text-white">
              <div className="mb-auto mt-2">
                <ShibuyaRibbon
                  variant={s.victory ? 'yellow' : 'pink'}
                  size="lg"
                  title={s.victory ? 'MISSION COMPLETE' : 'SIGNAL LOST'}
                  subtitle={retentionInfo.label}
                />
              </div>

              {/* 3 Chibi Pure-Vector Party Showcase Frames over Open Arena */}
              <div className="relative mb-2.5 flex items-end justify-center gap-2.5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-8 -bottom-2 h-16 rounded-full opacity-80 blur-xl"
                  style={{
                    background: s.victory
                      ? 'radial-gradient(circle, rgba(243,230,0,0.4) 0%, transparent 72%)'
                      : 'radial-gradient(circle, rgba(255,30,110,0.4) 0%, transparent 72%)',
                  }}
                />
                {[1, 0, 2]
                  .filter((idx) => idx < run.slots.length)
                  .map((slotIdx) => {
                    const slot = run.slots[slotIdx];
                    const def = getChibiById(slot.chibiId);
                    const isLead = slotIdx === 0;
                    return (
                      <div
                        key={`${slotIdx}-${slot.chibiId}`}
                        className={`ns-mirror-float shb-squad-slot relative z-10 shrink-0 ${
                          isLead
                            ? 'shb-squad-slot-active h-[74px] w-[66px]'
                            : 'h-[62px] w-[56px] opacity-95'
                        }`}
                      >
                        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0a0d16]">
                          <img
                            src={chibiIdleUrl(slot.chibiId)}
                            className="h-[115%] w-[115%] translate-y-[4%] object-contain object-top"
                            alt={def.name}
                          />
                        </div>
                        <div
                          className={`flex h-[15px] w-full shrink-0 items-center justify-center border-t border-[#06070b] ${
                            isLead ? 'bg-[#f3e600] text-[#06070b]' : 'bg-[#171e30] text-white'
                          }`}
                        >
                          <span className="ns-font-comic whitespace-nowrap text-[7.5px] leading-none font-black uppercase">
                            {isLead ? 'LEAD' : def.archetype}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <div className="pop-comic-speech inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 text-[9.5px] font-bold text-slate-200 shadow-[3px_3px_0_#f3e600]">
                <span>{modeLabel}</span>
                <span>·</span>
                <span className="ctr-font-mono text-[#f3e600]">B{s.reachedFloor}F</span>
                <span>·</span>
                <span>{s.defeatedBosses} Bosses</span>
                {totalMats > 0 ? <span>· +{totalMats} Mats</span> : null}
                {typeof seedVal === 'number' ? <span className="ctr-font-mono text-sky-300">· #{formatRunSeed(seedVal)}</span> : null}
              </div>
            </div>

            {/* Bottom Shibuya Spoils & Action Deck */}
            <ShibuyaDeck
              accentColor={s.victory ? '#f3e600' : '#ff1e5a'}
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider text-[#f3e600] uppercase">
                  EXTRACTION SPOILS
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8px] leading-none font-black text-violet-300 uppercase">
                  {s.encounteredEnemyIds.length} UNITS MET
                </span>
              }
            >
              <div className="grid grid-cols-4 gap-1.5">
                {spoilCards.map((item) => (
                  <div
                    key={item.label}
                    className="pop-comic-choice flex flex-col items-center justify-center px-1 py-2 text-center"
                  >
                    <img src={artUrl(item.icon)} className="h-5 w-5 object-contain" alt="" />
                    <span className={`ctr-font-mono mt-1 text-[10px] font-extrabold leading-none ${item.tone}`}>
                      {item.value}
                    </span>
                    <span className="mt-0.5 text-[7px] font-bold tracking-wider text-slate-400 uppercase">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>

              {hasGemBreakdown && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {(s.extractionDepthGems ?? 0) > 0 && (
                    <SlantedPlate variant="sky" className="h-[24px] px-3">
                      <span className="ctr-font-mono inline-flex items-center gap-1 whitespace-nowrap text-[8.5px] leading-none font-extrabold text-sky-200">
                        <img src={artUrl(ART_MANIFEST.currencies.gem)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                        <span>DEPTH +{(s.extractionDepthGems ?? 0).toLocaleString('en-US')}</span>
                      </span>
                    </SlantedPlate>
                  )}
                  {(s.firstClearMilestoneGems ?? 0) > 0 && (() => {
                    const fcLabel = formatFirstClearFloorsLabel(s.firstClearFloors);
                    return (
                      <SlantedPlate variant="goldOutline" className="h-[24px] px-3">
                        <span className="ctr-font-mono inline-flex items-center gap-1 whitespace-nowrap text-[8.5px] leading-none font-extrabold text-[#f3e600]">
                          <img src={artUrl(ART_MANIFEST.currencies.gem)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                          <span>
                            FIRST CLEAR{fcLabel ? ` · ${fcLabel}` : ''} +{(s.firstClearMilestoneGems ?? 0).toLocaleString('en-US')}
                          </span>
                        </span>
                      </SlantedPlate>
                    );
                  })()}
                  {(s.chibiMasteryGems ?? 0) > 0 && (
                    <SlantedPlate variant="violet" className="h-[24px] px-3">
                      <span className="ctr-font-mono inline-flex items-center gap-1 whitespace-nowrap text-[8.5px] leading-none font-extrabold text-white">
                        <img src={artUrl(ART_MANIFEST.currencies.gem)} className="h-3 w-3 shrink-0 object-contain" alt="" />
                        <span>
                          MASTERY ×{s.chibiMasteryCount ?? 1} +{(s.chibiMasteryGems ?? 0).toLocaleString('en-US')}
                        </span>
                      </span>
                    </SlantedPlate>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className={`grid gap-2 ${typeof seedVal === 'number' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {typeof seedVal === 'number' && (
                    <ShibuyaCtaButton
                      variant="dark"
                      accentBorder="#f3e600"
                      onClick={() => controller.replaySeed(seedVal)}
                      className="h-[36px] px-3"
                    >
                      <span className="ns-font-comic text-[10px] leading-none font-black tracking-wider text-[#f3e600] uppercase">
                        REPLAY SEED
                      </span>
                    </ShibuyaCtaButton>
                  )}
                  <ShibuyaCtaButton
                    variant="cyan"
                    accentBorder="rgba(255,255,255,0.85)"
                    onClick={() => controller.finishSummary(true)}
                    className="h-[36px] px-3"
                  >
                    <span className="ns-font-comic text-[10px] leading-none font-black tracking-wider text-[#06070b] uppercase">
                      OPEN GACHA
                    </span>
                  </ShibuyaCtaButton>
                </div>

                <ShibuyaCtaButton
                  variant="yellow"
                  onClick={() => controller.finishSummary(false)}
                  className="h-[42px] w-full"
                >
                  <span className="ns-font-comic whitespace-nowrap text-[13px] leading-none tracking-[0.1em] text-[#06070b] uppercase">
                    RETURN TO BASE
                  </span>
                </ShibuyaCtaButton>
              </div>
            </ShibuyaDeck>
          </>
        );
      })()}

      {overlays}
    </>
  );
}
