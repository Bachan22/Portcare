/**
 * picking.js - Raycasting & Interaction with InstancedMesh & Model Support
 * Handles hover tooltips, click selection, drag-and-drop commands, and follow-target tracking.
 */

export class TwinPicker {
  constructor(twinApp) {
    this.app = twinApp;
    this.THREE = window.THREE;
    this.raycaster = new this.THREE.Raycaster();
    this.mouse = new this.THREE.Vector2();

    this.hoveredObject = null;
    this.selectedObject = null;
    this.followingTarget = null;

    // Drag-and-drop state
    this.isDragging = false;
    this.draggedEntity = null;

    this.initTooltip();
    this.initEvents();
  }

  initTooltip() {
    this.tooltipEl = document.createElement('div');
    this.tooltipEl.id = 'twin-hover-tooltip';
    this.tooltipEl.style.cssText = `
      position: absolute; display: none; z-index: 30; pointer-events: none;
      background: rgba(8, 24, 38, 0.94); border: 1px solid #2bd4e8;
      border-radius: 6px; padding: 6px 10px; font-family: 'JetBrains Mono', monospace;
      font-size: 11px; color: #fff; box-shadow: 0 8px 24px rgba(0,0,0,0.6);
      transform: translate(-50%, -130%); white-space: nowrap; backdrop-filter: blur(6px);
    `;
    this.app.container.appendChild(this.tooltipEl);
  }

  initEvents() {
    this.dom = (this.app && this.app.engine && this.app.engine.renderer) ? this.app.engine.renderer.domElement : null;
    if (!this.dom) return;

    this.onMouseMove = (e) => {
      if (!this.dom) return;
      const rect = this.dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.checkHover(e.clientX - rect.left, e.clientY - rect.top);
    };

    this.onClick = () => {
      if (this.isDragging) return;
      this.checkClick();
    };

    this.dom.addEventListener('mousemove', this.onMouseMove);
    this.dom.addEventListener('click', this.onClick);
  }

  checkHover(screenX, screenY) {
    if (!this.app || !this.app.engine || !this.app.engine.camera || !this.app.engine.scene) return;

    this.raycaster.setFromCamera(this.mouse, this.app.engine.camera);
    const intersects = this.raycaster.intersectObjects(this.app.engine.scene.children, true);

    let match = null;
    for (const hit of intersects) {
      // 1. Check Tracked Instanced Containers (both yard stacks and ship-local deck containers)
      if ((hit.object.name === 'containers_tracked' || (hit.object.name && hit.object.name.startsWith('deck_containers_'))) && hit.instanceId !== undefined) {
        let c = null;
        if (hit.object.userData && hit.object.userData.containers) {
          c = hit.object.userData.containers[hit.instanceId];
        } else {
          c = this.app.containers.getContainerByIndex(hit.instanceId);
        }
        if (c) {
          match = { type: 'container', data: c, title: `Container ${c.id}`, sub: `Stage ${c.stage} · ${c.cargo_type} · ${c.priority}` };
          break;
        }
      }

      // 2. Check Vessels
      const ship = this.app.fleet.getShipByMesh(hit.object);
      if (ship) {
        const loadedTxt = (!ship.isAmbient && (ship.onboard_count || 0) > 0)
          ? ` · Loaded ${ship.onboard_count} / ${ship.capacity_teu || 24}`
          : '';
        match = { type: 'ship', data: ship, title: `Vessel: ${ship.name}`, sub: `${ship.status} · ${ship.cargo_type || 'General'}${loadedTxt}` };
        break;
      }

      // 3. Check Cranes
      const crane = this.app.cranes.getCraneByMesh(hit.object);
      if (crane) {
        match = { type: 'crane', data: crane, title: `Quay Crane: ${crane.id}`, sub: `Status: ${crane.status} · Health: ${crane.health}%` };
        break;
      }

      // 4. Check Trucks
      const truck = this.app.vehicles.getVehicleByMesh(hit.object);
      if (truck) {
        match = {
          type: 'truck',
          data: truck,
          title: `Tractor: ${truck.id}`,
          sub: `Status: ${truck.status} · Container: ${truck.assigned_container || 'None'} · Dest: ${truck.destination || 'Depot'}`
        };
        break;
      }

      // 5. Check Berths
      if (this.app.yard && typeof this.app.yard.getDockByMesh === 'function') {
        const dock = this.app.yard.getDockByMesh(hit.object);
        if (dock) {
          const berths = (window.D && window.D.berths) || [];
          const bData = berths.find(b => b.id === dock.id) || dock;
          match = {
            type: 'berth',
            data: bData,
            title: `Berth ${bData.id}`,
            sub: `Status: ${bData.status} · Docked: ${bData.ship_id || 'Vacant'}`
          };
          break;
        }
      }

      // 6. Check Warehouses
      if (this.app.yard && typeof this.app.yard.getWarehouseByMesh === 'function') {
        const wh = this.app.yard.getWarehouseByMesh(hit.object);
        if (wh) {
          const warehouses = (window.D && (window.D.warehouses || window.D.wh)) || [];
          const whData = warehouses.find(w => String(w.id) === String(wh.id) || w.name === wh.id) || wh;
          match = {
            type: 'warehouse',
            data: whData,
            title: `Warehouse ${whData.name || whData.id}`,
            sub: `Type: ${whData.type || 'General'} · Utilization: ${whData.utilization_pct || 40}%`
          };
          break;
        }
      }
    }

    if (match) {
      if (this.tooltipEl) {
        this.tooltipEl.style.display = 'block';
        this.tooltipEl.style.left = `${screenX}px`;
        this.tooltipEl.style.top = `${screenY}px`;
        this.tooltipEl.innerHTML = `<b style="color:#2bd4e8">${match.title}</b><div style="font-size:10px;color:#a0aec0">${match.sub}</div>`;
      }
      if (this.dom) this.dom.style.cursor = 'pointer';
    } else {
      if (this.tooltipEl) this.tooltipEl.style.display = 'none';
      if (this.dom) this.dom.style.cursor = 'default';
    }
  }

