import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from '../../src/host/args.js';
import { findYandexMusic } from '../../src/host/appLocator.js';
import { buildLaunchArgs, launchApp, countImageInstances } from '../../src/host/processControl.js';
import { createSessionStore, isProcessAlive } from '../../src/host/session.js';
import { createLogger } from '../../src/host/log.js';
import { fetchPageTarget, waitForPageTarget, connectCdp, injectSource } from '../../src/host/cdp.js';
import { buildVbs } from '../../scripts/install-shortcut.mjs';
import {
  STARTUP_SHORTCUT_NAME,
  autostartStatePath,
  buildVbs as buildVbsFromAutostart,
  readAutostartEnabled,
  startupShortcutPath,
  syncStartupShortcut,
  uninstallHostIntegration,
  watchVbsPath,
  writeAutostartEnabled,
  writeVbsFile,
} from '../../src/host/autostart.js';

function tempDir(prefix = 'ymc-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('parseArgs returns defaults and parses every flag', () => {
  assert.deepEqual(parseArgs([]), {
    profile: null,
    port: null,
    app: null,
    attach: null,
    noRestart: false,
    stateDir: null,
    hidden: false,
    watch: false,
    timeout: 30000,
    help: false,
  });
  assert.equal(parseArgs(['--watch', '--hidden']).watch, true);
  assert.equal(parseArgs(['--watch', '--hidden']).hidden, true);

  const opts = parseArgs([
    '--profile', 'C:\\Temp\\ym profile',
    '--port=9333',
    '--app', 'C:\\YM\\music.exe',
    '--attach', '9444',
    '--no-restart',
    '--state-dir', 'C:\\Temp\\state',
    '--hidden',
    '--timeout', '5000',
  ]);
  assert.equal(opts.profile, 'C:\\Temp\\ym profile');
  assert.equal(opts.port, 9333);
  assert.equal(opts.app, 'C:\\YM\\music.exe');
  assert.equal(opts.attach, 9444);
  assert.equal(opts.noRestart, true);
  assert.equal(opts.stateDir, 'C:\\Temp\\state');
  assert.equal(opts.hidden, true);
  assert.equal(opts.timeout, 5000);
  assert.equal(parseArgs(['--help']).help, true);

  assert.throws(() => parseArgs(['--port', '0']));
  assert.throws(() => parseArgs(['--port', '70000']));
  assert.throws(() => parseArgs(['--attach', 'abc']));
  assert.throws(() => parseArgs(['--timeout', '10']));
  assert.throws(() => parseArgs(['--profile']));
  assert.throws(() => parseArgs(['--mystery']));
});

test('findYandexMusic picks the largest non-uninstall exe next to resources/app.asar', () => {
  const root = tempDir();
  const wrongDir = path.join(root, 'Programs', 'YandexMusic');
  fs.mkdirSync(path.join(wrongDir, 'resources'), { recursive: true });
  fs.writeFileSync(path.join(wrongDir, 'resources', 'app.asar'), '');
  fs.writeFileSync(path.join(wrongDir, 'small.exe'), Buffer.alloc(10));
  fs.writeFileSync(path.join(wrongDir, 'music.exe'), Buffer.alloc(50));
  fs.writeFileSync(path.join(wrongDir, 'Uninstall music.exe'), Buffer.alloc(100));

  const other = path.join(root, 'Programs', 'OtherMusic');
  fs.mkdirSync(path.join(other, 'resources'), { recursive: true });
  fs.writeFileSync(path.join(other, 'resources', 'app.asar'), '');
  fs.writeFileSync(path.join(other, 'huge.exe'), Buffer.alloc(1000));

  const found = findYandexMusic({ env: { LOCALAPPDATA: root }, minExeBytes: 20 });
  assert.equal(found.dir, wrongDir);
  assert.equal(found.exePath, path.join(wrongDir, 'music.exe'));

  const explicit = findYandexMusic({ env: { YMC_YM_PATH: path.join(wrongDir, 'small.exe') }, minExeBytes: 1 });
  assert.equal(explicit.exePath, path.join(wrongDir, 'small.exe'));

  const viaDir = findYandexMusic({ env: { YMC_YM_PATH: wrongDir }, minExeBytes: 20 });
  assert.equal(viaDir.exePath, path.join(wrongDir, 'music.exe'));

  assert.throws(() => findYandexMusic({ env: { LOCALAPPDATA: path.join(root, 'missing') } }), /не найдена/i);

  fs.rmSync(root, { recursive: true, force: true });
});

