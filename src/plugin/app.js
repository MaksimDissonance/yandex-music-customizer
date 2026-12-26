import {
  DEFAULT_CUSTOM_COLORS,
  PRESETS,
  findPreset,
  normalizeHex,
  resolveThemeColors,
  themeCss,
} from './theme.js';
import { MAX_HIDE_ENTRIES, createDefaultSettings, loadSettings, saveSettings } from './settings.js';
import {
  backgroundCss,
  createBlurredImageBlob,
  decodeImageFile,
  deleteBackgroundBlob,
  loadBackgroundBlob,
  saveBackgroundBlob,
  validateBackgroundFile,
} from './background.js';
import { generateSelector, hiddenCss, inferLabel, isValidSelector, startPicker } from './hide.js';
import {
  UI_THEME_IDS,
  UI_DESIGN_IDS,
  UI_SHAPE_IDS,
  UI_DENSITY_IDS,
  buildUiAppearance,
} from './ui-theme.js';
import { createUi } from './ui.js';

const TABS = new Set(['theme', 'background', 'buttons', 'view']);
const COLOR_KEYS = new Set(['accent', 'background', 'panel', 'text']);
const UI_OPTION_IDS = {
  theme: new Set(UI_THEME_IDS),
  design: new Set(UI_DESIGN_IDS),
  shape: new Set(UI_SHAPE_IDS),
  density: new Set(UI_DENSITY_IDS),
};

export class Customizer {
  constructor(deps = {}) {
    this.doc = deps.doc ?? globalThis.document;
    this.win = deps.win ?? globalThis.window;
    this.storage = deps.storage ?? globalThis.localStorage;
    this.idb = deps.idb ?? globalThis.indexedDB;
    this.ImageCtor = deps.ImageCtor ?? globalThis.Image;
    this.createObjectURL = deps.createObjectURL ?? ((blob) => URL.createObjectURL(blob));
    this.revokeObjectURL = deps.revokeObjectURL ?? ((url) => URL.revokeObjectURL(url));
    this.blurFactory = deps.blurFactory ?? createBlurredImageBlob;
    this.version = deps.version ?? '1.0.0';

    this.settings = createDefaultSettings();
    this.uiState = { panelOpen: false, picking: false, activeTab: 'theme' };
    this.message = null;
    this.ui = null;
    this.hostElement = null;
    this.backdrop = null;

    this.imageBlob = null;
    this.imageUrl = null;
    this.blurredBlob = null;
    this.blurredUrl = null;
    this.blurToken = 0;
    this._decodeSeq = 0;

    this.pickerStop = null;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onDragOver = this._handleDragOver.bind(this);
    this._onDrop = this._handleDrop.bind(this);
  }

  async init() {
    this.settings = loadSettings(this.storage);
    this._ensureBackdrop();
    this._applyTheme();
    await this._loadBackgroundFromStorage();
    this._applyHidden();
    this.ui = createUi(this);
    this.ui.render();
    this.doc.addEventListener('keydown', this._onKeyDown, true);
    this.doc.addEventListener('dragover', this._onDragOver);
    this.doc.addEventListener('drop', this._onDrop);
  }

  destroy() {
    this.pickerStop?.();
    this.pickerStop = null;
    this.doc.removeEventListener('keydown', this._onKeyDown, true);
    this.doc.removeEventListener('dragover', this._onDragOver);
    this.doc.removeEventListener('drop', this._onDrop);
    this._revokeUrls();
    this.ui?.destroy();
    this.ui = null;
    this.hostElement = null;
    this.doc.getElementById('ymc-theme')?.remove();
    this.doc.getElementById('ymc-bg')?.remove();
    this.doc.getElementById('ymc-hidden')?.remove();
    this.backdrop?.remove();
    this.backdrop = null;
    this.doc.documentElement.classList.remove('ymc-app-bg');
  }

  // ---------- State ----------

