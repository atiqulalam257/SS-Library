// SS Library admin app. Authentication is handled by Firebase; app records are synchronized by the Firebase bridge.
const CONFIG = { seatKey: "alamLibrarySeats", memberKey: "alamLibraryMembers", capacityKey: "alamLibrarySeatCapacity", paymentKey: "alamLibraryPayments", defaultCapacity: 500, defaultFee: 500 };

async function compressImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = event => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 400; // Reduce size for easier compression
                const scale = MAX_WIDTH / img.width;
                canvas.width = MAX_WIDTH;
                canvas.height = img.height * scale;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                let q = 0.7;
                let dataUrl = canvas.toDataURL('image/jpeg', q);
                while (dataUrl.length * 0.75 > 25000 && q > 0.1) {
                    q -= 0.1;
                    dataUrl = canvas.toDataURL('image/jpeg', q);
                }
                resolve(dataUrl);
            };
            img.onerror = reject;
        };
        reader.onerror = reject;
    });
}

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
function monthLabel(key) { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" }); }
function initData() {
  let seats = get(CONFIG.seatKey, null); if (!Array.isArray(seats)) seats = [];
  const capacity = Math.max(Number(get(CONFIG.capacityKey, CONFIG.defaultCapacity)) || CONFIG.defaultCapacity, seats.reduce((max, seat) => Math.max(max, Number(seat.id) || 0), 0));
  const existing = new Set(seats.map(seat => Number(seat.id)));
  for (let id = 1; id <= capacity; id++) if (!existing.has(id)) seats.push({ id, memberId: null });
  seats.sort((a, b) => Number(a.id) - Number(b.id)); saveSeats(seats); set(CONFIG.capacityKey, capacity);
  let members = get(CONFIG.memberKey, []); if (!Array.isArray(members)) members = [];
  members.forEach(member => { if (!Number.isFinite(Number(member.monthlyFee))) member.monthlyFee = Number(member.fee) || CONFIG.defaultFee; if (!Array.isArray(member.paidMonths)) member.paidMonths = []; if (!member.billingStart) member.billingStart = monthKey(); if (member.seatId === undefined) member.seatId = null; }); saveMembers(members);
  if (!Array.isArray(get(CONFIG.paymentKey, null))) savePayments([]);
}
function seatById(seats, id) { return seats.find(seat => Number(seat.id) === Number(id)); }
function memberById(members, id) { return members.find(member => Number(member.id) === Number(id)); }
function allMonthsSince(start, end = monthKey()) {
  const [startYear, startMonth] = (start || end).split("-").map(Number), [endYear, endMonth] = end.split("-").map(Number); const result = []; let year = startYear, month = startMonth;
  while ((year < endYear || (year === endYear && month <= endMonth)) && result.length < 240) { result.push(`${year}-${String(month).padStart(2, "0")}`); if (++month > 12) { month = 1; year++; } }
  return result;
}
function memberDue(member) { const paid = new Set(member.paidMonths || []), dueMonths = allMonthsSince(member.billingStart || monthKey()).filter(month => !paid.has(month)); return { dueMonths, amount: dueMonths.length * (Number(member.monthlyFee) || 0) }; }
function memberExpiry(member) {
  const paid = new Set(member.paidMonths || []); let last = null;
  for (const month of allMonthsSince(member.billingStart || monthKey(), "9999-12")) { if (!paid.has(month)) break; last = month; if (last === "9999-12") break; }
  if (!last) return null; const [year, month] = last.split("-").map(Number); return new Date(year, month, 0, 23, 59, 59, 999);
}
function expiryStatus(member) { const expires = memberExpiry(member); if (!expires) return { text: "Not paid", alert: true }; const days = Math.ceil((expires.getTime() - Date.now()) / 86400000); return { text: days < 0 ? `Expired ${expires.toLocaleDateString()}` : `Until ${expires.toLocaleDateString()}`, alert: days <= 7 }; }
function pendingTotal(members) { return members.reduce((sum, member) => sum + memberDue(member).amount, 0); }
function escapeHtml(text) { const element = document.createElement("span"); element.textContent = String(text ?? ""); return element.innerHTML; }
function logoutAdmin() { byId("login-gate").classList.remove("hidden"); byId("admin-app").classList.add("hidden"); }
function renderAll() { renderStats(); renderSeats(); renderMembers(); renderFees(); renderSeatOptions(); }
function renderStats() {
  const seats = getSeats(), members = getMembers(), assigned = seats.filter(seat => seat.memberId && memberById(members, seat.memberId)).length;
  byId("stat-total").textContent = seats.length; byId("stat-available").textContent = seats.length - assigned; byId("stat-assigned").textContent = assigned; byId("stat-members").textContent = members.length; byId("stat-pending").textContent = `₹${pendingTotal(members).toLocaleString("en-IN")}`; byId("seat-capacity").value = seats.length;
}
function renderSeats() {
  const grid = byId("seat-grid"), seats = getSeats(), members = getMembers(), fragment = document.createDocumentFragment(); grid.replaceChildren();
  seats.forEach(seat => { const member = seat.memberId ? memberById(members, seat.memberId) : null, button = document.createElement("button"); button.type = "button"; button.className = `seat-btn ${member ? "booked" : "available"}`; button.title = member ? `Assigned to ${member.name}` : "Available"; button.textContent = `#${seat.id}`; button.addEventListener("click", () => openSeatDetail(seat.id)); fragment.appendChild(button); }); grid.appendChild(fragment);
}
function makeButton(label, className, handler) { const button = document.createElement("button"); button.type = "button"; button.className = className; button.textContent = label; button.addEventListener("click", handler); return button; }
function openSeatDetail(id) {
  const seats = getSeats(), members = getMembers(), seat = seatById(seats, id), member = seat?.memberId ? memberById(members, seat.memberId) : null, actions = byId("seat-detail-actions");
  if (!seat) return; byId("seat-detail-title").textContent = `Seat #${id}`; byId("seat-detail-member").textContent = member ? `Assigned to ${member.name}` : "Unassigned"; actions.replaceChildren();
  if (!member) {
    const candidates = members.filter(item => !item.seatId);
    if (!candidates.length) actions.appendChild(document.createTextNode("No unassigned members. Add a member or free a seat first."));
    else { const select = document.createElement("select"); select.setAttribute("aria-label", "Assign seat to member"); candidates.forEach(item => select.add(new Option(item.name, item.id))); actions.append(select, makeButton("Assign", "primary-btn", () => assignSeat(id, Number(select.value)))); }
  } else {
    actions.appendChild(makeButton("Free seat", "danger-btn", () => freeSeat(id)));
    const candidates = members.filter(item => item.id !== member.id && item.seatId);
    if (candidates.length) { const select = document.createElement("select"); select.setAttribute("aria-label", "Member to exchange seats with"); candidates.forEach(item => select.add(new Option(`${item.name} (seat #${item.seatId})`, item.id))); actions.append(select, makeButton("Exchange seats", "primary-btn", () => exchangeSeats(member.id, Number(select.value)))); }
  }
  byId("seat-detail").classList.remove("hidden");
}
function closeSeatDetail() { byId("seat-detail").classList.add("hidden"); }
function assignSeat(seatId, memberId) {
  const seats = getSeats(), members = getMembers(), seat = seatById(seats, seatId), member = memberById(members, memberId); if (!seat || !member) return;
  if (seat.memberId && Number(seat.memberId) !== Number(member.id)) { alert("This seat is occupied. Exchange seats instead."); return; }
  if (member.seatId) { const old = seatById(seats, member.seatId); if (old) old.memberId = null; }
  seat.memberId = member.id; member.seatId = seat.id; saveSeats(seats); saveMembers(members); renderAll(); closeSeatDetail();
}
function freeSeat(seatId) { const seats = getSeats(), members = getMembers(), seat = seatById(seats, seatId); if (!seat) return; const member = memberById(members, seat.memberId); if (member) member.seatId = null; seat.memberId = null; saveSeats(seats); saveMembers(members); renderAll(); closeSeatDetail(); }
function exchangeSeats(firstId, secondId) {
  const members = getMembers(), seats = getSeats(), first = memberById(members, firstId), second = memberById(members, secondId); if (!first?.seatId || !second?.seatId) return;
  const previous = first.seatId; first.seatId = second.seatId; second.seatId = previous; const firstSeat = seatById(seats, first.seatId), secondSeat = seatById(seats, second.seatId); if (firstSeat) firstSeat.memberId = first.id; if (secondSeat) secondSeat.memberId = second.id; saveMembers(members); saveSeats(seats); renderAll(); closeSeatDetail();
}
function renderSeatOptions(selected = "") {
  const select = byId("m-seat"); if (!select) return; const seats = getSeats(), memberId = Number(byId("m-id").value); select.replaceChildren(new Option("Add without a seat", ""));
  seats.filter(seat => !seat.memberId || Number(seat.memberId) === memberId).forEach(seat => select.add(new Option(`Seat #${seat.id}${seat.memberId ? " (current)" : ""}`, seat.id))); select.value = String(selected || "");
}
function renderMembers() {
  const list = byId("members-list"), members = getMembers(), seats = getSeats(); list.replaceChildren();
  members.forEach(member => {
    const seat = member.seatId ? seatById(seats, member.seatId) : null, due = memberDue(member), expiry = expiryStatus(member), row = document.createElement("tr");
    row.innerHTML = `<td>${escapeHtml(member.name)}</td><td>${escapeHtml(member.phone || "-")}</td><td>${seat ? `#${seat.id}` : "-"}</td><td>₹${Number(member.monthlyFee || 0).toLocaleString("en-IN")}</td><td>₹${due.amount.toLocaleString("en-IN")}</td><td class="${expiry.alert ? "expiry-alert" : ""}">${expiry.alert ? "🔴 " : ""}${escapeHtml(expiry.text)}</td><td class="action-cell"><button class="small-btn edit-member" type="button">Edit</button><button class="danger-btn remove-member" type="button">Remove</button></td>`;
    row.querySelector(".edit-member").addEventListener("click", () => editMember(member.id)); row.querySelector(".remove-member").addEventListener("click", () => { if (confirm(`Remove ${member.name}? Their seat will be freed.`)) deleteMember(member.id); }); list.appendChild(row);
  });
}
function ensureAadhaarField() {
  const form = byId("add-member-card");
  if (!form || byId("m-aadhaar")) return;
  const grid = form.querySelector(".form-grid");
  if (!grid) return;
  const group = document.createElement("div");
  group.className = "form-group";
  const label = document.createElement("label"); label.htmlFor = "m-aadhaar"; label.textContent = "Aadhaar number (optional)";
  const input = document.createElement("input"); input.id = "m-aadhaar"; input.type = "text"; input.inputMode = "numeric"; input.maxLength = 12; input.autocomplete = "off"; input.placeholder = "12-digit Aadhaar number (optional)"; input.setAttribute("aria-describedby", "m-aadhaar-note");
  const note = document.createElement("small"); note.id = "m-aadhaar-note"; note.className = "muted"; note.textContent = "Optional; stored with member record and masked in seat details.";
  input.addEventListener("input", () => { input.value = input.value.replace(/\\D/g, "").slice(0, 12); });
  group.append(label, input, note); grid.appendChild(group);
}
function openAddMember() { byId("add-member-card").classList.remove("hidden"); byId("member-form-title").textContent = "New Member"; byId("m-id").value = ""; byId("m-name").value = ""; byId("m-phone").value = ""; byId("m-fee").value = CONFIG.defaultFee; byId("m-aadhaar").value = ""; renderSeatOptions(); byId("m-name").focus(); }
function editMember(id) { const member = memberById(getMembers(), id); if (!member) return; showTab("members"); byId("add-member-card").classList.remove("hidden"); byId("member-form-title").textContent = `Edit ${member.name}`; byId("m-id").value = member.id; byId("m-name").value = member.name; byId("m-phone").value = member.phone || ""; byId("m-fee").value = Number(member.monthlyFee || 0); byId("m-aadhaar").value = member.aadhaar || ""; renderSeatOptions(member.seatId || ""); }
function closeAddMember() { byId("add-member-card").classList.add("hidden"); byId("add-member-card").reset(); byId("m-id").value = ""; byId("m-fee").value = CONFIG.defaultFee; }

async function saveMember(event) {
  event.preventDefault(); 
  const aadhaarImgFile = byId("m-aadhaar-img").files[0];
  const profileImgFile = byId("m-profile-img").files[0];
  let aadhaarImg = null, profileImg = null;
  if (aadhaarImgFile) aadhaarImg = await compressImage(aadhaarImgFile);
  if (profileImgFile) profileImg = await compressImage(profileImgFile);
  const name = byId("m-name").value.trim(), phone = byId("m-phone").value.trim(), fee = Number(byId("m-fee").value), aadhaar = byId("m-aadhaar").value.replace(/\D/g, ""), chosenSeat = byId("m-seat").value, editId = Number(byId("m-id").value);

  event.preventDefault(); const name = byId("m-name").value.trim(), phone = byId("m-phone").value.trim(), fee = Number(byId("m-fee").value), aadhaar = byId("m-aadhaar").value.replace(/\\D/g, ""), chosenSeat = byId("m-seat").value, editId = Number(byId("m-id").value);
  if (!name || !Number.isFinite(fee) || fee < 0) { alert("Enter a valid member name and monthly fee."); return; }
  if (aadhaar && aadhaar.length !== 12) { alert("Aadhaar must contain exactly 12 digits, or be left blank."); byId("m-aadhaar").focus(); return; }
  const members = getMembers(), seats = getSeats();
  if (editId) { const member = memberById(members, editId); if (!member) return; member.name = name; member.phone = phone; member.monthlyFee = fee; member.fee = fee; if (aadhaar) member.aadhaar = aadhaar; else delete member.aadhaar; if (aadhaarImg) member.aadhaarImg = aadhaarImg; if (profileImg) member.profileImg = profileImg;
    if (chosenSeat && Number(chosenSeat) !== Number(member.seatId)) { const target = seatById(seats, chosenSeat); if (!target || target.memberId) { alert("That seat is no longer available."); return; } if (member.seatId) { const previous = seatById(seats, member.seatId); if (previous) previous.memberId = null; } member.seatId = Number(chosenSeat); target.memberId = member.id; }
  } else { const id = members.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1, member = { id, name, phone, monthlyFee: fee, fee, paid: 0, paidMonths: [], billingStart: monthKey(), seatId: null }; if (aadhaar) member.aadhaar = aadhaar; members.push(member);
    if (chosenSeat) { const target = seatById(seats, chosenSeat); if (!target || target.memberId) { members.pop(); alert("That seat is no longer available."); return; } target.memberId = id; member.seatId = Number(chosenSeat); }
  }
  saveMembers(members); saveSeats(seats); renderAll(); closeAddMember();
}
function deleteMember(id) { const members = getMembers(), seats = getSeats(), member = memberById(members, id); if (member?.seatId) { const seat = seatById(seats, member.seatId); if (seat) seat.memberId = null; } saveMembers(members.filter(item => Number(item.id) !== Number(id))); saveSeats(seats); renderAll(); }
function renderFees() {
  const list = byId("fees-list"), members = getMembers(); list.replaceChildren();
  members.forEach(member => { const due = memberDue(member), row = document.createElement("tr"); row.innerHTML = `<td>${escapeHtml(member.name)}</td><td>₹${Number(member.monthlyFee || 0).toLocaleString("en-IN")}</td><td>${(member.paidMonths || []).length}</td><td>${due.dueMonths.length}</td><td>₹${due.amount.toLocaleString("en-IN")}</td><td><button class="primary-btn small-payment" type="button">Record payment</button></td>`; row.querySelector("button").addEventListener("click", () => openPaymentForm(member.id)); list.appendChild(row); }); renderReceipts();
}
function openPaymentForm(memberId) { const member = memberById(getMembers(), memberId); if (!member) return; byId("payment-form").classList.remove("hidden"); byId("payment-member-id").value = member.id; byId("payment-title").textContent = `Payment for ${member.name}`; byId("payment-months").value = 1; byId("payment-amount").value = Number(member.monthlyFee || 0).toFixed(2); byId("payment-date").value = new Date().toISOString().slice(0, 10); byId("payment-mode").value = "Cash"; byId("payment-reference").value = ""; byId("payment-received-by").value = ""; byId("payment-notes").value = ""; byId("payment-form").scrollIntoView({ behavior: "smooth", block: "center" }); }
function closePaymentForm() { byId("payment-form").classList.add("hidden"); byId("payment-form").reset(); }
function nextMonthsForPayment(member, count) { const paid = new Set(member.paidMonths || []), months = []; let cursor = member.billingStart || monthKey(); for (let i = 0; i < 240 && months.length < count; i++) { if (!paid.has(cursor)) months.push(cursor); const [year, month] = cursor.split("-").map(Number); cursor = monthKey(new Date(year, month, 1)); } return months; }
function savePayment(event) {
  event.preventDefault(); const member = memberById(getMembers(), Number(byId("payment-member-id").value)); if (!member) return;
  const months = Number(byId("payment-months").value), amount = Number(byId("payment-amount").value), paymentDate = byId("payment-date").value; if (!Number.isInteger(months) || months < 1 || months > 120 || !Number.isFinite(amount) || amount < 0 || !paymentDate) { alert("Check payment months, amount, and date."); return; }
  const coveredMonths = nextMonthsForPayment(member, months); if (coveredMonths.length !== months) { alert("Could not calculate selected fee months."); return; }
  const members = getMembers(), updated = memberById(members, member.id); updated.paidMonths = [...new Set([...(updated.paidMonths || []), ...coveredMonths])].sort(); updated.paid = (Number(updated.paid) || 0) + amount;
  const payments = getPayments(), receiptNo = `SS-${new Date(paymentDate).getFullYear()}-${String(Date.now()).slice(-8)}`;
  const payment = { id: receiptNo, receiptNo, memberId: member.id, memberName: member.name, phone: member.phone || "", amount, months, coveredMonths, paymentDate, mode: byId("payment-mode").value, reference: byId("payment-reference").value.trim(), receivedBy: byId("payment-received-by").value.trim(), notes: byId("payment-notes").value.trim(), monthlyFee: Number(member.monthlyFee) || 0, createdAt: new Date().toISOString() };
  payments.unshift(payment); saveMembers(members); savePayments(payments); renderAll(); closePaymentForm(); generateReceipt(payment);
}
function renderReceipts() {
  const list = byId("receipts-list"); list.replaceChildren(); getPayments().slice(0, 50).forEach(payment => { const row = document.createElement("tr"); row.innerHTML = `<td>${escapeHtml(payment.receiptNo || payment.id)}</td><td>${escapeHtml(payment.memberName || "Member")}</td><td>${escapeHtml(payment.paymentDate || "-")}</td><td>₹${Number(payment.amount || 0).toLocaleString("en-IN")}</td><td>${escapeHtml(payment.mode || "-")}</td><td><button class="small-btn" type="button">Print</button></td>`; row.querySelector("button").addEventListener("click", () => generateReceipt(payment)); list.appendChild(row); });
}
function generateReceipt(payment) {
  const covered = (payment.coveredMonths || []).map(monthLabel).join(", "); const popup = window.open("", "_blank", "width=760,height=760"); if (!popup) { alert("Please allow pop-ups to print or save this receipt."); return; }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>SS Library receipt ${escapeHtml(payment.receiptNo || "")}</title><style>body{font:16px Arial,sans-serif;color:#222;max-width:720px;margin:32px auto;padding:24px;border:1px solid #bbb}header{display:flex;justify-content:space-between;border-bottom:2px solid #173a32;padding-bottom:16px}h1{color:#173a32;margin:0}h2{font-size:20px}table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:10px;border-bottom:1px solid #ddd}td:first-child{font-weight:bold;width:38%}.amount{font-size:22px;font-weight:bold}.foot{margin-top:42px;display:flex;justify-content:space-between}@media print{body{margin:0;border:0}}</style></head><body><header><div><h1>SS Library</h1><p>Fee payment receipt</p></div><div><strong>Receipt:</strong> ${escapeHtml(payment.receiptNo || payment.id)}<br><strong>Date:</strong> ${escapeHtml(payment.paymentDate)}</div></header><h2>Received from ${escapeHtml(payment.memberName)}</h2><table><tr><td>Member / phone</td><td>${escapeHtml(payment.memberName)}${payment.phone ? ` / ${escapeHtml(payment.phone)}` : ""}</td></tr><tr><td>Fee months covered</td><td>${escapeHtml(covered || `${payment.months} month(s)`)}</td></tr><tr><td>Amount received</td><td class="amount">₹${Number(payment.amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td></tr><tr><td>Payment mode</td><td>${escapeHtml(payment.mode)}</td></tr><tr><td>Transaction/reference</td><td>${escapeHtml(payment.reference || "-")}</td></tr><tr><td>Received by</td><td>${escapeHtml(payment.receivedBy || "-")}</td></tr><tr><td>Note</td><td>${escapeHtml(payment.notes || "-")}</td></tr></table><p>This receipt confirms the amount entered by the library administrator.</p><div class="foot"><span>Member signature</span><span>Authorized signature</span></div><script>window.onload=()=>window.print();<\\/script></body></html>`;
  popup.document.open(); popup.document.write(html); popup.document.close();
}
function updateCapacity(event) {
  event.preventDefault(); const requested = Number(byId("seat-capacity").value), seats = getSeats(), highestAssigned = seats.reduce((max, seat) => seat.memberId ? Math.max(max, Number(seat.id)) : max, 0);
  if (!Number.isInteger(requested) || requested < 1 || requested > 5000) { alert("Capacity must be from 1 to 5000."); return; } if (requested < highestAssigned) { alert(`Move or free assigned seat #${highestAssigned} before reducing capacity.`); byId("seat-capacity").value = seats.length; return; }
  const next = seats.filter(seat => Number(seat.id) <= requested), known = new Set(next.map(seat => Number(seat.id))); for (let id = 1; id <= requested; id++) if (!known.has(id)) next.push({ id, memberId: null }); next.sort((a, b) => Number(a.id) - Number(b.id)); saveSeats(next); set(CONFIG.capacityKey, requested); renderAll();
}
function showTab(tabId) { document.querySelectorAll(".tab-btn").forEach(button => button.classList.toggle("active", button.dataset.tab === tabId)); document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.toggle("hidden", panel.id !== `tab-${tabId}`)); }
function initializeAuthLoading() {
  const style = document.createElement("style");
  style.textContent = "#auth-loading-overlay{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(15,23,42,.58);backdrop-filter:blur(2px)}#auth-loading-overlay.is-visible{display:flex}.auth-loading-card{display:flex;align-items:center;gap:14px;padding:20px 24px;border-radius:14px;background:#fff;color:#17202a;box-shadow:0 12px 40px rgba(0,0,0,.24);font:600 15px system-ui,sans-serif}.auth-loading-spinner{width:24px;height:24px;border:3px solid #d6dee8;border-top-color:#173a32;border-radius:50%;animation:auth-spin .75s linear infinite}@keyframes auth-spin{to{transform:rotate(360deg)}}";
  document.head.appendChild(style);
  const overlay = document.createElement("div"); overlay.id = "auth-loading-overlay"; overlay.setAttribute("role", "status"); overlay.setAttribute("aria-live", "polite"); overlay.innerHTML = '<div class="auth-loading-card"><span class="auth-loading-spinner" aria-hidden="true"></span><span id="auth-loading-text">Please wait…</span></div>'; document.body.appendChild(overlay);
  const setLoading = (active, text = "Please wait…") => { byId("auth-loading-text").textContent = text; overlay.classList.toggle("is-visible", active); };
  document.addEventListener("submit", event => {
    if (event.target.id !== "firebase-login-form") return;
    setLoading(true, "Signing in…");
    const button = event.target.querySelector('button[type="submit"]'); if (button) button.disabled = true;
    window.setTimeout(() => { if (button) button.disabled = false; }, 15000);
  }, true);
  document.addEventListener("click", event => {
    const button = event.target.closest("#firebase-register");
    if (!button) return;
    setLoading(true, "Creating staff account…");
    button.disabled = true;
    window.setTimeout(() => { button.disabled = false; }, 15000);
  }, true);
  const app = byId("admin-app");
  if (app) new MutationObserver(() => { if (!app.classList.contains("hidden")) setLoading(false); }).observe(app, { attributes: true, attributeFilter: ["class"] });
  const watchErrors = () => {
    const error = byId("firebase-auth-error");
    if (error) new MutationObserver(() => { if (error.textContent.trim()) { setLoading(false); const submit = byId("firebase-login-form")?.querySelector('button[type="submit"]'); if (submit) submit.disabled = false; const register = byId("firebase-register"); if (register) register.disabled = false; } }).observe(error, { childList: true, characterData: true, subtree: true });
  };
  const formObserver = new MutationObserver(watchErrors); formObserver.observe(document.body, { childList: true, subtree: true }); watchErrors();
  window.addEventListener("pageshow", () => setLoading(false));
}
document.addEventListener("DOMContentLoaded", () => {
  initData(); ensureAadhaarField(); initializeAuthLoading(); byId("admin-logout-btn").addEventListener("click", logoutAdmin);
  byId("btn-close-seat").addEventListener("click", closeSeatDetail); document.querySelectorAll(".nav-tabs .tab-btn").forEach(button => button.addEventListener("click", () => showTab(button.dataset.tab)));
  byId("qa-add-member").addEventListener("click", () => { showTab("members"); openAddMember(); }); byId("qa-view-seats").addEventListener("click", () => showTab("seats")); byId("open-add-member").addEventListener("click", openAddMember); byId("cancel-add-member").addEventListener("click", closeAddMember); byId("add-member-card").addEventListener("submit", saveMember);
  byId("capacity-form").addEventListener("submit", updateCapacity); byId("payment-form").addEventListener("submit", savePayment); byId("cancel-payment").addEventListener("click", closePaymentForm);
  byId("payment-months").addEventListener("input", () => { const member = memberById(getMembers(), Number(byId("payment-member-id").value)); if (member) byId("payment-amount").value = (Number(member.monthlyFee || 0) * Number(byId("payment-months").value || 0)).toFixed(2); }); renderAll();
});

// --- Analytics & Notification System ---
async function requestNotificationPermission() {
    if (window.Notification && Notification.permission !== "granted") {
        await Notification.requestPermission();
    }
}

function showNotification(title, body) {
    if (window.Notification && Notification.permission === "granted") {
        new Notification(title, { body });
    }
}

function renderAnalytics() {
    const payments = getPayments();
    const members = getMembers();
    const currentMonth = new Date().toISOString().slice(0, 7);
    const monthlyRevenue = payments
        .filter(p => p.paymentDate && p.paymentDate.startsWith(currentMonth))
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    
    byId("stat-monthly-revenue").textContent = `₹${monthlyRevenue.toLocaleString("en-IN")}`;
    
    const newMembers = members.filter(m => m.joinedDate && m.joinedDate.startsWith(currentMonth)).length;
    byId("stat-new-members").textContent = newMembers;
}
