import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv } from '../helpers/env.js';
import { saveAssetBlob, loadAssetBlob } from '../../src/plugin/background.js';
import { lyricsCacheKey, estimateTimings } from '../../src/plugin/lyrics.js';
import { createLyricsService, LYRICS_CACHE_PREFIX, NOT_FOUND_TTL_MS } from '../../src/plugin/lyrics-source.js';

const TRACK = { artist: 'SODA LUV', title: 'ЯЛРС (prod. by YG Woods, 8keey)' };
const TRACK2 = { artist: 'VILLIAN, Aarne', title: 'Демо' };
const LRC = '[00:05.00]Первая строка\n[00:10.00]Вторая строка';

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => data };
}

function makeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init, calls.length);
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

function deleteAssetsDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('ymc-assets');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

async function setup() {
  const env = createTestEnv();
  await deleteAssetsDb();
  return env;
}

test('exports cache constants', () => {
  assert.equal(LYRICS_CACHE_PREFIX, 'lyrics:v1:');
  assert.equal(NOT_FOUND_TTL_MS, 24 * 60 * 60 * 1000);
});

test('uses cached synced lyrics without network', async () => {
  const env = await setup();
  const fetchImpl = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
  ]));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const first = await service.load(TRACK, { durationSec: 130 });
  assert.equal(first.status, 'synced');
  assert.equal(first.approximate, false);
  assert.equal(first.source, 'lrclib');
  assert.equal(first.lines.length, 2);
  assert.equal(first.lines[0].timeMs, 5000);
  assert.equal(first.durationSec, 130);
  assert.equal(first.key, lyricsCacheKey(TRACK));
  assert.equal(first.fromCache, false);
  assert.equal(fetchImpl.calls.length, 1);
  assert.equal(
    fetchImpl.calls[0].url,
    'https://lrclib.net/api/search?artist_name=SODA%20LUV&track_name=%D0%AF%D0%9B%D0%A0%D0%A1%20(prod.%20by%20YG%20Woods%2C%208keey)',
  );
  assert.deepEqual(fetchImpl.calls[0].init.headers, { Accept: 'application/json' });
  assert.equal(fetchImpl.calls[0].init.credentials, 'omit');
  assert.equal(fetchImpl.calls[0].init.referrerPolicy, 'no-referrer');
  assert.ok(fetchImpl.calls[0].init.signal);

  const raw = await loadAssetBlob(LYRICS_CACHE_PREFIX + lyricsCacheKey(TRACK), env.deps.idb);
  assert.equal(typeof raw, 'string');
  const record = JSON.parse(raw);
  assert.equal(record.version, 1);
  assert.equal(record.status, 'synced');
  assert.equal(record.source, 'lrclib');
  assert.equal(record.durationSec, 130);
  assert.equal(typeof record.savedAt, 'number');
  assert.equal(record.lines.length, 2);

  const failingFetch = makeFetch(() => {
    throw new Error('network must not be used');
  });
  const secondService = createLyricsService({ fetchImpl: failingFetch, idb: env.deps.idb });
  const second = await secondService.load(TRACK, { durationSec: 130 });
  assert.equal(second.status, 'synced');
  assert.deepEqual(second.lines, first.lines);
  assert.equal(second.fromCache, true);
  assert.equal(failingFetch.calls.length, 0);

  const third = await service.load(TRACK, { durationSec: 130 });
  assert.equal(third.fromCache, true);
});

test('falls back to plain lyrics with estimated timings', async () => {
  const env = await setup();
  const fetchImpl = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: null, plainLyrics: 'a\nb' },
  ]));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'approximate');
  assert.equal(result.approximate, true);
  assert.equal(result.source, 'lrclib');
  assert.equal(result.lines.length, 2);
  assert.equal(typeof result.lines[0].timeMs, 'number');
  assert.deepEqual(result.lines, estimateTimings(['a', 'b'], 130));
  assert.equal(fetchImpl.calls.length, 1);
});

test('keeps null timings for approximate lyrics without duration', async () => {
  const env = await setup();
  const fetchImpl = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: null, plainLyrics: 'a\nb' },
  ]));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK);
  assert.equal(result.status, 'approximate');
  assert.equal(result.durationSec, null);
  assert.deepEqual(result.lines, [
    { timeMs: null, text: 'a' },
    { timeMs: null, text: 'b' },
  ]);
});