  getViewState() {
    const colors = resolveThemeColors(this.settings.theme);
    const bg = this.settings.background;
    const prefersLight = Boolean(this.win?.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    const uiAppearance = buildUiAppearance(this.settings.ui, colors, prefersLight);
    return {
      panelOpen: this.uiState.panelOpen,
      picking: this.uiState.picking,
      activeTab: this.uiState.activeTab,
      theme: this.settings.theme,
      colors,
      presets: PRESETS,
      background: bg,
      hasImage: Boolean(bg.meta && this.imageUrl),
      imageUrl: this.imageUrl,
      entries: this.settings.hide.entries,
      showTrigger: this.settings.ui.showTrigger,
      ui: this.settings.ui,
      uiVars: uiAppearance.vars,
      uiAccent: uiAppearance.palette.accent,
      uiAutoPreview: uiAppearance.autoPreview,
      message: this.message,
      version: this.version,
      appBgActive: Boolean(bg.showInApp && bg.meta && this.imageUrl),
    };
  }

  openPanel(tab) {
    if (TABS.has(tab)) this.uiState.activeTab = tab;
    this.uiState.panelOpen = true;
    this.ui?.render();
  }

  closePanel() {
    this.uiState.panelOpen = false;
    this.ui?.render();
  }

  togglePanel() {
    if (this.uiState.panelOpen) this.closePanel();
    else this.openPanel();
  }

  setTab(tab) {
    if (!TABS.has(tab)) return;
    this.uiState.activeTab = tab;
    this.ui?.render();
  }

  // ---------- Theme ----------

  selectOriginalTheme() {
    this.settings.theme.mode = 'original';
    this.message = null;
    this._applyTheme();
    this._save();
    this.ui?.render();
  }

  selectPreset(id) {
    const preset = findPreset(id);
    if (!preset) return false;
    this.settings.theme.mode = 'preset';
    this.settings.theme.presetId = preset.id;
    this.settings.theme.custom = { ...preset.colors };
    this.message = null;
    this._applyTheme();
    this._save();
    this.ui?.render();
    return true;
  }

  setCustomColor(key, value) {
    if (!COLOR_KEYS.has(key)) return false;
    const hex = normalizeHex(value);
    if (!hex) return false;
    const current = resolveThemeColors(this.settings.theme) ?? {
      ...DEFAULT_CUSTOM_COLORS,
      ...this.settings.theme.custom,
    };
    this.settings.theme.mode = 'custom';
    this.settings.theme.custom = { ...current, [key]: hex };
    this.message = null;
    this._applyTheme();
    this.ui?.syncAppearance?.();
    this._save();
    return true;
  }

  // ---------- Customizer appearance (its own theme and design) ----------

  setUiOption(key, value) {
    const allowed = UI_OPTION_IDS[key];
    if (!allowed || !allowed.has(value)) return false;
    if (this.settings.ui[key] === value) return true;
    this.settings.ui[key] = value;
    this.message = null;
    this._save();
    this.ui?.syncAppearance?.();
    this.ui?.render();
    return true;
  }

  setUiAccent(value, { rerender = true } = {}) {
    let hex = null;
    if (value !== null && value !== undefined && value !== '') {
      hex = normalizeHex(value);
      if (!hex) return false;
    }
    this.settings.ui.accent = hex;
    this.message = null;
    this._save();
    this.ui?.syncAppearance?.();
    if (rerender) this.ui?.render();
    return true;
  }

  setShowTrigger(value) {
    this.settings.ui.showTrigger = Boolean(value);
    this._save();
    this.ui?.render();
  }

  async resetAll() {
    this.blurToken += 1;
    this.pickerStop?.();
    this.pickerStop = null;
    this._revokeUrls();
    this.imageBlob = null;
    this.settings = createDefaultSettings();
    this.uiState.picking = false;
    this.uiState.activeTab = 'theme';
    this.message = null;
    try {
      await deleteBackgroundBlob(this.idb);
    } catch {
      // There may be no stored blob or IndexedDB may be unavailable; reset still proceeds.
    }
    this._applyTheme();
    this._applyHidden();
    this._save();
    this.ui?.render();
  }

  // ---------- Background ----------

  setBackgroundOption(patch, { rerender = true } = {}) {
    if (!patch || typeof patch !== 'object') return false;
    const bg = this.settings.background;
    let blurChanged = false;

    if ('showInPlayer' in patch) bg.showInPlayer = Boolean(patch.showInPlayer);
    if ('showInApp' in patch) bg.showInApp = Boolean(patch.showInApp);
    if ('fit' in patch && ['cover', 'contain', 'stretch'].includes(patch.fit)) bg.fit = patch.fit;
    if ('dim' in patch && Number.isFinite(Number(patch.dim))) {
      bg.dim = Math.min(0.8, Math.max(0, Number(patch.dim)));
    }
    if ('blur' in patch && Number.isFinite(Number(patch.blur))) {
      const nextBlur = Math.round(Math.min(20, Math.max(0, Number(patch.blur))));
      if (nextBlur !== bg.blur) {
        bg.blur = nextBlur;
        blurChanged = true;
      }
    }

    this.message = null;
    if (blurChanged) {
      if (bg.blur <= 0) {
        this.blurToken += 1;
        this._clearBlurred();
      } else if (this.imageBlob) {
        this._refreshBlur();
      }
    }
    this._applyBackground();
    this._save();
    if (rerender) this.ui?.render();
    return true;
  }

  async setBackgroundFile(file) {
    this.message = null;
    const check = validateBackgroundFile(file);
    if (!check.ok) {
      this._setError(check.error);
      return { ok: false, error: check.error };
    }

    let info;
    try {
      info = await decodeImageFile(file, {
        ImageCtor: this.ImageCtor,
        createObjectURL: this.createObjectURL,
        revokeObjectURL: this.revokeObjectURL,
      });
    } catch (error) {
      const text = error?.message || 'Не удалось прочитать изображение. Возможно, файл повреждён.';
      this._setError(text);
      return { ok: false, error: text };
    }

    // Copy the bytes into a plain Blob: File objects from DOM realms do not always
    // survive IndexedDB structured cloning in tests, and this keeps the stored asset immutable.
    let storedBlob = file;
    try {
      const buffer = await file.arrayBuffer();
      storedBlob = new Blob([buffer], { type: file.type });
    } catch {
      storedBlob = file;
    }
    try {
      await saveBackgroundBlob(storedBlob, this.idb);
    } catch {
      const text = 'Не удалось сохранить картинку в профиле приложения.';
      this._setError(text);
      return { ok: false, error: text };
    }

    this.blurToken += 1;
    const oldImageUrl = this.imageUrl;
    const oldBlurredUrl = this.blurredUrl;
    this.imageBlob = storedBlob;
    this.imageUrl = this.createObjectURL(storedBlob);
    this.blurredBlob = null;
    this.blurredUrl = null;
    if (oldImageUrl) this._safeRevoke(oldImageUrl);
    if (oldBlurredUrl) this._safeRevoke(oldBlurredUrl);

    this.settings.background.meta = {
      name: file.name || 'image',
      type: file.type,
      size: file.size,
      width: info.width,
      height: info.height,
    };
    this.message = { type: 'success', text: 'Картинка установлена.' };
    this._applyBackground();
    if (this.settings.background.blur > 0) await this._refreshBlur();
    this._save();
    this.ui?.render();
    return { ok: true };
  }

  async removeBackground() {
    this.blurToken += 1;
    this._revokeUrls();
    this.imageBlob = null;
    this.settings.background.meta = null;
    this.message = null;
    try {
      await deleteBackgroundBlob(this.idb);
    } catch {
      this.message = { type: 'error', text: 'Не удалось удалить картинку из профиля приложения.' };
    }
    this._save();
    this._applyBackground();
    this.ui?.render();
  }

  async _loadBackgroundFromStorage() {
    const meta = this.settings.background.meta;
    if (!meta) return;

    let blob;
    try {
      blob = await loadBackgroundBlob(this.idb);
    } catch {
      // A transient IndexedDB failure (blocked open, aborted transaction, profile locked)
      // must not erase the saved background reference: keep meta so the next launch retries.
      // The blob stays in IndexedDB; only its preview is unavailable in this session.
      this.message = {
        type: 'error',
        text: 'Не удалось загрузить фон из профиля. Он останется сохранённым и появится после перезапуска приложения.',
      };
      return;
    }

    if (!blob) {
      // The record genuinely has no blob (e.g. IndexedDB was cleared manually): drop the stale meta.
      this.settings.background.meta = null;
      this._save();
      return;
    }

    try {
      this.imageBlob = blob;
      this.imageUrl = this.createObjectURL(blob);
      this._applyBackground();
      if (this.settings.background.blur > 0) await this._refreshBlur();
    } catch {
      this.imageBlob = null;
      this.imageUrl = null;
      this.message = {
        type: 'error',
        text: 'Не удалось показать фон из профиля. Он останется сохранённым и появится после перезапуска приложения.',
      };
    }
  }

  async _refreshBlur() {
    const token = ++this.blurToken;
    const blur = this.settings.background.blur;
    const blob = this.imageBlob;
    if (!blob || blur <= 0) {
      if (token === this.blurToken) {
        this._clearBlurred();
        this._applyBackground();
      }
      return;
    }
    let blurred = null;
    try {
      blurred = await this.blurFactory(blob, blur);
    } catch {
      blurred = null;
    }
    if (token !== this.blurToken || this.imageBlob !== blob) return;
    const oldUrl = this.blurredUrl;
    this.blurredBlob = blurred ?? null;
    this.blurredUrl = blurred ? this.createObjectURL(blurred) : null;
    if (oldUrl) this._safeRevoke(oldUrl);
    this._applyBackground();
  }

  _clearBlurred() {
    if (this.blurredUrl) this._safeRevoke(this.blurredUrl);
    this.blurredUrl = null;
    this.blurredBlob = null;
  }

  _setError(text) {
    this.message = { type: 'error', text };
    this.ui?.render();
  }

  _safeRevoke(url) {
    try {
      this.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }

  // ---------- Hidden buttons ----------

  startPicking() {
    if (this.uiState.picking) return;
    this.message = null;
    this.uiState.picking = true;
    this.uiState.panelOpen = false;
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
    this.pickerStop = startPicker({
      doc: this.doc,
      win: this.win,
      ignore: (el) => this._isOwnElement(el),
      onHover: (el) => this._handlePickerHover(el),
      onPick: (el) => this._finishPick(el),
      onCancel: () => this.cancelPicking(),
    });
  }

  cancelPicking() {
    const stop = this.pickerStop;
    this.pickerStop = null;
    stop?.();
    if (!this.uiState.picking && this.uiState.panelOpen) return;
    this.uiState.picking = false;
    this.uiState.panelOpen = true;
    this.uiState.activeTab = 'buttons';
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
  }

  toggleEntry(id) {
    const entry = this.settings.hide.entries.find((item) => item.id === id);
    if (!entry) return;
    entry.enabled = !entry.enabled;
    this.message = null;
    this._applyHidden();
    this._save();
    this.ui?.render();
  }

  removeEntry(id) {
    const before = this.settings.hide.entries.length;
    this.settings.hide.entries = this.settings.hide.entries.filter((item) => item.id !== id);
    if (this.settings.hide.entries.length === before) return;
    this.message = null;
    this._applyHidden();
    this._save();
    this.ui?.render();
  }

  clearEntries() {
    if (!this.settings.hide.entries.length) return;
    this.settings.hide.entries = [];
    this.message = null;
    this._applyHidden();
    this._save();
    this.ui?.render();
  }

  _isOwnElement(el) {
    if (!el) return true;
    if (el === this.hostElement || el === this.backdrop) return true;
    try {
      if (this.hostElement?.contains(el)) return true;
      if (el.closest?.('ymc-customizer, ymc-backdrop')) return true;
    } catch {
      return false;
    }
    return false;
  }

  _handlePickerHover(el) {
    if (!el) {
      this.ui?.setPickerHighlight(null);
      return;
    }
    try {
      const rect = el.getBoundingClientRect();
      this.ui?.setPickerHighlight({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    } catch {
      this.ui?.setPickerHighlight(null);
    }
  }

  _finishPick(el) {
    this.pickerStop = null;
    try {
      const selector = generateSelector(el, this.doc);
      if (!isValidSelector(selector, this.doc)) {
        throw new Error('Построенный CSS-селектор не прошёл проверку.');
      }
      const label = inferLabel(el);
      const entries = this.settings.hide.entries;
      const existing = entries.find((item) => item.selector === selector);
      if (existing) {
        existing.enabled = true;
        this.message = { type: 'success', text: `Элемент снова скрыт: ${label}` };
      } else if (entries.length >= MAX_HIDE_ENTRIES) {
        this.message = { type: 'error', text: `Достигнут лимит скрытых элементов (${MAX_HIDE_ENTRIES}). Удали что-нибудь из списка.` };
      } else {
        entries.push({
          id: this._newId(),
          label,
          selector,
          enabled: true,
          createdAt: Date.now(),
        });
        this.message = { type: 'success', text: `Кнопка скрыта: ${label}` };
      }
      this.uiState.picking = false;
      this.uiState.panelOpen = true;
      this.uiState.activeTab = 'buttons';
      this._applyHidden();
      this._save();
    } catch (error) {
      this.uiState.picking = false;
      this.uiState.panelOpen = true;
      this.uiState.activeTab = 'buttons';
      this.message = { type: 'error', text: 'Не удалось скрыть этот элемент. Попробуй выбрать другой.' };
      console.error('[YMC] pick failed', error);
    }
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
  }

  _newId() {
    try {
      if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    } catch {
      // ignore
    }
    return `ymc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  // ---------- Internal ----------

  _save() {
    return saveSettings(this.settings, this.storage);
  }

  _ensureBackdrop() {
    if (!this.backdrop) {
      this.backdrop = this.doc.createElement('ymc-backdrop');
      this.doc.body.appendChild(this.backdrop);
    }
  }

  _applyTheme() {
    const colors = resolveThemeColors(this.settings.theme);
    let style = this.doc.getElementById('ymc-theme');
    if (!colors) {
      style?.remove();
    } else {
      if (!style) {
        style = this.doc.createElement('style');
        style.id = 'ymc-theme';
        const bgStyle = this.doc.getElementById('ymc-bg');
        this.doc.head.insertBefore(style, bgStyle ?? null);
      }
      style.textContent = themeCss(colors);
    }
    this._applyBackground();
  }

  _applyBackground() {
    const bg = this.settings.background;
    const prefersLight = Boolean(this.win?.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    const css = backgroundCss({
      background: bg,
      imageUrl: this.imageUrl,
      blurredUrl: this.blurredUrl,
      themeColors: resolveThemeColors(this.settings.theme),
      prefersLight,
    });
    const appBg = Boolean(css && bg.showInApp);
    this.doc.documentElement.classList.toggle('ymc-app-bg', appBg);
    let style = this.doc.getElementById('ymc-bg');
    if (!css) {
      style?.remove();
      return;
    }
    if (!style) {
      style = this.doc.createElement('style');
      style.id = 'ymc-bg';
      const hidden = this.doc.getElementById('ymc-hidden');
      this.doc.head.insertBefore(style, hidden ?? null);
    }
    style.textContent = css;
    if (this.backdrop && !this.backdrop.isConnected) this.doc.body.appendChild(this.backdrop);
  }

  _applyHidden() {
    const css = hiddenCss(this.settings.hide.entries, this.doc);
    let style = this.doc.getElementById('ymc-hidden');
    if (!css) {
      style?.remove();
      return;
    }
    if (!style) {
      style = this.doc.createElement('style');
      style.id = 'ymc-hidden';
      this.doc.head.appendChild(style);
    }
    style.textContent = css;
  }

  _handleKeyDown(event) {
    const hotkey = event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && event.code === 'KeyY';
    const escape = event.key === 'Escape' || event.code === 'Escape';

    if (this.uiState.picking) {
      if (hotkey || escape) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) this.cancelPicking();
      }
      return;
    }
    if (hotkey) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) this.togglePanel();
      return;
    }
    if (escape && this.uiState.panelOpen) {
      event.preventDefault();
      event.stopPropagation();
      this.closePanel();
    }
  }

  _handleDragOver(event) {
    if (this.uiState.panelOpen || this.uiState.picking) event.preventDefault();
  }

  _handleDrop(event) {
    if (this.uiState.panelOpen || this.uiState.picking) event.preventDefault();
  }

  _revokeUrls() {
    for (const url of [this.imageUrl, this.blurredUrl]) {
      if (url) this._safeRevoke(url);
    }
    this.imageUrl = null;
    this.blurredUrl = null;
    this.blurredBlob = null;
  }
}
