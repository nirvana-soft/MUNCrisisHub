// MUN Crisis Hub â€” zero-dependency Node server: static front-end + JSON API.
// Authorization is enforced here; the browser UI only mirrors it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as store from './store.mjs';
import { equipmentRow, resourceRow } from '../public/js/calc.js';
import { assetAvailable, countryAssetEffects } from '../public/js/assets.js';
import { allocatedDivision, divisionAllocation, planDivisions } from '../public/js/division-assets.js';
import { natoRoles } from '../public/js/nato-symbols.js';
import { hashPassword, verifyPassword, readSession, createSession, destroySession, dropUserSessions, createHandoff, redeemHandoff } from './auth.mjs';
import { createZip, readZip } from './zip.mjs';
import { boundaryHierarchy, currentBoundaryRecords } from '../public/js/boundary-hierarchy.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const middleEastBase = 'import-a2f790976385-2ac3f00dd44941f6a8284e874249f19c.png';
const middleEastBoundaries = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'maps/middle-east-boundaries.json'), 'utf8'));
const middleEastRegions = middleEastBoundaries.regions;
const boundarySets = (layers, sc) => Object.fromEntries(layers.filter(l => l.type === 'Base').flatMap(l => {
  const custom = sc?.administrativeBoundaries?.[l.fileName];
  if (custom) return [[l.fileName, custom]];
  const political = sc?.politicalMaps?.[l.fileName]?.map(r => ({
    ...r, kind: 'state', country: sc.countries.find(c => c.id === r.countryId)?.name || r.name
  }));
  if (l.fileName !== middleEastBase) return political ? [[l.fileName, political]] : [];
  if (!political) return [[l.fileName, middleEastRegions.concat(middleEastBoundaries.supplementalRegions || [])]];
  // Preserve all legacy region indexes, including the appended historical country outlines.
  const regions = middleEastRegions.map(r => r.kind === 'state' && r.name === r.country
    ? political.find(p => p.name === r.name) || r : r);
  return [[l.fileName, regions.concat(political.filter(p => !regions.some(r => r.kind === 'state' && r.name === p.name)), middleEastBoundaries.supplementalRegions || [])]];
}));
const middleEastLand = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'maps/middle-east-land.json'), 'utf8'));
const landMasks = (layers, sc) => Object.fromEntries(layers.filter(l => l.type === 'Base').flatMap(l => {
  const mask = sc?.mapLandMasks?.[l.fileName] || (l.fileName === middleEastBase ? middleEastLand : null);
  return mask ? [[l.fileName, mask]] : [];
}));
const PORT = Number(process.env.PORT) || 5180;
const MAX_JSON = 1024 * 1024;
const MAX_UPLOAD = 40 * 1024 * 1024;
const MAX_ARCHIVE = 200 * 1024 * 1024;
// Set when the server runs behind a reverse proxy (LHM public hosting sets it in lhm-public.json):
// the client IP and scheme then come from X-Forwarded-For / X-Forwarded-Proto.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const clientIp = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
const isHttps = req => TRUST_PROXY ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' : !!req.socket.encrypted;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new HttpError(status, message); };

// ---------------------------------------------------------------- helpers
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' };
const IMAGE_TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };

function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return '.jpg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  if (buf.toString('ascii', 0, 3) === 'GIF') return '.gif';
  return null;
}

// Directive sources: images and documents attached to a directive. The extension decides how the file is
// served; the content must match it (images by signature, Office files as ZIP or OLE containers, PDF by header).
const MAX_SOURCE = 25 * 1024 * 1024;
const MAX_SOURCES = 20;
const SOURCE_RE = /^src_[0-9a-f]{16}\.[a-z0-9]{2,5}$/;
const SOURCE_TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.odt': 'application/vnd.oasis.opendocument.text', '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.odp': 'application/vnd.oasis.opendocument.presentation',
  '.doc': 'application/msword', '.xls': 'application/vnd.ms-excel', '.ppt': 'application/vnd.ms-powerpoint', '.rtf': 'application/rtf'
};
function sourceMatches(ext, buf) {
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) { const s = sniffImage(buf); return s === ext || (s === '.jpg' && ext === '.jpeg'); }
  if (ext === '.pdf') return buf.toString('ascii', 0, 5) === '%PDF-';
  if (['.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp'].includes(ext)) return buf[0] === 0x50 && buf[1] === 0x4b;
  if (['.doc', '.xls', '.ppt'].includes(ext)) return buf.toString('hex', 0, 8) === 'd0cf11e0a1b11ae1';
  if (ext === '.rtf') return buf.toString('ascii', 0, 5) === '{\\rtf';
  return !buf.includes(0); // .txt, .csv: plain text
}
// Inline for what a browser shows safely; everything else downloads.
const SOURCE_INLINE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf', '.txt']);

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
}
function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Request body is too large.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJsonBody(req) {
  const buf = await readBody(req, MAX_JSON);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { fail(400, 'Malformed JSON body.'); }
}

// ---------------------------------------------------------------- validation
const str = (v, label, max = 120, { required = true } = {}) => {
  const s = typeof v === 'string' ? v.trim() : v === undefined || v === null ? '' : String(v).trim();
  if (required && !s) fail(400, `${label} is required.`);
  if (s.length > max) fail(400, `${label} must be ${max} characters or fewer.`);
  return s;
};
const finite = (v, label) => { const n = Number(v); if (v === '' || v === null || v === undefined || !Number.isFinite(n)) fail(400, `${label} must be a number.`); return n; };
const int = (v, label, min = -100000, max = 100000) => { const n = finite(v, label); if (!Number.isInteger(n) || n < min || n > max) fail(400, `${label} must be a whole number.`); return n; };
const optInt = (v, label) => (v === '' || v === null || v === undefined ? null : int(v, label));
const STAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const stamp = (v, label) => {
  const s = str(v, label, 16);
  const m = STAMP_RE.exec(s);
  if (!m || Number.isNaN(Date.parse(s + ':00Z')) || Number(m[2]) > 12 || Number(m[3]) > 31) fail(400, `${label} must be a date and time (YYYY-MM-DDTHH:MM).`);
  return s;
};
const stampYear = s => Number(s.slice(0, 4));
const sameName = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const LAYER_TYPES = ['Base', 'Topography', 'Logistics'];
export const MARKER_ICONS = ['Event', 'Division', 'Fleet', 'Air', 'Battle', 'City', 'Treaty', 'Note', 'Weapon', 'Troops', 'Siege', 'Protest', 'Blockade', 'UN', 'Crisis'];
export const DIRECTIVE_TYPES = ['Personal', 'Joint', 'Committee', 'War', 'Covert', 'Economic', 'Industrial', 'Diplomatic', 'Press release', 'Other'];
// Types used by directives recorded before the list above; they are read as their new names.
const LEGACY_DIRECTIVE_TYPES = { Military: 'War', Intelligence: 'Covert' };
// Goals are a numbered list: depth 0 is 1. 2. 3., depth 1 is a) b), depth 2 is i. ii.
const MAX_GOAL_DEPTH = 2;
const MAX_GOALS = 40;
const MAX_AUTHORS = 12;
// Directive status: submitted â†’ review â†’ approved (no effect yet) â†’ applied, or rejected.
const DIRECTIVE_STATUSES = ['submitted', 'review', 'approved', 'applied', 'rejected'];

// ---------------------------------------------------------------- permissions
const accounts = () => store.getAccounts();

// A new server starts with an empty data folder. If there are no accounts yet and
// CH_ADMIN_PASSWORD is set, create the first site administrator from it.
if (!accounts().users.length && process.env.CH_ADMIN_PASSWORD) {
  const username = (process.env.CH_ADMIN_USERNAME || 'admin').trim();
  if (process.env.CH_ADMIN_PASSWORD.length < 8) console.error('CH_ADMIN_PASSWORD must be at least 8 characters; no administrator was created.');
  else if (!/^[A-Za-z0-9._-]{1,40}$/.test(username)) console.error('CH_ADMIN_USERNAME may contain letters, digits, dot, dash and underscore; no administrator was created.');
  else {
    accounts().users.push({ id: accounts().nextUserId++, username, role: 'SiteAdmin', password: hashPassword(process.env.CH_ADMIN_PASSWORD) });
    store.saveAccounts();
    console.log(`Created the first site administrator "${username}" from CH_ADMIN_PASSWORD.`);
  }
}
const userById = id => accounts().users.find(u => u.id === id);
function currentUser(req) {
  const s = readSession(req);
  const u = s && userById(s.userId);
  return u ? { session: s, user: u } : { session: null, user: null };
}
const isSiteAdmin = u => u?.role === 'SiteAdmin';
const entryOf = slug => store.getCatalog().scenarios.find(s => s.slug === slug);
function canView(u, entry) {
  if (!u || !entry) return false;
  return isSiteAdmin(u) || entry.creatorUserId === u.id || entry.managerUserIds.includes(u.id) || entry.visitorUserIds.includes(u.id);
}
const canManage = (u, entry) => !!u && !!entry && (isSiteAdmin(u) || entry.creatorUserId === u.id || entry.managerUserIds.includes(u.id));
const credentialOf = name => accounts().countryCredentials.find(c => sameName(c.name, name));

const cabinetCredential = (slug, id) => accounts().cabinetCredentials?.find(x => x.slug === slug && x.id === id);
const accessCredential = (slug, c) => c.useCabinet
  ? cabinetCredential(slug, c.cabinetId) : credentialOf(c.name);
const accessVersion = (slug, c, cred) => c.useCabinet
  ? [slug, c.cabinetId, c.accessId, cred.revision].join(':') : cred.revision;

function unlockedIds(session, sc, slug) {
  const ids = new Set();
  if (!session) return ids;
  for (const c of sc.countries) {
    const cred = accessCredential(slug, c);
    if (cred?.password && session.unlocked.get(c.name.toLocaleLowerCase()) === accessVersion(slug, c, cred)) ids.add(c.id);
  }
  return ids;
}
const publicUser = u => ({ id: u.id, username: u.username, role: u.role, hasPassword: !!u.password });
// Interface preferences, saved per account so they follow the user across both hosts and devices.
// Only known keys with allowed values are kept; anything else falls back to the default.
const PREFS = {
  scale: ['100', '80', '90', '110'],
  density: ['comfortable', 'compact'],
  sidebar: ['collapsed', 'expanded'],
  sidebarSize: ['regular', 'small'],
  motion: ['full', 'reduce'],
  home: ['board', 'inbox', 'directives', 'session'],
  directiveOpen: ['preview', 'edit']
};
const cleanPrefs = (p = {}) => Object.fromEntries(Object.entries(PREFS).map(([k, allowed]) => [k, allowed.includes(String(p?.[k])) ? String(p[k]) : allowed[0]]));
// The signed-in user's own view: the public fields plus their preferences.
const selfUser = u => ({ ...publicUser(u), prefs: cleanPrefs(u.prefs) });

// ---------------------------------------------------------------- scenario views
function scenarioSummary(entry, u) {
  return { slug: entry.slug, name: entry.name, description: entry.description, createdUtc: entry.createdUtc,
    isDefault: store.getCatalog().defaultSlug === entry.slug, canManage: canManage(u, entry), canAdmin: isSiteAdmin(u) || entry.creatorUserId === u?.id,
    access: entry.creatorUserId === u?.id ? 'Owner' : entry.managerUserIds.includes(u?.id) ? 'Scenario manager' : entry.visitorUserIds.includes(u?.id) ? 'Delegate' : isSiteAdmin(u) ? 'Site administrator' : 'Delegate' };
}
function viewerData(sc, entry, user, session) {
  const manage = canManage(user, entry);
  const unlocked = unlockedIds(session, sc, entry.slug);
  const years = manage ? sc.years : sc.years.filter(y => y.isPublic);
  const yearSet = new Set(years.map(y => y.year));
  const dates = (manage ? sc.dates : sc.dates.filter(d => d.isPublic)).filter(d => yearSet.has(d.year)).sort((a, b) => a.stamp.localeCompare(b.stamp));
  const markers = sc.markers.filter(m => manage || (m.isPublic && (!m.countryRestricted || m.countryIds.some(id => unlocked.has(id)))))
    .map(m => manage ? m : { ...m, countryIds: m.countryIds.filter(id => unlocked.has(id)) });
  return {
    revision: sc.revision, slug: entry.slug, name: entry.name, canManage: manage,
    settings: sc.settings, years, dates, markers,
    countries: sc.countries.map(c => ({ id: c.id, name: c.name, hasPassword: !!accessCredential(entry.slug, c)?.password, unlocked: unlocked.has(c.id) })),
    mapLayers: sc.mapLayers.filter(l => yearSet.has(l.year)),
    mapCountryAliases: sc.mapCountryAliases || {},
    boundarySets: boundarySets(sc.mapLayers.filter(l => yearSet.has(l.year)), sc),
    politicalMaps: Object.fromEntries(sc.mapLayers.filter(l => l.type === 'Base' && yearSet.has(l.year) && sc.politicalMaps?.[l.fileName]).map(l => [l.fileName, sc.politicalMaps[l.fileName]])),
    territoryRegions: Object.fromEntries(sc.mapLayers.filter(l => l.type === 'Territory' && yearSet.has(l.year) && sc.territoryRegions?.[l.fileName]).map(l => [l.fileName, sc.territoryRegions[l.fileName]])),
    landMasks: landMasks(sc.mapLayers.filter(l => yearSet.has(l.year)), sc),
    categories: sc.categories, equipment: sc.equipment.filter(a => manage || a.countryId == null || unlocked.has(a.countryId)),
    resourceTypes: sc.resourceTypes.filter(a => manage || a.countryId == null || unlocked.has(a.countryId)),
    session: { year: sc.session.year, date: sc.session.date, sessionNo: sc.session.sessionNo }
  };
}
function countryLogistics(sc, countryId) {
  const own = list => list.filter(r => r.countryId === countryId);
  return {
    countryId, plans: own(sc.plans), individualEffects: own(sc.individualEffects), stockOverrides: own(sc.stockOverrides),
    resourcePlans: own(sc.resourcePlans), resourceOverrides: own(sc.resourceOverrides),
    // Draft effects are not applied yet, so delegates never see them and projections ignore them.
    // Directives are private to the academic team: delegates never learn which directive an effect was awarded for,
    // only whether it came from one (the Assets page groups directive effects apart).
    globalEffects: countryAssetEffects(sc, countryId, 'globalEffects').filter(e => !e.isDraft).map(({ directiveId, ...e }) => ({ ...e, fromDirective: directiveId != null })),
    linkedEffects: countryAssetEffects(sc, countryId, 'linkedEffects').filter(e => !e.isDraft).map(({ directiveId, ...e }) => ({ ...e, fromDirective: directiveId != null }))
  };
}

