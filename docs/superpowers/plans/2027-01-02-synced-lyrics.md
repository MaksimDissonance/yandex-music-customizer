# Синхронизированный текст из LRCLIB — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** В полноэкранном плеере Яндекс Музыки показывать синхронизированный с песней текст для треков, у которых нет родной «Текстомузыки»: LRCLIB (LRC с таймкодами) → обычный текст с приблизительными таймкодами (LRCLIB plain / lyrics.ovh) → «Текст не найден»; кэш на трек и фоновый прогрев треков плейлиста.

**Architecture:** Три новых модуля плагина: `lyrics.js` (чистые парсеры LRC, оценка таймингов, скоринг, ключи, часы воспроизведения), `lyrics-source.js` (сервис загрузки LRCLIB/lyrics.ovh + кэш в IndexedDB `ymc-assets`), `lyrics-ui.js` (кнопка и панель в полноэкранном плеере, синхронизация по `value` таймкода плеера с интерполяцией), плюс `lyrics-prefetch.js` (фоновый прогрев строк плейлиста). `app.js` подключает их в `init/destroy`, в `_beginTrack` и в `_isOwnElement`.

**Tech Stack:** JavaScript ESM, esbuild (существующий `scripts/build.mjs`), node:test + jsdom + fake-indexeddb, DOM приложения Яндекс Музыки (без родного API плеера).

**Spec:** `docs/superpowers/specs/2027-01-02-synced-lyrics-design.md`

## Global Constraints

- Оригинальные `app.asar`/exe Яндекс Музыки не изменяются; только плагин в рендерере.
- Новых npm-зависимостей нет; новых пользовательских настроек нет; UI-строки на русском.
- Genius не используется (403, нет таймкодов); источники: `LRCLIB` (`https://lrclib.net/api/search`) и `lyrics.ovh` (`https://api.lyrics.ovh/v1/{artist}/{title}`).
- Селекторы приложения — по подстрокам имён классов/атрибутам, как в остальном плагине: `[class*="FullscreenPlayerDesktop_root"]`, `[class*="FullscreenPlayerDesktopControls_root"]`, `[class*="FullscreenPlayerDesktopContent_root"]`, `[class*="syncLyricsButton"]`, `[class*="PlayQueue_root"]`, `input[aria-label="Управление таймкодом"]`, `button[aria-label="Пауза"]`, `button[aria-label="Воспроизведение"]`, `button[aria-label="Нравится"]`.
- Кэш: IndexedDB `ymc-assets` (существующие `saveAssetBlob/loadAssetBlob`), ключ `lyrics:v1:<artist|title>`, значение — JSON-строка (не Blob).
- Кэш-ключ — нормализованные `artist|title` (без trackId); `notFound` живёт 24 ч; `error` не кэшируется; `force:true` игнорирует кэш.
- Панель только в полноэкранном плеере; если есть родная кнопка `syncLyricsButton` — наша кнопка/панель не показываются. Состояние «открыта» — в памяти до перезагрузки страницы, по умолчанию закрыта.
- Сетевые запросы идут только если в документе есть разметка плеера (`input[aria-label="Управление таймкодом"]` или `[class*="FullscreenPlayerDesktop_root"]`) — существующие юнит-тесты с треками и мок-fetch не должны уходить в сеть.
- Коммитить только перечисленные в задаче файлы (`git add -- <paths>`), не `git add -A`.

## Review Focus

- Трек без текста нигде (LRCLIB пусто, lyrics.ovh 404) → панель «Текст не найден», «Повторить» сразу делает свежий запрос в обход 24-часового негативного кэша.
- LRCLIB упал/500, а lyrics.ovh отдал обычный текст → показываем приблизительный текст с пометкой, а не ошибку; если упали оба → «Не удалось загрузить текст» + «Повторить», ошибка не кэшируется.
- Смена трека/перемотка/пауза при открытой панели → активная строка следует за новым треком/временем, поздний ответ от старого трека игнорируется.
- Длительность появилась позже или отличается >2 c (таймкод `max` обновился после смены трека; в строке плейлиста её нет) → перезапрос/пересчёт таймингов, а не вечный неверный кэш.
- Перерисовка полноэкранного плеера, открытие очереди, трек с родной «Текстомузыкой», закрытие/повторное открытие плеера → кнопка/панель корректно возвращаются/скрываются без петли мутаций (мигания), состояние «открыта» помнится в рамках сессии.

---

### Task 1: `src/plugin/lyrics.js` — парсинг, оценка таймингов, ключи, часы

**Files:**
- Create: `src/plugin/lyrics.js`
- Test: `test/unit/lyrics.test.js`

**Interfaces:**
- Consumes: ничего.
- Produces (имена и сигнатуры, на них опираются задачи 2–4):
  - `normalizeLyricsText(value: string) -> string` — нижний регистр, `ё→е`, удалить `(...)`/`[...]`, не-буквы/цифры → пробел, схлопнуть пробелы, trim.
  - `lyricsCacheKey(track: {artist?: string, title?: string}) -> string` — `` `${normalizeLyricsText(artist)}|${normalizeLyricsText(title)}` ``.
  - `parseLrc(text: string) -> { synced: boolean, offsetMs: number, lines: Array<{timeMs:number,text:string}> }`.
  - `parsePlainLyrics(text: string) -> string[]`.
  - `estimateTimings(lines: string[], durationSec: number|null) -> Array<{timeMs:number|null,text:string}>`.
  - `rankCandidates(candidates: object[], track: {artist?:string,title?:string}, durationSec?: number|null) -> object[]` — новые объекты-ссылки в порядке убывания оценки; кандидаты с `nameScore < 0.5` отбрасываются.
  - `pickLineIndex(lines: Array<{timeMs:number|null}>, timeMs: number) -> number` — индекс последней строки с `timeMs <= timeMs`, иначе -1; строки с `timeMs == null` игнорируются.
  - `estimatePlaybackMs({ timeMs: number, at: number, playing: boolean }, now: number) -> number` — `timeMs + (playing ? Math.min(1000, Math.max(0, now - at)) : 0)`. Якорь `timeMs` — оценка позиции на момент `at`; при паузе UI замораживает текущую оценку, а не округляет её до секунды.

