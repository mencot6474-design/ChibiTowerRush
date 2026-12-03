import { useState } from 'react';
import { getPassiveById, getSwitchAbilityById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { computeChibiStats, getChibiById, getMaxLevelCapForStars } from '../../game/ChibiCatalog';
import type { MetaSaveState, StatArchetype } from '../../game/GameTypes';
import {
  CHIBI_MASTERY_MILESTONES,
  getAwakenCost,
  getSoulInheritCost,
} from '../../game/MetaEngine';
import type { GameController, LobbyUiState } from '../GameStore';
import { AbilityEffectPills, PassiveTagPills } from './EffectPills';
import { ModalBackdrop } from './Modal';
import { getChibiCardTheme, rarityTileClasses } from './Rarity';

interface UnitDetailModalProps {
  save: MetaSaveState;
  lobbyUi: LobbyUiState;
  ownedIds: string[];
  controller: GameController;
}

const ARCH_ICON_MAP: Record<StatArchetype, string> = {
  STR: ART_MANIFEST.uiKit.unitsIconStr,
  AGI: ART_MANIFEST.uiKit.unitsIconAgi,
  INT: ART_MANIFEST.uiKit.unitsIconInt,
  MHP: ART_MANIFEST.uiKit.unitsIconMhp,
};

export function UnitDetailModal({ save, lobbyUi, ownedIds, controller }: UnitDetailModalProps) {
  const [showAbilityDesc, setShowAbilityDesc] = useState(false);
  const chibiId = lobbyUi.inspectedChibiId;
  if (!chibiId) return null;

  const cDef = getChibiById(chibiId);
  const cOwn = save.owned[chibiId] ?? null;
  const isOwned = Boolean(cOwn);
  const stars = cOwn?.stars ?? 1;
  const stats = computeChibiStats(cDef, 1, stars);
  const passive = getPassiveById(cDef.passiveId);
  const sw = getSwitchAbilityById(cDef.switchAbilityId);
  const inherited = cOwn?.inheritedPassiveId ? getPassiveById(cOwn.inheritedPassiveId) : null;
  const awCost = getAwakenCost(stars, cDef.rarity);
  const maxStars = Math.max(5, cDef.rarity);
  const canAwaken = Boolean(
    cOwn &&
      cOwn.stars < maxStars &&
      cOwn.shards >= awCost.shards &&
      save.gold >= awCost.gold &&
      save.essence >= awCost.essence,
  );
  const rCls = rarityTileClasses(cDef.rarity);

  if (lobbyUi.inheritModeTargetId === chibiId) {
    const donorList = ownedIds.filter((id) => id !== chibiId);

    const cardLeftAccent = (r: number) => {
      if (r >= 7) return '#8B5CF6';
      if (r === 6) return '#FF1E5A';
      if (r === 5) return '#F3E600';
      return '#00E5FF';
    };

    const portraitBorderColor = (r: number) => {
      if (r >= 7) return '#F3E600';
      if (r === 6) return '#FF1E5A';
      if (r === 5) return '#A78BFA';
      return '#38BDF8';
    };

    return (
      <ModalBackdrop
        onClose={() => controller.inspectChibi(null)}
        paddingClass="p-3.5"
        ariaLabel="Soul Inherit"
        dialogId="soul-inherit"
        dialogClassName="ns-inherit-modal-shell flex h-[min(86%,560px)] max-h-[90%] w-full max-w-[388px] desktop:max-w-[760px] flex-col overflow-visible text-white"
      >
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden p-4">
          {/* Subtle corner halftone dots */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
              backgroundSize: '6px 6px',
              maskImage:
                'radial-gradient(circle at 0% 0%, #000 0%, transparent 32%), radial-gradient(circle at 100% 100%, #000 0%, transparent 32%)',
              WebkitMaskImage:
                'radial-gradient(circle at 0% 0%, #000 0%, transparent 32%), radial-gradient(circle at 100% 100%, #000 0%, transparent 32%)',
              maskComposite: 'add',
            }}
          />

          {/* Header */}
          <div className="relative z-10 flex shrink-0 items-start justify-between gap-2 pb-2.5">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="inline-flex -skew-x-7 items-center border-r-2 border-b-2 border-[#00e5ff] bg-[#8b5cf6] px-2.5 py-[3px] shadow-[2px_2px_0_#000]">
                  <span className="ns-font-comic skew-x-7 text-[9.5px] leading-none font-black tracking-wider text-white italic uppercase">
                    SOUL INHERIT
                  </span>
                </span>
              </div>
              <h3 className="ns-equip-title-underline ns-font-comic max-w-full truncate text-lg leading-tight font-black tracking-wide text-white italic uppercase">
                {cDef.name}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => controller.startInheritMode(null)}
              className="ns-parts-plate ctr-touch-expand h-8 shrink-0 px-3 transition hover:brightness-125 active:scale-95"
            >
              <span className="ns-font-comic text-[9.5px] leading-none font-black tracking-wider text-white uppercase">
                ↩ BACK
              </span>
            </button>
          </div>

          {/* Distinct Cost & Rule Strip (skewX(-8deg), 1.5px white border, 5px cyan left accent) */}
          <div className="ns-inherit-cost-bar relative z-10 mt-1 shrink-0 px-3 py-2">
            <div className="ctr-font-mono flex items-center justify-between gap-2 text-[8.5px] font-black text-white">
              <span className="tracking-wider uppercase">ECHO: PRIMARY @ 70% · DONOR KEPT</span>
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="inline-flex items-center gap-1 text-[#f3e600]">
                  <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-3 w-3 object-contain" alt="" />
                  {save.gold.toLocaleString('en-US')}
                </span>
                <span className="inline-flex items-center gap-1 text-[#c084fc]">
                  <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} className="h-3 w-3 object-contain" alt="" />
                  {save.essence.toLocaleString('en-US')}
                </span>
              </div>
            </div>
            <div className="mt-1 text-[8px] leading-tight text-slate-300">
              Inherits the primary effect at 70% power (★6/★7 sub-bonuses stay exclusive to the original unit).
            </div>
          </div>

          {/* Scrollable Donor List Cards with 10px gap */}
          <div className="ctr-scroll-region relative z-10 mt-3 flex min-h-0 flex-1 flex-col gap-[10px] overflow-y-auto px-1 pb-1">
            {donorList.length === 0 ? (
              <div className="ctr-font-mono py-8 text-center text-[10px] font-bold text-slate-400 uppercase">
                NO OTHER OWNED UNITS AVAILABLE
              </div>
            ) : (
              donorList.map((donorId) => {
                const dDef = getChibiById(donorId);
                const dPass = getPassiveById(dDef.passiveId);
                const isAlreadyBound = cOwn?.inheritedPassiveId === dDef.passiveId;
                const isSameAsNative = cDef.passiveId === dDef.passiveId;
                const dCost = getSoulInheritCost(dDef.rarity);
                const hasGold = save.gold >= dCost.gold;
                const hasEssence = save.essence >= dCost.essence;
                const canAfford = hasGold && hasEssence && !isSameAsNative;
                const colonIdx = dPass.name.indexOf(':');
                const passPrefix = colonIdx !== -1 ? dPass.name.slice(0, colonIdx + 1) : null;
                const passTitle = colonIdx !== -1 ? dPass.name.slice(colonIdx + 1).trim() : dPass.name;

                return (
                  <div
                    key={donorId}
                    className={`ns-inherit-donor-card shrink-0 px-3 py-2.5 transition ${
                      isAlreadyBound ? 'ring-1 ring-[#00e5ff]' : ''
                    }`}
                    style={{ borderLeft: `6px solid ${cardLeftAccent(dDef.rarity)}` }}
                  >
                    <div className="relative z-10 flex items-center gap-3">
                      {/* Slanted Mini Portrait Frame with Bottom-Center Rarity Pill */}
                      <div className="relative shrink-0 pb-1">
                        <div
                          className="flex h-[50px] w-[46px] -skew-x-6 items-center justify-center bg-[#090b10] p-1 shadow-[2px_2px_0_#000]"
                          style={{ border: `2px solid ${portraitBorderColor(dDef.rarity)}` }}
                        >
                          <img
                            src={chibiIdleUrl(donorId)}
                            className="h-full w-full skew-x-6 object-contain"
                            alt={dDef.name}
                          />
                        </div>
                        <span className="ctr-font-mono absolute bottom-0 left-1/2 z-10 -translate-x-1/2 -skew-x-6 border-2 border-[#070709] bg-white px-1.5 py-[1px] text-[7.5px] leading-none font-black whitespace-nowrap text-[#070709]">
                          <span className="inline-block skew-x-6">★{dDef.rarity}</span>
                        </span>
                      </div>

                      {/* 3-Line Readable Typography (No single-line truncation on description) */}
                      <div className="min-w-0 flex-1">
                        <div className="ns-font-comic truncate text-[12px] leading-tight font-black tracking-wide text-white italic uppercase">
                          {dDef.name}
                        </div>
                        <div className="mt-0.5 text-[9.5px] leading-tight font-extrabold">
                          {passPrefix && <span className="mr-1 text-[#f3e600]">{passPrefix}</span>}
                          <span className="text-[#a78bfa]">{passTitle}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[9px] leading-snug text-[#e2e8f0]">
                          {dPass.description}
                        </p>
                      </div>

                      {/* Per-donor Cost + Punchy Slanted BIND CTA */}
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <button
                          type="button"
                          disabled={!canAfford || isAlreadyBound || isSameAsNative}
                          onClick={() => controller.confirmInherit(chibiId, donorId)}
                          className={`ctr-touch-expand inline-flex shrink-0 items-center justify-center px-3.5 transition ${
                            isAlreadyBound
                              ? 'h-8 -skew-x-7 cursor-default border-2 border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
                              : isSameAsNative
                                ? 'h-8 -skew-x-7 cursor-not-allowed border-2 border-white/20 bg-white/5 text-slate-400'
                                : canAfford
                                  ? 'ns-inherit-bind-btn cursor-pointer text-[#070709] hover:brightness-105 active:scale-95'
                                  : 'ns-inherit-bind-btn cursor-not-allowed text-[#070709] opacity-45 grayscale'
                          }`}
                        >
                          <span
                            className={`ns-font-comic text-[10px] leading-none font-black tracking-wider italic uppercase ${
                              isAlreadyBound || isSameAsNative ? 'skew-x-7' : ''
                            }`}
                          >
                            {isAlreadyBound ? 'BOUND' : isSameAsNative ? 'SAME' : 'BIND'}
                          </span>
                        </button>
                        {!isAlreadyBound && !isSameAsNative && (
                          <div className="ctr-font-mono flex items-center gap-1.5 text-[7.5px] leading-none font-extrabold">
                            <span className={hasGold ? 'text-[#f3e600]' : 'text-rose-400'}>{dCost.gold}G</span>
                            <span className="text-white/30">·</span>
                            <span className={hasEssence ? 'text-[#c084fc]' : 'text-rose-400'}>{dCost.essence}E</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </ModalBackdrop>
    );
  }

  return (
    <ModalBackdrop
      onClose={() => controller.inspectChibi(null)}
      paddingClass="p-3.5"
      ariaLabel="Unit Details"
      dialogId="unit-detail"
      dialogClassName="ns-equip-modal-shell flex h-[min(88%,590px)] max-h-[92%] w-full max-w-[380px] desktop:max-w-[740px] desktop:h-[min(88%,560px)] flex-col overflow-visible text-white"
    >
      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        {/* Subtle halftone dots in corners */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '6px 6px',
            maskImage:
              'radial-gradient(circle at 0% 0%, #000 0%, transparent 32%), radial-gradient(circle at 100% 100%, #000 0%, transparent 32%)',
            WebkitMaskImage:
              'radial-gradient(circle at 0% 0%, #000 0%, transparent 32%), radial-gradient(circle at 100% 100%, #000 0%, transparent 32%)',
            maskComposite: 'add',
          }}
        />

        {/* Header: Hot-pink UNIT DETAIL kicker + single ★ rarity badge + italic title with #FF1E5A slash underline */}
        <div className="relative z-10 flex items-start justify-between gap-2 pb-2.5">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="inline-flex -skew-x-7 items-center justify-center bg-[#ff1e5a] px-2.5 py-[4px] shadow-[2px_2px_0_#000]">
                <span className="ns-font-comic skew-x-7 text-[9.5px] leading-none font-black tracking-wider text-white italic uppercase">
                  UNIT DETAIL
                </span>
              </span>
            </div>

            <h3 className="ns-equip-title-underline ns-font-comic max-w-full truncate text-lg leading-tight font-black tracking-wide text-white italic uppercase">
              {cDef.name}
            </h3>
          </div>

          <button
            type="button"
            aria-label="Close Unit Details"
            onClick={() => controller.inspectChibi(null)}
            className="ns-parts-plate ctr-touch-expand h-8 w-8 shrink-0 transition hover:brightness-125 active:scale-90"
            style={{ boxShadow: '2px 2px 0 #ff1e5a' }}
          >
            <span className="ns-font-comic text-sm leading-none font-black text-white">✕</span>
          </button>
        </div>

        {/* Hero Portrait & Tier Identity (Custom Trait+Rarity Backdrop + ★6/★7 Signature Foil — Zero Skew Blur!) */}
        {(() => {
          const heroTheme = getChibiCardTheme(cDef.rarity, cDef.trait);
          return (
        <div className="relative z-10 mt-1 flex items-center gap-3 pb-3">
          <div className="relative h-[86px] w-[78px] shrink-0 pb-2">
            <div
              className={`relative flex h-full w-full items-center justify-center overflow-hidden p-1.5 shadow-[3px_3px_0_#000] ${heroTheme.foilClass}`}
              style={{
                background: heroTheme.innerBg,
                border: `2.5px solid ${heroTheme.accentHex}`,
              }}
            >
              <img
                src={chibiIdleUrl(cDef.id)}
                className={`relative z-10 h-full w-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)] ${
                  isOwned ? '' : 'grayscale opacity-75'
                }`}
                alt={cDef.name}
              />
            </div>
            <span
              className="pointer-events-none absolute bottom-0 left-1/2 z-30 inline-flex -translate-x-1/2 -skew-x-7 border-2 px-2 py-[2px] shadow-[2px_2px_0_#000]"
              style={
                heroTheme.signatureBadge
                  ? {
                      background: heroTheme.signatureBadge.bg,
                      borderColor: heroTheme.signatureBadge.border,
                      color: heroTheme.signatureBadge.text,
                    }
                  : { background: '#f3e600', borderColor: '#070709', color: '#070709' }
              }
            >
              <span className="ns-font-comic skew-x-7 whitespace-nowrap text-[8px] leading-none font-black uppercase">
                {heroTheme.signatureBadge ? heroTheme.signatureBadge.label : `★${cDef.rarity}`}
              </span>
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex -skew-x-7 items-center border-2 border-white/25 bg-[#0f121a] px-2 py-[3px]">
                <span className="flex skew-x-7 items-center gap-1 text-[8.5px] leading-none font-black">
                  <img
                    src={artUrl(
                      cDef.rarity >= 7
                        ? ART_MANIFEST.uiKit.unitsStarApex
                        : cDef.rarity === 6
                          ? ART_MANIFEST.uiKit.unitsStarPrism
                          : cDef.rarity === 5
                            ? ART_MANIFEST.uiKit.unitsStarRed
                            : ART_MANIFEST.uiKit.unitsStarGold,
                    )}
                    className={`${cDef.rarity >= 7 ? 'h-3.5 w-3.5' : 'h-3 w-3'} object-contain`}
                    alt=""
                  />
                  <span className={`ctr-font-mono ${rCls.star}`}>
                    ★{cDef.rarity}{' '}
                    {cDef.rarity === 7
                      ? 'APEX'
                      : cDef.rarity === 6
                        ? 'OVERLORD'
                        : cDef.rarity === 5
                          ? 'MYTHIC'
                          : cDef.rarity === 4
                            ? 'EPIC'
                            : cDef.rarity === 3
                              ? 'RARE'
                              : cDef.rarity === 2
                                ? 'UNCOMMON'
                                : 'COMMON'}
                  </span>
                </span>
              </span>

              <span className="inline-flex -skew-x-7 items-center border-2 border-white/25 bg-[#0f121a] px-2 py-[3px]">
                <span className="flex skew-x-7 items-center gap-1 text-[8.5px] leading-none font-black text-white">
                  <img src={artUrl(ARCH_ICON_MAP[cDef.archetype])} className="h-3 w-3 object-contain" alt="" />
                  <span className="ctr-font-mono">{cDef.archetype}</span>
                </span>
              </span>
            </div>

            {/* Distinct Awakening Rank Track (clearly separated from Unit Rarity; supports ★1-★5 Awaken 1..5, ★6 6/6, ★7 7/7) */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {isOwned ? (
                <>
                  <span className="ctr-font-mono text-[8px] leading-none font-black tracking-wider text-slate-400 uppercase">
                    AWAKEN
                  </span>
                  <div className="flex items-center gap-[3px]" aria-label={`Awaken rank ${stars} of ${maxStars}`}>
                    {Array.from({ length: maxStars }).map((_, i) => {
                      const filled = i < stars;
                      const fillColor =
                        cDef.rarity >= 7
                          ? '#00e5ff'
                          : cDef.rarity === 6
                            ? '#ff1e6e'
                            : '#f3e600';
                      return (
                        <span
                          key={i}
                          className="h-[7px] w-[11px] -skew-x-12 border transition-all"
                          style={{
                            borderColor: filled ? fillColor : 'rgba(255,255,255,0.22)',
                            backgroundColor: filled ? fillColor : 'rgba(255,255,255,0.06)',
                            boxShadow: filled ? `0 0 5px ${fillColor}88` : 'none',
                          }}
                        />
                      );
                    })}
                  </div>
                  <span
                    className={`ctr-font-mono text-[8.5px] leading-none font-black ${
                      stars >= maxStars
                        ? cDef.rarity >= 7
                          ? 'text-[#00e5ff]'
                          : cDef.rarity === 6
                            ? 'text-[#ff5d94]'
                            : 'text-[#f3e600]'
                        : 'text-white'
                    }`}
                  >
                    {stars >= maxStars ? `MAX ${stars}/${maxStars}` : `${stars}/${maxStars}`}
                  </span>
                </>
              ) : (
                <span className="ctr-font-mono text-[9px] font-extrabold text-slate-400">
                  {cDef.rarity === 7
                    ? 'LOCKED · FUSION ONLY'
                    : cDef.rarity === 6
                      ? 'LOCKED · FORGE ONLY'
                      : 'LOCKED · GACHA'}
                </span>
              )}
            </div>
            <div className="ctr-font-mono mt-1.5 text-[8.5px] font-bold tracking-wider text-slate-300 uppercase">
              CAP LV.{getMaxLevelCapForStars(stars)} · {cDef.trait.toUpperCase()}
            </div>
          </div>
        </div>
          );
        })()}

        {/* 4 Slanted Neo-Shibuya Base Stat Tiles */}
        <div className="relative z-10 grid grid-cols-4 gap-2">
          <div className="ns-equip-stat-tile px-1.5 py-2 text-center" style={{ borderLeft: '4px solid #22C55E' }}>
            <div className="flex flex-col items-center">
              <div className="ctr-font-mono flex items-center gap-1 text-[8px] leading-none font-extrabold text-[#22C55E]">
                <img src={artUrl(ART_MANIFEST.uiKit.unitsIconMhp)} className="h-3 w-3 object-contain" alt="" />
                <span>HP</span>
              </div>
              <div className="ns-font-comic mt-1 text-sm leading-none font-black text-white italic">
                {stats.maxHp}
              </div>
            </div>
          </div>

          <div className="ns-equip-stat-tile px-1.5 py-2 text-center" style={{ borderLeft: '4px solid #FF1E5A' }}>
            <div className="flex flex-col items-center">
              <div className="ctr-font-mono flex items-center gap-1 text-[8px] leading-none font-extrabold text-[#FF1E5A]">
                <img src={artUrl(ART_MANIFEST.uiKit.unitsIconStr)} className="h-3 w-3 object-contain" alt="" />
                <span>STR</span>
              </div>
              <div className="ns-font-comic mt-1 text-sm leading-none font-black text-white italic">
                {stats.str}
              </div>
            </div>
          </div>

          <div className="ns-equip-stat-tile px-1.5 py-2 text-center" style={{ borderLeft: '4px solid #F3E600' }}>
            <div className="flex flex-col items-center">
              <div className="ctr-font-mono flex items-center gap-1 text-[8px] leading-none font-extrabold text-[#F3E600]">
                <img src={artUrl(ART_MANIFEST.uiKit.unitsIconAgi)} className="h-3 w-3 object-contain" alt="" />
                <span>AGI</span>
              </div>
              <div className="ns-font-comic mt-1 text-sm leading-none font-black text-white italic">
                {stats.agi}
              </div>
            </div>
          </div>

          <div className="ns-equip-stat-tile px-1.5 py-2 text-center" style={{ borderLeft: '4px solid #00E5FF' }}>
            <div className="flex flex-col items-center">
              <div className="ctr-font-mono flex items-center gap-1 text-[8px] leading-none font-extrabold text-[#00E5FF]">
                <img src={artUrl(ART_MANIFEST.uiKit.unitsIconInt)} className="h-3 w-3 object-contain" alt="" />
                <span>INT</span>
              </div>
              <div className="ns-font-comic mt-1 text-sm leading-none font-black text-white italic">
                {stats.int}
              </div>
            </div>
          </div>
        </div>

        {/* Ability & Inherit Strips: Icon-first Pill Badges + Collapsible (i) Details */}
        <div className="relative z-10 mt-3 flex flex-col gap-2">
          <div className="border-l-4 border-[#F3E600] bg-white/[0.04] px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex -skew-x-7 shrink-0 items-center justify-center bg-[#f3e600] px-2 py-[3.5px]">
                  <span className="ns-font-comic skew-x-7 text-[8px] leading-none font-black text-[#070709] uppercase">
                    PASSIVE
                  </span>
                </span>
                <span className="ns-font-comic truncate text-xs font-black text-white italic uppercase">
                  {passive.name}
                </span>
              </div>
              <button
                type="button"
                aria-expanded={showAbilityDesc}
                aria-label="Toggle Ability Descriptions"
                onClick={() => setShowAbilityDesc((v) => !v)}
                className={`ctr-font-mono inline-flex h-[17px] w-[18px] shrink-0 items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                  showAbilityDesc
                    ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                    : 'border-white/35 bg-[#090c14] text-[#00e5ff] hover:border-[#00e5ff]'
                }`}
              >
                i
              </button>
            </div>
            <div className="mt-1.5">
              <PassiveTagPills passive={passive} />
            </div>
            {showAbilityDesc && (
              <p className="mt-1.5 text-[9.5px] leading-snug text-slate-200">{passive.description}</p>
            )}
          </div>

          <div className="border-l-4 border-[#00E5FF] bg-white/[0.04] px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex -skew-x-7 shrink-0 items-center justify-center bg-[#00e5ff] px-2 py-[3.5px]">
                <span className="ns-font-comic skew-x-7 text-[8px] leading-none font-black text-[#070709] uppercase">
                  SWITCH
                </span>
              </span>
              <span className="ns-font-comic truncate text-xs font-black text-white italic uppercase">
                {sw.name}
              </span>
            </div>
            <div className="mt-1.5">
              <AbilityEffectPills effects={sw.effects} />
            </div>
            {showAbilityDesc && (
              <p className="mt-1.5 text-[9.5px] leading-snug text-slate-200">{sw.description}</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2.5 border-l-4 border-[#8B5CF6] bg-white/[0.04] px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <img src={artUrl(ART_MANIFEST.soulInherit)} className="h-3.5 w-3.5 shrink-0 object-contain" alt="" />
                <span className="inline-flex -skew-x-7 shrink-0 items-center justify-center bg-[#a78bfa] px-2 py-[3.5px]">
                  <span className="ns-font-comic skew-x-7 text-[8px] leading-none font-black text-[#070709] uppercase">
                    ECHO 70%
                  </span>
                </span>
                {inherited && (
                  <span className="ns-font-comic truncate text-[11px] font-black text-violet-200 italic uppercase">
                    {inherited.name}
                  </span>
                )}
              </div>
              {inherited ? (
                <div className="mt-1.5">
                  <PassiveTagPills passive={inherited} maxItems={2} />
                  {showAbilityDesc && (
                    <p className="mt-1 text-[9px] leading-snug text-slate-300">
                      {inherited.description} (70% Echo)
                    </p>
                  )}
                </div>
              ) : (
                <div className="ctr-font-mono mt-1.5 text-[8px] font-bold text-slate-400 uppercase">
                  EMPTY SLOT
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={!isOwned}
              onClick={() => controller.startInheritMode(cDef.id)}
              className={`ns-parts-plate ctr-touch-expand h-8 shrink-0 px-3 transition ${
                isOwned ? 'cursor-pointer hover:brightness-125 active:scale-95' : 'cursor-not-allowed opacity-40'
              }`}
            >
              <span className="ns-font-comic text-[9px] leading-none font-black tracking-wide text-white italic uppercase">
                {inherited ? 'SWAP' : 'INHERIT'}
              </span>
            </button>
          </div>

          {isOwned && (
            <div className="border-l-4 border-[#38bdf8] bg-[#0b0f18]/94 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <img src={artUrl(ART_MANIFEST.currencies.gem)} className="h-3.5 w-3.5 object-contain" alt="" />
                  <span className="ns-font-comic text-[10px] font-black tracking-wide text-sky-300 italic uppercase">
                    TOWER MASTERY GEMS
                  </span>
                </div>
                <span className="ns-label-tag text-[8px] text-[#f3e600]">
                  BEST B{cOwn?.bestFloor ?? 0}F
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {CHIBI_MASTERY_MILESTONES.map((m) => {
                  const claimed = Boolean(cOwn?.claimedMilestones?.includes(m.floor));
                  return (
                    <div
                      key={m.floor}
                      className={`ctr-font-mono flex flex-col items-center border px-1 py-1 text-center text-[8px] leading-tight font-extrabold ${
                        claimed
                          ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
                          : 'border-white/15 bg-[#090b10]/80 text-slate-300'
                      }`}
                    >
                      <span>B{m.floor}F</span>
                      <span className={claimed ? 'text-white' : 'text-[#f3e600]'}>
                        {claimed ? '✓' : `+${m.gems}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Action Buttons (Equal 46px height, flex-1 each, pure CSS skewX(-10deg)) */}
        <div className="relative z-10 mt-3.5 flex items-center gap-3">
          <button
            type="button"
            disabled={!isOwned}
            onClick={() => controller.equipChibi(lobbyUi.selectedSlot, cDef.id)}
            className={`ns-equip-btn-enhance flex flex-1 items-center justify-center transition ${
              isOwned ? 'cursor-pointer hover:brightness-105 active:scale-95' : 'cursor-not-allowed opacity-40 grayscale'
            }`}
          >
            <span className="ns-font-comic px-2 text-[11px] font-black tracking-wide whitespace-nowrap text-[#070709] italic uppercase">
              ASSIGN → SLOT 0{lobbyUi.selectedSlot + 1}
            </span>
          </button>

          <button
            type="button"
            disabled={!canAwaken}
            onClick={() => controller.awakenChibi(cDef.id)}
            className={`ns-unit-btn-awaken flex flex-1 flex-col items-center justify-center gap-[4px] py-1 transition ${
              canAwaken
                ? 'cursor-pointer hover:brightness-125 active:scale-95'
                : 'cursor-not-allowed !bg-[#151924] !border-white/25 !shadow-[3px_3px_0_#000]'
            }`}
          >
            {!isOwned ? (
              <span className="ns-font-comic px-2 text-[10px] font-black tracking-wide whitespace-nowrap text-[#d8c456] italic uppercase">
                LOCKED
              </span>
            ) : stars >= maxStars ? (
              <span className="ns-font-comic px-2 text-[10px] font-black tracking-wide whitespace-nowrap text-[#f3e600] italic uppercase">
                MAX AWAKEN
              </span>
            ) : (
              <>
                <span
                  className={`ns-font-comic px-1 text-[9.5px] leading-tight font-black tracking-wide whitespace-nowrap italic uppercase ${
                    canAwaken ? 'text-[#f3e600]' : 'text-[#d8c456]'
                  }`}
                >
                  ★ AWAKEN ({cOwn!.shards}/{awCost.shards})
                </span>
                <span className="ctr-font-mono px-1 text-[7.5px] leading-tight font-extrabold whitespace-nowrap text-slate-200">
                  {awCost.gold.toLocaleString('en-US')}G · {awCost.essence}E
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}
