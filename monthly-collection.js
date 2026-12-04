// Monthly collection dashboard and booked-seat member details.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments";
  const MONTHS_IN_PICKER = 6;
  const byId = id => document.getElementById(id);
  const money = amount => `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthName = key => { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }); };
  function readLocalArray(key) { try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } }
  function readPayments() { return readLocalArray(PAYMENT_KEY); }
  function recentMonths() { const now = new Date(); return Array.from({ length: MONTHS_IN_PICKER }, (_, index) => monthKey(new Date(now.getFullYear(), now.getMonth() - index, 1))); }

  function renderMonthlyCollection() {
    const picker = byId("collection-month"), tbody = byId("collection-list"); if (!picker || !tbody) return;
    const payments = readPayments(), months = recentMonths(), oldSelection = picker.value;
    picker.replaceChildren(); months.forEach(month => picker.add(new Option(monthName(month), month)));
    picker.value = months.includes(oldSelection) ? oldSelection : months[0];
    const selected = picker.value;
    const records = payments.filter(payment => typeof payment.paymentDate === "string" && payment.paymentDate.slice(0, 7) === selected).sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const total = records.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0), paidMembers = new Set(records.map(payment => String(payment.memberId ?? payment.memberName ?? "")).filter(Boolean));
    byId("collection-heading").textContent = `Monthly Collection — ${monthName(selected)}`; byId("collection-total").textContent = money(total); byId("collection-count").textContent = String(records.length); byId("collection-members").textContent = String(paidMembers.size);
    const modes = new Map(); records.forEach(payment => { const mode = payment.mode || "Other"; modes.set(mode, (modes.get(mode) || 0) + (Number(payment.amount) || 0)); }); const modeBox = byId("collection-modes"); modeBox.replaceChildren();
    if (modes.size) { const title = document.createElement("strong"); title.textContent = "By payment mode: "; modeBox.appendChild(title); [...modes].forEach(([mode, amount], index) => { if (index) modeBox.appendChild(document.createTextNode(" · ")); const label = document.createElement("span"); label.textContent = `${mode}: ${money(amount)}`; modeBox.appendChild(label); }); } else modeBox.textContent = "No collection recorded for this month yet.";
    tbody.replaceChildren(); records.forEach(payment => {
      const row = document.createElement("tr"), values = [payment.paymentDate || "-", payment.receiptNo || payment.id || "-", payment.memberName || "Member", Array.isArray(payment.coveredMonths) ? payment.coveredMonths.join(", ") : `${payment.months || 0} month(s)`, payment.mode || "-", money(payment.amount)];
      values.forEach((value, index) => { const cell = document.createElement("td"); cell.textContent = value; if (index === 5) cell.className = "amount-cell"; row.appendChild(cell); });
      const action = document.createElement("td"), button = document.createElement("button"); button.type = "button"; button.className = "small-btn"; button.textContent = "Receipt"; button.addEventListener("click", () => { if (typeof window.generateReceipt === "function") window.generateReceipt(payment); }); action.appendChild(button); row.appendChild(action); tbody.appendChild(row);
    });
    byId("collection-empty").classList.toggle("hidden", records.length > 0);
  }

  function remainingMembership(member) {
    const explicitExpiry = member.expiryDate || member.validUntil || member.endDate;
    let expiry = explicitExpiry ? new Date(explicitExpiry) : null;
    if ((!expiry || Number.isNaN(expiry.getTime())) && Array.isArray(member.paidMonths) && member.billingStart) {
      const paid = new Set(member.paidMonths), start = member.billingStart;
      let cursor = start, lastPaid = null;
      for (let count = 0; count < 240 && paid.has(cursor); count++) {
        lastPaid = cursor;
        const [year, month] = cursor.split("-").map(Number);
        cursor = monthKey(new Date(year, month, 1));
      }
      if (lastPaid) { const [year, month] = lastPaid.split("-").map(Number); expiry = new Date(year, month, 0, 23, 59, 59, 999); }
    }
    if (!expiry || Number.isNaN(expiry.getTime())) return { expiryText: "Not recorded", remainingText: "Not recorded", expired: false };
    const days = Math.ceil((expiry.getTime() - Date.now()) / 86400000);
    return { expiryText: expiry.toLocaleDateString(), remainingText: days < 0 ? `Expired ${Math.abs(days)} day(s) ago` : `${days} day(s) remaining`, expired: days <= 7 };
  }

  function appendDetailItem(container, label, value, alert = false) {
    const item = document.createElement("div"), name = document.createElement("span"), text = document.createElement("strong");
    item.className = `seat-member-detail-item${alert ? " seat-member-detail-alert" : ""}`; name.className = "seat-member-detail-label"; name.textContent = label; text.textContent = String(value); item.append(name, text); container.appendChild(item);
  }

  function renderBookedSeatDetails(seatId) {
    const seats = readLocalArray("alamLibrarySeats"), members = readLocalArray("alamLibraryMembers");
    const seat = seats.find(item => Number(item.id) === Number(seatId));
    const member = seat?.memberId ? members.find(item => Number(item.id) === Number(seat.memberId)) : null;
    const summary = byId("seat-detail-member"); if (!summary) return;
    let details = byId("seat-detail-member-info");
    if (!details) { details = document.createElement("div"); details.id = "seat-detail-member-info"; details.className = "seat-member-detail-grid"; summary.insertAdjacentElement("afterend", details); }
    details.replaceChildren();
    if (!member) { details.classList.add("hidden"); return; }
    details.classList.remove("hidden");
    const monthlyFee = Number(member.monthlyFee ?? member.fee) || 0, paidAmount = Number(member.paid) || 0;
    const paidMonths = Array.isArray(member.paidMonths) ? member.paidMonths.length : null;
    let dueAmount;
    if (Array.isArray(member.paidMonths) && member.billingStart) {
      const start = member.billingStart, now = monthKey(), [sy, sm] = start.split("-").map(Number), [ey, em] = now.split("-").map(Number), months = [];
      let year = sy, month = sm;
      while ((year < ey || (year === ey && month <= em)) && months.length < 240) { months.push(`${year}-${String(month).padStart(2, "0")}`); if (++month > 12) { month = 1; year++; } }
      const paidSet = new Set(member.paidMonths); dueAmount = months.filter(value => !paidSet.has(value)).length * monthlyFee;
    } else dueAmount = Math.max(0, monthlyFee - paidAmount);
    const term = remainingMembership(member);
    appendDetailItem(details, "Member", member.name || "-");
    appendDetailItem(details, "Phone", member.phone || "-");
    appendDetailItem(details, "Monthly fee", money(monthlyFee));
    appendDetailItem(details, "Fees paid", money(paidAmount));
    if (paidMonths !== null) appendDetailItem(details, "Paid months", String(paidMonths));
    appendDetailItem(details, "Remaining fees", money(dueAmount), dueAmount > 0);
    appendDetailItem(details, "Membership expires", term.expiryText, term.expired);
    appendDetailItem(details, "Time left", term.remainingText, term.expired);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const picker = byId("collection-month");
    if (picker) { picker.addEventListener("change", renderMonthlyCollection); renderMonthlyCollection(); }
    const receipts = byId("receipts-list"); if (receipts) new MutationObserver(renderMonthlyCollection).observe(receipts, { childList: true });
    window.addEventListener("storage", event => { if (event.key === PAYMENT_KEY) renderMonthlyCollection(); });
    const grid = byId("seat-grid");
    if (grid) grid.addEventListener("click", event => { const button = event.target.closest(".seat-btn"); if (button) renderBookedSeatDetails(button.dataset.id); });
    const closeSeat = byId("btn-close-seat"); if (closeSeat) closeSeat.addEventListener("click", () => { const details = byId("seat-detail-member-info"); if (details) details.classList.add("hidden"); });
  });
})();
