import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { createTestEnv } from '../helpers/env.js';

const TRACK = { key: 'ms|soda', title: 'ЯЛРС', artist: 'SODA LUV', album: '', coverBase: null, coverUrl: null, coverFallbackUrl: null };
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
  const env = createTestEnv({ html: '<input type="range" aria-label="Управление таймкодом" value="0" max="200">' });
  const fetchImpl = fetchWithLyrics();
  const app = new Customizer({ ...env.deps, readTrack: () => TRACK, fetchImpl, trackPollMs: 0 });
  await app.init();
  await waitFor(() => fetchImpl.calls.some((u) => u.includes('lrclib.net/api/search')));
  await wait(20);
  assert.ok(env.doc.getElementById('ymc-lyrics-style'));
  assert.ok(app.lyrics);
  assert.ok(fetchImpl.calls.some((u) => u.includes('lrclib.net/api/search')));
  const fakeOwn = env.doc.createElement('div');
  fakeOwn.setAttribute('data-ymc-lyrics-toggle', '');
  assert.equal(app._isOwnElement(fakeOwn), true);
  app.destroy();
  assert.equal(env.doc.getElementById('ymc-lyrics-style'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
});

test('without player markup in the page the lyrics feature does not touch the network', async () => {
  const env = createTestEnv();
  const fetchImpl = fetchWithLyrics();
  const app = new Customizer({ ...env.deps, readTrack: () => TRACK, fetchImpl, trackPollMs: 0 });
  await app.init();
  await wait(20);
  assert.equal(fetchImpl.calls.length, 0);
  app.destroy();
});