- [ ] **Step 1: Написать падающие тесты `test/unit/lyrics.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLyricsText, lyricsCacheKey, parseLrc, parsePlainLyrics, estimateTimings,
  rankCandidates, pickLineIndex, estimatePlaybackMs,
} from '../../src/plugin/lyrics.js';

test('parseLrc parses timestamps, fractions, multiple stamps, metadata and offset', () => {
  const lrc = '[ar:Artist]\n[offset:500]\n[00:10.00]Первая строка\n[00:12.5]Вторая\n[00:20.00][01:05.25]Припев <00:21.00>слово\n\n[00:30.00]\n';
  const parsed = parseLrc(lrc);
  assert.equal(parsed.synced, true);
  assert.equal(parsed.offsetMs, 500);
  assert.deepEqual(parsed.lines, [
    { timeMs: 9500, text: 'Первая строка' },
    { timeMs: 12000, text: 'Вторая' },
    { timeMs: 19500, text: 'Припев слово' },
    { timeMs: 64250, text: 'Припев слово' },
  ]);
});

test('parseLrc returns synced false for text without timestamps', () => {
  assert.deepEqual(parseLrc('просто текст\nбез таймкодов'), { synced: false, offsetMs: 0, lines: [] });
  const positiveOffset = parseLrc('[offset:200]\n[00:00.10]рано');
  assert.equal(positiveOffset.lines[0].timeMs, 0);
});

test('parsePlainLyrics splits lines and drops blanks', () => {
  assert.deepEqual(parsePlainLyrics(' a \r\n\r\n b \n  c  '), ['a', 'b', 'c']);
});

test('estimateTimings spaces lines inside the track', () => {
  const timed = estimateTimings(['a'.repeat(20), 'b'.repeat(40)], 200);
  assert.deepEqual(timed, [
    { timeMs: 8000, text: 'a'.repeat(20) },
    { timeMs: 70000, text: 'b'.repeat(40) },
  ]);
  assert.deepEqual(estimateTimings(['a', 'b'], null), [{ timeMs: null, text: 'a' }, { timeMs: null, text: 'b' }]);
});

test('lyricsCacheKey normalizes artist and title and ignores parentheticals', () => {
  const a = lyricsCacheKey({ artist: 'SODA LUV', title: 'ЯЛРС (prod. by YG Woods, 8keey)' });
  const b = lyricsCacheKey({ artist: 'soda luv', title: 'Ялрс' });
  assert.equal(a, 'soda luv|ялрс');
  assert.equal(a, b);
  assert.equal(normalizeLyricsText('Ёжик, feat. Кто-то [Remix]!'), 'ежик кто то');
});

test('rankCandidates prefers same title, matching artist and duration', () => {
  const track = { artist: 'SODA LUV', title: 'ЯЛРС' };
  const good = { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130 };
  const wrongDur = { trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 170 };
  const other = { trackName: 'Другая песня', artistName: 'SODA LUV', duration: 130 };
  const ranked = rankCandidates([wrongDur, other, good], track, 130);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0], good);
  assert.equal(ranked[1], wrongDur);
});

test('pickLineIndex returns last started line and -1 before the first', () => {
  const lines = [{ timeMs: 5000, text: 'a' }, { timeMs: 10500, text: 'b' }, { timeMs: null, text: 'c' }];
  assert.equal(pickLineIndex(lines, 4999), -1);
  assert.equal(pickLineIndex(lines, 5000), 0);
  assert.equal(pickLineIndex(lines, 10500), 1);
  assert.equal(pickLineIndex(lines, 999999), 1);
  assert.equal(pickLineIndex([], 1000), -1);
});

test('estimatePlaybackMs interpolates between ticks, caps at a second and pauses', () => {
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: true }, 1500), 10500);
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: true }, 5000), 11000);
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: false }, 5000), 10000);
  assert.equal(estimatePlaybackMs({ timeMs: 10000, at: 1000, playing: true }, 500), 10000);
});
```

- [ ] **Step 2: Запустить тест, убедиться что падает**

Run: `node --test test/unit/lyrics.test.js`
Expected: FAIL — `Cannot find module '../../src/plugin/lyrics.js'`.

- [ ] **Step 3: Реализовать `src/plugin/lyrics.js`**

Конкретика, которую тесты не определяют целиком:
- `parseLrc`: для каждой строки взять ведущие теги `/^((?:\[[^\]]+\])+)\s*(.*)$/`; тег времени `/^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/` → `minutes*60000 + seconds*1000 + fractionMs` (дробь `"5"→500`, `"54"→540`, `"543"→543`); тег `[offset:±N]` задаёт `offsetMs` (действует на все строки, включая предыдущие: собрать строки, потом вычесть `offsetMs` и обрезать по 0). Текст дополнительно очистить от word-тегов `/<[^>]+>/g`, trim; пустые строки пропустить. Сортировка по `timeMs` (стабильная). Если тегов времени нет — `synced:false, lines:[]`.
- `estimateTimings`: `durationMs = round(durationSec*1000)`; при `!(durationSec > 0)` вернуть строки с `timeMs:null`; `start = min(8000, round(durationMs*0.08))`, `end = durationMs - min(6000, round(durationMs*0.06))`, `span = max(0, end-start)`, веса `max(12, line.length)`, сумма весов `total`; для строки `i` время = `round(start + span * acc / total)`, затем `acc += weight[i]`.
- `rankCandidates`: нормализовать названия/исполнителей; `nameScore`: нормализованные строки равны → 1; одна содержит другую → 0.8; иначе доля общих токенов (пересечение/объединение); < 0.5 — кандидат отбрасывается. `artistScore`: равенство нормализованных исполнителей → 1; иначе доля общих токенов; если у трека/кандидата исполнителя нет → 0. `durationScore`: если `durationSec` или `candidate.duration` не число → 0.5; иначе `diff = |candidate.duration - durationSec|`: ≤1.5 → 1, ≤3 → 0.7, ≤6 → 0.35, иначе 0. Итог `60*name + 25*artist + 15*duration`, сортировка по убыванию.
- `estimatePlaybackMs`: `timeMs + (playing ? Math.min(1000, Math.max(0, now - at)) : 0)`.

