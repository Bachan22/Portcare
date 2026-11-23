# PortSync: Backend + Database Build Prompt

Paste everything below into Anti-Gravity with this project folder open.

---

## 0. Context

You are working in a project that already contains a finished frontend in `/frontend` (vanilla HTML, CSS and JavaScript, no build step, hash router, 9 sections, a separate 3D digital twin built with three.js r128 from a CDN). It is a management system for a single GOES port (Problem Statement 02, "PortSync"): ships arrive, get a dock, crane, vehicle and driver, containers move through a lifecycle, and cargo leaves by rail or road.

Today all state lives in one in-browser object `D` that is created by `seed()` in `frontend/js/data.js` and saved to `localStorage` by `save()`. Every button is an `ACT.*` function in `frontend/js/actions.js`. All screens in `frontend/js/views.js` read from `D`.

Your job: build the backend first, then the database, then wire the frontend to them, so the whole website is dynamic and every value is stored and served from a real local database.

Do not redesign the UI. Do not add frameworks to the frontend. Keep all UI text in English.

## 1. The golden rule (applies to every phase)

This is the most important requirement. The same rule must hold everywhere:

1. **One source of truth.** The database is the only authoritative data. The frontend keeps no authoritative copy and never uses `localStorage` for data.
2. **One action, one transaction.** Every state-changing action runs as a single server-side transaction that updates every affected record together. It either fully succeeds or changes nothing.
3. **Derived numbers are computed, not duplicated.** Counts, percentages, occupancy, availability, pipeline totals, health score, alert badges and analytics are computed on the server from the database by one shared function each. Never store the same fact in two places, and never recompute it differently in two screens.
4. **Change once, update everywhere.** If a value changes in one section (for example a berth becomes occupied), every section that shows that value or anything derived from it shows the new value immediately: Dashboard, Ships and docks, Smart allocation, Fleet, Containers, Warehouse, Analytics, Assistant, the sidebar badge and the 3D twin.
5. **Live push.** After any mutation the server notifies all connected clients, and each client refetches fresh data and re-renders its current view.

Before writing code, write a short plan showing how you will honour these five points.

## 2. Phase 0: Inspect, then plan

1. Read the whole frontend, especially `data.js` (data shape, `seed()`, `score()`, `rank()`), `actions.js` (all business rules) and `views.js` (what each screen needs).
2. A local database is already set up on this machine. Find it (check `.env` files, `docker-compose`, running services, existing SQLite files, Supabase local config). Use that database. Do not create a second one. If you find none or more than one, say which you chose and why before continuing. If nothing exists, use SQLite at `backend/data/portsync.db`.
3. Check whether a backend already exists in the project. If yes, extend it. If no, create one.
4. Output a short plan, then continue without waiting.

## 3. Phase 1: Backend

Stack: Node.js 20+ and Express, unless a backend already exists. Use ES modules, `dotenv`, `cors`, `zod` for validation.

Structure:

```
backend/
  src/
    server.js          app bootstrap, serves /frontend statically at "/"
    config.js          reads .env
    routes/            thin HTTP handlers
    services/          ALL business rules (allocation, kpis, twin, assistant)
    repositories/      ALL database access (one file per entity)
    events.js          SSE hub
    simulator.js       background telemetry simulator
  .env.example
  package.json
```

Rules:
- Layers: route, then service, then repository. Routes never touch the database. Services never write SQL.
- `npm start` must run API and website together at `http://localhost:3000`.
- Every error returns `{ "error": "message" }` with a correct status code (400 validation, 404 missing, 409 conflict).
- Build the repository layer behind plain functions so Phase 2 plugs in the real database.

### API (all under `/api`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/state` | Full snapshot: ships, containers, berths, cranes, vehicles, drivers, warehouses, dispatches, alerts, maintenance, plus `kpis` |
| GET | `/kpis` | Shared derived numbers (see section 5) |
| GET/POST | `/ships` | List, register ship (also creates its containers) |
| POST | `/ships/:id/arrive` | Approaching to Waiting approval |
| DELETE | `/ships/:id` | Remove ship that is not docked, with its containers |
| POST | `/ships/:id/depart` | Release berth, crane, vehicle and driver |
| GET | `/allocation/recommend?ship=ID` | Ranked options and defaults for dock, crane, vehicle, driver, warehouse, dispatch |
| POST | `/allocation/approve` | Approve with the operator's chosen resources |
| PATCH | `/berths/:id/toggle` | Vacant and Maintenance |
| GET/POST | `/vehicles`, POST `/vehicles/:id/refuel`, `/vehicles/:id/toggle-service` | Fleet |
| GET/POST | `/drivers`, POST `/drivers/:id/toggle-duty` | Drivers |
| POST | `/cranes/:id/toggle-service` | Cranes |
| GET/POST | `/maintenance`, DELETE `/maintenance/:id` | Maintenance schedule and "mark done" |
| GET/POST | `/containers`, POST `/containers/:id/advance`, GET `/containers/search?q=` | Container lifecycle and tracking by ID, bill of lading, booking number or ship |
| GET/POST | `/dispatches`, POST `/dispatches/:id/depart` | Rail and road dispatch plan |
| DELETE | `/alerts/:id` | Dismiss alert |
| GET | `/twin` | Live twin snapshot (berths, docked ships, cranes, queued ships, trucks) |
| POST | `/twin/scenario` | What-if: input `{cranesDown, extraShips}`, output turnaround with and without PortSync, and advice text |
| POST | `/assistant` | Operator chat (rule-based answers from real data; optional LLM if a key is in `.env`, never exposed to the frontend) |
| GET | `/events` | Server-Sent Events stream |
| POST | `/admin/reset` | Wipe and reseed demo data |

