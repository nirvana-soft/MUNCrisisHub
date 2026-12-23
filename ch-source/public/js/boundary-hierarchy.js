// Administrative names identify geography; political ownership is stored separately in paint history.
export function fileRegions(records, id = 0) {
  return (records || []).map((r, i) => ({ ...r, key: `${id}:${i}` }));
}

const countryKey = r => r.country || String(r.countryId || '');
const sameCountry = (a, b) => countryKey(a) === countryKey(b) || (a.countryId && a.countryId === b.countryId);

function contains(rings, [x, y]) {
  let inside = false;
  for (const ring of rings || []) {
    let [px, py] = ring.at(-1);
    for (const [nx, ny] of ring) {
      if ((ny > y) !== (py > y) && x < (px - nx) * (y - ny) / (py - ny) + nx) inside = !inside;
      px = nx; py = ny;
    }
  }
  return inside;
}

// Older imports can have standalone state polygons and provinces without a named parent.
function parentState(province, definitions) {
  const ring = (province.rings || []).reduce((largest, r) => r.length > largest.length ? r : largest, []);
  if (!ring.length) return;
  const center = ring.reduce(([x, y], p) => [x + p[0] / ring.length, y + p[1] / ring.length], [0, 0]);
  const samples = ring.filter((_, i) => i % Math.max(1, Math.ceil(ring.length / 24)) === 0)
    .map(([x, y]) => [(x + center[0]) / 2, (y + center[1]) / 2]);
  let best, bestScore = samples.length / 2;
  for (const state of definitions) {
    if (state.name === state.country || (countryKey(province) && !sameCountry(province, state))) continue;
    const score = samples.filter(point => contains(state.rings, point)).length;
    if (score > bestScore) { best = state; bestScore = score; }
  }
  return best;
}

export function boundaryHierarchy(records) {
  const actualProvinces = records.filter(r => r.kind === 'province');
  const definitions = records.filter(r => r.kind === 'state');
  const provinces = actualProvinces.map(province => {
    if (province.state) return province;
    const parent = parentState(province, definitions);
    return parent ? { ...province, state: parent.name, country: province.country || parent.country, countryId: province.countryId || parent.countryId } : province;
  });
  // Legacy country-only boundary sets remain usable until detailed provinces are imported.
  const detailed = [...provinces];
  for (const r of definitions) {
    if (!detailed.some(p => sameCountry(p, r))) provinces.push({ ...r, kind: 'province', state: r.name });
  }
  const groups = new Map();
  for (const province of provinces) {
    const name = province.state || province.country || province.name;
    const identity = JSON.stringify([countryKey(province), name]);
    if (!groups.has(identity)) groups.set(identity, { kind: 'state', name, country: province.country, countryId: province.countryId, members: [] });
    groups.get(identity).members.push(province);
  }
  const states = [...groups.values()].map(state => ({ ...state, key: `state:${state.members[0].key}` }));
  return { provinces, states };
}

export function currentBoundaryRecords(boundaries, edits = []) {
  const imported = edits.findLast(p => p.kind === 'import');
  return fileRegions(imported?.regions || boundaries, imported?.id || 0).concat(
    edits.filter(p => p.kind === 'state' || p.kind === 'province').map(p => ({
      key: p.id, kind: p.kind, name: p.name, state: p.state, rings: [p.points], countryId: p.countryId
    }))
  );
}