test('buildLaunchArgs exposes debugging only on localhost and adds profile when given', () => {
  assert.deepEqual(buildLaunchArgs({ port: 9333, profile: null }), [
    '--remote-debugging-port=9333',
    '--remote-allow-origins=http://127.0.0.1:9333',
  ]);
  assert.deepEqual(buildLaunchArgs({ port: 9333, profile: 'C:\\Temp\\ym profile' }), [
    '--remote-debugging-port=9333',
    '--remote-allow-origins=http://127.0.0.1:9333',
    '--user-data-dir=C:\\Temp\\ym profile',
  ]);
});

test('launchApp unrefs the GUI process so a stopped host can exit while Music keeps running', () => {
  let unrefCalls = 0;
  let captured = null;
  const fakeChild = { unref() { unrefCalls += 1; } };
  const result = launchApp(
    { exePath: 'C:\\Fake\\music.exe', port: 9333, profile: 'C:\\Temp\\p' },
    {
      spawnImpl: (exe, args, options) => {
        captured = { exe, args, options };
        return fakeChild;
      },
    },
  );
  assert.equal(result, fakeChild);
  assert.equal(unrefCalls, 1);
  assert.equal(captured.exe, 'C:\\Fake\\music.exe');
  assert.deepEqual(captured.args, [
    '--remote-debugging-port=9333',
    '--remote-allow-origins=http://127.0.0.1:9333',
    '--user-data-dir=C:\\Temp\\p',
  ]);
  assert.equal(captured.options.stdio, 'ignore');
});

test('isProcessAlive handles missing pids, success and EPERM', () => {
  assert.equal(isProcessAlive(0), false);
  assert.equal(isProcessAlive(-5), false);
  assert.equal(isProcessAlive(123, () => true), true);
  assert.equal(isProcessAlive(123, () => { throw Object.assign(new Error('nope'), { code: 'ESRCH' }); }), false);
  assert.equal(isProcessAlive(123, () => { throw Object.assign(new Error('denied'), { code: 'EPERM' }); }), true);
});

