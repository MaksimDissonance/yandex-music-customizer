import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS,
  normalizeHex,
  hexToRgb,
  mixHex,
  rgba,
  contrastText,
  resolveThemeColors,
  themeCss,
} from '../../src/plugin/theme.js';

test('normalizeHex expands short hex and rejects garbage', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc');
  assert.equal(normalizeHex('7aa2ff'), '#7aa2ff');
  assert.equal(normalizeHex('#12345'), null);
  assert.equal(normalizeHex('nope'), null);
  assert.equal(normalizeHex(null), null);
});

test('color helpers mix and pick contrast text', () => {
  assert.deepEqual(hexToRgb('#0a0f1f'), { r: 10, g: 15, b: 31 });
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(rgba('#0a0f1f', 0.55), 'rgba(10,15,31,0.55)');
  assert.equal(contrastText('#ffee00'), '#000000');
  assert.equal(contrastText('#102040'), '#ffffff');
});

test('resolveThemeColors follows mode and preset table', () => {
  assert.equal(resolveThemeColors({ mode: 'original' }), null);
  assert.deepEqual(resolveThemeColors({ mode: 'preset', presetId: 'midnight' }), {
    accent: '#7aa2ff',
    background: '#0a0f1f',
    panel: '#131c33',
    text: '#e8eeff',
  });
  assert.deepEqual(
    resolveThemeColors({
      mode: 'custom',
      custom: { accent: '#ABC', background: '#000', panel: '#111', text: '#fff' },
    }),
    { accent: '#aabbcc', background: '#000000', panel: '#111111', text: '#ffffff' },
  );
  assert.equal(PRESETS.length, 6);
  assert.ok(PRESETS.every((p) => p.id && p.name && normalizeHex(p.colors.accent)));
});

test('themeCss emits key dark tokens with important flags', () => {
  const colors = resolveThemeColors({ mode: 'preset', presetId: 'midnight' });
  const css = themeCss(colors);
  for (const expected of [
    '--ym-background-color-primary-enabled-basic:#0a0f1f!important',
    '--ym-background-color-primary-enabled-content:#131c33!important',
    '--ym-background-color-primary-enabled-popover:#131c33!important',
    '--ym-controls-color-primary-default-enabled:#7aa2ff!important',
    '--ym-controls-color-primary-on_default-enabled:#000000!important',
    '--ym-controls-color-primary-text-enabled_variant:#e8eeff!important',
    '--ym-controls-color-primary-outline-selected_stroke:#7aa2ff!important',
    '--ym-controls-color-secondary-on_default-enabled:#e8eeff!important',
    'color-scheme:dark',
    'html{background-color:#0a0f1f!important',
  ]) {
    assert.ok(css.includes(expected), `missing in CSS: ${expected}`);
  }
  assert.ok(!css.includes('undefined'));
  // Yandex Music re-declares the same tokens on body.ym-dark-theme / body.ym-light-theme,
  // so overriding only :root would lose to body's own inherited declarations.
  assert.match(css, /:root[^{]*\.ym-dark-theme[^{]*\.ym-light-theme[^{]*\{/);
});

test('light theme switches color-scheme and keeps white ink on its dark accent', () => {
  const colors = resolveThemeColors({ mode: 'preset', presetId: 'light' });
  const css = themeCss(colors);
  assert.ok(css.includes('color-scheme:light'));
  assert.ok(css.includes('--ym-controls-color-primary-on_default-enabled:#ffffff!important'));
  assert.ok(css.includes('--ym-background-color-primary-enabled-basic:#f4f4f8!important'));
});

test('light theme pins the cover-derived player background to its light panel for contrast', () => {
  const lightCss = themeCss(resolveThemeColors({ mode: 'preset', presetId: 'light' }));
  assert.ok(lightCss.includes('*{--player-average-color-background:#ffffff!important;}'));
  const darkCss = themeCss(resolveThemeColors({ mode: 'preset', presetId: 'midnight' }));
  assert.ok(!darkCss.includes('--player-average-color-background'));
});

test('dark accent gets white ink and mixes hover toward white', () => {
  const css = themeCss({ accent: '#102040', background: '#000000', panel: '#101010', text: '#ffffff' });
  assert.ok(css.includes('--ym-controls-color-primary-on_default-enabled:#ffffff!important'));
  // #102040 lightened 14% toward white = 16,32,64 + 0.14*(239,223,191) = 49,63,91
  assert.ok(css.includes('--ym-controls-color-primary-default-hovered:#313f5b!important'));
});
