import {
  DEFAULT_CUSTOM_COLORS,
  PRESETS,
  findPreset,
  normalizeHex,
  resolveThemeColors,
  themeCss,
} from './theme.js';
import { createDefaultSettings, loadSettings, saveSettings } from './settings.js';
import { backgroundCss, createBlurredImageBlob } from './background.js';
import { generateSelector, hiddenCss, inferLabel, startPicker } from './hide.js';
import { createUi } from './ui.js';

const TABS = new Set(['theme', 'background', 'buttons']);
const COLOR_KEYS = new Set(['accent', 'background', 'panel', 'text']);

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

    this.pickerStop = null;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onDragOver = this._handleDragOver.bind(this);
    this._onDrop = this._handleDrop.bind(this);
  }

  async init() {
    this.settings = loadSettings(this.storage);
    this._ensureBackdrop();
    this._applyTheme();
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
    this._save();
    return true;
  }

  // ---------- UI settings ----------

  setShowTrigger(value) {
    this.settings.ui.showTrigger = Boolean(value);
    this._save();
    this.ui?.render();
  }

  resetAll() {
    this.settings = createDefaultSettings();
    this.message = null;
    this.ui?.render();
  }

  // ---------- Background (extended below) ----------

  setBackgroundOption(patch, options = {}) {
    void patch;
    void options;
    return false;
  }

  async setBackgroundFile(file) {
    void file;
  }

  async removeBackground() {
    // extended below
  }

  // ---------- Hidden buttons (extended below) ----------

  startPicking() {
    // extended below
  }

  cancelPicking() {
    this.pickerStop?.();
    this.pickerStop = null;
    this.uiState.picking = false;
    this.ui?.setPickerHighlight(null);
  }

  toggleEntry(id) {
    void id;
  }

  removeEntry(id) {
    void id;
  }

  clearEntries() {
    // extended below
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
    // extended below
  }

  _applyHidden() {
    // extended below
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
      if (url) {
        try {
          this.revokeObjectURL(url);
        } catch {
          // ignore
        }
      }
    }
    this.imageUrl = null;
    this.blurredUrl = null;
    this.blurredBlob = null;
  }
}

void backgroundCss;
void generateSelector;
void hiddenCss;
void inferLabel;
void startPicker;