## 4. Phase 2: Database (local)

Use the local database found in Phase 0. Create migrations and a seed script (`npm run db:migrate`, `npm run db:seed`, `npm run db:reset`).

Tables (adapt types to the engine; use foreign keys, NOT NULL, CHECK constraints and indexes on every foreign key and status column):

- `ships(id, name UNIQUE, priority CHECK High|Medium|Low, cargo_type, eta_min, status CHECK Approaching|Waiting approval|Docked|Departed, berth_id NULL, arrived_at, docked_at, departed_at)`
- `containers(id TEXT PK, bill_of_lading, booking_no, ship_id FK, stage INT 0..4, priority, location, cargo_type, created_at)`
- `berths(id PK, status CHECK Occupied|Vacant|Maintenance, ship_id NULL)`
- `cranes(id PK, status CHECK Active|Idle|Maintenance, health, distance_m, utilization)`
- `vehicles(id PK, fuel_pct, health_pct, status CHECK Idle|Moving|Loading|Maintenance, distance_km, fuel_used_l)`
- `drivers(id PK, name UNIQUE, duty CHECK Available|On trip|Off duty, hours_today, trips, skill)`
- `warehouses(id PK, name, type, utilization_pct)`
- `allocations(id PK, ship_id FK, berth_id, crane_id, vehicle_id, driver_id, warehouse_id, dispatch_id, created_at, released_at NULL)`
- `dispatches(id PK, mode Rail|Road, destination, departs_at, container_count, status CHECK Scheduled|Loading|Departed|Delayed)`
- `maintenance(id PK, asset_id, task, scheduled_for, done BOOLEAN)`
- `alerts(id PK, level CHECK ok|wa|bd, message, created_at, dismissed BOOLEAN)`
- `kpi_history(id PK, recorded_at, turnaround_min, health_score)`
- `settings(key PK, value)` for manual-process baselines used in the comparison table

Seed data: reproduce exactly what `seed()` in `frontend/js/data.js` creates (ships, containers, berths, 6 cranes, 8 vehicles, 6 drivers, 5 warehouses/yards, dispatches, alerts, maintenance, kpi history).

IDs: container IDs and bill of lading numbers must be generated server-side and be unique.

## 5. Business rules and shared formulas (move into `services/`)

Port the logic from `frontend/js/actions.js` exactly, but as server-side transactions.

**Register ship:** insert ship with status Approaching, generate its containers (stage 0, location "On ship"), add a warning alert.

**Mark arrived:** status becomes Waiting approval, ETA 0.

**Approve allocation (single transaction):**
1. Re-check inside the transaction that the berth is Vacant, the crane is not in Maintenance, the vehicle is not in Maintenance, and the driver is Available. If not, roll back and return 409 with a clear message (this prevents double booking when two operators work at once).
2. Berth becomes Occupied and stores the ship. Ship becomes Docked with `docked_at`.
3. Crane becomes Active. Vehicle becomes Loading. Driver becomes On trip and trips increase by 1.
4. Warehouse utilization increases by `ceil(containerCount * 0.8)` percent, capped at 100.
5. All of the ship's containers move to stage 1 (Allocated), location "Berth X".
6. Create the dispatch (Scheduled) with the chosen route and estimated time, create the allocation row, add a success alert.
7. Commit, then publish an SSE event.

**Depart ship:** berth becomes Vacant, crane Idle, vehicle Idle, driver Available, ship Departed with `departed_at`, allocation `released_at` set.

**Advance container:** stage + 1, up to 4 (Delivered). Location follows the stage: Yard, Quay, In transit, Delivered.

**Toggles:** berth Vacant and Maintenance; crane, vehicle Idle and Maintenance; driver Available and Off duty (not allowed while On trip).

**Recommendation scoring (from `score()` and `rank()` in `data.js`):**
- Crane = 0.35 * (Idle ? 1 : 0.25) + 0.35 * health/100 + 0.30 * (1 - distance_m/40)
- Vehicle = 0.30 * (Idle ? 1 : 0.2) + 0.25 * fuel/100 + 0.25 * health/100 + 0.20 * (1 - distance_km/6)
- Driver = 0.50 * (Available ? 1 : 0) + 0.30 * (1 - hours/10) + 0.20 * skill
- Scores are `round(100 * value)`, floored at 0. Exclude resources in Maintenance (and drivers who are not Available).
- Default dispatch route: Rail to Delhi ICD if the ship has 6 or more containers, else Road to Pune. Default warehouse: the non-rail one with the lowest utilization.