- [ ] **Step 4: Запустить тест, убедиться что проходит**

Run: `node --test test/unit/lyrics.test.js`
Expected: PASS все тесты файла.

- [ ] **Step 5: Коммит**

```bash
git add -- src/plugin/lyrics.js test/unit/lyrics.test.js
git commit -m "feat(lyrics): LRC parser, timing estimator, candidate ranking and playback clock helpers"
```

---

### Task 2: `src/plugin/lyrics-source.js` — LRCLIB/lyrics.ovh, кэш, длительность, retry

**Files:**
- Create: `src/plugin/lyrics-source.js`
- Test: `test/unit/lyrics-source.test.js`

**Interfaces:**
- Consumes: `lyrics.js` (`lyricsCacheKey`, `parseLrc`, `parsePlainLyrics`, `estimateTimings`, `rankCandidates`), `background.js` (`saveAssetBlob`, `loadAssetBlob`).
- Produces:
  - `LYRICS_CACHE_PREFIX = 'lyrics:v1:'`, `NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000`.
  - `createLyricsService({ fetchImpl, idb, now, timeoutMs } = {}) -> { load, prefetch, isFresh }`
    - `load(track, { durationSec = null, force = false, signal = null } = {}) -> Promise<Result>`, где `Result = { status: 'synced'|'approximate'|'notFound'|'instrumental'|'error', key, source: 'lrclib'|'lyrics.ovh'|null, approximate: boolean, lines: Array<{timeMs:number|null,text:string}>, durationSec: number|null }`. `approximate === (status === 'approximate')`; у `synced` — реальные LRC-таймкоды; у `approximate` — `estimateTimings(plainLines, actualDuration)`; если длительности нет — `timeMs:null`.
    - `isFresh(track, nowMs = now()) -> boolean` — есть ли в памяти свежая запись (не истёкший `notFound`/`instrumental`/текст). Для `error` всегда false.
    - `prefetch(track, { durationSec = null } = {}) -> Promise<void>` — если `isFresh` — ничего; иначе `load(...).catch(()=>{})`.
  - Формат записи кэша (JSON-строка): `{ version: 1, status: 'synced'|'approximate'|'notFound'|'instrumental', source, durationSec, savedAt, lines?, plainLines? }`.

Логика, которую фиксируют тесты:
- Поиск LRCLIB: `GET https://lrclib.net/api/search?artist_name=<encodeURIComponent(track.artist)>&track_name=<encodeURIComponent(track.title)>`; если массив пуст — `GET https://lrclib.net/api/search?q=<encodeURIComponent(artist + ' ' + title)>`. Ранжировать через `rankCandidates(candidates, track, durationSec)`.
  1) первый кандидат с непустым `syncedLyrics`, у которого `parseLrc(...).synced === true`, и `instrumental !== true` → `status:'synced'`, `lines`, `source:'lrclib'`.
  2) иначе первый с непустым `plainLyrics` и `instrumental !== true` → `status:'approximate'`, `plainLines`, `source:'lrclib'`.
  3) иначе если среди ранжированных есть `instrumental === true` (и нет текста) → `status:'instrumental'`.
  4) иначе lyrics.ovh: `GET https://api.lyrics.ovh/v1/<encodeURIComponent(artist)>/<encodeURIComponent(title)>`; при `!ok` и наличии разделителя в исполнителе (`/,|&|feat\.?|ft\.?/i`) повторить для первого исполнителя; `json.lyrics` непустой → `status:'approximate'`, `plainLines: parsePlainLyrics(lyrics)`, `source:'lyrics.ovh'`.
  5) если все источники ответили и текста нет → `status:'notFound'`; если была сетевая ошибка/таймаут и текста так и нет → `status:'error'` (не кэшировать).
- Запросы: `fetchImpl(url, { signal, headers: { Accept: 'application/json' } })`; таймаут `timeoutMs` через `AbortController` + `setTimeout` (очищать таймер в `finally`, пробрасывать отмену родительского `signal`). `fetchImpl == null` → сетевая ошибка.
- Кэш: при `load` без `force` сначала память (Map по ключу), затем `loadAssetBlob(LYRICS_CACHE_PREFIX + key, idb)`; JSON.parse ошибки игнорировать. После сетевого успеха (кроме `error`) — сохранить в память и `saveAssetBlob(...)` (ошибки сохранения глотать).
- Правила по длительности при чтении кэша: `notFound` свеж < 24 ч → вернуть; `instrumental` → вернуть; текст: если `durationSec != null` и (`entry.durationSec == null` или `|entry.durationSec - durationSec| > 2`) → перезапросить сеть; иначе вернуть из кэша, причём для `approximate` пересчитать `estimateTimings(entry.plainLines, durationSec ?? entry.durationSec)` (локально, без сети).
- `force: true` — игнорировать кэш и сразу идти в сеть, перезаписать запись (в т.ч. `notFound`).
- Дедупликация: одновременные `load` одного ключа без `force` используют один и тот же промис/один сетевой запрос.

- [ ] **Step 1: Написать падающие тесты `test/unit/lyrics-source.test.js`**

Фикстуры-моки:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv } from '../helpers/env.js';
import { createLyricsService, LYRICS_CACHE_PREFIX, NOT_FOUND_TTL_MS } from '../../src/plugin/lyrics-source.js';

