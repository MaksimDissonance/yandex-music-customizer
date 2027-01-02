import { execFile, spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';

export function buildLaunchArgs({ port, profile = null }) {
  // Only the debugging port is passed: the local CDP client connects without an Origin header,
  // so no extra "allow origins" flag is needed (fewer unusual launch arguments in the process).
  const args = [`--remote-debugging-port=${port}`];
  if (profile) args.push(`--user-data-dir=${profile}`);
  return args;
}

function encodePowerShell(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function b64(value) {
  return Buffer.from(String(value), 'utf8').toString('base64');
}

export function runPowerShell(script, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowerShell(script)],
      { windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8', timeout: timeoutMs },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`PowerShell: ${String(stderr || stdout || error.message).trim().slice(0, 500)}`));
          return;
        }
        resolve(String(stdout ?? ''));
      },
    );
    void child;
  });
}

function buildCloseScript({ exePath, profileDir, timeoutMs }) {
  const profilePart = profileDir
    ? `$profileDir = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(profileDir)}'))`
    : "$profileDir = ''";
  return `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
$exe = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(exePath)}'))
${profilePart}
function Get-Targets {
  $items = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and ($_.ExecutablePath -ieq $exe) })
  if ($profileDir) {
    $items = @($items | Where-Object { $_.CommandLine -and ($_.CommandLine.IndexOf($profileDir, [StringComparison]::OrdinalIgnoreCase) -ge 0) })
  }
  return $items
}
$targets = @(Get-Targets)
if ($targets.Count -eq 0) {
  Write-Output 'matched=0'
  Write-Output 'remaining=0'
  exit 0
}
foreach ($p in $targets) {
  $gp = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
  if ($gp -and $gp.MainWindowHandle -ne 0) { [void]$gp.CloseMainWindow() }
}
$deadline = (Get-Date).AddMilliseconds(${Math.max(0, Number(timeoutMs) || 0)})
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 200
  $left = @(Get-Targets)
  if ($left.Count -eq 0) { break }
}
$left = @(Get-Targets)
foreach ($p in $left) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 300
$final = @(Get-Targets)
Write-Output ("matched=" + $targets.Count)
Write-Output ("remaining=" + $final.Count)
`;
}

export async function closeRunningInstances({ exePath, profileDir = null, timeoutMs = 3000 }) {
  const output = await runPowerShell(buildCloseScript({ exePath, profileDir, timeoutMs }), { timeoutMs: timeoutMs + 12000 });
  const matched = Number((/matched=(\d+)/.exec(output) ?? [])[1] ?? 0);
  const remaining = Number((/remaining=(\d+)/.exec(output) ?? [])[1] ?? 0);
  if (remaining > 0) {
    throw new Error('Не удалось закрыть запущенную Яндекс Музыку. Закрой её вручную и попробуй снова.');
  }
  return { matched, remaining };
}

function buildCountScript({ exePath, profileDir }) {
  const profilePart = profileDir
    ? `$profileDir = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(profileDir)}'))`
    : "$profileDir = ''";
  return `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
$exe = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(exePath)}'))
${profilePart}
$items = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and ($_.ExecutablePath -ieq $exe) })
if ($profileDir) {
  $items = @($items | Where-Object { $_.CommandLine -and ($_.CommandLine.IndexOf($profileDir, [StringComparison]::OrdinalIgnoreCase) -ge 0) })
}
Write-Output ("count=" + $items.Count)
`;
}

export async function countRunningInstances({ exePath, profileDir = null }) {
  const output = await runPowerShell(buildCountScript({ exePath, profileDir }), { timeoutMs: 12000 });
  return Number((/count=(\d+)/.exec(output) ?? [])[1] ?? 0);
}

/**
 * Fast watchdog probe: `tasklist` with an image-name filter takes ~50-70 ms and avoids
 * spawning a full PowerShell/CIM query every poll while the watcher waits for Music.
 * Returns null when tasklist is unavailable so callers can fall back to PowerShell.
 */
export function countImageInstances(exePath, { execFileImpl = execFile } = {}) {
  const base = path.win32.basename(String(exePath || ''));
  if (!base) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      execFileImpl(
        'tasklist.exe',
        ['/FI', `IMAGENAME eq ${base}`, '/FO', 'CSV', '/NH'],
        { windowsHide: true, maxBuffer: 1024 * 1024, timeout: 5000 },
        (error, stdout) => {
          if (error) {
            resolve(null);
            return;
          }
          const lines = String(stdout ?? '').split(/\r?\n/).filter((line) => /^\s*"/.test(line));
          resolve(lines.length);
        },
      );
    } catch {
      resolve(null);
    }
  });
}

export function launchApp({ exePath, port, profile = null }, { spawnImpl = spawn } = {}) {
  const child = spawnImpl(exePath, buildLaunchArgs({ port, profile }), {
    stdio: 'ignore',
    detached: false,
    windowsHide: false,
  });
  // The GUI process must not keep the Node event loop alive on its own: while the plugin
  // session is active the CDP WebSocket/timers hold the loop, and after SIGINT (or a failed
  // startup) the host has to be able to exit even though Yandex Music keeps running.
  child.unref();
  return child;
}

/**
 * Starts Yandex Music without CDP/debug arguments (detached so it outlives the host).
 * Used when the user removes Customizer from Yandex Music: the instrumented instance is
 * closed and replaced with a normal one.
 */
export function launchPlainApp({ exePath }, { spawnImpl = spawn } = {}) {
  const child = spawnImpl(exePath, [], { stdio: 'ignore', detached: true, windowsHide: false });
  // A failed spawn must never crash the host with an unhandled 'error' event.
  child.once('error', () => {});
  child.unref();
  return child;
}

export function focusExisting({ exePath, profile = null }) {
  const args = profile ? [`--user-data-dir=${profile}`] : [];
  const child = spawn(exePath, args, { stdio: 'ignore', detached: true, windowsHide: false });
  // A failed focus spawn must not crash the host with an unhandled 'error' event.
  child.once('error', () => {});
  child.unref();
  return child;
}

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => {
        if (port > 0) resolve(port);
        else reject(new Error('Не удалось выбрать свободный локальный порт.'));
      });
    });
  });
}
