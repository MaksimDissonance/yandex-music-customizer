const STABLE_ATTRS = ['aria-label', 'title', 'name', 'placeholder', 'data-testid', 'alt'];
const INTERACTIVE_SELECTOR = [
  'button',
  'a',
  '[role="button"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  'input',
  'select',
  'summary',
  '[tabindex="0"]',
].join(', ');
const SIMPLE_ID = /^[A-Za-z][A-Za-z0-9_-]{1,40}$/;
const SAFE_TAG = /^[a-z][a-z0-9-]*$/;

function collapse(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function inferLabel(el) {
  if (!el) return 'Элемент';
  const aria = collapse(el.getAttribute?.('aria-label'));
  if (aria) return aria.slice(0, 80);
  const title = collapse(el.getAttribute?.('title'));
  if (title) return title.slice(0, 80);
  const text = collapse(typeof el.innerText === 'string' && el.innerText ? el.innerText : el.textContent);
  if (text) {
    const chars = Array.from(text);
    return chars.length > 40 ? `${chars.slice(0, 40).join('')}…` : text;
  }
  return (el.tagName || 'element').toLowerCase();
}

function escapeAttr(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\a ')
    .replace(/\r/g, '\\d ')
    .replace(/\f/g, '\\c ');
}

// Characters that isValidSelector / normalizeSettings reject. A label like `Like {this}`
// must not end up in an attribute selector: the picker would report success while the
// rule was silently dropped. Such attributes are skipped and the element gets a
// structural selector instead (escape mechanisms differ between selector engines).
function hasUnsafeAttrChars(value) {
  return /[{}<\u0000-\u001f\u007f]/.test(String(value));
}

function tagOf(el) {
  const tag = String(el.tagName || '').toLowerCase();
  return SAFE_TAG.test(tag) ? tag : null;
}

function attrPart(el) {
  for (const attr of STABLE_ATTRS) {
    const value = el.getAttribute?.(attr);
    if (typeof value === 'string' && value.trim() && !hasUnsafeAttrChars(value)) {
      return `[${attr}="${escapeAttr(value)}"]`;
    }
  }
  return '';
}

function nthOfType(el) {
  let index = 1;
  let sibling = el.previousElementSibling;
  while (sibling) {
    if (sibling.tagName === el.tagName) index += 1;
    sibling = sibling.previousElementSibling;
  }
  return index;
}

function isUnique(doc, selector, el) {
  try {
    return doc.querySelectorAll(selector).length === 1 && doc.querySelector(selector) === el;
  } catch {
    return false;
  }
}

function ownStableSelector(el, doc) {
  const tag = tagOf(el);
  if (!tag) return null;
  if (el.id && SIMPLE_ID.test(el.id)) {
    const candidate = `#${el.id}`;
    if (isUnique(doc, candidate, el)) return candidate;
  }
  const attr = attrPart(el);
  if (attr) {
    const candidate = `${tag}${attr}`;
    if (isUnique(doc, candidate, el)) return candidate;
  }
  return null;
}

// Structural segments deliberately use only the tag and :nth-of-type: this always parses
// and stays unique regardless of attribute contents or selector-engine escape support.
function segment(el) {
  const tag = tagOf(el) ?? '*';
  return `${tag}:nth-of-type(${nthOfType(el)})`;
}

/**
 * Generates a unique selector without hashed class names. It first tries stable
 * ids/attributes, then anchors at the nearest uniquely identifiable ancestor,
 * and finally falls back to a structural body > ... > :nth-of-type path.
 */
export function generateSelector(el, doc = el?.ownerDocument ?? globalThis.document) {
  if (!el || el.nodeType !== 1 || !doc) throw new Error('generateSelector: element required');
  const tag = tagOf(el);
  if (!tag) throw new Error('generateSelector: unsupported element');

  if (el.id && SIMPLE_ID.test(el.id)) {
    const candidate = `#${el.id}`;
    if (isUnique(doc, candidate, el)) return candidate;
  }
  const ownAttr = attrPart(el);
  if (ownAttr) {
    const candidate = `${tag}${ownAttr}`;
    if (isUnique(doc, candidate, el)) return candidate;
    // A repeated control such as "Очередь воспроизведения" can still have a short unique
    // selector when its position among same-tag siblings differs from the other copies.
    const positional = `${candidate}:nth-of-type(${nthOfType(el)})`;
    if (isUnique(doc, positional, el)) return positional;
  }

  let path = [segment(el)];
  let ancestor = el.parentElement;
  while (ancestor && ancestor !== doc.body && ancestor !== doc.documentElement) {
    const anchor = ownStableSelector(ancestor, doc);
    if (anchor) {
      const candidate = `${anchor} > ${path.join(' > ')}`;
      if (isUnique(doc, candidate, el)) return candidate;
    }
    path.unshift(`${tagOf(ancestor) ?? '*'}:nth-of-type(${nthOfType(ancestor)})`);
    ancestor = ancestor.parentElement;
  }

  const bodyPath = `body > ${path.join(' > ')}`;
  for (const candidate of [bodyPath, `html > ${bodyPath}`]) {
    if (isValidSelector(candidate, doc) && isUnique(doc, candidate, el)) return candidate;
  }
  throw new Error('Не удалось построить уникальный CSS-селектор для выбранного элемента.');
}

export function isValidSelector(selector, doc = globalThis.document) {
  if (typeof selector !== 'string') return false;
  const s = selector.trim();
  if (s.length < 1 || s.length > 1500) return false;
  if (/[{}<]/.test(s) || s.toLowerCase().includes('</style')) return false;
  if (!doc?.querySelector) return false;
  try {
    doc.querySelector(s);
    return true;
  } catch {
    return false;
  }
}

export function hiddenCss(entries, doc = globalThis.document) {
  if (!Array.isArray(entries)) return '';
  const rules = [];
  for (const entry of entries) {
    if (!entry || entry.enabled === false) continue;
    if (!isValidSelector(entry.selector, doc)) continue;
    rules.push(`${entry.selector.trim()}{display:none!important;}`);
  }
  return rules.join('\n');
}

export function isForbiddenTarget(el, doc = globalThis.document, ignore = () => false, win = globalThis.window) {
  if (!el || el.nodeType !== 1) return true;
  if (el === doc.body || el === doc.documentElement) return true;
  try {
    if (ignore(el)) return true;
  } catch {
    // ignore callback errors
  }
  const vw = Number(win?.innerWidth) || 1280;
  const vh = Number(win?.innerHeight) || 800;
  try {
    const rect = el.getBoundingClientRect();
    const area = Math.max(0, rect.width) * Math.max(0, rect.height);
    if (area > 0.5 * vw * vh) return true;
  } catch {
    // no layout information
  }
  return false;
}

export function resolvePickTarget(target, doc = globalThis.document, ignore = () => false, win = globalThis.window) {
  if (!target || target.nodeType !== 1) return null;
  if (isForbiddenTarget(target, doc, ignore, win)) return null;
  let control = null;
  try {
    control = target.closest(INTERACTIVE_SELECTOR);
  } catch {
    control = null;
  }
  const el = control && control !== doc.body && control !== doc.documentElement ? control : target;
  if (isForbiddenTarget(el, doc, ignore, win)) return null;
  return el;
}

export function startPicker({ doc, win = globalThis.window, ignore = () => false, onHover, onPick, onCancel }) {
  let stopped = false;

  const targetOf = (event) => {
    let t = event.target;
    if (t && t.nodeType !== 1) t = t.parentElement;
    return t ?? null;
  };

  const handleMove = (event) => {
    if (stopped) return;
    const el = resolvePickTarget(targetOf(event), doc, ignore, win);
    onHover?.(el);
  };

  const handleClick = (event) => {
    if (stopped) return;
    const el = resolvePickTarget(targetOf(event), doc, ignore, win);
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    stop();
    onPick?.(el);
  };

  const handleKey = (event) => {
    if (stopped) return;
    if (event.key === 'Escape' || event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      stop();
      onCancel?.();
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    doc.removeEventListener('pointermove', handleMove, true);
    doc.removeEventListener('click', handleClick, true);
    doc.removeEventListener('keydown', handleKey, true);
  };

  doc.addEventListener('pointermove', handleMove, true);
  doc.addEventListener('click', handleClick, true);
  doc.addEventListener('keydown', handleKey, true);
  return stop;
}