const TRACK = { artist: 'SODA LUV', title: 'ЯЛРС (prod. by YG Woods, 8keey)' };
function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => data };
}
function makeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return handler(url, init, calls.length); };
  fetchImpl.calls = calls;
  return fetchImpl;
}
const LRC = '[00:05.00]Первая строка\n[00:10.00]Вторая строка';
```
Тесты (каждый — отдельная функция `test(...)`):
- `uses cached synced lyrics without network`: сервис с `idb: env.deps.idb`, fetch отдаёт `[{ trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 130, syncedLyrics: LRC }]`; `load(TRACK, { durationSec: 130 })` → `status:'synced'`, `approximate:false`, `source:'lrclib'`, строки 2; второй вызов на новом сервисе с тем же idb и `fetchImpl`, бросающим ошибку → те же строки, 0 сетевых вызовов.
- `falls back to plain lyrics with estimated timings`: кандидат `{ trackName:'ЯЛРС', artistName:'SODA LUV', duration:130, syncedLyrics:null, plainLyrics:'a\nb' }` → `status:'approximate'`, `approximate:true`, `source:'lrclib'`, `lines[0].timeMs` число, сетевых вызовов 1 (без lyrics.ovh).
- `falls back to lyrics.ovh plain text when LRCLIB has no text`: LRCLIB `[]`, ovh `{lyrics:'строка 1\nстрока 2'}` → `status:'approximate'`, `source:'lyrics.ovh'`, 2 строки с таймкодами.
- `treats instrumental LRCLIB tracks as instrumental and caches it`: кандидат `{ trackName:'ЯЛРС', artistName:'SODA LUV', duration:130, instrumental:true, syncedLyrics:null, plainLyrics:null }` → `status:'instrumental'`, повторный `load` — 0 новых вызовов.
- `returns notFound and caches it for 24h; force bypasses cache`: `now` мутабельный; LRCLIB `[]`, ovh 404 → `notFound`; повторно (тот же now + 1 ч) — без сети; `now += 25ч` → снова сеть; `load(TRACK, { force: true })` при свежем негативном кэше сразу идёт в сеть; если сеть вернула ovh-текст → `approximate` и перезапись.
- `falls back to ovh when LRCLIB fails, and returns uncached error when both fail`: LRCLIB бросает, ovh ok → `approximate`; оба бросают → `status:'error'`; следующий `load` с рабочим fetch снова ходит в сеть (ошибка не закэширована).
- `refetches when cached entry has no duration or duration differs by more than 2s and re-times approximate locally`: 1-й `load(TRACK)` без durationSec (кэш с `durationSec:null`) → 2-й `load(TRACK,{durationSec:130})` снова вызывает сеть; затем `load(TRACK,{durationSec:131})` без сети и та же разметка; для approximate-кэша `durationSec:130` вызов с `131` не ходит в сеть, но `lines` пересчитаны под 131 c (отличаются от варианта 130 c); вызов с `durationSec:140` — снова сеть.
- `deduplicates concurrent loads of the same track`: fetch возвращает промис с отложенным резолвом; два `load(TRACK)` параллельно → `fetchImpl.calls.length === 1`, оба результата `synced`.
- `retries main artist for lyrics.ovh when full artist string 404`: `TRACK2 = { artist:'VILLIAN, Aarne', title:'...' }`, ovh: первая URL с полным исполнителем → 404, вторая (`VILLIAN`) → ok → `approximate`; в `fetchImpl.calls` 2+ вызова ovh.

- [ ] **Step 2: Запустить, убедиться что падает**

Run: `node --test test/unit/lyrics-source.test.js`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать `src/plugin/lyrics-source.js`** по разделу «Логика» выше (`createLyricsService`, внутренние `fetchLrclib`, `fetchOvh`, `performFetch`, `materialize`, `readCache`, `writeCache`).

- [ ] **Step 4: Запустить тест**

Run: `node --test test/unit/lyrics-source.test.js`
Expected: PASS.

- [ ] **Step 5: Коммит**

```bash
git add -- src/plugin/lyrics-source.js test/unit/lyrics-source.test.js
git commit -m "feat(lyrics): LRCLIB/lyrics.ovh lyrics service with IndexedDB cache and retry rules"
```

---

### Task 3: `src/plugin/lyrics-ui.js` — кнопка, панель, синхронизация

**Files:**
- Create: `src/plugin/lyrics-ui.js`
- Test: `test/unit/lyrics-ui.test.js`

**Interfaces:**
- Consumes: `lyrics.js` (`lyricsCacheKey`, `pickLineIndex`, `estimatePlaybackMs`).
- Produces:
  - `LYRICS_STYLE_ID = 'ymc-lyrics-style'`, `LYRICS_CSS` (строка стилей).
  - `createLyricsUi({ doc, win, service, getTrack, now, tickMs, debounceMs } = {}) -> { onTrackChange(track?), retry(), toggle(), tick(), refresh(), getState(), destroy() }`
    - `service` — объект с `load(track, {durationSec, force}) -> Promise<Result>` (в проде `createLyricsService`, в тестах мок).
    - `now` — по умолчанию `() => win.performance.now()` (или `Date.now()`); `tickMs = 120`, `debounceMs = 120`.
    - `tick()` — один шаг синхронизации (в проде вызывается из `setInterval(tick, tickMs)`; в тестах можно дергать вручную).
    - При создании, если `getTrack()` возвращает трек, сразу вызвать `onTrackChange(track)` (плеер уже смонтирован после стартового `_beginTrack`).
    - `getState() -> { open, paused, visible, status, source, approximate, activeIndex, lineCount, button: boolean, panel: boolean }`.
  - Разметка и атрибуты: кнопка `<button type="button" class="ymc-lyrics-toggle ...классы_донора" data-ymc-lyrics-toggle aria-label="Текст песни" title="Текст песни" aria-pressed="false">` (внутри SVG-иконка строк текста); панель `<div class="ymc-lyrics-panel" data-ymc-lyrics-panel role="region" aria-label="Текст песни">` с `.ymc-lyrics-list`, строками `.ymc-lyrics-line` (`.is-active`, `.is-past`), `.ymc-lyrics-note` (текст-пометка), `.ymc-lyrics-source`, кнопкой `[data-ymc-lyrics-retry]` («Повторить»). Все служебные узлы имеют `data-ymc-lyrics` или `data-ymc-lyrics-*`.

Поведение (тесты это фиксируют):
- Активация и загрузка только если в документе есть разметка плеера: `doc.querySelector('input[aria-label="Управление таймкодом"], [class*="FullscreenPlayerDesktop_root"]')`. `onTrackChange(track)`: если ключ трека не изменился — ничего; иначе сохранить трек, сбросить результат, прочитать `durationSec` из `max` таймкода (если есть), вызвать `service.load(track, { durationSec })`; поздний ответ с другим токеном загрузки игнорировать. Если разметки плеера нет — запомнить трек и не звать `service.load` (загрузка начнётся, когда наблюдатель увидит плеер).
- Полноэкранный плеер (`[class*="FullscreenPlayerDesktop_root"]`):
  - Если его нет — убрать из DOM нашу кнопку и панель, остановить таймер (состояние `open` помнить).
  - Если внутри есть `[class*="syncLyricsButton"]` (родная «Текстомузыка») — убрать нашу кнопку/панель, таймер не нужен.
  - Иначе кнопка вставляется в `[class*="FullscreenPlayerDesktopControls_root"]` перед `button[aria-label="Нравится"]` (если её нет — в конец контролов); классы кнопки копируются у `button[aria-label="Контекстное меню"]` или `button[aria-label="Нравится"]` (донор), плюс `ymc-lyrics-toggle`. Клик — `toggle()` (переключает `open`, `aria-pressed`), `preventDefault/stopPropagation`.
  - Панель: при `open` вставляется в `FullscreenPlayerDesktop_root` (если её там нет), при закрытии удаляется. Если внутри плеера есть `[class*="PlayQueue_root"]` — панель скрыта (`hidden = true` / класс `is-hidden`), при исчезновении очереди снова видна.
  - `MutationObserver` на `doc.body` (`childList`, `subtree`) с дебаунсом `debounceMs` вызывает `refresh()` = повторную проверку/вставку; при уже правильном положении DOM не трогается (без петель/мигания: повторные `refresh()` не вызывают `insertBefore`/`appendChild`).
- Состояния панели: `loading`/`idle` → «Загружаем текст…»; `notFound` → «Текст не найден» + кнопка «Повторить»; `error` → «Не удалось загрузить текст» + «Повторить»; `instrumental` → «Инструментальная композиция» (без «Повторить»); `synced`/`approximate` → строки; при `approximate` в `.ymc-lyrics-note` текст «Таймкоды приблизительные», в `.ymc-lyrics-source` — `LRCLIB` или `lyrics.ovh` (для `synced` `.ymc-lyrics-note` пустой). Клик по «Повторить» вызывает `retry()` → `service.load(track, { durationSec, force: true })`.
- Синхронизация (`tick()`):
  - Время: `parseFloat(input.value)` (секунды), состояние `playing` = внутри `FullscreenPlayerDesktop_root` есть `button[aria-label="Пауза"]` (кнопка с `aria-label="Воспроизведение"` = пауза). Внутренний якорь `{ timeMs, at, playing }`: первый тик или изменение `value` → `{ timeMs: value*1000, at: now(), playing }`; переход playing→paused → `{ timeMs: оценка на этот момент, at: now(), playing: false }` (замораживаем дробную позицию, чтобы строка не отпрыгивала назад); paused→playing → `{ timeMs: прежний timeMs, at: now(), playing: true }`; `estMs = estimatePlaybackMs(anchor, now())`.
  - Длительность: `max` из таймкода; если он изменился после последней загрузки (`requestDurationSec`), и трек уже загружен — снова `service.load(track, { durationSec: max })` (сервис сам решит, нужен ли сетевой запрос; не чаще одного раза на изменение `max`).
  - Активная строка: `pickLineIndex(lines, estMs)`; при изменении индекса обновить классы `.is-active` (одна строка) и `.is-past` (строки выше активной), затем центрировать активную строку: для `lines[max(0, idx)]` выставить `list.style.transform = translate3d(0, ${offset}px, 0)`, где `offset = scroll.clientHeight / 2 - (line.offsetTop + line.offsetHeight / 2)` (при нулевых размерах — `0px`).
  - Пауза: смена `value`/`playing` якорит заново; перемотка (скачок `value`) — тоже; до первой строки (`idx = -1`) активной нет (центрируется первая строка).
- `destroy()`: отключить observer, очистить таймеры, удалить кнопку, панель, `<style id="ymc-lyrics-style">`.

- [ ] **Step 1: Написать падающие тесты `test/unit/lyrics-ui.test.js`**

Фикстура:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv } from '../helpers/env.js';
import { createLyricsUi, LYRICS_STYLE_ID } from '../../src/plugin/lyrics-ui.js';
import { lyricsCacheKey } from '../../src/plugin/lyrics.js';

const TRACK_A = { key: 'a', artist: 'SODA LUV', title: 'ЯЛРС' };
const TRACK_B = { key: 'b', artist: 'Другой', title: 'Трек' };
function playerHtml({ native = false, playing = false, queue = false, time = '10', max = '200' } = {}) {
  return `<div class="FullscreenPlayerDesktop_root___x">
    <div class="FullscreenPlayerDesktopContent_root__a">
      <div class="FullscreenPlayerDesktopControls_root__b">
        <button aria-label="Очередь воспроизведения" class="_root_size_l_1"></button>
        <button aria-label="${playing ? 'Пауза' : 'Воспроизведение'}"></button>
        <button aria-label="Контекстное меню" class="_root_size_l_1"></button>
        ${native ? '<button aria-label="Включить текстомузыку" class="FullscreenPlayerDesktopControls_syncLyricsButton__x"></button>' : ''}
        <button aria-label="Нравится" class="_root_size_l_1"></button>
      </div>
    </div>
    ${queue ? '<div class="PlayQueue_root__x"></div>' : ''}
    <input type="range" aria-label="Управление таймкодом" value="${time}" max="${max}">
  </div>`;
}
const SYNCED = { status: 'synced', source: 'lrclib', approximate: false, durationSec: 200, lines: [
  { timeMs: 5000, text: 'Первая строка' }, { timeMs: 10500, text: 'Вторая строка' }, { timeMs: 16000, text: 'Третья строка' },
] };
function fakeService(impl) {
  const calls = [];
  return { calls, async load(track, opts = {}) { calls.push({ track, opts }); return impl(track, opts, calls.length); } };
}
```
Тесты:
- `shows toggle only without native sync lyrics and toggles panel`: env с `playerHtml()`; `now` мутабельный; сервис отдаёт `SYNCED`; `ui.onTrackChange(TRACK_A)`; дождаться `await Promise.resolve()`/`setTimeout(0)`; в контролах есть `[data-ymc-lyrics-toggle]` перед «Нравится», классы донора `_root_size_l_1` сохранены, `aria-label="Текст песни"`; панели нет; клик → панель есть, 3 `.ymc-lyrics-line` с текстами, `aria-pressed="true"`; клик → панели нет. Для `native: true` кнопки нет.
- `renders loading, approximate note and source`: сервис с отложенным резолвом; клик по кнопке до резолва → панель содержит «Загружаем текст…»; резолв `{...SYNCED, status:'approximate', approximate:true, source:'lyrics.ovh'}` → `.ymc-lyrics-note` «Таймкоды приблизительные», `.ymc-lyrics-source` «lyrics.ovh».
- `highlights lines by time with interpolation, pause and seek`: `now` управляемый (`let t = 0; now = () => t`), `time="10"`, `playing:true`; открыть панель; `tick()` → активна «Первая строка»? нет: 10 s → вторая строка уже началась (10500 > 10000 → index 0 «Первая строка» активна). Затем `t += 600; ui.tick()` (value всё ещё 10) → `est=10600` → активна «Вторая строка». Переключить кнопку на «Воспроизведение» (пауза) и `t += 800; ui.tick()` → активна всё ещё «Вторая строка» (`11000`); поменять input.value = '16' → `tick()` → «Третья строка»; `is-past` у первых двух.
- `shows not found with retry that forces a fresh request`: сервис: 1-й вызов `{status:'notFound', lines:[], approximate:false, source:null}`, 2-й (с `opts.force === true`) `SYNCED`; панель показывает «Текст не найден» и `[data-ymc-lyrics-retry]`; клик → `service.calls[1].opts.force === true`, строки отрисованы.
- `shows error with retry and instrumental without retry`: error → «Не удалось загрузить текст»+кнопка; instrumental → «Инструментальная композиция», `[data-ymc-lyrics-retry]` отсутствует.
- `hides panel while queue is open and restores it`: после открытия панели добавить в root `div.PlayQueue_root__x` → `ui.refresh()` → панель `hidden === true`; удалить очередь → `refresh()` → `hidden === false`.
- `restores toggle and panel after re-render without insertion loop`: удалить кнопку и панель из DOM; `ui.refresh()` → обе вернулись; обернуть `controls.insertBefore`/`appendChild` счётчиком и вызвать `ui.refresh()` дважды → 0 вставок.
- `remembers open state across track changes and ignores stale responses`: сервис A — отложенный, B — быстрый; открыть панель на A, `onTrackChange(TRACK_B)` → панель открыта; резолв B → строки B; затем резолв A → строки всё ещё B; `service.calls` для B получил `durationSec: 200` из `max`.
- `does nothing without player markup and cleans up on destroy`: env без плеера → `onTrackChange(TRACK_A)` не вызывает `service.load`; после `destroy()` в документе нет `#ymc-lyrics-style`, `[data-ymc-lyrics-toggle]`, `[data-ymc-lyrics-panel]`, повторный `onTrackChange`/`refresh` ничего не добавляют.

