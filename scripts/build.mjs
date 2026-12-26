import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

export async function buildPlugin({ quiet = false } = {}) {
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  await build({
    entryPoints: [path.join(root, 'src', 'plugin', 'index.js')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120',
    outfile: path.join(root, 'dist', 'plugin.js'),
    banner: { js: `/* YMC plugin v${pkg.version} */` },
    legalComments: 'none',
    logLevel: quiet ? 'silent' : 'info',
  });
  return path.join(root, 'dist', 'plugin.js');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildPlugin();
}
