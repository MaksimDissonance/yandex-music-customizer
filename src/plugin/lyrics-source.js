import {
  lyricsCacheKey,
  parseLrc,
  parsePlainLyrics,
  estimateTimings,
  rankCandidates,
} from './lyrics.js';
import { saveAssetBlob, loadAssetBlob } from './background.js';

export const LYRICS_CACHE_PREFIX = 'lyrics:v1:';
export const NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000;

const DEFAULT_TIMEOUT_MS = 8000;
const NOT_FOUND_HTTP_STATUS = 404;
const VALID_STATUSES = new Set(['synced', 'approximate', 'notFound', 'instrumental']);
const ARTIST_SEPARATOR_RE = /[,&]|feat\.?|ft\.?/i;

function abortError(reason) {
  const error = new Error('Lyrics request aborted');
  error.name = 'AbortError';
  if (reason !== undefined) error.cause = reason;
  return error;
}

function isValidCacheEntry(entry) {
  return Boolean(
    entry
    && typeof entry === 'object'
    && !Array.isArray(entry)
    && entry.version === 1
    && VALID_STATUSES.has(entry.status),
  );
}

function materialize(entry, key, durationSec, fromCache = false) {
  const effectiveDuration = durationSec ?? entry.durationSec ?? null;
  const status = entry.status;
  let lines = [];
  if (status === 'synced') {
    lines = Array.isArray(entry.lines) ? entry.lines : [];
  } else if (status === 'approximate') {
    lines = estimateTimings(Array.isArray(entry.plainLines) ? entry.plainLines : [], effectiveDuration);
  }
  return {
    status,
    key,
    source: entry.source ?? null,
    approximate: status === 'approximate',
    lines,
    durationSec: effectiveDuration,
    fromCache,
  };
}

function isEntryUsable(entry, durationSec, nowMs) {
  if (!entry) return false;
  if (entry.status === 'notFound') {
    return typeof entry.savedAt === 'number' && nowMs - entry.savedAt < NOT_FOUND_TTL_MS;
  }
  if (entry.status === 'instrumental') return true;
  if (entry.status === 'synced' || entry.status === 'approximate') {
    if (durationSec != null && (entry.durationSec == null || Math.abs(entry.durationSec - durationSec) > 2)) {
      return false;
    }
    return true;
  }
  return false;
}

