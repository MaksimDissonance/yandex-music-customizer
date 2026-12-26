import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import {
  deleteAssetBlob,
  deleteBackgroundBlob,
  loadAssetBlob,
  loadBackgroundBlob,
  trackAssetKey,
} from '../../src/plugin/background.js';
import { createTestEnv, makeFile, pressKey, shadowOf } from '../helpers/env.js';

function makeTrack(n) {
  const base = `https://avatars.yandex.net/get-music-content/15042045/cover${n}.a.${n}-3`;
  return {
    key: `ms|track${n}`,
    title: `Песня ${n}`,
    artist: `Артист ${n}`,
    album: `Альбом ${n}`,
    coverBase: base,
    coverFallbackUrl: `${base}/400x400`,
    coverUrl: `${base}/1000x1000`,
    trackId: null,
  };
}

const TRACK_A = makeTrack(1);
const TRACK_B = makeTrack(2);
const TRACK_C = makeTrack(3);

async function cleanStorage(keys) {
  await deleteBackgroundBlob();
  for (const key of keys) await deleteAssetBlob(trackAssetKey(key));
}

function makeFetch({ failFor = null } = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (failFor && url.includes(failFor)) throw new Error('network down');
    return {
      ok: true,
      blob: async () => new Blob([`cover:${url}`], { type: 'image/webp' }),
    };
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

async function setup({ cleanKeys = [TRACK_A.key, TRACK_B.key, TRACK_C.key, 'other'], storage = undefined, env = null, current = TRACK_A, fetchImpl = makeFetch() } = {}) {
  await cleanStorage(cleanKeys.map((key) => (key.startsWith('ms|') ? key : `ms|${key}`)));
  const baseEnv = env ?? createTestEnv({ storage });
  const state = { current };
  const app = new Customizer({
    ...baseEnv.deps,
    readTrack: () => state.current,
    fetchImpl,
    trackPollMs: 0,
  });
  await app.init();
  await app.syncTrack();
  return { env: baseEnv, state, app, fetchImpl };
}

const bgCss = (doc) => doc.getElementById('ymc-bg')?.textContent ?? '';
const waitFor = async (cond, timeout = 1500) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeout) throw new Error('waitFor timeout');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

test('cover mode follows every song: background switches to the new track cover and revokes the old URL', async () => {
  const { env, state, app, fetchImpl } = await setup();
  assert.equal(app.getViewState().background.source, 'cover');
  assert.equal(app.getViewState().effectiveKind, 'cover');
  assert.equal(app.getViewState().track.title, 'Песня 1');
  const firstCss = bgCss(env.doc);
  assert.equal(firstCss.includes('--ymc-bg-image:url("blob:test-1")'), true);
  assert.equal(firstCss.includes('[class*="FullscreenPlayerDesktop_root"]'), true);
  assert.deepEqual(fetchImpl.calls, [TRACK_A.coverUrl], 'high-resolution cover URL is fetched for the current track');

  state.current = TRACK_B;
  await app.syncTrack();
  const secondCss = bgCss(env.doc);
  assert.equal(secondCss.includes('--ymc-bg-image:url("blob:test-2")'), true, 'a new cover gets a new image URL');
  assert.ok(!secondCss.includes('blob:test-1'), 'previous track cover is no longer used');
  assert.ok(env.revoked.includes('blob:test-1'), 'old cover object URL is revoked');
  assert.equal(app.getViewState().track.title, 'Песня 2');
  assert.equal(app.getViewState().effectiveKind, 'cover');
  assert.deepEqual(fetchImpl.calls, [TRACK_A.coverUrl, TRACK_B.coverUrl]);
});

test('cover mode falls back to the remote cover URL when the cover blob cannot be fetched', async () => {
  const fetchImpl = makeFetch({ failFor: 'cover3' });
  const { env, state, app } = await setup({ current: TRACK_C, fetchImpl });
  assert.equal(app.getViewState().effectiveKind, 'cover');
  const css = bgCss(env.doc);
  assert.ok(css.includes(TRACK_C.coverUrl), 'remote high-res cover URL is used directly');
});

