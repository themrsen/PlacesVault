(() => {
  'use strict';
  if (globalThis.placesVaultMaps?.version === 12) return;

  const cardButtons = 'button.SMP2wb, button[data-place-id]';
  const cardRoots = '.BsJqK, .Nv2PK, [role="listitem"]';
  const titleSelector = '.rZF81c, .qBF1Pd, .fontHeadlineSmall, [data-place-name], [role="heading"]';
  const placeAnchors = 'a[href*="/maps/place/"], a[href*="cid="], a[href*="query_place_id="], a[href*="ftid="], a[href*="maps.app.goo.gl/"]';
  const noteSelector = '.u5DVOd, [data-place-note], [data-note], [aria-label^="Note:" i], [aria-label^="Not:" i], [aria-label^="Nota:" i]';
  const knownHeading = '.JrN27d h1, .Ntshyc h1, [data-list-title]';
  const summarySelector = '.wuvLZe h2, [data-list-count], .Ntshyc h2';
  const listControls = /(?:share list|edit list|list options|save list|share this list|listeyi paylaş|listeyi düzenle|liste seçenekleri|compartir lista|editar lista|opciones de lista|partager la liste|modifier la liste|liste teilen|liste bearbeiten)/i;
  const countPattern = /([\d][\d.,\s\u00a0\u202f]*?)\s+(?:places?|locations?|yer(?:ler)?|konum(?:lar)?|sitios?|lugares?|lieux|endroits?|orte?|luoghi|plaatsen|paikat|miejsce|miejsc|места|мест)(?!\p{L})/iu;
  const loaderSelector = '[role="progressbar"], [aria-busy="true"], [class*="spinner" i], [aria-label^="Loading" i], [aria-label^="Yükleniyor" i], [aria-label^="Cargando" i]';
  const endQuietTime = 1800;
  const unknownEndTime = 4200;
  const incompleteEndTime = 27000;
  const stalledLoadTime = 55000;
  const retryAfter = [5500, 14500];
  const settleAfterScroll = 235;
  const settleForReading = 360;
  const detailTimeout = 2400;
  const listDataPath = '/maps/preview/entitylist/getlist';
  const listDataWait = 20000;
  const documentId = crypto.randomUUID();
  const pause = time => new Promise(resolve => setTimeout(resolve, time));
  const clean = value => String(value ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  const label = element => clean(element?.getAttribute('aria-label'));
  const content = element => clean(element?.textContent);
  const inline = value => clean(value).replace(/\s+/g, ' ');
  const nameKey = value => inline(value).normalize('NFC').toLowerCase();
  let current;

  function listKey() {
    const path = location.pathname;
    return path.match(/\/maps\/placelists\/list\/([\w-]+)/)?.[1] ||
      path.match(/!11m\d+!2s([\w-]+)(?=!|\/|$)/)?.[1] || '';
  }

  function isRendered(element) {
    return element.getClientRects().length > 0 && !element.closest('[aria-hidden="true"]') &&
      getComputedStyle(element).visibility === 'visible';
  }

  function expectedCount(panel) {
    const meta = panel.querySelector(summarySelector);
    const explicit = clean(meta?.getAttribute('data-list-count'));
    if (/^\d+$/.test(explicit)) return Number(explicit);
    const count = content(meta).match(countPattern);
    if (count) return Number(count[1].replace(/\D/g, ''));
    for (const heading of panel.querySelectorAll('h2, [role="heading"][aria-level="2"]')) {
      const match = content(heading).match(countPattern);
      if (match) return Number(match[1].replace(/\D/g, ''));
    }
    return null;
  }

  function activeList() {
    const key = listKey();
    const panels = document.querySelectorAll('[role="main"], main, [role="feed"]');
    for (const panel of panels) {
      if (!isRendered(panel)) continue;
      const heading = [...panel.querySelectorAll(knownHeading)].find(item => content(item) && isRendered(item)) ||
        [...panel.querySelectorAll('h1, [role="heading"][aria-level="1"]')].find(item => content(item) && isRendered(item));
      if (!heading) continue;
      const count = expectedCount(panel);
      const hasCards = Boolean(panel.querySelector(`${cardButtons}, .BsJqK .rZF81c`));
      const hasListControls = [...panel.querySelectorAll('button[aria-label]')].some(button => listControls.test(label(button)));
      const knownList = heading.matches(knownHeading) && (key || hasCards || count !== null);
      if (!knownList && !(key && hasCards) && !(hasListControls && count !== null)) continue;
      return { panel, heading, name: inline(content(heading)), key, expected: count };
    }
    return null;
  }

  // Navigate only after the explicit batch action. Never click a place's Save toggle,
  // the overflow menu, or an arbitrary link. Re-resolve rows after every navigation.
  const listName = () => activeList()?.name || '';
  const tabText = /^(lists|listeler|listas)$/iu;
  const savedText = /^(saved|kaydedildi|kaydedilenler|guardado|guardados)$/iu;
  const rowMeta = /^(?:(?:gizli|özel|paylaşılan|herkese açık|private|shared|public|privad[ao]|compartid[ao]|públic[ao])(?:\s*[·•].*)?|[\d.,\s]+\s*(?:yer|places?|sitios?|lugares?))$/iu;

  function panelRows(panel) {
    const rows = new Map();
    const selector = '[role="listitem"], [role="button"], button, a[href*="/maps/placelists/list/"], .fontHeadlineSmall, .fontTitleMedium, .fontBodyMedium';
    for (const item of panel.querySelectorAll(selector)) {
      if (!isRendered(item) || item.closest('[role="menu"], [aria-haspopup], [aria-disabled="true"], [disabled]')) continue;
      let root = item;
      for (let depth = 0; depth < 4 && root !== panel; depth++, root = root.parentElement) {
        const lines = (root.innerText || content(root)).split('\n').map(inline).filter(Boolean);
        const index = lines.findIndex(line => rowMeta.test(line));
        if (index < 1 || lines.filter(line => rowMeta.test(line)).length !== 1) continue;
        const name = lines[index - 1];
        const control = [...root.querySelectorAll('button:not([aria-haspopup], [disabled])')].find(button =>
          isRendered(button) && (button.matches('.SMP2wb') || label(button) === name)) || item;
        if (!control.matches('.SMP2wb') && label(control) !== name &&
          (label(control) || !inline(content(control)).includes(name))) break;
        if ([...rows.keys()].some(row => row.contains(root) || root.contains(row))) break;
        rows.set(root, { name, control });
        break;
      }
    }
    return [...rows.values()];
  }

  // Observe only after the user opens the popup in this document. The toolbar
  // needs a readiness state, never list names, place data or a new host permission.
  function panelState() {
    if (current?.progress && !current.result) return 'none';
    const tab = [...document.querySelectorAll('[role="tab"], button, [role="button"]')].find(item =>
      (tabText.test(label(item)) || tabText.test(inline(content(item)))) &&
      isRendered(item) && !item.closest('[role="listitem"]'));
    if (tab && tab.getAttribute('aria-selected') !== 'false') {
      const panel = tab.closest('main, [role="main"]') || document.querySelector('[role="tabpanel"]:not([hidden])');
      if (panel && !panel.querySelector(loaderSelector)) {
        const rows = panelRows(panel);
        if (rows.length) return new Set(rows.map(row => row.name)).size === rows.length ? 'lists' : 'duplicate';
      }
      return 'none';
    }
    const list = activeList();
    return list && (list.expected === 0 || cardItems(list.panel).length) ? 'list' : 'none';
  }

  let observer;
  let previousState;
  function watchPanel() {
    function refresh(state = panelState()) {
      if (state !== previousState) {
        previousState = state;
        chrome.runtime.sendMessage({ type: 'maps-panel', state }).catch(() => observer.disconnect());
      }
      return state;
    }
    if (!observer) {
      window.addEventListener('pagehide', () => refresh('none'));
      window.addEventListener('pageshow', () => refresh());
      let scheduled = false;
      observer = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => {
          scheduled = false;
          if (!chrome.runtime.id) observer.disconnect();
          else refresh();
        }, 400);
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['aria-selected', 'aria-hidden', 'hidden', 'aria-busy'] });
    }
    return refresh();
  }

  // Maps has separate place and list panes. The rail can be hidden or inert
  // while either is open. Use the list's Back button before retrying Saved.
  // Never run browser Back blindly, especially after inspecting place cards.
  const backLabel = /^(?:back|go back|back to (?:saved|lists)|geri|geri dön|listelere dön|atrás|volver)$/iu;
  const closeLabel = /^(?:close|close details|kapat|cerrar)$/iu;
  let overview;
  async function returnToLists(job) {
    const list = activeList();
    const detail = openDetails(list);
    if (detail) {
      const close = [...detail.pane.querySelectorAll('button[aria-label]')].find(item => isRendered(item) && closeLabel.test(label(item)));
      if (close) {
        close.click();
        await pause(450);
      }
    }
    if (job.cancelled || !activeList()) return;
    const back = [...document.querySelectorAll('button[aria-label], [role="button"][aria-label]')].find(item =>
      isRendered(item) && backLabel.test(label(item)) && !item.closest('[role="dialog"], [role="menu"], [data-place-details]'));
    if (back) {
      back.click();
      await pause(650);
    }
    if (job.cancelled || !activeList() || !overview) return;
    // Only revisit the exact same-document entry seen immediately before opening a list.
    const nav = globalThis.navigation;
    if (nav.entries().some(entry => entry.sameDocument && entry.key === overview.key && entry.url === overview.url &&
        entry.index < nav.currentEntry.index)) {
      nav.traverseTo(overview.key).finished.catch(() => {});
      await pause(650);
    }
  }

  async function savedLists(id, title) {
    const job = { id, cancelled: false };
    current = job;
    if (!title) overview = null;
    await returnToLists(job);
    let opened = false;
    let selected = false;
    let last = '';
    let stable = 0;
    for (let attempt = 0; attempt < 48 && !job.cancelled; attempt++) {
      const buttons = [...document.querySelectorAll('button, [role="button"], [role="tab"]')].filter(isRendered);
      const matches = pattern => button => pattern.test(label(button)) || pattern.test(inline(content(button)));
      const tab = buttons.find(button => matches(tabText)(button) && !button.closest('[role="listitem"]'));
      if (!tab && !opened) {
        const saved = buttons.find(button => matches(savedText)(button) &&
          !button.matches('[aria-pressed], [aria-checked], [aria-haspopup]') &&
          !button.closest('[data-place-details], [role="dialog"], [role="menu"]') &&
          (button.closest('nav, [role="navigation"], [role="menubar"], [role="toolbar"], .wo1ice') ||
            (!button.closest('main, [role="main"], [role="dialog"]') && label(button) && button.matches('button[jsaction]'))));
        if (saved) {
          opened = true;
          saved.click();
        }
      } else if (tab && tab.getAttribute('aria-selected') === 'false' && !selected) {
        selected = true;
        tab.click();
      } else if (tab) {
        const panel = tab.closest('main, [role="main"]') || document.querySelector('[role="tabpanel"]:not([hidden])');
        if (panel && !panel.querySelector(loaderSelector)) {
          const rows = panelRows(panel);
          const names = rows.map(row => row.name);
          const signature = JSON.stringify(names);
          const scroll = scrollerFor(panel);
          scroll.scrollTop = scroll.scrollHeight;
          stable = signature === last ? stable + 1 : 0;
          last = signature;
          if (stable >= 3 && names.length) {
            if (new Set(names).size !== names.length) return null;
            if (!title) return names;
            const target = rows.find(row => row.name === title);
            if (!target) return null;
            overview = globalThis.navigation?.currentEntry;
            target.control.click();
            // Maps can update the heading before replacing the old list key or panel.
            let previous;
            let settled = 0;
            for (let wait = 0; wait < 32 && !job.cancelled; wait++) {
              await pause(220);
              const list = activeList();
              if (list?.name === title && previous?.panel === list.panel &&
                  previous.key === list.key && previous.expected === list.expected) {
                if (++settled >= 3) return true;
              } else settled = 0;
              previous = list;
            }
            return null;
          }
        }
      }
      await pause(250);
    }
    return null;
  }

  function placeUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(value, location.href);
      if (url.protocol !== 'https:' || url.username || url.password) return '';
      if (url.hostname === 'maps.app.goo.gl' ||
        (/^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/i.test(url.hostname) &&
          (/^\/maps\/place\//.test(url.pathname) || ['cid', 'ludocid', 'query_place_id', 'ftid'].some(key => url.searchParams.has(key))))) {
        return url.href;
      }
    } catch { /* the card can still provide a name */ }
    return '';
  }

  const ratingToken = /(?:^|[^\d.,])([1-5](?:[.,]\d+)?)(?=\s*(?:$|[★⭐(]|\/\s*5|(?:out of|stars?|yıldız|estrellas?|étoiles?|sterne|stelle|estrelas?|puan)(?!\p{L})))/iu;
  const reviewLabel = /(\d[\d.,\s'’]*)\s*(?:reviews?|yorum(?:lar)?|reseñas?|opiniones?|avis|bewertungen?|recensioni|avaliações)(?!\p{L})/iu;
  const parenthesizedCount = /\((\d[\d.,\s'’]*)\)/u;
  const scoreAndCount = /^([1-5](?:[.,]\d+)?)\s*[★⭐☆\p{Co}\s]*\((\d[\d.,\s'’]*)\)/u;
  const groupedCount = /^(?:\d+|\d{1,3}(?:[.,\s'’]\d{3})+)$/u;
  const ratingGroup = '.F7nice, [itemprop="aggregateRating"], [data-place-rating-summary]';
  const price = /^(?:\p{Sc}|\d+[.,\d]*\s*\p{Sc})/u;
  // A price range with a short currency name ("L 20–40", "TL 100–200") is not a type either.
  const priceRange = /^(?:\p{L}{1,3}\.?\s*)?\d[\d.,\s]*(?:[–—-]\s*\d[\d.,\s]*)?\+?\s*(?:\p{Sc}+|\p{L}{1,3}\.?)?$/u;
  const closedLabels = [
    ['removed', /^(?:bu yer artık yok|(?:this )?place no longer exists|este (?:sitio|lugar) ya no existe|ce lieu n.existe plus|diesen ort gibt es nicht mehr)$/iu],
    ['closed_permanently', /^(?:kalıcı olarak kapalı|permanently closed|cerrad[oa] permanentemente|fermé définitivement|dauerhaft geschlossen|chiuso definitivamente)$/iu],
    ['closed_temporarily', /^(?:geçici olarak kapalı|temporarily closed|cerrad[oa] temporalmente|fermé temporairement|vorübergehend geschlossen|chiuso temporaneamente)$/iu],
  ];
  const segment = value => value.split(/\s*[·•⋅]\s*/u);
  const noticeText = /^(?:(?:açık(?: şimdi)?|kapalı(?: şimdi)?|open(?: now)?|closed(?: now)?|abierto(?: ahora)?|cerrado(?: ahora)?|no reviews|yorum yok|not ekle|add a note|daha fazla|more info)$|(?:kapanış saati|açılış saati|open until|closed until|closes|opens|cierra|abre)(?:$|\s|:))/iu;
  const categoryPrefix = /^(?:category|kategori|categoría|type|tür)\s*:\s*/iu;
  const typeSelector = '[data-category], [itemprop="category"], button.DkEaL, [aria-label^="Category:" i], [aria-label^="Kategori:" i], [aria-label^="Categoría:" i]';

  function property(root, selector, attribute) {
    const element = root.querySelector(selector);
    return inline(element?.getAttribute(attribute) || element?.getAttribute('content') || content(element) || label(element));
  }

  function fullerType(known, labels) {
    if (!known) return '';
    const prefix = `${nameKey(known)} `;
    return labels.reduce((full, value) => nameKey(value).startsWith(prefix) && value.length > full.length ? value : full, known);
  }

  function ratingSummary(root, lines, aria) {
    const inlineScore = [...lines, ...aria].map(line => line.match(scoreAndCount)).find(Boolean);
    const score = property(root, '[data-rating], [itemprop="ratingValue"], .MW4etd', 'data-rating');
    const reviews = property(root, '[data-review-count], [itemprop="reviewCount"], .UY7F9', 'data-review-count');
    const feedbackLines = [
      ...lines.filter(line => ratingToken.test(line) && (/[★⭐(]/u.test(line) || reviewLabel.test(line))),
      ...aria.filter(line => ratingToken.test(line) && /(?:out of|stars?|yıldız|estrellas?|étoiles?|sterne|stelle|estrelas?|puan)(?!\p{L})/iu.test(line)),
    ];
    const rating = inlineScore?.[1] || [score, ...feedbackLines].map(value => value.match(ratingToken)?.[1]).find(Boolean) || '';
    const reviewCount = inlineScore?.[2] || reviews.match(parenthesizedCount)?.[1] || reviews.match(reviewLabel)?.[1] ||
      (groupedCount.test(reviews) ? reviews : '') || aria.map(value => value.match(reviewLabel)?.[1]).find(Boolean) ||
      feedbackLines.map(value => value.match(parenthesizedCount)?.[1] || value.match(reviewLabel)?.[1]).find(Boolean) || '';
    const numericRating = Number(rating.replace(',', '.'));
    return {
      rating: numericRating >= 1 && numericRating <= 5 ? rating : '',
      reviewCount: groupedCount.test(reviewCount.trim()) ? reviewCount.trim() : '',
    };
  }

  function detailRatingSummary(pane, heading) {
    const tabs = pane.querySelector('[role="tablist"]');
    for (let region = heading.parentElement; region && pane.contains(region); region = region.parentElement) {
      const groups = [...region.querySelectorAll(ratingGroup)].filter(element =>
        isRendered(element) && !element.closest(`${cardRoots}, [role="feed"], [role="article"]`) &&
        !element.parentElement?.closest(ratingGroup) &&
        (heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        (!tabs || (element.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING)));
      if (!groups.length) continue;
      if (groups.length !== 1) break;
      const group = groups[0];
      const visibleLabels = [...group.querySelectorAll('[aria-label]')].filter(isRendered).map(label);
      const aria = [label(group), ...visibleLabels];
      return ratingSummary(group, [inline(content(group))], aria);
    }
    return { rating: '', reviewCount: '' };
  }

  function metadataFor(card, heading) {
    const inDetails = Boolean(heading);
    const body = card.querySelector('.H1bDYe') || card;
    const title = inline(content(body.querySelector(titleSelector)));
    const bodyText = inline(content(body));
    const afterTitle = title && bodyText.startsWith(title) ? bodyText.slice(title.length).trim() : '';
    const metaNodes = [...body.querySelectorAll('.yfRytc > *, .IIrLbb, .F7nice, .ZkP5Je, .fontBodySmall, .fontBodyMedium, .W4Efsd > span, .o0Svhf')];
    const isMetadata = element => !element.closest(noteSelector) && !element.matches(titleSelector) && !element.querySelector(titleSelector) &&
      !element.matches('button, a') && !element.closest('[aria-hidden="true"]');
    const detailLines = metaNodes.filter(isMetadata).map(element => inline(content(element)));
    for (const child of body === card ? [] : body.children) {
      if (isMetadata(child)) detailLines.push(inline(content(child)));
    }
    const aria = [...body.querySelectorAll('[aria-label]')].filter(element => !element.closest(noteSelector)).map(label);
    const { rating, reviewCount } = inDetails ? detailRatingSummary(card, heading) :
      ratingSummary(body, [...detailLines, afterTitle], aria);

    const statusNode = card.matches('[data-business-status], [data-place-status]') ? card : card.querySelector('[data-business-status], [data-place-status]');
    const statusCode = clean(statusNode?.getAttribute('data-business-status') || statusNode?.getAttribute('data-place-status')).toLowerCase();
    const explicit = [clean(card.getAttribute('data-category'))];
    for (const element of card.querySelectorAll(typeSelector)) {
      if (element.closest(noteSelector) || (!isRendered(element) && !element.matches('meta[itemprop="category"]'))) continue;
      const ariaType = label(element);
      explicit.push(clean(element.getAttribute('data-category')), clean(element.getAttribute('content')),
        categoryPrefix.test(ariaType) ? ariaType : '', inline(content(element)), ariaType, clean(element.getAttribute('title')));
    }
    const explicitTypes = explicit.map(value => inline(value.replace(categoryPrefix, ''))).flatMap(segment);
    const statusLines = [...detailLines, ...aria].flatMap(segment).concat(explicitTypes);
    const findStatus = lines => closedLabels.find(([, pattern]) =>
      lines.some(line => pattern.test(line.replace(/[.!]$/u, '').trim())))?.[0];
    const directStatus = findStatus(statusLines) ||
      (['removed', 'closed_permanently', 'closed_temporarily', 'operational'].includes(statusCode) ? statusCode : '');
    const sourceStatus = directStatus || findStatus([...body.querySelectorAll('div, span')]
      .filter(element => !element.childElementCount && isMetadata(element)).map(element => inline(content(element)))) || '';
    const isType = part => part && part !== title && part.length <= 95 && !price.test(part) && !priceRange.test(part) &&
      !reviewLabel.test(part) && !noticeText.test(part) && !findStatus([part]) && /\p{L}/u.test(part);
    const candidates = detailLines.flatMap(segment).filter(part => /^\p{L}/u.test(part) && isType(part));
    const types = explicitTypes.filter(isType);
    const candidate = fullerType(candidates[0], candidates);
    const typeLabel = fullerType(types[0], inDetails ? types : [...types, ...candidates]);
    const sourceCategory = typeLabel || (!inDetails && (rating || detailLines.some(line => price.test(line))) ? candidate : '') || '';
    return { rating, reviewCount, sourceCategory, sourceStatus,
      categoryLabelSource: sourceCategory ? (inDetails ? 'details' : 'list') : '',
      categoryCandidate: !sourceCategory && !inDetails ? candidate || '' : '' };
  }

  function cardRoot(element, panel) {
    let root = element.closest(cardRoots) || element;
    for (let parent = root.parentElement?.closest('.BsJqK'); parent && panel.contains(parent);
      parent = root.parentElement?.closest('.BsJqK')) {
      root = parent;
    }
    return panel.contains(root) ? root : element;
  }

  function cardItems(panel) {
    const nodes = [...panel.querySelectorAll(`.BsJqK, ${cardButtons}`)];
    if (!nodes.length) {
      nodes.push(...[...panel.querySelectorAll(placeAnchors)].filter(element => placeUrl(element.getAttribute('href'))));
    }
    return [...new Set(nodes.map(element => cardRoot(element, panel)))].filter(card =>
      card.matches(`${cardButtons}, ${placeAnchors}, [data-place-name]`) || Boolean(card.querySelector(`${cardButtons}, ${titleSelector}`)));
  }

  const addressPrefix = /^(?:address|adres|dirección|adresse|endereço)\s*:\s*/iu;
  const addressSelector = '[data-address], [itemprop="streetAddress"], [data-item-id="address"], [aria-label^="Address:" i], [aria-label^="Adres:" i], [aria-label^="Dirección:" i]';

  function readAddress(root) {
    const address = root.querySelector(addressSelector);
    if (!address) return '';
    const ariaAddress = label(address);
    return inline(address.getAttribute('data-address') || address.getAttribute('content') ||
      (addressPrefix.test(ariaAddress) ? ariaAddress.replace(addressPrefix, '') : '') ||
      content(address.querySelector('.Io6YTe')) || content(address));
  }

  function readCity(root, address) {
    const explicit = property(root, '[data-city], [itemprop="addressLocality"]', 'data-city');
    if (explicit) return explicit;
    for (const part of address.split(',').slice(1)) {
      const locality = part.trim().match(/^(?:[\p{L}]{1,2}-)?\d{4,6}\s+([\p{L}][\p{L}\p{M} .’'\-]{0,59})$/u)?.[1] ||
        part.trim().match(/^([\p{L}][\p{L}\p{M} .’'\-]{0,59})\s+\d{3}\s\d{2}$/u)?.[1];
      if (locality) return locality;
    }
    return '';
  }

  function identityFields(item, card) {
    const googleId = clean(item?.getAttribute('data-place-id') || card.getAttribute('data-place-id'));
    const cid = cidValue(clean(item?.getAttribute('data-cid') || card.getAttribute('data-cid') || googleId));
    return { placeId: /^ChI[\w-]+$/.test(googleId) ? googleId : '', ...(cid ? { identities: [cid] } : {}) };
  }

  function titleFor(card) {
    const heading = card.querySelector(titleSelector);
    return inline(heading?.getAttribute('data-place-name') || content(heading) || card.getAttribute('data-place-name'));
  }

  function readCard(card) {
    if (!isRendered(card)) return null;
    const item = card.matches(`${cardButtons}, ${placeAnchors}`) ? card :
      card.querySelector(cardButtons) || card.querySelector(placeAnchors);
    const headingName = titleFor(card);
    const mapsUrl = [item, ...card.querySelectorAll(placeAnchors)].map(element => placeUrl(element?.getAttribute('href'))).find(Boolean) || '';
    const identity = identityFields(item, card);
    if (!headingName && !mapsUrl && !identity.placeId && !identity.identities?.length) return null;
    const name = headingName || inline(label(item)) || (item?.matches(placeAnchors) ? inline(content(item)) : '');
    if (!name || (!headingName && (noticeText.test(name) || closedLabels.some(([, pattern]) => pattern.test(name))))) return null;
    const note = card.querySelector(noteSelector);
    const address = readAddress(card);
    const position = item?.getAttribute('aria-posinset') || card.getAttribute('aria-posinset');
    const resultIndex = item?.getAttribute('data-result-index') ?? card.getAttribute('data-result-index');
    const index = /^\d+$/.test(position || '') ? Number(position) : /^\d+$/.test(resultIndex || '') ? Number(resultIndex) + 1 : null;
    return {
      index, hasHeading: Boolean(headingName), item,
      fields: {
        name,
        address, city: readCity(card, address),
        ...metadataFor(card),
        note: clean(note?.getAttribute('data-place-note') || note?.getAttribute('data-note') || content(note) || label(note).replace(/^[^:]+:\s*/, '')),
        mapsUrl,
        ...identity,
      },
    };
  }

  function cidValue(value) {
    if (/^\d{1,20}$/.test(value)) return `cid:${BigInt(value)}`;
    const hex = value.match(/^0x[\da-f]+:(0x[\da-f]{1,16})$/i)?.[1];
    return hex ? `cid:${BigInt(hex)}` : '';
  }

  function recordKeys(fields) {
    const keys = [...(fields.identities || [])];
    if (fields.placeId) keys.push(`google:${fields.placeId}`);
    if (fields.mapsUrl) {
      const url = new URL(fields.mapsUrl);
      let data = /^\/maps\/place\//.test(url.pathname) ?
        url.searchParams.get('data') || url.pathname.match(/\/data=(.+)$/)?.[1] || '' : '';
      try { data = decodeURIComponent(data); } catch { /* use the encoded route */ }
      const cid = cidValue(url.searchParams.get('cid') || url.searchParams.get('ludocid') || '');
      const ftid = url.searchParams.get('ftid') || data.match(/!1s(0x[\da-f]+:0x[\da-f]{1,16})(?=!|$)/i)?.[1] || data;
      const featureCid = cidValue(ftid);
      const id = url.searchParams.get('query_place_id') || url.searchParams.get('place_id') ||
        url.searchParams.get('q')?.match(/^place_id:(\S+)$/)?.[1] || data.match(/!(?:1s|19s)(ChI[\w-]+)(?=!|$)/)?.[1];
      if (cid) keys.push(cid);
      if (featureCid) keys.push(featureCid);
      if (id && /^[\w-]{3,256}$/.test(id)) keys.push(`google:${id}`);
      if (url.hostname === 'maps.app.goo.gl') keys.push(`short:${url.hostname}${url.pathname.replace(/\/$/, '')}`);
    }
    return [...new Set(keys)];
  }

  function isPlaceOpener(item, name) {
    return item?.matches(cardButtons) && !item.disabled && !item.closest(noteSelector) &&
      (item.matches('button.SMP2wb') || nameKey(label(item)) === nameKey(name));
  }

  function compatibleKeys(left, right) {
    for (const prefix of ['cid:', 'google:', 'short:']) {
      const observed = left.filter(key => key.startsWith(prefix));
      const incoming = right.filter(key => key.startsWith(prefix));
      if (observed.length && incoming.length && !observed.some(key => incoming.includes(key))) return false;
    }
    return true;
  }

  function watchCards(scroller, records) {
    const cache = new WeakMap();
    const slots = new Map();
    const identities = new Map();
    const elements = new WeakMap();
    for (const record of records) {
      for (const slot of record.slots) slots.set(slot, record);
      for (const key of record.keys) identities.set(key, record);
    }
    let dirty = true;
    let lastTop = null;
    const observer = new MutationObserver(changes => {
      dirty = true;
      for (const change of changes) {
        const target = change.target.nodeType === Node.ELEMENT_NODE ? change.target : change.target.parentElement;
        const card = target?.closest(`${cardRoots}, ${cardButtons}, ${placeAnchors}`);
        if (card) cache.delete(cardRoot(card, scroller));
      }
    });
    observer.observe(scroller, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['aria-label', 'aria-hidden', 'aria-posinset', 'data-result-index', 'jsaction', 'href', 'content', 'title', 'itemprop',
        'data-place-id', 'data-cid', 'data-place-name', 'data-rating', 'data-review-count', 'data-category', 'data-address', 'data-city',
        'data-note', 'data-place-note', 'data-business-status', 'data-place-status', 'class'],
    });
    return {
      disconnect: () => observer.disconnect(),
      read() {
        const top = scroller.scrollTop;
        if (!dirty && lastTop === top) return false;
        dirty = false;
        lastTop = top;
        let updated = false;
        const occurrences = new Map();
        const viewport = scroller.getBoundingClientRect();
        for (const card of cardItems(scroller)) {
          const title = nameKey(titleFor(card));
          const ordinal = (occurrences.get(title) || 0) + 1;
          occurrences.set(title, ordinal);
          const bounds = card.getBoundingClientRect();
          if (bounds.bottom <= viewport.top + 2 || bounds.top >= viewport.bottom - 2) continue;
          if (!cache.has(card)) {
            const parsed = readCard(card);
            cache.set(card, parsed && { ...parsed, keys: recordKeys(parsed.fields) });
          }
          const parsed = cache.get(card);
          if (!parsed) continue;
          const { fields, index, hasHeading, keys } = parsed;
          const keyName = nameKey(fields.name);
          const position = top + bounds.top - viewport.top;
          const slot = index ? `index:${index}` : `name:${ordinal}\n${keyName}`;
          const previous = elements.get(card);
          const sameCard = previous && records.has(previous.record) && (previous.name === keyName || (!previous.hasHeading && hasHeading)) &&
            (!index || !previous.index || index === previous.index || keys.some(key => previous.record.keys.includes(key)));
          const fits = entry => entry && records.has(entry) && compatibleKeys(entry.keys, keys);
          const seen = keys.map(key => identities.get(key)).find(fits);
          const byElement = sameCard && fits(previous.record) ? previous.record : null;
          const bySlot = slots.get(slot);
          const sameSlot = fits(bySlot) && (index || bySlot.position == null ||
            Math.abs(bySlot.position - position) < Math.max(24, bounds.height * .6));
          const record = seen || byElement || (sameSlot ? bySlot : { keys: [], slots: [], fields: {} });
          // A late identity can resolve a provisional reading of the same DOM card.
          if (seen && byElement && seen !== byElement && !byElement.keys.length) {
            for (const [field, value] of Object.entries(byElement.fields)) seen.fields[field] ||= value;
            for (const previousSlot of byElement.slots) {
              if (slots.get(previousSlot) !== byElement) continue;
              slots.set(previousSlot, seen);
              if (!seen.slots.includes(previousSlot)) seen.slots.push(previousSlot);
            }
            records.delete(byElement);
          }
          record.keys = [...new Set([...record.keys, ...keys])];
          for (const key of record.keys) identities.set(key, record);
          if (bySlot && bySlot !== record) bySlot.slots = bySlot.slots.filter(value => value !== slot);
          if (!record.slots.includes(slot)) record.slots.push(slot);
          slots.set(slot, record);
          record.position = position;
          record.hasOpener ||= Boolean(isPlaceOpener(parsed.item, fields.name));
          elements.set(card, { name: keyName, index, hasHeading, record });
          for (const [field, value] of Object.entries(fields)) {
            if (!value || field === 'identities' || value === record.fields[field]) continue;
            if (record.detailRead && field !== 'note' && record.fields[field]) continue;
            if (['sourceCategory', 'categoryCandidate'].includes(field) && fullerType(value, [record.fields[field]]) !== value) continue;
            record.fields[field] = value;
            updated = true;
          }
          records.add(record);
        }
        return updated;
      },
    };
  }

  function scrollerFor(panel) {
    const declared = panel.querySelector('[data-list-scroll]');
    if (declared) return declared;
    for (let element = cardItems(panel)[0]?.parentElement; element && panel.contains(element); element = element.parentElement) {
      const { overflowY } = getComputedStyle(element);
      if (element.clientHeight > 30 && /auto|scroll|overlay/.test(overflowY)) return element;
    }
    return panel.querySelector('.m6QErb.DxyBCb.kA9KIf') || panel;
  }

  function viewportAnchors(scroller) {
    const anchors = [];
    const viewport = scroller.getBoundingClientRect();
    for (const card of cardItems(scroller)) {
      const bounds = card.getBoundingClientRect();
      if (bounds.bottom <= viewport.top + 2 || bounds.top >= viewport.bottom - 2) continue;
      const parsed = readCard(card);
      if (!parsed) continue;
      anchors.push(JSON.stringify([nameKey(parsed.fields.name), parsed.index || '', recordKeys(parsed.fields).sort()]));
      if (anchors.length === 3) break;
    }
    return anchors;
  }

  function stillOpen(context, allowPlace = false) {
    const key = listKey();
    return context.panel.isConnected && context.panel.contains(context.heading) && inline(content(context.heading)) === context.name && isRendered(context.panel) &&
      (key === context.key || (allowPlace && !key && location.pathname.startsWith('/maps/place/')));
  }

  function listIsLoading(scroller) {
    if (scroller.getAttribute('aria-busy') === 'true') return true;
    return [...scroller.querySelectorAll(loaderSelector)].some(element => {
      if (element.closest(cardRoots) || !element.getClientRects().length) return false;
      const style = getComputedStyle(element);
      return style.visibility === 'visible' && Number(style.opacity) > 0;
    });
  }

  function openDetails(context) {
    if (!/\/maps\/place\//.test(location.pathname)) return null;
    const heading = [...document.querySelectorAll('h1.DUwDvf, h1.fontHeadlineLarge, [data-place-details] h1')]
      .find(element => !context?.panel.contains(element) && isRendered(element));
    const pane = heading?.closest('[data-place-details], [role="main"], main');
    if (!pane) return null;
    const phone = pane.querySelector('[data-item-id^="phone:tel:"]');
    const websiteLink = pane.querySelector('a[data-item-id="authority"], a[itemprop="url"]');
    const website = websiteLink?.href;
    const address = readAddress(pane);
    return {
      name: nameKey(content(heading)), ...metadataFor(pane, heading), mapsUrl: placeUrl(location.href), pane,
      address, city: readCity(pane, address),
      region: property(pane, '[data-region], [itemprop="addressRegion"]', 'data-region'),
      country: property(pane, '[data-country], [itemprop="addressCountry"]', 'data-country'),
      phone: clean(phone?.getAttribute('data-item-id')).replace(/^phone:tel:/, ''),
      website: /^https?:\/\//i.test(website || '') ? website : '',
    };
  }

  const detailFields = ['sourceCategory', 'categoryLabelSource', 'sourceStatus', 'mapsUrl', 'address', 'city', 'region', 'country', 'phone', 'website'];
  const detailSnapshot = detail => JSON.stringify([detail.rating, detail.reviewCount, ...detailFields.map(field => detail[field])]);

  function applyDetails(record, detail) {
    const keys = recordKeys(detail);
    if (detail.name !== nameKey(record.fields.name) || !compatibleKeys(record.keys, keys)) return false;
    for (const field of detailFields) {
      if (detail[field]) record.fields[field] = detail[field];
    }
    if ((!record.fields.rating || !record.fields.reviewCount) && detail.rating && detail.reviewCount) {
      record.fields.rating = detail.rating;
      record.fields.reviewCount = detail.reviewCount;
    }
    record.keys = [...new Set([...record.keys, ...keys])];
    record.detailRead = true;
    return true;
  }

  function applyOpenDetails(records, detail) {
    if (!detail) return;
    const keys = recordKeys(detail);
    const exact = [...records].filter(row => compatibleKeys(row.keys, keys) && row.keys.some(key => keys.includes(key)));
    if (exact.length === 1) applyDetails(exact[0], detail);
  }

  function visitable({ card, item, record }) {
    return !record.detailRead && item?.isConnected && card.contains(item) && isRendered(item) && isPlaceOpener(item, record.fields.name);
  }

  async function visitDetails(context, candidate, job) {
    const { card, item, record } = candidate;
    if (!visitable(candidate) || nameKey(titleFor(card)) !== nameKey(record.fields.name)) return null;
    const before = openDetails(context);
    if (before?.name === nameKey(record.fields.name) && recordKeys(before).some(key => record.keys.includes(key))) {
      return { read: applyDetails(record, before) };
    }
    const route = location.href;
    const historySize = history.length;
    const historyIndex = globalThis.navigation?.currentEntry?.index;
    item.click();
    const deadline = Date.now() + detailTimeout;
    let matched;
    let stableAt = null;
    let last = '';
    while (Date.now() < deadline && !job.cancelled && !job.finishRequested && !job.pauseRequested) {
      await pause(130);
      if (listKey() && listKey() !== context.key) break;
      const detail = openDetails(context);
      if (!detail || location.href === route || !detail.mapsUrl) continue;
      const keys = recordKeys(detail);
      const exact = keys.some(key => record.keys.includes(key));
      if (!compatibleKeys(record.keys, keys) || detail.name !== nameKey(record.fields.name)) continue;
      const signature = detailSnapshot(detail);
      if (!exact && before?.pane === detail.pane && before.name === detail.name &&
        signature === detailSnapshot({ ...before, mapsUrl: detail.mapsUrl })) continue;
      matched = detail;
      if (signature !== last) {
        last = signature;
        stableAt = Date.now();
      }
      if (Date.now() - stableAt >= 650 && (detail.address || detail.sourceCategory)) break;
    }
    return matched ? { read: applyDetails(record, matched), detail: matched, historySize, historyIndex } : null;
  }

  function finish(context, records, initialDetail, limited) {
    applyOpenDetails(records, initialDetail);
    applyOpenDetails(records, openDetails(context));
    const rows = [...records].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map(record => ({ ...record.fields, identities: record.keys }));
    return listResult(context, rows, limited, [...records].filter(record => record.detailRead).length);
  }

  function listResult(context, rows, limited, detailsRead) {
    return {
      name: context.name, key: context.key || context.name, listId: context.key,
      initialExpected: context.initialExpected, expected: context.expected, rows, limited, detailsRead,
    };
  }

  function makeCheckpoint(context, records, head, cursor, stage) {
    if (!context.key || !records.size || !cursor || !stillOpen(context, stage !== 'loading')) return null;
    return { listId: context.key, name: context.name, documentId, expected: context.expected,
      records: [...records], head, stage, ...cursor };
  }

  async function restoreList(context, scroller, visit) {
    if (stillOpen(context, true)) return scroller.isConnected ? scroller : scrollerFor(context.panel);
    const { detail, historySize, historyIndex } = visit || {};
    if (!detail || detail.mapsUrl !== placeUrl(location.href) || !context.key) return null;
    const close = detail.pane.querySelector('button[aria-label="Close" i], button[aria-label="Kapat" i], button[aria-label="Cerrar" i]');
    if (history.length === historySize + 1 || globalThis.navigation?.currentEntry?.index === historyIndex + 1) history.back();
    else if (close && isRendered(close)) close.click();
    else return null;
    const deadline = Date.now() + detailTimeout;
    while (Date.now() < deadline) {
      await pause(130);
      const list = activeList();
      if (list?.key === context.key && list.name === context.name && cardItems(list.panel).length) {
        Object.assign(context, { panel: list.panel, heading: list.heading });
        return scrollerFor(list.panel);
      }
    }
    return null;
  }

  function detailCandidate(scroller, record) {
    const candidates = [];
    const viewport = scroller.getBoundingClientRect();
    for (const card of cardItems(scroller)) {
      if (nameKey(titleFor(card)) !== nameKey(record.fields.name)) continue;
      const bounds = card.getBoundingClientRect();
      if (bounds.bottom <= viewport.top + 2 || bounds.top >= viewport.bottom - 2) continue;
      const parsed = readCard(card);
      if (!parsed) continue;
      const keys = recordKeys(parsed.fields);
      if (!compatibleKeys(record.keys, keys)) continue;
      const exact = keys.some(key => record.keys.includes(key));
      const distance = Math.abs(scroller.scrollTop + bounds.top - viewport.top - (record.position ?? 0));
      if (!exact && distance >= Math.max(28, bounds.height * .6)) continue;
      const candidate = { card, item: parsed.item, record, distance, exact };
      if (visitable(candidate)) candidates.push(candidate);
    }
    return candidates.sort((a, b) => Number(b.exact) - Number(a.exact) || a.distance - b.distance)[0];
  }

  // Google loads every place of an open list (name, coordinates, place ID) in one response to draw the map pins.
  // Reading that response again fills locations in seconds instead of opening each place.
  function watchListData() {
    const urls = [];
    const note = name => {
      if (String(name).includes(listDataPath) && !urls.includes(name)) urls.push(name);
    };
    let observer = null;
    try {
      for (const entry of performance.getEntriesByType('resource')) note(entry.name);
      observer = new PerformanceObserver(list => { for (const entry of list.getEntries()) note(entry.name); });
      observer.observe({ type: 'resource' });
    } catch { /* Without the timeline the reader still tries the list address it can build. */ }
    return {
      urls,
      stop() {
        observer?.disconnect();
        observer = null;
      },
    };
  }

  function listDataAddress(key) {
    const query = new URLSearchParams();
    const account = new URLSearchParams(location.search).get('authuser') || '';
    if (/^\d{1,2}$/.test(account)) query.set('authuser', account);
    query.set('hl', document.documentElement.lang || 'en');
    query.set('pb', `!1m6!1s${key}!2e3!3m1!1e1!3m1!1e9!2e2!3e3!4i500!8i3!16b1`);
    return `${location.origin}${listDataPath}?${query}`;
  }

  const signedId = /^-?\d{1,20}$/;

  function listDataPlace(item) {
    const place = Array.isArray(item?.[1]) ? item[1] : [];
    const name = inline(item?.[2]);
    const latitude = place[5]?.[2];
    const longitude = place[5]?.[3];
    if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    const pair = Array.isArray(place[6]) && place[6].length === 2 && place[6].every(value => signedId.test(value)) ?
      place[6].map(value => BigInt.asUintN(64, BigInt(value))) : null;
    const ftid = pair ? `0x${pair[0].toString(16)}:0x${pair[1].toString(16)}` : '';
    const mid = /^\/[gm]\/[\w-]+$/.test(place[7]) ? place[7] : '';
    const route = mid ? `!4m6!3m5!1s${ftid}!8m2!3d${latitude}!4d${longitude}!16s${encodeURIComponent(mid)}` :
      `!4m5!3m4!1s${ftid}!8m2!3d${latitude}!4d${longitude}`;
    // The save time comes as [seconds, nanoseconds]; Google keeps it per list entry.
    const seconds = item?.[9]?.[0];
    return {
      name, latitude, longitude, address: inline(place[4]), note: inline(item?.[3]),
      savedAt: Number.isSafeInteger(seconds) && seconds > 0 ? seconds * 1000 : null,
      mapsUrl: ftid ? `https://www.google.com/maps/place/${encodeURIComponent(name).replace(/%20/g, '+')}/data=${route}` : '',
      keys: pair ? [`cid:${pair[1]}`] : [],
    };
  }

  function listDataPage(text, key) {
    let data;
    try { data = JSON.parse(text.slice(text.indexOf('\n') + 1)); } catch { return null; }
    const list = data?.[0];
    if (!Array.isArray(list) || list[0]?.[0] !== key || !Array.isArray(list[8])) return null;
    // Unreadable entries stay as empty slots so the response keeps the list's order.
    const places = list[8].map(item => ({ place: listDataPlace(item), item: JSON.stringify(item) }));
    return { total: Number.isInteger(list[12]) ? list[12] : null, places };
  }

  async function readListData(watch, key) {
    watch.stop();
    const pages = [];
    let total = null;
    const merged = () => {
      const seen = new Set();
      return pages.flat().filter(({ place, item }) => {
        const id = place?.keys[0] || item;
        return !seen.has(id) && seen.add(id);
      }).map(({ place }) => place);
    };
    const read = async (url, first) => {
      try {
        const response = await fetch(url, { credentials: 'include' });
        const page = response.ok ? listDataPage(await response.text(), key) : null;
        if (!page) return;
        total ??= page.total;
        if (first) pages.unshift(page.places);
        else pages.push(page.places);
      } catch { /* An unreadable response leaves those places to the detail pass. */ }
    };
    // The page's own requests carry the exact account and paging Google used; a built address only adds the first page.
    for (const url of watch.urls.slice(-6)) await read(url, false);
    if (total === null || merged().length < total) await read(listDataAddress(key), true);
    return merged();
  }

  function increasingRun(pairs) {
    const tails = [];
    const previous = [];
    pairs.forEach(([, place], index) => {
      let low = 0;
      let high = tails.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (pairs[tails[middle]][1] < place) low = middle + 1;
        else high = middle;
      }
      previous[index] = low ? tails[low - 1] : -1;
      tails[low] = index;
    });
    const run = [];
    for (let index = tails.length ? tails.at(-1) : -1; index >= 0; index = previous[index]) run.unshift(pairs[index]);
    return run;
  }

  // Google keeps the name a place had when it was saved, while the page shows today's name, so names alone miss
  // renamed places. Both follow the list's order: names found once on each side anchor the two sequences, and
  // stretches of equal length between anchors pair up by position. Names then settle what the order could not.
  function listDataMatches(rowNames, placeNames) {
    const counts = names => names.reduce((total, name) => total.set(name, (total.get(name) || 0) + 1), new Map());
    const rowCounts = counts(rowNames);
    const placeCounts = counts(placeNames);
    const unique = rowNames.flatMap((name, row) =>
      rowCounts.get(name) === 1 && placeCounts.get(name) === 1 ? [[row, placeNames.indexOf(name)]] : []);
    const pairs = new Map();
    let row = 0;
    let place = 0;
    for (const [nextRow, nextPlace] of [...increasingRun(unique), [rowNames.length, placeNames.length]]) {
      if (nextRow - row === nextPlace - place) {
        for (let offset = 0; row + offset < nextRow; offset += 1) pairs.set(row + offset, place + offset);
      }
      pairs.set(nextRow, nextPlace);
      row = nextRow + 1;
      place = nextPlace + 1;
    }
    pairs.delete(rowNames.length);
    const used = new Set(pairs.values());
    rowNames.forEach((name, index) => {
      if (pairs.has(index)) return;
      const found = placeNames.findIndex((other, slot) => other === name && !used.has(slot));
      if (found < 0) return;
      pairs.set(index, found);
      used.add(found);
    });
    return pairs;
  }

  function applyListData(records, places) {
    // Rows filled by an earlier pass still take part, so a resumed capture lines up with the response the same way.
    const rows = [...records].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const matches = listDataMatches(rows.map(record => nameKey(record.fields.name)), places.map(place => place ? nameKey(place.name) : ''));
    for (const [index, slot] of matches) {
      const record = rows[index];
      const place = places[slot];
      if (record.listData || !place || !compatibleKeys(record.keys, place.keys)) continue;
      Object.assign(record.fields, { latitude: place.latitude, longitude: place.longitude });
      record.fields.mapsUrl ||= place.mapsUrl;
      record.fields.address ||= place.address;
      record.fields.note ||= place.note;
      if (place.savedAt) record.fields.savedAt = place.savedAt;
      record.keys = [...new Set([...record.keys, ...place.keys])];
      record.listData = true;
    }
  }

  async function addListData(context, records, job) {
    if (!context.key) return;
    job.progress = { ...job.progress, stage: 'locations', canPause: false };
    let places = null;
    void readListData(context.listData, context.key).then(value => { places = value; });
    const deadline = Date.now() + listDataWait;
    while (!places && !job.cancelled && Date.now() < deadline) await pause(130);
    if (places) applyListData(records, places);
  }

  async function completeDetails(context, scroller, job, head, initialDetail, records) {
    applyOpenDetails(records, initialDetail);
    applyOpenDetails(records, openDetails(context));
    await addListData(context, records, job);
    // Pick up types from cards already needed for locations. Never open
    // an extra card solely because Maps omitted a type.
    const queue = [...records].filter(row => row.fields.sourceStatus !== 'removed' &&
      !row.listData && (row.hasOpener || row.detailRead))
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    let detailStop = '';
    let failures = 0;
    let attempted = queue.filter(row => row.detailRead || row.detailAttempted).length;
    let detailCount = queue.filter(row => row.detailRead).length;
    let checkpoint;
    job.makeCheckpoint = () => checkpoint;
    const report = () => {
      const cursor = { top: scroller.scrollTop, anchors: viewportAnchors(scroller) };
      checkpoint = makeCheckpoint(context, records, head, cursor, 'details') || checkpoint;
      // Lists Google keeps without an ID, such as Starred places, have no response that carries every location.
      job.progress = { name: context.name, expected: context.expected, found: records.size, stage: 'details',
        canPause: Boolean(checkpoint), detailCount, detailAttempted: attempted, detailTotal: queue.length, keyless: !context.key };
    };
    report();
    for (const record of queue) {
      if (job.cancelled || job.finishRequested || job.pauseRequested) break;
      if (!stillOpen(context, true)) { detailStop = 'list-closed'; break; }
      if (record.detailRead || record.detailAttempted) continue;
      let candidate = detailCandidate(scroller, record);
      if (!candidate) {
        scroller.scrollTop = Math.max(0, (record.position ?? 0) - Math.floor(scroller.clientHeight * .3));
        await pause(settleAfterScroll);
        candidate = detailCandidate(scroller, record);
      }
      const visit = candidate && await visitDetails(context, candidate, job);
      const restored = await restoreList(context, scroller, visit);
      if (restored) scroller = restored;
      if (job.cancelled || job.finishRequested || job.pauseRequested) break;
      record.detailAttempted = true;
      attempted += 1;
      if (visit?.read) detailCount += 1;
      if (candidate) failures = visit?.read ? 0 : failures + 1;
      // Three misses in a row mean the place panel is not readable; clicking through the rest would only waste time.
      if (!restored || failures >= 3) {
        detailStop = restored ? 'failed' : 'list-closed';
        break;
      }
      report();
    }
    if (job.cancelled) return { error: 'cancelled' };
    if (job.pauseRequested && checkpoint) return { paused: checkpoint };
    detailStop ||= attempted < queue.length ? 'stopped' : '';
    return { ...finish(context, records, initialDetail, false), detailInterrupted: Boolean(detailStop), detailStop };
  }

  async function verifyList(context, scroller, job, head, initialDetail, draft) {
    const records = new Set(draft?.stage === 'reading' ? draft.records : []);
    const saveNow = job.finishRequested;
    const watcher = watchCards(scroller, records);
    let cursor;
    job.makeCheckpoint = () => makeCheckpoint(context, records, head, cursor, 'reading');
    try {
      while (!job.cancelled && (saveNow || !job.finishRequested) && !job.pauseRequested && stillOpen(context, true)) {
        const top = scroller.scrollTop;
        watcher.read();
        cursor = { top, anchors: viewportAnchors(scroller) };
        job.progress = { name: context.name, expected: context.expected, found: records.size, stage: 'reading',
          canPause: Boolean(context.key && records.size) };
        if (top < 3) break;
        scroller.scrollTop = Math.max(0, top - Math.max(35, Math.floor(scroller.clientHeight * 0.67)));
        await pause(settleForReading);
      }
      if (job.cancelled) return { error: 'cancelled' };
      if (job.pauseRequested) {
        const checkpoint = job.makeCheckpoint();
        if (checkpoint) return { paused: checkpoint };
      }
      if (!stillOpen(context, true)) return { error: 'list-changed' };
      const limited = (context.expected !== null && records.size !== context.expected) ||
        (job.finishRequested && (context.expected === null || scroller.scrollTop >= 3));
      if (limited || job.finishRequested) {
        await addListData(context, records, job);
        const result = finish(context, records, initialDetail, limited);
        return { ...result, ...(limited ? { checkpoint: makeCheckpoint(context, records, head, cursor, 'retry') } : {}) };
      }
      watcher.disconnect();
      return await completeDetails(context, scroller, job, head, initialDetail, records);
    } finally {
      watcher.disconnect();
    }
  }

  async function collect(job, draft) {
    let context;
    let scroller;
    let watcher;
    let originalScroll;
    try {
      for (let attempt = 0; attempt < 36 && !job.cancelled; attempt += 1) {
        context = activeList();
        if (context && (cardItems(context.panel).length || context.expected === 0)) break;
        await pause(180);
      }
      if (job.cancelled) return { error: 'cancelled' };
      if (!context) return { error: 'list-not-open' };
      if (draft && context.key !== draft.listId) return { error: 'resume-other-list' };
      // An emptied list is a valid reading: it lets the archive mark earlier rows as no longer listed.
      if (context.expected === 0) return listResult({ ...context, initialExpected: 0 }, [], false, 0);
      if (!cardItems(context.panel).length) return { error: 'list-not-readable' };

      context.initialExpected = context.expected;
      context.listData = watchListData();
      scroller = scrollerFor(context.panel);
      const detail = openDetails(context);
      originalScroll = scroller.scrollTop;
      scroller.scrollTop = 0;
      await pause(settleAfterScroll);
      const head = viewportAnchors(scroller);
      let restored = false;
      if (draft?.documentId === documentId && ['loading', 'reading', 'details'].includes(draft.stage) &&
        draft.expected === context.expected && draft.head?.length &&
        JSON.stringify(head) === JSON.stringify(draft.head) && draft.anchors?.length &&
        draft.top <= scroller.scrollHeight - scroller.clientHeight + 3) {
        scroller.scrollTop = draft.top;
        await pause(settleAfterScroll);
        restored = stillOpen(context) && Math.abs(scroller.scrollTop - draft.top) < 3 &&
          JSON.stringify(viewportAnchors(scroller)) === JSON.stringify(draft.anchors);
        if (!restored) {
          scroller.scrollTop = 0;
          await pause(settleAfterScroll);
        }
      }
      const records = new Set(restored ? draft.records : []);
      if (restored && draft.stage === 'details') return await completeDetails(context, scroller, job, head, detail, records);
      if (restored && draft.stage === 'reading') return await verifyList(context, scroller, job, head, detail, draft);
      watcher = watchCards(scroller, records);
      let cursor;
      job.makeCheckpoint = () => makeCheckpoint(context, records, head, cursor, 'loading');
      let bottomSince = null;
      let advanceAt = Date.now();
      let previousSize = -1;
      let previousHeight = -1;
      let previousTop = -1;
      let retries = 0;
      let lastBusy = 0;
      let metadataAt = 0;
      while (!job.cancelled && !job.finishRequested && !job.pauseRequested && stillOpen(context)) {
        const now = Date.now();
        if (watcher.read()) metadataAt = now;
        context.expected = expectedCount(context.panel) ?? context.expected;
        const { scrollHeight: height, scrollTop: top, clientHeight } = scroller;
        const bottom = height - clientHeight - top < 3;
        const missing = context.expected !== null && records.size < context.expected;
        const loading = bottom && listIsLoading(scroller);
        if (context.key && (cursor?.top !== top || !cursor.anchors.length || metadataAt === now)) {
          cursor = { top, anchors: viewportAnchors(scroller) };
        }
        job.progress = { name: context.name, expected: context.expected, found: records.size, stage: 'loading',
          waiting: bottom && (loading || missing), canPause: Boolean(context.key && records.size),
          restarted: Boolean(draft && !restored) };

        if (records.size > previousSize || height > previousHeight + 3 || top > previousTop + 1) {
          advanceAt = now;
          retries = 0;
        }
        previousSize = records.size;
        previousHeight = height;
        previousTop = Math.max(previousTop, top);
        if (now - advanceAt >= stalledLoadTime) {
          watcher.disconnect();
          return await verifyList(context, scroller, job, head, detail);
        }

        if (!bottom) {
          bottomSince = null;
          scroller.scrollTop += Math.max(45, Math.floor(clientHeight * 0.65));
          await pause(settleAfterScroll);
          continue;
        }
        bottomSince ??= now;
        if (loading) lastBusy = now;
        else {
          const waited = now - Math.max(bottomSince, advanceAt);
          if (!missing && now - Math.max(bottomSince, lastBusy, metadataAt) >= (context.expected === null ? unknownEndTime : endQuietTime)) {
            watcher.disconnect();
            return await verifyList(context, scroller, job, head, detail);
          }
          if (missing && waited >= incompleteEndTime && now - lastBusy >= endQuietTime) {
            watcher.disconnect();
            return await verifyList(context, scroller, job, head, detail);
          }
          if (missing && waited >= retryAfter[retries] && now - lastBusy >= endQuietTime) {
            retries += 1;
            scroller.scrollTop = Math.max(0, top - Math.floor(clientHeight * 0.75));
            await pause(170);
            if (!job.cancelled && stillOpen(context)) scroller.scrollTop = scroller.scrollHeight;
          }
        }
        await pause(230);
      }
      if (!job.cancelled && job.pauseRequested) {
        const checkpoint = job.makeCheckpoint();
        return checkpoint ? { paused: checkpoint } : { error: 'list-changed' };
      }
      if (!job.cancelled && job.finishRequested && records.size) {
        watcher.disconnect();
        return await verifyList(context, scroller, job, head, detail);
      }
      return { error: job.cancelled ? 'cancelled' : 'list-changed' };
    } finally {
      watcher?.disconnect();
      context?.listData?.stop();
      if (scroller && current === job && stillOpen(context, true)) scrollerFor(context.panel).scrollTop = originalScroll;
    }
  }

  // A freshly opened list can be remounted as Maps recenters on its first
  // pin. Discard the old DOM and retry once only for the same verified list.
  async function readBatchList(job, title) {
    const first = activeList();
    if (first?.name !== title) return { error: 'list-changed' };
    const matches = () => {
      const list = activeList();
      return list?.name === title && list.key === first.key;
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await collect(job);
      if (result.error !== 'list-changed' || job.pauseRequested || job.finishRequested) return result;
      await pause(650);
      if (job.cancelled) return { error: 'cancelled' };
      if (!matches()) return result;
    }
    return { error: 'unstable-list' };
  }

  function start(id, draft, title) {
    if (current) current.cancelled = true;
    const job = { id, cancelled: false, finishRequested: false, progress: { found: 0, expected: null, waiting: false, stage: 'loading' }, result: null };
    current = job;
    if (observer) watchPanel();
    void (title ? readBatchList(job, title) : collect(job, draft))
      .catch(() => ({ error: 'list-not-readable' }))
      .then(result => {
        job.result = result;
        if (observer) watchPanel();
      });
  }

  function status(id, includeCheckpoint) {
    if (current?.id !== id) return { result: { error: 'list-changed' } };
    if (current.result) return { result: current.result };
    return { progress: current.progress, checkpoint: includeCheckpoint ? current.makeCheckpoint?.() : null };
  }

  function cancel(id) {
    if (current?.id === id) current.cancelled = true;
  }

  function finishEarly(id) {
    if (current?.id !== id || !current.progress.found || current.cancelled || current.result || current.pauseRequested) return false;
    current.finishRequested = true;
    return true;
  }

  function pauseReading(id) {
    if (current?.id !== id || !current.progress.canPause || current.cancelled || current.result || current.finishRequested) return false;
    current.pauseRequested = true;
    return true;
  }

  globalThis.placesVaultMaps = { version: 12, listName, watchPanel, savedLists, start, status, cancel, finishEarly, pauseReading };
})();
