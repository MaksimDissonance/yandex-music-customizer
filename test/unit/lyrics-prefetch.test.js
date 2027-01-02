import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv } from '../helpers/env.js';
import { readPlaylistRows, createLyricsPrefetcher } from '../../src/plugin/lyrics-prefetch.js';

function playlistHtml({ player = true } = {}) {
  const playerMarkup = player
    ? '<input type="range" aria-label="Управление таймкодом" value="0" max="200">'
    : '';
  return `<div data-test-id="TRACK_PLAYLIST">
      <span data-test-id="TRACK_TITLE">Песня один</span>
      <a href="/artist?artistId=1">Артист А</a><a href="/artist?artistId=2">Артист Б</a>
      <span data-test-id="TRACK_DURATION">02:07</span>
    </div>
    <div data-test-id="TRACK_PLAYLIST">
      <span data-test-id="TRACK_TITLE">Песня два</span>
      <a href="/artist?artistId=3">Артист В</a>
      <span data-test-id="TRACK_DURATION">03:00</span>
    </div>${playerMarkup}`;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('readPlaylistRows extracts title, artists and duration', () => {
  const { doc } = createTestEnv({ html: playlistHtml() });
  const rows = readPlaylistRows(doc);
  assert.deepEqual(rows, [
    { title: 'Песня один', artist: 'Артист А, Артист Б', durationSec: 127 },
    { title: 'Песня два', artist: 'Артист В', durationSec: 180 },
  ]);
});

test('readPlaylistRows skips rows without title and deduplicates by cache key', () => {
  const { doc } = createTestEnv({
    html: `<div data-test-id="TRACK_PLAYLIST">
        <a href="/artist?artistId=1">Артист А</a>
        <span data-test-id="TRACK_DURATION">02:07</span>
      </div>
      <div data-test-id="TRACK_PLAYLIST">
        <span data-test-id="TRACK_TITLE">Песня один</span>
        <a href="/artist?artistId=1">Артист А</a>
        <span data-test-id="TRACK_DURATION">02:07</span>
      </div>
      <div data-test-id="TRACK_PLAYLIST">
        <span data-test-id="TRACK_TITLE">Песня один</span>
        <a href="/artist?artistId=1">Артист А</a>
        <span data-test-id="TRACK_DURATION">02:09</span>
      </div>
      <div data-test-id="TRACK_PLAYLIST">
        <span data-test-id="TRACK_TITLE">Без длительности</span>
        <a href="/artist?artistId=2">Артист Б</a>
      </div>`,
  });
  assert.deepEqual(readPlaylistRows(doc), [
    { title: 'Песня один', artist: 'Артист А', durationSec: 127 },
    { title: 'Без длительности', artist: 'Артист Б', durationSec: null },
  ]);
});

test('prefetches uncached tracks sequentially and skips fresh ones', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  const calls = [];
  const service = {
    isFresh: (row) => row.title === 'Песня два',
    load: async (row, options) => {
      calls.push({ row, options });
      if (calls.length === 1) await wait(20);
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/playlists?playlistUuid=abc',
  });
  try {
    await wait(80);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], {
      row: { title: 'Песня один', artist: 'Артист А, Артист Б', durationSec: 127 },
      options: { durationSec: 127 },
    });
    pf.sync();
    await wait(30);
    assert.equal(calls.length, 1);
  } finally {
    pf.destroy();
  }
});

test('does nothing outside a playlist page', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => { calls.push(row.title); },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/collection',
  });
  try {
    await wait(30);
    pf.sync();
    await wait(30);
    assert.deepEqual(calls, []);
  } finally {
    pf.destroy();
  }
});

test('does not prefetch playlist tracks without player markup', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml({ player: false }) });
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => { calls.push(row.title); },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/playlists?playlistUuid=abc',
  });
  try {
    await wait(30);
    pf.sync();
    await wait(30);
    const extra = doc.createElement('div');
    extra.setAttribute('data-test-id', 'TRACK_PLAYLIST');
    extra.innerHTML = `<span data-test-id="TRACK_TITLE">Песня три</span>
      <a href="/artist?artistId=4">Артист Г</a>
      <span data-test-id="TRACK_DURATION">01:00</span>`;
    doc.body.append(extra);
    await wait(30);
    pf.sync();
    await wait(30);
    assert.deepEqual(calls, []);
  } finally {
    pf.destroy();
  }
});

test('stops when leaving the playlist and after destroy', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  let url = 'music-application://desktop/playlists?playlistUuid=abc';
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => {
      calls.push(row.title);
      await wait(10);
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 30,
    debounceMs: 5,
    getUrl: () => url,
  });
  try {
    await wait(5);
    url = 'music-application://desktop/collection';
    await wait(80);
    assert.deepEqual(calls, ['Песня один']);
  } finally {
    pf.destroy();
  }

  const activeCalls = [];
  const activeService = {
    isFresh: () => false,
    load: async (row) => {
      activeCalls.push(row.title);
      await wait(15);
    },
  };
  const pf2 = createLyricsPrefetcher({
    doc,
    win,
    service: activeService,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/playlists?playlistUuid=xyz',
  });
  await wait(3);
  pf2.destroy();
  const extra = doc.createElement('div');
  extra.setAttribute('data-test-id', 'TRACK_PLAYLIST');
  extra.innerHTML = `<span data-test-id="TRACK_TITLE">Песня три</span>
    <a href="/artist?artistId=4">Артист Г</a>
    <span data-test-id="TRACK_DURATION">01:00</span>`;
  doc.body.append(extra);
  await wait(60);
  assert.deepEqual(activeCalls, ['Песня один']);
});

