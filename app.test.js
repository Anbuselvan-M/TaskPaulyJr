/**
 * app.test.js — Zero-dependency DOM & controller tests for render.js, view.js, and app.js.
 *
 * Uses Node's built-in test runner and VM context with a lightweight DOM mock
 * so all editor flows, validation rules, status timers, and shared views run automatically.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CallSheet = require('./sheet.js');

const RENDER_SRC = fs.readFileSync(path.join(__dirname, 'render.js'), 'utf8');
const APP_SRC = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const VIEW_SRC = fs.readFileSync(path.join(__dirname, 'view.js'), 'utf8');

/**
 * Create an isolated fake DOM + browser environment for running browser scripts in Node.
 */
function createDomHarness({ hash = '', storage = {} } = {}) {
  const byId = new Map();
  const windowListeners = new Map();
  const timers = [];
  let nextTimerId = 1;
  let copiedText = null;
  let focusedEl = null;

  function createClassList(initial = []) {
    const set = new Set(initial);
    return {
      add: (...names) => names.forEach((n) => set.add(n)),
      remove: (...names) => names.forEach((n) => set.delete(n)),
      toggle: (name, force) => {
        if (force === undefined) {
          if (set.has(name)) set.delete(name);
          else set.add(name);
        } else if (force) {
          set.add(name);
        } else {
          set.delete(name);
        }
      },
      contains: (name) => set.has(name),
    };
  }

  function makeElement(tagName = 'div', id = '') {
    const attrs = {};
    const listeners = new Map();
    let classStr = '';
    const classList = createClassList();

    const el = {
      tagName: tagName.toUpperCase(),
      id,
      type: '',
      value: '',
      placeholder: '',
      textContent: '',
      innerHTML: '',
      hidden: false,
      dataset: {},
      style: {},
      children: [],
      get className() {
        return classStr;
      },
      set className(val) {
        classStr = String(val || '');
        classList.remove(...Array.from({ length: 0 }));
        for (const token of classStr.split(/\s+/).filter(Boolean)) {
          classList.add(token);
        }
      },
      classList,
      setAttribute(name, value) {
        attrs[name] = String(value);
      },
      getAttribute(name) {
        return Object.hasOwn(attrs, name) ? attrs[name] : null;
      },
      removeAttribute(name) {
        delete attrs[name];
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, eventObj = {}) {
        const event = { preventDefault() {}, ...eventObj };
        for (const fn of listeners.get(type) || []) {
          fn(event);
        }
      },
      append(...nodes) {
        for (const node of nodes) {
          if (node && typeof node === 'object') el.children.push(node);
        }
      },
      replaceChildren(...nodes) {
        el.children = [];
        el.append(...nodes);
      },
      remove() {},
      focus() {
        focusedEl = el;
      },
      select() {},
      setSelectionRange() {},
      get lastElementChild() {
        return el.children[el.children.length - 1] || null;
      },
      querySelector(selector) {
        return el.querySelectorAll(selector)[0] || null;
      },
      querySelectorAll(selector) {
        const matches = [];
        const visit = (node) => {
          for (const child of node.children || []) {
            if (matchesSelector(child, selector)) matches.push(child);
            visit(child);
          }
        };
        visit(el);
        return matches;
      },
    };

    return el;
  }

  function matchesSelector(el, selector) {
    if (selector === 'input') return el.tagName === 'INPUT';
    if (selector.startsWith('.')) {
      const cls = selector.slice(1);
      return el.className.split(/\s+/).includes(cls) || el.classList.contains(cls);
    }
    if (selector === '[aria-invalid="true"]') {
      return el.getAttribute('aria-invalid') === 'true';
    }
    return false;
  }

  function getEl(id) {
    if (!byId.has(id)) {
      const el = makeElement('div', id);
      if (id === 'save-status' || id === 'unsaved-banner' || id === 'edit-error') {
        el.hidden = true;
      }
      byId.set(id, el);
    }
    return byId.get(id);
  }

  const document = {
    title: '',
    body: makeElement('body'),
    getElementById: getEl,
    createElement: (tag) => makeElement(tag),
  };

  const localStorageStore = { ...storage };
  const windowObj = {
    location: {
      href: 'http://localhost:8000/index.html',
      hash,
      replace(next) {
        windowObj.location.href = next;
      },
    },
    localStorage: {
      getItem: (k) => (Object.hasOwn(localStorageStore, k) ? localStorageStore[k] : null),
      setItem: (k, v) => {
        localStorageStore[k] = String(v);
      },
      removeItem: (k) => {
        delete localStorageStore[k];
      },
    },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatchWindow(type, eventObj = {}) {
      for (const fn of windowListeners.get(type) || []) {
        fn(eventObj);
      }
    },
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timers.push({ id, fn, ms, active: true });
      return id;
    },
    clearTimeout(id) {
      const t = timers.find((entry) => entry.id === id);
      if (t) t.active = false;
    },
    scrollTo() {},
    print() {
      windowObj.printed = true;
    },
    open() {},
    CallSheet,
  };

  const context = vm.createContext({
    window: windowObj,
    document,
    navigator: {
      clipboard: {
        async writeText(text) {
          copiedText = text;
        },
      },
    },
    URL,
    console,
  });

  function typeInto(el, value) {
    el.value = value;
    el.dispatch('input');
  }

  function click(el) {
    el.dispatch('click');
  }

  function flushLatestTimer() {
    const active = timers.filter((t) => t.active);
    const last = active[active.length - 1];
    if (last) {
      last.active = false;
      last.fn();
    }
    return last;
  }

  return {
    context,
    window: windowObj,
    document,
    getEl,
    localStorageStore,
    timers,
    typeInto,
    click,
    flushLatestTimer,
    getFocusedEl: () => focusedEl,
    getCopiedText: () => copiedText,
  };
}

