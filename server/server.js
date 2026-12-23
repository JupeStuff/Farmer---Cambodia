/**
 * Jomka — Authoritative Shared-Session Multiplayer Server (v3 Expanded World)
 *  - 6 Crops (Granary / Silo): sticky_rice, sugar_palm, mango, coconut, chili, lemongrass
 *  - 3 Livestock (Stilt Barn): water_buffalo (milk), native_chicken (eggs), duck (duck eggs)
 *  - 6 Production Buildings w/ sequential real-time Unix-timestamp queues & unlockable slots:
 *      rice_mill, sugar_boiler, village_kitchen, bamboo_workshop, tea_house, dairy_press
 *  - Extra Features: Mekong River Fishing, Daily Lucky Bonus Spin, 48 expandable plots,
 *    20 max animals, decor placement (palm, bush, lantern, hay), Achievements & stats,
 *    separate Granary (Silo) & Stilt Barn capacity limits + upgrades, 3 level-scaled Orders.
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
  sticky_rice: { id: 'sticky_rice', name: 'Sticky Rice', icon: '🌾', category: 'crop', seedCost: 8,  sell: 18, growSec: 18, xp: 8,  unlockLevel: 1 },
  sugar_palm:  { id: 'sugar_palm',  name: 'Sugar Palm',  icon: '🌴', category: 'crop', seedCost: 12, sell: 28, growSec: 28, xp: 12, unlockLevel: 1 },
  mango:       { id: 'mango',       name: 'Mango',       icon: '🥭', category: 'crop', seedCost: 16, sell: 36, growSec: 34, xp: 15, unlockLevel: 2 },
  coconut:     { id: 'coconut',     name: 'Coconut',     icon: '🥥', category: 'crop', seedCost: 18, sell: 42, growSec: 40, xp: 18, unlockLevel: 2 },
  chili:       { id: 'chili',       name: 'Chili',       icon: '🌶️', category: 'crop', seedCost: 14, sell: 32, growSec: 24, xp: 14, unlockLevel: 1 },
  lemongrass:  { id: 'lemongrass',  name: 'Lemongrass',  icon: '🌿', category: 'crop', seedCost: 11, sell: 26, growSec: 22, xp: 11, unlockLevel: 1 }
};

const GOODS = {
  // Animal & river goods (Stilt Barn)
  buffalo_milk:      { id: 'buffalo_milk',      name: 'Buffalo Milk',        icon: '🥛', category: 'animal',   sell: 68,  xp: 20, sec: 35, feed: 'sticky_rice', unlockLevel: 1 },
  chicken_egg:       { id: 'chicken_egg',       name: 'Chicken Egg',         icon: '🥚', category: 'animal',   sell: 36,  xp: 12, sec: 25, feed: 'sticky_rice', unlockLevel: 1 },
  duck_egg:          { id: 'duck_egg',          name: 'Duck Egg',            icon: '🥚', category: 'animal',   sell: 48,  xp: 16, sec: 30, feed: 'lemongrass',  unlockLevel: 2 },
  river_fish:        { id: 'river_fish',        name: 'Mekong Fish',         icon: '🐟', category: 'animal',   sell: 56,  xp: 18, unlockLevel: 1 },
  // Materials (Stilt Barn)
  bamboo:            { id: 'bamboo',            name: 'Bamboo',              icon: '🎋', category: 'material', sell: 20,  xp: 6,  buyCost: 10, unlockLevel: 1 },
  rice_flour:        { id: 'rice_flour',        name: 'Rice Flour',          icon: '🥡', category: 'material', sell: 52,  xp: 16, unlockLevel: 1 },
  palm_sugar:        { id: 'palm_sugar',        name: 'Palm Sugar',          icon: '🍯', category: 'material', sell: 72,  xp: 22, unlockLevel: 1 },
  // Crafted village goods (Stilt Barn)
  mango_sticky_rice: { id: 'mango_sticky_rice', name: 'Sticky Rice w/ Mango',icon: '🍚', category: 'crafted',  sell: 145, xp: 36, unlockLevel: 2 },
  chili_paste:       { id: 'chili_paste',       name: 'Chili Paste',         icon: '🫙', category: 'crafted',  sell: 118, xp: 30, unlockLevel: 1 },
  coconut_sweets:    { id: 'coconut_sweets',    name: 'Coconut Sweets',      icon: '🍬', category: 'crafted',  sell: 155, xp: 38, unlockLevel: 2 },
  bamboo_basket:     { id: 'bamboo_basket',     name: 'Bamboo Basket',       icon: '🧺', category: 'crafted',  sell: 95,  xp: 25, unlockLevel: 1 },
  lemongrass_tea:    { id: 'lemongrass_tea',    name: 'Lemongrass Tea',      icon: '🍵', category: 'crafted',  sell: 132, xp: 32, unlockLevel: 1 },
  fresh_butter:      { id: 'fresh_butter',      name: 'Fresh Butter',        icon: '🧈', category: 'crafted',  sell: 165, xp: 40, unlockLevel: 1 },
  mango_lassi:       { id: 'mango_lassi',       name: 'Mango Lassi',         icon: '🥤', category: 'crafted',  sell: 185, xp: 44, unlockLevel: 2 }
};

const RECIPES = {
  mill_flour:          { id: 'mill_flour',          name: 'Rice Flour',           building: 'rice_mill',       ingredients: { sticky_rice: 2 },                       output: 'rice_flour',        outputCount: 1, sec: 18, unlockLevel: 1 },
  boil_sugar:          { id: 'boil_sugar',          name: 'Palm Sugar',           building: 'sugar_boiler',    ingredients: { sugar_palm: 2 },                        output: 'palm_sugar',        outputCount: 1, sec: 24, unlockLevel: 1 },
  cook_mango_rice:     { id: 'cook_mango_rice',     name: 'Sticky Rice w/ Mango', building: 'village_kitchen', ingredients: { sticky_rice: 2, mango: 1, coconut: 1 }, output: 'mango_sticky_rice', outputCount: 1, sec: 30, unlockLevel: 2 },
  cook_chili_paste:    { id: 'cook_chili_paste',    name: 'Chili Paste',          building: 'village_kitchen', ingredients: { chili: 2, lemongrass: 1 },              output: 'chili_paste',       outputCount: 1, sec: 22, unlockLevel: 1 },
  cook_coconut_sweets: { id: 'cook_coconut_sweets', name: 'Coconut Sweets',       building: 'village_kitchen', ingredients: { coconut: 2, palm_sugar: 1 },            output: 'coconut_sweets',    outputCount: 1, sec: 28, unlockLevel: 2 },
  weave_basket:        { id: 'weave_basket',        name: 'Bamboo Basket',        building: 'bamboo_workshop', ingredients: { bamboo: 2 },                            output: 'bamboo_basket',     outputCount: 1, sec: 20, unlockLevel: 1 },
  brew_tea:            { id: 'brew_tea',            name: 'Lemongrass Tea',       building: 'tea_house',       ingredients: { lemongrass: 2, palm_sugar: 1 },         output: 'lemongrass_tea',    outputCount: 1, sec: 22, unlockLevel: 1 },
  churn_butter:        { id: 'churn_butter',        name: 'Fresh Butter',         building: 'dairy_press',     ingredients: { buffalo_milk: 2 },                      output: 'fresh_butter',      outputCount: 1, sec: 28, unlockLevel: 1 },
  blend_lassi:         { id: 'blend_lassi',         name: 'Mango Lassi',          building: 'dairy_press',     ingredients: { buffalo_milk: 1, mango: 1 },            output: 'mango_lassi',       outputCount: 1, sec: 24, unlockLevel: 2 }
};

const ALL_ITEMS = { ...CROPS, ...GOODS };

const VILLAGERS = [
  'Bopha (Lotus Seller)',
  'Sokha (Market Elder)',
  'Dara (Rice Farmer)',
  'Rith (Mekong Angler)',
  'Chann (Village Chef)',
  'Vanna (Bamboo Weaver)',
  'Mony (Terrace Keeper)',
  'Srey (Orchard Tender)',
  'Kosal (Bamboo Cutter)',
  'Nita (North Market)',
  'Pich (Highland Elder)'
];

function isGranaryItem(itemId) { return Boolean(CROPS[itemId]); }
function getGranaryUsed(farm) {
  let sum = 0;
  for (const [k, v] of Object.entries(farm.barn || {})) if (isGranaryItem(k)) sum += Number(v) || 0;
  return sum;
}
function getBarnUsed(farm) {
  let sum = 0;
  for (const [k, v] of Object.entries(farm.barn || {})) if (!isGranaryItem(k) && ALL_ITEMS[k]) sum += Number(v) || 0;
  return sum;
}
function canStore(farm, itemId, qty) {
  if (isGranaryItem(itemId)) return getGranaryUsed(farm) + qty <= (farm.granaryCapacity || 60);
  return getBarnUsed(farm) + qty <= (farm.barnCapacity || 60);
}
function hasIngredients(farm, ingredients) {
  for (const [k, q] of Object.entries(ingredients)) if ((farm.barn[k] || 0) < q) return false;
  return true;
}
function deductIngredients(farm, ingredients) {
  for (const [k, q] of Object.entries(ingredients)) farm.barn[k] = Math.max(0, (farm.barn[k] || 0) - q);
}

function makeOrder(level = 1) {
  const pool = Object.values(ALL_ITEMS).filter(it => (it.unlockLevel || 1) <= level);
  const pick = pool[Math.floor(Math.random() * pool.length)] || CROPS.sticky_rice;
  const qty = 1 + Math.floor(Math.random() * Math.min(4, 1 + level));
  const base = (pick.sell || 20) * qty;
  return {
    id: 'o' + Date.now() + '_' + Math.floor(Math.random() * 10000),
    customer: VILLAGERS[Math.floor(Math.random() * VILLAGERS.length)],
    item: pick.id,
    qty,
    rewardCoins: Math.round(base * 1.4),
    rewardXp: Math.round(Math.max(8, pick.xp || 10) * qty * 1.25)
  };
}

function makeQuests() {
  return [
    { id: 'q1', title: 'Harvest 4 Sticky Rice',   target: 'sticky_rice', need: 4, have: 0, rewardCoins: 140, rewardXp: 40, rewardGems: 1, done: false },
    { id: 'q2', title: 'Catch 1 Mekong Fish',     target: 'river_fish',  need: 1, have: 0, rewardCoins: 130, rewardXp: 35, rewardGems: 1, done: false },
    { id: 'q3', title: 'Fulfill 1 Order Board',   target: 'order',       need: 1, have: 0, rewardCoins: 180, rewardXp: 50, rewardGems: 2, done: false }
  ];
}

function makeInitialFarm() {
  const now = Date.now();
  const starterCropList = ['sticky_rice', 'sugar_palm', 'chili', 'lemongrass', 'mango', 'coconut'];
  const plots = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      const idx = r * 6 + c;
      const planted = idx < 12;
      const cropId = starterCropList[idx % starterCropList.length];
      plots.push({
        id: `p${idx}`,
        x: -7.5 + c * 1.45,
        z: -1.5 + r * 1.45,
        crop: planted ? cropId : null,
        plantedAt: planted ? now - (idx % 2 === 0 ? 55000 : 7000) : 0,
        growSec: planted ? CROPS[cropId].growSec : 0
      });
    }
  }
  return {
    schemaVersion: 3,
    day: 1,
    coins: 650,
    gems: 25,
    xp: 0,
    level: 1,
    granaryCapacity: 60,
    barnCapacity: 60,
    barn: {
      sticky_rice: 8, sugar_palm: 4, mango: 2, coconut: 2, chili: 4, lemongrass: 4,
      bamboo: 6, rice_flour: 1, palm_sugar: 2,
      buffalo_milk: 2, chicken_egg: 2, duck_egg: 1, river_fish: 1,
      mango_sticky_rice: 0, chili_paste: 0, coconut_sweets: 0, bamboo_basket: 0,
      lemongrass_tea: 0, fresh_butter: 0, mango_lassi: 0
    },
    plots,
    machines: [
      { id: 'rice_mill',       type: 'rice_mill',       name: 'Rice Mill',               x: -5.8,  z: -6.8,  unlockedSlots: 2, maxSlots: 6, queue: [], ready: [] },
      { id: 'sugar_boiler',    type: 'sugar_boiler',    name: 'Sugar Palm Boiler',       x: -2.2,  z: -6.8,  unlockedSlots: 2, maxSlots: 6, queue: [], ready: [] },
      { id: 'village_kitchen', type: 'village_kitchen', name: 'Village Kitchen',         x:  1.4,  z: -6.8,  unlockedSlots: 2, maxSlots: 6, queue: [], ready: [] },
      { id: 'bamboo_workshop', type: 'bamboo_workshop', name: 'Bamboo Weaving Workshop', x:  4.9,  z: -6.8,  unlockedSlots: 2, maxSlots: 6, queue: [], ready: [] },
      { id: 'tea_house',       type: 'tea_house',       name: 'Lemongrass Tea House',    x: -14.8, z: -6.8,  unlockedSlots: 2, maxSlots: 6, queue: [], ready: [] },
      { id: 'dairy_press',     type: 'dairy_press',     name: 'Buffalo Dairy Press',     x:  8.6,  z: -6.8,  unlockedSlots: 2, maxSlots: 6, queue: [], ready: [] }
    ],
    animals: [
      { id: 'buf1', type: 'water_buffalo',  x: 5.5,  z: -2.4, fed: true,  readyAt: now - 1000 },
      { id: 'buf2', type: 'water_buffalo',  x: 8.2,  z: -1.8, fed: false, readyAt: 0 },
      { id: 'chk1', type: 'native_chicken', x: 6.4,  z:  1.2, fed: true,  readyAt: now - 1000 },
      { id: 'chk2', type: 'native_chicken', x: 8.9,  z:  1.9, fed: true,  readyAt: now + 15000 },
      { id: 'duk1', type: 'duck',           x: 7.4,  z:  2.7, fed: false, readyAt: 0 },
      { id: 'duk2', type: 'duck',           x: -18.5, z: 3.4, fed: true,  readyAt: now - 1000 }
    ],
    market: [
      { slot: 0, item: 'sticky_rice', qty: 3, price: 54, seller: 'Bopha (NPC)', ts: now },
      { slot: 1, item: 'chicken_egg', qty: 2, price: 72, seller: 'Dara (NPC)',  ts: now },
      { slot: 2, item: 'lemongrass_tea', qty: 1, price: 140, seller: 'Chann (NPC)', ts: now },
      { slot: 3, item: null, qty: 0, price: 0, seller: '' },
      { slot: 4, item: null, qty: 0, price: 0, seller: '' },
      { slot: 5, item: null, qty: 0, price: 0, seller: '' }
    ],
    quests: makeQuests(),
    orders: [makeOrder(1), makeOrder(1), makeOrder(1)],
    order: makeOrder(1),
    decor: [
      { id: 'd1', type: 'palm', x: -11.5, z: -8.5 },
      { id: 'd2', type: 'palm', x: -9.8,  z:  5.2 },
      { id: 'd3', type: 'palm', x:  11.4, z: -7.0 },
      { id: 'd4', type: 'palm', x:  10.6, z:  4.8 }
    ],
    stats: { harvested: 0, sold: 0, orders: 0, talked: 0, fished: 0, spins: 0 },
    lastSpinAt: 0,
    lastFishAt: 0,
    weather: 'sunny',
    weatherChangedAt: now,
    npcHearts: { mira: 1, rowan: 1, tessa: 1, finn: 1, chann: 1, vanna: 1, mony: 1, srey: 1, kosal: 1, nita: 1, pich: 1 },
    tuktukLeavingUntil: 0,
    chat: [{ sys: true, text: 'Welcome to Jomka v3! Explore the expanded valley, 6 workshops, 8 villagers & Mekong fishing pier.', ts: now }]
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
    if (!q.done && q.target === targetKey) q.have = Math.min(q.need, q.have + amt);
  }
}

function processMachineQueues(farm, now = Date.now()) {
  let changed = false;
  for (const mc of farm.machines) {
    if (!Array.isArray(mc.queue)) mc.queue = [];
    if (!Array.isArray(mc.ready)) mc.ready = [];
    while (mc.queue.length > 0) {
      const head = mc.queue[0];
      if (now < head.startAt + head.sec * 1000) break;
      mc.queue.shift();
      mc.ready.push({ item: head.output, count: head.outputCount || 1 });
      changed = true;
    }
  }
  return changed;
}

let rooms = new Map();
function loadRooms() {
  try {
    if (fs.existsSync(SAVE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SAVE_PATH, 'utf8'));
      for (const [code, farm] of Object.entries(raw)) {
        if (farm && farm.schemaVersion === 3) {
          processMachineQueues(farm, Date.now());
          rooms.set(code, farm);
        }
      }
      console.log(`[SAVE] Loaded ${rooms.size} v3 room(s).`);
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
  const key = String(code || 'JOMKA').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'JOMKA';
  if (!rooms.has(key)) rooms.set(key, makeInitialFarm());
  const farm = rooms.get(key);
  processMachineQueues(farm, Date.now());
  return { code: key, farm };
}
loadRooms();

const app = express();
app.use(express.static(PUBLIC_DIR, { maxAge: '5m' }));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'Jomka', schemaVersion: 3, rooms: rooms.size, playersOnline: clients.size }));
app.get('/api/catalog', (_req, res) => res.json({ crops: CROPS, goods: GOODS, recipes: RECIPES }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const clients = new Map();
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
  const { code: roomCode, farm } = getRoom(url.searchParams.get('room') || 'JOMKA');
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

  send(ws, { type: 'welcome', you: player, room: roomCode, farm, players: getRoomPlayers(roomCode), crops: CROPS, goods: GOODS, recipes: RECIPES });
  broadcastRoom(roomCode, { type: 'players', players: getRoomPlayers(roomCode) }, id);
  farm.chat.push({ sys: true, text: `${player.name} joined room ${roomCode}!`, ts: Date.now() });
  if (farm.chat.length > 40) farm.chat.shift();
  broadcastRoom(roomCode, { type: 'chat', chat: farm.chat });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    const now = Date.now();
    processMachineQueues(farm, now);

    switch (m.type) {
      case 'profile':
        if (typeof m.name === 'string' && m.name.trim()) player.name = m.name.trim().slice(0, 18);
        broadcastRoom(roomCode, { type: 'players', players: getRoomPlayers(roomCode) });
        break;
      case 'move':
        player.x = Number(m.x) || 0; player.z = Number(m.z) || 0;
        player.yaw = Number(m.yaw) || 0; player.anim = String(m.anim || 'Idle').slice(0, 16);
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
        farm.coins -= crop.seedCost; p.crop = crop.id; p.plantedAt = now; p.growSec = crop.growSec;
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
        if (!canStore(farm, crop.id, 2)) return send(ws, { type: 'toast', text: 'Granary (Silo) is full! Upgrade or sell crops.' });
        p.crop = null; p.plantedAt = 0;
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
        let count = 0, totalXp = 0, full = false;
        for (const p of farm.plots) {
          if (p.crop && ((now - p.plantedAt) / 1000) * speedMult >= p.growSec) {
            const crop = CROPS[p.crop];
            if (!canStore(farm, crop.id, 2)) { full = true; break; }
            p.crop = null; p.plantedAt = 0;
            farm.barn[crop.id] = (farm.barn[crop.id] || 0) + 2;
            farm.stats.harvested += 2;
            tickQuest(farm, crop.id, 2);
            totalXp += crop.xp; count += 1;
          }
        }
        if (full && count === 0) return send(ws, { type: 'toast', text: 'Granary (Silo) is full! Upgrade or sell crops.' });
        if (count === 0) return;
        const leveled = addXp(farm, totalXp);
        saveRooms();
        pushState(roomCode, { kind: 'harvest', x: -3.5, z: 0.5, icon: '🌾', text: `Harvested ${count} plots! +${totalXp}XP`, leveled });
        break;
      }
      case 'fish': {
        const cd = 10000;
        if (now - (farm.lastFishAt || 0) < cd) {
          const left = Math.ceil((cd - (now - farm.lastFishAt)) / 1000);
          return send(ws, { type: 'toast', text: `Fish are biting again in ${left}s!` });
        }
        if (!canStore(farm, 'river_fish', 1)) return send(ws, { type: 'toast', text: 'Stilt Barn is full!' });
        farm.lastFishAt = now;
        const bonusCoins = 22 + Math.floor(Math.random() * 28);
        farm.barn.river_fish = (farm.barn.river_fish || 0) + 1;
        farm.coins += bonusCoins;
        farm.stats.fished = (farm.stats.fished || 0) + 1;
        tickQuest(farm, 'river_fish', 1);
        const leveled = addXp(farm, 18);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: -6.5, z: 10.6, icon: '🐟', text: `+1🐟 +${bonusCoins}🪙`, leveled });
        break;
      }
      case 'lucky_spin': {
        const cd = 30000;
        if (now - (farm.lastSpinAt || 0) < cd) {
          const left = Math.ceil((cd - (now - farm.lastSpinAt)) / 1000);
          return send(ws, { type: 'toast', text: `Lucky Wheel recharges in ${left}s!` });
        }
        farm.lastSpinAt = now;
        farm.stats.spins = (farm.stats.spins || 0) + 1;
        const prizes = [
          { text: '+120 Riel!', apply: () => { farm.coins += 120; } },
          { text: '+2 Gems!',   apply: () => { farm.gems += 2; } },
          { text: '+2 Mango!',  apply: () => { if (canStore(farm, 'mango', 2)) farm.barn.mango = (farm.barn.mango || 0) + 2; else farm.coins += 80; } },
          { text: '+200 Riel!', apply: () => { farm.coins += 200; } },
          { text: '+2 Bamboo!', apply: () => { if (canStore(farm, 'bamboo', 2)) farm.barn.bamboo = (farm.barn.bamboo || 0) + 2; else farm.coins += 40; } },
          { text: '+1 Lassi!',  apply: () => { if (canStore(farm, 'mango_lassi', 1)) farm.barn.mango_lassi = (farm.barn.mango_lassi || 0) + 1; else farm.coins += 150; } }
        ];
        const win = prizes[Math.floor(Math.random() * prizes.length)];
        win.apply();
        const leveled = addXp(farm, 22);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 22.5, z: -1.0, icon: '🎡', text: `Won ${win.text}`, leveled });
        break;
      }
      case 'upgrade_storage': {
        const kind = m.storage === 'granary' ? 'granary' : 'barn';
        const cost = kind === 'granary' ? 120 : 140;
        if (farm.coins < cost) return send(ws, { type: 'toast', text: `Need ${cost} Riel to upgrade!` });
        farm.coins -= cost;
        if (kind === 'granary') farm.granaryCapacity = (farm.granaryCapacity || 60) + 25;
        else farm.barnCapacity = (farm.barnCapacity || 60) + 25;
        saveRooms();
        pushState(roomCode, { kind: 'build', x: -10.2, z: -5.8, icon: kind === 'granary' ? '🌾' : '🏚️', text: `${kind === 'granary' ? 'Granary' : 'Stilt Barn'} +25!` });
        break;
      }
      case 'buy_material': {
        const it = GOODS[m.item];
        const qty = Math.max(1, Math.min(10, Number(m.qty) || 1));
        if (!it || !it.buyCost) return;
        const cost = it.buyCost * qty;
        if (farm.coins < cost) return send(ws, { type: 'toast', text: `Need ${cost} Riel!` });
        if (!canStore(farm, it.id, qty)) return send(ws, { type: 'toast', text: 'Stilt Barn is full!' });
        farm.coins -= cost;
        farm.barn[it.id] = (farm.barn[it.id] || 0) + qty;
        saveRooms();
        pushState(roomCode, { kind: 'build', x: 4.9, z: -6.8, icon: it.icon, text: `+${qty} ${it.name}` });
        break;
      }
      case 'npc_gift': {
        const nid = String(m.npcId || '');
        if (!farm.npcHearts) farm.npcHearts = {};
        farm.npcHearts[nid] = Math.min(5, (farm.npcHearts[nid] || 1) + 1);
        farm.stats.talked = (farm.stats.talked || 0) + 1;
        const leveled = addXp(farm, 12);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 0, z: 0, icon: '❤️', text: '+1 Heart · +12XP', leveled });
        break;
      }
      case 'set_weather': {
        const allowed = ['sunny', 'cloudy', 'sunset', 'rainy'];
        if (!allowed.includes(m.weather)) return;
        farm.weather = m.weather; farm.weatherChangedAt = now;
        saveRooms(); pushState(roomCode);
        break;
      }
      case 'buy_plot': {
        const cost = 150 + Math.max(0, farm.plots.length - 24) * 65;
        if (farm.coins < cost || farm.plots.length >= 48) return send(ws, { type: 'toast', text: farm.plots.length >= 48 ? 'Max 48 plots reached!' : `Need ${cost} Riel!` });
        farm.coins -= cost;
        const idx = farm.plots.length;
        const c = idx % 8, r = Math.floor(idx / 8);
        const px = idx < 36 ? -7.5 + (idx % 6) * 1.45 : -24.0 + c * 1.45;
        const pz = idx < 36 ? -1.5 + Math.floor(idx / 6) * 1.45 : -7.0 + (r - 4) * 1.45;
        farm.plots.push({ id: `p${idx}`, x: px, z: pz, crop: null, plantedAt: 0, growSec: 0 });
        saveRooms();
        pushState(roomCode, { kind: 'build', x: px, z: pz, icon: '🌱', text: 'New Plot!' });
        break;
      }
      case 'machine_enqueue': {
        const mc = farm.machines.find(x => x.id === m.machineId);
        const rec = RECIPES[m.recipeId];
        if (!mc || !rec || rec.building !== mc.type) return;
        if (farm.level < rec.unlockLevel) return send(ws, { type: 'toast', text: `Unlocks at Lv.${rec.unlockLevel}!` });
        if (mc.queue.length >= mc.unlockedSlots) return send(ws, { type: 'toast', text: `Queue full (${mc.unlockedSlots}/${mc.unlockedSlots})! Unlock a slot.` });
        if (!hasIngredients(farm, rec.ingredients)) return send(ws, { type: 'toast', text: 'Missing ingredients!' });
        deductIngredients(farm, rec.ingredients);
        const startAt = mc.queue.length > 0 ? mc.queue[mc.queue.length - 1].startAt + mc.queue[mc.queue.length - 1].sec * 1000 : now;
        mc.queue.push({ recipeId: rec.id, output: rec.output, outputCount: rec.outputCount, startAt, sec: rec.sec });
        saveRooms();
        pushState(roomCode, { kind: 'plant', x: mc.x, z: mc.z, icon: GOODS[rec.output].icon, text: `Queued ${rec.name}` });
        break;
      }
      case 'machine_collect': {
        const mc = farm.machines.find(x => x.id === m.machineId);
        if (!mc || mc.ready.length === 0) return;
        const entry = mc.ready[0];
        const g = GOODS[entry.item];
        if (!g || !canStore(farm, g.id, entry.count)) return send(ws, { type: 'toast', text: 'Stilt Barn is full!' });
        mc.ready.shift();
        farm.barn[g.id] = (farm.barn[g.id] || 0) + entry.count;
        const leveled = addXp(farm, g.xp * entry.count);
        saveRooms();
        pushState(roomCode, { kind: 'harvest', x: mc.x, z: mc.z, icon: g.icon, text: `+${entry.count} ${g.name}`, leveled });
        break;
      }
      case 'machine_unlock_slot': {
        const mc = farm.machines.find(x => x.id === m.machineId);
        if (!mc || mc.unlockedSlots >= mc.maxSlots) return;
        const cost = 100 + (mc.unlockedSlots - 2) * 60;
        if (farm.coins < cost) return send(ws, { type: 'toast', text: `Need ${cost} Riel for extra slot!` });
        farm.coins -= cost; mc.unlockedSlots += 1;
        saveRooms();
        pushState(roomCode, { kind: 'build', x: mc.x, z: mc.z, icon: '🔓', text: `Slot ${mc.unlockedSlots} unlocked!` });
        break;
      }
      case 'animal_interact': {
        const a = farm.animals.find(x => x.id === m.animalId);
        if (!a) return;
        const g = a.type === 'water_buffalo' ? GOODS.buffalo_milk : a.type === 'duck' ? GOODS.duck_egg : GOODS.chicken_egg;
        if (!a.fed) {
          if ((farm.barn[g.feed] || 0) < 1) return send(ws, { type: 'toast', text: `Need 1 ${ALL_ITEMS[g.feed].name} to feed!` });
          farm.barn[g.feed] -= 1; a.fed = true; a.readyAt = now + g.sec * 1000;
          saveRooms();
          pushState(roomCode, { kind: 'plant', x: a.x, z: a.z, icon: ALL_ITEMS[g.feed].icon, text: `Fed! ${g.icon} in ${g.sec}s` });
        } else if (now >= a.readyAt) {
          if (!canStore(farm, g.id, 1)) return send(ws, { type: 'toast', text: 'Stilt Barn is full!' });
          farm.barn[g.id] = (farm.barn[g.id] || 0) + 1; a.fed = false; a.readyAt = 0;
          tickQuest(farm, g.id, 1);
          const leveled = addXp(farm, g.xp);
          saveRooms();
          pushState(roomCode, { kind: 'harvest', x: a.x, z: a.z, icon: g.icon, text: `+1 ${g.name}`, leveled });
        }
        break;
      }
      case 'buy_animal': {
        const map = { water_buffalo: 220, native_chicken: 120, duck: 160 };
        const iconMap = { water_buffalo: '🐃', native_chicken: '🐔', duck: '🦆' };
        const kind = m.animal in map ? m.animal : 'native_chicken';
        const cost = map[kind];
        if (farm.coins < cost || farm.animals.length >= 20) return send(ws, { type: 'toast', text: farm.animals.length >= 20 ? 'Max 20 animals!' : `Need ${cost} Riel!` });
        farm.coins -= cost;
        const x = 5.0 + Math.random() * 5.0, z = -3.0 + Math.random() * 5.8;
        farm.animals.push({ id: kind + Date.now(), type: kind, x, z, fed: false, readyAt: 0 });
        saveRooms();
        pushState(roomCode, { kind: 'build', x, z, icon: iconMap[kind], text: `New ${kind.replace('_', ' ')}!` });
        break;
      }
      case 'buy_decor': {
        const kinds = { palm: { cost: 80, icon: '🌴', name: 'Palm' }, bush: { cost: 50, icon: '🌺', name: 'Flower Bush' }, hay: { cost: 40, icon: '🌾', name: 'Hay Bale' } };
        const dType = m.decorType in kinds ? m.decorType : 'palm';
        const cfg = kinds[dType];
        if (farm.coins < cfg.cost) return send(ws, { type: 'toast', text: `Need ${cfg.cost} Riel!` });
        farm.coins -= cfg.cost;
        const x = -28 + Math.random() * 70, z = -22 + Math.random() * 28;
        farm.decor.push({ id: 'd' + Date.now(), type: dType, x, z });
        saveRooms();
        pushState(roomCode, { kind: 'build', x, z, icon: cfg.icon, text: `New ${cfg.name}!` });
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
        tickQuest(farm, 'sell', 1); farm.stats.sold += 1;
        saveRooms();
        pushState(roomCode, { kind: 'sell', x: 5.5, z: 5.6, icon: item.icon, text: `Listed ${qty}× ${item.icon}` });
        break;
      }
      case 'market_buy': {
        const slot = farm.market.find(s => s.slot === Number(m.slot));
        if (!slot || !slot.item) return;
        if (slot.seller !== player.name && farm.coins < slot.price) return send(ws, { type: 'toast', text: `Need ${slot.price} Riel!` });
        if (slot.seller === player.name) farm.coins += slot.price;
        else {
          if (!canStore(farm, slot.item, slot.qty)) return send(ws, { type: 'toast', text: 'Storage is full!' });
          farm.barn[slot.item] = (farm.barn[slot.item] || 0) + slot.qty;
        }
        const ic = ALL_ITEMS[slot.item].icon;
        slot.item = null; slot.qty = 0; slot.price = 0; slot.seller = '';
        addXp(farm, 15);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 5.5, z: 5.6, icon: ic, text: 'Sold! +🪙' });
        break;
      }
      case 'quick_sell': {
        const item = ALL_ITEMS[m.item];
        const qty = Math.max(1, Number(m.qty) || 1);
        if (!item || (farm.barn[item.id] || 0) < qty) return;
        farm.barn[item.id] -= qty;
        const gain = item.sell * qty; farm.coins += gain;
        tickQuest(farm, 'sell', 1); farm.stats.sold += 1; addXp(farm, 6 * qty);
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: 5.5, z: 5.6, icon: '🪙', text: `+${gain} Riel!` });
        break;
      }
      case 'claim_quest': {
        const q = farm.quests.find(x => x.id === m.questId);
        if (!q || q.done || q.have < q.need) return;
        q.done = true; farm.coins += q.rewardCoins; farm.gems += q.rewardGems;
        const leveled = addXp(farm, q.rewardXp);
        if (farm.quests.every(x => x.done)) { farm.day += 1; farm.quests = makeQuests(); }
        saveRooms();
        pushState(roomCode, { kind: 'coin', x: -1.5, z: 5.2, icon: '📜', text: `+${q.rewardCoins}🪙 +${q.rewardGems}💎`, leveled });
        break;
      }
      case 'fulfill_order': {
        if (typeof m.orderId === 'string' && Array.isArray(farm.orders)) {
          const idx = farm.orders.findIndex(x => x.id === m.orderId);
          if (idx === -1) return;
          const o = farm.orders[idx];
          if ((farm.barn[o.item] || 0) < o.qty) return send(ws, { type: 'toast', text: `Need ${o.qty} ${ALL_ITEMS[o.item].name}!` });
          farm.barn[o.item] -= o.qty; farm.coins += o.rewardCoins; farm.stats.orders += 1;
          tickQuest(farm, 'order', 1);
          const leveled = addXp(farm, o.rewardXp);
          farm.tuktukLeavingUntil = now + 5200;
          const gain = o.rewardCoins; farm.orders[idx] = makeOrder(farm.level);
          saveRooms();
          pushState(roomCode, { kind: 'tuktuk', x: 0, z: 7.2, icon: '🚚', text: `Order Done! +${gain}🪙`, leveled });
          return;
        }
        const o = farm.order;
        if (!o || (farm.barn[o.item] || 0) < o.qty) return send(ws, { type: 'toast', text: `Need ${o.qty} ${ALL_ITEMS[o.item].name}!` });
        farm.barn[o.item] -= o.qty; farm.coins += o.rewardCoins; farm.stats.orders += 1;
        tickQuest(farm, 'order', 1);
        const leveled = addXp(farm, o.rewardXp);
        farm.tuktukLeavingUntil = now + 5200;
        const gain = o.rewardCoins; farm.order = makeOrder(farm.level);
        saveRooms();
        pushState(roomCode, { kind: 'tuktuk', x: 0, z: 7.2, icon: '🚚', text: `Delivered! +${gain}🪙`, leveled });
        break;
      }
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    broadcastRoom(roomCode, { type: 'players', players: getRoomPlayers(roomCode) });
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, farm] of rooms) {
    let changed = processMachineQueues(farm, now);
    if (now - (farm.weatherChangedAt || 0) > 105000) {
      const order = ['sunny', 'cloudy', 'sunset', 'rainy'];
      farm.weather = order[(order.indexOf(farm.weather || 'sunny') + 1) % order.length];
      farm.weatherChangedAt = now;
      changed = true;
    }
    if (changed) { saveRooms(); pushState(code); }
  }
}, 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🌾 Jomka v3 live on http://localhost:${PORT}`);
});
