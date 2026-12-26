# YMC — кастомайзер Яндекс Музыки: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Внешний плагин-инжектор для установленной Яндекс Музыки: темы, свой фон (включая фон полноэкранного плеера) и скрытие выбранных кнопок, без изменения файлов приложения.

**Architecture:** Node-хост запускает Яндекс Музыку с локальным CDP-портом и внедряет IIFE-бандл плагина в `music-application://desktop/` через `Page.addScriptToEvaluateOnNewDocument` + `Runtime.evaluate`. Плагин живёт в Shadow DOM, настройки хранит в `localStorage`, картинку — в IndexedDB профиля приложения.

**Tech Stack:** Node.js 22+ (ESM, встроенный `WebSocket`, `node:test`), esbuild (сборка плагина), jsdom + fake-indexeddb (юнит-тесты), PowerShell (управление процессами и ярлыками), Chromium DevTools Protocol.

**Spec:** `docs/superpowers/specs/2026-12-26-yandex-music-customizer-design.md`

## Global Constraints

- Windows 10/11; установленная Яндекс Музыка не модифицируется (`resources/app.asar` и exe остаются байт-в-байт).
- Node.js >= 22; runtime-зависимостей у хоста и плагина нет. devDependencies: `esbuild`, `jsdom`, `fake-indexeddb`.
- Плагин собирается в один IIFE `dist/plugin.js` без внешних импортов.
- Ключ настроек: `ymc.settings.v1`, версия схемы `1`; IndexedDB: `ymc-assets` / store `assets` / key `background`.
- Картинка: MIME только `image/png`, `image/jpeg`, `image/webp`, `image/gif`, `image/avif`, `image/bmp`; размер ≤ 30 МБ; SVG запрещён.
- Горячая клавиша `Ctrl+Shift+Y` по `event.code === 'KeyY'`; `Esc` отменяет выбор/закрывает панель.
- Тема переопределяет токены `--ym-*` с `!important`; фон полноэкранного плеера ищется по `[class*="FullscreenPlayerDesktop_root"]`.
- Выбор кнопки: только уникальный селектор без хешированных классов; максимум 200 записей; элементы площадью > 50% вьюпорта, `html`, `body` и DOM плагина запрещены.
- Панель, подсказка выбора и подсветка — внутри Shadow DOM хоста `<ymc-customizer>` с `z-index: 2147483000`; подложка фона — `<ymc-backdrop>`.
- Отладочный порт — только `127.0.0.1`, случайный свободный; `--remote-allow-origins=http://127.0.0.1:<port>`.
- Интерфейс и сообщения пользователю — на русском.
- Каждый шаг с тестом: сначала тест (RED), затем реализация (GREEN). Коммит после каждой задачи.

## Review Focus

1. Битый/огромный/неподдерживаемый файл фона или сбой IndexedDB: текущий фон и тема не должны ломаться, в панели появляется понятная ошибка, плагин продолжает работать. Тест — в Task 3 и Task 6.
2. Повреждённые настройки/селекторы в `localStorage` (невалидный hex, мусор вместо объекта, >200 записей, CSS-инъекция через селектор): нормализуются или отбрасываются, без исключений и без исполнения чужого CSS. Тест — в Task 2 и Task 4.
3. Выбор кнопки: клик по своей панели/подложке, по контейнеру больше половины экрана, `html`/`body`; `Esc` во время выбора; выбор без панели — ничего не скрывается, режим завершается. Тест — в Task 4 и Task 7.
4. Режим «Всё приложение» и полноэкранный плеер вместе с панелью: подложка не перекрывает контент и плеер, панель и триггер остаются кликабельными и выше плеера; светлая тема + `dim=0` + `contain` читаемы. Проверка — интеграционный тест Task 9 и ручная проверка Task 10.
5. Хост: Яндекс Музыка уже запущена без плагина; повторный запуск ярлыка при активном плагине; приложение завершилось сразу; CDP-цель переподключилась; запуск с `--profile` не должен закрывать обычный экземпляр музыки пользователя. Тесты — Task 8 и Task 9.

---

## File Structure

- `package.json`, `.gitignore`, `scripts/build.mjs` — сборка и команды.
- `src/plugin/theme.js` — пресеты, цвета, генерация CSS темы.
- `src/plugin/hide.js` — селекторы, подписи, CSS скрытия, picker.
- `src/plugin/settings.js` — схема настроек, нормализация, localStorage.
- `src/plugin/background.js` — валидация картинки, IndexedDB, canvas-блюр, CSS фона.
- `src/plugin/ui-styles.js` — CSS Shadow DOM.
- `src/plugin/ui.js` — разметка панели, триггер, picker-оверлей, делегирование событий.
- `src/plugin/app.js` — контроллер `Customizer`: состояние, применение стилей, действия.
- `src/plugin/index.js` — идемпотентная точка входа.
- `src/host/args.js`, `appLocator.js`, `processControl.js`, `session.js`, `log.js`, `cdp.js`, `notify.js`, `cli.js` — хост.
- `scripts/install-shortcut.mjs` — ярлык и `launch.vbs`.
- `test/unit/*.test.js` — быстрые тесты (`npm test`).
- `test/integration/host.test.js` — сквозной тест с изолированным профилем (`npm run test:integration`).
- `README.md`.

---

### Task 1: Каркас проекта, сборка плагина, тест-раннер

**Files:**
- Create: `package.json`, `.gitignore`, `scripts/build.mjs`, `src/plugin/index.js`, `test/unit/build.test.js`
- Modify: `docs/superpowers/specs/2026-12-26-yandex-music-customizer-design.md` (уточнение про canvas-блюр)

