# PortSync Cleanup & Stabilization Audit (`cleanup-v2`)

Audit of every visible element across all screens before refactoring.

| Page | Element | Purpose | Data source | Duplicated elsewhere? | Decision | Reason |
|---|---|---|---|---|---|---|
| **Global** | Sidebar navigation (`#nav`) | Switch between sections + waiting ships badge | `D.kpis.shipsWaitingCount` | No | **Keep** (remove Assistant link) | Assistant moves to a global slide-over panel available on every page |
| **Global** | Top bar "Simulated data" pill | Label | Static | No | **Keep** (pair with Live/Reconnecting SSE indicator) | Shows real-time connection status |
| **Global** | Clock (`#clk`) | Current time | Local `Date()` | No | **Keep** (update node only) | Must tick without re-rendering page |
| **Global** | "Reset demo data" button | Wipe and reseed DB | `POST /api/admin/reset` | No | **Move** | Move to hidden admin trigger (Shift+click logo) to avoid accidental resets |
| **Global** | Alerts header count + drawer/list | Single alert system | `D.alerts` | Yes (Dashboard Live Alerts + header) | **Merge** | Consolidate into one unified alerts system (header count + single list) |
| **Global** | Toast (`#toast`) | Confirm operator's own actions | Action responses | No | **Keep** | Only confirms operator's own actions, never duplicates alert feed |
| **Dashboard** | KPI: Port health score (`#hl`) | Show overall port health + band | `D.kpis.portHealthScore` & `healthBand` | No | **Keep** (fix hardcoded "Good") | Must show derived band: >=85 Good, 70-84 Watch, <70 At risk |
| **Dashboard** | KPI: Dock occupancy | Occupied berths % | `D.kpis.dockOccupancy` | Yes (Berth status) | **Keep** | High-level executive KPI summary |
| **Dashboard** | KPI: Avg turnaround | Avg minutes per turnaround | `D.kpis.avgTurnaround` | Yes (Trend chart) | **Keep** | Core target 5-7 min KPI |
| **Dashboard** | KPI: Fleet availability | Available vehicles % | `D.kpis.fleetAvailability` | Yes (Fleet tab) | **Keep** | High-level executive KPI summary |
| **Dashboard** | KPI: Idle cranes | Idle crane count | `D.kpis.idleCranes` | Yes (Fleet Cranes) | **Keep** | High-level executive KPI summary |
| **Dashboard** | "Needs your action" card | Highlight urgent items with 1-click action | `GET /api/actions` | Yes (duplicated by Ship queue table) | **Keep** (expand to waiting ships, near-cap warehouses, delayed dispatches, cranes needing service) | Primary actionable triage list |
| **Dashboard** | Berth status card | Show berth occupancy | `D.berths` | Yes (Ships and docks) | **Keep** (compact read-only strip with dwell timer per docked ship) | Gives immediate timing visibility |
| **Dashboard** | Ship queue table | List non-departed ships | `D.ships` | Yes ("Needs your action" + Ships page) | **Remove** | Duplicates Needs your action and Ships & docks |
| **Dashboard** | Live alerts card | Show active alerts | `D.alerts` | Yes (Global alerts) | **Keep** | Single home for active alert list |
| **Dashboard** | Turnaround trend SVG | Show hourly turnaround trend | `D.kpis.trend` | No | **Keep** (rebuild) | Current SVG polyline is broken/clipped; rebuild with axes, marker, tooltip, empty state |
| **Dashboard** | Container pipeline card | Stage 0..4 counts | `D.kpis.pipelineCounts` | Yes (Containers board headers) | **Keep** | Compact pipeline summary |
| **Ships & docks** | 4 Berth cards | Show berth state & toggle maintenance | `D.berths` | Yes (Dashboard berth status) | **Merge/Refactor** | Show as compact lanes with ship, dwell timer, and 5-7 min window state |
| **Ships & docks** | Register arriving ship form (inline card) | Add new ship | `POST /api/ships` | No | **Move** | Move into a drawer opened by "Register ship" button to save space |
| **Ships & docks** | All ships table | List all ships and actions | `D.ships` | Partial (Waiting queue) | **Keep** (split into Arrivals queue + Recent departures list; 1 primary action + menu per row) | Eliminates blank 40% bottom space and shows recent departures with turnaround |
| **Smart allocation** | Left waiting queue | Select ship to allocate | `D.ships` (waiting) | Yes (Dashboard) | **Keep** (compact) | Essential selector for allocation |
| **Smart allocation** | 6-step allocation flow card | Pick dock, crane, vehicle, driver, warehouse, dispatch | `GET /api/allocation/recommend` | No | **Keep** (add "Why?" popover per choice with top 3 candidates) | Core PortSync smart allocation feature |
| **Smart allocation** | "Containers on ship" table | List all containers with Now/After approval | `REC.containers` | Yes (Containers board) | **Merge/Collapse** | Replace 8+ identical rows with summary by priority & cargo + expander for list; remove Now/After approval columns |
| **Smart allocation** | "Why these picks" table | Show top 3 cranes, vehicles, drivers scores | `REC` | Yes (dropdowns & popovers) | **Remove** | Redundant with dropdown scores and new "Why?" popover |
| **Fleet, drivers & equipment** | Status summary row | Quick counts: available, low fuel, in service, cranes idle | `D.trucks`, `D.cranes` | No | **Keep / Add** | Answers "what needs attention right now" at the top |
| **Fleet, drivers & equipment** | "Needs attention" list | Low fuel, low health, overdue maintenance | `D.trucks`, `D.cranes`, `D.maint` | No | **Keep / Add** | Actionable triage before 4 tables |
| **Fleet, drivers & equipment** | 4 simultaneous tables (Vehicles, Drivers, Cranes, Maintenance) | Manage all assets | `D.trucks`, `D.drivers`, `D.cranes`, `D.maint` | No | **Merge into Tabs** | Use tabs (Vehicles, Drivers, Cranes, Maintenance) + 1 primary action & menu per row |
| **Container logistics** | Track a container search card | Search by ID, BL, BK, ship | `GET /api/containers/search` | No | **Keep** | Required by problem statement |
| **Container logistics** | Add a container inline card | Add 1 container | `POST /api/containers` | No | **Move** | Move into a panel opened by "Add container" button |
| **Container logistics** | 5-column Kanban board (`#brd`) | View & advance containers | `D.conts` | No | **Keep** (group by ship per stage, viewport-sized lanes, drag/group move) | Fixes infinite scroll from 19 identical tall cards |
| **Warehouse & dispatch** | Capacity monitoring bars | Show % utilization + early warning | `D.wh` | No | **Keep** (enhance) | Show capacity in container units, containers inside grouped by ship, and early warning |
| **Warehouse & dispatch** | Plan dispatch form + table | Plan & depart rail/road dispatches | `D.disp` | No | **Keep** (enhance) | Show linked containers & ships per dispatch with countdown to departure |
| **Digital twin** | 3D Three.js canvas (`#tw`) | Live 3D port visualization | `D.berths`, `D.cranes`, `D.ships` | No | **Keep** | Required by problem statement |
| **Digital twin** | What-if scenario sliders | Test cranes down & extra ships | `POST /api/twin/scenario` | No | **Keep** | Required by problem statement |
| **Analytics** | 3 KPI cards (Fuel, CO2, Trips) | Sustainability & trip metrics | `D.kpis` | No | **Keep** | Required by problem statement |
| **Analytics** | Crane utilization bars | Show utilization % per crane | `D.cranes` | Yes (Fleet -> Cranes) | **Remove** | Duplicated on Fleet/Equipment Cranes tab |
| **Analytics** | Static "AI insights" card | 3 hardcoded alert strings | Hardcoded strings | No | **Replace** | Replace with server-generated insights from real DB state (no invented numbers) |
| **Analytics** | Manual vs PortSync table | Compare manual vs PortSync | `GET /api/impact` / `D.kpis` | No | **Keep** | Required by problem statement |
| **Assistant** | Full-page Chat view (`#assistant`) | Q&A on live port state | `POST /api/assistant` | No | **Move** | Move into a global slide-over panel accessible from every page; remove from sidebar nav |
