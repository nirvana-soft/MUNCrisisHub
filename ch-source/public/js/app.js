// Hash router and application shell.
import { h, clear, formatStamp, alertBox, run } from './dom.js';
import { api } from './api.js';
import { IS_MANAGE, siteLink, crossNavigate, redeemHandoffFromUrl } from './site.js';
import { renderGateway, renderManageHome, renderLogin, renderAccount } from './views/gateway.js';
import { renderScenarioManager } from './views/scenarios.js';
import { renderAccounts } from './views/accounts.js';
import { renderLicenseKeys } from './views/licenses.js';
import { workspaceShell, workspacePage, rememberScenario } from './views/workspace.js';
import { renderMap } from './views/map.js';
import { renderLogistics } from './views/logistics.js';
import { renderManage, MANAGE_SECTIONS } from './views/manage.js';
import { applyPrefs } from './prefs.js';

const root = document.getElementById('app');
const state = { user: null, scenario: null, slug: null, stampIndex: new Map(), cleanup: null, timelineListeners: new Set(), manageApp: null };

// Two looks: the public site (site.css + app.css + workbench.css) and, while a scenario is open on the
// manage site, the Review Board design (manage.css) on its own, so neither stylesheet leaks into the other.
const manageSheet = { link: null, ready: null };
function useManageStyles(on) {
  const publicSheets = document.querySelectorAll('link[data-css="public"]');
  if (!on) {
    publicSheets.forEach(l => { l.disabled = false; });
    if (manageSheet.link) manageSheet.link.disabled = true;
    document.documentElement.classList.remove('manage-look');
    return Promise.resolve();
  }
  if (!manageSheet.link) {
    manageSheet.link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'css/manage.css' });
    manageSheet.ready = new Promise(resolve => { manageSheet.link.onload = manageSheet.link.onerror = resolve; });
    document.head.append(manageSheet.link);
  }
  return manageSheet.ready.then(() => {
    manageSheet.link.disabled = false;
    publicSheets.forEach(l => { l.disabled = true; });
    document.documentElement.classList.add('manage-look');
  });
}

export const navigate = hash => { if (location.hash === hash) route(); else location.hash = hash; };

function parse() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  return parts;
}

async function ensureSession() {
  try { state.user = (await api.session()).user; applyPrefs(state.user?.prefs); }
  catch (e) { state.user = null; throw e; }
}

function teardown() {
  try { state.cleanup?.(); } catch { /* ignore */ }
  state.cleanup = null;
  state.timelineListeners.clear();
  try { state.manageApp?.destroy(); } catch { /* ignore */ }
  state.manageApp = null;
}

// ------------------------------------------------------------- gateway layout
// Signed-in pages outside a scenario use the manage site's shell (views/workspace.js, css/manage.css). The plain
// bar remains for the sign-in page and for messages shown while the public look is active.
function gatewayLayout(content) {
  const u = state.user;
  if (u && document.documentElement.classList.contains('manage-look')) {
    const [first, sub] = parse();
    const [active, title] = workspacePage(first, sub);
    return workspaceShell({ user: u, active, title, logout, setUser: ctxUser }, content);
  }
  return h('div', { class: 'gateway-shell' },
    h('header', { class: 'gateway-bar' },
      h('a', { class: 'gateway-brand', href: '#/' }, h('img', { class: 'gateway-brand-image', src: 'images/mch-wordmark-dark.png', alt: 'MUN Crisis Hub' })),
      h('nav', { class: 'gateway-navigation', 'aria-label': 'Site' },
        u ? [
          h('a', { class: 'button small', href: '#/' }, IS_MANAGE ? 'Managed scenarios' : 'Scenarios'),
          IS_MANAGE ? siteLink(false, '#/', { class: 'button small' }, 'Public site') : null,
          h('a', { class: 'gateway-small', href: '#/account' }, u.username),
          h('button', { class: 'button small', type: 'button', onclick: logout }, 'Sign out')
        ] : h('a', { class: 'button small', href: '#/login' }, 'Sign in'))),
    h('main', { class: 'gateway-main', id: 'main' }, content));
}
const ctxUser = u => { state.user = u; applyPrefs(u?.prefs); };

async function logout(e) {
  await run(e?.currentTarget, () => api.logout());
  state.user = null; state.scenario = null; applyPrefs(null);
  navigate('#/login');
}

// ------------------------------------------------------------- scenario layout
function currentDates() { return state.scenario?.dates || []; }
function currentStamp() {
  const dates = currentDates();
  if (!dates.length) return null;
  let i = state.stampIndex.get(state.slug);
  if (i === undefined || i >= dates.length) i = dates.length - 1;
  return dates[i];
}

