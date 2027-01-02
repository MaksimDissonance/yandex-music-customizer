import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './args.js';
import { findYandexMusic } from './appLocator.js';
import {
  closeRunningInstances,
  countImageInstances,
  countRunningInstances,
  focusExisting,
  getFreePort,
  launchApp,
  launchPlainApp,
} from './processControl.js';
import {
  readAutostartEnabled,
  syncStartupShortcut as syncStartupShortcutDefault,
  writeAutostartEnabled,
} from './autostart.js';
import { createSessionStore } from './session.js';
import { createLogger } from './log.js';
import { connectCdp, injectSource, waitForPageTarget } from './cdp.js';
import { createVideoService } from './videoService.js';
import { showMessageBox } from './notify.js';

const THIS_FILE = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(THIS_FILE), '..', '..');
const PLUGIN_PATH = path.join(ROOT, 'dist', 'plugin.js');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function defaultStateDir(env = process.env) {
  if (env.YMC_STATE_DIR) return path.resolve(env.YMC_STATE_DIR);
  const local = env.LOCALAPPDATA
    || path.join(env.USERPROFILE || env.HOME || os.homedir(), 'AppData', 'Local');
  return path.join(local, 'YandexMusicCustomizer');
}

export function helpText() {
  return `YMC — кастомайзер Яндекс Музыки (внешний плагин-инжектор)

Использование: node src/host/cli.js [опции]

Опции:
  --profile <dir>    запустить с отдельным профилем (--user-data-dir); удобно для тестов
  --port <n>         использовать заданный локальный CDP-порт (по умолчанию случайный свободный)
  --app <exe>        путь к exe Яндекс Музыки (по умолчанию ищется автоматически)
  --attach <port>    подключиться к уже запущенному экземпляру с открытым CDP-портом
  --no-restart       не закрывать уже запущенную Яндекс Музыку, а сообщить об ошибке
  --state-dir <dir>  папка для session.json и host.log (по умолчанию %LOCALAPPDATA%\\YandexMusicCustomizer)
  --timeout <ms>     сколько ждать появления окна/CDP (по умолчанию 30000)
  --hidden           скрытый запуск из ярлыка: фатальные ошибки показывать окном Windows
  --watch            фоновый наблюдатель: подключает Customizer при каждом запуске Яндекс Музыки
  --help, -h         показать эту справку

Горячая клавиша внутри приложения: Ctrl+Shift+Y. В обычном режиме выход из Яндекс Музыки
завершает хост; в режиме --watch он ждёт следующего запуска Музыки. Автозапуск можно
отключить в настройках Customizer (вкладка «Вид»).
`;
}

async function readPluginSource() {
  let source;
  try {
    source = fs.readFileSync(PLUGIN_PATH, 'utf8');
  } catch {
    throw new Error('Плагин ещё не собран: нет dist/plugin.js. Выполни npm install и npm run build.');
  }
  if (!source.includes('__YMC_LOADED__')) {
    throw new Error('dist/plugin.js повреждён или устарел. Пересобери его командой npm run build.');
  }
  return source;
}

function stopSignals(log, target = process) {
  const controller = new AbortController();
  const onSignal = () => {
    log('Получен сигнал остановки');
    controller.abort();
  };
  const events = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const event of events) {
    try { target.once(event, onSignal); } catch { /* unsupported signal */ }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      for (const event of events) {
        try { target.removeListener(event, onSignal); } catch { /* ignore */ }
      }
    },
  };
}

/**
 * Injects the plugin into the Yandex Music page and keeps it attached: if the CDP
 * target or connection changes while the app is still running, it reconnects and
 * injects again. A new document also receives the script through Page.addScript...
 */
const PAGE_STATE_EXPRESSION = `JSON.stringify({ settings: localStorage.getItem('ymc.settings.v1'), command: localStorage.getItem('ymc.hostCommand.v1') })`;