test('falls back to lyrics.ovh plain text when LRCLIB has no text', async () => {
  const env = await setup();
  const fetchImpl = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) return jsonResponse([]);
    return jsonResponse({ lyrics: 'строка 1\nстрока 2' });
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'approximate');
  assert.equal(result.approximate, true);
  assert.equal(result.source, 'lyrics.ovh');
  assert.equal(result.lines.length, 2);
  assert.equal(typeof result.lines[0].timeMs, 'number');
  assert.equal(fetchImpl.calls.length, 3);
  assert.ok(fetchImpl.calls.some((call) => call.url.startsWith('https://api.lyrics.ovh/v1/SODA%20LUV/')));
});

test('treats instrumental LRCLIB tracks as instrumental and caches it', async () => {
  const env = await setup();
  const fetchImpl = makeFetch(() => jsonResponse([
    {
      trackName: 'ЯЛРС',
      artistName: 'SODA LUV',
      duration: 130,
      instrumental: true,
      syncedLyrics: null,
      plainLyrics: null,
    },
  ]));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const first = await service.load(TRACK, { durationSec: 130 });
  assert.equal(first.status, 'instrumental');
  assert.equal(first.approximate, false);
  assert.equal(first.lines.length, 0);
  assert.equal(fetchImpl.calls.length, 1);

  const second = await service.load(TRACK, { durationSec: 130 });
  assert.equal(second.status, 'instrumental');
  assert.equal(fetchImpl.calls.length, 1);
});

test('returns notFound and caches it for 24h; force bypasses cache', async () => {
  const env = await setup();
  let now = 1_700_000_000_000;
  let ovhText = null;
  const fetchImpl = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) return jsonResponse([]);
    if (ovhText != null) return jsonResponse({ lyrics: ovhText });
    return jsonResponse({ error: 'No lyrics found' }, { ok: false, status: 404 });
  });
  const makeService = () => createLyricsService({ fetchImpl, idb: env.deps.idb, now: () => now });

  const first = await makeService().load(TRACK, { durationSec: 130 });
  assert.equal(first.status, 'notFound');
  assert.equal(first.approximate, false);
  assert.equal(first.source, null);
  assert.equal(first.lines.length, 0);
  const afterFirst = fetchImpl.calls.length;

  now += 60 * 60 * 1000;
  const cached = await makeService().load(TRACK, { durationSec: 130 });
  assert.equal(cached.status, 'notFound');
  assert.equal(fetchImpl.calls.length, afterFirst);

  now += NOT_FOUND_TTL_MS;
  const stale = await makeService().load(TRACK, { durationSec: 130 });
  assert.equal(stale.status, 'notFound');
  assert.ok(fetchImpl.calls.length > afterFirst);
  const afterStale = fetchImpl.calls.length;

  ovhText = 'строка 1\nстрока 2';
  const forced = await makeService().load(TRACK, { durationSec: 130, force: true });
  assert.equal(forced.status, 'approximate');
  assert.equal(forced.source, 'lyrics.ovh');
  assert.equal(forced.lines.length, 2);
  assert.ok(fetchImpl.calls.length > afterStale);
  const afterForce = fetchImpl.calls.length;

  const cachedAfterForce = await makeService().load(TRACK, { durationSec: 130 });
  assert.equal(cachedAfterForce.status, 'approximate');
  assert.equal(cachedAfterForce.source, 'lyrics.ovh');
  assert.equal(fetchImpl.calls.length, afterForce);
});

test('falls back to ovh when LRCLIB fails, and returns uncached error when both fail', async () => {
  const env = await setup();
  const lrclibDownFetch = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) return jsonResponse({ error: 'boom' }, { ok: false, status: 500 });
    return jsonResponse({ lyrics: 'овх 1\nовх 2' });
  });
  const fallbackService = createLyricsService({ fetchImpl: lrclibDownFetch, idb: env.deps.idb });
  const fallback = await fallbackService.load(TRACK, { durationSec: 130 });
  assert.equal(fallback.status, 'approximate');
  assert.equal(fallback.approximate, true);
  assert.equal(fallback.source, 'lyrics.ovh');
  assert.equal(fallback.lines.length, 2);

  await deleteAssetsDb();
  const brokenFetch = makeFetch(() => {
    throw new Error('offline');
  });
  const brokenService = createLyricsService({ fetchImpl: brokenFetch, idb: env.deps.idb });
  const failed = await brokenService.load(TRACK, { durationSec: 130 });
  assert.equal(failed.status, 'error');
  assert.equal(failed.approximate, false);
  assert.equal(failed.source, null);
  assert.equal(failed.lines.length, 0);
  assert.equal(brokenService.isFresh(TRACK), false);
  assert.ok(brokenFetch.calls.length >= 2);

  const workingFetch = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) {
      return jsonResponse([{ trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC }]);
    }
    return jsonResponse({ lyrics: 'не используется' });
  });
  const recoveredService = createLyricsService({ fetchImpl: workingFetch, idb: env.deps.idb });
  const recovered = await recoveredService.load(TRACK, { durationSec: 130 });
  assert.equal(recovered.status, 'synced');
  assert.equal(workingFetch.calls.length, 1);
});

