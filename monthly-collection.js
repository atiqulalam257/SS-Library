// Monthly collection dashboard: payment month is based on the payment date.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments";
  const MONTHS_IN_PICKER = 6;
  const byId = id => document.getElementById(id);
  const money = amount => `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthName = key => { const [year, month] = key.split("-").map(Number); return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }); };
  function readPayments() { try { const value = JSON.parse(localStorage.getItem(PAYMENT_KEY) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } }
  function recentMonths() {
    const now = new Date();
    return Array.from({ length: MONTHS_IN_PICKER }, (_, index) => monthKey(new Date(now.getFullYear(), now.getMonth() - index, 1)));
  }
  function renderMonthlyCollection() {
    const picker = byId("collection-month"), tbody = byId("collection-list"); if (!picker || !tbody) return;
    const payments = readPayments(), months = recentMonths(), oldSelection = picker.value;
    picker.replaceChildren();
    months.forEach(month => picker.add(new Option(monthName(month), month)));
    picker.value = months.includes(oldSelection) ? oldSelection : months[0];
    const selected = picker.value;
    const records = payments.filter(payment => typeof payment.paymentDate === "string" && payment.paymentDate.slice(0, 7) === selected).sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const total = records.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0), memberIds = new Set(records.map(payment => String(payment.memberId ?? payment.memberName ?? "")).filter(Boolean));
    byId("collection-heading").textContent = `Monthly Collection — ${monthName(selected)}`; byId("collection-total").textContent = money(total); byId("collection-count").textContent = String(records.length); byId("collection-members").textContent = String(memberIds.size);
    const modes = new Map(); records.forEach(payment => { const mode = payment.mode || "Other"; modes.set(mode, (modes.get(mode) || 0) + (Number(payment.amount) || 0)); }); const modeBox = byId("collection-modes"); modeBox.replaceChildren();
    if (modes.size) { const title = document.createElement("strong"); title.textContent = "By payment mode: "; modeBox.appendChild(title); [...modes].forEach(([mode, amount], index) => { if (index) modeBox.appendChild(document.createTextNode(" · ")); const label = document.createElement("span"); label.textContent = `${mode}: ${money(amount)}`; modeBox.appendChild(label); }); } else modeBox.textContent = "No collection recorded for this month yet.";
    tbody.replaceChildren(); records.forEach(payment => {
      const row = document.createElement("tr"), values = [payment.paymentDate || "-", payment.receiptNo || payment.id || "-", payment.memberName || "Member", Array.isArray(payment.coveredMonths) ? payment.coveredMonths.join(", ") : `${payment.months || 0} month(s)`, payment.mode || "-", money(payment.amount)];
      values.forEach((value, index) => { const cell = document.createElement("td"); cell.textContent = value; if (index === 5) cell.className = "amount-cell"; row.appendChild(cell); });
      const action = document.createElement("td"), button = document.createElement("button"); button.type = "button"; button.className = "small-btn"; button.textContent = "Receipt"; button.addEventListener("click", () => { if (typeof window.generateReceipt === "function") window.generateReceipt(payment); }); action.appendChild(button); row.appendChild(action); tbody.appendChild(row);
    });
    byId("collection-empty").classList.toggle("hidden", records.length > 0);
  }
  document.addEventListener("DOMContentLoaded", () => {
    const picker = byId("collection-month"); if (!picker) return;
    picker.addEventListener("change", renderMonthlyCollection); renderMonthlyCollection();
    const receipts = byId("receipts-list"); if (receipts) new MutationObserver(renderMonthlyCollection).observe(receipts, { childList: true });
    window.addEventListener("storage", event => { if (event.key === PAYMENT_KEY) renderMonthlyCollection(); });
  });
})();
