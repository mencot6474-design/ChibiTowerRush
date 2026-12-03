import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ART_MANIFEST, artUrl } from '../game/ArtManifest';
import { soundFx } from '../game/SoundFx';
import type { GameController, LobbyTab, TowerLoadingState } from './GameStore';
import { LOBBY_TAB_ORDER, LobbyTabTransition } from './components/LobbyTabTransition';
import { RelicOfferModal } from './components/RelicOfferModal';
import { TutorialOverlay } from './components/TutorialOverlay';

const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const BattleHudScreen = lazy(() =>
  import('./screens/BattleHudScreen').then((m) => ({ default: m.BattleHudScreen })),
);
const ForgeScreen = lazy(() =>
  import('./screens/ForgeScreen').then((m) => ({ default: m.ForgeScreen })),
);
const GachaScreen = lazy(() =>
  import('./screens/GachaScreen').then((m) => ({ default: m.GachaScreen })),
);
const RunPhasesScreen = lazy(() =>
  import('./screens/RunPhasesScreen').then((m) => ({ default: m.RunPhasesScreen })),
);
const SkillsScreen = lazy(() =>
  import('./screens/SkillsScreen').then((m) => ({ default: m.SkillsScreen })),
);
const SoulPartsScreen = lazy(() =>
  import('./screens/SoulPartsScreen').then((m) => ({ default: m.SoulPartsScreen })),
);
const UnitsScreen = lazy(() =>
  import('./screens/UnitsScreen').then((m) => ({ default: m.UnitsScreen })),
);
import { TowerLobbyScreen } from './screens/TowerLobbyScreen';

const PHASE_WIPE_THEME: Record<string, { label: string; primary: string; secondary: string; text: string }> = {
  combat: { label: 'ENGAGE', primary: '#ff1e5a', secondary: '#f3e600', text: '#ffffff' },
  picker: { label: 'ADVANCE', primary: '#00e5ff', secondary: '#f3e600', text: '#070709' },
  shop: { label: 'BLACK MARKET', primary: '#f3e600', secondary: '#ff1e5a', text: '#070709' },
  rest: { label: 'SANCTUARY', primary: '#34d399', secondary: '#00e5ff', text: '#070709' },
  reward: { label: 'LOOT', primary: '#f3e600', secondary: '#00e5ff', text: '#070709' },
  lobby: { label: 'BASE', primary: '#00e5ff', secondary: '#ff1e5a', text: '#070709' },
};

