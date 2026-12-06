/**
 * inspector.js - Right-Side Live Object Inspector & Action Surface
 * Displays real-time database record data and executes verified commands via API endpoints.
 */

export class TwinInspector {
  constructor(twinApp) {
    this.app = twinApp;
    this.currentEntity = null;

    this.initPanel();
  }

  initPanel() {
    this.panelEl = document.createElement('aside');
    this.panelEl.id = 'twin-inspector-panel';
    this.panelEl.style.cssText = `
      position: absolute; top: 12px; right: 12px; bottom: 12px; width: 340px;
      background: rgba(8, 24, 38, 0.94); border: 1px solid rgba(43, 212, 232, 0.35);
      border-radius: 8px; z-index: 25; display: none; flex-direction: column;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.65); backdrop-filter: blur(8px);
      color: #fff; font-family: 'IBM Plex Sans', sans-serif; overflow: hidden;
    `;
    this.app.container.appendChild(this.panelEl);
  }

  show(entity) {
    this.currentEntity = entity;
    this.panelEl.style.display = 'flex';
    this.render();
  }

  hide() {
    this.currentEntity = null;
    this.panelEl.style.display = 'none';
    if (this.app.containers) {
      this.app.containers.highlightContainer(null);
    }
  }

  render() {
    if (!this.currentEntity) return;

    const { type, data } = this.currentEntity;
    let headerTitle = '';
    let bodyHtml = '';
    let actionsHtml = '';

    if (type === 'container') {
      headerTitle = `Container ${data.id}`;
      const stages = ['On Ship', 'Quay Apron', 'Yard Stored', 'In Transit', 'Delivered'];
      const stageName = stages[data.stage] || 'Unknown';

      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Bill of Lading</span>
            <span style="font-family:'JetBrains Mono',monospace">${data.bill_of_lading || 'BL-00' + data.id}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Booking No</span>
            <span style="font-family:'JetBrains Mono',monospace">${data.booking_no || 'BKG-' + data.id}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Origin Vessel</span>
            <span style="font-weight:600;color:#2bd4e8">${data.ship_id || '-'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Lifecycle Stage</span>
            <span class="badge" style="background:#0f3552;color:#2bd4e8;padding:2px 8px;border-radius:4px">${stageName} (Stage ${data.stage})</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Cargo & Priority</span>
            <span>${data.cargo_type} · <b style="color:${data.priority === 'High' ? '#ff4d4f' : '#ffb020'}">${data.priority}</b></span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Warehouse Slot</span>
            <span>${data.warehouse_id || 'WH-1 (Assigned)'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Dispatch Order</span>
            <span>${data.dispatch_id || 'Pending rail/road'}</span>
          </div>
        </div>
      `;

      if (data.stage < 4) {
        actionsHtml = `
          <button class="btn btn-primary sm" id="twin-move-container-btn" style="width:100%;margin-bottom:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            <span>Move to Next Stage (${stages[data.stage + 1]})</span>
          </button>
        `;
      }
    } else if (type === 'ship') {
      headerTitle = `Vessel ${data.name}`;
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Current Status</span>
            <span class="badge" style="background:#0f3552;color:#00e5a3">${data.status}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Berth Assignment</span>
            <span style="font-weight:600;color:#ff6a1f">${data.berth_id || data.berth || 'Anchorage Offshore'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Priority & Cargo</span>
            <span>${data.priority} · ${data.cargo_type || data.cargo || 'General'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Manifest Load</span>
            <span style="font-weight:600">${data.container_count || 6} Containers</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">ETA / Dwell</span>
            <span>${data.eta_min ? data.eta_min + ' min' : 'Docked (Window Active)'}</span>
          </div>
        </div>
      `;

      if (data.status === 'Docked') {
        actionsHtml = `<button class="btn btn-secondary sm" id="twin-depart-ship-btn" style="width:100%;color:#ff6a1f">Casting Off / Depart</button>`;
      } else if (data.status === 'Waiting approval') {
        actionsHtml = `<button class="btn btn-primary sm" id="twin-alloc-ship-btn" style="width:100%">Quick Allocate to Berth</button>`;
      }
    } else if (type === 'crane') {
      headerTitle = `Quay Crane ${data.id}`;
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Operational Status</span>
            <span class="badge" style="background:#0f3552;color:#2bd4e8">${data.status}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Health Score</span>
            <span style="font-weight:600;color:${data.health >= 80 ? '#00e5a3' : '#ff4d4f'}">${data.health}%</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Utilization Rate</span>
            <span>${data.utilization || 72}%</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Active Task</span>
            <span>${data.current_task || 'Discharge Container'}</span>
          </div>
        </div>
      `;

      if (data.status === 'Active') {
        actionsHtml = `<button class="btn btn-secondary sm" id="twin-crane-service-btn" style="width:100%">Send to Maintenance</button>`;
      } else {
        actionsHtml = `<button class="btn btn-primary sm" id="twin-crane-service-btn" style="width:100%">Return to Service</button>`;
      }
    } else if (type === 'truck') {
      headerTitle = `Tractor ${data.id}`;
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Status</span>
            <span class="badge" style="background:#0f3552;color:#2bd4e8">${data.status}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Assigned Driver</span>
            <span style="font-weight:600">${data.driver || 'Driver Pool'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Assigned Container</span>
            <span style="font-family:'JetBrains Mono',monospace;color:#2bd4e8">${data.assigned_container || 'None'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Destination</span>
            <span style="font-weight:600;color:#ffb020">${data.destination || 'Depot Bay'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Fuel Level</span>
            <span style="font-weight:600;color:${(data.fuel_pct || data.fuel) > 30 ? '#00e5a3' : '#ff4d4f'}">${data.fuel_pct || data.fuel}%</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Equipment Health</span>
            <span>${data.health_pct || data.health || 88}%</span>
          </div>
        </div>
      `;

      actionsHtml = `
        <div style="display:flex;gap:8px">
          <button class="btn btn-primary sm" id="twin-truck-refuel-btn" style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:5px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="22" x2="15" y2="22"/><line x1="4" y1="9" x2="14" y2="9"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/></svg><span>Refuel</span></button>
          <button class="btn btn-secondary sm" id="twin-truck-service-btn" style="flex:1">Service</button>
        </div>
      `;
    } else if (type === 'berth') {
      headerTitle = `Quayside Berth ${data.id}`;
      const statusColor = data.status === 'Vacant' ? '#00e5a3' : (data.status === 'Occupied' ? '#ff6a1f' : '#ff4d4f');
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Berth Status</span>
            <span class="badge" style="background:#0f3552;color:${statusColor}">${data.status}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Currently Docked</span>
            <b style="color:#2bd4e8">${data.ship_id || 'None (Vacant)'}</b>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Max Draft Clearance</span>
            <span>16.0 meters (Post-Panamax)</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Quay Length</span>
            <span>320 meters continuous apron</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Assigned STS Cranes</span>
            <span style="font-family:'JetBrains Mono',monospace">QC-01, QC-02</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Dock Occupancy Timer</span>
            <span>${data.ship_id ? 'Active (5-7m Turnaround Target)' : 'Idle Ready'}</span>
          </div>
        </div>
      `;

      actionsHtml = `
        <button class="btn btn-secondary sm" id="twin-berth-toggle-btn" style="width:100%">
          ${data.status === 'Maintenance' ? 'Restore Berth to Vacant' : 'Mark Berth for Maintenance'}
        </button>
      `;
    } else if (type === 'warehouse') {
      headerTitle = `Storage Yard / ${data.name || data.id}`;
      const utilPct = data.utilization_pct || 40;
      const utilColor = utilPct > 80 ? '#ff4d4f' : (utilPct > 60 ? '#ffb020' : '#00e5a3');
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Facility Type</span>
            <span class="badge" style="background:#0f3552;color:#2bd4e8">${data.type || 'General Cargo Yard'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Yard Utilization</span>
            <b style="color:${utilColor}">${utilPct}% Capacity</b>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Total Capacity</span>
            <span>${data.capacity_units || 50} TEU Slots</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Stored Units</span>
            <span>${data.base_load_units || Math.round((data.capacity_units || 50) * utilPct / 100)} TEU Active</span>
          </div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid #1f364d;padding-bottom:6px">
            <span style="color:#8a99a8">Intermodal Access</span>
            <span style="color:#00e5a3">Direct Rail ICD & Highway Siding</span>
          </div>
        </div>
      `;

      actionsHtml = `
        <a href="#yard" class="btn btn-primary sm" style="width:100%;text-align:center;display:inline-flex;align-items:center;justify-content:center;gap:6px">
          <span>Inspect Stored Manifest Containers</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        </a>
      `;
    }

    this.panelEl.innerHTML = `
      <div style="padding:14px 16px;border-bottom:1px solid rgba(43,212,232,0.25);display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0;font-size:14px;font-weight:700;color:#2bd4e8">${headerTitle}</h3>
        <button id="twin-inspector-close-btn" style="background:none;border:none;color:#8a99a8;cursor:pointer;display:inline-flex;align-items:center" aria-label="Close"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      </div>
      <div style="padding:16px;flex:1;overflow-y:auto">
        ${bodyHtml}
        <div style="margin-top:18px;padding-top:14px;border-top:1px solid #1f364d">
          ${actionsHtml}
        </div>
        <div style="margin-top:16px;display:flex;flex-direction:column;gap:6px;font-size:11.5px">
          <a href="#allocation" style="color:#2bd4e8;text-decoration:none">↗ Open in Allocation desk</a>
          <a href="#yard" style="color:#2bd4e8;text-decoration:none">↗ Open in Yard & Cargo</a>
        </div>
      </div>
    `;

    // Shared authenticated backend request helper for inspector action buttons
    const runInspectorPost = async (btn, busyText, url, payload, onOk) => {
      if (!btn || btn.disabled) return;
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = busyText;
      try {
        const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
        if (window.AUTH_TOKEN) headers['Authorization'] = 'Bearer ' + window.AUTH_TOKEN;
        const res = await fetch(url, {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: payload !== undefined ? JSON.stringify(payload) : undefined
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = body.error || res.statusText || 'Operation failed';
          if (typeof window.toast === 'function') window.toast(msg);
          return null;
        }
        if (typeof onOk === 'function') await onOk(body);
        if (body.message && typeof window.toast === 'function') window.toast(body.message);
        if (typeof window.refresh === 'function') await window.refresh();
        return body;
      } catch (e) {
        if (typeof window.toast === 'function') window.toast(e.message || 'Network error');
        return null;
      } finally {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    };

    // Attach event listeners to inspector buttons
    const closeBtn = this.panelEl.querySelector('#twin-inspector-close-btn');
    if (closeBtn) closeBtn.onclick = () => this.hide();

    const moveBtn = this.panelEl.querySelector('#twin-move-container-btn');
    if (moveBtn) {
      moveBtn.onclick = async () => {
        const nextStage = data.stage + 1;
        await runInspectorPost(
          moveBtn,
          'Moving...',
          '/api/containers/move',
          { ids: [data.id], toStage: nextStage },
          () => {
            data.stage = nextStage;
            this.render();
          }
        );
      };
    }

    const allocBtn = this.panelEl.querySelector('#twin-alloc-ship-btn');
    if (allocBtn) {
      allocBtn.onclick = async () => {
        await runInspectorPost(
          allocBtn,
          'Allocating...',
          '/api/allocation/quick',
          { shipId: data.name },
          () => this.hide()
        );
      };
    }

    const departBtn = this.panelEl.querySelector('#twin-depart-ship-btn');
    if (departBtn) {
      departBtn.onclick = async () => {
        const resBody = await runInspectorPost(
          departBtn,
          'Departing...',
          '/api/ships/depart',
          { name: data.name },
          (b) => {
            if (!b.needsConfirm) this.hide();
          }
        );
        if (resBody && resBody.needsConfirm) {
          if (window.confirm((resBody.message || 'This ship will leave empty') + '. Depart anyway?')) {
            await runInspectorPost(
              departBtn,
              'Departing...',
              '/api/ships/depart',
              { name: data.name, confirm: true },
              () => this.hide()
            );
          }
        }
      };
    }

    const craneBtn = this.panelEl.querySelector('#twin-crane-service-btn');
    if (craneBtn) {
      craneBtn.onclick = async () => {
        await runInspectorPost(
          craneBtn,
          'Updating...',
          `/api/cranes/${encodeURIComponent(data.id)}/toggle-service`,
          {},
          (b) => {
            data.status = (b.crane && b.crane.status) || (data.status === 'Maintenance' ? 'Idle' : 'Maintenance');
            this.render();
          }
        );
      };
    }

    const truckRefuel = this.panelEl.querySelector('#twin-truck-refuel-btn');
    if (truckRefuel) {
      truckRefuel.onclick = async () => {
        await runInspectorPost(
          truckRefuel,
          'Refueling...',
          `/api/vehicles/${encodeURIComponent(data.id)}/refuel`,
          {},
          (b) => {
            const pct = (b.vehicle && b.vehicle.fuel_pct != null) ? b.vehicle.fuel_pct : 100;
            data.fuel = pct;
            data.fuel_pct = pct;
            this.render();
          }
        );
      };
    }

    const truckService = this.panelEl.querySelector('#twin-truck-service-btn');
    if (truckService) {
      truckService.onclick = async () => {
        await runInspectorPost(
          truckService,
          'Updating...',
          `/api/vehicles/${encodeURIComponent(data.id)}/toggle-service`,
          {},
          (b) => {
            data.status = (b.vehicle && b.vehicle.status) || (data.status === 'Maintenance' ? 'Idle' : 'Maintenance');
            this.render();
          }
        );
      };
    }

    const berthToggle = this.panelEl.querySelector('#twin-berth-toggle-btn');
    if (berthToggle) {
      berthToggle.onclick = async () => {
        await runInspectorPost(
          berthToggle,
          'Updating...',
          `/api/berths/${encodeURIComponent(data.id)}/toggle`,
          {},
          (b) => {
            if (b.berth) data.status = b.berth.status;
            this.render();
          }
        );
      };
    }
  }

  dispose() {
    if (this.panelEl && this.panelEl.parentNode) {
      this.panelEl.parentNode.removeChild(this.panelEl);
    }
  }
}
