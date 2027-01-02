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
