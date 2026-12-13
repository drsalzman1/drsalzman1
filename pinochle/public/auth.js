import {
  initializeApp,
  initializeAuth,
  browserLocalPersistence,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  createAblyClient
} from './vendor.js';

const firebaseConfig = {
  apiKey: "AIzaSyBX8nLKkzCP1q4yWILhMOeu0vCHOo9Ap6I",
  authDomain: `pinochle-game.${"firebaseapp.com"}`,
  projectId: "pinochle-game"
};

let auth = null;
let currentUser = null;
let ablyClient = null;
let onUserChange = null;
let isSigningUp = false;

export function initAuth(userCallback) {
  onUserChange = userCallback;
  if (auth) return;
  auth = initializeAuth(initializeApp(firebaseConfig), {
    persistence: browserLocalPersistence
  });
  onAuthStateChanged(auth, handleAuthChange);
}

function handleAuthChange(user) {
  if (isSigningUp) return;
  currentUser = user;
  if (!user) {
    closeAblyClient();
    onUserChange?.(null, null);
    return;
  }
  onUserChange?.(user, getOrCreateAblyClient());
}

function getOrCreateAblyClient() {
  if (ablyClient) return ablyClient;
  ablyClient = createAblyClient({ authCallback: handleAuthCallback });
  return ablyClient;
}

async function handleAuthCallback(_tokenParams, callback) {
  try {
    const user = currentUser;
    if (!user) {
      callback(new Error('Not signed in'), null);
      return;
    }
    const idToken = await user.getIdToken();
    const res = await fetch('/api/ably-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
      },
      body: JSON.stringify({ gameType: 'pinochle' })
    });
    const data = await res.json().catch(() => ({}));
    if (!currentUser || currentUser.uid !== user.uid) {
      callback(new Error('Sign-in state changed'), null);
      return;
    }
    if (!res.ok) {
      callback(new Error(data.error || `HTTP ${res.status}`), null);
      return;
    }
    callback(null, data);
  } catch (err) {
    callback(err, null);
  }
}

function closeAblyClient() {
  if (!ablyClient) return;
  const activeClient = ablyClient;
  ablyClient = null;
  try {
    activeClient.close();
  } catch {}
}

export function signInUser(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signUpUser(displayName, email, password) {
  isSigningUp = true;
  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    const cleanName = displayName.trim();
    if (cleanName) {
      try {
        await updateProfile(credential.user, { displayName: cleanName });
      } catch {}
    }
    currentUser = credential.user;
    onUserChange?.(credential.user, getOrCreateAblyClient());
    return credential.user;
  } finally {
    isSigningUp = false;
  }
}

export async function updateUserDisplayName(displayName) {
  if (!currentUser) throw new Error('Not signed in');
  const cleanName = displayName.trim();
  if (!cleanName) throw new Error('Display name required');
  await updateProfile(currentUser, { displayName: cleanName });
  onUserChange?.(currentUser, getOrCreateAblyClient());
  return currentUser;
}

export function resetUserPassword(email) {
  return sendPasswordResetEmail(auth, email);
}

export function signOutUser() {
  closeAblyClient();
  return signOut(auth);
}
