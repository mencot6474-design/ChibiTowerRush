import { useState, type CSSProperties } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import type { LoginClaimResult, LoginRewardDef, MetaSaveState } from '../../game/GameTypes';
import { SEVEN_DAY_LOGIN_REWARDS, getSevenDayLoginStatus } from '../../game/MetaEngine';
import type { ComboBookLang } from './ComboBookData';
import { EquipmentIcon, SkillIcon } from './Icons';
import { ModalBackdrop } from './Modal';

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

interface LoginRewardModalProps {
  open: boolean;
  save: MetaSaveState;
  lastClaim: LoginClaimResult | null;
  lang?: ComboBookLang;
  onChangeLang?: (lang: ComboBookLang) => void;
  onClaim: () => void;
  onDismissClaim: () => void;
  onClose: () => void;
}

function formatCompactLines(reward: LoginRewardDef, lang: ComboBookLang): { main: string; sub: string } {
  if (reward.day === 1) {
    return { main: '1,000 G', sub: '+150 GEMS' };
  }
  if (reward.day === 2) {
    return { main: '1,500 G', sub: '+100E · 10S' };
  }
  if (reward.day === 3) {
    return { main: lang === 'id' ? 'SKILL ★4' : '★4 SKILL', sub: '+250 GEMS' };
  }
  if (reward.day === 4) {
    return { main: lang === 'id' ? 'GEAR ★4' : '★4 GEAR', sub: '+2,000 G' };
  }
  if (reward.day === 5) {
    return { main: '300 GEMS', sub: '+150E · 15S' };
  }
  if (reward.day === 6) {
    return { main: lang === 'id' ? 'GEAR ★5' : '★5 MYTHIC', sub: '+2,500 G' };
  }
  return {
    main: lang === 'id' ? 'CHIBI ★5 PASTI!' : 'GUARANTEED ★5 CHIBI!',
    sub: '+500 GEMS · +3,000 GOLD',
  };
}

