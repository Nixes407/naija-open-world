/**
 * LagosRegions.js
 * ---------------------------------------------------------------------------
 * Single source of truth for the expanded 1,300m x 1,300m Lagos Open World
 * divided into 4 deeply authentic socio-economic Regions / Areas:
 *
 *   1. RURAL       (NW: x < 0,  z < 0)  — Epe / Ibeju-Lekki Outskirts
 *   2. GHETTO      (NE: x >= 0, z < 0)  — Ajegunle / Mushin Mainland
 *   3. FIRST CLASS (SW: x < 0,  z >= 0) — Lekki Phase 1 / Victoria Island
 *   4. CELEBRITIES (SE: x >= 0, z >= 0) — Banana Island / Old Ikoyi
 *
 * Also defines real-world Lagos entry/access rules (Banana Island manned
 * security gatehouse + Host Access Code, LASG Island Okada Ban) and real
 * 2026 Lagos transport options (Okada, Danfo Bus, Bolt, Uber — NO teleporting!).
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
  // All landmarks positioned >= 35m clear of every road & city block!
  nationalTheatre:  { x: -490, z: -34,  radius: 36 },
  necomHouse:       { x:  490, z: 170,  halfW: 16, halfD: 16 },
  lekkiBridge:      { x:    0, z: 550,  deckLen: 220, deckW: 15 },
  pedestrianBridge: { x:    0, z: -34,  span: 19.6 },
};

/** Physical manned security gatehouses controlling entry into Banana Island (SE). */
export const BANANA_ISLAND_GATES = [
  { id: 'north_gate', label: 'Banana Island North Causeway Gate', x: 68, z: 2,  rotY: 0 },
  { id: 'west_gate',  label: 'Banana Island Ikoyi Gate',          x: 2,  z: 68, rotY: Math.PI / 2 },
];

/** Cost for a verified 24-hour Visitor Host Concierge Gate Pass into Banana Island. */
export const BANANA_ISLAND_PASS_COST = 150000;

/**
 * Real-world 2026 Lagos transport options (NO instant teleporting!).
 * Vehicles drive smoothly along Lagos roads with realistic fares & restrictions.
 */
export const LAGOS_TRANSPORT_MODES = [
  {
    id: 'okada',
    name: 'Okada (Bike)',
    icon: '🏍️',
    tagline: 'Fast & cheap on Mainland / rural dirt roads · BANNED on Island & Lekki',
    baseFare: 300,
    farePer100m: 60,
    speed: 25,
    vehicleType: 'okada',
    allowedRegions: ['rural', 'ghetto'],
    banReason: 'LASG Okada Ban! Commercial bikes are banned in Lekki Phase 1, VI, Ikoyi & Banana Island.',
    driverNames: ['Musa (Bajaj)', 'Sadiq (Boxer)', 'Chukwudi (Okada)'],
    chatter: [
      'Hold tight o! We dey dodge pothole!',
      'Sharp sharp, no go-slow fit hold Okada!',
      'Mainland express! Mind your leg near gutter!',
    ],
  },
  {
    id: 'danfo',
    name: 'Danfo Bus',
    icon: '🚌',
    tagline: 'Iconic yellow Lagos bus · Affordable · Banned from Banana Island gates',
    baseFare: 400,
    farePer100m: 85,
    speed: 22,
    vehicleType: 'danfo',
    allowedRegions: ['rural', 'ghetto', 'first_class'],
    banReason: 'Commercial Danfo buses are strictly prohibited past Banana Island security gates!',
    driverNames: ['Tunde & Conductor', 'Baba Segun (Danfo)', 'Emeka (Yellow Bus)'],
    chatter: [
      'Oshodi! Mushin! Lekki! Enter with your change o!',
      'Oya shift body inside! Hold your wallet!',
      'Conductor: "Owa o!! Next bus stop!"',
    ],
  },
  {
    id: 'bolt',
    name: 'Bolt Ride',
    icon: '🚗',
    tagline: 'AC private sedan · Drops anywhere (needs Gate Pass for Banana Island)',
    baseFare: 2200,
    farePer100m: 380,
    speed: 31,
    vehicleType: 'sedan',
    allowedRegions: ['rural', 'ghetto', 'first_class', 'celebrities'],
    banReason: '',
    driverNames: ['Damilola (Toyota Corolla)', 'Ibrahim (Honda Civic)', 'Kelechi (Hyundai Elantra)'],
    chatter: [
      'Bolt AC on full blast. Confirm your drop-off pin?',
      'Following Google Maps to dodge Lagos go-slow...',
      'Smooth drive across the expressway!',
    ],
  },
  {
    id: 'uber',
    name: 'Uber Comfort',
    icon: '🚘',
    tagline: 'Executive SUV · Fast VIP arrival · Estate-ready with Gate Pass',
    baseFare: 4000,
    farePer100m: 580,
    speed: 36,
    vehicleType: 'suv',
    allowedRegions: ['rural', 'ghetto', 'first_class', 'celebrities'],
    banReason: '',
    driverNames: ['Chidi (Lexus RX 350)', 'Femi (Toyota Prado)', 'Uche (Mercedes GLE)'],
    chatter: [
      'Welcome aboard Uber Comfort — cold water & AC ready.',
      'Cruising smoothly along the Lagos spine...',
      'Approaching your destination boulevard shortly.',
    ],
  },
];

