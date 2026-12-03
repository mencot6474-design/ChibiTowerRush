import { ART_MANIFEST, artUrl } from '../../game/ArtManifest';
import type { MetaSaveState } from '../../game/GameTypes';
import { tr, type AppLang } from '../../game/I18n';
import type { LobbyTab } from '../GameStore';

interface BottomNavProps {
  activeTab: LobbyTab;
  save: MetaSaveState;
  lang?: AppLang;
  onChangeTab: (tab: LobbyTab) => void;
}

const NAV_ITEMS: ReadonlyArray<{
  id: LobbyTab;
  labelEn: string;
  labelId: string;
  icon: string;
}> = [
  { id: 'tower', labelEn: 'TOWER', labelId: 'MENARA', icon: ART_MANIFEST.uiKit.iconTower },
  { id: 'units', labelEn: 'UNITS', labelId: 'UNIT', icon: ART_MANIFEST.uiKit.iconUnits },
  { id: 'skills', labelEn: 'SKILLS', labelId: 'SKILL', icon: ART_MANIFEST.uiKit.iconSkills },
  { id: 'parts', labelEn: 'PARTS', labelId: 'GEAR', icon: ART_MANIFEST.uiKit.iconParts },
  { id: 'gacha', labelEn: 'GACHA', labelId: 'GACHA', icon: ART_MANIFEST.uiKit.iconGacha },
  { id: 'forge', labelEn: 'FORGE', labelId: 'FORGE', icon: ART_MANIFEST.uiKit.iconForge },
];

export function BottomNav({ activeTab, save, lang = 'en', onChangeTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Main Navigation"
      className="pointer-events-auto relative z-30 mt-1 flex h-[60px] shrink-0 items-stretch overflow-visible px-1 desktop:mt-0 desktop:h-[64px] desktop:px-6"
    >
      {/* Crisp Vector Neo-Shibuya Dark Halftone Bottom Nav Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[56px] overflow-hidden border-t-2 border-white bg-[#0b0e14] shadow-[0_-4px_14px_rgba(0,0,0,0.85)] desktop:h-[60px]"
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.4) 1px, transparent 1px)',
            backgroundSize: '5px 5px',
            maskImage:
              'radial-gradient(circle at 0% 100%, #000 0%, transparent 28%), radial-gradient(circle at 100% 100%, #000 0%, transparent 28%)',
            WebkitMaskImage:
              'radial-gradient(circle at 0% 100%, #000 0%, transparent 28%), radial-gradient(circle at 100% 100%, #000 0%, transparent 28%)',
            maskComposite: 'add',
          }}
        />
      </div>

      {/* Desktop Left Branding Crest */}
      <div className="relative z-10 hidden w-[210px] shrink-0 items-center gap-2.5 self-end pb-2.5 desktop:flex">
        <img
          src={artUrl(ART_MANIFEST.uiKit.logo)}
          alt="Chibi Tower Rush"
          className="h-8 w-auto object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
        />
      </div>

      <div
        role="tablist"
        aria-label="Main Tabs"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const idx = NAV_ITEMS.findIndex((it) => it.id === activeTab);
          if (idx === -1) return;
          e.preventDefault();
          const nextIdx =
            e.key === 'ArrowRight'
              ? (idx + 1) % NAV_ITEMS.length
              : (idx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
          onChangeTab(NAV_ITEMS[nextIdx].id);
          const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
          buttons[nextIdx]?.focus();
        }}
        className="relative z-10 grid w-full grid-cols-6 items-end pb-1 desktop:mx-auto desktop:max-w-[680px]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const showGachaDot = item.id === 'gacha' && save.specialGachaPullsLeft > 0;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-tutorial-target={item.id === 'gacha' ? 'nav-gacha' : undefined}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onChangeTab(item.id)}
              className={`group relative flex h-[54px] flex-col items-center justify-end pb-1 transition-transform duration-150 active:scale-95 ${
                isActive ? 'z-20' : 'z-10'
              }`}
            >
              {/* Razor-sharp CSS Hot-Pink + Gold Skewed Pop-up Plate for Active Tab */}
              {isActive && (
                <div
                  aria-hidden="true"
                  className="ns-nav-plate-pop pointer-events-none absolute -top-2 right-[1px] bottom-[-4px] left-[1px] -skew-x-7 border-t-[2.5px] border-r-2 border-l-2 border-[#f3e600] bg-gradient-to-b from-[#ff1e5a] to-[#c90f45] shadow-[3px_0_0_#000,-2px_0_0_#000,0_-2px_10px_rgba(255,30,90,0.45)]"
                />
              )}

              {/* Icon (pops up larger and breaks the top edge when active) */}
              <div
                className={`relative z-10 flex items-center justify-center transition-transform duration-150 ${
                  isActive
                    ? 'ns-nav-icon-pop -translate-y-1.5 scale-115'
                    : 'group-hover:-translate-y-1 group-hover:brightness-110'
                }`}
              >
                <img
                  src={artUrl(item.icon)}
                  alt=""
                  className={`object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] ${
                    isActive ? 'h-9 w-9' : 'h-6.5 w-6.5 opacity-95'
                  }`}
                />
                {showGachaDot && (
                  <img
                    src={artUrl(ART_MANIFEST.uiKit.accentNotifDot)}
                    alt=""
                    aria-hidden="true"
                    className="ns-notif-bounce pointer-events-none absolute -top-1 -right-1.5 h-3 w-3 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                  />
                )}
              </div>

              {/* Crisp uppercase label */}
              <span
                className={`ctr-font-display relative z-10 mt-0.5 text-[9px] leading-none font-bold tracking-[0.06em] uppercase ${
                  isActive
                    ? 'ns-text-stroke-sm text-white'
                    : 'text-slate-200/90 group-hover:text-white'
                }`}
              >
                {tr(lang, item.labelEn, item.labelId)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Desktop Right Floor & Preset Telemetry */}
      <div className="relative z-10 hidden w-[210px] shrink-0 items-center justify-end gap-2 self-end pb-3 desktop:flex">
        <span className="ctr-font-mono inline-flex h-[22px] -skew-x-10 items-center border border-[#00e5ff]/65 bg-[#0a1322] px-2.5 text-[8.5px] leading-none font-black text-[#00e5ff] uppercase">
          <span className="skew-x-10">BEST B{Math.max(1, save.bestFloor)}F</span>
        </span>
        <span className="ctr-font-mono inline-flex h-[22px] -skew-x-10 items-center border border-[#f3e600]/80 bg-[#1a1808] px-2 text-[8.5px] leading-none font-black text-[#f3e600] uppercase">
          <span className="skew-x-10">SET P{save.activePresetIndex + 1}</span>
        </span>
      </div>
    </nav>
  );
}