- [ ] **Step 2: Запустить, убедиться что падает**

Run: `node --test test/unit/lyrics-ui.test.js`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать `src/plugin/lyrics-ui.js`** (`LYRICS_CSS` + `createLyricsUi`) по разделу «Поведение» выше. CSS: панель `position:absolute; top:0; right:0; width:50%; height:100%; display:flex; flex-direction:column; padding:96px 44px 72px; box-sizing:border-box; color:#fff; pointer-events:none; z-index:5;` (кнопка «Повторить» — `pointer-events:auto`), `.ymc-lyrics-scroll{position:relative; flex:1; overflow:hidden}`, `.ymc-lyrics-list{position:absolute; left:0; right:0; top:0; display:flex; flex-direction:column; align-items:center; gap:26px; text-align:center; transition:transform .5s cubic-bezier(.2,.7,.2,1)}`, `.ymc-lyrics-line{font-size:24px; font-weight:700; line-height:1.2; color:rgba(255,255,255,.35); transition:color .25s, opacity .25s}`, `.ymc-lyrics-line.is-active{color:#fff; font-size:36px}`, `.ymc-lyrics-line.is-past{color:rgba(255,255,255,.22)}`, `.ymc-lyrics-toggle[aria-pressed="true"]{color:#ffdb4d}`, `.ymc-lyrics-footer{display:flex; justify-content:center; gap:12px; font-size:12px; color:rgba(255,255,255,.45)}`, `.ymc-lyrics-panel[hidden]{display:none}`, `@media (prefers-reduced-motion: reduce){.ymc-lyrics-list{transition:none}}`.

