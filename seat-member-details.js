// Member details for occupied seats. Kept separate from app.js so the existing
// admin layout and seat-assignment UI stay untouched.
(() => {
  const SEATS_KEY = "alamLibrarySeats";
  const MEMBERS_KEY = "alamLibraryMembers";
  const PAYMENTS_KEY = "alamLibraryPayments";
  const byId = id => document.getElementById(id);
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const currentMonth = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  };
  function readList(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error(`Unable to read ${key}`, error);
      return [];
    }
  }
  function appendValue(container, label, value, warning = false) {
    const item = document.createElement("div");
    item.className = `seat-member-detail-item${warning ? " seat-member-detail-alert" : ""}`;
    const labelNode = document.createElement("span");
    labelNode.className = "seat-member-detail-label";
    labelNode.textContent = label;
    const valueNode = document.createElement("strong");
    valueNode.textContent = String(value);
    item.append(labelNode, valueNode);
    container.appendChild(item);
  }
  function expiryFor(member) {
    if (member.expiryDate || member.validUntil || member.endDate) {
      const date = new Date(member.expiryDate || member.validUntil || member.endDate);
      if (!Number.isNaN(date.getTime())) return date;
    }
    if (!member.billingStart || !Array.isArray(member.paidMonths)) return null;
    const paid = new Set(member.paidMonths);
    let cursor = member.billingStart;
    let lastPaidMonth = null;
    for (let count = 0; count < 240 && paid.has(cursor); count++) {
      lastPaidMonth = cursor;
      const [year, month] = cursor.split("-").map(Number);
      const next = new Date(year, month, 1);
      cursor = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    }
    if (!lastPaidMonth) return null;
    const [year, month] = lastPaidMonth.split("-").map(Number);
    return new Date(year, month, 0, 23, 59, 59, 999);
  }
  function renderDetails(seatId) {
    const detail = byId("seat-detail");
    const summary = byId("seat-detail-member");
    const actions = byId("seat-detail-actions");
    if (!detail || !summary || !actions || detail.classList.contains("hidden")) return;

    let panel = byId("seat-member-details");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "seat-member-details";
      panel.className = "seat-member-detail-grid hidden";
      actions.insertAdjacentElement("beforebegin", panel);
    }
    panel.replaceChildren();

    const seats = readList(SEATS_KEY);
    const members = readList(MEMBERS_KEY);
    const seat = seats.find(item => Number(item.id) === Number(seatId));
    const member = seat?.memberId ? members.find(item => Number(item.id) === Number(seat.memberId)) : null;
    if (!member) {
      panel.classList.add("hidden");
      return;
    }

    panel.classList.remove("hidden");
    const monthlyFee = Number(member.monthlyFee ?? member.fee) || 0;
    const paidAmount = Number(member.paid) || 0;
    const payments = readList(PAYMENTS_KEY).filter(payment => Number(payment.memberId) === Number(member.id));
    const paidFromReceipts = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const paidMonths = Array.isArray(member.paidMonths) ? member.paidMonths : [];
    let dueAmount = Math.max(0, monthlyFee - paidAmount);
    if (member.billingStart) {
      const [startYear, startMonth] = member.billingStart.split("-").map(Number);
      const [endYear, endMonth] = currentMonth().split("-").map(Number);
      const dueMonths = [];
      let year = startYear, month = startMonth;
      while ((year < endYear || (year === endYear && month <= endMonth)) && dueMonths.length < 240) {
        dueMonths.push(`${year}-${String(month).padStart(2, "0")}`);
        if (++month > 12) { month = 1; year++; }
      }
      const paidSet = new Set(paidMonths);
      dueAmount = dueMonths.filter(value => !paidSet.has(value)).length * monthlyFee;
    }

    appendValue(panel, "Member", member.name || "-");
    appendValue(panel, "Phone", member.phone || "-");
    appendValue(panel, "Monthly fee", money(monthlyFee));
    appendValue(panel, "Fees paid", money(paidAmount || paidFromReceipts));
    appendValue(panel, "Paid months", paidMonths.length ? paidMonths.length : (payments.reduce((sum, payment) => sum + (Number(payment.months) || 0), 0)));
    appendValue(panel, "Remaining fees", money(dueAmount), dueAmount > 0);

    const expiry = expiryFor(member);
    if (!expiry) {
      appendValue(panel, "Membership expiry", "No paid-through date recorded", true);
      appendValue(panel, "Time left", "Not available", true);
    } else {
      const daysLeft = Math.ceil((expiry.getTime() - Date.now()) / 86400000);
      appendValue(panel, "Membership expiry", expiry.toLocaleDateString());
      appendValue(panel, "Time left", daysLeft < 0 ? `Expired ${Math.abs(daysLeft)} day(s) ago` : `${daysLeft} day(s) remaining`, daysLeft <= 7);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const grid = byId("seat-grid");
    if (!grid) return;
    // The existing app opens the seat detail from the button's click handler.
    // Run after it so the member/seat relationship is already selected and visible.
    grid.addEventListener("click", event => {
      const button = event.target.closest(".seat-btn");
      if (!button) return;
      window.setTimeout(() => renderDetails(button.dataset.id), 0);
    });
    const close = byId("btn-close-seat");
    if (close) close.addEventListener("click", () => {
      const panel = byId("seat-member-details");
      if (panel) panel.classList.add("hidden");
    });
  });
})();
