const $ = (id) => document.getElementById(id);

const joinView = $("joinView");
const chatView = $("chatView");
const toast = $("toast");
const joinForm = $("joinForm");
const joinName = $("joinName");
const joinStatus = $("joinStatus");
const joinRoom = $("joinRoom");
const joinAccent = $("joinAccent");
const connectionStatus = $("connectionStatus");

const myAvatar = $("myAvatar");
const myName = $("myName");
const myStatus = $("myStatus");
const settingsBtn = $("settingsBtn");
const openSettingsBeforeJoin = $("openSettingsBeforeJoin");
const backToRoomBtn = $("backToRoomBtn");
const roomsList = $("roomsList");
const roomForm = $("roomForm");
const roomInput = $("roomInput");
const dmList = $("dmList");
const chatTitle = $("chatTitle");
const chatSubtitle = $("chatSubtitle");
const copyInviteBtn = $("copyInviteBtn");
const leaveBtn = $("leaveBtn");
const messagesEl = $("messages");
const newMessagesBtn = $("newMessagesBtn");
const typingIndicator = $("typingIndicator");
const replyPreview = $("replyPreview");
const replyName = $("replyName");
const replyText = $("replyText");
const cancelReplyBtn = $("cancelReplyBtn");
const messageForm = $("messageForm");
const messageInput = $("messageInput");
const onlineUsers = $("onlineUsers");

const settingsModal = $("settingsModal");
const closeSettingsBtn = $("closeSettingsBtn");
const saveSettingsBtn = $("saveSettingsBtn");
const settingsName = $("settingsName");
const settingsStatus = $("settingsStatus");
const settingsTheme = $("settingsTheme");
const settingsAccent = $("settingsAccent");
const settingsDensity = $("settingsDensity");
const settingsFontSize = $("settingsFontSize");
const settingsSounds = $("settingsSounds");
const settingsSystem = $("settingsSystem");

const STORAGE_KEY = "chat-app-v2-settings";
const REACTIONS = ["👍", "❤️", "😂", "🔥", "✅"];

let socket = null;
let me = null;
let users = [];
let rooms = ["general", "study", "random", "project"];
let activeView = {
  scope: "room",
  room: "general",
  channelId: "room:general",
  targetId: null,
};
let conversations = new Map();
let dmTargets = new Map();
let unread = new Map();
let replyTo = null;
let typingUsers = new Map();
let typingTimer = null;
let toastTimer = null;

let settings = loadSettings();

function loadSettings() {
  const defaults = {
    displayName: "",
    statusMessage: "Available",
    theme: "dark",
    accentColor: "#38bdf8",
    density: "normal",
    fontSize: "normal",
    sounds: false,
    showSystem: true,
  };

  try {
    return {
      ...defaults,
      ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"),
    };
  } catch {
    return defaults;
  }
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function applySettings() {
  document.body.classList.remove("theme-dark", "theme-light", "theme-midnight");
  document.body.classList.add(`theme-${settings.theme}`);

  document.body.classList.remove(
    "density-compact",
    "density-normal",
    "density-cozy"
  );
  document.body.classList.add(`density-${settings.density}`);

  document.body.classList.remove("font-small", "font-normal", "font-large");
  document.body.classList.add(`font-${settings.fontSize}`);

  document.documentElement.style.setProperty("--accent", settings.accentColor);
  joinAccent.value = settings.accentColor;
  joinStatus.value = settings.statusMessage;
  if (settings.displayName) joinName.value = settings.displayName;

  settingsName.value = settings.displayName;
  settingsStatus.value = settings.statusMessage;
  settingsTheme.value = settings.theme;
  settingsAccent.value = settings.accentColor;
  settingsDensity.value = settings.density;
  settingsFontSize.value = settings.fontSize;
  settingsSounds.checked = settings.sounds;
  settingsSystem.checked = settings.showSystem;
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2400);
}

function setStatus(text) {
  connectionStatus.textContent = text;
}

function initials(name) {
  return (
    String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

function escapeRoom(value) {
  return (
    String(value || "general")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-_]/g, "")
      .slice(0, 24) || "general"
  );
}

function roomChannel(room) {
  return `room:${escapeRoom(room)}`;
}

function isNearBottom() {
  return (
    messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight <
    120
  );
}

