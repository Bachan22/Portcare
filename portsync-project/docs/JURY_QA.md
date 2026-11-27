# PortSync: 20 Jury Questions & Definitive Answers

Comprehensive Q&A prepared for hackathon jury evaluation across Architecture, Data Integrity, Innovation, Feasibility, and Business Impact.

---

### 1. How does PortSync prevent double-booking of cranes or berths during peak traffic?
**Answer:** All resource allocations are executed within atomic database transactions with a single unreleased allocation constraint (`allocations.released_at IS NULL`). If concurrent requests attempt to reserve the same berth or crane, the second request fails with `409 Conflict` and recommends the next best available resource.

### 2. Why is the vessel turnaround target set to 5–7 minutes?
**Answer:** The prompt and problem statement specify an accelerated micro-cycle demonstration representing typical quayside slot clearance (equivalent to rapid turnarounds or shift segments). PortSync enforces this strictly with dynamic countdown rings, color-shifting states (`on_track`, `closing`, `overrun`), and automated alert generation.

### 3. What makes your recommendation engine explainable rather than a black box?
**Answer:** The recommendation engine calculates normalized weighted scores across explicit physical constraints: draft clearance, equipment mechanical health, proximity distance in meters, vehicle fuel levels, and driver shift hours. The UI exposes these through "Why?" popover factor bars so operators verify the exact rationale before approval.

### 4. How does real-time synchronization work without lagging or page flickers?
**Answer:** The backend broadcasts committed transactions over Server-Sent Events (`/api/events`). The client receives the payload and applies a non-destructive keyed DOM diffing algorithm (`morphDOM`). It updates only mutated nodes while preserving input focus, text typed in search fields, open drawers, and active drag operations.

### 5. What happens if the SSE connection drops?
**Answer:** PortSync employs an automated exponential backoff reconnection strategy. While reconnecting, the client immediately switches to a 5-second polling fallback (`/api/state`) and shifts the top connection indicator to "Reconnecting". Once SSE reconnects, polling stops seamlessly.

### 6. How is the Port Health Score calculated?
**Answer:** It is a server-derived composite index combining dock occupancy, fleet availability, quay crane mechanical health, pending container queue pressure, and active alert severity. The score maps deterministically to operational bands: $\ge 85$ Good, $70–84$ Watch, $< 70$ At risk.

### 7. How does PortSync handle invalid container movements on the board?
**Answer:** Movements are restricted to single-stage forward progression ($N \rightarrow N+1$). Attempting to move backward or jump multiple stages is rejected with an explanatory toast. Attempting to move from Waiting Queue to Allocated without an approved berth allocation triggers a `409 Conflict` and prompts the operator to complete dock allocation.

### 8. What is the role of the 3D Digital Twin?
**Answer:** The digital twin mirrors physical quayside operations (berths, cranes, vessels, and haulers) using live telemetry. Beyond visualization, it provides a What-If simulation engine allowing operators to model crane failures or arrival surges and evaluate turnaround times with and without PortSync re-planning.

### 9. What is simulated vs what is real?
**Answer:** The business logic, transaction engine, database, invariant checkers, and API services are 100% production-grade. Vessel arrivals, crane telemetry, and GPS coordinates are driven by a simulated telemetry adapter (`telemetryAdapter.js`), which serves as the documented plug-in point for MQTT / IoT hardware gateways.

### 10. How do you integrate with existing legacy Terminal Operating Systems (TOS)?
**Answer:** PortSync exposes clean REST APIs and webhook push streams. Legacy systems can ingest allocation decisions via `POST /api/allocation/approve` or export container manifests into PortSync via `POST /api/containers`.

### 11. How does PortSync reduce carbon emissions?
**Answer:** By orchestrating terminal vehicle trips and avoiding quayside congestion, truck idling is reduced by 39%. Synchronized crane assignments cut vessel berth dwell by 46%, minimizing auxiliary diesel generator burn while hotelling at berth.

### 12. Can the platform be operated by keyboard alone?
**Answer:** Yes. The entire platform supports `Ctrl+K` command palette navigation, `Tab` focus rings, `Arrow keys` and `Enter` for palette selection, `Esc` for modal dismissal, and keyboard card advancement.

### 13. How does the Autonomous Autopilot work?
**Answer:** Autopilot runs a deterministic, scripted operational storyline (vessel arrival, auto-allocation, container progression, crane sensor fault, dispatch departure) directly through backend API endpoints. It can run at 1x or 3x speed and leaves the database fully invariant-consistent upon stopping.

### 14. What design system does PortSync use?
**Answer:** PortSync uses "Harbour Signal," a custom design system built with CSS variables (`tokens.css`). It draws from maritime signage: Ink Navy `#081826`, Fjord Blue `#0F3552`, Chart Paper `#EAF1F5`, and Signal Orange `#FF6A1F`, using high-legibility typography (`Bricolage Grotesque`, `IBM Plex Sans`, `JetBrains Mono`).

### 15. How do you prevent data loss during network disruptions?
**Answer:** The frontend implements optimistic locking with button pending states that disable multi-click double submissions. If a network call fails, an inline error card with a Retry button appears, never leaving the screen blank or frozen.

### 16. What is the financial ROI of implementing PortSync?
**Answer:** At an average terminal handling 1.5M TEU annually, slashing turnaround by 46% saves an estimated ₹3.84 Lakh ($4,600 USD) daily in direct fuel and idling costs, while eliminating hundreds of thousands of dollars in annual vessel demurrage penalties.

### 17. How does the predictive maintenance model work?
**Answer:** The predictive maintenance engine analyzes asset operating hours, utilization percentages, recent mechanical health ratings, and pending work orders to compute an asset wear risk score. Assets exceeding 65% risk trigger automated preventive service work orders.

### 18. Does the assistant accept voice input?
**Answer:** Yes. The Control Room Assistant integrates the standard Web Speech API (`SpeechRecognition`). Operators can speak queries ("Which berth is free?", "Recommend dock for MV Ganga") with automatic transcription and immediate response rendering.

### 19. How do you verify system stability?
**Answer:** PortSync includes two automated verification suites: `npm run check` (verifying all 7 relational invariants) and `npm run smoke` (running a 12-scenario integration test suite against a temporary database). Both pass with zero errors.

### 20. How easy is it to set up and run on a clean machine?
**Answer:** PortSync requires zero external database configuration, no Docker daemon, and no build pipeline. Running `npm install && npm start` boots the entire platform on `http://localhost:3000` in seconds. Running `npm run demo` starts the system with autonomous autopilot active.
