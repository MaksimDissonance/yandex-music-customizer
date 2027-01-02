import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { createTestEnv } from '../helpers/env.js';

const TRACK = { key: 'ms|soda', title: 'ЯЛРС', artist: 'SODA LUV', album: '', coverBase: null, coverUrl: null, coverFallbackUrl: null };
const PLAYER_HTML = `<div class="FullscreenPlayerDesktop_root___x">
    <div class="FullscreenPlayerDesktopContent_root__a">
      <div class="FullscreenPlayerDesktopControls_root__b">
        <button aria-label="Воспроизведение"></button>
        <button aria-label="Контекстное меню" class="_root_size_l_1"></button>
        <button aria-label="Нравится" class="_root_size_l_1"></button>
      </div>
    </div>
    <input type="range" aria-label="Управление таймкодом" value="0" max="200">
  </div>`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(predicate, timeoutMs = 1000) {
  const started = Date.now();
  while (!predicate() && Date.now() - started < timeoutMs) await wait(5);
}
function fetchWithLyrics() {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('lrclib.net')) return { ok: true, status: 200, json: async () => [{ trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 200, syncedLyrics: '[00:05.00]Строка один\n[00:10.00]Строка два' }] };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test('init wires lyrics UI/service and destroys them; player markup required for network', async () => {
  const env = createTestEnv({ html: PLAYER_HTML });
  const fetchImpl = fetchWithLyrics();
  const app = new Customizer({ ...env.deps, readTrack: () => TRACK, fetchImpl, trackPollMs: 0 });
  await app.init();
  await waitFor(() => fetchImpl.calls.some((u) => u.includes('lrclib.net/api/search')));
  await wait(20);
  assert.ok(env.doc.getElementById('ymc-lyrics-style'));
  assert.ok(app.lyrics);
  assert.ok(app.lyricsPrefetcher);
  assert.ok(env.doc.querySelector('[data-ymc-lyrics-toggle]'), 'toggle is mounted in the fullscreen player');
  assert.ok(fetchImpl.calls.some((u) => u.includes('lrclib.net/api/search')));
  const fakeOwn = env.doc.createElement('div');
  fakeOwn.setAttribute('data-ymc-lyrics-toggle', '');
  assert.equal(app._isOwnElement(fakeOwn), true);
  app.destroy();
  assert.equal(env.doc.getElementById('ymc-lyrics-style'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
  assert.equal(app.lyrics, null);
  assert.equal(app.lyricsPrefetcher, null);
});

test('without player markup in the page the lyrics feature and prefetcher do not touch the network', async () => {
  const env = createTestEnv({
    html: `<div data-test-id="TRACK_PLAYLIST">
        <span data-test-id="TRACK_TITLE">Песня</span>
        <a href="/artist?artistId=1">Артист</a>
        <span data-test-id="TRACK_DURATION">02:00</span>
      </div>`,
  });
  env.win.history.replaceState({}, '', '/playlists?playlistUuid=abc');
  const fetchImpl = fetchWithLyrics();
  const app = new Customizer({ ...env.deps, readTrack: () => TRACK, fetchImpl, trackPollMs: 0 });
  await app.init();
  assert.equal(app.lyrics.getState().status, 'idle');
  app.lyricsPrefetcher.sync();
  await wait(120);
  assert.equal(app.lyrics.getState().status, 'idle');
  assert.equal(fetchImpl.calls.length, 0);
  app.destroy();
});
