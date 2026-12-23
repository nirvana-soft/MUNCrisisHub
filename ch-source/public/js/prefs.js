// Interface preferences. They are saved on the signed-in account (server), so they follow the user to both
// hosts and every device; this module applies them to the page as data attributes on <html> (css/prefs.css).
export const PREF_DEFAULTS = {
  scale: '100', density: 'comfortable', sidebar: 'collapsed', sidebarSize: 'regular', motion: 'full', home: 'board', directiveOpen: 'preview'
};

let current = { ...PREF_DEFAULTS };
export const prefs = () => current;

export function applyPrefs(p) {
  current = { ...PREF_DEFAULTS, ...(p || {}) };
  const root = document.documentElement;
  root.dataset.uiScale = current.scale;
  root.style.setProperty('--ui-zoom', String(Number(current.scale) / 100));
  root.dataset.density = current.density;
  root.dataset.sidebarSize = current.sidebarSize;
  root.dataset.motion = current.motion;
  return current;
}
