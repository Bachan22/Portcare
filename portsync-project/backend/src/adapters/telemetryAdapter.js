import { publish } from '../events.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';

class TelemetryAdapter {
  constructor() {
    this.timer = null;
    this.status = 'simulated';
    this.adapterReady = true;
    this.intervalMs = 4000;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.tick();
    }, this.intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  tick() {
    try {
      const vehicles = vehicleRepository.findAll();
      if (!vehicles || !vehicles.length) return;

      // Select one active or moving vehicle to emit telemetry update for
      const moving = vehicles.filter(v => v.status === 'Moving' || v.status === 'Loading');
      const target = moving.length ? moving[Math.floor(Math.random() * moving.length)] : vehicles[0];

      const packet = {
        type: 'TELEMETRY_SAMPLE',
        timestamp: new Date().toISOString(),
        vehicleId: target.id,
        lat: 18.9490 + (Math.random() - 0.5) * 0.005,
        lng: 72.9510 + (Math.random() - 0.5) * 0.005,
        speedKmh: target.status === 'Moving' ? Math.round(15 + Math.random() * 20) : 0,
        fuelPct: target.fuel_pct,
        healthPct: target.health_pct
      };

      publish({
        type: 'TELEMETRY_UPDATE',
        entity: 'vehicle',
        id: target.id,
        telemetry: packet
      });
    } catch (e) {
      // Non-blocking telemetry simulation
    }
  }

  getStatus() {
    return {
      status: this.status,
      adapter: 'ready',
      protocol: 'MQTT / Virtual IoT Bridge',
      activeStream: !!this.timer,
      sampleRateSec: this.intervalMs / 1000,
      description: 'Plug-in point for hardware IoT gateways and vehicle CAN bus telemetry.'
    };
  }
}

export const telemetryAdapter = new TelemetryAdapter();
