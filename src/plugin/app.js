import {
  DEFAULT_CUSTOM_COLORS,
  PRESETS,
  findPreset,
  normalizeHex,
  resolveThemeColors,
  themeCss,
} from './theme.js';
import { MAX_HIDE_ENTRIES, MAX_TRACK_BACKGROUNDS, createDefaultSettings, loadSettings, saveSettings } from './settings.js';
import {
  backgroundCss,
  createBlurredImageBlob,
  decodeImageFile,
  deleteAssetBlob,
  deleteBackgroundBlob,
  loadAssetBlob,
  loadBackgroundBlob,
  saveAssetBlob,
  saveBackgroundBlob,
  trackAssetKey,
  validateBackgroundFile,
} from './background.js';
import { readCurrentTrack } from './track.js';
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
    this.fetchImpl = deps.fetchImpl ?? (globalThis.fetch ? globalThis.fetch.bind(globalThis) : null);
    this.readTrack = deps.readTrack ?? ((doc, win) => readCurrentTrack(doc, win));
    this.trackPollMs = deps.trackPollMs ?? 800;
    this.version = deps.version ?? '1.0.0';

    this.settings = createDefaultSettings();
    this.uiState = { panelOpen: false, picking: false, activeTab: 'theme' };
    this.message = null;
    this.ui = null;
    this.hostElement = null;
    this.backdrop = null;

    // Global (fallback) image
    this.imageBlob = null;
    this.imageUrl = null;
    // Current track custom image
    this.track = null;
    this.trackImageBlob = null;
    this.trackImageUrl = null;
    this.trackImageMeta = null;
    // Current track cover (remote URL shown immediately, upgraded to a fetched object URL)
    this.coverBlob = null;
    this.coverObjectUrl = null;
    this.coverBaseUrl = null;
    // Blur derivative of whichever background is effective right now
    this.effectiveBlurBlob = null;
    this.effectiveBlurUrl = null;
    this.effectiveBlurKey = null;
    this.blurToken = 0;
    this.trackAssetToken = 0;
    this.trackLoadPromise = null;
    this.trackAssetsLoaded = true;
    this.trackPollTimer = null;
    this.trackObserver = null;
    this.trackDebounceTimer = null;
    this._destroyed = false;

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
    // Start tracking the playing song immediately: the cover URL gives every song its own
    // background right away; the high-res cover blob and per-track image load asynchronously.
    this._beginTrack(this._readTrackSafe());
    const token = this.trackAssetToken;
    this.trackLoadPromise = this._finishTrack(this.track, token).catch((error) => {
      console.error('[YMC] track assets failed', error);
    });
    this._applyHidden();
    this.ui = createUi(this);
    this.ui.render();
    this.doc.addEventListener('keydown', this._onKeyDown, true);
    this.doc.addEventListener('dragover', this._onDragOver);
    this.doc.addEventListener('drop', this._onDrop);
    this._startTrackTracking();
  }

  destroy() {
    this._destroyed = true;
    this._stopTrackTracking();
    this.pickerStop?.();
    this.pickerStop = null;
    this.doc.removeEventListener('keydown', this._onKeyDown, true);
    this.doc.removeEventListener('dragover', this._onDragOver);
    this.doc.removeEventListener('drop', this._onDrop);
    this._revokeAllUrls();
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
    const effective = this._getEffectiveBackground();
    return {
      panelOpen: this.uiState.panelOpen,
      picking: this.uiState.picking,
      activeTab: this.uiState.activeTab,
      theme: this.settings.theme,
      colors,
      presets: PRESETS,
      background: bg,
      hasImage: Boolean(effective?.url),
      hasGlobalImage: Boolean(bg.meta && this.imageUrl),
      hasTrackImage: Boolean(this.track && this.trackImageUrl),
      effectiveKind: effective?.kind ?? null,
      track: this.track,
      trackImageUrl: this.trackImageUrl,
      backgroundTracks: bg.tracks,
      imageUrl: this.imageUrl,
      entries: this.settings.hide.entries,
      showTrigger: this.settings.ui.showTrigger,
      ui: this.settings.ui,
      uiVars: uiAppearance.vars,
      uiAccent: uiAppearance.palette.accent,
      uiAutoPreview: uiAppearance.autoPreview,
      message: this.message,
      version: this.version,
      appBgActive: Boolean(effective?.url && bg.showInApp),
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
    const oldTrackKeys = this.settings.background.tracks.map((item) => item.key);
    this._clearEffectiveBlur();
    this._clearGlobalImage();
    this._clearTrackCustomImage();
    this.settings = createDefaultSettings();
    this.uiState.picking = false;
    this.uiState.activeTab = 'theme';
    this.message = null;
    try {
      await deleteBackgroundBlob(this.idb);
      await Promise.all(oldTrackKeys.map((key) => deleteAssetBlob(trackAssetKey(key), this.idb)));
    } catch {
      // There may be no stored blobs or IndexedDB may be unavailable; reset still proceeds.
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
    const beforeKey = this._getEffectiveBackground()?.key ?? null;
    let blurChanged = false;

    if ('source' in patch && (patch.source === 'cover' || patch.source === 'custom')) bg.source = patch.source;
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

    const afterKey = this._getEffectiveBackground()?.key ?? null;
    this.message = null;
    if (blurChanged && bg.blur <= 0) {
      this.blurToken += 1;
      this._clearEffectiveBlur();
    }
    this._applyBackground();
    this._save();
    if (bg.blur > 0 && (blurChanged || beforeKey !== afterKey)) this._updateBlurForEffective();
    if (rerender) this.ui?.render();
    return true;
  }

  async _prepareImageFile(file) {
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
    return { ok: true, info, storedBlob, file };
  }

  async setBackgroundFile(file) {
    const prepared = await this._prepareImageFile(file);
    if (!prepared.ok) return prepared;
    const { info, storedBlob, file: sourceFile } = prepared;
    try {
      await saveBackgroundBlob(storedBlob, this.idb);
    } catch {
      const text = 'Не удалось сохранить картинку в профиле приложения.';
      this._setError(text);
      return { ok: false, error: text };
    }

    this.blurToken += 1;
    this._clearEffectiveBlur();
    const oldImageUrl = this.imageUrl;
    this.imageBlob = storedBlob;
    this.imageUrl = this.createObjectURL(storedBlob);
    if (oldImageUrl) this._safeRevoke(oldImageUrl);

    this.settings.background.meta = {
      name: sourceFile.name || 'image',
      type: sourceFile.type,
      size: sourceFile.size,
      width: info.width,
      height: info.height,
    };
    this.settings.background.source = 'custom';
    this.message = { type: 'success', text: 'Общая картинка установлена.' };
    this._applyBackground();
    if (this.settings.background.blur > 0) await this._updateBlurForEffective();
    this._save();
    this.ui?.render();
    return { ok: true };
  }

  async assignTrackBackground(file, trackOverride = null) {
    const track = trackOverride ?? this.track;
    if (!track) {
      const text = 'Сейчас нет активного трека — включи музыку и попробуй снова.';
      this._setError(text);
      return { ok: false, error: text };
    }
    const prepared = await this._prepareImageFile(file);
    if (!prepared.ok) return prepared;
    const { info, storedBlob, file: sourceFile } = prepared;
    try {
      await saveAssetBlob(trackAssetKey(track.key), storedBlob, this.idb);
    } catch {
      const text = 'Не удалось сохранить картинку трека в профиле приложения.';
      this._setError(text);
      return { ok: false, error: text };
    }

    const tracks = this.settings.background.tracks;
    const meta = {
      key: track.key,
      title: track.title || 'Трек',
      artist: track.artist || '',
      album: track.album || '',
      cover: track.coverFallbackUrl || '',
      updatedAt: Date.now(),
    };
    const index = tracks.findIndex((item) => item.key === track.key);
    if (index >= 0) tracks[index] = meta;
    else tracks.unshift(meta);
    while (tracks.length > MAX_TRACK_BACKGROUNDS) {
      const evicted = tracks.pop();
      if (evicted) deleteAssetBlob(trackAssetKey(evicted.key), this.idb).catch(() => {});
    }

    this.settings.background.source = 'custom';
    if (this.track && this.track.key === track.key) {
      this.blurToken += 1;
      this._clearEffectiveBlur();
      const oldUrl = this.trackImageUrl;
      this.trackImageBlob = storedBlob;
      this.trackImageUrl = this.createObjectURL(storedBlob);
      this.trackImageMeta = {
        name: sourceFile.name || 'image',
        type: sourceFile.type,
        size: sourceFile.size,
        width: info.width,
        height: info.height,
      };
      if (oldUrl) this._safeRevoke(oldUrl);
      this.message = { type: 'success', text: `Картинка для трека «${track.title}» установлена.` };
      this._applyBackground();
      if (this.settings.background.blur > 0) await this._updateBlurForEffective();
    } else {
      this.message = { type: 'success', text: `Картинка для трека «${track.title}» сохранена.` };
    }
    this._save();
    this.ui?.render();
    return { ok: true };
  }

  async removeTrackBackground(key) {
    const tracks = this.settings.background.tracks;
    const existing = tracks.find((item) => item.key === key);
    if (!existing) return;
    this.settings.background.tracks = tracks.filter((item) => item.key !== key);
    let deleteFailed = false;
    try {
      await deleteAssetBlob(trackAssetKey(key), this.idb);
    } catch {
      deleteFailed = true;
    }
    if (this.track && this.track.key === key) {
      this.blurToken += 1;
      this._clearEffectiveBlur();
      this._clearTrackCustomImage();
      this.message = deleteFailed
        ? { type: 'error', text: 'Картинка убрана из списка, но файл не удалось стереть из хранилища.' }
        : { type: 'success', text: 'Картинка трека удалена.' };
      this._applyBackground();
      if (this.settings.background.blur > 0) this._updateBlurForEffective();
    } else {
      this.message = deleteFailed ? { type: 'error', text: 'Не удалось удалить картинку трека из хранилища.' } : null;
    }
    this._save();
    this.ui?.render();
  }

  async removeBackground() {
    const bg = this.settings.background;
    const beforeKey = this._getEffectiveBackground()?.key ?? null;
    this.blurToken += 1;
    this._clearEffectiveBlur();
    this._clearGlobalImage();
    this.settings.background.meta = null;
    this.message = null;
    try {
      await deleteBackgroundBlob(this.idb);
    } catch {
      this.message = { type: 'error', text: 'Не удалось удалить общую картинку из профиля приложения.' };
    }
    this._save();
    this._applyBackground();
    const afterKey = this._getEffectiveBackground()?.key ?? null;
    if (bg.blur > 0 && beforeKey !== afterKey) this._updateBlurForEffective();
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
      if (this.settings.background.blur > 0) await this._updateBlurForEffective();
    } catch {
      this.imageBlob = null;
      this.imageUrl = null;
      this.message = {
        type: 'error',
        text: 'Не удалось показать фон из профиля. Он останется сохранённым и появится после перезапуска приложения.',
      };
    }
  }

  // ---------- Current track, per-track and cover backgrounds ----------

  _readTrackSafe() {
    try {
      return this.readTrack?.(this.doc, this.win) ?? null;
    } catch {
      return null;
    }
  }

  _startTrackTracking() {
    if (this.trackPollMs > 0) {
      this.trackPollTimer = setInterval(() => this._pollTrack(), this.trackPollMs);
      this.trackPollTimer?.unref?.();
    }
    try {
      if (typeof MutationObserver !== 'undefined' && this.doc.body) {
        this.trackObserver = new MutationObserver(() => this._scheduleTrackCheck());
        this.trackObserver.observe(this.doc.body, { childList: true, subtree: true, characterData: true });
      }
    } catch {
      this.trackObserver = null;
    }
  }

  _stopTrackTracking() {
    if (this.trackPollTimer) {
      clearInterval(this.trackPollTimer);
      this.trackPollTimer = null;
    }
    if (this.trackDebounceTimer) {
      clearTimeout(this.trackDebounceTimer);
      this.trackDebounceTimer = null;
    }
    try { this.trackObserver?.disconnect(); } catch { /* ignore */ }
    this.trackObserver = null;
  }

  _scheduleTrackCheck() {
    if (this._destroyed || this.trackDebounceTimer) return;
    this.trackDebounceTimer = setTimeout(() => {
      this.trackDebounceTimer = null;
      this._pollTrack();
    }, 120);
    this.trackDebounceTimer?.unref?.();
  }

  _pollTrack() {
    if (this._destroyed) return;
    const track = this._readTrackSafe();
    if ((track?.key ?? null) === (this.track?.key ?? null)) return;
    this.syncTrack().catch((error) => console.error('[YMC] track sync failed', error));
  }

  /**
   * Re-reads the current song and switches all per-track assets. Public so tests and
   * debugging can force an immediate sync; the plugin normally calls it via polling
   * and a MutationObserver when Media Session metadata or the Player Bar changes.
   */
  async syncTrack({ force = false } = {}) {
    const track = this._readTrackSafe();
    const same = (track?.key ?? null) === (this.track?.key ?? null);
    if (same && !force) {
      if (this.trackLoadPromise) await this.trackLoadPromise;
      return this.track;
    }
    this._beginTrack(track);
    const token = this.trackAssetToken;
    this.trackLoadPromise = this._finishTrack(track, token);
    await this.trackLoadPromise;
    return this.track;
  }

  _beginTrack(track) {
    this.trackAssetToken += 1;
    this.blurToken += 1;
    this._clearEffectiveBlur();
    this._clearTrackCustomImage();
    this._clearCurrentCover();
    this.track = track ?? null;
    this.trackAssetsLoaded = !track;
    // Show the high-res remote cover (1000x1000) instantly; once fetched, it is swapped
    // for a local object URL of the same image so blur/caching work offline.
    this.coverBaseUrl = track?.coverUrl ?? track?.coverFallbackUrl ?? null;
    this._applyBackground();
    this.ui?.render();
  }

  async _finishTrack(track, token) {
    if (!track) {
      this.trackAssetsLoaded = true;
      return;
    }
    // 1. Per-track custom picture from IndexedDB.
    let stored = null;
    try {
      stored = await loadAssetBlob(trackAssetKey(track.key), this.idb);
    } catch {
      stored = null;
    }
    if (token !== this.trackAssetToken) return;
    if (stored) {
      this.trackImageBlob = stored;
      this.trackImageUrl = this.createObjectURL(stored);
      this.trackImageMeta = { name: track.title || 'Трек' };
    }

    // 2. High-resolution cover blob (the remote cover URL is already shown as an instant fallback).
    let coverBlob = null;
    if (track.coverUrl && this.fetchImpl) {
      try {
        const response = await this.fetchImpl(track.coverUrl, { cache: 'force-cache' });
        if (response?.ok) {
          const blob = await response.blob();
          if (blob && blob.size > 0) coverBlob = blob;
        }
      } catch {
        coverBlob = null;
      }
    }
    if (token !== this.trackAssetToken) return;
    if (coverBlob) {
      const oldUrl = this.coverObjectUrl;
      this.coverBlob = coverBlob;
      this.coverObjectUrl = this.createObjectURL(coverBlob);
      this.coverBaseUrl = this.coverObjectUrl;
      if (oldUrl) this._safeRevoke(oldUrl);
    }

    this.trackAssetsLoaded = true;
    this._applyBackground();
    if (this.settings.background.blur > 0) await this._updateBlurForEffective();
    if (token !== this.trackAssetToken) return;
    this.ui?.render();
  }

  _getEffectiveBackground() {
    const bg = this.settings.background;
    const globalEff = this.imageUrl
      ? { key: 'global', kind: 'global', url: this.imageUrl, blob: this.imageBlob, meta: bg.meta ?? { name: 'image' } }
      : null;
    const trackEff = (this.track && this.trackImageUrl)
      ? {
        key: `track:${this.track.key}`,
        kind: 'track',
        url: this.trackImageUrl,
        blob: this.trackImageBlob,
        meta: this.trackImageMeta ?? { name: this.track.title || 'Трек' },
      }
      : null;
    const coverEff = (this.track && this.coverBaseUrl)
      ? {
        key: `cover:${this.track.key}`,
        kind: 'cover',
        url: this.coverBaseUrl,
        blob: this.coverBlob,
        meta: { name: this.track.title || 'Обложка трека' },
      }
      : null;

    if (bg.source === 'custom') return trackEff ?? globalEff ?? coverEff ?? null;
    return coverEff ?? globalEff ?? null;
  }

  async _updateBlurForEffective() {
    const token = ++this.blurToken;
    const blur = this.settings.background.blur;
    const eff = this._getEffectiveBackground();
    if (!eff || blur <= 0 || !eff.blob) {
      if (token === this.blurToken) {
        this._clearEffectiveBlur();
        this._applyBackground();
      }
      return;
    }
    let blurred = null;
    try {
      blurred = await this.blurFactory(eff.blob, blur);
    } catch {
      blurred = null;
    }
    if (token !== this.blurToken) return;
    const current = this._getEffectiveBackground();
    if (!current || current.key !== eff.key || this.settings.background.blur <= 0) return;
    const oldUrl = this.effectiveBlurUrl;
    this.effectiveBlurBlob = blurred ?? null;
    this.effectiveBlurUrl = blurred ? this.createObjectURL(blurred) : null;
    this.effectiveBlurKey = blurred ? eff.key : null;
    if (oldUrl) this._safeRevoke(oldUrl);
    this._applyBackground();
  }

  _clearEffectiveBlur() {
    if (this.effectiveBlurUrl) this._safeRevoke(this.effectiveBlurUrl);
    this.effectiveBlurUrl = null;
    this.effectiveBlurBlob = null;
    this.effectiveBlurKey = null;
  }

  _clearGlobalImage() {
    if (this.imageUrl) this._safeRevoke(this.imageUrl);
    this.imageUrl = null;
    this.imageBlob = null;
  }

  _clearTrackCustomImage() {
    if (this.trackImageUrl) this._safeRevoke(this.trackImageUrl);
    this.trackImageUrl = null;
    this.trackImageBlob = null;
    this.trackImageMeta = null;
  }

  _clearCurrentCover() {
    if (this.coverObjectUrl) this._safeRevoke(this.coverObjectUrl);
    this.coverObjectUrl = null;
    this.coverBlob = null;
    this.coverBaseUrl = null;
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
    const eff = this._getEffectiveBackground();
    const blurredUrl = (eff && this.effectiveBlurKey === eff.key && bg.blur > 0) ? this.effectiveBlurUrl : null;
    const prefersLight = Boolean(this.win?.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    const css = backgroundCss({
      background: eff ? { ...bg, meta: eff.meta } : { ...bg, meta: null },
      imageUrl: eff?.url ?? null,
      blurredUrl,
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

  _revokeAllUrls() {
    this._clearEffectiveBlur();
    this._clearGlobalImage();
    this._clearTrackCustomImage();
    this._clearCurrentCover();
  }
}
