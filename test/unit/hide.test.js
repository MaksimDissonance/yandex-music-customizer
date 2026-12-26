import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  inferLabel,
  generateSelector,
  isValidSelector,
  hiddenCss,
  isForbiddenTarget,
  resolvePickTarget,
  startPicker,
} from '../../src/plugin/hide.js';

function makeDom(bodyHtml) {
  const dom = new JSDOM(`<!doctype html><html><body>${bodyHtml}</body></html>`, { url: 'https://ym.test/' });
  return { dom, doc: dom.window.document, win: dom.window };
}

test('inferLabel prefers aria-label, then title, then trimmed text, then tag name', () => {
  const { doc } = makeDom('<button id="a" aria-label="  Мне нравится  " title="t">txt</button><button id="b" title="Title">txt</button><button id="c">  Нормальный   текст  </button><span id="d"></span><button id="e">' + 'x'.repeat(60) + '</button>');
  assert.equal(inferLabel(doc.getElementById('a')), 'Мне нравится');
  assert.equal(inferLabel(doc.getElementById('b')), 'Title');
  assert.equal(inferLabel(doc.getElementById('c')), 'Нормальный текст');
  assert.equal(inferLabel(doc.getElementById('d')), 'span');
  assert.equal(inferLabel(doc.getElementById('e')), 'x'.repeat(40) + '…');
});

test('generateSelector uses a unique stable attribute and ignores hashed classes', () => {
  const { doc } = makeDom('<button class="Button_root__x9f2a" aria-label="Мне нравится"><svg class="Icon_svg__1"></svg></button>');
  const button = doc.querySelector('button');
  const selector = generateSelector(button, doc);
  assert.equal(selector, 'button[aria-label="Мне нравится"]');
  assert.equal(doc.querySelectorAll(selector).length, 1);
  assert.ok(!selector.includes('Button_root'));
});

test('generateSelector disambiguates duplicate buttons without classes and stays unique', () => {
  const { doc } = makeDom(`
    <div data-testid="player"><div><button class="p1" aria-label="Мне нравится"><span></span></button></div></div>
    <div data-testid="track-list"><div><button class="p2" aria-label="Мне нравится"><span></span></button></div></div>
  `);
  const buttons = doc.querySelectorAll('button');
  const s1 = generateSelector(buttons[0], doc);
  const s2 = generateSelector(buttons[1], doc);
  assert.notEqual(s1, s2);
  assert.equal(doc.querySelector(s1), buttons[0]);
  assert.equal(doc.querySelector(s2), buttons[1]);
  assert.equal(doc.querySelectorAll(s1).length, 1);
  assert.equal(doc.querySelectorAll(s2).length, 1);
  assert.ok(!s1.includes('p1') && !s2.includes('p2'), 'hashed classes must not leak into selectors');
});

test('generateSelector prefers a short attribute + nth-of-type when the tag+attribute repeats', () => {
  const { doc } = makeDom(`
    <section><button aria-label="Q"></button><button aria-label="Q" id="second"></button></section>
    <section><button aria-label="Q"></button><span></span></section>
  `);
  const target = doc.querySelectorAll('section')[0].querySelectorAll('button')[1];
  target.removeAttribute('id');
  const selector = generateSelector(target, doc);
  assert.equal(selector, 'button[aria-label="Q"]:nth-of-type(2)');
  assert.equal(doc.querySelectorAll(selector).length, 1);
  assert.equal(doc.querySelector(selector), target);
});

test('generateSelector escapes quotes and backslashes in attribute values', () => {
  const { doc } = makeDom('<button aria-label=\'He said "hi" \\ bye\'></button>');
  const button = doc.querySelector('button');
  const selector = generateSelector(button, doc);
  assert.equal(selector, 'button[aria-label="He said \\"hi\\" \\\\ bye"]');
  assert.equal(doc.querySelector(selector), button);
});

test('generateSelector keeps braces and angle brackets out of selectors and stays valid', () => {
  const { doc } = makeDom('<button aria-label=\'Like {this} <now> & "more"\'></button><button title="a{b}c"></button>');
  const [first, second] = doc.querySelectorAll('button');
  const s1 = generateSelector(first, doc);
  const s2 = generateSelector(second, doc);
  assert.ok(!/[{}<]/.test(s1), `selector must not contain raw hostile characters: ${s1}`);
  assert.ok(!/[{}<]/.test(s2));
  assert.equal(isValidSelector(s1, doc), true);
  assert.equal(isValidSelector(s2, doc), true);
  assert.equal(doc.querySelector(s1), first);
  assert.equal(doc.querySelector(s2), second);
  assert.equal(hiddenCss([{ selector: s1, enabled: true }], doc), `${s1}{display:none!important;}`);
  assert.equal(hiddenCss([{ selector: s2, enabled: true }], doc), `${s2}{display:none!important;}`);
});

