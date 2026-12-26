import fs from 'node:fs';
import path from 'node:path';

export function createLogger(stateDir, { consoleImpl = console, maxBytes = 256 * 1024 } = {}) {
  const logPath = path.join(stateDir, 'host.log');

  function write(level, message) {
    const text = String(message ?? '');
    const line = `[${new Date().toISOString()}] ${level} ${text}\n`;
    try {
      fs.mkdirSync(stateDir, { recursive: true });
      fs.appendFileSync(logPath, line, 'utf8');
      try {
        const stat = fs.statSync(logPath);
        if (stat.size > maxBytes) {
          const content = fs.readFileSync(logPath, 'utf8');
          const keep = Math.max(0, Math.floor(maxBytes / 2));
          fs.writeFileSync(logPath, content.slice(-keep), 'utf8');
        }
      } catch {
        // rotation is best-effort
      }
    } catch {
      // logging must never break the plugin
    }
    try {
      if (level === 'ERROR') consoleImpl.error?.(`[YMC] ${text}`);
      else if (level === 'WARN') consoleImpl.warn?.(`[YMC] ${text}`);
      else consoleImpl.log?.(`[YMC] ${text}`);
    } catch {
      // ignore console failures
    }
  }

  return {
    path: logPath,
    log: (message) => { write('INFO', message); },
    warn: (message) => { write('WARN', message); },
    error: (message) => { write('ERROR', message); },
  };
}
