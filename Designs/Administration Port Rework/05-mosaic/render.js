// Shared renderer for the Administration Port Rework mock-ups.
// Each design supplies its own shell (index.html + styles.css); this file fills
// [data-nav], [data-main], [data-title], [data-eyebrow], [data-desc] and [data-scenario].
// Nothing is saved: actions show a "preview only" notice.
(() => {
  const M = window.MOCK;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => n === '' || n == null ? '' : new Intl.NumberFormat('en-GB').format(n);
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
  const stamp = s => { const d = new Date(s); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + (s.endsWith('00:00') ? '' : ' · ' + s.slice(11)); };
  const range = (a, b) => a == null && b == null ? 'All years' : `${a ?? '…'} – ${b ?? '…'}`;
  const eqName = id => M.equipment.find(e => e.id === id)?.name ?? '?';
  const resName = id => M.resourceTypes.find(r => r.id === id)?.name ?? '?';
  const country = id => M.countries.find(c => c.id === id);

  const ICON = {
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    countries: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    dates: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    layers: '<path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 13 10 5 10-5"/>',
    assets: '<path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z"/><path d="M3 7l9 5 9-5M12 12v10"/>',
    plans: '<path d="M4 20h16"/><path d="M6 16V9M11 16V5M16 16v-4"/>',
    effects: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    linked: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
  };
  const icon = k => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

  const SECTIONS = [
    ['settings', 'Scenario', 'Workspace title, contents and the scenario archive.'],
    ['countries', 'Countries', 'Countries delegates unlock with a password.'],
    ['dates', 'Dates', 'Years and timeline dates that drive the map slider.'],
    ['layers', 'Map layers', 'Map images for each year: a base map and its overlays.'],
    ['assets', 'Assets', 'Equipment and resource types used in Stock Management.'],
    ['plans', 'Stock Management', 'Per-country production, resources, effects and overrides.'],
    ['effects', 'Global effects', 'Effects that apply to many countries at once.'],
    ['linked', 'Linked effects', 'Effects driven by other assets in the same year.']
  ];

  // ---------- small building blocks (class names are the contract each design styles)
  const btn = (label, cls = '', attrs = '') => `<button type="button" class="btn ${cls}" data-act ${attrs}>${label}</button>`;
  const tag = (label, cls = '') => `<span class="tag ${cls}">${esc(label)}</span>`;
  const panel = (title, body, { count, actions, hint, cls = '' } = {}) => `
    <section class="panel ${cls}">
      <header class="panel-head"><h2>${esc(title)}</h2>${count != null ? `<span class="count">${esc(count)}</span>` : ''}${actions ? `<div class="panel-actions">${actions}</div>` : ''}</header>
      ${hint ? `<p class="hint">${hint}</p>` : ''}
      ${body}
    </section>`;
  const table = (heads, rows, cls = '') => `<div class="table-wrap"><table class="table ${cls}"><thead><tr>${heads.map(h => `<th${h.num ? ' class="num"' : ''}>${esc(h.label ?? h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const field = (label, control, hint = '') => `<label class="field"><span class="field-label">${esc(label)}</span>${control}${hint ? `<small class="field-hint">${esc(hint)}</small>` : ''}</label>`;
  const input = (attrs) => `<input ${attrs}>`;
  const sel = (opts, value) => `<select>${opts.map(o => `<option${String(o.value ?? o) === String(value) ? ' selected' : ''} value="${esc(o.value ?? o)}">${esc(o.label ?? o)}</option>`).join('')}</select>`;
  const actions = (...b) => `<td class="actions"><div class="row-btns">${b.join('')}</div></td>`;
  const visSel = pub => sel([{ value: 'true', label: 'Public' }, { value: 'false', label: 'Hidden (managers only)' }], String(pub));

  // ---------- sections
  const S = {};
  S.settings = () => {
    const counts = [['Countries', M.countries.length], ['Timeline dates', M.dates.length], ['Markers', M.dates.reduce((a, d) => a + d.markers, 0)], ['Equipment types', M.equipment.length], ['Resource types', M.resourceTypes.length], ['Map layers', M.mapLayers.length]];
    return `
      <div class="stats">${counts.slice(0, 4).map(([l, v]) => `<div class="stat"><span class="stat-label">${l}</span><strong class="stat-value">${v}</strong></div>`).join('')}</div>
      <div class="split">
        ${panel('Workspace settings', `<form class="form-stack" data-form>
            ${field('Map title', input(`value="${esc(M.settings.title)}" maxlength="80"`))}
            ${field('Coverage description', input(`value="${esc(M.settings.coverage)}" maxlength="160"`))}
            <div class="form-actions"><button class="btn primary" type="submit">Save settings</button></div></form>`,
          { hint: 'Shown in the map heading and the sidebar.' })}
        ${panel('Contents', `${table([{ label: 'Item' }, { label: 'Count', num: true }], counts.map(([l, v]) => `<tr><td>${l}</td><td class="num">${v}</td></tr>`), 'compact')}
            <p class="hint">The archive contains all scenario data and uploaded map images. Site administrators can import it in the scenario manager.</p>
            ${btn('Download scenario archive', '')}`, { cls: 'aside' })}
      </div>`;
  };

  S.countries = () => panel('Countries', `
      <form class="inline-form" data-form>${input('placeholder="New country name" maxlength="60" aria-label="New country name"')}<button class="btn primary" type="submit">Add country</button></form>
      ${table(['Country', 'Password', ''], M.countries.map(c => `<tr>
        <td><strong>${esc(c.name)}</strong></td>
        <td>${c.hasPassword ? tag(`Set · rev ${c.passwordRevision}`, 'ok') : tag('Not set', 'warn')}</td>
        ${actions(btn(c.hasPassword ? 'Change password' : 'Set password', 'small', `data-password="${c.id}"`), btn('Rename', 'small'), btn('Delete', 'small danger'))}</tr>`))}`,
    { count: `${M.countries.length} countries`, hint: 'Delegates unlock a country\'s logistics and restricted markers with its password. Passwords belong to the country name and are shared by scenarios that use the same name.' });

  S.dates = () => `
    ${panel('Years', `
      <form class="inline-form" data-form>${input('type="number" min="1" max="9999" placeholder="e.g. 1963" aria-label="New year"')}<button class="btn primary" type="submit">Add year</button></form>
      ${table(['Year', 'Visibility', { label: 'Dates', num: true }, { label: 'Layers', num: true }, ''], M.years.map(y => `<tr>
        <td><strong>${y.year}</strong></td><td>${visSel(y.isPublic)}</td>
        <td class="num">${M.dates.filter(d => d.year === y.year).length}</td><td class="num">${y.year === 1960 ? 4 : 0}</td>
        ${actions(btn('Delete', 'small danger'))}</tr>`))}`,
      { count: `${M.years.length} years`, hint: 'Map layers and stock overrides belong to a year. Hidden years and their dates are visible only to scenario managers.' })}
    ${panel('Timeline dates', `
      <form class="inline-form wide" data-form>${field('Date', input('type="date" value="1962-04-01"'))}${field('Time', input('type="time" value="00:00"'))}${field('Visibility', visSel(true))}<button class="btn primary" type="submit">Add date</button></form>
      ${table(['Date', 'Visibility', { label: 'Markers starting', num: true }, ''], M.dates.map(d => `<tr>
        <td><strong>${stamp(d.stamp)}</strong>${d.isPublic ? '' : ' ' + tag('Hidden', 'muted')}</td><td>${visSel(d.isPublic)}</td><td class="num">${d.markers}</td>
        ${actions(btn('Delete', 'small danger'))}</tr>`))}`,
      { count: `${M.dates.length} dates`, hint: 'The timeline slider steps through these dates. Adding a date in a new year creates that year automatically.' })}`;

  S.layers = () => `
    <div class="map-layout">
      <div class="map-stage" data-map>
        ${M.mapLayers.map((l, i) => `<img src="${l.file}" alt="${i ? '' : 'Scenario map, 1960'}" data-layer="${l.type}" style="opacity:${l.opacity}">`).join('')}
        <div class="map-caption"><span>1960</span><span>01 Jan 1960</span></div>
      </div>
      <aside class="map-side">
        ${panel('Year', `<div class="form-stack">${field('Year', sel(M.years.map(y => ({ value: y.year, label: y.year + (y.isPublic ? '' : ' (hidden)') })), 1960))}${field('Date', sel(M.dates.filter(d => d.year === 1960).map(d => ({ value: d.stamp, label: stamp(d.stamp) })), ''))}</div>`)}
        ${panel('Layers', `<ul class="layer-list">${M.mapLayers.map(l => `<li class="layer-row">
            <label class="check"><input type="checkbox" checked data-toggle-layer="${l.type}"><span>${esc(l.label)}</span></label>
            <small class="muted">${esc(l.fileName)}</small>
            ${btn(l.type === 'Base' ? 'Replace' : 'Align', 'small')}</li>`).join('')}</ul>`,
          { hint: 'The base image sets the native map size. Transparent PNG overlays work best.' })}
      </aside>
    </div>`;

  let assetTab = 'equipment';
  S.assets = () => {
    const tabs = `<div class="subtabs" role="tablist">${[['equipment', 'Equipment'], ['resources', 'Resources']].map(([k, l]) =>
      `<button type="button" role="tab" class="subtab${k === assetTab ? ' active' : ''}" aria-selected="${k === assetTab}" data-subtab="${k}">${l}</button>`).join('')}</div>`;
    if (assetTab === 'resources') return tabs + panel('Resource types', table(['Name', 'Unit', 'Income label', 'Usage label', ''], M.resourceTypes.map(r => `<tr>
        <td><strong>${esc(r.name)}</strong></td><td>${esc(r.unit)}</td><td class="muted">${esc(r.incomeLabel)}</td><td class="muted">${esc(r.usageLabel)}</td>
        ${actions(btn('Edit', 'small'), btn('Delete', 'small danger'))}</tr>`)),
      { actions: btn('+ Resource', 'primary small'), hint: 'Each year a country\'s resource stock changes by income minus usage, adjusted by effects.' });
    const list = [...M.equipment].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
    return tabs + `<div class="split">
      ${panel('Equipment types', table(['Name', 'Group', 'Unit', 'Category', { label: 'Plans', num: true }, ''], list.map(e => `<tr>
          <td><strong>${esc(e.name)}</strong></td><td>${esc(e.group)}</td><td>${esc(e.unit)}</td>
          <td>${esc(M.categories.find(c => c.id === e.categoryId)?.name ?? '—')}</td><td class="num">${e.plans}</td>
          ${actions(btn('Edit', 'small'), btn('Delete', 'small danger'))}</tr>`)), { actions: btn('+ Equipment', 'primary small') })}
      ${panel('Categories', `
          <form class="inline-form" data-form>${input('placeholder="New category" maxlength="60" aria-label="New category name"')}<button class="btn" type="submit">Add</button></form>
          <ul class="cat-list">${M.categories.map(c => `<li class="cat-row"><span><strong>${esc(c.name)}</strong><small class="muted">${M.equipment.filter(e => e.categoryId === c.id).length} equipment types</small></span>
            <label class="check"><input type="checkbox"${c.showTotal ? ' checked' : ''}><span>Show total</span></label>
            <span class="row-btns">${btn('Rename', 'link')}${btn('Delete', 'link danger')}</span></li>`).join('')}</ul>`,
        { cls: 'aside', hint: 'Group equipment for totals, e.g. "Armour" or "Warships".' })}
    </div>`;
  };

  let planCountry = 1;
  S.plans = () => {
    const cid = planCountry, c = country(cid);
    const plans = M.plans[cid] ?? [], rplans = M.resourcePlans[cid] ?? [], fx = M.individualEffects[cid] ?? [], ov = M.stockOverrides[cid] ?? [];
    const numIn = (v, l) => `<input type="number" step="any" value="${v ?? ''}" aria-label="${esc(l)}">`;
    const eqRows = [...M.equipment].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name)).map(e => {
      const p = plans.find(x => x.equipmentId === e.id);
      return `<tr class="${p ? '' : 'unplanned'}"><td><strong>${esc(e.name)}</strong><div class="muted">${esc(e.group)} · ${esc(e.unit)}</div></td>
        <td>${numIn(p?.startYear ?? 1960, 'Start year')}</td><td>${numIn(p?.startingStock, 'Starting stock')}</td><td>${numIn(p?.annualRaw, 'Annual production')}</td>
        ${actions(btn(p ? 'Save' : 'Add plan', p ? 'small' : 'small ghost'), p ? btn('Remove', 'small danger') : '')}</tr>`;
    });
    const resRows = M.resourceTypes.map(r => {
      const p = rplans.find(x => x.resourceId === r.id);
      return `<tr class="${p ? '' : 'unplanned'}"><td><strong>${esc(r.name)}</strong><div class="muted">${esc(r.unit)}</div></td>
        <td>${numIn(p?.startYear ?? 1960, 'Start year')}</td><td>${numIn(p?.startingStock, 'Starting stock')}</td><td>${numIn(p?.annualIncome, 'Annual income')}</td><td>${numIn(p?.annualUsage, 'Annual usage')}</td>
        ${actions(btn(p ? 'Save' : 'Add plan', p ? 'small' : 'small ghost'), p ? btn('Remove', 'small danger') : '')}</tr>`;
    });
    return `
      <div class="toolbar">
        <label class="field inline"><span class="field-label">Country</span>${sel([...M.countries].sort((a, b) => a.name.localeCompare(b.name)).map(x => ({ value: x.id, label: x.name })), cid).replace('<select>', '<select data-country>')}</label>
        <div class="toolbar-meta"><span>Plans <strong>${plans.length}</strong></span><span>Resource plans <strong>${rplans.length}</strong></span><span>Effects <strong>${fx.length}</strong></span><span>Overrides <strong>${ov.length}</strong></span></div>
      </div>
      ${panel('Equipment plans', table(['Equipment', 'Start year', 'Starting stock', 'Annual production', ''], eqRows, 'inputs'),
        { count: c.name, hint: 'Starting stock applies in the start year; annual production is added in each later year before effects.' })}
      ${panel('Country effects', fx.length ? table(['Effect', 'Equipment', 'Stage', 'Value', 'Years', ''], fx.map(e => `<tr>
          <td><strong>${esc(e.name)}</strong></td><td>${esc(eqName(e.equipmentId))}</td><td>Stage ${e.stage}</td>
          <td class="${e.value < 0 ? 'neg' : 'pos'}">${e.kind === 'Percent' ? signed(e.value) + '%' : signed(e.value)}</td><td>${range(e.fromYear, e.toYear)}</td>
          ${actions(btn('Edit', 'small'), btn('Delete', 'small danger'))}</tr>`)) : `<div class="empty">No country-specific effects.</div>`,
        { actions: btn('+ Effect', 'primary small'), hint: 'Stage 1 effects modify planned production; stage 2 effects modify the stage 1 result. Percent effects scale, flat effects add.' })}
      ${panel('Stock overrides', `
          <form class="inline-form wide" data-form>${field('Equipment', sel(M.equipment.map(e => ({ value: e.id, label: e.name })), 1))}${field('Year', sel(M.years.map(y => y.year), 1962))}${field('Amount', input('type="number" placeholder="Stock amount"'))}<button class="btn primary" type="submit">Set override</button></form>
          ${ov.length ? table(['Equipment', 'Year', { label: 'Amount', num: true }, ''], ov.map(o => `<tr><td>${esc(eqName(o.equipmentId))}</td><td>${o.year}</td><td class="num">${fmt(o.amount)}</td>${actions(btn('Remove', 'small danger'))}</tr>`)) : ''}`,
        { count: ov.length, hint: 'An override replaces the projected stock for that year; later years build on it.' })}
      ${panel('Resource plans', table(['Resource', 'Start year', 'Starting stock', 'Annual income', 'Annual usage', ''], resRows, 'inputs'), { count: c.name })}`;
  };

  S.effects = () => panel('Global effects', `<div class="effect-list">${M.globalEffects.map(e => `
      <article class="effect-card">
        <div class="effect-top">
          <button type="button" class="effect-name" data-act>${esc(e.name)}<small>${esc(e.description || 'No description')}</small></button>
          <strong class="effect-value ${e.value < 0 ? 'neg' : 'pos'}">${e.valueMode === 'Percent' ? signed(e.value) + '%' : signed(e.value)}</strong>
          <button type="button" class="icon-btn danger" data-act aria-label="Delete ${esc(e.name)}">×</button>
        </div>
        <div class="effect-meta">${[`Stage ${e.stage}`, range(e.fromYear, e.toYear), e.targets.join(', '), e.countries.length ? e.countries.join(', ') : 'All countries'].map(x => `<span>${esc(x)}</span>`).join('')}</div>
      </article>`).join('')}</div>`,
    { actions: btn('+ Global effect', 'primary small'), hint: 'Global effects apply to many countries at once, e.g. sanctions, embargoes or a technology breakthrough.' });

  S.linked = () => `<div class="split">
    ${panel('Linked effects', table(['Name', 'Affects', 'Driven by', 'Years', 'Countries', ''], M.linkedEffects.map(e => `<tr>
        <td><strong>${esc(e.name)}</strong>${e.description ? `<div class="muted">${esc(e.description)}</div>` : ''}</td><td>${esc(e.affects)}</td>
        <td>${e.sources.map(s => `<div>${esc(s.text)} <span class="muted">${esc(s.sub)}</span></div>`).join('')}</td>
        <td>${esc(e.years)}</td><td>${esc(e.countries)}</td>${actions(btn('Edit', 'small'), btn('Delete', 'small danger'))}</tr>`)),
      { actions: btn('+ Linked effect', 'primary small') })}
    ${panel('How linked effects work', `<p class="hint">A linked effect changes one asset based on other assets in the same year, e.g. oil consumption following the stockpile of tanks.</p>
      ${table(['Term', 'Meaning'], [['Source', 'Factor × the source\'s stockpile or deviance'], ['Stage 1 / 2', 'Applied to the annual change at that stage'], ['Stockpile', 'Applied to the stock after step 2'], ['Flat', 'Result added in native units'], ['%', 'Result is a percent of the stage base, or of the previous stockpile']].map(([k, v]) => `<tr><td><strong>${esc(k)}</strong></td><td>${esc(v)}</td></tr>`), 'compact')}
      <p class="hint">Sources without a plan count as 0. Circular links between assets are rejected when saving.</p>`, { cls: 'aside' })}
  </div>`;

  // ---------- feedback: toast + password dialog
  const toastHost = Object.assign(document.createElement('div'), { className: 'toast-region' });
  toastHost.setAttribute('role', 'status'); toastHost.setAttribute('aria-live', 'polite');
  document.body.append(toastHost);
  function toast(msg) {
    const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
    toastHost.append(t); setTimeout(() => t.classList.add('out'), 2400); setTimeout(() => t.remove(), 2800);
  }
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog';
  document.body.append(dlg);
  function passwordDialog(c) {
    dlg.innerHTML = `<form method="dialog" class="form-stack">
      <p class="eyebrow">Country access</p><h3>${esc(c.name)}</h3>
      <p class="hint">Saving a new password locks the country again for everyone who had unlocked it.</p>
      ${field('New password', input('type="text" minlength="4" autocomplete="off" spellcheck="false" required'))}
      <div class="form-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save password</button></div></form>`;
    dlg.showModal();
    dlg.querySelector('input').focus();
  }
  dlg.addEventListener('close', () => { if (dlg.returnValue === 'save') toast('Preview only — the password was not saved.'); });

  // ---------- shell wiring
  const $ = s => document.querySelector(s);
  const nav = $('[data-nav]'), main = $('[data-main]');
  const total = String(SECTIONS.length).padStart(2, '0');
  // Optional nav group headings, set by a design before this script: window.NAV_GROUPS = { 0: 'Setup', 4: 'Economy' }
  const groups = window.NAV_GROUPS || {};
  nav.innerHTML = SECTIONS.map(([k, l], i) => (groups[i] ? `<p class="nav-group">${esc(groups[i])}</p>` : '') + `<a class="nav-link" href="#${k}" data-key="${k}"><span class="nav-num">${String(i + 1).padStart(2, '0')}</span>${icon(k)}<span class="nav-label">${l}</span></a>`).join('');
  document.querySelectorAll('[data-scenario]').forEach(n => { n.textContent = M.scenario.name; });
  document.querySelectorAll('[data-revision]').forEach(n => { n.textContent = M.scenario.revision; });

  function draw() {
    const key = SECTIONS.some(s => s[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'settings';
    const i = SECTIONS.findIndex(s => s[0] === key), [, label, desc] = SECTIONS[i];
    nav.querySelectorAll('.nav-link').forEach(a => { const on = a.dataset.key === key; a.classList.toggle('active', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    $('[data-title]').textContent = label;
    $('[data-desc]') && ($('[data-desc]').textContent = desc);
    $('[data-eyebrow]') && ($('[data-eyebrow]').textContent = `${M.scenario.name} · ${String(i + 1).padStart(2, '0')} / ${total}`);
    main.innerHTML = S[key]();
    main.dataset.section = key;
    document.body.dataset.section = key;
    document.title = `${label} · Manage · MUN Crisis Hub`;
  }
  window.addEventListener('hashchange', () => { draw(); main.focus({ preventScroll: true }); window.scrollTo(0, 0); });

  main.addEventListener('submit', e => { e.preventDefault(); toast('Preview only — nothing was saved.'); });
  main.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.subtab) { assetTab = t.dataset.subtab; draw(); main.querySelector(`[data-subtab="${assetTab}"]`).focus(); return; }
    if (t.dataset.password) { passwordDialog(country(Number(t.dataset.password))); return; }
    if (t.hasAttribute('data-act')) toast(`Preview only — “${t.textContent.trim().replace(/^\+\s*/, '')}” is not connected.`);
  });
  main.addEventListener('change', e => {
    if (e.target.matches('[data-country]')) { planCountry = Number(e.target.value); draw(); main.querySelector('[data-country]').focus(); return; }
    if (e.target.matches('[data-toggle-layer]')) { const img = main.querySelector(`img[data-layer="${e.target.dataset.toggleLayer}"]`); if (img) img.hidden = !e.target.checked; return; }
    if (e.target.matches('select')) toast('Preview only — the change was not saved.');
  });
  draw();
})();
