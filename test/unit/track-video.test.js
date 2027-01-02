import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import {
  ALLOWED_TRACK_VIDEO_TYPES,
  MAX_TRACK_VIDEO_BYTES,
  deleteAssetBlob,
  loadAssetBlob,
  trackAssetKey,
  trackVideoAssetKey,
  validateTrackVideoFile,
  videoBackgroundCss,
} from '../../src/plugin/background.js';
import { createTestEnv, makeFile } from '../helpers/env.js';

const FULLSCREEN_HTML = '<div class="FullscreenPlayerDesktop_root___x"><div class="FullscreenPlayerDesktopContent_root__x"></div></div>';

function makeTrack(n = 1) {
  return {
    key: `ms|video-${n}`,
    title: `Видео-трек ${n}`,
    artist: 'Артист',
    album: 'Альбом',
    coverBase: null,
    coverFallbackUrl: null,
    coverUrl: null,
    trackId: null,
  };
}

function videoFile(env, name = 'clip.mp4', type = 'video/mp4') {
  return makeFile(env.win, new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), name, type);
}

function imageFile(env, name = 'cover.png') {
  return makeFile(env.win, new Uint8Array([137, 80, 78, 71]), name, 'image/png');
}

async function cleanTrack(key) {
  await deleteAssetBlob(trackAssetKey(key));
  await deleteAssetBlob(trackVideoAssetKey(key));
}

async function setup({ tracks = [makeTrack(1)], currentIndex = 0, html = FULLSCREEN_HTML } = {}) {
  const env = createTestEnv({ html });
  const state = { current: tracks[currentIndex] };
  const app = new Customizer({
    ...env.deps,
    readTrack: () => state.current,
    fetchImpl: null,
    trackPollMs: 0,
  });
  await app.init();
  await app.syncTrack();
  return { env, app, state, tracks };
}

test('validateTrackVideoFile accepts mp4/webm and rejects other formats, empty or oversized files', () => {
  assert.deepEqual([...ALLOWED_TRACK_VIDEO_TYPES].sort(), ['video/mp4', 'video/webm']);
  assert.equal(validateTrackVideoFile({ type: 'video/mp4', size: 1024 }).ok, true);
  assert.equal(validateTrackVideoFile({ type: 'video/webm', size: 1024 }).ok, true);
  assert.match(validateTrackVideoFile({ type: 'video/quicktime', size: 1024 }).error, /MP4 или WebM/);
  assert.match(validateTrackVideoFile({ type: 'image/png', size: 1024 }).error, /MP4 или WebM/);
  assert.match(validateTrackVideoFile({ type: 'video/mp4', size: 0 }).error, /пустой/);
  assert.match(validateTrackVideoFile({ type: 'video/mp4', size: MAX_TRACK_VIDEO_BYTES + 1 }).error, /200 МБ/);
});

test('videoBackgroundCss renders video rules for player-only and app-wide modes', () => {
  assert.equal(videoBackgroundCss({ background: { showInPlayer: false, showInApp: false } }), null);
  assert.equal(videoBackgroundCss({
    background: { showInPlayer: true, showInApp: false, gradient: 'aurora' },
  }), null);

  const playerOnly = videoBackgroundCss({
    background: { showInPlayer: true, showInApp: false, fit: 'cover', dim: 0.35, gradient: null },
  });
  assert.ok(playerOnly.includes('--ymc-video-dim:rgba(0,0,0,0.35)'));
  assert.ok(playerOnly.includes('--ymc-video-fit:cover'));
  assert.ok(playerOnly.includes('ymc-video-backdrop{display:block;position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:-1;background-color:#000;}'));
  assert.ok(playerOnly.includes('[class*="FullscreenPlayerDesktop_root"]{isolation:isolate;background-color:transparent!important;background-image:none!important;}'));
  assert.ok(playerOnly.includes('ymc-video-backdrop video,ymc-backdrop video{'));
  assert.ok(playerOnly.includes('opacity:1;transition:opacity .6s ease;}'));
  assert.ok(playerOnly.includes('ymc-video-backdrop video[data-ymc-video-paused],ymc-backdrop video[data-ymc-video-paused]{opacity:0;}'));
  assert.ok(playerOnly.includes('SyncLyrics_content"]::after{display:none!important;}'));
  assert.ok(!playerOnly.includes('html.ymc-app-bg'));

  const appWide = videoBackgroundCss({
    background: { showInPlayer: true, showInApp: true, fit: 'stretch', dim: 0.5, gradient: null },
    themeColors: { accent: '#7aa2ff', background: '#0a0f1f', panel: '#131c33', text: '#e8eeff' },
  });
  assert.ok(appWide.includes('--ymc-video-fit:fill'));
  assert.ok(appWide.includes('--ymc-video-dim:rgba(0,0,0,0.5)'));
  assert.ok(appWide.includes('ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background-color:#000;}'));
  assert.ok(appWide.includes('html.ymc-app-bg [class*="CommonLayout_root"]{background-color:transparent!important;background-image:none!important;}'));
});

