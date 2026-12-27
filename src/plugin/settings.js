import { PRESETS, DEFAULT_CUSTOM_COLORS, findPreset, normalizeHex } from './theme.js';
import { UI_THEME_IDS, UI_DESIGN_IDS, UI_SHAPE_IDS, UI_DENSITY_IDS } from './ui-theme.js';
import {
  MAX_SURFACES,
  MAX_MOVE_ENTRIES,
  SURFACE_FITS,
  MAX_SURFACE_BLUR,
  MAX_SURFACE_RADIUS,
} from './surfaces.js';
import {
  PATTERN_IDS,
  MIN_PATTERN_SIZE,
  MAX_PATTERN_SIZE,
  MAX_GRAIN,
  DEFAULT_PATTERN_SIZE,
  DEFAULT_PATTERN_OPACITY,
  findGradient,
} from './patterns.js';

export const SETTINGS_KEY = 'ymc.settings.v1';
export const HOST_COMMAND_KEY = 'ymc.hostCommand.v1';
export const HOST_REPLY_KEY = 'ymc.hostReply.v1';
export const SETTINGS_VERSION = 1;
export const MAX_HIDE_ENTRIES = 200;
export const MAX_TRACK_BACKGROUNDS = 200;

const ALLOWED_META_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
]);
const MAX_META_BYTES = 30 * 1024 * 1024;
const FITS = new Set(['cover', 'contain', 'stretch']);

