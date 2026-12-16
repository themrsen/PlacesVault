import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiCandidates, aiCategoryNames, aiPartSize, aiPlan, aiPromptParts, applyAiAnswers, placeCodes, readAiAnswer, undoAiAnswers } from '../src/ai-categorize.mjs';
import { makePlace } from '../src/places.mjs';
import { archive } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

const place = (name, fields = {}) => makePlace({ name, ...fields });
const said = app => app.$('notice').querySelector('p')?.textContent;
// The codes the prompt gives each place, read back from the prompt itself.
const promptCodes = text => new Map(text.split('\n').filter(line => /^[a-z2-9]{5,12} \| /.test(line))
  .map(line => line.split(' | ')).map(([code, name]) => [name, code]));

test('every place gets a short code that stays the same and is never shared', () => {
  // "pkez" and "p18a0" begin with the same five letters, so each needs a sixth.
  const places = [{ id: 'pkez' }, { id: 'p18a0' }, ...Array.from({ length: 2000 }, (_, index) => ({ id: `place-${index}` }))];
  const { byId, find } = placeCodes(places);
  assert.equal(byId.size, places.length);
  assert.equal(new Set(byId.values()).size, places.length, 'codes that would collide are told apart');
  assert.ok([...byId.values()].every(code => /^[a-km-np-z2-9]{5,12}$/.test(code)));
  assert.deepEqual([byId.get('place-1'), byId.get('pkez'), byId.get('p18a0')], ['i329d', '7uxbe9', '7uxbew'],
    'the codes depend on the id alone, and 0.18.0 gave the same five letters');
  for (const [id, code] of byId) assert.equal(find(code), id);
  assert.equal(find('7uxbe'), undefined, 'a start two places share finds neither');
  assert.equal(find('7uxbe9hh'), undefined);
  assert.equal(find(''), undefined);
  const again = placeCodes([...places].reverse());
  assert.ok(places.every(({ id }) => again.byId.get(id) === byId.get(id)), 'the order places come in does not matter');

  // Deleting a place frees its five letters, yet the code a prompt gave before still finds only the place it was for.
  const after = placeCodes(places.filter(({ id }) => id !== 'pkez'));
  assert.equal(after.byId.get('p18a0'), '7uxbe');
  assert.equal(after.find('7uxbew'), 'p18a0');
  assert.equal(after.find('7uxbe9'), undefined);
  // A place added later that begins the same way makes the shorter code ambiguous, so it finds nothing.
  assert.equal(placeCodes([{ id: 'p18a0' }]).find('7uxbe'), 'p18a0');
});

test('an answer to a prompt copied before places were deleted finds only the places it was written for', () => {
  const vault = { categories: [], places: [{ ...place('Mavi Fincan'), id: 'pkez' }, { ...place('Eski Değirmen'), id: 'p18a0' }] };
  const [prompt] = aiPromptParts(vault, 'uncategorized').parts;
  const codes = promptCodes(prompt);
  assert.deepEqual([...codes.values()], ['7uxbe9', '7uxbew']);
  const answer = `${codes.get('Mavi Fincan')} | Kafeler\n${codes.get('Eski Değirmen')} | Müzeler`;
  const later = { ...vault, places: vault.places.slice(1) };
  const { answers, unknown } = readAiAnswer(answer, later);
  assert.deepEqual([...answers], [['p18a0', 'Müzeler']]);
  assert.equal(unknown, 1, 'the deleted place’s code is one this archive does not have');
  // The prompt the archive writes now gives the remaining place five letters, and an answer to it is read too.
  assert.match(aiPromptParts(later, 'uncategorized').parts[0], /\n7uxbe \| Eski Değirmen \| /);
  assert.deepEqual([...readAiAnswer('7uxbe | Müzeler', later).answers], [['p18a0', 'Müzeler']]);
  // Had a place that shares those five letters come back, the short code would no longer say which one it meant.
  assert.equal(readAiAnswer('7uxbe | Müzeler', vault).answers.size, 0);
});

