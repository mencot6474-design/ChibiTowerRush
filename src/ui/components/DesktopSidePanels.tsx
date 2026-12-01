import { useSyncExternalStore } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { assetUrl } from '../../game/AssetUrl';
import { getChibiById } from '../../game/ChibiCatalog';
import type { StatArchetype } from '../../game/GameTypes';
import { getChapterModifier } from '../../game/TowerRunEngine';
import type { GameController } from '../GameStore';

const STAT_META: Record<StatArchetype, { hex: string; label: string }> = {
  STR: { hex: '#ff5268', label: 'Power' },
  AGI: { hex: '#f3e600', label: 'Speed' },
  INT: { hex: '#c084fc', label: 'Arcane' },
  MHP: { hex: '#00e5ff', label: 'Guard' },
};

/**
 * Widescreen Desktop Side-Framing (hidden completely on mobile portrait < 900px).
 * Eliminates empty black bars on PC/Chromebook (CrazyGames 16:9 iframes & 1080p monitors)
 * with a live blurred world backdrop, real keyboard hotkeys, combo cheat-sheet, and live squad telemetry.
 */
export function DesktopSidePanels({ controller }: { controller: GameController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const { save, run, lobbyUi } = snap;
  const inCombat = Boolean(run && run.phase === 'combat' && run.combat);
  const inPicker = Boolean(run && run.phase === 'picker');
  const backdropFile = run ? `worlds/${run.backdropId}.webp` : 'worlds/lobby-sanctum.webp';
  const chapterMod = run ? getChapterModifier(run.backdropId) : null;

  const squadIds = run ? run.slots.map((s) => s.chibiId) : save.teamIds;
  const activeSlotIdx = inCombat && run?.combat ? run.combat.activeSlotIndex : 0;
  const phaseLabel = inCombat
    ? `BATTLE · B${run!.floor}F`
    : inPicker
      ? `CHOOSE PATH · B${run!.floor}F`
      : run
        ? `TOWER RUN · B${run.floor}F`
        : `LOBBY · ${lobbyUi.tab.toUpperCase()}`;

  const canMultiSummon = !run && save.gems >= 1500;

  return (
    <div
      aria-label="Desktop command frame"
      className="ctr-desktop-frame"
    >
      {/* Full-bleed blurred world ambience behind #stageShell (zero dead black void!) */}
      <img
        src={assetUrl(backdropFile)}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-[22px] saturate-125 transition-opacity duration-500"
      />
      <div aria-hidden="true" className="ctr-desktop-scrim pointer-events-none absolute inset-0" />

      {/* Left Wing: Game Identity, Real PC Keyboard Controls & 4-Stat Combo Guide */}
      <aside className="ctr-desktop-wing ctr-desktop-wing-left">
        <div className="ctr-desktop-card flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <img
              src={artUrl(ART_MANIFEST.uiKit.logo)}
              alt="Chibi Tower Rush"
              className="h-9 w-auto object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.9)]"
            />
            <span className="ctr-font-mono inline-flex shrink-0 -skew-x-10 border border-[#06070b] bg-[#f3e600] px-1.5 py-[2px] text-[7.5px] leading-none font-black text-[#06070b] uppercase shadow-[2px_2px_0_#e6002e]">
              <span className="skew-x-10">{phaseLabel}</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug font-medium text-slate-300">
            Chain 4-Stat combos, tag-in Chibis mid-turn, and climb to B120F.
          </p>
        </div>

        {/* Keyboard Controls Card (100% matched to GameStore.ts handleKeyDown) */}
        <div className="ctr-desktop-card">
          <div className="mb-1.5 flex items-center justify-between border-b border-white/12 pb-1">
            <span className="ns-font-comic text-[10.5px] tracking-wider text-[#00e5ff] uppercase">
              PC CONTROLS
            </span>
            <span className="ctr-font-mono text-[7.5px] font-black text-slate-400 uppercase">
              MOUSE OR KEYS
            </span>
          </div>
          <ul className="flex flex-col gap-1.5 text-[10px]">
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-200">Cast Skills 1–4</span>
              <span className="flex items-center gap-0.5">
                {['Q', 'W', 'A', 'S'].map((k) => (
                  <kbd key={k} className="ctr-keycap">
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-200">Basic Strike</span>
              <kbd className="ctr-keycap px-1.5">SPACE</kbd>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-200">{inPicker ? 'Pick Gate 1–3' : 'Swap Chibi'}</span>
              <span className="flex items-center gap-0.5">
                {['1', '2', '3'].map((k) => (
                  <kbd key={k} className="ctr-keycap">
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-200">End Turn</span>
              <span className="flex items-center gap-0.5">
                <kbd className="ctr-keycap">E</kbd>
                <span className="text-[8px] text-slate-500">/</span>
                <kbd className="ctr-keycap px-1">ENTER</kbd>
              </span>
            </li>
          </ul>
        </div>

        {/* 4-Stat Combo Cheat-Sheet (compactly hidden on very short iframes <= 540px) */}
        <div className="ctr-desktop-card ctr-desktop-hide-short">
          <div className="mb-1.5 flex items-center justify-between border-b border-white/12 pb-1">
            <span className="ns-font-comic text-[10.5px] tracking-wider text-[#f3e600] uppercase">
              COMBO PROTOCOL
            </span>
            <span className="ctr-font-mono text-[7.5px] font-black text-emerald-300 uppercase">
              +DMG &amp; -1 CD
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(['STR', 'AGI', 'INT', 'MHP'] as const).map((stat) => (
              <div
                key={stat}
                className="flex flex-col items-center border border-white/12 bg-[#070910]/90 py-1 text-center"
              >
                <span
                  className="ctr-font-mono text-[8.5px] leading-none font-black"
                  style={{ color: STAT_META[stat].hex }}
                >
                  {stat}
                </span>
                <span className="mt-0.5 text-[7.5px] leading-none text-slate-400">
                  {STAT_META[stat].label}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex flex-col gap-0.5 text-[9.5px] leading-tight text-slate-300">
            <div>
              <span className="font-black text-[#f3e600]">• 1st Swap / Turn:</span> FREE (0 AP) + Cross Combo!
            </div>
            <div>
              <span className="font-black text-[#00e5ff]">• Chain Same Stat:</span> Boosts damage &amp; cuts CD.
            </div>
          </div>
        </div>
      </aside>

      {/* Center spacer mirrors #stageShell width */}
      <div className="ctr-desktop-center-gap pointer-events-none shrink-0" aria-hidden="true" />

      {/* Right Wing: Live Squad Roster, Wallet & Instant Summon Callout */}
      <aside className="ctr-desktop-wing ctr-desktop-wing-right">
        {/* Live Wallet & Record Card */}
        <div className="ctr-desktop-card">
          <div className="mb-1.5 flex items-center justify-between border-b border-white/12 pb-1">
            <span className="ns-font-comic text-[10.5px] tracking-wider text-white uppercase">
              COMMANDER STATUS
            </span>
            <span className="ctr-font-mono text-[8px] font-black text-[#f3e600] uppercase">
              BEST B{Math.max(1, save.bestFloor)}F
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center gap-1.5 border border-white/15 bg-[#070910]/90 px-2 py-1.5">
              <img
                src={artUrl(ART_MANIFEST.currencies.gem)}
                alt=""
                className="h-4 w-4 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <div className="ctr-font-mono truncate text-[11px] leading-none font-black text-[#00e5ff]">
                  {save.gems.toLocaleString('en-US')}
                </div>
                <div className="text-[7.5px] font-bold tracking-wider text-slate-400 uppercase">GEMS</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 border border-white/15 bg-[#070910]/90 px-2 py-1.5">
              <img
                src={artUrl(ART_MANIFEST.currencies.gold)}
                alt=""
                className="h-4 w-4 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <div className="ctr-font-mono truncate text-[11px] leading-none font-black text-[#f3e600]">
                  {save.gold.toLocaleString('en-US')}
                </div>
                <div className="text-[7.5px] font-bold tracking-wider text-slate-400 uppercase">GOLD</div>
              </div>
            </div>
          </div>
        </div>

        {/* Active 3-Chibi Squad Card */}
        <div className="ctr-desktop-card">
          <div className="mb-1.5 flex items-center justify-between border-b border-white/12 pb-1">
            <span className="ns-font-comic text-[10.5px] tracking-wider text-white uppercase">
              ACTIVE SQUAD
            </span>
            <span className="ctr-font-mono text-[7.5px] font-black text-slate-400 uppercase">
              {run ? `LV ${run.runLevel}` : `${Object.keys(save.owned).length} UNITS`}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {squadIds.map((cid, idx) => {
              const def = getChibiById(cid);
              const owned = save.owned[cid];
              const isLead = idx === activeSlotIdx;
              const statHex = STAT_META[def.archetype].hex;
              return (
                <div
                  key={`${idx}-${cid}`}
                  className={`flex items-center gap-2 border px-1.5 py-1 ${
                    isLead
                      ? 'border-[#f3e600]/85 bg-[#151a2b]/95'
                      : 'border-white/12 bg-[#070910]/85'
                  }`}
                  style={{ borderLeftWidth: '3px', borderLeftColor: statHex }}
                >
                  <img
                    src={chibiIdleUrl(cid)}
                    alt={def.name}
                    className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="ns-font-comic truncate text-[10px] leading-none text-white uppercase">
                      {def.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span
                        className="ctr-font-mono text-[7.5px] leading-none font-black uppercase"
                        style={{ color: statHex }}
                      >
                        {def.archetype}
                      </span>
                      <span className="ctr-font-mono text-[7.5px] leading-none font-black text-[#f3e600]">
                        ★{owned?.stars ?? def.rarity}
                      </span>
                      {isLead && (
                        <span className="ctr-font-mono ml-auto bg-[#f3e600] px-1 py-[1px] text-[6.5px] leading-none font-black text-[#06070b] uppercase">
                          LEAD
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Context Action Card: Gacha Ready in Lobby OR Live Chapter Intel in Run */}
        {canMultiSummon ? (
          <button
            type="button"
            onClick={() => {
              controller.changeTab('gacha');
              controller.selectGachaCategory('unit');
              controller.selectGachaBanner('premium');
            }}
            className="ctr-desktop-card ctr-desktop-gacha-cta pointer-events-auto cursor-pointer text-left transition hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="ctr-font-mono text-[8px] font-black tracking-wider text-[#f3e600] uppercase">
                  ✦ {Math.floor(save.gems / 1500)}× TEN-PULL READY
                </div>
                <div className="ns-font-comic mt-0.5 text-[13px] leading-none text-white uppercase">
                  SUMMON NEW CHIBIS ›
                </div>
              </div>
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                alt=""
                className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(0,229,255,0.7)]"
              />
            </div>
          </button>
        ) : run && chapterMod ? (
          <div className="ctr-desktop-card ctr-desktop-hide-short">
            <div className="ctr-font-mono text-[8px] font-black tracking-wider text-[#00e5ff] uppercase">
              CHAPTER {run.chapter} · {chapterMod.name}
            </div>
            <div className="mt-1 text-[10px] leading-snug font-semibold text-slate-200">
              {chapterMod.summary}
            </div>
            <div className="ctr-font-mono mt-1.5 flex items-center justify-between border-t border-white/10 pt-1 text-[8px] font-bold text-slate-400 uppercase">
              <span>RELICS: {run.relicIds.length}</span>
              <span>RUN GOLD: {run.gold.toLocaleString('en-US')}</span>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
