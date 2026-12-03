import { useEffect, useRef, useState } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import type { MetaSaveState, TowerDifficulty } from '../../game/GameTypes';
import {
  fetchLeaderboard,
  fetchMyLeaderboardRank,
  getOrCreateLeaderboardPlayerId,
  getStoredLeaderboardNickname,
  saveStoredLeaderboardNickname,
  submitLeaderboardScore,
  type LeaderboardEntry,
} from '../../game/LeaderboardService';
import { computeMetaCombatPower } from '../../game/MetaEngine';
import { ModalBackdrop } from './Modal';

interface LeaderboardModalProps {
  open: boolean;
  save: MetaSaveState;
  defaultDifficulty?: TowerDifficulty;
  onClose: () => void;
}

function safeChibiUrl(id: string | undefined): string | null {
  if (!id) return null;
  try {
    getChibiById(id);
    return chibiIdleUrl(id);
  } catch {
    return null;
  }
}

function formatCompactCp(cp: number): string {
  if (cp >= 1_000_000) return `${(cp / 1_000_000).toFixed(1)}M`;
  if (cp >= 1_000) return `${(cp / 1_000).toFixed(1)}K`;
  return String(Math.max(0, Math.floor(cp)));
}

function ChampionPosterBanner({
  entry,
  myPlayerId,
  difficulty,
}: {
  entry: LeaderboardEntry | undefined;
  myPlayerId: string;
  difficulty: TowerDifficulty;
}) {
  const isMe = entry?.playerId === myPlayerId;
  const leadSrc = safeChibiUrl(entry?.squadChibiIds?.[0]);
  const squadIds = entry?.squadChibiIds?.slice(0, 3) ?? [];

  return (
    <div className="relative mb-2.5 aspect-[2.02/1] w-full select-none">
      {/* Painted Neo-Shibuya Champion Frame */}
      <img
        src={artUrl(ART_MANIFEST.uiKit.lbChampionFrame)}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-fill"
        style={{
          filter:
            difficulty === 'nightmare'
              ? 'drop-shadow(0 5px 12px rgba(230, 0, 46, 0.34)) drop-shadow(3px 4px 0 #050508)'
              : 'drop-shadow(0 5px 12px rgba(243, 230, 0, 0.24)) drop-shadow(3px 4px 0 #050508)',
        }}
      />

      {/* Exact Dark Interior Safe Stage (x: 10%..90.5%, y: 18%..83%) */}
      <div className="absolute top-[18%] right-[9.5%] bottom-[17%] left-[10%] z-10 flex items-stretch gap-2">
        <div aria-hidden="true" className="lb-god-rays z-0 opacity-65" />

        {/* Left Painted Hazard Pedestal & Hero Cut-In */}
        <div className="relative z-10 flex w-[41%] shrink-0 items-end justify-center pb-0.5">
          {entry && (
            <>
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[14px] left-1/2 z-[1] w-[86px] -translate-x-1/2 object-contain opacity-55"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 120 120"
                className="apex-ring-cw pointer-events-none absolute bottom-[15px] left-1/2 z-[2] h-[76px] w-[76px] -translate-x-1/2 opacity-50"
              >
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#f3e600"
                  strokeWidth="1.4"
                  strokeDasharray="10 6 3 6"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="41"
                  fill="none"
                  stroke="#00e5ff"
                  strokeWidth="1"
                  strokeDasharray="4 8"
                />
              </svg>
            </>
          )}

          {/* Floating Gold Crown */}
          <img
            src={artUrl(ART_MANIFEST.uiKit.rankCrownGold)}
            alt="Rank 1 Champion"
            className={`pointer-events-none absolute bottom-[88px] left-1/2 z-30 h-7 w-7 -translate-x-1/2 object-contain ${
              entry
                ? 'ns-mirror-float drop-shadow-[0_3px_8px_rgba(243,230,0,0.65)]'
                : 'opacity-55 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]'
            }`}
          />

          {/* Painted Hazard Podium Base */}
          <img
            src={artUrl(ART_MANIFEST.uiKit.unitsPodiumBase)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none relative z-[4] w-[96px] max-w-none object-contain drop-shadow-[0_5px_10px_rgba(0,0,0,0.95)]"
          />

          {/* Ground Contact Shadow */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[20px] left-1/2 z-[6] h-[7px] w-[38px] -translate-x-1/2 rounded-full bg-black/85 blur-[3px]"
          />

          {/* Hero Chibi Standing ON Podium Deck */}
          {entry && leadSrc ? (
            <img
              src={leadSrc}
              alt={entry.nickname}
              className="pointer-events-none absolute bottom-[19px] left-1/2 z-20 h-[68px] w-[68px] -translate-x-1/2 object-contain object-bottom drop-shadow-[0_5px_8px_rgba(0,0,0,0.95)]"
            />
          ) : (
            <div className="pointer-events-none absolute bottom-[22px] left-1/2 z-20 flex h-[52px] w-[52px] -translate-x-1/2 items-center justify-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 32 32"
                className="h-9 w-9 text-[#f3e600]/35"
                fill="currentColor"
              >
                <circle cx="16" cy="10" r="5" />
                <path d="M6 27c0-5.2 4.5-8.5 10-8.5s10 3.3 10 8.5H6z" />
              </svg>
            </div>
          )}
        </div>

        {/* Right Zine Championship Dossier */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-center gap-2 py-0.5">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="p5-sticker-tag bg-[#f3e600] px-1.5 py-[2px] text-[7px] leading-none font-black text-[#06070b] uppercase">
                #01 CHAMPION
              </span>
              {isMe && (
                <span className="p5-ransom-tile bg-[#e6002e] text-[7px] font-black text-white uppercase">
                  YOU
                </span>
              )}
            </div>

            <div className="ns-font-comic ns-text-stroke-sm mt-1 truncate text-[15px] leading-tight font-black text-white italic uppercase">
              {entry ? entry.nickname : 'THRONE VACANT'}
            </div>
          </div>

          {entry ? (
            <div className="flex flex-col gap-1.5">
              {/* Dual Floor + CP Meter */}
              <div className="flex items-center gap-1.5">
                <div className="ns-foil-apex inline-flex items-center border-2 border-[#f3e600] bg-[#06080f] px-2 py-0.5 shadow-[2px_2px_0_#000]">
                  <span className="ctr-font-mono text-[12px] leading-none font-black text-[#f3e600]">
                    B{entry.bestFloor}F
                  </span>
                </div>
                <span className="ctr-font-mono border border-white/25 bg-black/80 px-1.5 py-0.5 text-[8px] leading-none font-black text-[#67e8f9]">
                  CP {formatCompactCp(entry.combatPower)}
                </span>
              </div>

              {/* Full 3-Unit Champion Squad Strip */}
              <div className="flex items-center gap-1.5">
                {squadIds.map((cid, i) => {
                  const src = safeChibiUrl(cid);
                  if (!src) return null;
                  return (
                    <div
                      key={`${cid}-${i}`}
                      className={`flex h-7 w-7 items-center justify-center border-2 bg-[#090d17] shadow-[1.5px_1.5px_0_#000] ${
                        i === 0 ? 'border-[#f3e600]' : 'border-white/55'
                      }`}
                    >
                      <img src={src} alt="" className="h-5.5 w-5.5 object-contain" />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="ctr-font-mono border-l-2 border-[#f3e600] bg-black/65 px-2 py-1 text-[8px] leading-snug font-bold text-slate-200 uppercase">
              Clear B1F+ &amp; hit SYNC to claim the apex throne.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const RUNNER_THEMES = {
  2: {
    badge: ART_MANIFEST.uiKit.rankBadgeSilver,
    tag: '02 // VANGUARD',
    shortRank: '#02',
    textAccent: '#67e8f9',
  },
  3: {
    badge: ART_MANIFEST.uiKit.rankBadgeBronze,
    tag: '03 // CHALLENGER',
    shortRank: '#03',
    textAccent: '#fda4af',
  },
} as const;

function RunnerUpDuelCard({
  rank,
  entry,
  myPlayerId,
}: {
  rank: 2 | 3;
  entry: LeaderboardEntry | undefined;
  myPlayerId: string;
}) {
  const theme = RUNNER_THEMES[rank];
  const isMe = entry?.playerId === myPlayerId;
  const leadSrc = safeChibiUrl(entry?.squadChibiIds?.[0]);
  const subIds = entry?.squadChibiIds?.slice(1, 3) ?? [];

  return (
    <div className="relative aspect-[2.65/1] w-full select-none">
      <img
        src={artUrl(ART_MANIFEST.uiKit.lbDuelFrame)}
        alt=""
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-0 h-full w-full object-fill ${
          entry ? '' : 'opacity-75'
        }`}
        style={{
          filter: isMe
            ? 'drop-shadow(0 0 8px rgba(243, 230, 0, 0.45)) drop-shadow(2px 3px 0 #050508)'
            : 'drop-shadow(2px 3px 0 #050508)',
        }}
      />

      {/* Rank Crest Anchored Cleanly on Top-Left Armor Bevel */}
      <img
        src={artUrl(theme.badge)}
        alt={`Rank ${rank}`}
        className={`pointer-events-none absolute -top-1 left-0.5 z-30 h-5 w-5 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
          entry ? '' : 'opacity-75'
        }`}
      />

      {/* Left Portrait Bay (Measured inner dark box: x 8.5%..29%, y 24%..79%) */}
      <div className="pointer-events-none absolute top-[24%] left-[8.5%] z-10 flex h-[55%] w-[20.5%] items-center justify-center overflow-hidden p-0.5">
        {entry && leadSrc ? (
          <img
            src={leadSrc}
            alt={entry.nickname}
            className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
          />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 32 32"
            className="h-5 w-5 text-white/22"
            fill="currentColor"
          >
            <circle cx="16" cy="10" r="5" />
            <path d="M6 27c0-5.2 4.5-8.5 10-8.5s10 3.3 10 8.5H6z" />
          </svg>
        )}
      </div>

      {/* Top-Right Nameplate Slot (Measured inner dark slot: x 35%..91%, y 21.5%..47.5%) */}
      <div className="absolute top-[21.5%] left-[35%] z-20 flex h-[26%] w-[56%] items-center gap-1 px-1.5">
        <span
          className="ns-font-comic shrink-0 text-[8.5px] leading-none font-black italic"
          style={{ color: theme.textAccent }}
        >
          {theme.shortRank}
        </span>
        <span className="min-w-0 flex-1 truncate text-[8.5px] leading-none font-black text-white uppercase">
          {entry ? entry.nickname : 'VACANT'}
        </span>
        {isMe && (
          <span className="ctr-font-mono shrink-0 bg-[#f3e600] px-0.5 text-[5.5px] font-black text-[#06070b]">
            YOU
          </span>
        )}
      </div>

      {/* Bottom-Right Stats & Squad Bay (Measured open area: x 33.5%..89%, y 56%..83%) */}
      <div className="absolute top-[56%] left-[33.5%] z-20 flex h-[27%] w-[55.5%] items-center justify-between gap-1 px-1">
        {entry ? (
          <>
            <div className="flex items-baseline gap-1">
              <span
                className="ctr-font-mono text-[9.5px] leading-none font-black"
                style={{ color: theme.textAccent }}
              >
                B{entry.bestFloor}F
              </span>
              <span className="ctr-font-mono text-[6.5px] leading-none font-bold text-slate-300">
                {formatCompactCp(entry.combatPower)}
              </span>
            </div>

            {subIds.length > 0 && (
              <div className="flex items-center gap-0.5">
                {subIds.map((sid, i) => {
                  const src = safeChibiUrl(sid);
                  if (!src) return null;
                  return (
                    <img
                      key={`${sid}-${i}`}
                      src={src}
                      alt=""
                      className="h-4 w-4 rounded-[2px] border border-white/50 bg-[#06080f] object-contain shadow-[1px_1px_0_#000]"
                    />
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <span className="ctr-font-mono text-[6.5px] leading-none font-bold tracking-wider text-slate-400 uppercase">
            {theme.tag}
          </span>
        )}
      </div>
    </div>
  );
}

export function LeaderboardModal({
  open,
  save,
  defaultDifficulty = 'normal',
  onClose,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<TowerDifficulty>(defaultDifficulty);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [nickname, setNickname] = useState<string>(() => getStoredLeaderboardNickname());
  const [editingName, setEditingName] = useState(false);

  const loadSeqRef = useRef(0);
  const myPlayerId = getOrCreateLeaderboardPlayerId();
  const localBestFloor =
    tab === 'nightmare' ? (save.nightmareBestFloor ?? 0) : save.bestFloor;
  const myLeadUrl = safeChibiUrl(save.teamIds[0]);

  const loadBoard = async (targetTab: TowerDifficulty, bestForTab: number) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    const [res, rank] = await Promise.all([
      fetchLeaderboard(targetTab, 50),
      fetchMyLeaderboardRank(targetTab, bestForTab),
    ]);
    if (seq !== loadSeqRef.current) return;
    setEntries(res.entries);
    setError(res.error);
    setMyRank(rank);
    setLoading(false);
  };

  useEffect(() => {
    if (!open) return;
    setSyncNotice(null);
    setEditingName(false);
    void loadBoard(tab, localBestFloor);
  }, [open, tab, localBestFloor]);

  if (!open) return null;

  const handleSyncRecord = async () => {
    const cleanName = saveStoredLeaderboardNickname(nickname);
    setNickname(cleanName);
    setEditingName(false);
    if (localBestFloor < 1) {
      setSyncNotice(`Nickname "${cleanName}" saved! Clear B1F+ to enter board.`);
      return;
    }
    setSyncing(true);
    setSyncNotice(null);
    const res = await submitLeaderboardScore({
      difficulty: tab,
      bestFloor: localBestFloor,
      floorsCleared: localBestFloor,
      squadChibiIds: save.teamIds,
      combatPower: computeMetaCombatPower(save),
      nickname: cleanName,
    });
    setSyncing(false);
    if (res.ok) {
      setSyncNotice(`Synced ${tab.toUpperCase()} B${localBestFloor}F`);
      await loadBoard(tab, localBestFloor);
    } else {
      setSyncNotice(`Sync failed (${res.error ?? 'offline'})`);
    }
  };

  const podiumTop = [entries[0], entries[1], entries[2]] as const;
  const lowerRows = entries.slice(3);

  return (
    <ModalBackdrop
      onClose={onClose}
      zClass="z-50"
      ariaLabel="Global Tower Leaderboard"
      dialogId="leaderboard-modal"
      dialogClassName="p5-zine-shell lb-modal-crisp flex h-[min(92%,650px)] max-h-[94%] w-full max-w-[424px] desktop:max-w-[820px] desktop:h-[min(88%,560px)] flex-col overflow-hidden text-white"
    >
      <img
        src={artUrl(ART_MANIFEST.uiKit.gachaBgCosmic)}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover opacity-20"
      />
      <div aria-hidden="true" className="zzz-hazard-trim relative z-10 shrink-0" />

      {/* Header Ribbon (Neo-Shibuya Slash Header) */}
      <div className="p5-zine-header relative z-10 flex shrink-0 items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[2px_2px_0_#06070b]">
            <img
              src={artUrl(ART_MANIFEST.uiKit.towerBtnRank)}
              alt=""
              className="h-6 w-6 object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="p5-ransom-tile bg-[#06070b] text-[6.5px] font-black tracking-[0.14em] text-[#00e5ff] uppercase">
                TOWER // ARENA
              </span>
              <span className="ctr-font-mono text-[6.5px] font-black tracking-wider text-white/80 uppercase">
                LIVE BOARD
              </span>
            </div>
            <h2 className="ns-font-comic ns-text-stroke-sm mt-0.5 text-[15px] leading-none font-black text-[#f3e600] italic uppercase">
              GLOBAL RANKINGS
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadBoard(tab, localBestFloor)}
            aria-label="Refresh Leaderboard"
            className="ctr-font-mono flex h-8 w-8 -skew-x-6 items-center justify-center border-2 border-[#00e5ff]/85 bg-[#0b1622] text-[13px] font-black text-[#00e5ff] shadow-[2px_2px_0_#06070b] hover:bg-[#12263a] disabled:opacity-50"
          >
            <span className="skew-x-6">↻</span>
          </button>
          <button
            type="button"
            aria-label="Close Leaderboard"
            onClick={onClose}
            className="ctr-font-mono flex h-8 w-8 -skew-x-6 items-center justify-center border-2 border-white bg-[#160a10] text-[14px] font-black text-white shadow-[2px_2px_0_#06070b] hover:border-[#ff1e5a] hover:text-[#ff1e5a]"
          >
            <span className="skew-x-6">×</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher Tabs: NORMAL vs NIGHTMARE */}
      <div className="relative z-10 grid shrink-0 grid-cols-2 gap-2 border-b border-white/15 bg-[#080b13] px-3 py-2">
        {(
          [
            { id: 'normal' as const, label: 'NORMAL', best: save.bestFloor, accent: '#00e5ff' },
            {
              id: 'nightmare' as const,
              label: 'NIGHTMARE',
              best: save.nightmareBestFloor ?? 0,
              accent: '#ff1e5a',
            },
          ]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`lb-mode-tab px-2.5 py-1.5 ${
                active ? 'lb-mode-tab-active' : 'opacity-75'
              }`}
              style={
                active
                  ? ({
                      borderColor: item.accent,
                      '--p5-tab-shadow': item.accent,
                    } as Record<string, string>)
                  : undefined
              }
            >
              <span
                className="ns-font-comic skew-x-8 text-[11px] leading-none font-black italic uppercase"
                style={{ color: active ? item.accent : '#cbd5e1' }}
              >
                {item.label}
              </span>
              <span className="ctr-font-mono skew-x-8 border border-white/20 bg-[#06070b] px-1.5 py-[2px] text-[8.5px] font-black text-[#f3e600]">
                B{item.best}F
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Arena Content: Mobile = Single Scroll | Desktop = 2-Col Hall of Fame (Left Podium #1-#3 | Right #4+ Feed) */}
      <div className="ctr-scroll-region relative z-10 min-h-0 flex-1 overflow-y-auto px-3 pt-2.5 pb-2.5 desktop:flex desktop:flex-col desktop:overflow-hidden desktop:p-3.5">
        {loading ? (
          <div className="ctr-font-mono py-16 text-center text-[10px] font-black tracking-widest text-[#00e5ff] uppercase">
            LOADING {tab.toUpperCase()} ARENA DATA...
          </div>
        ) : error ? (
          <div className="border-2 border-[#ff1e5a]/80 bg-[#1a0910] p-4 text-center shadow-[3px_3px_0_#000]">
            <div className="ns-font-comic text-[13px] font-black text-[#ff1e5a] uppercase">
              SIGNAL OFFLINE
            </div>
            <p className="ctr-font-mono mt-1 text-[8.5px] leading-relaxed text-rose-100">
              {error}
            </p>
          </div>
        ) : (
          <div className="desktop:grid desktop:min-h-0 desktop:flex-1 desktop:grid-cols-[376px_1fr] desktop:gap-4">
            {/* Left Podium Column (#1 Champion + #2/#3 Duel Row) */}
            <div className="desktop:flex desktop:flex-col desktop:justify-center">
              {/* Upper Hero Zone: #1 Champion Cut-In Poster */}
              <ChampionPosterBanner
                entry={podiumTop[0]}
                myPlayerId={myPlayerId}
                difficulty={tab}
              />

              {/* Middle Zone: #2 VANGUARD vs #3 CHALLENGER Duel Row */}
              <div className="mb-3 grid grid-cols-2 gap-1.5 desktop:mb-0 desktop:gap-2">
                <RunnerUpDuelCard rank={2} entry={podiumTop[1]} myPlayerId={myPlayerId} />
                <RunnerUpDuelCard rank={3} entry={podiumTop[2]} myPlayerId={myPlayerId} />
              </div>
            </div>

            {/* Right Column: Ranks #4+ Bounty Ticket Feed */}
            <div className="desktop:flex desktop:min-h-0 desktop:flex-col desktop:border-l desktop:border-white/15 desktop:pl-4">
              {entries.length === 0 ? (
                <div className="p5-memo-strip px-3 py-2.5 text-center desktop:my-auto desktop:py-4">
                  <span className="ctr-font-mono text-[8.5px] font-black tracking-wide text-[#f3e600] uppercase">
                    Arena season open — clear B1F+ &amp; tap SYNC!
                  </span>
                </div>
              ) : lowerRows.length > 0 ? (
                <div className="flex flex-col gap-1.5 desktop:min-h-0 desktop:flex-1">
                  <div className="flex shrink-0 items-center justify-between px-0.5">
                    <span className="ctr-font-mono text-[7px] font-black tracking-[0.16em] text-white/60 uppercase desktop:text-[8px]">
                      CHALLENGER FEED // #04+
                    </span>
                    <span className="ctr-font-mono text-[7px] font-bold text-slate-400 desktop:text-[8px]">
                      {entries.length} RAIDERS
                    </span>
                  </div>
                  <div className="ctr-scroll-region flex flex-col gap-1.5 desktop:min-h-0 desktop:flex-1 desktop:overflow-y-auto desktop:pr-1">
                  {lowerRows.map((row, idx) => {
                    const rank = idx + 4;
                    const isMe = row.playerId === myPlayerId;
                    const rankStr = rank < 10 ? `0${rank}` : String(rank);
                    return (
                      <div
                        key={`${row.playerId}-${row.difficulty}`}
                        className="relative flex h-[52px] shrink-0 w-full items-center gap-2 pr-9 pl-12"
                      >
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.lbRowTicket)}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-fill"
                          style={{
                            filter: isMe
                              ? 'drop-shadow(0 0 8px rgba(243, 230, 0, 0.45)) drop-shadow(2px 2.5px 0 #050508)'
                              : 'drop-shadow(2px 2.5px 0 #050508)',
                          }}
                        />

                        <span
                          className={`ns-font-comic relative z-10 w-6 shrink-0 text-center text-[13px] leading-none font-black italic ${
                            isMe ? 'text-[#f3e600]' : 'text-slate-200'
                          }`}
                        >
                          {rankStr}
                        </span>

                        <div className="relative z-10 flex shrink-0 -space-x-1">
                          {row.squadChibiIds.slice(0, 3).map((cid, i) => {
                            const src = safeChibiUrl(cid);
                            if (!src) return null;
                            return (
                              <img
                                key={`${cid}-${i}`}
                                src={src}
                                alt=""
                                className="h-6 w-6 rounded-[3px] border border-white/45 bg-[#06070b] object-contain shadow-[1px_1px_0_#000]"
                              />
                            );
                          })}
                        </div>

                        <div className="relative z-10 min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-[10.5px] font-extrabold text-white uppercase">
                              {row.nickname}
                            </span>
                            {isMe && (
                              <span className="ctr-font-mono shrink-0 bg-[#f3e600] px-1 py-[1px] text-[6.5px] font-black text-[#06070b]">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="ctr-font-mono text-[7px] font-bold text-slate-300">
                            CP {row.combatPower.toLocaleString('en-US')}
                          </div>
                        </div>

                        <span className="ctr-font-mono relative z-10 shrink-0 border border-[#00e5ff]/60 bg-[#06080f] px-2 py-0.5 text-[10px] leading-none font-black text-[#f3e600]">
                          B{row.bestFloor}F
                        </span>
                      </div>
                    );
                  })}
                  </div>
                </div>
              ) : (
                <div className="hidden flex-1 flex-col items-center justify-center gap-2 border border-dashed border-white/15 bg-[#070a12]/70 p-4 text-center desktop:flex">
                  <span className="ctr-font-mono text-[8.5px] font-black tracking-widest text-[#00e5ff] uppercase">
                    CHALLENGER FEED // #04+
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-300">
                    {entries.length} / 3 Podium Slots Claimed — Climb higher &amp; hit SYNC to challenge!
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Player Dossier Bar */}
      <div className="relative z-20 shrink-0 border-t-2 border-[#f3e600] bg-[#07090f] px-3 py-2">
        {syncNotice && (
          <div className="ctr-font-mono mb-1.5 border-l-2 border-[#00e5ff] bg-black/70 px-2 py-0.5 text-[8px] font-bold text-[#00e5ff]">
            {syncNotice}
          </div>
        )}

        <div className="flex items-center gap-2">
          {myLeadUrl && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#f3e600] bg-[#101420] shadow-[2px_2px_0_#000]">
              <img src={myLeadUrl} alt="" className="h-8 w-8 object-contain" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            {editingName ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={nickname}
                  maxLength={16}
                  autoFocus
                  onChange={(e) => setNickname(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSyncRecord();
                  }}
                  aria-label="Edit Nickname"
                  className="ctr-font-mono h-[24px] min-w-0 flex-1 border border-[#00e5ff] bg-[#06070b] px-1.5 text-[10px] font-bold text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setNickname(saveStoredLeaderboardNickname(nickname));
                    setEditingName(false);
                  }}
                  className="ctr-font-mono h-[24px] shrink-0 bg-[#00e5ff] px-1.5 text-[8px] font-black text-[#06070b]"
                >
                  OK
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[11px] font-black text-white">{nickname}</span>
                <button
                  type="button"
                  aria-label="Edit Nickname"
                  onClick={() => setEditingName(true)}
                  className="ctr-font-mono shrink-0 border border-white/30 bg-[#121622] px-1.5 py-[1px] text-[7.5px] font-bold text-[#00e5ff] hover:border-[#00e5ff]"
                >
                  ✎ EDIT
                </button>
              </div>
            )}

            <div className="ctr-font-mono mt-0.5 flex items-center gap-2 text-[8px] font-bold text-slate-300">
              <span>
                BEST:{' '}
                <b className="text-[#f3e600]">{localBestFloor > 0 ? `B${localBestFloor}F` : '--'}</b>
              </span>
              <span className="text-[#00e5ff]">
                {myRank ? `RANK #${myRank}` : 'UNRANKED'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncRecord()}
            className="ctr-font-mono h-[32px] shrink-0 -skew-x-8 border-2 border-[#06070b] bg-[#f3e600] px-3 text-[9.5px] font-black text-[#06070b] uppercase shadow-[2.5px_2.5px_0_#e6002e] hover:bg-[#fff24d] disabled:opacity-50"
          >
            <span className="inline-block skew-x-8">{syncing ? 'SYNC...' : 'SYNC ›'}</span>
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}
