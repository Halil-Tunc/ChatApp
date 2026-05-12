const path = require("path");
const crypto = require("crypto");
const express = require("express");
const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 3000;
const MAX_HISTORY = 100;
const MAX_MESSAGE_LENGTH = 700;
const DEFAULT_ROOMS = ["general", "study", "random", "project"];
const ALLOWED_REACTIONS = new Set(["👍", "❤️", "😂", "🔥", "✅"]);

const app = express();
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    connectedClients: clients.size,
    rooms: getRooms(),
  });
});

const server = http.createServer(app);
const wss = new WebSocket.WebSocketServer({ server });

const clients = new Map();
const histories = new Map();
const messageIndex = new Map();

function makeId(prefix = "id") {
  return `${prefix}_${crypto.randomUUID()}`;
}

function now() {
  return new Date().toISOString();
}

function normalizeRoom(room) {
  return (
    String(room || "general")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-_]/g, "")
      .slice(0, 24) || "general"
  );
}

function normalizeColor(color) {
  const value = String(color || "#38bdf8").trim();
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#38bdf8";
}

function safeSend(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(payload, predicate = () => true) {
  for (const [ws, client] of clients.entries()) {
    if (predicate(client)) safeSend(ws, payload);
  }
}

function getClientById(userId) {
  for (const [ws, client] of clients.entries()) {
    if (client.id === userId) return { ws, client };
  }
  return null;
}

function displayNameTaken(name, ignoreId = null) {
  const wanted = name.trim().toLowerCase();
  for (const client of clients.values()) {
    if (client.id !== ignoreId && client.displayName.toLowerCase() === wanted) {
      return true;
    }
  }
  return false;
}

function publicUser(client) {
  return {
    id: client.id,
    displayName: client.displayName,
    statusMessage: client.statusMessage,
    accentColor: client.accentColor,
    room: client.room,
    joinedAt: client.joinedAt,
  };
}

function getUsers() {
  return Array.from(clients.values())
    .map(publicUser)
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function getRooms() {
  const rooms = new Set(DEFAULT_ROOMS);
  for (const client of clients.values()) rooms.add(client.room);
  for (const channelId of histories.keys()) {
    if (channelId.startsWith("room:")) rooms.add(channelId.slice(5));
  }
  return Array.from(rooms).sort((a, b) => a.localeCompare(b));
}

function broadcastUsersAndRooms() {
  broadcast({
    type: "presence",
    users: getUsers(),
    rooms: getRooms(),
  });
}

function roomChannel(room) {
  return `room:${normalizeRoom(room)}`;
}

function dmChannel(idA, idB) {
  return `dm:${[idA, idB].sort().join(":")}`;
}

function getHistory(channelId) {
  if (!histories.has(channelId)) histories.set(channelId, []);
  return histories.get(channelId);
}

function saveMessage(channelId, message) {
  const history = getHistory(channelId);
  history.push(message);
  messageIndex.set(message.id, { channelId, message });

  while (history.length > MAX_HISTORY) {
    const removed = history.shift();
    if (removed) messageIndex.delete(removed.id);
  }
}

function parseMessage(raw) {
  try {
    return JSON.parse(raw.toString());
  } catch {
    return null;
  }
}

function makeSender(client) {
  return {
    id: client.id,
    displayName: client.displayName,
    accentColor: client.accentColor,
    statusMessage: client.statusMessage,
  };
}

function sendSystemToRoom(room, text) {
  const channelId = roomChannel(room);
  const message = {
    id: makeId("msg"),
    type: "system",
    scope: "room",
    channelId,
    room,
    text,
    timestamp: now(),
  };
  saveMessage(channelId, message);
  broadcast(message, (client) => client.room === room);
}

function buildReply(replyToId, channelId) {
  if (!replyToId) return null;
  const entry = messageIndex.get(replyToId);
  if (!entry || entry.channelId !== channelId) return null;
  const original = entry.message;
  if (original.type !== "chat") return null;
  return {
    id: original.id,
    displayName: original.sender.displayName,
    text: original.text.slice(0, 120),
  };
}

function handleJoin(ws, data) {
  if (clients.has(ws)) {
    safeSend(ws, { type: "error", text: "You already joined." });
    return;
  }

  const displayName = String(data.displayName || data.username || "").trim();
  const room = normalizeRoom(data.room || "general");
  const statusMessage = String(data.statusMessage || "Available")
    .trim()
    .slice(0, 60);
  const accentColor = normalizeColor(data.accentColor);

  if (!displayName) {
    safeSend(ws, { type: "error", text: "Display name is required." });
    return;
  }

  if (displayName.length > 24) {
    safeSend(ws, {
      type: "error",
      text: "Display name must be 24 characters or fewer.",
    });
    return;
  }

  if (displayNameTaken(displayName)) {
    safeSend(ws, {
      type: "error",
      text: "That display name is already online.",
    });
    return;
  }

  const client = {
    id: makeId("user"),
    displayName,
    room,
    statusMessage,
    accentColor,
    joinedAt: now(),
  };

  clients.set(ws, client);

  safeSend(ws, {
    type: "joined",
    me: publicUser(client),
    room,
    rooms: getRooms(),
    users: getUsers(),
    history: getHistory(roomChannel(room)),
  });

  sendSystemToRoom(room, `${displayName} joined #${room}.`);
  broadcastUsersAndRooms();
  console.log(`[JOIN] ${displayName} joined #${room}`);
}

function handleProfileUpdate(ws, data) {
  const client = clients.get(ws);
  if (!client) return;

  const nextName = String(data.displayName || client.displayName).trim();
  const nextStatus =
    String(data.statusMessage || "")
      .trim()
      .slice(0, 60) || "Available";
  const nextColor = normalizeColor(data.accentColor || client.accentColor);

  if (!nextName || nextName.length > 24) {
    safeSend(ws, {
      type: "error",
      text: "Display name must be 1 to 24 characters.",
    });
    return;
  }

  if (displayNameTaken(nextName, client.id)) {
    safeSend(ws, {
      type: "error",
      text: "That display name is already online.",
    });
    return;
  }

  const oldName = client.displayName;
  client.displayName = nextName;
  client.statusMessage = nextStatus;
  client.accentColor = nextColor;

  safeSend(ws, { type: "profile_updated", me: publicUser(client) });

  if (oldName !== nextName) {
    sendSystemToRoom(client.room, `${oldName} is now ${nextName}.`);
  }

  broadcastUsersAndRooms();
}

function handleSwitchRoom(ws, data) {
  const client = clients.get(ws);
  if (!client) return;

  const oldRoom = client.room;
  const newRoom = normalizeRoom(data.room || "general");
  if (oldRoom === newRoom) {
    safeSend(ws, {
      type: "room_history",
      room: newRoom,
      history: getHistory(roomChannel(newRoom)),
    });
    return;
  }

  client.room = newRoom;
  sendSystemToRoom(oldRoom, `${client.displayName} left #${oldRoom}.`);
  sendSystemToRoom(newRoom, `${client.displayName} joined #${newRoom}.`);

  safeSend(ws, {
    type: "room_history",
    room: newRoom,
    history: getHistory(roomChannel(newRoom)),
  });

  broadcastUsersAndRooms();
}

function handleChat(ws, data) {
  const client = clients.get(ws);
  if (!client) return;

  const text = String(data.text || "").trim();
  if (!text) return;

  if (text.length > MAX_MESSAGE_LENGTH) {
    safeSend(ws, {
      type: "error",
      text: `Message is too long. Max ${MAX_MESSAGE_LENGTH} characters.`,
    });
    return;
  }

  const scope = data.scope === "dm" ? "dm" : "room";
  let channelId;
  let target = null;
  let room = null;

  if (scope === "room") {
    room = client.room;
    channelId = roomChannel(room);
  } else {
    const targetId = String(data.targetId || "");
    target = getClientById(targetId);
    if (!target) {
      safeSend(ws, { type: "error", text: "That user is no longer online." });
      return;
    }
    channelId = dmChannel(client.id, target.client.id);
  }

  const message = {
    id: makeId("msg"),
    type: "chat",
    scope,
    channelId,
    room,
    targetId: target ? target.client.id : null,
    sender: makeSender(client),
    text,
    replyTo: buildReply(data.replyToId, channelId),
    reactions: {},
    timestamp: now(),
  };

  saveMessage(channelId, message);

  if (scope === "room") {
    broadcast(message, (other) => other.room === room);
  } else {
    safeSend(ws, message);
    safeSend(target.ws, message);
  }
}

function handleOpenDm(ws, data) {
  const client = clients.get(ws);
  if (!client) return;

  const targetId = String(data.targetId || "");
  const target = getClientById(targetId);

  if (!target) {
    safeSend(ws, { type: "error", text: "That user is no longer online." });
    return;
  }

  const channelId = dmChannel(client.id, target.client.id);
  safeSend(ws, {
    type: "dm_history",
    channelId,
    target: publicUser(target.client),
    history: getHistory(channelId),
  });
}

function handleReaction(ws, data) {
  const client = clients.get(ws);
  if (!client) return;

  const messageId = String(data.messageId || "");
  const emoji = String(data.emoji || "");

  if (!ALLOWED_REACTIONS.has(emoji)) {
    safeSend(ws, { type: "error", text: "Unsupported reaction." });
    return;
  }

  const entry = messageIndex.get(messageId);
  if (!entry || entry.message.type !== "chat") return;

  const canReact = entry.channelId.startsWith("room:")
    ? clients.get(ws).room === entry.channelId.slice(5)
    : entry.channelId.includes(client.id);

  if (!canReact) return;

  if (!entry.message.reactions[emoji]) {
    entry.message.reactions[emoji] = [];
  }

  const list = entry.message.reactions[emoji];
  const index = list.indexOf(client.id);
  if (index >= 0) list.splice(index, 1);
  else list.push(client.id);

  if (list.length === 0) delete entry.message.reactions[emoji];

  const payload = {
    type: "reaction_update",
    channelId: entry.channelId,
    messageId,
    reactions: entry.message.reactions,
  };

  if (entry.channelId.startsWith("room:")) {
    const room = entry.channelId.slice(5);
    broadcast(payload, (other) => other.room === room);
  } else {
    const parts = entry.channelId.split(":").slice(1);
    for (const userId of parts) {
      const recipient = getClientById(userId);
      if (recipient) safeSend(recipient.ws, payload);
    }
  }
}

function handleTyping(ws, data) {
  const client = clients.get(ws);
  if (!client) return;

  const isTyping = Boolean(data.isTyping);
  const scope = data.scope === "dm" ? "dm" : "room";

  if (scope === "room") {
    broadcast(
      {
        type: "typing",
        scope: "room",
        room: client.room,
        user: publicUser(client),
        isTyping,
      },
      (other) => other.room === client.room && other.id !== client.id
    );
    return;
  }

  const target = getClientById(String(data.targetId || ""));
  if (!target) return;
  safeSend(target.ws, {
    type: "typing",
    scope: "dm",
    channelId: dmChannel(client.id, target.client.id),
    user: publicUser(client),
    isTyping,
  });
}

wss.on("connection", (ws) => {
  safeSend(ws, {
    type: "welcome",
    text: "Connected. Send a join message to enter chat.",
  });

  ws.on("message", (raw) => {
    const data = parseMessage(raw);
    if (!data || typeof data !== "object") {
      safeSend(ws, { type: "error", text: "Invalid message format." });
      return;
    }

    switch (data.type) {
      case "join":
        handleJoin(ws, data);
        break;
      case "profile_update":
        handleProfileUpdate(ws, data);
        break;
      case "switch_room":
        handleSwitchRoom(ws, data);
        break;
      case "chat":
        handleChat(ws, data);
        break;
      case "open_dm":
        handleOpenDm(ws, data);
        break;
      case "reaction":
        handleReaction(ws, data);
        break;
      case "typing":
        handleTyping(ws, data);
        break;
      default:
        safeSend(ws, { type: "error", text: "Unknown message type." });
    }
  });

  ws.on("close", () => {
    const client = clients.get(ws);
    if (!client) return;

    clients.delete(ws);
    sendSystemToRoom(
      client.room,
      `${client.displayName} left #${client.room}.`
    );
    broadcastUsersAndRooms();
    console.log(`[LEAVE] ${client.displayName} left #${client.room}`);
  });

  ws.on("error", (err) => {
    console.error("WebSocket error:", err.message);
  });
});

server.listen(PORT, () => {
  console.log(`Chat App V2 running on http://localhost:${PORT}`);
});