**Interfaces:**
- Produces: `npm run build` → `dist/plugin.js` (IIFE, начинается с `/* YMC plugin` и содержит `__YMC_LOADED__`); `npm test` → `node --test test/unit/*.test.js`; `npm start` → `prestart` собирает, затем `node src/host/cli.js`.

- [ ] **Step 1: Инициализировать git и ветку.** `git init`, первый коммит с docs, затем `git switch -c feature/customizer`. Создать `.gitignore`: `node_modules/`, `dist/`, `.superpowers/`, `*.log`, `test-results/`.
- [ ] **Step 2: Написать падающий тест `test/unit/build.test.js`:** после `node scripts/build.mjs` файл `dist/plugin.js` существует, начинается с `/* YMC plugin`, содержит `__YMC_LOADED__`, и в нём нет `require(` / `import ` на верхнем уровне. Запустить `node --test test/unit/build.test.js` — FAIL (нет скрипта/файла).
- [ ] **Step 3: Создать `package.json`** (`"type":"module"`, `"private":true`, scripts: `build`, `prestart`, `start`, `pretest`, `test` (`node --test test/unit`), `test:integration` (`node --test test/integration/host.test.js`), `install-shortcut`, `uninstall-shortcut`; devDependencies: `esbuild`, `jsdom`, `fake-indexeddb`) и `scripts/build.mjs`: `esbuild.build({ entryPoints:['src/plugin/index.js'], bundle:true, format:'iife', platform:'browser', target:'chrome120', outfile:'dist/plugin.js', banner:{js:'/* YMC plugin v1.0.0 */'} })`. Временный `src/plugin/index.js` с `if (window.top === window && !window.__YMC_LOADED__) { window.__YMC_LOADED__ = true; }`. Выполнить `npm install`.
- [ ] **Step 4: Запустить тест и сборку** — PASS. Закоммитить.
- [ ] **Step 5: Уточнить в дизайн-доке**, что размытие фона делается заранее через canvas-фильтр (`createBlurredImageBlob`) и подставляется как отдельный object URL, поэтому содержимое полноэкранного плеера не размывается. Коммит.

---

### Task 2: Настройки и темы

**Files:**
- Create: `src/plugin/theme.js`, `src/plugin/settings.js`
- Test: `test/unit/theme.test.js`, `test/unit/settings.test.js`

**Interfaces:**
- `theme.js`: `PRESETS` (`[{id,name,colors:{accent,background,panel,text}}]`, id: `graphite`, `midnight`, `emerald`, `wine`, `neon`, `light`); `normalizeHex(v) -> string|null`; `hexToRgb(hex) -> {r,g,b}`; `rgbToHex({r,g,b}) -> '#rrggbb'`; `mixHex(a,b,t) -> '#rrggbb'`; `rgba(hex,alpha) -> 'rgba(r,g,b,a)'`; `isLightColor(hex) -> boolean`; `contrastText(hex) -> '#000000'|'#ffffff'`; `resolveThemeColors(theme) -> {accent,background,panel,text}|null`; `themeCss(colors) -> string`. Палитры: graphite `#f5c518/#0b0c0e/#16181c/#f2f3f5`, midnight `#7aa2ff/#0a0f1f/#131c33/#e8eeff`, emerald `#3ddc97/#07130f/#0f211b/#e6f5ef`, wine `#ff6b7a/#170a0d/#271116/#fbeaec`, neon `#c77dff/#0d0716/#1a1028/#f4eaff`, light `#5b4bdb/#f4f4f8/#ffffff/#17171f`. Дефолтный `custom` в настройках: `{accent:'#f5c518', background:'#0b0c0e', panel:'#16181c', text:'#f2f3f5'}`.
- `settings.js` (импортирует только `PRESETS`, `normalizeHex` из `theme.js`; без зависимости от `hide.js`): `SETTINGS_KEY='ymc.settings.v1'`; `createDefaultSettings() -> settings`; `normalizeSettings(raw) -> settings`; `loadSettings(storage=globalThis.localStorage) -> settings`; `saveSettings(settings, storage=globalThis.localStorage) -> boolean`. Селектор записи считается допустимым для хранения, если это строка 1..1500 символов без `{`, `}`, `<` и `</style` (полная проверка парсером — в `hiddenCss`).

- [ ] **Step 1: Тесты `theme.test.js` (RED):** `normalizeHex('#ABC') === '#aabbcc'`, `'nope' -> null`; `mixHex('#000000','#ffffff',0.5)==='#808080'`; `contrastText('#ffee00')==='#000000'`, `contrastText('#102040')==='#ffffff'`; `resolveThemeColors({mode:'original'})===null`, для `preset` возвращает цвета пресета, для `custom` — нормализованный custom. Для `themeCss(midnight)` проверить: содержит `--ym-background-color-primary-enabled-basic:#0a0f1f!important`, `--ym-background-color-primary-enabled-content:#131c33!important`, `--ym-controls-color-primary-default-enabled:#7aa2ff!important`, `--ym-controls-color-primary-on_default-enabled:#000000!important`, `--ym-controls-color-primary-text-enabled_variant:#e8eeff!important`, `--ym-controls-color-primary-outline-selected_stroke:#7aa2ff!important`, `color-scheme:dark`, `html{background-color:#0a0f1f!important}`, и не содержит `undefined`. Для `light` — `color-scheme:light`.
- [ ] **Step 2: Запустить — FAIL.** Реализовать `theme.js`: все ключевые группы токенов из дизайна; hover/pressed акцента = `mixHex(accent, contrastText(accent), .14/.28)`; производные текста через `rgba(text, ...)`, поверхности/аутлайны через `mixHex(panel, text, ...)`. Запустить — PASS.
- [ ] **Step 3: Тесты `settings.test.js` (RED):** дефолты (`theme.mode='original'`, `background.showInPlayer=true`, `showInApp=false`, `fit='cover'`, `dim=0.35`, `blur=0`, `ui.showTrigger=true`, `hide.entries=[]`); `normalizeSettings(null)` → дефолты; `dim: 5 -> 0.8`, `blur: -3 -> 0`, `blur: 99 -> 20`, `fit:'weird' -> 'cover'`; неизвестный пресет → `graphite`; невалидный custom-цвет → дефолтный; записи без валидного селектора отбрасываются, дубликаты по селектору схлопываются, срез до 200, плохой `id` заменяется непустой строкой, `label` обрезается до 80 символов; `loadSettings` с бросающим storage и с мусором возвращает дефолты; `saveSettings` возвращает `false` при исключении.
- [ ] **Step 4: Запустить — FAIL.** Реализовать `settings.js` (чистая `normalizeSettings`, глубокая копия дефолтов). Запустить — PASS. Коммит.

