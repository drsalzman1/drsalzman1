let ablyClient = null, gameChannel = null, playerId = null, playerName = null, onMessage = null, onStatusChange = null, lobbyChannel = null, onLobbyChange = null;
const peerTimers = new Map();

window.addEventListener('pagehide', () => {
  leaveGame();
  leaveLobby();
});

function cleanupChannel(channel, shouldLeave) {
  if (shouldLeave) channel.presence.leave().catch(() => {});
  channel.unsubscribe?.();
  channel.presence.unsubscribe();
}

export async function enterLobby(client, gameType, memberData, lobbyCallback) {
  if (lobbyChannel) leaveLobby();
  ablyClient = client;
  const targetLobby = ablyClient.channels.get(`lobby:${gameType}`);
  lobbyChannel = targetLobby;
  onLobbyChange = lobbyCallback;
  await targetLobby.presence.subscribe(syncLobbyMembers);
  if (lobbyChannel !== targetLobby) return cleanupChannel(targetLobby, false);
  await targetLobby.presence.enter(memberData);
  if (lobbyChannel !== targetLobby) cleanupChannel(targetLobby, true);
}

export async function updateLobbyMember(memberData) {
  if (!lobbyChannel) return false;
  return lobbyChannel.presence.update(memberData).then(() => true, () => false);
}

export function leaveLobby() {
  if (!lobbyChannel) return;
  const activeLobby = lobbyChannel;
  lobbyChannel = null;
  onLobbyChange = null;
  if (!gameChannel) ablyClient = null;
  cleanupChannel(activeLobby, true);
}

async function syncLobbyMembers() {
  if (!lobbyChannel) return;
  try {
    const members = await lobbyChannel.presence.get();
    if (!lobbyChannel) return;
    onLobbyChange?.(members.filter((m) => m.data).map((m) => m.data));
  } catch {}
}

export async function enterGame(client, matchId, myPlayerId, myPlayerName, messageCallback, statusCallback) {
  if (gameChannel) leaveGame();
  ablyClient = client;
  const targetChannel = ablyClient.channels.get(`game:${matchId}`, { params: { echo: 'false' } });
  gameChannel = targetChannel;
  playerId = myPlayerId;
  playerName = myPlayerName;
  onMessage = messageCallback;
  onStatusChange = statusCallback;
  await targetChannel.presence.subscribe('leave', handlePresenceLeave);
  await targetChannel.presence.subscribe('enter', handlePresenceEnter);
  await targetChannel.subscribe(handleMessage);
  if (gameChannel !== targetChannel) return cleanupChannel(targetChannel, false);
  ablyClient.connection.on(handleConnectionChange);
  await targetChannel.presence.enter({ playerId: playerId, name: myPlayerName });
  if (gameChannel !== targetChannel) cleanupChannel(targetChannel, true);
}

export async function publish(data) {
  if (!gameChannel || data === undefined) return false;
  return gameChannel.publish('game', data).then(() => true, () => false);
}

export function leaveGame() {
  if (!gameChannel) return;
  const activeGame = gameChannel, leavingId = playerId, leavingName = playerName;
  gameChannel = null;
  playerId = null;
  playerName = null;
  for (const timer of peerTimers.values()) clearTimeout(timer);
  peerTimers.clear();
  ablyClient?.connection.off(handleConnectionChange);
  if (!lobbyChannel) ablyClient = null;
  onMessage = null;
  onStatusChange = null;
  activeGame.publish('leave', { playerId: leavingId, name: leavingName }).catch(() => {});
  cleanupChannel(activeGame, true);
}

function endGame(reason) {
  const notify = onStatusChange;
  leaveGame();
  notify?.(reason, true);
}

function handleConnectionChange(stateChange) {
  if (!gameChannel) return;
  const state = stateChange.current;
  if (state === 'disconnected') onStatusChange?.('Reconnecting...');
  else if (state === 'connected') onStatusChange?.('Connected');
  else if (state === 'suspended' || state === 'failed' || state === 'closed') {
    endGame('Your connection was lost for more than 2 minutes.');
  }
}

function handlePresenceLeave(member) {
  const peerId = member.data?.playerId;
  if (!gameChannel || !peerId || peerId === playerId) return;
  const name = member.data?.name || peerId;
  onStatusChange?.(`${name} disconnected. Waiting up to 2 minutes...`);
  peerTimers.set(peerId, setTimeout(() => {
    endGame(`${name} disconnected for more than 2 minutes.`);
  }, 120_000));
}

function handlePresenceEnter(member) {
  if (!gameChannel) return;
  const peerId = member.data?.playerId, timer = peerTimers.get(peerId);
  if (!timer) return;
  clearTimeout(timer);
  peerTimers.delete(peerId);
  onStatusChange?.(`${member.data?.name || peerId} reconnected.`);
}

function handleMessage(msg) {
  if (!gameChannel) return;
  if (msg.name === 'leave') {
    const peerId = msg.data?.playerId;
    if (!peerId || peerId === playerId) return;
    endGame(`${msg.data?.name || peerId} left the game.`);
    return;
  }
  if (msg.name === 'game') {
    onMessage?.(msg.data);
  }
}