function timelineWidget() {
  const dates = currentDates();
  const current = currentStamp();
  if (!dates.length) return h('div', { class: 'timeline-widget' }, h('div', { class: 'timeline-title' }, 'TIMELINE', h('span', { class: 'year-chip' }, 'No dates')));
  const index = dates.indexOf(current);
  const chip = h('span', { class: 'year-chip', 'aria-live': 'polite' }, formatStamp(current.stamp));
  const slider = h('input', { type: 'range', min: 0, max: dates.length - 1, step: 1, value: index, 'aria-label': 'Timeline date',
    'aria-valuetext': formatStamp(current.stamp), disabled: dates.length < 2,
    oninput: e => {
      const i = Number(e.target.value);
      state.stampIndex.set(state.slug, i);
      try { sessionStorage.setItem(`ch-stamp-${state.slug}`, dates[i].stamp); } catch { /* optional */ }
      chip.textContent = formatStamp(dates[i].stamp);
      e.target.setAttribute('aria-valuetext', chip.textContent);
      for (const fn of state.timelineListeners) fn(dates[i]);
    } });
  return h('div', { class: 'timeline-widget' },
    h('div', { class: 'timeline-title' }, h('span', null, 'TIMELINE'), chip),
    h('div', { class: 'slider-inline' },
      h('span', { class: 'edge-year' }, String(dates[0].year)), slider, h('span', { class: 'edge-year' }, String(dates[dates.length - 1].year))));
}

// Public site: no sidebar. Navigation is a row of tabs under the top bar, styled like the
// old administration tabs, with the timeline at its end. The Administration tab opens the manage.* site;
// all scenarios are reached through the wordmark.
function shellLayout(page, content) {
  const sc = state.scenario, u = state.user, slug = state.slug;
  const base = `#/s/${encodeURIComponent(slug)}`;
  const tab = (key, icon, label, manage, hash) =>
    siteLink(manage, hash, { class: page === key ? 'active' : null, 'aria-current': page === key ? 'page' : null },
      h('span', { class: 'tab-icon', 'aria-hidden': 'true' }, icon), label);
  return h('div', { class: 'public-shell' },
    h('header', { class: 'topbar public-topbar' },
      h('div', { class: 'topbar-title' },
        h('a', { class: 'topbar-brand', href: '#/' }, h('img', { src: 'images/mch-wordmark-dark.png', alt: 'MUN Crisis Hub — all scenarios' })),
        h('span', { class: 'breadcrumb' }, 'SCENARIO'), h('span', { class: 'topbar-separator' }, '/'), h('strong', null, sc.name)),
      h('div', { class: 'topbar-right' },
        h('a', { class: 'account', href: '#/account', title: 'Account settings' },
          h('span', { class: 'avatar', 'aria-hidden': 'true' }, u.username.slice(0, 1).toUpperCase()),
          h('span', null, h('strong', null, u.username), h('small', null, sc.canManage ? 'Scenario manager' : 'Delegate'))),
        h('button', { class: 'tiny-logout', type: 'button', title: 'Sign out', 'aria-label': 'Sign out', onclick: logout }, '⏻'))),
    h('main', { class: 'content', id: 'main' },
      h('nav', { class: 'admin-tabs public-tabs', 'aria-label': 'Scenario sections' },
        tab('map', '◎', 'Atlas map', false, base),
        tab('logistics', '◆', 'Assets', false, `${base}/assets`),
        sc.canManage ? tab('admin', '⚙︎', 'Administration', true, base) : null,
        h('span', { class: 'tab-spacer', 'aria-hidden': 'true' }),
        timelineWidget()),
      content));
}
async function loadScenario(slug, force = false) {
  if (!force && state.scenario && state.slug === slug) return state.scenario;
  const data = await api.scenario(slug);
  state.scenario = data; state.slug = slug;
  rememberScenario(slug, data.name);
  if (!state.stampIndex.has(slug)) {
    let saved = null; try { saved = sessionStorage.getItem(`ch-stamp-${slug}`); } catch { /* optional */ }
    const i = data.dates.findIndex(d => d.stamp === saved);
    if (i >= 0) state.stampIndex.set(slug, i);
  } else if (state.stampIndex.get(slug) >= data.dates.length) state.stampIndex.delete(slug);
  return data;
}

// ------------------------------------------------------------- router
let routing = 0;
// Manage URLs: #/s/<slug>/<section>[/<item>] (also the older #/s/<slug>/admin/<tab>[/<subtab>]).
function manageTarget(sub, tab, extra) {
  let section = sub === 'admin' ? tab : sub, item = sub === 'admin' ? extra : tab;
  // Equipment and Resources were separate tabs; they are sub-tabs of Assets.
  if (section === 'equipment' || section === 'troops' || section === 'resources') { item = section; section = 'assets'; }
  if (section === 'layers') section = 'settings';
  return { section: MANAGE_SECTIONS.includes(section) ? section : undefined, item };
}