function playNotification() {
  if (!settings.sounds) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.frequency.value = 660;
    gain.gain.value = 0.05;
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.08);
  } catch {
    // Sound is optional.
  }
}

function send(payload) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(payload));
  return true;
}

function connect(displayName, room) {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${protocol}://${location.host}`);
  setStatus("Connecting...");

  socket.addEventListener("open", () => {
    setStatus("Connected");
    send({
      type: "join",
      displayName,
      room,
      statusMessage: settings.statusMessage,
      accentColor: settings.accentColor,
    });
  });

  socket.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    handleServerMessage(data);
  });

  socket.addEventListener("close", () => {
    setStatus("Disconnected");
    showToast("Disconnected from server.");
    renderSystemLocal("Disconnected from server.");
  });

  socket.addEventListener("error", () => {
    setStatus("Connection error");
    showToast("Connection error. Check the server.");
  });
}

function handleServerMessage(data) {
  switch (data.type) {
    case "welcome":
      return;

    case "error":
      showToast(data.text || "Server error.");
      return;

    case "joined":
      me = data.me;
      users = data.users || [];
      rooms = data.rooms || rooms;
      activeView = {
        scope: "room",
        room: data.room,
        channelId: roomChannel(data.room),
        targetId: null,
      };
      conversations.set(activeView.channelId, data.history || []);
      enterChatView();
      renderEverything();
      return;

    case "presence":
      users = data.users || [];
      rooms = data.rooms || rooms;
      if (me) {
        const updatedMe = users.find((user) => user.id === me.id);
        if (updatedMe) me = updatedMe;
      }
      renderUsers();
      renderRooms();
      renderDms();
      updateMyProfile();
      return;

    case "profile_updated":
      me = data.me;
      updateMyProfile();
      showToast("Settings saved.");
      return;

    case "room_history":
      if (me) me.room = data.room;
      typingUsers.clear();
      activeView = {
        scope: "room",
        room: data.room,
        channelId: roomChannel(data.room),
        targetId: null,
      };
      unread.set(activeView.channelId, 0);
      conversations.set(activeView.channelId, data.history || []);
      clearReply();
      renderEverything();
      return;

    case "dm_history":
      typingUsers.clear();
      dmTargets.set(data.target.id, data.target);
      activeView = {
        scope: "dm",
        room: null,
        channelId: data.channelId,
        targetId: data.target.id,
      };
      conversations.set(data.channelId, data.history || []);
      unread.set(data.channelId, 0);
      clearReply();
      renderEverything();
      return;

    case "chat":
    case "system":
      receiveMessage(data);
      return;

    case "reaction_update":
      updateReactions(data.channelId, data.messageId, data.reactions);
      return;

    case "typing":
      handleTyping(data);
      return;

    default:
      console.log("Unhandled server message", data);
  }
}

function enterChatView() {
  joinView.classList.add("hidden");
  chatView.classList.remove("hidden");
  updateMyProfile();
  messageInput.focus();
}

function updateMyProfile() {
  if (!me) return;
  myName.textContent = me.displayName;
  myStatus.textContent = me.statusMessage || "Available";
  myAvatar.textContent = initials(me.displayName);
  myAvatar.style.background = me.accentColor || settings.accentColor;
}

function renderEverything() {
  updateMyProfile();
  renderRooms();
  renderDms();
  renderUsers();
  renderHeader();
  renderMessages();
  updateTypingIndicator();
}

function renderHeader() {
  if (activeView.scope === "room") {
    chatTitle.textContent = `#${activeView.room}`;
    chatSubtitle.textContent =
      "Room chat - everyone in this room can see these messages.";
    copyInviteBtn.textContent = "Copy Room";
  } else {
    const target =
      getUser(activeView.targetId) || dmTargets.get(activeView.targetId);
    chatTitle.textContent = target
      ? `DM with ${target.displayName}`
      : "Direct Message";
    chatSubtitle.textContent = "Private conversation between two users.";
    copyInviteBtn.textContent = "Copy DM Name";
  }
}

