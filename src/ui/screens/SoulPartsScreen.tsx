import { useState } from 'react';
import { getPassiveById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl, chibiIdleUrl } from '../../game/ArtManifest';
import { getChibiById } from '../../game/ChibiCatalog';
import {
  EQUIPMENT_SLOT_META,
  TRAIT_SIGIL_SYNERGY,
  TRAIT_SYNERGY_META,
  computeEquipmentPower,
  computeSynergyBonuses,
  formatPowerNumber,
  getEquipmentById,
  getEquipmentEnhanceCost,
  getEquipmentItemModifiers,
  getEquipmentSalvageValue,
} from '../../game/EquipmentCatalog';
import {
  EQUIPMENT_SLOTS,
  type ChibiTrait,
  type EquipmentSlot,
  type MetaSaveState,
  type RarityTier,
} from '../../game/GameTypes';
import {
  MAX_EQUIPMENT_CAPACITY,
  computeMetaCombatPower,
  computeMetaTeamStats,
  getEquippedGearBySlot,
  getEquippedGearItems,
  resolveEquipmentWithSlotEnhance,
} from '../../game/MetaEngine';
import type { GameController, LobbyUiState } from '../GameStore';
import { SlantedPlate } from '../components/SlantedPlate';
import { BottomNav } from '../components/BottomNav';
import { EquipmentIcon } from '../components/Icons';
import { ModalBackdrop } from '../components/Modal';
import { UnitDetailModal } from '../components/UnitDetailModal';

interface SoulPartsScreenProps {
  save: MetaSaveState;
  lobbyUi: LobbyUiState;
  lang?: 'en' | 'id';
  controller: GameController;
}

const LEFT_ARMORY_SLOTS: readonly EquipmentSlot[] = ['weapon', 'helm', 'accessory'];
const RIGHT_ARMORY_SLOTS: readonly EquipmentSlot[] = ['armor', 'wings', 'core'];

const SLOT_ICON_MAP: Record<EquipmentSlot, string> = {
  weapon: ART_MANIFEST.uiKit.partsSlotWeapon,
  helm: ART_MANIFEST.uiKit.partsSlotHelm,
  accessory: ART_MANIFEST.uiKit.partsSlotAccessory,
  armor: ART_MANIFEST.uiKit.partsSlotArmor,
  wings: ART_MANIFEST.uiKit.partsSlotWings,
  core: ART_MANIFEST.uiKit.partsSlotCore,
};

const TRAIT_SIGIL_ICON_MAP: Record<ChibiTrait, string> = {
  eclipse: ART_MANIFEST.uiKit.partsSigilFire,
  crimson: ART_MANIFEST.uiKit.partsSigilCrimson,
  astral: ART_MANIFEST.uiKit.partsSigilCrown,
  chrono: ART_MANIFEST.uiKit.partsSigilFire,
  abyss: ART_MANIFEST.uiKit.partsSigilCrimson,
  frost: ART_MANIFEST.uiKit.partsSigilCrown,
};

function getRarityCardStyle(rarity: RarityTier, isEquipped = false): {
  border: string;
  bg: string;
  bottomAccent: string | null;
} {
  if (isEquipped) {
    return {
      border: '#ffffff',
      bg: 'linear-gradient(160deg, #27200d 0%, #101219 100%)',
      bottomAccent: '#00e5ff',
    };
  }
  if (rarity >= 5) {
    return {
      border: '#f3e600',
      bg: 'linear-gradient(160deg, #2b230b 0%, #101219 100%)',
      bottomAccent: null,
    };
  }
  if (rarity === 4) {
    return {
      border: '#a78bfa',
      bg: 'linear-gradient(160deg, #211536 0%, #101219 100%)',
      bottomAccent: null,
    };
  }
  if (rarity === 3) {
    return {
      border: '#38bdf8',
      bg: 'linear-gradient(160deg, #0d2336 0%, #101219 100%)',
      bottomAccent: null,
    };
  }
  return {
    border: '#34d399',
    bg: 'linear-gradient(160deg, #0c261f 0%, #101219 100%)',
    bottomAccent: null,
  };
}

function getStarDisplay(rarity: RarityTier): { src: string; textClass: string; sizeClass: string } {
  if (rarity >= 7) {
    return { src: ART_MANIFEST.uiKit.unitsStarApex, textClass: 'text-[#ffd426]', sizeClass: 'h-3 w-3' };
  }
  if (rarity === 6) {
    return { src: ART_MANIFEST.uiKit.unitsStarPrism, textClass: 'text-sky-200', sizeClass: 'h-2.5 w-2.5' };
  }
  if (rarity === 5) {
    return { src: ART_MANIFEST.uiKit.unitsStarRed, textClass: 'text-[#f3e600]', sizeClass: 'h-2.5 w-2.5' };
  }
  if (rarity === 4) {
    return { src: ART_MANIFEST.uiKit.unitsStarGold, textClass: 'text-[#A78BFA]', sizeClass: 'h-2.5 w-2.5' };
  }
  if (rarity === 3) {
    return { src: ART_MANIFEST.uiKit.unitsStarGold, textClass: 'text-[#38BDF8]', sizeClass: 'h-2.5 w-2.5' };
  }
  return { src: ART_MANIFEST.uiKit.unitsStarGold, textClass: 'text-[#34D399]', sizeClass: 'h-2.5 w-2.5' };
}

