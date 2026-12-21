/**
 * Kampong Harvest — Dedicated Persistent Multiplayer Server (JUPE STUDIO)
 * ---------------------------------------------------------------------
 * Runs independently in the cloud (Render / Fly.io / Railway / VPS) so friends
 * can join and farm in the SAME shared Cambodian village even when your PC is offline!
 *
 * Features:
 *  - Serves the game client (`public/`) over HTTP
 *  - Authoritative WebSocket sync (`/ws`) for real-time players, animations, waves & chat
 *  - Shared persistent world state saved atomically to `server/world-save.json`
 *  - Live Mod Config endpoint (`/api/mod-config`) for friend editing
 *  - Health endpoint (`/health`) for cloud uptime monitoring
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const SAVE_PATH = process.env.WORLD_SAVE_PATH || path.join(__dirname, 'world-save.json');
const MOD_PATH = path.join(PUBLIC_DIR, 'data', 'mod-config.json');

const app = express();
app.use(express.json({ limit: '2mb' }));

// CORS for desktop .exe launcher or remote web clients connecting to this cloud server
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.static(PUBLIC_DIR, { maxAge: '1h' }));

// Persistent Shared World State
let worldState = null;
let lastSaveAt = 0;

function loadWorld() {
  try {
    if (fs.existsSync(SAVE_PATH)) {
      worldState = JSON.parse(fs.readFileSync(SAVE_PATH, 'utf8'));
      console.log(`[WORLD] Loaded persistent farm (Day ${worldState.day || 1}, Money ${worldState.money || 0})`);
    }
  } catch (err) {
    console.warn('[WORLD] Failed to load save:', err.message);
  }
}

function saveWorld(force = false) {
  if (!worldState) return;
  const now = Date.now();
  if (!force && now - lastSaveAt < 4000) return;
  lastSaveAt = now;
  try {
    fs.mkdirSync(path.dirname(SAVE_PATH), { recursive: true });
    const tmp = SAVE_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(worldState), 'utf8');
    fs.renameSync(tmp, SAVE_PATH);
  } catch (err) {
    console.warn('[WORLD] Save error:', err.message);
  }
}

loadWorld();

// Health & Status API
app.get('/health', (req, res) => {
  res.json({
    ok: true,
    game: 'Kampong Harvest',
    studio: 'JUPE STUDIO',
    playersOnline: clients.size,
    hasWorldSave: Boolean(worldState),
    uptimeSec: Math.round(process.uptime())
  });
});

app.get('/api/players', (req, res) => {
  res.json({ players: Array.from(clients.values()).map(c => c.info) });
});

app.get('/api/mod-config', (req, res) => {
  try {
    res.type('application/json').send(fs.readFileSync(MOD_PATH, 'utf8'));
  } catch {
    res.status(404).json({ error: 'mod-config.json missing' });
  }
});

// Optional live mod edit endpoint (enable with ALLOW_MOD_API=true or localhost)
app.put('/api/mod-config', (req, res) => {
  const isLocal = req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1';
  if (!isLocal && process.env.ALLOW_MOD_API !== 'true') {
    return res.status(403).json({ error: 'Set ALLOW_MOD_API=true to allow remote mod saves.' });
  }
  try {
    fs.writeFileSync(MOD_PATH, JSON.stringify(req.body, null, 2), 'utf8');
    broadcast({ type: 'mod_updated', by: req.body?.updatedBy || 'Friend' });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

/** @type {Map<string, {ws: WebSocket, info: object}>} */
const clients = new Map();
const chatHistory = [];
let nextId = 1;

function safeSend(ws, obj) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(obj));
  }
}

function broadcast(obj, exceptId = null) {
  const payload = JSON.stringify(obj);
  for (const [id, c] of clients) {
    if (id === exceptId) continue;
    if (c.ws.readyState === 1) c.ws.send(payload);
  }
}

function addChat(entry) {
  chatHistory.push(entry);
  if (chatHistory.length > 50) chatHistory.shift();
}