export const LAGOS_REGIONS = {
  rural: {
    id: 'rural',
    name: 'Epe / Ibeju Outskirts',
    tier: 'Rural Region',
    shortLabel: 'RURAL · EPE',
    badgeColor: '#6D8B3A',
    accentColor: '#C5E1A5',
    spawn: { x: -204, z: -204, yaw: Math.PI },
    description: 'Peaceful Lagos outskirts with red laterite dirt roads, spaced weathered-plaster zinc bungalows, cassava plots, and shared village boreholes.',
    access: {
      level: 'open',
      badge: 'OPEN ACCESS',
      requirement: 'Open to all citizens, Okadas, Danfos, Bolt & Uber.',
    },
    roads: {
      surface: 'laterite',
      maintained: 'Unpaved dusty red laterite earth tracks',
      hasPotholes: false,
      hasGutters: false,
      hasKerbs: false,
      hasMarkings: false,
      hasTrafficLights: false,
      hasOverheadWires: true,
    },
    water: {
      system: 'Community Boreholes & Wells',
      indoorTaps: false,
      geePeeTanks: false,
      communityBoreholes: true,
      kegCostNaira: 30,
      summary: 'Fetch with 25L yellow kegs at village wells & boreholes',
    },
    power: {
      band: 'Band E',
      disco: 'EKEDC Rural Feeder',
      hoursPerDay: '4–6 hrs/day',
      uptimeRatio: 0.22,
      tariffPerKwh: 42,
      alwaysPowered: false,
      generatorCulture: 'Lanterns & small petrol gens',
    },
    npcs: {
      archetypes: ['Farmer', 'Village Elder', 'Okada Rider', 'Market Mama', 'Water Fetcher'],
      agberoRisk: 'Low',
      securityLevel: 'Community Vigilante',
      behavior: 'Warm, unhurried greetings; cheap produce; minimal traffic stress',
    },
    housing: {
      homeType: 'Rural Bungalow / Room',
      annualRentMin: 150000,
      annualRentMax: 450000,
      serviceCharge: 0,
      agentFeePct: 0.10,
      buyPriceMin: 3000000,
      buyPriceMax: 12000000,
      rentDisplay: '₦150K – ₦450K / yr',
      buyDisplay: '₦3M – ₦12M',
      paymentStyle: 'Yearly cash to Baale / Landlord (10% agreement)',
    },
  },

  ghetto: {
    id: 'ghetto',
    name: 'Ajegunle / Mushin',
    tier: 'Ghetto Region',
    shortLabel: 'GHETTO · MUSHIN',
    badgeColor: '#D84315',
    accentColor: '#FFAB91',
    spawn: { x: 136, z: -136, yaw: Math.PI },
    description: 'High-density Lagos Mainland hustle: Face-Me-I-Face-You corridor compounds, rusty zinc roofs, potholes, open drainage gutters, Bukas, Danfos & street boreholes.',
    access: {
      level: 'open',
      badge: 'OPEN ACCESS',
      requirement: 'Open to all citizens, Okadas, Danfos, Bolt & Uber (watch for Agberos!).',
    },
    roads: {
      surface: 'worn_asphalt',
      maintained: 'Weathered patched asphalt with potholes & open gutters',
      hasPotholes: true,
      hasGutters: true,
      hasKerbs: false,
      hasMarkings: true,
      hasTrafficLights: false,
      hasOverheadWires: true,
    },
    water: {
      system: 'Street Boreholes & Mai Ruwa',
      indoorTaps: false,
      geePeeTanks: true,
      communityBoreholes: true,
      kegCostNaira: 50,
      summary: 'Queue at street boreholes (₦50/25L keg) or buy from Mai Ruwa',
    },
    power: {
      band: 'Band D',
      disco: 'Ikeja Electric',
      hoursPerDay: '8–12 hrs/day',
      uptimeRatio: 0.42,
      tariffPerKwh: 45,
      alwaysPowered: false,
      generatorCulture: 'Noisy "I Better Pass My Neighbor" gens everywhere',
    },
    npcs: {
      archetypes: ['Agbero (NURTW)', 'Danfo Conductor', 'Traffic Hawker', 'Mama Put Seller', 'Area Boy', 'Hustler'],
      agberoRisk: 'Very High',
      securityLevel: 'Street Smarts / Occasional NPF Raid',
      behavior: 'Fast-paced hustle, loud Pidgin banter, Agbero levies at motor parks',
    },
    housing: {
      homeType: 'Face-Me-I-Face-You Room',
      annualRentMin: 300000,
      annualRentMax: 900000,
      serviceCharge: 50000,
      agentFeePct: 0.30,
      buyPriceMin: 18000000,
      buyPriceMax: 45000000,
      rentDisplay: '₦300K – ₦900K / yr',
      buyDisplay: '₦18M – ₦45M',
      paymentStyle: '1 yr upfront + Agent/Agreement/Caution (+30%)',
    },
  },

  first_class: {
    id: 'first_class',
    name: 'Lekki Phase 1 / VI',
    tier: 'First Class Region',
    shortLabel: 'FIRST CLASS · LEKKI/VI',
    badgeColor: '#1565C0',
    accentColor: '#90CAF9',
    spawn: { x: -136, z: 136, yaw: 0 },
    description: 'Upscale Lagos commercial & residential district with smooth tarred avenues, modern gated duplexes, VI glass skyscrapers, GeePee tanks & Band A power.',
    access: {
      level: 'okada_banned',
      badge: 'OKADA BANNED',
      requirement: 'Open to pedestrians, Danfo (main stops), Bolt & Uber. LASG bans Okadas here!',
    },
    roads: {
      surface: 'clean_asphalt',
      maintained: 'Well-tarred dual-lane roads, kerbs, zebra crossings & signals',
      hasPotholes: false,
      hasGutters: false,
      hasKerbs: true,
      hasMarkings: true,
      hasTrafficLights: true,
      hasOverheadWires: false,
    },
    water: {
      system: 'Private Borehole + GeePee Tank + Indoor Taps',
      indoorTaps: true,
      geePeeTanks: true,
      communityBoreholes: false,
      kegCostNaira: 0,
      summary: 'Running indoor taps powered by compound borehole & GeePee tanks',
    },
    power: {
      band: 'Band A',
      disco: 'Eko DisCo (EKEDC)',
      hoursPerDay: '20–22 hrs/day',
      uptimeRatio: 0.88,
      tariffPerKwh: 225,
      alwaysPowered: false,
      generatorCulture: 'Soundproof Mikano diesel gens & solar inverters',
    },
    npcs: {
      archetypes: ['Tech Bro / Executive', 'Estate Guard', 'Ride-Share Driver', 'LASTMA Officer', 'Boutique Owner'],
      agberoRisk: 'Low',
      securityLevel: 'Gated Estate Guards & NPF Patrols',
      behavior: 'Polite corporate rush, estate gate pass checks, strict LASTMA traffic rules',
    },
    housing: {
      homeType: 'Gated Duplex / Serviced Flat',
      annualRentMin: 5000000,
      annualRentMax: 18000000,
      serviceCharge: 1800000,
      agentFeePct: 0.25,
      buyPriceMin: 95000000,
      buyPriceMax: 280000000,
      rentDisplay: '₦5M – ₦18M / yr',
      buyDisplay: '₦95M – ₦280M',
      paymentStyle: 'Yearly rent + ₦1.8M Estate Service Charge + 25% legal/agency',
    },
  },

  celebrities: {
    id: 'celebrities',
    name: 'Banana Island / Ikoyi',
    tier: 'Celebrities Region',
    shortLabel: 'CELEBRITIES · BANANA ISLAND',
    badgeColor: '#B8860B',
    accentColor: '#FFE082',
    spawn: { x: 136, z: 136, yaw: 0 },
    description: 'Nigeria’s billionaire & celebrity enclave: waterfront marble mansions, private pools, royal palm boulevards, underground 24/7 power & treated indoor water.',
    access: {
      level: 'restricted',
      badge: '🔒 RESTRICTED GATE',
      requirement: 'Manned Estate Security Gate! Requires Resident Host Access Code (₦150K Concierge Pass) or VIP Rep ≥ 80. NO Danfo or Okada allowed!',
    },
    roads: {
      surface: 'luxury_asphalt',
      maintained: 'Immaculate private palm-lined boulevards & underground cables',
      hasPotholes: false,
      hasGutters: false,
      hasKerbs: true,
      hasMarkings: true,
      hasTrafficLights: true,
      hasOverheadWires: false,
    },
    water: {
      system: '24/7 Central Treated Indoor Piped Water',
      indoorTaps: true,
      geePeeTanks: false,
      communityBoreholes: false,
      kegCostNaira: 0,
      summary: 'Purified 24/7 central estate piped indoor plumbing (zero exposed tanks)',
    },
    power: {
      band: '24/7 Estate IPP',
      disco: 'Banana Island Dedicated Grid',
      hoursPerDay: '24 hrs/day',
      uptimeRatio: 1.0,
      tariffPerKwh: 260,
      alwaysPowered: true,
      generatorCulture: 'Underground IPP micro-grid — zero blackouts ever',
    },
    npcs: {
      archetypes: ['Afrobeats Star', 'Billionaire CEO', 'Armed Escort', 'Chauffeur', 'Diplomat'],
      agberoRisk: 'None (Private Security)',
      securityLevel: 'Elite Private Estate Security & Mobile Police',
      behavior: 'Exclusive calm, strict ID gate clearance, luxury convoy escorts',
    },
    housing: {
      homeType: 'Waterfront Celebrity Mansion',
      annualRentMin: 25000000,
      annualRentMax: 50000000,
      serviceCharge: 4500000,
      agentFeePct: 0.20,
      buyPriceMin: 650000000,
      buyPriceMax: 2500000000,
      rentDisplay: '₦25M – ₦50M / yr',
      buyDisplay: '₦650M – ₦2.5B',
      paymentStyle: '1–2 yrs upfront + ₦4.5M Estate Service Charge (or outright purchase)',
    },
  },
};

