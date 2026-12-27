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

  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="view"]').click();
  const toggle = root.querySelector('input[data-general="autostart"]');
  assert.ok(toggle);
  assert.equal(toggle.checked, true);
  assert.ok(root.querySelector('[data-action="uninstall-customizer"]'));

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

test('"Убрать Customizer насовсем" sends the host uninstall command and disables autostart', async () => {
  const storage = createTestEnv().storage;
  const env = createTestEnv({ storage });
  const app = new Customizer({ ...env.deps, readTrack: () => null, fetchImpl: null, trackPollMs: 0 });
  await app.init();
  pressKey(env.win, 'KeyY', { ctrlKey: true, shiftKey: true });
  const root = shadowOf(app);
  root.querySelector('[data-action="tab"][data-tab="view"]').click();
  root.querySelector('[data-action="uninstall-customizer"]').click();

  const state = app.getViewState();
  assert.equal(state.general.autostart, false);
  assert.match(state.message.text, /Customizer убран/);
  const command = JSON.parse(storage.getItem(HOST_COMMAND_KEY));
  assert.equal(command.cmd, 'uninstall');
  assert.equal(typeof command.at, 'number');
  assert.equal(JSON.parse(storage.getItem(SETTINGS_KEY)).general.autostart, false);
  assert.equal(shadowOf(app).querySelector('input[data-general="autostart"]').checked, false);
  app.destroy();
});

function makeCliDeps(dir, overrides = {}) {
  const logs = [];
  const calls = { focus: [], close: [], count: [], launch: 0, supervise: [] };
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
    focusExisting: (opts) => { calls.focus.push(opts); return { once() {} }; },
    supervise: async (options) => { calls.supervise.push(options); fakeChild.emit('exit', 0); return { injected: true }; },
    ...overrides,
  };
  return { deps, logs, calls, fakeChild };
}

test('host polls plugin settings: syncs Startup shortcut, handles uninstall command and aborts the session', async () => {
  const dir = tempDir();
  const autoCalls = { write: [], sync: [], uninstall: [] };
  const fakeClient = {
    sent: [],
    async send(method, params) { this.sent.push({ method, params }); return {}; },
  };
  const { deps, logs, calls } = makeCliDeps(dir, {
    autostart: {
      writeAutostartEnabled: (stateDir, enabled) => { autoCalls.write.push([stateDir, enabled]); return true; },
      syncStartupShortcut: async (opts) => { autoCalls.sync.push(opts); return { enabled: opts.enabled }; },
      uninstallHostIntegration: async (opts) => { autoCalls.uninstall.push(opts); return {}; },
    },
    supervise: async (options) => {
      calls.supervise.push(options);
      await options.onPageSnapshot(JSON.stringify({ settings: JSON.stringify({ general: { autostart: false } }), command: null }), fakeClient);
      await options.onPageSnapshot(JSON.stringify({ settings: JSON.stringify({ general: { autostart: false } }), command: JSON.stringify({ cmd: 'uninstall', at: 5 }) }), fakeClient);
      return { injected: true };
    },
  });

  const code = await main(['--hidden'], deps);
  assert.equal(code, 0);
  const options = calls.supervise[0];
  assert.ok(options.pollPageMs > 0, 'host polls the page for settings');
  assert.equal(typeof options.onPageSnapshot, 'function');

  const stateDir = path.join(dir, 'YandexMusicCustomizer');
  assert.deepEqual(autoCalls.write, [[stateDir, false], [stateDir, false]], 'sync once, then uninstall writes the disabled state');
  assert.equal(autoCalls.sync.length, 1);
  assert.equal(autoCalls.sync[0].enabled, false);
  assert.equal(autoCalls.sync[0].stateDir, stateDir);
  assert.equal(autoCalls.sync[0].projectRoot.length > 0, true);
  assert.equal(autoCalls.uninstall.length, 1);
  assert.equal(autoCalls.uninstall[0].stateDir, stateDir);
  assert.ok(fakeClient.sent.some((m) => m.method === 'Runtime.evaluate' && m.params.expression.includes('ymc.hostCommand.v1') && m.params.expression.includes('ymc.hostReply.v1')));
  assert.ok(logs.some((line) => /Автозапуск вместе с Яндекс Музыкой отключён/.test(line)));
  assert.ok(logs.some((line) => /Customizer удалён/.test(line)));
  assert.ok(logs.some((line) => /после команды из Customizer/.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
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
      uninstallHostIntegration: async () => ({}),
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
      uninstallHostIntegration: async () => ({}),
    },
    isMusicRunning: async () => true,
  });
  const code = await main(['--watch', '--hidden'], deps);
  assert.equal(code, 0);
  assert.equal(calls.launch, 0);
  assert.ok(logs.some((line) => /Автозапуск отключён/.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
});
