import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { deleteBackgroundBlob, loadBackgroundBlob } from '../../src/plugin/background.js';
import {
  MemoryStorage,
  createTestEnv,
  makeFile,
  pressKey,
  shadowOf,
} from '../helpers/env.js';

async function waitFor(condition, timeoutMs = 2000) {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeoutMs) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function bgStyle(doc) {
  return doc.getElementById('ymc-bg')?.textContent ?? '';
}

test('setBackgroundFile stores the image and applies the fullscreen player CSS', async () => {
  await deleteBackgroundBlob();
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();

  const file = makeFile(env.win, [new Uint8Array([137, 80, 78, 71])], 'wall.png', 'image/png');
  await app.setBackgroundFile(file);

  const state = app.getViewState();
  assert.equal(state.hasImage, true);
  assert.equal(state.imageUrl, 'blob:test-2');
  assert.equal(state.background.meta.name, 'wall.png');
  assert.equal(state.background.meta.width, 64);
  assert.equal(state.background.meta.height, 32);
  assert.equal(state.background.meta.size, 4);

  const css = bgStyle(env.doc);
  assert.ok(css.includes('--ymc-bg-image:url("blob:test-2")'));
  assert.ok(css.includes('[class*="FullscreenPlayerDesktop_root"]'));
  assert.ok(!env.doc.documentElement.classList.contains('ymc-app-bg'));
  assert.ok(env.doc.querySelector('ymc-backdrop'));

  const stored = await loadBackgroundBlob();
  assert.ok(stored instanceof Blob);
  assert.equal(stored.size, 4);

  app.openPanel('background');
  const preview = shadowOf(app).querySelector('[data-bg-preview]');
  assert.ok(preview);
  assert.equal(preview.getAttribute('src'), 'blob:test-2');
  assert.equal(shadowOf(app).querySelector('[data-bg-preview]').getAttribute('data-bg-preview'), '');
});

test('background options toggle app-wide mode, fit, dim and remove CSS when both targets are off', async () => {
  await deleteBackgroundBlob();
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'wall.png'));

  app.setBackgroundOption({ showInApp: true });
  assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), true);
  assert.ok(bgStyle(env.doc).includes('ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;'));
  assert.ok(bgStyle(env.doc).includes('rgba(0,0,0,0.35)'));
  assert.equal(app.getViewState().appBgActive, true);

  app.setBackgroundOption({ fit: 'stretch', dim: 0.6 });
  assert.ok(bgStyle(env.doc).includes('100% 100%'));
  assert.ok(bgStyle(env.doc).includes('rgba(0,0,0,0.6)'));

  app.setBackgroundOption({ showInPlayer: false, showInApp: false });
  assert.equal(env.doc.getElementById('ymc-bg'), null);
  assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), false);
  assert.equal(app.getViewState().hasImage, true, 'the image itself is kept');
  assert.equal(app.getViewState().appBgActive, false);

  app.setBackgroundOption({ showInPlayer: true });
  assert.ok(bgStyle(env.doc).includes('FullscreenPlayerDesktop_root'));
});

test('UI file input, fit, toggles and dim range drive the controller', async () => {
  await deleteBackgroundBlob();
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  shadowOf(app).querySelector('[data-tab="background"]');
  shadowOf(app).querySelector('[data-action="tab"][data-tab="background"]').click();
  assert.equal(app.getViewState().activeTab, 'background');
  shadowOf(app).querySelector('[data-action="bg-source"][data-source="custom"]').click();

  const input = shadowOf(app).querySelector('[data-file-input]');
  Object.defineProperty(input, 'files', { value: [makeFile(env.win, [9, 9, 9], 'ui.png')], configurable: true });
  input.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  await waitFor(() => app.getViewState().hasImage);
  assert.ok(bgStyle(env.doc).includes('blob:test-2'));

  shadowOf(app).querySelector('input[data-bg="showInApp"]').click();
  assert.equal(app.getViewState().background.showInApp, true);
  assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), true);

  shadowOf(app).querySelector('[data-action="fit"][data-fit="contain"]').click();
  assert.ok(bgStyle(env.doc).includes('--ymc-bg-size:contain'));

  const dim = shadowOf(app).querySelector('input[data-range="dim"]');
  dim.value = '0.5';
  dim.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(shadowOf(app).querySelector('[data-range-value="dim"]').textContent, '50%');
  assert.ok(bgStyle(env.doc).includes('rgba(0,0,0,0.5)'));
  assert.equal(app.getViewState().background.dim, 0.5);
});

test('unsupported files and decode failures show an error and keep the previous background', async () => {
  await deleteBackgroundBlob();
  const storage = new MemoryStorage();
  const env = createTestEnv({ storage });
  const app = new Customizer(env.deps);
  await app.init();

  await app.setBackgroundFile(makeFile(env.win, ['hello'], 'notes.txt', 'text/plain'));
  assert.equal(app.getViewState().hasImage, false);
  assert.equal(env.doc.getElementById('ymc-bg'), null);
  assert.ok(shadowOf(app).querySelector('[data-notice]').textContent.includes('Неподдерживаемый формат'));
  assert.equal(await loadBackgroundBlob(), null);

  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'good.png'));
  assert.equal(app.getViewState().imageUrl, 'blob:test-2');

  const envBadDecode = createTestEnv({ storage, decodeFails: true });
  const app2 = new Customizer(envBadDecode.deps);
  await app2.init();
  await waitFor(() => app2.getViewState().hasImage);
  const beforeUrl = app2.getViewState().imageUrl;
  const beforeCss = bgStyle(envBadDecode.doc);

  await app2.setBackgroundFile(makeFile(envBadDecode.win, [4, 5, 6, 7], 'broken.png'));
  assert.equal(app2.getViewState().imageUrl, beforeUrl);
  assert.equal(bgStyle(envBadDecode.doc), beforeCss);
  assert.ok(shadowOf(app2).querySelector('[data-notice]').textContent.includes('Не удалось прочитать изображение'));
  assert.equal((await loadBackgroundBlob()).size, 3, 'old blob is untouched');
});

