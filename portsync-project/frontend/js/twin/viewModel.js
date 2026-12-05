/* ===== Digital Twin Single Source of Truth ViewModel ===== */
(function (root) {
  function getTwinViewModel(snapshot, liveCraneStates) {
    var snap = snapshot || {};
    var shipsRaw = Array.isArray(snap.ships) ? snap.ships : [];
    var berths = Array.isArray(snap.berths) ? snap.berths : [];
    var cranes = Array.isArray(snap.cranes) ? snap.cranes : [];
    var vehicles = Array.isArray(snap.vehicles) ? snap.vehicles : (Array.isArray(snap.trucks) ? snap.trucks : []);
    var conts = Array.isArray(snap.trackedContainers) ? snap.trackedContainers : (Array.isArray(snap.conts) ? snap.conts : []);

    // Build unified ships list (merge dockedShips/queuedShips if snapshot omits them from ships)
    var ships = shipsRaw.slice();
    if (Array.isArray(snap.dockedShips)) {
      snap.dockedShips.forEach(function (ds) {
        var name = ds.name || ds.ship_name || ds.id;
        if (name && !ships.some(function (s) { return s.name === name || s.id === ds.id; })) {
          ships.push({
            id: ds.id || ds.ship_id || name,
            name: name,
            status: 'Docked',
            berth_id: ds.berth || ds.berth_id,
            export_phase: ds.export_phase || 'none',
            capacity_teu: ds.capacity_teu || 24
          });
        }
      });
    }
    if (Array.isArray(snap.queuedShips)) {
      snap.queuedShips.forEach(function (qs) {
        var name = qs.name || qs.ship_name || qs.id;
        if (name && !ships.some(function (s) { return s.name === name || s.id === qs.id; })) {
          ships.push({
            id: qs.id || qs.ship_id || name,
            name: name,
            status: qs.status || 'Approaching',
            eta_min: qs.eta || qs.eta_min || 10
          });
        }
      });
    }

    var docked = 0;
    var waiting = 0;
    ships.forEach(function (s) {
      var st = s.status || s.st;
      if (st === 'Docked') docked++;
      else if (st === 'Approaching' || st === 'Waiting approval') waiting++;
    });

    var berthsUsed = berths.filter(function (b) { return b.status === 'Occupied'; }).length;
    var trucksIdle = vehicles.filter(function (v) { return v.status === 'Idle' || v.status === 'Available' || v.status === 'Loading'; }).length;

    // Determine docked ships by berth for crane active rule
    var dockedByBerth = Object.create(null);
    ships.forEach(function (s) {
      if ((s.status || s.st) === 'Docked') {
        var bId = s.berth_id || s.berth;
        if (bId) dockedByBerth[bId] = s;
      }
    });
    var assignedLoadingBerths = Object.create(null);
    var cranesActive = 0;
    cranes.forEach(function (c, idx) {
      var st = c.status || 'Idle';
      if (st === 'Maintenance' || st === 'Breakdown') return;
      var bId = c.berth_id || c.berth || ('B' + (idx + 1));
      var dockedShip = dockedByBerth[bId];
      if (!dockedShip) return;
      var liveInfo = liveCraneStates && liveCraneStates[c.id];
      var hasTransfer = !!(liveInfo && liveInfo.hasTransfer);
      var isLoadingShip = (dockedShip.export_phase === 'loading') && !assignedLoadingBerths[bId];
      if (isLoadingShip) assignedLoadingBerths[bId] = true;
      if (hasTransfer || isLoadingShip || st === 'Active') {
        cranesActive++;
      }
    });

    // Pre-aggregate container counts per ship from trackedContainers / conts
    var importByShip = Object.create(null);
    var exportOnboardByShip = Object.create(null);
    var exportBookedByShip = Object.create(null);

    conts.forEach(function (c) {
      if (c.direction === 'export') {
        var vId = c.booked_vessel_id || c.ship_id;
        if (vId && c.export_stage !== 'exported') {
          exportBookedByShip[vId] = (exportBookedByShip[vId] || 0) + 1;
          if (c.export_stage === 'export_on_vessel') {
            exportOnboardByShip[vId] = (exportOnboardByShip[vId] || 0) + 1;
          }
        }
      } else if (c.stage === 0) {
        var sId = c.ship_id || c.ship;
        if (sId) {
          importByShip[sId] = (importByShip[sId] || 0) + 1;
        }
      }
    });

    var hasContainersList = conts.length > 0;
    var perShip = Object.create(null);
    var loadingVessels = [];

    ships.forEach(function (s) {
      var name = s.name || s.ship_name || s.id;
      var id = s.id || s.ship_id || name;
      var importCount = hasContainersList
        ? ((importByShip[name] || 0) + (id !== name ? (importByShip[id] || 0) : 0))
        : (s.container_count || 0);
      var exportOnboard = hasContainersList
        ? ((exportOnboardByShip[name] || 0) + (id !== name ? (exportOnboardByShip[id] || 0) : 0))
        : (s.onboard_export_count || 0);
      var exportBooked = hasContainersList
        ? ((exportBookedByShip[name] || 0) + (id !== name ? (exportBookedByShip[id] || 0) : 0))
        : Math.max(exportOnboard, s.booked_export_count || 0);

      var phase = s.export_phase || 'none';
      var capacity = s.capacity_teu || 24;
      var info = {
        id: id,
        name: name,
        status: s.status || 'Approaching',
        berth_id: s.berth_id || s.berth || null,
        onboard_import: importCount,
        onboard_export: exportOnboard,
        total_onboard: importCount + exportOnboard,
        export_phase: phase,
        booked: exportBooked,
        loaded: exportOnboard,
        capacity: capacity
      };
      perShip[name] = info;
      if (id && id !== name) perShip[id] = info;

      if (info.status === 'Docked' && phase === 'loading') {
        loadingVessels.push({
          id: id,
          name: name,
          loaded: exportOnboard,
          total: exportBooked,
          text: name + ': loading ' + exportOnboard + ' of ' + exportBooked
        });
      }
    });

    return {
      docked: docked,
      waiting: waiting,
      berthsUsed: berthsUsed,
      berthsTotal: berths.length,
      cranesActive: cranesActive,
      cranesTotal: cranes.length,
      trucksIdle: trucksIdle,
      trucksTotal: vehicles.length,
      containers: conts.length,
      perShip: perShip,
      loadingVessels: loadingVessels
    };
  }

  function getLiveSyncStatus(lastSuccessfulSyncMs, nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var last = typeof lastSuccessfulSyncMs === 'number' ? lastSuccessfulSyncMs : 0;
    var age = Math.max(0, now - last);
    if (age <= 10000) {
      return { state: 'live', label: 'Live Sync', cls: 'badge-tag ok', ageMs: age };
    }
    if (age <= 30000) {
      return { state: 'reconnecting', label: 'Reconnecting', cls: 'badge-tag wa', ageMs: age };
    }
    return { state: 'offline', label: 'Offline', cls: 'badge-tag bd', ageMs: age };
  }

  root.getTwinViewModel = getTwinViewModel;
  root.getLiveSyncStatus = getLiveSyncStatus;
})(typeof globalThis !== 'undefined' ? globalThis : window);
