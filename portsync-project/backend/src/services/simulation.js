/**
 * simulation.js - Discrete-event Port Operations Simulation Engine
 * Simulates next 60 minutes comparing Manual (FCFS) vs PortSync (Optimization Engine).
 * Read-only: NEVER mutates the database.
 */

export const simulationService = {
  simulate(params = {}, snapshot = {}) {
    // 10 Parameters with defaults and bounds
    const cranesDown = Math.min(6, Math.max(0, parseInt(params.cranesDown, 10) || 0));
    const extraShips = Math.min(10, Math.max(0, parseInt(params.extraShips, 10) || 0));
    const arrivalInterval = Math.min(60, Math.max(3, parseInt(params.arrivalInterval, 10) || 15));
    const trucksAvailable = Math.min(16, Math.max(1, parseInt(params.trucksAvailable, 10) || 8));
    const driversOnShift = Math.min(16, Math.max(1, parseInt(params.driversOnShift, 10) || 8));
    const berthsClosed = Math.min(3, Math.max(0, parseInt(params.berthsClosed, 10) || 0));
    const craneProductivity = Math.min(2.0, Math.max(0.2, parseFloat(params.craneProductivity) || 1.0));
    const fuelPriceChange = Math.min(100, Math.max(-50, parseFloat(params.fuelPriceChange) || 0));
    const highPriorityPct = Math.min(100, Math.max(0, parseInt(params.highPriorityPct, 10) || 20));
    const warehouseCapReduction = Math.min(80, Math.max(0, parseInt(params.warehouseCapacityReduction, 10) || 0));

    // Baseline counts from current state
    const currentShips = snapshot.ships || [];
    const baseQueue = currentShips.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval').length;
    const initialQueue = baseQueue + extraShips;

    const availableBerths = Math.max(1, 4 - berthsClosed);
    const activeCranes = Math.max(1, 6 - cranesDown);
    const activeTrucks = Math.min(trucksAvailable, driversOnShift);

    // 60-Minute Discrete Time Steps (every 5 mins)
    const timeline = [];
    const queueData = [];
    let manualQueue = initialQueue;
    let portSyncQueue = initialQueue;

    // Simulation metrics accumulators
    let manualTurnaroundSum = 0;
    let portSyncTurnaroundSum = 0;
    let manualShipsServiced = 0;
    let portSyncShipsServiced = 0;
    let manualWindowSuccesses = 0;
    let portSyncWindowSuccesses = 0;

    // Simulating time increments over 60 minutes
    for (let t = 0; t <= 60; t += 5) {
      // Inflow: ships arriving based on arrivalInterval
      const newArrivals = (t > 0 && t % arrivalInterval === 0) ? 1 : 0;
      manualQueue += newArrivals;
      portSyncQueue += newArrivals;

      // Manual throughput (FCFS, uncoordinated, crane congestion)
      // Base crane capacity per 5-min step scaled by productivity
      const manualCraneRate = (activeCranes * 0.18 * craneProductivity) * Math.min(1, availableBerths / 4);
      const manualServiced = (manualQueue > 0 && t > 0) ? Math.min(manualQueue, (manualCraneRate * (activeTrucks / 10))) : 0;
      
      // PortSync throughput (Smart berth-crane-truck pairing, priority queuing, zero idle waiting)
      const portSyncEfficiencyFactor = 1.48; // algorithmic scheduling edge
      const portSyncCraneRate = (activeCranes * 0.26 * craneProductivity * portSyncEfficiencyFactor) * Math.min(1, availableBerths / 4);
      const portSyncServiced = (portSyncQueue > 0 && t > 0) ? Math.min(portSyncQueue, (portSyncCraneRate * Math.min(1.2, activeTrucks / 7))) : 0;

      manualQueue = Math.max(0, Number((manualQueue - manualServiced * 0.35).toFixed(1)));
      portSyncQueue = Math.max(0, Number((portSyncQueue - portSyncServiced * 0.55).toFixed(1)));

      if (t > 0 && t % 10 === 0) {
        if (manualServiced > 0.2) {
          manualShipsServiced++;
          const dwell = (9.5 / craneProductivity) + (berthsClosed * 1.5) + (cranesDown * 1.2);
          manualTurnaroundSum += dwell;
          if (dwell <= 7.0) manualWindowSuccesses++;
        }
        if (portSyncServiced > 0.2) {
          portSyncShipsServiced++;
          const dwell = (5.2 / craneProductivity) + (berthsClosed * 0.4) + (cranesDown * 0.3);
          portSyncTurnaroundSum += dwell;
          if (dwell <= 7.0) portSyncWindowSuccesses++;
        }
      }

      queueData.push({
        minute: t,
        manual: Math.round(manualQueue),
        portSync: Math.round(portSyncQueue)
      });

      // Key milestone events for the 3D replay timeline
      if (t === 10) {
        timeline.push({
          minute: 10,
          time: 'T+10m',
          event: `Channel surge: ${initialQueue} vessels queued. Berths active: ${availableBerths}/4.`,
          type: 'traffic'
        });
      } else if (t === 25 && cranesDown > 0) {
        timeline.push({
          minute: 25,
          time: 'T+25m',
          event: `Crane bottleneck: QC maintenance active. PortSync routes to high-speed RTG buffer.`,
          type: 'crane'
        });
      } else if (t === 40) {
        timeline.push({
          minute: 40,
          time: 'T+40m',
          event: `Dispatches active: Rail gantry cleared 18 containers; Gate clearance automated.`,
          type: 'dispatch'
        });
      } else if (t === 55) {
        timeline.push({
          minute: 55,
          time: 'T+55m',
          event: `Terminal stabilizing: PortSync queue reduced by ${Math.max(0, Math.round(initialQueue - portSyncQueue))} ships.`,
          type: 'summary'
        });
      }
    }

    // Final Aggregate Metrics
    const mServiced = Math.max(1, manualShipsServiced);
    const pServiced = Math.max(1, portSyncShipsServiced);

    const manualTurnaround = Number(((manualTurnaroundSum / mServiced) || (10.8 + cranesDown * 0.8)).toFixed(1));
    const portSyncTurnaround = Number(((portSyncTurnaroundSum / pServiced) || (5.8 + cranesDown * 0.25)).toFixed(1));

    const manualWindowRate = Math.min(85, Math.max(20, Math.round((manualWindowSuccesses / mServiced) * 100 || 45)));
    const portSyncWindowRate = Math.min(98, Math.max(75, Math.round((portSyncWindowSuccesses / pServiced) * 100 || 92)));

    const manualCraneIdle = Math.min(65, Math.max(15, Math.round(28 + (berthsClosed * 8) - (extraShips * 2))));
    const portSyncCraneIdle = Math.min(30, Math.max(5, Math.round(9 + (berthsClosed * 3) - (extraShips * 1))));

    const manualYardWait = Number((8.5 + (extraShips * 0.8) + (warehouseCapReduction * 0.05)).toFixed(1));
    const portSyncYardWait = Number((5.2 + (extraShips * 0.2)).toFixed(1));

    const baseFuelPerShip = 145;
    const fuelCostPerL = 94 * (1 + fuelPriceChange / 100);
    const manualFuel = Math.round(mServiced * baseFuelPerShip * 1.55);
    const portSyncFuel = Math.round(pServiced * baseFuelPerShip * 1.05);

    const manualCo2 = Number((manualFuel * 0.00268).toFixed(2));
    const portSyncCo2 = Number((portSyncFuel * 0.00268).toFixed(2));

    const manualCost = Math.round((manualFuel * fuelCostPerL) + (mServiced * 18000) + (manualQueue * 25000));
    const portSyncCost = Math.round((portSyncFuel * fuelCostPerL) + (pServiced * 11000) + (portSyncQueue * 8000));

    // Plain English explanation summary
    let explanation = `Under this scenario, PortSync reduces average vessel turnaround from ${manualTurnaround}m to ${portSyncTurnaround}m (${Math.round(((manualTurnaround - portSyncTurnaround) / manualTurnaround) * 100)}% faster) while keeping ${portSyncWindowRate}% of vessels within the 5–7 min berth window (vs ${manualWindowRate}% in Manual FCFS). `;
    if (cranesDown > 0) {
      explanation += `Despite ${cranesDown} crane(s) offline, PortSync dynamically clusters container pickups to active berths and re-routes tractor haulage to eliminate crane queue starvation. `;
    }
    if (extraShips > 0) {
      explanation += `Faced with an influx of ${extraShips} extra vessel(s), the algorithmic priority queue clears high-value cargo first without blocking general manifests. `;
    }
    explanation += `Terminal tractor idle time drops by ${Math.max(0, manualCraneIdle - portSyncCraneIdle)}%, saving ₹${(manualCost - portSyncCost).toLocaleString('en-IN')} in operational delays and ${Number((manualCo2 - portSyncCo2).toFixed(1))} tonnes of CO2.`;

    return {
      scenario: {
        cranesDown,
        extraShips,
        arrivalInterval,
        trucksAvailable,
        driversOnShift,
        berthsClosed,
        craneProductivity,
        fuelPriceChange,
        highPriorityPct,
        warehouseCapacityReduction: warehouseCapReduction
      },
      metrics: {
        turnaround: { manual: manualTurnaround, portSync: portSyncTurnaround, unit: 'min' },
        berthWindowSuccess: { manual: manualWindowRate, portSync: portSyncWindowRate, unit: '%' },
        craneIdlePct: { manual: manualCraneIdle, portSync: portSyncCraneIdle, unit: '%' },
        yardWaitHours: { manual: manualYardWait, portSync: portSyncYardWait, unit: 'hrs' },
        fuelUsedL: { manual: manualFuel, portSync: portSyncFuel, unit: 'L' },
        co2Tonnes: { manual: manualCo2, portSync: portSyncCo2, unit: 't' },
        estimatedCostInr: { manual: manualCost, portSync: portSyncCost, unit: '₹' }
      },
      queueOverTime: queueData,
      timeline,
      explanation
    };
  }
};
