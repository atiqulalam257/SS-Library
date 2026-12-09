// Paginate the recent receipt table in batches of 50.
// This file is loaded after app.js and replaces its default first-50-only renderer.
(() => {
  const PAGE_SIZE = 50;
  const PAYMENTS_KEY = "alamLibraryPayments";
  let currentPage = 0;
  const byId = id => document.getElementById(id);
  const escapeHtml = value => {
    const node = document.createElement("span");
    node.textContent = String(value ?? "");
    return node.innerHTML;
  };

  function payments() {
    try {
      const value = JSON.parse(localStorage.getItem(PAYMENTS_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error("Unable to load payment receipts", error);
      return [];
    }
  }

  function controlsFor(list) {
    let controls = byId("receipts-pagination");
    if (!controls) {
      controls = document.createElement("div");
      controls.id = "receipts-pagination";
      controls.className = "receipts-pagination";
      list.closest(".table-wrap").insertAdjacentElement("afterend", controls);
    }
    return controls;
  }

  function renderReceipts() {
    const list = byId("receipts-list");
    if (!list) return;

    const allPayments = payments();
    const pageCount = Math.max(1, Math.ceil(allPayments.length / PAGE_SIZE));
    currentPage = Math.min(Math.max(currentPage, 0), pageCount - 1);
    const start = currentPage * PAGE_SIZE;
    const shown = allPayments.slice(start, start + PAGE_SIZE);

    list.replaceChildren();
    shown.forEach(payment => {
      const row = document.createElement("tr");
      row.innerHTML = `<td>${escapeHtml(payment.receiptNo || payment.id)}</td><td>${escapeHtml(payment.memberName || "Member")}</td><td>${escapeHtml(payment.paymentDate || "-")}</td><td>₹${Number(payment.amount || 0).toLocaleString("en-IN")}</td><td>${escapeHtml(payment.mode || "-")}</td><td><button class="small-btn" type="button">Print</button></td>`;
      row.querySelector("button").addEventListener("click", () => {
        if (typeof window.generateReceipt === "function") window.generateReceipt(payment);
      });
      list.appendChild(row);
    });

    const controls = controlsFor(list);
    controls.replaceChildren();
    const previous = document.createElement("button");
    previous.type = "button";
    previous.className = "small-btn";
    previous.textContent = "Previous";
    previous.disabled = currentPage === 0;
    previous.addEventListener("click", () => { if (currentPage > 0) { currentPage--; renderReceipts(); } });

    const status = document.createElement("span");
    status.className = "receipts-page-status";
    status.textContent = allPayments.length
      ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, allPayments.length)} of ${allPayments.length} receipts · Page ${currentPage + 1} of ${pageCount}`
      : "No receipts yet";

    const next = document.createElement("button");
    next.type = "button";
    next.className = "small-btn";
    next.textContent = "Next";
    next.disabled = currentPage >= pageCount - 1;
    next.addEventListener("click", () => { if (currentPage < pageCount - 1) { currentPage++; renderReceipts(); } });

    controls.append(previous, status, next);
  }

  // Classic script function declarations in app.js are global; override the old
  // renderer, which previously sliced the array to 50 and had no way to page.
  window.renderReceipts = renderReceipts;
  document.addEventListener("DOMContentLoaded", () => {
    renderReceipts();
    window.addEventListener("storage", event => {
      if (event.key === PAYMENTS_KEY) { currentPage = 0; renderReceipts(); }
    });
  });
})();
