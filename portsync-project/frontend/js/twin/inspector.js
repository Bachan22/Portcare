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
      headerTitle = `📦 Container ${data.id}`;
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
          <button class="btn btn-primary sm" id="twin-move-container-btn" style="width:100%;margin-bottom:8px">
            ⚡ Move to Next Stage (${stages[data.stage + 1]})
          </button>
        `;
      }
    } else if (type === 'ship') {
      headerTitle = `🚢 Vessel ${data.name}`;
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
      headerTitle = `🏗️ Quay Crane ${data.id}`;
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
      headerTitle = `🚛 Tractor ${data.id}`;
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
          <button class="btn btn-primary sm" id="twin-truck-refuel-btn" style="flex:1">⛽ Refuel</button>
          <button class="btn btn-secondary sm" id="twin-truck-service-btn" style="flex:1">Service</button>
        </div>
      `;
    } else if (type === 'berth') {
      headerTitle = `⚓ Quayside Berth ${data.id}`;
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
      headerTitle = `📦 Storage Yard / ${data.name || data.id}`;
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
        <a href="#yard" class="btn btn-primary sm" style="width:100%;text-align:center;display:block">
          Inspect Stored Manifest Containers →
        </a>
      `;
    }

    this.panelEl.innerHTML = `
      <div style="padding:14px 16px;border-bottom:1px solid rgba(43,212,232,0.25);display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0;font-size:14px;font-weight:700;color:#2bd4e8">${headerTitle}</h3>
        <button id="twin-inspector-close-btn" style="background:none;border:none;color:#8a99a8;font-size:16px;cursor:pointer">✕</button>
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

    // Attach event listeners to inspector buttons
    const closeBtn = this.panelEl.querySelector('#twin-inspector-close-btn');
    if (closeBtn) closeBtn.onclick = () => this.hide();

    const moveBtn = this.panelEl.querySelector('#twin-move-container-btn');
    if (moveBtn) {
      moveBtn.onclick = async () => {
        try {
          moveBtn.disabled = true;
          moveBtn.textContent = 'Moving...';
          const nextStage = data.stage + 1;
          const res = await fetch('/api/containers/move', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ containerId: data.id, targetStage: nextStage })
          });
          if (res.ok) {
            data.stage = nextStage;
            this.render();
          }
        } catch (e) {
          console.error('Error moving container:', e);
        }
      };
    }

    const allocBtn = this.panelEl.querySelector('#twin-alloc-ship-btn');
    if (allocBtn) {
      allocBtn.onclick = async () => {
        try {
          allocBtn.disabled = true;
          allocBtn.textContent = 'Allocating...';
          const res = await fetch('/api/allocation/quick', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ shipId: data.name })
          });
          if (res.ok) {
            this.hide();
          }
        } catch (e) {
          console.error('Error allocating ship:', e);
        }
      };
    }

    const departBtn = this.panelEl.querySelector('#twin-depart-ship-btn');
    if (departBtn) {
      departBtn.onclick = async () => {
        try {
          departBtn.disabled = true;
          departBtn.textContent = 'Departing...';
          const res = await fetch('/api/ships/depart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ shipId: data.name })
          });
          if (res.ok) {
            this.hide();
          }
        } catch (e) {
          console.error('Error departing ship:', e);
        }
      };
    }

    const craneBtn = this.panelEl.querySelector('#twin-crane-service-btn');
    if (craneBtn) {
      craneBtn.onclick = async () => {
        try {
          const newStatus = data.status === 'Active' ? 'Maintenance' : 'Active';
          await fetch('/api/equipment/crane/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ craneId: data.id, status: newStatus })
          });
          data.status = newStatus;
          this.render();
        } catch (e) {
          console.error('Error toggling crane status:', e);
        }
      };
    }

    const truckRefuel = this.panelEl.querySelector('#twin-truck-refuel-btn');
    if (truckRefuel) {
      truckRefuel.onclick = async () => {
        try {
          await fetch('/api/fleet/truck/refuel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vehicleId: data.id })
          });
          data.fuel = 100;
          data.fuel_pct = 100;
          this.render();
        } catch (e) {
          console.error('Error refueling truck:', e);
        }
      };
    }

    const berthToggle = this.panelEl.querySelector('#twin-berth-toggle-btn');
    if (berthToggle) {
      berthToggle.onclick = async () => {
        try {
          berthToggle.disabled = true;
          const res = await fetch(`/api/berths/${data.id}/toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
          });
          if (res.ok) {
            const result = await res.json();
            if (result.berth) {
              data.status = result.berth.status;
              this.render();
            }
          }
        } catch(e) {
          console.error('Error toggling berth:', e);
        }
      };
    }
  }

  dispose() {
    if (this.panelEl && this.panelEl.parentNode) {
      this.panelEl.parentNode.removeChild(this.panelEl);
    }
  }
}
