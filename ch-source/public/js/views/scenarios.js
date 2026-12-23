import { h, clear, alertBox, run, toast, modal } from '../dom.js';
import { api } from '../api.js';
import { btn, tag, panel, table, field, empty } from './manage.js';
import { workspaceHead } from './workspace.js';

export async function renderScenarioManager(page, ctx) {
  document.title = 'Scenario manager · MUN Crisis Hub';
  if (ctx.user.role !== 'SiteAdmin') { page.append(alertBox('error', 'Site administrator access is required.')); return; }
  let scenarios = [], membership = [], users = [];
  const body = h('div');
  const listPanel = panel('Scenarios', body);
  const load = async () => {
    const [s, u] = await Promise.all([api.scenarios(), api.users()]);
    scenarios = s.scenarios.sort((a, b) => a.name.localeCompare(b.name)); membership = s.membership; users = u.sort((a, b) => a.username.localeCompare(b.username));
    drawList();
  };
  const userName = id => users.find(u => u.id === id)?.username || `#${id}`;

  function drawList() {
    listPanel.querySelector('.count')?.remove();
    listPanel.querySelector('.panel-head h2').after(h('span', { class: 'count' }, String(scenarios.length)));
    clear(body);
    if (!scenarios.length) { body.append(empty('No scenarios yet. Create one with the form on this page.')); return; }
    body.append(table(['Scenario', 'People', ''], scenarios.map(s => {
      const m = membership.find(x => x.slug === s.slug) || { managerUserIds: [], visitorUserIds: [], creatorUserId: 0 };
      return h('tr', null,
        h('td', null,
          h('div', { class: 'ws-title-line' }, h('strong', null, s.name), s.isDefault ? tag('Default', 'accent') : null),
          h('div', { class: 'muted' }, h('span', { class: 'mono' }, `#/s/${s.slug}`), s.description ? ` · ${s.description}` : '')),
        h('td', null,
          h('div', null, 'Owner: ', m.creatorUserId ? userName(m.creatorUserId) : 'system'),
          h('div', { class: 'muted' }, `Managers: ${m.managerUserIds.map(userName).join(', ') || 'none'}`),
          h('div', { class: 'muted' }, `Delegates: ${m.visitorUserIds.map(userName).join(', ') || 'none'}`)),
        h('td', { class: 'actions' }, h('div', { class: 'row-btns' },
          h('a', { class: 'btn small primary', href: `#/s/${encodeURIComponent(s.slug)}` }, 'Open'),
          btn('Details & access', 'small', () => editDialog(s, m)),
          s.isDefault ? null : btn('Make default', 'small', async e => { if (await run(e.currentTarget, () => api.updateScenario(s.slug, { isDefault: true }), 'Default scenario changed.')) load(); }),
          btn('Download archive', 'small', e => download(e.currentTarget, s.slug)),
          btn('Delete', 'small danger', () => deleteDialog(s)))));
    })));
  }

  async function download(button, slug) {
    await run(button, async () => {
      const res = await api.exportScenario(slug);
      const blob = await res.blob();
      if (!blob.size) throw new Error('The scenario archive is empty.');
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `${slug}.atlas.zip`;
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: name, style: { display: 'none' } });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, 'Archive download started.');
  }

  function editDialog(s, m) {
    modal(`${s.name} · details & access`, close => {
      const name = h('input', { value: s.name, maxlength: 80 });
      const desc = h('textarea', { rows: 3, maxlength: 400 }, s.description);
      const roleOf = id => m.managerUserIds.includes(id) ? 'manager' : m.visitorUserIds.includes(id) ? 'visitor' : 'none';
      const selects = users.filter(u => u.role !== 'SiteAdmin' && u.id !== m.creatorUserId).map(u => {
        const sel = h('select', { 'aria-label': `Access for ${u.username}` },
          [['none', 'No access'], ['visitor', 'Delegate (view)'], ['manager', 'Manager (edit)']].map(([v, l]) => h('option', { value: v, selected: roleOf(u.id) === v }, l)));
        return { u, sel };
      });
      const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        const b = { name: name.value, description: desc.value,
          managerUserIds: selects.filter(x => x.sel.value === 'manager').map(x => x.u.id),
          visitorUserIds: selects.filter(x => x.sel.value === 'visitor').map(x => x.u.id) };
        if (await run(submit, () => api.updateScenario(s.slug, b), 'Scenario saved.')) { close(true); load(); }
      } }, field('Name', name), field('Description', desc),
        h('div', null, h('strong', null, 'Access'), h('p', { class: 'hint' }, 'Site administrators always have access.'),
          selects.length ? h('div', { class: 'ws-boxed' }, table(['Account', 'Access'], selects.map(x => h('tr', null, h('td', null, x.u.username), h('td', null, x.sel)))))
            : h('p', { class: 'muted' }, 'Create standard accounts first (Accounts page).')),
        h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    }, { wide: true });
  }

  function deleteDialog(s) {
    modal(`Delete ${s.name}?`, close => {
      const input = h('input', { autocomplete: 'off', spellcheck: 'false' });
      const submit = h('button', { class: 'btn danger-solid', type: 'submit' }, 'Delete permanently');
      return h('form', { class: 'form-stack', onsubmit: async e => {
        e.preventDefault();
        if (input.value !== s.slug) { toast('The address does not match.', 'error'); return; }
        if (await run(submit, () => api.deleteScenario(s.slug, input.value), 'Scenario deleted.')) { close(true); load(); }
      } }, alertBox('error', 'This permanently deletes the scenario, its data and its map images. Download an archive first if you may need it.'),
        field(`Type "${s.slug}" to confirm`, input), h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), submit));
    });
  }

  // create / import (each uses one license key)
  const slugify = v => v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const keyInput = () => h('input', { maxlength: 24, placeholder: 'XXXX-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false', class: 'license-input' });
  const keyHint = 'Uses one license key (see License keys).';
  const cName = h('input', { maxlength: 80 }), cSlug = h('input', { maxlength: 40, placeholder: 'e.g. cuban-crisis' }), cDesc = h('textarea', { maxlength: 400, rows: 3 }), cKey = keyInput();
  cName.addEventListener('input', () => { if (!cSlug.dataset.touched) cSlug.value = slugify(cName.value); });
  cSlug.addEventListener('input', () => { cSlug.dataset.touched = '1'; });
  const cBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Create scenario');
  const iFile = h('input', { type: 'file', accept: '.zip,application/zip' }), iSlug = h('input', { maxlength: 40 }), iName = h('input', { maxlength: 80 }), iKey = keyInput();
  const iBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Import archive');
  page.append(
    workspaceHead('Scenario manager', 'Create, import, archive and assign access to scenarios.'),
    h('div', { class: 'split' }, listPanel,
      h('div', { class: 'ws-side' },
        panel('New scenario', h('form', { class: 'form-stack', onsubmit: async e => {
          e.preventDefault();
          if (await run(cBtn, () => api.createScenario({ name: cName.value, slug: cSlug.value, description: cDesc.value, licenseKey: cKey.value }), 'Scenario created. The license key has been used.')) {
            cName.value = cSlug.value = cDesc.value = cKey.value = ''; delete cSlug.dataset.touched; load();
          }
        } }, field('Name', cName), field('Address', cSlug, 'Lowercase letters, digits and dashes.'), field('Description', cDesc), field('License key', cKey, keyHint),
          h('div', { class: 'form-actions start' }, cBtn))),
        panel('Import archive', h('form', { class: 'form-stack', onsubmit: async e => {
          e.preventDefault();
          if (!iFile.files[0]) { toast('Choose an .atlas.zip file.', 'error'); return; }
          if (await run(iBtn, () => api.importScenario(iSlug.value.trim().toLowerCase(), iName.value.trim(), iFile.files[0], iKey.value), 'Scenario imported. The license key has been used.')) {
            iFile.value = ''; iSlug.value = ''; iName.value = ''; iKey.value = ''; load();
          }
        } }, field('Archive', iFile, 'A .atlas.zip archive downloaded from this site.'), field('New address', iSlug), field('Name (optional)', iName), field('License key', iKey, keyHint),
          h('div', { class: 'form-actions start' }, iBtn))))));
  await load();
}
