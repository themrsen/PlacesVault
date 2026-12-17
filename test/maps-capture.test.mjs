import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInContext, runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';

const sourceFile = new URL('../extension/maps-capture.js', import.meta.url);
const source = await readFile(sourceFile, 'utf8');
const filename = fileURLToPath(sourceFile);
const context = { URL, URLSearchParams, crypto, Node: { DOCUMENT_POSITION_FOLLOWING: 4 }, getComputedStyle: () => ({ visibility: 'visible' }) };
const testSource = source.replace(/\n\}\)\(\);\s*$/u,
  '\n  globalThis.captureTest = { recordKeys, detailRatingSummary, applyDetails, placeUrl, cardRoot, visitDetails, readCard,\n' +
  '    expectedCount, activeList, isPlaceOpener, watchCards, scrollerFor, viewportAnchors, stillOpen, listIsLoading, openDetails,\n' +
  '    restoreList, detailCandidate, listDataPlace, listDataPage, applyListData, readListData, listDataAddress };\n})();\n');
runInNewContext(testSource, context, { filename });
const { recordKeys, detailRatingSummary, applyDetails, listDataPlace, listDataPage, applyListData, readListData } = context.captureTest;

// The shape of Google's list response: [[[listId, ...], ..., places at 8, ..., total at 12]].
function listResponse(key, places, total = places.length, prefix = ")]}'\n") {
  const items = places.map(([name, latitude, longitude, pair, mid, address, note, seconds]) => [null,
    [null, null, `${name}, Madrid`, null, address ?? null, [null, null, latitude, longitude], pair, ...(mid ? [mid] : [])],
    name, note ?? '', null, null, null, [], [[1], pair], ...(seconds ? [[seconds, 5000], [seconds, 5000]] : [])]);
  return `${prefix}${JSON.stringify([[[key, 3], 1, [], [], 'Weekend', '', null, null, items, [], [], [], total]])}`;
}

const mapsUrl = 'https://www.google.com/maps/place/Cafe/@40,-3,13z/data=!3m1!5s0x1:0x63!4m6!3m5!1s0x2:0x2a!8m2!3d40.4!4d-3.7';

test('capture reads the selected place ID from a Maps route with a separate context ID', () => {
  assert.deepEqual([...recordKeys({ mapsUrl })], ['cid:42']);
  assert.deepEqual([...recordKeys({ mapsUrl: 'https://www.google.com/maps/place/Cafe?ftid=0x2%3A0x2a' })], ['cid:42']);
  assert.deepEqual([...recordKeys({ mapsUrl: 'https://www.google.com/maps/place/Cafe/data=!3m1!5s0x1:0x63' })], []);
  for (const [url, key] of [
    ['https://maps.google.com/?cid=42', 'cid:42'], ['https://google.com/maps?ludocid=42', 'cid:42'],
    ['https://google.com/maps/place/Cafe?data=!1s0x2%3a0x2a', 'cid:42'],
    ['https://google.com/maps/search/?query_place_id=ChITest', 'google:ChITest'],
    ['https://google.com/maps/?place_id=ChITest', 'google:ChITest'],
    ['https://google.com/maps/?q=place_id%3AChITest', 'google:ChITest'],
    ['https://google.com/maps/place/Cafe/data=!19sChITest', 'google:ChITest'],
    ['https://maps.app.goo.gl/example/', 'short:maps.app.goo.gl/example'],
  ]) assert.deepEqual([...recordKeys({ mapsUrl: url })], [key]);
  assert.deepEqual([...recordKeys({ mapsUrl: 'https://google.com/maps/?place_id=x', placeId: 'ChITest' })], ['google:ChITest']);
  assert.deepEqual([...recordKeys({ mapsUrl: 'https://google.com/maps/place/Cafe/data=%E0!1s0x1:0x2a' })], ['cid:42']);
});

function ratingElement(order, textContent, { inRelatedCard = false, hidden = false } = {}) {
  return {
    order, textContent, parentElement: null,
    getAttribute: () => '', getClientRects: () => hidden ? [] : [{}],
    closest: selector => inRelatedCard && selector.includes('.Nv2PK') ? {} : null,
    querySelector: () => null, querySelectorAll: () => [],
    compareDocumentPosition: other => order < other.order ? 4 : 2,
  };
}

test('detail ratings use the visible place header and ignore other business summaries', () => {
  const correct = ratingElement(3, '4,8 (2.821)');
  const previous = ratingElement(1, '4,7 (4.340)');
  const related = ratingElement(4, '5,0 (2)', { inRelatedCard: true });
  const hidden = ratingElement(4, '4,1 (287)', { hidden: true });
  const afterTabs = ratingElement(7, '4,6 (1.686)');
  const tabs = { order: 6 };
  const before = [previous, related, hidden, afterTabs];
  let groups = [previous, correct, related, hidden, afterTabs];
  const pane = {
    parentElement: null, contains: element => element === pane,
    querySelector: () => tabs, querySelectorAll: () => groups,
  };
  const heading = { parentElement: pane, compareDocumentPosition: group => group.order > 2 ? 4 : 2 };
  assert.deepEqual({ ...detailRatingSummary(pane, heading) }, { rating: '4,8', reviewCount: '2.821' });
  groups = before;
  assert.deepEqual({ ...detailRatingSummary(pane, heading) }, { rating: '', reviewCount: '' });
});

test('detail ratings supplement an incomplete card only when the panel belongs to that place', () => {
  const record = { keys: ['cid:42'], fields: { name: 'Cafe', rating: '4,8', reviewCount: '2.821' } };
  assert.equal(applyDetails(record, { mapsUrl, name: 'previous business', rating: '5', reviewCount: '2' }), false);
  assert.equal(applyDetails(record, { mapsUrl, name: 'cafe', rating: '5', reviewCount: '', address: 'Example address' }), true);
  assert.equal(record.fields.rating, '4,8');
  assert.equal(record.fields.reviewCount, '2.821');
  assert.equal(record.fields.address, 'Example address');
  assert.equal(applyDetails(record, { mapsUrl, name: 'cafe', rating: '4,9', reviewCount: '3.001' }), true);
  assert.equal(record.fields.rating, '4,8');
  assert.equal(record.fields.reviewCount, '2.821');
  record.fields.reviewCount = '';
  assert.equal(applyDetails(record, { mapsUrl, name: 'cafe', rating: '4,9', reviewCount: '3.001' }), true);
  assert.equal(record.fields.rating, '4,9');
  assert.equal(record.fields.reviewCount, '3.001');
});