// ---------------------------------------------------------------- record collections
const refCheck = (sc, collection, id, label) => {
  if (!sc[collection].some(r => r.id === id)) fail(400, `${label} does not exist.`);
  return id;
};
const scopedAsset = (sc, collection, id, countryId) => {
  refCheck(sc, collection, id, 'Asset');
  if (!assetAvailable(sc[collection].find(a => a.id === id), Number(countryId))) fail(400, 'This asset belongs to another country.');
  return id;
};
const assetOwner = (sc, b, collection) => {
  const previous = sc[collection].find(a => a.id === Number(b.id));
  const countryId = b.countryId === undefined ? previous?.countryId ?? null : b.countryId ? refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country') : null;
  if (previous && (previous.countryId ?? null) !== countryId) fail(400, 'Asset ownership is fixed when the asset is created.');
  return countryId;
};
const refList = (sc, collection, v, label) => {
  if (!Array.isArray(v)) return [];
  const ids = [...new Set(v.map(x => int(x, label, 1, 1e9)))];
  ids.forEach(id => refCheck(sc, collection, id, label));
  return ids;
};
const ensureYear = (sc, year) => {
  if (!sc.years.some(y => y.year === year)) { sc.years.push({ year, isPublic: true }); sc.years.sort((a, b) => a.year - b.year); }
};
const mode = v => (v === 'Flat' ? 'Flat' : v === 'Percent' ? 'Percent' : fail(400, 'Effect mode must be Percent or Flat.'));
const stage = v => { const n = int(v, 'Stage', 1, 2); return n; };

// Linked effects: an asset is adjusted by sources, each worth factor Ã— another asset's stock or
// deviance in the same year, applied at its own stage (1, 2, or 3 = stockpile) and mode. The dependency graph
// (source asset -> target asset) must stay acyclic so every year can be projected.
const DOMAIN_COLLECTION = { Equipment: 'equipment', Resource: 'resourceTypes' };
const domainOf = v => (v === 'Resource' ? 'Resource' : v === 'Equipment' ? 'Equipment' : fail(400, 'Asset type must be Equipment or Resource.'));
const measure = (v, label) => (v === 'Stock' || v === 'Deviance' ? v : fail(400, `${label} must be Stock or Deviance.`));
const assetKey = (domain, id) => `${domain}:${id}`;
function assertAcyclic(effects) {
  const edges = new Map();
  for (const e of effects) for (const s of e.sources) {
    const from = assetKey(s.domain, s.id);
    if (!edges.has(from)) edges.set(from, new Set());
    edges.get(from).add(assetKey(e.targetDomain, e.targetId));
  }
  const state = new Map(); // 1 = visiting, 2 = done
  const visit = node => {
    if (state.get(node) === 2) return;
    if (state.get(node) === 1) fail(400, 'These sources would create a circular dependency between linked effects.');
    state.set(node, 1);
    for (const next of edges.get(node) || []) visit(next);
    state.set(node, 2);
  };
  for (const node of edges.keys()) visit(node);
}

