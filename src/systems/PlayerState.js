import { SKIN_TONES } from '../ui/CharacterCreator.js';
import { getStarterPhoneForOrigin } from './PhoneCatalog.js';


const clamp = (v, min = 0, max = 100) =>

  Math.max(min, Math.min(max, v));


export default class PlayerState {

  constructor() {

    this._data      = null;

    this._listeners = [];

  }


  init(creatorResult) {

    const origin = creatorResult.origin;

    this._data = {

      name:       creatorResult.name,

      gender:     creatorResult.gender,

      skinTone:   creatorResult.skinTone,

      originId:   origin.id,

      originName: origin.name,


      moneyKobo: origin.startMoney * 100,


      health:     clamp(origin.stats.health),

      energy:     clamp(origin.stats.energy),

      sanity:     clamp(origin.stats.sanity),

      reputation: clamp(origin.stats.reputation),

      streetCred: clamp(origin.stats.streetCred),

      education:  clamp(origin.stats.education),


      hunger:       100,

      thirst:       100,

      phoneModelId: getStarterPhoneForOrigin(origin.id),

      phoneBattery: 100,

      dataBalance:  200,


      dayNumber:           1,

      inGameHour:          6,

      hasGenerator:        false,

      generatorFuelLitres: 0,

      hasInverter:         false,

      inverterCharge:      0,

      powerIsOn:           false,


      currentJob:  null,

      jobLevel:    0,

      experience:  0,


      housing:  'none',
      rentOwed: 0,
      ownedHomes: [],
      ownedVehicles: [],
      completedHustles: [],

      bankBalanceKobo: 0,
      creditScore:     620,
      wantedStars:     0,

      inventory: [],

      tutorialDone: false,
      isAlive:      true,
    };

    this._emit('init', this._data);
    this.saveLocal();
    return this;
  }

  get bankBalance() {
    return this._data ? (this._data.bankBalanceKobo || 0) / 100 : 0;
  }

  get creditScore() {
    return this._data?.creditScore ?? 620;
  }

  depositBank(naira) {
    if (!this._data || naira <= 0 || !this.canAfford(naira)) return false;
    this._data.moneyKobo -= naira * 100;
    this._data.bankBalanceKobo = (this._data.bankBalanceKobo || 0) + naira * 100;
    this._data.creditScore = Math.min(850, (this._data.creditScore || 620) + Math.min(15, Math.ceil(naira / 20000)));
    this._emit('money', this.money);
    this._emit('bank', this.bankBalance);
    this.saveLocal();
    return true;
  }

  withdrawBank(naira) {
    if (!this._data || naira <= 0 || (this._data.bankBalanceKobo || 0) < naira * 100) return false;
    this._data.bankBalanceKobo -= naira * 100;
    this._data.moneyKobo += naira * 100;
    this._emit('money', this.money);
    this._emit('bank', this.bankBalance);
    this.saveLocal();
    return true;
  }

  modCreditScore(delta) {
    if (!this._data) return;
    this._data.creditScore = Math.max(300, Math.min(850, (this._data.creditScore || 620) + delta));
    this._emit('credit', this._data.creditScore);
    this.saveLocal();
  }

  saveLocal() {
    if (!this._data || typeof localStorage === 'undefined') return false;
    try {
      localStorage.setItem('naija_open_world_save_v1', JSON.stringify(this._data));
      return true;
    } catch { return false; }
  }

  loadLocal() {
    if (typeof localStorage === 'undefined') return false;
    try {
      const raw = localStorage.getItem('naija_open_world_save_v1');
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.moneyKobo !== 'number') return false;
      this._data = parsed;
      this._emit('loaded', this._data);
      return true;
    } catch { return false; }
  }

  exportSaveCode() {
    if (!this._data) return '';
    try {
      return btoa(unescape(encodeURIComponent(JSON.stringify(this._data))));
    } catch { return ''; }
  }

  importSaveCode(code) {
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
      if (!parsed || typeof parsed.moneyKobo !== 'number') return false;
      this._data = parsed;
      this.saveLocal();
      this._emit('loaded', this._data);
      return true;
    } catch { return false; }
  }


  get money() {
    return this._data ? this._data.moneyKobo / 100 : 0;
  }


  get moneyFormatted() {

    return '₦' + this.money.toLocaleString('en-NG', {

      minimumFractionDigits: 2,

      maximumFractionDigits: 2,

    });

  }


  canAfford(naira) {
    return this._data ? this._data.moneyKobo >= naira * 100 : false;
  }


  spend(naira) {
    if (!this.canAfford(naira)) return false;
    this._data.moneyKobo -= naira * 100;
    this._emit('money', this.money);
    this.saveLocal();
    return true;
  }

  earn(naira) {
    if (!this._data) return;
    this._data.moneyKobo += naira * 100;
    this._emit('money', this.money);
    this.saveLocal();
  }

  setStat(key, value) {
    if (!this._data || !(key in this._data)) return;
    this._data[key] = clamp(value);
    this._emit('stat', {
      key, value: this._data[key]
    });
    if (key === 'health' && this._data[key] <= 0) {
      this._data.isAlive = false;
      this._emit('death', this._data);
    }
    this.saveLocal();
  }


  modStat(key, delta) {

    this.setStat(

      key, (this._data[key] ?? 0) + delta

    );

  }


  getStat(key) {

    return this._data?.[key] ?? 0;

  }


  get(key) {

    return this._data?.[key];

  }


  get hasPhone() {
    if (!this._data) return false;
    if (!('phoneModelId' in this._data)) {
      this._data.phoneModelId = getStarterPhoneForOrigin(this._data.originId);
    }
    return Boolean(this._data.phoneModelId);
  }

  get phoneModelId() {
    if (!this._data) return null;
    if (!('phoneModelId' in this._data)) {
      this._data.phoneModelId = getStarterPhoneForOrigin(this._data.originId);
    }
    return this._data.phoneModelId || null;
  }

  setPhone(phoneId) {
    if (!this._data) return;
    this._data.phoneModelId = phoneId || null;
    this._emit('phone', this._data.phoneModelId);
    this.saveLocal();
  }

  set(key, value) {

    this._data[key] = value;

    this._emit('update', { key, value });

  }


  on(event, fn) {

    this._listeners.push({ event, fn });

    return () => {

      this._listeners =

        this._listeners.filter(l => l.fn !== fn);

    };

  }


  _emit(event, data) {

    this._listeners

      .filter(l =>

        l.event === event || l.event === '*'

      )

      .forEach(l => l.fn(data));

  }


  toJSON() {

    return JSON.parse(JSON.stringify(this._data));

  }

  getSnapshot() {
    if (!this._data) return {};
    return {
      cash: Math.round((this._data.moneyKobo || 0) / 100),
      bankBalance: Math.round((this._data.bankKobo || 0) / 100),
      creditScore: this._data.creditScore || 580,
      reputation: this._data.reputation || 0,
      raw: JSON.parse(JSON.stringify(this._data)),
    };
  }

  applySnapshot(record) {
    const raw = record?.save_data?.raw || record?.raw;
    if (!raw || typeof raw !== 'object') return false;
    this._data = { ...this._data, ...raw };
    if (typeof this.saveLocal === 'function') this.saveLocal();
    this._emit('loaded', this._data);
    this._emit('money', this.money);
    return true;
  }

  fromJSON(data) {

    this._data = data;

    this._emit('loaded', this._data);

  }


  debug() {

    console.table(this._data);

  }

}