export function SoulPartsScreen({ save, lobbyUi, lang = 'en', controller }: SoulPartsScreenProps) {
  const [bagExpanded, setBagExpanded] = useState(false);
  const [showGearLore, setShowGearLore] = useState(false);
  const equippedItems = getEquippedGearItems(save);
  const equippedUidSet = new Set(equippedItems.map((i) => i.uid));
  const synergies = computeSynergyBonuses(equippedItems);
  const teamStats = computeMetaTeamStats(save);
  const combatPower = computeMetaCombatPower(save);
  const leadChibiId = save.teamIds[0];
  const leadDef = getChibiById(leadChibiId);
  const leadPassive = getPassiveById(leadDef.passiveId);

  const ownedIds = Object.keys(save.owned).sort((a, b) => {
    const ca = getChibiById(a);
    const cb = getChibiById(b);
    return cb.rarity - ca.rarity || ca.name.localeCompare(cb.name);
  });

  const filteredGear = save.equipmentInventory
    .filter((it) => lobbyUi.equipSlotFilter === 'ALL' || getEquipmentById(it.defId).slot === lobbyUi.equipSlotFilter)
    .map((it) => resolveEquipmentWithSlotEnhance(save, it))
    .sort((a, b) => {
      const da = getEquipmentById(a.defId);
      const db = getEquipmentById(b.defId);
      const aEq = equippedUidSet.has(a.uid) ? 1 : 0;
      const bEq = equippedUidSet.has(b.uid) ? 1 : 0;
      if (bEq !== aEq) return bEq - aEq;
      if (lobbyUi.equipSortMode === 'rarity') {
        return db.rarity - da.rarity || computeEquipmentPower(b) - computeEquipmentPower(a);
      }
      if (lobbyUi.equipSortMode === 'enhance') return b.enhance - a.enhance || db.rarity - da.rarity;
      return computeEquipmentPower(b) - computeEquipmentPower(a);
    });

  const renderArmorySocket = (slot: EquipmentSlot, side: 'left' | 'right', idx: number) => {
    const item = getEquippedGearBySlot(save, slot);
    const meta = EQUIPMENT_SLOT_META[slot];
    const isSlotFiltered = lobbyUi.equipSlotFilter === slot;
    // Graceful orbital curve: middle slot arcs slightly outward away from Hero Chibi
    const arcClass =
      idx === 1 ? (side === 'left' ? '-translate-x-2' : 'translate-x-2') : '';

    if (!item) {
      return (
        <button
          key={slot}
          type="button"
          aria-label={`Empty ${meta.label} slot`}
          onClick={() => {
            controller.setEquipSlotFilter(slot);
            setBagExpanded(true);
          }}
          className={`relative flex h-[62px] w-[68px] items-center justify-center transition duration-150 hover:brightness-125 active:scale-95 ${arcClass}`}
          style={
            isSlotFiltered
              ? { filter: 'drop-shadow(0 0 8px rgba(0,229,255,0.8))' }
              : { filter: 'drop-shadow(0 5px 8px rgba(0,0,0,0.85))' }
          }
        >
          <img
            src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-75"
          />
          <div className="relative z-10 flex flex-col items-center justify-center gap-0.5">
            <img
              src={artUrl(SLOT_ICON_MAP[slot])}
              className="h-5 w-5 object-contain opacity-50 grayscale"
              alt=""
            />
            <span className="ctr-font-mono text-[6.5px] leading-none font-black text-slate-300 uppercase">
              {meta.shortLabel}
            </span>
          </div>
        </button>
      );
    }

    const def = getEquipmentById(item.defId);
    const cardStyle = getRarityCardStyle(def.rarity, false);
    const star = getStarDisplay(def.rarity);
    const isSelected = lobbyUi.selectedEquipUid === item.uid;
    const rimColor = isSelected ? '#f3e600' : isSlotFiltered ? '#00e5ff' : cardStyle.border;

    return (
      <button
        key={slot}
        type="button"
        aria-label={`${meta.label}: ${def.name} Level ${item.level}`}
        onClick={() => controller.selectEquipItem(item.uid)}
        className={`relative flex h-[62px] w-[68px] items-center justify-center transition duration-150 hover:brightness-115 active:scale-95 ${arcClass}`}
        style={{
          filter:
            isSelected || isSlotFiltered
              ? `drop-shadow(0 0 9px ${rimColor}dd) drop-shadow(0 5px 8px rgba(0,0,0,0.9))`
              : `drop-shadow(0 0 4px ${cardStyle.border}55) drop-shadow(0 5px 8px rgba(0,0,0,0.9))`,
        }}
      >
        {/* Authentic Illustrated Neo-Shibuya UI Kit Socket Frame */}
        <img
          src={artUrl(ART_MANIFEST.uiKit.partsSocketFrame)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
        />

        {/* Center Equipment Artwork */}
        <EquipmentIcon
          defId={item.defId}
          className="relative z-10 h-9 w-9 object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.95)]"
        />

        {/* Top Corner Rarity Star Badge */}
        <span
          className={`ctr-font-mono pointer-events-none absolute -top-1 ${
            side === 'left' ? '-left-0.5' : '-right-0.5'
          } z-20 inline-flex h-[15px] items-center justify-center border border-white/45 bg-[#07090f] px-1 text-[7.5px] leading-none font-black shadow-[1.5px_1.5px_0_#000] ${star.textClass}`}
        >
          <span className="leading-none">★{def.rarity}</span>
        </span>

        {/* Bottom Slot Enhance / Level Stamp */}
        <span className="ctr-font-mono pointer-events-none absolute -bottom-1.5 left-1/2 z-20 inline-flex h-[15px] -translate-x-1/2 items-center justify-center border border-[#f3e600]/85 bg-[#07090f] px-1.5 text-[7.5px] leading-none font-black text-[#f3e600] shadow-[1.5px_1.5px_0_#000]">
          <span className="leading-none">{item.enhance > 0 ? `+${item.enhance}` : `L${item.level}`}</span>
        </span>
      </button>
    );
  };

  const rawSelectedItem = lobbyUi.selectedEquipUid
    ? save.equipmentInventory.find((i) => i.uid === lobbyUi.selectedEquipUid) ?? null
    : null;
  const selectedItem = rawSelectedItem ? resolveEquipmentWithSlotEnhance(save, rawSelectedItem) : null;

  return (
    <div className="armory-root pointer-events-auto flex h-full w-full flex-col overflow-hidden text-white select-none">
      {/* FLOATING TOP GAME HUD (directly over illustrated Gothic Armory Hall!) */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 pt-2 pb-1 desktop:mx-auto desktop:w-full desktop:max-w-[1160px] desktop:px-5 desktop:pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <SlantedPlate variant="cyan" className="h-[24px] shrink-0 px-3">
            <div className="flex items-center gap-1.5">
              <img
                src={artUrl(ART_MANIFEST.uiKit.iconParts)}
                alt=""
                className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.75)]"
              />
              <h1 className="ns-font-comic whitespace-nowrap text-[10.5px] leading-none tracking-[0.05em] text-[#070709] uppercase">
                SOUL PARTS
              </h1>
            </div>
          </SlantedPlate>

          <SlantedPlate variant="dark" className="h-[24px] shrink-0 px-2.5">
            <span className="ctr-font-mono flex items-center gap-1 text-[8.5px] leading-none font-black text-[#f3e600]">
              <span className="text-[7px] text-slate-300">CP</span>
              <span>{formatPowerNumber(combatPower)}</span>
            </span>
          </SlantedPlate>
        </div>

        <SlantedPlate variant="dark" className="h-[24px] shrink-0 px-3">
          <div className="flex items-center gap-2">
            <span className="ctr-font-mono flex items-center gap-1 text-[8.5px] leading-none font-extrabold text-white">
              <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-2.5 w-2.5 object-contain" alt="" />
              <span>{save.gold.toLocaleString('en-US')}</span>
            </span>
            <span className="h-2.5 w-px bg-white/25" />
            <span className="ctr-font-mono flex items-center gap-1 text-[8.5px] leading-none font-extrabold text-violet-300">
              <img src={artUrl(ART_MANIFEST.uiKit.iconEssence)} className="h-2.5 w-2.5 object-contain" alt="" />
              <span>{save.essence.toLocaleString('en-US')}</span>
            </span>
          </div>
        </SlantedPlate>
      </header>

      <div className="flex min-h-0 flex-1 flex-col desktop:mx-auto desktop:grid desktop:w-full desktop:max-w-[1160px] desktop:grid-cols-[390px_1fr] desktop:gap-4 desktop:px-5 desktop:pb-2.5">
      {/* LIVING OPEN-STAGE CHARACTER ARMORY (Full-bleed roster-hall.webp visible behind Hero!) */}
      <section
        aria-label="Hero Equipment Stage"
        className={`relative z-10 flex flex-col justify-between px-3 transition-all duration-200 desktop:min-h-0 desktop:flex-1 desktop:border-2 desktop:border-white/15 desktop:bg-[#07090f]/55 desktop:py-3 desktop:shadow-[4px_4px_0_#000] ${
          bagExpanded ? 'shrink-0 py-1.5' : 'min-h-0 flex-1 pt-1.5 pb-2.5'
        }`}
      >
        {/* Neo-Shibuya Slanted Comic Stat Chips with Real Illustrated Game Stat Icons */}
        <div className="grid grid-cols-4 gap-1.5 px-1">
          {[
            { label: 'HP', val: teamStats.maxHp, color: '#34d399', icon: ART_MANIFEST.uiKit.unitsIconMhp },
            { label: 'STR', val: teamStats.str, color: '#ff1e5a', icon: ART_MANIFEST.uiKit.unitsIconStr },
            { label: 'AGI', val: teamStats.agi, color: '#f3e600', icon: ART_MANIFEST.uiKit.unitsIconAgi },
            { label: 'INT', val: teamStats.int, color: '#00e5ff', icon: ART_MANIFEST.uiKit.unitsIconInt },
          ].map((s) => (
            <div
              key={s.label}
              className="armory-stat-chip h-[24px] px-1.5"
              style={{ borderLeft: `4px solid ${s.color}` }}
            >
              <img
                src={artUrl(s.icon)}
                alt={s.label}
                className="h-3.5 w-3.5 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
              />
              <span
                className="ns-font-comic text-[10.5px] leading-none font-black italic"
                style={{ color: s.color }}
              >
                {s.val}
              </span>
            </div>
          ))}
        </div>

        {/* Open Armory Centerpiece: 3 Left Sculpted Sockets | Big Hero on Illuminated Floor | 3 Right Sculpted Sockets */}
        {!bagExpanded && (
          <div className="relative my-auto grid grid-cols-[66px_1fr_66px] items-center gap-1 py-2">
            {/* Left Curved Arc Sockets */}
            <div className="flex flex-col items-center gap-4">
              {LEFT_ARMORY_SLOTS.map((sl, i) => renderArmorySocket(sl, 'left', i))}
            </div>

            {/* Center Illuminated Chibi Hero Standing Directly on Neo-Shibuya Pop-Art Vinyl Pedestal */}
            <div className="relative flex flex-col items-center justify-center">
              <div className="relative flex h-[202px] w-[204px] items-end justify-center">
                {/* Illustrated Neo-Shibuya Vinyl Floor Pad directly under Chibi's feet */}
                <img
                  src={artUrl(ART_MANIFEST.uiKit.partsPedestalRing)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-1/2 z-0 w-[206px] max-w-none -translate-x-1/2 object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.9)]"
                />
                {/* Contact shadow planted inside the center bullseye oval */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-[52px] left-1/2 z-[5] h-[14px] w-[70px] -translate-x-1/2 rounded-full bg-black/80 blur-[3px]"
                />
                <img
                  src={chibiIdleUrl(leadChibiId)}
                  className="relative z-10 mb-[56px] h-[144px] w-[144px] object-contain object-bottom drop-shadow-[0_8px_12px_rgba(0,0,0,0.92)]"
                  alt={leadDef.name}
                />
              </div>

              {/* Illustrated Neo-Shibuya Comic Passive Nameplate */}
              <button
                type="button"
                aria-label={`Inspect Lead Passive: ${leadPassive.name}`}
                onClick={() => controller.inspectChibi(leadChibiId)}
                className="ctr-touch-expand relative z-20 -mt-3 flex h-[48px] w-[198px] items-center justify-center transition hover:brightness-115 active:scale-95"
              >
                <img
                  src={artUrl(ART_MANIFEST.uiKit.partsPassivePlate)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]"
                />
                <span
                  className="relative z-10 flex max-w-[126px] items-center justify-center gap-1 pr-3 pt-1"
                  style={{ transform: 'rotate(-4.5deg)' }}
                >
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.partsIconSparkle)}
                    alt=""
                    className="h-3 w-3 shrink-0 object-contain"
                  />
                  <span className="ctr-font-mono truncate text-[8.5px] leading-none font-black text-[#f3e600] uppercase">
                    {leadPassive.name}
                  </span>
                </span>
              </button>
            </div>

            {/* Right Curved Arc Sockets */}
            <div className="flex flex-col items-center gap-4">
              {RIGHT_ARMORY_SLOTS.map((sl, i) => renderArmorySocket(sl, 'right', i))}
            </div>
          </div>
        )}

        {/* Floating Set Synergies + Slanted Presets + AUTO Strip hovering cleanly over lower marble floor */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          {/* Neo-Shibuya Slanted Presets 1, 2, 3 */}
          <div className="flex shrink-0 items-center gap-1.5">
            {([0, 1, 2] as const).map((pIdx) => {
              const active = save.activePresetIndex === pIdx;
              return (
                <button
                  key={pIdx}
                  type="button"
                  aria-label={`Loadout Preset ${pIdx + 1}`}
                  onClick={() => controller.selectPreset(pIdx)}
                  className={`armory-tab-btn ctr-touch-expand h-[25px] w-[26px] ${
                    active
                      ? '!border-[#070709] !bg-[#f3e600] !shadow-[2.5px_2.5px_0_#ff1e5a]'
                      : 'hover:border-white'
                  }`}
                >
                  <span
                    className={`ns-font-comic text-[10px] leading-none font-black italic ${
                      active ? 'text-[#070709]' : 'text-white'
                    }`}
                  >
                    {pIdx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Center Active Set Synergy Sigils */}
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
            {synergies.length > 0 ? (
              synergies.slice(0, 3).map((syn, synIdx) => {
                const distinctPool = [
                  ART_MANIFEST.uiKit.partsSigilFire,
                  ART_MANIFEST.uiKit.partsSigilCrimson,
                  ART_MANIFEST.uiKit.partsSigilCrown,
                ] as const;
                const sigilIcon = TRAIT_SIGIL_ICON_MAP[syn.trait] ?? distinctPool[synIdx % 3];
                const borderColor =
                  syn.tier >= 2 ? '#f3e600' : syn.tier > 0 ? '#ff1e5a' : '#00e5ff';
                return (
                  <button
                    key={syn.trait}
                    type="button"
                    aria-label={`Inspect Set Synergy: ${syn.label}`}
                    onClick={() => controller.toggleSynergyModal(true)}
                    className="ctr-touch-expand relative h-[28px] w-[30px] shrink-0 transition hover:brightness-115 active:scale-95"
                  >
                    <span
                      className="flex h-full w-full -skew-x-8 items-center justify-center bg-[#070a14]/92 shadow-[2px_2px_0_#000]"
                      style={{ border: `2px solid ${borderColor}` }}
                    >
                      <img
                        src={artUrl(sigilIcon)}
                        className="h-4.5 w-4.5 skew-x-8 object-contain"
                        alt=""
                      />
                    </span>
                    <span
                      className={`ctr-font-mono pointer-events-none absolute -right-[3px] -bottom-[3px] z-20 inline-flex h-[14px] min-w-[14px] items-center justify-center border border-white/40 bg-[#070709] px-[3px] text-[7.5px] leading-none font-black ${
                        syn.tier > 0 ? 'text-[#f3e600]' : 'text-white'
                      }`}
                    >
                      <span className="leading-none">{syn.count}</span>
                    </span>
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                aria-label="Inspect Set Synergies"
                onClick={() => controller.toggleSynergyModal(true)}
                className="ns-vec-pill-cyan ctr-touch-expand h-[24px] px-3 transition hover:brightness-115 active:scale-95"
              >
                <span className="ctr-font-mono text-[8px] leading-none font-black text-[#00e5ff] uppercase">
                  SETS
                </span>
              </button>
            )}
          </div>

          {/* AUTO Equip CTA */}
          <button
            type="button"
            onClick={controller.autoEquipGear}
            className="ns-vec-btn-cyan ctr-touch-expand h-[26px] w-[60px] shrink-0 transition hover:brightness-110 active:scale-95"
          >
            <span className="ns-font-comic text-[9.5px] leading-none font-black tracking-wide text-[#070709] italic">
              AUTO
            </span>
          </button>
        </div>
      </section>

      {/* DOCKED NEO-SHIBUYA COMIC ARMORY DRAWER (Hazard Tape Edge + Slanted Comic Tabs + Slanted Gear Tiles) */}
      <section
        aria-label="Equipment Bag Drawer"
        className={`armory-drawer relative z-20 flex flex-col desktop:h-auto desktop:min-h-0 desktop:flex-1 desktop:border-2 desktop:border-white/20 desktop:shadow-[4px_4px_0_#000] ${
          bagExpanded ? 'min-h-0 flex-1' : 'h-[214px] shrink-0'
        }`}
      >
        {/* Bold Neo-Shibuya Diagonal Hazard Stripe Trim along Drawer Top */}
        <div aria-hidden="true" className="zzz-hazard-trim shrink-0" />

        {/* Slanted Neo-Shibuya Comic Filter & Capacity Row */}
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-white/15 px-3 py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => controller.setEquipSlotFilter('ALL')}
              className={`armory-tab-btn ctr-touch-expand h-[24px] w-[34px] shrink-0 ${
                lobbyUi.equipSlotFilter === 'ALL'
                  ? '!border-[#070709] !bg-[#f3e600] !shadow-[2.5px_2.5px_0_#ff1e5a]'
                  : 'hover:border-white'
              }`}
            >
              <span
                className={`ns-font-comic text-[8.5px] leading-none font-black uppercase ${
                  lobbyUi.equipSlotFilter === 'ALL' ? 'text-[#070709]' : 'text-white'
                }`}
              >
                ALL
              </span>
            </button>

            {EQUIPMENT_SLOTS.map((sl) => {
              const m = EQUIPMENT_SLOT_META[sl];
              const active = lobbyUi.equipSlotFilter === sl;
              return (
                <button
                  key={sl}
                  type="button"
                  aria-label={`Filter ${m.label}`}
                  onClick={() => controller.setEquipSlotFilter(sl)}
                  className={`armory-tab-btn ctr-touch-expand h-[24px] w-[26px] shrink-0 ${
                    active
                      ? '!border-[#070709] !bg-[#00e5ff] !shadow-[2.5px_2.5px_0_#f3e600]'
                      : 'opacity-90 hover:border-white hover:opacity-100'
                  }`}
                >
                  <img
                    src={artUrl(SLOT_ICON_MAP[sl])}
                    className={`h-3.5 w-3.5 object-contain ${active ? 'brightness-0' : ''}`}
                    alt=""
                  />
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label={`Sort Equipment: ${lobbyUi.equipSortMode}`}
              onClick={controller.cycleEquipSort}
              className="armory-tab-btn ctr-touch-expand h-[24px] px-2 hover:border-white"
            >
              <span className="ctr-font-mono text-[7.5px] leading-none font-black text-white uppercase">
                {lobbyUi.equipSortMode}
              </span>
            </button>

            <button
              type="button"
              aria-expanded={bagExpanded}
              onClick={() => setBagExpanded((v) => !v)}
              className={`armory-tab-btn ctr-touch-expand h-[24px] px-2 ${
                bagExpanded
                  ? '!border-[#070709] !bg-[#ff1e5a] !shadow-[2.5px_2.5px_0_#f3e600]'
                  : '!border-[#00e5ff] !bg-[#081924]'
              }`}
            >
              <span
                className={`ctr-font-mono text-[7.5px] leading-none font-black uppercase ${
                  bagExpanded ? 'text-white' : 'text-[#00e5ff]'
                }`}
              >
                {save.equipmentInventory.length}/{MAX_EQUIPMENT_CAPACITY} {bagExpanded ? '▾' : '▴'}
              </span>
            </button>
          </div>
        </div>

        {/* Slanted Neo-Shibuya Pop-Art Comic Gear Tiles (5-Col Mobile & Desktop) */}
        <div className="ctr-scroll-region grid min-h-0 flex-1 auto-rows-max content-start grid-cols-5 gap-2 overflow-y-auto px-3 pt-2 pb-5 desktop:grid-cols-5 desktop:gap-3 desktop:px-4 desktop:pt-3">
          {filteredGear.length > 0 ? (
            filteredGear.map((it) => {
              const def = getEquipmentById(it.defId);
              const isEq = equippedUidSet.has(it.uid);
              const isSel = lobbyUi.selectedEquipUid === it.uid;
              const star = getStarDisplay(def.rarity);
              const cardStyle = getRarityCardStyle(def.rarity, isEq);
              const rimColor = isSel ? '#f3e600' : isEq ? '#00e5ff' : cardStyle.border;

              return (
                <button
                  key={it.uid}
                  type="button"
                  aria-label={`${def.name}, Level ${it.level}, ${def.rarity} stars${isEq ? ', Equipped' : ''}`}
                  onClick={() => controller.selectEquipItem(it.uid)}
                  className="armory-comic-tile flex aspect-square w-full flex-col justify-between text-left hover:brightness-115"
                  style={{
                    background: cardStyle.bg,
                    border: `2px solid ${rimColor}`,
                    boxShadow: isSel
                      ? '3px 3px 0 #ff1e5a, 0 0 8px rgba(243,230,0,0.65)'
                      : isEq
                        ? '3px 3px 0 #050608'
                        : '2.5px 2.5px 0 #050608',
                  }}
                >
                  <div className="armory-comic-tile-inner relative z-10 flex h-full w-full flex-col justify-between p-[4px]">
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`ctr-font-mono inline-flex h-[13px] items-center justify-center px-1 text-[7px] leading-none font-black ${
                          it.enhance > 0
                            ? 'bg-[#f3e600] text-[#070709]'
                            : 'bg-[#07080e]/90 text-white'
                        }`}
                      >
                        <span className="leading-none">{it.enhance > 0 ? `+${it.enhance}` : `L${it.level}`}</span>
                      </span>

                      {isEq ? (
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.partsIconDiamond)}
                          alt=""
                          className="h-3 w-3 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,1)]"
                        />
                      ) : (
                        <span
                          className={`ctr-font-mono text-[7.5px] leading-none font-black drop-shadow-[0_1px_2px_rgba(0,0,0,1)] ${star.textClass}`}
                        >
                          ★{def.rarity}
                        </span>
                      )}
                    </div>

                    <div className="flex min-h-0 flex-1 items-center justify-center">
                      <EquipmentIcon
                        defId={it.defId}
                        className="h-[88%] w-[88%] object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.95)]"
                      />
                    </div>
                  </div>

                  {/* Bold Neo-Shibuya Bottom Rarity/Equipped Accent Bar */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[3.5px]"
                    style={{ backgroundColor: isEq ? '#00e5ff' : cardStyle.border }}
                  />
                </button>
              );
            })
          ) : (
            <div className="ctr-font-mono col-span-5 py-6 text-center text-[9px] font-bold text-slate-300 uppercase">
              NO GEAR IN SLOT
            </div>
          )}
        </div>

        {/* DESKTOP ACTIVE SET SYNERGY & EQUIPPED POWER SUMMARY (fills lower drawer cleanly) */}
        <div className="hidden shrink-0 flex-col gap-2 border-t border-white/15 bg-[#070a12]/92 px-4 py-3 desktop:flex">
          <div className="flex items-center justify-between gap-2">
            <span className="ctr-font-mono text-[9px] font-black tracking-wider text-[#00e5ff] uppercase">
              ACTIVE SET SYNERGIES · {equippedItems.length}/6 SLOTS
            </span>
            <button
              type="button"
              onClick={() => controller.toggleSynergyModal(true)}
              className="ctr-font-mono border border-[#f3e600] bg-[#f3e600]/15 px-2.5 py-1 text-[8.5px] font-black text-[#f3e600] uppercase transition hover:bg-[#f3e600] hover:text-[#070709]"
            >
              ALL SETS ›
            </button>
          </div>
          {synergies.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {synergies.slice(0, 3).map((syn) => {
                const meta = TRAIT_SYNERGY_META[syn.trait];
                return (
                  <button
                    key={syn.trait}
                    type="button"
                    onClick={() => controller.toggleSynergyModal(true)}
                    className="flex flex-col gap-1 border border-white/15 bg-[#0c101b] px-2.5 py-2 text-left transition hover:border-[#f3e600]"
                    style={{ borderLeft: `3px solid ${meta.color}` }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="ns-font-comic truncate text-[10px] font-black uppercase" style={{ color: meta.color }}>
                        {meta.name}
                      </span>
                      <span className="ctr-font-mono text-[8.5px] font-black text-[#f3e600]">{syn.count}/6</span>
                    </div>
                    <div className="grid grid-cols-6 gap-0.5">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <span
                          key={i}
                          className="h-[4px] -skew-x-10"
                          style={{ backgroundColor: i < syn.count ? meta.color : 'rgba(255,255,255,0.12)' }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="ctr-font-mono text-[9px] font-bold text-slate-300">
              Equip 2 / 4 / 6 Soul Parts of the same Trait to activate Set Bonuses.
            </div>
          )}
        </div>
      </section>
      </div>

      <BottomNav activeTab={lobbyUi.tab} save={save} lang={lang} onChangeTab={controller.changeTab} />

      {/* Set Synergy Inspector Modal (Neo-Shibuya Shell) */}
      {lobbyUi.synergyModalOpen && (() => {
        const countByTrait = new Map(synergies.map((s) => [s.trait, s]));
        const allTraits = (Object.keys(TRAIT_SYNERGY_META) as Array<keyof typeof TRAIT_SYNERGY_META>).sort(
          (a, b) => {
            const ca = countByTrait.get(a)?.count ?? 0;
            const cb = countByTrait.get(b)?.count ?? 0;
            return cb - ca || TRAIT_SYNERGY_META[a].name.localeCompare(TRAIT_SYNERGY_META[b].name);
          },
        );
        const statLabel = (k: string) => (k === 'maxHp' ? 'HP' : k.toUpperCase());

        return (
          <ModalBackdrop
            onClose={() => controller.toggleSynergyModal(false)}
            ariaLabel="Set Synergy Inspector"
            dialogId="synergy-detail"
            dialogClassName="ns-modal-9slice flex h-[min(86%,540px)] max-h-[90%] w-full max-w-[366px] desktop:max-w-[720px] flex-col overflow-visible text-white"
          >
            <div className="flex max-h-full flex-col overflow-hidden p-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-2.5">
                <div className="min-w-0 flex-1">
                  <div className="ns-vec-ribbon ns-vec-ribbon-yellow mb-1.5 h-5 px-2.5">
                    <span className="ns-font-comic text-[9.5px] font-black tracking-wider text-[#070709] italic uppercase">
                      SET SYNERGY
                    </span>
                  </div>
                  <div className="ctr-font-mono flex items-center gap-1 text-[7.5px] font-black uppercase">
                    {([2, 4, 6] as const).map((tierNum) => (
                      <span
                        key={tierNum}
                        className="border border-[#f3e600]/45 bg-[#090c14] px-1.5 py-[2px] text-[#f3e600]"
                      >
                        {tierNum} SET
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close Synergy Inspector"
                  onClick={() => controller.toggleSynergyModal(false)}
                  className="ns-parts-plate ctr-touch-expand h-8 w-8 shrink-0 transition hover:brightness-125 active:scale-90"
                >
                  <span className="ns-font-comic text-sm leading-none font-black text-white">✕</span>
                </button>
              </div>

              <div className="ctr-scroll-region mt-2.5 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
                {allTraits.map((trait) => {
                  const meta = TRAIT_SYNERGY_META[trait];
                  const sigilMeta = TRAIT_SIGIL_SYNERGY[trait];
                  const active = countByTrait.get(trait);
                  const count = active?.count ?? 0;
                  const tier = active?.tier ?? 0;
                  const pStat = statLabel(meta.primaryStat);
                  const sStat = statLabel(meta.secondaryStat);
                  const borderColor = tier >= 2 ? '#f3e600' : tier > 0 ? '#ff1e5a' : '#ffffff';
                  const tiers: Array<{ req: 2 | 4 | 6; text: string }> = [
                    { req: 2, text: `+10% ${pStat}` },
                    { req: 4, text: `+22% ${pStat} · +10% HP · ${sigilMeta.text4}` },
                    { req: 6, text: `+38% ${pStat} · +20% HP · +15% ${sStat} · ${sigilMeta.text6}` },
                  ];
                  return (
                    <div
                      key={trait}
                      className={`border p-2.5 ${
                        tier > 0 ? 'border-[#f3e600]/75 bg-[#171426]/95' : 'border-white/15 bg-[#0c1018]/90'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-7 w-7 shrink-0 -skew-x-8 items-center justify-center bg-[#0b0e14] shadow-[2px_2px_0_#000]"
                            style={{ border: `2px solid ${borderColor}` }}
                          >
                            <img
                              src={artUrl(TRAIT_SIGIL_ICON_MAP[trait] ?? meta.icon)}
                              className="h-4.5 w-4.5 skew-x-8 object-contain"
                              alt=""
                            />
                          </span>
                          <div className="flex flex-col">
                            <span
                              className="ns-font-comic text-[11.5px] leading-none font-black uppercase"
                              style={{ color: meta.color }}
                            >
                              {meta.name}
                            </span>
                            <span className="ctr-font-mono mt-0.5 text-[7.5px] leading-none font-extrabold tracking-wide text-slate-400 uppercase">
                              {sigilMeta.roleTag}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`ctr-font-mono -skew-x-7 px-2 py-0.5 text-[8.5px] font-black ${
                            tier > 0 ? 'bg-[#f3e600] text-[#070709]' : 'border border-white/20 bg-black/55 text-slate-300'
                          }`}
                        >
                          <span className="inline-block skew-x-7">
                            {count}/6{tier > 0 ? ` · ${tier} SET` : ''}
                          </span>
                        </span>
                      </div>
                      <div className="mb-1.5 grid grid-cols-6 gap-1">
                        {Array.from({ length: 6 }).map((_, pipIdx) => {
                          const lit = pipIdx < count;
                          return (
                            <span
                              key={pipIdx}
                              className="h-[5px] -skew-x-10 border border-black"
                              style={{
                                backgroundColor: lit ? meta.color : 'rgba(255,255,255,0.1)',
                                boxShadow: lit ? `0 0 6px ${meta.color}88` : undefined,
                              }}
                            />
                          );
                        })}
                      </div>
                      <div className="flex flex-col gap-1">
                        {tiers.map(({ req, text }) => {
                          const unlocked = tier >= req;
                          const isCurrent = tier === req;
                          return (
                            <div
                              key={req}
                              className={`ctr-font-mono flex items-center justify-between px-2 py-1 text-[8.5px] font-bold ${
                                isCurrent
                                  ? 'border border-[#f3e600]/65 bg-[#f3e600]/15 text-[#f3e600]'
                                  : unlocked
                                    ? 'bg-emerald-950/50 text-emerald-300'
                                    : 'bg-black/40 text-slate-400'
                              }`}
                            >
                              <span>{req} SET</span>
                              <span>{text}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ModalBackdrop>
        );
      })()}

      {/* Equipment Detail Modal (Sharp Neo-Shibuya Comic-Pop Reference) */}
      {selectedItem && (() => {
        const def = getEquipmentById(selectedItem.defId);
        const traitMeta = TRAIT_SYNERGY_META[def.setTrait];
        const mods = getEquipmentItemModifiers(selectedItem);
        const isEq = equippedUidSet.has(selectedItem.uid);
        const enhCost = getEquipmentEnhanceCost(selectedItem.enhance, def.rarity);
        const isMaxEnh = selectedItem.enhance >= 100;
        const hasEnhGold = save.gold >= enhCost.gold;
        const hasEnhEssence = save.essence >= enhCost.essence;
        const canEnhance = !isMaxEnh && hasEnhGold && hasEnhEssence;
        const salvVal = getEquipmentSalvageValue(selectedItem);
        const power = computeEquipmentPower(selectedItem);
        const modalCardStyle = getRarityCardStyle(def.rarity, isEq);
        const statIconPath = (stat: string) => {
          if (stat === 'maxHp') return ART_MANIFEST.uiKit.unitsIconMhp;
          if (stat === 'str') return ART_MANIFEST.uiKit.unitsIconStr;
          if (stat === 'int') return ART_MANIFEST.uiKit.unitsIconInt;
          return ART_MANIFEST.uiKit.unitsIconAgi;
        };

        return (
          <ModalBackdrop
            onClose={() => controller.selectEquipItem(null)}
            paddingClass="p-3.5"
            ariaLabel="Equipment Details"
            dialogId="equip-detail"
            dialogClassName="ns-equip-modal-shell flex h-[min(88%,560px)] max-h-[92%] w-full max-w-[372px] desktop:max-w-[640px] flex-col overflow-visible text-white"
          >
            {/* Corner halftone backdrop clipped safely inside inner scroll container */}
            <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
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
              <div className="relative z-10 flex items-start justify-between gap-2 border-b border-white/15 pb-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <span className="inline-flex -skew-x-7 bg-gradient-to-r from-[#8b5cf6] to-[#ec4899] px-2.5 py-[3px] shadow-[2px_2px_0_#000]">
                      <span className="ns-font-comic skew-x-7 text-[9.5px] leading-none font-black tracking-wider text-white uppercase">
                        {EQUIPMENT_SLOT_META[def.slot].label}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-[10.5px] leading-none font-black text-[#f3e600]">
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.unitsStarGold)}
                        alt=""
                        className="h-3.5 w-3.5 object-contain"
                      />
                      <span className="ctr-font-mono text-white">{def.rarity}</span>
                    </span>

                    {selectedItem.enhance > 0 && (
                      <span className="ctr-font-mono -skew-x-7 bg-[#f3e600] px-1.5 py-[3px] text-[8.5px] leading-none font-black text-[#070709]">
                        <span className="inline-block skew-x-7">+{selectedItem.enhance}</span>
                      </span>
                    )}

                    <span className="ctr-font-mono text-[9.5px] font-black text-[#f3e600]">
                      <span className="mr-0.5 text-slate-400">CP</span>
                      {power}
                    </span>
                  </div>

                  <h3 className="ns-equip-title-underline ns-font-comic max-w-full truncate text-lg leading-tight font-black tracking-wide text-white italic uppercase">
                    {def.name}
                  </h3>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className="ns-stat-chip text-[8px]"
                      style={{ color: traitMeta.color, borderColor: `${traitMeta.color}88` }}
                    >
                      LV.{selectedItem.level} · {traitMeta.name.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      aria-expanded={showGearLore}
                      aria-label="Toggle Gear Lore"
                      onClick={() => setShowGearLore((v) => !v)}
                      className={`ctr-font-mono inline-flex h-[17px] w-[18px] items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                        showGearLore
                          ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                          : 'border-white/35 bg-[#090c14] text-[#00e5ff] hover:border-[#00e5ff]'
                      }`}
                    >
                      i
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Close Equipment Details"
                  onClick={() => controller.selectEquipItem(null)}
                  className="ns-parts-plate ctr-touch-expand h-8 w-8 shrink-0 transition hover:brightness-125 active:scale-90"
                >
                  <span className="ns-font-comic text-sm leading-none font-black text-white">✕</span>
                </button>
              </div>

              {/* Hero Item Preview + Sharp Slanted Stat Tiles (no rounded outer box) */}
              <div className="relative z-10 mt-3.5 grid grid-cols-[92px_1fr] items-center gap-3.5">
                <div
                  className="ns-vec-card aspect-[144/166] w-full"
                  style={{
                    background: modalCardStyle.bg,
                    border: `2.5px solid ${modalCardStyle.border}`,
                  }}
                >
                  <div className="ns-vec-card-unskew relative z-10 flex h-full w-full items-center justify-center p-2">
                    <EquipmentIcon
                      defId={selectedItem.defId}
                      className="h-14 w-14 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
                    />
                    {isEq && (
                      <img
                        src={artUrl(ART_MANIFEST.uiKit.partsIconDiamond)}
                        alt=""
                        className="pointer-events-none absolute top-[6px] right-[6px] h-3.5 w-3.5 object-contain"
                      />
                    )}
                  </div>
                  {modalCardStyle.bottomAccent && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-[5px] bottom-[4px] z-20 h-[3.5px]"
                      style={{ backgroundColor: modalCardStyle.bottomAccent }}
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {mods.map((m, i) => {
                    const borderColor =
                      m.stat === 'maxHp'
                        ? '#22C55E'
                        : m.stat === 'str'
                          ? '#FF1E5A'
                          : m.stat === 'int'
                            ? '#00E5FF'
                            : '#F3E600';
                    return (
                      <div
                        key={i}
                        className="ns-equip-stat-tile px-2.5 py-2"
                        style={{ borderLeft: `4px solid ${borderColor}` }}
                      >
                        <div className="flex flex-col">
                          <span className="ctr-font-mono flex items-center gap-1 text-[8px] leading-none font-bold text-slate-400 uppercase">
                            <img
                              src={artUrl(statIconPath(m.stat))}
                              alt=""
                              className="h-2.5 w-2.5 object-contain"
                            />
                            {m.stat === 'maxHp' ? 'HP' : m.stat}
                          </span>
                          <span className="ns-font-comic mt-1 text-sm leading-none font-black text-[#f3e600] italic">
                            +{m.value.toLocaleString('en-US')}
                            {m.kind === 'pct' ? '%' : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Collapsible Lore Quote Strip (hidden by default for clean game UI) */}
              {showGearLore && (
                <div className="relative z-10 mt-3 border-l-[3px] border-[#8b5cf6] bg-[#0f121a]/90 px-3 py-2 text-[10px] leading-relaxed text-slate-300 italic">
                  {def.description}
                </div>
              )}

              {/* Slanted Matte-Black Enhance Cost Strip */}
              <div className="ns-equip-cost-bar relative z-10 mt-3 px-3 py-2">
                <div className="ctr-font-mono flex items-center justify-between text-[9px] font-bold text-slate-300">
                  <span className="tracking-wider uppercase">
                    {EQUIPMENT_SLOT_META[def.slot].shortLabel} SLOT ENHANCE
                  </span>
                  {isMaxEnh ? (
                    <span className="text-[#f3e600]">MAXED (+100)</span>
                  ) : (
                    <span className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          hasEnhGold ? 'text-[#f3e600]' : 'text-rose-400'
                        }`}
                      >
                        <img src={artUrl(ART_MANIFEST.uiKit.iconGold)} className="h-3.5 w-3.5 object-contain" alt="" />
                        {enhCost.gold.toLocaleString('en-US')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          hasEnhEssence ? 'text-violet-300' : 'text-rose-400'
                        }`}
                      >
                        <img
                          src={artUrl(ART_MANIFEST.uiKit.iconEssence)}
                          className="h-3.5 w-3.5 object-contain"
                          alt=""
                        />
                        {enhCost.essence.toLocaleString('en-US')}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom Action Buttons (Equal 46px height, flex-1 each) */}
              <div className="relative z-10 mt-3.5 flex items-center gap-3">
                {isEq ? (
                  <button
                    type="button"
                    onClick={() => controller.unequipGear(def.slot)}
                    className="ns-equip-btn-unequip flex flex-1 items-center justify-center transition hover:brightness-125 active:scale-95"
                  >
                    <span className="ns-font-comic text-xs font-black tracking-wider text-white italic uppercase">
                      UNEQUIP
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => controller.equipGear(selectedItem.uid)}
                    className="ns-equip-btn-equip flex flex-1 items-center justify-center transition hover:brightness-110 active:scale-95"
                  >
                    <span className="ns-font-comic text-xs font-black tracking-wider text-[#070709] italic uppercase">
                      EQUIP
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!canEnhance}
                  onClick={() => controller.enhanceGear(selectedItem.uid)}
                  className={`ns-equip-btn-enhance flex flex-1 items-center justify-center transition ${
                    canEnhance
                      ? 'cursor-pointer hover:brightness-105 active:scale-95'
                      : 'cursor-not-allowed opacity-45 grayscale'
                  }`}
                >
                  <span className="ns-font-comic text-xs font-black tracking-wider text-[#070709] italic uppercase">
                    {isMaxEnh ? 'MAX +100' : 'ENHANCE +1'}
                  </span>
                </button>
              </div>

              {!isEq && (
                <button
                  type="button"
                  onClick={() => controller.salvageGear(selectedItem.uid)}
                  className="ctr-font-mono relative z-10 mt-2.5 flex h-8 w-full -skew-x-7 items-center justify-center border-2 border-rose-500/65 bg-rose-950/55 text-[9.5px] font-black tracking-wider text-rose-200 uppercase transition hover:bg-rose-900/70 active:scale-98"
                >
                  <span className="skew-x-7">
                    SALVAGE (+{salvVal.gold}G · +{salvVal.essence}E)
                  </span>
                </button>
              )}
            </div>
          </ModalBackdrop>
        );
      })()}

      <UnitDetailModal save={save} lobbyUi={lobbyUi} ownedIds={ownedIds} controller={controller} />
    </div>
  );
}
