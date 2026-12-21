window.FS = window.FS || {};

FS.CONFIG = {
  TILE: 60,
  MAP_W: 48,
  MAP_H: 36,
  DAYS_PER_SEASON: 7,
  DAY_START_MIN: 6 * 60 + 30, // 06:30
  DAY_END_MIN: 23 * 60,       // 23:00
  BASE_SECONDS_PER_GAME_MIN: 1.25, // ~20 min relaxed realistic day at 1x (use 2x/4x for faster pace!)
  MAX_STAMINA: 100,

  SEASONS: [
    { id: 'spring', name: 'Dry Season',  icon: '🌸', grass: '#7aae5e', grassAlt: '#6fa253', tree: '#e89cb0', treeAlt: '#4f9e46', accent: '#f48fb1', skyTint: 'rgba(255,244,230,0.06)' },
    { id: 'summer', name: 'Monsoon',     icon: '🌧️', grass: '#5f9e4c', grassAlt: '#559042', tree: '#2f7f38', treeAlt: '#439642', accent: '#f7c948', skyTint: 'rgba(255,220,130,0.07)' },
    { id: 'autumn', name: 'Harvest',     icon: '🌾', grass: '#9c9253', grassAlt: '#8f8449', tree: '#d6823a', treeAlt: '#d6a538', accent: '#e59b3c', skyTint: 'rgba(240,160,90,0.09)' },
    { id: 'winter', name: 'Cool Season', icon: '🪷', grass: '#6ea16a', grassAlt: '#649460', tree: '#5e9b75', treeAlt: '#95c48d', accent: '#f5a5c0', skyTint: 'rgba(210,235,245,0.10)' }
  ],

  WEATHERS: {
    sunny:   { id: 'sunny',   name: 'Sunny',        icon: '☀️', evap: 1.0,  solar: 1.0,  waterAll: false, pestMod: 1.0, mood: 'Ideal growing sun' },
    cloudy:  { id: 'cloudy',  name: 'Soft Clouds',  icon: '⛅', evap: 0.65, solar: 0.72, waterAll: false, pestMod: 0.9, mood: 'Gentle evaporation' },
    dewy:    { id: 'dewy',    name: 'Morning Dew',  icon: '🌫️', evap: 0.45, solar: 0.65, waterAll: false, dewBonus: 26, pestMod: 0.9, mood: '+26 moisture at dawn' },
    rainy:   { id: 'rainy',   name: 'Spring Rain',  icon: '🌧️', evap: 0.0,  solar: 0.45, waterAll: true,  pestMod: 0.6, mood: 'Auto-waters outdoor plots' },
    storm:   { id: 'storm',   name: 'Thunderstorm', icon: '⛈️', evap: 0.0,  solar: 0.35, waterAll: true,  pestMod: 0.5, windBonus: 1.4, mood: 'Soaks soil & boosts wind power' },
    heat:    { id: 'heat',    name: 'Heatwave',     icon: '🔥', evap: 1.9,  solar: 1.35, waterAll: false, pestMod: 1.3, mood: 'High evaporation, max solar' },
    snow:    { id: 'snow',    name: 'Frost Snow',   icon: '🌨️', evap: 0.25, solar: 0.55, waterAll: false, frost: true, pestMod: 0.1, mood: 'Freezes tender outdoor crops' }
  },

  CROPS: {
    strawberry: {
      id: 'strawberry', name: 'Strawberry', icon: '🍓', color: '#e63946', leaf: '#2f8c4a',
      seasons: ['spring', 'summer'], seedCost: 22, sellPrice: 44, growDays: 3, regrowDays: 2,
      multi: true, waterNeed: 36, frostHardy: false,
      npkUse: { n: 8, p: 10, k: 18 }, npkPref: { n: 45, p: 50, k: 65 },
      role: 'berry', artisan: 'jam', xp: 14,
      desc: 'Sweet perennial that keeps producing berries every 2 days.'
    },
    wheat: {
      id: 'wheat', name: 'Golden Wheat', icon: '🌾', color: '#e6b83f', leaf: '#c7a440',
      seasons: ['spring', 'summer', 'autumn'], seedCost: 12, sellPrice: 28, growDays: 3,
      multi: false, waterNeed: 24, frostHardy: false,
      npkUse: { n: 18, p: 8, k: 6 }, npkPref: { n: 60, p: 40, k: 40 },
      role: 'grain', artisan: 'flour', xp: 10,
      desc: 'Staple grain; mill in the Windmill for high-value Artisan Flour.'
    },
    clover: {
      id: 'clover', name: 'Crimson Clover', icon: '🍀', color: '#d84f7b', leaf: '#4aa35a',
      seasons: ['spring', 'summer', 'autumn', 'winter'], seedCost: 10, sellPrice: 18, growDays: 2,
      multi: false, waterNeed: 18, frostHardy: true,
      npkUse: { n: -28, p: 4, k: 4 }, npkPref: { n: 20, p: 35, k: 35 },
      fixNeighborN: 10, role: 'legume', xp: 12,
      desc: 'Living green manure! Fixes +28 Nitrogen here & +10 to neighbors.'
    },
    tomato: {
      id: 'tomato', name: 'Heirloom Tomato', icon: '🍅', color: '#df4532', leaf: '#397d42',
      seasons: ['summer'], seedCost: 30, sellPrice: 58, growDays: 4, regrowDays: 2,
      multi: true, waterNeed: 42, frostHardy: false,
      npkUse: { n: 12, p: 20, k: 14 }, npkPref: { n: 55, p: 65, k: 55 },
      role: 'fruit', artisan: 'sauce', xp: 18,
      desc: 'Sun-loving heirloom vine. Crafts rich Spiced Sauce in Preserve Vats.'
    },
    sunflower: {
      id: 'sunflower', name: 'Sunbeam Flower', icon: '🌻', color: '#f5b822', leaf: '#4d8a3f',
      seasons: ['summer', 'autumn'], seedCost: 26, sellPrice: 56, growDays: 3,
      multi: false, waterNeed: 28, frostHardy: false,
      npkUse: { n: 12, p: 10, k: 12 }, npkPref: { n: 50, p: 50, k: 50 },
      pollinationAura: 0.18, role: 'flower', xp: 16,
      desc: 'Boosts nearby honey yield & gives +18% quality aura to adjacent crops.'
    },
    lavender: {
      id: 'lavender', name: 'Silver Lavender', icon: '💜', color: '#8f6ad4', leaf: '#6d947b',
      seasons: ['spring', 'summer', 'autumn'], seedCost: 24, sellPrice: 50, growDays: 3,
      multi: true, regrowDays: 3, waterNeed: 20, frostHardy: true,
      npkUse: { n: 6, p: 10, k: 14 }, npkPref: { n: 35, p: 45, k: 55 },
      pestShieldAura: true, role: 'herb', xp: 15,
      desc: 'Aromatic pest shield! Repels pests on surrounding tiles & loves bees.'
    },
    pumpkin: {
      id: 'pumpkin', name: 'Autumn Pumpkin', icon: '🎃', color: '#eb7d25', leaf: '#3f7337',
      seasons: ['autumn'], seedCost: 42, sellPrice: 108, growDays: 5,
      multi: false, waterNeed: 38, frostHardy: false,
      npkUse: { n: 16, p: 16, k: 22 }, npkPref: { n: 60, p: 60, k: 70 },
      role: 'squash', artisan: 'soup', xp: 24,
      desc: 'Prize harvest squash. Loves rich humus and Potassium.'
    },
    carrot: {
      id: 'carrot', name: 'Sweet Carrot', icon: '🥕', color: '#f27829', leaf: '#4da14c',
      seasons: ['spring', 'autumn', 'winter'], seedCost: 14, sellPrice: 32, growDays: 3,
      multi: false, waterNeed: 26, frostHardy: true,
      npkUse: { n: 6, p: 18, k: 12 }, npkPref: { n: 35, p: 60, k: 50 },
      role: 'root', xp: 11,
      desc: 'Crisp frost-hardy root that thrives even in snowy Winter!'
    },
    frostberry: {
      id: 'frostberry', name: 'Starlight Berry', icon: '🫐', color: '#4d7ee6', leaf: '#528794',
      seasons: ['winter'], seedCost: 48, sellPrice: 125, growDays: 4, regrowDays: 2,
      multi: true, waterNeed: 30, frostHardy: true,
      npkUse: { n: 10, p: 14, k: 20 }, npkPref: { n: 50, p: 55, k: 70 },
      role: 'berry', artisan: 'jam', xp: 28,
      desc: 'Rare crystalline winter berry prized by collectors & artisan jam makers.'
    }
  },

  ITEMS: {
    // Artisan & animal goods
    egg:       { id: 'egg',       name: 'Farm Egg',        icon: '🥚', sellPrice: 36,  color: '#fff4d9', edible: 14 },
    goldegg:   { id: 'goldegg',   name: 'Golden Egg',      icon: '🪺', sellPrice: 95,  color: '#f7c948', edible: 26 },
    milk:      { id: 'milk',      name: 'Fresh Milk',      icon: '🥛', sellPrice: 54,  color: '#f4f9fc', edible: 20 },
    honey:     { id: 'honey',     name: 'Wildflower Honey',icon: '🍯', sellPrice: 78,  color: '#f2b129', edible: 30 },
    flour:     { id: 'flour',     name: 'Artisan Flour',   icon: '🥯', sellPrice: 72,  color: '#edd7b0' },
    jam:       { id: 'jam',       name: 'Spiced Jam',      icon: '🫙', sellPrice: 128, color: '#d44864', edible: 35 },
    sauce:     { id: 'sauce',     name: 'Heirloom Sauce',  icon: '🥫', sellPrice: 158, color: '#cf422d' },
    cheese:    { id: 'cheese',    name: 'Aged Cheese',     icon: '🧀', sellPrice: 146, color: '#f2cb52', edible: 38 },
    soup:      { id: 'soup',      name: 'Harvest Bisque',  icon: '🍲', sellPrice: 245, color: '#eb8934', edible: 45 },
    compost:   { id: 'compost',   name: 'Bio-Compost',     icon: '🪵', sellPrice: 16,  color: '#6b4a2e', isFertilizer: true },
    fiber:     { id: 'fiber',     name: 'Plant Fiber',     icon: '🌿', sellPrice: 6,   color: '#6ea352' },
    stone:     { id: 'stone',     name: 'River Stone',     icon: '🪨', sellPrice: 10,  color: '#919aa1' },
    wool:      { id: 'wool',      name: 'Merino Wool',     icon: '🧶', sellPrice: 82,  color: '#f5efe6' },
    // Fish species
    perch:     { id: 'perch',     name: 'River Perch',     icon: '🐟', sellPrice: 38,  color: '#73b3a6', edible: 14, isFish: true },
    sunfish:   { id: 'sunfish',   name: 'Golden Sunfish',  icon: '🐠', sellPrice: 52,  color: '#f5b822', edible: 18, isFish: true },
    trout:     { id: 'trout',     name: 'Rainbow Trout',   icon: '🐡', sellPrice: 78,  color: '#e87996', edible: 24, isFish: true },
    koi:       { id: 'koi',       name: 'Imperial Koi',    icon: '🎏', sellPrice: 138, color: '#ef5350', edible: 32, isFish: true },
    eel:       { id: 'eel',       name: 'Moonlight Eel',   icon: '🐍', sellPrice: 165, color: '#7c8cf5', edible: 30, isFish: true },
    salmon:    { id: 'salmon',    name: 'Crystal Salmon',  icon: '🍣', sellPrice: 145, color: '#fa8072', edible: 34, isFish: true }
  },

  FISH: [
    { id: 'perch',   name: 'River Perch',    seasons: ['spring','summer','autumn','winter'], nightOnly: false, rarity: 0.42, speed: 1.0,  xp: 12 },
    { id: 'sunfish', name: 'Golden Sunfish', seasons: ['spring','summer'],                   nightOnly: false, rarity: 0.32, speed: 1.15, xp: 16 },
    { id: 'trout',   name: 'Rainbow Trout',  seasons: ['spring','autumn'],                   nightOnly: false, rarity: 0.24, speed: 1.35, xp: 22 },
    { id: 'salmon',  name: 'Crystal Salmon', seasons: ['autumn','winter'],                   nightOnly: false, rarity: 0.16, speed: 1.5,  xp: 28 },
    { id: 'koi',     name: 'Imperial Koi',   seasons: ['spring','summer','autumn'],          nightOnly: false, rarity: 0.10, speed: 1.65, xp: 36 },
    { id: 'eel',     name: 'Moonlight Eel',  seasons: ['spring','summer','autumn','winter'], nightOnly: true,  rarity: 0.22, speed: 1.7,  xp: 40 }
  ],

  NPCS: [
    {
      id: 'mira', name: 'Bopha', role: 'Lotus Florist & Herbalist', icon: '🪷',
      coat: '#d96b8c', hat: '#e4bd62', hair: '#241814',
      home: { x: 29.5, y: 12.5 },
      waypoints: [[29.5,12.5],[34.5,14.5],[36.5,20.5],[27.2,13.5]],
      greeting: 'Choum Reap Sour! The sacred lotus smells lovely today. Try planting Mung Bean next to your rice!'
    },
    {
      id: 'rowan', name: 'Sokha', role: 'Village Market Master', icon: '🌾',
      coat: '#b8322a', hat: '#e4bd62', hair: '#221712',
      home: { x: 35.5, y: 9.5 },
      waypoints: [[35.5,9.5],[37.5,13.2],[33.2,15.0],[35.2,10.5]],
      greeting: 'Fragrant Jasmine Rice and Palm Sugar always bring the best Riel coins at the Kampong Market!'
    },
    {
      id: 'tessa', name: 'Dara', role: 'Livestock Caretaker', icon: '🐄',
      coat: '#c97b36', hat: '#e4bd62', hair: '#241610',
      home: { x: 18.5, y: 19.0 },
      waypoints: [[18.5,19.0],[11.5,18.0],[14.2,21.5],[22.0,17.2]],
      greeting: 'Happy hens lay golden eggs, and our countryside cattle love fresh grass and a morning pat!'
    },
    {
      id: 'finn', name: 'Rith', role: 'Mekong River Angler', icon: '🎣',
      coat: '#3c6e91', hat: '#5c7c4f', hair: '#4a4542',
      home: { x: 24.5, y: 27.2 },
      waypoints: [[24.5,27.2],[27.8,27.0],[18.5,26.8],[23.8,25.5]],
      greeting: 'Cast off the South Pier at dusk — the Mekong River is full of silver fish and moonlight eels!'
    }
  ],

  RECIPES: {
    windmill: { id: 'windmill', name: 'Mill Wheat', input: 'wheat', output: 'flour', hours: 4, label: 'Wheat → Flour' },
    cheese:   { id: 'cheese',   name: 'Age Milk',   input: 'milk',  output: 'cheese', hours: 5, label: 'Milk → Cheese' },
    vat: [
      { input: 'strawberry', output: 'jam',   hours: 4, label: 'Strawberry → Jam' },
      { input: 'frostberry', output: 'jam',   hours: 4, label: 'Starlight Berry → Jam' },
      { input: 'tomato',     output: 'sauce', hours: 5, label: 'Tomato → Sauce' },
      { input: 'pumpkin',    output: 'soup',  hours: 6, label: 'Pumpkin → Bisque' }
    ],
    composter: [
      { input: 'fiber',  output: 'compost', count: 2, hours: 3, label: 'Fiber → 2 Compost' },
      { input: 'clover', output: 'compost', count: 3, hours: 2, label: 'Clover → 3 Compost' },
      { input: 'carrot', output: 'compost', count: 2, hours: 3, label: 'Carrot → 2 Compost' }
    ]
  },

  BUILDABLES: {
    sprinkler: {
      id: 'sprinkler', name: 'Solar Sprinkler', icon: '💦', cost: 110, energy: 2,
      category: 'auto', desc: 'Auto-waters a 3×3 zone every dawn with animated mist arcs.'
    },
    hive: {
      id: 'hive', name: 'Apiary Hive', icon: '🐝', cost: 135, energy: 0,
      category: 'eco', desc: 'Sends bees to nearby flowers; makes Wildflower Honey & boosts quality +20%.'
    },
    scarecrow: {
      id: 'scarecrow', name: 'Straw Guardian', icon: '🧺', cost: 75, energy: 0,
      category: 'eco', desc: 'Protects a 5×5 radius from crow raids and pest outbreaks.'
    },
    windmill: {
      id: 'windmill', name: 'Stone Windmill', icon: '🌬️', cost: 210, energy: -4,
      category: 'craft', desc: 'Mills Wheat → Artisan Flour (2.5× value) & generates +4 solar/wind power!'
    },
    vat: {
      id: 'vat', name: 'Preserve Vat', icon: '🫙', cost: 185, energy: 2,
      category: 'craft', desc: 'Crafts Jam, Heirloom Sauce & Harvest Bisque from ripe produce.'
    },
    cheese: {
      id: 'cheese', name: 'Cheese Press', icon: '🧀', cost: 200, energy: 1,
      category: 'craft', desc: 'Ages Fresh Milk into gourmet Aged Cheese.'
    },
    composter: {
      id: 'composter', name: 'Compost Bin', icon: '♻️', cost: 90, energy: 0,
      category: 'eco', desc: 'Turns weeds/fiber or clover into rich Bio-Compost (+N-P-K & humus).'
    },
    greenhouse: {
      id: 'greenhouse', name: 'Glasshouse Tile', icon: '🏛️', cost: 85, energy: 1,
      category: 'eco', desc: 'Year-round climate shelter! Grow any crop in any season, frost-proof.'
    },
    solar: {
      id: 'solar', name: 'Solar Array', icon: '☀️', cost: 140, energy: -8,
      category: 'auto', desc: 'Clean renewable energy! Adds +8 Power to run sprinklers, vats & drones.'
    },
    path: {
      id: 'path', name: 'Flagstone Path', icon: '🧱', cost: 12, energy: 0,
      category: 'decor', desc: 'Pretty terraced path that gives +25% walking speed underfoot.'
    },
    chicken: {
      id: 'chicken', name: 'Adopt Chicken', icon: '🐔', cost: 120, energy: 0,
      category: 'animal', isAnimal: true, animalType: 'chicken',
      desc: 'Free-ranging hen. Lays Eggs (Golden Eggs when happy!). Pet daily for joy.'
    },
    cow: {
      id: 'cow', name: 'Adopt Dairy Cow', icon: '🐄', cost: 260, energy: 0,
      category: 'animal', isAnimal: true, animalType: 'cow',
      desc: 'Gentle meadow cow. Produces Fresh Milk each morning when cared for.'
    },
    sheep: {
      id: 'sheep', name: 'Adopt Wool Sheep', icon: '🐑', cost: 210, energy: 0,
      category: 'animal', isAnimal: true, animalType: 'sheep',
      desc: 'Fluffy pasture sheep. Grows soft high-value Merino Wool when petted.'
    },
    drone: {
      id: 'drone', name: 'Agri-Drone Bot', icon: '🛸', cost: 340, energy: 5,
      category: 'auto', isDrone: true,
      desc: 'Autonomous hovering helper! Waters dry plots & harvests ripe crops automatically.'
    }
  },

  TOOLS: [
    { id: 'hand',    key: '1', name: 'Hand',    icon: '🤲', hint: 'Harvest, pet, collect, load machines, sleep or shop' },
    { id: 'hoe',     key: '2', name: 'Hoe',     icon: '⛏️', hint: 'Till soil & loosen earth (upgrade for wider AoE)' },
    { id: 'water',   key: '3', name: 'Can',     icon: '💧', hint: 'Water crops (refill at Pond)' },
    { id: 'scythe',  key: '4', name: 'Scythe',  icon: '🪓', hint: 'Wide harvest & clear weeds for fiber' },
    { id: 'compost', key: '5', name: 'Compost', icon: '🌱', hint: 'Enrich N-P-K + Organic Mulch' },
    { id: 'seed',    key: '6', name: 'Seeds',   icon: '🌰', hint: 'Plant active seed on tilled soil' },
    { id: 'rod',     key: '7', name: 'Rod',     icon: '🎣', hint: 'Cast into River Pier or Pond to fish!' }
  ],

  UPGRADES: {
    hoe:   [
      { level: 1, name: 'Timber Hoe',   cost: 0,   area: 1, stamina: 4 },
      { level: 2, name: 'Copper Hoe',   cost: 180, area: 3, stamina: 3 },
      { level: 3, name: 'Solarpunk Hoe',cost: 420, area: 9, stamina: 2 }
    ],
    water: [
      { level: 1, name: 'Tin Can',       cost: 0,   max: 16, area: 1, stamina: 3 },
      { level: 2, name: 'Brass Can',     cost: 170, max: 32, area: 3, stamina: 2 },
      { level: 3, name: 'Hydro Mist Can',cost: 390, max: 60, area: 9, stamina: 1 }
    ],
    scythe:[
      { level: 1, name: 'Iron Scythe',  cost: 0,   area: 1 },
      { level: 2, name: 'Gilded Scythe',cost: 160, area: 5 },
      { level: 3, name: 'Aero Scythe',  cost: 360, area: 9 }
    ]
  },

  TECH_TREE: [
    { id: 'living_soil',   name: 'Living Soil',       icon: '🧬', cost: 40,  req: null,          desc: 'Crops deplete 30% less N-P-K & compost gives +45% humus.' },
    { id: 'pollinators',   name: 'Wild Pollinators',  icon: '🐝', cost: 55,  req: null,          desc: 'Apiary hives produce honey 40% faster & boost aura to +32%.' },
    { id: 'drip_tech',     name: 'Drip Engineering',  icon: '💦', cost: 65,  req: null,          desc: 'Sprinklers hydrate a wider +20 moisture & evaporation drops 18%.' },
    { id: 'artisan_craft', name: 'Artisan Mastery',   icon: '🏺', cost: 85,  req: 'living_soil', desc: 'Processed goods (Flour, Jam, Cheese, Sauce) sell for +25%!' },
    { id: 'heirloom_gen',  name: 'Heirloom Genetics', icon: '✨', cost: 110, req: 'pollinators', desc: 'Double chance of Gold & Starlight quality harvests.' },
    { id: 'solar_grid',    name: 'Smart Solar Grid',  icon: '⚡', cost: 95,  req: 'drip_tech',   desc: 'All buildings require 0 energy deficit penalty & Drone speed +45%.' }
  ],

  MILESTONES: [
    { id: 'm_harvest3',  title: 'First Bounty',        icon: '🍓', target: 3,   metric: 'harvested', reward: 90,  xp: 25, desc: 'Harvest 3 ripe crops.' },
    { id: 'm_rotate',    title: 'Living Rotation',     icon: '🍀', target: 2,   metric: 'rotations', reward: 140, xp: 40, desc: 'Plant rotated crops for bonus vigor twice.' },
    { id: 'm_artisan',   title: 'Artisan Homestead',   icon: '🥯', target: 1,   metric: 'crafted',   reward: 160, xp: 45, desc: 'Craft any artisan good (Flour, Jam, Cheese, Compost).' },
    { id: 'm_contract',  title: 'Trusted Grower',      icon: '📜', target: 1,   metric: 'contracts', reward: 180, xp: 50, desc: 'Complete a Daily Harvest Contract.' },
    { id: 'm_animals',   title: 'Warm Pasture',        icon: '🐄', target: 3,   metric: 'animals',   reward: 220, xp: 60, desc: 'Care for 3+ farm animals on the homestead.' },
    { id: 'm_build',     title: 'Solarpunk Architect', icon: '☀️', target: 7,   metric: 'structures',reward: 260, xp: 75, desc: 'Have 7+ structures placed across Verdantia.' },
    { id: 'm_drone',     title: 'Sky Automation',      icon: '🛸', target: 1,   metric: 'drones',    reward: 300, xp: 90, desc: 'Deploy an autonomous Agri-Drone Bot.' },
    { id: 'm_rich',      title: 'Golden Harvest',      icon: '🏆', target: 1200,metric: 'earned',    reward: 400, xp: 120,desc: 'Earn 1,200🪙 total lifetime gold.' }
  ],

  QUALITY: [
    { id: 'normal',    name: 'Standard',  mult: 1.0,  badge: '',   color: '#cfd8dc' },
    { id: 'silver',    name: 'Silver',    mult: 1.25, badge: '★',  color: '#dce8f2' },
    { id: 'gold',      name: 'Gold',      mult: 1.6,  badge: '★★', color: '#f7c948' },
    { id: 'starlight', name: 'Royal',     mult: 2.1,  badge: '✦',  color: '#f5a5c0' }
  ]
};

