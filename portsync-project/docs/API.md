# PortSync v2 API Specification

This document defines the complete API contracts for PortSync backend services. All endpoints return and accept JSON unless otherwise noted.

---

## 1. Core State & KPIs

### `GET /api/state`
Returns the complete normalized operational snapshot of the port.

- **Response `200 OK`**:
  ```json
  {
    "ships": [...],
    "conts": [...],
    "berths": [...],
    "cranes": [...],
    "trucks": [...],
    "drivers": [...],
    "wh": [...],
    "disp": [...],
    "alerts": [...],
    "maint": [...],
    "kpis": {
      "portHealthScore": 75,
      "healthBand": "Watch",
      "dockOccupancy": { "percent": 50, "occupied": 2, "total": 4 },
      "avgTurnaround": 6.2,
      "fleetAvailability": { "percent": 75, "available": 6, "total": 8 },
      "idleCranes": { "count": 2, "total": 6 },
      "pipelineCounts": [19, 0, 0, 0, 0],
      "trend": [7.4, 7.1, 6.9, 6.8, 6.6, 6.7, 6.5, 6.4, 6.3, 6.2, 6.2, 6.1]
    },
    "actions": [...]
  }
  ```

### `GET /api/kpis`
Returns current port KPIs and derived health score metrics.

- **Response `200 OK`**:
  ```json
  {
    "portHealthScore": 75,
    "healthBand": "Watch",
    "dockOccupancy": { "percent": 50, "occupied": 2, "total": 4 },
    "avgTurnaround": 6.2,
    "fleetAvailability": { "percent": 75, "available": 6, "total": 8 },
    "idleCranes": { "count": 2, "total": 6 },
    "pipelineCounts": [19, 0, 0, 0, 0],
    "trend": [...]
  }
  ```

### `GET /api/health`
Returns system component statuses and database connectivity.
- **Response `200 OK`**:
  ```json
  {
    "status": "healthy",
    "db": "connected",
    "portHealthScore": 75,
    "healthBand": "Watch",
    "timestamp": 1732700000000
  }
  ```

### `GET /api/events`
Server-Sent Events (SSE) stream. Pushes an update event whenever any transaction commits.
- **Event format**:
  ```
  data: {"type":"change","ts":1732700000000}
  ```

---

## 2. Decision Support & Actions

### `GET /api/actions`
Returns prioritized actionable alerts and recommendations for the operator.
- **Response `200 OK`**:
  ```json
  [
    {
      "id": "act-ship-MV Ganga",
      "type": "ship_waiting",
      "severity": "high",
      "title": "MV Ganga awaiting dock assignment",
      "desc": "High priority vessel with 6 containers ready at anchorage.",
      "action": "quick_alloc",
      "target": "MV Ganga",
      "buttonText": "Auto-allocate dock"
    }
  ]
  ```

### `GET /api/impact`
Returns derived sustainability and throughput comparison metrics (PortSync vs Manual baseline) as comparison rows.
- **Response `200 OK`**:
  ```json
  {
    "measuredAt": "2026-11-27T11:30:00.000Z",
    "avgTurnaround": 6.2,
    "fuelUsedTodayL": 2140,
    "co2Tonnes": 5.8,
    "rows": [
      {
        "metric": "Vessel turnaround",
        "manual": "11.5 min",
        "portSync": "6.2 min",
        "change": "-5.3 min",
        "improvementPct": 46
      },
      {
        "metric": "Crane idle time",
        "manual": "34.0%",
        "portSync": "33.0%",
        "change": "-1.0%",
        "improvementPct": 3
      }
    ]
  }
  ```

---

## 3. Allocation & Dock Management

### `GET /api/allocation/recommend?ship=:shipName`
Returns scored recommendations for berth, crane, vehicle, driver, warehouse, and dispatch route.
- **Response `200 OK`**:
  ```json
  {
    "ship": "MV Ganga",
    "recommendation": {
      "berth": { "choice": "B1", "score": 92, "candidates": [...] },
      "crane": { "choice": "QC-03", "score": 88, "candidates": [...] },
      "vehicle": { "choice": "TRK-01", "score": 90, "candidates": [...] },
      "driver": { "choice": "DRV-01", "score": 85, "candidates": [...] },
      "warehouse": { "choice": "WH-A", "score": 89, "candidates": [...] },
      "dispatch": { "choice": "Rail to Delhi ICD", "score": 84, "candidates": [...] },
      "estimatedTurnaroundMinutes": 5.8
    }
  }
  ```

### `POST /api/allocation/approve`
Approves and locks in an allocation plan for a ship.
- **Body**:
  ```json
  {
    "shipName": "MV Ganga",
    "berth": "B1",
    "crane": "QC-03",
    "vehicle": "TRK-01",
    "driver": "DRV-01",
    "warehouse": "WH-A",
    "dispatchRoute": "Rail to Delhi ICD"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "ok": true,
    "allocationId": 3,
    "shipName": "MV Ganga",
    "berth": "B1"
  }
  ```

