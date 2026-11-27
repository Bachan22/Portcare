import { getDatabase } from '../db/database.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
import { warehouseRepository } from '../repositories/warehouseRepository.js';
import { generateContainers } from '../db/seed.js';
import { publish } from '../events.js';

const STAGE_LOCATIONS = ['On ship', 'Yard', 'Quay', 'In transit', 'Delivered'];
const STAGE_NAMES = ['Waiting queue', 'Allocated', 'Loading slot', 'In transit', 'Delivered'];

export const containerService = {
  getAll() {
    return containerRepository.findAll();
  },

  getById(id) {
    return containerRepository.findById(id);
  },

  search(query) {
    return containerRepository.search(query);
  },

  moveContainers({ ids, toStage }) {
    if (!Array.isArray(ids) || ids.length === 0) {
      const err = new Error('ids must be a non-empty array of container IDs');
      err.status = 400;
      throw err;
    }

    const targetStage = Number(toStage);
    if (!Number.isInteger(targetStage) || targetStage < 0 || targetStage > 4) {
      const err = new Error('toStage must be an integer between 0 and 4');
      err.status = 400;
      throw err;
    }

    const db = getDatabase();

    const execute = db.transaction(() => {
      const updatedList = [];

      for (const id of ids) {
        const container = containerRepository.findById(id, db);
        if (!container) {
          const err = new Error(`Container not found: ${id}`);
          err.status = 404;
          throw err;
        }

        if (targetStage !== container.stage + 1) {
          const err = new Error(
            `Invalid move for ${id}: containers can only move forward one stage at a time (currently ${STAGE_NAMES[container.stage]}, requested ${STAGE_NAMES[targetStage]}).`
          );
          err.status = 400;
          throw err;
        }

        if (container.stage === 0 && targetStage === 1) {
          const ship = shipRepository.findByName(container.ship_id, db);
          if (!ship || ship.status !== 'Docked') {
            const err = new Error(`Ship ${container.ship_id} must be allocated to a berth before moving containers to Allocated.`);
            err.status = 409;
            err.needsAllocation = true;
            err.shipId = container.ship_id;
            throw err;
          }
        }

        const nextLocation = targetStage === 2 ? 'Quay' : STAGE_LOCATIONS[targetStage];
        const updated = containerRepository.update(id, {
          stage: targetStage,
          location: nextLocation
        }, db);
        updatedList.push(updated);
      }

      warehouseRepository.recomputeAllUtilizations(db);
      return updatedList;
    });

    const updated = execute();
    publish({
      type: 'CONTAINERS_MOVED',
      entity: 'container',
      ids: updated.map(c => c.id),
      toStage: targetStage
    });

    return {
      containers: updated,
      stageName: STAGE_NAMES[targetStage]
    };
  },

  advanceContainer(id) {
    const container = containerRepository.findById(id);
    if (!container) {
      const err = new Error(`Container not found: ${id}`);
      err.status = 404;
      throw err;
    }
    if (container.stage >= 4) {
      return {
        container,
        stageName: STAGE_NAMES[container.stage]
      };
    }

    const res = this.moveContainers({ ids: [id], toStage: container.stage + 1 });
    return {
      container: res.containers[0],
      stageName: res.stageName
    };
  },

  addContainer({ shipName, cargoType = 'General', priority = 'Medium' }) {
    const db = getDatabase();

    const execute = db.transaction(() => {
      const ship = shipRepository.findByName(shipName, db);
      if (!ship) {
        const err = new Error(`Ship not found: ${shipName}`);
        err.status = 404;
        throw err;
      }

      const stage = ship.status === 'Docked' ? 1 : 0;
      const location = ship.status === 'Docked' ? `Berth ${ship.berth_id}` : 'On ship';
      const newContainers = generateContainers(shipName, 1, cargoType, priority, stage, location);
      containerRepository.create(newContainers[0], db);
      return newContainers[0];
    });

    const created = execute();
    publish({ type: 'CONTAINER_ADDED', entity: 'container', id: created.id });
    return created;
  }
};
