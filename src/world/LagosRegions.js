/**
 * LagosRegions.js
 * ---------------------------------------------------------------------------
 * Single source of truth for the 1,300m x 1,300m Lagos Open World spanning
 * ALL 5 Historic IBILE Divisions of Lagos State (Ikeja, Badagry, Ikorodu,
 * Lagos Island, Epe) across 10 Iconic Real-World Lagos Districts, famous
 * markets (Balogun/Idumota, Computer Village, Oshodi, Mile 12, Alaba Int'l,
 * Tejuosho), crowd densities, and real Lagos traffic Hold-Ups ("Go-Slow")!
 *
 * Grid Mapping (12 cols x 12 rows, 68m step, city x/z in [-408..+408]):
 *   MAINLAND NORTH (r = 0..5, z < 0):
 *     • Epe / Ibeju-Lekki        (r 0..2, c 0..2)  — Epe Division (Rural)
 *     • Ojo / Alaba Int'l Market (r 3..5, c 0..2)  — Badagry Division (Electronics Hub)
 *     • Ikeja & Computer Village (r 0..2, c 3..5)  — Ikeja Division (State Capital & Tech)
 *     • Yaba / Surulere          (r 3..5, c 3..5)  — Lagos Mainland (Tejuosho & Tech Hub)
 *     • Oshodi / Mushin          (r 0..5, c 6..8)  — Ikeja Division (Dense Ghetto & Go-Slow)
 *     • Ikorodu / Mile 12 Market (r 0..5, c 9..11) — Ikorodu Division (Wholesale Food Market)
 *
 *   ISLAND & ETI-OSA SOUTH (r = 6..11, z >= 0):
 *     • Lagos Island / Balogun   (r 6..8, c 0..2)  — Lagos Island Division (Mega Market & CBD)
 *     • Victoria Island (VI)     (r 9..11, c 0..2) — Eti-Osa (GTA Glass Skyscrapers)
 *     • Lekki Phase 1            (r 6..11, c 3..5) — Eti-Osa (First-Class Estates)
 *     • Banana Island / Ikoyi    (r 6..11, c 6..11)— Eti-Osa (Restricted Billionaire Enclave)
 */

export const LAGOS_MAP_CONFIG = {
  gridCols:  12,
  gridRows:  12,
  blockSize: 54,
  roadWidth: 14,
  step:      68,     // blockSize + roadWidth
  cityHalf:  415,    // 12 * 68 / 2 + 7 = 415m -> 830m x 830m city grid
  worldSize: 1300,   // 1,300m x 1,300m full playable Lagos terrain
  shoreZ:    432,    // Marina seawall & Lagos Lagoon shoreline
};

export const LANDMARK_POSITIONS = {
  nationalTheatre:  { x: -490, z: -34,  radius: 36 },
  necomHouse:       { x:  490, z: 170,  halfW: 16, halfD: 16 },
  lekkiBridge:      { x:    0, z: 550,  deckLen: 220, deckW: 15 },
  pedestrianBridge: { x:    0, z: -34,  span: 19.6 },
};

/**
 * Physical manned security gatehouses controlling entry into Banana Island (SE).
 * Positioned strictly OUTSIDE the x=0 & z=0 main highways (at z=8.4 and x=8.4)
 * so the perimeter wall NEVER cuts into any road or causes road cutouts!
 */
export const BANANA_ISLAND_GATES = [
  { id: 'north_gate', label: 'Banana Island North Causeway Gate', x: 68,  z: 8.4, rotY: 0 },
  { id: 'west_gate',  label: 'Banana Island Ikoyi Gate',          x: 8.4, z: 68,  rotY: Math.PI / 2 },
];

export const BANANA_ISLAND_PASS_COST = 150000;

export const MAINLAND_DISTRICTS = ['epe', 'alaba', 'ikeja', 'yaba', 'oshodi', 'mile12'];
export const ISLAND_OPEN_DISTRICTS = ['lagos_island', 'vi', 'lekki'];
export const ALL_DISTRICT_IDS = [...MAINLAND_DISTRICTS, ...ISLAND_OPEN_DISTRICTS, 'banana_island'];

/**
 * Real-world 2026 Lagos transport options (NO instant teleporting!).
 */
