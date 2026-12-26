import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UI_THEMES,
  UI_DESIGNS,
  UI_SHAPES,
  UI_DENSITIES,
  buildUiAppearance,
  uiThemePreview,
} from '../../src/plugin/ui-theme.js';

test('UI_THEMES exposes the five Соберёмся themes, dark, and auto; designs/shapes/densities are complete', () => {
  assert.deepEqual(UI_THEMES.map((t) => t.id), [
    'clean-blue', 'tinder-red', 'twinby-soft', 'blue-soft', 'red-bold', 'dark', 'auto',
  ]);
  assert.deepEqual(UI_DESIGNS.map((d) => d.id), ['cards', 'glass', 'minimal']);
  assert.deepEqual(UI_SHAPES.map((s) => s.id), ['soft', 'round', 'sharp']);
  assert.deepEqual(UI_DENSITIES.map((d) => d.id), ['comfort', 'compact']);
  assert.ok(UI_THEMES.every((t) => t.name && t.preview && t.preview.background && t.preview.accent));
});

test('every Соберёмся theme maps its canvas, surface, accent and ink tokens', () => {
  const cases = [
    ['clean-blue', '#f7f8fa', '#ffffff', '#2563eb', '#101114'],
    ['tinder-red', '#fafafa', '#ffffff', '#e0243a', '#0f0f10'],
    ['twinby-soft', '#f6f5fd', '#ffffff', '#5b4be0', '#15132b'],
    ['blue-soft', '#f4f6ff', '#ffffff', '#2563eb', '#0f1222'],
    ['red-bold', '#fff8f4', '#ffffff', '#d7263d', '#1b1110'],
    ['dark', '#0f1117', '#171a23', '#5b8cff', '#f4f6fb'],
  ];
  for (const [id, bg, surface, accent, ink] of cases) {
    const { vars } = buildUiAppearance({ theme: id });
    assert.equal(vars['--u-bg'], bg, `${id} bg`);
    assert.equal(vars['--u-surface'], surface, `${id} surface`);
    assert.equal(vars['--u-accent'], accent, `${id} accent`);
    assert.equal(vars['--u-ink'], ink, `${id} ink`);
  }
  assert.ok(buildUiAppearance({ theme: 'twinby-soft' }).vars['--u-bg-image'].includes('radial-gradient'));
  assert.ok(buildUiAppearance({ theme: 'blue-soft' }).vars['--u-bg-image'].includes('radial-gradient'));
  assert.ok(buildUiAppearance({ theme: 'red-bold' }).vars['--u-bg-image'].includes('radial-gradient'));
  assert.ok(buildUiAppearance({ theme: 'dark' }).vars['--u-bg-image'].includes('radial-gradient'));
});

test('auto mirrors the selected Yandex Music theme and falls back to the app palette for original', () => {
  const wine = buildUiAppearance(
    { theme: 'auto' },
    { accent: '#ff6b7a', background: '#170a0d', panel: '#271116', text: '#fbeaec' },
  );
  assert.equal(wine.vars['--u-bg'], '#170a0d');
  assert.equal(wine.vars['--u-surface'], '#271116');
  assert.equal(wine.vars['--u-accent'], '#ff6b7a');
  assert.equal(wine.vars['--u-ink'], '#fbeaec');
  assert.equal(wine.vars['--u-accent-ink'], '#ffffff');

  const originalDark = buildUiAppearance({ theme: 'auto' }, null, false);
  assert.equal(originalDark.vars['--u-bg'], '#0b0b0d');
  assert.equal(originalDark.vars['--u-surface'], '#151518');
  assert.equal(originalDark.vars['--u-accent'], '#ffdd2d');
  assert.equal(originalDark.vars['--u-ink'], '#f4f4f5');
  assert.equal(originalDark.vars['--u-accent-ink'], '#111111');

  const originalLight = buildUiAppearance({ theme: 'auto' }, null, true);
  assert.equal(originalLight.vars['--u-bg'], '#f5f5f5');
  assert.equal(originalLight.vars['--u-surface'], '#ffffff');
  assert.equal(originalLight.vars['--u-accent'], '#ffdd2d');
  assert.equal(originalLight.vars['--u-ink'], '#1a1a1a');
});

test('a custom accent recolours the panel and recalculates soft/ink tokens', () => {
  const base = buildUiAppearance({ theme: 'clean-blue' });
  const custom = buildUiAppearance({ theme: 'clean-blue', accent: '#00ff88' });
  assert.equal(custom.vars['--u-accent'], '#00ff88');
  assert.equal(custom.vars['--u-accent-ink'], '#000000');
  assert.notEqual(custom.vars['--u-accent-soft'], base.vars['--u-accent-soft']);
  assert.notEqual(custom.vars['--u-accent-soft-ink'], base.vars['--u-accent-soft-ink']);
  assert.notEqual(custom.vars['--u-accent-hover'], base.vars['--u-accent-hover']);

  const dark = buildUiAppearance({ theme: 'dark', accent: '#ffdd2d' });
  assert.equal(dark.vars['--u-accent'], '#ffdd2d');
  assert.equal(dark.vars['--u-accent-ink'], '#000000');

  const invalid = buildUiAppearance({ theme: 'clean-blue', accent: 'oops' });
  assert.equal(invalid.vars['--u-accent'], '#2563eb');
});