test('assigning a video stores it and renders a muted looping video in the fullscreen player or app backdrop', async () => {
  const track = makeTrack(10);
  const { env, app } = await setup({ tracks: [track] });
  try {
    const result = await app.assignTrackBackground(videoFile(env));
    assert.equal(result.ok, true);
    const st = app.getViewState();
    assert.equal(st.trackIsVideo, true);
    assert.equal(st.hasTrackImage, true);
    assert.equal(st.trackImageUrl, null);
    assert.match(st.message.text, /Видео для трека/);
    assert.equal(st.backgroundTracks[0].kind, 'video');
    assert.equal(st.backgroundTracks[0].mediaType, 'video/mp4');
    assert.ok(await loadAssetBlob(trackVideoAssetKey(track.key)));
    assert.equal(await loadAssetBlob(trackAssetKey(track.key)), null);

    const css = env.doc.getElementById('ymc-bg').textContent;
    assert.ok(css.includes('ymc-video-backdrop'));
    assert.ok(!css.includes(`url("${st.trackVideoUrl}")`), 'video blob is not used as a CSS background image');

    const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
    const wrap = root.firstElementChild;
    assert.ok(wrap && wrap.matches('ymc-video-backdrop[data-ymc-video-backdrop]'));
    const video = wrap.querySelector('video');
    assert.ok(video);
    assert.equal(video.getAttribute('src'), st.trackVideoUrl);
    assert.equal(video.hasAttribute('muted'), true);
    assert.equal(video.hasAttribute('loop'), true);
    assert.equal(video.hasAttribute('autoplay'), true);
    assert.equal(video.getAttribute('preload'), 'auto');
    assert.equal(video.style.objectFit, 'cover');
    assert.equal(env.doc.querySelector('ymc-backdrop video'), null);

    // App-wide mode moves the video into <ymc-backdrop> and applies stretch fit + dim.
    app.setBackgroundOption({ showInApp: true, fit: 'stretch', dim: 0.5 });
    assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), true);
    assert.equal(root.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]'), null);
    const backdropVideo = env.doc.querySelector('ymc-backdrop video[data-ymc-bg-video]');
    assert.ok(backdropVideo);
    assert.equal(backdropVideo.getAttribute('src'), st.trackVideoUrl);
    assert.equal(backdropVideo.style.objectFit, 'fill');
    assert.ok(env.doc.getElementById('ymc-bg').textContent.includes('--ymc-video-dim:rgba(0,0,0,0.5)'));

    // Back to player-only: wrapper returns to the fullscreen root, backdrop video is removed.
    app.setBackgroundOption({ showInApp: false, fit: 'cover' });
    assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), false);
    assert.equal(env.doc.querySelector('ymc-backdrop video'), null);
    const wrapAgain = root.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]');
    assert.ok(wrapAgain && wrapAgain === root.firstElementChild);
    assert.equal(wrapAgain.querySelector('video').getAttribute('src'), st.trackVideoUrl);
  } finally {
    app.destroy();
    await cleanTrack(track.key);
  }
});

