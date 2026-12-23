import { api } from './api.js';
import { h, toast } from './dom.js';
import { buildPoliticalMap, effectivePaint } from './political-map.js';
import { boundaryHierarchy, currentBoundaryRecords, fileRegions } from './boundary-hierarchy.js';

const ns = 'http://www.w3.org/2000/svg';
const svgNode = (tag, attrs) => {
  const el = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};
const pathData = rings => rings.map(ring => 'M' + ring.map(p => p.join(',')).join(' ') + 'Z').join(' ');
const strokeData = points => 'M' + points.map(p => p.join(',')).join(' L');
let nextClipId = 0;
const option = (value, label) => h('option', { value }, label);

export function createTerritoryPainter(sc, inspector, redraw, countriesChanged) {
  let base, active = false, busy = false, picking = false, spaceHeld = false;
  let political, cachedKey, cancelStroke, disposed = false, queuedHistory;
  let selection, statePaths, stateKey;
  function paintBusy(value) { tools.parentElement?.toggleAttribute('data-paint-busy', value); }
  const keyboard = new AbortController();
  const mode = h('select', { hidden: true, 'aria-label': 'Border tool', onchange: redraw },
    option('state-transfer', 'Transfer state'), option('province-transfer', 'Transfer province'), option('hand', 'Hand'),
    option('freehand', 'Paint freehand'), option('select', 'Selection'), option('state', 'Draw state'), option('province', 'Draw province'));
  const country = h('select');
  const region = h('select', { 'aria-label': 'State or province' });
  const name = h('input', { placeholder: 'Region name', maxlength: 100, 'aria-label': 'New region name' });
  const button = (label, fn) => h('button', { type: 'button', class: 'btn small', onclick: fn }, label);
  const search = h('input', { type: 'search', placeholder: 'Search city or district', 'aria-label': 'Search city or district', oninput: filterRegions });
  const ownerFilter = h('select', { 'aria-label': 'Filter by current owner', onchange: filterRegions });
  const reset = button('Reset borders', () => {
    if (confirm('Return transferred regions on this map to their original owners?')) commit({ kind: 'reset-transfers' });
  });
  const transfer = button('Transfer', () => {
    const record = visibleRegions().find(r => String(r.key) === region.value);
    if (record) commit({ kind: 'transfer', region: record.key });
  });
  const undo = button('Undo last edit', () => commit({ kind: 'undo' }));
  const redo = button('Redo last edit', () => commit({ kind: 'redo' }));
  undo.title = 'Undo (Ctrl+Z)'; redo.title = 'Redo (Ctrl+Y)';
  const file = h('input', { type: 'file', accept: '.json,.geojson', hidden: true, onchange: async () => {
    const target = base, version = target?.paintVersion || 0;
    try {
      const picked = file.files[0];
      if (!picked) return;
      const data = JSON.parse(await picked.text());
      if (base !== target || version !== (base?.paintVersion || 0)) throw new Error('The map changed. Choose the file again.');
      const regions = readBoundaries(data, sc.landMasks?.[base.fileName]);
      if (!regions.length) throw new Error('The file contains no regions on this map.');
      if (new Blob([JSON.stringify(regions)]).size > 1000000) throw new Error('Simplify the boundaries to fit the 1 MB import limit.');
      await commit({ kind: 'import', regions });
    } catch (e) { toast(e.message, 'error'); }
    finally { file.value = ''; }
  } });
  const load = button('Import boundaries', () => file.click());
  const help = h('small');
  const tools = h('fieldset', { class: 'territory-tools', hidden: true, 'aria-label': 'Map painting controls' },
    mode, search, ownerFilter, region, country, name, transfer, reset, undo, load, file, help);
  const readout = h('span', { class: 'territory-readout' });
  const toggle = button('Paint map', () => {
    active = !active;
    spaceHeld = false; picking = false; pick.setAttribute('aria-pressed', 'false');
    if (active) {
      if (inspector && !inspector.el.hidden) {
        selectCountry(inspector.picker.value);
        inspector.select(null);
      }
      if (paintingChoices.some(choice => choice.value === mode.value)) countryPanel.open = true;
    }
    redraw();
    if (active) tools.parentElement?.focus({ preventScroll: true });
  });
  const color = h('input', { type: 'color', value: '#538ca8', 'aria-label': 'Paint color' });
  const width = h('input', { type: 'range', min: 4, max: 100, value: 24, 'aria-label': 'Brush size' });
  const colorContext = document.createElement('canvas').getContext('2d');
  function countryColor(id) {
    colorContext.fillStyle = '#538ca8';
    colorContext.fillStyle = political?.countryColor(Number(id)) || `hsl(${Number(id) * 137.508 % 360} 45% 65%)`;
    return colorContext.fillStyle;
  }
  color.addEventListener('change', () => {
    if (country.value && color.value !== countryColor(country.value)) commit({ kind: 'recolor' });
  });
  const pick = button('Pick country', () => { picking = !picking; pick.setAttribute('aria-pressed', String(picking)); redraw(); });
  const create = button('New country', async () => {
    const name = prompt('Country name');
    if (!name?.trim() || busy) return;
    busy = tools.disabled = countryControls.disabled = toggle.disabled = true;
    paintBusy(true);
    try {
      const result = await api.save(sc.slug, 'countries', { name: name.trim() });
      sc.countries.push(result);
      country.append(option(result.id, result.name)); country.value = result.id;
      await countriesChanged?.();
    } catch (e) { toast(e.message, 'error'); }
    finally { busy = false; paintBusy(false); if (!disposed) redraw(); }
  });
  const selectMode = h('select', { 'aria-label': 'Selection type' },
    option('country', 'Select country'), option('state', 'Select state'), option('province', 'Select province'));
  const selectionStatus = h('small', { class: 'paint-selection-status', role: 'status' });
  const clearSelection = button('Deselect (Ctrl+D)', () => { selection = null; redraw(); });
  const selectIcon = svgNode('svg', { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'aria-hidden': 'true' });
  selectIcon.append(svgNode('rect', { x: 3, y: 3, width: 18, height: 18, 'stroke-dasharray': '3 2' }));
  function toolIcon(path) {
    const icon = svgNode('svg', { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    icon.append(svgNode('path', { d: path }));
    return icon;
  }
  let openGroup;
  function closeToolMenu(restoreFocus = false) {
    if (!openGroup) return;
    const group = openGroup;
    openGroup = null;
    group.menu.hidden = true;
    group.corner.setAttribute('aria-expanded', 'false');
    if (restoreFocus) group.main.focus({ preventScroll: true });
  }
  function activateTool(value) {
    closeToolMenu();
    mode.value = value;
    picking = false;
    if (paintingChoices.some(choice => choice.value === value)) countryPanel.open = true;
    redraw();
  }
  function toolGroup(label, choices, isActive, activate) {
    let current = choices[0];
    const main = button('', () => {
      if (!picking && isActive()) toggleMenu();
      else activate(current.value);
    });
    const menu = h('div', { class: 'paint-tool-options', role: 'group', 'aria-label': `${label} options`, hidden: true });
    const corner = h('button', { type: 'button', class: 'paint-tool-corner', title: `${label} options`, 'aria-label': `${label} options`, 'aria-expanded': 'false', onclick: toggleMenu });
    const el = h('div', { class: 'paint-tool-group' }, main, corner, menu);
    const group = { el, main, corner, menu, update };
    const items = choices.map(choice => {
      const item = button('', () => {
        current = choice;
        updateChoice();
        activate(choice.value);
        main.focus({ preventScroll: true });
      });
      item.append(choice.icon.cloneNode(true), choice.label);
      return item;
    });
    menu.append(...items);
    function updateChoice() {
      main.replaceChildren(current.icon.cloneNode(true));
      main.title = `${label}: ${current.label}`;
      main.setAttribute('aria-label', main.title);
      items.forEach((item, i) => item.setAttribute('aria-pressed', String(choices[i] === current)));
    }
    function update() { main.setAttribute('aria-pressed', String(!picking && isActive())); }
    function toggleMenu() {
      if (openGroup === group) { closeToolMenu(true); return; }
      closeToolMenu();
      openGroup = group;
      menu.hidden = false;
      corner.setAttribute('aria-expanded', 'true');
      items[choices.indexOf(current)].focus({ preventScroll: true });
    }
    updateChoice();
    return group;
  }
  const selectionGroup = toolGroup('Selection tool', [
    { value: 'country', label: 'Select country', icon: selectIcon },
    { value: 'state', label: 'Select state', icon: selectIcon },
    { value: 'province', label: 'Select province', icon: selectIcon }
  ], () => mode.value === 'select', value => { selectMode.value = value; activateTool('select'); });
  const paintingChoices = [
    { value: 'state-transfer', label: 'State painting', icon: toolIcon('M3 4h7l2 3h9v13H3z M10 4v7l-3 3v6 M12 7l4 5h5') },
    { value: 'province-transfer', label: 'Province painting', icon: toolIcon('M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18') },
    { value: 'freehand', label: 'Brush painting', icon: toolIcon('M14 4l6 6 M8 16L20 4l2 2-12 12 M9 17c-5-2-2 6-7 4 1 2 8 2 8-3') }
  ];
  const paintingGroup = toolGroup('Painting tool', paintingChoices, () => paintingChoices.some(choice => choice.value === mode.value), activateTool);
  const hand = button('', () => activateTool('hand'));
  hand.title = 'Hand';
  hand.setAttribute('aria-label', 'Hand');
  hand.append(toolIcon('M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 5-3 7-6 7h-2c-3 0-4-2-6-5l-3-4c-1-2 1-3 2-2l3 3'));
  const toolbar = h('div', { class: 'paint-toolbar', role: 'toolbar', 'aria-label': 'Painting tools' }, selectionGroup.el, paintingGroup.el, hand);
  const countryList = h('div', { class: 'map-country-list', 'aria-label': 'Scenario countries' });
  const countryTitle = h('span', {}, 'Countries');
  const paintTarget = h('span');
  const brushSize = h('label', {}, 'Brush size', width);
  const paintControls = h('div', { class: 'country-paint-controls' }, h('label', {}, paintTarget, color), create, pick, brushSize);
  const historyControls = h('div', { class: 'country-paint-controls' }, selectionStatus, clearSelection, undo, redo);
  const countryControls = h('fieldset', { class: 'map-country-controls' }, countryList, paintControls, historyControls);
  const countryPanel = h('details', { class: 'map-country-panel', open: true }, h('summary', {}, countryTitle), countryControls);
  let contextCountry, contextAnchor;
  const countryMenu = h('div', { class: 'map-country-context', role: 'menu', 'aria-label': 'Country actions', hidden: true },
    h('button', { type: 'button', role: 'menuitem', onclick: () => editCountry(false) }, 'Rename'),
    h('button', { type: 'button', role: 'menuitem', class: 'delete-country', onclick: () => editCountry(true) }, 'Delete'));
  function closeCountryMenu(restoreFocus = false) {
    countryMenu.hidden = true;
    if (restoreFocus) contextAnchor?.focus({ preventScroll: true });
    contextCountry = contextAnchor = null;
  }
  function openCountryMenu(e, id, anchor) {
    if (!active || busy) return;
    const c = sc.countries.find(c => c.id === id);
    if (!c) return;
    e.preventDefault(); e.stopPropagation();
    closeToolMenu();
    contextCountry = c; contextAnchor = anchor;
    const frame = tools.parentElement, bounds = frame.getBoundingClientRect();
    if (countryMenu.parentElement !== frame) frame.append(countryMenu);
    countryMenu.hidden = false;
    const position = anchor.getBoundingClientRect();
    const x = e.clientX || position.left, y = e.clientY || position.bottom;
    countryMenu.style.left = `${Math.max(0, Math.min(frame.clientWidth - countryMenu.offsetWidth, x - bounds.left))}px`;
    countryMenu.style.top = `${Math.max(0, Math.min(frame.clientHeight - countryMenu.offsetHeight, y - bounds.top))}px`;
    countryMenu.querySelector('button').focus({ preventScroll: true });
  }
  async function editCountry(deleting) {
    const c = contextCountry;
    closeCountryMenu();
    if (!c || busy) return;
    const oldName = c.name;
    const newName = deleting ? null : prompt('Country name', c.name)?.trim();
    if (deleting ? !confirm(`Delete ${c.name} from the scenario? Its territory will become white and unassigned. Its country records, including stock plans and directives, will also be deleted. This cannot be undone.`) : !newName || newName === c.name) return;
    busy = tools.disabled = countryControls.disabled = toggle.disabled = true;
    paintBusy(true);
    try {
      if (deleting) {
        await api.remove(sc.slug, 'countries', { id: c.id });
        const index = sc.countries.findIndex(item => item.id === c.id);
        if (index >= 0) sc.countries.splice(index, 1);
        if (String(c.id) === country.value) country.value = '';
        if (selection?.countryId === c.id) selection = null;
      } else {
        const result = await api.save(sc.slug, 'countries', { id: c.id, name: newName });
        Object.assign(c, result);
        if (selection?.countryId === c.id) selection.name = result.name;
      }
      const key = oldName.toLocaleLowerCase();
      if (!Object.hasOwn(sc.mapCountryAliases || {}, key)) sc.mapCountryAliases = { ...sc.mapCountryAliases, [key]: c.id };
      await countriesChanged?.();
    } catch (error) { toast(error.message, 'error'); }
    finally { busy = false; paintBusy(false); if (!disposed) redraw(); }
  }
  tools.replaceChildren(toolbar,
    h('details', { class: 'paint-advanced' }, h('summary', {}, 'Boundaries'), search, ownerFilter, region, transfer, reset, load, file, help));
  for (const control of [tools, countryPanel, countryMenu]) {
    for (const event of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'dblclick']) control.addEventListener(event, e => e.stopPropagation());
  }
  function selectCountry(id) {
    country.value = String(id);
    color.value = countryColor(id);
    if (active) filterRegions();
    updateCountryPanel();
  }
  function updateCountryPanel() {
    const painting = active && paintingChoices.some(choice => choice.value === mode.value);
    const scroll = countryList.scrollTop;
    const onMap = new Set(political?.shapes.map(shape => shape.id) || []);
    countryTitle.textContent = `${painting ? 'Paint countries' : 'Countries'} (${sc.countries.length})`;
    countryPanel.classList.toggle('painting', active);
    paintControls.hidden = !painting;
    historyControls.hidden = !active;
    brushSize.hidden = mode.value !== 'freehand';
    countryControls.disabled = busy;
    color.disabled = !country.value;
    pick.disabled = !sc.countries.length;
    const target = sc.countries.find(c => String(c.id) === country.value);
    paintTarget.textContent = target ? `Paint color · ${target.name}` : 'Paint color';
    color.value = countryColor(country.value);
    countryList.replaceChildren(...[...sc.countries].sort((a, b) => a.name.localeCompare(b.name)).map(c => {
      const children = [h('span', { class: 'map-country-swatch', style: { backgroundColor: countryColor(c.id) } }),
        h('span', { class: 'map-country-name', title: c.name }, c.name),
        !onMap.has(c.id) ? h('small', {}, 'No territory') : null];
      return active || inspector ? h('button', { type: 'button', class: 'map-country-row', 'data-country-id': c.id, 'aria-pressed': String(String(c.id) === country.value), 'aria-haspopup': active ? 'menu' : null,
        oncontextmenu: e => openCountryMenu(e, c.id, e.currentTarget),
        onkeydown: e => { if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) openCountryMenu(e, c.id, e.currentTarget); }, onclick: () => {
        selectCountry(c.id);
        if (active) countryList.querySelector(`[data-country-id="${c.id}"]`)?.focus({ preventScroll: true });
        else inspector?.select(c.id);
      } }, children) : h('div', { class: 'map-country-row' }, children);
    }));
    if (!sc.countries.length) countryList.append(h('small', { class: 'map-country-empty' }, 'No countries yet.'));
    countryList.scrollTop = scroll;
  }
  for (const event of ['pointerdown', 'focusin']) document.addEventListener(event, e => {
    if (openGroup && !openGroup.el.contains(e.target)) closeToolMenu();
    if (!countryMenu.hidden && !countryMenu.contains(e.target)) closeCountryMenu();
  }, { capture: true, signal: keyboard.signal });
  countryMenu.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCountryMenu(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [...countryMenu.querySelectorAll('button')];
      items[(items.indexOf(document.activeElement) + 1) % items.length].focus();
    }
  });
  toolbar.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openGroup) { e.stopPropagation(); e.preventDefault(); closeToolMenu(true); }
  });
  function rawRegions() {
    return currentBoundaryRecords(sc.boundarySets?.[base?.fileName], effectivePaint(base?.paint));
  }
  function visibleRegions() {
    const { provinces, states } = boundaryHierarchy(rawRegions());
    return [...states, ...provinces];
  }
  function setBase(next) {
    if (base?.id !== next?.id || base?.fileName !== next?.fileName) { active = false; spaceHeld = false; picking = false; political = null; cachedKey = null; selection = null; stateKey = null; }
    base = next;
    toggle.disabled = !base || busy;
    toggle.textContent = active ? 'Finish painting' : 'Paint map';
    toggle.setAttribute('aria-pressed', String(active));
    tools.hidden = !active;
    tools.disabled = busy;
    closeCountryMenu();
    if (!active || busy) closeToolMenu();
    selectionGroup.update();
    paintingGroup.update();
    selectionStatus.textContent = selection ? `Selected: ${selection.name}` : '';
    selectionStatus.hidden = clearSelection.hidden = !selection;
    pick.setAttribute('aria-pressed', String(picking));
    hand.setAttribute('aria-pressed', String(!picking && mode.value === 'hand'));
    tools.parentElement?.querySelector('.paint-brush-preview')?.remove();
    if (tools.parentElement) tools.parentElement.dataset.paintTool = active ? (spaceHeld ? 'hand' : picking ? 'pick' : mode.value) : '';
    readout.textContent = '';
    const cid = country.value, ownerId = ownerFilter.value;
    country.replaceChildren(option('', 'Choose a country'), ...sc.countries.map(c => option(c.id, c.name)));
    if (sc.countries.some(c => String(c.id) === cid)) country.value = cid;
    if (!base) updateCountryPanel();
    if (!active) return;
    ownerFilter.replaceChildren(option('', 'All owners'), ...sc.countries.map(c => option(c.id, c.name)));
    ownerFilter.value = ownerId;
    const assigning = mode.value.endsWith('-transfer');
    region.hidden = transfer.hidden = search.hidden = ownerFilter.hidden = !assigning;
    filterRegions();
    const candidates = region.options;
    reset.disabled = !effectivePaint(base.paint).some(p => p.kind === 'transfer');
    name.hidden = assigning || mode.value === 'freehand';
    undo.disabled = !base.paint?.length;
    redo.disabled = !base.paintRedo?.length;
    help.textContent = assigning ? (candidates.length ? 'Choose a country, then click a region or use Transfer.' : 'Import province boundaries with their state names.')
      : mode.value === 'select' ? 'Choose the selection type and click the map.' : mode.value === 'freehand' ? 'Drag the brush to paint territory.' : 'Drag around the area and release to close the border and save.';
  }
  function filterRegions() {
    if (!mode.value.endsWith('-transfer')) return;
    const previous = region.value, term = search.value.trim().toLowerCase();
    const choices = visibleRegions().filter(r => mode.value === r.kind + '-transfer').map(r => ({
      region: r, owners: political?.ownersOf(r) || []
    })).filter(({region:r, owners}) => r.name.toLowerCase().includes(term) && (!ownerFilter.value || owners.some(owner => String(owner.id) === ownerFilter.value)));
    choices.sort((a,b) => a.region.name.localeCompare(b.region.name));
    region.replaceChildren(...choices.map(({region:r,owners}) => option(r.key, r.name + ' - ' + (owners.map(owner => owner.name).join(', ') || 'Unassigned'))));
    if (choices.some(x => String(x.region.key) === previous)) region.value = previous;
    transfer.disabled = !choices.length || !country.value;
    help.textContent = choices.length ? 'Choose a country, then click a region or use Transfer.' : 'No matching regions. Import province boundaries with their state names.';
  }
  async function commit(command) {
    if (!base) return;
    if (busy) {
      if (['undo', 'redo'].includes(command.kind)) queuedHistory = { command, id: base.id, fileName: base.fileName };
      return;
    }
    if (!country.value && !['import','undo','redo','reset-transfers'].includes(command.kind)) return toast('Choose a country first.', 'error');
    const layer = base, version = layer.paintVersion || 0;
    busy = tools.disabled = countryControls.disabled = toggle.disabled = true;
    paintBusy(true);
    try {
      const result = await api.paintTerritory(sc.slug, layer.id, { ...command, color: color.value, countryId: Number(country.value), fileName: layer.fileName, version });
      const current = sc.mapLayers.find(l => l.id === layer.id);
      if (current && (current.paintVersion || 0) === version) {
        current.paint = result.paint;
        current.paintRedo = result.redo;
        current.paintVersion = result.version;
      }
    } catch (e) { toast(e.message, 'error'); }
    finally {
      busy = false; paintBusy(false);
      if (!disposed) {
        redraw();
        const queued = queuedHistory; queuedHistory = null;
        if (queued && base?.id === queued.id && base.fileName === queued.fileName) commit(queued.command);
      }
    }
  }
  function setSpace(held) {
    spaceHeld = held;
    if (held) cancelStroke?.();
    const frame = tools.parentElement;
    if (frame) {
      frame.dataset.paintTool = active ? (held ? 'hand' : picking ? 'pick' : mode.value) : '';
      const circle = frame.querySelector('.paint-brush-preview');
      if (circle) circle.hidden = true;
    }
  }
  function editable(target) {
    return target instanceof Element && !!target.closest('input:not([type="range"]):not([type="color"]), textarea, [contenteditable="true"], [role="dialog"]');
  }
  document.addEventListener('keydown', e => {
    if (!base || !tools.isConnected) return;
    if (active && (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      if (selection) { cancelStroke?.(); selection = null; redraw(); }
      return;
    }
    if (editable(e.target)) return;
    if (!active && !tools.parentElement?.contains(document.activeElement)) return;
    if (active && e.code === 'Space' && !e.ctrlKey && !e.altKey && !e.metaKey && !tools.contains(e.target) && !countryPanel.contains(e.target)) {
      e.preventDefault(); setSpace(true);
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      if (!e.repeat) {
        const redoing = e.key.toLowerCase() === 'y' || e.shiftKey;
        if (busy || (redoing ? base.paintRedo?.length : base.paint?.length)) commit({ kind: redoing ? 'redo' : 'undo' });
      }
    }
  }, { signal: keyboard.signal });
  document.addEventListener('keyup', e => { if (e.code === 'Space') setSpace(false); }, { signal: keyboard.signal });
  window.addEventListener('blur', () => setSpace(false), { signal: keyboard.signal });

  function render(stage, visible, namesVisible) {
    cancelStroke = null;
    if (!base) return;
    const raw = rawRegions(), { provinces, states } = boundaryHierarchy(raw), edits = effectivePaint(base.paint);
    const byKey = new Map(raw.map(r => [r.key, r]));
    for (const r of fileRegions(sc.boundarySets?.[base.fileName], 0)) byKey.set(r.key, r);
    for (const edit of edits.filter(p => p.kind === 'import')) {
      for (const r of fileRegions(edit.regions, edit.id)) byKey.set(r.key, r);
    }
    const key = JSON.stringify([base.id, base.fileName, base.paintVersion || 0, sc.countries.map(c => [c.id, c.name]), sc.mapCountryAliases]);
    if (cachedKey !== key) {
      political = buildPoliticalMap(sc, base, byKey);
      cachedKey = key;
    }
    updateCountryPanel();
    if (active) filterRegions();
    if (active && (mode.value === 'state-transfer' || (mode.value === 'select' && selectMode.value === 'state'))) {
      const geometryKey = JSON.stringify([raw.map(r => [r.key, r.state, r.name]), edits.filter(p => ['import', 'state', 'province'].includes(p.kind))]);
      if (stateKey !== geometryKey) {
        statePaths = new Map(buildPoliticalMap(sc, base, byKey, states).shapes.map(shape => [states[shape.id - 1].key, shape.d]));
        stateKey = geometryKey;
      }
    }
    const svg = svgNode('svg', { viewBox: '0 0 10000 10000', preserveAspectRatio: 'none', class: 'painted-territory' });
    const fills = svg.cloneNode(false);
    fills.classList.add('political-fills');
    fills.style.zIndex = '3';
    fills.style.pointerEvents = 'none';
    const territory = sc.mapLayers.find(l => l.year === base.year && l.type === 'Territory');
    fills.style.opacity = String(base.territoryOpacity ?? territory?.opacity ?? 1);
    if (visible || active) {
      const unassigned = fills.cloneNode(false);
      unassigned.style.opacity = '1';
      for (const shape of political.shapes) {
        (shape.unassigned ? unassigned : fills).append(svgNode('path', { d: shape.d, fill: shape.color, 'fill-rule': 'evenodd', stroke: '#40403f', 'stroke-width': '.65', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
      }
      if (unassigned.childElementCount) stage.append(unassigned);
      stage.append(fills);
    }
    if (namesVisible) {
      const labels = h('div', { class: 'political-names' });
      for (const shape of political.shapes) {
        if (shape.unassigned || !shape.name) continue;
        const size = Math.min(1.1, Math.max(.65, shape.radius / Math.max(2, shape.name.length / 3)));
        labels.append(h('span', { style: { left: shape.x + '%', top: shape.y + '%', fontSize: size + 'cqw' } }, shape.name));
      }
      stage.append(labels);
    }
    const land = sc.landMasks?.[base.fileName];
    let landShape, landClip;
    if (land) {
      const id = `paint-land-${++nextClipId}`;
      landShape = svgNode('path', { d: land.path, 'fill-rule': 'evenodd', 'clip-rule': 'evenodd', transform: `scale(${10000 / land.width} ${10000 / land.height})` });
      const clip = svgNode('clipPath', { id, clipPathUnits: 'userSpaceOnUse' });
      clip.append(landShape);
      const defs = svgNode('defs', {});
      defs.append(clip); fills.append(defs);
      landClip = `url(#${id})`;
    }
    let selectionClip;
    if (selection) {
      const id = `paint-selection-${++nextClipId}`;
      const clip = svgNode('clipPath', { id, clipPathUnits: 'userSpaceOnUse' });
      clip.append(svgNode('path', { d: selection.d, 'clip-rule': 'evenodd' }));
      const defs = svgNode('defs', {});
      defs.append(clip); fills.append(defs);
      selectionClip = `url(#${id})`;
    }
    function brushPath(points, strokeColor, brushWidth) {
      const path = svgNode('path', { d: strokeData(points), fill: 'none', stroke: strokeColor, 'stroke-width': brushWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      if (landClip) path.setAttribute('clip-path', landClip);
      if (selectionClip) {
        const group = svgNode('g', { 'clip-path': selectionClip });
        group.append(path); fills.append(group);
      } else fills.append(path);
      return path;
    }
    function add(rings, attrs) {
      const p = svgNode('path', { d: pathData(rings), 'fill-rule': 'evenodd', 'vector-effect': 'non-scaling-stroke', ...attrs });
      svg.append(p);
      return p;
    }
    svg.style.pointerEvents = active ? 'auto' : 'none';
    if (visible && !active) {
      svg.classList.add('territory-regions');
      for (const shape of political.shapes) {
        if (!shape.id) continue;
        const path = svgNode('path', { d: shape.d, 'data-region-country': shape.id, 'fill-rule': 'evenodd' });
        const title = svgNode('title', {}); title.textContent = shape.name;
        path.append(title); svg.append(path);
      }
    }
    const areaNodes = new Map();
    if (active) {
      const showStates = mode.value === 'state-transfer' || (mode.value === 'select' && selectMode.value === 'state');
      const showProvinces = mode.value === 'province-transfer' || (mode.value === 'select' && selectMode.value === 'province');
      for (const r of showStates ? states : provinces) {
        const d = showStates ? statePaths?.get(r.key) : r.rings?.length && pathData(r.rings);
        if (!d) continue;
        const path = svgNode('path', { d, fill: 'transparent', 'fill-rule': 'evenodd', 'vector-effect': 'non-scaling-stroke',
          stroke: showStates || showProvinces ? '#405260' : 'none', 'stroke-width': showStates ? 1.05 : .65,
          'stroke-opacity': .85, 'pointer-events': 'fill', 'data-boundary': r.key, 'data-boundary-kind': r.kind });
        svg.append(path); areaNodes.set(path, { ...r, d });
      }
      if (selection) svg.append(svgNode('path', { d: selection.d, fill: 'none', stroke: '#171717', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }),
        svgNode('path', { d: selection.d, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    }
    stage.append(svg);
    function inspect(e) {
      const regions = document.elementsFromPoint(e.clientX, e.clientY).map(el => areaNodes.get(el)).filter(Boolean);
      const owner = political.ownerAt(...coord(e));
      readout.textContent = [...new Set([...regions.map(r => r.name), owner?.name].filter(Boolean))].join(' Â· ');
      return regions;
    }
    if (!active) return;
    svg.addEventListener('pointermove', e => { if (!e.buttons) inspect(e); });
    svg.addEventListener('pointerleave', () => { readout.textContent = ''; });
    const frame = stage.parentElement;
    const circle = h('div', { class: 'paint-brush-preview', hidden: true, 'aria-hidden': 'true' });
    frame.append(circle);
    function moveCircle(e) {
      circle.hidden = spaceHeld || mode.value !== 'freehand' || picking || e.pointerType === 'touch' || !onLand(coord(e));
      const rect = frame.getBoundingClientRect();
      const mapRect = svg.getBoundingClientRect();
      Object.assign(circle.style, { left: `${e.clientX - rect.left}px`, top: `${e.clientY - rect.top}px`, width: `${width.value}px`, height: `${Number(width.value) * mapRect.height / mapRect.width}px` });
    }
    svg.addEventListener('pointermove', moveCircle);
    svg.addEventListener('pointerenter', moveCircle);
    svg.addEventListener('pointerleave', () => { circle.hidden = true; });
    let stroke, pointer, preview, lastX, lastY, brushWidth;
    const coord = e => {
      const rect = svg.getBoundingClientRect();
      return [[e.clientX - rect.left, rect.width], [e.clientY - rect.top, rect.height]]
        .map(([v, size]) => Math.min(10000, Math.max(0, Math.round(v * 10000 / size))));
    };
    const onLand = ([x, y]) => !landShape || landShape.isPointInFill(new DOMPoint(x * land.width / 10000, y * land.height / 10000));
    svg.addEventListener('contextmenu', e => {
      const id = political.ownerAt(...coord(e))?.id;
      if (id) openCountryMenu(e, id, frame);
    });
    svg.addEventListener('pointerdown', e => {
      if (spaceHeld || (mode.value === 'hand' && !picking)) return;
      e.stopPropagation();
      if (busy || !e.isPrimary || e.button !== 0) return;
      frame.focus({ preventScroll: true });
      if (picking) {
        inspect(e);
        const owner = political.ownerAt(...coord(e));
        const id = owner?.id;
        if (id) { selectCountry(id); picking = false; pick.setAttribute('aria-pressed', 'false'); redraw(); }
        return;
      }
      if (mode.value === 'select') {
        const regions = inspect(e);
        const owner = political.ownerAt(...coord(e));
        const item = selectMode.value === 'country' ? political.shapes.find(shape => owner && (owner.id ? shape.id === owner.id : shape.name === owner.name))
          : regions.find(r => r.kind === selectMode.value);
        if (selectMode.value === 'country' && owner?.id) selectCountry(owner.id);
        if (item) { selection = { name: item.name, d: item.d, ...(selectMode.value === 'country' ? { countryId: item.id } : {}) }; redraw(); }
        return;
      }
      if (mode.value.endsWith('-transfer')) {
        const r = inspect(e).find(r => mode.value === r.kind + '-transfer');
        if (r) { region.value = r.key; commit({ kind: 'transfer', region: r.key }); }
        return;
      }
      if (!country.value) return toast('Choose a country first.', 'error');
      if (!name.hidden && !name.value.trim()) return toast('Enter a name for the region.', 'error');
      if (mode.value === 'freehand' && !onLand(coord(e))) return;
      brushWidth = Number(width.value) * 10000 / svg.getBoundingClientRect().width;
      stroke = [coord(e)]; paintBusy(true); pointer = e.pointerId; lastX = e.clientX; lastY = e.clientY;
      svg.setPointerCapture(pointer);
      preview = mode.value === 'freehand' ? brushPath([stroke[0], stroke[0]], color.value, brushWidth)
        : add([stroke], { fill: 'none', stroke: color.value, 'stroke-width': 1.5, 'pointer-events': 'none' });
    });
    svg.addEventListener('pointermove', e => {
      if (!stroke || pointer !== e.pointerId || Math.hypot(e.clientX-lastX, e.clientY-lastY) < 3) return;
      if (stroke.length >= 4095) stroke = stroke.filter((_, i) => !(i % 2));
      stroke.push(coord(e)); lastX = e.clientX; lastY = e.clientY;
      preview.setAttribute('d', strokeData(stroke));
    });
    svg.addEventListener('pointerup', e => {
      if (!stroke || pointer !== e.pointerId) return;
      const points = [...stroke, coord(e)]; stroke = null;
      while (points.length < 3) points.push(points[0]);
      preview.setAttribute('d', strokeData(points));
      preview = null;
      commit({ kind: mode.value, width: brushWidth, points, name: name.value, ...(mode.value === 'freehand' && selection ? { clip: selection.d } : {}) });
    });
    cancelStroke = () => { stroke = null; if (!busy) paintBusy(false); preview?.remove(); preview = null; if (pointer !== undefined && svg.hasPointerCapture(pointer)) svg.releasePointerCapture(pointer); };
    svg.addEventListener('pointercancel', cancelStroke);
    svg.addEventListener('lostpointercapture', cancelStroke);
  }
  return { countryColor, toggle, tools, countryPanel, selectCountry, readout, setBase, render, visibleRegions, get shapes() { return political?.shapes || []; }, ownerAt(x, y) { return political?.ownerAt(x * 100, y * 100); }, get active() { return active; }, dispose() { disposed = true; keyboard.abort(); countryMenu.remove(); } };
}

function readBoundaries(data, land) {
  if (data.format === 'crisis-hub-boundaries-v1' && Array.isArray(data.regions)) return data.regions;
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Choose a map boundary JSON file or a GeoJSON FeatureCollection.');
  if (!land) throw new Error('This custom raster needs map-aligned boundary JSON. Use coordinates from 0 to 10000 on each axis.');
  // Fit from geographic coordinates into the existing 4200 x 3580 Middle East raster.
  function project([lon, lat]) {
    if (land.projection) {
      const { west, east, north, south } = land.projection;
      return [Math.round((lon - west) / (east - west) * 10000), Math.round((north - lat) / (north - south) * 10000)];
    }
    const x = lon - 35, y = lat - 30;
    return [Math.round((1300.662 + 99.8216*x + .1828*y + .01446*x*x + .01945*y*y - .01354*x*y) / 4200 * 10000),
      Math.round((1499.756 - .0921*x - 115.158*y + .00770*x*x + .02724*y*y - .01514*x*y) / 3580 * 10000)];
  }
  // Clip geographic files to the raster so a larger regional or world dataset can be imported.
  function clipRing(ring) {
    let points = ring.map(project);
    for (const [axis, edge, sign] of [[0,0,1],[0,10000,-1],[1,0,1],[1,10000,-1]]) {
      const clipped = [];
      let prev = points.at(-1);
      for (const next of points) {
        const inside = (next[axis] - edge) * sign >= 0;
        if (inside !== ((prev[axis] - edge) * sign >= 0)) {
          const t = (edge - prev[axis]) / (next[axis] - prev[axis]);
          clipped.push(prev.map((n,i) => Math.round(n + (next[i] - n) * t)));
        }
        if (inside) clipped.push(next);
        prev = next;
      }
      points = clipped;
    }
    return points;
  }
  return data.features.flatMap(f => {
    const props = f.properties || {}, g = f.geometry;
    if (!['Polygon','MultiPolygon'].includes(g?.type)) throw new Error('Use polygon or multipolygon features.');
    const rings = (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()).map(clipRing).filter(r => r.length >= 3);
    return rings.length ? [{ name: props.name || props.NAME || props.NAME_2 || props.shapeName || props.NAME_1, country: props.country || props.admin || props.COUNTRY || '', kind: props.kind || 'province', state: props.state || props.STATE || (props.NAME_2 ? props.NAME_1 : ''), rings }] : [];
  });
}