test('generateSelector handles ids, colons and elements without attributes', () => {
  const { doc } = makeDom('<button id="play-btn">Play</button><div><section><div><span></span></div></section></div>');
  assert.equal(generateSelector(doc.getElementById('play-btn'), doc), '#play-btn');

  const span = doc.querySelector('span');
  const selector = generateSelector(span, doc);
  assert.ok(selector.startsWith('body > '));
  assert.equal(doc.querySelector(selector), span);
  assert.equal(doc.querySelectorAll(selector).length, 1);

  const colon = doc.createElement('button');
  colon.id = ':r1:';
  colon.setAttribute('aria-label', 'Хрупкая');
  doc.body.appendChild(colon);
  const colonSelector = generateSelector(colon, doc);
  assert.equal(doc.querySelector(colonSelector), colon);
  assert.ok(!colonSelector.includes('#:r1:'));
});

test('isValidSelector rejects CSS injection and broken selectors', () => {
  const { doc } = makeDom('<a href="x"></a>');
  assert.equal(isValidSelector('button{display:none}', doc), false);
  assert.equal(isValidSelector('a</style><script>', doc), false);
  assert.equal(isValidSelector('a[href="x"]', doc), true);
  assert.equal(isValidSelector('', doc), false);
  assert.equal(isValidSelector('x'.repeat(1501), doc), false);
  assert.equal(isValidSelector('[[[', doc), false);
});

test('hiddenCss emits only enabled and valid selectors', () => {
  const { doc } = makeDom('<button aria-label="A"></button>');
  const css = hiddenCss([
    { selector: 'button[aria-label="A"]', enabled: true },
    { selector: 'button[aria-label="B"]', enabled: false },
    { selector: 'button{color:red}', enabled: true },
    { selector: '[[[', enabled: true },
  ], doc);
  assert.equal(css, 'button[aria-label="A"]{display:none!important;}');
  assert.equal(hiddenCss([{ selector: 'a', enabled: false }], doc), '');
});

test('resolvePickTarget climbs to the nearest control and rejects oversized or forbidden targets', () => {
  const { doc, win } = makeDom('<div class="huge"><button id="b"><span id="inner">x</span></button></div><div id="big"></div><div role="button" id="role"></div>');
  const inner = doc.getElementById('inner');
  const button = doc.getElementById('b');
  assert.equal(resolvePickTarget(inner, doc, () => false, win), button);
  assert.equal(resolvePickTarget(doc.body, doc, () => false, win), null);
  assert.equal(resolvePickTarget(doc.documentElement, doc, () => false, win), null);
  assert.equal(resolvePickTarget(button, doc, (el) => el === button, win), null);
  assert.equal(resolvePickTarget(doc.getElementById('role'), doc, () => false, win), doc.getElementById('role'));

  const big = doc.getElementById('big');
  big.getBoundingClientRect = () => ({ width: 1000, height: 700, left: 0, top: 0, right: 1000, bottom: 700 });
  assert.equal(isForbiddenTarget(big, doc, () => false, win), true);
  assert.equal(resolvePickTarget(big, doc, () => false, win), null);
  big.getBoundingClientRect = () => ({ width: 10, height: 10, left: 0, top: 0, right: 10, bottom: 10 });
  assert.equal(resolvePickTarget(big, doc, () => false, win), big);
});

test('startPicker reports hover, picks a control, stops listeners and supports Escape', () => {
  const { doc, win } = makeDom('<button id="one"><span id="inner">1</span></button><button id="two">2</button><button id="skip" class="skip">skip</button>');
  const one = doc.getElementById('one');
  const two = doc.getElementById('two');
  const skip = doc.getElementById('skip');
  const hovered = [];
  const picked = [];
  let cancelled = 0;

  startPicker({
    doc,
    win,
    ignore: (el) => el.classList?.contains('skip'),
    onHover: (el) => hovered.push(el),
    onPick: (el) => picked.push(el),
    onCancel: () => { cancelled += 1; },
  });

  doc.getElementById('inner').dispatchEvent(new win.Event('pointermove', { bubbles: true }));
  assert.deepEqual(hovered, [one]);

  skip.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.deepEqual(picked, []);

  const click = new win.MouseEvent('click', { bubbles: true, cancelable: true });
  doc.getElementById('inner').dispatchEvent(click);
  assert.deepEqual(picked, [one]);
  assert.equal(click.defaultPrevented, true);

  two.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.deepEqual(picked, [one], 'picker stops listening after a pick');

  const hovered2 = [];
  let cancelled2 = 0;
  startPicker({
    doc,
    win,
    ignore: () => false,
    onHover: (el) => hovered2.push(el),
    onPick: () => { throw new Error('must not pick after Escape'); },
    onCancel: () => { cancelled2 += 1; },
  });
  const esc = new win.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
  two.dispatchEvent(esc);
  assert.equal(cancelled2, 1);
  assert.equal(cancelled, 0);
  assert.equal(esc.defaultPrevented, true);
  two.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.equal(cancelled2, 1);
});
