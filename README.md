# S.S. Library

A responsive admin dashboard for managing library seats, members, monthly fees and payment receipts.

## Features

- Starts with 500 seats; admins can change the capacity without deleting occupied seats.
- Add, edit and remove members, set an individual monthly fee (default ₹500), assign seats, and exchange seats between members.
- Track month-wise fee dues, record multiple months per payment, and save payment mode, amount, date and reference details.
- Generate printable receipts for cash, UPI and bank-transfer payments.
- Red membership expiry warning is shown when a paid membership expires within seven days or has expired.
- Dashboard monthly collection report with a non-editable month dropdown for the current month and previous five months. Collection is grouped by payment date.
- Payment/receipt history is retained for the current calendar month and previous 11 months. Older dated payment records are automatically removed when the app loads or a payment is saved.
- Member fee-coverage history is retained because it is needed to calculate paid-through dates and pending dues.

## Run locally

Open `index.html` in a browser or run:

```bash
npx serve .
```

## Data and security note

This is a static front-end app. Its records and default admin PIN (`1234`) are stored in the browser's local storage on that device; they are not synced between devices and the PIN is not server-side authentication. Back up browser data before clearing site storage.

Firebase setup notes and restrictive Firestore rules are provided in `FIREBASE_SETUP.md` and `firestore.rules`. The app is not cloud-connected until Firebase configuration and authentication are deliberately implemented.

## GitHub Pages

Open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