function fixture(t, { count = 3, expected = count, listKey = 'fixture', hasList = true, opening = true,
  busy = false, detailsMode = 'split', declaredScroll = true, listData = null } = {}) {
  const rows = Array.from({ length: count }, (_, index) => {
    const id = index + 1;
    const path = `/maps/place/Place+${id}/data=!5s0x1:0x63!1s0x1:0x${id.toString(16)}!11m1!2s${listKey}`;
    const entry = opening ? `<button class="SMP2wb" data-place-id="0x1:0x${id.toString(16)}" aria-posinset="${id}">Open</button>` : '';
    return `<article class="BsJqK">${entry}<div class="H1bDYe"><a href="${path}" class="rZF81c">Place ${id}</a>` +
      '<div class="fontBodyMedium">4,8 ★ (2.821)</div><span class="fontBodySmall" data-category="Cafetería">Café</span></div></article>';
  });
  const html = hasList ? `<main><h1 data-list-title>Weekend</h1>${expected == null ? '' : `<h2 data-list-count="${expected}">${expected} yer</h2>`}` +
    `<section id="fixture-scroll" ${declaredScroll ? 'data-list-scroll' : 'style="overflow-y: auto"'}${busy ? ' aria-busy="true"' : ''}>` +
    `${rows.join('')}</section></main>` : '<main><h1>Google Maps</h1></main>';
  const dom = new JSDOM(html, { url: `https://www.google.com/maps/placelists/list/${listKey}`, runScripts: 'outside-only' });
  const { window } = dom;
  t.after(() => window.close());
  let time = 0;
  window.Date = class extends Date { static now() { return time; } };
  const pending = [];
  window.setTimeout = (callback, delay) => pending.push({ callback, delay });
  window.HTMLElement.prototype.getClientRects = function () { return this.hidden ? [] : [{}]; };
  const scroller = window.document.getElementById('fixture-scroll');
  if (scroller) {
    let top = 0;
    const height = 100;
    const content = Math.max(height, count * 60);
    Object.defineProperties(scroller, {
      clientHeight: { value: height }, scrollHeight: { value: content },
      scrollTop: { get: () => top, set: value => { top = Math.max(0, Math.min(value, content - height)); } },
    });
    scroller.getBoundingClientRect = () => ({ top: 0, bottom: height, height });
    for (const [index, card] of [...scroller.children].entries()) {
      const id = index + 1;
      card.getBoundingClientRect = () => ({ top: index * 60 - top, bottom: id * 60 - top, height: 60 });
      card.querySelector('button')?.addEventListener('click', () => {
        if (detailsMode === 'inert') return;
        const address = card.querySelector('a').href;
        if (detailsMode === 'split') window.history.replaceState(null, '', address);
        else {
          window.history.replaceState(null, '', address.replace(/!11m1!2s.+$/, ''));
          scroller.parentElement.hidden = true;
        }
        window.document.querySelector('[data-place-details]')?.remove();
        const detail = window.document.createElement('main');
        detail.setAttribute('data-place-details', '');
        detail.innerHTML = `<div><h1 class="DUwDvf">Place ${id}</h1><div class="F7nice">4,7 (4.340)</div></div>` +
          `<div role="tablist"></div><button data-item-id="address">Example street ${id}, 28000 Madrid</button>` +
          '<article role="article"><div class="F7nice">5 (2)</div></article>';
        if (detailsMode === 'replace' || detailsMode === 'unresponsive') {
          const close = window.document.createElement('button');
          close.setAttribute('aria-label', 'Kapat');
          close.addEventListener('click', () => {
            if (detailsMode === 'unresponsive') return;
            detail.remove();
            scroller.parentElement.hidden = false;
            window.history.replaceState(null, '', `/maps/placelists/list/${listKey}`);
          });
          detail.append(close);
        }
        window.document.body.append(detail);
      });
    }
  }
  const network = { requests: [], observers: [], disconnected: 0 };
  if (listData) {
    window.performance.getEntriesByType = type => type === 'resource' ? (listData.entries || []).map(name => ({ name })) : [];
    window.PerformanceObserver = class {
      constructor(callback) { network.observers.push(callback); }
      observe() {}
      disconnect() { network.disconnected += 1; }
    };
    window.fetch = (url, options) => {
      network.requests.push({ url, options });
      return listData.respond(url);
    };
  }
  runInContext(testSource, dom.getInternalVMContext(), { filename });
  const reader = window.placesVaultMaps;
  async function advanceUntil(predicate) {
    for (let step = 0; step < 320; step += 1) {
      if (predicate()) return;
      const next = pending.shift();
      if (next) { time += next.delay; next.callback(); }
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.fail(`Capture did not reach expected state: ${JSON.stringify(reader.status('job'))}`);
  }
  const readResult = async (id = 'job') => {
    await advanceUntil(() => reader.status(id).result);
    return JSON.parse(JSON.stringify(reader.status(id).result));
  };
  return { reader, scroller, window, advanceUntil, readResult, pending, network };
}

test('capture scans a scrollable list in both directions and keeps rating pairs with the right places', async t => {
  const { reader, scroller, readResult } = fixture(t);
  scroller.scrollTop = 42;
  assert.equal(reader.status('unknown').result.error, 'list-changed');
  reader.start('job');
  assert.equal(reader.finishEarly('job'), false);
  const result = await readResult();
  assert.equal(result.expected, 3);
  assert.equal(result.limited, false);
  assert.equal(result.detailsRead, 3);
  assert.deepEqual(result.rows.map(row => [row.name, row.rating, row.reviewCount, row.address]), [
    ['Place 1', '4,8', '2.821', 'Example street 1, 28000 Madrid'],
    ['Place 2', '4,8', '2.821', 'Example street 2, 28000 Madrid'],
    ['Place 3', '4,8', '2.821', 'Example street 3, 28000 Madrid'],
  ]);
  assert.equal(scroller.scrollTop, 42);
  assert.equal(reader.pauseReading('job'), false);
});

test('pause creates a restorable checkpoint, resume checks that list, and stopping has its own terminal state', async t => {
  const { reader, advanceUntil, readResult } = fixture(t, { count: 6, opening: false });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.canPause);
  assert.equal(reader.pauseReading('job'), true);
  assert.equal(reader.finishEarly('job'), false);
  const { paused } = await readResult();
  assert.equal(paused.listId, 'fixture');
  assert.equal(paused.stage, 'loading');
  assert.ok(paused.records.length > 0);
  reader.start('other', { ...paused, listId: 'different' });
  assert.equal((await readResult('other')).error, 'resume-other-list');
  reader.start('resumed', paused);
  const complete = await readResult('resumed');
  assert.equal(complete.rows.length, 6);
  assert.equal(complete.detailsRead, 0);
  reader.start('cancelled');
  reader.cancel('cancelled');
  assert.equal((await readResult('cancelled')).error, 'cancelled');
});

test('loading path decisions cover empty, unavailable, incomplete, unbounded and stalled lists', async t => {
  const cases = [
    ['empty list', { count: 0 }, [0, 0, false]], ['missing list', { hasList: false }, 'list-not-open'],
    ['unavailable cards', { count: 0, expected: 2 }, 'list-not-readable'],
    ['unknown list size', { count: 1, expected: null, opening: false }, [null, 1, false]],
    ['partial list', { count: 2, expected: 3, opening: false }, [3, 2, true]],
    ['loader stalled', { count: 2, expected: 3, busy: true, opening: false }, [3, 2, true]],
  ];
  for (const [label, options, expected] of cases) await t.test(label, async t => {
    const { reader, readResult } = fixture(t, options);
    reader.start('job');
    const result = await readResult();
    if (typeof expected === 'string') assert.equal(result.error, expected);
    else assert.deepEqual([result.expected, result.rows.length, result.limited], expected);
  });
});

test('a list Google keeps without an ID is read one place at a time and says so', async t => {
  const { reader, advanceUntil, readResult } = fixture(t, { listKey: '' });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.stage === 'details');
  const { progress } = reader.status('job');
  assert.deepEqual([progress.keyless, progress.canPause], [true, false], 'Without an ID there is no draft to resume');
  const result = await readResult();
  assert.deepEqual([result.listId, result.key, result.detailsRead, result.rows.length], ['', 'Weekend', 3, 3]);
});

test('capture reads textual list totals and restores a replaced list after opening details', async t => {
  const { reader, scroller, readResult, window } = fixture(t, { count: 2, declaredScroll: false, detailsMode: 'replace' });
  const heading = scroller.parentElement.querySelector('h2');
  heading.removeAttribute('data-list-count');
  const spinner = window.document.createElement('div');
  spinner.setAttribute('role', 'progressbar');
  spinner.style.opacity = '1';
  scroller.append(spinner);
  reader.start('job');
  await new Promise(resolve => setImmediate(resolve));
  const resultPromise = readResult();
  await new Promise(resolve => setImmediate(resolve));
  spinner.remove();
  const result = await resultPromise;
  assert.equal(result.expected, 2);
  assert.equal(result.detailsRead, 2);
  assert.equal(result.detailInterrupted, false);
  assert.equal(result.detailStop, '');
  assert.equal(window.location.pathname, '/maps/placelists/list/fixture');
});

test('detail traversal interruption preserves the already verified list', async t => {
  for (const detailsMode of ['no-restore', 'unresponsive']) await t.test(detailsMode, async t => {
    const { reader, readResult } = fixture(t, { count: 3, detailsMode });
    reader.start('job');
    const result = await readResult();
    assert.equal(result.rows.length, 3);
    assert.equal(result.detailsRead, 1);
    assert.equal(result.detailInterrupted, true);
    assert.equal(result.detailStop, 'list-closed');
  });
});

test('new identity on a provisional card replaces the duplicate occurrence', async t => {
  const { reader, scroller, advanceUntil, readResult, window } = fixture(t, { count: 2, expected: 1, opening: false });
  const [unidentified, identified] = scroller.children;
  const first = unidentified.querySelector('a');
  first.removeAttribute('href');
  first.textContent = identified.querySelector('a').textContent;
  const note = window.document.createElement('span');
  note.setAttribute('data-place-note', 'Note from provisional row');
  unidentified.append(note);
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.found === 2);
  first.href = identified.querySelector('a').href;
  const result = await readResult();
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].note, 'Note from provisional row');
  assert.equal(result.rows[0].identities[0], 'cid:2');
});

test('unfinished and stale checklists can finish early or restart after their cursor no longer matches', async t => {
  const { reader, advanceUntil, readResult, scroller } = fixture(t, { count: 8, expected: 9, opening: false });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.canPause);
  const { checkpoint } = reader.status('job', true);
  assert.equal(reader.finishEarly('job'), true);
  assert.equal(reader.pauseReading('job'), false);
  const result = await readResult();
  assert.equal(result.limited, true);
  assert.ok(result.rows.length < 9);
  reader.start('resume', { ...checkpoint, anchors: ['changed'] });
  await advanceUntil(() => reader.status('resume').progress?.restarted);
  assert.ok(scroller.scrollTop >= 0);
  assert.equal((await readResult('resume')).rows.length, 8);
});