test('render.js renders complete call sheet, sorts rows, and auto-hides blank tiles', () => {
  const h = createDomHarness();
  vm.runInContext(RENDER_SRC, h.context);

  const refs = {
    title: h.getEl('t'),
    subtitle: h.getEl('st'),
    date: h.getEl('d'),
    location: h.getEl('l'),
    generalCall: h.getEl('gc'),
    scenesBody: h.getEl('sb'),
    scenesEmpty: h.getEl('se'),
    castBody: h.getEl('cb'),
    castEmpty: h.getEl('ce'),
    additionalCard: h.getEl('ac'),
    tileLocationDetails: h.getEl('tld'),
    tileParking: h.getEl('tp'),
    tileCatering: h.getEl('tc'),
    tileProductionContact: h.getEl('tpc'),
    locationDetails: h.getEl('ld'),
    parking: h.getEl('p'),
    catering: h.getEl('c'),
    productionContact: h.getEl('pc'),
  };

  // 1. Empty sheet displays clean fallbacks and hides subtitle/additional card
  h.window.CallSheetRenderer.renderCallSheet(CallSheet.createEmptySheet(), refs);
  assert.equal(refs.title.textContent, 'CALL SHEET');
  assert.equal(refs.subtitle.hidden, true);
  assert.equal(refs.date.textContent, 'Date TBD');
  assert.equal(refs.location.textContent, 'Location TBD');
  assert.equal(refs.generalCall.textContent, 'TBD');
  assert.equal(refs.scenesEmpty.hidden, false);
  assert.equal(refs.castEmpty.hidden, false);
  assert.equal(refs.additionalCard.hidden, true);

  // 2. Populated sheet sorts rows chronologically and shows only non-empty tiles
  const sheet = CallSheet.createSampleSheet();
  sheet.additional.parking = '';
  sheet.additional.catering = '';
  h.window.CallSheetRenderer.renderCallSheet(sheet, refs);

  assert.equal(refs.title.textContent, 'SHOOT DAY 01');
  assert.equal(refs.subtitle.hidden, false);
  assert.equal(refs.subtitle.textContent, 'Feature Film  |  Schedule A');
  assert.equal(refs.scenesBody.children.length, 4);
  assert.equal(refs.castBody.children.length, 6);
  assert.equal(refs.additionalCard.hidden, false);
  assert.equal(refs.tileLocationDetails.hidden, false);
  assert.equal(refs.tileParking.hidden, true);
  assert.equal(refs.tileCatering.hidden, true);
  assert.equal(refs.tileProductionContact.hidden, false);
});

test('view.js handles invalid hash fallback and updates on hashchange', () => {
  const h = createDomHarness({ hash: '#sheet=invalid-data!!!' });
  vm.runInContext(RENDER_SRC, h.context);
  vm.runInContext(VIEW_SRC, h.context);

  const docEl = h.getEl('call-sheet-doc');
  const missingEl = h.getEl('view-missing');

  assert.equal(docEl.hidden, true);
  assert.equal(missingEl.hidden, false);
  assert.equal(h.document.title, 'Pauly Jr Pictures Call Sheet');

  // Update hash to a valid encoded sample sheet and fire hashchange
  const sample = CallSheet.createSampleSheet();
  h.window.location.hash = `#sheet=${CallSheet.encodeSheetForUrl(sample)}`;
  h.window.dispatchWindow('hashchange');

  assert.equal(missingEl.hidden, true);
  assert.equal(docEl.hidden, false);
  assert.equal(h.getEl('view-title').textContent, 'SHOOT DAY 01');
  assert.equal(h.getEl('view-scenes-body').children.length, 4);
});

