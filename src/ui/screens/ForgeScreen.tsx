import { useState } from 'react';
import { getPassiveById, getSwitchAbilityById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { SEVEN_STAR_CHIBI_IDS, SIX_STAR_CHIBI_IDS, computeChibiStats, getChibiById } from '../../game/ChibiCatalog';
import { TRAIT_SYNERGY_META } from '../../game/EquipmentCatalog';
import type { MetaSaveState } from '../../game/GameTypes';
import {
  MATERIAL_CATALOG,
  META_SHOP_MATERIALS,
  META_SHOP_MATERIAL_GEM_PRICE,
  getMaterialById,
  getSixStarRecipe,
} from '../../game/MaterialCatalog';
import { canCraftSixStarChibi } from '../../game/MetaEngine';
import { soundFx } from '../../game/SoundFx';
import type { ForgeSubTab, GameController, LobbyUiState } from '../GameStore';
import { BottomNav } from '../components/BottomNav';
import { CutsceneVideoOverlay } from '../components/CutsceneVideoOverlay';
import { PassiveTagPills } from '../components/EffectPills';
import { MaterialIcon } from '../components/Icons';
import { ModalBackdrop } from '../components/Modal';
import { getChibiCardTheme } from '../components/Rarity';

const UNITS_ARCH_ICON = {
  STR: ART_MANIFEST.uiKit.unitsIconStr,
  AGI: ART_MANIFEST.uiKit.unitsIconAgi,
  INT: ART_MANIFEST.uiKit.unitsIconInt,
  MHP: ART_MANIFEST.uiKit.unitsIconMhp,
} as const;

interface ForgeScreenProps {
  save: MetaSaveState;
  lobbyUi: LobbyUiState;
  reducedMotion?: boolean;
  lang?: 'en' | 'id';
  controller: GameController;
}

const SUB_TABS: ReadonlyArray<{ id: ForgeSubTab; label: string }> = [
  { id: 'craft6', label: 'CRAFT ★6' },
  { id: 'fuse7', label: 'FUSION ★7' },
  { id: 'shop', label: 'MAT SHOP' },
];

const CATALYST_ACCENTS = ['#F3E600', '#00E5FF', '#E879F9'] as const;
const CATALYST_TAGS = ['★6 CORE', '★6 ALLOY', '★6 STONE'] as const;

type CraftFilter = 'all' | 'ready' | 'unowned';
type ApexFilter = 'all' | 'owned' | 'unowned';
type VaultTab = 'boss' | 'enemy';

export function ForgeScreen({ save, lobbyUi, reducedMotion = false, lang = 'en', controller }: ForgeScreenProps) {
  const [selectedCraftId, setSelectedCraftId] = useState<string>(
    () =>
      SIX_STAR_CHIBI_IDS.find((id) => canCraftSixStarChibi(save, id)) ??
      SIX_STAR_CHIBI_IDS.find((id) => !save.owned[id]) ??
      SIX_STAR_CHIBI_IDS[0],
  );
  const [craftFilter, setCraftFilter] = useState<CraftFilter>('all');
  const [craftDrawerExpanded, setCraftDrawerExpanded] = useState(false);
  const [inspectedMatId, setInspectedMatId] = useState<string | null>(null);
  const [vaultTab, setVaultTab] = useState<VaultTab>('boss');
  const [selectedVaultMatId, setSelectedVaultMatId] = useState<string>(
    () => MATERIAL_CATALOG.find((m) => m.kind === 'boss')?.id ?? 'mat-boss-ruins',
  );
  const [selectedApexId, setSelectedApexId] = useState<string>(
    () => SEVEN_STAR_CHIBI_IDS.find((id) => !save.owned[id]) ?? SEVEN_STAR_CHIBI_IDS[0],
  );
  const [apexFilter, setApexFilter] = useState<ApexFilter>('all');
  const [apexDrawerExpanded, setApexDrawerExpanded] = useState(false);
  const [apexIntelOpen, setApexIntelOpen] = useState(false);
  const [sacrificePickerOpen, setSacrificePickerOpen] = useState(false);
  const [forgeReveal, setForgeReveal] = useState<{
    tier: 6 | 7;
    chibiId: string;
    isDuplicate: boolean;
    phase: 'video' | 'reveal';
  } | null>(null);

  const handleCraftSixStar = (chibiId: string) => {
    if (!canCraftSixStarChibi(save, chibiId)) return;
    const wasOwned = Boolean(save.owned[chibiId]);
    controller.craftSixStar(chibiId);
    controller.inspectForgeRecipe(null);
    setForgeReveal({
      tier: 6,
      chibiId,
      isDuplicate: wasOwned,
      phase: reducedMotion ? 'reveal' : 'video',
    });
  };
  const materials = save.materials ?? {};
  const ownedSixStars = SIX_STAR_CHIBI_IDS.filter((id) => Boolean(save.owned[id]));
  const ownedSevenStars = SEVEN_STAR_CHIBI_IDS.filter((id) => Boolean(save.owned[id]));
  const eligibleSacrifices = ownedSixStars.filter((id) => !save.teamIds.includes(id));
  const selectedSacrificeIds = lobbyUi.forgeSacrifices
    .filter((id) => eligibleSacrifices.includes(id))
    .slice(0, 3);
  const selectedSet = new Set(selectedSacrificeIds);
  const readyToFuse = selectedSet.size === 3;
  const bossMats = MATERIAL_CATALOG.filter((m) => m.kind === 'boss');
  const enemyMats = MATERIAL_CATALOG.filter((m) => m.kind === 'enemy');

  const inspectedRecipeId =
    lobbyUi.forgeSubTab === 'craft6' &&
    lobbyUi.forgeInspectedRecipeId &&
    SIX_STAR_CHIBI_IDS.includes(lobbyUi.forgeInspectedRecipeId)
      ? lobbyUi.forgeInspectedRecipeId
      : null;

  return (
    <div className="ns-forge-backdrop pointer-events-auto relative flex h-full w-full flex-col overflow-hidden text-white select-none">
      {/* SECTION 1: TOP HEADER BAR (Razor-sharp Pure CSS Neo-Shibuya) */}
      <header className="relative flex h-[46px] shrink-0 items-center justify-between gap-2 px-3 pt-2 pb-1 desktop:mx-auto desktop:w-full desktop:max-w-[1240px] desktop:px-6">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="ns-parts-plate ns-parts-title-plate h-[28px] shrink-0 px-2.5">
            <div className="flex items-center gap-1.5">
              <img
                src={artUrl(ART_MANIFEST.soulInherit)}
                className="h-4 w-4 shrink-0 object-contain"
                alt=""
              />
              <h1 className="ns-font-comic whitespace-nowrap text-[11.5px] leading-none font-black tracking-[0.06em] text-white italic uppercase">
                SOUL FORGE
              </h1>
            </div>
          </div>

          <span
            className={`inline-flex h-[22px] shrink-0 -skew-x-7 items-center border-2 bg-[#0b0e14] px-2 shadow-[2px_2px_0_#000] ${
              lobbyUi.forgeSubTab === 'fuse7' ? 'border-[#00e5ff]/90' : 'border-[#ff1e5a]/85'
            }`}
          >
            <span className="ctr-font-mono skew-x-7 whitespace-nowrap text-[8.5px] leading-none font-black">
              {lobbyUi.forgeSubTab === 'fuse7' ? (
                <>
                  <span className="text-white">
                    {ownedSevenStars.length}/{SEVEN_STAR_CHIBI_IDS.length}
                  </span>{' '}
                  <span className="text-[#00e5ff]">★7</span>
                </>
              ) : (
                <>
                  <span className="text-white">
                    {ownedSixStars.length}/{SIX_STAR_CHIBI_IDS.length}
                  </span>{' '}
                  <span className="text-[#ff1e5a]">★6</span>
                </>
              )}
            </span>
          </span>
        </div>

        <div className="ns-parts-plate h-[26px] shrink-0 px-2.5">
          <div className="ctr-font-mono flex items-center gap-2 text-[9px] leading-none font-extrabold">
            <span className="flex items-center gap-1 text-[#f3e600]">
              <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-3 w-3 object-contain" alt="" />
              <span>{save.gold.toLocaleString('en-US')}</span>
            </span>
            <span className="h-2.5 w-px bg-white/20" />
            <span className="flex items-center gap-1 text-[#38bdf8]">
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                className="h-3.5 w-3.5 object-contain"
                alt=""
              />
              <span>{save.gems.toLocaleString('en-US')}</span>
            </span>
          </div>
        </div>
      </header>

      {lobbyUi.forgeNotice && (
        <div className="mx-3 mt-1 shrink-0 -skew-x-7 border-2 border-[#f3e600]/70 bg-[#f3e600]/15 px-3 py-1 text-center desktop:mx-auto desktop:w-fit desktop:max-w-[620px]">
          <span className="ctr-font-mono inline-block skew-x-7 text-[9px] font-black text-[#f3e600] uppercase">
            ✦ {lobbyUi.forgeNotice}
          </span>
        </div>
      )}

      {/* SECTION 2: 3 PRIMARY CATEGORY TABS (Razor-sharp Vector Slanted Tabs) */}
      <div
        role="tablist"
        aria-label="Soul Forge Sections"
        className="grid shrink-0 grid-cols-3 gap-2.5 px-3.5 py-2 desktop:mx-auto desktop:w-full desktop:max-w-[1240px] desktop:px-6"
      >
        {SUB_TABS.map((t) => {
          const active = lobbyUi.forgeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => controller.changeForgeSubTab(t.id)}
              className={`h-[32px] w-full transition-transform duration-100 hover:brightness-110 active:scale-95 ${
                active ? 'ns-vec-tab-yellow' : 'ns-vec-tab-dark'
              }`}
            >
              <span
                className={`ns-font-comic whitespace-nowrap text-[10px] leading-none font-black tracking-wider uppercase ${
                  active ? 'text-[#070709] italic' : 'text-slate-300'
                }`}
              >
                {t.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* SECTION 3: TAB 1 — CRAFT ★6 (ZZZ CYBER-ANVIL LIVE WORKBENCH + HAZARD BLUEPRINT DRAWER) */}
      {lobbyUi.forgeSubTab === 'craft6' && (() => {
        const activeCraftId = SIX_STAR_CHIBI_IDS.includes(selectedCraftId)
          ? selectedCraftId
          : SIX_STAR_CHIBI_IDS[0];
        const craftDef = getChibiById(activeCraftId);
        const craftTheme = getChibiCardTheme(craftDef.rarity, craftDef.trait);
        const craftPassive = getPassiveById(craftDef.passiveId);
        const craftRecipe = getSixStarRecipe(activeCraftId)!;
        const craftOwned = Boolean(save.owned[activeCraftId]);
        const craftable = canCraftSixStarChibi(save, activeCraftId);
        const hasGold = save.gold >= craftRecipe.goldCost;
        const readyMatCount = craftRecipe.ingredients.filter(
          (ing) => (materials[ing.materialId] ?? 0) >= ing.count,
        ).length;

        const leftIngs = craftRecipe.ingredients.slice(0, 3);
        const rightIngs = craftRecipe.ingredients.slice(3, 6);

        const readyCountAll = SIX_STAR_CHIBI_IDS.filter((id) => canCraftSixStarChibi(save, id)).length;
        const unownedCountAll = SIX_STAR_CHIBI_IDS.filter((id) => !save.owned[id]).length;
        const filteredBlueprints = SIX_STAR_CHIBI_IDS.filter((id) => {
          if (craftFilter === 'ready') return canCraftSixStarChibi(save, id);
          if (craftFilter === 'unowned') return !save.owned[id];
          return true;
        });

        const inspectedIng = inspectedMatId
          ? craftRecipe.ingredients.find((ing) => ing.materialId === inspectedMatId) ?? null
          : null;
        const inspectedMat = inspectedIng ? getMaterialById(inspectedIng.materialId) : null;

        const renderMatSocket = (ing: (typeof craftRecipe.ingredients)[number], side: 'left' | 'right', idx: number) => {
          const mat = getMaterialById(ing.materialId);
          const have = materials[ing.materialId] ?? 0;
          const ok = have >= ing.count;
          const isInspected = inspectedMatId === ing.materialId;
          const arcOffset =
            idx === 1 ? (side === 'left' ? '-translate-x-1' : 'translate-x-1') : '';
          const kindLabel = mat.kind === 'boss' ? 'BOSS' : mat.kind === 'shop' ? 'SHOP' : 'MOB';
          const kindColor = mat.kind === 'boss' ? '#f3e600' : mat.kind === 'shop' ? '#00e5ff' : '#c084fc';

          return (
            <button
              key={ing.materialId}
              type="button"
              aria-label={`${mat.name}: ${have}/${ing.count}`}
              onClick={() =>
                setInspectedMatId((prev) => (prev === ing.materialId ? null : ing.materialId))
              }
              className={`group relative flex h-[58px] w-[58px] items-center justify-center transition-transform duration-100 active:scale-92 ${arcOffset} ${
                isInspected ? 'scale-[1.06]' : ''
              }`}
            >
              {/* Illustrated Neo-Shibuya Socket Frame */}
              <img
                src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)]"
                style={{
                  filter: isInspected
                    ? 'drop-shadow(0 0 8px rgba(243,230,0,0.92))'
                    : ok
                      ? 'drop-shadow(0 0 6px rgba(34,197,94,0.75))'
                      : undefined,
                }}
              />

              {/* Kind micro-tag top-left */}
              <span
                className="ctr-font-mono pointer-events-none absolute -top-1 -left-1 z-20 inline-flex h-[13px] items-center justify-center border border-[#070709] bg-[#070709] px-1 text-[6px] leading-none font-black uppercase shadow-[1px_1px_0_#000]"
                style={{ color: kindColor }}
              >
                <span className="leading-none">{kindLabel}</span>
              </span>

              {/* Material Icon */}
              <MaterialIcon
                materialId={mat.id}
                className={`relative z-10 h-9 w-9 object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.95)] ${
                  ok ? '' : 'opacity-80'
                }`}
              />

              {/* Have / Need Stamp bottom */}
              <span
                className={`ctr-font-mono pointer-events-none absolute -bottom-1.5 left-1/2 z-20 inline-flex h-[15px] -translate-x-1/2 items-center justify-center border px-1.5 text-[7px] leading-none font-black shadow-[1.5px_1.5px_0_#000] ${
                  ok
                    ? 'border-[#070709] bg-[#22c55e] text-[#070709]'
                    : 'border-[#ff1e5a] bg-[#070709] text-[#ff5c8a]'
                }`}
              >
                <span className="leading-none">
                  {have}/{ing.count}
                </span>
              </span>
            </button>
          );
        };

        const craftStats = computeChibiStats(craftDef, 1, 6);
        const craftSwitch = getSwitchAbilityById(craftDef.switchAbilityId);

        return (
          <div key="craft6" className="ns-subtab-enter flex min-h-0 flex-1 flex-col desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1240px] desktop:grid-cols-[420px_1fr] desktop:gap-5 desktop:px-6 desktop:pb-3">
            {/* UPPER OPEN-STAGE CYBER-ANVIL WORKBENCH (Bg-forge furnace fire shines live behind Hero!) */}
            {!craftDrawerExpanded && (
              <div className="flex shrink-0 flex-col px-2.5 pt-0.5 pb-2.5 desktop:h-full desktop:justify-between desktop:border-2 desktop:border-white/15 desktop:bg-[#07090f]/75 desktop:p-4 desktop:shadow-[4px_4px_0_#000]">
                {/* Compact Identity & Progress Strip */}
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="ctr-font-mono inline-flex h-[18px] shrink-0 -skew-x-8 items-center justify-center border border-[#070709] px-1.5 text-[7.5px] leading-none font-black uppercase shadow-[2px_2px_0_#000]"
                      style={{
                        background: craftTheme.signatureBadge!.bg,
                        color: craftTheme.signatureBadge!.text,
                      }}
                    >
                      <span className="skew-x-8 leading-none">★6 OVL</span>
                    </span>
                    <img
                      src={artUrl(UNITS_ARCH_ICON[craftDef.archetype])}
                      className="h-4 w-4 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                      alt={craftDef.archetype}
                    />
                    <h2 className="ns-font-comic truncate text-[13px] leading-none font-black tracking-wide text-white italic uppercase drop-shadow-[0_2px_4px_#000]">
                      {craftDef.name}
                    </h2>
                    {craftOwned && (
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.forgeCheckmark)}
                        alt="Owned"
                        className="h-3.5 w-3.5 shrink-0 object-contain"
                      />
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`ctr-font-mono inline-flex h-[18px] -skew-x-8 items-center justify-center border px-1.5 text-[7.5px] leading-none font-black uppercase shadow-[2px_2px_0_#000] ${
                        readyMatCount === 6
                          ? 'border-[#070709] bg-[#22c55e] text-[#070709]'
                          : 'border-[#00e5ff]/70 bg-[#070b14]/95 text-[#00e5ff]'
                      }`}
                    >
                      <span className="skew-x-8 leading-none">MATS {readyMatCount}/6</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Full Recipe Info for ${craftDef.name}`}
                      onClick={() => controller.inspectForgeRecipe(activeCraftId)}
                      className="armory-tab-btn ctr-touch-expand h-[19px] w-[22px] !border-white/75 desktop:h-[24px] desktop:w-[24px]"
                    >
                      <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#f3e600] desktop:text-[10px]">i</span>
                    </button>
                  </div>
                </div>

                {/* 3-Column Open Cyber-Forge Stage: 3 Left Mat Sockets | Hero on Podium over Furnace | 3 Right Mat Sockets */}
                <div className="relative mt-2.5 grid grid-cols-[62px_1fr_62px] items-center gap-1">
                  <div className="flex flex-col items-center gap-3.5">
                    {leftIngs.map((ing, i) => renderMatSocket(ing, 'left', i))}
                  </div>

                  {/* Center Overlord Hero Standing Proud on Neo-Shibuya Hazard Podium over Live Furnace Flames */}
                  <div className="relative flex flex-col items-center justify-end">
                    <button
                      type="button"
                      aria-label={`Inspect ${craftDef.name} full stats`}
                      onClick={() => controller.inspectForgeRecipe(activeCraftId)}
                      className="group relative flex h-[176px] w-[184px] items-end justify-center transition active:scale-[0.98]"
                    >
                      {/* Neo-Shibuya Hazard Podium Base */}
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.unitsPodiumBase)}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-0 left-1/2 z-0 w-[148px] max-w-none -translate-x-1/2 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.92)]"
                      />
                      {/* Contact shadow on the flat dark top deck */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[36px] left-1/2 z-[5] h-[11px] w-[58px] -translate-x-1/2 rounded-full bg-black/80 blur-[3px]"
                      />
                      {/* ★6 Overlord Sprite standing cleanly on top deck */}
                      <img
                        src={chibiIdleUrl(activeCraftId)}
                        alt={craftDef.name}
                        className="relative z-10 mb-[40px] h-[126px] w-[126px] object-contain object-bottom drop-shadow-[0_8px_14px_rgba(0,0,0,0.95)] transition-transform duration-150 group-hover:-translate-y-0.5"
                      />
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-3.5">
                    {rightIngs.map((ing, i) => renderMatSocket(ing, 'right', i))}
                  </div>
                </div>

                {/* Live Contextual Ticker: Material Drop Hint (when socket tapped) OR Overlord Passive */}
                <div className="forge-ticker-strip mt-4 flex items-center justify-between gap-2 px-2.5 py-1.5">
                  {inspectedMat && inspectedIng ? (
                    <>
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <MaterialIcon
                          materialId={inspectedMat.id}
                          className="h-5 w-5 shrink-0 object-contain"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="ns-font-comic truncate text-[9.5px] leading-none font-black text-[#f3e600] italic uppercase">
                              {inspectedMat.name}
                            </span>
                            <span className="ctr-font-mono shrink-0 text-[8px] leading-none font-black text-white">
                              {(materials[inspectedMat.id] ?? 0)}/{inspectedIng.count}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[8px] leading-tight text-slate-200">
                            {inspectedMat.description}
                          </div>
                        </div>
                      </div>
                      {inspectedMat.kind === 'shop' ? (
                        <button
                          type="button"
                          onClick={() => controller.changeForgeSubTab('shop')}
                          className="armory-tab-btn ctr-touch-expand h-[24px] shrink-0 !border-[#070709] !bg-[#00e5ff] px-2 !shadow-[2px_2px_0_#000]"
                        >
                          <span className="ns-font-comic text-[8px] leading-none font-black text-[#070709] italic uppercase">
                            BUY ›
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label="Clear material hint"
                          onClick={() => setInspectedMatId(null)}
                          className="ctr-font-mono shrink-0 px-1 text-[9px] font-black text-slate-400 hover:text-white"
                        >
                          ✕
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="ctr-font-mono inline-flex h-[14px] shrink-0 items-center justify-center bg-[#f3e600] px-1.5 text-[6.5px] leading-none font-black text-[#070709] uppercase">
                          <span className="leading-none">PASSIVE</span>
                        </span>
                        <span className="ns-font-comic truncate text-[9.5px] leading-none font-black text-white italic uppercase">
                          {craftPassive.name}
                        </span>
                        <span className="ctr-font-mono ml-auto shrink-0 text-[7px] font-bold text-[#00e5ff] uppercase">
                          TAP MAT FOR DROP
                        </span>
                      </div>
                      <div className="mt-1">
                        <PassiveTagPills passive={craftPassive} />
                      </div>
                    </div>
                  )}
                </div>

                {/* DESKTOP ★6 OVERLORD STATS & SWITCH SKILL SUMMARY (eliminates empty workbench gap) */}
                <div className="mt-2 hidden flex-col gap-1.5 border border-white/15 bg-[#090d18]/90 p-2 desktop:flex">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: 'MHP', val: craftStats.maxHp, color: '#22c55e' },
                      { label: 'STR', val: craftStats.str, color: '#ff1e5a' },
                      { label: 'AGI', val: craftStats.agi, color: '#f3e600' },
                      { label: 'INT', val: craftStats.int, color: '#00e5ff' },
                    ].map((st) => (
                      <div
                        key={st.label}
                        className="border border-white/15 bg-[#0d1220] px-1.5 py-1 text-center"
                        style={{ borderBottom: `2px solid ${st.color}` }}
                      >
                        <div className="ctr-font-mono text-[6.5px] font-black text-slate-400">{st.label}</div>
                        <div className="ctr-font-mono text-[10px] leading-tight font-black text-white">{st.val}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[8.5px]">
                    <span className="ctr-font-mono font-black text-[#00e5ff] uppercase">
                      SWITCH: {craftSwitch.name}
                    </span>
                    <span className="ctr-font-mono font-bold text-slate-300 uppercase">
                      {craftDef.trait}
                    </span>
                  </div>
                </div>

                {/* Direct Craft Action Bar (Zero Modal Needed!) */}
                <div className="mt-2 flex items-center gap-2">
                  <div className="armory-stat-chip h-[36px] shrink-0 !border-[#f3e600]/85 px-2.5">
                    <img
                      src={artUrl(ART_MANIFEST.uiKit.iconGold)}
                      className="h-3.5 w-3.5 object-contain"
                      alt=""
                    />
                    <span
                      className={`ns-font-comic text-[10.5px] leading-none font-black italic ${
                        hasGold ? 'text-[#f3e600]' : 'text-[#ff5c8a]'
                      }`}
                    >
                      {craftRecipe.goldCost.toLocaleString('en-US')}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!craftable}
                    onClick={() => handleCraftSixStar(activeCraftId)}
                    className={`forge-price-btn h-[36px] flex-1 transition ${
                      craftable
                        ? 'cursor-pointer bg-[#f3e600] !border-[#070709] !shadow-[3px_3px_0_#ff1e5a] hover:brightness-110'
                        : 'cursor-not-allowed bg-[#131826] !border-white/30 opacity-75'
                    }`}
                  >
                    <span
                      className={`ns-font-comic truncate px-2 text-[11px] leading-none font-black tracking-wider italic uppercase ${
                        craftable ? 'text-[#070709]' : 'text-slate-300'
                      }`}
                    >
                      {craftable
                        ? craftOwned
                          ? `FORGE +80 ESS · ${craftDef.name}`
                          : `FORGE ★6 ${craftDef.name}`
                        : readyMatCount < 6
                          ? `NEED ${6 - readyMatCount} MORE MATERIALS`
                          : 'INSUFFICIENT GOLD'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* BOTTOM HAZARD-TAPE BLUEPRINT DRAWER (Select any of the 21 ★6 Overlords in 1 Tap!) */}
            <section
              aria-label="6-Star Overlord Blueprints"
              className={`armory-drawer relative z-20 flex min-h-0 flex-col desktop:border-2 desktop:border-white/20 desktop:shadow-[4px_4px_0_#000] ${
                craftDrawerExpanded ? 'mt-0.5 flex-1' : 'flex-1'
              }`}
            >
              <div aria-hidden="true" className="zzz-hazard-trim shrink-0" />

              {/* Filter & Expand Toolbar */}
              <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-white/15 px-2.5 py-1.5">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `ALL ${SIX_STAR_CHIBI_IDS.length}` },
                      { id: 'ready', label: `READY ${readyCountAll}` },
                      { id: 'unowned', label: `NEW ${unownedCountAll}` },
                    ] as const
                  ).map((f) => {
                    const active = craftFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCraftFilter(f.id)}
                        className={`armory-tab-btn ctr-touch-expand h-[23px] px-2 ${
                          active
                            ? '!border-[#070709] !bg-[#f3e600] !shadow-[2px_2px_0_#ff1e5a]'
                            : 'hover:border-white/80'
                        }`}
                      >
                        <span
                          className={`ctr-font-mono whitespace-nowrap text-[7.5px] leading-none font-black uppercase ${
                            active ? 'text-[#070709]' : 'text-slate-200'
                          }`}
                        >
                          {f.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setCraftDrawerExpanded((v) => !v)}
                  className="armory-tab-btn ctr-touch-expand h-[23px] !border-[#00e5ff] !bg-[#00e5ff]/15 px-2 hover:brightness-115"
                >
                  <span className="ctr-font-mono whitespace-nowrap text-[7.5px] leading-none font-black text-[#00e5ff] uppercase">
                    {craftDrawerExpanded ? 'STAGE ▾' : 'ALL 21 ▴'}
                  </span>
                </button>
              </div>

              {/* 5-Column Slanted Blueprint Selector Grid */}
              <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto px-2.5 pt-2 pb-5">
                {filteredBlueprints.length === 0 ? (
                  <div className="ctr-font-mono flex h-full items-center justify-center py-6 text-center text-[8.5px] font-bold text-slate-400 uppercase">
                    No ★6 blueprints match this filter yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-5 gap-2 desktop:grid-cols-5 desktop:gap-2.5">
                    {filteredBlueprints.map((cid) => {
                      const def = getChibiById(cid);
                      const theme = getChibiCardTheme(def.rarity, def.trait);
                      const rec = getSixStarRecipe(cid)!;
                      const isOwned = Boolean(save.owned[cid]);
                      const isReady = canCraftSixStarChibi(save, cid);
                      const isSel = cid === activeCraftId;
                      const rMats = rec.ingredients.filter(
                        (ing) => (materials[ing.materialId] ?? 0) >= ing.count,
                      ).length;

                      return (
                        <button
                          key={cid}
                          type="button"
                          aria-pressed={isSel}
                          aria-label={def.name}
                          onClick={() => {
                            setSelectedCraftId(cid);
                            setInspectedMatId(null);
                            if (craftDrawerExpanded) setCraftDrawerExpanded(false);
                          }}
                          className={`forge-bp-tile aspect-square w-full hover:brightness-115 desktop:aspect-[5/6] ${
                            isSel
                              ? 'forge-bp-tile-selected'
                              : isReady
                                ? 'forge-bp-tile-ready'
                                : ''
                          }`}
                          style={{ background: theme.innerBg }}
                        >
                          <div className="armory-comic-tile-inner relative flex h-full w-full flex-col items-center justify-between p-1">
                            {/* Top-left progress stamp */}
                            <span
                              className={`ctr-font-mono absolute top-0.5 left-0.5 z-20 inline-flex h-[12px] items-center justify-center px-1 text-[6px] leading-none font-black shadow-[1px_1px_0_#000] ${
                                isReady
                                  ? 'bg-[#22c55e] text-[#070709]'
                                  : isSel
                                    ? 'bg-[#f3e600] text-[#070709]'
                                    : 'bg-[#070709]/90 text-[#00e5ff]'
                              }`}
                            >
                              <span className="leading-none">{isReady ? 'OK' : `${rMats}/6`}</span>
                            </span>

                            {/* Top-right owned checkmark */}
                            {isOwned && (
                              <img
                                src={artUrl(ART_MANIFEST.uiKit.forgeCheckmark)}
                                alt="Owned"
                                className="absolute top-0.5 right-0.5 z-20 h-3 w-3 object-contain drop-shadow-[0_1px_2px_#000]"
                              />
                            )}

                            {/* Chibi Portrait */}
                            <div className="flex min-h-0 flex-1 items-center justify-center">
                              <img
                                src={chibiIdleUrl(cid)}
                                alt={def.name}
                                className="h-[86%] w-[86%] object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.95)]"
                              />
                            </div>

                            {/* Compact Nameplate on Desktop */}
                            <span className="hidden w-full truncate bg-[#06070b]/90 px-1 py-[3px] text-center text-[8.5px] leading-none font-extrabold tracking-tight text-white uppercase desktop:block">
                              {def.name}
                            </span>
                          </div>

                          {/* Bottom rarity neon bar */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                            style={{ background: isSel ? '#f3e600' : isOwned ? '#2dd4bf' : '#ff1e5a' }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {/* SECTION 4: TAB 2 — FUSION ★7 (OPEN-STAGE PRISMATIC APEX ASCENSION SANCTUM + HAZARD PANTHEON DRAWER) */}
      {lobbyUi.forgeSubTab === 'fuse7' && (() => {
        const activeApexId = SEVEN_STAR_CHIBI_IDS.includes(selectedApexId)
          ? selectedApexId
          : SEVEN_STAR_CHIBI_IDS[0];
        const apexDef = getChibiById(activeApexId);
        const apexTheme = getChibiCardTheme(apexDef.rarity, apexDef.trait);
        const apexPassive = getPassiveById(apexDef.passiveId);
        const apexStats = computeChibiStats(apexDef, 1, 7);
        const apexTrait = TRAIT_SYNERGY_META[apexDef.trait];
        const apexOwned = Boolean(save.owned[activeApexId]);
        const accentHex = apexTrait?.color ?? '#00e5ff';

        const unownedApexCount = SEVEN_STAR_CHIBI_IDS.length - ownedSevenStars.length;
        const filteredApex = SEVEN_STAR_CHIBI_IDS.filter((id) => {
          if (apexFilter === 'owned') return Boolean(save.owned[id]);
          if (apexFilter === 'unowned') return !save.owned[id];
          return true;
        });

        const handleAutoFillSacrifices = () => {
          const remaining = 3 - selectedSacrificeIds.length;
          if (remaining <= 0) return;
          const candidates = eligibleSacrifices.filter((id) => !selectedSet.has(id)).slice(0, remaining);
          if (candidates.length === 0) {
            setSacrificePickerOpen(true);
            return;
          }
          soundFx.playCardCycle();
          for (const cid of candidates) {
            controller.toggleForgeSacrifice(cid);
          }
        };

        const handleClearSacrifices = () => {
          soundFx.playCardCycle();
          for (const cid of selectedSacrificeIds) {
            controller.toggleForgeSacrifice(cid);
          }
        };

        const handleInitiateFusion = () => {
          if (!readyToFuse) {
            if (eligibleSacrifices.length === 0) {
              controller.changeForgeSubTab('craft6');
            } else {
              setSacrificePickerOpen(true);
            }
            return;
          }
          const wasOwned = Boolean(save.owned[activeApexId]);
          controller.fuseSevenStar(activeApexId);
          setForgeReveal({
            tier: 7,
            chibiId: activeApexId,
            isDuplicate: wasOwned,
            phase: reducedMotion ? 'reveal' : 'video',
          });
        };

        const slotLabels = ['SLOT I', 'SLOT II', 'SLOT III'] as const;
        const beamColors = ['#f3e600', '#00e5ff', '#ff1e5a'] as const;

        return (
          <div key="fuse7" className="ns-subtab-enter flex min-h-0 flex-1 flex-col desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1320px] desktop:grid-cols-[480px_1fr] desktop:gap-5 desktop:px-6 desktop:pb-3">
            {/* UPPER OPEN-STAGE PRISMATIC APEX ASCENSION SANCTUM */}
            {!apexDrawerExpanded && (
              <div className="relative flex shrink-0 flex-col px-2.5 pt-0.5 pb-2 desktop:h-full desktop:justify-between desktop:border-2 desktop:border-white/15 desktop:bg-[#07090f]/75 desktop:p-4 desktop:shadow-[4px_4px_0_#000]">
                {/* Ambient Trait + Prismatic Cosmic Aura Glow behind Open Stage */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 -top-2 h-[220px] opacity-85"
                  style={{
                    background: readyToFuse
                      ? `radial-gradient(ellipse 72% 62% at 50% 42%, rgba(243,230,0,0.34) 0%, ${accentHex}38 38%, rgba(0,229,255,0.16) 62%, transparent 80%)`
                      : `radial-gradient(ellipse 68% 58% at 50% 42%, ${accentHex}34 0%, rgba(0,229,255,0.14) 48%, transparent 78%)`,
                  }}
                />

                {/* 1. Prismatic Apex Identity & Intel Bar */}
                <div className="relative z-10 flex items-center justify-between gap-2 px-0.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="ns-foil-apex ctr-font-mono inline-flex h-[19px] shrink-0 -skew-x-10 items-center justify-center border border-[#06070b] px-1.5 text-[7.5px] leading-none font-black uppercase shadow-[2px_2px_0_#e6002e]"
                      style={{
                        background: apexTheme.signatureBadge!.bg,
                        color: apexTheme.signatureBadge!.text,
                      }}
                    >
                      <span className="skew-x-10 leading-none">★7 APEX</span>
                    </span>
                    <img
                      src={artUrl(UNITS_ARCH_ICON[apexDef.archetype])}
                      className="h-4 w-4 shrink-0 object-contain drop-shadow-[0_1px_2px_#000]"
                      alt={apexDef.archetype}
                    />
                    <h2 className="ns-font-comic truncate text-[13.5px] leading-none font-black tracking-wide text-white italic uppercase drop-shadow-[0_2px_5px_#000]">
                      {apexDef.name}
                    </h2>
                    {apexOwned && (
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.forgeCheckmark)}
                        alt="Owned"
                        className="h-3.5 w-3.5 shrink-0 object-contain"
                      />
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className="ctr-font-mono inline-flex h-[18px] -skew-x-8 items-center justify-center border px-1.5 text-[7px] leading-none font-black uppercase shadow-[2px_2px_0_#000]"
                      style={{
                        borderColor: `${accentHex}cc`,
                        color: accentHex,
                        backgroundColor: 'rgba(8,10,18,0.92)',
                      }}
                    >
                      <span className="skew-x-8 leading-none">{apexDef.trait}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Inspect ${apexDef.name} ★7 Apex Intel`}
                      onClick={() => {
                        soundFx.playCardCycle();
                        setApexIntelOpen(true);
                      }}
                      className="armory-tab-btn ctr-touch-expand h-[19px] w-[22px] !border-[#00e5ff]"
                    >
                      <span className="ctr-font-mono text-[8.5px] leading-none font-black text-[#f3e600]">i</span>
                    </button>
                  </div>
                </div>

                {/* 2. SACRED RITUAL ALTAR STAGE: Left Stat Pillars | Rotating SVG Transmutation Circle + Floating ★7 Sovereign | Right Stat Pillars */}
                <div className="relative z-10 mt-1 grid h-[168px] grid-cols-[60px_1fr_60px] items-center">
                  {/* Converging SVG Energy Conduit Beams (from 3 Bottom Sacrifice Sockets UP into Center ★7 Core) */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 360 168"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
                  >
                    {(
                      [
                        { x1: 60, y1: 168, x2: 180, y2: 82 },
                        { x1: 180, y1: 168, x2: 180, y2: 96 },
                        { x1: 300, y1: 168, x2: 180, y2: 82 },
                      ] as const
                    ).map((line, idx) => {
                      const active = Boolean(selectedSacrificeIds[idx]);
                      const color = readyToFuse ? '#f3e600' : beamColors[idx];
                      return (
                        <g key={idx}>
                          <line
                            x1={line.x1}
                            y1={line.y1}
                            x2={line.x2}
                            y2={line.y2}
                            stroke={active ? color : 'rgba(0,229,255,0.28)'}
                            strokeWidth={active ? 3 : 1.5}
                            strokeDasharray={active ? undefined : '4 4'}
                            strokeLinecap="round"
                            opacity={active ? 0.92 : 0.65}
                          />
                          {active && (
                            <circle
                              cx={(line.x1 + line.x2) / 2}
                              cy={(line.y1 + line.y2) / 2}
                              r="4"
                              fill="#ffffff"
                              stroke={color}
                              strokeWidth="2"
                            />
                          )}
                        </g>
                      );
                    })}
                  </svg>

                  {/* Left Floating Vertical Stat Readout (MHP & STR) */}
                  <div className="relative z-10 flex flex-col gap-2">
                    {[
                      { icon: ART_MANIFEST.uiKit.unitsIconMhp, label: 'MHP', val: apexStats.maxHp, color: '#22c55e' },
                      { icon: ART_MANIFEST.uiKit.unitsIconStr, label: 'STR', val: apexStats.str, color: '#ff1e5a' },
                    ].map((st) => (
                      <div
                        key={st.label}
                        className="flex flex-col items-center border border-white/25 bg-[#080b14]/90 px-1 py-1.5 shadow-[2px_2px_0_#050608]"
                        style={{ borderLeft: `3px solid ${st.color}` }}
                      >
                        <div className="flex items-center gap-1">
                          <img src={artUrl(st.icon)} className="h-2.5 w-2.5 object-contain" alt="" />
                          <span className="ctr-font-mono text-[6.5px] font-black text-slate-400">{st.label}</span>
                        </div>
                        <span className="ctr-font-mono mt-0.5 text-[9.5px] leading-none font-black text-white">
                          {st.val}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Center: Rotating Dual-Ring SVG Arcane Circle + Floating ★7 Apex Sovereign */}
                  <div className="relative z-10 flex h-full items-center justify-center">
                    <button
                      type="button"
                      aria-label={`Inspect ${apexDef.name} ★7 Apex details`}
                      onClick={() => {
                        soundFx.playCardCycle();
                        setApexIntelOpen(true);
                      }}
                      className="group relative flex h-[164px] w-[196px] items-center justify-center transition active:scale-[0.98]"
                    >
                      {/* Rotating Dual-Ring Geometric Transmutation Magic Circle */}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 200 200"
                        className="pointer-events-none absolute top-1/2 left-1/2 h-[166px] w-[166px] -translate-x-1/2 -translate-y-1/2"
                      >
                        <defs>
                          <linearGradient id="apexCircleGrad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#f3e600" />
                            <stop offset="50%" stopColor="#00e5ff" />
                            <stop offset="100%" stopColor="#ff1e5a" />
                          </linearGradient>
                        </defs>
                        {/* Outer Runic Ring (Clockwise) */}
                        <g className={`apex-ring-cw ${readyToFuse ? 'apex-ring-overdrive' : ''}`}>
                          <circle
                            cx="100"
                            cy="100"
                            r="90"
                            fill="none"
                            stroke="url(#apexCircleGrad)"
                            strokeWidth={readyToFuse ? '2.4' : '1.6'}
                            strokeDasharray="10 6 3 6"
                            opacity={readyToFuse ? '0.95' : '0.7'}
                          />
                          <circle
                            cx="100"
                            cy="100"
                            r="80"
                            fill="none"
                            stroke={accentHex}
                            strokeWidth="1"
                            opacity="0.45"
                          />
                          {/* 4 Cardinal Diamond Notches */}
                          <polygon points="100,4 105,12 100,18 95,12" fill="#f3e600" />
                          <polygon points="100,196 105,188 100,182 95,188" fill="#00e5ff" />
                          <polygon points="4,100 12,105 18,100 12,95" fill="#ff1e5a" />
                          <polygon points="196,100 188,105 182,100 188,95" fill="#f3e600" />
                        </g>
                        {/* Inner Geometric Star Matrix (Counter-Clockwise) */}
                        <g className={`apex-ring-ccw ${readyToFuse ? 'apex-ring-overdrive' : ''}`}>
                          <polygon
                            points="100,26 164,137 36,137"
                            fill="none"
                            stroke={readyToFuse ? '#f3e600' : '#00e5ff'}
                            strokeWidth="1.4"
                            opacity={readyToFuse ? '0.9' : '0.52'}
                          />
                          <polygon
                            points="100,174 36,63 164,63"
                            fill="none"
                            stroke={readyToFuse ? '#ff1e5a' : accentHex}
                            strokeWidth="1.4"
                            opacity={readyToFuse ? '0.9' : '0.45'}
                          />
                          <circle
                            cx="100"
                            cy="100"
                            r="52"
                            fill="none"
                            stroke="rgba(255,255,255,0.28)"
                            strokeWidth="1"
                            strokeDasharray="3 5"
                          />
                        </g>
                      </svg>

                      {/* Prismatic Floating Sparkles */}
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                        alt=""
                        aria-hidden="true"
                        className="ns-spark-pulse pointer-events-none absolute top-2 right-5 z-20 h-7 w-7 object-contain"
                      />
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.loadoutSparkleYellow)}
                        alt=""
                        aria-hidden="true"
                        className="ns-spark-pulse pointer-events-none absolute bottom-8 left-6 z-20 h-5 w-5 object-contain opacity-90"
                      />

                      {/* Clean Soft Contact Shadow + Subtle Trait Ground Glow (zero clunky pill ring) */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[22px] left-1/2 z-[4] h-[12px] w-[72px] -translate-x-1/2 rounded-full bg-black/75 blur-[4px]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[20px] left-1/2 z-[5] h-[14px] w-[88px] -translate-x-1/2 rounded-full opacity-55 blur-[8px]"
                        style={{ background: readyToFuse ? '#f3e600' : accentHex }}
                      />

                      {/* Floating Majestic ★7 Apex Hero Sprite */}
                      <img
                        src={chibiIdleUrl(activeApexId)}
                        alt={apexDef.name}
                        className="ns-mirror-float relative z-10 mb-[16px] h-[126px] w-[126px] object-contain object-bottom drop-shadow-[0_10px_16px_rgba(0,0,0,0.95)] transition-[transform,filter] duration-150 group-hover:-translate-y-1 group-hover:brightness-110"
                      />

                      {/* CAP LV.70 Sovereign Stamp at Pedestal Front */}
                      <span className="ctr-font-mono pointer-events-none absolute bottom-1 left-1/2 z-20 inline-flex h-[16px] -translate-x-1/2 -skew-x-10 items-center gap-1 border border-[#06070b] bg-[#f3e600] px-2 text-[7px] leading-none font-black text-[#06070b] uppercase shadow-[2px_2px_0_#e6002e]">
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.unitsStarApex)}
                          alt=""
                          className="h-2.5 w-2.5 skew-x-10 object-contain"
                        />
                        <span className="skew-x-10 whitespace-nowrap">CAP LV.70</span>
                      </span>
                    </button>
                  </div>

                  {/* Right Floating Vertical Stat Readout (AGI & INT) */}
                  <div className="relative z-10 flex flex-col gap-2">
                    {[
                      { icon: ART_MANIFEST.uiKit.unitsIconAgi, label: 'AGI', val: apexStats.agi, color: '#f3e600' },
                      { icon: ART_MANIFEST.uiKit.unitsIconInt, label: 'INT', val: apexStats.int, color: '#00e5ff' },
                    ].map((st) => (
                      <div
                        key={st.label}
                        className="flex flex-col items-center border border-white/25 bg-[#080b14]/90 px-1 py-1.5 shadow-[2px_2px_0_#050608]"
                        style={{ borderRight: `3px solid ${st.color}` }}
                      >
                        <div className="flex items-center gap-1">
                          <img src={artUrl(st.icon)} className="h-2.5 w-2.5 object-contain" alt="" />
                          <span className="ctr-font-mono text-[6.5px] font-black text-slate-400">{st.label}</span>
                        </div>
                        <span className="ctr-font-mono mt-0.5 text-[9.5px] leading-none font-black text-white">
                          {st.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. SACRIFICE CONDUIT HEADER + 1-TAP AUTO-FILL */}
                <div className="relative z-10 mt-1 flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="ctr-font-mono inline-flex h-[17px] -skew-x-10 items-center justify-center border border-[#06070b] bg-[#00e5ff] px-2 text-[7.5px] leading-none font-black text-[#06070b] uppercase shadow-[2px_2px_0_#050608]">
                      <span className="skew-x-10">SACRIFICE 3× ★6</span>
                    </span>
                    <span
                      className={`ctr-font-mono text-[8.5px] leading-none font-black ${
                        readyToFuse ? 'text-[#f3e600]' : 'text-slate-300'
                      }`}
                    >
                      {selectedSacrificeIds.length}/3
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {selectedSacrificeIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearSacrifices}
                        className="ctr-font-mono inline-flex h-[19px] -skew-x-10 items-center justify-center border border-white/35 bg-[#121622] px-2 text-[7px] leading-none font-black text-slate-200 uppercase transition hover:border-[#ff1e5a] hover:text-[#ff4d84] active:scale-95"
                      >
                        <span className="skew-x-10">CLEAR</span>
                      </button>
                    )}
                    {selectedSacrificeIds.length < 3 && (
                      <button
                        type="button"
                        onClick={handleAutoFillSacrifices}
                        className="ctr-font-mono inline-flex h-[19px] -skew-x-10 items-center justify-center border border-[#f3e600] bg-[#f3e600]/15 px-2 text-[7px] leading-none font-black text-[#f3e600] uppercase transition hover:bg-[#f3e600] hover:text-[#06070b] active:scale-95"
                      >
                        <span className="skew-x-10">
                          {eligibleSacrifices.length > 0 ? '⚡ AUTO-FILL' : 'PICK ★6'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 4. 3 INTERACTIVE SACRIFICE RITUAL SOCKETS */}
                <div className="relative z-10 mt-1.5 grid grid-cols-3 gap-2">
                  {([0, 1, 2] as const).map((slotIdx) => {
                    const sid = selectedSacrificeIds[slotIdx];
                    if (!sid) {
                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          onClick={() => {
                            soundFx.playCardCycle();
                            setSacrificePickerOpen(true);
                          }}
                          aria-label={`Select ★6 Overlord for ${slotLabels[slotIdx]}`}
                          className="apex-socket-empty flex h-[54px] cursor-pointer flex-col items-center justify-center gap-0.5 active:scale-95"
                        >
                          <span className="ctr-font-mono text-[6.5px] leading-none font-black tracking-widest text-[#00e5ff] uppercase">
                            {slotLabels[slotIdx]}
                          </span>
                          <span className="ns-font-comic apex-pulse-glow text-[12px] leading-none font-black text-[#f3e600] italic">
                            + ★6
                          </span>
                        </button>
                      );
                    }
                    const sDef = getChibiById(sid);
                    return (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => {
                          soundFx.playCardCycle();
                          controller.toggleForgeSacrifice(sid);
                        }}
                        className="apex-socket-filled flex h-[54px] items-center gap-1.5 px-1.5 text-left hover:brightness-110 active:scale-95"
                      >
                        <img
                          src={chibiIdleUrl(sid)}
                          className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_2px_5px_#000]"
                          alt={sDef.name}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="ns-font-comic truncate text-[8.5px] leading-tight font-black text-white uppercase">
                            {sDef.name}
                          </div>
                          <div className="ctr-font-mono mt-0.5 text-[6.5px] leading-none font-black text-[#f3e600]">
                            REMOVE ×
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 5. Compact Signature Passive Ticker */}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playCardCycle();
                    setApexIntelOpen(true);
                  }}
                  className="forge-ticker-strip relative z-10 mt-2 flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left transition hover:brightness-110"
                  style={{ borderLeftColor: '#00e5ff' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="ctr-font-mono inline-flex h-[14px] shrink-0 items-center justify-center bg-[#00e5ff] px-1.5 text-[6.5px] leading-none font-black text-[#06070b] uppercase">
                        APEX PASSIVE
                      </span>
                      <span className="ns-font-comic truncate text-[9.5px] leading-none font-black text-white italic uppercase">
                        {apexPassive.name}
                      </span>
                    </div>
                    <div className="mt-1">
                      <PassiveTagPills passive={apexPassive} />
                    </div>
                  </div>
                  <span className="ctr-font-mono shrink-0 text-[7.5px] font-black text-[#f3e600] uppercase">
                    INTEL ›
                  </span>
                </button>

                {/* 6. GRAND PRISMATIC HOLOGRAPHIC FUSION CTA */}
                <button
                  type="button"
                  onClick={handleInitiateFusion}
                  className={`relative z-10 mt-2 h-[40px] w-full ${
                    readyToFuse ? 'apex-fuse-cta cursor-pointer' : 'apex-fuse-cta-idle cursor-pointer'
                  }`}
                >
                  <span
                    className={`ns-font-comic relative z-10 inline-flex skew-x-7 items-center gap-1.5 truncate px-3 text-[12px] leading-none font-black tracking-[0.06em] italic uppercase ${
                      readyToFuse ? 'text-[#06070b]' : 'text-[#00e5ff]'
                    }`}
                  >
                    {readyToFuse ? (
                      <>
                        <span>⚡</span>
                        <span>
                          {apexOwned
                            ? `FUSE +150 ESS · ${apexDef.name}`
                            : `AWAKEN ★7 ${apexDef.name}`}
                        </span>
                      </>
                    ) : eligibleSacrifices.length === 0 ? (
                      <span>CRAFT ★6 OVERLORDS FIRST ›</span>
                    ) : (
                      <span>PICK {3 - selectedSacrificeIds.length} MORE ★6 OVERLORDS ›</span>
                    )}
                  </span>
                </button>
              </div>
            )}

            {/* BOTTOM HAZARD-TAPE ★7 APEX PANTHEON DRAWER (12 Units = Clean 4×3 Grid!) */}
            <section
              aria-label="7-Star Apex Pantheon"
              className="armory-drawer relative z-20 flex min-h-0 flex-1 flex-col desktop:border-2 desktop:border-white/20 desktop:shadow-[4px_4px_0_#000]"
            >
              <div aria-hidden="true" className="zzz-hazard-trim shrink-0" />

              {/* Filter & Expand Toolbar */}
              <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-white/15 px-2.5 py-1.5">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `ALL ${SEVEN_STAR_CHIBI_IDS.length}` },
                      { id: 'owned', label: `OWNED ${ownedSevenStars.length}` },
                      { id: 'unowned', label: `NEW ${unownedApexCount}` },
                    ] as const
                  ).map((f) => {
                    const active = apexFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setApexFilter(f.id)}
                        className={`armory-tab-btn ctr-touch-expand h-[23px] px-2 ${
                          active
                            ? '!border-[#070709] !bg-[#00e5ff] !shadow-[2px_2px_0_#e6002e]'
                            : 'hover:border-white/80'
                        }`}
                      >
                        <span
                          className={`ctr-font-mono whitespace-nowrap text-[7.5px] leading-none font-black uppercase ${
                            active ? 'text-[#070709]' : 'text-slate-200'
                          }`}
                        >
                          {f.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setApexDrawerExpanded((v) => !v)}
                  className="armory-tab-btn ctr-touch-expand h-[23px] !border-[#f3e600] !bg-[#f3e600]/15 px-2 hover:brightness-115"
                >
                  <span className="ctr-font-mono whitespace-nowrap text-[7.5px] leading-none font-black text-[#f3e600] uppercase">
                    {apexDrawerExpanded ? 'ALTAR ▾' : 'ALL 12 ▴'}
                  </span>
                </button>
              </div>

              {/* 4-Column Prismatic Apex Selector Grid */}
              <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto px-2.5 pt-2 pb-5">
                {filteredApex.length === 0 ? (
                  <div className="ctr-font-mono flex h-full items-center justify-center py-6 text-center text-[8.5px] font-bold text-slate-400 uppercase">
                    No ★7 Apex Sovereigns match this filter yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {filteredApex.map((cid) => {
                      const def = getChibiById(cid);
                      const theme = getChibiCardTheme(def.rarity, def.trait);
                      const isOwned = Boolean(save.owned[cid]);
                      const isSel = cid === activeApexId;

                      return (
                        <button
                          key={cid}
                          type="button"
                          aria-pressed={isSel}
                          aria-label={def.name}
                          onClick={() => {
                            setSelectedApexId(cid);
                            if (apexDrawerExpanded) setApexDrawerExpanded(false);
                          }}
                          className={`apex-pantheon-tile ${theme.foilClass} aspect-[5/6] w-full hover:brightness-115 ${
                            isSel ? 'apex-pantheon-tile-selected' : ''
                          }`}
                          style={{ background: theme.innerBg }}
                        >
                          <div className="relative z-10 flex h-full w-full skew-x-4 flex-col justify-between px-1.5 pt-1 pb-[5px]">
                            {/* Top Micro Row: Archetype + ★7 / Owned Check */}
                            <div className="relative z-20 flex shrink-0 items-center justify-between">
                              <img
                                src={artUrl(UNITS_ARCH_ICON[def.archetype])}
                                className="h-3 w-3 object-contain drop-shadow-[0_1px_2px_#000]"
                                alt=""
                              />
                              {isOwned ? (
                                <img
                                  src={artUrl(ART_MANIFEST.uiKit.forgeCheckmark)}
                                  alt="Owned"
                                  className="h-3 w-3 object-contain drop-shadow-[0_1px_2px_#000]"
                                />
                              ) : (
                                <span
                                  className="ctr-font-mono inline-flex h-[12px] items-center justify-center px-1 text-[6px] leading-none font-black shadow-[1px_1px_0_#000]"
                                  style={{
                                    background: theme.signatureBadge!.bg,
                                    color: theme.signatureBadge!.text,
                                  }}
                                >
                                  ★7
                                </span>
                              )}
                            </div>

                            {/* Center Portrait (unclipped, scales cleanly to fill frame) */}
                            <div className="flex min-h-0 flex-1 items-center justify-center p-0.5">
                              <img
                                src={chibiIdleUrl(cid)}
                                alt={def.name}
                                className="h-full max-h-full w-full max-w-full object-contain object-center drop-shadow-[0_3px_5px_rgba(0,0,0,0.95)]"
                              />
                            </div>

                            {/* Bottom Nameplate */}
                            <div className="relative z-20 w-full shrink-0 bg-[#06070b]/88 px-1 py-[2.5px] text-center">
                              <span
                                className={`block truncate text-[6.8px] leading-none font-extrabold tracking-tight uppercase ${
                                  isSel ? 'text-[#f3e600]' : 'text-white'
                                }`}
                              >
                                {def.name}
                              </span>
                            </div>
                          </div>

                          {/* Bottom Prismatic Accent Edge */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2.5px]"
                            style={{
                              background: isSel
                                ? 'linear-gradient(90deg, #f3e600, #00e5ff, #ff1e5a)'
                                : isOwned
                                  ? '#2dd4bf'
                                  : theme.accentHex,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {/* SECTION 5: TAB 3 — MAT SHOP (SHIBUYA BLACK-MARKET COUNTER + MATERIAL VAULT DRAWER) */}
      {lobbyUi.forgeSubTab === 'shop' && (() => {
        const activeVaultList = vaultTab === 'boss' ? bossMats : enemyMats;
        const activeVaultMat =
          activeVaultList.find((m) => m.id === selectedVaultMatId) ?? activeVaultList[0];
        const activeVaultOwned = materials[activeVaultMat.id] ?? 0;
        const foundInTab = activeVaultList.filter((m) => (materials[m.id] ?? 0) > 0).length;

        return (
          <div key="shop" className="ns-subtab-enter flex min-h-0 flex-1 flex-col desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1320px] desktop:grid-cols-[480px_1fr] desktop:gap-5 desktop:px-6 desktop:pb-3">
            {/* UPPER OPEN-STAGE BLACK-MARKET CATALYST COUNTER (3-Col Glowing Display Cases over bg-forge.webp!) */}
            <div className="flex shrink-0 flex-col px-3 pt-0.5 pb-3 desktop:h-full desktop:justify-between desktop:border-2 desktop:border-white/15 desktop:bg-[#07090f]/75 desktop:p-4 desktop:shadow-[4px_4px_0_#000]">
              <div>
              {/* Counter Header Ribbon */}
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="ns-vec-ribbon ns-vec-ribbon-yellow px-2.5 py-[4px]">
                  <span className="ns-font-comic whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#070709] italic uppercase">
                    BLACK-MARKET CATALYSTS
                  </span>
                </span>
                <span className="ctr-font-mono inline-flex h-[18px] -skew-x-8 items-center justify-center border border-[#00e5ff]/75 bg-[#070b14]/90 px-2 text-[7.5px] leading-none font-black text-[#00e5ff] uppercase shadow-[2px_2px_0_#000]">
                  <span className="skew-x-8 leading-none">★6 FORGE CORES</span>
                </span>
              </div>

              {/* 3-Column Cyber Vending Display Cases */}
              <div className="grid grid-cols-3 gap-2 desktop:gap-3">
                {META_SHOP_MATERIALS.map((mat, idx) => {
                  const price = mat.gemPrice ?? META_SHOP_MATERIAL_GEM_PRICE;
                  const owned = materials[mat.id] ?? 0;
                  const canBuy = save.gems >= price;
                  const accent = CATALYST_ACCENTS[idx % CATALYST_ACCENTS.length];
                  const roleTag = CATALYST_TAGS[idx % CATALYST_TAGS.length];

                  return (
                    <div
                      key={mat.id}
                      className="forge-shop-card p-2 desktop:p-2.5"
                      style={{ borderTop: `4px solid ${accent}` }}
                    >
                      {/* Top Stock Stamp + Role Tag */}
                      <div className="relative z-10 flex items-center justify-between gap-1">
                        <span
                          className="ctr-font-mono inline-flex h-[14px] items-center justify-center px-1 text-[6.5px] leading-none font-black text-[#070709] uppercase shadow-[1px_1px_0_#000]"
                          style={{ background: accent }}
                        >
                          <span className="leading-none">{roleTag}</span>
                        </span>
                        <span className="ctr-font-mono inline-flex h-[14px] items-center justify-center border border-white/40 bg-[#070709]/90 px-1 text-[7px] leading-none font-black text-[#f3e600]">
                          <span className="leading-none">×{owned}</span>
                        </span>
                      </div>

                      {/* Illuminated Center Display Pedestal */}
                      <div className="relative my-2 flex h-[54px] items-center justify-center desktop:my-3 desktop:h-[70px]">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-2 bottom-0 h-5 rounded-full opacity-45 blur-[6px]"
                          style={{ background: accent }}
                        />
                        <MaterialIcon
                          materialId={mat.id}
                          className="relative z-10 h-11 w-11 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)] desktop:h-14 desktop:w-14"
                        />
                      </div>

                      {/* Catalyst Name */}
                      <div className="relative z-10 mb-2 text-center">
                        <div className="ns-font-comic line-clamp-2 min-h-[22px] text-[9.5px] leading-[1.15] font-black text-white italic uppercase desktop:text-[10.5px]">
                          {mat.name}
                        </div>
                      </div>

                      {/* Price-Tag Buy Button */}
                      <button
                        type="button"
                        disabled={!canBuy}
                        aria-label={`Buy ${mat.name} for ${price} Gems`}
                        onClick={() => controller.buyShopMaterial(mat.id)}
                        className={`forge-price-btn ctr-touch-expand relative z-10 h-[28px] w-full desktop:h-[32px] ${
                          canBuy
                            ? 'cursor-pointer bg-[#00e5ff] !border-[#070709] !shadow-[2.5px_2.5px_0_#ff1e5a] hover:brightness-110'
                            : 'cursor-not-allowed bg-[#151a28] !border-white/25 opacity-65'
                        }`}
                      >
                        <span className="flex items-center justify-center gap-1">
                          <img
                            src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)}
                            className="h-3.5 w-3.5 object-contain"
                            alt=""
                          />
                          <span
                            className={`ns-font-comic text-[9.5px] leading-none font-black italic ${
                              canBuy ? 'text-[#070709]' : 'text-slate-300'
                            }`}
                          >
                            {price.toLocaleString('en-US')}
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
              </div>

              {/* DESKTOP CATALYST & MATERIAL VAULT INTEL */}
              <div className="hidden flex-col gap-2 border border-white/15 bg-[#090d18]/90 p-3 desktop:flex">
                <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                  <span className="ctr-font-mono text-[8.5px] font-black tracking-wider text-[#f3e600] uppercase">
                    BLACK-MARKET FORGE PROTOCOL
                  </span>
                  <span className="ctr-font-mono text-[8px] font-bold text-[#00e5ff] uppercase">
                    ★6 OVERLORD SYNTHESIS
                  </span>
                </div>
                <p className="text-[9.5px] leading-relaxed text-slate-200">
                  Every ★6 Overlord blueprint requires <span className="font-bold text-[#f3e600]">2× Boss Cores</span>,{' '}
                  <span className="font-bold text-purple-300">3× Trait Drops</span>, and{' '}
                  <span className="font-bold text-[#00e5ff]">1× Black-Market Catalyst</span>. Hunt Bosses and trait enemies inside the Tower, then purchase the final Catalyst here.
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="ctr-font-mono text-[8px] font-bold text-slate-400 uppercase">
                    READY BLUEPRINTS: {SIX_STAR_CHIBI_IDS.filter((id) => canCraftSixStarChibi(save, id)).length}/{SIX_STAR_CHIBI_IDS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => controller.changeForgeSubTab('craft6')}
                    className="ctr-font-mono border border-[#f3e600] bg-[#f3e600]/15 px-2.5 py-1 text-[8px] font-black text-[#f3e600] uppercase transition hover:bg-[#f3e600] hover:text-[#070709]"
                  >
                    OPEN CRAFT ★6 ›
                  </button>
                </div>
              </div>
            </div>

            {/* LOWER HAZARD-TAPE MATERIAL VAULT DRAWER (Boss Drops 12 + Trait Drops 6) */}
            <section
              aria-label="Material Vault Stash"
              className="armory-drawer relative z-20 flex min-h-0 flex-1 flex-col desktop:border-2 desktop:border-white/20 desktop:shadow-[4px_4px_0_#000]"
            >
              <div aria-hidden="true" className="zzz-hazard-trim shrink-0" />

              {/* Vault Switcher Bar */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/15 px-3 py-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setVaultTab('boss');
                      setSelectedVaultMatId(bossMats[0].id);
                    }}
                    className={`armory-tab-btn ctr-touch-expand h-[24px] px-2.5 ${
                      vaultTab === 'boss'
                        ? '!border-[#070709] !bg-[#f3e600] !shadow-[2px_2px_0_#ff1e5a]'
                        : 'hover:border-white/80'
                    }`}
                  >
                    <span
                      className={`ctr-font-mono whitespace-nowrap text-[7.5px] leading-none font-black uppercase ${
                        vaultTab === 'boss' ? 'text-[#070709]' : 'text-slate-200'
                      }`}
                    >
                      BOSS DROPS ({bossMats.length})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVaultTab('enemy');
                      setSelectedVaultMatId(enemyMats[0].id);
                    }}
                    className={`armory-tab-btn ctr-touch-expand h-[24px] px-2.5 ${
                      vaultTab === 'enemy'
                        ? '!border-[#070709] !bg-[#ff1e5a] !shadow-[2px_2px_0_#f3e600]'
                        : 'hover:border-white/80'
                    }`}
                  >
                    <span
                      className={`ctr-font-mono whitespace-nowrap text-[7.5px] leading-none font-black uppercase ${
                        vaultTab === 'enemy' ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      TRAIT DROPS ({enemyMats.length})
                    </span>
                  </button>
                </div>

                <span className="ctr-font-mono whitespace-nowrap text-[7.5px] font-black text-[#00e5ff] uppercase">
                  {foundInTab}/{activeVaultList.length} FOUND
                </span>
              </div>

              {/* Live Selected Material Inspector Ticker */}
              <div className="shrink-0 px-3 pt-2">
                <div
                  className="forge-ticker-strip flex items-center gap-2.5 px-2.5 py-1.5"
                  style={{ borderLeftColor: activeVaultMat.color }}
                >
                  <div
                    className="flex h-9 w-9 shrink-0 -skew-x-6 items-center justify-center border-2 bg-[#070a12]"
                    style={{ borderColor: activeVaultMat.color }}
                  >
                    <MaterialIcon
                      materialId={activeVaultMat.id}
                      className="h-6 w-6 skew-x-6 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="ns-font-comic truncate text-[10px] leading-none font-black text-white italic uppercase">
                        {activeVaultMat.name}
                      </span>
                      <span
                        className={`ctr-font-mono inline-flex h-[14px] shrink-0 items-center justify-center px-1.5 text-[7px] leading-none font-black ${
                          activeVaultOwned > 0
                            ? 'bg-[#f3e600] text-[#070709]'
                            : 'bg-white/15 text-slate-300'
                        }`}
                      >
                        <span className="leading-none">OWNED ×{activeVaultOwned}</span>
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[8px] leading-tight text-slate-200">
                      {activeVaultMat.description}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Column Comic Inventory Vault Grid */}
              <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-5">
                <div className="grid grid-cols-4 gap-2">
                  {activeVaultList.map((m) => {
                    const qty = materials[m.id] ?? 0;
                    const isSel = m.id === activeVaultMat.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={isSel}
                        onClick={() => setSelectedVaultMatId(m.id)}
                        className={`forge-vault-tile flex flex-col items-center justify-between px-1 pt-1.5 pb-1.5 text-center hover:brightness-115 ${
                          isSel ? 'forge-vault-tile-active' : ''
                        }`}
                      >
                        <div className="armory-comic-tile-inner relative flex w-full flex-col items-center gap-1">
                          {/* Stock Badge top-right */}
                          <span
                            className={`ctr-font-mono self-end px-1 py-[1px] text-[7px] leading-none font-black ${
                              qty > 0
                                ? 'bg-[#f3e600] text-[#070709]'
                                : 'bg-[#070709]/90 text-slate-400'
                            }`}
                          >
                            ×{qty}
                          </span>

                          {/* Material Icon */}
                          <MaterialIcon
                            materialId={m.id}
                            className={`h-8 w-8 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                              qty > 0 || isSel ? '' : 'opacity-65'
                            }`}
                          />

                          {/* Concise Name */}
                          <span className="line-clamp-1 w-full px-0.5 text-[7px] leading-none font-bold text-slate-100">
                            {m.name}
                          </span>
                        </div>

                        {/* Bottom Material Color Accent Bar */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                          style={{ background: m.color }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        );
      })()}

      {/* FIXED BOTTOM NAVIGATION BAR */}
      <BottomNav activeTab={lobbyUi.tab} save={save} lang={lang} onChangeTab={controller.changeTab} />

      {/* ★6 Recipe Confirmation Modal (Razor-sharp Vector Neo-Shibuya Shell) */}
      {inspectedRecipeId && (() => {
        const def = getChibiById(inspectedRecipeId);
        const passive = getPassiveById(def.passiveId);
        const recipe = getSixStarRecipe(inspectedRecipeId)!;
        const isOwned = Boolean(save.owned[inspectedRecipeId]);
        const craftable = canCraftSixStarChibi(save, inspectedRecipeId);
        const hasGold = save.gold >= recipe.goldCost;

        return (
          <ModalBackdrop
            onClose={() => controller.inspectForgeRecipe(null)}
            paddingClass="p-3.5"
            ariaLabel="Craft 6-Star Recipe"
            dialogId="forge-recipe"
            dialogClassName="ns-modal-9slice flex h-[min(86%,560px)] max-h-[90%] w-full max-w-[376px] desktop:max-w-[680px] flex-col overflow-visible text-white"
          >
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden p-4">
              {/* Showcase Header */}
              <div className="flex shrink-0 items-start justify-between gap-2 border-b border-white/15 pb-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="relative flex h-14 w-14 shrink-0 items-center justify-center border-2 border-[#ff1e5a] bg-[#090b10] p-1 shadow-[2px_2px_0_#000]">
                    <img src={chibiIdleUrl(inspectedRecipeId)} className="h-full w-full object-contain" alt="" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex -skew-x-7 items-center justify-center bg-[#ff1e5a] px-2 py-[3.5px]">
                        <span className="ns-font-comic skew-x-7 text-[8.5px] leading-none font-black text-white uppercase">
                          ★6 OVERLORD
                        </span>
                      </span>
                      <span className="ctr-font-mono text-[8px] font-bold text-slate-300 uppercase">
                        {def.archetype} · {def.trait}
                      </span>
                      {isOwned && (
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.forgeCheckmark)}
                          alt="Owned"
                          className="h-3.5 w-3.5 object-contain"
                        />
                      )}
                    </div>
                    <h3 className="ns-equip-title-underline ns-font-comic max-w-full text-[13.5px] leading-tight font-black text-white italic uppercase">
                      {def.name}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Close Recipe Details"
                  onClick={() => controller.inspectForgeRecipe(null)}
                  className="ns-parts-plate ctr-touch-expand h-8 w-8 shrink-0 transition hover:brightness-125 active:scale-90"
                >
                  <span className="ns-font-comic text-sm leading-none font-black text-white">✕</span>
                </button>
              </div>

              {/* Scrollable Passive + 6 Required Materials */}
              <div className="ctr-scroll-region mt-2.5 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
                <div className="border-l-4 border-[#f3e600] bg-white/[0.04] px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex -skew-x-7 items-center justify-center bg-[#f3e600] px-2 py-[3px]">
                      <span className="ns-font-comic skew-x-7 text-[7.5px] leading-none font-black text-[#070709] uppercase">
                        PASSIVE
                      </span>
                    </span>
                    <span className="ns-font-comic truncate text-[11px] font-black text-white italic uppercase">
                      {passive.name}
                    </span>
                  </div>
                  <p className="mt-1 text-[9.5px] leading-snug text-slate-200">{passive.description}</p>
                </div>

                <div>
                  <div className="ctr-font-mono mb-2 text-[8.5px] font-black tracking-wider text-[#00e5ff] uppercase">
                    REQUIRED MATERIALS (6)
                  </div>
                  <div className="grid grid-cols-2 gap-2 px-0.5">
                    {recipe.ingredients.map((ing) => {
                      const mat = getMaterialById(ing.materialId);
                      const have = materials[ing.materialId] ?? 0;
                      const ok = have >= ing.count;
                      return (
                        <div
                          key={ing.materialId}
                          className="ns-vec-mat flex h-[36px] items-center px-2.5"
                          style={{ borderLeft: `4px solid ${ok ? '#22C55E' : '#FF1E5A'}` }}
                        >
                          <div className="flex w-full min-w-0 items-center justify-between gap-1.5">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <MaterialIcon materialId={mat.id} className="h-4.5 w-4.5 shrink-0 object-contain" />
                              <span className="truncate text-[8px] font-bold text-white">{mat.name}</span>
                            </span>
                            <span
                              className={`ctr-font-mono shrink-0 text-[8.5px] font-black ${
                                ok ? 'text-[#f3e600]' : 'text-rose-400'
                              }`}
                            >
                              {have}/{ing.count}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer Action */}
              <div className="mt-3 flex shrink-0 items-center justify-between gap-3 border-t border-white/15 pt-3">
                <div className="ns-parts-plate h-[42px] px-3">
                  <span
                    className={`ctr-font-mono flex items-center gap-1.5 text-[10px] font-black ${
                      hasGold ? 'text-[#f3e600]' : 'text-rose-400'
                    }`}
                  >
                    <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-3.5 w-3.5 object-contain" alt="" />
                    <span>{recipe.goldCost.toLocaleString('en-US')}</span>
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!craftable}
                  onClick={() => handleCraftSixStar(inspectedRecipeId)}
                  className={`flex h-[42px] flex-1 items-center justify-center transition ${
                    craftable
                      ? 'ns-vec-btn-yellow cursor-pointer hover:brightness-105 active:scale-95'
                      : 'ns-vec-btn-disabled cursor-not-allowed !bg-[#161b26] !border-white/25'
                  }`}
                >
                  <span
                    className={`ns-font-comic text-[11px] leading-none font-black tracking-wider italic uppercase ${
                      craftable ? 'text-[#070709]' : 'text-slate-400'
                    }`}
                  >
                    {isOwned ? 'CRAFT (+80 ESS)' : 'CRAFT ★6'}
                  </span>
                </button>
              </div>
            </div>
          </ModalBackdrop>
        );
      })()}

      {/* ★7 APEX INTEL MODAL (Full Lv.1 / Lv.70 Stats, Passive & Switch Ability) */}
      {apexIntelOpen && lobbyUi.forgeSubTab === 'fuse7' && (() => {
        const activeApexId = SEVEN_STAR_CHIBI_IDS.includes(selectedApexId)
          ? selectedApexId
          : SEVEN_STAR_CHIBI_IDS[0];
        const def = getChibiById(activeApexId);
        const theme = getChibiCardTheme(def.rarity, def.trait);
        const passive = getPassiveById(def.passiveId);
        const sw = getSwitchAbilityById(def.switchAbilityId);
        const statsLv1 = computeChibiStats(def, 1, 7);
        const statsLv70 = computeChibiStats(def, 70, 7);
        const traitMeta = TRAIT_SYNERGY_META[def.trait];
        const accentHex = traitMeta?.color ?? '#00e5ff';

        return (
          <ModalBackdrop
            onClose={() => setApexIntelOpen(false)}
            paddingClass="p-2.5"
            ariaLabel={`${def.name} ★7 Apex Intel`}
            dialogId="forge-apex-intel"
            dialogClassName="p5-zine-shell nt-modal-in flex max-h-[90%] w-full max-w-[376px] desktop:max-w-[680px] flex-col overflow-hidden text-white"
          >
            <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-3 py-2">
              <div className="relative z-10 flex min-w-0 items-center gap-2">
                <span
                  className="ns-foil-apex ctr-font-mono inline-flex h-[22px] shrink-0 -skew-x-10 items-center justify-center border border-[#06070b] px-2 text-[8.5px] leading-none font-black uppercase shadow-[2px_2px_0_#06070b]"
                  style={{ background: theme.signatureBadge!.bg, color: theme.signatureBadge!.text }}
                >
                  <span className="skew-x-10">★7 APEX</span>
                </span>
                <h2 className="ns-font-comic truncate text-[14px] leading-none font-black text-white italic uppercase">
                  {def.name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close Apex Intel"
                onClick={() => setApexIntelOpen(false)}
                className="relative z-10 inline-flex h-7 w-7 shrink-0 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#e6002e] text-[13px] leading-none font-black text-white shadow-[2px_2px_0_#06070b] transition hover:brightness-110 active:scale-95"
              >
                <span className="skew-x-10">✕</span>
              </button>
            </div>

            <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
              {/* Showcase Hero + Trait */}
              <div
                className={`p5-zine-panel ${theme.foilClass} flex items-center gap-3 p-2.5`}
                style={{ background: theme.innerBg, borderLeft: `4px solid ${accentHex}` }}
              >
                <img
                  src={chibiIdleUrl(activeApexId)}
                  alt={def.name}
                  className="relative z-10 h-20 w-20 shrink-0 object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.95)]"
                />
                <div className="relative z-10 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className="ctr-font-mono border px-1.5 py-0.5 text-[7.5px] leading-none font-black uppercase"
                      style={{ borderColor: accentHex, color: accentHex, backgroundColor: '#06070bcc' }}
                    >
                      {def.trait}
                    </span>
                    <span className="ctr-font-mono border border-white/25 bg-[#06070bcc] px-1.5 py-0.5 text-[7.5px] leading-none font-black text-white uppercase">
                      {def.archetype}
                    </span>
                    <span className="ctr-font-mono bg-[#f3e600] px-1.5 py-0.5 text-[7.5px] leading-none font-black text-[#06070b] uppercase">
                      CAP LV.70
                    </span>
                  </div>
                  <p className="mt-1.5 text-[9px] leading-snug text-slate-100">
                    Sovereign ★7 unit forged from 3 unequipped ★6 Overlords. Starts at Awakening ★7 with compound combo engine.
                  </p>
                </div>
              </div>

              {/* Base Lv.1 vs Max Lv.70 Stat Comparison */}
              <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #f3e600' }}>
                <div className="ctr-font-mono mb-1.5 flex items-center justify-between text-[7.5px] font-black text-slate-400 uppercase">
                  <span>// COMBAT STATS</span>
                  <span className="text-[#f3e600]">LV.1 → LV.70 MAX</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { icon: ART_MANIFEST.uiKit.unitsIconMhp, label: 'MHP', v1: statsLv1.maxHp, v70: statsLv70.maxHp, color: '#22c55e' },
                    { icon: ART_MANIFEST.uiKit.unitsIconStr, label: 'STR', v1: statsLv1.str, v70: statsLv70.str, color: '#ff1e5a' },
                    { icon: ART_MANIFEST.uiKit.unitsIconAgi, label: 'AGI', v1: statsLv1.agi, v70: statsLv70.agi, color: '#f3e600' },
                    { icon: ART_MANIFEST.uiKit.unitsIconInt, label: 'INT', v1: statsLv1.int, v70: statsLv70.int, color: '#00e5ff' },
                  ].map((st) => (
                    <div
                      key={st.label}
                      className="flex flex-col items-center border border-white/15 bg-[#070a12] py-1.5"
                      style={{ borderBottom: `2px solid ${st.color}` }}
                    >
                      <img src={artUrl(st.icon)} className="h-3 w-3 object-contain" alt="" />
                      <span className="ctr-font-mono mt-1 text-[8px] leading-none font-bold text-slate-300">{st.v1}</span>
                      <span className="ctr-font-mono mt-0.5 text-[9.5px] leading-none font-black text-[#f3e600]">
                        {st.v70}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Signature Passive */}
              <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #00e5ff' }}>
                <div className="flex items-center gap-1.5">
                  <span className="ctr-font-mono bg-[#00e5ff] px-1.5 py-0.5 text-[7px] leading-none font-black text-[#06070b] uppercase">
                    PASSIVE
                  </span>
                  <span className="ns-font-comic text-[10.5px] leading-none font-black text-white italic uppercase">
                    {passive.name}
                  </span>
                </div>
                <p className="mt-1.5 text-[9.5px] leading-relaxed text-slate-200">{passive.description}</p>
              </div>

              {/* Switch Ability */}
              <div className="p5-zine-panel p-2.5" style={{ borderLeft: '4px solid #ff1e5a' }}>
                <div className="flex items-center gap-1.5">
                  <span className="ctr-font-mono bg-[#ff1e5a] px-1.5 py-0.5 text-[7px] leading-none font-black text-white uppercase">
                    SWITCH
                  </span>
                  <span className="ns-font-comic text-[10.5px] leading-none font-black text-white italic uppercase">
                    {sw.name}
                  </span>
                </div>
                <p className="mt-1.5 text-[9.5px] leading-relaxed text-slate-200">{sw.description}</p>
              </div>
            </div>
          </ModalBackdrop>
        );
      })()}

      {/* ★6 OVERLORD SACRIFICE PICKER MODAL (P5 Zine Style — opens when tapping SLOT I/II/III) */}
      {sacrificePickerOpen && lobbyUi.forgeSubTab === 'fuse7' && (
        <ModalBackdrop
          onClose={() => setSacrificePickerOpen(false)}
          paddingClass="p-2.5"
          ariaLabel="Select ★6 Overlord Sacrifice"
          dialogId="forge-sacrifice-picker"
          dialogClassName="p5-zine-shell nt-modal-in flex h-[min(86%,540px)] max-h-[90%] w-full max-w-[376px] desktop:max-w-[720px] flex-col overflow-hidden text-white"
        >
          {/* P5 Ransom-Note Header */}
          <div className="p5-zine-header flex shrink-0 items-center justify-between gap-2 px-3 py-2">
            <div className="relative z-10 flex items-center gap-2">
              <h2 className="ns-font-comic flex items-center gap-0.5 text-[14px] leading-none font-black text-white italic uppercase">
                <span className="p5-ransom-tile -rotate-3 bg-[#06070b] text-[#f3e600]">S</span>
                <span className="ns-text-stroke-sm">ACRIFICE</span>
                <span className="p5-ransom-tile ml-1 rotate-2 bg-[#ffffff] text-[#e6002e]">★6</span>
              </h2>
              <span className="ctr-font-mono bg-[#06070b] px-1.5 py-0.5 text-[9px] leading-none font-black text-[#f3e600]">
                {selectedSacrificeIds.length}/3
              </span>
            </div>
            <button
              type="button"
              aria-label="Close Sacrifice Picker"
              onClick={() => setSacrificePickerOpen(false)}
              className="relative z-10 inline-flex h-7 w-7 -skew-x-10 items-center justify-center border-2 border-[#06070b] bg-[#e6002e] text-[13px] leading-none font-black text-white shadow-[2px_2px_0_#06070b] transition hover:brightness-110 active:scale-95"
            >
              <span className="skew-x-10">✕</span>
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col p-3">
            {/* Owned ★6 Grid or Helpful Craft ★6 Redirect */}
            <div className="ctr-scroll-region min-h-0 flex-1 overflow-y-auto pr-0.5">
              {ownedSixStars.length > 0 ? (
                <>
                  <div className="ctr-font-mono mb-2 text-[8px] font-bold text-slate-300 uppercase">
                    Select 3 unequipped ★6 Overlords ({eligibleSacrifices.length} available · units in active Squad are locked).
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {ownedSixStars.map((sid) => {
                      const sDef = getChibiById(sid);
                      const sTheme = getChibiCardTheme(sDef.rarity, sDef.trait);
                      const inSquad = save.teamIds.includes(sid);
                      const slotOrder = selectedSacrificeIds.indexOf(sid);
                      const picked = slotOrder !== -1;
                      return (
                        <button
                          key={sid}
                          type="button"
                          disabled={inSquad}
                          onClick={() => controller.toggleForgeSacrifice(sid)}
                          className={`relative flex aspect-[195/225] w-full flex-col justify-between overflow-hidden text-left transition ${
                            inSquad
                              ? 'cursor-not-allowed opacity-40 grayscale'
                              : picked
                                ? 'drop-shadow-[0_0_8px_rgba(243,230,0,0.65)] active:scale-95'
                                : 'hover:brightness-110 active:scale-95'
                          }`}
                        >
                          <img
                            src={artUrl(
                              picked
                                ? ART_MANIFEST.uiKit.loadoutRosterCardActive
                                : ART_MANIFEST.uiKit.loadoutRosterCard,
                            )}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                          />
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-x-[6%] top-[5.5%] bottom-[17.5%] z-[5] ${inSquad ? '' : sTheme.foilClass}`}
                            style={{ background: sTheme.innerBg }}
                          />
                          <div className="pointer-events-none relative z-10 flex w-full items-center justify-between px-[8%] pt-[6%]">
                            <img
                              src={artUrl(UNITS_ARCH_ICON[sDef.archetype])}
                              className="h-3.5 w-3.5 object-contain"
                              alt=""
                            />
                            {picked ? (
                              <span className="ctr-font-mono bg-[#f3e600] px-1 py-[1px] text-[7px] leading-none font-black text-[#070709]">
                                #{slotOrder + 1}
                              </span>
                            ) : inSquad ? (
                              <span className="ctr-font-mono bg-rose-600 px-1 py-[1px] text-[6.5px] leading-none font-black text-white">
                                SQUAD
                              </span>
                            ) : (
                              <span
                                className="ctr-font-mono border px-1 py-[1px] text-[6.5px] leading-none font-black uppercase shadow-[1px_1px_0_#000]"
                                style={{
                                  background: sTheme.signatureBadge!.bg,
                                  color: sTheme.signatureBadge!.text,
                                  borderColor: sTheme.signatureBadge!.border,
                                }}
                              >
                                OVL ★6
                              </span>
                            )}
                          </div>
                          <div className="pointer-events-none absolute inset-x-[10%] top-[20%] bottom-[19%] z-10 flex items-center justify-center">
                            <img
                              src={chibiIdleUrl(sid)}
                              alt={sDef.name}
                              className="h-full w-full object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]"
                            />
                          </div>
                          <div className="pointer-events-none absolute inset-x-[5%] top-[82.6%] bottom-[6.5%] z-10 flex items-center justify-center px-1">
                            <span
                              className={`line-clamp-1 text-center text-[7.5px] leading-none font-extrabold uppercase ${
                                picked ? 'text-[#ffd426]' : 'text-white'
                              }`}
                            >
                              {sDef.name}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-6 text-center">
                  <div className="ns-font-comic text-[13px] font-black text-[#f3e600] uppercase">
                    NO ★6 OVERLORDS OWNED YET ({ownedSixStars.length}/21)
                  </div>
                  <p className="max-w-[260px] text-[9.5px] leading-relaxed text-slate-300">
                    Fusion ★7 requires sacrificing <b className="text-white">3 unequipped ★6 Overlords</b>. Craft your ★6 Overlords first in the <b className="text-[#f3e600]">CRAFT ★6</b> tab using Tower Boss &amp; Enemy materials!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSacrificePickerOpen(false);
                      controller.changeForgeSubTab('craft6');
                    }}
                    className="ns-vec-btn-yellow flex h-[38px] items-center justify-center px-5 transition hover:brightness-110 active:scale-95"
                  >
                    <span className="ns-font-comic text-[10.5px] leading-none font-black tracking-wider text-[#070709] italic uppercase">
                      GO TO CRAFT ★6 ›
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Footer */}
            {ownedSixStars.length > 0 && (
              <div className="mt-2.5 flex shrink-0 items-center justify-between gap-2 border-t border-white/15 pt-2.5">
                {eligibleSacrifices.length < 3 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSacrificePickerOpen(false);
                      controller.changeForgeSubTab('craft6');
                    }}
                    className="ctr-font-mono border border-[#00e5ff]/60 bg-[#00e5ff]/12 px-2.5 py-2 text-[8.5px] font-black text-[#00e5ff] uppercase transition hover:brightness-115"
                  >
                    CRAFT MORE ★6 ›
                  </button>
                ) : (
                  <span className="ctr-font-mono text-[8.5px] font-bold text-emerald-300">
                    {selectedSacrificeIds.length === 3 ? 'ALTAR READY TO FUSE!' : `PICK ${3 - selectedSacrificeIds.length} MORE`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSacrificePickerOpen(false)}
                  className="ns-vec-btn-yellow flex h-[34px] items-center justify-center px-5 transition hover:brightness-110 active:scale-95"
                >
                  <span className="ns-font-comic text-[10px] leading-none font-black tracking-wider text-[#070709] italic uppercase">
                    DONE ({selectedSacrificeIds.length}/3)
                  </span>
                </button>
              </div>
            )}
          </div>
        </ModalBackdrop>
      )}

      {/* 2-STAGE CINEMATIC ★6 CRAFT & ★7 FUSION CUTSCENE + HOLOGRAPHIC MINI-POPUP REVEAL */}
      {forgeReveal && forgeReveal.phase === 'video' && (
        <CutsceneVideoOverlay
          videoId={forgeReveal.tier === 7 ? 'summon-mythic' : 'summon-standard'}
          label={forgeReveal.tier === 7 ? 'APEX ★7 ASCENSION RITUAL' : 'OVERLORD ★6 FORGE RITUAL'}
          reducedMotion={reducedMotion}
          zClass="z-[70]"
          onComplete={() => setForgeReveal((prev) => (prev ? { ...prev, phase: 'reveal' } : null))}
          onFallback={() => setForgeReveal((prev) => (prev ? { ...prev, phase: 'reveal' } : null))}
        />
      )}

      {forgeReveal && forgeReveal.phase === 'reveal' && (() => {
        const isApex = forgeReveal.tier === 7;
        const revDef = getChibiById(forgeReveal.chibiId);
        const revTheme = getChibiCardTheme(revDef.rarity, revDef.trait);
        const revPassive = getPassiveById(revDef.passiveId);
        const revStats = computeChibiStats(revDef, 1, forgeReveal.tier);
        const revTrait = TRAIT_SYNERGY_META[revDef.trait];
        const revAccent = revTrait?.color ?? (isApex ? '#00e5ff' : '#ff1e5a');
        const passiveAccent = isApex ? '#00e5ff' : '#ff1e5a';

        return (
          <ModalBackdrop
            onClose={() => setForgeReveal(null)}
            zClass="z-[70]"
            paddingClass="p-3"
            ariaLabel={isApex ? `${revDef.name} ★7 Apex Awakened` : `${revDef.name} ★6 Overlord Forged`}
            dialogId="forge-unit-reveal"
            dialogClassName="p5-zine-shell nt-modal-in flex w-full max-w-[356px] desktop:max-w-[600px] flex-col overflow-hidden text-white"
          >
            <div className="p5-zine-header flex items-center justify-center px-3 py-2.5">
              <div className="relative z-10 text-center">
                <div
                  className="ctr-font-mono text-[8px] font-black tracking-[0.2em] uppercase"
                  style={{ color: isApex ? '#00e5ff' : '#f3e600' }}
                >
                  {isApex ? '✦ APEX ASCENSION COMPLETE ✦' : '✦ SOUL FORGE COMPLETE ✦'}
                </div>
                <h2 className="ns-font-comic mt-1 text-[16px] leading-none font-black text-[#f3e600] italic uppercase drop-shadow-[0_2px_4px_#000]">
                  {forgeReveal.isDuplicate
                    ? isApex
                      ? '+150 ESSENCE BONUS!'
                      : '+80 ESSENCE BONUS!'
                    : isApex
                      ? '★7 APEX AWAKENED!'
                      : '★6 OVERLORD FORGED!'}
                </h2>
              </div>
            </div>

            <div
              className={`relative flex flex-col items-center px-4 pt-5 pb-4 ${revTheme.foilClass}`}
              style={{
                background: `radial-gradient(circle at 50% 34%, ${revAccent}55 0%, rgba(10,12,22,0.96) 72%)`,
              }}
            >
              <img
                src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                alt=""
                aria-hidden="true"
                className="ns-spark-pulse pointer-events-none absolute top-3 right-6 z-20 h-9 w-9 object-contain"
              />
              <img
                src={chibiIdleUrl(forgeReveal.chibiId)}
                alt={revDef.name}
                className="ns-mirror-float relative z-10 h-36 w-36 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.95)]"
              />
              <div className="relative z-10 mt-2 text-center">
                <span
                  className="ctr-font-mono inline-flex -skew-x-10 border border-[#06070b] px-2 py-0.5 text-[8px] leading-none font-black uppercase shadow-[2px_2px_0_#e6002e]"
                  style={{ background: revTheme.signatureBadge!.bg, color: revTheme.signatureBadge!.text }}
                >
                  <span className="skew-x-10">
                    {isApex ? '★7 APEX' : '★6 OVL'} · {revDef.trait} · {revDef.archetype}
                  </span>
                </span>
                <div className="ns-font-comic mt-1.5 text-[18px] leading-none font-black text-white italic uppercase">
                  {revDef.name}
                </div>
              </div>

              <div className="relative z-10 mt-3 grid w-full grid-cols-4 gap-1.5">
                {[
                  { label: 'MHP', val: revStats.maxHp, color: '#22c55e' },
                  { label: 'STR', val: revStats.str, color: '#ff1e5a' },
                  { label: 'AGI', val: revStats.agi, color: '#f3e600' },
                  { label: 'INT', val: revStats.int, color: '#00e5ff' },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="flex flex-col items-center border border-white/20 bg-[#070912]/90 py-1.5"
                    style={{ borderBottom: `2px solid ${s.color}` }}
                  >
                    <span className="ctr-font-mono text-[7px] font-bold text-slate-400">{s.label}</span>
                    <span className="ctr-font-mono mt-0.5 text-[10px] leading-none font-black text-white">{s.val}</span>
                  </div>
                ))}
              </div>

              <div
                className="relative z-10 mt-2.5 w-full border border-white/20 border-l-4 bg-[#070912]/92 px-2.5 py-2"
                style={{ borderLeftColor: passiveAccent }}
              >
                <div className="ctr-font-mono text-[8px] font-black uppercase" style={{ color: passiveAccent }}>
                  {revPassive.name}
                </div>
                <p className="mt-0.5 text-[8.5px] leading-snug text-slate-200">{revPassive.description}</p>
              </div>

              <button
                type="button"
                onClick={() => setForgeReveal(null)}
                className={`relative z-10 mt-3.5 h-[40px] w-full cursor-pointer ${
                  isApex
                    ? 'apex-fuse-cta'
                    : 'inline-flex -skew-x-7 items-center justify-center border-2 border-[#06070b] bg-[#f3e600] shadow-[3.5px_3.5px_0_#e6002e] transition hover:brightness-105 active:scale-95'
                }`}
              >
                <span className="ns-font-comic skew-x-7 text-[12px] leading-none font-black tracking-wider text-[#06070b] italic uppercase">
                  {isApex ? 'CLAIM SOVEREIGN ›' : 'CLAIM OVERLORD ›'}
                </span>
              </button>
            </div>
          </ModalBackdrop>
        );
      })()}
    </div>
  );
}
