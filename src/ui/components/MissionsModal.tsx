import { useState } from 'react';
import { ART_MANIFEST, artUrl } from '../../game/ArtManifest';
import type { DailyMissionId, MetaSaveState } from '../../game/GameTypes';
import { getDailyMissionsStatus, getUtcLoginDateKey } from '../../game/MetaEngine';
import type { ComboBookLang } from './ComboBookData';
import { ModalBackdrop } from './Modal';

const LANG_STORAGE_KEY = 'ctr_missions_lang';

function readInitialLang(): ComboBookLang {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

const MISSION_ICON: Record<DailyMissionId, string> = {
  clear_floors: ART_MANIFEST.rooms.combat,
  defeat_boss: ART_MANIFEST.rooms.boss,
  combat_actions: ART_MANIFEST.uiKit.iconSkills,
  upgrade_or_summon: ART_MANIFEST.uiKit.iconForge,
};

const MISSION_SHORT_TITLE: Record<DailyMissionId, { en: string; id: string }> = {
  clear_floors: { en: '10 TOWER FLOORS', id: '10 LANTAI TOWER' },
  defeat_boss: { en: '1 SECTOR BOSS', id: '1 BOSS SEKTOR' },
  combat_actions: { en: '15 SKILLS / TAGS', id: '15 SKILL / TAG' },
  upgrade_or_summon: { en: 'UPGRADE / SUMMON', id: 'UPGRADE / GACHA' },
};

interface MissionsModalProps {
  open: boolean;
  save: MetaSaveState;
  lang?: ComboBookLang;
  onChangeLang?: (lang: ComboBookLang) => void;
  onClaimMission: (id: DailyMissionId) => void;
  onClaimAll: () => void;
  onClose: () => void;
}

export function MissionsModal({
  open,
  save,
  lang: langProp,
  onChangeLang,
  onClaimMission,
  onClaimAll,
  onClose,
}: MissionsModalProps) {
  const [localLang, setLocalLang] = useState<ComboBookLang>(readInitialLang);
  const lang = langProp ?? localLang;

  if (!open) return null;

  const todayUtc = getUtcLoginDateKey();
  const missions = getDailyMissionsStatus(save, todayUtc);
  const completedCount = missions.filter((m) => m.completed).length;
  const claimableCount = missions.filter((m) => m.claimable).length;

  const handleSetLang = (next: ComboBookLang) => {
    setLocalLang(next);
    onChangeLang?.(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  return (
    <ModalBackdrop
      onClose={onClose}
      zClass="z-50"
      paddingClass="p-2.5"
      ariaLabelledBy="missions-modal-title"
      dialogId="missions-modal"
      dialogClassName="p5-zine-shell nt-modal-in flex h-auto max-h-[92%] w-full max-w-[420px] desktop:max-w-[780px] flex-col overflow-hidden text-white"
    >
      {/* PERSONA 5 ZINE HEADER */}
      <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-2.5 py-2">
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[2.5px_2.5px_0_#06070b]">
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerBtnDaily)}
              alt=""
              aria-hidden="true"
              className="h-7 w-7 object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1
              id="missions-modal-title"
              aria-label="DAILY QUESTS"
              className="ns-font-comic flex items-center gap-0.5 text-[16px] leading-none font-black tracking-[0.03em] text-white italic uppercase"
            >
              <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#f3e600]">D</span>
              <span className="ns-text-stroke-sm">AILY</span>
              <span className="p5-ransom-tile ml-1 rotate-2 bg-[#ffffff] text-[#e6002e]">Q</span>
              <span className="ns-text-stroke-sm">UESTS</span>
            </h1>
            <div className="ctr-font-mono mt-0.5 truncate text-[7px] leading-none font-black tracking-[0.12em] text-[#f3e600] uppercase">
              UTC {todayUtc} // {completedCount}/{missions.length} DONE
            </div>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <div role="group" aria-label="Missions Language" className="flex items-center gap-1">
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
                      : 'border-white/55 bg-[#0d1018] text-white hover:border-[#f3e600]'
                  }`}
                >
                  <span className="inline-block skew-x-10 leading-none">{code}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Close Missions"
            onClick={onClose}
            className="ctr-touch-expand relative flex h-8 w-8 shrink-0 items-center justify-center transition-[transform,filter] duration-100 hover:-translate-y-0.5 hover:brightness-115 active:scale-90"
          >
            <img
              src={artUrl(ART_MANIFEST.uiKit.loadoutBtnClose)}
              alt="Close"
              className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
            />
          </button>
        </div>
      </div>

      {/* MISSION LIST */}
      <div className="ctr-scroll-region min-h-0 flex-1 space-y-2 overflow-y-auto px-2.5 py-2.5 desktop:grid desktop:grid-cols-2 desktop:gap-2.5 desktop:space-y-0 desktop:px-3.5 desktop:py-3">
        {missions.map((m) => {
          const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
          return (
            <div
              key={m.id}
              aria-label={lang === 'id' ? m.titleId : m.titleEn}
              className={`p5-zine-panel p-2 ${m.claimable ? '!border-[#f3e600]' : m.claimed ? 'opacity-65' : ''}`}
            >
              <div className="flex items-center justify-between gap-2 pr-1">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 -skew-x-6 items-center justify-center border-2 border-white/25 bg-[#090c14] shadow-[2px_2px_0_#000]">
                    <img
                      src={artUrl(MISSION_ICON[m.id])}
                      alt=""
                      className="h-6 w-6 skew-x-6 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="ns-font-comic truncate text-[11.5px] leading-tight font-black text-white uppercase">
                      {MISSION_SHORT_TITLE[m.id][lang]}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {m.gemsReward > 0 && (
                        <span className="ctr-font-mono inline-flex items-center gap-1 border border-[#00e5ff]/45 bg-black/75 px-1.5 py-0.5 text-[8px] font-black text-[#00e5ff]">
                          <img src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)} alt="" className="h-3 w-3 object-contain" />
                          +{m.gemsReward}
                        </span>
                      )}
                      {m.goldReward > 0 && (
                        <span className="ctr-font-mono inline-flex items-center gap-1 border border-[#f3e600]/45 bg-black/75 px-1.5 py-0.5 text-[8px] font-black text-[#f3e600]">
                          <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} alt="" className="h-3 w-3 object-contain" />
                          +{m.goldReward.toLocaleString('en-US')}
                        </span>
                      )}
                      {m.essenceReward > 0 && (
                        <span className="ctr-font-mono inline-flex items-center gap-1 border border-fuchsia-400/45 bg-black/75 px-1.5 py-0.5 text-[8px] font-black text-fuchsia-300">
                          <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} alt="" className="h-3 w-3 object-contain" />
                          +{m.essenceReward}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {m.claimed ? (
                  <span className="ctr-font-mono shrink-0 border border-emerald-400/50 bg-emerald-500/15 px-2 py-1 text-[8px] font-black text-emerald-300 uppercase">
                    {lang === 'id' ? 'KLAIM ✓' : 'CLAIMED'}
                  </span>
                ) : m.claimable ? (
                  <button
                    type="button"
                    onClick={() => onClaimMission(m.id)}
                    className="ctr-font-mono shrink-0 -skew-x-10 border-2 border-[#06070b] bg-[#f3e600] px-2.5 py-1 text-[8.5px] leading-none font-black text-[#06070b] shadow-[2px_2px_0_#e6002e] active:scale-95"
                  >
                    <span className="inline-block skew-x-10">{lang === 'id' ? 'KLAIM' : 'CLAIM'}</span>
                  </button>
                ) : (
                  <span className="ctr-font-mono shrink-0 border border-white/25 bg-black/75 px-2 py-1 text-[8px] font-black text-slate-300">
                    {m.progress}/{m.target}
                  </span>
                )}
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden border border-white/25 bg-[#05060a]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: m.claimed ? '#34d399' : m.claimable ? '#f3e600' : '#00e5ff',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* FOOTER BAR */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-white/25 bg-[#07070c] px-3 py-2">
        <span className="ctr-font-mono text-[8px] font-bold text-slate-300 uppercase">
          {lang === 'id' ? 'RESET HARIAN 00:00 UTC' : 'RESETS DAILY 00:00 UTC'}
        </span>
        <button
          type="button"
          disabled={claimableCount === 0}
          onClick={onClaimAll}
          className={`inline-flex h-[30px] -skew-x-10 items-center justify-center border-2 px-3 text-[9px] font-black uppercase shadow-[2.5px_2.5px_0_#050508] transition ${
            claimableCount > 0
              ? 'border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[2.5px_2.5px_0_#e6002e] hover:brightness-110 active:scale-95'
              : 'cursor-not-allowed border-white/20 bg-[#0d1018] text-slate-500 opacity-60'
          }`}
        >
          <span className="ctr-font-mono skew-x-10 leading-none">
            {lang === 'id' ? `KLAIM SEMUA (${claimableCount})` : `CLAIM ALL (${claimableCount})`}
          </span>
        </button>
      </div>
    </ModalBackdrop>
  );
}