// Removes every trace the plugin leaves in the Yandex Music profile before Music is closed and
// relaunched as a normal (non-instrumented) app: stops the running plugin, deletes `ymc.*`
// localStorage keys and the `ymc-assets` IndexedDB (settings, uploaded images, lyrics cache),
// removes injected nodes/styles and the debug globals. Best-effort: never throws.
export const TRACE_WIPE_EXPRESSION = `(async () => {
  try { window.__YMC_APP__ && window.__YMC_APP__.destroy && window.__YMC_APP__.destroy(); } catch (error) {}
  let removedKeys = 0;
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.indexOf('ymc.') === 0) {
        localStorage.removeItem(key);
        removedKeys += 1;
      }
    }
  } catch (error) {}
  try {
    await new Promise((resolve) => {
      try {
        const request = indexedDB.deleteDatabase('ymc-assets');
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
        setTimeout(resolve, 500);
      } catch (error) { resolve(); }
    });
  } catch (error) {}
  try {
    const selectors = ['ymc-customizer', 'ymc-backdrop', '[data-ymc-launcher]', '[data-ymc-lyrics]', '[data-ymc-lyrics-toggle]', '[data-ymc-lyrics-panel]', 'style#ymc-theme', 'style#ymc-bg', 'style#ymc-hidden', 'style#ymc-surfaces', 'style#ymc-move', 'style#ymc-move-preview', 'style#ymc-launcher', 'style#ymc-lyrics-style'];
    for (const selector of selectors) document.querySelectorAll(selector).forEach((node) => node.remove());
  } catch (error) {}
  try { document.documentElement.classList.remove('ymc-app-bg'); } catch (error) {}
  try { document.querySelectorAll('.ymc-lyrics-open').forEach((node) => node.classList.remove('ymc-lyrics-open')); } catch (error) {}
  try { delete window.__YMC_APP__; delete window.__YMC_LOADED__; } catch (error) {}
  return removedKeys;
})()`;

export async function supervise({
  port,
  source,
  log,
  shouldContinue,
  timeoutMs = 30000,
  pollMs = 250,
  abortSignal,
  stopWhenTargetMissing = false,
  pollPageMs = 0,
  onPageSnapshot = null,
  clientInitExpression = null,
}) {
  const isStopped = () => Boolean(abortSignal?.aborted) || !shouldContinue();
  let injectedOnce = false;
  let client = null;

  const closeClient = () => {
    const current = client;
    client = null;
    try { current?.close(); } catch { /* ignore */ }
  };
  const onAbort = () => closeClient();
  abortSignal?.addEventListener('abort', onAbort, { once: true });

  try {
    while (!isStopped()) {
      let target;
      try {
        target = await waitForPageTarget(port, {
          timeoutMs: injectedOnce ? 4000 : timeoutMs,
          pollMs,
          shouldContinue: () => !isStopped(),
        });
      } catch (error) {
        if (isStopped()) break;
        if (injectedOnce && !stopWhenTargetMissing) {
          log('CDP-цель пока недоступна; продолжаем ждать');
          await delay(pollMs);
          continue;
        }
        if (injectedOnce && stopWhenTargetMissing) {
          log('CDP-цель исчезла; сеанс подключения завершён');
          break;
        }
        throw error;
      }

      if (isStopped()) break;

      let current;
      try {
        current = await connectCdp(target.webSocketDebuggerUrl, { timeoutMs: 8000 });
      } catch (error) {
        if (isStopped()) break;
        if (injectedOnce && !stopWhenTargetMissing) {
          log(`Не удалось переподключиться к CDP: ${error.message}`);
          await delay(pollMs);
          continue;
        }
        throw error;
      }
      client = current;

      try {
        await injectSource(current, source);
        if (!injectedOnce) {
          log(`Плагин внедрён (CDP-порт ${port})`);
          injectedOnce = true;
        } else {
          log('Плагин повторно внедрён после переподключения CDP');
        }
        if (clientInitExpression) {
          try {
            await current.send('Runtime.evaluate', {
              expression: clientInitExpression,
              returnByValue: true,
            });
          } catch {
            // The page can still be loading; the next reconnect/reload injects it again.
          }
        }
      } catch (error) {
        if (client === current) client = null;
        try { current.close(); } catch { /* ignore */ }
        if (isStopped()) break;
        if (injectedOnce && !stopWhenTargetMissing) {
          log(`Повторное внедрение не удалось: ${error.message}`);
          await delay(pollMs);
          continue;
        }
        throw new Error(`Не удалось внедрить плагин в страницу Яндекс Музыки: ${error.message}`);
      }

      // While the plugin is attached, poll its localStorage snapshot (settings + host
      // commands) so the host can react to the autostart toggle and "remove completely".
      let pollTimer = null;
      if (pollPageMs > 0 && typeof onPageSnapshot === 'function') {
        let polling = false;
        const pollOnce = async () => {
          if (polling || client !== current) return;
          polling = true;
          try {
            const response = await current.send('Runtime.evaluate', {
              expression: PAGE_STATE_EXPRESSION,
              returnByValue: true,
            });
            if (!response?.exceptionDetails) {
              await onPageSnapshot(response?.result?.value ?? null, current);
            }
          } catch {
            // Transient CDP/page errors are ignored; the next tick retries.
          } finally {
            polling = false;
          }
        };
        pollOnce();
        pollTimer = setInterval(pollOnce, pollPageMs);
        pollTimer.unref?.();
      }

      try {
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearInterval(timer);
            resolve();
          };
          const timer = setInterval(() => {
            if (isStopped()) finish();
          }, pollMs);
          current.closed.then(finish);
        });
      } finally {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }
      if (client === current) client = null;
      if (isStopped()) break;
      log('CDP-соединение закрыто; ждём новую цель');
      await delay(pollMs);
    }
  } finally {
    abortSignal?.removeEventListener('abort', onAbort);
    closeClient();
  }

  return { injected: injectedOnce };
}

