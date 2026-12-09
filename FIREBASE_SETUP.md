# Firebase setup and staff access

Firebase Authentication, Firestore, and member-photo Storage integration are in the app. Existing browser data is not migrated; app records are stored in Firestore at `libraries/ss-library/state/current`.

## One-time Firebase Console setup

1. In **Authentication → Sign-in method**, enable **Email/Password**.
2. In **Authentication → Users**, confirm the owner account `atiqulalam143@gmail.com` exists and has UID `UaZp8Zlxm6eBt9Tvohtw7M8xLw42`.
3. In **Authentication → Settings → Authorized domains**, ensure `ss-library-three.vercel.app` is listed.
4. Open **Firestore → Rules**, publish `firestore.rules`.
5. Open **Storage → Get started** if needed, then publish `storage.rules` in **Storage → Rules**. The rule permits only the owner or active staff and limits JPEG uploads to 50 KiB.
6. Deploy the site to Vercel and open it over HTTPS.

## Member and Aadhaar card images

The optional member portrait and Aadhaar card image are compressed in the browser to **50 KiB or less each** before upload. The browser iteratively reduces JPEG quality and dimensions; an image that cannot meet the limit is not uploaded and prompts the user to select a simpler/smaller image. Storage Rules enforce the same 50 KiB maximum. Images are stored under `member-photos/{memberId}/...`; their Storage paths and download URLs are saved with the member record. A replacement image is removed from Storage after the new image and member record are saved. Removing a member deletes both stored images.

The Aadhaar number field has been replaced with an optional card-image upload. The seat detail panel shows the member portrait and Aadhaar card image when available; click either image to open it. Legacy Aadhaar numbers are no longer displayed and are cleared when the member record is next saved.

Aadhaar images and member photos contain sensitive personal data. Obtain explicit consent, restrict staff access, and do not upload Aadhaar images unless genuinely necessary. Firebase download URLs contain access tokens and should be treated as private links; share them only with authorized people.

## Invite staff

After the owner signs in, go to **Members → Staff access**, enter each staff email, and select **Send invite**. Staff open the deployed URL, enter that invited email and a password of at least 6 characters, then click **Create invited staff account**. Use **Revoke** in Staff access to disable the invitation and staff data access.

## Security and cost notes

- Firebase Web config is public client configuration, not an admin credential. Never put service-account keys in browser code.
- Firestore rules restrict library state to the fixed owner UID or an active staff profile. Storage rules separately restrict image files to the same users.
- Existing browser records are not migrated to Firestore by this integration.
- Firebase Storage availability, quotas, and pricing depend on the project's bucket configuration and current Firebase plan; verify in Firebase Console.
