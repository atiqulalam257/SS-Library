// Alam Library admin app. Data is stored locally in this browser (localStorage).
const CONFIG = { seatKey: "alamLibrarySeats", memberKey: "alamLibraryMembers", pinKey: "alamLibraryAdminPin", capacityKey: "alamLibrarySeatCapacity", paymentKey: "alamLibraryPayments", defaultPin: "1234", defaultCapacity: 500, defaultFee: 500 };
const byId = id => document.getElementById(id);
function get(key, fallback) { try { const raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); } catch { return fallback; } }
function set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function getSeats() { return get(CONFIG.seatKey, []); }
function getMembers() { return get(CONFIG.memberKey, []); }
function getPayments() { return get(CONFIG.paymentKey, []); }
function saveSeats(value) { set(CONFIG.seatKey, value); }
function saveMembers(value) { set(CONFIG.memberKey, value); }
function savePayments(value) { set(CONFIG.paymentKey, value); }
function monthKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; }
function addMonths(date, amount) { const result = new Date(date); const day = result.getDate(); result.setDate(1); result.setMonth(result.getMonth() + amount); result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate())); return result; }
function monthLabel(key) { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" }); }
function initData() {
  const capacity = Number(get(CONFIG.capacityKey, CONFIG.defaultCapacity)) || CONFIG.defaultCapacity;
  let seats = get(CONFIG.seatKey, null);
  if (!Array.isArray(seats)) seats = [];
  const maxExistingId = seats.reduce((max, seat) => Math.max(max, Number(seat.id) || 0), 0);
  const target = Math.max(capacity, maxExistingId);
  const known = new Set(seats.map(seat => Number(seat.id)));
  for (let id = 1; id <= target; id++) if (!known.has(id)) seats.push({ id, memberId: null });
  seats.sort((a, b) => a.id - b.id);
  set(CONFIG.capacityKey, target); saveSeats(seats);
  let members = get(CONFIG.memberKey, []);
  if (!Array.isArray(members)) members = [];
  members.forEach(member => {
    if (!Number.isFinite(Number(member.monthlyFee))) member.monthlyFee = Number(member.fee) || CONFIG.defaultFee;
    if (!Array.isArray(member.paidMonths)) member.paidMonths = [];
    if (!member.billingStart) member.billingStart = monthKey();
    if (member.seatId === undefined) member.seatId = null;
  });
  saveMembers(members);
  if (!Array.isArray(get(CONFIG.paymentKey, null))) savePayments([]);
  if (!get(CONFIG.pinKey, null)) set(CONFIG.pinKey, CONFIG.defaultPin);
}
function seatById(seats, id) { return seats.find(seat => Number(seat.id) === Number(id)); }
function memberById(members, id) { return members.find(member => Number(member.id) === Number(id)); }
function pendingTotal(members) { return members.reduce((sum, member) => sum + memberDue(member).amount, 0); }
function allMonthsSince(start, end = monthKey()) {
  const [sy, sm] = (start || end).split("-").map(Number); const [ey, em] = end.split("-").map(Number); const months = [];
  let year = sy, month = sm;
  while ((year < ey || (year === ey && month <= em)) && months.length < 240) { months.push(`${year}-${String(month).padStart(2, "0")}`); month++; if (month > 12) { month = 1; year++; } }
  return months;
}
function memberDue(member) {
  const paid = new Set(member.paidMonths || []); const dueMonths = allMonthsSince(member.billingStart || monthKey()).filter(month => !paid.has(month));
  return { dueMonths, amount: dueMonths.length * (Number(member.monthlyFee) || 0) };
}
function memberExpiry(member) {
  const paid = new Set(member.paidMonths || []); const start = member.billingStart || monthKey(); let last = null;
  for (const month of allMonthsSince(start, "9999-12")) { if (!paid.has(month)) break; last = month; if (last === "9999-12") break; }
  if (!last) return null;
  const [year, month] = last.split("-").map(Number);
  return new Date(year, month, 0, 23, 59, 59, 999);
}
function expiryStatus(member) {
  const expires = memberExpiry(member); if (!expires) return { text: "Not paid", alert: true, date: null };
  const days = Math.ceil((expires.getTime() - Date.now()) / 86400000);
  return { text: days < 0 ? `Expired ${expires.toLocaleDateString()}` : `Until ${expires.toLocaleDateString()}`, alert: days <= 7, date: expires };
}
function escapeHtml(text) { const node = document.createElement("span"); node.textContent = String(text ?? ""); return node.innerHTML; }
function unlockAdmin() {
  const input = byId("adminPinInput");
  if (input.value === get(CONFIG.pinKey, CONFIG.defaultPin)) { byId("login-gate").classList.add("hidden"); byId("admin-app").classList.remove("hidden"); input.value = ""; byId("pinError").classList.add("hidden"); renderAll(); }
  else { byId("pinError").classList.remove("hidden"); input.value = ""; }
}
function logoutAdmin() { byId("login-gate").classList.remove("hidden"); byId("admin-app").classList.add("hidden"); }
function renderAll() { renderStats(); renderSeats(); renderMembers(); renderFees(); renderSeatOptions(); }
function renderStats() {
  const seats = getSeats(), members = getMembers(), assigned = seats.filter(seat => seat.memberId && memberById(members, seat.memberId)).length;
  byId("stat-total").textContent = seats.length; byId("stat-available").textContent = seats.length - assigned; byId("stat-assigned").textContent = assigned; byId("stat-members").textContent = members.length; byId("stat-pending").textContent = `₹${pendingTotal(members).toLocaleString("en-IN")}`;
  byId("seat-capacity").value = seats.length;
}
function renderSeats() {
  const container = byId("seat-grid"); if (!container) return;
  const seats = getSeats(), members = getMembers(); const fragment = document.createDocumentFragment(); container.replaceChildren();
  seats.forEach(seat => {
    const member = seat.memberId ? memberById(members, seat.memberId) : null; const button = document.createElement("button");
    button.className = `seat-btn ${member ? "booked" : "available"}`; button.dataset.id = seat.id; button.title = member ? `Assigned to ${member.name}` : "Available"; button.textContent = `#${seat.id}`;
    button.addEventListener("click", () => openSeatDetail(seat.id)); fragment.appendChild(button);
  }); container.appendChild(fragment);
}
let selectedSeatId = null;
function openSeatDetail(id) {
  selectedSeatId = id; const seats = getSeats(), members = getMembers(), seat = seatById(seats, id), member = seat?.memberId ? memberById(members, seat.memberId) : null;
  const detail = byId("seat-detail"), actions = byId("seat-detail-actions"); byId("seat-detail-title").textContent = `Seat #${id}`; byId("seat-detail-member").textContent = member ? `Assigned to ${member.name}` : "Unassigned"; actions.replaceChildren();
  if (!member) {
    const unassigned = members.filter(item => !item.seatId);
    if (!unassigned.length) actions.append(document.createTextNode("No unassigned members. Add a member or free a seat first."));
    else { const select = document.createElement("select"); select.setAttribute("aria-label", "Assign seat to member"); unassigned.forEach(item => select.add(new Option(item.name, item.id))); const button = makeButton("Assign seat", "primary-btn", () => assignSeat(id, Number(select.value))); actions.append(select, button); }
  } else {
    const release = makeButton("Free seat", "danger-btn", () => freeSeat(id)); actions.appendChild(release);
    const otherMembers = members.filter(item => item.id !== member.id && item.seatId);
    if (otherMembers.length) { const select = document.createElement("select"); select.setAttribute("aria-label", "Choose member to exchange seats with"); otherMembers.forEach(item => select.add(new Option(`${item.name} (seat #${item.seatId})`, item.id))); const swap = makeButton("Exchange seats", "primary-btn", () => exchangeSeats(member.id, Number(select.value))); actions.append(select, swap); }
  }
  detail.classList.remove("hidden");
}
function makeButton(label, className, handler) { const button = document.createElement("button"); button.type = "button"; button.className = className; button.textContent = label; button.addEventListener("click", handler); return button; }
function closeSeatDetail() { byId("seat-detail").classList.add("hidden"); selectedSeatId = null; }
function assignSeat(seatId, memberId) {
  const seats = getSeats(), members = getMembers(), seat = seatById(seats, seatId), member = memberById(members, memberId); if (!seat || !member) return;
  if (seat.memberId && Number(seat.memberId) !== Number(memberId)) { alert("This seat is already assigned. Exchange seats instead."); return; }
  if (member.seatId) { const old = seatById(seats, member.seatId); if (old) old.memberId = null; }
  seat.memberId = member.id; member.seatId = seat.id; saveSeats(seats); saveMembers(members); renderAll(); closeSeatDetail();
}
function freeSeat(seatId) {
  const seats = getSeats(), members = getMembers(), seat = seatById(seats, seatId); if (!seat) return;
  const member = memberById(members, seat.memberId); if (member) member.seatId = null; seat.memberId = null; saveSeats(seats); saveMembers(members); renderAll(); closeSeatDetail();
}
function exchangeSeats(firstId, secondId) {
  const members = getMembers(), seats = getSeats(), first = memberById(members, firstId), second = memberById(members, secondId); if (!first?.seatId || !second?.seatId) return;
  const firstSeatId = first.seatId; first.seatId = second.seatId; second.seatId = firstSeatId;
  const firstSeat = seatById(seats, first.seatId), secondSeat = seatById(seats, second.seatId); if (firstSeat) firstSeat.memberId = first.id; if (secondSeat) secondSeat.memberId = second.id;
  saveMembers(members); saveSeats(seats); renderAll(); closeSeatDetail();
}
function renderSeatOptions(selected = "") {
  const select = byId("m-seat"); if (!select) return; const seats = getSeats(), members = getMembers(); select.replaceChildren(new Option("Add without a seat", ""));
  seats.filter(seat => !seat.memberId || Number(seat.memberId) === Number(byId("m-id").value)).forEach(seat => select.add(new Option(`Seat #${seat.id}${Number(seat.memberId) ? " (current)" : ""}`, seat.id)));
  select.value = String(selected || "");
}
function renderMembers() {
  const list = byId("members-list"); if (!list) return; list.replaceChildren(); const members = getMembers(), seats = getSeats();
  members.forEach(member => {
    const seat = member.seatId ? seatById(seats, member.seatId) : null, due = memberDue(member), expiry = expiryStatus(member), tr = document.createElement("tr");
    tr.innerHTML = `<td>${escapeHtml(member.name)}</td><td>${escapeHtml(member.phone || "-")}</td><td>${seat ? `#${seat.id}` : "-"}</td><td>₹${Number(member.monthlyFee || 0).toLocaleString("en-IN")}</td><td>₹${due.amount.toLocaleString("en-IN")}</td><td class="${expiry.alert ? "expiry-alert" : ""}">${expiry.alert ? "🔴 " : ""}${escapeHtml(expiry.text)}</td><td class="action-cell"><button class="small-btn edit-member" type="button">Edit</button><button class="danger-btn remove-member" type="button">Remove</button></td>`;
    tr.querySelector(".edit-member").addEventListener("click", () => editMember(member.id)); tr.querySelector(".remove-member").addEventListener("click", () => { if (confirm(`Remove member ${member.name}? Their seat will be freed.`)) deleteMember(member.id); }); list.appendChild(tr);
  });
}
function openAddMember() {
  byId("add-member-card").classList.remove("hidden"); byId("member-form-title").textContent = "New Member"; byId("m-id").value = ""; byId("m-name").value = ""; byId("m-phone").value = ""; byId("m-fee").value = CONFIG.defaultFee; renderSeatOptions();
  byId("m-name").focus();
}
function editMember(id) {
  const member = memberById(getMembers(), id); if (!member) return; showTab("members"); byId("add-member-card").classList.remove("hidden"); byId("member-form-title").textContent = `Edit ${member.name}`; byId("m-id").value = member.id; byId("m-name").value = member.name; byId("m-phone").value = member.phone || ""; byId("m-fee").value = Number(member.monthlyFee || 0); renderSeatOptions(member.seatId || ""); byId("m-name").focus();
}
function closeAddMember() { byId("add-member-card").classList.add("hidden"); byId("add-member-card").reset(); byId("m-id").value = ""; byId("m-fee").value = CONFIG.defaultFee; }
function saveMember(event) {
  event.preventDefault(); const name = byId("m-name").value.trim(), phone = byId("m-phone").value.trim(), fee = Number(byId("m-fee").value), chosenSeat = byId("m-seat").value, editId = Number(byId("m-id").value);
  if (!name || !Number.isFinite(fee) || fee < 0) { alert("Enter a valid name and monthly fee."); return; }
  const members = getMembers(), seats = getSeats();
  if (editId) {
    const member = memberById(members, editId); if (!member) return; member.name = name; member.phone = phone; member.monthlyFee = fee; member.fee = fee;
    if (chosenSeat && Number(chosenSeat) !== Number(member.seatId)) { const target = seatById(seats, chosenSeat); if (!target || target.memberId) { alert("That seat is no longer available."); return; } if (member.seatId) { const oldSeat = seatById(seats, member.seatId); if (oldSeat) oldSeat.memberId = null; } member.seatId = Number(chosenSeat); target.memberId = member.id; }
  } else {
    const id = members.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1; const member = { id, name, phone, monthlyFee: fee, fee, paid: 0, paidMonths: [], billingStart: monthKey(), seatId: null }; members.push(member);
    if (chosenSeat) { const target = seatById(seats, chosenSeat); if (!target || target.memberId) { members.pop(); alert("That seat is no longer available."); return; } target.memberId = id; member.seatId = Number(chosenSeat); }
  }
  saveMembers(members); saveSeats(seats); renderAll(); closeAddMember();
}
function deleteMember(id) {
  const members = getMembers(), seats = getSeats(), member = memberById(members, id);
  if (member?.seatId) { const seat = seatById(seats, member.seatId); if (seat) seat.memberId = null; }
  saveMembers(members.filter(item => Number(item.id) !== Number(id))); saveSeats(seats); renderAll();
}
function renderFees() {
  const list = byId("fees-list"); if (!list) return; list.replaceChildren(); const members = getMembers();
  members.forEach(member => {
    const due = memberDue(member), tr = document.createElement("tr");
    tr.innerHTML = `<td>${escapeHtml(member.name)}</td><td>₹${Number(member.monthlyFee || 0).toLocaleString("en-IN")}</td><td>${(member.paidMonths || []).length}</td><td>${due.dueMonths.length}</td><td>₹${due.amount.toLocaleString("en-IN")}</td><td><button class="primary-btn small-payment" type="button">Record payment</button></td>`;
    tr.querySelector("button").addEventListener("click", () => openPaymentForm(member.id)); list.appendChild(tr);
  });
  renderReceipts();
}
function openPaymentForm(memberId) {
  const member = memberById(getMembers(), memberId); if (!member) return;
  byId("payment-form").classList.remove("hidden"); byId("payment-member-id").value = member.id; byId("payment-title").textContent = `Payment for ${member.name}`; byId("payment-months").value = "1"; byId("payment-amount").value = Number(member.monthlyFee || 0).toFixed(2); byId("payment-date").value = new Date().toISOString().slice(0, 10); byId("payment-mode").value = "Cash"; byId("payment-reference").value = ""; byId("payment-received-by").value = ""; byId("payment-notes").value = ""; byId("payment-form").scrollIntoView({ behavior: "smooth", block: "center" });
}
function closePaymentForm() { byId("payment-form").classList.add("hidden"); byId("payment-form").reset(); }
function nextMonthsForPayment(member, count) {
  const paid = new Set(member.paidMonths || []), start = member.billingStart || monthKey(), result = []; let cursor = start;
  for (let i = 0; i < 240 && result.length < count; i++) {
    if (!paid.has(cursor)) result.push(cursor);
    const [year, month] = cursor.split("-").map(Number); const next = new Date(year, month, 1); cursor = monthKey(next);
  }
  return result;
}
function savePayment(event) {
  event.preventDefault(); const member = memberById(getMembers(), Number(byId("payment-member-id").value)); if (!member) return;
  const months = Number(byId("payment-months").value), amount = Number(byId("payment-amount").value), paymentDate = byId("payment-date").value;
  if (!Number.isInteger(months) || months < 1 || months > 120 || !Number.isFinite(amount) || amount < 0 || !paymentDate) { alert("Check the payment months, amount and date."); return; }
  const coveredMonths = nextMonthsForPayment(member, months); if (coveredMonths.length !== months) { alert("Could not calculate the selected fee months."); return; }
  const members = getMembers(), currentMember = memberById(members, member.id); currentMember.paidMonths = [...new Set([...(currentMember.paidMonths || []), ...coveredMonths])].sort();
  currentMember.paid = (Number(currentMember.paid) || 0) + amount;
  const payments = getPayments(), receiptNo = `AL-${new Date(paymentDate).getFullYear()}-${String(Date.now()).slice(-8)}`;
  const payment = { id: receiptNo, receiptNo, memberId: member.id, memberName: member.name, phone: member.phone || "", amount, months, coveredMonths, paymentDate, mode: byId("payment-mode").value, reference: byId("payment-reference").value.trim(), receivedBy: byId("payment-received-by").value.trim(), notes: byId("payment-notes").value.trim(), monthlyFee: Number(member.monthlyFee) || 0, createdAt: new Date().toISOString() };
  payments.unshift(payment); saveMembers(members); savePayments(payments); renderAll(); closePaymentForm(); generateReceipt(payment);
}
function renderReceipts() {
  const list = byId("receipts-list"); if (!list) return; list.replaceChildren(); getPayments().slice(0, 50).forEach(payment => {
    const tr = document.createElement("tr"); tr.innerHTML = `<td>${escapeHtml(payment.receiptNo || payment.id)}</td><td>${escapeHtml(payment.memberName || "Member")}</td><td>${escapeHtml(payment.paymentDate || "-")}</td><td>₹${Number(payment.amount || 0).toLocaleString("en-IN")}</td><td>${escapeHtml(payment.mode || "-")}</td><td><button type="button" class="small-btn print-receipt">Print</button></td>`;
    tr.querySelector("button").addEventListener("click", () => generateReceipt(payment)); list.appendChild(tr);
  });
}
function generateReceipt(payment) {
  const months = (payment.coveredMonths || []).map(monthLabel).join(", ");
  const popup = window.open("", "_blank", "width=760,height=760"); if (!popup) { alert("Please allow pop-ups to print or save the receipt."); return; }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(payment.receiptNo || "")}</title><style>body{font:16px Arial,sans-serif;color:#222;max-width:720px;margin:32px auto;padding:24px;border:1px solid #bbb}header{display:flex;justify-content:space-between;border-bottom:2px solid #173a32;padding-bottom:16px}h1{color:#173a32;margin:0}h2{font-size:20px}table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:10px;border-bottom:1px solid #ddd}td:first-child{font-weight:bold;width:38%}.amount{font-size:22px;font-weight:bold}.foot{margin-top:42px;display:flex;justify-content:space-between}@media print{body{margin:0;border:0}}</style></head><body><header><div><h1>Alam Library</h1><p>Fee payment receipt</p></div><div><strong>Receipt:</strong> ${escapeHtml(payment.receiptNo || payment.id)}<br><strong>Date:</strong> ${escapeHtml(payment.paymentDate)}</div></header><h2>Received from ${escapeHtml(payment.memberName)}</h2><table><tr><td>Member / phone</td><td>${escapeHtml(payment.memberName)}${payment.phone ? ` / ${escapeHtml(payment.phone)}` : ""}</td></tr><tr><td>Fee months covered</td><td>${escapeHtml(months || `${payment.months} month(s)`)}</td></tr><tr><td>Amount received</td><td class="amount">₹${Number(payment.amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td></tr><tr><td>Payment mode</td><td>${escapeHtml(payment.mode)}</td></tr><tr><td>Transaction/reference</td><td>${escapeHtml(payment.reference || "-")}</td></tr><tr><td>Received by</td><td>${escapeHtml(payment.receivedBy || "-")}</td></tr><tr><td>Note</td><td>${escapeHtml(payment.notes || "-")}</td></tr></table><p>This receipt confirms the amount entered by the library administrator.</p><div class="foot"><span>Member signature</span><span>Authorized signature</span></div><script>window.onload=()=>window.print();<\/script></body></html>`;
  popup.document.open(); popup.document.write(html); popup.document.close();
}
function updateCapacity(event) {
  event.preventDefault(); const requested = Number(byId("seat-capacity").value), seats = getSeats(), assignedMax = seats.reduce((max, seat) => seat.memberId ? Math.max(max, Number(seat.id)) : max, 0);
  if (!Number.isInteger(requested) || requested < 1 || requested > 5000) { alert("Seat capacity must be between 1 and 5000."); return; }
  if (requested < assignedMax) { alert(`Cannot reduce capacity below seat #${assignedMax}, which is assigned. Move or free that seat first.`); byId("seat-capacity").value = seats.length; return; }
  const next = seats.filter(seat => Number(seat.id) <= requested); const known = new Set(next.map(seat => Number(seat.id)));
  for (let id = 1; id <= requested; id++) if (!known.has(id)) next.push({ id, memberId: null }); next.sort((a, b) => a.id - b.id);
  saveSeats(next); set(CONFIG.capacityKey, requested); renderAll();
}
function showTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach(button => button.classList.toggle("active", button.dataset.tab === tabId));
  document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.toggle("hidden", panel.id !== `tab-${tabId}`));
}
document.addEventListener("DOMContentLoaded", () => {
  initData();
  byId("admin-unlock-btn").addEventListener("click", unlockAdmin); byId("adminPinInput").addEventListener("keydown", event => { if (event.key === "Enter") unlockAdmin(); }); byId("admin-logout-btn").addEventListener("click", logoutAdmin);
  byId("btn-close-seat").addEventListener("click", closeSeatDetail); document.querySelectorAll(".nav-tabs .tab-btn").forEach(button => button.addEventListener("click", () => showTab(button.dataset.tab)));
  byId("qa-add-member").addEventListener("click", () => { showTab("members"); openAddMember(); }); byId("qa-view-seats").addEventListener("click", () => showTab("seats")); byId("open-add-member").addEventListener("click", openAddMember); byId("cancel-add-member").addEventListener("click", closeAddMember); byId("add-member-card").addEventListener("submit", saveMember);
  byId("capacity-form").addEventListener("submit", updateCapacity); byId("payment-form").addEventListener("submit", savePayment); byId("cancel-payment").addEventListener("click", closePaymentForm);
  byId("payment-months").addEventListener("input", () => { const member = memberById(getMembers(), Number(byId("payment-member-id").value)); if (member) byId("payment-amount").value = (Number(member.monthlyFee || 0) * Number(byId("payment-months").value || 0)).toFixed(2); });
  renderAll();
});
