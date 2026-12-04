// Monthly collection dashboard widget. Collection month is based on payment date, not fee coverage months.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments";
  const byId = id => document.getElementById(id);
  const formatMoney = amount => `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const localMonth = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const readPayments = () => {
    try {
      const value = JSON.parse(localStorage.getItem(PAYMENT_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };
  const monthName = key => {
    if (!/^\d{4}-\d{2}$/.test(key)) return key;
    const [year, month] = key.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  };

  function renderMonthlyCollection() {
    const monthInput = byId("collection-month");
    const tbody = byId("collection-list");
    if (!monthInput || !tbody) return;
    if (!monthInput.value) monthInput.value = localMonth();

    const selectedMonth = monthInput.value;
    const records = readPayments()
      .filter(payment => typeof payment.paymentDate === "string" && payment.paymentDate.slice(0, 7) === selectedMonth)
      .sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const total = records.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const paidMembers = new Set(records.map(payment => String(payment.memberId ?? payment.memberName ?? "")).filter(Boolean));

    byId("collection-heading").textContent = `Monthly Collection — ${monthName(selectedMonth)}`;
    byId("collection-total").textContent = formatMoney(total);
    byId("collection-count").textContent = String(records.length);
    byId("collection-members").textContent = String(paidMembers.size);

    const modes = new Map();
    records.forEach(payment => {
      const mode = payment.mode || "Other";
      modes.set(mode, (modes.get(mode) || 0) + (Number(payment.amount) || 0));
    });
    const modesContainer = byId("collection-modes");
    modesContainer.replaceChildren();
    if (modes.size) {
      const title = document.createElement("strong");
      title.textContent = "By payment mode: ";
      modesContainer.appendChild(title);
      [...modes.entries()].forEach(([mode, amount], index) => {
        if (index) modesContainer.appendChild(document.createTextNode(" · "));
        const item = document.createElement("span");
        item.textContent = `${mode}: ${formatMoney(amount)}`;
        modesContainer.appendChild(item);
      });
    } else {
      modesContainer.textContent = "No collection recorded for this month yet.";
    }

    tbody.replaceChildren();
    records.forEach(payment => {
      const row = document.createElement("tr");
      const values = [payment.paymentDate || "-", payment.receiptNo || payment.id || "-", payment.memberName || "Member", Array.isArray(payment.coveredMonths) ? payment.coveredMonths.join(", ") : `${payment.months || 0} month(s)`, payment.mode || "-", formatMoney(payment.amount)];
      values.forEach((value, index) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        if (index === 5) cell.className = "amount-cell";
        row.appendChild(cell);
      });
      const actionCell = document.createElement("td");
      const printButton = document.createElement("button");
      printButton.type = "button";
      printButton.className = "small-btn";
      printButton.textContent = "Receipt";
      printButton.addEventListener("click", () => {
        if (typeof window.generateReceipt === "function") window.generateReceipt(payment);
        else window.print();
      });
      actionCell.appendChild(printButton);
      row.appendChild(actionCell);
      tbody.appendChild(row);
    });
    byId("collection-empty").classList.toggle("hidden", records.length > 0);
  }

  document.addEventListener("DOMContentLoaded", () => {
    byId("collection-month").value = localMonth();
    byId("collection-month").addEventListener("change", renderMonthlyCollection);
    renderMonthlyCollection();

    // Existing app saves records to localStorage in the same tab, which does not fire a storage event.
    // Observe the existing recent-receipts table so the widget refreshes immediately after a payment.
    const receiptList = byId("receipts-list");
    if (receiptList) new MutationObserver(renderMonthlyCollection).observe(receiptList, { childList: true });
    window.addEventListener("storage", event => {
      if (event.key === PAYMENT_KEY) renderMonthlyCollection();
    });
  });
})();
