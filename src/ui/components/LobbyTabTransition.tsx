import { useEffect, useState } from 'react';
import type { LobbyTab } from '../GameStore';

export const LOBBY_TAB_ORDER: readonly LobbyTab[] = [
  'tower',
  'units',
  'skills',
  'parts',
  'gacha',
  'forge',
];

const TAB_SLASH_THEME: Record<
  LobbyTab,
  { label: string; primary: string; secondary: string; textColor: string }
> = {
  tower: { label: 'TOWER', primary: '#f3e600', secondary: '#ff1e5a', textColor: '#070709' },
  units: { label: 'SQUAD', primary: '#00e5ff', secondary: '#f3e600', textColor: '#070709' },
  skills: { label: 'SKILLS', primary: '#ff1e5a', secondary: '#f3e600', textColor: '#ffffff' },
  parts: { label: 'ARMORY', primary: '#00e5ff', secondary: '#ff1e5a', textColor: '#070709' },
  gacha: { label: 'SUMMON', primary: '#a855f7', secondary: '#00e5ff', textColor: '#ffffff' },
  forge: { label: 'FORGE', primary: '#f3e600', secondary: '#ff1e5a', textColor: '#070709' },
};

interface LobbyTabTransitionProps {
  tab: LobbyTab;
  direction: 1 | -1;
  transitionKey: number;
  reducedMotion: boolean;
}

/**
 * Persona 5 × Neo-Shibuya GPU compositor-only Diagonal Slash Wipe (60fps, ~280ms).
 * Never blocks input (pointer-events-none) and ends cleanly above BottomNav (bottom-[58px]).
 */
export function LobbyTabTransition({
  tab,
  direction,
  transitionKey,
  reducedMotion,
}: LobbyTabTransitionProps) {
  const [visibleKey, setVisibleKey] = useState(0);

  useEffect(() => {
    if (reducedMotion || transitionKey === 0) {
      setVisibleKey(0);
      return;
    }
    setVisibleKey(transitionKey);
    const timer = window.setTimeout(() => {
      setVisibleKey((curr) => (curr === transitionKey ? 0 : curr));
    }, 330);
    return () => window.clearTimeout(timer);
  }, [transitionKey, reducedMotion]);

  if (reducedMotion || visibleKey === 0) return null;

  const theme = TAB_SLASH_THEME[tab];
  const isNext = direction >= 0;

  return (
    <div
      key={visibleKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 bottom-[58px] z-[26] overflow-hidden"
    >
      {/* Layer 1: Leading High-Contrast White/Black Comic Slash Blade */}
      <div
        className={`ns-slash-blade ${isNext ? 'ns-slash-blade-next' : 'ns-slash-blade-prev'}`}
        style={{ background: theme.secondary }}
      />

      {/* Layer 2: Primary Tab-Colored Halftone Diagonal Ribbon */}
      <div
        className={`ns-slash-ribbon ${isNext ? 'ns-slash-ribbon-next' : 'ns-slash-ribbon-prev'}`}
        style={{ backgroundColor: theme.primary }}
      >
        <div className="ns-slash-hazard-edge" />
      </div>

      {/* Layer 3: Brief Impact Flash Wordmark */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className={`ns-slash-wordmark ${isNext ? 'ns-slash-word-next' : 'ns-slash-word-prev'}`}
          style={{
            backgroundColor: theme.primary,
            borderColor: '#070709',
            boxShadow: `5px 5px 0 ${theme.secondary}`,
          }}
        >
          <span
            className="ns-font-comic block px-5 py-1 text-[26px] leading-none font-black tracking-[0.12em] italic uppercase"
            style={{ color: theme.textColor }}
          >
            {theme.label}
          </span>
        </div>
      </div>
    </div>
  );
}
