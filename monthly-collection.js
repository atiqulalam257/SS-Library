// Monthly collection, receipts, and synchronized booking-balance tracking.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments", BOOKING_KEY = "alamLibrarySeatBookings", MEMBER_KEY = "alamLibraryMembers";
  const MONTHS_IN_PICKER = 6, $ = id => document.getElementById(id);
  const money = amount => `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthName = key => { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }); };
  function readArray(key) { try { const data = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(data) ? data : []; } catch { return []; } }
  const readPayments = () => readArray(PAYMENT_KEY), readBookings = () => readArray(BOOKING_KEY);
  function recentMonths() { const now = new Date(); return Array.from({ length: MONTHS_IN_PICKER }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1))); }
  function recordLabel(payment) { return payment.bookingId ? "Seat booking" : Array.isArray(payment.coveredMonths) && payment.coveredMonths.length ? payment.coveredMonths.join(", ") : payment.bookingPayment ? "Booking balance" : "-"; }
  function renderMonthlyCollection() {
    const picker = $("collection-month"), tbody = $("collection-list"); if (!picker || !tbody) return;
    const payments = readPayments(), months = recentMonths(), old = picker.value;
    picker.replaceChildren(); months.forEach(month => picker.add(new Option(monthName(month), month))); picker.value = months.includes(old) ? old : months[0];
    const selected = picker.value, records = payments.filter(p => typeof p.paymentDate === "string" && p.paymentDate.slice(0, 7) === selected).sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)));
    const total = records.reduce((sum, p) => sum + (Number(p.amount) || 0), 0), paidMembers = new Set(records.map(p => String(p.memberId ?? p.memberName ?? "")).filter(Boolean));
    $("collection-heading").textContent = `Monthly Collection — ${monthName(selected)}`; $("collection-total").textContent = money(total); $("collection-count").textContent = String(records.length); $("collection-members").textContent = String(paidMembers.size);
    const modes = new Map(); records.forEach(p => { const mode = p.mode || "Other"; modes.set(mode, (modes.get(mode) || 0) + (Number(p.amount) || 0)); }); const modeBox = $("collection-modes");
    if (modeBox) { modeBox.replaceChildren(); if (modes.size) { const title = document.createElement("strong"); title.textContent = "By payment mode: "; modeBox.appendChild(title); [...modes].forEach(([mode, amount], i) => { if (i) modeBox.appendChild(document.createTextNode(" ")); const chip = document.createElement("span"); chip.className = "collection-mode-chip"; chip.textContent = `${mode}: ${money(amount)}`; modeBox.appendChild(chip); }); } }
    tbody.replaceChildren(); records.forEach(payment => {
      const row = document.createElement("tr"), values = [payment.paymentDate || "-", payment.receiptNo || payment.id || "-", payment.memberName || "Member", recordLabel(payment), payment.mode || "-", money(payment.amount)];
      values.forEach((value, i) => { const cell = document.createElement("td"); cell.textContent = value; if (i === 5) cell.className = "amount-cell"; row.appendChild(cell); });
      const cell = document.createElement("td"), button = document.createElement("button"); button.type = "button"; button.className = "small-btn"; button.textContent = "Receipt"; button.addEventListener("click", () => window.generateReceipt?.(payment)); cell.appendChild(button); row.appendChild(cell); tbody.appendChild(row);
    });
    $("collection-empty")?.classList.toggle("hidden", records.length > 0);
  }
  function bookingPaidAmount(booking) {
    if (Number.isFinite(Number(booking.paidAmount))) return Math.min(Number(booking.amount) || 0, Math.max(0, Number(booking.paidAmount)));
    return booking.paymentStatus === "paid" ? Number(booking.amount) || 0 : 0;
  }
  async function syncState() {
    try {
      if (!window.firebase?.apps?.length) return;
      const app = firebase.app(), db = firebase.firestore(app), keys = ["alamLibrarySeats", MEMBER_KEY, "alamLibraryPayments", BOOKING_KEY, "alamLibrarySeatCapacity", "alamLibraryAdminPin"], data = {};
      keys.forEach(key => { try { data[key] = JSON.parse(localStorage.getItem(key) || (key === "alamLibrarySeatCapacity" ? "500" : key === "alamLibraryAdminPin" ? '"1234"' : "[]")); } catch { data[key] = []; } });
      await db.collection("libraries").doc("ss-library").collection("state").doc("current").set({ ...data, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    } catch (error) { console.warn("Booking payment saved locally; cloud sync failed", error); }
  }
  function backfillInitialPayments() {
    const bookings = readBookings(), payments = readPayments(); let changed = false;
    bookings.forEach(booking => {
      const amount = Number(booking.amount) || 0, paid = bookingPaidAmount(booking);
      if (paid <= 0 || payments.some(p => String(p.bookingId) === String(booking.id))) return;
      const paymentDate = new Date(Number(booking.createdAt) || Date.now()).toISOString().slice(0, 10);
      payments.push({ id: `booking-initial-${booking.id}`, receiptNo: `BOOK-${booking.id}`, bookingId: booking.id, bookingPayment: true, memberId: booking.memberId, memberName: booking.name || "Member", phone: booking.phone || "", amount: paid, paymentDate, mode: "Booking payment", coveredMonths: [], notes: `Initial booking payment (${money(paid)} of ${money(amount)})` }); changed = true;
      if (booking.paidAmount == null) booking.paidAmount = paid;
    });
    if (changed) { localStorage.setItem(PAYMENT_KEY, JSON.stringify(payments)); localStorage.setItem(BOOKING_KEY, JSON.stringify(bookings)); }
  }
  function ensureBalanceSection() {
    const tab = $("tab-fees"); if (!tab || $("booking-balances-card")) return;
    const section = document.createElement("section"); section.id = "booking-balances-card"; section.className = "card"; section.innerHTML = '<div><h3>Seat booking balances</h3><p class="muted">Record remaining hourly, day-basis, or monthly booking payments here. Payment status updates on the member and seat details.</p></div><div class="table-wrap"><table class="collection-table"><thead><tr><th>Member</th><th>Seat</th><th>Booking period</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Record payment</th></tr></thead><tbody id="booking-balances-list"></tbody></table></div><p id="booking-balances-empty" class="muted">No seat bookings found.</p>';
    tab.appendChild(section);
    const style = document.createElement("style"); style.textContent = "#booking-balances-card .table-wrap{overflow-x:auto}#booking-balances-card table{min-width:900px}#booking-balances-card .booking-pay-input{width:120px;min-width:90px;padding:7px}.booking-payment-status{font-weight:700}.booking-payment-status.is-paid{color:#10b981}.booking-payment-status.is-partial{color:#f59e0b}.booking-payment-status.is-pending{color:#ef4444}"; document.head.appendChild(style);
  }
  function renderBookingBalances() {
    const tbody = $("booking-balances-list"); if (!tbody) return;
    const bookings = readBookings(), members = readArray(MEMBER_KEY), seats = readArray("alamLibrarySeats"); tbody.replaceChildren();
    const active = bookings.filter(b => b.status !== "cancelled").sort((a, b) => Number(b.startAt) - Number(a.startAt));
    active.forEach(booking => {
      const member = members.find(m => String(m.id) === String(booking.memberId)), total = Math.max(0, Number(booking.amount) || 0), paid = bookingPaidAmount(booking), balance = Math.max(0, total - paid), seat = seats.find(s => Number(s.id) === Number(booking.seatId));
      const status = balance <= 0 ? "Paid" : paid > 0 ? "Partially paid" : "Pending";
      booking.paidAmount = paid; booking.paymentStatus = balance <= 0 ? "paid" : "pending";
      const row = document.createElement("tr");
      [member?.name || booking.name || "Member", seat ? `#${seat.id}` : `#${booking.seatId}`, `${new Date(Number(booking.startAt)).toLocaleString()} – ${new Date(Number(booking.endAt)).toLocaleString()}`, money(total), money(paid), money(balance)].forEach(value => { const td = document.createElement("td"); td.textContent = value; row.appendChild(td); });
      const statusCell = document.createElement("td"), badge = document.createElement("span"); badge.className = `booking-payment-status ${balance <= 0 ? "is-paid" : paid ? "is-partial" : "is-pending"}`; badge.textContent = status; statusCell.appendChild(badge); row.appendChild(statusCell);
      const action = document.createElement("td");
      if (balance > 0) { const input = document.createElement("input"); input.className = "booking-pay-input"; input.type = "number"; input.min = "0.01"; input.step = "0.01"; input.max = String(balance); input.value = balance.toFixed(2); input.setAttribute("aria-label", `Payment amount for ${member?.name || booking.name || "member"}`); const button = document.createElement("button"); button.type = "button"; button.className = "small-btn"; button.textContent = "Record payment"; button.addEventListener("click", () => recordBookingPayment(booking.id, input.value)); action.append(input, button); }
      else action.textContent = "Settled";
      row.appendChild(action); tbody.appendChild(row);
    });
    localStorage.setItem(BOOKING_KEY, JSON.stringify(bookings)); $("booking-balances-empty")?.classList.toggle("hidden", active.length > 0);
    syncSeatStatus();
  }
  function syncSeatStatus() {
    const title = $("seat-detail-title"), panel = $("seat-member-details"); if (!title || !panel || panel.classList.contains("hidden")) return;
    const seatId = Number(title.textContent.match(/#(\d+)/)?.[1]), booking = readBookings().filter(b => Number(b.seatId) === seatId && b.status !== "cancelled").sort((a, b) => Number(b.startAt) - Number(a.startAt))[0]; if (!booking) return;
    const total = Number(booking.amount) || 0, paid = bookingPaidAmount(booking), balance = Math.max(0, total - paid), status = balance <= 0 ? "Paid" : paid > 0 ? "Partially paid" : "Pending";
    panel.querySelectorAll(".seat-booking-summary p").forEach(p => { const strong = p.querySelector("strong"); if (!strong) return; if (strong.textContent.startsWith("Payment status:")) p.lastChild.textContent = ` ${status}`; });
    if (![...panel.querySelectorAll(".seat-booking-summary p")].some(p => p.textContent.startsWith("Balance due:"))) { const block = panel.querySelector(".seat-booking-summary"); if (block) { const p = document.createElement("p"), label = document.createElement("strong"); label.textContent = "Balance due: "; p.append(label, document.createTextNode(money(balance))); block.appendChild(p); } }
  }
  function recordBookingPayment(bookingId, rawAmount) {
    const amount = Number(rawAmount); if (!Number.isFinite(amount) || amount <= 0) { alert("Enter a payment amount greater than zero."); return; }
    const bookings = readBookings(), booking = bookings.find(b => String(b.id) === String(bookingId)); if (!booking) return;
    const total = Math.max(0, Number(booking.amount) || 0), paid = bookingPaidAmount(booking), balance = Math.max(0, total - paid);
    if (amount > balance + 0.00001) { alert(`Payment cannot exceed the remaining balance of ${money(balance)}.`); return; }
    const members = readArray(MEMBER_KEY), member = members.find(m => String(m.id) === String(booking.memberId));
    const payments = readPayments(), date = new Date(), payment = { id: `SS-BK-${Date.now()}`, receiptNo: `SS-BK-${String(Date.now()).slice(-8)}`, bookingId: booking.id, bookingPayment: true, memberId: booking.memberId, memberName: member?.name || booking.name || "Member", phone: member?.phone || booking.phone || "", amount, paymentDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`, mode: "Cash", coveredMonths: [], notes: "Seat booking balance payment" };
    booking.paidAmount = paid + amount; booking.paymentStatus = booking.paidAmount + 0.00001 >= total ? "paid" : "pending"; booking.updatedAt = Date.now(); payments.unshift(payment);
    localStorage.setItem(BOOKING_KEY, JSON.stringify(bookings)); localStorage.setItem(PAYMENT_KEY, JSON.stringify(payments)); renderBookingBalances(); renderMonthlyCollection(); window.renderAll?.(); syncState();
  }
  document.addEventListener("DOMContentLoaded", () => {
    backfillInitialPayments(); ensureBalanceSection(); renderBookingBalances();
    const picker = $("collection-month"); if (picker) { picker.addEventListener("change", renderMonthlyCollection); renderMonthlyCollection(); }
    const receipts = $("receipts-list"); if (receipts) new MutationObserver(renderMonthlyCollection).observe(receipts, { childList: true });
    window.addEventListener("storage", event => { if ([PAYMENT_KEY, BOOKING_KEY, MEMBER_KEY].includes(event.key)) { renderMonthlyCollection(); renderBookingBalances(); } });
    const detail = $("seat-detail"); if (detail) new MutationObserver(syncSeatStatus).observe(detail, { childList: true, subtree: true });
    const grid = $("seat-grid"); if (grid) grid.addEventListener("click", () => setTimeout(syncSeatStatus, 60));
    $("btn-close-seat")?.addEventListener("click", () => $("seat-detail-member-info")?.classList.add("hidden"));
    window.addEventListener("bookingpaymentchange", () => { renderBookingBalances(); renderMonthlyCollection(); });
  });
})();