test('app.js starts empty with placeholders only, clears legacy storage, and loads sample on click', () => {
  const h = createDomHarness({
    storage: {
      'tiny-call-sheet:v2': JSON.stringify(CallSheet.createSampleSheet()),
      'tiny-call-sheet:v3': JSON.stringify(CallSheet.createSampleSheet()),
    },
  });
  vm.runInContext(RENDER_SRC, h.context);
  vm.runInContext(APP_SRC, h.context);

  // Initial load: completely empty fields, 1 starter row each, save status hidden, legacy storage cleared
  assert.equal(h.getEl('shoot-title').value, '');
  assert.equal(h.getEl('shoot-project').value, '');
  assert.equal(h.getEl('shoot-location').value, '');
  assert.equal(h.getEl('scenes-rows').children.length, 1);
  assert.equal(h.getEl('cast-rows').children.length, 1);
  assert.equal(h.getEl('save-status').hidden, true);
  assert.equal(h.getEl('unsaved-banner').hidden, true);
  assert.deepEqual(Object.keys(h.localStorageStore), []);

  // Load Sample populates preset data and marks unsaved
  h.click(h.getEl('load-sample-btn'));
  assert.equal(h.getEl('shoot-title').value, 'Shoot Day 01');
  assert.equal(h.getEl('scenes-rows').children.length, 4);
  assert.equal(h.getEl('cast-rows').children.length, 6);
  assert.equal(h.getEl('save-status').hidden, false);
  assert.equal(h.getEl('save-status').textContent, 'Unsaved Changes!');
  assert.equal(h.getEl('unsaved-banner').hidden, false);

  // Clear resets back to empty placeholders and hides status again
  h.click(h.getEl('clear-all-btn'));
  assert.equal(h.getEl('shoot-title').value, '');
  assert.equal(h.getEl('scenes-rows').children.length, 1);
  assert.equal(h.getEl('cast-rows').children.length, 1);
  assert.equal(h.getEl('save-status').hidden, true);
});

test('app.js validates required fields, partial inline rows, and auto-hides Saved! after 3s', async () => {
  const h = createDomHarness();
  vm.runInContext(RENDER_SRC, h.context);
  vm.runInContext(APP_SRC, h.context);

  const form = h.getEl('call-sheet-form');
  const editError = h.getEl('edit-error');
  const saveStatus = h.getEl('save-status');

  // 1. Submitting empty form flags Shoot Day Title
  form.dispatch('submit');
  assert.equal(editError.hidden, false);
  assert.match(editError.textContent, /Shoot Day Title/);
  assert.equal(h.getEl('shoot-title').getAttribute('aria-invalid'), 'true');

  // 2. Fill Shoot Details, leave starter Scene/Cast rows completely blank -> Save succeeds!
  h.typeInto(h.getEl('shoot-title'), 'Day 02');
  h.typeInto(h.getEl('shoot-project'), 'Indie Short');
  h.typeInto(h.getEl('shoot-schedule'), 'Unit A');
  h.typeInto(h.getEl('shoot-date'), '2026-12-20');
  h.typeInto(h.getEl('shoot-location'), 'Trivandrum');
  h.typeInto(h.getEl('general-call'), '06:30');

  assert.equal(saveStatus.hidden, false);
  assert.equal(saveStatus.textContent, 'Unsaved Changes!');

  form.dispatch('submit');
  assert.equal(editError.hidden, true);
  assert.equal(h.getEl('app-shell').dataset.mode, 'sheet');
  assert.equal(h.getEl('preview-title').textContent, 'DAY 02');
  assert.equal(saveStatus.hidden, false);
  assert.equal(saveStatus.textContent, 'Saved!');

  // 3. Saved! auto-hides after 3000ms timer fires
  const timer = h.flushLatestTimer();
  assert.equal(timer.ms, 3000);
  assert.equal(saveStatus.hidden, true);
  assert.equal(saveStatus.textContent, '');

  // 4. Editing a partial Scene row blocks Save with clear row error
  h.click(h.getEl('mode-edit-btn'));
  const firstSceneInputs = h.getEl('scenes-rows').children[0].querySelectorAll('input');
  h.typeInto(firstSceneInputs[1], 'S-1'); // Scene No. filled, Time & Description missing
  form.dispatch('submit');
  assert.equal(editError.hidden, false);
  assert.match(editError.textContent, /Scene row 1/);

  // 5. Complete Scene row, Save, and verify Share builds view.html link
  h.typeInto(firstSceneInputs[0], '07:00');
  h.typeInto(firstSceneInputs[2], 'Opening shot');
  form.dispatch('submit');
  assert.equal(h.getEl('preview-scenes-body').children.length, 1);

  h.click(h.getEl('share-link-btn'));
  await Promise.resolve();
  assert.ok(h.getCopiedText().startsWith('http://localhost:8000/view.html#sheet='));
});
