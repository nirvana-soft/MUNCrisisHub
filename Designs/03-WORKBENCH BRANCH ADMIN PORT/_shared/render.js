// Shared renderer for the 03 Workbench branch mock-ups.
// Each design supplies its own shell (index.html + design.css) and a window.DESIGN config:
//   sections: ordered section keys shown in the nav    home: section opened by default
//   groups:   { sectionKey: 'Heading' } nav headings     sessionInBar: true hides the session strip on the Session page
// This file fills [data-nav], [data-main], [data-title], [data-eyebrow], [data-desc], [data-scenario],
// [data-title-crumb], [data-session-strip], [data-country-nav] and wires [data-jump] when present.
// Nothing is saved: actions show a "Preview only" notice.
(() => {
  const M = window.MOCK, D = window.DESIGN || {};
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => n === '' || n == null ? '' : new Intl.NumberFormat('en-GB').format(n);
  const compact = n => new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
  const signedC = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + compact(Math.abs(n));
  const stamp = s => { const d = new Date(s); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + (s.endsWith('00:00') ? '' : ' · ' + s.slice(11)); };
  const range = (a, b) => a == null && b == null ? 'All years' : `${a ?? '…'} – ${b ?? 'until removed'}`;
  const eqName = id => M.equipment.find(e => e.id === id)?.name ?? '?';
  const country = id => M.countries.find(c => c.id === id);
  const byName = n => M.countries.find(c => c.name === n);
  const dir = id => M.directives.find(d => d.id === id);
  const sorted = [...M.countries].sort((a, b) => a.name.localeCompare(b.name));
  const pending = () => M.directives.filter(d => d.status === 'submitted' || d.status === 'review');
  const fxValue = e => (e.valueMode ?? e.mode) === 'Percent' ? signed(e.value) + '%' : signedC(e.value);

  const STATUS = {
    submitted: ['Submitted', 'info'], review: ['In review', 'warn'], approved: ['Approved · needs effect', 'accent'],
    applied: ['Effect applied', 'ok'], rejected: ['Rejected', 'muted']
  };

  const ICON = {
    session: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    directives: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
    composer: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m7 7 2 2M15 15l2 2M17 7l-2 2M9 15l-2 2"/>',
    profile: '<path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/><circle cx="12" cy="8" r="4"/>',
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

  const ALL = {
    session: ['Session', 'Live committee state: the in-game date, country standings and the latest rulings.'],
    directives: ['Directives', 'Directives written by delegates, and the ruling the academic team gives each one.'],
    board: ['Review board', 'Every directive from submission to an applied effect.'],
    composer: ['Award effect', 'Turn a ruling into an effect: who it reaches, what it changes and for how long.'],
    profile: ['Country file', 'One country at a glance: stocks, active effects and its directives.'],
    settings: ['Scenario', 'Workspace title, contents and the scenario archive.'],
    countries: ['Countries', 'Countries delegates unlock with a password.'],
    dates: ['Dates', 'Years and timeline dates that drive the map slider.'],
    layers: ['Map layers', 'Map images for each year: a base map and its overlays.'],
    assets: ['Assets', 'Equipment and resource types used in Stock Management.'],
    plans: ['Stock Management', 'Per-country production, resources, effects and overrides.'],
    effects: ['Global effects', 'Effects that apply to many countries at once, including those awarded for directives.'],
    linked: ['Linked effects', 'Effects driven by other assets in the same year.']
  };
  const SECTIONS = (D.sections || Object.keys(ALL)).map(k => [k, ...ALL[k]]);
  const HOME = D.home || SECTIONS[0][0];

  // ---------- small building blocks (class names are the contract each design styles)
  const btn = (label, cls = '', attrs = '') => `<button type="button" class="btn ${cls}" data-act ${attrs}>${label}</button>`;
  const go = (label, href, cls = '') => `<a class="btn ${cls}" href="${href}">${label}</a>`;
  const tag = (label, cls = '') => `<span class="tag ${cls}">${esc(label)}</span>`;
  const statusTag = s => tag(STATUS[s][0], STATUS[s][1]);
  const panel = (title, body, { count, actions, hint, cls = '' } = {}) => `
    <section class="panel ${cls}">
      <header class="panel-head"><h2>${esc(title)}</h2>${count != null ? `<span class="count">${esc(count)}</span>` : ''}${actions ? `<div class="panel-actions">${actions}</div>` : ''}</header>
      ${hint ? `<p class="hint">${hint}</p>` : ''}
      ${body}
    </section>`;
  const table = (heads, rows, cls = '') => `<div class="table-wrap"><table class="table ${cls}"><thead><tr>${heads.map(h => `<th${h.num ? ' class="num"' : ''}>${esc(h.label ?? h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const field = (label, control, hint = '') => `<label class="field"><span class="field-label">${esc(label)}</span>${control}${hint ? `<small class="field-hint">${esc(hint)}</small>` : ''}</label>`;
  const input = (attrs) => `<input ${attrs}>`;
  const sel = (opts, value, attrs = '') => `<select ${attrs}>${opts.map(o => `<option${String(o.value ?? o) === String(value) ? ' selected' : ''} value="${esc(o.value ?? o)}">${esc(o.label ?? o)}</option>`).join('')}</select>`;
  const actions = (...b) => `<td class="actions"><div class="row-btns">${b.join('')}</div></td>`;
  const visSel = pub => sel([{ value: 'true', label: 'Public' }, { value: 'false', label: 'Hidden (managers only)' }], String(pub));
  const stat = (label, value, sub = '') => `<div class="stat"><span class="stat-label">${esc(label)}</span><strong class="stat-value">${value}</strong>${sub ? `<span class="stat-sub">${sub}</span>` : ''}</div>`;
  const delta = n => `<span class="delta ${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${n > 0 ? '▲' : n < 0 ? '▼' : '•'} ${signedC(n).replace(/^[+−±]/, '')}</span>`;
  const avatar = i => `<b class="avatar" title="${esc(M.team.find(t => t.initials === i)?.role ?? '')}">${esc(i)}</b>`;
  const segmented = (name, opts, value) => `<div class="segmented" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${esc(v)}"${String(v) === String(value) ? ' checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;

  // Effects reaching a country: global effects that list it (or everyone), country effects and directive awards.
  const effectsFor = cid => {
    const c = country(cid);
    const g = M.globalEffects.filter(e => !e.countries.length || e.countries.includes(c.name)).map(e => ({ name: e.name, source: e.countries.length ? 'Global' : 'Global · everyone', target: e.targets.join(', '), value: e.value, mode: e.valueMode, years: range(e.fromYear, e.toYear) }));
    const i = (M.individualEffects[cid] ?? []).map(e => ({ name: e.name, source: 'Country', target: eqName(e.equipmentId), value: e.value, mode: e.kind, years: range(e.fromYear, e.toYear) }));
    const a = M.awarded.filter(e => e.countries.includes(c.name)).map(e => ({ name: e.name, source: 'Directive ' + e.directive, target: e.target, value: e.value, mode: e.mode, years: range(e.fromYear, e.toYear) }));
    return [...a, ...g, ...i];
  };

  // ---------- crisis sections
  const S = {};
  const sessionStrip = () => {
    const s = M.session, next = s.years[s.years.indexOf(s.year) + 1];
    return `<div class="session-strip">
      <div class="ss-clock"><span class="ss-label">In-game date · session ${s.sessionNo}</span><strong>${stamp(s.date)}</strong></div>
      <ol class="ss-years" aria-label="Simulation years">${s.years.map(y => `<li class="${y < s.year ? 'done' : y === s.year ? 'now' : ''}"${y === s.year ? ' aria-current="step"' : ''}>${y}</li>`).join('')}</ol>
      <label class="check ss-toggle"><input type="checkbox"${s.submissionsOpen ? ' checked' : ''} data-act-change><span>Delegates can submit</span></label>
      <span class="ss-pending"><strong>${pending().length}</strong> awaiting ruling</span>
      ${next ? btn(`Advance to ${next}`, 'primary') : ''}
    </div>`;
  };

  S.session = () => {
    const active = M.globalEffects.length + M.awarded.length + Object.values(M.individualEffects).flat().length;
    const ruled = M.directives.filter(d => !['submitted', 'review'].includes(d.status)).length;
    const rows = M.standings.map(s => {
      const c = country(s.countryId);
      return `<tr><td><a class="row-link" href="#profile/${c.id}"><strong>${esc(c.name)}</strong></a></td>
        <td class="num">${compact(s.money)}${delta(s.moneyD)}</td><td class="num">${compact(s.oil)}${delta(s.oilD)}</td>
        <td class="num">${fmt(s.tanks)}${delta(s.tanksD)}</td><td class="num">${fmt(s.fighters)}${delta(s.fightersD)}</td>
        <td><span class="fx-count">${s.buffs ? `<span class="pos">▲ ${s.buffs} buff${s.buffs > 1 ? 's' : ''}</span>` : ''}${s.debuffs ? `<span class="neg">▼ ${s.debuffs} debuff${s.debuffs > 1 ? 's' : ''}</span>` : ''}${!s.buffs && !s.debuffs ? '<span class="muted">None</span>' : ''}</span></td></tr>`;
    });
    return `${D.sessionInBar ? '' : sessionStrip()}
      <div class="stats">${stat('In-game year', M.session.year, 'of ' + M.session.years[0] + ' – ' + M.session.years.at(-1))}${stat('Awaiting ruling', pending().length, 'directives')}${stat('Active effects', active, 'across all countries')}${stat('Ruled this session', ruled, 'directives')}</div>
      <div class="split">
        ${panel('Country standings', table(['Country', { label: 'Money ($)', num: true }, { label: 'Oil (barrels)', num: true }, { label: 'Tanks', num: true }, { label: 'Jet fighters', num: true }, 'Effects'], rows),
          { hint: 'Projected stock for ' + M.session.year + ' after every effect, with the change against the previous year.', actions: go('Stock Management', '#plans', 'small') })}
        ${panel('Awaiting ruling', `<ul class="mini-list">${pending().map(d => `<li><a href="#directives/${d.id}"><span class="mono muted">${d.id}</span><strong>${esc(d.title)}</strong><span class="muted">${esc(country(d.countryId).name)} · ${esc(d.type)} · ${d.submitted}</span></a>${statusTag(d.status)}</li>`).join('')}</ul>`,
          { cls: 'aside', count: pending().length, actions: go('Open directives', '#directives', 'small') })}
      </div>
      ${panel('Session activity', `<ol class="feed">${M.feed.map(f => `<li class="feed-item ${f.kind}"><span class="mono muted">${f.time}</span>${avatar(f.who)}<span>${esc(f.text)}</span>${f.ref ? `<a class="mono" href="#directives/${f.ref}">${f.ref}</a>` : ''}</li>`).join('')}</ol>`)}`;
  };

  let dirFilter = 'open';
  const dirFilters = [['open', 'Awaiting'], ['ruled', 'Ruled'], ['all', 'All']];
  const filtered = () => M.directives.filter(d => dirFilter === 'all' || (dirFilter === 'open') === ['submitted', 'review'].includes(d.status));

  const directiveBody = d => {
    const c = country(d.countryId);
    return `<p class="eyebrow">${d.id} · ${esc(d.type)} directive</p>
      <h2 class="doc-title">${esc(d.title)}</h2>
      <dl class="doc-meta">
        <div><dt>Submitted by</dt><dd>Delegate of ${esc(c.name)}</dd></div>
        <div><dt>Session time</dt><dd class="mono">${d.submitted}</dd></div>
        <div><dt>Co-signed</dt><dd>${d.cosign.length ? esc(d.cosign.join(', ')) : 'None'}</dd></div>
        <div><dt>Status</dt><dd>${statusTag(d.status)}${d.reviewer ? ` ${avatar(d.reviewer)}` : ''}</dd></div>
      </dl>
      <h3 class="doc-sub">Operative clauses</h3>
      <ol class="clauses">${d.clauses.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
      <div class="asks"><span class="field-label">Outcome the delegate asks for</span><p>${esc(d.asks)}</p></div>`;
  };

  const assetOptions = () => [...M.equipment.map(e => ({ value: e.name, label: e.name + ' · ' + e.unit })), ...M.resourceTypes.map(r => ({ value: r.name, label: r.name + ' · ' + r.unit }))];

  const rulingPanel = d => {
    const c = country(d.countryId), s = d.suggest;
    if (d.status === 'applied') {
      const e = M.globalEffects.find(x => x.name === d.effect) || M.awarded.find(x => x.name === d.effect);
      return panel('Ruling', `<div class="outcome ok"><strong>Effect applied</strong><p>${esc(e.name)} · <span class="${e.value < 0 ? 'neg' : 'pos'}">${fxValue(e)}</span> ${esc((e.targets || [e.target]).join(', '))}</p><p class="muted">${esc((e.countries.length ? e.countries.join(', ') : 'All countries'))} · ${range(e.fromYear, e.toYear)} · stage ${e.stage}</p></div>
        <div class="form-actions">${go('Edit effect', '#effects', 'small')}${btn('Remove effect', 'small danger')}</div>`, { cls: 'rule' });
    }
    if (d.status === 'rejected') return panel('Ruling', `<div class="outcome muted"><strong>Rejected</strong><p>${esc(d.note)}</p></div><div class="form-actions">${btn('Reopen', 'small')}</div>`, { cls: 'rule' });
    if (d.status === 'approved') return panel('Ruling', `<div class="outcome accent"><strong>Approved — no effect yet</strong><p>${esc(d.asks)}</p></div><div class="form-actions">${go('Award effect', '#composer/' + d.id, 'primary')}</div>`, { cls: 'rule' });
    return panel('Ruling', `<form class="form-stack" data-form>
        <fieldset class="verdict"><legend class="field-label">Verdict</legend>
          ${[['effect', 'Approve with an effect'], ['plain', 'Approve, no effect'], ['reject', 'Reject']].map(([v, l], i) => `<label class="check"><input type="radio" name="verdict-${d.id}" value="${v}"${i ? '' : ' checked'}><span>${l}</span></label>`).join('')}
        </fieldset>
        <div class="effect-fields">
          ${field('Effect name', input(`value="${esc(d.title)}"`))}
          ${field('Applies to', `<div class="chips">${[c.name, ...d.cosign].map(n => `<label class="chip"><input type="checkbox" checked><span>${esc(n)}</span></label>`).join('')}</div>`)}
          ${field('Changes', sel(assetOptions(), s?.target))}
          <div class="field-row">${field('By', input(`type="number" value="${s?.value ?? 10}"`))}${field('As', sel(['Percent', 'Flat'], s?.mode))}${field('Stage', sel([{ value: 1, label: 'Stage 1' }, { value: 2, label: 'Stage 2' }], s?.stage))}</div>
          <div class="field-row">${field('From', sel(M.session.years, s?.from ?? M.session.year))}${field('Until', sel([{ value: '', label: 'Removed' }, ...M.session.years], s?.to ?? ''))}</div>
        </div>
        ${field('Note to the delegate', '<textarea rows="2" placeholder="Optional. Shown with the ruling."></textarea>')}
        <div class="form-actions">${go('Open in composer', '#composer/' + d.id, 'small')}<button class="btn primary" type="submit">Save ruling</button></div>
      </form>`, { cls: 'rule', hint: 'The effect starts at the next simulation update. Stage 1 changes planned production; stage 2 changes the stage 1 result.' });
  };

  S.directives = arg => {
    const list = filtered();
    const d = dir(arg) || list[0] || M.directives[0];
    return `<div class="desk">
      <section class="panel desk-list" aria-label="Directive inbox">
        <header class="panel-head"><h2>Inbox</h2><span class="count">${list.length}</span></header>
        <div class="subtabs" role="tablist">${dirFilters.map(([k, l]) => `<button type="button" role="tab" class="subtab${k === dirFilter ? ' active' : ''}" aria-selected="${k === dirFilter}" data-dirfilter="${k}">${l}</button>`).join('')}</div>
        <ul class="dir-list">${list.map(x => `<li><a class="dir-item${x.id === d.id ? ' active' : ''}" href="#directives/${x.id}"${x.id === d.id ? ' aria-current="true"' : ''}>
          <span class="dir-top"><span class="mono">${x.id}</span><span>${x.submitted}</span></span>
          <strong>${esc(x.title)}</strong>
          <span class="dir-tags"><span class="muted">${esc(country(x.countryId).name)} · ${esc(x.type)}</span>${statusTag(x.status)}</span></a></li>`).join('') || '<li class="empty">Nothing here.</li>'}</ul>
      </section>
      <article class="panel desk-read">${directiveBody(d)}</article>
      ${rulingPanel(d)}
    </div>`;
  };

  S.board = arg => {
    const d = dir(arg);
    const cols = Object.keys(STATUS);
    const nextStep = {
      submitted: btn('Start review', 'primary small'),
      review: go('Approve with effect', '#composer/' + d?.id, 'primary small') + btn('Approve, no effect', 'small') + btn('Reject', 'small danger'),
      approved: go('Award effect', '#composer/' + d?.id, 'primary small'),
      applied: go('Edit effect', '#effects', 'small'),
      rejected: btn('Reopen', 'small')
    };
    return `<div class="board-layout${d ? ' has-inspector' : ''}">
      <div class="board" role="list">${cols.map(s => {
        const items = M.directives.filter(x => x.status === s);
        return `<section class="col col-${s}" role="listitem" aria-label="${STATUS[s][0]}"><header class="col-head"><span class="col-dot ${STATUS[s][1]}" aria-hidden="true"></span>${STATUS[s][0]}<span class="count">${items.length}</span></header>
          ${items.map(x => `<a class="card${x.id === d?.id ? ' active' : ''}" href="#board/${x.id}">
            <span class="dir-top"><span class="mono">${x.id}</span><span>${x.submitted}</span></span>
            <strong>${esc(x.title)}</strong>
            <span class="card-foot"><span class="muted">${esc(country(x.countryId).name)} · ${esc(x.type)}</span>${x.reviewer ? avatar(x.reviewer) : ''}</span>
            ${x.effect ? `<span class="card-fx">${esc(x.effect)}</span>` : ''}</a>`).join('') || '<p class="col-empty">None</p>'}</section>`;
      }).join('')}</div>
      ${d ? `<aside class="panel inspector" aria-label="Directive details"><div class="inspector-close"><a class="icon-btn" href="#board" aria-label="Close details">×</a></div>${directiveBody(d)}<div class="form-actions start">${nextStep[d.status]}</div></aside>` : ''}
    </div>`;
  };

  const TEMPLATES = [
    { key: 'industry', label: 'Industrial boost', note: '+15% production', mode: 'Percent', value: 15, stage: 1 },
    { key: 'sanction', label: 'Sanctions', note: '−30% production', mode: 'Percent', value: -30, stage: 1 },
    { key: 'tech', label: 'Tech breakthrough', note: '+25% at stage 2', mode: 'Percent', value: 25, stage: 2 },
    { key: 'shock', label: 'One-off shock', note: 'Flat loss, one year', mode: 'Flat', value: -40, stage: 1, oneYear: true }
  ];

  S.composer = arg => {
    const d = dir(arg) || dir('D-014');
    const s = d?.suggest || { target: 'Main battle tank', mode: 'Percent', value: 15, stage: 1, from: M.session.year + 1, to: null };
    const reach = d ? [country(d.countryId).name, ...d.cosign] : [];
    return `<div class="composer">
      <form class="compose-form" data-form data-compose>
        <div class="templates" aria-label="Start from a template">${TEMPLATES.map(t => `<button type="button" class="template" data-template="${t.key}"><strong>${t.label}</strong><span>${t.note}</span></button>`).join('')}</div>
        ${panel('1 · Reason', `<div class="form-stack">
            ${field('Awarded for', sel([{ value: '', label: 'No directive (academic ruling)' }, ...M.directives.filter(x => x.status !== 'rejected').map(x => ({ value: x.id, label: `${x.id} · ${x.title} (${country(x.countryId).name})` }))], d?.id ?? '', 'data-c="directive"'))}
            <div class="field-row">${field('Effect name', input(`value="${esc(d?.title ?? 'Industrial boost')}" data-c="name"`))}${field('Shown to delegates as', input('value="" placeholder="Optional public description"'))}</div></div>`, { cls: 'step' })}
        ${panel('2 · Countries', `<div class="chips">${sorted.map(c => `<label class="chip"><input type="checkbox" value="${esc(c.name)}" data-c="country"${reach.includes(c.name) ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('')}</div>`, { cls: 'step', hint: 'Leave every country unticked to apply the effect to all of them.' })}
        ${panel('3 · What changes', `<div class="target-grid">
            <fieldset><legend class="field-label">Equipment</legend>${M.equipment.map(e => `<label class="check"><input type="checkbox" value="${esc(e.name)}" data-c="target"${e.name === s.target ? ' checked' : ''}><span>${esc(e.name)}</span></label>`).join('')}</fieldset>
            <fieldset><legend class="field-label">Resources</legend>${M.resourceTypes.slice(0, 6).map(r => `<label class="check"><input type="checkbox" value="${esc(r.name)}" data-c="target"${r.name === s.target ? ' checked' : ''}><span>${esc(r.name)}</span></label>`).join('')}</fieldset></div>`, { cls: 'step' })}
        ${panel('4 · Size', `<div class="field-row">
            ${field('Change by', input(`type="number" value="${s.value}" data-c="value"`))}
            <div class="field"><span class="field-label">As</span>${segmented('mode', [['Percent', '% of production'], ['Flat', 'Flat amount']], s.mode)}</div>
            <div class="field"><span class="field-label">Stage</span>${segmented('stage', [[1, 'Stage 1'], [2, 'Stage 2']], s.stage)}</div></div>`,
          { cls: 'step', hint: 'Percent scales the yearly production; flat adds or removes units each year. Stage 2 applies after stage 1 effects.' })}
        ${panel('5 · Duration', `<div class="field-row">${field('From', sel(M.session.years, s.from ?? M.session.year, 'data-c="from"'))}${field('Until', sel([{ value: '', label: 'Removed by the team' }, ...M.session.years], s.to ?? '', 'data-c="to"'))}</div>`, { cls: 'step' })}
      </form>
      <aside class="compose-side">
        <section class="panel summary">
          <header class="panel-head"><h2>Summary</h2></header>
          <p class="summary-text" data-summary></p>
          <div class="impact" data-impact></div>
          <div class="form-actions">${btn('Save as draft')}${btn('Apply effect', 'primary')}</div>
          <p class="hint">Delegates see the change in their stock figures after the next simulation update.</p>
        </section>
      </aside>
    </div>`;
  };

  // Composer preview: baseline vs. with-effect stock for the first chosen country and target.
  function updateComposer() {
    const f = main.querySelector('[data-compose]'); if (!f) return;
    const val = k => f.querySelector(`[data-c="${k}"]`)?.value;
    const checked = k => [...f.querySelectorAll(`[data-c="${k}"]:checked`)].map(i => i.value);
    const countries = checked('country'), targets = checked('target');
    const mode = f.querySelector('[name="mode"]:checked')?.value, stage = f.querySelector('[name="stage"]:checked')?.value;
    const v = Number(val('value')) || 0, from = Number(val('from')), to = val('to') ? Number(val('to')) : null;
    const who = countries.length ? countries.join(', ') : 'every country';
    const what = targets.length ? targets.join(', ') : 'nothing yet';
    const size = mode === 'Percent' ? `${v >= 0 ? 'rises' : 'falls'} ${Math.abs(v)}%` : `${v >= 0 ? 'gains' : 'loses'} ${fmt(Math.abs(v))} a year`;
    const when = to == null ? `from ${from} until the team removes it` : from === to ? `in ${from} only` : `from ${from} to ${to}`;
    f.closest('.composer').querySelector('[data-summary]').innerHTML = `<strong>${esc(val('name') || 'This effect')}</strong>: ${esc(what)} production for <strong>${esc(who)}</strong> ${esc(size)} ${esc(when)}, at stage ${esc(stage)}.`;
    // Illustrative baseline: the country's plan when one exists, otherwise a placeholder line.
    const cid = byName(countries[0])?.id ?? 1, eq = M.equipment.find(e => e.name === targets[0]);
    const plan = eq && (M.plans[cid] ?? []).find(p => p.equipmentId === eq.id);
    const start = plan?.startingStock ?? 200, annual = plan?.annualRaw ?? 30;
    let base = start, withFx = start;
    const rows = M.session.years.map((y, i) => {
      if (i) { base += annual; const on = y >= from && (to == null || y <= to); withFx += on ? (mode === 'Percent' ? annual * (1 + v / 100) : annual + v) : annual; }
      return [y, Math.round(base), Math.max(0, Math.round(withFx))];
    });
    const max = Math.max(...rows.flatMap(r => [r[1], r[2]]), 1);
    f.closest('.composer').querySelector('[data-impact]').innerHTML = `
      <p class="field-label">Projected stock · ${esc(countries[0] ?? 'Egypt')} · ${esc(targets[0] ?? 'Main battle tank')}${plan ? '' : ' <span class="muted">(no plan, sample figures)</span>'}</p>
      <div class="legend"><span><i class="base"></i>Without effect</span><span><i class="fx"></i>With effect</span></div>
      <ul class="hbars">${rows.map(([y, b, w]) => `<li><span class="mono">${y}</span>
        <span class="track" aria-hidden="true"><i class="base" style="width:${b / max * 100}%"></i><i class="fx" style="width:${w / max * 100}%"></i></span>
        <span class="hb-val"><span class="sr">Without effect ${fmt(b)}, with effect</span>${fmt(w)}<small class="${w - b < 0 ? 'neg' : w - b > 0 ? 'pos' : 'muted'}">${signed(w - b) || '±0'}</small></span></li>`).join('')}</ul>`;
  }

  let profileCountry = 1;
  S.profile = arg => {
    const cid = country(Number(arg)) ? Number(arg) : profileCountry; profileCountry = cid;
    const c = country(cid), st = M.standings.find(s => s.countryId === cid), fx = effectsFor(cid);
    const dirs = M.directives.filter(d => d.countryId === cid || d.cosign.includes(c.name));
    const plans = M.plans[cid] ?? [];
    const proj = plans.map(p => { const years = M.session.years.map(y => p.startingStock + p.annualRaw * (y - p.startYear)); return `<tr><td><strong>${esc(eqName(p.equipmentId))}</strong></td>${years.map(n => `<td class="num">${fmt(n)}</td>`).join('')}</tr>`; });
    return `<nav class="country-tabs" aria-label="Countries">${sorted.map(x => `<a href="#profile/${x.id}" class="${x.id === cid ? 'active' : ''}"${x.id === cid ? ' aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</nav>
      <section class="panel profile-head">
        <div><p class="eyebrow">Country file</p><h2 class="doc-title">${esc(c.name)}</h2>
        <p class="muted">${c.hasPassword ? 'Password set' : 'No password: delegates cannot unlock this country yet'} · ${dirs.length} directive${dirs.length === 1 ? '' : 's'} this session</p></div>
        <div class="row-btns">${go('Stock Management', '#plans', 'small')}${go('+ Award effect', '#composer', 'primary small')}</div>
      </section>
      <div class="stats">${stat('Money ($)', compact(st.money), delta(st.moneyD))}${stat('Oil (barrels)', compact(st.oil), delta(st.oilD))}${stat('Tanks', fmt(st.tanks), delta(st.tanksD))}${stat('Jet fighters', fmt(st.fighters), delta(st.fightersD))}</div>
      <div class="split">
        ${panel('Active effects', fx.length ? `<ul class="fx-list">${fx.map(e => `<li><span class="fx-mark ${e.value < 0 ? 'neg' : 'pos'}">${e.value < 0 ? '▼ Debuff' : '▲ Buff'}</span><span class="fx-main"><strong>${esc(e.name)}</strong><span class="muted">${esc(e.target)} · ${esc(e.years)}</span></span><span class="fx-src">${esc(e.source)}</span><strong class="effect-value ${e.value < 0 ? 'neg' : 'pos'}">${e.mode === 'Percent' ? signed(e.value) + '%' : signedC(e.value)}</strong></li>`).join('')}</ul>` : '<div class="empty">No effects reach this country.</div>',
          { count: fx.length, hint: 'Everything that changes this country\'s numbers, whatever its source.' })}
        ${panel('Directives', dirs.length ? `<ul class="mini-list">${dirs.map(d => `<li><a href="#directives/${d.id}"><span class="mono muted">${d.id}</span><strong>${esc(d.title)}</strong><span class="muted">${d.countryId === cid ? 'Author' : 'Co-signed'} · ${esc(d.type)}</span></a>${statusTag(d.status)}</li>`).join('')}</ul>` : '<div class="empty">No directives yet.</div>', { cls: 'aside', count: dirs.length })}
      </div>
      ${panel('Planned stock', proj.length ? table(['Equipment', ...M.session.years.map(y => ({ label: String(y), num: true }))], proj) : `<div class="empty">No stock plans for ${esc(c.name)}. ${go('Add plans', '#plans', 'small')}</div>`, { hint: 'Planned figures before effects.' })}`;
  };

  // ---------- original admin sections (same content as the Administration Port Rework mock-ups)
  S.settings = () => {
    const counts = [['Countries', M.countries.length], ['Timeline dates', M.dates.length], ['Markers', M.dates.reduce((a, d) => a + d.markers, 0)], ['Equipment types', M.equipment.length], ['Resource types', M.resourceTypes.length], ['Map layers', M.mapLayers.length]];
    return `
      <div class="stats">${counts.slice(0, 4).map(([l, v]) => stat(l, v)).join('')}</div>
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
        <label class="field inline"><span class="field-label">Country</span>${sel(sorted.map(x => ({ value: x.id, label: x.name })), cid, 'data-country')}</label>
        <div class="toolbar-meta"><span>Plans <strong>${plans.length}</strong></span><span>Resource plans <strong>${rplans.length}</strong></span><span>Effects <strong>${fx.length}</strong></span><span>Overrides <strong>${ov.length}</strong></span></div>
      </div>
      ${panel('Equipment plans', table(['Equipment', 'Start year', 'Starting stock', 'Annual production', ''], eqRows, 'inputs'),
        { count: c.name, hint: 'Starting stock applies in the start year; annual production is added in each later year before effects.' })}
      ${panel('Country effects', fx.length ? table(['Effect', 'Equipment', 'Stage', 'Value', 'Years', ''], fx.map(e => `<tr>
          <td><strong>${esc(e.name)}</strong></td><td>${esc(eqName(e.equipmentId))}</td><td>Stage ${e.stage}</td>
          <td class="${e.value < 0 ? 'neg' : 'pos'}">${e.kind === 'Percent' ? signed(e.value) + '%' : signed(e.value)}</td><td>${range(e.fromYear, e.toYear)}</td>
          ${actions(btn('Edit', 'small'), btn('Delete', 'small danger'))}</tr>`)) : `<div class="empty">No country-specific effects.</div>`,
        { actions: go('+ Effect', '#composer', 'primary small'), hint: 'Stage 1 effects modify planned production; stage 2 effects modify the stage 1 result. Percent effects scale, flat effects add.' })}
      ${panel('Stock overrides', `
          <form class="inline-form wide" data-form>${field('Equipment', sel(M.equipment.map(e => ({ value: e.id, label: e.name })), 1))}${field('Year', sel(M.years.map(y => y.year), 1962))}${field('Amount', input('type="number" placeholder="Stock amount"'))}<button class="btn primary" type="submit">Set override</button></form>
          ${ov.length ? table(['Equipment', 'Year', { label: 'Amount', num: true }, ''], ov.map(o => `<tr><td>${esc(eqName(o.equipmentId))}</td><td>${o.year}</td><td class="num">${fmt(o.amount)}</td>${actions(btn('Remove', 'small danger'))}</tr>`)) : ''}`,
        { count: ov.length, hint: 'An override replaces the projected stock for that year; later years build on it.' })}
      ${panel('Resource plans', table(['Resource', 'Start year', 'Starting stock', 'Annual income', 'Annual usage', ''], resRows, 'inputs'), { count: c.name })}`;
  };

  S.effects = () => {
    const all = [...M.awarded.map(e => ({ ...e, valueMode: e.mode, targets: [e.target], description: 'Awarded for directive ' + e.directive })), ...M.globalEffects];
    return panel('Global effects', `<div class="effect-list">${all.map(e => `
      <article class="effect-card">
        <div class="effect-top">
          <button type="button" class="effect-name" data-act>${esc(e.name)}<small>${esc(e.description || 'No description')}</small></button>
          <strong class="effect-value ${e.value < 0 ? 'neg' : 'pos'}">${fxValue(e)}</strong>
          <button type="button" class="icon-btn danger" data-act aria-label="Delete ${esc(e.name)}">×</button>
        </div>
        <div class="effect-meta">${[e.directive ? 'Directive ' + e.directive : 'Academic ruling', `Stage ${e.stage}`, range(e.fromYear, e.toYear), e.targets.join(', '), e.countries.length ? e.countries.join(', ') : 'All countries'].map(x => `<span>${esc(x)}</span>`).join('')}</div>
      </article>`).join('')}</div>`,
      { actions: go('+ Global effect', '#composer', 'primary small'), hint: 'Global effects apply to many countries at once, e.g. sanctions, embargoes, a technology breakthrough or a reward for a strong directive.' });
  };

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
  const groups = D.groups || {};
  const badge = k => (k === 'directives' || k === 'board') && pending().length ? `<span class="nav-badge" aria-label="${pending().length} awaiting ruling">${pending().length}</span>` : '';
  nav.innerHTML = SECTIONS.map(([k, l]) => (groups[k] ? `<p class="nav-group">${esc(groups[k])}</p>` : '') + `<a class="nav-link" href="#${k}" data-key="${k}" data-label="${esc(l)}">${icon(k)}<span class="nav-label">${l}</span>${badge(k)}</a>`).join('');
  document.querySelectorAll('[data-scenario]').forEach(n => { n.textContent = M.scenario.name; });
  document.querySelectorAll('[data-revision]').forEach(n => { n.textContent = M.scenario.revision; });
  const strip = $('[data-session-strip]'); if (strip) strip.innerHTML = sessionStrip();
  const cnav = $('[data-country-nav]');
  if (cnav) cnav.innerHTML = sorted.map(c => { const n = effectsFor(c.id).length; return `<a class="country-link" href="#profile/${c.id}" data-cid="${c.id}"><span class="cdot ${c.hasPassword ? 'ok' : 'warn'}" aria-hidden="true"></span><span>${esc(c.name)}</span><span class="muted mono" aria-label="${n} active effects">${n}</span></a>`; }).join('');

  function draw() {
    const [hk, arg] = decodeURIComponent(location.hash.slice(1)).split('/');
    const key = SECTIONS.some(s => s[0] === hk) ? hk : HOME;
    const i = SECTIONS.findIndex(s => s[0] === key), [, label, desc] = SECTIONS[i];
    nav.querySelectorAll('.nav-link').forEach(a => { const on = a.dataset.key === key; a.classList.toggle('active', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    if (cnav) cnav.querySelectorAll('.country-link').forEach(a => { const on = key === 'profile' && Number(a.dataset.cid) === (Number(arg) || profileCountry); a.classList.toggle('active', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    $('[data-title]').textContent = label;
    $('[data-desc]') && ($('[data-desc]').textContent = desc);
    $('[data-eyebrow]') && ($('[data-eyebrow]').textContent = `${M.scenario.name} · ${String(i + 1).padStart(2, '0')} / ${String(SECTIONS.length).padStart(2, '0')}`);
    document.querySelectorAll('[data-title-crumb]').forEach(n => { n.textContent = label; });
    main.innerHTML = S[key](arg);
    main.dataset.section = key;
    document.body.dataset.section = key;
    document.title = `${label} · Manage · MUN Crisis Hub`;
    updateComposer();
  }
  let lastKey = null;
  window.addEventListener('hashchange', () => {
    const key = location.hash.slice(1).split('/')[0];
    draw();
    // Only move focus and scroll when the section itself changes, not when picking an item inside it.
    if (key !== lastKey) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    lastKey = key;
  });

  document.addEventListener('submit', e => { if (!main.contains(e.target)) return; e.preventDefault(); toast('Preview only — nothing was saved.'); });
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.subtab) { assetTab = t.dataset.subtab; draw(); main.querySelector(`[data-subtab="${assetTab}"]`).focus(); return; }
    if (t.dataset.dirfilter) { dirFilter = t.dataset.dirfilter; draw(); main.querySelector(`[data-dirfilter="${dirFilter}"]`).focus(); return; }
    if (t.dataset.template) {
      const tp = TEMPLATES.find(x => x.key === t.dataset.template), f = main.querySelector('[data-compose]');
      f.querySelector('[data-c="value"]').value = tp.value;
      f.querySelector(`[name="mode"][value="${tp.mode}"]`).checked = true;
      f.querySelector(`[name="stage"][value="${tp.stage}"]`).checked = true;
      if (!f.querySelector('[data-c="directive"]').value) f.querySelector('[data-c="name"]').value = tp.label;
      f.querySelector('[data-c="to"]').value = tp.oneYear ? f.querySelector('[data-c="from"]').value : '';
      updateComposer(); return;
    }
    if (t.dataset.password) { passwordDialog(country(Number(t.dataset.password))); return; }
    if (t.hasAttribute('data-act')) toast(`Preview only — “${t.textContent.trim().replace(/^\+\s*/, '')}” is not connected.`);
  });
  main.addEventListener('input', e => { if (e.target.closest('[data-compose]')) updateComposer(); });
  document.addEventListener('change', e => {
    if (e.target.closest('[data-compose]')) {
      if (e.target.matches('[data-c="directive"]') && e.target.value) { location.hash = 'composer/' + e.target.value; return; }
      updateComposer(); return;
    }
    if (e.target.matches('[data-country]')) { planCountry = Number(e.target.value); draw(); main.querySelector('[data-country]').focus(); return; }
    if (e.target.matches('[data-toggle-layer]')) { const img = main.querySelector(`img[data-layer="${e.target.dataset.toggleLayer}"]`); if (img) img.hidden = !e.target.checked; return; }
    if (e.target.matches('[data-act-change]')) { toast('Preview only — submissions were not changed.'); return; }
    if (e.target.matches('.desk select, .desk input, .desk textarea')) return;
    if (e.target.matches('select') && main.contains(e.target)) toast('Preview only — the change was not saved.');
  });

  // Section filter (designs that include a [data-jump] input): filter the nav, Ctrl+K to focus, Enter opens the first match.
  const jump = $('[data-jump]');
  if (jump) {
    const links = [...nav.querySelectorAll('.nav-link')], heads = [...nav.querySelectorAll('.nav-group')], none = $('[data-nomatch]');
    jump.addEventListener('input', () => {
      const q = jump.value.trim().toLowerCase();
      links.forEach(a => { a.hidden = !!q && !a.dataset.label.toLowerCase().includes(q); });
      heads.forEach(g => { g.hidden = !!q; });
      if (none) none.hidden = links.some(a => !a.hidden);
    });
    jump.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const first = links.find(a => !a.hidden); if (first) { location.hash = first.getAttribute('href'); jump.value = ''; jump.dispatchEvent(new Event('input')); } }
      if (e.key === 'Escape') { jump.value = ''; jump.dispatchEvent(new Event('input')); jump.blur(); }
    });
    window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); jump.focus(); } });
  }
  draw();
  lastKey = location.hash.slice(1).split('/')[0];
})();
