import { normalizeHex, rgba } from './theme.js';

export const MAX_SURFACES = 60;
export const MAX_MOVE_ENTRIES = 100;
export const SURFACE_FITS = ['cover', 'contain', 'stretch'];
export const MAX_SURFACE_BLUR = 30;
export const MAX_SURFACE_RADIUS = 64;

// Ready-made targets for the most visible background layers of Yandex Music.
// Attribute selectors ignore the hashed CSS-module suffixes and survive app updates.
export const SURFACE_PRESETS = [
  {
    id: 'content',
    name: 'Основная область',
    selector: 'main[class*="Content_main"]',
    hint: 'Карточка с содержимым страницы: поиск, коллекция, альбом, артист, плейлист',
  },
  {
    id: 'sidebar',
    name: 'Боковая панель',
    selector: 'aside[class*="Navbar_root"]',
    hint: 'Левое меню, профиль и плейлисты',
  },
  {
    id: 'player',
    name: 'Полоса плеера',
    selector: 'section[class*="PlayerBarDesktopWithBackgroundProgressBar_root"]',
    hint: 'Нижняя панель с обложкой, треком и кнопками',
  },
  {
    id: 'header',
    name: 'Шапка страницы',
    selector: '[class*="averageColorBackground"]',
    hint: 'Цветной градиент от обложки на страницах альбома, артиста и плейлиста',
  },
  {
    id: 'fullscreen',
    name: 'Полноэкранный плеер',
    selector: '[class*="FullscreenPlayerDesktop_root"]',
    hint: 'Экран «Плеер на весь экран»',
  },
  {
    id: 'sheet',
    name: 'Лист «Трек»',
    selector: '[class*="TrackModal_root"]',
    hint: 'Боковая панель с текстом песни и похожими треками',
  },
  {
    id: 'vibe',
    name: 'Моя волна',
    selector: '[class*="VibePage_root"]',
    hint: 'Фон страницы «Моя волна»',
  },
];

export function findSurfacePreset(id) {
  return SURFACE_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function surfaceAssetKey(id) {
  return `surface:${id}`;
}

export function surfaceBlurAssetKey(id) {
  return `surface-blur:${id}`;
}

function cssUrl(url) {
  return String(url).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, '');
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function tintOf(surface) {
  const color = normalizeHex(surface.color) ?? '#000000';
  const strength = Number.isFinite(surface.strength) ? clamp(surface.strength, 0, 1) : 0.35;
  try {
    return rgba(color, strength);
  } catch {
    return `rgba(0,0,0,${strength})`;
  }
}

function isValidRuleSelector(selector, doc) {
  if (typeof selector !== 'string') return false;
  const s = selector.trim();
  if (s.length < 1 || s.length > 1500 || /[{}<]/.test(s)) return false;
  if (!doc?.querySelector) return true;
  try {
    doc.querySelector(s);
    return true;
  } catch {
    return false;
  }
}

/**
 * CSS for user-defined background surfaces. Every rule is prefixed with :root:root:root
 * so it wins over the app's own !important rules (including our app-wide overrides).
 * A surface can show a picture with a coloured tint, or just a fill / transparent hole.
 */
export function surfacesCss(surfaces, runtime = new Map(), doc = globalThis.document) {
  if (!Array.isArray(surfaces)) return '';
  const rules = [];
  for (const surface of surfaces) {
    if (!surface || surface.enabled === false) continue;
    const selector = String(surface.selector ?? '').trim();
    if (!isValidRuleSelector(selector, doc)) continue;
    const rt = runtime instanceof Map ? runtime.get(surface.id) : runtime?.[surface.id];
    const strength = Number.isFinite(surface.strength) ? clamp(surface.strength, 0, 1) : 0.35;
    const tint = tintOf(surface);
    const blur = Number.isFinite(surface.blur) ? clamp(surface.blur, 0, MAX_SURFACE_BLUR) : 0;
    const fit = SURFACE_FITS.includes(surface.fit) ? surface.fit : 'cover';
    const radius = Number.isFinite(surface.radius) ? Math.round(clamp(surface.radius, 0, MAX_SURFACE_RADIUS)) : 0;
    const imageUrl = rt?.url
      ? ((blur > 0 && rt.blurredUrl && rt.blurredFor === blur) ? rt.blurredUrl : rt.url)
      : null;

    let decl = '';
    if (imageUrl) {
      decl += `background-image:linear-gradient(${tint},${tint}),url("${cssUrl(imageUrl)}")!important;`
        + `background-size:${fit}!important;background-position:center!important;`
        + 'background-repeat:no-repeat!important;background-color:transparent!important;';
    } else if (strength > 0) {
      decl += `background-image:none!important;background-color:${tint}!important;`;
    } else {
      decl += 'background-image:none!important;background-color:transparent!important;';
    }
    if (radius > 0) decl += `border-radius:${radius}px!important;`;
    rules.push(`:root:root:root ${selector}{${decl}}`);
  }
  return rules.join('\n');
}

/** CSS for user-moved elements. `translate` is used instead of `transform` so the app's own transforms survive. */
export function moveCss(entries, doc = globalThis.document) {
  if (!Array.isArray(entries)) return '';
  const rules = [];
  for (const entry of entries) {
    if (!entry || entry.enabled === false) continue;
    const selector = String(entry.selector ?? '').trim();
    if (!isValidRuleSelector(selector, doc)) continue;
    const dx = Number.isFinite(entry.dx) ? Math.round(entry.dx) : 0;
    const dy = Number.isFinite(entry.dy) ? Math.round(entry.dy) : 0;
    if (dx === 0 && dy === 0) continue;
    rules.push(`:root:root:root ${selector}{translate:${dx}px ${dy}px!important;}`);
  }
  return rules.join('\n');
}

export function movePreviewCss(selector, dx, dy, doc = globalThis.document) {
  if (!isValidRuleSelector(selector, doc)) return '';
  const x = Number.isFinite(dx) ? Math.round(dx) : 0;
  const y = Number.isFinite(dy) ? Math.round(dy) : 0;
  return `:root:root:root ${selector.trim()}{translate:${x}px ${y}px!important;}`;
}

function alphaOf(color) {
  if (!color || color === 'transparent') return 0;
  const match = /rgba?\(([^)]+)\)/.exec(color);
  if (!match) return color.startsWith('color(') ? 1 : 0;
  const parts = match[1].split(/[,/ ]+/).filter(Boolean);
  return parts.length >= 4 ? Number(parts[3]) : 1;
}

