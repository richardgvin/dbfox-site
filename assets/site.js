// Progressive enhancement only: every picture and caption reads without this file.
const preview = document.querySelector('.image-preview');
const stage = preview.querySelector('.image-preview-content');
const title = preview.querySelector('.preview-title');
const steppers = [...preview.querySelectorAll('.preview-step')];
const zoom = preview.querySelector('.preview-zoom');
let group = [];
let shown = 0;

function setZoom(on) {
  zoom.setAttribute('aria-pressed', on);
  zoom.querySelector('span').textContent = on ? zoom.dataset.fit : zoom.dataset.zoom;
  stage.classList.toggle('is-zoomed', on);
  stage.scrollTo(0, 0);
  // A zoomed picture scrolls, so the keyboard needs a way into the scroll area.
  if (on) stage.tabIndex = 0;
  else stage.removeAttribute('tabindex');
}

function show(position) {
  shown = (position + group.length) % group.length;
  const link = group[shown];
  const inline = link.querySelector('img');
  // A new element, not a clone: a clone keeps the pixel density chosen from srcset.
  const image = new Image();
  image.alt = inline.alt;
  // The page already holds this picture; it stands in until the full capture has loaded.
  image.src = inline.currentSrc;
  const full = new Image();
  full.src = link.href;
  full.decode().then(() => { if (image.isConnected) image.src = link.href; }, () => {});
  // Attributes carry the capture's size at 1x; the linked file is twice that.
  const width = inline.getAttribute('width');
  stage.style.setProperty('--actual-width', `${width * 2}px`);
  image.width = width * 2;
  image.height = inline.getAttribute('height') * 2;
  image.addEventListener('click', () => setZoom(!stage.classList.contains('is-zoomed')));
  stage.replaceChildren(image);
  setZoom(false);
  const frame = link.closest('.flow-frame');
  // Keeps the page on the step being read, so closing returns to a visible link.
  frame?.dispatchEvent(new Event('flow:show'));
  title.textContent = frame ? `${shown + 1} / ${group.length} · ${frame.dataset.step}` : '';
  for (const stepper of steppers) stepper.hidden = group.length < 2;
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('.shot a');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
    || typeof preview.showModal !== 'function') return;
  event.preventDefault();
  const flow = link.closest('.flow');
  group = flow ? [...flow.querySelectorAll('.shot a')] : [link];
  show(group.indexOf(link));
  preview.showModal();
});

steppers[0].addEventListener('click', () => show(shown - 1));
steppers[1].addEventListener('click', () => show(shown + 1));
zoom.addEventListener('click', () => setZoom(!stage.classList.contains('is-zoomed')));
preview.addEventListener('keydown', (event) => {
  // Arrow keys scroll a zoomed picture; otherwise they step through the flow.
  if (group.length < 2 || stage.classList.contains('is-zoomed')) return;
  if (event.key === 'ArrowLeft') show(shown - 1);
  if (event.key === 'ArrowRight') show(shown + 1);
});
preview.addEventListener('click', (event) => {
  if (event.target !== preview) return;
  const bounds = preview.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right
    || event.clientY < bounds.top || event.clientY > bounds.bottom) preview.close();
});
preview.addEventListener('close', () => {
  stage.replaceChildren();
  group[shown]?.focus({ preventScroll: true });
});

const stillMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const flow of document.querySelectorAll('.flow')) {
  const frames = [...flow.querySelectorAll('.flow-frame')];
  const bar = document.createElement('div');
  const steps = document.createElement('div');
  const toggle = document.createElement('button');
  let current = 0;

  function select(position) {
    current = position;
    frames.forEach((frame, index) => {
      frame.classList.toggle('is-current', index === current);
      tabs[index].setAttribute('aria-selected', index === current);
      tabs[index].tabIndex = index === current ? 0 : -1;
    });
  }
  function setAuto(on) {
    flow.classList.toggle('flow-auto', on);
    toggle.dataset.state = on ? 'playing' : 'paused';
    toggle.setAttribute('aria-label', on ? flow.dataset.pause : flow.dataset.play);
  }

  const tabs = frames.map((frame, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'flow-step';
    tab.id = `${frame.id}-step`;
    tab.textContent = frame.dataset.step;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', frame.id);
    frame.setAttribute('role', 'tabpanel');
    frame.setAttribute('aria-labelledby', tab.id);
    // Choosing a step is taking over: the walkthrough stops advancing by itself.
    tab.addEventListener('click', () => { setAuto(false); select(index); });
    frame.addEventListener('flow:show', () => { setAuto(false); select(index); });
    return tab;
  });
  steps.className = 'flow-steps';
  steps.setAttribute('role', 'tablist');
  steps.setAttribute('aria-label', flow.dataset.label);
  steps.append(...tabs);
  steps.addEventListener('keydown', (event) => {
    const target = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: frames.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setAuto(false);
    select((target + frames.length) % frames.length);
    tabs[current].focus();
  });
  // The progress line under the current step is the timer; see site.css.
  // One pass is enough to show the sequence; after it the reader is in charge.
  steps.addEventListener('animationend', () => {
    if (current === frames.length - 1) setAuto(false);
    select((current + 1) % frames.length);
  });
  toggle.type = 'button';
  toggle.className = 'tool-button flow-toggle';
  toggle.addEventListener('click', () => setAuto(!flow.classList.contains('flow-auto')));
  bar.className = 'flow-bar';
  const controls = document.createElement('div');
  controls.className = 'flow-controls';
  controls.append(steps);
  if (!stillMotion) controls.append(toggle);
  bar.append(controls);
  flow.prepend(bar);
  flow.classList.add('flow-ready');
  const controlsSize = controls.getBoundingClientRect();
  // Reserve only the scaled height so the caption stays against the controls.
  new ResizeObserver(([entry]) => {
    const scale = Math.min(1, entry.contentRect.width / controlsSize.width);
    bar.style.setProperty('--flow-scale', String(scale));
    bar.style.setProperty('--flow-controls-height', `${controlsSize.height * scale}px`);
  }).observe(flow);
  select(0);
  setAuto(!stillMotion);
  new IntersectionObserver(([entry]) => flow.classList.toggle('is-visible', entry.isIntersecting), { threshold: 0.4 }).observe(flow);
}