test('the prompt asks only about places a name describes, with the person’s categories first', () => {
  const vault = {
    categories: ['Müzeler', 'Cafés', 'Hamburger'],
    places: [
      place('Mavi Fincan', { sourceCategory: 'Kafe', address: 'Calle Mayor 1, 28013 Madrid, İspanya' }),
      place('Eski Değirmen | Müze\nve atölye', { category: 'Müzeler', sourceCategory: 'Museum' }),
      place('Dropped pin', { mapsUrl: 'https://maps.google.com/?q=40.4168,-3.7038' }),
      place(`40°25'01.0"N 3°42'13.0"W`),
      place('40.4168, -3.7038'),
    ],
  };
  assert.deepEqual(aiCandidates(vault, 'uncategorized').map(({ name }) => name), ['Mavi Fincan']);
  assert.deepEqual(aiCandidates(vault, 'all').map(({ name }) => name), ['Mavi Fincan', 'Eski Değirmen | Müze\nve atölye']);
  // "Müzeler" stands in for "Müzeler ve Sanat", and the old English name for Kafeler; other built-in ones follow.
  const names = aiCategoryNames(vault);
  assert.deepEqual(names.slice(0, 4), ['Müzeler', 'Cafés', 'Hamburger', 'Restoranlar']);
  assert.ok(!names.includes('Müzeler ve Sanat') && !names.includes('Kafeler') && names.includes('Plajlar'));

  const { byId } = placeCodes(vault.places);
  const [only] = aiPromptParts(vault, 'uncategorized').parts;
  assert.match(only, /^Aşağıdaki yerleri kategorilere ayırmama yardım et\.\n\nKurallar:/);
  assert.match(only, /1\. Her yere tek bir kategori ver\. Önce şu kategorileri kullan: Müzeler; Cafés; Hamburger; Restoranlar;/);
  assert.match(only, /\n3\. Yeri tanımıyor ya da emin değilsen kategori yerine \? yaz\.\n4\. Kodları olduğu gibi kullan\./);
  assert.doesNotMatch(only, /bölümün|şu anki kategori/);
  assert.ok(only.endsWith(`Yerler (kod | ad | Google türü | şehir, ülke):\n${byId.get(vault.places[0].id)} | Mavi Fincan | Kafe | Madrid, İspanya`));
  const [everything] = aiPromptParts(vault, 'all').parts;
  assert.match(everything, /\n3\. Şu anki kategori doğruysa aynısını yaz, yanlışsa doğrusunu yaz\.\n4\. Yeri tanımıyor/);
  // A name never breaks its line apart, and a missing detail is a dash.
  assert.ok(everything.endsWith(`| şu anki kategori):\n${byId.get(vault.places[0].id)} | Mavi Fincan | Kafe | Madrid, İspanya | -\n` +
    `${byId.get(vault.places[1].id)} | Eski Değirmen / Müze / ve atölye | Museum | - | Müzeler`));

  const many = { categories: [], places: Array.from({ length: aiPartSize * 2 + 1 }, (_, index) => place(`Yer ${index}`)) };
  const { places, parts } = aiPromptParts(many, 'uncategorized');
  assert.equal(places.length, 301);
  assert.deepEqual(parts.map(part => part.split('\n').filter(line => / \| Yer \d+ \| /.test(line)).length), [101, 101, 99]);
  assert.match(parts[1], /^Aşağıdaki yerleri kategorilere ayırmama yardım et\.\nBu, 3 bölümün 2\. bölümü; yalnız bu bölümdeki yerleri cevapla\.\n/);
  assert.equal(aiPromptParts({ categories: [], places: [] }, 'uncategorized').parts.length, 1);
});

