import { Suspense, lazy, useState } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import { getEffectiveSkillCooldown } from '../../game/CombatEngine';
import { getEventById, getEventSignalTier } from '../../game/EventCatalog';
import type { EventOptionDef, SignalTier, TowerRunState } from '../../game/GameTypes';
import { tr } from '../../game/I18n';
import { getMaterialById } from '../../game/MaterialCatalog';
import { MAX_ACTIVE_RELICS, getRelicById } from '../../game/RelicCatalog';
import {
  formatRunSeed,
  getAscensionModifierById,
  getChapterEnemyPool,
  getChapterModifier,
  getExtractionRetention,
  getSectorPriceScale,
  getShrinePrices,
  scaleEventGold,
  scaleEventMaxHp,
} from '../../game/TowerRunEngine';
import {
  getBossPassiveById,
  getBossPassiveForChibi,
  getPortalByColor,
  getTowerAnomalyById,
} from '../../game/TowerSystemsCatalog';
import type { BattleUiState, GameController, SkillPickerMode } from '../GameStore';
import { AbilityEffectPills, RelicEffectPill } from '../components/EffectPills';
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
  ShibuyaCtaButton,
  ShibuyaDeck,
  ShibuyaEncounterCard,
  ShibuyaRibbon,
  ShibuyaZineRibbonChoice,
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
      desc: hpCostPct > 0 ? `+${scaledHp} MAX HP (-${hpCostPct}% HP)` : `+${scaledHp} MAX HP`,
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
      desc: `${Math.round(o.winChance * 100)}%: ${winParts.join(' · ')} | -${o.loseHpPct}% HP${o.loseCurse ? ' +CURSE' : ''}`,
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
      desc: `+1 CURSE ▸ ${parts.join(' · ')}`,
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
      desc: `SWAP RELIC (50% BOSS) / +${scaleEventGold(o.fallbackGold, floor)}G`,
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
    desc: hpCostPct > 0 ? `-${hpCostPct}% HP ▸ +${scaledG}G` : `+${scaledG}G SAFE`,
  };
}

interface RunPhasesScreenProps {
  run: TowerRunState;
  battleUi: BattleUiState;
  skillPicker: SkillPickerMode;
  endingCutsceneStep: number;
  reducedMotion: boolean;
  reduceFlashes?: boolean;
  controller: GameController;
}

