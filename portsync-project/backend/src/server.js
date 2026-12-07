import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { ZodError } from 'zod';
import { config } from './config.js';
import { getDatabase, closeDatabase, acquireDbLock, releaseDbLock } from './db/database.js';
import { migrate } from './db/migrate.js';
import { seed } from './db/seed.js';
import { startSimulator } from './simulator.js';

// Route imports
import stateRoute from './routes/stateRoute.js';
import kpisRoute from './routes/kpisRoute.js';
import shipsRoute from './routes/shipsRoute.js';
import allocationRoute from './routes/allocationRoute.js';
import berthsRoute from './routes/berthsRoute.js';
import vehiclesRoute from './routes/vehiclesRoute.js';
import driversRoute from './routes/driversRoute.js';
import cranesRoute from './routes/cranesRoute.js';
import maintenanceRoute from './routes/maintenanceRoute.js';
import containersRoute from './routes/containersRoute.js';
import dispatchesRoute from './routes/dispatchesRoute.js';
import alertsRoute from './routes/alertsRoute.js';
import twinRoute from './routes/twinRoute.js';
import assistantRoute from './routes/assistantRoute.js';
import eventsRoute from './routes/eventsRoute.js';
import adminRoute from './routes/adminRoute.js';
import winningRoute from './routes/winningRoute.js';
import authRoute from './routes/authRoute.js';
import driverTripRoute from './routes/driverTripRoute.js';
import craneTaskRoute from './routes/craneTaskRoute.js';
import warehousesRoute from './routes/warehousesRoute.js';
import exportRoutes from './routes/exportRoutes.js';
import { authenticate } from './middleware/authMiddleware.js';
import { telemetryAdapter } from './adapters/telemetryAdapter.js';
import { autopilotService } from './services/autopilotService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // API Routes mounted under /api with RBAC authentication context
  const apiRouter = express.Router();
  apiRouter.use(authenticate);
  apiRouter.use(authRoute);
  apiRouter.use(driverTripRoute);
  apiRouter.use(craneTaskRoute);
  apiRouter.use(stateRoute);
  apiRouter.use(kpisRoute);
  apiRouter.use(shipsRoute);
  apiRouter.use(allocationRoute);
  apiRouter.use(berthsRoute);
  apiRouter.use(vehiclesRoute);
  apiRouter.use(driversRoute);
  apiRouter.use(cranesRoute);
  apiRouter.use(maintenanceRoute);
  apiRouter.use(containersRoute);
  apiRouter.use(dispatchesRoute);
  apiRouter.use(warehousesRoute);
  apiRouter.use(exportRoutes);
  apiRouter.use(alertsRoute);
  apiRouter.use(twinRoute);
  apiRouter.use(assistantRoute);
  apiRouter.use(eventsRoute);
  apiRouter.use(adminRoute);
  apiRouter.use(winningRoute);

  app.use('/api', apiRouter);

  // Serve static frontend at "/"
  const frontendDir = config.frontendPath || path.resolve(__dirname, '../../frontend');
  app.use(express.static(frontendDir));

  // 404 handler for unmatched API routes
  app.use('/api/*', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  // Global Error Handler - always returns { "error": "message" }
  app.use((err, req, res, next) => {
    if (err instanceof ZodError) {
      const message = err.errors.map(e => e.message).join(', ') || 'Validation error';
      return res.status(400).json({ error: message });
    }

    const statusCode = err.status || err.statusCode || 500;
    const message = err.message || 'Internal Server Error';
    const body = { error: message };
    if (err.needsAllocation) {
      body.needsAllocation = true;
      body.shipId = err.shipId;
    }
    res.status(statusCode).json(body);
  });

  return app;
}

// Auto-start server when run directly
if (process.argv[1] && (process.argv[1].endsWith('server.js') || process.argv[1].includes('server'))) {
  try {
    acquireDbLock(config.dbPath);
  } catch (lockErr) {
    console.error(lockErr.message);
    process.exit(1);
  }

  const db = getDatabase();
  migrate(db);
  const berthCount = db.prepare('SELECT COUNT(*) as cnt FROM berths').get().cnt;
  if (berthCount === 0) {
    seed(db);
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`PortSync server running at http://localhost:${config.port}`);
    console.log(`Serving frontend from: ${config.frontendPath}`);
    startSimulator();
    telemetryAdapter.start();
    if (process.argv.includes('--demo') || process.env.PORTCARE_AUTOPILOT === '1') {
      console.log('Autopilot demo mode enabled from CLI');
      autopilotService.start(1);
    }
  });

  // Graceful shutdown: close HTTP server, SQLite DB, and lockfile cleanly
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('Shutting down PortSync server...');
    server.close(() => {
      try { closeDatabase(); } catch {}
      try { releaseDbLock(config.dbPath); } catch {}
      process.exit(0);
    });
    setTimeout(() => {
      try { closeDatabase(); } catch {}
      try { releaseDbLock(config.dbPath); } catch {}
      process.exit(0);
    }, 3000).unref();
  };

  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
  });
  process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  });

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
