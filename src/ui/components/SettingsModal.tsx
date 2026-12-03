import { useState, type CSSProperties } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { CHIBI_CATALOG } from '../../game/ChibiCatalog';
import type { MetaSaveState } from '../../game/GameTypes';
import { META_SAVE_VERSION } from '../../game/MetaEngine';
import { soundFx } from '../../game/SoundFx';
import type { GameController, SettingsUiState } from '../GameStore';
import type { ComboBookLang } from './ComboBookData';
import { ModalBackdrop } from './Modal';

type SettingsTab = 'audio' | 'display' | 'data';

const LANG_STORAGE_KEY = 'ctr_combo_book_lang';

function readInitialLang(): ComboBookLang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    // ignore storage failures
  }
  return 'en';
}

interface SettingsModalProps {
  settings: SettingsUiState;
  save?: MetaSaveState;
  controller: GameController;
}

const AUDIO_PRESETS = [
  { id: 'arcade', label: 'ARCADE', music: 0.75, sfx: 1.0, ui: 0.9 },
  { id: 'focus', label: 'FOCUS', music: 0.35, sfx: 0.95, ui: 0.75 },
  { id: 'quiet', label: 'QUIET', music: 0.2, sfx: 0.5, ui: 0.5 },
] as const;

interface MixerChannelProps {
  label: string;
  tag: string;
  valuePct: number;
  accent: string;
  textOnAccent: string;
  disabled?: boolean;
  testLabel?: string;
  onTest?: () => void;
  onChangePct: (nextPct: number) => void;
}