test('both verification and detail checkpoints resume at the same list', async t => {
  for (const stage of ['reading', 'details']) await t.test(stage, async t => {
    const { reader, advanceUntil, readResult } = fixture(t, { count: 6 });
    reader.start('job');
    await advanceUntil(() => reader.status('job').progress?.stage === stage);
    assert.equal(reader.status('job', true).checkpoint.stage, stage);
    assert.equal(reader.pauseReading('job'), true);
    const { paused } = await readResult();
    assert.equal(paused.stage, stage);
    reader.start('resumed', paused);
    assert.equal((await readResult('resumed')).rows.length, 6);
  });
});

test('capture ignores external links, uses the outer saved card and reuses an open verified detail', async t => {
  const { scroller, window } = fixture(t, { count: 1 });
  const { placeUrl, cardRoot, visitDetails, readCard } = window.captureTest;
  const card = scroller.firstElementChild;
  const wrapper = window.document.createElement('div');
  wrapper.className = 'BsJqK';
  scroller.append(wrapper);
  wrapper.append(card);
  assert.equal(cardRoot(card.querySelector('button'), scroller), wrapper);
  for (const data of ['', 'https://example.test/point', 'http://www.google.com/maps/place/Point', 'https://[bad-url']) assert.equal(placeUrl(data), '');
  assert.equal(placeUrl('https://maps.app.goo.gl/example'), 'https://maps.app.goo.gl/example');
  assert.equal(placeUrl('https://www.google.com/maps?cid=1'), 'https://www.google.com/maps?cid=1');
  const parsed = readCard(card);
  const record = { keys: ['cid:1'], fields: parsed.fields };
  parsed.item.click();
  const visit = await visitDetails({ panel: scroller.parentElement, key: 'fixture' }, { card, item: parsed.item, record }, {});
  assert.equal(visit.read, true);
  assert.match(record.fields.address, /Example street 1/);
});

test('list card decisions handle localized counts, hidden cards, status labels and incomplete ratings', t => {
  const { window } = fixture(t, { count: 0 });
  const { readCard, placeUrl } = window.captureTest;
  const create = html => {
    const root = window.document.createElement('div');
    root.innerHTML = html;
    window.document.body.append(root);
    return root.firstElementChild;
  };
  const cases = [
    ['structured values', '<button data-place-id="ChITest" data-result-index="6" aria-label="Cafe A" data-place-status="operational">' +
      '<span data-rating="4,4"></span><span data-review-count="1687"></span><span data-category="Cafetería"></span>' +
      '<span data-city="Madrid"></span><span data-note="Personal list note"></span></button>',
    { name: 'Cafe A', rating: '4,4', reviewCount: '1687', sourceStatus: 'operational', sourceCategory: 'Cafetería', city: 'Madrid', note: 'Personal list note' }],
    ['Spanish accessibility labels', '<article data-place-name="Cafe B"><span aria-label="4,6 estrellas"></span>' +
      '<span aria-label="5.122 reseñas"></span><span aria-label="Categoría: Pizzería"></span>' +
      '<span aria-label="Dirección: Calle A, 28000 Madrid"></span><span aria-label="Nota: Outdoor seats"></span></article>',
    { name: 'Cafe B', rating: '4,6', reviewCount: '5.122', sourceCategory: 'Pizzería', address: 'Calle A, 28000 Madrid', note: 'Outdoor seats' }],
    ['German text without verified category', '<article><a href="https://maps.google.com/?cid=4">Restaurant C</a>' +
      '<span class="fontBodySmall">Dauerhaft geschlossen.</span><span class="fontBodySmall">Restaurant</span></article>',
    { name: 'Restaurant C', rating: '', reviewCount: '', sourceStatus: 'closed_permanently', sourceCategory: '', categoryCandidate: 'Restaurant' }],
    ['rendered text and incomplete count', '<article data-place-name="D"><span class="fontBodyMedium">4,8 ★</span>' +
      '<span data-review-count="1.23"></span><span class="fontBodySmall">Bakery</span></article>',
    { name: 'D', rating: '4,8', reviewCount: '', sourceCategory: 'Bakery' }],
    ['unrated and closed', '<article data-place-name="E"><span class="fontBodyMedium">6,1 (12)</span>' +
      '<span class="fontBodySmall">Kalıcı olarak kapalı</span></article>', { name: 'E', rating: '', sourceStatus: 'closed_permanently' }],
  ];
  for (const [label, html, expected] of cases) {
    const parsed = readCard(create(html));
    assert.ok(parsed, label);
    for (const [field, value] of Object.entries(expected)) assert.equal(parsed.fields[field], value, `${label} ${field}`);
  }
  for (const markup of ['<article hidden data-place-name="Hidden"></article>', '<article></article>',
    '<button data-place-id="12" aria-label="Permanently closed"></button>']) assert.equal(readCard(create(markup)), null);
  assert.equal(placeUrl('https://user:pass@google.com/maps/place/Cafe'), '');
});

function page(window, html, path) {
  if (path) window.history.replaceState(null, '', path);
  window.document.body.innerHTML = html;
  return window.document.body;
}

function cardList(window, cards, { height = 200 } = {}) {
  const scroller = window.document.createElement('section');
  scroller.innerHTML = cards.join('');
  window.document.body.append(scroller);
  let top = 0;
  Object.defineProperty(scroller, 'scrollTop', { get: () => top, set: value => { top = value; } });
  Object.defineProperty(scroller, 'clientHeight', { value: height });
  scroller.getBoundingClientRect = () => ({ top: 0, bottom: height, height });
  for (const [index, card] of [...scroller.children].entries()) {
    card.getBoundingClientRect = () => ({ top: index * 60 - top, bottom: (index + 1) * 60 - top, height: 60 });
  }
  return scroller;
}

test('a second injection keeps the running reader instead of replacing it', t => {
  const { reader, window } = fixture(t, { count: 1 });
  runInContext(testSource, window, { filename });
  assert.equal(window.placesVaultMaps, reader);
});

test('list detection reads summary totals and needs list evidence when the URL has no list key', t => {
  const { window } = fixture(t, { count: 0 });
  const { activeList, expectedCount } = window.captureTest;
  const summary = window.document.createElement('section');
  summary.innerHTML = '<div class="wuvLZe"><h2>12 yer</h2></div>';
  assert.equal(expectedCount(summary), 12);
  page(window, '<div role="main"></div><main><h1 data-list-title>Weekend</h1><article class="BsJqK">' +
    '<button class="SMP2wb" aria-label="Cafe"></button></article></main>', '/maps/@40,-3,12z');
  assert.deepEqual([activeList().name, activeList().key, activeList().expected], ['Weekend', '', null]);
  page(window, '<main><h1 data-list-title>Weekend</h1><h2 data-list-count="4">4 yer</h2></main>');
  assert.equal(activeList().expected, 4);
  page(window, '<main><h1>Weekend</h1><button aria-label="Share list"></button><h2>3 places</h2></main>');
  assert.equal(activeList().expected, 3);
  page(window, '<main><h1>Weekend</h1><button aria-label="Share list"></button></main>');
  assert.equal(activeList(), null);
});

