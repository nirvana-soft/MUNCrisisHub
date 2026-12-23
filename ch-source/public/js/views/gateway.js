import { h, append, clear, alertBox, run, toast, modal } from '../dom.js';
import { api } from '../api.js';
import { siteLink } from '../site.js';
import { PREF_DEFAULTS } from '../prefs.js';
import { btn, tag, panel, table, field, segmented, empty } from './manage.js';
import { workspaceHead } from './workspace.js';

// Scenario rows (Scenarios, Managed scenarios): name and address, the viewer's access, and the ways to open it.
function scenarioTable(list, { manageFirst = false } = {}) {
  return table(['Scenario', 'Access', ''], list.map(s => {
    const open = siteLink(false, `#/s/${encodeURIComponent(s.slug)}`, { class: `btn small${manageFirst ? '' : ' primary'}` }, manageFirst ? 'View public map' : 'Open scenario');
    const manage = s.canManage ? siteLink(true, `#/s/${encodeURIComponent(s.slug)}`, { class: `btn small${manageFirst ? ' primary' : ''}` }, manageFirst ? 'Manage scenario' : 'Manage') : null;
    return h('tr', null,
      h('td', null,
        h('div', { class: 'ws-title-line' }, h('strong', null, s.name), s.isDefault ? tag('Default', 'accent') : null),
        h('div', { class: 'muted' }, h('span', { class: 'mono' }, `#/s/${s.slug}`), s.description ? ` · ${s.description}` : '')),
      h('td', null, tag(s.access, s.access === 'Owner' ? 'ok' : s.access === 'Delegate' ? 'muted' : 'info')),
      h('td', { class: 'actions' }, h('div', { class: 'row-btns' }, manageFirst ? [manage, open] : [open, manage])));
  }));
}

// Creating a scenario uses one license key; the new scenario's owner is the signed-in account.
export function newScenarioDialog(onCreated) {
  modal('New scenario', close => {
    const slugify = v => v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    const name = h('input', { maxlength: 80, required: true });
    const slug = h('input', { maxlength: 40, placeholder: 'e.g. cuban-crisis', required: true });
    const desc = h('textarea', { maxlength: 400, rows: 3 });
    const key = h('input', { maxlength: 24, placeholder: 'XXXX-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false', class: 'license-input' });
    name.addEventListener('input', () => { if (!slug.dataset.touched) slug.value = slugify(name.value); });
    slug.addEventListener('input', () => { slug.dataset.touched = '1'; });
    const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Create scenario');
    return h('form', { class: 'form-stack', onsubmit: async e => {
      e.preventDefault();
      const ok = await run(submit, () => api.createScenario({ name: name.value, slug: slug.value, description: desc.value, licenseKey: key.value }), 'Scenario created. The license key has been used.');
      if (ok) { close(true); onCreated?.(); }
    } }, field('Name', name), field('Address', slug, 'Lowercase letters, digits and dashes.'), field('Description', desc),
      field('License key', key, 'Each scenario uses one license key. Ask a site administrator for one.'),
      h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
  });
}

// Landing page of the management site (manage.localhost / manage.domain).
export async function renderManageHome(page, ctx) {
  document.title = 'Manage · MUN Crisis Hub';
  const draw = async () => {
    const { scenarios } = await api.scenarios();
    const managed = scenarios.filter(s => s.canManage).sort((a, b) => (b.isDefault - a.isDefault) || a.name.localeCompare(b.name));
    append(clear(page), [
      workspaceHead('Managed scenarios', 'Edit settings, countries, dates, map layers, equipment, resources, country plans, global effects and linked effects.',
        btn('+ New scenario', 'primary', () => newScenarioDialog(draw))),
      panel('Scenarios you manage', managed.length ? scenarioTable(managed, { manageFirst: true })
        : empty('You do not manage any scenario. Create one with a license key, or ask a site administrator to make you a scenario manager.'), { count: managed.length })]);
  };
  await draw();
}

export async function renderGateway(page, ctx) {
  document.title = 'Scenarios · MUN Crisis Hub';
  const isAdmin = ctx.user.role === 'SiteAdmin';
  const draw = async () => {
    const { scenarios } = await api.scenarios();
    scenarios.sort((a, b) => (b.isDefault - a.isDefault) || a.name.localeCompare(b.name));
    const managed = scenarios.filter(s => s.canManage), visiting = scenarios.filter(s => !s.canManage);
    append(clear(page), [
      workspaceHead('Scenarios', 'Open a crisis scenario to view its atlas map, timeline and country logistics.',
        isAdmin ? h('a', { class: 'btn', href: '#/manage' }, 'Import archive') : null,
        btn('+ New scenario', 'primary', () => newScenarioDialog(draw))),
      scenarios.length ? [
        managed.length ? panel('Scenarios you manage', scenarioTable(managed), { count: managed.length }) : null,
        visiting.length ? panel('Delegate access', scenarioTable(visiting), { count: visiting.length }) : null]
        : panel('Scenarios', empty('You have not been given access to any scenario yet. Create one with a license key, or ask a site administrator to add you.'))]);
  };
  await draw();
}

export async function renderLogin(page, ctx) {
  document.title = 'Sign in · MUN Crisis Hub';
  if (ctx.user) { ctx.navigate('#/'); return; }
  const error = h('div');
  const user = h('input', { name: 'username', autocomplete: 'username', required: true });
  const pass = h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const submit = h('button', { class: 'button primary', type: 'submit' }, 'Sign in');
  const form = h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault();
    error.replaceChildren();
    if (!user.value.trim() || !pass.value) { error.append(alertBox('error', 'Enter your username and password.')); return; }
    submit.disabled = true;
    try {
      const { user: u } = await api.login(user.value.trim(), pass.value);
      ctx.setUser(u);
      ctx.navigate('#/');
    } catch (err) { error.append(alertBox('error', err.message)); pass.value = ''; pass.focus(); }
    finally { submit.disabled = false; }
  } },
    h('label', null, 'Username', user), h('label', null, 'Password', pass), submit);
  page.append(h('div', { class: 'auth-screen' }, h('section', { class: 'panel auth-card' },
    h('div', { class: 'eyebrow' }, 'SECURE ACCESS'), h('h1', null, 'Sign in'),
    h('p', null, 'Use the account issued by your conference secretariat.'), error, form)));
  user.focus();
}

