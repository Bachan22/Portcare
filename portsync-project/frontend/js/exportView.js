/* ===== Export (Loading) Page & Actions ===== */
(function () {
  window.EXPORT_SELECTED_VESSEL = window.EXPORT_SELECTED_VESSEL || null;
  window.EXPORT_STEP_TEXT = window.EXPORT_STEP_TEXT || '';
  window.EXPORT_SELECTED_IDS = window.EXPORT_SELECTED_IDS || [];

  function phaseLabel(phase) {
    if (phase === 'ready_to_depart') return { text: 'Ready to depart', cls: 'ok' };
    if (phase === 'loading') return { text: 'Loading', cls: 'live' };
    if (phase === 'discharged') return { text: 'Discharged', cls: 'ok' };
    return { text: 'Discharging', cls: 'wa' };
  }

  function exportStageBadge(st) {
    if (st === 'exported') return '<span class="badge-tag ok">Exported</span>';
    if (st === 'export_on_vessel') return '<span class="badge-tag ok">On vessel</span>';
    if (st === 'export_at_dock') return '<span class="badge-tag live">At dock</span>';
    return '<span class="badge-tag wa">In yard</span>';
  }

  V.export = function () {
    var ships = (D.ships || []).filter(function (s) { return s.status === 'Docked'; });
    var allConts = D.conts || [];
    var exportConts = allConts.filter(function (c) { return c.direction === 'export'; });
    var activeExportConts = exportConts.filter(function (c) { return c.export_stage !== 'exported'; });
    var blocks = Selectors.getWarehouseStats().list;
    var blockNameById = {};
    blocks.forEach(function (b) { blockNameById[b.id] = b.name; });

    var selectedName = window.EXPORT_SELECTED_VESSEL;
    if (!selectedName || !ships.some(function (s) { return s.name === selectedName; })) {
      var discharged = ships.find(function (s) { return s.export_phase && s.export_phase !== 'none'; });
      selectedName = (discharged || ships[0] || {}).name || null;
      window.EXPORT_SELECTED_VESSEL = selectedName;
    }

    var selectedShip = ships.find(function (s) { return s.name === selectedName; }) || null;
    var hasDischarged = ships.some(function (s) { return (s.export_phase && s.export_phase !== 'none'); });

    var validBookableIds = {};
    activeExportConts.forEach(function (c) {
      if (c.export_stage === 'export_in_yard' && !c.booked_vessel_id) validBookableIds[c.id] = true;
    });
    window.EXPORT_SELECTED_IDS = (window.EXPORT_SELECTED_IDS || []).filter(function (id) { return !!validBookableIds[id]; });
    var checkedCount = window.EXPORT_SELECTED_IDS.length;
    var bookDisabledReason = !selectedShip ? 'Select a docked vessel first' : (!checkedCount ? 'Tick at least one container' : '');

    var bookedForSelected = selectedShip ? activeExportConts.filter(function (c) { return c.booked_vessel_id === selectedShip.name; }) : [];
    var onboardSelected = bookedForSelected.filter(function (c) { return c.export_stage === 'export_on_vessel'; });
    var queueSelected = bookedForSelected.filter(function (c) { return c.export_stage !== 'export_on_vessel'; });
    var shipCap = selectedShip ? (selectedShip.capacity_teu || 24) : 24;
    var loadPct = bookedForSelected.length ? Math.min(100, Math.round((onboardSelected.length / bookedForSelected.length) * 100)) : 0;
    var selPhase = selectedShip ? (selectedShip.export_phase || 'none') : 'none';
    var canStartLoad = !!selectedShip && queueSelected.length > 0 && (selPhase === 'discharged' || selPhase === 'none');
    var startLoadReason = !queueSelected.length ? 'Book export containers first' : (selPhase === 'loading' ? 'Loading already in progress' : (selPhase === 'ready_to_depart' ? 'All booked containers already loaded' : ''));
    var canStepLoad = !!selectedShip && selPhase === 'loading' && queueSelected.length > 0;
    var stepLoadReason = selPhase !== 'loading' ? 'Click Start loading first' : (!queueSelected.length ? 'No containers in queue' : '');

    return `<div class="zone-light">
      <div class="page-header">
        <div class="page-summary">
          <h2>Export</h2>
          <p>Load cargo onto a vessel before it departs.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary sm" data-a="exportSampleCargo" data-i="4">Generate sample export cargo (4)</button>
          <button type="button" class="btn btn-primary sm" data-a="exportOpenAddModal">Add export container</button>
        </div>
      </div>

      <!-- a. Vessel Selector Card -->
      <div class="panel-light" style="margin-bottom:16px">
        <div class="panel-header">
          <h3><span>Docked Vessels</span></h3>
          <span class="subtitle">${ships.length} at berth</span>
        </div>

        ${!ships.length || !hasDischarged ? `
          <div style="padding:14px;border:1px dashed var(--border-subtle);border-radius:var(--radius-md);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <span style="font-size:13.5px;color:var(--text-secondary)">${!ships.length ? 'No vessels currently docked at a berth.' : 'Discharge a ship first before booking export cargo.'}</span>
            <a href="#yard" class="btn btn-secondary sm">Go to Yard &amp; Cargo</a>
          </div>
        ` : ''}

        ${ships.length ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:12px;margin-top:${!hasDischarged ? '12px' : '0'}">
            ${ships.map(function (s) {
              var phase = s.export_phase || 'none';
              var pInfo = phaseLabel(phase);
              var isSel = selectedShip && s.name === selectedShip.name;
              var booked = activeExportConts.filter(function (c) { return c.booked_vessel_id === s.name; });
              var onboard = booked.filter(function (c) { return c.export_stage === 'export_on_vessel'; }).length;
              var cap = s.capacity_teu || 24;
              var pct = Math.min(100, Math.round((onboard / cap) * 100));
              return `<button type="button" data-a="exportSelectVessel" data-i="${esc(s.name)}" style="text-align:left;cursor:pointer;padding:12px;border-radius:var(--radius-md);background:${isSel ? 'var(--accent-soft)' : 'var(--surface-subtle)'};border:1px solid ${isSel ? 'var(--accent)' : 'var(--border-subtle)'}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                  <b style="font-size:14.5px;color:var(--text-primary)">${esc(s.name)} (${esc(s.berth_id || '-')})</b>
                  <span class="badge-tag ${pInfo.cls}">${pInfo.text}</span>
                </div>
                <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:6px">Onboard: <b style="font-family:var(--font-mono)">${onboard} / ${cap}</b> containers (${booked.length} booked)</div>
                <div class="stat-bar"><div class="stat-bar-fill ${phase === 'ready_to_depart' ? 'ok' : 'wa'}" style="width:${pct}%"></div></div>
              </button>`;
            }).join('')}
          </div>
        ` : ''}
      </div>

      <div class="grid-12">
        <!-- b. Export Cargo Table -->
        <div class="col-7">
          <div class="panel-light">
            <div class="panel-header">
              <h3><span>Export Cargo in Yard</span></h3>
              <div style="display:flex;gap:8px;align-items:center">
                <button type="button" id="export-book-btn" class="btn btn-primary sm" data-a="exportBookSelected" data-i="${esc(selectedName || '')}" ${bookDisabledReason ? 'disabled title="' + esc(bookDisabledReason) + '"' : ''}>
                  Book selected on vessel
                </button>
              </div>
            </div>

            ${activeExportConts.length ? `
              <div style="overflow-x:auto">
                <table class="port-table">
                  <thead>
                    <tr>
                      <th><input type="checkbox" data-a="exportToggleAll"></th>
                      <th>Container ID</th>
                      <th>Cargo</th>
                      <th>Destination Port</th>
                      <th>Block</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${activeExportConts.map(function (c) {
                      var blkName = blockNameById[c.warehouse_id] || (c.export_stage === 'export_on_vessel' ? (c.booked_vessel_id || 'Vessel') : (c.location || '—'));
                      var canBook = c.export_stage === 'export_in_yard' && !c.booked_vessel_id;
                      var isChecked = canBook && window.EXPORT_SELECTED_IDS.indexOf(c.id) !== -1;
                      return `<tr>
                        <td><input type="checkbox" class="exp-chk" data-a="exportToggleOne" value="${esc(c.id)}" ${isChecked ? 'checked' : ''} ${!canBook ? 'disabled' : ''}></td>
                        <td><b style="font-family:var(--font-mono)">${esc(c.id)}</b></td>
                        <td>${esc(c.cargo_type || 'General')}</td>
                        <td>${esc(c.destination_port || 'Rotterdam')}</td>
                        <td>${esc(blkName)}</td>
                        <td>${exportStageBadge(c.export_stage)} ${c.booked_vessel_id ? `<span class="badge-tag">${esc(c.booked_vessel_id)}</span>` : ''}</td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            ` : `
              <div style="padding:20px;text-align:center;border:1px dashed var(--border-subtle);border-radius:var(--radius-md)">
                <p style="font-size:13px;color:var(--text-secondary);margin:0 0 10px 0">No export cargo in yard.</p>
                <button type="button" class="btn btn-primary sm" data-a="exportSampleCargo" data-i="4">Generate sample export cargo</button>
              </div>
            `}
          </div>
        </div>

        <!-- c. Loading Panel for Selected Vessel -->
        <div class="col-5">
          <div class="panel-light">
            <div class="panel-header">
              <h3><span>Loading Queue ${selectedShip ? '· ' + esc(selectedShip.name) : ''}</span></h3>
              <span class="subtitle">${onboardSelected.length}/${bookedForSelected.length} loaded</span>
            </div>
            <div class="stat-bar" style="margin-bottom:12px"><div class="stat-bar-fill ${selPhase === 'ready_to_depart' ? 'ok' : 'wa'}" style="width:${loadPct}%"></div></div>

            ${window.EXPORT_STEP_TEXT ? `
              <div style="padding:8px 12px;margin-bottom:12px;background:var(--accent-soft);border:1px solid rgba(40,122,131,0.28);border-radius:var(--radius-md);font-size:12.5px;color:var(--accent);font-weight:600">
                Current transfer: ${esc(window.EXPORT_STEP_TEXT)}
              </div>
            ` : ''}

            ${selectedShip ? `
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
                <button type="button" class="btn btn-secondary sm" data-a="exportStartLoad" data-i="${esc(selectedShip.name)}" ${!canStartLoad ? 'disabled title="' + esc(startLoadReason) + '"' : ''}>Start loading</button>
                <button type="button" class="btn btn-primary sm" data-a="exportStepLoad" data-i="${esc(selectedShip.name)}" ${!canStepLoad ? 'disabled title="' + esc(stepLoadReason) + '"' : ''}>Load next container</button>
                <button type="button" class="btn btn-secondary sm" data-a="exportAutoLoad" data-i="${esc(selectedShip.name)}" ${!canStepLoad ? 'disabled title="' + esc(stepLoadReason) + '"' : ''}>Load all (auto)</button>
                <button type="button" class="btn btn-tertiary sm" data-a="exportCancelLoad" data-i="${esc(selectedShip.name)}" ${!canStepLoad ? 'disabled title="' + esc(stepLoadReason) + '"' : ''}>Cancel</button>
              </div>

              ${queueSelected.length ? `
                <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px">
                  ${queueSelected.map(function (c, idx) {
                    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:var(--surface-subtle);border:1px solid var(--border-subtle);border-radius:var(--radius-md);font-size:13px">
                      <span><b style="font-family:var(--font-mono)">#${idx + 1} ${esc(c.id)}</b> · ${esc(c.destination_port || 'Rotterdam')}</span>
                      ${exportStageBadge(c.export_stage)}
                    </div>`;
                  }).join('')}
                </div>
              ` : `<p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0">${onboardSelected.length ? 'All booked export containers are loaded onboard.' : 'Select containers on the left and click "Book selected on vessel".'}</p>`}

              <!-- d. Footer Action -->
              <div style="padding-top:12px;border-top:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                ${onboardSelected.length === 0 && bookedForSelected.length === 0 ? `
                  <span class="badge-tag wa">Leaves empty (0 export containers)</span>
                ` : `
                  <span class="badge-tag ok">${onboardSelected.length} container(s) ready onboard</span>
                `}
                <a href="#arrivals" class="btn btn-primary sm">Ready to depart →</a>
              </div>
            ` : `<p style="font-size:13px;color:var(--text-secondary);margin:0">Select a docked vessel above to manage loading.</p>`}
          </div>
        </div>
      </div>
    </div>`;
  };

  ACT.exportSelectVessel = function (name) {
    window.EXPORT_SELECTED_VESSEL = name;
    safeRender();
  };

  function syncExportCheckState() {
    var ids = [];
    document.querySelectorAll('.exp-chk:checked:not(:disabled)').forEach(function (c) { ids.push(c.value); });
    window.EXPORT_SELECTED_IDS = ids;
    var bookBtn = document.getElementById('export-book-btn');
    if (bookBtn) {
      var hasVessel = !!window.EXPORT_SELECTED_VESSEL;
      var disabled = !hasVessel || ids.length === 0;
      bookBtn.disabled = disabled;
      bookBtn.title = !hasVessel ? 'Select a docked vessel first' : (ids.length === 0 ? 'Tick at least one container' : '');
    }
  }

  ACT.exportToggleAll = function (val, el) {
    document.querySelectorAll('.exp-chk:not(:disabled)').forEach(function (c) {
      c.checked = !!(el && el.checked);
    });
    syncExportCheckState();
  };

  ACT.exportToggleOne = function () {
    syncExportCheckState();
  };

  ACT.exportSampleCargo = async function (count, btn) {
    await withButtonLock(btn, async function () {
      var res = await api.post('/api/export/sample', { count: parseInt(count, 10) || 4 }, 'Failed to generate export cargo');
      if (!res.ok) return;
      toast((res.data && res.data.message) || 'Sample export cargo generated');
      await refreshAndSync();
    });
  };

  ACT.exportOpenAddModal = function () {
    var existing = document.getElementById('export-add-modal');
    if (existing) existing.remove();
    var blocks = Selectors.getWarehouseStats().list;
    var modal = document.createElement('div');
    modal.id = 'export-add-modal';
    modal.className = 'modal-backdrop open';
    modal.innerHTML = `
      <div class="modal-card" style="max-width:420px;width:92%">
        <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <h3 style="margin:0;font-size:16px">Add Export Container</h3>
          <button type="button" class="cmd-icon-btn" id="exm-close" aria-label="Close"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">
          <label style="font-size:12px">Count <input type="number" id="exm-count" min="1" max="20" value="2" class="form-input" style="width:100%;margin-top:4px"></label>
          <label style="font-size:12px">Cargo Type
            <select id="exm-cargo" class="ticket-select" style="margin-top:4px">
              <option value="General">General</option>
              <option value="Reefer">Reefer</option>
              <option value="Machinery">Machinery</option>
              <option value="Textiles">Textiles</option>
            </select>
          </label>
          <label style="font-size:12px">Destination Port
            <select id="exm-port" class="ticket-select" style="margin-top:4px">
              <option value="Rotterdam">Rotterdam</option>
              <option value="Singapore">Singapore</option>
              <option value="Jebel Ali">Jebel Ali</option>
              <option value="Colombo">Colombo</option>
            </select>
          </label>
          <label style="font-size:12px">Storage Block
            <select id="exm-block" class="ticket-select" style="margin-top:4px">
              ${blocks.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + ' (' + b.used_units + '/' + b.capacity_units + ' units)</option>'; }).join('')}
            </select>
          </label>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
          <button type="button" class="btn btn-secondary sm" id="exm-cancel">Cancel</button>
          <button type="button" class="btn btn-primary sm" id="exm-submit">Create</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    function close() { modal.remove(); }
    document.getElementById('exm-close').onclick = close;
    document.getElementById('exm-cancel').onclick = close;
    document.getElementById('exm-submit').onclick = async function () {
      var countRaw = document.getElementById('exm-count').value;
      var count = parseInt(countRaw, 10);
      var cargo_type = document.getElementById('exm-cargo').value;
      var destination_port = (document.getElementById('exm-port').value || '').trim();
      var block_id = parseInt(document.getElementById('exm-block').value, 10);
      if (!Number.isInteger(count) || count < 1 || count > 20) {
        return toast('Count must be between 1 and 20');
      }
      if (!destination_port) return toast('Destination port is required');
      if (!Number.isInteger(block_id)) return toast('Please select a storage block');
      await withButtonLock(this, async function () {
        var res = await api.post('/api/export/containers', { count: count, cargo_type: cargo_type, destination_port: destination_port, block_id: block_id }, 'Failed to add export container');
        if (!res.ok) return;
        toast(res.data.message);
        close();
        await refreshAndSync();
      });
    };
  };

  ACT.exportBookSelected = async function (vesselName, btn) {
    if (!vesselName) return toast('Select a docked vessel first');
    var ids = Array.from(document.querySelectorAll('.exp-chk:checked')).map(function (el) { return el.value; });
    if (!ids.length) return toast('Tick at least one container');
    var ship = (D.ships || []).find(function (s) { return s.name === vesselName; });
    var cap = (ship && ship.capacity_teu) || 24;
    var alreadyBooked = (D.conts || []).filter(function (c) {
      return c.direction === 'export' && c.booked_vessel_id === vesselName && c.export_stage !== 'exported';
    }).length;
    if (alreadyBooked + ids.length > cap) {
      return toast('Exceeds vessel capacity (' + (alreadyBooked + ids.length) + ' / ' + cap + ')');
    }
    await withButtonLock(btn, async function () {
      var res = await api.post('/api/export/book', { vessel_id: vesselName, container_ids: ids }, 'Booking failed');
      if (!res.ok) return;
      window.EXPORT_SELECTED_IDS = [];
      toast(res.data.message);
      await refreshAndSync();
    });
  };

  ACT.exportStartLoad = async function (vesselName, btn) {
    if (!vesselName) return toast('Select a vessel first');
    await withButtonLock(btn, async function () {
      var res = await api.post('/api/export/load/start', { vessel_id: vesselName }, 'Failed to start loading');
      if (!res.ok) return;
      toast(res.data.message);
      await refreshAndSync();
    });
  };

  ACT.exportStepLoad = async function (vesselName, btn) {
    if (!vesselName) return toast('Select a vessel first');
    await withButtonLock(btn, async function () {
      var res = await api.post('/api/export/load/step', { vessel_id: vesselName }, 'Failed to load container');
      if (!res.ok) return;
      window.EXPORT_STEP_TEXT = res.data.stepText || '';
      toast(res.data.message);
      await refreshAndSync();
    });
  };

  ACT.exportAutoLoad = async function (vesselName, btn) {
    if (!vesselName) return toast('Select a vessel first');
    await withButtonLock(btn, async function () {
      var res = await api.post('/api/export/load/auto', { vessel_id: vesselName }, 'Auto-load failed');
      if (!res.ok) return;
      toast(res.data.message);
      await refreshAndSync();
    });
  };

  ACT.exportCancelLoad = async function (vesselName, btn) {
    if (!vesselName) return toast('Select a vessel first');
    await withButtonLock(btn, async function () {
      var res = await api.post('/api/export/cancel', { vessel_id: vesselName }, 'Cancel failed');
      if (!res.ok) return;
      window.EXPORT_STEP_TEXT = '';
      toast(res.data.message);
      await refreshAndSync();
    });
  };
})();