---

### Task 3: Фон — валидация, IndexedDB, блюр, CSS

**Files:**
- Create: `src/plugin/background.js`
- Test: `test/unit/background.test.js`

**Interfaces:**
- `ALLOWED_BACKGROUND_TYPES`, `MAX_BACKGROUND_BYTES = 30*1024*1024`.
- `validateBackgroundFile(file) -> {ok:boolean, error?:string}` (русские ошибки: неподдерживаемый формат / файл больше 30 МБ).
- `decodeImageFile(file, deps={ImageCtor, createObjectURL, revokeObjectURL}) -> Promise<{width,height}>` (отклоняет при ошибке декодирования; всегда освобождает URL).
- `createBlurredImageBlob(blob, blurPx, deps={createImageBitmap, document}) -> Promise<Blob|null>`: `blurPx <= 0` → `null`; рисует уменьшенную копию (макс. сторона 2560), `ctx.filter = blur(${blurPx}px)`, `toBlob('image/webp', .9)` (если пусто — `image/png`); при любой ошибке → `null`.
- `openAssetsDb(idb=globalThis.indexedDB)`, `saveBackgroundBlob(blob, idb)`, `loadBackgroundBlob(idb) -> Promise<Blob|null>`, `deleteBackgroundBlob(idb) -> Promise<void>` (открытие БД version 1, store `assets`).
- `backgroundCss({ background, imageUrl, blurredUrl, themeColors, prefersLight }) -> string|null`.
  Возвращает `null`, если нет `meta`/`imageUrl` или оба показа выключены. Иначе: `:root{--ymc-bg-image:url("..."); [--ymc-bg-image-blurred:url("...");] --ymc-bg-dim:rgba(0,0,0,<dim>); --ymc-bg-size:<cover|contain|100% 100%>; --ymc-bg-effective:<...>;}`, правило `[class*="FullscreenPlayerDesktop_root"]{...background-image:linear-gradient(var(--ymc-bg-dim),var(--ymc-bg-dim)),var(--ymc-bg-effective)!important;...}` при `showInPlayer`, правило `ymc-backdrop{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;...}` при `showInApp`, `html.ymc-app-bg,html.ymc-app-bg body{background-color:transparent!important;}`, а при `showInApp` — полупрозрачные токены `basic` (alpha .55), `content` (.72), `player` (.78), `header` (.45) и `vibe` на основе `themeColors` или системных (`#000/#121212` тёмная, `#f5f5f5/#ffffff` светлая). `blurredUrl` имеет приоритет над `imageUrl`.
- [ ] **Step 1: Тесты (RED):** валидация png/jpeg ок, svg/text/31 МБ отклонены; `decodeImageFile` резолвит 64×32 и реджектит при `onerror`, вызывает revoke; `createBlurredImageBlob(blob, 0)` → null, при стабе canvas возвращает Blob и ставит `ctx.filter==='blur(12px)'`, при ошибке → null; IndexedDB (fake-indexeddb): save→load возвращает Blob с тем же размером/типом, delete→null; `backgroundCss` возвращает null без meta/при выключенных показах; с `showInPlayer` содержит селектор `FullscreenPlayerDesktop_root`, `background-size:cover`, `var(--ymc-bg-dim)`; с `showInApp` + `fit:'contain'` содержит `ymc-backdrop`, `contain`, `html.ymc-app-bg`, `rgba(10,15,31,0.55)` для midnight; при `blurredUrl` использует `--ymc-bg-image-blurred`; при prefer light без темы — `rgba(245,245,245,0.55)`.
- [ ] **Step 2: Запустить — FAIL.** Реализовать `background.js`. Запустить — PASS. Коммит.

---

### Task 4: Скрытие кнопок — селекторы, CSS, picker

**Files:**
- Create: `src/plugin/hide.js`
- Test: `test/unit/hide.test.js`

