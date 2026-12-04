/* Alam Library — Complete Mobile-First Single-Page Application
   Storage: localStorage prefixed 'alamlib_'
   Views: Seats (Map), Members, Fees, Settings (More)
*/
(function () {
  'use strict';

  const PREFIX = 'alamlib_';
  const DEFAULT_SEATS = 200;
  const DEFAULT_FEE = 500;

  // ---------- State ----------
  const state = {
    seats: [],
    members: [],
    payments: [],
    settings: {
      seatCount: DEFAULT_SEATS,
      defaultFee: DEFAULT_FEE,
      libraryName: 'Alam Library',
      pin: '0000',
      seedDone: false
    },
    currentView: 'seats',
    seatFilter: 'all',
    memberSearch: '',
    activePanel: null
  };

  // ---------- Storage Utilities ----------
  function sKey(k) { return PREFIX + k; }

  function safeGet(key, fallback) {
    try {
      const raw = localStorage.getItem(sKey(key));
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      showToast('Storage read error: ' + err.message, 'error');
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(sKey(key), JSON.stringify(value));
      return true;
    } catch (err) {
      showToast('Storage save error: ' + err.message, 'error');
      return false;
    }
  }

  // ---------- Toast Notification ----------
  let toastTimer = null;
  function showToast(message, type = 'info') {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = 'toast show ' + type;
    if (type === 'error') el.style.background = '#EF4444';
    else if (type === 'success') el.style.background = '#22C55E';
    else el.style.background = '#14B8A6';
    el.style.color = '#ffffff';

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.className = 'toast';
    }, 3000);
  }

  // ---------- PIN Gate ----------
  function askPin(callback, reason) {
    if (!state.settings.pin) {
      callback();
      return;
    }
    const entered = prompt('Enter Admin PIN to ' + reason + ':');
    if (entered === null) return;
    if (entered === state.settings.pin) {
      callback();
    } else {
      showToast('Wrong PIN entered!', 'error');
    }
  }

  // ---------- Data Helpers ----------
  function formatMoney(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function currentMonthString() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function isMemberDue(member) {
    if (!member || !member.active) return false;
    const curMonth = currentMonthString();
    const hasPaid = state.payments.some(p => p.memberId === member.id && p.month >= curMonth);
    return !hasPaid;
  }

  function refreshSeatStatuses() {
    state.seats.forEach(seat => {
      if (seat.disabled) {
        seat.status = 'disabled';
        return;
      }
      if (!seat.memberId) {
        seat.status = 'free';
        return;
      }
      const member = state.members.find(m => m.id === seat.memberId && m.active);
      if (!member) {
        seat.status = 'free';
        seat.memberId = null;
        return;
      }
      seat.status = isMemberDue(member) ? 'due' : 'occupied';
    });
  }

  function saveState() {
    refreshSeatStatuses();
    safeSet('seats', state.seats);
    safeSet('members', state.members);
    safeSet('payments', state.payments);
    safeSet('settings', state.settings);
  }

  // ---------- Initial Seed ----------
  function seedIfNeeded() {
    const settings = safeGet('settings', null);
    if (!settings || !settings.seedDone) {
      const count = DEFAULT_SEATS;
      const fee = DEFAULT_FEE;
      const seats = [];
      for (let i = 1; i <= count; i++) {
        seats.push({
          id: 'seat_' + i,
          number: i,
          status: 'free',
          memberId: null,
          assignedAt: null,
          fee: fee,
          disabled: false,
          disabledReason: ''
        });
      }
      const newSettings = {
        seatCount: count,
        defaultFee: fee,
        libraryName: 'Alam Library',
        pin: '0000',
        seedDone: true
      };
      state.seats = seats;
      state.members = [];
      state.payments = [];
      state.settings = newSettings;
      saveState();
    } else {
      state.seats = safeGet('seats', []);
      state.members = safeGet('members', []);
      state.payments = safeGet('payments', []);
      state.settings = settings;
      refreshSeatStatuses();
    }
  }

  // ---------- Image Compression Helper ----------
  function compressPhoto(file, callback) {
    if (!file || !file.type.startsWith('image/')) {
      callback(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        const maxDim = 300;
        let w = img.width, h = img.height;
        if (w > h) {
          if (w > maxDim) { h = Math.round((h * maxDim) / w); w = maxDim; }
        } else {
          if (h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = function () { callback(null); };
      img.src = e.target.result;
    };
    reader.onerror = function () { callback(null); };
    reader.readAsDataURL(file);
  }

  // ---------- Panel / Modal Manager ----------
  function openPanel(title, htmlContent) {
    const root = document.getElementById('panelRoot');
    root.hidden = false;
    root.innerHTML = `
      <div class="panel-container animate-pop">
        <div class="panel-header">
          <h2 class="panel-title">${title}</h2>
          <button class="close-btn" id="closePanelBtn" type="button" aria-label="Close">&times;</button>
        </div>
        <div class="panel-body">
          ${htmlContent}
        </div>
      </div>
    `;
    setTimeout(() => root.classList.add('show'), 10);
    document.getElementById('closePanelBtn').addEventListener('click', closePanel);
    root.onclick = function (e) {
      if (e.target === root) closePanel();
    };
  }

  function closePanel() {
    const root = document.getElementById('panelRoot');
    root.classList.remove('show');
    setTimeout(() => {
      root.hidden = true;
      root.innerHTML = '';
    }, 250);
  }

  // ---------- Views Rendering ----------

  // 1. Seats View
  function renderSeatsView() {
    refreshSeatStatuses();
    const total = state.seats.length;
    const occupied = state.seats.filter(s => s.status === 'occupied').length;
    const due = state.seats.filter(s => s.status === 'due').length;
    const free = state.seats.filter(s => s.status === 'free').length;

    let filteredSeats = state.seats;
    if (state.seatFilter !== 'all') {
      filteredSeats = state.seats.filter(s => s.status === state.seatFilter);
    }

    const seatsHtml = filteredSeats.map(seat => {
      const member = seat.memberId ? state.members.find(m => m.id === seat.memberId) : null;
      const label = member ? member.name : (seat.disabled ? 'Off' : 'Free');
      return `
        <button class="seat-item ${seat.status} animate-fade" data-seat-id="${seat.id}" type="button">
          <span class="seat-number">#${seat.number}</span>
          <span class="seat-sub">${label}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="animate-slide">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="val">${total}</div>
            <div class="lbl">Total Seats</div>
          </div>
          <div class="stat-card">
            <div class="val" style="color:var(--green)">${occupied}</div>
            <div class="lbl">Occupied</div>
          </div>
          <div class="stat-card">
            <div class="val" style="color:var(--yellow)">${due}</div>
            <div class="lbl">Fee Due</div>
          </div>
          <div class="stat-card">
            <div class="val" style="color:var(--muted)">${free}</div>
            <div class="lbl">Free</div>
          </div>
        </div>

        <div class="filter-bar">
          <button class="filter-chip ${state.seatFilter === 'all' ? 'active' : ''}" data-filter="all">All (${total})</button>
          <button class="filter-chip ${state.seatFilter === 'occupied' ? 'active' : ''}" data-filter="occupied">Occupied (${occupied})</button>
          <button class="filter-chip ${state.seatFilter === 'due' ? 'active' : ''}" data-filter="due">Due (${due})</button>
          <button class="filter-chip ${state.seatFilter === 'free' ? 'active' : ''}" data-filter="free">Free (${free})</button>
        </div>

        <div class="seat-grid">
          ${seatsHtml || '<div style="grid-column:1/-1; text-align:center; padding:30px; color:var(--muted)">No seats found.</div>'}
        </div>
      </div>
    `;
  }

  // 2. Members View
  function renderMembersView() {
    let list = state.members.filter(m => m.active);
    if (state.memberSearch) {
      const q = state.memberSearch.toLowerCase();
      list = list.filter(m => m.name.toLowerCase().includes(q) || m.phone.includes(q));
    }

    const membersHtml = list.map(m => {
      const seat = state.seats.find(s => s.memberId === m.id);
      const isDue = isMemberDue(m);
      const badgeClass = isDue ? 'due' : 'paid';
      const badgeText = isDue ? 'Fee Due' : 'Paid';

      return `
        <div class="member-card animate-fade" data-member-id="${m.id}">
          <div class="avatar">
            ${m.photo ? `<img src="${m.photo}" alt="${m.name}">` : m.name.charAt(0).toUpperCase()}
          </div>
          <div class="member-info">
            <div class="member-name">${m.name}</div>
            <div class="member-details">
              <span>📞 ${m.phone}</span>
              <span>🪑 Seat ${seat ? '#' + seat.number : 'None'}</span>
            </div>
          </div>
          <span class="badge ${badgeClass}">${badgeText}</span>
        </div>
      `;
    }).join('');

    return `
      <div class="animate-slide">
        <div style="display:flex; gap:10px; margin-bottom:16px;">
          <input type="search" class="input" id="memberSearchInput" placeholder="Search by name or phone..." value="${state.memberSearch}">
          <button class="btn primary" id="addMemberBtn" type="button">+ Add</button>
        </div>

        <div class="member-list">
          ${membersHtml || '<div style="text-align:center; padding:40px; color:var(--muted)">No members found. Tap + Add to register one.</div>'}
        </div>
      </div>
    `;
  }

  // 3. Fees View
  function renderFeesView() {
    const curMonth = currentMonthString();
    const dueMembers = state.members.filter(m => m.active && isMemberDue(m));
    const collectedThisMonth = state.payments
      .filter(p => p.month === curMonth)
      .reduce((sum, p) => sum + p.amount, 0);

    const dueListHtml = dueMembers.map(m => {
      const seat = state.seats.find(s => s.memberId === m.id);
      const fee = seat ? seat.fee : state.settings.defaultFee;
      return `
        <div class="member-card animate-fade">
          <div class="avatar">${m.name.charAt(0).toUpperCase()}</div>
          <div class="member-info">
            <div class="member-name">${m.name}</div>
            <div class="member-details">
              <span>Seat ${seat ? '#' + seat.number : 'None'}</span>
              <span>${formatMoney(fee)} / month</span>
            </div>
          </div>
          <button class="btn primary collect-fee-btn" data-member-id="${m.id}" data-amount="${fee}" type="button">Collect</button>
        </div>
      `;
    }).join('');

    return `
      <div class="animate-slide">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="val" style="color:var(--green)">${formatMoney(collectedThisMonth)}</div>
            <div class="lbl">Collected (${curMonth})</div>
          </div>
          <div class="stat-card">
            <div class="val" style="color:var(--yellow)">${dueMembers.length}</div>
            <div class="lbl">Pending Fees</div>
          </div>
        </div>

        <h3 style="margin: 20px 0 12px;">Overdue &amp; Pending Payments</h3>
        <div class="member-list">
          ${dueListHtml || '<div style="text-align:center; padding:30px; color:var(--muted)">All active members are clear for this month! 🎉</div>'}
        </div>
      </div>
    `;
  }

  // 4. More / Settings View
  function renderMoreView() {
    return `
      <div class="animate-slide">
        <div class="stat-card" style="margin-bottom:16px;">
          <h3 style="margin-bottom:8px;">${state.settings.libraryName} Settings</h3>
          <p style="font-size:13px; color:var(--muted);">Configure seating capacity, fees & security PIN.</p>
        </div>

        <div class="form-group">
          <label>Library Name</label>
          <input type="text" id="settingLibName" class="input" value="${state.settings.libraryName}">
        </div>

        <div class="form-group">
          <label>Total Seats</label>
          <input type="number" id="settingSeatCount" class="input" value="${state.settings.seatCount}" min="1" max="1000">
        </div>

        <div class="form-group">
          <label>Default Monthly Fee (₹)</label>
          <input type="number" id="settingDefaultFee" class="input" value="${state.settings.defaultFee}" min="0">
        </div>

        <div class="form-group">
          <label>Admin PIN (4 Digits)</label>
          <input type="password" id="settingPin" class="input" maxlength="6" value="${state.settings.pin || ''}" placeholder="e.g. 0000">
          <div class="hint">PIN required for deleting members or modifying seat counts.</div>
        </div>

        <button class="btn primary block" id="saveSettingsBtn" type="button">Save Settings</button>
      </div>
    `;
  }

  // ---------- Action Handlers ----------
  function attachViewEvents() {
    const main = document.getElementById('app');

    // Filter Chips
    main.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        state.seatFilter = chip.dataset.filter;
        renderApp();
      });
    });

    // Seat Clicks
    main.querySelectorAll('.seat-item').forEach(seatEl => {
      seatEl.addEventListener('click', () => {
        const id = seatEl.dataset.seatId;
        const seat = state.seats.find(s => s.id === id);
        if (seat) openSeatModal(seat);
      });
    });

    // Member Search Input
    const searchInput = main.querySelector('#memberSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.memberSearch = e.target.value;
        renderMembersViewOnly();
      });
    }

    // Add Member Button
    const addMemberBtn = main.querySelector('#addMemberBtn');
    if (addMemberBtn) {
      addMemberBtn.addEventListener('click', () => openAddMemberModal());
    }

    // Member Card Clicks
    main.querySelectorAll('.member-card[data-member-id]').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('collect-fee-btn')) return;
        const id = card.dataset.memberId;
        const member = state.members.find(m => m.id === id);
        if (member) openMemberDetailModal(member);
      });
    });

    // Quick Collect Fee Buttons
    main.querySelectorAll('.collect-fee-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const memberId = btn.dataset.memberId;
        const amount = Number(btn.dataset.amount);
        recordPayment(memberId, amount);
      });
    });

    // Save Settings Button
    const saveSettingsBtn = main.querySelector('#saveSettingsBtn');
    if (saveSettingsBtn) {
      saveSettingsBtn.addEventListener('click', () => {
        const name = document.getElementById('settingLibName').value.trim();
        const count = parseInt(document.getElementById('settingSeatCount').value, 10);
        const fee = parseInt(document.getElementById('settingDefaultFee').value, 10);
        const pin = document.getElementById('settingPin').value.trim();

        if (!name || isNaN(count) || count < 1 || isNaN(fee)) {
          showToast('Please enter valid library settings.', 'error');
          return;
        }

        // Adjust seat count if changed
        if (count !== state.seats.length) {
          askPin(() => {
            if (count > state.seats.length) {
              for (let i = state.seats.length + 1; i <= count; i++) {
                state.seats.push({
                  id: 'seat_' + i,
                  number: i,
                  status: 'free',
                  memberId: null,
                  assignedAt: null,
                  fee: fee,
                  disabled: false,
                  disabledReason: ''
                });
              }
            } else {
              state.seats = state.seats.slice(0, count);
            }
            state.settings.libraryName = name;
            state.settings.seatCount = count;
            state.settings.defaultFee = fee;
            state.settings.pin = pin;
            saveState();
            document.getElementById('brandName').textContent = name;
            showToast('Settings saved successfully!', 'success');
            renderApp();
          }, 'modify seat capacity');
        } else {
          state.settings.libraryName = name;
          state.settings.defaultFee = fee;
          state.settings.pin = pin;
          saveState();
          document.getElementById('brandName').textContent = name;
          showToast('Settings saved!', 'success');
        }
      });
    }
  }

  function renderMembersViewOnly() {
    const main = document.getElementById('app');
    if (state.currentView === 'members') {
      main.innerHTML = renderMembersView();
      attachViewEvents();
    }
  }

  // ---------- Modals / Action Panels ----------

  // 1. Seat Action Modal
  function openSeatModal(seat) {
    const member = seat.memberId ? state.members.find(m => m.id === seat.memberId) : null;
    const availableMembers = state.members.filter(m => m.active && !state.seats.some(s => s.memberId === m.id));

    let bodyHtml = `
      <div style="margin-bottom:16px;">
        <span class="badge ${seat.status}">${seat.status.toUpperCase()}</span>
        <span style="font-size:14px; color:var(--muted); margin-left:8px;">Monthly Fee: ${formatMoney(seat.fee)}</span>
      </div>
    `;

    if (member) {
      bodyHtml += `
        <div class="member-card" style="margin-bottom:16px;">
          <div class="avatar">${member.name.charAt(0).toUpperCase()}</div>
          <div class="member-info">
            <div class="member-name">${member.name}</div>
            <div class="member-details"><span>📞 ${member.phone}</span></div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn danger" id="vacateSeatBtn" type="button">Vacate Seat</button>
        </div>
      `;
    } else if (seat.disabled) {
      bodyHtml += `
        <p style="color:var(--muted); margin-bottom:16px;">Seat is currently disabled. ${seat.disabledReason ? '(' + seat.disabledReason + ')' : ''}</p>
        <button class="btn primary block" id="enableSeatBtn" type="button">Enable Seat</button>
      `;
    } else {
      const selectOptions = availableMembers.map(m => `<option value="${m.id}">${m.name} (${m.phone})</option>`).join('');
      bodyHtml += `
        <div class="form-group">
          <label>Assign to Existing Member</label>
          <select class="input" id="assignMemberSelect">
            <option value="">-- Select Member --</option>
            ${selectOptions}
          </select>
        </div>
        <div class="btn-row">
          <button class="btn primary" id="assignSeatBtn" type="button">Assign Seat</button>
          <button class="btn ghost" id="disableSeatBtn" type="button">Disable Seat</button>
        </div>
      `;
    }

    openPanel(`Seat #${seat.number}`, bodyHtml);

    // Modal Events
    setTimeout(() => {
      const vacateBtn = document.getElementById('vacateSeatBtn');
      if (vacateBtn) {
        vacateBtn.onclick = () => {
          seat.memberId = null;
          seat.assignedAt = null;
          saveState();
          closePanel();
          showToast(`Seat #${seat.number} vacated`, 'info');
          renderApp();
        };
      }

      const assignBtn = document.getElementById('assignSeatBtn');
      if (assignBtn) {
        assignBtn.onclick = () => {
          const mId = document.getElementById('assignMemberSelect').value;
          if (!mId) {
            showToast('Please select a member first.', 'error');
            return;
          }
          seat.memberId = mId;
          seat.assignedAt = new Date().toISOString();
          saveState();
          closePanel();
          showToast(`Seat #${seat.number} assigned!`, 'success');
          renderApp();
        };
      }

      const disableBtn = document.getElementById('disableSeatBtn');
      if (disableBtn) {
        disableBtn.onclick = () => {
          seat.disabled = true;
          saveState();
          closePanel();
          showToast(`Seat #${seat.number} disabled`, 'info');
          renderApp();
        };
      }

      const enableBtn = document.getElementById('enableSeatBtn');
      if (enableBtn) {
        enableBtn.onclick = () => {
          seat.disabled = false;
          saveState();
          closePanel();
          showToast(`Seat #${seat.number} enabled`, 'success');
          renderApp();
        };
      }
    }, 50);
  }

  // 2. Add Member Modal
  function openAddMemberModal() {
    const availableSeats = state.seats.filter(s => s.status === 'free');
    const seatOptions = availableSeats.map(s => `<option value="${s.id}">Seat #${s.number}</option>`).join('');

    const html = `
      <div class="form-group">
        <label>Full Name *</label>
        <input type="text" class="input" id="newMemberName" placeholder="e.g. Rahul Kumar">
      </div>
      <div class="form-group">
        <label>Phone Number *</label>
        <input type="tel" class="input" id="newMemberPhone" placeholder="10-digit mobile number">
      </div>
      <div class="form-group">
        <label>Assign Seat (Optional)</label>
        <select class="input" id="newMemberSeat">
          <option value="">-- No Seat Selected --</option>
          ${seatOptions}
        </select>
      </div>
      <div class="form-group">
        <label>Photo (Optional)</label>
        <input type="file" class="input" id="newMemberPhoto" accept="image/*">
      </div>
      <button class="btn primary block" id="submitAddMember" type="button">Register Member</button>
    `;

    openPanel('Add New Member', html);

    setTimeout(() => {
      document.getElementById('submitAddMember').onclick = () => {
        const name = document.getElementById('newMemberName').value.trim();
        const phone = document.getElementById('newMemberPhone').value.trim();
        const seatId = document.getElementById('newMemberSeat').value;
        const photoFile = document.getElementById('newMemberPhoto').files[0];

        if (!name || !phone) {
          showToast('Name and phone number are required.', 'error');
          return;
        }

        const createMember = (photoData) => {
          const mId = 'mem_' + Date.now();
          const newMem = {
            id: mId,
            name: name,
            phone: phone,
            photo: photoData || null,
            joinedAt: new Date().toISOString(),
            active: true
          };
          state.members.push(newMem);

          if (seatId) {
            const seat = state.seats.find(s => s.id === seatId);
            if (seat) {
              seat.memberId = mId;
              seat.assignedAt = new Date().toISOString();
            }
          }

          saveState();
          closePanel();
          showToast(`Member ${name} registered successfully!`, 'success');
          renderApp();
        };

        if (photoFile) {
          compressPhoto(photoFile, (compressed) => createMember(compressed));
        } else {
          createMember(null);
        }
      };
    }, 50);
  }

  // 3. Member Detail Modal
  function openMemberDetailModal(member) {
    const seat = state.seats.find(s => s.memberId === member.id);
    const memberPayments = state.payments.filter(p => p.memberId === member.id);

    const historyHtml = memberPayments.length ? memberPayments.map(p => `
      <div style="display:flex; justify-content:space-between; font-size:13px; padding:6px 0; border-bottom:1px solid var(--border);">
        <span>Month: ${p.month}</span>
        <span style="color:var(--green); font-weight:600;">${formatMoney(p.amount)}</span>
      </div>
    `).join('') : '<div style="font-size:13px; color:var(--muted)">No payment records yet.</div>';

    const html = `
      <div style="text-align:center; margin-bottom:16px;">
        <div class="avatar" style="width:64px; height:64px; margin:0 auto 8px; font-size:24px;">
          ${member.photo ? `<img src="${member.photo}">` : member.name.charAt(0).toUpperCase()}
        </div>
        <h3>${member.name}</h3>
        <p style="color:var(--muted); font-size:14px;">📞 ${member.phone}</p>
        <p style="font-size:13px; margin-top:4px;">Assigned Seat: <strong>${seat ? '#' + seat.number : 'None'}</strong></p>
      </div>

      <h4 style="margin-bottom:8px;">Payment History</h4>
      <div style="max-height:120px; overflow-y:auto; margin-bottom:16px; background:var(--bg); padding:10px; border-radius:var(--radius-md);">
        ${historyHtml}
      </div>

      <div class="btn-row">
        <button class="btn primary" id="memberPayBtn" type="button">Collect Fee</button>
        <button class="btn danger" id="memberDeleteBtn" type="button">Remove</button>
      </div>
    `;

    openPanel('Member Profile', html);

    setTimeout(() => {
      const payBtn = document.getElementById('memberPayBtn');
      if (payBtn) {
        payBtn.onclick = () => {
          const fee = seat ? seat.fee : state.settings.defaultFee;
          recordPayment(member.id, fee);
          closePanel();
        };
      }

      const delBtn = document.getElementById('memberDeleteBtn');
      if (delBtn) {
        delBtn.onclick = () => {
          askPin(() => {
            member.active = false;
            if (seat) seat.memberId = null;
            saveState();
            closePanel();
            showToast(`${member.name} removed.`, 'info');
            renderApp();
          }, 'remove member');
        };
      }
    }, 50);
  }

  // 4. Record Payment Helper
  function recordPayment(memberId, amount) {
    const curMonth = currentMonthString();
    const existing = state.payments.find(p => p.memberId === memberId && p.month === curMonth);
    if (existing) {
      showToast('Fee already paid for this month!', 'info');
      return;
    }
    state.payments.push({
      id: 'pay_' + Date.now(),
      memberId: memberId,
      amount: amount,
      month: curMonth,
      paidAt: new Date().toISOString()
    });
    saveState();
    showToast(`Payment of ${formatMoney(amount)} recorded!`, 'success');
    renderApp();
  }

  // ---------- Render Main View ----------
  function renderApp() {
    const main = document.getElementById('app');
    if (!main) return;

    // Update bottom nav state
    document.querySelectorAll('.nav-btn').forEach(btn => {
      if (btn.dataset.tab === state.currentView) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (state.currentView === 'seats') {
      main.innerHTML = renderSeatsView();
    } else if (state.currentView === 'members') {
      main.innerHTML = renderMembersView();
    } else if (state.currentView === 'fees') {
      main.innerHTML = renderFeesView();
    } else if (state.currentView === 'more') {
      main.innerHTML = renderMoreView();
    }

    attachViewEvents();
  }

  // ---------- Initialization ----------
  function init() {
    seedIfNeeded();

    const libName = state.settings.libraryName || 'Alam Library';
    const brandNameEl = document.getElementById('brandName');
    if (brandNameEl) brandNameEl.textContent = libName;

    // Bottom Navigation Handlers
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.currentView = btn.dataset.tab;
        renderApp();
      });
    });

    renderApp();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