test('list cards read content attributes, review wording, fuller types, hidden type labels and Nordic postcodes', t => {
  const { window } = fixture(t, { count: 0 });
  const { readCard, isPlaceOpener, cardRoot } = window.captureTest;
  const create = html => {
    const root = window.document.createElement('div');
    root.innerHTML = html;
    window.document.body.append(root);
    return root.firstElementChild;
  };
  const cases = [
    ['content rating and bracketed count', '<article data-place-name="F"><span itemprop="ratingValue">4,5</span><span class="UY7F9">(1.234)</span></article>',
      { rating: '4,5', reviewCount: '1.234' }],
    ['worded review count', '<article data-place-name="G"><span data-rating="4,1"></span><span data-review-count="250 reviews"></span></article>',
      { rating: '4,1', reviewCount: '250' }],
    ['separated score and count', '<article data-place-name="H"><span class="fontBodyMedium">4,5 ★ · (120)</span></article>',
      { rating: '4,5', reviewCount: '120' }],
    ['spelled-out score and reviews', '<article data-place-name="I"><span class="fontBodyMedium">4,5 yıldız 120 yorum</span></article>',
      { rating: '4,5', reviewCount: '120' }],
    ['hidden labels', '<article data-place-name="J"><span data-category="Hidden type" hidden></span>' +
      '<meta itemprop="category" content="Pizzería" hidden></article>', { sourceCategory: 'Pizzería', categoryLabelSource: 'list' }],
    ['fuller type', '<article data-place-name="K"><span data-category="Restaurant"></span><span data-category="Restaurant italiano"></span></article>',
      { sourceCategory: 'Restaurant italiano' }],
    ['postcode after the city', '<article data-place-name="L"><span data-address="Storgatan 1, Stockholm 111 22"></span></article>',
      { address: 'Storgatan 1, Stockholm 111 22', city: 'Stockholm' }],
    ['no locality', '<article data-place-name="M"><span data-address="Main Road 5, Somewhere"></span></article>', { city: '' }],
    ['price range with a short currency name', '<article data-place-name="N"><span class="fontBodyMedium">4,5 ★ (120)</span>' +
      '<span class="fontBodySmall">L 20–40</span></article>', { sourceCategory: '', categoryCandidate: '' }],
    ['price range then the type', '<article data-place-name="O"><span class="fontBodyMedium">4,5 ★ (120)</span>' +
      '<span class="fontBodySmall">20–40 TL</span><span class="fontBodySmall">Pastane</span></article>', { sourceCategory: 'Pastane' }],
  ];
  for (const [label, html, expected] of cases) {
    const parsed = readCard(create(html));
    for (const [field, value] of Object.entries(expected)) assert.equal(parsed.fields[field], value, `${label} ${field}`);
  }
  assert.equal(readCard(create('<button data-place-id="ChITest"></button>')), null);
  const opener = create('<button data-place-id="0x1:0x7" aria-label="Cafe"></button>');
  assert.equal(isPlaceOpener(opener, 'cafe'), true);
  assert.equal(isPlaceOpener(opener, 'Other'), false);
  const loose = create('<section><button data-place-id="1"></button></section>');
  assert.equal(cardRoot(loose.firstElementChild, loose), loose.firstElementChild);
  const nested = create('<div role="listitem"><section><button data-place-id="2"></button></section></div>');
  const panel = nested.firstElementChild;
  assert.equal(cardRoot(panel.firstElementChild, panel), panel.firstElementChild);
});

test('detail panes need a container and read their own type, phone, website and region', t => {
  const { window } = fixture(t, { count: 0 });
  const { openDetails } = window.captureTest;
  page(window, '<h1 class="DUwDvf">Cafe Uno</h1>', '/maps/place/Cafe+Uno/data=!1s0x1:0x5');
  assert.equal(openDetails(), null);
  page(window, '<main data-place-details><h1 class="DUwDvf">Cafe Uno</h1><button class="DkEaL">Cafetería</button>' +
    '<button data-item-id="address">Calle 1, 28000 Madrid</button><button data-item-id="phone:tel:+34911222333">911</button>' +
    '<a data-item-id="authority" href="https://cafe.example/">cafe.example</a><span data-region="Comunidad de Madrid"></span>' +
    '<span data-country="ES"></span></main>');
  const detail = openDetails();
  assert.deepEqual([detail.name, detail.sourceCategory, detail.categoryLabelSource, detail.phone, detail.website, detail.region, detail.country, detail.city],
    ['cafe uno', 'Cafetería', 'details', '+34911222333', 'https://cafe.example/', 'Comunidad de Madrid', 'ES', 'Madrid']);
});

test('detail ratings stop when the place header has competing summaries', () => {
  const first = ratingElement(3, '4,8 (2.821)');
  const second = ratingElement(4, '4,2 (17)');
  const pane = {
    parentElement: null, contains: element => element === pane,
    querySelector: () => ({ order: 9 }), querySelectorAll: () => [first, second],
  };
  const heading = { parentElement: pane, compareDocumentPosition: () => 4 };
  assert.deepEqual({ ...detailRatingSummary(pane, heading) }, { rating: '', reviewCount: '' });
});

test('page helpers fall back to the Maps scroller, accept an opened place and ignore hidden or card loaders', t => {
  const { window, scroller } = fixture(t, { count: 1 });
  const { scrollerFor, stillOpen, listIsLoading } = window.captureTest;
  const panel = window.document.createElement('main');
  panel.innerHTML = '<div class="m6QErb DxyBCb kA9KIf"><article class="BsJqK"><a class="rZF81c" href="/maps/place/A">A</a></article></div>';
  assert.equal(scrollerFor(panel), panel.firstElementChild);
  panel.firstElementChild.className = '';
  assert.equal(scrollerFor(panel), panel);
  const main = scroller.parentElement;
  const context = { panel: main, heading: main.querySelector('h1'), name: 'Weekend', key: 'fixture' };
  window.history.replaceState(null, '', '/maps/place/Place+1/data=!1s0x1:0x1');
  assert.equal(stillOpen(context, true), true);
  assert.equal(stillOpen(context), false);
  scroller.insertAdjacentHTML('beforeend', '<div role="progressbar" hidden></div><div role="progressbar" style="opacity: 0"></div>');
  scroller.firstElementChild.insertAdjacentHTML('beforeend', '<div role="progressbar"></div>');
  assert.equal(listIsLoading(scroller), false);
});

const mutationsDelivered = () => new Promise(resolve => setImmediate(resolve));

test('the card watcher keeps one record per place as cards gain a title, move or change wording', async t => {
  const { window } = fixture(t, { count: 0 });
  const { watchCards, viewportAnchors } = window.captureTest;
  const scroller = cardList(window, [
    '<div class="BsJqK"><button class="SMP2wb" data-place-id="0x1:0x7" aria-posinset="1" aria-label="Loading"></button></div>',
    '<div class="BsJqK" hidden><a class="rZF81c" href="/maps/place/Hidden">Hidden</a></div>',
    '<div class="BsJqK"><button class="SMP2wb" aria-posinset="3"></button><span class="rZF81c">Place 3</span></div>',
  ]);
  const records = new Set();
  const watcher = watchCards(scroller, records);
  t.after(() => watcher.disconnect());
  assert.equal(watcher.read(), true);
  assert.equal(records.size, 2);
  assert.equal(viewportAnchors(scroller).length, 2);
  const [first, , third] = scroller.children;
  first.insertAdjacentHTML('beforeend', '<span class="rZF81c">Place 7</span>');
  first.querySelector('button').setAttribute('aria-posinset', '2');
  third.querySelector('.rZF81c').firstChild.data = 'Place three';
  await mutationsDelivered();
  assert.equal(watcher.read(), true);
  assert.deepEqual([...records].map(record => record.fields.name), ['Place 7', 'Place three']);
  assert.deepEqual([...[...records][0].slots], ['index:1', 'index:2']);
});

test('the card watcher merges a provisional reading into a verified record without overwriting verified details', async t => {
  const { window } = fixture(t, { count: 0 });
  const { watchCards } = window.captureTest;
  const scroller = cardList(window, [
    '<div class="BsJqK"><button class="SMP2wb" aria-posinset="1"></button><a class="rZF81c">Place 1</a>' +
      '<span data-address="Card street 2, 28000 Madrid"></span><span data-place-note="Card note"></span></div>',
    '<div class="BsJqK"><button class="SMP2wb" data-place-id="0x1:0x8" aria-posinset="2"></button><a class="rZF81c">Place 8</a>' +
      '<span data-category="Restaurant"></span></div>',
  ]);
  const provisional = { keys: [], slots: ['index:1', 'index:5'], fields: { name: 'Place 1' } };
  const other = { keys: ['cid:5'], slots: ['index:5'], fields: { name: 'Other' } };
  const verified = { keys: ['cid:7'], slots: ['index:9'], detailRead: true,
    fields: { name: 'Place 1', address: 'Verified street 1, 28000 Madrid', note: 'Old note' } };
  const fuller = { keys: ['cid:8'], slots: ['index:2'], fields: { name: 'Place 8', sourceCategory: 'Restaurant italiano' } };
  const records = new Set([provisional, other, verified, fuller]);
  const watcher = watchCards(scroller, records);
  t.after(() => watcher.disconnect());
  watcher.read();
  assert.equal(fuller.fields.sourceCategory, 'Restaurant italiano');
  assert.equal(provisional.fields.address, 'Card street 2, 28000 Madrid');
  const card = scroller.firstElementChild;
  card.querySelector('a').setAttribute('href', '/maps/place/Place+1/data=!1s0x1:0x7');
  card.insertAdjacentHTML('beforeend', '<span data-rating="4,6"></span>');
  await mutationsDelivered();
  watcher.read();
  assert.equal(records.has(provisional), false);
  assert.deepEqual(verified.slots, ['index:9', 'index:1']);
  assert.deepEqual(other.slots, ['index:5']);
  assert.equal(verified.fields.address, 'Verified street 1, 28000 Madrid');
  assert.equal(verified.fields.note, 'Card note');
  assert.equal(verified.fields.rating, '4,6');
});

