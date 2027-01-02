import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { deleteAssetBlob, trackAssetKey, trackVideoAssetKey } from '../../src/plugin/background.js';
import { createTestEnv, makeFile } from '../helpers/env.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeTrack() {
  return {
    key: 'ms|studio-track',
    title: 'Тестовый трек',
    artist: 'Артист',
    album: 'Альбом',
    coverBase: null,
    coverFallbackUrl: null,
    coverUrl: null,
    trackId: null,
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function waitFor(predicate, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await wait(10);
  }
  return false;
}

async function setup(fetchImpl, { withService = true } = {}) {
  const env = createTestEnv({ html: '<div id="app"></div>' });
  if (withService) {
    env.storage.setItem('ymc.videoService.v1', JSON.stringify({
      port: 45678,
      token: 'secret',
      outputFolder: 'videos',
    }));
  }
  const track = makeTrack();
  const app = new Customizer({
    ...env.deps,
    readTrack: () => track,
    fetchImpl,
    trackPollMs: 0,
    videoPollMs: 5,
  });
  await app.init();
  await app.syncTrack();
  return { env, app, track };
}

async function cleanup(app, track, env) {
  try { app.destroy(); } catch { /* ignore */ }
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
  await deleteAssetBlob(trackAssetKey(track.key));
  await deleteAssetBlob(trackVideoAssetKey(track.key));
}

test('background tab opens the video studio section and back returns to background', async () => {
  const { env, app, track } = await setup(async () => jsonResponse({ error: 'unexpected' }, 500));
  try {
    app.setBackgroundOption({ source: 'custom' });
    app.openPanel('background');
    const root = app.ui.getShadowRoot();
    const openButton = root.querySelector('[data-action="video-studio-open"]');
    assert.ok(openButton, 'video studio button is rendered under the track background controls');
    assert.match(openButton.textContent, /Подготовить видео/);
    openButton.click();

    assert.ok(root.querySelector('[data-video-studio]'), 'special video studio section opens');
    assert.ok(root.querySelector('[data-video-dropzone]'));
    assert.ok(root.querySelector('input[data-video-url]'));
    assert.ok(root.querySelector('input[data-video-file-input]'));
    assert.match(root.textContent, /videos/);

    root.querySelector('[data-action="video-studio-close"]').click();
    assert.equal(root.querySelector('[data-video-studio]'), null);
    assert.ok(root.querySelector('[data-action="video-studio-open"]'), 'returns to the background tab');
  } finally {
    await cleanup(app, track, env);
  }
});

test('video studio submits a YouTube URL, polls the job and applies the prepared video to the track', async () => {
  const calls = [];
  let polls = 0;
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(String(url));
    calls.push({ pathname: parsed.pathname, search: parsed.search, method: options.method || 'GET', body: options.body });
    if (parsed.pathname === '/jobs/url') {
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), { url: 'https://youtu.be/SFYikVRVV1Q' });
      return jsonResponse({ id: 'job-1', state: 'downloading' }, 202);
    }
    if (parsed.pathname === '/jobs/job-1') {
      polls += 1;
      if (polls >= 3) {
        return jsonResponse({
          id: 'job-1', state: 'done', progress: 100, message: 'Готово',
          outputName: 'YouTube Clip.mp4', folder: 'videos',
        });
      }
      return jsonResponse({
        id: 'job-1', state: 'transcoding', progress: 55,
        message: 'Перекодирую видео… 55%', folder: 'videos',
      });
    }
    if (parsed.pathname === '/jobs/job-1/output') {
      const bytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
      return new Response(new Blob([bytes], { type: 'video/mp4' }), {
        status: 200,
        headers: { 'Content-Type': 'video/mp4' },
      });
    }
    if (parsed.pathname === '/jobs/job-1/reveal') return jsonResponse({ ok: true });
    return jsonResponse({ error: 'not found' }, 404);
  };
  const { env, app, track } = await setup(fetchImpl);
  try {
    app.openVideoStudio();
    const root = app.ui.getShadowRoot();
    const input = root.querySelector('input[data-video-url]');
    input.value = 'https://youtu.be/SFYikVRVV1Q';
    input.dispatchEvent(new env.win.Event('input', { bubbles: true }));
    assert.equal(app.getViewState().videoStudio.urlDraft, 'https://youtu.be/SFYikVRVV1Q');
    root.querySelector('[data-action="video-url-submit"]').click();

    assert.ok(await waitFor(() => app.videoStudio.phase === 'done'), 'job reaches done state');
    assert.equal(calls[0].pathname, '/jobs/url');
    assert.match(calls[0].search, /token=secret/);
    assert.equal(calls[0].method, 'POST');
    assert.ok(polls >= 3);
    assert.equal(root.querySelector('[data-video-status-section]').hidden, false);
    assert.equal(root.querySelector('[data-video-result]').hidden, false);
    assert.equal(root.querySelector('[data-video-result-name]').textContent, 'YouTube Clip.mp4');
    assert.match(root.querySelector('[data-video-status-message]').textContent, /Готово/);
    assert.equal(root.querySelector('[data-video-url]').disabled, false, 'inputs re-enable after the job');

    await app.applyPreparedVideo();
    const state = app.getViewState();
    assert.equal(state.trackIsVideo, true, 'prepared video is assigned to the current track');
    assert.equal(calls.at(-1).pathname, '/jobs/job-1/output');
    assert.equal(root.querySelector('[data-video-result]').hidden, false);
    assert.match(root.querySelector('[data-video-status-message]').textContent, /поставлено фоном/);

    await app.revealPreparedVideo();
    assert.equal(calls.at(-1).pathname, '/jobs/job-1/reveal');
    assert.equal(calls.at(-1).method, 'POST');
  } finally {
    await cleanup(app, track, env);
  }
});

