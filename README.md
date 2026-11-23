# PortSync (Portcare) - Smart Port Control & Digital Twin Platform

> **NavUtkarsh x Leo Hackathon 2026 — Problem Statement 02**  
> Complete smart port operations platform, 3D interactive digital twin, resource allocation engine, and ACID database backend.

---

## 📌 Executive Summary

**PortSync** is an enterprise-grade digital control system and real-time digital twin designed for modern maritime port operations (specifically modeled for a GOES port). It manages the entire port operational lifecycle:
1. **Vessel Inflow & Anchoring**: Tracking approaching ships and arrivals.
2. **Atomic Smart Resource Allocation**: Algorithmic dock, crane, vehicle, driver, and warehouse matching with zero double-booking.
3. **Container Logistics Pipeline**: Real-time 5-stage tracking (Waiting queue → Allocated → Loading slot → In transit → Delivered).
4. **Fleet & Equipment Health Telemetry**: Live fuel monitoring, crane health, and preventive maintenance scheduling.
5. **Multi-Modal Dispatch**: Rail and road dispatch planning (e.g. Delhi ICD, Ahmedabad, Pune, Nashik).
6. **3D Interactive Digital Twin**: Built with Three.js, accurately mirroring live berths, quay cranes, and vessel movements in real time.
7. **Simulation & What-If Scenario Engine**: Evaluates turnaround times under varying crane outages and ship surges.
8. **Real-time Live Sync**: Built-in Server-Sent Events (SSE) that propagate all changes immediately across all views.
9. **Analytics & Sustainability Engine**: Live CO2 emission tracking, fuel burn calculations, and benchmark comparisons against manual operations.

---

## 🏛️ System Architecture

```
                                  BROWSER CLIENT
          ┌─────────────────────────────────────────────────────────────┐
          │ Vanilla JS + HTML5 + CSS3 (No build step, ultra-fast)       │
          │ 9 Modules: Dashboard, Ships, Allocation, Fleet, Containers, │
          │            Warehouse, Twin (Three.js), Analytics, Assistant │
          └──────────────────────────────┬──────────────────────────────┘
                                         │ REST API + SSE
                                         ▼
                               EXPRESS BACKEND (Node.js 24)
          ┌─────────────────────────────────────────────────────────────┐
          │ server.js               App bootstrap & static file server  │
          │ routes/                 Thin HTTP request routers           │
          │ services/               Pure business logic & computations  │
          │ repositories/           Data layer abstraction              │
          │ events.js               Server-Sent Events (SSE) live push  │
          │ simulator.js            Background telemetry simulator      │
          └──────────────────────────────┬──────────────────────────────┘
                                         │ Synchronous Transactions (WAL mode)
                                         ▼
                               LOCAL SQLITE DATABASE
          ┌─────────────────────────────────────────────────────────────┐
          │ backend/data/portsync.db                                    │
          │ 13 Tables with CHECK constraints, Foreign Keys & Indexes    │
          └─────────────────────────────────────────────────────────────┘
```

---

## 🔍 Module-by-Module Breakdown (Har Component Ka Kaam)

### 1. Operations Dashboard (`#dashboard`)
* **Live KPI Badges**:
  * **Port Health Score**: Composite score (0–100) weighting dock flow, fleet availability, crane health, and warehouse headroom.
  * **Dock Occupancy**: Real-time percentage of occupied berths.
  * **Average Turnaround**: Turnaround time computed from vessel departure histories.
  * **Fleet Availability**: Active/idle vehicle ratio.
  * **Idle Cranes**: Count of idle vs total quay cranes.
* **Needs Your Action**: Live queue of awaiting ships requiring berth allocation.
* **Berth Status**: Current occupancy and vessel assignment per berth.
* **Turnaround Trend**: Dynamic SVG chart tracking hourly turnaround performance.
* **Container Pipeline**: Live tally of containers across all 5 operational stages.

### 2. Ships and Docks (`#ships`)
* **Berth Overview**: Visual cards for Berths B1 through B4 with status indicators (`Occupied`, `Vacant`, `Maintenance`).
* **Ship Registration**: Form to register new incoming vessels with priority (`High`, `Medium`, `Low`), cargo type (`General`, `Reefer`, `Hazmat`), container count, and ETA.
* **Vessel Lifecycle Controls**:
  * `Mark arrived`: Transitions vessel from *Approaching* to *Waiting approval*.
  * `Allocate`: Directs vessel into the Smart Allocation engine.
  * `Depart`: Frees berth, crane, vehicle, and driver resources atomically.
  * `Remove`: Deletes a non-docked ship and cascades to its containers.
  * `Set to maintenance / Reopen`: Toggles vacant berths in and out of maintenance.

### 3. Smart Allocation Engine (`#allocation`)
* **Multi-Factor Algorithmic Scoring**:
  * **Cranes**: `0.35 * (Idle ? 1 : 0.25) + 0.35 * (health/100) + 0.30 * (1 - distance_m/40)`
  * **Vehicles**: `0.30 * (Idle ? 1 : 0.20) + 0.25 * (fuel/100) + 0.25 * (health/100) + 0.20 * (1 - distance_km/6)`
  * **Drivers**: `0.50 * (Available ? 1 : 0) + 0.30 * (1 - hours_today/10) + 0.20 * skill`
* **Single-Transaction Allocation**:
  * Validates in one atomic transaction that the berth is vacant, crane and vehicle are operational, and driver is available.
  * Prevents double-booking via HTTP 409 conflict detection.
  * Moves containers to *Allocated* (`Berth X`), increments warehouse utilization, and creates a scheduled dispatch.

