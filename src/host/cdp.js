const APP_URL_PREFIX = 'music-application://desktop';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchPageTarget(port, { fetchImpl = fetch, timeoutMs = 1500 } = {}) {
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response?.ok) return null;
    const list = await response.json();
    if (!Array.isArray(list)) return null;
    return list.find((item) => (
      item && item.type === 'page'
      && typeof item.url === 'string'
      && item.url.startsWith(APP_URL_PREFIX)
      && typeof item.webSocketDebuggerUrl === 'string'
    )) ?? null;
  } catch {
    return null;
  }
}

export async function waitForPageTarget(port, {
  timeoutMs = 30000,
  shouldContinue = () => true,
  pollMs = 250,
  fetchImpl = fetch,
} = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!shouldContinue()) break;
    const target = await fetchPageTarget(port, { fetchImpl });
    if (target) return target;
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await delay(Math.min(pollMs, remaining));
  }
  throw new Error(`Не удалось подключиться к CDP Яндекс Музыки на порту ${port}. Приложение не запустилось или не открыло окно.`);
}

export function connectCdp(wsUrl, { WebSocketImpl = globalThis.WebSocket, timeoutMs = 8000 } = {}) {
  if (!WebSocketImpl) {
    return Promise.reject(new Error('В этой версии Node.js нет WebSocket. Нужен Node.js 22 или новее.'));
  }
  return new Promise((resolve, reject) => {
    let ws;
    try {
      ws = new WebSocketImpl(wsUrl);
    } catch (error) {
      reject(error);
      return;
    }

    let opened = false;
    let closedFlag = false;
    let seq = 0;
    const pending = new Map();
    let closedResolve;
    const closed = new Promise((resolveClosed) => { closedResolve = resolveClosed; });

    const failAll = (error) => {
      for (const entry of pending.values()) entry.reject(error);
      pending.clear();
    };

    const timer = setTimeout(() => {
      if (opened) return;
      try { ws.close(); } catch { /* ignore */ }
      reject(new Error('Таймаут подключения к CDP.'));
    }, timeoutMs);

    const send = (method, params = {}) => new Promise((resolveCommand, rejectCommand) => {
      if (closedFlag) {
        rejectCommand(new Error('CDP-соединение закрыто.'));
        return;
      }
      const id = ++seq;
      pending.set(id, { resolve: resolveCommand, reject: rejectCommand });
      try {
        ws.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        pending.delete(id);
        rejectCommand(error);
      }
    });

    const close = () => {
      if (closedFlag) return;
      try { ws.close(); } catch { /* ignore */ }
    };

    const client = { send, close, closed };

    ws.addEventListener('open', () => {
      if (opened || closedFlag) return;
      opened = true;
      clearTimeout(timer);
      resolve(client);
    });

    ws.addEventListener('message', (event) => {
      let message;
      try {
        const raw = typeof event.data === 'string' ? event.data : String(event.data);
        message = JSON.parse(raw);
      } catch {
        return;
      }
      if (!message || typeof message.id !== 'number') return;
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) {
        entry.reject(new Error(message.error.message || JSON.stringify(message.error)));
      } else {
        entry.resolve(message.result ?? {});
      }
    });

    ws.addEventListener('error', () => {
      if (!opened) {
        clearTimeout(timer);
        reject(new Error('Ошибка подключения к CDP.'));
      }
    });

    ws.addEventListener('close', () => {
      if (closedFlag) return;
      closedFlag = true;
      clearTimeout(timer);
      if (!opened) {
        reject(new Error('CDP-соединение закрыто до подключения.'));
      }
      failAll(new Error('CDP-соединение закрыто.'));
      closedResolve();
    });
  });
}

export async function injectSource(client, source) {
  await client.send('Page.enable');
  const added = await client.send('Page.addScriptToEvaluateOnNewDocument', { source });
  if (added && typeof added === 'object' && added.identifier) {
    client.injectedScriptId = added.identifier;
  }
  await client.send('Runtime.evaluate', {
    expression: source,
    awaitPromise: false,
    returnByValue: false,
  });
  return added;
}