test('removeBackground clears CSS, IndexedDB and preview, and revokes object URLs', async () => {
  await deleteBackgroundBlob();
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'wall.png'));
  app.setBackgroundOption({ showInApp: true });
  const url = app.getViewState().imageUrl;

  await app.removeBackground();
  assert.equal(app.getViewState().hasImage, false);
  assert.equal(app.getViewState().imageUrl, null);
  assert.equal(env.doc.getElementById('ymc-bg'), null);
  assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), false);
  assert.ok(env.revoked.includes(url));
  assert.equal(await loadBackgroundBlob(), null);
  assert.equal(shadowOf(app).querySelector('[data-bg-preview]'), null);
  assert.equal(app.getViewState().background.meta, null);
});

test('blur range triggers the blur factory, swaps to the blurred URL and reverts at zero', async () => {
  await deleteBackgroundBlob();
  const env = createTestEnv();
  const app = new Customizer(env.deps);
  await app.init();
  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3], 'wall.png'));
  app.openPanel('background');

  const blur = shadowOf(app).querySelector('input[data-range="blur"]');
  blur.value = '12';
  blur.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  assert.equal(shadowOf(app).querySelector('[data-range-value="blur"]').textContent, '12 px');
  assert.equal(app.getViewState().background.blur, 12);
  await waitFor(() => bgStyle(env.doc).includes('--ymc-bg-image-blurred:url("blob:test-3")'));
  assert.ok(bgStyle(env.doc).includes('--ymc-bg-effective:var(--ymc-bg-image-blurred)'));
  assert.equal(env.blurCalls.length, 1);
  assert.equal(env.blurCalls[0].blurPx, 12);
  assert.equal(env.blurCalls[0].blob.size, 3);

  const blur2 = shadowOf(app).querySelector('input[data-range="blur"]');
  blur2.value = '0';
  blur2.dispatchEvent(new env.win.Event('input', { bubbles: true }));
  await waitFor(() => !bgStyle(env.doc).includes('--ymc-bg-image-blurred'));
  assert.ok(bgStyle(env.doc).includes('--ymc-bg-effective:var(--ymc-bg-image)'));
  assert.ok(env.revoked.includes('blob:test-3'));
});

test('transient IndexedDB load failure keeps saved background metadata and shows a non-fatal error', async () => {
  const saved = { name: 'saved.png', type: 'image/png', size: 10, width: 100, height: 50 };
  const storage = new MemoryStorage({
    'ymc.settings.v1': JSON.stringify({ background: { showInApp: true, fit: 'cover', dim: 0.5, blur: 0, meta: saved } }),
  });
  const env = createTestEnv({ storage });
  let openCalls = 0;
  const failingIdb = {
    open() {
      openCalls += 1;
      const request = {};
      queueMicrotask(() => {
        request.error = new Error('IDB temporarily blocked');
        request.onerror?.();
      });
      return request;
    },
  };
  const app = new Customizer({ ...env.deps, idb: failingIdb });
  await app.init();

  const state = app.getViewState();
  assert.equal(openCalls, 1);
  assert.equal(state.hasImage, false);
  assert.deepEqual(state.background.meta, saved, 'metadata must survive a transient read failure');
  assert.deepEqual(JSON.parse(storage.getItem('ymc.settings.v1')).background.meta, saved, 'storage must not forget the background');
  assert.equal(env.doc.getElementById('ymc-bg'), null);
  const notice = shadowOf(app).querySelector('[data-notice]');
  assert.ok(notice && /не удалось загрузить фон/i.test(notice.textContent), 'a clear non-fatal error is shown');

  app.selectPreset('midnight');
  assert.ok(env.doc.getElementById('ymc-theme').textContent.includes('#0a0f1f'), 'theme still works after the background load failure');
});

test('background and options are restored from storage and IndexedDB on the next init', async () => {
  await deleteBackgroundBlob();
  const storage = new MemoryStorage();
  const env1 = createTestEnv({ storage });
  const app1 = new Customizer(env1.deps);
  await app1.init();
  await app1.setBackgroundFile(makeFile(env1.win, [7, 7, 7, 7], 'saved.png'));
  app1.setBackgroundOption({ showInApp: true, dim: 0.55, fit: 'contain' });

  const env2 = createTestEnv({ storage });
  const app2 = new Customizer(env2.deps);
  await app2.init();
  const state = app2.getViewState();
  assert.equal(state.hasImage, true);
  assert.equal(state.background.meta.name, 'saved.png');
  assert.equal(state.background.showInApp, true);
  assert.equal(state.background.dim, 0.55);
  assert.equal(state.background.fit, 'contain');
  assert.equal(state.imageUrl, 'blob:test-1');
  assert.ok(bgStyle(env2.doc).includes('blob:test-1'));
  assert.ok(bgStyle(env2.doc).includes('--ymc-bg-size:contain'));
  assert.equal(env2.doc.documentElement.classList.contains('ymc-app-bg'), true);
  const stored = await loadBackgroundBlob();
  assert.equal(stored.size, 4);
});
