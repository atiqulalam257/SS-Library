// Rolling retention for payment/receipt history. Keep the current calendar month plus
// the previous 11 months. Member fee coverage data is intentionally retained because
// it is required to calculate membership expiry and outstanding dues correctly.
(() => {
  const PAYMENT_KEY = "alamLibraryPayments";
  const RETENTION_MONTHS = 12;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  function cutoffMonth() {
    const now = new Date();
    return monthKey(new Date(now.getFullYear(), now.getMonth() - (RETENTION_MONTHS - 1), 1));
  }
  function prunePayments(records) {
    if (!Array.isArray(records)) return [];
    const cutoff = cutoffMonth();
    return records.filter(payment => {
      // Preserve legacy/unknown-date records rather than silently deleting them.
      if (!payment || typeof payment.paymentDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(payment.paymentDate)) return true;
      return payment.paymentDate.slice(0, 7) >= cutoff;
    });
  }
  function pruneStoredPayments() {
    try {
      const raw = localStorage.getItem(PAYMENT_KEY);
      if (raw === null) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const retained = prunePayments(parsed);
      if (retained.length !== parsed.length) localStorage.setItem(PAYMENT_KEY, JSON.stringify(retained));
    } catch (error) {
      console.warn("Could not apply payment-history retention:", error);
    }
  }

  // Wrap the existing app persistence function so each new payment also applies retention.
  if (typeof window.savePayments === "function") {
    const savePayments = window.savePayments;
    window.savePayments = records => savePayments(prunePayments(records));
  }

  pruneStoredPayments();
  document.addEventListener("DOMContentLoaded", () => {
    // Refresh lists after old receipt rows are removed from local storage.
    if (typeof window.renderAll === "function") window.renderAll();
    window.addEventListener("storage", event => {
      if (event.key === PAYMENT_KEY) pruneStoredPayments();
    });
  });
})();
