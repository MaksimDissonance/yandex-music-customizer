import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runPowerShell } from './processControl.js';

export const STARTUP_SHORTCUT_NAME = 'Яндекс Музыка — Customizer.lnk';
export const AUTOSTART_STATE_FILE = 'autostart.json';

function b64(value) {
  return Buffer.from(String(value ?? ''), 'utf8').toString('base64');
}

function vbsQuote(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

/** Builds a hidden WSH launcher that starts the Node host CLI with no console window. */
export function buildVbs({ nodeExe, cliJs, projectRoot, args = '--hidden' }) {
  const command = `${vbsQuote(nodeExe)} ${vbsQuote(cliJs)} ${args}`;
  return [
    'Set sh = CreateObject("WScript.Shell")',
    `sh.CurrentDirectory = ${vbsQuote(projectRoot)}`,
    `sh.Run ${vbsQuote(command)}, 0, False`,
    '',
  ].join('\r\n');
}

export function writeVbsFile(filePath, vbs) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(vbs, 'utf16le')]));
}

export function startupDir(env = process.env) {
  const appData = env.APPDATA || path.join(env.USERPROFILE || os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
}

export function startupShortcutPath(env = process.env) {
  return path.join(startupDir(env), STARTUP_SHORTCUT_NAME);
}

export function watchVbsPath(stateDir) {
  return path.join(stateDir, 'watch.vbs');
}

function buildStartupShortcutScript({ shortcutPath, targetPath, args, workingDirectory, iconPath, description }) {
  return `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
function Dec([string]$value) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($value)) }
$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut((Dec('${b64(shortcutPath)}')))
$sc.TargetPath = (Dec('${b64(targetPath)}'))
$sc.Arguments = (Dec('${b64(args)}'))
$sc.WorkingDirectory = (Dec('${b64(workingDirectory)}'))
$icon = Dec('${b64(iconPath || '')}')
if ($icon -and (Test-Path -LiteralPath $icon)) { $sc.IconLocation = $icon + ',0' }
$sc.Description = (Dec('${b64(description || '')}'))
$sc.Save()
Write-Output 'created'
`;
}

/**
 * Creates or removes the user's Startup shortcut for the resident autostart watcher.
 * The watcher polls for Yandex Music and connects the customizer whenever the app starts.
 */
export async function syncStartupShortcut({
  enabled,
  stateDir,
  projectRoot,
  env = process.env,
  nodeExe = process.execPath,
  iconPath = '',
  runPowerShellImpl = runPowerShell,
}) {
  const linkPath = startupShortcutPath(env);
  if (!enabled) {
    let removed = false;
    try {
      if (fs.existsSync(linkPath)) {
        fs.unlinkSync(linkPath);
        removed = true;
      }
    } catch {
      removed = false;
    }
    return { enabled: false, shortcutPath: linkPath, removed };
  }
  const vbsPath = watchVbsPath(stateDir);
  const cliJs = path.join(projectRoot, 'src', 'host', 'cli.js');
  writeVbsFile(vbsPath, buildVbs({ nodeExe, cliJs, projectRoot, args: '--watch --hidden' }));
  const wscript = path.join(env.SystemRoot || env.windir || 'C:\\Windows', 'System32', 'wscript.exe');
  await runPowerShellImpl(buildStartupShortcutScript({
    shortcutPath: linkPath,
    targetPath: wscript,
    args: `//B //Nologo "${vbsPath}"`,
    workingDirectory: projectRoot,
    iconPath,
    description: 'Dissonance — кастомайзер Яндекс Музыки (запускается вместе с Музыкой)',
  }), { timeoutMs: 15000 });
  return { enabled: true, shortcutPath: linkPath, vbsPath };
}

export function autostartStatePath(stateDir) {
  return path.join(stateDir, AUTOSTART_STATE_FILE);
}

/** Autostart is enabled unless the user disabled it in the customizer settings. */
export function readAutostartEnabled(stateDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(autostartStatePath(stateDir), 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.enabled === false) return false;
  } catch {
    // Missing or corrupt state file means the default (enabled).
  }
  return true;
}

export function writeAutostartEnabled(stateDir, enabled) {
  const file = autostartStatePath(stateDir);
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ enabled: Boolean(enabled) }, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

function buildRemoveShortcutsScript() {
  return `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$name = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(STARTUP_SHORTCUT_NAME)}'))
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  if ($dir) {
    $p = Join-Path $dir $name
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force; Write-Output ('removed=' + $p) }
  }
}
`;
}

/**
 * Removes every system integration: Startup autostart, desktop and Start-menu shortcuts,
 * VBS launchers and the autostart state. The project folder itself is left for manual removal.
 */
export async function uninstallHostIntegration({
  stateDir,
  projectRoot,
  env = process.env,
  runPowerShellImpl = runPowerShell,
  logger = null,
}) {
  const result = { startup: false, shortcuts: [], files: [] };
  try {
    const removed = await syncStartupShortcut({ enabled: false, stateDir, projectRoot, env, runPowerShellImpl });
    result.startup = Boolean(removed.removed);
  } catch (error) {
    logger?.(`Не удалось убрать автозапуск: ${error.message}`);
  }
  for (const file of [watchVbsPath(stateDir), path.join(stateDir, 'launch.vbs')]) {
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
        result.files.push(file);
      }
    } catch {
      // ignore
    }
  }
  try {
    const output = await runPowerShellImpl(buildRemoveShortcutsScript(), { timeoutMs: 15000 });
    result.shortcuts = String(output ?? '').split(/\r?\n/).map((line) => line.trim())
      .filter((line) => line.startsWith('removed='))
      .map((line) => line.slice('removed='.length));
  } catch (error) {
    logger?.(`Не удалось удалить ярлыки: ${error.message}`);
  }
  writeAutostartEnabled(stateDir, false);
  return result;
}
