import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Customizer } from '../../src/plugin/app.js';
import { HOST_COMMAND_KEY, SETTINGS_KEY, loadSettings } from '../../src/plugin/settings.js';
import { main } from '../../src/host/cli.js';
import { createTestEnv, pressKey, shadowOf } from '../helpers/env.js';

function tempDir(prefix = 'ymc-auto-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('autostart setting is on by default, can be disabled in the View tab and persists', async () => {
  const storage = createTestEnv().storage;
  const env = createTestEnv({ storage });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  assert.deepEqual(app.getViewState().general, { autostart: true });
  assert.deepEqual(loadSettings(storage).general, { autostart: true });
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).general.autostart, true, 'defaults are persisted on first launch so the host can create the Startup shortcut');

  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="view"]').click();
  const toggle = root.querySelector('input[data-general="autostart"]');
  assert.ok(toggle);
  assert.equal(toggle.checked, true);
  assert.ok(root.querySelector('[data-action="detach-customizer"]'));

  toggle.checked = false;
  toggle.dispatchEvent(new env.win.Event('change', { bubbles: true }));
  assert.equal(app.getViewState().general.autostart, false);
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).general.autostart, false);
  assert.match(app.getViewState().message.text, /Автозапуск отключён/);
  assert.equal(shadowOf(app).querySelector('input[data-general="autostart"]').checked, false);

  // Saved value survives a new instance and restart; enabling it back works.
  const app2 = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app2.init();
  assert.equal(app2.getViewState().general.autostart, false);
  assert.equal(app2.setAutostart(true), true);
  assert.equal(app2.getViewState().general.autostart, true);
  assert.match(app2.getViewState().message.text, /Автозапуск включён/);
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).general.autostart, true);

  // "Сбросить всё" returns autostart to the default (enabled).
  app2.setAutostart(false);
  await app2.resetAll();
  assert.equal(app2.getViewState().general.autostart, true);
  app.destroy();
  app2.destroy();
});

test('"Убрать Customizer из Яндекс Музыки" is reversible: sends the host detach command and disables autostart', async () => {
  const storage = createTestEnv().storage;
  const env = createTestEnv({ storage });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="view"]').click();
  const button = root.querySelector('[data-action="detach-customizer"]');
  assert.ok(button);
  assert.match(button.textContent, /Убрать Customizer из Яндекс Музыки/);
  button.click();

  const state = app.getViewState();
  assert.equal(state.general.autostart, false);
  assert.match(state.message.text, /убирается из Яндекс Музыки/);
  assert.match(state.message.text, /Запустить снова/);
  const command = JSON.parse(storage.getItem(HOST_COMMAND_KEY));
  assert.equal(command.cmd, 'detach');
  assert.equal(typeof command.at, 'number');
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).general.autostart, false);
  assert.equal(shadowOf(app).querySelector('input[data-general="autostart"]').checked, false);

  // The detach command is consumed once: a fresh plugin instance clears it on init so the
  // host does not detach again when the user relaunches Customizer later.
  const app2 = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app2.init();
  assert.equal(storage.getItem(HOST_COMMAND_KEY), null);
  assert.equal(app2.getViewState().general.autostart, false);
  app.destroy();
  app2.destroy();
});

function makeCliDeps(dir, overrides = {}) {
  const logs = [];
  const calls = { focus: [], close: [], count: [], launch: 0, launchPlain: [], supervise: [] };
  const logger = {
    log: (m) => logs.push(String(m)),
    error: (m) => logs.push(`ERROR ${m}`),
    warn: (m) => logs.push(`WARN ${m}`),
  };
  const fakeChild = new EventEmitter();
  fakeChild.unref = () => {};
  const deps = {
    env: { LOCALAPPDATA: dir },
    logger,
    notify: null,
    stdout: { write() {} },
    stderr: { write() {} },
    findYandexMusic: () => ({ exePath: 'C:\\Fake\\YM.exe', dir: 'C:\\Fake' }),
    closeRunningInstances: async (opts) => { calls.close.push(opts); return { matched: 0, remaining: 0 }; },
    countRunningInstances: async (opts) => { calls.count.push(opts); return 0; },
    getFreePort: async () => 9333,
    launchApp: () => { calls.launch += 1; return fakeChild; },
    launchPlainApp: (opts) => { calls.launchPlain.push(opts); return { once() {}, unref() {} }; },
    focusExisting: (opts) => { calls.focus.push(opts); return { once() {} }; },
    supervise: async (options) => { calls.supervise.push(options); fakeChild.emit('exit', 0); return { injected: true }; },
    ...overrides,
  };
  return { deps, logs, calls, fakeChild };
}