export function LoginRewardModal({
  open,
  save,
  lastClaim,
  lang: langProp,
  onChangeLang,
  onClaim,
  onDismissClaim,
  onClose,
}: LoginRewardModalProps) {
  const [localLang, setLocalLang] = useState<ComboBookLang>(readInitialLang);
  const lang = langProp ?? localLang;

  if (!open) return null;

  const status = getSevenDayLoginStatus(save);
  const firstSix = SEVEN_DAY_LOGIN_REWARDS.slice(0, 6);
  const daySeven = SEVEN_DAY_LOGIN_REWARDS[6];
  const day7Claimed = status.claimedCount >= 7;
  const day7Available = status.canClaimToday && status.nextDay === 7;
  const day7Lines = formatCompactLines(daySeven, lang);

  const handleSetLang = (next: ComboBookLang) => {
    setLocalLang(next);
    onChangeLang?.(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  return (
    <>
      <ModalBackdrop
        onClose={onClose}
      zClass="z-50"
      paddingClass="p-2"
      ariaLabelledBy="login-event-title"
      dialogId="login-event"
      dialogClassName="p5-zine-shell nt-modal-in flex h-[min(92%,640px)] max-h-[94%] w-full max-w-[396px] desktop:max-w-[740px] desktop:h-[min(88%,540px)] flex-col overflow-hidden text-white"
    >
      {/* PERSONA 5 ROYAL RANSOM-NOTE HEADER */}
      <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-2.5 py-2">
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 -rotate-6 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[2.5px_2.5px_0_#06070b]">
            <img
              src={artUrl(ART_MANIFEST.uiKit.loginIconCalendar)}
              alt=""
              aria-hidden="true"
              className="h-8 w-8 object-contain"
            />
          </div>
          <div className="min-w-0">
            <h1
              id="login-event-title"
              aria-label="7-DAY LOGIN EVENT"
              className="ns-font-comic flex items-center gap-0.5 text-[15.5px] leading-none font-black tracking-[0.03em] text-white italic uppercase"
            >
              <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#f3e600]">7</span>
              <span className="ns-text-stroke-sm">-DAY</span>
              <span className="p5-ransom-tile ml-1 rotate-2 bg-[#ffffff] text-[#e6002e]">L</span>
              <span className="ns-text-stroke-sm">OGIN</span>
            </h1>
            <div className="ctr-font-mono mt-0.5 text-[7px] leading-none font-black tracking-[0.14em] text-[#f3e600] uppercase">
              {lang === 'id' ? 'ABSENSI PHANTOM // HADIAH 7 HARI' : 'PHANTOM CHECK-IN // 7-DAY REWARDS'}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1.5">
          <div role="group" aria-label="Login Event Language" className="flex items-center gap-1">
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
            aria-label="Close 7-Day Login"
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

      {/* STREAK PROGRESS STRIP */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-white/25 bg-[#07070c]/95 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-[18px] -skew-x-10 items-center justify-center border border-[#06070b] bg-[#f3e600] px-2 shadow-[1.5px_1.5px_0_#06070b]">
            <span className="ctr-font-mono inline-block skew-x-10 text-[8px] leading-none font-black text-[#06070b] uppercase">
              {status.claimedCount} / 7 {lang === 'id' ? 'HARI' : 'DAYS'}
            </span>
          </span>
          <span className="ctr-font-mono text-[8px] font-bold text-slate-300 uppercase">
            {status.isCompleted
              ? lang === 'id'
                ? 'EVENT SELESAI!'
                : 'EVENT COMPLETE!'
              : status.canClaimToday
                ? lang === 'id'
                  ? `HARI ${status.nextDay} SIAP KLAIM`
                  : `DAY ${status.nextDay} READY`
                : lang === 'id'
                  ? 'RESET UTC 00:00'
                  : 'RESETS UTC 00:00'}
          </span>
        </div>
        <div className="flex items-center gap-1" aria-hidden="true">
          {SEVEN_DAY_LOGIN_REWARDS.map((r) => {
            const done = r.day <= status.claimedCount;
            const current = status.canClaimToday && r.day === status.nextDay;
            return (
              <span
                key={r.day}
                className={`h-2 -skew-x-12 border border-black ${
                  done
                    ? 'w-3.5 bg-[#34d399]'
                    : current
                      ? 'w-4 animate-pulse bg-[#f3e600]'
                      : 'w-2.5 bg-white/25'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* MAIN 7-DAY REWARD CALENDAR */}
      <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 py-2.5">
        {/* DAYS 1–6 (3×2 COMIC GRID) */}
        <div className="grid grid-cols-3 gap-2">
          {firstSix.map((reward) => {
            const isClaimed = reward.day <= status.claimedCount;
            const isAvailable = status.canClaimToday && reward.day === status.nextDay;
            const lines = formatCompactLines(reward, lang);

            return (
              <button
                key={reward.day}
                type="button"
                disabled={!isAvailable}
                onClick={() => isAvailable && onClaim()}
                className={`relative flex flex-col overflow-hidden border-2 text-center shadow-[3px_3px_0_#050508] transition ${
                  isAvailable
                    ? 'cursor-pointer border-[#f3e600] bg-gradient-to-b from-[#292008] via-[#14121b] to-[#0a0c14] ring-2 ring-[#f3e600]/45 hover:-translate-y-0.5 active:scale-95'
                    : isClaimed
                      ? 'cursor-default border-[#34d399]/60 bg-[#0b1412]/90 opacity-75'
                      : 'cursor-default border-white/25 bg-[#0c101a]/95'
                }`}
              >
                {/* Top Day Header Strip */}
                <div
                  className={`flex items-center justify-between px-1.5 py-1 ${
                    isAvailable
                      ? 'bg-[#f3e600] text-[#06070b]'
                      : isClaimed
                        ? 'bg-[#103828] text-[#34d399]'
                        : 'bg-[#161c2c] text-slate-300'
                  }`}
                >
                  <span className="ctr-font-mono text-[8px] leading-none font-black uppercase">
                    DAY 0{reward.day}
                  </span>
                  {isAvailable && (
                    <span className="ctr-font-mono bg-[#e6002e] px-1 py-[1px] text-[6.5px] leading-none font-black text-white">
                      {lang === 'id' ? 'KLAIM' : 'GET'}
                    </span>
                  )}
                  {isClaimed && (
                    <span className="ctr-font-mono text-[8px] leading-none font-black text-[#34d399]">✓</span>
                  )}
                </div>

                {/* Reward Icon Showcase */}
                <div className="relative flex h-[62px] items-center justify-center p-1">
                  {isAvailable && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2 rounded-full opacity-45 blur-md"
                      style={{ background: 'radial-gradient(circle, #f3e600 0%, transparent 72%)' }}
                    />
                  )}
                  <img
                    src={artUrl(ART_MANIFEST.uiKit[reward.iconKey])}
                    alt={lines.main}
                    className={`relative z-10 h-14 w-14 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)] ${
                      isClaimed ? 'grayscale-[45%]' : ''
                    }`}
                  />
                  {isClaimed && (
                    <span className="p5-stamp ctr-font-mono absolute z-20 bg-[#06070b]/92 text-[7.5px] leading-none font-black text-[#34d399] uppercase">
                      {lang === 'id' ? 'DIKLAIM' : 'CLAIMED'}
                    </span>
                  )}
                </div>

                {/* Reward Text Footer */}
                <div className="border-t border-white/15 bg-black/75 px-1 py-1.5">
                  <div className="ns-font-comic truncate text-[9.5px] leading-none font-black text-white italic uppercase">
                    {lines.main}
                  </div>
                  <div className="ctr-font-mono mt-0.5 truncate text-[7px] leading-none font-bold text-[#00e5ff]">
                    {lines.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* DAY 7 — SOVEREIGN VAULT GRAND PRIZE BANNER CARD */}
        <button
          type="button"
          disabled={!day7Available}
          onClick={() => day7Available && onClaim()}
          className={`p5-cutin-banner relative flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
            day7Available
              ? 'cursor-pointer !border-[#f3e600] ring-2 ring-[#f3e600]/60 hover:brightness-110 active:scale-[0.99]'
              : day7Claimed
                ? 'cursor-default opacity-80'
                : 'cursor-default'
          }`}
          style={{ '--p5-accent': '#e6002e' } as CSSProperties}
        >
          <div className="relative z-10 min-w-0 flex-1 pr-2">
            <div className="flex items-center gap-1.5">
              <span className="p5-sticker-tag bg-[#f3e600] text-[#06070b]">
                <span className="ctr-font-mono skew-x-10 text-[8px] leading-none font-black tracking-wider uppercase">
                  DAY 07 // GRAND PRIZE
                </span>
              </span>
              {day7Claimed && (
                <span className="ctr-font-mono bg-[#34d399] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b] uppercase">
                  {lang === 'id' ? 'DIKLAIM ✓' : 'CLAIMED ✓'}
                </span>
              )}
            </div>

            <div className="ns-font-comic ns-text-stroke-sm mt-1.5 text-[15.5px] leading-tight font-black text-[#f3e600] italic uppercase">
              {day7Lines.main}
            </div>
            <div className="ctr-font-mono mt-1 inline-block border border-white/40 bg-black/75 px-2 py-0.5 text-[8px] leading-none font-black text-[#00e5ff]">
              {day7Lines.sub}
            </div>
          </div>

          <div className="relative z-10 flex h-[84px] w-[84px] shrink-0 items-center justify-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full opacity-55 blur-md"
              style={{ background: 'radial-gradient(circle, #f3e600 0%, #ff1e5a 55%, transparent 76%)' }}
            />
            <img
              src={artUrl(ART_MANIFEST.uiKit.loginRewardDay7)}
              alt="Day 7 Grand Prize Vault"
              className={`relative z-10 h-[84px] w-[84px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)] ${
                day7Claimed ? 'grayscale-[40%]' : ''
              }`}
            />
          </div>
        </button>
      </div>

      {/* BOTTOM TACTILE CLAIM CTA BAR */}
      <div className="shrink-0 border-t-2 border-white/25 bg-[#07070c] px-3 py-2.5">
        {status.canClaimToday && status.nextDay !== null ? (
          <button
            type="button"
            onClick={onClaim}
            className="inline-flex h-[38px] w-full -skew-x-8 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[3.5px_3.5px_0_#e6002e] transition hover:brightness-110 active:scale-[0.98]"
          >
            <span className="ns-font-comic inline-block skew-x-8 text-[13px] leading-none font-black tracking-[0.06em] italic uppercase">
              {lang === 'id'
                ? `KLAIM HADIAH HARI 0${status.nextDay}!`
                : `CLAIM DAY 0${status.nextDay} REWARD!`}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-[36px] w-full -skew-x-8 items-center justify-center border-2 border-white/45 bg-[#121624] text-slate-200 shadow-[2.5px_2.5px_0_#050508] transition hover:border-[#f3e600] hover:text-white active:scale-[0.98]"
          >
            <span className="ctr-font-mono inline-block skew-x-8 text-[9.5px] leading-none font-black tracking-[0.08em] uppercase">
              {status.isCompleted
                ? lang === 'id'
                  ? 'SEMUA 7 HARI TELAH DIKLAIM ✓'
                  : 'ALL 7 LOGIN REWARDS CLAIMED ✓'
                : lang === 'id'
                  ? 'SUDAH KLAIM HARI INI · KEMBALI BESOK (UTC 00:00)'
                  : 'CLAIMED TODAY · COME BACK TOMORROW (UTC 00:00)'}
            </span>
          </button>
        )}
      </div>
      </ModalBackdrop>

      {/* FLOATING MINI REWARD ACQUIRED POPUP (GAME-NATIVE CELEBRATION OVERLAY) */}
      {lastClaim && (
        <ModalBackdrop
          onClose={onDismissClaim}
          zClass="z-[60]"
          backdropClass="bg-black/75"
          paddingClass="p-4"
          ariaLabel="Reward Acquired"
          dialogId="login-claim-popup"
          dialogClassName="p5-zine-shell nt-modal-in flex w-full max-w-[300px] desktop:max-w-[460px] flex-col overflow-hidden text-center text-white"
        >
          {/* Compact Crimson Header Ribbon */}
          <div className="p5-zine-header flex items-center justify-center px-3 py-2">
            <span className="ns-font-comic ns-text-stroke-sm text-[15px] leading-none font-black tracking-wider text-[#f3e600] italic uppercase">
              {lang === 'id' ? `HADIAH HARI 0${lastClaim.day}!` : `DAY 0${lastClaim.day} ACQUIRED!`}
            </span>
          </div>

          {/* Focal Reward Showcase with Radial Burst */}
          <div className="relative flex flex-col items-center px-4 pt-4 pb-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2 h-28 w-28 rounded-full opacity-55 blur-xl"
              style={{
                background:
                  lastClaim.day >= 7
                    ? 'radial-gradient(circle, #f3e600 0%, #ff1e5a 55%, transparent 75%)'
                    : 'radial-gradient(circle, #f3e600 0%, #00e5ff 55%, transparent 75%)',
              }}
            />
            <div className="relative z-10 flex h-24 w-24 items-center justify-center border-2 border-[#f3e600] bg-[#080a12]/90 shadow-[4px_4px_0_#e6002e]">
              {lastClaim.grantedChibiId ? (
                <img
                  src={chibiIdleUrl(lastClaim.grantedChibiId)}
                  alt={lastClaim.grantedChibiName ?? ''}
                  className="h-22 w-22 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                />
              ) : lastClaim.grantedEquipDefId ? (
                <EquipmentIcon
                  defId={lastClaim.grantedEquipDefId}
                  className="h-20 w-20 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                />
              ) : lastClaim.grantedSkillId ? (
                <SkillIcon
                  skillId={lastClaim.grantedSkillId}
                  className="h-20 w-20 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                />
              ) : (
                <img
                  src={artUrl(ART_MANIFEST.uiKit[lastClaim.reward.iconKey])}
                  alt=""
                  className="h-20 w-20 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                />
              )}
            </div>

            {/* Reward Headline (if Gear/Skill/Chibi dropped) */}
            {(lastClaim.grantedChibiName || lastClaim.grantedEquipName || lastClaim.grantedSkillName) && (
              <div className="relative z-10 mt-2.5">
                <div className="ns-font-comic text-[13.5px] leading-tight font-black text-white italic uppercase">
                  {lastClaim.grantedChibiName ?? lastClaim.grantedEquipName ?? lastClaim.grantedSkillName}
                </div>
                <span className="ctr-font-mono mt-1 inline-block border border-[#06070b] bg-[#f3e600] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b] uppercase">
                  {lastClaim.grantedChibiName
                    ? `★${lastClaim.grantedChibiRarity} CHIBI${lastClaim.grantedChibiIsNew ? ' · NEW!' : ' · +3 SHARDS'}`
                    : lastClaim.grantedEquipName
                      ? `★${lastClaim.grantedEquipRarity} SOUL GEAR`
                      : `★${lastClaim.grantedSkillRarity} SKILL`}
                </span>
              </div>
            )}

            {/* Currency Reward Pills */}
            <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {lastClaim.goldGained > 0 && (
                <span className="ctr-font-mono inline-flex items-center gap-1 border border-[#f3e600]/80 bg-[#1c1706] px-2 py-1 text-[9.5px] leading-none font-black text-[#f3e600] shadow-[2px_2px_0_#000]">
                  <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} alt="" className="h-3.5 w-3.5 object-contain" />
                  +{lastClaim.goldGained.toLocaleString('en-US')}
                </span>
              )}
              {lastClaim.gemsGained > 0 && (
                <span className="ctr-font-mono inline-flex items-center gap-1 border border-[#00e5ff]/80 bg-[#071922] px-2 py-1 text-[9.5px] leading-none font-black text-[#00e5ff] shadow-[2px_2px_0_#000]">
                  <img src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)} alt="" className="h-3.5 w-3.5 object-contain" />
                  +{lastClaim.gemsGained.toLocaleString('en-US')}
                </span>
              )}
              {lastClaim.essenceGained > 0 && (
                <span className="ctr-font-mono inline-flex items-center gap-1 border border-fuchsia-400/80 bg-[#1a0b24] px-2 py-1 text-[9.5px] leading-none font-black text-fuchsia-300 shadow-[2px_2px_0_#000]">
                  <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} alt="" className="h-3.5 w-3.5 object-contain" />
                  +{lastClaim.essenceGained}
                </span>
              )}
              {lastClaim.shardsGained > 0 && (
                <span className="ctr-font-mono inline-flex items-center gap-1 border border-white/60 bg-[#121622] px-2 py-1 text-[9.5px] leading-none font-black text-white shadow-[2px_2px_0_#000]">
                  <img src={artUrl(ART_MANIFEST.soulInherit)} alt="" className="h-3.5 w-3.5 object-contain" />
                  +{lastClaim.shardsGained}
                </span>
              )}
            </div>
          </div>

          {/* Crisp Collect / OK CTA */}
          <div className="border-t-2 border-white/20 bg-[#07070c] px-4 py-2.5">
            <button
              type="button"
              onClick={onDismissClaim}
              className="inline-flex h-[34px] w-full -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] text-[#06070b] shadow-[3px_3px_0_#e6002e] transition hover:brightness-110 active:scale-95"
            >
              <span className="ns-font-comic inline-block skew-x-10 text-[12px] leading-none font-black tracking-wider italic uppercase">
                {lang === 'id' ? 'AMBIL · OK!' : 'COLLECT · OK!'}
              </span>
            </button>
          </div>
        </ModalBackdrop>
      )}
    </>
  );
}
