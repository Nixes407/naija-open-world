/**
 * PhoneUI.js — Authentic Dual-OS iOS & Android Lagos Smartphone
 * ---------------------------------------------------------------------------
 * Renders an authentic iPhone (iOS with Dynamic Island / Notch, rounded
 * squircle app icons, frosted bottom Dock & Home Indicator) OR an authentic
 * Android phone (punch-hole camera, Google Search bar, Lagos Weather widget,
 * circular Material You icons & 3-button nav bar) depending on the exact
 * smartphone the player currently owns!
 *
 * Village Champion starts with NO phone (`playerState.hasPhone === false`)
 * until they save up and buy one at Computer Village Ikeja or Yaba Tech Shop.
 * Other characters start with entry-level Android/iOS and can buy or trade-in
 * swap to better phones anytime!
 */

import { getPhoneById } from '../systems/PhoneCatalog.js';

const APP_SVGS = {
  call: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z"/></svg>`,
  msg: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>`,
  bank: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M12 2L2 7v2h20V7L12 2zm-7 9v7H3v2h18v-2h-2v-7h-2v7h-3v-7h-2v7H9v-7H7v7H5v-7H5z"/></svg>`,
  ride: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M18.9 6c-.2-.6-.8-1-1.4-1h-11c-.7 0-1.2.4-1.4 1L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8l-2.1-6zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11H5z"/></svg>`,
  maps: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>`,
  garage: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M22 9V7h-2V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2H2v2h2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9h2zM8 19H6v-5h2v5zm5 0h-2v-7h2v7zm5 0h-2v-5h2v5z"/></svg>`,
  files: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>`,
  ads: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M18 11v2h4v-2h-4zm-2 6.6l3.2 2.4 1.2-1.6-3.2-2.4-1.2 1.6zm4.4-11.2L19.2 4.8 16 7.2l1.2 1.6 3.2-2.4zM4 9v6h4l5 5V4L8 9H4z"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M9 2L7.2 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.2L15 2H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M19.1 12.9c.1-.3.1-.6.1-.9s0-.6-.1-.9l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7 7 0 0 0-1.6-.9l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6a7 7 0 0 0-1.6.9l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6l2.1 1.6c-.1.3-.1.6-.1.9s0 .6.1.9l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5c.1.2.4.3.6.2l2.5-1c.5.4 1 .7 1.6.9l.4 2.6c.1.2.3.4.5.4h4c.2 0 .4-.2.5-.4l.4-2.6c.6-.2 1.1-.5 1.6-.9l2.5 1c.2.1.5 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6l-2.1-1.6zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z"/></svg>`,
};

