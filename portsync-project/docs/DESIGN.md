# PortSync Design System: Harbour Signal

## 1. Design Concept & Philosophy
**"The port is a pipeline, and this is the control room."**

Traditional maritime software treats terminal operations as isolated database tables (berths in one tab, trucks in another, gate receipts in a third). PortSync unifies these into an end-to-end pipeline:
$$\text{Ship Approaching} \longrightarrow \text{Berth} \longrightarrow \text{Quay Crane} \longrightarrow \text{Hauler Vehicle} \longrightarrow \text{Yard Block} \longrightarrow \text{Intermodal Dispatch}$$

The user interface removes traditional left sidebars and white-card walls in favor of a focused **Top Command Bar** and an **Operational Stage Rail**, partitioning the terminal into dark and light functional zones.

---

## 2. Harbour Signal Colour System

Defined centrally in `css/tokens.css`:

### Dark Zone (Command Bar, Pulse Hero, Allocation Desk, Digital Twin)
- **Ink Navy (`#081826`):** Base dark canvas. Grounded, non-distracting maritime night tone.
- **Fjord Blue (`#0F3552`):** Elevated dark surfaces, cards, and modal panels.
- **Fjord Blue Raised (`#144265`):** Selected items and interactive states.
- **Fjord Line (`#1D4E73`):** High-definition structural borders and subtle division lines.
- **Text Primary (`#F7FAFC`) & Text Muted (`#6A8FA8`):** Contrast ratio $> 11:1$ (exceeds WCAG AAA).

### Light Zone (Arrivals, Equipment, Cargo, Dispatch, Insights)
- **Chart Paper (`#EAF1F5`):** Base light background reminiscent of nautical charts.
- **Surface White (`#FFFFFF`):** High-clarity data surfaces and tabular panels.
- **Surface Border (`#D1E1EB`):** Subtle enclosure lines replacing heavy dropshadows.
- **Text Navy (`#081826`) & Text Secondary (`#3D5A73`):** Contrast ratio $> 12:1$.

### Signal & Status Accents
- **Signal Orange (`#FF6A1F`):** Primary action buttons, active stages, bottleneck callouts (~5% screen area).
- **Live Cyan (`#2BD4E8`):** Telemetry sparklines, active data pulses, and real-time badges.
- **Status OK (`#2BBF8A` / Dark `#147A53`):** Safe, on-track, available states.
- **Status Warning (`#F5B301` / Dark `#8F6600`):** Approaching thresholds, 5–7m window closing.
- **Status Danger (`#E5484D` / Dark `#B02025`):** Overrun dwell times, equipment faults.

---

## 3. Typography Scale

- **Headings:** `Bricolage Grotesque` (fallback `Sora`, `system-ui`). Expressive, structural, modern.
- **Body:** `IBM Plex Sans`. High legibility for operational telemetry and technical prose.
- **Data, IDs, Timers, Telemetry:** `JetBrains Mono` with tabular numerals (`tnum`) for non-shifting numbers.

| Scale Token | Font Size | Line Height | Usage |
|---|---|---|---|
| `--fs-12` | 12px | 1.3 | Badges, footnotes, micro-labels |
| `--fs-13` | 13px | 1.4 | Secondary details, table headers, descriptions |
| `--fs-15` | 14.5px | 1.45 | Default body text, form inputs, button labels |
| `--fs-18` | 18px | 1.3 | Section headers, modal titles |
| `--fs-24` | 24px | 1.2 | Instrument metrics, headline figures |
| `--fs-40` | 38px | 1.1 | Scoreboard hero numbers |

---

## 4. Component Hierarchy

### Buttons (3 Clear Levels)
1. **Primary (`.btn-primary`):** Signal orange background, white text, bold weight, 36px min height. Reserved for primary operational commitments (Approve Allocation, Depart Vessel, Schedule Dispatch).
2. **Secondary (`.btn-secondary`):** Bordered outline, transparent or light surface. Used for contextual actions (Refuel, Service, Arrive).
3. **Tertiary (`.btn-tertiary`):** Text-only or icon buttons for low-emphasis triggers.

### Live Telemetry Indicators
- **Pulse Dot (`.live-pulse-dot`):** Continuous subtle breath animation ($2\text{s}$ period) indicating active SSE stream.
- **Countdown Ring (`.window-ring`):** SVG circular progress indicator visually depleting as dwell seconds approach 5 and 7 minutes.
- **Health Arc Gauge:** Custom SVG path rendering the composite port health score ($0–100$) with real-time needle deflection.
