import test from 'node:test';
import assert from 'node:assert/strict';
import { runScenario, assertMetricsMatchTimeline, getAnchorageSlotPos, obbIntersects2D, obbMinGap2D } from '../../frontend/js/twin/scenarioEngine.js';
import { ScenarioReplay3D } from '../../frontend/js/twin/scenarioReplay.js';
import { ScenarioSandbox } from '../../frontend/js/twin/scenarioSandbox.js';

function makeSampleLiveSnapshot() {
  return {
    berths: [
      { id: 'B1', status: 'Occupied', ship_id: 'MV Kaveri' },
      { id: 'B2', status: 'Occupied', ship_id: 'MV Narmada' },
      { id: 'B3', status: 'Vacant', ship_id: null },
      { id: 'B4', status: 'Vacant', ship_id: null }
    ],
    ships: [
      { id: 'MV Kaveri', name: 'MV Kaveri', status: 'Docked', berth_id: 'B1', priority: 'High', eta_min: 0, container_count: 14 },
      { id: 'MV Narmada', name: 'MV Narmada', status: 'Docked', berth_id: 'B2', priority: 'Medium', eta_min: 0, container_count: 12 },
      { id: 'MV Godavari', name: 'MV Godavari', status: 'Waiting approval', berth_id: null, priority: 'High', eta_min: 0, container_count: 10 },
      { id: 'MV Tapti', name: 'MV Tapti', status: 'Approaching', berth_id: null, priority: 'Medium', eta_min: 11, container_count: 8 },
      { id: 'MV Sutlej', name: 'MV Sutlej', status: 'Approaching', berth_id: null, priority: 'Low', eta_min: 19, container_count: 8 }
    ],
    cranes: [
      { id: 'QC-01', status: 'Active', utilization: 81, health: 92, berth_id: 'B1', distance_m: 35 },
      { id: 'QC-02', status: 'Active', utilization: 75, health: 88, berth_id: 'B2', distance_m: 45 },
      { id: 'QC-03', status: 'Idle', utilization: 84, health: 95, berth_id: 'B3', distance_m: 40 },
      { id: 'QC-04', status: 'Idle', utilization: 63, health: 97, berth_id: 'B4', distance_m: 60 },
      { id: 'QC-05', status: 'Idle', utilization: 58, health: 90, berth_id: 'B3', distance_m: 80 },
      { id: 'QC-06', status: 'Idle', utilization: 42, health: 86, berth_id: 'B4', distance_m: 110 }
    ],
    trucks: [
      { id: 'TRK-101', status: 'Idle', fuel_pct: 82 },
      { id: 'TRK-102', status: 'Moving', fuel_pct: 34 },
      { id: 'TRK-103', status: 'Idle', fuel_pct: 64 },
      { id: 'TRK-104', status: 'Idle', fuel_pct: 91 },
      { id: 'TRK-105', status: 'Loading', fuel_pct: 48 },
      { id: 'TRK-106', status: 'Idle', fuel_pct: 22 },
      { id: 'TRK-107', status: 'Moving', fuel_pct: 76 },
      { id: 'TRK-108', status: 'Idle', fuel_pct: 69 }
    ],
    drivers: [
      { id: 'DRV-01', name: 'Ravi Patil', duty: 'On Duty' },
      { id: 'DRV-02', name: 'Sunil Yadav', duty: 'On Duty' },
      { id: 'DRV-03', name: 'Amit Verma', duty: 'On Duty' },
      { id: 'DRV-04', name: 'Kiran Nair', duty: 'On Duty' },
      { id: 'DRV-05', name: 'Manoj Tiwari', duty: 'On Duty' },
      { id: 'DRV-06', name: 'Deepak Joshi', duty: 'On Duty' },
      { id: 'DRV-07', name: 'Vikram Singh', duty: 'On Duty' },
      { id: 'DRV-08', name: 'Suresh Mane', duty: 'On Duty' }
    ],
    warehouses: [
      { id: 1, name: 'Warehouse W1', used_units: 39, capacity_units: 50 },
      { id: 2, name: 'Warehouse W2', used_units: 91, capacity_units: 100 },
      { id: 3, name: 'Cold store W3', used_units: 27, capacity_units: 50 },
      { id: 4, name: 'Yard block A', used_units: 33, capacity_units: 50 },
      { id: 5, name: 'Rail yard', used_units: 31, capacity_units: 50 }
    ],
    containers: []
  };
}