test('refetches when cached entry has no duration or duration differs by more than 2s and re-times approximate locally', async () => {
  const env = await setup();
  const syncedFetch = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
  ]));
  const syncedService = createLyricsService({ fetchImpl: syncedFetch, idb: env.deps.idb });

  const first = await syncedService.load(TRACK);
  assert.equal(first.status, 'synced');
  assert.equal(first.durationSec, null);
  assert.equal(syncedFetch.calls.length, 1);

  const second = await syncedService.load(TRACK, { durationSec: 130 });
  assert.equal(second.status, 'synced');
  assert.equal(second.durationSec, 130);
  assert.equal(syncedFetch.calls.length, 2);

  const third = await syncedService.load(TRACK, { durationSec: 131 });
  assert.equal(third.status, 'synced');
  assert.equal(syncedFetch.calls.length, 2);
  assert.deepEqual(third.lines, second.lines);

  await deleteAssetsDb();
  const plainFetch = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: null, plainLyrics: 'a\nb' },
  ]));
  const plainService = createLyricsService({ fetchImpl: plainFetch, idb: env.deps.idb });

  const at130 = await plainService.load(TRACK, { durationSec: 130 });
  assert.equal(at130.status, 'approximate');
  assert.equal(plainFetch.calls.length, 1);

  const at131 = await plainService.load(TRACK, { durationSec: 131 });
  assert.equal(at131.status, 'approximate');
  assert.equal(plainFetch.calls.length, 1);
  assert.equal(at131.durationSec, 131);
  assert.deepEqual(at131.lines, estimateTimings(['a', 'b'], 131));
  assert.notDeepEqual(at131.lines, at130.lines);

  const at140 = await plainService.load(TRACK, { durationSec: 140 });
  assert.equal(at140.status, 'approximate');
  assert.equal(plainFetch.calls.length, 2);
});

test('deduplicates concurrent loads of the same track', async () => {
  const env = await setup();
  let release;
  let startedResolve;
  const started = new Promise((resolve) => {
    startedResolve = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const fetchImpl = makeFetch(async () => {
    startedResolve();
    await gate;
    return jsonResponse([
      { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
    ]);
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const p1 = service.load(TRACK, { durationSec: 130 });
  const p2 = service.load(TRACK, { durationSec: 130 });
  assert.equal(p1, p2);
  await started;
  assert.equal(fetchImpl.calls.length, 1);

  release();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.status, 'synced');
  assert.equal(r2.status, 'synced');
  assert.deepEqual(r1.lines, r2.lines);
  assert.equal(fetchImpl.calls.length, 1);
});

test('retries main artist for lyrics.ovh when full artist string 404', async () => {
  const env = await setup();
  const fetchImpl = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) return jsonResponse([]);
    if (url.includes('/VILLIAN%2C%20Aarne/')) {
      return jsonResponse({ error: 'No lyrics found' }, { ok: false, status: 404 });
    }
    if (url.includes('/VILLIAN/')) return jsonResponse({ lyrics: 'строка 1\nстрока 2' });
    throw new Error(`unexpected url: ${url}`);
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK2, { durationSec: 60 });
  assert.equal(result.status, 'approximate');
  assert.equal(result.source, 'lyrics.ovh');
  assert.equal(result.lines.length, 2);
  const ovhCalls = fetchImpl.calls.filter((call) => call.url.startsWith('https://api.lyrics.ovh/'));
  assert.equal(ovhCalls.length, 2);
  assert.ok(ovhCalls[0].url.includes('/VILLIAN%2C%20Aarne/'));
  assert.ok(ovhCalls[1].url.includes('/VILLIAN/'));
});

test('isFresh and prefetch skip fresh entries and respect negative-cache TTL', async () => {
  const env = await setup();
  let now = 1_700_000_000_000;
  const fetchImpl = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) return jsonResponse([]);
    return jsonResponse({ error: 'No lyrics found' }, { ok: false, status: 404 });
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb, now: () => now });

  assert.equal(service.isFresh(TRACK), false);
  await service.prefetch(TRACK, { durationSec: 130 });
  const callsAfterPrefetch = fetchImpl.calls.length;
  assert.ok(callsAfterPrefetch > 0);
  assert.equal(service.isFresh(TRACK), true);

  await service.prefetch(TRACK, { durationSec: 130 });
  assert.equal(fetchImpl.calls.length, callsAfterPrefetch);

  now += NOT_FOUND_TTL_MS;
  assert.equal(service.isFresh(TRACK), false);
});

