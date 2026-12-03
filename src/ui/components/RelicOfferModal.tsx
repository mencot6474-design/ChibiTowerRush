import { useState } from 'react';
import { MAX_ACTIVE_RELICS, getRelicById, getRelicSalvageGold } from '../../game/RelicCatalog';
import type { TowerRunState } from '../../game/GameTypes';
import type { GameController } from '../GameStore';
import { RelicEffectPill } from './EffectPills';
import { RelicIcon } from './Icons';
import { ModalBackdrop } from './Modal';
import { rarityTileClasses } from './Rarity';
import { ShibuyaCtaButton, ShibuyaRibbon } from './ShibuyaUiKit';

interface RelicOfferModalProps {
  run: TowerRunState | null;
  controller: GameController;
}

/**
 * Pure Pop-Shibuya Neo-Comic Relic Loot Popup.
 * Appears whenever a new Relic drops in a run:
 * - Slots open (< 5): EQUIP or TRASH (+Gold)
 * - Slots full (5/5): TAP any active Relic to SWAP (+Gold for replaced) or TRASH new Relic (+Gold)
 */
export function RelicOfferModal({ run, controller }: RelicOfferModalProps) {
  const [showDesc, setShowDesc] = useState(false);
  if (!run || run.phase === 'combat' || run.phase === 'summary') return null;
  const offers = run.pendingRelicOffers ?? [];
  if (offers.length === 0) return null;

  const offerId = offers[0];
  const offer = getRelicById(offerId);
  const offerCls = rarityTileClasses(offer.rarity);
  const isFull = run.relicIds.length >= MAX_ACTIVE_RELICS;
  const trashGold = getRelicSalvageGold(offerId, run.floor);

  return (
    <ModalBackdrop
      onClose={() => {}}
      closeOnEscape={false}
      zClass="z-[60]"
      paddingClass="p-2.5"
      ariaLabelledBy="relic-offer-title"
      dialogId="relic-offer"
      dialogClassName="pop-comic-modal nt-modal-in flex h-[min(86%,560px)] max-h-[90%] w-full max-w-[366px] desktop:max-w-[680px] desktop:h-[min(88%,540px)] flex-col overflow-hidden pt-[7px] text-white"
    >
      {/* Pure Pop-Comic Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-white/85 bg-[#07090f] px-3 py-2">
        <h2 id="relic-offer-title">
          <ShibuyaRibbon
            variant={isFull ? 'pink' : 'yellow'}
            size="sm"
            title={isFull ? 'RELIC SLOTS FULL' : 'RELIC FOUND'}
          />
        </h2>
        <div className="ctr-font-mono flex shrink-0 items-center gap-1.5 text-[9px] font-extrabold">
          <span
            className={`-skew-x-8 border-2 px-1.5 py-0.5 shadow-[2px_2px_0_#000] ${
              isFull
                ? 'border-[#ff1e5a] bg-[#2a0a16] text-[#ff5c8a]'
                : 'border-[#f3e600] bg-[#1c1806] text-[#f3e600]'
            }`}
          >
            <span className="inline-block skew-x-8">
              {run.relicIds.length}/{MAX_ACTIVE_RELICS}
            </span>
          </span>
          {offers.length > 1 && (
            <span className="-skew-x-8 border-2 border-[#00e5ff] bg-[#071a26] px-1.5 py-0.5 text-[#00e5ff]">
              <span className="inline-block skew-x-8">+{offers.length - 1}</span>
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="ctr-scroll-region flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {/* New Relic Comic Spotlight Card with Holo Pedestal */}
        <div
          className="pop-comic-speech p-2.5"
          style={{ boxShadow: `4px 4px 0 ${offer.bossOnly ? '#ff1e5a' : '#f3e600'}` }}
        >
          <div className="flex items-center gap-3">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full opacity-75 blur-md"
                style={{
                  background: `radial-gradient(circle, ${offer.bossOnly ? 'rgba(255,30,90,0.45)' : 'rgba(243,230,0,0.4)'} 0%, transparent 72%)`,
                }}
              />
              <RelicIcon
                relicId={offer.id}
                className="relative z-10 h-11 w-11 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="ns-font-comic text-[13px] leading-none text-[#f3e600] uppercase">
                    {offer.name}
                  </span>
                  <span className={`ctr-font-mono text-[8.5px] font-extrabold ${offerCls.star}`}>
                    {'★'.repeat(offer.rarity)}
                  </span>
                  {offer.bossOnly && (
                    <span className="ctr-font-mono inline-flex items-center bg-[#ff1e5a] px-1.5 py-[3px] text-[7.5px] leading-none font-extrabold text-white uppercase">
                      BOSS
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  aria-expanded={showDesc}
                  aria-label="Toggle Relic Details"
                  onClick={() => setShowDesc((v) => !v)}
                  className={`ctr-font-mono inline-flex h-[17px] w-[18px] shrink-0 items-center justify-center border text-[8px] leading-none font-black transition active:scale-95 ${
                    showDesc
                      ? 'border-[#070709] bg-[#f3e600] text-[#070709]'
                      : 'border-white/40 bg-[#090c14] text-[#00e5ff] hover:border-[#00e5ff]'
                  }`}
                >
                  i
                </button>
              </div>
              <div className="mt-1.5">
                <RelicEffectPill relic={offer} />
              </div>
              {showDesc && (
                <p className="mt-1.5 text-[9px] leading-snug text-slate-200">{offer.description}</p>
              )}
            </div>
          </div>
        </div>

        {/* Action Section */}
        {!isFull ? (
          <div className="mt-auto grid grid-cols-[1.25fr_1fr] items-center gap-2 pt-2">
            <ShibuyaCtaButton
              variant="yellow"
              onClick={() => controller.resolveRelicOffer({ kind: 'equip' })}
              className="h-[42px] w-full"
            >
              <span className="ns-font-comic text-[12px] leading-none tracking-wide text-[#06070b] uppercase">
                EQUIP ({run.relicIds.length + 1}/{MAX_ACTIVE_RELICS})
              </span>
            </ShibuyaCtaButton>
            <ShibuyaCtaButton
              variant="pink"
              onClick={() => controller.resolveRelicOffer({ kind: 'trash' })}
              className="h-[40px] w-full"
            >
              <span className="ns-font-comic text-[11px] leading-none tracking-wide text-white uppercase">
                TRASH +{trashGold}G
              </span>
            </ShibuyaCtaButton>
          </div>
        ) : (
          <>
            <div className="ctr-font-mono text-[8.5px] font-black tracking-wider text-[#f3e600] uppercase">
              TAP TO SWAP
            </div>
            <div className="flex flex-col gap-1.5">
              {run.relicIds.map((rid, idx) => {
                const activeRelic = getRelicById(rid);
                const rCls = rarityTileClasses(activeRelic.rarity);
                const oldGold = getRelicSalvageGold(rid, run.floor);
                return (
                  <button
                    key={`${idx}-${rid}`}
                    type="button"
                    onClick={() => controller.resolveRelicOffer({ kind: 'swap', replaceIndex: idx })}
                    className="pop-comic-choice flex items-center gap-2 px-2 py-1.5 text-left"
                    style={{ borderLeftWidth: '4px', borderLeftColor: activeRelic.bossOnly ? '#ff1e5a' : '#f3e600' }}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 ${rCls.border} bg-[#07090f]`}
                    >
                      <RelicIcon relicId={rid} className="h-6 w-6 object-contain" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="ns-font-comic truncate text-[10px] leading-tight text-white uppercase">
                          {activeRelic.name}
                        </span>
                        <span className={`ctr-font-mono text-[7.5px] font-bold ${rCls.star}`}>
                          ★{activeRelic.rarity}
                        </span>
                      </div>
                      <div className="mt-1">
                        <RelicEffectPill relic={activeRelic} />
                      </div>
                    </div>
                    <span className="ctr-font-mono shrink-0 bg-[#f3e600] px-1.5 py-0.5 text-[7.8px] font-black text-[#070709] uppercase">
                      SWAP +{oldGold}G
                    </span>
                  </button>
                );
              })}
            </div>
            <ShibuyaCtaButton
              variant="pink"
              onClick={() => controller.resolveRelicOffer({ kind: 'trash' })}
              className="mt-auto h-[38px] w-full shrink-0"
            >
              <span className="ns-font-comic text-[11px] leading-none tracking-wide text-white uppercase">
                TRASH {offer.name} (+{trashGold}G)
              </span>
            </ShibuyaCtaButton>
          </>
        )}
      </div>
    </ModalBackdrop>
  );
}