export function App({ controller }: { controller: GameController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const currentTab = snap.lobbyUi.tab;
  const prevTabRef = useRef<LobbyTab>(currentTab);
  const [tabTransition, setTabTransition] = useState<{
    key: number;
    dir: 1 | -1;
    tab: LobbyTab;
  }>({ key: 0, dir: 1, tab: currentTab });

  const stagePhaseKey = snap.run ? snap.run.phase : 'lobby';
  const prevStagePhaseRef = useRef<string>(stagePhaseKey);
  const [phaseWipe, setPhaseWipe] = useState<{ key: number; phase: string }>({ key: 0, phase: stagePhaseKey });

  useEffect(() => {
    if (prevStagePhaseRef.current === stagePhaseKey) return;
    const prev = prevStagePhaseRef.current;
    prevStagePhaseRef.current = stagePhaseKey;
    if (snap.settings.reducedMotion || snap.towerLoading?.active) return;
    // Play slash transition on major mode shifts (lobby <-> run phases, picker <-> combat/shop/reward)
    if (prev === 'lobby' || stagePhaseKey === 'lobby' || stagePhaseKey === 'combat' || prev === 'combat') {
      setPhaseWipe((cur) => ({ key: cur.key + 1, phase: stagePhaseKey }));
      const timer = window.setTimeout(() => {
        setPhaseWipe((cur) => (cur.phase === stagePhaseKey ? { ...cur, key: 0 } : cur));
      }, 300);
      return () => window.clearTimeout(timer);
    }
  }, [stagePhaseKey, snap.settings.reducedMotion, snap.towerLoading?.active]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button');
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      if (btn.closest('nav') || btn.closest('[data-skill-carousel]') || btn.closest('.shb-deck')) return;
      if (btn.getAttribute('aria-label')?.startsWith('Close')) {
        soundFx.playUiBack();
      } else {
        soundFx.playUiTap();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    if (snap.run) {
      prevTabRef.current = currentTab;
      return;
    }
    if (prevTabRef.current !== currentTab) {
      const prevIdx = LOBBY_TAB_ORDER.indexOf(prevTabRef.current);
      const nextIdx = LOBBY_TAB_ORDER.indexOf(currentTab);
      const dir: 1 | -1 = nextIdx >= prevIdx ? 1 : -1;
      prevTabRef.current = currentTab;
      if (snap.towerLoading?.active) return;
      setTabTransition((prev) => ({ key: prev.key + 1, dir, tab: currentTab }));
    }
  }, [currentTab, snap.run, snap.towerLoading?.active]);

  let content;
  if (!snap.run) {
    let lobbyScreen;
    switch (snap.lobbyUi.tab) {
      case 'tower':
        lobbyScreen = (
          <TowerLobbyScreen
            save={snap.save}
            savedRun={snap.savedRun}
            lobbyUi={snap.lobbyUi}
            lang={snap.battleUi.lang}
            controller={controller}
          />
        );
        break;
      case 'units':
        lobbyScreen = (
          <UnitsScreen
            save={snap.save}
            lobbyUi={snap.lobbyUi}
            lang={snap.battleUi.lang}
            controller={controller}
          />
        );
        break;
      case 'skills':
        lobbyScreen = (
          <SkillsScreen
            save={snap.save}
            lobbyUi={snap.lobbyUi}
            lang={snap.battleUi.lang}
            controller={controller}
          />
        );
        break;
      case 'parts':
        lobbyScreen = (
          <SoulPartsScreen
            save={snap.save}
            lobbyUi={snap.lobbyUi}
            lang={snap.battleUi.lang}
            controller={controller}
          />
        );
        break;
      case 'gacha':
        lobbyScreen = (
          <GachaScreen
            save={snap.save}
            lobbyUi={snap.lobbyUi}
            lang={snap.battleUi.lang}
            controller={controller}
          />
        );
        break;
      case 'forge':
        lobbyScreen = (
          <ForgeScreen
            save={snap.save}
            lobbyUi={snap.lobbyUi}
            reducedMotion={snap.settings.reducedMotion}
            lang={snap.battleUi.lang}
            controller={controller}
          />
        );
        break;
    }

    const animClass =
      tabTransition.key > 0 && !snap.settings.reducedMotion
        ? tabTransition.dir >= 0
          ? 'ns-tab-enter-next'
          : 'ns-tab-enter-prev'
        : '';

    content = (
      <div className="relative flex h-full w-full flex-col">
        <div
          key={snap.lobbyUi.tab}
          className={`flex h-full w-full flex-col justify-between ${animClass}`}
        >
          {lobbyScreen}
        </div>
        <LobbyTabTransition
          tab={tabTransition.tab}
          direction={tabTransition.dir}
          transitionKey={tabTransition.key}
          reducedMotion={snap.settings.reducedMotion}
        />
      </div>
    );
  } else if (snap.run.phase === 'combat' && snap.run.combat) {
    content = (
      <div className="relative flex h-full w-full flex-col justify-between">
        <BattleHudScreen
          run={snap.run}
          combat={snap.run.combat}
          battleUi={snap.battleUi}
          controller={controller}
        />
      </div>
    );
  } else {
    content = (
      <div className="relative flex h-full w-full flex-col justify-between">
        <RunPhasesScreen
          run={snap.run}
          battleUi={snap.battleUi}
          skillPicker={snap.skillPicker}
          endingCutsceneStep={snap.endingCutsceneStep}
          reducedMotion={snap.settings.reducedMotion}
          reduceFlashes={snap.settings.reduceFlashes}
          controller={controller}
        />
      </div>
    );
  }

  const wipeTheme = PHASE_WIPE_THEME[phaseWipe.phase] ?? {
    label: phaseWipe.phase.toUpperCase(),
    primary: '#00e5ff',
    secondary: '#f3e600',
    text: '#070709',
  };

  return (
    <>
      <Suspense fallback={null}>{content}</Suspense>
      {phaseWipe.key > 0 && !snap.settings.reducedMotion && (
        <div
          key={`phase-wipe-${phaseWipe.key}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[45] overflow-hidden"
        >
          <div className="ns-slash-blade ns-slash-blade-next" style={{ background: wipeTheme.secondary }} />
          <div className="ns-slash-ribbon ns-slash-ribbon-next" style={{ backgroundColor: wipeTheme.primary }}>
            <div className="ns-slash-hazard-edge" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="ns-slash-wordmark ns-slash-word-next"
              style={{
                backgroundColor: wipeTheme.primary,
                borderColor: '#070709',
                boxShadow: `5px 5px 0 ${wipeTheme.secondary}`,
              }}
            >
              <span
                className="ns-font-comic block px-5 py-1 text-[24px] leading-none font-black tracking-[0.12em] italic uppercase"
                style={{ color: wipeTheme.text }}
              >
                {wipeTheme.label}
              </span>
            </div>
          </div>
        </div>
      )}
      <RelicOfferModal run={snap.run} controller={controller} />
      {snap.settings.open && (
        <Suspense fallback={null}>
          <SettingsModal settings={snap.settings} save={snap.save} controller={controller} />
        </Suspense>
      )}
      {!snap.towerLoading?.active && (
        <TutorialOverlay
          save={snap.save}
          run={snap.run}
          lobbyTab={snap.lobbyUi.tab}
          settingsOpen={snap.settings.open}
          reducedMotion={snap.settings.reducedMotion}
          lang={snap.battleUi.lang}
          onChangeLang={controller.setLanguage}
          controller={controller}
        />
      )}
      {snap.towerLoading?.active && (
        <TowerLoadingOverlay
          state={snap.towerLoading}
          reducedMotion={snap.settings.reducedMotion}
        />
      )}
    </>
  );
}

const TOWER_ENTRY_TIPS = [
  'CHAIN 4-STAT COMBOS TO TRIGGER ×10 COMBO BREAK',
  'TAG-IN BENCH UNITS TO UNLEASH SWITCH ABILITIES & RECOVER GUARD',
  'WATCH BOSS PASSIVE COUNTERS BEFORE GOING ALL-IN',
  'MHP SHIELDS PROTECT YOU FROM THORNS & HEAVY ENEMY INTENTS',
] as const;

function TowerLoadingOverlay({
  state,
  reducedMotion,
}: {
  state: TowerLoadingState;
  reducedMotion: boolean;
}) {
  const tip = useMemo(
    () => TOWER_ENTRY_TIPS[Math.floor(Math.random() * TOWER_ENTRY_TIPS.length)],
    [],
  );

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={state.title}
      className={`fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden p-5 text-slate-50 ${
        reducedMotion ? '' : 'transition-opacity duration-200'
      } ${state.fading ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      style={{
        background:
          'radial-gradient(circle at 22% 24%, rgba(0, 229, 255, 0.20) 0%, transparent 46%), radial-gradient(circle at 78% 76%, rgba(255, 30, 90, 0.22) 0%, transparent 48%), radial-gradient(ellipse 90% 60% at 50% 48%, rgba(243, 230, 0, 0.08) 0%, transparent 70%), #070910',
      }}
    >
      <div className="ctr-boot-halftone" aria-hidden="true" />
      <div className="ctr-boot-slash" aria-hidden="true" />
      <div className="ctr-boot-hazard-top" aria-hidden="true" />
      <div className="ctr-boot-hazard-bot" aria-hidden="true" />

      <div className="ctr-boot-stage">
        <div className="ctr-boot-logo-wrap">
          <div className="ctr-boot-logo-glow" aria-hidden="true" />
          <img
            className="ctr-boot-logo-img"
            src={artUrl(ART_MANIFEST.uiKit.logo)}
            alt="Chibi Tower Rush"
            decoding="sync"
          />
        </div>

        <div className="mb-3 inline-block -skew-x-10 border-2 border-[#06070b] bg-[#f3e600] px-3.5 py-1 shadow-[3px_3px_0_#ff1e5a]">
          <span className="ns-font-comic block skew-x-10 text-[12px] leading-none font-black tracking-[0.14em] text-[#06070b] italic uppercase">
            {state.title}
          </span>
        </div>

        <div className="ctr-boot-panel">
          <div className="ctr-boot-meta-top">
            <span className="text-[10px] font-extrabold tracking-[0.11em] text-[#00e5ff]">
              {state.phase}
            </span>
            <span className="text-[16px] leading-none font-black italic text-[#f3e600] [font-variant-numeric:tabular-nums] [text-shadow:1.5px_1.5px_0_#06070b]">
              {Math.max(0, Math.min(100, Math.round(state.progress)))}%
            </span>
          </div>
          <div className="ctr-boot-track" aria-hidden="true">
            <div
              className="ctr-boot-fill"
              style={{ width: `${Math.max(6, Math.min(100, Math.round(state.progress)))}%` }}
            />
            <div className="ctr-boot-ticks">
              <span />
              <span />
              <span />
            </div>
          </div>
        </div>

        <div className="ctr-boot-tip">
          <b>TIP</b>
          <span>{tip}</span>
        </div>
      </div>
    </div>
  );
}
