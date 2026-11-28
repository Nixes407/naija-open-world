/**
 * CloudSaveService.js
 * ---------------------------------------------------------------------------
 * Live Supabase Cloud Save & Lagos Empire Recovery backend for Naija Open World.
 * Connected to the project's `public.player_saves` PostgreSQL table (RLS enabled)
 * via lightweight REST calls — zero heavy SDK bundle overhead on mobile.
 */

const SUPABASE_URL = 'https://xieeynxgxlocodsjfvav.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable__KCTmkkTK_ezopBlg_IyzA_eTTyXWZd';
const CLOUD_ID_STORAGE_KEY = 'naija_cloud_save_id_v1';

function generateCloudId() {
  const num = Math.floor(1000 + Math.random() * 9000);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const a = letters[Math.floor(Math.random() * letters.length)];
  const b = letters[Math.floor(Math.random() * letters.length)];
  return `LAGOS-${a}${b}${num}`;
}

export class CloudSaveService {
  constructor() {
    this.saveId = this._loadOrCreateId();
    this.lastSyncAt = null;
    this.lastStatus = 'ready';
    this._syncInFlight = false;
  }

  _loadOrCreateId() {
    try {
      const existing = localStorage.getItem(CLOUD_ID_STORAGE_KEY);
      if (existing && /^[A-Z0-9_-]{4,32}$/i.test(existing)) return existing.toUpperCase();
    } catch (_) {}
    const fresh = generateCloudId();
    try { localStorage.setItem(CLOUD_ID_STORAGE_KEY, fresh); } catch (_) {}
    return fresh;
  }

  setSaveId(newId) {
    const clean = String(newId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (clean.length < 4) return false;
    this.saveId = clean.slice(0, 32);
    try { localStorage.setItem(CLOUD_ID_STORAGE_KEY, this.saveId); } catch (_) {}
    return true;
  }

  _headers(extra = {}) {
    return {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  /**
   * Upsert player's full Lagos state into Supabase `public.player_saves`.
   */
  async saveToCloud(playerState, { playerName = 'Lagos Hustler', district = 'Ikeja', appearance = null } = {}) {
    if (!playerState || this._syncInFlight) return { ok: false, reason: 'busy' };
    this._syncInFlight = true;
    try {
      const snapshot = playerState.getSnapshot ? playerState.getSnapshot() : {};
      const totalNetWorth = Math.round((snapshot.cash || 0) + (snapshot.bankBalance || 0));
      const payload = {
        save_id: this.saveId,
        player_name: String(playerName || 'Lagos Hustler').slice(0, 48),
        district: String(district || 'Ikeja').slice(0, 48),
        money_kobo: totalNetWorth,
        credit_score: Math.round(snapshot.creditScore || 580),
        reputation: Math.round(snapshot.reputation || 0),
        save_data: {
          ...snapshot,
          appearance: appearance || null,
          savedAt: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      };

      const res = await fetch(`${SUPABASE_URL}/rest/v1/player_saves?on_conflict=save_id`, {
        method: 'POST',
        headers: this._headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        this.lastStatus = `error:${res.status}`;
        return { ok: false, status: res.status, error: txt };
      }

      this.lastSyncAt = Date.now();
      this.lastStatus = 'synced';
      return { ok: true, saveId: this.saveId };
    } catch (err) {
      this.lastStatus = 'offline';
      return { ok: false, error: err?.message || 'network' };
    } finally {
      this._syncInFlight = false;
    }
  }

  /**
   * Load saved Lagos empire from Supabase by Cloud Save ID.
   */
  async loadFromCloud(targetId = null) {
    const id = targetId ? String(targetId).trim().toUpperCase() : this.saveId;
    if (!id) return { ok: false, error: 'Invalid Cloud Save ID' };
    try {
      const url = `${SUPABASE_URL}/rest/v1/player_saves?save_id=eq.${encodeURIComponent(id)}&select=save_id,player_name,district,money_kobo,credit_score,reputation,save_data,updated_at`;
      const res = await fetch(url, { headers: this._headers() });
      if (!res.ok) return { ok: false, status: res.status };
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        return { ok: false, error: 'Cloud ID not found' };
      }
      this.setSaveId(id);
      this.lastSyncAt = Date.now();
      this.lastStatus = 'loaded';
      return { ok: true, record: rows[0] };
    } catch (err) {
      return { ok: false, error: err?.message || 'network' };
    }
  }

  /**
   * Fetch top Lagos Tycoons from Supabase for the Bank ATM Wealth Board.
   */
  async fetchLeaderboard(limit = 5) {
    try {
      const url = `${SUPABASE_URL}/rest/v1/player_saves?select=save_id,player_name,district,money_kobo,credit_score&order=money_kobo.desc&limit=${limit}`;
      const res = await fetch(url, { headers: this._headers() });
      if (!res.ok) return [];
      const rows = await res.json();
      return Array.isArray(rows) ? rows : [];
    } catch (_) {
      return [];
    }
  }
}

export const cloudSave = new CloudSaveService();
export default cloudSave;
