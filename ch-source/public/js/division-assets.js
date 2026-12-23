const key = r => (r.domain || 'Equipment') + ':' + r.assetId;

// Older deployments have a single strength percentage. Partial deployments
// record the actual quantity of every asset that was issued to them.
export function divisionAllocation(division, type) {
  const amounts = new Map(division.allocations?.map(r => [key(r), r.quantity]));
  return (type?.requirements || []).map(r => ({
    ...r,
    quantity: division.allocations
      ? Math.min(r.quantity, amounts.get(key(r)) || 0)
      : Math.ceil(r.quantity * division.strength / 100)
  }));
}

export function allocatedDivision(division, type, allocations) {
  const holdings = divisionAllocation({...division, allocations}, type);
  const fulfillment = type.requirements.reduce((sum, r, i) => sum + holdings[i].quantity / r.quantity, 0);
  return {...division, allocations: holdings, strength: Math.round(10000 * fulfillment / type.requirements.length) / 100};
}

// Allocate each asset independently. Sequential allocation fills the earliest
// divisions first, even when a different asset runs out before the others.
export function planDivisions(type, strength, count, available, mode) {
  const targets = divisionAllocation({strength}, type);
  const shortages = targets.flatMap(r => {
    const stock = available.get(key(r)) || 0;
    return stock < r.quantity * count ? [{...r, needed: r.quantity * count, available: stock}] : [];
  });
  if (!shortages.length || !mode) return {shortages};
  const allocations = Array.from({length: count}, (_, i) => targets.map(r => {
    const total = Math.min(r.quantity * count, available.get(key(r)) || 0);
    const quantity = mode === 'even'
      ? Math.floor(total / count) + Number(i < total % count)
      : Math.max(0, Math.min(r.quantity, total - i * r.quantity));
    return {...r, quantity};
  }));
  return {shortages, allocations};
}
