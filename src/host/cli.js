import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './args.js';
import { findYandexMusic } from './appLocator.js';
import {
  closeRunningInstances,
  countRunningInstances,
  focusExisting,
  getFreePort,
  launchApp,
} from './processControl.js';
import { createSessionStore } from './session.js';
import { createLogger } from './log.js';
import { connectCdp, injectSource, waitForPageTarget } from './cdp.js';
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
  --help, -h         показать эту справку

Горячая клавиша внутри приложения: Ctrl+Shift+Y. Выход из Яндекс Музыки завершает хост.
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
export async function supervise({
  port,
  source,
  log,
  shouldContinue,
  timeoutMs = 30000,
  pollMs = 250,
  abortSignal,
  stopWhenTargetMissing = false,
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
      });
      if (!result.injected && !signals.signal.aborted) {
        return fail(`Не удалось найти страницу Яндекс Музыки на CDP-порту ${opts.attach}`);
      }
      return 0;
    } catch (error) {
      return fail('Не удалось подключиться к Яндекс Музыке по CDP', error);
    } finally {
      signals.cleanup();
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
  try {
    const result = await runSupervise({
      port,
      source,
      log,
      shouldContinue: () => !childExited && !signals.signal.aborted,
      timeoutMs: opts.timeout,
      pollMs: 250,
      abortSignal: signals.signal,
    });
    if (!result.injected) {
      const reason = childError?.message
        || (childExited ? 'Приложение завершилось до подключения плагина' : 'Не удалось подключиться к окну Яндекс Музыки');
      throw new Error(reason);
    }
    if (signals.signal.aborted) {
      log('Хост остановлен по сигналу; Яндекс Музыка оставлена запущенной');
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
    signals.cleanup();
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
