import { assetUrl } from './AssetUrl';
import { computeCombatEventSchedule } from './CombatEngine';
import type { CombatVisualEvent, StatArchetype, VfxSheetId } from './GameTypes';

const SFX_MUTE_STORAGE_KEY = 'chibi_tower_rush_sfx_muted_v1';
const SFX_VOL_STORAGE_KEY = 'chibi_tower_rush_sfx_vol_v1';
const UI_VOL_STORAGE_KEY = 'chibi_tower_rush_ui_vol_v1';
const MUSIC_VOL_STORAGE_KEY = 'chibi_tower_rush_music_vol_v1';

export type BgmId = 'lobby' | 'run' | 'combat' | 'boss';

export const BGM_FILE_MAP: Record<BgmId, string> = {
  lobby: 'audio/bgm/bgm-shop.mp3',
  run: 'audio/bgm/bgm-mine.mp3',
  combat: 'audio/bgm/bgm-tower.mp3',
  boss: 'audio/bgm/bgm-boss.mp3',
};

export type SfxId =
  | 'card-cycle'
  | 'burn-ap'
  | 'atk-str'
  | 'atk-crit'
  | 'atk-agi'
  | 'atk-int'
  | 'atk-frost'
  | 'atk-void'
  | 'atk-mhp'
  | 'guard-up'
  | 'guard-block'
  | 'switch-tag'
  | 'enemy-hit'
  | 'heal'
  | 'combo-milestone'
  | 'cross-combo'
  | 'gacha-summon'
  | 'gacha-5star'
  | 'victory'
  | 'defeat';

export const SFX_FILE_MAP: Record<SfxId, string> = {
  'card-cycle': 'sfx/card-cycle.mp3',
  'burn-ap': 'sfx/burn-ap.mp3',
  'atk-str': 'sfx/atk-str.mp3',
  'atk-crit': 'sfx/atk-crit.mp3',
  'atk-agi': 'sfx/atk-agi.mp3',
  'atk-int': 'sfx/atk-int.mp3',
  'atk-frost': 'sfx/atk-frost.mp3',
  'atk-void': 'sfx/atk-void.mp3',
  'atk-mhp': 'sfx/atk-mhp.mp3',
  'guard-up': 'sfx/guard-up.mp3',
  'guard-block': 'sfx/guard-block.mp3',
  'switch-tag': 'sfx/switch-tag.mp3',
  'enemy-hit': 'sfx/enemy-hit.mp3',
  heal: 'sfx/heal.mp3',
  'combo-milestone': 'sfx/combo-milestone.mp3',
  'cross-combo': 'sfx/cross-combo.mp3',
  'gacha-summon': 'sfx/gacha-summon.mp3',
  'gacha-5star': 'sfx/gacha-5star.mp3',
  victory: 'sfx/victory.mp3',
  defeat: 'sfx/defeat.mp3',
};

type AudioBusKind = 'sfx' | 'ui';

interface BgmChannel {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  pauseTimer: number | null;
}

/**
 * Hybrid Sample + Procedural Web Audio SFX & Adaptive BGM Engine for Chibi Tower Rush.
 * Architecture (audio-design skill):
 * - Bus layout: Master (DynamicsCompressorNode limiter) <- Music Bus + SFX Bus + UI Bus
 * - Preloads 20 curated CC0 RPG/Spell/Card MP3 samples (universal Safari/iOS/Chrome/Firefox support)
 * - Streams 4 adaptive CC0 BGM loops (Lobby, Run, Combat, Boss) through Music Bus with crossfade
 * - Applies pitch & gain randomization (+/-5%) + combo pitch scaling to prevent machine-gunning
 * - Enforces polyphony cap (max 10 voices) and falls back cleanly to synth if still loading
 * - 100% safe in headless/Node Vitest environments
 */
class SoundFxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private duckReleaseAt = 0;
  private duckTargetDepth = 1;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private muted = false;
  private externalMuted = false;
  private musicVolume = 0.65;
  private sfxVolume = 0.85;
  private uiVolume = 0.75;
  private buffers = new Map<SfxId, AudioBuffer>();
  private bgmChannels = new Map<BgmId, BgmChannel>();
  private desiredBgm: BgmId | null = null;
  private activeBgm: BgmId | null = null;
  private userUnlocked = false;
  private loadingStarted = false;
  private scheduledVoices: Array<{ start: number; end: number }> = [];
  private readonly maxPolyphony = 10;

  constructor() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        this.muted = window.localStorage.getItem(SFX_MUTE_STORAGE_KEY) === '1';
        const savedMusic = Number(window.localStorage.getItem(MUSIC_VOL_STORAGE_KEY));
        if (window.localStorage.getItem(MUSIC_VOL_STORAGE_KEY) !== null && Number.isFinite(savedMusic) && savedMusic >= 0 && savedMusic <= 1) {
          this.musicVolume = savedMusic;
        }
        const savedSfx = Number(window.localStorage.getItem(SFX_VOL_STORAGE_KEY));
        if (window.localStorage.getItem(SFX_VOL_STORAGE_KEY) !== null && Number.isFinite(savedSfx) && savedSfx >= 0 && savedSfx <= 1) {
          this.sfxVolume = savedSfx;
        }
        const savedUi = Number(window.localStorage.getItem(UI_VOL_STORAGE_KEY));
        if (window.localStorage.getItem(UI_VOL_STORAGE_KEY) !== null && Number.isFinite(savedUi) && savedUi >= 0 && savedUi <= 1) {
          this.uiVolume = savedUi;
        }
      }
    } catch {
      this.muted = false;
    }
  }

  private isEffectivelyMuted(): boolean {
    return this.muted || this.externalMuted;
  }

  private applyGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isEffectivelyMuted() ? 0 : 0.85, now, 0.015);
    }
    if (this.musicBus) {
      // Quadratic curve with -7.5 dB headroom so adaptive BGM sits cleanly beneath combat SFX
      const g = Math.max(0, Math.min(1, this.musicVolume));
      this.musicBus.gain.setTargetAtTime(g * g * 0.42, now, 0.04);
    }
    if (this.sfxBus) {
      // Quadratic slider-to-gain curve (audio-design skill): spreads audible change evenly across 0..1
      const g = Math.max(0, Math.min(1, this.sfxVolume));
      this.sfxBus.gain.setTargetAtTime(g * g, now, 0.015);
    }
    if (this.uiBus) {
      const g = Math.max(0, Math.min(1, this.uiVolume));
      this.uiBus.gain.setTargetAtTime(g * g, now, 0.015);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getUiVolume(): number {
    return this.uiVolume;
  }

  setMusicVolume(vol01: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol01));
    this.applyGains();
    this.syncBgmPlayback();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(MUSIC_VOL_STORAGE_KEY, String(this.musicVolume));
      }
    } catch {
      // Ignore storage errors
    }
  }

  setSfxVolume(vol01: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol01));
    this.applyGains();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SFX_VOL_STORAGE_KEY, String(this.sfxVolume));
      }
    } catch {
      // Ignore storage errors
    }
  }

  setUiVolume(vol01: number): void {
    this.uiVolume = Math.max(0, Math.min(1, vol01));
    this.applyGains();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(UI_VOL_STORAGE_KEY, String(this.uiVolume));
      }
    } catch {
      // Ignore storage errors
    }
  }

  setExternalMute(muted: boolean): void {
    this.externalMuted = muted;
    this.applyGains();
    this.syncBgmPlayback();
    if (this.ctx) {
      if (muted && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      } else if (!muted && !this.muted && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    }
  }

  setMuted(muted: boolean): boolean {
    this.muted = muted;
    this.applyGains();
    this.syncBgmPlayback();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SFX_MUTE_STORAGE_KEY, this.muted ? '1' : '0');
      }
    } catch {
      // Ignore storage errors
    }
    return this.muted;
  }

  toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  /**
   * Call on the first user gesture (pointerdown/keydown) to unlock AudioContext,
   * start pending adaptive BGM, and preload all CC0 MP3 SFX samples.
   */
  warmUp(): void {
    this.userUnlocked = true;
    this.ensureContext();
    this.syncBgmPlayback();
  }

  setBgm(track: BgmId | null): void {
    this.desiredBgm = track;
    this.syncBgmPlayback();
  }

  private getOrCreateBgmChannel(id: BgmId): BgmChannel | null {
    const existing = this.bgmChannels.get(id);
    if (existing) return existing;
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    const audioCtx = this.ensureContext();
    if (!audioCtx || !this.musicBus) return null;

    const el = new Audio(assetUrl(BGM_FILE_MAP[id]));
    el.loop = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    const source = audioCtx.ctx.createMediaElementSource(el);
    const gain = audioCtx.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.musicBus);

    const ch: BgmChannel = { audio: el, source, gain, pauseTimer: null };
    this.bgmChannels.set(id, ch);
    return ch;
  }

  private pauseAllBgm(): void {
    for (const ch of this.bgmChannels.values()) {
      if (ch.pauseTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(ch.pauseTimer);
        ch.pauseTimer = null;
      }
      if (!ch.audio.paused) {
        ch.audio.pause();
      }
    }
    this.activeBgm = null;
  }

  private syncBgmPlayback(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (!this.userUnlocked) return;
    if (this.isEffectivelyMuted() || this.musicVolume <= 0 || !this.desiredBgm) {
      this.pauseAllBgm();
      return;
    }

    const audioCtx = this.ensureContext();
    if (!audioCtx) return;
    const targetId = this.desiredBgm;
    const now = audioCtx.ctx.currentTime;

    if (this.activeBgm === targetId) {
      const ch = this.bgmChannels.get(targetId);
      if (ch && ch.audio.paused) {
        void ch.audio.play().catch(() => {});
      }
      return;
    }

    // Fade out any other playing tracks and pause them after crossfade finishes
    for (const [id, ch] of this.bgmChannels.entries()) {
      if (id === targetId) continue;
      if (ch.pauseTimer !== null) {
        window.clearTimeout(ch.pauseTimer);
        ch.pauseTimer = null;
      }
      ch.gain.gain.cancelScheduledValues(now);
      ch.gain.gain.setTargetAtTime(0, now, 0.14);
      if (!ch.audio.paused) {
        ch.pauseTimer = window.setTimeout(() => {
          ch.pauseTimer = null;
          if (this.activeBgm !== id) {
            ch.audio.pause();
          }
        }, 480);
      }
    }

    const nextCh = this.getOrCreateBgmChannel(targetId);
    if (!nextCh) return;
    if (nextCh.pauseTimer !== null) {
      window.clearTimeout(nextCh.pauseTimer);
      nextCh.pauseTimer = null;
    }
    this.activeBgm = targetId;
    nextCh.gain.gain.cancelScheduledValues(now);
    nextCh.gain.gain.setTargetAtTime(1, now, 0.16);
    if (nextCh.audio.paused) {
      void nextCh.audio.play().catch(() => {});
    }
  }

  private ensureContext(): { ctx: AudioContext; sfxOut: AudioNode; uiOut: AudioNode } | null {
    if (this.isEffectivelyMuted() || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();

      const master = this.ctx.createGain();
      master.gain.value = this.isEffectivelyMuted() ? 0 : 0.85;

      // Transparent safety limiter near 0 dBFS (prevents clipping without pumping BGM under normal SFX)
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.knee.value = 3;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;

      const musicBus = this.ctx.createGain();
      musicBus.gain.value = this.musicVolume * this.musicVolume * 0.42;

      const musicDuckGain = this.ctx.createGain();
      musicDuckGain.gain.value = 1;

      const sfxBus = this.ctx.createGain();
      sfxBus.gain.value = this.sfxVolume * this.sfxVolume;

      const uiBus = this.ctx.createGain();
      uiBus.gain.value = this.uiVolume * this.uiVolume;

      musicBus.connect(musicDuckGain);
      musicDuckGain.connect(master);
      sfxBus.connect(master);
      uiBus.connect(master);
      master.connect(limiter);
      limiter.connect(this.ctx.destination);

      this.masterGain = master;
      this.musicBus = musicBus;
      this.musicDuckGain = musicDuckGain;
      this.sfxBus = sfxBus;
      this.uiBus = uiBus;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAllSamples();
    }

    return {
      ctx: this.ctx,
      sfxOut: this.sfxBus ?? this.ctx.destination,
      uiOut: this.uiBus ?? this.ctx.destination,
    };
  }

  private async preloadAllSamples(): Promise<void> {
    if (!this.ctx || typeof fetch === 'undefined') return;
    const entries = Object.entries(SFX_FILE_MAP) as [SfxId, string][];
    await Promise.all(
      entries.map(async ([id, relPath]) => {
        try {
          const resp = await fetch(assetUrl(relPath));
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          if (!this.ctx) return;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(id, decoded);
        } catch {
          // Silently fall back to procedural synth if decode/fetch fails
        }
      }),
    );
  }

  private varyPitch(pct = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * pct;
  }

  private isBusSilent(bus: AudioBusKind = 'sfx'): boolean {
    return (bus === 'ui' ? this.uiVolume : this.sfxVolume) <= 0;
  }

  /**
   * Interval-aware polyphony reservation so delayed barrage events (spread across 1-3s)
   * only count against voices actually overlapping at `startAt`, never starving late hits
   * or critical stingers (victory/defeat/cross-combo/gacha).
   */
  private reserveVoiceSlot(
    now: number,
    startAt: number,
    durationSec: number,
    priority = false,
  ): { start: number; end: number } | null {
    // Prune completed voices
    if (this.scheduledVoices.length > 0) {
      this.scheduledVoices = this.scheduledVoices.filter((v) => v.end > now);
    }
    const safeDur = Math.max(0.05, durationSec);
    if (!priority) {
      let overlapping = 0;
      for (const v of this.scheduledVoices) {
        if (v.start <= startAt + 0.04 && v.end > startAt) {
          overlapping += 1;
        }
      }
      if (overlapping >= this.maxPolyphony) {
        return null;
      }
    }
    const slot = { start: startAt, end: startAt + safeDur };
    this.scheduledVoices.push(slot);
    return slot;
  }

  private releaseVoiceSlot(slot: { start: number; end: number }): void {
    const idx = this.scheduledVoices.indexOf(slot);
    if (idx !== -1) {
      this.scheduledVoices.splice(idx, 1);
    }
  }

  private playSample(
    id: SfxId,
    opts: {
      bus?: AudioBusKind;
      volume?: number;
      rate?: number;
      pitchVar?: number;
      delay?: number;
      priority?: boolean;
    } = {},
  ): boolean {
    if (this.isBusSilent(opts.bus ?? 'sfx')) return true;
    const audio = this.ensureContext();
    if (!audio) return false;
    const buf = this.buffers.get(id);
    if (!buf) return false;

    const { ctx, sfxOut, uiOut } = audio;
    const baseRate = opts.rate ?? 1;
    const variance = opts.pitchVar ?? 0.05;
    const playbackRate = Math.max(0.5, Math.min(2.2, baseRate * this.varyPitch(variance)));
    const startAt = ctx.currentTime + Math.max(0, opts.delay ?? 0);
    const estDuration = buf.duration / playbackRate;
    const voiceSlot = this.reserveVoiceSlot(ctx.currentTime, startAt, estDuration, Boolean(opts.priority));
    if (!voiceSlot) return true;

    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    const volJitter = 1 + (Math.random() * 2 - 1) * 0.06;
    gain.gain.value = (opts.volume ?? 0.6) * volJitter;

    source.connect(gain);
    gain.connect(opts.bus === 'ui' ? uiOut : sfxOut);

    source.onended = () => {
      this.releaseVoiceSlot(voiceSlot);
    };

    source.start(startAt);
    return true;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    bus: AudioBusKind = 'sfx',
    priority = false,
  ): void {
    if (this.isBusSilent(bus)) return;
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, sfxOut, uiOut } = audio;

    const now = ctx.currentTime + Math.max(0, delay);
    const voiceSlot = this.reserveVoiceSlot(ctx.currentTime, now, duration + 0.02, priority);
    if (!voiceSlot) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(bus === 'ui' ? uiOut : sfxOut);
    osc.onended = () => {
      this.releaseVoiceSlot(voiceSlot);
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCardCycle(): void {
    if (this.playSample('card-cycle', { bus: 'ui', volume: 0.44, rate: 1.0, pitchVar: 0.03 })) return;
    const v = this.varyPitch(0.03);
    this.tone(680 * v, 920 * v, 0.06, 'sine', 0.04, 0, 'ui');
  }

  playTabSwipe(direction: 1 | -1 = 1): void {
    const rate = direction > 0 ? 1.06 : 0.96;
    if (this.playSample('card-cycle', { bus: 'ui', volume: 0.34, rate, pitchVar: 0.02 })) return;
    this.tone(direction > 0 ? 640 : 760, direction > 0 ? 860 : 620, 0.06, 'sine', 0.035, 0, 'ui');
  }

  playUiTap(): void {
    if (this.playSample('card-cycle', { bus: 'ui', volume: 0.2, rate: 1.18, pitchVar: 0.04 })) return;
    const v = this.varyPitch(0.04);
    this.tone(740 * v, 980 * v, 0.035, 'sine', 0.025, 0, 'ui');
  }

  playUiBack(): void {
    if (this.playSample('card-cycle', { bus: 'ui', volume: 0.2, rate: 0.84, pitchVar: 0.03 })) return;
    const v = this.varyPitch(0.03);
    this.tone(540 * v, 360 * v, 0.045, 'sine', 0.025, 0, 'ui');
  }

  playPortalEnter(): void {
    const playedSelect = this.playSample('card-cycle', { bus: 'ui', volume: 0.48, rate: 1.08, pitchVar: 0.02 });
    const playedWhoosh = this.playSample('switch-tag', { bus: 'ui', volume: 0.32, rate: 1.18, pitchVar: 0.03, delay: 0.02 });
    if (playedSelect || playedWhoosh) return;
    const v = this.varyPitch(0.03);
    this.tone(540 * v, 980 * v, 0.11, 'sine', 0.06, 0, 'ui');
  }

  playBurnAp(): void {
    if (this.playSample('burn-ap', { bus: 'ui', volume: 0.52, rate: 1.06, pitchVar: 0.03 })) return;
    const v = this.varyPitch(0.04);
    this.tone(330 * v, 660 * v, 0.11, 'sine', 0.09, 0, 'ui');
    this.tone(660 * v, 880 * v, 0.09, 'triangle', 0.07, 0.05, 'ui');
  }

  playSfxPreview(): void {
    if (this.playSample('atk-str', { bus: 'sfx', volume: 0.62, pitchVar: 0.04 })) return;
    const v = this.varyPitch(0.04);
    this.tone(175 * v, 75, 0.14, 'sawtooth', 0.1, 0, 'sfx');
  }

  playAttack(
    stat: StatArchetype | undefined,
    comboCount: number,
    crit?: boolean,
    vfxId?: VfxSheetId,
    delay = 0,
  ): void {
    const comboRate = Math.min(1.38, 1 + Math.max(0, comboCount - 1) * 0.045);

    let sampleId: SfxId = 'atk-str';
    if (vfxId === 'frost-lance') sampleId = 'atk-frost';
    else if (vfxId === 'void-curse') sampleId = 'atk-void';
    else if (stat === 'AGI') sampleId = 'atk-agi';
    else if (stat === 'INT') sampleId = 'atk-int';
    else if (stat === 'MHP') sampleId = 'atk-mhp';

    const played = this.playSample(sampleId, {
      bus: 'sfx',
      volume: crit ? 0.78 : 0.62,
      rate: comboRate,
      pitchVar: 0.05,
      delay,
    });

    if (crit) {
      if (!this.playSample('atk-crit', { bus: 'sfx', volume: 0.7, rate: 1.08, delay: delay + 0.03 })) {
        this.tone(880, 1320, 0.12, 'triangle', 0.1, delay + 0.04);
      }
    }

    if (played) return;

    // Fallback synth if buffer not decoded yet
    const pitchLift = Math.min(1.65, 1 + Math.max(0, comboCount - 1) * 0.07) * this.varyPitch(0.04);
    if (stat === 'STR') {
      this.tone(175 * pitchLift, 75, 0.14, 'sawtooth', crit ? 0.14 : 0.1, delay);
      this.tone(320 * pitchLift, 140, 0.09, 'square', 0.07, delay + 0.02);
    } else if (stat === 'AGI') {
      this.tone(520 * pitchLift, 880 * pitchLift, 0.08, 'triangle', 0.09, delay);
      this.tone(720 * pitchLift, 440, 0.07, 'sine', 0.07, delay + 0.03);
    } else if (stat === 'INT') {
      this.tone(440 * pitchLift, 920 * pitchLift, 0.15, 'sine', 0.09, delay);
      this.tone(660 * pitchLift, 1180 * pitchLift, 0.12, 'triangle', 0.06, delay + 0.04);
    } else {
      this.tone(140 * pitchLift, 60, 0.16, 'triangle', 0.13, delay);
      this.tone(260 * pitchLift, 120, 0.11, 'sine', 0.08, delay + 0.02);
    }
  }

  playGuard(delay = 0): void {
    if (this.playSample('guard-up', { bus: 'sfx', volume: 0.62, pitchVar: 0.05, delay })) return;
    const v = this.varyPitch(0.05);
    this.tone(280 * v, 420 * v, 0.11, 'triangle', 0.09, delay);
    this.tone(420 * v, 520 * v, 0.09, 'sine', 0.06, delay + 0.05);
  }

  playHeal(delay = 0): void {
    if (this.playSample('heal', { bus: 'sfx', volume: 0.55, rate: 1.08, pitchVar: 0.03, delay })) return;
    this.tone(523, 659, 0.12, 'sine', 0.08, delay);
    this.tone(659, 784, 0.14, 'sine', 0.08, delay + 0.07);
  }

  playSwitch(delay = 0): void {
    if (this.playSample('switch-tag', { bus: 'sfx', volume: 0.62, rate: 1.15, pitchVar: 0.04, delay })) return;
    const v = this.varyPitch(0.04);
    this.tone(260 * v, 620 * v, 0.12, 'triangle', 0.09, delay);
    this.tone(520 * v, 780 * v, 0.1, 'sine', 0.07, delay + 0.05);
  }

  playComboMilestone(count: number, delay = 0): void {
    const rate = Math.min(1.35, 0.98 + count * 0.035);
    if (this.playSample('combo-milestone', { bus: 'sfx', volume: 0.65, rate, pitchVar: 0.03, delay })) return;
    const base = 523 * Math.min(1.4, 1 + count * 0.04);
    this.tone(base, base * 1.25, 0.1, 'triangle', 0.11, delay);
    this.tone(base * 1.25, base * 1.5, 0.14, 'sine', 0.11, delay + 0.07);
  }

  /**
   * Temporarily ducks adaptive BGM beneath high-priority stingers (Gacha, Victory,
   * Boss/Overbreak impacts, Second Chance) using a dedicated series gain node so
   * it never fights the user's Music Volume slider or pumps the mix.
   */
  duckMusic(targetGain = 0.3, holdSec = 0.65, releaseSec = 0.45, delaySec = 0): void {
    if (this.isEffectivelyMuted() || this.musicVolume <= 0) return;
    if (!this.ctx) {
      this.ensureContext();
    }
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    const startAt = now + Math.max(0, delaySec);
    const safeTarget = Math.max(0.08, Math.min(1, targetGain));
    const releaseAt = startAt + Math.max(0.08, holdSec);

    // Reset tracked depth once any prior duck window has elapsed
    if (now >= this.duckReleaseAt) {
      this.duckTargetDepth = 1;
    }

    // Preserve deeper ducking when a weaker stinger overlaps an active stronger fanfare
    const effectiveTarget = startAt < this.duckReleaseAt ? Math.min(this.duckTargetDepth, safeTarget) : safeTarget;
    const effectiveReleaseAt = Math.max(this.duckReleaseAt, releaseAt);
    this.duckTargetDepth = effectiveTarget;
    this.duckReleaseAt = effectiveReleaseAt;

    const param = this.musicDuckGain.gain;
    param.cancelScheduledValues(startAt);
    param.setTargetAtTime(effectiveTarget, startAt, 0.03);
    param.setTargetAtTime(1, effectiveReleaseAt, Math.max(0.08, releaseSec * 0.35));
  }

  playCrossCombo(delay = 0): void {
    this.duckMusic(0.45, 0.5, 0.35, delay);
    if (this.playSample('cross-combo', { bus: 'sfx', volume: 0.78, rate: 1.04, pitchVar: 0.03, delay, priority: true })) return;
    this.tone(392, 587, 0.11, 'sawtooth', 0.09, delay, 'sfx', true);
    this.tone(587, 880, 0.14, 'triangle', 0.11, delay + 0.06, 'sfx', true);
    this.tone(880, 1175, 0.18, 'sine', 0.1, delay + 0.12, 'sfx', true);
  }

  playSecondChance(delay = 0): void {
    this.duckMusic(0.32, 0.75, 0.45, delay);
    const played = this.playSample('heal', { bus: 'sfx', volume: 0.7, rate: 1.15, delay, priority: true });
    this.playSample('combo-milestone', { bus: 'sfx', volume: 0.62, rate: 1.12, delay: delay + 0.08, priority: true });
    if (!played) {
      this.playComboMilestone(6, delay);
    }
  }

  playGachaSummon(maxRarity: number): void {
    this.duckMusic(maxRarity >= 5 ? 0.2 : 0.32, maxRarity >= 5 ? 1.35 : 0.8, 0.55);
    if (maxRarity >= 5) {
      const p1 = this.playSample('gacha-5star', { bus: 'ui', volume: 0.72, rate: 1.02, pitchVar: 0.02, priority: true });
      this.playSample('cross-combo', { bus: 'ui', volume: 0.55, rate: 1.12, delay: 0.06, priority: true });
      if (!p1) {
        this.tone(392, 587, 0.11, 'sawtooth', 0.09, 0, 'ui', true);
        this.tone(587, 880, 0.14, 'triangle', 0.11, 0.06, 'ui', true);
        this.tone(880, 1175, 0.18, 'sine', 0.1, 0.12, 'ui', true);
      }
      return;
    }
    const p = this.playSample('gacha-summon', { bus: 'ui', volume: 0.65, rate: maxRarity === 4 ? 1.12 : 1.0, priority: true });
    if (maxRarity === 4) {
      this.playSample('combo-milestone', { bus: 'ui', volume: 0.55, rate: 1.1, delay: 0.06, priority: true });
    }
    if (!p) {
      const base = 523 * Math.min(1.4, 1 + (maxRarity + 2) * 0.04);
      this.tone(base, base * 1.25, 0.1, 'triangle', 0.11, 0, 'ui', true);
      this.tone(base * 1.25, base * 1.5, 0.14, 'sine', 0.11, 0.07, 'ui', true);
    }
  }

  playEnemyMiss(delay = 0): void {
    if (this.playSample('switch-tag', { bus: 'sfx', volume: 0.22, rate: 0.68, pitchVar: 0.06, delay })) return;
    const v = this.varyPitch(0.05);
    this.tone(320 * v, 170 * v, 0.09, 'sine', 0.05, delay, 'sfx');
  }

  playEnemyHit(blocked: boolean, delay = 0): void {
    const id: SfxId = blocked ? 'guard-block' : 'enemy-hit';
    if (this.playSample(id, { bus: 'sfx', volume: blocked ? 0.58 : 0.72, pitchVar: 0.05, delay })) return;
    const v = this.varyPitch(0.05);
    if (blocked) {
      this.tone(340 * v, 220 * v, 0.1, 'triangle', 0.09, delay);
    } else {
      this.tone(150 * v, 65 * v, 0.16, 'sawtooth', 0.12, delay);
    }
  }

  playVictory(delay = 0): void {
    this.duckMusic(0.22, 1.45, 0.65, delay);
    if (this.playSample('victory', { bus: 'sfx', volume: 0.72, rate: 1.0, pitchVar: 0.01, delay, priority: true })) {
      return;
    }
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.16, 'triangle', 0.09, delay + idx * 0.08, 'sfx', true);
    });
  }

  playDefeat(delay = 0): void {
    this.duckMusic(0.25, 1.25, 0.6, delay);
    if (this.playSample('defeat', { bus: 'sfx', volume: 0.72, rate: 1.0, pitchVar: 0.02, delay, priority: true })) return;
    const notes = [330, 293, 246, 196];
    notes.forEach((n, idx) => {
      this.tone(n, n * 0.96, 0.18, 'sawtooth', 0.08, delay + idx * 0.09, 'sfx', true);
    });
  }

  playEvents(
    events: readonly CombatVisualEvent[],
    comboCount: number,
    customDelays?: readonly number[],
  ): void {
    const delays = customDelays ?? computeCombatEventSchedule(events).delays;
    let attackIdx = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const delay = Math.max(0, delays[i] ?? 0);
      if (ev.type === 'playerAttack') {
        this.playAttack(ev.stat, comboCount + attackIdx + (ev.overkill ? 2 : 0), ev.crit || ev.overkill, ev.vfxId, delay);
        attackIdx += 1;
      } else if (ev.type === 'playerGuard') {
        this.playGuard(delay);
      } else if (ev.type === 'playerHeal' && ev.amount > 0) {
        this.playHeal(delay);
      } else if (ev.type === 'offensiveHeal') {
        this.playAttack(ev.stat, comboCount + attackIdx, true, 'int-plasma', delay);
        attackIdx += 1;
      } else if (ev.type === 'buffBarrage') {
        this.playComboMilestone(Math.min(10, ev.hits + 2), delay);
      } else if (ev.type === 'timeTravel') {
        this.duckMusic(0.38, 0.65, 0.4, delay);
        this.playComboMilestone(ev.cycles + 2, delay);
      } else if (ev.type === 'switchChibi') {
        this.playSwitch(delay);
      } else if (ev.type === 'comboMilestone') {
        this.playComboMilestone(ev.count, delay);
      } else if (ev.type === 'crossCombo') {
        this.playCrossCombo(delay);
      } else if (ev.type === 'sigilShatter') {
        this.playCrossCombo(delay);
      } else if (ev.type === 'secondChance') {
        this.playSecondChance(delay);
      } else if (ev.type === 'enemyAttack') {
        if (ev.missed) {
          this.playEnemyMiss(delay);
        } else {
          this.playEnemyHit(ev.damage === 0 && ev.blocked > 0, delay);
        }
      } else if (ev.type === 'victory') {
        this.playVictory(delay);
      } else if (ev.type === 'defeat') {
        this.playDefeat(delay);
      }
    }
  }
}

export const soundFx = new SoundFxEngine();