- [ ] **Step 4: Запустить тест**

Run: `node --test test/unit/lyrics-ui.test.js`
Expected: PASS.

- [ ] **Step 5: Коммит**

```bash
git add -- src/plugin/lyrics-ui.js test/unit/lyrics-ui.test.js
git commit -m "feat(lyrics): fullscreen lyrics button, side panel and playback-synced highlighting"
```

---

### Task 4: `src/plugin/lyrics-prefetch.js` — фоновый прогрев плейлиста

**Files:**
- Create: `src/plugin/lyrics-prefetch.js`
- Test: `test/unit/lyrics-prefetch.test.js`

**Interfaces:**
- Consumes: `lyrics.js` (`lyricsCacheKey`).
- Produces:
  - `readPlaylistRows(doc) -> Array<{ title: string, artist: string, durationSec: number|null }>` — из `[data-test-id="TRACK_PLAYLIST"]`: заголовок из `[data-test-id="TRACK_TITLE"]`, исполнители из `a[href*="artistId="]` (тексты через `, `), длительность из `[data-test-id="TRACK_DURATION"]` (`mm:ss` → секунды); строки без заголовка пропускаются; дубликаты по `lyricsCacheKey` убираются.
  - `createLyricsPrefetcher({ doc, win, service, delayMs = 400, debounceMs = 250, getUrl } = {}) -> { sync(), destroy() }`
    - `getUrl` по умолчанию `() => String(doc.location?.href || '')`.
    - Работает только на странице плейлиста (`/\/playlists\?playlistUuid=/.test(url)`). При смене URL очищает множество попыток.
    - `sync()` (и дебаунс-вызов из `MutationObserver` на `doc.body childList/subtree`): читает строки, берёт не попытанные (`attempted` Set по `lyricsCacheKey`) и не свежие (`!service.isFresh(row)`), по одной загружает `service.load(row, { durationSec })` (ошибки глотать), после каждой ждёт `delayMs` и ищет следующую; при уходе со страницы/очистке останавливается. `destroy()` — снять observer/таймеры.

