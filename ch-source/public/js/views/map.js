import { h, clear, field, select, alertBox, run, toast, formatStamp, byName } from '../dom.js';
import { api } from '../api.js';
import { createMapViewer } from '../map-viewer.js';
import { createWarMode } from '../war-mode.js';
import { createScenarioControls, factionColor } from '../scenario-controls.js';
import { createTerritoryPainter } from '../territory-painter.js';

export const MARKER_ICONS = {
  Weapon: '⚙', Troops: '⊠', Siege: '◎', Protest: '⚠', Blockade: '▧', UN: '🌐', Crisis: 'ϟ',
  Event: '✦', Division: '⚑', Fleet: '⚓', Air: '✈', Battle: '⚔', City: '●', Treaty: '✎', Note: 'ℹ'
};
// Every map layer is its own entry in the layer panel, with a show/hide checkbox.
export const LAYER_ENTRIES = [
  { type: 'Base', label: 'Base map', note: 'Background map', icon: '▦', cls: '' },
  { type: 'Territory', label: 'Territory', note: 'Political control', icon: '◧', cls: 'terr' },
  { type: 'CountryNames', label: 'Country names', note: 'Territory labels', icon: 'Aa', cls: 'names' },
  { type: 'Topography', label: 'Topography', note: 'Terrain and elevation', icon: '▲', cls: 'topo' },
  { type: 'Logistics', label: 'Logistics', note: 'Supply routes and depots', icon: '⇄', cls: 'logi' }
];
const RAW_LAYER_TYPES = ['Base', 'Topography', 'Logistics'];
const MARKER_ENTRY = { type: 'Markers', label: 'Markers', icon: '⚑', cls: 'mark' };
const layerClass = t => ({ Base: 'layer-base', Territory: 'layer-territory', CountryNames: 'layer-country-names', Topography: 'layer-topography', Logistics: 'layer-logistics' })[t];

export const markerVisibleAt = (m, stamp) => m.stamp <= stamp && (m.endStamp ? stamp <= m.endStamp : m.stamp === stamp);

const DEFAULT_PREFS = { Base: true, Topography: true, Territory: true, CountryNames: true, Logistics: true, Markers: true };
function loadPrefs(key) {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return { ...DEFAULT_PREFS }; }
}
const savePrefs = (key, p) => { try { localStorage.setItem(key, JSON.stringify(p)); } catch { /* optional */ } };

// Upload symbol: an arrow rising out of a tray.
function uploadIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, String(v));
  for (const d of ['M8 10.5V2.5', 'M4.5 6L8 2.5 11.5 6', 'M2.5 10v3.5h11V10']) {
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p);
  }
  return svg;
}

