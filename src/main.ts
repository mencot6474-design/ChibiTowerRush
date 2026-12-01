import './styles/global.css';
import { StrictMode, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { TowerPixiStage } from './render/PixiApp';
import { cgGameplayStart, cgInit, cgLoadingStart, cgLoadingStop } from './sdk/crazygames';
import { App } from './ui/App';
import { DesktopSidePanels } from './ui/components/DesktopSidePanels';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { GameController } from './ui/GameStore';

const COMPACT_DESIGN_W = 390;
const DESKTOP_DESIGN_W = 500;
const COMPACT_DESIGN_H = 694;

/**
 * Web-game shell input guard:
 * Blocks browser context menu (right-click / Save Image) and image drag ghosts
 * while leaving DevTools shortcuts accessible for portal QA verification.
 */
function installGameInputGuard(): void {
  window.addEventListener(
    'contextmenu',
    (e) => {
      e.preventDefault();
    },
    { capture: true },
  );

  window.addEventListener(
    'dragstart',
    (e) => {
      e.preventDefault();
    },
    { capture: true },
  );
}

/**
 * Keeps the 9:16 stage shell crisp and uncrushed on short desktop iframes
 * (e.g. CrazyGames 821x462, 907x510, 1077x606, 1216x684) and compact phones (360x640)
 * by holding a canonical 390x694 internal layout and scaling proportionally on the GPU.
 * Mobile portrait (>= 694px tall) and tall desktop viewports remain 100% native CSS.
 */
function installStageViewportScaler(): void {
  const appEl = document.getElementById('app');
  const shell = document.getElementById('stageShell');
  if (!shell) return;

  const sync = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isDesktopLandscape = vw >= 900 && vw > vh;
    const designW = isDesktopLandscape ? DESKTOP_DESIGN_W : COMPACT_DESIGN_W;

    if (vh > 0 && vh < COMPACT_DESIGN_H) {
      const scale = Math.min(1, vw / designW, vh / COMPACT_DESIGN_H);
      shell.classList.add('ctr-stage-shell-scaled');
      shell.style.width = `${designW}px`;
      shell.style.height = `${COMPACT_DESIGN_H}px`;
      shell.style.transform = `scale(${scale.toFixed(5)})`;
      appEl?.style.setProperty('--ctr-shell-w', `${Math.round(designW * scale)}px`);
    } else {
      shell.classList.remove('ctr-stage-shell-scaled');
      shell.style.width = '';
      shell.style.height = '';
      shell.style.transform = '';
      if (isDesktopLandscape) {
        const visualW = Math.min(vw, 560, Math.round((vh * 11.6) / 16));
        appEl?.style.setProperty('--ctr-shell-w', `${visualW}px`);
      } else {
        appEl?.style.removeProperty('--ctr-shell-w');
      }
    }
  };

  sync();
  window.addEventListener('resize', sync);
  window.visualViewport?.addEventListener('resize', sync);
}

async function bootstrap(): Promise<void> {
  if (import.meta.env.PROD) {
    installGameInputGuard();
  }
  installStageViewportScaler();

  await cgInit();
  cgLoadingStart();

  const pixiRoot = document.getElementById('pixiRoot');
  const hudRoot = document.getElementById('hudRoot');
  if (!pixiRoot || !hudRoot) {
    cgLoadingStop();
    return;
  }

  try {
    // 1. Mount pure 2D PixiJS v8 canvas layer
    const stage = new TowerPixiStage();
    await stage.mount(pixiRoot);

    // 2. Mount dedicated React 19 UI/UX framework layer strictly above canvas
    const controller = new GameController(stage);
    createRoot(hudRoot).render(
      createElement(
        StrictMode,
        null,
        createElement(ErrorBoundary, null, createElement(App, { controller })),
      ),
    );

    const desktopChrome = document.getElementById('desktopChrome');
    if (desktopChrome) {
      createRoot(desktopChrome).render(
        createElement(
          StrictMode,
          null,
          createElement(ErrorBoundary, null, createElement(DesktopSidePanels, { controller })),
        ),
      );
    }

    await controller.init();
  } finally {
    cgLoadingStop();
  }
  cgGameplayStart();
}

void bootstrap();
