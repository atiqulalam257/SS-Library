import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { getFirestore, doc, setDoc } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

document.getElementById('loginBtn').addEventListener('click', async () => {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    try {
        await signInWithEmailAndPassword(auth, email, password);
        alert("Logged in!");
        document.getElementById('subAdminForm').style.display = 'block';
    } catch (e) {
        alert(e.message);
    }
});

document.getElementById('createSubAdminBtn').addEventListener('click', async () => {
    const email = document.getElementById('subEmail').value;
    try {
        await setDoc(doc(db, "admins", email), { role: "sub-admin" });
        alert("Sub-admin created!");
    } catch (e) {
        alert(e.message);
    }
});
