import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SETTINGS_KEY,
  createDefaultSettings,
  normalizeSettings,
  loadSettings,
  saveSettings,
} from '../../src/plugin/settings.js';

test('defaults match the agreed shape', () => {
  const d = createDefaultSettings();
  assert.equal(d.version, 1);
  assert.equal(d.theme.mode, 'original');
  assert.equal(d.theme.presetId, 'graphite');
  assert.deepEqual(d.theme.custom, {
    accent: '#f5c518',
    background: '#0b0c0e',
    panel: '#16181c',
    text: '#f2f3f5',
  });
  assert.deepEqual(d.background, {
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
    patternSize: 28,
    patternOpacity: 0.22,
    grain: 0,
    animatedGradient: true,
  });
  assert.deepEqual(d.hide, { entries: [] });
  assert.deepEqual(d.move, { entries: [] });
  assert.deepEqual(d.general, { autostart: true });
  assert.deepEqual(d.ui, {
    showTrigger: true,
    theme: 'clean-blue',
    design: 'cards',
    shape: 'soft',
    density: 'comfort',
    accent: null,
  });
});

test('normalizeSettings validates the customizer appearance fields', () => {
  const good = normalizeSettings({
    ui: { showTrigger: true, theme: 'tinder-red', design: 'glass', shape: 'sharp', density: 'compact', accent: '#ABC' },
  });
  assert.deepEqual(good.ui, {
    showTrigger: true,
    theme: 'tinder-red',
    design: 'glass',
    shape: 'sharp',
    density: 'compact',
    accent: '#aabbcc',
  });

  const bad = normalizeSettings({ ui: { theme: 'neon', design: 'x', shape: 'y', density: 'z', accent: 'oops' } });
  assert.deepEqual(bad.ui, {
    showTrigger: true,
    theme: 'clean-blue',
    design: 'cards',
    shape: 'soft',
    density: 'comfort',
    accent: null,
  });
});

test('normalizeSettings repairs invalid input and clamps numbers', () => {
  const d = normalizeSettings(null);
  assert.deepEqual(d, createDefaultSettings());

  const n = normalizeSettings({
    version: 99,
    theme: { mode: 'weird', presetId: 'nope', custom: { accent: 'zzz', background: '#123', panel: null, text: '#fff' } },
    background: { showInApp: 1, showInPlayer: 0, fit: 'weird', dim: 5, blur: 99, meta: 'bad' },
    ui: { showTrigger: 0 },
  });
  assert.equal(n.version, 1);
  assert.equal(n.theme.mode, 'original');
  assert.equal(n.theme.presetId, 'graphite');
  assert.deepEqual(n.theme.custom, {
    accent: '#f5c518',
    background: '#112233',
    panel: '#16181c',
    text: '#ffffff',
  });
  assert.equal(n.background.showInApp, true);
  assert.equal(n.background.showInPlayer, false);
  assert.equal(n.background.fit, 'cover');
  assert.equal(n.background.dim, 0.8);
  assert.equal(n.background.blur, 20);
  assert.equal(n.background.meta, null);
  assert.equal(n.ui.showTrigger, false);
});

test('background meta is kept only when complete and valid', () => {
  const meta = { name: 'wall.png', type: 'image/png', size: 1024, width: 1920, height: 1080 };
  assert.deepEqual(normalizeSettings({ background: { meta } }).background.meta, meta);
  const badType = normalizeSettings({ background: { meta: { ...meta, type: 'image/svg+xml' } } });
  assert.equal(badType.background.meta, null);
  const huge = normalizeSettings({ background: { meta: { ...meta, size: 31 * 1024 * 1024 } } });
  assert.equal(huge.background.meta, null);
  const zero = normalizeSettings({ background: { meta: { ...meta, width: 0 } } });
  assert.equal(zero.background.meta, null);
});