**Shared derived values (one function each, used by `/kpis`, `/state`, the twin, the assistant and analytics):**
- Dock occupancy = Occupied berths / total berths
- Fleet availability = vehicles Idle or Moving / total vehicles
- Idle cranes = cranes with status Idle
- Pipeline counts = containers per stage 0..4
- Ships waiting = ships Approaching or Waiting approval (drives the sidebar badge on Smart allocation)
- Average turnaround = average of (`departed_at - docked_at`) in minutes over recent departed ships; fall back to the latest `kpi_history` value when there is no data
- Port health score (0 to 100) = 0.35 * dock flow score + 0.25 * fleet availability + 0.20 * average crane health + 0.20 * warehouse headroom (100 minus the highest warehouse utilization)
- Fuel used today = sum of `vehicles.fuel_used_l`; CO2 today = fuel litres * 2.68 / 1000 tonnes (diesel factor)
- Trips completed = sum of `drivers.trips`
- Manual vs PortSync table: manual numbers come from `settings`, PortSync numbers come from the database, "change" is computed.

## 6. Phase 3: Wire the frontend

Create `frontend/js/api.js` with a small fetch wrapper (base URL from `window.API_BASE`, default same origin).

- Replace `seed()`, `save()` and the `localStorage` code with `async function refresh()` that calls `GET /api/state` and stores the result in `D`.
- Rewrite every `ACT.*` function so it only calls the matching endpoint, shows a toast with the server's message (or error), then calls `await refresh()` and `render()`. No client-side business logic remains.
- Delete client-side formulas that now live on the server (`score`, `rank`, `eta`, KPI math in `V.dashboard`, analytics numbers). Views render what the server returns.
- Smart allocation calls `/api/allocation/recommend`, shows the returned ranked options as before, and posts the operator's chosen values to `/api/allocation/approve`.
- The digital twin reads `/api/twin`; the what-if sliders call `/api/twin/scenario`.
- The assistant calls `/api/assistant`.
- "Reset demo data" calls `/api/admin/reset`.
- Add loading and error states (a thin top bar or toast). Never leave a button doing nothing.
- Keep the look, layout, colours and text exactly as they are.

## 7. Phase 4: Real-time and simulation

- Add `GET /api/events` (Server-Sent Events). After every successful transaction, publish `{type, entity, id}`.
- In `main.js`, open an `EventSource`; on any event, debounce 200 ms, call `refresh()`, and re-render the current section. Reconnect automatically.
- Add `simulator.js`: every 4 seconds, through the same services and transactions, move vehicles that are Moving (reduce fuel, add `fuel_used_l`), nudge crane utilization, append to `kpi_history` every few minutes, and publish events. Docked ships should auto-complete after a realistic simulated time only if I turn on `SIMULATE_AUTOFLOW=true` in `.env`. Default it to false.

## 8. Phase 5: Verification (do all of these and report results)

Run the server and test each scenario. After each, confirm the stated values changed in **every** place listed.

1. **Add a ship** (8 containers): Ships table, Dashboard "Needs your action", Smart allocation queue and sidebar badge, Container board (8 new Waiting queue chips), Assistant ("which ships are waiting"), and the twin (one more queued ship) all update.
2. **Approve allocation:** ship becomes Docked; berth Occupied; dock occupancy % on Dashboard changes; crane, vehicle and driver statuses change on Fleet; containers move to Allocated; warehouse bar rises; a dispatch appears on Warehouse; an alert appears; sidebar badge drops; twin shows the ship at the berth.
3. **Depart:** berth Vacant again, resources released everywhere, occupancy drops.
4. **Crane to Maintenance:** Fleet, idle-crane KPI, recommendation lists and twin (crane turns red) all agree.
5. **Driver off duty:** removed from recommendations; availability reflected on Fleet.
6. **Advance containers to Delivered:** pipeline counts on Dashboard and Containers agree.
7. **Double booking:** open two browser tabs, approve the same berth from both; the second gets a clear 409 message and no data is corrupted.
8. **Persistence:** stop and restart the server; all data is still there. Confirm `localStorage` is not used for data anywhere.
9. **Live sync:** change something in tab A; tab B updates without refresh.
10. **Search:** container ID, bill of lading, booking number and ship name all find the container.

Also add automated tests (`node:test` and `supertest`) for scenarios 2, 3 and 7 at minimum.

## 9. Constraints

- No hardcoded numbers in the frontend, except labels and the manual-process baselines, which live in `settings`.
- Never put API keys in the frontend. Read them from `backend/.env` only.
- Validate and sanitize all input; escape text when rendering to prevent XSS.
- Write a `backend/README.md` with setup, `.env` variables, how to run migrations and seed, the API table, and how to reset data.
- If you find a bug in the frontend, fix it minimally and list it in your final report.
- When finished, give me: how to run everything, the final list of endpoints, the schema summary, the results of the 10 verification scenarios, and anything left undone.

Work through the phases in order: backend, then database, then wiring, then real-time, then verification.
