// Management site (manage.*): the 05 Review Board design (Designs/03-WORKBENCH BRANCH ADMIN PORT/05-review-board),
// connected to the server. The markup and class names follow the design's render.js one to one; css/manage.css
// is the design's stylesheet. Every action saves through the API and redraws from the server's answer, so a
// change is never shown as applied unless it was saved.
import { forceRegister } from '../forces.js';
import { h, append, clear, run, toast, modal } from '../dom.js';
import { equipmentRow, resourceRow, isActive } from '../calc.js';
import { api } from '../api.js';
import { siteLink } from '../site.js';
import { LAYER_ENTRIES, renderMap } from './map.js';
import { prefs } from '../prefs.js';
import { tagsEditor } from '../tags-editor.js';
import { assetRegister, countryStockRow } from './logistics.js';
import { assetType, assetsFor, assetGroups, countryAssetEffects } from '../assets.js';

// ------------------------------------------------------------------ sections (order and groups as in the design)
const SECTION_LIST = [
  ['board', 'Review board', 'Every directive from submission to an applied effect.'],
  ['inbox', 'Inbox', 'Directives awaiting a ruling: read each one and rule on it. Delegates never see directives.'],
  ['directives', 'Directives', 'Directives handed in on paper, recorded by the academic team, and the ruling given to each one. Delegates never see them.'],
  ['profile', 'Country files', 'One country at a glance: its equipment and resources as delegates see them, and its directives.'],
  ['settings', 'Scenario', 'Select a country on the map to open its file.'],
  ['countries', 'Countries', 'Countries delegates unlock with a password.'],
  ['allocations', 'Allocations', 'Delegate positions and the country each belongs to. Directives are written by allocations.'],
  ['dates', 'Dates', 'Timeline dates that drive the map slider. The year of each date is added automatically.'],
  ['assets', 'Assets', 'Equipment and resource types used in Stock Management.'],
  ['plans', 'Stock Management', 'Per-country plans, effects and overrides, by asset type.'],
  ['effects', 'Global effects', 'Effects that apply to many countries at once, including those recorded with directives.'],
  ['deployed', 'Deployed troops', 'Country division types and deployed divisions.'],
  ['armies', 'Army', 'Manage the divisions of each country’s army.'],
  ['linked', 'Linked effects', 'Effects driven by other assets in the same year.']
];
const GROUPS = [
  ['properties', 'Properties', ['settings', 'countries', 'allocations', 'dates']],
  ['directive', 'Directive', ['board', 'inbox', 'directives', 'profile']],
  ['stock', 'Stock Management', ['assets', 'plans', 'effects', 'linked']],
  ['warfare', 'Warfare', ['deployed', 'armies']]
];
export const MANAGE_SECTIONS = SECTION_LIST.map(s => s[0]);
const DEFAULT_HOME = 'board';

const ICON = {
  inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z'],
  directives: ['M7 3h7l5 5v13H7z', 'M14 3v5h5M10 13h6M10 17h6'],
  board: [['rect', { x: 3, y: 4, width: 5, height: 16, rx: 1.5 }], ['rect', { x: 10, y: 4, width: 5, height: 10, rx: 1.5 }], ['rect', { x: 17, y: 4, width: 4, height: 13, rx: 1.5 }]],
  profile: ['M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1', ['circle', { cx: 12, cy: 8, r: 4 }]],
  settings: [['circle', { cx: 12, cy: 12, r: 3 }], 'M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1'],
  countries: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
  allocations: ['M15 21v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1', ['circle', { cx: 9, cy: 8, r: 4 }], 'M19 8v6M22 11h-6'],
  dates: [['circle', { cx: 12, cy: 12, r: 9 }], 'M12 7v5l3 2'],
  layers: ['M12 3 2 8l10 5 10-5-10-5Z', 'm2 13 10 5 10-5'],
  assets: ['M12 2 3 7v10l9 5 9-5V7l-9-5Z', 'M3 7l9 5 9-5M12 12v10'],
  deployed: ['M5 21V4l12 4-12 4'], armies: ['M4 6h16M4 12h16M4 18h16'],
  plans: ['M4 20h16', 'M6 16V9M11 16V5M16 16v-4'],
  effects: [['circle', { cx: 12, cy: 12, r: 9 }], 'M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
  linked: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
  pen: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z', ['circle', { cx: 12, cy: 12, r: 3 }]],
  chevron: ['m9 6 6 6-6 6'],
  // Account workspace (views/workspace.js)
  key: [['circle', { cx: 8, cy: 15, r: 4 }], 'm10.8 12.2 9.2-9.2M16 7l3 3M14 9l2 2'],
  sliders: ['M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0', ['circle', { cx: 16, cy: 6, r: 2 }], ['circle', { cx: 10, cy: 12, r: 2 }], ['circle', { cx: 18, cy: 18, r: 2 }]],
  grid: [['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1.5 }]],
  users: ['M16 21v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1', ['circle', { cx: 9, cy: 8, r: 4 }], 'M22 21v-1a4 4 0 0 0-3-3.87M16 4.13a4 4 0 0 1 0 7.75'],
  shield: ['M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z']
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(key) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ class: 'ico', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  for (const part of ICON[key]) {
    const [tagName, attrs] = typeof part === 'string' ? ['path', { d: part }] : part;
    const el = document.createElementNS(NS, tagName);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.append(el);
  }
  return svg;
}

const STATUS = {
  submitted: ['Submitted', 'info'], review: ['In review', 'warn'], approved: ['Approved · needs effect', 'accent'],
  applied: ['Effect applied', 'ok'], rejected: ['Rejected', 'muted']
};
// What each status flag means for the directive's effects.
const STATUS_TEXT = {
  submitted: 'Recorded, not reviewed yet. Its effects are saved as drafts and change nothing.',
  review: 'Under review. Its effects are saved as drafts and change nothing.',
  approved: 'Approved. Its effects are drafts until the directive is flagged "Effect applied".',
  applied: 'Its effects change the countries\' numbers in the years they cover.',
  rejected: 'Rejected. Its effects are kept as drafts and change nothing.'
};

// ------------------------------------------------------------------ formatting (en-GB, as in the design)
const nf = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const cf = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
const fmt = n => n === '' || n == null || Number.isNaN(n) ? '' : nf.format(n);
const compact = n => n == null || Number.isNaN(n) ? '—' : cf.format(n);
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const signedC = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + compact(Math.abs(n));
const stamp = s => {
  if (!s) return 'Not set';
  const d = new Date(s + ':00Z');
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) + (s.endsWith('T00:00') ? '' : ' · ' + s.slice(11));
};
// Real time of a submission or log entry: "18:05" today, "26 Nov 18:05" before.
const clockTime = utc => {
  const d = new Date(utc);
  if (Number.isNaN(d.getTime())) return '';
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${t}`;
};
const range = (a, b) => a == null && b == null ? 'All years' : `${a ?? '…'} – ${b ?? 'until removed'}`;
const code = d => `D-${String(d.id).padStart(3, '0')}`;
const fxValue = e => e.valueMode === 'Percent' ? signed(e.value) + '%' : signedC(e.value);
export const initials = name => {
  const parts = String(name || '?').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || '?').slice(0, 2)).toUpperCase();
};
const byName = (a, b) => a.name.localeCompare(b.name);
const numOrNull = v => (v === '' || v == null ? null : Number(v));

// ------------------------------------------------------------------ building blocks (class names are the design's contract)
export const btn = (label, cls = '', onclick, attrs = {}) => h('button', { type: 'button', class: `btn ${cls}`.trim(), onclick, ...attrs }, label);
export const go = (label, href, cls = '') => h('a', { class: `btn ${cls}`.trim(), href }, label);
export const tag = (label, cls = '') => h('span', { class: `tag ${cls}`.trim() }, label);
const statusTag = s => tag(STATUS[s][0], STATUS[s][1]);
export function panel(title, body, { count, actions, hint, cls = '', label } = {}) {
  return h('section', { class: `panel ${cls}`.trim(), 'aria-label': label },
    h('header', { class: 'panel-head' }, h('h2', null, title), count != null ? h('span', { class: 'count' }, String(count)) : null,
      actions ? h('div', { class: 'panel-actions' }, actions) : null),
    hint ? h('p', { class: 'hint' }, hint) : null,
    body);
}
export const table = (heads, rows, cls = '') => h('div', { class: 'table-wrap' }, h('table', { class: `table ${cls}`.trim() },
  h('thead', null, h('tr', null, heads.map(hd => h('th', hd?.num ? { class: 'num' } : null, hd?.label ?? hd)))), h('tbody', null, rows)));
export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('small', { class: 'field-hint' }, hint) : null);
// A field around a group of controls (chips, segmented): a div, so labels are not nested.
const group = (label, control, hint) => h('div', { class: 'field', role: 'group', 'aria-label': label }, h('span', { class: 'field-label' }, label), control, hint ? h('small', { class: 'field-hint' }, hint) : null);
const sel = (opts, value, attrs = {}) => h('select', attrs, opts.map(o => {
  const v = String(o.value ?? o);
  return h('option', { value: v, selected: v === String(value ?? '') }, String(o.label ?? o));
}));
const actions = (...b) => h('td', { class: 'actions' }, h('div', { class: 'row-btns' }, b));
const stat = (label, value, sub) => h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, label), h('strong', { class: 'stat-value' }, value), sub ? h('span', { class: 'stat-sub' }, sub) : null);
export const segmented = (name, opts, value, attrs = {}) => h('div', { class: 'segmented', role: 'radiogroup', ...attrs }, opts.map(([v, l]) =>
  h('label', null, h('input', { type: 'radio', name, value: String(v), checked: String(v) === String(value) }), h('span', null, l))));
// Match the server's limits on goals (with sub-goals) and authors per directive.
const MAX_GOALS = 40;
const MAX_AUTHORS = 12;
const MAX_SOURCES = 20;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const SOURCE_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.csv';
const fileSize = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`;
const chip = (label, value, checked, attrs = {}) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: String(value), checked, ...attrs }), h('span', null, label));
const check = (label, checked, attrs = {}) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked, ...attrs }), h('span', null, label));
export const empty = (...kids) => h('div', { class: 'empty' }, kids);