test('custom source resolves per-track image, then global fallback, then track cover, and persists', async () => {
  const storage = createTestEnv().storage;
  const first = await setup({ storage });
  const { env, state, app } = first;

  app.setBackgroundOption({ source: 'custom' });
  assert.equal(app.getViewState().effectiveKind, 'cover', 'with no images custom source falls back to the cover');

  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'global.png'));
  let st = app.getViewState();
  assert.equal(st.background.source, 'custom');
  assert.equal(st.effectiveKind, 'global');
  assert.equal(st.hasGlobalImage, true);
  const globalUrl = st.imageUrl;
  assert.ok(bgCss(env.doc).includes(globalUrl), 'track without its own image shows the global fallback');
  const globalBlobId = await loadBackgroundBlob();
  assert.equal(globalBlobId.size, 3);

  await app.assignTrackBackground(makeFile(env.win, [4, 5], 'track-a.png'));
  st = app.getViewState();
  assert.equal(st.effectiveKind, 'track');
  assert.equal(st.hasTrackImage, true);
  assert.equal(st.background.tracks.length, 1);
  assert.equal(st.background.tracks[0].key, TRACK_A.key);
  assert.equal(st.background.tracks[0].title, 'Песня 1');
  const trackAUrl = st.trackImageUrl;
  assert.notEqual(trackAUrl, globalUrl);
  assert.ok(bgCss(env.doc).includes(trackAUrl), 'current track gets its own image');
  assert.equal(bgCss(env.doc).includes(globalUrl), false, 'track image overrides the global fallback');
  assert.equal(bgCss(env.doc).includes('blob:test-1'), false, 'track image overrides the cover');
  assert.equal((await loadAssetBlob(trackAssetKey(TRACK_A.key))).size, 2);

  // Switch to track B: it has no own picture, so the global fallback is shown.
  state.current = TRACK_B;
  await app.syncTrack();
  st = app.getViewState();
  assert.equal(st.track.title, 'Песня 2');
  assert.equal(st.effectiveKind, 'global');
  assert.equal(st.hasTrackImage, false);
  assert.ok(bgCss(env.doc).includes(globalUrl));
  assert.ok(env.revoked.includes(trackAUrl), 'track A image URL is revoked while another track plays');

  await app.assignTrackBackground(makeFile(env.win, [6, 7, 8], 'track-b.png'));
  st = app.getViewState();
  assert.equal(st.effectiveKind, 'track');
  const trackBUrl = st.trackImageUrl;
  assert.notEqual(trackBUrl, trackAUrl);
  assert.notEqual(trackBUrl, globalUrl);
  assert.ok(bgCss(env.doc).includes(trackBUrl));
  assert.equal(st.background.tracks.length, 2);

  // Back to track A: its own stored picture is restored from IndexedDB.
  state.current = TRACK_A;
  await app.syncTrack();
  st = app.getViewState();
  assert.equal(st.track.title, 'Песня 1');
  assert.equal(st.effectiveKind, 'track');
  assert.notEqual(st.trackImageUrl, trackAUrl);
  assert.notEqual(st.trackImageUrl, trackBUrl);
  assert.notEqual(st.trackImageUrl, globalUrl);
  assert.ok(bgCss(env.doc).includes(st.trackImageUrl));

  // Persistence on a brand-new plugin instance with the same profile storage.
  const env2 = createTestEnv({ storage });
  const app2 = new Customizer({
    ...env2.deps,
    readTrack: () => TRACK_A,
    fetchImpl: makeFetch(),
    trackPollMs: 0,
  });
  await app2.init();
  await app2.syncTrack();
  const st2 = app2.getViewState();
  assert.equal(st2.background.source, 'custom');
  assert.equal(st2.background.tracks.length, 2);
  assert.equal(st2.hasGlobalImage, true);
  assert.equal(st2.effectiveKind, 'track');
  assert.ok(bgCss(env2.doc).includes(st2.trackImageUrl));
  assert.notEqual(st2.trackImageUrl, st2.imageUrl);

  // Removing track A's own picture falls back to the shared image.
  await app2.removeTrackBackground(TRACK_A.key);
  let st3 = app2.getViewState();
  assert.equal(st3.background.tracks.length, 1);
  assert.equal(st3.effectiveKind, 'global');
  assert.equal(st3.hasTrackImage, false);
  assert.ok(bgCss(env2.doc).includes(st3.imageUrl));
  assert.equal(await loadAssetBlob(trackAssetKey(TRACK_A.key)), null);

  // Removing the shared image leaves track A on its cover (it has no own picture anymore).
  await app2.removeBackground();
  st3 = app2.getViewState();
  assert.equal(st3.hasGlobalImage, false);
  assert.equal(st3.effectiveKind, 'cover');
  assert.ok(bgCss(env2.doc).length > 0, 'cover background remains after removing the shared image');
});

