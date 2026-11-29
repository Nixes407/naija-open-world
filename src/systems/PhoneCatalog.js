/**
 * PhoneCatalog.js
 * ---------------------------------------------------------------------------
 * Authentic Nigerian Smartphone Market Catalog (Computer Village Ikeja & Yaba Tech Hub)
 * covering entry-level to flagship Android & iOS phones, origin starting phones,
 * and real Computer Village trade-in / swap values!
 *
 *   - Village Champion (`village`): Starts with NO phone (`null`) -> PHONE tab hidden
 *     until they save up and buy a phone at Computer Village or Yaba Tech Shop!
 *   - Ajepako (`ajepako`): Starts with lowest Android (`itel_a70` — Itel A70)
 *   - JJC (`jjc`) & Ajebutter (`ajebutter`): Start with lowest iPhone (`iphone_xr` — iPhone XR)
 */

export const PHONE_CATALOG = [
  // ── ANDROID LINEUP ───────────────────────────────────────────────────────
  {
    id: 'itel_a70',
    name: 'Itel A70',
    brand: 'Itel',
    os: 'android',
    osLabel: 'Android 13 · Itel OS',
    tier: 'Entry Android',
    price: 65000,
    tradeIn: 35000,
    storage: '64 GB',
    network: '4G',
    bezel: '#1e293b',
    wallpaper: 'linear-gradient(155deg, #064e3b 0%, #0f172a 55%, #1e3a8a 100%)',
    accent: '#22c55e',
    notch: 'punch',
    desc: 'Affordable Naija starter Android. Reliable battery, WhatsApp, OPay & InDrive ready.',
  },
  {
    id: 'tecno_spark20',
    name: 'Tecno Spark 20',
    brand: 'Tecno',
    os: 'android',
    osLabel: 'Android 14 · HiOS 14',
    tier: 'Mid Android',
    price: 135000,
    tradeIn: 80000,
    storage: '128 GB',
    network: '4G+',
    bezel: '#18181b',
    wallpaper: 'linear-gradient(155deg, #0c4a6e 0%, #1e1b4b 58%, #312e81 100%)',
    accent: '#38bdf8',
    notch: 'punch',
    desc: 'Lagos favorite Tecno Spark with bright 90Hz display, stereo sound & fast charging.',
  },
  {
    id: 'samsung_a55',
    name: 'Samsung Galaxy A55 5G',
    brand: 'Samsung',
    os: 'android',
    osLabel: 'Android 14 · One UI 6.1',
    tier: 'Upper Android',
    price: 420000,
    tradeIn: 260000,
    storage: '256 GB',
    network: '5G',
    bezel: '#27272a',
    wallpaper: 'linear-gradient(155deg, #312e81 0%, #0f172a 50%, #4c1d95 100%)',
    accent: '#818cf8',
    notch: 'punch',
    desc: 'Super AMOLED 120Hz glass & aluminum Galaxy with 5G Lagos network support.',
  },
  {
    id: 'samsung_s24u',
    name: 'Samsung Galaxy S24 Ultra',
    brand: 'Samsung',
    os: 'android',
    osLabel: 'Android 15 · One UI 7',
    tier: 'Flagship Android',
    price: 1450000,
    tradeIn: 950000,
    storage: '512 GB',
    network: '5G',
    bezel: '#3f3f46',
    wallpaper: 'linear-gradient(155deg, #451a03 0%, #0f172a 52%, #1e293b 100%)',
    accent: '#fbbf24',
    notch: 'punch',
    desc: 'Titanium flagship Android with S-Pen, 200MP zoom camera & Galaxy AI.',
  },

  // ── iOS / iPHONE LINEUP ──────────────────────────────────────────────────
  {
    id: 'iphone_xr',
    name: 'iPhone XR (UK Used)',
    brand: 'Apple',
    os: 'ios',
    osLabel: 'iOS 17.6',
    tier: 'Entry iPhone',
    price: 185000,
    tradeIn: 110000,
    storage: '64 GB',
    network: '4G',
    bezel: '#1c1c1e',
    wallpaper: 'linear-gradient(160deg, #1d4ed8 0%, #3b0764 55%, #0f172a 100%)',
    accent: '#38bdf8',
    notch: 'notch',
    desc: 'Clean Computer Village UK-Used starter iPhone. Smooth Face ID & classic iOS.',
  },
  {
    id: 'iphone_12',
    name: 'iPhone 12',
    brand: 'Apple',
    os: 'ios',
    osLabel: 'iOS 18.1',
    tier: 'Mid iPhone',
    price: 360000,
    tradeIn: 225000,
    storage: '128 GB',
    network: '5G',
    bezel: '#18181b',
    wallpaper: 'linear-gradient(160deg, #0369a1 0%, #1e1b4b 50%, #701a75 100%)',
    accent: '#60a5fa',
    notch: 'notch',
    desc: 'Flat-edge OLED Super Retina XDR iPhone with 5G & dual-camera clarity.',
  },
  {
    id: 'iphone_14_pro',
    name: 'iPhone 14 Pro',
    brand: 'Apple',
    os: 'ios',
    osLabel: 'iOS 18.2',
    tier: 'Pro iPhone',
    price: 850000,
    tradeIn: 560000,
    storage: '256 GB',
    network: '5G',
    bezel: '#2e1065',
    wallpaper: 'linear-gradient(160deg, #581c87 0%, #1e1b4b 50%, #09090b 100%)',
    accent: '#c084fc',
    notch: 'island',
    desc: 'Deep Purple Pro iPhone with Dynamic Island, 120Hz ProMotion & 48MP ProRAW.',
  },
  {
    id: 'iphone_16_pm',
    name: 'iPhone 16 Pro Max',
    brand: 'Apple',
    os: 'ios',
    osLabel: 'iOS 18.3',
    tier: 'Flagship iPhone',
    price: 1950000,
    tradeIn: 1300000,
    storage: '512 GB',
    network: '5G',
    bezel: '#44403c',
    wallpaper: 'linear-gradient(160deg, #78350f 0%, #1c1917 52%, #0c0a09 100%)',
    accent: '#f59e0b',
    notch: 'island',
    desc: 'Desert Titanium Island big-boy status symbol with Dynamic Island & 5x telephoto.',
  },
];

export function getPhoneById(id) {
  if (!id) return null;
  return PHONE_CATALOG.find((p) => p.id === id) || null;
}

/**
 * Determine a character's starting smartphone based on CharacterCreator origin!
 *   - Village Champion ('village') -> null (NO PHONE until purchased!)
 *   - Ajepako ('ajepako')          -> 'itel_a70' (lowest Android)
 *   - JJC ('jjc') / Ajebutter      -> 'iphone_xr' (lowest iPhone)
 */
export function getStarterPhoneForOrigin(originId = '') {
  const id = String(originId || '').toLowerCase();
  if (id === 'village' || id.includes('village')) return null;
  if (id === 'ajepako' || id.includes('mushin')) return 'itel_a70';
  return 'iphone_xr';
}

/** Compute net Computer Village trade-in swap cost (never negative; min ₦0) */
export function getSwapDifference(currentPhoneId, targetPhoneId) {
  const cur = getPhoneById(currentPhoneId);
  const tgt = getPhoneById(targetPhoneId);
  if (!tgt) return 0;
  if (!cur) return tgt.price;
  return Math.max(0, tgt.price - cur.tradeIn);
}