export const LAGOS_TRANSPORT_MODES = [
  {
    id: 'okada',
    name: 'Okada (Bike)',
    icon: '🏍️',
    tagline: 'Weaves through Mainland Go-Slow · BANNED on Island, VI, Lekki & Banana Island',
    baseFare: 300,
    farePer100m: 60,
    speed: 25,
    vehicleType: 'okada',
    allowedRegions: [...MAINLAND_DISTRICTS],
    banReason: 'LASG Okada Ban! Commercial bikes are banned on Lagos Island, VI, Lekki Phase 1 & Banana Island.',
    driverNames: ['Musa (Bajaj)', 'Sadiq (Boxer)', 'Chukwudi (Okada)'],
    chatter: [
      'Hold tight o! We dey weave pass Oshodi go-slow!',
      'Sharp sharp, no hold-up fit stop Okada!',
      'Mind your leg near gutter! Mainland express!',
    ],
  },
  {
    id: 'danfo',
    name: 'Danfo Bus',
    icon: '🚌',
    tagline: 'Iconic yellow Lagos bus · Cheap citywide · BANNED from Banana Island',
    baseFare: 500,
    farePer100m: 70,
    speed: 19,
    vehicleType: 'danfo',
    allowedRegions: [...MAINLAND_DISTRICTS, ...ISLAND_OPEN_DISTRICTS],
    banReason: 'Commercial Danfo buses are banned from entering Banana Island Estate.',
    driverNames: ['Baba Tunde (Danfo)', 'Kazeem (Oshodi Line)', 'Oga Segun (Balogun)'],
    chatter: [
      'Oshodi! Balogun! CMS! Enter with your change o!',
      'Conductor, collect money from back seat!',
      'Hold-up dey front, make we follow service lane!',
    ],
  },
  {
    id: 'bolt',
    name: 'Bolt Ride',
    icon: '🚗',
    tagline: 'AC Sedan · All 10 Lagos districts (Gate Pass needed for Banana Island)',
    baseFare: 2200,
    farePer100m: 260,
    speed: 26,
    vehicleType: 'bolt',
    allowedRegions: [...ALL_DISTRICT_IDS],
    banReason: null,
    driverNames: ['Emeka (Toyota Corolla)', 'Damilola (Honda Civic)', 'Yusuf (Hyundai)'],
    chatter: [
      'Good day boss! AC is on full blast — hope hold-up no too tight.',
      'Checking Google Maps to dodge Balogun & Oshodi traffic...',
      'Smooth ride straight to your destination.',
    ],
  },
  {
    id: 'uber',
    name: 'Uber Comfort',
    icon: '🚘',
    tagline: 'Executive SUV · Fastest VIP ride across all 10 Lagos districts',
    baseFare: 3500,
    farePer100m: 380,
    speed: 31,
    vehicleType: 'uber',
    allowedRegions: [...ALL_DISTRICT_IDS],
    banReason: null,
    driverNames: ['Chidi (Lexus RX 350)', 'Femi (Toyota Prado)', 'Ibrahim (Mercedes GLE)'],
    chatter: [
      'Welcome to Uber Comfort! VIP express across Lagos.',
      'Executive clearance ready for Island boulevards.',
      'Sit back — smooth ride ahead.',
    ],
  },
];

/** Helper to construct consistent district entries */
function makeDistrict(cfg) {
  return cfg;
}

