# PortSync Backend & Database

Smart digital twin and resource control platform backend for GOES ports. Powered by Node.js, Express, and local SQLite with ACID transactions and Server-Sent Events (SSE).

---

## 1. Setup & Installation

From `portsync-project/backend`:

```bash
npm install
```

### Environment Variables (`.env`)

Copy `.env.example` to `.env`:

```ini
PORT=3000
NODE_ENV=development
DB_PATH=./data/portsync.db
SIMULATE_AUTOFLOW=false
```

- `PORT`: HTTP port for API and frontend static server (default: 3000)
- `NODE_ENV`: Application environment (`development` / `production`)
- `DB_PATH`: Path to SQLite database file
- `SIMULATE_AUTOFLOW`: When `true`, automatically departs docked ships after realistic simulation time (default: `false`)

---

## 2. Database Migrations & Seeding

```bash
# Run schema migrations
npm run db:migrate

# Seed demo data (exact match to specification)
npm run db:seed

# Reset and reseed database
npm run db:reset
```

The database resides locally at `backend/data/portsync.db`.

---

## 3. Starting the Server

```bash
npm start
```

Access the application in your browser:
👉 **`http://localhost:3000`**

The server serves both the REST API at `/api/*` and the static frontend at `/`.

---

## 4. API Reference Table

All endpoints are prefixed with `/api`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/state` | Full snapshot: ships, containers, berths, cranes, vehicles, drivers, warehouses, dispatches, alerts, maintenance, and derived `kpis` |
| `GET` | `/api/kpis` | Shared derived numbers (health score, occupancy, fleet availability, turnaround, pipeline counts) |
| `GET` | `/api/ships` | List all ships |
| `POST` | `/api/ships` | Register an arriving ship (creates ship with status `Approaching` and its containers) |
| `POST` | `/api/ships/:id/arrive` | Mark ship arrived (transitions from `Approaching` to `Waiting approval`) |
| `DELETE` | `/api/ships/:id` | Remove a ship that is not docked, cascading to its containers |
| `POST` | `/api/ships/:id/depart` | Depart a docked ship, releasing berth, crane, vehicle, and driver resources |
| `GET` | `/api/allocation/recommend?ship=ID` | Ranked recommendation scoring for dock, crane, vehicle, driver, warehouse, dispatch route |
| `POST` | `/api/allocation/approve` | Approve allocation with operator chosen resources in an atomic transaction |
| `GET` | `/api/berths` | List all berths |
| `PATCH` | `/api/berths/:id/toggle` | Toggle berth status between `Vacant` and `Maintenance` |
| `GET` | `/api/vehicles` | List all fleet vehicles |
| `POST` | `/api/vehicles` | Add a new fleet vehicle |
| `POST` | `/api/vehicles/:id/refuel` | Refuel vehicle to 100% |
| `POST` | `/api/vehicles/:id/toggle-service` | Toggle vehicle between `Idle` and `Maintenance` |
| `GET` | `/api/drivers` | List all drivers |
| `POST` | `/api/drivers` | Add a new driver |
| `POST` | `/api/drivers/:id/toggle-duty` | Toggle driver duty between `Available` and `Off duty` |
| `GET` | `/api/cranes` | List all quay cranes |
| `POST` | `/api/cranes/:id/toggle-service` | Toggle crane between `Idle` and `Maintenance` |
| `GET` | `/api/maintenance` | List active maintenance tasks |
| `POST` | `/api/maintenance` | Schedule new maintenance task |
| `DELETE` | `/api/maintenance/:id` | Mark maintenance task complete |
| `GET` | `/api/containers` | List all containers |
| `GET` | `/api/containers/search?q=` | Search containers by ID, bill of lading, booking no, or ship |
| `POST` | `/api/containers` | Add a container to a ship |
| `POST` | `/api/containers/:id/advance` | Advance container lifecycle stage (0 to 4: Delivered) |
| `GET` | `/api/dispatches` | List dispatch plans |
| `POST` | `/api/dispatches` | Plan a new rail/road dispatch |
| `POST` | `/api/dispatches/:id/depart` | Mark dispatch departed |
| `GET` | `/api/alerts` | List active live alerts |
| `DELETE` | `/api/alerts/:id` | Dismiss an alert |
| `GET` | `/api/twin` | Live 3D twin snapshot data |
| `POST` | `/api/twin/scenario` | What-if scenario calculation (`cranesDown`, `extraShips`) |
| `POST` | `/api/assistant` | Operator assistant query answering |
| `GET` | `/api/events` | Server-Sent Events (SSE) live push stream |
| `POST` | `/api/admin/reset` | Wipe and reseed demo data |

---

## 5. Automated Tests

```bash
npm test
```

Executes `node:test` and `supertest` verifying atomic allocation, double booking prevention (409 Conflict), depart lifecycle, resource toggling, container advancement, and search.
