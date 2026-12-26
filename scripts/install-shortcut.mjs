import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlugin } from './build.mjs';
import { findYandexMusic } from '../src/host/appLocator.js';
import { runPowerShell } from '../src/host/processControl.js';
import { defaultStateDir } from '../src/host/cli.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SHORTCUT_NAME = 'Яндекс Музыка — Customizer.lnk';

function b64(value) {
  return Buffer.from(String(value ?? ''), 'utf8').toString('base64');
}

function vbsQuote(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

/**
 * Builds a hidden WSH launcher: wscript.exe runs this VBS with no console window,
 * and the VBS starts Node with the host CLI in hidden mode.
 */
export function buildVbs({ nodeExe, cliJs, projectRoot }) {
  const command = `${vbsQuote(nodeExe)} ${vbsQuote(cliJs)} --hidden`;
  return [
    'Set sh = CreateObject("WScript.Shell")',
    `sh.CurrentDirectory = ${vbsQuote(projectRoot)}`,
    `sh.Run ${vbsQuote(command)}, 0, False`,
    '',
  ].join('\r\n');
}

function buildPowerShell({ mode, name, vbsPath, projectRoot, iconPath, description }) {
  return `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'Stop'
function Dec([string]$value) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($value)) }
$name = Dec('${b64(name)}')
$vbs = Dec('${b64(vbsPath)}')
$proj = Dec('${b64(projectRoot)}')
$icon = Dec('${b64(iconPath)}')
$desc = Dec('${b64(description)}')
$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$targets = @($desktop, $programs) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | ForEach-Object { Join-Path $_ $name }
if ('${mode}' -eq 'install') {
  $ws = New-Object -ComObject WScript.Shell
  foreach ($lnk in $targets) {
    $sc = $ws.CreateShortcut($lnk)
    $sc.TargetPath = Join-Path $env:SystemRoot 'System32\\wscript.exe'
    $sc.Arguments = '//B //Nologo "' + $vbs + '"'
    $sc.WorkingDirectory = $proj
    if (Test-Path -LiteralPath $icon) { $sc.IconLocation = $icon + ',0' }
    $sc.Description = $desc
    $sc.Save()
    Write-Output ('created=' + $lnk)
  }
} else {
  foreach ($lnk in $targets) {
    if (Test-Path -LiteralPath $lnk) {
      Remove-Item -LiteralPath $lnk -Force
      Write-Output ('removed=' + $lnk)
    }
  }
  if (Test-Path -LiteralPath $vbs) {
    Remove-Item -LiteralPath $vbs -Force
    Write-Output ('removed=' + $vbs)
  }
}
`;
}

export async function installShortcut({ projectRoot = PROJECT_ROOT, env = process.env, consoleImpl = console } = {}) {
  await buildPlugin({ quiet: true });
  const ym = findYandexMusic({ env });
  const stateDir = defaultStateDir(env);
  fs.mkdirSync(stateDir, { recursive: true });
  const vbsPath = path.join(stateDir, 'launch.vbs');
  const cliJs = path.join(projectRoot, 'src', 'host', 'cli.js');
  const vbs = buildVbs({ nodeExe: process.execPath, cliJs, projectRoot });
  fs.writeFileSync(vbsPath, Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(vbs, 'utf16le')]));

  const iconPath = path.join(ym.dir, 'resources', 'assets', 'icon.ico');
  const output = await runPowerShell(buildPowerShell({
    mode: 'install',
    name: SHORTCUT_NAME,
    vbsPath,
    projectRoot,
    iconPath,
    description: 'Яндекс Музыка с плагином Customizer',
  }), { timeoutMs: 25000 });
  const created = output.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.startsWith('created='));
  consoleImpl.log(`Launcher VBS: ${vbsPath}`);
  for (const line of created) consoleImpl.log(`Ярлык создан: ${line.slice('created='.length)}`);
  if (created.length === 0) throw new Error('Не удалось создать ярлыки (папки рабочего стола и меню «Пуск» не найдены).');
  return { vbsPath, shortcuts: created.map((line) => line.slice('created='.length)) };
}

export async function uninstallShortcut({ env = process.env, consoleImpl = console } = {}) {
  const stateDir = defaultStateDir(env);
  const vbsPath = path.join(stateDir, 'launch.vbs');
  const output = await runPowerShell(buildPowerShell({
    mode: 'uninstall',
    name: SHORTCUT_NAME,
    vbsPath,
    projectRoot: PROJECT_ROOT,
    iconPath: '',
    description: '',
  }), { timeoutMs: 25000 });
  const removed = output.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.startsWith('removed='));
  for (const line of removed) consoleImpl.log(`Удалено: ${line.slice('removed='.length)}`);
  if (removed.length === 0) consoleImpl.log('Ярлыки Customizer не найдены — удалять нечего.');
  return { removed: removed.map((line) => line.slice('removed='.length)) };
}

const invokedDirectly = (() => {
  try {
    return Boolean(process.argv[1])
      && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  const mode = (process.argv[2] || 'install').toLowerCase();
  const run = mode === 'uninstall' ? uninstallShortcut() : installShortcut();
  run.catch((error) => {
    console.error(`[YMC] ${error.message}`);
    process.exitCode = 1;
  });
}
