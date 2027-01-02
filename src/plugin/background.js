import { THEME_TOKEN_SCOPE, rgba } from './theme.js';
import { decorDeclarations, decorKeyframesCss, findGradient } from './patterns.js';

export const ALLOWED_BACKGROUND_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
]);
export const MAX_BACKGROUND_BYTES = 30 * 1024 * 1024;
export const ALLOWED_TRACK_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
]);
export const MAX_TRACK_VIDEO_BYTES = 200 * 1024 * 1024;
export const ASSETS_DB_NAME = 'ymc-assets';
export const ASSETS_STORE_NAME = 'assets';
export const BACKGROUND_KEY = 'background';

export function validateBackgroundFile(file) {
  if (!file) return { ok: false, error: 'Файл не выбран' };
  if (!ALLOWED_BACKGROUND_TYPES.has(file.type)) {
    return { ok: false, error: 'Неподдерживаемый формат. Подойдут PNG, JPG, WebP, GIF, AVIF или BMP.' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Файл пустой или повреждён.' };
  }
  if (file.size > MAX_BACKGROUND_BYTES) {
    return { ok: false, error: 'Файл больше 30 МБ. Выбери картинку поменьше.' };
  }
  return { ok: true };
}

export function validateTrackVideoFile(file) {
  if (!file) return { ok: false, error: 'Файл не выбран' };
  if (!ALLOWED_TRACK_VIDEO_TYPES.has(file.type)) {
    return { ok: false, error: 'Неподдерживаемый формат видео. Подойдут MP4 или WebM.' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Файл пустой или повреждён.' };
  }
  if (file.size > MAX_TRACK_VIDEO_BYTES) {
    return { ok: false, error: 'Видео больше 200 МБ. Выбери файл поменьше.' };
  }
  return { ok: true };
}

export function decodeImageFile(file, deps = {}) {
  const ImageCtor = deps.ImageCtor ?? globalThis.Image;
  const createObjectURL = deps.createObjectURL ?? ((blob) => URL.createObjectURL(blob));
  const revokeObjectURL = deps.revokeObjectURL ?? ((url) => URL.revokeObjectURL(url));
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = createObjectURL(file);
    } catch {
      reject(new Error('Не удалось открыть файл изображения.'));
      return;
    }
    let done = false;
    const image = new ImageCtor();
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      try {
        if (url) revokeObjectURL(url);
      } catch {
        // ignore revoke failures
      }
      fn(value);
    };
    image.onload = () => {
      const width = image.naturalWidth || image.width || 0;
      const height = image.naturalHeight || image.height || 0;
      if (width > 0 && height > 0) {
        finish(resolve, { width, height });
      } else {
        finish(reject, new Error('Не удалось определить размеры изображения.'));
      }
    };
    image.onerror = () => finish(reject, new Error('Не удалось прочитать изображение. Возможно, файл повреждён.'));
    image.src = url;
  });
}

export async function createBlurredImageBlob(blob, blurPx, deps = {}) {
  if (!Number.isFinite(blurPx) || blurPx <= 0) return null;
  try {
    const createBitmap = deps.createImageBitmap ?? globalThis.createImageBitmap?.bind(globalThis);
    if (!createBitmap) return null;
    const bitmap = await createBitmap(blob);
    const sw = bitmap.width;
    const sh = bitmap.height;
    if (!sw || !sh) {
      bitmap.close?.();
      return null;
    }
    const scale = Math.min(1, 2560 / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    let canvas;
    if (deps.createCanvas) {
      canvas = deps.createCanvas(w, h);
      canvas.width = w;
      canvas.height = h;
    } else if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(w, h);
    } else {
      const doc = deps.document ?? globalThis.document;
      canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close?.();
      return null;
    }
    ctx.filter = `blur(${blurPx}px)`;
    const pad = Math.ceil(blurPx * 2);
    ctx.drawImage(bitmap, -pad, -pad, w + pad * 2, h + pad * 2);
    bitmap.close?.();

    const toBlob = async (type, quality) => {
      // OffscreenCanvas in Chromium exposes convertToBlob (Promise-based) and has no
      // callback-style toBlob; HTMLCanvasElement has toBlob. Support both.
      if (typeof canvas.convertToBlob === 'function') {
        try {
          return (await canvas.convertToBlob({ type, quality })) ?? null;
        } catch {
          return null;
        }
      }
      if (typeof canvas.toBlob === 'function') {
        return new Promise((resolve) => {
          try {
            canvas.toBlob((result) => resolve(result ?? null), type, quality);
          } catch {
            resolve(null);
          }
        });
      }
      return null;
    };
    return (await toBlob('image/webp', 0.9)) ?? (await toBlob('image/png'));
  } catch {
    return null;
  }
}