export function createLyricsService({ fetchImpl, idb, now, timeoutMs } = {}) {
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : null;
  const storage = idb;
  const nowFn = typeof now === 'function' ? now : Date.now;
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
  const memory = new Map();
  const inFlight = new Map();

  async function requestJson(url, signal) {
    if (!doFetch) throw new Error('Сеть недоступна');
    if (signal?.aborted) throw abortError(signal.reason);
    const controller = new AbortController();
    let timer = null;
    let onAbort = null;
    const parentAbort = new Promise((_, reject) => {
      if (!signal) return;
      onAbort = () => {
        controller.abort(signal.reason);
        reject(abortError(signal.reason));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Lyrics request timed out'));
      }, requestTimeoutMs);
    });
    const operation = (async () => {
      const response = await doFetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!response || !response.ok) {
        return { ok: false, status: response?.status ?? 0 };
      }
      let data = null;
      let parseError = false;
      try {
        data = await response.json();
      } catch {
        data = null;
        parseError = true;
      }
      return { ok: true, data, parseError };
    })();
    try {
      return await Promise.race([operation, parentAbort, timeout]);
    } finally {
      clearTimeout(timer);
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    }
  }

  async function requestLrclibSearch(url, signal, state) {
    let response;
    try {
      response = await requestJson(url, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      state.hadError = true;
      return null;
    }
    if (!response.ok) {
      if (response.status === NOT_FOUND_HTTP_STATUS) return [];
      state.hadError = true;
      return null;
    }
    if (response.parseError) {
      state.hadError = true;
      return null;
    }
    return Array.isArray(response.data) ? response.data : [];
  }

  async function fetchLrclib(track, durationSec, signal, state) {
    const artist = String(track?.artist ?? '');
    const title = String(track?.title ?? '');
    const byFields = `https://lrclib.net/api/search?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`;
    let candidates = await requestLrclibSearch(byFields, signal, state);
    if (candidates !== null && candidates.length === 0) {
      const byQuery = `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`)}`;
      candidates = await requestLrclibSearch(byQuery, signal, state);
    }
    if (!candidates || candidates.length === 0) return null;
    const ranked = rankCandidates(candidates, track, durationSec);
    for (const candidate of ranked) {
      if (!candidate || candidate.instrumental === true) continue;
      const syncedLyrics = typeof candidate.syncedLyrics === 'string' ? candidate.syncedLyrics : '';
      if (!syncedLyrics.trim()) continue;
      const parsed = parseLrc(syncedLyrics);
      if (parsed.synced === true && parsed.lines.length > 0) {
        return { status: 'synced', source: 'lrclib', lines: parsed.lines };
      }
    }
    for (const candidate of ranked) {
      if (!candidate || candidate.instrumental === true) continue;
      const plainLyrics = typeof candidate.plainLyrics === 'string' ? candidate.plainLyrics : '';
      if (!plainLyrics.trim()) continue;
      const plainLines = parsePlainLyrics(plainLyrics);
      if (!plainLines.length) continue;
      return { status: 'approximate', source: 'lrclib', plainLines };
    }
    if (ranked.some((candidate) => candidate?.instrumental === true)) {
      return { status: 'instrumental', source: 'lrclib', lines: [] };
    }
    return null;
  }

  async function fetchOvh(track, signal, state) {
    const artist = String(track?.artist ?? '');
    const title = String(track?.title ?? '');
    const requestArtist = (artistName) => requestJson(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artistName)}/${encodeURIComponent(title)}`,
      signal,
    );
    let response;
    try {
      response = await requestArtist(artist);
    } catch (error) {
      if (signal?.aborted) throw error;
      state.hadError = true;
      return null;
    }
    if (!response.ok) {
      if (response.status !== NOT_FOUND_HTTP_STATUS) state.hadError = true;
      if (!ARTIST_SEPARATOR_RE.test(artist)) return null;
      const primaryArtist = artist.split(ARTIST_SEPARATOR_RE)[0].trim();
      if (!primaryArtist || primaryArtist === artist) return null;
      try {
        response = await requestArtist(primaryArtist);
      } catch (error) {
        if (signal?.aborted) throw error;
        state.hadError = true;
        return null;
      }
      if (!response.ok) {
        if (response.status !== NOT_FOUND_HTTP_STATUS) state.hadError = true;
        return null;
      }
    }
    if (response.parseError) {
      state.hadError = true;
      return null;
    }
    const lyrics = typeof response.data?.lyrics === 'string' ? response.data.lyrics : '';
    if (!lyrics.trim()) return null;
    const plainLines = parsePlainLyrics(lyrics);
    if (!plainLines.length) return null;
    return { status: 'approximate', source: 'lyrics.ovh', plainLines };
  }

  async function performFetch(track, durationSec, signal) {
    const state = { hadError: false };
    const fromLrclib = await fetchLrclib(track, durationSec, signal, state);
    if (fromLrclib) return fromLrclib;
    const fromOvh = await fetchOvh(track, signal, state);
    if (fromOvh) return fromOvh;
    if (state.hadError) return { status: 'error', source: null, lines: [] };
    return { status: 'notFound', source: null, lines: [] };
  }

  function createEntry(raw, durationSec) {
    const entry = {
      version: 1,
      status: raw.status,
      source: raw.source ?? null,
      durationSec: durationSec ?? null,
      savedAt: nowFn(),
    };
    if (raw.status === 'synced') entry.lines = raw.lines ?? [];
    if (raw.status === 'approximate') entry.plainLines = raw.plainLines ?? [];
    return entry;
  }

  async function readCache(key) {
    if (memory.has(key)) return memory.get(key);
    let raw;
    try {
      raw = await loadAssetBlob(LYRICS_CACHE_PREFIX + key, storage);
    } catch {
      return null;
    }
    if (raw == null) return null;
    let parsed = null;
    try {
      let text = null;
      if (typeof raw === 'string') text = raw;
      else if (raw && typeof raw.text === 'function') text = await raw.text();
      if (typeof text === 'string') parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    if (!isValidCacheEntry(parsed)) return null;
    if (memory.has(key)) return memory.get(key);
    memory.set(key, parsed);
    return parsed;
  }

  async function writeCache(key, entry) {
    memory.set(key, entry);
    try {
      await saveAssetBlob(LYRICS_CACHE_PREFIX + key, JSON.stringify(entry), storage);
    } catch {
      // Cache persistence is best-effort; memory still serves this session.
    }
  }

  async function fetchAndStore(track, key, durationSec, signal, id) {
    let raw;
    try {
      raw = await performFetch(track, durationSec, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      raw = { status: 'error', source: null, lines: [] };
    }
    if (raw.status === 'error') {
      return {
        status: 'error',
        key,
        source: null,
        approximate: false,
        lines: [],
        durationSec: durationSec ?? null,
        fromCache: false,
      };
    }
    const entry = createEntry(raw, durationSec);
    if (latest.get(key) === id) await writeCache(key, entry);
    return materialize(entry, key, durationSec, false);
  }

  let requestSeq = 0;
  const latest = new Map();

  function canJoin(entry, durationSec) {
    if (entry.durationSec == null || durationSec == null) return true;
    return Math.abs(entry.durationSec - durationSec) <= 2;
  }

  function startRequest(track, key, durationSec, signal, force = false) {
    const id = (requestSeq += 1);
    latest.set(key, id);
    const promise = (async () => {
      if (!force) {
        const entry = await readCache(key);
        if (isEntryUsable(entry, durationSec, nowFn())) {
          return materialize(entry, key, durationSec, true);
        }
      }
      return fetchAndStore(track, key, durationSec, signal, id);
    })().finally(() => {
      const current = inFlight.get(key);
      if (current && current.id === id) inFlight.delete(key);
    });
    inFlight.set(key, { promise, durationSec, id });
    return promise;
  }

  function load(track, { durationSec = null, force = false, signal = null } = {}) {
    const key = lyricsCacheKey(track);
    if (force) {
      inFlight.delete(key);
      return startRequest(track, key, durationSec, signal, true);
    }
    const existing = inFlight.get(key);
    if (existing && canJoin(existing, durationSec)) return existing.promise;
    return startRequest(track, key, durationSec, signal);
  }

  function isFresh(track, nowMs = nowFn()) {
    const key = lyricsCacheKey(track);
    const entry = memory.get(key);
    if (!entry || entry.status === 'error') return false;
    return isEntryUsable(entry, null, nowMs);
  }

  async function prefetch(track, { durationSec = null } = {}) {
    if (isFresh(track)) return;
    try {
      await load(track, { durationSec });
    } catch {
      // Prefetch is best-effort.
    }
  }

  return { load, prefetch, isFresh };
}