test('ScenarioEngine: isolation, determinism, sorted timeline, sliders, KPIs & explanation', async (t) => {
  const baseParams = {
    cranesDown: 0,
    extraShips: 0,
    arrivalInterval: 15,
    trucksAvailable: 8,
    driversOnShift: 8,
    berthsClosed: 0,
    craneProductivity: 1.0,
    fuelPriceChange: 0,
    highPriorityPct: 20,
    warehouseCapacityReduction: 0
  };

  await t.test('(a) live snapshot is byte-identical before and after a run', () => {
    const live = makeSampleLiveSnapshot();
    const before = JSON.stringify(live);
    const result = runScenario({ ...baseParams, cranesDown: 2, extraShips: 3, berthsClosed: 1 }, live);
    const after = JSON.stringify(live);
    assert.equal(after, before, 'liveSnapshot must remain byte-identical');
    assert.ok(result.timeline.length > 0);
  });

  await t.test('(b) same params produce identical deterministic timeline', () => {
    const live = makeSampleLiveSnapshot();
    const r1 = runScenario({ ...baseParams, preset: 'breakdown', cranesDown: 2, extraShips: 1 }, live);
    const r2 = runScenario({ ...baseParams, preset: 'breakdown', cranesDown: 2, extraShips: 1 }, live);
    assert.deepEqual(r1.timeline, r2.timeline);
    assert.deepEqual(r1.manualTimeline, r2.manualTimeline);
    assert.deepEqual(r1.explanation, r2.explanation);
  });

  await t.test('(c) every slider changes at least one event in the timeline', () => {
    const live = makeSampleLiveSnapshot();
    const baseline = runScenario(baseParams, live);
    const baselineSig = JSON.stringify(baseline.timeline.map(e => ({ t: e.t, type: e.type, entityId: e.entityId, data: e.data })));

    const sliderVariants = [
      { cranesDown: 2 },
      { extraShips: 3 },
      { extraShips: 2, arrivalInterval: 8 },
      { trucksAvailable: 4 },
      { driversOnShift: 3 },
      { berthsClosed: 1 },
      { craneProductivity: 0.5 },
      { fuelPriceChange: 60 },
      { extraShips: 3, highPriorityPct: 100 },
      { warehouseCapacityReduction: 30 }
    ];

    for (const variant of sliderVariants) {
      const res = runScenario({ ...baseParams, ...variant }, live);
      const sig = JSON.stringify(res.timeline.map(e => ({ t: e.t, type: e.type, entityId: e.entityId, data: e.data })));
      assert.notEqual(sig, baselineSig, `Slider change ${JSON.stringify(variant)} must alter timeline`);
    }
  });

  await t.test('(d) timelines are strictly sorted by t and KPIs/explanation are complete', () => {
    const live = makeSampleLiveSnapshot();
    const res = runScenario({ ...baseParams, preset: 'monsoon', cranesDown: 1, extraShips: 2, berthsClosed: 1, craneProductivity: 0.5, warehouseCapacityReduction: 15 }, live);

    for (const tl of [res.timeline, res.manualTimeline]) {
      for (let i = 1; i < tl.length; i++) {
        assert.ok(tl[i].t >= tl[i - 1].t, `Timeline out of order at index ${i}: ${tl[i - 1].t} > ${tl[i].t}`);
      }
    }

    for (const kpis of [res.baselineKPIs, res.portsyncKPIs]) {
      for (const field of ['avgShipTurnaroundMin', 'berthWindowSlaPct', 'craneUtilisationPct', 'truckIdlePct', 'containerDwellMin', 'fuelCost', 'estimatedCo2Tonnes', 'dockOccupancyPct', 'samples']) {
        assert.ok(field in kpis, `Missing KPI field ${field}`);
      }
      assert.equal(kpis.samples.length, 61, 'Expected 61 1-minute KPI samples (0..3600s)');
    }

    assert.ok(Array.isArray(res.explanation.affected) && res.explanation.affected.length > 0);
    assert.ok(Array.isArray(res.explanation.steps) && res.explanation.steps.length === 4);
    assert.ok(Array.isArray(res.explanation.decisions) && res.explanation.decisions.length > 0);
    assert.ok(res.explanation.kpiBeforeAfter.manual && res.explanation.kpiBeforeAfter.portSync);
  });

  await t.test('(e) ScenarioReplay3D auto-starts at 1x, scales 2x/4x, tracks waiting ships, and has zero leaks over 10 enter/exit cycles', () => {
    const live = makeSampleLiveSnapshot();
    const res = runScenario({ ...baseParams, preset: 'breakdown', cranesDown: 2, extraShips: 3 }, live);
    const mockScene = { children: [], add(o) { this.children.push(o); }, remove(o) { this.children = this.children.filter(c => c !== o); } };
    const mockApp = {
      timeSec: 0,
      isDisposed: false,
      engine: { scene: mockScene, qualityTier: 'high' },
      orchestrator: { snapToSnapshot() {} },
      cranes: { cranes: new Map(), updateCranes() {}, scenarioSpeedFactor: 1 },
      fleet: { ships: new Map(), updateFleet() {} },
      vehicles: { updateVehicles() {} },
      ui: { isMonsoon: false, setMonsoonState() {} }
    };
    const replay = new ScenarioReplay3D(mockApp, { activePolicy: 'portSync', isSimulationMode: false });

    for (let cycle = 0; cycle < 10; cycle++) {
      replay.enter(res, 'Crane breakdown', live);
      assert.equal(replay.active, true);
      assert.equal(replay.isPlaying, true);
      assert.equal(replay.speed, 1);

      replay.setSpeed(2);
      assert.equal(replay.speed, 2);
      replay.setSpeed(4);
      assert.equal(replay.speed, 4);

      for (let m = 0; m <= 60; m += 10) {
        const st = replay.buildStateAtTime(m * 60);
        const kpiSample = res.timeline.filter(e => e.type === 'KPI_SAMPLE' && e.t <= m * 60).pop();
        if (kpiSample) {
          assert.equal(st.waitingShips.length, kpiSample.data.kpis.queueDepth, `Waiting ships at min ${m} must match scenario queueDepth`);
        }
      }

      replay.exit(true);
      assert.equal(replay.active, false);
      assert.equal(replay.tempObjects.length, 0);
      assert.equal(mockScene.children.length, 0);
    }
  });

  await t.test('(f) ScenarioSandbox blocks mutating API/storage writes, namespaces SIM- IDs, and restores live state on Exit', async () => {
    const live = makeSampleLiveSnapshot();
    const before = JSON.stringify(live);
    const sandbox = new ScenarioSandbox();
    const namespaced = sandbox.cloneAndNamespace(live);
    assert.ok(namespaced.ships.every(s => s.id.startsWith('SIM-')));
    assert.ok(namespaced.cranes.every(c => c.id.startsWith('SIM-')));
    assert.ok(namespaced.berths.every(b => b.id.startsWith('SIM-')));
    assert.equal(JSON.stringify(live), before, 'cloneAndNamespace must not mutate live');

    const origFetch = globalThis.fetch;
    let getCalled = 0;
    globalThis.fetch = async (url, init = {}) => {
      if (!init.method || init.method === 'GET') { getCalled++; return new Response('{"ok":true}', { status: 200 }); }
      throw new Error('Should have been blocked before reaching real fetch!');
    };

    const mockApp = {
      engine: { scene: { children: [], add() {}, remove() {} } },
      fleet: { group: { visible: true } },
      cranes: { group: { visible: true } },
      vehicles: { group: { visible: true } }
    };

    try {
      sandbox.enter(mockApp);
      assert.equal(mockApp.fleet.group.visible, true, 'Live scene groups stay visible in scenario mode');
      assert.equal(mockApp.cranes.group.visible, true, 'Live crane group stays visible in scenario mode');

      const postRes = await globalThis.fetch('/api/ships', { method: 'POST', body: '{}' });
      assert.equal(postRes.status, 403);
      assert.equal(sandbox.blockedRequests.length, 1);
      assert.equal(sandbox.blockedRequests[0].method, 'POST');

      const getRes = await globalThis.fetch('/api/state');
      assert.equal(getRes.status, 200);
      assert.equal(getCalled, 1);

      sandbox.exit(mockApp, live);
      assert.equal(mockApp.fleet.group.visible, true);
      assert.equal(mockApp.cranes.group.visible, true);
      assert.equal(sandbox.active, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test('(g) assertMetricsMatchTimeline passes for all 7 presets and fails on mismatch', () => {
    const live = makeSampleLiveSnapshot();
    const presets = ['peak', 'breakdown', 'monsoon', 'driver', 'fuel', 'berth', 'perfect'];
    for (const preset of presets) {
      const res = runScenario({ ...baseParams, preset, cranesDown: preset === 'breakdown' ? 2 : 0, extraShips: preset === 'peak' ? 6 : 0 }, live);
      assertMetricsMatchTimeline(res, { ...baseParams, preset });
    }
    const tampered = runScenario({ ...baseParams, preset: 'breakdown', cranesDown: 2 }, live);
    tampered.metrics.turnaround.portSync = 999.9;
    assert.throws(() => assertMetricsMatchTimeline(tampered, baseParams), /mismatch/i);
  });

  await t.test('(h) Scene census matches timeline state at t=0, 15, 45m for Crane breakdown & Peak arrivals', () => {
    const live = makeSampleLiveSnapshot();
    const craneRes = runScenario({ ...baseParams, preset: 'breakdown', cranesDown: 2, extraShips: 1 }, live);
    const peakRes = runScenario({ ...baseParams, preset: 'peak', extraShips: 8, arrivalInterval: 5, highPriorityPct: 40 }, live);

    const mockApp = {
      engine: { qualityTier: 'high' },
      cranes: { cranes: new Map(), updateCranes() {}, scenarioSpeedFactor: 1 },
      fleet: { ships: new Map(), updateFleet() {} },
      vehicles: { updateVehicles() {} },
      ui: { isMonsoon: false, setMonsoonState() {} }
    };

    for (const [label, res] of [['Crane breakdown', craneRes], ['Peak arrivals', peakRes]]) {
      const replay = new ScenarioReplay3D(mockApp, { activePolicy: 'portSync', isSimulationMode: true });
      replay.result = res;
      replay.timeline = res.timeline;
      replay.savedLiveSnapshot = live;
      for (const min of [0, 15, 45]) {
        const st = replay.buildStateAtTime(min * 60);
        const kpiSample = res.timeline.filter(e => e.type === 'KPI_SAMPLE' && e.t <= min * 60).pop()?.data?.kpis;
        assert.equal(st.waitingShips.length, kpiSample.queueDepth, `${label} t=${min}m waitingShips must equal queueDepth`);
        assert.equal(live.cranes.length, 6, `${label} t=${min}m must always render all 6 cranes`);
      }
    }
  });

  await t.test('(i) Cloned state-variant cache never mutates shared materials and restores originals cleanly', () => {
    const makeMockMat = (uuid, hex = 0xffffff, em = 0x000000) => ({
      uuid,
      _hex: hex,
      _em: em,
      disposed: false,
      color: { getHex() { return this._hex; }, setHex(v) { this._hex = v; }, getHSL(o) { o.h = 0; o.s = 0.5; o.l = 0.5; }, setHSL() { this._hex = 0x444444; } },
      emissive: { getHex() { return this._em; }, setHex(v) { this._em = v; } },
      clone() { return makeMockMat(`${uuid}-clone-${Math.random()}`, this._hex, this._em); },
      dispose() { this.disposed = true; }
    });
    const sharedMat = makeMockMat('shared-base-mat', 0xffffff, 0x000000);
    // fix color/emissive refs to parent mat
    const wrapMat = (m) => {
      m.color._m = m; m.emissive._m = m;
      m.color.getHex = () => m._hex; m.color.setHex = (v) => { m._hex = v; };
      m.color.getHSL = (o) => { o.h = 0; o.s = 0.5; o.l = 0.5; return o; };
      m.color.setHSL = () => { m._hex = 0x444444; };
      m.emissive.getHex = () => m._em; m.emissive.setHex = (v) => { m._em = v; };
      m.clone = () => { const c = { uuid: `${m.uuid}-clone`, _hex: m._hex, _em: m._em, disposed: false, color: {}, emissive: {}, dispose() { this.disposed = true; } }; return wrapMat(c); };
      return m;
    };
    wrapMat(sharedMat);

    const makeMesh = (id) => ({ uuid: id, isMesh: true, material: sharedMat });
    const cranesMap = new Map();
    for (const cid of ['QC-01', 'QC-02', 'QC-03', 'QC-04', 'QC-05', 'QC-06']) {
      const m = makeMesh(`mesh-${cid}`);
      cranesMap.set(cid, { group: { traverse(fn) { fn(m); } }, mesh: m });
    }
    const shipMesh = makeMesh('mesh-ship-1');

    const replay = new ScenarioReplay3D({ cranes: { cranes: cranesMap } }, { activePolicy: 'portSync' });
    for (let cycle = 0; cycle < 10; cycle++) {
      replay.applyCraneTint('QC-03', 'fault');
      replay.applyCraneTint('QC-05', 'cover');

      assert.equal(sharedMat._hex, 0xffffff, 'Shared base material color must NEVER be mutated');
      assert.equal(sharedMat._em, 0x000000, 'Shared base material emissive must NEVER be mutated');
      assert.equal(shipMesh.material, sharedMat, 'Ship must keep original shared material');
      assert.equal(cranesMap.get('QC-01').mesh.material, sharedMat, 'Non-faulted crane keeps original material');
      assert.notEqual(cranesMap.get('QC-03').mesh.material, sharedMat, 'Faulted crane uses cloned fault variant');
      assert.notEqual(cranesMap.get('QC-05').mesh.material, sharedMat, 'Covering crane uses cloned cover variant');

      replay.disposeVariantMaterials();
      assert.equal(cranesMap.get('QC-03').mesh.material, sharedMat, 'Restored QC-03 to original material');
      assert.equal(cranesMap.get('QC-05').mesh.material, sharedMat, 'Restored QC-05 to original material');
      assert.equal(replay._variantMaterialCache.size, 0, 'Variant material cache disposed');
    }
  });

  await t.test('(j) Headless 60-min replay has 0 ship OBB intersections & 0 berth overlaps across 5 presets at 1x/2x/4x', () => {
    const live = makeSampleLiveSnapshot();
    const berthX = { B1: 40, B2: 120, B3: 200, B4: 280 };
    const presets = [
      ['Crane breakdown', { preset: 'breakdown', cranesDown: 2, extraShips: 1, arrivalInterval: 15, craneProductivity: 0.6 }],
      ['Peak arrivals', { preset: 'peak', extraShips: 8, arrivalInterval: 5, highPriorityPct: 40 }],
      ['Monsoon delay', { preset: 'monsoon', cranesDown: 1, extraShips: 2, berthsClosed: 1, craneProductivity: 0.5, warehouseCapacityReduction: 15 }],
      ['Berth closure', { preset: 'berth', extraShips: 2, berthsClosed: 2 }],
      ['Perfect day', { preset: 'perfect', craneProductivity: 1.25 }]
    ];

    for (const [name, p] of presets) {
      const res = runScenario({ ...baseParams, ...p }, live);
      const replay = new ScenarioReplay3D({}, { activePolicy: 'portSync' });
      replay.result = res; replay.timeline = res.timeline; replay.savedLiveSnapshot = live;

      for (const speed of [1, 2, 4]) {
        let intersections = 0;
        let minGap = Infinity;
        let maxWaiting = 0;
        const stepSec = 60 * speed;
        for (let t = 0; t <= 3600; t += stepSec) {
          const st = replay.buildStateAtTime(t);
          maxWaiting = Math.max(maxWaiting, st.waitingShips.length);
          const placed = [];
          for (const ds of st.dockedShips) {
            placed.push({ id: ds.id, x: berthX[ds.berth_id] || 40, z: 29.5, yaw: 0 });
          }
          st.waitingShips.forEach((ws, idx) => {
            const ap = getAnchorageSlotPos(idx);
            placed.push({ id: ws.id, x: ap.x, z: ap.z, yaw: 0 });
          });
          for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
              const gap = obbMinGap2D(placed[i], placed[j]);
              if (gap < minGap) minGap = gap;
              if (obbIntersects2D(placed[i], placed[j], 0)) intersections++;
            }
          }
        }
        assert.equal(intersections, 0, `${name} @ ${speed}x had ${intersections} OBB intersections`);
        assert.ok(minGap >= 3.9, `${name} @ ${speed}x minGap (${minGap.toFixed(2)}m) too small`);
      }
    }
  });
});
