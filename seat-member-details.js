// Member details, photo uploads, and time-based seat reservations.
(() => {
  const SEATS_KEY = "alamLibrarySeats", MEMBERS_KEY = "alamLibraryMembers", PAYMENTS_KEY = "alamLibraryPayments";
  const BOOKINGS_KEY = "alamLibrarySeatBookings", PHOTO_LIMIT = 50 * 1024;
  const byId = id => document.getElementById(id);
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const list = key => { try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } };
  const saveList = (key, value) => localStorage.setItem(key, JSON.stringify(value));

  function addDetail(panel, label, value, warning = false) {
    const item = document.createElement("div"); item.className = `seat-member-detail-item${warning ? " seat-member-detail-alert" : ""}`;
    const title = document.createElement("span"); title.className = "seat-member-detail-label"; title.textContent = label;
    const text = document.createElement("strong"); text.textContent = String(value); item.append(title, text); panel.appendChild(item);
  }
  function addImage(panel, label, url, alt, className) {
    if (!url) return;
    const wrap = document.createElement("div"); wrap.className = "seat-member-image-detail";
    const caption = document.createElement("span"); caption.className = "seat-member-detail-label"; caption.textContent = label;
    const link = document.createElement("a"); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
    const image = document.createElement("img"); image.src = url; image.alt = alt; image.loading = "lazy"; image.className = className;
    link.appendChild(image); wrap.append(caption, link); panel.appendChild(wrap);
  }
  function expiry(member) {
    const explicit = member.expiryDate || member.validUntil || member.endDate;
    if (explicit) { const date = new Date(explicit); if (!Number.isNaN(date.getTime())) return date; }
    if (!member.billingStart || !Array.isArray(member.paidMonths)) return null;
    const paid = new Set(member.paidMonths); let cursor = member.billingStart, last = null;
    for (let count = 0; count < 240 && paid.has(cursor); count++) { last = cursor; const [year, month] = cursor.split("-").map(Number); cursor = monthKey(new Date(year, month, 1)); }
    if (!last) return null; const [year, month] = last.split("-").map(Number); return new Date(year, month, 0, 23, 59, 59, 999);
  }
  function getCurrentSeatId() { return Number(byId("seat-detail-title")?.textContent.match(/#(\d+)/)?.[1]) || 0; }
  function renderDetails() {
    const box = byId("seat-detail"), title = byId("seat-detail-title"), actions = byId("seat-detail-actions");
    if (!box || !title || !actions || box.classList.contains("hidden")) return;
    const seat = list(SEATS_KEY).find(item => Number(item.id) === getCurrentSeatId());
    const member = seat?.memberId ? list(MEMBERS_KEY).find(item => String(item.id) === String(seat.memberId)) : null;
    let panel = byId("seat-member-details");
    if (!panel) { panel = document.createElement("div"); panel.id = "seat-member-details"; panel.className = "seat-member-detail-grid"; actions.before(panel); }
    panel.replaceChildren();
    if (!member) panel.classList.add("hidden"); else {
      panel.classList.remove("hidden");
      addImage(panel, "Member photo", member.photoURL, `${member.name || "Member"} photo`, "member-photo-detail");
      addImage(panel, "Aadhaar card image", member.aadhaarCardURL, `${member.name || "Member"} Aadhaar card", "aadhaar-card-detail");
      const fee = Number(member.monthlyFee ?? member.fee) || 0;
      const payments = list(PAYMENTS_KEY).filter(payment => String(payment.memberId) === String(member.id));
      const paid = Number(member.paid) || payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      const paidMonths = Array.isArray(member.paidMonths) ? member.paidMonths : [];
      let due = Math.max(0, fee - paid);
      if (member.billingStart) {
        const [sy, sm] = member.billingStart.split("-").map(Number), [ey, em] = monthKey().split("-").map(Number); let y = sy, m = sm, count = 0, guard = 0; const paidSet = new Set(paidMonths);
        while ((y < ey || (y === ey && m <= em)) && guard++ < 240) { if (!paidSet.has(`${y}-${String(m).padStart(2, "0")}`)) count++; if (++m > 12) { m = 1; y++; } }
        due = count * fee;
      }
      addDetail(panel, "Member", member.name || "-"); addDetail(panel, "Phone", member.phone || "-");
      addDetail(panel, "Monthly fee", money(fee)); addDetail(panel, "Fees paid", money(paid));
      addDetail(panel, "Paid months", paidMonths.length || payments.reduce((sum, payment) => sum + (Number(payment.months) || 0), 0));
      addDetail(panel, "Remaining fees", money(due), due > 0);
      const ends = expiry(member);
      if (!ends) { addDetail(panel, "Membership expiry", "No paid-through date recorded", true); addDetail(panel, "Time left", "Not available", true); }
      else { const days = Math.ceil((ends.getTime() - Date.now()) / 86400000); addDetail(panel, "Membership expiry", ends.toLocaleDateString()); addDetail(panel, "Time left", days < 0 ? `Expired ${Math.abs(days)} day(s) ago` : `${days} day(s) remaining`, days <= 7); }
    }
    renderBookings(getCurrentSeatId());
  }

  function addImageFields() {
    const grid = byId("add-member-card")?.querySelector(".form-grid"); if (!grid) return;
    const old = byId("m-aadhaar"), oldGroup = old?.closest(".form-group");
    if (old) { old.value = ""; old.type = "hidden"; old.removeAttribute("required"); oldGroup?.remove(); }
    const addField = (id, label, previewId, statusId, capture = false) => {
      if (byId(id)) return;
      const group = document.createElement("div"); group.className = "form-group member-image-field";
      group.innerHTML = `<label for="${id}">${label} (optional)</label><input id="${id}" type="file" accept="image/*"${capture ? ' capture="environment"' : ""}><small class="muted">Compressed to 50 KB or less before upload.</small><img id="${previewId}" class="member-image-preview hidden" alt="${label} preview"><small id="${statusId}" class="muted" aria-live="polite"></small>`;
      grid.appendChild(group);
      byId(id).addEventListener("change", () => {
        const file = byId(id).files?.[0], preview = byId(previewId);
        if (!file) { preview.classList.add("hidden"); preview.removeAttribute("src"); return; }
        if (!file.type.startsWith("image/")) { byId(id).value = ""; alert("Choose an image file."); return; }
        if (file.size > 12 * 1024 * 1024) { byId(id).value = ""; alert("Choose an image smaller than 12 MB."); return; }
        preview.src = URL.createObjectURL(file); preview.classList.remove("hidden");
      });
    };
    addField("m-photo", "Member photo", "m-photo-preview", "m-photo-status", true);
    addField("m-aadhaar-card", "Aadhaar card image", "m-aadhaar-preview", "aadhaar-upload-status");
    if (!byId("member-image-style")) { const style = document.createElement("style"); style.id = "member-image-style"; style.textContent = ".member-image-field{grid-column:1/-1}.member-image-preview{display:block;max-width:min(100%,360px);max-height:180px;object-fit:contain;object-position:left center;margin-top:8px;border:1px solid var(--border);border-radius:8px}.seat-member-image-detail{display:flex;flex-direction:column;gap:6px;min-width:0}.seat-member-image-detail a{display:block}.member-photo-detail{width:82px;height:82px;object-fit:cover;border-radius:50%;border:2px solid var(--border)}.aadhaar-card-detail{display:block;width:100%;max-width:320px;max-height:190px;object-fit:contain;object-position:left center;border-radius:8px;border:1px solid var(--border)}"; document.head.appendChild(style); }
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) { if (window.firebase?.storage) resolve(); else { existing.addEventListener("load", resolve, { once: true }); existing.addEventListener("error", reject, { once: true }); } return; }
      const script = document.createElement("script"); script.src = src; script.onload = resolve; script.onerror = reject; document.head.appendChild(script);
    });
  }
  async function firebaseServices() {
    for (let i = 0; i < 160; i++) { if (window.firebase?.apps?.length) break; await new Promise(resolve => setTimeout(resolve, 125)); }
    if (!window.firebase?.apps?.length) throw new Error("Firebase is not initialized. Reload and try again.");
    if (typeof firebase.storage !== "function") await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage-compat.js");
    const app = firebase.app(); return { storage: firebase.storage(app), db: firebase.firestore(app) };
  }
  function compress50(file) {
    return new Promise((resolve, reject) => {
      const image = new Image(), source = URL.createObjectURL(file);
      image.onload = () => { URL.revokeObjectURL(source); let max = 1200;
        const attempt = () => { const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight)), canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale)); const context = canvas.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const qualities = [0.86, 0.78, 0.70, 0.62, 0.54, 0.46, 0.38, 0.30, 0.24, 0.18];
          const next = index => canvas.toBlob(blob => { if (!blob) return reject(new Error("Could not compress image.")); if (blob.size <= PHOTO_LIMIT) return resolve(blob); if (index + 1 < qualities.length) return next(index + 1); if (max <= 96) return reject(new Error("Could not compress image to 50 KB. Choose a simpler or smaller image.")); max = Math.max(96, Math.floor(max * 0.75)); attempt(); }, "image/jpeg", qualities[index]); next(0);
        }; attempt();
      };
      image.onerror = () => { URL.revokeObjectURL(source); reject(new Error("Unable to read selected image.")); }; image.src = source;
    });
  }
  async function syncState(db) {
    const keys = [SEATS_KEY, MEMBERS_KEY, "alamLibraryAdminPin", "alamLibrarySeatCapacity", PAYMENTS_KEY, BOOKINGS_KEY], state = {};
    keys.forEach(key => { try { state[key] = JSON.parse(localStorage.getItem(key) || (key === "alamLibrarySeatCapacity" ? "500" : key === "alamLibraryAdminPin" ? '"1234"' : "[]")); } catch { state[key] = []; } });
    await db.collection("libraries").doc("ss-library").collection("state").doc("current").set({ ...state, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  }
  async function removeObject(storage, path, url) {
    if (!path && !url) return;
    try { if (path) await storage.ref(path).delete(); else await storage.refFromURL(url).delete(); }
    catch (error) { if (error.code !== "storage/object-not-found") throw error; }
  }
  function interceptMemberForm() {
    document.addEventListener("submit", async event => {
      if (event.target.id !== "add-member-card") return;
      const files = [{ type: "portrait", file: byId("m-photo")?.files?.[0], pathKey: "photoPath", urlKey: "photoURL" }, { type: "aadhaar", file: byId("m-aadhaar-card")?.files?.[0], pathKey: "aadhaarCardPath", urlKey: "aadhaarCardURL" }].filter(item => item.file);
      if (!files.length) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const form = event.target, submit = form.querySelector('button[type="submit"]'), original = submit?.textContent, uploaded = [];
      if (submit) { submit.disabled = true; submit.textContent = "Compressing images…"; }
      try {
        const { storage, db } = await firebaseServices();
        const before = list(MEMBERS_KEY), idValue = byId("m-id").value, memberId = idValue ? Number(idValue) : before.reduce((max, member) => Math.max(max, Number(member.id) || 0), 0) + 1;
        const previous = before.find(member => Number(member.id) === memberId) || {}, fields = {};
        for (const item of files) {
          const status = byId(item.type === "aadhaar" ? "aadhaar-upload-status" : "m-photo-status"); if (status) status.textContent = `Compressing ${item.type === "aadhaar" ? "Aadhaar card" : "member photo"} to 50 KB…`;
          const blob = await compress50(item.file); if (blob.size > PHOTO_LIMIT) throw new Error("Each image must be 50 KB or less.");
          const path = `member-photos/${memberId}/${item.type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
          if (submit) submit.textContent = "Uploading images…";
          const ref = storage.ref(path); await ref.put(blob, { contentType: "image/jpeg", cacheControl: "private,max-age=3600" });
          fields[item.pathKey] = path; fields[item.urlKey] = await ref.getDownloadURL(); uploaded.push({ path, oldPath: previous[item.pathKey], oldURL: previous[item.urlKey] });
        }
        if (submit) submit.textContent = "Saving member…";
        window.saveMember(event);
        const members = list(MEMBERS_KEY), saved = members.find(member => Number(member.id) === memberId);
        if (!saved) throw new Error("Member could not be saved. Check the form and try again.");
        delete saved.aadhaar; Object.assign(saved, fields); saveList(MEMBERS_KEY, members); await syncState(db);
        for (const item of uploaded) await removeObject(storage, item.oldPath, item.oldURL);
      } catch (error) {
        console.error("Member image save failed", error);
        try { const { storage } = await firebaseServices(); for (const item of uploaded) await storage.ref(item.path).delete(); } catch (cleanupError) { console.warn("Image cleanup failed", cleanupError); }
        alert(error.message || "Could not upload member images.");
      } finally { if (submit) { submit.disabled = false; submit.textContent = original || "Save Member"; } }
    }, true);
  }
  function interceptDelete() {
    document.addEventListener("click", async event => {
      const button = event.target.closest("#members-list .remove-member"); if (!button) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const listElement = byId("members-list"), row = button.closest("tr"), index = row ? [...listElement.children].indexOf(row) : -1, member = list(MEMBERS_KEY)[index];
      if (!member || !confirm(`Remove ${member.name}? Their seat and stored images will be removed.`)) return;
      window.deleteMember(member.id); if (list(MEMBERS_KEY).some(item => Number(item.id) === Number(member.id))) return;
      try { const { storage, db } = await firebaseServices(); await Promise.all([removeObject(storage, member.photoPath, member.photoURL), removeObject(storage, member.aadhaarCardPath, member.aadhaarCardURL)]); await syncState(db); }
      catch (error) { console.error("Member removed, but image cleanup failed", error); alert("Member was removed, but a stored image could not be deleted. Check Firebase Storage rules."); }
    }, true);
  }

  // Time-based reservations. Rates are entered per booking so no business prices are assumed.
  function localInputDate(date) { const pad = number => String(number).padStart(2, "0"); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`; }
  function endAt(start, type, quantity) {
    const end = new Date(start);
    if (type === "hourly") end.setTime(end.getTime() + quantity * 60 * 60 * 1000);
    else if (type === "daily") end.setDate(end.getDate() + quantity);
    else { const day = end.getDate(); end.setDate(1); end.setMonth(end.getMonth() + quantity); end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate())); }
    return end;
  }
  function timeText(value) { return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); }
  function bookingState(booking, now = Date.now()) { return booking.status === "cancelled" ? "Cancelled" : Number(booking.startAt) > now ? "Upcoming" : Number(booking.endAt) > now ? "Active" : "Completed"; }
  async function persistBookings(bookings) {
    saveList(BOOKINGS_KEY, bookings);
    try { const { db } = await firebaseServices(); await syncState(db); }
    catch (error) { console.warn("Booking is saved on this device; Firebase sync failed", error); }
  }
  function makeBookingPanel() {
    const actions = byId("seat-detail-actions"); if (!actions || byId("seat-booking-panel")) return;
    const panel = document.createElement("section"); panel.id = "seat-booking-panel"; panel.className = "seat-booking-panel";
    panel.innerHTML = '<h3>Hourly / daily / monthly booking</h3><p class="muted">Enter the total price for this booking. Dates and availability are checked for the selected seat.</p><form id="seat-booking-form"><div class="seat-booking-fields"><label>Customer name<input id="booking-name" required maxlength="100" autocomplete="name"></label><label>Phone (optional)<input id="booking-phone" maxlength="30" autocomplete="tel"></label><label>Booking type<select id="booking-type"><option value="hourly">Hourly</option><option value="daily">Day basis</option><option value="monthly">Monthly</option></select></label><label>Start date &amp; time<input id="booking-start" type="datetime-local" required></label><label><span id="booking-duration-label">Hours</span><input id="booking-duration" type="number" min="1" max="744" value="1" required></label><label>Total amount (₹)<input id="booking-amount" type="number" min="0" step="0.01" required></label><label>Payment status<select id="booking-payment"><option value="pending">Pending</option><option value="paid">Paid</option></select></label></div><p id="booking-end-preview" class="muted" aria-live="polite"></p><button class="primary-btn" type="submit">Create booking</button></form><div id="seat-booking-list" aria-live="polite"></div>';
    actions.insertAdjacentElement("beforebegin", panel);
    byId("booking-start").value = localInputDate(new Date());
    const update = () => {
      const type = byId("booking-type").value, unit = type === "hourly" ? "Hours" : type === "daily" ? "Days" : "Months";
      byId("booking-duration-label").textContent = unit; byId("booking-duration").max = type === "hourly" ? "744" : type === "daily" ? "365" : "120";
      const start = new Date(byId("booking-start").value), quantity = Number(byId("booking-duration").value);
      byId("booking-end-preview").textContent = Number.isFinite(start.getTime()) && quantity > 0 ? `Booking ends: ${timeText(endAt(start, type, quantity))}` : "Enter a valid start and duration.";
    };
    ["booking-type", "booking-start", "booking-duration"].forEach(id => byId(id).addEventListener("input", update));
    byId("seat-booking-form").addEventListener("submit", createBooking); update(); renderBookings(getCurrentSeatId());
  }
  function renderBookings(seatId) {
    const target = byId("seat-booking-list"); if (!target) return;
    target.replaceChildren();
    const all = list(BOOKINGS_KEY).filter(item => Number(item.seatId) === Number(seatId)).sort((a, b) => Number(a.startAt) - Number(b.startAt));
    if (!all.length) { const empty = document.createElement("p"); empty.className = "muted"; empty.textContent = "No time-based bookings for this seat."; target.appendChild(empty); return; }
    const now = Date.now();
    all.forEach(booking => {
      const row = document.createElement("article"); row.className = "seat-booking-row";
      const info = document.createElement("div"), title = document.createElement("strong"), dates = document.createElement("p"), meta = document.createElement("p");
      title.textContent = `${booking.name} · ${booking.type === "daily" ? "Day basis" : booking.type} · ${booking.quantity} ${booking.type === "hourly" ? "hour(s)" : booking.type === "daily" ? "day(s)" : "month(s)"}`;
      dates.textContent = `${timeText(booking.startAt)} – ${timeText(booking.endAt)}`;
      meta.textContent = `${money(booking.amount)} · ${booking.paymentStatus === "paid" ? "Paid" : "Payment pending"} · ${bookingState(booking, now)}`;
      info.append(title, dates, meta); row.appendChild(info);
      if (booking.status !== "cancelled" && Number(booking.endAt) > now) {
        const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "admin-toggle-btn"; cancel.textContent = "Cancel"; cancel.addEventListener("click", () => cancelBooking(booking.id)); row.appendChild(cancel);
      }
      target.appendChild(row);
    });
  }
  async function createBooking(event) {
    event.preventDefault();
    const seatId = getCurrentSeatId(), seats = list(SEATS_KEY), seat = seats.find(item => Number(item.id) === seatId);
    if (!seatId || !seat) { alert("Select a valid seat first."); return; }
    if (seat.memberId) { alert("This seat is assigned to a monthly member. Free the seat before adding time-based bookings."); return; }
    const type = byId("booking-type").value, start = new Date(byId("booking-start").value), quantity = Number(byId("booking-duration").value), amount = Number(byId("booking-amount").value);
    if (!byId("booking-name").value.trim() || !Number.isFinite(start.getTime()) || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(amount) || amount < 0) { alert("Enter a customer, valid start time, duration, and total amount."); return; }
    if (start.getTime() < Date.now() - 60 * 1000) { alert("Booking must start now or in the future."); return; }
    const end = endAt(start, type, quantity); if (!(end > start)) { alert("The booking end time is invalid."); return; }
    const bookings = list(BOOKINGS_KEY), collision = bookings.find(item => Number(item.seatId) === seatId && item.status !== "cancelled" && Number(item.startAt) < end.getTime() && Number(item.endAt) > start.getTime());
    if (collision) { alert(`This seat already has a booking from ${timeText(collision.startAt)} to ${timeText(collision.endAt)}.`); return; }
    const record = { id: `SB-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, seatId, name: byId("booking-name").value.trim(), phone: byId("booking-phone").value.trim(), type, quantity, startAt: start.getTime(), endAt: end.getTime(), amount, paymentStatus: byId("booking-payment").value, status: "confirmed", createdAt: Date.now() };
    bookings.push(record); await persistBookings(bookings); byId("seat-booking-form").reset(); byId("booking-start").value = localInputDate(new Date()); byId("booking-duration").value = "1"; byId("booking-amount").value = ""; byId("booking-payment").value = "pending"; byId("booking-type").value = "hourly"; byId("booking-type").dispatchEvent(new Event("input", { bubbles: true })); renderBookings(seatId);
  }
  async function cancelBooking(id) {
    if (!confirm("Cancel this seat booking?")) return;
    const bookings = list(BOOKINGS_KEY), item = bookings.find(booking => booking.id === id); if (!item) return;
    item.status = "cancelled"; item.cancelledAt = Date.now(); await persistBookings(bookings); renderBookings(getCurrentSeatId());
  }

  function initialize() {
    addImageFields();
    interceptMemberForm(); interceptDelete();
    const box = byId("seat-detail"), grid = byId("seat-grid");
    if (box) new MutationObserver(() => setTimeout(() => { if (!box.classList.contains("hidden")) { renderDetails(); makeBookingPanel(); } }, 0)).observe(box, { attributes: true, attributeFilter: ["class"] });
    if (grid) grid.addEventListener("click", event => { if (event.target.closest(".seat-btn")) setTimeout(() => { renderDetails(); makeBookingPanel(); }, 0); });
    byId("btn-close-seat")?.addEventListener("click", () => { byId("seat-member-details")?.classList.add("hidden"); });
    if (!byId("seat-booking-style")) { const style = document.createElement("style"); style.id = "seat-booking-style"; style.textContent = ".seat-booking-panel{margin-top:16px;padding:14px;background:var(--surface-hover);border:1px solid var(--border);border-radius:10px}.seat-booking-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}.seat-booking-fields label{display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--text-muted)}.seat-booking-fields input,.seat-booking-fields select{width:100%;min-width:0}.seat-booking-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-top:1px solid var(--border)}.seat-booking-row p{font-size:12px;color:var(--text-muted);overflow-wrap:anywhere}#seat-booking-list{margin-top:12px}@media(max-width:600px){.seat-booking-fields{grid-template-columns:1fr}}"; document.head.appendChild(style); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true }); else initialize();
})();