test('detail candidates skip unreadable, conflicting and distant cards with the same title', t => {
  const { window } = fixture(t, { count: 0 });
  const { detailCandidate } = window.captureTest;
  const scroller = cardList(window, [
    '<div class="BsJqK" hidden><button class="SMP2wb"></button><a class="rZF81c">Place 1</a></div>',
    '<div class="BsJqK"><button class="SMP2wb"></button><a class="rZF81c" href="/maps/place/Place+1/data=!1s0x1:0x9">Place 1</a></div>',
    '<div class="BsJqK"><button class="SMP2wb"></button><a class="rZF81c">Place 1</a></div>',
  ]);
  assert.equal(detailCandidate(scroller, { keys: ['cid:1'], fields: { name: 'Place 1' } }), undefined);
  const near = detailCandidate(scroller, { keys: [], position: 120, fields: { name: 'Place 1' } });
  assert.equal(near.card, scroller.children[2]);
});

test('opening details waits for the selected place and ignores other lists, other places and stale panes', async t => {
  const { window, advanceUntil } = fixture(t, { count: 0 });
  const { visitDetails } = window.captureTest;
  const { document } = window;
  const scroller = cardList(window, ['<div class="BsJqK"><button class="SMP2wb"></button><a class="rZF81c">Place 1</a></div>']);
  const card = scroller.firstElementChild;
  const item = card.querySelector('button');
  const context = { panel: scroller, key: 'fixture' };
  const showDetail = (name, path, extra = '') => {
    document.querySelector('[data-place-details]')?.remove();
    window.history.replaceState(null, '', path);
    const pane = document.createElement('main');
    pane.setAttribute('data-place-details', '');
    pane.innerHTML = `<h1 class="DUwDvf">${name}</h1>${extra}`;
    document.body.append(pane);
    return pane;
  };
  const visit = async (record, onClick, steps = () => false) => {
    item.onclick = onClick;
    let outcome;
    const running = visitDetails(context, { card, item, record }, {}).then(value => { outcome = { value }; });
    await advanceUntil(() => steps() || outcome);
    return { running, outcome: () => outcome?.value };
  };
  const settled = async (...args) => {
    const { running, outcome } = await visit(...args);
    await running;
    return outcome();
  };
  const record = () => ({ keys: ['cid:1'], fields: { name: 'Place 1' } });
  assert.equal(await settled({ ...record(), detailRead: true }, null), null);
  assert.equal(await settled(record(), () => window.history.replaceState(null, '', '/maps/placelists/list/other')), null);
  window.history.replaceState(null, '', '/maps/placelists/list/fixture');
  assert.equal(await settled(record(), () => {}), null);
  assert.equal(await settled(record(), () => showDetail('Place 9', '/maps/place/Place+9/data=!1s0x1:0x9')), null);
  window.navigation = { currentEntry: { index: 4 } };
  const typed = record();
  const read = await settled(typed, () => showDetail('Place 1', '/maps/place/Place+1/data=!1s0x1:0x1', '<button class="DkEaL">Cafetería</button>'));
  delete window.navigation;
  assert.deepEqual([read.read, read.historyIndex, typed.fields.sourceCategory], [true, 4, 'Cafetería']);

  const pane = showDetail('Place 1', '/maps/place/Place+1/data=!1s0x1:0x1', '<button data-item-id="address">Old street 1, 28000 Madrid</button>');
  const provisional = { keys: [], fields: { name: 'Place 1' } };
  let polls = 0;
  const stale = await visit(provisional, () => window.history.replaceState(null, '', '/maps/place/Place+1/data=!1s0x1:0x3'), () => ++polls > 6);
  assert.equal(stale.outcome(), undefined);
  pane.querySelector('button').textContent = 'New street 3, 28000 Madrid';
  await advanceUntil(() => stale.outcome());
  await stale.running;
  assert.equal(stale.outcome().read, true);
  assert.match(provisional.fields.address, /New street 3/);
});

test('restoring the list after details handles a replaced scroller, a closed list and history navigation', async t => {
  const { window, scroller, advanceUntil } = fixture(t, { count: 2 });
  const { restoreList, openDetails } = window.captureTest;
  const main = scroller.parentElement;
  const context = { panel: main, heading: main.querySelector('h1'), name: 'Weekend', key: 'fixture' };
  assert.equal(await restoreList(context, window.document.createElement('section'), null), scroller);
  main.hidden = true;
  assert.equal(await restoreList(context, scroller, null), null);
  window.history.replaceState(null, '', '/maps/place/Place+1/data=!1s0x1:0x1');
  const pane = window.document.createElement('main');
  pane.setAttribute('data-place-details', '');
  pane.innerHTML = '<h1 class="DUwDvf">Place 1</h1>';
  window.document.body.append(pane);
  const detail = openDetails(context);
  window.navigation = { currentEntry: { index: 3 } };
  window.history.back = () => {
    pane.remove();
    main.hidden = false;
    window.history.replaceState(null, '', '/maps/placelists/list/fixture');
  };
  let restored;
  const running = restoreList(context, scroller, { detail, historySize: window.history.length, historyIndex: 2 })
    .then(value => { restored = value; });
  await advanceUntil(() => restored);
  await running;
  assert.equal(restored, scroller);
});

test('a list without a URL key is still read but never offers a draft', async t => {
  const { reader, advanceUntil, readResult } = fixture(t, { count: 2, listKey: '' });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.stage === 'details');
  assert.equal(reader.status('job').progress.canPause, false);
  assert.equal(reader.status('job', true).checkpoint, undefined);
  const result = await readResult();
  assert.deepEqual([result.key, result.listId, result.detailsRead], ['Weekend', '', 2]);
});

test('a details draft without card positions resumes, and stopping it at once ends without reading', async t => {
  const { reader, advanceUntil, readResult } = fixture(t, { count: 6 });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.stage === 'details');
  assert.equal(reader.pauseReading('job'), true);
  const { paused } = await readResult();
  const withoutPositions = () => ({ ...structuredClone(paused), records: paused.records.map(({ position, ...record }) => structuredClone(record)) });
  reader.start('resumed', withoutPositions());
  assert.equal((await readResult('resumed')).rows.length, 6);
  reader.start('stopped', withoutPositions());
  reader.cancel('stopped');
  assert.equal((await readResult('stopped')).error, 'cancelled');
});

test('three details that never open stop the detail pass but keep the verified list', async t => {
  const { reader, readResult } = fixture(t, { count: 3, detailsMode: 'inert' });
  reader.start('job');
  const result = await readResult();
  assert.deepEqual([result.rows.length, result.detailsRead, result.detailInterrupted, result.detailStop], [3, 0, true, 'failed']);
});

test('finishing during the detail pass saves the list and says the details were cut short', async t => {
  const { reader, advanceUntil, readResult } = fixture(t, { count: 4 });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.stage === 'details');
  assert.equal(reader.finishEarly('job'), true);
  const result = await readResult();
  assert.equal(result.rows.length, 4);
  assert.ok(result.detailsRead < 4);
  assert.deepEqual([result.detailInterrupted, result.detailStop], [true, 'stopped']);
});

test('details stop when the list closes between two place visits', async t => {
  const { reader, scroller, window, advanceUntil, readResult } = fixture(t, { count: 4 });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.stage === 'details');
  scroller.children[2].querySelector('button').remove();
  const schedule = window.setTimeout;
  window.setTimeout = (callback, delay) => schedule(delay === 235 ? () => {
    callback();
    queueMicrotask(() => { scroller.parentElement.hidden = true; });
  } : callback, delay);
  const result = await readResult();
  assert.deepEqual([result.rows.length, result.detailsRead, result.detailInterrupted, result.detailStop], [4, 2, true, 'list-closed']);
});

test('the verification pass reports a stop or a closed list', async t => {
  for (const [label, act, error] of [
    ['stopped', reader => reader.cancel('job'), 'cancelled'],
    ['closed', (reader, scroller) => { scroller.parentElement.hidden = true; }, 'list-changed'],
  ]) await t.test(label, async t => {
    const { reader, scroller, advanceUntil, readResult } = fixture(t, { count: 6, opening: false });
    reader.start('job');
    await advanceUntil(() => reader.status('job').progress?.stage === 'reading');
    act(reader, scroller);
    assert.equal((await readResult()).error, error);
  });
});

test('finishing early after every place loaded saves the full list without a retry draft', async t => {
  const { reader, advanceUntil, readResult } = fixture(t, { count: 3, opening: false });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.found === 3);
  assert.equal(reader.status('job').progress.stage, 'loading');
  assert.equal(reader.finishEarly('job'), true);
  const result = await readResult();
  assert.deepEqual([result.limited, result.rows.length, result.checkpoint], [false, 3, undefined]);
});

