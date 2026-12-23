// Sample scenario for the Administration Port Rework mock-ups.
// Shapes follow ch-source/data/scenarios/<slug>/scenario.json. Values are illustrative only.
window.MOCK = {
  scenario: { slug: 'preview', name: 'Feature preview', revision: 42 },
  settings: { title: 'MUN Crisis Hub', coverage: 'Administrator-defined geography' },
  years: [
    { year: 1960, isPublic: true },
    { year: 1961, isPublic: true },
    { year: 1962, isPublic: false }
  ],
  dates: [
    { stamp: '1960-01-01T00:00', year: 1960, isPublic: true, markers: 3 },
    { stamp: '1960-06-15T09:00', year: 1960, isPublic: true, markers: 1 },
    { stamp: '1961-03-02T00:00', year: 1961, isPublic: true, markers: 2 },
    { stamp: '1961-10-27T18:30', year: 1961, isPublic: true, markers: 0 },
    { stamp: '1962-01-01T00:00', year: 1962, isPublic: false, markers: 0 }
  ],
  countries: [
    { id: 4, name: 'Britain', hasPassword: true, passwordRevision: 3 },
    { id: 1, name: 'Egypt', hasPassword: true, passwordRevision: 1 },
    { id: 6, name: 'France', hasPassword: false, passwordRevision: 0 },
    { id: 7, name: 'Israel', hasPassword: true, passwordRevision: 2 },
    { id: 2, name: 'USA', hasPassword: true, passwordRevision: 1 },
    { id: 5, name: 'USSR', hasPassword: false, passwordRevision: 0 }
  ],
  categories: [
    { id: 1, name: 'Armour', showTotal: true },
    { id: 2, name: 'Aircraft', showTotal: true },
    { id: 3, name: 'Warships', showTotal: false }
  ],
  equipment: [
    { id: 1, name: 'Main battle tank', group: 'Army', unit: 'tanks', categoryId: 1, plans: 4 },
    { id: 2, name: 'Armoured personnel carrier', group: 'Army', unit: 'vehicles', categoryId: 1, plans: 3 },
    { id: 3, name: 'Infantry division', group: 'Army', unit: 'divisions', categoryId: 0, plans: 6 },
    { id: 4, name: 'Jet fighter', group: 'Air force', unit: 'aircraft', categoryId: 2, plans: 5 },
    { id: 5, name: 'Strategic bomber', group: 'Air force', unit: 'aircraft', categoryId: 2, plans: 2 },
    { id: 6, name: 'Destroyer', group: 'Navy', unit: 'ships', categoryId: 3, plans: 3 },
    { id: 7, name: 'Aircraft carrier', group: 'Navy', unit: 'ships', categoryId: 3, plans: 2 }
  ],
  resourceTypes: [
    { id: 1, name: 'Money', unit: '$', incomeLabel: 'GDP / revenue', usageLabel: 'Government spending / usage' },
    { id: 2, name: 'Oil', unit: 'barrels', incomeLabel: 'Annual extraction / imports', usageLabel: 'Annual usage / exports' },
    { id: 3, name: 'Iron', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 4, name: 'Coal', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 5, name: 'Natural Gas', unit: 'm³', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 6, name: 'Food', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 7, name: 'Copper', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 8, name: 'Tungsten', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 9, name: 'Aluminum', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' },
    { id: 10, name: 'Rubber', unit: 'tonnes', incomeLabel: 'Annual production / imports', usageLabel: 'Annual usage / exports' }
  ],
  mapLayers: [
    { type: 'Base', label: 'Base map', fileName: 'demo_1960_base.png', file: 'assets/layer-base.png', opacity: 1 },
    { type: 'Territory', label: 'Territory', fileName: 'demo_1960_territory.png', file: 'assets/layer-territory.png', opacity: 0.85 },
    { type: 'Topography', label: 'Topography', fileName: 'demo_1960_topography.png', file: 'assets/layer-topography.png', opacity: 0.6 },
    { type: 'Logistics', label: 'Logistics', fileName: 'demo_1960_logistics.png', file: 'assets/layer-logistics.png', opacity: 1 }
  ],
  // Stock Management, per country id
  plans: {
    1: [
      { equipmentId: 1, startYear: 1960, startingStock: 420, annualRaw: 60 },
      { equipmentId: 3, startYear: 1960, startingStock: 9, annualRaw: 1 },
      { equipmentId: 4, startYear: 1960, startingStock: 110, annualRaw: 24 },
      { equipmentId: 6, startYear: 1960, startingStock: 6, annualRaw: 0 }
    ]
  },
  resourcePlans: {
    1: [
      { resourceId: 1, startYear: 1960, startingStock: 3800000000, annualIncome: 1250000000, annualUsage: 1100000000 },
      { resourceId: 2, startYear: 1960, startingStock: 42000000, annualIncome: 21000000, annualUsage: 18500000 },
      { resourceId: 6, startYear: 1960, startingStock: 2100000, annualIncome: 4300000, annualUsage: 4600000 }
    ]
  },
  individualEffects: {
    1: [
      { name: 'Soviet arms deal', equipmentId: 1, stage: 1, kind: 'Percent', value: 25, fromYear: 1960, toYear: 1962 },
      { name: 'Pilot shortage', equipmentId: 4, stage: 2, kind: 'Flat', value: -8, fromYear: 1961, toYear: null }
    ]
  },
  stockOverrides: {
    1: [ { equipmentId: 1, year: 1961, amount: 510 } ]
  },
  globalEffects: [
    { name: 'Western arms embargo', description: 'Restricts exports of heavy armour to the region.', stage: 1, valueMode: 'Percent', value: -30, fromYear: 1960, toYear: 1961, targets: ['Main battle tank', 'Armoured personnel carrier'], countries: ['Egypt', 'Israel'] },
    { name: 'Jet engine breakthrough', description: 'Faster fighter production after a turbine design shared between allies.', stage: 2, valueMode: 'Percent', value: 15, fromYear: 1961, toYear: null, targets: ['Jet fighter'], countries: ['Britain', 'France', 'USA'] },
    { name: 'Canal closure', description: 'Shipping detour raises oil usage for everyone.', stage: 1, valueMode: 'Flat', value: -2500000, fromYear: 1960, toYear: 1960, targets: ['Oil'], countries: [] }
  ],
  linkedEffects: [
    { name: 'Armour fuel demand', description: 'Tanks in service burn oil every year.', affects: 'Oil', sources: [{ text: '−1,200 × Main battle tank', sub: 'stockpile · stage 2' }], years: 'All years', countries: 'All' },
    { name: 'Shipbuilding steel', description: '', affects: 'Iron', sources: [{ text: '−4,500 × Destroyer', sub: 'deviance · stage 1' }, { text: '−18,000 × Aircraft carrier', sub: 'deviance · stage 1' }], years: '1960 – …', countries: 'Britain, USA' }
  ]
};
