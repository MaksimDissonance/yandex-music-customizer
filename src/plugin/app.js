import {
  DEFAULT_CUSTOM_COLORS,
  PRESETS,
  findPreset,
  normalizeHex,
  resolveThemeColors,
  themeCss,
} from './theme.js';
import { HOST_COMMAND_KEY, MAX_HIDE_ENTRIES, MAX_TRACK_BACKGROUNDS, createDefaultSettings, loadSettings, saveSettings } from './settings.js';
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
  trackVideoAssetKey,
  validateBackgroundFile,
  validateTrackVideoFile,
  videoBackgroundCss,
} from './background.js';
import { readCurrentTrack } from './track.js';
import { generateSelector, hiddenCss, inferLabel, isValidSelector, startPicker } from './hide.js';
import {
  MAX_SURFACES,
  MAX_MOVE_ENTRIES,
  SURFACE_FITS,
  SURFACE_PRESETS,
  findSurfacePreset,
  moveCss,
  movePreviewCss,
  startSurfacePicker,
  surfaceAssetKey,
  surfaceBlurAssetKey,
  surfacesCss,
} from './surfaces.js';
import {
  GRADIENT_PRESETS,
  PATTERN_PRESETS,
  PATTERN_IDS,
  MIN_PATTERN_SIZE,
  MAX_PATTERN_SIZE,
  MAX_GRAIN,
  DEFAULT_PATTERN_SIZE,
  DEFAULT_PATTERN_OPACITY,
  findGradient,
} from './patterns.js';
import {
  UI_THEME_IDS,
  UI_DESIGN_IDS,
  UI_SHAPE_IDS,
  UI_DENSITY_IDS,
  buildUiAppearance,
} from './ui-theme.js';
import { createUi } from './ui.js';
import { LAUNCHER_ATTR, LAUNCHER_CSS, LAUNCHER_STYLE_ID, createSidebarLauncher } from './launcher.js';
import { createLyricsService } from './lyrics-source.js';
import { createLyricsUi } from './lyrics-ui.js';
import { createLyricsPrefetcher } from './lyrics-prefetch.js';

