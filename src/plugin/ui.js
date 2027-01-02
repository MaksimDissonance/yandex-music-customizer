import { SHADOW_CSS } from './ui-styles.js';
import { PRESETS } from './theme.js';
import { UI_THEMES, UI_DESIGNS, UI_SHAPES, UI_DENSITIES } from './ui-theme.js';
import { GRADIENT_PRESETS, PATTERN_PRESETS, patternPreviewStyle } from './patterns.js';

const TAB_DEFS = [
  { id: 'theme', label: 'Тема', icon: 'palette' },
  { id: 'background', label: 'Фон', icon: 'image' },
  { id: 'buttons', label: 'Элементы', icon: 'crosshair' },
  { id: 'view', label: 'Вид', icon: 'layout' },
];

const AUTO_UI_PREVIEW = { background: '#0b0b0d', panel: '#151518', accent: '#ffdd2d', text: '#f4f4f5' };

const COLOR_FIELDS = [
  { key: 'accent', label: 'Акцент' },
  { key: 'background', label: 'Фон' },
  { key: 'panel', label: 'Панели' },
  { key: 'text', label: 'Текст' },
];

const ICON_PATHS = {
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.2" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="7.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.8" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="M12 21a2 2 0 0 0 2-1.9c0-1.3-.9-1.8-.9-2.8 0-.9.8-1.4 1.9-1.4h1a4 4 0 0 0 4-4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  crosshair: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
  eyeOff: '<path d="M4 4l16 16M10.6 6c.5-.1.9-.1 1.4-.1 6.4 0 10 6.1 10 6.1a17 17 0 0 1-3 3.6M6.3 7.8A16.5 16.5 0 0 0 2 12s3.6 6.5 10 6.5c1.8 0 3.4-.5 4.7-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  reset: '<path d="M4 4v5h5M4.6 9a8 8 0 1 1 .4 7.5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.2M12 16.2v.1"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M3 10h18M9 10v10"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10.5l5-3v9l-5-3z"/>',
};

