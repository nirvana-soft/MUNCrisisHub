import { h, clear, alertBox, run, modal } from '../dom.js';
import { api } from '../api.js';
import { btn, tag, panel, table, field } from './manage.js';
import { workspaceHead, confirmAction } from './workspace.js';

export async function renderAccounts(page, ctx) {
  document.title = 'Accounts · MUN Crisis Hub';
  if (ctx.user.role !== 'SiteAdmin') { page.append(alertBox('error', 'Site administrator access is required.')); return; }
  const body = h('div');
  const list = panel('All accounts', body);
  let users = [];
  const load = async () => { users = (await api.users()).sort((a, b) => a.username.localeCompare(b.username)); draw(); };

  function draw() {
    list.querySelector('.count')?.remove();
    list.querySelector('.panel-head h2').after(h('span', { class: 'count' }, String(users.length)));
    clear(body).append(table(['Username', 'Role', 'Password', ''], users.map(u => {
      const role = h('select', { 'aria-label': `Role for ${u.username}`, disabled: u.id === ctx.user.id },
        [['User', 'Standard'], ['SiteAdmin', 'Site administrator']].map(([v, l]) => h('option', { value: v, selected: u.role === v }, l)));
      role.addEventListener('change', async () => { if (!await run(role, () => api.updateUser(u.id, { role: role.value }), 'Role saved.')) role.value = u.role; else load(); });
      return h('tr', null,
        h('td', null, h('strong', null, u.username), u.id === ctx.user.id ? h('span', { class: 'muted' }, ' (you)') : null),
        h('td', null, role),
        h('td', null, u.hasPassword ? tag('Set', 'ok') : tag('Not set', 'warn')),
        h('td', { class: 'actions' }, h('div', { class: 'row-btns' },
          btn(u.hasPassword ? 'Reset password' : 'Set password', 'small', () => resetDialog(u)),
          u.id === ctx.user.id ? null : btn('Delete', 'small danger', async e => {
            const button = e.currentTarget;
            if (!await confirmAction('Delete account', `Delete the account "${u.username}"? It is removed from every scenario.`)) return;
            if (await run(button, () => api.deleteUser(u.id), 'Account deleted.')) load();
          }))));
    })));
  }

  function resetDialog(u) {
    modal(`Password for ${u.username}`, close => {
      const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save password');
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        if (await run(submit, () => api.updateUser(u.id, { password: pw.value }), 'Password saved. The user\'s sessions were signed out.')) { close(true); load(); }
      } }, field('New password', pw, 'At least 8 characters.'), h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }

  const name = h('input', { maxlength: 40, autocomplete: 'off' });
  const pw = h('input', { type: 'password', autocomplete: 'new-password' });
  const role = h('select', null, h('option', { value: 'User' }, 'Standard'), h('option', { value: 'SiteAdmin' }, 'Site administrator'));
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Create account');
  page.append(
    workspaceHead('Accounts', 'Manage sign-in accounts. Give accounts access to scenarios in the scenario manager.'),
    h('div', { class: 'split' }, list,
      h('div', { class: 'ws-side' },
        panel('New account', h('form', { class: 'form-stack', onsubmit: async e => {
          e.preventDefault();
          if (await run(submit, () => api.createUser({ username: name.value, password: pw.value, role: role.value }), 'Account created.')) { name.value = pw.value = ''; load(); }
        } }, field('Username', name), field('Password', pw, 'At least 8 characters.'), field('Role', role), h('div', { class: 'form-actions start' }, submit))),
        panel('Roles', h('dl', { class: 'ws-facts ws-roles' },
          h('dt', null, 'Site administrator'), h('dd', null, 'Manages all scenarios, accounts, license keys and archives.'),
          h('dt', null, 'Scenario manager'), h('dd', null, 'Assigned per scenario. Edits its map, markers, dates, countries and logistics.'),
          h('dt', null, 'Delegate'), h('dd', null, 'Assigned per scenario. Views public content; unlocks a country with its password.'))))));
  await load();
}