### 4. Fleet, Drivers and Equipment (`#fleet`)
* **Vehicle Registry**: Live table of port terminal tractors (`TRK-101` to `TRK-108`) with visual fuel and health bars, distance traveled, and refuel/service toggles.
* **Driver Management**: Roster of port drivers tracking duty status (`Available`, `On trip`, `Off duty`), hours worked today, trip counts, and skill scores.
* **Quay Cranes**: Real-time status (`Active`, `Idle`, `Maintenance`), health percentage, and utilization meters.
* **Maintenance Schedule**: Task queue for asset inspections and repairs with one-click completion.

### 5. Container Logistics (`#containers`)
* **Universal Search**: Multi-field search tracking containers instantly by **Container ID**, **Bill of Lading (`BL-`)**, **Booking Number (`BK-`)**, or **Ship Name**.
* **5-Stage Kanban Board**:
  1. *Waiting queue* (On ship)
  2. *Allocated* (Berth / Yard)
  3. *Loading slot* (Quay)
  4. *In transit*
  5. *Delivered*
* **Container Lifecycle Advancement**: Incremental advancement with automatic location updates.

### 6. Warehouse and Dispatch (`#warehouse`)
* **Capacity Monitoring**: Utilization progress bars for General Warehouses (W1, W2), Cold Store (W3), Open Yard (Block A), and Rail Yard with early warning alerts above 85%.
* **Rail & Road Dispatch Plan**: Multi-modal dispatch planner for freight rail to Delhi ICD, Ahmedabad, and road freight to Pune and Nashik.

### 7. Digital Twin & What-If Simulation (`#twin`)
* **Three.js 3D Port Visualization**:
  * Rendered with Three.js r128 and OrbitControls (drag to rotate, scroll to zoom).
  * 3D water surface, quay berths, container stacks, rail tracks, moving trucks, and animated quay cranes.
  * Dynamic coloring: Active working cranes are teal, maintenance cranes turn red, and waiting ships hover offshore.
* **What-If Scenario Simulation**:
  * Interactive sliders for extra cranes down (0–4) and extra arriving ships (0–4).
  * Computes estimated turnaround with vs without PortSync re-planning alongside dynamic tactical advice.

### 8. Analytics & Sustainability (`#analytics`)
* **Eco Metrics**: Total diesel fuel burned today and metric tons of CO2 emitted (calculated using the 2.68 kg/L diesel emissions factor).
* **Trip Totals**: Cumulative driver trip analytics.
* **Crane Utilization**: Breakdown across all cranes.
* **AI Operational Insights**: Predictive demand forecasts, maintenance warnings, and fuel idling alerts.
* **Manual vs PortSync Benchmarks**:
  * Turnaround: 11.5 min manual vs 6.1 min PortSync (~47% faster).
  * Crane Idle Time: 34% manual vs ~9% PortSync.
  * Fuel & CO2 Savings: ~21-23% lower environmental impact.

### 9. Operator Assistant (`#assistant`)
* Rule-based real-time natural language query responder answering operational questions directly from live database state:
  * "which berth is free?"
  * "which ships are waiting?"
  * "which cranes are idle?"
  * "check container <ID>"
  * "show active alerts"

---

## 🗄️ Database Schema Summary

The database uses SQLite in WAL mode with strict foreign keys and check constraints:

| Table | Primary Key | Key Columns & Constraints |
|---|---|---|
| `ships` | `id` (TEXT) | `name` (UNIQUE), `priority` (`High`/`Medium`/`Low`), `status` (`Approaching`/`Waiting approval`/`Docked`/`Departed`), `berth_id` |
| `containers` | `id` (TEXT) | `bill_of_lading`, `booking_no`, `ship_id` (FK -> `ships.name`), `stage` (0..4), `location`, `priority` |
| `berths` | `id` (TEXT) | `status` (`Occupied`/`Vacant`/`Maintenance`), `ship_id` |
| `cranes` | `id` (TEXT) | `status` (`Active`/`Idle`/`Maintenance`), `health`, `distance_m`, `utilization` |
| `vehicles` | `id` (TEXT) | `status` (`Idle`/`Moving`/`Loading`/`Maintenance`), `fuel_pct`, `health_pct`, `distance_km`, `fuel_used_l` |
| `drivers` | `id` (INT AUTO) | `name` (UNIQUE), `duty` (`Available`/`On trip`/`Off duty`), `hours_today`, `trips`, `skill` |
| `warehouses` | `id` (INT AUTO) | `name` (UNIQUE), `type`, `utilization_pct` |
| `allocations` | `id` (INT AUTO) | `ship_id`, `berth_id`, `crane_id`, `vehicle_id`, `driver_id`, `created_at`, `released_at` |
| `dispatches` | `id` (TEXT) | `mode` (`Rail`/`Road`), `destination`, `departs_at`, `container_count`, `status` |
| `maintenance` | `id` (INT AUTO) | `asset_id`, `task`, `scheduled_for`, `done` (BOOLEAN) |
| `alerts` | `id` (INT AUTO) | `level` (`ok`/`wa`/`bd`), `message`, `dismissed` (BOOLEAN) |
| `kpi_history` | `id` (INT AUTO) | `recorded_at`, `turnaround_min`, `health_score` |
| `settings` | `key` (TEXT) | `value` (manual process baselines) |

---

## 🚀 Getting Started

### Prerequisites
* Node.js v20+ (tested on Node.js v24)
* npm v10+

### Installation & Run

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Bachan22/Portcare.git
   cd Portcare/portsync-project/backend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Initialize & Seed the Database:**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. **Start the Platform:**
   ```bash
   npm start
   ```

5. **Open in Browser:**
   👉 `http://localhost:3000`

### Automated Testing

Run the full verification suite covering all 10 operational scenarios:
```bash
npm test
```

---

## 🛡️ License

Developed for the **NavUtkarsh x Leo Hackathon 2026** (Problem Statement 02: PortSync).
