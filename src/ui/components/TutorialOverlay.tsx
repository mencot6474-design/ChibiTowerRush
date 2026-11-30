import { useEffect, useLayoutEffect, useState } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import type { MetaSaveState, TowerRunState, TutorialStage } from '../../game/GameTypes';
import { TUTORIAL_COMPLETION_GEMS } from '../../game/MetaEngine';
import { soundFx } from '../../game/SoundFx';
import type { GameController, LobbyTab } from '../GameStore';
import type { ComboBookLang } from './ComboBookData';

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
  controller: GameController;
}

interface PrologueSlide {
  speakerId: string;
  speakerName: string;
  roleTag: string;
  accent: string;
  backdrop: string;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
}

const PROLOGUE_SLIDES: readonly PrologueSlide[] = [
  {
    speakerId: 'solar-striker',
    speakerName: 'SOLAR STRIKER',
    roleTag: 'SQUAD LEAD · STR',
    accent: '#f3e600',
    backdrop: 'worlds/lobby-sanctum.webp',
    titleId: 'SEGEL B120F AKTIF KEMBALI!',
    titleEn: 'THE B120F SEAL REACTIVATED!',
    bodyId:
      'Megatower Neo-Shibuya mulai mengunci seluruh sektor. Waktunya skuad kita mendobrak dari B1F sampai puncak Sovereign!',
    bodyEn:
      'Neo-Shibuya Megatower is locking down every sector. Time for our squad to breach from B1F all the way to the Sovereign summit!',
  },
  {
    speakerId: 'frost-vanguard',
    speakerName: 'FROST VANGUARD',
    roleTag: 'GUARDIAN · MHP',
    accent: '#00e5ff',
    backdrop: 'worlds/ruins.webp',
    titleId: 'TAG-IN SWITCH & PERISAI!',
    titleEn: 'TAG-IN SWITCH & AEGIS!',
    bodyId:
      'Lantai bawah dikepung anomali, Commander! Ganti Chibi di tengah giliran lewat Switch — giliran pertama GRATIS + memicu Switch Skill!',
    bodyEn:
      'Lower floors are swarming with anomalies, Commander! Swap Chibis mid-turn via Unit Switch — the first switch is FREE and fires a Switch Skill!',
  },
  {
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    roleTag: 'TACTICIAN · INT',
    accent: '#ff1e5a',
    backdrop: 'worlds/lobby-sanctum.webp',
    titleId: 'PROTOKOL COMBO · +300 GEMS!',
    titleEn: 'COMBO PROTOCOL · +300 GEMS!',
    bodyId:
      'Sinyal musuh terdeteksi di B1F! Tumpuk Combo 4-Stat & kalahkan target pertama untuk klaim bonus starter +300 Gems!',
    bodyEn:
      'Hostiles locked on B1F! Stack 4-Stat Combos and clear your first fight to claim a +300 Gems starter bonus!',
  },
];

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
    stepTag: 'STEP 1 / 4 · SKILL & AP',
    dock: 'top',
    pointerLabelId: 'TAP SKILL INI!',
    pointerLabelEn: 'TAP THIS SKILL!',
    textId: 'Setiap giliran kamu dapat AP (ikon petir kuning). Tap Skill pertama ini untuk langsung menghantam musuh!',
    textEn: 'Each turn grants AP (yellow lightning core). Tap this first Skill card to strike the enemy!',
  },
  combat_combo: {
    target: 'combo-plate',
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#00e5ff',
    stepTag: 'STEP 2 / 4 · 4-STAT COMBO',
    dock: 'top',
    pointerLabelId: 'COMBO STACK!',
    pointerLabelEn: 'COMBO STACK!',
    textId: 'Lihat indikator Combo! Pakai skill lagi untuk menumpuk stack — makin tinggi Combo, makin dahsyat damage & efek bonusnya!',
    textEn: 'Watch your Combo readout! Chain another skill to build stacks — higher Combo unlocks massive bonus damage & effects!',
    ctaLabelId: 'LANJUT ›',
    ctaLabelEn: 'GOT IT ›',
  },
  combat_switch: {
    target: 'squad-1',
    speakerId: 'frost-vanguard',
    speakerName: 'FROST VANGUARD',
    accent: '#00e5ff',
    stepTag: 'STEP 3 / 4 · FREE TAG-IN',
    dock: 'top',
    pointerLabelId: 'TAP SWITCH GRATIS!',
    pointerLabelEn: 'TAP FREE SWITCH!',
    textId: 'Tap potret Frost Vanguard yang bertanda FREE! Switch pertama tiap giliran GRATIS dan langsung memicu Switch Skill + Cross-Combo!',
    textEn: 'Tap Frost Vanguard marked FREE! Your first Switch each turn costs 0 AP and immediately triggers a Switch Skill + Cross-Combo!',
  },
  combat_endturn: {
    target: 'end-turn',
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#ff1e5a',
    stepTag: 'STEP 4 / 4 · END TURN',
    dock: 'top',
    pointerLabelId: 'AKHIRI GILIRAN',
    pointerLabelEn: 'END TURN',
    textId: 'Cek niat serangan musuh di bar atas. Kalau AP sudah habis, tekan END TURN lalu habisi musuh di giliran berikutnya!',
    textEn: 'Check the enemy intent bar at the top. When out of AP, press END TURN and finish the target on the next turn!',
  },
  picker_sector: {
    target: 'sector-gauge',
    speakerId: 'solar-striker',
    speakerName: 'SOLAR STRIKER',
    accent: '#f3e600',
    stepTag: 'BRIEFING COMPLETE · SECTOR',
    dock: 'bottom',
    pointerLabelId: 'POLA 10 LANTAI!',
    pointerLabelEn: '10-FLOOR PACING!',
    textId: 'Mantap! Tiap 10 lantai adalah 1 Sektor: x3/x7 Shop, x5 Elite, x9 Rest (Safe Extract 100% Loot), & x10 Boss. Klaim +300 Gems hadiahmu!',
    textEn: 'Nice win! Every 10 floors form 1 Sector: x3/x7 Shop, x5 Elite, x9 Rest (100% Safe Extract), & x10 Boss. Claim your +300 Gems bonus!',
    ctaLabelId: 'KLAIM +300 GEMS ›',
    ctaLabelEn: 'CLAIM +300 GEMS ›',
  },
  lobby_gacha: {
    target: 'nav-gacha',
    speakerId: 'azure-esper',
    speakerName: 'AZURE ESPER',
    accent: '#f3e600',
    stepTag: 'LOBBY BONUS · SUMMON',
    dock: 'top',
    pointerLabelId: 'COBA SUMMON!',
    pointerLabelEn: 'TRY SUMMON!',
    textId: 'Kamu punya +300 Gems dari latihan! Buka tab GACHA di bawah untuk Summon Chibi / Gear pertamamu!',
    textEn: 'You earned +300 Gems from training! Open the GACHA tab below for your first Summon!',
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
  controller,
}: TutorialOverlayProps) {
  const [lang, setLang] = useState<ComboBookLang>(readInitialLang);
  const [prologueIdx, setPrologueIdx] = useState(0);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);

  const stage: TutorialStage = save.tutorialStage ?? 'done';
  const isId = lang === 'id';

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

  // Reset prologue slide index whenever entering prologue_story
  useEffect(() => {
    if (stage === 'prologue_video' || stage === 'prologue_story') {
      setPrologueIdx(0);
    }
  }, [stage]);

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
    setLang(next);
    soundFx.playCardCycle();
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  // === 1. 3-ACT PERSONA 5 ROYAL COMIC PROLOGUE ===
  if (stage === 'prologue_video' || stage === 'prologue_story') {
    const slide = PROLOGUE_SLIDES[Math.min(PROLOGUE_SLIDES.length - 1, prologueIdx)];
    const isLast = prologueIdx >= PROLOGUE_SLIDES.length - 1;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tower Rush Prologue"
        className="pointer-events-auto absolute inset-0 z-[75] flex flex-col justify-between overflow-hidden bg-[#06070d] text-white select-none"
      >
        {/* Dramatic Neo-Shibuya Backdrop + Comic Speedline Vignette */}
        <img
          src={artUrl(slide.backdrop)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 transition-opacity duration-300"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 85% 55% at 50% 40%, ${slide.accent}30 0%, rgba(6,7,13,0.72) 55%, rgba(5,6,11,0.97) 100%)`,
          }}
        />
        {/* Diagonal Persona 5 Slash Accent behind Speaker */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[-18%] top-[24%] h-[190px] -rotate-6 border-y-4 border-[#06070b] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.85)]"
          style={{
            background: `linear-gradient(100deg, ${slide.accent}dd 0%, ${slide.accent}99 58%, #090b12 100%)`,
          }}
        />

        {/* Top Bar: Operation Kicker + ID/EN + SKIP */}
        <div className="relative z-20 flex items-center justify-between gap-2 px-3 pt-3">
          <div className="inline-flex h-[24px] -skew-x-10 items-center border-2 border-[#06070b] bg-[#f3e600] px-2.5 shadow-[2.5px_2.5px_0_#e6002e]">
            <span className="ctr-font-mono skew-x-10 text-[8px] leading-none font-black tracking-[0.14em] text-[#06070b] uppercase">
              PROLOGUE · ACT 0{prologueIdx + 1}/03
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div role="group" aria-label="Prologue Language" className="flex items-center gap-1">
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

        {/* Center Character Stage */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4">
          <img
            src={artUrl(ART_MANIFEST.uiKit.logo)}
            alt="Chibi Tower Rush"
            className="mb-2 h-[54px] w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.95)]"
          />

          <div key={slide.speakerId} className="jm-pop-in relative flex flex-col items-center">
            <img
              src={chibiIdleUrl(slide.speakerId)}
              alt={slide.speakerName}
              className="ns-mirror-float h-[186px] w-[186px] object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.95)]"
            />
            <span className="ctr-font-mono -mt-2 inline-flex -skew-x-10 border-2 border-[#06070b] bg-[#06070b] px-2.5 py-1 text-[8px] leading-none font-black tracking-[0.14em] text-[#f3e600] uppercase shadow-[2.5px_2.5px_0_#e6002e]">
              <span className="skew-x-10">{slide.roleTag}</span>
            </span>
          </div>
        </div>

        {/* Bottom Persona 5 Comic Dialogue Box */}
        <div className="relative z-20 px-3 pb-4">
          <div className="p5-zine-shell p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span
                className="ns-font-comic inline-flex h-[22px] -skew-x-10 items-center border-2 border-[#06070b] px-2.5 text-[11px] leading-none font-black tracking-wider text-[#06070b] italic uppercase shadow-[2.5px_2.5px_0_#e6002e]"
                style={{ backgroundColor: slide.accent }}
              >
                <span className="skew-x-10">{slide.speakerName}</span>
              </span>
              <span className="ctr-font-mono text-[8px] font-black tracking-wider text-slate-400 uppercase">
                // TRANSMISSION
              </span>
            </div>

            <div className="ns-font-comic text-[13px] leading-tight font-black tracking-wide text-[#f3e600] italic uppercase">
              {isId ? slide.titleId : slide.titleEn}
            </div>
            <p className="mt-1.5 text-[11px] leading-[1.55] font-medium text-slate-100">
              {isId ? slide.bodyId : slide.bodyEn}
            </p>

            {/* Step Dots + Next / Deploy CTA */}
            <div className="mt-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {PROLOGUE_SLIDES.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-[6px] -skew-x-12 transition-all duration-150 ${
                      idx === prologueIdx
                        ? 'w-8 bg-[#f3e600] shadow-[0_0_8px_rgba(243,230,0,0.6)]'
                        : idx < prologueIdx
                          ? 'w-3.5 bg-[#00e5ff]'
                          : 'w-3 bg-white/25'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playCardCycle();
                  if (isLast) {
                    controller.startTutorialBattle();
                  } else {
                    setPrologueIdx((i) => i + 1);
                  }
                }}
                className="inline-flex h-10 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] px-5 text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:brightness-105 active:scale-95"
              >
                <span className="ns-font-comic skew-x-10 whitespace-nowrap text-[11.5px] leading-none font-black tracking-wider italic uppercase">
                  {isLast
                    ? isId
                      ? '⚡ TERJUN KE B1F ›'
                      : '⚡ DEPLOY TO B1F ›'
                    : isId
                      ? 'LANJUT ›'
                      : 'NEXT ›'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === 3. TRAINING COMPLETE MINI REWARD POPUP (+300 GEMS) ===
  if (stage === 'reward_popup') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tutorial Complete Reward"
        className="pointer-events-auto absolute inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      >
        <div className="p5-zine-shell nt-modal-in w-full max-w-[336px] overflow-hidden text-white">
          <div className="p5-zine-header px-3 py-2.5 text-center">
            <div className="ctr-font-mono text-[8px] font-black tracking-[0.2em] text-[#00e5ff] uppercase">
              ✦ {isId ? 'LATIHAN SELESAI' : 'BRIEFING COMPLETE'} ✦
            </div>
            <h2 className="ns-font-comic mt-1 text-[16px] leading-none font-black text-[#f3e600] italic uppercase">
              {isId ? 'BONUS COMMANDER BARU!' : 'ROOKIE COMMANDER BONUS!'}
            </h2>
          </div>

          <div className="flex flex-col items-center px-4 pt-4 pb-4 text-center">
            <div className="relative flex h-20 w-20 items-center justify-center border-2 border-[#00e5ff] bg-[#0a1829] shadow-[3.5px_3.5px_0_#e6002e]">
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                alt="Gems"
                className="h-14 w-14 object-contain drop-shadow-[0_4px_10px_rgba(0,229,255,0.7)]"
              />
            </div>

            <div className="ns-font-comic mt-3 text-[22px] leading-none font-black text-[#00e5ff] italic">
              +{TUTORIAL_COMPLETION_GEMS} GEMS
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-slate-200">
              {isId
                ? 'Kamu siap menaklukkan Megatower! Kembali ke Lobby dan gunakan Gems ini di tab GACHA untuk Summon pertamamu!'
                : 'You are ready to conquer the Megatower! Return to Lobby and spend these Gems in the GACHA tab for your first Summon!'}
            </p>

            <button
              type="button"
              onClick={controller.dismissTutorialReward}
              className="mt-4 inline-flex h-10 w-full -skew-x-8 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:brightness-105 active:scale-95"
            >
              <span className="ns-font-comic skew-x-8 text-[12px] leading-none font-black tracking-wider italic uppercase">
                {isId ? 'KEMBALI KE LOBBY ›' : 'RETURN TO LOBBY ›'}
              </span>
            </button>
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
        <div className="pointer-events-none absolute inset-x-2.5 bottom-[72px] z-[45]">
          <div className="p5-zine-panel pointer-events-auto flex items-center gap-2.5 px-2.5 py-2 text-white shadow-[4px_4px_0_#050508]" style={{ borderLeft: `4px solid ${tip.accent}` }}>
            <img
              src={chibiIdleUrl(tip.speakerId)}
              alt={tip.speakerName}
              className="h-10 w-10 shrink-0 rounded-none border border-white/25 bg-[#0a0e18] object-contain"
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
