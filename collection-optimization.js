// Firebase Auth + Firestore bridge for the existing localStorage-based UI.
// This intentionally starts with a blank cloud state; it does not migrate browser data.
(() => {
  const OWNER_UID = "UaZp8Zlxm6eBt9Tvohtw7M8xLw42";
  const LIBRARY_ID = "ss-library";
  const RESET_MARKER = "ssLibraryFirebaseResetV1";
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
  let saveTimer;
  let auth;
  let db;
  let currentRole = null;
  let handlingSignup = false;

  // Clear only this app's old local records once. Other site storage is untouched.
