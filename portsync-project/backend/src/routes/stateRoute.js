import express from 'express';
import { shipRepository } from '../repositories/shipRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { driverRepository } from '../repositories/driverRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { dispatchRepository } from '../repositories/dispatchRepository.js';
import { alertRepository } from '../repositories/alertRepository.js';
import { maintenanceRepository } from '../repositories/maintenanceRepository.js';
import { kpiService } from '../services/kpiService.js';
import { getDatabase } from '../db/database.js';

const router = express.Router();

router.get('/state', (req, res, next) => {
  try {
    const db = getDatabase();
    const rawShips = shipRepository.findAll();
    const rawConts = containerRepository.findAll();
    const rawBerths = berthRepository.findAll();
    const rawCranes = craneRepository.findAll();
    const rawVehicles = vehicleRepository.findAll();
    const rawDrivers = driverRepository.findAll();
    const rawWh = warehouseRepository.findAll();
    const rawDisp = dispatchRepository.findAll();
    const rawAlerts = alertRepository.findAll();
    const rawMaint = maintenanceRepository.findAll();
    const kpis = kpiService.computeKpis();
    const actions = kpiService.getActions();

    const driverTrips = db.prepare('SELECT * FROM driver_trips ORDER BY assigned_at DESC').all();
    const craneTasks = db.prepare('SELECT * FROM crane_tasks ORDER BY id DESC').all();
    const availableRoles = db.prepare('SELECT id, name, department, description FROM roles ORDER BY id ASC').all();
    const currentUser = req.user || {
      id: 'USR-001',
      username: 'admin',
      role: 'admin',
      department: 'Executive Management',
      full_name: 'Chief Port Administrator',
      terminal: 'Nhava Sheva Terminal · JNPT'
    };

    // Map to preserve both structured and frontend-expected shorthand keys
    const ships = rawShips.map(s => {
      let effPhase = s.export_phase || 'none';
      if (effPhase === 'none' && s.status === 'Docked') {
        const onboardImp = rawConts.filter(c => c.ship_id === s.name && c.direction !== 'export' && c.stage === 0).length;
        if (onboardImp === 0) effPhase = 'discharged';
      }
      return {
        id: s.id,
        name: s.name,
        n: s.name,
        priority: s.priority,
        pr: s.priority,
        cargo_type: s.cargo_type,
        type: s.cargo_type,
        eta_min: s.eta_min,
        eta: s.eta_min,
        status: s.status,
        st: s.status,
        berth_id: s.berth_id,
        b: s.berth_id || '-',
        export_phase: effPhase,
        capacity_teu: s.capacity_teu || 24,
        arrived_at: s.arrived_at,
        docked_at: s.docked_at,
        departed_at: s.departed_at
      };
    });

    const conts = rawConts.map(c => ({
      id: c.id,
      bill_of_lading: c.bill_of_lading,
      bl: c.bill_of_lading,
      booking_no: c.booking_no,
      bk: c.booking_no,
      ship_id: c.ship_id,
      ship: c.ship_id,
      stage: c.stage,
      s: c.stage,
      priority: c.priority,
      pr: c.priority,
      location: c.location,
      loc: c.location,
      cargo_type: c.cargo_type,
      c: c.cargo_type,
      warehouse_id: c.warehouse_id,
      dispatch_id: c.dispatch_id,
      direction: c.direction || 'import',
      origin: c.origin || null,
      destination_port: c.destination_port || null,
      booked_vessel_id: c.booked_vessel_id || null,
      export_stage: c.export_stage || null
    }));

    const berths = rawBerths.map(b => {
      const win = (kpis.berthWindows && kpis.berthWindows[b.id]) || { dwell_seconds: 0, window_state: null, docked_at: null };
      return {
        id: b.id,
        status: b.status,
        st: b.status,
        ship_id: b.ship_id,
        ship: b.ship_id || '-',
        dwell_seconds: win.dwell_seconds,
        window_state: win.window_state,
        docked_at: win.docked_at
      };
    });

    const cranes = rawCranes.map(c => ({
      id: c.id,
      status: c.status,
      st: c.status,
      health: c.health,
      h: c.health,
      distance_m: c.distance_m,
      d: c.distance_m,
      utilization: c.utilization,
      u: c.utilization
    }));

    const vehicles = rawVehicles.map(v => ({
      id: v.id,
      fuel_pct: v.fuel_pct,
      f: v.fuel_pct,
      health_pct: v.health_pct,
      h: v.health_pct,
      status: v.status,
      st: v.status,
      distance_km: v.distance_km,
      d: v.distance_km,
      fuel_used_l: v.fuel_used_l
    }));

    const drivers = rawDrivers.map(d => ({
      id: d.id,
      name: d.name,
      n: d.name,
      duty: d.duty,
      status: d.duty,
      hours_today: d.hours_today,
      hrs: d.hours_today,
      trips: d.trips,
      skill: d.skill,
      sk: d.skill
    }));

    const wh = rawWh.map(w => {
      const assigned = conts.filter(c => c.warehouse_id === w.id && ((c.direction !== 'export' && c.stage < 4) || (c.direction === 'export' && c.export_stage !== 'export_on_vessel' && c.export_stage !== 'exported'))).length;
      const cap = w.capacity_units || 50;
      const base = w.base_load_units || 0;
      const used = Math.min(cap, base + assigned);
      const pct = Math.min(100, Math.max(0, Math.round((used / cap) * 100)));
      return {
        id: w.id,
        name: w.name,
        n: w.name,
        utilization_pct: pct,
        u: pct,
        capacity_units: cap,
        base_load_units: base,
        used_units: used,
        type: w.type,
        t: w.type
      };
    });

    const disp = rawDisp.map(d => ({
      id: d.id,
      mode: d.mode,
      m: d.mode,
      destination: d.destination,
      to: d.destination,
      departs_at: d.departs_at,
      t: d.departs_at,
      container_count: d.container_count,
      n: d.container_count,
      status: d.status,
      st: d.status
    }));

    const alerts = rawAlerts.map(a => ({
      id: a.id,
      level: a.level,
      t: a.level,
      message: a.message,
      m: a.message
    }));

    const maint = rawMaint.map(m => [m.asset_id, m.task, m.scheduled_for, m.id]);

    res.json({
      ships,
      conts,
      containers: conts,
      berths,
      cranes,
      trucks: vehicles,
      vehicles,
      drivers,
      wh,
      warehouses: wh,
      disp,
      dispatches: disp,
      alerts,
      maint,
      maintenance: rawMaint,
      kpis,
      actions,
      driverTrips,
      craneTasks,
      roles: availableRoles,
      currentUser
    });
  } catch (err) {
    next(err);
  }
});

export default router;