test('loads non-fresh rows sequentially with delay between network loads', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  const events = [];
  const service = {
    isFresh: () => false,
    load: async (row) => {
      events.push({ type: 'start', title: row.title, at: Date.now() });
      await wait(10);
      events.push({ type: 'end', title: row.title, at: Date.now() });
      return { status: 'synced', fromCache: false };
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 60,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/playlists?playlistUuid=abc',
  });
  try {
    await wait(30);
    const startsEarly = events.filter((event) => event.type === 'start');
    assert.deepEqual(startsEarly.map((event) => event.title), ['Песня один']);
    await wait(140);
    const starts = events.filter((event) => event.type === 'start');
    const ends = events.filter((event) => event.type === 'end');
    assert.deepEqual(starts.map((event) => event.title), ['Песня один', 'Песня два']);
    assert.ok(starts[1].at - ends[0].at >= 45, 'delay is kept between network loads');
  } finally {
    pf.destroy();
  }
});

test('fromCache results continue without waiting for delayMs', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => {
      calls.push(row.title);
      return { status: 'synced', fromCache: true };
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 1000,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/playlists?playlistUuid=abc',
  });
  try {
    await wait(40);
    assert.deepEqual(calls, ['Песня один', 'Песня два']);
  } finally {
    pf.destroy();
  }
});

test('URL switch waits for in-flight load and does not run loads concurrently', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  let url = 'music-application://desktop/playlists?playlistUuid=one';
  let active = 0;
  let maxActive = 0;
  let releaseFirst;
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      calls.push(row.title);
      if (calls.length === 1) await gate;
      active -= 1;
      return { status: 'synced', fromCache: false };
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => url,
  });
  try {
    await wait(10);
    assert.deepEqual(calls, ['Песня один']);
    url = 'music-application://desktop/playlists?playlistUuid=two';
    pf.sync();
    pf.sync();
    await wait(20);
    assert.deepEqual(calls, ['Песня один'], 'new loop waits for the in-flight load');
    releaseFirst();
    await wait(80);
    assert.equal(maxActive, 1, 'loads never overlap');
    assert.ok(calls.length >= 2);
    assert.equal(calls[1], 'Песня один', 'URL change resets attempted rows');
  } finally {
    pf.destroy();
  }
});

test('URL change between iterations to a playlist resumes prefetch without DOM mutation', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  let url = 'music-application://desktop/playlists?playlistUuid=one';
  let releaseFirst;
  let startedResolve;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => {
      calls.push(row.title);
      if (calls.length === 1) {
        startedResolve();
        await gate;
      }
      return { status: 'synced', fromCache: false };
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => url,
  });
  try {
    await started;
    url = 'music-application://desktop/playlists?playlistUuid=two';
    releaseFirst();
    await wait(80);
    assert.deepEqual(calls.slice(0, 2), ['Песня один', 'Песня один']);
    assert.ok(calls.includes('Песня два'), 'prefetch resumes for the new playlist URL');
  } finally {
    pf.destroy();
  }
});

test('destroy disconnects the MutationObserver independently', async () => {
  const { doc, win } = createTestEnv({ html: playlistHtml() });
  const NativeObserver = win.MutationObserver;
  const instances = [];
  class SpyObserver extends NativeObserver {
    constructor(callback) {
      super(callback);
      this.disconnected = 0;
      instances.push(this);
    }

    disconnect() {
      this.disconnected += 1;
      return super.disconnect();
    }
  }
  win.MutationObserver = SpyObserver;
  const calls = [];
  const service = {
    isFresh: () => false,
    load: async (row) => {
      calls.push(row.title);
      return { status: 'synced', fromCache: true };
    },
  };
  const pf = createLyricsPrefetcher({
    doc,
    win,
    service,
    delayMs: 5,
    debounceMs: 5,
    getUrl: () => 'music-application://desktop/playlists?playlistUuid=abc',
  });
  try {
    assert.equal(instances.length, 1);
    const observer = instances[0];
    await wait(20);
    assert.equal(calls.length, 2);
    pf.destroy();
    assert.ok(observer.disconnected >= 1, 'destroy disconnects the observer');
    const extra = doc.createElement('div');
    extra.setAttribute('data-test-id', 'TRACK_PLAYLIST');
    extra.innerHTML = `<span data-test-id="TRACK_TITLE">Песня три</span>
      <a href="/artist?artistId=4">Артист Г</a>
      <span data-test-id="TRACK_DURATION">01:00</span>`;
    doc.body.append(extra);
    await wait(30);
    assert.equal(calls.length, 2, 'no prefetch after destroy');
  } finally {
    pf.destroy();
  }
});
