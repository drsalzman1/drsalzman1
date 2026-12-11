import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCOduE-kW-vDTDyKJJShP552AeXXEcp3p0",
  authDomain: "double-deck-pinochle.firebaseapp.com",
  projectId: "double-deck-pinochle",
  storageBucket: "double-deck-pinochle.firebasestorage.app",
  messagingSenderId: "769778115637",
  appId: "1:769778115637:web:2c0904fa5006a73808fd7c",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const modal = document.getElementById("auth-modal");
const closeModalBtn = document.getElementById("close-modal-btn");
const openLoginBtn = document.getElementById("open-login-btn");
const openProfileBtn = document.getElementById("open-profile-btn");
const navUserName = document.getElementById("nav-user-name");
const welcomeBanner = document.getElementById("welcome-banner");

const authView = document.getElementById("auth-view");
const verifyView = document.getElementById("verify-view");
const profileView = document.getElementById("profile-view");

const tabLogin = document.getElementById("tab-login");
const tabSignup = document.getElementById("tab-signup");
const nameGroup = document.getElementById("name-group");
const displayNameInput = document.getElementById("display-name");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const togglePwBtn = document.getElementById("toggle-pw");
const eyeOpen = document.getElementById("eye-open");
const eyeClosed = document.getElementById("eye-closed");
const submitBtn = document.getElementById("submit-btn");
const resetBtn = document.getElementById("reset-btn");
const authForm = document.getElementById("auth-form");
const authStatus = document.getElementById("auth-status");

const verifyEmailSpan = document.getElementById("verify-email");
const checkVerifiedBtn = document.getElementById("check-verified-btn");
const resendBtn = document.getElementById("resend-btn");
const verifyStatus = document.getElementById("verify-status");
const verifyLogoutBtn = document.getElementById("verify-logout-btn");

const userEmailSpan = document.getElementById("user-email");
const updateNameForm = document.getElementById("update-name-form");
const newNameInput = document.getElementById("new-name");
const appStatus = document.getElementById("app-status");
const logoutBtn = document.getElementById("logout-btn");

let isSignUpMode = false;
let isChecking = false;
let lockModalForVerify = false;

function showModalView(view) {
  [authView, verifyView, profileView].forEach((v) => v.classList.add("is-hidden"));
  view.classList.remove("is-hidden");
}

function showStatus(el, msg, type) {
  el.textContent = msg;
  el.className = `auth-status auth-status--${type}`;
}

function clearStatus(el) {
  el.textContent = "";
  el.className = "auth-status";
}

function setPwVisible(visible) {
  passwordInput.type = visible ? "text" : "password";
  eyeOpen.classList.toggle("is-hidden", visible);
  eyeClosed.classList.toggle("is-hidden", !visible);
  togglePwBtn.setAttribute("aria-label", visible ? "Hide password" : "Show password");
}

openLoginBtn.addEventListener("click", () => {
  showModalView(authView);
  modal.showModal();
});

openProfileBtn.addEventListener("click", () => {
  clearStatus(appStatus);
  newNameInput.value = auth.currentUser?.displayName || "";
  showModalView(profileView);
  modal.showModal();
});

closeModalBtn.addEventListener("click", () => {
  if (!lockModalForVerify) modal.close();
});

modal.addEventListener("cancel", (e) => {
  if (lockModalForVerify) e.preventDefault();
});

modal.addEventListener("click", (e) => {
  if (e.target === modal && !lockModalForVerify) modal.close();
});

togglePwBtn.addEventListener("click", () => {
  setPwVisible(passwordInput.type === "password");
});

async function verifyUserStatus({ silent = false } = {}) {
  const user = auth.currentUser;
  if (!user || user.emailVerified || isChecking || !navigator.onLine) return;

  isChecking = true;
  if (!silent) {
    clearStatus(verifyStatus);
    checkVerifiedBtn.disabled = true;
  }

  try {
    await user.reload();
    if (auth.currentUser?.emailVerified) {
      applyVerifiedUI(auth.currentUser);
      modal.close();
    } else if (!silent) {
      showStatus(verifyStatus, "Not verified yet. Click the link in your inbox first.", "error");
    }
  } catch (err) {
    if (!silent) showStatus(verifyStatus, formatError(err.code), "error");
  } finally {
    isChecking = false;
    if (!silent) checkVerifiedBtn.disabled = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") verifyUserStatus({ silent: true });
});

