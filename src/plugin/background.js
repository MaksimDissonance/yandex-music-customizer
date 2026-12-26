import { THEME_TOKEN_SCOPE, isLightColor, rgba } from './theme.js';

export const ALLOWED_BACKGROUND_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
]);
export const MAX_BACKGROUND_BYTES = 30 * 1024 * 1024;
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

/**
 * Builds the CSS that puts the chosen image on the fullscreen player root and/or
 * on the app-wide backdrop layer. App-wide mode also makes the base theme tokens
 * translucent so the backdrop shows through the app's own containers.
 */
export function backgroundCss({ background, imageUrl, blurredUrl = null, themeColors = null, prefersLight = false }) {
  if (!background || !background.meta || !imageUrl) return null;
  if (!background.showInPlayer && !background.showInApp) return null;

  const fitMap = { cover: 'cover', contain: 'contain', stretch: '100% 100%' };
  const fit = fitMap[background.fit] ?? 'cover';
  const dim = Number((Number.isFinite(background.dim) ? Math.min(0.8, Math.max(0, background.dim)) : 0.35).toFixed(2));
  const dimColor = `rgba(0,0,0,${dim})`;
  const blurPart = blurredUrl ? `--ymc-bg-image-blurred:url("${cssUrl(blurredUrl)}");` : '';
  const effective = blurredUrl ? 'var(--ymc-bg-image-blurred)' : 'var(--ymc-bg-image)';
  const fallbackBg = prefersLight ? '#f5f5f5' : '#000000';
  const fallbackPanel = prefersLight ? '#ffffff' : '#121212';
  const baseBg = themeColors?.background ?? fallbackBg;
  const basePanel = themeColors?.panel ?? fallbackPanel;

  let css = `:root{--ymc-bg-image:url("${cssUrl(imageUrl)}");${blurPart}--ymc-bg-dim:${dimColor};--ymc-bg-size:${fit};--ymc-bg-effective:${effective};}ymc-backdrop{display:none;}`;

  if (background.showInApp) {
    css += 'ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;'
      + 'background-image:linear-gradient(var(--ymc-bg-dim),var(--ymc-bg-dim)),var(--ymc-bg-effective);'
      + 'background-size:var(--ymc-bg-size);background-position:center;background-repeat:no-repeat;}'
      + 'html.ymc-app-bg,html.ymc-app-bg body,html.ymc-app-bg .ym-dark-theme,html.ymc-app-bg .ym-light-theme{background-color:transparent!important;}'
      // The new Vibe home layout draws an opaque generated gradient over the whole window
      // (CommonLayout_root). It is a solid-color fade for that page only, so remove it while
      // the app-wide backdrop is active; otherwise the image is hidden on the home page.
      + 'html.ymc-app-bg [class*="CommonLayout_root"]{background-image:none!important;}'
      + `${THEME_TOKEN_SCOPE}{`
      + `--ym-background-color-primary-enabled-basic:${safeRgba(baseBg, 0.55, fallbackBg)}!important;`
      + `--ym-background-color-primary-enabled-content:${safeRgba(basePanel, 0.72, fallbackPanel)}!important;`
      + `--ym-background-color-primary-enabled-player:${safeRgba(basePanel, 0.78, fallbackPanel)}!important;`
      + `--ym-background-color-primary-enabled-header:${safeRgba(basePanel, 0.45, fallbackPanel)}!important;`
      + `--ym-background-color-primary-enabled-vibe:linear-gradient(180deg,${safeRgba(baseBg, 0.4, fallbackBg)},${safeRgba(basePanel, 0.6, fallbackPanel)})!important;`
      + '}';
    let panelIsLight = false;
    try {
      panelIsLight = isLightColor(basePanel);
    } catch {
      panelIsLight = false;
    }
    if (panelIsLight) {
      css += `*{--player-average-color-background:${safeRgba(basePanel, 0.78, fallbackPanel)}!important;}`;
    }
  }

  if (background.showInPlayer) {
    css += '[class*="FullscreenPlayerDesktop_root"]{background-color:transparent!important;'
      + 'background-image:linear-gradient(var(--ymc-bg-dim),var(--ymc-bg-dim)),var(--ymc-bg-effective)!important;'
      + 'background-size:var(--ymc-bg-size)!important;background-position:center!important;background-repeat:no-repeat!important;}';
  }

  return css;
}
