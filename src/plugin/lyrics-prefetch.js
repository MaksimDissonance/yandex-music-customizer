// Background prefetch of lyrics for playlist rows. On a playlist page it walks the visible
// track rows one by one (with a pause between requests) and warms the lyrics cache via the
// injected service, skipping rows that are already fresh or were already attempted.

import { lyricsCacheKey, hasPlayerMarkup } from './lyrics.js';

const PLAYLIST_URL_RE = /\/playlists\?playlistUuid=/;

function parseDurationSec(text) {
  const value = String(text ?? '').trim();
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(value)) return null;
  const parts = value.split(':').map(Number);
  if (parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return parts[0] * 60 + parts[1];
}

/**
 * Reads track rows from the playlist DOM. Returns `{ title, artist, durationSec }` entries:
 * title from `TRACK_TITLE`, artists from links with `artistId=` joined by `, `, duration from
 * `TRACK_DURATION` (`mm:ss` → seconds). Rows without a title are skipped and duplicates by
 * `lyricsCacheKey` are collapsed.
 */
export function readPlaylistRows(doc) {
  if (!doc?.querySelectorAll) return [];
  const rows = [];
  const seen = new Set();
  for (const row of doc.querySelectorAll('[data-test-id="TRACK_PLAYLIST"]')) {
    const title = String(row.querySelector('[data-test-id="TRACK_TITLE"]')?.textContent ?? '').trim();
    if (!title) continue;
    const artist = [...row.querySelectorAll('a[href*="artistId="]')]
      .map((link) => String(link.textContent ?? '').trim())
      .filter(Boolean)
      .join(', ');
    const durationSec = parseDurationSec(row.querySelector('[data-test-id="TRACK_DURATION"]')?.textContent);
    const entry = { title, artist, durationSec };
    const key = lyricsCacheKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(entry);
  }
  return rows;
}

function isPlaylistUrl(url) {
  return PLAYLIST_URL_RE.test(url);
}

/**
 * Creates a background prefetcher for playlist lyrics. Only active on playlist pages and only
 * when the document contains player markup (`input[aria-label="Управление таймкодом"]` or the
 * fullscreen player root); leaving the playlist (URL change) clears the attempted set,
 * re-entering starts over. `sync()` scans rows and starts the sequential loader, and DOM
 * mutations under `doc.body` schedule a debounced `sync()`. `destroy()` disconnects the
 * observer and cancels pending work.
 */
export function createLyricsPrefetcher({
  doc = globalThis.document,
  win = doc?.defaultView,
  service,
  delayMs = 400,
  debounceMs = 250,
  getUrl = () => String(doc?.location?.href || ''),
} = {}) {
  let destroyed = false;
  let observer = null;
  let debounceTimer = null;
  let waitTimer = null;
  let waitResolve = null;
  let lastUrl = null;
  let activeRun = null;
  let rerun = false;
  let exhausted = false;
  let rowSignature = null;
  const attempted = new Set();

  function readUrl() {
    try {
      return String(getUrl?.() ?? '');
    } catch {
      return '';
    }
  }

  function cancelWait() {
    if (waitTimer) {
      clearTimeout(waitTimer);
      waitTimer = null;
    }
    const resolve = waitResolve;
    waitResolve = null;
    resolve?.();
  }

  function waitDelay(ms) {
    return new Promise((resolve) => {
      waitResolve = resolve;
      waitTimer = setTimeout(() => {
        waitTimer = null;
        waitResolve = null;
        resolve();
      }, Math.max(0, Number(delayMs) || 0));
      waitTimer?.unref?.();
    });
  }

  // Detects URL changes: any change resets the attempted set and wakes the loop.
  function refreshUrl() {
    const url = readUrl();
    if (url !== lastUrl) {
      lastUrl = url;
      attempted.clear();
      exhausted = false;
      rowSignature = null;
      cancelWait();
    }
    return url;
  }

  function isFresh(row) {
    try {
      return Boolean(service?.isFresh?.(row));
    } catch {
      return false;
    }
  }

  function currentRowsState() {
    const rows = readPlaylistRows(doc);
    const signature = rows.map((row) => `${lyricsCacheKey(row)}:${row.durationSec ?? ''}`).join('\n');
    if (signature !== rowSignature) {
      rowSignature = signature;
      exhausted = false;
    }
    return rows;
  }

  function nextCandidate(rows) {
    for (const row of rows) {
      const key = lyricsCacheKey(row);
      if (attempted.has(key)) continue;
      if (isFresh(row)) continue;
      return row;
    }
    return null;
  }

  async function runLoop() {
    try {
      while (!destroyed) {
        const url = refreshUrl();
        if (!isPlaylistUrl(url) || !hasPlayerMarkup(doc)) break;
        const rows = currentRowsState();
        if (exhausted) break;
        const row = nextCandidate(rows);
        if (!row) {
          exhausted = true;
          break;
        }
        attempted.add(lyricsCacheKey(row));
        let result = null;
        try {
          result = await service?.load?.(row, { durationSec: row.durationSec });
        } catch {
          // Prefetch is best-effort.
        }
        if (destroyed) break;
        const nextUrl = refreshUrl();
        if (!isPlaylistUrl(nextUrl) || !hasPlayerMarkup(doc)) break;
        if (result?.fromCache) continue;
        await waitDelay(delayMs);
        if (destroyed) break;
      }
    } finally {
      activeRun = null;
      if (!destroyed && rerun) {
        rerun = false;
        sync();
      }
    }
  }

  function sync() {
    if (destroyed) return;
    const url = refreshUrl();
    if (!isPlaylistUrl(url) || !hasPlayerMarkup(doc)) return;
    if (activeRun) {
      rerun = true;
      return;
    }
    const rows = currentRowsState();
    if (exhausted) return;
    if (!nextCandidate(rows)) {
      exhausted = true;
      return;
    }
    activeRun = runLoop();
  }

  function scheduleSync() {
    if (destroyed || debounceTimer) return;
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      sync();
    }, Math.max(0, Number(debounceMs) || 0));
    debounceTimer?.unref?.();
  }

  try {
    const MutationObserverCtor = doc?.defaultView?.MutationObserver
      ?? win?.MutationObserver
      ?? globalThis.MutationObserver;
    if (typeof MutationObserverCtor === 'function' && doc?.body) {
      observer = new MutationObserverCtor(() => {
        if (!destroyed) scheduleSync();
      });
      observer.observe(doc.body, { childList: true, subtree: true });
    }
  } catch {
    observer = null;
  }

  sync();

  return {
    sync,
    destroy() {
      destroyed = true;
      activeRun = null;
      rerun = false;
      attempted.clear();
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      cancelWait();
      try { observer?.disconnect(); } catch { /* ignore */ }
      observer = null;
    },
  };
}
