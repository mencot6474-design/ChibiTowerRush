import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GameController, LobbyTab } from './GameStore';
import { LOBBY_TAB_ORDER, LobbyTabTransition } from './components/LobbyTabTransition';
import { RelicOfferModal } from './components/RelicOfferModal';
import { TutorialOverlay } from './components/TutorialOverlay';

const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
import { BattleHudScreen } from './screens/BattleHudScreen';
import { ForgeScreen } from './screens/ForgeScreen';
import { GachaScreen } from './screens/GachaScreen';
import { RunPhasesScreen } from './screens/RunPhasesScreen';
import { SkillsScreen } from './screens/SkillsScreen';
import { SoulPartsScreen } from './screens/SoulPartsScreen';
import { TowerLobbyScreen } from './screens/TowerLobbyScreen';
import { UnitsScreen } from './screens/UnitsScreen';

export function App({ controller }: { controller: GameController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const currentTab = snap.lobbyUi.tab;
  const prevTabRef = useRef<LobbyTab>(currentTab);
  const [tabTransition, setTabTransition] = useState<{
    key: number;
    dir: 1 | -1;
    tab: LobbyTab;
  }>({ key: 0, dir: 1, tab: currentTab });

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
      setTabTransition((prev) => ({ key: prev.key + 1, dir, tab: currentTab }));
    }
  }, [currentTab, snap.run]);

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
            controller={controller}
          />
        );
        break;
      case 'units':
        lobbyScreen = <UnitsScreen save={snap.save} lobbyUi={snap.lobbyUi} controller={controller} />;
        break;
      case 'skills':
        lobbyScreen = <SkillsScreen save={snap.save} lobbyUi={snap.lobbyUi} controller={controller} />;
        break;
      case 'parts':
        lobbyScreen = <SoulPartsScreen save={snap.save} lobbyUi={snap.lobbyUi} controller={controller} />;
        break;
      case 'gacha':
        lobbyScreen = <GachaScreen save={snap.save} lobbyUi={snap.lobbyUi} controller={controller} />;
        break;
      case 'forge':
        lobbyScreen = (
          <ForgeScreen
            save={snap.save}
            lobbyUi={snap.lobbyUi}
            reducedMotion={snap.settings.reducedMotion}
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
          controller={controller}
        />
      </div>
    );
  }

  return (
    <>
      {content}
      <RelicOfferModal run={snap.run} controller={controller} />
      {snap.settings.open && (
        <Suspense fallback={null}>
          <SettingsModal settings={snap.settings} save={snap.save} controller={controller} />
        </Suspense>
      )}
      <TutorialOverlay
        save={snap.save}
        run={snap.run}
        lobbyTab={snap.lobbyUi.tab}
        settingsOpen={snap.settings.open}
        reducedMotion={snap.settings.reducedMotion}
        controller={controller}
      />
    </>
  );
}