test('ignores corrupt cached entries and refetches', async () => {
  const env = await setup();
  await saveAssetBlob(LYRICS_CACHE_PREFIX + lyricsCacheKey(TRACK), '{not json', env.deps.idb);
  const fetchImpl = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
  ]));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'synced');
  assert.equal(fetchImpl.calls.length, 1);
});

test('times out stalled requests and returns an uncached error', async () => {
  const env = await setup();
  const fetchImpl = makeFetch((url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  }));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb, timeoutMs: 25 });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'error');
  assert.equal(service.isFresh(TRACK), false);
  assert.ok(fetchImpl.calls.length >= 2);
});

test('propagates parent abort without caching and clears the in-flight entry', async () => {
  const env = await setup();
  const controller = new AbortController();
  let mode = 'hang';
  const fetchImpl = makeFetch((url, init) => {
    if (mode === 'ok') {
      return jsonResponse([
        { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
      ]);
    }
    return new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const pending = service.load(TRACK, { durationSec: 130, signal: controller.signal });
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending);
  assert.equal(service.isFresh(TRACK), false);

  mode = 'ok';
  const recovered = await service.load(TRACK, { durationSec: 130 });
  assert.equal(recovered.status, 'synced');
});

test('falls back to plainLyrics when syncedLyrics has timestamps but no text', async () => {
  const env = await setup();
  const fetchImpl = makeFetch(() => jsonResponse([
    { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: '[00:00.00]', plainLyrics: 'a\nb' },
  ]));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'approximate');
  assert.equal(result.approximate, true);
  assert.equal(result.source, 'lrclib');
  assert.deepEqual(result.lines, estimateTimings(['a', 'b'], 130));
  assert.equal(fetchImpl.calls.length, 1);
});

test('treats malformed 2xx JSON as error instead of authoritative empty', async () => {
  const env = await setup();
  const fetchImpl = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) {
      return { ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } };
    }
    return jsonResponse({ error: 'No lyrics found' }, { ok: false, status: 404 });
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'error');
  assert.equal(result.approximate, false);
  assert.equal(result.lines.length, 0);
  assert.equal(result.fromCache, false);
  assert.equal(service.isFresh(TRACK), false);

  const ovhMalformed = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) return jsonResponse([]);
    return { ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } };
  });
  const service2 = createLyricsService({ fetchImpl: ovhMalformed, idb: env.deps.idb });
  const result2 = await service2.load(TRACK, { durationSec: 130 });
  assert.equal(result2.status, 'error');
  assert.equal(service2.isFresh(TRACK), false);
});

test('LRCLIB 404 and lyrics.ovh 404 produce cached notFound', async () => {
  const env = await setup();
  let now = 1_700_000_000_000;
  const fetchImpl = makeFetch((url) => {
    if (url.startsWith('https://lrclib.net/')) {
      return jsonResponse({ error: 'No lyrics found' }, { ok: false, status: 404 });
    }
    return jsonResponse({ error: 'No lyrics found' }, { ok: false, status: 404 });
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb, now: () => now });

  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'notFound');
  assert.equal(result.lines.length, 0);
  assert.equal(service.isFresh(TRACK), true);
  const callsAfter = fetchImpl.calls.length;

  const cached = await service.load(TRACK, { durationSec: 130 });
  assert.equal(cached.status, 'notFound');
  assert.equal(cached.fromCache, true);
  assert.equal(fetchImpl.calls.length, callsAfter);

  now += NOT_FOUND_TTL_MS;
  assert.equal(service.isFresh(TRACK), false);
});