export async function renderManage(ctx) {
  const slug = ctx.slug;
  const base = `#/s/${encodeURIComponent(slug)}`;
  const href = (section, arg) => `${base}/${section}${arg != null && arg !== '' ? '/' + encodeURIComponent(arg) : ''}`;
  let A = await api.admin(slug);
  // The start page comes from the account's preferences.
  const HOME = SECTION_LIST.some(s => s[0] === prefs().home) ? prefs().home : DEFAULT_HOME;
  let key = HOME, arg = null, lastKey = null;

  // ---------------------------------------------------------------- data helpers
  const country = id => A.countries.find(c => c.id === id);
  const countryName = id => country(id)?.name ?? '?';
  const sorted = () => [...A.countries].sort(byName);
  const scopedName = asset => asset.name + (asset.countryId != null ? ' (' + countryName(asset.countryId) + ' only)' : '');
  const equipmentName = id => A.equipment.find(e => e.id === id)?.name ?? '?';
  const resourceName = id => A.resourceTypes.find(r => r.id === id)?.name ?? '?';
  const assetName = (domain, id) => domain === 'Resource' ? resourceName(id) : equipmentName(id);
  const targetNames = e => (e.targetDomain === 'Resource' ? e.resourceIds.map(resourceName) : e.equipmentIds.map(equipmentName));
  const dir = a => { const m = /^(?:D-)?0*(\d+)$/i.exec(String(a ?? '')); return m ? A.directives.find(d => d.id === Number(m[1])) : undefined; };
  const pending = () => A.directives.filter(d => d.status === 'submitted' || d.status === 'review');
  const newestFirst = list => [...list].sort((a, b) => b.submittedUtc.localeCompare(a.submittedUtc));
  // A directive's effects, global and linked, applied or still drafts.
  const effectsOf = d => [...A.globalEffects.filter(e => e.directiveId === d.id).map(e => ({ kind: 'Global', e })),
    ...A.linkedEffects.filter(e => e.directiveId === d.id).map(e => ({ kind: 'Linked', e }))];
  const member = id => A.team.find(t => t.id === id);
  const avatar = id => { const m = member(id); return m ? h('b', { class: 'avatar', title: m.username }, initials(m.username)) : null; };
  const years = () => A.years.map(y => y.year);
  const sYear = () => A.session.year ?? null;
  const nextYear = () => { const ys = years(); return sYear() == null ? ys[0] : ys.find(y => y > sYear()); };
  const yearOptions = (extra = []) => [...new Set([...years(), ...extra.filter(v => v != null)])].sort((a, b) => a - b);

  // A country's logistics (calc.js input): applied effects only, the same data delegates' Assets page uses.
  const logisticsFor = (cid, extra) => {
    const own = list => list.filter(r => r.countryId === cid);
    return { countryId: cid, plans: own(A.plans), individualEffects: own(A.individualEffects), stockOverrides: own(A.stockOverrides),
      resourcePlans: own(A.resourcePlans), resourceOverrides: own(A.resourceOverrides),
      globalEffects: [...countryAssetEffects(A, cid, 'globalEffects').filter(e => !e.isDraft), ...(extra ? [extra] : [])],
      linkedEffects: countryAssetEffects(A, cid, 'linkedEffects').filter(e => !e.isDraft) };
  };

  // ---------------------------------------------------------------- saving
  // Every mutation: run on the server, then reload the scenario and redraw. Errors show as a toast.
  const refresh = async (preserveMap = false) => {
    const before = A;
    A = await api.admin(slug); drawChrome();
    for (const count of main.querySelectorAll('[data-scenario-count]')) count.textContent = String(A[count.dataset.scenarioCount].length);
    // Redraw the scenario map in place to preserve zoom and position.
    if (key === 'settings' && A.years.some(y => y.year === layerYear) &&
      A.settings.title === before.settings.title && A.settings.coverage === before.settings.coverage &&
      (preserveMap === true || ['countries', 'dates', 'markers', 'equipment', 'resourceTypes', 'mapLayers'].every(k => A[k].length === before[k].length)) && redrawMap()) return;
    draw({ keepScroll: true });
  };
  const act = (button, fn, message) => run(button, async () => { const r = await fn(); await refresh(); return r ?? true; }, message);
  const save = (button, collection, record, message) => act(button, () => api.save(slug, collection, record), message);
  async function confirmDelete(label, extra = '') {
    return modal('Confirm deletion', close => h('div', { class: 'form-stack' },
      h('p', { class: 'hint' }, `Delete ${label}?${extra ? ' ' + extra : ''} This cannot be undone.`),
      h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), btn('Delete', 'danger-solid', () => close(true)))));
  }
  const remove = async (collection, keyFields, label, extra) => {
    if (!await confirmDelete(label, extra)) return false;
    return !!await act(null, () => api.remove(slug, collection, keyFields), 'Deleted.');
  };

  // ---------------------------------------------------------------- shell (design index.html)
  const nav = h('nav', { class: 'nav', 'aria-label': 'Management sections' });
  const jump = h('input', { type: 'search', placeholder: 'Jump to…', autocomplete: 'off' });
  const noMatch = h('p', { class: 'no-match', hidden: true }, 'No section matches.');
  const crumbScenario = h('span'), crumbHere = h('span', { class: 'here' });
  const clock = h('span', { class: 'clock', title: 'In-game date' });
  const saved = h('span', { class: 'saved', title: 'Saved scenario revision' });
  const title = h('h1'), desc = h('p', { class: 'desc' });
  const titleField = h('div', { class: 'scenario-title-field' });
  const main = h('main', { id: 'main', class: 'main', tabindex: '-1' });

  const who = whoMenu();
  // The rail can be widened to show section names. The choice is the account's "Sidebar" preference, so the
  // arrow saves it; if saving fails the rail switches back.
  let railOpen = prefs().sidebar === 'expanded';
  const railToggle = h('button', { type: 'button', class: 'rail-btn rail-toggle', onclick: async () => {
    const was = railOpen;
    setRail(!was);
    try { const { user } = await api.savePrefs({ sidebar: railOpen ? 'expanded' : 'collapsed' }); ctx.setUser?.(user); }
    catch (e) { setRail(was); toast(`The sidebar setting was not saved: ${e.message}`, 'error'); }
  } }, icon('chevron'), h('span', { class: 'rail-text' }, 'Collapse'));
  const shell = h('div', { class: 'shell' },
    h('aside', { class: 'sidebar' }, h('div', { class: 'sidebar-card' },
      h('a', { class: 'brand', href: href(HOME) }, h('img', { src: 'images/favicon.png', alt: 'MUN Crisis Hub management' })),
      nav,
      h('div', { class: 'sidebar-foot' },
        siteLink(false, base, { class: 'rail-btn', title: 'View the public site', 'aria-label': 'View the public site' }, icon('eye'), h('span', { class: 'rail-text' }, 'Public site')),
        railToggle,
        who.el))),
    h('div', { class: 'work' },
      h('header', { class: 'bar' },
        h('span', { class: 'crumb' }, h('img', { class: 'bar-mark', src: 'images/mch-wordmark-dark.png', alt: '' }), crumbScenario, ' ', h('i', null, '/'), ' ', crumbHere),
        h('label', { class: 'jump' }, h('span', { class: 'sr' }, 'Jump to section'), jump, h('kbd', null, 'Ctrl K')),
        h('span', { class: 'bar-right' }, clock, saved)),
      noMatch,
      h('div', { class: 'page-head' }, title, desc),
      main));

  function setRail(open) {
    railOpen = open;
    shell.classList.toggle('rail-open', open);
    railToggle.setAttribute('aria-expanded', String(open));
    railToggle.setAttribute('aria-label', open ? 'Collapse the sidebar' : 'Expand the sidebar');
    railToggle.title = open ? 'Collapse the sidebar' : 'Expand the sidebar';
  }
  setRail(railOpen);

  function whoMenu() {
    const u = ctx.user;
    const button = h('button', { class: 'who-btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `Account menu for ${u.username}` },
      h('span', { class: 'who' }, h('b', { title: u.username }, initials(u.username))));
    const item = el => { el.setAttribute('role', 'menuitem'); el.classList.add('who-item'); return el; };
    const menu = h('div', { class: 'who-menu', role: 'menu', hidden: true },
      h('p', { class: 'who-name' }, h('strong', null, u.username), h('small', null, u.role === 'SiteAdmin' ? 'Site administrator' : 'Scenario manager')),
      item(h('a', { href: '#/account' }, 'Account settings')),
      item(h('a', { href: '#/account/preferences' }, 'Preferences')),
      item(siteLink(false, base, null, 'Open public site')),
      item(h('a', { href: '#/' }, 'Switch scenario')),
      item(h('button', { type: 'button', onclick: e => ctx.logout(e) }, 'Sign out')));
    const items = () => [...menu.querySelectorAll('[role=menuitem]')];
    const close = () => { menu.hidden = true; button.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); };
    const outside = e => { if (!wrap.contains(e.target)) close(); };
    const open = () => { menu.hidden = false; button.setAttribute('aria-expanded', 'true'); document.addEventListener('pointerdown', outside, true); items()[0].focus(); };
    button.addEventListener('click', () => (menu.hidden ? open() : close()));
    menu.addEventListener('click', e => { if (e.target.closest('[role=menuitem]')) close(); });
    menu.addEventListener('keydown', e => {
      const list = items(), i = list.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); close(); button.focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus(); }
      else if (e.key === 'Tab') close();
    });
    const wrap = h('div', { class: 'who-wrap' }, button, menu);
    return { el: wrap, close };
  }

  const collapsedGroups = new Set();
  const groupStorageKey = id => JSON.stringify(['manage-sidebar', ctx.user.id ?? ctx.user.username, slug, id]);
  try {
    for (const [id] of GROUPS) {
      if (localStorage.getItem(groupStorageKey(id)) === 'collapsed') collapsedGroups.add(id);
    }
  } catch { toast('Sidebar preferences could not be loaded.', 'error'); }

  function drawChrome() {
    const n = pending().length;
    clear(nav);
    for (const [id, name, sections] of GROUPS) {
      const toggle = h('button', { type: 'button', class: 'nav-group-toggle', 'aria-expanded': String(!collapsedGroups.has(id)),
        onclick: () => {
          if (collapsedGroups.has(id)) collapsedGroups.delete(id);
          else collapsedGroups.add(id);
          toggle.setAttribute('aria-expanded', String(!collapsedGroups.has(id)));
          filterNav();
          try { localStorage.setItem(groupStorageKey(id), collapsedGroups.has(id) ? 'collapsed' : 'expanded'); }
          catch { toast('Sidebar preference could not be saved.', 'error'); }
        }
      }, name);
      nav.append(toggle);
      for (const k of sections) {
        const [, label] = SECTION_LIST.find(section => section[0] === k);
        nav.append(h('a', { class: 'nav-link', href: href(k), title: label, 'data-group': id, 'data-key': k, 'data-label': label }, icon(k), h('span', { class: 'nav-label' }, label),
          (k === 'inbox' || k === 'board') && n ? h('span', { class: 'nav-badge', 'aria-label': `${n} awaiting ruling` }, String(n)) : null));
      }
    }
    filterNav();
    crumbScenario.textContent = ctx.data.name;
    clock.textContent = A.session.date ? stamp(A.session.date) : 'Clock not set';
    saved.textContent = `rev ${A.revision}`;
  }

  const S = {};

  // ---------------------------------------------------------------- Directives (desk) and the shared directive body
  let dirFilter = 'open';
  const dirFilters = [['open', 'Awaiting'], ['ruled', 'Ruled'], ['all', 'All']];
  const filtered = () => newestFirst(A.directives.filter(d => dirFilter === 'all' || (dirFilter === 'open') === ['submitted', 'review'].includes(d.status)));

  // `full` (the preview) also shows References and Sources when a directive has none.
  const directiveBody = (d, full = false) => [
    h('p', { class: 'eyebrow' }, `${code(d)} · ${d.type} directive${d.gameDate ? ` · ${stamp(d.gameDate)}` : ''}`),
    h('h2', { class: 'doc-title' }, d.title),
    h('dl', { class: 'doc-meta' },
      h('div', null, h('dt', null, 'From'), h('dd', null, `Delegation of ${countryName(d.countryId)}`)),
      h('div', null, h('dt', null, 'Recorded'), h('dd', null, h('span', { class: 'mono' }, clockTime(d.submittedUtc)), d.submittedBy ? [' ', avatar(d.submittedBy)] : null)),
      h('div', null, h('dt', null, 'Co-signed'), h('dd', null, d.cosigners?.length ? d.cosigners.map(c => c.name).join(', ') : d.cosignIds.length ? d.cosignIds.map(countryName).join(', ') : 'None')),
      h('div', null, h('dt', null, 'Status'), h('dd', null, statusTag(d.status), d.reviewerId ? [' ', avatar(d.reviewerId)] : null)),
      reviewersOf(d).length ? h('div', null, h('dt', null, 'Reviewed by'), h('dd', null, reviewersOf(d).join(', '))) : null),
    authorsOf(d).length ? h('div', { class: 'doc-authors' }, h('h3', { class: 'doc-sub' }, authorsOf(d).length > 1 ? 'Authors' : 'Author'), authorsView(d)) : null,
    h('h3', { class: 'doc-sub' }, 'Goals'),
    goalsView(goalsOf(d)),
    d.asks ? h('div', { class: 'asks' }, h('span', { class: 'field-label' }, 'Outcome the delegation asks for'), h('p', null, d.asks)) : null,
    referencesView(d, full),
    sourcesView(d, full)
  ];

  // Other directives this one refers to, and the ones that refer to it.
  const refLink = x => dirLink(x, { class: 'ref-link' }, h('span', { class: 'mono' }, code(x)), h('span', null, x.title));
  // A link to a directive: a plain click opens its preview (Edit there opens the editor); Ctrl/Cmd/Shift-click and
  // middle-click still follow `target` (the Inbox by default) in a new tab or window.
  function dirLink(x, attrs, ...children) {
    const { target = href('inbox', code(x)), ...rest } = attrs || {};
    return h('a', { ...rest, href: target, onclick: e => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      // After this click finishes, so a preview it came from has closed first.
      setTimeout(() => editDirective(x, true));
    } }, children);
  }
  function referencesView(d, full = false) {
    const out = (d.references ?? []).map(id => dir(id)).filter(Boolean);
    const back = A.directives.filter(x => (x.references ?? []).includes(d.id));
    if (!out.length && !back.length && !full) return null;
    return h('div', { class: 'doc-refs' },
      out.length ? [h('h3', { class: 'doc-sub' }, 'References'), h('ul', { class: 'ref-list' }, out.map(x => h('li', null, refLink(x))))]
        : full ? [h('h3', { class: 'doc-sub' }, 'References'), h('p', { class: 'muted' }, 'None')] : null,
      back.length ? [h('h3', { class: 'doc-sub' }, 'Referenced by'), h('ul', { class: 'ref-list' }, back.map(x => h('li', null, refLink(x))))] : null);
  }
  // Attached images and documents. Images show as thumbnails; documents as a link with the file type.
  function sourcesView(d, full = false) {
    const list = d.sources ?? [];
    if (!list.length && !full) return null;
    return h('div', { class: 'doc-sources' }, h('h3', { class: 'doc-sub' }, 'Sources'),
      list.length ? h('ul', { class: 'src-list' }, list.map(x => sourceItem(x))) : h('p', { class: 'muted' }, 'None'));
  }

  // Delegates hand directives in on paper; the academic team types them in here. Directives and rulings stay
  // on the manage site: the server never sends them to delegates.
  // Goals are a flat list of { text, depth }; older directives stored plain strings (depth 0).
  const goalsOf = d => (d?.clauses ?? []).map(g => typeof g === 'string' ? { text: g, depth: 0 } : g);
  const authorsOf = d => d?.authors ?? [];
  const reviewersOf = d => d?.reviewers ?? [];
  const legacyType = { Military: 'War', Intelligence: 'Covert' };
  // Nests the flat list into <ol> levels: 1. 2. 3., then a) b), then i. ii.
  function goalsView(goals) {
    const root = h('ol', { class: 'clauses goals-view' });
    const stack = [root];
    let last = null;
    for (const g of goals) {
      while (stack.length - 1 > g.depth) stack.pop();
      if (stack.length - 1 < g.depth && last) { const ol = h('ol', { class: `goals-sub depth-${stack.length}` }); last.append(ol); stack.push(ol); }
      last = h('li', null, g.text);
      stack[stack.length - 1].append(last);
    }
    return root;
  }
  const authorsView = d => {
    const list = authorsOf(d);
    const names = h('p', { class: 'authors-names' }, list.map((a, i) => [i ? ', ' : '', a.name, d.showShares ? h('span', { class: 'mono muted' }, ` ${a.share}%`) : null]));
    if (!d.showShares) return names;
    return [names, h('div', { class: 'share-bar', role: 'img', 'aria-label': list.map(a => `${a.name} ${a.share}%`).join(', ') },
      list.map((a, i) => h('span', { class: `tone-${i % 6}`, style: `flex: ${a.share} 1 0`, title: `${a.name} · ${a.share}%` })))];
  };

  // Word-style numbered list: Enter starts the next goal, Tab makes it a sub-goal, Shift+Tab lifts it back,
  // Backspace at the start of a sub-goal lifts it, at the start of a goal merges it into the one above.
  const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
  const GOAL_MARK = [n => `${n}.`, n => `${String.fromCharCode(96 + ((n - 1) % 26) + 1)})`, n => `${ROMAN[n - 1] ?? n}.`];
  // note: an optional line pinned to the bottom of the box (the typing help).
  function goalsEditor(initial, note) {
    const list = h('div', { class: 'goals-list' });
    const box = h('div', { class: 'goals-editor' }, list, note ? h('small', { class: 'goals-note' }, note) : null);
    const items = [];
    const grow = ta => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; };
    const renumber = () => {
      const counters = [0, 0, 0];
      items.forEach((it, i) => {
        it.depth = Math.max(0, Math.min(it.depth, i ? items[i - 1].depth + 1 : 0));
        counters[it.depth]++; for (let k = it.depth + 1; k < counters.length; k++) counters[k] = 0;
        it.mark.textContent = GOAL_MARK[it.depth](counters[it.depth]);
        it.row.style.setProperty('--depth', it.depth);
        it.ta.placeholder = it.depth ? 'Sub-goal' : i ? 'Next goal' : 'e.g. Expand steel output in the northern provinces';
        it.ta.setAttribute('aria-label', `${it.depth ? 'Sub-goal' : 'Goal'} ${it.mark.textContent}`);
      });
    };
    const focusAt = (it, pos) => { it.ta.focus(); const p = pos ?? it.ta.value.length; it.ta.setSelectionRange(p, p); };
    const remove = it => { items.splice(items.indexOf(it), 1); it.row.remove(); };
    const add = (text, depth, after) => {
      const ta = h('textarea', { rows: 1, maxlength: 600, class: 'goal-input' });
      ta.value = text;
      const it = { ta, depth, mark: h('span', { class: 'goal-mark mono', 'aria-hidden': 'true' }), row: null };
      it.row = h('div', { class: 'goal-row' }, it.mark, ta);
      items.splice(after ? items.indexOf(after) + 1 : items.length, 0, it);
      if (after) after.row.after(it.row); else list.append(it.row);
      ta.addEventListener('input', () => grow(ta));
      ta.addEventListener('paste', e => {
        // Pasting several lines makes one goal per line; any typed numbering is dropped.
        const lines = (e.clipboardData?.getData('text') ?? '').split(/\r?\n/).map(x => x.replace(/^\s*(\d+|[a-z]|[ivx]+)\s*[.)]\s+/i, '').trim()).filter(Boolean);
        if (lines.length < 2) return;
        e.preventDefault();
        ta.setRangeText(lines[0], ta.selectionStart, ta.selectionEnd, 'end'); grow(ta);
        let prev = it;
        for (const l of lines.slice(1, 1 + Math.max(0, MAX_GOALS - items.length))) { prev = add(l, it.depth, prev); grow(prev.ta); }
        renumber(); focusAt(prev);
      });
      ta.addEventListener('keydown', e => {
        const i = items.indexOf(it);
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.isComposing) {
          e.preventDefault();
          // Enter on an empty sub-goal lifts it a level, as in Word; on an empty goal it does nothing.
          if (!ta.value.trim()) { if (it.depth) { it.depth--; renumber(); } return; }
          if (items.length >= MAX_GOALS) { toast(`A directive can have at most ${MAX_GOALS} goals and sub-goals.`, 'error'); return; }
          const rest = ta.value.slice(ta.selectionEnd).trimStart();
          ta.value = ta.value.slice(0, ta.selectionStart).trimEnd(); grow(ta);
          const next = add(rest, it.depth, it); renumber(); grow(next.ta); focusAt(next, 0);
        } else if (e.key === 'Tab' && !e.shiftKey && i > 0 && it.depth < Math.min(2, items[i - 1].depth + 1)) {
          e.preventDefault(); it.depth++; renumber();
        } else if (e.key === 'Tab' && e.shiftKey && it.depth > 0) {
          e.preventDefault(); it.depth--; renumber();
        } else if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0) {
          if (it.depth) { e.preventDefault(); it.depth--; renumber(); }
          else if (i > 0) {
            e.preventDefault();
            const prev = items[i - 1], pos = prev.ta.value.length;
            prev.ta.value += ta.value; grow(prev.ta); remove(it); renumber(); focusAt(prev, pos);
          }
        } else if (e.key === 'ArrowUp' && i > 0 && ta.selectionStart === 0 && ta.selectionEnd === 0) { e.preventDefault(); focusAt(items[i - 1]); }
        else if (e.key === 'ArrowDown' && i < items.length - 1 && ta.selectionStart === ta.value.length) { e.preventDefault(); focusAt(items[i + 1], 0); }
      });
      return it;
    };
    const set = goals => {
      items.length = 0; clear(list);
      (goals.length ? goals : [{ text: '', depth: 0 }]).forEach(g => add(g.text, g.depth));
      renumber(); requestAnimationFrame(() => items.forEach(it => grow(it.ta)));
    };
    set(initial);
    box.addEventListener('click', e => { if (e.target === box || e.target === list) focusAt(items[items.length - 1]); });
    return { el: box, read: () => items.map(it => ({ text: it.ta.value.trim(), depth: it.depth })).filter(g => g.text), reset: () => set([]), focus: () => focusAt(items[0]) };
  }

  // Authors: the allocations that wrote the directive, picked from a searchable list. The first one's country is
  // the directive's country. For joint work, each author's share is typed in as a whole percentage (total 100).
  function authorsEditor(d, presetCountry, onChange, exclude) {
    const options = [...A.allocations].sort(byName).map(a => ({ id: a.id, name: a.name, sub: countryName(a.countryId) }));
    // From a country's file, that country's only allocation is filled in.
    const preset = !d && presetCountry ? A.allocations.filter(a => a.countryId === presetCountry) : [];
    const initial = d ? authorsOf(d).map(a => ({ name: a.name, share: a.share, id: a.allocationId ?? null }))
      : preset.length === 1 ? [{ name: preset[0].name, id: preset[0].id }] : [];
    const mapCountry = !d && key === 'settings' && presetCountry;
    const excludeAuthors = () => mapCountry && !t.read().length
      ? [...exclude(), ...A.allocations.filter(a => a.countryId !== mapCountry).map(a => a.id)]
      : exclude();
    const t = tagsEditor({ initial, options, exclude: excludeAuthors, emptyText: 'No allocations yet. Add them in Allocations.',
      placeholder: mapCountry ? `Choose an author from ${countryName(mapCountry)}…` : 'Search allocations…',
      more: 'Add another author…', noun: 'Author', withShares: true, showShares: !!d?.showShares, onChange });
    const read = () => {
      const list = t.read().map(a => ({ allocationId: a.id, name: a.name, share: a.share }));
      const showShares = t.sharesOn();
      return { authors: showShares ? list : list.map(a => ({ ...a, share: null })), showShares };
    };
    const countryId = () => { const first = t.read().find(a => a.id); return first ? A.allocations.find(x => x.id === first.id)?.countryId ?? null : null; };
    const check = isJoint => {
      const { authors, showShares } = read();
      if (!authors.length) return 'Choose who wrote the directive.';
      if (isJoint && authors.length < 2) return 'A joint directive needs at least two authors.';
      if (authors.length > MAX_AUTHORS) return `A directive can have at most ${MAX_AUTHORS} authors.`;
      const seen = new Set();
      for (const a of authors) { const k = a.name.toLocaleLowerCase(); if (seen.has(k)) return `${a.name} is listed as an author twice.`; seen.add(k); }
      if (showShares) {
        if (authors.some(a => !Number.isInteger(a.share) || a.share < 0 || a.share > 100)) return 'Fill in how much each author wrote, as a whole percentage from 0 to 100.';
        if (authors.reduce((t, a) => t + a.share, 0) !== 100) return 'Author shares must add up to 100%.';
      }
      return null;
    };
    const ids = () => t.read().map(a => a.id).filter(Boolean);
    return { el: t.el, read, check, countryId, ids, setJoint: t.setJoint, reset: t.reset, focus: t.focus };
  }
  // Reviewers: the academic team members reviewing the directive. Names used before are suggested.
  function reviewersEditor(d) {
    const known = [...new Set([...A.directives.flatMap(reviewersOf), ...(A.team || []).map(t => t.username)])].sort((a, b) => a.localeCompare(b));
    const t = tagsEditor({ initial: reviewersOf(d).map(name => ({ name })), known, placeholder: 'Academic reviewing it', noun: 'Reviewer' });
    return { el: t.el, read: () => t.read().map(x => x.name), focus: t.focus };
  }
  // References: other directives, picked from a searchable list like Written by.
  function referencesEditor(d) {
    const options = newestFirst(A.directives.filter(x => x.id !== d?.id)).map(x => ({ id: x.id, name: `${code(x)} · ${x.title}`, sub: countryName(x.countryId) }));
    const initial = (d?.references ?? []).map(id => dir(id)).filter(Boolean).map(x => ({ id: x.id, name: `${code(x)} · ${x.title}` }));
    const t = tagsEditor({ initial, options, emptyText: 'No other directives yet.', placeholder: 'Search directives by code, title or country…', more: 'Add another reference…', noun: 'Reference', max: 30 });
    return { el: t.el, read: () => t.read().map(x => x.id).filter(Boolean), reset: t.reset };
  }
  // Sources: images and documents attached to the directive. Each file uploads as soon as it is picked; the
  // directive keeps it only once it is saved.
  function sourcesEditor(d) {
    let items = (d?.sources ?? []).map(x => ({ ...x }));
    const pending = [];
    const list = h('ul', { class: 'src-list src-edit' });
    const picker = h('input', { type: 'file', multiple: true, accept: SOURCE_ACCEPT, hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
    const dropZone = h('button', { type: 'button', class: 'src-drop', onclick: () => picker.click() },
      h('span', { class: 'src-drop-plus', 'aria-hidden': 'true' }, '+'), h('span', null, h('strong', null, 'Attach files'), h('span', { class: 'muted' }, ' or drop them here')));
    const render = () => {
      clear(list).append(...items.map(x => sourceItem(x, () => { items = items.filter(y => y !== x); render(); })),
        ...pending.map(name => h('li', { class: 'src-item uploading' }, h('span', { class: 'src-icon mono', 'aria-hidden': 'true' }, '…'),
          h('span', { class: 'src-main' }, h('span', { class: 'src-name' }, name), h('span', { class: 'src-meta muted' }, 'Uploading…')))));
      list.hidden = !items.length && !pending.length;
    };
    const upload = async files => {
      for (const f of [...files]) {
        if (items.length + pending.length >= MAX_SOURCES) { toast(`A directive can have at most ${MAX_SOURCES} sources.`, 'error'); break; }
        if (f.size > MAX_SOURCE_BYTES) { toast(`${f.name} is larger than 25 MB.`, 'error'); continue; }
        pending.push(f.name); render();
        try { items.push(await api.uploadSource(slug, f)); }
        catch (e) { toast(`${f.name}: ${e.message}`, 'error'); }
        finally { pending.splice(pending.indexOf(f.name), 1); render(); }
      }
    };
    picker.addEventListener('change', () => { upload(picker.files); picker.value = ''; });
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('over'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));
    dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('over'); upload(e.dataTransfer?.files ?? []); });
    render();
    return { el: h('div', { class: 'src-editor' }, list, dropZone, picker),
      read: () => items.map(({ fileName, name, size }) => ({ fileName, name, size })), busy: () => pending.length > 0,
      reset: () => { items = []; render(); }, focus: () => dropZone.focus() };
  }
  // One attached file: a thumbnail for images, a type badge for documents. Opens in a new tab.
  function sourceItem(x, onRemove) {
    const ext = (x.name.match(/\.([a-z0-9]+)$/i)?.[1] || x.fileName.split('.').pop()).toUpperCase();
    const isImage = /\.(png|jpe?g|webp|gif)$/i.test(x.fileName);
    const url = api.sourceUrl(slug, x.fileName);
    return h('li', { class: 'src-item' },
      h('a', { class: 'src-open', href: url, target: '_blank', rel: 'noopener', title: `Open ${x.name}` },
        isImage ? h('img', { class: 'src-thumb', src: url, alt: '', loading: 'lazy' }) : h('span', { class: 'src-icon mono', 'aria-hidden': 'true' }, ext.slice(0, 4)),
        h('span', { class: 'src-main' }, h('span', { class: 'src-name' }, x.name), h('span', { class: 'src-meta muted' }, `${ext} · ${fileSize(x.size)}`))),
      onRemove ? h('button', { type: 'button', class: 'name-tag-del', 'aria-label': `Remove ${x.name}`, title: 'Remove', onclick: onRemove }, '×')
        : h('a', { class: 'src-dl muted', href: api.sourceUrl(slug, x.fileName, true), 'aria-label': `Download ${x.name}`, title: 'Download' }, '↓'));
  }
  // Preview: the directive as a read-only document (the Inbox reading view) with its effects below.
  // Resolves 'edit' when the yellow strip or the Edit button asks to edit it.
  function previewDialog(d) {
    return modal(`Preview ${code(d)}`, close => {
      const fx = effectsOf(d);
      const strip = h('button', { type: 'button', class: 'preview-strip', onclick: () => close('edit') },
        h('strong', null, 'You are in preview mode.'), ' Changes cannot be made. ', h('span', { class: 'preview-strip-link' }, 'Click here to edit'));
      // A link to another directive or section leaves this preview (a directive link then opens its own preview).
      const scroll = h('div', { class: 'dir-scroll', onclick: e => { if (e.target.closest('a[href^="#"]')) close(null); } },
        h('article', { class: 'dir-preview-doc' }, directiveBody(d, true)),
        h('section', { class: 'dir-preview-rule', 'aria-label': 'Effects' },
          h('h3', { class: 'doc-sub' }, 'Effects', fx.length ? h('span', { class: 'count' }, String(fx.length)) : null),
          fx.length ? fxTable(fx) : h('p', { class: 'hint' }, 'No effects yet.')));
      requestAnimationFrame(() => strip.focus());
      return h('div', { class: 'form-stack dir-form dir-preview' }, strip, scroll,
        h('div', { class: 'form-actions' }, btn('Close', '', () => close(null)), btn([icon('pen'), ' Edit'], 'primary', () => close('edit'))));
    }, { wide: true });
  }

  function directiveDialog(d, presetCountry) {
    const editing = !!d;
    return modal(editing ? `Edit ${code(d)}` : presetCountry ? `Record directive · ${countryName(presetCountry)}` : 'Record directive', close => {
      const types = A.directiveTypes || ['Other'];
      const title = h('input', { maxlength: 120, value: d?.title ?? '', placeholder: 'As written on the paper' });
      const type = sel(types, d ? legacyType[d.type] ?? d.type : types[0]);
      // In-game date and time the directive was handed in: starts at the scenario's first timeline date.
      const firstStamp = [...A.dates].map(x => x.stamp).sort()[0] ?? null;
      const startStamp = d ? d.gameDate ?? null : key === 'settings' ? layerDate().stamp : firstStamp;
      const gameDay = h('input', { type: 'date', value: startStamp ? startStamp.slice(0, 10) : '', min: firstStamp ? firstStamp.slice(0, 10) : null, 'aria-label': 'In-game date' });
      const gameTime = h('input', { type: 'time', value: startStamp ? startStamp.slice(11, 16) : '00:00', 'aria-label': 'In-game time' });
      const gameDate = () => gameDay.value ? `${gameDay.value}T${gameTime.value || '00:00'}` : null;
      const goals = goalsEditor(goalsOf(d), 'Enter starts the next goal. Tab makes it a sub-goal; Shift+Tab lifts it back.');
      // Co-signers: allocations, picked from a searchable list like Written by. An allocation is either an author
      // or a co-signer. Directives recorded before this list countries only; those stay as country tags.
      const allocOptions = [...A.allocations].sort(byName).map(a => ({ id: a.id, name: a.name, sub: countryName(a.countryId) }));
      const cosignInitial = d?.cosigners?.length ? d.cosigners.map(c => ({ id: c.allocationId, name: c.name, countryId: c.countryId }))
        : (d?.cosignIds ?? []).filter(country).map(id => ({ id: null, name: countryName(id), countryId: id }));
      const cosign = tagsEditor({ initial: cosignInitial, options: allocOptions, exclude: () => authors.ids(), emptyText: 'No allocations yet. Add them in Allocations.',
        placeholder: 'Search allocations…', more: 'Add another co-signer…', noun: 'Co-signer', max: 60 });
      const allocCountry = id => A.allocations.find(a => a.id === id)?.countryId ?? null;
      const cosigners = () => cosign.read().map(x => ({ allocationId: x.id, name: x.name, countryId: x.id ? allocCountry(x.id) : x.countryId }));
      // The directive's country comes from its first author's allocation. Older directives whose authors are
      // plain names keep the country they were recorded with.
      const ownCountry = () => authors.countryId() ?? (editing ? d.countryId : null);
      // An allocation picked as an author leaves the co-signers.
      const syncCosign = () => authors.ids().forEach(cosign.removeId);
      const authors = authorsEditor(d, presetCountry, syncCosign, () => cosign.read().map(x => x.id).filter(Boolean));
      syncCosign();
      const reviewers = reviewersEditor(d);
      const refs = referencesEditor(d);
      const sources = sourcesEditor(d);
      const isJoint = () => type.value === 'Joint';
      type.addEventListener('change', () => authors.setJoint(isJoint()));
      authors.setJoint(isJoint());

      // Ruling: the status flag and note, saved with the directive.
      const statusSel = sel(Object.entries(STATUS).map(([v, [l]]) => ({ value: v, label: l })), d?.status ?? 'submitted');
      const note = h('input', { maxlength: 600, value: d?.note ?? '', placeholder: 'Optional, for the academic team' });
      const result = h('textarea', { rows: 2, maxlength: 1000, class: 'dir-result', placeholder: 'Optional. What the ruling did in the simulation.' });
      result.value = d?.result ?? '';
      const statusHint = h('small', { class: 'field-hint', 'aria-live': 'polite' });
      const syncStatus = () => { statusHint.textContent = STATUS_TEXT[statusSel.value]; hideWarn(); };
      statusSel.addEventListener('change', syncStatus);

      // Effects: a compact list, one row per global or linked effect. Clicking a cell edits that value in place.
      const fxRows = [];
      const fxBody = h('tbody');
      const fxCount = h('span', { class: 'count' });
      const fxNone = h('tr', null, h('td', { colspan: GRID_HEADS.length, class: 'muted' }, 'No effects yet. Add a global effect to buff or debuff chosen countries, or a linked effect to drive one asset from another.'));
      fxBody.append(fxNone);
      const syncNone = () => { fxNone.hidden = fxRows.length > 0; fxCount.textContent = String(fxRows.length); if (fxRows.length) hideWarn(); };
      const cosignIds = () => [...new Set(cosigners().map(c => c.countryId))].filter(id => id && id !== ownCountry());
      const reach = () => [ownCountry(), ...cosignIds()].filter(Boolean);
      const addFx = (kind, e, openKey) => {
        const r = effectRow(kind, e, () => { fxRows.splice(fxRows.indexOf(r), 1); r.row.remove(); syncNone(); });
        fxBody.append(r.row); fxRows.push(r); syncNone();
        if (openKey) r.open(openKey);
      };
      const newFx = kind => addFx(kind, { name: '', countryIds: reach(), fromYear: numOrNull(defaultFrom()) }, 'info');
      const clearFx = () => { fxRows.length = 0; clear(fxBody).append(fxNone); syncNone(); };
      const hasLinkAssets = A.equipment.length + A.resourceTypes.length >= 2;
      const effectsBlock = h('div', { class: 'fx-block' },
        h('div', { class: 'fx-block-head' }, h('span', { class: 'field-label' }, 'Effects'), fxCount, h('span', { class: 'form-spacer' }),
          btn('+ Global effect', 'small', () => newFx('Global')),
          btn('+ Linked effect', 'small', () => newFx('Linked'), { disabled: !hasLinkAssets, title: hasLinkAssets ? null : 'Define at least two assets in Assets first.' })),
        h('div', { class: 'table-wrap' }, h('table', { class: 'table fx-table' },
          h('thead', null, h('tr', null, GRID_HEADS.map(x => h('th', null, x)))), fxBody)),
        h('small', { class: 'field-hint' }, 'Every effect needs a name. Saving applies the effects straight away and flags the directive "Effect applied". Delegates of the countries an effect reaches see its name and description, never the directive.'));

      // "Effect applied" with no effects: a warning in the footer asks before saving.
      let pendingAction = null, noFxConfirmed = false;
      const warnContinue = btn('Continue anyway', 'small primary', () => { const go = pendingAction; noFxConfirmed = true; hideWarn(); go?.(); });
      const warn = h('div', { class: 'dir-warn', role: 'alert' },
        h('span', null, h('strong', null, 'No effects are added. '), 'The status is "Effect applied", but nothing in the simulation will change. Continue?'),
        h('span', { class: 'form-spacer' }), btn('Go back', 'small', () => { hideWarn(); statusSel.focus(); }), warnContinue);
      warn.hidden = true;
      function hideWarn() { warn.hidden = true; pendingAction = null; }

      const read = () => ({ countryId: ownCountry(), title: title.value, type: type.value, clauses: goals.read(), ...authors.read(), reviewers: reviewers.read(), asks: d?.asks ?? '', gameDate: gameDate(),
        cosigners: cosigners(), cosignIds: cosignIds(), references: refs.read(), sources: sources.read() });
      // Checks the form; returns the request body, or null after showing what is missing.
      const valid = action => {
        const b = read();
        const authorProblem = authors.check(isJoint());
        if (authorProblem) { toast(authorProblem, 'error'); authors.focus(); return null; }
        if (presetCountry && key === 'settings' && b.countryId !== presetCountry) {
          toast(`Choose an author from ${countryName(presetCountry)} first.`, 'error'); authors.focus(); return null;
        }
        if (!b.countryId) { toast('Choose at least one author from the allocations, so the directive has a country.', 'error'); authors.focus(); return null; }
        if (!b.title.trim()) { toast('Enter the directive title.', 'error'); title.focus(); return null; }
        if (b.gameDate && firstStamp && b.gameDate < firstStamp) { toast(`The in-game date cannot be before the scenario starts (${stamp(firstStamp)}).`, 'error'); gameDay.focus(); return null; }
        if (!b.clauses.length) { toast('Enter at least one goal.', 'error'); goals.focus(); return null; }
        if (b.clauses.length > MAX_GOALS) { toast(`A directive can have at most ${MAX_GOALS} goals and sub-goals.`, 'error'); goals.focus(); return null; }
        if (!b.reviewers.length) { toast('Enter at least one reviewer.', 'error'); reviewers.focus(); return null; }
        if (sources.busy()) { toast('Wait for the attached files to finish uploading.', 'error'); sources.focus(); return null; }
        const effects = [];
        for (const [i, r] of fxRows.entries()) { const x = r.read(i + 1); if (!x) return null; effects.push(x); }
        if (effects.length && statusSel.value === 'rejected') { toast('A rejected directive cannot carry effects. Remove the effects or change the status.', 'error'); statusSel.focus(); return null; }
        if (effects.length && statusSel.value !== 'applied') { statusSel.value = 'applied'; syncStatus(); }
        const noFx = statusSel.value === 'applied' && !effects.length;
        if (noFx && !noFxConfirmed) { pendingAction = action; warn.hidden = false; warnContinue.focus(); return null; }
        return { ...b, status: statusSel.value, note: note.value, result: result.value, effects, allowNoEffects: noFx };
      };
      const submit = h('button', { class: 'btn primary', type: 'submit' }, editing ? 'Save changes' : 'Record directive');
      const saveDirective = async () => {
        const b = valid(saveDirective); noFxConfirmed = false; if (!b) return;
        const r = await act(submit, () => editing ? api.updateDirective(slug, d.id, b) : api.recordDirective(slug, b));
        if (!r) return;
        toast(editing ? `${code(r)} saved.` : `${code(r)} recorded for ${countryName(r.countryId)}.`);
        close(r);
      };
      // Records this directive and clears the form for the next one. Reviewers stay, as one academic often
      // records several directives in a row.
      const another = editing ? null : btn('Record and add another', '', () => saveAndNext());
      const saveAndNext = async () => {
        const b = valid(saveAndNext); noFxConfirmed = false; if (!b) return;
        const r = await act(another, () => api.recordDirective(slug, b));
        if (!r) return;
        toast(`${code(r)} recorded for ${countryName(r.countryId)}.`);
        title.value = ''; goals.reset(); authors.reset(); note.value = ''; result.value = '';
        cosign.reset(); refs.reset(); sources.reset(); statusSel.value = 'submitted'; syncStatus(); clearFx();
        authors.focus();
      };
      const del = editing ? btn('Delete', 'danger', () => close({ deleted: true })) : null;
      if (d) effectsOf(d).forEach(({ kind, e }) => addFx(kind, e));
      syncNone(); syncStatus();
      const footer = [del, del ? h('span', { class: 'form-spacer' }) : null, h('small', { class: 'kbd-hint muted' }, 'Ctrl+Enter saves'), btn('Cancel', '', () => close(null)), another, submit].filter(Boolean);
      const fields = h('fieldset', { class: 'dir-scroll dir-fields' },
        h('p', { class: 'hint' }, 'Type the directive in as it was handed in on paper. Only the academic team sees directives and rulings; delegates see only applied effects.'),
        // Header rows: who wrote it, its type and when; then its title and who co-signed it.
        h('div', { class: 'dir-head' },
          group('Written by', authors.el, 'Search the allocations. The first author\'s country files the directive.'),
          field('Type', type, 'Joint: two or more authors, with shares.'),
          group('In-game date', h('div', { class: 'dt-pair' }, gameDay, gameTime),
            firstStamp ? `When it was handed in. The scenario starts on ${stamp(firstStamp)}.` : 'Add timeline dates in Dates to start from the first date of the scenario.')),
        h('div', { class: 'dir-head dir-head-2' },
          field('Title', title),
          group('Co-signed by', cosign.el, 'Search the allocations that co-signed it.')),
        // Two columns: the goals on the left, references and the ruling on the right.
        h('div', { class: 'dir-grid' },
          h('div', { class: 'dir-col dir-paper' },
            group('Goals', goals.el)),
          h('div', { class: 'dir-col' },
            group('References', refs.el, 'Other directives this one builds on or answers.'),
            group('Sources', sources.el, 'Images, PDF, Word, Excel, PowerPoint or text files, up to 25 MB each.'),
            group('Reviewed by', reviewers.el, 'At least one. Several academics can review one directive.'),
            h('div', { class: 'field-row' }, field('Status', statusSel, statusHint), field('Ruling note', note)),
            field('Result', result))),
        effectsBlock);
      const form = h('form', { class: `form-stack dir-form`, onkeydown: e => {
        // Ctrl+Enter (Cmd+Enter) saves from anywhere in the form, since Enter in the goals starts a new goal.
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.requestSubmit(submit); }
      }, onsubmit: e => { e.preventDefault(); saveDirective(); } },
        fields,
        warn,
        h('div', { class: 'form-actions' }, footer));
      // Lock the dialog to the height it opens at, so adding goals, reviewers or effects scrolls the middle
      // instead of growing the panel. (Two frames: the goal boxes size themselves on the first.)
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const dlg = form.closest('.app-modal');
        if (dlg) dlg.style.height = `${Math.min(dlg.offsetHeight + 48, window.innerHeight - 32)}px`;
      }));
      return form;
    }, { wide: true });
  }
  async function recordNew(cid) {
    const r = await directiveDialog(null, cid);
    // On Directives the new row shows in the table; elsewhere the Inbox opens on it.
    if (r?.id && key !== 'directives') ctx.navigate(href('inbox', code(r)));
  }
  async function editDirective(d, preview = false) {
    if (preview && await previewDialog(d) !== 'edit') return;
    const r = await directiveDialog(d, null);
    if (!r?.deleted) return;
    const extra = effectsOf(d).length ? 'Its effects stay in place, no longer linked to a directive.' : '';
    if (!await confirmDelete(`${code(d)} "${d.title}"`, extra)) return;
    if (await act(null, () => api.deleteDirective(slug, d.id), `${code(d)} deleted.`)) ctx.navigate(href(key === 'directives' ? 'directives' : 'inbox'));
  }

  const assetOptions = () => [...[...A.equipment].sort(byName).map(e => ({ value: `Equipment:${e.id}`, label: `${e.name} · ${e.unit}` })),
    ...A.resourceTypes.map(r => ({ value: `Resource:${r.id}`, label: `${r.name} · ${r.unit}` }))];
  const parseAsset = v => { const [domain, id] = String(v).split(':'); return { domain, id: Number(id) }; };
  const defaultFrom = () => nextYear() ?? sYear() ?? years()[0] ?? '';

  async function rejectDialog(d) {
    return modal(`Reject ${code(d)}`, close => {
      const note = h('textarea', { rows: 3, maxlength: 600, placeholder: 'Optional. The reason, for the academic team.' });
      const submit = h('button', { class: 'btn danger-solid', type: 'submit' }, 'Reject directive');
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        if (await act(submit, () => api.rule(slug, d.id, 'reject', note.value), `${code(d)} rejected.`)) close(true);
      } }, h('p', { class: 'eyebrow' }, d.title), field('Ruling note', note), h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }
  // Quick status changes from the board and the ruling panel; everything else goes through the directive dialog.
  const flag = (d, status) => api.updateDirective(slug, d.id, { countryId: d.countryId, title: d.title, type: d.type, clauses: d.clauses, authors: authorsOf(d), showShares: !!d.showShares, asks: d.asks, cosignIds: d.cosignIds, reviewers: reviewersOf(d), status, allowNoEffects: true });
  const quickActions = d => ({
    submitted: () => [btn('Start review', 'small', e => act(e.currentTarget, () => api.rule(slug, d.id, 'review'), `Reviewing ${code(d)}.`))],
    review: () => [btn('Approve · needs effect', 'small', e => act(e.currentTarget, () => api.rule(slug, d.id, 'approve'), `${code(d)} approved.`)),
      btn('Reject', 'small danger', () => rejectDialog(d))],
    approved: () => effectsOf(d).length ? [btn('Apply effects', 'small', e => act(e.currentTarget, () => flag(d, 'applied'), `${code(d)}: effects applied.`))] : [],
    applied: () => [],
    rejected: () => [btn('Reopen', 'small', e => act(e.currentTarget, () => api.rule(slug, d.id, 'reopen'), `${code(d)} reopened.`))]
  }[d.status]());
  const editBtn = d => btn(effectsOf(d).length ? 'Edit directive & effects' : 'Add effects', 'primary small', () => editDirective(d));

  function rulingPanel(d) {
    const fx = effectsOf(d);
    const [label, tone] = STATUS[d.status];
    return panel('Ruling', [
      h('div', { class: `outcome ${['ok', 'accent', 'muted'].includes(tone) ? tone : 'accent'}` }, h('strong', null, label), h('p', null, STATUS_TEXT[d.status])),
      d.note ? h('p', { class: 'hint' }, `Ruling note: ${d.note}`) : null,
      d.result ? h('p', { class: 'hint' }, `Result: ${d.result}`) : null,
      fx.length ? fxTable(fx) : h('p', { class: 'hint' }, 'No effects yet.'),
      h('div', { class: 'form-actions' }, quickActions(d), editBtn(d))],
    { cls: 'rule', count: fx.length || null });
  }

  // Every directive in one table. A row opens the directive in preview; the pen opens it for editing.
  const cellText = t => t ? h('span', { class: 'cell-clamp', title: t }, t) : h('span', { class: 'muted' }, '—');
  // Directive search: what was typed is kept per page, so a redraw (a save, another academic's change) keeps it.
  const dirQuery = { directives: '', profile: '' };
  function dirSearch(scope) {
    return h('input', { type: 'search', class: 'dir-search', placeholder: 'Search directives…', 'aria-label': 'Search directives',
      autocomplete: 'off', spellcheck: 'false', value: dirQuery[scope], 'data-dir-search': scope });
  }
  // Every directive in `list` in one table. A row opens the directive in preview (or the editor, by preference);
  // the pen always edits. `search` is the input that filters the rows as you type: every word must match the
  // code, title, writers, country, type, status, ruling note, result or an effect name.
  let filterCabinet = '', filterCountry = '';
  function directiveTable({ list = A.directives, title = 'All directives', scope = 'directives', search = dirSearch(scope), record = true, cid = null } = {}) {
    const all = newestFirst(list);
    const rows = all.map(x => {
      const fx = effectsOf(x);
      const writers = authorsOf(x).map(a => a.name).join(', ') || `Delegation of ${countryName(x.countryId)}`;
      const row = h('tr', { class: 'dir-row', tabindex: '0', 'aria-label': `${prefs().directiveOpen === 'edit' ? 'Edit' : 'Preview'} ${code(x)} ${x.title}`,
        onclick: () => editDirective(x, prefs().directiveOpen !== 'edit'),
        onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); editDirective(x, prefs().directiveOpen !== 'edit'); } } },
        h('td', null, cellText(writers), h('div', { class: 'muted small' }, countryName(x.countryId))),
        h('td', null, x.type),
        h('td', null, h('span', { class: 'mono muted' }, code(x)), ' ', h('strong', null, x.title)),
        h('td', null, statusTag(x.status)),
        h('td', null, cellText(x.note)),
        h('td', null, cellText(x.result)),
        h('td', null, fx.length ? h('ul', { class: 'dir-fx' }, fx.map(({ kind, e }) => h('li', null, h('span', null, e.name || 'Unnamed'),
          kind === 'Global' ? h('span', { class: `dir-fx-val ${e.value < 0 ? 'neg' : 'pos'}` }, ` ${fxValue(e)}`) : h('span', { class: 'muted' }, ' linked'),
          e.isDraft ? h('span', { class: 'muted' }, ' · draft') : null))) : h('span', { class: 'muted' }, 'None')),
        h('td', { class: 'actions' }, h('button', { type: 'button', class: 'icon-btn dir-edit', title: 'Edit', 'aria-label': `Edit ${code(x)}`,
          onclick: e => { e.stopPropagation(); editDirective(x); } }, icon('pen'))));
      row.dataset.search = [code(x), x.title, writers, countryName(x.countryId), ...(x.cosignIds || []).map(countryName), x.type, STATUS[x.status][0],
        x.note, x.result, ...fx.map(f => f.e.name)].filter(Boolean).join(' ').toLowerCase();
      return row;
    });
    const heads = ['Written by', 'Type', 'Title', 'Status', 'Ruling note', 'Result', 'Effects', { label: h('span', { class: 'sr' }, 'Edit') }];
    const noMatch = h('tr', { class: 'dir-nomatch', hidden: true }, h('td', { colspan: heads.length, class: 'muted' }, 'No directives match these filters.'));
    const el = panel(title, all.length ? table(heads, [rows, noMatch], 'dir-data')
      : empty(cid != null ? `No directives recorded for ${countryName(cid)} yet.` : 'No directives recorded yet.'),
    { count: all.length, cls: 'dir-data-panel', hint: prefs().directiveOpen === 'edit' ? 'Click a row or the pen to edit a directive.' : 'Click a row to preview a directive. The pen opens it for editing.',
      actions: [search, record ? [' ', btn('+ Record', 'primary small', () => recordNew(cid ?? undefined))] : null] });
    const scoped = scope === 'directives';
    const inCabinet = c => !filterCabinet || String(c?.cabinetId || 0) === filterCabinet;
    if (scoped) {
      if (Number(filterCabinet) && !cabinetById(Number(filterCabinet))) filterCabinet = '';
      if (!country(Number(filterCountry)) || !inCabinet(country(Number(filterCountry)))) filterCountry = '';
      const option = x => ({ value: x.id, label: x.name });
      const cabinets = sel([{ value: '', label: 'All cabinets' }, { value: 0, label: 'General' }, ...A.cabinets.map(option)],
        filterCabinet, { 'aria-label': 'Filter by cabinet', onchange: e => { filterCabinet = e.target.value; draw({ keepScroll: true }); } });
      const countries = sel([{ value: '', label: 'All countries' }, ...sorted().filter(inCabinet).map(option)],
        filterCountry, { 'aria-label': 'Filter by country', onchange: e => { filterCountry = e.target.value; apply(); } });
      el.querySelector('.panel-head').after(h('div', { class: 'cab-filters' }, cabinets, countries));
    }
    const count = el.querySelector('.panel-head .count');
    const apply = () => {
      const words = dirQuery[scope].toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      rows.forEach((r, i) => {
        const id = all[i].countryId;
        r.hidden = (scoped && (!inCabinet(country(id)) || (!!filterCountry && id !== Number(filterCountry))))
          || !words.every(w => r.dataset.search.includes(w));
        if (!r.hidden) shown++;
      });
      noMatch.hidden = !rows.length || shown > 0;
      if (count) count.textContent = shown !== all.length ? `${shown} of ${all.length}` : String(all.length);
    };
    search.addEventListener('input', () => { dirQuery[scope] = search.value; apply(); });
    apply();
    return el;
  }

  const noDirectives = () => empty('No directives recorded yet. When a delegation hands in a paper directive, record it here. ', btn('+ Record directive', 'primary small', () => recordNew()));
  // Directives: every directive in the data table.
  S.directives = () => A.directives.length ? directiveTable() : noDirectives();
  // Inbox: the reading desk. The filtered list, the chosen directive and its ruling.
  S.inbox = a => {
    const list = filtered();
    const d = dir(a) || list[0] || newestFirst(A.directives)[0];
    if (!d) return noDirectives();
    return h('div', { class: 'desk' },
      h('section', { class: 'panel desk-list', 'aria-label': 'Directive inbox' },
        h('header', { class: 'panel-head' }, h('h2', null, 'Inbox'), h('span', { class: 'count' }, String(list.length)),
          h('div', { class: 'panel-actions' }, btn('+ Record', 'primary small', () => recordNew()))),
        h('div', { class: 'subtabs', role: 'tablist' }, dirFilters.map(([k, l]) => h('button', { type: 'button', role: 'tab', class: `subtab${k === dirFilter ? ' active' : ''}`,
          'aria-selected': String(k === dirFilter), 'data-dirfilter': k, onclick: () => { dirFilter = k; draw({ keepScroll: true }); main.querySelector(`[data-dirfilter="${k}"]`)?.focus(); } }, l))),
        h('ul', { class: 'dir-list' }, list.length ? list.map(x => h('li', null, h('a', { class: `dir-item${x.id === d.id ? ' active' : ''}`, href: href('inbox', code(x)), 'aria-current': x.id === d.id ? 'true' : null },
          h('span', { class: 'dir-top' }, h('span', { class: 'mono' }, code(x)), h('span', null, clockTime(x.submittedUtc))),
          h('strong', null, x.title),
          h('span', { class: 'dir-tags' }, h('span', { class: 'muted' }, `${countryName(x.countryId)} · ${x.type}`), statusTag(x.status)))))
          : h('li', { class: 'empty' }, 'Nothing here.'))),
      h('article', { class: 'panel desk-read' }, directiveBody(d), h('div', { class: 'form-actions start' }, btn('Edit directive', 'small', () => editDirective(d)))),
      rulingPanel(d));
  };

  // ---------------------------------------------------------------- Review board
  S.board = a => {
    const d = dir(a);
    const nextStep = d ? [...quickActions(d), editBtn(d)] : [];
    const cardFx = x => { const fx = effectsOf(x); if (!fx.length) return null; const first = fx[0].e;
      return h('span', { class: `card-fx${fx[0].kind === 'Global' && first.value < 0 ? ' down' : ''}` }, first.name + (fx.length > 1 ? ` +${fx.length - 1}` : '')); };
    return [h('div', { class: 'board-bar' }, btn('+ Record directive', 'primary small', () => recordNew())),
      h('div', { class: `board-layout${d ? ' has-inspector' : ''}` },
      h('div', { class: 'board', role: 'list' }, Object.keys(STATUS).map(s => {
        const items = newestFirst(A.directives.filter(x => x.status === s));
        return h('section', { class: `col col-${s}`, role: 'listitem', 'aria-label': STATUS[s][0] },
          h('header', { class: 'col-head' }, h('span', { class: `col-dot ${STATUS[s][1]}`, 'aria-hidden': 'true' }), STATUS[s][0], h('span', { class: 'count' }, String(items.length))),
          items.length ? items.map(x => dirLink(x, { class: `card${x.id === d?.id ? ' active' : ''}`, target: href('board', code(x)), 'aria-current': x.id === d?.id ? 'true' : null },
            h('span', { class: 'dir-top' }, h('span', { class: 'mono' }, code(x)), h('span', null, clockTime(x.submittedUtc))),
            h('strong', null, x.title),
            h('span', { class: 'card-foot' }, h('span', { class: 'muted' }, `${countryName(x.countryId)} · ${x.type}`), x.reviewerId ? avatar(x.reviewerId) : null),
            cardFx(x)))
            : h('p', { class: 'col-empty' }, 'None'));
      })),
      d ? h('aside', { class: 'panel inspector', 'aria-label': 'Directive details' },
        h('div', { class: 'inspector-close' }, h('a', { class: 'icon-btn', href: href('board'), 'aria-label': 'Close details' }, '×')),
        directiveBody(d), d.note && ['approved', 'applied', 'rejected'].includes(d.status) ? h('p', { class: 'hint' }, `Ruling note: ${d.note}`) : null,
        d.result ? h('p', { class: 'hint' }, `Result: ${d.result}`) : null,
        effectsOf(d).length ? [h('h3', { class: 'doc-sub' }, 'Effects'), fxTable(effectsOf(d))] : null,
        h('div', { class: 'form-actions start' }, nextStep)) : null)];
  };

  // ---------------------------------------------------------------- Country file
  // The country's name, then sub-tabs: its directives, and Equipment / Resources showing the delegates' Assets page
  // for it (the same register, built by logistics.js from the same applied effects).
  const ASSET_SUBTABS = [['equipment', 'Equipment', 'Equipment'], ['troops', 'Troops', 'Troops'], ['resources', 'Resources', 'Resource']];
  const PROFILE_SUBTABS = [['directives', 'Directives'], ...ASSET_SUBTABS];
  const subtabs = (section, tabs, current, label) => h('div', { class: 'subtabs', role: 'tablist', 'aria-label': label }, tabs.map(([k, l]) =>
    h('button', { type: 'button', role: 'tab', class: `subtab${k === current ? ' active' : ''}`, 'aria-selected': String(k === current), 'data-subtab': k,
      onclick: () => ctx.navigate(href(section, k)) }, l)));
  const assetSubtabs = (section, current) => subtabs(section, ASSET_SUBTABS, current, 'Asset types');
  // A country's logistics as the server gives it to delegates: applied effects only, directive effects flagged.
  const registerData = cid => {
    const L = logisticsFor(cid);
    const flag = e => ({ ...e, fromDirective: e.directiveId != null });
    return { ...L, globalEffects: L.globalEffects.map(flag), linkedEffects: L.linkedEffects.map(flag) };
  };
  let profileCountry = null, profileTab = 'directives';
  S.profile = a => {
    const list = sorted();
    if (!list.length) return empty('No countries yet. ', go('Add countries', href('countries'), 'small'));
    if (PROFILE_SUBTABS.some(t => t[0] === a)) profileTab = a;
    else if (country(Number(a))) { if (Number(a) !== profileCountry) dirQuery.profile = ''; profileCountry = Number(a); }
    if (!country(profileCountry)) profileCountry = list[0].id;
    const cid = profileCountry, c = country(cid);
    const dirs = newestFirst(A.directives.filter(d => d.countryId === cid || d.cosignIds.includes(cid)));
    const thisSession = dirs.filter(d => d.ruledSession === A.session.sessionNo || ['submitted', 'review'].includes(d.status)).length;
    let body;
    if (profileTab === 'directives') {
      // The search takes the place of + Record here.
      body = directiveTable({ list: dirs, title: `${c.name} directives`, scope: 'profile', record: false, cid });
    } else {
      const [, tabLabel, domain] = ASSET_SUBTABS.find(t => t[0] === profileTab);
      const y = sYear() ?? years()[0] ?? null;
      body = h('section', { class: 'asset-view', 'aria-label': `${c.name} · ${tabLabel}` },
        y == null ? empty('No timeline dates yet. ', go('Add dates', href('dates'), 'small'))
          : assetRegister({ sc: A, logistics: registerData(cid), countryName: c.name, year: y, domain }));
    }
    return [h('nav', { class: 'country-tabs', 'aria-label': 'Countries' }, list.map(x => h('a', { href: href('profile', x.id), class: x.id === cid ? 'active' : null, 'aria-current': x.id === cid ? 'page' : null }, x.name))),
      h('section', { class: 'panel profile-head' },
        h('div', null, h('p', { class: 'eyebrow' }, 'Country file'), h('h2', { class: 'doc-title' }, c.name),
          h('p', { class: 'muted' }, `${c.hasPassword ? 'Password set' : 'No password: delegates cannot unlock this country yet'} · ${thisSession} directive${thisSession === 1 ? '' : 's'} this session`)),
        h('div', { class: 'row-btns' }, go('Stock Management', href('plans', cid), 'small'), btn('+ Global effect', 'primary small', () => globalDialog(null, { countryIds: [cid] })))),
      subtabs('profile', PROFILE_SUBTABS, profileTab, 'Country file sections'),
      body];
  };

  // ---------------------------------------------------------------- Scenario settings
  S.settings = () => {
    const counts = [['Countries', 'countries'], ['Timeline dates', 'dates'], ['Markers', 'markers'], ['Equipment types', 'equipment'], ['Resource types', 'resourceTypes'], ['Map layers', 'mapLayers']];
    const titleIn = h('input', { value: A.settings.title, maxlength: 80, required: true });
    const saveTitle = h('button', { type: 'submit', class: 'btn small', hidden: true }, 'Save');
    titleIn.oninput = () => { saveTitle.hidden = titleIn.value === A.settings.title; };
    titleField.replaceChildren(h('form', { onsubmit: e => {
      e.preventDefault(); act(saveTitle, () => api.saveSettings(slug, { title: titleIn.value, coverage: A.settings.coverage }), 'Map title saved.');
    } }, field('Map title', titleIn), saveTitle));
    const coverage = h('input', { value: A.settings.coverage, maxlength: 160 });
    const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save settings');
    const download = btn('Download scenario archive', '', e => run(e.currentTarget, async () => {
      const res = await api.exportScenario(slug);
      const blob = await res.blob();
      if (!blob.size) throw new Error('The scenario archive is empty.');
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `${slug}.atlas.zip`;
      const url = URL.createObjectURL(blob);
      const link = h('a', { href: url, download: name, hidden: true });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, 'Archive download started.'));
    return [scenarioMap(), h('details', { class: 'scenario-settings' },
      h('summary', null, A.settings.title, ' · Workspace settings and archive'),
      h('div', { class: 'split' },
        panel('Workspace settings', h('form', { class: 'form-stack', onsubmit: e => { e.preventDefault(); act(submit, () => api.saveSettings(slug, { title: A.settings.title, coverage: coverage.value }), 'Settings saved.'); } },
          field('Coverage description', coverage), h('div', { class: 'form-actions' }, submit)), { hint: 'Shown in the map heading and the sidebar.' }),
        panel('Contents', [table([{ label: 'Item' }, { label: 'Count', num: true }], counts.map(([label, collection]) => h('tr', null, h('td', null, label), h('td', { class: 'num', 'data-scenario-count': collection }, String(A[collection].length)))), 'compact'),
          h('p', { class: 'hint' }, 'The archive contains all scenario data and uploaded map images. Site administrators can import it in the scenario manager.'), download], { cls: 'aside' })))];
  };

  // ---------------------------------------------------------------- Countries
  let cabinetId = 0;
  const cabinetById = id => A.cabinets.find(x => x.id === id);

  function createNamed(collection, title) {
    modal(title, close => {
      const name = h('input', { required: true, maxlength: 60 });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Create');
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        const data = { name: name.value };
        if (collection === 'countries') data.cabinetId = cabinetId;
        const result = await save(submit, collection, data, 'Created.');
        if (!result) return;
        if (collection === 'cabinets') { cabinetId = result.id; draw(); }
        close(true);
      } }, field('Name', name), submit);
    }, { compact: true });
  }

  function membershipDialog(cab) {
    const revision = A.revision;
    modal('Add countries to ' + cab.name, close => {
      const search = h('input', { type: 'search', placeholder: 'Search countries', 'aria-label': 'Search countries' });
      const selected = new Set();
      const rows = sorted().map(c => {
        const other = c.cabinetId && c.cabinetId !== cab.id;
        if (c.cabinetId === cab.id) selected.add(c.id);
        const check = h('input', { type: 'checkbox', checked: !!c.cabinetId, disabled: !!other,
          onchange: () => check.checked ? selected.add(c.id) : selected.delete(c.id) });
        return h('label', { class: 'cab-member' + (other ? ' taken' : '') }, check, c.name,
          other ? h('small', null, cabinetById(c.cabinetId)?.name) : null);
      });
      const none = h('p', { class: 'hint', hidden: !!rows.length }, 'No countries found.');
      search.oninput = () => {
        for (const row of rows) row.hidden = !row.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
        none.hidden = rows.some(row => !row.hidden);
      };
      const submit = btn('Save membership', 'primary', async () => {
        if (await act(submit, () => api.updateCabinet(slug, cab.id, 'members', { ids: [...selected], revision }), 'Membership saved.')) close(true);
      });
      return h('div', { class: 'form-stack' }, search, h('div', { class: 'cab-list' }, rows, none),
        h('p', { class: 'hint' }, 'Uncheck a member to return it to General and restore its individual password, if set.'),
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }

  function accessDialog(record, shared = false) {
    const cab = shared ? record : cabinetById(record.cabinetId);
    modal(shared ? 'Cabinet password' : 'Country access', close => {
      const pw = h('input', { type: 'password', minlength: 4, autocomplete: 'new-password', required: true });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save password');
      const use = btn('Use cabinet password', '', async () => {
        if (await act(use, () => api.useCabinet(slug, record.id, cab.id), 'Using cabinet password.')) close(true);
      });
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        if (await act(submit, () => shared ? api.updateCabinet(slug, cab.id, 'password', { password: pw.value })
          : api.setCountryPassword(slug, record.id, pw.value), 'Password saved.')) close(true);
      } }, h('h3', null, record.name),
      !shared && cab ? (record.useCabinet ? 'Currently using the cabinet password.' : cab.hasPassword ? use : 'Set the cabinet password first to enable sharing.') : null,
      h('p', { class: 'hint' }, shared ? 'Only countries using this shared password will be locked again.'
        : 'Saving switches to individual access. This password applies to the same country name across scenarios.'),
      field(shared ? 'New shared password' : 'New individual password', pw, 'At least 4 characters.'),
      h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    }, { compact: true });
  }
  function renameDialog(collection, record, heading, max) {
    modal(heading, close => {
      const input = h('input', { value: record.name, maxlength: max, required: true });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        if (await save(submit, collection, { ...record, name: input.value }, 'Renamed.')) close(true);
      } }, field('Name', input), h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    }, { compact: true });
  }
  S.countries = () => {
    const cab = cabinetById(cabinetId);
    if (!cab) cabinetId = 0;
    const list = sorted().filter(c => (c.cabinetId || 0) === cabinetId);
    const create = () => createNamed('countries', 'New country');
    const tabs = [{ id: 0, name: 'General' }, ...A.cabinets].map(x => h('button', {
      type: 'button', class: 'subtab' + (x.id === cabinetId ? ' active' : ''),
      'aria-pressed': String(x.id === cabinetId), onclick: () => { cabinetId = x.id; draw(); },
      title: x.id ? 'Right-click for cabinet options' : 'Unassigned countries',
      oncontextmenu: x.id ? e => {
        e.preventDefault();
        modal(x.name, close => btn('Rename', '', () => {
          close(false);
          renameDialog('cabinets', x, 'Rename cabinet', 60);
        }), { compact: true });
      } : null
    }, x.name));
    const rows = list.map(c => h('tr', null, h('td', null, h('strong', null, c.name)),
      h('td', null, tag((c.useCabinet ? 'Cabinet' : 'Individual') + (c.hasPassword ? ' ? Set' : ' ? Not set'), c.hasPassword ? 'ok' : 'warn')),
      actions(btn('Access', 'small', () => accessDialog(c)),
        btn('Rename', 'small', () => renameDialog('countries', c, 'Rename country', 60)),
        btn('Delete', 'small danger', () => remove('countries', { id: c.id }, c.name, 'Its plans, overrides, effects and directives are deleted too.')))));
    rows.push(h('tr', null, h('td', { colspan: 3 }, btn('+', 'small cab-plus', create, { title: 'Create country', 'aria-label': 'Create country' }))));
    return panel('Countries', [
      h('div', { class: 'subtabs cab-tabs' }, tabs, btn('+', 'small cab-plus', () => createNamed('cabinets', 'New cabinet'),
        { title: 'Create cabinet', 'aria-label': 'Create cabinet' }),
        h('div', { class: 'cab-actions' },
          cab ? btn(cab.hasPassword ? 'Change cabinet password' : 'Set cabinet password', 'small', () => accessDialog(cab, true)) : null,
          btn('Add country', 'primary small', cab ? () => membershipDialog(cab) : create))),
      cab?.description ? h('p', { class: 'hint' }, cab.description) : null,
      table(['Country', 'Storage password', ''], rows)
    ], { count: list.length });
  };

  // ---------------------------------------------------------------- Allocations
  // The delegate positions in the committee and the country each belongs to. Directives are written by them.
  let allocCountry = '';
  S.allocations = () => {
    if (!A.countries.length) return empty('Add countries before allocations. ', go('Add countries', href('countries'), 'small'));
    const name = h('input', { placeholder: 'New allocation, e.g. Minister of Defence', maxlength: 80, 'aria-label': 'New allocation name', 'data-alloc-name': '' });
    const ctry = sel([{ value: '', label: 'Country…' }, ...sorted().map(c => ({ value: c.id, label: c.name }))], allocCountry, { 'aria-label': 'Country of the new allocation' });
    ctry.addEventListener('change', () => { allocCountry = ctry.value; });
    const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Add allocation');
    const list = [...A.allocations].sort((a, b) => countryName(a.countryId).localeCompare(countryName(b.countryId)) || byName(a, b));
    const written = id => A.directives.filter(d => authorsOf(d).some(x => x.allocationId === id)).length;
    const countrySel = a => {
      const s = sel(sorted().map(c => ({ value: c.id, label: c.name })), a.countryId, { 'aria-label': `Country of ${a.name}` });
      s.addEventListener('change', () => save(s, 'allocations', { id: a.id, name: a.name, countryId: Number(s.value) }, `${a.name} moved to ${countryName(Number(s.value))}.`));
      return s;
    };
    return panel('Allocations', [
      h('form', { class: 'inline-form', onsubmit: async e => {
        e.preventDefault();
        if (!ctry.value) { toast('Choose the country the allocation belongs to.', 'error'); ctry.focus(); return; }
        if (await save(submit, 'allocations', { name: name.value, countryId: Number(ctry.value) }, 'Allocation added.')) main.querySelector('[data-alloc-name]')?.focus();
      } }, name, ctry, submit),
      list.length ? table(['Allocation', 'Country', { label: 'Directives', num: true }, ''], list.map(a => h('tr', null,
        h('td', null, h('strong', null, a.name)),
        h('td', null, countrySel(a)),
        h('td', { class: 'num mono' }, String(written(a.id))),
        actions(a.description ? btn('Profile', 'small', () => modal(a.name, () => h('div', { class: 'form-stack' },
          h('p', { class: 'muted' }, countryName(a.countryId)),
          a.description.split('\n\n').map(paragraph => h('p', null, paragraph))), { wide: true }),
          { 'aria-label': `Profile of ${a.name}` }) : null,
          btn('Rename', 'small', () => renameDialog('allocations', a, 'Rename allocation', 80)),
          btn('Delete', 'small danger', () => remove('allocations', { id: a.id }, `"${a.name}"`, 'Directives it wrote keep its name.'))))))
        : empty('No allocations yet. Add one for each delegate position.')],
    { count: `${A.allocations.length} allocation${A.allocations.length === 1 ? '' : 's'}`, hint: 'Each allocation is a delegate position and the country it belongs to. When a directive is recorded, Written by searches these allocations, and the first author\'s country files the directive.' });
  };

  // ---------------------------------------------------------------- Dates
  const visSel = (pub, onChange) => {
    const s = sel([{ value: 'true', label: 'Public' }, { value: 'false', label: 'Hidden (managers only)' }], String(pub), { 'aria-label': 'Visibility' });
    if (onChange) s.addEventListener('change', () => onChange(s.value === 'true', s));
    return s;
  };
  // Dates: only the timeline dates. Years come from them (the server adds a year with its first date), and a
  // date's visibility is the only switch: making a date public also makes its year public.
  S.dates = () => {
    const dateIn = h('input', { type: 'date' }), timeIn = h('input', { type: 'time', value: '00:00' }), datePub = visSel(true);
    const dateBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Add date');
    const yearOf = d => A.years.find(y => y.year === d.year);
    const shown = d => d.isPublic && (yearOf(d)?.isPublic ?? true);
    const setVisibility = (d, pub, s) => act(s, async () => {
      if (pub && yearOf(d) && !yearOf(d).isPublic) await api.save(slug, 'years', { ...yearOf(d), isPublic: true });
      return api.save(slug, 'dates', { ...d, isPublic: pub });
    }, 'Visibility saved.');
    return [
      panel('Timeline dates', [
        h('form', { class: 'inline-form wide', onsubmit: async e => {
          e.preventDefault();
          if (!dateIn.value) { toast('Choose a date.', 'error'); dateIn.focus(); return; }
          if (await save(dateBtn, 'dates', { stamp: `${dateIn.value}T${timeIn.value || '00:00'}`, isPublic: datePub.value === 'true' }, 'Date added.')) dateIn.value = '';
        } }, field('Date', dateIn), field('Time', timeIn), field('Visibility', datePub), dateBtn),
        A.dates.length ? table(['Date', 'Visibility', { label: 'Markers starting', num: true }, ''], A.dates.map(d => h('tr', null,
          h('td', null, h('strong', null, stamp(d.stamp)), shown(d) ? null : [' ', tag('Hidden', 'muted')]),
          h('td', null, visSel(shown(d), (pub, s) => setVisibility(d, pub, s))),
          h('td', { class: 'num' }, String(A.markers.filter(m => m.stamp === d.stamp).length)),
          actions(btn('Delete', 'small danger', () => remove('dates', { stamp: d.stamp }, `the date ${stamp(d.stamp)}`, 'Markers on this date are kept but will not show until a matching date exists.')))))) : empty('No dates yet.')],
      { count: `${A.dates.length} dates`, hint: 'The timeline slider steps through these dates. Hidden dates are visible only to scenario managers.' })];
  };

  // ---------------------------------------------------------------- Scenario map
  // The same atlas map delegates see (map.js): pan and zoom, the markers on the chosen date, one entry per layer
  // with a show/hide checkbox and an upload button, and a year/date chooser.
  let layerYear = null, layerStamp = null, mapCleanup = null, mapData = null;
  const layerListeners = new Set();
  const layerTransform = l => l.type === 'Base' ? '' : `translate(${l.offsetX || 0}%, ${l.offsetY || 0}%) scale(${l.scale || 1})`;
  const layerDates = year => A.dates.filter(d => d.year === year).sort((a, b) => a.stamp.localeCompare(b.stamp));
  const layerDate = () => {
    const list = layerDates(layerYear);
    return list.find(d => d.stamp === layerStamp) || list[0]
      || { stamp: `${layerYear}-01-01T00:00`, year: layerYear, isPublic: A.years.find(y => y.year === layerYear)?.isPublic ?? true };
  };
  const mapScenario = () => ({ ...A, slug, name: ctx.data.name, canManage: true });
  const disposeMap = () => { mapCleanup?.(); mapCleanup = null; mapData = null; };
  // The map's year slider steps through every timeline date, hidden ones included; a year without dates is one
  // step of its own (1 January), so its layers can still be uploaded.
  const layerSliderDates = () => A.years.map(y => y.year).sort((a, b) => a - b).flatMap(y => {
    const list = layerDates(y);
    return list.length ? list : [{ stamp: `${y}-01-01T00:00`, year: y, isPublic: A.years.find(x => x.year === y)?.isPublic ?? true }];
  });
  const pickLayerDate = date => { layerYear = date.year; layerStamp = date.stamp; layerListeners.forEach(fn => fn()); };
  let selectedCountry = null, countryTab = 'Diplomacy', inspectorAssetTab = 'Equipment', inspectorEffectTab = 'Global';
  const armyOpen = new Map();
  function scenarioCountryPanel(host) {
    let cachedSource, cachedCountry, cachedLogistics;
    const tabs = ['Diplomacy', 'Assets', 'Army', 'Effects', 'Directives'];
    const picker = h('select', { 'aria-label': 'Inspect country', onchange: e => select(Number(e.target.value)) });
    const el = h('aside', { class: 'country-inspector map-float', 'aria-label': 'Country properties' });
    const highlight = () => host.querySelectorAll('[data-region-country]').forEach(path =>
      path.classList.toggle('selected', Number(path.dataset.regionCountry) === selectedCountry));
    function select(id, tab) {
      if (tab) countryTab = tab;
      selectedCountry = id || null;
      refresh(); highlight(); host.dispatchEvent(new CustomEvent('focus-polity', { detail: selectedCountry }));
      if (selectedCountry) el.querySelector('h2').focus({ preventScroll: true });
      else picker.focus();
    }
    function refresh() {
      const c = country(selectedCountry);
      picker.replaceChildren(h('option', { value: '' }, 'Inspect country…'), ...sorted().map(x => h('option', { value: x.id }, x.name)));
      picker.value = c?.id ?? '';
      clear(el); el.hidden = !c;
      if (!c) return;
      const year = layerDate().year, cid = c.id;
      const leader = A.allocations.find(a => a.countryId === cid && a.id === c.leaderAllocationId);
      const body = h('div', { class: 'country-inspector-body' });
      if (countryTab === 'Army') {
        body.append(forceRegister({...A,slug},'Army',cid,()=>mapCleanup?.redraw(),armyOpen));
      } else if (countryTab === 'Diplomacy') {
        if (inspector.diplomacy) body.append(inspector.diplomacy(cid));
      } else if (countryTab === 'Directives') {
        body.append(btn('+ Add directive', 'small primary', () => directiveDialog(null, cid)));
        const list = newestFirst(A.directives.filter(d => d.countryId === cid || d.cosignIds?.includes(cid) || d.authors?.some(a => a.countryId === cid)));
        for (const d of list) body.append(btn(`${code(d)} · ${d.title}`, 'country-record', () => editDirective(d, true)), statusTag(d.status));
        if (!list.length) body.append(empty('No directives for this country.'));
      } else if (countryTab === 'Effects') {
        const global = inspectorEffectTab === 'Global';
        const edit = global ? globalDialog : linkedDialog;
        body.append(btn(global ? '+ Global effect' : '+ Linked effect', 'small primary', () => edit(null, { countryIds: [cid], fromYear: year })));
        const list = countryAssetEffects(A, cid, global ? 'globalEffects' : 'linkedEffects').filter(e => isActive(e, year));
        if (list.length) {
          const logistics = logisticsFor(cid);
          body.append(effectGroups(list, inspectorEffectTab, { countryId: cid, year, logistics }));
        } else body.append(empty(`No ${inspectorEffectTab.toLowerCase()} effects for ${year}.`));
      } else {
        if (cachedSource !== A || cachedCountry !== cid) {
          cachedSource = A; cachedCountry = cid; cachedLogistics = logisticsFor(cid);
          cachedLogistics.linkedEffects = cachedLogistics.linkedEffects.map(effect => ({ ...effect,
          sources: effect.sources.map(source => ({ ...source, label: assetName(source.domain, source.id) })) }));
        }
        const logistics = cachedLogistics, resources = inspectorAssetTab === 'Resources';
        const type = resources ? 'Resource' : inspectorAssetTab;
        const project = resources ? resourceRow : equipmentRow;
        const assets = assetsFor(A, type, cid);
        const stockRows = items => items.flatMap(asset => {
          const row = project(logistics, asset.id, year);
          return row && !row.beforeStart ? [countryStockRow(asset, row, project(logistics, asset.id, year + 1), year)] : [];
        });
        const rows = type === 'Troops' ? assetGroups(assets, type).flatMap(([group, items]) => {
          const entries = stockRows(items);
          return [h('h3', { class: 'country-stock-group' }, group), ...(entries.length ? entries : [empty('No stock plans for this year.')])];
        }) : stockRows(assets);
        body.append(btn('+ ' + (resources ? 'Resource' : type === 'Troops' ? 'Troop type' : 'Equipment'), 'small primary', () => inspectorAssetDialog(type, cid, year)));
        body.append(h('div', { class: 'country-stock-heading' }, h('span', null, `Stockpile · ${year}`), h('span', null, `Change to ${year + 1}`)),
          ...(rows.length ? rows : [empty('No stock plans for this year.')]));
      }
      const subtabs = countryTab === 'Assets' ? ['Equipment', 'Troops', 'Resources'] : countryTab === 'Effects' ? ['Global', 'Linked'] : [];
      const activeSubtab = countryTab === 'Assets' ? inspectorAssetTab : inspectorEffectTab;
      append(el, [h('header', null, h('div', null, h('h2', { tabindex: '-1' }, c.name), h('small', null, leader ? `Leader · ${leader.name}` : 'Leader unassigned')),
        btn('×', 'small', () => select(null), { 'aria-label': 'Close country properties' })),
        h('nav', { class: 'country-inspector-tabs', 'aria-label': 'Country sections' }, tabs.map(tab => btn(tab, 'small', () => {
          countryTab = tab; refresh(); el.querySelector('.country-inspector-tabs [aria-pressed="true"]').focus();
        }, { 'aria-pressed': String(tab === countryTab) }))),
        subtabs.length ? h('nav', { class: 'country-inspector-subtabs', 'aria-label': `${countryTab} sections` }, subtabs.map(tab => btn(tab, 'small', () => {
          if (countryTab === 'Assets') inspectorAssetTab = tab; else inspectorEffectTab = tab;
          refresh(); el.querySelector('.country-inspector-subtabs [aria-pressed="true"]').focus();
        }, { 'aria-pressed': String(tab === activeSubtab) }))) : null, body]);
    }
    const inspector = { el, picker, select, refresh, highlight };
    return inspector;
  }
  function scenarioMap() {
    if (!A.years.length) return [titleField, empty('Add a timeline date in Dates before uploading map layers. ', go('Dates', href('dates'), 'small'))];
    if (!A.years.some(y => y.year === layerYear)) { layerYear = sYear() != null && years().includes(sYear()) ? sYear() : years().at(-1); layerStamp = A.session.date; }
    layerListeners.clear();
    mapData = mapScenario();
    const host = h('div', { class: 'atlas-embed scenario-atlas' });
    const data = mapData;
    renderMap(host, { ...ctx, data, stamp: layerDate, onTimeline: fn => layerListeners.add(fn) },
      { head: false, countryPanel: scenarioCountryPanel(host), mapTitleField: titleField, onCountriesChanged: () => refresh(true), prefsKey: 'ch-layers-manage', yearDates: layerSliderDates, onYearDate: pickLayerDate, onUpload: type => layerDialog(type), markerButtonInPanel: true })
      .then(c => { if (mapData === data) mapCleanup = c; else c(); });
    return host;
  }
  // Another academic's change, or a marker saved on the map: redraw the map in place, keeping the view.
  const redrawMap = () => { if (!mapData || !mapCleanup) return false; Object.assign(mapData, mapScenario()); mapCleanup.redraw(); return true; };
  function layerDialog(type) {
    const L = LAYER_ENTRIES.find(t => t.type === type);
    const year = layerYear;
    const layer = A.mapLayers.find(l => l.year === year && l.type === type);
    const img = () => main.querySelector(`.atlas-embed .map-stage img[data-layer-type="${type}"]`);
    modal(`${L.label} · ${year}`, close => {
      const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
      const upload = h('button', { class: 'btn primary', type: 'button', onclick: async e => {
        const f = file.files[0];
        if (!f) { toast('Choose an image file first.', 'error'); return; }
        if (await act(e.currentTarget, () => api.uploadLayer(slug, year, type, f), `${L.label} uploaded for ${year}.`)) close(true);
      } }, layer ? 'Replace image' : 'Upload image');
      const parts = [h('div', { class: 'upload-box' }, field(layer ? 'Replace the image' : 'Image file', file,
        type === 'Base' ? 'The base image sets the native map size. Overlays should use the same dimensions.' : 'Transparent PNG overlays work best.'),
        h('div', { class: 'form-actions start' }, upload))];
      if (layer && type !== 'Base') {
        const ox = h('input', { type: 'number', step: 0.1, value: layer.offsetX }), oy = h('input', { type: 'number', step: 0.1, value: layer.offsetY });
        const scale = h('input', { type: 'number', step: 0.01, min: 0.05, max: 10, value: layer.scale });
        const opacity = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: layer.opacity });
        // Live preview on the map behind the dialog (when the layer is shown).
        const live = () => {
          const i = img();
          if (i) {
            const opacityTarget = i.closest('.territory-composite') || i;
            opacityTarget.style.opacity = opacity.value;
            i.style.transform = layerTransform({ ...layer, offsetX: ox.value, offsetY: oy.value, scale: scale.value });
          }
        };
        [ox, oy, scale, opacity].forEach(i => i.addEventListener('input', live));
        const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save alignment');
        parts.push(h('form', { class: 'form-stack', onsubmit: async e => {
          e.preventDefault();
          if (await save(submit, 'mapLayers', { id: layer.id, offsetX: ox.value, offsetY: oy.value, scale: scale.value, opacity: opacity.value }, 'Alignment saved.')) close(true);
        } }, h('p', { class: 'field-label' }, 'Alignment · offsets in % of the map size'),
          h('div', { class: 'field-row' }, field('Offset X (%)', ox), field('Offset Y (%)', oy), field('Scale', scale)), field('Opacity', opacity),
          h('div', { class: 'form-actions' }, submit)));
      }
      if (layer) parts.push(h('div', { class: 'form-actions start' }, h('span', { class: 'muted' }, `Current file: ${layer.fileName}`),
        btn('Delete layer', 'small danger', async () => {
          close(null);
          if (!await confirmDelete(`the ${L.label.toLowerCase()} layer for ${year}`)) return;
          await act(null, () => api.remove(slug, 'mapLayers', { id: layer.id }), 'Layer deleted.');
        })));
      return h('div', { class: 'form-stack' }, parts);
    }, { wide: true }).then(v => { if (v !== true) redrawMap(); });   // discard unsaved live previews
  }

  // ---------------------------------------------------------------- Assets
  let assetTab = 'equipment';
  const assetTableRows = (assets, type, columns, row) => type === 'Troops'
    ? assetGroups(assets, type).flatMap(([group, items]) => [
      h('tr', { class: 'troop-table-section' }, h('th', { colspan: columns }, group)),
      ...items.map(row)
    ]) : assets.map(row);
  // The inspector creates the type and its initial stock in the selected map year.
  function inspectorAssetDialog(type, cid, year) {
    const resource = type === 'Resource';
    const troop = type === 'Troops';
    modal('New ' + (troop ? 'troop type' : type.toLowerCase()), close => {
      const name = h('input', { required: true, maxlength: resource ? 60 : 80 });
      const unit = h('input', { value: troop ? 'divisions' : 'units', maxlength: 30, required: true });
      const scope = sel([{ value: cid, label: countryName(cid) + ' only' }, { value: 0, label: 'All countries' }], cid);
      const group = troop ? sel(['Garrison'], 'Garrison') : h('input', { value: 'General', maxlength: 60 });
      if (troop) group.addEventListener('change', () => { unit.value = group.value === 'Garrison' ? 'personnel' : 'divisions'; });
      const starting = h('input', { type: 'number', step: 'any', value: 0, required: true });
      const annual = h('input', { type: 'number', step: 'any', value: 0, required: true });
      const usage = h('input', { type: 'number', step: 'any', value: 0, required: true });
      const incomeLabel = h('input', { value: 'Annual income', maxlength: 80 });
      const usageLabel = h('input', { value: 'Annual usage', maxlength: 80 });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Add asset');
      return h('form', { class: 'form-stack', onsubmit: async ev => {
        ev.preventDefault();
        const definition = { name: name.value, unit: unit.value, countryId: Number(scope.value) || null };
        const initialPlan = { countryId: cid, startYear: year, startingStock: starting.value };
        if (resource) {
          Object.assign(definition, { incomeLabel: incomeLabel.value, usageLabel: usageLabel.value });
          Object.assign(initialPlan, { annualIncome: annual.value, annualUsage: usage.value });
        } else {
          Object.assign(definition, { assetType: type, group: group.value, categoryId: 0 });
          initialPlan.annualRaw = annual.value;
        }
        if (await run(submit, async () => {
          await api.save(slug, resource ? 'resourceTypes' : 'equipment', { ...definition, initialPlan });
          await refresh(true);
          return true;
        }, 'Asset added.')) close(true);
      } }, field('Name', name), field('Available to', scope, 'All countries receive the initial stock plan below.'),
        h('div', { class: 'field-row' }, field('Unit', unit), resource ? null : field(troop ? 'Section' : 'Group', group)),
        resource ? h('div', { class: 'field-row' }, field('Income label', incomeLabel), field('Usage label', usageLabel)) : null,
        h('div', { class: 'field-row' }, field('Starting stock (' + year + ')', starting), field(resource ? 'Annual income' : 'Annual production', annual), resource ? field('Annual usage', usage) : null),
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }
  function equipmentDialog(e, type = e ? assetType(e) : 'Equipment') {
    modal((e ? 'Edit ' : 'New ') + (type === 'Troops' ? 'troop type' : 'equipment'), close => {
      const name = h('input', { value: e?.name || '', maxlength: 80, required: true });
      const groupIn = type === 'Troops' ? sel(['Garrison'], 'Garrison') : h('input', { value: e?.group || '', maxlength: 60, placeholder: 'e.g. Army, Navy, Air force', list: 'eq-groups' });
      const unit = h('input', { value: e?.unit || '', maxlength: 30, placeholder: 'e.g. units, tanks, aircraft' });
      const cat = sel([{ value: 0, label: 'No category' }, ...[...A.categories].sort(byName).map(c => ({ value: c.id, label: c.name }))], e?.categoryId || 0);
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
      return h('form', { class: 'form-stack', onsubmit: async ev => {
        ev.preventDefault();
        if (await save(submit, 'equipment', { id: e?.id, name: name.value, assetType: type, group: groupIn.value, unit: unit.value, categoryId: Number(cat.value) }, 'Equipment saved.')) close(true);
      } }, field('Name', name), field('Group', groupIn), h('datalist', { id: 'eq-groups' }, [...new Set(A.equipment.map(x => x.group))].map(g => h('option', { value: g }))),
        h('div', { class: 'field-row' }, field('Unit', unit), field('Category', cat)), h('small', { class: 'field-hint' }, 'Categories with totals show a combined stock on the Assets page.'),
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }
  function resourceDialog(r) {
    modal(r ? 'Edit resource' : 'New resource', close => {
      const name = h('input', { value: r?.name || '', maxlength: 60, required: true });
      const unit = h('input', { value: r?.unit || '', maxlength: 30 });
      const inc = h('input', { value: r?.incomeLabel || 'Annual production / imports', maxlength: 80 });
      const use = h('input', { value: r?.usageLabel || 'Annual usage / exports', maxlength: 80 });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
      return h('form', { class: 'form-stack', onsubmit: async ev => {
        ev.preventDefault();
        if (await save(submit, 'resourceTypes', { id: r?.id, name: name.value, unit: unit.value, incomeLabel: inc.value, usageLabel: use.value }, 'Resource saved.')) close(true);
      } }, h('div', { class: 'field-row' }, field('Name', name), field('Unit', unit)), field('Income label', inc), field('Usage label', use),
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }
  S.deployed = () => forceRegister({...A,slug},'Deployed troops');
  S.armies = () => forceRegister({...A,slug},'Army');
  S.assets = a => {
    if (ASSET_SUBTABS.some(t => t[0] === a)) assetTab = a;
    const tabs = h('div', { class: 'subtabs', role: 'tablist' }, ASSET_SUBTABS.map(([k, l]) =>
      h('button', { type: 'button', role: 'tab', class: `subtab${k === assetTab ? ' active' : ''}`, 'aria-selected': String(k === assetTab), 'data-subtab': k,
        onclick: () => ctx.navigate(href('assets', k)) }, l)));
    if (assetTab === 'resources') return [tabs, panel('Resource types', A.resourceTypes.length ? table(['Name', 'Unit', 'Income label', 'Usage label', ''], A.resourceTypes.map(r => h('tr', null,
      h('td', null, h('strong', null, r.name), r.countryId != null ? h('div', { class: 'muted' }, countryName(r.countryId) + ' only') : null), h('td', null, r.unit), h('td', { class: 'muted' }, r.incomeLabel), h('td', { class: 'muted' }, r.usageLabel),
      actions(btn('Edit', 'small', () => resourceDialog(r)), btn('Delete', 'small danger', () => remove('resourceTypes', { id: r.id }, `"${r.name}"`, 'Country resource plans and overrides for it are deleted too.'))))))
      : empty('No resource types.'),
    { actions: btn('+ Resource', 'primary small', () => resourceDialog(null)), hint: 'Each year a country\'s resource stock changes by income minus usage, adjusted by effects.' })];
    const type = assetTab === 'troops' ? 'Troops' : 'Equipment';
    const list = assetsFor(A, type).sort((x, y) => x.group.localeCompare(y.group) || x.name.localeCompare(y.name));
    const catName = h('input', { placeholder: 'New category', maxlength: 60, 'aria-label': 'New category name' });
    const catBtn = h('button', { class: 'btn', type: 'submit' }, 'Add');
    return [tabs, type === 'Troops' ? forceRegister({...A,slug},'Deployed troops') : null, h('div', { class: 'split' },
      panel(type + ' types', (list.length || type === 'Troops') ? table(['Name', 'Group', 'Unit', 'Category', { label: 'Plans', num: true }, ''], assetTableRows(list, type, 6, e => h('tr', null,
        h('td', null, h('strong', null, e.name), e.countryId != null ? h('div', { class: 'muted' }, countryName(e.countryId) + ' only') : null), h('td', null, e.group), h('td', null, e.unit),
        h('td', null, A.categories.find(c => c.id === e.categoryId)?.name ?? '—'), h('td', { class: 'num' }, String(A.plans.filter(p => p.equipmentId === e.id).length)),
        actions(btn('Edit', 'small', () => equipmentDialog(e)), btn('Delete', 'small danger', () => remove('equipment', { id: e.id }, `"${e.name}"`, 'All plans, overrides and effects for it are deleted too.'))))))
        : empty('No asset types yet.'), { actions: btn(type === 'Troops' ? '+ Troop type' : '+ Equipment', 'primary small', () => equipmentDialog(null, type)) }),
      panel('Categories', [
        h('form', { class: 'inline-form', onsubmit: async e => { e.preventDefault(); if (await save(catBtn, 'categories', { name: catName.value, showTotal: false }, 'Category added.')) catName.value = ''; } }, catName, catBtn),
        A.categories.length ? h('ul', { class: 'cat-list' }, [...A.categories].sort(byName).map(c => h('li', { class: 'cat-row' },
          h('span', null, h('strong', null, c.name), h('small', { class: 'muted' }, `${A.equipment.filter(e => e.categoryId === c.id).length} equipment types`)),
          check('Show total', c.showTotal, { onchange: e => save(e.target, 'categories', { ...c, showTotal: e.target.checked }, 'Category saved.') }),
          h('span', { class: 'row-btns' }, btn('Rename', 'link', () => renameDialog('categories', c, 'Rename category', 60)),
            btn('Delete', 'link danger', () => remove('categories', { id: c.id }, `the category "${c.name}"`, 'Equipment in it becomes uncategorised.'))))))
          : empty('No categories.')], { cls: 'aside', hint: 'Group equipment for totals, e.g. "Armour" or "Warships".' }))];
  };

  // ---------------------------------------------------------------- Stock Management
  let planCountry = null, planTab = 'equipment';
  function countryEffectDialog(cid, e) {
    modal(e ? 'Edit country effect' : `New effect for ${countryName(cid)}`, close => {
      const name = h('input', { value: e?.name || '', maxlength: 80, required: true });
      const options = assetsFor(A, planTab === 'troops' ? 'Troops' : 'Equipment', cid).sort(byName);
      const eq = sel(options.map(x => ({ value: x.id, label: x.name })), e?.equipmentId ?? options[0]?.id);
      const stage = sel([{ value: 1, label: 'Stage 1' }, { value: 2, label: 'Stage 2' }], e?.stage ?? 1);
      const kind = sel(['Percent', 'Flat'], e?.kind ?? 'Percent');
      const value = h('input', { type: 'number', step: 'any', value: e?.value ?? '' });
      const from = sel([{ value: '', label: 'Any year' }, ...yearOptions([e?.fromYear])], e?.fromYear ?? '');
      const to = sel([{ value: '', label: 'Until removed' }, ...yearOptions([e?.toYear])], e?.toYear ?? '');
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save effect');
      return h('form', { class: 'form-stack', onsubmit: async ev => {
        ev.preventDefault();
        if (await save(submit, 'individualEffects', { id: e?.id, countryId: cid, equipmentId: Number(eq.value), name: name.value, stage: Number(stage.value), kind: kind.value,
          value: value.value, fromYear: from.value, toYear: to.value }, 'Effect saved.')) close(true);
      } }, field('Name', name), field('Equipment', eq),
        h('div', { class: 'field-row' }, field('By', value, 'Negative values reduce production.'), field('As', kind), field('Stage', stage)),
        h('div', { class: 'field-row' }, field('From', from), field('Until', to)),
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }
  S.plans = a => {
    const list = sorted();
    if (!list.length) return empty('Add a country first. ', go('Countries', href('countries'), 'small'));
    if (ASSET_SUBTABS.some(t => t[0] === a)) planTab = a;
    else if (country(Number(a))) planCountry = Number(a);
    if (!country(planCountry)) planCountry = list[0].id;
    const cid = planCountry, c = country(cid);
    const plans = A.plans.filter(p => p.countryId === cid), rplans = A.resourcePlans.filter(p => p.countryId === cid);
    const fx = A.individualEffects.filter(e => e.countryId === cid), ov = A.stockOverrides.filter(o => o.countryId === cid), rov = A.resourceOverrides.filter(o => o.countryId === cid);
    const defaultYear = years()[0] ?? new Date().getFullYear();
    const planRow = (label, sub, plan, keyFields, defs, collection) => {
      const inputs = defs.map(([k, l]) => h('input', { type: 'number', step: 'any', value: plan?.[k] ?? (k === 'startYear' ? defaultYear : ''), 'aria-label': `${label} ${l}` }));
      const saveBtn = btn(plan ? 'Save' : 'Add plan', plan ? 'small' : 'small ghost', () => {
        const rec = { ...keyFields }; defs.forEach(([k], i) => { rec[k] = inputs[i].value; });
        save(saveBtn, collection, rec, plan ? 'Plan saved.' : 'Plan added.');
      });
      return h('tr', { class: plan ? null : 'unplanned' }, h('td', null, h('strong', null, label), h('div', { class: 'muted' }, sub)), inputs.map(i => h('td', null, i)),
        actions(saveBtn, plan ? btn('Remove', 'small danger', () => remove(collection, keyFields, `the ${label} plan`)) : null));
    };
    const eqDefs = [['startYear', 'Start year'], ['startingStock', 'Starting stock'], ['annualRaw', 'Annual production']];
    const resDefs = [['startYear', 'Start year'], ['startingStock', 'Starting stock'], ['annualIncome', 'Annual income'], ['annualUsage', 'Annual usage']];
    const type = planTab === 'troops' ? 'Troops' : 'Equipment';
    const equipment = assetsFor(A, type, cid).sort((x, y) => x.group.localeCompare(y.group) || x.name.localeCompare(y.name));
    const resources = assetsFor(A, 'Resource', cid);
    const eqIds = new Set(equipment.map(e => e.id));
    const overrides = (heading, collection, items, label, keyName, targets) => {
      const tsel = sel(targets.map(t => ({ value: t.id, label: t.name })), targets[0]?.id ?? '');
      const ysel = sel(years(), sYear() ?? years().at(-1) ?? '');
      const amount = h('input', { type: 'number', step: 'any', placeholder: 'Stock amount' });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Set override');
      const nameOf = id => targets.find(t => t.id === id)?.name ?? '?';
      return panel(heading, [
        targets.length && A.years.length ? h('form', { class: 'inline-form wide', onsubmit: async e => {
          e.preventDefault();
          if (amount.value === '') { toast('Enter an amount.', 'error'); amount.focus(); return; }
          if (await save(submit, collection, { countryId: cid, [keyName]: Number(tsel.value), year: Number(ysel.value), amount: amount.value }, 'Override saved.')) amount.value = '';
        } }, field(label, tsel), field('Year', ysel), field('Amount', amount), submit) : h('p', { class: 'muted' }, 'Requires at least one item and one year.'),
        items.length ? table([label, 'Year', { label: 'Amount', num: true }, ''], [...items].sort((x, y) => x.year - y.year).map(o => h('tr', null,
          h('td', null, nameOf(o[keyName])), h('td', null, String(o.year)), h('td', { class: 'num' }, fmt(o.amount)),
          actions(btn('Remove', 'small danger', () => remove(collection, { countryId: cid, [keyName]: o[keyName], year: o.year }, 'this override')))))) : null],
      { count: items.length, hint: 'An override replaces the projected stock for that year; later years build on it.' });
    };
    const csel = sel(list.map(x => ({ value: x.id, label: x.name })), cid, { 'aria-label': 'Country' });
    csel.addEventListener('change', () => ctx.navigate(href('plans', csel.value)));
    const toolbar = h('div', { class: 'toolbar' },
      h('label', { class: 'field inline' }, h('span', { class: 'field-label' }, 'Country'), csel),
      h('div', { class: 'toolbar-meta' }, h('span', null, 'Plans', h('strong', null, String(plans.length))), h('span', null, 'Resource plans', h('strong', null, String(rplans.length))),
        h('span', null, 'Effects', h('strong', null, String(fx.length))), h('span', null, 'Overrides', h('strong', null, String(ov.length + rov.length)))));
    if (planTab === 'resources') return [toolbar, assetSubtabs('plans', planTab),
      panel('Resource plans', resources.length ? table(['Resource', 'Start year', 'Starting stock', 'Annual income', 'Annual usage', ''], resources.map(r =>
        planRow(r.name, r.unit, rplans.find(p => p.resourceId === r.id), { countryId: cid, resourceId: r.id }, resDefs, 'resourcePlans')), 'inputs')
        : empty('Define resource types in Assets first. ', go('Assets', href('assets', 'resources'), 'small')), { count: c.name }),
      overrides('Resource overrides', 'resourceOverrides', rov, 'Resource', 'resourceId', resources)];
    return [toolbar, assetSubtabs('plans', planTab),
      panel(type + ' plans', (equipment.length || type === 'Troops') ? table([type, 'Start year', 'Starting stock', 'Annual production', ''], assetTableRows(equipment, type, 5, e =>
        planRow(e.name, `${e.group} · ${e.unit}`, plans.find(p => p.equipmentId === e.id), { countryId: cid, equipmentId: e.id }, eqDefs, 'plans')), 'inputs')
        : empty('Define asset types in Assets first. ', go('Assets', href('assets', planTab), 'small')),
      { count: c.name, hint: 'Starting stock applies in the start year; annual production is added in each later year before effects.' }),
      panel('Country effects', fx.some(e => eqIds.has(e.equipmentId)) ? table(['Effect', type, 'Stage', 'Value', 'Years', ''], fx.filter(e => eqIds.has(e.equipmentId)).map(e => h('tr', null,
        h('td', null, h('strong', null, e.name)), h('td', null, equipmentName(e.equipmentId)), h('td', null, `Stage ${e.stage}`),
        h('td', { class: e.value < 0 ? 'neg' : 'pos' }, e.kind === 'Percent' ? signed(e.value) + '%' : signed(e.value)), h('td', null, range(e.fromYear, e.toYear)),
        actions(btn('Edit', 'small', () => countryEffectDialog(cid, e)), btn('Delete', 'small danger', () => remove('individualEffects', { id: e.id }, `the effect "${e.name}"`))))))
        : empty('No country-specific effects.'),
      { actions: btn('+ Effect', 'primary small', () => countryEffectDialog(cid, null), { disabled: !equipment.length }),
        hint: 'Stage 1 effects modify planned production; stage 2 effects modify the stage 1 result. Percent effects scale, flat effects add.' }),
      overrides('Stock overrides', 'stockOverrides', ov.filter(o => eqIds.has(o.equipmentId)), type, 'equipmentId', equipment)];
  };

  // ---------------------------------------------------------------- Global effects
  // Effect editors shared by the directive dialog and the Global / Linked effects sections. peek() gives the
  // record as typed (for the summary row); read() checks it, shows what is missing and returns null if invalid.
  let editorSeq = 0;
  function globalEditor(e = {}) {
    const uid = ++editorSeq;
    const name = h('input', { value: e.name ?? '', maxlength: 80, placeholder: 'e.g. Industrial boost' });
    const descIn = h('input', { value: e.description || '', maxlength: 2000, placeholder: 'Optional public description' });
    const value = h('input', { type: 'number', step: 'any', value: e.value ?? 10 });
    const mode = sel(['Percent', 'Flat'], e.valueMode ?? 'Percent');
    const stage = sel([{ value: 1, label: 'Stage 1' }, { value: 2, label: 'Stage 2' }], e.stage ?? 1);
    const from = sel([{ value: '', label: 'Any year' }, ...yearOptions([e.fromYear])], e.fromYear ?? '');
    const to = sel([{ value: '', label: 'Removed by the team' }, ...yearOptions([e.toYear])], e.toYear ?? '');
    let domain = e.targetDomain === 'Resource' ? 'Resource' : 'Equipment';
    const chosen = { Equipment: [...(e.equipmentIds ?? [])], Resource: [...(e.resourceIds ?? [])] };
    const targetChips = h('div', { class: 'chips' });
    const drawTargets = () => {
      const items = domain === 'Equipment' ? [...A.equipment].sort(byName) : A.resourceTypes;
      clear(targetChips).append(...(items.length ? items.map(x => chip(scopedName(x) + (domain === 'Equipment' && assetType(x) === 'Troops' ? ' (Troops)' : ''), x.id, chosen[domain].includes(x.id), { onchange: ev => {
        chosen[domain] = ev.target.checked ? [...chosen[domain], x.id] : chosen[domain].filter(id => id !== x.id);
      } })) : [h('span', { class: 'muted' }, `No ${domain === 'Equipment' ? 'equipment' : 'resource'} types yet.`)]));
    };
    const seg = segmented(`domain-${uid}`, [['Equipment', 'Equipment / Troops'], ['Resource', 'Resources']], domain);
    seg.addEventListener('change', ev => { domain = ev.target.value; drawTargets(); });
    drawTargets();
    const countries = h('div', { class: 'chips' }, sorted().map(c => chip(c.name, c.id, (e.countryIds ?? []).includes(c.id))));
    const peek = () => ({ name: name.value.trim(), description: descIn.value, value: Number(value.value) || 0, valueMode: mode.value, stage: Number(stage.value),
      fromYear: numOrNull(from.value), toYear: numOrNull(to.value), targetDomain: domain,
      equipmentIds: domain === 'Equipment' ? chosen.Equipment : [], resourceIds: domain === 'Resource' ? chosen.Resource : [],
      countryIds: [...countries.querySelectorAll('input:checked')].map(i => Number(i.value)) });
    const read = () => {
      const r = peek();
      if (!r.name) { toast('Name the effect.', 'error'); name.focus(); return null; }
      if (!chosen[domain].length) { toast(`Choose what "${r.name}" changes.`, 'error'); seg.querySelector('input:checked')?.focus(); return null; }
      if (value.value === '') { toast(`Enter how much "${r.name}" changes.`, 'error'); value.focus(); return null; }
      if (r.fromYear != null && r.toYear != null && r.toYear < r.fromYear) { toast(`"${r.name}" must end in or after the year it starts.`, 'error'); to.focus(); return null; }
      return { ...r, value: value.value };
    };
    const el = h('div', { class: 'form-stack' },
      h('div', { class: 'field-row' }, field('Effect name', name, 'Delegates of the countries it reaches see this name.'), field('Shown to delegates as', descIn)),
      h('div', { class: 'field-row' }, field('Change by', value), field('As', mode), field('Stage', stage), field('From', from), field('Until', to)),
      group('What changes', [seg, targetChips]),
      group('Countries', countries, 'Leave every country unticked to apply the effect to all of them.'));
    return { el, peek, read };
  }
  function globalDialog(e, preset = {}) {
    modal(e ? 'Edit global effect' : 'New global effect', close => {
      const ed = globalEditor(e ?? { fromYear: numOrNull(defaultFrom()), ...preset });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save effect');
      return h('form', { class: 'form-stack', onsubmit: async ev => {
        ev.preventDefault();
        const r = ed.read(); if (!r) return;
        if (await save(submit, 'globalEffects', e ? { ...e, ...r } : r, 'Effect saved.')) close(true);
      } },
        e?.directiveId && dir(e.directiveId) ? h('p', { class: 'eyebrow' }, `Recorded with ${code(dir(e.directiveId))} · ${dir(e.directiveId).title}`) : null,
        ed.el,
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    }, { wide: true });
  }
  // Applying a draft that belongs to a directive applies all of the directive's effects and flags it "Effect applied".
  const applyDraftBtn = (kind, e, d) => btn(d ? `Apply with ${code(d)}` : 'Apply now', 'small primary', ev =>
    act(ev.currentTarget, () => api.applyDraft(slug, e.id, kind), d ? `${code(d)}: effects applied.` : 'Draft applied.'));
  const lastEffectNote = (d, e) => d && d.status === 'applied' && !effectsOf(d).some(x => x.e !== e && !x.e.isDraft) ? `${code(d)} returns to "Approved · needs effect".` : '';
  S.effects = () => {
    const list = [...A.globalEffects].sort((x, y) => (Number(!!y.isDraft) - Number(!!x.isDraft)) || y.id - x.id);
    return panel('Global effects', list.length ? effectGroups(list, 'Global') : empty('No global effects yet. ', btn('+ Global effect', 'small', () => globalDialog(null))),
    { actions: btn('+ Global effect', 'primary small', () => globalDialog(null)), hint: 'Global effects apply to many countries at once, e.g. sanctions, embargoes, a technology breakthrough or a reward for a strong directive.' });
  };

  // ---------------------------------------------------------------- Linked effects
  const measureLabel = m => m === 'Stock' ? 'stockpile' : 'deviance';
  const LINK_STAGES = [{ value: 1, label: 'Stage 1' }, { value: 2, label: 'Stage 2' }, { value: 3, label: 'Stockpile' }];
  const sourceStage = (e, s) => s.stage ?? (e.targetMeasure === 'Stock' ? 3 : e.stage ?? 1);
  const sourceMode = (e, s) => s.mode ?? e.valueMode ?? 'Flat';
  const effectNumber = new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 15, signDisplay: 'exceptZero' });
  const effectGroupOpen = new Map();
  const effectRowOpen = new Map();
  const effectTargets = (kind, e) => kind === 'Linked' ? [e.targetId] : e.targetDomain === 'Resource' ? e.resourceIds : e.equipmentIds;
  const stageBase = (stage, domain) => stage === 3 ? 'previous stockpile' : stage === 2 ? 'annual change after stage 1' :
    domain === 'Resource' ? 'planned annual income minus usage' : 'planned annual production';
  const stageEffect = (stage, domain, mode, value) => mode === 'Percent'
    ? `${value}% of ${stageBase(stage, domain)}` : `${value} in native units added to ${stageBase(stage, domain)}`;

  function effectGroups(list, kind, context = {}) {
    const label = `${kind} effects`, scope = `${context.countryId == null ? 'manage' : 'inspector'}:${kind}`;
    const groups = [[`Directive · ${label.toLowerCase()}`, list.filter(e => e.directiveId != null), true],
      [label, list.filter(e => e.directiveId == null), false]];
    return h('div', { class: 'manage-effect-groups' },
      context.countryId == null ? h('div', { class: 'manage-effect-headings', 'aria-hidden': 'true' }, ['Effect', 'Change', 'Applies to', 'Years'].map(title => h('span', null, title))) : null,
      groups.filter(([, effects]) => effects.length).map(([heading, effects, defaultOpen]) => {
        const groupKey = `${scope}:${heading}`;
        const section = h('details', { class: 'manage-effect-group', open: effectGroupOpen.get(groupKey) ?? defaultOpen },
          h('summary', null, h('span', { class: 'effect-chevron', 'aria-hidden': 'true' }, '›'), heading, h('span', { class: 'effect-count' }, effects.length)),
          effects.map(e => effectDisclosure(kind, e, context, `${scope}:${e.id}`)));
        section.addEventListener('toggle', () => effectGroupOpen.set(groupKey, section.open));
        return section;
      }));
  }

  function effectDisclosure(kind, e, { countryId, year, logistics }, rowKey) {
    const linked = kind === 'Linked', domain = e.targetDomain === 'Resource' ? 'Resource' : 'Equipment';
    const d = dir(e.directiveId), targets = effectTargets(kind, e);
    const targetText = targets.map(id => assetName(domain, id)).join(', ') || 'No targets';
    const value = linked ? `${e.sources.length} source${e.sources.length === 1 ? '' : 's'}` : `${effectNumber.format(e.value)}${e.valueMode === 'Percent' ? '%' : ''}`;
    const detail = (label, content) => [h('dt', null, label), h('dd', null, content)];
    const rules = linked ? e.sources.map(s => {
      const stage = sourceStage(e, s), mode = sourceMode(e, s);
      const calculation = `${effectNumber.format(s.factor)} × ${assetName(s.domain, s.id)} ${measureLabel(s.measure)}`;
      return h('li', null, h('strong', null, stage === 3 ? 'Stockpile' : `Stage ${stage}`),
        h('div', null, stageEffect(stage, domain, mode, `(${calculation})`)));
    }) : [h('li', null, h('strong', null, `Stage ${e.stage}`), h('div', null, stageEffect(e.stage, domain, e.valueMode, effectNumber.format(e.value))))];
    const summary = h('summary', null,
      h('span', { class: 'manage-effect-name' }, h('span', { class: 'effect-chevron', 'aria-hidden': 'true' }, '›'), h('span', null, e.name, e.isDraft ? h('small', { class: 'effect-draft' }, 'Draft · not applied') : null)),
      h('span', { class: 'manage-effect-change' }, h('strong', { class: linked ? '' : e.value < 0 ? 'neg' : 'pos' }, value), linked ? null : h('small', null, `Stage ${e.stage}`)),
      h('span', { class: 'manage-effect-target' }, targetText), h('small', { class: 'manage-effect-years' }, range(e.fromYear, e.toYear)));
    const breakdown = h('div', { class: 'manage-effect-breakdown' });
    const edit = linked ? linkedDialog : globalDialog;
    const content = h('div', { class: 'manage-effect-detail' },
      e.description ? h('p', null, e.description) : null,
      h('dl', null, detail('Applies to', targetText), detail('Countries', e.countryIds?.length ? e.countryIds.map(countryName).join(', ') : 'All countries'),
        detail('Years', range(e.fromYear, e.toYear)), detail('Origin', d ? `${code(d)} · ${d.title}` : e.directiveId != null ? `Directive ${e.directiveId}` : 'Academic ruling')),
      h('ul', { class: 'manage-effect-rules' }, rules), breakdown,
      h('div', { class: 'form-actions' }, countryId == null && e.isDraft ? applyDraftBtn(kind, e, d) : null,
        btn('Edit', 'small', () => edit((linked ? A.linkedEffects : A.globalEffects).find(x => x.id === e.id) || e)), countryId == null ? btn('Delete', 'small danger', () => remove(linked ? 'linkedEffects' : 'globalEffects', { id: e.id }, `the ${kind.toLowerCase()} effect "${e.name}"`, lastEffectNote(d, e))) : null));
    const row = h('details', { class: 'manage-effect-row', open: effectRowOpen.get(rowKey) ?? false }, summary, content);
    const showBreakdown = () => {
      if (!logistics || e.isDraft || breakdown.hasChildNodes()) return;
      append(breakdown, [h('h4', null, `Stage contributions in ${year} · ${countryName(countryId)}`), targets.map(id => {
        const asset = (domain === 'Resource' ? A.resourceTypes : A.equipment).find(a => a.id === id);
        const result = (domain === 'Resource' ? resourceRow : equipmentRow)(logistics, id, year);
        const lines = [result?.step1, result?.step2, result?.step3].flatMap(step => step?.lines ?? []).filter(line => line.scope === kind && line.effectId === e.id);
        return h('div', { class: 'manage-effect-contribution' }, h('strong', null, assetName(domain, id)),
          lines.length ? lines.map(line => h('span', null, `${line.stage === 3 ? 'Stockpile' : `Stage ${line.stage}`} · ${effectNumber.format(line.delta)} ${asset?.unit || 'units'}`)) :
            h('span', null, !result ? 'No stock plan' : result.beforeStart ? `Plan starts in ${result.startYear}` : result.isStart ? 'Starting stock year' : 'No contribution'),
          result?.override != null ? h('small', null, 'Stockpile set by manager override') : null);
      })]);
    };
    row.addEventListener('toggle', () => { effectRowOpen.set(rowKey, row.open); if (row.open) showBreakdown(); });
    if (row.open) showBreakdown();
    return row;
  }
  // One row of an effect table: the directive dialog, the ruling panel and the board use the same columns.
  const FX_HEADS = ['Type', 'Info', 'Changes', 'Effect', 'Countries', 'Years'];
  const linkedSummary = e => e.sources.map(x => `${signed(Number(x.factor)) || '0'}${sourceMode(e, x) === 'Percent' ? '%' : ''} × ${assetName(x.domain, x.id)} ${measureLabel(x.measure)}`).join('; ');
  const fxCells = (kind, e) => [
    h('td', null, tag(kind, kind === 'Linked' ? 'info' : 'accent'), e.isDraft ? h('div', { class: 'muted' }, 'Draft') : null),
    h('td', null, h('strong', null, e.name || 'Unnamed'), e.description ? h('div', { class: 'muted' }, e.description) : null),
    h('td', null, kind === 'Linked' ? (e.targetId ? assetName(e.targetDomain, e.targetId) : '—') : targetNames(e).join(', ') || h('span', { class: 'muted' }, 'Nothing yet')),
    h('td', null, kind === 'Linked' ? linkedSummary(e) || h('span', { class: 'muted' }, 'No sources') :
      [h('strong', { class: e.value < 0 ? 'neg' : 'pos' }, fxValue(e)), h('span', { class: 'muted' }, ` · stage ${e.stage}`)]),
    h('td', null, e.countryIds.length ? e.countryIds.map(countryName).join(', ') : 'All countries'),
    h('td', null, range(e.fromYear, e.toYear))];
  const fxTable = list => table(FX_HEADS, list.map(({ kind, e }) => h('tr', null, fxCells(kind, e))), 'fx-table');

  // Directive effects as an editable list (record / edit directive dialog). Each cell shows its value as text;
  // clicking it swaps in the controls for that value only. The row keeps a plain model that read() checks.
  const GRID_HEADS = ['Type', 'Name', 'Changes', 'Effect', 'Stage', 'Countries', 'Years', ''];
  const MODE_OPTS = [{ value: 'Percent', label: '%' }, { value: 'Flat', label: 'flat' }];
  const assetKeys = () => [...[...A.equipment].sort(byName).map(x => `Equipment:${x.id}`), ...[...A.resourceTypes].sort(byName).map(x => `Resource:${x.id}`)];
  const newSource = (domain, id) => ({ ...parseAsset(assetKeys().find(k => k !== `${domain}:${id}`) ?? assetKeys()[0]), measure: 'Stock', stage: 1, mode: 'Flat', factor: 1 });
  function fxModel(kind, e = {}) {
    const base = { kind, id: e.id ?? null, name: e.name ?? '', description: e.description ?? '', fromYear: e.fromYear ?? null, toYear: e.toYear ?? null, countryIds: [...(e.countryIds ?? [])] };
    if (kind === 'Global') return { ...base, value: e.value ?? 10, valueMode: e.valueMode ?? 'Percent', stage: e.stage ?? 1,
      targetDomain: e.targetDomain === 'Resource' ? 'Resource' : 'Equipment', equipmentIds: [...(e.equipmentIds ?? [])], resourceIds: [...(e.resourceIds ?? [])] };
    const t = e.targetId ? { domain: e.targetDomain, id: e.targetId } : parseAsset(assetKeys()[0] ?? 'Equipment:0');
    const sources = e.sources ? e.sources.map(x => ({ domain: x.domain, id: x.id, measure: x.measure, stage: sourceStage(e, x), mode: sourceMode(e, x), factor: x.factor }))
      : [newSource(t.domain, t.id)];
    return { ...base, targetDomain: t.domain, targetId: t.id, sources };
  }
  const toggleId = (list, id, on) => (on ? [...new Set([...list, id])] : list.filter(v => v !== id));
  const checklist = (items, selected, onToggle) => h('div', { class: 'fx-checks' }, items.length
    ? items.map(x => check(scopedName(x) + (x.assetType === 'Troops' ? ' (Troops)' : ''), selected.includes(x.id), { onchange: ev => onToggle(x.id, ev.target.checked) })) : h('span', { class: 'muted' }, 'None defined yet.'));

  // A click-to-edit cell. Enter, a click outside the cell or tabbing out of it closes the editor;
  // Escape closes only the cell, not the dialog.
  function editableCell(label, show, edit) {
    const td = h('td', { class: 'fx-cell' });
    let open = false;
    const outside = ev => { if (!td.contains(ev.target)) close(); };
    const onEsc = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); td.querySelector('button')?.focus(); } };
    const paint = () => clear(td).append(h('button', { type: 'button', class: 'fx-cell-btn', 'aria-label': `Edit ${label}`, onclick: openCell }, show()));
    function close() {
      if (!open) return;
      open = false;
      document.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', onEsc, true);
      paint();
    }
    function openCell() {
      if (open) return;
      open = true;
      clear(td).append(h('div', { class: 'fx-cell-edit', role: 'group', 'aria-label': label }, edit()));
      document.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', onEsc, true);
      td.querySelector('input, select, button')?.focus();
    }
    td.addEventListener('focusout', ev => { if (open && ev.relatedTarget && !td.contains(ev.relatedTarget)) close(); });
    td.addEventListener('keydown', ev => {
      if (open && ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); close(); td.querySelector('button')?.focus(); }
    });
    paint();
    return { td, open: openCell, close };
  }

  function effectRow(kind, e, onRemove) {
    let m = fxModel(kind, e);
    const row = h('tr', { class: 'fx-grid-row' });
    let cells = {};
    const muted = t => h('span', { class: 'muted' }, t);
    const sourcesEditor = () => {
      const host = h('div', { class: 'fx-sources' });
      const draw = () => clear(host).append(...m.sources.map((x, i) => h('div', { class: 'fx-source' },
        h('input', { type: 'number', step: 'any', value: x.factor, 'aria-label': 'Factor', oninput: ev => { x.factor = ev.target.value; } }),
        sel(MODE_OPTS, x.mode, { 'aria-label': 'Factor mode', onchange: ev => { x.mode = ev.target.value; } }),
        h('span', { class: 'muted' }, '×'),
        assetSelect(`${x.domain}:${x.id}`, { 'aria-label': 'Source asset', onchange: ev => Object.assign(x, parseAsset(ev.target.value)) }),
        sel([{ value: 'Stock', label: 'stockpile' }, { value: 'Deviance', label: 'deviance' }], x.measure, { 'aria-label': 'Source value', onchange: ev => { x.measure = ev.target.value; } }),
        sel(LINK_STAGES, x.stage, { 'aria-label': 'Stage', onchange: ev => { x.stage = Number(ev.target.value); } }),
        h('button', { type: 'button', class: 'icon-btn danger', 'aria-label': 'Remove source', onclick: () => { m.sources.splice(i, 1); draw(); } }, '×'))),
        h('div', null, btn('+ Source', 'small', () => { m.sources.push(newSource(m.targetDomain, m.targetId)); draw(); host.querySelectorAll('.fx-source input')[m.sources.length - 1]?.focus(); })));
      draw();
      return host;
    };
    const targetsEditor = () => {
      const list = h('div');
      const drawList = () => clear(list).append(m.targetDomain === 'Equipment'
        ? checklist([...A.equipment].sort(byName), m.equipmentIds, (id, on) => { m.equipmentIds = toggleId(m.equipmentIds, id, on); })
        : checklist([...A.resourceTypes].sort(byName), m.resourceIds, (id, on) => { m.resourceIds = toggleId(m.resourceIds, id, on); }));
      const seg = segmented(`fxdom-${++editorSeq}`, [['Equipment', 'Equipment / Troops'], ['Resource', 'Resources']], m.targetDomain);
      seg.addEventListener('change', ev => { m.targetDomain = ev.target.value; drawList(); });
      drawList();
      return [seg, list];
    };
    const build = () => {
      const g = m.kind === 'Global';
      cells = {
        type: editableCell('type', () => tag(m.kind, g ? 'accent' : 'info'), () => sel(['Global', 'Linked'], m.kind, { 'aria-label': 'Effect type', onchange: ev => {
          // Switching type keeps the name, years and countries; the rest starts fresh.
          Object.values(cells).forEach(c => c.close());
          m = fxModel(ev.target.value, { name: m.name, description: m.description, fromYear: m.fromYear, toYear: m.toYear, countryIds: m.countryIds });
          build(); cells.type.td.querySelector('button')?.focus();
        } })),
        info: editableCell('name and description', () => [m.name.trim() ? h('strong', null, m.name) : h('span', { class: 'fx-name-missing' }, 'Name required'), m.description ? h('div', { class: 'muted' }, m.description) : null], () => [
          h('input', { value: m.name, maxlength: 80, required: true, placeholder: 'Effect name (required)', 'aria-label': 'Effect name, required', oninput: ev => { m.name = ev.target.value; } }),
          h('input', { value: m.description, maxlength: 2000, placeholder: 'Optional public description', 'aria-label': 'Description', oninput: ev => { m.description = ev.target.value; } })]),
        changes: g
          ? editableCell('what changes', () => targetNames(m).join(', ') || muted('Choose…'), targetsEditor)
          : editableCell('affected asset', () => m.targetId ? assetName(m.targetDomain, m.targetId) : muted('Choose…'),
            () => assetSelect(`${m.targetDomain}:${m.targetId}`, { 'aria-label': 'Affected asset', onchange: ev => { const t = parseAsset(ev.target.value); m.targetDomain = t.domain; m.targetId = t.id; } })),
        effect: g
          ? editableCell('effect size', () => { const v = Number(m.value) || 0; return h('strong', { class: v < 0 ? 'neg' : 'pos' }, fxValue({ value: v, valueMode: m.valueMode })); },
            () => h('div', { class: 'fx-pair' },
              h('input', { type: 'number', step: 'any', value: m.value, 'aria-label': 'Change by', oninput: ev => { m.value = ev.target.value; } }),
              sel(MODE_OPTS, m.valueMode, { 'aria-label': 'Percent or flat', onchange: ev => { m.valueMode = ev.target.value; } })))
          : editableCell('sources', () => linkedSummary(m) || muted('No sources'), sourcesEditor),
        stage: g
          ? editableCell('stage', () => `Stage ${m.stage}`, () => sel([{ value: 1, label: 'Stage 1' }, { value: 2, label: 'Stage 2' }], m.stage, { 'aria-label': 'Stage', onchange: ev => { m.stage = Number(ev.target.value); } }))
          : { td: h('td', { class: 'fx-cell muted' }, h('span', { class: 'fx-static' }, 'Per source')), open() {}, close() {} },
        countries: editableCell('countries', () => m.countryIds.length ? m.countryIds.map(countryName).join(', ') : 'All countries', () => [
          checklist(sorted(), m.countryIds, (id, on) => { m.countryIds = toggleId(m.countryIds, id, on); }),
          h('small', { class: 'field-hint' }, 'None ticked: every country.')]),
        years: editableCell('years', () => range(m.fromYear, m.toYear), () => h('div', { class: 'fx-pair' },
          sel([{ value: '', label: 'Any year' }, ...yearOptions([m.fromYear])], m.fromYear ?? '', { 'aria-label': 'From', onchange: ev => { m.fromYear = numOrNull(ev.target.value); } }),
          h('span', { class: 'muted' }, '–'),
          sel([{ value: '', label: 'Until removed' }, ...yearOptions([m.toYear])], m.toYear ?? '', { 'aria-label': 'Until', onchange: ev => { m.toYear = numOrNull(ev.target.value); } })))
      };
      clear(row).append(...Object.values(cells).map(c => c.td),
        h('td', { class: 'actions' }, h('button', { type: 'button', class: 'icon-btn danger', 'aria-label': `Remove ${m.name || 'effect'}`, onclick: onRemove }, '×')));
    };
    build();
    const read = n => {
      Object.values(cells).forEach(c => c.close());
      const bad = (msg, key) => { toast(`Effect ${n}${m.name.trim() ? ` "${m.name.trim()}"` : ''}: ${msg}`, 'error'); cells[key].open(); return null; };
      if (!m.name.trim()) return bad('enter a name.', 'info');
      if (m.kind === 'Global') {
        if (!(m.targetDomain === 'Resource' ? m.resourceIds : m.equipmentIds).length) return bad('choose what it changes.', 'changes');
        if (m.value === '' || !Number.isFinite(Number(m.value))) return bad('enter how much it changes.', 'effect');
      } else {
        if (!m.targetId) return bad('choose the affected asset.', 'changes');
        if (!m.sources.length) return bad('add at least one source.', 'effect');
        if (m.sources.some(x => x.domain === m.targetDomain && x.id === m.targetId)) return bad('the affected asset cannot also be one of its sources.', 'effect');
        if (m.sources.some(x => x.factor === '' || !Number.isFinite(Number(x.factor)))) return bad('enter a factor for every source.', 'effect');
      }
      if (m.fromYear != null && m.toYear != null && m.toYear < m.fromYear) return bad('it must end in or after the year it starts.', 'years');
      const common = { kind: m.kind, id: m.id, name: m.name.trim(), description: m.description, fromYear: m.fromYear, toYear: m.toYear, countryIds: m.countryIds };
      return m.kind === 'Global'
        ? { ...common, value: m.value, valueMode: m.valueMode, stage: m.stage, targetDomain: m.targetDomain,
          equipmentIds: m.targetDomain === 'Equipment' ? m.equipmentIds : [], resourceIds: m.targetDomain === 'Resource' ? m.resourceIds : [] }
        : { ...common, targetDomain: m.targetDomain, targetId: m.targetId, sources: m.sources };
    };
    return { row, read, open: key => cells[key]?.open() };
  }
  const assetSelect = (value, attrs = {}) => h('select', attrs,
    [['Equipment', 'Equipment'], ['Troops', 'Equipment'], ['Resource', 'Resource']]
      .map(([type, domain]) => [type, domain, assetsFor(A, type).sort(byName)]).filter(([, , items]) => items.length)
      .map(([type, domain, items]) => h('optgroup', { label: type === 'Resource' ? 'Resources' : type },
        items.map(x => h('option', { value: `${domain}:${x.id}`, selected: `${domain}:${x.id}` === value }, scopedName(x))))));
  function linkedEditor(e = {}) {
    const firstAsset = A.equipment.length ? `Equipment:${[...A.equipment].sort(byName)[0].id}` : `Resource:${A.resourceTypes[0]?.id}`;
    const draft = { name: '', description: '', targetDomain: null, targetId: null, fromYear: null, toYear: null, countryIds: [], sources: [], ...structuredClone(e) };
    const name = h('input', { value: draft.name, maxlength: 80, placeholder: 'e.g. Oil consumption' });
    const descIn = h('input', { value: draft.description, maxlength: 2000, placeholder: 'Shown to delegates on the Assets page' });
    const target = assetSelect(draft.targetId ? `${draft.targetDomain}:${draft.targetId}` : firstAsset);
    const from = sel([{ value: '', label: 'Any year' }, ...yearOptions([draft.fromYear])], draft.fromYear ?? '');
    const to = sel([{ value: '', label: 'Until removed' }, ...yearOptions([draft.toYear])], draft.toYear ?? '');
    const rowsHost = h('div', { class: 'source-rows' });
    const sourceRows = [];
    const emptyNote = h('p', { class: 'muted' }, 'No sources yet. Add the assets whose values drive this effect.');
    const syncEmpty = () => { emptyNote.hidden = sourceRows.length > 0; };
    const addSource = src => {
      const asset = assetSelect(src ? `${src.domain}:${src.id}` : firstAsset, { 'aria-label': 'Source asset' });
      const m = sel([{ value: 'Stock', label: 'Stockpile' }, { value: 'Deviance', label: 'Deviance (change)' }], src?.measure ?? 'Stock', { 'aria-label': 'Source value' });
      const st = sel(LINK_STAGES, src ? sourceStage(draft, src) : 1, { 'aria-label': 'Stage' });
      const md = sel(['Flat', 'Percent'], src ? sourceMode(draft, src) : 'Flat', { 'aria-label': 'Factor mode' });
      const factor = h('input', { type: 'number', step: 'any', value: src?.factor ?? 1, 'aria-label': 'Factor' });
      const entry = { asset, m, st, md, factor };
      const row = h('div', { class: 'source-row' }, asset, m, st, md, factor,
        h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'Remove source', onclick: () => {
          sourceRows.splice(sourceRows.indexOf(entry), 1); row.remove(); syncEmpty(); rowsHost.dispatchEvent(new Event('change', { bubbles: true })); } }, '×'));
      sourceRows.push(entry); rowsHost.append(row); syncEmpty();
      return entry;
    };
    draft.sources.forEach(addSource);
    // A new linked effect starts with one source row to fill in.
    if (!e.id && !draft.sources.length) { const first = addSource(null); if (first.asset.value === target.value) first.asset.selectedIndex = Math.min(1, first.asset.options.length - 1); }
    syncEmpty();
    const countries = h('div', { class: 'chips' }, sorted().map(c => chip(c.name, c.id, draft.countryIds.includes(c.id))));
    const peek = () => {
      const t = parseAsset(target.value);
      return { name: name.value.trim(), description: descIn.value, targetDomain: t.domain, targetId: t.id,
        sources: sourceRows.map(r => ({ ...parseAsset(r.asset.value), measure: r.m.value, stage: Number(r.st.value), mode: r.md.value, factor: r.factor.value })),
        fromYear: numOrNull(from.value), toYear: numOrNull(to.value), countryIds: [...countries.querySelectorAll('input:checked')].map(i => Number(i.value)) };
    };
    const read = () => {
      const r = peek();
      if (!r.name) { toast('Name the linked effect.', 'error'); name.focus(); return null; }
      if (!r.sources.length) { toast(`Add at least one source to "${r.name}".`, 'error'); return null; }
      if (r.sources.some(x => x.domain === r.targetDomain && x.id === r.targetId)) { toast('The affected asset cannot also be one of its sources.', 'error'); target.focus(); return null; }
      if (r.sources.some(x => x.factor === '')) { toast(`Enter a factor for every source of "${r.name}".`, 'error'); return null; }
      if (r.fromYear != null && r.toYear != null && r.toYear < r.fromYear) { toast(`"${r.name}" must end in or after the year it starts.`, 'error'); to.focus(); return null; }
      return r;
    };
    const el = h('div', { class: 'form-stack' },
      h('div', { class: 'field-row' }, field('Name', name), field('Description', descIn)),
      h('div', { class: 'field-row' }, field('Affected asset', target), field('From', from), field('Until', to)),
      h('div', { class: 'effect-fields' },
        h('p', { class: 'field-label' }, 'Driven by · factor × source value, same year'),
        h('div', { class: 'source-row source-head', 'aria-hidden': 'true' }, h('span', null, 'Source asset'), h('span', null, 'Value'), h('span', null, 'Stage'), h('span', null, 'Mode'), h('span', null, 'Factor'), h('span')),
        rowsHost, emptyNote,
        h('div', { class: 'form-actions start' }, btn('+ Add source', 'small', () => { addSource(null).asset.focus(); rowsHost.dispatchEvent(new Event('change', { bubbles: true })); }),
          h('small', { class: 'field-hint' }, 'Negative factors reduce the asset.'))),
      group('Countries', countries, 'Leave every country unticked to apply it to all of them.'));
    return { el, peek, read };
  }
  function linkedDialog(e, preset = {}) {
    modal(e ? 'Edit linked effect' : 'New linked effect', close => {
      const ed = linkedEditor(e ?? preset);
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save linked effect');
      return h('form', { class: 'form-stack', onsubmit: async ev => {
        ev.preventDefault();
        const r = ed.read(); if (!r) return;
        if (await save(submit, 'linkedEffects', { ...r, id: e?.id, directiveId: e?.directiveId ?? null, isDraft: !!e?.isDraft }, 'Linked effect saved.')) close(true);
      } },
        e?.directiveId && dir(e.directiveId) ? h('p', { class: 'eyebrow' }, `Recorded with ${code(dir(e.directiveId))} · ${dir(e.directiveId).title}`) : null,
        ed.el,
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    }, { wide: true });
  }
  S.linked = () => {
    const list = [...A.linkedEffects].sort(byName);
    const hasAssets = A.equipment.length + A.resourceTypes.length >= 2;
    return h('div', { class: 'split' },
      panel('Linked effects', list.length ? effectGroups(list, 'Linked')
        : empty(hasAssets ? 'No linked effects yet.' : 'Define at least two assets in Assets first.'),
      { actions: btn('+ Linked effect', 'primary small', () => linkedDialog(null), { disabled: !hasAssets }) }),
      panel('How linked effects work', [h('p', { class: 'hint' }, 'A linked effect changes one asset based on other assets in the same year, e.g. oil consumption following the stockpile of tanks.'),
        table(['Term', 'Meaning'], [['Source', 'Factor × the source\'s stockpile or deviance'], ['Stage 1 / 2', 'Applied to the annual change at that stage'], ['Stockpile', 'Applied to the stock after step 2'], ['Flat', 'Result added in native units'], ['%', 'Result is a percent of the stage base, or of the previous stockpile']]
          .map(([k, v]) => h('tr', null, h('td', null, h('strong', null, k)), h('td', null, v))), 'compact'),
        h('p', { class: 'hint' }, 'Sources without a plan count as 0. Circular links between assets are rejected when saving.')], { cls: 'aside' }));
  };

  // ---------------------------------------------------------------- drawing and navigation
  function draw({ keepScroll = false } = {}) {
    const y = window.scrollY;
    const [, label, text] = SECTION_LIST.find(s => s[0] === key);
    nav.querySelectorAll('.nav-link').forEach(a => { const on = a.dataset.key === key; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    title.textContent = label; desc.textContent = text; crumbHere.textContent = label;
    disposeMap();
    clear(main);
    try { append(main, [S[key](arg)]); }
    catch (e) { console.error(e); main.append(h('div', { class: 'empty' }, 'This section could not be drawn. Reload the page.')); }
    main.dataset.section = key;
    document.body.dataset.section = key;
    document.title = `${label} · Manage · MUN Crisis Hub`;
    if (keepScroll) window.scrollTo(0, y);
  }
  function show(section, a) {
    key = SECTION_LIST.some(s => s[0] === section) ? section : HOME;
    arg = a ?? null;
    draw();
    // Only move focus and scroll when the section itself changes, not when picking an item inside it.
    if (key !== lastKey && lastKey !== null) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    lastKey = key;
  }

  // Section filter: filter the nav, Ctrl+K to focus, Enter opens the first match.
  function filterNav() {
    const q = jump.value.trim().toLowerCase();
    const links = [...nav.querySelectorAll('.nav-link')];
    links.forEach(a => { a.hidden = q ? !a.dataset.label.toLowerCase().includes(q) : collapsedGroups.has(a.dataset.group); });
    nav.querySelectorAll('.nav-group-toggle').forEach(g => { g.hidden = !!q; });
    noMatch.hidden = !q || links.some(a => !a.hidden);
  }
  jump.addEventListener('input', filterNav);
  jump.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const first = [...nav.querySelectorAll('.nav-link')].find(a => !a.hidden); if (first) { ctx.navigate(first.getAttribute('href')); jump.value = ''; filterNav(); } }
    if (e.key === 'Escape') { jump.value = ''; filterNav(); jump.blur(); }
  });
  const onKey = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); jump.focus(); } };
  window.addEventListener('keydown', onKey);

  // Other academics' changes: poll the revision and redraw when nothing is being edited here.
  const busy = () => document.querySelector('.app-modal-backdrop, .marker-modal-backdrop, .marker-placement-hint:not([hidden]), [data-paint-busy]') || titleField.contains(document.activeElement) || (main.contains(document.activeElement) && document.activeElement.matches('input, select, textarea'));
  const poll = setInterval(async () => {
    if (document.hidden) return;
    try {
      const r = await api.revision(slug);
      if (r.revision !== A.revision && !busy()) await refresh();
    } catch { /* offline for a moment: try again on the next tick */ }
  }, 8000);

  drawChrome();
  return {
    slug, show,
    mount(target) { clear(target).append(shell); },
    destroy() { disposeMap(); clearInterval(poll); window.removeEventListener('keydown', onKey); who.close(); delete document.body.dataset.section; }
  };
}