test('track video survives track switches, is replaced by a picture and removed with the background', async () => {
  const trackA = makeTrack(11);
  const trackB = makeTrack(12);
  const { env, app, state } = await setup({ tracks: [trackA, trackB] });
  try {
    await app.assignTrackBackground(videoFile(env));
    assert.equal(app.getViewState().trackIsVideo, true);
    const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
    assert.ok(root.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]'));

    // Another track has no own background → no video wrapper.
    state.current = trackB;
    await app.syncTrack();
    assert.equal(app.getViewState().trackIsVideo, false);
    assert.equal(root.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]'), null);

    // Returning to track A restores its stored video from IndexedDB.
    state.current = trackA;
    await app.syncTrack();
    assert.equal(app.getViewState().trackIsVideo, true);
    const wrap = root.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]');
    assert.ok(wrap);
    assert.equal(wrap.querySelector('video').getAttribute('src'), app.getViewState().trackVideoUrl);

    // Assigning a picture replaces the video and deletes its stored blob.
    const imageResult = await app.assignTrackBackground(imageFile(env));
    assert.equal(imageResult.ok, true);
    assert.equal(app.getViewState().trackIsVideo, false);
    assert.equal(app.getViewState().hasTrackImage, true);
    assert.ok(app.getViewState().trackImageUrl);
    assert.equal(await loadAssetBlob(trackVideoAssetKey(trackA.key)), null);
    assert.ok(await loadAssetBlob(trackAssetKey(trackA.key)));
    assert.equal(root.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]'), null);
    assert.equal(app.getViewState().backgroundTracks[0].kind, 'image');

    // Removing the track background deletes the image and updates the UI.
    await app.removeTrackBackground(trackA.key);
    assert.equal(app.getViewState().hasTrackImage, false);
    assert.equal(await loadAssetBlob(trackAssetKey(trackA.key)), null);
    assert.equal(app.getViewState().backgroundTracks.length, 0);
  } finally {
    app.destroy();
    await cleanTrack(trackA.key);
    await cleanTrack(trackB.key);
  }
});

test('invalid video files are rejected without touching the current background', async () => {
  const track = makeTrack(13);
  const { env, app } = await setup({ tracks: [track] });
  try {
    const wrong = await app.assignTrackBackground(makeFile(env.win, new Uint8Array([1]), 'clip.mov', 'video/quicktime'));
    assert.equal(wrong.ok, false);
    assert.match(wrong.error, /MP4 или WebM/);
    const huge = await app.assignTrackBackground({ name: 'huge.mp4', type: 'video/mp4', size: MAX_TRACK_VIDEO_BYTES + 1 });
    assert.equal(huge.ok, false);
    assert.match(huge.error, /200 МБ/);
    assert.equal(app.getViewState().trackIsVideo, false);
    assert.equal(env.doc.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]'), null);
  } finally {
    app.destroy();
    await cleanTrack(track.key);
  }
});

