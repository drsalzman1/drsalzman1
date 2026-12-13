import {
  initAuth,
  signUpUser,
  signInUser,
  updateUserDisplayName,
  resetUserPassword,
  signOutUser
} from './auth.js';
import {
  enterLobby,
  updateLobbyMember,
  leaveLobby,
  enterGame,
  leaveGame,
  publish
} from './network.js';

const lobbyMembers = document.getElementById('lobbyMembers');
const logOutput = document.getElementById('logOutput');
const authBtn = document.getElementById('authBtn');

const signInDialog = document.getElementById('signInDialog');
const signInForm = document.getElementById('signInForm');
const signInEmailInput = document.getElementById('signInEmailInput');
const signInPassInput = document.getElementById('signInPassInput');
const toSignUpLink = document.getElementById('toSignUpLink');
const forgotPassLink = document.getElementById('forgotPassLink');
const signInMsg = document.getElementById('signInMsg');
const signInCancelBtn = document.getElementById('signInCancelBtn');
const signInSubmitBtn = document.getElementById('signInSubmitBtn');

const signUpDialog = document.getElementById('signUpDialog');
const signUpForm = document.getElementById('signUpForm');
const signUpNameInput = document.getElementById('signUpNameInput');
const signUpEmailInput = document.getElementById('signUpEmailInput');
const signUpPassInput = document.getElementById('signUpPassInput');
const signUpConfirmInput = document.getElementById('signUpConfirmInput');
const signUpMsg = document.getElementById('signUpMsg');
const signUpCancelBtn = document.getElementById('signUpCancelBtn');
const signUpSubmitBtn = document.getElementById('signUpSubmitBtn');

const changeProfileDialog = document.getElementById('changeProfileDialog');
const changeProfileForm = document.getElementById('changeProfileForm');
const changeNameInput = document.getElementById('changeNameInput');
const changeProfileMsg = document.getElementById('changeProfileMsg');
const changeProfileCancelBtn = document.getElementById('changeProfileCancelBtn');
const changeNameSubmitBtn = document.getElementById('changeNameSubmitBtn');
const signOutBtn = document.getElementById('signOutBtn');

const matchIdInput = document.getElementById('matchIdInput');
const joinLobbyBtn = document.getElementById('joinLobbyBtn');
const leaveLobbyBtn = document.getElementById('leaveLobbyBtn');
const newMatchIdBtn = document.getElementById('newMatchIdBtn');
const joinGameBtn = document.getElementById('joinGameBtn');
const leaveGameBtn = document.getElementById('leaveGameBtn');
const sendInitBtn = document.getElementById('sendInitBtn');
const sendDeltaBtn = document.getElementById('sendDeltaBtn');
const clearLogBtn = document.getElementById('clearLogBtn');

let currentUser = null;
let currentAbly = null;
let inLobby = false;
let inGame = false;

function generateMatchId() {
  return crypto.randomUUID().slice(0, 8);
}

matchIdInput.value = generateMatchId();

function log(label, data) {
  const time = new Date().toLocaleTimeString();
  const extra = data !== undefined ? ` ${JSON.stringify(data)}` : '';
  logOutput.textContent += `[${time}] ${label}${extra}\n`;
  logOutput.scrollTop = logOutput.scrollHeight;
}

function setModalMessage(el, text, isInfo = false) {
  el.textContent = text;
  el.classList.toggle('modal__msg--info', isInfo);
}

function resetPasswordFields(form) {
  form.querySelectorAll('input[data-was-password]').forEach((input) => {
    input.type = 'password';
    delete input.dataset.wasPassword;
  });
  form.querySelectorAll('.modal__eye-btn img').forEach((img) => {
    img.src = '/icons/visibility.svg';
  });
}

function openDialog(dialog, form, msgEl) {
  form.reset();
  resetPasswordFields(form);
  setModalMessage(msgEl, '');
  if (!dialog.open) dialog.showModal();
}

function closeDialog(dialog) {
  if (dialog.open) dialog.close();
}

document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.togglePassword);
    const img = btn.querySelector('img');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    if (show) input.dataset.wasPassword = '1';
    img.src = show ? '/icons/visibility_off.svg' : '/icons/visibility.svg';
  });
});

function getDisplayName(user) {
  return user.displayName || user.email;
}

function syncUIState() {
  const signedIn = Boolean(currentUser);
  authBtn.textContent = signedIn ? getDisplayName(currentUser) : 'Sign In';
  changeNameInput.disabled = !signedIn || inGame;
  changeNameSubmitBtn.disabled = !signedIn || inGame;
  signOutBtn.disabled = !signedIn;
  joinLobbyBtn.disabled = !signedIn;
  leaveLobbyBtn.disabled = !signedIn;
  joinGameBtn.disabled = !signedIn;
  leaveGameBtn.disabled = !signedIn;
  sendInitBtn.disabled = !signedIn;
  sendDeltaBtn.disabled = !signedIn;
}

function buildMemberData() {
  return {
    playerId: currentUser.uid,
    name: getDisplayName(currentUser)
  };
}

function handleUserChange(user, ablyClient) {
  currentUser = user;
  currentAbly = ablyClient;

  if (!user) {
    inLobby = false;
    inGame = false;
    closeDialog(changeProfileDialog);
    lobbyMembers.textContent = 'Lobby members: none';
    syncUIState();
    log('AUTH: signed out');
    return;
  }

  closeDialog(signInDialog);
  closeDialog(signUpDialog);
  closeDialog(changeProfileDialog);
  syncUIState();
  log('AUTH: signed in', {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email
  });
}

authBtn.addEventListener('click', () => {
  if (!currentUser) {
    openDialog(signInDialog, signInForm, signInMsg);
    return;
  }
  openDialog(changeProfileDialog, changeProfileForm, changeProfileMsg);
  changeNameInput.value = currentUser.displayName || '';
  syncUIState();
});

