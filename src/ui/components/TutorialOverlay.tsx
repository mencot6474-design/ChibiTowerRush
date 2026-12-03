import { useLayoutEffect, useRef, useState } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import type { MetaSaveState, TowerRunState, TutorialStage } from '../../game/GameTypes';
import { TUTORIAL_COMPLETION_GEMS, TUTORIAL_COMPLETION_GOLD } from '../../game/MetaEngine';
import { soundFx } from '../../game/SoundFx';
import type { GameController, LobbyTab } from '../GameStore';
import type { ComboBookLang } from './ComboBookData';
import { useModalFocusTrap } from './Modal';

export const HAS_PROLOGUE_VIDEO = false;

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

interface TutorialOverlayProps {
  save: MetaSaveState;
  run: TowerRunState | null;
  lobbyTab: LobbyTab;
  settingsOpen: boolean;
  reducedMotion: boolean;
  lang?: ComboBookLang;
  onChangeLang?: (lang: ComboBookLang) => void;
  controller: GameController;
}

interface SpotlightStepSpec {
  target: string;
  speakerId: string;
  speakerName: string;
  accent: string;
  stepTag: string;
  dock: 'top' | 'bottom';
  pointerLabelId: string;
  pointerLabelEn: string;
  textId: string;
  textEn: string;
  ctaLabelId?: string;
  ctaLabelEn?: string;
}

const SPOTLIGHT_SPECS: Partial<Record<TutorialStage, SpotlightStepSpec>> = {
  combat_skill: {
    target: 'skill-0',
    speakerId: 'solar-striker',
    speakerName: 'SOLAR STRIKER',
    accent: '#f3e600',
    stepTag: 'TIP 1 / 2 · CAST SKILL',
    dock: 'top',
    pointerLabelId: 'TAP / SWIPE KE ATAS!',
    pointerLabelEn: 'TAP / SWIPE UP!',
    textId: 'Tap atau geser ke atas kartu Skill ini untuk menyerang musuh! (PC: tombol Q/W/A/S)',
    textEn: 'Tap or swipe up on this Skill card to unleash an attack! (PC: Q/W/A/S keys)',
  },
  combat_combo: {
    target: 'combo-plate',
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#00e5ff',
    stepTag: 'TIP 1 / 2 · COMBO',
    dock: 'top',
    pointerLabelId: 'COMBO STACK!',
    pointerLabelEn: 'COMBO STACK!',
    textId: 'Tumpuk Combo untuk bonus damage & potong cooldown skill!',
    textEn: 'Stack Combos for huge bonus damage and faster cooldowns!',
    ctaLabelId: 'LANJUT ›',
    ctaLabelEn: 'GOT IT ›',
  },
  combat_switch: {
    target: 'squad-1',
    speakerId: 'frost-vanguard',
    speakerName: 'FROST VANGUARD',
    accent: '#00e5ff',
    stepTag: 'TIP 2 / 2 · FREE TAG-IN',
    dock: 'top',
    pointerLabelId: 'TAP SWITCH GRATIS!',
    pointerLabelEn: 'TAP FREE SWAP!',
    textId: 'Tap kartu Frost Vanguard (FREE) untuk ganti Chibi GRATIS + picu Cross-Combo! (PC: 1/2/3)',
    textEn: 'Tap Frost Vanguard (FREE) to tag-in at 0 AP and fire a Cross-Combo! (PC: 1/2/3 keys)',
  },
  combat_endturn: {
    target: 'end-turn',
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#ff1e5a',
    stepTag: 'END TURN',
    dock: 'top',
    pointerLabelId: 'AKHIRI GILIRAN',
    pointerLabelEn: 'END TURN',
    textId: 'AP habis? Tekan END TURN untuk lanjut ke giliran berikutnya!',
    textEn: 'Out of AP? Press END TURN to start your next turn!',
  },
  picker_sector: {
    target: 'sector-gauge',
    speakerId: 'solar-striker',
    speakerName: 'SOLAR STRIKER',
    accent: '#f3e600',
    stepTag: 'SECTOR PACING',
    dock: 'bottom',
    pointerLabelId: 'POLA 10 LANTAI!',
    pointerLabelEn: '10-FLOOR PACING!',
    textId: 'Pilih 1 Gate untuk maju! Tiap kelipatan 10 lantai adalah Boss Chamber.',
    textEn: 'Tap 1 Gate to advance! Every 10th floor is a Boss Chamber.',
    ctaLabelId: 'SIAP! ›',
    ctaLabelEn: 'GOT IT ›',
  },
  lobby_gacha: {
    target: 'nav-gacha',
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#f3e600',
    stepTag: 'STARTER GIFT READY',
    dock: 'top',
    pointerLabelId: 'SUMMON 10×!',
    pointerLabelEn: '10× SUMMON!',
    textId: `Kamu punya ${TUTORIAL_COMPLETION_GEMS.toLocaleString('en-US')} Gems & ${TUTORIAL_COMPLETION_GOLD.toLocaleString('en-US')} Gold! Buka tab GACHA sekarang untuk Summon 10×!`,
    textEn: `You have ${TUTORIAL_COMPLETION_GEMS.toLocaleString('en-US')} Gems & ${TUTORIAL_COMPLETION_GOLD.toLocaleString('en-US')} Gold! Open GACHA now for instant 10× Summons!`,
  },
};

