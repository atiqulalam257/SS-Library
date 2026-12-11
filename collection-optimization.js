// Firebase Auth + Firestore bridge for SS-Library Admin & Sub-Admins.
(() => {
  const OWNER_UID = "UaZp8Zlxm6eBt9Tvohtw7M8xLw42";
  const LIBRARY_ID = "ss-library";
  const APP_KEYS = ["alamLibrarySeats", "alamLibraryMembers", "alamLibraryAdminPin", "alamLibrarySeatCapacity", "alamLibraryPayments", "alamLibrarySeatBookings"];
  const defaults = {
    alamLibrarySeats: [],
    alamLibraryMembers: [],
    alamLibraryAdminPin: "1234",
    alamLibrarySeatCapacity: 500,
    alamLibraryPayments: [],
    alamLibrarySeatBookings: []
  };

  const cache = Object.create(null);
  const storageGet = Storage.prototype.getItem;
  const storageSet = Storage.prototype.setItem;
  const storageRemove = Storage.prototype.removeItem;
  let cloudReady = false;
  let saveTimer = null;
  let auth = null;
  let db = null;
  let currentRole = null; // 'owner' or 'staff'

  // Intercept localStorage to sync with Firestore
  Storage.prototype.getItem = function(key) {
    if (APP_KEYS.includes(key)) {
      if (key in cache) return cache[key];
      const localVal = storageGet.call(localStorage, key);
      if (localVal !== null) {
        cache[key] = localVal;
        return localVal;
      }
      return JSON.stringify(defaults[key]);
    }
    return storageGet.call(localStorage, key);
  };

  Storage.prototype.setItem = function(key, value) {
    if (APP_KEYS.includes(key)) {
      cache[key] = value;
      storageSet.call(localStorage, key, value);
      if (cloudReady && db && auth && auth.currentUser) {
        scheduleCloudSave();
      }
      return;
    }
    return storageSet.call(localStorage, key, value);
  };

  Storage.prototype.removeItem = function(key) {
    if (APP_KEYS.includes(key)) {
      delete cache[key];
      storageRemove.call(localStorage, key);
      if (cloudReady && db && auth && auth.currentUser) {
        scheduleCloudSave();
      }
      return;
    }
    return storageRemove.call(localStorage, key);
  };

  function scheduleCloudSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (!db || !auth || !auth.currentUser) return;
      try {
        const payload = {};
        for (const k of APP_KEYS) {
          const raw = storageGet.call(localStorage, k);
          try { payload[k] = raw ? JSON.parse(raw) : defaults[k]; } catch { payload[k] = defaults[k]; }
        }
        payload.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
        payload.updatedBy = auth.currentUser.uid;
        await db.collection("libraries").doc(LIBRARY_ID).collection("state").doc("current").set(payload, { merge: true });
        console.log("SS-Library state synchronized to Firestore.");
      } catch (err) {
        console.error("Failed to sync state to Firestore:", err);
      }
    }, 1200);
  }

  async function loadCloudState() {
    if (!db) return;
    try {
      const docSnap = await db.collection("libraries").doc(LIBRARY_ID).collection("state").doc("current").get();
      if (docSnap.exists) {
        const data = docSnap.data();
        for (const k of APP_KEYS) {
          if (data[k] !== undefined) {
            const val = JSON.stringify(data[k]);
            cache[k] = val;
            storageSet.call(localStorage, k, val);
          }
        }
        console.log("Loaded SS-Library state from Firestore.");
      } else {
        // Initialize default cloud state if not exists
        await scheduleCloudSave();
      }
    } catch (err) {
      console.warn("Could not load cloud state (using local cache):", err);
    }
  }

  async function initFirebaseBridge() {
    if (!window.firebase || !window.firebaseConfig) {
      console.warn("Firebase SDK or firebaseConfig not found. Running in offline/local mode.");
      return;
    }
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(window.firebaseConfig);
      }
      auth = firebase.auth();
      db = firebase.firestore();

      auth.onAuthStateChanged(async user => {
        const loginGate = document.getElementById("login-gate");
        const adminApp = document.getElementById("admin-app");

        if (!user) {
          currentRole = null;
          cloudReady = false;
          if (loginGate) loginGate.classList.remove("hidden");
          if (adminApp) adminApp.classList.add("hidden");
          updateTabVisibility();
          return;
        }

        // User is logged in, verify role (owner or active staff)
        try {
          if (user.uid === OWNER_UID) {
            currentRole = 'owner';
          } else {
            // Check member/staff record in Firestore
            const memberDoc = await db.collection("libraries").doc(LIBRARY_ID).collection("members").doc(user.uid).get();
            if (memberDoc.exists && memberDoc.data().role === 'staff' && memberDoc.data().active === true) {
              currentRole = 'staff';
            } else {
              // Not authorized staff or disabled
              await auth.signOut();
              alert("Your account is not authorized or has been deactivated.");
              return;
            }
          }

          // Load state from Firestore
          await loadCloudState();
          cloudReady = true;

          if (loginGate) loginGate.classList.add("hidden");
          if (adminApp) adminApp.classList.remove("hidden");
          updateTabVisibility();

          // Initialize dashboard/renders if available
          window.initData?.();
          window.renderAll?.();
          if (typeof renderSubAdmins === 'function') renderSubAdmins();

        } catch (roleErr) {
          console.error("Role verification failed:", roleErr);
          alert("Error verifying admin privileges. Please try again.");
          await auth.signOut();
        }
      });

    } catch (e) {
      console.error("Firebase initialization failed:", e);
    }
  }

  function updateTabVisibility() {
    const ownerTabs = document.querySelectorAll(".owner-only-tab");
    ownerTabs.forEach(tab => {
      if (currentRole === 'owner') {
        tab.classList.remove("hidden");
      } else {
        tab.classList.add("hidden");
      }
    });
  }

  // Setup UI event listeners for Login & Sub-Admin management
  function setupAdminUI() {
    // Login form submit
    const loginForm = document.getElementById("firebase-login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", async e => {
        e.preventDefault();
        const email = document.getElementById("admin-email").value.trim();
        const password = document.getElementById("admin-password").value;
        const errElem = document.getElementById("auth-error-msg");
        if (errElem) errElem.classList.add("hidden");

        const submitBtn = document.getElementById("admin-login-submit-btn");
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Signing In..."; }

        try {
          if (!auth) throw new Error("Firebase Auth not initialized.");
          await auth.signInWithEmailAndPassword(email, password);
        } catch (err) {
          console.error("Login error:", err);
          if (errElem) {
            errElem.textContent = err.message || "Invalid email or password.";
            errElem.classList.remove("hidden");
          } else {
            alert(err.message || "Login failed.");
          }
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Sign In"; }
        }
      });
    }

    // Logout button handler
    const logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        if (auth) {
          await auth.signOut();
        }
        window.logoutAdmin?.();
      });
    }

    // Create Sub-Admin form
    const saForm = document.getElementById("create-subadmin-form");
    if (saForm) {
      saForm.addEventListener("submit", async e => {
        e.preventDefault();
        if (currentRole !== 'owner') {
          alert("Only the owner can create sub-admins.");
          return;
        }

        const name = document.getElementById("sa-name").value.trim();
        const email = document.getElementById("sa-email").value.trim().toLowerCase();
        const password = document.getElementById("sa-password").value;
        const statusElem = document.getElementById("sa-form-status");
        const btn = document.getElementById("btn-create-sa");

        if (!name || !email || !password) {
          alert("Please fill in all fields.");
          return;
        }

        if (password.length < 6) {
          alert("Password must be at least 6 characters.");
          return;
        }

        if (statusElem) statusElem.textContent = "Creating sub-admin account & invite...";
        if (btn) btn.disabled = true;

        try {
          // 1. Create invite document in Firestore so security rules allow staff signup or pre-auth creation
          await db.collection("libraries").doc(LIBRARY_ID).collection("invites").doc(email).set({
            email,
            name,
            role: "staff",
            active: true,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });

          // Note: Creating another Firebase Auth user programmatically from the client SDK 
          // requires either Admin SDK (cloud function) or secondary Firebase app instance so current owner doesn't get logged out!
          const secondaryApp = firebase.initializeApp(window.firebaseConfig, "secondaryApp");
          const secondaryAuth = secondaryApp.auth();
          
          const cred = await secondaryAuth.createUserWithEmailAndPassword(email, password);
          const newUserId = cred.user.uid;
          await secondaryAuth.signOut();
          await secondaryApp.delete();

          // 2. Create member/staff record in Firestore under libraries/ss-library/members/{newUserId}
          await db.collection("libraries").doc(LIBRARY_ID).collection("members").doc(newUserId).set({
            id: newUserId,
            name,
            email,
            role: "staff",
            active: true,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
          });

          if (statusElem) statusElem.textContent = "Sub-admin created successfully!";
          saForm.reset();
          renderSubAdmins();
        } catch (err) {
          console.error("Sub-admin creation failed:", err);
          if (statusElem) statusElem.textContent = "Error: " + (err.message || "Could not create sub-admin.");
          alert("Failed to create sub-admin: " + (err.message || "Unknown error"));
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }
  }

  // Render Sub-Admins list table
  window.renderSubAdmins = async function() {
    const tbody = document.getElementById("subadmins-list-body");
    if (!tbody || currentRole !== 'owner' || !db) return;

    tbody.innerHTML = '<tr><td colspan="5" class="muted" style="text-align: center; padding: 16px;">Loading sub-admins...</td></tr>';

    try {
      const snap = await db.collection("libraries").doc(LIBRARY_ID).collection("members")
        .where("role", "==", "staff")
        .get();

      if (snap.empty) {
        tbody.innerHTML = '<tr><td colspan="5" class="muted" style="text-align: center; padding: 16px;">No sub-admins created yet.</td></tr>';
        return;
      }

      tbody.replaceChildren();
      snap.forEach(doc => {
        const staff = doc.data();
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${escapeHtml(staff.name || "-")}</td>
          <td>${escapeHtml(staff.email || "-")}</td>
          <td><span style="background: var(--surface-hover); padding: 3px 8px; border-radius: 6px; font-size: 12px; font-weight: 600;">Sub-Admin</span></td>
          <td><span style="color: ${staff.active !== false ? 'var(--available)' : 'var(--booked)'}; font-weight: 600;">${staff.active !== false ? 'Active' : 'Deactivated'}</span></td>
          <td class="action-cell">
            <button class="small-btn toggle-staff-status" data-id="${staff.id}" data-active="${staff.active !== false}" type="button">
              ${staff.active !== false ? 'Deactivate' : 'Activate'}
            </button>
            <button class="danger-btn remove-staff" data-id="${staff.id}" type="button">Remove</button>
          </td>
        `;

        tr.querySelector(".toggle-staff-status").addEventListener("click", async () => {
          const uid = staff.id;
          const nextActive = staff.active === false;
          if (!confirm(`${nextActive ? 'Activate' : 'Deactivate'} ${staff.name}?`)) return;
          try {
            await db.collection("libraries").doc(LIBRARY_ID).collection("members").doc(uid).update({ active: nextActive });
            if (staff.email) {
              await db.collection("libraries").doc(LIBRARY_ID).collection("invites").doc(staff.email).update({ active: nextActive });
            }
            renderSubAdmins();
          } catch (err) {
            alert("Failed to update status: " + err.message);
          }
        });

        tr.querySelector(".remove-staff").addEventListener("click", async () => {
          const uid = staff.id;
          if (!confirm(`Permanently remove sub-admin ${staff.name}?`)) return;
          try {
            await db.collection("libraries").doc(LIBRARY_ID).collection("members").doc(uid).delete();
            if (staff.email) {
              await db.collection("libraries").doc(LIBRARY_ID).collection("invites").doc(staff.email).delete();
            }
            renderSubAdmins();
          } catch (err) {
            alert("Failed to remove sub-admin: " + err.message);
          }
        });

        tbody.appendChild(tr);
      });

    } catch (err) {
      console.error("Error loading sub-admins:", err);
      tbody.innerHTML = `<tr><td colspan="5" class="error-text" style="text-align: center; padding: 16px;">Failed to load sub-admins: ${escapeHtml(err.message)}</td></tr>`;
    }
  };

  function escapeHtml(text) {
    const element = document.createElement("span");
    element.textContent = String(text ?? "");
    return element.innerHTML;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      initFirebaseBridge();
      setupAdminUI();
    });
  } else {
    initFirebaseBridge();
    setupAdminUI();
  }
})();
