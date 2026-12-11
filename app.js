
import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.10.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/9.10.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/9.10.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

onAuthStateChanged(auth, (user) => {
    if (user) {
        // User is signed in, redirect to dashboard or show admin features
        console.log("User logged in:", user.uid);
        // Implement redirect logic here, e.g., window.location.href = 'dashboard.html';
    } else {
        // User is signed out
        console.log("User signed out.");
        // Implement redirect to login if not on login page
    }
});

// Export auth and db if needed in other files
// export { auth, db };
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
  input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, 12); });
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
  if (!name || !Number.isFinite(fee) || fee < 0) { alert("Enter a valid member name and monthly fee."); return; }
  if (aadhaar && aadhaar.length !== 12) { alert("Aadhaar must contain exactly 12 digits, or be left blank."); byId("m-aadhaar").focus(); return; }
  const members = getMembers(), seats = getSeats();
  if (editId) { const member = memberById(members, editId); if (!member) return; member.name = name; member.phone = phone; member.monthlyFee = fee; member.fee = fee; if (aadhaar) member.aadhaar = aadhaar; else delete member.aadhaar; if (aadhaarImg) member.aadhaarImg = aadhaarImg; if (profileImg) member.profileImg = profileImg;
    if (chosenSeat && Number(chosenSeat) !== Number(member.seatId)) { const target = seatById(seats, chosenSeat); if (!target || target.memberId) { alert("That seat is no longer available."); return; } if (member.seatId) { const previous = seatById(seats, member.seatId); if (previous) previous.memberId = null; } member.seatId = Number(chosenSeat); target.memberId = member.id; }
  } else { const newMember = { id: Date.now(), name, phone, monthlyFee: fee, fee, aadhaar: aadhaar || undefined, aadhaarImg, profileImg, billingStart: monthKey() }; members.push(newMember); if (chosenSeat) { const target = seatById(seats, chosenSeat); if (target) { target.memberId = newMember.id; newMember.seatId = target.id; } } saveMembers(members); } saveSeats(seats); renderAll(); closeAddMember(); }