function forceIdentity(sc, b, collection) {
  const countryId = refCheck(sc, 'countries', Number(b.countryId), 'Country');
  const old = sc[collection].find(r => r.id === Number(b.id));
  if (old && old.countryId !== countryId) fail(400, 'Country cannot change.');
  return { countryId, name: str(b.name, 'Name', 100) };
}
const COLLECTIONS = {
  divisionTypes: { id: true, build: (sc,b) => {
    const identity = forceIdentity(sc,b,'divisionTypes');
    const symbol = b.symbol ?? sc.divisionTypes.find(r => r.id === Number(b.id))?.symbol ?? 'General';
    if (!Object.hasOwn(natoRoles,symbol)) fail(400,'Choose a NATO unit symbol.');
    if (!Array.isArray(b.requirements) || !b.requirements.length) fail(400,'Enter an asset requirement.');
    const requirements = b.requirements.map(r => ({
      domain: r.domain === 'Resource' ? 'Resource' : 'Equipment',
      assetId: scopedAsset(sc,r.domain === 'Resource' ? 'resourceTypes' : 'equipment',Number(r.assetId),identity.countryId),
      quantity: int(r.quantity,'Quantity',1,1e9)
    }));
    if (new Set(requirements.map(r => r.domain+':'+r.assetId)).size !== requirements.length) fail(400,'Duplicate asset.');
    return { ...identity, symbol, requirements };
  } },
  deployments: { id: true, build: (sc,b) => {
    const identity = forceIdentity(sc,b,'deployments');
    if (!['Division','Fortress','Mine'].includes(b.kind)) fail(400,'Unknown element.');
    const own = (collection,id) => sc[collection].find(r => r.id === Number(id) && r.countryId === identity.countryId)?.id || fail(400,'Choose an entry for this country.');
    const pct = v => { const n = finite(v,'Percentage'); if(n<0 || n>100) fail(400,'Percentage must be between 0 and 100.'); return n; };
    if ((b.x == null) !== (b.y == null)) fail(400,'Incomplete position.');
    const built = { ...identity, kind:b.kind, x:b.x == null ? null : pct(b.x), y:b.y == null ? null : pct(b.y),
      typeId:b.kind === 'Division' ? own('divisionTypes',b.typeId) : null,
      strength:b.kind === 'Division' ? pct(b.strength) : null, allocations:null };
    const old = sc.deployments.find(r => r.id === Number(b.id));
    if (old?.allocations && old.typeId === built.typeId && old.strength === built.strength && built.kind === 'Division') {
      return allocatedDivision(built,sc.divisionTypes.find(t=>t.id===built.typeId),old.allocations);
    }
    return built;
  } },
  cabinets: { id: true, unique: 'name', build: (sc, b) => {
    const name = str(b.name, 'Cabinet name', 60);
    if (sameName(name, 'General')) fail(400, 'General is reserved for unassigned countries.');
    return { name };
  } },
  countries: { id: true, unique: 'name', build: (sc, b) => ({
    name: str(b.name, 'Country name', 60),
    ...(!b.id && b.cabinetId ? { cabinetId: refCheck(sc, 'cabinets', int(b.cabinetId, 'Cabinet', 1, 1e9), 'Cabinet') } : {})
  }) },
  allocations: { id: true, unique: 'name', build: (sc, b) => ({ name: str(b.name, 'Allocation name', 80),
    countryId: refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country') }) },
  categories: { id: true, unique: 'name', build: (sc, b) => ({ name: str(b.name, 'Category name', 60), showTotal: !!b.showTotal }) },
  equipment: { id: true, unique: 'name', build: (sc, b) => {
    const categoryId = Number(b.categoryId) || 0;
    if (categoryId) refCheck(sc, 'categories', categoryId, 'Category');
    const assetType = b.assetType ?? sc.equipment.find(a => a.id === Number(b.id))?.assetType ?? 'Equipment';
    if (!['Equipment', 'Troops'].includes(assetType)) fail(400, 'Choose Equipment or Troops.');
    const group = assetType === 'Troops' ? (b.group === 'Deployed' ? 'Deployed' : 'Garrison') : str(b.group, 'Group', 60, { required: false }) || 'General';
    return { name: str(b.name, 'Asset name', 80), assetType, group, unit: str(b.unit, 'Unit', 30, { required: false }) || 'units', categoryId, countryId: assetOwner(sc, b, 'equipment') };
  } },
  resourceTypes: { id: true, unique: 'name', build: (sc, b) => ({ name: str(b.name, 'Resource name', 60), unit: str(b.unit, 'Unit', 30, { required: false }) || 'units', countryId: assetOwner(sc, b, 'resourceTypes'),
    incomeLabel: str(b.incomeLabel, 'Income label', 80, { required: false }) || 'Annual income', usageLabel: str(b.usageLabel, 'Usage label', 80, { required: false }) || 'Annual usage' }) },
  individualEffects: { id: true, build: (sc, b) => ({
    countryId: refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country'),
    equipmentId: scopedAsset(sc, 'equipment', int(b.equipmentId, 'Equipment', 1, 1e9), b.countryId),
    name: str(b.name, 'Effect name', 80), stage: stage(b.stage), kind: mode(b.kind), value: finite(b.value, 'Value'),
    fromYear: optInt(b.fromYear, 'From year'), toYear: optInt(b.toYear, 'To year') }) },
  globalEffects: { id: true, build: (sc, b) => {
    const targetDomain = b.targetDomain === 'Resource' ? 'Resource' : 'Equipment';
    return { name: str(b.name, 'Effect name', 80), stage: stage(b.stage), valueMode: mode(b.valueMode), value: finite(b.value, 'Value'),
      fromYear: optInt(b.fromYear, 'From year'), toYear: optInt(b.toYear, 'To year'), description: str(b.description, 'Description', 2000, { required: false }),
      targetDomain, targetKind: targetDomain,
      equipmentIds: targetDomain === 'Equipment' ? refList(sc, 'equipment', b.equipmentIds, 'Equipment') : [],
      resourceIds: targetDomain === 'Resource' ? refList(sc, 'resourceTypes', b.resourceIds, 'Resource') : [],
      countryIds: refList(sc, 'countries', b.countryIds, 'Country'), sources: Array.isArray(b.sources) ? b.sources : [],
      // Effects awarded for a directive keep a link to it; drafts are saved but not applied.
      directiveId: b.directiveId ? refCheck(sc, 'directives', int(b.directiveId, 'Directive', 1, 1e9), 'Directive') : null,
      isDraft: !!b.isDraft };
  } },
  linkedEffects: { id: true, build: (sc, b) => {
    const targetDomain = domainOf(b.targetDomain);
    const targetId = refCheck(sc, DOMAIN_COLLECTION[targetDomain], int(b.targetId, 'Target asset', 1, 1e9), 'Target asset');
    if (!Array.isArray(b.sources) || !b.sources.length) fail(400, 'Add at least one source.');
    if (b.sources.length > 30) fail(400, 'A linked effect can have at most 30 sources.');
    const sources = b.sources.map(x => {
      const domain = domainOf(x?.domain);
      const id = refCheck(sc, DOMAIN_COLLECTION[domain], int(x.id, 'Source asset', 1, 1e9), 'Source asset');
      const m = measure(x.measure, 'Source value');
      if (domain === targetDomain && id === targetId) fail(400, 'An asset cannot be a source of its own linked effect.');
      return { domain, id, measure: m, stage: int(x.stage ?? 1, 'Source stage', 1, 3), mode: mode(x.mode ?? 'Flat'), factor: finite(x.factor, 'Source factor') };
    });
    const record = { name: str(b.name, 'Effect name', 80), description: str(b.description, 'Description', 2000, { required: false }),
      targetDomain, targetId, sources, fromYear: optInt(b.fromYear, 'From year'), toYear: optInt(b.toYear, 'To year'), countryIds: refList(sc, 'countries', b.countryIds, 'Country'),
      // Like global effects, a linked effect recorded with a directive keeps a link to it and stays a draft until applied.
      directiveId: b.directiveId ? refCheck(sc, 'directives', int(b.directiveId, 'Directive', 1, 1e9), 'Directive') : null,
      isDraft: !!b.isDraft };
    const selfId = Number(b.id) || null;
    assertAcyclic([...sc.linkedEffects.filter(e => e.id !== selfId), record]);
    return record;
  } },
  markers: { id: true, build: (sc, b) => {
    const s = stamp(b.stamp, 'Marker date');
    const e = b.endStamp ? stamp(b.endStamp, 'End date') : null;
    if (e && e < s) fail(400, 'End date must not be before the start date.');
    const icon = MARKER_ICONS.includes(b.icon) ? b.icon : 'Event';
    const pct = (v, l) => { const n = finite(v, l); if (n < 0 || n > 100) fail(400, `${l} must be between 0 and 100.`); return Math.round(n * 100) / 100; };
    const countryIds = refList(sc, 'countries', b.countryIds, 'Country');
    const countryRestricted = !!b.countryRestricted;
    if (countryRestricted && !countryIds.length) fail(400, 'Choose at least one country for a country-restricted marker.');
    const faction = b.faction === 'un' ? 'un' : b.faction ? refCheck(sc, 'countries', int(b.faction, 'Faction', 1, 1e9), 'Faction') : null;
    return { stamp: s, endStamp: e, icon, faction, title: str(b.title, 'Title', 120), description: str(b.description, 'Description', 4000, { required: false }),
      x: pct(b.x, 'X position'), y: pct(b.y, 'Y position'), isPublic: !!b.isPublic, countryRestricted, countryIds: countryRestricted ? countryIds : [] };
  } },
  mapLayers: { id: true, updateOnly: true, build: (sc, b) => ({ offsetX: finite(b.offsetX, 'Offset X'), offsetY: finite(b.offsetY, 'Offset Y'),
    scale: Math.min(10, Math.max(0.05, finite(b.scale, 'Scale'))), opacity: Math.min(1, Math.max(0, finite(b.opacity, 'Opacity'))) }) },
  years: { key: ['year'], build: (sc, b) => ({ year: int(b.year, 'Year', 1, 9999), isPublic: !!b.isPublic }) },
  dates: { key: ['stamp'], build: (sc, b) => { const s = stamp(b.stamp, 'Date'); ensureYear(sc, stampYear(s)); return { stamp: s, year: stampYear(s), isPublic: !!b.isPublic }; } },
  plans: { key: ['countryId', 'equipmentId'], build: (sc, b) => ({
    countryId: refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country'),
    equipmentId: scopedAsset(sc, 'equipment', int(b.equipmentId, 'Equipment', 1, 1e9), b.countryId),
    startYear: int(b.startYear, 'Start year', 1, 9999), startingStock: finite(b.startingStock, 'Starting stock'), annualRaw: finite(b.annualRaw, 'Annual production') }) },
  resourcePlans: { key: ['countryId', 'resourceId'], build: (sc, b) => ({
    countryId: refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country'),
    resourceId: scopedAsset(sc, 'resourceTypes', int(b.resourceId, 'Resource', 1, 1e9), b.countryId),
    startYear: int(b.startYear, 'Start year', 1, 9999), startingStock: finite(b.startingStock, 'Starting stock'),
    annualIncome: finite(b.annualIncome, 'Annual income'), annualUsage: finite(b.annualUsage, 'Annual usage') }) },
  stockOverrides: { key: ['countryId', 'equipmentId', 'year'], build: (sc, b) => ({
    countryId: refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country'),
    equipmentId: scopedAsset(sc, 'equipment', int(b.equipmentId, 'Equipment', 1, 1e9), b.countryId),
    year: int(b.year, 'Year', 1, 9999), amount: finite(b.amount, 'Amount') }) },
  resourceOverrides: { key: ['countryId', 'resourceId', 'year'], build: (sc, b) => ({
    countryId: refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country'),
    resourceId: scopedAsset(sc, 'resourceTypes', int(b.resourceId, 'Resource', 1, 1e9), b.countryId),
    year: int(b.year, 'Year', 1, 9999), amount: finite(b.amount, 'Amount') }) }
};

// Name-based map sources keep their original country identity after a rename or deletion.
function rememberMapCountry(sc, country) {
  const key = country.name.toLocaleLowerCase();
  sc.mapCountryAliases ||= {};
  if (!Object.hasOwn(sc.mapCountryAliases, key)) sc.mapCountryAliases = { ...sc.mapCountryAliases, [key]: country.id };
}

function committedAssets(divisions, types, countryId) {
  const totals = new Map();
  for (const division of divisions) {
    if (division.countryId !== countryId || division.kind !== 'Division') continue;
    const type = types.find(t => t.id === division.typeId);
    for (const {assetId, quantity, domain} of divisionAllocation(division,type)) {
      const key = (domain || 'Equipment')+':'+assetId;
      totals.set(key, (totals.get(key) || 0) + quantity);
    }
  }
  return totals;
}

function validateCommitments(sc, collection, draft, id) {
  const revised = [...sc[collection].filter(r => r.id !== id), {...draft,id}];
  const before = committedAssets(sc.deployments, sc.divisionTypes, draft.countryId);
  const after = committedAssets(collection === 'deployments' ? revised : sc.deployments,
    collection === 'divisionTypes' ? revised : sc.divisionTypes, draft.countryId);
  const year = sc.session.year ?? sc.years.at(-1)?.year;
  const logistics = countryLogistics(sc,draft.countryId);
  for (const [key, amount] of after) {
    if (amount <= (before.get(key) || 0)) continue;
    const [domain, rawId] = key.split(':');
    const assetId = Number(rawId), resource = domain === 'Resource';
    const stock = year ? (resource ? resourceRow : equipmentRow)(logistics,assetId,year)?.stock || 0 : 0;
    if (amount > stock) fail(409,sc[resource ? 'resourceTypes' : 'equipment'].find(a=>a.id===assetId).name+' requires '+amount+' across deployed divisions. Available stock: '+stock+'.');
  }
}

function sameDivisionPosition(a, b) {
  return a.kind === 'Division' && b.kind === 'Division' && a.x != null &&
    a.countryId === b.countryId && a.x === b.x && a.y === b.y;
}

function createDivisionBatch(sc,body) {
  if (body.id || body.kind !== 'Division') fail(400,'Only new divisions can be added in a batch.');
  const count = int(body.count,'Division count',1,body.x == null ? 500 : 5);
  if (body.shortageMode != null && !['even','sequential'].includes(body.shortageMode)) fail(400,'Choose an equipment distribution.');
  const base = COLLECTIONS.deployments.build(sc,body);
  if (base.x != null && sc.deployments.filter(r=>sameDivisionPosition(r,base)).length + count > 5) {
    fail(409,'A map element can hold at most five divisions.');
  }
  const type = sc.divisionTypes.find(t=>t.id===base.typeId);
  const committed = committedAssets(sc.deployments,sc.divisionTypes,base.countryId);
  const logistics = countryLogistics(sc,base.countryId);
  const year = sc.session.year ?? sc.years.at(-1)?.year;
  const available = new Map(type.requirements.map(r=>{
    const key = assetKey(r.domain || 'Equipment',r.assetId);
    const row = r.domain === 'Resource' ? resourceRow : equipmentRow;
    const stock = year ? row(logistics,r.assetId,year)?.stock || 0 : 0;
    return [key,Math.max(0,Math.floor(stock-(committed.get(key) || 0)))];
  }));
  const plan = planDivisions(type,base.strength,count,available,body.shortageMode);
  if (plan.shortages.length && !body.shortageMode) return {shortages:plan.shortages};
  const nextIds = {...sc.nextIds};
  const records = Array.from({length:count},(_,i)=>{
    const name = str(count===1 ? base.name : base.name+' '+(i+1),'Name',100);
    const record = {...base,id:nextIds.deployments++,name};
    return plan.allocations ? allocatedDivision(record,type,plan.allocations[i]) : record;
  });
  return {records,draft:{...sc,nextIds,deployments:[...sc.deployments,...records]}};
}

function upsertRecord(sc, name, body) {
  const def = COLLECTIONS[name] || fail(404, 'Unknown collection.');
  const list = sc[name];
  const built = def.build(sc, body);
  if (def.id) {
    const id = body.id === undefined || body.id === null || body.id === '' ? null : int(body.id, 'Id', 1, 1e9);
    const existing = id ? list.find(r => r.id === id) : null;
    if (id && !existing) fail(404, 'That record no longer exists. Reload and try again.');
    if (name === 'deployments' && built.kind === 'Division' && built.x != null &&
        (!existing || !sameDivisionPosition(existing, built)) && list.filter(r => sameDivisionPosition(r, built)).length >= 5) {
      fail(409, 'A map element can hold at most five divisions.');
    }
    if (['deployments','divisionTypes'].includes(name)) validateCommitments(sc,name,built,id);
    if (def.updateOnly && !existing) fail(400, 'This record can only be updated.');
    if (def.unique && list.some(r => r.id !== id && sameName(r[def.unique], built[def.unique]) && (!['equipment', 'resourceTypes'].includes(name) || r.countryId == null || built.countryId == null || r.countryId === built.countryId))) fail(409, `"${built[def.unique]}" already exists.`);
    if (existing) {
      if (name === 'countries' && existing.name !== built.name) rememberMapCountry(sc, existing);
      Object.assign(existing, built); return existing;
    }
    const record = { id: sc.nextIds[name]++, ...built };
    list.push(record);
    return record;
  }
  const match = r => def.key.every(k => r[k] === built[k]);
  const existing = list.find(match);
  if (existing) { Object.assign(existing, built); return existing; }
  list.push(built);
  if (name === 'years') list.sort((a, b) => a.year - b.year);
  if (name === 'dates') list.sort((a, b) => a.stamp.localeCompare(b.stamp));
  return built;
}

function removeUpload(slug, sc, fileName) {
  if (!fileName || sc.mapLayers.some(l => l.fileName === fileName)) return;
  const file = path.join(store.uploadsDir(slug), path.basename(fileName));
  fs.rmSync(file, { force: true });
}

function deleteRecord(slug, sc, name, body) {
  const def = COLLECTIONS[name] || fail(404, 'Unknown collection.');
  const match = def.id ? (r => r.id === Number(body.id)) : (r => def.key.every(k => String(r[k]) === String(body[k])));
  const target = sc[name].find(match) || fail(404, 'That record no longer exists.');
  if (name === 'divisionTypes' && sc.deployments.some(r => r.typeId === target.id)) fail(409,'Remove divisions using this type first.');
  if (['equipment','resourceTypes'].includes(name) && sc.divisionTypes.some(t => t.requirements.some(r => (r.domain === 'Resource') === (name === 'resourceTypes') && r.assetId === target.id))) fail(409,'Remove this asset from division requirements first.');
  if (name === 'countries') {
    for (const key of ['divisionTypes','deployments']) sc[key] = sc[key].filter(r => r.countryId !== target.id);
    // Older archives may contain army grouping records. Retain them until their country is deleted.
    if (sc.armies) sc.armies = sc.armies.filter(r => r.countryId !== target.id);
  }
  sc[name] = sc[name].filter(r => r !== target);
  const drop = (coll, pred) => { sc[coll] = sc[coll].filter(r => !pred(r)); };
  // A deleted asset removes linked effects that target it, and its rows from other effects' sources.
  const dropLinkedAsset = (domain, id) => {
    sc.linkedEffects.forEach(e => { e.sources = e.sources.filter(s => !(s.domain === domain && s.id === id)); });
    drop('linkedEffects', e => (e.targetDomain === domain && e.targetId === id) || !e.sources.length);
  };
  if (name === 'countries') {
    rememberMapCountry(sc, target);
    for (const collection of ['equipment', 'resourceTypes']) {
      for (const asset of sc[collection].filter(a => a.countryId === target.id)) deleteRecord(slug, sc, collection, { id: asset.id });
    }
    const session = sc.mapSession;
    session.declarations = session.declarations.filter(d => d.country !== target.id);
    session.wars = session.wars.filter(w => w.a !== target.id && w.b !== target.id);
    delete session.recognitions[target.id];
    session.version++;
    for (const marker of sc.markers) if (marker.faction === target.id) marker.faction = null;
    for (const c of ['plans', 'individualEffects', 'stockOverrides', 'resourcePlans', 'resourceOverrides']) drop(c, r => r.countryId === target.id);
    sc.markers.forEach(m => { m.countryIds = m.countryIds.filter(id => id !== target.id); });
    sc.globalEffects.forEach(e => { e.countryIds = e.countryIds.filter(id => id !== target.id); e.sources = e.sources.filter(s => s.countryId !== target.id); });
    sc.linkedEffects.forEach(e => { e.countryIds = e.countryIds.filter(id => id !== target.id); });
    const allocs = new Set(sc.allocations.filter(a => a.countryId === target.id).map(a => a.id));
    drop('allocations', a => allocs.has(a.id));
    sc.directives.forEach(d => (d.authors || []).forEach(a => { if (allocs.has(a.allocationId)) a.allocationId = null; }));
    sc.directives.forEach(d => { if (d.cosigners) d.cosigners = d.cosigners.filter(c => c.countryId !== target.id); });
    // The country's own directives go with it; it is dropped from others' co-signatories.
    const gone = new Set(sc.directives.filter(d => d.countryId === target.id).map(d => d.id));
    const goneSources = sc.directives.filter(d => gone.has(d.id)).flatMap(d => (d.sources || []).map(x => x.fileName));
    drop('directives', d => gone.has(d.id));
    sc.directives.forEach(d => { if (d.references) d.references = d.references.filter(id => !gone.has(id)); });
    dropUnusedSources(slug, sc, goneSources);
    sc.directives.forEach(d => { d.cosignIds = d.cosignIds.filter(id => id !== target.id); });
    for (const c of ['globalEffects', 'linkedEffects']) sc[c].forEach(e => { if (gone.has(e.directiveId)) e.directiveId = null; });
  } else if (name === 'allocations') {
    // Directives written by a deleted allocation keep the author's name.
    sc.directives.forEach(d => (d.authors || []).forEach(a => { if (a.allocationId === target.id) a.allocationId = null; }));
    sc.directives.forEach(d => (d.cosigners || []).forEach(c => { if (c.allocationId === target.id) c.allocationId = null; }));
  } else if (name === 'globalEffects' || name === 'linkedEffects') {
    // Removing a directive's last applied effect returns it to "approved, no effect yet".
    const d = target.directiveId ? sc.directives.find(x => x.id === target.directiveId) : null;
    if (d) settleDirective(sc, d);
  } else if (name === 'equipment') {
    for (const c of ['plans', 'individualEffects', 'stockOverrides']) drop(c, r => r.equipmentId === target.id);
    sc.globalEffects.forEach(e => { e.equipmentIds = e.equipmentIds.filter(id => id !== target.id); e.sources = e.sources.filter(s => s.equipmentId !== target.id); });
    dropLinkedAsset('Equipment', target.id);
  } else if (name === 'categories') {
    sc.equipment.forEach(e => { if (e.categoryId === target.id) e.categoryId = 0; });
  } else if (name === 'resourceTypes') {
    drop('resourcePlans', r => r.resourceId === target.id); drop('resourceOverrides', r => r.resourceId === target.id);
    sc.globalEffects.forEach(e => { e.resourceIds = e.resourceIds.filter(id => id !== target.id); });
    dropLinkedAsset('Resource', target.id);
  } else if (name === 'years') {
    if (sc.session.year === target.year) { sc.session.year = null; sc.session.date = null; }
    drop('dates', d => d.year === target.year);
    drop('stockOverrides', o => o.year === target.year); drop('resourceOverrides', o => o.year === target.year);
    const layers = sc.mapLayers.filter(l => l.year === target.year);
    drop('mapLayers', l => l.year === target.year);
    layers.forEach(l => removeUpload(slug, sc, l.fileName));
  } else if (name === 'mapLayers') {
    removeUpload(slug, sc, target.fileName);
  }
}

// ---------------------------------------------------------------- archive import/export
function exportArchive(slug, entry, sc) {
  const entries = [
    { name: 'atlas.json', data: Buffer.from(JSON.stringify({ format: 'mun-crisis-hub-scenario', version: 1, exportedUtc: new Date().toISOString(),
      scenario: { name: entry.name, description: entry.description }, data: sc }, null, 2)) }
  ];
  const dir = store.uploadsDir(slug);
  for (const l of sc.mapLayers) {
    const file = path.join(dir, path.basename(l.fileName));
    if (fs.existsSync(file)) entries.push({ name: `uploads/${path.basename(l.fileName)}`, data: fs.readFileSync(file) });
  }
  for (const f of new Set(sc.directives.flatMap(d => (d.sources || []).map(x => x.fileName)))) {
    const file = path.join(store.sourcesDir(slug), f);
    if (SOURCE_RE.test(f) && fs.existsSync(file)) entries.push({ name: `sources/${f}`, data: fs.readFileSync(file) });
  }
  return createZip(entries);
}
function importArchive(buf) {
  const files = readZip(buf, MAX_ARCHIVE);
  const manifest = files.get('atlas.json') || fail(400, 'The archive does not contain atlas.json.');
  let parsed; try { parsed = JSON.parse(manifest.toString('utf8')); } catch { fail(400, 'atlas.json is not valid JSON.'); }
  if (parsed.format !== 'mun-crisis-hub-scenario' || !parsed.data) fail(400, 'This is not a MUN Crisis Hub scenario archive.');
  const data = { ...store.emptyScenario(parsed.scenario?.name || 'Imported'), ...parsed.data };
  const uploads = [];
  for (const l of data.mapLayers || []) {
    const name = path.basename(String(l.fileName || ''));
    const content = files.get(`uploads/${name}`);
    if (content && sniffImage(content)) uploads.push({ name, content });
  }
  const sources = [];
  for (const f of new Set((data.directives || []).flatMap(d => (d.sources || []).map(x => String(x.fileName || ''))))) {
    const content = files.get(`sources/${f}`);
    if (SOURCE_RE.test(f) && content && sourceMatches(path.extname(f), content)) sources.push({ name: f, content });
  }
  return { meta: parsed.scenario || {}, data, uploads, sources };
}

// ---------------------------------------------------------------- routing
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

// Health check for hosting tools (LHM healthPath): no sign-in, no data access.
route('GET', /^\/api\/health$/, ({ res }) => sendJson(res, 200, { ok: true }));
route('GET', /^\/api\/session$/, ({ user, res }) => sendJson(res, 200, { user: user ? selfUser(user) : null }));

const attempts = new Map();
route('POST', /^\/api\/login$/, async ({ req, res }) => {
  const ip = clientIp(req);
  const rec = attempts.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - rec.t > 10 * 60 * 1000) { rec.n = 0; rec.t = Date.now(); }
  if (rec.n >= 20) fail(429, 'Too many sign-in attempts. Wait a few minutes and try again.');
  const b = await readJsonBody(req);
  const u = accounts().users.find(x => sameName(x.username, String(b.username || '').trim()));
  if (u && !u.password) fail(403, 'This account has no password yet. An administrator must set one (see set-password.cmd).');
  if (!u || !verifyPassword(String(b.password || ''), u.password)) { rec.n++; attempts.set(ip, rec); fail(401, 'Incorrect username or password.'); }
  attempts.delete(ip);
  createSession(res, u.id);
  sendJson(res, 200, { user: selfUser(u) });
});
route('POST', /^\/api\/logout$/, ({ res, session }) => { destroySession(res, session); sendJson(res, 200, { ok: true }); });
// Cross-host sign-in between the public site and the manage.* site.
route('POST', /^\/api\/handoff$/, ({ res, session, user }) => {
  if (!user) fail(401, 'Sign in first.');
  sendJson(res, 200, { token: createHandoff(session) });
});
route('POST', /^\/api\/handoff\/redeem$/, async ({ req, res }) => {
  const b = await readJsonBody(req);
  const x = redeemHandoff(b.token);
  const u = x && userById(x.userId);
  if (!u) fail(400, 'This sign-in link has expired. Sign in again.');
  createSession(res, u.id, { family: x.family, unlocked: x.unlocked });
  sendJson(res, 200, { user: selfUser(u) });
});
route('PUT', /^\/api\/account\/preferences$/, async ({ req, res, user }) => {
  if (!user) fail(401, 'Sign in first.');
  const b = await readJsonBody(req);
  for (const [k, v] of Object.entries(b || {})) {
    if (!PREFS[k]) fail(400, `Unknown preference "${k}".`);
    if (!PREFS[k].includes(String(v))) fail(400, `"${v}" is not a valid value for ${k}.`);
  }
  user.prefs = cleanPrefs({ ...cleanPrefs(user.prefs), ...b });
  store.saveAccounts();
  sendJson(res, 200, { user: selfUser(user) });
});
route('POST', /^\/api\/account\/password$/, async ({ req, res, user, session }) => {
  if (!user) fail(401, 'Sign in first.');
  const b = await readJsonBody(req);
  if (!verifyPassword(String(b.current || ''), user.password)) fail(400, 'The current password is incorrect.');
  const next = String(b.next || '');
  if (next.length < 8) fail(400, 'The new password must be at least 8 characters.');
  user.password = hashPassword(next); store.saveAccounts();
  dropUserSessions(user.id, session.id);
  sendJson(res, 200, { ok: true });
});

// Users (site administrators only)
const requireAdmin = user => { if (!user) fail(401, 'Sign in first.'); if (!isSiteAdmin(user)) fail(403, 'Site administrator access is required.'); };
route('GET', /^\/api\/users$/, ({ res, user }) => { requireAdmin(user); sendJson(res, 200, accounts().users.map(publicUser)); });
route('POST', /^\/api\/users$/, async ({ req, res, user }) => {
  requireAdmin(user);
  const b = await readJsonBody(req);
  const username = str(b.username, 'Username', 40);
  if (!/^[A-Za-z0-9._-]+$/.test(username)) fail(400, 'Usernames may contain letters, digits, dot, dash and underscore.');
  if (accounts().users.some(u => sameName(u.username, username))) fail(409, 'That username is already taken.');
  const password = String(b.password || ''); if (password.length < 8) fail(400, 'Passwords must be at least 8 characters.');
  const u = { id: accounts().nextUserId++, username, role: b.role === 'SiteAdmin' ? 'SiteAdmin' : 'User', password: hashPassword(password) };
  accounts().users.push(u); store.saveAccounts();
  sendJson(res, 201, publicUser(u));
});
route('PUT', /^\/api\/users\/(\d+)$/, async ({ req, res, user, params }) => {
  requireAdmin(user);
  const target = userById(Number(params[0])) || fail(404, 'User not found.');
  const b = await readJsonBody(req);
  if (b.role !== undefined) {
    const role = b.role === 'SiteAdmin' ? 'SiteAdmin' : 'User';
    if (role !== 'SiteAdmin' && target.role === 'SiteAdmin' && accounts().users.filter(u => u.role === 'SiteAdmin').length === 1) fail(400, 'At least one site administrator must remain.');
    target.role = role;
  }
  if (b.password) {
    if (String(b.password).length < 8) fail(400, 'Passwords must be at least 8 characters.');
    target.password = hashPassword(String(b.password)); dropUserSessions(target.id, null);
  }
  store.saveAccounts(); sendJson(res, 200, publicUser(target));
});
route('DELETE', /^\/api\/users\/(\d+)$/, ({ res, user, params }) => {
  requireAdmin(user);
  const id = Number(params[0]);
  if (id === user.id) fail(400, 'You cannot delete your own account.');
  if (!userById(id)) fail(404, 'User not found.');
  accounts().users = accounts().users.filter(u => u.id !== id);
  for (const s of store.getCatalog().scenarios) { s.managerUserIds = s.managerUserIds.filter(x => x !== id); s.visitorUserIds = s.visitorUserIds.filter(x => x !== id); }
  store.saveAccounts(); store.saveCatalog(); dropUserSessions(id, null);
  sendJson(res, 200, { ok: true });
});

// License keys. Creating or importing a scenario uses up one unused key. Site administrators issue keys;
// every account can see the keys it has used. Keys are stored as issued so administrators can hand them out.
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const licenseKeys = () => (accounts().licenseKeys ??= []);
function newLicenseKey() {
  for (;;) {
    const bytes = crypto.randomBytes(16);
    const raw = [...bytes].map(b => KEY_ALPHABET[b % KEY_ALPHABET.length]).join('');
    const key = raw.match(/.{4}/g).join('-');
    if (!licenseKeys().some(k => k.key === key)) return key;
  }
}
const normalizeKey = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g)?.join('-') || '';
// Finds the unused key or fails with a message the person creating the scenario can act on.
function usableLicense(raw) {
  const key = normalizeKey(raw);
  if (!key) fail(400, 'Enter a license key to create a scenario.');
  const rec = licenseKeys().find(k => k.key === key);
  if (!rec) fail(400, 'That license key is not valid.');
  if (rec.revokedUtc) fail(400, 'That license key has been revoked.');
  if (rec.redeemedUtc) fail(400, 'That license key has already been used.');
  return rec;
}
function redeemLicense(rec, user, slug) {
  rec.redeemedUtc = new Date().toISOString(); rec.redeemedBy = user.id; rec.scenarioSlug = slug;
  store.saveAccounts();
}
const licenseView = k => ({ id: k.id, key: k.key, note: k.note || '', createdUtc: k.createdUtc, createdBy: userById(k.createdBy)?.username || null,
  redeemedUtc: k.redeemedUtc || null, redeemedBy: k.redeemedBy ? userById(k.redeemedBy)?.username || `#${k.redeemedBy}` : null,
  scenarioSlug: k.scenarioSlug || null, scenarioName: k.scenarioSlug ? entryOf(k.scenarioSlug)?.name || null : null, revokedUtc: k.revokedUtc || null });
route('GET', /^\/api\/license-keys$/, ({ res, user }) => {
  if (!user) fail(401, 'Sign in first.');
  const list = isSiteAdmin(user) ? licenseKeys() : licenseKeys().filter(k => k.redeemedBy === user.id);
  sendJson(res, 200, list.map(licenseView).sort((a, b) => b.createdUtc.localeCompare(a.createdUtc)));
});
route('POST', /^\/api\/license-keys$/, async ({ req, res, user }) => {
  requireAdmin(user);
  const b = await readJsonBody(req);
  const count = int(b.count ?? 1, 'Number of keys', 1, 50);
  const note = str(b.note, 'Note', 120, { required: false });
  const acc = accounts();
  acc.nextLicenseId ??= 1 + Math.max(0, ...licenseKeys().map(k => k.id));
  const made = [];
  for (let i = 0; i < count; i++) {
    const k = { id: acc.nextLicenseId++, key: newLicenseKey(), note, createdUtc: new Date().toISOString(), createdBy: user.id };
    licenseKeys().push(k); made.push(k);
  }
  store.saveAccounts();
  sendJson(res, 201, made.map(licenseView));
});
route('DELETE', /^\/api\/license-keys\/(\d+)$/, ({ res, user, params }) => {
  requireAdmin(user);
  const rec = licenseKeys().find(k => k.id === Number(params[0])) || fail(404, 'License key not found.');
  if (rec.redeemedUtc) fail(400, 'A used license key cannot be revoked.');
  rec.revokedUtc ??= new Date().toISOString();
  store.saveAccounts();
  sendJson(res, 200, licenseView(rec));
});

// Scenario catalog
route('GET', /^\/api\/scenarios$/, ({ res, user }) => {
  if (!user) fail(401, 'Sign in first.');
  const list = store.getCatalog().scenarios.filter(e => canView(user, e)).map(e => scenarioSummary(e, user));
  const full = isSiteAdmin(user) ? store.getCatalog().scenarios.map(e => ({ slug: e.slug, creatorUserId: e.creatorUserId, managerUserIds: e.managerUserIds, visitorUserIds: e.visitorUserIds })) : null;
  sendJson(res, 200, { scenarios: list, membership: full });
});
// Any signed-in account can create a scenario with an unused license key; it becomes the scenario's owner.
route('POST', /^\/api\/scenarios$/, async ({ req, res, user }) => {
  if (!user) fail(401, 'Sign in first.');
  const b = await readJsonBody(req);
  const license = usableLicense(b.licenseKey);
  const slug = str(b.slug, 'Address', 40).toLowerCase();
  if (!store.SLUG_RE.test(slug)) fail(400, 'Addresses use 2â€“40 lowercase letters, digits or dashes.');
  if (entryOf(slug)) fail(409, 'A scenario with that address already exists.');
  const name = str(b.name, 'Name', 80);
  const entry = { slug, name, description: str(b.description, 'Description', 400, { required: false }), createdUtc: new Date().toISOString(), creatorUserId: user.id, managerUserIds: [], visitorUserIds: [] };
  store.getCatalog().scenarios.push(entry);
  store.saveScenario(slug, store.emptyScenario(name));
  redeemLicense(license, user, slug);
  if (!store.getCatalog().defaultSlug) store.getCatalog().defaultSlug = slug;
  store.saveCatalog();
  sendJson(res, 201, scenarioSummary(entry, user));
});
route('POST', /^\/api\/scenarios\/import$/, async ({ req, res, user, url }) => {
  requireAdmin(user);
  const slug = String(url.searchParams.get('slug') || '').toLowerCase();
  if (!store.SLUG_RE.test(slug)) fail(400, 'Addresses use 2â€“40 lowercase letters, digits or dashes.');
  if (entryOf(slug)) fail(409, 'A scenario with that address already exists. Choose a new address for the import.');
  usableLicense(url.searchParams.get('licenseKey'));
  const { meta, data, uploads, sources } = importArchive(await readBody(req, MAX_ARCHIVE));
  // Checked again after the upload: another request may have used the key or the address meanwhile.
  if (entryOf(slug)) fail(409, 'A scenario with that address already exists. Choose a new address for the import.');
  const license = usableLicense(url.searchParams.get('licenseKey'));
  const entry = { slug, name: String(url.searchParams.get('name') || meta.name || slug).slice(0, 80), description: String(meta.description || '').slice(0, 400),
    createdUtc: new Date().toISOString(), creatorUserId: user.id, managerUserIds: [], visitorUserIds: [] };
  fs.mkdirSync(store.uploadsDir(slug), { recursive: true });
  for (const f of uploads) fs.writeFileSync(path.join(store.uploadsDir(slug), f.name), f.content);
  if (sources.length) fs.mkdirSync(store.sourcesDir(slug), { recursive: true });
  for (const f of sources) fs.writeFileSync(path.join(store.sourcesDir(slug), f.name), f.content);
  store.getCatalog().scenarios.push(entry);
  store.replaceScenario(slug, data); store.saveCatalog();
  redeemLicense(license, user, slug);
  sendJson(res, 201, scenarioSummary(entry, user));
});
route('PUT', /^\/api\/scenarios\/([a-z0-9-]+)$/, async ({ req, res, user, params }) => {
  const entry = entryOf(params[0]) || fail(404, 'Scenario not found.');
  if (!(isSiteAdmin(user) || entry.creatorUserId === user?.id)) fail(403, 'Only the scenario owner or a site administrator can change this.');
  const b = await readJsonBody(req);
  if (b.name !== undefined) entry.name = str(b.name, 'Name', 80);
  if (b.description !== undefined) entry.description = str(b.description, 'Description', 400, { required: false });
  const ids = v => [...new Set((Array.isArray(v) ? v : []).map(Number))].filter(id => userById(id));
  if (b.managerUserIds !== undefined) entry.managerUserIds = ids(b.managerUserIds);
  if (b.visitorUserIds !== undefined) entry.visitorUserIds = ids(b.visitorUserIds).filter(id => !entry.managerUserIds.includes(id));
  if (b.isDefault === true) store.getCatalog().defaultSlug = entry.slug;
  store.saveCatalog(); sendJson(res, 200, scenarioSummary(entry, user));
});
route('DELETE', /^\/api\/scenarios\/([a-z0-9-]+)$/, async ({ req, res, user, params }) => {
  requireAdmin(user);
  const entry = entryOf(params[0]) || fail(404, 'Scenario not found.');
  const b = await readJsonBody(req);
  if (b.confirm !== entry.slug) fail(400, 'Type the scenario address to confirm deletion.');
  const cat = store.getCatalog();
  cat.scenarios = cat.scenarios.filter(s => s !== entry);
  if (cat.defaultSlug === entry.slug) cat.defaultSlug = cat.scenarios[0]?.slug || '';
  if (accounts().cabinetCredentials) {
    accounts().cabinetCredentials = accounts().cabinetCredentials.filter(x => x.slug !== entry.slug);
    store.saveAccounts();
  }
  store.saveCatalog(); store.deleteScenarioFiles(entry.slug);
  sendJson(res, 200, { ok: true });
});
route('GET', /^\/api\/scenarios\/([a-z0-9-]+)\/export$/, ({ res, user, params }) => {
  const entry = entryOf(params[0]) || fail(404, 'Scenario not found.');
  if (!canManage(user, entry)) fail(403, 'Scenario manager access is required.');
  const zip = exportArchive(entry.slug, entry, store.getScenario(entry.slug));
  res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': zip.length, 'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="${entry.slug}-${new Date().toISOString().slice(0, 10)}.atlas.zip"` });
  res.end(zip);
});

// Scenario workspace
function scenarioContext(user, slug, { manage = false } = {}) {
  if (!user) fail(401, 'Sign in first.');
  const entry = entryOf(slug) || fail(404, 'Scenario not found.');
  if (!canView(user, entry)) fail(403, 'You do not have access to this scenario.');
  if (manage && !canManage(user, entry)) fail(403, 'Scenario manager access is required.');
  return { entry, sc: store.getScenario(slug) };
}
route('GET', /^\/api\/s\/([a-z0-9-]+)$/, ({ res, user, session, params }) => {
  const { entry, sc } = scenarioContext(user, params[0]);
  sendJson(res, 200, viewerData(sc, entry, user, session));
});
route('GET', /^\/api\/s\/([a-z0-9-]+)\/admin$/, ({ res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  // Usernames for the people named in directives and the activity log (shown as initials).
  const ids = new Set([...sc.directives.flatMap(d => [d.reviewerId, d.submittedBy]), ...sc.activity.map(a => a.userId)].filter(Boolean));
  const team = accounts().users.filter(u => ids.has(u.id)).map(u => ({ id: u.id, username: u.username, role: u.role }));
  const withPw = { ...sc, team, directiveTypes: DIRECTIVE_TYPES, boundarySets: boundarySets(sc.mapLayers, sc), landMasks: landMasks(sc.mapLayers, sc),
    cabinets: sc.cabinets.map(c => ({ ...c, hasPassword: !!cabinetCredential(params[0], c.id) })),
    countries: sc.countries.map(c => ({ ...c, hasPassword: !!accessCredential(params[0], c),
      passwordRevision: accessCredential(params[0], c)?.revision || 0 })) };
  sendJson(res, 200, withPw);
});
// Cheap change check for the manage site, so several academics see each other's rulings.
route('GET', /^\/api\/s\/([a-z0-9-]+)\/revision$/, ({ res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  sendJson(res, 200, { revision: sc.revision, pending: sc.directives.filter(d => d.status === 'submitted' || d.status === 'review').length });
});
route('POST', /^\/api\/s\/([a-z0-9-]+)\/unlock$/, async ({ req, res, user, session, params }) => {
  const { sc } = scenarioContext(user, params[0]);
  const b = await readJsonBody(req);
  const country = sc.countries.find(c => c.id === Number(b.countryId)) || fail(404, 'Country not found.');
  const cred = accessCredential(params[0], country);
  if (!cred?.password) fail(400, `No password has been configured for ${country.name}. Ask a scenario manager.`);
  if (!verifyPassword(String(b.password || ''), cred.password)) fail(401, 'Incorrect country password.');
  session.unlocked.set(country.name.toLocaleLowerCase(), accessVersion(params[0], country, cred));
  sendJson(res, 200, { ok: true });
});
route('POST', /^\/api\/s\/([a-z0-9-]+)\/lock$/, async ({ req, res, user, session, params }) => {
  const { sc } = scenarioContext(user, params[0]);
  const b = await readJsonBody(req);
  const country = sc.countries.find(c => c.id === Number(b.countryId));
  if (country) session.unlocked.delete(country.name.toLocaleLowerCase());
  sendJson(res, 200, { ok: true });
});
route('GET', /^\/api\/s\/([a-z0-9-]+)\/logistics\/(\d+)$/, ({ res, user, session, params }) => {
  const { entry, sc } = scenarioContext(user, params[0]);
  const countryId = Number(params[1]);
  if (!sc.countries.some(c => c.id === countryId)) fail(404, 'Country not found.');
  if (!canManage(user, entry) && !unlockedIds(session, sc, entry.slug).has(countryId)) fail(403, 'Enter the country password to view its logistics.');
  sendJson(res, 200, countryLogistics(sc, countryId));
});
route('PUT', /^\/api\/s\/([a-z0-9-]+)\/settings$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const b = await readJsonBody(req);
  sc.settings = { ...sc.settings, title: str(b.title, 'Title', 80), coverage: str(b.coverage, 'Coverage', 160, { required: false }) };
  store.saveScenario(params[0], sc); sendJson(res, 200, sc.settings);
});
route('PUT', /^\/api\/s\/([a-z0-9-]+)\/cabinets\/(\d+)\/(members|password)$/, async ({ req, res, user, params }) => {
  const [slug, key, action] = params;
  const body = await readJsonBody(req);
  const { sc } = scenarioContext(user, slug, { manage: true });
  const id = Number(key);
  if (!sc.cabinets.some(x => x.id === id)) fail(404, 'Cabinet not found.');
  if (action === 'password') {
    if (typeof body.password !== 'string' || body.password.length < 4) fail(400, 'Use at least 4 characters.');
    const list = accounts().cabinetCredentials ??= [];
    let cred = cabinetCredential(slug, id);
    if (!cred) list.push(cred = { slug, id, revision: 0 });
    cred.password = hashPassword(body.password);
    cred.revision++;
    store.saveAccounts();
  } else {
    if (body.revision !== sc.revision) fail(409, 'Scenario changed. Reload before editing membership.');
    if (!Array.isArray(body.ids)) fail(400, 'Choose countries.');
    const ids = new Set(body.ids);
    for (const cid of ids) {
      const c = sc.countries.find(x => x.id === cid);
      if (!c || (c.cabinetId && c.cabinetId !== id)) fail(409, 'Country unavailable.');
    }
    for (const c of sc.countries) {
      if (ids.has(c.id)) c.cabinetId = id;
      else if (c.cabinetId === id) {
        delete c.cabinetId;
        delete c.useCabinet;
        delete c.accessId;
      }
    }
  }
  store.saveScenario(slug, sc);
  sendJson(res, 200, { ok: true });
});
route('PUT', /^\/api\/s\/([a-z0-9-]+)\/countries\/(\d+)\/password$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const country = sc.countries.find(c => c.id === Number(params[1])) || fail(404, 'Country not found.');
  const b = await readJsonBody(req);
  if (b.useCabinet === true) {
    if (!country.cabinetId || country.cabinetId !== b.cabinetId || !cabinetCredential(params[0], country.cabinetId))
      fail(400, 'Set the current cabinet password first.');
    country.useCabinet = true;
    country.accessId = crypto.randomUUID();
    store.saveScenario(params[0], sc);
    return sendJson(res, 200, { ok: true });
  }
  const password = String(b.password || '');
  if (password.length < 4) fail(400, 'Country passwords must be at least 4 characters.');
  let cred = credentialOf(country.name);
  if (!cred) { cred = { name: country.name, revision: 0, password: null }; accounts().countryCredentials.push(cred); }
  cred.password = hashPassword(password); cred.revision++;
  delete country.useCabinet; delete country.accessId;
  store.saveScenario(params[0], sc);
  store.saveAccounts(); sendJson(res, 200, { ok: true, revision: cred.revision });
});
route('PUT', /^\/api\/s\/([a-z0-9-]+)\/records\/([A-Za-z]+)$/, async ({ req, res, user, params }) => {
  const body = await readJsonBody(req);
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const collection = params[1];
  if (collection === 'deployments' && body.moveStack) {
    const record = sc.deployments.find(r => r.id === Number(body.id));
    if (!record || record.kind !== 'Division' || record.x == null || record.x !== body.x || record.y !== body.y) fail(409, 'This map element has changed. Reload and try again.');
    const destination = COLLECTIONS.deployments.build(sc, {...record, x:body.moveStack.x, y:body.moveStack.y});
    if (destination.x == null) fail(400, 'Choose a map position.');
    const members = sc.deployments.filter(r => sameDivisionPosition(r, record));
    const occupied = sc.deployments.filter(r => !members.includes(r) && sameDivisionPosition(r, destination));
    if (members.length + occupied.length > 5) fail(409, 'A map element can hold at most five divisions.');
    const updated = members.map(r => ({...r, x:destination.x, y:destination.y}));
    const draft = {...sc, deployments:sc.deployments.map(r => updated.find(u => u.id === r.id) || r)};
    store.saveScenario(params[0],draft);
    return sendJson(res,200,updated);
  }
  if (collection === 'deployments' && body.count != null) {
    const result = createDivisionBatch(sc,body);
    if (result.shortages) return sendJson(res,409,{error:'Insufficient equipment for these divisions.',shortages:result.shortages});
    store.saveScenario(params[0],result.draft);
    return sendJson(res,200,result.records);
  }
  if (collection === 'divisionTypes' || collection === 'deployments') {
    const draft = {...sc,[collection]:sc[collection].map(r=>({...r})),nextIds:{...sc.nextIds}};
    const record = upsertRecord(draft,collection,body);
    if (collection === 'divisionTypes') {
      draft.deployments = sc.deployments.map(r=>r.typeId===record.id && r.allocations
        ? allocatedDivision(r,record,r.allocations) : r);
    }
    store.saveScenario(params[0],draft);
    return sendJson(res,200,record);
  }
  // Save the inspector's asset definition and initial stock plans in one transaction.
  if (body.initialPlan != null) {
    if (!['equipment', 'resourceTypes'].includes(collection) || body.id) fail(400, 'An initial plan is only available for a new asset.');
    const draft = { ...sc, [collection]: [...sc[collection]], plans: [...sc.plans], resourcePlans: [...sc.resourcePlans], nextIds: { ...sc.nextIds } };
    const asset = upsertRecord(draft, collection, body);
    const resource = collection === 'resourceTypes';
    const countryId = refCheck(sc, 'countries', int(body.initialPlan.countryId, 'Country', 1, 1e9), 'Country');
    const countries = asset.countryId == null ? sc.countries.map(c => c.id) : [countryId];
    for (const id of countries) upsertRecord(draft, resource ? 'resourcePlans' : 'plans', { ...body.initialPlan, countryId: id,
      [resource ? 'resourceId' : 'equipmentId']: asset.id });
    const previous = { [collection]: sc[collection], plans: sc.plans, resourcePlans: sc.resourcePlans, nextIds: sc.nextIds, revision: sc.revision };
    Object.assign(sc, draft);
    try { store.saveScenario(params[0], sc); }
    catch (error) { Object.assign(sc, previous); throw error; }
    sendJson(res, 200, asset);
    return;
  }
  const record = upsertRecord(sc, collection, body);
  if (params[1] === 'allocations') sc.directives.forEach(d => {
    (d.authors || []).forEach(a => { if (a.allocationId === record.id) a.name = record.name; });
    if (!(d.cosigners || []).some(c => c.allocationId === record.id)) return;
    d.cosigners.forEach(c => { if (c.allocationId === record.id) Object.assign(c, { name: record.name, countryId: record.countryId }); });
    d.cosignIds = [...new Set(d.cosigners.map(c => c.countryId))].filter(id => id !== d.countryId);
  });
  store.saveScenario(params[0], sc); sendJson(res, 200, record);
});
route('DELETE', /^\/api\/s\/([a-z0-9-]+)\/records\/([A-Za-z]+)$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const body = await readJsonBody(req);
  const effect = ['globalEffects', 'linkedEffects'].includes(params[1]) ? sc[params[1]].find(e => e.id === Number(body.id)) : null;
  if (params[1] === 'cabinets') fail(400, 'Cabinet deletion is unavailable.');
  deleteRecord(params[0], sc, params[1], body);
  if (effect) logActivity(sc, user, 'muted', `Removed the effect â€œ${effect.name}â€`, effect.directiveId);
  store.saveScenario(params[0], sc); sendJson(res, 200, { ok: true });
});
// ---------------------------------------------------------------- crisis committee
// The academic team's activity log: newest first, capped so the scenario file stays small.
const MAX_ACTIVITY = 300;
function logActivity(sc, user, kind, text, ref = null) {
  sc.activity.unshift({ utc: new Date().toISOString(), userId: user.id, kind, text: String(text).slice(0, 240), ref });
  if (sc.activity.length > MAX_ACTIVITY) sc.activity.length = MAX_ACTIVITY;
}
const directiveCode = id => `D-${String(id).padStart(3, '0')}`;
const countryNameOf = (sc, id) => sc.countries.find(c => c.id === id)?.name || 'a removed country';
const findDirective = (sc, id) => sc.directives.find(d => d.id === Number(id)) || fail(404, 'That directive no longer exists. Reload and try again.');
// Delegates hand directives in on paper; the academic team records them here. Directives and rulings are
// never sent to delegates: every directive route requires scenario manager access.
function readDirective(sc, b, selfId = null) {
  const clauses = readGoals(b.clauses);
  const rawType = LEGACY_DIRECTIVE_TYPES[b.type] || b.type;
  const type = DIRECTIVE_TYPES.includes(rawType) ? rawType : fail(400, 'Choose a directive type.');
  const { authors, showShares } = readAuthors(sc, b.authors, b.showShares);
  // The directive belongs to the country of its first author's allocation. Older directives whose authors are
  // plain names keep the country they were recorded with.
  const firstAlloc = authors.find(a => a.allocationId);
  const countryId = firstAlloc ? sc.allocations.find(a => a.id === firstAlloc.allocationId).countryId
    : b.countryId ? refCheck(sc, 'countries', int(b.countryId, 'Country', 1, 1e9), 'Country') : fail(400, 'Choose who wrote the directive from the allocations.');
  const cosigners = readCosigners(sc, b.cosigners, authors);
  const cosignIds = cosigners ? [...new Set(cosigners.map(c => c.countryId))].filter(id => id !== countryId)
    : refList(sc, 'countries', b.cosignIds, 'Co-signatory').filter(id => id !== countryId);
  // Reviewers are optional; a request that leaves them out keeps the ones already saved.
  const reviewers = b.reviewers === undefined ? undefined : readReviewers(b.reviewers);
  // Sources and references likewise: a request without them (a quick status change) keeps the saved ones.
  const sources = b.sources === undefined ? undefined : readSources(b.sources);
  const references = b.references === undefined ? undefined : readReferences(sc, b.references, selfId);
  // The in-game date and time the directive was handed in (optional; a request without it keeps the saved one).
  const gameDate = b.gameDate === undefined ? undefined : b.gameDate ? stamp(b.gameDate, 'In-game date') : null;
  return { countryId, title: str(b.title, 'Title', 120), type, clauses, authors, showShares, asks: str(b.asks, 'Requested outcome', 400, { required: false }), cosignIds, reviewers,
    cosigners: cosigners ?? undefined, sources, references, gameDate };
}
// Sources: files uploaded through /sources before the directive is saved, kept as { fileName, name, size }.
// The file must already be in the scenario's sources folder.
function readSources(list) {
  if (!Array.isArray(list)) fail(400, 'Sources must be a list.');
  if (list.length > MAX_SOURCES) fail(400, `A directive can have at most ${MAX_SOURCES} sources.`);
  const out = [], seen = new Set();
  for (const x of list) {
    const fileName = String(x?.fileName ?? '');
    if (!SOURCE_RE.test(fileName) || seen.has(fileName)) fail(400, 'One of the sources is not a valid upload. Remove it and attach it again.');
    seen.add(fileName);
    const name = String(x?.name ?? '').replace(/[\u0000-\u001f"\\/]/g, '').trim().slice(0, 160) || fileName;
    out.push({ fileName, name, size: Math.max(0, Math.round(Number(x?.size) || 0)) });
  }
  return out;
}
// References: other directives this one builds on or answers, by id.
function readReferences(sc, list, selfId) {
  if (!Array.isArray(list)) fail(400, 'References must be a list.');
  if (list.length > 30) fail(400, 'A directive can reference at most 30 directives.');
  const ids = [...new Set(list.map(Number))];
  for (const id of ids) {
    if (id === selfId) fail(400, 'A directive cannot reference itself.');
    if (!sc.directives.some(d => d.id === id)) fail(400, 'One of the referenced directives no longer exists. Reload and try again.');
  }
  return ids;
}
// Deletes source files that no directive uses any more.
function dropUnusedSources(slug, sc, fileNames) {
  const used = new Set(sc.directives.flatMap(d => (d.sources || []).map(s => s.fileName)));
  for (const f of fileNames) if (!used.has(f) && SOURCE_RE.test(f)) fs.rmSync(path.join(store.sourcesDir(slug), f), { force: true });
}
// Co-signers: allocations ({ allocationId }), each kept with its name and country. Directives recorded before
// co-signers were allocations list countries only ({ countryId, name }). A request without the list keeps them.
function readCosigners(sc, list, authors) {
  if (list === undefined) return null;
  if (!Array.isArray(list)) fail(400, 'Co-signers must be a list.');
  if (list.length > 60) fail(400, 'A directive can have at most 60 co-signers.');
  const authorIds = new Set(authors.map(a => a.allocationId).filter(Boolean));
  const out = [], seen = new Set();
  for (const x of list) {
    let c;
    if (x?.allocationId != null && x.allocationId !== '') {
      const a = sc.allocations.find(y => y.id === Number(x.allocationId)) || fail(400, 'One of the co-signers is no longer an allocation. Reload and try again.');
      if (authorIds.has(a.id)) fail(400, `${a.name} is listed as both an author and a co-signer.`);
      c = { allocationId: a.id, name: a.name, countryId: a.countryId };
    } else {
      const countryId = refCheck(sc, 'countries', int(x?.countryId, 'Co-signer country', 1, 1e9), 'Co-signer country');
      c = { allocationId: null, name: str(x?.name, 'Co-signer', 80, { required: false }) || countryNameOf(sc, countryId), countryId };
    }
    const k = c.allocationId ? `a${c.allocationId}` : `c${c.countryId}:${c.name.toLocaleLowerCase()}`;
    if (!seen.has(k)) { seen.add(k); out.push(c); }
  }
  return out;
}
// A newly recorded directive needs its authors and reviewers: at least one author (two for a joint directive,
// with every author's share filled in) and at least one reviewer.
function checkNewDirective(f) {
  if (!f.authors.length) fail(400, 'Choose who wrote the directive.');
  if (f.type === 'Joint') {
    if (f.authors.length < 2) fail(400, 'A joint directive needs at least two authors.');
    if (!f.showShares) fail(400, 'Fill in how much each author wrote.');
  }
  if (!f.reviewers?.length) fail(400, 'Enter at least one reviewer.');
}
// Reviewers: the members of the academic team reviewing the directive, by name (several people can
// share one manage login, so names are free text rather than accounts).
const MAX_REVIEWERS = 12;
function readReviewers(list) {
  if (!Array.isArray(list)) fail(400, 'Reviewers must be a list.');
  const names = [], seen = new Set();
  for (const x of list) {
    const name = str(x, 'Reviewer', 80, { required: false });
    if (!name || seen.has(name.toLocaleLowerCase())) continue;
    seen.add(name.toLocaleLowerCase()); names.push(name);
  }
  if (names.length > MAX_REVIEWERS) fail(400, `A directive can have at most ${MAX_REVIEWERS} reviewers.`);
  return names;
}
// Goals arrive as { text, depth } (older directives stored plain strings, read as depth 0). A sub-goal can
// sit at most one level below the goal before it, so the list always numbers cleanly.
function readGoals(list) {
  const goals = [];
  for (const g of Array.isArray(list) ? list : []) {
    const text = str(typeof g === 'string' ? g : g?.text, 'Goal', 600, { required: false });
    if (!text) continue;
    const want = typeof g === 'string' ? 0 : Number.isInteger(g?.depth) ? g.depth : 0;
    const depth = Math.max(0, Math.min(want, MAX_GOAL_DEPTH, goals.length ? goals[goals.length - 1].depth + 1 : 0));
    goals.push({ text, depth });
  }
  if (!goals.length) fail(400, 'Enter at least one goal.');
  if (goals.length > MAX_GOALS) fail(400, `A directive can have at most ${MAX_GOALS} goals and sub-goals.`);
  return goals;
}
// Authors are the people who wrote the directive. Shares (whole percentages) are kept only when the
// contribution split is switched on, and must then add up to 100.
// An author is an allocation ({ allocationId }); its name is copied so the directive still reads correctly if the
// allocation is deleted later. Older directives hold plain names ({ name }).
function readAuthors(sc, list, show) {
  const authors = (Array.isArray(list) ? list : []).map(a => {
    if (a?.allocationId != null && a.allocationId !== '') {
      const alloc = sc.allocations.find(x => x.id === Number(a.allocationId)) || fail(400, 'One of the authors is no longer an allocation. Reload and try again.');
      return { allocationId: alloc.id, name: alloc.name, share: a.share };
    }
    return { allocationId: null, name: str(a?.name, 'Author', 80, { required: false }), share: a?.share };
  }).filter(a => a.name);
  if (authors.length > MAX_AUTHORS) fail(400, `A directive can have at most ${MAX_AUTHORS} authors.`);
  const names = new Set();
  for (const a of authors) { const k = a.name.toLocaleLowerCase(); if (names.has(k)) fail(400, `${a.name} is listed as an author twice.`); names.add(k); }
  const showShares = !!show && authors.length > 1;
  for (const a of authors) a.share = showShares ? int(a.share ?? '', `${a.name}'s share`, 0, 100) : null;
  if (showShares && authors.reduce((t, a) => t + a.share, 0) !== 100) fail(400, 'Author shares must add up to 100%.');
  return { authors, showShares };
}
// The effects a directive carries: global effects and linked effects that point back to it.
const EFFECT_COLLECTIONS = { Global: 'globalEffects', Linked: 'linkedEffects' };
const effectsOfDirective = (sc, id) => Object.values(EFFECT_COLLECTIONS).flatMap(c => sc[c].filter(e => e.directiveId === id).map(e => ({ collection: c, e })));
const STATUS_LABELS = { submitted: 'submitted', review: 'in review', approved: 'approved Â· needs effect', applied: 'effect applied', rejected: 'rejected' };
// A directive is "applied" only while it has an applied effect.
function settleDirective(sc, d) {
  const fx = effectsOfDirective(sc, d.id);
  // A directive flagged "Effect applied" on purpose without any effect keeps that flag.
  if (d.status === 'applied' && !d.appliedWithoutEffects && !fx.some(x => !x.e.isDraft)) d.status = 'approved';
  d.effectId = fx.find(x => x.collection === 'globalEffects' && !x.e.isDraft)?.e.id ?? null;
}
// Validates a directive's effect list (from the record/edit dialog) without changing the scenario. Rows with an
// id update that effect; rows without one are new; the directive's effects missing from the list are removed.
function readDirectiveEffects(sc, directiveId, list) {
  if (!Array.isArray(list)) fail(400, 'Effects must be a list.');
  if (list.length > 20) fail(400, 'A directive can carry at most 20 effects.');
  const own = directiveId == null ? [] : effectsOfDirective(sc, directiveId);
  const rows = list.map((item, i) => {
    const collection = EFFECT_COLLECTIONS[item?.kind] || fail(400, 'Each effect must be Global or Linked.');
    const id = item.id == null || item.id === '' ? null : int(item.id, 'Effect', 1, 1e9);
    if (id && !own.some(x => x.collection === collection && x.e.id === id)) fail(404, 'One of these effects no longer exists. Reload and try again.');
    const label = `Effect ${i + 1}`;
    const record = COLLECTIONS[collection].build(sc, { ...item, id, directiveId: null, isDraft: true, sources: collection === 'globalEffects' ? [] : item.sources });
    if (collection === 'globalEffects' && !(record.targetDomain === 'Resource' ? record.resourceIds : record.equipmentIds).length) fail(400, `${label}: choose what it changes.`);
    if (record.fromYear != null && record.toYear != null && record.toYear < record.fromYear) fail(400, `${label}: it must end in or after the year it starts.`);
    return { collection, id, record };
  });
  const kept = new Set(rows.filter(r => r.id).map(r => `${r.collection}:${r.id}`));
  const removed = own.filter(x => !kept.has(`${x.collection}:${x.e.id}`));
  // Linked effects must stay acyclic together, not only one at a time.
  const replaced = new Set([...rows, ...removed.map(x => ({ collection: x.collection, id: x.e.id }))].filter(r => r.id && r.collection === 'linkedEffects').map(r => r.id));
  assertAcyclic([...sc.linkedEffects.filter(e => !replaced.has(e.id)), ...rows.filter(r => r.collection === 'linkedEffects').map(r => r.record)]);
  return { rows, removed };
}
// Reads the status flag, ruling note and effects sent with a directive. Everything is validated first; the
// returned function makes the change, so a rejected request leaves the scenario untouched.
function readDirectiveRuling(sc, user, d, b, isNew) {
  const status = b.status === undefined ? d.status : DIRECTIVE_STATUSES.includes(b.status) ? b.status : fail(400, 'Unknown directive status.');
  const effects = b.effects === undefined ? null : readDirectiveEffects(sc, isNew ? null : d.id, b.effects);
  const note = b.note === undefined ? undefined : str(b.note, 'Note', 600, { required: false });
  // The result: what the ruling did in the simulation, written up by the academic team.
  const result = b.result === undefined ? undefined : str(b.result, 'Result', 1000, { required: false });
  const count = effects ? effects.rows.length : effectsOfDirective(sc, d.id).length;
  // Flagging "Effect applied" with no effects needs the academic team's confirmation (allowNoEffects).
  if (status === 'applied' && !count && !b.allowNoEffects) fail(400, 'Add at least one effect before flagging the directive "Effect applied".');
  return () => {
    if (effects) {
      for (const x of effects.removed) sc[x.collection] = sc[x.collection].filter(e => e !== x.e);
      for (const r of effects.rows) {
        const existing = r.id && sc[r.collection].find(e => e.id === r.id);
        if (existing) Object.assign(existing, r.record, { directiveId: d.id });
        else sc[r.collection].push({ id: sc.nextIds[r.collection]++, ...r.record, directiveId: d.id });
      }
    }
    // A directive's effects are live only while it is flagged "Effect applied"; otherwise they are drafts.
    for (const x of effectsOfDirective(sc, d.id)) x.e.isDraft = status !== 'applied';
    if (status !== d.status) {
      if (['approved', 'applied', 'rejected'].includes(status)) { d.reviewerId = user.id; d.ruledSession = sc.session.sessionNo; d.ruledUtc = new Date().toISOString(); }
      else if (status === 'review') d.reviewerId = user.id;
      logActivity(sc, user, status === 'rejected' ? 'muted' : 'info', `Flagged â€œ${d.title}â€ as ${STATUS_LABELS[status]}`, d.id);
      d.status = status;
    }
    if (note !== undefined) d.note = note;
    if (result !== undefined) d.result = result;
    d.appliedWithoutEffects = status === 'applied' && !effectsOfDirective(sc, d.id).length;
    if (effects && (effects.rows.length || effects.removed.length))
      logActivity(sc, user, 'muted', `Saved ${effects.rows.length} effect${effects.rows.length === 1 ? '' : 's'} for â€œ${d.title}â€${status === 'applied' ? '' : ' (not applied yet)'}`, d.id);
    settleDirective(sc, d);
  };
}

route('PUT', /^\/api\/s\/([a-z0-9-]+)\/session$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const b = await readJsonBody(req);
  const s = sc.session;
  if (b.year !== undefined) {
    const year = b.year === null || b.year === '' ? null : int(b.year, 'Year', 1, 9999);
    if (year !== null && !sc.years.some(y => y.year === year)) fail(400, 'Add that year in Dates first.');
    if (year !== s.year && year !== null) logActivity(sc, user, 'info', `${year > (s.year ?? 0) ? 'Advanced' : 'Moved'} the simulation to ${year}`);
    s.year = year;
    // Keep the in-game date inside the chosen year unless a date is also given.
    if (year !== null && b.date === undefined && (!s.date || stampYear(s.date) !== year)) s.date = sc.dates.find(d => d.year === year)?.stamp || `${year}-01-01T00:00`;
  }
  if (b.date !== undefined) s.date = b.date === null || b.date === '' ? null : stamp(b.date, 'In-game date');
  if (b.sessionNo !== undefined) s.sessionNo = int(b.sessionNo, 'Session number', 1, 999);
  store.saveScenario(params[0], sc); sendJson(res, 200, s);
});

route('GET', /^\/api\/s\/([a-z0-9-]+)\/directives$/, ({ res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  sendJson(res, 200, { directives: sc.directives });
});
route('POST', /^\/api\/s\/([a-z0-9-]+)\/directives$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const b = await readJsonBody(req);
  const fields = readDirective(sc, b);
  checkNewDirective(fields);
  checkSourceFiles(params[0], fields.sources);
  const d = { id: sc.nextIds.directives, ...fields, reviewers: fields.reviewers ?? [], cosigners: fields.cosigners ?? [],
    sources: fields.sources ?? [], references: fields.references ?? [], gameDate: fields.gameDate ?? null,
    status: 'submitted', submittedUtc: new Date().toISOString(), submittedBy: user.id, reviewerId: null, note: '', result: '', effectId: null, ruledSession: null, ruledUtc: null };
  // A directive can be recorded with its ruling and effects in one step.
  const commit = readDirectiveRuling(sc, user, d, b, true);
  sc.nextIds.directives++;
  sc.directives.push(d);
  logActivity(sc, user, 'info', `Recorded â€œ${d.title}â€ from ${countryNameOf(sc, d.countryId)}`, d.id);
  commit();
  store.saveScenario(params[0], sc); sendJson(res, 201, d);
});
// Correct a recorded directive (a misread clause, the wrong country). Its status and ruling are kept.
route('PUT', /^\/api\/s\/([a-z0-9-]+)\/directives\/(\d+)$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const d = findDirective(sc, params[1]);
  const b = await readJsonBody(req);
  const next = readDirective(sc, b, d.id);
  next.reviewers ??= d.reviewers ?? [];
  next.cosigners ??= d.cosigners ?? [];
  next.sources ??= d.sources ?? [];
  next.references ??= d.references ?? [];
  if (next.gameDate === undefined) next.gameDate = d.gameDate ?? null;
  checkSourceFiles(params[0], next.sources);
  const oldSources = (d.sources ?? []).map(x => x.fileName);
  const commit = readDirectiveRuling(sc, user, d, b, false);
  const changed = ['countryId', 'title', 'type', 'asks', 'showShares'].some(k => d[k] !== next[k]) || (d.gameDate ?? null) !== next.gameDate || JSON.stringify([d.clauses, d.cosignIds, d.authors, d.reviewers ?? [], d.cosigners ?? [], d.sources ?? [], d.references ?? []]) !== JSON.stringify([next.clauses, next.cosignIds, next.authors, next.reviewers, next.cosigners, next.sources, next.references]);
  Object.assign(d, next);
  if (changed) logActivity(sc, user, 'muted', `Corrected â€œ${d.title}â€`, d.id);
  commit();
  store.saveScenario(params[0], sc);
  dropUnusedSources(params[0], sc, oldSources);
  sendJson(res, 200, d);
});
route('DELETE', /^\/api\/s\/([a-z0-9-]+)\/directives\/(\d+)$/, ({ res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const d = findDirective(sc, params[1]);
  sc.directives = sc.directives.filter(x => x !== d);
  sc.directives.forEach(x => { if (x.references) x.references = x.references.filter(id => id !== d.id); });
  for (const c of Object.values(EFFECT_COLLECTIONS)) sc[c].forEach(e => { if (e.directiveId === d.id) e.directiveId = null; });
  logActivity(sc, user, 'muted', `Deleted â€œ${d.title}â€`, null);
  store.saveScenario(params[0], sc);
  dropUnusedSources(params[0], sc, (d.sources ?? []).map(x => x.fileName));
  sendJson(res, 200, { ok: true });
});
// Rulings without an effect: start review, approve (effect still to come), reject, reopen.
route('POST', /^\/api\/s\/([a-z0-9-]+)\/directives\/(\d+)\/ruling$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const d = findDirective(sc, params[1]);
  const b = await readJsonBody(req);
  const note = str(b.note, 'Note', 600, { required: false });
  const code = directiveCode(d.id);
  const ruled = () => { d.reviewerId = user.id; d.ruledSession = sc.session.sessionNo; d.ruledUtc = new Date().toISOString(); };
  if (b.action === 'review') {
    if (!['submitted', 'rejected'].includes(d.status)) fail(409, `${code} is already past review.`);
    d.status = 'review'; d.reviewerId = user.id;
    logActivity(sc, user, 'info', `Started reviewing â€œ${d.title}â€`, d.id);
  } else if (b.action === 'approve') {
    if (!['submitted', 'review'].includes(d.status)) fail(409, `${code} has already been ruled on.`);
    d.status = 'approved'; d.note = note; ruled();
    logActivity(sc, user, 'info', `Approved â€œ${d.title}â€ without an effect yet`, d.id);
  } else if (b.action === 'reject') {
    if (!['submitted', 'review', 'approved'].includes(d.status)) fail(409, `${code} cannot be rejected now; remove its effect first.`);
    d.status = 'rejected'; d.note = note; ruled();
    logActivity(sc, user, 'muted', `Rejected â€œ${d.title}â€${note ? `: ${note}` : ''}`, d.id);
  } else if (b.action === 'reopen') {
    if (d.status !== 'rejected') fail(409, `${code} is not rejected.`);
    d.status = 'review'; d.note = ''; d.reviewerId = user.id;
    logActivity(sc, user, 'info', `Reopened â€œ${d.title}â€`, d.id);
  } else fail(400, 'Unknown ruling.');
  store.saveScenario(params[0], sc); sendJson(res, 200, d);
});
// Award an effect: saves a global effect in one step, optionally linked to the directive it rules on.
// A draft is stored but not applied; applying it later goes through /effects/<id>/apply.
const effectSummary = (sc, e) => {
  const v = `${e.value > 0 ? '+' : e.value < 0 ? 'âˆ’' : ''}${Math.abs(e.value).toLocaleString('en-GB')}${e.valueMode === 'Percent' ? '%' : ''}`;
  const targets = (e.targetDomain === 'Resource' ? e.resourceIds.map(id => sc.resourceTypes.find(r => r.id === id)?.name) : e.equipmentIds.map(id => sc.equipment.find(x => x.id === id)?.name)).filter(Boolean).join(', ');
  const who = e.countryIds.length ? e.countryIds.map(id => countryNameOf(sc, id)).join(', ') : 'all countries';
  return `â€œ${e.name}â€ (${v} ${targets}) to ${who}`;
};
const markApplied = (sc, user, d, e, note) => {
  d.status = 'applied'; d.appliedWithoutEffects = false; d.effectId = e.id; d.reviewerId = user.id; d.ruledSession = sc.session.sessionNo; d.ruledUtc = new Date().toISOString();
  if (note !== undefined) d.note = note;
};
route('POST', /^\/api\/s\/([a-z0-9-]+)\/effects\/award$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const b = await readJsonBody(req);
  const d = b.directiveId ? findDirective(sc, b.directiveId) : null;
  if (d && d.status === 'applied') fail(409, `${directiveCode(d.id)} already has an effect. Edit or remove that effect instead.`);
  if (d && d.status === 'rejected') fail(409, `${directiveCode(d.id)} was rejected. Reopen it first.`);
  const built = COLLECTIONS.globalEffects.build(sc, { ...(b.effect || {}), directiveId: d?.id ?? null, isDraft: !!b.draft, sources: [] });
  const targets = built.targetDomain === 'Resource' ? built.resourceIds : built.equipmentIds;
  if (!targets.length) fail(400, 'Choose what the effect changes.');
  if (built.fromYear != null && built.toYear != null && built.toYear < built.fromYear) fail(400, 'The effect must end in or after the year it starts.');
  const e = { id: sc.nextIds.globalEffects++, ...built };
  sc.globalEffects.push(e);
  const note = b.note === undefined ? undefined : str(b.note, 'Note', 600, { required: false });
  if (d && !b.draft) markApplied(sc, user, d, e, note);
  else if (d && note !== undefined) d.note = note;
  logActivity(sc, user, b.draft ? 'muted' : e.value < 0 ? 'debuff' : 'buff', `${b.draft ? 'Saved a draft of' : 'Applied'} ${effectSummary(sc, e)}`, d?.id ?? null);
  store.saveScenario(params[0], sc); sendJson(res, 201, e);
});
// Applying a draft that belongs to a directive applies all of that directive's effects and flags it "Effect applied".
route('POST', /^\/api\/s\/([a-z0-9-]+)\/effects\/(\d+)\/apply$/, async ({ req, res, user, params }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const b = await readJsonBody(req);
  const collection = b.kind === 'Linked' ? 'linkedEffects' : 'globalEffects';
  const e = sc[collection].find(x => x.id === Number(params[1])) || fail(404, 'That effect no longer exists.');
  if (!e.isDraft) fail(409, 'This effect is already applied.');
  const d = e.directiveId ? sc.directives.find(x => x.id === e.directiveId) : null;
  if (d?.status === 'rejected') fail(409, `${directiveCode(d.id)} was rejected. Reopen it first.`);
  const all = d ? effectsOfDirective(sc, d.id) : [{ collection, e }];
  all.forEach(x => { x.e.isDraft = false; });
  if (d) { markApplied(sc, user, d, e); settleDirective(sc, d); }
  logActivity(sc, user, collection === 'linkedEffects' ? 'info' : e.value < 0 ? 'debuff' : 'buff',
    collection === 'linkedEffects' ? `Applied the linked effect â€œ${e.name}â€` : `Applied ${effectSummary(sc, e)}`, d?.id ?? null);
  store.saveScenario(params[0], sc); sendJson(res, 200, e);
});