const SURFACE_SWATCHES = [
  ['#2563eb', 'Синий'],
  ['#7c3aed', 'Фиолетовый'],
  ['#db2777', 'Розовый'],
  ['#ea580c', 'Оранжевый'],
  ['#16a34a', 'Зелёный'],
  ['#0f172a', 'Тёмный'],
  ['#ffffff', 'Белый'],
];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function icon(name, size = 16, stroke = 1.8) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] ?? ''}</svg>`;
}

// Mini theme preview in the spirit of the "Соберёмся" theme frames: a tiny Dissonance
// page (mark, two text lines, accent pill) painted with the palette of each preset.
function presetPreview(colors) {
  const bg = esc(colors.background);
  const panel = esc(colors.panel);
  const accent = esc(colors.accent);
  const text = esc(colors.text);
  return `<span class="preset-preview" aria-hidden="true" style="background:${bg}">
    <span class="preset-mini" style="background:${panel}">
      <span class="preset-mini-head">
        <span class="preset-mini-title" style="color:${text}">D</span>
        <span class="preset-mini-dot" style="background:${accent}"></span>
      </span>
      <span class="preset-mini-bar" style="background:${text}"></span>
      <span class="preset-mini-bar short" style="background:${text}"></span>
      <span class="preset-mini-pill" style="background:${accent}"></span>
    </span>
  </span>`;
}

function noticeHtml(message) {
  if (!message || !message.text) return '';
  const type = message.type === 'error' ? 'error' : message.type === 'success' ? 'success' : '';
  return `<div class="notice ${type}" data-notice role="status">${icon(type === 'error' ? 'alert' : 'check', 16, 2.2)}<span>${esc(message.text)}</span></div>`;
}

function themeTab(s) {
  const colors = s.colors ?? s.theme.custom;
  const mode = s.theme.mode;
  const originalActive = mode === 'original';
  const cards = PRESETS.map((preset) => {
    const active = mode === 'preset' && s.theme.presetId === preset.id;
    return `<button type="button" class="preset${active ? ' is-active' : ''}" data-action="preset" data-preset="${esc(preset.id)}" aria-pressed="${active}">
      ${presetPreview(preset.colors)}
      <span class="preset-name">${esc(preset.name)}</span>
      <span class="preset-check"${active ? '' : ' hidden'}>${icon('check', 12, 2.4)}</span>
    </button>`;
  }).join('');

  const rows = COLOR_FIELDS.map(({ key, label }) => `
    <div class="color-row">
      <span class="color-name">${esc(label)}</span>
      <span class="color-picker"><input type="color" data-color="${key}" value="${esc(colors[key])}" aria-label="${esc(label)}: выбрать цвет"></span>
      <input class="hex-input" type="text" data-hex="${key}" value="${esc(colors[key])}" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${esc(label)}: hex">
    </div>`).join('');

  return `
    <div class="section">
      <h3 class="section-title">Готовые темы</h3>
      <div class="presets">
        <button type="button" class="preset${originalActive ? ' is-active' : ''}" data-action="theme-original" aria-pressed="${originalActive}">
          ${presetPreview({ background: '#000000', panel: '#141414', accent: '#ffdd2d', text: '#ffffff' })}
          <span class="preset-name">Как в приложении</span>
          <span class="preset-check"${originalActive ? '' : ' hidden'}>${icon('check', 12, 2.4)}</span>
        </button>
        ${cards}
      </div>
    </div>
    <div class="section">
      <h3 class="section-title">Своя тема</h3>
      <div class="panel-card">${rows}</div>
      <p class="hint" style="margin-top:9px">Цвета применяются сразу. Акцент меняет кнопки, ползунки, логотип и подсветку.</p>
    </div>`;
}

function gradientPicker(current, action) {
  const noneActive = !current;
  const cards = GRADIENT_PRESETS.map((preset) => `<button type="button" class="grad-card${current === preset.id ? ' is-active' : ''}" data-action="${action}" data-gradient="${esc(preset.id)}" aria-pressed="${current === preset.id}" title="${esc(preset.name)}"><span class="grad-swatch" style="background:${preset.css}"></span><span class="grad-name">${esc(preset.name)}</span></button>`).join('');
  return `<div class="grad-grid" role="group" aria-label="Градиенты">
    <button type="button" class="grad-card${noneActive ? ' is-active' : ''}" data-action="${action}" data-gradient="" aria-pressed="${noneActive}" title="Без градиента"><span class="grad-swatch grad-swatch-none">${icon('image', 16)}</span><span class="grad-name">Без градиента</span></button>
    ${cards}
  </div>`;
}

function patternPicker(current, action) {
  const cards = PATTERN_PRESETS.map((preset) => `<button type="button" class="pattern-card${current === preset.id ? ' is-active' : ''}" data-action="${action}" data-pattern="${esc(preset.id)}" aria-pressed="${current === preset.id}" title="${esc(preset.name)}"><span class="pattern-swatch"${preset.id === 'none' ? '' : ` style="${esc(patternPreviewStyle(preset.id))}"`}>${preset.id === 'none' ? icon('x', 14) : ''}</span><span class="pattern-name">${esc(preset.name)}</span></button>`).join('');
  return `<div class="pattern-grid" role="group" aria-label="Узоры">${cards}</div>`;
}

function swatchRow(current, action, label, small = false) {
  const swatches = SURFACE_SWATCHES.map(([value, name]) => `<button type="button" class="swatch${small ? ' swatch-sm' : ''}${current === value ? ' is-active' : ''}" data-action="${action}" data-color="${value}" style="background:${value}" aria-label="${esc(label)}: ${esc(name)}" title="${esc(name)}"></button>`).join('');
  return `<div class="swatches${small ? ' swatches-inline' : ''}" role="group" aria-label="${esc(label)}">${swatches}</div>`;
}

function decorRangeBlock({ prefix, fields, values }) {
  const rows = fields.map(({ key, label, min, max, step, format }) => {
    const value = values[key];
    const shown = format(value);
    const id = `ymc-${prefix}-${key}`;
    return `<div class="range-row">
      <div class="range-head"><label class="range-label" for="${id}">${esc(label)}</label><span class="range-value" data-${prefix}-value="${key}">${shown}</span></div>
      <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-${prefix}-range="${key}">
    </div>`;
  }).join('');
  return rows;
}

function bgDecorControls(bg) {
  const fmtPx = (v) => `${Math.round(v)} px`;
  const fmtPct = (v) => `${Math.round(v * 100)}%`;
  const ranges = decorRangeBlock({
    prefix: 'bg',
    fields: [
      { key: 'patternSize', label: 'Размер узора', min: 8, max: 96, step: 1, format: fmtPx },
      { key: 'patternOpacity', label: 'Яркость узора', min: 0, max: 1, step: 0.02, format: fmtPct },
      { key: 'grain', label: 'Зерно (шум)', min: 0, max: 0.5, step: 0.01, format: fmtPct },
    ],
    values: bg,
  });
  return `
    <div class="decor-sub">
      <div class="surface-editor-label">Узор поверх градиента</div>
      ${patternPicker(bg.pattern, 'bg-pattern')}
      <div class="decor-color-row">
        <span class="decor-color-label">Цвет узора</span>
        ${swatchRow(bg.patternColor, 'bg-pattern-color', 'Цвет узора', true)}
      </div>
      ${ranges}
      <label class="toggle-row" style="margin-top:12px">
        <span class="toggle-text"><span class="toggle-label">Анимация градиента</span><span class="toggle-sub">Плавное движение цвета. Выключи, чтобы фон был неподвижным.</span></span>
        <span class="switch"><input type="checkbox" data-bg-toggle="animatedGradient"${bg.animatedGradient ? ' checked' : ''}><span></span></span>
      </label>
    </div>`;
}

function toggleRow({ dataAttr, key, label, sub, checked }) {
  return `<label class="toggle-row">
    <span class="toggle-text"><span class="toggle-label">${esc(label)}</span><span class="toggle-sub">${esc(sub)}</span></span>
    <span class="switch"><input type="checkbox" ${dataAttr}="${key}"${checked ? ' checked' : ''}><span></span></span>
  </label>`;
}

function surfaceEditorScreen(s) {
  const editing = s.editingSurface;
  const fits = [
    ['cover', 'Заполнить'],
    ['contain', 'Вписать'],
    ['stretch', 'Растянуть'],
  ].map(([value, label]) => `<button type="button" class="seg${editing.fit === value ? ' is-active' : ''}" data-action="surface-fit" data-fit="${value}" aria-pressed="${editing.fit === value}">${label}</button>`).join('');
  const dropzone = editing.hasImage
    ? `<img class="bg-preview" data-surface-preview src="${esc(editing.imageUrl)}" alt="Фон элемента">
       <span class="dropzone-badge">${esc(editing.meta?.name ?? 'Картинка')} · нажми, чтобы заменить</span>`
    : `<span class="dropzone-icon">${icon('upload', 20)}</span>
       <span class="dropzone-title">Загрузить картинку</span>
       <span class="dropzone-sub">Нажми или перетащи файл: PNG, JPG, WebP, GIF, AVIF, BMP · до 30 МБ</span>`;
  const gradientHint = editing.gradient
    ? 'Градиент заменяет картинку. Чтобы показать картинку, выбери «Без градиента».'
    : 'Готовый градиент из нескольких цветовых пятен — рисуется кодом и остаётся чётким на любом экране.';
  const colorHint = editing.gradient
    ? 'Цвет и сила тона накладываются поверх градиента как тонировка.'
    : (editing.hasImage
      ? 'Цвет и сила тона накладываются поверх картинки как тонировка.'
      : 'Цвет заливает фон. При силе 0% фон становится прозрачным.');
  const fmtPx = (v) => `${Math.round(v)} px`;
  const fmtPct = (v) => `${Math.round(v * 100)}%`;
  const decorRanges = decorRangeBlock({
    prefix: 'surface',
    fields: [
      { key: 'patternSize', label: 'Размер узора', min: 8, max: 96, step: 1, format: fmtPx },
      { key: 'patternOpacity', label: 'Яркость узора', min: 0, max: 1, step: 0.02, format: fmtPct },
      { key: 'grain', label: 'Зерно (шум)', min: 0, max: 0.5, step: 0.01, format: fmtPct },
    ],
    values: editing,
  });

  return `
    <div class="surface-editor-screen" data-surface-editor data-surface-id="${esc(editing.id)}">
      <div class="editor-top">
        <button type="button" class="back-btn" data-action="surface-editor-close">${icon('arrowLeft', 16)}<span>Все фоны</span></button>
        <button type="button" class="btn btn-primary btn-sm" data-action="surface-editor-close">Готово</button>
      </div>
      <input class="surface-name-input" type="text" data-surface-name value="${esc(editing.name)}" maxlength="80" aria-label="Название фона" placeholder="Название фона">
      <p class="hint" style="margin:6px 2px 0">Изменения применяются сразу — посмотри на приложение слева.</p>

      <div class="editor-block">
        <div class="editor-step"><span class="step-num">1</span><span class="step-title">Стиль фона</span></div>
        ${gradientPicker(editing.gradient, 'surface-gradient')}
        <p class="hint" style="margin:8px 0 10px">${gradientHint}</p>
        <div class="surface-editor-label">Или сплошной цвет</div>
        ${swatchRow(editing.color, 'surface-swatch', 'Цвет фона')}
        <div class="color-row">
          <span class="color-name">Свой цвет</span>
          <span class="color-picker"><input type="color" data-surface-color value="${esc(editing.color)}" aria-label="Цвет фона: выбрать"></span>
          <input class="hex-input" type="text" data-surface-color-hex value="${esc(editing.color)}" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Цвет фона: hex">
        </div>
        <div class="range-row">
          <div class="range-head"><label class="range-label" for="ymc-surface-strength">Сила тона</label><span class="range-value" data-surface-value="strength">${Math.round(editing.strength * 100)}%</span></div>
          <input id="ymc-surface-strength" type="range" min="0" max="1" step="0.05" value="${editing.strength}" data-surface-range="strength">
        </div>
        <p class="hint" style="margin-top:6px">${colorHint}</p>
      </div>

      <div class="editor-block">
        <div class="editor-step"><span class="step-num">2</span><span class="step-title">Узор и зерно</span></div>
        ${patternPicker(editing.pattern, 'surface-pattern')}
        <div class="decor-color-row">
          <span class="decor-color-label">Цвет узора</span>
          ${swatchRow(editing.patternColor, 'surface-pattern-color', 'Цвет узора', true)}
        </div>
        ${decorRanges}
        ${editing.gradient ? `<label class="toggle-row" style="margin-top:10px">
          <span class="toggle-text"><span class="toggle-label">Анимация градиента</span><span class="toggle-sub">Плавное движение цвета. Выключи, чтобы фон был неподвижным.</span></span>
          <span class="switch"><input type="checkbox" data-surface-toggle="animatedGradient"${editing.animatedGradient ? ' checked' : ''}><span></span></span>
        </label>` : ''}
      </div>

      <div class="editor-block">
        <div class="editor-step"><span class="step-num">3</span><span class="step-title">Картинка</span></div>
        <div class="dropzone surface-dropzone${editing.hasImage ? ' has-image' : ''}" data-surface-dropzone data-action="surface-pick-file" role="button" tabindex="0" aria-label="Загрузить картинку для фона">${dropzone}</div>
        ${editing.hasImage ? '<div class="btn-row"><button type="button" class="btn btn-outline btn-sm" data-action="surface-replace">Заменить</button><button type="button" class="btn btn-danger btn-sm" data-action="surface-remove-image">Убрать картинку</button></div>' : ''}
        <input class="file-input" data-surface-file-input data-surface-id="${esc(editing.id)}" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp">
        <p class="hint" style="margin-top:8px">Картинка заменяет градиент. Убрать картинку — вернётся градиент или цвет.</p>
      </div>

      <div class="editor-block">
        <div class="editor-step"><span class="step-num">4</span><span class="step-title">Форма и эффекты</span></div>
        <div class="range-row">
          <div class="range-head"><label class="range-label" for="ymc-surface-blur">Размытие картинки</label><span class="range-value" data-surface-value="blur">${Math.round(editing.blur)} px</span></div>
          <input id="ymc-surface-blur" type="range" min="0" max="30" step="1" value="${editing.blur}" data-surface-range="blur">
        </div>
        <div class="range-row">
          <div class="range-head"><label class="range-label" for="ymc-surface-radius">Скругление углов</label><span class="range-value" data-surface-value="radius">${Math.round(editing.radius)} px</span></div>
          <input id="ymc-surface-radius" type="range" min="0" max="64" step="1" value="${editing.radius}" data-surface-range="radius">
        </div>
        <div class="surface-editor-label">Как вписать картинку</div>
        <div class="segmented" role="group" aria-label="Заполнение фона элемента">${fits}</div>
        <label class="toggle-row" style="margin-top:12px">
          <span class="toggle-text"><span class="toggle-label">Показывать фон</span><span class="toggle-sub">Выключи, чтобы временно вернуть исходный вид</span></span>
          <span class="switch"><input type="checkbox" data-surface-enabled${editing.enabled ? ' checked' : ''}><span></span></span>
        </label>
      </div>

      <div class="btn-row" style="margin-top:14px">
        <button type="button" class="btn btn-primary btn-sm btn-block" data-action="surface-editor-close">Готово</button>
      </div>
      <div class="editor-foot">
        <button type="button" class="link-btn" data-action="surface-reset">${icon('reset', 14)}<span>Сбросить настройки</span></button>
        <button type="button" class="link-btn danger" data-action="surface-delete">${icon('trash', 14)}<span>Удалить фон</span></button>
      </div>
    </div>`;
}

function surfacesOverview(s) {
  const surfaces = s.surfaceViews ?? s.surfaces ?? [];
  const presets = s.surfacePresets ?? [];
  const myRows = surfaces.map((item) => {
    const thumb = item.thumbUrl
      ? `<img class="surface-thumb" src="${esc(item.thumbUrl)}" alt="">`
      : `<span class="surface-thumb surface-swatch" style="background:${esc(item.color)}"></span>`;
    const status = `${item.hasImage ? 'картинка' : 'цвет'}${item.enabled ? '' : ' · выключен'}`;
    return `<button type="button" class="my-surface" data-action="surface-edit" data-surface-id="${esc(item.id)}" data-surface-entry>
        ${thumb}
        <span class="my-surface-info">
          <span class="my-surface-name" data-surface-label>${esc(item.name)}</span>
          <span class="my-surface-sub">${status}</span>
        </span>
        <span class="my-surface-arrow">${icon('chevron', 16)}</span>
      </button>`;
  }).join('');
  const presetCards = presets.map((preset) => {
    const added = surfaces.some((item) => item.selector === preset.selector);
    return `<button type="button" class="surface-card${added ? ' is-added' : ''}" data-action="surface-preset" data-preset="${esc(preset.id)}" title="${esc(preset.hint)}">
        <span class="surface-card-plus">${icon(added ? 'check' : 'plus', 13, 2.4)}</span>
        <span class="surface-card-name">${esc(preset.name)}</span>
      </button>`;
  }).join('');

  return `
    <div class="section" data-surfaces-section>
      <h3 class="section-title">Фоны элементов</h3>
      <p class="hint" style="margin-bottom:10px">Поставь свою картинку или цвет на любой фон приложения по отдельности: панель плеера, меню, шапку, лист трека и другое.</p>
      ${surfaces.length ? `<div class="my-surfaces">${myRows}</div>` : ''}
      <div class="surface-editor-label">Добавить готовый фон</div>
      <div class="surface-grid" role="group" aria-label="Готовые фоны">${presetCards}</div>
      <button type="button" class="pick-cta pick-cta-compact" data-action="surface-pick">
        <span class="pick-cta-icon">${icon('crosshair', 18)}</span>
        <span class="pick-cta-text">
          <span class="pick-cta-title">Выбрать фон на экране</span>
          <span class="pick-cta-sub">Кликни по любой панели или подложке — откроется настройка этого фона</span>
        </span>
      </button>
    </div>`;
}

function videoPhaseTitle(phase) {
  return ({
    uploading: 'Загрузка файла',
    starting: 'Отправка ссылки',
    queued: 'В очереди',
    downloading: 'Скачивание с YouTube',
    transcoding: 'Перекодирование',
    done: 'Готово',
    error: 'Ошибка',
  }[phase] ?? 'Подготовка видео');
}

function videoStudioScreen(s) {
  const v = s.videoStudio ?? {};
  const phase = v.phase || 'idle';
  const busy = Boolean(v.busy);
  const done = phase === 'done' && Boolean(v.outputName);
  const hasProgress = Number.isFinite(v.progress);
  const progress = hasProgress ? `${Math.max(0, Math.min(100, Math.round(v.progress)))}%` : '';
  const barWidth = hasProgress ? `${Math.max(0, Math.min(100, v.progress))}%` : '0%';
  const indeterminate = busy && !hasProgress;
  const statusVisible = phase !== 'idle' || Boolean(v.message) || Boolean(v.error);
  const hasTrack = Boolean(s.track);
  const folder = v.folder || 'videos';
  return `
    <div class="video-studio-screen" data-video-studio>
      <div class="editor-top">
        <button type="button" class="back-btn" data-action="video-studio-close">${icon('arrowLeft', 16)}<span>Назад к фону</span></button>
      </div>
      <div class="section">
        <h3 class="section-title">Подготовка видео</h3>
        <p class="hint" style="margin:0 2px 6px">Закинь видеофайл или вставь ссылку на YouTube — Customizer скачает его, приведёт к совместимому MP4 (H.264 + AAC, постоянная частота кадров, до 1080p, быстрый старт) и сохранит в папку <strong>${esc(folder)}</strong> в папке проекта. Готовый файл можно сразу поставить фоном текущего трека.</p>
      </div>
      <div class="section">
        <h3 class="section-title">Видео с компьютера</h3>
        <div class="dropzone video-dropzone${busy ? ' is-disabled' : ''}" data-video-dropzone data-action="video-file-pick" role="button" tabindex="0" aria-label="Выбрать видеофайл">
          <span class="dropzone-icon">${icon('video', 20)}</span>
          <span class="dropzone-title">Перетащи видео сюда или нажми</span>
          <span class="dropzone-sub">MP4, WebM, MOV, MKV, AVI и другие · до 1 ГБ</span>
        </div>
        <input class="file-input" data-video-file-input type="file" accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v"${busy ? ' disabled' : ''}>
      </div>
      <div class="section">
        <h3 class="section-title">Ссылка на YouTube</h3>
        <div class="video-url-row">
          <input class="video-url-input" data-video-url type="url" value="${esc(v.urlDraft || '')}" placeholder="https://youtu.be/..." aria-label="Ссылка на YouTube" autocomplete="off" spellcheck="false"${busy ? ' disabled' : ''}>
          <button type="button" class="btn btn-primary btn-sm" data-action="video-url-submit"${busy ? ' disabled' : ''}>Обработать</button>
        </div>
        <p class="hint" style="margin:8px 2px 0">Скачает видео до 1080p и перекодирует. Плейлисты не поддерживаются. Если YouTube просит вход или подтверждение возраста — скачай файл вручную и загрузи его выше.</p>
      </div>
      <div class="section" data-video-status-section${statusVisible ? '' : ' hidden'}>
        <div class="video-status-card" data-video-status-card>
          <div class="video-status-head">
            <span class="video-status-title" data-video-status-title>${esc(videoPhaseTitle(phase))}</span>
            <span class="video-status-pct" data-video-status-pct>${esc(progress)}</span>
          </div>
          <div class="video-progress${indeterminate ? ' is-indeterminate' : ''}" data-video-progress${phase === 'idle' || phase === 'error' ? ' hidden' : ''}><div class="video-progress-bar" data-video-progress-bar style="width:${barWidth}"></div></div>
          <p class="video-status-message${v.error ? ' is-error' : ''}" data-video-status-message>${esc(v.error || v.message || '')}</p>
          <div class="video-result" data-video-result${done ? '' : ' hidden'}>
            <div class="video-result-folder">Готовый файл в папке <strong data-video-result-folder>${esc(folder)}</strong>:</div>
            <div class="video-result-name" data-video-result-name>${esc(v.outputName || '')}</div>
            <div class="video-result-actions">
              <button type="button" class="btn btn-primary btn-sm" data-action="video-apply"${hasTrack ? '' : ' disabled'}>${hasTrack ? 'Поставить фоном текущего трека' : 'Включи трек, чтобы поставить фоном'}</button>
              <button type="button" class="btn btn-outline btn-sm" data-action="video-reveal">Показать в папке</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