### `POST /api/allocation/quick`
Instantly calculates the top-ranked allocation and commits it in a single transaction.
- **Body**:
  ```json
  {
    "shipId": "MV Ganga"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "ok": true,
    "shipName": "MV Ganga",
    "berth": "B1",
    "crane": "QC-03",
    "vehicle": "TRK-01",
    "driver": "DRV-01",
    "warehouse": "WH-A",
    "message": "MV Ganga auto-allocated to berth B1"
  }
  ```

---

## 4. Container Operations

### `POST /api/containers`
Adds an individual container or manifest items to a ship.
- **Body**:
  ```json
  {
    "ship": "MV Ganga",
    "cargoType": "General",
    "priority": "Medium"
  }
  ```

### `POST /api/containers/move`
Moves a batch of containers forward one stage.
- **Body**:
  ```json
  {
    "ids": ["CNT-101", "CNT-102"],
    "toStage": 1
  }
  ```
- **Validation Rules**:
  - `toStage` must equal `currentStage + 1` (forward by 1 stage only).
  - If moving from `0 (Waiting queue)` to `1 (Allocated)` without an active allocation for the vessel, returns `409 Conflict`:
    ```json
    {
      "error": "Cannot allocate containers: vessel MV Ganga has no approved berth allocation.",
      "needsAllocation": true,
      "shipId": "MV Ganga"
    }
    ```
- **Response `200 OK`**:
  ```json
  {
    "ok": true,
    "updatedCount": 2,
    "toStage": 1
  }
  ```

---

## 5. Ships & Berths

### `POST /api/ships`
Registers a new arriving vessel.
- **Body**:
  ```json
  {
    "name": "MV Yamuna",
    "containerCount": 6,
    "etaMinutes": 15,
    "priority": "Medium",
    "cargoType": "General"
  }
  ```

### `POST /api/ships/arrive`
Marks an approaching ship as arrived at anchorage.
- **Body**: `{ "name": "MV Yamuna" }`

### `POST /api/ships/depart`
Marks a docked ship as departed, frees berth, crane, vehicle, driver, and logs turnaround time.
- **Body**: `{ "name": "MV Kaveri" }`

### `POST /api/berths/toggle`
Toggles berth status between `Vacant` and `Maintenance`.
- **Body**: `{ "id": "B3" }`

---

## 6. Fleet & Equipment

### `POST /api/trucks/toggle`
Toggles vehicle status between `Available` and `Maintenance`.
- **Body**: `{ "id": "TRK-01" }`

### `POST /api/cranes/toggle`
Toggles crane status between `Idle` and `Maintenance`.
- **Body**: `{ "id": "QC-01" }`

### `POST /api/maintenance`
Schedules maintenance for equipment or vehicles.
- **Body**: `{ "asset": "TRK-01", "type": "Vehicle", "work": "Brake pad replacement" }`

### `POST /api/maintenance/resolve`
Resolves an open maintenance item.
- **Body**: `{ "id": 1 }`

---

## 7. Warehouse & Dispatch

### `POST /api/dispatch`
Creates a dispatch departure plan linked to specific containers.
- **Body**:
  ```json
  {
    "destination": "Rail to Delhi ICD",
    "container_ids": ["CNT-101", "CNT-102"],
    "departs_at": "18:00"
  }
  ```

### `POST /api/dispatch/depart`
Executes dispatch departure, advancing assigned containers to stage 3 (`In transit`).
- **Body**: `{ "id": 1 }`

---

## 8. Digital Twin & Admin

### `POST /api/twin/scenario`
Runs what-if simulation with crane failures and arrival surges.
- **Body**: `{ "cranesDown": 2, "extraShips": 1 }`

### `POST /api/reset`
Resets the database to initial demo state (Shift+click logo admin action).

---

## 9. Winning Layer Endpoints (v2)

### `GET /api/forecast`
Returns 2-hour arrivals forecast and predictive maintenance risk scores across port assets.
- **Response `200 OK`**:
  ```json
  {
    "model": "Moving Average + Wear Factor Heuristic v2",
    "arrivalsForecast": {
      "lookaheadMinutes": 120,
      "intervals": [
        { "interval": "+0m to +30m", "expectedVessels": 1, "estimatedContainerVolume": 8, "confidence": 84, "peakWindow": false }
      ]
    },
    "predictiveMaintenance": {
      "highRiskCount": 1,
      "mediumRiskCount": 2,
      "assets": [...]
    }
  }
  ```

### `GET /api/telemetry`
Returns IoT simulated bridge status and virtual telemetry feed metadata.
- **Response `200 OK`**:
  ```json
  {
    "status": "simulated",
    "adapter": "ready",
    "protocol": "MQTT / Virtual IoT Bridge",
    "sampleRateSec": 4
  }
  ```

### `POST /api/telemetry/toggle`
Toggles the live simulated telemetry feed on/off.

### `GET /api/demo/status`
Returns active status, step index, and logs of the demo autopilot.

### `POST /api/demo/start`
Starts the autonomous demo storyline.
- **Body**: `{ "speed": 1 }` or `{ "speed": 3 }`

### `POST /api/demo/stop`
Stops the autonomous demo storyline.

