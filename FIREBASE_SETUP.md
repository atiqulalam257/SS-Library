# Firebase setup (free Spark plan)

Firebase is the selected backend for this static HTML/JavaScript app. The Spark plan has no-cost quotas, subject to Firebase's current limits and terms; it is not a guarantee of unlimited usage. Hosting, authentication, and Firestore all require a Firebase project owned by the library administrator.

## Create and configure the project

1. Sign in at [Firebase Console](https://console.firebase.google.com/) and create a project.
2. In **Build → Authentication → Get started**, enable **Email/Password**. Create the administrator account yourself. Do not use the old client-side PIN as cloud authentication.
3. In **Build → Firestore Database**, create a database and deploy the rules from `firestore.rules`.
4. In **Project settings → General → Your apps**, register a Web app and copy its Firebase web config. The web config is public client configuration, not an admin credential. Never put a service-account JSON/private key in this website.
5. Send the Web app config (the `apiKey`, `authDomain`, `projectId`, `appId` fields) and tell me whether only one administrator account should have access. I can then wire the existing app to Firebase Auth and Firestore without changing providers.

## Security model

The included rules scope every library's data to the authenticated user's UID. This is appropriate for a single-owner library account. If multiple staff/admin accounts need to share the same library data, access should be granted through an explicit allowlist/role model rather than weakening the rules to allow all signed-in users.

Do not create Firestore in test mode or deploy permissive rules. Data should not be considered cloud-backed until the app is configured, authenticated, and successfully loading/saving Firestore records. Existing browser `localStorage` remains on the device until migration is deliberately implemented and verified.

## Deploying the static site

The current site can remain on its existing static host. Firebase Hosting is optional; Firebase Authentication and Firestore can be used from another HTTPS static host. Add the deployed site URL under **Authentication → Settings → Authorized domains**.
