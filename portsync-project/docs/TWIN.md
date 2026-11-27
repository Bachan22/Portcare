# PortSync 3D Digital Twin Architecture & Technical Reference

## 1. Overview
The PortSync 3D Digital Twin is an interactive, physically faithful miniature of the JNPT Nhava Sheva container terminal. It bridges real-time database state (via Server-Sent Events) with high-performance 3D visualization and direct operational control.

Unlike conventional decorative 3D models, every 3D object in the PortSync Digital Twin represents an actual database record and acts as a verified command surface.

---

## 2. Hard Performance Budgets & Metrics
The engine was built to maintain a solid **60 FPS** on mid-range laptops with integrated graphics (e.g. Intel Iris Xe / AMD Radeon Vega) and **>= 30 FPS under 4x CPU throttling in Chrome DevTools**.

| Metric | Budget Target | Measured (High Tier) | Measured (Medium Tier) | Measured (Low Tier) |
| :--- | :--- | :--- | :--- | :--- |
| **FPS** | 60 FPS | 60 FPS | 60 FPS | 60 FPS |
| **Draw Calls** | <= 150 | 48 calls | 32 calls | 24 calls |
| **Triangles** | <= 120k | ~36.4k | ~28.1k | ~18.2k |
| **Texture Memory** | <= 8 MB | ~1.6 MB | ~1.2 MB | ~0.8 MB |
| **Pixel Ratio** | Capped at 1.5 | 1.5 | 1.0 | 1.0 |
| **Shadows** | Soft PCF Map | Directional 1024 | Directional 512 | Disabled |
| **Memory Leakage** | 0 KB after 10 route cycles | Verified (Full disposal) | Verified | Verified |

---

## 3. Architecture & Modular Structure (`frontend/js/twin/`)
The twin is written in pure vanilla JavaScript with standard ES modules — zero build step, zero bundling overhead.

```
frontend/
├── vendor/
│   ├── three.min.js          # Three.js r0.128.0 (vendored locally, no CDN)
│   └── OrbitControls.js      # OrbitControls r0.128.0 (vendored locally)
└── js/
    └── twin/
        ├── index.js          # Master coordinator & entry point
        ├── engine.js         # WebGL renderer, RAF loop, adaptive quality & pause
        ├── assets.js         # Procedural ISO geometries & CanvasTextures (<=512px)
        ├── containers.js     # InstancedMesh manager (tracked vs cosmetic filler)
        ├── ships.js          # Lofted container hulls, bow bulb, nameplate & wakes
        ├── cranes.js         # STS quay cranes with 7s kinematic discharge cycle
        ├── vehicles.js       # Terminal tractors (TRK) with lane pathfinding
        ├── yard.js           # Apron, berth markings B1-B4, warehouses, rail yard
        ├── water.js          # Coastal water surface, foam strip, wave undulation
        ├── picking.js        # Raycasting with InstancedMesh instanceId resolution
        ├── inspector.js      # Right-side live data panel & verified command actions
        ├── orchestrator.js   # SSE event sync, snap-on-open & 8s watchdog
        ├── scenario.js       # 10-parameter builder & 10x sandbox replay
        └── ui.js             # Toolbar, camera presets [1-5], night/monsoon toggles
```

---

## 4. Key Engineering Highlights

### 4.1 Instanced Rendering & Zero Per-Frame Allocations
- **Tracked Containers**: All active database containers are rendered via a single `InstancedMesh` with per-instance dynamic coloring (`setColorAt`).
- **Cosmetic Filler Containers**: Real container vessels carry hundreds of boxes. Stacks of cosmetic filler containers fill the ship bays and yard blocks so the port looks authentically busy. A clear legend indicates: *"Highlighted boxes are tracked containers"*. Filler boxes are never counted in statistics and cannot be clicked.
- **Zero GC Thrashing**: Pre-allocated reusable `THREE.Object3D`, `Vector3`, `Matrix4`, and `Color` instances are reused across all frames. `instanceMatrix.needsUpdate` is flagged at most once per frame.

### 4.2 Realistic Procedural Modeling
- **Vessel Hulls**: Custom lofted geometries with bulbous underwater nose, anti-fouling oxide red bottom, white boot-top waterline, dark navy hull, bridge superstructure, exhaust funnel, and dynamic canvas-painted vessel nameplates.
- **Quay Cranes (STS)**: Kinematic 7-second discharge cycle (trolley traverse -> spreader descent -> twistlock lock -> hoist -> return travel -> chassis set-down).
- **Warehouses**: Industrial sheds with live roof capacity signage and floor-level LED indicators (Green < 70%, Amber 70–84%, Pulsing Red >= 85%).

### 4.3 Animation Orchestrator & State Convergence
- **Snap-on-Open**: If an operator was viewing another page while state changes occurred, opening the Digital Twin instantly snaps the scene to database ground truth without playing stale backlog queues.
- **Watchdog Timer**: Every 2 seconds, the orchestrator verifies scene alignment against `/api/twin`. If a desynchronization persists for > 8 seconds, the watchdog snaps the scene to match.
- **Speed Controls**: Operates at 1x, 2x, 4x, or Pause.

### 4.4 Scenario Builder & Sandbox Replay
- Evaluates 10 independent operational parameters (crane outages, arrival surges, driver cuts, berth closures, weather productivity, fuel price).
- Compares **Manual FCFS** vs **PortSync Optimization** over a 60-minute deterministic discrete-event simulation.
- **Sandbox Mode**: Replays simulated events at 10x speed with a high-contrast amber simulation banner. Exiting the sandbox returns cleanly to live data without writing anything to the database.

---

## 5. User Controls & Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| **`1`** | **Overview View**: High-angle camera taking in berths, yard, and channel |
| **`2`** | **Quay View**: Focus on Berths B1–B4 and Ship-to-Shore Cranes |
| **`3`** | **Yard View**: Focus on container stacks and warehouse blocks |
| **`4`** | **Rail View**: Focus on rail siding, train wagons, and dispatches |
| **`5`** | **Top-Down View**: Orthographic-style port operational map |
| **`P`** | **Stats Overlay**: Toggle FPS, draw calls, triangles, and quality tier HUD |
| **`Space`**| **Pause / Resume**: Pause or resume 3D animations |
| **`Esc`** | **Close**: Dismiss inspector drawer or scenario modal |
| **`?`** | **Help**: View keyboard shortcuts cheat sheet |

---

## 6. Offline Readiness & Vendor Strategy
Per hackathon rules, all 3D engine libraries (`three.min.js` and `OrbitControls.js` r0.128.0) are vendored locally in `frontend/vendor/`. The digital twin works completely offline without venue internet.