function EqualizerChannel({
  label,
  tag,
  valuePct,
  accent,
  textOnAccent,
  disabled = false,
  testLabel,
  onTest,
  onChangePct,
}: MixerChannelProps) {
  const filledSegments = Math.round(valuePct / 10);
  const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v / 5) * 5));

  return (
    <div
      className={`p5-zine-panel px-2.5 py-2 transition-opacity ${disabled ? 'opacity-45' : ''}`}
      style={{ borderLeft: `4px solid ${accent}` }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="ctr-font-mono inline-flex h-[17px] -skew-x-10 items-center justify-center border border-[#06070b] px-1.5 text-[7.5px] leading-none font-black uppercase"
            style={{ backgroundColor: accent, color: textOnAccent }}
          >
            <span className="skew-x-10">{tag}</span>
          </span>
          <span className="ns-font-comic truncate text-[11px] leading-none font-black tracking-wide text-white italic uppercase">
            {label}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onTest && testLabel && (
            <button
              type="button"
              disabled={disabled}
              onClick={onTest}
              className="ctr-font-mono inline-flex h-[20px] -skew-x-10 items-center justify-center border border-white/40 bg-[#141926] px-2 text-[7.5px] leading-none font-black tracking-wider text-slate-200 uppercase transition hover:border-[#f3e600] hover:text-[#f3e600] active:scale-95 disabled:pointer-events-none"
            >
              <span className="skew-x-10">{testLabel}</span>
            </button>
          )}
          <span
            className="ctr-font-mono inline-flex h-[20px] min-w-[40px] items-center justify-center border border-[#06070b] px-1.5 text-[9.5px] leading-none font-black"
            style={{ backgroundColor: accent, color: textOnAccent }}
          >
            {valuePct}%
          </span>
        </div>
      </div>

      {/* Hardware Stepper [-] + 10-Block Slanted LED Equalizer + [+] */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={disabled || valuePct <= 0}
          onClick={() => onChangePct(clampPct(valuePct - 10))}
          className="ctr-font-mono inline-flex h-7 w-7 shrink-0 -skew-x-10 items-center justify-center border-2 border-white/60 bg-[#0d111b] text-[13px] leading-none font-black text-white shadow-[2px_2px_0_#06070b] transition hover:border-[#f3e600] hover:text-[#f3e600] active:scale-90 disabled:opacity-35"
        >
          <span className="skew-x-10">−</span>
        </button>

        <div className="relative flex h-7 flex-1 items-center px-0.5 focus-within:ring-2 focus-within:ring-[#f3e600]">
          <div className="pointer-events-none grid h-[16px] w-full grid-cols-10 gap-[3px]">
            {Array.from({ length: 10 }, (_, idx) => {
              const active = idx < filledSegments;
              return (
                <span
                  key={idx}
                  className="block h-full -skew-x-12 border transition-colors duration-75"
                  style={
                    active
                      ? {
                          backgroundColor: accent,
                          borderColor: '#06070b',
                          boxShadow: `0 0 6px ${accent}55`,
                        }
                      : {
                          backgroundColor: '#121622',
                          borderColor: 'rgba(255,255,255,0.18)',
                        }
                  }
                />
              );
            })}
          </div>
          <input
            type="range"
            aria-label={label}
            min={0}
            max={100}
            step={5}
            value={valuePct}
            disabled={disabled}
            onChange={(e) => onChangePct(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </div>

        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={disabled || valuePct >= 100}
          onClick={() => onChangePct(clampPct(valuePct + 10))}
          className="ctr-font-mono inline-flex h-7 w-7 shrink-0 -skew-x-10 items-center justify-center border-2 border-white/60 bg-[#0d111b] text-[13px] leading-none font-black text-white shadow-[2px_2px_0_#06070b] transition hover:border-[#f3e600] hover:text-[#f3e600] active:scale-90 disabled:opacity-35"
        >
          <span className="skew-x-10">+</span>
        </button>
      </div>
    </div>
  );
}

export function SettingsModal({ settings, save, controller }: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('audio');
  const [lang, setLang] = useState<ComboBookLang>(readInitialLang);

  if (!settings.open) return null;

  const isId = lang === 'id';
  const musicPct = Math.round(settings.musicVolume * 100);
  const sfxPct = Math.round(settings.sfxVolume * 100);
  const uiPct = Math.round(settings.uiVolume * 100);

  const handleSetLang = (next: ComboBookLang) => {
    setLang(next);
    soundFx.playCardCycle();
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  const handleSwitchTab = (next: SettingsTab) => {
    if (next === activeTab) return;
    soundFx.playTabSwipe(1);
    setActiveTab(next);
  };

  const handleApplyPreset = (preset: (typeof AUDIO_PRESETS)[number]) => {
    if (settings.muted) {
      controller.toggleMute();
    }
    controller.changeMusicVolume(preset.music);
    controller.changeSfxVolume(preset.sfx);
    controller.changeUiVolume(preset.ui);
    soundFx.playSfxPreview();
  };

  const leadChibiId = save?.teamIds?.[0] ?? 'solar-striker';
  const ownedCount = save?.owned ? Object.keys(save.owned).length : 0;
  const totalChibis = CHIBI_CATALOG.length;

  const tabs: readonly { id: SettingsTab; label: string; accent: string; darkText: boolean }[] = [
    { id: 'audio', label: 'AUDIO', accent: '#ff1e6e', darkText: false },
    { id: 'display', label: isId ? 'VISUAL' : 'DISPLAY', accent: '#f3e600', darkText: true },
    { id: 'data', label: 'DATA', accent: '#00e5ff', darkText: true },
  ];

  return (
    <ModalBackdrop
      onClose={controller.closeSettings}
      zClass="z-50"
      paddingClass="p-2"
      ariaLabel="System Settings"
      dialogId="settings"
      dialogClassName="p5-zine-shell nt-modal-in flex h-[min(90%,600px)] max-h-[94%] w-full max-w-[388px] desktop:max-w-[680px] desktop:h-[min(88%,560px)] flex-col overflow-hidden text-white"
    >
      {/* PERSONA 5 ROYAL × ZZZ SYSTEM CONSOLE HEADER */}
      <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-2.5 py-2">
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 -rotate-6 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[2.5px_2.5px_0_#06070b]">
            <img
              src={artUrl(ART_MANIFEST.uiKit.iconSettings)}
              alt=""
              aria-hidden="true"
              className="h-7 w-7 object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1 className="ns-font-comic flex items-center gap-0.5 text-[15px] leading-none font-black tracking-[0.03em] text-white italic uppercase">
              <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#f3e600]">S</span>
              <span className="ns-text-stroke-sm">YSTEM</span>
              <span className="p5-ransom-tile ml-1 rotate-2 bg-[#ffffff] text-[#e6002e]">C</span>
              <span className="ns-text-stroke-sm">ONFIG</span>
            </h1>
            <div className="ctr-font-mono mt-0.5 text-[7px] leading-none font-black tracking-[0.14em] text-[#f3e600] uppercase">
              PHANTOM OS // AUDIO · DISPLAY · DATA
            </div>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <div role="group" aria-label="Settings Language" className="flex items-center gap-1">
            {(['en', 'id'] as const).map((code) => {
              const active = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSetLang(code)}
                  className={`ctr-font-mono inline-flex h-6 w-7 -skew-x-10 items-center justify-center border-2 text-[8.5px] leading-none font-black uppercase shadow-[2px_2px_0_#06070b] transition active:scale-95 ${
                    active
                      ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                      : 'border-white/70 bg-[#0b0d14] text-slate-300 hover:border-[#f3e600]'
                  }`}
                >
                  <span className="skew-x-10">{code.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Close Settings"
            onClick={controller.closeSettings}
            className="inline-flex h-7 w-7 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#e6002e] text-[13px] leading-none font-black text-white shadow-[2.5px_2.5px_0_#06070b] transition hover:brightness-110 active:scale-95"
          >
            <span className="skew-x-10">✕</span>
          </button>
        </div>
      </div>

      {/* 3-TAB GAME CONSOLE SWITCHER */}
      <div
        role="tablist"
        aria-label="Settings Categories"
        className="grid shrink-0 grid-cols-3 gap-2 border-b-2 border-white/20 bg-[#07080e] px-3 py-2"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => handleSwitchTab(tab.id)}
              className={`p5-zine-tab h-[30px] px-2 ${active ? 'p5-zine-tab-active' : 'text-slate-300'}`}
              style={
                active
                  ? ({
                      backgroundColor: tab.accent,
                      color: tab.darkText ? '#06070b' : '#ffffff',
                      '--p5-tab-shadow': tab.id === 'audio' ? '#f3e600' : '#e6002e',
                    } as CSSProperties)
                  : undefined
              }
            >
              <span className="ns-font-comic inline-flex skew-x-9 items-center gap-1.5 text-[11px] leading-none font-black tracking-wider italic uppercase">
                {tab.id === 'audio' && (
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
                    <path d="M2 5.5h3l4-3v11l-4-3H2v-5zm9.5-.5a4 4 0 010 6m2-8a6.5 6.5 0 010 10" stroke="currentColor" strokeWidth="1.4" fill="none" />
                    <path d="M2 5.5h3l4-3v11l-4-3H2v-5z" />
                  </svg>
                )}
                {tab.id === 'display' && (
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
                    <path d="M9 1L3 9h4l-1 6 7-8H9l0-6z" />
                  </svg>
                )}
                {tab.id === 'data' && (
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
                    <path d="M3 2h7l3 3v9H3V2zm2 2v3h5V4H5zm0 6v3h6v-3H5z" />
                  </svg>
                )}
                <span>{tab.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT STAGE */}
      <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 text-[11px]">
        {/* ======================== TAB 1: AUDIO MIXER ======================== */}
        {activeTab === 'audio' && (
          <>
            {/* Master Output Hardware Switch + Live EQ Visualizer */}
            <div
              className="p5-zine-panel flex items-center justify-between gap-2.5 px-3 py-2.5"
              style={{ borderLeft: `4px solid ${settings.muted ? '#ff1e5a' : '#00e5ff'}` }}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {/* 5-Bar Live Audio EQ Visualizer */}
                <div
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-end justify-center gap-[2.5px] border-2 border-white/25 bg-[#06070c] px-1 py-1"
                >
                  {[0, 1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      className={`block w-[3px] ${settings.muted ? 'h-[3px] bg-rose-500/60' : 'p5-eq-bar h-full bg-[#00e5ff]'}`}
                      style={
                        settings.muted
                          ? undefined
                          : {
                              animationDelay: `${bar * 0.14}s`,
                              animationDuration: `${0.58 + (bar % 3) * 0.16}s`,
                            }
                      }
                    />
                  ))}
                </div>

                <div className="min-w-0">
                  <div className="ns-font-comic text-[12px] leading-none font-black tracking-wide text-white italic uppercase">
                    {isId ? 'OUTPUT AUDIO UTAMA' : 'MASTER AUDIO OUTPUT'}
                  </div>
                  <div className="ctr-font-mono mt-1 text-[8px] leading-none font-bold tracking-wider uppercase">
                    {settings.muted ? (
                      <span className="text-[#ff1e5a]">{isId ? '● SEMUA SUARA DIBISUKAN' : '● ALL CHANNELS MUTED'}</span>
                    ) : (
                      <span className="text-[#00e5ff]">{isId ? '● MIXER AKTIF · WEB AUDIO' : '● MIXER LIVE · WEB AUDIO'}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Dual-State Mechanical Rocker Switch (ON | MUTE) */}
              <div
                role="group"
                aria-label="Master Audio Switch"
                className="inline-flex shrink-0 -skew-x-10 border-2 border-white/80 bg-[#06070b] p-[2px] shadow-[2.5px_2.5px_0_#050508]"
              >
                <button
                  type="button"
                  aria-pressed={!settings.muted}
                  onClick={() => {
                    if (settings.muted) controller.toggleMute();
                  }}
                  className={`ctr-font-mono h-6 px-2.5 text-[9px] leading-none font-black uppercase transition ${
                    !settings.muted
                      ? 'bg-[#00e5ff] text-[#06070b]'
                      : 'bg-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="inline-block skew-x-10">ON</span>
                </button>
                <button
                  type="button"
                  aria-pressed={settings.muted}
                  onClick={() => {
                    if (!settings.muted) controller.toggleMute();
                  }}
                  className={`ctr-font-mono h-6 px-2.5 text-[9px] leading-none font-black uppercase transition ${
                    settings.muted
                      ? 'bg-[#e6002e] text-white'
                      : 'bg-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="inline-block skew-x-10">MUTE</span>
                </button>
              </div>
            </div>

            {/* Studio Quick-Mix Presets Strip */}
            <div className="flex items-center justify-between gap-2 border border-white/15 bg-[#0b0e17] px-2.5 py-1.5">
              <span className="ctr-font-mono shrink-0 text-[8px] font-black tracking-[0.12em] text-slate-400 uppercase">
                {isId ? '// PROFIL MIX' : '// MIX PRESET'}
              </span>
              <div className="flex items-center gap-1.5">
                {AUDIO_PRESETS.map((p) => {
                  const isMatch =
                    !settings.muted &&
                    Math.abs(musicPct - Math.round(p.music * 100)) <= 5 &&
                    Math.abs(sfxPct - Math.round(p.sfx * 100)) <= 5 &&
                    Math.abs(uiPct - Math.round(p.ui * 100)) <= 5;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyPreset(p)}
                      className={`ctr-font-mono inline-flex h-[22px] -skew-x-10 items-center justify-center border px-2 text-[8px] leading-none font-black uppercase transition active:scale-95 ${
                        isMatch
                          ? 'border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[2px_2px_0_#e6002e]'
                          : 'border-white/30 bg-[#141926] text-slate-200 hover:border-[#f3e600] hover:text-[#f3e600]'
                      }`}
                    >
                      <span className="skew-x-10">{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Tactile Equalizer Channels */}
            <EqualizerChannel
              tag="BGM"
              label={isId ? 'MUSIK LATAR (BGM)' : 'ADAPTIVE BGM'}
              valuePct={musicPct}
              accent="#ff1e6e"
              textOnAccent="#ffffff"
              disabled={settings.muted}
              onChangePct={(pct) => controller.changeMusicVolume(pct / 100)}
            />

            <EqualizerChannel
              tag="SFX"
              label={isId ? 'EFEK COMBAT & SKILL' : 'COMBAT SFX'}
              valuePct={sfxPct}
              accent="#f3e600"
              textOnAccent="#06070b"
              disabled={settings.muted}
              testLabel="TEST"
              onTest={() => soundFx.playSfxPreview()}
              onChangePct={(pct) => controller.changeSfxVolume(pct / 100)}
            />

            <EqualizerChannel
              tag="UI"
              label={isId ? 'TOMBOL & GACHA SFX' : 'UI & GACHA SFX'}
              valuePct={uiPct}
              accent="#00e5ff"
              textOnAccent="#06070b"
              disabled={settings.muted}
              testLabel="TEST"
              onTest={() => soundFx.playBurnAp()}
              onChangePct={(pct) => controller.changeUiVolume(pct / 100)}
            />
          </>
        )}

        {/* ======================== TAB 2: DISPLAY & COMFORT ======================== */}
        {activeTab === 'display' && (
          <>
            {/* Motion & VFX Intensity Dual-Card Selector */}
            <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #f3e600' }}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="ns-font-comic text-[11.5px] leading-none font-black tracking-wide text-[#f3e600] italic uppercase">
                  {isId ? 'INTENSITAS EFEK & KAMERA' : 'COMBAT VFX & MOTION'}
                </span>
                <span className="ctr-font-mono bg-[#06070b] px-1.5 py-0.5 text-[7.5px] font-black text-slate-300 uppercase">
                  {settings.reducedMotion ? 'CALM' : 'FULL'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {/* FULL VFX CARD */}
                <button
                  type="button"
                  aria-pressed={!settings.reducedMotion}
                  onClick={() => {
                    if (settings.reducedMotion) {
                      controller.toggleReducedMotion();
                      soundFx.playCardCycle();
                    }
                  }}
                  className={`relative flex flex-col items-start gap-1.5 border-2 p-2.5 text-left transition active:scale-[0.98] ${
                    !settings.reducedMotion
                      ? 'border-[#f3e600] bg-[#1c1a0e] shadow-[3px_3px_0_#e6002e]'
                      : 'border-white/25 bg-[#0c0f18] opacity-70 hover:opacity-100'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="ns-font-comic text-[11px] leading-none font-black text-[#f3e600] italic uppercase">
                      FULL VFX
                    </span>
                    {!settings.reducedMotion && (
                      <span className="ctr-font-mono bg-[#f3e600] px-1 py-[2px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                        ON
                      </span>
                    )}
                  </div>
                  <p className="text-[9px] leading-[1.35] font-medium text-slate-200">
                    {isId
                      ? 'Kamera stabil, hit-stop impact, kilat slash & video cutscene.'
                      : 'Steady camera, hit-stop punch, slash flash & video cutscenes.'}
                  </p>
                </button>

                {/* CALM MODE CARD */}
                <button
                  type="button"
                  aria-pressed={settings.reducedMotion}
                  onClick={() => {
                    if (!settings.reducedMotion) {
                      controller.toggleReducedMotion();
                      soundFx.playCardCycle();
                    }
                  }}
                  className={`relative flex flex-col items-start gap-1.5 border-2 p-2.5 text-left transition active:scale-[0.98] ${
                    settings.reducedMotion
                      ? 'border-[#00e5ff] bg-[#0a1a24] shadow-[3px_3px_0_#06070b]'
                      : 'border-white/25 bg-[#0c0f18] opacity-70 hover:opacity-100'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="ns-font-comic text-[11px] leading-none font-black text-[#00e5ff] italic uppercase">
                      CALM MODE
                    </span>
                    {settings.reducedMotion && (
                      <span className="ctr-font-mono bg-[#00e5ff] px-1 py-[2px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                        ON
                      </span>
                    )}
                  </div>
                  <p className="text-[9px] leading-[1.35] font-medium text-slate-200">
                    {isId
                      ? 'Kurangi guncangan kamera & kilatan cahaya agar nyaman di mata.'
                      : 'Soft camera, minimal flash & reduced motion for eye comfort.'}
                  </p>
                </button>
              </div>
            </div>

            {/* Guide & Zine Language Selector */}
            <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #00e5ff' }}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="ns-font-comic text-[11.5px] leading-none font-black tracking-wide text-[#00e5ff] italic uppercase">
                  {isId ? 'BAHASA PANDUAN & MODAL' : 'GUIDE & ZINE LANGUAGE'}
                </span>
                <span className="ctr-font-mono text-[8px] font-black text-slate-400 uppercase">ID / EN</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { code: 'id' as const, title: 'INDONESIA', sub: 'Combo Book · Guide · Login' },
                    { code: 'en' as const, title: 'ENGLISH', sub: 'Combo Book · Guide · Login' },
                  ] as const
                ).map((item) => {
                  const active = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSetLang(item.code)}
                      className={`flex flex-col items-start gap-1 border-2 px-2.5 py-2 text-left transition active:scale-[0.98] ${
                        active
                          ? 'border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[3px_3px_0_#e6002e]'
                          : 'border-white/25 bg-[#0c0f18] text-slate-200 hover:border-white/60'
                      }`}
                    >
                      <span className="ns-font-comic text-[11px] leading-none font-black italic uppercase">
                        {item.title}
                      </span>
                      <span
                        className={`ctr-font-mono text-[7.5px] leading-none font-bold uppercase ${
                          active ? 'text-[#06070b]/80' : 'text-slate-400'
                        }`}
                      >
                        {item.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hardware / Runtime Telemetry Card */}
            <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #ff1e6e' }}>
              <div className="ctr-font-mono mb-2 text-[8px] font-black tracking-[0.14em] text-slate-400 uppercase">
                // SYSTEM TELEMETRY
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="border border-white/15 bg-[#080b12] px-1.5 py-2">
                  <div className="ctr-font-mono text-[7px] font-bold text-slate-400 uppercase">ENGINE</div>
                  <div className="ns-font-comic mt-1 text-[10px] leading-none font-black text-[#00e5ff] uppercase">
                    PIXI 2D
                  </div>
                </div>
                <div className="border border-white/15 bg-[#080b12] px-1.5 py-2">
                  <div className="ctr-font-mono text-[7px] font-bold text-slate-400 uppercase">FRAME</div>
                  <div className="ns-font-comic mt-1 text-[10px] leading-none font-black text-[#f3e600] uppercase">
                    9:16 HD
                  </div>
                </div>
                <div className="border border-white/15 bg-[#080b12] px-1.5 py-2">
                  <div className="ctr-font-mono text-[7px] font-bold text-slate-400 uppercase">PLATFORM</div>
                  <div className="ns-font-comic mt-1 text-[10px] leading-none font-black text-emerald-300 uppercase">
                    {settings.crazyGamesEnv ? 'CRAZYGAMES' : 'WEB LIVE'}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ======================== TAB 3: DATA CARTRIDGE ======================== */}
        {activeTab === 'data' && (
          <>
            {/* Save Cartridge Profile Card */}
            <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #00e5ff' }}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="ctr-font-mono text-[8px] font-black tracking-[0.14em] text-[#00e5ff] uppercase">
                  // MEMORY CARTRIDGE · SLOT 01
                </span>
                <span
                  className={`ctr-font-mono shrink-0 border px-1.5 py-0.5 text-[7.5px] leading-none font-black uppercase ${
                    settings.saveReadOnly
                      ? 'border-[#f3e600]/70 bg-[#f3e600]/15 text-[#f3e600]'
                      : 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {settings.saveReadOnly ? 'READ-ONLY' : `V${META_SAVE_VERSION} · BACKUP ON`}
                </span>
              </div>

              <div className="flex items-center gap-2.5 border border-white/15 bg-[#070910] p-2">
                {/* Lead Chibi Cartridge Emblem */}
                <div className="relative h-12 w-12 shrink-0 overflow-hidden border-2 border-[#f3e600] bg-[#111524] shadow-[2px_2px_0_#e6002e]">
                  <img
                    src={chibiIdleUrl(leadChibiId)}
                    alt="Lead Chibi"
                    className="h-[115%] w-[115%] translate-y-[4%] object-contain object-top"
                  />
                </div>

                {/* Live Profile Readout */}
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-2 gap-y-1">
                  <div>
                    <div className="ctr-font-mono text-[7px] font-bold text-slate-400 uppercase">BEST FLOOR</div>
                    <div className="ctr-font-mono text-[11px] leading-tight font-black text-[#f3e600]">
                      {save && save.bestFloor > 0 ? `B${save.bestFloor}F` : 'B1F'}
                    </div>
                  </div>
                  <div>
                    <div className="ctr-font-mono text-[7px] font-bold text-slate-400 uppercase">ROSTER</div>
                    <div className="ctr-font-mono text-[11px] leading-tight font-black text-[#00e5ff]">
                      {ownedCount}/{totalChibis}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <img src={artUrl(ART_MANIFEST.currencies.gold)} alt="" className="h-3 w-3 object-contain" />
                    <span className="ctr-font-mono truncate text-[9.5px] font-extrabold text-amber-300">
                      {(save?.gold ?? 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <img src={artUrl(ART_MANIFEST.currencies.gem)} alt="" className="h-3 w-3 object-contain" />
                    <span className="ctr-font-mono truncate text-[9.5px] font-extrabold text-sky-300">
                      {(save?.gems ?? 0).toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="ctr-font-mono mt-2 border border-white/10 bg-[#080b12] px-2.5 py-1.5 text-[8.5px] font-bold text-slate-300">
                {isId
                  ? 'Progres otomatis tersimpan ke perangkat secara aman.'
                  : 'Progress automatically saves to your browser storage.'}
              </div>
            </div>

            {/* Danger Zone: Hazard Purge Lock */}
            <div className="overflow-hidden border-2 border-[#ff1e5a] bg-[#14070d] shadow-[3.5px_3.5px_0_#050508]">
              <div className="p5-hazard-stripe h-[6px] w-full" aria-hidden="true" />
              <div className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="ns-font-comic text-[10.5px] leading-none font-black tracking-wider text-[#ff1e5a] italic uppercase">
                    {isId ? '⚠ ZONA BAHAYA · RESET DATA' : '⚠ DANGER ZONE · PURGE SAVE'}
                  </span>
                  <span className="ctr-font-mono text-[7.5px] font-black text-rose-300/80 uppercase">
                    2-STEP LOCK
                  </span>
                </div>

                {settings.resetConfirmArmed ? (
                  <div className="flex flex-col gap-2 border border-[#ff1e5a]/60 bg-[#0b0408] p-2">
                    <span className="text-[9.5px] leading-snug font-bold text-rose-200">
                      {isId
                        ? 'Yakin hapus seluruh progres Chibi, Gear, & Floor secara permanen?'
                        : 'Permanently erase all Chibis, Gear, & Tower progress?'}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => controller.armResetSave(false)}
                        className="ctr-font-mono inline-flex h-8 -skew-x-8 items-center justify-center border-2 border-white/70 bg-[#141926] text-[9.5px] font-black text-white uppercase transition hover:border-[#f3e600] active:scale-95"
                      >
                        <span className="skew-x-8">{isId ? 'BATAL' : 'ABORT'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={controller.confirmResetSave}
                        className="ctr-font-mono inline-flex h-8 -skew-x-8 items-center justify-center border-2 border-[#06070b] bg-[#e6002e] text-[9.5px] font-black text-white shadow-[2.5px_2.5px_0_#06070b] uppercase transition hover:brightness-110 active:scale-95"
                      >
                        <span className="skew-x-8">{isId ? 'YA, HAPUS!' : 'YES, WIPE!'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playCardCycle();
                      controller.armResetSave(true);
                    }}
                    className="inline-flex h-9 w-full -skew-x-6 items-center justify-center border-2 border-[#ff1e5a] bg-[#2a0814] text-[#ff4d84] shadow-[2.5px_2.5px_0_#06070b] transition hover:bg-[#e6002e] hover:text-white active:scale-[0.98]"
                  >
                    <span className="ns-font-comic skew-x-6 text-[11px] leading-none font-black tracking-[0.1em] italic uppercase">
                      {isId ? 'HAPUS SEMUA DATA SAVE' : 'PURGE ALL SAVE DATA'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* GAME CONSOLE FOOTER BAR */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-white/20 bg-[#07080e] px-3 py-2">
        <div className="ctr-font-mono min-w-0 truncate text-[8px] font-bold tracking-wider text-slate-400 uppercase">
          CHIBI TOWER RUSH · V{META_SAVE_VERSION}
        </div>
        <button
          type="button"
          onClick={controller.closeSettings}
          className="inline-flex h-8 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-4 text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:brightness-105 active:scale-95"
        >
          <span className="ns-font-comic skew-x-10 text-[11px] leading-none font-black tracking-wider italic uppercase">
            {isId ? 'SELESAI ›' : 'DONE ›'}
          </span>
        </button>
      </div>
    </ModalBackdrop>
  );
}
