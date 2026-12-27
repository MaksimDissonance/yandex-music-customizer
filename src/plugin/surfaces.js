import { decorDeclarations, decorKeyframesCss, DEFAULT_PATTERN_OPACITY, DEFAULT_PATTERN_SIZE } from './patterns.js';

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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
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
 * A surface can be a photo with a tint, a mesh gradient, a flat colour or a transparent
 * hole, and can add a pattern, grain, blur and rounded corners on top.
 */
export function surfacesCss(surfaces, runtime = new Map(), doc = globalThis.document) {
  if (!Array.isArray(surfaces)) return '';
  const rules = [];
  const vibeRules = [];
  const keyframes = new Map();
  let hasVibeColumn = false;
  let hasFullscreenSurface = false;
  for (const surface of surfaces) {
    if (!surface || surface.enabled === false) continue;
    const selector = String(surface.selector ?? '').trim();
    if (!isValidRuleSelector(selector, doc)) continue;
    const rt = runtime instanceof Map ? runtime.get(surface.id) : runtime?.[surface.id];
    const strength = Number.isFinite(surface.strength) ? clamp(surface.strength, 0, 1) : 0.35;
    const blur = Number.isFinite(surface.blur) ? clamp(surface.blur, 0, MAX_SURFACE_BLUR) : 0;
    const radius = Number.isFinite(surface.radius) ? Math.round(clamp(surface.radius, 0, MAX_SURFACE_RADIUS)) : 0;
    const imageUrl = rt?.url
      ? ((blur > 0 && rt.blurredUrl && rt.blurredFor === blur) ? rt.blurredUrl : rt.url)
      : null;

    const decor = decorDeclarations({
      gradient: surface.gradient ?? null,
      pattern: surface.pattern ?? 'none',
      patternColor: surface.patternColor ?? '#ffffff',
      patternSize: Number.isFinite(surface.patternSize) ? surface.patternSize : DEFAULT_PATTERN_SIZE,
      patternOpacity: Number.isFinite(surface.patternOpacity) ? surface.patternOpacity : DEFAULT_PATTERN_OPACITY,
      grain: surface.grain ?? 0,
      color: surface.color,
      strength,
      imageUrl,
      fit: surface.fit,
      animatedGradient: surface.animatedGradient === true,
    });
    let decl = decor.decl;
    // Always emit the radius (0 = square corners) so the "Скругление" control really changes
    // the corners instead of silently inheriting the app's own rounding at 0.
    decl += `border-radius:${radius}px!important;`;
    if (decor.animated) {
      keyframes.set(decor.animationName, decorKeyframesCss(decor));
      decl += `animation:${decor.animationName} 20s ease-in-out infinite alternate!important;`;
    }
    rules.push(`:root:root:root ${selector}{${decl}}`);
    if (/FullscreenPlayerDesktop_root/.test(selector)) hasFullscreenSurface = true;

    if (/Content_main|VibePage_root|MainPage_vibeWidgetContainer/.test(selector)) {
      // On the Vibe home layout the main column starts below a 20px top strip and the
      // Vibe animation canvas sits above its parent's background. Painting a ::before on
      // the column wrapper (extended up to the window edge) gives one continuous background
      // that covers the top strip too; the real elements are made transparent below.
      hasVibeColumn = true;
      let pseudoDecl = `${decor.decl}border-radius:0!important;`;
      if (decor.animated) pseudoDecl += `animation:${decor.animationName} 20s ease-in-out infinite alternate!important;`;
      vibeRules.push(':root:root:root [class*="Content_root_newVibe"]::before{content:"";position:absolute;left:0;right:0;'
        + 'top:calc(-1 * var(--ymc-vibe-top, 20px));bottom:0;z-index:0;pointer-events:none;'
        + `${pseudoDecl}}`);
    }
  }
  if (!rules.length) return '';
  let css = rules.join('\n');
  if (hasVibeColumn) {
    css += '\n:root:root:root [class*="Content_root_newVibe"]{position:relative!important;overflow:visible!important;}';
    css += `\n${vibeRules.join('\n')}`;
    // Remove the Vibe layout's own orange gradient and keep the real column elements
    // transparent on Vibe home so the wrapper ::before is what the user sees.
    css += '\n:root:root:root:has(main[class*="Content_main_newVibe"]) [class*="DefaultLayout_rootNewVibe"]{background-image:none!important;}';
    css += '\n:root:root:root:has(main[class*="Content_main_newVibe"]) [class*="Content_main_newVibe"],'
      + ':root:root:root:has(main[class*="Content_main_newVibe"]) [class*="Content_root_newVibe"],'
      + ':root:root:root:has(main[class*="Content_main_newVibe"]) [class*="VibePage_root"],'
      + ':root:root:root:has(main[class*="Content_main_newVibe"]) [class*="MainPage_vibeWidgetContainer"]'
      + '{background-image:none!important;background-color:transparent!important;animation:none!important;border-radius:0!important;}';
    css += '\n:root:root:root [class*="VibeWidgetAnimation_root"]{display:none!important;}';
  }
  if (keyframes.size) css += `\n${[...keyframes.values()].join('\n')}`;
  if (hasFullscreenSurface) {
    // The fullscreen player's side panels (lyrics mode, play queue) paint fixed-color fade bands
    // that show as grey rectangles over a custom player background; hide the bands and fade the
    // panel content itself out at the same edges with a mask instead.
    css += '\n:root:root:root [class*="FullscreenPlayerDesktop_root"] [class*="SyncLyrics_content"]::after{display:none!important;}'
      + '\n:root:root:root [class*="FullscreenPlayerDesktop_root"] [class*="SyncLyrics_content"]{-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;}'
      + '\n:root:root:root [class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]::before,:root:root:root [class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]::after{display:none!important;}'
      + '\n:root:root:root [class*="FullscreenPlayerDesktop_root"] [class*="PlayQueue_root"]{-webkit-mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;}';
  }
  return css;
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