function backgroundTab(s) {
  if (s.editingSurface) return surfaceEditorScreen(s);
  if (s.videoStudio?.open) return videoStudioScreen(s);
  const bg = s.background;
  const source = bg.source === 'custom' ? 'custom' : 'cover';
  const meta = bg.meta;
  const track = s.track ?? null;
  const tracks = s.backgroundTracks ?? [];
  const trackIsVideo = Boolean(track && s.trackIsVideo);
  const hasTrackImage = Boolean(track && (s.trackImageUrl || s.trackVideoUrl));
  const hasGlobalImage = Boolean(s.hasGlobalImage);
  const gradientPreset = bg.gradient ? GRADIENT_PRESETS.find((item) => item.id === bg.gradient) : null;
  const effectiveLabel = gradientPreset
    ? `градиент «${gradientPreset.name}»`
    : ({ cover: 'обложка трека', track: s.trackIsVideo ? 'видео трека' : 'своя картинка трека', global: 'общая картинка' }[s.effectiveKind] ?? 'фон не задан');
  const sourceHint = source === 'cover'
    ? 'Фон автоматически меняется под каждую песню: используется обложка текущего трека.'
    : 'У каждой песни может быть свой фон: картинка или видео (MP4/WebM). Если для трека своего фона нет — показывается общая картинка, а без неё — обложка.';

  const sourceButtons = [
    ['cover', 'Обложка трека'],
    ['custom', 'Свои картинки'],
  ].map(([value, label]) => `<button type="button" class="seg${source === value ? ' is-active' : ''}" data-action="bg-source" data-source="${value}" aria-pressed="${source === value}">${label}</button>`).join('');

  const nowPlaying = track
    ? `<div class="now-playing" data-now-playing>
        ${track.coverFallbackUrl
    ? `<img class="np-cover" src="${esc(track.coverFallbackUrl)}" alt="" loading="lazy">`
    : `<span class="np-cover np-cover-empty">${icon('image', 18)}</span>`}
        <div class="np-info">
          <span class="np-label">Сейчас играет</span>
          <div class="np-title">${esc(track.title)}</div>
          <div class="np-artist">${esc([track.artist, track.album].filter(Boolean).join(' · ') || 'Трек')}</div>
        </div>
      </div>`
    : `<div class="now-playing is-empty" data-now-playing>
        <span class="np-cover np-cover-empty">${icon('image', 18)}</span>
        <div class="np-info">
          <span class="np-label">Сейчас играет</span>
          <div class="np-title">Трек не определён</div>
          <div class="np-artist">Включи музыку, чтобы фон менялся для каждой песни</div>
        </div>
      </div>`;

  const trackDropzone = !track ? '' : hasTrackImage
    ? (trackIsVideo
      ? `<video class="bg-preview" data-track-bg-preview src="${esc(s.trackVideoUrl)}" muted loop autoplay playsinline aria-label="Видео трека"></video>
       <span class="dropzone-badge">${esc(track.title)} · видео · нажми, чтобы заменить</span>`
      : `<img class="bg-preview" data-track-bg-preview src="${esc(s.trackImageUrl)}" alt="Картинка трека">
       <span class="dropzone-badge">${esc(track.title)} · нажми, чтобы заменить</span>`)
    : `<span class="dropzone-icon">${icon('upload', 20)}</span>
       <span class="dropzone-title">Загрузить для этого трека</span>
       <span class="dropzone-sub">Картинка или видео (MP4, WebM до 200 МБ) — покажется, когда играет «${esc(track.title)}»</span>`;

  const globalDropzone = hasGlobalImage
    ? `<img class="bg-preview" data-bg-preview src="${esc(s.imageUrl)}" alt="Общая картинка">
       <span class="dropzone-badge">${esc(meta?.name ?? 'Фон')} · нажми, чтобы заменить</span>`
    : `<span class="dropzone-icon">${icon('upload', 20)}</span>
       <span class="dropzone-title">Загрузить общую картинку</span>
       <span class="dropzone-sub">Для треков без своего фона<br>PNG, JPG, WebP, GIF, AVIF, BMP · до 30 МБ</span>`;

  const trackList = tracks.length
    ? `<div class="entries track-list">${tracks.map((item) => `
        <div class="entry track-entry" data-track-entry data-track-key="${esc(item.key)}">
          ${item.cover
    ? `<img class="track-thumb" src="${esc(item.cover)}" alt="" loading="lazy">`
    : `<span class="track-thumb track-thumb-empty">${icon('image', 14)}</span>`}
          <div class="entry-info">
            <div class="entry-label">${esc(item.title)}</div>
            <div class="entry-selector">${esc([item.artist, item.album].filter(Boolean).join(' · ') || 'Трек')}${item.kind === 'video' ? ' · видео' : ''}</div>
          </div>
          <button type="button" class="entry-btn danger" data-action="track-bg-delete" data-track-key="${esc(item.key)}" aria-label="Удалить фон трека" title="Удалить фон трека">${icon('trash', 15)}</button>
        </div>`).join('')}</div>`
    : '<div class="empty">Пока пусто. Загрузи картинку или видео для текущего трека — фон появится здесь.</div>';

  const fits = [
    ['cover', 'Заполнить'],
    ['contain', 'Вписать'],
    ['stretch', 'Растянуть'],
  ].map(([value, label]) => `<button type="button" class="seg${bg.fit === value ? ' is-active' : ''}" data-action="fit" data-fit="${value}" aria-pressed="${bg.fit === value}">${label}</button>`).join('');

  const customSections = source === 'custom' ? `
    <div class="section">
      <h3 class="section-title">Фон этого трека</h3>
      ${track
    ? `<div class="dropzone track-dropzone${hasTrackImage ? ' has-image' : ''}" data-track-dropzone data-action="track-bg-pick" role="button" tabindex="0" aria-label="Выбрать картинку или видео для текущего трека">${trackDropzone}</div>
         ${hasTrackImage ? `<div class="btn-row"><button type="button" class="btn btn-outline btn-sm" data-action="track-bg-replace">Заменить</button><button type="button" class="btn btn-danger btn-sm" data-action="track-bg-remove">Убрать у трека</button></div>` : ''}
         <input class="file-input" data-track-file-input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,video/mp4,video/webm">
         <p class="hint" style="margin-top:7px">Видео (MP4 или WebM, до 200 МБ) проигрывается в фоне без звука по кругу; для картинки — до 30 МБ.</p>`
    : '<div class="empty">Включи трек — и здесь появится загрузка картинки или видео для него.</div>'}
      <button type="button" class="btn btn-outline btn-sm btn-block" style="margin-top:10px" data-action="video-studio-open">${icon('video', 15)}<span>Подготовить видео из YouTube или файла</span></button>
    </div>
    <div class="section">
      <h3 class="section-title">Общая картинка</h3>
      <div class="dropzone${hasGlobalImage ? ' has-image' : ''}" data-dropzone data-action="bg-pick" role="button" tabindex="0" aria-label="Выбрать общую картинку фона">${globalDropzone}</div>
      ${hasGlobalImage ? '<div class="btn-row"><button type="button" class="btn btn-outline btn-sm" data-action="bg-replace">Заменить</button><button type="button" class="btn btn-danger btn-sm" data-action="bg-remove">Убрать общую</button></div>' : ''}
      <input class="file-input" data-file-input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp">
      <p class="hint" style="margin-top:9px">Используется для песен без своего фона. Если общей нет — показывается обложка трека.</p>
    </div>
    <div class="section">
      <div class="section-head">
        <h3 class="section-title">Свои фоны треков</h3>
        ${tracks.length ? `<span class="count-chip">${tracks.length}</span>` : ''}
      </div>
      ${trackList}
    </div>` : '';

  return `
    <div class="section">
      <h3 class="section-title">Фон приложения</h3>
      <div class="segmented two" role="group" aria-label="Источник фона">${sourceButtons}</div>
      <p class="hint" style="margin-top:9px">${sourceHint}</p>
      <p class="hint" style="margin-top:5px">Сейчас: <strong>${esc(effectiveLabel)}</strong>.</p>
      <div style="margin-top:10px">${nowPlaying}</div>
      <div class="decor-block">
        <div class="surface-editor-label">Или готовый градиент</div>
        ${gradientPicker(bg.gradient, 'bg-gradient')}
        <p class="hint" style="margin-top:7px">${bg.gradient ? 'Градиент заменяет обложку и картинку. Выбери «Без градиента», чтобы вернуться к ним.' : 'Градиент из нескольких цветовых пятен — без картинок, чёткий на любом экране.'}</p>
        ${bg.gradient ? bgDecorControls(bg) : ''}
      </div>
    </div>
    ${customSections}
    <div class="section">
      <h3 class="section-title">Где и как показывать</h3>
      ${toggleRow({ dataAttr: 'data-bg', key: 'showInPlayer', label: 'Полноэкранный плеер', sub: 'Экран «Плеер на весь экран»', checked: bg.showInPlayer })}
      ${toggleRow({ dataAttr: 'data-bg', key: 'showInApp', label: 'Всё приложение', sub: 'Фон везде: все экраны, панели и плеер', checked: bg.showInApp })}
      <p class="hint" style="margin:8px 2px 12px">«Всё приложение» включает и полноэкранный плеер. Файлы фонов и настройки хранятся локально и никуда не отправляются.</p>
      ${bg.gradient ? `<p class="hint">Для градиента работают затемнение, узор и зерно; вписывание и размытие относятся к картинке.</p>` : `<div class="segmented" role="group" aria-label="Заполнение фона">${fits}</div>`}
      <div class="range-row" style="margin-top:12px">
        <div class="range-head"><label class="range-label" for="ymc-dim">Затемнение</label><span class="range-value" data-range-value="dim">${Math.round(bg.dim * 100)}%</span></div>
        <input id="ymc-dim" type="range" min="0" max="0.8" step="0.01" value="${bg.dim}" data-range="dim">
      </div>
      ${bg.gradient ? '' : `<div class="range-row">
        <div class="range-head"><label class="range-label" for="ymc-blur">Размытие</label><span class="range-value" data-range-value="blur">${Math.round(bg.blur)} px</span></div>
        <input id="ymc-blur" type="range" min="0" max="20" step="1" value="${bg.blur}" data-range="blur">
      </div>`}
    </div>
    ${surfacesOverview(s)}`;
}