// options (used by the management Scenario view):
//   head: false          — omit the page heading
//   prefsKey             — localStorage key for layer visibility
//   yearDates()          — the dates the year slider steps through (default: the scenario's timeline dates)
//   onYearDate(date)     — called when the year slider picks a date (default: moves the page's timeline)
//   onUpload(type)       — adds an upload button to every map layer entry
//   markerButtonInPanel  — puts "+ Marker" in the markers panel instead of above the map
// Returns a cleanup function with a `redraw()` method for callers that change ctx.data.
export async function renderMap(page, ctx, options = {}) {
  const sc = ctx.data;
  const prefsKey = options.prefsKey || 'ch-layers';
  const prefs = loadPrefs(prefsKey);
  let openMarkerId = null;
  const countryName = id => sc.countries.find(c => c.id === id)?.name || 'Unknown';

  // --- structure
  const status = h('div', { class: 'map-coordinates', 'aria-hidden': 'true' }, 'X — · Y —');
  const stage = h('div', { class: 'map-stage' });
  const overlay = h('div', { class: 'marker-overlay' });
  // Placement hint with a Cancel button, so touch users (no Esc key) can back out of picking.
  const hintText = h('span', null, 'Click the map to place the marker. Press Esc to cancel.');
  const hintCancel = h('button', { class: 'button small marker-placement-cancel', type: 'button',
    onpointerdown: e => e.stopPropagation(), onclick: () => cancelPicking() }, 'Cancel');
  const hint = h('div', { class: 'marker-placement-hint', hidden: true }, hintText, hintCancel);
  // The year and marker panels float over the map in fixed corners: they sit outside the stage, so panning and
  // zooming never move them. Each can be collapsed to its header; the choice is remembered with the layer prefs.
  const floatBox = (key, label) => {
    const title = h('h2', { class: 'map-float-title' }, label);
    const slot = h('span', { class: 'map-float-slot' });
    const body = h('div', { class: 'map-float-body', id: `map-float-${key}` });
    const toggle = h('button', { class: 'map-float-toggle', type: 'button', 'aria-controls': body.id });
    const el = h('section', { class: `map-float map-float-${key}`, 'aria-label': label }, h('div', { class: 'map-float-head' }, title, slot, toggle), body);
    const sync = () => {
      const collapsed = !!prefs[`collapsed_${key}`];
      el.classList.toggle('collapsed', collapsed); body.hidden = collapsed;
      toggle.textContent = collapsed ? '+' : '−';
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', `${collapsed ? 'Expand' : 'Collapse'} ${label.toLowerCase()}`);
    };
    toggle.addEventListener('click', () => { prefs[`collapsed_${key}`] = !prefs[`collapsed_${key}`]; savePrefs(prefsKey, prefs); sync(); });
    sync();
    return { el, title, slot, body };
  };
  const yearBox = floatBox('year', 'Year');
  const markerBox = floatBox('markers', 'Markers');
  const frame = h('div', { class: 'map-viewport', id: 'atlas-viewport', tabindex: '0', role: 'application',
    'aria-label': 'Atlas map. Drag or use arrow keys to pan, plus and minus to zoom.' }, stage, overlay, hint, status, yearBox.el, markerBox.el);
  const fsButton = h('button', { class: 'square-button atlas-fullscreen-button', type: 'button', 'data-atlas-fullscreen': '', onclick: () => viewer.control('fullscreen') }, '⛶');
  const breadcrumb = h('div', { class: 'map-breadcrumb' });
  const footerLeft = h('span'), footerMid = h('span'), footerRight = h('span');
  const panel = h('section', { class: 'panel map-panel', 'aria-label': 'Atlas map' },
    h('div', { class: 'map-topline' },
      h('div', { class: 'map-heading' }, breadcrumb),
      h('div', { class: 'map-actions' },
        h('button', { class: 'square-button', type: 'button', title: 'Zoom in', 'aria-label': 'Zoom in', onclick: () => viewer.control('in') }, '+'),
        h('button', { class: 'square-button', type: 'button', title: 'Zoom out', 'aria-label': 'Zoom out', onclick: () => viewer.control('out') }, '−'),
        h('button', { class: 'square-button', type: 'button', title: 'Reset view', 'aria-label': 'Reset view', onclick: () => viewer.control('reset') }, '⟲'),
        fsButton)),
    frame,
    h('div', { class: 'map-footer' }, footerLeft, footerMid, footerRight));
  const layerPanel = h('section', { class: 'panel padded' });
  const yearPanel = yearBox.body;
  const markerPanel = markerBox.body;
  const head = h('div', { class: 'page-head' });
  const inspector = options.countryPanel;
  const painter = createTerritoryPainter(sc, inspector, () => { drawStage(); drawMarkers(); drawLayerPanel(); inspector?.refresh(); }, options.onCountriesChanged);
  footerMid.after(painter.readout);
  frame.append(painter.countryPanel);
  if (inspector || options.onUpload) {
    panel.querySelector('.map-actions').prepend(painter.toggle);
    frame.append(painter.tools);
  }
  if (inspector) {
    panel.querySelector('.map-heading').append(inspector.picker);
    frame.append(inspector.el);
    const layers = floatBox('layers', 'Map layers');
    layers.body.append(layerPanel);
    panel.append(h('div', { class: 'scenario-map-tools' }, markerBox.el, layers.el));
  }
  if (options.mapTitleField) panel.querySelector('.map-heading').append(options.mapTitleField);
  if (options.head !== false) page.append(head);
  page.append(h('div', { class: 'map-layout' }, panel, inspector ? null : h('aside', { class: 'map-side' }, layerPanel)));

  const viewer = createMapViewer({ frame, stage, status, panel, fullscreenButton: fsButton, fill: !!inspector,
    onTap: inspector && (target => {
      if (painter.active || war?.active) return;
      const id = target?.closest('[data-owner], [data-region-country]')?.dataset.owner || target?.closest('[data-region-country]')?.dataset.regionCountry;
      if (id) { painter.selectCountry(Number(id)); inspector.select(Number(id)); }
    }) });

  const war = sc.canManage && (inspector || options.onUpload) && createWarMode({sc,frame,stage,painter,inspector,viewer,
    cancel:cancelPicking, refresh:()=>{drawMarkers();inspector?.refresh();},
    pick:callback=>{cancelPicking();closeEditor();hint.hidden=false;hintText.textContent='Click the map to place the element.';
      viewer.pick((x,y)=>{hint.hidden=true;callback(x,y);});frame.focus();}
  });
  const crisis = inspector && createScenarioControls({ sc, ctx, page, panel, frame, stage, painter, inspector, prefs, savePrefs: () => savePrefs(prefsKey, prefs),
    refresh: () => drawAll(), showMarkers: () => drawMarkers(), viewer });

  // --- rendering
  function current() { return ctx.stamp(); }
  function layersFor(year) { return sc.mapLayers.filter(l => l.year === year); }

  function drawHead() {
    const d = current();
    clear(head).append(h('div', null,
      h('div', { class: 'eyebrow' }, 'ATLAS MAP'),
      h('h1', null, sc.settings.title, d ? h('span', { class: 'year-title' }, String(d.year)) : null),
      h('p', null, sc.settings.coverage || 'Scenario map and dated events.')),
      h('div', { class: 'page-head-actions' }, d && !d.isPublic ? h('span', { class: 'pill muted' }, 'HIDDEN DATE · MANAGERS ONLY') : null));
  }

  function drawStage() {
    const d = current();
    clear(stage);
    const layers = d ? layersFor(d.year) : [];
    const base = layers.find(l => l.type === 'Base');
    painter.setBase(base);
    if (!base) {
      stage.append(h('div', { class: 'map-placeholder' },
        h('div', { class: 'placeholder-globe', 'aria-hidden': 'true' }, '◎'),
        h('h2', null, d ? `No base map for ${d.year}` : 'No timeline dates yet'),
        h('p', null, sc.canManage ? 'Upload a base map for this year in Scenario’s map layer controls.' : 'The scenario managers have not published a map for this date.'),
        h('span', null, 'AWAITING MAP')));
    } else {
      // A hidden base map stays in the stage (invisible) because it sets the map's size.
      stage.append(h('img', { class: 'map-image layer-base', src: api.uploadUrl(sc.slug, base.fileName), alt: 'Base', draggable: 'false', 'data-layer-type': 'Base',
        style: prefs.Base ? null : { visibility: 'hidden' } }));
      for (const l of layers) {
        if (l.type === 'Base' || !RAW_LAYER_TYPES.includes(l.type) || !prefs[l.type]) continue;
        stage.append(h('img', { class: `map-image ${layerClass(l.type)}`, src: api.uploadUrl(sc.slug, l.fileName), alt: '', draggable: 'false', 'data-layer-type': l.type,
          style: { opacity: String(l.opacity), transform: `translate(${l.offsetX}%, ${l.offsetY}%) scale(${l.scale})` } }));
      }
      painter.render(stage, prefs.Territory, prefs.CountryNames);
      inspector?.highlight();
    }
    breadcrumb.replaceChildren(sc.name, ' ', h('span', null, '/ ' + (d ? formatStamp(d.stamp) : 'No date')));
    footerLeft.textContent = d ? `YEAR ${d.year}` : 'NO DATE';
    const layerCount = layers.filter(l => RAW_LAYER_TYPES.includes(l.type)).length + (base ? 2 : 0);
    footerMid.textContent = `${layerCount} LAYER${layerCount === 1 ? '' : 'S'} AVAILABLE`;
    footerRight.textContent = base ? 'DRAG TO PAN · SCROLL TO ZOOM' : '';
    crisis?.draw();
    viewer.refresh();
  }

  function visibleMarkers() {
    const d = current();
    return d ? sc.markers.filter(m => markerVisibleAt(m, d.stamp)) : [];
  }

  function drawMarkers() {
    clear(overlay);
    const hasBase = !!stage.querySelector('img.layer-base');
    const list = visibleMarkers();
    if (hasBase && prefs.Markers) {
      for (const m of list) {
        overlay.append(h('button', { class: `atlas-marker${m.isPublic ? '' : ' private-marker'}`, type: 'button', style: m.faction ? { backgroundColor: m.faction === 'un' ? factionColor(m.faction) : painter.countryColor(m.faction) } : null,
          'data-map-x': m.x, 'data-map-y': m.y, title: m.title, 'aria-label': `${m.title} marker`, 'aria-expanded': String(openMarkerId === m.id),
          onclick: () => { openMarkerId = openMarkerId === m.id ? null : m.id; drawMarkers(); } }, MARKER_ICONS[m.icon] || '✦'));
      }
      const open = list.find(m => m.id === openMarkerId);
      if (open) overlay.append(popup(open));
    }
    if (war) war.draw(overlay);
    viewer.reposition();
    drawMarkerList(list);
  }

  function popup(m) {
    return h('div', { class: 'marker-popup', 'data-map-x': m.x, 'data-map-y': m.y, role: 'dialog', 'aria-label': m.title },
      h('button', { class: 'square-button', type: 'button', 'aria-label': 'Close', onclick: () => { openMarkerId = null; drawMarkers(); } }, '×'),
      h('strong', null, m.title),
      h('small', null, `${m.icon} · ${formatStamp(m.stamp)}${m.endStamp ? ' – ' + formatStamp(m.endStamp) : ''}`),
      m.faction ? h('small', null, m.faction === 'un' ? 'UN / Neutral' : countryName(m.faction)) : null,
      m.description ? h('p', null, m.description) : null,
      m.countryRestricted ? h('small', null, 'Visible to: ' + m.countryIds.map(countryName).join(', ')) : null,
      !m.isPublic ? h('small', null, 'Private · visible to managers only') : null,
      sc.canManage ? h('div', { class: 'row-buttons', style: { marginTop: '10px' } },
        h('button', { class: 'button small', type: 'button', onclick: () => openEditor(m) }, 'Edit'),
        h('button', { class: 'button small danger-text', type: 'button', onclick: e => deleteMarker(e.currentTarget, m) }, 'Delete')) : null);
  }

  // Markers can only be added on the manage site (markerButtonInPanel), never from the public map.
  function drawMarkerList(list) {
    const addButton = sc.canManage && options.markerButtonInPanel
      ? h('button', { class: 'button small marker-create-button', type: 'button', onclick: () => {
        cancelPicking(); closeEditor();
        if (painter.active) painter.toggle.click();
        if (war?.active) war.setActive(false);
        hintText.textContent = 'Click the map to place the marker.'; hint.hidden = false;
        viewer.pick((x,y) => { hint.hidden = true; openEditor(null, null, {x,y}); }); frame.focus();
      } }, '+ Marker') : null;
    markerBox.title.replaceChildren('Markers', h('span', { class: 'map-float-count' }, String(list.length)));
    markerBox.slot.replaceChildren(...(addButton ? [addButton] : []));
    clear(markerPanel);
    if (!list.length) { markerPanel.append(h('p', { class: 'map-float-empty' }, 'No markers are visible at this date.')); return; }
    for (const m of list) {
      markerPanel.append(h('div', { class: 'marker-list-row' },
        h('span', null, `${MARKER_ICONS[m.icon] || '✦'} ${m.title}`,
          h('small', { class: 'muted-text' }, [m.isPublic ? null : 'Private', m.countryRestricted ? m.countryIds.map(countryName).join(', ') : null].filter(Boolean).join(' · '))),
        h('button', { class: 'text-button', type: 'button', onclick: () => {
          // Showing one marker turns the marker layer back on.
          if (!prefs.Markers) { prefs.Markers = true; savePrefs(prefsKey, prefs); drawLayerPanel(); }
          openMarkerId = m.id; drawMarkers(); frame.scrollIntoView({ block: 'nearest' });
          viewer.focusOn(m.x, m.y);
        } }, 'Show')));
    }
  }

  function drawLayerPanel() {
    const d = current();
    const layers = d ? layersFor(d.year) : [];
    const toggle = (type, checked) => {
      prefs[type] = checked; savePrefs(prefsKey, prefs);
      if (type !== 'Markers') drawStage();
      drawMarkers(); drawLayerPanel();
    };
    const entry = (L, available, note) => {
      const id = `layer-${L.type}`;
      const input = h('input', { type: 'checkbox', id, checked: prefs[L.type], disabled: !available, onchange: e => toggle(L.type, e.target.checked) });
      const upload = options.onUpload && RAW_LAYER_TYPES.includes(L.type) && d
        ? h('button', { class: 'square-button layer-upload-button', type: 'button', title: `Upload ${L.label.toLowerCase()} for ${d.year}`,
          'aria-label': `Upload ${L.label.toLowerCase()} image for ${d.year}`, onclick: () => options.onUpload(L.type) }, uploadIcon())
        : null;
      return h('div', { class: `layer-entry${available ? '' : ' unavailable'}` },
        h('label', { class: 'layer-option', for: id }, input,
          inspector ? h('strong', null, L.label) : [
            h('span', { class: `layer-icon ${L.cls}`, 'aria-hidden': 'true' }, L.icon),
            h('div', { class: 'layer-option-copy' }, h('strong', null, L.label), h('small', null, note))]),
        upload);
    };
    const missing = options.onUpload ? 'Not uploaded for this year' : 'Not available for this year';
    const markerCount = visibleMarkers().length;
    clear(layerPanel).append(...(inspector ? [] : [h('h2', null, 'Map layers')]),
      ...LAYER_ENTRIES.map(L => {
        const generated = L.type === 'Territory' || L.type === 'CountryNames';
        const has = generated ? layers.some(l => l.type === 'Base') : layers.some(l => l.type === L.type);
        return entry(L, has, generated ? (painter.shapes.length ? 'Generated from map boundaries' : 'Import boundaries in Paint map') : has ? L.note : missing);
      }),
      entry(MARKER_ENTRY, true, `${markerCount} on this date`));
  }

  // The year panel is a slider like the page timeline: the chosen date, the first year, the slider, the last year.
  // It is built once and only updated afterwards, so redraws caused by dragging it never interrupt the drag.
  const yearDates = () => options.yearDates ? options.yearDates() : sc.dates;
  let yearSlider = null;
  function pickYearDate(i) {
    const date = yearDates()[i];
    if (!date) return;
    if (options.onYearDate) { options.onYearDate(date); return; }
    // Public map: move the page timeline, which redraws the map and every other view of the date.
    const timeline = document.querySelector('.timeline-widget input[type=range]');
    const ti = sc.dates.findIndex(x => x.stamp === date.stamp);
    if (timeline && ti >= 0) { timeline.value = String(ti); timeline.dispatchEvent(new Event('input')); }
  }
  function drawYearPanel() {
    const d = current();
    yearBox.title.replaceChildren('Year', d ? h('span', { class: 'map-float-count' }, String(d.year)) : null);
    const dates = yearDates();
    const key = dates.map(x => x.stamp).join('|');
    const chipText = x => x ? formatStamp(x.stamp) + (x.isPublic === false ? ' · hidden' : '') : 'No date';
    if (!dates.length) { yearSlider = null; clear(yearPanel).append(h('p', { class: 'muted-text' }, 'No dates have been published yet.')); return; }
    if (!yearSlider || yearSlider.key !== key || !yearPanel.contains(yearSlider.el)) {
      const chip = h('span', { class: 'year-chip', 'aria-live': 'polite' });
      const input = h('input', { type: 'range', min: 0, max: dates.length - 1, step: 1, 'aria-label': 'Map date', disabled: dates.length < 2,
        oninput: e => { const i = Number(e.target.value); chip.textContent = chipText(dates[i]); e.target.setAttribute('aria-valuetext', chip.textContent); pickYearDate(i); } });
      const el = h('div', { class: 'map-date-slider' }, chip,
        h('span', { class: 'edge-year' }, String(dates[0].year)), input, h('span', { class: 'edge-year' }, String(dates[dates.length - 1].year)));
      clear(yearPanel).append(el);
      yearSlider = { key, el, chip, input };
    }
    const i = Math.max(0, d ? dates.findIndex(x => x.stamp === d.stamp) : 0);
    if (document.activeElement !== yearSlider.input || Number(yearSlider.input.value) !== i) yearSlider.input.value = String(i);
    yearSlider.chip.textContent = chipText(d && dates[i]?.stamp === d.stamp ? d : dates[i]);
    yearSlider.input.setAttribute('aria-valuetext', yearSlider.chip.textContent);
  }

  function drawAll() { if (options.head !== false) drawHead(); drawStage(); drawMarkers(); drawLayerPanel(); drawYearPanel(); inspector?.refresh(); }
  ctx.onTimeline(() => { openMarkerId = null; war?.close?.(); cancelPicking(); drawAll(); });
  stage.addEventListener('load', () => viewer.reposition(), true);
  drawAll();

  // --- marker editing (managers)
  async function deleteMarker(button, m) {
    if (!confirm(`Delete the marker "${m.title}"?`)) return;
    const ok = await run(button, () => api.remove(sc.slug, 'markers', { id: m.id }), 'Marker deleted.');
    if (ok) { sc.markers = sc.markers.filter(x => x.id !== m.id); openMarkerId = null; drawMarkers(); }
  }

  let editorHost = null;
  function openEditor(marker, draft, position) {
    const d = current();
    const m = draft || (marker ? { ...marker, countryIds: [...marker.countryIds] } :
      { id: null, title: '', icon: 'Event', description: '', stamp: d?.stamp || '', endStamp: null, x: 50, y: 50, isPublic: true, countryRestricted: false, countryIds: [] });
    closeEditor();
    const err = h('div');
    if (position) Object.assign(m, position);
    const title = h('input', { id: 'marker-title', value: m.title, maxlength: 120 });
    const icon = select(Object.keys(MARKER_ICONS).map(k => ({ value: k, label: `${MARKER_ICONS[k]}  ${k}` })), m.icon);
    const faction = select([{ value: '', label: 'Unaffiliated' }, { value: 'un', label: 'UN / Neutral' },
      ...sc.countries.map(c => ({ value: c.id, label: c.name }))], m.faction || '');
    const desc = h('textarea', { rows: 2, maxlength: 4000 }, m.description);
    const dateOptions = sc.dates.map(x => ({ value: x.stamp, label: formatStamp(x.stamp) + (x.isPublic ? '' : ' (hidden)') }));
    const start = select(dateOptions, m.stamp);
    const end = select([{ value: '', label: 'Only on the start date' }, ...dateOptions], m.endStamp || '');
    const x = h('input', { type: 'number', min: 0, max: 100, step: 0.01, value: m.x });
    const y = h('input', { type: 'number', min: 0, max: 100, step: 0.01, value: m.y });
    const pub = h('input', { type: 'checkbox', checked: m.isPublic });
    const restricted = h('input', { type: 'checkbox', checked: m.countryRestricted });
    const picker = h('div', { class: 'marker-country-picker', hidden: !m.countryRestricted },
      [...sc.countries].sort(byName).map(c => h('label', null, h('input', { type: 'checkbox', value: c.id, checked: m.countryIds.includes(c.id) }), c.name)));
    restricted.addEventListener('change', () => { picker.hidden = !restricted.checked; });
    const collect = () => ({ ...m, title: title.value, icon: icon.value, faction: faction.value || null, description: desc.value, stamp: start.value, endStamp: end.value || null,
      x: Number(x.value), y: Number(y.value), isPublic: pub.checked, countryRestricted: restricted.checked,
      countryIds: [...picker.querySelectorAll('input:checked')].map(i => Number(i.value)) });
    const saveBtn = h('button', { class: 'button primary', type: 'submit' }, m.id ? 'Save marker' : 'Create marker');
    const form = h('form', { class: 'marker-editor', onsubmit: async e => {
      e.preventDefault(); err.replaceChildren();
      const record = collect();
      if (!record.title.trim()) { err.append(alertBox('error', 'Give the marker a title.')); title.focus(); return; }
      if (!sc.dates.length) { err.append(alertBox('error', 'Create a timeline date first (Administration → Dates).')); return; }
      saveBtn.disabled = true;
      try { await persist(record); }
      catch (ex) { err.append(alertBox('error', ex.message)); }
      finally { saveBtn.disabled = false; }
    } },
      err,
      h('div', { class: 'compact-row title-icon' }, field('Title', title), field('Icon', icon)),
      field('Faction / color', faction), field('Description', desc),
      h('div', { class: 'marker-coordinate-fields' }, field('Shown from', start), field('Visible until', end)),
      h('div', { class: 'compact-row position' }, field('X (%)', x), field('Y (%)', y),
        h('button', { class: 'button small', type: 'button', onclick: () => {
          const keep = collect();
          startPick(keep, 'Click or tap the map to place the marker. Press Esc or Cancel to go back.', (px, py) => openEditor(marker, keep, { x: px, y: py }));
        } }, '⌖ Pick on map')),
      h('div', { class: 'compact-checks' },
        h('label', { class: 'check-label' }, pub, h('span', null, 'Public (else managers only)')),
        h('label', { class: 'check-label' }, restricted, h('span', null, 'Restrict to countries'))),
      picker,
      h('div', { class: 'row-buttons' }, saveBtn,
        h('button', { class: 'button ghost', type: 'button', onclick: closeEditor }, 'Cancel')));
    const dialog = h('div', { class: 'marker-modal panel padded compact', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'marker-editor-title' },
      h('button', { class: 'square-button marker-modal-close', type: 'button', 'aria-label': 'Close', onclick: closeEditor }, '×'),
      h('h2', { id: 'marker-editor-title' }, m.id ? 'Edit marker' : 'New marker'), form);
    editorHost = h('div', { class: 'marker-modal-backdrop', onkeydown: e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeEditor(); }
      if (e.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll('button,input,select,textarea')].filter(el => !el.disabled && el.offsetParent !== null);
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    } }, dialog);
    editorHost.className = 'marker-popup anchored-editor';
    editorHost.dataset.mapX = m.x; editorHost.dataset.mapY = m.y;
    frame.append(editorHost); viewer.reposition();
    title.focus();

    // Closes the editor while the user clicks the map; Esc returns to the editor with the draft intact.
    function startPick(keep, message, onPicked) {
      closeEditor();
      hintText.textContent = message; hint.hidden = false; frame.focus();
      pickCancel = () => openEditor(marker, keep);
      viewer.pick((px, py) => { hint.hidden = true; pickCancel = null; onPicked(px, py); });
    }
  }
  async function persist(record) {
    const saved = await api.save(sc.slug, 'markers', record);
    const i = sc.markers.findIndex(q => q.id === saved.id);
    if (i >= 0) sc.markers[i] = saved; else sc.markers.push(saved);
    toast(i >= 0 ? 'Marker saved.' : 'Marker created.');
    closeEditor(); openMarkerId = saved.id; drawMarkers();
  }
  function closeEditor() { editorHost?.remove(); editorHost = null; }
  let pickCancel = null;
  function cancelPicking() {
    if (hint.hidden) return;
    hint.hidden = true; viewer.pick(null);
    const back = pickCancel; pickCancel = null; back?.();
  }
  const cancelPick = e => { if (e.key === 'Escape') cancelPicking(); };
  document.addEventListener('keydown', cancelPick);

  const cleanup = () => { painter.dispose(); crisis?.dispose(); war?.close?.(); closeEditor(); viewer.dispose(); document.removeEventListener('keydown', cancelPick); };
  cleanup.redraw = () => { closeEditor(); war?.close?.(); drawAll(); };
  return cleanup;
}
