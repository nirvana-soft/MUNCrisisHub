import { h, append, clear, fmt, signed, compact, signedCompact, changeClass, select, alertBox, run, byName } from '../dom.js';
import { api } from '../api.js';
import { assetsFor, assetGroups } from '../assets.js';
import { equipmentRow, resourceRow, isActive, labelLinkedSources } from '../calc.js';

const prefKey = slug => `ch-logistics-country-${slug}`;
// A missing or blank unit reads as "units" rather than "null".
const unitOf = x => (typeof x?.unit === 'string' && x.unit.trim()) || 'units';
// Symbol units attach directly ("1M$"); word units get a space ("1M tonnes").
const withUnit = (text, unit) => (/^[^\p{L}\d\s]{1,2}$/u.test(unit) ? `${text}${unit}` : `${text} ${unit}`);
// Sub-tabs of the public Assets page: [key, label, icon, asset domain].
export const ASSET_TABS = [['equipment', 'Equipment', '⛟︎', 'Equipment'], ['troops', 'Troops', '⚑', 'Troops'], ['resources', 'Resources', '◆', 'Resource']];

export async function renderLogistics(page, ctx) {
  const sc = ctx.data;
  const [assetTab, assetLabel, , assetDomain] = ASSET_TABS.find(t => t[0] === ctx.subTab) || ASSET_TABS[0];
  const countries = [...sc.countries].sort(byName);
  let countryId = null;
  try { countryId = Number(localStorage.getItem(prefKey(sc.slug))) || null; } catch { /* optional */ }
  if (!countries.some(c => c.id === countryId)) countryId = (countries.find(c => c.unlocked) || countries[0])?.id ?? null;
  let logistics = null;

  const head = h('div', { class: 'page-head logistics-page-head' });
  const toolbar = h('section', { class: 'panel toolbar logistics-toolbar' });
  const body = h('div');
  const subNav = h('nav', { class: 'admin-tabs public-tabs asset-subtabs', 'aria-label': 'Asset types' }, ASSET_TABS.map(([key, label, icon]) =>
    h('a', { href: `#/s/${encodeURIComponent(sc.slug)}/assets/${key}`, class: key === assetTab ? 'active' : null, 'aria-current': key === assetTab ? 'page' : null },
      h('span', { class: 'tab-icon', 'aria-hidden': 'true' }, icon), label)));
  page.append(head, toolbar, subNav, body);

  const year = () => ctx.stamp()?.year ?? null;
  const country = () => sc.countries.find(c => c.id === countryId);
  const canRead = () => sc.canManage || country()?.unlocked;
  const assetName = (domain, id) => (domain === 'Resource' ? sc.resourceTypes : sc.equipment).find(x => x.id === id)?.name || '?';

  function drawHead() {
    clear(head).append(h('div', null,
      h('div', { class: 'eyebrow' }, `ASSETS · ${assetLabel.toUpperCase()}`),
      h('h1', null, country()?.name || 'Assets', year() ? h('span', { class: 'year-title' }, String(year())) : null),
      h('p', null, assetDomain === 'Resource'
        ? 'National resources, projected from each plan as income minus usage, with global and linked effects.'
        : assetDomain === 'Troops' ? 'Garrison personnel stocks.' : 'Equipment stocks, projected from each plan with country, global and linked effects.')));
  }

  function drawToolbar() {
    const c = country();
    const picker = select(countries.map(x => ({ value: x.id, label: x.name + (sc.canManage || x.unlocked ? '' : ' 🔒') })), countryId ?? '', { id: 'log-country' });
    picker.addEventListener('change', () => {
      countryId = Number(picker.value) || null;
      try { localStorage.setItem(prefKey(sc.slug), String(countryId)); } catch { /* optional */ }
      load();
    });
    clear(toolbar).append(
      h('div', { class: 'field-inline' }, h('label', { for: 'log-country' }, 'COUNTRY'), countries.length ? picker : h('span', { class: 'muted-text' }, 'No countries')),
      h('div', { class: 'toolbar-meta' },
        h('span', null, 'YEAR ', h('strong', null, year() ?? '—')),
        h('span', null, 'ACCESS ', h('strong', null, sc.canManage ? 'Manager' : c?.unlocked ? 'Unlocked' : 'Locked')),
        !sc.canManage && c?.unlocked ? h('button', { class: 'button small', type: 'button', onclick: async e => {
          const ok = await run(e.currentTarget, () => api.lock(sc.slug, c.id), `${c.name} locked on this device.`);
          if (ok) ctx.reload();
        } }, 'Lock country') : null));
  }

  function drawLock() {
    const c = country();
    const pw = h('input', { type: 'password', id: 'country-password', autocomplete: 'off' });
    const err = h('div');
    const btn = h('button', { class: 'button primary', type: 'submit' }, 'Unlock');
    clear(body).append(h('section', { class: 'panel logistics-lock' },
      h('div', { class: 'logistics-lock-symbol', 'aria-hidden': 'true' }, '🔒'),
      h('h2', null, `${c.name} assets are locked`),
      h('p', null, c.hasPassword ? 'Enter the country password issued to your delegation. It stays unlocked for this sign-in only.'
        : 'No password has been configured for this country yet. Ask a scenario manager to set one.'),
      err,
      c.hasPassword ? h('form', { class: 'logistics-unlock-form', onsubmit: async e => {
        e.preventDefault(); err.replaceChildren();
        if (!pw.value) { err.append(h('p', { class: 'logistics-lock-error' }, 'Enter the password.')); return; }
        btn.disabled = true;
        try { await api.unlock(sc.slug, c.id, pw.value); ctx.reload(); }
        catch (ex) { err.append(h('p', { class: 'logistics-lock-error', role: 'alert' }, ex.message)); pw.value = ''; pw.focus(); btn.disabled = false; }
      } }, h('label', { for: 'country-password' }, 'COUNTRY PASSWORD'), h('div', { class: 'logistics-unlock-fields' }, pw, btn)) : null));
    pw.focus();
  }

  async function load() {
    drawHead(); drawToolbar();
    logistics = null;
    if (!country()) { clear(body).append(h('div', { class: 'panel empty-state' }, h('p', null, sc.canManage ? 'Add countries in Administration → Countries.' : 'This scenario has no countries yet.'))); return; }
    if (!canRead()) { drawLock(); return; }
    clear(body).append(h('p', { class: 'muted-text' }, 'Loading logistics…'));
    try { logistics = await api.logistics(sc.slug, countryId); }
    catch (e) { clear(body).append(alertBox('error', e.message)); return; }
    labelLinkedSources(logistics, assetName);
    drawRegister();
  }

  function drawRegister() {
    const y = year();
    if (y === null) { clear(body).append(h('div', { class: 'panel empty-state' }, h('p', null, 'This scenario has no timeline dates yet.'))); return; }
    clear(body).append(assetRegister({ sc, logistics, countryName: country().name, year: y, domain: assetDomain }));
  }

  ctx.onTimeline(() => { drawHead(); drawToolbar(); if (logistics) drawRegister(); });
  await load();
}

