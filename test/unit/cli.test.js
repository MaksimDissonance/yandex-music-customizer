import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { main } from '../../src/host/cli.js';
import { createSessionStore } from '../../src/host/session.js';

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ymc-cli-'));
}

function makeDeps(dir, store, overrides = {}) {
  const logs = [];
  const calls = { focus: [], close: [], count: [], launch: 0 };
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
    sessionStore: store,
    findYandexMusic: () => ({ exePath: 'C:\\Fake\\YM.exe', dir: 'C:\\Fake' }),
    closeRunningInstances: async (opts) => { calls.close.push(opts); return { matched: 0, remaining: 0 }; },
    countRunningInstances: async (opts) => { calls.count.push(opts); return 0; },
    getFreePort: async () => 9333,
    launchApp: () => { calls.launch += 1; return fakeChild; },
    focusExisting: (opts) => { calls.focus.push(opts); return { once() {} }; },
    supervise: async () => ({ injected: true }),
    ...overrides,
  };
  return { deps, logs, calls, fakeChild };
}

async function seedLock(dir, { pid, startedAt, now, probe }) {
  const writer = createSessionStore(dir, {
    pid,
    isAliveImpl: () => true,
    probeImpl: async () => probe,
    now: () => startedAt,
  });
  const result = await writer.acquire({ port: 9333, profile: null, exePath: 'C:\\Fake\\YM.exe' });
  assert.equal(result.acquired, true);
  return createSessionStore(dir, {
    pid: pid + 1,
    isAliveImpl: () => true,
    probeImpl: async () => probe,
    now: () => now,
  });
}

test('a starting lock makes a second launch exit quietly without focusing or closing Music', async () => {
  const dir = tempDir();
  const store = await seedLock(dir, { pid: 111, startedAt: 1_000_000, now: 1_004_000, probe: false });
  const { deps, logs, calls } = makeDeps(dir, store);

  const code = await main([], deps);
  assert.equal(code, 0);
  assert.equal(calls.focus.length, 0, 'must not start an uninstrumented Music while the first host is still starting');
  assert.equal(calls.close.length, 0);
  assert.equal(calls.launch, 0);
  assert.equal(store.read().pid, 111, 'existing lock stays intact');
  assert.ok(logs.some((line) => /уже запускается/i.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a ready lock makes a second launch focus the existing window and exit', async () => {
  const dir = tempDir();
  const store = await seedLock(dir, { pid: 111, startedAt: 1_000_000, now: 1_100_000, probe: true });
  const { deps, calls } = makeDeps(dir, store);

  const code = await main([], deps);
  assert.equal(code, 0);
  assert.equal(calls.focus.length, 1);
  assert.equal(calls.focus[0].exePath, 'C:\\Fake\\YM.exe');
  assert.equal(calls.close.length, 0);
  assert.equal(calls.launch, 0);
  assert.equal(store.read().pid, 111);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('SIGINT aborts the session, releases the lock and resolves without waiting for Music to exit', { timeout: 1500 }, async () => {
  const dir = tempDir();
  const store = createSessionStore(dir, {
    pid: 222,
    isAliveImpl: () => true,
    probeImpl: async () => false,
    now: () => 5_000_000,
  });
  const signalTarget = new EventEmitter();
  let startedResolve;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  const { deps, logs, calls, fakeChild } = makeDeps(dir, store, {
    signalTarget,
    supervise: async ({ abortSignal }) => {
      startedResolve();
      await new Promise((resolve) => {
        if (abortSignal.aborted) resolve();
        else abortSignal.addEventListener('abort', resolve, { once: true });
      });
      return { injected: true };
    },
  });

  const pending = main([], deps);
  await started;
  assert.ok(fs.existsSync(store.lockPath), 'lock is held while supervising');
  signalTarget.emit('SIGINT');
  const code = await pending;

  assert.equal(code, 0);
  assert.equal(fs.existsSync(store.lockPath), false, 'lock is released on abort');
  assert.equal(calls.launch, 1);
  assert.equal(calls.close.length, 1, 'only the startup close check ran; abort must not kill the launched Music');
  assert.equal(calls.close[0].timeoutMs, 3000);
  assert.equal(calls.focus.length, 0);
  assert.ok(fakeChild.listenerCount('exit') >= 1, 'exit listener is registered on the launched child');
  assert.ok(logs.some((line) => /остановлен по сигналу/i.test(line)));
  fs.rmSync(dir, { recursive: true, force: true });
});
