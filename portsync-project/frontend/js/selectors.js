/* ===== Single Source of Truth State Selectors ===== */
(function (global) {
  function getState(s) {
    return s || global.D || {};
  }

  var Selectors = {
    getBerthStats: function (s) {
      var st = getState(s);
      var list = st.berths || [];
      var occupied = list.filter(function (b) { return b.status === 'Occupied'; }).length;
      var vacant = list.filter(function (b) { return b.status === 'Vacant'; }).length;
      var maintenance = list.filter(function (b) { return b.status === 'Maintenance'; }).length;
      var total = list.length;
      var occupancyPct = total ? Math.round((occupied / total) * 100) : 0;
      return { total: total, occupied: occupied, vacant: vacant, maintenance: maintenance, occupancyPct: occupancyPct, list: list };
    },

    getCraneStats: function (s) {
      var st = getState(s);
      var list = st.cranes || [];
      var active = list.filter(function (c) { return c.status === 'Active'; }).length;
      var idle = list.filter(function (c) { return c.status === 'Idle'; }).length;
      var maintenance = list.filter(function (c) { return c.status === 'Maintenance'; }).length;
      return { total: list.length, active: active, idle: idle, maintenance: maintenance, list: list };
    },

    getVehicleStats: function (s) {
      var st = getState(s);
      var list = st.vehicles || [];
      var active = list.filter(function (v) { return v.status === 'Loading' || v.status === 'Moving'; }).length;
      var idle = list.filter(function (v) { return v.status === 'Idle'; }).length;
      var maintenance = list.filter(function (v) { return v.status === 'Maintenance'; }).length;
      var lowFuel = list.filter(function (v) { return (v.fuel_pct || 0) < 35; });
      return { total: list.length, active: active, idle: idle, maintenance: maintenance, lowFuel: lowFuel, list: list };
    },

    getShipStats: function (s) {
      var st = getState(s);
      var list = st.ships || [];
      var docked = list.filter(function (x) { return x.status === 'Docked'; });
      var approaching = list.filter(function (x) { return x.status === 'Approaching'; });
      var waitingList = list.filter(function (x) { return x.status === 'Approaching' || x.status === 'Waiting approval'; });
      var departed = list.filter(function (x) { return x.status === 'Departed'; });
      return {
        total: list.length,
        docked: docked.length,
        approaching: approaching.length,
        waiting: waitingList.length,
        departed: departed.length,
        atPort: docked.length + waitingList.length,
        list: list
      };
    },

    getWarehouseStats: function (s) {
      var st = getState(s);
      var rawWh = st.wh || st.warehouses || [];
      var conts = st.conts || [];
      var list = rawWh.map(function (w) {
        var cap = w.capacity_units || 50;
        var base = w.base_load_units || 0;
        var assigned = conts.filter(function (c) {
          return c.warehouse_id === w.id && (
            (c.direction !== 'export' && c.stage < 4) ||
            (c.direction === 'export' && c.export_stage !== 'export_on_vessel' && c.export_stage !== 'exported')
          );
        });
        var used = w.used_units !== undefined ? w.used_units : Math.min(cap, base + assigned.length);
        var pct = Math.min(100, Math.max(0, Math.round((used / cap) * 100)));
        return Object.assign({}, w, {
          capacity_units: cap,
          used_units: used,
          utilization_pct: pct,
          assignedContainers: assigned
        });
      });
      var avgUtilizationPct = list.length
        ? Math.round(list.reduce(function (sum, w) { return sum + w.utilization_pct; }, 0) / list.length)
        : 0;
      var maxUtilizationPct = list.length
        ? Math.max.apply(null, list.map(function (w) { return w.utilization_pct; }))
        : 0;
      return { list: list, avgUtilizationPct: avgUtilizationPct, maxUtilizationPct: maxUtilizationPct };
    },

    getMaintenanceTickets: function (s) {
      var st = getState(s);
      var list = (st.maintenance && st.maintenance.length)
        ? st.maintenance
        : (st.maint || []).map(function (m) {
            return Array.isArray(m)
              ? { asset_id: m[0], task: m[1], scheduled_for: m[2], id: m[3], done: 0 }
              : m;
          });
      return list.filter(function (t) { return !t.done && t.status !== 'Resolved'; });
    }
  };

  global.Selectors = Selectors;
})(typeof window !== 'undefined' ? window : globalThis);