**Interfaces:**
- `inferLabel(el) -> string`: `aria-label` → `title` → нормализованный `innerText`/`textContent` (до 40 символов + `…`) → `el.tagName.toLowerCase()`.
- `generateSelector(el, doc=el.ownerDocument) -> string`: без классов; приоритет: (1) `#id`, если id из `[A-Za-z][\w-]{1,40}` и уникален; (2) `tag[aria-label="..."]`, иначе `title`, `name`, `placeholder`, `data-testid`, `alt` — если уникален; (3) уникальный предок с id/атрибутом + путь из `tag:nth-of-type(n)` вниз; (4) полный путь `body > tag:nth-of-type(n) > ...`. Экранировать `\` и `"` в значениях атрибутов; длина ≤ 1500; результат всегда уникален (`querySelectorAll(sel).length === 1`).
- `isValidSelector(selector, doc=globalThis.document) -> boolean`: строка 1..1500, без `{`, `}`, `<`, `</style`, успешно парсится `doc.querySelector`.
- `hiddenCss(entries, doc=globalThis.document) -> string`: только `enabled !== false` и валидные селекторы, каждая строка `selector{display:none!important;}`.
- `isForbiddenTarget(el, doc=document, ignore=()=>false, win=globalThis.window) -> boolean`: true для `html`/`body`, `ignore(el)`, элемента с площадью > 50% вьюпорта (`win.innerWidth`/`innerHeight`, по умолчанию 1280×800).
- `resolvePickTarget(target, doc=document, ignore=()=>false, win=globalThis.window) -> Element|null`: подняться к ближайшему `button, a, [role=button], [role=menuitem], [role=tab], [role=switch], [role=checkbox], [role=radio], input, select, summary, [tabindex="0"]` (но не выше `body`); если нет — сам элемент; вернуть `null`, если `isForbiddenTarget`.
- `startPicker({doc, win, ignore=()=>false, onHover, onPick, onCancel}) -> stop()`: capture-слушатели `pointermove`, `click`, `keydown` на `doc`. `pointermove` → `onHover(el|null)`; клик по разрешённому элементу: `preventDefault`+`stopPropagation`, `stop()`, `onPick(el)`; клик по запрещённому игнорируется; `Escape` → `preventDefault`, `stop()`, `onCancel()`. `stop()` идемпотентен и снимает слушатели.
- [ ] **Step 1: Тесты (RED, jsdom):** уникальная `aria-label` → `button[aria-label="Мне нравится"]`; две одинаковые кнопки в разных контейнерах → селекторы разные, каждый уникален, без классов; кавычки/обратная косая в aria-label экранируются и селектор находится; кнопка без атрибутов → `body > ... :nth-of-type(...)`; `isValidSelector('button{display:none}') === false`, `isValidSelector('a[href="x"]') === true`; `hiddenCss` отфильтровывает выключенные и невалидные; `resolvePickTarget` для `<span>` внутри `<button>` возвращает кнопку, для гигантского div — null, для `document.body` — null; picker: pointermove вызывает onHover, клик вызывает onPick и снимает слушатели, Esc вызывает onCancel, клик по ignore-элементу не вызывает onPick.
- [ ] **Step 2: Запустить — FAIL.** Реализовать `hide.js`. Запустить — PASS. Коммит.

---

### Task 5: Контроллер плагина и панель: каркас, горячая клавиша, тема

**Files:**
- Create: `src/plugin/app.js`, `src/plugin/ui.js`, `src/plugin/ui-styles.js`
- Test: `test/unit/app-ui.test.js`
- Modify: `src/plugin/index.js`

**Interfaces:**
- `app.js`: `export class Customizer { constructor(deps = {}) }` — deps: `{ doc=document, win=window, storage=localStorage, idb=indexedDB, ImageCtor=Image, createObjectURL, revokeObjectURL, blurFactory, version='1.0.0' }`. Публичные методы: `async init()`, `destroy()`, `getViewState()`, `openPanel(tab)`, `closePanel()`, `togglePanel()`, `setTab(tab)`, `selectOriginalTheme()`, `selectPreset(id)`, `setCustomColor(key, value)`, `setBackgroundOption(patch, {rerender=true}={})`, `async setBackgroundFile(file)`, `async removeBackground()`, `startPicking()`, `cancelPicking()`, `toggleEntry(id)`, `removeEntry(id)`, `clearEntries()`, `resetAll()`, `setShowTrigger(bool)`. Внутри создаёт `style#ymc-theme`, `style#ymc-bg`, `ymc-backdrop` в `<body>` (в конце), `new Customizer` доступен как `window.__YMC_APP__` только в `index.js`.
  `getViewState() -> { panelOpen, picking, activeTab, theme, colors, presets: PRESETS, background, imageUrl, entries, showTrigger, message, version, appBgActive }`.
- `ui.js`: `export function createUi(app) -> { render(), destroy(), setPickerHighlight(rect|null), getShadowRoot() }`. Создаёт `<ymc-customizer>` в конце `document.documentElement`, `attachShadow({mode:'open'})`, внутри `<style>` + разметка. `setPickerHighlight(rect)` двигает `[data-pick-box]` (fixed, 2px accent, borderRadius 6px, pointer-events none), скрывает при null.
- `index.js`: guard `window.top === window && !window.__YMC_LOADED__`; при `document.readyState === 'loading'` ждать `DOMContentLoaded`, иначе стартовать сразу; `const app = new Customizer(); window.__YMC_APP__ = app; await app.init()`; ошибки — `console.error('[YMC] ...')`, не пробрасывать наружу.
- [ ] **Step 1: Тесты `app-ui.test.js` (RED, jsdom + fake-indexeddb):**
  - после `await app.init()` в документе есть `ymc-customizer` с открытым shadowRoot, триггер `[data-trigger]`, панель `[data-panel]`; `app.getViewState().panelOpen === false`.
  - `keydown Ctrl+Shift+Y` (`code:'KeyY', ctrlKey:true, shiftKey:true`) открывает панель, повторное нажатие закрывает; `Escape` закрывает; клик по `[data-action="close"]` закрывает.
  - клик по карточке пресета `[data-action="preset"][data-preset="midnight"]`: `style#ymc-theme` содержит `#0a0f1f`, `app.getViewState().theme.mode === 'preset'`; клик «Как в приложении» (`[data-action="theme-original"]`) удаляет стиль.
  - изменение `input[data-color="accent"]` на `#00ff88`: режим `custom`, стиль содержит `#00ff88`; ввод невалидного hex в `[data-hex="accent"]` + `change` не меняет цвет и возвращает прежнее значение в поле; валидный `#123456` применяется.
  - сохранение: после создания второго экземпляра `Customizer` с тем же `storage` и `init()` тема применяется (проверить `style#ymc-theme`).
