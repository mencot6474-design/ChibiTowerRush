import { Component, type ErrorInfo, type ReactNode } from 'react';
import { META_BACKUP_STORAGE_KEY, META_SAVE_VERSION, META_STORAGE_KEY } from '../../game/MetaEngine';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  exportStatus: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    exportStatus: null,
  };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const msg = error instanceof Error ? error.message : String(error || 'Unexpected UI error');
    return {
      hasError: true,
      errorMessage: msg.slice(0, 180),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, info.componentStack);
    }
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleExportSave = (): void => {
    try {
      const raw =
        window.localStorage.getItem(META_STORAGE_KEY) ??
        window.localStorage.getItem(META_BACKUP_STORAGE_KEY);
      if (!raw) {
        this.setState({ exportStatus: 'No local save found yet.' });
        return;
      }
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chibi-tower-rush-recovery-v${META_SAVE_VERSION}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.setState({ exportStatus: 'Save backup downloaded.' });
    } catch {
      this.setState({ exportStatus: 'Unable to export save from storage.' });
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="pointer-events-auto flex h-full w-full flex-col items-center justify-center bg-[#080a0e]/95 px-5 text-center text-white"
      >
        <div className="w-full max-w-[330px] border-2 border-[#ff1e5a] bg-[#0e121c] p-4 shadow-[5px_5px_0_#000]">
          <div className="ns-font-comic text-[15px] tracking-wider text-[#f3e600] italic uppercase">
            SIGNAL INTERRUPTED
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
            An unexpected display error occurred. Your save data is safe in local storage.
          </p>
          {this.state.errorMessage && (
            <div className="ctr-font-mono mt-2.5 break-words border border-white/15 bg-black/50 px-2.5 py-2 text-[9.5px] text-rose-300">
              {this.state.errorMessage}
            </div>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="ns-font-comic h-10 w-full border-2 border-[#070709] bg-[#f3e600] text-[12px] font-black tracking-wider text-[#070709] uppercase shadow-[3px_3px_0_#ff1e5a] transition hover:brightness-110 active:scale-95"
            >
              RELOAD GAME
            </button>
            <button
              type="button"
              onClick={this.handleExportSave}
              className="ctr-font-mono h-9 w-full border border-[#00e5ff]/60 bg-[#111927] text-[10px] font-bold tracking-wider text-[#00e5ff] uppercase transition hover:border-[#00e5ff] active:scale-95"
            >
              EXPORT SAVE BACKUP
            </button>
          </div>
          {this.state.exportStatus && (
            <div className="mt-2 text-[9.5px] text-emerald-300">{this.state.exportStatus}</div>
          )}
        </div>
      </div>
    );
  }
}
