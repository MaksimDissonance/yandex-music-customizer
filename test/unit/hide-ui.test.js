import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { deleteBackgroundBlob, loadBackgroundBlob } from '../../src/plugin/background.js';
import { hiddenCss, isValidSelector } from '../../src/plugin/hide.js';
import {
  MemoryStorage,
  createTestEnv,
  makeFile,
  pressKey,
  shadowOf,
} from '../helpers/env.js';

const HTML = `
  <div id="app">
    <button aria-label="Спрятать меня">x</button>
    <button aria-label="Другая кнопка">y</button>
  </div>`;

async function initApp(options = {}) {
  await deleteBackgroundBlob();
  const env = createTestEnv({ html: HTML, ...options });
  const app = new Customizer(env.deps);
  await app.init();
  return { env, app };
}

function click(win, el) {
  el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function hiddenStyle(doc) {
  return doc.getElementById('ymc-hidden')?.textContent ?? null;
}

test('picker hides a clicked button, lists it, toggles it and deletes it', async () => {
  const { env, app } = await initApp();
  const target = env.doc.querySelector('button[aria-label="Спрятать меня"]');
  target.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 30, right: 110, bottom: 50 });
  app.openPanel('buttons');

  shadowOf(app).querySelector('[data-action="pick-start"]').click();
  assert.equal(app.getViewState().picking, true);
  assert.equal(app.getViewState().panelOpen, false);
  assert.ok(shadowOf(app).querySelector('[data-pick-hint]'));
  assert.equal(shadowOf(app).querySelector('[data-trigger]'), null);

  target.dispatchEvent(new env.win.Event('pointermove', { bubbles: true }));
  const box = shadowOf(app).querySelector('[data-pick-box]');
  assert.equal(box.style.display, 'block');
  assert.equal(box.style.left, '10px');
  assert.equal(box.style.width, '100px');

  click(env.win, target);
  let state = app.getViewState();
  assert.equal(state.picking, false);
  assert.equal(state.panelOpen, true);
  assert.equal(state.activeTab, 'buttons');
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].label, 'Спрятать меня');
  assert.equal(state.entries[0].selector, 'button[aria-label="Спрятать меня"]');
  assert.equal(state.entries[0].enabled, true);
  assert.equal(hiddenStyle(env.doc), 'button[aria-label="Спрятать меня"]{display:none!important;}');
  assert.equal(shadowOf(app).querySelector('[data-pick-hint]'), null);
  assert.equal(shadowOf(app).querySelector('.entry-label').textContent, 'Спрятать меня');
  assert.ok(shadowOf(app).querySelector('.entry-selector').textContent.includes('aria-label'));
  assert.ok(shadowOf(app).querySelector('[data-notice]').textContent.includes('Спрятать меня'));

  shadowOf(app).querySelector('[data-action="entry-toggle"]').click();
  state = app.getViewState();
  assert.equal(state.entries[0].enabled, false);
  assert.equal(hiddenStyle(env.doc), null);

  shadowOf(app).querySelector('[data-action="entry-toggle"]').click();
  state = app.getViewState();
  assert.equal(state.entries[0].enabled, true);
  assert.ok(hiddenStyle(env.doc).includes('button[aria-label="Спрятать меня"]'));

  shadowOf(app).querySelector('[data-action="entry-delete"]').click();
  state = app.getViewState();
  assert.equal(state.entries.length, 0);
  assert.equal(hiddenStyle(env.doc), null);
  assert.ok(shadowOf(app).querySelector('.empty'));
});

test('Escape during picking cancels without hiding anything and reopens the buttons tab', async () => {
  const { env, app } = await initApp();
  const target = env.doc.querySelector('button[aria-label="Спрятать меня"]');
  app.startPicking();
  pressKey(env.win, 'Escape', { key: 'Escape' });
  const state = app.getViewState();
  assert.equal(state.picking, false);
  assert.equal(state.panelOpen, true);
  assert.equal(state.activeTab, 'buttons');
  assert.equal(state.entries.length, 0);
  assert.equal(hiddenStyle(env.doc), null);
  click(env.win, target);
  assert.equal(app.getViewState().entries.length, 0, 'picker listeners are gone after Escape');
});