- [ ] **Step 1: Написать падающие тесты `test/unit/lyrics-prefetch.test.js`**

Фикстура страницы плейлиста:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestEnv } from '../helpers/env.js';
import { readPlaylistRows, createLyricsPrefetcher } from '../../src/plugin/lyrics-prefetch.js';

function playlistHtml() {
  return `<div data-test-id="TRACK_PLAYLIST">
      <span data-test-id="TRACK_TITLE">Песня один</span>
      <a href="/artist?artistId=1">Артист А</a><a href="/artist?artistId=2">Артист Б</a>
      <span data-test-id="TRACK_DURATION">02:07</span>
    </div>
    <div data-test-id="TRACK_PLAYLIST">
      <span data-test-id="TRACK_TITLE">Песня два</span>
      <a href="/artist?artistId=3">Артист В</a>
      <span data-test-id="TRACK_DURATION">03:00</span>
    </div>`;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
```
Тесты:
- `readPlaylistRows extracts title, artists and duration`: две строки `{title:'Песня один', artist:'Артист А, Артист Б', durationSec:127}`, `{title:'Песня два', artist:'Артист В', durationSec:180}`.
- `prefetches uncached tracks sequentially and skips fresh ones`: `getUrl: () => 'music-application://desktop/playlists?playlistUuid=abc'`; сервис-мок: `isFresh` возвращает true для второй песни, `load` пишет вызовы (первый — с искусственной задержкой 20 мс); `delayMs: 5`, `debounceMs: 5`; создать префетчер, `await wait(80)` → `load` вызван ровно 1 раз с первой песней и `{ durationSec: 127 }`; повторный `pf.sync()` + ожидание не добавляет вызовов.
- `stops when leaving the playlist and after destroy`: `let url = '.../playlists?playlistUuid=abc'`; после старта сменить `url = 'music-application://desktop/collection'`, подождать `delayMs`+ → новых вызовов нет; `destroy()` при активной очереди останавливает загрузки и снимает observer.

- [ ] **Step 2: Запустить, убедиться что падает**

Run: `node --test test/unit/lyrics-prefetch.test.js`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать `src/plugin/lyrics-prefetch.js`** по «Интерфейсам» выше (`MutationObserver` брать как `doc.defaultView?.MutationObserver ?? globalThis.MutationObserver`, таймеры с `?.unref?.()`).

- [ ] **Step 4: Запустить тест**

Run: `node --test test/unit/lyrics-prefetch.test.js`
Expected: PASS.

- [ ] **Step 5: Коммит**

```bash
git add -- src/plugin/lyrics-prefetch.js test/unit/lyrics-prefetch.test.js
git commit -m "feat(lyrics): prefetch playlist tracks lyrics in background"
```

---

### Task 5: Интеграция в `app.js`, README, сборка и живая проверка

**Files:**
- Modify: `src/plugin/app.js`
- Modify: `README.md`
- Test: `test/unit/lyrics-app.test.js`

**Interfaces:**
- Consumes: `createLyricsService` (Task 2), `createLyricsUi` (Task 3), `createLyricsPrefetcher` (Task 4).
- Produces: `Customizer.lyrics` (объект из `createLyricsUi`), `Customizer.lyricsPrefetcher`; `app._isOwnElement` возвращает `true` для узлов с `[data-ymc-lyrics]`.

- [ ] **Step 1: Написать падающие тесты `test/unit/lyrics-app.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Customizer } from '../../src/plugin/app.js';
import { createTestEnv } from '../helpers/env.js';

const TRACK = { key: 'ms|soda', title: 'ЯЛРС', artist: 'SODA LUV', album: '', coverBase: null, coverUrl: null, coverFallbackUrl: null };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function fetchWithLyrics() {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('lrclib.net')) return { ok: true, status: 200, json: async () => [{ trackName: 'ЯЛРС', artistName: 'SODA LUV', duration: 200, syncedLyrics: '[00:05.00]Строка один\n[00:10.00]Строка два' }] };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test('init wires lyrics UI/service and destroys them; player markup required for network', async () => {
  const env = createTestEnv({ html: '<input type="range" aria-label="Управление таймкодом" value="0" max="200">' });
  const fetchImpl = fetchWithLyrics();
  const app = new Customizer({ ...env.deps, readTrack: () => TRACK, fetchImpl, trackPollMs: 0 });
  await app.init();
  await wait(20);
  assert.ok(env.doc.getElementById('ymc-lyrics-style'));
  assert.ok(app.lyrics);
  assert.ok(fetchImpl.calls.some((u) => u.includes('lrclib.net/api/search')));
  const fakeOwn = env.doc.createElement('div');
  fakeOwn.setAttribute('data-ymc-lyrics-toggle', '');
  assert.equal(app._isOwnElement(fakeOwn), true);
  app.destroy();
  assert.equal(env.doc.getElementById('ymc-lyrics-style'), null);
  assert.equal(env.doc.querySelector('[data-ymc-lyrics-toggle]'), null);
});