function elementsModeSwitch(mode) {
  const modes = [
    ['hide', 'Скрыть', 'eyeOff'],
    ['move', 'Двигать', 'move'],
  ];
  return `<div class="mode-switch" role="tablist" aria-label="Что сделать с элементом">${modes.map(([value, label, iconName]) => `<button type="button" role="tab" class="mode-btn${mode === value ? ' is-active' : ''}" data-action="elements-mode" data-mode="${value}" aria-selected="${mode === value}">${icon(iconName, 16)}<span>${label}</span></button>`).join('')}</div>`;
}

function buttonsTab(s) {
  const mode = s.elementsMode === 'move' ? 'move' : 'hide';
  const entries = s.entries ?? [];
  const moves = s.moveEntries ?? [];
  const list = entries.length
    ? `<div class="entries">${entries.map((entry) => `
        <div class="entry${entry.enabled ? '' : ' is-disabled'}" data-entry-id="${esc(entry.id)}">
          <div class="entry-info">
            <div class="entry-label">${esc(entry.label)}</div>
            <div class="entry-selector" title="${esc(entry.selector)}">${esc(entry.selector)}</div>
          </div>
          <button type="button" class="entry-btn" data-action="entry-toggle" data-entry-id="${esc(entry.id)}" aria-label="${entry.enabled ? 'Показать элемент' : 'Скрыть элемент снова'}" title="${entry.enabled ? 'Показать' : 'Скрыть снова'}">${icon(entry.enabled ? 'eye' : 'eyeOff', 15)}</button>
          <button type="button" class="entry-btn danger" data-action="entry-delete" data-entry-id="${esc(entry.id)}" aria-label="Удалить из списка" title="Удалить">${icon('trash', 15)}</button>
        </div>`).join('')}</div>`
    : '<div class="empty">Пока ничего не скрыто.<br>Нажми «Выбрать кнопку» и кликни по ненужному элементу.</div>';

  const moveRows = moves.length
    ? `<div class="entries">${moves.map((entry) => `
        <div class="entry move-entry" data-move-entry data-move-id="${esc(entry.id)}">
          <div class="entry-info">
            <div class="entry-label">${esc(entry.label)}</div>
            <div class="entry-selector" title="${esc(entry.selector)}">${esc(entry.selector)}</div>
          </div>
          <span class="move-coords" data-move-coords title="Смещение по X и Y">${Math.round(entry.dx)}, ${Math.round(entry.dy)}</span>
          <button type="button" class="entry-btn" data-action="move-edit" data-move-id="${esc(entry.id)}" aria-label="Двигать элемент" title="Двигать">${icon('move', 15)}</button>
          <button type="button" class="entry-btn" data-action="move-reset" data-move-id="${esc(entry.id)}" aria-label="Сбросить положение" title="Сбросить">${icon('reset', 15)}</button>
          <button type="button" class="entry-btn danger" data-action="move-delete" data-move-id="${esc(entry.id)}" aria-label="Удалить перемещение" title="Удалить">${icon('trash', 15)}</button>
        </div>`).join('')}</div>`
    : '<div class="empty">Пока ничего не двигали.<br>Нажми «Выбрать элемент» и кликни по нему.</div>';

  const hideBody = `
    <button type="button" class="pick-cta" data-action="pick-start">
      <span class="pick-cta-icon">${icon('eyeOff', 18)}</span>
      <span class="pick-cta-text">
        <span class="pick-cta-title">Выбрать кнопку</span>
        <span class="pick-cta-sub">Кликни по ненужному элементу в приложении — он исчезнет</span>
      </span>
    </button>
    <p class="hint">Панель закроется и включится режим выбора. <span class="kbd">Esc</span> — отмена.</p>
    <div class="section-subhead">
      <h3 class="section-title">Скрытые элементы</h3>
      ${entries.length ? '<button type="button" class="link-btn" data-action="clear-entries">Очистить всё</button>' : ''}
    </div>
    ${list}`;

  const moveBody = `
    <button type="button" class="pick-cta pick-cta-alt" data-action="move-pick">
      <span class="pick-cta-icon">${icon('move', 18)}</span>
      <span class="pick-cta-text">
        <span class="pick-cta-title">Выбрать элемент</span>
        <span class="pick-cta-sub">Кликни по кнопке, иконке или блоку — потом перетаскивай мышью</span>
      </span>
    </button>
    <ol class="steps">
      <li>Кликни по элементу в приложении.</li>
      <li>Перетащи его мышью или сдвинь стрелками (Shift — шаг 10 px).</li>
      <li>Нажми «Готово» внизу или <span class="kbd">Enter</span>. <span class="kbd">Esc</span> — отмена.</li>
    </ol>
    <div class="section-subhead">
      <h3 class="section-title">Перемещённые элементы</h3>
      ${moves.length ? `<span class="count-chip">${moves.length}</span>` : ''}
    </div>
    ${moveRows}`;

  return `
    <div class="section">
      ${elementsModeSwitch(mode)}
      <div style="margin-top:12px">${mode === 'move' ? moveBody : hideBody}</div>
    </div>`;
}