const dbTools = document.querySelector('.db-tools');
if (dbTools) {
  const capabilityTable = document.getElementById('db-capability-table');
  const rows = [...document.querySelectorAll('#databases tbody tr[data-engine]')];
  const searchInput = document.getElementById('db-search');
  const filterButtons = [...dbTools.querySelectorAll('[data-filter]')];
  const emptyState = document.getElementById('db-empty');
  const matrixPanel = document.getElementById('db-migration-matrix');
  const matrixLegend = matrixPanel?.querySelector('.matrix-legend');
  const matrixScroll = matrixPanel?.querySelector('.matrix-scroll');

  const engines = rows.map((row) => {
    const header = row.querySelector('th');
    const icon = header?.querySelector('img.db-icon');
    return {
      id: row.dataset.engine,
      caps: new Set((row.dataset.caps || '').split(/\s+/).filter(Boolean)),
      verifiedTargets: new Set((row.dataset.migrateVerified || '').split(/\s+/).filter(Boolean)),
      name: header?.textContent.trim() || '',
      iconSrc: icon?.getAttribute('src') || '',
      row,
    };
  });

  function formatTemplate(template, values) {
    return (template || '').replace(/%\{([a-z]+)\}/g, (_, key) => values[key] ?? '');
  }

  function makeIcon(src, size) {
    const image = document.createElement('img');
    image.className = 'db-icon';
    image.src = src;
    image.width = size;
    image.height = size;
    image.alt = '';
    return image;
  }

  function positionTip(bubble, anchor) {
    bubble.hidden = false;
    const rect = anchor.getBoundingClientRect();
    const size = bubble.getBoundingClientRect();
    const gap = 8;
    const pad = 12;
    let top = rect.top - size.height - gap;
    if (top < pad) top = rect.bottom + gap;
    let left = rect.left + (rect.width - size.width) / 2;
    left = Math.max(pad, Math.min(window.innerWidth - size.width - pad, left));
    bubble.style.top = `${Math.round(top)}px`;
    bubble.style.left = `${Math.round(left)}px`;
  }

  let matrixRows = [];
  if (matrixPanel && matrixScroll) {
    const sqlEngines = engines.filter((engine) => !engine.caps.has('native'));
    const matrixEngines = [
      ...sqlEngines.filter((engine) => engine.caps.has('migrate')),
      ...sqlEngines.filter((engine) => !engine.caps.has('migrate')),
    ];
    const supportedCount = matrixEngines.filter((engine) => engine.caps.has('migrate')).length;
    const lastSupportedCol = supportedCount > 0 && supportedCount < matrixEngines.length ? supportedCount - 1 : -1;

    const table = document.createElement('table');
    table.className = 'migration-matrix';
    const caption = document.createElement('caption');
    caption.className = 'visually-hidden';
    caption.textContent = matrixPanel.dataset.caption || '';
    table.append(caption);

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.scope = 'col';
    corner.className = 'matrix-corner';
    corner.textContent = matrixPanel.dataset.axis || '';
    headRow.append(corner);

    const colHeaders = [];
    const colCells = matrixEngines.map(() => []);
    matrixEngines.forEach((target, colIndex) => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.className = 'matrix-col-head';
      if (!target.caps.has('migrate')) th.classList.add('is-unsupported-engine');
      if (colIndex === lastSupportedCol) th.classList.add('is-group-end');
      th.dataset.col = String(colIndex);
      const inner = document.createElement('span');
      inner.className = 'matrix-col-inner';
      if (target.iconSrc) inner.append(makeIcon(target.iconSrc, 18));
      const label = document.createElement('span');
      label.textContent = target.name;
      inner.append(label);
      th.append(inner);
      headRow.append(th);
      colHeaders.push(th);
    });
    thead.append(headRow);
    table.append(thead);

    const tbody = document.createElement('tbody');
    matrixRows = matrixEngines.map((source) => {
      const tr = document.createElement('tr');
      tr.dataset.matrixSource = source.id;
      if (!source.caps.has('migrate')) tr.classList.add('is-unsupported-engine');

      const th = document.createElement('th');
      th.scope = 'row';
      th.className = 'matrix-row-head';
      if (source.iconSrc) th.append(makeIcon(source.iconSrc, 16));
      th.append(document.createTextNode(source.name));
      tr.append(th);

      matrixEngines.forEach((target, colIndex) => {
        const verified = source.verifiedTargets.has(target.id);
        // Only the original SQL routes involving Redshift await live verification.
        const implemented = verified || (source.caps.has('migrate') && target.caps.has('migrate')
          && [source.id, target.id].includes('redshift')
          && ![source.id, target.id].some(id => id === 'oracle' || id === 'db2'));
        const same = source.id === target.id;
        const state = verified ? 'yes' : (implemented ? 'beta' : 'no');
        const template = verified
          ? (same ? matrixPanel.dataset.pairSame : matrixPanel.dataset.pairYes)
          : (implemented
            ? (same ? matrixPanel.dataset.pairImplSame : matrixPanel.dataset.pairImpl)
            : matrixPanel.dataset.pairNo);
        const pairText = formatTemplate(template, { source: source.name, target: target.name });
        const td = document.createElement('td');
        td.className = `matrix-cell is-${state}`;
        if (same) td.classList.add('is-same');
        if (colIndex === lastSupportedCol) td.classList.add('is-group-end');
        td.dataset.col = String(colIndex);
        td.dataset.tip = pairText;
        const mark = document.createElement('span');
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', pairText);
        mark.textContent = verified ? '✓' : (implemented ? '○' : '✕');
        td.append(mark);
        tr.append(td);
        colCells[colIndex].push(td);
      });

      tbody.append(tr);
      return { engine: source, row: tr };
    });
    table.append(tbody);

    const cellTip = document.createElement('div');
    cellTip.className = 'tip-bubble matrix-cell-tip';
    cellTip.setAttribute('aria-hidden', 'true');
    cellTip.hidden = true;
    document.body.append(cellTip);

    let hoveredRow = null;
    let hoveredCol = -1;
    let hoveredCell = null;
    function clearHover() {
      hoveredRow?.classList.remove('is-row-hover');
      hoveredCell?.classList.remove('is-cell-hover');
      if (hoveredCol >= 0) {
        colHeaders[hoveredCol]?.classList.remove('is-col-hover');
        for (const cell of colCells[hoveredCol]) cell.classList.remove('is-col-hover');
      }
      hoveredRow = null;
      hoveredCol = -1;
      hoveredCell = null;
      cellTip.hidden = true;
    }
    table.addEventListener('mouseover', (event) => {
      const cell = event.target.closest('td.matrix-cell');
      if (!cell) {
        clearHover();
        return;
      }
      if (cell === hoveredCell) return;
      clearHover();
      hoveredCell = cell;
      hoveredRow = cell.parentElement;
      hoveredCol = Number(cell.dataset.col);
      hoveredCell.classList.add('is-cell-hover');
      hoveredRow?.classList.add('is-row-hover');
      if (hoveredCol >= 0) {
        colHeaders[hoveredCol]?.classList.add('is-col-hover');
        for (const item of colCells[hoveredCol]) item.classList.add('is-col-hover');
      }
      if (cell.dataset.tip) {
        cellTip.textContent = cell.dataset.tip;
        positionTip(cellTip, cell);
      }
    });
    table.addEventListener('mouseleave', clearHover);
    window.addEventListener('scroll', clearHover, { passive: true });
    matrixScroll.replaceChildren(table);
  }

  let openTip = null;
  let tipCloseTimer = 0;
  function closeTip(tip = openTip) {
    if (!tip) return;
    clearTimeout(tipCloseTimer);
    tip.pinned = false;
    tip.bubble.hidden = true;
    tip.trigger.setAttribute('aria-expanded', 'false');
    if (openTip === tip) openTip = null;
  }
  function showTip(tip, pin = false) {
    clearTimeout(tipCloseTimer);
    if (openTip && openTip !== tip) closeTip(openTip);
    openTip = tip;
    if (pin) tip.pinned = true;
    tip.trigger.setAttribute('aria-expanded', 'true');
    positionTip(tip.bubble, tip.trigger);
  }
  function scheduleCloseTip(tip) {
    if (tip.pinned) return;
    clearTimeout(tipCloseTimer);
    tipCloseTimer = setTimeout(() => {
      if (openTip === tip && !tip.pinned && !tip.host.matches(':hover') && !tip.bubble.matches(':hover') && !tip.wrap.contains(document.activeElement)) {
        closeTip(tip);
      }
    }, 140);
  }

  for (const wrap of document.querySelectorAll('#databases .tip')) {
    const trigger = wrap.querySelector('.tip-trigger');
    const bubble = wrap.querySelector('.tip-bubble');
    const host = wrap.closest('th, td') || wrap;
    if (!trigger || !bubble) continue;
    const tip = { wrap, trigger, bubble, host, pinned: false };
    host.addEventListener('mouseenter', () => showTip(tip));
    host.addEventListener('mouseleave', () => scheduleCloseTip(tip));
    bubble.addEventListener('mouseenter', () => clearTimeout(tipCloseTimer));
    bubble.addEventListener('mouseleave', () => scheduleCloseTip(tip));
    wrap.addEventListener('focusin', () => showTip(tip));
    wrap.addEventListener('focusout', () => {
      setTimeout(() => {
        if (!wrap.contains(document.activeElement)) closeTip(tip);
      }, 0);
    });
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      if (openTip === tip && tip.pinned) closeTip(tip);
      else showTip(tip, true);
    });
  }
  document.addEventListener('click', (event) => {
    if (openTip && !openTip.wrap.contains(event.target)) closeTip(openTip);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && openTip) {
      const trigger = openTip.trigger;
      closeTip(openTip);
      trigger.focus();
    }
  });
  window.addEventListener('scroll', () => closeTip(), { passive: true });
  window.addEventListener('resize', () => { if (openTip) positionTip(openTip.bubble, openTip.trigger); });

  let activeFilter = 'all';
  function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    const isMigrateMatrix = activeFilter === 'migrate' && Boolean(matrixPanel);
    if (capabilityTable) capabilityTable.hidden = isMigrateMatrix;
    if (matrixPanel) matrixPanel.hidden = !isMigrateMatrix;

    let visibleCount = 0;
    if (isMigrateMatrix) {
      let lastVisibleSupported = null;
      let hasVisibleUnsupported = false;
      for (const entry of matrixRows) {
        const matchesQuery = !query || entry.engine.name.toLowerCase().includes(query) || entry.engine.id.includes(query);
        entry.row.hidden = !matchesQuery;
        entry.row.classList.remove('is-group-end');
        if (matchesQuery) {
          visibleCount += 1;
          if (entry.engine.caps.has('migrate')) lastVisibleSupported = entry.row;
          else hasVisibleUnsupported = true;
        }
      }
      if (lastVisibleSupported && hasVisibleUnsupported) {
        lastVisibleSupported.classList.add('is-group-end');
      }
      if (matrixScroll) matrixScroll.hidden = visibleCount === 0;
      if (matrixLegend) matrixLegend.hidden = visibleCount === 0;
    } else {
      for (const engine of engines) {
        const matchesFilter = activeFilter === 'all' || engine.caps.has(activeFilter);
        const matchesQuery = !query || engine.name.toLowerCase().includes(query) || engine.id.includes(query);
        const visible = matchesFilter && matchesQuery;
        engine.row.hidden = !visible;
        if (visible) visibleCount += 1;
      }
    }
    emptyState.hidden = visibleCount > 0;
  }

  dbTools.addEventListener('submit', (event) => event.preventDefault());
  searchInput.addEventListener('input', applyFilters);
  for (const button of filterButtons) {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.filter || 'all';
      for (const item of filterButtons) item.setAttribute('aria-pressed', String(item === button));
      applyFilters();
    });
  }
  applyFilters();
}