wss.on('connection', (ws) => {
  const id = 'p' + nextId++;
  const info = {
    id,
    name: `Farmer ${id.slice(1)}`,
    color: ['#e05348', '#4fa3d1', '#68b85b', '#e6b13c', '#9c6ade'][Math.floor(Math.random() * 5)],
    x: 8.5 + (Math.random() - 0.5) * 1.6,
    y: 9.8 + (Math.random() - 0.5) * 1.2,
    z: 0,
    yaw: Math.PI,
    anim: 'Idle',
    tool: 'hand',
    waveAt: 0
  };
  clients.set(id, { ws, info });

  // Send welcome snapshot with shared persistent world + players + recent chat
  safeSend(ws, {
    type: 'welcome',
    you: info,
    players: Array.from(clients.values()).map(c => c.info),
    chat: chatHistory,
    world: worldState
  });

  broadcast({ type: 'player_join', player: info }, id);
  const joinMsg = { sys: true, text: `${info.name} joined the village!`, ts: Date.now() };
  addChat(joinMsg);
  broadcast({ type: 'chat', msg: joinMsg });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    switch (msg.type) {
      case 'profile': {
        if (typeof msg.name === 'string' && msg.name.trim()) {
          const old = info.name;
          info.name = msg.name.trim().slice(0, 22);
          if (old !== info.name) {
            const sys = { sys: true, text: `${old} is now known as ${info.name}`, ts: Date.now() };
            addChat(sys);
            broadcast({ type: 'chat', msg: sys });
          }
        }
        if (typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color)) {
          info.color = msg.color;
        }
        broadcast({ type: 'player_update', player: info });
        break;
      }

      case 'pose': {
        info.x = Number(msg.x) || info.x;
        info.y = Number(msg.y) || info.y;
        info.z = Number(msg.z) || 0;
        info.yaw = Number(msg.yaw) || 0;
        info.anim = String(msg.anim || 'Idle').slice(0, 24);
        info.tool = String(msg.tool || 'hand').slice(0, 16);
        broadcast({ type: 'player_pose', id, x: info.x, y: info.y, z: info.z, yaw: info.yaw, anim: info.anim, tool: info.tool }, id);
        break;
      }

      case 'wave': {
        info.waveAt = Date.now();
        info.anim = 'Wave';
        broadcast({ type: 'player_wave', id, name: info.name });
        const sys = { sys: true, text: `👋 ${info.name} waved hello!`, ts: Date.now() };
        addChat(sys);
        broadcast({ type: 'chat', msg: sys });
        break;
      }

      case 'chat': {
        const text = String(msg.text || '').trim().slice(0, 140);
        if (!text) return;
        const entry = { id, name: info.name, color: info.color, text, ts: Date.now() };
        addChat(entry);
        broadcast({ type: 'chat', msg: entry });
        break;
      }

      case 'world_action': {
        // Relay lightweight farm action (tile delta / sound / visual effect) to everyone!
        broadcast({ type: 'world_action', from: id, name: info.name, action: msg.action }, id);
        break;
      }

      case 'world_sync': {
        // Persist shared world state snapshot to disk so progress survives restarts & offline PCs!
        if (msg.world && Array.isArray(msg.world.tiles)) {
          worldState = msg.world;
          saveWorld(false);
          broadcast({ type: 'world_snapshot', from: id, world: worldState }, id);
        }
        break;
      }

      case 'request_world': {
        safeSend(ws, { type: 'world_snapshot', from: 'server', world: worldState });
        break;
      }
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    broadcast({ type: 'player_leave', id, name: info.name });
    const leaveMsg = { sys: true, text: `${info.name} left the village.`, ts: Date.now() };
    addChat(leaveMsg);
    broadcast({ type: 'chat', msg: leaveMsg });
    saveWorld(true);
  });
});

// Periodic persistence heartbeat
setInterval(() => saveWorld(true), 20000);
process.on('SIGINT', () => { saveWorld(true); process.exit(0); });
process.on('SIGTERM', () => { saveWorld(true); process.exit(0); });

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🌾 Kampong Harvest Server (JUPE STUDIO) running on http://localhost:${PORT}`);
  console.log(`🔌 WebSocket Multiplayer endpoint: ws://localhost:${PORT}/ws`);
});