export default class PhoneUI {
  constructor({
    playerState,
    regionHUD,
    missionSystem,
    drivingSystem,
    miniMap,
    inventorySystem,
    statsHUD,
    cloudSave,
    getDistrictName,
    getTimeText,
    onToast,
  } = {}) {
    this.playerState = playerState;
    this.regionHUD = regionHUD;
    this.missionSystem = missionSystem;
    this.drivingSystem = drivingSystem;
    this.miniMap = miniMap;
    this.inventorySystem = inventorySystem;
    this.statsHUD = statsHUD;
    this.cloudSave = cloudSave;
    this.getDistrictName = getDistrictName || (() => 'Lagos');
    this.getTimeText = getTimeText || (() => '10:30 AM');
    this.onToast = onToast || (() => {});

    this._open = false;
    this._activeScreen = 'home'; // 'home' | 'dialer' | 'messages' | 'banking' | 'settings'
    this._overlay = null;
    this._buildOverlay();

    window.addEventListener('keydown', (e) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.code === 'KeyP') {
        this.toggle();
      } else if (e.code === 'Escape' && this._open) {
        if (this._activeScreen !== 'home') {
          this._activeScreen = 'home';
          this._render();
        } else {
          this.close();
        }
      }
    });
  }

  _buildOverlay() {
    const ov = document.createElement('div');
    ov.id = 'naija-phone-overlay';
    Object.assign(ov.style, {
      position: 'fixed',
      inset: '0',
      background: 'rgba(2, 6, 14, 0.45)',
      backdropFilter: 'blur(4px)',
      zIndex: '4600',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'flex-end',
      padding: '10px 16px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      boxSizing: 'border-box',
    });
    ov.addEventListener('click', (e) => {
      if (e.target === ov) this.close();
    });
    document.body.appendChild(ov);
    this._overlay = ov;
  }

  isOpen() { return this._open; }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  open() {
    if (!this.playerState?.hasPhone) {
      this.onToast('No phone yet! Save up & buy your first phone at Computer Village Ikeja or Yaba Tech Hub.');
      return;
    }
    this._open = true;
    this._activeScreen = 'home';
    this._render();
    this._overlay.style.display = 'flex';
  }

  close() {
    this._open = false;
    this._activeScreen = 'home';
    if (this._overlay) this._overlay.style.display = 'none';
  }

  _getPhone() {
    return getPhoneById(this.playerState?.phoneModelId) || getPhoneById('itel_a70');
  }

  _launchExternal(fn) {
    this.close();
    if (typeof fn === 'function') fn();
  }

  _render() {
    if (!this._overlay) return;
    const phone = this._getPhone();
    const isIOS = phone.os === 'ios';
    const timeStr = (this.getTimeText() || '10:30 AM').replace(/\s*(AM|PM)$/i, '');
    const cash = this.playerState?.moneyFormatted || '₦0';
    const bank = `₦${Math.round(this.playerState?.get?.('bankBalance') || 0).toLocaleString()}`;
    const cap = this.inventorySystem?.getCapacity?.() || { usedSlots: 0, totalSlots: 2 };
    const district = this.getDistrictName() || 'Lagos';

    // Top Hardware Cutout: Dynamic Island / Classic iPhone Notch / Android Punch-Hole Camera
    const topHardwareHtml = isIOS
      ? (phone.notch === 'island'
          ? `<div style="width:74px;height:18px;border-radius:12px;background:#000;margin:0 auto;display:flex;align-items:center;justify-content:flex-end;padding-right:6px"><span style="width:6px;height:6px;border-radius:50%;background:#1e293b;border:1px solid #334155"></span></div>`
          : `<div style="width:94px;height:15px;border-radius:0 0 11px 11px;background:#000;margin:-4px auto 0"></div>`)
      : `<div style="width:11px;height:11px;border-radius:50%;background:#000;border:1.5px solid #27272a;margin:1px auto 0"></div>`;

    const statusBarHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 14px 2px;font-size:10.5px;font-weight:700;color:#f8fafc;position:relative">
        <span style="min-width:44px">${timeStr}</span>
        <div style="flex:1">${topHardwareHtml}</div>
        <div style="display:flex;align-items:center;gap:5px;font-size:9.5px">
          <span>${isIOS ? phone.network : `MTN ${phone.network}`}</span>
          <span style="display:inline-flex;align-items:center;padding:1px 4px;border-radius:4px;border:1px solid rgba(255,255,255,0.65);font-size:8.5px;background:rgba(34,197,94,0.35)">98%</span>
        </div>
      </div>
    `;

    // Main screen body depending on active in-phone app!
    let bodyHtml = '';
    if (this._activeScreen === 'home') {
      const iconRadius = isIOS ? '14px' : '50%';
      const apps = [
        { id: 'dialer',   label: isIOS ? 'Phone'    : 'Dialer',   bg: '#22c55e', svg: APP_SVGS.call },
        { id: 'messages', label: isIOS ? 'Messages' : 'WhatsApp', bg: isIOS ? '#16a34a' : '#25d366', svg: APP_SVGS.msg },
        { id: 'banking',  label: isIOS ? 'GTWorld'  : 'OPay',     bg: isIOS ? '#dd4f05' : '#00b875', svg: APP_SVGS.bank },
        { id: 'ride',     label: isIOS ? 'Bolt'     : 'InDrive',  bg: '#10b981', svg: APP_SVGS.ride },
        { id: 'maps',     label: 'Maps',                          bg: '#2563eb', svg: APP_SVGS.maps },
        { id: 'garage',   label: isIOS ? 'AutoChek' : 'Garage',   bg: '#0284c7', svg: APP_SVGS.garage },
        { id: 'files',    label: isIOS ? 'Files'    : 'My Files', bg: '#f59e0b', svg: APP_SVGS.files },
        { id: 'ads',      label: 'Jiji Ads',                      bg: '#db2777', svg: APP_SVGS.ads },
        { id: 'camera',   label: 'Camera',                        bg: '#475569', svg: APP_SVGS.camera },
        { id: 'settings', label: 'Settings',                      bg: '#334155', svg: APP_SVGS.settings },
      ];

      const topWidgetHtml = isIOS
        ? `<div style="margin:6px 12px 8px;padding:9px 11px;border-radius:16px;background:rgba(255,255,255,0.13);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.16);display:flex;justify-content:space-between;align-items:center">
             <div>
               <div style="font-size:10px;color:#cbd5e1;font-weight:700;letter-spacing:0.3px">${district.toUpperCase()}</div>
               <div style="font-size:20px;font-weight:800;color:#fff;line-height:1.1">31°C</div>
             </div>
             <div style="text-align:right">
               <div style="font-size:9.5px;color:#e2e8f0;font-weight:700">${phone.name}</div>
               <div style="font-size:11px;color:#4ade80;font-weight:800">${cash}</div>
             </div>
           </div>`
        : `<div style="margin:5px 12px 7px">
             <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;padding:0 2px">
               <div>
                 <div style="font-size:21px;font-weight:700;color:#fff;line-height:1">${timeStr}</div>
                 <div style="font-size:10px;color:#cbd5e1;margin-top:2px">${district} · 31°C Sunny</div>
               </div>
               <div style="font-size:10px;color:#86efac;font-weight:800">${cash}</div>
             </div>
             <div style="height:28px;border-radius:18px;background:rgba(255,255,255,0.92);color:#334155;display:flex;align-items:center;padding:0 10px;gap:7px;font-size:10.5px;font-weight:600;box-shadow:0 2px 6px rgba(0,0,0,0.22)">
               <span style="color:#4285f4;font-weight:900;font-size:12px">G</span>
               <span style="color:#64748b">Search Google or Lagos...</span>
             </div>
           </div>`;

      const dockHtml = isIOS
        ? `<div style="margin:6px 10px 4px;padding:7px 8px;border-radius:20px;background:rgba(255,255,255,0.16);backdrop-filter:blur(12px);display:flex;justify-content:space-around">
             ${['dialer', 'messages', 'banking', 'maps'].map((id) => {
               const a = apps.find((x) => x.id === id);
               return `<button type="button" data-phone-app="${a.id}" style="width:42px;height:42px;border-radius:12px;border:none;background:${a.bg};display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 3px 8px rgba(0,0,0,0.35)">${a.svg}</button>`;
             }).join('')}
           </div>`
        : '';

      const gridApps = isIOS ? apps.filter((a) => !['dialer', 'messages', 'banking', 'maps'].includes(a.id)) : apps;
      bodyHtml = `
        ${topWidgetHtml}
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px 4px;padding:4px 10px 6px;flex:1;align-content:start">
          ${gridApps.map((a) => `
            <button type="button" data-phone-app="${a.id}" style="background:none;border:none;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;padding:0">
              <div style="width:42px;height:42px;border-radius:${iconRadius};background:${a.bg};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(0,0,0,0.35)">${a.svg}</div>
              <span style="font-size:9px;font-weight:600;color:#f8fafc;text-shadow:0 1px 2px rgba(0,0,0,0.9);white-space:nowrap">${a.label}</span>
            </button>
          `).join('')}
        </div>
        ${dockHtml}
      `;
    } else if (this._activeScreen === 'dialer') {
      const contacts = [
        { name: 'Emeka "TechBoss"', role: 'Computer Village Tech Hustle', num: '0803-552-9104' },
        { name: 'Baba Alaye',       role: 'Oshodi Transport Union',       num: '0802-419-8830' },
        { name: 'Chidinma Style',   role: 'Lekki Fashion & Delivery',     num: '0809-774-2011' },
        { name: 'Chief Adewale',    role: 'Victoria Island Broker',       num: '0805-110-4402' },
      ];
      bodyHtml = this._renderSubApp(isIOS ? 'Phone · Contacts' : 'Dialer · Contacts', '#16a34a', `
        <div style="font-size:10px;color:#94a3b8;margin-bottom:6px">Tap any Lagos contact to call & view jobs:</div>
        ${contacts.map((c) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 8px;margin-bottom:6px;border-radius:10px;background:rgba(255,255,255,0.08)">
            <div>
              <div style="font-size:11.5px;font-weight:700;color:#fff">${c.name}</div>
              <div style="font-size:9.5px;color:#94a3b8">${c.role} · ${c.num}</div>
            </div>
            <button type="button" data-phone-action="open-jobs" style="padding:5px 9px;border-radius:8px;border:none;background:#22c55e;color:#052e16;font-size:10px;font-weight:800;cursor:pointer">CALL</button>
          </div>
        `).join('')}
      `);
    } else if (this._activeScreen === 'messages') {
      const msgs = [
        { from: 'GTBank Alert', time: 'Just now', text: `Acct Bal: ${bank} · Cash on hand: ${cash}. Dial *737# or visit nearest HQ ATM.` },
        { from: 'Computer Village Swap', time: '14m ago', text: `Upgrade your ${phone.name}! Trade-in value: ₦${phone.tradeIn.toLocaleString()} toward any iPhone or Samsung.` },
        { from: 'Emeka TechBoss', time: '32m ago', text: 'Guy! Delivery package dey Computer Village Ikeja waiting for you. Sharp cash!' },
        { from: 'Mama Put Buka', time: '1h ago', text: 'Hot Smoky Jollof, Egusi & Suya ready! Pack into your pockets/bag anytime.' },
      ];
      bodyHtml = this._renderSubApp(isIOS ? 'Messages' : 'WhatsApp', isIOS ? '#16a34a' : '#075e54', `
        ${msgs.map((m) => `
          <div style="padding:8px 9px;margin-bottom:6px;border-radius:10px;background:rgba(255,255,255,0.09)">
            <div style="display:flex;justify-content:space-between;font-size:10.5px;font-weight:800;color:#f8fafc">
              <span>${m.from}</span><span style="font-size:9px;color:#94a3b8;font-weight:600">${m.time}</span>
            </div>
            <div style="font-size:10px;color:#cbd5e1;margin-top:3px;line-height:1.35">${m.text}</div>
          </div>
        `).join('')}
      `);
    } else if (this._activeScreen === 'banking') {
      bodyHtml = this._renderSubApp(isIOS ? 'GTWorld Mobile' : 'OPay Wallet', isIOS ? '#dd4f05' : '#00b875', `
        <div style="padding:11px;border-radius:12px;background:linear-gradient(135deg,${isIOS ? '#dd4f05,#9a3412' : '#059669,#064e3b'});margin-bottom:8px">
          <div style="font-size:9.5px;color:rgba(255,255,255,0.8);letter-spacing:0.6px">BANK VAULT BALANCE</div>
          <div style="font-size:21px;font-weight:900;color:#fff;margin:2px 0">${bank}</div>
          <div style="font-size:10px;color:rgba(255,255,255,0.85)">Cash in Pocket: <b>${cash}</b></div>
        </div>
        <div style="font-size:10px;color:#cbd5e1;line-height:1.45;margin-bottom:8px">
          Deposit or withdraw cash at <b>GTBank Ikeja HQ</b>, <b>Access Bank Lekki HQ</b>, or <b>Zenith Bank VI HQ</b>.
        </div>
        <button type="button" data-phone-action="open-map" style="width:100%;padding:8px;border-radius:10px;border:none;background:#facc15;color:#0f172a;font-size:11px;font-weight:800;cursor:pointer">FIND NEAREST BANK ON GPS MAP</button>
      `);
    } else if (this._activeScreen === 'settings') {
      bodyHtml = this._renderSubApp(isIOS ? 'Settings · About iPhone' : 'Settings · About Phone', '#334155', `
        <div style="padding:9px;border-radius:11px;background:rgba(255,255,255,0.08);margin-bottom:7px;font-size:10.5px;line-height:1.55;color:#e2e8f0">
          <div><b>Model:</b> ${phone.name}</div>
          <div><b>OS:</b> ${phone.osLabel}</div>
          <div><b>Storage:</b> ${phone.storage} · <b>Tier:</b> ${phone.tier}</div>
          <div><b>Trade-In Value:</b> <span style="color:#4ade80;font-weight:800">₦${phone.tradeIn.toLocaleString()}</span></div>
          <div><b>Pockets / Bag:</b> ${cap.usedSlots} / ${cap.totalSlots} slots</div>
        </div>
        <div style="font-size:9.5px;color:#94a3b8;margin-bottom:7px">
          Visit <b>Computer Village Ikeja</b> or <b>Yaba Tech Hub</b> to buy or swap for a newer iPhone or Samsung!
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:7px">
          <button type="button" data-phone-action="open-graphics" style="grid-column:1 / -1;padding:8px;border-radius:9px;border:1px solid rgba(52,211,153,0.45);background:linear-gradient(135deg,#008751,#10b981);color:#022c22;font-size:10.5px;font-weight:900;cursor:pointer">⚙ GRAPHICS SETTINGS</button>
          <button type="button" data-phone-action="cloud-save" style="padding:8px;border-radius:9px;border:none;background:#0284c7;color:#fff;font-size:10px;font-weight:800;cursor:pointer">CLOUD BACKUP</button>
          <button type="button" data-phone-action="open-menu" style="padding:8px;border-radius:9px;border:none;background:#475569;color:#fff;font-size:10px;font-weight:800;cursor:pointer">CREDITS / API</button>
        </div>
        <div style="padding:6px 8px;border-radius:8px;background:rgba(14,165,233,0.12);border:1px solid rgba(56,189,248,0.28);font-size:9.5px;color:#7dd3fc;text-align:center">
          Powered by <a href="https://polyhaven.com" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;font-weight:800">Poly Haven</a> (CC0)
        </div>
      `);
    }

    // Bottom Navigation Bar: iOS Home Indicator vs Android 3-Button Nav (◁ ○ □)
    const bottomNavHtml = isIOS
      ? `<div style="padding:6px 0 7px;display:flex;justify-content:center;cursor:pointer" data-phone-nav="home-or-close">
           <div style="width:94px;height:4px;border-radius:3px;background:rgba(255,255,255,0.72)"></div>
         </div>`
      : `<div style="display:flex;justify-content:space-around;align-items:center;padding:5px 18px 6px;background:rgba(0,0,0,0.45);border-top:1px solid rgba(255,255,255,0.08)">
           <button type="button" data-phone-nav="back" style="background:none;border:none;color:#e2e8f0;font-size:14px;cursor:pointer;padding:2px 10px">◁</button>
           <button type="button" data-phone-nav="home" style="background:none;border:none;color:#e2e8f0;font-size:14px;cursor:pointer;padding:2px 10px">○</button>
           <button type="button" data-phone-nav="close" style="background:none;border:none;color:#e2e8f0;font-size:13px;cursor:pointer;padding:2px 10px">□</button>
         </div>`;

    this._overlay.innerHTML = `
      <div id="naija-phone-device" style="
        width:274px; max-width:86vw; height:368px; max-height:94vh;
        border-radius:${isIOS ? '32px' : '24px'};
        background:${phone.wallpaper};
        border:4px solid ${phone.bezel};
        box-shadow:0 22px 55px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(255,255,255,0.16);
        display:flex; flex-direction:column; overflow:hidden; position:relative;
      ">
        ${statusBarHtml}
        <div style="flex:1;display:flex;flex-direction:column;overflow-y:auto;min-height:0">
          ${bodyHtml}
        </div>
        ${bottomNavHtml}
      </div>
    `;

    // Bind app icons
    this._overlay.querySelectorAll('[data-phone-app]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.phoneApp;
        if (id === 'dialer' || id === 'messages' || id === 'banking' || id === 'settings') {
          this._activeScreen = id;
          this._render();
        } else if (id === 'ride') {
          this._launchExternal(() => this.regionHUD?.openRideModal?.());
        } else if (id === 'maps') {
          this._launchExternal(() => this.miniMap?.openFullMap?.());
        } else if (id === 'garage') {
          this._launchExternal(() => this.drivingSystem?.openGarageModal?.());
        } else if (id === 'files') {
          this._launchExternal(() => this.inventorySystem?.open?.());
        } else if (id === 'ads') {
          this._launchExternal(() => this.statsHUD?.openAdModal?.());
        } else if (id === 'camera') {
          this.close();
          this.onToast(`${phone.name} Camera: Lagos photo saved to Gallery!`);
        }
      });
    });

    // Bind sub-app internal buttons
    this._overlay.querySelectorAll('[data-phone-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.phoneAction;
        if (act === 'back-home') {
          this._activeScreen = 'home';
          this._render();
        } else if (act === 'open-jobs') {
          this._launchExternal(() => this.missionSystem?.openBoard?.());
        } else if (act === 'open-map') {
          this._launchExternal(() => this.miniMap?.openFullMap?.());
        } else if (act === 'open-menu') {
          this._launchExternal(() => window.dispatchEvent(new CustomEvent('naija:togglePause')));
        } else if (act === 'open-graphics') {
          this._launchExternal(() => window.dispatchEvent(new CustomEvent('naija:openGraphicsSettings')));
        } else if (act === 'cloud-save') {
          btn.textContent = 'SAVING...';
          try {
            await this.cloudSave?.saveToCloud?.(this.playerState, {
              playerName: this.playerState?.get?.('name') || 'Lagos Hustler',
              district,
            });
            this.onToast('Cloud Backup Saved to Supabase!');
          } catch {
            this.onToast('Saved locally on phone storage.');
          }
          this._render();
        }
      });
    });

    // Bind bottom hardware nav bar
    this._overlay.querySelectorAll('[data-phone-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        const nav = el.dataset.phoneNav;
        if (nav === 'close') this.close();
        else if (nav === 'home') {
          if (this._activeScreen === 'home') this.close();
          else { this._activeScreen = 'home'; this._render(); }
        } else if (nav === 'back' || nav === 'home-or-close') {
          if (this._activeScreen !== 'home') {
            this._activeScreen = 'home';
            this._render();
          } else {
            this.close();
          }
        }
      });
    });
  }

  _renderSubApp(title, headerBg, contentHtml) {
    return `
      <div style="display:flex;align-items:center;gap:8px;padding:7px 11px;background:${headerBg};color:#fff;font-size:11.5px;font-weight:800">
        <button type="button" data-phone-action="back-home" style="background:rgba(0,0,0,0.25);border:none;color:#fff;border-radius:7px;padding:2px 7px;font-size:11px;font-weight:800;cursor:pointer">←</button>
        <span>${title}</span>
      </div>
      <div style="padding:9px 11px;background:rgba(9,13,24,0.88);flex:1;overflow-y:auto">
        ${contentHtml}
      </div>
    `;
  }
}