test('an answer is read however the assistant writes it', () => {
  const vault = {
    categories: ['Cafés', 'Müzeler', 'Kafe Barlar'],
    places: ['Mavi Fincan', 'Eski Değirmen', 'Liman', 'Kumsal', 'Kale', 'Pazar', 'Köşk', 'Çarşı', 'Han', 'Hamam'].map(name => place(name)),
  };
  const { byId } = placeCodes(vault.places);
  const [fincan, mill, liman, kumsal, kale, pazar, kosk, carsi, han, hamam] = vault.places.map(({ id }) => byId.get(id));
  const answer = [
    'İşte cevabın:',
    '```text',
    '| kod | kategori |',
    '|-----|----------|',
    `| ${fincan} | ☕ kafeler |`,
    `- **${mill}**: "müzeler".`,
    `1. ${liman} → Limanlar`,
    `${kumsal.toUpperCase()} - plaj`,
    `${kale}\tTarihî Yerler`,
    `${pazar} = ?`,
    `${kosk} | Kategorisiz`,
    `${carsi} | ${'Ç'.repeat(70)}`,
    `${han} | Kafe Bar`,
    `${fincan} | Kafeler`,
    `${mill} | Plajlar`,
    `${pazar} | Alışveriş`,
    'zz9zz | Kafeler',
    'kod | kategori',
    'Başka bir şey ister misin?',
    '```',
  ].join('\n');
  const { answers, unknown, unsure, repeated } = readAiAnswer(answer, vault);
  const named = Object.fromEntries(vault.places.filter(({ id }) => answers.has(id)).map(({ id, name }) => [name, answers.get(id)]));
  assert.deepEqual(named, {
    // Built-in names find the spelling the person uses, plurals find their own category, and new names start capitalized.
    'Mavi Fincan': 'Cafés', 'Eski Değirmen': 'Müzeler', Liman: 'Limanlar', Kumsal: 'Plaj', Kale: 'Tarihî Yerler',
    Pazar: 'Alışveriş', Çarşı: 'Ç'.repeat(60), Han: 'Kafe Barlar',
  });
  assert.deepEqual({ unknown, unsure, repeated }, { unknown: 1, unsure: 2, repeated: 1 });
  assert.equal(hamam.length, 5);

  const json = readAiAnswer(JSON.stringify([{ kod: fincan, kategori: 'Kafeler' }, { code: mill, category: 'Müzeler' }, [liman, 'Plajlar'], { id: kale }, null]), vault);
  assert.deepEqual([...json.answers.values()], ['Cafés', 'Müzeler', 'Plajlar']);
  assert.equal(json.unsure, 1, 'an entry without a category is one the assistant is unsure of');
  assert.deepEqual([...readAiAnswer(`{"${fincan}": "Kafeler", "${mill}": "?"}`, vault).answers.values()], ['Cafés']);
  // Text that only starts like JSON is read line by line.
  assert.deepEqual([...readAiAnswer(`[taslak]\n${fincan} | Kafeler`, vault).answers.values()], ['Cafés']);
  assert.equal(readAiAnswer(undefined, vault).answers.size, 0);
});

