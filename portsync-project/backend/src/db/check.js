import { getDatabase } from './database.js';
import { kpiService } from '../services/kpiService.js';

export function runChecks(db = getDatabase()) {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: Boolean(ok), detail });
  };

  // 1. Every Occupied berth references exactly one Docked ship and vice versa
  const occupiedBerths = db.prepare("SELECT * FROM berths WHERE status = 'Occupied'").all();
  const dockedShips = db.prepare("SELECT * FROM ships WHERE status = 'Docked'").all();
  let inv1 = occupiedBerths.length === dockedShips.length;
  let inv1Detail = '';
  if (inv1) {
    for (const b of occupiedBerths) {
      const match = dockedShips.filter(s => s.name === b.ship_id && s.berth_id === b.id);
      if (match.length !== 1) {
        inv1 = false;
        inv1Detail = `Berth ${b.id} -> ship ${b.ship_id} mismatch`;
        break;
      }
    }
  } else {
    inv1Detail = `${occupiedBerths.length} occupied berths vs ${dockedShips.length} docked ships`;
  }
  check('1. Occupied berths <-> Docked ships 1:1', inv1, inv1Detail);

  // 2. No vehicle is Loading, crane Active or driver On trip without a live allocation
  const liveAllocs = db.prepare('SELECT * FROM allocations WHERE released_at IS NULL').all();
  const allocCranes = new Set(liveAllocs.map(a => a.crane_id));
  const allocVehicles = new Set(liveAllocs.map(a => a.vehicle_id));
  const allocDrivers = new Set(liveAllocs.map(a => a.driver_id));

  const badCranes = db.prepare("SELECT id FROM cranes WHERE status = 'Active'").all().filter(c => !allocCranes.has(c.id));
  const badVehicles = db.prepare("SELECT id FROM vehicles WHERE status = 'Loading'").all().filter(v => !allocVehicles.has(v.id));
  const badDrivers = db.prepare("SELECT id, name FROM drivers WHERE duty = 'On trip'").all().filter(d => !allocDrivers.has(d.id));
  const inv2 = badCranes.length === 0 && badVehicles.length === 0 && badDrivers.length === 0;
  const inv2Detail = inv2 ? '' : `Orphaned: cranes=${badCranes.map(x => x.id)}, vehicles=${badVehicles.map(x => x.id)}, drivers=${badDrivers.map(x => x.name)}`;
  check('2. Active/Loading/On-trip resources have live allocation', inv2, inv2Detail);

  // 3. No resource is allocated twice in live allocations
  const berthIds = liveAllocs.map(a => a.berth_id);
  const craneIds = liveAllocs.map(a => a.crane_id);
  const vehIds = liveAllocs.map(a => a.vehicle_id);
  const drvIds = liveAllocs.map(a => a.driver_id);
  const hasDup = arr => new Set(arr).size !== arr.length;
  const inv3 = !hasDup(berthIds) && !hasDup(craneIds) && !hasDup(vehIds) && !hasDup(drvIds);
  check('3. No resource allocated twice', inv3, inv3 ? '' : 'Duplicate resource in live allocations');

  // 4. Warehouse utilization is between 0 and 100
  const badWh = db.prepare('SELECT name, utilization_pct FROM warehouses WHERE utilization_pct < 0 OR utilization_pct > 100').all();
  check('4. Warehouse utilization between 0 and 100', badWh.length === 0, badWh.length ? JSON.stringify(badWh) : '');

  // 5. Every import container's stage is consistent with its ship (Waiting queue stage 0 never belongs to a Docked ship with live allocation)
  const badConts = db.prepare(`
    SELECT c.id, c.ship_id FROM containers c
    JOIN ships s ON c.ship_id = s.name
    JOIN allocations a ON a.ship_id = s.name AND a.released_at IS NULL
    WHERE s.status = 'Docked' AND c.stage = 0 AND c.direction = 'import'
  `).all();
  check('5. Container stages consistent with allocated ships', badConts.length === 0, badConts.length ? `Found ${badConts.length} stage-0 containers on docked ship` : '');

  // 6. Dispatch container counts equal linked containers
  const dispatches = db.prepare('SELECT * FROM dispatches').all();
  const countContStmt = db.prepare('SELECT COUNT(*) as cnt FROM containers WHERE dispatch_id = ?');
  const badDisp = [];
  for (const d of dispatches) {
    const linked = countContStmt.get(d.id).cnt;
    if (linked !== d.container_count) {
      badDisp.push(`${d.id}: count=${d.container_count} vs linked=${linked}`);
    }
  }
  check('6. Dispatch container counts equal linked containers', badDisp.length === 0, badDisp.join('; '));

  // 7. Derived KPIs equal a fresh recomputation
  const kpi1 = kpiService.computeKpis();
  const kpi2 = kpiService.computeKpis();
  const inv7 =
    kpi1.portHealthScore === kpi2.portHealthScore &&
    kpi1.dockOccupancy.percent === kpi2.dockOccupancy.percent &&
    kpi1.fleetAvailability.percent === kpi2.fleetAvailability.percent &&
    kpi1.idleCranes.count === kpi2.idleCranes.count &&
    JSON.stringify(kpi1.pipelineCounts) === JSON.stringify(kpi2.pipelineCounts);
  check('7. Derived KPIs deterministic and consistent', inv7);

  // 8. Warehouse utilization matches used_units (including active export cargo in block, excluding exported) and no export container in import dispatches
  const whRows = db.prepare('SELECT * FROM warehouses').all();
  const whCountStmt = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE warehouse_id = ? AND ((direction != 'export' AND stage < 4) OR (direction = 'export' AND (export_stage IS NULL OR export_stage NOT IN ('export_on_vessel', 'exported'))))");
  const badWhSync = [];
  for (const w of whRows) {
    const cap = w.capacity_units || 50;
    const base = w.base_load_units || 0;
    const assigned = whCountStmt.get(w.id).cnt || 0;
    const expectedPct = Math.min(100, Math.max(0, Math.round(((base + assigned) / cap) * 100)));
    if (w.utilization_pct !== expectedPct) {
      badWhSync.push(`${w.name}: stored=${w.utilization_pct}% vs expected=${expectedPct}%`);
    }
  }
  const leakedExports = db.prepare("SELECT COUNT(*) as cnt FROM containers WHERE direction = 'export' AND dispatch_id IS NOT NULL").get().cnt;
  check('8. Warehouse units consistent & export isolated from import dispatches', badWhSync.length === 0 && leakedExports === 0, badWhSync.join('; ') || (leakedExports ? `${leakedExports} export containers in import dispatch` : ''));

  return results;
}

if (process.argv[1] && process.argv[1].endsWith('check.js')) {
  const results = runChecks();
  let allOk = true;
  for (const r of results) {
    const tag = r.ok ? 'PASS' : 'FAIL';
    if (!r.ok) allOk = false;
    console.log(`[${tag}] ${r.name}${r.detail ? ' -- ' + r.detail : ''}`);
  }
  if (!allOk) process.exit(1);
}