export const LAGOS_REGIONS = {
  epe: makeDistrict({
    id: 'epe',
    tierId: 'rural',
    archTier: 'rural',
    division: 'Epe Division (IBILE)',
    name: 'Epe / Ibeju-Lekki',
    tier: 'Rural Outskirts',
    shortLabel: 'EPE · RURAL OUTSKIRTS',
    badgeColor: '#6D4C41',
    accentColor: '#D7CCC8',
    spawn: { x: -272, z: -272, yaw: 0 },
    market: { name: 'Epe Fish & Farm Market', specialty: 'Fresh lagoon fish, plantain, cassava & garri' },
    crowdDensity: 0.28,
    trafficJamLevel: 0.12,
    description: 'Peaceful riverine outskirts of Epe Division: dusty red laterite earth roads, plantain & banana groves, bungalows, wood carts & Band E power.',
    access: {
      level: 'open',
      badge: 'OPEN ACCESS',
      requirement: 'Open to all citizens, Okadas, Danfos, Bolt & Uber.',
    },
    roads: {
      surface: 'laterite_dirt',
      maintained: 'Unpaved dusty red laterite tracks',
      hasPotholes: false,
      hasGutters: false,
      hasKerbs: false,
      hasMarkings: false,
      hasTrafficLights: false,
      hasOverheadWires: true,
    },
    water: {
      system: 'Community Wells & Hand Pumps',
      indoorTaps: false, geePeeTanks: false, communityBoreholes: true, kegCostNaira: 50,
      summary: 'Fetch water with yellow jerrycans at community wells (₦50/keg)',
    },
    power: {
      band: 'Band E', disco: 'Ikeja / Eko Rural Feeder', hoursPerDay: '4–6 hrs/day',
      uptimeRatio: 0.22, tariffPerKwh: 42, alwaysPowered: false, generatorCulture: 'Lanterns & small petrol gens',
    },
    npcs: {
      archetypes: ['Farmer', 'Fisherman', 'Okada Rider', 'Market Mama', 'Water Fetcher'],
      agberoRisk: 'Low', securityLevel: 'Community Vigilante',
      behavior: 'Warm unhurried greetings; fresh fish & farm produce',
    },
    housing: {
      homeType: 'Rural Bungalow / Compound', annualRentMin: 150000, annualRentMax: 450000,
      serviceCharge: 0, agentFeePct: 0.10, buyPriceMin: 3000000, buyPriceMax: 12000000,
      rentDisplay: '₦150K – ₦450K / yr', buyDisplay: '₦3M – ₦12M',
      paymentStyle: 'Yearly cash to Baale / Landlord',
    },
  }),

  alaba: makeDistrict({
    id: 'alaba',
    tierId: 'ghetto',
    archTier: 'market_hub',
    division: 'Badagry Division (IBILE)',
    name: 'Ojo / Alaba Int’l Market',
    tier: 'Electronics Mega-Market',
    shortLabel: 'ALABA INT’L · BADAGRY DIV',
    badgeColor: '#BF360C',
    accentColor: '#FFAB91',
    spawn: { x: -272, z: -68, yaw: 0 },
    market: { name: 'Alaba International Market', specialty: 'West Africa’s largest electronics, generators, speakers & Nollywood hub' },
    crowdDensity: 0.85,
    trafficJamLevel: 0.72,
    description: 'Badagry Division commercial powerhouse: Alaba International Market packed with electronics plazas, generators, stacked crates, bustling traders & heavy Keke/Danfo traffic.',
    access: {
      level: 'open',
      badge: 'BUSY MARKET HUB',
      requirement: 'Open to all transport modes — expect heavy Alaba market crowds!',
    },
    roads: {
      surface: 'worn_asphalt',
      maintained: 'Cracked busy market road with potholes & open gutters',
      hasPotholes: true, hasGutters: true, hasKerbs: false, hasMarkings: true,
      hasTrafficLights: false, hasOverheadWires: true,
    },
    water: {
      system: 'Street Boreholes & Mai Ruwa', indoorTaps: false, geePeeTanks: true,
      communityBoreholes: true, kegCostNaira: 100, summary: 'Boreholes & water carts (₦100/keg)',
    },
    power: {
      band: 'Band D', disco: 'Eko DisCo (EKEDC)', hoursPerDay: '6–10 hrs/day',
      uptimeRatio: 0.42, tariffPerKwh: 65, alwaysPowered: false, generatorCulture: 'Roaring plaza generators on every block',
    },
    npcs: {
      archetypes: ['Electronics Dealer', 'Apprentice (Nwa Boy)', 'Wheelbarrow Pusher', 'Keke Driver', 'Agbero'],
      agberoRisk: 'High', securityLevel: 'Market Union Taskforce',
      behavior: 'Loud bargaining, stacked TV/speaker crates, busy loading bays',
    },
    housing: {
      homeType: 'Mainland Plaza / Tenement Flat', annualRentMin: 400000, annualRentMax: 1200000,
      serviceCharge: 60000, agentFeePct: 0.15, buyPriceMin: 18000000, buyPriceMax: 55000000,
      rentDisplay: '₦400K – ₦1.2M / yr', buyDisplay: '₦18M – ₦55M',
      paymentStyle: 'Yearly rent + 15% agent/agreement',
    },
  }),

  ikeja: makeDistrict({
    id: 'ikeja',
    tierId: 'first_class',
    archTier: 'commercial_tech',
    division: 'Ikeja Division (State Capital)',
    name: 'Ikeja & Computer Village',
    tier: 'State Capital & Tech Market',
    shortLabel: 'IKEJA · COMPUTER VILLAGE',
    badgeColor: '#00695C',
    accentColor: '#80CBC4',
    spawn: { x: -68, z: -272, yaw: 0 },
    market: { name: 'Computer Village (Otigba St)', specialty: 'Smartphones, laptops, repairs, tech accessories & Allen Ave retail' },
    crowdDensity: 0.92,
    trafficJamLevel: 0.78,
    description: 'Capital of Lagos State! Home to Otigba Street’s legendary Computer Village (phones & laptop repairs), Allen Avenue corporate plazas, Ikeja GRA & nonstop Mainland energy.',
    access: {
      level: 'open',
      badge: 'STATE CAPITAL HUB',
      requirement: 'Open to Okada, Danfo, Bolt & Uber. Watch your phone tightly in Computer Village!',
    },
    roads: {
      surface: 'clean_asphalt',
      maintained: 'Busy dual-lane commercial avenues with kerbs & traffic signals',
      hasPotholes: false, hasGutters: false, hasKerbs: true, hasMarkings: true,
      hasTrafficLights: true, hasOverheadWires: false,
    },
    water: {
      system: 'Private Borehole + GeePee Tanks', indoorTaps: true, geePeeTanks: true,
      communityBoreholes: false, kegCostNaira: 0, summary: 'Compound boreholes & overhead tanks',
    },
    power: {
      band: 'Band A/B', disco: 'Ikeja Electric (IE)', hoursPerDay: '16–20 hrs/day',
      uptimeRatio: 0.78, tariffPerKwh: 205, alwaysPowered: false, generatorCulture: 'Solar inverters & soundproof plaza gens',
    },
    npcs: {
      archetypes: ['Phone Engineer', 'Tech Hustler', 'Civil Servant', 'LASTMA Officer', 'Shopper'],
      agberoRisk: 'Medium', securityLevel: 'Lagos State Police & LASTMA',
      behavior: 'Fast-talking Computer Village gadget dealers & Allen Ave commuters',
    },
    housing: {
      homeType: 'Ikeja GRA Duplex / Serviced Flat', annualRentMin: 2500000, annualRentMax: 8500000,
      serviceCharge: 650000, agentFeePct: 0.20, buyPriceMin: 55000000, buyPriceMax: 165000000,
      rentDisplay: '₦2.5M – ₦8.5M / yr', buyDisplay: '₦55M – ₦165M',
      paymentStyle: 'Yearly rent + service charge',
    },
  }),

  yaba: makeDistrict({
    id: 'yaba',
    tierId: 'first_class',
    archTier: 'commercial_tech',
    division: 'Lagos Mainland (IBILE)',
    name: 'Yaba / Surulere (Tejuosho)',
    tier: 'Tech Hub & Modern Market',
    shortLabel: 'YABA · TEJUOSHO MARKET',
    badgeColor: '#283593',
    accentColor: '#9FA8DA',
    spawn: { x: -68, z: -68, yaw: 0 },
    market: { name: 'Tejuosho Modern Market', specialty: 'Multi-storey fashion, fabrics, electronics & Yaba Silicon Lagoon startups' },
    crowdDensity: 0.88,
    trafficJamLevel: 0.76,
    description: 'Lagos’s buzzing youth, university & startup heartland: multi-storey Tejuosho Modern Market, Yaba tech hubs, Surulere apartments, vibrant crowds & Ojuelegba traffic!',
    access: {
      level: 'open',
      badge: 'TECH & MARKET ZONE',
      requirement: 'Open to Okada, Danfo, Bolt & Uber.',
    },
    roads: {
      surface: 'clean_asphalt',
      maintained: 'Tarred urban avenues with sidewalks & traffic signals',
      hasPotholes: false, hasGutters: false, hasKerbs: true, hasMarkings: true,
      hasTrafficLights: true, hasOverheadWires: false,
    },
    water: {
      system: 'Borehole + Overhead Tanks', indoorTaps: true, geePeeTanks: true,
      communityBoreholes: false, kegCostNaira: 0, summary: 'Running indoor taps with compound borehole',
    },
    power: {
      band: 'Band B', disco: 'Eko DisCo (EKEDC)', hoursPerDay: '14–18 hrs/day',
      uptimeRatio: 0.72, tariffPerKwh: 160, alwaysPowered: false, generatorCulture: 'Inverters & compound generators',
    },
    npcs: {
      archetypes: ['Startup Dev', 'University Student', 'Tejuosho Trader', 'Danfo Conductor', 'LASTMA Officer'],
      agberoRisk: 'Medium', securityLevel: 'Urban Police Patrols',
      behavior: 'Energetic youth crowds, fashion shoppers & Yaba commuters',
    },
    housing: {
      homeType: 'Modern Mainland Apartment', annualRentMin: 1800000, annualRentMax: 5500000,
      serviceCharge: 400000, agentFeePct: 0.20, buyPriceMin: 40000000, buyPriceMax: 110000000,
      rentDisplay: '₦1.8M – ₦5.5M / yr', buyDisplay: '₦40M – ₦110M',
      paymentStyle: 'Yearly rent + 20% legal/agency',
    },
  }),

  oshodi: makeDistrict({
    id: 'oshodi',
    tierId: 'ghetto',
    archTier: 'ghetto',
    division: 'Ikeja Division (Mainland Core)',
    name: 'Oshodi / Mushin',
    tier: 'Dense Mainland & Go-Slow Hub',
    shortLabel: 'OSHODI / MUSHIN · HEAVY GO-SLOW',
    badgeColor: '#D84315',
    accentColor: '#FFAB91',
    spawn: { x: 136, z: -136, yaw: Math.PI },
    market: { name: 'Oshodi Market & Motor Park', specialty: '24/7 mega transit terminal, street hawkers, fabrics, household goods & Bukas' },
    crowdDensity: 1.0,
    trafficJamLevel: 1.0,
    description: 'The unstoppable pulse of Lagos Mainland: Oshodi Market & Motor Park, Face-Me-I-Face-You tenements, legendary bumper-to-bumper Go-Slow hold-ups, Gala hawkers, Danfos & Agberos!',
    access: {
      level: 'open',
      badge: '🚨 HEAVY GO-SLOW',
      requirement: 'Open to all citizens, Okadas, Danfos, Bolt & Uber — expect gridlock & Agberos!',
    },
    roads: {
      surface: 'worn_asphalt',
      maintained: 'Cracked patched asphalt with potholes & open drainage gutters',
      hasPotholes: true, hasGutters: true, hasKerbs: false, hasMarkings: true,
      hasTrafficLights: false, hasOverheadWires: true,
    },
    water: {
      system: 'Street Boreholes & Mai Ruwa', indoorTaps: false, geePeeTanks: true,
      communityBoreholes: true, kegCostNaira: 100, summary: 'Fetch 25L yellow jerrycans at street boreholes',
    },
    power: {
      band: 'Band D', disco: 'Ikeja Electric (IE)', hoursPerDay: '6–10 hrs/day',
      uptimeRatio: 0.38, tariffPerKwh: 65, alwaysPowered: false, generatorCulture: 'Loud "I Better Pass My Neighbor" petrol gens',
    },
    npcs: {
      archetypes: ['Danfo Conductor', 'Agbero', 'Traffic Hawker (Gala/Water)', 'Buka Mama', 'Vulcanizer'],
      agberoRisk: 'Very High', securityLevel: 'High Hustle / Area Boys',
      behavior: 'Packed crowds, shouting conductors, bumper-to-bumper Danfo hold-ups',
    },
    housing: {
      homeType: 'Face-Me-I-Face-You Room', annualRentMin: 350000, annualRentMax: 950000,
      serviceCharge: 40000, agentFeePct: 0.15, buyPriceMin: 15000000, buyPriceMax: 42000000,
      rentDisplay: '₦350K – ₦950K / yr', buyDisplay: '₦15M – ₦42M',
      paymentStyle: '1–2 yrs upfront + 15% agreement',
    },
  }),

  mile12: makeDistrict({
    id: 'mile12',
    tierId: 'ghetto',
    archTier: 'market_hub',
    division: 'Ikorodu Division (IBILE)',
    name: 'Ikorodu / Mile 12 Market',
    tier: 'Wholesale Foodstuff Market',
    shortLabel: 'MILE 12 · IKORODU RD',
    badgeColor: '#E65100',
    accentColor: '#FFCC80',
    spawn: { x: 272, z: -136, yaw: Math.PI },
    market: { name: 'Mile 12 International Food Market', specialty: 'Lagos’s biggest wholesale tomatoes, peppers, yams, onions & produce trucks' },
    crowdDensity: 0.96,
    trafficJamLevel: 0.90,
    description: 'Ikorodu Road’s famous wholesale food belly: Mile 12 Market overflowing with colorful umbrellas, produce crates, wooden pushcarts, BRT buses & intense morning Go-Slow!',
    access: {
      level: 'open',
      badge: 'FOOD MEGA-MARKET',
      requirement: 'Open to Okada, Danfo, BRT, Bolt & Uber.',
    },
    roads: {
      surface: 'worn_asphalt',
      maintained: 'Heavy-truck worn asphalt with market overflow & gutters',
      hasPotholes: true, hasGutters: true, hasKerbs: false, hasMarkings: true,
      hasTrafficLights: false, hasOverheadWires: true,
    },
    water: {
      system: 'Boreholes & Water Carts', indoorTaps: false, geePeeTanks: true,
      communityBoreholes: true, kegCostNaira: 100, summary: 'Market boreholes & Mai Ruwa pushcarts',
    },
    power: {
      band: 'Band D/E', disco: 'Ikeja Electric (IE)', hoursPerDay: '6–9 hrs/day',
      uptimeRatio: 0.35, tariffPerKwh: 60, alwaysPowered: false, generatorCulture: 'Petrol generators & cold-room diesels',
    },
    npcs: {
      archetypes: ['Produce Wholesaler', 'Truck Loader', 'Market Mama', 'BRT Commuter', 'Pushcart Vendor'],
      agberoRisk: 'High', securityLevel: 'Market Union & LASTMA',
      behavior: 'Intense wholesale food trading, crates & pushcarts everywhere',
    },
    housing: {
      homeType: 'Ikorodu Corridor Flat', annualRentMin: 300000, annualRentMax: 850000,
      serviceCharge: 35000, agentFeePct: 0.15, buyPriceMin: 12000000, buyPriceMax: 35000000,
      rentDisplay: '₦300K – ₦850K / yr', buyDisplay: '₦12M – ₦35M',
      paymentStyle: 'Yearly rent + agreement',
    },
  }),

  lagos_island: makeDistrict({
    id: 'lagos_island',
    tierId: 'first_class',
    archTier: 'market_cbd',
    division: 'Lagos Island Division (Eko)',
    name: 'Lagos Island (Balogun / Idumota)',
    tier: 'Historic Mega-Market & CBD',
    shortLabel: 'BALOGUN MARKET · LAGOS ISLAND',
    badgeColor: '#AD1457',
    accentColor: '#F48FB1',
    spawn: { x: -272, z: 68, yaw: 0 },
    market: { name: 'Balogun & Idumota Market', specialty: 'West Africa’s busiest open market — Ankara fabrics, lace, shoes, fashion & Broad St CBD' },
    crowdDensity: 1.0,
    trafficJamLevel: 0.94,
    description: 'Historic Isale Eko & Broad Street: towering 5-storey Idumota & Balogun Market shop plazas, dense Ankara & fashion lanes, intense foot crowds, traffic hold-ups & NO Okadas!',
    access: {
      level: 'okada_banned',
      badge: 'OKADA BANNED · MEGA MARKET',
      requirement: 'Open to pedestrians, Danfo (CMS), Bolt & Uber. LASG bans Okadas on Lagos Island!',
    },
    roads: {
      surface: 'clean_asphalt',
      maintained: 'Busy historic CBD streets lined with multi-storey market arcades',
      hasPotholes: false, hasGutters: false, hasKerbs: true, hasMarkings: true,
      hasTrafficLights: true, hasOverheadWires: false,
    },
    water: {
      system: 'Commercial Borehole & Water Board', indoorTaps: true, geePeeTanks: true,
      communityBoreholes: false, kegCostNaira: 0, summary: 'Piped commercial plazas & overhead tanks',
    },
    power: {
      band: 'Band A', disco: 'Eko DisCo (EKEDC)', hoursPerDay: '18–21 hrs/day',
      uptimeRatio: 0.85, tariffPerKwh: 225, alwaysPowered: false, generatorCulture: 'Bank & plaza diesel backup gens',
    },
    npcs: {
      archetypes: ['Ankara Trader', 'Banker (Marina)', 'Bulk Shopper', 'Head-Porter', 'LASTMA Officer'],
      agberoRisk: 'Medium', securityLevel: 'Island Police & LASTMA',
      behavior: 'Wall-to-wall Balogun bargain crowds & bumper-to-bumper Marina traffic',
    },
    housing: {
      homeType: 'Island Commercial Loft / Flat', annualRentMin: 3500000, annualRentMax: 10000000,
      serviceCharge: 900000, agentFeePct: 0.20, buyPriceMin: 70000000, buyPriceMax: 190000000,
      rentDisplay: '₦3.5M – ₦10M / yr', buyDisplay: '₦70M – ₦190M',
      paymentStyle: 'Yearly commercial lease',
    },
  }),

  vi: makeDistrict({
    id: 'vi',
    tierId: 'first_class',
    archTier: 'skyscrapers',
    division: 'Lagos Island / Eti-Osa',
    name: 'Victoria Island (VI)',
    tier: 'Corporate Skyscraper Hub',
    shortLabel: 'VICTORIA ISLAND · SKYLINE',
    badgeColor: '#0D47A1',
    accentColor: '#90CAF9',
    spawn: { x: -272, z: 272, yaw: 0 },
    market: { name: 'Adeola Odeku & Saka Tinubu', specialty: 'Corporate banks, luxury malls, fine dining, tech plazas & nightlife' },
    crowdDensity: 0.65,
    trafficJamLevel: 0.68,
    description: 'Lagos’s gleaming financial skyline: GTA-style stepped glass high-rises, corporate headquarters, embassies, upscale lounges, smooth avenues & strict LASG Okada ban.',
    access: {
      level: 'okada_banned',
      badge: 'OKADA BANNED',
      requirement: 'Open to pedestrians, Danfo (main stops), Bolt & Uber. Commercial Okadas banned!',
    },
    roads: {
      surface: 'clean_asphalt',
      maintained: 'Immaculate dual-lane corporate avenues, interlock sidewalks & signals',
      hasPotholes: false, hasGutters: false, hasKerbs: true, hasMarkings: true,
      hasTrafficLights: true, hasOverheadWires: false,
    },
    water: {
      system: 'Treated Corporate Borehole Plant', indoorTaps: true, geePeeTanks: true,
      communityBoreholes: false, kegCostNaira: 0, summary: '24/7 treated pressurized corporate water',
    },
    power: {
      band: 'Band A+', disco: 'Eko DisCo / Island IPP', hoursPerDay: '21–24 hrs/day',
      uptimeRatio: 0.94, tariffPerKwh: 235, alwaysPowered: false, generatorCulture: 'Silent industrial tower plants',
    },
    npcs: {
      archetypes: ['Bank Executive', 'Tech Founder', 'Diplomat', 'Uber Driver', 'LASTMA Officer'],
      agberoRisk: 'Low', securityLevel: 'Corporate Guards & NPF Cruisers',
      behavior: 'Sharp corporate bustle, rush-hour SUV queues along Adeola Odeku',
    },
    housing: {
      homeType: 'High-Rise Luxury Penthouse', annualRentMin: 10000000, annualRentMax: 28000000,
      serviceCharge: 2800000, agentFeePct: 0.25, buyPriceMin: 160000000, buyPriceMax: 520000000,
      rentDisplay: '₦10M – ₦28M / yr', buyDisplay: '₦160M – ₦520M',
      paymentStyle: 'Yearly rent + ₦2.8M service charge',
    },
  }),

  lekki: makeDistrict({
    id: 'lekki',
    tierId: 'first_class',
    archTier: 'first_class',
    division: 'Eti-Osa (Lagos Island Div)',
    name: 'Lekki Phase 1',
    tier: 'First-Class Residential',
    shortLabel: 'LEKKI PHASE 1 · ADMIRALTY',
    badgeColor: '#1565C0',
    accentColor: '#90CAF9',
    spawn: { x: -136, z: 136, yaw: 0 },
    market: { name: 'Admiralty Way & Arts Market', specialty: 'Boutiques, lounges, supermarkets, cafes & Lekki Arts & Crafts' },
    crowdDensity: 0.52,
    trafficJamLevel: 0.58,
    description: 'Upscale lifestyle hub: architectural gated duplexes with cantilevered balconies, interlocking concrete pavers, Admiralty Way lounges, Band A power & LASG Okada ban.',
    access: {
      level: 'okada_banned',
      badge: 'OKADA BANNED',
      requirement: 'Open to pedestrians, Danfo (Expressway), Bolt & Uber. LASG bans Okadas here!',
    },
    roads: {
      surface: 'clean_asphalt',
      maintained: 'Well-tarred dual-lane boulevards, interlock sidewalks & kerbs',
      hasPotholes: false, hasGutters: false, hasKerbs: true, hasMarkings: true,
      hasTrafficLights: true, hasOverheadWires: false,
    },
    water: {
      system: 'Private Borehole + GeePee Tank + Indoor Taps', indoorTaps: true, geePeeTanks: true,
      communityBoreholes: false, kegCostNaira: 0, summary: 'Running indoor taps powered by compound borehole',
    },
    power: {
      band: 'Band A', disco: 'Eko DisCo (EKEDC)', hoursPerDay: '20–22 hrs/day',
      uptimeRatio: 0.88, tariffPerKwh: 225, alwaysPowered: false, generatorCulture: 'Soundproof Mikano diesel gens & solar',
    },
    npcs: {
      archetypes: ['Tech Bro / Influencer', 'Estate Guard', 'Bolt Driver', 'LASTMA Officer', 'Boutique Owner'],
      agberoRisk: 'Low', securityLevel: 'Gated Estate Guards & NPF Patrols',
      behavior: 'Stylish lifestyle avenues, Lekki toll rush-hour traffic',
    },
    housing: {
      homeType: 'Gated Luxury Duplex', annualRentMin: 6000000, annualRentMax: 18000000,
      serviceCharge: 1800000, agentFeePct: 0.25, buyPriceMin: 110000000, buyPriceMax: 290000000,
      rentDisplay: '₦6M – ₦18M / yr', buyDisplay: '₦110M – ₦290M',
      paymentStyle: 'Yearly rent + ₦1.8M Estate Service Charge',
    },
  }),

  banana_island: makeDistrict({
    id: 'banana_island',
    tierId: 'celebrities',
    archTier: 'celebrities',
    division: 'Eti-Osa (Old Ikoyi / Banana Island)',
    name: 'Banana Island / Old Ikoyi',
    tier: 'Restricted Billionaires’ Enclave',
    shortLabel: 'BANANA ISLAND · RESTRICTED',
    badgeColor: '#B8860B',
    accentColor: '#FFE082',
    spawn: { x: 136, z: 136, yaw: 0 },
    market: { name: 'Private Estate Concierge', specialty: 'Exclusive private residences — commercial markets & street hawking prohibited' },
    crowdDensity: 0.16,
    trafficJamLevel: 0.08,
    description: 'Nigeria’s most exclusive billionaires’ enclave: waterfront architectural marble villas, courtyard fountains, infinity pools, royal palm boulevards & 24/7 underground IPP power.',
    access: {
      level: 'restricted',
      badge: '🔒 RESTRICTED GATE',
      requirement: 'Manned Estate Security Gate! Requires Resident Host Access Code (₦150K Concierge Pass) or VIP Rep ≥ 80. NO Danfo or Okada allowed!',
    },
    roads: {
      surface: 'luxury_asphalt',
      maintained: 'Immaculate private travertine-lined boulevards & underground utilities',
      hasPotholes: false, hasGutters: false, hasKerbs: true, hasMarkings: true,
      hasTrafficLights: true, hasOverheadWires: false,
    },
    water: {
      system: '24/7 Central Treated Indoor Piped Water', indoorTaps: true, geePeeTanks: false,
      communityBoreholes: false, kegCostNaira: 0, summary: 'Purified 24/7 estate piped plumbing',
    },
    power: {
      band: '24/7 Estate IPP', disco: 'Banana Island Dedicated Grid', hoursPerDay: '24 hrs/day',
      uptimeRatio: 1.0, tariffPerKwh: 260, alwaysPowered: true, generatorCulture: 'Underground IPP micro-grid — zero blackouts',
    },
    npcs: {
      archetypes: ['Afrobeats Star', 'Billionaire CEO', 'Armed Escort', 'Chauffeur', 'Diplomat'],
      agberoRisk: 'None (Private Security)', securityLevel: 'Elite Private Estate Security & MOPOL',
      behavior: 'Serene private boulevards, strict ID gate checks, luxury convoys',
    },
    housing: {
      homeType: 'Waterfront Celebrity Mansion', annualRentMin: 25000000, annualRentMax: 50000000,
      serviceCharge: 4500000, agentFeePct: 0.20, buyPriceMin: 650000000, buyPriceMax: 2500000000,
      rentDisplay: '₦25M – ₦50M / yr', buyDisplay: '₦650M – ₦2.5B',
      paymentStyle: '1–2 yrs upfront + ₦4.5M Estate Service Charge',
    },
  }),
};