test('loading ends cleanly when it is stopped before the list appears or the list closes', async t => {
  await t.test('stopped while waiting for the list', async t => {
    const { reader, readResult } = fixture(t, { hasList: false });
    reader.start('job');
    reader.cancel('job');
    assert.equal((await readResult()).error, 'cancelled');
  });
  await t.test('closed while loading', async t => {
    const { reader, scroller, advanceUntil, readResult } = fixture(t, { count: 6, opening: false });
    reader.start('job');
    await advanceUntil(() => reader.status('job').progress?.found > 0);
    scroller.parentElement.hidden = true;
    assert.equal((await readResult()).error, 'list-changed');
  });
  await t.test('closed right after a pause request', async t => {
    const { reader, scroller, advanceUntil, readResult } = fixture(t, { count: 6, opening: false });
    reader.start('job');
    await advanceUntil(() => reader.status('job').progress?.canPause);
    assert.equal(reader.pauseReading('job'), true);
    scroller.parentElement.hidden = true;
    assert.equal((await readResult()).error, 'list-changed');
  });
});

const reply = body => Promise.resolve({ ok: true, text: async () => body });
const pageAddress = 'https://www.google.com/maps/preview/entitylist/getlist?authuser=2&hl=tr&pb=!1m6!1sfixture';

test('the list response fills every location so no place has to be opened', async t => {
  const places = [1, 2, 3].map(id => [`Place ${id}`, 40 + id / 10, -3 - id / 10, ['1', String(id)], id === 2 ? '/g/11fixture' : '', `Street ${id}`,
    id === 1 ? 'Ask for the terrace' : '', id === 3 ? null : 1700000000 + id]);
  const { reader, readResult, advanceUntil, window, network } = fixture(t, { count: 3, listData: {
    entries: ['https://www.google.com/maps/vt/tile.png', pageAddress], respond: () => reply(listResponse('fixture', places)),
  } });
  reader.start('job');
  await advanceUntil(() => reader.status('job').progress?.stage === 'locations');
  assert.equal(reader.status('job').progress.canPause, false, 'The short location step cannot be paused');
  const result = await readResult();
  assert.deepEqual(network.requests.map(request => [request.url, request.options.credentials]), [[pageAddress, 'include']],
    'Only the page\'s own list request is read again when it already holds every place');
  assert.equal(network.disconnected, 1);
  assert.deepEqual([result.detailsRead, result.detailInterrupted, result.detailStop], [0, false, '']);
  assert.equal(window.location.pathname, '/maps/placelists/list/fixture', 'No place was opened');
  assert.deepEqual(result.rows.map(row => [row.latitude, row.longitude, row.address]),
    [[40.1, -3.1, 'Street 1'], [40.2, -3.2, 'Street 2'], [40.3, -3.3, 'Street 3']]);
  assert.match(result.rows[0].mapsUrl, /!1s0x1:0x1/, 'The link read from the row is kept');
  assert.deepEqual(result.rows.map(row => [row.note ?? '', row.savedAt ?? null]),
    [['Ask for the terrace', 1700000001000], ['', 1700000002000], ['', null]], 'Google notes and save times come along');
});

test('places the list response cannot vouch for still go through the detail pass', async t => {
  const other = 'https://www.google.com/maps/preview/entitylist/getlist?pb=other';
  const page = listResponse('fixture', [
    ['Place 1', 40.1, -3.1, ['1', '1']],
    ['Place 2', 40.2, -3.2, ['1', '99']],
    ['Place 3', 40.3, -3.3, null],
    ['Place 9', 40.9, -3.9, ['1', '9']],
  ], 5);
  const responses = new Map([[pageAddress, page], [other, listResponse('other', [['Place 4', 1, 1, ['1', '4']]])]]);
  const { reader, readResult, advanceUntil, window, network } = fixture(t, { count: 4, listData: {
    respond: url => responses.has(url) ? reply(responses.get(url)) : Promise.resolve({ ok: false }),
  } });
  window.history.replaceState(null, '', '/maps/placelists/list/fixture?authuser=2');
  reader.start('job');
  await advanceUntil(() => network.observers.length === 1);
  network.observers[0]({ getEntries: () => [{ name: other }, { name: pageAddress }, { name: pageAddress }] });
  const result = await readResult();
  assert.deepEqual(network.requests.slice(0, 2).map(request => request.url), [other, pageAddress],
    'Requests the page makes during the capture are read too, each once');
  const fallback = new URL(network.requests.at(-1).url);
  assert.deepEqual([fallback.pathname, fallback.searchParams.get('authuser'), fallback.searchParams.get('hl')],
    ['/maps/preview/entitylist/getlist', '2', 'en'], 'A short page is completed with the list address built from the open tab');
  assert.match(fallback.searchParams.get('pb'), /^!1m6!1sfixture!/);
  assert.equal(network.requests.length, 3);
  assert.deepEqual(result.rows.map(row => row.latitude ?? null), [40.1, null, 40.3, null],
    'A conflicting place ID and an unlisted place are left to the detail pass');
  assert.equal(result.detailsRead, 2);
});

test('the location step gives up after its wait or when the capture is cancelled', async t => {
  await t.test('no answer', async t => {
    const { reader, readResult } = fixture(t, { count: 1, listData: { respond: () => new Promise(() => {}) } });
    reader.start('job');
    const result = await readResult();
    assert.deepEqual([result.rows.length, result.rows[0].latitude, result.detailsRead], [1, undefined, 1]);
  });
  await t.test('cancelled', async t => {
    const { reader, readResult, advanceUntil } = fixture(t, { count: 1, listData: { respond: () => new Promise(() => {}) } });
    reader.start('job');
    await advanceUntil(() => reader.status('job').progress?.stage === 'locations');
    reader.cancel('job');
    assert.equal((await readResult()).error, 'cancelled');
  });
});

test('list response places need a name and valid coordinates; their IDs become Google links', () => {
  const place = listDataPlace([null, [null, null, 'Cafe, Madrid', null, 'Calle 1', [null, null, 40.5, -3.5], ['-1', '42'], '/g/11test'], 'Cafe']);
  assert.deepEqual(JSON.parse(JSON.stringify(place)), {
    name: 'Cafe', latitude: 40.5, longitude: -3.5, address: 'Calle 1', keys: ['cid:42'], note: '', savedAt: null,
    mapsUrl: 'https://www.google.com/maps/place/Cafe/data=!4m6!3m5!1s0xffffffffffffffff:0x2a!8m2!3d40.5!4d-3.5!16s%2Fg%2F11test',
  });
  assert.equal(listDataPlace([null, [null, null, '', null, null, [null, null, 1, 2], ['1', '2']], 'Two words']).mapsUrl,
    'https://www.google.com/maps/place/Two+words/data=!4m5!3m4!1s0x1:0x2!8m2!3d1!4d2');
  for (const item of [null, [null, null, 'No point'], [null, [null, null, '', null, null, [null, null, 91, 0]], 'Pole'],
    [null, [null, null, '', null, null, [null, null, 0, 181]], 'Edge'], [null, [null, null, '', null, null, [null, null, 1, 2]], '']]) {
    assert.equal(listDataPlace(item), null);
  }
  for (const pair of [['1'], ['x', '2'], 'ab']) {
    assert.deepEqual(JSON.parse(JSON.stringify(listDataPlace([null, [null, null, '', null, null, [null, null, 1, 2], pair], 'Pin']))),
      { name: 'Pin', latitude: 1, longitude: 2, address: '', mapsUrl: '', keys: [], note: '', savedAt: null });
  }
  const point = [null, null, '', null, null, [null, null, 1, 2], null];
  for (const [saved, expected] of [[[1700000000, 1], 1700000000000], [[0, 1], null], [[1.5, 0], null], ['1700000000', null]]) {
    assert.equal(listDataPlace([null, point, 'Pin', ' Quiet  corner ', null, null, null, [], [], saved]).savedAt, expected);
  }
  assert.equal(listDataPlace([null, point, 'Pin', ' Quiet  corner ']).note, 'Quiet corner');
});

test('list response pages are checked against the open list before use', () => {
  assert.equal(listDataPage('not json', 'fixture'), null);
  assert.equal(listDataPage(')]}\'\n[]', 'fixture'), null);
  assert.equal(listDataPage(listResponse('other', []), 'fixture'), null);
  assert.equal(listDataPage(')]}\'\n[[["fixture"],1,[],[],"","",null,null,{}]]', 'fixture'), null);
  const plain = listDataPage(listResponse('fixture', [['Cafe', 1, 2, ['1', '2']], ['Broken', null, 2, null]], 'many', ''), 'fixture');
  assert.deepEqual(JSON.parse(JSON.stringify([plain.total, plain.places.map(entry => entry.place?.name ?? null)])), [null, ['Cafe', null]],
    'An unreadable place keeps its slot so the order still lines up with the list');
});

