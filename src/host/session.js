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

export function createSessionStore(stateDir, deps = {}) {
  const {
    pid = process.pid,
    isAliveImpl = isProcessAlive,
    probeImpl = probePort,
    startupGraceMs = 60000,
    now = () => Date.now(),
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

  async function isActive(record = read()) {
    if (!record) return false;
    if (!isAliveImpl(record.pid)) return false;
    if (Number.isInteger(record.port) && record.port > 0) {
      try {
        if (await probeImpl(record.port)) return true;
      } catch {
        // fall through to the startup grace check
      }
    }
    const age = now() - (Number(record.startedAt) || 0);
    return age >= 0 && age < startupGraceMs;
  }

  async function acquire({ port, profile = null, exePath = null }) {
    const existing = read();
    if (existing && existing.pid !== pid && await isActive(existing)) {
      return { acquired: false, existing };
    }
    fs.mkdirSync(stateDir, { recursive: true });
    const record = {
      pid,
      port,
      profile: profile ?? null,
      exePath: exePath ?? null,
      startedAt: now(),
    };
    const tmp = `${lockPath}.${pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(record, null, 2), 'utf8');
    fs.renameSync(tmp, lockPath);
    return { acquired: true, record, replaced: existing ?? null };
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

  return { lockPath, read, isActive, acquire, release, remove };
}