test('background video fades out and pauses with the track, then resumes on play', async () => {
  const track = makeTrack(15);
  const html = `<div class="FullscreenPlayerDesktop_root___x">
    <div class="FullscreenPlayerDesktopContent_root__x">
      <button type="button" aria-label="Пауза">Pause</button>
    </div>
  </div>`;
  const { env, app } = await setup({ tracks: [track], html });
  try {
    await app.assignTrackBackground(videoFile(env));
    const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
    const video = root.querySelector('ymc-video-backdrop video');
    assert.ok(video);
    assert.equal(video.hasAttribute('data-ymc-video-paused'), false, 'plays while the track is playing');
    assert.equal(app._isTrackPlaying(), true);

    let playCalls = 0;
    let pauseCalls = 0;
    video.play = () => { playCalls += 1; return Promise.resolve(); };
    video.pause = () => { pauseCalls += 1; };
    const button = root.querySelector('button[aria-label="Пауза"]');

    // Pausing the track changes the control's aria-label; the plugin observer catches it
    // and fades the video out.
    button.setAttribute('aria-label', 'Воспроизведение');
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.equal(app._isTrackPlaying(), false);
    assert.equal(video.getAttribute('data-ymc-video-paused'), '');
    assert.ok(pauseCalls >= 1, 'video is paused too');
    assert.equal(playCalls, 0);

    // App-wide mode keeps the video paused/faded while the track is paused.
    app.setBackgroundOption({ showInApp: true });
    const bgVideo = env.doc.querySelector('ymc-backdrop video');
    assert.ok(bgVideo);
    assert.equal(bgVideo.getAttribute('data-ymc-video-paused'), '');
    let bgPlayCalls = 0;
    let bgPauseCalls = 0;
    bgVideo.play = () => { bgPlayCalls += 1; return Promise.resolve(); };
    bgVideo.pause = () => { bgPauseCalls += 1; };
    app._syncVideoFromState();
    assert.equal(bgVideo.getAttribute('data-ymc-video-paused'), '');
    assert.equal(bgPlayCalls, 0);
    assert.equal(bgPauseCalls, 1);

    // Resuming removes the paused attribute (CSS fades the video back in) and plays it.
    button.setAttribute('aria-label', 'Пауза');
    app._syncVideoFromState();
    assert.equal(app._isTrackPlaying(), true);
    assert.equal(bgVideo.hasAttribute('data-ymc-video-paused'), false);
    assert.equal(bgPlayCalls, 1);

    app.setBackgroundOption({ showInApp: false });
    const wrapVideo = root.querySelector('ymc-video-backdrop video');
    assert.ok(wrapVideo);
    assert.equal(wrapVideo.hasAttribute('data-ymc-video-paused'), false);
  } finally {
    app.destroy();
    await cleanTrack(track.key);
  }
});

test('background video seeks to the track position and stays in sync on play and seek', async () => {
  const track = makeTrack(17);
  const html = `<div class="FullscreenPlayerDesktop_root___x">
    <div class="FullscreenPlayerDesktopContent_root__x">
      <button type="button" aria-label="Воспроизведение">Play</button>
    </div>
  </div>
  <div data-test-id="PLAYERBAR_DESKTOP">
    <div data-test-id="TIMECODE_WRAPPER" style="--track-progress: 32.70836154633796%">
      <input type="range" aria-label="Управление таймкодом" max="130" value="43">
    </div>
  </div>`;
  const { env, app } = await setup({ tracks: [track], html });
  try {
    await app.assignTrackBackground(videoFile(env));
    const root = env.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
    const video = root.querySelector('ymc-video-backdrop video');
    assert.ok(video);
    assert.equal(video.getAttribute('data-ymc-video-paused'), '', 'fixture track is paused');
    Object.defineProperty(video, 'duration', { value: 129.4, configurable: true });
    let currentTime = 0;
    Object.defineProperty(video, 'currentTime', {
      get: () => currentTime,
      set: (value) => { currentTime = value; },
      configurable: true,
    });
    let playCalls = 0;
    video.play = () => { playCalls += 1; return Promise.resolve(); };
    video.pause = () => {};

    const progress = app._readTrackProgress();
    assert.ok(Math.abs(progress.positionSec - 42.521) < 0.01);
    assert.equal(progress.durationSec, 130);

    app._syncVideoFromState();
    assert.ok(Math.abs(currentTime - 42.521) < 0.01, 'paused video aligns to the track position');
    assert.equal(video.loop, false, 'full-song video stops looping so the end of the clip does not flash');
    assert.equal(playCalls, 0);

    const button = root.querySelector('button[aria-label="Воспроизведение"]');
    button.setAttribute('aria-label', 'Пауза');
    app._syncVideoFromState();
    assert.equal(video.hasAttribute('data-ymc-video-paused'), false);
    assert.equal(playCalls, 1);
    assert.ok(Math.abs(currentTime - 42.521) < 0.01, 'video starts from the same place as the song');

    // Seek while playing: 25% of 130 s = 32.5 s.
    env.doc.querySelector('[data-test-id="TIMECODE_WRAPPER"]').style.setProperty('--track-progress', '25%');
    app._syncVideoFromState();
    assert.ok(Math.abs(currentTime - 32.5) < 0.01);
    // Small drift below the tolerance is left alone to avoid jitter from the 4 Hz progress updates.
    currentTime = 32.8;
    app._syncVideoFromState();
    assert.equal(currentTime, 32.8);

    // A short loop clip stays looping and is mapped modulo its own duration.
    Object.defineProperty(video, 'duration', { value: 30, configurable: true });
    currentTime = 0;
    app._syncVideoFromState();
    assert.equal(video.loop, true);
    assert.ok(Math.abs(currentTime - (32.5 % 30)) < 0.01);

    // Fallback to the timecode input value when the progress style is missing.
    env.doc.querySelector('[data-test-id="TIMECODE_WRAPPER"]').style.removeProperty('--track-progress');
    env.doc.querySelector('input[aria-label="Управление таймкодом"]').value = '10';
    Object.defineProperty(video, 'duration', { value: 129.4, configurable: true });
    currentTime = 0;
    app._syncVideoFromState();
    assert.ok(Math.abs(currentTime - 10) < 0.01);
  } finally {
    app.destroy();
    await cleanTrack(track.key);
  }
});