test('background source validates, defaults to cover per track, and migrates old settings with a global image', () => {
  const meta = { name: 'wall.png', type: 'image/png', size: 1024, width: 1920, height: 1080 };
  assert.equal(normalizeSettings({}).background.source, 'cover');
  assert.equal(normalizeSettings({ background: { source: 'custom' } }).background.source, 'custom');
  assert.equal(normalizeSettings({ background: { source: 'weird' } }).background.source, 'cover');
  // Old saved settings without `source` but with a global image keep using that image.
  assert.equal(normalizeSettings({ background: { meta } }).background.source, 'custom');
  assert.equal(normalizeSettings({ background: { source: 'cover', meta } }).background.source, 'cover');
});

test('general.autostart defaults to on and accepts only booleans', () => {
  assert.equal(normalizeSettings({}).general.autostart, true);
  assert.equal(normalizeSettings({ general: { autostart: false } }).general.autostart, false);
  assert.equal(normalizeSettings({ general: { autostart: 'no' } }).general.autostart, true);
  assert.equal(normalizeSettings({ general: 'bad' }).general.autostart, true);
});

test('decor fields are validated and clamped for app background and surfaces', () => {
  const n = normalizeSettings({
    background: {
      gradient: 'sunset',
      pattern: 'stars',
      patternColor: '#ABC',
      patternSize: 500,
      patternOpacity: 9,
      grain: 9,
      animatedGradient: true,
    },
    background2: {},
  });
  assert.equal(n.background.gradient, 'sunset');
  assert.equal(n.background.pattern, 'stars');
  assert.equal(n.background.patternColor, '#aabbcc');
  assert.equal(n.background.patternSize, 96);
  assert.equal(n.background.patternOpacity, 1);
  assert.equal(n.background.grain, 0.5);
  assert.equal(n.background.animatedGradient, true);

  const bad = normalizeSettings({
    background: { gradient: 'nope', pattern: 'snake', patternColor: 'zzz', patternSize: -5, patternOpacity: -1, grain: -2, animatedGradient: 'yes' },
    backgroundGradient: 'aurora',
  });
  assert.equal(bad.background.gradient, null);
  assert.equal(bad.background.pattern, 'none');
  assert.equal(bad.background.patternColor, '#ffffff');
  assert.equal(bad.background.patternSize, 8);
  assert.equal(bad.background.patternOpacity, 0);
  assert.equal(bad.background.grain, 0);
  assert.equal(bad.background.animatedGradient, true, 'animation is on unless explicitly disabled');
  assert.equal(normalizeSettings({ background: { animatedGradient: false } }).background.animatedGradient, false);

  const surfaces = normalizeSettings({
    background: {
      surfaces: [
        { id: 's', selector: 'main', gradient: 'ocean', pattern: 'grid', patternColor: '#fff', patternSize: 40, patternOpacity: 0.5, grain: 0.2, animatedGradient: true },
        { id: 's2', selector: 'aside', gradient: 'bad', pattern: 'bad', patternSize: 'x', patternOpacity: 'x', grain: 'x', animatedGradient: false },
        { id: 's3', selector: 'section' },
      ],
    },
  }).background.surfaces;
  assert.equal(surfaces[0].gradient, 'ocean');
  assert.equal(surfaces[0].pattern, 'grid');
  assert.equal(surfaces[0].patternColor, '#ffffff');
  assert.equal(surfaces[0].patternSize, 40);
  assert.equal(surfaces[0].patternOpacity, 0.5);
  assert.equal(surfaces[0].grain, 0.2);
  assert.equal(surfaces[0].animatedGradient, true);
  assert.equal(surfaces[1].gradient, null);
  assert.equal(surfaces[1].pattern, 'none');
  assert.equal(surfaces[1].patternColor, '#ffffff');
  assert.equal(surfaces[1].patternSize, 28);
  assert.equal(surfaces[1].patternOpacity, 0.22);
  assert.equal(surfaces[1].grain, 0);
  assert.equal(surfaces[1].animatedGradient, false, 'explicit false is kept');
  assert.equal(surfaces[2].animatedGradient, true, 'missing flag defaults to animated');
});

