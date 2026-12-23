// One-time migration: HistoAtlas v1.12 (Blazor + SQLite) App_Data -> JSON data folder.
// Usage: node tools/migrate-histoatlas.mjs <path-to-histoatlas-folder> [--force]
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2];
const force = process.argv.includes('--force');
if (!source) { console.error('Usage: node tools/migrate-histoatlas.mjs <histoatlas-folder> [--force]'); process.exit(1); }
const appData = path.join(path.resolve(source), 'App_Data');
const dataDir = path.join(root, 'data');
if (fs.existsSync(path.join(dataDir, 'accounts.json')) && !force) {
  console.error('data/accounts.json already exists. Re-run with --force to overwrite the migrated data.');
  process.exit(1);
}

const bool = v => Number(v) === 1;
const num = v => (v === null || v === undefined ? null : Number(v));
const text = v => (v === null || v === undefined || v === 'None' ? null : String(v));
const write = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
};
const all = (db, sql) => { try { return db.prepare(sql).all(); } catch { return []; } };

// ---- Accounts -----------------------------------------------------------
const adb = new DatabaseSync(path.join(appData, 'accounts.sqlite'), { readOnly: true });
const users = all(adb, 'SELECT * FROM Users ORDER BY Id').map(u => ({
  id: Number(u.Id), username: u.Username, role: u.Role === 'SiteAdmin' ? 'SiteAdmin' : 'User',
  password: null,
  // The original hashing parameters are not recoverable, so the legacy hash is kept for reference only.
  legacyPassword: { salt: u.Salt, hash: u.Hash, source: 'histoatlas-v1.12' }
}));
const countryCredentials = all(adb, 'SELECT * FROM CountryCredentials').map(c => ({
  name: c.Name, revision: Number(c.Revision), password: null,
  // Encrypted with ASP.NET Data Protection; kept verbatim, cannot be used by this server.
  legacyProtected: c.ProtectedPassword
}));
adb.close();
write(path.join(dataDir, 'accounts.json'), {
  nextUserId: Math.max(0, ...users.map(u => u.id)) + 1, users, countryCredentials
});

// ---- Scenarios ----------------------------------------------------------
const catalog = JSON.parse(fs.readFileSync(path.join(appData, 'scenarios', 'catalog.json'), 'utf8'));
let defaultSlug = '';
try { defaultSlug = fs.readFileSync(path.join(appData, 'scenarios', 'default-scenario.txt'), 'utf8').trim(); } catch {}
const outCatalog = { defaultSlug, scenarios: [] };