function isOwnNode(el) {
  const tag = String(el?.tagName || '').toUpperCase();
  if (tag === 'YMC-CUSTOMIZER' || tag === 'YMC-BACKDROP') return true;
  const cls = String(el?.getAttribute?.('class') || '');
  return /CommonLayout_root|DefaultLayout_root/.test(cls);
}

function isPainted(el, win) {
  const cs = win.getComputedStyle(el);
  if (alphaOf(cs.backgroundColor) > 0.02) return true;
  return Boolean(cs.backgroundImage && cs.backgroundImage !== 'none');
}

/**
 * Resolves the element under the cursor to the nearest ancestor that actually paints a
 * background (so clicking text picks the panel behind it) while still allowing huge
 * panels such as the main content card that the hide-picker would refuse.
 */
export function resolveSurfaceTarget(target, doc = globalThis.document, ignore = () => false, win = globalThis.window) {
  let el = target;
  if (el && el.nodeType !== 1) el = el.parentElement;
  if (!el || el.nodeType !== 1) return null;
  if (el === doc.body || el === doc.documentElement) return null;
  try {
    if (ignore(el) || el.closest?.('ymc-customizer, ymc-backdrop')) return null;
  } catch {
    return null;
  }
  let node = el;
  let fallback = null;
  for (let depth = 0; depth < 14 && node && node !== doc.body && node !== doc.documentElement; depth += 1) {
    if (isOwnNode(node) || ignore(node)) break;
    const rect = node.getBoundingClientRect?.();
    if (!fallback && rect && rect.width * rect.height > 400) fallback = node;
    if (isPainted(node, win)) return node;
    node = node.parentElement;
  }
  return fallback;
}

export function startSurfacePicker({ doc, win = globalThis.window, ignore = () => false, onHover, onPick, onCancel }) {
  let stopped = false;
  const targetOf = (event) => {
    let target = event.target;
    if (target && target.nodeType !== 1) target = target.parentElement;
    return target ?? null;
  };
  const handleMove = (event) => {
    if (stopped) return;
    onHover?.(resolveSurfaceTarget(targetOf(event), doc, ignore, win));
  };
  const handleClick = (event) => {
    if (stopped) return;
    const el = resolveSurfaceTarget(targetOf(event), doc, ignore, win);
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    stop();
    onPick?.(el);
  };
  const handleKey = (event) => {
    if (stopped) return;
    if (event.key === 'Escape' || event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      stop();
      onCancel?.();
    }
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    doc.removeEventListener('pointermove', handleMove, true);
    doc.removeEventListener('click', handleClick, true);
    doc.removeEventListener('keydown', handleKey, true);
  };
  doc.addEventListener('pointermove', handleMove, true);
  doc.addEventListener('click', handleClick, true);
  doc.addEventListener('keydown', handleKey, true);
  return stop;
}