function videoServiceInitExpression(info) {
  const payload = JSON.stringify({ port: info.port, token: info.token, outputFolder: info.outputFolder });
  return `(() => { try { const info = ${payload}; window.__YMC_VIDEO_SERVICE__ = info; localStorage.setItem('ymc.videoService.v1', JSON.stringify(info)); } catch (error) {} })()`;
}

async function startVideoServiceForSession(deps, log) {
  if (deps.disableVideoService) return { service: null, expression: null };
  const makeService = deps.createVideoService ?? createVideoService;
  try {
    const service = makeService({ rootDir: ROOT, log });
    await service.start();
    return { service, expression: videoServiceInitExpression(service.getInfo()) };
  } catch (error) {
    log(`Сервис подготовки видео недоступен: ${error.message}`);
    return { service: null, expression: null };
  }
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const env = deps.env ?? process.env;
  const stdout = deps.stdout ?? process.stdout;
  const stderr = deps.stderr ?? process.stderr;

  let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    stderr.write?.(`[YMC] Ошибка аргументов: ${error.message}\n`);
    return 2;
  }
  if (opts.help) {
    stdout.write?.(helpText());
    return 0;
  }

  const stateDir = opts.stateDir
    ? path.resolve(opts.stateDir)
    : defaultStateDir(env);
  const logger = deps.logger ?? createLogger(stateDir);
  const ctx = { env, stdout, stderr, stateDir, logger };
  if (opts.watch) return runWatch(opts, deps, ctx);
  return runSession(opts, deps, ctx);
}

/**
 * Resident autostart watcher: started hidden from the Windows Startup shortcut. It waits
 * until Yandex Music is started in any regular way, then launches it with CDP and injects
 * the plugin (the same session flow as the customizer shortcut). Stays alive between
 * sessions until autostart is disabled in the customizer settings.
 */
