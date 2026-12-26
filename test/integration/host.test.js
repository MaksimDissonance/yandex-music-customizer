import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { findYandexMusic } from '../../src/host/appLocator.js';
import { closeRunningInstances } from '../../src/host/processControl.js';
import { fetchPageTarget, connectCdp } from '../../src/host/cdp.js';
import { deleteBackgroundBlob } from '../../src/plugin/background.js';

const root = path.resolve(import.meta.dirname, '..', '..');
const cliPath = path.join(root, 'src', 'host', 'cli.js');
const PORT = 9388;
const PORT2 = 9389;
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR4nGPQqLjzHxkzkC4AAC6nJ7Hz/WljAAAAAElFTkSuQmCC';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, { timeout = 15000, interval = 100, label = 'condition' } = {}) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(interval);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function makePageEval(client) {
  return async (expression) => {
    const response = await client.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      const details = response.exceptionDetails;
      const description = details.exception?.description || details.text || JSON.stringify(details);
      throw new Error(`Page evaluation failed: ${description}`);
    }
    return response.result?.value;
  };
}

test('host injects the plugin into isolated Yandex Music and all features survive reload', { timeout: 180000 }, async () => {
  const ym = findYandexMusic();
  const asarHashBefore = sha256(path.join(ym.dir, 'resources', 'app.asar'));
  const exeHashBefore = sha256(ym.exePath);

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ymc-int-profile-'));
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ymc-int-state-'));
  const lockPath = path.join(stateDir, 'session.json');
  const env = { ...process.env, YMC_NO_DIALOG: '1' };

  let host = null;
  let hostExited = false;
  let hostExitPromise = null;
  let hostOut = '';
  let hostErr = '';
  let client = null;

  try {
    host = spawn(
      process.execPath,
      [cliPath, '--profile', profileDir, '--port', String(PORT), '--state-dir', stateDir, '--timeout', '45000'],
      { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    host.stdout.on('data', (chunk) => { hostOut += chunk.toString(); });
    host.stderr.on('data', (chunk) => { hostErr += chunk.toString(); });
    hostExitPromise = new Promise((resolve) => {
      host.once('exit', (code, signal) => {
        hostExited = true;
        resolve({ code, signal });
      });
    });

    const target = await waitFor(() => fetchPageTarget(PORT), { timeout: 45000, interval: 250, label: 'CDP page target' });
    client = await connectCdp(target.webSocketDebuggerUrl);
    await client.send('Page.enable');
    const page = makePageEval(client);

    await waitFor(
      async () => page('Boolean(window.__YMC_APP__ && window.__YMC_APP__.ui && document.querySelector("ymc-customizer"))'),
      { timeout: 30000, interval: 150, label: 'plugin initialization' },
    );

    // 1. Initial state
    const initial = await page(`(() => {
      const app = window.__YMC_APP__;
      const state = app.getViewState();
      return { open: state.panelOpen, mode: state.theme.mode, hasShadow: Boolean(app.ui.getShadowRoot()) };
    })()`);
    assert.deepEqual(initial, { open: false, mode: 'original', hasShadow: true });

    // Hotkey opens the panel, Escape closes it.
    const hotkey = await page(`(() => {
      const fire = (init) => document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
      fire({ code: 'KeyY', key: 'y', ctrlKey: true, shiftKey: true });
      const opened = window.__YMC_APP__.getViewState().panelOpen;
      const drawer = window.__YMC_APP__.ui.getShadowRoot().querySelector('[data-panel]').classList.contains('is-open');
      fire({ code: 'Escape', key: 'Escape' });
      const closed = !window.__YMC_APP__.getViewState().panelOpen;
      return { opened, drawer, closed };
    })()`);
    assert.deepEqual(hotkey, { opened: true, drawer: true, closed: true });

    // 2. Theme preset + custom color + original
    const theme = await page(`(() => {
      const app = window.__YMC_APP__;
      app.selectPreset('midnight');
      const css = document.getElementById('ymc-theme')?.textContent ?? '';
      const token = getComputedStyle(document.body).getPropertyValue('--ym-controls-color-primary-default-enabled').trim();
      const bg = getComputedStyle(document.body).getPropertyValue('--ym-background-color-primary-enabled-basic').trim();
      const rootToken = getComputedStyle(document.documentElement).getPropertyValue('--ym-controls-color-primary-default-enabled').trim();
      app.setCustomColor('accent', '#00ff88');
      const customCss = document.getElementById('ymc-theme')?.textContent ?? '';
      const mode = app.getViewState().theme.mode;
      app.selectOriginalTheme();
      const removed = !document.getElementById('ymc-theme');
      app.selectPreset('light');
      const bar = document.createElement('div');
      bar.style.setProperty('--player-average-color-background', 'hsl(60, 9.4%, 20%)');
      document.body.appendChild(bar);
      const lightPin = getComputedStyle(bar).getPropertyValue('--player-average-color-background').trim();
      bar.remove();
      app.selectOriginalTheme();
      return {
        hasMidnight: css.includes('#0a0f1f'),
        hasAccent: css.includes('#7aa2ff'),
        token, bg, rootToken, mode,
        customApplied: customCss.includes('#00ff88'),
        removed, lightPin,
      };
    })()`);
    assert.equal(theme.hasMidnight, true);
    assert.equal(theme.hasAccent, true);
    assert.equal(theme.token.toLowerCase(), '#7aa2ff');
    assert.equal(theme.rootToken.toLowerCase(), '#7aa2ff');
    assert.equal(theme.bg.toLowerCase(), '#0a0f1f');
    assert.equal(theme.mode, 'custom');
    assert.equal(theme.customApplied, true);
    assert.equal(theme.removed, true);
    assert.equal(theme.lightPin.toLowerCase(), '#ffffff');

    // 3. Background image for fullscreen player + app-wide mode + options
    const background = await page(`(async () => {
      const app = window.__YMC_APP__;
      const bytes = Uint8Array.from(atob('${PNG_BASE64}'), (ch) => ch.charCodeAt(0));
      const file = new File([bytes], 'probe.png', { type: 'image/png' });
      app.openPanel('background');
      const result = await app.setBackgroundFile(file);
      const state = app.getViewState();
      const css = document.getElementById('ymc-bg')?.textContent ?? '';
      const player = document.createElement('div');
      player.className = 'FullscreenPlayerDesktop_root___8vo1';
      player.style.cssText = 'position:fixed;inset:0;';
      document.body.appendChild(player);
      const bgImage = getComputedStyle(player).backgroundImage;
      const bgColor = getComputedStyle(player).backgroundColor;
      player.remove();

      app.setBackgroundOption({ showInApp: true });
      const backdrop = document.querySelector('ymc-backdrop');
      const fakeLayout = document.createElement('div');
      fakeLayout.className = 'CommonLayout_root___test';
      fakeLayout.style.cssText = 'position:fixed;inset:0;z-index:-2;background-image:linear-gradient(90deg,#000,#000);';
      document.body.appendChild(fakeLayout);
      const layoutGradientCleared = getComputedStyle(fakeLayout).backgroundImage === 'none';
      fakeLayout.remove();
      const appMode = {
        htmlClass: document.documentElement.classList.contains('ymc-app-bg'),
        backdropDisplay: getComputedStyle(backdrop).display,
        backdropImage: getComputedStyle(backdrop).backgroundImage,
        basicToken: getComputedStyle(document.body).getPropertyValue('--ym-background-color-primary-enabled-basic').trim(),
        layoutGradientCleared,
      };
      app.setBackgroundOption({ showInApp: false, fit: 'contain', dim: 0.6 });
      const optionsCss = document.getElementById('ymc-bg')?.textContent ?? '';
      const preview = app.ui.getShadowRoot().querySelector('[data-bg-preview]')?.getAttribute('src') ?? null;
      app.setBackgroundOption({ blur: 10 });
      let blurCss = '';
      for (let i = 0; i < 40; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        blurCss = document.getElementById('ymc-bg')?.textContent ?? '';
        if (blurCss.includes('--ymc-bg-image-blurred:url("blob:')) break;
      }
      const blurOk = blurCss.includes('--ymc-bg-image-blurred:url("blob:')
        && blurCss.includes('--ymc-bg-effective:var(--ymc-bg-image-blurred)');
      return {
        blurOk,
        ok: result.ok,
        hasImage: state.hasImage,
        meta: state.background.meta,
        cssHasPlayer: css.includes('FullscreenPlayerDesktop_root'),
        cssHasBlob: css.includes('blob:'),
        bgImageHasBlob: bgImage.includes('blob:'),
        bgColor,
        appMode,
        options: { contain: optionsCss.includes('--ymc-bg-size:contain'), dim: optionsCss.includes('rgba(0,0,0,0.6)') },
        previewEqualsImage: preview === state.imageUrl,
        notice: app.ui.getShadowRoot().querySelector('[data-notice]')?.textContent ?? '',
      };
    })()`);
    assert.equal(background.ok, true);
    assert.equal(background.hasImage, true);
    assert.equal(background.meta.width, 4);
    assert.equal(background.meta.height, 4);
    assert.equal(background.cssHasPlayer, true);
    assert.equal(background.cssHasBlob, true);
    assert.equal(background.bgImageHasBlob, true);
    assert.equal(background.bgColor, 'rgba(0, 0, 0, 0)');
    assert.equal(background.appMode.htmlClass, true);
    assert.equal(background.appMode.backdropDisplay, 'block');
    assert.equal(background.appMode.backdropImage.includes('blob:'), true);
    assert.ok(background.appMode.basicToken.startsWith('rgba('), 'app-wide mode makes basic background translucent');
    assert.equal(background.appMode.layoutGradientCleared, true, 'Vibe CommonLayout gradient no longer covers the backdrop');
    assert.equal(background.options.contain, true);
    assert.equal(background.options.dim, true);
    assert.equal(background.blurOk, true, 'blurred canvas variant is generated by real Chromium');
    assert.equal(background.previewEqualsImage, true);

    // 4. Picker hides a real DOM button, toggling restores it
    const pick = await page(`(() => {
      const app = window.__YMC_APP__;
      app.openPanel('buttons');
      const btn = document.createElement('button');
      btn.setAttribute('aria-label', 'Интеграционная кнопка');
      btn.textContent = 'X';
      document.body.appendChild(btn);
      window.__YMC_TEST_BTN__ = btn;
      app.startPicking();
      const pickingBefore = app.getViewState().picking;
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      const state = app.getViewState();
      const entry = state.entries[0];
      window.__YMC_TEST_ENTRY__ = entry;
      const hiddenCss = document.getElementById('ymc-hidden')?.textContent ?? '';
      return {
        pickingBefore,
        pickingAfter: state.picking,
        panelOpen: state.panelOpen,
        tab: state.activeTab,
        count: state.entries.length,
        id: entry?.id,
        selector: entry?.selector,
        label: entry?.label,
        display: getComputedStyle(btn).display,
        hiddenCss,
      };
    })()`);
    assert.equal(pick.pickingBefore, true);
    assert.equal(pick.pickingAfter, false);
    assert.equal(pick.panelOpen, true);
    assert.equal(pick.tab, 'buttons');
    assert.equal(pick.count, 1);
    assert.equal(pick.selector, 'button[aria-label="Интеграционная кнопка"]');
    assert.equal(pick.label, 'Интеграционная кнопка');
    assert.equal(pick.display, 'none');
    assert.ok(pick.hiddenCss.includes('button[aria-label="Интеграционная кнопка"]{display:none!important;}'));

    const toggled = await page(`(() => {
      const app = window.__YMC_APP__;
      const id = window.__YMC_TEST_ENTRY__.id;
      const btn = window.__YMC_TEST_BTN__;
      app.toggleEntry(id);
      const shown = getComputedStyle(btn).display;
      const enabledAfterOff = app.getViewState().entries[0].enabled;
      const hiddenAfterOff = document.getElementById('ymc-hidden');
      app.toggleEntry(id);
      const hiddenAgain = getComputedStyle(btn).display;
      return { shown, enabledAfterOff, hiddenAfterOff: hiddenAfterOff === null, hiddenAgain };
    })()`);
    assert.notEqual(toggled.shown, 'none');
    assert.equal(toggled.enabledAfterOff, false);
    assert.equal(toggled.hiddenAfterOff, true);
    assert.equal(toggled.hiddenAgain, 'none');

    // 5. Persistence across Page.reload (injection is registered for new documents)
    await page(`(() => { window.__YMC_APP__.selectPreset('emerald'); })()`);
    await client.send('Page.reload', { ignoreCache: false });

    const restored = await waitFor(
      async () => {
        try {
          return await page(`(() => {
            const app = window.__YMC_APP__;
            if (!app || !app.ui) return null;
            const state = app.getViewState();
            const themeCss = document.getElementById('ymc-theme')?.textContent ?? '';
            const hiddenCss = document.getElementById('ymc-hidden')?.textContent ?? '';
            const btn = document.createElement('button');
            btn.setAttribute('aria-label', 'Интеграционная кнопка');
            btn.textContent = 'X';
            document.body.appendChild(btn);
            const display = getComputedStyle(btn).display;
            return {
              ready: document.readyState,
              mode: state.theme.mode,
              preset: state.theme.presetId,
              entries: state.entries.length,
              hasImage: state.hasImage,
              themeOk: themeCss.includes('#3ddc97'),
              hiddenOk: hiddenCss.includes('button[aria-label="Интеграционная кнопка"]'),
              display,
            };
          })()`);
        } catch {
          return null;
        }
      },
      {
        timeout: 25000,
        interval: 200,
        label: 'plugin state restored after reload',
      },
    );
    assert.equal(restored.preset, 'emerald');
    assert.equal(restored.mode, 'preset');
    assert.equal(restored.entries, 1);
    assert.equal(restored.hasImage, true);
    assert.equal(restored.themeOk, true);
    assert.equal(restored.hiddenOk, true);
    assert.equal(restored.display, 'none');

    // 6. A second launcher invocation must exit without restarting the running app.
    const started = Date.now();
    const second = spawnSync(
      process.execPath,
      [cliPath, '--profile', profileDir, '--port', String(PORT2), '--state-dir', stateDir, '--timeout', '5000'],
      { cwd: root, env, encoding: 'utf8', timeout: 15000 },
    );
    const elapsed = Date.now() - started;
    assert.equal(second.status, 0, `second launcher failed: ${second.stderr}`);
    assert.ok(elapsed < 8000, `second launcher took ${elapsed}ms`);
    assert.equal(hostExited, false, 'first host must stay alive');
    assert.equal(JSON.parse(fs.readFileSync(lockPath, 'utf8')).port, PORT);
    assert.equal(await page('Boolean(window.__YMC_APP__)'), true);

    // 7. Closing the app ends the host and removes the lock.
    await closeRunningInstances({ exePath: ym.exePath, profileDir, timeoutMs: 3000 });
    const exit = await Promise.race([hostExitPromise, sleep(15000).then(() => ({ code: 'timeout' }))]);
    assert.equal(exit.code, 0, `host exit: ${JSON.stringify(exit)} stderr=${hostErr}`);
    assert.equal(fs.existsSync(lockPath), false, 'session lock is removed on exit');
  } catch (error) {
    const logPath = path.join(stateDir, 'host.log');
    if (fs.existsSync(logPath)) {
      console.error('--- host.log ---\n' + fs.readFileSync(logPath, 'utf8').slice(-4000));
    }
    console.error('--- host stdout ---\n' + hostOut.slice(-2000));
    console.error('--- host stderr ---\n' + hostErr.slice(-2000));
    throw error;
  } finally {
    try { client?.close(); } catch { /* ignore */ }
    if (!hostExited) {
      try { await closeRunningInstances({ exePath: ym.exePath, profileDir, timeoutMs: 2000 }); } catch { /* ignore */ }
      await Promise.race([hostExitPromise ?? sleep(10), sleep(5000)]);
      if (!hostExited) {
        try { host?.kill(); } catch { /* ignore */ }
      }
    }
    await sleep(300);
    for (const dir of [profileDir, stateDir]) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
    await deleteBackgroundBlob().catch(() => {});
  }

  assert.equal(sha256(path.join(ym.dir, 'resources', 'app.asar')), asarHashBefore, 'app.asar must stay untouched');
  assert.equal(sha256(ym.exePath), exeHashBefore, 'Yandex Music exe must stay untouched');
});