test('video studio uploads a local file and handles service errors', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const parsed = new URL(String(url));
    calls.push({ pathname: parsed.pathname, search: parsed.search, method: options.method || 'GET', body: options.body });
    if (parsed.pathname === '/jobs/file') {
      assert.equal(options.method, 'POST');
      assert.equal(options.body.name, 'clip.webm');
      assert.match(parsed.search, /name=clip\.webm/);
      assert.match(parsed.search, /token=secret/);
      return jsonResponse({ id: 'job-2', state: 'transcoding' }, 202);
    }
    if (parsed.pathname === '/jobs/job-2') {
      return jsonResponse({
        id: 'job-2', state: 'done', progress: 100,
        outputName: 'clip.mp4', folder: 'videos', message: 'Готово',
      });
    }
    return jsonResponse({ error: 'Сервис недоступен' }, 503);
  };
  const { env, app, track } = await setup(fetchImpl);
  try {
    app.openVideoStudio();
    const file = makeFile(env.win, new Uint8Array([1, 2, 3, 4]), 'clip.webm', 'video/webm');
    await app.submitVideoFile(file);
    assert.ok(await waitFor(() => app.videoStudio.phase === 'done'), 'uploaded file reaches done state');
    assert.equal(calls[0].pathname, '/jobs/file');
    assert.equal(calls[0].body, file);
    assert.equal(app.videoStudio.outputName, 'clip.mp4');
    assert.equal(app.getViewState().trackIsVideo, false, 'video is not applied automatically');

    // Server-side validation/error is shown in the studio status card.
    const failing = async () => jsonResponse({ error: 'Видео недоступно на YouTube.' }, 400);
    app.fetchImpl = failing;
    await app.submitVideoUrl('https://youtu.be/bad');
    assert.equal(app.videoStudio.phase, 'error');
    assert.equal(app.videoStudio.error, 'Видео недоступно на YouTube.');
    const root = app.ui.getShadowRoot();
    assert.match(root.querySelector('[data-video-status-message]').textContent, /Видео недоступно/);
    assert.equal(root.querySelector('[data-video-result]').hidden, true);
  } finally {
    await cleanup(app, track, env);
  }
});

test('video studio reports missing service configuration without crashing', async () => {
  const { env, app, track } = await setup(async () => jsonResponse({ ok: true }), { withService: false });
  try {
    app.openVideoStudio();
    await app.submitVideoUrl('https://youtu.be/SFYikVRVV1Q');
    assert.equal(app.videoStudio.phase, 'error');
    assert.match(app.videoStudio.error, /Сервис подготовки видео недоступен/);
    assert.equal(app.getViewState().videoStudio.serviceReady, false);
  } finally {
    await cleanup(app, track, env);
  }
});