// Account page: #/account (password) and #/account/preferences (interface preferences).
export async function renderAccount(page, ctx) {
  const u = ctx.user;
  if (ctx.sub === 'preferences') {
    document.title = 'Preferences · MUN Crisis Hub';
    const prefs = buildPreferences(ctx);
    append(page, [
      workspaceHead('Preferences', 'Saved to your account, so they apply on the public and manage sites and on every device you sign in on. Changes save as soon as you pick them.',
        btn('Reset to defaults', '', e => prefs.reset(e.currentTarget))),
      prefs.el]);
    return;
  }
  document.title = 'Account · MUN Crisis Hub';
  append(page, [
    workspaceHead('Account', 'Your sign-in details and password.'),
    h('div', { class: 'split' }, passwordPanel(),
      panel('Signed in as', h('dl', { class: 'ws-facts' },
        h('dt', null, 'Username'), h('dd', null, u.username),
        h('dt', null, 'Role'), h('dd', null, u.role === 'SiteAdmin' ? 'Site administrator' : 'Standard account'))))]);
}

function passwordPanel() {
  const msg = h('div');
  const cur = h('input', { type: 'password', autocomplete: 'current-password' });
  const next = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const again = h('input', { type: 'password', autocomplete: 'new-password' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Change password');
  return panel('Change password', [msg,
    h('form', { class: 'form-stack ws-narrow', onsubmit: async e => {
      e.preventDefault(); msg.replaceChildren();
      if (next.value.length < 8) { msg.append(alertBox('error', 'The new password must be at least 8 characters.')); return; }
      if (next.value !== again.value) { msg.append(alertBox('error', 'The new passwords do not match.')); return; }
      const ok = await run(submit, () => api.changePassword(cur.value, next.value));
      if (ok) { msg.append(alertBox('success', 'Password changed.')); cur.value = next.value = again.value = ''; }
    } }, field('Current password', cur), field('New password', next, 'At least 8 characters.'), field('Repeat new password', again),
      h('div', { class: 'form-actions start' }, submit))],
    { hint: 'Changing your password signs out your other sessions.' });
}

// Each preference: [key, title, explanation, [[value, label], ...]]. The values match the server's list.
const PREF_GROUPS = [
  ['Display', [
    ['scale', 'Interface size', 'Makes everything smaller or larger: text, buttons, tables and spacing.', [['80', '80%'], ['90', '90%'], ['100', '100%'], ['110', '110%']]],
    ['density', 'Density', 'Compact tightens the spacing in panels, tables and forms so more fits on screen.', [['comfortable', 'Comfortable'], ['compact', 'Compact']]],
    ['motion', 'Animations', 'Reduced turns off transitions and animations.', [['full', 'On'], ['reduce', 'Reduced']]]]],
  ['Sidebar', [
    ['sidebar', 'Sidebar', 'Collapsed shows icons only; expanded shows section names. The arrow in the sidebar switches it too.', [['collapsed', 'Collapsed'], ['expanded', 'Expanded']]],
    ['sidebarSize', 'Sidebar size', 'Small uses a narrower sidebar with smaller icons.', [['regular', 'Regular'], ['small', 'Small']]]]],
  ['Manage site', [
    ['home', 'Start page', 'The section a scenario opens on.', [['board', 'Review board'], ['inbox', 'Inbox'], ['directives', 'Directives']]],
    ['directiveOpen', 'Clicking a directive row', 'In the Directives table: open a read-only preview first, or go straight to editing.', [['preview', 'Preview'], ['edit', 'Edit']]]]]
];

// Every change saves straight away. A choice only shows as applied once the server has saved it.
function buildPreferences(ctx) {
  let current = { ...PREF_DEFAULTS, ...(ctx.user.prefs || {}) };
  const inputs = [];
  const sync = () => inputs.forEach(i => { i.checked = current[i.name] === i.value; });
  const save = async (patch, message = 'Preferences saved.') => {
    inputs.forEach(i => { i.disabled = true; });
    try {
      const { user } = await api.savePrefs(patch);
      ctx.setUser(user);
      current = { ...PREF_DEFAULTS, ...user.prefs };
      toast(message);
    } catch (e) { toast(e.message, 'error'); }
    finally { inputs.forEach(i => { i.disabled = false; }); sync(); }
  };
  const row = ([key, title, text, opts]) => {
    const seg = segmented(key, opts, current[key], { 'aria-labelledby': `pref-${key}` });
    seg.querySelectorAll('input').forEach(input => {
      inputs.push(input);
      input.addEventListener('change', () => { if (input.checked) save({ [key]: input.value }); });
    });
    return h('div', { class: 'ws-pref' }, h('div', { id: `pref-${key}` }, h('strong', null, title), h('p', { class: 'muted' }, text)), seg);
  };
  return {
    el: PREF_GROUPS.map(([legend, rows]) => panel(legend, h('div', { class: 'ws-prefs' }, rows.map(row)))),
    reset: button => run(button, () => save({ ...PREF_DEFAULTS }, 'Preferences reset to defaults.'))
  };
}