test('the preview keeps new categories for uncategorized places apart from changes, and both can be taken back', () => {
  const kafe = place('Mavi Fincan');
  const old = place('Eski Değirmen', { category: 'Kafeler' });
  const same = place('Liman Kafe', { category: 'Kafeler' });
  const dismissed = place('Kumsal', { categorySuggestionDismissed: true });
  const fresh = place('Kale', { category: 'Kafeler', categoryNew: true });
  const other = place('Pazar');
  const vault = { categories: ['Kafeler'], places: [kafe, old, same, dismissed, fresh, other] };
  const answers = new Map([[kafe.id, 'Kafeler'], [old.id, 'Müzeler'], [same.id, 'kafeler'], [dismissed.id, 'Plajlar'],
    [fresh.id, 'Müzeler'], [other.id, 'Plajlar']]);
  const plan = aiPlan(vault, answers);
  assert.equal(plan.same, 1);
  assert.deepEqual(plan.groups.map(({ key, name, isNew, places }) => [key, name, isNew, places.map(({ name }) => name)]),
    [['plajlar', 'Plajlar', true, ['Kumsal', 'Pazar']], ['kafeler', 'Kafeler', false, ['Mavi Fincan']]]);
  assert.deepEqual(plan.changes.map(({ name, places }) => [name, places.map(({ name }) => name)]), [['Müzeler', ['Eski Değirmen', 'Kale']]]);
  assert.deepEqual([...plan.from.values()], ['', 'Kafeler', '', 'Kafeler', '']);
  assert.deepEqual(aiPlan(vault, new Map([[kafe.id, 'Kafeler'], [other.id, 'Kafeler']])).groups.map(({ name }) => name), ['Kafeler']);
  assert.deepEqual(aiPlan({ categories: [], places: [kafe, other] }, new Map([[kafe.id, 'Barlar'], [other.id, 'Alışveriş']])).groups
    .map(({ name }) => name), ['Alışveriş', 'Barlar'], 'rows of the same size go by name');

  // The person moved Pazar by hand after the preview was made, so the preview leaves it alone.
  const meanwhile = { ...vault, places: vault.places.map(item => item.id === other.id ? { ...item, category: 'Kafeler' } : item) };
  const chosen = new Map([[kafe.id, 'kafeler'], [old.id, 'Müzeler'], [dismissed.id, 'Plajlar'], [fresh.id, 'Müzeler'],
    [other.id, 'Plajlar'], [same.id, 'Kafeler'], ['gone', 'Plajlar']]);
  const { vault: applied, applied: changed, created, previous } = applyAiAnswers(meanwhile, chosen, plan.from);
  const category = id => applied.places.find(item => item.id === id);
  assert.deepEqual([...changed.values()], ['Kafeler', 'Müzeler', 'Plajlar', 'Müzeler']);
  assert.deepEqual(created, ['Müzeler', 'Plajlar']);
  assert.deepEqual(applied.categories, ['Kafeler', 'Müzeler', 'Plajlar']);
  assert.equal(category(other.id).category, 'Kafeler');
  assert.equal(category(dismissed.id).categorySuggestionDismissed, undefined);
  assert.equal(category(fresh.id).categoryNew, undefined);
  assert.deepEqual(previous.get(dismissed.id), { category: '', dismissed: true, categoryNew: undefined });
  assert.deepEqual(applyAiAnswers(meanwhile, new Map(), plan.from).vault, meanwhile);

  // A place the person moved again after the answer keeps that, and a category still in use stays.
  const later = { ...applied, places: applied.places.map(item => item.id === old.id ? { ...item, category: 'Plajlar' } : item) };
  const undone = undoAiAnswers(later, { applied: changed, created, previous });
  const back = id => undone.places.find(item => item.id === id);
  assert.equal(back(kafe.id).category, '');
  assert.equal(back(old.id).category, 'Plajlar');
  assert.equal(back(dismissed.id).category, '');
  assert.equal(back(dismissed.id).categorySuggestionDismissed, true);
  assert.equal(back(fresh.id).category, 'Kafeler');
  assert.equal(back(fresh.id).categoryNew, true);
  assert.deepEqual(undone.categories, ['Kafeler', 'Plajlar']);
});