test('design presets switch between cards, glass and minimal', () => {
  const cards = buildUiAppearance({ theme: 'clean-blue', design: 'cards' });
  assert.equal(cards.vars['--u-bg'], '#f7f8fa');
  assert.equal(cards.vars['--u-backdrop'], 'none');
  assert.equal(cards.vars['--u-glow-opacity'], '0.13');
  assert.match(cards.vars['--u-shadow-card'], /px/);
  assert.match(cards.vars['--u-accent-shadow'], /px/);

  const glass = buildUiAppearance({ theme: 'clean-blue', design: 'glass' });
  assert.ok(glass.vars['--u-bg'].startsWith('rgba('));
  assert.ok(glass.vars['--u-surface'].startsWith('rgba('));
  assert.match(glass.vars['--u-backdrop'], /blur/);
  assert.match(glass.vars['--u-accent-shadow-lg'], /px/);
  assert.ok(glass.vars['--u-hero-bg'].includes('rgba('));

  const minimal = buildUiAppearance({ theme: 'clean-blue', design: 'minimal' });
  assert.equal(minimal.vars['--u-shadow-card'], 'none');
  assert.equal(minimal.vars['--u-shadow-soft'], 'none');
  assert.equal(minimal.vars['--u-accent-shadow'], 'none');
  assert.equal(minimal.vars['--u-accent-shadow-lg'], 'none');
  assert.equal(minimal.vars['--u-glow-opacity'], '0');
  assert.equal(minimal.vars['--u-backdrop'], 'none');
  assert.notEqual(minimal.vars['--u-shadow-panel'], 'none');
});

test('shape and density change radii and spacing variables', () => {
  const soft = buildUiAppearance({ shape: 'soft', density: 'comfort' }).vars;
  assert.equal(soft['--u-radius-panel'], '28px');
  assert.equal(soft['--u-radius-card'], '24px');
  assert.equal(soft['--u-radius-tile'], '20px');
  assert.equal(soft['--u-radius-control'], '16px');
  assert.equal(soft['--u-radius-small'], '14px');
  assert.equal(soft['--u-px'], '18px');
  assert.equal(soft['--u-py'], '16px');
  assert.equal(soft['--u-py-bottom'], '22px');
  assert.equal(soft['--u-section-gap'], '20px');

  const round = buildUiAppearance({ shape: 'round' }).vars;
  assert.equal(round['--u-radius-panel'], '34px');
  assert.equal(round['--u-radius-card'], '30px');
  assert.equal(round['--u-radius-tile'], '26px');
  assert.equal(round['--u-radius-control'], '22px');
  assert.equal(round['--u-radius-small'], '18px');

  const sharp = buildUiAppearance({ shape: 'sharp' }).vars;
  assert.equal(sharp['--u-radius-panel'], '18px');
  assert.equal(sharp['--u-radius-card'], '14px');
  assert.equal(sharp['--u-radius-tile'], '12px');
  assert.equal(sharp['--u-radius-control'], '10px');
  assert.equal(sharp['--u-radius-small'], '8px');

  const compact = buildUiAppearance({ density: 'compact' }).vars;
  assert.equal(compact['--u-px'], '14px');
  assert.equal(compact['--u-py'], '12px');
  assert.equal(compact['--u-py-bottom'], '16px');
  assert.equal(compact['--u-section-gap'], '14px');
  assert.equal(compact['--u-head-y'], '11px');
  assert.equal(compact['--u-tabs-top'], '10px');
});

test('invalid appearance values silently fall back to clean-blue, cards, soft and comfort', () => {
  const { vars } = buildUiAppearance({ theme: 'neon', design: 'x', shape: 'y', density: 'z' });
  assert.equal(vars['--u-accent'], '#2563eb');
  assert.equal(vars['--u-bg'], '#f7f8fa');
  assert.equal(vars['--u-backdrop'], 'none');
  assert.equal(vars['--u-radius-card'], '24px');
  assert.equal(vars['--u-px'], '18px');
});

test('uiThemePreview returns palette colors for preset cards and auto', () => {
  assert.deepEqual(uiThemePreview('tinder-red'), {
    background: '#fafafa', panel: '#ffffff', accent: '#e0243a', text: '#0f0f10',
  });
  assert.deepEqual(
    uiThemePreview('auto', { accent: '#7aa2ff', background: '#0a0f1f', panel: '#131c33', text: '#e8eeff' }),
    { background: '#0a0f1f', panel: '#131c33', accent: '#7aa2ff', text: '#e8eeff' },
  );
  assert.deepEqual(uiThemePreview('auto', null, false), {
    background: '#0b0b0d', panel: '#151518', accent: '#ffdd2d', text: '#f4f4f5',
  });
});