test('list pages merge without repeats and fill only what each row is missing', async () => {
  const pages = {
    one: listResponse('fixture', [['Cafe', 1, 2, ['1', '2']], ['Pin', 3, 4, null], ['Broken', null, 0, null]], 4),
    two: listResponse('fixture', [['Cafe', 1, 2, ['1', '2']], ['Pin', 3, 4, null], ['Broken', null, 0, null], ['Cafe', 5, 6, ['1', '6']]], 9),
  };
  let stopped = 0;
  const watch = { urls: ['one', 'two'], stop: () => { stopped += 1; } };
  context.fetch = async url => {
    if (pages[url]) return { ok: true, text: async () => pages[url] };
    throw new Error('offline');
  };
  context.location = { search: '', origin: 'https://www.google.com' };
  context.document = { documentElement: { lang: 'tr' } };
  const places = await readListData(watch, 'fixture');
  assert.equal(stopped, 1);
  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(places.map(place => place && [place.name, place.latitude])), [['Cafe', 1], ['Pin', 3], null, ['Cafe', 5]]);
  pages['https://www.google.com/maps/preview/entitylist/getlist?hl=tr&pb=%211m6%211sfixture%212e3%213m1%211e1%213m1%211e9%212e2%213e3%214i500%218i3%2116b1'] =
    listResponse('fixture', [['Start', 7, 8, ['1', '8']], ['Cafe', 1, 2, ['1', '2']]], 9);
  const completed = await readListData({ urls: ['two'], stop() {} }, 'fixture');
  assert.deepEqual(plain(completed.map(place => place?.name ?? null)), ['Start', 'Cafe', 'Pin', null, 'Cafe'],
    'A first page read from the built address goes before the pages the tab loaded');
  const records = new Set([
    { position: 200, keys: [], fields: { name: 'Cafe' } },
    { keys: ['cid:2'], fields: { name: 'Cafe', mapsUrl: 'https://maps.google.com/?cid=2', address: 'Kept' } },
    { position: 300, keys: [], fields: { name: 'Pin' } },
    { position: 350, keys: [], fields: { name: 'Gone' } },
    { position: 500, keys: [], listData: true, fields: { name: 'Cafe', latitude: 9 } },
  ]);
  applyListData(records, places);
  const [second, first, pin, gone, filled] = records;
  assert.deepEqual([first.fields.latitude, first.fields.address, first.fields.mapsUrl], [1, 'Kept', 'https://maps.google.com/?cid=2']);
  assert.deepEqual(plain([pin.fields.latitude, pin.fields.mapsUrl, pin.keys]), [3, '', []]);
  assert.equal(gone.listData, undefined, 'A row lined up with an unreadable place stays for the detail pass');
  assert.equal(filled.fields.latitude, 9, 'A row filled earlier is not filled again');
  assert.equal(second.fields.latitude, undefined, 'The second Cafe row lines up with the filled one\'s slot, not the other Cafe');
});

test('renamed places pair up by their place in the list order', () => {
  const plain = value => JSON.parse(JSON.stringify(value));
  const place = (name, latitude, id) => ({ name, latitude, longitude: 0, address: '', mapsUrl: '', keys: id ? [`cid:${id}`] : [] });
  const rows = names => names.map((name, index) => ({ position: index * 10, keys: [], fields: { name } }));
  const filled = list => plain(list.map(record => record.listData ? record.fields.latitude : null));

  const renamed = rows(['Alpha', 'New Bistro', 'Cafe', 'New Deli', 'New Inn', 'Shop', 'Shop', 'Zoo']);
  applyListData(new Set(renamed), [place('Alpha', 1), place('Old Bistro', 2), place('Cafe', 3), place('Old Deli', 4),
    place('Old Inn', 5), place('Shop', 6), place('Shop', 7), place('Zoo', 8)]);
  assert.deepEqual(filled(renamed), [1, 2, 3, 4, 5, 6, 7, 8], 'Gaps of the same length between known names pair up in order');

  const uneven = rows(['Alpha', 'Extra', 'Beta', 'Cafe']);
  applyListData(new Set(uneven), [place('Alpha', 1), place('Beta', 2), place('Other', 3), place('Cafe', 4)]);
  assert.deepEqual(filled(uneven), [1, null, 2, 4], 'Uneven gaps fall back to names');

  const reordered = rows(['Cafe', 'Beta', 'Alpha']);
  applyListData(new Set(reordered), [place('Alpha', 1), place('Beta', 2), place('Cafe', 3)]);
  assert.deepEqual(filled(reordered), [3, 2, 1], 'A list shown in another order still matches by name');

  const unnamed = rows(['First', 'Second']);
  applyListData(new Set(unnamed), [place('One', 1), place('Two', 2, 9)]);
  assert.deepEqual(filled(unnamed), [1, 2], 'With no shared name, lists of the same length pair up in order');

  const partial = rows(['Alpha', 'Beta', 'Later']);
  partial[2].keys = ['cid:5'];
  applyListData(new Set(partial), [place('Alpha', 1), place('Beta', 2), place('Missing', 3, 6)]);
  assert.deepEqual(filled(partial), [1, 2, null], 'A conflicting place ID is never paired');
});

async function panelAction(fixture, title = '') {
  let answer;
  const result = fixture.reader.savedLists('panel', title).then(value => { answer = value; });
  await fixture.advanceUntil(() => answer !== undefined);
  await result;
  return answer;
}

test('Saved navigation opens Lists and reads only visible named rows, including empty and unnumbered lists', async t => {
  const f = fixture(t);
  const { reader, window } = f;
  const body = window.document.body;
  assert.equal(reader.listName(), 'Weekend');
  body.innerHTML = '<nav><button aria-pressed="true">Saved</button><button aria-label="Kaydedildi"></button></nav>';
  assert.equal(reader.listName(), '');
  body.querySelector('button').onclick = () => assert.fail('place toggle');
  body.querySelector('[aria-label]').onclick = () => {
    body.innerHTML = '<main><button role="tab" aria-selected="false">Listeler</button></main>';
    body.querySelector('button').onclick = event => {
      event.target.setAttribute('aria-selected', 'true');
      body.querySelector('main').insertAdjacentHTML('beforeend',
        '<button>Yeni liste</button><button hidden>Hidden\nPrivate</button><button aria-haspopup="menu">Options</button>' +
        '<div role="listitem"><button class="SMP2wb"></button>Tea\nGizli ·40 yer</div>' +
        '<button>Empty\nPaylaşılan · 0 yer</button><button>Stars\nGizli</button>' +
        '<div role="listitem"><button aria-label="Beaches"></button>Beaches\nPrivate · 12 places</div>' +
        '<button aria-label="Options">Edit\nPrivate</button>');
    };
  };
  assert.deepEqual([...(await panelAction(f))], ['Tea', 'Empty', 'Stars', 'Beaches']);
  assert.equal(await panelAction(f, 'Removed'), null);
  assert.equal(await panelAction(f, 'Stars'), null);
  body.querySelector('.SMP2wb').onclick = () => { body.innerHTML = '<main><h1 data-list-title>Tea</h1><h2 data-list-count="0"></h2></main>'; };
  assert.equal(await panelAction(f, 'Tea'), true);
});

test('missing, busy, duplicate and cancelled Saved panels fail closed', async t => {
  const f = fixture(t, { hasList: false });
  const body = f.window.document.body;
  assert.equal(await panelAction(f), null);
  body.innerHTML = '<button jsaction="open" aria-label="Saved"></button>';
  assert.equal(await panelAction(f), null);
  body.innerHTML = '<button role="tab">Lists</button>';
  assert.equal(await panelAction(f), null);
  body.innerHTML += '<section role="tabpanel"><button>Trip\n3 places</button><button>Trip\nShared</button></section>';
  assert.equal(await panelAction(f), null);
  body.querySelector('section').innerHTML = '<button>Ruta\nPrivada · 1 sitio</button>';
  body.querySelector('section button').innerText = 'Ruta\nPrivada · 1 sitio';
  assert.deepEqual([...(await panelAction(f))], ['Ruta']);
  body.querySelector('section').innerHTML = '<span role="progressbar"></span>';
  const job = panelAction(f);
  f.reader.cancel('panel');
  assert.equal(await job, null);
});