export function createDefaultSettings() {
  return {
    version: SETTINGS_VERSION,
    theme: {
      mode: 'original',
      presetId: PRESETS[0].id,
      custom: { ...DEFAULT_CUSTOM_COLORS },
    },
    background: {
      source: 'cover',
      showInPlayer: true,
      showInApp: false,
      fit: 'cover',
      dim: 0.35,
      blur: 0,
      meta: null,
      tracks: [],
      surfaces: [],
      gradient: null,
      pattern: 'none',
      patternColor: '#ffffff',
      patternSize: DEFAULT_PATTERN_SIZE,
      patternOpacity: DEFAULT_PATTERN_OPACITY,
      grain: 0,
      animatedGradient: true,
    },
    hide: { entries: [] },
    move: { entries: [] },
    general: { autostart: true },
    ui: {
      showTrigger: true,
      theme: 'clean-blue',
      design: 'cards',
      shape: 'soft',
      density: 'comfort',
      accent: null,
    },
  };
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeBool(value, fallback) {
  if (typeof value === 'boolean') return value;
  if (value === 0 || value === 1) return value === 1;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function isSafeSelector(value) {
  if (typeof value !== 'string') return false;
  const s = value.trim();
  if (s.length < 1 || s.length > 1500) return false;
  if (/[{}<]/.test(s)) return false;
  if (s.toLowerCase().includes('</style')) return false;
  return true;
}

function newId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    // ignore
  }
  return `ymc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeMeta(meta) {
  if (!isObject(meta)) return null;
  const { name, type, size, width, height } = meta;
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > 260) return null;
  if (!ALLOWED_META_TYPES.has(type)) return null;
  if (!Number.isFinite(size) || size <= 0 || size > MAX_META_BYTES) return null;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  if (width > 100000 || height > 100000) return null;
  return { name: name.trim(), type, size, width: Math.round(width), height: Math.round(height) };
}

function normalizeTrackBackgrounds(rawTracks) {
  if (!Array.isArray(rawTracks)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of rawTracks) {
    if (out.length >= MAX_TRACK_BACKGROUNDS) break;
    if (!isObject(entry) || typeof entry.key !== 'string') continue;
    const key = entry.key.trim();
    if (key.length < 1 || key.length > 1200 || seen.has(key)) continue;
    seen.add(key);
    const text = (value, fallback = '') => (typeof value === 'string' ? value.trim().slice(0, 200) : fallback);
    const cover = typeof entry.cover === 'string' && /^https?:\/\//i.test(entry.cover.trim())
      ? entry.cover.trim().slice(0, 600)
      : '';
    const updatedAt = Number.isFinite(entry.updatedAt) && entry.updatedAt > 0 ? Math.round(entry.updatedAt) : Date.now();
    out.push({
      key,
      title: text(entry.title, 'Трек') || 'Трек',
      artist: text(entry.artist),
      album: text(entry.album),
      cover,
      updatedAt,
    });
  }
  return out;
}

function normalizeSurfaces(rawSurfaces) {
  if (!Array.isArray(rawSurfaces)) return [];
  const out = [];
  const seenSelectors = new Set();
  const seenIds = new Set();
  for (const entry of rawSurfaces) {
    if (out.length >= MAX_SURFACES) break;
    if (!isObject(entry) || !isSafeSelector(entry.selector)) continue;
    const selector = entry.selector.trim();
    if (seenSelectors.has(selector)) continue;
    seenSelectors.add(selector);
    let id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 80) : newId();
    if (seenIds.has(id)) {
      id = newId();
      if (seenIds.has(id)) continue;
    }
    seenIds.add(id);
    const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, 80) : 'Фон';
    const updatedAt = Number.isFinite(entry.updatedAt) && entry.updatedAt > 0 ? Math.round(entry.updatedAt) : Date.now();
    out.push({
      id,
      name,
      selector,
      fit: typeof entry.fit === 'string' && SURFACE_FITS.includes(entry.fit) ? entry.fit : 'cover',
      color: normalizeHex(entry.color) ?? '#000000',
      strength: Number.isFinite(entry.strength) ? clamp(entry.strength, 0, 1) : 0.35,
      blur: Number.isFinite(entry.blur) ? Math.round(clamp(entry.blur, 0, MAX_SURFACE_BLUR)) : 0,
      radius: Number.isFinite(entry.radius) ? Math.round(clamp(entry.radius, 0, MAX_SURFACE_RADIUS)) : 0,
      gradient: typeof entry.gradient === 'string' && findGradient(entry.gradient) ? entry.gradient : null,
      pattern: PATTERN_IDS.includes(entry.pattern) ? entry.pattern : 'none',
      patternColor: normalizeHex(entry.patternColor) ?? '#ffffff',
      patternSize: Number.isFinite(entry.patternSize)
        ? Math.round(clamp(entry.patternSize, MIN_PATTERN_SIZE, MAX_PATTERN_SIZE))
        : DEFAULT_PATTERN_SIZE,
      patternOpacity: Number.isFinite(entry.patternOpacity) ? clamp(entry.patternOpacity, 0, 1) : DEFAULT_PATTERN_OPACITY,
      grain: Number.isFinite(entry.grain) ? clamp(entry.grain, 0, MAX_GRAIN) : 0,
      animatedGradient: entry.animatedGradient !== false,
      enabled: entry.enabled !== false,
      meta: normalizeMeta(entry.meta),
      updatedAt,
    });
  }
  return out;
}

function normalizeMoveEntries(rawEntries) {
  if (!Array.isArray(rawEntries)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of rawEntries) {
    if (out.length >= MAX_MOVE_ENTRIES) break;
    if (!isObject(entry) || !isSafeSelector(entry.selector)) continue;
    const selector = entry.selector.trim();
    if (seen.has(selector)) continue;
    seen.add(selector);
    const label = typeof entry.label === 'string' && entry.label.trim()
      ? entry.label.trim().slice(0, 80)
      : 'Элемент';
    const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 80) : newId();
    const dx = Number.isFinite(entry.dx) ? Math.round(clamp(entry.dx, -3000, 3000)) : 0;
    const dy = Number.isFinite(entry.dy) ? Math.round(clamp(entry.dy, -3000, 3000)) : 0;
    const createdAt = Number.isFinite(entry.createdAt) && entry.createdAt > 0 ? Math.round(entry.createdAt) : Date.now();
    out.push({ id, label, selector, dx, dy, enabled: entry.enabled !== false, createdAt });
  }
  return out;
}

function normalizeEntries(rawEntries) {
  if (!Array.isArray(rawEntries)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of rawEntries) {
    if (out.length >= MAX_HIDE_ENTRIES) break;
    if (!isObject(entry) || !isSafeSelector(entry.selector)) continue;
    const selector = entry.selector.trim();
    if (seen.has(selector)) continue;
    seen.add(selector);
    const label = typeof entry.label === 'string' && entry.label.trim()
      ? entry.label.trim().slice(0, 80)
      : 'Элемент';
    const id = typeof entry.id === 'string' && entry.id.trim()
      ? entry.id.trim().slice(0, 80)
      : newId();
    const enabled = entry.enabled !== false;
    const createdAt = Number.isFinite(entry.createdAt) && entry.createdAt > 0
      ? Math.round(entry.createdAt)
      : Date.now();
    out.push({ id, label, selector, enabled, createdAt });
  }
  return out;
}

export function normalizeSettings(raw) {
  const defaults = createDefaultSettings();
  if (!isObject(raw)) return defaults;

  // Theme
  const rawTheme = isObject(raw.theme) ? raw.theme : {};
  const theme = defaults.theme;
  if (['original', 'preset', 'custom'].includes(rawTheme.mode)) theme.mode = rawTheme.mode;
  theme.presetId = findPreset(rawTheme.presetId) ? rawTheme.presetId : defaults.theme.presetId;
  const rawCustom = isObject(rawTheme.custom) ? rawTheme.custom : {};
  theme.custom = {
    accent: normalizeHex(rawCustom.accent) ?? defaults.theme.custom.accent,
    background: normalizeHex(rawCustom.background) ?? defaults.theme.custom.background,
    panel: normalizeHex(rawCustom.panel) ?? defaults.theme.custom.panel,
    text: normalizeHex(rawCustom.text) ?? defaults.theme.custom.text,
  };

  // Background options
  const rawBg = isObject(raw.background) ? raw.background : {};
  const bg = defaults.background;
  bg.showInPlayer = normalizeBool(rawBg.showInPlayer, bg.showInPlayer);
  bg.showInApp = normalizeBool(rawBg.showInApp, bg.showInApp);
  if (typeof rawBg.fit === 'string' && FITS.has(rawBg.fit)) bg.fit = rawBg.fit;
  if (Number.isFinite(rawBg.dim)) bg.dim = clamp(rawBg.dim, 0, 0.8);
  if (Number.isFinite(rawBg.blur)) bg.blur = Math.round(clamp(rawBg.blur, 0, 20));
  bg.meta = normalizeMeta(rawBg.meta);
  if (rawBg.source === 'cover' || rawBg.source === 'custom') bg.source = rawBg.source;
  else if (bg.meta) bg.source = 'custom';
  bg.tracks = normalizeTrackBackgrounds(rawBg.tracks);
  bg.surfaces = normalizeSurfaces(rawBg.surfaces);
  bg.gradient = typeof rawBg.gradient === 'string' && findGradient(rawBg.gradient) ? rawBg.gradient : null;
  bg.pattern = PATTERN_IDS.includes(rawBg.pattern) ? rawBg.pattern : 'none';
  bg.patternColor = normalizeHex(rawBg.patternColor) ?? '#ffffff';
  bg.patternSize = Number.isFinite(rawBg.patternSize)
    ? Math.round(clamp(rawBg.patternSize, MIN_PATTERN_SIZE, MAX_PATTERN_SIZE))
    : DEFAULT_PATTERN_SIZE;
  bg.patternOpacity = Number.isFinite(rawBg.patternOpacity) ? clamp(rawBg.patternOpacity, 0, 1) : DEFAULT_PATTERN_OPACITY;
  bg.grain = Number.isFinite(rawBg.grain) ? clamp(rawBg.grain, 0, MAX_GRAIN) : 0;
  bg.animatedGradient = rawBg.animatedGradient !== false;

  // Hidden elements
  const rawHide = isObject(raw.hide) ? raw.hide : {};
  defaults.hide.entries = normalizeEntries(rawHide.entries);

  // Moved elements
  const rawMove = isObject(raw.move) ? raw.move : {};
  defaults.move.entries = normalizeMoveEntries(rawMove.entries);

  // General launch behavior
  const rawGeneral = isObject(raw.general) ? raw.general : {};
  defaults.general.autostart = normalizeBool(rawGeneral.autostart, defaults.general.autostart);

  // UI appearance (customizer panel itself, independent from the Yandex Music theme)
  const rawUi = isObject(raw.ui) ? raw.ui : {};
  const ui = defaults.ui;
  ui.showTrigger = normalizeBool(rawUi.showTrigger, ui.showTrigger);
  if (UI_THEME_IDS.includes(rawUi.theme)) ui.theme = rawUi.theme;
  if (UI_DESIGN_IDS.includes(rawUi.design)) ui.design = rawUi.design;
  if (UI_SHAPE_IDS.includes(rawUi.shape)) ui.shape = rawUi.shape;
  if (UI_DENSITY_IDS.includes(rawUi.density)) ui.density = rawUi.density;
  ui.accent = normalizeHex(rawUi.accent);

  defaults.theme = theme;
  defaults.background = bg;
  return defaults;
}

export function loadSettings(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    if (!raw) return createDefaultSettings();
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}
