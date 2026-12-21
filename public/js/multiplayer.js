window.FS = window.FS || {};

/**
 * Kampong Harvest — Multiplayer WebSocket Client
 * Connects to either a local server (`ws://localhost:3000/ws`) OR an always-on
 * cloud server (Render / Fly.io / Railway) so friends play even when your PC is off!
 */
FS.MP = (function () {
  const CFG_KEY = 'kampong_mp_config_v1';
  let cfg = {
    url: '',
    name: 'Khmer Farmer',
    color: '#e05348',
    autoConnect: true
  };

  let ws = null;
  let status = 'offline'; // 'offline' | 'connecting' | 'online'
  let myId = null;
  let players = new Map(); // id -> { id, name, color, x, y, z, yaw, anim, tool, waveAt }
  let chat = [];
  let lastPoseAt = 0;
  let lastWorldSyncAt = 0;
  let reconnectTimer = null;
  let handlers = {};

  function loadCfg() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (raw) cfg = Object.assign(cfg, JSON.parse(raw));
    } catch {}
    // Default URL if running straight from the hosted game server
    if (!cfg.url && (location.protocol === 'http:' || location.protocol === 'https:') && location.port !== '') {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      cfg.url = `${proto}//${location.host}/ws`;
    } else if (!cfg.url && location.protocol === 'https:') {
      cfg.url = `wss://${location.host}/ws`;
    }
  }
  loadCfg();

  function saveCfg(patch) {
    cfg = Object.assign(cfg, patch || {});
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
  }

  function normalizeWsUrl(raw) {
    let u = (raw || '').trim();
    if (!u) return '';
    if (u.startsWith('https://')) u = 'wss://' + u.slice(8);
    else if (u.startsWith('http://')) u = 'ws://' + u.slice(7);
    else if (!u.startsWith('ws://') && !u.startsWith('wss://')) u = 'wss://' + u;
    if (!u.endsWith('/ws')) u = u.replace(/\/+$/, '') + '/ws';
    return u;
  }

  function emit(evt, data) {
    if (handlers[evt]) handlers[evt](data);
    updateBadge();
  }

  function updateBadge() {
    const dot = document.getElementById('mpDot');
    const txt = document.getElementById('mpCountText');
    if (!dot || !txt) return;
    dot.classList.remove('online', 'connecting');
    if (status === 'online') {
      dot.classList.add('online');
      txt.textContent = `${players.size} Online`;
    } else if (status === 'connecting') {
      dot.classList.add('connecting');
      txt.textContent = 'Joining...';
    } else {
      txt.textContent = 'Solo';
    }
  }

  function renderChatLog() {
    const log = document.getElementById('mpChatLog');
    if (!log) return;
    log.innerHTML = chat.slice(-25).map(m => {
      if (m.sys) return `<div class="chat-msg sys">${escapeHtml(m.text)}</div>`;
      return `<div class="chat-msg"><b style="color:${escapeHtml(m.color || '#ffd46b')}">${escapeHtml(m.name)}:</b> ${escapeHtml(m.text)}</div>`;
    }).join('');
    log.scrollTop = log.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function connect(customUrl) {
    clearTimeout(reconnectTimer);
    if (customUrl !== undefined) saveCfg({ url: customUrl.trim() });
    const target = normalizeWsUrl(cfg.url);
    if (!target) {
      status = 'offline';
      emit('status', status);
      return false;
    }
    disconnect(true);
    status = 'connecting';
    emit('status', status);
    try {
      ws = new WebSocket(target);
    } catch {
      status = 'offline';
      emit('status', status);
      return false;
    }

    ws.onopen = () => {
      status = 'online';
      send({ type: 'profile', name: cfg.name, color: cfg.color });
      emit('status', status);
    };

    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }

      switch (msg.type) {
        case 'welcome':
          myId = msg.you.id;
          players.clear();
          (msg.players || []).forEach(p => players.set(p.id, p));
          chat = msg.chat || [];
          renderChatLog();
          if (msg.world) emit('world', msg.world);
          emit('players', Array.from(players.values()));
          break;
        case 'player_join':
          players.set(msg.player.id, msg.player);
          emit('players', Array.from(players.values()));
          break;
        case 'player_update':
          if (msg.player) players.set(msg.player.id, msg.player);
          emit('players', Array.from(players.values()));
          break;
        case 'player_pose': {
          const p = players.get(msg.id);
          if (p) {
            p.x = msg.x; p.y = msg.y; p.z = msg.z; p.yaw = msg.yaw;
            p.anim = msg.anim; p.tool = msg.tool;
          }
          break;
        }
        case 'player_wave': {
          const p = players.get(msg.id);
          if (p) { p.waveAt = Date.now(); p.anim = 'Wave'; }
          emit('wave', msg);
          break;
        }
        case 'player_leave':
          players.delete(msg.id);
          emit('players', Array.from(players.values()));
          break;
        case 'chat':
          if (msg.msg) {
            chat.push(msg.msg);
            if (chat.length > 50) chat.shift();
            renderChatLog();
            const box = document.getElementById('mpChatBox');
            if (box && status === 'online') box.classList.remove('hidden');
          }
          break;
        case 'world_action':
          emit('world_action', msg);
          break;
        case 'world_snapshot':
          if (msg.world && msg.from !== myId) emit('world', msg.world);
          break;
        case 'mod_updated':
          emit('mod_updated', msg);
          break;
      }
    };

    ws.onclose = () => {
      status = 'offline';
      ws = null;
      players.clear();
      emit('status', status);
      if (cfg.autoConnect && cfg.url) {
        reconnectTimer = setTimeout(() => {
          if (status === 'offline' && cfg.autoConnect) connect();
        }, 6500);
      }
    };
    ws.onerror = () => { /* handled by onclose */ };
    return true;
  }

  function disconnect(silent = false) {
    clearTimeout(reconnectTimer);
    if (ws) {
      try { ws.onclose = null; ws.close(); } catch {}
      ws = null;
    }
    status = 'offline';
    players.clear();
    if (!silent) emit('status', status);
  }

  function send(obj) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(obj));
    }
  }

  function sendPose(farmer, tool, anim) {
    if (status !== 'online') return;
    const now = performance.now();
    if (now - lastPoseAt < 90) return; // ~11 Hz smooth network updates
    lastPoseAt = now;
    send({
      type: 'pose',
      x: Number(farmer.x.toFixed(3)),
      y: Number(farmer.y.toFixed(3)),
      z: Number((farmer.z || 0).toFixed(3)),
      yaw: Number((farmer.yaw || 0).toFixed(3)),
      anim: anim || (farmer.walking ? (farmer.sprinting ? 'Run' : 'Walk') : 'Idle'),
      tool: tool || 'hand'
    });
  }

  function sendWorldSync(state, force = false) {
    if (status !== 'online' || !state) return;
    const now = performance.now();
    if (!force && now - lastWorldSyncAt < 3500) return;
    lastWorldSyncAt = now;
    send({ type: 'world_sync', world: state });
  }

  function sendAction(action) {
    if (status === 'online') send({ type: 'world_action', action });
  }

  function sendChat(text) {
    if (status === 'online' && text.trim()) send({ type: 'chat', text: text.trim() });
  }

  function sendWave() {
    if (status === 'online') send({ type: 'wave' });
  }

  function updateProfile(name, color) {
    saveCfg({ name, color });
    if (status === 'online') send({ type: 'profile', name, color });
  }

  return {
    connect, disconnect, sendPose, sendWorldSync, sendAction, sendChat, sendWave,
    updateProfile, saveCfg, renderChatLog,
    getConfig: () => Object.assign({}, cfg),
    getStatus: () => status,
    getMyId: () => myId,
    getPlayers: () => Array.from(players.values()),
    getRemotePlayers: () => Array.from(players.values()).filter(p => p.id !== myId),
    getChat: () => chat.slice(),
    on: (evt, fn) => { handlers[evt] = fn; }
  };
})();