function viewTab(s) {
  const ui = s.ui ?? {};
  const activeTheme = ui.theme ?? 'clean-blue';
  const activeDesign = ui.design ?? 'cards';
  const activeShape = ui.shape ?? 'soft';
  const activeDensity = ui.density ?? 'comfort';
  const accentValue = s.uiAccent ?? ui.accent ?? '#2563eb';

  const themeCards = UI_THEMES.map((theme) => {
    const preview = theme.id === 'auto' ? (s.uiAutoPreview ?? AUTO_UI_PREVIEW) : theme.preview;
    const active = activeTheme === theme.id;
    return `<button type="button" class="preset${active ? ' is-active' : ''}" data-action="ui-theme" data-ui-theme="${esc(theme.id)}" aria-pressed="${active}">
      ${presetPreview(preview)}
      <span class="preset-name">${esc(theme.name)}</span>
      <span class="preset-check"${active ? '' : ' hidden'}>${icon('check', 12, 2.4)}</span>
    </button>`;
  }).join('');

  const designButtons = UI_DESIGNS.map((design) => `<button type="button" class="seg${activeDesign === design.id ? ' is-active' : ''}" data-action="ui-design" data-ui-design="${esc(design.id)}" aria-pressed="${activeDesign === design.id}">${esc(design.name)}</button>`).join('');
  const shapeButtons = UI_SHAPES.map((shape) => `<button type="button" class="seg${activeShape === shape.id ? ' is-active' : ''}" data-action="ui-shape" data-ui-shape="${esc(shape.id)}" aria-pressed="${activeShape === shape.id}">${esc(shape.name)}</button>`).join('');
  const densityButtons = UI_DENSITIES.map((density) => `<button type="button" class="seg${activeDensity === density.id ? ' is-active' : ''}" data-action="ui-density" data-ui-density="${esc(density.id)}" aria-pressed="${activeDensity === density.id}">${esc(density.name)}</button>`).join('');
  const designHint = (UI_DESIGNS.find((design) => design.id === activeDesign) ?? UI_DESIGNS[0]).hint;

  return `
    <div class="section">
      <h3 class="section-title">Тема кастомайзера</h3>
      <div class="presets">${themeCards}</div>
      <p class="hint" style="margin-top:10px">Меняет только панель Dissonance и вкладку D. Оформление самой Яндекс Музыки настраивается во вкладке «Тема».</p>
    </div>
    <div class="section">
      <h3 class="section-title">Дизайн панели</h3>
      <div class="segmented" role="group" aria-label="Дизайн панели">${designButtons}</div>
      <p class="hint" style="margin-top:9px">${esc(designHint)}</p>
    </div>
    <div class="section">
      <h3 class="section-title">Форма</h3>
      <div class="segmented" role="group" aria-label="Форма панели">${shapeButtons}</div>
      <p class="hint" style="margin-top:9px">Скругление панели, карточек и полей.</p>
    </div>
    <div class="section">
      <h3 class="section-title">Плотность</h3>
      <div class="segmented two" role="group" aria-label="Плотность панели">${densityButtons}</div>
    </div>
    <div class="section">
      <div class="section-head">
        <h3 class="section-title">Акцент панели</h3>
        ${ui.accent ? '<button type="button" class="link-btn" data-action="ui-accent-reset">Сбросить</button>' : ''}
      </div>
      <div class="color-row">
        <span class="color-name">Свой акцент</span>
        <span class="color-picker"><input type="color" data-ui-accent value="${esc(accentValue)}" aria-label="Акцент панели: выбрать цвет"></span>
        <input class="hex-input" type="text" data-ui-accent-hex value="${esc(accentValue)}" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Акцент панели: hex">
      </div>
      <p class="hint" style="margin-top:9px">Перекрашивает кнопки, переключатели, активные карточки и точку у буквы D.</p>
    </div>
    <div class="section">
      <h3 class="section-title">Значок Customizer</h3>
      ${toggleRow({ dataAttr: 'data-ui', key: 'showTrigger', label: 'Показывать значок D у края экрана', sub: 'Плавающая кнопка слева открывает панель настроек', checked: s.ui?.showTrigger !== false })}
      <p class="hint" style="margin-top:9px">Если выключить, значок D исчезнет. Открыть панель можно кнопкой «Dissonance» в боковом меню (сразу после «Коллекции») или сочетанием Ctrl+Shift+Y.</p>
    </div>
    <div class="section">
      <h3 class="section-title">Запуск вместе с Яндекс Музыкой</h3>
      ${toggleRow({ dataAttr: 'data-general', key: 'autostart', label: 'Запускать Customizer автоматически', sub: 'Подключается сам при любом запуске Яндекс Музыки', checked: s.general?.autostart !== false })}
      <p class="hint" style="margin-top:9px">Фоновый наблюдатель в автозагрузке Windows ждёт запуск Яндекс Музыки и подключает плагин. Выключи, если хочешь запускать Customizer только ярлыком «Яндекс Музыка — Customizer».</p>
      <div class="danger-zone">
        <button type="button" class="btn btn-outline btn-sm btn-block" data-action="detach-customizer">Убрать Customizer из Яндекс Музыки</button>
        <p class="hint" style="margin-top:7px">Закроет инструментированную Музыку, откроет её заново в исходном виде, отключит автозапуск и сотрёт следы Customizer в профиле Музыки (настройки, картинки, кэш текстов). Ярлыки останутся на месте — при повторном запуске Customizer начнётся с чистых настроек.</p>
      </div>
    </div>`;
}

