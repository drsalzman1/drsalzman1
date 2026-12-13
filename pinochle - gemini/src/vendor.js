export { initializeApp } from 'firebase/app';
export {
  initializeAuth,
  browserLocalPersistence,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut
} from 'firebase/auth';
export { createClient as createAblyClient } from '@ably/pubsub-device';
