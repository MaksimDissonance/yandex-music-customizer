import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {
  ALLOWED_BACKGROUND_TYPES,
  MAX_BACKGROUND_BYTES,
  validateBackgroundFile,
  decodeImageFile,
  createBlurredImageBlob,
  saveBackgroundBlob,
  loadBackgroundBlob,
  deleteBackgroundBlob,
  saveAssetBlob,
  loadAssetBlob,
  deleteAssetBlob,
  trackAssetKey,
  backgroundCss,
} from '../../src/plugin/background.js';

const META = { name: 'wall.png', type: 'image/png', size: 1234, width: 1920, height: 1080 };

function bg(overrides = {}) {
  return {
    showInPlayer: true,
    showInApp: false,
    fit: 'cover',
    dim: 0.35,
    blur: 0,
    meta: META,
    ...overrides,
  };
}

test('validateBackgroundFile accepts allowed raster types and enforces the 30 MB limit', () => {
  assert.equal(ALLOWED_BACKGROUND_TYPES.has('image/png'), true);
  assert.deepEqual(validateBackgroundFile({ type: 'image/png', size: 100 }), { ok: true });
  assert.deepEqual(validateBackgroundFile({ type: 'image/gif', size: 100 }), { ok: true });
  assert.equal(validateBackgroundFile({ type: 'image/svg+xml', size: 100 }).ok, false);
  assert.equal(validateBackgroundFile({ type: 'text/plain', size: 100 }).ok, false);
  assert.equal(validateBackgroundFile({ type: 'image/png', size: MAX_BACKGROUND_BYTES + 1 }).ok, false);
  assert.equal(validateBackgroundFile({ type: 'image/png', size: 0 }).ok, false);
  assert.equal(validateBackgroundFile(null).ok, false);
});

test('decodeImageFile resolves dimensions and always revokes its object URL', async () => {
  class GoodImage {
    set src(value) {
      this.naturalWidth = 64;
      this.naturalHeight = 32;
      queueMicrotask(() => this.onload());
    }
  }
  class BadImage {
    set src(value) {
      queueMicrotask(() => this.onerror());
    }
  }
  const revoked = [];
  const deps = { createObjectURL: () => 'blob:decode', revokeObjectURL: (u) => revoked.push(u) };
  const info = await decodeImageFile({ type: 'image/png' }, { ...deps, ImageCtor: GoodImage });
  assert.deepEqual(info, { width: 64, height: 32 });
  await assert.rejects(() => decodeImageFile({ type: 'image/png' }, { ...deps, ImageCtor: BadImage }));
  assert.deepEqual(revoked, ['blob:decode', 'blob:decode']);
});

test('createBlurredImageBlob bakes blur into a canvas copy and degrades to null on errors', async () => {
  assert.equal(await createBlurredImageBlob(new Blob(['x']), 0), null);

  const ctx = { filter: 'none', drawn: 0, drawImage() { this.drawn += 1; } };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb, type) => cb(new Blob(['webp'], { type })),
  };
  let closed = false;
  const result = await createBlurredImageBlob(new Blob(['x']), 12, {
    createImageBitmap: async () => ({ width: 4000, height: 2000, close: () => { closed = true; } }),
    createCanvas: () => canvas,
  });
  assert.ok(result instanceof Blob);
  assert.equal(result.type, 'image/webp');
  assert.equal(ctx.filter, 'blur(12px)');
  assert.equal(ctx.drawn, 1);
  assert.equal(Math.max(canvas.width, canvas.height), 2560);
  assert.equal(closed, true);

  const failed = await createBlurredImageBlob(new Blob(['x']), 8, {
    createImageBitmap: async () => { throw new Error('nope'); },
  });
  assert.equal(failed, null);
});

test('createBlurredImageBlob supports OffscreenCanvas convertToBlob without callback toBlob', async () => {
  const ctx = { filter: 'none', drawImage() {} };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    convertToBlob: async ({ type }) => new Blob(['offscreen'], { type }),
  };
  const result = await createBlurredImageBlob(new Blob(['x']), 10, {
    createImageBitmap: async () => ({ width: 100, height: 50 }),
    createCanvas: () => canvas,
  });
  assert.ok(result instanceof Blob);
  assert.equal(result.type, 'image/webp');
  assert.equal(ctx.filter, 'blur(10px)');
});

