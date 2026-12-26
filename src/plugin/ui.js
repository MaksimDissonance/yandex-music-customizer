import { SHADOW_CSS } from './ui-styles.js';
import { PRESETS } from './theme.js';

const TAB_DEFS = [
  { id: 'theme', label: 'Тема', icon: 'palette' },
  { id: 'background', label: 'Фон', icon: 'image' },
  { id: 'buttons', label: 'Кнопки', icon: 'crosshair' },
];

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
};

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

function toggleRow({ dataAttr, key, label, sub, checked }) {
  return `<label class="toggle-row">
    <span class="toggle-text"><span class="toggle-label">${esc(label)}</span><span class="toggle-sub">${esc(sub)}</span></span>
    <span class="switch"><input type="checkbox" ${dataAttr}="${key}"${checked ? ' checked' : ''}><span></span></span>
  </label>`;
}

function backgroundTab(s) {
  const bg = s.background;
  const hasImage = Boolean(s.hasImage);
  const meta = bg.meta;
  const dropzone = hasImage
    ? `<img class="bg-preview" data-bg-preview src="${esc(s.imageUrl)}" alt="Текущий фон">
       <span class="dropzone-badge">${esc(meta?.name ?? 'Фон')} · нажми, чтобы заменить</span>`
    : `<span class="dropzone-icon">${icon('upload', 20)}</span>
       <span class="dropzone-title">Загрузить картинку</span>
       <span class="dropzone-sub">Нажми или перетащи файл сюда<br>PNG, JPG, WebP, GIF, AVIF, BMP · до 30 МБ</span>`;

  const fits = [
    ['cover', 'Заполнить'],
    ['contain', 'Вписать'],
    ['stretch', 'Растянуть'],
  ].map(([value, label]) => `<button type="button" class="seg${bg.fit === value ? ' is-active' : ''}" data-action="fit" data-fit="${value}" aria-pressed="${bg.fit === value}">${label}</button>`).join('');

  return `
    <div class="section">
      <h3 class="section-title">Картинка</h3>
      <div class="dropzone${hasImage ? ' has-image' : ''}" data-dropzone data-action="bg-pick" role="button" tabindex="0" aria-label="Выбрать картинку фона">${dropzone}</div>
      ${hasImage ? `<div class="btn-row"><button type="button" class="btn btn-outline btn-sm" data-action="bg-replace">Заменить</button><button type="button" class="btn btn-danger btn-sm" data-action="bg-remove">Убрать картинку</button></div>` : ''}
      <input class="file-input" data-file-input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp">
    </div>
    <div class="section">
      <h3 class="section-title">Где показывать</h3>
      ${toggleRow({ dataAttr: 'data-bg', key: 'showInPlayer', label: 'Полноэкранный плеер', sub: 'Заменить цвет, который берётся из обложки', checked: bg.showInPlayer })}
      ${toggleRow({ dataAttr: 'data-bg', key: 'showInApp', label: 'Всё приложение', sub: 'Фон за панелями, списками и плеером', checked: bg.showInApp })}
      <p class="hint" style="margin-top:8px">Картинка хранится локально в профиле Яндекс Музыки и никуда не отправляется.</p>
    </div>
    <div class="section">
      <h3 class="section-title">Как вписать</h3>
      <div class="segmented" role="group" aria-label="Заполнение фона">${fits}</div>
    </div>
    <div class="section">
      <h3 class="section-title">Эффекты</h3>
      <div class="range-row">
        <div class="range-head"><label class="range-label" for="ymc-dim">Затемнение</label><span class="range-value" data-range-value="dim">${Math.round(bg.dim * 100)}%</span></div>
        <input id="ymc-dim" type="range" min="0" max="0.8" step="0.01" value="${bg.dim}" data-range="dim">
      </div>
      <div class="range-row">
        <div class="range-head"><label class="range-label" for="ymc-blur">Размытие</label><span class="range-value" data-range-value="blur">${Math.round(bg.blur)} px</span></div>
        <input id="ymc-blur" type="range" min="0" max="20" step="1" value="${bg.blur}" data-range="blur">
      </div>
    </div>`;
}

