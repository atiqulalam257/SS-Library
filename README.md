# S.S. Library

A responsive admin dashboard for managing library seats, members, monthly fees and payment receipts.

## Features

- Starts with 500 seats; admins can change the capacity without deleting occupied seats.
- Add, edit and remove members, set an individual monthly fee (default ₹500), assign seats, and exchange seats between members.
- Optional profile image and Aadhaar card image fields on the member form. Both are compressed as JPEG to 50 KiB or less before Firebase Storage upload; edits show the saved image, allow replacement uploads, and offer downloads from member details.
- Hourly, day-basis, and monthly reservations for unassigned seats; date overlap checks prevent double-booking. Reservations include customer, time period, amount and payment status and can be cancelled.
- Track month-wise fee dues, record multiple months per payment, and save payment mode, amount, date and reference details.
- Generate printable receipts for cash, UPI and bank-transfer payments.
- Dashboard monthly collection report with a non-editable month dropdown for the current month and previous five months. Collection is grouped by payment date.

## Data and privacy

Booking records are stored in this browser and synchronized to Firebase when configured and reachable. Image uploads require Firebase Storage rules allowing authenticated owner/staff access and a 50 KiB JPEG limit. Aadhaar and profile images are sensitive: collect them only when needed, with consent, and limit access to authorized staff.

## Run locally

Open `index.html` in a browser or run `npx serve .`.
