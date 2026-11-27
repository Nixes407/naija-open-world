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
 * Every region defines real-world Lagos rules for:
 *   - Architecture & compound layout
 *   - Road paving, maintenance, kerbs, gutters & potholes
 *   - Water infrastructure (Wells/Boreholes/25L Kegs vs GeePee Tanks vs Indoor Piped)
 *   - NEPA DisCo Band (Band E / Band D / Band A / 24/7 Estate IPP micro-grid)
 *   - NPC behavior, street hustle, Agbero risk & estate security
 *   - Annual Lagos rent, agent/agreement/service charges & property buy prices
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

export const LAGOS_REGIONS = {
  rural: {
    id: 'rural',
    name: 'Epe / Ibeju Outskirts',
    tier: 'Rural Region',
    shortLabel: 'RURAL · EPE',
    badgeColor: '#6D8B3A',
    accentColor: '#C5E1A5',
    spawn: { x: -204, z: -204, yaw: Math.PI },
    description: 'Peaceful Lagos outskirts with red laterite roads, spaced zinc-roof bungalows, cassava plots, and shared village boreholes.',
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
    description: 'High-density Lagos Mainland hustle: face-me-I-face-you compounds, potholes, open drainage gutters, bustling Bukas, Danfos, and street boreholes.',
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
      agentFeePct: 0.30, // Agent + Agreement + Caution fees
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
    spawn: { x: 204, z: 204, yaw: 0 },
    description: 'Nigeria’s billionaire & celebrity enclave: waterfront marble mansions, private pools, royal palm boulevards, underground 24/7 power & treated indoor water.',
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

/**
 * Determine which of the 4 Lagos Regions a grid cell (r, c) belongs to
 * on the 12x12 city grid (r = 0..5 North, r = 6..11 South; c = 0..5 West, c = 6..11 East).
 */
export function getRegionForCell(r, c, gridRows = 12, gridCols = 12) {
  const isSouth = r >= gridRows / 2;
  const isEast  = c >= gridCols / 2;
  if (!isSouth && !isEast) return LAGOS_REGIONS.rural;       // NW: Epe / Ibeju
  if (!isSouth &&  isEast) return LAGOS_REGIONS.ghetto;      // NE: Ajegunle / Mushin
  if ( isSouth && !isEast) return LAGOS_REGIONS.first_class; // SW: Lekki / VI
  return LAGOS_REGIONS.celebrities;                          // SE: Banana Island / Ikoyi
}

/**
 * Determine which Lagos Region any world (x, z) coordinate falls inside.
 */
export function getRegionAt(x, z) {
  if (z > LAGOS_MAP_CONFIG.shoreZ) {
    return {
      ...LAGOS_REGIONS.celebrities,
      id: 'lagoon',
      name: 'Lagos Lagoon',
      tier: 'Waterfront',
      shortLabel: 'LAGOS LAGOON',
      badgeColor: '#0277BD',
    };
  }
  const isSouth = z >= 0;
  const isEast  = x >= 0;
  if (!isSouth && !isEast) return LAGOS_REGIONS.rural;
  if (!isSouth &&  isEast) return LAGOS_REGIONS.ghetto;
  if ( isSouth && !isEast) return LAGOS_REGIONS.first_class;
  return LAGOS_REGIONS.celebrities;
}
