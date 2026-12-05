# Firebase setup and staff access

Firebase Authentication and Firestore are wired into the existing app. Browser localStorage records for this app are cleared once on first load after this version; existing browser data is not migrated. New state is saved to Firestore at `libraries/ss-library/state/current`.

## One-time Firebase Console setup

1. In **Authentication → Sign-in method**, enable **Email/Password**.
2. In **Authentication → Users**, confirm the owner account `atiqulalam143@gmail.com` exists and has UID `UaZp8Zlxm6eBt9Tvohtw7M8xLw42`.
3. In **Authentication → Settings → Authorized domains**, ensure `ss-library-three.vercel.app` is listed.
4. Firestore is already created in `asia-south2`. Open **Firestore → Rules**, paste the contents of `firestore.rules`, and click **Publish**.
5. Deploy the site to Vercel and open it over HTTPS. Sign in as the owner with the password set in Firebase Authentication.

## Invite staff

After the owner signs in, go to **Members → Staff access**, enter each staff email, and select **Send invite**. Staff open the deployed URL, enter that invited email and a password of at least 6 characters, then click **Create invited staff account**. The app only allows account creation for an email with an active Firestore invitation. Use **Revoke** in Staff access to disable the invitation and, where applicable, the staff account's data access.

## Data and security notes

- The Firebase Web config in `collection-optimization.js` is public client configuration; it is not an admin credential. Never put service-account keys in browser code.
- The Firestore rules restrict the shared library data to the fixed owner UID or an active staff profile. Staff cannot invite, revoke, or change roles.
- Do not publish permissive test rules. Do not rely on the former client-side PIN for authentication.
- Local records are deliberately not copied to Firestore. Once this code is deployed, the app removes its five legacy localStorage records once and initializes a clean shared library state.
- Analytics is not required for authentication or Firestore and is intentionally not initialized.
