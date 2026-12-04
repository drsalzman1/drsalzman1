import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyBX8nLKkzCP1q4yWILhMOeu0vCHOo9Ap6I",
    authDomain: "pinochle-game.firebaseapp.com",
    projectId: "pinochle-game",
    storageBucket: "pinochle-game.firebasestorage.app",
    messagingSenderId: "1018622349677",
    appId: "1:1018622349677:web:308ea3a93b3760ee01ca64"
  };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

await auth.authStateReady();

const isPrimaryTab = sessionStorage.getItem("primaryTab") === "1";

if (auth.currentUser?.uid && !isPrimaryTab) {
  await setPersistence(auth, browserSessionPersistence);
  await signOut(auth);
} else {
  sessionStorage.setItem("primaryTab", "1");
  await setPersistence(auth, browserLocalPersistence);
}

const authView = document.getElementById("auth-view");
const chatView = document.getElementById("chat-view");
const userLabel = document.getElementById("user-label");
const logoutBtn = document.getElementById("logout-btn");

const openSigninBtn = document.getElementById("open-signin-btn");
const signinDialog = document.getElementById("signin-dialog");
const signupDialog = document.getElementById("signup-dialog");
const signinForm = document.getElementById("signin-form");
const signupForm = document.getElementById("signup-form");
const signinStatus = document.getElementById("signin-status");
const signupError = document.getElementById("signup-error");

const editNameBtn = document.getElementById("edit-name-btn");
const nameDialog = document.getElementById("name-dialog");
const nameForm = document.getElementById("name-form");
const editNameInput = document.getElementById("edit-name-input");
const nameError = document.getElementById("name-error");

const onlineCount = document.getElementById("online-count");
const onlineList = document.getElementById("online-list");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const messageList = document.getElementById("message-list");

const EYE_OPEN_SVG = `
  <svg class="password-field__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>`;

const EYE_OFF_SVG = `
  <svg class="password-field__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>`;

let ablyClient = null;
let channel = null;

function getPlayerName(user) {
  return user.displayName?.trim() || user.email.split("@")[0];
}

function setSigninStatus(message, isError = false) {
  signinStatus.textContent = message;
  signinStatus.classList.toggle("modal__status--error", isError);
  signinStatus.hidden = !message;
}

function resetPasswordInput(inputId) {
  const input = document.getElementById(inputId);
  const btn = document.querySelector(`.password-field__toggle[data-target="${inputId}"]`);
  if (input) input.type = "password";
  if (btn) {
    btn.innerHTML = EYE_OPEN_SVG;
    btn.setAttribute("aria-label", "Show password");
    btn.classList.remove("password-field__toggle--active");
  }
}

function openSigninModal(prefillEmail = "") {
  signinForm.reset();
  setSigninStatus("");
  resetPasswordInput("signin-password");
  if (prefillEmail) {
    document.getElementById("signin-email").value = prefillEmail;
  }
  signinDialog.showModal();
}

function openSignupModal(prefillEmail = "") {
  signupForm.reset();
  signupError.hidden = true;
  resetPasswordInput("signup-password");
  if (prefillEmail) {
    document.getElementById("signup-email").value = prefillEmail;
  }
  signupDialog.showModal();
}

function returnToSigninFromSignup() {
  const typedEmail = document.getElementById("signup-email")?.value.trim() || "";
  signupDialog.close();
  openSigninModal(typedEmail);
}

openSigninBtn.addEventListener("click", () => {
  openSigninModal();
});

signupDialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  returnToSigninFromSignup();
});

document.addEventListener("click", async (e) => {
  const closeBtn = e.target.closest("[data-close-dialog]");
  if (closeBtn) {
    const dialogId = closeBtn.dataset.closeDialog;
    if (dialogId === "signup-dialog") {
      returnToSigninFromSignup();
    } else {
      document.getElementById(dialogId)?.close();
    }
    return;
  }

  const toggleBtn = e.target.closest(".password-field__toggle");
  if (toggleBtn) {
    const input = document.getElementById(toggleBtn.dataset.target);
    if (!input) return;
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    toggleBtn.innerHTML = isHidden ? EYE_OFF_SVG : EYE_OPEN_SVG;
    toggleBtn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
    toggleBtn.classList.toggle("password-field__toggle--active", isHidden);
    return;
  }

  if (e.target.closest("#switch-to-signup-btn")) {
    const typedEmail = document.getElementById("signin-email")?.value.trim() || "";
    signinDialog.close();
    openSignupModal(typedEmail);
    return;
  }

  if (e.target.closest("#forgot-password-btn")) {
    const emailInput = document.getElementById("signin-email");
    const email = emailInput?.value.trim() || "";

    if (!email) {
      setSigninStatus("Enter your email address above first.", true);
      emailInput?.focus();
      return;
    }

    try {
      setSigninStatus("Sending password reset email...");
      await sendPasswordResetEmail(auth, email);
      setSigninStatus("Password reset link sent! Check your inbox and spam folder.");
    } catch (err) {
      setSigninStatus(err.message, true);
    }
  }
});

signinForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setSigninStatus("");
  const email = document.getElementById("signin-email").value.trim();
  const password = document.getElementById("signin-password").value;

  try {
    await signInWithEmailAndPassword(auth, email, password);
    signinDialog.close();
  } catch (err) {
    setSigninStatus(err.message, true);
  }
});

signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  signupError.hidden = true;
  const displayName = document.getElementById("signup-name").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-password").value;

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName });
    await cred.user.reload();
    const updatedName = getPlayerName(auth.currentUser);
    userLabel.textContent = updatedName;
    if (channel) {
      await channel.presence.update({ name: updatedName });
    }
    signupDialog.close();
  } catch (err) {
    signupError.textContent = err.message;
    signupError.hidden = false;
  }
});

editNameBtn.addEventListener("click", () => {
  const user = auth.currentUser;
  if (!user) return;

  nameError.hidden = true;
  editNameInput.value = getPlayerName(user);
  nameDialog.showModal();
  editNameInput.select();
});

nameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const user = auth.currentUser;
  const nextName = editNameInput.value.trim();
  if (!user || !nextName) return;

  try {
    await updateProfile(user, { displayName: nextName });
    await user.reload();
    const updatedName = getPlayerName(auth.currentUser);
    userLabel.textContent = updatedName;
    if (channel) {
      await channel.presence.update({ name: updatedName });
    }
    nameDialog.close();
  } catch (err) {
    nameError.textContent = err.message;
    nameError.hidden = false;
  }
});

logoutBtn.addEventListener("click", async () => {
  if (channel) {
    try {
      await channel.presence.leave();
    } catch {
      // Ignore presence leave errors during sign-out
    }
  }
  await signOut(auth);
});

messageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !channel) return;

  try {
    await channel.publish("chat", {
      sender: getPlayerName(auth.currentUser),
      text
    });
    messageInput.value = "";
  } catch (err) {
    appendMessage(`Send error: ${err.message}`);
  }
});

onAuthStateChanged(auth, (user) => {
  if (!user) {
    if (ablyClient) {
      ablyClient.close();
      ablyClient = null;
      channel = null;
    }
    onlineCount.textContent = "0";
    onlineList.innerHTML = "";
    messageList.innerHTML = "";
    chatView.hidden = true;
    authView.hidden = false;
    return;
  }

  userLabel.textContent = getPlayerName(user);
  authView.hidden = true;
  chatView.hidden = false;
  connectAbly(user);
});

window.addEventListener("beforeunload", () => {
  if (channel) {
    channel.presence.leave();
  }
});

function appendMessage(text) {
  const li = document.createElement("li");
  li.className = "chat__message";
  li.textContent = text;
  messageList.appendChild(li);
  messageList.scrollTop = messageList.scrollHeight;
}

async function refreshPresence() {
  if (!channel) return;
  try {
    const members = await channel.presence.get();
    const playersByUid = new Map();

    for (const member of members) {
      const name = member.data?.name || member.clientId;
      playersByUid.set(member.clientId, name);
    }

    onlineCount.textContent = String(playersByUid.size);
    onlineList.innerHTML = "";

    for (const name of playersByUid.values()) {
      const li = document.createElement("li");
      li.className = "chat__online-player";
      li.textContent = name;
      onlineList.appendChild(li);
    }
  } catch (err) {
    console.error("Presence fetch failed:", err);
  }
}

function connectAbly(user) {
  if (ablyClient) return;

  ablyClient = AblyPubSub.createClient({
    authCallback: async (_tokenParams, callback) => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch("/api/ably-token", {
          headers: { Authorization: `Bearer ${idToken}` }
        });
        if (!res.ok) throw new Error("Token fetch failed");
        const tokenRequest = await res.json();
        callback(null, tokenRequest);
      } catch (err) {
        callback(err, null);
      }
    }
  });

  channel = ablyClient.channels.get("lobby:general");

  channel.subscribe("chat", (msg) => {
    appendMessage(`${msg.data.sender}: ${msg.data.text}`);
  });

  channel.presence.subscribe(["enter", "update", "leave"], () => {
    refreshPresence();
  });

  channel.presence.enter({ name: getPlayerName(user) }).then(refreshPresence);
}
