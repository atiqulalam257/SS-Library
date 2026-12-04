// Compact monthly collection dashboard: six-month picker, single-row summary,
// and efficient rendering of only the selected month's collection records.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments";
  const MONTH_COUNT = 6;
  const byId = id => document.getElementById(id);
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthLabel = key => {
    const [year, month] = key.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  };
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  function readPayments() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PAYMENT_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Could not read payment records", error);
      return [];
    }
  }
  function monthOptions() {
    const now = new Date();
    return Array.from({ length: MONTH_COUNT }, (_, offset) =>
      monthKey(new Date(now.getFullYear(), now.getMonth() - offset, 1))
    );
  }
  function textCell(row, value, className = "") {
    const cell = document.createElement("td");
    cell.textContent = String(value ?? "-");
    if (className) cell.className = className;
    row.appendChild(cell);
  }
  function render() {
    const picker = byId("collection-month");
    const tbody = byId("collection-list");
    if (!picker || !tbody) return;

    const options = monthOptions();
    const selected = options.includes(picker.value) ? picker.value : options[0];
    picker.replaceChildren(...options.map(key => new Option(monthLabel(key), key)));
    picker.value = selected;

    const records = readPayments()
      .filter(payment => typeof payment.paymentDate === "string" && payment.paymentDate.slice(0, 7) === selected)
      .sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const total = records.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const members = new Set(records.map(payment => String(payment.memberId ?? payment.memberName ?? "")).filter(Boolean));

    const heading = byId("collection-heading");
    if (heading) heading.textContent = `Monthly Collection — ${monthLabel(selected)}`;
    const totalNode = byId("collection-total"); if (totalNode) totalNode.textContent = money(total);
    const countNode = byId("collection-count"); if (countNode) countNode.textContent = String(records.length);
    const memberNode = byId("collection-members"); if (memberNode) memberNode.textContent = String(members.size);

    const modesBox = byId("collection-modes");
    if (modesBox) {
      const modes = new Map();
      records.forEach(payment => { const mode = payment.mode || "Other"; modes.set(mode, (modes.get(mode) || 0) + (Number(payment.amount) || 0)); });
      modesBox.replaceChildren();
      if (!modes.size) modesBox.textContent = "No collection recorded for this month.";
      else {
        const title = document.createElement("strong"); title.textContent = "Payment modes"; modesBox.appendChild(title);
        modes.forEach((amount, mode) => { const badge = document.createElement("span"); badge.className = "collection-mode-chip"; badge.textContent = `${mode}: ${money(amount)}`; modesBox.appendChild(badge); });
      }
    }

    tbody.replaceChildren();
    const fragment = document.createDocumentFragment();
    records.forEach(payment => {
      const row = document.createElement("tr");
      textCell(row, payment.paymentDate);
      textCell(row, payment.receiptNo || payment.id);
      textCell(row, payment.memberName || "Member");
      textCell(row, Array.isArray(payment.coveredMonths) ? payment.coveredMonths.join(", ") : `${payment.months || 0} month(s)`);
      textCell(row, payment.mode || "-");
      textCell(row, money(payment.amount), "amount-cell");
      const action = document.createElement("td");
      const button = document.createElement("button"); button.type = "button"; button.className = "small-btn"; button.textContent = "Receipt";
      button.addEventListener("click", () => { if (typeof window.generateReceipt === "function") window.generateReceipt(payment); });
      action.appendChild(button); row.appendChild(action); fragment.appendChild(row);
    });
    tbody.appendChild(fragment);
    const empty = byId("collection-empty"); if (empty) empty.classList.toggle("hidden", records.length > 0);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const picker = byId("collection-month");
    if (!picker) return;
    picker.addEventListener("change", render);
    render();
    const receipts = byId("receipts-list");
    if (receipts) new MutationObserver(render).observe(receipts, { childList: true });
    window.addEventListener("storage", event => { if (event.key === PAYMENT_KEY) render(); });
  });
})();