test('cover source ignores uploaded pictures; switching back to custom restores per-track images', async () => {
  const { env, app } = await setup();
  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'global.png'));
  const globalUrl = app.getViewState().imageUrl;
  await app.assignTrackBackground(makeFile(env.win, [4, 5], 'a.png'));
  assert.equal(app.getViewState().effectiveKind, 'track');

  app.setBackgroundOption({ source: 'cover' });
  let st = app.getViewState();
  assert.equal(st.background.source, 'cover');
  assert.equal(st.effectiveKind, 'cover');
  assert.equal(bgCss(env.doc).includes(globalUrl), false);
  assert.equal(bgCss(env.doc).includes(st.trackImageUrl), false);
  assert.ok(bgCss(env.doc).includes('blob:test-1') || bgCss(env.doc).includes('blob:'), 'cover blob URL is used');

  app.setBackgroundOption({ source: 'custom' });
  st = app.getViewState();
  assert.equal(st.effectiveKind, 'track');
  assert.ok(bgCss(env.doc).includes(st.trackImageUrl));
});

test('blur is recalculated for the new track when switching songs', async () => {
  const { env, state, app } = await setup();
  app.setBackgroundOption({ blur: 10 });
  await waitFor(() => bgCss(env.doc).includes('--ymc-bg-image-blurred:url("'));
  const urlOf = (css) => (/--ymc-bg-image-blurred:url\("([^"]+)"\)/.exec(css) ?? [])[1];
  const blurredA = urlOf(bgCss(env.doc));
  assert.ok(blurredA);
  assert.equal(env.blurCalls.length, 1);
  assert.equal(env.blurCalls[0].blurPx, 10);

  state.current = TRACK_B;
  await app.syncTrack();
  await waitFor(() => urlOf(bgCss(env.doc)) && urlOf(bgCss(env.doc)) !== blurredA);
  const blurredB = urlOf(bgCss(env.doc));
  assert.notEqual(blurredA, blurredB, 'each track gets its own blurred cover copy');
  assert.equal(env.blurCalls.length, 2);
  assert.equal(env.blurCalls[1].blurPx, 10);
  assert.ok(env.revoked.includes(blurredA), 'old track blurred URL is revoked');
  assert.ok(bgCss(env.doc).includes('--ymc-bg-effective:var(--ymc-bg-image-blurred)'));
  assert.match(bgCss(env.doc), /--ymc-bg-image:url\("blob:/);
});

test('resetAll removes global and every per-track background and returns to cover mode', async () => {
  const storage = createTestEnv().storage;
  const { env, app } = await setup({ storage });
  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'global.png'));
  await app.assignTrackBackground(makeFile(env.win, [4, 5], 'track-a.png'));
  // Also assign a picture for a second track so the reset has to clean several per-track blobs.
  await app.assignTrackBackground(makeFile(env.win, [6, 7], 'track-b.png'), TRACK_B);

  assert.equal(app.getViewState().background.tracks.length, 2);
  await app.resetAll();
  const st = app.getViewState();
  assert.equal(st.background.source, 'cover');
  assert.equal(st.background.tracks.length, 0);
  assert.equal(st.background.meta, null);
  assert.equal(st.hasGlobalImage, false);
  assert.equal(st.hasTrackImage, false);
  assert.equal(await loadBackgroundBlob(), null);
  assert.equal(await loadAssetBlob(trackAssetKey(TRACK_A.key)), null);
  assert.equal(await loadAssetBlob(trackAssetKey(TRACK_B.key)), null);
  assert.equal(st.effectiveKind, 'cover', 'current track still gets its cover after a full reset');
  assert.ok(bgCss(env.doc).includes('--ymc-bg-image:url("blob:'));
});

