// Account workspace: the pages outside a scenario (Scenarios, Managed scenarios, Account, Preferences, License keys,
// Scenario manager, Accounts). Same shell, sidebar rail and components as the manage site (css/manage.css).
import { h, toast, modal } from '../dom.js';
import { api } from '../api.js';
import { IS_MANAGE, siteLink } from '../site.js';
import { prefs } from '../prefs.js';
import { icon, initials, btn } from './manage.js';

const RECENT_KEY = 'ch-recent-scenarios';
export function recentScenarios() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 5) : []; } catch { return []; }
}
export function rememberScenario(slug, name) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([{ slug, name }, ...recentScenarios().filter(r => r.slug !== slug)].slice(0, 5))); } catch { /* optional */ }
}

// Sidebar entry for an address (parts of the hash), and the name shown in the top bar.
export function workspacePage(first, sub) {
  if (!first) return IS_MANAGE ? ['managed', 'Managed scenarios'] : ['scenarios', 'Scenarios'];
  if (first === 'account') return sub === 'preferences' ? ['preferences', 'Preferences'] : ['account', 'Account'];
  return { manage: ['manager', 'Scenario manager'], accounts: ['accounts', 'Accounts'], licenses: ['licenses', 'License keys'] }[first] || ['', ''];
}

// Yes/no question in the manage look. Resolves true when confirmed.
export const confirmAction = (title, message, confirmLabel = 'Delete') => modal(title, close => h('div', { class: 'form-stack' },
  h('p', { class: 'hint' }, message),
  h('div', { class: 'form-actions' }, btn('Cancel', '', () => close(false)), btn(confirmLabel, 'danger-solid', () => close(true)))), { compact: true });

// Page heading: title and description, with the page's main actions on the right.
export const workspaceHead = (title, desc, ...actions) => h('div', { class: 'page-head ws-head' },
  h('div', null, h('h1', null, title), desc ? h('p', { class: 'desc' }, desc) : null),
  actions.flat().some(Boolean) ? h('div', { class: 'form-actions' }, actions) : null);

// ctx: { user, active, title, logout, setUser }. Returns the shell; `page` is where the view draws.
export function workspaceShell(ctx, page) {
  const u = ctx.user;
  const isAdmin = u.role === 'SiteAdmin';
  const link = (key, ico, label, manage, hash) => siteLink(manage, hash,
    { class: `nav-link${ctx.active === key ? ' active' : ''}`, 'aria-current': ctx.active === key ? 'page' : null, 'data-label': label },
    icon(ico), h('span', { class: 'nav-label' }, label));
  const recent = recentScenarios();
  const nav = h('nav', { class: 'nav', 'aria-label': 'Workspace' },
    h('p', { class: 'nav-group' }, 'Workspace'),
    link('scenarios', 'grid', 'Scenarios', false, '#/'),
    link('managed', 'settings', 'Managed scenarios', true, '#/'),
    link('account', 'profile', 'Account', IS_MANAGE, '#/account'),
    link('licenses', 'key', 'License keys', false, '#/licenses'),
    link('preferences', 'sliders', 'Preferences', IS_MANAGE, '#/account/preferences'),
    isAdmin ? [
      h('p', { class: 'nav-group' }, 'Site administration'),
      link('manager', 'layers', 'Scenario manager', false, '#/manage'),
      link('accounts', 'users', 'Accounts', false, '#/accounts')] : null,
    recent.length ? [
      h('p', { class: 'nav-group' }, 'Recently opened'),
      recent.map(r => siteLink(false, `#/s/${encodeURIComponent(r.slug)}`, { class: 'nav-link', 'data-label': r.name },
        h('span', { class: 'ico ws-recent', 'aria-hidden': 'true' }, initials(r.name)), h('span', { class: 'nav-label' }, r.name)))] : null);

  // Same rail as the manage site: the arrow widens it to show names and saves the "Sidebar" preference.
  let railOpen = prefs().sidebar === 'expanded';
  const railToggle = h('button', { type: 'button', class: 'rail-btn rail-toggle', onclick: async () => {
    const was = railOpen;
    setRail(!was);
    try { const { user } = await api.savePrefs({ sidebar: railOpen ? 'expanded' : 'collapsed' }); ctx.setUser?.(user); }
    catch (e) { setRail(was); toast(`The sidebar setting was not saved: ${e.message}`, 'error'); }
  } }, icon('chevron'), h('span', { class: 'rail-text' }, 'Collapse'));

  const who = whoMenu(u, ctx.logout);
  const shell = h('div', { class: 'shell ws-shell' },
    h('aside', { class: 'sidebar' }, h('div', { class: 'sidebar-card' },
      h('a', { class: 'brand', href: '#/' }, h('img', { src: 'images/favicon.png', alt: 'MUN Crisis Hub' })),
      nav,
      h('div', { class: 'sidebar-foot' },
        IS_MANAGE ? siteLink(false, '#/', { class: 'rail-btn', title: 'View the public site', 'aria-label': 'View the public site' }, icon('eye'), h('span', { class: 'rail-text' }, 'Public site'))
          : siteLink(true, '#/', { class: 'rail-btn', title: 'Open the management site', 'aria-label': 'Open the management site' }, icon('pen'), h('span', { class: 'rail-text' }, 'Management site')),
        railToggle,
        who))),
    h('div', { class: 'work' },
      h('header', { class: 'bar' },
        h('span', { class: 'crumb' }, h('img', { class: 'bar-mark', src: 'images/mch-wordmark-dark.png', alt: '' }),
          h('span', null, IS_MANAGE ? 'Management' : 'Workspace'), ' ', h('i', null, '/'), ' ', h('span', { class: 'here' }, ctx.title)),
        h('span', { class: 'bar-right' }, isAdmin ? h('span', { class: 'muted' }, 'Site administrator') : null)),
      h('main', { id: 'main', class: 'ws-page', tabindex: '-1' }, page)));

  function setRail(open) {
    railOpen = open;
    shell.classList.toggle('rail-open', open);
    railToggle.setAttribute('aria-expanded', String(open));
    railToggle.setAttribute('aria-label', open ? 'Collapse the sidebar' : 'Expand the sidebar');
    railToggle.title = open ? 'Collapse the sidebar' : 'Expand the sidebar';
  }
  setRail(railOpen);
  return shell;
}

function whoMenu(u, logout) {
  const button = h('button', { class: 'who-btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `Account menu for ${u.username}` },
    h('span', { class: 'who' }, h('b', { title: u.username }, initials(u.username))));
  const item = el => { el.setAttribute('role', 'menuitem'); el.classList.add('who-item'); return el; };
  const menu = h('div', { class: 'who-menu', role: 'menu', hidden: true },
    h('p', { class: 'who-name' }, h('strong', null, u.username), h('small', null, u.role === 'SiteAdmin' ? 'Site administrator' : 'Standard account')),
    item(h('a', { href: '#/account' }, 'Account settings')),
    item(h('a', { href: '#/account/preferences' }, 'Preferences')),
    item(h('button', { type: 'button', onclick: e => logout(e) }, 'Sign out')));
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
  return wrap;
}