- [ ] **Step 2: Запустить — FAIL.** Реализовать `ui-styles.js` (тёмное стекло, триггер слева, панель 388 px, вкладки «Тема/Фон/Кнопки», карточки пресетов, color-rows, футер, оверлей picker), `ui.js` (рендер + делегирование; экранирование `esc()`), `app.js` (загрузка настроек, применение темы, открытие/закрытие, горячая клавиша, drag/drop preventDefault при открытой панели), обновить `index.js`. Запустить — PASS. Коммит.

---

### Task 6: Вкладка «Фон» и интеграция в контроллер

**Files:**
- Modify: `src/plugin/app.js`, `src/plugin/ui.js`, `src/plugin/ui-styles.js`
- Test: `test/unit/background-ui.test.js` (новый)

**Interfaces:**
- UI: вкладка «Фон»: `[data-dropzone]` (клик открывает скрытый `input[type=file][data-file-input]`, drag/drop), превью `img[data-bg-preview]`, кнопки `[data-action="bg-remove"]`, `[data-action="bg-replace"]`, чекбоксы `[data-bg="showInPlayer"]`, `[data-bg="showInApp"]`, сегменты `[data-action="fit"][data-fit="cover|contain|stretch"]`, range `[data-range="dim"]` (0..0.8, шаг .01) и `[data-range="blur"]` (0..20, шаг 1), вывод значений `[data-range-value="dim|blur"]`, блок `.notice[data-notice]`.
- App: `setBackgroundOption(patch, {rerender=true}={})` — нормализует, применяет тему+фон, сохраняет, при необходимости `ui.render()`. `setBackgroundFile(file)`: `validateBackgroundFile` → `decodeImageFile` → `saveBackgroundBlob` → `meta={name,type,size,width,height}` → object URL → при `blur>0` `blurFactory` (по умолчанию `createBlurredImageBlob`) → `apply()` → `saveSettings()` → `ui.render()`; ошибки → `message = {type:'error', text}`, `ui.render()`, прежний фон не меняется. `removeBackground()` удаляет blob/URL/meta, применяет, сохраняет. При изменении `blur`: синхронно применить/сохранить, асинхронно пересобрать blurred URL с номером поколения (устаревшие результаты игнорировать), по завершении обновить CSS и (если вкладка «Фон») превью.
- [ ] **Step 1: Тесты (RED):**
  - валидный PNG (File с type `image/png`; `ImageCtor`-заглушка вызывает `onload` с `naturalWidth=64, naturalHeight=32`; `createObjectURL` возвращает `blob:test-1`): после `setBackgroundFile(file)` `meta.width===64`, `style#ymc-bg` содержит `FullscreenPlayerDesktop_root` и `blob:test-1`, `html` не имеет `ymc-app-bg`, `ymc-backdrop` в body; превью в панели `src==='blob:test-1'`.
  - `setBackgroundOption({showInApp:true})`: `html.classList.contains('ymc-app-bg')`, CSS содержит `ymc-backdrop` и `rgba(0,0,0,0.35)`/alpha из настроек; `showInPlayer:false, showInApp:false` → `style#ymc-bg` удалён, класса нет.
  - `fit:'stretch'` → `100% 100%` в CSS; `dim:0.6` → `rgba(0,0,0,0.6)`.
  - файл `text/plain` → `notice` с ошибкой, `imageUrl`/`style#ymc-bg` не изменились, blob не сохранён; отклонённый `decodeImageFile` → ошибка, старый фон остался.
  - `removeBackground()` → стиль фона удалён, `hasImage=false`, blob в fake-indexeddb отсутствует, превью нет.
  - смена blur через range `input` обновляет `[data-range-value="blur"]` и вызывает `blurFactory`; при `blurFactory`, возвращающем `blob:blurred`, CSS содержит `blob:blurred`.
  - при перезагрузке (новый `Customizer` с тем же storage/idb и `createObjectURL` → `blob:test-2`) фон восстанавливается из IndexedDB.
- [ ] **Step 2: Запустить — FAIL.** Реализовать обработчики вкладки и методы. Запустить — PASS. Коммит.

---

### Task 7: Вкладка «Кнопки», picker и сборка `dist/plugin.js`

**Files:**
- Modify: `src/plugin/app.js`, `src/plugin/ui.js`, `src/plugin/ui-styles.js`, `src/plugin/index.js`
- Test: `test/unit/hide-ui.test.js` (новый), `test/unit/build.test.js`