test('host polls plugin settings: disables autostart, then detaches by restarting Music without CDP', async () => {
  const dir = tempDir();
  const autoCalls = { write: [], sync: [] };
  const fakeClient = {
    injectedScriptId: 'script-1',
    sent: [],
    async send(method, params) { this.sent.push({ method, params }); return {}; },
  };
  const { deps, logs, calls } = makeCliDeps(dir, {
    autostart: {
      writeAutostartEnabled: (stateDir, enabled) => { autoCalls.write.push([stateDir, enabled]); return true; },
      syncStartupShortcut: async (opts) => { autoCalls.sync.push(opts); return { enabled: opts.enabled }; },
    },
    supervise: async (options) => {
      calls.supervise.push(options);
      await options.onPageSnapshot(JSON.stringify({ settings: JSON.stringify({ general: { autostart: false } }), command: null }), fakeClient);
      await options.onPageSnapshot(JSON.stringify({ settings: JSON.stringify({ general: { autostart: false } }), command: JSON.stringify({ cmd: 'detach', at: 5 }) }), fakeClient);
      return { injected: true };
    },
  });

  const code = await main(['--hidden'], deps);
  assert.equal(code, 0);
  const options = calls.supervise[0];
  assert.ok(options.pollPageMs > 0, 'host polls the page for settings');
  assert.equal(typeof options.onPageSnapshot, 'function');

  const expectedStateDir = path.join(dir, 'YandexMusicCustomizer');
  assert.deepEqual(autoCalls.write, [[expectedStateDir, false], [expectedStateDir, false]], 'autostart off, then detach keeps it off');
  assert.equal(autoCalls.sync.length, 2);
  assert.ok(autoCalls.sync.every((call) => call.enabled === false && call.stateDir === expectedStateDir));
  assert.ok(autoCalls.sync.every((call) => call.projectRoot.length > 0));

  // Detach removes the new-document injection rule, wipes the plugin traces from the Yandex
  // Music profile (localStorage ymc.*, IndexedDB ymc-assets, injected DOM), closes the
  // instrumented Music and starts a normal Music instance (no CDP) that outlives the host.
  const removed = fakeClient.sent.find((m) => m.method === 'Page.removeScriptToEvaluateOnNewDocument');
  assert.deepEqual(removed.params, { identifier: 'script-1' });
  const evaluated = fakeClient.sent.filter((m) => m.method === 'Runtime.evaluate');
  assert.equal(evaluated.length, 1);
  assert.equal(evaluated[0].params.awaitPromise, true);
  const wipeExpr = evaluated[0].params.expression;
  for (const needle of [
    'window.__YMC_APP__.destroy',
    "key.indexOf('ymc.') === 0",
    "indexedDB.deleteDatabase('ymc-assets')",
    "document.querySelectorAll('.ymc-lyrics-open')",
    "delete window.__YMC_APP__",
  ]) {
    assert.ok(wipeExpr.includes(needle), `trace wipe expression includes ${needle}`);
  }
  assert.equal(calls.close.length, 2, 'startup check + close during detach');
  assert.equal(calls.close[1].timeoutMs, 3000);
  assert.deepEqual(calls.launchPlain, [{ exePath: 'C:\\Fake\\YM.exe' }]);

  assert.ok(logs.some((line) => /Автозапуск вместе с Яндекс Музыкой отключён/.test(line)));
  assert.ok(logs.some((line) => /Следы Customizer в профиле Яндекс Музыки удалены/.test(line)));
  assert.ok(logs.some((line) => /Убрать Customizer из Яндекс Музыки/.test(line)));
  assert.ok(logs.some((line) => /Музыка перезапущена без плагина/.test(line)));
  assert.ok(logs.some((line) => /после команды из Customizer/.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('TRACE_WIPE_EXPRESSION wipes plugin storage, IndexedDB, DOM and globals but keeps other data', async () => {
  const { TRACE_WIPE_EXPRESSION } = await import('../../src/host/cli.js');
  const removed = [];
  const dbRequests = [];
  const destroyed = [];
  const store = new Map([
    ['ymc.settings.v1', '{}'],
    ['ymc.hostCommand.v1', '{}'],
    ['ymc.hostReply.v1', '{}'],
    ['other.app', 'keep-me'],
  ]);
  const localStorage = {};
  const writeStore = () => {
    for (const key of Object.keys(localStorage)) delete localStorage[key];
    for (const [key, value] of store) localStorage[key] = value;
  };
  writeStore();
  Object.defineProperties(localStorage, {
    getItem: { value: (key) => (store.has(key) ? store.get(key) : null) },
    removeItem: { value: (key) => { store.delete(key); delete localStorage[key]; } },
  });
  const created = [];
  const createNode = (name) => ({ name, get removed() { return created.includes(name); }, remove() { if (!created.includes(name)) created.push(name); } });
  const nodes = [createNode('ymc-customizer'), createNode('style#ymc-theme'), createNode('ymc-backdrop')];
  const document = {
    querySelectorAll: () => nodes.filter((node) => !node.removed),
    documentElement: { classList: { remove() {} } },
  };
  const indexedDB = {
    deleteDatabase: (name) => {
      dbRequests.push(name);
      const request = {};
      setTimeout(() => request.onsuccess && request.onsuccess(), 0);
      return request;
    },
  };
  const window = { __YMC_APP__: { destroy: () => destroyed.push(true) }, __YMC_LOADED__: true };
  const sandbox = { window, document, localStorage, indexedDB, setTimeout, Object };
  const fn = new Function('window', 'document', 'localStorage', 'indexedDB', 'setTimeout', 'Object', `return ${TRACE_WIPE_EXPRESSION}`);
  const count = await fn(sandbox.window, sandbox.document, sandbox.localStorage, sandbox.indexedDB, sandbox.setTimeout, sandbox.Object);
  assert.equal(count, 3);
  assert.deepEqual([...store.keys()], ['other.app']);
  assert.deepEqual(dbRequests, ['ymc-assets']);
  assert.equal(destroyed.length, 1);
  assert.equal(created.length, 3);
  assert.equal('__YMC_APP__' in window, false);
  assert.equal('__YMC_LOADED__' in window, false);
});

test('profile/test sessions never monitor or modify the real Startup autostart', async () => {
  const dir = tempDir();
  const profile = tempDir('ymc-profile-');
  const { deps, calls } = makeCliDeps(dir);
  const code = await main(['--profile', profile, '--hidden'], deps);
  assert.equal(code, 0);
  assert.equal(calls.supervise.length, 1);
  assert.equal(calls.supervise[0].pollPageMs, 0);
  assert.equal(calls.supervise[0].onPageSnapshot, null);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(profile, { recursive: true, force: true });
});

test('watch mode waits for Music, auto-launches it with the plugin and stops on SIGINT', async () => {
  const dir = tempDir();
  const signalTarget = new EventEmitter();
  let musicChecks = 0;
  const { deps, logs, calls } = makeCliDeps(dir, {
    signalTarget,
    watchPollMs: 0,
    watchAfterSessionMs: 0,
    delay: async () => {},
    isMusicRunning: async () => {
      musicChecks += 1;
      if (musicChecks === 1) return true;
      signalTarget.emit('SIGINT');
      return false;
    },
    autostart: {
      readAutostartEnabled: () => true,
      writeAutostartEnabled: () => true,
      syncStartupShortcut: async () => ({ enabled: true }),
    },
  });
  const code = await main(['--watch', '--hidden'], deps);
  assert.equal(code, 0);
  assert.equal(calls.launch, 1, 'Music is relaunched once with CDP');
  assert.equal(calls.close.length, 1);
  assert.ok(calls.supervise.length === 1);
  assert.ok(calls.supervise[0].pollPageMs > 0);
  assert.ok(logs.some((line) => /Наблюдатель запущен/.test(line)));
  assert.ok(logs.some((line) => /Обнаружен запуск Яндекс Музыки/.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('watch mode exits immediately when autostart was disabled in the settings', async () => {
  const dir = tempDir();
  const { deps, logs, calls } = makeCliDeps(dir, {
    autostart: {
      readAutostartEnabled: () => false,
      writeAutostartEnabled: () => true,
      syncStartupShortcut: async () => ({ enabled: false }),
    },
    isMusicRunning: async () => true,
  });
  const code = await main(['--watch', '--hidden'], deps);
  assert.equal(code, 0);
  assert.equal(calls.launch, 0);
  assert.ok(logs.some((line) => /Автозапуск отключён/.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
});
