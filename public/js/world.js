window.FS = window.FS || {};

FS.World = (function () {
  const C = FS.CONFIG;

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function makeTile(x, y, base = 'grass') {
    return {
      x, y, base,
      tilled: false,
      greenhouse: false,
      moisture: 34 + Math.floor(Math.random() * 14),
      n: 50 + Math.floor(Math.random() * 14),
      p: 50 + Math.floor(Math.random() * 14),
      k: 50 + Math.floor(Math.random() * 14),
      organic: 46 + Math.floor(Math.random() * 14),
      ph: Number((6.3 + (Math.random() - 0.5) * 0.7).toFixed(1)),
      lastCrop: null,
      lastCropRole: null,
      mulched: 0,
      weed: false,
      pest: 0,
      stone: false,
      tree: null,
      wildflower: null,
      crop: null,
      struct: null
    };
  }

  function createInitialState() {
    const tiles = [];
    for (let y = 0; y < C.MAP_H; y++) {
      const row = [];
      for (let x = 0; x < C.MAP_W; x++) row.push(makeTile(x, y, 'grass'));
      tiles.push(row);
    }

    // --- 1. HOMESTEAD STILT HOUSE (West/North: x 5..7, y 5..6) ---
    for (let y = 5; y <= 6; y++) for (let x = 5; x <= 7; x++) tiles[y][x].base = 'cottage';

    // --- 2. EXPANDED KAMPONG VILLAGE (East: x 28..44, y 6..18) ---
    for (let y = 11; y <= 16; y++) for (let x = 31; x <= 39; x++) tiles[y][x].base = 'plaza';
    tiles[13][35].base = 'fountain';
    for (let y = 7; y <= 9; y++) for (let x = 33; x <= 37; x++) tiles[y][x].base = 'market';
    for (let y = 7; y <= 8; y++) for (let x = 28; x <= 30; x++) tiles[y][x].base = 'house_mira';
    for (let y = 8; y <= 9; y++) for (let x = 40; x <= 42; x++) tiles[y][x].base = 'house_inn';
    for (let y = 15; y <= 16; y++) for (let x = 40; x <= 42; x++) tiles[y][x].base = 'house_tessa';

    // --- 3. LATERITE ROADS & PATHWAYS ACROSS 48x36 VALLEY ---
    for (let x = 6; x <= 40; x++) if (tiles[9][x].base === 'grass') tiles[9][x].base = 'path';
    for (let x = 6; x <= 39; x++) if (tiles[13][x].base === 'grass') tiles[13][x].base = 'path';
    for (let x = 18; x <= 35; x++) if (tiles[17][x].base === 'grass') tiles[17][x].base = 'path';
    for (let y = 6; y <= 27; y++) if (tiles[y][24].base === 'grass') tiles[y][24].base = 'path';
    for (let y = 6; y <= 24; y++) if (tiles[y][7].base === 'grass') tiles[y][7].base = 'path';
    for (let y = 10; y <= 15; y++) if (tiles[y][35].base === 'grass') tiles[y][35].base = 'plaza';

    // --- 4. WIDE MEKONG RIVER (y 28..35) + WOODEN BRIDGE + SOUTH FISHING PIER ---
    for (let y = 28; y < C.MAP_H; y++) {
      for (let x = 0; x < C.MAP_W; x++) {
        if (y === 28 && (x < 5 || (x > 13 && x < 20) || (x > 33 && x < 39) || x > 43)) continue;
        tiles[y][x].base = 'water';
        tiles[y][x].moisture = 100;
      }
    }
    // Deep South Fishing Pier
    for (let y = 27; y <= 31; y++) {
      tiles[y][24].base = 'dock';
      tiles[y][25].base = 'dock';
    }
    // Wooden Arch Bridge walkway on West-Center
    for (let y = 27; y <= 31; y++) {
      tiles[y][16].base = 'dock';
      tiles[y][17].base = 'dock';
    }

    // --- 5. HOMESTEAD POND + EAST SACRED LOTUS SANCTUARY ---
    [[19,17],[20,17],[21,17],[19,18],[20,18],[21,18],[19,19],[20,19],[21,19]].forEach(([x,y]) => {
      tiles[y][x].base = 'water'; tiles[y][x].moisture = 100;
    });
    tiles[18][18].base = 'dock';
    for (let y = 19; y <= 23; y++) for (let x = 33; x <= 38; x++) {
      tiles[y][x].base = 'water'; tiles[y][x].moisture = 100;
    }
    tiles[21][32].base = 'dock';

    // --- 6. STARTER INFRASTRUCTURE & TERRACED RICE PADDIES ---
    tiles[6][10].struct = { id: 'solar' };
    tiles[6][12].struct = { id: 'windmill', job: null, ready: null };
    tiles[6][14].struct = { id: 'composter', job: null, ready: null };
    tiles[6][16].struct = { id: 'vat', job: null, ready: null };
    tiles[6][18].struct = { id: 'cheese', job: null, ready: null };

    tiles[11][12].struct = { id: 'sprinkler' };
    const starterCrops = [
      { x: 10, y: 10, id: 'strawberry', progress: 1.0, moisture: 82 },
      { x: 11, y: 10, id: 'strawberry', progress: 1.0, moisture: 84 },
      { x: 12, y: 10, id: 'wheat',      progress: 1.0, moisture: 84 },
      { x: 13, y: 10, id: 'wheat',      progress: 1.0, moisture: 84 },
      { x: 14, y: 10, id: 'wheat',      progress: 0.9, moisture: 82 },
      { x: 10, y: 11, id: 'wheat',      progress: 0.85, moisture: 78 },
      { x: 11, y: 11, id: 'sunflower',  progress: 1.0, moisture: 80 },
      { x: 13, y: 11, id: 'clover',     progress: 0.92, moisture: 78 },
      { x: 14, y: 11, id: 'carrot',     progress: 0.65, moisture: 75 },
      { x: 11, y: 12, id: 'lavender',   progress: 0.9,  moisture: 74 },
      { x: 12, y: 12, id: 'wheat',      progress: 1.0,  moisture: 82 },
      { x: 13, y: 12, id: 'sunflower',  progress: 0.95, moisture: 80 }
    ];
    starterCrops.forEach(sc => {
      const t = tiles[sc.y][sc.x];
      t.tilled = true; t.moisture = sc.moisture; t.organic = 68; t.mulched = 2;
      t.crop = { id: sc.id, progress: sc.progress, health: 100, regrow: false, daysOld: 2, rotationBonus: 1 };
    });
    for (let x = 16; x <= 20; x++) {
      for (let y = 10; y <= 12; y++) {
        tiles[y][x].tilled = true;
        tiles[y][x].moisture = 52;
      }
    }
    tiles[10][21].struct = { id: 'hive', honeyProgress: 0.8, ready: null };
    tiles[12][21].struct = { id: 'scarecrow' };
    tiles[10][18].greenhouse = true;
    tiles[11][18].greenhouse = true;

    // Scenic Cambodian Sugar Palms & Banana Groves framing the huge 48x36 valley!
    const treeSpots = [];
    for (let x = 1; x < C.MAP_W - 1; x += 3) {
      treeSpots.push([x, 1, x % 6 === 0 ? 'blossom' : 'pine']);
      if (x < 26 || x > 42) treeSpots.push([x + 1, 2, 'oak']);
    }
    for (let y = 3; y < 27; y += 3) {
      treeSpots.push([1, y, y % 6 === 0 ? 'blossom' : 'pine']);
      treeSpots.push([2, y + 1, 'oak']);
      treeSpots.push([46, y, y % 6 === 0 ? 'blossom' : 'pine']);
      treeSpots.push([45, y + 1, 'oak']);
    }
    // Western Sugar Palm Orchard
    for (let y = 18; y <= 25; y += 3) for (let x = 4; x <= 10; x += 3) treeSpots.push([x, y, (x + y) % 2 === 0 ? 'pine' : 'blossom']);
    // Village & Lotus Sanctuary framing
    treeSpots.push([27, 10, 'blossom'], [39, 18, 'blossom'], [31, 22, 'blossom'], [39, 23, 'pine'], [22, 24, 'pine'], [13, 25, 'oak'], [29, 25, 'blossom']);
    treeSpots.forEach(([x, y, kind]) => {
      if (inBounds(x, y)) {
        const t = tiles[y][x];
        if (t.base === 'grass' && !t.struct && !t.tilled) t.tree = kind;
      }
    });

    // Natural weeds, laterite stones & wildflowers
    [[9,15],[15,16],[12,23],[6,22],[28,22],[32,25],[42,20],[40,24],[19,24],[25,21]].forEach(([x,y]) => {
      const t = getTile({ tiles }, x, y);
      if (t && t.base === 'grass' && !t.struct && !t.tree && !t.tilled) t.weed = true;
    });
    [[5,24],[10,25],[22,22],[29,24],[41,22],[43,19],[25,5]].forEach(([x,y]) => {
      const t = getTile({ tiles }, x, y);
      if (t && t.base === 'grass' && !t.struct && !t.tree && !t.tilled) { t.weed = false; t.stone = true; }
    });
    const flColors = ['#f9a8d4', '#fde047', '#ffffff', '#c4b5fd', '#fca5a5'];
    for (let i = 0; i < 120; i++) {
      const rx = Math.floor(rand(2, C.MAP_W - 2)), ry = Math.floor(rand(3, 26));
      const t = tiles[ry][rx];
      if (t.base === 'grass' && !t.tilled && !t.struct && !t.tree && !t.stone && !t.weed) t.wildflower = pick(flColors);
    }

    // Expanded Livestock Herd in Sunlit Pasture
    const animals = [
      { id: 'a1', type: 'chicken', x: 10.4, y: 17.2, tx: 11.2, ty: 17.5, dir: 1, hunger: 20, happiness: 86, petted: false, productReady: 'egg', bob: 0, wait: 1.4 },
      { id: 'a2', type: 'chicken', x: 12.6, y: 19.8, tx: 11.9, ty: 19.2, dir: -1, hunger: 24, happiness: 80, petted: false, productReady: null, bob: 1.8, wait: 2.0 },
      { id: 'a3', type: 'cow',     x: 11.2, y: 19.2, tx: 13.0, ty: 19.0, dir: 1, hunger: 28, happiness: 84, petted: false, productReady: 'milk', bob: 0.6, wait: 2.6 },
      { id: 'a4', type: 'cow',     x: 14.5, y: 21.0, tx: 15.8, ty: 20.4, dir: -1, hunger: 22, happiness: 85, petted: false, productReady: null, bob: 1.1, wait: 2.9 },
      { id: 'a5', type: 'sheep',   x: 15.2, y: 18.4, tx: 14.0, ty: 19.0, dir: -1, hunger: 22, happiness: 82, petted: false, productReady: 'wool', bob: 1.2, wait: 2.2 }
    ];

    // Village NPCs
    const npcs = C.NPCS.map(n => ({
      id: n.id,
      x: n.home.x, y: n.home.y,
      wpIndex: 0, wait: rand(1.5, 4.0),
      yaw: 0, walking: false, walkPhase: Math.random() * 6,
      friendship: 1 // hearts 1..5
    }));

    // Market prices + 7-day history + Hot Item!
    const market = {};
    [...Object.keys(C.CROPS), ...Object.keys(C.ITEMS)].forEach(id => {
      const history = [];
      let v = 0.92 + Math.random() * 0.2;
      for (let d = 0; d < 7; d++) {
        v = clamp(v + (Math.random() - 0.5) * 0.22, 0.74, 1.42);
        history.push(Number(v.toFixed(2)));
      }
      market[id] = { mult: history[history.length - 1], history };
    });
    const hotItem = pickHotItem(market);

    const state = {
      version: 2,
      day: 1,
      seasonIndex: 0,
      year: 1,
      timeMin: 7 * 60 + 45,
      speed: 1,
      weather: 'sunny',
      tomorrowWeather: 'rainy',
      forecast: ['rainy', 'dewy', 'sunny'],
      hotItem,
      money: 380,
      xp: 25,
      level: 1,
      levelXp: 0,
      maxStamina: 100,
      stamina: 100,
      waterLevel: 16,
      combo: 0,
      comboTimer: 0,
      questStreak: 0,
      selectedTool: 'hand',
      selectedSeed: 'strawberry',
      lens: 'normal',
      camMode: 'thirdperson', // 'thirdperson' | 'orbit' | 'free'
      placingBuild: null,
      farmer: { x: 13.5, y: 13.5, z: 0, vz: 0, yaw: Math.PI, tx: null, ty: null, facingX: 0, facingY: 1, walking: false, swing: 0, walkPhase: 0 },
      tools: { hoe: 1, water: 1, scythe: 1 },
      techs: {},
      seeds: {
        strawberry: 5, wheat: 6, clover: 4, carrot: 4, lavender: 3,
        tomato: 0, sunflower: 0, pumpkin: 0, frostberry: 0
      },
      inventory: {
        compost: 5, fiber: 4, stone: 3, wheat: 2
      },
      qualityBag: {},
      tiles,
      animals,
      npcs,
      drones: [],
      market,
      contracts: [],
      dayStats: { earned: 0, harvested: 0, crafted: 0, xpGained: 0, fishCaught: 0 },
      stats: { totalEarned: 0, totalHarvested: 0, daysPlayed: 0, crafted: 0, rotations: 0, contracts: 0, fishCaught: 0, animalsPetted: 0 },
      milestonesDone: {},
      nextEntityId: 20
    };

    state.contracts = generateDailyQuests(state);
    return state;
  }

  function pickHotItem(market) {
    const pool = ['strawberry', 'wheat', 'honey', 'flour', 'egg', 'milk', 'wool', 'perch', 'sunfish', 'trout', 'jam', 'cheese'];
    const id = pick(pool);
    if (market[id]) market[id].mult = 1.48;
    return id;
  }

  function migrateState(state) {
    if (!state || !state.tiles || state.tiles.length !== C.MAP_H || (state.tiles[0] && state.tiles[0].length !== C.MAP_W)) {
      // Upgrade seamlessly from old 20x14 map while preserving progression!
      const fresh = createInitialState();
      if (state) {
        fresh.money = Math.max(fresh.money, state.money || 0);
        fresh.xp = state.xp || 25;
        fresh.level = state.level || 1;
        fresh.levelXp = state.levelXp || 0;
        fresh.maxStamina = state.maxStamina || 100;
        fresh.techs = state.techs || {};
        fresh.tools = state.tools || fresh.tools;
        fresh.day = state.day || 1;
        fresh.seasonIndex = state.seasonIndex || 0;
        fresh.stats = Object.assign(fresh.stats, state.stats || {});
        fresh.milestonesDone = state.milestonesDone || {};
      }
      return fresh;
    }
    state.camMode = state.camMode || 'thirdperson';
    if (!state.npcs || !state.npcs.length) {
      state.npcs = C.NPCS.map(n => ({ id: n.id, x: n.home.x, y: n.home.y, wpIndex: 0, wait: 2, yaw: 0, walking: false, walkPhase: 0, friendship: 1 }));
    }
    state.hotItem = state.hotItem || pickHotItem(state.market || {});
    state.questStreak = state.questStreak || 0;
    state.stats = Object.assign({ totalEarned: 0, totalHarvested: 0, daysPlayed: 0, crafted: 0, rotations: 0, contracts: 0, fishCaught: 0, animalsPetted: 0 }, state.stats || {});
    return state;
  }

  function generateDailyQuests(state) {
    const season = getSeason(state).id;
    const seasonalCrops = Object.values(C.CROPS).filter(c => c.seasons.includes(season));
    const cPick = pick(seasonalCrops);
    const fPick = pick(C.FISH.filter(f => f.seasons.includes(season) && !f.nightOnly)) || C.FISH[0];
    const animalGood = pick(['egg', 'milk', 'wool', 'honey']);

    return [
      {
        id: 'dq_' + state.day + '_mira', npcId: 'mira', type: 'deliver',
        itemId: cPick.id, qty: Math.floor(rand(2, 4)),
        reward: Math.round(cPick.sellPrice * 4.2), xp: 38, done: false,
        title: `Mira's Fresh ${cPick.name}`,
        desc: `Bring ${cPick.name} for Willowbrook's morning bouquet & kitchen.`
      },
      {
        id: 'dq_' + state.day + '_finn', npcId: 'finn', type: 'deliver',
        itemId: fPick.id, qty: 1,
        reward: Math.round((C.ITEMS[fPick.id].sellPrice) * 2.4 + 45), xp: 45, done: false,
        title: `Finn's River Catch`,
        desc: `Catch 1 ${fPick.name} from the South Pier or Pond.`
      },
      {
        id: 'dq_' + state.day + '_rowan', npcId: 'rowan', type: 'deliver',
        itemId: animalGood, qty: animalGood === 'egg' ? 2 : 1,
        reward: Math.round(C.ITEMS[animalGood].sellPrice * 2.6 + 40), xp: 42, done: false,
        title: `Rowan's Pantry Order`,
        desc: `Deliver farm-fresh ${C.ITEMS[animalGood].name} to the Village Market.`
      }
    ];
  }

  function getLevelXpNeed(level) { return 60 + (level - 1) * 45; }
  function grantXp(state, amount) {
    state.xp += amount; state.levelXp += amount; state.dayStats.xpGained += amount;
    let leveled = 0;
    while (state.levelXp >= getLevelXpNeed(state.level)) {
      state.levelXp -= getLevelXpNeed(state.level);
      state.level++;
      state.maxStamina = (state.maxStamina || C.MAX_STAMINA) + 8;
      state.stamina = state.maxStamina;
      state.money += state.level * 45;
      leveled++;
    }
    return leveled;
  }

  function getMilestoneProgress(state, m) {
    switch (m.metric) {
      case 'harvested': return state.stats.totalHarvested || 0;
      case 'rotations': return state.stats.rotations || 0;
      case 'crafted':   return state.stats.crafted || 0;
      case 'contracts': return state.stats.contracts || 0;
      case 'animals':   return state.animals.length;
      case 'drones':    return state.drones.length;
      case 'earned':    return state.stats.totalEarned || 0;
      case 'structures': {
        let n = 0;
        for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) if (state.tiles[y][x].struct) n++;
        return n;
      }
      default: return 0;
    }
  }

  function getSeason(state) { return C.SEASONS[state.seasonIndex % 4]; }
  function getWeather(state) { return C.WEATHERS[state.weather] || C.WEATHERS.sunny; }
  function inBounds(x, y) { return x >= 0 && y >= 0 && x < C.MAP_W && y < C.MAP_H; }
  function getTile(state, x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    return inBounds(ix, iy) ? state.tiles[iy][ix] : null;
  }

  function isWalkable(tile) {
    if (!tile) return false;
    return !['water', 'cottage', 'market', 'house_mira', 'house_inn', 'house_tessa', 'fountain'].includes(tile.base);
  }

  function getPowerGrid(state) {
    let produced = 6, used = 0;
    const weather = getWeather(state);
    for (let y = 0; y < C.MAP_H; y++) {
      for (let x = 0; x < C.MAP_W; x++) {
        const t = state.tiles[y][x];
        if (t.struct) {
          const def = C.BUILDABLES[t.struct.id];
          if (def) {
            if (def.energy < 0) {
              let gen = -def.energy;
              if (t.struct.id === 'solar') gen *= weather.solar;
              if (t.struct.id === 'windmill' && weather.windBonus) gen *= weather.windBonus;
              produced += gen;
            } else if (def.energy > 0) used += def.energy;
          }
        }
        if (t.greenhouse) used += 1;
      }
    }
    used += state.drones.length * 5;
    const p = Math.round(produced);
    return { produced: p, used, deficit: !state.techs.solar_grid && used > p };
  }

  function getTileAuras(state, x, y) {
    let sprinkler = false, scarecrow = false, beeCount = 0;
    let sunflower = false, lavender = false, clover = false;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (!inBounds(nx, ny)) continue;
        const n = state.tiles[ny][nx];
        const dist = Math.hypot(dx, dy);
        if (n.struct) {
          if (n.struct.id === 'sprinkler' && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) sprinkler = true;
          if (n.struct.id === 'scarecrow') scarecrow = true;
          if (n.struct.id === 'hive' && dist <= 2.6) beeCount++;
        }
        if (n.crop && n.crop.progress >= 0.45 && (dx !== 0 || dy !== 0)) {
          const cdef = C.CROPS[n.crop.id];
          if (cdef) {
            if (cdef.pollinationAura && dist <= 1.5) sunflower = true;
            if (cdef.pestShieldAura && dist <= 1.5) lavender = true;
            if (cdef.fixNeighborN && dist <= 1.5) clover = true;
          }
        }
      }
    }
    return { sprinkler, scarecrow, beeCount, sunflower, lavender, clover };
  }

  function getSoilScore(tile, cropDef = null) {
    const tn = cropDef ? cropDef.npkPref.n : 55;
    const tp = cropDef ? cropDef.npkPref.p : 55;
    const tk = cropDef ? cropDef.npkPref.k : 55;
    const balance = 100 - (Math.abs(tile.n - tn) + Math.abs(tile.p - tp) + Math.abs(tile.k - tk)) * 0.65;
    const phPenalty = Math.abs((tile.ph || 6.5) - 6.5) * 9;
    return clamp(Math.round(balance * 0.78 + tile.organic * 0.28 - phPenalty), 10, 100);
  }

  function getFarmSoilHealth(state) {
    let sum = 0, count = 0;
    for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
      const t = state.tiles[y][x];
      if (t.tilled) { sum += getSoilScore(t, t.crop ? C.CROPS[t.crop.id] : null); count++; }
    }
    return count ? Math.round(sum / count) : 72;
  }

  function computeQualityIndex(state, tile, cropDef) {
    const soil = getSoilScore(tile, cropDef);
    const aura = getTileAuras(state, tile.x, tile.y);
    let score = soil * 0.65;
    if (aura.beeCount > 0) score += state.techs.pollinators ? 26 : 16;
    if (aura.sunflower) score += 16;
    if (tile.mulched > 0) score += 12;
    if (tile.greenhouse) score += 8;
    if (tile.crop) score += (tile.crop.health - 60) * 0.4;
    if (state.techs.heirloom_gen) score += 22;
    if (score >= 102) return 3;
    if (score >= 82) return 2;
    if (score >= 62) return 1;
    return 0;
  }

  function rollHarvestQuality(state, tile, cropDef) {
    const idx = computeQualityIndex(state, tile, cropDef);
    const j = Math.random();
    if (idx === 3) return j > 0.25 ? 3 : 2;
    if (idx === 2) return j > 0.85 ? 3 : j > 0.2 ? 2 : 1;
    if (idx === 1) return j > 0.82 ? 2 : j > 0.25 ? 1 : 0;
    return j > 0.8 ? 1 : 0;
  }

  function addItem(state, id, count = 1, qualityIdx = 0) {
    state.inventory[id] = (state.inventory[id] || 0) + count;
    if (C.CROPS[id]) {
      if (!state.qualityBag[id]) state.qualityBag[id] = [0, 0, 0, 0];
      state.qualityBag[id][qualityIdx] = (state.qualityBag[id][qualityIdx] || 0) + count;
    }
  }

  function consumeItem(state, id, count = 1) {
    if ((state.inventory[id] || 0) < count) return false;
    state.inventory[id] -= count;
    if (state.qualityBag[id]) {
      let rem = count;
      for (let q = 0; q < 4 && rem > 0; q++) {
        const take = Math.min(rem, state.qualityBag[id][q] || 0);
        state.qualityBag[id][q] -= take; rem -= take;
      }
    }
    return true;
  }

  function getSellPrice(state, id, qualityIdx = 0) {
    const def = C.CROPS[id] || C.ITEMS[id];
    if (!def) return 10;
    const m = state.market[id] ? state.market[id].mult : 1;
    const q = C.QUALITY[qualityIdx] ? C.QUALITY[qualityIdx].mult : 1;
    let bonus = 1;
    if (state.techs.artisan_craft && ['flour', 'jam', 'sauce', 'cheese', 'soup'].includes(id)) bonus = 1.25;
    if (state.hotItem === id) bonus *= 1.15;
    return Math.max(1, Math.round(def.sellPrice * m * q * bonus));
  }

  function rollFish(state) {
    const season = getSeason(state).id;
    const hr = state.timeMin / 60;
    const isNight = hr >= 18.5 || hr <= 6.5;
    const pool = C.FISH.filter(f => f.seasons.includes(season) && (!f.nightOnly || isNight));
    const totalW = pool.reduce((s, f) => s + f.rarity, 0);
    let r = Math.random() * totalW;
    for (const f of pool) { r -= f.rarity; if (r <= 0) return f; }
    return pool[0] || C.FISH[0];
  }

  function pickTomorrowWeather(state) {
    const s = getSeason(state).id;
    const r = Math.random();
    if (s === 'winter') return r < 0.42 ? 'snow' : r < 0.68 ? 'cloudy' : r < 0.86 ? 'sunny' : 'dewy';
    if (s === 'summer') return r < 0.36 ? 'sunny' : r < 0.56 ? 'heat' : r < 0.74 ? 'cloudy' : r < 0.88 ? 'rainy' : 'storm';
    if (s === 'autumn') return r < 0.32 ? 'cloudy' : r < 0.56 ? 'sunny' : r < 0.74 ? 'dewy' : r < 0.9 ? 'rainy' : 'storm';
    return r < 0.34 ? 'sunny' : r < 0.58 ? 'rainy' : r < 0.74 ? 'dewy' : r < 0.9 ? 'cloudy' : 'storm';
  }

  function tickRealTime(state, dt) {
    if (state.speed > 0) {
      state.timeMin += (dt * state.speed) / C.BASE_SECONDS_PER_GAME_MIN;
    }
    const gameHoursDt = state.speed > 0 ? (dt * state.speed) / (C.BASE_SECONDS_PER_GAME_MIN * 60) : 0;
    const grid = getPowerGrid(state);
    const powerSpeed = grid.deficit ? 0.55 : 1.0;

    if (gameHoursDt > 0) {
      for (let y = 0; y < C.MAP_H; y++) {
        for (let x = 0; x < C.MAP_W; x++) {
          const st = state.tiles[y][x].struct;
          if (!st) continue;
          if (st.job && !st.ready) {
            st.job.elapsed += gameHoursDt * powerSpeed;
            if (st.job.elapsed >= st.job.hours) {
              st.ready = { itemId: st.job.output, count: st.job.count || 1 };
              st.job = null;
            }
          }
          if (st.id === 'hive' && !st.ready) {
            let nearby = 0;
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
              const nt = getTile(state, x + dx, y + dy);
              if (!nt) continue;
              if (nt.wildflower) nearby += 0.35;
              if (nt.crop && nt.crop.progress >= 0.4) nearby += 0.85;
            }
            const rate = (0.06 + Math.min(0.15, nearby * 0.03)) * (state.techs.pollinators ? 1.4 : 1);
            st.honeyProgress = (st.honeyProgress || 0) + gameHoursDt * rate;
            if (st.honeyProgress >= 1) { st.honeyProgress = 0; st.ready = { itemId: 'honey', count: 1 }; }
          }
        }
      }
    }

    // Animals wandering gently in expanded sunlit pasture
    state.animals.forEach(a => {
      a.bob += dt * (a.walking ? 8.5 : 2.2);
      if (a.wait > 0) {
        a.wait -= dt; a.walking = false;
        if (a.wait <= 0) {
          for (let tries = 0; tries < 8; tries++) {
            const nx = clamp(a.x + rand(-2.8, 2.8), 9.0, 17.6);
            const ny = clamp(a.y + rand(-2.4, 2.4), 16.0, 22.8);
            const t = getTile(state, nx, ny);
            if (t && isWalkable(t) && !t.struct && !t.tree && !t.stone && !t.tilled) { a.tx = nx; a.ty = ny; break; }
          }
        }
      } else if (a.tx !== null) {
        const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
        if (d < 0.1) { a.tx = null; a.ty = null; a.walking = false; a.wait = rand(2.2, 5.2); }
        else {
          const spd = a.type === 'chicken' ? 0.85 : a.type === 'sheep' ? 0.56 : 0.48;
          a.x += (dx / d) * spd * dt; a.y += (dy / d) * spd * dt;
          a.dir = dx >= 0 ? 1 : -1; a.walking = true;
        }
      }
    });

    // Smart Daily-Schedule NPC AI (morning work, midday shade, rain shelter, evening village gathering!)
    const hrNow = state.timeMin / 60;
    const isRaining = state.weather === 'rainy' || state.weather === 'storm';
    (state.npcs || []).forEach(npc => {
      const def = C.NPCS.find(n => n.id === npc.id);
      if (!def) return;
      let wp = def.waypoints[npc.wpIndex % def.waypoints.length];
      if (isRaining) wp = [35.0, 10.5]; // gather under market awning in rain!
      else if (hrNow >= 12 && hrNow < 14) wp = [def.home.x, def.home.y]; // midday shade rest
      else if (hrNow >= 18) wp = [35.0 + (npc.id === 'finn' ? -1.5 : 1.2), 13.5]; // evening lantern plaza!

      if (npc.wait > 0) {
        npc.wait -= dt; npc.walking = false;
        if (npc.wait <= 0) npc.wpIndex = (npc.wpIndex + 1) % def.waypoints.length;
      } else {
        const dx = wp[0] - npc.x, dy = wp[1] - npc.y, d = Math.hypot(dx, dy);
        if (d < 0.28) { npc.walking = false; npc.wait = rand(6.0, 11.0); }
        else {
          const spd = 0.78;
          npc.x += (dx / d) * spd * dt; npc.y += (dy / d) * spd * dt;
          npc.yaw = Math.atan2(dx, dy);
          npc.walking = true; npc.walkPhase += dt * 6.8;
        }
      }
    });

    // Drones
    const droneSpd = state.techs.solar_grid ? 3.2 : 2.25;
    state.drones.forEach(dr => {
      dr.hoverPhase = (dr.hoverPhase || 0) + dt * 4.2;
      if (dr.cooldown > 0) { dr.cooldown -= dt; return; }
      if (!dr.target) {
        let best = null, bestScore = 999;
        for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
          const t = state.tiles[y][x];
          if (!t.crop) continue;
          const d = Math.hypot(x + 0.5 - dr.x, y + 0.5 - dr.y);
          if (t.crop.progress >= 1 && d - 100 < bestScore) { best = { x, y, act: 'harvest' }; bestScore = d - 100; }
          else if (t.moisture < 36 && d < bestScore) { best = { x, y, act: 'water' }; bestScore = d; }
        }
        dr.target = best;
      }
      if (dr.target) {
        const gx = dr.target.x + 0.5, gy = dr.target.y + 0.5;
        const dx = gx - dr.x, dy = gy - dr.y, d = Math.hypot(dx, dy);
        if (d < 0.16) { dr.readyAction = dr.target; dr.target = null; dr.cooldown = grid.deficit ? 1.8 : 0.7; }
        else { dr.x += (dx / d) * droneSpd * powerSpeed * dt; dr.y += (dy / d) * droneSpd * powerSpeed * dt; }
      } else {
        const px = 10.5 + Math.cos(dr.hoverPhase * 0.18) * 2.8, py = 7.5 + Math.sin(dr.hoverPhase * 0.36) * 1.6;
        dr.x += (px - dr.x) * dt * 0.6; dr.y += (py - dr.y) * dt * 0.6;
      }
    });
  }

  function advanceDay(state) {
    const prevSeason = getSeason(state);
    const prevWeather = getWeather(state);
    const summary = {
      prevLabel: `${prevSeason.name} · Day ${state.day}`,
      earned: state.dayStats.earned,
      harvested: state.dayStats.harvested,
      crafted: state.dayStats.crafted,
      xpGained: state.dayStats.xpGained,
      fishCaught: state.dayStats.fishCaught || 0,
      matured: 0, sprinkled: 0
    };

    state.day++;
    state.stats.daysPlayed++;
    if (state.day > C.DAYS_PER_SEASON) {
      state.day = 1;
      state.seasonIndex = (state.seasonIndex + 1) % 4;
      if (state.seasonIndex === 0) state.year++;
    }
    state.timeMin = C.DAY_START_MIN;
    state.stamina = state.maxStamina || C.MAX_STAMINA;

    if (Array.isArray(state.forecast) && state.forecast.length) {
      state.weather = state.forecast.shift();
      while (state.forecast.length < 3) state.forecast.push(pickTomorrowWeather(state));
      state.tomorrowWeather = state.forecast[0];
    } else {
      state.weather = pickTomorrowWeather(state);
      state.forecast = [pickTomorrowWeather(state), pickTomorrowWeather(state), pickTomorrowWeather(state)];
    }

    const weather = getWeather(state);
    const season = getSeason(state);
    const grid = getPowerGrid(state);

    for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
      const t = state.tiles[y][x];
      if (!t.tilled) {
        if (t.base === 'grass' && !t.struct && !t.tree && !t.stone && !t.weed && Math.random() < 0.005) t.weed = true;
        continue;
      }
      const aura = getTileAuras(state, x, y);
      let evap = (18 + (t.crop ? 8 : 0)) * prevWeather.evap;
      if (t.mulched > 0) evap *= 0.55;
      if (state.techs.drip_tech) evap *= 0.82;
      if (t.greenhouse) evap *= 0.58;
      t.moisture = clamp(t.moisture - evap, 0, 100);

      if (weather.waterAll && !t.greenhouse) t.moisture = 100;
      else if (weather.dewBonus && !t.greenhouse) t.moisture = clamp(t.moisture + weather.dewBonus, 0, 100);
      if (aura.sprinkler) {
        t.moisture = Math.max(t.moisture, grid.deficit ? 62 : state.techs.drip_tech ? 98 : 88);
        summary.sprinkled++;
      }
      if (t.organic > 35) {
        t.n = clamp(t.n + (52 - t.n) * 0.08, 0, 100);
        t.p = clamp(t.p + (52 - t.p) * 0.08, 0, 100);
        t.k = clamp(t.k + (52 - t.k) * 0.08, 0, 100);
      }
      if (t.mulched > 0) t.mulched--;

      if (t.crop) {
        const cdef = C.CROPS[t.crop.id];
        const inSeason = t.greenhouse || cdef.seasons.includes(season.id);
        const frostHit = weather.frost && !t.greenhouse && !cdef.frostHardy;
        if (aura.clover) t.n = clamp(t.n + 6, 0, 100);
        if (!aura.scarecrow && !aura.lavender && Math.random() < 0.055 * weather.pestMod) t.pest = clamp(t.pest + 22, 0, 100);
        else if (aura.scarecrow || aura.lavender) t.pest = Math.max(0, t.pest - 35);

        if (frostHit) t.crop.health = Math.max(20, t.crop.health - 22);
        else if (!inSeason) t.crop.health = Math.max(30, t.crop.health - 12);
        else {
          const hydrated = t.moisture >= cdef.waterNeed;
          const soilFactor = 0.65 + (getSoilScore(t, cdef) / 100) * 0.55;
          const baseStep = t.crop.regrow ? 1 / (cdef.regrowDays || 2) : 1 / cdef.growDays;
          let growth = baseStep * (hydrated ? 1.05 : 0.35) * soilFactor;
          if (t.crop.rotationBonus) growth *= t.crop.rotationBonus;
          if (t.greenhouse) growth *= 1.15;
          if (t.pest > 40) growth *= 0.6;
          const wasRipe = t.crop.progress >= 1;
          t.crop.progress = clamp(t.crop.progress + growth, 0, 1);
          if (!wasRipe && t.crop.progress >= 1) summary.matured++;
          t.crop.health = clamp(t.crop.health + (hydrated ? 8 : -10), 15, 100);
          t.crop.daysOld++;
          const dep = state.techs.living_soil ? 0.7 : 1.0;
          if (cdef.npkUse.n < 0) { t.n = clamp(t.n - cdef.npkUse.n * 0.45, 0, 100); t.ph = Number(clamp((t.ph || 6.5) + 0.08, 5.2, 7.8).toFixed(1)); }
          else { t.n = clamp(t.n - cdef.npkUse.n * 0.32 * dep, 0, 100); t.ph = Number(clamp((t.ph || 6.5) - 0.05, 5.2, 7.8).toFixed(1)); }
          t.p = clamp(t.p - cdef.npkUse.p * 0.32 * dep, 0, 100);
          t.k = clamp(t.k - cdef.npkUse.k * 0.32 * dep, 0, 100);
          t.organic = clamp(t.organic - 2.5 * dep, 5, 100);
        }
      }
    }

    // Livestock products
    state.animals.forEach(a => {
      if (a.petted) a.happiness = clamp(a.happiness + 12, 0, 100);
      else a.happiness = clamp(a.happiness - 6, 20, 100);
      a.petted = false;
      if (!a.productReady) {
        if (a.type === 'chicken') a.productReady = a.happiness >= 86 && Math.random() < 0.4 ? 'goldegg' : 'egg';
        if (a.type === 'cow') a.productReady = 'milk';
        if (a.type === 'sheep') a.productReady = 'wool';
      }
    });

    // Shift market prices + pick new Hot Item!
    Object.keys(state.market).forEach(id => {
      const m = state.market[id];
      let next = m.mult + (Math.random() - 0.48) * 0.24;
      if (C.CROPS[id] && C.CROPS[id].seasons.includes(season.id)) next += 0.04;
      next = clamp(next, 0.72, 1.44);
      m.mult = Number(next.toFixed(2));
      m.history.push(m.mult);
      if (m.history.length > 7) m.history.shift();
    });
    state.hotItem = pickHotItem(state.market);

    // Check streak
    const completedAll = state.contracts.length > 0 && state.contracts.every(c => c.done);
    if (completedAll) state.questStreak = (state.questStreak || 0) + 1;
    state.contracts = generateDailyQuests(state);
    state.dayStats = { earned: 0, harvested: 0, crafted: 0, xpGained: 0, fishCaught: 0 };

    summary.newWeather = weather;
    summary.newSeason = season;
    summary.newDay = state.day;
    summary.hotItem = state.hotItem;
    return summary;
  }

  return {
    createInitialState, migrateState, generateDailyQuests,
    getLevelXpNeed, grantXp, getMilestoneProgress,
    getSeason, getWeather, getTile, inBounds, isWalkable,
    getPowerGrid, getTileAuras, getSoilScore, getFarmSoilHealth,
    computeQualityIndex, rollHarvestQuality, rollFish,
    addItem, consumeItem, getSellPrice, tickRealTime, advanceDay, clamp
  };
})();
