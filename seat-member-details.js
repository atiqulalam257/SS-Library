// Member details, optional portrait/Aadhaar-card uploads, and Firebase Storage cleanup.
(() => {
  const SEATS_KEY = "alamLibrarySeats";
  const MEMBERS_KEY = "alamLibraryMembers";
  const PAYMENTS_KEY = "alamLibraryPayments";
  const CAPACITY_KEY = "alamLibrarySeatCapacity";
  const PHOTO_LIMIT = 50 * 1024;
  const byId = id => document.getElementById(id);
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

  function readList(key) {
    try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
    catch (error) { console.error(`Unable to read ${key}`, error); return []; }
  }
  function addDetail(panel, label, value, warning = false) {
    const item = document.createElement("div");
    item.className = `seat-member-detail-item${warning ? " seat-member-detail-alert" : ""}`;
    const labelElement = document.createElement("span"); labelElement.className = "seat-member-detail-label"; labelElement.textContent = label;
    const valueElement = document.createElement("strong"); valueElement.textContent = String(value);
    item.append(labelElement, valueElement); panel.appendChild(item);
  }
  function appendImageDetail(panel, label, url, alt, className) {
    if (!url) return;
    const item = document.createElement("div"); item.className = "seat-member-image-detail";
    const heading = document.createElement("span"); heading.className = "seat-member-detail-label"; heading.textContent = label;
    const link = document.createElement("a"); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.setAttribute("aria-label", `Open ${label}`);
    const image = document.createElement("img"); image.src = url; image.alt = alt; image.loading = "lazy"; image.className = className;
    link.appendChild(image); item.append(heading, link); panel.appendChild(item);
  }
  function getExpiry(member) {
    const explicit = member.expiryDate || member.validUntil || member.endDate;
    if (explicit) { const date = new Date(explicit); if (!Number.isNaN(date.getTime())) return date; }
    if (!member.billingStart || !Array.isArray(member.paidMonths)) return null;
    const paid = new Set(member.paidMonths); let cursor = member.billingStart, lastPaid = null;
    for (let count = 0; count < 240 && paid.has(cursor); count++) {
      lastPaid = cursor; const [year, month] = cursor.split("-").map(Number); cursor = monthKey(new Date(year, month, 1));
    }
    if (!lastPaid) return null;
    const [year, month] = lastPaid.split("-").map(Number); return new Date(year, month, 0, 23, 59, 59, 999);
  }
  function renderSeatDetails() {
    const detailPanel = byId("seat-detail"), title = byId("seat-detail-title"), actions = byId("seat-detail-actions");
    if (!detailPanel || !title || !actions || detailPanel.classList.contains("hidden")) return;
    const match = title.textContent.match(/#(\d+)/); if (!match) return;
    const seat = readList(SEATS_KEY).find(item => Number(item.id) === Number(match[1]));
    const member = seat && seat.memberId != null ? readList(MEMBERS_KEY).find(item => String(item.id) === String(seat.memberId)) : null;
    let panel = byId("seat-member-details");
    if (!panel) { panel = document.createElement("div"); panel.id = "seat-member-details"; panel.className = "seat-member-detail-grid"; actions.insertAdjacentElement("beforebegin", panel); }
    panel.replaceChildren();
    if (!member) { panel.classList.add("hidden"); return; }
    panel.classList.remove("hidden");
    appendImageDetail(panel, "Member photo", member.photoURL, `${member.name || "Member"} photo`, "member-photo-detail");
    appendImageDetail(panel, "Aadhaar card image", member.aadhaarCardURL, `${member.name || "Member"} Aadhaar card`, "aadhaar-card-detail");
    const monthlyFee = Number(member.monthlyFee ?? member.fee) || 0;
    const payments = readList(PAYMENTS_KEY).filter(payment => String(payment.memberId) === String(member.id));
    const receiptPaid = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const paidAmount = Number(member.paid) || receiptPaid;
    const paidMonths = Array.isArray(member.paidMonths) ? member.paidMonths : [];
    let dueAmount = Math.max(0, monthlyFee - paidAmount);
    if (member.billingStart) {
      const [sy, sm] = member.billingStart.split("-").map(Number), [ey, em] = monthKey().split("-").map(Number);
      const paidSet = new Set(paidMonths); let year = sy, month = sm, dueCount = 0, count = 0;
      while ((year < ey || (year === ey && month <= em)) && count++ < 240) {
        if (!paidSet.has(`${year}-${String(month).padStart(2, "0")}`)) dueCount++;
        if (++month > 12) { month = 1; year++; }
      }
      dueAmount = dueCount * monthlyFee;
    }
    addDetail(panel, "Member", member.name || "-");
    addDetail(panel, "Phone", member.phone || "-");
    addDetail(panel, "Monthly fee", money(monthlyFee));
    addDetail(panel, "Fees paid", money(paidAmount));
    addDetail(panel, "Paid months", paidMonths.length || payments.reduce((sum, payment) => sum + (Number(payment.months) || 0), 0));
    addDetail(panel, "Remaining fees", money(dueAmount), dueAmount > 0);
    const expiry = getExpiry(member);
    if (!expiry) { addDetail(panel, "Membership expiry", "No paid-through date recorded", true); addDetail(panel, "Time left", "Not available", true); }
    else { const daysLeft = Math.ceil((expiry.getTime() - Date.now()) / 86400000); addDetail(panel, "Membership expiry", expiry.toLocaleDateString()); addDetail(panel, "Time left", daysLeft < 0 ? `Expired ${Math.abs(daysLeft)} day(s) ago` : `${daysLeft} day(s) remaining`, daysLeft <= 7); }
  }
  function replaceAadhaarNumberField() {
    const oldInput = byId("m-aadhaar");
    if (!oldInput) return;
    const oldGroup = oldInput.closest(".form-group");
    const grid = oldGroup?.parentElement || byId("add-member-card")?.querySelector(".form-grid");
    if (!grid || byId("m-aadhaar-card")) return;
    // Keep an empty hidden input so existing edit-form code remains compatible; Aadhaar numbers are no longer collected.
    oldInput.value = ""; oldInput.type = "hidden"; oldInput.removeAttribute("required");
    if (oldGroup) oldGroup.remove();
    const group = document.createElement("div"); group.className = "form-group aadhaar-card-field";
    group.innerHTML = '<label for="m-aadhaar-card">Aadhaar card image (optional)</label><input id="m-aadhaar-card" type="file" accept="image/*" capture="environment"><small class="muted">Compressed to 50 KB or less before Firebase upload.</small><img id="m-aadhaar-preview" class="aadhaar-card-preview hidden" alt="Aadhaar card preview"><small id="aadhaar-upload-status" class="muted" aria-live="polite"></small>';
    grid.appendChild(group);
    byId("m-aadhaar-card").addEventListener("change", () => {
      const file = byId("m-aadhaar-card").files?.[0], preview = byId("m-aadhaar-preview");
      if (!file) { preview.classList.add("hidden"); preview.removeAttribute("src"); return; }
      if (!file.type.startsWith("image/")) { byId("m-aadhaar-card").value = ""; alert("Choose an image file for the Aadhaar card."); return; }
      if (file.size > 12 * 1024 * 1024) { byId("m-aadhaar-card").value = ""; alert("Choose an image smaller than 12 MB."); return; }
      preview.src = URL.createObjectURL(file); preview.classList.remove("hidden");
    });
    const style = document.createElement("style");
    style.textContent = ".aadhaar-card-field{grid-column:1/-1}.aadhaar-card-preview{display:block;max-width:min(100%,360px);max-height:180px;object-fit:contain;object-position:left center;margin-top:8px;border:1px solid var(--border);border-radius:8px}.seat-member-image-detail{display:flex;flex-direction:column;gap:6px;min-width:0}.seat-member-image-detail a{display:block}.member-photo-detail{width:82px;height:82px;object-fit:cover;border-radius:50%;border:2px solid var(--border)}.aadhaar-card-detail{display:block;width:100%;max-width:320px;max-height:190px;object-fit:contain;object-position:left center;border-radius:8px;border:1px solid var(--border)}";
    document.head.appendChild(style);
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) { if (window.firebase?.storage) resolve(); else { existing.addEventListener("load", resolve, { once: true }); existing.addEventListener("error", reject, { once: true }); } return; }
      const script = document.createElement("script"); script.src = src; script.onload = resolve; script.onerror = reject; document.head.appendChild(script);
    });
  }
  async function getFirebaseServices() {
    for (let attempt = 0; attempt < 160; attempt++) { if (window.firebase?.apps?.length) break; await new Promise(resolve => setTimeout(resolve, 125)); }
    if (!window.firebase?.apps?.length) throw new Error("Firebase is not initialized. Reload the page and try again.");
    if (typeof firebase.storage !== "function") await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage-compat.js");
    const app = firebase.app(); return { storage: firebase.storage(app), db: firebase.firestore(app) };
  }
  function compressTo50Kb(file) {
    return new Promise((resolve, reject) => {
      const image = new Image(), source = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(source); let maxSide = 1200;
        const tryDimensions = () => {
          const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const qualities = [0.86, 0.78, 0.70, 0.62, 0.54, 0.46, 0.38, 0.30, 0.24, 0.18];
          const tryQuality = index => canvas.toBlob(blob => {
            if (!blob) { reject(new Error("Could not compress this image.")); return; }
            if (blob.size <= PHOTO_LIMIT) { resolve(blob); return; }
            if (index + 1 < qualities.length) { tryQuality(index + 1); return; }
            if (maxSide <= 96) { reject(new Error("Could not compress this image to 50 KB. Please choose a simpler or smaller image.")); return; }
            maxSide = Math.max(96, Math.floor(maxSide * 0.75)); tryDimensions();
          }, "image/jpeg", qualities[index]);
          tryQuality(0);
        };
        tryDimensions();
      };
      image.onerror = () => { URL.revokeObjectURL(source); reject(new Error("Unable to read the selected image.")); };
      image.src = source;
    });
  }
  async function saveCloudState(db) {
    const state = {};
    [SEATS_KEY, MEMBERS_KEY, "alamLibraryAdminPin", CAPACITY_KEY, PAYMENTS_KEY].forEach(key => {
      try { state[key] = JSON.parse(localStorage.getItem(key) || (key === CAPACITY_KEY ? "500" : key === "alamLibraryAdminPin" ? '"1234"' : "[]")); }
      catch { state[key] = key === CAPACITY_KEY ? 500 : key === "alamLibraryAdminPin" ? "1234" : []; }
    });
    await db.collection("libraries").doc("ss-library").collection("state").doc("current").set({ ...state, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  }
  async function removeStoredObject(storage, path, url) {
    try { if (path) await storage.ref(path).delete(); else if (url) await storage.refFromURL(url).delete(); }
    catch (error) { if (error.code !== "storage/object-not-found") throw error; }
  }
  function selectedFiles() { return { portrait: byId("m-photo")?.files?.[0] || null, aadhaar: byId("m-aadhaar-card")?.files?.[0] || null }; }
  function interceptMemberSubmit() {
    document.addEventListener("submit", async event => {
      if (event.target.id !== "add-member-card") return;
      const files = selectedFiles();
      if (!files.portrait && !files.aadhaar) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const form = event.target, status = byId("aadhaar-upload-status"), submit = form.querySelector('button[type="submit"]'), originalLabel = submit?.textContent;
      if (submit) { submit.disabled = true; submit.textContent = "Compressing images…"; }
      if (status) status.textContent = "Compressing selected images to 50 KB or less…";
      const uploaded = [];
      try {
        const { storage, db } = await getFirebaseServices();
        const idInput = byId("m-id").value, before = readList(MEMBERS_KEY);
        const memberId = idInput ? Number(idInput) : before.reduce((max, member) => Math.max(max, Number(member.id) || 0), 0) + 1;
        const oldMember = before.find(member => Number(member.id) === memberId) || {};
        const name = byId("m-name").value.trim(), phone = byId("m-phone").value.trim(), fee = Number(byId("m-fee").value), chosenSeat = byId("m-seat").value;
        if (!name || !Number.isFinite(fee) || fee < 0) throw new Error("Enter a valid member name and monthly fee before saving.");
        if (chosenSeat) { const seat = readList(SEATS_KEY).find(item => Number(item.id) === Number(chosenSeat)); if (!seat || (seat.memberId && Number(seat.memberId) !== memberId)) throw new Error("That seat is no longer available. Choose another seat."); }
        const uploads = [];
        if (files.portrait) uploads.push({ kind: "portrait", file: files.portrait, oldPath: oldMember.photoPath, oldURL: oldMember.photoURL });
        if (files.aadhaar) uploads.push({ kind: "aadhaar", file: files.aadhaar, oldPath: oldMember.aadhaarCardPath, oldURL: oldMember.aadhaarCardURL });
        const replacements = {};
        for (const upload of uploads) {
          if (status) status.textContent = `Compressing ${upload.kind === "aadhaar" ? "Aadhaar card" : "member photo"}…`;
          const blob = await compressTo50Kb(upload.file);
          if (blob.size > PHOTO_LIMIT) throw new Error("Each image must be compressed to 50 KB or less.");
          const path = `member-photos/${memberId}/${upload.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
          if (submit) submit.textContent = "Uploading images…";
          if (status) status.textContent = `Uploading ${upload.kind === "aadhaar" ? "Aadhaar card" : "member photo"} (${Math.ceil(blob.size / 1024)} KB)…`;
          const ref = storage.ref(path); await ref.put(blob, { contentType: "image/jpeg", cacheControl: "private,max-age=3600" });
          const url = await ref.getDownloadURL(); uploaded.push({ path, oldPath: upload.oldPath, oldURL: upload.oldURL });
          if (upload.kind === "aadhaar") { replacements.aadhaarCardPath = path; replacements.aadhaarCardURL = url; }
          else { replacements.photoPath = path; replacements.photoURL = url; }
        }
        if (submit) submit.textContent = "Saving member…";
        window.saveMember(event);
        const updated = readList(MEMBERS_KEY), saved = updated.find(member => Number(member.id) === memberId);
        if (!saved || saved.name !== name || saved.phone !== phone || Number(saved.monthlyFee) !== fee) throw new Error("Member was not saved; check the form and try again.");
        delete saved.aadhaar;
        Object.assign(saved, replacements);
        localStorage.setItem(MEMBERS_KEY, JSON.stringify(updated));
        await saveCloudState(db);
        for (const item of uploaded) await removeStoredObject(storage, item.oldPath, item.oldURL);
        if (status) status.textContent = "Member details and selected images saved.";
      } catch (error) {
        console.error("Member image upload/save failed", error);
        try { const { storage } = await getFirebaseServices(); for (const item of uploaded) await storage.ref(item.path).delete(); } catch (cleanupError) { console.warn("Could not clean up incomplete image upload", cleanupError); }
        alert(error.message || "Could not save member images.");
        if (status) status.textContent = error.message || "Image upload failed.";
      } finally { if (submit) { submit.disabled = false; submit.textContent = originalLabel || "Save Member"; } }
    }, true);
  }
  function interceptMemberDelete() {
    document.addEventListener("click", async event => {
      const button = event.target.closest("#members-list .remove-member"); if (!button) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const list = byId("members-list"), row = button.closest("tr"), index = row ? [...list.children].indexOf(row) : -1, member = readList(MEMBERS_KEY)[index];
      if (!member || !window.confirm(`Remove ${member.name}? Their seat, member photo, and Aadhaar card image will be removed.`)) return;
      window.deleteMember(member.id);
      if (readList(MEMBERS_KEY).some(item => Number(item.id) === Number(member.id))) return;
      try {
        const { storage, db } = await getFirebaseServices();
        await Promise.all([removeStoredObject(storage, member.photoPath, member.photoURL), removeStoredObject(storage, member.aadhaarCardPath, member.aadhaarCardURL)]);
        await saveCloudState(db);
      } catch (error) { console.error("Member removed, but image cleanup failed", error); alert("Member was removed, but an image could not be deleted from Storage. Check Firebase Storage rules."); }
    }, true);
  }
  function initialize() {
    const detailPanel = byId("seat-detail"), seatGrid = byId("seat-grid");
    if (detailPanel && seatGrid) {
      const observer = new MutationObserver(() => window.setTimeout(renderSeatDetails, 0)); observer.observe(detailPanel, { attributes: true, attributeFilter: ["class"] });
      seatGrid.addEventListener("click", event => { if (event.target.closest(".seat-btn")) window.setTimeout(renderSeatDetails, 0); });
      byId("btn-close-seat")?.addEventListener("click", () => byId("seat-member-details")?.classList.add("hidden"));
    }
    replaceAadhaarNumberField(); interceptMemberSubmit(); interceptMemberDelete();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
