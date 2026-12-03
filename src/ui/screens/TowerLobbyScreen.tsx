import { Suspense, lazy, useState } from 'react';
import { getPassiveById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { computeSquadResonance, getChibiById } from '../../game/ChibiCatalog';
import { formatPowerNumber } from '../../game/EquipmentCatalog';
import type { MetaSaveState, TowerDifficulty, TowerRunState } from '../../game/GameTypes';
import { type AppLang, tr } from '../../game/I18n';
import {
  computeMetaCombatPower,
  getArtifactForgeCost,
  getSevenDayLoginStatus,
  hasClaimableCodexMilestone,
  hasClaimableDailyMission,
} from '../../game/MetaEngine';
import { RELIC_CATALOG, getRelicById } from '../../game/RelicCatalog';
import { CHECKPOINT_FLOORS, type CheckpointFloor } from '../../game/TowerRunEngine';
import {
  MAX_PACT_LOOT_BONUS_PCT,
  TOWER_PACT_CATALOG,
  computePactLootBonusPct,
  getThreatRank,
} from '../../game/TowerSystemsCatalog';
import type { GameController, LobbyUiState, RosterStatFilter } from '../GameStore';
import { BottomNav } from '../components/BottomNav';
import { RelicEffectPill } from '../components/EffectPills';
import { LoginRewardModal } from '../components/LoginRewardModal';
import { ModifierIcon, RelicIcon } from '../components/Icons';
import { ModalBackdrop } from '../components/Modal';
import { getChibiCardTheme, rarityTileClasses } from '../components/Rarity';

const ComboBookModal = lazy(() =>
  import('../components/ComboBookModal').then((m) => ({ default: m.ComboBookModal })),
);
const GuideModal = lazy(() =>
  import('../components/GuideModal').then((m) => ({ default: m.GuideModal })),
);
const LeaderboardModal = lazy(() =>
  import('../components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })),
);
const CodexModal = lazy(() =>
  import('../components/CodexModal').then((m) => ({ default: m.CodexModal })),
);
const MissionsModal = lazy(() =>
  import('../components/MissionsModal').then((m) => ({ default: m.MissionsModal })),
);

const LOADOUT_STAT_FILTERS: readonly RosterStatFilter[] = ['ALL', 'STR', 'AGI', 'INT', 'MHP'];

/** Measured exact inner recessed cavity bounds (top/height %) for the 4 slots in sortie-floor-rail.webp (86×360). */
const FLOOR_RAIL_SLOT_BOUNDS: readonly { top: string; height: string }[] = [
  { top: '10.2%', height: '16.2%' },
  { top: '31.7%', height: '15.3%' },
  { top: '52.0%', height: '15.1%' },
  { top: '72.0%', height: '15.5%' },
];

interface TowerLobbyScreenProps {
  save: MetaSaveState;
  savedRun: TowerRunState | null;
  lobbyUi: LobbyUiState;
  lang?: AppLang;
  controller: GameController;
}

export function TowerLobbyScreen({
  save,
  savedRun,
  lobbyUi,
  lang = 'en',
  controller,
}: TowerLobbyScreenProps) {
  const [statFilter, setStatFilter] = useState<RosterStatFilter>('ALL');
  const [stageMenuSlot, setStageMenuSlot] = useState<0 | 1 | 2 | null>(null);
  const [showPactDetails, setShowPactDetails] = useState(false);
  const [leadPassiveExpanded, setLeadPassiveExpanded] = useState(false);
  const [presetCodeOpen, setPresetCodeOpen] = useState(false);
  const [presetCodeInput, setPresetCodeInput] = useState('');
  const [presetCodeNotice, setPresetCodeNotice] = useState<string | null>(null);
  const codexHasClaimable = hasClaimableCodexMilestone(save);
  const missionsHasClaimable = hasClaimableDailyMission(save);
  const combatPower = computeMetaCombatPower(save);
  const ownedIds = Object.keys(save.owned).sort((a, b) => {
    const ca = getChibiById(a);
    const cb = getChibiById(b);
    return cb.rarity - ca.rarity || ca.name.localeCompare(cb.name);
  });
  const filteredRosterIds =
    statFilter === 'ALL'
      ? ownedIds
      : ownedIds.filter((id) => getChibiById(id).archetype === statFilter);

  const leadDef = getChibiById(save.teamIds[0]);
  const leadPassive = getPassiveById(leadDef.passiveId);
  const squadResonance = computeSquadResonance(save.teamIds);
  const leadOwned = save.owned[save.teamIds[0]];
  const leadInherited = leadOwned?.inheritedPassiveId
    ? getPassiveById(leadOwned.inheritedPassiveId)
    : null;

  const equippedArtifact = save.equippedArtifactId ? getRelicById(save.equippedArtifactId) : null;
  const allArtifactsUnlocked = save.unlockedArtifactIds.length >= RELIC_CATALOG.length;
  const forgeCost = getArtifactForgeCost(save.unlockedArtifactIds.length);
  const canForge = !allArtifactsUnlocked && save.artifactShards >= forgeCost;
  const nmUnlocked = Boolean(save.nightmareUnlocked || save.bestFloor >= 120);
  const activeDiff: TowerDifficulty =
    nmUnlocked && lobbyUi.selectedDifficulty === 'nightmare' ? 'nightmare' : 'normal';
  const activeDiffBestFloor =
    activeDiff === 'nightmare' ? (save.nightmareBestFloor ?? 0) : save.bestFloor;
  const activeCp: CheckpointFloor =
    lobbyUi.selectedCheckpointFloor &&
    (lobbyUi.selectedCheckpointFloor === 1 || activeDiffBestFloor >= lobbyUi.selectedCheckpointFloor)
      ? lobbyUi.selectedCheckpointFloor
      : 1;
  const activePacts = lobbyUi.selectedPacts ?? [];
  const pactLootBonus = computePactLootBonusPct(activePacts);
  const threatRank = getThreatRank(activePacts.length);
  const loginStatus = getSevenDayLoginStatus(save);

  const deploySubLabel =
    activeDiff === 'nightmare'
      ? `NM B${activeCp > 1 ? activeCp : Math.max(1, save.nightmareBestFloor ?? 0)}F`
      : `${tr(lang, 'FLOOR', 'LANTAI')} B${activeCp > 1 ? activeCp : Math.max(1, save.bestFloor)}F`;

  return (
    <>
      {!lobbyUi.newRunModalOpen && (
        <>
          {/* TOP NEO-SHIBUYA GAME HUD (Flush to Top & Left/Right Corners — Centered Band on Ultrawide Desktop!) */}
          <header className="tower-top-scrim pointer-events-none flex flex-col px-1.5 pt-1.5 pb-2 desktop:px-6 desktop:pt-3">
        {/* Row 1: Spacious CP Plate | 3-Currency Comic Deck | Guide & Settings */}
        <div className="pointer-events-auto flex items-center justify-between gap-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[1040px] desktop:gap-4">
          {/* Left: Standalone Slanted Comic CP Banner */}
          <button
            type="button"
            aria-label={`Squad Power ${combatPower.toLocaleString()} — open Squad`}
            onClick={() => controller.changeTab('units')}
            className="tower-hud-cp h-[32px] min-w-[82px] shrink-0 justify-center px-3 transition-transform duration-100 hover:brightness-110 active:scale-95 desktop:h-[36px] desktop:min-w-[116px] desktop:px-4"
          >
            <div className="flex flex-col items-start justify-center">
              <span className="ctr-font-mono text-[6.5px] leading-none font-black tracking-[0.14em] text-[#f3e600] uppercase desktop:text-[7.5px]">
                {tr(lang, 'SQUAD CP', 'CP TIM')}
              </span>
              <span className="ns-font-comic mt-0.5 text-[12px] leading-none font-black text-white italic desktop:text-[14px]">
                {formatPowerNumber(combatPower)}
              </span>
            </div>
          </button>

          {/* Center: Spacious 3-Slot Comic Currency Deck (zero cramped digits!) */}
          <div className="tower-hud-currency h-[30px] min-w-0 flex-1 justify-around px-2 desktop:h-[34px] desktop:max-w-[520px] desktop:px-4">
            <div className="ctr-font-mono flex w-full items-center justify-around gap-1.5 text-[8.8px] leading-none font-black">
              <span className="flex min-w-0 items-center gap-1 text-[#f3e600]">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.iconGold)}
                  alt="Gold"
                  className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                />
                <span className="truncate">{save.gold.toLocaleString('en-US')}</span>
              </span>
              <span className="h-3 w-px shrink-0 bg-white/20" />
              <span className="flex min-w-0 items-center gap-0.5 text-[#00e5ff]">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                  alt="Gems"
                  className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                />
                <span className="truncate">{save.gems.toLocaleString('en-US')}</span>
              </span>
              <span className="h-3 w-px shrink-0 bg-white/20" />
              <span className="flex min-w-0 items-center gap-0.5 text-fuchsia-300">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.iconEssence)}
                  alt="Essence"
                  className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                />
                <span className="truncate">{save.essence.toLocaleString('en-US')}</span>
              </span>
            </div>
          </div>

          {/* Right: Crisp Tactile Guide & Settings Comic Buttons */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Tactical Field Guide"
              onClick={() => controller.toggleLobbyGuide(true)}
              className="tower-hud-icon-btn ctr-touch-expand h-[30px] w-[28px] hover:border-[#00e5ff] hover:brightness-115 desktop:h-[34px] desktop:w-[34px]"
            >
              <span className="ns-font-comic text-[12px] leading-none font-black text-[#00e5ff] desktop:text-[14px]">?</span>
            </button>
            <button
              type="button"
              aria-label="System Settings"
              onClick={controller.openSettings}
              className="tower-hud-icon-btn ctr-touch-expand h-[30px] w-[28px] hover:border-[#f3e600] hover:brightness-115 desktop:h-[34px] desktop:w-[34px]"
            >
              <img
                src={artUrl(ART_MANIFEST.uiKit.iconSettings)}
                alt="Settings"
                className="h-4 w-4 object-contain desktop:h-4.5 desktop:w-4.5"
              />
            </button>
          </div>
        </div>

        {lobbyUi.saveNotice && (
          <div className="pointer-events-auto mx-1 mt-1.5 flex items-center justify-between gap-2 border-2 border-[#f3e600] bg-[#141006]/95 px-2.5 py-1.5 text-[9.5px] font-semibold text-amber-100 shadow-[3px_3px_0_#000] desktop:mx-auto desktop:w-fit desktop:max-w-[620px]">
            <span className="leading-snug">{lobbyUi.saveNotice}</span>
            <button
              type="button"
              onClick={controller.dismissSaveNotice}
              className="ctr-font-mono jm-center h-6 shrink-0 border border-[#f3e600] bg-[#f3e600] px-2 text-[8px] font-black text-[#070709] active:scale-95"
            >
              OK
            </button>
          </div>
        )}

        {/* Floating Left/Right HUD Emblems: RANK & CODEX (Left) + Center Sky Callout (Desktop) + COMBO BOOK & 7-DAY LOGIN (Right) */}
        <div className="mt-2.5 flex items-start justify-between px-0.5 desktop:mx-auto desktop:mt-4 desktop:w-full desktop:max-w-[1040px] desktop:px-1">
          <div className="flex flex-col items-start gap-2.5 desktop:gap-4">
            <button
              type="button"
              aria-label="Open Global Tower Leaderboard"
              onClick={() => controller.toggleLeaderboard(true)}
              className="pointer-events-auto group relative flex h-[58px] w-[58px] flex-col items-center justify-center hover:opacity-90 desktop:h-[66px] desktop:w-[66px]"
            >
              <img
                src={artUrl(ART_MANIFEST.uiKit.towerBtnRank)}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.92)]"
              />
              <span className="ns-font-comic ns-text-stroke-sm pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#f3e600] italic uppercase desktop:text-[10.5px]">
                {tr(lang, 'RANK', 'PERINGKAT')}
              </span>
            </button>

            <button
              type="button"
              aria-label="Open Shibuya Codex Archive"
              onClick={() => controller.toggleCodex(true)}
              className="pointer-events-auto group relative flex h-[58px] w-[58px] flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-92 desktop:h-[66px] desktop:w-[66px]"
            >
              <img
                src={artUrl(ART_MANIFEST.uiKit.towerBtnCodex)}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.92)]"
              />
              {codexHasClaimable && (
                <span
                  aria-hidden="true"
                  className="ctr-font-mono absolute -top-0.5 -right-0.5 z-20 inline-flex h-[17px] min-w-[17px] animate-bounce items-center justify-center rounded-full border-2 border-[#06070b] bg-[#ff1e5a] px-1 text-[9px] leading-none font-black text-[#f3e600] shadow-[0_0_8px_#ff1e5a]"
                >
                  !
                </span>
              )}
              <span className="ns-font-comic ns-text-stroke-sm pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#00e5ff] italic uppercase desktop:text-[10.5px]">
                {tr(lang, 'CODEX', 'KODEKS')}
              </span>
            </button>

            <button
              type="button"
              aria-label="Open Daily Missions"
              onClick={() => controller.toggleMissions(true)}
              className="pointer-events-auto group relative flex h-[58px] w-[58px] flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-92 desktop:h-[66px] desktop:w-[66px]"
            >
              <img
                src={artUrl(ART_MANIFEST.uiKit.towerBtnDaily)}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.92)]"
              />
              {missionsHasClaimable && (
                <span
                  aria-hidden="true"
                  className="ctr-font-mono absolute -top-0.5 -right-0.5 z-20 inline-flex h-[17px] min-w-[17px] animate-bounce items-center justify-center rounded-full border-2 border-[#06070b] bg-[#ff1e5a] px-1 text-[9px] leading-none font-black text-[#f3e600] shadow-[0_0_8px_#ff1e5a]"
                >
                  !
                </span>
              )}
              <span className="ns-font-comic ns-text-stroke-sm pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#f3e600] italic uppercase desktop:text-[10.5px]">
                {tr(lang, 'DAILY', 'HARIAN')}
              </span>
            </button>
          </div>

          {stageMenuSlot === null && (loginStatus.canClaimToday || missionsHasClaimable || save.gems >= 1500) && (
            <div className="pointer-events-auto hidden justify-center pt-0.5 desktop:flex">
              <button
                type="button"
                onClick={() => {
                  if (loginStatus.canClaimToday) controller.toggleLoginModal(true);
                  else if (missionsHasClaimable) controller.toggleMissions(true);
                  else {
                    controller.changeTab('gacha');
                    controller.selectGachaCategory('unit');
                    controller.selectGachaBanner('premium');
                  }
                }}
                className="jm-pop-in flex -skew-x-8 items-center gap-2 border-2 border-[#06070b] bg-[#f3e600] px-3.5 py-1.5 text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:-translate-y-0.5 hover:brightness-110 active:scale-95"
              >
                <img
                  src={artUrl(
                    loginStatus.canClaimToday
                      ? ART_MANIFEST.uiKit.towerBtnLogin
                      : missionsHasClaimable
                        ? ART_MANIFEST.uiKit.towerBtnDaily
                        : ART_MANIFEST.uiKit.gachaIconCrystal,
                  )}
                  alt=""
                  className="h-4 w-4 skew-x-8 object-contain"
                />
                <span className="ns-font-comic skew-x-8 text-[11px] leading-none font-black tracking-wide uppercase">
                  {loginStatus.canClaimToday
                    ? tr(lang, 'GIFT READY!', 'HADIAH SIAP!')
                    : missionsHasClaimable
                      ? tr(lang, 'QUEST DONE!', 'MISI SELESAI!')
                      : tr(lang, '10-PULL READY!', '10-PULL SIAP!')}
                </span>
              </button>
            </div>
          )}

          <div className="flex flex-col items-end gap-2.5 desktop:gap-4">
          <button
            type="button"
            aria-label="Open Combo Book Guide"
            onClick={() => controller.toggleComboBook(true)}
            className="pointer-events-auto group relative flex h-[58px] w-[58px] flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-92 desktop:h-[66px] desktop:w-[66px]"
          >
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerBtnCombo)}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.92)]"
            />
            <span className="ns-font-comic ns-text-stroke-sm pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#f3e600] italic uppercase desktop:text-[10.5px]">
              {tr(lang, 'COMBO', 'KOMBO')}
            </span>
          </button>

          <button
            type="button"
            aria-label={
              loginStatus.canClaimToday
                ? `Open 7-Day Login Event — Day ${loginStatus.nextDay} Ready to Claim`
                : 'Open 7-Day Login Event'
            }
            onClick={() => controller.toggleLoginModal(true)}
            className="pointer-events-auto group relative flex h-[58px] w-[58px] flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-92 desktop:h-[66px] desktop:w-[66px]"
          >
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerBtnLogin)}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.92)]"
            />
            {loginStatus.canClaimToday && (
              <span
                aria-hidden="true"
                className="ctr-font-mono absolute -top-0.5 -right-0.5 z-20 inline-flex h-[17px] min-w-[17px] animate-bounce items-center justify-center rounded-full border-2 border-[#06070b] bg-[#ff1e5a] px-1 text-[9px] leading-none font-black text-[#f3e600] shadow-[0_0_8px_#ff1e5a]"
              >
                !
              </span>
            )}
            <span className="ns-font-comic ns-text-stroke-sm pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#00e5ff] italic uppercase desktop:text-[10.5px]">
              {tr(lang, '7-DAY', '7-HARI')}
            </span>
          </button>
          </div>
        </div>
      </header>

      {/* INTERACTIVE LIVING 3-CHIBI STAGE HITBOXES (Tap any Hero directly on the Rooftop Launch Stage!) */}
      <div className="pointer-events-none relative flex-1">
        {/* Subtle Living Callout Bubble floating cleanly in the upper sky above Chibis (Mobile Only; Desktop renders in header sky row) */}
        {stageMenuSlot === null && (loginStatus.canClaimToday || missionsHasClaimable || save.gems >= 1500) && (
          <div className="pointer-events-auto absolute inset-x-0 top-1 z-20 flex justify-center desktop:hidden">
            <button
              type="button"
              onClick={() => {
                if (loginStatus.canClaimToday) controller.toggleLoginModal(true);
                else if (missionsHasClaimable) controller.toggleMissions(true);
                else {
                  controller.changeTab('gacha');
                  controller.selectGachaCategory('unit');
                  controller.selectGachaBanner('premium');
                }
              }}
              className="jm-pop-in flex -skew-x-8 items-center gap-1.5 border-2 border-[#06070b] bg-[#f3e600] px-2.5 py-1 text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:brightness-110 active:scale-95"
            >
              <img
                src={artUrl(
                  loginStatus.canClaimToday
                    ? ART_MANIFEST.uiKit.towerBtnLogin
                    : missionsHasClaimable
                      ? ART_MANIFEST.uiKit.towerBtnDaily
                      : ART_MANIFEST.uiKit.gachaIconCrystal,
                )}
                alt=""
                className="h-3.5 w-3.5 skew-x-8 object-contain"
              />
              <span className="ns-font-comic skew-x-8 text-[9px] leading-none font-black tracking-wide uppercase">
                {loginStatus.canClaimToday
                  ? tr(lang, 'GIFT READY!', 'HADIAH SIAP!')
                  : missionsHasClaimable
                    ? tr(lang, 'QUEST DONE!', 'MISI SELESAI!')
                    : tr(lang, '10-PULL READY!', '10-PULL SIAP!')}
              </span>
            </button>
          </div>
        )}

        <div className="pointer-events-auto absolute inset-x-3 bottom-[12px] grid h-[170px] grid-cols-[1fr_1.28fr_1fr] items-end gap-1 desktop:mx-auto desktop:bottom-[28px] desktop:h-[216px] desktop:max-w-[490px]">
          {([1, 0, 2] as const).map((slotIdx) => {
            const cid = save.teamIds[slotIdx];
            const cDef = getChibiById(cid);
            const isLead = slotIdx === 0;
            const isMenuOpen = stageMenuSlot === slotIdx;

            return (
              <div
                key={slotIdx}
                className={`relative flex h-full w-full flex-col items-center justify-end ${
                  isLead ? 'pb-1' : 'pb-4'
                }`}
              >
                {/* Floating Radial-Style 3-Icon Quick Action Dock on Chibi Tap */}
                {isMenuOpen && (
                  <div
                    role="group"
                    aria-label={`${cDef.name} Quick Actions`}
                    className={`jm-pop-in absolute left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1 ${
                      isLead ? '-top-24' : '-top-16'
                    }`}
                  >
                    <div className="flex items-center gap-1 border-2 border-[#f3e600] bg-[#070a14]/96 px-1.5 py-0.5 shadow-[2px_2px_0_#000]">
                      <img
                        src={artUrl(ART_MANIFEST.stats[cDef.archetype])}
                        alt={cDef.archetype}
                        className="h-2.5 w-2.5 object-contain"
                      />
                      <span className="ns-font-comic max-w-[78px] truncate text-[8px] leading-none font-black text-white uppercase">
                        {cDef.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setStageMenuSlot(null);
                          controller.selectSlot(slotIdx);
                        }}
                        className="flex flex-col items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-1.5 py-1 text-[#06070b] shadow-[2px_2px_0_#000] transition hover:brightness-110 active:scale-92"
                      >
                        <img
                          src={artUrl(ART_MANIFEST.hud.switchJob)}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        <span className="ctr-font-mono mt-0.5 text-[6.5px] leading-none font-black">SWAP</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStageMenuSlot(null);
                          controller.changeTab('parts');
                        }}
                        className="flex flex-col items-center justify-center border-2 border-white/80 bg-[#0b1322] px-1.5 py-1 text-[#00e5ff] shadow-[2px_2px_0_#000] transition hover:border-[#00e5ff] active:scale-92"
                      >
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.iconParts)}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        <span className="ctr-font-mono mt-0.5 text-[6.5px] leading-none font-black">GEAR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStageMenuSlot(null);
                          controller.changeTab('units');
                          controller.inspectChibi(cid);
                        }}
                        className="flex flex-col items-center justify-center border-2 border-white/80 bg-[#0b1322] px-1.5 py-1 text-white shadow-[2px_2px_0_#000] transition hover:border-[#f3e600] active:scale-92"
                      >
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.iconUnits)}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        <span className="ctr-font-mono mt-0.5 text-[6.5px] leading-none font-black">INFO</span>
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  aria-expanded={isMenuOpen}
                  aria-label={`Interact with Slot ${slotIdx + 1}: ${cDef.name}`}
                  onClick={() => setStageMenuSlot((prev) => (prev === slotIdx ? null : slotIdx))}
                  className="group relative flex h-full w-full flex-col items-center justify-end transition focus-visible:outline-2 focus-visible:outline-[#00e5ff]"
                >
                  <span className="sr-only">{cDef.name}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM HEROIC LAUNCH ZONE (Full-bleed scrim + centered Desktop Launch Deck) */}
      <div className="tower-bottom-scrim pointer-events-auto mt-auto w-full pt-1 desktop:px-6 desktop:pb-2">
        <div className="flex flex-col gap-1.5 desktop:mx-auto desktop:w-full desktop:max-w-[740px]">
        {/* Illustrated Stage Preset & Resonance Bar — precision horizontal & vertical centering */}
        <div className="relative mx-auto flex h-[34px] w-[358px] max-w-[96%] items-center gap-2 pl-9 pr-11 desktop:h-[38px] desktop:w-[440px]">
          <img
            src={artUrl(ART_MANIFEST.uiKit.towerPresetBar)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
          />

          {/* Left: 1-Tap Preset Switches cleanly clear of yellow chevron */}
          <div className="relative z-10 flex shrink-0 items-center gap-1">
            {([0, 1, 2] as const).map((pIdx) => {
              const active = save.activePresetIndex === pIdx;
              return (
                <button
                  key={pIdx}
                  type="button"
                  aria-label={`Loadout Preset ${pIdx + 1}`}
                  onClick={() => controller.selectPreset(pIdx)}
                  className={`ctr-touch-expand inline-flex h-[17px] w-[20px] -skew-x-10 items-center justify-center border transition active:scale-92 ${
                    active
                      ? 'border-[#070709] bg-[#f3e600] text-[#070709] shadow-[1.5px_1.5px_0_#ff1e5a]'
                      : 'border-white/35 bg-[#121622] text-slate-300 hover:border-white'
                  }`}
                >
                  <span className="ctr-font-mono skew-x-10 text-[7.5px] leading-none font-black">
                    P{pIdx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Center-Aligned Lead Name + 3-Unit Archetype Icon Strip */}
          <button
            type="button"
            title={squadResonance.archetypeLabel}
            aria-label={`${leadDef.name} — ${squadResonance.archetypeLabel}`}
            onClick={() => controller.changeTab('units')}
            className="relative z-10 flex min-w-0 flex-1 items-center justify-center gap-1.5 transition hover:brightness-125"
          >
            <span className="ns-font-comic -translate-y-[0.5px] truncate text-[9.5px] leading-none font-black text-white italic uppercase desktop:text-[11px]">
              {leadDef.name}
            </span>
            <span className="flex shrink-0 items-center gap-0.5">
              {save.teamIds.map((cid, idx) => {
                const arch = getChibiById(cid).archetype;
                return (
                  <img
                    key={`${idx}-${cid}`}
                    src={artUrl(ART_MANIFEST.stats[arch])}
                    alt={arch}
                    className="h-3 w-3 object-contain drop-shadow-[0_1px_2px_#000]"
                  />
                );
              })}
            </span>
          </button>
        </div>

        {/* Centered RESUME CTA directly underneath the Chibi Name Bar when an active run exists */}
        {savedRun && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={controller.continueRun}
              className="armory-tab-btn ctr-touch-expand h-[26px] !border-[#070709] !bg-[#00e5ff] px-3.5 !shadow-[3px_3px_0_#ff1e5a] hover:brightness-110"
            >
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#070709]" />
                <span className="ns-font-comic whitespace-nowrap text-[10px] leading-none font-black tracking-wider text-[#070709] italic uppercase">
                  {tr(lang, 'RESUME RUN', 'LANJUT RUN')}
                </span>
                <span className="ctr-font-mono inline-flex h-[15px] items-center justify-center bg-[#070709] px-1.5 text-[7.5px] leading-none font-black text-[#f3e600]">
                  <span className="leading-none">B{savedRun.floor}F</span>
                </span>
              </span>
            </button>
          </div>
        )}

        {/* Symmetrical V-Wing Launch Row: Left Ticket pointing UP-LEFT (\) | Right DEPLOY pointing UP-RIGHT (/) */}
        <div className="relative flex items-end justify-between gap-1.5 px-1 pb-1">
          {/* Left: Horizontally Mirrored Neo-Shibuya Mission Ticket (\) forming V-Wing symmetry with DEPLOY (/) */}
          <button
            type="button"
            aria-label={
              save.bestFloor > 0
                ? `Tower Progress Best Floor B${save.bestFloor}F — open Loadout & Checkpoints`
                : 'Tower Progress Start Floor B1F — open Loadout & Checkpoints'
            }
            onClick={() => controller.openNewRunModal(true, 'pacts')}
            className="group relative flex h-[88px] w-[170px] shrink-0 items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-95 desktop:h-[102px] desktop:w-[200px]"
          >
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerMissionTicket)}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.92)]"
            />
            <div
              className="pointer-events-none relative z-10 flex flex-col items-start pr-5 pl-2 pt-0.5 text-left"
              style={{ transform: 'rotate(6.8deg)' }}
            >
              <span className="ctr-font-mono flex items-center gap-1 text-[7px] leading-none font-black tracking-[0.12em] text-[#00e5ff] uppercase desktop:text-[8px]">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    savedRun ? 'animate-pulse bg-[#00e5ff]' : 'bg-[#f3e600]'
                  }`}
                />
                {savedRun ? `RUN B${savedRun.floor}F` : activeDiff === 'nightmare' ? 'NIGHTMARE' : 'TOWER'}
              </span>
              <span className="ns-font-comic ns-text-stroke-sm mt-0.5 text-[18px] leading-none font-black tracking-wide text-white italic uppercase desktop:text-[21px]">
                {save.bestFloor > 0 ? (
                  <>
                    BEST <span className="text-[#f3e600]">B{save.bestFloor}F</span>
                  </>
                ) : (
                  <>
                    FLOOR <span className="text-[#f3e600]">B1F</span>
                  </>
                )}
              </span>
              <span className="ctr-font-mono mt-1 text-[6.5px] leading-none font-extrabold tracking-wider text-slate-200 uppercase desktop:text-[7.5px]">
                {activePacts.length > 0
                  ? `+${pactLootBonus}% LOOT ›`
                  : nmUnlocked
                    ? `NM B${save.nightmareBestFloor ?? 0}F ›`
                    : 'PACTS ›'}
              </span>
            </div>
          </button>

          {/* Right: Iconic DEPLOY Launch Button */}
          <div className="relative flex min-w-0 flex-1 flex-col items-end justify-end">

            <button
              type="button"
              onClick={() => controller.openNewRunModal(true, 'roster')}
              className="ns-deploy-btn group relative flex h-[86px] w-[174px] shrink-0 overflow-visible desktop:h-[100px] desktop:w-[204px]"
            >
              {/* Main Red-Halftone + Hazard-Top + Burst Base Plate */}
              <img
                src={artUrl(ART_MANIFEST.uiKit.btnDeployBase)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)]"
              />

              {/* Bottom Hazard Stripe Trim parallel to button bottom edge (-5.0deg) */}
              <img
                src={artUrl(ART_MANIFEST.uiKit.accentHazardStripe)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute right-[9%] bottom-[1px] z-10 h-[9px] w-[66%] object-fill drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                style={{ transform: 'rotate(-5deg)' }}
              />

              {/* Protruding Sword on Left */}
              <img
                src={artUrl(ART_MANIFEST.uiKit.iconDeploySword)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute -left-1.5 bottom-[5px] z-20 h-[62px] w-[62px] -rotate-[4deg] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] transition-[transform,filter] duration-150 group-hover:-translate-y-1 group-hover:brightness-110 desktop:h-[72px] desktop:w-[72px]"
              />

              {/* Lightning Accent Spark */}
              <img
                src={artUrl(ART_MANIFEST.uiKit.accentLightningYellow)}
                alt=""
                aria-hidden="true"
                className="ns-spark-pulse pointer-events-none absolute -top-1.5 right-4 z-20 h-5 w-5 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] desktop:h-6 desktop:w-6"
              />

              {/* DEPLOY Title centered in upper red halftone zone at exact -8.36deg */}
              <span
                className="ns-font-comic ns-text-stroke pointer-events-none absolute z-20 whitespace-nowrap text-[29px] leading-none tracking-[0.02em] text-white uppercase desktop:text-[34px]"
                style={{
                  left: '55.5%',
                  top: '44.5%',
                  transform: 'translate(-50%, -50%) rotate(-8.36deg)',
                }}
              >
                {tr(lang, 'DEPLOY', 'TERJUN')}
              </span>

              {/* Floor Sub-label locked dead-center on measured black bar axis */}
              <span
                className="ctr-font-display pointer-events-none absolute z-20 inline-flex h-[12px] max-w-[118px] items-center justify-center truncate whitespace-nowrap text-[7.5px] leading-none font-extrabold tracking-[0.05em] text-[#ffd426] uppercase desktop:text-[8.5px]"
                style={{
                  left: '52%',
                  top: '72.2%',
                  transform: 'translate(-50%, -50%) rotate(-8.36deg)',
                }}
              >
                {deploySubLabel}
              </span>
            </button>
          </div>
        </div>
        </div>
      </div>

      <BottomNav activeTab={lobbyUi.tab} save={save} lang={lang} onChangeTab={controller.changeTab} />
        </>
      )}

      {/* LIVE-STAGE RAID SORTIE OVERLAY (NIKKE × ZZZ × ARKNIGHTS — ZERO OPAQUE BLACK WALL!) */}
      {lobbyUi.newRunModalOpen && (
        <ModalBackdrop
          onClose={() => controller.openNewRunModal(false)}
          zClass="z-50"
          backdropClass="bg-transparent"
          paddingClass="p-0"
          ariaLabelledBy="new-run-loadout-title"
          dialogId="new-run"
          dialogClassName="nt-modal-in relative flex h-full w-full flex-col justify-between overflow-hidden text-white"
        >
          {/* Dynamic Stage Atmospheric Aura for Artifact / Pacts (Live Megatower stays visible behind!) */}
          {lobbyUi.newRunTab === 'artifact' && (
            <div aria-hidden="true" className="sortie-relic-aura pointer-events-none absolute inset-0 z-0" />
          )}
          {lobbyUi.newRunTab === 'pacts' && (
            <div aria-hidden="true" className="sortie-hazard-aura pointer-events-none absolute inset-0 z-0" />
          )}

          {/* TOP FLOATING GAME HUD (No Web Form Boxes!) */}
          <div className="sortie-stage-top-scrim relative z-20 flex shrink-0 flex-col gap-1.5 px-2 pt-2 pb-2 desktop:mx-auto desktop:w-full desktop:max-w-[720px] desktop:px-4">
            {/* Row 1: Illustrated Close/Back + Title Slash + CP | 1-Tap P1/P2/P3 Presets */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="relative flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Close New Run Loadout"
                  onClick={() => controller.openNewRunModal(false)}
                  className="ctr-touch-expand relative z-10 flex h-8 w-8 shrink-0 items-center justify-center transition-[transform,filter] duration-100 hover:-translate-y-0.5 hover:brightness-115 active:scale-90"
                >
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.loadoutBtnClose)}
                    alt="Close"
                    className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                  />
                </button>
                <div className="relative flex min-w-0 flex-col">
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.loadoutHeaderSlash)}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-2 top-1/2 h-[38px] w-[178px] -translate-y-1/2 object-fill opacity-90"
                  />
                  <h1
                    id="new-run-loadout-title"
                    className="ns-font-comic ns-text-stroke relative z-10 truncate text-[16px] leading-none tracking-[0.03em] text-white uppercase"
                  >
                    RAID SORTIE
                  </h1>
                  <span className="ctr-font-mono relative z-10 text-[7px] font-black tracking-[0.14em] text-[#f3e600] uppercase drop-shadow-[0_1px_2px_#000]">
                    SQUAD CP {formatPowerNumber(combatPower)}
                  </span>
                </div>
              </div>

              {/* Right: Slanted P1 / P2 / P3 Preset Switches */}
              <div
                role="group"
                aria-label="Squad Presets"
                className="relative z-10 flex shrink-0 items-center gap-1"
              >
                {([0, 1, 2] as const).map((pIdx) => {
                  const active = save.activePresetIndex === pIdx;
                  return (
                    <button
                      key={pIdx}
                      type="button"
                      aria-label={`Select Loadout Preset ${pIdx + 1}`}
                      aria-pressed={active}
                      onClick={() => controller.selectPreset(pIdx)}
                      className={`ctr-font-mono inline-flex h-[24px] w-[28px] -skew-x-10 items-center justify-center border-2 text-[8.5px] font-black leading-none shadow-[2px_2px_0_#050608] transition active:scale-92 ${
                        active
                          ? 'border-black bg-[#f3e600] text-[#070709]'
                          : 'border-white/70 bg-[#0b0f19]/90 text-white hover:border-[#00e5ff]'
                      }`}
                    >
                      <span className="skew-x-10">P{pIdx + 1}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="Share or Import Build Code"
                  aria-pressed={presetCodeOpen}
                  onClick={() => {
                    setPresetCodeOpen((v) => !v);
                    setPresetCodeNotice(null);
                  }}
                  className={`ctr-font-mono inline-flex h-[24px] -skew-x-10 items-center justify-center border-2 px-1.5 text-[7.5px] font-black leading-none shadow-[2px_2px_0_#050608] transition active:scale-92 ${
                    presetCodeOpen
                      ? 'border-black bg-[#00e5ff] text-[#070709]'
                      : 'border-white/70 bg-[#0b0f19]/90 text-[#00e5ff] hover:border-[#00e5ff]'
                  }`}
                >
                  <span className="skew-x-10">CODE</span>
                </button>
              </div>
            </div>

            {presetCodeOpen && (
              <div className="mb-1.5 flex flex-col gap-1 border-2 border-[#00e5ff]/70 bg-[#070b14]/95 p-1.5 shadow-[2px_2px_0_#050608]">
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={presetCodeInput}
                    onChange={(e) => setPresetCodeInput(e.target.value)}
                    placeholder="Paste CTR1:... build code"
                    aria-label="Build Preset Code"
                    className="ctr-font-mono h-6 min-w-0 flex-1 border border-white/30 bg-black/80 px-1.5 text-[8px] text-white placeholder:text-slate-400 focus:border-[#00e5ff] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const code = controller.exportActivePresetCode();
                      setPresetCodeInput(code);
                      navigator.clipboard?.writeText(code).catch(() => {});
                      setPresetCodeNotice(`Copied P${save.activePresetIndex + 1} build code!`);
                    }}
                    className="ctr-font-mono h-6 shrink-0 border border-[#f3e600] bg-[#f3e600] px-2 text-[7.5px] font-black text-black uppercase active:scale-95"
                  >
                    COPY
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = controller.importPresetCode(presetCodeInput);
                      setPresetCodeNotice(res.message);
                    }}
                    className="ctr-font-mono h-6 shrink-0 border border-[#00e5ff] bg-[#00e5ff] px-2 text-[7.5px] font-black text-black uppercase active:scale-95"
                  >
                    LOAD
                  </button>
                </div>
                {presetCodeNotice && (
                  <div className="ctr-font-mono text-[7.5px] font-bold text-[#f3e600]">{presetCodeNotice}</div>
                )}
              </div>
            )}

            {/* Row 2: Illustrated Difficulty Plates (NORMAL / NIGHTMARE) + Live Threat Status Pill */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={activeDiff === 'normal'}
                onClick={() => controller.selectDifficulty('normal')}
                className={`relative flex h-[28px] flex-1 items-center justify-center gap-1 px-2 transition active:scale-95 ${
                  activeDiff === 'normal'
                    ? 'brightness-110 drop-shadow-[0_0_8px_rgba(0,229,255,0.6)]'
                    : 'opacity-50 grayscale-[35%] hover:opacity-85'
                }`}
              >
                <img
                  src={artUrl(ART_MANIFEST.uiKit.loadoutDiffNormal)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                />
                <span className="ns-font-comic relative z-10 text-[10px] leading-none text-white uppercase">
                  NORMAL
                </span>
                <span className="ctr-font-mono relative z-10 text-[7.5px] font-black leading-none text-[#00e5ff]">
                  B{save.bestFloor}F
                </span>
              </button>

              <button
                type="button"
                disabled={!nmUnlocked}
                aria-pressed={activeDiff === 'nightmare'}
                aria-label={
                  nmUnlocked
                    ? '5.5× HP · 1.9× ATK · Uncapped Gear · 2× Loot'
                    : 'Clear B120F to unlock Nightmare'
                }
                onClick={() => controller.selectDifficulty('nightmare')}
                className={`relative flex h-[28px] flex-1 items-center justify-center gap-1 px-2 transition active:scale-95 ${
                  !nmUnlocked
                    ? 'opacity-45 grayscale-[45%]'
                    : activeDiff === 'nightmare'
                      ? 'brightness-115 drop-shadow-[0_0_9px_rgba(255,30,90,0.7)]'
                      : 'opacity-65 hover:opacity-95'
                }`}
              >
                <img
                  src={artUrl(ART_MANIFEST.uiKit.loadoutDiffNightmare)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                />
                <span className="ns-font-comic relative z-10 text-[9.5px] leading-none text-[#ff4d7d] uppercase">
                  NIGHTMARE
                </span>
                <span className="ctr-font-mono relative z-10 text-[7.5px] font-black leading-none text-rose-100">
                  {nmUnlocked
                    ? (save.nightmareBestFloor ?? 0) > 0
                      ? `B${save.nightmareBestFloor}F`
                      : '2×'
                    : 'B120F'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => controller.setNewRunTab('pacts')}
                className="inline-flex h-[26px] shrink-0 -skew-x-10 items-center gap-1 border-2 border-white/80 bg-[#0b0f18]/90 px-2 shadow-[2px_2px_0_#050608] transition hover:border-[#f3e600] active:scale-95"
              >
                <span
                  className="ctr-font-mono skew-x-10 text-[7.5px] font-black uppercase"
                  style={{ color: activePacts.length > 0 ? threatRank.colorHex : '#cbd5e1' }}
                >
                  {activePacts.length > 0 ? threatRank.label : 'SAFE'}
                </span>
                <span className="ctr-font-mono skew-x-10 text-[7.5px] font-black text-[#f3e600]">
                  {activePacts.length > 0 ? `+${pactLootBonus}%` : '0/8'}
                </span>
              </button>
            </div>
          </div>

          {/* UPPER LIVE STAGE AREA (~45% height — Megatower Rooftop + 3 Chibis / Hologram / Threat Radar!) */}
          <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-end desktop:mx-auto desktop:w-full desktop:max-w-[440px]">
            {/* LEFT FLOATING ILLUSTRATED TOWER FLOOR ELEVATOR RAIL (sortie-floor-rail.webp) */}
            <div
              role="group"
              aria-label="Tower Drop Floor Selector"
              className="pointer-events-auto absolute top-[41%] left-1 z-30 h-[204px] w-[68px] -translate-y-1/2"
            >
              <img
                src={artUrl(ART_MANIFEST.uiKit.sortieFloorRail)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_10px_rgba(0,0,0,0.92)]"
              />
              {/* 4 Floor Slots Top->Bottom: B100, B50, B10, B1 — pixel-locked inside each metallic cavity (x: 35.5%..78.5%) */}
              {[...CHECKPOINT_FLOORS].reverse().map((cp, idx) => {
                const unlocked = cp === 1 || activeDiffBestFloor >= cp;
                const selected = activeCp === cp;
                const bounds = FLOOR_RAIL_SLOT_BOUNDS[idx];
                return (
                  <button
                    key={cp}
                    type="button"
                    disabled={!unlocked}
                    aria-pressed={selected}
                    aria-label={
                      unlocked
                        ? `Start ${activeDiff === 'nightmare' ? 'Nightmare' : 'Normal'} Tower at B${cp}F`
                        : `Reach ${activeDiff === 'nightmare' ? 'Nightmare ' : ''}B${cp}F to unlock checkpoint`
                    }
                    onClick={() => controller.selectCheckpoint(cp)}
                    style={{ top: bounds.top, height: bounds.height }}
                    className={`ctr-font-mono absolute right-[21.5%] left-[35.5%] flex flex-col items-center justify-center rounded-[2px] text-[8.5px] font-black leading-none tracking-tight transition active:scale-92 ${
                      selected
                        ? activeDiff === 'nightmare'
                          ? 'bg-[#ff1e5a] text-white shadow-[0_0_8px_rgba(255,30,90,0.85)]'
                          : 'bg-[#f3e600] text-[#070709] shadow-[0_0_8px_rgba(243,230,0,0.8)]'
                        : unlocked
                          ? 'border border-[#00e5ff]/35 bg-[#122036]/85 text-slate-100 hover:border-[#00e5ff]/80 hover:bg-[#1a2d4c]'
                          : 'cursor-not-allowed bg-transparent text-slate-500/85'
                    }`}
                  >
                    <span>B{cp}</span>
                    {!unlocked && <span className="mt-0.5 text-[6px] opacity-85">🔒</span>}
                  </button>
                );
              })}
            </div>

            {/* DYNAMIC STAGE SHOWCASE */}
            {lobbyUi.newRunTab === 'roster' ? (
              <div className="relative flex min-h-0 flex-1 flex-col justify-end">
                {/* 3 Direct Interactive Live-Stage Chibi Tap Hitboxes — Badges strictly ABOVE tallest Chibi heads/halos */}
                <div className="mt-auto ml-[70px] mr-1 grid h-[206px] shrink-0 grid-cols-[1fr_1.18fr_1fr] items-end gap-0.5 px-0.5">
                  {([1, 0, 2] as const).map((slotIdx) => {
                    const cid = save.teamIds[slotIdx];
                    const cDef = getChibiById(cid);
                    const isTarget = lobbyUi.selectedSlot === slotIdx;
                    const isLead = slotIdx === 0;
                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        aria-pressed={isTarget}
                        aria-label={`Select Slot ${slotIdx + 1} (${isLead ? 'Lead' : 'Sub'}): ${cDef.name}`}
                        onClick={() => controller.selectSlot(slotIdx)}
                        className={`group relative flex h-full w-full flex-col items-center justify-between pb-0.5 focus-visible:outline-2 focus-visible:outline-[#f3e600] ${
                          isLead ? 'pt-0' : 'pt-5'
                        }`}
                      >
                        {/* Floating Slot Tag & Bouncing Yellow Target Pointer cleanly above Head/Halo */}
                        <div className="relative flex flex-col items-center">
                          {isTarget && (
                            <span className="sortie-target-arrow ns-font-comic ns-text-stroke-sm pointer-events-none absolute -top-3.5 left-1/2 whitespace-nowrap text-[9px] font-black text-[#f3e600] uppercase">
                              ▼ SWAP
                            </span>
                          )}
                          <span
                            className={`ctr-font-mono -skew-x-10 border px-1.5 py-[2px] text-[7px] font-black leading-none uppercase shadow-[2px_2px_0_#050608] transition ${
                              isTarget
                                ? 'border-black bg-[#f3e600] text-[#070709] scale-105'
                                : isLead
                                  ? 'border-[#f3e600]/80 bg-[#090c14]/90 text-[#f3e600]'
                                  : 'border-white/60 bg-[#090c14]/88 text-white'
                            }`}
                          >
                            <span className="inline-block skew-x-10">
                              {isLead ? '01 LEAD' : `0${slotIdx + 1} SUB`}
                            </span>
                          </span>
                        </div>

                        {/* Floating Nameplate Chip cleanly seated beneath Stage Front */}
                        <span
                          className={`max-w-[96%] truncate border px-1.5 py-[1px] text-[7.2px] font-extrabold leading-tight shadow-[1.5px_1.5px_0_#000] ${
                            isTarget
                              ? 'border-[#f3e600] bg-[#0a0c12]/95 text-[#f3e600]'
                              : 'border-white/35 bg-[#080a10]/88 text-white'
                          }`}
                        >
                          {cDef.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Full-Width Centered Lead Passive & Resonance Ribbon (clean separation above Deck Tabs!) */}
                <div className="relative mx-2 mt-1.5 mb-2">
                  <button
                    type="button"
                    aria-expanded={leadPassiveExpanded}
                    onClick={() => setLeadPassiveExpanded((v) => !v)}
                    className="flex w-full items-center justify-between gap-1.5 border border-white/60 bg-[#090c16]/94 px-2.5 py-1 text-left shadow-[2.5px_2.5px_0_#050608] transition hover:border-[#f3e600]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="ctr-font-mono shrink-0 bg-[#f3e600] px-1 py-[1px] text-[7px] font-black leading-none text-[#070709] uppercase">
                        LEAD
                      </span>
                      <span className="truncate text-[8.5px] font-extrabold text-white">
                        {leadPassive.name}
                      </span>
                      {leadInherited && (
                        <span className="ctr-font-mono shrink-0 text-[7px] font-bold text-violet-300">
                          +{leadInherited.name}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="ctr-font-mono text-[7.5px] leading-none font-black text-[#00e5ff] uppercase">
                        {squadResonance.archetypeLabel}
                      </span>
                      <span className="ctr-font-mono text-[7.5px] font-bold text-slate-300">
                        {leadPassiveExpanded ? '▲' : '▼'}
                      </span>
                    </div>
                  </button>

                  {leadPassiveExpanded && (
                    <div className="jm-pop-in absolute inset-x-0 bottom-full z-40 mb-1.5 space-y-1 border-2 border-[#f3e600] bg-[#0a0d16]/96 p-2 text-[8.5px] leading-snug text-slate-200 shadow-[4px_4px_0_#050608]">
                      <div>
                        <b className="text-[#f3e600]">{leadPassive.name}:</b> {leadPassive.description}
                        {leadInherited ? ` · Inherit: ${leadInherited.description}` : ''}
                      </div>
                      <div className="ctr-font-mono border-t border-white/15 pt-1 text-[7.8px] text-[#00e5ff]">
                        <b>{squadResonance.archetypeLabel}:</b> {squadResonance.archetypeDesc}
                        {squadResonance.traitResonance
                          ? ` · ${squadResonance.traitResonance.label}: ${squadResonance.traitResonance.desc}`
                          : ''}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : lobbyUi.newRunTab === 'artifact' ? (
              /* LIVE STAGE ARTIFACT SHOWCASE */
              <div className="relative ml-[66px] mr-2 flex min-h-0 flex-1 flex-col items-center justify-center gap-2 pb-2">
                <div className="relative flex h-[74px] w-[140px] shrink-0 items-center justify-center">
                  <div className="sortie-holo-float flex h-[60px] w-[60px] items-center justify-center">
                    {equippedArtifact ? (
                      <RelicIcon
                        relicId={equippedArtifact.id}
                        className="h-[58px] w-[58px] object-contain drop-shadow-[0_0_14px_rgba(0,229,255,0.85)]"
                      />
                    ) : (
                      <img
                        src={artUrl(ART_MANIFEST.relicDefault)}
                        alt=""
                        className="h-[52px] w-[52px] object-contain opacity-75 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
                      />
                    )}
                  </div>
                </div>

                {/* Artifact Stage Label + Fixed-Height Description (zero bounce when switching artifacts!) */}
                <div className="flex flex-col items-center text-center">
                  <span className="ns-font-comic ns-text-stroke-sm text-[14px] leading-none tracking-wide text-white uppercase">
                    {equippedArtifact ? equippedArtifact.name : 'NO ARTIFACT EQUIPPED'}
                  </span>
                  <span className="mt-1 flex h-[34px] max-w-[260px] items-center justify-center overflow-hidden text-[8.5px] leading-snug text-cyan-100/90 drop-shadow-[0_1px_3px_#000]">
                    <span className="line-clamp-3">
                      {equippedArtifact
                        ? equippedArtifact.description
                        : `B10F+ Bosses drop Shards · ${forgeCost} → 1 Relic`}
                    </span>
                  </span>
                </div>

                {/* Floating Shard Forge CTA right on Stage */}
                <div className="mt-0.5 flex items-center gap-2">
                  <div className="ctr-font-mono flex items-center gap-1.5 border border-[#f3e600]/80 bg-[#0b0e18]/90 px-2 py-1 text-[8.5px] font-black text-[#f3e600] shadow-[2px_2px_0_#000]">
                    <span>SHARDS</span>
                    <span className="bg-[#f3e600] px-1 text-[#070709]">{save.artifactShards}</span>
                  </div>
                  <button
                    type="button"
                    disabled={!canForge}
                    onClick={controller.forgeArtifact}
                    className={`relative flex h-[30px] items-center justify-center px-3.5 transition active:scale-95 ${
                      canForge
                        ? 'drop-shadow-[0_0_10px_rgba(243,230,0,0.7)] hover:brightness-110'
                        : 'opacity-45 grayscale-[30%]'
                    }`}
                  >
                    <img
                      src={artUrl(ART_MANIFEST.uiKit.loadoutPillActive)}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                    />
                    <span className="ctr-font-mono relative z-10 text-[8.5px] font-black text-[#070709] uppercase">
                      {allArtifactsUnlocked ? 'ALL MAX' : `FORGE (${forgeCost})`}
                    </span>
                  </button>
                </div>

                {lobbyUi.lastForgedArtifactId && (() => {
                  const forged = getRelicById(lobbyUi.lastForgedArtifactId);
                  return (
                    <div className="jm-pop-in flex items-center gap-2 border-2 border-[#f3e600] bg-[#1a1506]/95 px-2.5 py-1 shadow-[3px_3px_0_#000]">
                      <RelicIcon relicId={forged.id} className="h-5 w-5 shrink-0 object-contain" />
                      <span className="ctr-font-mono text-[8px] font-black text-[#f3e600] uppercase">
                        FORGED: {forged.name}
                      </span>
                    </div>
                  );
                })()}
              </div>
            ) : (
              /* LIVE STAGE ARKNIGHTS CC HAZARD THREAT RADAR SHOWCASE */
              <div className="relative ml-[66px] mr-2 flex min-h-0 flex-1 flex-col items-center justify-center gap-2 pb-2">
                <div className="flex flex-col items-center">
                  <span
                    className="ctr-font-mono -skew-x-12 border-2 border-black px-3 py-0.5 text-[10px] font-black tracking-[0.16em] text-[#070709] uppercase shadow-[3px_3px_0_#000]"
                    style={{ backgroundColor: threatRank.colorHex }}
                  >
                    <span className="inline-block skew-x-12">
                      THREAT · {threatRank.label}
                    </span>
                  </span>

                  <div className="ns-font-comic ns-text-stroke mt-1.5 text-[28px] leading-none text-[#f3e600] italic">
                    +{pactLootBonus}% LOOT
                  </div>

                  <div className="ctr-font-mono mt-0.5 flex items-center gap-1.5 text-[8px] font-black tracking-wider text-white uppercase drop-shadow-[0_1px_3px_#000]">
                    <span className="flex items-center gap-1">
                      <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} alt="Gold" className="h-3 w-3 object-contain" />
                      <img src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)} alt="Gems" className="h-3 w-3 object-contain" />
                      <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} alt="Essence" className="h-3 w-3 object-contain" />
                    </span>
                    {pactLootBonus >= 50 && (
                      <span className="bg-[#ff1e5a] px-1.5 py-[1px] text-white">+1 MAT</span>
                    )}
                    {pactLootBonus >= MAX_PACT_LOOT_BONUS_PCT && (
                      <span className="bg-[#f3e600] px-1 text-[#070709]">CAP</span>
                    )}
                  </div>
                </div>

                {/* 8-Segment Plasma Threat Heat Meter floating over Megatower */}
                <div className="flex w-full max-w-[264px] flex-col gap-1.5 px-2">
                  <div
                    aria-label={`Threat level ${activePacts.length} of ${TOWER_PACT_CATALOG.length}`}
                    className="grid grid-cols-8 gap-1"
                  >
                    {Array.from({ length: TOWER_PACT_CATALOG.length }).map((_, segIdx) => {
                      const lit = segIdx < activePacts.length;
                      const segColor =
                        segIdx >= 5
                          ? '#ff1e5a'
                          : segIdx >= 3
                            ? '#ff9500'
                            : '#f3e600';
                      return (
                        <div
                          key={segIdx}
                          className="h-[10px] -skew-x-12 border border-black transition-colors duration-150"
                          style={{
                            backgroundColor: lit ? segColor : 'rgba(10,14,24,0.78)',
                            boxShadow: lit ? `0 0 10px ${segColor}` : 'inset 0 0 0 1px rgba(255,255,255,0.2)',
                          }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="ctr-font-mono text-[8px] font-black text-slate-200 uppercase drop-shadow-[0_1px_2px_#000]">
                        PACTS {activePacts.length}/{TOWER_PACT_CATALOG.length}
                      </span>
                      <button
                        type="button"
                        aria-expanded={showPactDetails}
                        aria-label="Toggle Pact Descriptions"
                        onClick={() => setShowPactDetails((v) => !v)}
                        className={`ctr-font-mono inline-flex h-[16px] w-[17px] items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                          showPactDetails
                            ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                            : 'border-white/45 bg-[#090c14]/90 text-[#00e5ff] hover:border-[#00e5ff]'
                        }`}
                      >
                        i
                      </button>
                    </div>
                    {activePacts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => controller.clearPacts()}
                        className="ctr-font-mono border border-rose-400 bg-[#2a0a16]/95 px-2 py-0.5 text-[7.5px] font-black text-rose-200 uppercase shadow-[2px_2px_0_#000] transition hover:bg-rose-500/35 active:scale-95"
                      >
                        RESET ALL
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* LOWER HALF: COMPACT ILLUSTRATED ARMORED CONSOLE DECK (sortie-deck-frame.webp) */}
          <div className="relative z-20 flex h-[48%] min-h-[322px] max-h-[416px] shrink-0 flex-col px-1 pb-1 desktop:mx-auto desktop:w-full desktop:max-w-[780px] desktop:px-4 desktop:pb-2">
            {/* Overlapping 3 Illustrated Comic Tabs protruding above the Console Deck */}
            <div
              role="tablist"
              aria-label="Loadout Sections"
              className="relative z-30 -mb-[12px] grid shrink-0 grid-cols-3 gap-1.5 px-3"
            >
              <button
                type="button"
                role="tab"
                aria-selected={lobbyUi.newRunTab === 'roster'}
                onClick={() => controller.setNewRunTab('roster')}
                className="relative flex h-[34px] items-center justify-center transition-transform duration-100 hover:brightness-110 active:scale-[0.97]"
              >
                <img
                  src={artUrl(
                    lobbyUi.newRunTab === 'roster'
                      ? ART_MANIFEST.uiKit.loadoutTabActive
                      : ART_MANIFEST.uiKit.loadoutTabInactive,
                  )}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
                />
                <span
                  className={`ns-font-comic relative z-10 text-[10.5px] leading-none tracking-[0.03em] uppercase min-[390px]:text-[11.5px] ${
                    lobbyUi.newRunTab === 'roster' ? 'text-[#09090d]' : 'text-white'
                  }`}
                >
                  SQUAD
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={lobbyUi.newRunTab === 'artifact'}
                onClick={() => controller.setNewRunTab('artifact')}
                className="relative flex h-[34px] items-center justify-center gap-1 transition-transform duration-100 hover:brightness-110 active:scale-[0.97]"
              >
                <img
                  src={artUrl(
                    lobbyUi.newRunTab === 'artifact'
                      ? ART_MANIFEST.uiKit.loadoutTabActive
                      : ART_MANIFEST.uiKit.loadoutTabInactive,
                  )}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
                />
                <span
                  className={`ns-font-comic relative z-10 text-[10.5px] leading-none tracking-[0.03em] uppercase min-[390px]:text-[11.5px] ${
                    lobbyUi.newRunTab === 'artifact' ? 'text-[#09090d]' : 'text-white'
                  }`}
                >
                  ARTIFACT
                </span>
                {canForge && lobbyUi.newRunTab !== 'artifact' && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-1.5 z-20 h-2 w-2 rounded-full border border-black bg-[#ff1e5a] shadow-[0_0_6px_#ff1e5a]"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={lobbyUi.newRunTab === 'pacts'}
                onClick={() => controller.setNewRunTab('pacts')}
                className="relative flex h-[34px] items-center justify-center gap-1 transition-transform duration-100 hover:brightness-110 active:scale-[0.97]"
              >
                <img
                  src={artUrl(
                    lobbyUi.newRunTab === 'pacts'
                      ? ART_MANIFEST.uiKit.loadoutTabActive
                      : ART_MANIFEST.uiKit.loadoutTabInactive,
                  )}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
                />
                <span
                  className={`ns-font-comic relative z-10 text-[10.5px] leading-none tracking-[0.03em] uppercase min-[390px]:text-[11.5px] ${
                    lobbyUi.newRunTab === 'pacts'
                      ? 'text-[#09090d]'
                      : activePacts.length > 0
                        ? 'text-[#ffd426]'
                        : 'text-white'
                  }`}
                >
                  {activePacts.length > 0 ? `PACTS +${pactLootBonus}%` : 'PACTS'}
                </span>
              </button>
            </div>

            {/* 9-Sliced Illustrated Armored Console Frame (sortie-deck-frame.webp) */}
            <div className="relative flex min-h-0 flex-1 flex-col px-4 pt-[26px] pb-2.5">
              <div
                aria-hidden="true"
                className="sortie-deck-9slice pointer-events-none absolute inset-0"
                style={{
                  borderImageSource: `url("${artUrl(ART_MANIFEST.uiKit.sortieDeckFrame)}")`,
                }}
              />

              {/* Sub-Tab Illustrated Workspace */}
              <div
                key={lobbyUi.newRunTab}
                className="ns-subtab-enter relative z-10 flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden"
              >
                {lobbyUi.newRunTab === 'roster' ? (
                  <>
                    {/* Compact Stat Filter Strip + Count cleanly inset inside angled deck shoulders */}
                    <div className="flex shrink-0 items-center justify-between gap-1.5 px-2">
                      <div className="grid flex-1 grid-cols-5 gap-1">
                        {LOADOUT_STAT_FILTERS.map((f) => {
                          const active = statFilter === f;
                          return (
                            <button
                              key={f}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setStatFilter(f)}
                              className={`ctr-font-mono inline-flex h-[22px] -skew-x-10 items-center justify-center gap-0.5 border text-[7.5px] font-black leading-none transition active:scale-95 ${
                                active
                                  ? 'border-black bg-[#f3e600] text-[#070709] shadow-[1.5px_1.5px_0_#000]'
                                  : 'border-white/30 bg-[#101624]/90 text-slate-200 hover:border-white/70'
                              }`}
                            >
                              {f !== 'ALL' && (
                                <img
                                  src={artUrl(ART_MANIFEST.stats[f])}
                                  className={`h-2.5 w-2.5 shrink-0 skew-x-10 object-contain ${active ? 'brightness-0' : ''}`}
                                  alt=""
                                />
                              )}
                              <span className="skew-x-10">{f}</span>
                            </button>
                          );
                        })}
                      </div>
                      <span className="ctr-font-mono shrink-0 border border-[#00e5ff]/45 bg-[#091522] px-1.5 py-[3px] text-[7px] font-black leading-none text-[#00e5ff]">
                        {filteredRosterIds.length}/{ownedIds.length}
                      </span>
                    </div>

                    {/* 4-Column Mobile / 5-Column Desktop Illustrated Comic Roster Cards */}
                    <div className="ctr-scroll-region grid min-h-0 flex-1 auto-rows-max content-start grid-cols-4 gap-1.5 overflow-y-auto pr-0.5 desktop:grid-cols-5 desktop:gap-2">
                      {filteredRosterIds.length > 0 ? (
                        filteredRosterIds.map((id) => {
                          const cDef = getChibiById(id);
                          const theme = getChibiCardTheme(cDef.rarity, cDef.trait);
                          const slotIdx = save.teamIds.indexOf(id);
                          const inTeam = slotIdx !== -1;
                          const inActiveTarget = slotIdx === lobbyUi.selectedSlot;
                          const starColor =
                            cDef.rarity >= 7
                              ? 'text-[#ffd426]'
                              : cDef.rarity === 6
                                ? 'text-[#ff3b6b]'
                                : 'text-amber-300';

                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => controller.equipChibi(lobbyUi.selectedSlot, id)}
                              className={`relative flex aspect-[195/225] w-full flex-col justify-between overflow-hidden text-left transition-transform duration-100 active:scale-95 ${
                                inActiveTarget
                                  ? 'drop-shadow-[0_0_7px_rgba(243,230,0,0.72)]'
                                  : 'hover:brightness-110'
                              }`}
                            >
                              <img
                                src={artUrl(
                                  inActiveTarget
                                    ? ART_MANIFEST.uiKit.loadoutRosterCardActive
                                    : ART_MANIFEST.uiKit.loadoutRosterCard,
                                )}
                                alt=""
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                              />
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-x-[6%] top-[5.5%] bottom-[17.5%] z-[5] ${theme.foilClass}`}
                                style={{ background: theme.innerBg }}
                              />

                              <div className="pointer-events-none relative z-10 flex w-full items-center justify-between px-[8%] pt-[7%]">
                                <div className="flex items-center gap-0.5">
                                  <img
                                    src={artUrl(ART_MANIFEST.stats[cDef.archetype])}
                                    className="h-3 w-3 object-contain drop-shadow-[0_1px_2px_#000]"
                                    alt={cDef.archetype}
                                  />
                                  {inTeam && (
                                    <span
                                      className={`ctr-font-mono -skew-x-8 px-1 py-[1px] text-[6.8px] font-black leading-none shadow-[1px_1px_0_#000] ${
                                        inActiveTarget
                                          ? 'bg-[#f3e600] text-[#070709]'
                                          : 'bg-emerald-400 text-[#04140c]'
                                      }`}
                                    >
                                      #{slotIdx + 1}
                                    </span>
                                  )}
                                </div>
                                {theme.signatureBadge ? (
                                  <span
                                    className="ctr-font-mono border px-0.5 py-[1px] text-[6px] leading-none font-black uppercase shadow-[1px_1px_0_#000]"
                                    style={{
                                      background: theme.signatureBadge.bg,
                                      color: theme.signatureBadge.text,
                                      borderColor: theme.signatureBadge.border,
                                    }}
                                  >
                                    ★{cDef.rarity}
                                  </span>
                                ) : (
                                  <span
                                    className={`ctr-font-mono text-[7.5px] font-black leading-none drop-shadow-[0_1px_2px_#000] ${starColor}`}
                                  >
                                    ★{cDef.rarity}
                                  </span>
                                )}
                              </div>

                              <div className="pointer-events-none absolute inset-x-[10%] top-[20%] bottom-[19%] z-10 flex items-center justify-center">
                                <img
                                  src={chibiIdleUrl(id)}
                                  className="h-full w-full object-contain drop-shadow-[0_3px_4px_rgba(0,0,0,0.92)]"
                                  alt=""
                                />
                              </div>

                              <div className="pointer-events-none absolute inset-x-[5%] top-[82.6%] bottom-[6.5%] z-10 flex items-center justify-center px-1">
                                <span
                                  className={`line-clamp-1 text-center text-[7px] font-extrabold leading-none ${
                                    inActiveTarget ? 'text-[#f3e600]' : 'text-white'
                                  }`}
                                >
                                  {cDef.name}
                                </span>
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="ctr-font-mono col-span-4 py-6 text-center text-[9px] text-slate-400">
                          NO OWNED {statFilter} AGENTS
                        </div>
                      )}
                    </div>
                  </>
                ) : lobbyUi.newRunTab === 'artifact' ? (
                  <>
                    {/* Vault Header Strip cleanly inset inside angled deck shoulders */}
                    <div className="flex shrink-0 items-center justify-between gap-2 px-2.5">
                      <span className="ctr-font-mono text-[8px] font-black tracking-wider text-[#00e5ff] uppercase">
                        RELIC VAULT ({save.unlockedArtifactIds.length}/{RELIC_CATALOG.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => controller.equipArtifact(null)}
                        className={`ctr-font-mono -skew-x-10 border px-2 py-[2px] text-[7.2px] font-black uppercase transition active:scale-95 ${
                          save.equippedArtifactId === null
                            ? 'border-black bg-[#f3e600] text-[#070709]'
                            : 'border-white/35 bg-[#121826] text-slate-200 hover:border-white/75'
                        }`}
                      >
                        <span className="inline-block skew-x-10">
                          {save.equippedArtifactId === null ? 'NONE ACTIVE' : 'UNEQUIP'}
                        </span>
                      </button>
                    </div>

                    {/* 2-Column Illustrated Relic Chips (sortie-pact-chip.webp) */}
                    <div className="ctr-scroll-region grid min-h-0 flex-1 auto-rows-max content-start grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                      {save.unlockedArtifactIds.length > 0 ? (
                        save.unlockedArtifactIds.map((rid) => {
                          const r = getRelicById(rid);
                          const isEq = save.equippedArtifactId === rid;
                          const rCls = rarityTileClasses(r.rarity);
                          return (
                            <button
                              key={rid}
                              type="button"
                              onClick={() => controller.equipArtifact(rid)}
                              className={`relative flex min-h-[88px] flex-col justify-between gap-1 pt-[12px] pr-[12px] pb-[12px] pl-[22px] text-left transition active:scale-[0.97] ${
                                isEq ? 'sortie-chip-active-cyan' : 'opacity-92 hover:brightness-110'
                              }`}
                            >
                              <img
                                src={artUrl(ART_MANIFEST.uiKit.sortiePactChip)}
                                alt=""
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                              />
                              {isEq && (
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-y-[10%] right-[5.5%] left-[10%] z-[2] bg-[#00e5ff]/12"
                                  style={{
                                    clipPath: 'polygon(0 0, 88% 0, 100% 24%, 100% 100%, 0 100%)',
                                  }}
                                />
                              )}
                              <div className="relative z-10 flex items-center gap-1.5 pr-[12px]">
                                <div
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center border ${rCls.border} bg-black/75`}
                                >
                                  <RelicIcon relicId={rid} className="h-5 w-5 object-contain" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className={`ctr-font-mono text-[6.8px] font-black leading-none ${rCls.star}`}>
                                      {'★'.repeat(r.rarity)}
                                    </span>
                                    {isEq && (
                                      <span className="ctr-font-mono bg-[#00e5ff] px-1 py-[1px] text-[6px] font-black leading-none text-[#070709] uppercase">
                                        ACTIVE
                                      </span>
                                    )}
                                  </div>
                                  <div className="ctr-font-display mt-0.5 truncate text-[8.2px] font-black leading-tight text-white uppercase">
                                    {r.name}
                                  </div>
                                </div>
                              </div>
                              <div className="relative z-10 mt-0.5">
                                <RelicEffectPill relic={r} />
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="col-span-2 flex flex-col items-center justify-center py-8 text-center">
                          <div className="ctr-font-mono text-[9.5px] font-black text-slate-200 uppercase">
                            VAULT EMPTY
                          </div>
                          <div className="mt-1 max-w-[240px] text-[8.5px] leading-snug text-slate-400">
                            Defeat B10F+ Bosses for Shards.
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  /* 2-Column Illustrated Risk Contract Chips (sortie-pact-chip.webp) */
                  <div className="ctr-scroll-region grid min-h-0 flex-1 auto-rows-max content-start grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                    {TOWER_PACT_CATALOG.map((pact) => {
                      const isOn = activePacts.includes(pact.id);
                      const isRed = pact.tier === 'red';
                      return (
                        <button
                          key={pact.id}
                          type="button"
                          aria-pressed={isOn}
                          onClick={() => controller.togglePact(pact.id)}
                          className={`sortie-pact-card relative flex min-h-[88px] flex-col justify-between gap-1 pt-[12px] pr-[12px] pb-[12px] pl-[22px] text-left transition active:scale-[0.97] ${
                            isOn
                              ? isRed
                                ? 'sortie-chip-active-red'
                                : 'sortie-chip-active-wild'
                              : 'opacity-90 hover:opacity-100 hover:brightness-110'
                          }`}
                        >
                          <img
                            src={artUrl(ART_MANIFEST.uiKit.sortiePactChip)}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                          />
                          {isOn && (
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-y-[10%] right-[5.5%] left-[10%] z-[2] ${
                                isRed ? 'bg-[#ff1e5a]/16' : 'bg-[#f3e600]/13'
                              }`}
                              style={{
                                clipPath: 'polygon(0 0, 88% 0, 100% 24%, 100% 100%, 0 100%)',
                              }}
                            />
                          )}
                          <div className="relative z-10 flex items-center gap-1.5 pr-[12px]">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center border ${
                                isOn
                                  ? isRed
                                    ? 'border-[#ff1e5a] bg-[#ff1e5a]/20'
                                    : 'border-[#f3e600] bg-[#f3e600]/20'
                                  : 'border-white/20 bg-black/70'
                              }`}
                            >
                              <ModifierIcon
                                modifierKey={pact.icon}
                                className="h-5 w-5 object-contain drop-shadow-[0_2px_3px_#000]"
                                alt={pact.name}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`ctr-font-mono text-[6.5px] font-black leading-none uppercase ${
                                    isRed ? 'text-[#ff5d94]' : 'text-[#f3e600]'
                                  }`}
                                >
                                  {isRed ? 'RED LAW' : 'WILD'}
                                </span>
                                <span
                                  className={`ctr-font-mono px-1 py-[1px] text-[6.6px] font-black leading-none ${
                                    isOn
                                      ? isRed
                                        ? 'bg-[#ff1e5a] text-white'
                                        : 'bg-[#f3e600] text-[#070709]'
                                      : 'bg-white/12 text-amber-200'
                                  }`}
                                >
                                  +{pact.lootBonusPct}%
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[8.4px] font-black leading-tight text-white">
                                {pact.name}
                              </div>
                            </div>
                          </div>
                          {showPactDetails ? (
                            <div className="relative z-10 line-clamp-2 text-[7.3px] leading-[1.3] text-slate-200/95">
                              {pact.shortDesc}
                            </div>
                          ) : (
                            <div className="relative z-10 flex items-center justify-between">
                              <span
                                className={`ctr-font-mono text-[7px] font-black uppercase ${
                                  isOn ? (isRed ? 'text-[#ff5d94]' : 'text-[#f3e600]') : 'text-slate-400'
                                }`}
                              >
                                {isOn ? 'ACTIVE' : 'TAP TO ADD'}
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Pinned Iconic Full-Width DEPLOY TOWER CTA inside Console Deck Footer */}
              <div className="relative z-10 mt-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => controller.launchTowerRun()}
                  className="ns-deploy-btn group relative flex h-[46px] min-w-0 w-full items-center justify-center overflow-visible"
                >
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.loadoutBtnDeploy)}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
                  />
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.loadoutSparkleYellow)}
                    alt=""
                    aria-hidden="true"
                    className="ns-spark-pulse pointer-events-none absolute -top-1 -left-1 z-20 h-6 w-6 object-contain"
                  />
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.loadoutBoltYellow)}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-2 -right-0.5 z-20 h-6 w-4 rotate-[8deg] object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                  />
                  <span className="ns-font-comic ns-text-stroke relative z-10 truncate whitespace-nowrap px-3 text-[16px] leading-none tracking-[0.04em] text-white uppercase min-[390px]:text-[18px]">
                    {activeDiff === 'nightmare'
                      ? activeCp > 1
                        ? `${tr(lang, 'DEPLOY', 'TERJUN')} NM B${activeCp}F`
                        : tr(lang, 'DEPLOY NIGHTMARE', 'TERJUN NIGHTMARE')
                      : activeCp > 1
                        ? `${tr(lang, 'DEPLOY', 'TERJUN')} B${activeCp}F`
                        : tr(lang, 'DEPLOY TOWER', 'TERJUN MENARA')}
                    {pactLootBonus > 0 ? ` · +${pactLootBonus}%` : ''}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {lobbyUi.guideOpen && (
        <Suspense fallback={null}>
          <GuideModal
            open={lobbyUi.guideOpen}
            lang={lang}
            onChangeLang={controller.setLanguage}
            onClose={() => controller.toggleLobbyGuide(false)}
          />
        </Suspense>
      )}
      {lobbyUi.comboBookOpen && (
        <Suspense fallback={null}>
          <ComboBookModal
            open={lobbyUi.comboBookOpen}
            lang={lang}
            onChangeLang={controller.setLanguage}
            onClose={() => controller.toggleComboBook(false)}
          />
        </Suspense>
      )}
      {lobbyUi.codexOpen && (
        <Suspense fallback={null}>
          <CodexModal
            open={lobbyUi.codexOpen}
            save={save}
            lang={lang}
            onChangeLang={controller.setLanguage}
            onClaimMilestone={controller.claimCodexMilestone}
            onClose={() => controller.toggleCodex(false)}
          />
        </Suspense>
      )}
      {lobbyUi.missionsOpen && (
        <Suspense fallback={null}>
          <MissionsModal
            open={lobbyUi.missionsOpen}
            save={save}
            lang={lang}
            onChangeLang={controller.setLanguage}
            onClaimMission={controller.claimDailyMission}
            onClaimAll={controller.claimAllDailyMissions}
            onClose={() => controller.toggleMissions(false)}
          />
        </Suspense>
      )}
      {lobbyUi.leaderboardOpen && (
        <Suspense fallback={null}>
          <LeaderboardModal
            open={lobbyUi.leaderboardOpen}
            save={save}
            defaultDifficulty={activeDiff}
            onClose={() => controller.toggleLeaderboard(false)}
          />
        </Suspense>
      )}
      <LoginRewardModal
        open={lobbyUi.loginModalOpen}
        save={save}
        lastClaim={lobbyUi.lastLoginClaim}
        lang={lang}
        onChangeLang={controller.setLanguage}
        onClaim={controller.claimDailyLogin}
        onDismissClaim={controller.dismissLoginClaimPopup}
        onClose={() => controller.toggleLoginModal(false)}
      />
    </>
  );
}
