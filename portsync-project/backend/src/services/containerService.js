import { getDatabase } from '../db/database.js';
import { containerRepository } from '../repositories/containerRepository.js';
import { shipRepository } from '../repositories/shipRepository.js';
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

  advanceContainer(id) {
    const db = getDatabase();

    const execute = db.transaction(() => {
      const container = containerRepository.findById(id, db);
      if (!container) {
        const err = new Error(`Container not found: ${id}`);
        err.status = 404;
        throw err;
      }

      if (container.stage >= 4) {
        return container; // Already delivered
      }

      const nextStage = container.stage + 1;
      // In frontend: c.loc = c.s == 2 ? "Quay" : LOC[c.s]
      const nextLocation = nextStage === 2 ? 'Quay' : STAGE_LOCATIONS[nextStage];

      const updated = containerRepository.update(id, {
        stage: nextStage,
        location: nextLocation
      }, db);

      return updated;
    });

    const updated = execute();
    publish({ type: 'CONTAINER_ADVANCED', entity: 'container', id: updated.id, data: updated });
    return {
      container: updated,
      stageName: STAGE_NAMES[updated.stage]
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

      const newContainers = generateContainers(shipName, 1, cargoType, priority, 0, 'On ship');
      containerRepository.create(newContainers[0], db);
      return newContainers[0];
    });

    const created = execute();
    publish({ type: 'CONTAINER_ADDED', entity: 'container', id: created.id });
    return created;
  }
};