test('forced load supersedes an older in-flight request without older write overwriting cache', async () => {
  const env = await setup();
  let releaseFirst;
  let firstStartedResolve;
  const firstStarted = new Promise((resolve) => { firstStartedResolve = resolve; });
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  const fetchImpl = makeFetch(async () => {
    if (fetchImpl.calls.length === 1) {
      firstStartedResolve();
      await gate;
      return jsonResponse([
        { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: null, plainLyrics: 'old\nold2' },
      ]);
    }
    return jsonResponse([
      { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
    ]);
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const p1 = service.load(TRACK, { durationSec: 130 });
  await firstStarted;
  const p2 = service.load(TRACK, { durationSec: 130, force: true });
  assert.notEqual(p2, p1);
  const r2 = await p2;
  assert.equal(r2.status, 'synced');
  assert.equal(r2.fromCache, false);

  releaseFirst();
  const r1 = await p1;
  assert.equal(r1.status, 'approximate');
  assert.equal(fetchImpl.calls.length, 2);

  const raw = await loadAssetBlob(LYRICS_CACHE_PREFIX + lyricsCacheKey(TRACK), env.deps.idb);
  const record = JSON.parse(raw);
  assert.equal(record.status, 'synced');

  const cached = await service.load(TRACK, { durationSec: 130 });
  assert.equal(cached.status, 'synced');
  assert.equal(cached.fromCache, true);
  assert.deepEqual(cached.lines, r2.lines);
  assert.equal(fetchImpl.calls.length, 2);
});

test('non-force load with duration differing by more than 2s starts its own request', async () => {
  const env = await setup();
  let releaseFirst;
  let firstStartedResolve;
  const firstStarted = new Promise((resolve) => { firstStartedResolve = resolve; });
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  const fetchImpl = makeFetch(async () => {
    if (fetchImpl.calls.length === 1) {
      firstStartedResolve();
      await gate;
      return jsonResponse([
        { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: null, plainLyrics: 'a\nb' },
      ]);
    }
    return jsonResponse([
      { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC },
    ]);
  });
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const p1 = service.load(TRACK, { durationSec: 130 });
  const joined = service.load(TRACK, { durationSec: 132 });
  assert.equal(joined, p1, 'duration within 2s joins the in-flight request');
  await firstStarted;
  const p2 = service.load(TRACK, { durationSec: 140 });
  assert.notEqual(p2, p1, 'duration differing by more than 2s starts a new request');
  const r2 = await p2;
  assert.equal(r2.status, 'synced');
  assert.equal(fetchImpl.calls.length, 2);

  releaseFirst();
  await p1;
  assert.equal(fetchImpl.calls.length, 2);
});

test('fetchImpl null yields uncached error without throwing', async () => {
  const env = await setup();
  const service = createLyricsService({ fetchImpl: null, idb: env.deps.idb });
  const result = await service.load(TRACK, { durationSec: 130 });
  assert.equal(result.status, 'error');
  assert.equal(result.approximate, false);
  assert.equal(result.lines.length, 0);
  assert.equal(result.fromCache, false);
  assert.equal(service.isFresh(TRACK), false);
});

test('isFresh is positive for cached synced and approximate lyrics', async () => {
  const env = await setup();
  let mode = 'synced';
  const fetchImpl = makeFetch(() => (mode === 'synced'
    ? jsonResponse([{ trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC }])
    : jsonResponse([{ trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: null, plainLyrics: 'a\nb' }])));
  const service = createLyricsService({ fetchImpl, idb: env.deps.idb });

  const synced = await service.load(TRACK, { durationSec: 130 });
  assert.equal(synced.status, 'synced');
  assert.equal(service.isFresh(TRACK), true);

  await deleteAssetsDb();
  mode = 'plain';
  const plainService = createLyricsService({ fetchImpl, idb: env.deps.idb });
  const approx = await plainService.load(TRACK, { durationSec: 130 });
  assert.equal(approx.status, 'approximate');
  assert.equal(plainService.isFresh(TRACK), true);
});

test('prefetch swallows a rejected load', async () => {
  const env = await setup();
  await saveAssetBlob(
    LYRICS_CACHE_PREFIX + lyricsCacheKey(TRACK),
    JSON.stringify({
      version: 1,
      status: 'synced',
      source: 'lrclib',
      durationSec: 130,
      savedAt: 1_700_000_000_000,
      lines: [{ timeMs: 5000, text: 'a' }],
    }),
    env.deps.idb,
  );
  let calls = 0;
  const service = createLyricsService({
    fetchImpl: null,
    idb: env.deps.idb,
    now: () => {
      calls += 1;
      if (calls === 2) throw new Error('now failed');
      return 1_700_000_000_000;
    },
  });

  await assert.doesNotReject(service.prefetch(TRACK, { durationSec: 130 }));
  assert.equal(calls, 2);
});