// ------------------------------------------------------------ register
// Which division headers are open, by table and label. Kept for the page's lifetime, so a redraw (a new year,
// another country, a save on the manage site) keeps what the reader opened or closed; a reload starts from the defaults.
const groupOpen = new Map();

// One division of a register table: a header row with a toggle, and its rows, which hide when it is collapsed.
function groupBody(key, label, rows, colspan, defaultOpen, count) {
  let open = groupOpen.has(key) ? groupOpen.get(key) : defaultOpen;
  const toggle = h('button', { type: 'button', class: 'group-toggle' },
    h('span', { class: 'group-chevron', 'aria-hidden': 'true' }), h('span', { class: 'group-label' }, label),
    count != null ? h('span', { class: 'group-count' }, String(count)) : null);
  const tbody = h('tbody', { class: 'atlas-group' }, h('tr', { class: 'atlas-group-heading' }, h('th', { colspan, scope: 'colgroup' }, toggle)), rows);
  const apply = () => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? `Collapse ${label}` : `Expand ${label}`;
    tbody.classList.toggle('collapsed', !open);
    for (const r of rows) r.hidden = !open;
  };
  toggle.addEventListener('click', () => { open = !open; groupOpen.set(key, open); apply(); });
  apply();
  return tbody;
}

// Deviance report for the change from y − 1 to y; `forecast` words it as a projection.
function devianceReport(name, unit, row, y, forecast = false, inline = false) {
  const effectLines = lines => lines.length
    ? lines.map(l => h('div', { class: 'report-effect' }, h('span', null, l.name, ' ', h('em', null, l.scope.toUpperCase()), ' ',
        h('span', { class: 'muted-text' }, l.mode === 'Percent' ? `${signed(l.value)}%` : 'flat'),
        l.detail ? h('small', { class: 'report-effect-detail' }, l.detail) : null),
        h('strong', { class: changeClass(l.delta) }, signed(l.delta))))
    : h('div', { class: 'report-empty' }, 'No active effects');
  return h('div', { class: inline ? 'country-report' : 'deviance-popover atlas-floating-report', role: inline ? null : 'tooltip' },
    h('header', null, h('span', null, 'DEVIANCE REPORT'), h('strong', null, name), h('small', null, `${forecast ? 'Expected stock change' : 'Stock change'} from ${y - 1} to ${y} · ${unit}`)),
    h('div', { class: 'deviance-report-content' },
      h('div', { class: 'report-value-row' }, h('span', null, `Stock at ${y - 1}`), h('strong', null, fmt(row.previous))),
      h('div', { class: 'report-step-title' }, 'STEP 1 · ANNUAL BASE'),
      h('div', { class: 'report-value-row' }, h('span', null, 'Planned annual change'), h('strong', null, signed(row.base))),
      effectLines(row.step1.lines),
      h('div', { class: 'report-value-row report-step-total' }, h('span', null, 'After step 1'), h('strong', null, signed(row.step1.value))),
      h('div', { class: 'report-step-title second-step' }, 'STEP 2 · ADJUSTMENTS'),
      effectLines(row.step2.lines),
      row.step3?.lines.length ? [
        h('div', { class: 'report-value-row report-step-total' }, h('span', null, 'After step 2'), h('strong', null, signed(row.step2.value))),
        h('div', { class: 'report-step-title second-step' }, 'STEP 3 · STOCKPILE EFFECTS'),
        effectLines(row.step3.lines)] : null,
      h('div', { class: 'report-value-row report-step-total' }, h('span', null, 'Net annual change'), h('strong', { class: changeClass(row.step2.value + (row.step3?.value || 0)) }, signed(row.step2.value + (row.step3?.value || 0)))),
      row.override !== null ? h('div', { class: 'report-override' }, `Manager override: stock set to ${fmt(row.override)} (projection was ${fmt(row.planned)}).`) : null,
      h('div', { class: 'report-final' }, h('span', null, `${forecast ? 'PROJECTED STOCK' : 'STOCK'} AT ${y}`), h('strong', null, withUnit(fmt(row.stock), unit)))));
}