test('picking ignores the plugin host, backdrop and oversized containers', async () => {
  const { env, app } = await initApp();
  app.startPicking();
  const host = env.doc.querySelector('ymc-customizer');
  const backdrop = env.doc.querySelector('ymc-backdrop');
  const big = env.doc.createElement('div');
  big.setAttribute('aria-label', 'Огромный блок');
  big.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1200, height: 700, right: 1200, bottom: 700 });
  env.doc.body.appendChild(big);

  click(env.win, host);
  click(env.win, backdrop);
  click(env.win, big);
  assert.equal(app.getViewState().picking, true, 'picker stays active after forbidden clicks');
  assert.equal(app.getViewState().entries.length, 0);
  assert.equal(hiddenStyle(env.doc), null);

  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  assert.equal(app.getViewState().picking, false);
  assert.equal(app.getViewState().panelOpen, true);
});

test('picker hides an element whose accessible name contains CSS-hostile braces and angle brackets', async () => {
  const html = '<div id="app"><button aria-label="Like {this} <now>">x</button></div>';
  const storage = new MemoryStorage();
  const env = createTestEnv({ html, storage });
  const app = new Customizer(env.deps);
  await app.init();
  app.startPicking();
  click(env.win, env.doc.querySelector('button'));

  const state = app.getViewState();
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].label, 'Like {this} <now>');
  const selector = state.entries[0].selector;
  assert.equal(isValidSelector(selector, env.doc), true);
  assert.equal(env.doc.querySelector(selector), env.doc.querySelector('button'));
  assert.equal(hiddenCss(state.entries, env.doc), `${selector}{display:none!important;}`);
  const style = env.doc.getElementById('ymc-hidden');
  assert.ok(style, 'hidden style is actually created, not silently skipped');
  assert.equal(style.textContent, `${selector}{display:none!important;}`);

  const env2 = createTestEnv({ html, storage });
  const app2 = new Customizer(env2.deps);
  await app2.init();
  assert.equal(app2.getViewState().entries.length, 1);
  assert.ok(env2.doc.getElementById('ymc-hidden'));
});

test('hidden entries persist and are re-applied on the next init', async () => {
  const storage = new MemoryStorage();
  const first = await initApp({ storage });
  first.app.startPicking();
  click(first.env.win, first.env.doc.querySelector('button[aria-label="Спрятать меня"]'));
  assert.equal(first.app.getViewState().entries.length, 1);

  const env2 = createTestEnv({ html: HTML, storage });
  const app2 = new Customizer(env2.deps);
  await app2.init();
  assert.equal(app2.getViewState().entries.length, 1);
  assert.equal(hiddenStyle(env2.doc), 'button[aria-label="Спрятать меня"]{display:none!important;}');
});

test('resetAll clears theme, background, hidden entries and storage', async () => {
  const storage = new MemoryStorage();
  const { env, app } = await initApp({ storage });
  app.selectPreset('midnight');
  await app.setBackgroundFile(makeFile(env.win, [1, 2, 3, 4], 'wall.png'));
  app.setBackgroundOption({ showInApp: true });
  app.startPicking();
  click(env.win, env.doc.querySelector('button[aria-label="Спрятать меня"]'));

  assert.ok(env.doc.getElementById('ymc-theme'));
  assert.ok(env.doc.getElementById('ymc-bg'));
  assert.ok(env.doc.getElementById('ymc-hidden'));
  assert.ok(env.doc.documentElement.classList.contains('ymc-app-bg'));

  await app.resetAll();
  const state = app.getViewState();
  assert.equal(state.theme.mode, 'original');
  assert.equal(state.entries.length, 0);
  assert.equal(state.hasImage, false);
  assert.equal(state.background.meta, null);
  assert.equal(state.background.showInApp, false);
  assert.equal(env.doc.getElementById('ymc-theme'), null);
  assert.equal(env.doc.getElementById('ymc-bg'), null);
  assert.equal(env.doc.getElementById('ymc-hidden'), null);
  assert.equal(env.doc.documentElement.classList.contains('ymc-app-bg'), false);
  assert.equal(await loadBackgroundBlob(), null);

  const app2 = new Customizer({ ...createTestEnv({ html: HTML, storage }).deps });
  await app2.init();
  assert.equal(app2.getViewState().theme.mode, 'original');
  assert.equal(app2.getViewState().entries.length, 0);
  assert.equal(app2.getViewState().hasImage, false);
});