export function RunPhasesScreen({
  run,
  battleUi,
  skillPicker,
  endingCutsceneStep,
  reducedMotion,
  reduceFlashes = false,
  controller,
}: RunPhasesScreenProps) {
  const lang = battleUi.lang;
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(1);
  const [showEventLore, setShowEventLore] = useState(false);
  const [showShopDetails, setShowShopDetails] = useState(false);
  const [bossIntelOpen, setBossIntelOpen] = useState(false);

  const overlays = (
    <>
      <LoadoutModal run={run} combat={null} activeTab={battleUi.backpackTab} controller={controller} />
      <RunMenuModal open={battleUi.runMenuOpen} run={run} muted={battleUi.muted} controller={controller} />
      <RetreatConfirmModal open={battleUi.retreatConfirmOpen} run={run} controller={controller} />
      <SkillPickerModal run={run} mode={skillPicker} controller={controller} />
      {battleUi.guideOpen && (
        <Suspense fallback={null}>
          <GuideModal
            open={battleUi.guideOpen}
            lang={lang}
            onChangeLang={controller.setLanguage}
            onClose={() => controller.toggleBattleGuide(false)}
          />
        </Suspense>
      )}
    </>
  );

  // === FLOOR PICKER (DIEGETIC IN-WORLD PORTALS + ILLUSTRATED COMIC PLATES + PIXI GLOWING STONE PATHS) ===
  if (run.phase === 'picker') {
    const isBossFloor = run.floor % 10 === 0;
    const chapterMod = getChapterModifier(run.backdropId);
    const nextBossFloor = Math.ceil(run.floor / 10) * 10;
    const sectorBossId = getChapterEnemyPool(run.backdropId).bossId;
    const sectorBoss = getChibiById(sectorBossId);
    const sectorBossPassive = getBossPassiveForChibi(sectorBossId);
    const showBossIntel = !isBossFloor && ((run.floor - 1) % 10) + 1 >= 7 && Boolean(sectorBossPassive);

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
                {isBossFloor ? tr(lang, 'BOSS CHAMBER', 'RUANG BOS') : tr(lang, 'CHOOSE YOUR PATH', 'PILIH JALURMU')}
              </span>
              <span className="ctr-font-mono flex items-center gap-1.5 text-[8px] leading-none font-black tracking-[0.12em] uppercase">
                <span className="text-[#f3e600]">
                  {isBossFloor ? tr(lang, 'TAP BOSS GATE', 'KETUK GERBANG BOS') : tr(lang, 'TAP 1 GATE TO ENTER', 'PILIH 1 GERBANG')}
                </span>
                <span className="text-white/40">·</span>
                <span className="text-[#00e5ff]">B{run.floor}F</span>
              </span>
            </div>
          </div>

          {/* 1 / 2 / 3 Neo-Shibuya Illustrated Portal Gate Cards */}
          <div
            className={`shb-gate-grid pointer-events-auto mx-auto mt-4 w-full max-w-[408px] px-0.5 desktop:max-w-[500px] ${
              isSingleGate
                ? 'flex justify-center desktop:max-w-[260px]'
                : gateCount === 2
                  ? 'grid max-w-[262px] grid-cols-2 items-end gap-2.5 desktop:max-w-[350px] desktop:gap-4'
                  : 'grid grid-cols-3 items-end gap-1.5 desktop:gap-3'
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

          {isBossFloor && sectorBossPassive && (
            <div className="pointer-events-auto mt-2.5 w-full max-w-[360px] border-2 border-[#ff1e5a]/85 bg-[#090c14]/94 px-3 py-2 text-left shadow-[3px_3px_0_#050608]">
              <div className="flex items-center justify-between gap-2">
                <span className="ctr-font-mono text-[8px] font-black tracking-wider text-[#ff5d94] uppercase">
                  {sectorBossPassive.name}
                </span>
                <span className="ctr-font-mono bg-[#ff1e5a] px-1.5 py-[1px] text-[7px] font-black text-white uppercase">
                  {sectorBossPassive.counterTag}
                </span>
              </div>
              <p className="mt-1 text-[8px] leading-snug text-slate-200">{sectorBossPassive.description}</p>
              <p className="mt-1 border-t border-white/15 pt-1 text-[8px] leading-snug text-[#00e5ff]">
                <b>COUNTER:</b> {sectorBossPassive.counterplay}
              </p>
            </div>
          )}
        </section>

        {/* Open Lower Crossroads Stage — Painted PixiJS Tactical Sigil + Living Hero (omitted on centered Boss Chamber) */}
        {!isSingleGate && <div className="pointer-events-none min-h-0 flex-1" aria-hidden="true" />}

        {/* Slim Bottom Chapter Caption Pill + Pre-Boss Intel Preview (x7F–x9F) */}
        <footer className="pointer-events-none relative flex shrink-0 flex-col items-center justify-center gap-1 px-2.5 pb-2">
          {showBossIntel && sectorBossPassive && bossIntelOpen && (
            <div className="jm-pop-in pointer-events-auto mb-0.5 w-full max-w-[360px] border-2 border-[#ff1e5a] bg-[#080c15]/96 px-3 py-2 text-left shadow-[4px_4px_0_#050608]">
              <div className="flex items-center justify-between gap-2">
                <span className="ctr-font-mono text-[8px] font-black text-[#f3e600] uppercase">
                  B{nextBossFloor}F · {sectorBoss.name}
                </span>
                <span className="ctr-font-mono bg-[#ff1e5a] px-1.5 py-[1px] text-[6.8px] font-black text-white uppercase">
                  {sectorBossPassive.counterTag}
                </span>
              </div>
              <div className="ctr-font-mono mt-0.5 text-[7.5px] font-black text-[#ff5d94] uppercase">
                {sectorBossPassive.name}
              </div>
              <p className="mt-0.5 text-[8px] leading-snug text-slate-200">{sectorBossPassive.description}</p>
              <p className="mt-1 border-t border-white/15 pt-1 text-[8px] leading-snug text-[#00e5ff]">
                <b>COUNTER:</b> {sectorBossPassive.counterplay}
              </p>
            </div>
          )}
          <div className="ctr-font-mono inline-flex max-w-full items-center gap-1.5 border border-white/20 bg-[#070910]/90 px-2.5 py-1 text-[8.5px] leading-none font-black tracking-wide text-slate-200 uppercase shadow-[2px_2px_0_#050608]">
            <span className="text-[#f3e600]">CH.{run.chapter}</span>
            <span className="text-white/35">·</span>
            <span className="truncate text-[#00e5ff]">{chapterMod.name}</span>
            <span className="text-white/35">·</span>
            {showBossIntel && sectorBossPassive ? (
              <button
                type="button"
                aria-expanded={bossIntelOpen}
                onClick={() => setBossIntelOpen((v) => !v)}
                className="pointer-events-auto inline-flex shrink-0 items-center gap-1 bg-[#ff1e5a]/20 px-1.5 py-[2px] text-rose-200 transition hover:bg-[#ff1e5a]/35 active:scale-95"
              >
                <span>
                  B{nextBossFloor}F {sectorBossPassive.counterTag}
                </span>
                <span className="text-[#f3e600]">{bossIntelOpen ? '▼' : '▲'}</span>
              </button>
            ) : (
              <span className="shrink-0 text-rose-300">
                {isBossFloor ? 'BOSS FLOOR' : `BOSS B${nextBossFloor}F`}
              </span>
            )}
          </div>
        </footer>
        {overlays}
      </>
    );
  }

  // === SHOP (KONSEP 3: P5R ZINE STAGGERED RIBBONS + SCARLET DEALER HOST) ===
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

        <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
          <ShibuyaRibbon
            variant="yellow"
            size="sm"
            className="shrink-0"
            title={`${tr(lang, 'BLACK MARKET', 'PASAR GELAP')} · B${run.floor}F`}
            subtitle={`×${priceScale.toFixed(1)} · RELICS ${run.relicIds.length}/${MAX_ACTIVE_RELICS}`}
          />

          <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[310px_1fr] desktop:items-start desktop:gap-5">
            <div className="flex w-full max-w-[380px] shrink-0 flex-col gap-2 desktop:max-w-none">
              <div
                className="pop-comic-speech flex w-full shrink-0 items-center gap-2.5 px-2.5 py-1.5 desktop:p-3"
                style={{ boxShadow: '3.5px 3.5px 0 #f3e600' }}
              >
                <img
                  src={chibiIdleUrl('scarlet-dealer')}
                  alt=""
                  className="h-11 w-11 shrink-0 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] desktop:h-16 desktop:w-16"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="ns-font-comic text-[10.5px] leading-none text-[#f3e600] uppercase desktop:text-[13px]">
                      SCARLET DEALER
                    </span>
                    <div className="pointer-events-auto flex items-center gap-1.5">
                      <span className="ctr-font-mono text-[9.5px] leading-none font-black text-[#00e5ff] desktop:text-[11px]">
                        {run.gold.toLocaleString('en-US')}G
                      </span>
                      <button
                        type="button"
                        aria-expanded={showShopDetails}
                        aria-label="Toggle Shop Descriptions"
                        onClick={() => setShowShopDetails((v) => !v)}
                        className={`ctr-font-mono inline-flex h-[16px] w-[17px] items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                          showShopDetails
                            ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                            : 'border-white/40 bg-[#090c14] text-[#00e5ff] hover:border-[#00e5ff]'
                        }`}
                      >
                        i
                      </button>
                    </div>
                  </div>
                  <div className="ctr-font-mono mt-1 flex items-center gap-1.5 text-[7.5px] font-black uppercase">
                    <span className="border border-white/25 bg-black/75 px-1.5 py-[2px] text-slate-200">
                      RELICS {run.relicIds.length}/{MAX_ACTIVE_RELICS}
                    </span>
                    <span className="border border-[#f3e600]/45 bg-black/75 px-1.5 py-[2px] text-[#f3e600]">
                      RATE ×{priceScale.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pointer-events-auto hidden desktop:grid desktop:grid-cols-[1fr_1.2fr] desktop:gap-2">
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
            </div>

            <div className="ctr-scroll-region pointer-events-auto flex min-h-0 w-full max-w-[380px] flex-1 flex-col gap-1.5 overflow-y-auto px-0.5 py-0.5 desktop:max-h-[420px] desktop:max-w-none desktop:flex-none desktop:gap-2">
              {run.shopItems.map((it, idx) => {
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

                return (
                  <ShibuyaZineRibbonChoice
                    key={it.id}
                    index={idx}
                    compact={isCompactShop}
                    accentHex={catMeta.accent}
                    categoryTag={catMeta.tag}
                    title={it.name}
                    description={
                      !showShopDetails && relicDef ? (
                        <RelicEffectPill relic={relicDef} />
                      ) : !showShopDetails && it.kind === 'draftSkill' && it.skillId ? (
                        <AbilityEffectPills effects={getSkillById(it.skillId).effects} compact />
                      ) : (
                        it.description
                      )
                    }
                    sold={it.sold}
                    disabled={!canBuy}
                    badge={it.sold ? 'SOLD OUT' : !canBuy ? `NEED ${it.cost}G` : `${it.cost}G`}
                    badgeTone={it.sold ? 'muted' : canBuy ? 'yellow' : 'danger'}
                    icon={
                      it.kind === 'relic' && it.refId ? (
                        <RelicIcon relicId={it.refId} className="h-full w-full object-contain" />
                      ) : it.kind === 'draftSkill' && it.skillId ? (
                        <SkillIcon skillId={it.skillId} className="h-full w-full object-contain" />
                      ) : (
                        <img src={artUrl(catMeta.icon)} className="h-full w-full object-contain" alt="" />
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

          <div className="pointer-events-auto grid w-full max-w-[380px] shrink-0 grid-cols-[1fr_1.2fr] gap-2 pt-0.5 desktop:hidden">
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
        </div>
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
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 text-white desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
            <ShibuyaRibbon
              variant={isBossVictory ? 'pink' : 'yellow'}
              size="sm"
              className="shrink-0"
              title={isBossVictory ? tr(lang, 'BOSS CLEARED', 'BOS KALAH') : tr(lang, 'VICTORY', 'MENANG')}
              subtitle={`B${run.floor}F · +1 BOON`}
            />

            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[310px_1fr] desktop:items-center desktop:gap-5">
              {/* Squad Victory Pose + Floating Loot Drops */}
              <div className="flex w-full max-w-[380px] shrink-0 flex-col items-center gap-1.5 desktop:max-w-none">
                <div className="relative flex items-end justify-center -space-x-2">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-8 -bottom-2 h-16 rounded-full opacity-80 blur-xl"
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
                      const sizeCls = hasLoot
                        ? isLead
                          ? 'h-[98px] w-[98px] desktop:h-[126px] desktop:w-[126px]'
                          : 'h-[78px] w-[78px] desktop:h-[100px] desktop:w-[100px] opacity-95'
                        : isLead
                          ? 'h-[118px] w-[118px] desktop:h-[148px] desktop:w-[148px]'
                          : 'h-[94px] w-[94px] desktop:h-[116px] desktop:w-[116px] opacity-95';
                      return (
                        <div
                          key={`${slotIdx}-${slot.chibiId}`}
                          className={`ns-mirror-float relative flex flex-col items-center ${
                            isLead ? 'z-20' : 'z-10 -mb-0.5'
                          }`}
                        >
                          <span
                            className={`jm-ground-shadow absolute -bottom-1 h-2.5 ${
                              isLead ? 'w-18' : 'w-14'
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

                {hasLoot && (
                  <div className="pointer-events-auto flex w-full flex-col items-center gap-1">
                    {(run.lastBossArtifactShards > 0 || matEntries.length > 0) && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {run.lastBossArtifactShards > 0 && (
                          <div className="pop-comic-speech inline-flex items-center gap-1.5 px-2 py-0.5 text-[9px] leading-none font-bold text-sky-200 shadow-[2.5px_2.5px_0_#00e5ff]">
                            <img src={artUrl(ART_MANIFEST.soulInherit)} className="h-3 w-3 shrink-0 object-contain" alt="" />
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
                              className="pop-comic-speech inline-flex items-center gap-1.5 px-2 py-0.5 text-[9px] leading-none font-bold text-slate-100 shadow-[2.5px_2.5px_0_#f3e600]"
                            >
                              <MaterialIcon materialId={mid} className="h-3 w-3 shrink-0 object-contain" />
                              <span>{mat.name}</span>
                              <span className="ctr-font-mono font-extrabold text-[#f3e600]">+{qty}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {rewardRelic && rewardRelicCls && (
                      <div className="pop-comic-speech flex w-full items-center gap-2 px-2.5 py-1.5 shadow-[3.5px_3.5px_0_#f3e600]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#f3e600] bg-[#090b10] p-1">
                          <RelicIcon relicId={rewardRelic.id} className="h-full w-full object-contain" />
                        </span>
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex items-baseline gap-2">
                            <span className="ns-font-comic truncate text-[11px] text-[#f3e600] uppercase">
                              {rewardRelic.name}
                            </span>
                            <span className={`ctr-font-mono shrink-0 text-[8.5px] font-bold ${rewardRelicCls.star}`}>
                              {'★'.repeat(rewardRelic.rarity)}
                            </span>
                          </div>
                          <div className="mt-1">
                            <RelicEffectPill relic={rewardRelic} />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Staggered P5R Zine Boon Ribbons */}
              <div className="ctr-scroll-region pointer-events-auto mt-auto min-h-0 w-full max-w-[380px] overflow-y-auto px-0.5 py-0.5 desktop:mt-0 desktop:max-h-[410px] desktop:max-w-none">
                <div className="flex flex-col gap-1.5 desktop:gap-2">
                {run.rewardBoons.map((boon, idx) => {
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
                          accent: '#f3e600',
                          icon: ART_MANIFEST.stats.SKILL,
                        }
                      : boon.kind === 'skillCd'
                        ? {
                            title: boon.name,
                            value: '-1 CD',
                            accent: '#00e5ff',
                            icon: ART_MANIFEST.stats.SKILL,
                          }
                        : boon.kind === 'draftSkill'
                          ? {
                              title: boon.name,
                              value: run.equippedSkills.some((sk) => sk.skillId === boon.skillId) ? 'MASTER' : 'DRAFT',
                              accent: '#c084fc',
                              icon: ART_MANIFEST.stats.SKILL,
                            }
                          : boon.kind === 'statBoost' || boon.kind === 'cursePower'
                            ? {
                                title: boon.name,
                                value: `+${boon.value}%`,
                                accent: '#ff1e5a',
                                icon: ART_MANIFEST.stats.STR,
                              }
                            : boon.kind === 'maxHpPct'
                              ? {
                                  title: boon.name,
                                  value: `+${boon.value}% HP`,
                                  accent: '#38bdf8',
                                  icon: ART_MANIFEST.stats.MHP,
                                }
                              : boon.kind === 'runLevel'
                                ? {
                                    title: boon.name,
                                    value: `+${boon.value} LV`,
                                    accent: '#f3e600',
                                    icon: ART_MANIFEST.stats.AGI,
                                  }
                                : boon.kind === 'blessing'
                                  ? {
                                      title: boon.name,
                                      value: `${boon.value} FIGHTS`,
                                      accent: '#00e5ff',
                                      icon: ART_MANIFEST.soulInherit,
                                    }
                                  : boon.kind === 'purifyCurse'
                                    ? {
                                        title: boon.name,
                                        value: 'PURIFY',
                                        accent: '#34d399',
                                        icon: ART_MANIFEST.rooms.rest,
                                      }
                                    : boon.kind === 'healPct'
                                      ? {
                                          title: boon.name,
                                          value: `+${boon.value}% HP`,
                                          accent: '#34d399',
                                          icon: ART_MANIFEST.rooms.rest,
                                        }
                                      : boon.kind === 'materialCrate'
                                        ? {
                                            title: boon.name,
                                            value: `+${boon.value} MAT`,
                                            accent: '#a855f7',
                                            icon: ART_MANIFEST.currencies.essence,
                                          }
                                        : {
                                            title: boon.name,
                                            value: `+${boon.value}G`,
                                            accent: isGoldCard ? '#f3e600' : '#00e5ff',
                                            icon: ART_MANIFEST.currencies.gold,
                                          };

                  return (
                    <ShibuyaZineRibbonChoice
                      key={boon.id}
                      index={idx}
                      accentHex={meta.accent}
                      title={meta.title}
                      description={
                        boon.kind === 'draftSkill' && boon.skillId ? (
                          <AbilityEffectPills effects={getSkillById(boon.skillId).effects} compact />
                        ) : (
                          boon.description
                        )
                      }
                      badge={meta.value}
                      icon={
                        targetSkill ? (
                          <SkillIcon skillId={targetSkill.skillId} className="h-full w-full object-contain" />
                        ) : boon.kind === 'draftSkill' && boon.skillId ? (
                          <SkillIcon skillId={boon.skillId} className="h-full w-full object-contain" />
                        ) : (
                          <img src={artUrl(meta.icon)} className="h-full w-full object-contain" alt="" />
                        )
                      }
                      onClick={() => controller.pickRewardBoon(boon.id)}
                    />
                  );
                })}
                </div>
              </div>
            </div>
          </div>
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
            tag: ambushAlert ? 'HAZARD HEAL' : 'RECOVER',
            title: ambushAlert ? 'Perimeter Heal' : 'Safe Recover',
            desc: ambushAlert
              ? `+${healAmt.toLocaleString('en-US')} HP · 30% AMBUSH`
              : `+${healAmt.toLocaleString('en-US')} HP · SAFE`,
            badge: `+${safeHealPct}% HP`,
            badgeTone: (ambushAlert ? 'danger' : 'emerald') as 'danger' | 'emerald',
            border: ambushAlert ? '#fb7185' : '#34d399',
            icon: ART_MANIFEST.rooms.rest,
            onClick: () => controller.restAction('heal'),
          },
          {
            id: 'deepRest',
            tag: 'HIGH RISK',
            title: 'Deep Slumber',
            desc: `+${deepAmt.toLocaleString('en-US')} HP · ${ambushAlert ? '45%' : '25%'} AMBUSH`,
            badge: `+${deepHealPct}% · RISK`,
            badgeTone: 'danger' as const,
            border: '#ff1e6e',
            icon: ART_MANIFEST.uiKit.runRoomEvent,
            onClick: () => controller.restAction('deepRest'),
          },
          {
            id: 'temper',
            tag: 'STAT UP',
            title: 'Power Up (+12%)',
            desc: '+12% ALL STATS · SAFE',
            badge: '+12% STATS',
            badgeTone: 'yellow' as const,
            border: '#f3e600',
            icon: ART_MANIFEST.stats.STR,
            onClick: () => controller.restAction('temper'),
          },
          {
            id: 'overclock',
            tag: 'OVERCLOCK',
            title: 'Boost Skill (+30%)',
            desc: '1 SKILL +30% DMG · SAFE',
            badge: '+30% DMG',
            badgeTone: 'accent' as const,
            border: '#00e5ff',
            icon: ART_MANIFEST.stats.SKILL,
            onClick: () => controller.openSkillPicker({ kind: 'rest-overclock' }),
          },
          ...(hasCurses
            ? [
                {
                  id: 'purify',
                  tag: 'CLEANSE',
                  title: `Purify Curse (${run.curses?.length})`,
                  desc: '-1 CURSE · +15% MAX HP',
                  badge: 'PURIFY',
                  badgeTone: 'emerald' as const,
                  border: '#34d399',
                  icon: ART_MANIFEST.statuses.curse,
                  onClick: () => controller.restAction('purify'),
                },
              ]
            : []),
        ];

        return (
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
            <ShibuyaRibbon
              variant="emerald"
              size="sm"
              className="shrink-0"
              title={`${tr(lang, 'SAFEHOUSE', 'POS AMAN')} · B${run.floor}F`}
              subtitle={`+${run.earnedGold}G · +${run.earnedGems} GEMS READY`}
            />

            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[310px_1fr] desktop:items-center desktop:gap-5">
              {/* Squad + Live HP Preview Speech Bar */}
              <div className="flex w-full max-w-[380px] shrink-0 flex-col items-center gap-1.5 desktop:max-w-none">
                <div className="relative flex items-end justify-center -space-x-2">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-8 -bottom-2 h-14 rounded-full opacity-80 blur-xl"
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
                            className={`jm-ground-shadow absolute -bottom-1 h-2.5 ${
                              isLead ? 'w-16' : 'w-12'
                            }`}
                          />
                          <img
                            src={chibiIdleUrl(slot.chibiId)}
                            alt=""
                            className={`relative z-10 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.92)] ${
                              isLead
                                ? 'h-[98px] w-[98px] desktop:h-[124px] desktop:w-[124px]'
                                : 'h-[78px] w-[78px] desktop:h-[98px] desktop:w-[98px] opacity-95'
                            }`}
                          />
                        </div>
                      );
                    })}
                </div>

                <div className="pop-comic-speech w-full px-3 py-1.5 shadow-[3.5px_3.5px_0_#34d399]">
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
                  <div className="flex h-2 w-full overflow-hidden border border-white/40 bg-black">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${hpNowPct}%` }} />
                    <div className="h-full bg-emerald-300/65" style={{ width: `${hpPreviewPct}%` }} />
                  </div>
                </div>

                <ShibuyaCtaButton
                  variant="yellow"
                  onClick={controller.safeExtractRun}
                  className="pointer-events-auto hidden h-[40px] w-full shrink-0 desktop:mt-1 desktop:flex"
                >
                  <span className="flex items-center gap-2">
                    <span className="ns-font-comic text-[11.5px] leading-none tracking-wider text-[#06070b] uppercase">
                      {tr(lang, 'SAFE EXTRACT · 100% LOOT', 'EKSTRAK AMAN · 100% JARAHAN')}
                    </span>
                    <span className="ctr-font-mono bg-[#06070b] px-1.5 py-0.5 text-[8px] font-black text-[#f3e600]">
                      EXIT ›
                    </span>
                  </span>
                </ShibuyaCtaButton>
              </div>

              {/* Staggered P5R Zine Rest Ribbons */}
              <div className="ctr-scroll-region pointer-events-auto flex min-h-0 w-full max-w-[380px] flex-1 flex-col gap-1.5 overflow-y-auto px-0.5 py-0.5 desktop:max-h-[410px] desktop:max-w-none desktop:flex-none desktop:gap-2">
                {restOptions.map((opt, idx) => (
                  <ShibuyaZineRibbonChoice
                    key={opt.id}
                    index={idx}
                    compact={hasCurses}
                    accentHex={opt.border}
                    categoryTag={opt.tag}
                    title={opt.title}
                    description={opt.desc}
                    badge={opt.badge}
                    badgeTone={opt.badgeTone}
                    icon={<img src={artUrl(opt.icon)} className="h-full w-full object-contain" alt="" />}
                    onClick={opt.onClick}
                  />
                ))}
              </div>
            </div>

            <ShibuyaCtaButton
              variant="yellow"
              onClick={controller.safeExtractRun}
              className="pointer-events-auto h-[40px] w-full max-w-[380px] shrink-0 desktop:hidden"
            >
              <span className="flex items-center gap-2">
                <span className="ns-font-comic text-[11.5px] leading-none tracking-wider text-[#06070b] uppercase">
                  {tr(lang, 'SAFE EXTRACT · 100% LOOT', 'EKSTRAK AMAN · 100% JARAHAN')}
                </span>
                <span className="ctr-font-mono bg-[#06070b] px-1.5 py-0.5 text-[8px] font-black text-[#f3e600]">
                  EXIT ›
                </span>
              </span>
            </ShibuyaCtaButton>
          </div>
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
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
            <ShibuyaRibbon variant="dark" size="sm" className="shrink-0" title={`${tMeta.label} · B${run.floor}F`} />

            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[330px_1fr] desktop:items-center desktop:gap-6">
              {/* Encounter Scene + Comic Speech Box */}
              <div className="flex w-full max-w-[380px] shrink-0 flex-col items-center gap-1.5 desktop:max-w-none desktop:gap-2.5">
                <div className="flex w-full items-end justify-between px-5 desktop:px-4">
                  {leadId && (
                    <div className="ns-mirror-float relative">
                      <span className="jm-ground-shadow absolute -bottom-1 left-1/2 h-2.5 w-16 -translate-x-1/2 desktop:w-24" />
                      <img
                        src={chibiIdleUrl(leadId)}
                        alt=""
                        className="relative z-10 h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.92)] desktop:h-32 desktop:w-32"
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
                      className="ns-mirror-float relative z-10 h-18 w-18 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.95)] desktop:h-26 desktop:w-26"
                    />
                  </div>
                </div>

                <div
                  className="pointer-events-auto pop-comic-speech w-full px-3 py-2 desktop:p-3"
                  style={{ boxShadow: `4px 4px 0 ${tMeta.color}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="ns-font-comic truncate text-[12.5px] leading-none tracking-wide uppercase desktop:text-[14px]" style={{ color: tMeta.color }}>
                      {ev.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="ctr-font-mono text-[8px] font-black text-white/70 uppercase">
                        {ev.options.length} OPTIONS
                      </span>
                      <button
                        type="button"
                        aria-expanded={showEventLore}
                        aria-label="Toggle Signal Story"
                        onClick={() => setShowEventLore((v) => !v)}
                        className={`ctr-font-mono inline-flex h-[16px] w-[17px] items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                          showEventLore
                            ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                            : 'border-white/40 bg-[#090c14] text-[#00e5ff] hover:border-[#00e5ff]'
                        }`}
                      >
                        i
                      </button>
                    </div>
                  </div>
                  <p
                    className={`mt-1.5 text-[9.5px] leading-snug text-slate-100 [text-wrap:pretty] ${
                      showEventLore ? 'block' : 'hidden desktop:block'
                    }`}
                  >
                    {ev.prompt}
                  </p>
                </div>
              </div>

              {/* Staggered P5R Zine Event Choices */}
              <div className="ctr-scroll-region pointer-events-auto mt-auto min-h-0 w-full max-w-[380px] overflow-y-auto px-0.5 py-0.5 desktop:mt-0 desktop:max-h-[410px] desktop:max-w-none">
                <div className="flex flex-col gap-1.5 desktop:gap-2.5">
                {ev.options.map((opt, idx) => {
                  const v = getEventOptionVisual(opt, run.floor, run.maxHp);
                  return (
                    <ShibuyaZineRibbonChoice
                      key={idx}
                      index={idx}
                      accentHex={v.borderColor}
                      title={v.cleanTitle}
                      titleRight={
                        v.hpCostPct > 0 ? (
                          <span className="ctr-font-mono inline-flex items-center border border-[#ff1e5a] bg-[#2a0a16] px-1.5 py-[3px] text-[7.5px] leading-none font-black text-rose-300 uppercase">
                            PAY -{v.hpCostPct}% HP
                          </span>
                        ) : undefined
                      }
                      description={v.desc}
                      badge={v.rewardBadge}
                      badgeTone={v.hpCostPct > 0 ? 'danger' : 'accent'}
                      icon={<img src={artUrl(v.icon)} className="h-full w-full object-contain" alt="" />}
                      onClick={() => controller.resolveEventOption(idx)}
                    />
                  );
                })}
                </div>
              </div>
            </div>
          </div>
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
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
            <ShibuyaRibbon
              variant="yellow"
              size="sm"
              className="shrink-0"
              title={vault.fromPortal ? 'RIFT POWER VAULT' : 'TREASURE VAULT'}
              subtitle={`RELICS ${run.relicIds.length}/${MAX_ACTIVE_RELICS}`}
            />

            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[310px_1fr] desktop:items-center desktop:gap-6">
              <div className="my-auto flex w-full max-w-[380px] shrink-0 flex-col items-center gap-2 desktop:my-0 desktop:max-w-none desktop:gap-3">
                <div className="relative flex flex-col items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-6 rounded-full opacity-80 blur-2xl"
                    style={{ background: 'radial-gradient(circle, rgba(243,230,0,0.42) 0%, transparent 70%)' }}
                  />
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.runRoomTreasure)}
                    alt=""
                    className="ns-mirror-float relative z-10 h-24 w-24 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.95)] desktop:h-32 desktop:w-32"
                  />
                </div>

                <div className="pop-comic-speech flex w-full items-center justify-between gap-2 px-3 py-2 desktop:p-3" style={{ boxShadow: '4px 4px 0 #f3e600' }}>
                  <span className="ns-font-comic text-[11.5px] leading-none text-[#f3e600] uppercase desktop:text-[13px]">
                    SEALED VAULT
                  </span>
                  <span className="ctr-font-mono text-[8px] font-black text-white/80 uppercase">
                    3 CHESTS
                  </span>
                </div>
              </div>

              <div className="ctr-scroll-region pointer-events-auto mt-auto min-h-0 w-full max-w-[380px] overflow-y-auto px-0.5 py-0.5 desktop:mt-0 desktop:max-h-[410px] desktop:max-w-none">
                <div className="flex flex-col gap-2 desktop:gap-2.5">
                {vaultOpts.map((opt, idx) => (
                  <ShibuyaZineRibbonChoice
                    key={opt.id}
                    index={idx}
                    accentHex={opt.border}
                    categoryTag={opt.tag}
                    title={opt.title}
                    description={opt.desc}
                    badge={opt.badge}
                    badgeTone={opt.id === 'power' ? 'danger' : opt.id === 'safe' ? 'emerald' : 'accent'}
                    icon={<img src={artUrl(opt.icon)} className="h-full w-full object-contain" alt="" />}
                    onClick={() => controller.resolveVault(opt.id)}
                  />
                ))}
                </div>
              </div>
            </div>
          </div>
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
            desc: `LV.${run.runLevel} → LV.${Math.min(run.maxLevelCap, run.runLevel + 3)}`,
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
            title: 'Faster Skill (-1)',
            desc: hasCdTarget ? '1 SKILL CD -1 TURN' : 'ALL AT MIN CD',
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
            desc: 'ADD SKILL MOD',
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
            desc: 'SWAP TO LV.2 SKILL',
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
            desc: hasTradeableRelic ? 'SWAP RELIC (50% BOSS)' : 'NEED 1 RELIC',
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
                  desc: '-1 CURSE · +15% HP',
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
                  desc: `${cursesCount} CURSE ▸ +STATS`,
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
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
            <ShibuyaRibbon
              variant="cyan"
              size="sm"
              className="shrink-0"
              title={`TECH SHRINE · B${run.floor}F`}
              subtitle="UPGRADE BAY"
            />

            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[310px_1fr] desktop:items-start desktop:gap-5">
              <div className="flex w-full max-w-[380px] shrink-0 flex-col gap-2.5 desktop:max-w-none">
                <div
                  className="pop-comic-speech flex w-full shrink-0 items-center gap-2.5 px-2.5 py-1.5 desktop:p-3"
                  style={{ boxShadow: '3.5px 3.5px 0 #00e5ff' }}
                >
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center desktop:h-16 desktop:w-16">
                    <img
                      src={chibiIdleUrl('chrono-maiden')}
                      alt=""
                      className="h-11 w-11 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] desktop:h-16 desktop:w-16"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="ns-font-comic text-[10.5px] leading-none text-[#00e5ff] uppercase desktop:text-[13px]">
                        CHRONO MAIDEN
                      </span>
                      <span className="ctr-font-mono text-[9.5px] leading-none font-black text-[#f3e600] desktop:text-[11px]">
                        {run.gold.toLocaleString('en-US')}G
                      </span>
                    </div>
                    <div className="ctr-font-mono mt-1 flex items-center gap-1.5 text-[7.5px] font-black uppercase">
                      <span className="border border-white/25 bg-black/75 px-1.5 py-[2px] text-slate-200">
                        LV.{run.runLevel}/{run.maxLevelCap}
                      </span>
                      {cursesCount > 0 && (
                        <span className="border border-rose-400/50 bg-black/75 px-1.5 py-[2px] text-rose-300">
                          {cursesCount} CURSE
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <ShibuyaCtaButton
                  variant="pink"
                  onClick={() => controller.resolveShrine('leave')}
                  className="pointer-events-auto hidden h-[38px] w-full shrink-0 desktop:flex"
                >
                  <span className="ns-font-comic text-[11px] leading-none font-black tracking-wider text-white uppercase">
                    LEAVE SHRINE ›
                  </span>
                </ShibuyaCtaButton>
              </div>

              <div className="ctr-scroll-region pointer-events-auto flex min-h-0 w-full max-w-[380px] flex-1 flex-col gap-1.5 overflow-y-auto px-0.5 py-0.5 desktop:max-h-[420px] desktop:max-w-none desktop:flex-none desktop:gap-2">
                {services.map((srv, idx) => {
                  const isDone = used.includes(srv.id);
                  const tone = isDone
                    ? 'emerald'
                    : srv.badge === 'FREE'
                      ? 'emerald'
                      : srv.canAfford
                        ? 'yellow'
                        : 'danger';
                  return (
                    <ShibuyaZineRibbonChoice
                      key={srv.id}
                      index={idx}
                      compact
                      accentHex={srv.accent}
                      categoryTag={srv.tag}
                      title={srv.title}
                      description={srv.desc}
                      badge={srv.badge}
                      badgeTone={tone}
                      disabled={srv.disabled}
                      icon={<img src={artUrl(srv.icon)} className="h-full w-full object-contain" alt="" />}
                      onClick={srv.onClick}
                    />
                  );
                })}
              </div>
            </div>

            <ShibuyaCtaButton
              variant="pink"
              onClick={() => controller.resolveShrine('leave')}
              className="pointer-events-auto h-[38px] w-full max-w-[380px] shrink-0 desktop:hidden"
            >
              <span className="ns-font-comic text-[11px] leading-none font-black tracking-wider text-white uppercase">
                LEAVE SHRINE ›
              </span>
            </ShibuyaCtaButton>
          </div>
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
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-between px-2 pt-1 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[820px]">
              <ShibuyaRibbon
                variant="pink"
                size="sm"
                title={`SECTOR MIRROR RIFT · B${run.floor + 1}F–B${run.floor + 10}F`}
                subtitle="PORTAL OR EXTRACT"
              />

              {/* 3 Centered Neo-Shibuya Dimensional Rift Cards */}
              <div className="pointer-events-auto my-auto grid w-full grid-cols-3 items-center gap-2 px-0.5 desktop:gap-4">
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
              <ShibuyaDeck accentColor="#ff1e5a" className="desktop:mx-auto desktop:mb-2 desktop:w-full desktop:max-w-[820px]">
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
                        {tr(lang, 'SAFE EXTRACT', 'EKSTRAK AMAN')}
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
                reduceFlashes={reduceFlashes}
                controller={controller}
              />
            </Suspense>
          );
        }

        const choices = (run.pendingAscensionChoices ?? []).map((id) => getAscensionModifierById(id));
        const activeCount = (run.ascensionModifiers ?? []).length;
        const isMidLaw = Boolean(run.pendingLawBeforeRoute);
        return (
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden px-2.5 pt-0.5 pb-2 text-white desktop:mx-auto desktop:w-full desktop:max-w-[920px] desktop:justify-center desktop:gap-4 desktop:py-3">
            <ShibuyaRibbon
              variant={isMidLaw ? 'pink' : 'violet'}
              size="sm"
              className="shrink-0"
              title={isMidLaw ? 'SEAL ESCALATING TOWER LAW' : 'SELECT ASCENSION'}
              subtitle={
                isMidLaw
                  ? `B${run.floor}F MILESTONE · +35% HP & PERMANENT LAW`
                  : `B${run.floor}F CONQUERED · CYCLE ${nextCycleNum}`
              }
            />

            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden desktop:grid desktop:max-h-[430px] desktop:flex-none desktop:grid-cols-[290px_1fr] desktop:items-center desktop:gap-5">
              <div className="my-auto flex w-full max-w-[380px] shrink-0 flex-col items-center gap-3 py-1 desktop:my-0 desktop:max-w-none">
                <div className="relative flex flex-col items-center">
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
                    className="ns-mirror-float relative z-10 h-20 w-20 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.95)] desktop:h-28 desktop:w-28"
                  />
                </div>

                <ShibuyaCtaButton
                  variant="cyan"
                  onClick={isMidLaw ? controller.safeExtractRun : controller.claimTowerVictory}
                  className="pointer-events-auto hidden h-[38px] w-full shrink-0 desktop:flex"
                >
                  <span className="ns-font-comic whitespace-nowrap text-[10.5px] leading-none tracking-[0.06em] text-[#06070b] uppercase">
                    {isMidLaw ? `SAFE EXTRACT B${run.floor}F (100% LOOT)` : `CLAIM B${run.floor}F VICTORY & EXTRACT`}
                  </span>
                </ShibuyaCtaButton>
              </div>

              {/* Staggered P5R Zine Law Choices */}
              <div className="ctr-scroll-region pointer-events-auto mt-auto min-h-0 w-full max-w-[380px] overflow-y-auto px-0.5 py-0.5 desktop:mt-0 desktop:max-h-[410px] desktop:max-w-none">
                <div className="flex flex-col gap-1.5 desktop:gap-2.5">
                {choices.map((m, idx) => (
                  <ShibuyaZineRibbonChoice
                    key={m.id}
                    index={idx}
                    accentHex={isMidLaw ? '#ff1e5a' : '#f3e600'}
                    categoryTag={isMidLaw ? `LAW ${activeCount + 1}` : `MOD ${activeCount + 1}`}
                    title={m.name}
                    description={
                      <span className="flex flex-col gap-0.5">
                        <span className="font-bold text-rose-300">▲ {m.hazardText}</span>
                        <span className="font-bold text-[#f3e600]">✦ {m.boonText}</span>
                      </span>
                    }
                    icon={
                      <ModifierIcon
                        modifierKey={m.icon ?? `law-${m.id}`}
                        fallbackRelPath={ART_MANIFEST.uiKit.accentLightningYellow}
                        alt={m.name}
                        className="h-full w-full object-contain"
                      />
                    }
                    onClick={() => controller.pickAscensionModifier(m.id)}
                  />
                ))}
                </div>
              </div>
            </div>

            <ShibuyaCtaButton
              variant="cyan"
              onClick={isMidLaw ? controller.safeExtractRun : controller.claimTowerVictory}
              className="pointer-events-auto h-[38px] w-full max-w-[380px] shrink-0 desktop:hidden"
            >
              <span className="ns-font-comic whitespace-nowrap text-[10.5px] leading-none tracking-[0.06em] text-[#06070b] uppercase">
                {isMidLaw ? `SAFE EXTRACT B${run.floor}F (100% LOOT)` : `CLAIM B${run.floor}F VICTORY & EXTRACT`}
              </span>
            </ShibuyaCtaButton>
          </div>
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
            <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col items-center justify-end px-3 pb-3 text-center text-white desktop:mx-auto desktop:w-full desktop:max-w-[780px]">
              <div className="mb-auto mt-2">
                <ShibuyaRibbon
                  variant={s.victory ? 'yellow' : 'pink'}
                  size="lg"
                  title={s.victory ? tr(lang, 'MISSION COMPLETE', 'MISI SELESAI') : tr(lang, 'SIGNAL LOST', 'SINYAL HILANG')}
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
                <span>{s.defeatedBosses} {tr(lang, 'Bosses', 'Bos')}</span>
                {totalMats > 0 ? <span>· +{totalMats} {tr(lang, 'Mats', 'Material')}</span> : null}
                {typeof seedVal === 'number' ? <span className="ctr-font-mono text-sky-300">· #{formatRunSeed(seedVal)}</span> : null}
              </div>

              {!s.victory && s.defeatCause && (
                <div className="mt-1.5 inline-flex max-w-full flex-wrap items-center justify-center gap-1 border border-[#ff1e5a]/75 bg-[#190811]/92 px-2.5 py-1 text-[9px] font-extrabold text-rose-200 shadow-[2px_2px_0_#070709]">
                  <span className="ctr-font-mono text-[#ff6b98] uppercase">
                    {tr(lang, 'DEFEAT CAUSE:', 'PENYEBAB KALAH:')}
                  </span>
                  <span className="text-white">
                    {s.defeatCause.enemyName}
                    {s.defeatCause.isBoss ? ' [BOSS]' : s.defeatCause.isElite ? ' [ELITE]' : ''}
                  </span>
                  {s.defeatCause.sourceLabel ? (
                    <span className="text-amber-300">· {s.defeatCause.sourceLabel}</span>
                  ) : null}
                  <span className="ctr-font-mono text-slate-300">@ B{s.defeatCause.floor}F</span>
                </div>
              )}
            </div>

            {/* Bottom Shibuya Spoils & Action Deck */}
            <ShibuyaDeck
              accentColor={s.victory ? '#f3e600' : '#ff1e5a'}
              className="desktop:mx-auto desktop:mb-2 desktop:w-full desktop:max-w-[780px]"
              headerLeft={
                <span className="ns-font-comic text-[11px] leading-none tracking-wider text-[#f3e600] uppercase">
                  {tr(lang, 'EXTRACTION SPOILS', 'HASIL EKSTRAKSI')}
                </span>
              }
              headerRight={
                <span className="ctr-font-mono text-[8px] leading-none font-black text-violet-300 uppercase">
                  {s.encounteredEnemyIds.length} {tr(lang, 'UNITS MET', 'MUSUH DITEMUI')}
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

              {s.newlyUnlocked && s.newlyUnlocked.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {s.newlyUnlocked.map((unlockLabel) => (
                    <SlantedPlate key={unlockLabel} variant="goldOutline" className="h-[24px] px-3">
                      <span className="ctr-font-mono whitespace-nowrap text-[8.5px] leading-none font-extrabold text-[#f3e600] uppercase">
                        ★ {unlockLabel}
                      </span>
                    </SlantedPlate>
                  ))}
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
                        {tr(lang, 'REPLAY SEED', 'ULANG SEED')}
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
                      {tr(lang, 'OPEN GACHA', 'BUKA GACHA')}
                    </span>
                  </ShibuyaCtaButton>
                </div>

                <ShibuyaCtaButton
                  variant="yellow"
                  onClick={() => controller.finishSummary(false)}
                  className="h-[42px] w-full"
                >
                  <span className="ns-font-comic whitespace-nowrap text-[13px] leading-none tracking-[0.1em] text-[#06070b] uppercase">
                    {tr(lang, 'RETURN TO BASE', 'KEMBALI KE MARKAS')}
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
