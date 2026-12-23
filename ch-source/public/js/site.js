// Two sites, one code base: the public site (localhost / example.org) and the management
// site (manage.localhost / manage.example.org). The mode comes from the host name.
import { h } from './dom.js';
import { api } from './api.js';

export const IS_MANAGE = location.hostname.toLowerCase().startsWith('manage.');

// Origin of the public (manage=false) or management (manage=true) site, keeping scheme and port.
export function siteOrigin(manage) {
  let base = location.hostname.toLowerCase();
  if (IS_MANAGE) base = base.slice('manage.'.length);
  // Loopback IPs cannot carry a "manage." prefix; *.localhost resolves to loopback in browsers.
  if (base === '127.0.0.1' || base === '[::1]' || base === '::1') base = 'localhost';
  const port = location.port ? `:${location.port}` : '';
  return `${location.protocol}//${manage ? 'manage.' + base : base}${port}`;
}

// Move to the other site, carrying the sign-in with a one-time token.
export async function crossNavigate(manage, hash) {
  let query = '';
  try { query = `?handoff=${encodeURIComponent((await api.handoff()).token)}`; }
  catch { /* not signed in: the other site shows its sign-in page */ }
  location.assign(`${siteOrigin(manage)}/${query}${hash}`);
}

// Link to a page on either site. Same-site links are plain hash links.
export function siteLink(manage, hash, attrs, ...children) {
  if (manage === IS_MANAGE) return h('a', { ...attrs, href: hash }, ...children);
  const own = attrs?.onclick;
  return h('a', { ...attrs, href: `${siteOrigin(manage)}/${hash}`, onclick: e => {
    own?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    crossNavigate(manage, hash);
  } }, ...children);
}

// Called once at start-up: exchange a hand-off token from the other site for a session here.
export async function redeemHandoffFromUrl() {
  const params = new URLSearchParams(location.search);
  const token = params.get('handoff');
  if (!token) return null;
  history.replaceState(null, '', location.pathname + location.hash);
  try { return (await api.redeemHandoff(token)).user; } catch { return null; }
}
