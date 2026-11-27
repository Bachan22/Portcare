import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { maintenanceRepository } from '../repositories/maintenanceRepository.js';

export const forecastService = {
  getForecast() {
    const cranes = craneRepository.findAll();
    const vehicles = vehicleRepository.findAll();
    const ships = shipRepository.findAll();
    const maintTasks = maintenanceRepository.findAll();

    // 1. Next 2-Hour Arrivals Forecast (4x 30-min windows)
    const now = new Date();
    const windows = [];
    const approachingCount = ships.filter(s => s.status === 'Approaching').length;

    for (let i = 1; i <= 4; i++) {
      const windowStartMin = i * 30;
      const expectedShips = Math.max(0, Math.round(approachingCount * 0.4 + (i % 2 === 0 ? 1 : 0)));
      windows.push({
        interval: `+${windowStartMin - 30}m to +${windowStartMin}m`,
        expectedVessels: expectedShips,
        estimatedContainerVolume: expectedShips * 8,
        confidence: 88 - i * 4,
        peakWindow: i === 2
      });
    }

    // 2. Predictive Maintenance Risk Score per Asset
    const assetRisks = [];

    cranes.forEach(c => {
      // Risk from wear (utilization), low health, and maintenance history
      const hasOpenMaint = maintTasks.some(m => m.asset === c.id && m.status === 'Open');
      let riskScore = Math.max(0, Math.min(100, Math.round(
        (100 - c.health) * 0.5 + (c.utilization * 0.3) + (hasOpenMaint ? 25 : 0)
      )));

      let level = 'low';
      let recommendation = 'Nominal operating parameters';
      if (riskScore >= 65 || c.status === 'Maintenance') {
        level = 'high';
        recommendation = 'Immediate mechanical inspection recommended (hydraulic pressure)';
      } else if (riskScore >= 40) {
        level = 'medium';
        recommendation = 'Schedule cable lubrication in next maintenance window';
      }

      assetRisks.push({
        id: c.id,
        type: 'Quay Crane',
        health: c.health,
        utilization: c.utilization,
        riskScore,
        riskLevel: level,
        recommendation
      });
    });

    vehicles.forEach(v => {
      const hasOpenMaint = maintTasks.some(m => m.asset === v.id && m.status === 'Open');
      let riskScore = Math.max(0, Math.min(100, Math.round(
        (100 - v.health_pct) * 0.5 + (v.fuel_pct < 30 ? 20 : 0) + (hasOpenMaint ? 25 : 0)
      )));

      let level = 'low';
      let recommendation = 'Nominal battery and tyre state';
      if (riskScore >= 65 || v.status === 'Maintenance') {
        level = 'high';
        recommendation = 'Critical brake pad / transmission service due';
      } else if (riskScore >= 40) {
        level = 'medium';
        recommendation = 'Plan battery recharge and steering alignment check';
      }

      assetRisks.push({
        id: v.id,
        type: 'Terminal Truck',
        health: v.health_pct,
        fuel: v.fuel_pct,
        riskScore,
        riskLevel: level,
        recommendation
      });
    });

    assetRisks.sort((a, b) => b.riskScore - a.riskScore);

    return {
      model: 'Moving Average + Wear Factor Heuristic v2',
      generatedAt: now.toISOString(),
      arrivalsForecast: {
        lookaheadMinutes: 120,
        intervals: windows,
        summary: `Anticipating ${windows.reduce((sum, w) => sum + w.expectedVessels, 0)} arrivals across the next 2 hours.`
      },
      predictiveMaintenance: {
        highRiskCount: assetRisks.filter(a => a.riskLevel === 'high').length,
        mediumRiskCount: assetRisks.filter(a => a.riskLevel === 'medium').length,
        assets: assetRisks
      }
    };
  }
};