**Interfaces:**
- UI «Кнопки»: `[data-action="pick-start"]`, `[data-action="clear-entries"]`, список `[data-entry-id]` с `[data-action="entry-toggle"]`, `[data-action="entry-delete"]`, подписью `.entry-label`, кодом `.entry-selector`; hint «Пока ни одна кнопка не скрыта». В Shadow DOM: `[data-pick-hint]`, `[data-pick-box]`.
- App picker: `startPicking()` — закрывает панель, `picking=true`, `ui.render()`, вызывает `startPicker({doc, win, ignore: el => el === host || host.contains(el) || el.closest?.('ymc-customizer,ymc-backdrop') || el === backdrop, onHover: el => ui.setPickerHighlight(rect(el)), onPick: el => finishPick(el), onCancel: cancelPicking})`. `finishPick(el)`: `selector=generateSelector(el, doc)`, `label=inferLabel(el)`; если селектор уже есть — включить запись; иначе добавить `{id: crypto.randomUUID(), label, selector, enabled:true, createdAt: Date.now()}` (не более 200); `applyHidden()`, `saveSettings()`, `picking=false`, `panelOpen=true`, `activeTab='buttons'`, `message={type:'success', text:'Кнопка скрыта: …'}`, `ui.render()`. `cancelPicking()` — `picking=false`, `panelOpen=true`, `activeTab='buttons'`, `ui.render()`. `toggleEntry(id)`, `removeEntry(id)`, `clearEntries()` меняют записи, `applyHidden()`, сохраняют, рендерят. `applyHidden()` создаёт/удаляет `style#ymc-hidden` в `<head>` с `hiddenCss(entries, doc)`.
- [ ] **Step 1: Тесты (RED):**
  - добавить в body кнопку `<button aria-label="Спрятать меня">`; `app.startPicking()` → панель закрыта, `picking=true`, в shadow виден `[data-pick-hint]`; `pointermove` над кнопкой → `[data-pick-box]` не `display:none`; клик по кнопке → `picking=false`, панель открыта на вкладке `buttons`, в списке запись с подписью «Спрятать меня», `style#ymc-hidden` содержит `display:none!important` и селектор, `getComputedStyle(button).display === 'none'` (jsdom может не считать style-тег — проверять текст `style#ymc-hidden` и наличие селектора; в integration — computed).
  - клик `[data-action="entry-toggle"]` → запись `enabled=false`, CSS без селектора; повторный клик → скрыта снова. `[data-action="entry-delete"]` → запись исчезла, CSS пуст/стиль удалён.
  - `Escape` в режиме выбора → `picking=false`, панель открыта, записей нет, `style#ymc-hidden` отсутствует.
  - клик по кнопке, вложенной в наш `ymc-customizer`/`ymc-backdrop`, игнорируется; гигантский div (застать `getBoundingClientRect` = 1200×700) игнорируется.
  - сохранение: новая инстанция `Customizer` с тем же storage после `init()` применяет `style#ymc-hidden`.
  - `index.js` собирается в `dist/plugin.js` (тест из Task 1 проходит); `npm test` зелёный.
- [ ] **Step 2: Запустить — FAIL.** Реализовать. Запустить `npm test` — PASS. Коммит.

---

### Task 8: Хост — аргументы, поиск приложения, запуск, сессии, логи, CDP

**Files:**
- Create: `src/host/args.js`, `src/host/appLocator.js`, `src/host/processControl.js`, `src/host/session.js`, `src/host/log.js`, `src/host/cdp.js`, `src/host/notify.js`, `src/host/cli.js` (оркестрация — Task 9)
- Test: `test/unit/host.test.js`