test('IndexedDB helpers round-trip a background blob', async () => {
  await deleteBackgroundBlob();
  assert.equal(await loadBackgroundBlob(), null);
  const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });
  await saveBackgroundBlob(blob);
  const loaded = await loadBackgroundBlob();
  assert.ok(loaded instanceof Blob);
  assert.equal(loaded.size, 4);
  assert.equal(loaded.type, 'image/png');
  await deleteBackgroundBlob();
  assert.equal(await loadBackgroundBlob(), null);
});

test('generic asset store keeps per-track blobs separate from the global background', async () => {
  const keyA = trackAssetKey('ms|A');
  const keyB = trackAssetKey('ms|B');
  await deleteAssetBlob(keyA);
  await deleteAssetBlob(keyB);
  await saveBackgroundBlob(new Blob(['global'], { type: 'image/png' }));
  await saveAssetBlob(keyA, new Blob(['track-a'], { type: 'image/png' }));
  await saveAssetBlob(keyB, new Blob(['track-b'], { type: 'image/png' }));
  assert.equal((await loadBackgroundBlob()).size, 6);
  assert.equal((await loadAssetBlob(keyA)).size, 7);
  assert.equal((await loadAssetBlob(keyB)).size, 7);
  await deleteAssetBlob(keyA);
  assert.equal(await loadAssetBlob(keyA), null);
  assert.equal((await loadAssetBlob(keyB)).size, 7);
  assert.equal((await loadBackgroundBlob()).size, 6);
  await deleteAssetBlob(keyB);
  await deleteBackgroundBlob();
});

test('backgroundCss returns null without meta, image or enabled targets', () => {
  assert.equal(backgroundCss({ background: bg({ meta: null }), imageUrl: 'blob:a' }), null);
  assert.equal(backgroundCss({ background: bg(), imageUrl: null }), null);
  assert.equal(backgroundCss({ background: bg({ showInPlayer: false, showInApp: false }), imageUrl: 'blob:a' }), null);
});

test('backgroundCss builds fullscreen rules with fit, dim and blurred variant', () => {
  const css = backgroundCss({ background: bg(), imageUrl: 'blob:a' });
  assert.ok(css.includes('--ymc-bg-image:url("blob:a")'));
  assert.ok(css.includes('--ymc-bg-dim:rgba(0,0,0,0.35)'));
  assert.ok(css.includes('--ymc-bg-size:cover'));
  assert.ok(css.includes('--ymc-bg-effective:var(--ymc-bg-image)'));
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"]'));
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"] [class*="SyncLyrics_content"]::after{display:none!important;}'), 'the lyrics mode bottom fade must not paint a grey band over the cover');
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"] [class*="SyncLyrics_content"]{-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;}'), 'lyrics fade out smoothly via a mask instead of a solid band');
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]::before,[class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]::after{display:none!important;}'), 'the play queue fixed-color top/bottom fades must not paint grey bands over the cover');
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]{-webkit-mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;}'), 'queue content fades out via a mask instead');
  assert.ok(css.includes('background-image:linear-gradient(var(--ymc-bg-dim),var(--ymc-bg-dim)),var(--ymc-bg-effective)!important'));
  assert.ok(!css.includes('html.ymc-app-bg'));

  const blurred = backgroundCss({
    background: bg({ fit: 'contain', dim: 0.6 }),
    imageUrl: 'blob:a',
    blurredUrl: 'blob:blur',
  });
  assert.ok(blurred.includes('--ymc-bg-image-blurred:url("blob:blur")'));
  assert.ok(blurred.includes('--ymc-bg-effective:var(--ymc-bg-image-blurred)'));
  assert.ok(blurred.includes('--ymc-bg-size:contain'));
  assert.ok(blurred.includes('--ymc-bg-dim:rgba(0,0,0,0.6)'));
});