test('the sidebar opens the AI prompt, its answer opens the preview, and the result can be taken back', async t => {
  const places = [
    place('Mavi Fincan', { sourceCategory: 'Kafe', address: 'Calle Mayor 1, 28013 Madrid, İspanya' }),
    place('Eski Değirmen'),
    place('Liman', { category: 'Kafeler' }),
    place('Kumsal', { categorySuggestionDismissed: true }),
    place('Pazar', { category: 'Kafeler' }),
    place('Dropped pin', { mapsUrl: 'https://maps.google.com/?q=40.4168,-3.7038' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kafeler'] } });
  const { $, action, document, fire } = app;
  // The rules have a proposal, so the sidebar offers their preview, which itself leads on to the AI.
  assert.deepEqual([$('suggest-categories').hidden, $('ai-button').hidden], [false, true]);
  action('ai-categorize');
  assert.equal($('ai-dialog').open, true);
  assert.equal(document.activeElement, $('ai-title'));
  assert.equal($('ai-scope-uncategorized-text').textContent, 'Kategorisiz yerler (3)');
  assert.equal($('ai-scope-all-text').textContent, 'Tüm yerler (5)');
  assert.equal($('ai-scope-uncategorized').checked, true);
  // The rules can sort Mavi Fincan on their own, so they are offered first.
  assert.equal($('ai-magic').hidden, false);
  assert.equal($('ai-magic-text').textContent, 'Kategorilere ayır 1 yer için öneri hazırladı; önce onları ayırırsan yapay zekaya daha az yer gider.');
  assert.equal($('ai-privacy').textContent, 'Yapay zekaya yalnızca yer adı, Google türü, şehir ve ülke gider. Notların, adreslerin ve konumların gitmez.');
  assert.deepEqual([...$('ai-parts').children].map(button => button.textContent), [' İstemi kopyala · 3 yer']);
  assert.equal($('ai-copy-status').textContent, '');
  assert.deepEqual([...promptCodes($('ai-prompt').value).keys()], ['Mavi Fincan', 'Eski Değirmen', 'Kumsal']);

  const scope = $('ai-scope-all');
  scope.checked = true;
  fire(scope, 'change');
  assert.equal($('ai-magic').hidden, true);
  assert.match($('ai-privacy').textContent, /şehir ve ülke ile şu anki kategori gider/);
  const codes = promptCodes($('ai-prompt').value);
  assert.deepEqual([...codes.keys()], ['Mavi Fincan', 'Eski Değirmen', 'Liman', 'Kumsal', 'Pazar']);

  // Copying: the clipboard when the page may use it, else the older copy command, else by hand.
  const copied = [];
  const clipboard = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard');
  t.after(() => clipboard ? Object.defineProperty(globalThis.navigator, 'clipboard', clipboard) : delete globalThis.navigator.clipboard);
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied.push(text); } } });
  action('copy-ai-prompt');
  await until(() => $('ai-copy-status').textContent === 'İstem kopyalandı. Yapay zeka sohbetine yapıştır, gelen cevabı aşağıya yapıştır.', 'Not copied');
  assert.deepEqual(copied, [$('ai-prompt').value]);
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Denied'); } } });
  document.execCommand = command => command === 'copy';
  action('copy-ai-prompt');
  await until(() => $('ai-prompt-details').open, 'The prompt was not shown');
  await until(() => /^İstem kopyalandı/.test($('ai-copy-status').textContent), 'The older copy was not used');
  delete document.execCommand;
  action('copy-ai-prompt');
  await until(() => $('ai-copy-status').textContent === 'Kopyalanamadı. Aşağıdaki metni seçip kendin kopyala.', 'A failed copy was not reported');

  const read = (text, error) => {
    $('ai-answer').value = text;
    action('read-ai-answer', $('ai-dialog'));
    if (error) {
      assert.equal($('ai-error').textContent, error);
      assert.equal($('ai-error').hidden, false);
      assert.equal(document.activeElement, $('ai-answer'));
    }
  };
  read('  ', 'Önce yapay zekanın cevabını yapıştır.');
  fire($('ai-answer'), 'input');
  assert.equal($('ai-error').hidden, true);
  read('Bu yerleri tanımıyorum.', 'Cevapta “kod | kategori” satırı bulamadım. Yapay zekanın cevabının tamamını yapıştır.');
  read('zz9zz | Kafeler', 'Cevaptaki kodlar bu arşivdeki yerlerle eşleşmedi. İstemi bu arşivden kopyaladığından emin ol.');
  read(`${codes.get('Eski Değirmen')} | ?`, 'Yapay zeka bu yerlerin hiçbirinden emin olmadığını söyledi.');
  read(`${codes.get('Liman')} | Kafeler`, 'Cevaptaki 1 yer zaten bu kategorilerde; değişecek bir şey yok.');

  const answer = [`${codes.get('Mavi Fincan')} | Kafeler`, `${codes.get('Eski Değirmen')} | Müzeler`, `${codes.get('Kumsal')} | Plajlar`,
    `${codes.get('Liman')} | Kafeler`, `${codes.get('Pazar')} | Müzeler`, `${codes.get('Pazar')} | Plajlar`, 'zz9zz | Barlar'].join('\n');
  read(answer);
  assert.equal($('ai-dialog').open, false);
  assert.equal($('suggestions-dialog').open, true);
  assert.equal($('suggestions-title').textContent, 'Yapay zekanın önerileri');
  assert.equal($('suggestions-caption').textContent, 'Cevaptan 5 yerin kategorisi okundu (1 yer zaten aynı kategoride; 1 kod bu arşivde yok; ' +
    '1 yer için ikinci bir cevap var, ilki alındı). Kategorinin adını değiştirmek için üzerine yaz.');
  assert.equal($('suggestions-ai-back').hidden, false);
  assert.equal($('suggestions-ai').hidden, true);
  assert.equal($('unsure-title-text').textContent, 'Kategorisi değişecekler');
  assert.match($('unsure-hint').textContent, /zaten bir kategorisi var/);
  assert.deepEqual([...$('suggestions-list').querySelectorAll('[data-plan-name]')].map(input => input.value), ['Kafeler', 'Müzeler', 'Plajlar']);
  const change = $('unsure-list').querySelector('[data-group]');
  assert.equal(change.querySelector('[data-name-for]').textContent, 'Müzeler', 'a change to a category the answer also opens follows its name');
  assert.equal(change.querySelector('small').textContent, 'Şu an: Kafeler');
  assert.equal(change.querySelector('.suggestion-sample').textContent, 'Pazar (şu an Kafeler)');
  assert.equal(change.querySelector('[data-group-check]').checked, false);
  assert.equal($('suggestions-skip').hidden, true, 'places the answer would move are left as they are, not turned down');
  assert.equal($('suggestions-save').textContent, '3 yeri ayır');

  // Back to the answer, which is still there.
  action('back-to-ai', $('suggestions-dialog'));
  assert.equal($('suggestions-dialog').open, false);
  assert.equal($('ai-dialog').open, true);
  assert.equal($('ai-scope-all').checked, true);
  assert.equal($('ai-answer').value, answer);
  read(answer);
  const tick = $('unsure-list').querySelector('[data-group-check]');
  tick.checked = true;
  fire(tick, 'input');
  assert.equal($('suggestions-save').textContent, '4 yeri ayır');
  action('apply-suggestions', $('suggestions-dialog'));
  await until(() => said(app) === '4 yer 3 kategoriye ayrıldı. 2 yeni kategori açıldı. 1 yerin kategorisi değişti.', 'The answer was not applied');
  assert.equal($('ai-answer').value, '', 'the next answer goes into an empty box');
  const stored = async () => Object.fromEntries((await app.storage.read()).places.map(({ name, category, categorySuggestionDismissed }) =>
    [name, [category, Boolean(categorySuggestionDismissed)]]));
  assert.deepEqual(await stored(), {
    'Mavi Fincan': ['Kafeler', false], 'Eski Değirmen': ['Müzeler', false], Liman: ['Kafeler', false], Kumsal: ['Plajlar', false],
    Pazar: ['Müzeler', false], 'Dropped pin': ['', false],
  });
  assert.equal($('ai-button').hidden, true, 'nothing is left to ask about');

  action('undo-categorize', $('notice'));
  await until(() => said(app) === 'Kategorilere ayırma geri alındı.', 'The answer was not taken back');
  assert.deepEqual(await stored(), {
    'Mavi Fincan': ['', false], 'Eski Değirmen': ['', false], Liman: ['Kafeler', false], Kumsal: ['', true],
    Pazar: ['Kafeler', false], 'Dropped pin': ['', false],
  });
  assert.deepEqual((await app.storage.read()).categories, ['Kafeler']);

  // A place the person sorts by hand while the preview is open keeps that.
  action('ai-categorize');
  assert.equal($('ai-scope-uncategorized').checked, true, 'a new start asks about uncategorized places again');
  read(`${codes.get('Eski Değirmen')} | Müzeler`);
  await app.storage.update(vault => ({ places: vault.places.map(item => item.name === 'Eski Değirmen' ? { ...item, category: 'Kafeler' } : item) }));
  action('apply-suggestions', $('suggestions-dialog'));
  await until(() => said(app) === 'Seçtiğin yerlerin kategorisi bu arada değiştiği için bir şey değişmedi.', 'A changed place was overwritten');
});

