// Seat detail view and member-photo upload/delete integration.
(() => {
  const SEATS_KEY = "alamLibrarySeats";
  const MEMBERS_KEY = "alamLibraryMembers";
  const PAYMENTS_KEY = "alamLibraryPayments";
  const CAPACITY_KEY = "alamLibrarySeatCapacity";
  const PHOTO_LIMIT = 450 * 1024;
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
    if (!member) { panel.classList.add("hidden"); return; }
    panel.classList.remove("hidden");
    if (member.photoURL) {
      const photo = document.createElement("img");
      photo.className = "member-photo-detail";
      photo.src = member.photoURL;
      photo.alt = `${member.name || "Member"} photo`;
      photo.loading = "lazy";
      panel.appendChild(photo);
    }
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
      let year = sy, month = sm, dueCount = 0, count = 0;
      while ((year < ey || (year === ey && month <= em)) && count++ < 240) {
        if (!paidSet.has(`${year}-${String(month).padStart(2, "0")}`)) dueCount++;
        if (++month > 12) { month = 1; year++; }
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

  function addPhotoField() {
    const form = byId("add-member-card");
    const grid = form?.querySelector(".form-grid");
    if (!grid || byId("m-photo")) return;
    const group = document.createElement("div");
    group.className = "form-group member-photo-field";
    group.innerHTML = '<label for="m-photo">Member photo (optional)</label><input id="m-photo" type="file" accept="image/*" capture="environment"><small class="muted">A smaller JPEG copy (max ~450 KB) will be uploaded to Firebase Storage.</small><img id="m-photo-preview" class="member-photo-preview hidden" alt="Selected member photo preview"><small id="m-photo-status" class="muted" aria-live="polite"></small>';
    grid.appendChild(group);
    const input = byId("m-photo"), preview = byId("m-photo-preview");
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) { preview.classList.add("hidden"); preview.removeAttribute("src"); return; }
      if (!file.type.startsWith("image/")) { input.value = ""; alert("Choose an image file."); return; }
      if (file.size > 12 * 1024 * 1024) { input.value = ""; alert("Please choose a photo smaller than 12 MB."); return; }
      preview.src = URL.createObjectURL(file);
      preview.classList.remove("hidden");
    });
    const style = document.createElement("style");
    style.textContent = ".member-photo-field{grid-column:1/-1}.member-photo-preview{display:block;width:96px;height:96px;object-fit:cover;border-radius:12px;margin-top:8px;border:1px solid var(--border)}.member-photo-detail{width:76px;height:76px;object-fit:cover;border-radius:50%;border:2px solid var(--border);grid-column:1/-1}";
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
    for (let attempt = 0; attempt < 160; attempt++) {
      if (window.firebase?.apps?.length) break;
      await new Promise(resolve => setTimeout(resolve, 125));
    }
    if (!window.firebase?.apps?.length) throw new Error("Firebase is not initialized. Reload the page and try again.");
    if (typeof firebase.storage !== "function") await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage-compat.js");
    const app = firebase.app();
    return { storage: firebase.storage(app), db: firebase.firestore(app) };
  }
  function imageBlob(file) {
    return new Promise((resolve, reject) => {
      const image = new Image(), source = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(source);
        const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const qualities = [0.82, 0.72, 0.62, 0.52, 0.42];
        const tryQuality = index => canvas.toBlob(blob => {
          if (!blob) { reject(new Error("Could not compress this image.")); return; }
          if (blob.size <= PHOTO_LIMIT || index === qualities.length - 1) resolve(blob);
          else tryQuality(index + 1);
        }, "image/jpeg", qualities[index]);
        tryQuality(0);
      };
      image.onerror = () => { URL.revokeObjectURL(source); reject(new Error("Unable to read the selected photo.")); };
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
  async function removeStoredPhoto(storage, member) {
    try {
      if (member.photoPath) await storage.ref(member.photoPath).delete();
      else if (member.photoURL) await storage.refFromURL(member.photoURL).delete();
    } catch (error) {
      if (error.code !== "storage/object-not-found") console.warn("Could not remove member photo from Storage", error);
    }
  }
  function installPhotoSubmitHandler() {
    const form = byId("add-member-card");
    if (!form || form.dataset.photoHandlerInstalled) return;
    form.dataset.photoHandlerInstalled = "true";
    form.addEventListener("submit", async event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const file = byId("m-photo")?.files?.[0];
      if (!file) { window.saveMember(event); return; }
      const status = byId("m-photo-status"), submit = form.querySelector('button[type="submit"]');
      const previousLabel = submit?.textContent;
      if (submit) { submit.disabled = true; submit.textContent = "Compressing photo…"; }
      if (status) status.textContent = "Compressing image before upload…";
      let uploadedPath = null;
      try {
        const { storage, db } = await getFirebaseServices();
        const blob = await imageBlob(file);
        if (blob.size > PHOTO_LIMIT) throw new Error("Compressed image is still too large. Choose a smaller image.");
        const idInput = byId("m-id").value;
        const membersBefore = readList(MEMBERS_KEY);
        const memberId = idInput ? Number(idInput) : membersBefore.reduce((max, member) => Math.max(max, Number(member.id) || 0), 0) + 1;
        const existingMember = membersBefore.find(member => Number(member.id) === memberId);
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        uploadedPath = `member-photos/${memberId}/${fileName}`;
        if (submit) submit.textContent = "Uploading photo…";
        if (status) status.textContent = `Uploading compressed photo (${Math.ceil(blob.size / 1024)} KB)…`;
        const ref = storage.ref(uploadedPath);
        await ref.put(blob, { contentType: "image/jpeg", cacheControl: "private,max-age=3600" });
        const photoURL = await ref.getDownloadURL();
        const name = byId("m-name").value.trim();
        const phone = byId("m-phone").value.trim();
        const fee = Number(byId("m-fee").value);
        const chosenSeat = byId("m-seat").value;
        if (!name || !Number.isFinite(fee) || fee < 0) throw new Error("Enter a valid member name and monthly fee before saving.");
        const aadhaar = byId("m-aadhaar")?.value.replace(/\D/g, "") || "";
        if (aadhaar && aadhaar.length !== 12) throw new Error("Aadhaar must have exactly 12 digits or be left blank.");
        if (chosenSeat) {
          const seat = readList(SEATS_KEY).find(item => Number(item.id) === Number(chosenSeat));
          if (!seat || (seat.memberId && Number(seat.memberId) !== memberId)) throw new Error("That seat is no longer available. Choose another seat.");
        }
        if (submit) submit.textContent = "Saving member…";
        window.saveMember(event);
        const updatedMembers = readList(MEMBERS_KEY);
        const saved = updatedMembers.find(member => Number(member.id) === memberId);
        if (!saved || saved.name !== name || saved.phone !== phone || Number(saved.monthlyFee) !== fee) throw new Error("Member was not saved; check the form and try again.");
        saved.photoPath = uploadedPath;
        saved.photoURL = photoURL;
        localStorage.setItem(MEMBERS_KEY, JSON.stringify(updatedMembers));
        await saveCloudState(db);
        if (existingMember?.photoPath && existingMember.photoPath !== uploadedPath) await removeStoredPhoto(storage, existingMember);
        if (status) status.textContent = "Photo uploaded and member saved.";
      } catch (error) {
        console.error("Member photo upload/save failed", error);
        if (uploadedPath) {
          try { const { storage } = await getFirebaseServices(); await storage.ref(uploadedPath).delete(); } catch (cleanupError) { console.warn("Could not clean up incomplete photo upload", cleanupError); }
        }
        alert(error.message || "Could not upload member photo.");
        if (status) status.textContent = error.message || "Photo upload failed.";
      } finally {
        if (submit) { submit.disabled = false; submit.textContent = previousLabel || "Save Member"; }
      }
    }, true);
  }
  function installMemberDeleteHandler() {
    const list = byId("members-list");
    if (!list || list.dataset.photoDeleteInstalled) return;
    list.dataset.photoDeleteInstalled = "true";
    list.addEventListener("click", async event => {
      const button = event.target.closest(".remove-member");
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const row = button.closest("tr");
      const index = row ? [...list.children].indexOf(row) : -1;
      const members = readList(MEMBERS_KEY);
      const member = members[index];
      if (!member || !window.confirm(`Remove ${member.name}? Their seat and photo will be removed.`)) return;
      window.deleteMember(member.id);
      if (readList(MEMBERS_KEY).some(item => Number(item.id) === Number(member.id))) return;
      if (member.photoPath || member.photoURL) {
        try {
          const { storage, db } = await getFirebaseServices();
          await removeStoredPhoto(storage, member);
          await saveCloudState(db);
        } catch (error) {
          console.error("Member removed, but photo cleanup failed", error);
          alert("Member was removed, but the photo could not be deleted from Storage. Check Firebase Storage rules.");
        }
      }
    }, true);
  }
  function initialize() {
    const detailPanel = byId("seat-detail"), seatGrid = byId("seat-grid");
    if (detailPanel && seatGrid) {
      const observer = new MutationObserver(() => window.setTimeout(renderSeatDetails, 0));
      observer.observe(detailPanel, { attributes: true, attributeFilter: ["class"] });
      seatGrid.addEventListener("click", event => { if (event.target.closest(".seat-btn")) window.setTimeout(renderSeatDetails, 0); });
      byId("btn-close-seat")?.addEventListener("click", () => byId("seat-member-details")?.classList.add("hidden"));
    }
    addPhotoField();
    installPhotoSubmitHandler();
    installMemberDeleteHandler();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