function buttonsTab(s) {
  const entries = s.entries ?? [];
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
    : '<div class="empty">Пока ничего не скрыто.<br>Выбери кнопку выше — она появится здесь, и её можно будет вернуть.</div>';

  return `
    <div class="section">
      <h3 class="section-title">Скрыть кнопку</h3>
      <button type="button" class="pick-cta" data-action="pick-start">
        <span class="pick-cta-icon">${icon('crosshair', 18)}</span>
        <span class="pick-cta-text">
          <span class="pick-cta-title">Выбрать кнопку</span>
          <span class="pick-cta-sub">Кликни по ней в интерфейсе — она исчезнет</span>
        </span>
      </button>
      <p class="hint">Панель закроется и включится режим выбора. Нажми <span class="kbd">Esc</span>, чтобы отменить.</p>
    </div>
    <div class="section">
      <div class="section-head">
        <h3 class="section-title">Скрытые элементы</h3>
        ${entries.length ? '<button type="button" class="link-btn" data-action="clear-entries">Очистить всё</button>' : ''}
      </div>
      ${list}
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

  function syncThemeSelection(state = app.getViewState()) {
    const mode = state.theme?.mode;
    for (const button of shadow.querySelectorAll('.preset')) {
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
    let content;
    if (state.activeTab === 'background') content = backgroundTab(state);
    else if (state.activeTab === 'buttons') content = buttonsTab(state);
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
      ${state.picking ? `<div class="pick-hint" data-pick-hint>${icon('crosshair', 16)}<span>Кликни по кнопке, чтобы скрыть её</span><span class="kbd">Esc</span></div>` : ''}
      <div class="pick-box" data-pick-box></div>`;
  }

  function setPickerHighlight(rect) {
    const box = shadow.querySelector('[data-pick-box]');
    if (!box) return;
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

  function triggerFileInput() {
    const input = shadow.querySelector('[data-file-input]');
    if (input) input.click();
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
      case 'bg-replace': triggerFileInput(); break;
      case 'bg-remove': app.removeBackground(); break;
      case 'fit': app.setBackgroundOption({ fit: target.dataset.fit }); break;
      case 'pick-start': app.startPicking(); break;
      case 'entry-toggle': app.toggleEntry(target.dataset.entryId); break;
      case 'entry-delete': app.removeEntry(target.dataset.entryId); break;
      case 'clear-entries': app.clearEntries(); break;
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
    if (target.matches?.('input[data-range]')) {
      const key = target.dataset.range;
      const num = Number(target.value);
      const label = target.closest('.range-row')?.querySelector('[data-range-value]');
      if (label) label.textContent = key === 'dim' ? `${Math.round(num * 100)}%` : `${Math.round(num)} px`;
      app.setBackgroundOption({ [key]: num }, { rerender: false });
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
    if (target.matches?.('input[data-bg]')) {
      app.setBackgroundOption({ [target.dataset.bg]: target.checked });
      return;
    }
    if (target.matches?.('input[data-range]')) {
      const key = target.dataset.range;
      app.setBackgroundOption({ [key]: Number(target.value) }, { rerender: false });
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
    if (target.matches?.('[data-dropzone]') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      triggerFileInput();
    }
  }

  function handleDragOver(event) {
    const zone = event.target?.closest?.('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    zone.classList.add('is-dragover');
  }

  function handleDragLeave(event) {
    const zone = event.target?.closest?.('[data-dropzone]');
    if (zone) zone.classList.remove('is-dragover');
  }

  function handleDrop(event) {
    const zone = event.target?.closest?.('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    event.stopPropagation();
    zone.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) app.setBackgroundFile(file);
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

  return { render, destroy, setPickerHighlight, getShadowRoot: () => shadow };
}