**Interfaces:**
- `args.js`: `parseArgs(argv) -> { profile, port, app, attach, noRestart, stateDir, hidden, timeout, help }`; `--port`/`--attach` целые 1..65535, `--timeout` целое ≥ 1000 (по умолчанию 30000); неизвестный флаг → throw Error с текстом.
- `appLocator.js`: `findYandexMusic(env=process.env, fsImpl=fs) -> { exePath, dir }`; порядок: `env.YMC_YM_PATH` (файл или папка с exe), `%LOCALAPPDATA%/Programs/YandexMusic`, `%PROGRAMFILES%/YandexMusic`, `%PROGRAMFILES(X86)%/YandexMusic`; в папке должен быть `resources/app.asar` и самый большой `.exe` (> 20 МБ, не `Uninstall*`). Нет — Error «Яндекс Музыка не найдена…».
- `processControl.js`: `buildLaunchArgs({ exePath, port, profile }) -> string[]` = `['--remote-debugging-port=<port>', '--remote-allow-origins=http://127.0.0.1:<port>', ...(profile ? ['--user-data-dir=<profile>'] : [])]`; `getFreePort() -> Promise<number>`; `closeRunningInstances({ exePath, profileDir, timeoutMs=3000 }) -> Promise<{matched:number}>` — PowerShell через `-NoProfile -NonInteractive -EncodedCommand` (UTF-16LE base64), `$ProgressPreference='SilentlyContinue'`, фильтр по `ExecutablePath -ieq exePath`; при `profileDir` дополнительно `CommandLine -like "*user-data-dir=<profileDir>*"`; закрыть главные окна (`CloseMainWindow()`), подождать, затем `Stop-Process -Force`; `launchApp({ exePath, port, profile }) -> ChildProcess` (`spawn(exePath, buildLaunchArgs(...), {stdio:'ignore'})`); `focusExisting({exePath, profile})` — запустить exe без отладочных флагов (detached, stdio ignore, unref).
- `session.js`: `createSessionStore(stateDir)` → `{ lockPath, read(), isActive(), acquire({port, profile, exePath}), release(), remove() }`; lock `{pid, port, profile, exePath, startedAt}`; активен, если процесс `pid` жив (`process.kill(pid,0)`) и порт отвечает (`GET http://127.0.0.1:<port>/json/version`, timeout 1.5 c); при недоступном порте, но живом pid — тоже активен (запуск ещё идёт). Запись атомарная (tmp + rename). `isProcessAlive(pid, killImpl=process.kill)` экспортируется для тестов.
- `log.js`: `createLogger(stateDir, {consoleImpl=console}) -> { log(msg), error(msg), path }`; файл `host.log`, строки `[ISO] msg`, ротация при > 256 КБ (оставить последние 128 КБ); ошибки записи не бросать.
- `cdp.js`: `fetchPageTarget(port, {fetchImpl=fetch, timeoutMs=1500}) -> Promise<target|null>` (type `page`, url начинается с `music-application://desktop`); `waitForPageTarget(port, {timeoutMs, shouldContinue, pollMs=250, fetchImpl})`; `connectCdp(wsUrl, {WebSocketImpl=globalThis.WebSocket, timeoutMs=8000}) -> Promise<{send(method, params), close(), closed: Promise<void>}>` (ошибки CDP reject; `closed` резолвится при закрытии WS); `injectSource(client, source)` = `Page.enable` → `Page.addScriptToEvaluateOnNewDocument({source})` → `Runtime.evaluate({expression: source, awaitPromise:false})`; `supervise({port, source, log, shouldContinue, pollMs=250, timeoutMs=30000, fetchImpl, WebSocketImpl, abortSignal})`: ждёт цель, подключается, внедряет, при закрытии WS и пока `shouldContinue()` — переподключается; если первая цель не появилась до таймаута/`shouldContinue()===false` — throw; `stop()` через `abortSignal`.
- [ ] **Step 1: Тесты `host.test.js` (RED):** `parseArgs` (дефолты, все флаги, ошибки диапазонов/неизвестный флаг); `findYandexMusic` на временной папке с fake-структурой (создать `resources/app.asar`, два exe > 20 МБ? — использовать порог-параметр `minExeBytes` для теста, дефолт 20 МБ; выбрать больший, игнорировать `Uninstall.exe`); `buildLaunchArgs` точный массив с/без profile; `isProcessAlive` с фейковым killImpl; `createSessionStore` на temp dir: acquire создаёт файл, второй acquire возвращает `{acquired:false, existing}` при живом pid (подставить свой `pid` и `killImpl`/`probeImpl` через deps), release удаляет, битый JSON перезаписывается; логгер пишет строки и ротирует; `fetchPageTarget` с fake fetch выбирает нужную цель/возвращает null; `connectCdp` с фейковым WebSocket отвечает на `Page.enable`, `send` резолвит по id и реджектит на error.
- [ ] **Step 2: Запустить — FAIL.** Реализовать модули (CLI-оркестрация минимальная заглушка или в Task 9). Запустить — PASS. Коммит.

---

### Task 9: CLI-оркестрация и интеграционный тест на изолированном профиле

**Files:**
- Create/Modify: `src/host/cli.js` (полная реализация), `src/host/notify.js`
- Create: `test/integration/host.test.js`

**Interfaces:**
- `cli.js`: `export async function main(argv, deps={})` и автозапуск при `import.meta.url === pathToFileURL(process.argv[1]).href`. Поток: parseArgs → help; stateDir (`--state-dir`/env `YMC_STATE_DIR`/`%LOCALAPPDATA%/YandexMusicCustomizer`); логгер; `--attach` → supervise на порту без запуска; иначе: существующий активный lock → `focusExisting` (если профиль не задан) и выход 0; найти exe; если профиль не задан и есть запущенные процессы: `--no-restart` → ошибка, иначе `closeRunningInstances`; выбрать порт; записать lock ДО запуска; прочитать `dist/plugin.js`; `launchApp`; `supervise` с `shouldContinue = () => !childExited && !aborted`; при ошибке старта — закрыть дочерний процесс (если жив), удалить lock, лог, `stderr`/MessageBox; после выхода приложения — release lock и выход 0. SIGINT/SIGTERM → abort, release, выход 0 (запущенное приложение не убивать). `notify.js`: `showMessageBox(text)` через PowerShell `PresentationFramework` (только при `--hidden`).
- [ ] **Step 1: Написать интеграционный тест `test/integration/host.test.js`:** временные `profileDir` и `stateDir` в `os.tmpdir()`, порт 9388, `spawn(process.execPath, ['src/host/cli.js','--profile',profileDir,'--port','9388','--state-dir',stateDir,'--timeout','45000'])` с env `YMC_NO_DIALOG=1`. Ждём `session.json` и CDP-цель (до 45 с); подключаемся собственным CDP-клиентом из `src/host/cdp.js`. Проверки:
  1. В странице есть `ymc-customizer`; `window.__YMC_APP__.getViewState().panelOpen === false`.
  2. `selectPreset('midnight')` → `document.querySelector('#ymc-theme').textContent` содержит `#7aa2ff`; `selectOriginalTheme()` → стиля нет.
  3. Картинка: в `Runtime.evaluate` создать `File` из base64 PNG 1×1 (`iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=`), `await app.setBackgroundFile(file)`; проверить `hasImage`, `#ymc-bg` содержит `FullscreenPlayerDesktop_root`; добавить в body `<div class="FullscreenPlayerDesktop_root___8vo1">`, `getComputedStyle(el).backgroundImage` содержит `blob:`; `await app.setBackgroundOption({showInApp:true})` → `html.classList.contains('ymc-app-bg')`, `ymc-backdrop` display block; `setBackgroundOption({showInApp:false, fit:'contain', dim:0.6})` → CSS содержит `contain` и `rgba(0,0,0,0.6)`.
  4. Picker: добавить `<button aria-label="Интеграционная кнопка">`; `app.startPicking()`; `btn.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))`; запись появилась, `getComputedStyle(btn).display === 'none'`; `app.toggleEntry(id)` → display не none; `app.toggleEntry(id)` → none.
  5. `selectPreset('emerald')`, затем `Page.reload`; ждать повторного появления `ymc-customizer` (до 15 с); проверить, что `#ymc-theme` содержит `#3ddc97`, запись скрытия сохранена, кнопка снова `display:none`.
  6. Повторный запуск CLI с теми же `--state-dir`/`--profile` завершается за ≤ 5 с, код 0; первый CDP-порт продолжает отвечать.
  7. Закрыть экземпляр через `closeRunningInstances({exePath, profileDir})`; дождаться выхода хост-процесса (≤ 10 с), код 0, `session.json` удалён. В `finally` — добить процессы по profileDir и удалить временные папки.
  Также проверить SHA-256 `resources/app.asar` и exe до/после — не изменились.
