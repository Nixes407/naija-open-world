/**
 * GraphicsPreferencesStore.js — Safe Local Persistence for Graphics Preferences
 * ---------------------------------------------------------------------------
 * Persists player graphics mode (RECOMMENDED / LOW / MEDIUM / HIGH), DRS toggle,
 * and diagnostics panel preference locally, while safely degrading to session-only
 * memory storage if localStorage is blocked, unavailable, or full.
 */

import { normalizeGraphicsMode, normalizeQualityTier } from './GraphicsProfiles.js';

const STORAGE_KEY = 'naija_open_world_graphics_prefs_v1';

const DEFAULT_PREFS = Object.freeze({
  version: 1,
  mode: 'RECOMMENDED',
  drsEnabled: true,
  diagnosticsExpanded: false,
  lastDetectedTier: null,
  dismissedWarningTier: null,
  lastWarningDismissedAt: null,
  updatedAt: null,
});

export default class GraphicsPreferencesStore {
  constructor(storageKey = STORAGE_KEY) {
    this.storageKey = storageKey;
    this.storageAvailable = this._probeStorage();
    this._memoryFallback = { ...DEFAULT_PREFS };
  }

  _probeStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      const probe = '__now_gfx_probe__';
      window.localStorage.setItem(probe, '1');
      const ok = window.localStorage.getItem(probe) === '1';
      window.localStorage.removeItem(probe);
      return ok;
    } catch {
      return false;
    }
  }

  load() {
    if (!this.storageAvailable) {
      return { ...this._memoryFallback, restoredFromStorage: false, storageAvailable: false };
    }
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) {
        return { ...DEFAULT_PREFS, restoredFromStorage: false, storageAvailable: true };
      }
      const parsed = JSON.parse(raw);
      const prefs = {
        version: 1,
        mode: normalizeGraphicsMode(parsed?.mode),
        drsEnabled: typeof parsed?.drsEnabled === 'boolean' ? parsed.drsEnabled : true,
        diagnosticsExpanded: typeof parsed?.diagnosticsExpanded === 'boolean' ? parsed.diagnosticsExpanded : false,
        lastDetectedTier: parsed?.lastDetectedTier ? normalizeQualityTier(parsed.lastDetectedTier) : null,
        dismissedWarningTier: parsed?.dismissedWarningTier ? normalizeQualityTier(parsed.dismissedWarningTier) : null,
        lastWarningDismissedAt: typeof parsed?.lastWarningDismissedAt === 'number' ? parsed.lastWarningDismissedAt : null,
        updatedAt: typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : null,
        restoredFromStorage: true,
        storageAvailable: true,
      };
      this._memoryFallback = { ...prefs };
      return prefs;
    } catch {
      return { ...DEFAULT_PREFS, restoredFromStorage: false, storageAvailable: this.storageAvailable };
    }
  }

  save(partial) {
    const current = this.load();
    const next = {
      version: 1,
      mode: partial.mode !== undefined ? normalizeGraphicsMode(partial.mode) : current.mode,
      drsEnabled: partial.drsEnabled !== undefined ? Boolean(partial.drsEnabled) : current.drsEnabled,
      diagnosticsExpanded: partial.diagnosticsExpanded !== undefined
        ? Boolean(partial.diagnosticsExpanded)
        : current.diagnosticsExpanded,
      lastDetectedTier: partial.lastDetectedTier !== undefined
        ? (partial.lastDetectedTier ? normalizeQualityTier(partial.lastDetectedTier) : null)
        : current.lastDetectedTier,
      dismissedWarningTier: partial.dismissedWarningTier !== undefined
        ? (partial.dismissedWarningTier ? normalizeQualityTier(partial.dismissedWarningTier) : null)
        : current.dismissedWarningTier,
      lastWarningDismissedAt: partial.lastWarningDismissedAt !== undefined
        ? (typeof partial.lastWarningDismissedAt === 'number' ? partial.lastWarningDismissedAt : null)
        : current.lastWarningDismissedAt,
      updatedAt: Date.now(),
    };
    this._memoryFallback = { ...next };

    if (!this.storageAvailable) {
      return { ...next, savedToStorage: false, storageAvailable: false };
    }
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(next));
      return { ...next, savedToStorage: true, storageAvailable: true };
    } catch {
      this.storageAvailable = false;
      return { ...next, savedToStorage: false, storageAvailable: false };
    }
  }

  restoreRecommended() {
    return this.save({
      mode: 'RECOMMENDED',
      drsEnabled: true,
      dismissedWarningTier: null,
      lastWarningDismissedAt: null,
    });
  }

  clear() {
    this._memoryFallback = { ...DEFAULT_PREFS };
    if (!this.storageAvailable) return false;
    try {
      window.localStorage.removeItem(this.storageKey);
      return true;
    } catch {
      return false;
    }
  }
}
