// app.js – Alam Library Admin SPA (mobile-first, dark theme, localStorage)

const CONFIG = {
  rows: 5,
  seatsPerRow: 8,
  seatKey: "alamLibrarySeats",
  memberKey: "alamLibraryMembers",
  pinKey: "alamLibraryAdminPin",
  defaultPin: "1234"
};

function get(key, def) {
  const raw = localStorage.getItem(key);
  return raw === null ? def : JSON.parse(raw);
}

function set(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

function initData() {
  if (!get(CONFIG.seatKey)) {
    const seats = [];
    let id = 1;
    for (let r = 0; r < CONFIG.rows; r++) {
      for (let s = 0; s < CONFIG.seatsPerRow; s++) {
        seats.push({ id: id++, memberId: null });
      }
    }
    set(CONFIG.seatKey, seats);
  }
  if (!get(CONFIG.memberKey)) set(CONFIG.memberKey, []);
  if (!get(CONFIG.pinKey)) set(CONFIG.pinKey, CONFIG.defaultPin);
}

function getSeats() {
  return get(CONFIG.seatKey, []);
}

function getMembers() {
  return get(CONFIG.memberKey, []);
}

function saveSeats(seats) {
  set(CONFIG.seatKey, seats);
}

function saveMembers(members) {
  set(CONFIG.memberKey, members);
}

function unlockAdmin() {
  const input = document.getElementById("adminPinInput");
  const pin = input ? input.value : "";
  const error = document.getElementById("pinError");

  if (pin === get(CONFIG.pinKey)) {
    document.getElementById("login-gate").classList.add("hidden");
    document.getElementById("admin-app").classList.remove("hidden");
    if (input) input.value = "";
    if (error) error.classList.add("hidden");
    renderAll();
  } else {
    if (error) error.classList.remove("hidden");
    if (input) input.value = "";
  }
}

function logoutAdmin() {
  document.getElementById("login-gate").classList.remove("hidden");
  document.getElementById("admin-app").classList.add("hidden");
}

function seatById(seats, id) {
  return seats.find(s => s.id === id);
}

function memberById(members, id) {
  return members.find(m => m.id === id);
}

function pendingTotal(members) {
  return members.reduce((sum, m) => sum + Math.max(0, (m.fee || 0) - (m.paid || 0)), 0);
}

function renderAll() {
  renderStats();
  renderSeats();
  renderMembers();
  renderFees();
}

function renderStats() {
  const seats = getSeats();
  const members = getMembers();
  const assigned = seats.filter(s => s.memberId).length;

  document.getElementById("stat-total").textContent = seats.length;
  document.getElementById("stat-available").textContent = seats.length - assigned;
  document.getElementById("stat-assigned").textContent = assigned;
  document.getElementById("stat-members").textContent = members.length;
  document.getElementById("stat-pending").textContent = "₹" + pendingTotal(members);
}

function renderSeats() {
  const container = document.getElementById("seat-grid");
  if (!container) return;
  const seats = getSeats();
  const members = getMembers();
  container.innerHTML = "";

  seats.forEach(seat => {
    const btn = document.createElement("button");
    btn.className = "seat-btn";
    btn.dataset.id = seat.id;

    const member = seat.memberId ? memberById(members, seat.memberId) : null;
    btn.title = member ? `Assigned to ${member.name}` : "Available";

    if (member) {
      btn.classList.add("booked");
      btn.textContent = `#${seat.id}`;
    } else {
      btn.classList.add("available");
      btn.textContent = `🪑 #${seat.id}`;
    }

    btn.addEventListener("click", () => openSeatDetail(seat.id));
    container.appendChild(btn);
  });
}

let selectedSeatId = null;

function openSeatDetail(id) {
  selectedSeatId = id;
  const seats = getSeats();
  const members = getMembers();
  const seat = seatById(seats, id);
  const member = seat.memberId ? memberById(members, seat.memberId) : null;

  const detail = document.getElementById("seat-detail");
  const title = document.getElementById("seat-detail-title");
  const info = document.getElementById("seat-detail-member");
  const actions = document.getElementById("seat-detail-actions");

  title.textContent = `Seat #${seat.id}`;
  info.textContent = member ? `Assigned to ${member.name}` : "Unassigned";
  actions.innerHTML = "";

  if (!member) {
    const unassigned = members.filter(m => !m.seatId);
    if (unassigned.length === 0) {
      actions.innerHTML = '<p style="color:var(--text-muted);font-size:14px;margin:0">No unassigned members.</p>';
    } else {
      const label = document.createElement("label");
      label.textContent = "Assign to member:";
      label.style.display = "block";
      label.style.fontSize = "13px";
      label.style.color = "var(--text-muted)";
      label.style.marginBottom = "6px";
      actions.appendChild(label);

      const sel = document.createElement("select");
      sel.id = "assign-member-select";
      sel.style.width = "100%";
      sel.style.padding = "10px";
      sel.style.borderRadius = "8px";
      sel.style.border = "1px solid var(--border)";
      sel.style.background = "var(--bg)";
      sel.style.color = "var(--text)";
      sel.style.fontSize = "16px";
      unassigned.forEach(m => {
        const o = document.createElement("option");
        o.value = m.id;
        o.textContent = m.name;
        sel.appendChild(o);
      });
      actions.appendChild(sel);

      const btnAssign = document.createElement("button");
      btnAssign.className = "primary-btn";
      btnAssign.textContent = "Assign";
      btnAssign.style.marginTop = "10px";
      btnAssign.addEventListener("click", () => {
        assignSeat(id, Number(sel.value));
      });
      actions.appendChild(btnAssign);
    }
  } else {
    const btnFree = document.createElement("button");
    btnFree.className = "danger-btn";
    btnFree.textContent = "Free Seat";
    btnFree.addEventListener("click", () => freeSeat(id));
    actions.appendChild(btnFree);
  }

  detail.classList.remove("hidden");
}

function closeSeatDetail() {
  document.getElementById("seat-detail").classList.add("hidden");
  selectedSeatId = null;
}

function assignSeat(seatId, memberId) {
  const seats = getSeats();
  const members = getMembers();
  const seat = seatById(seats, seatId);
  const member = memberById(members, memberId);
  if (!seat || !member) return;

  // Free previous seat if member already has one
  if (member.seatId) {
    const oldSeat = seatById(seats, member.seatId);
    if (oldSeat) oldSeat.memberId = null;
  }

  seat.memberId = memberId;
  member.seatId = seatId;

  saveSeats(seats);
  saveMembers(members);
  renderAll();
  closeSeatDetail();
}

function freeSeat(seatId) {
  const seats = getSeats();
  const members = getMembers();
  const seat = seatById(seats, seatId);
  if (!seat) return;

  if (seat.memberId) {
    const member = memberById(members, seat.memberId);
    if (member) member.seatId = null;
    seat.memberId = null;
  }

  saveSeats(seats);
  saveMembers(members);
  renderAll();
  closeSeatDetail();
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function renderMembers() {
  const list = document.getElementById("members-list");
  if (!list) return;
  const members = getMembers();
  const seats = getSeats();
  list.innerHTML = "";

  members.forEach(m => {
    const seat = m.seatId ? seatById(seats, m.seatId) : null;
    const due = Math.max(0, (m.fee || 0) - (m.paid || 0));
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(m.name)}</td>
      <td>${escapeHtml(m.phone || "-")}</td>
      <td>${seat ? `#${seat.id}` : "-"}</td>
      <td>₹${m.fee || 0}</td>
      <td>₹${m.paid || 0}</td>
      <td><span class="badge ${due > 0 ? "badge-due" : "badge-paid"}">${due > 0 ? "Due" : "Paid"}</span></td>
      <td>
        <button class="danger-btn" data-id="${m.id}">Delete</button>
      </td>
    `;
    list.appendChild(tr);

    const btn = tr.querySelector("button");
    btn.addEventListener("click", () => {
      if (confirm(`Delete member ${m.name}?`)) {
        deleteMember(m.id);
      }
    });
  });
}

function openAddMember() {
  document.getElementById("add-member-card").classList.remove("hidden");
}

function closeAddMember() {
  document.getElementById("add-member-card").classList.add("hidden");
  document.getElementById("m-name").value = "";
  document.getElementById("m-phone").value = "";
  document.getElementById("m-fee").value = "";
}

function saveMember() {
  const name = document.getElementById("m-name").value.trim();
  const phone = document.getElementById("m-phone").value.trim();
  const fee = parseFloat(document.getElementById("m-fee").value || 0);

  if (!name) {
    alert("Name required");
    return;
  }

  const members = getMembers();
  const id = members.length ? Math.max(...members.map(m => m.id)) + 1 : 1;
  members.push({
    id,
    name,
    phone,
    fee: isNaN(fee) ? 0 : fee,
    paid: 0,
    seatId: null
  });

  saveMembers(members);
  renderAll();
  closeAddMember();
}

function deleteMember(id) {
  const members = getMembers();
  const seats = getSeats();
  const member = memberById(members, id);

  if (member && member.seatId) {
    const seat = seatById(seats, member.seatId);
    if (seat) seat.memberId = null;
  }

  saveMembers(members.filter(m => m.id !== id));
  saveSeats(seats);
  renderAll();
}

function renderFees() {
  const list = document.getElementById("fees-list");
  if (!list) return;
  const members = getMembers();
  list.innerHTML = "";

  members.forEach(m => {
    const due = Math.max(0, (m.fee || 0) - (m.paid || 0));
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(m.name)}</td>
      <td>₹${m.fee || 0}</td>
      <td>₹${m.paid || 0}</td>
      <td>₹${due}</td>
      <td>
        <button class="primary-btn" style="padding:6px 10px;font-size:13px" data-id="${m.id}">${due > 0 ? "Mark Paid" : "Mark Unpaid"}</button>
      </td>
    `;
    list.appendChild(tr);

    const btn = tr.querySelector("button");
    btn.addEventListener("click", () => toggleFee(m.id));
  });
}

function toggleFee(id) {
  const members = getMembers();
  const m = memberById(members, id);
  if (!m) return;

  const due = Math.max(0, (m.fee || 0) - (m.paid || 0));
  if (due > 0) {
    m.paid = m.fee;
  } else {
    m.paid = 0;
  }

  saveMembers(members);
  renderAll();
}

function showTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-panel").forEach(p => {
    p.classList.toggle("hidden", p.id !== "tab-" + tabId);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initData();

  const unlockBtn = document.getElementById("admin-unlock-btn");
  if (unlockBtn) unlockBtn.addEventListener("click", unlockAdmin);

  const logoutBtn = document.getElementById("admin-logout-btn");
  if (logoutBtn) logoutBtn.addEventListener("click", logoutAdmin);

  const closeSeat = document.getElementById("btn-close-seat");
  if (closeSeat) closeSeat.addEventListener("click", closeSeatDetail);

  document.querySelectorAll(".nav-tabs .tab-btn").forEach(btn => {
    btn.addEventListener("click", () => showTab(btn.dataset.tab));
  });

  const qaMember = document.getElementById("qa-add-member");
  if (qaMember) qaMember.addEventListener("click", () => {
    showTab("members");
    openAddMember();
  });

  const qaSeats = document.getElementById("qa-view-seats");
  if (qaSeats) qaSeats.addEventListener("click", () => showTab("seats"));

  const openAdd = document.getElementById("open-add-member");
  if (openAdd) openAdd.addEventListener("click", openAddMember);

  const cancelAdd = document.getElementById("cancel-add-member");
  if (cancelAdd) cancelAdd.addEventListener("click", closeAddMember);

  const saveMemberBtn = document.getElementById("save-member");
  if (saveMemberBtn) saveMemberBtn.addEventListener("click", saveMember);
});
