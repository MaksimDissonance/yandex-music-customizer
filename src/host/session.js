import fs from 'node:fs';
import path from 'node:path';

export function isProcessAlive(pid, killImpl = process.kill) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    killImpl(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export async function probePort(port, { fetchImpl = fetch, timeoutMs = 1500 } = {}) {
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/json/version`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createSessionStore(stateDir, deps = {}) {
  const {
    pid = process.pid,
    isAliveImpl = isProcessAlive,
    probeImpl = probePort,
    startupGraceMs = 60000,
    now = () => Date.now(),
    lockRetryDelayMs = 25,
  } = deps;
  const lockPath = path.join(stateDir, 'session.json');

  function read() {
    try {
      const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || !Number.isInteger(parsed.pid)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Classifies the lock without modifying it:
   * - none: no lock file
   * - ready: owning host is alive and its CDP port answers (safe to focus the window)
   * - starting: owning host is alive, port is not up yet, lock is within the startup grace
   *   window (a second launcher must just exit; launching Music without the debug port here
   *   would steal the single-instance lock and break the first host)
   * - stale: owner is dead, or the port never came up within the grace window
   */
  async function inspect(record = read()) {
    if (!record) return { state: 'none', record: null };
    if (!isAliveImpl(record.pid)) return { state: 'stale', record };
    let portReady = false;
    if (Number.isInteger(record.port) && record.port > 0) {
      try {
        portReady = Boolean(await probeImpl(record.port));
      } catch {
        portReady = false;
      }
    }
    if (portReady) return { state: 'ready', record };
    const age = now() - (Number(record.startedAt) || 0);
    if (age >= 0 && age < startupGraceMs) return { state: 'starting', record };
    return { state: 'stale', record };
  }

  async function isActive(record = read()) {
    const { state } = await inspect(record);
    return state === 'ready' || state === 'starting';
  }

  async function acquire({ port, profile = null, exePath = null }) {
    fs.mkdirSync(stateDir, { recursive: true });
    const record = {
      pid,
      port,
      profile: profile ?? null,
      exePath: exePath ?? null,
      startedAt: now(),
    };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      let fd;
      try {
        // Exclusive create is the atomic part: only one host can win this call.
        fd = fs.openSync(lockPath, 'wx');
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error;

        let existing = read();
        if (!existing) {
          // Another host may be between exclusive open and write, or the file is corrupt.
          await delay(lockRetryDelayMs);
          existing = read();
          if (!existing) {
            remove();
            continue;
          }
        }
        if (existing.pid === pid) {
          remove();
          continue;
        }
        const status = await inspect(existing);
        if (status.state === 'ready' || status.state === 'starting') {
          return { acquired: false, existing, state: status.state };
        }
        // Stale lock: remove it only if it still holds the record we inspected.
        const current = read();
        if (current && current.pid === existing.pid && current.startedAt === existing.startedAt) {
          remove();
        }
        continue;
      }

      try {
        fs.writeFileSync(fd, JSON.stringify(record, null, 2), 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      return { acquired: true, record };
    }

    const existing = read();
    return { acquired: false, existing, state: existing ? 'starting' : 'busy' };
  }

  function release() {
    const existing = read();
    if (existing && existing.pid !== pid) return false;
    try {
      fs.rmSync(lockPath, { force: true });
      return true;
    } catch {
      return false;
    }
  }

  function remove() {
    try {
      fs.rmSync(lockPath, { force: true });
      return true;
    } catch {
      return false;
    }
  }

  return { lockPath, read, inspect, isActive, acquire, release, remove };
}