  checkClick() {
    if (!this.app || !this.app.engine || !this.app.engine.camera || !this.app.engine.scene) return;
    this.raycaster.setFromCamera(this.mouse, this.app.engine.camera);
    const intersects = this.raycaster.intersectObjects(this.app.engine.scene.children, true);

    for (const hit of intersects) {
      // 1. Container Click
      if ((hit.object.name === 'containers_tracked' || (hit.object.name && hit.object.name.startsWith('deck_containers_'))) && hit.instanceId !== undefined) {
        let c = null;
        if (hit.object.userData && hit.object.userData.containers) {
          c = hit.object.userData.containers[hit.instanceId];
        } else {
          c = this.app.containers.getContainerByIndex(hit.instanceId);
        }
        if (c) {
          this.selectEntity({ type: 'container', data: c });
          this.app.containers.highlightContainer(c.id);
          return;
        }
      }

      // 2. Ship Click
      const ship = this.app.fleet.getShipByMesh(hit.object);
      if (ship) {
        this.selectEntity({ type: 'ship', data: ship });
        return;
      }

      // 3. Crane Click
      const crane = this.app.cranes.getCraneByMesh(hit.object);
      if (crane) {
        this.selectEntity({ type: 'crane', data: crane });
        return;
      }

      // 4. Truck Click
      const truck = this.app.vehicles.getVehicleByMesh(hit.object);
      if (truck) {
        this.selectEntity({ type: 'truck', data: truck });
        return;
      }

      // 5. Berth Click
      if (this.app.yard && typeof this.app.yard.getDockByMesh === 'function') {
        const dock = this.app.yard.getDockByMesh(hit.object);
        if (dock) {
          const berths = (window.D && window.D.berths) || [];
          const bData = berths.find(b => b.id === dock.id) || dock;
          this.selectEntity({ type: 'berth', data: bData });
          return;
        }
      }

      // 6. Warehouse Click
      if (this.app.yard && typeof this.app.yard.getWarehouseByMesh === 'function') {
        const wh = this.app.yard.getWarehouseByMesh(hit.object);
        if (wh) {
          const warehouses = (window.D && (window.D.warehouses || window.D.wh)) || [];
          const whData = warehouses.find(w => String(w.id) === String(wh.id) || w.name === wh.id) || wh;
          this.selectEntity({ type: 'warehouse', data: whData });
          return;
        }
      }
    }
  }

  selectEntity(entity) {
    this.selectedObject = entity;
    if (this.app.inspector) {
      this.app.inspector.show(entity);
    }
  }

  followContainer(containerId) {
    if (!this.app.containers) return false;
    const idx = this.app.containers.trackedMap.get(containerId);
    if (idx === undefined) return false;

    const c = this.app.containers.getContainerByIndex(idx);
    if (!c) return false;

    this.selectEntity({ type: 'container', data: c });
    this.app.containers.highlightContainer(c.id);

    // Smooth camera glide to container
    const dummy = this.app.containers.dummy;
    this.app.containers.meshTracked.getMatrixAt(idx, dummy.matrix);
    const targetPos = new this.THREE.Vector3().setFromMatrixPosition(dummy.matrix);

    if (this.app.engine.controls) {
      this.app.engine.controls.target.copy(targetPos);
      this.app.engine.camera.position.set(targetPos.x + 25, targetPos.y + 18, targetPos.z + 25);
    }
    return true;
  }

  dispose() {
    if (this.dom) {
      if (this.onMouseMove) this.dom.removeEventListener('mousemove', this.onMouseMove);
      if (this.onClick) this.dom.removeEventListener('click', this.onClick);
      this.dom = null;
    }
    if (this.tooltipEl && this.tooltipEl.parentNode) {
      this.tooltipEl.parentNode.removeChild(this.tooltipEl);
    }
  }
}
