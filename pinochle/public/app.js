import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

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

const authView = document.getElementById("auth-view");
const chatView = document.getElementById("chat-view");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");
const userLabel = document.getElementById("user-label");
const logoutBtn = document.getElementById("logout-btn");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const messageList = document.getElementById("message-list");
const editNameBtn = document.getElementById("edit-name-btn");

let ablyClient = null;
let channel = null;

function getPlayerName(user) {
  return user.displayName?.trim() || user.email.split("@")[0];
}

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.hidden = true;
  const displayName = document.getElementById("name-input").value.trim();
  const email = document.getElementById("email-input").value.trim();
  const password = document.getElementById("password-input").value;
  const mode = e.submitter?.dataset.mode;

  try {
    if (mode === "signup") {
      if (!displayName) {
        throw new Error("Please enter a display name to create an account.");
      }
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName });
      userLabel.textContent = displayName;
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    authError.textContent = err.message;
    authError.hidden = false;
  }
});

editNameBtn.addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;

  const nextName = prompt("Enter your display name:", getPlayerName(user))?.trim();
  if (!nextName) return;

  await updateProfile(user, { displayName: nextName });
  userLabel.textContent = nextName;
});

logoutBtn.addEventListener("click", () => signOut(auth));

messageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !channel) return;

  await channel.publish("chat", {
    sender: getPlayerName(auth.currentUser),
    text
  });
  messageInput.value = "";
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    if (ablyClient) {
      ablyClient.close();
      ablyClient = null;
      channel = null;
    }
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

function connectAbly(user) {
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
    const li = document.createElement("li");
    li.className = "chat__message";
    li.textContent = `${msg.data.sender}: ${msg.data.text}`;
    messageList.appendChild(li);
    messageList.scrollTop = messageList.scrollHeight;
  });
}
