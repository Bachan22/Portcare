import { getDatabase } from '../db/database.js';
import { publish } from '../events.js';

export const craneTaskService = {
  getTasksByCrane(craneId) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM crane_tasks WHERE crane_id = ? ORDER BY id DESC').all(craneId);
  },

  getAllTasks() {
    const db = getDatabase();
    return db.prepare('SELECT * FROM crane_tasks ORDER BY id DESC').all();
  },

  getTaskById(id) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM crane_tasks WHERE id = ?').get(id);
  },

  createTask({ craneId, operatorName, shipName, berthId, taskType, containersTarget = 6 }) {
    const db = getDatabase();
    const count = db.prepare('SELECT COUNT(*) as cnt FROM crane_tasks').get().cnt;
    const id = `TSK-CR-${String(count + 1).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO crane_tasks (id, crane_id, operator_name, ship_name, berth_id, task_type, containers_target, containers_completed, status, started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'In Progress', ?)
    `).run(id, craneId, operatorName, shipName, berthId, taskType, containersTarget, nowIso);

    // Set crane to Active
    db.prepare('UPDATE cranes SET status = "Active" WHERE id = ?').run(craneId);

    publish({
      type: 'CRANE_TASK_CREATED',
      taskId: id,
      craneId,
      operatorName,
      status: 'In Progress',
      timestamp: nowIso
    });

    return this.getTaskById(id);
  },

  updateTaskStatus(taskId, status, notes = null) {
    const db = getDatabase();
    const task = this.getTaskById(taskId);
    if (!task) {
      const err = new Error(`Crane task not found: ${taskId}`);
      err.status = 404;
      throw err;
    }

    const nowIso = new Date().toISOString();
    const updates = { status };
    if (notes) updates.notes = notes;

    if (status === 'Completed') {
      updates.completed_at = nowIso;
      updates.containers_completed = task.containers_target;
      db.prepare('UPDATE cranes SET status = "Idle" WHERE id = ?').run(task.crane_id);
    } else if (status === 'Breakdown') {
      db.prepare('UPDATE cranes SET status = "Maintenance", health = 45 WHERE id = ?').run(task.crane_id);
      db.prepare(`
        INSERT INTO alerts (level, message, created_at, dismissed)
        VALUES ('bd', 'CRANE BREAKDOWN: ' || ? || ' reported by operator. Emergency repair requested.', ?, 0)
      `).run(task.crane_id, nowIso);
    }

    const setClause = Object.keys(updates).map(k => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE crane_tasks SET ${setClause} WHERE id = @id`).run({ ...updates, id: taskId });

    publish({
      type: 'CRANE_TASK_STATUS_UPDATED',
      taskId,
      craneId: task.crane_id,
      status,
      timestamp: nowIso
    });

    return this.getTaskById(taskId);
  },

  incrementContainer(taskId) {
    const db = getDatabase();
    const task = this.getTaskById(taskId);
    if (!task) throw new Error('Task not found');
    const newCount = task.containers_completed + 1;
    const isCompleted = newCount >= task.containers_target;
    return this.updateTaskStatus(taskId, isCompleted ? 'Completed' : 'In Progress', `Completed container ${newCount}/${task.containers_target}`);
  }
};