signInCancelBtn.addEventListener('click', () => {
  closeDialog(signInDialog);
});

toSignUpLink.addEventListener('click', (e) => {
  e.preventDefault();
  closeDialog(signInDialog);
  openDialog(signUpDialog, signUpForm, signUpMsg);
});

forgotPassLink.addEventListener('click', async (e) => {
  e.preventDefault();
  const email = signInEmailInput.value.trim();
  if (!email) {
    setModalMessage(signInMsg, 'Enter your email above to reset your password.');
    return;
  }
  try {
    await resetUserPassword(email);
    setModalMessage(signInMsg, `Password reset email sent to ${email}.`, true);
    log('RESET_SENT', email);
  } catch (err) {
    setModalMessage(signInMsg, err.message);
    log('RESET_ERROR', err.message);
  }
});

signInForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setModalMessage(signInMsg, '');
  signInSubmitBtn.disabled = true;
  try {
    await signInUser(signInEmailInput.value, signInPassInput.value);
  } catch (err) {
    setModalMessage(signInMsg, err.message);
    log('SIGNIN_ERROR', err.message);
  } finally {
    signInSubmitBtn.disabled = false;
  }
});

signUpCancelBtn.addEventListener('click', () => {
  closeDialog(signUpDialog);
  openDialog(signInDialog, signInForm, signInMsg);
});

signUpForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setModalMessage(signUpMsg, '');
  if (signUpPassInput.value !== signUpConfirmInput.value) {
    setModalMessage(signUpMsg, 'Passwords do not match.');
    return;
  }
  signUpSubmitBtn.disabled = true;
  try {
    await signUpUser(
      signUpNameInput.value,
      signUpEmailInput.value,
      signUpPassInput.value
    );
  } catch (err) {
    setModalMessage(signUpMsg, err.message);
    log('SIGNUP_ERROR', err.message);
  } finally {
    signUpSubmitBtn.disabled = false;
  }
});

changeProfileCancelBtn.addEventListener('click', () => {
  closeDialog(changeProfileDialog);
});

changeProfileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser || inGame) return;
  setModalMessage(changeProfileMsg, '');
  changeNameSubmitBtn.disabled = true;
  try {
    await updateUserDisplayName(changeNameInput.value);
    if (inLobby && currentUser) {
      await updateLobbyMember(buildMemberData());
    }
    closeDialog(changeProfileDialog);
  } catch (err) {
    setModalMessage(changeProfileMsg, err.message);
    log('UPDATE_NAME_ERROR', err.message);
  } finally {
    syncUIState();
  }
});

signOutBtn.addEventListener('click', async () => {
  signOutBtn.disabled = true;
  try {
    leaveGame();
    leaveLobby();
    inGame = false;
    inLobby = false;
    await signOutUser();
  } catch (err) {
    setModalMessage(changeProfileMsg, err.message);
    log('SIGNOUT_ERROR', err.message);
    syncUIState();
  }
});

joinLobbyBtn.addEventListener('click', async () => {
  joinLobbyBtn.disabled = true;
  try {
    await enterLobby(currentAbly, 'pinochle', buildMemberData(), (members) => {
      const summary = JSON.stringify(members);
      lobbyMembers.textContent = `Lobby members (${members.length}): ${summary}`;
      log('LOBBY_UPDATE', members);
    });
    if (!currentUser) return;
    inLobby = true;
    inGame = false;
  } catch (err) {
    log('JOIN_LOBBY_ERROR', err.message);
  } finally {
    syncUIState();
  }
});

leaveLobbyBtn.addEventListener('click', () => {
  leaveLobby();
  inLobby = false;
  lobbyMembers.textContent = 'Lobby members: none';
  syncUIState();
  log('LEFT_LOBBY');
});

newMatchIdBtn.addEventListener('click', () => {
  matchIdInput.value = generateMatchId();
});

joinGameBtn.addEventListener('click', async () => {
  const matchId = matchIdInput.value.trim();
  if (!matchId) {
    log('JOIN_GAME_ERROR', 'Match ID required');
    return;
  }
  joinGameBtn.disabled = true;
  if (inLobby) {
    inLobby = false;
    lobbyMembers.textContent = 'Lobby members: none';
    log('LEFT_LOBBY');
  }
  try {
    const name = getDisplayName(currentUser);
    await enterGame(
      currentAbly,
      matchId,
      currentUser.uid,
      name,
      (msg) => log('GAME_MESSAGE', msg),
      (status, ended) => {
        if (ended) {
          inGame = false;
          syncUIState();
        }
        log('GAME_STATUS', { status, ended: Boolean(ended) });
      }
    );
    if (!currentUser) return;
    inGame = true;
    lobbyMembers.textContent = 'Lobby members: none (in game)';
    log('JOINED_GAME', { matchId });
  } catch (err) {
    log('JOIN_GAME_ERROR', err.message);
  } finally {
    syncUIState();
  }
});

leaveGameBtn.addEventListener('click', () => {
  leaveGame();
  inGame = false;
  syncUIState();
  log('LEFT_GAME');
});

sendInitBtn.addEventListener('click', async () => {
  const ok = await publish({ type: 'INIT', phase: 'bidding' });
  log(ok ? 'SENT_INIT' : 'SEND_INIT_FAILED');
});

sendDeltaBtn.addEventListener('click', async () => {
  const ok = await publish({ type: 'DELTA', action: 'pass' });
  log(ok ? 'SENT_DELTA' : 'SEND_DELTA_FAILED');
});

clearLogBtn.addEventListener('click', () => {
  logOutput.textContent = '';
});

initAuth(handleUserChange);
