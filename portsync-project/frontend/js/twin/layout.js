/**
 * layout.js - Single Source of Truth for Port Terminal Dimensions & Coordinate Layout
 * Unifies berth spacing, dock bounds, quay edge, road offsets, and vessel coordinates.
 */

export const QUAY_EDGE_Z = 20.0;
export const QUAY_ROAD_Z = 6.0;

class PortLayout {
  constructor() {
    this.berthSpacing = 80; // Default measured slab length in meters
    this.berthsData = [];
    this.berthIdToIndexMap = new Map();
    this.QUAY_EDGE_Z = QUAY_EDGE_Z;
    this.QUAY_ROAD_Z = QUAY_ROAD_Z;
  }

  /**
   * Called once by PortYard when building docks from live berths data and measured dock GLB bounding box.
   */
  setBerths(berthsData, measuredSpacing) {
    if (measuredSpacing && measuredSpacing > 0) {
      this.berthSpacing = measuredSpacing;
    }
    if (Array.isArray(berthsData)) {
      this.berthsData = berthsData;
      this.berthIdToIndexMap.clear();
      berthsData.forEach((b, idx) => {
        if (b.id) this.berthIdToIndexMap.set(String(b.id).toUpperCase(), idx);
        if (b.name) this.berthIdToIndexMap.set(String(b.name).toUpperCase(), idx);
        const num = String(b.id || b.name).replace(/\D/g, '');
        if (num) {
          this.berthIdToIndexMap.set(num, idx);
          this.berthIdToIndexMap.set(`B${num}`, idx);
        }
      });
    }
  }

  getBerthCount() {
    return this.berthsData && this.berthsData.length > 0 ? this.berthsData.length : 4;
  }

  berthIndexById(id) {
    if (id === undefined || id === null) return 0;
    const str = String(id).toUpperCase().trim();
    if (this.berthIdToIndexMap.has(str)) {
      return this.berthIdToIndexMap.get(str);
    }
    const num = str.replace(/\D/g, '');
    if (num && this.berthIdToIndexMap.has(num)) {
      return this.berthIdToIndexMap.get(num);
    }
    const parsed = parseInt(num || '1', 10) - 1;
    return Math.max(0, Math.min(this.getBerthCount() - 1, parsed));
  }

  berthIdByIndex(index) {
    const idx = Math.max(0, Math.min(this.getBerthCount() - 1, index));
    if (this.berthsData[idx] && this.berthsData[idx].id) {
      return this.berthsData[idx].id;
    }
    return `B${idx + 1}`;
  }

  berthCenterX(i) {
    const idx = (typeof i === 'string') ? this.berthIndexById(i) : i;
    return (idx + 0.5) * this.berthSpacing;
  }

  berthMinX(i) {
    const idx = (typeof i === 'string') ? this.berthIndexById(i) : i;
    return idx * this.berthSpacing;
  }

  berthMaxX(i) {
    const idx = (typeof i === 'string') ? this.berthIndexById(i) : i;
    return (idx + 1) * this.berthSpacing;
  }

  totalQuayLength() {
    return this.getBerthCount() * this.berthSpacing;
  }

  /**
   * Retrieves the live physical world center of a vessel from its Three.js Object3D.
   */
  getShipCenter(ship) {
    if (ship) {
      if (ship.group && ship.group.position) return ship.group.position;
      if (ship.currentPos) return ship.currentPos;
      if (ship.targetPos) return ship.targetPos;
      if (ship.x !== undefined && ship.z !== undefined) {
        return { x: ship.x, y: ship.y || -0.2, z: ship.z };
      }
      if (ship.berth_id || ship.berth) {
        const bx = this.berthCenterX(ship.berth_id || ship.berth);
        return { x: bx, y: -0.2, z: 30.4 };
      }
    }
    return { x: 0, y: -0.2, z: 30.4 };
  }
}

export const layout = new PortLayout();