async function runWatch(opts, deps, ctx) {
  const { env, stdout, stderr, stateDir, logger } = ctx;
  const log = (message) => logger.log(message);
  const notify = deps.notify ?? (opts.hidden ? (message) => showMessageBox(message) : null);
  const fail = async (message, error = null, code = 2) => {
    const full = error ? `${message}: ${error.message}` : message;
    logger.error(full);
    stderr.write?.(`[YMC] ${full}\n`);
    if (notify) await notify(full);
    return code;
  };
  const auto = deps.autostart ?? {
    readAutostartEnabled,
    writeAutostartEnabled,
    syncStartupShortcut: syncStartupShortcutDefault,
  };
  const delay = deps.delay ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const pollMs = deps.watchPollMs ?? 1500;
  const signalTarget = deps.signalTarget ?? process;
  const watchAbort = new AbortController();
  const onSignal = () => watchAbort.abort();
  const events = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const event of events) {
    try { signalTarget.once(event, onSignal); } catch { /* ignore */ }
  }
  const cleanup = () => {
    for (const event of events) {
      try { signalTarget.removeListener(event, onSignal); } catch { /* ignore */ }
    }
  };
  log('Наблюдатель запущен: Customizer подключается автоматически при запуске Яндекс Музыки');
  try {
    while (!watchAbort.signal.aborted) {
      if (!auto.readAutostartEnabled(stateDir)) {
        log('Автозапуск отключён в настройках Customizer — наблюдатель завершает работу');
        return 0;
      }
      let exeInfo = null;
      try {
        exeInfo = opts.app ? { exePath: path.resolve(opts.app) } : (deps.findYandexMusic ?? findYandexMusic)({ env });
      } catch (error) {
        log(`Наблюдатель: Яндекс Музыка не найдена (${error.message})`);
        exeInfo = null;
      }
      if (!exeInfo) {
        await delay(pollMs);
        continue;
      }
      const store = deps.sessionStore ?? createSessionStore(stateDir);
      const existing = store.read();
      if (existing) {
        const status = await store.inspect(existing);
        if (status.state === 'ready' || status.state === 'starting') {
          await delay(pollMs);
          continue;
        }
      }
      let running = false;
      try {
        if (deps.isMusicRunning) {
          running = Boolean(await deps.isMusicRunning({ exePath: exeInfo.exePath }));
        } else {
          const quick = await countImageInstances(exeInfo.exePath);
          running = quick === null
            ? (await (deps.countRunningInstances ?? countRunningInstances)({ exePath: exeInfo.exePath, profile: null })) > 0
            : quick > 0;
        }
      } catch {
        running = false;
      }
      if (!running) {
        await delay(pollMs);
        continue;
      }
      log('Обнаружен запуск Яндекс Музыки — подключаем Customizer');
      await runSession({ ...opts, watch: false }, deps, ctx);
      await delay(deps.watchAfterSessionMs ?? 300);
    }
    return 0;
  } finally {
    cleanup();
  }
}

