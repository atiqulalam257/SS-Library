// Member images (compressed to 50 KiB), editable previews/downloads, seat details and timed bookings.
(() => {
  const KEYS = { seats: "alamLibrarySeats", members: "alamLibraryMembers", payments: "alamLibraryPayments", bookings: "alamLibrarySeatBookings", capacity: "alamLibrarySeatCapacity" };
  const LIMIT = 50 * 1024, $ = id => document.getElementById(id);
  const read = key => { try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

  function addStyle() {
    if ($("member-feature-style")) return;
    const style = document.createElement("style"); style.id = "member-feature-style";
    style.textContent = `.member-image-field{grid-column:1/-1}.member-image-preview{display:block;max-width:min(100%,360px);max-height:180px;object-fit:contain;object-position:left center;margin-top:8px;border:1px solid var(--border);border-radius:8px}.member-image-current{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:8px;padding:8px;border:1px solid var(--border);border-radius:8px}.member-image-current img{max-width:220px;max-height:130px;object-fit:contain}.member-image-current .portrait{width:72px;height:72px;border-radius:50%;object-fit:cover}.seat-member-image-detail{display:flex;flex-direction:column;gap:6px;min-width:0}.seat-member-image-detail img{display:block;max-width:100%;max-height:190px;object-fit:contain;object-position:left center;border:1px solid var(--border);border-radius:8px}.seat-member-image-detail img.member-photo-detail{width:82px;height:82px;object-fit:cover;border-radius:50%}.image-download-button{display:inline-block;margin:4px 8px 4px 0;padding:6px 10px;border:1px solid var(--border);border-radius:7px;color:var(--text);background:var(--surface);text-decoration:none;font-size:13px}.seat-booking-panel{margin-top:16px;padding:14px;background:var(--surface-hover);border:1px solid var(--border);border-radius:10px}.seat-booking-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}.seat-booking-fields label{display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--text-muted)}.seat-booking-fields input,.seat-booking-fields select{width:100%;min-width:0}.seat-booking-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-top:1px solid var(--border)}.seat-booking-row p{font-size:12px;color:var(--text-muted);overflow-wrap:anywhere}#seat-booking-list{margin-top:12px}@media(max-width:600px){.seat-booking-fields{grid-template-columns:1fr}}`;
    document.head.appendChild(style);
  }
  function downloadLink(url, filename) {
    const link = document.createElement("a"); link.className = "image-download-button"; link.href = url; link.download = filename; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = `Download ${filename}`;
    link.addEventListener("click", async event => {
      event.preventDefault();
      try { const response = await fetch(url); if (!response.ok) throw new Error("Download unavailable"); const blob = await response.blob(); const temp = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = temp; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(temp), 1000); }
      catch { window.open(url, "_blank", "noopener,noreferrer"); }
    });
    return link;
  }
  function appendDetail(panel, label, value, warning = false) {
    const cell = document.createElement("div"); cell.className = `seat-member-detail-item${warning ? " seat-member-detail-alert" : ""}`;
    const title = document.createElement("span"); title.className = "seat-member-detail-label"; title.textContent = label;
    const text = document.createElement("strong"); text.textContent = String(value); cell.append(title, text); panel.appendChild(cell);
  }
  function appendMemberImage(panel, label, url, filename, imageClass) {
    if (!url) return;
    const cell = document.createElement("div"); cell.className = "seat-member-image-detail";
    const title = document.createElement("span"); title.className = "seat-member-detail-label"; title.textContent = label;
    const image = document.createElement("img"); image.src = url; image.alt = label; image.loading = "lazy"; image.className = imageClass;
    cell.append(title, image, downloadLink(url, filename)); panel.appendChild(cell);
  }
  function getExpiry(member) {
    const explicit = member.expiryDate || member.validUntil || member.endDate;
    if (explicit) { const date = new Date(explicit); if (!Number.isNaN(date.getTime())) return date; }
    if (!member.billingStart || !Array.isArray(member.paidMonths)) return null;
    const paid = new Set(member.paidMonths); let cursor = member.billingStart, last = null;
    for (let i = 0; i < 240 && paid.has(cursor); i++) { last = cursor; const [year, month] = cursor.split("-").map(Number); cursor = monthKey(new Date(year, month, 1)); }
    if (!last) return null; const [year, month] = last.split("-").map(Number); return new Date(year, month, 0, 23, 59, 59, 999);
  }
  function currentSeatId() { return Number($("seat-detail-title")?.textContent.match(/#(\d+)/)?.[1]) || 0; }
  function renderDetails() {
    const box = $("seat-detail"), actions = $("seat-detail-actions"); if (!box || !actions || box.classList.contains("hidden")) return;
    const seat = read(KEYS.seats).find(item => Number(item.id) === currentSeatId());
    const member = seat?.memberId ? read(KEYS.members).find(item => String(item.id) === String(seat.memberId)) : null;
    let panel = $("seat-member-details"); if (!panel) { panel = document.createElement("div"); panel.id = "seat-member-details"; panel.className = "seat-member-detail-grid"; actions.before(panel); }
    panel.replaceChildren();
    if (!member) panel.classList.add("hidden"); else {
      panel.classList.remove("hidden");
      appendMemberImage(panel, "Member profile image", member.photoURL, `member-${member.id}-profile.jpg`, "member-photo-detail");
      appendMemberImage(panel, "Aadhaar card image", member.aadhaarCardURL, `member-${member.id}-aadhaar.jpg`, "aadhaar-card-detail");
      const fee = Number(member.monthlyFee ?? member.fee) || 0, payments = read(KEYS.payments).filter(p => String(p.memberId) === String(member.id));
      const paid = Number(member.paid) || payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0), months = Array.isArray(member.paidMonths) ? member.paidMonths : [];
      let due = Math.max(0, fee - paid);
      if (member.billingStart) { const [sy, sm] = member.billingStart.split("-").map(Number), [ey, em] = monthKey().split("-").map(Number); let y = sy, m = sm, count = 0, guard = 0; const paidSet = new Set(months); while ((y < ey || y === ey && m <= em) && guard++ < 240) { if (!paidSet.has(`${y}-${String(m).padStart(2, "0")}`)) count++; if (++m > 12) { m = 1; y++; } } due = count * fee; }
      appendDetail(panel, "Member", member.name || "-"); appendDetail(panel, "Phone", member.phone || "-"); appendDetail(panel, "Monthly fee", money(fee)); appendDetail(panel, "Fees paid", money(paid));
      appendDetail(panel, "Paid months", months.length || payments.reduce((sum, p) => sum + (Number(p.months) || 0), 0)); appendDetail(panel, "Remaining fees", money(due), due > 0);
      const ends = getExpiry(member);
      if (!ends) { appendDetail(panel, "Membership expiry", "No paid-through date recorded", true); appendDetail(panel, "Time left", "Not available", true); }
      else { const days = Math.ceil((ends.getTime() - Date.now()) / 86400000); appendDetail(panel, "Membership expiry", ends.toLocaleDateString()); appendDetail(panel, "Time left", days < 0 ? `Expired ${Math.abs(days)} day(s) ago` : `${days} day(s) remaining`, days <= 7); }
    }
    renderBookings(currentSeatId());
  }
  function imageFields() {
    const form = $("add-member-card"), grid = form?.querySelector(".form-grid"); if (!form || !grid) return;
    const legacy = $("m-aadhaar"); if (legacy) { legacy.value = ""; legacy.type = "hidden"; legacy.removeAttribute("required"); form.appendChild(legacy); legacy.closest(".form-group")?.remove(); }
    const addField = (id, label, previewId, statusId, portrait = false) => {
      if ($(id)) return;
      const group = document.createElement("div"); group.className = "form-group member-image-field";
      group.innerHTML = `<label for="${id}">${label} (optional)</label><input id="${id}" type="file" accept="image/*"${portrait ? ' capture="environment"' : ""}><small class="muted">Automatically compressed to 50 KB or less.</small><div class="member-image-current hidden" id="${id}-current"></div><img id="${previewId}" class="member-image-preview hidden" alt="${label} preview"><small id="${statusId}" class="muted" aria-live="polite"></small>`;
      grid.appendChild(group);
      $(id).addEventListener("change", () => { const file = $(id).files?.[0], preview = $(previewId); if (!file) { preview.classList.add("hidden"); preview.removeAttribute("src"); return; } if (!file.type.startsWith("image/")) { $(id).value = ""; alert("Choose an image file."); return; } if (file.size > 12 * 1024 * 1024) { $(id).value = ""; alert("Choose an image smaller than 12 MB."); return; } preview.src = URL.createObjectURL(file); preview.classList.remove("hidden"); });
    };
    addField("m-photo", "Member profile image", "m-photo-preview", "m-photo-status", true);
    addField("m-aadhaar-card", "Aadhaar card image", "m-aadhaar-preview", "aadhaar-upload-status");
    function showExisting() {
      const id = Number($("m-id")?.value), member = read(KEYS.members).find(item => Number(item.id) === id);
      [["m-photo", "photoURL", "Profile image", "member-photo.jpg", true], ["m-aadhaar-card", "aadhaarCardURL", "Aadhaar card", "aadhaar-card.jpg", false]].forEach(([inputId, key, title, filename, portrait]) => {
        const box = $(`${inputId}-current`); if (!box) return; box.replaceChildren(); box.classList.add("hidden"); if (!member?.[key]) return;
        box.classList.remove("hidden"); const text = document.createElement("span"); text.className = "muted"; text.textContent = `Current ${title} · choose a new image above to replace`; const img = document.createElement("img"); img.src = member[key]; img.alt = `Current ${title}`; if (portrait) img.className = "portrait"; box.append(text, img, downloadLink(member[key], `member-${id}-${filename}`));
      });
    }
    document.addEventListener("click", event => { if (event.target.closest(".edit-member")) setTimeout(showExisting, 0); if (event.target.closest("#open-add-member,#qa-add-member")) setTimeout(showExisting, 0); });
    const id = $("m-id"); if (id) new MutationObserver(showExisting).observe(id, { attributes: true, attributeFilter: ["value"] });
    form.addEventListener("reset", () => setTimeout(() => { ["m-photo-current", "m-aadhaar-card-current"].forEach(id => $(id)?.classList.add("hidden")); }, 0));
  }
  function loadScript(src) { return new Promise((resolve, reject) => { const existing = document.querySelector(`script[src="${src}"]`); if (existing) { if (window.firebase?.storage) resolve(); else { existing.addEventListener("load", resolve, { once: true }); existing.addEventListener("error", reject, { once: true }); } return; } const script = document.createElement("script"); script.src = src; script.onload = resolve; script.onerror = reject; document.head.appendChild(script); }); }
  async function services() { for (let i = 0; i < 160; i++) { if (window.firebase?.apps?.length) break; await new Promise(resolve => setTimeout(resolve, 125)); } if (!window.firebase?.apps?.length) throw new Error("Firebase is not initialized. Reload and try again."); if (typeof firebase.storage !== "function") await loadScript("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage-compat.js"); const app = firebase.app(); return { storage: firebase.storage(app), db: firebase.firestore(app) }; }
  function compress(file) {
    return new Promise((resolve, reject) => { const image = new Image(), source = URL.createObjectURL(file); image.onload = () => { URL.revokeObjectURL(source); let max = 1200; const attempt = () => { const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight)), canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale)); const context = canvas.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height); const qualities = [.86, .78, .7, .62, .54, .46, .38, .3, .24, .18]; const test = index => canvas.toBlob(blob => { if (!blob) return reject(new Error("Could not compress image.")); if (blob.size <= LIMIT) return resolve(blob); if (index + 1 < qualities.length) return test(index + 1); if (max <= 96) return reject(new Error("Could not compress this image to 50 KB. Choose a smaller or simpler image.")); max = Math.max(96, Math.floor(max * .75)); attempt(); }, "image/jpeg", qualities[index]); test(0); }; attempt(); }; image.onerror = () => { URL.revokeObjectURL(source); reject(new Error("Unable to read image.")); }; image.src = source; });
  }
  async function syncState(db) { const keys = [KEYS.seats, KEYS.members, "alamLibraryAdminPin", KEYS.capacity, KEYS.payments, KEYS.bookings], state = {}; keys.forEach(key => { try { state[key] = JSON.parse(localStorage.getItem(key) || (key === KEYS.capacity ? "500" : key === "alamLibraryAdminPin" ? '"1234"' : "[]")); } catch { state[key] = []; } }); await db.collection("libraries").doc("ss-library").collection("state").doc("current").set({ ...state, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); }
  async function removeObject(storage, path, url) { if (!path && !url) return; try { if (path) await storage.ref(path).delete(); else await storage.refFromURL(url).delete(); } catch (error) { if (error.code !== "storage/object-not-found") throw error; } }
  function imageSubmit() {
    document.addEventListener("submit", async event => {
      if (event.target.id !== "add-member-card") return;
      const form = event.target, files = [{ type: "profile", file: $("m-photo")?.files?.[0], path: "photoPath", url: "photoURL" }, { type: "aadhaar", file: $("m-aadhaar-card")?.files?.[0], path: "aadhaarCardPath", url: "aadhaarCardURL" }].filter(item => item.file); if (!files.length) return;
      event.preventDefault(); event.stopImmediatePropagation(); const submit = form.querySelector('button[type="submit"]'), label = submit?.textContent, uploaded = []; if (submit) { submit.disabled = true; submit.textContent = "Compressing images…"; }
      try {
        const { storage, db } = await services(), before = read(KEYS.members), value = $("m-id").value, memberId = value ? Number(value) : before.reduce((max, member) => Math.max(max, Number(member.id) || 0), 0) + 1, previous = before.find(member => Number(member.id) === memberId) || {}, fields = {};
        for (const item of files) { const blob = await compress(item.file); if (blob.size > LIMIT) throw new Error("Each image must be 50 KB or less."); const path = `member-photos/${memberId}/${item.type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`; if (submit) submit.textContent = "Uploading images…"; const ref = storage.ref(path); await ref.put(blob, { contentType: "image/jpeg", cacheControl: "private,max-age=3600" }); fields[item.path] = path; fields[item.url] = await ref.getDownloadURL(); uploaded.push({ path, oldPath: previous[item.path], oldURL: previous[item.url] }); }
        if (submit) submit.textContent = "Saving member…"; window.saveMember(event);
        const members = read(KEYS.members), saved = members.find(member => Number(member.id) === memberId); if (!saved) throw new Error("Member could not be saved. Check the form and try again.");
        delete saved.aadhaar; Object.assign(saved, fields); write(KEYS.members, members); await syncState(db);
        for (const item of uploaded) await removeObject(storage, item.oldPath, item.oldURL);
      } catch (error) { console.error("Member image save failed", error); try { const { storage } = await services(); for (const item of uploaded) await storage.ref(item.path).delete(); } catch (cleanupError) { console.warn("Could not clean up incomplete image upload", cleanupError); } alert(error.message || "Could not upload member images."); }
      finally { if (submit) { submit.disabled = false; submit.textContent = label || "Save Member"; } }
    }, true);
  }
  function imageDelete() {
    document.addEventListener("click", async event => { const button = event.target.closest("#members-list .remove-member"); if (!button) return; event.preventDefault(); event.stopImmediatePropagation(); const body = $("members-list"), row = button.closest("tr"), index = row ? [...body.children].indexOf(row) : -1, member = read(KEYS.members)[index]; if (!member || !confirm(`Remove ${member.name}? Their seat and images will be removed.`)) return; window.deleteMember(member.id); if (read(KEYS.members).some(item => Number(item.id) === Number(member.id))) return; try { const { storage, db } = await services(); await Promise.all([removeObject(storage, member.photoPath, member.photoURL), removeObject(storage, member.aadhaarCardPath, member.aadhaarCardURL)]); await syncState(db); } catch (error) { console.error("Image cleanup failed", error); alert("Member was removed, but an image could not be deleted from Storage."); } }, true);
  }
  function localDate(date) { const pad = n => String(n).padStart(2, "0"); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`; }
  function bookingEnd(start, type, count) { const end = new Date(start); if (type === "hourly") end.setTime(end.getTime() + count * 3600000); else if (type === "daily") end.setDate(end.getDate() + count); else { const day = end.getDate(); end.setDate(1); end.setMonth(end.getMonth() + count); end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate())); } return end; }
  const dateText = value => new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  async function persistBookings(bookings) { write(KEYS.bookings, bookings); try { const { db } = await services(); await syncState(db); } catch (error) { console.warn("Booking saved locally; cloud sync failed", error); } }
  function renderBookings(seatId) {
    const target = $("seat-booking-list"); if (!target) return; target.replaceChildren(); const bookings = read(KEYS.bookings).filter(item => Number(item.seatId) === Number(seatId)).sort((a, b) => Number(a.startAt) - Number(b.startAt));
    if (!bookings.length) { const empty = document.createElement("p"); empty.className = "muted"; empty.textContent = "No time-based bookings for this seat."; target.append(empty); return; }
    bookings.forEach(item => { const row = document.createElement("article"); row.className = "seat-booking-row"; const info = document.createElement("div"), title = document.createElement("strong"), dates = document.createElement("p"), status = document.createElement("p"); title.textContent = `${item.name} · ${item.type === "daily" ? "Day basis" : item.type} · ${item.quantity}`; dates.textContent = `${dateText(item.startAt)} – ${dateText(item.endAt)}`; status.textContent = `${money(item.amount)} · ${item.paymentStatus === "paid" ? "Paid" : "Payment pending"} · ${item.status === "cancelled" ? "Cancelled" : item.endAt > Date.now() ? item.startAt > Date.now() ? "Upcoming" : "Active" : "Completed"}`; info.append(title, dates, status); row.append(info); if (item.status !== "cancelled" && Number(item.endAt) > Date.now()) { const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "admin-toggle-btn"; cancel.textContent = "Cancel"; cancel.addEventListener("click", async () => { if (!confirm("Cancel this booking?")) return; const values = read(KEYS.bookings), record = values.find(value => value.id === item.id); if (record) { record.status = "cancelled"; await persistBookings(values); renderBookings(currentSeatId()); } }); row.append(cancel); } target.append(row); });
  }
  async function createBooking(event) {
    event.preventDefault(); const seatId = currentSeatId(), seat = read(KEYS.seats).find(item => Number(item.id) === seatId); if (!seat) return alert("Select a valid seat."); if (seat.memberId) return alert("This seat is assigned to a monthly member. Free the seat before time-based booking.");
    const type = $("booking-type").value, start = new Date($("booking-start").value), quantity = Number($("booking-duration").value), amount = Number($("booking-amount").value); if (!$("booking-name").value.trim() || !Number.isFinite(start.getTime()) || !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(amount) || amount < 0) return alert("Enter customer, start time, duration and amount."); if (start.getTime() < Date.now() - 60000) return alert("Booking must start now or in the future.");
    const end = bookingEnd(start, type, quantity), bookings = read(KEYS.bookings), conflict = bookings.find(item => Number(item.seatId) === seatId && item.status !== "cancelled" && Number(item.startAt) < end.getTime() && Number(item.endAt) > start.getTime()); if (conflict) return alert(`Seat is already booked from ${dateText(conflict.startAt)} to ${dateText(conflict.endAt)}.`);
    bookings.push({ id: `SB-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, seatId, name: $("booking-name").value.trim(), phone: $("booking-phone").value.trim(), type, quantity, startAt: start.getTime(), endAt: end.getTime(), amount, paymentStatus: $("booking-payment").value, status: "confirmed", createdAt: Date.now() }); await persistBookings(bookings); $("seat-booking-form").reset(); $("booking-start").value = localDate(new Date()); $("booking-duration").value = 1; $("booking-payment").value = "pending"; $("booking-type").dispatchEvent(new Event("change", { bubbles: true })); renderBookings(seatId);
  }
  function makeBookingPanel() {
    const actions = $("seat-detail-actions"); if (!actions || $("seat-booking-panel")) return; const panel = document.createElement("section"); panel.id = "seat-booking-panel"; panel.className = "seat-booking-panel";
    panel.innerHTML = '<h3>Hourly / daily / monthly booking</h3><p class="muted">Enter the total price; dates and seat availability are checked.</p><form id="seat-booking-form"><div class="seat-booking-fields"><label>Customer name<input id="booking-name" required maxlength="100"></label><label>Phone (optional)<input id="booking-phone" maxlength="30"></label><label>Booking type<select id="booking-type"><option value="hourly">Hourly</option><option value="daily">Day basis</option><option value="monthly">Monthly</option></select></label><label>Start date &amp; time<input id="booking-start" type="datetime-local" required></label><label><span id="booking-duration-label">Hours</span><input id="booking-duration" type="number" min="1" max="744" value="1" required></label><label>Total amount (₹)<input id="booking-amount" type="number" min="0" step="0.01" required></label><label>Payment status<select id="booking-payment"><option value="pending">Pending</option><option value="paid">Paid</option></select></label></div><p id="booking-end-preview" class="muted" aria-live="polite"></p><button class="primary-btn" type="submit">Create booking</button></form><div id="seat-booking-list" aria-live="polite"></div>';
    actions.before(panel); $("booking-start").value = localDate(new Date()); const update = () => { const type = $("booking-type").value, quantity = Number($("booking-duration").value), start = new Date($("booking-start").value); $("booking-duration-label").textContent = type === "hourly" ? "Hours" : type === "daily" ? "Days" : "Months"; $("booking-duration").max = type === "hourly" ? 744 : type === "daily" ? 365 : 120; $("booking-end-preview").textContent = Number.isFinite(start.getTime()) && quantity > 0 ? `Booking ends: ${dateText(bookingEnd(start, type, quantity))}` : "Enter valid start and duration."; };
    ["booking-type", "booking-duration", "booking-start"].forEach(id => $(id).addEventListener("input", update)); $("booking-type").addEventListener("change", update); $("seat-booking-form").addEventListener("submit", createBooking); update(); renderBookings(currentSeatId());
  }
  function initialize() {
    addStyle(); imageFields(); imageSubmit(); imageDelete();
    const detail = $("seat-detail"), grid = $("seat-grid"); if (detail) new MutationObserver(() => setTimeout(() => { if (!detail.classList.contains("hidden")) { renderDetails(); makeBookingPanel(); } }, 0)).observe(detail, { attributes: true, attributeFilter: ["class"] });
    if (grid) grid.addEventListener("click", event => { if (event.target.closest(".seat-btn")) setTimeout(() => { renderDetails(); makeBookingPanel(); }, 0); });
    $("btn-close-seat")?.addEventListener("click", () => $("seat-member-details")?.classList.add("hidden"));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true }); else initialize();
})();