function openAssetsDb(idb = globalThis.indexedDB) {
  return new Promise((resolve, reject) => {
    if (!idb) {
      reject(new Error('IndexedDB недоступен'));
      return;
    }
    let request;
    try {
      request = idb.open(ASSETS_DB_NAME, 1);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ASSETS_STORE_NAME)) db.createObjectStore(ASSETS_STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть хранилище фона'));
    request.onblocked = () => reject(new Error('Хранилище фона занято другим процессом'));
  });
}

async function withStore(mode, operation, idb) {
  const db = await openAssetsDb(idb);
  try {
    return await new Promise((resolve, reject) => {
      let result;
      const tx = db.transaction(ASSETS_STORE_NAME, mode);
      const store = tx.objectStore(ASSETS_STORE_NAME);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error('Ошибка хранилища фона'));
      tx.onabort = () => reject(tx.error ?? new Error('Операция с хранилищем фона отменена'));
      try {
        const request = operation(store);
        if (request) {
          request.onsuccess = () => { result = request.result; };
          request.onerror = () => reject(request.error ?? new Error('Ошибка чтения хранилища фона'));
        }
      } catch (error) {
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

export function saveAssetBlob(key, blob, idb = globalThis.indexedDB) {
  return withStore('readwrite', (store) => store.put(blob, key), idb);
}

export function loadAssetBlob(key, idb = globalThis.indexedDB) {
  return withStore('readonly', (store) => store.get(key), idb).then((value) => value ?? null);
}

export function deleteAssetBlob(key, idb = globalThis.indexedDB) {
  return withStore('readwrite', (store) => store.delete(key), idb);
}

export function trackAssetKey(trackKey) {
  return `track:${trackKey}`;
}

export function trackVideoAssetKey(trackKey) {
  return `track-video:${trackKey}`;
}

export function saveBackgroundBlob(blob, idb = globalThis.indexedDB) {
  return saveAssetBlob(BACKGROUND_KEY, blob, idb);
}

export function loadBackgroundBlob(idb = globalThis.indexedDB) {
  return loadAssetBlob(BACKGROUND_KEY, idb);
}

export function deleteBackgroundBlob(idb = globalThis.indexedDB) {
  return deleteAssetBlob(BACKGROUND_KEY, idb);
}

function cssUrl(url) {
  return String(url).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, '');
}

function safeRgba(hex, alpha, fallbackHex) {
  try {
    return rgba(hex, alpha);
  } catch {
    return rgba(fallbackHex, alpha);
  }
}

function appWideLayersCss(backdropRule, themeColors, prefersLight) {
  const fallbackBg = prefersLight ? '#f5f5f5' : '#000000';
  const fallbackPanel = prefersLight ? '#ffffff' : '#121212';
  const baseBg = themeColors?.background ?? fallbackBg;
  const basePanel = themeColors?.panel ?? fallbackPanel;
  // The backdrop sits behind the whole app, so every full-window layer the app draws on top
  // of it must become transparent or very light, otherwise it hides the background.
  const basic = safeRgba(baseBg, 0.16, fallbackBg);
  const content = safeRgba(basePanel, 0.4, fallbackPanel);
  const player = safeRgba(basePanel, 0.6, fallbackPanel);
  const header = safeRgba(basePanel, 0.28, fallbackPanel);
  const popover = safeRgba(basePanel, 0.82, fallbackPanel);
  const playerAverage = safeRgba(basePanel, 0.55, fallbackPanel);
  return backdropRule
    + 'html.ymc-app-bg,html.ymc-app-bg body,html.ymc-app-bg .ym-dark-theme,html.ymc-app-bg .ym-light-theme{background-color:transparent!important;}'
    // Layers that cover the backdrop on different screens of the app:
    // - CommonLayout_root dims the whole window;
    // - *Header_backdrop add a dark fade under sticky/inner page headers;
    // - *averageColorBackground paint a cover-derived color wash over artist, album and playlist pages;
    // - VibeWidgetAnimation_root draws the Vibe page's animated canvas gradient;
    // - the fullscreen player gets its own background rule below when app-wide mode is on.
    + 'html.ymc-app-bg [class*="CommonLayout_root"]{background-color:transparent!important;background-image:none!important;}'
    + 'html.ymc-app-bg [class*="Header_backdrop"],html.ymc-app-bg [class*="averageColorBackground"]{background-image:none!important;}'
    + 'html.ymc-app-bg [class*="VibeWidgetAnimation_root"]{display:none!important;}'
    // The track side sheet is translucent like the other surfaces; blur what is behind it so
    // the list text underneath does not bleed through the sheet's own text.
    + 'html.ymc-app-bg [class*="TrackModal_root"]{backdrop-filter:blur(24px) saturate(1.15);-webkit-backdrop-filter:blur(24px) saturate(1.15);}'
    + `${THEME_TOKEN_SCOPE}{`
    + `--ym-background-color-primary-enabled-basic:${basic}!important;`
    + `--ym-background-color-primary-enabled-content:${content}!important;`
    + `--ym-background-color-primary-enabled-player:${player}!important;`
    + `--ym-background-color-primary-enabled-header:${header}!important;`
    + `--ym-background-color-primary-enabled-popover:${popover}!important;`
    + `--ym-background-color-primary-enabled-menu:${popover}!important;`
    + `--ym-background-color-primary-enabled-vibe:linear-gradient(180deg,${safeRgba(baseBg, 0.16, fallbackBg)},${safeRgba(basePanel, 0.36, fallbackPanel)})!important;`
    + '}'
    // The player bar uses an inline --player-average-color-background (opaque cover color).
    // In app-wide mode override it for every palette so the background shines through the bar.
    + `*{--player-average-color-background:${playerAverage}!important;}`;
}

const fullscreenSelector = '[class*="FullscreenPlayerDesktop_root"]';

// The fullscreen player's side panels (lyrics mode "Текстомузыка" and the play queue) paint
// bottom/top fade bands in a fixed theme color on top of the fullscreen player. Over a custom
// background they read as mismatched grey rectangles, so the bands are switched off and the
// panel content itself fades out at those edges via a mask instead.
const fullscreenFadeReset = `${fullscreenSelector} [class*="SyncLyrics_content"]::after{display:none!important;}`
  + `${fullscreenSelector} [class*="SyncLyrics_content"]{-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;mask-image:linear-gradient(180deg,#000 calc(100% - 80px),transparent 100%)!important;}`
  + `${fullscreenSelector} [class*="PlayQueue_root"]::before,${fullscreenSelector} [class*="PlayQueue_root"]::after{display:none!important;}`
  + `${fullscreenSelector} [class*="PlayQueue_root"]{-webkit-mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;mask-image:linear-gradient(180deg,transparent 72px,#000 144px,#000 calc(100% - 143px),transparent calc(100% - 71px))!important;}`;

/**
 * Builds the CSS for the chosen app background: either a photo/cover (fullscreen player root
 * and/or the app-wide backdrop layer) or a mesh gradient with pattern and grain. App-wide
 * mode makes theme tokens translucent and strips the app's own full-window layers so the
 * background is visible on every screen, panel and in the fullscreen player.
 */
export function backgroundCss({ background, imageUrl, blurredUrl = null, themeColors = null, prefersLight = false }) {
  if (!background) return null;
  const gradient = typeof background.gradient === 'string' && findGradient(background.gradient) ? background.gradient : null;
  if (!gradient && (!background.meta || !imageUrl)) return null;
  if (!background.showInPlayer && !background.showInApp) return null;

  const fitMap = { cover: 'cover', contain: 'contain', stretch: '100% 100%' };
  const fit = fitMap[background.fit] ?? 'cover';
  const dim = Number((Number.isFinite(background.dim) ? Math.min(0.8, Math.max(0, background.dim)) : 0.35).toFixed(2));
  const dimColor = `rgba(0,0,0,${dim})`;

  if (gradient) {
    const decor = decorDeclarations({
      gradient,
      pattern: background.pattern ?? 'none',
      patternColor: background.patternColor ?? '#ffffff',
      patternSize: background.patternSize,
      patternOpacity: background.patternOpacity,
      grain: background.grain ?? 0,
      color: '#000000',
      strength: dim,
      imageUrl: null,
      fit,
      animatedGradient: background.animatedGradient === true,
    });
    const anim = decor.animated ? `animation:${decor.animationName} 20s ease-in-out infinite alternate!important;` : '';
    let css = `:root{--ymc-bg-dim:${dimColor};}ymc-backdrop{display:none;}`;
    if (background.showInApp) {
      const backdropRule = `ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;${decor.decl}${anim}}`;
      css += appWideLayersCss(backdropRule, themeColors, prefersLight);
    }
    if (background.showInPlayer || background.showInApp) {
      css += `${fullscreenSelector}{${decor.decl}${anim}}${fullscreenFadeReset}`;
    }
    if (decor.animated) css += `\n${decorKeyframesCss(decor)}`;
    return css;
  }

  const blurPart = blurredUrl ? `--ymc-bg-image-blurred:url("${cssUrl(blurredUrl)}");` : '';
  const effective = blurredUrl ? 'var(--ymc-bg-image-blurred)' : 'var(--ymc-bg-image)';

  let css = `:root{--ymc-bg-image:url("${cssUrl(imageUrl)}");${blurPart}--ymc-bg-dim:${dimColor};--ymc-bg-size:${fit};--ymc-bg-effective:${effective};}ymc-backdrop{display:none;}`;

  if (background.showInApp) {
    const backdropRule = 'ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;'
      + 'background-image:linear-gradient(var(--ymc-bg-dim),var(--ymc-bg-dim)),var(--ymc-bg-effective);'
      + 'background-size:var(--ymc-bg-size);background-position:center;background-repeat:no-repeat;}';
    css += appWideLayersCss(backdropRule, themeColors, prefersLight);
  }

  if (background.showInPlayer || background.showInApp) {
    css += `${fullscreenSelector}{background-color:transparent!important;`
      + 'background-image:linear-gradient(var(--ymc-bg-dim),var(--ymc-bg-dim)),var(--ymc-bg-effective)!important;'
      + 'background-size:var(--ymc-bg-size)!important;background-position:center!important;background-repeat:no-repeat!important;}'
      + fullscreenFadeReset;
  }

  return css;
}

/**
 * CSS for a per-track video background (effective while the track's custom background is a
 * video and a gradient is not selected). The actual <video> element is managed by the plugin:
 * inside <ymc-backdrop> for app-wide mode and inside a <ymc-video-backdrop> wrapper in the
 * fullscreen player for player-only mode. The fullscreen player root keeps transparent so the
 * wrapper/backdrop shows through; dimming is an ::after overlay above the video.
 */
export function videoBackgroundCss({ background, themeColors = null, prefersLight = false }) {
  if (!background) return null;
  if (typeof background.gradient === 'string' && findGradient(background.gradient)) return null;
  if (!background.showInPlayer && !background.showInApp) return null;
  const fit = ({ cover: 'cover', contain: 'contain', stretch: 'fill' })[background.fit] ?? 'cover';
  const dim = Number((Number.isFinite(background.dim) ? Math.min(0.8, Math.max(0, background.dim)) : 0.35).toFixed(2));
  const dimColor = `rgba(0,0,0,${dim})`;
  let css = `:root{--ymc-video-dim:${dimColor};--ymc-video-fit:${fit};}ymc-backdrop{display:none;}`;
  if (background.showInApp) {
    const backdropRule = 'ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background-color:#000;}';
    css += appWideLayersCss(backdropRule, themeColors, prefersLight);
  }
  // The fullscreen root becomes its own stacking context so the video wrapper sits at z-index:-1:
  // above the root's transparent background, below all in-flow player content and controls.
  // Paused tracks fade the video out smoothly (black wrapper behind it), like mobile Yandex Music.
  css += `${fullscreenSelector}{isolation:isolate;background-color:transparent!important;background-image:none!important;}`
    + 'ymc-video-backdrop{display:block;position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:-1;background-color:#000;}'
    + 'ymc-video-backdrop video,ymc-backdrop video{position:absolute;inset:0;width:100%;height:100%;object-fit:var(--ymc-video-fit,cover);pointer-events:none;opacity:1;transition:opacity .6s ease;will-change:opacity;}'
    + 'ymc-video-backdrop video[data-ymc-video-paused],ymc-backdrop video[data-ymc-video-paused]{opacity:0;}'
    + 'ymc-video-backdrop::after,ymc-backdrop::after{content:"";position:absolute;inset:0;background:var(--ymc-video-dim,rgba(0,0,0,.35));pointer-events:none;}'
    + fullscreenFadeReset;
  return css;
}