async function runSession(opts, deps, ctx) {
  const { env, stdout, stderr, stateDir, logger } = ctx;
  const log = (message) => logger.log(message);
  const notify = deps.notify ?? (opts.hidden ? (message) => showMessageBox(message) : null);

  const fail = async (message, error = null, code = 2) => {
    const full = error ? `${message}: ${error.message}` : message;
    logger.error(full);
    stderr.write?.(`[YMC] ${full}\n`);
    if (notify) await notify(full);
    return code;
  };

  // Injectable seams (used by unit tests for launch/session/signal flows).
  const findApp = deps.findYandexMusic ?? findYandexMusic;
  const closeInstances = deps.closeRunningInstances ?? closeRunningInstances;
  const countInstances = deps.countRunningInstances ?? countRunningInstances;
  const pickPort = deps.getFreePort ?? getFreePort;
  const launch = deps.launchApp ?? launchApp;
  const launchPlain = deps.launchPlainApp ?? launchPlainApp;
  const focus = deps.focusExisting ?? focusExisting;
  const runSupervise = deps.supervise ?? supervise;
  const signalTarget = deps.signalTarget ?? process;

  if (opts.attach) {
    let source;
    try {
      source = await readPluginSource();
    } catch (error) {
      return fail(error.message, null);
    }
    const signals = stopSignals(log, signalTarget);
    log(`Подключение к запущенной Яндекс Музыке на CDP-порту ${opts.attach}`);
    const video = await startVideoServiceForSession(deps, log);
    try {
      const result = await runSupervise({
        port: opts.attach,
        source,
        log,
        shouldContinue: () => true,
        timeoutMs: opts.timeout,
        pollMs: 250,
        abortSignal: signals.signal,
        stopWhenTargetMissing: true,
        clientInitExpression: video.expression || undefined,
      });
      if (!result.injected && !signals.signal.aborted) {
        return fail(`Не удалось найти страницу Яндекс Музыки на CDP-порту ${opts.attach}`);
      }
      return 0;
    } catch (error) {
      return fail('Не удалось подключиться к Яндекс Музыке по CDP', error);
    } finally {
      signals.cleanup();
      try { await video.service?.close?.(); } catch { /* ignore */ }
    }
  }

  let exeInfo;
  try {
    if (opts.app) {
      const exePath = path.resolve(opts.app);
      exeInfo = { exePath, dir: path.dirname(exePath) };
    } else {
      exeInfo = findApp({ env });
    }
  } catch (error) {
    return fail(error.message, null);
  }
  const { exePath } = exeInfo;
  const profileDir = opts.profile ? path.resolve(opts.profile) : null;
  const makeStore = deps.createSessionStore ?? createSessionStore;
  const store = deps.sessionStore ?? makeStore(stateDir);

  // A second shortcut click must not restart a working or still-starting plugin session.
  const existing = store.read();
  if (existing) {
    const status = await store.inspect(existing);
    if (status.state === 'starting') {
      log(`Customizer уже запускается (pid ${existing.pid}, CDP-порт ${existing.port}); повторный запуск не нужен`);
      return 0;
    }
    if (status.state === 'ready') {
      log(`Customizer уже запущен (pid ${existing.pid}, CDP-порт ${existing.port}); повторный запуск не нужен`);
      if (!profileDir && !deps.noFocus) {
        try { focus({ exePath, profile: null }); } catch (error) { log(`Не удалось сфокусировать окно: ${error.message}`); }
      }
      return 0;
    }
    store.remove();
    log('Удалён устаревший lock-файл сессии');
  }

  let source;
  try {
    source = await readPluginSource();
  } catch (error) {
    return fail(error.message, null);
  }

  let port;
  try {
    port = opts.port ?? await pickPort();
  } catch (error) {
    return fail('Не удалось выбрать локальный порт', error);
  }

  // Acquire the lock atomically BEFORE touching a running Music. Two rapid launches race
  // only on this exclusive create: the loser exits (or focuses a ready window) and can never
  // close a process that the winner has just launched.
  let acquired;
  try {
    acquired = await store.acquire({ port, profile: profileDir, exePath });
  } catch (error) {
    return fail('Не удалось создать lock-файл сессии', error);
  }
  if (!acquired.acquired) {
    const existingPid = acquired.existing?.pid ?? '?';
    if (acquired.state === 'ready') {
      log(`Другой экземпляр Customizer уже работает (pid ${existingPid}); выходим`);
      if (!profileDir && !deps.noFocus) {
        try { focus({ exePath, profile: null }); } catch { /* ignore */ }
      }
    } else {
      log(`Другой экземпляр Customizer уже запускается (pid ${existingPid}); выходим`);
    }
    return 0;
  }

  let lockHeld = true;
  const releaseLock = () => {
    if (!lockHeld) return;
    lockHeld = false;
    try { store.release(); } catch { /* ignore */ }
  };
  let videoService = null;

  try {
    if (opts.noRestart) {
      const count = await countInstances({ exePath, profileDir });
      if (count > 0) {
        releaseLock();
        return fail('Яндекс Музыка уже запущена. Закрой её и запусти Customizer снова (или убери --no-restart).');
      }
    } else {
      const closed = await closeInstances({ exePath, profileDir, timeoutMs: 3000 });
      if (closed.matched > 0) {
        log(`Закрыто процессов Яндекс Музыки: ${closed.matched}; перезапускаем с плагином`);
      }
    }
  } catch (error) {
    releaseLock();
    return fail('Не удалось подготовить запуск Яндекс Музыки', error);
  }

  log(`Запуск Яндекс Музыки: ${exePath} (CDP-порт ${port}${profileDir ? `, профиль ${profileDir}` : ''})`);

  let child;
  let childExited = false;
  let childError = null;
  let exitPromise;
  try {
    child = launch({ exePath, port, profile: profileDir });
    exitPromise = new Promise((resolve) => {
      child.once('exit', (code, signal) => {
        childExited = true;
        resolve({ code, signal });
      });
      child.once('error', (error) => {
        childExited = true;
        childError = error;
        resolve({ error });
      });
    });
  } catch (error) {
    releaseLock();
    return fail('Не удалось запустить Яндекс Музыку', error);
  }

  const signals = stopSignals(log, signalTarget);
  // Autostart integration only makes sense for the real profile. Tests use --profile or a
  // custom --state-dir and must never touch the user's Startup folder.
  const monitorEnabled = !profileDir && !opts.attach && !deps.disableAutostartSync;
  const auto = deps.autostart ?? {
    syncStartupShortcut: syncStartupShortcutDefault,
    writeAutostartEnabled,
  };
  const videoSession = await startVideoServiceForSession(deps, log);
  videoService = videoSession.service;
  const videoInitExpression = videoSession.expression;
  const sessionAbort = new AbortController();
  const onSignalAbort = () => sessionAbort.abort();
  signals.signal.addEventListener('abort', onSignalAbort, { once: true });
  let autostartSynced = null;
  let detachHandled = false;
  let detachPromise = null;
  const handleSnapshot = async (raw, client) => {
    let snapshot;
    try {
      snapshot = raw ? JSON.parse(raw) : null;
    } catch {
      return;
    }
    if (!snapshot) return;
    let settings = null;
    try {
      settings = snapshot.settings ? JSON.parse(snapshot.settings) : null;
    } catch {
      settings = null;
    }
    if (settings) {
      const enabled = settings.general?.autostart !== false;
      if (autostartSynced !== enabled) {
        autostartSynced = enabled;
        try {
          auto.writeAutostartEnabled?.(stateDir, enabled);
          const iconPath = exeInfo?.dir ? path.join(exeInfo.dir, 'resources', 'assets', 'icon.ico') : '';
          await auto.syncStartupShortcut({ enabled, stateDir, projectRoot: ROOT, env, iconPath });
          log(enabled ? 'Автозапуск вместе с Яндекс Музыкой включён' : 'Автозапуск вместе с Яндекс Музыкой отключён');
        } catch (error) {
          log(`Не удалось обновить автозапуск: ${error.message}`);
        }
      }
    }
    let command = null;
    try {
      command = snapshot.command ? JSON.parse(snapshot.command) : null;
    } catch {
      command = null;
    }
    if (command?.cmd === 'detach' && !detachHandled) {
      detachHandled = true;
      // Remove Customizer from Yandex Music: disable autostart, close the instrumented
      // Music and start a normal one (no CDP, detached so it survives the host exit).
      // The session waits for this promise before exiting.
      detachPromise = (async () => {
        log('Получена команда «Убрать Customizer из Яндекс Музыки»: перезапускаем Музыку без Customizer');
        try {
          auto.writeAutostartEnabled?.(stateDir, false);
          await auto.syncStartupShortcut({ enabled: false, stateDir, projectRoot: ROOT, env });
          autostartSynced = false;
        } catch (error) {
          log(`Не удалось отключить автозапуск: ${error.message}`);
        }
        try {
          if (client?.injectedScriptId) {
            await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: client.injectedScriptId });
          }
        } catch (error) {
          log(`Не удалось снять правило внедрения: ${error.message}`);
        }
        try {
          await client?.send?.('Runtime.evaluate', {
            expression: TRACE_WIPE_EXPRESSION,
            awaitPromise: true,
            returnByValue: true,
          });
          log('Следы Customizer в профиле Яндекс Музыки удалены');
        } catch {
          // The page may already be unavailable; the plugin also clears stale commands on init.
        }
        try {
          await closeInstances({ exePath, profileDir, timeoutMs: 3000 });
        } catch (error) {
          log(`Не удалось закрыть инструментированную Яндекс Музыку: ${error.message}`);
        }
        try {
          await delay(400);
          launchPlain({ exePath });
          log('Customizer убран из Яндекс Музыки: Музыка перезапущена без плагина, автозапуск отключён');
        } catch (error) {
          log(`Не удалось запустить Яндекс Музыку без Customizer: ${error.message}`);
        }
        sessionAbort.abort();
      })();
    }
  };
  try {
    const result = await runSupervise({
      port,
      source,
      log,
      shouldContinue: () => !childExited && !signals.signal.aborted && !sessionAbort.signal.aborted,
      timeoutMs: opts.timeout,
      pollMs: 250,
      abortSignal: sessionAbort.signal,
      pollPageMs: monitorEnabled ? (deps.pollPageMs ?? 1200) : 0,
      onPageSnapshot: monitorEnabled ? handleSnapshot : null,
      clientInitExpression: videoInitExpression || undefined,
    });
    if (!result.injected) {
      const reason = childError?.message
        || (childExited ? 'Приложение завершилось до подключения плагина' : 'Не удалось подключиться к окну Яндекс Музыки');
      throw new Error(reason);
    }
    // A detach command closes Music and launches a normal instance; wait until the
    // replacement process has been started before finishing the session.
    if (detachPromise) await detachPromise;
    if (signals.signal.aborted) {
      log('Хост остановлен по сигналу; Яндекс Музыка оставлена запущенной');
      return 0;
    }
    if (sessionAbort.signal.aborted) {
      log('Хост остановлен после команды из Customizer; Яндекс Музыка оставлена запущенной');
      return 0;
    }
    const exit = await Promise.race([exitPromise, delay(2000).then(() => ({ timeout: true }))]);
    if (exit?.timeout) {
      log('Сеанс плагина завершён');
    } else if (exit?.error) {
      log(`Процесс Яндекс Музыки завершился с ошибкой: ${exit.error.message}`);
    } else {
      log(`Яндекс Музыка завершилась (код ${exit?.code ?? 'n/a'}); хост остановлен`);
    }
    return 0;
  } catch (error) {
    log(`Ошибка сеанса: ${error.stack || error.message}`);
    if (!childExited) {
      try {
        await closeInstances({ exePath, profileDir, timeoutMs: 2000 });
      } catch (closeError) {
        log(`Не удалось закрыть процесс после ошибки: ${closeError.message}`);
      }
      await Promise.race([exitPromise, delay(2500)]);
    }
    stderr.write?.(`[YMC] Не удалось запустить Customizer: ${error.message}\n`);
    if (notify) await notify(`Не удалось запустить Customizer: ${error.message}`);
    return 2;
  } finally {
    try { signals.signal.removeEventListener('abort', onSignalAbort); } catch { /* ignore */ }
    signals.cleanup();
    try { await videoService?.close?.(); } catch { /* ignore */ }
    releaseLock();
  }
}

const invokedDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && path.resolve(process.argv[1]).toLowerCase() === THIS_FILE.toLowerCase();
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  main()
    .then((code) => { process.exitCode = code; })
    .catch((error) => {
      console.error('[YMC] Необработанная ошибка:', error);
      process.exitCode = 1;
    });
}
