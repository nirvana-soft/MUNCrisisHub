// Tiny DOM helpers. All text goes through text nodes, so data is never parsed as HTML.
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'required' || k === 'multiple') el[k] = !!v;
      else if (k === 'ref' && typeof v === 'function') v(el);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}
export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export const clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };

const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
export const fmt = n => (n === null || n === undefined || Number.isNaN(n) ? '—' : nf.format(n));
export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + nf.format(Math.abs(n));
// Short form for large values: 1,000,000 → 1M, 589,314,820 → 589.31M.
const cf = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 });
export const compact = n => (n === null || n === undefined || Number.isNaN(n) ? '—' : cf.format(n));
export const signedCompact = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + cf.format(Math.abs(n));
export const changeClass =n => (n > 0 ? 'positive' : n < 0 ? 'negative' : 'neutral-change');
export const formatStamp = s => {
  if (!s) return '';
  const d = new Date(s + ':00Z');
  if (Number.isNaN(d.getTime())) return s;
  const date = d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return s.endsWith('T00:00') ? date : `${date} ${s.slice(11)}`;
};
export const byName = (a, b) => a.name.localeCompare(b.name);

export function field(label, control, hint) {
  const id = control.id || (control.id = 'f' + Math.random().toString(36).slice(2, 9));
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('small', { class: 'muted-text' }, hint) : null);
}
export const select = (options, value, attrs = {}) =>
  h('select', attrs, options.map(o => h('option', { value: String(o.value), selected: String(o.value) === String(value) }, o.label)));
export const checkbox = (label, checked, onChange) =>
  h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked, onchange: e => onChange?.(e.target.checked) }), h('span', null, label));

export function alertBox(kind, message) {
  return h('div', { class: `alert ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, message);
}

let toastHost;
export function toast(message, kind = 'success') {
  if (!toastHost) { toastHost = h('div', { class: 'toast-host', 'aria-live': 'polite' }); document.body.append(toastHost); }
  const t = h('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, message);
  toastHost.append(t);
  setTimeout(() => t.remove(), kind === 'error' ? 7000 : 3500);
}

// Accessible modal dialog with focus trap. Resolves when closed.
export function modal(title, buildBody, { wide = false, compact = false } = {}) {
  const previous = document.activeElement;
  let closeFn;
  const done = new Promise(resolve => { closeFn = resolve; });
  const close = value => { backdrop.remove(); document.removeEventListener('keydown', onKey, true); previous?.focus?.(); closeFn(value); };
  const titleId = 'm' + Math.random().toString(36).slice(2, 8);
  const body = h('div', { class: 'modal-body' });
  const dialog = h('div', { class: `panel padded app-modal${wide ? ' wide' : ''}${compact ? ' compact' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    h('button', { class: 'square-button marker-modal-close', type: 'button', 'aria-label': 'Close dialog', onclick: () => close(null) }, '×'),
    h('h2', { id: titleId }, title), body);
  const backdrop = h('div', { class: `app-modal-backdrop${compact ? ' compact-backdrop' : ''}`, onmousedown: e => { if (e.target === backdrop) close(null); } }, dialog);
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); close(null); return; }
    if (e.key !== 'Tab') return;
    const items = [...dialog.querySelectorAll('button,input,select,textarea,a[href]')].filter(el => !el.disabled && el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey, true);
  append(body, [buildBody(close)]);
  (document.fullscreenElement || document.querySelector('.atlas-fullscreen-fallback') || document.body).append(backdrop);
  (dialog.querySelector('input:not([type=checkbox]),select,textarea') || dialog.querySelector('button'))?.focus();
  return done;
}

export function confirmDialog(title, message, { confirmLabel = 'Delete', danger = true } = {}) {
  return modal(title, close => h('div', null,
    h('p', null, message),
    h('div', { class: 'row-buttons' },
      h('button', { class: `button ${danger ? 'danger-text' : 'primary'}`, type: 'button', onclick: () => close(true) }, confirmLabel),
      h('button', { class: 'button ghost', type: 'button', onclick: () => close(false) }, 'Cancel'))));
}

// Wrap an async action: disables the trigger, reports failures, never claims success on error.
export async function run(button, action, successMessage) {
  if (button) button.disabled = true;
  try {
    const result = await action();
    if (successMessage) toast(successMessage);
    return result;
  } catch (e) {
    toast(e.message || 'Something went wrong.', 'error');
    return undefined;
  } finally {
    if (button && button.isConnected) button.disabled = false;
  }
}
