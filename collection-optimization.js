// Firebase Auth + Firestore bridge for the existing localStorage-based UI.
// This intentionally starts with a blank cloud state; it does not migrate browser data.
(() => {
  const OWNER_UID = "UaZp8Zlxm6eBt9Tvohtw7M8xLw42";
  const LIBRARY_ID = "ss-library";
  const RESET_MARKER = "ssLibraryFirebaseResetV1";
  const APP_KEYS = ["alamLibrarySeats", "alamLibraryMembers", "removed", "alamLibrarySeatCapacity", "alamLibraryPayments", "alamLibrarySeatBookings"];
  const defaults = {
    alamLibrarySeats: [],
    alamLibraryMembers: [],
    "removed": "1234",
    alamLibrarySeatCapacity: 500,
    alamLibraryPayments: [],
    alamLibrarySeatBookings: []
  };
  const cache = Object.create(null);
  const storageGet = Storage.prototype.getItem;
  const storageSet = Storage.prototype.setItem;
  const storageRemove = Storage.prototype.removeItem;
  let cloudReady = false;
  let saveTimer;
  let auth;
  let db;
  let currentRole = null;
  let handlingSignup = false;

  // Clear only this app's old local records once. Other site storage is untouched.
  if (!storageGet.call(localStorage, RESET_MARKER)) {
    APP_KEYS.forEach(key => storageRemove.call(localStorage, key));
    storageSet.call(localStorage, RESET_MARKER, "1");
  }
  APP_KEYS.forEach(key => { cache[key] = null; });
  Storage.prototype.getItem = function (key) {
    if (this === localStorage && APP_KEYS.includes(String(key))) return cache[key];
    return storageGet.call(this, key);
  };
  Storage.prototype.setItem = function (key, value) {
    if (this === localStorage && APP_KEYS.includes(String(key))) {
      cache[key] = String(value);
      storageSet.call(this, key, String(value));
      if (cloudReady) scheduleSave();
      return;
    }
    return storageSet.call(this, key, value);
  };

  const firebaseConfig = {
    apiKey: "AIzaSyDN53hpd2AzgFk99cgfEgXgGG3pXq57aKI",
    authDomain: "ss-library-a5afd.firebaseapp.com",
    projectId: "ss-library-a5afd",
    storageBucket: "ss-library-a5afd.firebasestorage.app",
    messagingSenderId: "515135548775",
    appId: "1:515135548775:web:e6eceffd552e1b597fd3c2",
    measurementId: "G-9XYWL11G2S"
  };
  const loadSdk = src => new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Could not load Firebase SDK: ${src}`));
    document.head.appendChild(script);
  });
  const owner = user => user && user.uid === OWNER_UID;
  const inviteRef = email => db.collection("libraries").doc(LIBRARY_ID).collection("invites").doc(email.toLowerCase());
  const memberRef = uid => db.collection("libraries").doc(LIBRARY_ID).collection("members").doc(uid);
  const stateRef = () => db.collection("libraries").doc(LIBRARY_ID).collection("state").doc("current");
  const message = error => {
    const node = document.getElementById("firebase-auth-error");
    if (node) node.textContent = error?.message || String(error);
  };

  function appState() {
    const state = {};
    APP_KEYS.forEach(key => {
      try { state[key] = cache[key] == null ? defaults[key] : JSON.parse(cache[key]); }
      catch { state[key] = defaults[key]; }
    });
    return state;
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (!cloudReady || !auth?.currentUser) return;
      try {
        await stateRef().set({ ...appState(), updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
      } catch (error) {
        console.error("Could not save library data to Firestore", error);
        message(new Error("Cloud save failed. Check Firestore rules and your connection."));
      }
    }, 350);
  }
  async function loadState() {
    const snapshot = await stateRef().get();
    const cloud = snapshot.exists ? snapshot.data() : defaults;
    APP_KEYS.forEach(key => {
      const value = cloud[key] === undefined ? defaults[key] : cloud[key];
      cache[key] = JSON.stringify(value);
      storageSet.call(localStorage, key, cache[key]);
    });
    cloudReady = true;
    if (typeof window.initData === "function") window.initData();
    if (typeof window.renderAll === "function") window.renderAll();
    if (!snapshot.exists) scheduleSave();
  }
  async function activate(user) {
    currentRole = null;
    if (owner(user)) currentRole = "owner";
    else {
      const profile = await memberRef(user.uid).get();
      if (profile.exists && profile.data().active === true && profile.data().role === "staff") currentRole = "staff";
    }
    if (!currentRole) {
      await auth.signOut();
      throw new Error("This account has not been invited or its access has been revoked. Ask the owner for an invitation.");
    }
    await loadState();
    document.getElementById("login-gate")?.classList.add("hidden");
    document.getElementById("admin-app")?.classList.remove("hidden");
    const logout = document.getElementById("admin-logout-btn");
    if (logout) logout.textContent = "Sign out";
    renderStaffTools();
  }

  function addAuthUi() {
    const card = document.querySelector("#login-gate .card");
    if (!card || document.getElementById("firebase-login-form")) return;
    card.querySelectorAll("#removedReference, #removedReference-btn, #removedReference").forEach(node => {
      const group = node.closest(".form-group");
      if (group) group.hidden = true;
      else node.hidden = true;
    });
    const heading = card.querySelector("h2");
    if (heading) heading.textContent = "Admin & Staff Sign in";
    const form = document.createElement("form");
    form.id = "firebase-login-form";
    form.innerHTML = '<div class="form-group"><label for="firebase-email">Email</label><input id="firebase-email" type="email" autocomplete="username" required></div><div class="form-group"><label for="firebase-password">Password</label><input id="firebase-password" type="password" autocomplete="current-password" required minlength="6"></div><button class="primary-btn" type="submit">Sign in</button><button id="firebase-register" class="admin-toggle-btn" type="button">Create invited staff account</button><p id="firebase-auth-error" class="error-text" role="alert"></p></form>';
    card.appendChild(form);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const email = document.getElementById("firebase-email").value.trim().toLowerCase();
      const password = document.getElementById("firebase-password").value;
      message("");
      try {
        await auth.signInWithEmailAndPassword(email, password);
      } catch (error) { message(error); }
    });
    document.getElementById("firebase-register").addEventListener("click", async () => {
      const email = document.getElementById("firebase-email").value.trim().toLowerCase();
      const password = document.getElementById("firebase-password").value;
      message("");
      if (!email || password.length < 6) { message(new Error("Enter your invited email and a password of at least 6 characters.")); return; }
      try {
        const invite = await inviteRef(email).get();
        if (!invite.exists || invite.data().active !== true) throw new Error("No active invitation exists for this email.");
        handlingSignup = true;
        const credential = await auth.createUserWithEmailAndPassword(email, password);
        await memberRef(credential.user.uid).set({ email, role: "staff", active: true, createdAt: Date.now() });
        handlingSignup = false;
        await activate(credential.user);
      } catch (error) {
        handlingSignup = false;
        message(error);
      }
    });
  }

  async function renderStaffTools() {
    const section = document.getElementById("tab-members");
    if (!section || currentRole !== "owner") return;
    let box = document.getElementById("firebase-staff-tools");
    if (!box) {
      box = document.createElement("section");
      box.id = "firebase-staff-tools";
      box.className = "card";
      box.innerHTML = '<h3>Staff access</h3><p class="muted">Invite staff by email. They can create an account only after an active invitation is added.</p><form id="firebase-invite-form" class="inline-form"><label for="firebase-invite-email">Staff email</label><input id="firebase-invite-email" type="email" required><button class="primary-btn" type="submit">Send invite</button></form><p id="firebase-invite-message" class="muted" aria-live="polite"></p><div id="firebase-staff-list"></div>';
      section.prepend(box);
      box.querySelector("form").addEventListener("submit", async event => {
        event.preventDefault();
        const email = box.querySelector("#firebase-invite-email").value.trim().toLowerCase();
        const status = box.querySelector("#firebase-invite-message");
        try {
          await inviteRef(email).set({ email, active: true, createdBy: auth.currentUser.uid, createdAt: Date.now() });
          status.textContent = `Invitation enabled for ${email}. Share the app URL; they can create their own password there.`;
          event.target.reset();
          renderStaffTools();
        } catch (error) { status.textContent = error.message; }
      });
    }
    try {
      const root = db.collection("libraries").doc(LIBRARY_ID);
      const [invites, staff] = await Promise.all([root.collection("invites").get(), root.collection("members").get()]);
      const list = box.querySelector("#firebase-staff-list");
      list.replaceChildren();
      const heading = document.createElement("h4"); heading.textContent = "Invitations and staff"; list.appendChild(heading);
      const entries = [];
      invites.forEach(doc => entries.push({ email: doc.id, active: doc.data().active, uid: null }));
      staff.forEach(doc => entries.push({ email: doc.data().email || doc.id, active: doc.data().active === true, uid: doc.id }));
      const unique = [...new Map(entries.map(item => [`${item.email}:${item.uid || "invite"}`, item])).values()];
      if (!unique.length) { const empty = document.createElement("p"); empty.textContent = "No staff invitations yet."; list.appendChild(empty); }
      unique.forEach(item => {
        const row = document.createElement("div"); row.className = "firebase-staff-row";
        const label = document.createElement("span"); label.textContent = `${item.email} — ${item.uid ? "staff account" : "invitation"} (${item.active ? "active" : "revoked"})`;
        row.appendChild(label);
        if (item.active) {
          const button = document.createElement("button"); button.type = "button"; button.className = "danger-btn"; button.textContent = "Revoke";
          button.addEventListener("click", async () => {
            try {
              await inviteRef(item.email).set({ email: item.email, active: false, updatedAt: Date.now() }, { merge: true });
              if (item.uid) await memberRef(item.uid).update({ active: false });
              renderStaffTools();
            } catch (error) { box.querySelector("#firebase-invite-message").textContent = error.message; }
          });
          row.appendChild(button);
        }
        list.appendChild(row);
      });
    } catch (error) {
      box.querySelector("#firebase-invite-message").textContent = `Could not load staff: ${error.message}`;
    }
  }

  function start() {
    addAuthUi();
    const logoutButton = document.getElementById("admin-logout-btn");
    if (logoutButton) logoutButton.addEventListener("click", event => {
      event.stopImmediatePropagation();
      auth.signOut().catch(message);
    }, true);
  }

  Promise.resolve()
    .then(() => loadSdk("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"))
    .then(() => loadSdk("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"))
    .then(() => loadSdk("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"))
    .then(() => {
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(firebaseConfig);
      auth = firebase.auth(app);
      db = firebase.firestore(app);
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
      else start();
      auth.onAuthStateChanged(async user => {
        if (handlingSignup) return;
        if (!user) {
          cloudReady = false;
          document.getElementById("admin-app")?.classList.add("hidden");
          document.getElementById("login-gate")?.classList.remove("hidden");
          currentRole = null;
          return;
        }
        try { await activate(user); }
        catch (error) { console.error("Authentication/access check failed", error); message(error); }
      });
    })
    .catch(error => {
      console.error("Firebase initialization failed", error);
      const showError = () => { addAuthUi(); message(new Error("Firebase could not initialize. Check the Firebase configuration and network.")); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showError, { once: true });
      else showError();
    });
})();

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