test('per-track background metadata is sanitized, deduplicated and capped at 200', () => {
  const raw = [];
  for (let i = 0; i < 230; i += 1) {
    raw.push({ key: `k${i}`, title: `Track ${i}`, artist: 'Artist', album: 'Album', cover: 'https://img/1', updatedAt: 1000 + i });
  }
  raw.unshift(
    { key: ' k1 ', title: '  Track 1  ', artist: ' A ', album: ' B ', cover: 'https://img/1', updatedAt: 5000 },
    { key: '', title: 'no key' },
    { key: 'x'.repeat(1300), title: 'too long key' },
    { title: 'missing key' },
  );
  const tracks = normalizeSettings({ background: { tracks: raw } }).background.tracks;
  assert.equal(tracks.length, 200);
  assert.equal(tracks[0].key, 'k1');
  assert.equal(tracks[0].title, 'Track 1');
  assert.equal(tracks[0].artist, 'A');
  assert.equal(tracks[0].album, 'B');
  assert.equal(tracks[0].updatedAt, 5000);
  assert.equal(tracks.filter((t) => t.key === 'k1').length, 1);
  assert.ok(tracks.every((t) => t.key.length <= 1200 && t.title.length <= 200));
  assert.ok(!tracks.some((t) => t.title === 'too long key' || t.title === 'no key' || t.title === 'missing key'));
});

test('hide entries are sanitized, deduplicated and capped at 200', () => {
  const raw = [
    { id: 'a', label: '  Кнопка  ', selector: 'button[aria-label="x"]', enabled: true, createdAt: 5 },
    { id: 'b', label: 'dup', selector: 'button[aria-label="x"]', enabled: true },
    { id: '', label: '', selector: 'a[href="#ok"]' },
    { id: 'bad', label: 'bad', selector: 'button{display:none}' },
    { id: 'bad2', label: 'bad', selector: 'a<script>' },
  ];
  for (let i = 0; i < 250; i += 1) raw.push({ id: `e${i}`, label: `el ${i}`, selector: `button[data-i="${i}"]` });
  const entries = normalizeSettings({ hide: { entries: raw } }).hide.entries;
  assert.equal(entries.length, 200);
  assert.equal(entries[0].selector, 'button[aria-label="x"]');
  assert.equal(entries[0].label, 'Кнопка');
  assert.equal(entries[0].createdAt, 5);
  assert.equal(entries.filter((e) => e.selector === 'button[aria-label="x"]').length, 1);
  assert.ok(entries.filter((e) => e.selector.includes('<')).length === 0);
  assert.ok(entries.some((e) => e.selector === 'a[href="#ok"]' && e.label === 'Элемент'));
  assert.ok(entries[1].id.length > 0);
  assert.ok(entries[1].label.length <= 80);
  assert.equal(entries[1].enabled, true);
  assert.equal(typeof entries.find((e) => e.selector === 'a[href="#ok"]').createdAt, 'number');
  assert.equal(normalizeSettings({ hide: { entries: [{ id: 'x', label: 'x', selector: 'a', enabled: false }] } }).hide.entries[0].enabled, false);
});

test('loadSettings survives bad storage and saveSettings reports failures', () => {
  const good = { getItem: () => JSON.stringify({ theme: { mode: 'preset', presetId: 'emerald' } }), setItem: () => {} };
  assert.equal(loadSettings(good).theme.presetId, 'emerald');

  const throwsOnGet = { getItem: () => { throw new Error('denied'); }, setItem: () => {} };
  assert.deepEqual(loadSettings(throwsOnGet), createDefaultSettings());

  const garbage = { getItem: () => '{not json', setItem: () => {} };
  assert.deepEqual(loadSettings(garbage), createDefaultSettings());

  let stored = null;
  const store = { getItem: () => stored?.v ?? null, setItem: (k, v) => { stored = { k, v }; } };
  const s = createDefaultSettings();
  s.theme.mode = 'preset';
  s.theme.presetId = 'wine';
  assert.equal(saveSettings(s, store), true);
  assert.equal(stored.k, SETTINGS_KEY);
  assert.deepEqual(loadSettings(store).theme.presetId, 'wine');

  const throwsOnSet = { getItem: () => null, setItem: () => { throw new Error('full'); } };
  assert.equal(saveSettings(s, throwsOnSet), false);
});
