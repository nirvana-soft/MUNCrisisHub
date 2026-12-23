import { h, clear, toast } from './dom.js';

// A list of names shown as removable tags in one input-like box (Written by, Reviewed by). Backspace in the
// empty box removes the last tag. A free-text list (Reviewed by) adds the typed name on Enter, comma or Tab,
// and a tag's name is edited in place by clicking it. A pick list (Written by) offers a searchable dropdown of
// fixed options instead. With shares on, each tag also carries a whole-number percentage, typed in by hand.
export function tagsEditor({ initial = [], known = [], options = null, exclude = () => [], emptyText = 'Nothing to choose from yet.', placeholder, more = 'Add another…', noun, max = 12, withShares = false, showShares = false, onChange = () => {} }) {
  const items = [];
  const uid = Math.random().toString(36).slice(2, 8);
  const names = options ? null : h('datalist', { id: `tag-names-${uid}` }, known.map(n => h('option', { value: n })));
  const input = h('input', { maxlength: 80, list: names?.id, class: 'tags-input', autocomplete: 'off', 'aria-label': `Add ${noun.toLowerCase()}` });
  const tags = h('span', { class: 'tags-list' });
  const box = h('div', { class: 'tags-box', onclick: e => { if (e.target === box || e.target === tags) input.focus(); } }, tags, input);
  const clean = v => v.replace(/,/g, ' ').trim().slice(0, 80);
  const has = (n, except) => items.some(x => x !== except && x.name.toLocaleLowerCase() === n.toLocaleLowerCase());
  let joint = false;
  const showBox = h('input', { type: 'checkbox', checked: withShares && showShares });
  const total = h('span', { class: 'share-total mono', 'aria-live': 'polite' });
  const shareToggle = h('label', { class: 'check share-toggle' }, showBox, h('span', null, 'Show who wrote how much'));
  // A joint directive always shows the split; otherwise it is optional.
  const sharesOn = () => withShares && (joint || showBox.checked) && items.length > 1;
  const sync = () => {
    input.placeholder = items.length ? more : placeholder;
    input.disabled = items.length >= max;
    if (!withShares) return;
    shareToggle.hidden = joint || items.length < 2;
    const on = sharesOn();
    items.forEach(it => { it.shareBox.hidden = !on; });
    const sum = items.reduce((t, it) => t + (Number(it.share.value) || 0), 0);
    total.hidden = !on;
    total.textContent = `${sum}% of 100%`;
    total.classList.toggle('bad', on && sum !== 100);
  };
  const changed = () => { sync(); onChange(); };
  const remove = it => { if (!items.includes(it)) return; items.splice(items.indexOf(it), 1); it.el.remove(); changed(); };
  const fit = it => { if (!it.nameIn) return; it.nameIn.size = Math.max(1, it.nameIn.value.length); it.nameIn.setAttribute('aria-label', `${noun} ${it.nameIn.value}. Edit the name`); };
  const add = ({ name, share = null, id = null, countryId = null }) => {
    const it = { name, id, countryId };
    if (options) it.label = h('span', { class: 'name-tag-label', title: name }, name);
    else {
      it.nameIn = h('input', { class: 'name-tag-input', value: name, maxlength: 80, spellcheck: 'false' });
      it.nameIn.addEventListener('input', () => fit(it));
      it.nameIn.addEventListener('blur', () => {
        const v = clean(it.nameIn.value);
        if (!v) { remove(it); return; }
        if (has(v, it)) { toast(`${v} is already listed.`, 'error'); it.nameIn.value = it.name; }
        else { it.name = v; it.nameIn.value = v; }
        fit(it);
      });
      it.nameIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); input.focus(); } });
    }
    it.share = h('input', { type: 'number', min: 0, max: 100, step: 1, class: 'name-tag-share-input', value: share ?? '', placeholder: '0', 'aria-label': `${name}'s share in percent` });
    it.share.addEventListener('input', sync);
    it.shareBox = h('span', { class: 'name-tag-share' }, it.share, h('span', { 'aria-hidden': 'true' }, '%'));
    it.el = h('span', { class: 'name-tag' }, h('span', { class: 'name-tag-dot', 'aria-hidden': 'true' }), it.nameIn || it.label, withShares ? it.shareBox : null,
      h('button', { type: 'button', class: 'name-tag-del', 'aria-label': `Remove ${name}`, title: 'Remove', onclick: () => { remove(it); input.focus(); } }, '×'));
    items.push(it); tags.append(it.el); fit(it);
    return it;
  };

  // Pick list: a searchable dropdown under the box.
  let list = null, shown = [], active = -1;
  const escGuard = e => { if (e.key === 'Escape' && document.activeElement === input) { e.stopPropagation(); e.preventDefault(); closeList(); } };
  const render = () => {
    const q = input.value.trim().toLocaleLowerCase();
    const skip = exclude();
    shown = options.filter(o => !items.some(it => it.id === o.id) && !skip.includes(o.id) && (!q || `${o.name} ${o.sub}`.toLocaleLowerCase().includes(q)));
    if (active >= shown.length) active = shown.length - 1;
    clear(list).append(...(shown.length ? shown.map((o, i) => h('li', { id: `${list.id}-${i}`, role: 'option', class: `combo-opt${i === active ? ' active' : ''}`, 'aria-selected': String(i === active),
        onmousedown: e => { e.preventDefault(); pick(o); } }, h('span', null, o.name), h('span', { class: 'muted' }, o.sub)))
      : [h('li', { class: 'combo-empty' }, options.length ? (q ? 'No match.' : 'Everything is already listed.') : emptyText)]));
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    if (active >= 0) input.setAttribute('aria-activedescendant', `${list.id}-${active}`); else input.removeAttribute('aria-activedescendant');
  };
  const openList = () => {
    if (!options || input.disabled) return;
    if (list.hidden) { list.hidden = false; input.setAttribute('aria-expanded', 'true'); window.addEventListener('keydown', escGuard, true); }
    render();
  };
  // Escape closes the list without closing the dialog: the window listener runs before the dialog's own.
  const closeList = () => {
    if (!list || list.hidden) return;
    list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
    window.removeEventListener('keydown', escGuard, true);
  };
  const pick = o => { if (items.length >= max) return; add({ name: o.name, id: o.id }); input.value = ''; active = -1; changed(); if (input.disabled) closeList(); else render(); };
  if (options) {
    list = h('ul', { class: 'combo-list', role: 'listbox', id: `combo-${uid}`, 'aria-label': `${noun} options` });
    list.hidden = true;
    Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': list.id, 'aria-expanded': 'false' }).forEach(([k, v]) => input.setAttribute(k, v));
    input.addEventListener('focus', openList);
    input.addEventListener('click', openList);
    input.addEventListener('input', () => { active = input.value.trim() ? 0 : -1; openList(); });
    input.addEventListener('blur', () => { closeList(); input.value = ''; });
  }

  const commit = () => {
    if (options) return;
    const n = clean(input.value);
    if (n && !has(n) && items.length < max) add({ name: n });
    input.value = ''; changed();
  };
  input.addEventListener('keydown', e => {
    if (options) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); openList();
        const n = shown.length; if (!n) return;
        active = e.key === 'ArrowDown' ? (active + 1) % n : (active - 1 + n) % n; render(); return;
      }
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (!list.hidden && shown[active]) pick(shown[active]); else openList(); return; }
      if (e.key === 'Tab' && !e.shiftKey && input.value.trim() && shown[active]) { e.preventDefault(); pick(shown[active]); return; }
    } else if ((e.key === 'Enter' || e.key === ',' || (e.key === 'Tab' && !e.shiftKey && input.value.trim())) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); commit(); return; }
    if (e.key === 'Backspace' && !input.value && items.length) { remove(items[items.length - 1]); if (options && !list.hidden) render(); }
  });
  if (!options) {
    // Picking a suggestion from the list adds it straight away.
    input.addEventListener('input', e => { if ((!e.inputType || e.inputType === 'insertReplacementText') && known.includes(input.value)) commit(); });
    input.addEventListener('blur', commit);
  }
  showBox.addEventListener('change', sync);
  const set = list => { items.length = 0; clear(tags); list.forEach(add); input.value = ''; sync(); };
  set(initial);
  // Reads the names as currently typed, so a save while a tag is still being edited keeps the edit.
  const read = () => { commit(); return items.map(it => ({ id: it.id, countryId: it.countryId, name: it.nameIn ? clean(it.nameIn.value) : it.name, share: it.share.value === '' ? null : Number(it.share.value) })).filter(x => x.name); };
  const el = h('div', { class: 'tags-editor' }, names, options ? h('div', { class: 'combo' }, box, list) : box,
    withShares ? h('div', { class: 'authors-foot' }, shareToggle, h('span', { class: 'form-spacer' }), total) : null);
  // Drops the tag for an option (a co-signer that became the author country).
  const removeId = id => { const it = items.find(x => x.id != null && x.id === id); if (it) remove(it); };
  return { el, read, removeId, sharesOn, setJoint: v => { joint = v; sync(); }, reset: () => { showBox.checked = false; set([]); }, focus: () => input.focus() };
}

