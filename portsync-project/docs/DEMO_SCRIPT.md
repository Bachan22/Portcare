# PortSync 3-Minute Hackathon Demo Script

A step-by-step walkthrough script for hackathon presentations and jury evaluations.

---

## ⏱️ Minute 0:00 – 0:40: The Pipeline & Control Room Hero (Pulse)

- **Action:** Open `http://localhost:3000` (defaults to `#pulse`).
- **What to Say:**
  > "Distinguished judges, maritime logistics is not a collection of isolated databases—the port is a living pipeline. When a ship arrives offshore, every minute it sits at the berth costs thousands of dollars in demurrage and generates unnecessary carbon emissions.
  > PortSync is built like an air traffic control room for major container terminals. Across the top, you see our Harbour Signal command bar with live port health, real-time connectivity, and a live pipeline rail tracking ships from outer approach to rail and road dispatch.
  > In our Pulse hero diagram, you can see our live throughput: 2 vessels docked, active cranes discharging cargo, and our derived health score of 70 (Watch), computed deterministically on the server."
- **Expected Metrics on Screen:** Health Score: `70 Watch`, Berths: `2 / 4 Occupied`, Turnaround: `6.2m`.

---

## ⏱️ Minute 0:40 – 1:20: Berth Window Countdown & Explainable Allocation

- **Action 1:** Click **Arrivals & Berths** in the top stage rail (`#arrivals`).
- **What to Say:**
  > "Our problem statement states that vessels have a strict 5 to 7 minute operational window at the berth. Notice our dynamic countdown rings on Berth 1 and Berth 2. They progress from green to amber, and automatically log a persistent alert if a vessel overruns 7 minutes."
- **Action 2:** Click **Allocation Desk** in the stage rail (`#allocation`). Select waiting vessel `MV Ganga` from the left queue.
- **What to Say:**
  > "Here is our explainable allocation ticket. Rather than a black-box heuristic, PortSync recommends Dock B1, Crane QC-03, Truck TRK-101, and Driver Rajesh Kumar. Click 'Why?' beside any selection: PortSync reveals the exact factor weights—draft clearance, crane proximity, engine health, and driver shift limits.
  > On the right, our live impact preview predicts the exact effect on dock occupancy and turnaround before we commit."
- **Action 3:** Click **Approve Allocation Plan**.
- **What to Say:**
  > "With one click, the transaction commits atomically. `MV Ganga` is docked, resources are locked, and the entire port syncs in under 50 milliseconds without reloading."

---

## ⏱️ Minute 1:20 – 2:05: Reactive Drag-and-Drop Cargo Board

- **Action 1:** Click **Yard & Cargo** (`#yard`).
- **What to Say:**
  > "Legacy Terminal Operating Systems force operators to scroll through endless walls of 19 identical cards. In PortSync, containers are grouped by vessel.
  > Operators can drag an entire vessel group forward from Waiting to Allocated, or drop a waiting ship directly onto an open berth target at the top to trigger quick-allocation."
- **Action 2:** Drag `MV Ganga` from **Allocated to dock** forward to **Quay loading slot**.
- **What to Say:**
  > "Notice how smooth the gesture is: it validates forward single-stage transitions, prevents double moves, and reconciles state without interrupting user interactions."
- **Action 3:** Press `Ctrl+K` to open the Command Palette. Type `TRK-101` and press `Enter`.
- **What to Say:**
  > "With our instant command palette, operators can jump to any vessel, container, or vehicle across the terminal in under a second."

---

## ⏱️ Minute 2:05 – 2:40: Digital Twin & What-If Stress Scenarios

- **Action 1:** Click **Digital Twin** (`#twin`).
- **What to Say:**
  > "This is our live 3D digital twin, reflecting physical berths, cranes, and vessels in real-time. But a digital twin shouldn't just be pretty—it must provide decision support.
  > Here we have our what-if stress presets: Crane Breakdown, Peak Arrivals, and Monsoon Delays."
- **Action 2:** Click **Crane Breakdown** preset.
- **What to Say:**
  > "Instantly, PortSync simulates two cranes going down. Notice the comparative analysis: without PortSync re-planning, vessel turnaround spikes to 8.2 minutes; with PortSync automatic crane reassignment, turnaround is held to 6.8 minutes."

---

## ⏱️ Minute 2:40 – 3:00: Impact Scoreboard & Autonomous Autopilot

- **Action 1:** Click **Insights** (`#insights`).
- **What to Say:**
  > "Here is our quantified impact scoreboard: PortSync slashes turnaround from 11.5 minutes to 6.2 minutes—a 46% reduction in demurrage latency. That eliminates 6.8 tonnes of direct CO2 emissions daily and saves ₹3,84,000 per day at a terminal like Nhava Sheva.
  > Furthermore, PortSync includes an autonomous demo autopilot (Shift+click logo or `npm run demo`) that runs realistic scripted storylines with zero typing required."
- **Action 2:** Conclude:
  > "PortSync isn't just a database viewer—it is the intelligent nervous system of the modern port. Thank you."
