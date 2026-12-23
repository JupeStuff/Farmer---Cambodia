window.FS = window.FS || {};

FS.Engine = (function () {
  const C = FS.CONFIG;
  const W = FS.World;
  const R = FS.Renderer;
  const A = FS.Audio;
  const UI = FS.UI;

  const SAVE_KEY = 'verdantia_farming_sim_v1';
  const SETTINGS_KEY = 'verdantia_settings_v1';
  let settings = { quality: 'balanced', showFloats: true, showMinimap: true, thirdDist: 6.8, orbitSens: 1.0, invertOrbit: false, volume: 0.85, autoSave: true };
  let state = null;
  let started = false;
  let pausedForSummary = false;
  let keys = {};
  let hoverTile = null;
  let pointerDown = false;
  let orbitDragging = false;
  let lastMouseX = 0, lastMouseY = 0;
  let lastPaintedKey = '';
  let lastTs = 0;
  let touchVec = { x: 0, z: 0 };
  let isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  let fpsAvg = 60, lowFpsTicks = 0, autoDowngraded = false, tabPaused = false;
  let activeTouches = new Map(), lastPinchDist = 0, lastTwoMidX = 0;
  let fishing = { active: false, phase: 'idle', timer: 0, bobber: null, fish: null, cursor: 0, dir: 1, zoneStart: 0.35, zoneWidth: 0.28 };

  function cancelFishing() {
    fishing.active = false;
    fishing.phase = 'idle';
    fishing.bobber = null;
    UI.updateFishingUI(fishing);
  }

  function startFishing(tx, ty) {
    if (!spendStamina(4)) return;
    fishing = {
      active: true, phase: 'waiting', timer: 1.5 + Math.random() * 2.5,
      bobber: { x: tx + 0.5, y: ty + 0.5 }, fish: W.rollFish(state),
      cursor: 0, dir: 1, zoneStart: 0.28 + Math.random() * 0.3, zoneWidth: 0.26
    };
    state.farmer.yaw = Math.atan2(tx + 0.5 - state.farmer.x, ty + 0.5 - state.farmer.y);
    A.cast();
    R.spawnBurst(tx, ty, '#bae6fd', 10);
    UI.updateFishingUI(fishing);
  }

  function attemptReel() {
    if (!fishing.active) return;
    if (fishing.phase === 'waiting') {
      UI.toast('Too early! Wait for the splash & bite alert.', 'warn');
      cancelFishing(); return;
    }
    if (fishing.phase === 'bite') {
      const hit = fishing.cursor >= fishing.zoneStart - 0.03 && fishing.cursor <= fishing.zoneStart + fishing.zoneWidth + 0.03;
      const bx = Math.floor(fishing.bobber.x), by = Math.floor(fishing.bobber.y);
      if (hit && fishing.fish) {
        const f = fishing.fish;
        const def = C.ITEMS[f.id];
        W.addItem(state, f.id, 1);
        state.stats.fishCaught = (state.stats.fishCaught || 0) + 1;
        state.dayStats.fishCaught = (state.dayStats.fishCaught || 0) + 1;
        awardXp(f.xp, bx, by);
        R.spawnBurst(bx, by, '#6cc5f0', 16);
        R.spawnFloat(bx, by, `Caught ${def.icon} ${def.name}!`, '#ffe08a');
        A.fishCatch();
        UI.toast(`🎣 Caught ${def.icon} ${def.name}! (+${f.xp} XP)`, 'gold');
        checkMilestones();
      } else {
        A.error();
        R.spawnFloat(bx, by, 'Escaped!', '#fca5a5');
        UI.toast('The fish slipped off the hook — try again!', 'warn');
      }
      cancelFishing();
      UI.updateHUD(state);
    }
  }

  function tickFishing(dt) {
    if (!fishing.active) return;
    if (fishing.phase === 'waiting') {
      fishing.timer -= dt;
      if (fishing.timer <= 0) {
        fishing.phase = 'bite';
        fishing.timer = 3.2;
        const bx = Math.floor(fishing.bobber.x), by = Math.floor(fishing.bobber.y);
        R.spawnBurst(bx, by, '#e0f7ff', 14);
        R.spawnFloat(bx, by, '❗ BITE!', '#fde047');
        A.bite();
      }
    } else if (fishing.phase === 'bite') {
      fishing.timer -= dt;
      const spd = (fishing.fish ? fishing.fish.speed : 1) * 1.15;
      fishing.cursor += fishing.dir * spd * dt;
      if (fishing.cursor >= 1) { fishing.cursor = 1; fishing.dir = -1; }
      if (fishing.cursor <= 0) { fishing.cursor = 0; fishing.dir = 1; }
      if (fishing.timer <= 0) {
        UI.toast('The fish got away!', 'warn');
        cancelFishing();
      }
    }
    UI.updateFishingUI(fishing);
  }

  function tryNpcClick(tx, ty) {
    for (const npc of (state.npcs || [])) {
      if (Math.hypot(npc.x - (tx + 0.5), npc.y - (ty + 0.5)) < 1.15) {
        A.hello();
        UI.showNpcDialog(state, npc.id);
        return true;
      }
    }
    return false;
  }

  function awardXp(amount, tx = state.farmer.x - 0.5, ty = state.farmer.y - 0.5) {
    const lvls = W.grantXp(state, amount);
    if (lvls > 0) {
      A.unlockTech();
      R.spawnBurst(tx, ty, '#ffe066', 20);
      R.spawnFloat(tx, ty, `LEVEL UP! Lv.${state.level} 🎉`, '#ffe066');
      UI.toast(`🎉 Level Up! Lv.${state.level} (+8 Max Stamina, +${state.level * 40}🪙 bonus!)`, 'gold');
    }
  }

  function checkMilestones() {
    for (const m of C.MILESTONES) {
      if (state.milestonesDone && state.milestonesDone[m.id]) continue;
      if (W.getMilestoneProgress(state, m) >= m.target) {
        state.milestonesDone[m.id] = true;
        state.money += m.reward;
        state.dayStats.earned += m.reward;
        state.stats.totalEarned += m.reward;
        awardXp(m.xp);
        A.unlockTech();
        UI.toast(`🏆 Milestone: ${m.title}! +${m.reward}🪙 & +${m.xp} XP`, 'gold');
      }
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) settings = Object.assign(settings, JSON.parse(raw));
    } catch (e) {}
  }

  function applySettings(patch) {
    if (patch) settings = Object.assign(settings, patch);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
    R.applySettings(settings);
    A.setVolume(settings.volume);
    const mm = document.getElementById('minimapWrap');
    if (mm && started) mm.classList.toggle('hidden', !settings.showMinimap);
  }

  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
    if (FS.MP && FS.MP.getStatus() === 'online') FS.MP.sendWorldSync(state, false);
  }

  function triggerWave() {
    if (R.playFarmerAction) R.playFarmerAction('Wave', 1.35);
    if (FS.MP) FS.MP.sendWave();
    A.hello();
    UI.toast('👋 You waved hello!');
  }

  function initSplashAndTitle() {
    const splash = document.getElementById('splashIntro');
    const title = document.getElementById('titleScreen');
    if (!splash) { if (title) title.classList.remove('hidden'); return; }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      splash.classList.add('fade-out');
      if (title) title.classList.remove('hidden');
      setTimeout(() => splash.classList.add('hidden'), 900);
    };
    splash.addEventListener('click', finish);
    window.addEventListener('keydown', finish, { once: true });
    setTimeout(finish, 3300);
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.tiles ? W.migrateState(parsed) : null;
    } catch (e) { return null; }
  }

  function getAreaOffsets(levelArea) {
    if (levelArea >= 9) {
      const o = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) o.push([dx, dy]);
      return o;
    }
    if (levelArea >= 5) return [[0,0],[1,0],[-1,0],[0,1],[0,-1]];
    if (levelArea >= 3) return [[0,0],[1,0],[-1,0]];
    return [[0,0]];
  }

  function walkFarmerNear(tx, ty) {
    state.farmer.tx = W.clamp(tx + 0.5, 0.8, C.MAP_W - 0.8);
    state.farmer.ty = W.clamp(ty + 0.5, 3.2, C.MAP_H - 0.8);
  }

  function spendStamina(cost) {
    if (state.stamina < cost) {
      UI.toast('Tired! Eat a snack in Barn (I) or sleep in Cottage (F).', 'warn');
      A.error();
      return false;
    }
    state.stamina = Math.max(0, state.stamina - cost);
    return true;
  }

  function harvestTile(tile, silent = false) {
    if (!tile.crop || tile.crop.progress < 1) return false;
    const cdef = C.CROPS[tile.crop.id];
    const qIdx = W.rollHarvestQuality(state, tile, cdef);
    const q = C.QUALITY[qIdx];
    W.addItem(state, tile.crop.id, 1, qIdx);
    state.dayStats.harvested++;
    state.stats.totalHarvested++;

    // Harvest Combo Streak bonus!
    state.combo = (state.comboTimer > 0) ? Math.min(5, (state.combo || 0) + 1) : 1;
    state.comboTimer = 4.0;
    const comboBonusGold = state.combo >= 2 ? state.combo * 4 : 0;
    if (comboBonusGold > 0) {
      state.money += comboBonusGold;
      state.dayStats.earned += comboBonusGold;
      state.stats.totalEarned += comboBonusGold;
    }
    const xpGain = Math.round(cdef.xp * (1 + (state.combo - 1) * 0.18));
    awardXp(xpGain, tile.x, tile.y);

    tile.lastCrop = tile.crop.id;
    tile.lastCropRole = cdef.role;
    if (cdef.multi) {
      tile.crop.progress = 0.35;
      tile.crop.regrow = true;
    } else {
      tile.crop = null;
    }
    R.spawnBurst(tile.x, tile.y, qIdx >= 2 ? '#f7c948' : cdef.color, 12);
    const comboTxt = state.combo >= 2 ? ` ×${state.combo}` : '';
    R.spawnFloat(tile.x, tile.y, `+1 ${cdef.icon}${q.badge ? ' ' + q.badge : ''}${comboTxt}`, q.color);
    if (!silent) A.harvest(qIdx);
    checkMilestones();
    return true;
  }

  function interactMachine(tile) {
    const st = tile.struct;
    if (!st) return false;
    if (st.ready) {
      const it = C.ITEMS[st.ready.itemId];
      W.addItem(state, st.ready.itemId, st.ready.count || 1);
      state.dayStats.crafted++;
      state.stats.crafted = (state.stats.crafted || 0) + 1;
      awardXp(14, tile.x, tile.y);
      R.spawnBurst(tile.x, tile.y, '#f7c948', 12);
      R.spawnFloat(tile.x, tile.y, `+${st.ready.count || 1} ${it.icon}`, '#ffe08a');
      A.harvest(2);
      st.ready = null;
      checkMilestones();
      return true;
    }
    if (st.job) {
      const pct = Math.round((st.job.elapsed / st.job.hours) * 100);
      UI.toast(`Processing... ${pct}% complete.`);
      return true;
    }
    if (st.id === 'windmill') {
      if (W.consumeItem(state, 'wheat', 1)) {
        st.job = { output: 'flour', count: 1, hours: 3.5, elapsed: 0 };
        A.build(); UI.toast('Windmill started: Wheat → Artisan Flour!');
        R.spawnFloat(tile.x, tile.y, 'Milling...', '#f7f1de');
      } else UI.toast('Need 1 Golden Wheat to mill flour.', 'warn');
      return true;
    }
    if (st.id === 'cheese') {
      if (W.consumeItem(state, 'milk', 1)) {
        st.job = { output: 'cheese', count: 1, hours: 4.5, elapsed: 0 };
        A.build(); UI.toast('Cheese Press started: Milk → Aged Cheese!');
      } else UI.toast('Need 1 Fresh Milk to press cheese.', 'warn');
      return true;
    }
    if (st.id === 'vat') {
      for (const rec of C.RECIPES.vat) {
        if ((state.inventory[rec.input] || 0) > 0) {
          W.consumeItem(state, rec.input, 1);
          st.job = { output: rec.output, count: 1, hours: rec.hours, elapsed: 0 };
          A.build(); UI.toast(`Preserve Vat started: ${rec.label}!`);
          return true;
        }
      }
      UI.toast('Need Strawberry, Starlight Berry, Tomato, or Pumpkin.', 'warn');
      return true;
    }
    if (st.id === 'composter') {
      for (const rec of C.RECIPES.composter) {
        if ((state.inventory[rec.input] || 0) > 0) {
          W.consumeItem(state, rec.input, 1);
          st.job = { output: rec.output, count: rec.count || 2, hours: rec.hours, elapsed: 0 };
          A.compost(); UI.toast(`Compost Bin started: ${rec.label}!`);
          return true;
        }
      }
      UI.toast('Need Plant Fiber, Clover, or Carrot to compost.', 'warn');
      return true;
    }
    if (st.id === 'hive') {
      UI.toast(`Bees making honey (${Math.round((st.honeyProgress || 0) * 100)}%). Add flowers nearby!`);
      return true;
    }
    return false;
  }

  function tryAnimalClick(tx, ty) {
    for (const a of state.animals) {
      if (Math.hypot(a.x - (tx + 0.5), a.y - (ty + 0.5)) < 0.85) {
        if (a.productReady) {
          const it = C.ITEMS[a.productReady];
          W.addItem(state, a.productReady, 1);
          state.xp += 10;
          R.spawnBurst(a.x - 0.5, a.y - 0.5, '#ffe08a', 10);
          R.spawnFloat(a.x - 0.5, a.y - 0.5, `+1 ${it.icon}`, '#ffe08a');
          A.harvest(a.productReady === 'goldegg' ? 2 : 0);
          a.productReady = null;
        } else if (!a.petted) {
          a.petted = true;
          a.happiness = Math.min(100, a.happiness + 14);
          a.hunger = Math.max(0, a.hunger - 25);
          state.stats.animalsPetted = (state.stats.animalsPetted || 0) + 1;
          awardXp(5, a.x - 0.5, a.y - 0.5);
          R.spawnBurst(a.x - 0.5, a.y - 0.5, '#f87171', 6);
          A.pet();
          A.animal(a.type);
          const nm = a.type === 'cow' ? 'Cow' : a.type === 'sheep' ? 'Sheep' : 'Chicken';
          UI.toast(`${nm} feels loved! (${a.happiness}% joy)`);
        } else {
          A.animal(a.type);
          UI.toast(`Happy ${a.type} (${a.happiness}% joy)`);
        }
        return true;
      }
    }
    return false;
  }

  function placeBuildAt(tx, ty) {
    const id = state.placingBuild;
    if (!id) return;
    const def = C.BUILDABLES[id];
    const t = W.getTile(state, tx, ty);
    if (!t || state.money < def.cost) {
      A.error(); UI.toast('Not enough gold!', 'warn'); return;
    }

    if (id === 'greenhouse') {
      if (t.base === 'water' || t.base === 'cottage' || t.base === 'market' || t.greenhouse) {
        A.error(); UI.toast('Choose an open farm plot for Glasshouse.', 'warn'); return;
      }
      t.greenhouse = true;
      t.tilled = true;
      t.tree = null; t.stone = false; t.weed = false;
      state.money -= def.cost;
      A.build(); R.spawnBurst(tx, ty, '#93e5f7', 12);
      UI.toast('Glasshouse Tile placed! Year-round climate active.');
      return;
    }

    if (id === 'path') {
      if (t.base !== 'grass' || t.tilled || t.struct) { A.error(); return; }
      t.base = 'path'; t.weed = false; t.stone = false;
      state.money -= def.cost; A.build();
      return;
    }

    if (t.base === 'water' || t.base === 'cottage' || t.base === 'market' || t.struct || t.crop || t.tree) {
      A.error(); UI.toast('Tile occupied — pick an open spot!', 'warn'); return;
    }
    t.stone = false; t.weed = false; t.tilled = false;
    t.struct = { id, honeyProgress: 0, job: null, ready: null };
    state.money -= def.cost;
    A.build();
    R.spawnBurst(tx, ty, '#f2be42', 14);
    UI.toast(`Placed ${def.name}!`);
    if (state.money < def.cost) state.placingBuild = null;
    checkMilestones();
    UI.updateHUD(state);
    saveGame();
  }

  function applyToolAt(tx, ty, isDrag = false) {
    const t = W.getTile(state, tx, ty);
    if (!t) return;

    if (state.placingBuild) {
      placeBuildAt(tx, ty);
      return;
    }

    // Direct building shortcuts (even with any tool!)
    if (!isDrag && t.base === 'cottage') { doSleep(); return; }
    if (!isDrag && t.base === 'market') { UI.openModal('market', 'sell', state); A.click(); return; }

    // Talk to friendly NPCs!
    if (!isDrag && tryNpcClick(tx, ty)) return;

    // Fishing Rod casts into River or Pond!
    if (state.selectedTool === 'rod') {
      if (t.base === 'water') { startFishing(tx, ty); return; }
      UI.toast('Aim your Fishing Rod (7) at River or Pond water!', 'warn');
      return;
    }

    // Refill watering can at pond/dock
    if (t.base === 'water' || t.base === 'dock') {
      const maxW = C.UPGRADES.water[state.tools.water - 1].max;
      if (state.waterLevel < maxW) {
        state.waterLevel = maxW;
        A.water();
        R.spawnFloat(tx, ty, 'Can Refilled!', '#6cc5f0');
        UI.updateHUD(state);
      } else if (t.base === 'water' && !isDrag) {
        startFishing(tx, ty);
      }
      return;
    }

    state.farmer.swing = 1;
    // Play matching authentic Blender 5.3 skeletal animation!
    if (R.playFarmerAction) {
      const aMap = { hoe: 'Hoe', water: 'Water', scythe: 'Scythe', compost: 'Plant', seed: 'Plant', rod: 'Fish_Cast', hand: 'Harvest' };
      R.playFarmerAction(aMap[state.selectedTool] || 'Harvest', state.selectedTool === 'water' ? 1.1 : 0.9);
    }
    walkFarmerNear(tx, ty);

    // 1. Hand / Smart Interact
    if (state.selectedTool === 'hand') {
      if (!isDrag && tryAnimalClick(tx, ty)) { UI.updateHUD(state); return; }
      if (t.struct && interactMachine(t)) { UI.updateHUD(state); return; }
      if (harvestTile(t)) { UI.updateHUD(state); return; }
      if (t.weed) {
        t.weed = false; W.addItem(state, 'fiber', 1);
        A.till(); R.spawnBurst(tx, ty, '#63c476', 8);
        R.spawnFloat(tx, ty, '+1 🌿', '#a7f0b6'); UI.updateHUD(state); return;
      }
      if (t.stone) {
        if (!spendStamina(3)) return;
        t.stone = false; W.addItem(state, 'stone', 2);
        A.build(); R.spawnBurst(tx, ty, '#cbd5e1', 9);
        R.spawnFloat(tx, ty, '+2 🪨', '#e2e8f0'); UI.updateHUD(state); return;
      }
      if (t.tilled && !t.crop && (state.seeds[state.selectedSeed] || 0) > 0) {
        // Convenient auto-plant on empty tilled soil!
        plantSeedAt(t);
        return;
      }
      if (t.crop && t.moisture < 50 && state.waterLevel > 0) {
        t.moisture = 100; state.waterLevel--;
        A.water(); R.spawnBurst(tx, ty, '#6cc5f0', 8);
        UI.updateHUD(state); return;
      }
      return;
    }

    // 2. Hoe (till & clear weeds)
    if (state.selectedTool === 'hoe') {
      const up = C.UPGRADES.hoe[state.tools.hoe - 1];
      let did = false;
      for (const [dx, dy] of getAreaOffsets(up.area)) {
        const nt = W.getTile(state, tx + dx, ty + dy);
        if (!nt || nt.base !== 'grass' || nt.struct || nt.tree || nt.stone || nt.tilled) continue;
        if (did || spendStamina(up.stamina)) {
          nt.weed = false; nt.wildflower = null; nt.tilled = true;
          R.spawnBurst(nt.x, nt.y, '#9c6e44', 8);
          did = true;
        }
      }
      if (did) { A.till(); UI.updateHUD(state); }
      return;
    }

    // 3. Watering Can
    if (state.selectedTool === 'water') {
      const up = C.UPGRADES.water[state.tools.water - 1];
      if (state.waterLevel <= 0) {
        A.error(); UI.toast('Watering Can empty! Click the Pond to refill.', 'warn'); return;
      }
      let did = false;
      for (const [dx, dy] of getAreaOffsets(up.area)) {
        const nt = W.getTile(state, tx + dx, ty + dy);
        if (!nt || !nt.tilled || state.waterLevel <= 0) continue;
        nt.moisture = 100;
        state.waterLevel--;
        R.spawnBurst(nt.x, nt.y, '#6cc5f0', 7);
        did = true;
      }
      if (did) {
        state.stamina = Math.max(0, state.stamina - up.stamina);
        A.water(); UI.updateHUD(state);
      }
      return;
    }

    // 4. Scythe (wide harvest & weed clear)
    if (state.selectedTool === 'scythe') {
      const up = C.UPGRADES.scythe[state.tools.scythe - 1];
      let did = false;
      for (const [dx, dy] of getAreaOffsets(up.area)) {
        const nt = W.getTile(state, tx + dx, ty + dy);
        if (!nt) continue;
        if (harvestTile(nt, true)) did = true;
        else if (nt.weed) {
          nt.weed = false; W.addItem(state, 'fiber', 1);
          R.spawnBurst(nt.x, nt.y, '#63c476', 7); did = true;
        }
      }
      if (did) { A.harvest(1); UI.updateHUD(state); }
      return;
    }

    // 5. Bio-Compost & Mulch
    if (state.selectedTool === 'compost') {
      if (!t.tilled) { UI.toast('Till soil first before adding Bio-Compost.', 'warn'); return; }
      if (!W.consumeItem(state, 'compost', 1)) {
        A.error(); UI.toast('Out of Bio-Compost! Use the Compost Bin (Fiber/Clover).', 'warn'); return;
      }
      const boost = state.techs.living_soil ? 1.45 : 1.0;
      t.n = W.clamp(t.n + 26 * boost, 0, 100);
      t.p = W.clamp(t.p + 24 * boost, 0, 100);
      t.k = W.clamp(t.k + 24 * boost, 0, 100);
      t.organic = W.clamp(t.organic + 30 * boost, 0, 100);
      t.mulched = 4;
      t.pest = 0;
      A.compost();
      R.spawnBurst(tx, ty, '#8f683c', 12);
      R.spawnFloat(tx, ty, '+NPK & Mulch!', '#a7f0b6');
      UI.updateHUD(state);
      return;
    }

    // 6. Seed Satchel
    if (state.selectedTool === 'seed') {
      plantSeedAt(t);
    }
  }

  function plantSeedAt(t) {
    if (!t.tilled || t.crop || t.struct) {
      if (!t.tilled) UI.toast('Use the Hoe (2) to till soil first!', 'warn');
      return;
    }
    const id = state.selectedSeed;
    if ((state.seeds[id] || 0) <= 0) {
      A.error(); UI.toast(`No ${C.CROPS[id].name} seeds left! Buy at Market (M).`, 'warn'); return;
    }
    state.seeds[id]--;
    const cdef = C.CROPS[id];
    // Crop Rotation System!
    let rotBonus = 1.0;
    if (t.lastCrop === id) {
      rotBonus = 0.85;
      R.spawnFloat(t.x, t.y, 'Soil Fatigue -15%', '#fca5a5');
    } else if (t.lastCropRole === 'legume') {
      rotBonus = 1.4;
      state.stats.rotations = (state.stats.rotations || 0) + 1;
      R.spawnFloat(t.x, t.y, 'N-Surge +40%! 🍀', '#86efac');
    } else if (t.lastCropRole && t.lastCropRole !== cdef.role) {
      rotBonus = 1.25;
      state.stats.rotations = (state.stats.rotations || 0) + 1;
      R.spawnFloat(t.x, t.y, 'Rotation +25%! 🔄', '#ffe08a');
    }
    t.crop = { id, progress: 0.05, health: 100, regrow: false, daysOld: 0, rotationBonus: rotBonus };
    A.plant();
    R.spawnBurst(t.x, t.y, '#d8b77e', 6);
    const inS = t.greenhouse || cdef.seasons.includes(W.getSeason(state).id);
    if (!inS) UI.toast(`Planted off-season — place a Glasshouse tile for protection!`, 'warn');
    checkMilestones();
    UI.updateHUD(state);
  }

  function doSleep() {
    if (pausedForSummary) return;
    pausedForSummary = true;
    const summary = W.advanceDay(state);
    if (settings.autoSave) saveGame();
    A.setRain(state.weather === 'rainy' || state.weather === 'storm');
    UI.updateHUD(state);
    UI.showDaySummary(summary, () => {
      pausedForSummary = false;
      UI.updateHUD(state);
    });
  }

  function startBuild(id) {
    const def = C.BUILDABLES[id];
    if (state.money < def.cost) { A.error(); UI.toast('Not enough gold!', 'warn'); return; }
    if (def.isAnimal) {
      state.money -= def.cost;
      state.animals.push({
        id: 'a' + state.nextEntityId++,
        type: def.animalType,
        x: 6.5 + Math.random() * 4, y: 8.5 + Math.random() * 2.5,
        tx: null, ty: null, dir: 1, hunger: 20, happiness: 85, petted: false,
        productReady: null, bob: 0, wait: 1
      });
      A.animal(def.animalType);
      UI.toast(`Welcome home, new ${def.animalType}! Pet daily for happy yields.`);
      checkMilestones();
      UI.closeModal(); UI.updateHUD(state); saveGame();
      return;
    }
    if (def.isDrone) {
      state.money -= def.cost;
      state.drones.push({
        id: 'd' + state.nextEntityId++, x: 9.5, y: 6.5, hoverPhase: 0, cooldown: 0.4, target: null
      });
      A.unlockTech();
      UI.toast('Agri-Drone deployed! It will harvest ripe crops & water dry soil.');
      checkMilestones();
      UI.closeModal(); UI.updateHUD(state); saveGame();
      return;
    }
    state.placingBuild = id;
    UI.closeModal();
    UI.updateHUD(state);
  }

  function updateFarmer(dt) {
    const f = state.farmer;
    if (f.swing > 0) f.swing = Math.max(0, f.swing - dt * 4.5);

    // Smooth Q/E camera orbiting
    if (!UI.isModalOpen() && !pausedForSummary && started) {
      if (keys['KeyQ']) R.orbitBy(-1.8 * dt);
      if (keys['KeyE']) R.orbitBy(1.8 * dt);
    }

    // Combo timer decay
    if ((state.comboTimer || 0) > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer === 0) state.combo = 0;
    }

    // Vertical Jump & Gravity Physics (true 3D movement!)
    if ((f.z || 0) > 0 || (f.vz || 0) > 0) {
      f.vz = (f.vz || 0) - 18.5 * dt;
      f.z = (f.z || 0) + f.vz * dt;
      if (f.z <= 0) {
        f.z = 0; f.vz = 0;
        R.spawnBurst(Math.floor(f.x), Math.floor(f.y), '#d8c8a8', 5);
      }
    }

    // Camera-relative WASD + virtual touch joystick input vector
    let ix = touchVec.x, iz = touchVec.z;
    if (!UI.isModalOpen() && !pausedForSummary && started) {
      if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    }

    const tileUnder = W.getTile(state, f.x, f.y);
    const speedBoost = tileUnder && tileUnder.base === 'path' ? 1.25 : 1.0;
    const isSprinting = !!(keys['ShiftLeft'] || keys['ShiftRight']);
    f.sprinting = isSprinting;
    const spd = 4.4 * speedBoost * (isSprinting ? 1.42 : 1.0);

    // Subtle stamina recovery near cozy Cottage or Pond dock!
    if (tileUnder && (tileUnder.base === 'dock' || (Math.hypot(f.x - 2.5, f.y - 3.0) < 1.6))) {
      state.stamina = Math.min(state.maxStamina || C.MAX_STAMINA, state.stamina + dt * 5.0);
    }

    if (ix !== 0 || iz !== 0) {
      f.tx = null; f.ty = null;
      const yaw = R.getCamera().yaw;
      const rx = ix * Math.cos(yaw) + iz * Math.sin(yaw);
      const rz = -ix * Math.sin(yaw) + iz * Math.cos(yaw);
      const len = Math.hypot(rx, rz) || 1;
      const vx = rx / len, vz = rz / len;

      if (state.camMode === 'free') {
        R.panFree(vx * 7.5 * dt, vz * 7.5 * dt);
        f.walking = false;
      } else {
        const nx = W.clamp(f.x + vx * spd * dt, 0.7, C.MAP_W - 0.7);
        const ny = W.clamp(f.y + vz * spd * dt, 2.7, C.MAP_H - 0.7);
        const nt = W.getTile(state, nx, ny);
        if (W.isWalkable(nt)) { f.x = nx; f.y = ny; }
        f.yaw = Math.atan2(vx, vz);
        f.facingX = vx; f.facingY = vz;
        f.walking = true;
        f.walkPhase += dt * 11.5;
      }
    } else if (f.tx !== null) {
      const dx = f.tx - f.x, dy = f.ty - f.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.25) { f.tx = null; f.ty = null; f.walking = false; }
      else {
        const nx = f.x + (dx / d) * spd * dt;
        const ny = f.y + (dy / d) * spd * dt;
        const nt = W.getTile(state, nx, ny);
        if (W.isWalkable(nt)) { f.x = nx; f.y = ny; }
        else { f.tx = null; f.ty = null; }
        f.yaw = Math.atan2(dx / d, dy / d);
        f.walking = true; f.walkPhase += dt * 11.5;
      }
    } else {
      f.walking = false;
    }
  }

  function handleDroneActions() {
    state.drones.forEach(dr => {
      if (!dr.readyAction) return;
      const { x, y, act } = dr.readyAction;
      dr.readyAction = null;
      const t = W.getTile(state, x, y);
      if (!t) return;
      if (act === 'harvest' && harvestTile(t, true)) {
        R.spawnFloat(x, y, '🛸 Auto', '#6cc5f0');
        UI.updateHUD(state);
      } else if (act === 'water' && t.tilled) {
        t.moisture = 95;
        R.spawnBurst(x, y, '#6cc5f0', 8);
      }
    });
  }

  function loop(ts) {
    if (tabPaused) { lastTs = 0; requestAnimationFrame(loop); return; }
    if (!lastTs) lastTs = ts;
    const rawDt = (ts - lastTs) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    lastTs = ts;

    // Adaptive FPS guard: smoothly optimize graphics on slower phones/laptops!
    if (started && rawDt > 0.005 && rawDt < 0.5 && !autoDowngraded) {
      fpsAvg = fpsAvg * 0.94 + (1 / rawDt) * 0.06;
      if (fpsAvg < 24) {
        lowFpsTicks++;
        if (lowFpsTicks > 140 && settings.quality !== 'low') {
          const nextQ = settings.quality === 'high' ? 'balanced' : 'low';
          applySettings({ quality: nextQ });
          autoDowngraded = true;
          UI.toast(`⚡ Graphics auto-optimized to ${nextQ.toUpperCase()} for smooth FPS!`);
        }
      } else {
        lowFpsTicks = Math.max(0, lowFpsTicks - 1);
      }
    }

    if (started && !pausedForSummary) {
      W.tickRealTime(state, dt);
      if (fishing.active) tickFishing(dt);
      else updateFarmer(dt);
      handleDroneActions();
      if (state.timeMin >= C.DAY_END_MIN) {
        UI.toast('Midnight approaches — resting until dawn!', 'gold');
        doSleep();
      }
      UI.updateHUD(state);
      UI.updateInspector(state, hoverTile);
      if (UI.updateActionPrompt) UI.updateActionPrompt(state, hoverTile);
    } else {
      W.tickRealTime({ ...state, speed: 0 }, dt);
    }

    R.render(state, dt, !started, fishing);
    requestAnimationFrame(loop);
  }

  function startSession(isNew) {
    A.unlock();
    if (isNew) {
      state = W.createInitialState();
      saveGame();
    }
    started = true;
    document.getElementById('titleScreen').classList.add('hidden');
    document.getElementById('topHud').classList.remove('hidden');
    document.getElementById('bottomHud').classList.remove('hidden');
    document.getElementById('lensBar').classList.remove('hidden');
    document.getElementById('camBar')?.classList.remove('hidden');
    document.getElementById('minimapWrap')?.classList.toggle('hidden', !settings.showMinimap);
    if (isTouchDevice) document.getElementById('touchControls')?.classList.remove('hidden');
    A.setRain(state.weather === 'rainy' || state.weather === 'storm');
    A.dawn();
    UI.updateHUD(state);
    UI.toast('Welcome to Kampong Harvest! Visit the Village Market East & Mekong Pier South!');
  }

  function setupInputs(canvas) {
    canvas.addEventListener('pointermove', e => {
      if (orbitDragging) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX; lastMouseY = e.clientY;
        const dir = settings.invertOrbit ? 1 : -1;
        R.orbitBy(dir * dx * 0.0065 * settings.orbitSens, dy * 0.005 * settings.orbitSens);
        return;
      }
      const tile = R.screenToTile(e.clientX, e.clientY);
      hoverTile = tile;
      R.setHover(tile);
      if (pointerDown && started && tile && !UI.isModalOpen() && !state.placingBuild) {
        const key = `${tile.x},${tile.y}`;
        if (key !== lastPaintedKey && ['hoe', 'water', 'seed', 'scythe', 'compost'].includes(state.selectedTool)) {
          lastPaintedKey = key;
          applyToolAt(tile.x, tile.y, true);
        }
      }
    });
    canvas.addEventListener('pointerdown', e => {
      if (e.button === 2) {
        if (fishing.active) { cancelFishing(); return; }
        if (state.placingBuild) { state.placingBuild = null; UI.updateHUD(state); return; }
        orbitDragging = true;
        lastMouseX = e.clientX; lastMouseY = e.clientY;
        return;
      }
      if (!started || UI.isModalOpen() || pausedForSummary) return;
      A.unlock();
      if (fishing.active) { attemptReel(); return; }
      pointerDown = true;
      const tile = R.screenToTile(e.clientX, e.clientY);
      if (tile) {
        lastPaintedKey = `${tile.x},${tile.y}`;
        applyToolAt(tile.x, tile.y, false);
      }
    });
    window.addEventListener('pointerup', () => { pointerDown = false; orbitDragging = false; lastPaintedKey = ''; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      R.zoomBy(e.deltaY < 0 ? 1.1 : 0.91);
    }, { passive: false });

    // Multi-touch 2-finger pinch-to-zoom & drag orbit for phones / tablets / iPads!
    canvas.addEventListener('touchstart', e => {
      if (!isTouchDevice) {
        isTouchDevice = true;
        if (started) document.getElementById('touchControls')?.classList.remove('hidden');
      }
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastPinchDist = Math.hypot(dx, dy);
        lastTwoMidX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (lastPinchDist > 10) {
          R.zoomBy(dist / lastPinchDist);
        }
        const midX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        R.orbitBy(-(midX - lastTwoMidX) * 0.006 * settings.orbitSens, 0);
        lastPinchDist = dist;
        lastTwoMidX = midX;
      }
    }, { passive: false });
    canvas.addEventListener('touchend', () => { lastPinchDist = 0; }, { passive: true });

    // Pause rendering when app/tab is hidden to save battery on mobile & laptops
    document.addEventListener('visibilitychange', () => {
      tabPaused = document.hidden;
    });

    window.addEventListener('keydown', e => {
      keys[e.code] = true;
      if (!started) return;
      if (e.code === 'Space' && !UI.isModalOpen() && !pausedForSummary) {
        e.preventDefault();
        if (fishing.active) { attemptReel(); return; }
        if ((state.farmer.z || 0) <= 0.01) {
          state.farmer.vz = 6.8;
          A.click();
        }
        return;
      }
      if (e.code === 'KeyV') {
        const modes = ['thirdperson', 'orbit', 'free'];
        state.camMode = modes[(modes.indexOf(state.camMode || 'thirdperson') + 1) % modes.length];
        UI.toast(`Camera Mode: ${state.camMode.toUpperCase()}`);
        UI.updateHUD(state); return;
      }
      if (e.code === 'KeyR' && !UI.isModalOpen() && !pausedForSummary) {
        const fx = Math.floor(state.farmer.x + (state.farmer.facingX || 0) * 0.9);
        const fy = Math.floor(state.farmer.y + (state.farmer.facingY || 0) * 0.9);
        if (!tryNpcClick(fx, fy) && W.inBounds(fx, fy)) applyToolAt(fx, fy, false);
        return;
      }
      if (e.code === 'Escape') {
        if (fishing.active) { cancelFishing(); return; }
        document.getElementById('npcDialog')?.classList.add('hidden');
        if (state.placingBuild) { state.placingBuild = null; UI.updateHUD(state); }
        else UI.closeModal();
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        const order = ['normal', 'moisture', 'npk', 'aura'];
        state.lens = order[(order.indexOf(state.lens) + 1) % order.length];
        UI.updateHUD(state); return;
      }
      if (['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7'].includes(e.code)) {
        const idx = Number(e.code.replace('Digit','')) - 1;
        if (C.TOOLS[idx]) {
          state.selectedTool = C.TOOLS[idx].id;
          state.placingBuild = null;
          A.click(); UI.updateHUD(state);
        }
        return;
      }
      if (e.code === 'KeyP') { state.speed = state.speed === 0 ? 1 : 0; UI.updateHUD(state); }
      if (e.code === 'KeyM') UI.openModal('market', 'sell', state);
      if (e.code === 'KeyB') UI.openModal('build', 'all', state);
      if (e.code === 'KeyT') UI.openModal('tech', 'research', state);
      if (e.code === 'KeyI') UI.openModal('inventory', 'all', state);
      if (e.code === 'KeyG') UI.openModal('almanac', 'crops', state);
      if (e.code === 'KeyO') UI.openModal('settings', 'general', state);
      if (e.code === 'KeyF') doSleep();
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    window.addEventListener('resize', () => R.resize());

    // Mobile / Tablet Virtual Joystick & Action Buttons
    const pad = document.getElementById('touchPad');
    const knob = document.getElementById('touchKnob');
    if (pad && knob) {
      let activeId = null;
      const updateStick = (clientX, clientY) => {
        const r = pad.getBoundingClientRect();
        const maxR = r.width * 0.36;
        let dx = clientX - (r.left + r.width / 2);
        let dy = clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        touchVec.x = dx / maxR; touchVec.z = dy / maxR;
      };
      pad.addEventListener('pointerdown', e => { e.stopPropagation(); activeId = e.pointerId; pad.setPointerCapture(e.pointerId); updateStick(e.clientX, e.clientY); });
      pad.addEventListener('pointermove', e => { if (e.pointerId === activeId) { e.stopPropagation(); updateStick(e.clientX, e.clientY); } });
      const endStick = (e) => { if (e.pointerId === activeId) { activeId = null; touchVec.x = 0; touchVec.z = 0; knob.style.transform = 'translate(-50%, -50%)'; } };
      pad.addEventListener('pointerup', endStick); pad.addEventListener('pointercancel', endStick);
    }
    const tj = document.getElementById('tBtnJump');
    if (tj) tj.addEventListener('click', () => {
      if (fishing.active) { attemptReel(); return; }
      if ((state.farmer.z || 0) <= 0.01) { state.farmer.vz = 6.8; A.click(); }
    });
    const ta = document.getElementById('tBtnAct');
    if (ta) ta.addEventListener('click', () => {
      if (fishing.active) { attemptReel(); return; }
      const fx = Math.floor(state.farmer.x + (state.farmer.facingX || 0) * 0.9);
      const fy = Math.floor(state.farmer.y + (state.farmer.facingY || 0) * 0.9);
      if (!tryNpcClick(fx, fy) && W.inBounds(fx, fy)) applyToolAt(fx, fy, false);
    });
  }

  function init() {
    loadSettings();
    const saved = loadGame();
    state = saved || W.createInitialState();
    if (saved) document.getElementById('btnContinue').classList.remove('hidden');

    const canvas = document.getElementById('gameCanvas');
    R.init(canvas);
    applySettings();
    setupInputs(canvas);

    UI.bind({
      getState: () => state,
      getSettings: () => settings,
      updateSettings: applySettings,
      manualSave: () => { saveGame(); A.coin(); UI.toast('Game saved to browser storage!'); },
      exportSave: () => {
        const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `verdantia-day${state.day}.json`; a.click();
        URL.revokeObjectURL(url); UI.toast('Save backup downloaded!');
      },
      importSave: (file) => {
        const rd = new FileReader();
        rd.onload = () => {
          try {
            const p = JSON.parse(rd.result);
            if (p && p.tiles) { state = W.migrateState(p); saveGame(); UI.updateHUD(state); UI.toast('Save loaded!'); }
          } catch (e) { UI.toast('Invalid save file.', 'warn'); }
        };
        rd.readAsText(file);
      },
      resetFarm: () => { state = W.createInitialState(); saveGame(); UI.updateHUD(state); UI.toast('Started a fresh homestead!'); },
      selectTool: (t) => { state.selectedTool = t; state.placingBuild = null; UI.updateHUD(state); },
      selectSeed: (s) => { state.selectedSeed = s; UI.updateHUD(state); },
      setSpeed: (sp) => { state.speed = sp; UI.updateHUD(state); },
      setLens: (l) => { state.lens = l; UI.updateHUD(state); },
      orbitCam: (dy) => { R.orbitBy(dy); },
      cycleCamMode: () => {
        const modes = ['thirdperson', 'orbit', 'free'];
        state.camMode = modes[(modes.indexOf(state.camMode || 'thirdperson') + 1) % modes.length];
        UI.toast(`Camera Mode: ${state.camMode.toUpperCase()}`);
        UI.updateHUD(state);
      },
      sellSurplus: () => {
        const reserve = {};
        state.contracts.forEach(q => { if (!q.done) reserve[q.itemId] = (reserve[q.itemId] || 0) + q.qty; });
        let soldAny = 0, total = 0;
        Object.keys(state.inventory).forEach(id => {
          if (['compost','fiber','stone'].includes(id)) return;
          const sellQty = Math.max(0, (state.inventory[id] || 0) - (reserve[id] || 0));
          if (sellQty <= 0) return;
          for (let i = 0; i < sellQty; i++) {
            let qIdx = 0;
            if (state.qualityBag[id]) {
              for (let q = 3; q >= 0; q--) {
                if ((state.qualityBag[id][q] || 0) > 0) { qIdx = q; state.qualityBag[id][q]--; break; }
              }
            }
            total += W.getSellPrice(state, id, qIdx);
            state.inventory[id]--; soldAny++;
          }
        });
        if (soldAny > 0) {
          state.money += total; state.dayStats.earned += total; state.stats.totalEarned += total;
          A.coin(); UI.toast(`Sold ${soldAny} surplus items for +${total}🪙! (Quest items saved)`, 'gold');
          checkMilestones(); UI.updateHUD(state); saveGame();
        } else UI.toast('No extra surplus items to sell (quest items kept safe!).');
      },
      resetCam: () => { R.resetCamera(); UI.toast('Camera reset'); },
      wave: triggerWave,
      cancelBuild: () => { state.placingBuild = null; UI.updateHUD(state); },
      startBuild,
      sleep: doSleep,
      buySeed: (id, qty) => {
        const cost = C.CROPS[id].seedCost * qty;
        if (state.money < cost) { A.error(); return; }
        state.money -= cost;
        state.seeds[id] = (state.seeds[id] || 0) + qty;
        state.selectedSeed = id;
        A.coin(); UI.toast(`Bought ${qty}× ${C.CROPS[id].name} seeds`);
        UI.updateHUD(state); saveGame();
      },
      sellItem: (id, qty) => {
        if ((state.inventory[id] || 0) < qty || qty <= 0) return;
        let total = 0;
        for (let i = 0; i < qty; i++) {
          let qIdx = 0;
          if (state.qualityBag[id]) {
            for (let q = 3; q >= 0; q--) {
              if ((state.qualityBag[id][q] || 0) > 0) { qIdx = q; state.qualityBag[id][q]--; break; }
            }
          }
          total += W.getSellPrice(state, id, qIdx);
          state.inventory[id]--;
        }
        state.money += total;
        state.dayStats.earned += total;
        state.stats.totalEarned += total;
        A.coin(); UI.toast(`Sold ${qty}× ${(C.CROPS[id] || C.ITEMS[id]).name} for +${total}🪙`, 'gold');
        checkMilestones();
        UI.updateHUD(state); saveGame();
      },
      completeContract: (cid) => {
        const ct = state.contracts.find(c => c.id === cid);
        if (!ct || ct.done || !W.consumeItem(state, ct.itemId, ct.qty)) return;
        ct.done = true;
        if (ct.npcId) {
          const npc = (state.npcs || []).find(n => n.id === ct.npcId);
          if (npc) npc.friendship = Math.min(5, (npc.friendship || 1) + 1);
        }
        state.money += ct.reward;
        state.dayStats.earned += ct.reward;
        state.stats.totalEarned += ct.reward;
        state.stats.contracts = (state.stats.contracts || 0) + 1;
        awardXp(ct.xp);
        A.unlockTech(); UI.toast(`Contract complete! +${ct.reward}🪙 & +${ct.xp} XP`, 'gold');
        checkMilestones();
        UI.updateHUD(state); saveGame();
      },
      unlockTech: (tid) => {
        const t = C.TECH_TREE.find(x => x.id === tid);
        if (!t || state.techs[tid] || state.xp < t.cost) return;
        state.xp -= t.cost;
        state.techs[tid] = true;
        A.unlockTech(); UI.toast(`Research Unlocked: ${t.name}!`, 'gold');
        UI.updateHUD(state); saveGame();
      },
      upgradeTool: (tool) => {
        const lvl = state.tools[tool];
        const next = C.UPGRADES[tool][lvl];
        if (!next || state.money < next.cost) return;
        state.money -= next.cost;
        state.tools[tool]++;
        if (tool === 'water') state.waterLevel = next.max;
        A.unlockTech(); UI.toast(`Upgraded to ${next.name}!`, 'gold');
        UI.updateHUD(state); saveGame();
      },
      eatItem: (id) => {
        const def = C.ITEMS[id];
        if (!def || !def.edible || !W.consumeItem(state, id, 1)) return;
        state.stamina = Math.min(C.MAX_STAMINA, state.stamina + def.edible);
        A.pet(); UI.toast(`Yum! Restored +${def.edible}⚡ stamina.`);
        UI.updateHUD(state);
      }
    });

    document.getElementById('btnContinue').onclick = () => startSession(false);
    document.getElementById('btnNewGame').onclick = () => startSession(true);
    const joinBtn = document.getElementById('btnTitleJoin');
    if (joinBtn) joinBtn.onclick = () => { startSession(false); UI.openMultiplayerModal(); };

    // Keyboard shortcuts for Wave (H) & Multiplayer (U)
    window.addEventListener('keydown', (e) => {
      if (!started || UI.isModalOpen() || document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      if (e.key === 'h' || e.key === 'H') triggerWave();
      if (e.key === 'u' || e.key === 'U') UI.openMultiplayerModal();
    });

    // Multiplayer live event wiring
    if (FS.MP) {
      FS.MP.on('world', (remoteWorld) => {
        if (remoteWorld && Array.isArray(remoteWorld.tiles)) {
          state = W.migrateState(remoteWorld);
          UI.updateHUD(state);
          UI.toast('☁️ Synced shared village from server!', 'gold');
        }
      });
      FS.MP.on('wave', (msg) => {
        UI.toast(`👋 ${msg.name} waved hello!`, 'gold');
      });
      FS.MP.on('mod_updated', () => {
        fetch('data/mod-config.json').then(r => r.json()).then(d => {
          if (FS.applyModConfig) FS.applyModConfig(d);
          UI.toast('🛠️ Server mod-config updated live!', 'gold');
          UI.updateHUD(state);
        }).catch(() => {});
      });
      if (FS.MP.getConfig().url) FS.MP.connect();
    }

    initSplashAndTitle();
    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', init);
  return { getState: () => state };
})();