test('a missing location also fills the type without visiting other rows', async t => {
  const places = [1, 2].map(id => ['Place ' + id, 40 + id / 10, -3, ['1', String(id)]]);
  const { reader, scroller, readResult, window } = fixture(t, { count: 2, listData: {
    entries: [pageAddress], respond: () => reply(listResponse('fixture', places.slice(1))),
  } });
  scroller.querySelector('[data-category]').remove();
  scroller.querySelector('button').addEventListener('click', () => {
    window.document.querySelector('[data-place-details]').insertAdjacentHTML('beforeend', '<button class="DkEaL">Bookstore</button>');
  });
  reader.start('job');
  const result = await readResult();
  assert.equal(result.detailsRead, 1);
  assert.deepEqual(result.rows.map(row => [row.latitude, row.sourceCategory, row.categoryLabelSource]),
    [[undefined, 'Bookstore', 'details'], [40.2, 'Cafetería', 'list']]);
});

test('batch leaves an empty list through Back and closes a split detail pane before the next list', async t => {
  const f = fixture(t, { hasList: false });
  const { window } = f;
  const body = window.document.body;
  const actions = [];
  function panel() {
    body.innerHTML = '<main><button role="tab">Lists</button><button>Empty\nPrivate · 0 places</button>' +
      '<button>Hills\nShared · 1 place</button><button>Sea\nPrivate</button></main>';
    for (const button of body.querySelectorAll('button:not([role])')) button.onclick = () => {
      const title = button.textContent.split('\n')[0];
      actions.push(title);
      body.innerHTML = '<button aria-label="Back"></button><main><h1 data-list-title>' + title + '</h1><h2 data-list-count="0"></h2></main>';
      body.querySelector('button').onclick = () => { actions.push('Back'); panel(); };
    };
  }
  panel();
  assert.equal(await panelAction(f, 'Empty'), true);
  assert.equal(await panelAction(f, 'Hills'), true);
  window.history.replaceState(null, '', '/maps/place/Point');
  body.insertAdjacentHTML('beforeend', '<main data-place-details><h1>Point</h1><button aria-label="Saved"></button><button aria-label="Kapat"></button></main>');
  body.querySelector('[aria-label="Saved"]').onclick = () => assert.fail('place action');
  body.querySelector('[aria-label="Kapat"]').onclick = event => {
    actions.push('Close');
    event.target.parentElement.remove();
  };
  assert.equal(await panelAction(f, 'Sea'), true);
  assert.deepEqual(actions, ['Empty', 'Back', 'Hills', 'Close', 'Back', 'Sea']);
});

test('batch can recover the verified Lists entry when Maps has no usable Back control', async t => {
  const f = fixture(t, { hasList: false });
  const { window } = f;
  const body = window.document.body;
  const entry = { index: 4, key: 'root', sameDocument: true, url: window.location.href };
  let traversals = 0;
  let mode = 'ok';
  const nav = {
    currentEntry: entry,
    entries: () => [{ ...entry, sameDocument: false }, { ...entry, key: 'wrong' }, { ...entry, url: 'other' }, entry],
    traverseTo(key) {
      traversals++;
      assert.equal(key, 'root');
      if (mode === 'ok') panel();
      return { finished: mode === 'ok' ? Promise.resolve() : Promise.reject(Error()) };
    },
  };
  Object.defineProperty(window, 'navigation', { value: nav, configurable: true });
  function panel() {
    nav.currentEntry = entry;
    body.innerHTML = '<main><button role="tab">Listeler</button><button>First\nGizli</button><button>Second\nGizli</button></main>';
    body.querySelectorAll('button:not([role])').forEach(button => button.onclick = () => {
      body.innerHTML = '<main><h1 data-list-title>' + button.textContent.split('\n')[0] + '</h1><h2 data-list-count="0"></h2></main>';
      nav.currentEntry = { index: 5 };
    });
  }
  panel();
  assert.equal(await panelAction(f, 'First'), true);
  assert.equal(await panelAction(f, 'Second'), true);
  assert.equal(traversals, 1);
  nav.currentEntry.index = 4;
  assert.equal(await panelAction(f, 'First'), null);
  assert.equal(traversals, 1);
  nav.currentEntry.index = 5;
  mode = 'fail';
  assert.equal(await panelAction(f, 'First'), null);
  assert.equal(traversals, 2);
});

test('standard import skips missing types when bulk coordinates are available', async t => {
  const { reader, scroller, readResult } = fixture(t, { count: 1, listData: {
    entries: [pageAddress], respond: () => reply(listResponse('fixture', [['Place 1', 42, -3, ['1', '1']]])),
  } });
  scroller.querySelector('[data-category]').remove();
  reader.start('job');
  const result = await readResult();
  assert.equal(result.detailsRead, 0);
  assert.equal(result.rows[0].latitude, 42);
});

test('the tab reports only readiness, reacts to panel changes and clears the badge on exit', async t => {
  const { reader, window, pending } = fixture(t);
  const sent = [];
  window.chrome = { runtime: { id: 'tab', sendMessage: async message => { sent.push(message); } } };
  const main = window.document.querySelector('main');
  assert.equal(reader.watchPanel(), 'list');
  assert.equal(reader.watchPanel(), 'list');
  assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0]), ['type', 'state']);
  main.innerHTML = '<button role="tab" aria-selected="true">Lists</button>';
  await new Promise(resolve => setImmediate(resolve));
  main.append(' ');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.length, 1);
  pending.shift().callback();
  assert.equal(sent.at(-1).state, 'none');
  main.innerHTML += '<button>One\nPrivate</button>';
  assert.equal(reader.watchPanel(), 'lists');
  main.innerHTML += '<button>One\nShared</button>';
  assert.equal(reader.watchPanel(), 'duplicate');
  main.querySelector('[role]').setAttribute('aria-selected', 'false');
  assert.equal(reader.watchPanel(), 'none');
  main.innerHTML = '<button role="tab">Listeler</button><button>Tek\nGizli</button>';
  assert.equal(reader.watchPanel(), 'lists');
  window.dispatchEvent(new window.Event('pagehide'));
  assert.equal(sent.at(-1).state, 'none');
  window.dispatchEvent(new window.Event('pageshow'));
  assert.equal(sent.at(-1).state, 'lists');
  main.innerHTML = '<h1 data-list-title>Trip</h1><h2 data-list-count="0"></h2>';
  assert.equal(reader.watchPanel(), 'list');
  reader.start('ready');
  assert.equal(sent.at(-1).state, 'none');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.at(-1).state, 'list');
  main.querySelector('h2').dataset.listCount = '2';
  assert.equal(reader.watchPanel(), 'none');
  await new Promise(resolve => setImmediate(resolve));
  window.chrome.runtime.id = '';
  pending.shift().callback();
});

test('readiness handles a tab disappearing during messaging', async t => {
  const { window, reader } = fixture(t, { hasList: false });
  window.chrome = { runtime: { sendMessage: async () => { throw Error('closed'); } } };
  window.document.body.innerHTML = '<button role="tab">Lists</button><section role="tabpanel"><span aria-busy="true"></span></section>';
  assert.equal(reader.watchPanel(), 'none');
  await new Promise(resolve => setImmediate(resolve));
});

test('batch re-reads one remounted pin, stops on a real switch and bounds retry attempts', async t => {
  for (const mode of ['once', 'twice', 'title', 'key', 'cancel', 'wrong']) {
    const { reader, window, scroller, readResult, advanceUntil } = fixture(t, { count: 1, opening: false });
    let panel = scroller.parentElement;
    panel.querySelector('h1').textContent = 'Favoriler';
    panel.querySelector('a').textContent = 'İşaretli yer';
    reader.start('job', null, mode === 'wrong' ? 'Other' : 'Favoriler');
    if (mode !== 'wrong') {
      const replacement = panel.cloneNode(true);
      // jsdom does not carry layout metrics over to the new DOM nodes.
      replacement.querySelector('section').getBoundingClientRect = scroller.getBoundingClientRect;
      replacement.querySelector('article').getBoundingClientRect = scroller.firstElementChild.getBoundingClientRect;
      panel.replaceWith(replacement);
      panel = replacement;
      if (mode === 'title') panel.querySelector('h1').textContent = 'Other';
      if (mode === 'key') window.history.replaceState(null, '', '/maps/placelists/list/other');
      if (mode === 'cancel' || mode === 'twice') {
        await advanceUntil(() => window.Date.now() >= 235);
        if (mode === 'cancel') reader.cancel('job');
        else {
          await advanceUntil(() => window.Date.now() >= 885);
          panel.replaceWith(panel.cloneNode(true));
        }
      }
    }
    const result = await readResult();
    if (mode === 'once') {
      assert.equal(result.name, 'Favoriler');
      assert.equal(result.rows.length, 1);
      assert.equal(result.rows[0].name, 'İşaretli yer');
    } else assert.equal(result.error, mode === 'twice' ? 'unstable-list' : mode === 'cancel' ? 'cancelled' : 'list-changed', mode);
  }
});
