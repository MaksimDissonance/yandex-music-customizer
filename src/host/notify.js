import { runPowerShell } from './processControl.js';

function b64(value) {
  return Buffer.from(String(value ?? ''), 'utf8').toString('base64');
}

/**
 * Hidden launches have no console, so fatal startup errors are shown as a native message box.
 */
export async function showMessageBox(text, title = 'Яндекс Музыка · Customizer') {
  const script = `
Add-Type -AssemblyName PresentationFramework
$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(text)}'))
$title = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(title)}'))
[System.Windows.MessageBox]::Show($text, $title, [System.Windows.MessageBoxButton]::OK, [System.Windows.MessageBoxImage]::Warning) | Out-Null
`;
  try {
    await runPowerShell(script, { timeoutMs: 60000 });
  } catch {
    // There is nowhere else to report a dialog failure in hidden mode.
  }
}