export const REGION_LIST = [
  LAGOS_REGIONS.rural,
  LAGOS_REGIONS.ghetto,
  LAGOS_REGIONS.first_class,
  LAGOS_REGIONS.celebrities,
];

/** Map grid cell (row r, col c) to its Lagos Region. */
export function getRegionForCell(r, c, gridRows = 12, gridCols = 12) {
  const south = r >= gridRows / 2;
  const east  = c >= gridCols / 2;
  if (!south && !east) return LAGOS_REGIONS.rural;
  if (!south &&  east) return LAGOS_REGIONS.ghetto;
  if ( south && !east) return LAGOS_REGIONS.first_class;
  return LAGOS_REGIONS.celebrities;
}

/** Map world coordinate (x, z) to its Lagos Region. */
export function getRegionAt(x, z) {
  const south = z >= 0;
  const east  = x >= 0;
  if (!south && !east) return LAGOS_REGIONS.rural;
  if (!south &&  east) return LAGOS_REGIONS.ghetto;
  if ( south && !east) return LAGOS_REGIONS.first_class;
  return LAGOS_REGIONS.celebrities;
}

/** Check whether the player is cleared to enter Banana Island (Celebrities Region). */
export function hasBananaIslandAccess(playerState) {
  if (!playerState) return false;
  if (playerState.get('bananaIslandPass')) return true;
  if ((playerState.getStat?.('reputation') ?? 0) >= 80) return true;
  if (playerState.get('housing') === 'banana_island_mansion') return true;
  return false;
}