// Apply friend-editable mod-config.json overrides live!
FS.applyModConfig = function (mod) {
  if (!mod) return;
  FS.MOD = mod;
  if (typeof mod.startingMoney === 'number') FS.CONFIG.STARTING_MONEY = mod.startingMoney;
  if (typeof mod.daySpeedSecondsPerMin === 'number') FS.CONFIG.BASE_SECONDS_PER_GAME_MIN = mod.daySpeedSecondsPerMin;
  if (mod.crops && typeof mod.crops === 'object') {
    Object.entries(mod.crops).forEach(([id, patch]) => {
      if (FS.CONFIG.CROPS[id]) Object.assign(FS.CONFIG.CROPS[id], patch);
    });
  }
  if (mod.defaultMultiplayerUrl && FS.MP && !FS.MP.getConfig().url) {
    FS.MP.saveCfg({ url: mod.defaultMultiplayerUrl });
  }
};

// Preload mod-config.json silently (also supports localStorage override from in-game Mod Editor!)
(function loadModDefaults() {
  try {
    const saved = localStorage.getItem('kampong_mod_override_v1');
    if (saved) {
      FS.applyModConfig(JSON.parse(saved));
      return;
    }
  } catch {}
  fetch('data/mod-config.json')
    .then(r => r.ok ? r.json() : null)
    .then(d => { if (d) FS.applyModConfig(d); })
    .catch(() => {});
})();