const TABS = new Set(['theme', 'background', 'buttons', 'view']);
const COLOR_KEYS = new Set(['accent', 'background', 'panel', 'text']);
const VIDEO_SERVICE_KEY = 'ymc.videoService.v1';
const VIDEO_STUDIO_BUSY = new Set(['uploading', 'starting', 'queued', 'downloading', 'transcoding']);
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
    this.videoPollMs = deps.videoPollMs ?? 650;
    this.version = deps.version ?? '1.0.0';

    this.settings = createDefaultSettings();
    this.uiState = {
      panelOpen: false,
      picking: false,
      activeTab: 'theme',
      editingSurfaceId: null,
      elementsMode: 'hide',
      scrollToTop: true,
    };
    this.message = null;
    this.ui = null;
    this.hostElement = null;
    this.backdrop = null;
    this.launcher = null;
    this.lyrics = null;
    this.lyricsPrefetcher = null;
    this.lyricsService = deps.lyricsService ?? null;

    // Per-surface custom backgrounds (blobs and object URLs by surface id)
    this.surfaceRuntime = new Map();
    this.surfaceBlurTokens = new Map();
    // Element moving session
    this.moveState = null;
    this._moveDrag = null;
    this._moveListeners = null;
    this._suppressMoveClick = false;
    this._pickMode = null;

    // Global (fallback) image
    this.imageBlob = null;
    this.imageUrl = null;
    // Current track custom image
    this.track = null;
    this.trackImageBlob = null;
    this.trackImageUrl = null;
    this.trackImageMeta = null;
    this.trackVideoBlob = null;
    this.trackVideoUrl = null;
    this.trackVideoMeta = null;
    this._videoState = null;
    this.videoStudio = {
      open: false,
      phase: 'idle',
      progress: null,
      message: '',
      error: '',
      jobId: null,
      sourceName: '',
      outputName: '',
      outputFile: '',
      folder: 'videos',
      urlDraft: '',
    };
    this._videoPollTimer = null;
    this._videoPollToken = 0;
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
    this._onResize = () => {
      this._updateVibeTop();
      this._syncTriggerPosition();
    };
    this._timecodeSyncTimer = null;
    this._onTimecodeInput = (event) => {
      const target = event?.target;
      if (!target?.matches?.('input[aria-label="Управление таймкодом"]')) return;
      this._syncVideoFromState();
      if (this._timecodeSyncTimer) clearTimeout(this._timecodeSyncTimer);
      this._timecodeSyncTimer = setTimeout(() => {
        this._timecodeSyncTimer = null;
        if (!this._destroyed) this._syncVideoFromState();
      }, 120);
      this._timecodeSyncTimer?.unref?.();
    };
  }

  async init() {
    // A host command (e.g. "remove Customizer from Music") belongs only to the session
    // that requested it; clear any stale command before the host monitor can read it again.
    try {
      this.storage.removeItem?.(HOST_COMMAND_KEY);
    } catch {
      // Storage may be unavailable; the host also clears the command when handling it.
    }
    this.settings = loadSettings(this.storage);
    // Persist defaults on first launch (also after the trace wipe): the host monitor reads
    // these settings to create the Startup shortcut, so the default autostart=true must be saved.
    saveSettings(this.settings, this.storage);
    this._ensureBackdrop();
    this._applyTheme();
    await this._loadBackgroundFromStorage();
    await this._loadSurfacesFromStorage();
    // Start tracking the playing song immediately: the cover URL gives every song its own
    // background right away; the high-res cover blob and per-track image load asynchronously.
    this._beginTrack(this._readTrackSafe());
    const token = this.trackAssetToken;
    this.trackLoadPromise = this._finishTrack(this.track, token).catch((error) => {
      console.error('[YMC] track assets failed', error);
    });
    this._applyHidden();
    this._applySurfaces();
    this._applyMoves();
    this.ui = createUi(this);
    this.ui.render();
    this._mountLauncher();
    this._mountLyrics();
    this.doc.addEventListener('keydown', this._onKeyDown, true);
    this.doc.addEventListener('dragover', this._onDragOver);
    this.doc.addEventListener('drop', this._onDrop);
    this.doc.addEventListener('input', this._onTimecodeInput, true);
    this.doc.addEventListener('change', this._onTimecodeInput, true);
    this.win?.addEventListener?.('resize', this._onResize);
    this._startTrackTracking();
  }

  destroy() {
    this._destroyed = true;
    this._stopVideoPolling();
    this._stopTrackTracking();
    this.pickerStop?.();
    this.pickerStop = null;
    this._endMove();
    this.doc.removeEventListener('keydown', this._onKeyDown, true);
    this.doc.removeEventListener('dragover', this._onDragOver);
    this.doc.removeEventListener('drop', this._onDrop);
    this.doc.removeEventListener('input', this._onTimecodeInput, true);
    this.doc.removeEventListener('change', this._onTimecodeInput, true);
    if (this._timecodeSyncTimer) {
      clearTimeout(this._timecodeSyncTimer);
      this._timecodeSyncTimer = null;
    }
    this.win?.removeEventListener?.('resize', this._onResize);
    this.doc.documentElement.style.removeProperty('--ymc-vibe-top');
    this._syncBackgroundVideo(null, null, false);
    this._videoState = null;
    this._revokeAllUrls();
    this._clearAllSurfaceRuntime();
    this._destroyLyrics();
    this._destroyLauncher();
    this.ui?.destroy();
    this.ui = null;
    this.hostElement = null;
    this.doc.getElementById('ymc-theme')?.remove();
    this.doc.getElementById('ymc-bg')?.remove();
    this.doc.getElementById('ymc-hidden')?.remove();
    this.doc.getElementById('ymc-surfaces')?.remove();
    this.doc.getElementById('ymc-move')?.remove();
    this.doc.getElementById('ymc-move-preview')?.remove();
    this.doc.getElementById('ymc-lyrics-style')?.remove();
    this.doc.querySelectorAll('[data-ymc-lyrics]').forEach((node) => node.remove());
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
      hasTrackImage: Boolean(this.track && (this.trackImageUrl || this.trackVideoUrl)),
      effectiveKind: effective?.kind ?? null,
      track: this.track,
      trackImageUrl: this.trackImageUrl,
      trackVideoUrl: this.trackVideoUrl,
      trackIsVideo: Boolean(this.track && this.trackVideoUrl),
      trackVideoMeta: this.trackVideoMeta,
      backgroundTracks: bg.tracks,
      gradientPresets: GRADIENT_PRESETS,
      patternPresets: PATTERN_PRESETS,
      surfaces: bg.surfaces,
      surfaceViews: (bg.surfaces ?? []).map((item) => {
        const runtime = this.surfaceRuntime.get(item.id);
        return { ...item, hasImage: Boolean(runtime?.url), thumbUrl: runtime?.url ?? null };
      }),
      surfacePresets: SURFACE_PRESETS,
      editingSurfaceId: this.uiState.editingSurfaceId,
      editingSurface: this._editingSurfaceView(),
      elementsMode: this.uiState.elementsMode === 'move' ? 'move' : 'hide',
      scrollToTop: Boolean(this.uiState.scrollToTop),
      moveEntries: this.settings.move.entries,
      moving: this.moveState ? {
        phase: this.moveState.phase,
        label: this.moveState.entry.label,
        selector: this.moveState.entry.selector,
        dx: this.moveState.dx,
        dy: this.moveState.dy,
      } : null,
      pickHint: this._pickHintText(),
      imageUrl: this.imageUrl,
      entries: this.settings.hide.entries,
      general: this.settings.general,
      showTrigger: this.settings.ui.showTrigger,
      ui: this.settings.ui,
      uiVars: uiAppearance.vars,
      uiAccent: uiAppearance.palette.accent,
      uiAutoPreview: uiAppearance.autoPreview,
      message: this.message,
      version: this.version,
      appBgActive: Boolean(effective?.url && bg.showInApp),
      videoStudio: {
        ...this.videoStudio,
        busy: this._isVideoStudioBusy(),
        serviceReady: Boolean(this._readVideoServiceConfig()),
        hasTrack: Boolean(this.track),
      },
    };
  }

  openPanel(tab) {
    if (TABS.has(tab)) this.uiState.activeTab = tab;
    this.uiState.panelOpen = true;
    this.uiState.scrollToTop = true;
    this.ui?.render();
  }

  closePanel() {
    this.uiState.panelOpen = false;
    this.videoStudio.open = false;
    this.ui?.render();
  }

  togglePanel() {
    if (this.uiState.panelOpen) this.closePanel();
    else this.openPanel();
  }

  setTab(tab) {
    if (!TABS.has(tab)) return;
    if (tab !== 'background') this.videoStudio.open = false;
    this.uiState.activeTab = tab;
    this.uiState.scrollToTop = true;
    this.ui?.render();
  }

  // ---------- Video studio (download + normalize video into project/videos) ----------

  _isVideoStudioBusy() {
    return VIDEO_STUDIO_BUSY.has(this.videoStudio.phase);
  }

  _readVideoServiceConfig() {
    let info = null;
    try {
      const raw = this.storage?.getItem?.(VIDEO_SERVICE_KEY);
      if (raw) info = JSON.parse(raw);
    } catch {
      info = null;
    }
    if (!info || !info.port) info = this.win?.__YMC_VIDEO_SERVICE__ ?? null;
    const port = Number(info?.port);
    if (!info || !Number.isFinite(port) || port <= 0 || !info.token) return null;
    return {
      baseUrl: `http://127.0.0.1:${port}`,
      token: String(info.token),
      outputFolder: info.outputFolder || 'videos',
    };
  }

  _videoServiceUrl(config, pathname) {
    const sep = pathname.includes('?') ? '&' : '?';
    return `${config.baseUrl}${pathname}${sep}token=${encodeURIComponent(config.token)}`;
  }

  async _videoServiceFetch(pathname, options = {}) {
    const config = this._readVideoServiceConfig();
    if (!config) {
      throw new Error('Сервис подготовки видео недоступен. Перезапусти Яндекс Музыку через ярлык «Яндекс Музыка — Customizer».');
    }
    if (typeof this.fetchImpl !== 'function') throw new Error('Запросы к сервису подготовки видео недоступны.');
    try {
      return await this.fetchImpl(this._videoServiceUrl(config, pathname), options);
    } catch (error) {
      const wrapped = new Error('Сервис подготовки видео не отвечает. Перезапусти Яндекс Музыку через ярлык Customizer.');
      wrapped.cause = error;
      throw wrapped;
    }
  }

  async _videoServiceJson(pathname, options = {}) {
    const res = await this._videoServiceFetch(pathname, options);
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) {
      const error = new Error(data?.error || `Ошибка сервиса подготовки видео (${res.status}).`);
      error.status = res.status;
      throw error;
    }
    return data ?? {};
  }

  openVideoStudio() {
    this.videoStudio.open = true;
    this.uiState.activeTab = 'background';
    this.uiState.panelOpen = true;
    this.uiState.scrollToTop = true;
    this.ui?.render();
  }

  closeVideoStudio() {
    this.videoStudio.open = false;
    this.uiState.scrollToTop = true;
    this.ui?.render();
  }

  setVideoStudioUrl(value) {
    this.videoStudio.urlDraft = String(value ?? '');
  }

  _updateVideoStudio(patch = {}) {
    Object.assign(this.videoStudio, patch);
    this.ui?.updateVideoStudio?.(this.getViewState());
  }

  _stopVideoPolling() {
    this._videoPollToken += 1;
    if (this._videoPollTimer != null) {
      clearTimeout(this._videoPollTimer);
      this._videoPollTimer = null;
    }
  }

  _resetVideoStudioJob(patch = {}) {
    this._stopVideoPolling();
    const folder = this._readVideoServiceConfig()?.outputFolder || this.videoStudio.folder || 'videos';
    Object.assign(this.videoStudio, {
      phase: 'idle',
      progress: null,
      message: '',
      error: '',
      jobId: null,
      sourceName: '',
      outputName: '',
      outputFile: '',
      folder,
      ...patch,
    });
    this.ui?.updateVideoStudio?.(this.getViewState());
  }

  _failVideoStudio(error) {
    this._stopVideoPolling();
    const message = error?.message || 'Не удалось подготовить видео.';
    this._updateVideoStudio({ phase: 'error', progress: null, error: message, message });
  }

  _applyVideoJob(data) {
    const terminal = data.state === 'done' || data.state === 'error';
    if (terminal) this._stopVideoPolling();
    this._updateVideoStudio({
      phase: data.state || this.videoStudio.phase,
      progress: Number.isFinite(data.progress) ? data.progress : null,
      message: data.message || '',
      error: data.state === 'error' ? (data.error || data.message || 'Не удалось подготовить видео.') : '',
      outputName: data.outputName || '',
      outputFile: data.outputFile || '',
      folder: data.folder || this.videoStudio.folder || 'videos',
    });
  }

  _startVideoPolling(jobId) {
    this._stopVideoPolling();
    const token = this._videoPollToken;
    const tick = async () => {
      if (this._destroyed || token !== this._videoPollToken || this.videoStudio.jobId !== jobId) return;
      this._videoPollTimer = null;
      try {
        const data = await this._videoServiceJson(`/jobs/${encodeURIComponent(jobId)}`);
        if (this._destroyed || token !== this._videoPollToken) return;
        this._applyVideoJob(data);
        if (data.state === 'done' || data.state === 'error') return;
      } catch (error) {
        if (this._destroyed || token !== this._videoPollToken) return;
        this._failVideoStudio(error);
        return;
      }
      if (this._destroyed || token !== this._videoPollToken) return;
      this._videoPollTimer = setTimeout(tick, this.videoPollMs);
      this._videoPollTimer?.unref?.();
    };
    this._videoPollTimer = setTimeout(tick, Math.min(300, this.videoPollMs));
    this._videoPollTimer?.unref?.();
  }

  async submitVideoUrl(rawUrl) {
    if (this._isVideoStudioBusy()) return;
    const url = String(rawUrl ?? '').trim();
    this.videoStudio.urlDraft = url;
    this._resetVideoStudioJob({ phase: 'starting', message: 'Отправляю ссылку на YouTube…' });
    try {
      const data = await this._videoServiceJson('/jobs/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      this.videoStudio.jobId = data.id;
      this._updateVideoStudio({
        phase: data.state || 'queued',
        message: data.state === 'downloading' ? 'Скачиваю с YouTube…' : 'В очереди…',
      });
      this._startVideoPolling(data.id);
    } catch (error) {
      this._failVideoStudio(error);
    }
  }

  async submitVideoFile(file) {
    if (this._isVideoStudioBusy() || !file) return;
    if (!(Number(file.size) > 0)) {
      this._failVideoStudio(new Error('Файл пустой или повреждён.'));
      return;
    }
    if (Number(file.size) > 1024 * 1024 * 1024) {
      this._failVideoStudio(new Error('Файл больше 1 ГБ — выбери видео поменьше.'));
      return;
    }
    const name = file.name || 'video.mp4';
    this._resetVideoStudioJob({ phase: 'uploading', sourceName: name, message: `Загружаю «${name}»…` });
    try {
      const data = await this._videoServiceJson(`/jobs/file?name=${encodeURIComponent(name)}`, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      this.videoStudio.jobId = data.id;
      this._updateVideoStudio({
        phase: data.state || 'queued',
        message: data.state === 'transcoding' ? 'Готовлю видео…' : 'В очереди…',
      });
      this._startVideoPolling(data.id);
    } catch (error) {
      this._failVideoStudio(error);
    }
  }

  async applyPreparedVideo() {
    const studio = this.videoStudio;
    if (studio.phase !== 'done' || !studio.jobId) return;
    if (!this.track) {
      this._updateVideoStudio({ error: 'Включи трек — тогда видео можно поставить фоном.' });
      return;
    }
    try {
      const res = await this._videoServiceFetch(`/jobs/${encodeURIComponent(studio.jobId)}/output`);
      if (!res.ok) {
        let message = 'Не удалось получить готовый файл.';
        try { const data = await res.json(); if (data?.error) message = data.error; } catch { /* ignore */ }
        throw new Error(message);
      }
      const blob = await res.blob();
      if (!blob || !blob.size) throw new Error('Получен пустой файл.');
      const type = blob.type && /^video\//i.test(blob.type) ? blob.type : 'video/mp4';
      const name = studio.outputName || 'video.mp4';
      const file = new File([blob], name, { type });
      const result = await this.assignTrackBackground(file);
      if (!result?.ok) throw new Error(result?.error || 'Не удалось поставить видео фоном.');
      this._updateVideoStudio({
        error: '',
        message: `Видео «${name}» поставлено фоном трека «${this.track?.title || ''}».`,
      });
    } catch (error) {
      this._updateVideoStudio({ error: error?.message || 'Не удалось применить видео.' });
    }
  }

  async revealPreparedVideo() {
    const studio = this.videoStudio;
    if (!studio.jobId) return;
    try {
      await this._videoServiceJson(`/jobs/${encodeURIComponent(studio.jobId)}/reveal`, { method: 'POST' });
    } catch (error) {
      this._updateVideoStudio({ error: error?.message || 'Не удалось открыть папку с видео.' });
    }
  }

  setElementsMode(mode) {
    const next = mode === 'move' ? 'move' : 'hide';
    if (this.uiState.elementsMode === next) return;
    this.uiState.elementsMode = next;
    this.uiState.scrollToTop = true;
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

  // ---------- Launch behavior (autostart with Yandex Music, full removal) ----------

  setAutostart(value) {
    const next = Boolean(value);
    if (this.settings.general.autostart === next) return true;
    this.settings.general.autostart = next;
    this.message = {
      type: 'success',
      text: next
        ? 'Автозапуск включён: Customizer будет подключаться при каждом запуске Яндекс Музыки.'
        : 'Автозапуск отключён. Текущее окно продолжит работать, а следующая Яндекс Музыка откроется без Customizer.',
    };
    this._save();
    this.ui?.render();
    return true;
  }

  /**
   * Reversibly removes the customizer from Yandex Music: restores the current window to
   * the original app, disables autostart and leaves the shortcuts in place so the user can
   * launch Customizer again at any time.
   */
  detachFromMusic() {
    this.settings.general.autostart = false;
    try {
      this.storage.setItem(HOST_COMMAND_KEY, JSON.stringify({ cmd: 'detach', at: Date.now() }));
    } catch {
      this._setError('Не удалось передать команду.');
      return false;
    }
    this.message = {
      type: 'success',
      text: 'Customizer убирается из Яндекс Музыки: Музыка перезапустится без плагина, автозапуск отключён, а следы Customizer в профиле Музыки (настройки, картинки, кэш) будут удалены. Запустить снова — ярлык «Яндекс Музыка — Customizer» (настройки начнутся с чистых).',
    };
    this._save();
    this.ui?.render();
    return true;
  }

  async resetAll() {
    this.blurToken += 1;
    this.pickerStop?.();
    this.pickerStop = null;
    this._pickMode = null;
    this._endMove();
    const oldTrackKeys = this.settings.background.tracks.map((item) => item.key);
    const oldSurfaceIds = this.settings.background.surfaces.map((item) => item.id);
    this._clearEffectiveBlur();
    this._clearGlobalImage();
    this._clearTrackCustomImage();
    this._clearAllSurfaceRuntime();
    this.settings = createDefaultSettings();
    this.uiState.picking = false;
    this.uiState.activeTab = 'theme';
    this.uiState.editingSurfaceId = null;
    this.uiState.elementsMode = 'hide';
    this.uiState.scrollToTop = true;
    this.message = null;
    try {
      await deleteBackgroundBlob(this.idb);
      await Promise.all([
        ...oldTrackKeys.flatMap((key) => [
          deleteAssetBlob(trackAssetKey(key), this.idb),
          deleteAssetBlob(trackVideoAssetKey(key), this.idb),
        ]),
        ...oldSurfaceIds.flatMap((id) => [
          deleteAssetBlob(surfaceAssetKey(id), this.idb),
          deleteAssetBlob(surfaceBlurAssetKey(id), this.idb),
        ]),
      ]);
    } catch {
      // There may be no stored blobs or IndexedDB may be unavailable; reset still proceeds.
    }
    this._applyTheme();
    this._applyHidden();
    this._applySurfaces();
    this._applyMoves();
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
    if ('gradient' in patch) {
      if (patch.gradient === null || patch.gradient === '') bg.gradient = null;
      else if (typeof patch.gradient === 'string' && findGradient(patch.gradient)) bg.gradient = patch.gradient;
    }
    if ('pattern' in patch && PATTERN_IDS.includes(patch.pattern)) bg.pattern = patch.pattern;
    if ('patternColor' in patch) {
      const hex = normalizeHex(patch.patternColor);
      if (hex) bg.patternColor = hex;
    }
    if ('patternSize' in patch && Number.isFinite(Number(patch.patternSize))) {
      bg.patternSize = Math.round(Math.min(MAX_PATTERN_SIZE, Math.max(MIN_PATTERN_SIZE, Number(patch.patternSize))));
    }
    if ('patternOpacity' in patch && Number.isFinite(Number(patch.patternOpacity))) {
      bg.patternOpacity = Math.min(1, Math.max(0, Number(patch.patternOpacity)));
    }
    if ('grain' in patch && Number.isFinite(Number(patch.grain))) {
      bg.grain = Math.min(MAX_GRAIN, Math.max(0, Number(patch.grain)));
    }
    if ('animatedGradient' in patch) bg.animatedGradient = Boolean(patch.animatedGradient);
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
    this.settings.background.gradient = null;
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
    if (/^video\//i.test(String(file?.type || ''))) {
      return this._assignTrackVideo(file, track);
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
    // A track has either a picture or a video: drop the previous video asset.
    deleteAssetBlob(trackVideoAssetKey(track.key), this.idb).catch(() => {});

    const tracks = this.settings.background.tracks;
    const meta = {
      key: track.key,
      title: track.title || 'Трек',
      artist: track.artist || '',
      album: track.album || '',
      cover: track.coverFallbackUrl || '',
      updatedAt: Date.now(),
      kind: 'image',
      mediaType: sourceFile.type || '',
      mediaName: sourceFile.name || 'image',
      mediaSize: sourceFile.size || 0,
    };
    const index = tracks.findIndex((item) => item.key === track.key);
    if (index >= 0) tracks[index] = meta;
    else tracks.unshift(meta);
    while (tracks.length > MAX_TRACK_BACKGROUNDS) {
      const evicted = tracks.pop();
      if (evicted) {
        deleteAssetBlob(trackAssetKey(evicted.key), this.idb).catch(() => {});
        deleteAssetBlob(trackVideoAssetKey(evicted.key), this.idb).catch(() => {});
      }
    }

    this.settings.background.source = 'custom';
    if (this.track && this.track.key === track.key) {
      this.blurToken += 1;
      this._clearEffectiveBlur();
      const oldUrl = this.trackImageUrl;
      if (this.trackVideoUrl) this._safeRevoke(this.trackVideoUrl);
      this.trackVideoBlob = null;
      this.trackVideoUrl = null;
      this.trackVideoMeta = null;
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

  async _assignTrackVideo(file, track) {
    this.message = null;
    const check = validateTrackVideoFile(file);
    if (!check.ok) {
      this._setError(check.error);
      return { ok: false, error: check.error };
    }
    let storedBlob = file;
    try {
      const buffer = await file.arrayBuffer();
      storedBlob = new Blob([buffer], { type: file.type });
    } catch {
      storedBlob = file;
    }
    try {
      await saveAssetBlob(trackVideoAssetKey(track.key), storedBlob, this.idb);
    } catch {
      const text = 'Не удалось сохранить видео трека в профиле приложения.';
      this._setError(text);
      return { ok: false, error: text };
    }
    deleteAssetBlob(trackAssetKey(track.key), this.idb).catch(() => {});

    const tracks = this.settings.background.tracks;
    const meta = {
      key: track.key,
      title: track.title || 'Трек',
      artist: track.artist || '',
      album: track.album || '',
      cover: track.coverFallbackUrl || '',
      updatedAt: Date.now(),
      kind: 'video',
      mediaType: file.type,
      mediaName: file.name || 'video.mp4',
      mediaSize: Number.isFinite(file.size) ? file.size : 0,
    };
    const index = tracks.findIndex((item) => item.key === track.key);
    if (index >= 0) tracks[index] = meta;
    else tracks.unshift(meta);
    while (tracks.length > MAX_TRACK_BACKGROUNDS) {
      const evicted = tracks.pop();
      if (evicted) {
        deleteAssetBlob(trackAssetKey(evicted.key), this.idb).catch(() => {});
        deleteAssetBlob(trackVideoAssetKey(evicted.key), this.idb).catch(() => {});
      }
    }

    this.settings.background.source = 'custom';
    if (this.track && this.track.key === track.key) {
      this.blurToken += 1;
      this._clearEffectiveBlur();
      if (this.trackImageUrl) this._safeRevoke(this.trackImageUrl);
      this.trackImageBlob = null;
      this.trackImageUrl = null;
      this.trackImageMeta = null;
      if (this.trackVideoUrl) this._safeRevoke(this.trackVideoUrl);
      this.trackVideoBlob = storedBlob;
      this.trackVideoUrl = this.createObjectURL(storedBlob);
      this.trackVideoMeta = {
        name: file.name || 'Видео',
        type: file.type,
        size: Number.isFinite(file.size) ? file.size : 0,
      };
      this.message = { type: 'success', text: `Видео для трека «${track.title}» установлено.` };
      this._applyBackground();
    } else {
      this.message = { type: 'success', text: `Видео для трека «${track.title}» сохранено.` };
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
      await Promise.all([
        deleteAssetBlob(trackAssetKey(key), this.idb),
        deleteAssetBlob(trackVideoAssetKey(key), this.idb),
      ]);
    } catch {
      deleteFailed = true;
    }
    if (this.track && this.track.key === key) {
      this.blurToken += 1;
      this._clearEffectiveBlur();
      this._clearTrackCustomImage();
      this.message = deleteFailed
        ? { type: 'error', text: 'Фон убран из списка, но файл не удалось стереть из хранилища.' }
        : { type: 'success', text: 'Фон трека удалён.' };
      this._applyBackground();
      if (this.settings.background.blur > 0) this._updateBlurForEffective();
    } else {
      this.message = deleteFailed ? { type: 'error', text: 'Не удалось удалить фон трека из хранилища.' } : null;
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

  // ---------- Per-surface backgrounds (deep customization) ----------

  _findSurface(id) {
    return this.settings.background.surfaces.find((item) => item.id === id) ?? null;
  }

  _createSurface(name, selector) {
    return {
      id: this._newId(),
      name,
      selector,
      fit: 'cover',
      // A fresh surface is immediately eye-catching: the "Aurora" mesh gradient fills the
      // chosen area right away, then the picture / colour / pattern can be changed.
      gradient: 'aurora',
      color: '#2563eb',
      strength: 0,
      blur: 0,
      radius: 0,
      pattern: 'none',
      patternColor: '#ffffff',
      patternSize: DEFAULT_PATTERN_SIZE,
      patternOpacity: DEFAULT_PATTERN_OPACITY,
      grain: 0,
      animatedGradient: true,
      enabled: true,
      meta: null,
      updatedAt: Date.now(),
    };
  }

  _surfaceNameFor(el) {
    const tag = String(el?.tagName || '').toLowerCase();
    const attr = typeof el?.getAttribute === 'function' ? (el.getAttribute('aria-label') || el.getAttribute('title') || '') : '';
    if (attr.trim()) return `Фон: ${attr.trim().slice(0, 60)}`;
    if (tag === 'main') return 'Основная область';
    if (tag === 'aside' || tag === 'nav') return 'Боковая панель';
    if (tag === 'header') return 'Шапка';
    if (tag === 'footer') return 'Подвал';
    if (['div', 'section', 'article', 'ul', 'ol', 'form', 'span', 'p'].includes(tag)) return 'Свой фон';
    const label = inferLabel(el);
    if (label && label !== 'Элемент' && label.toLowerCase() !== tag) return `Фон: ${label.slice(0, 60)}`;
    return 'Свой фон';
  }

  _editingSurfaceView() {
    const id = this.uiState.editingSurfaceId;
    if (!id) return null;
    const surface = this._findSurface(id);
    if (!surface) return null;
    const runtime = this.surfaceRuntime.get(id);
    const imageUrl = runtime?.url
      ? ((surface.blur > 0 && runtime.blurredUrl && runtime.blurredFor === surface.blur) ? runtime.blurredUrl : runtime.url)
      : null;
    return { ...surface, hasImage: Boolean(imageUrl), imageUrl };
  }

  addSurfacePreset(presetId) {
    const preset = findSurfacePreset(presetId);
    if (!preset) return null;
    const surfaces = this.settings.background.surfaces;
    const existing = surfaces.find((item) => item.selector === preset.selector);
    if (existing) {
      this.uiState.editingSurfaceId = existing.id;
      this.uiState.panelOpen = true;
      this.uiState.activeTab = 'background';
      this.uiState.scrollToTop = true;
      this.message = null;
      this.ui?.render();
      return existing;
    }
    if (surfaces.length >= MAX_SURFACES) {
      this._setError(`Достигнут лимит фонов (${MAX_SURFACES}). Удали что-нибудь из списка.`);
      return null;
    }
    const surface = this._createSurface(preset.name, preset.selector);
    surfaces.push(surface);
    this.uiState.editingSurfaceId = surface.id;
    this.uiState.panelOpen = true;
    this.uiState.activeTab = 'background';
    this.uiState.scrollToTop = true;
    this.message = { type: 'success', text: `Фон «${preset.name}» добавлен. Теперь выбери картинку или цвет — изменения видны сразу.` };
    this._applySurfaces();
    this._save();
    this.ui?.render();
    return surface;
  }

  openSurfaceEditor(id) {
    if (!this._findSurface(id)) return;
    this.uiState.editingSurfaceId = id;
    this.uiState.scrollToTop = true;
    this.message = null;
    this.ui?.render();
  }

  closeSurfaceEditor() {
    this.uiState.editingSurfaceId = null;
    this.uiState.scrollToTop = true;
    this.message = null;
    this.ui?.render();
  }

  startSurfacePick() {
    if (this.uiState.picking) return;
    this.message = null;
    this._pickMode = 'surface';
    this.uiState.picking = true;
    this.uiState.panelOpen = false;
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
    this.pickerStop = startSurfacePicker({
      doc: this.doc,
      win: this.win,
      ignore: (el) => this._isOwnElement(el),
      onHover: (el) => this._handlePickerHover(el),
      onPick: (el) => this._finishPick(el),
      onCancel: () => this.cancelPicking(),
    });
  }

  _finishSurfacePick(el) {
    this._pickMode = null;
    this.uiState.picking = false;
    this.uiState.panelOpen = true;
    this.uiState.activeTab = 'background';
    this.uiState.scrollToTop = true;
    try {
      const selector = generateSelector(el, this.doc);
      if (!isValidSelector(selector, this.doc)) throw new Error('Построенный CSS-селектор не прошёл проверку.');
      const surfaces = this.settings.background.surfaces;
      const existing = surfaces.find((item) => item.selector === selector);
      if (existing) {
        this.uiState.editingSurfaceId = existing.id;
        this.message = { type: 'success', text: `Фон «${existing.name}» уже добавлен — можно менять настройки.` };
      } else if (surfaces.length >= MAX_SURFACES) {
        this.uiState.editingSurfaceId = null;
        this.message = { type: 'error', text: `Достигнут лимит фонов (${MAX_SURFACES}). Удали что-нибудь из списка.` };
      } else {
        const surface = this._createSurface(this._surfaceNameFor(el), selector);
        surfaces.push(surface);
        this.uiState.editingSurfaceId = surface.id;
        this.message = { type: 'success', text: `Фон «${surface.name}» добавлен. Теперь выбери картинку или цвет — изменения видны сразу.` };
        this._applySurfaces();
        this._save();
      }
    } catch (error) {
      this.uiState.editingSurfaceId = null;
      this.message = { type: 'error', text: 'Не удалось добавить фон для этого элемента. Попробуй другой.' };
      console.error('[YMC] surface pick failed', error);
    }
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
  }

  setSurfaceOption(id, patch, { rerender = true } = {}) {
    const surface = this._findSurface(id);
    if (!surface || !patch || typeof patch !== 'object') return false;
    let blurChanged = false;
    if (typeof patch.name === 'string') {
      const name = patch.name.trim().slice(0, 80);
      if (name) surface.name = name;
    }
    if ('enabled' in patch) surface.enabled = Boolean(patch.enabled);
    if ('fit' in patch && SURFACE_FITS.includes(patch.fit)) surface.fit = patch.fit;
    if ('gradient' in patch) {
      if (patch.gradient === null || patch.gradient === '') surface.gradient = null;
      else if (typeof patch.gradient === 'string' && findGradient(patch.gradient)) surface.gradient = patch.gradient;
    }
    if ('color' in patch) {
      const hex = normalizeHex(patch.color);
      if (hex) surface.color = hex;
    }
    if ('strength' in patch && Number.isFinite(Number(patch.strength))) {
      surface.strength = Math.min(1, Math.max(0, Number(patch.strength)));
    }
    if ('pattern' in patch && PATTERN_IDS.includes(patch.pattern)) surface.pattern = patch.pattern;
    if ('patternColor' in patch) {
      const hex = normalizeHex(patch.patternColor);
      if (hex) surface.patternColor = hex;
    }
    if ('patternSize' in patch && Number.isFinite(Number(patch.patternSize))) {
      surface.patternSize = Math.round(Math.min(MAX_PATTERN_SIZE, Math.max(MIN_PATTERN_SIZE, Number(patch.patternSize))));
    }
    if ('patternOpacity' in patch && Number.isFinite(Number(patch.patternOpacity))) {
      surface.patternOpacity = Math.min(1, Math.max(0, Number(patch.patternOpacity)));
    }
    if ('grain' in patch && Number.isFinite(Number(patch.grain))) {
      surface.grain = Math.min(MAX_GRAIN, Math.max(0, Number(patch.grain)));
    }
    if ('animatedGradient' in patch) surface.animatedGradient = Boolean(patch.animatedGradient);
    if ('radius' in patch && Number.isFinite(Number(patch.radius))) {
      surface.radius = Math.round(Math.min(64, Math.max(0, Number(patch.radius))));
    }
    if ('blur' in patch && Number.isFinite(Number(patch.blur))) {
      const nextBlur = Math.round(Math.min(30, Math.max(0, Number(patch.blur))));
      if (nextBlur !== surface.blur) {
        surface.blur = nextBlur;
        blurChanged = true;
      }
    }
    surface.updatedAt = Date.now();
    this.message = null;
    this._applySurfaces();
    this._save();
    if (blurChanged) {
      this._refreshSurfaceBlur(id).catch((error) => console.error('[YMC] surface blur failed', error));
    }
    if (rerender) this.ui?.render();
    return true;
  }

  async setSurfaceFile(id, file) {
    const surface = this._findSurface(id);
    if (!surface) return { ok: false, error: 'Фон не найден.' };
    const prepared = await this._prepareImageFile(file);
    if (!prepared.ok) return prepared;
    const { info, storedBlob, file: sourceFile } = prepared;
    try {
      await saveAssetBlob(surfaceAssetKey(id), storedBlob, this.idb);
    } catch {
      const text = 'Не удалось сохранить картинку фона в профиле приложения.';
      this._setError(text);
      return { ok: false, error: text };
    }
    this._clearSurfaceRuntime(id, { keepBlurToken: true });
    const runtime = {
      blob: storedBlob,
      url: this.createObjectURL(storedBlob),
      blurredBlob: null,
      blurredUrl: null,
      blurredFor: null,
    };
    this.surfaceRuntime.set(id, runtime);
    surface.meta = {
      name: sourceFile.name || 'image',
      type: sourceFile.type,
      size: sourceFile.size,
      width: info.width,
      height: info.height,
    };
    // An uploaded picture replaces the gradient fill so the result is visible immediately;
    // removing the picture later falls back to the colour (or the user can pick a gradient).
    surface.gradient = null;
    surface.updatedAt = Date.now();
    this.message = { type: 'success', text: `Картинка для фона «${surface.name}» установлена.` };
    this._applySurfaces();
    if (surface.blur > 0) await this._refreshSurfaceBlur(id);
    this._save();
    this.ui?.render();
    return { ok: true };
  }

  async removeSurfaceImage(id) {
    const surface = this._findSurface(id);
    if (!surface) return;
    this._clearSurfaceRuntime(id);
    surface.meta = null;
    surface.updatedAt = Date.now();
    try {
      await deleteAssetBlob(surfaceAssetKey(id), this.idb);
      await deleteAssetBlob(surfaceBlurAssetKey(id), this.idb);
    } catch {
      // The image is already hidden in the UI; stale bytes will be overwritten or ignored.
    }
    this.message = { type: 'success', text: 'Картинка фона убрана.' };
    this._applySurfaces();
    this._save();
    this.ui?.render();
  }

  resetSurface(id) {
    const surface = this._findSurface(id);
    if (!surface) return;
    surface.fit = 'cover';
    // Without an uploaded picture the default look is the Aurora gradient; with a picture
    // the picture stays visible and the gradient is cleared.
    surface.gradient = surface.meta ? null : 'aurora';
    surface.color = '#2563eb';
    surface.strength = 0;
    surface.blur = 0;
    surface.radius = 0;
    surface.pattern = 'none';
    surface.patternColor = '#ffffff';
    surface.patternSize = DEFAULT_PATTERN_SIZE;
    surface.patternOpacity = DEFAULT_PATTERN_OPACITY;
    surface.grain = 0;
    surface.animatedGradient = true;
    surface.enabled = true;
    surface.updatedAt = Date.now();
    this._refreshSurfaceBlur(id).catch(() => {});
    this.message = null;
    this._applySurfaces();
    this._save();
    this.ui?.render();
  }

  async removeSurface(id) {
    const surfaces = this.settings.background.surfaces;
    if (!surfaces.some((item) => item.id === id)) return;
    this.settings.background.surfaces = surfaces.filter((item) => item.id !== id);
    if (this.uiState.editingSurfaceId === id) this.uiState.editingSurfaceId = null;
    this._clearSurfaceRuntime(id);
    this.message = null;
    try {
      await deleteAssetBlob(surfaceAssetKey(id), this.idb);
      await deleteAssetBlob(surfaceBlurAssetKey(id), this.idb);
    } catch {
      // The entry is already removed from the list.
    }
    this._applySurfaces();
    this._save();
    this.ui?.render();
  }

  _clearSurfaceRuntime(id, { keepBlurToken = false } = {}) {
    const runtime = this.surfaceRuntime.get(id);
    if (runtime) {
      if (runtime.url) this._safeRevoke(runtime.url);
      if (runtime.blurredUrl) this._safeRevoke(runtime.blurredUrl);
      this.surfaceRuntime.delete(id);
    }
    if (!keepBlurToken) this.surfaceBlurTokens.set(id, (this.surfaceBlurTokens.get(id) ?? 0) + 1);
  }

  _clearAllSurfaceRuntime() {
    for (const id of [...this.surfaceRuntime.keys()]) this._clearSurfaceRuntime(id);
    this.surfaceRuntime.clear();
    this.surfaceBlurTokens.clear();
  }

  async _refreshSurfaceBlur(id) {
    const surface = this._findSurface(id);
    if (!surface) return;
    const token = (this.surfaceBlurTokens.get(id) ?? 0) + 1;
    this.surfaceBlurTokens.set(id, token);
    const runtime = this.surfaceRuntime.get(id);
    const blur = surface.blur;
    if (!runtime?.blob || blur <= 0) {
      if (runtime) {
        if (runtime.blurredUrl) this._safeRevoke(runtime.blurredUrl);
        runtime.blurredUrl = null;
        runtime.blurredBlob = null;
        runtime.blurredFor = null;
      }
      deleteAssetBlob(surfaceBlurAssetKey(id), this.idb).catch(() => {});
      this._applySurfaces();
      return;
    }
    if (runtime.blurredUrl && runtime.blurredFor === blur) {
      this._applySurfaces();
      return;
    }
    let blob = null;
    try {
      blob = await this.blurFactory(runtime.blob, blur);
    } catch {
      blob = null;
    }
    if (this.surfaceBlurTokens.get(id) !== token) return;
    if (this.surfaceRuntime.get(id) !== runtime || this._findSurface(id)?.blur !== blur) return;
    if (runtime.blurredUrl) this._safeRevoke(runtime.blurredUrl);
    runtime.blurredBlob = blob ?? null;
    runtime.blurredUrl = blob ? this.createObjectURL(blob) : null;
    runtime.blurredFor = blob ? blur : null;
    if (blob) saveAssetBlob(surfaceBlurAssetKey(id), blob, this.idb).catch(() => {});
    else deleteAssetBlob(surfaceBlurAssetKey(id), this.idb).catch(() => {});
    this._applySurfaces();
  }

  async _loadSurfacesFromStorage() {
    const surfaces = this.settings.background.surfaces;
    if (!surfaces.length) return;
    let idbFailed = false;
    let staleMeta = false;
    const missingBlur = [];
    await Promise.all(surfaces.map(async (surface) => {
      if (!surface.meta) return;
      let blob = null;
      try {
        blob = await loadAssetBlob(surfaceAssetKey(surface.id), this.idb);
      } catch {
        idbFailed = true;
        return;
      }
      if (!blob) {
        surface.meta = null;
        staleMeta = true;
        return;
      }
      const runtime = {
        blob,
        url: this.createObjectURL(blob),
        blurredBlob: null,
        blurredUrl: null,
        blurredFor: null,
      };
      this.surfaceRuntime.set(surface.id, runtime);
      if (surface.blur > 0) {
        let blurred = null;
        try {
          blurred = await loadAssetBlob(surfaceBlurAssetKey(surface.id), this.idb);
        } catch {
          blurred = null;
        }
        if (this.surfaceRuntime.get(surface.id) !== runtime) return;
        if (blurred) {
          runtime.blurredBlob = blurred;
          runtime.blurredUrl = this.createObjectURL(blurred);
          runtime.blurredFor = surface.blur;
        } else if (!idbFailed) {
          missingBlur.push(surface.id);
        }
      }
    }));
    if (idbFailed) {
      this.message = {
        type: 'error',
        text: 'Не удалось загрузить часть фонов из профиля. Они останутся сохранёнными и появятся после перезапуска приложения.',
      };
    }
    for (const id of missingBlur) {
      this._refreshSurfaceBlur(id).catch(() => {});
    }
    if (staleMeta) this._save();
    this._applySurfaces();
  }

  _applySurfaces() {
    const css = surfacesCss(this.settings.background.surfaces, this.surfaceRuntime, this.doc);
    let style = this.doc.getElementById('ymc-surfaces');
    if (!css) {
      style?.remove();
      return;
    }
    if (!style) {
      style = this.doc.createElement('style');
      style.id = 'ymc-surfaces';
      this.doc.head.appendChild(style);
    }
    style.textContent = css;
    this._updateVibeTop();
  }

  /**
   * The Vibe home layout starts its content column below a top strip. The surface ::before
   * extends upward by that offset so the gradient covers the top strip as well.
   */
  _updateVibeTop() {
    const hasVibeColumn = this.settings.background.surfaces.some((surface) => surface.enabled !== false
      && /Content_main|VibePage_root|MainPage_vibeWidgetContainer/.test(surface.selector));
    if (!hasVibeColumn) return;
    let wrap = null;
    try {
      wrap = this.doc.querySelector('[class*="Content_root_newVibe"]');
    } catch {
      wrap = null;
    }
    if (!wrap) return;
    let top = 20;
    try {
      const rect = wrap.getBoundingClientRect();
      if (rect && Number.isFinite(rect.top) && rect.top >= 0 && rect.top < 200) top = Math.round(rect.top);
    } catch {
      top = 20;
    }
    this.doc.documentElement.style.setProperty('--ymc-vibe-top', `${top}px`);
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
      const MutationObserverCtor = this.win?.MutationObserver ?? globalThis.MutationObserver;
      if (typeof MutationObserverCtor === 'function' && this.doc.body) {
        const playbackControlSelector = 'button[aria-label="Пауза"], button[aria-label="Воспроизведение"], [data-test-id="PLAY_BUTTON"], [data-test-id="PAUSE_BUTTON"]';
        this.trackObserver = new MutationObserverCtor((records) => {
          const playbackChanged = (records ?? []).some((record) => {
            if (record.type === 'attributes') return record.target?.matches?.(playbackControlSelector);
            if (record.type !== 'childList') return false;
            for (const node of [...(record.addedNodes ?? []), ...(record.removedNodes ?? [])]) {
              if (node?.nodeType !== 1) continue;
              if (node.matches?.(playbackControlSelector) || node.querySelector?.(playbackControlSelector)) return true;
            }
            return false;
          });
          // React swaps the play/pause aria-label right after a click; sync the background
          // video immediately instead of waiting for the debounced track poll.
          if (playbackChanged) this._syncVideoFromState();
          this._scheduleTrackCheck();
        });
        this.trackObserver.observe(this.doc.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['aria-label', 'data-test-id'],
        });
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
    this._updateVibeTop();
    this._syncVideoFromState();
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
    this.lyrics?.onTrackChange(this.track);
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
    // 1. Per-track custom background (video or picture) from IndexedDB.
    let storedVideo = null;
    let stored = null;
    try {
      storedVideo = await loadAssetBlob(trackVideoAssetKey(track.key), this.idb);
    } catch {
      storedVideo = null;
    }
    if (token !== this.trackAssetToken) return;
    if (storedVideo) {
      this.trackVideoBlob = storedVideo;
      this.trackVideoUrl = this.createObjectURL(storedVideo);
      this.trackVideoMeta = { name: track.title || 'Видео' };
    } else {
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
    const trackIsVideo = Boolean(this.track && this.trackVideoUrl);
    const trackEff = (this.track && (this.trackImageUrl || this.trackVideoUrl))
      ? {
        key: `track:${this.track.key}`,
        kind: 'track',
        url: trackIsVideo ? this.trackVideoUrl : this.trackImageUrl,
        blob: trackIsVideo ? this.trackVideoBlob : this.trackImageBlob,
        meta: (trackIsVideo ? this.trackVideoMeta : this.trackImageMeta) ?? { name: this.track.title || 'Трек' },
        isVideo: trackIsVideo,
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
    // Blur is an image-only effect; a video background is shown as is.
    if (!eff || eff.isVideo || blur <= 0 || !eff.blob) {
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
    if (this.trackVideoUrl) this._safeRevoke(this.trackVideoUrl);
    this.trackVideoUrl = null;
    this.trackVideoBlob = null;
    this.trackVideoMeta = null;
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
    this._pickMode = 'hide';
    this.uiState.elementsMode = 'hide';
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
    const mode = this._pickMode;
    if (mode === 'move') {
      this.cancelMove();
      return;
    }
    const stop = this.pickerStop;
    this.pickerStop = null;
    this._pickMode = null;
    stop?.();
    if (!this.uiState.picking && this.uiState.panelOpen) return;
    this.uiState.picking = false;
    this.uiState.panelOpen = true;
    this.uiState.activeTab = mode === 'surface' ? 'background' : 'buttons';
    if (mode !== 'surface') this.uiState.elementsMode = 'hide';
    this.uiState.scrollToTop = true;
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
      if (el.closest?.('ymc-customizer, ymc-backdrop, [data-ymc-launcher], [data-ymc-lyrics], [data-ymc-lyrics-toggle]')) return true;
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
    const mode = this._pickMode;
    this._pickMode = null;
    if (mode === 'surface') {
      this._finishSurfacePick(el);
      return;
    }
    if (mode === 'move') {
      this._finishMovePick(el);
      return;
    }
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
      this.uiState.elementsMode = 'hide';
      this.uiState.scrollToTop = true;
      this._applyHidden();
      this._save();
    } catch (error) {
      this.uiState.picking = false;
      this.uiState.panelOpen = true;
      this.uiState.activeTab = 'buttons';
      this.uiState.elementsMode = 'hide';
      this.uiState.scrollToTop = true;
      this.message = { type: 'error', text: 'Не удалось скрыть этот элемент. Попробуй выбрать другой.' };
      console.error('[YMC] pick failed', error);
    }
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
  }

  // ---------- Moving elements ----------

  _pickHintText() {
    if (this.moveState) return 'Перетаскивай элемент мышью или двигай стрелками · Enter — сохранить';
    if (this._pickMode === 'surface') return 'Кликни по любой панели или фону, который хочешь изменить';
    if (this._pickMode === 'move') return 'Кликни по элементу, который хочешь двигать';
    return 'Кликни по кнопке, чтобы скрыть её';
  }

  startMovePick(id = null) {
    if (this.uiState.picking || this.moveState) return false;
    this.message = null;
    this.uiState.elementsMode = 'move';
    if (id) {
      const entry = this.settings.move.entries.find((item) => item.id === id);
      if (!entry) return false;
      let el = null;
      try {
        el = this.doc.querySelector(entry.selector);
      } catch {
        el = null;
      }
      if (!el) {
        this.uiState.panelOpen = true;
        this.uiState.activeTab = 'buttons';
        this.uiState.scrollToTop = true;
        this._setError('Элемент не найден на этом экране. Открой экран, где он находится, и попробуй снова.');
        return false;
      }
      this.uiState.activeTab = 'buttons';
      this._beginMoveDrag(entry, el, true);
      return true;
    }
    this._pickMode = 'move';
    this.uiState.picking = true;
    this.uiState.panelOpen = false;
    this.uiState.activeTab = 'buttons';
    this.uiState.elementsMode = 'move';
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
    return true;
  }

  _finishMovePick(el) {
    this._pickMode = null;
    try {
      const selector = generateSelector(el, this.doc);
      if (!isValidSelector(selector, this.doc)) throw new Error('Построенный CSS-селектор не прошёл проверку.');
      const label = inferLabel(el);
      const existing = this.settings.move.entries.find((item) => item.selector === selector) ?? null;
      const entry = existing ?? {
        id: this._newId(),
        label,
        selector,
        dx: 0,
        dy: 0,
        enabled: true,
        createdAt: Date.now(),
      };
      this._beginMoveDrag(entry, el, Boolean(existing));
    } catch (error) {
      this.uiState.picking = false;
      this.uiState.panelOpen = true;
      this.uiState.activeTab = 'buttons';
      this.uiState.elementsMode = 'move';
      this.uiState.scrollToTop = true;
      this.message = { type: 'error', text: 'Не удалось выбрать элемент для перемещения. Попробуй другой.' };
      console.error('[YMC] move pick failed', error);
      this.ui?.setPickerHighlight(null);
      this.ui?.render();
    }
  }

  _beginMoveDrag(entry, el, existing) {
    this.moveState = {
      phase: 'drag',
      entry: { ...entry },
      el,
      dx: Number.isFinite(entry.dx) ? entry.dx : 0,
      dy: Number.isFinite(entry.dy) ? entry.dy : 0,
      existing: Boolean(existing),
      moved: false,
    };
    this._moveDrag = null;
    this._suppressMoveClick = false;
    this.uiState.picking = true;
    this.uiState.panelOpen = false;
    this.uiState.activeTab = 'buttons';
    this._updateMovePreview();
    try {
      const rect = el.getBoundingClientRect();
      this.ui?.setPickerHighlight({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    } catch {
      this.ui?.setPickerHighlight(null);
    }
    this._attachMoveListeners();
    this.ui?.render();
  }

  _rectOfMoveTarget() {
    const el = this.moveState?.el;
    if (!el) return null;
    try {
      const rect = el.getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    } catch {
      return null;
    }
  }

  _updateMovePreview() {
    const state = this.moveState;
    if (!state) return;
    const css = movePreviewCss(state.entry.selector, state.dx, state.dy, this.doc);
    let style = this.doc.getElementById('ymc-move-preview');
    if (!css) {
      style?.remove();
    } else {
      if (!style) {
        style = this.doc.createElement('style');
        style.id = 'ymc-move-preview';
        this.doc.head.appendChild(style);
      }
      style.textContent = css;
    }
    const rect = this._rectOfMoveTarget();
    if (rect) this.ui?.setPickerHighlight(rect);
    this.ui?.updateMoveBar?.();
  }

  zeroMove() {
    const state = this.moveState;
    if (!state || state.phase !== 'drag') return;
    state.dx = 0;
    state.dy = 0;
    state.moved = true;
    this._updateMovePreview();
  }

  _isInsideMoveTarget(target) {
    const el = this.moveState?.el;
    if (!el || !target) return false;
    if (target === el) return true;
    try {
      return Boolean(el.contains?.(target));
    } catch {
      return false;
    }
  }

  _attachMoveListeners() {
    this._detachMoveListeners();
    const doc = this.doc;
    const down = (event) => {
      const state = this.moveState;
      if (!state || state.phase !== 'drag') return;
      if (!this._isInsideMoveTarget(event.target)) return;
      event.preventDefault?.();
      event.stopPropagation?.();
      this._moveDrag = {
        startX: Number(event.clientX) || 0,
        startY: Number(event.clientY) || 0,
        originX: state.dx,
        originY: state.dy,
      };
    };
    const move = (event) => {
      const drag = this._moveDrag;
      const state = this.moveState;
      if (!drag || !state) return;
      const dx = Math.round(drag.originX + ((Number(event.clientX) || 0) - drag.startX));
      const dy = Math.round(drag.originY + ((Number(event.clientY) || 0) - drag.startY));
      if (dx !== state.dx || dy !== state.dy) {
        state.dx = Math.min(3000, Math.max(-3000, dx));
        state.dy = Math.min(3000, Math.max(-3000, dy));
        state.moved = true;
        this._updateMovePreview();
      }
      event.preventDefault?.();
      event.stopPropagation?.();
    };
    const up = (event) => {
      if (!this._moveDrag) return;
      const moved = Boolean(this.moveState?.moved);
      this._moveDrag = null;
      if (moved) this._suppressMoveClick = true;
      event.preventDefault?.();
      event.stopPropagation?.();
    };
    const click = (event) => {
      if (!this._suppressMoveClick) return;
      this._suppressMoveClick = false;
      if (!this._isInsideMoveTarget(event.target)) return;
      event.preventDefault?.();
      event.stopImmediatePropagation?.();
    };
    this._moveListeners = { down, move, up, click };
    doc.addEventListener('pointerdown', down, true);
    doc.addEventListener('pointermove', move, true);
    doc.addEventListener('pointerup', up, true);
    doc.addEventListener('pointercancel', up, true);
    doc.addEventListener('click', click, true);
  }

  _detachMoveListeners() {
    const listeners = this._moveListeners;
    if (!listeners) return;
    this._moveListeners = null;
    this.doc.removeEventListener('pointerdown', listeners.down, true);
    this.doc.removeEventListener('pointermove', listeners.move, true);
    this.doc.removeEventListener('pointerup', listeners.up, true);
    this.doc.removeEventListener('pointercancel', listeners.up, true);
    this.doc.removeEventListener('click', listeners.click, true);
    this._moveDrag = null;
  }

  _nudgeMove(dx, dy) {
    const state = this.moveState;
    if (!state || state.phase !== 'drag') return;
    state.dx = Math.min(3000, Math.max(-3000, state.dx + dx));
    state.dy = Math.min(3000, Math.max(-3000, state.dy + dy));
    state.moved = true;
    this._updateMovePreview();
  }

  _endMove() {
    this._detachMoveListeners();
    this.moveState = null;
    this._suppressMoveClick = false;
    this.doc.getElementById('ymc-move-preview')?.remove();
  }

  commitMove() {
    const state = this.moveState;
    if (!state || state.phase !== 'drag') return;
    const entries = this.settings.move.entries;
    const entry = {
      id: state.entry.id,
      label: state.entry.label,
      selector: state.entry.selector,
      dx: Math.round(state.dx),
      dy: Math.round(state.dy),
      enabled: true,
      createdAt: state.entry.createdAt ?? Date.now(),
    };
    const index = entries.findIndex((item) => item.selector === entry.selector || item.id === entry.id);
    if (index < 0 && entries.length >= MAX_MOVE_ENTRIES) {
      this._endMove();
      this.uiState.picking = false;
      this.uiState.panelOpen = true;
      this.uiState.activeTab = 'buttons';
      this.uiState.elementsMode = 'move';
      this.uiState.scrollToTop = true;
      this.message = { type: 'error', text: `Достигнут лимит перемещённых элементов (${MAX_MOVE_ENTRIES}). Удали что-нибудь из списка.` };
      this.ui?.setPickerHighlight(null);
      this.ui?.render();
      return;
    }
    if (index >= 0) entries[index] = entry;
    else entries.push(entry);
    this._endMove();
    this.uiState.picking = false;
    this.uiState.panelOpen = true;
    this.uiState.activeTab = 'buttons';
    this.uiState.elementsMode = 'move';
    this.uiState.scrollToTop = true;
    this.message = { type: 'success', text: `Элемент перемещён: ${entry.label}` };
    this._applyMoves();
    this._save();
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
  }

  cancelMove() {
    this.pickerStop?.();
    this.pickerStop = null;
    this._pickMode = null;
    this._endMove();
    this.uiState.picking = false;
    this.uiState.panelOpen = true;
    this.uiState.activeTab = 'buttons';
    this.uiState.elementsMode = 'move';
    this.uiState.scrollToTop = true;
    this.message = null;
    this.ui?.setPickerHighlight(null);
    this.ui?.render();
  }

  resetMove(id) {
    const entry = this.settings.move.entries.find((item) => item.id === id);
    if (!entry) return;
    entry.dx = 0;
    entry.dy = 0;
    this.message = null;
    this._applyMoves();
    this._save();
    this.ui?.render();
  }

  removeMove(id) {
    const before = this.settings.move.entries.length;
    this.settings.move.entries = this.settings.move.entries.filter((item) => item.id !== id);
    if (this.settings.move.entries.length === before) return;
    this.message = null;
    this._applyMoves();
    this._save();
    this.ui?.render();
  }

  _applyMoves() {
    const css = moveCss(this.settings.move.entries, this.doc);
    let style = this.doc.getElementById('ymc-move');
    if (!css) {
      style?.remove();
      return;
    }
    if (!style) {
      style = this.doc.createElement('style');
      style.id = 'ymc-move';
      this.doc.head.appendChild(style);
    }
    style.textContent = css;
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

  _mountLauncher() {
    this._destroyLauncher();
    let style = this.doc.getElementById(LAUNCHER_STYLE_ID);
    if (!style) {
      style = this.doc.createElement('style');
      style.id = LAUNCHER_STYLE_ID;
      this.doc.head.appendChild(style);
    }
    style.textContent = LAUNCHER_CSS;
    this.launcher = createSidebarLauncher({
      doc: this.doc,
      onToggle: () => this.togglePanel(),
      getAccent: () => this.getViewState().uiAccent,
      onLayout: () => this._syncTriggerPosition(),
    });
    this._syncTriggerPosition();
  }

  _mountLyrics() {
    const service = this.lyricsService ?? createLyricsService({ fetchImpl: this.fetchImpl, idb: this.idb });
    this.lyrics = createLyricsUi({
      doc: this.doc,
      win: this.win,
      service,
      getTrack: () => this.track,
    });
    this.lyricsPrefetcher = createLyricsPrefetcher({
      doc: this.doc,
      win: this.win,
      service,
    });
  }

  _destroyLyrics() {
    this.lyricsPrefetcher?.destroy();
    this.lyricsPrefetcher = null;
    this.lyrics?.destroy();
    this.lyrics = null;
  }

  /**
   * The floating D tab sits at the vertical middle of the window (over the sidebar). Only when
   * its default position would cover the visible content of the sidebar launcher (icon/text,
   * i.e. the row without its 12 px top/bottom padding) is the tab nudged up — or down, if
   * there is no room above — so it never hides the button.
   */
  _syncTriggerPosition() {
    const host = this.hostElement;
    if (!host) return;
    const launcher = this.doc.querySelector(`[${LAUNCHER_ATTR}]`);
    const viewportH = Number(this.win?.innerHeight) || 0;
    if (!launcher || !viewportH || typeof launcher.getBoundingClientRect !== 'function') {
      host.style.removeProperty('--u-trigger-top');
      return;
    }
    const rect = launcher.getBoundingClientRect();
    if (!rect || !rect.height) {
      host.style.removeProperty('--u-trigger-top');
      return;
    }
    const triggerH = 54;
    const gap = 8;
    const rowPadding = 12;
    const defaultTop = viewportH / 2 - triggerH / 2;
    const defaultBottom = defaultTop + triggerH;
    const contentTop = rect.top + rowPadding;
    const contentBottom = rect.bottom - rowPadding;
    const coversContent = defaultTop < contentBottom && defaultBottom > contentTop;
    if (!coversContent) {
      host.style.removeProperty('--u-trigger-top');
      return;
    }
    let center = rect.top - gap - triggerH / 2;
    if (center - triggerH / 2 < 8) center = rect.bottom + gap + triggerH / 2;
    host.style.setProperty('--u-trigger-top', `${Math.round(center)}px`);
  }

  _destroyLauncher() {
    this.launcher?.destroy();
    this.launcher = null;
    this.hostElement?.style.removeProperty('--u-trigger-top');
    this.doc.getElementById(LAUNCHER_STYLE_ID)?.remove();
    this.doc.querySelector(`[${LAUNCHER_ATTR}]`)?.remove();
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
    const blurredUrl = (eff && !eff.isVideo && this.effectiveBlurKey === eff.key && bg.blur > 0) ? this.effectiveBlurUrl : null;
    const prefersLight = Boolean(this.win?.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    const gradientActive = typeof bg.gradient === 'string' && Boolean(findGradient(bg.gradient));
    const effectiveVideo = Boolean(eff?.isVideo && !gradientActive);
    const css = effectiveVideo
      ? videoBackgroundCss({ background: bg, themeColors: resolveThemeColors(this.settings.theme), prefersLight })
      : backgroundCss({
        background: eff ? { ...bg, meta: eff.meta } : { ...bg, meta: null },
        imageUrl: eff?.url ?? null,
        blurredUrl,
        themeColors: resolveThemeColors(this.settings.theme),
        prefersLight,
      });
    const appBg = Boolean(css && bg.showInApp);
    this.doc.documentElement.classList.toggle('ymc-app-bg', appBg);
    this._videoState = { eff: effectiveVideo ? eff : null, bg, cssActive: Boolean(css) };
    this._syncBackgroundVideo(this._videoState.eff, bg, Boolean(css));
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

  _syncVideoFromState() {
    const state = this._videoState;
    if (!state) return;
    this._syncBackgroundVideo(state.eff, state.bg, state.cssActive);
  }

  _makeBackgroundVideo() {
    const video = this.doc.createElement('video');
    video.setAttribute('data-ymc-bg-video', '');
    video.setAttribute('muted', '');
    video.setAttribute('loop', '');
    video.setAttribute('autoplay', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('preload', 'auto');
    video.setAttribute('disablepictureinpicture', '');
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    video.addEventListener('loadedmetadata', () => {
      if (!this._destroyed) this._syncVideoFromState();
    });
    return video;
  }

  _playBackgroundVideo(video) {
    try {
      const played = video?.play?.();
      if (played && typeof played.catch === 'function') played.catch(() => {});
    } catch {
      // Autoplay can be rejected in restricted environments; the video simply stays paused.
    }
  }

  _stopBackgroundVideo(video) {
    if (!video) return;
    try { video.pause?.(); } catch { /* ignore */ }
  }

  _isTrackPlaying() {
    const root = this.doc.querySelector?.('[class*="FullscreenPlayerDesktop_root"]');
    if (root) {
      if (root.querySelector?.('button[aria-label="Пауза"]')) return true;
      if (root.querySelector?.('button[aria-label="Воспроизведение"]')) return false;
    }
    const bar = this.doc.querySelector?.('[data-test-id="PLAYERBAR_DESKTOP"], [class*="VibePlayerBar_root"]');
    if (bar) {
      if (bar.querySelector?.('[data-test-id="PAUSE_BUTTON"], button[aria-label="Пауза"]')) return true;
      if (bar.querySelector?.('[data-test-id="PLAY_BUTTON"], button[aria-label="Воспроизведение"]')) return false;
    }
    const state = this.win?.navigator?.mediaSession?.playbackState;
    if (state === 'playing') return true;
    if (state === 'paused') return false;
    return true;
  }

  _readTrackProgress() {
    const input = this.doc.querySelector?.('input[aria-label="Управление таймкодом"]');
    const max = parseFloat(input?.max ?? input?.getAttribute?.('max') ?? '');
    const durationSec = Number.isFinite(max) && max > 0 ? max : null;
    const wrapper = input?.closest?.('[data-test-id="TIMECODE_WRAPPER"]')
      ?? this.doc.querySelector?.('[data-test-id="TIMECODE_WRAPPER"]');
    const percent = parseFloat(wrapper?.style?.getPropertyValue?.('--track-progress') ?? '');
    if (Number.isFinite(percent) && durationSec != null) {
      const positionSec = Math.min(durationSec, Math.max(0, (percent / 100) * durationSec));
      return { positionSec, durationSec };
    }
    const value = parseFloat(input?.value ?? '');
    if (Number.isFinite(value)) return { positionSec: Math.max(0, value), durationSec };
    return { positionSec: null, durationSec };
  }

  _syncBackgroundVideoTime(video, playing, clock) {
    if (!video || !clock || !Number.isFinite(clock.positionSec)) return;
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const trackDuration = clock.durationSec;
    const fullLength = Number.isFinite(trackDuration) && trackDuration > 0
      && duration >= trackDuration - 2;
    if (fullLength) {
      if (video.loop) video.loop = false;
    } else if (!video.loop) {
      video.loop = true;
    }
    const target = fullLength
      ? Math.min(clock.positionSec, Math.max(0, duration - 0.05))
      : clock.positionSec % duration;
    const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    let diff = Math.abs(current - target);
    if (!fullLength) diff = Math.min(diff, Math.abs(diff - duration));
    const tolerance = playing ? 0.9 : 0.05;
    if (diff > tolerance) {
      try { video.currentTime = target; } catch { /* media not ready yet; loadedmetadata retries */ }
    }
  }

  _applyBackgroundVideoPlayback(video, playing, clock = this._readTrackProgress()) {
    if (!video) return;
    if (playing) {
      video.removeAttribute?.('data-ymc-video-paused');
      this._syncBackgroundVideoTime(video, true, clock);
      // If we still need to seek into a not-yet-loaded video, wait for loadedmetadata
      // (which calls back here) instead of flashing from 0 and seeking right after play().
      const waitingForMetadata = Number.isFinite(clock?.positionSec)
        && clock.positionSec > 0.5
        && video.readyState < 1
        && !Number.isFinite(video.duration);
      if (!waitingForMetadata && video.paused) this._playBackgroundVideo(video);
    } else {
      if (video.getAttribute?.('data-ymc-video-paused') !== '') {
        video.setAttribute?.('data-ymc-video-paused', '');
      }
      this._syncBackgroundVideoTime(video, false, clock);
      this._stopBackgroundVideo(video);
    }
  }

  /**
   * Keeps background <video> elements in sync with the effective background:
   * app-wide mode renders the video inside <ymc-backdrop>, player-only mode inside a
   * <ymc-video-backdrop> wrapper that is the first child of the fullscreen player root.
   */
  _syncBackgroundVideo(eff, bg, cssActive) {
    const active = Boolean(cssActive && eff?.isVideo && eff.url);
    const isApp = Boolean(active && bg?.showInApp);
    const isPlayer = Boolean(active && !isApp && (bg?.showInPlayer || bg?.showInApp));
    const url = active ? eff.url : null;
    const fit = ({ cover: 'cover', contain: 'contain', stretch: 'fill' })[bg?.fit] ?? 'cover';
    const playing = this._isTrackPlaying();
    const clock = this._readTrackProgress();

    const backdrop = this.backdrop;
    if (backdrop) {
      let video = backdrop.querySelector('video[data-ymc-bg-video]');
      if (isApp) {
        if (!video) {
          video = this._makeBackgroundVideo();
          backdrop.appendChild(video);
        }
        if (video.getAttribute('src') !== url) {
          video.setAttribute('src', url);
          try { video.load?.(); } catch { /* ignore */ }
        }
        video.style.objectFit = fit;
        this._applyBackgroundVideoPlayback(video, playing, clock);
      } else if (video) {
        this._stopBackgroundVideo(video);
        video.remove();
      }
    }

    const wrappers = [...this.doc.querySelectorAll('ymc-video-backdrop[data-ymc-video-backdrop]')];
    if (isPlayer) {
      const root = this.doc.querySelector('[class*="FullscreenPlayerDesktop_root"]');
      if (root) {
        let wrap = [...root.children].find((child) => child.matches?.('ymc-video-backdrop[data-ymc-video-backdrop]')) ?? null;
        if (!wrap) {
          wrap = this.doc.createElement('ymc-video-backdrop');
          wrap.setAttribute('data-ymc-video-backdrop', '');
          wrap.appendChild(this._makeBackgroundVideo());
          root.insertBefore(wrap, root.firstChild);
        }
        const video = wrap.querySelector('video');
        if (video) {
          if (video.getAttribute('src') !== url) {
            video.setAttribute('src', url);
            try { video.load?.(); } catch { /* ignore */ }
          }
          video.style.objectFit = fit;
          this._applyBackgroundVideoPlayback(video, playing, clock);
        }
        for (const other of wrappers) {
          if (other !== wrap) {
            this._stopBackgroundVideo(other.querySelector('video'));
            other.remove();
          }
        }
        return;
      }
    }
    for (const wrap of wrappers) {
      this._stopBackgroundVideo(wrap.querySelector('video'));
      wrap.remove();
    }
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

    if (this.moveState && this.moveState.phase === 'drag') {
      if (escape) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) this.cancelMove();
        return;
      }
      if (event.key === 'Enter' || event.code === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) this.commitMove();
        return;
      }
      const step = event.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;
      if (event.key === 'ArrowLeft' || event.code === 'ArrowLeft') dx = -step;
      else if (event.key === 'ArrowRight' || event.code === 'ArrowRight') dx = step;
      else if (event.key === 'ArrowUp' || event.code === 'ArrowUp') dy = -step;
      else if (event.key === 'ArrowDown' || event.code === 'ArrowDown') dy = step;
      if (dx || dy) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this._nudgeMove(dx, dy);
      }
      return;
    }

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