test('assigning a track picture without an active track reports an error and stores nothing', async () => {
  await cleanStorage([TRACK_A.key, TRACK_B.key, TRACK_C.key]);
  const env = createTestEnv();
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: makeFetch(), trackPollMs: 0 });
  await app.init();
  const result = await app.assignTrackBackground(makeFile(env.win, [1, 2], 'a.png'));
  assert.equal(result.ok, false);
  assert.match(result.error, /нет активного трека/i);
  assert.equal(app.getViewState().background.tracks.length, 0);
  assert.ok(shadowOf(app).querySelector('[data-notice]').textContent.includes('нет активного трека'));
});

test('Background tab shows the current song, source switch, per-track upload, list deletion and follows track changes', async () => {
  const { env, state, app } = await setup();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="background"]').click();

  assert.ok(root.querySelector('[data-action="bg-source"][data-source="cover"]').classList.contains('is-active'));
  assert.ok(root.querySelector('[data-now-playing]').textContent.includes('Песня 1'));
  assert.ok(root.querySelector('[data-now-playing]').textContent.includes('Артист 1'));
  assert.equal(root.querySelector('[data-file-input]'), null, 'upload controls are hidden in cover mode');
  assert.equal(root.querySelector('[data-track-file-input]'), null);

  // Switch to custom images: both the track upload and the shared fallback upload appear.
  root.querySelector('[data-action="bg-source"][data-source="custom"]').click();
  assert.equal(app.getViewState().background.source, 'custom');
  assert.ok(root.querySelector('[data-track-dropzone]'));
  assert.ok(root.querySelector('[data-dropzone]'));
  const trackInput = root.querySelector('[data-track-file-input]');
  Object.defineProperty(trackInput, 'files', { value: [makeFile(env.win, [1, 2, 3], 'song.png')], configurable: true });
  trackInput.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  await waitFor(() => app.getViewState().hasTrackImage);
  await waitFor(() => root.querySelector('[data-track-bg-preview]'));

  assert.equal(root.querySelector('[data-track-bg-preview]').getAttribute('src'), app.getViewState().trackImageUrl);
  assert.equal(root.querySelectorAll('[data-track-entry]').length, 1);
  assert.ok(root.querySelector('[data-track-entry]').textContent.includes('Песня 1'));
  assert.ok(root.querySelector('[data-bg-preview]') === null, 'shared preview is empty until a global image is uploaded');

  // Upload a shared fallback via the existing global file input.
  const globalInput = root.querySelector('[data-file-input]');
  Object.defineProperty(globalInput, 'files', { value: [makeFile(env.win, [7, 7], 'shared.png')], configurable: true });
  globalInput.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  await waitFor(() => app.getViewState().hasGlobalImage);
  assert.equal(root.querySelector('[data-bg-preview]').getAttribute('src'), app.getViewState().imageUrl);

  // Track changes -> now playing and previews follow the new song.
  state.current = TRACK_B;
  await app.syncTrack();
  assert.ok(root.querySelector('[data-now-playing]').textContent.includes('Песня 2'));
  assert.equal(root.querySelector('[data-track-bg-preview]'), null, 'track B has no own picture yet');
  assert.ok(root.querySelector('[data-bg-preview]'), 'shared fallback stays available');
  assert.equal(app.getViewState().effectiveKind, 'global');

  // Cover mode hides uploads and switches the actual background to the new cover.
  root.querySelector('[data-action="bg-source"][data-source="cover"]').click();
  assert.equal(app.getViewState().effectiveKind, 'cover');
  assert.equal(root.querySelector('[data-file-input]'), null);
  assert.ok(bgCss(env.doc).length > 0);

  // Back to custom and delete track A from the list.
  root.querySelector('[data-action="bg-source"][data-source="custom"]').click();
  assert.equal(root.querySelectorAll('[data-track-entry]').length, 1);
  root.querySelector('[data-action="track-bg-delete"]').click();
  await waitFor(() => root.querySelectorAll('[data-track-entry]').length === 0);
  assert.equal(app.getViewState().background.tracks.length, 0);
  assert.equal(await loadAssetBlob(trackAssetKey(TRACK_A.key)), null);
  assert.ok(env.revoked.some((url) => url.startsWith('blob:')));
});