for (const entry of catalog) {
  const slug = entry.Slug;
  outCatalog.scenarios.push({
    slug, name: entry.Name, description: entry.Description || '', createdUtc: entry.CreatedUtc,
    creatorUserId: Number(entry.CreatorUserId) || 0,
    managerUserIds: (entry.ManagerUserIds || []).map(Number),
    visitorUserIds: (entry.VisitorUserIds || []).map(Number)
  });
  const dir = path.join(appData, 'scenarios', slug);
  const dbFile = path.join(dir, 'scenario.sqlite');
  if (!fs.existsSync(dbFile)) continue;
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const settings = {};
  for (const s of all(db, 'SELECT * FROM Settings')) settings[s.Key] = s.Value;
  const markerCountries = all(db, 'SELECT * FROM MapMarkerCountries');
  const geTargets = (table, col) => effectId => all(db, `SELECT ${col} AS v FROM ${table} WHERE EffectId=${Number(effectId)}`).map(r => Number(r.v));
  const sc = {
    revision: 1,
    settings: { title: settings.title || entry.Name, coverage: settings.coverage || '' },
    years: all(db, 'SELECT * FROM Years ORDER BY Year').map(y => ({ year: Number(y.Year), isPublic: bool(y.IsPublic) })),
    dates: all(db, 'SELECT * FROM TimelineDates ORDER BY Stamp').map(d => ({ stamp: d.Stamp, year: Number(d.Year), isPublic: bool(d.IsPublic) })),
    countries: all(db, 'SELECT * FROM Countries ORDER BY Id').map(c => ({ id: Number(c.Id), name: c.Name })),
    markers: all(db, 'SELECT * FROM MapMarkers ORDER BY Id').map(m => ({
      id: Number(m.Id), stamp: m.Stamp, endStamp: text(m.EndStamp), icon: m.Icon, title: m.Title,
      description: m.Description || '', x: Number(m.X), y: Number(m.Y), isPublic: bool(m.IsPublic),
      countryRestricted: bool(m.CountryRestricted),
      countryIds: markerCountries.filter(r => Number(r.MarkerId) === Number(m.Id)).map(r => Number(r.CountryId))
    })),
    categories: all(db, 'SELECT * FROM Categories ORDER BY Id').map(c => ({ id: Number(c.Id), name: c.Name, showTotal: bool(c.ShowTotal) })),
    equipment: all(db, 'SELECT * FROM Equipment ORDER BY Id').map(e => ({ id: Number(e.Id), name: e.Name, group: e.GroupName, unit: e.Unit, categoryId: Number(e.CategoryId) || 0 })),
    plans: all(db, 'SELECT * FROM Plans').map(p => ({ countryId: Number(p.CountryId), equipmentId: Number(p.EquipmentId), startYear: Number(p.StartYear), startingStock: Number(p.StartingStock), annualRaw: Number(p.AnnualRaw) })),
    individualEffects: all(db, 'SELECT * FROM IndividualEffects ORDER BY Id').map(e => ({
      id: Number(e.Id), countryId: Number(e.CountryId), equipmentId: Number(e.EquipmentId), name: e.Name,
      stage: Number(e.Stage), kind: e.Kind === 'Flat' ? 'Flat' : 'Percent', value: Number(e.Value),
      fromYear: num(e.FromYear), toYear: num(e.ToYear)
    })),
    globalEffects: all(db, 'SELECT * FROM GlobalEffects ORDER BY Id').map(e => ({
      id: Number(e.Id), name: e.Name, stage: Number(e.Stage), targetKind: e.TargetKind,
      valueMode: e.ValueMode === 'Flat' ? 'Flat' : 'Percent', value: Number(e.Percent),
      fromYear: num(e.FromYear), toYear: num(e.ToYear), description: e.Description || '',
      targetDomain: e.TargetDomain === 'Resource' ? 'Resource' : 'Equipment',
      equipmentIds: geTargets('GlobalEffectTargets', 'EquipmentId')(e.Id),
      resourceIds: geTargets('GlobalEffectResourceTargets', 'ResourceId')(e.Id),
      countryIds: geTargets('GlobalEffectCountryTargets', 'CountryId')(e.Id),
      sources: all(db, `SELECT * FROM GlobalEffectSources WHERE EffectId=${Number(e.Id)}`).map(s => ({ countryId: Number(s.CountryId), equipmentId: Number(s.EquipmentId) }))
    })),
    resourceTypes: all(db, 'SELECT * FROM ResourceTypes ORDER BY Id').map(r => ({ id: Number(r.Id), name: r.Name, unit: r.Unit, incomeLabel: r.IncomeLabel, usageLabel: r.UsageLabel })),
    resourcePlans: all(db, 'SELECT * FROM ResourcePlans').map(p => ({ countryId: Number(p.CountryId), resourceId: Number(p.ResourceId), startYear: Number(p.StartYear), startingStock: Number(p.StartingStock), annualIncome: Number(p.AnnualIncome), annualUsage: Number(p.AnnualUsage) })),
    resourceOverrides: all(db, 'SELECT * FROM ResourceOverrides').map(o => ({ countryId: Number(o.CountryId), resourceId: Number(o.ResourceId), year: Number(o.Year), amount: Number(o.Amount) })),
    stockOverrides: all(db, 'SELECT * FROM StockOverrides').map(o => ({ countryId: Number(o.CountryId), equipmentId: Number(o.EquipmentId), year: Number(o.Year), amount: Number(o.Amount) })),
    mapLayers: all(db, 'SELECT * FROM MapLayers ORDER BY Id').map(l => ({ id: Number(l.Id), year: Number(l.Year), type: l.Type, fileName: l.FileName, offsetX: Number(l.OffsetX), offsetY: Number(l.OffsetY), scale: Number(l.Scale), opacity: Number(l.Opacity) }))
  };
  // Keep identity counters ahead of every id ever issued (sqlite_sequence), so deleted ids are never reused.
  const seq = {}; for (const r of all(db, 'SELECT * FROM sqlite_sequence')) seq[r.name] = Number(r.seq);
  const next = (table, list) => Math.max(seq[table] || 0, 0, ...list.map(x => x.id)) + 1;
  sc.nextIds = {
    countries: next('Countries', sc.countries), markers: next('MapMarkers', sc.markers),
    categories: next('Categories', sc.categories), equipment: next('Equipment', sc.equipment),
    individualEffects: next('IndividualEffects', sc.individualEffects), globalEffects: next('GlobalEffects', sc.globalEffects),
    resourceTypes: next('ResourceTypes', sc.resourceTypes), mapLayers: next('MapLayers', sc.mapLayers)
  };
  db.close();
  const outDir = path.join(dataDir, 'scenarios', slug);
  write(path.join(outDir, 'scenario.json'), sc);
  const uploads = path.join(dir, 'uploads');
  if (fs.existsSync(uploads)) {
    fs.mkdirSync(path.join(outDir, 'uploads'), { recursive: true });
    for (const f of fs.readdirSync(uploads)) fs.copyFileSync(path.join(uploads, f), path.join(outDir, 'uploads', f));
  }
  console.log(`Scenario "${slug}": ${sc.countries.length} countries, ${sc.markers.length} markers, ${sc.mapLayers.length} map layers, ${sc.resourceTypes.length} resource types.`);
}
write(path.join(dataDir, 'scenarios', 'catalog.json'), outCatalog);
console.log(`Accounts: ${users.length} users, ${countryCredentials.length} country credentials. Done.`);
