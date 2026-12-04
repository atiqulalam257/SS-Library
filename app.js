// app.js – Alam Library seat booking SPA (mobile-first, dark theme, localStorage)

const CONFIG = {
    rows: 5,
    seatsPerRow: 8,
    storageKey: "alamLibrarySeats",
    adminPinKey: "alamLibraryAdminPin",
    defaultAdminPin: "1234"
};

function getSeats() {
    const data = localStorage.getItem(CONFIG.storageKey);
    return data ? JSON.parse(data) : null;
}

function setSeats(seats) {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(seats));
}

function initSeats() {
    if (!getSeats()) {
        const seats = [];
        let id = 1;
        for (let r = 0; r < CONFIG.rows; r++) {
            for (let s = 0; s < CONFIG.seatsPerRow; s++) {
                seats.push({ id: id++, occupiedBy: null });
            }
        }
        setSeats(seats);
    }
    if (!localStorage.getItem(CONFIG.adminPinKey)) {
        localStorage.setItem(CONFIG.adminPinKey, CONFIG.defaultAdminPin);
    }
}

function renderSeats() {
    const container = document.getElementById("seat-grid");
    if (!container) return;
    const seats = getSeats();
    container.innerHTML = "";

    seats.forEach(seat => {
        const btn = document.createElement("button");
        btn.className = "seat-btn";
        btn.dataset.id = seat.id;

        if (seat.occupiedBy) {
            btn.classList.add("booked");
            btn.textContent = seat.occupiedBy;
            btn.title = `Booked by ${seat.occupiedBy}`;
        } else {
            btn.classList.add("available");
            btn.textContent = "🪑";
            btn.title = "Available";
        }

        btn.addEventListener("click", () => {
            if (document.body.dataset.admin === "true") {
                if (seat.occupiedBy) {
                    if (confirm(`Free seat #${seat.id} (booked by ${seat.occupiedBy})?`)) {
                        freeSeat(seat.id);
                    }
                }
            } else {
                if (!seat.occupiedBy) {
                    const name = prompt("Enter your name to book this seat:");
                    if (name && name.trim()) {
                        bookSeat(seat.id, name.trim());
                    }
                } else {
                    alert(`Seat already booked by ${seat.occupiedBy}`);
                }
            }
        });

        container.appendChild(btn);
    });
}

function bookSeat(seatId, name) {
    const seats = getSeats();
    const seat = seats.find(s => s.id === seatId);
    if (!seat) return;
    seat.occupiedBy = name;
    setSeats(seats);
    renderSeats();
}

function freeSeat(seatId) {
    const seats = getSeats();
    const seat = seats.find(s => s.id === seatId);
    if (!seat) return;
    seat.occupiedBy = null;
    setSeats(seats);
    renderSeats();
    renderAdminSeatList();
}

function isAdminMode() {
    return document.body.dataset.admin === "true";
}

function unlockAdmin() {
    const pinInput = document.getElementById("adminPinInput");
    const pin = pinInput ? pinInput.value : "";
    const storedPin = localStorage.getItem(CONFIG.adminPinKey);
    const errorEl = document.getElementById("pinError");

    if (pin === storedPin) {
        document.body.dataset.admin = "true";
        const loginView = document.getElementById("adminLoginView");
        const dashView = document.getElementById("adminDashboardView");
        if (loginView) loginView.classList.add("hidden");
        if (dashView) dashView.classList.remove("hidden");
        if (errorEl) errorEl.classList.add("hidden");
        if (pinInput) pinInput.value = "";
        renderAdminSeatList();
        showAdminPanel();
    } else {
        if (errorEl) errorEl.classList.remove("hidden");
        if (pinInput) pinInput.value = "";
    }
}

function logoutAdmin() {
    document.body.dataset.admin = "false";
    const loginView = document.getElementById("adminLoginView");
    const dashView = document.getElementById("adminDashboardView");
    if (loginView) loginView.classList.remove("hidden");
    if (dashView) dashView.classList.add("hidden");
    hideAdminPanel();
}

function showAdminPanel() {
    const panel = document.getElementById("admin-panel");
    if (panel) panel.classList.remove("hidden");
}

function hideAdminPanel() {
    const panel = document.getElementById("admin-panel");
    if (panel) panel.classList.add("hidden");
}

function renderAdminSeatList() {
    const list = document.getElementById("admin-seat-list");
    if (!list) return;
    const seats = getSeats();
    list.innerHTML = "";
    seats.filter(s => s.occupiedBy).forEach(seat => {
        const item = document.createElement("div");
        item.className = "user-item";
        item.innerHTML = `<span>Seat #${seat.id}: ${seat.occupiedBy}</span>
            <button class="danger-btn" data-seat-id="${seat.id}">Free</button>`;
        list.appendChild(item);
    });

    list.querySelectorAll("button").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = Number(btn.dataset.seatId);
            if (confirm(`Free seat #${id}?`)) {
                freeSeat(id);
            }
        });
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initSeats();
    renderSeats();

    const openBtn = document.getElementById("admin-open-btn");
    if (openBtn) openBtn.addEventListener("click", () => {
        document.body.dataset.admin = "false";
        const loginView = document.getElementById("adminLoginView");
        const dashView = document.getElementById("adminDashboardView");
        if (loginView) loginView.classList.remove("hidden");
        if (dashView) dashView.classList.add("hidden");
        showAdminPanel();
    });

    const unlockBtn = document.getElementById("admin-unlock-btn");
    if (unlockBtn) unlockBtn.addEventListener("click", unlockAdmin);

    const closeBtn = document.getElementById("closeAdmin");
    if (closeBtn) closeBtn.addEventListener("click", logoutAdmin);

    const logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) logoutBtn.addEventListener("click", logoutAdmin);
});