// Compact forecast disclosure for the scenario map. The register and inspector share the calculation and breakdown.
export function countryStockRow(asset, current, next, year) {
  const unit = unitOf(asset);
  const details = h('details', { class: 'country-stock asset-view' });
  const summary = h('summary', { title: `Deviance report for ${asset.name}, ${year} to ${year + 1}` },
    h('span', null, asset.name), h('strong', null, withUnit(fmt(current.stock), unit)),
    h('span', { class: 'country-delta ' + changeClass(next.change) }, signedCompact(next.change)),
    h('span', { class: 'country-report-chevron', 'aria-hidden': 'true' }, '›'));
  details.append(summary);
  details.addEventListener('toggle', () => {
    if (details.open && !summary.nextElementSibling) details.append(devianceReport(asset.name, unit, next, year + 1, true, true));
  });
  return details;
}

// The Assets register for one country and year: the asset table (equipment or resources) and the effects table
// beside it. Used by the public Assets page and the manage site's Country file, so both show the same thing.
// `sc` needs equipment, resourceTypes and categories; `logistics` is the country's logistics data (applied
// effects only, each global and linked effect flagged `fromDirective`).
export function assetRegister({ sc, logistics, countryName, year: y, domain }) {
  const isEq = domain !== 'Resource';
  const label = isEq ? domain : 'Resources';
  const available = assetsFor(sc, domain, logistics.countryId);
  const ids = new Set(available.map(a => a.id));
  const assetName = (d, id) => (d === 'Resource' ? sc.resourceTypes : sc.equipment).find(x => x.id === id)?.name || '?';

  // Shows the report built by `make` on hover/focus; click, Enter or Space pins it, Escape closes it.
  function attachReport(td, text, make) {
    let pinned = false, pop = null;
    const show = () => { if (!pop) { pop = make(); td.append(pop); } };
    const hide = () => { if (!pinned && pop) { pop.remove(); pop = null; } };
    const toggle = () => { pinned = !pinned; if (pinned) show(); else { pop?.remove(); pop = null; } };
    td.classList.add('logistics-forecast-cell');
    td.tabIndex = 0;
    td.setAttribute('aria-label', text);
    td.addEventListener('mouseenter', show); td.addEventListener('mouseleave', hide);
    td.addEventListener('focus', show); td.addEventListener('blur', () => { pinned = false; hide(); });
    td.addEventListener('click', e => { if (!e.target.closest('.deviance-popover')) toggle(); });
    td.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      if (e.key === 'Escape') { pinned = false; pop?.remove(); pop = null; }
    });
  }

  function startReport(name, unit, row, y) {
    return h('div', { class: 'deviance-popover atlas-floating-report', role: 'tooltip' },
      h('header', null, h('span', null, 'DEVIANCE REPORT'), h('strong', null, name), h('small', null, `Plan starts in ${y} · ${unit}`)),
      h('div', { class: 'deviance-report-content' },
        h('div', { class: 'report-value-row' }, h('span', null, 'Planned starting stock'), h('strong', null, fmt(row.planned))),
        row.override !== null ? h('div', { class: 'report-override' }, `Manager override: stock set to ${fmt(row.override)}.`) : null,
        h('div', { class: 'report-final' }, h('span', null, `STOCK AT ${y}`), h('strong', null, withUnit(fmt(row.stock), unit)))));
  }

  // Stock in year y; hovering shows how it changed from y − 1 to y.
  function stockCell(name, unit, row, y) {
    const td = h('td', { class: 'logistics-numeric' });
    if (!row || row.beforeStart) { td.append('—'); return td; }
    append(td, [fmt(row.stock), row.override !== null ? h('span', { class: 'label-tag override', style: { marginLeft: '6px' } }, 'OVERRIDE') : null]);
    attachReport(td, `${name}: stock ${withUnit(fmt(row.stock), unit)} in ${y}. Press Enter for the ${y - 1} to ${y} deviance report.`,
      () => row.isStart ? startReport(name, unit, row, y) : devianceReport(name, unit, row, y));
    return td;
  }

  // Expected deviance from y to y + 1 (`next` is the y + 1 row); hovering shows that projection.
  function devianceCell(name, unit, next, y) {
    const td = h('td', { class: 'logistics-numeric' });
    if (!next) { td.append(h('span', { class: 'muted-text' }, 'No plan')); return td; }
    if (next.beforeStart) { td.append(h('span', { class: 'muted-text' }, `Starts ${next.startYear}`)); return td; }
    if (next.isStart) { td.append(h('span', { class: 'muted-text' }, `Starts ${y + 1}`)); return td; }
    const text = withUnit(signedCompact(next.change), unit);
    append(td, [h('span', { class: changeClass(next.change), title: withUnit(signed(next.change), unit) }, text),
      next.override !== null ? h('span', { class: 'label-tag override', style: { marginLeft: '6px' } }, 'OVERRIDE') : null]);
    attachReport(td, `${name}: expected deviance ${text} from ${y} to ${y + 1}. Press Enter for the projection.`,
      () => devianceReport(name, unit, next, y + 1, true));
    return td;
  }

  function equipmentTable() {
    const planned = available.filter(e => logistics.plans.some(p => p.equipmentId === e.id));
    if (!planned.length && domain !== 'Troops') return h('div', { class: 'empty-mini' }, 'No equipment plans for this country.');
    const groups = assetGroups([...planned].sort(byName), domain);
    if (domain !== 'Troops') groups.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const catTotals = new Map();
    // Equipment divisions start open.
    const bodies = groups.map(([group, items]) => groupBody(`asset|${domain}|${group}`, group, items.map(e => {
      const row = equipmentRow(logistics, e.id, y);
      const next = equipmentRow(logistics, e.id, y + 1);
      const unit = unitOf(e);
      const cat = sc.categories.find(c => c.id === e.categoryId);
      if (cat?.showTotal && row && !row.beforeStart) {
        const t = catTotals.get(cat.id) || { cat, stock: 0, next: 0, units: new Set() };
        t.stock += row.stock; t.next += next && !next.beforeStart && !next.isStart ? next.change : 0; t.units.add(unit); catTotals.set(cat.id, t);
      }
      return h('tr', { class: 'logistics-equipment-row' },
        h('td', null, h('span', { class: 'equipment-primary-name' }, e.name), h('span', { class: 'equipment-inline-unit' }, [unit, cat?.name].filter(Boolean).join(' · '))),
        stockCell(e.name, unit, row, y),
        devianceCell(e.name, unit, next, y));
    }), 3, true));
    const table = h('table', { class: 'logistics-compact-table' },
      h('caption', { class: 'visually-hidden' }, `${label} stocks for ${countryName} in ${y}`),
      h('colgroup', null, h('col', { class: 'log-equip-col' }), h('col', { class: 'log-stock-col' }), h('col', { class: 'log-change-col' })),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, label.toUpperCase()), h('th', { scope: 'col' }, 'STOCK ', h('span', null, String(y))),
        h('th', { scope: 'col' }, 'EXPECTED DEVIANCE ', h('span', null, `→ ${y + 1}`)))),
      bodies);
    const totals = [...catTotals.values()];
    return h('div', null,
      totals.length ? h('div', { class: 'change-summary-strip' }, totals.map(t => h('div', null,
        h('span', null, `${t.cat.name} total`), h('strong', null, fmt(t.stock), ' ', h('small', null, `${[...t.units].join(' / ')} · ${signedCompact(t.next)} expected by ${y + 1}`))))) : null,
      h('div', { class: 'logistics-table-help' }, h('span', null, `HOVER A STOCK FOR ${y - 1}→${y} · A DEVIANCE FOR ${y}→${y + 1}`), h('span', null, `${planned.length} ITEMS`), h('span', null, 'VALUES IN NATIVE UNITS')),
      h('div', { class: 'logistics-table-layout' }, table));
  }

  function resourceTable() {
    const planned = available.filter(r => logistics.resourcePlans.some(p => p.resourceId === r.id));
    if (!planned.length) return h('div', { class: 'empty-mini' }, 'No resource plans for this country.');
    return h('div', { class: 'logistics-table-layout' }, h('table', { class: 'logistics-compact-table' },
      h('caption', { class: 'visually-hidden' }, `Resource stocks for ${countryName} in ${y}`),
      h('colgroup', null, h('col', { class: 'log-equip-col' }), h('col', { class: 'log-stock-col' }), h('col', { class: 'log-change-col' })),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'RESOURCE'), h('th', { scope: 'col' }, 'STOCK ', h('span', null, String(y))),
        h('th', { scope: 'col' }, 'EXPECTED DEVIANCE ', h('span', null, `→ ${y + 1}`)))),
      h('tbody', null, planned.map(r => {
        const row = resourceRow(logistics, r.id, y);
        const next = resourceRow(logistics, r.id, y + 1);
        const unit = unitOf(r);
        const plan = logistics.resourcePlans.find(p => p.resourceId === r.id);
        return h('tr', { class: 'logistics-equipment-row' },
          h('td', null, h('span', { class: 'equipment-primary-name' }, r.name),
            h('span', { class: 'equipment-inline-unit' }, `${unit} · ${r.incomeLabel}: ${withUnit(compact(plan.annualIncome), unit)} · ${r.usageLabel}: ${withUnit(compact(plan.annualUsage), unit)}`)),
          stockCell(r.name, unit, row, y),
          devianceCell(r.name, unit, next, y));
      }))));
  }

  // Effects table for the current sub-tab: only effects that change assets of that type, one thin row each,
  // divided into directive global, directive linked, global, linked (and country effects, which only target
  // equipment, on the Equipment tab). Directive divisions start open; the others start collapsed.
  function effectsTable() {
    const targetDomain = isEq ? 'Equipment' : 'Resource';
    const global = logistics.globalEffects.filter(e => isActive(e, y) && e.targetDomain === targetDomain && (isEq ? e.equipmentIds : e.resourceIds).some(id => ids.has(id)));
    const linked = (logistics.linkedEffects || []).filter(e => isActive(e, y) && e.targetDomain === targetDomain && ids.has(e.targetId));
    const own = isEq ? logistics.individualEffects.filter(e => isActive(e, y) && ids.has(e.equipmentId)) : [];
    const eqName = id => sc.equipment.find(e => e.id === id)?.name;
    const resName = id => sc.resourceTypes.find(r => r.id === id)?.name;
    const valueText = (mode, v) => mode === 'Percent' ? `${signed(v)}%` : signed(v);
    const years = e => e.fromYear == null && e.toYear == null ? 'All years' : `${e.fromYear ?? '…'} – ${e.toYear ?? 'until removed'}`;
    const nameCell = e => h('td', null, h('span', { class: 'equipment-primary-name' }, e.name),
      e.description ? h('span', { class: 'equipment-inline-unit effect-desc', title: e.description }, e.description) : null);
    const change = (mode, v, stage) => h('td', null, h('span', { class: changeClass(v) }, valueText(mode, v)), h('span', { class: 'equipment-inline-unit' }, `Stage ${stage}`));
    const globalRow = e => h('tr', { class: 'logistics-equipment-row' }, nameCell(e),
      change(e.valueMode, e.value, e.stage),
      h('td', null, (e.targetDomain === 'Resource' ? e.resourceIds.filter(id => ids.has(id)).map(resName) : e.equipmentIds.filter(id => ids.has(id)).map(eqName)).filter(Boolean).join(', ') || '—'),
      h('td', { class: 'effect-years' }, years(e)));
    const linkedRow = e => h('tr', { class: 'logistics-equipment-row' }, nameCell(e),
      h('td', null, e.sources.map(x => h('span', { class: 'effect-source' }, `${x.mode === 'Percent' ? `${signed(x.factor)}%` : `×${fmt(x.factor)}`} ${assetName(x.domain, x.id)} ${x.measure === 'Stock' ? 'stock' : 'change'}`,
        h('span', { class: 'equipment-inline-unit' }, `Stage ${x.stage}`)))),
      h('td', null, assetName(e.targetDomain, e.targetId)),
      h('td', { class: 'effect-years' }, years(e)));
    const ownRow = e => h('tr', { class: 'logistics-equipment-row' }, nameCell(e),
      change(e.kind, e.value, e.stage), h('td', null, eqName(e.equipmentId) || '—'), h('td', { class: 'effect-years' }, years(e)));
    const groups = [
      ['Directive · global effects', global.filter(e => e.fromDirective), globalRow, true],
      ['Directive · linked effects', linked.filter(e => e.fromDirective), linkedRow, true],
      ['Global effects', global.filter(e => !e.fromDirective), globalRow, false],
      ['Linked effects', linked.filter(e => !e.fromDirective), linkedRow, false],
      ...(isEq ? [['Country effects', own, ownRow, false]] : [])
    ].filter(([, list]) => list.length);
    const count = groups.reduce((n, [, list]) => n + list.length, 0);
    return h('section', { class: 'logistics-effects', 'aria-label': 'Active effects' },
      h('div', { class: 'section-heading' }, h('h3', null, 'Effects'), h('span', { class: 'section-count' }, `ACTIVE IN ${y} · ${count}`)),
      count ? h('div', { class: 'logistics-table-layout effects-table-layout' }, h('table', { class: 'logistics-compact-table effects-compact-table' },
        h('caption', { class: 'visually-hidden' }, `Effects on ${label.toLowerCase()} active for ${countryName} in ${y}`),
        h('colgroup', null, h('col', { class: 'fx-name-col' }), h('col', { class: 'fx-change-col' }), h('col', { class: 'fx-target-col' }), h('col', { class: 'fx-years-col' })),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'EFFECT'), h('th', { scope: 'col' }, 'CHANGE'), h('th', { scope: 'col' }, 'APPLIES TO'), h('th', { scope: 'col' }, 'YEARS'))),
        groups.map(([groupLabel, list, row, open]) => groupBody(`effects|${domain}|${groupLabel}`, groupLabel, list.map(row), 4, open, list.length))))
        : h('div', { class: 'empty-mini' }, `No effects on ${label.toLowerCase()} are active in ${y}.`));
  }

  return h('div', { class: 'logistics-grid with-effects' },
    h('div', { class: 'logistics-main' },
      h('div', { class: 'section-heading' }, h('h3', null, label),
        h('span', { class: 'section-count' }, `${countryName.toUpperCase()} · ${y}${isEq ? '' : ' · INCOME − USAGE'}`)),
      isEq ? equipmentTable() : resourceTable(),
      h('p', { class: 'logistics-footnote' }, 'Expected deviance is the projected stock change from this year to the next; hover a stock for how it changed since last year. Each year applies step 1 effects to the planned annual change, then step 2 effects to that result, and adds it to the previous stock together with any step 3 stockpile effects. Linked effects take their value from other assets in the same year. Manager overrides replace a year\'s stock outright.')),
    effectsTable());
}
