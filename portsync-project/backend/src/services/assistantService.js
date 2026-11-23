import { shipRepository } from '../repositories/shipRepository.js';
import { berthRepository } from '../repositories/berthRepository.js';
import { craneRepository } from '../repositories/craneRepository.js';
import { vehicleRepository } from '../repositories/vehicleRepository.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { alertRepository } from '../repositories/alertRepository.js';

const STAGE_NAMES = ['Waiting queue', 'Allocated', 'Loading slot', 'In transit', 'Delivered'];

export const assistantService = {
  async answer(question) {
    const q = (question || '').trim().toLowerCase();

    // 1. Container ID tracking query
    const containerMatch = q.match(/[a-z]{4}\d{7,}/i);
    if (containerMatch) {
      const containerId = containerMatch[0].toUpperCase();
      const cont = containerRepository.findById(containerId);
      if (cont) {
        const stageName = STAGE_NAMES[cont.stage] || `stage ${cont.stage}`;
        return `${cont.id} is on ${cont.ship_id}, stage ${stageName}, at ${cont.location}.`;
      }
      return `Container ${containerId} was not found in the terminal records.`;
    }

    // 2. Ships waiting / queue
    if (/ship|waiting|queue/.test(q)) {
      const ships = shipRepository.findAll();
      const waiting = ships.filter(s => s.status === 'Approaching' || s.status === 'Waiting approval');
      if (waiting.length) {
        return `${waiting.length} ships waiting: ${waiting.map(s => s.name).join(', ')}.`;
      }
      return 'No ships are waiting.';
    }

    // 3. Berths / docks
    if (/berth|dock/.test(q)) {
      const berths = berthRepository.findAll();
      const free = berths.filter(b => b.status === 'Vacant');
      if (free.length) {
        return `Free berths: ${free.map(b => b.id).join(', ')}.`;
      }
      return 'No berth is free right now.';
    }

    // 4. Cranes
    if (/crane/.test(q)) {
      const cranes = craneRepository.findAll();
      const idle = cranes.filter(c => c.status === 'Idle');
      if (idle.length) {
        return `Idle cranes: ${idle.map(c => c.id).join(', ')}.`;
      }
      return 'Idle cranes: none.';
    }

    // 5. Alerts / delays / problems
    if (/alert|delay|problem/.test(q)) {
      const alerts = alertRepository.findAll();
      if (alerts.length) {
        return alerts[0].message;
      }
      return 'No active alerts.';
    }

    // 6. Trucks / vehicles / fleet
    if (/truck|vehicle|fleet/.test(q)) {
      const vehicles = vehicleRepository.findAll();
      const idle = vehicles.filter(v => v.status === 'Idle');
      return `${idle.length} vehicles are idle and ready.`;
    }

    return 'I can answer about ships, berths, cranes, vehicles, alerts and container IDs.';
  }
};
