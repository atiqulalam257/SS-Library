# Firebase setup and staff access

Firebase Authentication, Firestore, and member-photo Storage integration are in the app. Existing browser data is not migrated; app records are stored in Firestore at `libraries/ss-library/state/current`.

## One-time Firebase Console setup

1. In **Authentication → Sign-in method**, enable **Email/Password**.
2. In **Authentication → Users**, confirm the owner account `atiqulalam143@gmail.com` exists and has UID `UaZp8Zlxm6eBt9Tvohtw7M8xLw42`.
3. In **Authentication → Settings → Authorized domains**, ensure `ss-library-three.vercel.app` is listed.
4. Open **Firestore → Rules**, publish `firestore.rules`.
5. Open **Storage → Get started** if needed, then publish `storage.rules` in **Storage → Rules**. The rule permits only the owner or active staff and limits JPEG uploads to 50 KiB.
6. Deploy the site to Vercel and open it over HTTPS.

## Member photos

The optional member photo field supports camera capture on compatible mobile devices. Before upload, the browser resizes the image and iteratively reduces JPEG quality and dimensions until the image is **50 KiB or less**. If it cannot meet that limit, it asks the user to select a simpler/smaller photo and does not upload it. Storage Rules enforce the same 50 KiB maximum. Photos are stored under `member-photos/{memberId}/...`; the path and download URL are stored on the member record. Replacing a photo deletes the previous object after the updated member record is saved. Removing a member also deletes that member's photo from Storage.

Photos can contain personal data. Obtain consent, restrict staff access, and avoid using photos for identity documents. Firebase download URLs contain access tokens and should be treated as private links.

## Invite staff

After the owner signs in, go to **Members → Staff access**, enter each staff email, and select **Send invite**. Staff open the deployed URL, enter that invited email and a password of at least 6 characters, then click **Create invited staff account**. Use **Revoke** in Staff access to disable the invitation and staff data access.

## Security and cost notes

- Firebase Web config is public client configuration, not an admin credential. Never put service-account keys in browser code.
- Firestore rules restrict library state to the fixed owner UID or an active staff profile. Storage rules separately restrict photo files to the same users.
- Existing browser records are not migrated to Firestore by this integration.
- Firebase Storage availability, quotas, and pricing depend on the project's bucket configuration and current Firebase plan; verify in Firebase Console.
