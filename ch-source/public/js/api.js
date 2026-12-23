// JSON API client. Errors carry the server's message and HTTP status.
async function request(method, url, body, { raw = false, contentType } = {}) {
  const headers = { 'X-Crisis-Hub': '1' };
  let payload;
  if (body instanceof Blob || body instanceof ArrayBuffer) { payload = body; headers['Content-Type'] = contentType || body.type || 'application/octet-stream'; }
  else if (body !== undefined) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  let response;
  try {
    response = await fetch(url, { method, headers, body: payload, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw Object.assign(new Error('The server cannot be reached. Check that start.cmd is still running.'), { status: 0 });
  }
  if (raw && response.ok) return response;
  let data = null;
  try { data = await response.json(); } catch { /* non-JSON */ }
  if (!response.ok) throw Object.assign(new Error(data?.error || `Request failed (${response.status}).`), { status: response.status, shortages: data?.shortages });
  return data;
}

const s = slug => `/api/s/${encodeURIComponent(slug)}`;
export const api = {
  session: () => request('GET', '/api/session'),
  login: (username, password) => request('POST', '/api/login', { username, password }),
  logout: () => request('POST', '/api/logout'),
  changePassword: (current, next) => request('POST', '/api/account/password', { current, next }),
  savePrefs: p => request('PUT', '/api/account/preferences', p),
  handoff: () => request('POST', '/api/handoff'),
  redeemHandoff: token => request('POST', '/api/handoff/redeem', { token }),

  users: () => request('GET', '/api/users'),
  createUser: u => request('POST', '/api/users', u),
  updateUser: (id, u) => request('PUT', `/api/users/${id}`, u),
  deleteUser: id => request('DELETE', `/api/users/${id}`),

  licenseKeys: () => request('GET', '/api/license-keys'),
  issueLicenseKeys: b => request('POST', '/api/license-keys', b),
  revokeLicenseKey: id => request('DELETE', `/api/license-keys/${id}`),

  scenarios: () => request('GET', '/api/scenarios'),
  createScenario: b => request('POST', '/api/scenarios', b),
  updateScenario: (slug, b) => request('PUT', `/api/scenarios/${encodeURIComponent(slug)}`, b),
  deleteScenario: (slug, confirm) => request('DELETE', `/api/scenarios/${encodeURIComponent(slug)}`, { confirm }),
  importScenario: (slug, name, file, licenseKey) => request('POST', `/api/scenarios/import?slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}&licenseKey=${encodeURIComponent(licenseKey)}`, file, { contentType: 'application/zip' }),
  exportScenario: slug => request('GET', `/api/scenarios/${encodeURIComponent(slug)}/export`, undefined, { raw: true }),

  scenario: slug => request('GET', s(slug)),
  admin: slug => request('GET', `${s(slug)}/admin`),
  unlock: (slug, countryId, password) => request('POST', `${s(slug)}/unlock`, { countryId, password }),
  lock: (slug, countryId) => request('POST', `${s(slug)}/lock`, { countryId }),
  logistics: (slug, countryId) => request('GET', `${s(slug)}/logistics/${countryId}`),
  saveSettings: (slug, b) => request('PUT', `${s(slug)}/settings`, b),
  saveMapSession: (slug, b) => request('PUT', s(slug) + '/map-session', b),
  paintTerritory: (slug, layer, body) => request('POST', `${s(slug)}/layers/${layer}/paint`, body),
  updateCabinet: (slug, id, action, body) => request('PUT', `${s(slug)}/cabinets/${id}/${action}`, body),
  useCabinet: (slug, id, cabinetId) => request('PUT', `${s(slug)}/countries/${id}/password`, { useCabinet: true, cabinetId }),
  setCountryPassword: (slug, id, password) => request('PUT', `${s(slug)}/countries/${id}/password`, { password }),
  save: (slug, collection, record) => request('PUT', `${s(slug)}/records/${collection}`, record),
  remove: (slug, collection, key) => request('DELETE', `${s(slug)}/records/${collection}`, key),
  revision: slug => request('GET', `${s(slug)}/revision`),
  saveSession: (slug, b) => request('PUT', `${s(slug)}/session`, b),
  recordDirective: (slug, b) => request('POST', `${s(slug)}/directives`, b),
  updateDirective: (slug, id, b) => request('PUT', `${s(slug)}/directives/${id}`, b),
  deleteDirective: (slug, id) => request('DELETE', `${s(slug)}/directives/${id}`),
  rule: (slug, id, action, note) => request('POST', `${s(slug)}/directives/${id}/ruling`, { action, note }),
  awardEffect: (slug, b) => request('POST', `${s(slug)}/effects/award`, b),
  applyDraft: (slug, id, kind = 'Global') => request('POST', `${s(slug)}/effects/${id}/apply`, { kind }),
  uploadLayer: (slug, year, type, file) => request('POST', `${s(slug)}/layers?year=${year}&type=${encodeURIComponent(type)}`, file),
  uploadSource: (slug, file) => request('POST', `${s(slug)}/sources?name=${encodeURIComponent(file.name)}`, file, { contentType: 'application/octet-stream' }),
  sourceUrl: (slug, fileName, download = false) => `${s(slug)}/sources/${encodeURIComponent(fileName)}${download ? '?download=1' : ''}`,
  uploadUrl: (slug, fileName) =>`${s(slug)}/uploads/${encodeURIComponent(fileName)}`
};