const LOBBY_MICRO_TIPS: Partial<
  Record<LobbyTab, { speakerId: string; speakerName: string; accent: string; textId: string; textEn: string }>
> = {
  units: {
    speakerId: 'solar-striker',
    speakerName: 'SOLAR STRIKER',
    accent: '#f3e600',
    textId: 'Tap Chibi mana saja untuk Awaken ★, cek Tower Mastery Gems, atau pasang Soul Inherit Passive!',
    textEn: 'Tap any Chibi to Awaken ★, check Tower Mastery Gems, or equip a Soul Inherit Passive!',
  },
  parts: {
    speakerId: 'frost-vanguard',
    speakerName: 'FROST VANGUARD',
    accent: '#00e5ff',
    textId: 'Pasang 2 / 4 / 6 Soul Parts dengan Trait sama untuk mengaktifkan Set Synergy & tombol AUTO pasang terkuat!',
    textEn: 'Equip 2 / 4 / 6 Soul Parts of the same Trait to unlock Set Synergies — or tap AUTO for best gear!',
  },
  forge: {
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#ff1e5a',
    textId: 'Kumpulkan material Boss Tower untuk Craft ★6 Overlord, lalu gabungkan 3× ★6 di FUSION ★7 menjadi Apex Sovereign!',
    textEn: 'Gather Tower Boss materials to Craft ★6 Overlords, then fuse 3× ★6 in FUSION ★7 into an Apex Sovereign!',
  },
};

interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TutorialOverlay({
  save,
  run,
  lobbyTab,
  settingsOpen,
  lang: langProp,
  onChangeLang,
  controller,
}: TutorialOverlayProps) {
  const [localLang, setLocalLang] = useState<ComboBookLang>(readInitialLang);
  const lang = langProp ?? localLang;
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);

  const stage: TutorialStage = save.tutorialStage ?? 'done';
  const isId = lang === 'id';
  const modalDialogRef = useRef<HTMLDivElement | null>(null);
  const isModalStage =
    stage === 'prologue_video' || stage === 'prologue_story' || stage === 'reward_popup';
  useModalFocusTrap(modalDialogRef, isModalStage, { closeOnEscape: false });

  // Determine whether a spotlight stage should be visible in the current screen context
  const activeSpotlightStage: TutorialStage | null = (() => {
    if (settingsOpen) return null;
    if (
      (stage === 'combat_skill' ||
        stage === 'combat_combo' ||
        stage === 'combat_switch' ||
        stage === 'combat_endturn') &&
      run?.phase === 'combat'
    ) {
      return stage;
    }
    if (stage === 'picker_sector' && run?.phase === 'picker') {
      return stage;
    }
    if (stage === 'lobby_gacha' && run === null) {
      return stage;
    }
    return null;
  })();

  const spotlightSpec = activeSpotlightStage ? SPOTLIGHT_SPECS[activeSpotlightStage] ?? null : null;

  // Measure real target element inside #stageShell for pixel-accurate spotlight reticle
  useLayoutEffect(() => {
    if (!spotlightSpec) {
      setTargetBox(null);
      return;
    }

    const measure = () => {
      const shell = document.getElementById('stageShell');
      const el = document.querySelector(`[data-tutorial-target="${spotlightSpec.target}"]`) as HTMLElement | null;
      if (!shell || !el) {
        setTargetBox(null);
        return;
      }
      const sr = shell.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      if (er.width === 0 || er.height === 0) {
        setTargetBox(null);
        return;
      }
      const scaleX = shell.offsetWidth > 0 ? sr.width / shell.offsetWidth : 1;
      const scaleY = shell.offsetHeight > 0 ? sr.height / shell.offsetHeight : 1;
      setTargetBox({
        top: (er.top - sr.top) / scaleY,
        left: (er.left - sr.left) / scaleX,
        width: er.width / scaleX,
        height: er.height / scaleY,
      });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 180);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
    };
  }, [spotlightSpec, run?.phase, run?.floor, lobbyTab]);

  const handleSetLang = (next: ComboBookLang) => {
    setLocalLang(next);
    onChangeLang?.(next);
    soundFx.playCardCycle();
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  // === 1. INSTANT 1-SCREEN LAUNCH WELCOME + 5,000 GEMS & 10,000 GOLD STARTER GIFT ===
  if (stage === 'prologue_video' || stage === 'prologue_story') {
    const starterTrio = [
      { id: 'frost-vanguard', shift: 'translate-y-2', size: 'h-[118px] w-[118px] desktop:h-[168px] desktop:w-[168px]' },
      { id: 'solar-striker', shift: '-translate-y-1 z-10', size: 'h-[144px] w-[144px] desktop:h-[208px] desktop:w-[208px]' },
      { id: 'azure-esper', shift: 'translate-y-2', size: 'h-[118px] w-[118px] desktop:h-[168px] desktop:w-[168px]' },
    ];

    return (
      <div
        ref={modalDialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Starter Gift Welcome"
        className="pointer-events-auto absolute inset-0 z-[75] flex flex-col justify-between overflow-hidden bg-[#06070d] text-white outline-none select-none"
      >
        {/* Vivid Neo-Shibuya Backdrop */}
        <img
          src={artUrl('worlds/lobby-sanctum.webp')}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 55% at 50% 34%, rgba(0,229,255,0.22) 0%, rgba(6,7,13,0.74) 55%, rgba(5,6,11,0.97) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[-18%] top-[23%] h-[168px] -rotate-6 border-y-4 border-[#06070b] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.85)]"
          style={{
            background: 'linear-gradient(100deg, #ff1e5add 0%, #f3e600cc 54%, #00e5ffbb 100%)',
          }}
        />

        {/* Top Bar: Launch Gift Tag + EN/ID + Skip */}
        <div className="relative z-20 flex items-center justify-between gap-2 px-3 pt-3">
          <div className="inline-flex h-[24px] -skew-x-10 items-center border-2 border-[#06070b] bg-[#f3e600] px-2.5 shadow-[2.5px_2.5px_0_#e6002e]">
            <span className="ctr-font-mono skew-x-10 text-[8px] leading-none font-black tracking-[0.14em] text-[#06070b] uppercase">
              {isId ? 'HADIAH COMMANDER BARU' : 'NEW COMMANDER GIFT'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div role="group" aria-label="Language" className="flex items-center gap-1">
              {(['en', 'id'] as const).map((code) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSetLang(code)}
                    className={`ctr-font-mono inline-flex h-[26px] w-7 -skew-x-10 items-center justify-center border-2 text-[8.5px] leading-none font-black uppercase shadow-[2px_2px_0_#06070b] transition active:scale-95 ${
                      active
                        ? 'border-[#06070b] bg-[#f3e600] text-[#06070b]'
                        : 'border-white/75 bg-[#090b12]/90 text-slate-300 hover:border-[#f3e600]'
                    }`}
                  >
                    <span className="skew-x-10">{code.toUpperCase()}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label="Skip Tutorial"
              onClick={controller.skipTutorial}
              className="inline-flex h-[26px] -skew-x-10 items-center justify-center border-2 border-white/90 bg-[#06070b]/90 px-2.5 text-white shadow-[2px_2px_0_#e6002e] transition hover:border-[#f3e600] hover:text-[#f3e600] active:scale-95"
            >
              <span className="ctr-font-mono skew-x-10 text-[8.5px] leading-none font-black tracking-wider uppercase">
                SKIP ››
              </span>
            </button>
          </div>
        </div>

        {/* Center Logo + Dynamic 3-Chibi Squad Pose */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-3">
          <img
            src={artUrl(ART_MANIFEST.uiKit.logo)}
            alt="Chibi Tower Rush"
            className="mb-1 h-[54px] w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.95)]"
          />

          <div className="jm-pop-in relative flex items-end justify-center -space-x-6">
            {starterTrio.map((c) => (
              <img
                key={c.id}
                src={chibiIdleUrl(c.id)}
                alt=""
                className={`${c.size} ${c.shift} object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.95)]`}
              />
            ))}
          </div>
        </div>

        {/* Bottom Starter Gift Card + 2 Instant 1-Click Action Buttons */}
        <div className="relative z-20 px-3 pb-3.5 desktop:mx-auto desktop:w-full desktop:max-w-[680px] desktop:pb-6">
          <div className="p5-zine-shell p-3 desktop:p-4">
            <div className="text-center">
              <div className="ctr-font-mono text-[8.5px] font-black tracking-[0.16em] text-[#00e5ff] uppercase">
                ✦ {isId ? 'MENANG 1× BATTLE → DAPAT 30× GACHA!' : 'WIN 1 BATTLE → UNLOCK 30+ SUMMONS!'} ✦
              </div>
              <div className="ns-font-comic mt-1 text-[16px] leading-none font-black text-white uppercase">
                {isId ? 'SERBU B1F & KLAIM HADIAH!' : 'FIGHT B1F & CLAIM YOUR PACK!'}
              </div>
            </div>

            {/* 5,000 GEMS + 10,000 GOLD Showcase */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 border-2 border-[#00e5ff] bg-[#081524] px-2.5 py-2 shadow-[2.5px_2.5px_0_#06070b]">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                  alt="Gems"
                  className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(0,229,255,0.75)]"
                />
                <div className="min-w-0">
                  <div className="ns-font-comic text-[15px] leading-none font-black text-[#00e5ff]">
                    +{TUTORIAL_COMPLETION_GEMS.toLocaleString('en-US')}
                  </div>
                  <div className="ctr-font-mono mt-0.5 text-[7.5px] font-black tracking-wider text-slate-200 uppercase">
                    GEMS · 3× 10-PULL
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 border-2 border-[#f3e600] bg-[#1a1506] px-2.5 py-2 shadow-[2.5px_2.5px_0_#06070b]">
                <img
                  src={artUrl(ART_MANIFEST.currencies.gold)}
                  alt="Gold"
                  className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(243,230,0,0.65)]"
                />
                <div className="min-w-0">
                  <div className="ns-font-comic text-[15px] leading-none font-black text-[#f3e600]">
                    +{TUTORIAL_COMPLETION_GOLD.toLocaleString('en-US')}
                  </div>
                  <div className="ctr-font-mono mt-0.5 text-[7.5px] font-black tracking-wider text-slate-200 uppercase">
                    GOLD · SUMMON &amp; UP
                  </div>
                </div>
              </div>
            </div>

            {/* 2 Instant 1-Click CTAs: Battle First (Primary) OR Gacha First (Secondary) */}
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={controller.startTutorialBattle}
                className="inline-flex h-11 w-full -skew-x-8 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-4 text-[#06070b] shadow-[3.5px_3.5px_0_#e6002e] transition hover:-translate-y-0.5 hover:brightness-105 active:scale-95"
              >
                <span className="ns-font-comic skew-x-8 text-[13px] leading-none font-black tracking-wider uppercase">
                  {isId ? 'BERTARUNG B1F SEKARANG! ›' : 'FIGHT B1F NOW! (INSTANT BATTLE) ›'}
                </span>
              </button>

              <button
                type="button"
                onClick={controller.claimStarterAndOpenGacha}
                className="inline-flex h-9 w-full -skew-x-8 items-center justify-center border-2 border-[#00e5ff] bg-[#0b1929] px-4 text-[#00e5ff] shadow-[3px_3px_0_#06070b] transition hover:-translate-y-0.5 hover:brightness-115 active:scale-95"
              >
                <span className="ns-font-comic skew-x-8 text-[11px] leading-none font-black tracking-wider uppercase">
                  {isId ? 'ATAU KLAIM & GACHA 10× DULU ›' : 'OR CLAIM & SUMMON 10× FIRST ›'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === 3. TRAINING COMPLETE MINI REWARD POPUP (+5,000 GEMS & +10,000 GOLD) ===
  if (stage === 'reward_popup') {
    return (
      <div
        ref={modalDialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Tutorial Complete Reward"
        className="pointer-events-auto absolute inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 outline-none"
      >
        <div className="p5-zine-shell nt-modal-in w-full max-w-[336px] desktop:max-w-[520px] overflow-hidden text-white">
          <div className="p5-zine-header px-3 py-2.5 text-center">
            <div className="ctr-font-mono text-[8px] font-black tracking-[0.2em] text-[#00e5ff] uppercase">
              ✦ {isId ? 'KEMENANGAN PERTAMA!' : 'FIRST VICTORY UNLOCKED!'} ✦
            </div>
            <h2 className="ns-font-comic mt-1 text-[16px] leading-none font-black text-[#f3e600] italic uppercase">
              {isId ? 'BONUS COMMANDER BARU!' : 'ROOKIE VICTORY BONUS!'}
            </h2>
          </div>

          <div className="flex flex-col items-center px-4 pt-4 pb-4 text-center">
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-center border-2 border-[#00e5ff] bg-[#0a1829] px-3 py-2 shadow-[3px_3px_0_#e6002e]">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                  alt="Gems"
                  className="h-11 w-11 object-contain drop-shadow-[0_4px_10px_rgba(0,229,255,0.7)]"
                />
                <span className="ns-font-comic mt-1 text-[14px] leading-none font-black text-[#00e5ff]">
                  +{TUTORIAL_COMPLETION_GEMS.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex flex-col items-center border-2 border-[#f3e600] bg-[#1a1506] px-3 py-2 shadow-[3px_3px_0_#e6002e]">
                <img
                  src={artUrl(ART_MANIFEST.currencies.gold)}
                  alt="Gold"
                  className="h-11 w-11 object-contain drop-shadow-[0_4px_10px_rgba(243,230,0,0.65)]"
                />
                <span className="ns-font-comic mt-1 text-[14px] leading-none font-black text-[#f3e600]">
                  +{TUTORIAL_COMPLETION_GOLD.toLocaleString('en-US')}
                </span>
              </div>
            </div>

            <p className="mt-3 text-[10.5px] leading-relaxed text-slate-200">
              {isId
                ? 'B1F selesai! Pakai hadiahmu untuk Summon 10× Hero sekarang — atau lanjut panjat B2F!'
                : 'B1F cleared! Spend your reward on 10× Hero Summons now — or keep climbing B2F!'}
            </p>

            <div className="mt-4 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => controller.dismissTutorialReward(true)}
                className="inline-flex h-10 w-full -skew-x-8 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:brightness-105 active:scale-95"
              >
                <span className="ns-font-comic skew-x-8 text-[12px] leading-none font-black tracking-wider italic uppercase">
                  {isId ? 'SUMMON 10× HERO SEKARANG ›' : 'OPEN 10× GACHA NOW ›'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => controller.dismissTutorialReward(false)}
                className="inline-flex h-8 w-full -skew-x-8 items-center justify-center border-2 border-[#00e5ff] bg-[#0b1929] text-[#00e5ff] shadow-[2.5px_2.5px_0_#06070b] transition hover:brightness-115 active:scale-95"
              >
                <span className="ctr-font-mono skew-x-8 text-[9.5px] leading-none font-black tracking-wider uppercase">
                  {isId ? 'LANJUT PANJAT B2F ›' : 'KEEP CLIMBING B2F ›'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === 4. LIVE INTERACTIVE SPOTLIGHT OVERLAY (COMBAT / PATH PICKER / LOBBY GACHA) ===
  if (spotlightSpec && activeSpotlightStage) {
    const pad = 4;
    const dockClass =
      spotlightSpec.dock === 'top'
        ? activeSpotlightStage === 'lobby_gacha'
          ? 'bottom-[96px]'
          : 'top-[132px]'
        : 'bottom-[14px]';

    const handlePrimaryCta = () => {
      soundFx.playCardCycle();
      if (activeSpotlightStage === 'combat_combo') {
        controller.setTutorialStage('combat_switch');
      } else if (activeSpotlightStage === 'picker_sector') {
        controller.completeTutorialTraining();
      }
    };

    return (
      <div className="pointer-events-none absolute inset-0 z-[65] overflow-hidden">
        {/* Highlighted Reticle Frame directly over the real interactive game button */}
        {targetBox && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 border-[3px] border-[#f3e600] shadow-[0_0_0_2px_#06070b,0_0_18px_rgba(243,230,0,0.85)]"
            style={{
              top: Math.max(2, targetBox.top - pad),
              left: Math.max(2, targetBox.left - pad),
              width: targetBox.width + pad * 2,
              height: targetBox.height + pad * 2,
            }}
          >
            {/* Floating Bouncing Pointer Badge */}
            <span
              className={`ctr-font-mono absolute left-1/2 -translate-x-1/2 -skew-x-10 whitespace-nowrap border-2 border-[#06070b] bg-[#f3e600] px-2 py-[3px] text-[8px] leading-none font-black text-[#06070b] uppercase shadow-[2px_2px_0_#e6002e] ${
                targetBox.top > 90 ? '-top-7' : '-bottom-7'
              }`}
            >
              <span className="inline-block skew-x-10">
                {targetBox.top > 90 ? '▼ ' : '▲ '}
                {isId ? spotlightSpec.pointerLabelId : spotlightSpec.pointerLabelEn}
              </span>
            </span>
          </div>
        )}

        {/* Floating Mascot Comic Talk Bar (Interactive Only on its Own Card so Real Game Buttons Remain Clickable!) */}
        <div className={`pointer-events-auto absolute inset-x-2.5 z-20 ${dockClass}`}>
          <div className="p5-zine-shell relative px-3 py-2.5 text-white">
            <div className="flex items-start gap-2.5">
              {/* Mascot Pop-Out Avatar */}
              <div
                className="relative h-12 w-12 shrink-0 overflow-hidden border-2 border-[#06070b] bg-[#111524] shadow-[2.5px_2.5px_0_#e6002e]"
                style={{ borderColor: spotlightSpec.accent }}
              >
                <img
                  src={chibiIdleUrl(spotlightSpec.speakerId)}
                  alt={spotlightSpec.speakerName}
                  className="h-[115%] w-[115%] translate-y-[4%] object-contain object-top"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="ctr-font-mono inline-flex h-[16px] -skew-x-10 items-center border border-[#06070b] px-1.5 text-[7px] leading-none font-black text-[#06070b] uppercase"
                    style={{ backgroundColor: spotlightSpec.accent }}
                  >
                    <span className="skew-x-10">{spotlightSpec.stepTag}</span>
                  </span>

                  <button
                    type="button"
                    aria-label="Skip Tutorial"
                    onClick={controller.skipTutorial}
                    className="ctr-font-mono text-[8px] font-black text-slate-400 uppercase hover:text-[#f3e600]"
                  >
                    SKIP ››
                  </button>
                </div>

                <p className="mt-1.5 text-[10px] leading-[1.45] font-semibold text-slate-100">
                  {isId ? spotlightSpec.textId : spotlightSpec.textEn}
                </p>

                {(spotlightSpec.ctaLabelId || spotlightSpec.ctaLabelEn) && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handlePrimaryCta}
                      className="inline-flex h-7 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-3 text-[#06070b] shadow-[2.5px_2.5px_0_#e6002e] transition hover:brightness-105 active:scale-95"
                    >
                      <span className="ns-font-comic skew-x-10 text-[9.5px] leading-none font-black tracking-wider italic uppercase">
                        {isId ? spotlightSpec.ctaLabelId : spotlightSpec.ctaLabelEn}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === 5. CONTEXTUAL FIRST-TIME LOBBY MICRO-TIPS (UNITS / PARTS / FORGE) ===
  if (stage === 'done' && run === null && !settingsOpen) {
    const tip = LOBBY_MICRO_TIPS[lobbyTab];
    const seen = save.seenLobbyTips ?? [];
    if (tip && !seen.includes(lobbyTab)) {
      return (
        <div className="pointer-events-none absolute inset-x-2.5 bottom-[72px] z-30 desktop:inset-x-auto desktop:top-[6px] desktop:bottom-auto desktop:left-1/2 desktop:w-full desktop:max-w-[460px] desktop:-translate-x-1/2">
          <div className="p5-zine-panel pointer-events-auto flex items-center gap-2.5 px-2.5 py-2 text-white shadow-[4px_4px_0_#050508] desktop:py-1" style={{ borderLeft: `4px solid ${tip.accent}` }}>
            <img
              src={chibiIdleUrl(tip.speakerId)}
              alt={tip.speakerName}
              className="h-10 w-10 shrink-0 rounded-none border border-white/25 bg-[#0a0e18] object-contain desktop:h-8 desktop:w-8"
            />
            <div className="min-w-0 flex-1">
              <div className="ctr-font-mono text-[7.5px] leading-none font-black uppercase" style={{ color: tip.accent }}>
                {tip.speakerName} // TIP
              </div>
              <p className="mt-0.5 text-[9.5px] leading-snug font-medium text-slate-100">
                {isId ? tip.textId : tip.textEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => controller.markLobbyTipSeen(lobbyTab)}
              className="inline-flex h-7 shrink-0 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-2.5 text-[#06070b] shadow-[2px_2px_0_#e6002e] transition active:scale-95"
            >
              <span className="ns-font-comic skew-x-10 text-[9.5px] leading-none font-black italic uppercase">
                OK
              </span>
            </button>
          </div>
        </div>
      );
    }
  }

  return null;
}
