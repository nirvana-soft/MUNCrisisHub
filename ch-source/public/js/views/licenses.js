import { h, append, clear, run, toast } from '../dom.js';
import { api } from '../api.js';
import { btn, tag, panel, table, field, empty } from './manage.js';
import { workspaceHead, confirmAction } from './workspace.js';
import { newScenarioDialog } from './gateway.js';

const day = iso => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const statusOf = k => (k.revokedUtc ? ['revoked', 'Revoked', 'muted'] : k.redeemedUtc ? ['used', 'Used', 'info'] : ['available', 'Available', 'ok']);

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('License key copied.'); }
  catch { toast('The key could not be copied. Select it and copy it by hand.', 'error'); }
}

// #/licenses. Site administrators issue and revoke keys and see every key; other accounts see the keys they used.
export async function renderLicenseKeys(page, ctx) {
  document.title = 'License keys · MUN Crisis Hub';
  const isAdmin = ctx.user.role === 'SiteAdmin';
  const body = h('div');
  const filters = h('div', { class: 'subtabs', role: 'group', 'aria-label': 'Show keys' });
  const listPanel = panel('License keys', body, { actions: isAdmin ? filters : null });
  let keys = [];
  let filter = 'all';
  const load = async () => { keys = await api.licenseKeys(); draw(); };

  function draw() {
    const counts = { all: keys.length, available: 0, used: 0, revoked: 0 };
    keys.forEach(k => { counts[statusOf(k)[0]]++; });
    clear(filters).append(...[['all', 'All'], ['available', 'Available'], ['used', 'Used'], ['revoked', 'Revoked']].map(([v, l]) =>
      h('button', { class: `subtab${filter === v ? ' active' : ''}`, type: 'button', 'aria-pressed': String(filter === v), onclick: () => { filter = v; draw(); } }, `${l} ${counts[v]}`)));
    const shown = keys.filter(k => filter === 'all' || statusOf(k)[0] === filter);
    clear(body);
    if (!shown.length) {
      body.append(empty(isAdmin
        ? (keys.length ? 'No keys match this filter.' : 'No license keys yet. Issue keys with the form on this page.')
        : 'You have not used a license key yet. Ask a site administrator for one, then create a scenario with it.'));
      return;
    }
    body.append(table(['Key', 'Status', 'Details', ''], shown.map(k => {
      const [, label, tone] = statusOf(k);
      const unused = !k.redeemedUtc && !k.revokedUtc;
      return h('tr', null,
        h('td', null, h('span', { class: 'mono license-key' }, k.key)),
        h('td', null, tag(label, tone)),
        h('td', null,
          k.redeemedUtc ? h('div', null, 'Used for ', h('strong', null, k.scenarioName || k.scenarioSlug), ` by ${k.redeemedBy}`) : null,
          k.note ? h('div', null, k.note) : null,
          h('div', { class: 'muted' }, `Issued ${day(k.createdUtc)}${k.createdBy ? ` by ${k.createdBy}` : ''}`,
            k.redeemedUtc ? ` · used ${day(k.redeemedUtc)}` : '', k.revokedUtc ? ` · revoked ${day(k.revokedUtc)}` : '')),
        h('td', { class: 'actions' }, h('div', { class: 'row-btns' },
          unused ? btn('Copy', 'small', () => copy(k.key)) : null,
          k.scenarioSlug && k.scenarioName ? h('a', { class: 'btn small', href: `#/s/${encodeURIComponent(k.scenarioSlug)}` }, 'Open scenario') : null,
          isAdmin && unused ? btn('Revoke', 'small danger', async e => {
            const button = e.currentTarget;
            if (!await confirmAction('Revoke license key', `Revoke ${k.key}? It can no longer be used to create a scenario.`, 'Revoke')) return;
            if (await run(button, () => api.revokeLicenseKey(k.id), 'License key revoked.')) load();
          }) : null)));
    })));
  }

  let issue = null;
  if (isAdmin) {
    const count = h('input', { type: 'number', min: 1, max: 50, step: 1, value: 1 });
    const note = h('input', { maxlength: 120, placeholder: 'e.g. Spring conference 2027' });
    const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Issue keys');
    issue = panel('Issue license keys', h('form', { class: 'form-stack', onsubmit: async e => {
      e.preventDefault();
      const made = await run(submit, () => api.issueLicenseKeys({ count: count.value, note: note.value }));
      if (made) { toast(made.length === 1 ? 'License key issued.' : `${made.length} license keys issued.`); note.value = ''; filter = 'available'; load(); }
    } }, field('Number of keys', count, 'Up to 50 at a time.'), field('Note (optional)', note, 'Who or what the keys are for.'),
      h('div', { class: 'form-actions start' }, submit)),
    { hint: 'Each key lets one account create one scenario. Give a key to the person who will own the scenario.' });
  }

  append(page, [
    workspaceHead('License keys', isAdmin ? 'Issue keys for new scenarios and see which keys have been used.' : 'Creating a scenario uses one license key. These are the keys you have used.',
      btn('+ New scenario', 'primary', () => newScenarioDialog(load))),
    isAdmin ? h('div', { class: 'split' }, listPanel, issue) : listPanel]);
  await load();
}
