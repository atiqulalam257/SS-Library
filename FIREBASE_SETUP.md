# Firebase setup and staff access

Firebase Authentication, Firestore, and member-photo Storage integration are in the app. Existing browser data is not migrated; app records are stored in Firestore at `libraries/ss-library/state/current`.

## One-time Firebase Console setup

1. In **Authentication → Sign-in method**, enable **Email/Password**.
2. In **Authentication → Users**, confirm the owner account `atiqulalam143@gmail.com` exists and has UID `UaZp8Zlxm6eBt9Tvohtw7M8xLw42`.
3. In **Authentication → Settings → Authorized domains**, ensure `ss-library-three.vercel.app` is listed.
4. Open **Firestore → Rules**, publish `firestore.rules`.
5. Open **Storage → Get started** if Storage has not been enabled. In **Storage → Rules**, publish `storage.rules`. Storage security rules allow only the fixed owner or active staff, and accept JPEGs up to 500 KiB.
6. Enable Email/Password sign-in if not already enabled. Deploy the site to Vercel and open it over HTTPS.

## Member photos

The optional member photo field on Add/Edit Member supports camera capture on compatible mobile devices. Before upload, the browser resizes the photo to at most 900 px on its longest side and compresses it to JPEG (maximum 450 KiB). The photo is stored under `member-photos/{memberId}/...`; its Storage path and download URL are stored on the member record in Firestore. Replacing a photo deletes the previous object after the new member record is saved. Removing a member also deletes that member's photo from Storage.

Photos can contain personal data. Obtain the member's consent, limit staff access appropriately, and avoid using photos for identity documents. Firebase download URLs contain access tokens and should be treated as private links; rotating/revoking Storage access does not make an already-shared token URL secret again.

## Invite staff

After the owner signs in, go to **Members → Staff access**, enter each staff email, and select **Send invite**. Staff open the deployed URL, enter that invited email and a password of at least 6 characters, then click **Create invited staff account**. Use **Revoke** in Staff access to disable the invitation and staff data access.

## Security and cost notes

- Firebase Web config is public client configuration, not an admin credential. Never put service-account keys in browser code.
- Firestore rules restrict library state to the fixed owner UID or an active staff profile. Storage rules separately restrict photo files to the same users.
- Local records are deliberately not copied to Firestore by this integration.
- Firebase Storage availability, quotas, and pricing depend on the project's bucket configuration and current Firebase plan; verify in Firebase Console before enabling uploads. The app enforces a 450 KiB compressed-photo target and 500 KiB Storage Rules maximum.
