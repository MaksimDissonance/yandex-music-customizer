export const DEFAULT_ARGS = Object.freeze({
  profile: null,
  port: null,
  app: null,
  attach: null,
  noRestart: false,
  stateDir: null,
  hidden: false,
  watch: false,
  timeout: 30000,
  help: false,
});

function parseInteger(value, flag, min, max) {
  if (!/^\d+$/.test(String(value).trim())) {
    throw new Error(`Для ${flag} нужно целое число, получено: ${value}`);
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    throw new Error(`${flag} должен быть в диапазоне ${min}..${max}, получено: ${value}`);
  }
  return number;
}

const VALUE_FLAGS = new Set(['--profile', '--port', '--app', '--attach', '--state-dir', '--timeout']);
const BOOL_FLAGS = new Set(['--no-restart', '--hidden', '--watch', '--help', '-h']);

export function parseArgs(argv = []) {
  const opts = { ...DEFAULT_ARGS };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (typeof raw !== 'string') continue;
    let flag = raw;
    let inline = null;
    const eq = raw.indexOf('=');
    if (raw.startsWith('--') && eq > 0) {
      flag = raw.slice(0, eq);
      inline = raw.slice(eq + 1);
    }

    if (BOOL_FLAGS.has(flag)) {
      if (inline !== null) throw new Error(`Флаг ${flag} не принимает значение`);
      if (flag === '--no-restart') opts.noRestart = true;
      else if (flag === '--hidden') opts.hidden = true;
      else if (flag === '--watch') opts.watch = true;
      else opts.help = true;
      continue;
    }

    if (!VALUE_FLAGS.has(flag)) {
      throw new Error(`Неизвестный аргумент: ${raw}`);
    }

    const takeValue = () => {
      if (inline !== null) return inline;
      i += 1;
      if (i >= argv.length) throw new Error(`Для ${flag} нужно значение`);
      return argv[i];
    };

    switch (flag) {
      case '--profile': opts.profile = takeValue(); break;
      case '--port': opts.port = parseInteger(takeValue(), '--port', 1, 65535); break;
      case '--app': opts.app = takeValue(); break;
      case '--attach': opts.attach = parseInteger(takeValue(), '--attach', 1, 65535); break;
      case '--state-dir': opts.stateDir = takeValue(); break;
      case '--timeout': opts.timeout = parseInteger(takeValue(), '--timeout', 1000, 600000); break;
      default: throw new Error(`Неизвестный аргумент: ${raw}`);
    }
  }
  return opts;
}
