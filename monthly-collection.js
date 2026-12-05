// Monthly collection, booking payment reconciliation, and seat/member balance status.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments", BOOKING_KEY = "alamLibrarySeatBookings", MEMBER_KEY = "alamLibraryMembers";
  const $ = id => document.getElementById(id);
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const readArray = key => { try { const data = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(data) ? data : []; } catch { return []; } };
  const readPayments = () => readArray(PAYMENT_KEY), readBookings = () => readArray(BOOKING_KEY);
  const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  function recentMonths() { const now = new Date(); return Array.from({ length: 6 }, (_, index) => monthKey(new Date(now.getFullYear(), now.getMonth() - index, 1))); }
  function monthName(key) { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }); }
  function paymentStatus(booking) {
    const total = Math.max(0, Number(booking.amount) || 0);
    const paid = Number.isFinite(Number(booking.paidAmount)) ? Math.max(0, Number(booking.paidAmount)) : booking.paymentStatus === "paid" ? total : 0;
    return paid + 0.00001 >= total ? "paid" : paid > 0 ? "partial" : "pending";
  }
  function paidAmount(booking) {
    const total = Math.max(0, Number(booking.amount) || 0);
    return Math.min(total, Number.isFinite(Number(booking.paidAmount)) ? Math.max(0, Number(booking.paidAmount)) : booking.paymentStatus === "paid" ? total : 0);
  }
  function recordLabel(payment) { return payment.bookingId ? "Seat booking" : Array.isArray(payment.coveredMonths) && payment.coveredMonths.length ? payment.coveredMonths.join(", ") : payment.bookingPayment ? "Booking balance" : "-"; }
  function renderMonthlyCollection() {
    const picker = $("collection-month"), tbody = $("collection-list"); if (!picker || !tbody) return;
    const months = recentMonths(), old = picker.value, payments = readPayments();
    picker.replaceChildren(); months.forEach(month => picker.add(new Option(monthName(month), month))); picker.value = months.includes(old) ? old : months[0];
    const selected = picker.value, records = payments.filter(payment => typeof payment.paymentDate === "string" && payment.paymentDate.slice(0, 7) === selected).sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)));
    const total = records.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0), paidMembers = new Set(records.map(payment => String(payment.memberId ?? payment.memberName ?? "")).filter(Boolean));
    $("collection-heading").textContent = `Monthly Collection — ${monthName(selected)}`; $("collection-total").textContent = money(total); $("collection-count").textContent = String(records.length); $("collection-members").textContent = String(paidMembers.size);
    const modes = new Map(), modeBox = $("collection-modes"); records.forEach(payment => { const mode = payment.mode || "Other"; modes.set(mode, (modes.get(mode) || 0) + (Number(payment.amount) || 0)); });
    if (modeBox) { modeBox.replaceChildren(); if (modes.size) { const label = document.createElement("strong"); label.textContent = "By payment mode: "; modeBox.appendChild(label); modes.forEach((amount, mode) => { const chip = document.createElement("span"); chip.className = "collection-mode-chip"; chip.textContent = `${mode}: ${money(amount)}`; modeBox.appendChild(chip); }); } }
    tbody.replaceChildren(); records.forEach(payment => {
      const row = document.createElement("tr"), values = [payment.paymentDate || "-", payment.receiptNo || payment.id || "-", payment.memberName || "Member", recordLabel(payment), payment.mode || "-", money(payment.amount)];
      values.forEach((value, index) => { const cell = document.createElement("td"); cell.textContent = String(value); if (index === 5) cell.className = "amount-cell"; row.appendChild(cell); });
      const cell = document.createElement("td"), receipt = document.createElement("button"); receipt.type = "button"; receipt.className = "small-btn"; receipt.textContent = "Receipt"; receipt.addEventListener("click", () => window.generateReceipt?.(payment)); cell.appendChild(receipt); row.appendChild(cell); tbody.appendChild(row);
    });
    $("collection-empty")?.classList.toggle("hidden", records.length > 0);
  }
  async function syncState() {
    try {
      if (!window.firebase?.apps?.length) return;
      const db = firebase.firestore(firebase.app()), keys = ["alamLibrarySeats", MEMBER_KEY, PAYMENT_KEY, BOOKING_KEY, "alamLibrarySeatCapacity", "alamLibraryAdminPin"], state = {};
      keys.forEach(key => { try { state[key] = JSON.parse(localStorage.getItem(key) || (key === "alamLibrarySeatCapacity" ? "500" : key === "alamLibraryAdminPin" ? '"1234"' : "[]")); } catch { state[key] = []; } });
      await db.collection("libraries").doc("ss-library").collection("state").doc("current").set({ ...state, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    } catch (error) { console.warn("Booking balance saved locally; cloud sync failed", error); }
  }
  function addReceipt(booking, amount, mode = "Booking payment", note = "Initial booking payment") {
    if (!(amount > 0)) return;
    const payments = readPayments(), now = new Date();
    payments.unshift({ id: `SS-BK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, receiptNo: `SS-BK-${String(Date.now()).slice(-8)}`, bookingId: booking.id, bookingPayment: true, memberId: booking.memberId, memberName: booking.name || "Member", phone: booking.phone || "", amount, paymentDate: monthKey(now), mode, coveredMonths: [], notes: note });
    localStorage.setItem(PAYMENT_KEY, JSON.stringify(payments));
  }
  function ensureBalanceSection() {
    const tab = $("tab-fees"); if (!tab || $("booking-balances-card")) return;
    const card = document.createElement("section"); card.id = "booking-balances-card"; card.className = "card";
    card.innerHTML = '<div><h3>Seat booking balances</h3><p class="muted">The amount collected at booking is subtracted from the total. Record remaining full or partial payments here.</p></div><div class="table-wrap"><table class="collection-table"><thead><tr><th>Member</th><th>Seat</th><th>Booking period</th><th>Total fee</th><th>Paid</th><th>Balance due</th><th>Status</th><th>Record payment</th></tr></thead><tbody id="booking-balances-list"></tbody></table></div><p id="booking-balances-empty" class="muted">No seat bookings found.</p>';
    tab.appendChild(card);
    const style = document.createElement("style"); style.textContent = "#booking-balances-card .table-wrap{overflow-x:auto}#booking-balances-card table{min-width:900px}#booking-balances-card .booking-pay-input{width:120px;min-width:90px;padding:7px}.booking-payment-status{font-weight:700}.booking-payment-status.is-paid{color:#10b981}.booking-payment-status.is-partial{color:#f59e0b}.booking-payment-status.is-pending{color:#ef4444}"; document.head.appendChild(style);
  }
  function renderBookingBalances() {
    const tbody = $("booking-balances-list"); if (!tbody) return;
    const bookings = readBookings(), members = readArray(MEMBER_KEY), seats = readArray("alamLibrarySeats"); tbody.replaceChildren();
    const active = bookings.filter(booking => booking.status !== "cancelled").sort((a, b) => Number(b.startAt) - Number(a.startAt));
    active.forEach(booking => {
      const member = members.find(item => String(item.id) === String(booking.memberId)), total = Math.max(0, Number(booking.amount) || 0), paid = paidAmount(booking), balance = Math.max(0, total - paid), seat = seats.find(item => Number(item.id) === Number(booking.seatId));
      booking.paidAmount = paid; booking.paymentStatus = paymentStatus(booking);
      const status = booking.paymentStatus === "paid" ? "Paid" : booking.paymentStatus === "partial" ? "Partially paid" : "Pending", row = document.createElement("tr");
      [member?.name || booking.name || "Member", seat ? `#${seat.id}` : `#${booking.seatId}`, `${new Date(Number(booking.startAt)).toLocaleString()} – ${new Date(Number(booking.endAt)).toLocaleString()}`, money(total), money(paid), money(balance)].forEach(value => { const td = document.createElement("td"); td.textContent = value; row.appendChild(td); });
      const statusCell = document.createElement("td"), badge = document.createElement("span"); badge.className = `booking-payment-status is-${booking.paymentStatus}`; badge.textContent = status; statusCell.appendChild(badge); row.appendChild(statusCell);
      const action = document.createElement("td");
      if (balance > 0) { const input = document.createElement("input"); input.className = "booking-pay-input"; input.type = "number"; input.min = "0.01"; input.step = "0.01"; input.max = String(balance); input.value = balance.toFixed(2); input.setAttribute("aria-label", `Payment amount for ${member?.name || booking.name || "member"}`); const button = document.createElement("button"); button.type = "button"; button.className = "small-btn"; button.textContent = "Record payment"; button.addEventListener("click", () => recordBookingPayment(booking.id, input.value)); action.append(input, button); }
      else action.textContent = "Settled";
      row.appendChild(action); tbody.appendChild(row);
    });
    localStorage.setItem(BOOKING_KEY, JSON.stringify(bookings)); $("booking-balances-empty")?.classList.toggle("hidden", active.length > 0); syncSeatStatus();
  }
  function syncSeatStatus() {
    const title = $("seat-detail-title"), panel = $("seat-member-details"); if (!title || !panel || panel.classList.contains("hidden")) return;
    const seat = Number(title.textContent.match(/#(\d+)/)?.[1]), booking = readBookings().filter(item => Number(item.seatId) === seat && item.status !== "cancelled").sort((a, b) => Number(b.startAt) - Number(a.startAt))[0]; if (!booking) return;
    const total = Number(booking.amount) || 0, paid = paidAmount(booking), balance = Math.max(0, total - paid), status = paymentStatus(booking), block = panel.querySelector(".seat-booking-summary"); if (!block) return;
    [["Payment status", status === "paid" ? "Paid" : status === "partial" ? "Partially paid" : "Pending"], ["Amount paid", money(paid)], ["Balance due", money(balance)]].forEach(([key, value]) => { let line = [...block.querySelectorAll("p")].find(p => p.textContent.startsWith(`${key}:`)); if (!line) { line = document.createElement("p"); block.appendChild(line); } line.replaceChildren(); const strong = document.createElement("strong"); strong.textContent = `${key}: `; line.append(strong, document.createTextNode(value)); });
  }
  function recordBookingPayment(id, rawAmount) {
    const amount = Number(rawAmount); if (!Number.isFinite(amount) || amount <= 0) return alert("Enter a payment amount greater than zero.");
    const bookings = readBookings(), booking = bookings.find(item => String(item.id) === String(id)); if (!booking) return;
    const total = Math.max(0, Number(booking.amount) || 0), paid = paidAmount(booking), balance = Math.max(0, total - paid); if (amount > balance + 0.00001) return alert(`Payment cannot exceed the remaining balance of ${money(balance)}.`);
    booking.paidAmount = paid + amount; booking.paymentStatus = paymentStatus(booking); booking.updatedAt = Date.now();
    const member = readArray(MEMBER_KEY).find(item => String(item.id) === String(booking.memberId)); addReceipt({ ...booking, name: member?.name || booking.name, phone: member?.phone || booking.phone }, amount, "Cash", "Seat booking balance payment");
    localStorage.setItem(BOOKING_KEY, JSON.stringify(bookings)); renderBookingBalances(); renderMonthlyCollection(); window.renderAll?.(); syncState(); window.dispatchEvent(new Event("bookingpaymentchange"));
  }
  function setupInitialPaymentField() {
    const block = $("member-booking-fields"); if (!block) return false;
    if (!$('m-booking-paid-now')) {
      const group = document.createElement("div"); group.className = "form-group"; group.innerHTML = '<label for="m-booking-paid-now">Amount paid now (₹)</label><input id="m-booking-paid-now" type="number" min="0" step="0.01" value="0"><small class="muted">Remaining amount appears in Seat booking balances.</small>';
      const statusGroup = $("m-booking-payment")?.closest(".form-group"); statusGroup ? statusGroup.before(group) : block.appendChild(group);
    }
    const status = $("m-booking-payment"), paid = $("m-booking-paid-now"), total = $("m-booking-amount"); if (!status || !paid || !total) return false;
    if (![...status.options].some(option => option.value === "partial")) { const option = new Option("Partially paid", "partial"); const pending = [...status.options].find(item => item.value === "pending"); pending ? pending.after(option) : status.add(option); }
    const updateStatus = () => { const amount = Number(paid.value) || 0, due = Number(total.value) || 0; paid.max = String(due); status.value = amount <= 0 ? "pending" : amount + 0.00001 >= due ? "paid" : "partial"; };
    if (paid.dataset.statusSync !== "true") { paid.dataset.statusSync = "true"; paid.addEventListener("input", updateStatus); total.addEventListener("input", updateStatus); status.addEventListener("change", () => { if (status.value === "paid") paid.value = total.value; else if (status.value === "pending") paid.value = "0"; else if ((Number(paid.value) || 0) <= 0 || Number(paid.value) >= Number(total.value)) paid.value = String(Math.max(0, Number(total.value) - 0.01)); updateStatus(); }); }
    const feeLabel = $("m-fee")?.closest(".form-group"); if (feeLabel) feeLabel.style.display = $("m-booking-type")?.value === "monthly" ? "" : "none";
    const type = $("m-booking-type"); if (type && type.dataset.feeVisibility !== "true") { type.dataset.feeVisibility = "true"; type.addEventListener("change", () => { const group = $("m-fee")?.closest(".form-group"); if (group) group.style.display = type.value === "monthly" ? "" : "none"; }); }
    return true;
  }
  function setupEditPayment() {
    document.addEventListener("click", event => {
      if (!event.target.closest(".edit-member")) return;
      setTimeout(() => { const memberId = Number($("m-id")?.value), booking = readBookings().find(item => Number(item.memberId) === memberId && item.status !== "cancelled"); if (!booking || !$("m-booking-paid-now")) return; $("m-booking-paid-now").value = String(paidAmount(booking)); $("m-booking-amount").value = String(Number(booking.amount) || 0); $("m-booking-payment").value = paymentStatus(booking); }, 30);
    });
  }
  function installInitialPaymentCapture() {
    document.addEventListener("submit", event => {
      if (event.target.id !== "add-member-card" || !$("m-booking-paid-now")) return;
      const total = Number($("m-booking-amount")?.value) || 0, paid = Number($("m-booking-paid-now").value) || 0, selectedStatus = $("m-booking-payment")?.value || "pending";
      if (paid < 0 || paid > total) { event.preventDefault(); event.stopImmediatePropagation(); alert(`Amount paid now must be between ₹0 and ${money(total)}.`); return; }
      if (selectedStatus === "partial" && !(paid > 0 && paid < total) || selectedStatus === "pending" && paid !== 0 || selectedStatus === "paid" && paid !== total) { event.preventDefault(); event.stopImmediatePropagation(); alert("Payment status must match the amount paid: Pending = ₹0, Partial = some amount, Paid = full amount."); return; }
      const memberId = Number($("m-id")?.value), name = $("m-name")?.value.trim(), selectedSeat = Number($("m-seat")?.value), type = $("m-booking-type")?.value, startAt = new Date($("m-booking-start")?.value).getTime(), createdBefore = readBookings().map(item => item.id), snapshot = { memberId, name, selectedSeat, type, startAt, total, requestedPaid: paid, createdBefore, at: Date.now() };
      const deadline = Date.now() + 30000, timer = setInterval(() => {
        const bookings = readBookings(), booking = bookings.find(item => item.status !== "cancelled" && Number(item.seatId) === selectedSeat && String(item.type) === type && Number(item.startAt) === startAt && Math.abs(Number(item.amount) - total) < 0.001 && (memberId ? String(item.memberId) === String(memberId) : item.name === name && !createdBefore.includes(item.id)));
        if (booking && (Number(booking.updatedAt || booking.createdAt || 0) >= snapshot.at - 5000 || !createdBefore.includes(booking.id))) {
          clearInterval(timer); const oldPaid = paidAmount(booking), nextPaid = Math.max(oldPaid, snapshot.requestedPaid); booking.paidAmount = nextPaid; booking.paymentStatus = paymentStatus(booking);
          if (nextPaid > oldPaid) addReceipt(booking, nextPaid - oldPaid, "Booking payment", "Initial payment recorded with member booking");
          localStorage.setItem(BOOKING_KEY, JSON.stringify(bookings)); renderBookingBalances(); renderMonthlyCollection(); window.renderAll?.(); syncState(); window.dispatchEvent(new Event("bookingpaymentchange"));
        } else if (Date.now() > deadline) clearInterval(timer);
      }, 150);
    }, true);
  }
  document.addEventListener("DOMContentLoaded", () => {
    ensureBalanceSection(); installInitialPaymentCapture(); setupEditPayment();
    const form = $("add-member-card"); if (form) new MutationObserver(setupInitialPaymentField).observe(form, { childList: true, subtree: true }); setupInitialPaymentField();
    renderBookingBalances(); renderMonthlyCollection(); $("collection-month")?.addEventListener("change", renderMonthlyCollection);
    const receipts = $("receipts-list"); if (receipts) new MutationObserver(renderMonthlyCollection).observe(receipts, { childList: true });
    window.addEventListener("storage", event => { if ([PAYMENT_KEY, BOOKING_KEY, MEMBER_KEY].includes(event.key)) { renderMonthlyCollection(); renderBookingBalances(); } });
    const detail = $("seat-detail"); if (detail) new MutationObserver(syncSeatStatus).observe(detail, { childList: true, subtree: true }); $("seat-grid")?.addEventListener("click", () => setTimeout(syncSeatStatus, 60));
    window.addEventListener("bookingpaymentchange", () => { renderBookingBalances(); renderMonthlyCollection(); syncSeatStatus(); });
  });
})();
