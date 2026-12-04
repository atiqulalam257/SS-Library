// Compact monthly collection dashboard: six-month picker, summarized totals,
// paginated payment-mode breakdown, and paginated collection rows.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments";
  const MONTH_COUNT = 6;
  const PAGE_SIZE = 25;
  const MODE_PAGE_SIZE = 10;
  let currentPage = 0;
  let currentModePage = 0;
  const byId = id => document.getElementById(id);
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthLabel = key => {
    const [year, month] = key.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  };
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  function readPayments() {
    try {
      const value = JSON.parse(localStorage.getItem(PAYMENT_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error("Could not read payment records", error);
      return [];
    }
  }
  function recentMonths() {
    const now = new Date();
    return Array.from({ length: MONTH_COUNT }, (_, offset) => monthKey(new Date(now.getFullYear(), now.getMonth() - offset, 1)));
  }
  function addCell(row, value, className = "") {
    const cell = document.createElement("td");
    cell.textContent = String(value ?? "-");
    if (className) cell.className = className;
    row.appendChild(cell);
  }
  function ensurePager(tableBody) {
    let pager = byId("collection-pagination");
    if (!pager) {
      pager = document.createElement("nav");
      pager.id = "collection-pagination";
      pager.className = "collection-pagination";
      pager.setAttribute("aria-label", "Monthly collection pages");
      const tableWrap = tableBody.closest(".table-wrap");
      if (tableWrap) tableWrap.insertAdjacentElement("afterend", pager);
    }
    return pager;
  }
  function ensureModePager(modeBox) {
    let pager = byId("collection-mode-pagination");
    if (!pager) {
      pager = document.createElement("nav");
      pager.id = "collection-mode-pagination";
      pager.className = "collection-pagination collection-mode-pagination";
      pager.setAttribute("aria-label", "Payment mode pages");
      modeBox.insertAdjacentElement("afterend", pager);
    }
    return pager;
  }
  function render() {
    const picker = byId("collection-month");
    const tbody = byId("collection-list");
    if (!picker || !tbody) return;

    const options = recentMonths();
    const selected = options.includes(picker.value) ? picker.value : options[0];
    picker.replaceChildren(...options.map(key => new Option(monthLabel(key), key)));
    picker.value = selected;

    const records = readPayments()
      .filter(payment => typeof payment.paymentDate === "string" && payment.paymentDate.slice(0, 7) === selected)
      .sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const total = records.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const members = new Set(records.map(payment => String(payment.memberId ?? payment.memberName ?? "")).filter(Boolean));
    const pageCount = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, pageCount - 1);
    const start = currentPage * PAGE_SIZE;

    const heading = byId("collection-heading");
    if (heading) heading.textContent = `Monthly Collection — ${monthLabel(selected)}`;
    const totalNode = byId("collection-total"); if (totalNode) totalNode.textContent = money(total);
    const countNode = byId("collection-count"); if (countNode) countNode.textContent = String(records.length);
    const membersNode = byId("collection-members"); if (membersNode) membersNode.textContent = String(members.size);

    const modesBox = byId("collection-modes");
    if (modesBox) {
      const modes = new Map();
      records.forEach(payment => {
        const mode = payment.mode || "Other";
        modes.set(mode, (modes.get(mode) || 0) + (Number(payment.amount) || 0));
      });
      const modeEntries = [...modes];
      const modePageCount = Math.max(1, Math.ceil(modeEntries.length / MODE_PAGE_SIZE));
      currentModePage = Math.min(currentModePage, modePageCount - 1);
      const modeStart = currentModePage * MODE_PAGE_SIZE;
      modesBox.replaceChildren();
      if (!modeEntries.length) {
        modesBox.textContent = "No collection recorded for this month.";
      } else {
        const title = document.createElement("strong");
        title.textContent = "Payment modes";
        modesBox.appendChild(title);
        modeEntries.slice(modeStart, modeStart + MODE_PAGE_SIZE).forEach(([mode, amount]) => {
          const chip = document.createElement("span");
          chip.className = "collection-mode-chip";
          chip.textContent = `${mode}: ${money(amount)}`;
          modesBox.appendChild(chip);
        });
      }

      const modePager = ensureModePager(modesBox);
      modePager.replaceChildren();
      modePager.classList.toggle("hidden", modeEntries.length <= MODE_PAGE_SIZE);
      if (modeEntries.length > MODE_PAGE_SIZE) {
        const previous = document.createElement("button");
        previous.type = "button";
        previous.className = "small-btn";
        previous.textContent = "Previous";
        previous.disabled = currentModePage === 0;
        previous.addEventListener("click", () => { currentModePage--; render(); });
        const status = document.createElement("span");
        status.className = "collection-page-status";
        status.textContent = `Payment modes ${modeStart + 1}–${Math.min(modeStart + MODE_PAGE_SIZE, modeEntries.length)} of ${modeEntries.length} · Page ${currentModePage + 1}/${modePageCount}`;
        const next = document.createElement("button");
        next.type = "button";
        next.className = "small-btn";
        next.textContent = "Next";
        next.disabled = currentModePage >= modePageCount - 1;
        next.addEventListener("click", () => { currentModePage++; render(); });
        modePager.append(previous, status, next);
      }
    }

    tbody.replaceChildren();
    const fragment = document.createDocumentFragment();
    records.slice(start, start + PAGE_SIZE).forEach(payment => {
      const row = document.createElement("tr");
      addCell(row, payment.paymentDate);
      addCell(row, payment.receiptNo || payment.id);
      addCell(row, payment.memberName || "Member");
      addCell(row, Array.isArray(payment.coveredMonths) ? payment.coveredMonths.join(", ") : `${payment.months || 0} month(s)`);
      addCell(row, payment.mode || "-");
      addCell(row, money(payment.amount), "amount-cell");
      const action = document.createElement("td");
      const receiptButton = document.createElement("button");
      receiptButton.type = "button";
      receiptButton.className = "small-btn";
      receiptButton.textContent = "Receipt";
      receiptButton.addEventListener("click", () => {
        if (typeof window.generateReceipt === "function") window.generateReceipt(payment);
      });
      action.appendChild(receiptButton);
      row.appendChild(action);
      fragment.appendChild(row);
    });
    tbody.appendChild(fragment);

    const empty = byId("collection-empty");
    if (empty) empty.classList.toggle("hidden", records.length > 0);
    const pager = ensurePager(tbody);
    pager.replaceChildren();
    pager.classList.toggle("hidden", records.length <= PAGE_SIZE);
    if (records.length > PAGE_SIZE) {
      const previous = document.createElement("button");
      previous.type = "button";
      previous.className = "small-btn";
      previous.textContent = "Previous";
      previous.disabled = currentPage === 0;
      previous.addEventListener("click", () => { currentPage--; render(); });
      const status = document.createElement("span");
      status.className = "collection-page-status";
      status.textContent = `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, records.length)} of ${records.length} · Page ${currentPage + 1}/${pageCount}`;
      const next = document.createElement("button");
      next.type = "button";
      next.className = "small-btn";
      next.textContent = "Next";
      next.disabled = currentPage >= pageCount - 1;
      next.addEventListener("click", () => { currentPage++; render(); });
      pager.append(previous, status, next);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const picker = byId("collection-month");
    if (!picker) return;
    picker.addEventListener("change", () => { currentPage = 0; currentModePage = 0; render(); });
    render();
    const receipts = byId("receipts-list");
    if (receipts) new MutationObserver(render).observe(receipts, { childList: true });
    window.addEventListener("storage", event => {
      if (event.key === PAYMENT_KEY) { currentPage = 0; currentModePage = 0; render(); }
    });
  });
})();