// Directive sources. Uploaded on their own before the directive is saved; the saved directive lists them.
// Only the academic team can upload or read them: delegates never see directives.
function checkSourceFiles(slug, sources) {
  for (const x of sources ?? []) if (!fs.existsSync(path.join(store.sourcesDir(slug), x.fileName))) fail(400, `The file â€œ${x.name}â€ is missing on the server. Remove it and attach it again.`);
}
// Uploads that no directive picked up (a dialog closed without saving) are cleared after a day.
function sweepSources(slug, sc) {
  const dir = store.sourcesDir(slug);
  let files; try { files = fs.readdirSync(dir); } catch { return; }
  const used = new Set(sc.directives.flatMap(d => (d.sources || []).map(s => s.fileName)));
  const cutoff = Date.now() - 24 * 3600 * 1000;
  for (const f of files) {
    if (!SOURCE_RE.test(f) || used.has(f)) continue;
    try { if (fs.statSync(path.join(dir, f)).mtimeMs < cutoff) fs.rmSync(path.join(dir, f), { force: true }); } catch { /* already gone */ }
  }
}
route('POST', /^\/api\/s\/([a-z0-9-]+)\/sources$/, async ({ req, res, user, params, url }) => {
  const slug = params[0];
  const { sc } = scenarioContext(user, slug, { manage: true });
  const name = String(url.searchParams.get('name') || '').replace(/[\u0000-\u001f"\\/]/g, '').trim().slice(0, 160);
  const ext = path.extname(name).toLowerCase();
  if (!SOURCE_TYPES[ext]) fail(400, 'Attach an image (PNG, JPEG, WebP, GIF), a PDF, a Word, Excel or PowerPoint file, an OpenDocument file, or a text file.');
  const buf = await readBody(req, MAX_SOURCE);
  if (!buf.length) fail(400, 'The file is empty.');
  if (!sourceMatches(ext, buf)) fail(400, `â€œ${name}â€ does not look like a ${ext.slice(1).toUpperCase()} file.`);
  sweepSources(slug, sc);
  const fileName = `src_${crypto.randomBytes(8).toString('hex')}${ext}`;
  fs.mkdirSync(store.sourcesDir(slug), { recursive: true });
  fs.writeFileSync(path.join(store.sourcesDir(slug), fileName), buf);
  sendJson(res, 201, { fileName, name, size: buf.length });
});
route('GET', /^\/api\/s\/([a-z0-9-]+)\/sources\/(src_[0-9a-f]{16}\.[a-z0-9]{2,5})$/, ({ res, user, params, url }) => {
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const file = path.join(store.sourcesDir(params[0]), params[1]);
  if (!fs.existsSync(file)) fail(404, 'File not found.');
  const ext = path.extname(params[1]);
  const name = sc.directives.flatMap(d => d.sources || []).find(x => x.fileName === params[1])?.name || params[1];
  const inline = SOURCE_INLINE.has(ext) && url.searchParams.get('download') !== '1';
  res.writeHead(200, { 'Content-Type': SOURCE_TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'private, max-age=3600',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}` });
  fs.createReadStream(file).pipe(res);
});
function cleanMapSession(sc, input) {
  if (!input || !Array.isArray(input.declarations) || !Array.isArray(input.wars) ||
      !input.recognitions || typeof input.recognitions !== 'object' || Array.isArray(input.recognitions)) fail(400, 'Invalid map session.');
  const country = id => refCheck(sc, 'countries', int(id, 'Country', 1, 1e9), 'Country');
  const day = value => {
    const d = new Date(value + 'T00:00:00Z');
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(+d) || d.toISOString().slice(0,10) !== value) fail(400, 'Choose a valid declaration date.');
    return value;
  };
  const end = (date, value) => {
    if (value == null) return {};
    const endDate = day(value);
    if (date && endDate < date) fail(400, 'The end date must be on or after the declaration date.');
    return { endDate };
  };
  // Each pair can have several dated conflicts, provided their active periods do not overlap.
  const checkPeriods = (records, key, message) => {
    const latest = new Map();
    for (const record of [...records].sort((a,b) => (a.date || '').localeCompare(b.date || ''))) {
      const k = key(record), previous = latest.get(k);
      if (previous && (!previous.endDate || !record.date || previous.endDate > record.date || previous.date === record.date)) fail(400, message);
      latest.set(k, record);
    }
  };
  const declarations = input.declarations.map(d => ({ country: country(d.country), date: day(d.date) }));
  const wars = input.wars.map(w => {
    const [a,b] = [country(w.a), country(w.b)].sort((x,y) => x-y);
    if (a === b) fail(400, 'Choose two different countries.');
    const date = day(w.date);
    return { a, b, date, ...end(date, w.endDate) };
  });
  if (new Set(declarations.map(d => d.country)).size !== declarations.length) fail(400, 'This declaration already exists.');
  checkPeriods(wars, w => w.a + ':' + w.b, 'A war between these countries is already recorded for this period.');
  const recognitions = {};
  for (const [id, list] of Object.entries(input.recognitions)) {
    if (!Array.isArray(list) || list.length > 300) fail(400, 'Invalid recognition list.');
    const records = list.map(v => {
      if (typeof v === 'string') return str(v, 'Recognizing country', 100);
      if (!v || typeof v !== 'object' || Array.isArray(v)) fail(400, 'Invalid recognition record.');
      const name = str(v.name, 'Recognizing country', 100);
      const date = v.date == null ? null : day(v.date);
      // Existing recognition lists contain names without dates. Their dates may remain unknown.
      if (!date && !v.endDate) return name;
      return { name, date, ...end(date, v.endDate) };
    });
    const unique = [...new Set(records)];
    checkPeriods(unique.map(v => typeof v === 'string' ? { name: v, date: null } : v), r => r.name, 'This recognition is already recorded for this period.');
    recognitions[country(id)] = unique;
  }
  return { version: sc.mapSession.version + 1, declarations, wars, recognitions };
}

route('PUT', /^\/api\/s\/([a-z0-9-]+)\/map-session$/, async ({ req, res, user, params }) => {
  const b = await readJsonBody(req);
  const slug = params[0];
  const { sc } = scenarioContext(user, slug, { manage: true });
  if (b.version !== sc.mapSession.version) fail(409, 'Map session changed. Refresh and try again.');
  const mapSession = cleanMapSession(sc, b.session);
  const updated = { ...sc, mapSession };
  if (b.backup) {
    const snap = b.backup;
    if (b.revision !== sc.revision) fail(409, 'Scenario changed. Reopen Session before restoring.');
    if (snap.format !== 'crisis-hub-map-v1' || snap.slug !== slug || !Array.isArray(snap.markers) || !Array.isArray(snap.borders)) fail(400, 'Choose a map backup for this scenario.');
    updated.markers = snap.markers.map(m => ({ id: int(m.id, 'Marker ID', 1, 1e9), ...COLLECTIONS.markers.build(sc, m) }));
    if (new Set(updated.markers.map(m => m.id)).size !== updated.markers.length) fail(400, 'Duplicate marker ID.');
    updated.nextIds = { ...sc.nextIds, markers: updated.markers.reduce((next,m) => Math.max(next,m.id + 1), sc.nextIds.markers) };
    const bases = sc.mapLayers.filter(l => l.type === 'Base');
    if (snap.borders.length !== bases.length || new Set(snap.borders.map(l => l.id)).size !== bases.length) fail(400, 'Backup base maps differ.');
    const replacements = new Map();
    for (const record of snap.borders) {
      const layer = bases.find(l => l.id === record.id && l.fileName === record.fileName);
      if (!layer || !Array.isArray(record.paint)) fail(400, 'Backup base maps differ.');
      const copy = { ...layer, paint: [], paintRedo: [] };
      let last = 0;
      for (const edit of record.paint) {
        const id = int(edit.id, 'Border edit ID', last + 1, 1e9);
        if (!['state','province','import','transfer','freehand','recolor','reset-transfers'].includes(edit.kind)) fail(400, 'Unknown border edit.');
        copy.paint = buildPaint(sc, copy, edit, id - 1, true).paint;
        last = id;
      }
      copy.paintVersion = Math.max(last, layer.paintVersion || 0) + 1;
      replacements.set(layer.id, copy);
    }
    updated.mapLayers = sc.mapLayers.map(l => replacements.get(l.id) || l);
  }
  store.saveScenario(slug, updated);
  sendJson(res, 200, { mapSession, revision: updated.revision, ...(b.backup ? { markers: updated.markers, mapLayers: updated.mapLayers } : {}) });
});
function buildPaint(sc, layer, b, version, replay = false) {
  const paint = [...(layer.paint || [])];
  const validCountry = id => sc.countries.some(c => c.id === id) || (replay && Number.isInteger(id) && id > 0 && id < sc.nextIds.countries);
  let action;
  if (b.kind === 'undo') {
    if (!paint.length) fail(400, 'There is no edit to undo.');
    paint.pop();
  } else if (b.kind === 'reset-transfers') {
    action = { kind: 'reset-transfers', id: version + 1 };
    paint.push(action);
  } else if (b.kind === 'import') {
    if (!Array.isArray(b.regions) || !b.regions.length || b.regions.length > 5000) fail(400, 'Choose a boundary file with 1 to 5000 regions.');
    const regions = b.regions.map(r => {
      if (!r || !['state', 'province'].includes(r.kind) || !Array.isArray(r.rings) || !r.rings.length) fail(400, 'Each region needs a type and boundary rings.');
      const rings = r.rings.map(ring => {
        if (!Array.isArray(ring) || ring.length < 3) fail(400, 'Invalid boundary ring.');
        return ring.map(p => {
          if (!Array.isArray(p) || p.length !== 2) fail(400, 'Invalid boundary coordinate.');
          return p.map(n => int(n, 'Map coordinate', 0, 10000));
        });
      });
      if (r.color !== undefined && !/^#[0-9a-f]{6}$/i.test(r.color)) fail(400, 'Choose a valid region color.');
      const country = sc.countries.find(c => c.id === r.countryId) || (r.country && sc.countries.find(c => sameName(c.name, r.country)));
      const countryId = replay && r.countryId != null && validCountry(r.countryId) ? r.countryId : country?.id;
      if (!r.country && r.countryId != null && !countryId) fail(400, 'Choose a scenario country for the region.');
      return { kind: r.kind, name: str(r.name, 'Region name', 100), country: str(r.country || country?.name, 'Country', 120, { required: false }), ...(countryId ? { countryId } : {}), ...(r.state ? { state: str(r.state, 'State', 100) } : {}), rings, ...(r.color ? { color: r.color } : {}) };
    });
    action = { kind: 'import', id: version + 1, regions };
    paint.push(action);
  } else {
    if (!validCountry(b.countryId)) fail(400, 'Choose a scenario country.');
    action = { id: version + 1, countryId: b.countryId, kind: b.kind };
    if (b.color !== undefined) {
      if (typeof b.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(b.color)) fail(400, 'Choose a valid paint color.');
      action.color = b.color;
    }
    if (b.kind === 'freehand' && b.width !== undefined) {
      if (!Number.isFinite(b.width) || b.width <= 0 || b.width > 10000) fail(400, 'Invalid brush size.');
      action.width = b.width;
    }
    if (b.kind === 'recolor') {
      if (!action.color) fail(400, 'Choose a valid paint color.');
    } else if (b.kind === 'transfer') {
      const records = currentBoundaryRecords(boundarySets([layer], sc)[layer.fileName], paint);
      const hierarchy = boundaryHierarchy(records);
      const state = hierarchy.states.find(r => r.key === b.region);
      if (state) action.regions = state.members.map(r => r.key);
      else if (!records.some(r => r.key === b.region)) fail(400, 'Choose a state or province.');
      action.region = b.region;
    } else {
      if (!['state', 'province', 'freehand'].includes(b.kind)) fail(400, 'Unknown painting tool.');
      if (b.kind === 'freehand' && b.clip !== undefined) {
        // Brush selections are immutable snapshots of normalized polygon geometry.
        if (typeof b.clip !== 'string' || b.clip.length > 750000 || !b.clip.length) fail(400, 'Invalid brush selection.');
        const rings = b.clip.trim().split('Z');
        if (rings.pop() !== '' || !rings.length || rings.some(value => {
          const ring = value.trim();
          if (!ring.startsWith('M')) return true;
          const points = ring.slice(1).split(' ');
          return points.length < 3 || points.some(point => {
            const axes = point.split(',');
            return axes.length !== 2 || axes.some(axis => !/^\d{1,5}$/.test(axis) || Number(axis) > 10000);
          });
        })) fail(400, 'Invalid brush selection.');
        action.clip = b.clip;
      }
      if (b.kind !== 'freehand') action.name = str(b.name, 'Region name', 100);
      if (!Array.isArray(b.points) || b.points.length < 3 || b.points.length > 4096) fail(400, 'Draw a border with 3 to 4096 points.');
      action.points = b.points.map(p => {
        if (!Array.isArray(p) || p.length !== 2) fail(400, 'Invalid border point.');
        return p.map(n => int(n, 'Map coordinate', 0, 10000));
      });
      const area = action.points.reduce((sum, [x, y], i, points) => {
        const [nx, ny] = points[(i + 1) % points.length];
        return sum + x * ny - nx * y;
      }, 0);
      if (!area && !action.width) fail(400, 'Draw a border enclosing an area.');
    }
    paint.push(action);
  }
  return { paint, action };
}
route('POST', /^\/api\/s\/([a-z0-9-]+)\/layers\/(\d+)\/paint$/, async ({ req, res, user, params }) => {
  const b = await readJsonBody(req);
  const { sc } = scenarioContext(user, params[0], { manage: true });
  const layer = sc.mapLayers.find(l => l.id === Number(params[1]) && l.type === 'Base');
  if (!layer) fail(404, 'Base map not found.');
  const version = layer.paintVersion || 0;
  if (b.version !== version || b.fileName !== layer.fileName) fail(409, 'This map changed. Refresh before editing again.');
  let paint = [...(layer.paint || [])], redo = [...(layer.paintRedo || [])], action;
  if (b.kind === 'undo') {
    if (!paint.length) fail(400, 'There is no edit to undo.');
    redo.push(paint.pop());
  } else if (b.kind === 'redo') {
    if (!redo.length) fail(400, 'There is no edit to redo.');
    // Revalidate a saved action against current countries and region definitions.
    const edit = redo.pop();
    ({ paint, action } = buildPaint(sc, { ...layer, paint }, edit, edit.id - 1, true));
  } else {
    ({ paint, action } = buildPaint(sc, layer, b, version));
    redo = [];
  }
  const updated = { ...layer, paint, paintRedo: redo, paintVersion: version + 1 };
  const previous = sc.mapLayers;
  const revision = sc.revision;
  sc.mapLayers = previous.map(l => l === layer ? updated : l);
  try { store.saveScenario(params[0], sc); }
  catch (error) { sc.mapLayers = previous; sc.revision = revision; throw error; }
  sendJson(res, 200, { action, paint, redo, version: updated.paintVersion });
});
route('POST', /^\/api\/s\/([a-z0-9-]+)\/layers$/, async ({ req, res, user, params, url }) => {
  const slug = params[0];
  const { sc } = scenarioContext(user, slug, { manage: true });
  const year = int(url.searchParams.get('year'), 'Year', 1, 9999);
  const type = url.searchParams.get('type');
  if (!LAYER_TYPES.includes(type)) fail(400, 'Unknown layer type.');
  if (!sc.years.some(y => y.year === year)) fail(400, 'Create the year before uploading its layers.');
  const buf = await readBody(req, MAX_UPLOAD);
  const ext = sniffImage(buf);
  if (!ext || IMAGE_TYPES[(req.headers['content-type'] || '').split(';')[0]] === undefined) fail(400, 'Upload a PNG, JPEG, WebP or GIF image.');
  const fileName = `${year}_${type.toLowerCase()}_${crypto.randomBytes(5).toString('hex')}${ext}`;
  fs.mkdirSync(store.uploadsDir(slug), { recursive: true });
  fs.writeFileSync(path.join(store.uploadsDir(slug), fileName), buf);
  const existing = sc.mapLayers.find(l => l.year === year && l.type === type);
  let layer;
  if (existing) {
    const old = existing.fileName;
    existing.fileName = fileName;
    if (type === 'Base') { existing.paint = []; existing.paintRedo = []; existing.paintVersion = (existing.paintVersion || 0) + 1; }
    layer = existing; removeUpload(slug, sc, old);
  }
  else { layer = { id: sc.nextIds.mapLayers++, year, type, fileName, offsetX: 0, offsetY: 0, scale: 1, opacity: 1 }; sc.mapLayers.push(layer); }
  store.saveScenario(slug, sc); sendJson(res, 200, layer);
});
route('GET', /^\/api\/s\/([a-z0-9-]+)\/uploads\/([A-Za-z0-9._-]+)$/, ({ res, user, params }) => {
  const { entry, sc } = scenarioContext(user, params[0]);
  const layer = sc.mapLayers.find(l => l.fileName === params[1]) || fail(404, 'Image not found.');
  const year = sc.years.find(y => y.year === layer.year);
  if (!canManage(user, entry) && !year?.isPublic) fail(404, 'Image not found.');
  const file = path.join(store.uploadsDir(params[0]), path.basename(layer.fileName));
  if (!fs.existsSync(file)) fail(404, 'Image file is missing.');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'private, max-age=3600' });
  fs.createReadStream(file).pipe(res);
});

// ---------------------------------------------------------------- static files
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.resolve(PUBLIC_DIR, '.' + rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

// One handler serves both the public site (localhost / domain) and the management site
// (manage.localhost / manage.domain); the front-end picks its mode from the host name.
const handler = async (req, res) => {
  securityHeaders(res);
  res.secureCookies = isHttps(req); // read by auth.mjs when it sets the session cookie
  const url = new URL(req.url, 'http://localhost');
  try {
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') fail(405, 'Method not allowed.');
      return serveStatic(req, res, url.pathname);
    }
    // Mutations require a custom header, which cross-site forms cannot send.
    if (req.method !== 'GET' && req.headers['x-crisis-hub'] !== '1') fail(403, 'Missing request header.');
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.pattern.exec(url.pathname);
      if (!m) continue;
      const { session, user } = currentUser(req);
      return await r.handler({ req, res, url, session, user, params: m.slice(1) });
    }
    fail(404, 'Not found.');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) sendJson(res, status, { error: status === 500 ? 'The server could not complete the request.' : e.message });
    else res.end();
  }
};

// Without HOST, listen on both loopback addresses: browsers may resolve localhost and
// manage.localhost to either 127.0.0.1 or ::1.
const listenHosts = process.env.HOST ? [process.env.HOST] : ['127.0.0.1', '::1'];
const servers = [];
let announced = false;
for (const host of listenHosts) {
  const server = http.createServer(handler);
  servers.push(server);
  server.on('error', e => {
    if (host === '::1' && listenHosts.length > 1) return; // No IPv6 loopback: IPv4 is enough.
    console.error(`Cannot listen on ${host}:${PORT}: ${e.message}`);
    process.exit(1);
  });
  server.listen(PORT, host, () => {
    if (announced) return;
    announced = true;
    console.log(`Public site:  http://localhost:${PORT}/`);
    console.log(`Manage site:  http://manage.localhost:${PORT}/`);
    console.log(`Data folder:  ${store.DATA_DIR}`);
    const noPw = accounts().users.filter(u => !u.password).map(u => u.username);
    if (noPw.length) console.log(`Accounts without a password (run set-password.cmd): ${noPw.join(', ')}`);
    if (!accounts().users.length) console.log('No accounts yet: set CH_ADMIN_PASSWORD (see .env.example) and restart to create the first administrator.');
  });
}

// Stop cleanly on SIGTERM (container update) or SIGINT. Every write is synchronous and atomic,
// so closing the listeners and open connections is all that is needed.
let stopping = false;
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received, stopping.`);
  for (const s of servers) { s.close(); s.closeAllConnections(); }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));






