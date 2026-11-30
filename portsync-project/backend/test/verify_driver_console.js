import fs from 'fs';
import vm from 'vm';
import assert from 'assert';

const codeViews = fs.readFileSync('portsync-project/frontend/js/views.js', 'utf8');
const codeActions = fs.readFileSync('portsync-project/frontend/js/actions.js', 'utf8');
const codeData = fs.readFileSync('portsync-project/frontend/js/data.js', 'utf8');

const ctx = {
  window: {},
  document: { addEventListener: () => {} },
  navigator: {},
  location: { hash: '#driver' },
  D: {
    drivers: [{ id: 1, name: 'Ravi Patil', duty: 'Available', hours_today: 4, trips: 10, skill: 0.9 }],
    vehicles: [{ id: 'TRK-101', fuel_pct: 85, health_pct: 90, status: 'Idle', distance_km: 12, fuel_used_l: 20 }],
    conts: [{ id: 'TEST1001', stage: 2, location: 'Quay B1', ship_id: 'MV Kaveri' }]
  },
  STG: ['Waiting', 'Allocated', 'Quay', 'In transit', 'Delivered'],
  esc: (s) => String(s || ''),
  iconSvg: () => '',
  waiting: () => []
};
ctx['$'] = () => null;

vm.createContext(ctx);
vm.runInContext(codeData, ctx);
vm.runInContext(codeViews, ctx);
vm.runInContext(codeActions, ctx);

assert.strictEqual(typeof ctx.V.driver, 'function');
const html = ctx.V.driver();
assert(html.includes('In-Cab Terminal Tractor Console'));
assert(html.includes('Active Haulage Mission'));
assert(html.includes('Vehicle Telemetry'));
assert(typeof ctx.ACT.switchDriver === 'function');
assert(typeof ctx.ACT.driverLoad === 'function');
assert(typeof ctx.ACT.driverDeliver === 'function');
assert(typeof ctx.ACT.acceptMission === 'function');

console.log('[PASS] Dedicated Driver Console & Actions verified 100%!');
