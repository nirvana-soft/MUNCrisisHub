// Sample scenario for the 03 Workbench branch mock-ups (crisis committee preview).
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
  ,
  // ---------- Crisis committee additions (preview only)
  // The simulation clock the academic team advances between committee sessions.
  session: { date: '1961-10-27T18:30', year: 1961, years: [1960, 1961, 1962], submissionsOpen: true, sessionNo: 3 },
  team: [
    { initials: 'AK', role: 'Academic lead' },
    { initials: 'RS', role: 'Academic' },
    { initials: 'CH', role: 'Chair' }
  ],
  // Directives written by delegates. status: submitted → review → approved (needs effect) → applied, or rejected.
  directives: [
    { id: 'D-014', countryId: 1, title: 'Helwan steelworks expansion', type: 'Industrial', status: 'submitted', submitted: '18:05', cosign: ['USSR'],
      clauses: ['Doubles blast-furnace capacity at Helwan with Soviet engineering support.', 'Redirects 120,000 tonnes of iron ore a year from export to domestic steel.', 'Assigns the new steel to tank hull production from 1962.'],
      asks: 'Higher armour production from 1962.', suggest: { target: 'Main battle tank', mode: 'Percent', value: 20, stage: 1, from: 1962, to: null } },
    { id: 'D-013', countryId: 5, title: 'Aswan credit line', type: 'Economic', status: 'submitted', submitted: '17:58', cosign: ['Egypt'],
      clauses: ['Extends a 400 million dollar credit to Egypt at 2.5% interest.', 'Repayment in cotton and rice over twelve years.'],
      asks: 'Money transfer to Egypt; food income for the USSR.', suggest: { target: 'Money', mode: 'Flat', value: 400000000, stage: 1, from: 1961, to: 1961 } },
    { id: 'D-012', countryId: 6, title: 'Mirage production line at Bordeaux', type: 'Industrial', status: 'review', submitted: '17:31', cosign: ['Israel'], reviewer: 'RS',
      clauses: ['Opens a second final-assembly line for jet fighters.', 'Trains 300 additional technicians through the Air Ministry.', 'Offers export slots to co-signatories.'],
      asks: 'Higher jet fighter production for France.', suggest: { target: 'Jet fighter', mode: 'Percent', value: 18, stage: 1, from: 1962, to: null } },
    { id: 'D-011', countryId: 7, title: 'Negev irrigation programme', type: 'Industrial', status: 'review', submitted: '17:12', cosign: [], reviewer: 'AK',
      clauses: ['Builds a national water carrier to irrigate 40,000 hectares.', 'Funds the works from the 1961 development budget.'],
      asks: 'More food production; one-off cost in money.', suggest: { target: 'Food', mode: 'Percent', value: 10, stage: 1, from: 1962, to: null } },
    { id: 'D-010', countryId: 4, title: 'Avon turbine licence', type: 'Industrial', status: 'applied', submitted: '16:40', cosign: ['France', 'USA'], reviewer: 'AK',
      clauses: ['Licenses the Avon turbine design to allied manufacturers.', 'Shares tooling for jet fighter engines.'],
      asks: 'Faster fighter production for the three signatories.', effect: 'Jet engine breakthrough' },
    { id: 'D-009', countryId: 2, title: 'Mediterranean carrier group', type: 'Military', status: 'approved', submitted: '16:22', cosign: ['Britain'], reviewer: 'RS',
      clauses: ['Moves a carrier group to the eastern Mediterranean.', 'Requests port access in Malta.'],
      asks: 'Ruled realistic; the team still has to set its oil cost.', suggest: { target: 'Oil', mode: 'Flat', value: -1500000, stage: 1, from: 1962, to: null } },
    { id: 'D-008', countryId: 1, title: 'Canal toll increase', type: 'Economic', status: 'applied', submitted: '15:50', cosign: [], reviewer: 'AK',
      clauses: ['Raises Suez Canal transit tolls by 12%.'], asks: 'More state revenue.', effect: 'Canal toll revenue' },
    { id: 'D-007', countryId: 5, title: 'Tank exports to Egypt', type: 'Military', status: 'rejected', submitted: '15:31', cosign: ['Egypt'], reviewer: 'CH',
      clauses: ['Transfers 200 tanks from Soviet reserves.'], asks: 'Tanks for Egypt.', note: 'Duplicates D-003, which already covers this transfer.' }
  ],
  // Effects awarded from directives (shown alongside the existing global effects).
  awarded: [
    { name: 'Canal toll revenue', directive: 'D-008', target: 'Money', mode: 'Percent', value: 8, stage: 1, fromYear: 1961, toYear: null, countries: ['Egypt'] }
  ],
  // Projected 1961 figures after all effects, with change against 1960. Illustrative only.
  standings: [
    { countryId: 4, money: 9200000000, moneyD: 310000000, oil: 61000000, oilD: -4200000, tanks: 1180, tanksD: 40, fighters: 640, fightersD: 96, buffs: 1, debuffs: 0 },
    { countryId: 1, money: 3950000000, moneyD: 150000000, oil: 44500000, oilD: 2500000, tanks: 510, tanksD: 90, fighters: 134, fightersD: 24, buffs: 2, debuffs: 2 },
    { countryId: 6, money: 7100000000, moneyD: 220000000, oil: 18000000, oilD: -1900000, tanks: 940, tanksD: 35, fighters: 470, fightersD: 71, buffs: 1, debuffs: 0 },
    { countryId: 7, money: 1300000000, moneyD: 60000000, oil: 2100000, oilD: -300000, tanks: 380, tanksD: -12, fighters: 96, fightersD: 8, buffs: 0, debuffs: 1 },
    { countryId: 2, money: 51000000000, moneyD: 1900000000, oil: 940000000, oilD: 12000000, tanks: 6800, tanksD: 420, fighters: 3900, fightersD: 510, buffs: 1, debuffs: 0 },
    { countryId: 5, money: 38000000000, moneyD: 1200000000, oil: 720000000, oilD: 30000000, tanks: 9100, tanksD: 610, fighters: 3300, fightersD: 300, buffs: 0, debuffs: 0 }
  ],
  // Activity during the current session.
  feed: [
    { time: '18:14', who: 'AK', kind: 'buff', text: 'Applied “Jet engine breakthrough” (+15% Jet fighter) to Britain, France and USA', ref: 'D-010' },
    { time: '17:46', who: 'RS', kind: 'info', text: 'Started reviewing the Mirage production line', ref: 'D-012' },
    { time: '17:20', who: 'CH', kind: 'muted', text: 'Rejected “Tank exports to Egypt”: duplicates D-003', ref: 'D-007' },
    { time: '16:58', who: 'AK', kind: 'buff', text: 'Applied “Canal toll revenue” (+8% Money) to Egypt', ref: 'D-008' },
    { time: '16:30', who: 'AK', kind: 'info', text: 'Advanced the simulation to 1961', ref: '' }
  ]
};
