/**
 * Polite background image prewarmer & decoded bitmap cache.
 *
 * Eliminates web-like progressive image pop-in when switching Lobby tabs or Tower floors:
 * - Decodes images off the critical boot path via HTMLImageElement.decode()
 * - Retains decoded Image instances in a bounded LRU Map so Chromium/WebKit keeps
 *   bitmaps hot in memory across React tab unmounts/remounts
 * - Throttles concurrency so 60fps PixiJS rendering & user input never hitch
 */
class AssetPrewarmer {
  private readonly maxEntries = 900;
  private readonly maxVideoEntries = 6;
  private readonly concurrency = 4;
  private readonly decodedCache = new Map<string, HTMLImageElement>();
  private readonly videoBlobCache = new Map<string, string>();
  private readonly videoPromises = new Map<string, Promise<string>>();
  private readonly queuedSet = new Set<string>();
  private readonly inFlight = new Set<string>();
  private readonly queue: string[] = [];
  private activeCount = 0;

  getCachedVideoUrl(url: string): string | undefined {
    return this.videoBlobCache.get(url);
  }

  /**
   * Fetches and caches a small cutscene MP4 into a RAM Blob ObjectURL so playback starts
   * directly on Frame 0 with zero network streaming hiccups or black/broken initial frames.
   */
  preloadVideoUrl(url: string, timeoutMs = 6000): Promise<string> {
    if (!url) return Promise.resolve(url);
    const cached = this.videoBlobCache.get(url);
    if (cached) return Promise.resolve(cached);
    const inflight = this.videoPromises.get(url);
    if (inflight) return inflight;
    if (
      typeof fetch !== 'function' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      return Promise.resolve(url);
    }

    const promise = new Promise<string>((resolve) => {
      let settled = false;
      const done = (outUrl: string) => {
        if (settled) return;
        settled = true;
        if (typeof window !== 'undefined') window.clearTimeout(timer);
        resolve(outUrl);
      };

      const timer =
        typeof window !== 'undefined' ? window.setTimeout(() => done(url), timeoutMs) : 0;

      fetch(url, { credentials: 'same-origin' })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.blob();
        })
        .then((blob) => {
          if (blob.size <= 0) {
            done(url);
            return;
          }
          const objectUrl = URL.createObjectURL(blob);
          this.videoBlobCache.delete(url);
          this.videoBlobCache.set(url, objectUrl);
          while (this.videoBlobCache.size > this.maxVideoEntries) {
            const oldestKey = this.videoBlobCache.keys().next().value;
            if (!oldestKey) break;
            const oldestObj = this.videoBlobCache.get(oldestKey);
            this.videoBlobCache.delete(oldestKey);
            if (oldestObj && typeof URL.revokeObjectURL === 'function') {
              URL.revokeObjectURL(oldestObj);
            }
          }
          done(objectUrl);
        })
        .catch(() => {
          this.videoPromises.delete(url);
          done(url);
        });
    });

    this.videoPromises.set(url, promise);
    return promise;
  }

  isReady(url: string): boolean {
    return this.decodedCache.has(url);
  }

  areAllReady(urls: readonly string[]): boolean {
    for (let i = 0; i < urls.length; i += 1) {
      const url = urls[i];
      if (url && !this.decodedCache.has(url)) return false;
    }
    return true;
  }

  /**
   * Decodes a critical list of visible initial-screen images and resolves once
   * all are cached or `timeoutMs` elapses so players never see pop-in on boot.
   */
  preloadAndWait(
    urls: readonly string[],
    onProgress?: (loaded: number, total: number) => void,
    timeoutMs = 4500,
  ): Promise<void> {
    if (typeof Image === 'undefined') {
      onProgress?.(1, 1);
      return Promise.resolve();
    }

    const pending: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < urls.length; i += 1) {
      const url = urls[i];
      if (!url || seen.has(url) || this.decodedCache.has(url)) continue;
      seen.add(url);
      pending.push(url);
    }

    const total = pending.length;
    if (total === 0) {
      onProgress?.(1, 1);
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      let settled = false;
      let done = 0;
      let cursor = 0;
      let active = 0;
      let lastReportedPct = -1;
      const maxConcurrent = 6;
      const perItemTimeoutMs = Math.min(1400, Math.max(400, Math.floor(timeoutMs * 0.55)));

      const complete = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };

      const timer = window.setTimeout(() => complete(), timeoutMs);

      const pumpNext = () => {
        if (settled) return;
        while (active < maxConcurrent && cursor < total) {
          const url = pending[cursor++];
          active += 1;
          const img = new Image();
          img.decoding = 'async';
          let itemDone = false;

          const finishOne = (ok: boolean) => {
            if (itemDone || settled) return;
            itemDone = true;
            window.clearTimeout(itemTimer);
            img.onload = null;
            img.onerror = null;
            active = Math.max(0, active - 1);
            if (ok) {
              this.touchCache(url, img);
            }
            done += 1;
            const pct = Math.floor((done / total) * 100);
            if (pct !== lastReportedPct || done >= total) {
              lastReportedPct = pct;
              onProgress?.(done, total);
            }
            if (done >= total) {
              complete();
            } else {
              pumpNext();
            }
          };

          const itemTimer = window.setTimeout(() => finishOne(false), perItemTimeoutMs);

          img.onload = () => {
            if (typeof img.decode === 'function') {
              const decodeCap = window.setTimeout(() => finishOne(true), 450);
              void img
                .decode()
                .then(() => {
                  window.clearTimeout(decodeCap);
                  finishOne(true);
                })
                .catch(() => {
                  window.clearTimeout(decodeCap);
                  finishOne(true);
                });
            } else {
              finishOne(true);
            }
          };
          img.onerror = () => finishOne(false);
          img.src = url;
        }
      };

      pumpNext();
    });
  }

  enqueue(urls: readonly string[], highPriority = false): void {
    if (typeof Image === 'undefined') return;
    let added = false;
    for (let i = 0; i < urls.length; i += 1) {
      const url = urls[i];
      if (!url || this.decodedCache.has(url) || this.inFlight.has(url) || this.queuedSet.has(url)) {
        continue;
      }
      this.queuedSet.add(url);
      if (highPriority) {
        this.queue.unshift(url);
      } else {
        this.queue.push(url);
      }
      added = true;
    }
    if (added) {
      this.pump();
    }
  }

  private touchCache(url: string, img: HTMLImageElement): void {
    this.decodedCache.delete(url);
    this.decodedCache.set(url, img);
    while (this.decodedCache.size > this.maxEntries) {
      const oldestKey = this.decodedCache.keys().next().value;
      if (!oldestKey) break;
      this.decodedCache.delete(oldestKey);
    }
  }

  private pump(): void {
    while (this.activeCount < this.concurrency && this.queue.length > 0) {
      const url = this.queue.shift();
      if (!url) break;
      this.queuedSet.delete(url);
      if (this.decodedCache.has(url) || this.inFlight.has(url)) continue;

      this.inFlight.add(url);
      this.activeCount += 1;

      const img = new Image();
      img.decoding = 'async';

      const finish = (ok: boolean) => {
        this.inFlight.delete(url);
        this.activeCount = Math.max(0, this.activeCount - 1);
        if (ok) {
          this.touchCache(url, img);
        }
        if (this.queue.length > 0) {
          window.setTimeout(() => this.pump(), 0);
        }
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          void img
            .decode()
            .then(() => finish(true))
            .catch(() => finish(true));
        } else {
          finish(true);
        }
      };
      img.onerror = () => finish(false);
      img.src = url;
    }
  }

  clear(): void {
    this.queue.length = 0;
    this.queuedSet.clear();
    this.decodedCache.clear();
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const objUrl of this.videoBlobCache.values()) {
        URL.revokeObjectURL(objUrl);
      }
    }
    this.videoBlobCache.clear();
    this.videoPromises.clear();
  }
}

export const assetPrewarmer = new AssetPrewarmer();
