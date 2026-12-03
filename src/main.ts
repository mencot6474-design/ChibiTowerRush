import './styles/global.css';
import { StrictMode, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { TowerPixiStage } from './render/PixiApp';
import { cgGameplayStart, cgInit, cgLoadingStart, cgLoadingStop } from './sdk/crazygames';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { GameController } from './ui/GameStore';

const COMPACT_DESIGN_W = 390;
const COMPACT_DESIGN_H = 694;
const DESKTOP_DESIGN_H = 693;
const PORTRAIT_MAX_W = 450;
const PORTRAIT_MAX_H = 936;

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
 * Desktop landscape (`vw >= 900 && vw > vh`) runs native full-screen 100vw x 100dvh
 * (or proportional widescreen scaling only on ultra-short <600px portal iframes).
 * Mobile portrait holds canonical 390x694 / <=450x936 scaling.
 */
function installStageViewportScaler(): void {
  const appEl = document.getElementById('app');
  const shell = document.getElementById('stageShell');
  if (!shell) return;

  const sync = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isDesktopLandscape = vw >= 900 && vw > vh;

    if (isDesktopLandscape) {
      const scale = vh / DESKTOP_DESIGN_H;
      const designW = Math.round(vw / Math.max(0.01, scale));
      shell.classList.add('ctr-stage-shell-scaled');
      shell.style.width = `${designW}px`;
      shell.style.height = `${DESKTOP_DESIGN_H}px`;
      shell.style.transform = `scale(${scale.toFixed(5)})`;
      appEl?.style.removeProperty('--ctr-shell-w');
      return;
    }

    if (vh > 0 && vh < COMPACT_DESIGN_H) {
      const scale = Math.min(1, vw / COMPACT_DESIGN_W, vh / COMPACT_DESIGN_H);
      shell.classList.add('ctr-stage-shell-scaled');
      shell.style.width = `${COMPACT_DESIGN_W}px`;
      shell.style.height = `${COMPACT_DESIGN_H}px`;
      shell.style.transform = `scale(${scale.toFixed(5)})`;
      appEl?.style.removeProperty('--ctr-shell-w');
    } else if (vh >= vw && vh > PORTRAIT_MAX_H) {
      // Tall portrait displays (e.g. 1080x2340, portrait tablets): keep canonical <=450x936 layout and scale up cleanly
      const tallDesignW = Math.min(PORTRAIT_MAX_W, Math.max(COMPACT_DESIGN_W, Math.round(PORTRAIT_MAX_H * (vw / vh))));
      const scale = Math.min(vw / tallDesignW, vh / PORTRAIT_MAX_H);
      shell.classList.add('ctr-stage-shell-scaled');
      shell.style.width = `${tallDesignW}px`;
      shell.style.height = `${PORTRAIT_MAX_H}px`;
      shell.style.transform = `scale(${scale.toFixed(5)})`;
      appEl?.style.removeProperty('--ctr-shell-w');
    } else {
      shell.classList.remove('ctr-stage-shell-scaled');
      shell.style.width = '';
      shell.style.height = '';
      shell.style.transform = '';
      appEl?.style.removeProperty('--ctr-shell-w');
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
    const hudReactRoot = createRoot(hudRoot);
    hudReactRoot.render(
      createElement(
        StrictMode,
        null,
        createElement(ErrorBoundary, null, createElement(App, { controller })),
      ),
    );

    const onPageHide = (e: PageTransitionEvent) => {
      if (!e.persisted) {
        controller.dispose();
        stage.destroy();
      }
    };
    window.addEventListener('pagehide', onPageHide);
    import.meta.hot?.dispose(() => {
      window.removeEventListener('pagehide', onPageHide);
      controller.dispose();
      hudReactRoot.unmount();
      stage.destroy();
    });

    await controller.init();
  } finally {
    cgLoadingStop();
  }
  cgGameplayStart();
}

void bootstrap();
