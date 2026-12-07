/**
 * scenarioSandbox.js - Strict Sandbox Isolation Layer for Digital Twin Scenarios
 * - Deep-clones live snapshot via structuredClone and namespaces all entities with "SIM-".
 * - Blocks mutating API calls (POST/PUT/PATCH/DELETE) & web storage writes while active.
 * - Renders sandbox visuals in its own THREE.Group (sandboxRoot) and hides live groups.
 * - Updates twin header chips (with SCENARIO tag + amber outline) & SANDBOX badge, restoring live on Exit.
 */

function deepClone(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof structuredClone === 'function') {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

function prefixSimId(id) {
  const s = String(id || '').trim();
  if (!s) return 'SIM-UNKNOWN';
  return s.startsWith('SIM-') ? s : `SIM-${s}`;
}

export class ScenarioSandbox {
  constructor() {
    this.active = false;
    this.sandboxRoot = null;
    this.blockedRequests = [];
    this.splitView = false;

    this._origFetch = null;
    this._origXhrOpen = null;
    this._origLocalStorage = null;
    this._origSessionStorage = null;
    this._savedVisibility = null;
    this._savedChipsHtml = null;
    this._savedBadgeState = null;
  }

  cloneAndNamespace(liveSnapshot) {
    const base = deepClone(liveSnapshot || {});
    const mapList = (arr, idKey = 'id', nameKey = 'name') => (Array.isArray(arr) ? arr : []).map(item => {
      const rawId = item[idKey] ?? item[nameKey] ?? '';
      return {
        ...item,
        sourceId: rawId,
        id: prefixSimId(rawId),
        ...(nameKey !== idKey && item[nameKey] ? { [nameKey]: item[nameKey], displayName: item[nameKey] } : {}),
        ...(item.berth_id ? { berth_id: prefixSimId(item.berth_id), sourceBerthId: item.berth_id } : {}),
        ...(item.ship_id ? { ship_id: prefixSimId(item.ship_id), sourceShipId: item.ship_id } : {})
      };
    });

    return {
      berths: mapList(base.berths, 'id', 'id'),
      ships: mapList(base.ships, 'name', 'name'),
      cranes: mapList(base.cranes, 'id', 'id'),
      trucks: mapList(base.trucks || base.vehicles, 'id', 'id'),
      drivers: mapList(base.drivers, 'id', 'name'),
      warehouses: mapList(base.warehouses || base.wh, 'id', 'name'),
      containers: mapList(base.containers || base.conts, 'id', 'id')
    };
  }

  installWriteGuards() {
    if (typeof globalThis.fetch === 'function' && !this._origFetch) {
      this._origFetch = globalThis.fetch;
      const self = this;
      globalThis.fetch = function guardedFetch(input, init = {}) {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        const isApiWrite = url.includes('/api/') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
        if (isApiWrite) {
          self.blockedRequests.push({ method, url, at: Date.now() });
          console.error('[Sandbox] Blocked mutating API request:', method, url);
          if (typeof globalThis.toast === 'function') {
            globalThis.toast('Blocked: sandbox mode');
          }
          return Promise.resolve(new Response(JSON.stringify({ error: 'Blocked: sandbox mode', blocked: true }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' }
          }));
        }
        return self._origFetch.apply(this, arguments);
      };
    }

    if (typeof globalThis.XMLHttpRequest !== 'undefined' && !this._origXhrOpen) {
      const proto = globalThis.XMLHttpRequest.prototype;
      this._origXhrOpen = proto.open;
      const self = this;
      proto.open = function guardedXhrOpen(method, url) {
        const m = String(method || 'GET').toUpperCase();
        const u = String(url || '');
        if (u.includes('/api/') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) {
          self.blockedRequests.push({ method: m, url: u, at: Date.now() });
          console.error('[Sandbox] Blocked XHR write:', m, u);
          if (typeof globalThis.toast === 'function') {
            globalThis.toast('Blocked: sandbox mode');
          }
          throw new Error('Blocked: sandbox mode');
        }
        return self._origXhrOpen.apply(this, arguments);
      };
    }

    if (typeof globalThis.localStorage !== 'undefined' && !this._origLocalStorage) {
      const ls = globalThis.localStorage;
      this._origLocalStorage = { setItem: ls.setItem, removeItem: ls.removeItem, clear: ls.clear };
      ls.setItem = () => { console.error('[Sandbox] Blocked localStorage.setItem'); };
      ls.removeItem = () => { console.error('[Sandbox] Blocked localStorage.removeItem'); };
      ls.clear = () => { console.error('[Sandbox] Blocked localStorage.clear'); };
    }

    if (typeof globalThis.sessionStorage !== 'undefined' && !this._origSessionStorage) {
      const ss = globalThis.sessionStorage;
      this._origSessionStorage = { setItem: ss.setItem, removeItem: ss.removeItem, clear: ss.clear };
      ss.setItem = () => { console.error('[Sandbox] Blocked sessionStorage.setItem'); };
      ss.removeItem = () => { console.error('[Sandbox] Blocked sessionStorage.removeItem'); };
      ss.clear = () => { console.error('[Sandbox] Blocked sessionStorage.clear'); };
    }
  }

  removeWriteGuards() {
    if (this._origFetch) {
      globalThis.fetch = this._origFetch;
      this._origFetch = null;
    }
    if (this._origXhrOpen && typeof globalThis.XMLHttpRequest !== 'undefined') {
      globalThis.XMLHttpRequest.prototype.open = this._origXhrOpen;
      this._origXhrOpen = null;
    }
    if (this._origLocalStorage && typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem = this._origLocalStorage.setItem;
      globalThis.localStorage.removeItem = this._origLocalStorage.removeItem;
      globalThis.localStorage.clear = this._origLocalStorage.clear;
      this._origLocalStorage = null;
    }
    if (this._origSessionStorage && typeof globalThis.sessionStorage !== 'undefined') {
      globalThis.sessionStorage.setItem = this._origSessionStorage.setItem;
      globalThis.sessionStorage.removeItem = this._origSessionStorage.removeItem;
      globalThis.sessionStorage.clear = this._origSessionStorage.clear;
      this._origSessionStorage = null;
    }
  }

  enter(app) {
    this.active = true;
    this.blockedRequests = [];
    this.installWriteGuards();

    const THREE = typeof globalThis.THREE !== 'undefined' ? globalThis.THREE : null;
    if (THREE && app?.engine?.scene) {
      this.sandboxRoot = new THREE.Group();
      this.sandboxRoot.name = 'scenario_sandbox_root';
      app.engine.scene.add(this.sandboxRoot);
    }

    // Keep the live scene groups visible! Scenario mode drives the SAME builders/models with sandbox state.
    this._savedVisibility = {
      fleet: app?.fleet?.group ? app.fleet.group.visible : true,
      cranes: app?.cranes?.group ? app.cranes.group.visible : true,
      vehicles: app?.vehicles?.group ? app.vehicles.group.visible : true,
      containers: app?.containers?.group ? app.containers.group.visible : true
    };
    this.applyLiveGroupVisibility(app, true);

    this.saveAndSetSandboxHeaderUI();
  }

  setSplitView(app, enabled) {
    this.splitView = Boolean(enabled);
    this.applyLiveGroupVisibility(app, this.splitView);
  }

  applyLiveGroupVisibility(app, showLive) {
    if (!this._savedVisibility) return;
    if (app?.fleet?.group) app.fleet.group.visible = showLive ? this._savedVisibility.fleet : true;
    if (app?.cranes?.group) app.cranes.group.visible = showLive ? this._savedVisibility.cranes : true;
    if (app?.vehicles?.group) app.vehicles.group.visible = showLive ? this._savedVisibility.vehicles : true;
    if (app?.containers?.group) app.containers.group.visible = showLive ? this._savedVisibility.containers : true;
  }

  saveAndSetSandboxHeaderUI() {
    if (typeof document === 'undefined') return;
    const badge = document.getElementById('twin-live-sync-badge');
    if (badge) {
      this._savedBadgeState = { text: badge.textContent, cls: badge.className, style: badge.getAttribute('style') || '' };
      badge.className = 'badge-tag';
      badge.textContent = 'SANDBOX';
      badge.style.background = '#f59e0b';
      badge.style.color = '#081826';
      badge.style.borderColor = '#f59e0b';
    }

    const chipIds = ['twin-chip-docked', 'twin-chip-berths', 'twin-chip-cranes', 'twin-chip-trucks', 'twin-chip-containers'];
    this._savedChipsHtml = {};
    for (const id of chipIds) {
      const el = document.getElementById(id);
      if (el) {
        this._savedChipsHtml[id] = { html: el.innerHTML, outline: el.style.outline };
        el.style.outline = '1.5px solid #f59e0b';
      }
    }
  }

  updateSandboxHeaderChips(counters) {
    if (!this.active || typeof document === 'undefined' || !counters) return;
    const tag = '<span style="color:#f59e0b;font-weight:700;font-size:10px;margin-right:4px">SCENARIO</span>';
    const elDocked = document.getElementById('twin-chip-docked');
    const elBerths = document.getElementById('twin-chip-berths');
    const elCranes = document.getElementById('twin-chip-cranes');
    const elTrucks = document.getElementById('twin-chip-trucks');
    const elConts = document.getElementById('twin-chip-containers');

    if (elDocked) elDocked.innerHTML = `${tag}<b>${counters.docked}</b> docked · <b>${counters.waiting}</b> waiting`;
    if (elBerths) elBerths.innerHTML = `${tag}<b>${counters.berthsUsed}/${counters.berthsTotal}</b> berths`;
    if (elCranes) elCranes.innerHTML = `${tag}<b>${counters.cranesActive}/${counters.cranesTotal}</b> cranes`;
    if (elTrucks) elTrucks.innerHTML = `${tag}<b>${counters.trucksIdle}</b> trucks idle`;
    if (elConts) elConts.innerHTML = `${tag}<b>${counters.containers}</b> containers`;
  }

  restoreHeaderUI(savedLiveSnapshot) {
    if (typeof document === 'undefined') return;
    const badge = document.getElementById('twin-live-sync-badge');
    if (badge && this._savedBadgeState) {
      badge.className = this._savedBadgeState.cls;
      badge.textContent = this._savedBadgeState.text;
      badge.setAttribute('style', this._savedBadgeState.style);
      this._savedBadgeState = null;
    }
    if (typeof globalThis.updateTwinLiveSyncBadge === 'function') {
      globalThis.updateTwinLiveSyncBadge();
    }

    if (this._savedChipsHtml) {
      for (const [id, saved] of Object.entries(this._savedChipsHtml)) {
        const el = document.getElementById(id);
        if (el) {
          el.innerHTML = saved.html;
          el.style.outline = saved.outline || '';
        }
      }
      this._savedChipsHtml = null;
    }
    if (savedLiveSnapshot && typeof globalThis.updateTwinHeaderChips === 'function') {
      globalThis.updateTwinHeaderChips(savedLiveSnapshot);
    }
  }

  disposeSandboxGroup(app) {
    if (!this.sandboxRoot) return;
    this.sandboxRoot.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
        } else {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      }
    });
    if (app?.engine?.scene) {
      app.engine.scene.remove(this.sandboxRoot);
    }
    this.sandboxRoot = null;
  }

  exit(app, savedLiveSnapshot) {
    this.active = false;
    this.removeWriteGuards();
    this.disposeSandboxGroup(app);

    if (this._savedVisibility) {
      if (app?.fleet?.group) app.fleet.group.visible = this._savedVisibility.fleet;
      if (app?.cranes?.group) app.cranes.group.visible = this._savedVisibility.cranes;
      if (app?.vehicles?.group) app.vehicles.group.visible = this._savedVisibility.vehicles;
      if (app?.containers?.group) app.containers.group.visible = this._savedVisibility.containers;
      this._savedVisibility = null;
    }

    this.restoreHeaderUI(savedLiveSnapshot);
  }
}