function renderRooms() {
  roomsList.innerHTML = "";
  rooms.forEach((room) => {
    const channelId = roomChannel(room);
    const button = document.createElement("button");
    button.className = "pill";
    if (activeView.scope === "room" && activeView.room === room)
      button.classList.add("active");

    const name = document.createElement("span");
    name.textContent = `#${room}`;
    button.appendChild(name);

    const count = unread.get(channelId) || 0;
    if (count > 0) button.appendChild(makeBadge(count));

    button.addEventListener("click", () => switchRoom(room));
    roomsList.appendChild(button);
  });
}

function renderDms() {
  dmList.innerHTML = "";
  if (dmTargets.size === 0) {
    dmList.textContent = "Click a user to start a DM.";
    dmList.classList.add("empty-note");
    return;
  }

  dmList.classList.remove("empty-note");
  for (const target of dmTargets.values()) {
    const channelId = makeDmChannelFromTarget(target.id);
    const button = document.createElement("button");
    button.className = "dm-pill";
    if (activeView.scope === "dm" && activeView.targetId === target.id)
      button.classList.add("active");

    const name = document.createElement("span");
    name.textContent = target.displayName;
    button.appendChild(name);

    const count = unread.get(channelId) || 0;
    if (count > 0) button.appendChild(makeBadge(count));

    button.addEventListener("click", () => openDm(target.id));
    dmList.appendChild(button);
  }
}

function makeBadge(count) {
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = count > 9 ? "9+" : String(count);
  return badge;
}

function renderUsers() {
  onlineUsers.innerHTML = "";
  users.forEach((user) => {
    const card = document.createElement("button");
    card.className = "user-card";
    card.type = "button";

    const left = document.createElement("div");
    left.className = "user-left";

    const avatar = document.createElement("div");
    avatar.className = "user-mini-avatar";
    avatar.style.background = user.accentColor || "#38bdf8";
    avatar.textContent = initials(user.displayName);

    const info = document.createElement("div");
    info.className = "user-info";
    const name = document.createElement("strong");
    name.textContent =
      user.id === me?.id ? `${user.displayName} (You)` : user.displayName;
    const status = document.createElement("span");
    status.textContent = `${user.statusMessage || "Available"} - #${user.room}`;
    info.append(name, status);
    left.append(avatar, info);

    card.appendChild(left);

    if (user.id !== me?.id) {
      const dm = document.createElement("span");
      dm.className = "badge";
      dm.textContent = "DM";
      card.appendChild(dm);
      card.addEventListener("click", () => openDm(user.id));
    }

    onlineUsers.appendChild(card);
  });
}

function renderMessages() {
  messagesEl.innerHTML = "";
  const history = conversations.get(activeView.channelId) || [];
  history.forEach((message) => {
    if (message.type === "system") {
      renderSystemMessage(message);
    } else {
      renderChatMessage(message);
    }
  });
  messagesEl.scrollTop = messagesEl.scrollHeight;
  newMessagesBtn.classList.add("hidden");
}

function renderSystemMessage(message) {
  if (!settings.showSystem) return;
  const div = document.createElement("div");
  div.className = "system-message";
  div.dataset.messageId = message.id;
  div.textContent = message.text;
  messagesEl.appendChild(div);
}

