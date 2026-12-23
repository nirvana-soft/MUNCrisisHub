// Logistics projection, used by the logistics register.
//
// For each year after a plan's start year:
//   step 1  = base + Σ stage-1 percent × base + Σ stage-1 flat        (base = annual production,
//   step 2  = step1 + Σ stage-2 percent × step1 + Σ stage-2 flat        or income − usage for resources)
//   step 3  = Σ stockpile effects (flat, or percent of the previous stock)
//   stock   = previous stock + step 2 + step 3, unless an override replaces the year's stock.
// Global effects apply to the countries they target (none selected = all countries).
// Linked effects take their value from other assets in the same year: each source adds
//   factor × (source stock or deviance), as a flat amount or a percent, at stage 1, 2 or 3 (stockpile).
// The server keeps linked effects acyclic, so each asset can be projected on demand.

export const isActive = (e, year) => (e.fromYear == null || year >= e.fromYear) && (e.toYear == null || year <= e.toYear);
const appliesTo = (e, countryId) => !e.countryIds?.length || e.countryIds.includes(countryId);
const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function applyStage(base, effects) {
  let pct = 0, flat = 0;
  const lines = effects.map(e => {
    const delta = e.mode === 'Percent' ? base * e.value / 100 : e.value;
    if (e.mode === 'Percent') pct += e.value; else flat += e.value;
    return { ...e, delta };
  });
  return { value: base + base * pct / 100 + flat, lines };
}

function staticEffects(logistics, domain, targetId, year) {
  const list = [];
  if (domain === 'Equipment') {
    for (const e of logistics.individualEffects) if (e.equipmentId === targetId && isActive(e, year))
      list.push({ name: e.name, stage: e.stage, mode: e.kind, value: e.value, scope: 'Country' });
  }
  for (const e of logistics.globalEffects) {
    if (e.targetDomain !== domain || !isActive(e, year)) continue;
    const ids = domain === 'Equipment' ? e.equipmentIds : e.resourceIds;
    if (!ids.includes(targetId)) continue;
    if (!appliesTo(e, logistics.countryId)) continue;
    list.push({ name: e.name, stage: e.stage, mode: e.valueMode, value: e.value, scope: 'Global', effectId: e.id });
  }
  return list;
}

const engines = new WeakMap();
function engineFor(logistics) {
  if (!engines.has(logistics)) engines.set(logistics, createEngine(logistics));
  return engines.get(logistics);
}

function createEngine(L) {
  const linked = (L.linkedEffects || []).filter(e => appliesTo(e, L.countryId));
  const states = new Map();
  const busy = new Set();

  function state(domain, id) {
    const key = `${domain}:${id}`;
    if (!states.has(key)) {
      const isEq = domain === 'Equipment';
      const plan = isEq ? L.plans.find(p => p.equipmentId === id) : L.resourcePlans.find(p => p.resourceId === id);
      const base = !plan ? 0 : isEq ? plan.annualRaw : plan.annualIncome - plan.annualUsage;
      const overrides = isEq ? L.stockOverrides.filter(o => o.equipmentId === id) : L.resourceOverrides.filter(o => o.resourceId === id);
      states.set(key, { key, domain, id, plan, base, overrides, rows: new Map(), last: null, previous: null });
    }
    return states.get(key);
  }

  // A source's value in `year`: its stock, or its change since the previous year. 0 without data.
  function sourceValue(src, year) {
    const key = `${src.domain}:${src.id}`;
    if (busy.has(key)) return { value: 0, note: 'circular' };
    const row = rowAt(src.domain, src.id, year);
    if (!row) return { value: 0, note: 'no plan' };
    if (row.beforeStart) return { value: 0, note: `starts ${row.startYear}` };
    return { value: src.measure === 'Stock' ? row.stock : (row.change ?? 0), note: null };
  }

  // One effect line per source: value = factor × source value; stage 3 = stockpile.
  // Older records kept stage/mode on the effect, so those are the fallbacks.
  function linkedEffects(s, year) {
    const list = [];
    for (const e of linked) {
      if (e.targetDomain !== s.domain || e.targetId !== s.id || !isActive(e, year)) continue;
      for (const src of e.sources) {
        const v = sourceValue(src, year);
        const stage = src.stage ?? (e.targetMeasure === 'Stock' ? 3 : e.stage ?? 1);
        list.push({ name: e.name, stage, mode: src.mode ?? e.valueMode ?? 'Flat', value: src.factor * v.value, scope: 'Linked', effectId: e.id, target: stage === 3 ? 'Stock' : 'Deviance',
          detail: `${nf.format(src.factor)} × ${src.label || src.domain} ${src.measure === 'Stock' ? 'stock' : 'change'} (${v.note || nf.format(v.value)})` });
      }
    }
    return list;
  }

  function step(s, year) {
    const ov = s.overrides.find(o => o.year === year)?.amount;
    if (year === s.plan.startYear) {
      const stock = ov ?? s.plan.startingStock;
      s.rows.set(year, { year, isStart: true, previous: null, stock, planned: s.plan.startingStock, override: ov ?? null, step1: null, step2: null, step3: null, base: null });
      s.previous = stock; s.last = year;
      return;
    }
    busy.add(s.key);
    let links;
    try { links = linkedEffects(s, year); } finally { busy.delete(s.key); }
    const effects = [...staticEffects(L, s.domain, s.id, year), ...links.filter(l => l.target === 'Deviance')];
    const s1 = applyStage(s.base, effects.filter(e => e.stage === 1));
    const s2 = applyStage(s1.value, effects.filter(e => e.stage === 2));
    const s3lines = links.filter(l => l.target === 'Stock').map(l => ({ ...l, delta: l.mode === 'Percent' ? s.previous * l.value / 100 : l.value }));
    const s3 = { value: s3lines.reduce((sum, l) => sum + l.delta, 0), lines: s3lines };
    const previous = s.previous;
    const planned = previous + s2.value + s3.value;
    const stock = ov ?? planned;
    s.rows.set(year, { year, isStart: false, previous, base: s.base, step1: s1, step2: s2, step3: s3, planned, override: ov ?? null, stock, change: stock - previous });
    s.previous = stock; s.last = year;
  }

  // Returns the row for `year`, { beforeStart, startYear } before the plan starts, or null without a plan.
  function rowAt(domain, id, year) {
    const s = state(domain, id);
    if (!s.plan) return null;
    if (year < s.plan.startYear) return { beforeStart: true, startYear: s.plan.startYear };
    while (s.last === null || s.last < year) step(s, s.last === null ? s.plan.startYear : s.last + 1);
    return s.rows.get(year);
  }
  return { rowAt };
}

// Source labels are display-only; pass names so reports read "Tanks stock" rather than ids.
export function labelLinkedSources(logistics, nameOf) {
  for (const e of logistics.linkedEffects || []) for (const s of e.sources) s.label = nameOf(s.domain, s.id);
}

export const equipmentRow = (logistics, equipmentId, year) => engineFor(logistics).rowAt('Equipment', equipmentId, year);
export const resourceRow = (logistics, resourceId, year) => engineFor(logistics).rowAt('Resource', resourceId, year);