window.addEventListener("focus", () => {
  verifyUserStatus({ silent: true });
});

tabLogin.addEventListener("click", () => {
  isSignUpMode = false;
  tabLogin.classList.add("auth-tabs__tab--active");
  tabSignup.classList.remove("auth-tabs__tab--active");
  nameGroup.classList.add("is-hidden");
  displayNameInput.required = false;
  passwordInput.autocomplete = "current-password";
  setPwVisible(false);
  submitBtn.textContent = "Log In";
  resetBtn.classList.remove("is-hidden");
  clearStatus(authStatus);
});

tabSignup.addEventListener("click", () => {
  isSignUpMode = true;
  tabSignup.classList.add("auth-tabs__tab--active");
  tabLogin.classList.remove("auth-tabs__tab--active");
  nameGroup.classList.remove("is-hidden");
  displayNameInput.required = true;
  passwordInput.autocomplete = "new-password";
  setPwVisible(false);
  submitBtn.textContent = "Create Account";
  resetBtn.classList.add("is-hidden");
  clearStatus(authStatus);
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearStatus(authStatus);
  if (!navigator.onLine) {
    showStatus(authStatus, "You appear to be offline.", "error");
    return;
  }

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const displayName = displayNameInput.value.trim();
  submitBtn.disabled = true;

  try {
    if (isSignUpMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName });
      await sendEmailVerification(cred.user);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    authForm.reset();
    setPwVisible(false);
  } catch (err) {
    showStatus(authStatus, formatError(err.code), "error");
  } finally {
    submitBtn.disabled = false;
  }
});

checkVerifiedBtn.addEventListener("click", () => {
  verifyUserStatus({ silent: false });
});

resendBtn.addEventListener("click", async () => {
  clearStatus(verifyStatus);
  if (!auth.currentUser) return;
  resendBtn.disabled = true;

  try {
    await sendEmailVerification(auth.currentUser);
    showStatus(verifyStatus, "Verification email resent!", "success");
  } catch (err) {
    showStatus(verifyStatus, formatError(err.code), "error");
  } finally {
    setTimeout(() => { resendBtn.disabled = false; }, 15000);
  }
});

resetBtn.addEventListener("click", async () => {
  clearStatus(authStatus);
  const email = emailInput.value.trim();
  if (!email) {
    showStatus(authStatus, "Enter your email above first, then click Forgot password.", "error");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showStatus(authStatus, "If an account exists, a reset link has been sent.", "success");
  } catch (err) {
    showStatus(authStatus, formatError(err.code), "error");
  }
});

updateNameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearStatus(appStatus);
  const newName = newNameInput.value.trim();
  if (!newName || !auth.currentUser) return;

  try {
    await updateProfile(auth.currentUser, { displayName: newName });
    applyVerifiedUI(auth.currentUser);
    showStatus(appStatus, "Display name updated!", "success");
  } catch (err) {
    showStatus(appStatus, formatError(err.code), "error");
  }
});

logoutBtn.addEventListener("click", () => signOut(auth));
verifyLogoutBtn.addEventListener("click", () => signOut(auth));

function applyVerifiedUI(user) {
  const name = user.displayName || "User";
  lockModalForVerify = false;
  closeModalBtn.classList.remove("is-hidden");
  openLoginBtn.classList.add("is-hidden");
  openProfileBtn.classList.remove("is-hidden");
  navUserName.textContent = name;
  userEmailSpan.textContent = user.email;
  welcomeBanner.textContent = `Welcome back, ${name}!`;
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    lockModalForVerify = false;
    closeModalBtn.classList.remove("is-hidden");
    openLoginBtn.classList.remove("is-hidden");
    openProfileBtn.classList.add("is-hidden");
    welcomeBanner.textContent = "Welcome! Log in to save your progress and settings.";
    showModalView(authView);
    if (modal.open) modal.close();
  } else if (!user.emailVerified) {
    lockModalForVerify = true;
    closeModalBtn.classList.add("is-hidden");
    verifyEmailSpan.textContent = user.email;
    clearStatus(verifyStatus);
    showModalView(verifyView);
    if (!modal.open) modal.showModal();
  } else {
    applyVerifiedUI(user);
    if (modal.open && !profileView.classList.contains("is-hidden")) return;
    if (modal.open) modal.close();
  }
});

function formatError(code) {
  const map = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/email-already-in-use": "An account with this email exists.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Try again later."
  };
  return map[code] || `Authentication error (${code}).`;
}