test('long lists go in parts, and the AI prompt opens from the preview and the health check', async t => {
  const places = [place('Mavi Fincan', { sourceCategory: 'Kafe' }), ...Array.from({ length: 160 }, (_, index) => place(`Yer ${index}`))];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, action } = app;
  action('suggest-categories');
  assert.equal($('suggestions-dialog').open, true);
  assert.equal($('suggestions-title').textContent, 'Kategorilere ayır');
  assert.equal($('suggestions-ai-back').hidden, true);
  assert.equal($('suggestions-ai').hidden, false);
  assert.equal($('suggestions-ai-text').textContent, 'Önerim olmayan 160 yer için yapay zekaya sor');
  action('ai-categorize', $('suggestions-dialog'));
  assert.equal($('suggestions-dialog').open, false);
  assert.equal($('ai-dialog').open, true);
  assert.deepEqual([...$('ai-parts').children].map(button => button.textContent), [' Bölüm 1 · 81 yer', ' Bölüm 2 · 80 yer']);
  assert.equal($('ai-copy-status').textContent, '161 yer 2 bölüme ayrıldı; her bölümü ayrı bir mesajla gönder.');
  assert.match($('ai-prompt').value, /Bu, 2 bölümün 1\. bölümü/);
  const clipboard = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard');
  t.after(() => clipboard ? Object.defineProperty(globalThis.navigator, 'clipboard', clipboard) : delete globalThis.navigator.clipboard);
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
  $('ai-parts').children[1].click();
  await until(() => /^Bölüm 2 kopyalandı\./.test($('ai-copy-status').textContent), 'The second part was not copied');
  assert.match($('ai-prompt').value, /Bu, 2 bölümün 2\. bölümü/);
  // The rules' own proposals come first.
  action('suggest-categories', $('ai-dialog'));
  assert.equal($('ai-dialog').open, false);
  assert.equal($('suggestions-dialog').open, true);
  action('close', $('suggestions-dialog'));

  action('open-health');
  assert.equal($('health-ai').hidden, true, 'with proposals ready the health check offers those');
  action('close', $('health-dialog'));
  const empty = await archive(t, { vault: { places: [place('Eski Değirmen')], categories: [] } });
  empty.action('suggest-categories');
  assert.equal(empty.$('suggestions-caption').textContent, 'Şu an önerebileceğim bir kategori yok.');
  assert.equal(empty.$('suggestions-ai-text').textContent, '1 kategorisiz yeri yapay zekaya sor');
  empty.action('close', empty.$('suggestions-dialog'));
  empty.action('open-health');
  empty.$('health-ai').click();
  assert.equal(empty.$('health-dialog').open, false);
  assert.equal(empty.$('ai-dialog').open, true);
  assert.equal(empty.$('ai-dialog').querySelector('.dialog-back').hidden, false);
  empty.action('back-to-health', empty.$('ai-dialog'));
  assert.equal(empty.$('health-dialog').open, true);
});

