import { applyRadialDeadzone } from '../game/InputBindings';

export type PadDirection = 'up' | 'down' | 'left' | 'right';

export interface GamepadCallbacks {
  onGamepadActive: () => void;
  onButtonPress: (buttonIndex: number) => void;
  onDirection: (dir: PadDirection) => void;
}

export function startGamepadPolling(callbacks: GamepadCallbacks): () => void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.getGamepads) {
    return () => {};
  }

  let rafId = 0;
  let running = false;
  let disposed = false;
  const prevButtons = new Map<number, boolean[]>();
  let prevDir: PadDirection | null = null;
  let lastRepeatAt = 0;

  const hasConnectedPad = (): boolean => {
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        if (pads[i]?.connected) return true;
      }
    } catch {
      // Ignore sandboxed navigator.getGamepads permissions errors
    }
    return false;
  };

  const poll = (now: number) => {
    if (disposed) return;
    let anyConnected = false;
    let activeDir: PadDirection | null = null;

    try {
      const pads = navigator.getGamepads();
      for (let p = 0; p < pads.length; p++) {
        const pad = pads[p];
        if (!pad || !pad.connected) continue;
        anyConnected = true;

        const prev = prevButtons.get(pad.index) ?? [];
        const next: boolean[] = [];
        for (let b = 0; b < pad.buttons.length; b++) {
          const pressed = Boolean(pad.buttons[b]?.pressed);
          next[b] = pressed;
          if (pressed && !prev[b]) {
            callbacks.onGamepadActive();
            callbacks.onButtonPress(b);
          }
        }
        prevButtons.set(pad.index, next);

        // D-pad buttons (12=up, 13=down, 14=left, 15=right) or left analog stick
        if (!activeDir) {
          if (pad.buttons[12]?.pressed) activeDir = 'up';
          else if (pad.buttons[13]?.pressed) activeDir = 'down';
          else if (pad.buttons[14]?.pressed) activeDir = 'left';
          else if (pad.buttons[15]?.pressed) activeDir = 'right';
          else if (pad.axes.length >= 2) {
            const stick = applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 0.25);
            if (Math.abs(stick.x) > Math.abs(stick.y) && Math.abs(stick.x) >= 0.55) {
              activeDir = stick.x > 0 ? 'right' : 'left';
            } else if (Math.abs(stick.y) >= 0.55) {
              activeDir = stick.y > 0 ? 'down' : 'up';
            }
          }
        }
      }
    } catch {
      anyConnected = false;
    }

    if (activeDir) {
      if (activeDir !== prevDir || now - lastRepeatAt >= 210) {
        lastRepeatAt = now;
        callbacks.onGamepadActive();
        callbacks.onDirection(activeDir);
      }
    }
    prevDir = activeDir;

    if (anyConnected) {
      rafId = window.requestAnimationFrame(poll);
    } else {
      running = false;
      prevButtons.clear();
      prevDir = null;
    }
  };

  const ensureRunning = () => {
    if (disposed || running) return;
    if (!hasConnectedPad()) return;
    running = true;
    rafId = window.requestAnimationFrame(poll);
  };

  const onConnect = () => ensureRunning();
  window.addEventListener('gamepadconnected', onConnect);
  ensureRunning();

  return () => {
    disposed = true;
    running = false;
    window.removeEventListener('gamepadconnected', onConnect);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}
