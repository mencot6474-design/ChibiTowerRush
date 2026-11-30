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
  private readonly maxEntries = 380;
  private readonly concurrency = 4;
  private readonly decodedCache = new Map<string, HTMLImageElement>();
  private readonly queuedSet = new Set<string>();
  private readonly inFlight = new Set<string>();
  private readonly queue: string[] = [];
  private activeCount = 0;

  isReady(url: string): boolean {
    return this.decodedCache.has(url);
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
  }
}

export const assetPrewarmer = new AssetPrewarmer();