test('backgroundCss app-wide mode uses backdrop and translucent tokens', () => {
  const themeColors = { accent: '#7aa2ff', background: '#0a0f1f', panel: '#131c33', text: '#e8eeff' };
  const css = backgroundCss({
    background: bg({ showInApp: true, showInPlayer: false, fit: 'stretch', dim: 0.5 }),
    imageUrl: 'blob:a',
    themeColors,
  });
  assert.ok(css.includes('ymc-backdrop{display:none;}'));
  assert.ok(css.includes('ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;'));
  assert.ok(css.includes('--ymc-bg-size:100% 100%'));
  assert.ok(css.includes('html.ymc-app-bg,html.ymc-app-bg body,html.ymc-app-bg .ym-dark-theme,html.ymc-app-bg .ym-light-theme{background-color:transparent!important;}'));
  assert.ok(css.includes('.ym-dark-theme, .ym-light-theme'), 'translucent tokens must override the body theme classes');
  assert.ok(css.includes('--ym-background-color-primary-enabled-basic:rgba(10,15,31,0.16)!important'));
  assert.ok(css.includes('--ym-background-color-primary-enabled-content:rgba(19,28,51,0.4)!important'));
  assert.ok(css.includes('--ym-background-color-primary-enabled-player:rgba(19,28,51,0.6)!important'));
  assert.ok(css.includes('--ym-background-color-primary-enabled-header:rgba(19,28,51,0.28)!important'));
  assert.ok(css.includes('--ym-background-color-primary-enabled-popover:rgba(19,28,51,0.82)!important'));
  assert.ok(css.includes('--ym-background-color-primary-enabled-menu:rgba(19,28,51,0.82)!important'));
  assert.ok(css.includes('*{--player-average-color-background:rgba(19,28,51,0.55)!important;}'), 'player bar becomes translucent instead of the opaque cover color even in a dark palette');
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"]'), 'app-wide mode also covers the fullscreen player');
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"] [class*="SyncLyrics_content"]::after{display:none!important;}'));

  const lightSystem = backgroundCss({
    background: bg({ showInApp: true, showInPlayer: false }),
    imageUrl: 'blob:a',
    prefersLight: true,
  });
  assert.ok(lightSystem.includes('--ym-background-color-primary-enabled-basic:rgba(245,245,245,0.16)!important'));
  assert.ok(lightSystem.includes('*{--player-average-color-background:rgba(255,255,255,0.55)!important;}'));

  const lightTheme = backgroundCss({
    background: bg({ showInApp: true, showInPlayer: false }),
    imageUrl: 'blob:a',
    themeColors: { accent: '#5b4bdb', background: '#f4f4f8', panel: '#ffffff', text: '#17171f' },
  });
  assert.ok(lightTheme.includes('--ym-background-color-primary-enabled-content:rgba(255,255,255,0.4)!important'));
  assert.ok(lightTheme.includes('*{--player-average-color-background:rgba(255,255,255,0.55)!important;}'));
});

test('backgroundCss app-wide mode clears every layout layer that would hide the backdrop', () => {
  const css = backgroundCss({
    background: bg({ showInApp: true, showInPlayer: false }),
    imageUrl: 'blob:a',
  });
  assert.ok(
    css.includes('html.ymc-app-bg [class*="CommonLayout_root"]{background-color:transparent!important;background-image:none!important;}'),
    'root layout must not dim the backdrop',
  );
  assert.ok(
    css.includes('html.ymc-app-bg [class*="Header_backdrop"],html.ymc-app-bg [class*="averageColorBackground"]{background-image:none!important;}'),
    'cover-derived page gradients and sticky header fades must be removed',
  );
  assert.ok(
    css.includes('html.ymc-app-bg [class*="VibeWidgetAnimation_root"]{display:none!important;}'),
    'the Vibe animation canvas must not cover the backdrop',
  );
  assert.ok(
    css.includes('html.ymc-app-bg [class*="TrackModal_root"]{backdrop-filter:blur(24px) saturate(1.15);'),
    'the translucent track side sheet blurs the content behind it',
  );
  assert.ok(
    css.includes('[class*="FullscreenPlayerDesktop_root"]{background-color:transparent!important;'),
    'fullscreen player shows the background image even when only app-wide mode is on',
  );
});
