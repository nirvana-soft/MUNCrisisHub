// JSON-file persistence. All mutations go through this module, are applied to the
// in-memory copy and written atomically (temp file + rename) before success is reported.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA_DIR = process.env.CH_DATA_DIR
  ? path.resolve(process.env.CH_DATA_DIR)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

const SCENARIO_DIR = path.join(DATA_DIR, 'scenarios');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const CATALOG_FILE = path.join(SCENARIO_DIR, 'catalog.json');

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw new Error(`Cannot read ${file}: ${e.message}`); }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

let accounts = readJson(ACCOUNTS_FILE, { nextUserId: 1, users: [], countryCredentials: [] });
let catalog = readJson(CATALOG_FILE, { defaultSlug: '', scenarios: [] });
const scenarios = new Map();

export const getAccounts = () => accounts;
export const getCatalog = () => catalog;
export function saveAccounts() { writeJson(ACCOUNTS_FILE, accounts); }
export function saveCatalog() { writeJson(CATALOG_FILE, catalog); }

export const scenarioDir = slug => path.join(SCENARIO_DIR, slug);
export const uploadsDir = slug => path.join(SCENARIO_DIR, slug, 'uploads');
// Directive sources (attached images and documents). Kept apart from uploads: only the academic team may read them.
export const sourcesDir = slug => path.join(SCENARIO_DIR, slug, 'sources');

const DEPLOYED_DIVISIONS = ['Infantry Divisions', 'X Divisions', 'Y Divisions'];
const deployedDivision = (id, name) => ({ id, name, assetType: 'Troops', group: 'Deployed', unit: 'divisions', categoryId: 0 });

export function emptyScenario(title) {
  return {
    mapSession: { version: 0, declarations: [], wars: [], recognitions: {} },
    mapCountryAliases: {},
    revision: 1, settings: { title, coverage: '' }, years: [], dates: [], countries: [], cabinets: [], markers: [], divisionTypes: [], deployments: [],
    categories: [], equipment: DEPLOYED_DIVISIONS.map((name, index) => deployedDivision(index + 1, name)), plans: [], individualEffects: [], globalEffects: [], linkedEffects: [],
    resourceTypes: [
      { id: 1, name: 'Money', unit: '$', incomeLabel: 'GDP / revenue', usageLabel: 'Government spending / usage' },
      { id: 2, name: 'Oil', unit: 'barrels', incomeLabel: 'Annual extraction / imports', usageLabel: 'Annual usage / exports' },
      { id: 3, name: 'Food', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual consumption / exports' }
    ],
    resourcePlans: [], resourceOverrides: [], stockOverrides: [], mapLayers: [],
    // Allocations: the delegate positions (e.g. a minister or a committee seat) and the country each belongs to.
    allocations: [],
    // Crisis committee: the simulation clock, delegates' directives and the academic team's activity log.
    session: { year: null, date: null, submissionsOpen: true, sessionNo: 1 }, directives: [], activity: [],
    nextIds: { cabinets: 1, countries: 1, markers: 1, divisionTypes: 1, deployments: 1, categories: 1, equipment: DEPLOYED_DIVISIONS.length + 1, individualEffects: 1, globalEffects: 1, linkedEffects: 1, resourceTypes: 4, mapLayers: 1, directives: 1, allocations: 1 }
  };
}

// Upgrade the legacy manpower register while keeping every existing equipment ID,
// stock plan, override and effect reference. New divisions start with zero stock.
export function upgradeTroops(data) {
  const legacy = data.equipment.filter(a => a.assetType == null && a.unit === 'personnel' &&
    ['Manpower', 'Deployed Troops'].includes(a.group));
  if (!legacy.length) return false;
  for (const asset of legacy) {
    asset.assetType = 'Troops';
    asset.group = 'Garrison';
  }
  for (const category of data.categories) {
    if (category.name === 'Deployed Troops' && legacy.some(a => a.categoryId === category.id)) category.name = 'Garrison Personnel';
  }
  const startYear = data.session?.year ?? Math.min(...data.years.map(y => y.year));
  data.nextIds.equipment = Math.max(data.nextIds.equipment || 1, 1 + Math.max(0, ...data.equipment.map(a => a.id)));
  for (const name of DEPLOYED_DIVISIONS) {
    if (data.equipment.some(a => a.name === name && a.countryId == null)) continue;
    const id = data.nextIds.equipment++;
    data.equipment.push(deployedDivision(id, name));
    if (Number.isFinite(startYear)) {
      for (const country of data.countries) data.plans.push({ countryId: country.id, equipmentId: id, startYear, startingStock: 0, annualRaw: 0 });
    }
  }
  return true;
}

// Fills collections and id counters added after a scenario file was written (or archived).
function normalize(data, slug) {
  const empty = emptyScenario(slug);
  for (const [k, v] of Object.entries(empty)) if (data[k] === undefined) data[k] = v;
  for (const k of Object.keys(empty.nextIds)) {
    if (data.nextIds[k] === undefined) data.nextIds[k] = 1 + Math.max(0, ...(data[k] || []).map(r => Number(r.id) || 0));
  }
  upgradeTroops(data);
  return data;
}

export function getScenario(slug) {
  if (!SLUG_RE.test(slug) || !catalog.scenarios.some(s => s.slug === slug)) return null;
  if (!scenarios.has(slug)) {
    const data = readJson(path.join(scenarioDir(slug), 'scenario.json'), null) || emptyScenario(slug);
    scenarios.set(slug, normalize(data, slug));
  }
  return scenarios.get(slug);
}

export function saveScenario(slug, data) {
  data.revision = (data.revision || 0) + 1;
  writeJson(path.join(scenarioDir(slug), 'scenario.json'), data);
  scenarios.set(slug, data);
}

export function replaceScenario(slug, data) { scenarios.delete(slug); saveScenario(slug, normalize(data, slug)); }

export function deleteScenarioFiles(slug) {
  scenarios.delete(slug);
  if (SLUG_RE.test(slug)) fs.rmSync(scenarioDir(slug), { recursive: true, force: true });
}
