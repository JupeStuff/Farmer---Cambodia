window.FS = window.FS || {};

FS.UI = (function () {
  const C = FS.CONFIG;
  const W = FS.World;
  const A = FS.Audio;

  let activeModal = null; // 'market' | 'build' | 'tech' | 'inventory' | 'almanac' | 'settings' | null
  let activeTab = '';
  let marketFilter = 'all';
  let invSearch = '';
  let invSort = 'value';
  let lastMinimapTime = 0;
  let hooks = {};

  function fmtClock(min) {
    const h = Math.floor(min / 60) % 24;
    const m = Math.floor(min % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function toast(msg, kind = 'normal') {
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'warn' ? ' warn' : kind === 'gold' ? ' gold' : '');
    el.textContent = msg;
    const box = document.getElementById('toasts');
    box.appendChild(el);
    setTimeout(() => el.remove(), 3250);
  }

  function sparklineSVG(history, up) {
    const w = 68, h = 22;
    const min = 0.68, max = 1.52;
    const pts = history.map((v, i) => {
      const x = (i / Math.max(1, history.length - 1)) * w;
      const y = h - ((v - min) / (max - min)) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="${up ? '#63c476' : '#ee6f57'}" stroke-width="2" points="${pts}" /></svg>`;
  }

  let lastHotbarSig = '';
  let lastChipSig = '';
  let lastInspSig = '';

  function buildHotbar(state) {
    const sig = [
      state.selectedTool,
      state.selectedSeed,
      state.waterLevel,
      state.tools.water,
      state.inventory.compost || 0,
      state.seasonIndex,
      ...Object.keys(C.CROPS).map(k => state.seeds[k] || 0)
    ].join('|');
    if (sig === lastHotbarSig) return;
    lastHotbarSig = sig;

    const hb = document.getElementById('hotbar');
    const maxW = C.UPGRADES.water[state.tools.water - 1].max;
    hb.innerHTML = C.TOOLS.map(t => {
      let extra = '';
      if (t.id === 'water') {
        const pct = Math.round((state.waterLevel / maxW) * 100);
        extra = `<div class="s-water"><div style="width:${pct}%"></div></div>`;
      } else if (t.id === 'compost') {
        extra = `<span class="s-count">${state.inventory.compost || 0}</span>`;
      } else if (t.id === 'seed') {
        const sd = state.seeds[state.selectedSeed] || 0;
        extra = `<span class="s-count">${sd}</span>`;
      }
      const icon = t.id === 'seed' ? (C.CROPS[state.selectedSeed]?.icon || t.icon) : t.icon;
      return `<button class="slot ${state.selectedTool === t.id ? 'active' : ''}" data-tool="${t.id}" title="${t.name}: ${t.hint}">
        <span class="s-key">${t.key}</span>
        <span class="s-icon">${icon}</span>
        <span class="s-name">${t.name}</span>
        ${extra}
      </button>`;
    }).join('');
    hb.querySelectorAll('.slot').forEach(btn => {
      btn.onclick = () => { A.click(); hooks.selectTool(btn.dataset.tool); };
    });

    const strip = document.getElementById('seedStrip');
    if (state.selectedTool === 'seed') {
      strip.classList.remove('hidden');
      const season = W.getSeason(state).id;
      strip.innerHTML = Object.values(C.CROPS).map(c => {
        const cnt = state.seeds[c.id] || 0;
        const ok = c.seasons.includes(season);
        return `<button class="seed-chip ${state.selectedSeed === c.id ? 'active' : ''} ${ok ? '' : 'offseason'}" data-seed="${c.id}" title="${c.name} — ${ok ? 'In Season' : 'Needs Glasshouse or '+c.seasons.join('/')}">
          <span>${c.icon}</span><span>${c.name.split(' ').pop()}</span><small>×${cnt}</small>
        </button>`;
      }).join('');
      strip.querySelectorAll('.seed-chip').forEach(btn => {
        btn.onclick = () => { A.click(); hooks.selectSeed(btn.dataset.seed); };
      });
    } else {
      strip.classList.add('hidden');
    }
  }

  function updateHUD(state) {
    const season = W.getSeason(state);
    const weather = W.getWeather(state);
    document.getElementById('seasonIcon').textContent = season.icon;
    document.getElementById('dateText').textContent = `${season.name} · Day ${state.day}`;
    document.getElementById('weatherText').textContent = `${weather.icon} ${weather.name} · ${fmtClock(state.timeMin)}`;
    document.getElementById('moneyText').textContent = state.money.toLocaleString();
    document.getElementById('staminaText').textContent = Math.round(state.stamina);
    document.getElementById('staminaFill').style.width = `${Math.max(0, state.stamina)}%`;
    const grid = W.getPowerGrid(state);
    const pt = document.getElementById('powerText');
    pt.textContent = `${grid.produced}/${grid.used}`;
    pt.style.color = grid.deficit ? '#ee6f57' : '#ffe08a';
    document.getElementById('soilScoreText').textContent = `${W.getFarmSoilHealth(state)}%`;
    document.getElementById('xpText').textContent = `Lv.${state.level || 1} · ${state.xp}`;

    const modeLabels = { thirdperson: '🎮 3rd-Person', orbit: '🎥 Orbit', free: '🦅 Free' };
    const cmb = document.getElementById('camModeBtn');
    if (cmb) cmb.textContent = modeLabels[state.camMode] || '🎮 3rd-Person';

    const cBadge = document.getElementById('comboBadge');
    if (cBadge) {
      if ((state.combo || 0) >= 2 && (state.comboTimer || 0) > 0) {
        cBadge.classList.remove('hidden');
        cBadge.textContent = `🔥 HARVEST COMBO ×${state.combo}`;
      } else {
        cBadge.classList.add('hidden');
      }
    }

    document.querySelectorAll('.speed-btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.speed) === state.speed);
    });
    document.querySelectorAll('.lens-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.lens === state.lens);
    });

    // Daily Quests Tracker (shows all 3 NPC quests + streak!)
    const chip = document.getElementById('contractChip');
    const cSig = state.contracts.map(c => `${c.id}:${c.done}:${state.inventory[c.itemId] || 0}`).join('|') + '|' + (state.questStreak || 0);
    if (cSig !== lastChipSig) {
      lastChipSig = cSig;
      chip.classList.remove('hidden');
      const rows = state.contracts.map(ct => {
        const def = C.CROPS[ct.itemId] || C.ITEMS[ct.itemId];
        const have = state.inventory[ct.itemId] || 0;
        const ok = ct.done ? '✅' : have >= ct.qty ? '🎁' : '•';
        return `<div class="chip-row" style="font-size:11.5px;margin-top:3px;opacity:${ct.done ? 0.55 : 1}">
          <span>${ok} ${def.icon} ${have}/${ct.qty} ${def.name.split(' ').pop()}</span>
          <strong style="color:var(--amber)">+${ct.reward}🪙</strong>
        </div>`;
      }).join('');
      chip.innerHTML = `<div class="chip-title">Daily Quests ${state.questStreak ? `· 🔥${state.questStreak}d` : ''}</div>${rows}`;
      chip.onclick = () => openModal('market', 'contracts', state);
    }

    drawMinimap(state);

    // Build banner
    const bb = document.getElementById('buildBanner');
    if (state.placingBuild) {
      const b = C.BUILDABLES[state.placingBuild];
      bb.classList.remove('hidden');
      document.getElementById('buildBannerText').textContent = `Placing ${b.icon} ${b.name} (${b.cost}🪙) — click a free tile`;
    } else {
      bb.classList.add('hidden');
    }

    updateGuideChip(state);
    buildHotbar(state);
  }

  function updateGuideChip(state) {
    const el = document.getElementById('guideChip');
    if (!el) return;
    const st = state.stats || {};
    const talked = Boolean(state._talkedNpc);
    const steps = [
      { ok: (st.harvested || 0) >= 1, label: 'Harvest ripe crop [Click]' },
      { ok: (st.planted || 0) >= 1, label: 'Plant seed [6 + Click]' },
      { ok: (st.watered || 0) >= 1, label: 'Water soil [3 + Click]' },
      { ok: talked, label: 'Talk to a villager [Click]' },
      { ok: (st.fishCaught || 0) >= 1, label: 'Fish Mekong River [7]' },
      { ok: (st.totalEarned || 0) >= 50, label: 'Sell at Market [M]' }
    ];
    const doneCnt = steps.filter(s => s.ok).length;
    if (doneCnt >= steps.length) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.innerHTML = `<div class="guide-head"><span>Farm Guide</span><span>${doneCnt}/${steps.length}</span></div>` +
      steps.slice(0, 4).map(s => `<div class="guide-step ${s.ok ? 'done' : ''}">${s.ok ? '✅' : '○'} ${s.label}</div>`).join('') +
      `<div style="font-size:10px;color:#ffd885;margin-top:4px;opacity:0.85">Click for full Field Guide [?]</div>`;
    el.onclick = () => { A.click(); openGuideModal(); };
  }

  function updateActionPrompt(state, hoverTile) {
    const el = document.getElementById('actionPrompt');
    if (!el) return;
    if (!hoverTile || activeModal) { el.classList.add('hidden'); return; }
    let msg = '';
    const npc = (state.npcs || []).find(n => Math.hypot(n.x - (hoverTile.x + 0.5), n.y - (hoverTile.y + 0.5)) < 1.3);
    if (npc) {
      const def = C.NPCS.find(x => x.id === npc.id);
      if (def) msg = `${def.icon} Click to talk to ${def.name} (Khmer Voice!)`;
    } else {
      const t = W.getTile(state, hoverTile.x, hoverTile.y);
      if (t) {
        if (t.base === 'cottage') msg = '🏠 Click or press F to rest until morning';
        else if (t.base === 'market') msg = '🏪 Click or press M to open Kampong Market';
        else if (t.base === 'water' || t.base === 'dock') msg = state.selectedTool === 'rod' ? '🎣 Click to cast into Mekong River!' : (state.selectedTool === 'water' ? '💧 Click to refill Watering Can' : '🎣 Equip Rod (7) to fish here');
        else if (t.crop && t.crop.progress >= 1) msg = `🌾 Click to harvest ripe ${(C.CROPS[t.crop.id] || {}).name || 'crop'}!`;
        else if (t.tilled && !t.crop && state.selectedTool === 'seed') msg = `🌰 Click to plant ${(C.CROPS[state.selectedSeed] || {}).name || 'seed'}`;
        else if (t.tilled && t.crop && t.moisture < 50 && state.selectedTool === 'water') msg = '💧 Click to water thirsty soil';
        else if (!t.tilled && t.base === 'grass' && !t.struct && !t.tree && state.selectedTool === 'hoe') msg = '⛏️ Click to till fresh paddy soil';
      }
    }
    if (!msg) { el.classList.add('hidden'); return; }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function drawMinimap(state) {
    const now = performance.now();
    if (now - lastMinimapTime < 125) return; // Smooth 8 Hz redraw
    lastMinimapTime = now;
    const cv = document.getElementById('minimapCanvas');
    if (!cv) return;
    const cx = cv.getContext('2d');
    const sx = cv.width / C.MAP_W, sy = cv.height / C.MAP_H;
    for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
      const t = state.tiles[y][x];
      let col = '#5a8f4c';
      if (t.base === 'water') col = '#2a80a6';
      else if (t.base === 'dock') col = '#8f5f3b';
      else if (t.base === 'plaza' || t.base === 'fountain') col = '#bfb7aa';
      else if (t.base === 'path') col = '#ccb893';
      else if (t.base === 'cottage' || t.base.startsWith('house_')) col = '#b85038';
      else if (t.base === 'market') col = '#e69f2e';
      else if (t.tilled) col = '#6e4929';
      cx.fillStyle = col;
      cx.fillRect(x * sx, y * sy, sx + 0.5, sy + 0.5);
    }
    // Animals
    cx.fillStyle = '#fff5d6';
    state.animals.forEach(a => cx.fillRect(a.x * sx - 1.5, a.y * sy - 1.5, 3, 3));
    // NPCs (gold dots)
    (state.npcs || []).forEach(n => {
      cx.fillStyle = '#facc15';
      cx.beginPath(); cx.arc(n.x * sx, n.y * sy, 3.2, 0, Math.PI * 2); cx.fill();
    });
    // Player (bright sky dot)
    cx.fillStyle = '#38bdf8';
    cx.strokeStyle = '#ffffff'; cx.lineWidth = 1.4;
    cx.beginPath(); cx.arc(state.farmer.x * sx, state.farmer.y * sy, 4, 0, Math.PI * 2); cx.fill(); cx.stroke();
  }

  function updateFishingUI(fishing) {
    const box = document.getElementById('fishingBox');
    if (!box) return;
    if (!fishing || !fishing.active) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const lbl = document.getElementById('fishingLabel');
    const rw = document.getElementById('reelWrap');
    const rz = document.getElementById('reelZone');
    const rc = document.getElementById('reelCursor');
    const ht = document.getElementById('fishingHint');
    if (fishing.phase === 'waiting') {
      lbl.textContent = '🎣 Waiting for a bite...';
      rw.classList.add('hidden');
      ht.textContent = 'Watch the bobber splash — Esc or right-click to cancel';
    } else if (fishing.phase === 'bite') {
      lbl.textContent = '❗ BITE! Reel it in!';
      rw.classList.remove('hidden');
      rz.style.left = (fishing.zoneStart * 100) + '%';
      rz.style.width = (fishing.zoneWidth * 100) + '%';
      rc.style.left = (fishing.cursor * 100) + '%';
      ht.textContent = 'Hit SPACE or CLICK inside the green zone!';
    }
  }

  function showNpcDialog(state, npcId, forcedMood) {
    const def = C.NPCS.find(n => n.id === npcId);
    const npc = (state.npcs || []).find(n => n.id === npcId);
    if (!def || !npc) return;
    state._talkedNpc = true;
    const el = document.getElementById('npcDialog');
    el.classList.remove('hidden');
    document.getElementById('npcAvatar').textContent = def.icon;
    document.getElementById('npcName').textContent = def.name;
    document.getElementById('npcRole').textContent = `${def.role} · ${'♥'.repeat(Math.min(5, npc.friendship || 1))}`;
    const q = state.contracts.find(c => c.npcId === npcId && !c.done);
    const kv = FS.KhmerVoice
      ? (forcedMood === 'tip' ? FS.KhmerVoice.getSmartTip(npcId, state) : FS.KhmerVoice.getLine(npcId, state, forcedMood))
      : null;
    const textEl = document.getElementById('npcText');
    if (kv) {
      textEl.innerHTML =
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">` +
          `<span class="voice-badge" id="voiceStatusBadge">🔊 Native Khmer Voice</span>` +
          `<small style="color:rgba(246,237,212,0.65);text-transform:uppercase">${forcedMood === 'tip' ? 'Farm Tip' : kv.mood}</small>` +
        `</div>` +
        `<div style="font-size:15.5px;font-weight:700;color:#ffe7b0;margin-bottom:3px">${kv.km}</div>` +
        `<div style="font-size:11px;font-style:italic;color:rgba(246,237,212,0.74);margin-bottom:5px">${kv.rom}</div>` +
        `<div>${kv.en}${q ? ` — <b>Quest:</b> ${q.title} (${state.inventory[q.itemId] || 0}/${q.qty})` : ''}</div>`;
      // Play real native Cambodian Khmer neural MP3 automatically!
      FS.KhmerVoice.speak(kv.km, kv.audioUrl, (playing) => {
        const vb = document.getElementById('voiceStatusBadge');
        if (vb) vb.textContent = playing ? '🔊 Speaking Khmer...' : '🔊 Native Khmer Voice';
      });
    } else {
      textEl.textContent = q
        ? `"${def.greeting}" — Could you help with: ${q.title} (${state.inventory[q.itemId] || 0}/${q.qty})?`
        : `"${def.greeting}"`;
    }
    const acts = document.getElementById('npcActions');
    acts.innerHTML = '';
    if (kv) {
      const vb = document.createElement('button');
      vb.className = 'btn-sm ghost';
      vb.textContent = '🔊 Replay Khmer';
      vb.onclick = () => FS.KhmerVoice.speak(kv.km, kv.audioUrl, (playing) => {
        const badge = document.getElementById('voiceStatusBadge');
        if (badge) badge.textContent = playing ? '🔊 Speaking Khmer...' : '🔊 Native Khmer Voice';
      });
      acts.appendChild(vb);

      const tb = document.createElement('button');
      tb.className = 'btn-sm ghost';
      tb.textContent = '💡 Farm Tip';
      tb.onclick = () => showNpcDialog(state, npcId, 'tip');
      acts.appendChild(tb);
    }
    const gb = document.createElement('button');
    gb.className = 'btn-sm green';
    gb.textContent = '🎁 Greet / Gift (+♥)';
    gb.disabled = npc._giftedToday;
    gb.onclick = () => {
      npc.friendship = Math.min(5, (npc.friendship || 1) + 1);
      npc._giftedToday = true;
      A.hello();
      toast(`${def.name} smiled warmly! Friendship ♥${npc.friendship}`, 'gold');
      showNpcDialog(state, npcId, 'greet');
    };
    acts.appendChild(gb);
    if (q) {
      const can = (state.inventory[q.itemId] || 0) >= q.qty;
      const b = document.createElement('button');
      b.className = 'btn-sm';
      b.disabled = !can;
      b.textContent = can ? `Complete Quest (+${q.reward}🪙)` : `Need ${q.qty} ${(C.CROPS[q.itemId] || C.ITEMS[q.itemId]).name}`;
      b.onclick = () => { hooks.completeContract(q.id); showNpcDialog(state, npcId); };
      acts.appendChild(b);
    }
    if (npcId === 'rowan') {
      const mb = document.createElement('button');
      mb.className = 'btn-sm'; mb.textContent = '🏪 Market';
      mb.onclick = () => { el.classList.add('hidden'); openModal('market', 'sell', state); };
      acts.appendChild(mb);
    } else if (npcId === 'mira') {
      const sb = document.createElement('button');
      sb.className = 'btn-sm'; sb.textContent = '🌰 Buy Seeds';
      sb.onclick = () => { el.classList.add('hidden'); openModal('market', 'buy', state); };
      acts.appendChild(sb);
    }
  }

  function updateInspector(state, hoverTile) {
    const el = document.getElementById('inspector');
    if (!hoverTile || activeModal) { lastInspSig = ''; el.classList.add('hidden'); return; }
    const t = W.getTile(state, hoverTile.x, hoverTile.y);
    if (!t) { lastInspSig = ''; el.classList.add('hidden'); return; }

    const iSig = [
      t.x, t.y, t.base, t.tilled, t.greenhouse, Math.round(t.moisture),
      Math.round(t.n), Math.round(t.p), Math.round(t.k), t.mulched,
      t.weed, t.stone, Math.round(t.pest),
      t.crop ? `${t.crop.id}:${Math.round(t.crop.progress * 100)}` : '',
      t.struct ? `${t.struct.id}:${t.struct.ready ? t.struct.ready.itemId : ''}:${t.struct.job ? Math.round(t.struct.job.elapsed * 10) : ''}:${Math.round((t.struct.honeyProgress || 0) * 100)}` : ''
    ].join('|');
    if (iSig === lastInspSig) return;
    lastInspSig = iSig;

    el.classList.remove('hidden');
    if (t.base === 'cottage') {
      el.innerHTML = `<div class="insp-head"><span class="insp-icon">🏠</span><div><strong>Homestead Cottage</strong><small>Click or press F to sleep</small></div></div><p style="font-size:11px;color:var(--cream-dim)">Restores 100% stamina, triggers overnight crop growth, sprinklers, livestock & market shifts.</p>`;
      return;
    }
    if (t.base === 'market') {
      el.innerHTML = `<div class="insp-head"><span class="insp-icon">🏪</span><div><strong>Village Market</strong><small>Click or press M to trade</small></div></div><p style="font-size:11px;color:var(--cream-dim)">Buy seeds, check live price trends, sell harvests & fulfill daily contracts.</p>`;
      return;
    }
    if (t.base === 'water' || t.base === 'dock') {
      el.innerHTML = `<div class="insp-head"><span class="insp-icon">🎣</span><div><strong>${t.base === 'dock' ? 'Wooden Pier' : 'Azure Water'}</strong><small>Refill Can or Equip Rod (7) to Fish!</small></div></div>`;
      return;
    }
    if (t.base === 'fountain') {
      el.innerHTML = `<div class="insp-head"><span class="insp-icon">⛲</span><div><strong>Willowbrook Fountain</strong><small>Heart of the village plaza</small></div></div>`;
      return;
    }
    if (t.base.startsWith('house_')) {
      el.innerHTML = `<div class="insp-head"><span class="insp-icon">🏡</span><div><strong>Willowbrook Cottage</strong><small>Home of our friendly villagers</small></div></div>`;
      return;
    }
    if (t.struct) {
      const sdef = C.BUILDABLES[t.struct.id];
      let status = 'Ready & active';
      if (t.struct.ready) {
        const it = C.ITEMS[t.struct.ready.itemId];
        status = `✨ Collect ${it ? it.icon + ' ' + it.name : ''}!`;
      } else if (t.struct.job) {
        const pct = Math.round((t.struct.job.elapsed / t.struct.job.hours) * 100);
        status = `Crafting... ${pct}%`;
      } else if (t.struct.id === 'hive') {
        status = `Making honey ${Math.round((t.struct.honeyProgress || 0) * 100)}%`;
      }
      el.innerHTML = `<div class="insp-head"><span class="insp-icon">${sdef.icon}</span><div><strong>${sdef.name}</strong><small>${status}</small></div></div><p style="font-size:11px;color:var(--cream-dim)">${sdef.desc}</p>`;
      return;
    }

    const aura = W.getTileAuras(state, t.x, t.y);
    const cdef = t.crop ? C.CROPS[t.crop.id] : null;
    const soilScore = W.getSoilScore(t, cdef);

    let tags = '';
    if (t.greenhouse) tags += `<span class="tag">Glasshouse</span>`;
    if (t.mulched > 0) tags += `<span class="tag gold">Mulched (${t.mulched}d)</span>`;
    if (aura.sprinkler) tags += `<span class="tag">Sprinkler</span>`;
    if (aura.beeCount > 0) tags += `<span class="tag gold">🐝 Pollinated</span>`;
    if (aura.sunflower) tags += `<span class="tag gold">🌻 Aura +18%</span>`;
    if (aura.lavender) tags += `<span class="tag">💜 Pest Shield</span>`;
    if (aura.clover) tags += `<span class="tag">🍀 +N Fix</span>`;
    if (aura.scarecrow) tags += `<span class="tag">Protected</span>`;
    if (t.pest > 30) tags += `<span class="tag warn">Pests ${Math.round(t.pest)}%</span>`;

    let header = `<div class="insp-head"><span class="insp-icon">${t.tilled ? '🟫' : t.stone ? '🪨' : t.weed ? '🌿' : '🟩'}</span><div><strong>${t.tilled ? 'Tilled Loam' : t.stone ? 'River Stone' : t.weed ? 'Wild Weeds' : 'Meadow Tile'}</strong><small>Soil: ${soilScore}% · pH ${t.ph || 6.5} · Humus ${Math.round(t.organic)}%</small></div></div>`;
    let cropBlock = '';
    if (t.crop && cdef) {
      const qIdx = W.computeQualityIndex(state, t, cdef);
      const q = C.QUALITY[qIdx];
      header = `<div class="insp-head"><span class="insp-icon">${cdef.icon}</span><div><strong>${cdef.name}</strong><small>${t.crop.progress >= 1 ? 'Ready to harvest!' : Math.round(t.crop.progress * 100) + '% grown'} · <span style="color:${q.color}">${q.name}</span></small></div></div>`;
      cropBlock = `<div class="insp-row"><span>Growth</span><span>${Math.round(t.crop.progress * 100)}%</span></div>
        <div class="insp-bar"><div style="width:${Math.round(t.crop.progress * 100)}%;background:var(--emerald)"></div></div>`;
      if (t.crop.rotationBonus && t.crop.rotationBonus > 1.05) tags += `<span class="tag gold">🔄 Rotation +${Math.round((t.crop.rotationBonus - 1) * 100)}%</span>`;
      if (t.crop.rotationBonus && t.crop.rotationBonus < 0.95) tags += `<span class="tag warn">Soil Fatigue</span>`;
    } else if (t.lastCrop) {
      tags += `<span class="tag">Prev: ${C.CROPS[t.lastCrop]?.name || t.lastCrop}</span>`;
    }

    el.innerHTML = `${header}${cropBlock}
      <div class="insp-row"><span>Moisture</span><span>${Math.round(t.moisture)}%</span></div>
      <div class="insp-bar"><div style="width:${Math.round(t.moisture)}%;background:var(--sky)"></div></div>
      <div class="npk-grid">
        <div class="npk-box"><span>N</span><b style="color:#86efac">${Math.round(t.n)}</b></div>
        <div class="npk-box"><span>P</span><b style="color:#fde047">${Math.round(t.p)}</b></div>
        <div class="npk-box"><span>K</span><b style="color:#c4b5fd">${Math.round(t.k)}</b></div>
      </div>
      ${tags ? `<div class="insp-tags">${tags}</div>` : ''}`;
  }

  function closeModal() {
    activeModal = null;
    document.getElementById('modalBackdrop').classList.add('hidden');
  }

  function openModal(kind, tab = '', state) {
    activeModal = kind;
    const defaults = { market: 'sell', build: 'all', tech: 'research', inventory: 'all', almanac: 'crops', settings: 'general' };
    activeTab = tab || defaults[kind] || '';
    document.getElementById('modalBackdrop').classList.remove('hidden');
    renderModal(state);
  }

  function renderModal(state) {
    if (!activeModal) return;
    const title = document.getElementById('modalTitle');
    const tabs = document.getElementById('modalTabs');
    const body = document.getElementById('modalBody');

    const makeTabs = (list) => {
      tabs.innerHTML = list.map(([id, label]) =>
        `<button class="tab-btn ${activeTab === id ? 'active' : ''}" data-tab="${id}">${label}</button>`
      ).join('');
      tabs.querySelectorAll('.tab-btn').forEach(b => {
        b.onclick = () => { A.click(); activeTab = b.dataset.tab; renderModal(state); };
      });
    };

    if (activeModal === 'market') {
      title.textContent = 'Village Market & Journal';
      makeTabs([['sell', 'Sell Produce'], ['buy', 'Buy Seeds'], ['contracts', 'Contracts'], ['milestones', 'Milestones']]);

      if (activeTab === 'sell') {
        const hotDef = C.CROPS[state.hotItem] || C.ITEMS[state.hotItem];
        const allKeys = Object.keys(state.inventory).filter(k => (state.inventory[k] || 0) > 0 && (C.CROPS[k] || C.ITEMS[k]));
        const matchCat = (k) => {
          if (marketFilter === 'all') return true;
          if (marketFilter === 'crops') return !!C.CROPS[k];
          if (marketFilter === 'fish') return !!(C.ITEMS[k] && C.ITEMS[k].isFish);
          if (marketFilter === 'artisan') return ['flour','jam','sauce','cheese','soup','compost'].includes(k);
          if (marketFilter === 'animal') return ['egg','goldegg','milk','wool','honey'].includes(k);
          return true;
        };
        const keys = allKeys.filter(matchCat);
        const hotBanner = hotDef ? `<div class="hot-banner"><div><strong>🔥 TODAY'S HOT DEMAND: ${hotDef.icon} ${hotDef.name}</strong><div style="font-size:11.5px;color:var(--cream-dim)">Extra +15% Village Market bonus today!</div></div><button class="action-btn gold" id="btnSellSurplus">Sell All Surplus</button></div>` : '';
        const filters = `<div class="filter-row"><div style="display:flex;gap:5px;flex-wrap:wrap">${[['all','All'],['crops','Crops'],['artisan','Artisan'],['animal','Animal'],['fish','Fish']].map(([id,lb]) => `<button class="tab-btn ${marketFilter===id?'active':''}" data-mfil="${id}">${lb}</button>`).join('')}</div></div>`;

        if (!keys.length) {
          body.innerHTML = hotBanner + filters + `<p style="color:var(--cream-dim);padding:20px;text-align:center">No items in this category yet — harvest, fish, or collect from animals!</p>`;
        } else {
          body.innerHTML = hotBanner + filters + `<div class="card-grid">${keys.map(k => {
            const def = C.CROPS[k] || C.ITEMS[k];
            const qty = state.inventory[k];
            const m = state.market[k];
            const up = m ? m.mult >= 1 : true;
            const unitPrice = W.getSellPrice(state, k, 0);
            const isHot = state.hotItem === k;
            return `<div class="item-card" style="${isHot ? 'border-color:var(--amber);background:rgba(242,190,66,0.09)' : ''}">
              <div class="item-top"><div class="item-emoji">${def.icon}</div><div><h4>${def.name} ${isHot ? '🔥' : ''}</h4><small>In barn: <b>×${qty}</b></small></div></div>
              <div class="spark-wrap">${m ? sparklineSVG(m.history, up) : ''}<span class="${up ? 'trend-up' : 'trend-down'}">${up ? '▲' : '▼'} ${m ? Math.round(m.mult * 100) : 100}%</span></div>
              <div class="item-foot">
                <span class="price-tag">${unitPrice}🪙 ea</span>
                <div style="display:flex;gap:5px">
                  <button class="action-btn secondary" data-sell1="${k}">Sell 1</button>
                  <button class="action-btn gold" data-sellall="${k}">Sell All</button>
                </div>
              </div>
            </div>`;
          }).join('')}</div>`;
        }
        body.querySelectorAll('[data-mfil]').forEach(b => b.onclick = () => { marketFilter = b.dataset.mfil; renderModal(state); });
        body.querySelectorAll('[data-sell1]').forEach(b => b.onclick = () => { hooks.sellItem(b.dataset.sell1, 1); renderModal(state); });
        body.querySelectorAll('[data-sellall]').forEach(b => b.onclick = () => { hooks.sellItem(b.dataset.sellall, state.inventory[b.dataset.sellall] || 0); renderModal(state); });
        const ss = document.getElementById('btnSellSurplus');
        if (ss) ss.onclick = () => { hooks.sellSurplus(); renderModal(state); };
      } else if (activeTab === 'buy') {
        const season = W.getSeason(state).id;
        body.innerHTML = `<div class="card-grid">${Object.values(C.CROPS).map(c => {
          const inS = c.seasons.includes(season);
          return `<div class="item-card">
            <div class="item-top"><div class="item-emoji">${c.icon}</div><div><h4>${c.name}</h4><small>${inS ? '✅ In Season' : '❄️ ' + c.seasons.join(', ')} · ${c.growDays}d</small></div></div>
            <p class="item-desc">${c.desc}</p>
            <div class="item-foot">
              <span class="price-tag">${c.seedCost}🪙 <small style="color:var(--cream-dim)">(own ${state.seeds[c.id] || 0})</small></span>
              <div style="display:flex;gap:5px">
                <button class="action-btn" data-buy="${c.id}:1" ${state.money < c.seedCost ? 'disabled' : ''}>+1</button>
                <button class="action-btn gold" data-buy="${c.id}:5" ${state.money < c.seedCost * 5 ? 'disabled' : ''}>+5</button>
              </div>
            </div>
          </div>`;
        }).join('')}</div>`;
        body.querySelectorAll('[data-buy]').forEach(b => {
          const [id, n] = b.dataset.buy.split(':');
          b.onclick = () => { hooks.buySeed(id, Number(n)); renderModal(state); };
        });
      } else if (activeTab === 'contracts') {
        const fc = (state.forecast || []).map(wid => {
          const w = C.WEATHERS[wid] || C.WEATHERS.sunny;
          return `<span class="machine-pill">${w.icon} ${w.name}</span>`;
        }).join(' ');
        body.innerHTML = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px"><small style="color:var(--cream-dim);font-weight:700">3-DAY FORECAST:</small>${fc}</div>` + state.contracts.map(ct => {
          const def = C.CROPS[ct.itemId] || C.ITEMS[ct.itemId];
          const have = state.inventory[ct.itemId] || 0;
          const can = !ct.done && have >= ct.qty;
          return `<div class="contract-row ${ct.done ? 'done' : ''}">
            <div style="display:flex;align-items:center;gap:12px">
              <span style="font-size:30px">${def.icon}</span>
              <div><strong>${ct.title}</strong><div style="font-size:12px;color:var(--cream-dim)">Deliver ${ct.qty} ${def.name} (have ${have})</div></div>
            </div>
            <div style="display:flex;align-items:center;gap:12px">
              <div style="text-align:right"><div class="price-tag">+${ct.reward}🪙</div><small style="color:var(--violet)">+${ct.xp} XP</small></div>
              <button class="action-btn gold" data-ct="${ct.id}" ${can ? '' : 'disabled'}>${ct.done ? 'Done ✓' : 'Deliver'}</button>
            </div>
          </div>`;
        }).join('');
        body.querySelectorAll('[data-ct]').forEach(b => b.onclick = () => { hooks.completeContract(b.dataset.ct); renderModal(state); });
      } else {
        body.innerHTML = C.MILESTONES.map(m => {
          const done = !!(state.milestonesDone && state.milestonesDone[m.id]);
          const prog = Math.min(m.target, W.getMilestoneProgress(state, m));
          const pct = Math.round((prog / m.target) * 100);
          return `<div class="contract-row ${done ? 'done' : ''}">
            <div style="display:flex;align-items:center;gap:12px;flex:1">
              <span style="font-size:28px">${m.icon}</span>
              <div style="flex:1"><strong>${m.title}</strong><div style="font-size:11.5px;color:var(--cream-dim)">${m.desc} (${prog}/${m.target})</div>
                <div class="chip-bar"><div style="width:${pct}%;background:${done ? 'var(--emerald)' : 'var(--amber)'}"></div></div>
              </div>
            </div>
            <div style="text-align:right"><div class="price-tag">${done ? 'Claimed ✓' : '+' + m.reward + '🪙'}</div><small style="color:var(--violet)">+${m.xp} XP</small></div>
          </div>`;
        }).join('');
      }
    }

    if (activeModal === 'build') {
      title.textContent = 'Homestead Build & Livestock';
      makeTabs([['all', 'All'], ['auto', 'Automation'], ['craft', 'Artisan'], ['eco', 'Ecosystem'], ['animal', 'Animals']]);
      const list = Object.values(C.BUILDABLES).filter(b => activeTab === 'all' || b.category === activeTab);
      body.innerHTML = `<div class="card-grid">${list.map(b => {
        const pwrTag = b.energy < 0 ? `<span class="tag">+${-b.energy} Solar</span>` : b.energy > 0 ? `<span class="tag warn">-${b.energy} Power</span>` : '';
        return `<div class="item-card">
          <div class="item-top"><div class="item-emoji">${b.icon}</div><div><h4>${b.name}</h4><small>${pwrTag || 'Passive'}</small></div></div>
          <p class="item-desc">${b.desc}</p>
          <div class="item-foot">
            <span class="price-tag">${b.cost}🪙</span>
            <button class="action-btn gold" data-build="${b.id}" ${state.money < b.cost ? 'disabled' : ''}>${b.isAnimal ? 'Adopt' : b.isDrone ? 'Deploy' : 'Place'}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
      body.querySelectorAll('[data-build]').forEach(btn => {
        btn.onclick = () => {
          hooks.startBuild(btn.dataset.build);
        };
      });
    }

    if (activeModal === 'tech') {
      title.textContent = 'Research & Tool Upgrades';
      makeTabs([['research', `Biodynamic Tech (${state.xp} XP)`], ['tools', 'Tool Upgrades']]);
      if (activeTab === 'research') {
        body.innerHTML = `<div class="card-grid">${C.TECH_TREE.map(t => {
          const owned = !!state.techs[t.id];
          const reqOk = !t.req || !!state.techs[t.req];
          const can = !owned && reqOk && state.xp >= t.cost;
          return `<div class="item-card" style="${owned ? 'border-color:var(--emerald);background:rgba(99,196,118,0.1)' : ''}">
            <div class="item-top"><div class="item-emoji">${t.icon}</div><div><h4>${t.name}</h4><small>${owned ? '✅ Unlocked' : reqOk ? `${t.cost} XP` : 'Requires ' + C.TECH_TREE.find(x => x.id === t.req).name}</small></div></div>
            <p class="item-desc">${t.desc}</p>
            <div class="item-foot"><span></span><button class="action-btn ${owned ? 'secondary' : 'gold'}" data-tech="${t.id}" ${can ? '' : 'disabled'}>${owned ? 'Mastered' : 'Research'}</button></div>
          </div>`;
        }).join('')}</div>`;
        body.querySelectorAll('[data-tech]').forEach(b => b.onclick = () => { hooks.unlockTech(b.dataset.tech); renderModal(state); });
      } else {
        body.innerHTML = `<div class="card-grid">${Object.keys(C.UPGRADES).map(tool => {
          const lvl = state.tools[tool];
          const tiers = C.UPGRADES[tool];
          const cur = tiers[lvl - 1];
          const next = tiers[lvl];
          const icon = tool === 'hoe' ? '⛏️' : tool === 'water' ? '💧' : '🪓';
          return `<div class="item-card">
            <div class="item-top"><div class="item-emoji">${icon}</div><div><h4>${cur.name}</h4><small>Level ${lvl} / ${tiers.length}</small></div></div>
            <p class="item-desc">${next ? `Upgrade to <b>${next.name}</b> — wider ${next.area}-tile area${next.max ? ' & ' + next.max + ' water capacity' : ''}!` : 'Max solarpunk tier reached.'}</p>
            <div class="item-foot">
              <span class="price-tag">${next ? next.cost + '🪙' : 'MAX'}</span>
              <button class="action-btn gold" data-up="${tool}" ${next && state.money >= next.cost ? '' : 'disabled'}>${next ? 'Upgrade' : 'Maxed'}</button>
            </div>
          </div>`;
        }).join('')}</div>`;
        body.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { hooks.upgradeTool(b.dataset.up); renderModal(state); });
      }
    }

    if (activeModal === 'inventory') {
      title.textContent = 'Inventory & Loadout';
      makeTabs([['all', 'All'], ['crops', 'Crops'], ['seeds', 'Seeds'], ['artisan', 'Artisan'], ['animal', 'Animal'], ['fish', 'Fish'], ['recipes', 'Recipes']]);
      if (activeTab === 'recipes') {
        body.innerHTML = `<div class="card-grid">
          <div class="item-card"><div class="item-top"><div class="item-emoji">🌬️</div><div><h4>Stone Windmill</h4><small>Generates +4 Power</small></div></div><p class="item-desc">Click Windmill with Wheat in bag → Artisan Flour (72🪙 base).</p></div>
          <div class="item-card"><div class="item-top"><div class="item-emoji">🫙</div><div><h4>Preserve Vat</h4><small>High-value preserves</small></div></div><p class="item-desc">Strawberry / Starlight Berry → Spiced Jam · Tomato → Heirloom Sauce · Pumpkin → Harvest Bisque.</p></div>
          <div class="item-card"><div class="item-top"><div class="item-emoji">🧀</div><div><h4>Cheese Press</h4><small>Dairy aging</small></div></div><p class="item-desc">Fresh Milk → Aged Cheese (146🪙 base).</p></div>
          <div class="item-card"><div class="item-top"><div class="item-emoji">♻️</div><div><h4>Compost Bin</h4><small>Closed-loop soil health</small></div></div><p class="item-desc">Plant Fiber / Clover / Carrot → Rich Bio-Compost (+N-P-K & humus mulch).</p></div>
        </div>`;
      } else {
        let totalItems = 0, totalVal = 0, totalSeeds = 0;
        Object.keys(state.seeds).forEach(k => totalSeeds += state.seeds[k] || 0);
        Object.keys(state.inventory).forEach(k => {
          const q = state.inventory[k] || 0;
          if (q > 0 && (C.CROPS[k] || C.ITEMS[k])) { totalItems += q; totalVal += q * W.getSellPrice(state, k, 0); }
        });

        const statsRow = `<div class="inv-stats">
          <div class="inv-stat">Barn Items<b>${totalItems}</b></div>
          <div class="inv-stat">Est. Value<b>${totalVal.toLocaleString()}🪙</b></div>
          <div class="inv-stat">Seeds Carried<b>${totalSeeds}</b></div>
          <div class="inv-stat">Tools Tier<b>H${state.tools.hoe} · W${state.tools.water} · S${state.tools.scythe}</b></div>
        </div>`;

        const controls = activeTab === 'seeds' ? '' : `<div class="filter-row">
          <input id="invSearchInput" class="inv-search" type="text" placeholder="Search items..." value="${invSearch}" />
          <select id="invSortSelect" class="set-select">
            <option value="value" ${invSort==='value'?'selected':''}>Sort: Value</option>
            <option value="qty" ${invSort==='qty'?'selected':''}>Sort: Quantity</option>
            <option value="name" ${invSort==='name'?'selected':''}>Sort: Name</option>
          </select>
        </div>`;

        if (activeTab === 'seeds') {
          const sCards = Object.values(C.CROPS).map(c => {
            const cnt = state.seeds[c.id] || 0;
            return `<div class="item-card" style="${cnt === 0 ? 'opacity:0.55' : ''}">
              <div class="item-top"><div class="item-emoji">${c.icon}</div><div><h4>${c.name} Seed ×${cnt}</h4><small>${c.seasons.join(', ')} · ${c.growDays}d</small></div></div>
              <p class="item-desc">${c.desc}</p>
              <div class="item-foot"><span class="price-tag">${c.seedCost}🪙 buy</span><button class="action-btn gold" data-equipseed="${c.id}" ${cnt>0?'':'disabled'}>Equip</button></div>
            </div>`;
          }).join('');
          body.innerHTML = statsRow + `<div class="card-grid">${sCards}</div>`;
          body.querySelectorAll('[data-equipseed]').forEach(b => b.onclick = () => { hooks.selectSeed(b.dataset.equipseed); hooks.selectTool('seed'); closeModal(); });
          return;
        }

        const catMatch = (k) => {
          if (activeTab === 'all') return true;
          if (activeTab === 'crops') return !!C.CROPS[k];
          if (activeTab === 'artisan') return ['flour','jam','sauce','cheese','soup','compost','fiber','stone'].includes(k);
          if (activeTab === 'animal') return ['egg','goldegg','milk','wool','honey'].includes(k);
          if (activeTab === 'fish') return !!(C.ITEMS[k] && C.ITEMS[k].isFish);
          return true;
        };
        const qStr = invSearch.trim().toLowerCase();
        const keys = Object.keys(state.inventory)
          .filter(k => (state.inventory[k] || 0) > 0 && (C.CROPS[k] || C.ITEMS[k]) && catMatch(k))
          .filter(k => !qStr || ((C.CROPS[k] || C.ITEMS[k]).name.toLowerCase().includes(qStr)))
          .sort((a, b) => {
            if (invSort === 'qty') return (state.inventory[b] || 0) - (state.inventory[a] || 0);
            if (invSort === 'name') return (C.CROPS[a] || C.ITEMS[a]).name.localeCompare((C.CROPS[b] || C.ITEMS[b]).name);
            return W.getSellPrice(state, b, 0) - W.getSellPrice(state, a, 0);
          });

        const grid = keys.length ? `<div class="card-grid">${keys.map(k => {
          const def = C.CROPS[k] || C.ITEMS[k];
          const qb = state.qualityBag[k];
          const qLine = qb ? `Std ${qb[0]} · ★${qb[1]} · ★★${qb[2]} · ✦${qb[3]}` : (def.edible ? `Restores +${def.edible}⚡` : 'Crafting / Farm material');
          return `<div class="item-card">
            <div class="item-top"><div class="item-emoji">${def.icon}</div><div><h4>${def.name} ×${state.inventory[k]}</h4><small>${qLine}</small></div></div>
            <div class="item-foot">
              <span class="price-tag">${W.getSellPrice(state, k, 0)}🪙</span>
              <div style="display:flex;gap:5px">
                ${def.edible ? `<button class="action-btn" data-eat="${k}">Eat</button>` : ''}
                <button class="action-btn secondary" data-qsel="${k}">Sell 1</button>
                <button class="action-btn gold" data-qsela="${k}">All</button>
              </div>
            </div>
          </div>`;
        }).join('')}</div>` : `<p style="color:var(--cream-dim);text-align:center;padding:20px">No matching items in this tab.</p>`;

        body.innerHTML = statsRow + controls + grid;
        const si = document.getElementById('invSearchInput');
        if (si) si.oninput = (e) => { invSearch = e.target.value; renderModal(state); const ni = document.getElementById('invSearchInput'); if (ni) { ni.focus(); ni.setSelectionRange(ni.value.length, ni.value.length); } };
        const ss = document.getElementById('invSortSelect');
        if (ss) ss.onchange = (e) => { invSort = e.target.value; renderModal(state); };
        body.querySelectorAll('[data-eat]').forEach(b => b.onclick = () => { hooks.eatItem(b.dataset.eat); renderModal(state); });
        body.querySelectorAll('[data-qsel]').forEach(b => b.onclick = () => { hooks.sellItem(b.dataset.qsel, 1); renderModal(state); });
        body.querySelectorAll('[data-qsela]').forEach(b => b.onclick = () => { hooks.sellItem(b.dataset.qsela, state.inventory[b.dataset.qsela] || 0); renderModal(state); });
      }
    }

    if (activeModal === 'settings') {
      const s = hooks.getSettings();
      title.textContent = 'Settings & Save Data';
      makeTabs([['general', 'Graphics & Camera'], ['audio', 'Audio & Gameplay'], ['saves', 'Saves']]);
      if (activeTab === 'general') {
        body.innerHTML = `<div class="settings-group">
          <h4>Graphics & Smoothness</h4>
          <div class="set-row"><div>Graphics Quality<small>Lower removes shadows & extra particles for maximum FPS</small></div>
            <select class="set-select" id="setQuality">
              <option value="low" ${s.quality==='low'?'selected':''}>Low (Fastest)</option>
              <option value="balanced" ${s.quality==='balanced'?'selected':''}>Balanced (Smooth)</option>
              <option value="high" ${s.quality==='high'?'selected':''}>High (Sharp Shadows)</option>
            </select>
          </div>
          <div class="set-row"><div>Show Floating Numbers<small>Harvest & coin popups above 3D crops</small></div>
            <button class="toggle-pill ${s.showFloats?'on':''}" id="setFloats">${s.showFloats?'ON':'OFF'}</button>
          </div>
          <div class="set-row"><div>Show World Minimap<small>Bottom-right radar map</small></div>
            <button class="toggle-pill ${s.showMinimap?'on':''}" id="setMinimap">${s.showMinimap?'ON':'OFF'}</button>
          </div>
        </div>
        <div class="settings-group">
          <h4>Third-Person Camera</h4>
          <div class="set-row"><div>Third-Person Distance<small>${s.thirdDist.toFixed(1)}m behind farmer</small></div>
            <input type="range" id="setDist" min="4.5" max="12.5" step="0.3" value="${s.thirdDist}" />
          </div>
          <div class="set-row"><div>Orbit Sensitivity<small>${Math.round(s.orbitSens * 100)}%</small></div>
            <input type="range" id="setSens" min="0.5" max="2.0" step="0.1" value="${s.orbitSens}" />
          </div>
          <div class="set-row"><div>Invert Right-Drag Orbit<small>Reverse horizontal drag direction</small></div>
            <button class="toggle-pill ${s.invertOrbit?'on':''}" id="setInvert">${s.invertOrbit?'ON':'OFF'}</button>
          </div>
        </div>`;
        document.getElementById('setQuality').onchange = (e) => { hooks.updateSettings({ quality: e.target.value }); renderModal(state); };
        document.getElementById('setFloats').onclick = () => { hooks.updateSettings({ showFloats: !s.showFloats }); renderModal(state); };
        document.getElementById('setMinimap').onclick = () => { hooks.updateSettings({ showMinimap: !s.showMinimap }); renderModal(state); };
        document.getElementById('setDist').oninput = (e) => { hooks.updateSettings({ thirdDist: Number(e.target.value) }); };
        document.getElementById('setSens').oninput = (e) => { hooks.updateSettings({ orbitSens: Number(e.target.value) }); };
        document.getElementById('setInvert').onclick = () => { hooks.updateSettings({ invertOrbit: !s.invertOrbit }); renderModal(state); };
      } else if (activeTab === 'audio') {
        body.innerHTML = `<div class="settings-group">
          <h4>Audio & Feel</h4>
          <div class="set-row"><div>Sound Effects & Rain<small>Procedural Web Audio synthesizer</small></div>
            <button class="toggle-pill ${!A.isMuted()?'on':''}" id="setAudioOn">${!A.isMuted()?'ON':'MUTED'}</button>
          </div>
          <div class="set-row"><div>Master Volume<small>${Math.round(s.volume * 100)}%</small></div>
            <input type="range" id="setVol" min="0" max="1" step="0.05" value="${s.volume}" />
          </div>
          <div class="set-row"><div>Auto-Save Each Dawn<small>Saves automatically when resting</small></div>
            <button class="toggle-pill ${s.autoSave?'on':''}" id="setAutoSave">${s.autoSave?'ON':'OFF'}</button>
          </div>
        </div>`;
        document.getElementById('setAudioOn').onclick = () => { const m = A.toggleMute(); document.getElementById('btnMute').textContent = m ? '🔇' : '🔊'; renderModal(state); };
        document.getElementById('setVol').oninput = (e) => { hooks.updateSettings({ volume: Number(e.target.value) }); };
        document.getElementById('setAutoSave').onclick = () => { hooks.updateSettings({ autoSave: !s.autoSave }); renderModal(state); };
      } else {
        body.innerHTML = `<div class="settings-group">
          <h4>Manage Homestead Save</h4>
          <div class="set-row"><div>Manual Save<small>Save immediately to browser storage</small></div>
            <button class="action-btn gold" id="btnManualSave">Save Now</button>
          </div>
          <div class="set-row"><div>Export Backup (.json)<small>Download a copy of your farm save</small></div>
            <button class="action-btn" id="btnExportSave">Export File</button>
          </div>
          <div class="set-row"><div>Import Backup (.json)<small>Load a previously exported save</small></div>
            <button class="action-btn secondary" id="btnImportSave">Import File</button>
            <input type="file" id="importSaveFile" accept=".json" class="hidden" />
          </div>
          <div class="set-row"><div>Reset Farm<small>Start fresh on Spring Day 1</small></div>
            <button class="action-btn secondary" style="background:rgba(238,111,87,0.3);color:#ffd4cc" id="btnResetFarm">Reset Homestead</button>
          </div>
        </div>`;
        document.getElementById('btnManualSave').onclick = () => hooks.manualSave();
        document.getElementById('btnExportSave').onclick = () => hooks.exportSave();
        document.getElementById('btnImportSave').onclick = () => document.getElementById('importSaveFile').click();
        document.getElementById('importSaveFile').onchange = (e) => { if (e.target.files[0]) hooks.importSave(e.target.files[0]); };
        document.getElementById('btnResetFarm').onclick = () => { if (confirm('Reset Verdantia to Spring Day 1?')) { hooks.resetFarm(); closeModal(); } };
      }
    }

    if (activeModal === 'almanac') {
      title.textContent = 'Verdantia Field Almanac';
      makeTabs([['crops', 'Crop Synergies'], ['tips', 'Controls & Tips']]);
      if (activeTab === 'crops') {
        body.innerHTML = `<div class="card-grid">${Object.values(C.CROPS).map(c => `
          <div class="item-card">
            <div class="item-top"><div class="item-emoji">${c.icon}</div><div><h4>${c.name}</h4><small>${c.seasons.join(', ')} · ${c.growDays}d ${c.multi ? '(Multi)' : ''}</small></div></div>
            <p class="item-desc">${c.desc}</p>
            <div class="insp-tags">
              <span class="tag">N:${c.npkUse.n < 0 ? '+' + (-c.npkUse.n) : '-' + c.npkUse.n}</span>
              <span class="tag gold">P:-${c.npkUse.p}</span>
              <span class="tag">K:-${c.npkUse.k}</span>
              ${c.frostHardy ? '<span class="tag">Frost Hardy</span>' : ''}
            </div>
          </div>`).join('')}</div>`;
      } else {
        body.innerHTML = `<div style="display:grid;gap:10px;font-size:13px;line-height:1.55;color:var(--cream-dim)">
          <div class="item-card"><b>Smart Controls:</b> Click anywhere on the map to act immediately (or drag with Hoe/Water/Seeds). Walk with <b>WASD / Arrow keys</b>, zoom with mouse wheel, cycle Soil Vision Lenses with <b>Tab</b>, pause/speed with <b>P</b>.</div>
          <div class="item-card"><b>Living Soil & Crop Rotation:</b> Every crop draws specific N-P-K nutrients. Rotate with <b>Crimson Clover</b> (fixes +28 Nitrogen + feeds neighboring tiles!) and enrich plots with <b>Bio-Compost</b> for Mulch & Starlight quality crops.</div>
          <div class="item-card"><b>Companion Auras:</b> Place <b>Apiary Hives</b> beside flowers & berries for Honey + pollination bonus; plant <b>Silver Lavender</b> to shield neighbors from pests; place <b>Sunbeam Flowers</b> to boost adjacent crop quality!</div>
          <div class="item-card"><b>Automation:</b> <b>Solar Sprinklers</b> auto-water 3×3 zones every dawn. Deploy an <b>Agri-Drone Bot</b> to fly around harvesting ripe crops and watering dry beds. Keep Solar/Wind power positive for full speed!</div>
        </div>`;
      }
    }
  }

  function showDaySummary(summary, onContinue) {
    const ov = document.getElementById('daySummary');
    ov.classList.remove('hidden');
    document.getElementById('summaryEyebrow').textContent = `${summary.prevLabel.toUpperCase()} COMPLETE`;
    document.getElementById('summaryGrid').innerHTML = `
      <div class="sum-box"><small>Gold Earned</small><strong>+${summary.earned}🪙</strong></div>
      <div class="sum-box"><small>Crops Harvested</small><strong>${summary.harvested}</strong></div>
      <div class="sum-box"><small>Matured Overnight</small><strong>${summary.matured}</strong></div>
      <div class="sum-box"><small>Sprinkler-Watered</small><strong>${summary.sprinkled}</strong></div>`;
    const hot = summary.hotItem && (C.CROPS[summary.hotItem] || C.ITEMS[summary.hotItem]);
    document.getElementById('summaryForecast').innerHTML =
      `${summary.newWeather.icon} <b>${summary.newSeason.name} Day ${summary.newDay}</b> — ${summary.newWeather.name}: ${summary.newWeather.mood}` +
      (hot ? `<br/><span style="color:var(--amber)">🔥 Hot Market Item: ${hot.icon} ${hot.name} (+15% bonus!)</span>` : '');
    document.getElementById('summaryNextBtn').onclick = () => {
      A.dawn();
      ov.classList.add('hidden');
      if (onContinue) onContinue();
    };
  }

  function bind(h) {
    hooks = h;
    document.getElementById('btnMarket').onclick = () => { A.click(); openModal('market', 'sell', hooks.getState()); };
    document.getElementById('btnBuild').onclick = () => { A.click(); openModal('build', 'all', hooks.getState()); };
    document.getElementById('btnTech').onclick = () => { A.click(); openModal('tech', 'research', hooks.getState()); };
    document.getElementById('btnInventory').onclick = () => { A.click(); openModal('inventory', 'all', hooks.getState()); };
    document.getElementById('btnAlmanac').onclick = () => { A.click(); openModal('almanac', 'crops', hooks.getState()); };
    document.getElementById('btnSettings').onclick = () => { A.click(); openModal('settings', 'general', hooks.getState()); };
    const bmp = document.getElementById('btnMultiplayer');
    if (bmp) bmp.onclick = () => { A.click(); openMultiplayerModal(); };
    const bguide = document.getElementById('btnGuide');
    if (bguide) bguide.onclick = () => { A.click(); openGuideModal(); };
    const bmod = document.getElementById('btnMod');
    if (bmod) bmod.onclick = () => { A.click(); openModModal(); };
    const bwave = document.getElementById('btnWave');
    if (bwave) bwave.onclick = () => { A.click(); if (hooks.wave) hooks.wave(); };
    const chClose = document.getElementById('mpChatClose');
    if (chClose) chClose.onclick = () => document.getElementById('mpChatBox').classList.add('hidden');
    const chForm = document.getElementById('mpChatForm');
    if (chForm) chForm.onsubmit = (e) => {
      e.preventDefault();
      const inp = document.getElementById('mpChatInput');
      if (inp && inp.value.trim() && FS.MP) {
        FS.MP.sendChat(inp.value.trim());
        inp.value = '';
      }
    };
    document.getElementById('btnSleep').onclick = () => { A.click(); hooks.sleep(); };
    document.getElementById('btnMute').onclick = () => {
      const m = A.toggleMute();
      document.getElementById('btnMute').textContent = m ? '🔇' : '🔊';
    };
    document.getElementById('modalClose').onclick = () => { A.click(); closeModal(); };
    document.getElementById('modalBackdrop').onclick = (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    };
    document.getElementById('cancelBuildBtn').onclick = () => { A.click(); hooks.cancelBuild(); };

    document.querySelectorAll('.speed-btn').forEach(b => {
      b.onclick = () => { A.click(); hooks.setSpeed(Number(b.dataset.speed)); };
    });
    document.querySelectorAll('.lens-btn').forEach(b => {
      b.onclick = () => { A.click(); hooks.setLens(b.dataset.lens); };
    });
    const cl = document.getElementById('camLeft'), cr = document.getElementById('camRight');
    const cm = document.getElementById('camModeBtn'), crs = document.getElementById('camReset');
    if (cl) cl.onclick = () => { A.click(); hooks.orbitCam(-0.45); };
    if (cr) cr.onclick = () => { A.click(); hooks.orbitCam(0.45); };
    if (cm) cm.onclick = () => { A.click(); hooks.cycleCamMode(); };
    if (crs) crs.onclick = () => { A.click(); hooks.resetCam(); };
    const nc = document.getElementById('npcClose');
    if (nc) nc.onclick = () => {
      if (FS.KhmerVoice && FS.KhmerVoice.stop) FS.KhmerVoice.stop();
      document.getElementById('npcDialog').classList.add('hidden');
    };
  }

  function openMultiplayerModal() {
    if (!FS.MP) return;
    activeModal = 'multiplayer';
    document.getElementById('modalBackdrop').classList.remove('hidden');
    document.getElementById('modalTitle').textContent = '🌐 Village Co-op Multiplayer';
    document.getElementById('modalTabs').innerHTML = '';
    const cfg = FS.MP.getConfig();
    const st = FS.MP.getStatus();
    const players = FS.MP.getPlayers();
    const colors = ['#e05348', '#4fa3d1', '#68b85b', '#e6b13c', '#9c6ade', '#f472b6'];
    const body = document.getElementById('modalBody');
    body.innerHTML = `
      <div class="item-card">
        <div class="item-top"><div class="item-emoji">☁️</div><div>
          <strong>24/7 Cloud Server (Play Even When Your PC Is Off!)</strong>
          <small>Status: <b style="color:${st === 'online' ? '#7dff75' : st === 'connecting' ? '#ffd46b' : '#ffbdb8'}">${st.toUpperCase()}</b></small>
        </div></div>
        <p class="item-desc">Paste your always-on cloud server URL (from Render, Fly.io, or Railway) so you and your friend share the exact same Cambodian village anytime — even when either PC shuts down.</p>
        <div style="display:flex;gap:8px;margin-top:4px">
          <input id="mpUrlInput" class="farm-input" placeholder="e.g. https://kampong-harvest.onrender.com (or ws://localhost:3000/ws)" value="${cfg.url || ''}" />
          <button id="mpConnectBtn" class="btn-sm green">${st === 'online' ? 'Reconnect' : 'Connect'}</button>
          ${st === 'online' ? '<button id="mpDisconnectBtn" class="btn-sm red">Leave</button>' : ''}
        </div>
      </div>
      <div class="mp-grid">
        <div class="item-card">
          <strong style="color:#ffe7b0">Your Farmer Identity</strong>
          <input id="mpNameInput" class="farm-input" maxlength="22" value="${cfg.name || 'Khmer Farmer'}" placeholder="Farmer name" />
          <div style="display:flex;align-items:center;gap:8px;margin-top:4px">
            <small style="color:var(--parchment-dim)">Shirt Color:</small>
            ${colors.map(c => `<button class="swatch mp-swatch" data-col="${c}" style="background:${c};cursor:pointer;${cfg.color === c ? 'transform:scale(1.25);box-shadow:0 0 0 2px #ffd970' : ''}"></button>`).join('')}
          </div>
          <div style="display:flex;gap:8px;margin-top:6px">
            <button id="mpSaveProfile" class="btn-sm">Save Identity</button>
            <button id="mpToggleChat" class="btn-sm ghost">Toggle Chat</button>
            <button id="mpSyncNow" class="btn-sm ghost">Push World Save</button>
          </div>
        </div>
        <div class="item-card">
          <strong style="color:#ffe7b0">Online Farmers (${players.length})</strong>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:150px;overflow-y:auto">
            ${players.length ? players.map(p => `<div class="player-row"><span class="swatch" style="background:${p.color}"></span><b>${p.name}</b><small style="margin-left:auto;color:var(--parchment-dim)">${p.id === FS.MP.getMyId() ? 'You' : p.anim || 'Idle'}</small></div>`).join('') : '<small style="color:var(--parchment-dim)">Connect to see friends in the village!</small>'}
          </div>
        </div>
      </div>`;
    let chosenColor = cfg.color || '#e05348';
    body.querySelectorAll('.mp-swatch').forEach(sw => {
      sw.onclick = () => {
        chosenColor = sw.dataset.col;
        body.querySelectorAll('.mp-swatch').forEach(s => s.style.boxShadow = '');
        sw.style.boxShadow = '0 0 0 2px #ffd970';
      };
    });
    document.getElementById('mpConnectBtn').onclick = () => {
      const url = document.getElementById('mpUrlInput').value.trim();
      const nm = document.getElementById('mpNameInput').value.trim() || 'Khmer Farmer';
      FS.MP.updateProfile(nm, chosenColor);
      if (FS.MP.connect(url)) toast('Connecting to shared village server...', 'gold');
      else toast('Enter a valid server URL first.', 'warn');
      setTimeout(() => { if (activeModal === 'multiplayer') openMultiplayerModal(); }, 600);
    };
    const disc = document.getElementById('mpDisconnectBtn');
    if (disc) disc.onclick = () => { FS.MP.disconnect(); toast('Switched to Solo mode.'); openMultiplayerModal(); };
    document.getElementById('mpSaveProfile').onclick = () => {
      const nm = document.getElementById('mpNameInput').value.trim() || 'Khmer Farmer';
      FS.MP.updateProfile(nm, chosenColor);
      toast(`Identity saved as ${nm}!`, 'gold');
      openMultiplayerModal();
    };
    document.getElementById('mpToggleChat').onclick = () => {
      document.getElementById('mpChatBox').classList.toggle('hidden');
      FS.MP.renderChatLog();
    };
    document.getElementById('mpSyncNow').onclick = () => {
      FS.MP.sendWorldSync(hooks.getState(), true);
      toast('Shared village state saved to server!', 'gold');
    };
  }

  function openModModal() {
    activeModal = 'mod';
    document.getElementById('modalBackdrop').classList.remove('hidden');
    document.getElementById('modalTitle').textContent = '🛠️ Mod & Friend Editor';
    document.getElementById('modalTabs').innerHTML = '';
    const current = FS.MOD || { gameTitle: 'Kampong Harvest', startingMoney: 420, crops: {} };
    const body = document.getElementById('modalBody');
    body.innerHTML = `
      <div class="item-card">
        <strong style="color:#ffe7b0">Edit Game Data Anytime (Friend-Friendly!)</strong>
        <p class="item-desc">Tweak crop names, prices, grow days, icons, or default server URL right here — or edit <code>public/data/mod-config.json</code> in GitHub / VS Code / Codespaces so everyone gets updates automatically!</p>
        <textarea id="modJsonArea" class="farm-textarea">${JSON.stringify(current, null, 2)}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
          <button id="modApplyBtn" class="btn-sm green">Apply Live</button>
          <button id="modDownloadBtn" class="btn-sm">Download mod-config.json</button>
          <button id="modResetBtn" class="btn-sm red">Reset Defaults</button>
        </div>
      </div>`;
    document.getElementById('modApplyBtn').onclick = () => {
      try {
        const parsed = JSON.parse(document.getElementById('modJsonArea').value);
        localStorage.setItem('kampong_mod_override_v1', JSON.stringify(parsed));
        if (FS.applyModConfig) FS.applyModConfig(parsed);
        toast('Mod applied live! Crop names & prices updated.', 'gold');
        updateHUD(hooks.getState());
      } catch (e) {
        toast('Invalid JSON: ' + e.message, 'warn');
      }
    };
    document.getElementById('modDownloadBtn').onclick = () => {
      const blob = new Blob([document.getElementById('modJsonArea').value], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'mod-config.json'; a.click();
    };
    document.getElementById('modResetBtn').onclick = () => {
      localStorage.removeItem('kampong_mod_override_v1');
      toast('Reset mod overrides! Reload to restore default JSON.');
    };
  }

  function openGuideModal() {
    activeModal = 'guide';
    document.getElementById('modalBackdrop').classList.remove('hidden');
    document.getElementById('modalTitle').textContent = '❓ Kampong Harvest — Field Guide';
    document.getElementById('modalTabs').innerHTML = '';
    const body = document.getElementById('modalBody');
    body.innerHTML = `
      <div class="card-grid">
        <div class="item-card">
          <div class="item-top"><span class="item-emoji">🎮</span><div><strong>Controls</strong><small>PC &amp; Mobile</small></div></div>
          <p class="item-desc"><b>WASD / Arrows</b> Move · <b>Shift</b> Run · <b>Space</b> Jump<br/><b>Right-Drag / Q/E</b> Orbit Camera · <b>V</b> Camera Mode<br/><b>Click / Tap</b> Farm, harvest, or talk to villagers<br/><b>H</b> Wave · <b>M</b> Market · <b>B</b> Build · <b>F</b> Sleep · <b>U</b> Co-op</p>
        </div>
        <div class="item-card">
          <div class="item-top"><span class="item-emoji">🌾</span><div><strong>Farming Loop</strong><small>Soil → Crop → Riel</small></div></div>
          <p class="item-desc">1. Till grass with <b>Hoe (2)</b>.<br/>2. Plant seeds with <b>Seeds (6)</b>.<br/>3. Water daily with <b>Can (3)</b> (refill at pond/river!).<br/>4. Harvest ripe crops with <b>Hand (1)</b> or <b>Scythe (4)</b>.<br/>5. Sell at <b>Kampong Market [M]</b> when prices rise!</p>
        </div>
        <div class="item-card">
          <div class="item-top"><span class="item-emoji">🎙️</span><div><strong>Khmer Villagers</strong><small>Real Native Voices!</small></div></div>
          <p class="item-desc"><b>Bopha (Lotus)</b> — Seeds &amp; soil tips.<br/><b>Sokha (Market)</b> — Trade &amp; price tips.<br/><b>Dara (Pasture)</b> — Cattle, hens &amp; sheep.<br/><b>Rith (Mekong Pier)</b> — Fishing tips &amp; rare eels.<br/>Click any villager to hear <b>native Khmer neural audio</b>, read English subtitles, ask for tips, and build ♥ hearts!</p>
        </div>
        <div class="item-card">
          <div class="item-top"><span class="item-emoji">🧬</span><div><strong>Living Soil &amp; Weather</strong><small>Smart Farming</small></div></div>
          <p class="item-desc">Use <b>Tab</b> to view <b>Moisture, N-P-K, and Aura</b> lenses. Plant <b>Mung Bean / Clover</b> beside grains to restore Nitrogen naturally! Rain &amp; Monsoon automatically soak all outdoor plots.</p>
        </div>
        <div class="item-card">
          <div class="item-top"><span class="item-emoji">🎣</span><div><strong>Mekong River Fishing</strong><small>Rod (7)</small></div></div>
          <p class="item-desc">Walk south to the <b>Wooden Pier</b> or pond, equip <b>Rod (7)</b>, click water to cast. When you see <b>❗ BITE!</b>, press <b>Space</b> or click inside the green zone to catch fish &amp; dusk eels!</p>
        </div>
        <div class="item-card">
          <div class="item-top"><span class="item-emoji">🌐</span><div><strong>Co-op Multiplayer</strong><small>Play With Friends</small></div></div>
          <p class="item-desc">Click <b>Solo / Multiplayer [U]</b> to connect to your 24/7 Render cloud server so friends on PC, Android, and iPhone farm together in the same shared Cambodian village!</p>
        </div>
      </div>`;
  }

  return {
    bind, updateHUD, updateInspector, updateActionPrompt, updateGuideChip, updateFishingUI, showNpcDialog, openModal, closeModal, renderModal,
    openMultiplayerModal, openModModal, openGuideModal,
    isModalOpen: () => !!activeModal,
    toast, showDaySummary
  };
})();