test('session store detects active locks, startup grace, stale locks and releases only its own', async () => {
  const dir = tempDir();
  const dead = { isAliveImpl: () => false, probeImpl: async () => false };
  const store = createSessionStore(dir, {
    pid: 111,
    isAliveImpl: () => true,
    probeImpl: async () => false,
    now: () => 1_000_000,
  });
  const first = await store.acquire({ port: 9333, profile: null, exePath: 'C:\\YM\\music.exe' });
  assert.equal(first.acquired, true);
  assert.ok(fs.existsSync(store.lockPath));
  assert.equal(JSON.parse(fs.readFileSync(store.lockPath, 'utf8')).port, 9333);

  // Another live host within the startup grace window blocks a second acquire even if the port is not up yet.
  const other = createSessionStore(dir, {
    pid: 222,
    isAliveImpl: () => true,
    probeImpl: async () => false,
    now: () => 1_000_000 + 5_000,
  });
  const second = await other.acquire({ port: 9334, profile: null, exePath: 'x' });
  assert.equal(second.acquired, false);
  assert.equal(second.existing.pid, 111);
  assert.equal(other.release(), false, 'cannot release another process lock');

  // Probe success keeps it active even after the grace period.
  const probed = createSessionStore(dir, { pid: 333, isAliveImpl: () => true, probeImpl: async () => true, now: () => 2_000_000 });
  assert.equal(await probed.isActive(), true);

  // Live pid with no port after the grace period is stale and may be replaced.
  const stale = createSessionStore(dir, { pid: 444, isAliveImpl: () => true, probeImpl: async () => false, now: () => 5_000_000 });
  const takeover = await stale.acquire({ port: 9335, profile: null, exePath: 'x' });
  assert.equal(takeover.acquired, true);
  assert.equal(stale.read().pid, 444);
  assert.equal(stale.release(), true);
  assert.equal(fs.existsSync(stale.lockPath), false);

  // Corrupt JSON is treated as stale.
  fs.writeFileSync(store.lockPath, '{broken');
  assert.equal(store.read(), null);
  const recovered = await stale.acquire({ port: 9336, profile: null, exePath: 'x' });
  assert.equal(recovered.acquired, true);

  // Dead process is stale regardless of timestamps.
  fs.writeFileSync(store.lockPath, JSON.stringify({ pid: 555, port: 9333, startedAt: 5_000_000 }));
  const deadStore = createSessionStore(dir, { pid: 666, ...dead, now: () => 5_000_000 + 10 });
  assert.equal(await deadStore.isActive(), false);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('session inspect separates ready, starting and stale locks and acquire reports the state', async () => {
  const dir = tempDir();
  const writer = createSessionStore(dir, {
    pid: 111,
    isAliveImpl: () => true,
    probeImpl: async () => false,
    now: () => 1_000_000,
  });
  await writer.acquire({ port: 9333, profile: null, exePath: 'x' });

  const make = (deps) => createSessionStore(dir, { isAliveImpl: () => true, probeImpl: async () => false, now: () => 1_000_000, ...deps });
  const ready = make({ probeImpl: async () => true, now: () => 1_000_000 });
  const starting = make({ now: () => 1_030_000 });
  const stale = make({ now: () => 1_060_000 });
  const dead = make({ isAliveImpl: () => false, now: () => 1_000_001 });
  assert.equal((await ready.inspect()).state, 'ready');
  assert.equal((await starting.inspect()).state, 'starting');
  assert.equal(await starting.isActive(), true);
  assert.equal((await stale.inspect()).state, 'stale');
  assert.equal(await stale.isActive(), false);
  assert.equal((await dead.inspect()).state, 'stale');
  assert.equal((await createSessionStore(path.join(dir, 'empty')).inspect()).state, 'none');

  const contender = createSessionStore(dir, {
    pid: 222,
    isAliveImpl: () => true,
    probeImpl: async () => false,
    now: () => 1_001_000,
  });
  const attempt = await contender.acquire({ port: 9334, profile: null, exePath: 'x' });
  assert.equal(attempt.acquired, false);
  assert.equal(attempt.state, 'starting');
  assert.equal(attempt.existing.pid, 111);
  assert.equal(contender.read().pid, 111);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('logger writes lines and rotates oversized logs', () => {
  const dir = tempDir();
  const quiet = { log() {}, error() {}, warn() {} };
  const logger = createLogger(dir, { consoleImpl: quiet, maxBytes: 600 });
  for (let i = 0; i < 40; i += 1) logger.log(`line-${i}-${'x'.repeat(30)}`);
  const text = fs.readFileSync(logger.path, 'utf8');
  assert.ok(text.includes('line-39-'));
  assert.ok(Buffer.byteLength(text, 'utf8') <= 600);
  assert.ok(!text.includes('line-0-'));
  assert.equal(logger.error('boom'), undefined);
  assert.ok(fs.readFileSync(logger.path, 'utf8').includes('boom'));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('fetchPageTarget selects the music-application page and tolerates errors', async () => {
  const targets = [
    { type: 'iframe', url: 'https://example.test/' },
    { type: 'page', url: 'music-application://desktop/', webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/ABC', id: 'ABC' },
  ];
  let calls = 0;
  const fetchImpl = async (url) => {
    calls += 1;
    assert.equal(url, 'http://127.0.0.1:9333/json/list');
    return { ok: true, json: async () => targets };
  };
  const target = await fetchPageTarget(9333, { fetchImpl });
  assert.equal(target.id, 'ABC');
  assert.equal(calls, 1);

  const noPage = await fetchPageTarget(9333, { fetchImpl: async () => ({ ok: true, json: async () => [targets[0]] }) });
  assert.equal(noPage, null);
  const failed = await fetchPageTarget(9333, { fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal(failed, null);

  let attempts = 0;
  const flaky = async () => {
    attempts += 1;
    return attempts < 3 ? { ok: true, json: async () => [] } : { ok: true, json: async () => targets };
  };
  const waited = await waitForPageTarget(9333, { timeoutMs: 500, pollMs: 5, shouldContinue: () => true, fetchImpl: flaky });
  assert.equal(waited.id, 'ABC');
  assert.ok(attempts >= 3);

  await assert.rejects(
    () => waitForPageTarget(9333, { timeoutMs: 30, pollMs: 5, shouldContinue: () => true, fetchImpl: async () => ({ ok: true, json: async () => [] }) }),
    /CDP|подключ/i,
  );
  await assert.rejects(
    () => waitForPageTarget(9333, { timeoutMs: 2000, pollMs: 5, shouldContinue: () => false, fetchImpl: async () => ({ ok: true, json: async () => [] }) }),
    /CDP|подключ/i,
  );
});

class FakeWebSocket {
  constructor(url) {
    this.url = url;
    this.sent = [];
    this.listeners = new Map();
    FakeWebSocket.last = this;
    queueMicrotask(() => this.emit('open', {}));
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  emit(type, event) {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
  send(raw) {
    const message = JSON.parse(raw);
    this.sent.push(message);
    queueMicrotask(() => {
      if (message.method === 'Fail.method') {
        this.emit('message', { data: JSON.stringify({ id: message.id, error: { code: -32000, message: 'boom' } }) });
      } else {
        this.emit('message', { data: JSON.stringify({ id: message.id, result: { ok: true } }) });
      }
    });
  }
  close() {
    this.closed = true;
    this.emit('close', {});
  }
}

test('connectCdp resolves/rejects commands and resolves closed after close', async () => {
  const client = await connectCdp('ws://127.0.0.1:9333/devtools/page/ABC', { WebSocketImpl: FakeWebSocket, timeoutMs: 1000 });
  assert.equal(FakeWebSocket.last.url, 'ws://127.0.0.1:9333/devtools/page/ABC');
  const result = await client.send('Runtime.evaluate', { expression: '1+1' });
  assert.deepEqual(result, { ok: true });
  await assert.rejects(() => client.send('Fail.method', {}), /boom/);
  client.close();
  await client.closed;
  assert.equal(FakeWebSocket.last.closed, true);
  await assert.rejects(() => client.send('Runtime.evaluate', {}), /закрыт|closed/i);
});

test('buildVbs quotes paths with spaces, quotes and Cyrillic for WSH', () => {
  const root = 'C:\\Users\\Иван\\Проект "X"';
  const vbs = buildVbs({
    nodeExe: 'C:\\Program Files\\nodejs\\node.exe',
    cliJs: path.join(root, 'src', 'host', 'cli.js'),
    projectRoot: root,
  });
  assert.ok(vbs.includes('Set sh = CreateObject("WScript.Shell")'));
  assert.ok(vbs.includes('sh.CurrentDirectory = "C:\\Users\\Иван\\Проект ""X"""'));
  assert.ok(vbs.includes('sh.Run """C:\\Program Files\\nodejs\\node.exe"" ""C:\\Users\\Иван\\Проект """"X""""\\src\\host\\cli.js"" --hidden", 0, False'));
});

test('injectSource enables Page, registers the new-document script and evaluates it now', async () => {
  const client = await connectCdp('ws://127.0.0.1:9333/devtools/page/ABC', { WebSocketImpl: FakeWebSocket, timeoutMs: 1000 });
  await injectSource(client, 'window.__YMC_LOADED__ = true;');
  const methods = FakeWebSocket.last.sent.map((m) => m.method);
  assert.deepEqual(methods, ['Page.enable', 'Page.addScriptToEvaluateOnNewDocument', 'Runtime.evaluate']);
  assert.equal(FakeWebSocket.last.sent[1].params.source, 'window.__YMC_LOADED__ = true;');
  assert.equal(FakeWebSocket.last.sent[2].params.expression, 'window.__YMC_LOADED__ = true;');
  client.close();
});

test('countImageInstances uses a fast filtered tasklist query and tolerates failures', async () => {
  const calls = [];
  const fakeExec = (cmd, args, opts, cb) => {
    calls.push({ cmd, args, opts });
    cb(null, '"Яндекс Музыка.exe","1","Console","1","10 КБ"\r\n"Яндекс Музыка.exe","2","Console","1","10 КБ"\r\n', '');
  };
  assert.equal(await countImageInstances('C:\\YM\\Яндекс Музыка.exe', { execFileImpl: fakeExec }), 2);
  assert.equal(calls[0].cmd, 'tasklist.exe');
  assert.deepEqual(calls[0].args, ['/FI', 'IMAGENAME eq Яндекс Музыка.exe', '/FO', 'CSV', '/NH']);
  assert.equal(calls[0].opts.windowsHide, true);

  const none = (cmd, args, opts, cb) => cb(null, 'INFO: No tasks are running which match the specified criteria.\r\n', '');
  assert.equal(await countImageInstances('C:\\YM\\Яндекс Музыка.exe', { execFileImpl: none }), 0);

  const broken = (cmd, args, opts, cb) => cb(new Error('tasklist missing'), '', '');
  assert.equal(await countImageInstances('C:\\YM\\Яндекс Музыка.exe', { execFileImpl: broken }), null);
  assert.equal(await countImageInstances('', { execFileImpl: broken }), null);
});

test('buildVbs produces a watch variant with extra CLI flags', () => {
  const root = 'C:\\App\\Music';
  const hidden = buildVbsFromAutostart({ nodeExe: 'C:\\node.exe', cliJs: `${root}\\cli.js`, projectRoot: root, args: '--hidden' });
  assert.ok(hidden.includes('cli.js"" --hidden", 0, False'));
  const watch = buildVbsFromAutostart({ nodeExe: 'C:\\node.exe', cliJs: `${root}\\cli.js`, projectRoot: root, args: '--watch --hidden' });
  assert.ok(watch.includes('cli.js"" --watch --hidden", 0, False'));
  assert.equal(buildVbs, buildVbsFromAutostart, 'scripts/install-shortcut re-exports the shared builder');
});

test('autostart state defaults to enabled and round-trips through autostart.json', () => {
  const dir = tempDir('ymc-autostart-');
  assert.equal(readAutostartEnabled(dir), true, 'missing file = enabled by default');
  assert.equal(writeAutostartEnabled(dir, false), true);
  assert.equal(readAutostartEnabled(dir), false);
  assert.ok(fs.existsSync(autostartStatePath(dir)));
  fs.writeFileSync(autostartStatePath(dir), '{broken', 'utf8');
  assert.equal(readAutostartEnabled(dir), true, 'corrupt file falls back to the default');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('syncStartupShortcut installs a hidden watch launcher in Startup and removes it when disabled', async () => {
  const root = 'C:\\Proj\\ymc';
  const appData = tempDir('ymc-appdata-');
  const stateDir = tempDir('ymc-state-');
  const env = { APPDATA: appData, SystemRoot: 'C:\\Windows' };
  const linkPath = startupShortcutPath(env);
  assert.ok(linkPath.endsWith(`Startup\\${STARTUP_SHORTCUT_NAME}`));
  const scripts = [];
  const fakePs = async (script) => { scripts.push(script); return 'created'; };

  const on = await syncStartupShortcut({ enabled: true, stateDir, projectRoot: root, env, nodeExe: 'C:\\node\\node.exe', iconPath: 'C:\\YM\\icon.ico', runPowerShellImpl: fakePs });
  assert.equal(on.enabled, true);
  assert.equal(on.shortcutPath, linkPath);
  const vbsPath = watchVbsPath(stateDir);
  assert.equal(on.vbsPath, vbsPath);
  const vbsBytes = fs.readFileSync(vbsPath);
  assert.deepEqual([...vbsBytes.subarray(0, 2)], [0xFF, 0xFE], 'UTF-16LE BOM for WSH');
  const vbsText = vbsBytes.subarray(2).toString('utf16le');
  assert.ok(vbsText.includes('--watch --hidden'));
  assert.equal(scripts.length, 1);
  const scriptText = scripts[0];
  // Values are base64-encoded inside the PowerShell script; decode the raw strings contained in it.
  const allB64 = [...scriptText.matchAll(/Dec\('([A-Za-z0-9+/=]+)'\)/g)].map((m) => Buffer.from(m[1], 'base64').toString('utf8'));
  assert.ok(allB64.includes(linkPath));
  assert.ok(allB64.some((v) => v.includes(vbsPath)));
  assert.ok(allB64.some((v) => v === '//B //Nologo "' + vbsPath + '"'));
  assert.ok(allB64.includes(root));

  // Pre-create the link file and disable: shortcut removed, watcher flag false.
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  fs.writeFileSync(linkPath, 'lnk');
  const off = await syncStartupShortcut({ enabled: false, stateDir, projectRoot: root, env, runPowerShellImpl: fakePs });
  assert.equal(off.enabled, false);
  assert.equal(off.removed, true);
  assert.equal(fs.existsSync(linkPath), false);
  assert.equal(scripts.length, 1, 'removal does not need PowerShell');
  const offAgain = await syncStartupShortcut({ enabled: false, stateDir, projectRoot: root, env, runPowerShellImpl: fakePs });
  assert.equal(offAgain.removed, false);
  fs.rmSync(appData, { recursive: true, force: true });
  fs.rmSync(stateDir, { recursive: true, force: true });
});

test('uninstallHostIntegration removes Startup link, launchers and visible shortcuts', async () => {
  const appData = tempDir('ymc-appdata-');
  const stateDir = tempDir('ymc-state-');
  const env = { APPDATA: appData, SystemRoot: 'C:\\Windows' };
  const linkPath = startupShortcutPath(env);
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  fs.writeFileSync(linkPath, 'lnk');
  writeVbsFile(watchVbsPath(stateDir), 'x');
  writeVbsFile(path.join(stateDir, 'launch.vbs'), 'y');
  writeAutostartEnabled(stateDir, true);
  const calls = [];
  const fakePs = async (script) => {
    calls.push(script);
    if (script.includes("GetFolderPath('Desktop')")) return 'removed=C:\\Users\\x\\Desktop\\Яндекс Музыка — Customizer.lnk\r\n';
    return 'ok';
  };
  const result = await uninstallHostIntegration({ stateDir, projectRoot: 'C:\\Proj\\ymc', env, runPowerShellImpl: fakePs });
  assert.equal(result.startup, true);
  assert.equal(fs.existsSync(linkPath), false);
  assert.equal(fs.existsSync(watchVbsPath(stateDir)), false);
  assert.equal(fs.existsSync(path.join(stateDir, 'launch.vbs')), false);
  assert.equal(readAutostartEnabled(stateDir), false);
  assert.deepEqual(result.shortcuts, ['C:\\Users\\x\\Desktop\\Яндекс Музыка — Customizer.lnk']);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes('GetFolderPath'));
  assert.equal(fs.existsSync(watchVbsPath(stateDir)), false);
  fs.rmSync(appData, { recursive: true, force: true });
  fs.rmSync(stateDir, { recursive: true, force: true });
});