test('without player markup in the page the lyrics feature does not touch the network', async () => {
  const env = createTestEnv();
  const fetchImpl = fetchWithLyrics();
  const app = new Customizer({ ...env.deps, readTrack: () => TRACK, fetchImpl, trackPollMs: 0 });
  await app.init();
  await wait(20);
  assert.equal(fetchImpl.calls.length, 0);
  app.destroy();
});
```

- [ ] **Step 2: Запустить, убедиться что падает**

Run: `node --test test/unit/lyrics-app.test.js`
Expected: FAIL (нет `ymc-lyrics-style`).

- [ ] **Step 3: Внести изменения в `src/plugin/app.js`**

1. Импорты: `import { createLyricsService } from './lyrics-source.js'; import { createLyricsUi } from './lyrics-ui.js'; import { createLyricsPrefetcher } from './lyrics-prefetch.js';`
2. Конструктор: `this.lyrics = null; this.lyricsPrefetcher = null; this.lyricsService = deps.lyricsService ?? null;`
3. `init()`: после `this._mountLauncher();` вызвать `this._mountLyrics();`.
4. `destroy()`: перед `this._destroyLauncher();` вызвать `this._destroyLyrics();`; в списке удаляемых стилей добавить `this.doc.getElementById('ymc-lyrics-style')?.remove(); this.doc.querySelectorAll('[data-ymc-lyrics]').forEach((node) => node.remove());`.
5. `_beginTrack(track)`: после `this.track = track ?? null;` вызвать `this.lyrics?.onTrackChange(this.track);`.
6. `_isOwnElement(el)`: расширить селектор `el.closest?.('ymc-customizer, ymc-backdrop, [data-ymc-launcher], [data-ymc-lyrics]')`.
7. Новые методы рядом с `_mountLauncher`:
   - `_mountLyrics()` — `const service = this.lyricsService ?? createLyricsService({ fetchImpl: this.fetchImpl, idb: this.idb }); this.lyrics = createLyricsUi({ doc: this.doc, win: this.win, service, getTrack: () => this.track }); this.lyricsPrefetcher = createLyricsPrefetcher({ doc: this.doc, win: this.win, service });`
   - `_destroyLyrics()` — `this.lyricsPrefetcher?.destroy(); this.lyricsPrefetcher = null; this.lyrics?.destroy(); this.lyrics = null;`

- [ ] **Step 4: Запустить все юнит-тесты**

Run: `npm test`
Expected: PASS все (≈150 тестов, существующие 140 не сломаны).

- [ ] **Step 5: Обновить `README.md`**

- В «Возможности» добавить пункт: **Текст песни с синхронизацией.** В полноэкранном плеере для треков без родной «Текстомузыки» появляется кнопка «Текст песни»: синхронизированный текст из LRCLIB (LRC с таймкодами), активная строка подсвечивается по мере исполнения; если синхронизированного текста нет — обычный текст (LRCLIB/lyrics.ovh) с приблизительными таймкодами и пометкой; при отсутствии текста — «Текст не найден» и «Повторить». Тексты кэшируются, треки открытого плейлиста прогреваются в фоне.
- В «Как это работает» добавить п. 15: `src/plugin/lyrics*.js` — источники LRCLIB/lyrics.ovh (Genius не используется), `parseLrc`/`estimateTimings`, кэш `ymc-assets` `lyrics:v1:<artist|title>`, негативный кэш 24 ч и `force` для «Повторить», кнопка/панель в полноэкранном плеере (`data-ymc-lyrics*`), синхронизация по `input[aria-label="Управление таймкодом"]` с интерполяцией (`estimatePlaybackMs`), скрытие панели при очереди и родной «Текстомузыке», прогрев `[data-test-id="TRACK_PLAYLIST"]`.
- В «Структуру проекта» упомянуть lyrics-модули; обновить число тестов в команде `npm test` на фактическое.

- [ ] **Step 6: Живая проверка на реальной Яндекс Музыке**

1. `npm test` (собирает `dist/plugin.js`), перезапустить Музыку: закрыть процессы Музыки, watcher подхватит новый запуск (как раньше), дождаться `session.json`.
2. Открыть полноэкранный плеер на треке без родной «Текстомузыки» (например, «ЯЛРС» SODA LUV): видна наша кнопка `[data-ymc-lyrics-toggle]` с `aria-label="Текст песни"`; клик — панель с строками; при воспроизведении активная строка меняется синхронно (визуально + по DOM `is-active`).
3. Проверить на треке с родной «Текстомузыкой» (например, «8 миля» mak1d1/VILIAN): нашей кнопки нет.
4. Проверить: пауза/перемотка/смена трека при открытой панели, открытие очереди (панель скрывается), закрытие/открытие плеера, появление кнопки в кэше плейлиста («Классика» — прогрев идёт, повторный трек открывается мгновенно).
5. Оставить приложение в нормальном состоянии (плеер закрыт, автозапуск включён), сделать скриншоты для отчёта, закоммитить изменения (только свои файлы) и запушить `origin main`.

---

## Самопроверка плана

- Покрытие спеки: парсинг/скоринг/тайминги/часы (Task 1), LRCLIB+lyrics.ovh+кэш+длительность+retry+инструментал (Task 2), кнопка/панель/синхронизация/состояния/наблюдатель (Task 3), прогрев плейлиста (Task 4), интеграция/README/живая проверка (Task 5). Все пункты Review Focus закреплены тестами: негативный кэш+force (Task 2/3), fallback при сбоях (Task 2), смена трека/перемотка/пауза и устаревшие ответы (Task 3), длительность позже/>2 c и локальный пересчёт (Task 2), перерисовки/очередь/родная кнопка/без петли (Task 3), отсутствие сети без разметки плеера (Task 5).

## Заметки о фактической реализации (итоги финального ревью)

- Полноэкранный плеер: кнопка вставляется прямым grid-ребёнком `FullscreenPlayerDesktopControls_root` (`grid-area: 3 / 2`, перед обёрткой «Нравится»); панель монтируется внутрь `FullscreenPlayerDesktopContent_root` (фолбэк — `FullscreenPlayerDesktop_root`) и позиционируется `translate(calc(50dvw - var(--fullscreen-player-additional-content-indent-px, 44px)), 0)`; сдвиг раскладки — класс `ymc-lyrics-open` на корне плеера с CSS-трансформом `translate(calc(25dvw - var(--fullscreen-player-content-size-px) / 2), calc(50dvh - var(--fullscreen-player-height-px) / 2))`.
- Синхронизация и загрузка: тикер работает, пока панель видима; смена трека/`destroy()`/родная кнопка отменяют запрос через `AbortController` (отменённые ответы игнорируются, ошибка не показывается); при родной кнопке `syncLyricsButton` загрузка не стартует и возобновляется после её исчезновения.
- Сервис и прогрев: пустой по тексту LRC (`[00:00.00]`) не считается `synced` (fallback на `plainLyrics`); битый JSON 2xx — ошибка, LRCLIB 404 — «нет кандидатов» без ошибки; in-flight дедупликация учитывает `durationSec` (±2 c) и `force` (только новейший запрос пишет кэш); `load` возвращает `fromCache`, прогрев не ждёт `delayMs` для кэша, не повторяет сканирование завершённого списка и держит один активный цикл при смене URL.
