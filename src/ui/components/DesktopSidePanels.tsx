import { useSyncExternalStore } from 'react';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { assetUrl } from '../../game/AssetUrl';
import { getChibiById } from '../../game/ChibiCatalog';
import type { StatArchetype } from '../../game/GameTypes';
import { getChapterModifier } from '../../game/TowerRunEngine';
import type { GameController } from '../GameStore';

const STAT_META: Record<StatArchetype, { hex: string; icon: string }> = {
  STR: { hex: '#ff5268', icon: ART_MANIFEST.stats.STR },
  AGI: { hex: '#f3e600', icon: ART_MANIFEST.stats.AGI },
  INT: { hex: '#c084fc', icon: ART_MANIFEST.stats.INT },
  MHP: { hex: '#00e5ff', icon: ART_MANIFEST.stats.MHP },
};

const TOWER_MILESTONES = [1, 10, 50, 100, 120] as const;

/**
 * Widescreen Desktop Cinema / Arcade Frame (hidden completely on mobile portrait < 900px).
 * Replaces static boxed dashboard cards with floating slanted game crests, visual floor rail,
 * interactive squad portrait plates, and glowing summon/chapter callouts.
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
    ? `B${run!.floor}F`
    : inPicker
      ? `PICK · B${run!.floor}F`
      : run
        ? `RUN · B${run.floor}F`
        : lobbyUi.tab.toUpperCase();

  const canMultiSummon = !run && save.gems >= 1500;
  const bestFloor = Math.max(1, save.bestFloor);

  return (
    <div aria-label="Desktop command frame" className="ctr-desktop-frame">
      {/* Full-bleed blurred world ambience behind #stageShell (zero dead black void!) */}
      <img
        src={assetUrl(backdropFile)}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-[20px] saturate-130 transition-opacity duration-500"
      />
      <div aria-hidden="true" className="ctr-desktop-scrim pointer-events-none absolute inset-0" />

      {/* Subtle Arcade Bezel Corner Brackets */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-4 left-4 h-7 w-7 border-t-2 border-l-2 border-[#00e5ff]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-4 bottom-4 h-7 w-7 border-r-2 border-b-2 border-[#f3e600]/45"
      />

      {/* Left Wing: Floating Game Logo Crest, Visual Tower Climb Rail & Elemental/Hotkey Strip */}
      <aside className="ctr-desktop-wing ctr-desktop-wing-left">
        {/* Open Logo Crest (no heavy rectangular card wall) */}
        <div className="relative flex items-center justify-between gap-2 border-b-2 border-[#f3e600]/65 pb-2.5 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]">
          <img
            src={artUrl(ART_MANIFEST.uiKit.logo)}
            alt="Chibi Tower Rush"
            className="h-10 w-auto object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)]"
          />
          <div className="flex flex-col items-end gap-1">
            <span className="ctr-font-mono inline-flex shrink-0 -skew-x-10 border border-[#06070b] bg-[#f3e600] px-2 py-[3px] text-[8px] leading-none font-black text-[#06070b] uppercase shadow-[2px_2px_0_#e6002e]">
              <span className="skew-x-10">{phaseLabel}</span>
            </span>
            <span className="ctr-font-mono text-[8px] leading-none font-black text-[#00e5ff] uppercase drop-shadow-[0_1px_3px_#000]">
              BEST B{bestFloor}F
            </span>
          </div>
        </div>

        {/* Visual Tower Milestone Climb Rail (B1F -> B120F) */}
        <div className="ctr-desktop-hide-short flex flex-col gap-1.5 py-1">
          <div className="flex items-center justify-between px-0.5">
            {TOWER_MILESTONES.map((fl) => {
              const reached = bestFloor >= fl;
              const isCurrent = run ? run.floor >= fl : reached;
              return (
                <div key={fl} className="flex flex-col items-center gap-1">
                  <span
                    className={`h-2.5 w-2.5 -skew-x-12 border border-black transition-all ${
                      isCurrent
                        ? 'bg-[#f3e600] shadow-[0_0_8px_rgba(243,230,0,0.8)]'
                        : 'bg-[#101624]/90 opacity-60'
                    }`}
                  />
                  <span
                    className={`ctr-font-mono text-[7px] leading-none font-black ${
                      isCurrent ? 'text-[#f3e600]' : 'text-slate-400'
                    }`}
                  >
                    B{fl}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="h-[3px] w-full overflow-hidden bg-white/15">
            <div
              className="h-full bg-gradient-to-r from-[#00e5ff] via-[#f3e600] to-[#ff1e5a]"
              style={{ width: `${Math.min(100, Math.max(6, Math.round((bestFloor / 120) * 100)))}%` }}
            />
          </div>
        </div>

        {/* Floating Arcade Keycaps (Run) OR Floating 4-Stat Emblems (Lobby) */}
        {run ? (
          <div className="ctr-desktop-hide-short grid grid-cols-2 gap-1.5 pt-1">
            <div className="flex items-center justify-between gap-1 border-l-2 border-[#00e5ff] bg-[#070a14]/70 px-2 py-1.5">
              <span className="ctr-font-mono text-[7.5px] font-black text-slate-200 uppercase">SKILL</span>
              <span className="flex items-center gap-0.5">
                {['Q', 'W', 'A', 'S'].map((k) => (
                  <kbd key={k} className="ctr-keycap !h-[16px] !min-w-[15px] !text-[7.5px]">
                    {k}
                  </kbd>
                ))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 border-l-2 border-[#f3e600] bg-[#070a14]/70 px-2 py-1.5">
              <span className="ctr-font-mono text-[7.5px] font-black text-slate-200 uppercase">ATTACK</span>
              <kbd className="ctr-keycap !h-[16px] !px-1 !text-[7.5px]">SPACE</kbd>
            </div>
            <div className="flex items-center justify-between gap-1 border-l-2 border-[#c084fc] bg-[#070a14]/70 px-2 py-1.5">
              <span className="ctr-font-mono text-[7.5px] font-black text-slate-200 uppercase">
                {inPicker ? 'GATE' : 'SWAP'}
              </span>
              <span className="flex items-center gap-0.5">
                {['1', '2', '3'].map((k) => (
                  <kbd key={k} className="ctr-keycap !h-[16px] !min-w-[15px] !text-[7.5px]">
                    {k}
                  </kbd>
                ))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 border-l-2 border-[#ff1e5a] bg-[#070a14]/70 px-2 py-1.5">
              <span className="ctr-font-mono text-[7.5px] font-black text-slate-200 uppercase">END</span>
              <kbd className="ctr-keycap !h-[16px] !min-w-[16px] !text-[7.5px]">E</kbd>
            </div>
          </div>
        ) : (
          <div className="ctr-desktop-hide-short grid grid-cols-4 gap-1.5 pt-1">
            {(['STR', 'AGI', 'INT', 'MHP'] as const).map((stat) => (
              <div
                key={stat}
                className="flex flex-col items-center gap-1 border-b-2 bg-[#070a14]/55 py-1.5 text-center backdrop-blur-[2px]"
                style={{ borderBottomColor: STAT_META[stat].hex }}
              >
                <img
                  src={artUrl(STAT_META[stat].icon)}
                  alt={stat}
                  className="h-4.5 w-4.5 object-contain drop-shadow-[0_2px_4px_#000]"
                />
                <span
                  className="ctr-font-mono text-[7.5px] leading-none font-black"
                  style={{ color: STAT_META[stat].hex }}
                >
                  {stat}
                </span>
              </div>
            ))}
          </div>
        )}
      </aside>

      {/* Center spacer mirrors #stageShell width */}
      <div className="ctr-desktop-center-gap pointer-events-none shrink-0" aria-hidden="true" />

      {/* Right Wing: Floating Slanted Squad Portrait Plates & Glowing Summon / Chapter Banner */}
      <aside className="ctr-desktop-wing ctr-desktop-wing-right">
        <div className="flex items-center justify-between border-b-2 border-[#00e5ff]/60 pb-1">
          <span className="ns-font-comic text-[11px] tracking-wider text-white uppercase drop-shadow-[0_2px_4px_#000]">
            SQUAD
          </span>
          <span className="ctr-font-mono text-[8px] font-black text-[#f3e600] uppercase drop-shadow-[0_1px_2px_#000]">
            {run ? `LV ${run.runLevel}` : `${Object.keys(save.owned).length} OWNED`}
          </span>
        </div>

        {/* 3 Floating Slanted Portrait Plates */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {squadIds.map((cid, idx) => {
            const def = getChibiById(cid);
            const owned = save.owned[cid];
            const isLead = idx === activeSlotIdx;
            const statMeta = STAT_META[def.archetype];
            return (
              <button
                key={`${idx}-${cid}`}
                type="button"
                title={def.name}
                disabled={Boolean(run)}
                onClick={() => {
                  if (!run) {
                    controller.selectSlot(idx as 0 | 1 | 2);
                  }
                }}
                className={`pointer-events-auto relative flex flex-col items-center px-1 pt-2.5 pb-1.5 transition ${
                  !run ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-115 active:scale-95' : 'cursor-default'
                } ${
                  isLead
                    ? 'border-2 border-[#f3e600] bg-gradient-to-b from-[#1a2238]/90 to-[#080b14]/95 shadow-[0_0_14px_rgba(243,230,0,0.28),3px_3px_0_#000]'
                    : 'border border-white/25 bg-[#080b14]/80 shadow-[2px_2px_0_#000]'
                }`}
              >
                {isLead && (
                  <span className="ctr-font-mono absolute -top-2 left-1/2 -translate-x-1/2 bg-[#f3e600] px-1.5 py-[1px] text-[6.5px] leading-none font-black text-[#06070b] uppercase shadow-[1px_1px_0_#e6002e]">
                    LEAD
                  </span>
                )}
                <img
                  src={chibiIdleUrl(cid)}
                  alt={def.name}
                  className="h-12 w-12 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)]"
                />
                <div className="mt-1 flex w-full items-center justify-between px-0.5">
                  <img src={artUrl(statMeta.icon)} alt={def.archetype} className="h-3 w-3 object-contain" />
                  <span className="ctr-font-mono text-[7.5px] leading-none font-black text-[#f3e600]">
                    ★{owned?.stars ?? def.rarity}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Glowing Summon Callout OR Chapter Crest */}
        {canMultiSummon ? (
          <button
            type="button"
            onClick={() => {
              controller.changeTab('gacha');
              controller.selectGachaCategory('unit');
              controller.selectGachaBanner('premium');
            }}
            className="ctr-desktop-gacha-cta pointer-events-auto relative mt-1 flex cursor-pointer items-center justify-between gap-2 border-2 border-[#f3e600] px-3 py-2.5 text-left transition hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
          >
            <div>
              <div className="ctr-font-mono text-[8px] font-black tracking-wider text-[#f3e600] uppercase">
                ✦ {Math.floor(save.gems / 1500)}× 10-PULL
              </div>
              <div className="ns-font-comic mt-0.5 text-[14px] leading-none text-white uppercase">
                SUMMON ›
              </div>
            </div>
            <img
              src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
              alt=""
              className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_2px_10px_rgba(0,229,255,0.85)]"
            />
          </button>
        ) : run && chapterMod ? (
          <div className="ctr-desktop-hide-short border-l-4 border-[#00e5ff] bg-[#070a14]/75 px-2.5 py-2">
            <div className="ctr-font-mono text-[8px] font-black tracking-wider text-[#00e5ff] uppercase">
              CH.{run.chapter} · {chapterMod.name}
            </div>
            <div className="ctr-font-mono mt-1.5 flex items-center justify-between text-[8px] font-bold text-slate-200 uppercase">
              <span className="flex items-center gap-1">
                <img src={artUrl(ART_MANIFEST.relicDefault)} alt="" className="h-3.5 w-3.5 object-contain" />
                {run.relicIds.length}
              </span>
              <span className="flex items-center gap-1 text-[#f3e600]">
                <img src={artUrl(ART_MANIFEST.currencies.gold)} alt="" className="h-3.5 w-3.5 object-contain" />
                {run.gold.toLocaleString('en-US')}
              </span>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
