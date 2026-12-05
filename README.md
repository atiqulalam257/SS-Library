# S.S. Library

A responsive admin dashboard for managing library seats, members, monthly fees and payment receipts.

## Features

- Starts with 500 seats; admins can change the capacity without deleting occupied seats.
- Add, edit and remove members, set an individual monthly fee (default ₹500), assign seats, and exchange seats between members.
- Track month-wise fee dues, record multiple months per payment, and save payment mode, amount, date and reference details.
- Generate printable receipts for cash, UPI and bank-transfer payments.
- Seat detail panel supports time-based seat reservations: hourly, day-basis, or monthly, with customer details, start date/time, duration, manually entered total price, and payment status.
- Reservation windows are checked for overlap per seat; future reservations are supported and bookings can be cancelled. A seat assigned to a monthly member is not available for time-based bookings.
- Booking data is stored in this browser and synchronized to Firebase when Firebase is configured and reachable. If cloud sync is unavailable, the booking remains saved locally on this device.
- Optional member portrait and Aadhaar card images are compressed to 50 KB or less before upload.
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

This is a static front-end app. Its records and default admin PIN (`1234`) are stored in the browser's local storage on that device; the PIN is not server-side authentication. Firebase setup notes and restrictive Firestore rules are provided in `FIREBASE_SETUP.md` and `firestore.rules`.

## GitHub Pages

Open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
