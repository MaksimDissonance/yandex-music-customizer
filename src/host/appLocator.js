import fs from 'node:fs';
import path from 'node:path';

const NOT_FOUND = 'Яндекс Музыка не найдена. Установи приложение или укажи путь к нему через --app или переменную YMC_YM_PATH.';

function pickExeFromDir(dir, fsImpl, minExeBytes) {
  const asar = path.join(dir, 'resources', 'app.asar');
  let asarOk = false;
  try {
    asarOk = fsImpl.existsSync(asar);
  } catch {
    asarOk = false;
  }
  if (!asarOk) return null;

  let entries;
  try {
    entries = fsImpl.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  let best = null;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const lower = entry.name.toLowerCase();
    if (!lower.endsWith('.exe') || lower.startsWith('uninstall')) continue;
    let size = 0;
    try {
      size = fsImpl.statSync(path.join(dir, entry.name)).size;
    } catch {
      continue;
    }
    if (size < minExeBytes) continue;
    if (!best || size > best.size) best = { name: entry.name, size };
  }
  if (!best) return null;
  return { dir, exePath: path.join(dir, best.name) };
}

export function findYandexMusic({
  env = process.env,
  minExeBytes = 20 * 1024 * 1024,
  fsImpl = fs,
} = {}) {
  const candidates = [];

  if (env.YMC_YM_PATH) {
    const explicit = path.resolve(env.YMC_YM_PATH);
    let stat = null;
    try {
      stat = fsImpl.statSync(explicit);
    } catch {
      stat = null;
    }
    if (stat?.isFile()) return { dir: path.dirname(explicit), exePath: explicit };
    if (stat?.isDirectory()) {
      candidates.push(explicit);
    }
  }

  const localAppData = env.LOCALAPPDATA
    || (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Local') : null);
  if (localAppData) candidates.push(path.join(localAppData, 'Programs', 'YandexMusic'));
  if (env.PROGRAMFILES) candidates.push(path.join(env.PROGRAMFILES, 'YandexMusic'));
  if (env['PROGRAMFILES(X86)']) candidates.push(path.join(env['PROGRAMFILES(X86)'], 'YandexMusic'));

  const seen = new Set();
  for (const dir of candidates) {
    const key = path.resolve(dir).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const found = pickExeFromDir(dir, fsImpl, minExeBytes);
    if (found) return found;
  }

  throw new Error(NOT_FOUND);
}
