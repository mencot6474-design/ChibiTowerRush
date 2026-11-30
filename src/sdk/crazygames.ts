interface CrazyGamesSettings {
  muteAudio?: boolean;
  disableChat?: boolean;
}

interface CrazyGamesGameSdk {
  loadingStart?: () => void;
  loadingStop?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happytime?: () => void;
  settings?: CrazyGamesSettings;
  addSettingsChangeListener?: (listener: (settings: CrazyGamesSettings) => void) => void;
}

interface CrazyGamesWindow extends Window {
  CrazyGames?: {
    SDK?: {
      init?: () => Promise<void>;
      game?: CrazyGamesGameSdk;
    };
  };
}

function getCgSdk() {
  if (typeof window === 'undefined') return null;
  return (window as CrazyGamesWindow).CrazyGames?.SDK ?? null;
}

export function isCrazyGamesEnv(): boolean {
  return Boolean(getCgSdk());
}

export async function cgInit(): Promise<void> {
  const sdk = getCgSdk();
  if (!sdk?.init) return;
  try {
    await Promise.race([
      sdk.init(),
      new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
    ]);
  } catch {
    // Fallback cleanly outside CrazyGames portal
  }
}

export function cgLoadingStart(): void {
  try {
    getCgSdk()?.game?.loadingStart?.();
  } catch {
    // Ignore
  }
}

export function cgLoadingStop(): void {
  try {
    getCgSdk()?.game?.loadingStop?.();
  } catch {
    // Ignore
  }
}

export function cgIsMuteAudio(): boolean {
  try {
    return Boolean(getCgSdk()?.game?.settings?.muteAudio);
  } catch {
    return false;
  }
}

export function cgOnSettingsChange(listener: (settings: { muteAudio: boolean }) => void): void {
  try {
    getCgSdk()?.game?.addSettingsChangeListener?.((s) => {
      listener({ muteAudio: Boolean(s?.muteAudio) });
    });
  } catch {
    // Ignore when SDK unavailable
  }
}

export function cgGameplayStart(): void {
  try {
    getCgSdk()?.game?.gameplayStart?.();
  } catch {
    // Ignore
  }
}

export function cgGameplayStop(): void {
  try {
    getCgSdk()?.game?.gameplayStop?.();
  } catch {
    // Ignore
  }
}

export function cgHappytime(): void {
  try {
    getCgSdk()?.game?.happytime?.();
  } catch {
    // Ignore
  }
}