async function route() {
  const ticket = ++routing;
  const parts = parse();
  // Inside the open manage workspace, moving between sections only redraws it (no reload).
  const app = state.manageApp;
  if (IS_MANAGE && app && parts[0] === 's' && parts[1] === app.slug && state.user && root.contains(document.querySelector('.shell'))) {
    const t = manageTarget(parts[2], parts[3], parts[4]);
    app.show(t.section, t.item);
    return;
  }
  teardown();
  try {
    if (state.user === null) await ensureSession();
  } catch (e) {
    clear(root).append(gatewayLayout(alertBox('error', e.message)));
    return;
  }
  if (ticket !== routing) return;
  const [first, slug, sub, tab, extra] = parts;
  if (!state.user && first !== 'login') { navigate('#/login'); return; }

  const page = h('div');
  const ctxBase = { user: state.user, navigate, sub: slug, setUser: u => { state.user = u; applyPrefs(u?.prefs); ctxBase.user = u; } };
  const leave = (manage, hash) => {
    clear(root).append(gatewayLayout(h('p', { class: 'muted-text' }, manage ? 'Opening the management site…' : 'Opening the public site…')));
    crossNavigate(manage, hash);
  };
  // Signed-in pages outside a scenario take the manage look; public scenario pages and sign-in keep the public look.
  const workspace = !!state.user && first !== 'login' && first !== 's';
  if (!(IS_MANAGE && first === 's' && slug)) await useManageStyles(workspace);
  try {
    if (first === 'login') { clear(root).append(gatewayLayout(page)); state.cleanup = await renderLogin(page, ctxBase); return; }
    if (first === 'account') { clear(root).append(gatewayLayout(page)); state.cleanup = await renderAccount(page, ctxBase); return; }
    if (IS_MANAGE) {
      // Management site: scenario administration only; everything else lives on the public site.
      if (!first) { clear(root).append(gatewayLayout(page)); state.cleanup = await renderManageHome(page, ctxBase); return; }
      if (first === 's' && slug && sub === 'logistics') { leave(false, `#/s/${encodeURIComponent(slug)}/logistics`); return; }
      if (first !== 's' || !slug) { leave(false, location.hash || '#/'); return; }
    } else {
      if (!first) { clear(root).append(gatewayLayout(page)); state.cleanup = await renderGateway(page, ctxBase); return; }
      if (first === 'manage') { clear(root).append(gatewayLayout(page)); state.cleanup = await renderScenarioManager(page, ctxBase); return; }
      if (first === 'accounts') { clear(root).append(gatewayLayout(page)); state.cleanup = await renderAccounts(page, ctxBase); return; }
      if (first === 'licenses') { clear(root).append(gatewayLayout(page)); state.cleanup = await renderLicenseKeys(page, ctxBase); return; }
      // Old administration links (#/s/<slug>/admin/<tab>) now open on the management site.
      if (first === 's' && slug && sub === 'admin') { leave(true, `#/s/${encodeURIComponent(slug)}${tab ? '/' + encodeURIComponent(tab) : ''}`); return; }
    }
    if (first === 's' && slug) {
      const sc = await loadScenario(slug, true);
      if (ticket !== routing) return;
      if (IS_MANAGE) {
        if (!sc.canManage) {
          await useManageStyles(false);
          clear(root).append(gatewayLayout(h('div', null, alertBox('error', 'You do not manage this scenario.'),
            siteLink(false, `#/s/${encodeURIComponent(slug)}`, { class: 'button' }, 'View it on the public site'))));
          return;
        }
        const t = manageTarget(sub, tab, extra);
        const app = await renderManage({ user: state.user, slug, data: sc, navigate, logout, setUser: ctxBase.setUser });
        if (ticket !== routing) { app.destroy(); return; }
        await useManageStyles(true);
        if (ticket !== routing) { app.destroy(); return; }
        state.manageApp = app;
        app.mount(root);
        app.show(t.section, t.item);
        return;
      }
      // Public Assets page (formerly Logistics): #/s/<slug>/assets[/equipment|resources]; old /logistics links still work.
      // Directives are handed in on paper and recorded by the academic team, so the public site has no
      // Directives page; old #/s/<slug>/directives links open the map.
      const key = sub === 'assets' || sub === 'logistics' ? 'logistics' : 'map';
      const subTab = key === 'logistics' ? tab : undefined;
      clear(root).append(shellLayout(key, page));
      document.title = `${{ map: 'Atlas map', logistics: 'Assets' }[key]} · ${sc.name} · MUN Crisis Hub`;
      const ctx = {
        ...ctxBase, slug, data: sc, subTab,
        tabHash: t => `#/s/${encodeURIComponent(slug)}/${t}`,
        stamp: currentStamp, onTimeline: fn => state.timelineListeners.add(fn),
        reload: async () => { await loadScenario(slug, true); route(); }
      };
      const view = { logistics: renderLogistics, map: renderMap }[key];
      state.cleanup = await view(page, ctx);
      return;
    }
    clear(root).append(gatewayLayout(alertBox('error', 'Page not found.')));
  } catch (e) {
    if (e.status === 401) { state.user = null; navigate('#/login'); return; }
    if (!page.isConnected) { await useManageStyles(false); clear(root).append(gatewayLayout(page)); }
    clear(page).append(alertBox('error', e.message || 'This page could not be loaded.'));
  }
}

window.addEventListener('hashchange', route);
redeemHandoffFromUrl().then(u => { if (u) { state.user = u; applyPrefs(u.prefs); } route(); });
