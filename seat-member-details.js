// Render member fee, membership, and masked Aadhaar details for occupied seats.
// This script is loaded after app.js and observes app.js's seat-detail updates.
(() => {
  const SEATS_KEY = "alamLibrarySeats";
  const MEMBERS_KEY = "alamLibraryMembers";
  const PAYMENTS_KEY = "alamLibraryPayments";
  const byId = id => document.getElementById(id);
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

  function readList(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error(`Unable to read ${key}`, error);
      return [];
    }
  }

  function addDetail(panel, label, value, warning = false) {
    const item = document.createElement("div");
    item.className = `seat-member-detail-item${warning ? " seat-member-detail-alert" : ""}`;
    const labelElement = document.createElement("span");
    labelElement.className = "seat-member-detail-label";
    labelElement.textContent = label;
    const valueElement = document.createElement("strong");
    valueElement.textContent = String(value);
    item.append(labelElement, valueElement);
    panel.appendChild(item);
  }

  function maskedAadhaar(value) {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length === 12 ? `XXXX XXXX ${digits.slice(-4)}` : "Not provided";
  }

  function getExpiry(member) {
    const explicit = member.expiryDate || member.validUntil || member.endDate;
    if (explicit) {
      const date = new Date(explicit);
      if (!Number.isNaN(date.getTime())) return date;
    }

    if (!member.billingStart || !Array.isArray(member.paidMonths)) return null;
    const paid = new Set(member.paidMonths);
    let cursor = member.billingStart;
    let lastPaid = null;

    for (let count = 0; count < 240 && paid.has(cursor); count++) {
      lastPaid = cursor;
      const [year, month] = cursor.split("-").map(Number);
      cursor = monthKey(new Date(year, month, 1));
    }

    if (!lastPaid) return null;
    const [year, month] = lastPaid.split("-").map(Number);
    return new Date(year, month, 0, 23, 59, 59, 999);
  }

  function renderSeatDetails() {
    const detailPanel = byId("seat-detail");
    const titleElement = byId("seat-detail-title");
    const actions = byId("seat-detail-actions");
    if (!detailPanel || !titleElement || !actions || detailPanel.classList.contains("hidden")) return;

    const seatMatch = titleElement.textContent.match(/#(\d+)/);
    if (!seatMatch) return;

    const seatId = Number(seatMatch[1]);
    const seat = readList(SEATS_KEY).find(item => Number(item.id) === seatId);
    const member = seat && seat.memberId != null
      ? readList(MEMBERS_KEY).find(item => String(item.id) === String(seat.memberId))
      : null;

    let panel = byId("seat-member-details");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "seat-member-details";
      panel.className = "seat-member-detail-grid";
      actions.insertAdjacentElement("beforebegin", panel);
    }

    panel.replaceChildren();
    if (!member) {
      panel.classList.add("hidden");
      return;
    }

    panel.classList.remove("hidden");

    const monthlyFee = Number(member.monthlyFee ?? member.fee) || 0;
    const payments = readList(PAYMENTS_KEY).filter(payment => String(payment.memberId) === String(member.id));
    const receiptPaid = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const paidAmount = Number(member.paid) || receiptPaid;
    const paidMonths = Array.isArray(member.paidMonths) ? member.paidMonths : [];

    let dueAmount = Math.max(0, monthlyFee - paidAmount);
    if (member.billingStart) {
      const [sy, sm] = member.billingStart.split("-").map(Number);
      const [ey, em] = monthKey().split("-").map(Number);
      const paidSet = new Set(paidMonths);
      let year = sy;
      let month = sm;
      let dueCount = 0;
      let count = 0;

      while ((year < ey || (year === ey && month <= em)) && count++ < 240) {
        const key = `${year}-${String(month).padStart(2, "0")}`;
        if (!paidSet.has(key)) dueCount++;
        if (++month > 12) {
          month = 1;
          year++;
        }
      }
      dueAmount = dueCount * monthlyFee;
    }

    addDetail(panel, "Member", member.name || "-");
    addDetail(panel, "Phone", member.phone || "-");
    addDetail(panel, "Aadhaar", maskedAadhaar(member.aadhaar));
    addDetail(panel, "Monthly fee", money(monthlyFee));
    addDetail(panel, "Fees paid", money(paidAmount));
    addDetail(panel, "Paid months", paidMonths.length || payments.reduce((sum, payment) => sum + (Number(payment.months) || 0), 0));
    addDetail(panel, "Remaining fees", money(dueAmount), dueAmount > 0);

    const expiry = getExpiry(member);
    if (!expiry) {
      addDetail(panel, "Membership expiry", "No paid-through date recorded", true);
      addDetail(panel, "Time left", "Not available", true);
    } else {
      const daysLeft = Math.ceil((expiry.getTime() - Date.now()) / 86400000);
      addDetail(panel, "Membership expiry", expiry.toLocaleDateString());
      addDetail(panel, "Time left", daysLeft < 0 ? `Expired ${Math.abs(daysLeft)} day(s) ago` : `${daysLeft} day(s) remaining`, daysLeft <= 7);
    }
  }

  function initialize() {
    const detailPanel = byId("seat-detail");
    const seatGrid = byId("seat-grid");

    if (!detailPanel || !seatGrid) return;

    const observer = new MutationObserver(() => window.setTimeout(renderSeatDetails, 0));
    observer.observe(detailPanel, { attributes: true, attributeFilter: ["class"] });

    seatGrid.addEventListener("click", event => {
      const button = event.target.closest(".seat-btn");
      if (button) window.setTimeout(renderSeatDetails, 0);
    });

    const closeButton = byId("btn-close-seat");
    if (closeButton) {
      closeButton.addEventListener("click", () => {
        const panel = byId("seat-member-details");
        if (panel) panel.classList.add("hidden");
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();