- [ ] **Step 2: Запустить `npm run test:integration` — FAIL** (нет CLI). Реализовать `cli.js`, `notify.js`. Запустить — PASS (если падает на конкретном шаге — отладить через `host.log` и CDP, не ослабляя проверки). Коммит.

---

### Task 10: Ярлык, README, финальная проверка на реальном профиле

**Files:**
- Create: `scripts/install-shortcut.mjs`, `README.md`
- Modify: `package.json` (если нужно), `.gitignore`

**Interfaces:**
- `scripts/install-shortcut.mjs`: команды `install`/`uninstall` (аргумент `process.argv[2]`, по умолчанию `install`). `buildVbs({ nodeExe, cliJs, projectRoot }) -> string` (экспортируется для теста): `Set sh = CreateObject("WScript.Shell)`, `sh.CurrentDirectory = "<root>"`, `sh.Run """<node>"" ""<cli>""", 0, False`; кавычки внутри VBS удваиваются. `install`: собрать плагин, найти Яндекс Музыку, записать `%LOCALAPPDATA%/YandexMusicCustomizer/launch.vbs` в UTF-16LE с BOM, через PowerShell `WScript.Shell` создать ярлыки «Яндекс Музыка — Customizer.lnk» на рабочем столе и в `%APPDATA%/Microsoft/Windows/Start Menu/Programs`, `TargetPath=%SystemRoot%/System32/wscript.exe`, `Arguments=//B //Nologo "<vbs>"`, `IconLocation=<YM>/resources/assets/icon.ico,0`, `Description=Яндекс Музыка с плагином Customizer`. `uninstall`: удалить оба ярлыка и `launch.vbs`.
- Тест в `test/unit/host.test.js` (или `shortcut.test.js`): `buildVbs` с путями, содержащими пробелы/кавычки/кириллицу, содержит утроенные кавычки корректно; `install-shortcut.mjs` не запускается в юнит-тестах.
- [ ] **Step 1: Тест `buildVbs` — RED → реализация → GREEN.** Запустить `npm run install-shortcut`; проверить существование ярлыков и `launch.vbs`.
- [ ] **Step 2: README (русский):** что это, требования (Windows, установленная Яндекс Музыка, Node 22+), установка (`npm install`, `npm run install-shortcut`), запуск через ярлык/`npm start`, управление (`Ctrl+Shift+Y`, вкладка, `Esc`), три вкладки и что делают, где хранятся настройки/картинка, как удалить (ярлык + папка; `npm run uninstall-shortcut`), ограничения (локальный отладочный порт, фоновый Node-процесс, `app.asar`/exe не меняются, обновления Яндекс Музыки не ломают тему/фон, но скрытый элемент может потребоваться выбрать заново), отладка (`host.log`, `--profile`, `--port`, `--attach`, `--no-restart`), тесты (`npm test`, `npm run test:integration`).
- [ ] **Step 3: Проверка на реальном профиле пользователя.** Закрыть текущую Яндекс Музыку хостом (ярлык/`npm start`), дождаться окна, подключиться CDP-скриптом и снять скриншот панели. Проверить: панель и триггер видны и не ломают интерфейс; тема применяется (визуально + вычисленные токены); полноэкранный плеер (открыть кнопкой с `aria-label`/`title`, содержащим «весь экран»/«Полный экран», либо через найденный в DOM контрол) — фон заменён картинкой-заглушкой (сгенерировать тестовую PNG), `dim/fit/contain/blur` визуально проверены; «Всё приложение» — фон виден, панели читаемы, панель/триггер кликабельны; picker на реальной кнопке (например, в плеере) скрывает её и возвращает; после проверки вернуть «Как в приложении», удалить тестовый фон/записи, скрыть тестовые изменения (или `resetAll`), вернуть `showTrigger`. Если вёрстка фона всего приложения/плеера требует правок — внести точечные CSS-правила в `background.js`/`ui-styles.js`, покрыть тестом и повторить.
- [ ] **Step 4: Проверить хеши `app.asar` и exe** до/после равны; `npm test` и `npm run test:integration` зелёные; `git status` чистый; коммит. Оставить Яндекс Музыку запущенной через плагин с настройками по умолчанию.

---

## Execution Notes

- PowerShell в этом окружении не имеет `bash` в PATH; Git Bash лежит в `C:\Program Files\Git\bin\bash.exe`. Для подкоманд skills можно вызывать его явно, но скрипты плана рассчитаны на `npm`/`node`.
- Рабочая папка изначально не git-репозиторий; Task 1 создаёт его. Если `git commit` требует identity — задать локально `user.name`/`user.email` или использовать `-c user.name=... -c user.email=...`.
- Временный профиль для интеграционного теста создаётся с нуля; обычный запуск пользователя использует стандартный `%APPDATA%/YandexMusic`.
