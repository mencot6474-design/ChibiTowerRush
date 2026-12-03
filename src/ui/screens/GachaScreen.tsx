import { useRef, useState } from 'react';
import { SKILL_CATALOG, getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { CHIBI_CATALOG, getChibiById } from '../../game/ChibiCatalog';
import { getEquipmentById } from '../../game/EquipmentCatalog';
import type { GachaBannerKind, MetaSaveState } from '../../game/GameTypes';
import {
  EQUIP_PITY_THRESHOLD,
  EQUIP_PULL_GEMS,
  EQUIP_PULL_GOLD,
  MAX_EQUIPMENT_CAPACITY,
  PREMIUM_PITY_THRESHOLD,
  PREMIUM_PULL_GEMS,
  SKILL_PITY_THRESHOLD,
  SKILL_PULL_GEMS,
  SKILL_PULL_GOLD,
  SPECIAL_PULL_GOLD,
  STANDARD_PULL_GOLD,
} from '../../game/MetaEngine';
import type { GameController, LobbyUiState } from '../GameStore';
import { BottomNav } from '../components/BottomNav';
import { CutsceneVideoOverlay } from '../components/CutsceneVideoOverlay';
import { EquipmentIcon, SkillIcon } from '../components/Icons';
import { ModalBackdrop, useModalFocusTrap } from '../components/Modal';
import { SummonCanvasVfx } from '../components/SummonCanvasVfx';

interface GachaScreenProps {
  save: MetaSaveState;
  lobbyUi: LobbyUiState;
  lang?: 'en' | 'id';
  controller: GameController;
}

const SHOWCASE_STYLES = [
  {
    accent: '#EF4444',
    bg: 'linear-gradient(160deg, #421111 0%, #24090c 65%, #090b10 100%)',
    sparkle: 'top-left' as const,
  },
  {
    accent: '#00E5FF',
    bg: 'linear-gradient(160deg, #0b2d3c 0%, #0a1824 65%, #090b10 100%)',
    sparkle: null,
  },
  {
    accent: '#F3E600',
    bg: 'linear-gradient(160deg, #3b2d0a 0%, #1c1608 65%, #090b10 100%)',
    sparkle: null,
  },
  {
    accent: '#A78BFA',
    bg: 'linear-gradient(160deg, #2a1444 0%, #160c26 65%, #090b10 100%)',
    sparkle: 'bottom-right' as const,
  },
] as const;

function renderPityTrack(label: string, current: number, threshold: number) {
  const filledCount = Math.min(10, Math.max(0, Math.round((current / threshold) * 10)));
  return (
    <div className="relative z-[2] -mx-2.5 -mb-3 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 pt-3 pb-2.5">
      <div className="ctr-font-mono mb-1.5 flex items-center justify-between text-[8.5px] leading-none font-black tracking-wider">
        <span className="text-white uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">{label}</span>
        <span className="text-[#f3e600] drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
          {current} / {threshold}
        </span>
      </div>
      <div className="grid grid-cols-10 gap-[3px] px-0.5">
        {Array.from({ length: 10 }, (_, idx) => {
          const isFilled = idx < filledCount;
          const isLead = isFilled && idx === filledCount - 1;
          const pipBg = !isFilled
            ? '#090B10'
            : filledCount === 1
              ? 'linear-gradient(90deg, #00E5FF 0%, #00E5FF 60%, #F3E600 100%)'
              : isLead
                ? '#F3E600'
                : '#00E5FF';
          return (
            <div
              key={idx}
              className="h-[11px] -skew-x-7 border-2 border-white"
              style={{
                background: pipBg,
                boxShadow: isFilled
                  ? isLead
                    ? '0 0 8px rgba(243,230,0,0.7), 1px 1px 0 #000'
                    : '0 0 7px rgba(0,229,255,0.65), 1px 1px 0 #000'
                  : '1px 1px 0 #000',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function GachaScreen({ save, lobbyUi, lang = 'en', controller }: GachaScreenProps) {
  const category = lobbyUi.gachaCategory;
  const currency = lobbyUi.gachaCurrency;
  const specialReady = save.specialGachaPullsLeft > 0 && save.specialGachaPool.length > 0;
  const ownedCount = Object.keys(save.owned).length;

  const activeResultsCount =
    category === 'equip'
      ? lobbyUi.lastEquipPullResults.length
      : category === 'skill'
        ? lobbyUi.lastSkillPullResults.length
        : lobbyUi.lastPullResults.length;

  const showRevealModal = !lobbyUi.gachaSummoning && activeResultsCount > 0;
  const revealDialogRef = useRef<HTMLDivElement | null>(null);
  useModalFocusTrap(revealDialogRef, showRevealModal, {
    onClose: controller.clearPullResults,
    closeOnEscape: true,
  });

  const highestRarity =
    category === 'equip'
      ? lobbyUi.lastEquipPullResults.reduce((m, r) => Math.max(m, r.rarity), 1)
      : category === 'skill'
        ? lobbyUi.lastSkillPullResults.reduce((m, r) => Math.max(m, r.rarity), 1)
        : lobbyUi.lastPullResults.reduce((m, r) => Math.max(m, r.rarity), 1);

  const isUnit = category === 'unit';
  const activeUnitBanner = lobbyUi.activeGachaBanner;
  const isMythicStyle = isUnit ? activeUnitBanner === 'premium' : currency === 'gems';

  const cost1 =
    category === 'equip'
      ? currency === 'gems'
        ? EQUIP_PULL_GEMS
        : EQUIP_PULL_GOLD
      : category === 'skill'
        ? currency === 'gems'
          ? SKILL_PULL_GEMS
          : SKILL_PULL_GOLD
        : activeUnitBanner === 'premium'
          ? PREMIUM_PULL_GEMS
          : activeUnitBanner === 'special'
            ? SPECIAL_PULL_GOLD
            : STANDARD_PULL_GOLD;

  const cost10 = isUnit && activeUnitBanner === 'special' ? 0 : Math.round(cost1 * 9);

  const can1 =
    category === 'equip'
      ? save.equipmentInventory.length + 1 <= MAX_EQUIPMENT_CAPACITY &&
        (currency === 'gems' ? save.gems >= cost1 : save.gold >= cost1)
      : category === 'skill'
        ? currency === 'gems'
          ? save.gems >= cost1
          : save.gold >= cost1
        : activeUnitBanner === 'premium'
          ? save.gems >= cost1
          : activeUnitBanner === 'special'
            ? specialReady && save.gold >= cost1
            : save.gold >= cost1;

  const can10 =
    cost10 > 0 &&
    (category === 'equip'
      ? save.equipmentInventory.length + 10 <= MAX_EQUIPMENT_CAPACITY &&
        (currency === 'gems' ? save.gems >= cost10 : save.gold >= cost10)
      : category === 'skill'
        ? currency === 'gems'
          ? save.gems >= cost10
          : save.gold >= cost10
        : activeUnitBanner === 'premium'
          ? save.gems >= cost10
          : save.gold >= cost10);

  const pullCurrIcon = isMythicStyle
    ? ART_MANIFEST.uiKit.gachaIconCrystal
    : ART_MANIFEST.uiKit.iconGold;

  const triggerPull = (count: 1 | 10) => {
    if (category === 'equip') controller.pullEquipGacha(currency, count);
    else if (category === 'skill') controller.pullSkillGacha(currency, count);
    else controller.pullUnitGacha(activeUnitBanner, count);
  };

  const bagChipText =
    category === 'equip'
      ? `BAG ${save.equipmentInventory.length}/${MAX_EQUIPMENT_CAPACITY}`
      : category === 'skill'
        ? `SKILLS ${Object.keys(save.ownedSkills).length}/${SKILL_CATALOG.length}`
        : `ROSTER ${ownedCount}/${CHIBI_CATALOG.length}`;

  const kickerText =
    category === 'equip'
      ? currency === 'gems'
        ? 'MYTHIC BANNER'
        : 'STANDARD BANNER'
      : category === 'skill'
        ? currency === 'gems'
          ? 'MYTHIC ARCHIVE'
          : 'TACTICAL ARCHIVE'
        : activeUnitBanner === 'premium'
          ? 'ASTRAL ELITE'
          : activeUnitBanner === 'special'
            ? 'RUN RECOVERY'
            : 'STANDARD RECRUIT';

  const heroTitle =
    category === 'equip'
      ? currency === 'gems'
        ? 'MYTHIC SOUL FORGE'
        : 'SOUL EQUIPMENT FORGE'
      : category === 'skill'
        ? currency === 'gems'
          ? 'MYTHIC SKILL GRIMOIRE'
          : 'ACTIVE SKILL SUMMON'
        : activeUnitBanner === 'premium'
          ? 'ASTRAL ELITE BANNER'
          : activeUnitBanner === 'special'
            ? 'POST-RUN RECOVERY'
            : 'STANDARD CHIBI BANNER';

  const heroSubtitle =
    category === 'equip'
      ? '6 Slots · 2 / 4 / 6pc Set Bonuses'
      : category === 'skill'
        ? 'Dupes level up Skills (+5% / Lv)'
        : activeUnitBanner === 'premium'
          ? '★2–★5 Pool · ★4+ Pity'
          : activeUnitBanner === 'special'
            ? `${save.specialGachaPullsLeft} Left · Last Run Enemies`
            : '★1–★4 Pool · Dupes → Shards';

  const featuredEquipIds = [
    'eq-wpn-ember-gauntlet',
    'eq-hlm-starwell-crown',
    'eq-wng-solaris-halo',
    'eq-cor-nightmare-core',
  ];
  const featuredSkillIds = ['overdrive-slash', 'zero-spark', 'abyssal-judgment', 'eternal-aegis'];
  const featuredUnitIds =
    activeUnitBanner === 'premium'
      ? ['abyssal-leviathan', 'eclipse-monarch', 'chrono-sovereign', 'solaris-queen']
      : activeUnitBanner === 'special'
        ? (save.specialGachaPool.length > 0
            ? save.specialGachaPool
            : ['bramble-cat', 'cleaver-bunny', 'abyss-watcher', 'crimson-ronin']
          ).slice(0, 4)
        : ['crimson-ronin', 'frost-vanguard', 'chrono-maiden', 'cyber-ki-brawler'];

  return (
    <div className="ns-gacha-backdrop pointer-events-auto relative flex h-full w-full flex-col overflow-hidden text-white select-none">
      {/* SECTION 1: TOP HEADER BAR (Razor-sharp Pure CSS Neo-Shibuya) */}
      <header className="relative flex h-[46px] shrink-0 items-center justify-between gap-2 px-3 pt-2 pb-1 desktop:mx-auto desktop:w-full desktop:max-w-[780px] desktop:px-4">
        <div className="ns-parts-plate ns-parts-title-plate h-[28px] shrink-0 px-2.5">
          <div className="flex items-center gap-1.5">
            <img
              src={artUrl(ART_MANIFEST.uiKit.iconGacha)}
              className="h-4 w-4 shrink-0 object-contain"
              alt=""
            />
            <h1 className="ns-font-comic whitespace-nowrap text-[12px] leading-none font-black tracking-[0.06em] text-white italic uppercase">
              SUMMON
            </h1>
          </div>
        </div>

        <div className="ns-parts-plate h-[26px] shrink-0 px-2.5">
          <div className="ctr-font-mono flex items-center gap-2 text-[9px] leading-none font-extrabold">
            <span className="flex items-center gap-1 text-white">
              <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-3 w-3 object-contain" alt="" />
              <span>{save.gold.toLocaleString('en-US')}</span>
            </span>
            <span className="h-2.5 w-px bg-white/20" />
            <span className="flex items-center gap-1 text-[#38bdf8]">
              <img src={artUrl(ART_MANIFEST.uiKit.gachaIconCrystal)} className="h-3.5 w-3 object-contain" alt="" />
              <span>{save.gems.toLocaleString('en-US')}</span>
            </span>
            <span className="h-2.5 w-px bg-white/20" />
            <span className="flex items-center gap-1 text-violet-300">
              <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} className="h-3 w-3 object-contain" alt="" />
              <span>{save.essence.toLocaleString('en-US')}</span>
            </span>
          </div>
        </div>
      </header>

      {/* SECTION 2: CATEGORY TABS & SUB-BANNER TOGGLE (Razor-sharp Vector Slanted Plates) */}
      <div className="shrink-0 desktop:mx-auto desktop:w-full desktop:max-w-[780px] desktop:px-1">
        {/* Row 1: 3 Equal Slanted Category Tabs */}
        <div
          role="tablist"
          aria-label="Gacha Categories"
          className="grid grid-cols-3 gap-2.5 px-3.5 pt-2 pb-1.5"
        >
          {(
            [
              { id: 'equip', label: 'SOUL GEAR' },
              { id: 'skill', label: 'SKILLS' },
              { id: 'unit', label: 'CHIBIS' },
            ] as const
          ).map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => controller.selectGachaCategory(c.id)}
                className={`h-[32px] w-full transition hover:brightness-110 active:scale-95 ${
                  active ? 'ns-vec-tab-yellow' : 'ns-vec-tab-dark'
                }`}
              >
                <span
                  className={`ns-font-comic whitespace-nowrap text-[10.5px] leading-none font-black tracking-wider uppercase ${
                    active ? 'text-[#070709] italic' : 'text-slate-300'
                  }`}
                >
                  {c.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Sub-Banner Toggle */}
        {category !== 'unit' ? (
          <div className="grid grid-cols-2 gap-2.5 px-3.5 pb-2.5">
            <button
              type="button"
              onClick={() => controller.selectGachaCurrency('gold')}
              className={`h-[30px] w-full transition hover:brightness-110 active:scale-95 ${
                currency === 'gold' ? 'ns-vec-tab-cyan' : 'ns-vec-tab-dark'
              }`}
            >
              <span
                className={`ns-font-comic whitespace-nowrap text-[9.5px] leading-none font-black tracking-wide uppercase ${
                  currency === 'gold' ? 'text-[#070709] italic' : 'text-slate-200'
                }`}
              >
                {category === 'equip' ? 'GOLD FORGE · ★1–★4' : 'GOLD TOME · ★1–★4'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => controller.selectGachaCurrency('gems')}
              className={`h-[30px] w-full transition hover:brightness-110 active:scale-95 ${
                currency === 'gems' ? 'ns-vec-tab-cyan' : 'ns-vec-tab-dark'
              }`}
            >
              <span
                className={`ns-font-comic whitespace-nowrap text-[9.5px] leading-none font-black tracking-wide uppercase ${
                  currency === 'gems' ? 'text-[#070709] italic' : 'text-slate-200'
                }`}
              >
                {category === 'equip' ? 'MYTHIC FORGE · ★2–★5' : 'MYTHIC TOME · ★2–★5'}
              </span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 px-3.5 pb-2.5">
            {(['standard', 'premium', 'special'] as GachaBannerKind[]).map((b) => {
              const active = activeUnitBanner === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => controller.selectGachaBanner(b)}
                  className={`h-[28px] w-full transition hover:brightness-110 active:scale-95 ${
                    active ? 'ns-vec-tab-cyan' : 'ns-vec-tab-dark'
                  }`}
                >
                  <span
                    className={`ns-font-comic whitespace-nowrap text-[9px] leading-none font-black tracking-wide uppercase ${
                      active ? 'text-[#070709] italic' : 'text-slate-200'
                    }`}
                  >
                    {b === 'special' && specialReady ? 'SPECIAL ★' : b}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 3: HERO COSMIC BANNER STAGE (flex-1 min-h-0, crisp white comic window over live Neo-Shibuya Vortex!) */}
      <section
        aria-label="Summon Banner Showcase"
        className="relative mx-3 flex min-h-0 flex-1 flex-col justify-between overflow-hidden border-[3px] border-white bg-[#090b10]/20 px-2.5 pt-2.5 pb-3 shadow-[0_6px_0_#000000] desktop:mx-auto desktop:w-full desktop:max-w-[750px] desktop:px-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-black/40 via-black/10 to-black/70"
        />

        {/* Top Overlay Row: Crisp Vector BAG Chip + DROP RATES Chip */}
        <div className="relative z-[2] flex items-center justify-between gap-2 px-0.5">
          <div className="ns-vec-pill-cyan h-[24px] px-2.5">
            <span className="ctr-font-mono whitespace-nowrap text-[8.5px] leading-none font-black text-white uppercase">
              {bagChipText}
            </span>
          </div>

          <button
            type="button"
            onClick={() => controller.toggleGachaRates(true)}
            className="ns-vec-btn-cyan ctr-touch-expand h-[24px] px-3 transition hover:brightness-110 active:scale-95"
          >
            <span className="ns-font-comic whitespace-nowrap text-[8.5px] leading-none font-black tracking-wide text-[#070709] uppercase">
              DROP RATES &gt;
            </span>
          </button>
        </div>

        {/* Center Title Lockup */}
        <div
          key={`${category}-${currency}-${activeUnitBanner}`}
          className="ns-subtab-enter relative z-[2] my-auto flex flex-col items-center py-1 text-center"
        >
          {/* Slanted Yellow Kicker Ribbon */}
          <span className="ns-vec-ribbon ns-vec-ribbon-yellow z-10 mb-0.5 px-3 py-[3px]">
            <span className="ns-font-comic whitespace-nowrap text-[9px] leading-none font-black tracking-wider text-[#070709] italic uppercase">
              {kickerText}
            </span>
          </span>

          {/* Jagged Cyan+Pink Title Backing Slash (native aspect object-contain) */}
          <div className="relative flex w-full items-center justify-center px-1 py-1">
            <img
              src={artUrl(ART_MANIFEST.uiKit.gachaTitleSlash)}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-[54px] w-[84%] max-w-[290px] -translate-x-1/2 -translate-y-1/2 object-contain"
            />
            <h2 className="ns-font-comic ns-gacha-hero-title relative z-10 text-[22px] leading-none font-black tracking-wide uppercase sm:text-[26px]">
              {heroTitle}
            </h2>
          </div>

          {/* Crisp Neo-Shibuya Subtitle Tag */}
          <div className="mt-1.5">
            <span className="ns-stage-caption text-[8.5px] sm:text-[9.5px]">
              {heroSubtitle}
            </span>
          </div>
        </div>

        {/* 4 Featured Showcase Cards (Crisp Vector 3:4 Slanted Frames + Sparkle Accents) */}
        <div className="relative z-[2] my-1.5 grid grid-cols-4 gap-2 px-0.5 desktop:mx-auto desktop:w-full desktop:max-w-[540px] desktop:gap-3.5">
          {SHOWCASE_STYLES.map((st, idx) => (
            <div
              key={st.accent}
              className="ns-vec-card flex aspect-[3/4] w-full items-center justify-center"
              style={{
                background: st.bg,
                border: '2px solid #ffffff',
                boxShadow: `inset 0 0 0 2px ${st.accent}, 3px 3px 0 #000`,
              }}
            >
              {st.sparkle === 'top-left' && (
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0.5 left-0.5 z-10 h-5 w-5 object-contain"
                />
              )}
              {st.sparkle === 'bottom-right' && (
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0.5 bottom-0.5 z-10 h-4.5 w-4.5 object-contain opacity-90"
                />
              )}
              <div className="ns-vec-card-unskew relative z-10 flex h-[78%] w-[78%] items-center justify-center">
                {category === 'equip' && (
                  <EquipmentIcon
                    defId={featuredEquipIds[idx]}
                    className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                  />
                )}
                {category === 'skill' && (
                  <SkillIcon
                    skillId={featuredSkillIds[idx]}
                    className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                  />
                )}
                {category === 'unit' && featuredUnitIds[idx] && (
                  <img
                    src={chibiIdleUrl(featuredUnitIds[idx])}
                    alt=""
                    className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                  />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Pity Bar (or Standard Info Bar) */}
        {category === 'equip' && currency === 'gems' ? (
          renderPityTrack('MYTHIC PITY GUARANTEE', save.equipPity, EQUIP_PITY_THRESHOLD)
        ) : category === 'skill' && currency === 'gems' ? (
          renderPityTrack('MYTHIC PITY GUARANTEE', save.skillPity, SKILL_PITY_THRESHOLD)
        ) : category === 'unit' && activeUnitBanner === 'premium' ? (
          renderPityTrack('ASTRAL PITY GUARANTEE', save.premiumPity, PREMIUM_PITY_THRESHOLD)
        ) : (
          <div className="relative z-[2] -mx-2.5 -mb-3 flex justify-center bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 pt-2.5 pb-2">
            <span className="ns-label-tag text-[8px]">
              {category === 'equip'
                ? 'Enhance Slots (+100) in Parts'
                : category === 'skill'
                  ? '★1–★4 Skills · STR / AGI / INT / MHP'
                  : '★6–★7 crafted in Forge'}
            </span>
          </div>
        )}
      </section>

      {/* SECTION 4: BOTTOM SUMMON CTA ROW (Fixed Height 52px, Razor-sharp Vector CTAs) */}
      <div
        className={`mx-3.5 my-2.5 grid h-[52px] shrink-0 items-stretch gap-3 desktop:mx-auto desktop:h-[58px] desktop:w-full desktop:max-w-[750px] desktop:gap-4 ${
          cost10 > 0 ? 'grid-cols-[1fr_1.15fr]' : 'grid-cols-1'
        }`}
      >
        <button
          type="button"
          disabled={!can1}
          onClick={() => triggerPull(1)}
          className={`h-full w-full transition ${
            cost10 > 0 ? 'ns-vec-btn-dark' : 'ns-vec-btn-yellow'
          } ${
            can1
              ? 'cursor-pointer hover:brightness-115 active:scale-95'
              : 'cursor-not-allowed opacity-45 grayscale'
          }`}
        >
          <span
            className={`ns-font-comic flex items-center gap-1.5 text-[12px] leading-none font-black tracking-wide italic uppercase ${
              cost10 > 0 ? 'text-white' : 'text-[#070709]'
            }`}
          >
            <span>SUMMON ×1</span>
            <img src={artUrl(pullCurrIcon)} className="h-4 w-4 object-contain" alt="" />
            <span>{cost1}</span>
          </span>
        </button>

        {cost10 > 0 && (
          <button
            type="button"
            disabled={!can10}
            onClick={() => triggerPull(10)}
            className={`h-full w-full transition ${
              isMythicStyle ? 'ns-vec-btn-pink' : 'ns-vec-btn-yellow'
            } ${
              can10
                ? 'cursor-pointer hover:brightness-110 active:scale-95'
                : 'cursor-not-allowed opacity-45 grayscale'
            }`}
          >
            <span
              className={`ns-font-comic flex items-center gap-1.5 text-[12.5px] leading-none font-black tracking-wide italic uppercase ${
                isMythicStyle ? 'ns-gacha-cta-shadow text-white' : 'text-[#070709]'
              }`}
            >
              <span>SUMMON ×10</span>
              <img src={artUrl(pullCurrIcon)} className="h-4 w-4 object-contain" alt="" />
              <span>{cost10}</span>
            </span>
          </button>
        )}
      </div>

      {/* SECTION 5: BOTTOM NAVIGATION BAR */}
      <BottomNav activeTab={lobbyUi.tab} save={save} lang={lang} onChangeTab={controller.changeTab} />

      {/* DROP RATES MODAL (Sharp Vector Neo-Shibuya Shell) */}
      {lobbyUi.gachaRatesOpen && (() => {
        const subtitle =
          category === 'unit'
            ? `UNIT · ${lobbyUi.activeGachaBanner === 'premium' ? 'ASTRAL ELITE (GEMS)' : lobbyUi.activeGachaBanner === 'special' ? 'POST-RUN RECOVERY' : 'STANDARD (GOLD)'}`
            : `${category === 'equip' ? 'EQUIPMENT' : 'SKILL'} · ${currency === 'gems' ? 'MYTHIC (GEMS)' : 'STANDARD (GOLD)'}`;
        const footerNote =
          category === 'unit'
            ? lobbyUi.activeGachaBanner === 'premium'
              ? `★4+ guaranteed every ${PREMIUM_PITY_THRESHOLD} pulls · ★6–★7 via Forge.`
              : lobbyUi.activeGachaBanner === 'special'
                ? 'Recruits enemies from your last run.'
                : 'Drops ★1–★4 · ★5 in Astral/Special · ★6–★7 in Forge.'
            : currency === 'gems'
              ? `★4+ guaranteed every ${category === 'equip' ? EQUIP_PITY_THRESHOLD : SKILL_PITY_THRESHOLD} pulls.`
              : category === 'equip'
                ? 'All 6 slots & Set Synergies included.'
                : 'Dupes grant Copies (+5% Power / Lv).';

        const rateRows: Array<{ label: string; pct: string; bar: string; tone: string }> =
          category === 'unit'
            ? lobbyUi.activeGachaBanner === 'premium'
              ? [
                  { label: '★5 MYTHIC', pct: '8%', bar: '#F3E600', tone: 'text-[#F3E600]' },
                  { label: '★4 EPIC', pct: '20%', bar: '#A78BFA', tone: 'text-[#A78BFA]' },
                  { label: '★3 RARE', pct: '37%', bar: '#38BDF8', tone: 'text-[#38BDF8]' },
                  { label: '★2 UNCOMMON', pct: '35%', bar: '#34D399', tone: 'text-[#34D399]' },
                ]
              : lobbyUi.activeGachaBanner === 'special'
                ? [
                    { label: '★5 MYTHIC', pct: '2%', bar: '#F3E600', tone: 'text-[#F3E600]' },
                    { label: '★4 EPIC', pct: '10%', bar: '#A78BFA', tone: 'text-[#A78BFA]' },
                    { label: '★3 RARE', pct: '28%', bar: '#38BDF8', tone: 'text-[#38BDF8]' },
                    { label: '★2 UNCOMMON', pct: '35%', bar: '#34D399', tone: 'text-[#34D399]' },
                    { label: '★1 COMMON', pct: '25%', bar: '#94A3B8', tone: 'text-slate-300' },
                  ]
                : [
                    { label: '★4 EPIC', pct: '3%', bar: '#A78BFA', tone: 'text-[#A78BFA]' },
                    { label: '★3 RARE', pct: '15%', bar: '#38BDF8', tone: 'text-[#38BDF8]' },
                    { label: '★2 UNCOMMON', pct: '40%', bar: '#34D399', tone: 'text-[#34D399]' },
                    { label: '★1 COMMON', pct: '42%', bar: '#94A3B8', tone: 'text-slate-300' },
                  ]
            : currency === 'gems'
              ? [
                  { label: '★5 MYTHIC', pct: '9%', bar: '#F3E600', tone: 'text-[#F3E600]' },
                  { label: '★4 EPIC', pct: '21%', bar: '#A78BFA', tone: 'text-[#A78BFA]' },
                  { label: '★3 RARE', pct: '38%', bar: '#38BDF8', tone: 'text-[#38BDF8]' },
                  { label: '★2 UNCOMMON', pct: '32%', bar: '#34D399', tone: 'text-[#34D399]' },
                ]
              : [
                  { label: '★4 EPIC', pct: '4%', bar: '#A78BFA', tone: 'text-[#A78BFA]' },
                  { label: '★3 RARE', pct: '16%', bar: '#38BDF8', tone: 'text-[#38BDF8]' },
                  { label: '★2 UNCOMMON', pct: '38%', bar: '#34D399', tone: 'text-[#34D399]' },
                  { label: '★1 COMMON', pct: '42%', bar: '#94A3B8', tone: 'text-slate-300' },
                ];

        return (
          <ModalBackdrop
            onClose={() => controller.toggleGachaRates(false)}
            zClass="z-50"
            paddingClass="p-4"
            ariaLabel="Summon Drop Rates"
            dialogId="gacha-rates"
            dialogClassName="ns-skill-modal-shell flex h-auto max-h-[90%] w-full max-w-[348px] desktop:max-w-[600px] flex-col overflow-visible text-white"
          >
            <div className="relative flex flex-col p-4">
              <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-3">
                <div className="min-w-0 flex-1">
                  <h3 className="ns-skill-title-underline ns-font-comic text-base leading-tight font-black tracking-wide text-white italic uppercase">
                    DROP RATES
                  </h3>
                  <div className="ctr-font-mono mt-1.5 text-[8.5px] font-black text-[#f3e600] uppercase">
                    {subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close Drop Rates"
                  onClick={() => controller.toggleGachaRates(false)}
                  className="ns-parts-plate ctr-touch-expand h-8 w-8 shrink-0 transition hover:brightness-125 active:scale-90"
                >
                  <span className="ns-font-comic text-sm leading-none font-black text-white">✕</span>
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-2">
                {rateRows.length > 0 ? (
                  rateRows.map((row) => (
                    <div
                      key={row.label}
                      className="ns-equip-stat-tile px-3 py-2"
                      style={{ borderLeft: `4px solid ${row.bar}` }}
                    >
                      <div
                        className={`ctr-font-mono flex items-center justify-between text-[10.5px] font-black ${row.tone}`}
                      >
                        <span>{row.label}</span>
                        <span>{row.pct}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="border-l-4 border-[#8b5cf6] bg-white/[0.04] px-3 py-2.5 text-[10px] leading-relaxed text-violet-200">
                    Equal odds across last run enemies (★1–★5).
                  </div>
                )}
              </div>

              <div className="mt-3 border-l-4 border-[#00e5ff] bg-[#0f121a] px-3 py-2 text-[9px] leading-relaxed text-slate-300">
                {footerNote}
              </div>
            </div>
          </ModalBackdrop>
        );
      })()}

      {/* STAGE 2: DEDICATED SUMMON REVEAL OVERLAY (Sharp Vector Neo-Shibuya, Zero Clipping) */}
      {showRevealModal && (() => {
        const isSingle = activeResultsCount === 1;
        const headerTone =
          highestRarity >= 5
            ? { accent: '#F3E600', label: '★5 MYTHIC SUMMON' }
            : highestRarity === 4
              ? { accent: '#A78BFA', label: '★4 EPIC SUMMON' }
              : { accent: '#00E5FF', label: 'SUMMON RESULTS' };

        const againCount: 1 | 10 = activeResultsCount > 1 ? 10 : 1;
        const againCost = againCount === 10 ? cost10 : cost1;
        const canAgain = againCount === 10 ? can10 : can1;

        const rarityStyle = (r: number) => {
          if (r >= 5) {
            return {
              border: '#F3E600',
              bg: 'linear-gradient(160deg, #2d2206 0%, #141008 65%, #090b10 100%)',
              glow: '0 0 14px rgba(243,230,0,0.45), 3px 3px 0 #000',
              text: 'text-[#F3E600]',
            };
          }
          if (r === 4) {
            return {
              border: '#A78BFA',
              bg: 'linear-gradient(160deg, #231438 0%, #130e1f 65%, #090b10 100%)',
              glow: '0 0 12px rgba(167,139,250,0.4), 3px 3px 0 #000',
              text: 'text-[#A78BFA]',
            };
          }
          if (r === 3) {
            return {
              border: '#38BDF8',
              bg: 'linear-gradient(160deg, #0d2438 0%, #0d1522 65%, #090b10 100%)',
              glow: '0 0 8px rgba(56,189,248,0.28), 3px 3px 0 #000',
              text: 'text-[#38BDF8]',
            };
          }
          if (r === 2) {
            return {
              border: '#34D399',
              bg: 'linear-gradient(160deg, #0c2620 0%, #0d1717 65%, #090b10 100%)',
              glow: '3px 3px 0 #000',
              text: 'text-[#34D399]',
            };
          }
          return {
            border: '#CBD5E1',
            bg: 'linear-gradient(160deg, #1b202d 0%, #11141e 65%, #090b10 100%)',
            glow: '3px 3px 0 #000',
            text: 'text-slate-200',
          };
        };

        return (
          <div
            ref={revealDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Summon Reveal Results"
            data-modal-dialog="gacha-results"
            className="pointer-events-auto absolute inset-0 z-50 flex h-full w-full flex-col overflow-hidden bg-[#060911]/97 text-white outline-none"
          >
            <img
              src={artUrl(ART_MANIFEST.uiKit.gachaBgCosmic)}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover opacity-35"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-black/75 via-black/35 to-black/85"
            />

            <div className="relative z-10 flex shrink-0 flex-col items-center px-3 pt-3 pb-2 text-center">
              <div className="relative flex w-full items-center justify-center py-0.5">
                <img
                  src={artUrl(ART_MANIFEST.uiKit.gachaTitleSlash)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 z-0 h-[44px] w-[76%] max-w-[260px] -translate-x-1/2 -translate-y-1/2 object-contain opacity-85"
                />
                <h2
                  className="ns-font-comic ns-gacha-hero-title relative z-10 text-[20px] leading-none font-black tracking-[0.08em] uppercase"
                  style={{ color: headerTone.accent }}
                >
                  {headerTone.label}
                </h2>
              </div>

              <div className="mt-1.5 flex items-center gap-2">
                <span className="ctr-font-mono inline-flex -skew-x-7 border-2 border-white/25 bg-[#0b0e14]/90 px-2.5 py-0.5 text-[8.5px] font-black tracking-wider text-slate-200 uppercase">
                  <span className="skew-x-7">
                    {activeResultsCount} {activeResultsCount === 1 ? 'ACQUISITION' : 'ACQUISITIONS'}
                  </span>
                </span>
                <span className="ctr-font-mono inline-flex -skew-x-7 items-center border-2 border-white/25 bg-[#0b0e14]/90 px-2 py-0.5 text-[8.5px] font-black text-[#f3e600]">
                  <span className="flex skew-x-7 items-center gap-1">
                    <img src={artUrl(pullCurrIcon)} className="h-3 w-3 object-contain" alt="" />
                    {(isMythicStyle ? save.gems : save.gold).toLocaleString('en-US')}
                  </span>
                </span>
              </div>
            </div>

            <div
              className={`ctr-scroll-region relative z-10 flex min-h-0 flex-1 overflow-y-auto px-3.5 py-2 desktop:mx-auto desktop:w-full desktop:max-w-[820px] ${
                isSingle ? 'items-center justify-center' : 'items-start justify-center'
              }`}
            >
              {category === 'equip' && (
                <div className={isSingle ? 'flex justify-center' : 'grid w-full grid-cols-3 gap-2.5 pb-2 desktop:grid-cols-5 desktop:gap-3'}>
                  {lobbyUi.lastEquipPullResults.map((r, i) => {
                    const def = getEquipmentById(r.defId);
                    const rs = rarityStyle(r.rarity);
                    return (
                      <div
                        key={`${r.defId}-${i}`}
                        style={{
                          animationDelay: `${i * 40}ms`,
                          background: rs.bg,
                          border: `2px solid ${rs.border}`,
                          boxShadow: rs.glow,
                        }}
                        className={`ns-reveal-card ${r.rarity >= 4 ? 'nt-gacha-holo' : ''} ${
                          !isSingle && lobbyUi.lastEquipPullResults.length === 10 && i === 9 ? 'col-start-2 desktop:col-start-auto' : ''
                        } flex flex-col justify-between ${
                          isSingle ? 'aspect-[3/3.8] w-52' : 'aspect-[3/3.45] w-full'
                        }`}
                      >
                        {r.rarity >= 5 && (
                          <img
                            src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1 left-1 z-0 h-6 w-6 object-contain opacity-65"
                          />
                        )}
                        <div className="ns-reveal-card-inner relative z-10 flex items-center justify-between px-2 pt-1.5">
                          <span className="ctr-font-mono text-[7.5px] leading-none font-black text-slate-300 uppercase">
                            {def.slot}
                          </span>
                          <span className={`ctr-font-mono text-[8.5px] leading-none font-black ${rs.text}`}>
                            ★{r.rarity}
                          </span>
                        </div>
                        <div className="ns-reveal-card-inner relative z-10 flex min-h-0 flex-1 items-center justify-center px-2 py-1">
                          <EquipmentIcon
                            defId={r.defId}
                            className={`${isSingle ? 'h-24 w-24' : 'h-11 w-11'} object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]`}
                          />
                        </div>
                        <div className="relative z-10 border-t border-white/15 bg-[#07080d]/92 px-2 py-1 text-center">
                          <div className="ns-reveal-card-inner">
                            <div className={`truncate font-black text-white ${isSingle ? 'text-xs' : 'text-[8.5px]'}`}>
                              {def.name}
                            </div>
                            <div className={`ctr-font-mono mt-0.5 truncate text-[7px] font-bold uppercase ${rs.text}`}>
                              {def.setTrait}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {category === 'skill' && (
                <div className={isSingle ? 'flex justify-center' : 'grid w-full grid-cols-3 gap-2.5 pb-2 desktop:grid-cols-5 desktop:gap-3'}>
                  {lobbyUi.lastSkillPullResults.map((r, i) => {
                    const def = getSkillById(r.skillId);
                    const rs = rarityStyle(r.rarity);
                    return (
                      <div
                        key={`${r.skillId}-${i}`}
                        style={{
                          animationDelay: `${i * 40}ms`,
                          background: rs.bg,
                          border: `2px solid ${rs.border}`,
                          boxShadow: rs.glow,
                        }}
                        className={`ns-reveal-card ${r.rarity >= 4 ? 'nt-gacha-holo' : ''} ${
                          !isSingle && lobbyUi.lastSkillPullResults.length === 10 && i === 9 ? 'col-start-2 desktop:col-start-auto' : ''
                        } flex flex-col justify-between ${
                          isSingle ? 'aspect-[3/3.8] w-52' : 'aspect-[3/3.45] w-full'
                        }`}
                      >
                        {r.rarity >= 5 && (
                          <img
                            src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1 left-1 z-0 h-6 w-6 object-contain opacity-65"
                          />
                        )}
                        <div className="ns-reveal-card-inner relative z-10 flex items-center justify-between px-2 pt-1.5">
                          <span
                            className={`ctr-font-mono px-1 py-[1px] text-[7.5px] leading-none font-black ${
                              r.isNew ? 'bg-[#f3e600] text-[#070709]' : 'bg-black/70 text-[#00e5ff]'
                            }`}
                          >
                            {r.isNew ? 'NEW' : `+${r.copiesGained}`}
                          </span>
                          <span className={`ctr-font-mono text-[8.5px] leading-none font-black ${rs.text}`}>
                            ★{r.rarity}
                          </span>
                        </div>
                        <div className="ns-reveal-card-inner relative z-10 flex min-h-0 flex-1 items-center justify-center px-2 py-1">
                          <SkillIcon
                            skillId={r.skillId}
                            className={`${isSingle ? 'h-24 w-24' : 'h-11 w-11'} object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]`}
                          />
                        </div>
                        <div className="relative z-10 border-t border-white/15 bg-[#07080d]/92 px-2 py-1 text-center">
                          <div className="ns-reveal-card-inner">
                            <div className={`truncate font-black text-white ${isSingle ? 'text-xs' : 'text-[8.5px]'}`}>
                              {def.name}
                            </div>
                            <div className="ctr-font-mono mt-0.5 truncate text-[7px] font-bold text-[#00e5ff] uppercase">
                              {def.archetype} · {def.consumeAllAp ? 'ALL AP' : `${def.apCost}AP`}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {category === 'unit' && (
                <div className={isSingle ? 'flex justify-center' : 'grid w-full grid-cols-3 gap-2.5 pb-2 desktop:grid-cols-5 desktop:gap-3'}>
                  {lobbyUi.lastPullResults.map((r, i) => {
                    const d = getChibiById(r.chibiId);
                    const rs = rarityStyle(r.rarity);
                    return (
                      <button
                        key={`${r.chibiId}-${i}`}
                        type="button"
                        onClick={() => controller.inspectFromGacha(r.chibiId)}
                        style={{
                          animationDelay: `${i * 40}ms`,
                          background: rs.bg,
                          border: `2px solid ${rs.border}`,
                          boxShadow: rs.glow,
                        }}
                        className={`ns-reveal-card ${r.rarity >= 4 ? 'nt-gacha-holo' : ''} ${
                          !isSingle && lobbyUi.lastPullResults.length === 10 && i === 9 ? 'col-start-2 desktop:col-start-auto' : ''
                        } flex flex-col justify-between text-center transition hover:brightness-110 active:scale-95 ${
                          isSingle ? 'aspect-[3/3.9] w-52' : 'aspect-[3/3.45] w-full'
                        }`}
                      >
                        {r.rarity >= 5 && (
                          <img
                            src={artUrl(ART_MANIFEST.uiKit.gachaSparkleCluster)}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1 left-1 z-0 h-6 w-6 object-contain opacity-65"
                          />
                        )}
                        <div className="ns-reveal-card-inner relative z-10 flex w-full items-center justify-between px-2 pt-1.5">
                          <span
                            className={`ctr-font-mono px-1 py-[1px] text-[7.5px] leading-none font-black ${
                              r.isNew ? 'bg-[#f3e600] text-[#070709]' : 'bg-black/70 text-[#00e5ff]'
                            }`}
                          >
                            {r.isNew ? 'NEW' : r.essenceGained > 0 ? `+${r.essenceGained}E` : `+${r.shardsGained}S`}
                          </span>
                          <span className={`ctr-font-mono text-[8.5px] leading-none font-black ${rs.text}`}>
                            ★{r.rarity}
                          </span>
                        </div>
                        <div className="ns-reveal-card-inner relative z-10 flex min-h-0 flex-1 items-center justify-center px-2 py-1">
                          <img
                            src={chibiIdleUrl(r.chibiId)}
                            className={`${isSingle ? 'h-24 w-24' : 'h-12 w-12'} object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]`}
                            alt={d.name}
                          />
                        </div>
                        <div className="relative z-10 w-full border-t border-white/15 bg-[#07080d]/92 px-2 py-1 text-center">
                          <div className="ns-reveal-card-inner">
                            <div className={`truncate font-black text-white ${isSingle ? 'text-xs' : 'text-[8.5px]'}`}>
                              {d.name}
                            </div>
                            <div className="ctr-font-mono mt-0.5 truncate text-[7px] font-bold text-slate-300 uppercase">
                              {isSingle ? `${d.archetype} · TAP TO INSPECT` : d.archetype}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="relative z-10 flex shrink-0 flex-col gap-2 border-t border-white/15 bg-[#07080d]/92 px-3.5 py-2.5 desktop:mx-auto desktop:w-full desktop:max-w-[760px]">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={!canAgain}
                  onClick={() => triggerPull(againCount)}
                  className={`ns-skill-btn-lvup flex flex-1 items-center justify-center transition ${
                    canAgain ? 'cursor-pointer hover:brightness-125 active:scale-95' : 'cursor-not-allowed opacity-45 grayscale'
                  }`}
                >
                  <span className="ns-font-comic flex items-center gap-1.5 text-xs font-black tracking-wide text-white italic uppercase">
                    <span>SUMMON ×{againCount}</span>
                    {againCost > 0 && (
                      <>
                        <img src={artUrl(pullCurrIcon)} className="h-3.5 w-3.5 object-contain" alt="" />
                        <span className="text-[#f3e600]">{againCost}</span>
                      </>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={controller.clearPullResults}
                  className="ns-equip-btn-enhance flex flex-1 items-center justify-center transition hover:brightness-105 active:scale-95"
                >
                  <span className="ns-font-comic text-xs font-black tracking-wider text-[#070709] italic uppercase">
                    CONFIRM
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => controller.autoEquipAfterGacha(category, true)}
                className="inline-flex h-9 w-full -skew-x-8 items-center justify-center border-2 border-[#06070b] bg-[#00e5ff] px-3 text-[#06070b] shadow-[3px_3px_0_#ff1e5a] transition hover:brightness-110 active:scale-95"
              >
                <span className="ns-font-comic skew-x-8 text-[11.5px] leading-none font-black tracking-wider italic uppercase">
                  {category === 'unit'
                    ? 'AUTO-EQUIP TOP 3 SQUAD & GO TOWER ›'
                    : category === 'equip'
                      ? 'AUTO-EQUIP BEST GEAR & GO TOWER ›'
                      : 'AUTO-EQUIP BEST SKILLS & GO TOWER ›'}
                </span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* STAGE 1: ANIME VIDEO SUMMON CUTSCENE (AUTO FALLBACK TO CANVAS 2D VFX) */}
      {lobbyUi.gachaSummoning && (
        <SummonCutsceneLayer
          maxRarity={highestRarity}
          reducedMotion={controller.getSnapshot().battleUi.reducedMotion}
          onComplete={controller.skipGachaAnim}
          onReady={controller.markSummonCutsceneReady}
        />
      )}
    </div>
  );
}

function SummonCutsceneLayer({
  maxRarity,
  reducedMotion,
  onComplete,
  onReady,
}: {
  maxRarity: number;
  reducedMotion: boolean;
  onComplete: () => void;
  onReady: () => void;
}) {
  const [useCanvasFallback, setUseCanvasFallback] = useState(false);

  if (useCanvasFallback || reducedMotion) {
    return (
      <SummonCanvasVfx
        maxRarity={maxRarity}
        reducedMotion={reducedMotion}
        onSkip={onComplete}
        onReady={onReady}
      />
    );
  }

  return (
    <CutsceneVideoOverlay
      videoId={maxRarity >= 5 ? 'summon-mythic' : 'summon-standard'}
      label={maxRarity >= 5 ? '★5 MYTHIC SIGNAL!' : 'SUMMONING...'}
      reducedMotion={reducedMotion}
      onComplete={onComplete}
      onFallback={() => setUseCanvasFallback(true)}
      onReady={onReady}
    />
  );
}
