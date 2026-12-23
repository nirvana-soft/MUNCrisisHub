// Troops use the same stock projection and effect IDs as equipment.
export const assetType = asset => asset.assetType === 'Troops' ? 'Troops' : 'Equipment';
export const assetAvailable = (asset, countryId) => !!asset && (asset.countryId == null || asset.countryId === countryId);
export const assetsFor = (sc, type, countryId) => (type === 'Resource' ? sc.resourceTypes : sc.equipment.filter(a => assetType(a) === type && !(type === 'Troops' && a.group === 'Deployed')))
  .filter(a => countryId == null || assetAvailable(a, countryId));
export const assetGroups = (assets, type) => {
  const groups = new Map(type === 'Troops' ? [['Garrison', []]] : []);
  for (const asset of assets) {
    const group = type === 'Troops' ? (asset.group === 'Deployed' ? 'Deployed' : 'Garrison') : asset.group;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(asset);
  }
  return [...groups];
};
// A global or linked effect can refer to a country-exclusive asset. Only applicable
// targets and sources are included in that country's projection and public view.
export function countryAssetEffects(sc, countryId, kind) {
  const available = (domain, id) => assetAvailable((domain === 'Resource' ? sc.resourceTypes : sc.equipment).find(a => a.id === id), countryId);
  const effects = sc[kind].filter(e => !e.countryIds?.length || e.countryIds.includes(countryId));
  if (kind === 'globalEffects') return effects.map(e => ({ ...e,
    equipmentIds: e.equipmentIds.filter(id => available('Equipment', id)),
    resourceIds: e.resourceIds.filter(id => available('Resource', id))
  })).filter(e => e.equipmentIds.length || e.resourceIds.length);
  return effects.filter(e => available(e.targetDomain, e.targetId))
    .map(e => ({ ...e, sources: e.sources.filter(s => available(s.domain, s.id)) })).filter(e => e.sources.length);
}