function renderSystemLocal(text) {
  if (!settings.showSystem || chatView.classList.contains("hidden")) return;
  renderSystemMessage({ id: `local-${Date.now()}`, text });
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function renderChatMessage(message) {
  const wrapper = document.createElement("div");
  wrapper.className = "message";
  wrapper.dataset.messageId = message.id;
  if (message.sender.id === me?.id) wrapper.classList.add("mine");

  const top = document.createElement("div");
  top.className = "message-top";

  const sender = document.createElement("span");
  sender.className = "sender-name";
  sender.style.color = message.sender.accentColor || "var(--accent)";
  sender.textContent = message.sender.displayName;

  const time = document.createElement("span");
  time.className = "message-time";
  time.textContent = new Date(message.timestamp).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  top.append(sender, time);
  wrapper.appendChild(top);

  if (message.replyTo) {
    const reply = document.createElement("div");
    reply.className = "reply-box";
    reply.textContent = `Reply to ${message.replyTo.displayName}: ${message.replyTo.text}`;
    wrapper.appendChild(reply);
  }

  const text = document.createElement("div");
  text.className = "message-text";
  text.textContent = message.text;
  wrapper.appendChild(text);

  const actions = document.createElement("div");
  actions.className = "message-actions";

  const replyBtn = document.createElement("button");
  replyBtn.className = "action-btn";
  replyBtn.type = "button";
  replyBtn.textContent = "Reply";
  replyBtn.addEventListener("click", () => setReply(message));
  actions.appendChild(replyBtn);

  const copyBtn = document.createElement("button");
  copyBtn.className = "action-btn";
  copyBtn.type = "button";
  copyBtn.textContent = "Copy";
  copyBtn.addEventListener("click", async () => {
    await navigator.clipboard.writeText(message.text);
    showToast("Message copied.");
  });
  actions.appendChild(copyBtn);

  REACTIONS.forEach((emoji) => {
    const btn = document.createElement("button");
    btn.className = "reaction-btn";
    btn.type = "button";
    const usersForEmoji = message.reactions?.[emoji] || [];
    if (usersForEmoji.includes(me?.id)) btn.classList.add("active");
    btn.textContent = usersForEmoji.length
      ? `${emoji} ${usersForEmoji.length}`
      : emoji;
    btn.addEventListener("click", () => {
      send({ type: "reaction", messageId: message.id, emoji });
    });
    actions.appendChild(btn);
  });

  wrapper.appendChild(actions);
  messagesEl.appendChild(wrapper);
}

function receiveMessage(message) {
  const channelId =
    message.channelId ||
    (message.room ? roomChannel(message.room) : activeView.channelId);
  const list = conversations.get(channelId) || [];
  list.push(message);
  conversations.set(channelId, list);

  if (message.type === "chat" && message.sender?.id !== me?.id) {
    playNotification();
  }

  if (message.scope === "dm" && message.sender?.id !== me?.id) {
    dmTargets.set(message.sender.id, {
      id: message.sender.id,
      displayName: message.sender.displayName,
      statusMessage: message.sender.statusMessage,
      accentColor: message.sender.accentColor,
    });
  }

  if (channelId !== activeView.channelId) {
    unread.set(channelId, (unread.get(channelId) || 0) + 1);
    renderRooms();
    renderDms();
    return;
  }

  const shouldScroll = isNearBottom();
  if (message.type === "system") renderSystemMessage(message);
  else renderChatMessage(message);

  if (shouldScroll) {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  } else {
    newMessagesBtn.classList.remove("hidden");
  }
}

function updateReactions(channelId, messageId, reactions) {
  const list = conversations.get(channelId) || [];
  const message = list.find((item) => item.id === messageId);
  if (!message) return;
  message.reactions = reactions || {};

  if (channelId === activeView.channelId) {
    renderMessages();
  }
}

function getUser(id) {
  return users.find((user) => user.id === id) || null;
}

function makeDmChannelFromTarget(targetId) {
  if (!me || !targetId) return "";
  return `dm:${[me.id, targetId].sort().join(":")}`;
}

function switchRoom(room) {
  const cleanRoom = escapeRoom(room);
  unread.set(roomChannel(cleanRoom), 0);
  send({ type: "switch_room", room: cleanRoom });
}

function openDm(targetId) {
  const target = getUser(targetId) || dmTargets.get(targetId);
  if (!target) {
    showToast("That user is not online.");
    return;
  }
  dmTargets.set(targetId, target);
  unread.set(makeDmChannelFromTarget(targetId), 0);
  send({ type: "open_dm", targetId });
}

function setReply(message) {
  replyTo = message;
  replyName.textContent = message.sender.displayName;
  replyText.textContent = message.text.slice(0, 120);
  replyPreview.classList.remove("hidden");
  messageInput.focus();
}

function clearReply() {
  replyTo = null;
  replyPreview.classList.add("hidden");
  replyName.textContent = "";
  replyText.textContent = "";
}

function handleTyping(data) {
  const key =
    data.channelId ||
    (data.room ? roomChannel(data.room) : activeView.channelId);
  if (key !== activeView.channelId) return;

  if (data.isTyping) {
    typingUsers.set(data.user.id, data.user.displayName);
  } else {
    typingUsers.delete(data.user.id);
  }

  updateTypingIndicator();
}

function updateTypingIndicator() {
  const names = Array.from(typingUsers.values());
  if (!names.length) {
    typingIndicator.textContent = "";
  } else if (names.length === 1) {
    typingIndicator.textContent = `${names[0]} is typing...`;
  } else {
    typingIndicator.textContent = `${names.join(", ")} are typing...`;
  }
}

function sendTyping(isTyping) {
  if (!me) return;
  send({
    type: "typing",
    scope: activeView.scope,
    targetId: activeView.targetId,
    isTyping,
  });
}

function openSettings() {
  settingsName.value = settings.displayName || me?.displayName || "";
  settingsStatus.value =
    settings.statusMessage || me?.statusMessage || "Available";
  settingsTheme.value = settings.theme;
  settingsAccent.value = settings.accentColor;
  settingsDensity.value = settings.density;
  settingsFontSize.value = settings.fontSize;
  settingsSounds.checked = settings.sounds;
  settingsSystem.checked = settings.showSystem;
  settingsModal.showModal();
}

function closeSettings() {
  settingsModal.close();
}

function saveSettingsFromModal() {
  settings.displayName = settingsName.value.trim();
  settings.statusMessage = settingsStatus.value.trim() || "Available";
  settings.theme = settingsTheme.value;
  settings.accentColor = settingsAccent.value;
  settings.density = settingsDensity.value;
  settings.fontSize = settingsFontSize.value;
  settings.sounds = settingsSounds.checked;
  settings.showSystem = settingsSystem.checked;

  saveSettings();
  applySettings();

  if (me) {
    send({
      type: "profile_update",
      displayName: settings.displayName || me.displayName,
      statusMessage: settings.statusMessage,
      accentColor: settings.accentColor,
    });
  } else {
    joinName.value = settings.displayName;
    joinStatus.value = settings.statusMessage;
    joinAccent.value = settings.accentColor;
    showToast("Settings saved.");
  }

  renderMessages();
  closeSettings();
}

joinForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const displayName = joinName.value.trim();
  const room = escapeRoom(joinRoom.value);
  if (!displayName) return;

  settings.displayName = displayName;
  settings.statusMessage = joinStatus.value.trim() || "Available";
  settings.accentColor = joinAccent.value;
  saveSettings();
  applySettings();

  connect(displayName, room);
});

roomForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const room = escapeRoom(roomInput.value);
  if (!room) return;
  roomInput.value = "";
  switchRoom(room);
});

messageForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  send({
    type: "chat",
    scope: activeView.scope,
    targetId: activeView.targetId,
    text,
    replyToId: replyTo?.id || null,
  });

  messageInput.value = "";
  messageInput.style.height = "auto";
  clearReply();
  sendTyping(false);
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    messageForm.requestSubmit();
  }
});

messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 160)}px`;

  sendTyping(messageInput.value.trim().length > 0);
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => sendTyping(false), 900);
});

messageInput.addEventListener("blur", () => sendTyping(false));

messagesEl.addEventListener("scroll", () => {
  if (isNearBottom()) newMessagesBtn.classList.add("hidden");
});

newMessagesBtn.addEventListener("click", () => {
  messagesEl.scrollTop = messagesEl.scrollHeight;
  newMessagesBtn.classList.add("hidden");
});

backToRoomBtn.addEventListener("click", () =>
  switchRoom(me?.room || activeView.room || "general")
);
settingsBtn.addEventListener("click", openSettings);
openSettingsBeforeJoin.addEventListener("click", openSettings);
closeSettingsBtn.addEventListener("click", closeSettings);
saveSettingsBtn.addEventListener("click", saveSettingsFromModal);
cancelReplyBtn.addEventListener("click", clearReply);

copyInviteBtn.addEventListener("click", async () => {
  const text =
    activeView.scope === "room"
      ? `Join me in #${activeView.room}`
      : `DM with ${chatTitle.textContent.replace("DM with ", "")}`;
  await navigator.clipboard.writeText(text);
  showToast("Copied.");
});

leaveBtn.addEventListener("click", () => {
  if (socket) socket.close();
  socket = null;
  me = null;
  users = [];
  conversations.clear();
  dmTargets.clear();
  unread.clear();
  typingUsers.clear();
  clearReply();
  chatView.classList.add("hidden");
  joinView.classList.remove("hidden");
  setStatus("Disconnected");
});

applySettings();