test('places no assistant could place are not offered, and an archive of only those starts on all places', async t => {
  const pins = [place('Dropped pin', { mapsUrl: 'https://maps.google.com/?q=40.4168,-3.7038' }), place('Liman', { category: 'Kafeler' })];
  const app = await archive(t, { vault: { places: pins, categories: ['Kafeler'] } });
  const { $ } = app;
  assert.equal($('ai-button').hidden, true);
  assert.equal($('health-uncategorized-detail').textContent, 'Şu an önerim yok; kategoriyi elle seçebilirsin.');
  assert.equal($('health-ai').hidden, true);
  app.action('suggest-categories');
  assert.equal($('suggestions-ai').hidden, true);
  app.action('ai-categorize', $('suggestions-dialog'));
  assert.equal($('ai-scope-uncategorized').disabled, true);
  assert.equal($('ai-scope-all').checked, true);
  assert.deepEqual([...$('ai-parts').children].map(button => button.textContent), [' İstemi kopyala · 1 yer']);
  app.action('ai-categorize');
  assert.equal($('ai-dialog').open, true, 'a second open leaves the open dialog as it is');
});

test('a clean answer into existing categories says only what it did', async t => {
  const places = [place('Mavi Fincan'), place('Kumsal'), place('Liman', { category: 'Kafeler' })];
  const app = await archive(t, { vault: { places, categories: ['Kafeler'] } });
  const { $, action } = app;
  action('ai-categorize');
  const codes = promptCodes($('ai-prompt').value);
  $('ai-answer').value = `${codes.get('Mavi Fincan')} | Kafeler\n${codes.get('Kumsal')} | ?`;
  action('read-ai-answer', $('ai-dialog'));
  assert.equal($('suggestions-caption').textContent, 'Cevaptan 1 yerin kategorisi okundu (1 yer için emin değil). Kategorinin adını değiştirmek için üzerine yaz.');
  action('back-to-ai', $('suggestions-dialog'));
  $('ai-answer').value = `${codes.get('Mavi Fincan')} | Kafeler`;
  action('read-ai-answer', $('ai-dialog'));
  assert.equal($('suggestions-caption').textContent, 'Cevaptan 1 yerin kategorisi okundu. Kategorinin adını değiştirmek için üzerine yaz.');
  assert.equal($('suggestions-unsure').hidden, true);
  action('apply-suggestions', $('suggestions-dialog'));
  await until(() => said(app) === '1 yer 1 kategoriye ayrıldı.', 'The answer was not applied');
});
