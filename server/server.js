/**
 * Kampong Day — Authoritative Shared-Session Multiplayer Server (JUPE STUDIO)
 * Everyone in the same Room Code (default: "KAMPONG") farms TOGETHER in ONE live session:
 *  - Shared farm plots (planting, growing, harvesting sync instantly!)
 *  - Shared production machines (Rice Mill, Bakery Oven)
 *  - Shared animals (Cows, Chickens)
 *  - Shared Roadside Market Stall (real player-to-player buying & selling!)
 *  - Shared Daily Quest Board & Delivery Tuk-Tuk orders
 *  - Live moving farmer avatars, waving & village chat!
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const SAVE_PATH = process.env.ROOM_SAVE_PATH || path.join(__dirname, 'rooms-save.json');

const CROPS = {
  rice:   { id: 'rice',   name: 'Jasmine Rice', icon: '🌾', seedCost: 8,  sell: 22, growSec: 16, xp: 8 },
  bean:   { id: 'bean',   name: 'Mung Bean',    icon: '🫘', seedCost: 12, sell: 32, growSec: 22, xp: 11 },
  corn:   { id: 'corn',   name: 'Kampot Corn',  icon: '🌽', seedCost: 16, sell: 42, growSec: 28, xp: 14 },
  chili:  { id: 'chili',  name: 'Red Chili',    icon: '🌶️', seedCost: 22, sell: 58, growSec: 34, xp: 18 },
  lotus:  { id: 'lotus',  name: 'Sacred Lotus', icon: '🪷', seedCost: 28, sell: 76, growSec: 40, xp: 24 },
  sugar:  { id: 'sugar',  name: 'Sugar Cane',   icon: '🎋', seedCost: 34, sell: 92, growSec: 46, xp: 28 }
};

const GOODS = {
  flour:  { id: 'flour',  name: 'Rice Flour',   icon: '🥡', sell: 55,  xp: 16, input: 'rice',  qty: 2, sec: 18 },
  cake:   { id: 'cake',   name: 'Num Ansom',    icon: '🍰', sell: 135, xp: 34, input: 'flour', qty: 1, sec: 26 },
  egg:    { id: 'egg',    name: 'Farm Egg',     icon: '🥚', sell: 36,  xp: 12, sec: 25 },
  milk:   { id: 'milk',   name: 'Fresh Milk',   icon: '🥛', sell: 68,  xp: 20, sec: 35 }
};

const ALL_ITEMS = { ...CROPS, ...GOODS };

function makeInitialFarm() {
  const plots = [];
  // 24 starter plots arranged in a crisp Hay Day 6x4 rectangle
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      const idx = r * 6 + c;
      const planted = idx < 10;
      plots.push({
        id: `p${idx}`,
        x: -7.5 + c * 1.45,
        z: -1.5 + r * 1.45,
        crop: planted ? (idx % 3 === 0 ? 'lotus' : 'rice') : null,
        plantedAt: planted ? Date.now() - (idx % 2 === 0 ? 50000 : 6000) : 0,
        growSec: planted ? (idx % 3 === 0 ? CROPS.lotus.growSec : CROPS.rice.growSec) : 0
      });
    }
  }
  return {
    day: 1,
    coins: 450,
    gems: 20,
    xp: 0,
    level: 1,
    barn: { rice: 6, bean: 2, corn: 0, chili: 0, lotus: 2, sugar: 0, flour: 2, cake: 0, egg: 3, milk: 1 },
    plots,
    machines: [
      { id: 'mill1', type: 'mill', name: 'Rice Mill', x: -6.2, z: -6.8, job: null, ready: null },
      { id: 'oven1', type: 'oven', name: 'Bakery Oven', x: -2.2, z: -6.8, job: null, ready: null }
    ],
    animals: [
      { id: 'cow1', type: 'cow', x: 5.8, z: -2.2, readyAt: Date.now() - 1000 },
      { id: 'chk1', type: 'chicken', x: 7.4, z: 1.5, readyAt: Date.now() - 1000 },
      { id: 'chk2', type: 'chicken', x: 8.6, z: 2.3, readyAt: Date.now() + 18000 }
    ],
    market: [
      { slot: 0, item: 'rice', qty: 3, price: 60, seller: 'Bopha (NPC)', ts: Date.now() },
      { slot: 1, item: 'egg', qty: 2, price: 70, seller: 'Dara (NPC)', ts: Date.now() },
      { slot: 2, item: null, qty: 0, price: 0, seller: '' },
      { slot: 3, item: null, qty: 0, price: 0, seller: '' },
      { slot: 4, item: null, qty: 0, price: 0, seller: '' },
      { slot: 5, item: null, qty: 0, price: 0, seller: '' }
    ],
    quests: makeQuests(),
    order: makeOrder(),
    decor: [
      { id: 'd1', type: 'palm', x: -11.5, z: -8.5 },
      { id: 'd2', type: 'palm', x: -9.8, z: 5.2 },
      { id: 'd3', type: 'palm', x: 11.4, z: -7.0 },
      { id: 'd4', type: 'palm', x: 10.6, z: 5.0 }
    ],
    stats: { harvested: 0, sold: 0, orders: 0, talked: 0 },
    weather: 'sunny',
    weatherChangedAt: Date.now(),
    npcHearts: { mira: 1, rowan: 1, tessa: 1, finn: 1 },
    tuktukLeavingUntil: 0,
    chat: [{ sys: true, text: 'Welcome to Kampong Day! Farm, sell & play together in one session.', ts: Date.now() }]
  };
}

function makeQuests() {
  return [
    { id: 'q1', title: 'Harvest 6 Jasmine Rice', target: 'rice', need: 6, have: 0, rewardCoins: 140, rewardXp: 40, rewardGems: 1, done: false },
    { id: 'q2', title: 'Collect 2 Farm Eggs', target: 'egg', need: 2, have: 0, rewardCoins: 120, rewardXp: 35, rewardGems: 1, done: false },
    { id: 'q3', title: 'Sell 1 Market Listing', target: 'sell', need: 1, have: 0, rewardCoins: 180, rewardXp: 50, rewardGems: 2, done: false }
  ];
}

function makeOrder() {
  const pool = ['rice', 'bean', 'corn', 'lotus', 'egg', 'flour'];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const qty = 2 + Math.floor(Math.random() * 3);
  const base = (ALL_ITEMS[pick].sell || 25) * qty;
  return {
    id: 'o' + Date.now(),
    customer: ['Angkor Tea House', 'Battambang Kitchen', 'Phnom Penh Bistro', 'Tonle Sap Trader'][Math.floor(Math.random() * 4)],
    item: pick,
    qty,
    rewardCoins: Math.round(base * 1.45),
    rewardXp: 35 + qty * 10
  };
}

function addXp(farm, amt) {
  farm.xp += amt;
  let need = farm.level * 120;
  let leveled = false;
  while (farm.xp >= need) {
    farm.xp -= need;
    farm.level += 1;
    farm.coins += farm.level * 80;
    farm.gems += 3;
    leveled = true;
    need = farm.level * 120;
  }
  return leveled;
}

function tickQuest(farm, targetKey, amt = 1) {
  for (const q of farm.quests) {
    if (!q.done && q.target === targetKey) {
      q.have = Math.min(q.need, q.have + amt);
    }
  }
}

let rooms = new Map();
function loadRooms() {
  try {
    if (fs.existsSync(SAVE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SAVE_PATH, 'utf8'));
      for (const [code, farm] of Object.entries(raw)) rooms.set(code, farm);
      console.log(`[SAVE] Loaded ${rooms.size} room(s).`);
    }
  } catch (e) { console.warn('[SAVE] Load failed:', e.message); }
}
function saveRooms() {
  try {
    fs.mkdirSync(path.dirname(SAVE_PATH), { recursive: true });
    const obj = {};
    for (const [k, v] of rooms) obj[k] = v;
    fs.writeFileSync(SAVE_PATH, JSON.stringify(obj), 'utf8');
  } catch {}
}
function getRoom(code) {
  const key = String(code || 'KAMPONG').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'KAMPONG';
  if (!rooms.has(key)) rooms.set(key, makeInitialFarm());
  return { code: key, farm: rooms.get(key) };
}
loadRooms();

const app = express();
app.use(express.static(PUBLIC_DIR, { maxAge: '5m' }));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'Kampong Day', studio: 'JUPE STUDIO', rooms: rooms.size, playersOnline: clients.size }));
app.get('/api/catalog', (_req, res) => res.json({ crops: CROPS, goods: GOODS }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const clients = new Map(); // clientId -> { ws, room, player }
let nextPid = 1;

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcastRoom(roomCode, msg, exceptId = null) {
  const data = JSON.stringify(msg);
  for (const [id, c] of clients) {
    if (c.room === roomCode && id !== exceptId && c.ws.readyState === 1) c.ws.send(data);
  }
}
function getRoomPlayers(roomCode) {
  return Array.from(clients.values()).filter(c => c.room === roomCode).map(c => c.player);
}
function pushState(roomCode, fx = null) {
  const farm = rooms.get(roomCode);
  if (!farm) return;
  broadcastRoom(roomCode, { type: 'state', farm, players: getRoomPlayers(roomCode), fx });
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { code: roomCode, farm } = getRoom(url.searchParams.get('room') || 'KAMPONG');
  const id = 'f' + nextPid++;
  const colors = ['#e05348', '#2a9df4', '#4db848', '#f5a623', '#9b59b6'];
  const player = {
    id,
    name: `Farmer ${nextPid - 1}`,
    color: colors[(nextPid - 1) % colors.length],
    x: (Math.random() - 0.5) * 3.5,
    z: 5.5 + Math.random() * 1.5,
    yaw: 0,
    anim: 'Idle'
  };
  clients.set(id, { ws, room: roomCode, player });

  send(ws, { type: 'welcome', you: player, room: roomCode, farm, players: getRoomPlayers(roomCode), crops: CROPS, goods: GOODS });
  broadcastRoom(roomCode, { type: 'players', players: getRoomPlayers(roomCode) }, id);
  farm.chat.push({ sys: true, text: `${player.name} joined room ${roomCode}!`, ts: Date.now() });
  if (farm.chat.length > 40) farm.chat.shift();
  broadcastRoom(roomCode, { type: 'chat', chat: farm.chat });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    const now = Date.now();

    switch (m.type) {
      case 'profile':
        if (typeof m.name === 'string' && m.name.trim()) player.name = m.name.trim().slice(0, 18);
        broadcastRoom(roomCode, { type: 'players', players: getRoomPlayers(roomCode) });
        break;

      case 'move':
        player.x = Number(m.x) || 0;
        player.z = Number(m.z) || 0;
        player.yaw = Number(m.yaw) || 0;
        player.anim = String(m.anim || 'Idle').slice(0, 16);
        broadcastRoom(roomCode, { type: 'pose', player }, id);
        break;

      case 'wave':
        broadcastRoom(roomCode, { type: 'wave', id, name: player.name });
        break;

      case 'chat': {
        const text = String(m.text || '').trim().slice(0, 140);
        if (!text) return;
        farm.chat.push({ name: player.name, color: player.color, text, ts: now });
        if (farm.chat.length > 40) farm.chat.shift();
        broadcastRoom(roomCode, { type: 'chat', chat: farm.chat });
        break;
      }

      case 'plant': {
        const p = farm.plots.find(pl => pl.id === m.plotId);
        const crop = CROPS[m.crop];
        if (!p || !crop || p.crop) return;
        if (farm.coins < crop.seedCost) return send(ws, { type: 'toast', text: `Need ${crop.seedCost} Riel for ${crop.name}!` });
        farm.coins -= crop.seedCost;
        p.crop = crop.id;
        p.plantedAt = now;
        p.growSec = crop.growSec;
        saveRooms();
        pushState(roomCode, { kind: 'plant', x: p.x, z: p.z, icon: crop.icon, text: `-${crop.seedCost}🪙` });
        break;
      }

      case 'harvest': {
        const p = farm.plots.find(pl => pl.id === m.plotId);
        if (!p || !p.crop) return;
        const crop = CROPS[p.crop];
        const speedMult = farm.weather === 'rainy' ? 1.35 : 1.0;
        if (((now - p.plantedAt) / 1000) * speedMult < p.growSec) return;
        p.crop = null;
        p.plantedAt = 0;
        farm.barn[crop.id] = (farm.barn[crop.id] || 0) + 2;
        farm.stats.harvested += 2;
        tickQuest(farm, crop.id, 2);
        const leveled = addXp(farm, crop.xp);
        saveRooms();
        pushState(roomCode, { kind: 'harvest', x: p.x, z: p.z, icon: crop.icon, text: `+2 ${crop.icon} +${crop.xp}XP`, leveled });
        break;
      }

      case 'harvest_all': {
        const speedMult = farm.weather === 'rainy' ? 1.35 : 1.0;
        let count = 0, totalXp = 0;
        for (const p of farm.plots) {
          if (p.crop && ((now - p.plantedAt) / 1000) * speedMult >= p.growSec) {
            const crop = CROPS[p.crop];
            p.crop = null; p.plantedAt = 0;
            farm.barn[crop.id] = (farm.barn[crop.id] || 0) + 2;
            farm.stats.harvested += 2;
            tickQuest(farm, crop.id, 2);
            totalXp += crop.xp;
            count += 1;
          }
        }
        if (count === 0) return;
        const leveled = addXp(farm, totalXp);
        saveRooms();
        pushState(roomCode, { kind: 'harvest', x: -3.5, z: 0.5, icon: '🌾', text: `Harvested ${count} plots! +${totalXp}XP`, leveled });
        break;
      }

      case 'npc_gift': {
        const nid = String(m.npcId || '');
        if (!farm.npcHearts) farm.npcHearts = { mira: 1, rowan: 1, tessa: 1, finn: 1 };
        if (!(nid in farm.npcHearts)) return;
        farm.npcHearts[nid] = Math.min(5, (farm.npcHearts[nid] || 1) + 1);
        farm.stats.talked = (farm.stats.talked || 0) + 1;
        const leveled = addXp(farm, 12);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 0, z: 0, icon: '❤️', text: `+1 Heart · +12XP`, leveled });
        break;
      }

      case 'set_weather': {
        const allowed = ['sunny', 'cloudy', 'sunset', 'rainy'];
        if (!allowed.includes(m.weather)) return;
        farm.weather = m.weather;
        farm.weatherChangedAt = now;
        saveRooms();
        pushState(roomCode);
        break;
      }

      case 'buy_plot': {
        const cost = 150 + Math.max(0, farm.plots.length - 24) * 75;
        if (farm.coins < cost || farm.plots.length >= 36) return;
        farm.coins -= cost;
        const idx = farm.plots.length;
        const c = idx % 6, r = Math.floor(idx / 6);
        farm.plots.push({ id: `p${idx}`, x: -7.5 + c * 1.45, z: -1.5 + r * 1.45, crop: null, plantedAt: 0, growSec: 0 });
        saveRooms();
        pushState(roomCode, { kind: 'build', x: -7.5 + c * 1.45, z: -1.5 + r * 1.45, icon: '🌱', text: 'New Plot!' });
        break;
      }

      case 'machine_use': {
        const mc = farm.machines.find(x => x.id === m.machineId);
        if (!mc) return;
        const recipe = mc.type === 'mill' ? GOODS.flour : GOODS.cake;
        if (mc.ready) {
          farm.barn[mc.ready] = (farm.barn[mc.ready] || 0) + 1;
          const g = GOODS[mc.ready];
          mc.ready = null;
          const leveled = addXp(farm, g.xp);
          saveRooms();
          pushState(roomCode, { kind: 'harvest', x: mc.x, z: mc.z, icon: g.icon, text: `+1 ${g.name}`, leveled });
          return;
        }
        if (mc.job) return;
        if ((farm.barn[recipe.input] || 0) < recipe.qty) {
          return send(ws, { type: 'toast', text: `Need ${recipe.qty} ${ALL_ITEMS[recipe.input].name}!` });
        }
        farm.barn[recipe.input] -= recipe.qty;
        mc.job = { item: recipe.id, startAt: now, sec: recipe.sec };
        saveRooms();
        pushState(roomCode, { kind: 'plant', x: mc.x, z: mc.z, icon: recipe.icon, text: `Making ${recipe.name}...` });
        break;
      }

      case 'animal_collect': {
        const a = farm.animals.find(x => x.id === m.animalId);
        if (!a || now < a.readyAt) return;
        const g = a.type === 'cow' ? GOODS.milk : GOODS.egg;
        farm.barn[g.id] = (farm.barn[g.id] || 0) + 1;
        a.readyAt = now + g.sec * 1000;
        tickQuest(farm, g.id, 1);
        const leveled = addXp(farm, g.xp);
        saveRooms();
        pushState(roomCode, { kind: 'harvest', x: a.x, z: a.z, icon: g.icon, text: `+1 ${g.name}`, leveled });
        break;
      }

      case 'buy_animal': {
        const kind = m.animal === 'cow' ? 'cow' : 'chicken';
        const cost = kind === 'cow' ? 220 : 120;
        if (farm.coins < cost || farm.animals.length >= 12) return send(ws, { type: 'toast', text: `Need ${cost} Riel!` });
        farm.coins -= cost;
        const x = 5.2 + Math.random() * 4.5, z = -3.0 + Math.random() * 6.0;
        farm.animals.push({ id: kind + Date.now(), type: kind, x, z, readyAt: now + 10000 });
        saveRooms();
        pushState(roomCode, { kind: 'build', x, z, icon: kind === 'cow' ? '🐄' : '🐔', text: `New ${kind}!` });
        break;
      }

      case 'buy_decor': {
        const cost = 80;
        if (farm.coins < cost) return;
        farm.coins -= cost;
        const x = -11.5 + Math.random() * 23, z = -9.5 + Math.random() * 16;
        farm.decor.push({ id: 'd' + Date.now(), type: 'palm', x, z });
        saveRooms();
        pushState(roomCode, { kind: 'build', x, z, icon: '🌴', text: 'New Palm!' });
        break;
      }

      case 'market_list': {
        const slot = farm.market.find(s => s.slot === Number(m.slot));
        const item = ALL_ITEMS[m.item];
        const qty = Math.max(1, Math.min(10, Number(m.qty) || 1));
        const price = Math.max(10, Math.min(999, Number(m.price) || (item ? item.sell * qty : 50)));
        if (!slot || slot.item || !item || (farm.barn[item.id] || 0) < qty) return;
        farm.barn[item.id] -= qty;
        slot.item = item.id; slot.qty = qty; slot.price = price; slot.seller = player.name; slot.ts = now;
        tickQuest(farm, 'sell', 1);
        farm.stats.sold += 1;
        saveRooms();
        pushState(roomCode, { kind: 'sell', x: 5.5, z: 6.5, icon: item.icon, text: `Listed ${qty}× ${item.icon}` });
        break;
      }

      case 'market_buy': {
        const slot = farm.market.find(s => s.slot === Number(m.slot));
        if (!slot || !slot.item) return;
        if (slot.seller !== player.name && farm.coins < slot.price) return send(ws, { type: 'toast', text: `Need ${slot.price} Riel!` });
        if (slot.seller === player.name) {
          // Instant collect/sell to villager NPC
          farm.coins += slot.price;
        } else {
          farm.coins -= slot.price;
          farm.barn[slot.item] = (farm.barn[slot.item] || 0) + slot.qty;
          farm.coins += slot.price; // Shared farm treasury receives trade profit!
        }
        const ic = ALL_ITEMS[slot.item].icon;
        slot.item = null; slot.qty = 0; slot.price = 0; slot.seller = '';
        addXp(farm, 15);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 5.5, z: 6.5, icon: ic, text: `Sold! +🪙` });
        break;
      }

      case 'quick_sell': {
        const item = ALL_ITEMS[m.item];
        const qty = Math.max(1, Number(m.qty) || 1);
        if (!item || (farm.barn[item.id] || 0) < qty) return;
        farm.barn[item.id] -= qty;
        const gain = item.sell * qty;
        farm.coins += gain;
        tickQuest(farm, 'sell', 1);
        farm.stats.sold += 1;
        addXp(farm, 6 * qty);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 5.5, z: 6.5, icon: '🪙', text: `+${gain} Riel!` });
        break;
      }

      case 'claim_quest': {
        const q = farm.quests.find(x => x.id === m.questId);
        if (!q || q.done || q.have < q.need) return;
        q.done = true;
        farm.coins += q.rewardCoins;
        farm.gems += q.rewardGems;
        const leveled = addXp(farm, q.rewardXp);
        if (farm.quests.every(x => x.done)) {
          farm.day += 1;
          farm.quests = makeQuests();
        }
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: -1.5, z: 5.2, icon: '📜', text: `+${q.rewardCoins}🪙 +${q.rewardGems}💎`, leveled });
        break;
      }

      case 'fulfill_order': {
        const o = farm.order;
        if (!o || (farm.barn[o.item] || 0) < o.qty) return send(ws, { type: 'toast', text: `Need ${o.qty} ${ALL_ITEMS[o.item].name}!` });
        farm.barn[o.item] -= o.qty;
        farm.coins += o.rewardCoins;
        farm.stats.orders += 1;
        const leveled = addXp(farm, o.rewardXp);
        farm.tuktukLeavingUntil = now + 5200;
        const gain = o.rewardCoins;
        farm.order = makeOrder();
        saveRooms();
        pushState(roomCode, { kind: 'tuktuk', x: 0, z: 7.5, icon: '🚚', text: `Delivered! +${gain}🪙`, leveled });
        break;
      }
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    broadcastRoom(roomCode, { type: 'players', players: getRoomPlayers(roomCode) });
  });
});

// Tick machine completion & auto-sell old roadside stall listings
setInterval(() => {
  const now = Date.now();
  for (const [code, farm] of rooms) {
    let changed = false;
    for (const mc of farm.machines) {
      if (mc.job && (now - mc.job.startAt) / 1000 >= mc.job.sec) {
        mc.ready = mc.job.item;
        mc.job = null;
        changed = true;
      }
    }
    if (now - (farm.weatherChangedAt || 0) > 105000) {
      const order = ['sunny', 'cloudy', 'sunset', 'rainy'];
      farm.weather = order[(order.indexOf(farm.weather || 'sunny') + 1) % order.length];
      farm.weatherChangedAt = now;
      changed = true;
    }
    if (changed) {
      saveRooms();
      pushState(code);
    }
  }
}, 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🌾 Kampong Day (Hay Day × Cambodia · JUPE STUDIO) live on http://localhost:${PORT}`);
});