test('background video follows mediaSession playbackState when player controls are absent', async () => {
  const track = makeTrack(16);
  const env = createTestEnv({ html: FULLSCREEN_HTML });
  Object.defineProperty(env.win.navigator, 'mediaSession', {
    value: { playbackState: 'paused' },
    configurable: true,
  });
  const app = new Customizer({
    ...env.deps,
    readTrack: () => track,
    fetchImpl: null,
    trackPollMs: 0,
  });
  await app.init();
  await app.syncTrack();
  try {
    await app.assignTrackBackground(videoFile(env));
    const video = env.doc.querySelector('ymc-video-backdrop video');
    assert.ok(video);
    assert.equal(video.getAttribute('data-ymc-video-paused'), '', 'paused video starts hidden');
    let played = 0;
    let paused = 0;
    video.play = () => { played += 1; return Promise.resolve(); };
    video.pause = () => { paused += 1; };
    app._syncVideoFromState();
    assert.equal(played, 0);
    assert.equal(paused, 1);

    env.win.navigator.mediaSession.playbackState = 'playing';
    app._syncVideoFromState();
    assert.equal(video.hasAttribute('data-ymc-video-paused'), false);
    assert.equal(played, 1);
  } finally {
    app.destroy();
    await cleanTrack(track.key);
  }
});

test('background panel offers video upload and previews the track video', async () => {
  const track = makeTrack(14);
  const { env, app } = await setup({ tracks: [track] });
  try {
    await app.assignTrackBackground(videoFile(env));
    app.openPanel('background');
    const root = app.ui.getShadowRoot();
    const input = root.querySelector('input[data-track-file-input]');
    assert.match(input.getAttribute('accept'), /video\/mp4/);
    assert.match(input.getAttribute('accept'), /video\/webm/);
    const preview = root.querySelector('video[data-track-bg-preview]');
    assert.ok(preview, 'video preview is rendered in the track dropzone');
    assert.equal(preview.getAttribute('src'), app.getViewState().trackVideoUrl);
    assert.ok(root.textContent.includes('видео'));
    assert.ok(root.textContent.includes('MP4'));
  } finally {
    app.destroy();
    assert.equal(env.doc.querySelector('ymc-video-backdrop[data-ymc-video-backdrop]'), null);
    assert.equal(env.doc.querySelector('ymc-backdrop video'), null);
    await cleanTrack(track.key);
  }
});