export function createUi(app) {
  const { doc, win } = app;
  const oldHost = doc.querySelector('ymc-customizer');
  if (oldHost) oldHost.remove();

  const host = doc.createElement('ymc-customizer');
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>${SHADOW_CSS}</style><div data-root></div>`;
  doc.documentElement.appendChild(host);
  app.hostElement = host;

  const cleanups = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  };

  function syncAppearance(state = app.getViewState()) {
    for (const [name, value] of Object.entries(state.uiVars ?? {})) {
      host.style.setProperty(name, value);
    }
    const launcher = app.doc?.querySelector?.('[data-ymc-launcher]');
    if (launcher && state.uiAccent) launcher.style.setProperty('--ymc-launcher-accent', state.uiAccent);
  }

  function syncThemeSelection(state = app.getViewState()) {
    const mode = state.theme?.mode;
    // Only the Yandex Music theme cards; the "Вид" tab also uses .preset but has its own actions.
    for (const button of shadow.querySelectorAll('[data-action="preset"], [data-action="theme-original"]')) {
      const isOriginal = button.dataset.action === 'theme-original';
      const active = isOriginal ? mode === 'original' : mode === 'preset' && button.dataset.preset === state.theme?.presetId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      const check = button.querySelector('.preset-check');
      if (check) check.hidden = !active;
    }
  }

  function render() {
    const state = app.getViewState();
    syncAppearance(state);
    const prevContent = shadow.querySelector('[data-content]');
    const prevScroll = prevContent ? prevContent.scrollTop : 0;
    let content;
    if (state.activeTab === 'background') content = backgroundTab(state);
    else if (state.activeTab === 'buttons') content = buttonsTab(state);
    else if (state.activeTab === 'view') content = viewTab(state);
    else content = themeTab(state);

    const open = Boolean(state.panelOpen);
    const tabs = TAB_DEFS.map((tab) => {
      const active = state.activeTab === tab.id;
      return `<button type="button" class="tab${active ? ' is-active' : ''}" role="tab" aria-selected="${active}" data-action="tab" data-tab="${tab.id}">${icon(tab.icon, 15)}<span>${tab.label}</span></button>`;
    }).join('');

    const trigger = !open && !state.picking && state.showTrigger
      ? `<button type="button" class="trigger" data-trigger data-action="toggle" aria-label="Открыть Dissonance (Ctrl+Shift+Y)" title="Dissonance · Ctrl+Shift+Y"><span class="trigger-letter">D</span><span class="trigger-dot" aria-hidden="true"></span></button>`
      : '';

    const root = shadow.querySelector('[data-root]');
    root.innerHTML = `
      ${trigger}
      <aside class="drawer${open ? ' is-open' : ''}" data-panel role="dialog" aria-modal="false" aria-label="Dissonance — настройки Яндекс Музыки" aria-hidden="${!open}">
        <header class="head">
          <div class="brand">
            <span class="brand-mark" aria-hidden="true">D</span>
            <div class="brand-text">
              <div class="brand-title"><span>Dissonance</span><span class="brand-dot">.</span></div>
              <div class="brand-sub">кастомайзер Яндекс Музыки</div>
            </div>
          </div>
          <button type="button" class="icon-btn" data-action="close" aria-label="Закрыть панель" title="Закрыть (Esc)">${icon('x', 18)}</button>
        </header>
        <nav class="tabs" role="tablist" aria-label="Разделы Dissonance">${tabs}</nav>
        <div class="content" data-content>${noticeHtml(state.message)}${content}</div>
        <footer class="foot">
          <button type="button" class="link-btn danger" data-action="reset-all">${icon('reset', 14)}<span>Сбросить всё</span></button>
          <span class="foot-version">v${esc(state.version)}</span>
        </footer>
      </aside>
      ${state.moving ? `<div class="move-bar" data-move-bar>
        <span class="move-bar-icon">${icon('move', 16)}</span>
        <span class="move-bar-text">
          <strong class="move-bar-label">${esc(state.moving.label)}</strong>
          <span class="move-bar-readout" data-move-readout>${Math.round(state.moving.dx)}, ${Math.round(state.moving.dy)}</span>
        </span>
        <button type="button" class="move-bar-btn" data-action="move-zero" title="Вернуть на место">${icon('reset', 14)}<span>Сброс</span></button>
        <button type="button" class="move-bar-btn" data-action="move-cancel" title="Отмена (Esc)">Отмена</button>
        <button type="button" class="move-bar-btn primary" data-action="move-commit" title="Сохранить (Enter)">${icon('check', 14)}<span>Готово</span></button>
      </div>` : ''}
      ${state.picking ? `<div class="pick-hint" data-pick-hint>${icon('crosshair', 16)}<span>${esc(state.pickHint || 'Кликни по кнопке, чтобы скрыть её')}</span><span class="kbd">Esc</span></div>` : ''}
      <div class="pick-box" data-pick-box></div>`;
    const nextContent = shadow.querySelector('[data-content]');
    if (nextContent) nextContent.scrollTop = state.scrollToTop ? 0 : prevScroll;
    if (state.scrollToTop && app.uiState) app.uiState.scrollToTop = false;
    applyPickerHighlight();
  }

  let lastHighlight = null;

  // Re-rendering replaces the shadow DOM; remember the last highlight so a drag/nudge
  // keeps its outline until the picker reports a new hover.
  function setPickerHighlight(rect) {
    lastHighlight = rect ?? null;
    applyPickerHighlight();
  }

  function applyPickerHighlight() {
    const box = shadow.querySelector('[data-pick-box]');
    if (!box) return;
    const rect = lastHighlight;
    if (!rect) {
      box.style.display = 'none';
      return;
    }
    box.style.display = 'block';
    box.style.left = `${Math.round(rect.left ?? 0)}px`;
    box.style.top = `${Math.round(rect.top ?? 0)}px`;
    box.style.width = `${Math.max(0, Math.round(rect.width ?? 0))}px`;
    box.style.height = `${Math.max(0, Math.round(rect.height ?? 0))}px`;
  }

  function updateMoveBar() {
    const moving = app.getViewState().moving;
    const readout = shadow.querySelector('[data-move-readout]');
    if (readout && moving) readout.textContent = `${Math.round(moving.dx)}, ${Math.round(moving.dy)}`;
  }

  function triggerFileInput(kind = 'global') {
    const selector = kind === 'track'
      ? '[data-track-file-input]'
      : kind === 'surface'
        ? '[data-surface-file-input]'
        : kind === 'videoStudio'
          ? '[data-video-file-input]'
          : '[data-file-input]';
    const input = shadow.querySelector(selector);
    if (input) input.click();
  }

  function updateVideoStudio(state = app.getViewState()) {
    const root = shadow.querySelector('[data-video-studio]');
    if (!root) return;
    const v = state.videoStudio ?? {};
    const phase = v.phase || 'idle';
    const busy = Boolean(v.busy);
    const hasProgress = Number.isFinite(v.progress);
    const errorText = v.error || '';
    const message = errorText || v.message || '';
    const statusVisible = phase !== 'idle' || Boolean(message);
    const section = root.querySelector('[data-video-status-section]');
    if (section) section.hidden = !statusVisible;
    const title = root.querySelector('[data-video-status-title]');
    if (title) title.textContent = videoPhaseTitle(phase);
    const pct = root.querySelector('[data-video-status-pct]');
    if (pct) pct.textContent = hasProgress ? `${Math.max(0, Math.min(100, Math.round(v.progress)))}%` : '';
    const progress = root.querySelector('[data-video-progress]');
    if (progress) {
      progress.hidden = phase === 'idle' || phase === 'error';
      progress.classList.toggle('is-indeterminate', busy && !hasProgress);
      const bar = root.querySelector('[data-video-progress-bar]');
      if (bar) bar.style.width = hasProgress ? `${Math.max(0, Math.min(100, v.progress))}%` : '0%';
    }
    const msg = root.querySelector('[data-video-status-message]');
    if (msg) {
      msg.textContent = message;
      msg.classList.toggle('is-error', Boolean(errorText));
    }
    const result = root.querySelector('[data-video-result]');
    const done = phase === 'done' && Boolean(v.outputName);
    if (result) result.hidden = !done;
    if (done) {
      const name = root.querySelector('[data-video-result-name]');
      if (name) name.textContent = v.outputName || '';
      const folder = root.querySelector('[data-video-result-folder]');
      if (folder) folder.textContent = v.folder || 'videos';
      const applyBtn = root.querySelector('[data-action="video-apply"]');
      if (applyBtn) {
        applyBtn.disabled = busy || !state.track;
        applyBtn.textContent = state.track ? 'Поставить фоном текущего трека' : 'Включи трек, чтобы поставить фоном';
      }
    }
    const drop = root.querySelector('[data-video-dropzone]');
    if (drop) drop.classList.toggle('is-disabled', busy);
    const fileInput = root.querySelector('[data-video-file-input]');
    if (fileInput) fileInput.disabled = busy;
    const urlInput = root.querySelector('[data-video-url]');
    if (urlInput) {
      urlInput.disabled = busy;
      if (shadow.activeElement !== urlInput) urlInput.value = v.urlDraft || '';
    }
    const urlButton = root.querySelector('[data-action="video-url-submit"]');
    if (urlButton) urlButton.disabled = busy;
  }

  function currentEditorId(target) {
    return target?.closest?.('[data-surface-editor]')?.dataset.surfaceId ?? null;
  }

  function handleClick(event) {
    const target = event.target?.closest?.('[data-action]');
    if (!target || !shadow.contains(target)) return;
    const action = target.dataset.action;
    switch (action) {
      case 'toggle': app.togglePanel(); break;
      case 'close': app.closePanel(); break;
      case 'tab': app.setTab(target.dataset.tab); break;
      case 'theme-original': app.selectOriginalTheme(); break;
      case 'preset': app.selectPreset(target.dataset.preset); break;
      case 'bg-pick':
      case 'bg-replace': triggerFileInput('global'); break;
      case 'bg-remove': app.removeBackground(); break;
      case 'bg-source': app.setBackgroundOption({ source: target.dataset.source }); break;
      case 'track-bg-pick':
      case 'track-bg-replace': triggerFileInput('track'); break;
      case 'track-bg-remove': app.removeTrackBackground(app.getViewState().track?.key); break;
      case 'track-bg-delete': app.removeTrackBackground(target.dataset.trackKey); break;
      case 'video-studio-open': app.openVideoStudio(); break;
      case 'video-studio-close': app.closeVideoStudio(); break;
      case 'video-file-pick': triggerFileInput('videoStudio'); break;
      case 'video-url-submit': {
        const input = shadow.querySelector('[data-video-url]');
        app.submitVideoUrl(input?.value ?? '');
        break;
      }
      case 'video-apply': app.applyPreparedVideo(); break;
      case 'video-reveal': app.revealPreparedVideo(); break;
      case 'fit': app.setBackgroundOption({ fit: target.dataset.fit }); break;
      case 'surface-preset': app.addSurfacePreset(target.dataset.preset); break;
      case 'surface-pick': app.startSurfacePick(); break;
      case 'surface-edit': app.openSurfaceEditor(target.dataset.surfaceId); break;
      case 'surface-swatch': {
        const id = currentEditorId(target);
        if (id) {
          const surface = app.getViewState().background.surfaces.find((item) => item.id === id);
          const patch = { color: target.dataset.color, gradient: null };
          if (surface && surface.strength <= 0.01) patch.strength = 0.5;
          app.setSurfaceOption(id, patch);
        }
        break;
      }
      case 'surface-gradient':
      case 'surface-pattern':
      case 'surface-pattern-color': {
        const id = currentEditorId(target);
        if (!id) break;
        if (action === 'surface-gradient') app.setSurfaceOption(id, { gradient: target.dataset.gradient || null });
        else if (action === 'surface-pattern') app.setSurfaceOption(id, { pattern: target.dataset.pattern });
        else app.setSurfaceOption(id, { patternColor: target.dataset.color });
        break;
      }
      case 'bg-gradient': app.setBackgroundOption({ gradient: target.dataset.gradient || null }); break;
      case 'bg-pattern': app.setBackgroundOption({ pattern: target.dataset.pattern }); break;
      case 'bg-pattern-color': app.setBackgroundOption({ patternColor: target.dataset.color }); break;
      case 'elements-mode': app.setElementsMode(target.dataset.mode); break;
      case 'surface-toggle': {
        const surface = app.getViewState().surfaceViews?.find((item) => item.id === target.dataset.surfaceId);
        if (surface) app.setSurfaceOption(surface.id, { enabled: !surface.enabled });
        break;
      }
      case 'surface-delete': app.removeSurface(target.dataset.surfaceId || currentEditorId(target)); break;
      case 'detach-customizer': app.detachFromMusic(); break;
      case 'surface-editor-close': app.closeSurfaceEditor(); break;
      case 'surface-reset': app.resetSurface(currentEditorId(target)); break;
      case 'surface-remove-image': app.removeSurfaceImage(currentEditorId(target)); break;
      case 'surface-pick-file':
      case 'surface-replace': triggerFileInput('surface'); break;
      case 'surface-fit': {
        const id = currentEditorId(target);
        if (id) app.setSurfaceOption(id, { fit: target.dataset.fit });
        break;
      }
      case 'pick-start': app.startPicking(); break;
      case 'entry-toggle': app.toggleEntry(target.dataset.entryId); break;
      case 'entry-delete': app.removeEntry(target.dataset.entryId); break;
      case 'clear-entries': app.clearEntries(); break;
      case 'move-pick': app.startMovePick(); break;
      case 'move-edit': app.startMovePick(target.dataset.moveId); break;
      case 'move-reset': app.resetMove(target.dataset.moveId); break;
      case 'move-delete': app.removeMove(target.dataset.moveId); break;
      case 'move-commit': app.commitMove(); break;
      case 'move-cancel': app.cancelMove(); break;
      case 'move-zero': app.zeroMove(); break;
      case 'ui-theme': app.setUiOption('theme', target.dataset.uiTheme); break;
      case 'ui-design': app.setUiOption('design', target.dataset.uiDesign); break;
      case 'ui-shape': app.setUiOption('shape', target.dataset.uiShape); break;
      case 'ui-density': app.setUiOption('density', target.dataset.uiDensity); break;
      case 'ui-accent-reset': app.setUiAccent(null); break;
      case 'reset-all': app.resetAll(); break;
      default: break;
    }
  }

  function handleInput(event) {
    const target = event.target;
    if (!target) return;
    if (target.matches?.('input[data-color]')) {
      const key = target.dataset.color;
      if (app.setCustomColor(key, target.value)) {
        const state = app.getViewState();
        const hex = target.closest('.color-row')?.querySelector('[data-hex]');
        if (hex) hex.value = state.colors?.[key] ?? target.value;
        syncThemeSelection(state);
      }
      return;
    }
    if (target.matches?.('input[data-ui-accent]')) {
      if (app.setUiAccent(target.value, { rerender: false })) {
        const state = app.getViewState();
        const hex = target.closest('.color-row')?.querySelector('[data-ui-accent-hex]');
        if (hex) hex.value = state.ui.accent ?? state.uiAccent ?? target.value;
      }
      return;
    }
    if (target.matches?.('input[data-surface-color]')) {
      const id = currentEditorId(target);
      if (id && app.setSurfaceOption(id, { color: target.value }, { rerender: false })) {
        const hex = target.closest('.color-row')?.querySelector('[data-surface-color-hex]');
        const color = app.getViewState().editingSurface?.color ?? target.value;
        if (hex) hex.value = color;
      }
      return;
    }
    if (target.matches?.('input[data-bg-range]')) {
      const key = target.dataset.bgRange;
      const num = Number(target.value);
      const label = target.closest('.range-row')?.querySelector(`[data-bg-value="${key}"]`);
      if (label) label.textContent = key === 'patternSize' ? `${Math.round(num)} px` : `${Math.round(num * 100)}%`;
      app.setBackgroundOption({ [key]: num }, { rerender: false });
      return;
    }
    if (target.matches?.('input[data-surface-range]')) {
      const key = target.dataset.surfaceRange;
      const id = currentEditorId(target);
      if (!id) return;
      const num = Number(target.value);
      const label = target.closest('.range-row')?.querySelector('[data-surface-value]');
      if (label) {
        const percent = key === 'strength' || key === 'patternOpacity' || key === 'grain';
        label.textContent = percent ? `${Math.round(num * 100)}%` : `${Math.round(num)} px`;
      }
      app.setSurfaceOption(id, { [key]: num }, { rerender: false });
      return;
    }
    if (target.matches?.('input[data-range]')) {
      const key = target.dataset.range;
      const num = Number(target.value);
      const label = target.closest('.range-row')?.querySelector('[data-range-value]');
      if (label) label.textContent = key === 'dim' ? `${Math.round(num * 100)}%` : `${Math.round(num)} px`;
      app.setBackgroundOption({ [key]: num }, { rerender: false });
      return;
    }
    if (target.matches?.('input[data-video-url]')) {
      app.setVideoStudioUrl(target.value);
    }
  }

  function handleChange(event) {
    const target = event.target;
    if (!target) return;
    if (target.matches?.('input[data-hex]')) {
      const key = target.dataset.hex;
      if (app.setCustomColor(key, target.value)) {
        const state = app.getViewState();
        target.value = state.colors?.[key] ?? target.value;
        const picker = target.closest('.color-row')?.querySelector('[data-color]');
        if (picker) picker.value = target.value;
        syncThemeSelection(state);
      } else {
        const state = app.getViewState();
        target.value = state.colors?.[key] ?? state.theme.custom[key];
      }
      return;
    }
    if (target.matches?.('input[data-ui-accent-hex]')) {
      if (app.setUiAccent(target.value, { rerender: false })) {
        const state = app.getViewState();
        target.value = state.ui.accent ?? state.uiAccent ?? target.value;
        const picker = target.closest('.color-row')?.querySelector('[data-ui-accent]');
        if (picker) picker.value = state.ui.accent ?? state.uiAccent ?? target.value;
      } else {
        const state = app.getViewState();
        target.value = state.ui.accent ?? state.uiAccent ?? '';
      }
      return;
    }
    if (target.matches?.('input[data-bg]')) {
      app.setBackgroundOption({ [target.dataset.bg]: target.checked });
      return;
    }
    if (target.matches?.('input[data-general]')) {
      if (target.dataset.general === 'autostart') app.setAutostart(target.checked);
      return;
    }
    if (target.matches?.('input[data-bg-toggle]')) {
      app.setBackgroundOption({ [target.dataset.bgToggle]: target.checked });
      return;
    }
    if (target.matches?.('input[data-surface-toggle]')) {
      const id = currentEditorId(target);
      if (id) app.setSurfaceOption(id, { [target.dataset.surfaceToggle]: target.checked });
      return;
    }
    if (target.matches?.('input[data-surface-enabled]')) {
      const id = currentEditorId(target);
      if (id) app.setSurfaceOption(id, { enabled: target.checked });
      return;
    }
    if (target.matches?.('input[data-surface-color-hex]')) {
      const id = currentEditorId(target);
      if (id) app.setSurfaceOption(id, { color: target.value }, { rerender: false });
      const color = app.getViewState().editingSurface?.color ?? '';
      if (color) {
        target.value = color;
        const picker = target.closest('.color-row')?.querySelector('[data-surface-color]');
        if (picker) picker.value = color;
      }
      return;
    }
    if (target.matches?.('input[data-surface-name]')) {
      const id = currentEditorId(target);
      if (!id) return;
      app.setSurfaceOption(id, { name: target.value }, { rerender: false });
      const surface = app.getViewState().surfaceViews?.find((item) => item.id === id);
      if (surface) {
        target.value = surface.name;
        const label = shadow.querySelector(`[data-surface-entry][data-surface-id="${id}"] [data-surface-label]`);
        if (label) label.textContent = surface.name;
      }
      return;
    }
    if (target.matches?.('input[data-surface-range]')) {
      const key = target.dataset.surfaceRange;
      const id = currentEditorId(target);
      if (id) app.setSurfaceOption(id, { [key]: Number(target.value) }, { rerender: false });
      return;
    }
    if (target.matches?.('input[data-surface-file-input]')) {
      const file = target.files?.[0];
      const id = target.dataset.surfaceId;
      target.value = '';
      if (file && id) app.setSurfaceFile(id, file);
      return;
    }
    if (target.matches?.('input[data-range]')) {
      const key = target.dataset.range;
      app.setBackgroundOption({ [key]: Number(target.value) }, { rerender: false });
      return;
    }
    if (target.matches?.('input[data-video-url]')) {
      app.setVideoStudioUrl(target.value);
      return;
    }
    if (target.matches?.('input[data-ui="showTrigger"]')) {
      app.setShowTrigger(target.checked);
      return;
    }
    if (target.matches?.('input[data-file-input]')) {
      const file = target.files?.[0];
      target.value = '';
      if (file) app.setBackgroundFile(file);
      return;
    }
    if (target.matches?.('input[data-track-file-input]')) {
      const file = target.files?.[0];
      target.value = '';
      if (file) app.assignTrackBackground(file);
      return;
    }
    if (target.matches?.('input[data-video-file-input]')) {
      const file = target.files?.[0];
      target.value = '';
      if (file) app.submitVideoFile(file);
    }
  }

  function handleKeydown(event) {
    const target = event.target;
    if (!target) return;
    if (target.matches?.('input[data-hex]') && event.key === 'Enter') {
      event.preventDefault();
      target.blur();
      return;
    }
    if (target.matches?.('[data-surface-dropzone]') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      triggerFileInput('surface');
      return;
    }
    if (target.matches?.('[data-track-dropzone]') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      triggerFileInput('track');
      return;
    }
    if (target.matches?.('[data-dropzone]') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      triggerFileInput('global');
      return;
    }
    if (target.matches?.('[data-video-dropzone]') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      if (!target.classList.contains('is-disabled')) triggerFileInput('videoStudio');
      return;
    }
    if (target.matches?.('input[data-video-url]') && event.key === 'Enter') {
      event.preventDefault();
      app.submitVideoUrl(target.value);
    }
  }

  function handleDragOver(event) {
    const zone = event.target?.closest?.('[data-dropzone], [data-surface-dropzone], [data-video-dropzone]');
    if (!zone || zone.classList.contains('is-disabled')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    zone.classList.add('is-dragover');
  }

  function handleDragLeave(event) {
    const zone = event.target?.closest?.('[data-dropzone], [data-surface-dropzone], [data-video-dropzone]');
    if (zone) zone.classList.remove('is-dragover');
  }

  function handleDrop(event) {
    const zone = event.target?.closest?.('[data-dropzone], [data-surface-dropzone], [data-video-dropzone]');
    if (!zone) return;
    event.preventDefault();
    event.stopPropagation();
    zone.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (!file || zone.classList.contains('is-disabled')) return;
    if (zone.matches('[data-surface-dropzone]')) {
      const id = currentEditorId(zone);
      if (id) app.setSurfaceFile(id, file);
      return;
    }
    if (zone.matches('[data-video-dropzone]')) {
      app.submitVideoFile(file);
      return;
    }
    app.setBackgroundFile(file);
  }

  listen(shadow, 'click', handleClick);
  listen(shadow, 'input', handleInput);
  listen(shadow, 'change', handleChange);
  listen(shadow, 'keydown', handleKeydown);
  listen(shadow, 'dragenter', handleDragOver);
  listen(shadow, 'dragover', handleDragOver);
  listen(shadow, 'dragleave', handleDragLeave);
  listen(shadow, 'drop', handleDrop);

  // Keep every panel interaction inside Customizer. Events inside the shadow root are
  // retargeted to <ymc-customizer> when they cross into the page, so the app's global
  // document/window listeners cannot recognize them as form fields; without this barrier
  // Space/arrows/typing in the panel can trigger playback hotkeys. App-level capture
  // listeners (our Ctrl+Shift+Y / Esc handler in app.js) still run before the shadow root.
  const ISOLATED_EVENTS = [
    'click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'pointermove',
    'pointerover', 'pointerout', 'pointercancel', 'mousedown', 'mouseup', 'mousemove',
    'wheel', 'keydown', 'keyup', 'keypress', 'beforeinput', 'input', 'change', 'submit',
    'focusin', 'focusout', 'dragstart', 'dragenter', 'dragover', 'dragleave', 'drop',
    'touchstart', 'touchend', 'touchmove', 'touchcancel',
  ];
  for (const type of ISOLATED_EVENTS) {
    listen(shadow, type, (event) => event.stopPropagation());
  }

  function destroy() {
    for (const off of cleanups.splice(0)) off();
    host.remove();
    if (app.hostElement === host) app.hostElement = null;
  }

  return { render, destroy, syncAppearance, setPickerHighlight, updateMoveBar, updateVideoStudio, getShadowRoot: () => shadow };
}