// Backwards-compatible aliases for legacy code references
LAGOS_REGIONS.rural       = LAGOS_REGIONS.epe;
LAGOS_REGIONS.ghetto      = LAGOS_REGIONS.oshodi;
LAGOS_REGIONS.first_class = LAGOS_REGIONS.lekki;
LAGOS_REGIONS.celebrities = LAGOS_REGIONS.banana_island;

/** Ordered list of all 10 authentic Lagos districts for UI & transport booking. */
export const REGION_LIST = [
  LAGOS_REGIONS.epe,
  LAGOS_REGIONS.alaba,
  LAGOS_REGIONS.ikeja,
  LAGOS_REGIONS.yaba,
  LAGOS_REGIONS.oshodi,
  LAGOS_REGIONS.mile12,
  LAGOS_REGIONS.lagos_island,
  LAGOS_REGIONS.vi,
  LAGOS_REGIONS.lekki,
  LAGOS_REGIONS.banana_island,
];

/** Map grid cell (row r, col c) in the 12x12 city grid to its real Lagos District. */
export function getRegionForCell(r, c, gridRows = 12, gridCols = 12) {
  const rr = Math.max(0, Math.min(gridRows - 1, r));
  const cc = Math.max(0, Math.min(gridCols - 1, c));

  // South-East quadrant (r >= 6, c >= 6): Banana Island / Old Ikoyi
  if (rr >= 6 && cc >= 6) return LAGOS_REGIONS.banana_island;

  // South-West quadrant (r >= 6, c < 6): Lagos Island (Balogun), VI, & Lekki Phase 1
  if (rr >= 6 && cc < 6) {
    if (cc >= 3) return LAGOS_REGIONS.lekki;
    return rr < 9 ? LAGOS_REGIONS.lagos_island : LAGOS_REGIONS.vi;
  }

  // North-East quadrant (r < 6, c >= 6): Oshodi/Mushin & Ikorodu/Mile 12 Market
  if (rr < 6 && cc >= 6) {
    return cc < 9 ? LAGOS_REGIONS.oshodi : LAGOS_REGIONS.mile12;
  }

  // North-West quadrant (r < 6, c < 6): Epe, Alaba Int'l Market, Ikeja/Computer Village, Yaba/Surulere
  if (cc < 3) {
    return rr < 3 ? LAGOS_REGIONS.epe : LAGOS_REGIONS.alaba;
  }
  return rr < 3 ? LAGOS_REGIONS.ikeja : LAGOS_REGIONS.yaba;
}

/** Map any world coordinate (x, z) cleanly onto its exact Lagos District! */
export function getRegionAt(x, z) {
  const step = LAGOS_MAP_CONFIG.step; // 68m
  const c = Math.floor((x + 6 * step) / step);
  const r = Math.floor((z + 6 * step) / step);
  return getRegionForCell(r, c, LAGOS_MAP_CONFIG.gridRows, LAGOS_MAP_CONFIG.gridCols);
}

/** Check whether the player is cleared to enter Banana Island / Old Ikoyi. */
export function hasBananaIslandAccess(playerState) {
  if (!playerState) return false;
  if (playerState.get('bananaIslandPass')) return true;
  if ((playerState.getStat?.('reputation') ?? 0) >= 80) return true;
  if (playerState.get('housing') === 'banana_island_mansion') return true;
  return false;
}
