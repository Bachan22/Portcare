# PortSync

Smart digital twin and resource platform for a GOES port (NavUtkarsh x Leo Hackathon 2026, Problem Statement 02).

## Folder map

```
portsync-project/
  README.md
  docs/ANTIGRAVITY_PROMPT.md   <- paste this into Anti-Gravity
  frontend/
    index.html
    css/styles.css
    js/data.js      data layer (seed, helpers, scoring)  -> replaced by API calls
    js/views.js     all screens except the 3D twin
    js/actions.js   every button (ACT.*)                 -> will call the API
    js/twin3d.js    3D digital twin + what-if (separate section)
    js/main.js      router and clock
```

## Run the frontend alone (works today, data in browser storage)

Open `frontend/index.html` in a browser (internet needed for the 3D engine and fonts).

## Build the backend and database

1. Open this folder in Anti-Gravity.
2. Open `docs/ANTIGRAVITY_PROMPT.md`, copy everything below the first line, paste it into the agent.
3. Let it work through the phases: backend, database, wiring, real-time, verification.
