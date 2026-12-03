import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CombatVisualEvent } from '../src/game/GameTypes';
import { soundFx } from '../src/game/SoundFx';

interface ScheduledGainCall {
  target: number;
  startTime: number;
  timeConstant: number;
}

function installMockAudioContext() {
  const startedOscTimes: number[] = [];
  const gainNodes: Array<{
    gain: {
      value: number;
      cancelCalls: number[];
      targetCalls: ScheduledGainCall[];
      cancelScheduledValues: (t: number) => void;
      setTargetAtTime: (target: number, startTime: number, timeConstant: number) => void;
      setValueAtTime: (v: number, t: number) => void;
      linearRampToValueAtTime: (v: number, t: number) => void;
      exponentialRampToValueAtTime: (v: number, t: number) => void;
    };
    connect: () => void;
  }> = [];

  class MockAudioContext {
    currentTime = 10;
    state: AudioContextState = 'running';
    destination = {};

    resume() {
      return Promise.resolve();
    }

    suspend() {
      return Promise.resolve();
    }

    createGain() {
      const targetCalls: ScheduledGainCall[] = [];
      const cancelCalls: number[] = [];
      const node = {
        gain: {
          value: 1,
          cancelCalls,
          targetCalls,
          cancelScheduledValues: (t: number) => {
            cancelCalls.push(t);
          },
          setTargetAtTime: (target: number, startTime: number, timeConstant: number) => {
            targetCalls.push({ target, startTime, timeConstant });
          },
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
      };
      gainNodes.push(node);
      return node;
    }

    createDynamicsCompressor() {
      return {
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 0 },
        attack: { value: 0 },
        release: { value: 0 },
        connect: () => {},
      };
    }

    createOscillator() {
      return {
        type: 'sine',
        frequency: {
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
        onended: null as null | (() => void),
        start: (when = 0) => {
          startedOscTimes.push(when);
        },
        stop: () => {},
      };
    }
  }

  vi.stubGlobal('window', {
    AudioContext: MockAudioContext,
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
  });

  return { startedOscTimes, gainNodes };
}

describe('SoundFx (audio-design polyphony & ducking)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // Reset internal lazy AudioContext state cleanly between tests
    const engine = soundFx as unknown as {
      ctx: unknown;
      masterGain: unknown;
      musicBus: unknown;
      musicDuckGain: unknown;
      sfxBus: unknown;
      uiBus: unknown;
      duckReleaseAt: number;
      duckTargetDepth: number;
      scheduledVoices: unknown[];
      loadingStarted: boolean;
    };
    engine.ctx = null;
    engine.masterGain = null;
    engine.musicBus = null;
    engine.musicDuckGain = null;
    engine.sfxBus = null;
    engine.uiBus = null;
    engine.duckReleaseAt = 0;
    engine.duckTargetDepth = 1;
    engine.scheduledVoices = [];
    engine.loadingStarted = false;
  });

  it('does not drop delayed victory stingers after a long multi-hit barrage', () => {
    const { startedOscTimes } = installMockAudioContext();
    soundFx.setMuted(false);
    soundFx.setSfxVolume(0.85);
    soundFx.setMusicVolume(0.65);

    const events: CombatVisualEvent[] = [];
    const delays: number[] = [];
    for (let i = 0; i < 12; i++) {
      events.push({
        type: 'playerAttack',
        chibiId: 'solar-striker',
        damage: 50,
        pierced: false,
        stat: 'AGI',
        crit: false,
      });
      delays.push(i * 0.25);
    }
    events.push({ type: 'victory' });
    delays.push(3.2);

    soundFx.playEvents(events, 5, delays);

    // Every delayed hit (12 * 2 synth voices = 24) + victory fanfare (4 notes starting at 10 + 3.2s) must schedule
    const victoryStarts = startedOscTimes.filter((t) => t >= 13.19);
    expect(victoryStarts).toHaveLength(4);
  });

  it('preserves deeper active ducking and schedules delayed ducks at startAt = now + delay', () => {
    const { gainNodes } = installMockAudioContext();
    soundFx.setMuted(false);
    soundFx.setMusicVolume(0.7);
    soundFx.warmUp();

    // Index 2 is musicDuckGain (0=master, 1=musicBus, 2=musicDuckGain, 3=sfxBus, 4=uiBus)
    const duckNode = gainNodes[2];
    expect(duckNode).toBeDefined();

    // Strong victory duck (0.22) starts immediately at t = 10, holds 1.45s
    soundFx.duckMusic(0.22, 1.45, 0.65, 0);
    // Overlapping weaker cross-combo duck (0.45) at delay = 0.2s must NOT lift depth above 0.22
    soundFx.duckMusic(0.45, 0.5, 0.35, 0.2);

    const calls = duckNode.gain.targetCalls;
    // First duck starts at 10.0 with target 0.22
    expect(calls[0].startTime).toBeCloseTo(10, 4);
    expect(calls[0].target).toBeCloseTo(0.22, 4);
    // Second duck starts at 10.2 (respects delay) and keeps deeper target 0.22
    expect(calls[2].startTime).toBeCloseTo(10.2, 4);
    expect(calls[2].target).toBeCloseTo(0.22, 4);
    // Release does not happen earlier than the longer 11.45s hold
    expect(calls[3].startTime).toBeCloseTo(11.45, 4);
    expect(calls[3].target).toBe(1);
  });

  it('routes playEnemyMiss through switch-tag sample playback and falls back cleanly', () => {
    const { startedOscTimes } = installMockAudioContext();
    soundFx.setMuted(false);
    soundFx.setSfxVolume(0.8);

    const playSampleSpy = vi
      .spyOn(soundFx as unknown as { playSample: (...args: unknown[]) => boolean }, 'playSample')
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false);

    soundFx.playEnemyMiss(0);
    expect(playSampleSpy).toHaveBeenNthCalledWith(
      1,
      'switch-tag',
      expect.objectContaining({ bus: 'sfx', volume: 0.22, rate: 0.68 }),
    );
    expect(startedOscTimes).toHaveLength(0);

    // Uncached fallback uses soft synth tone
    soundFx.playEnemyMiss(0);
    expect(startedOscTimes).toHaveLength(1);
  });
});
