# PortSync (Portcare) — Smart Port Control Room & Digital Twin Platform

> **NavUtkarsh x Leo Hackathon 2026 — Problem Statement 02**  
> *"The port is a pipeline, and this is the control room."*  
> Complete smart port operations platform, explainable resource allocation engine, reactive drag-and-drop container board, 3D interactive digital twin, and transactional SQLite backend.

---

## 📌 Executive Summary

**PortSync** is an enterprise-grade digital control room and real-time digital twin modeled for major container terminals (such as JNPT Nhava Sheva). It models port operations as an interconnected operational pipeline:
$$\text{Vessel Approaching} \longrightarrow \text{Deepwater Berth} \longrightarrow \text{Quayside Crane} \longrightarrow \text{Terminal Hauler} \longrightarrow \text{Yard Block} \longrightarrow \text{Intermodal Dispatch}$$

### 🏆 Winning Layer Capabilities
1. **Harbour Signal Design System:** Built on maritime signage tokens (`tokens.css`), separating dark zones (Command Bar, Pulse, Allocation Desk, Digital Twin) from high-contrast light zones (Tables, Forms, Schedules).
2. **Top Command Bar & Stage Rail:** Slim navigation with live port health pill, monospace clock, SSE connection pulse, and global `Ctrl+K` command palette.
3. **Strict Berth Window Timers:** Enforces the mandatory 5–7 minute quayside operational window with animated countdown rings (`on_track`, `closing`, `overrun`) and automated overrun alerts.
4. **Explainable Multi-Factor Allocation Desk:** Multi-variable optimization evaluating draft clearance, crane proximity, engine health, vehicle fuel, and driver shift hours, with interactive "Why?" factor scoring bars.
5. **Reactive Drag-and-Drop Cargo Board:** Grouped vessel manifests with smooth forward stage advancement, snap-back collision protection, and quick-allocate berth drops.
6. **Live 3D Digital Twin & Stress What-If:** Three.js physics visualization with preset stress scenarios (*Crane Breakdown*, *Peak Arrivals*, *Monsoon Delay*, *Fuel Shortage*).
7. **Autonomous Demo Autopilot:** Deterministic, self-executing operational storyline accessible via `npm run demo` or Shift+click on the PortSync mark.
8. **6-Step Spotlight Judge Tour:** Guided interactive walkthrough demonstrating core differentiators without leaving the page.
9. **Voice-Enabled Control Assistant:** Natural language query responder with Web Speech API voice input and executable action proposals.
10. **Hardware Telemetry Adapter Ready:** Simulated virtual IoT / MQTT bridge (`backend/src/adapters/telemetryAdapter.js`) streaming GPS coordinates and vehicle speed.

---

## 🚀 Quick Start (Zero Config & No Build Step)

PortSync requires zero database configuration, no Docker container, and no frontend bundler.

### 1. Install & Run in Standard Mode
```bash
npm install
npm run db:reset   # Optional: backs up and resets SQLite DB cleanly
npm start          # Starts a single server on http://localhost:3001
```
> **Note:** Keep `DB_PATH` (default `./data/portsync.db` in `backend/.env`) outside cloud-synced folders such as OneDrive, and run only one `npm start` process at a time.
```
Open **`http://localhost:3000`** in your browser.

### 2. Run with Autonomous Demo Autopilot Active
```bash
npm run demo
```
*Autopilot will immediately begin simulating arriving vessels, automatic allocations, container moves, equipment alerts, and dispatches in a continuous loop.*

### 3. Run Invariant Verification & Smoke Tests
```bash
# Check all 7 relational consistency invariants:
npm run check

# Run 12-scenario integration smoke test suite:
npm run smoke

# Run full Node.js test suite:
npm test
```

---

## 🏛️ System Architecture

```mermaid
graph TD
    subgraph Client ["Harbour Signal Control Room (Vanilla JS + CSS Tokens)"]
        CmdBar["Command Bar (Ctrl+K, Health, Clock, SSE Pulse)"]
        StageRail["Stage Rail (8 Pipeline Stages)"]
        Views["Pulse · Arrivals · Allocation · Equipment · Yard · Dispatch · Twin · Insights"]
        Morph["Non-Destructive Keyed Morphing (Preserves Inputs & Scroll)"]
    end

    subgraph Server ["Express Reactive Gateway (Node.js 24)"]
        API["REST Endpoints (/api/*)"]
        SSE["Server-Sent Events Stream (/api/events)"]
        Engine["Multi-Factor Allocation Engine (Draft, Health, Proximity, Fuel)"]
        Autopilot["Autonomous Demo Storyline Service"]
        IoT["Simulated MQTT / IoT Telemetry Bridge"]
    end

    subgraph Database ["ACID Storage (SQLite in WAL Mode)"]
        DB[(portsync.db)]
        Invariants["7 Invariant Consistency Verifier (npm run check)"]
    end

    CmdBar --> API
    Views --> API
    API --> Engine
    Engine --> DB
    IoT --> SSE
    DB --> Invariants
    SSE --> Morph
    Morph --> Views
```

---

## 🧭 Pipeline Stages (Navigation)

1. **Pulse (`#pulse`):** Operations command center with pipeline flow diagram, ranked operator action queue, health arc gauge, dock occupancy ring, and turnaround trend sparkline.
2. **Arrivals & Berths (`#arrivals`):** 4 quayside berth lanes with dynamic countdown rings enforcing the 5–7 min turnaround limit, outer anchorage queue, and recent departures.
3. **Allocation Desk (`#allocation`):** Boarding-pass style ticket optimizing berth, crane, truck, driver, warehouse, and dispatch route with "Why?" factor scoring bars.
4. **Equipment (`#equipment`):** Live telemetry tables for Vehicles, Drivers, Cranes, and Maintenance with inline fuel and health progress bars and simulated IoT adapter feed.
5. **Yard & Cargo (`#yard`):** Interactive drag-and-drop board with containers grouped by vessel, search highlighting, and drop-to-allocate berth targets.
6. **Dispatch & Warehouses (`#dispatch`):** Flat schematic yard storage blocks with capacity units and airport-style intermodal departure boards.
7. **Digital Twin (`#twin`):** Full-bleed 3D WebGL scene with preset stress testing scenarios (*Crane Breakdown*, *Peak Arrivals*, *Monsoon Delay*, *Fuel Shortage*).
8. **Insights (`#insights`):** Quantified impact scoreboard showing a 46% turnaround reduction, 6.8 tonnes of daily CO2 avoided, 2-hour arrivals forecast, and predictive maintenance risk rankings.

---

## 📁 Key Project Documents

- **[docs/ARCHITECTURE.md](portsync-project/docs/ARCHITECTURE.md):** Detailed system architecture, Mermaid diagrams, and scalability notes.
- **[docs/COMPARISON.md](portsync-project/docs/COMPARISON.md):** PortSync vs Conventional Terminal Operating Systems (Navis N4, COSMOS).
- **[docs/DEMO_SCRIPT.md](portsync-project/docs/DEMO_SCRIPT.md):** Precise 3-minute click-by-click hackathon demonstration script.
- **[docs/JURY_QA.md](portsync-project/docs/JURY_QA.md):** 20 most likely jury questions with definitive answers.
- **[docs/DESIGN.md](portsync-project/docs/DESIGN.md):** Harbour Signal design tokens, typography scale, and layout patterns.
- **[docs/API.md](portsync-project/docs/API.md):** Full REST and Server-Sent Events API specification.

---

## 🛡️ License & Acknowledgements

Developed for the **NavUtkarsh x Leo Hackathon 2026** (Problem Statement 02: PortSync).
All rights reserved.
