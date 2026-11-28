# PortSync Architecture & Systems Design

PortSync is an event-driven, real-time port orchestration platform and digital twin. It transforms siloed maritime logistics into a synchronized pipeline: **Vessel Arrival → Deepwater Berth → Discharging Crane → Terminal Vehicle → Assigned Driver → Yard Block → Intermodal Dispatch**.

---

## 1. System Architecture Diagram

```mermaid
graph TD
    subgraph ClientLayer ["Client Layer: Harbour Signal Control Room (Zero Frameworks)"]
        UI["Control Room Shell (Command Bar + Stage Rail)"]
        SSE_Client["SSE Client (Auto-reconnect with Backoff)"]
        DOM_Diff["Non-Destructive Keyed Morphing Engine"]
        Twin3D["Three.js 3D Digital Twin Engine"]
        VoiceAgent["Web Speech Voice Controller"]
    end

    subgraph GatewayLayer ["API & Reactive Gateway (Express + SSE)"]
        REST_API["REST Endpoints (/api/*)"]
        EventStream["Server-Sent Events Pipeline (/api/events)"]
        ZodValidator["Schema Validation Layer (Zod)"]
    end

    subgraph ServiceLayer ["Core Orchestration & Decision Engine"]
        AllocEngine["Multi-Factor Allocation Engine (Draft, Health, Fuel, Hours)"]
        KPIService["Shared Derived KPI Service (Single Source of Truth)"]
        ContainerService["Container Lifecycle & Transition Engine"]
        ForecastService["Predictive Maintenance & 2-Hour Arrivals Model"]
        AutopilotService["Autonomous Demo Storyline Controller"]
        TelemetryBridge["Simulated IoT / MQTT Telemetry Adapter"]
    end

    subgraph DataLayer ["Data Persistence & Invariant State"]
        SQLiteDB[(SQLite Transactional Store: portsync.db)]
        Invariants["7 Invariant Consistency Verifier (npm run check)"]
    end

    UI --> REST_API
    EventStream --> SSE_Client
    REST_API --> ZodValidator
    ZodValidator --> AllocEngine
    ZodValidator --> ContainerService
    ZodValidator --> KPIService
    AllocEngine --> SQLiteDB
    ContainerService --> SQLiteDB
    TelemetryBridge --> EventStream
    SQLiteDB --> Invariants
    SQLiteDB --> KPIService
    KPIService --> DOM_Diff
    DOM_Diff --> UI
```

---

## 2. Core Architectural Principles

### 1. Database as the Single Source of Truth
No duplicate or out-of-sync in-memory stores. Every metric (Dock Occupancy, Fleet Availability, Idle Cranes, Container Pipeline Counts, Turnaround Time, and Composite Health Score) is computed on demand via shared deterministic server functions (`kpiService.js`).

### 2. Event-Driven Real-Time Synchronization
- Every database transaction triggers a change publication through an in-memory event bus (`events.js`).
- Connected browser sessions receive atomic change notifications over HTTP Server-Sent Events (`GET /api/events`).
- The frontend dynamically updates via keyed DOM diffing without replacing the page, preserving active form inputs, text cursor positions, open drawers, and drag-and-drop gestures.
- Automatic fallback: if the SSE stream disconnects, clients automatically fall back to 5-second polling while reconnecting with exponential backoff.

### 3. Strict Operational Invariants
PortSync guarantees 7 core consistency invariants verified programmatically via `npm run check`:
1. **1:1 Berth-to-Ship Mapping:** Every `Occupied` berth references exactly one `Docked` ship and vice-versa.
2. **Resource Allocation Validity:** No vehicle is `Loading`, crane `Active`, or driver `On trip` without an active, unreleased allocation.
3. **No Double-Booking:** No berth, crane, vehicle, or driver is simultaneously assigned to multiple active allocations.
4. **Bounded Capacity:** Warehouse storage utilization is bounded between $0\%$ and $100\%$.
5. **Container Lifecycle Consistency:** Container stages are strictly consistent with vessel docking and allocation status.
6. **Dispatch Traceability:** Dispatch cargo counts strictly match assigned, linked containers.
7. **Deterministic KPIs:** Derived health scores and KPIs yield identical values across concurrent calls.

---

## 3. Scalability & Extensibility

- **High-Throughput Ingestion:** The architecture decouples telemetry feeds (`backend/src/adapters/telemetryAdapter.js`) from relational state updates. In production deployments, MQTT / Kafka message brokers feed directly into the adapter interface.
- **Low-Latency Edge Deployment:** With SQLite running in WAL (Write-Ahead Logging) mode, read transactions execute concurrently without blocking write allocations, achieving sub-10ms response times for all state queries.
- **Micro-Frontend Ready:** The client runs vanilla JavaScript and CSS tokens (`tokens.css`) without heavyweight runtime frameworks or bundlers, providing instant boot times on modest hardware (sub-100ms initial paint).
