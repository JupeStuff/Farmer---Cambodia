(function () {
  const S = window.KD_SOUND;
  const qs = new URLSearchParams(location.search);
  let roomCode = (qs.get('room') || localStorage.getItem('jomka_room') || 'JOMKA').toUpperCase();
  let playerName = localStorage.getItem('jomka_name') || '';

  let settings = { volume: 0.8, sfx: true, ambience: true, quality: 'high' };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('kd_settings') || '{}')); } catch {}
  function saveSettings() {
    try { localStorage.setItem('kd_settings', JSON.stringify(settings)); } catch {}
    if (S) S.configure(settings);
    applyQuality();
  }

  let myId = null, ws = null, farm = null, crops = {}, goods = {}, recipes = {}, allItems = {}, players = [];
  let selectedSeed = 'sticky_rice', activeModal = null, shopTab = 'seeds', activeNpcId = null, activeMachineId = null;
  let introActive = true, titleActive = true, flyAngle = 0;
  let chatPopups = new Map();

  // 8 Smart Working Village NPCs (crisp friendly text — NO speaking/voice audio!)
  const NPCS = [
    {
      id: 'mira', name: 'Bopha', role: 'Lotus Florist', icon: '🪷', color: '#d96b8c',
      homeX: 16.5, homeZ: 1.2, patrol: [[16.5,1.2],[20.5,2.2],[15.5,-3.2]], shortcut: 'shop', shortcutLabel: '🛒 Open Shop',
      lines: {
        morning: 'Good morning! The lotus blossoms smell wonderful today.',
        rain:    'Monsoon rain helps every crop grow 35% faster!',
        evening: 'Golden sunset is here — the village lanterns are glowing!',
        greet:   'Hello friend! How is your farm blooming today?',
        tip:     'Try growing Mango & Coconut for high-value Village Kitchen dishes!'
      }
    },
    {
      id: 'rowan', name: 'Sokha', role: 'Market Master', icon: '🌾', color: '#b8322a',
      homeX: 7.4, homeZ: 5.2, patrol: [[7.4,5.2],[3.8,5.4],[10.2,5.0]], shortcut: 'market', shortcutLabel: '🏪 Open Market',
      lines: {
        morning: 'Welcome! Sticky Rice fetches a great price at Kampong Market.',
        rain:    'Step under the market awning while the rain waters your crops!',
        evening: 'List spare harvest in the stall so friends can buy anytime!',
        greet:   'Thank you for visiting! Got fresh harvest to trade?',
        tip:     'Cook Sticky Rice w/ Mango & Coconut Sweets in the Village Kitchen!'
      }
    },
    {
      id: 'tessa', name: 'Dara', role: 'Livestock Caretaker', icon: '🐃', color: '#c97b36',
      homeX: 11.2, homeZ: -0.5, patrol: [[11.2,-0.5],[11.2,2.5],[11.0,-3.2]], shortcut: 'barn', shortcutLabel: '🏚️ Open Storage',
      lines: {
        morning: 'Our water buffalo, hens and ducks look super happy today!',
        rain:    'The rain keeps the pasture grass fresh and lush!',
        evening: 'Evening is calm — remember to collect Milk & Eggs!',
        greet:   'Hello! Feed your animals Sticky Rice or Lemongrass for fresh goods.',
        tip:     'Tap glowing Egg & Milk bubbles right above the animals to collect!'
      }
    },
    {
      id: 'finn', name: 'Rith', role: 'Mekong Angler', icon: '🎣', color: '#3c6e91',
      homeX: -6.5, homeZ: 10.6, patrol: [[-6.5,10.6],[-6.5,12.2]], shortcut: 'orders', shortcutLabel: '🚚 Order Board',
      lines: {
        morning: 'The Mekong River is calm — tap the pier to cast your line!',
        rain:    'Fish bite even faster during monsoon showers!',
        evening: 'Fireflies dance along the bridge when the sun dips low.',
        greet:   'Warm greetings! Catch Mekong Fish for bonus Riel & XP.',
        tip:     'Click the Fishing Pier or 🎣 Fish button every 10s for fresh fish!'
      }
    },
    {
      id: 'chann', name: 'Chann', role: 'Village Chef', icon: '🍵', color: '#e08a24',
      homeX: 1.4, homeZ: -4.4, patrol: [[1.4,-4.4],[-2.2,-4.4],[1.4,-5.0]], shortcut: 'shop', shortcutLabel: '🛒 Buy Seeds',
      lines: {
        morning: 'Fresh palm sugar is simmering at the boiler this morning!',
        rain:    'A hot cup of Lemongrass Tea warms the whole village.',
        evening: 'Dinner is almost ready at the Village Kitchen!',
        greet:   'Tap any workshop to queue multiple dishes back-to-back!',
        tip:     'Unlock extra queue slots to cook several recipes while offline!'
      }
    },
    {
      id: 'vanna', name: 'Vanna', role: 'Bamboo Weaver', icon: '🧺', color: '#2b9168',
      homeX: 4.9, homeZ: -4.4, patrol: [[4.9,-4.4],[8.4,-4.4],[4.9,-5.1]], shortcut: 'barn', shortcutLabel: '🏚️ Storage',
      lines: {
        morning: 'Hand-woven bamboo baskets are always in demand at the market!',
        rain:    'Good weather to weave under the Bamboo Workshop roof.',
        evening: 'Every basket we craft brings coins for the whole village.',
        greet:   'Need more bamboo? Pick up a Bamboo Bundle in the Shop!',
        tip:     'Try crafting Fresh Butter & Mango Lassi at the Dairy Press!'
      }
    },
    {
      id: 'mony', name: 'Mony', role: 'Terrace Keeper', icon: '🌾', color: '#6b8e23',
      homeX: -4.0, homeZ: -14.5, patrol: [[-12.0,-14.0],[0.0,-14.0],[10.0,-14.0]], shortcut: 'quests', shortcutLabel: '📜 Daily Quests',
      lines: {
        morning: 'Our 20 golden rice terraces stretch across the whole valley!',
        rain:    'Golden fields soak up every drop of tropical rain.',
        evening: 'Look how the sunset paints the rice terraces amber!',
        greet:   'Walk north to admire the expanded terraced rice valley.',
        tip:     'Check Daily Quests for big bonus Riel, XP, and Gems!'
      }
    },
    {
      id: 'srey', name: 'Srey', role: 'Orchard Tender', icon: '🥭', color: '#8f4eb8',
      homeX: -20.5, homeZ: -4.0, patrol: [[-20.5,-4.0],[-26.0,-1.0],[-17.5,2.5]], shortcut: 'shop', shortcutLabel: '🛒 Orchard Seeds',
      lines: {
        morning: 'Sweet mangoes and coconuts thrive beside the Lotus Pond!',
        rain:    'Our ducks love splashing near the pond banks in the rain.',
        evening: 'Quiet evenings in the West Orchard are the best.',
        greet:   'Try the Lemongrass Tea House right beside the orchard!',
        tip:     'Use the fast-travel buttons at top-right to jump across zones!'
      }
    },
    {
      id: 'kosal', name: 'Kosal', role: 'Bamboo Cutter', icon: '🎋', color: '#2e8b57',
      homeX: -24.0, homeZ: -48.0, patrol: [[-24.0,-48.0],[-20.0,-34.0],[-28.0,-58.0]], shortcut: 'shop', shortcutLabel: '🛒 Bamboo Shop',
      lines: {
        morning: 'The upper bamboo grove stretches far north into the hills!',
        rain:    'Fresh monsoon rain makes bamboo shoots grow tall and strong.',
        evening: 'The lanterns along the hillside hamlet look peaceful at dusk.',
        greet:   'Walk straight north from the Lotus Pond to explore our hillside!',
        tip:     'Grab Bamboo Bundles from the Shop to weave extra baskets!'
      }
    },
    {
      id: 'nita', name: 'Nita', role: 'North Market', icon: '🏮', color: '#d44c3d',
      homeX: 4.0, homeZ: -56.0, patrol: [[4.0,-56.0],[-2.0,-54.0],[10.0,-58.0]], shortcut: 'market', shortcutLabel: '🏪 Open Market',
      lines: {
        morning: 'Welcome to the grand North Market Town — bustling all morning!',
        rain:    'Warm Lemongrass Tea keeps traders happy under the awnings.',
        evening: 'Our market square glows under golden lanterns every sunset!',
        greet:   'Follow the grand center avenue all the way up from your farm!',
        tip:     'Deliver large Village Orders for huge Riel & XP rewards!'
      }
    },
    {
      id: 'pich', name: 'Pich', role: 'Highland Elder', icon: '🏔️', color: '#4d6ea8',
      homeX: 34.0, homeZ: -54.0, patrol: [[34.0,-54.0],[28.0,-46.0],[40.0,-58.0]], shortcut: 'orders', shortcutLabel: '🚚 Order Board',
      lines: {
        morning: 'From Highland Kampong you can see the whole valley below!',
        rain:    'The Cardamom Hills catch every cool breeze off the fields.',
        evening: 'Fireflies gather across the highland rice terraces at dusk.',
        greet:   'Welcome north to Highland Kampong! Plenty of land to explore.',
        tip:     'Try spinning the Bonus Wheel for free coins, gems & Mango Lassi!'
      }
    }
  ];

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    document.getElementById('toasts').appendChild(el);
    setTimeout(() => el.remove(), 3100);
  }

  function spawnFloat(worldX, worldZ, text, yOffset = 1.6) {
    const v = new THREE.Vector3(worldX, yOffset, worldZ).project(camera);
    const sx = (v.x * 0.5 + 0.5) * innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * innerHeight;
    const el = document.createElement('div');
    el.className = 'float-pop';
    el.style.left = sx + 'px'; el.style.top = sy + 'px';
    el.textContent = text;
    document.getElementById('floatLayer').appendChild(el);
    setTimeout(() => el.remove(), 1350);
  }

  // --- THREE.JS EXPANDED 220x220 HAY DAY DIORAMA ---
  const canvas = document.getElementById('gameCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#66c4ff');
  scene.fog = new THREE.Fog('#c2e8c8', 105, 240);

  const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.5, 420);
  let camTarget = new THREE.Vector3(-0.8, 0, -0.4);
  let camGoal = null;
  let camZoom = 38;
  function updateCamera() {
    const elev = camZoom * 0.70;
    const back = camZoom * 0.88;
    camera.position.set(camTarget.x - back * 0.14, elev, camTarget.z + back);
    camera.lookAt(camTarget);
  }
  updateCamera();

  const hemi = new THREE.HemisphereLight('#d6eeff', '#3a8c1e', 0.48);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffefc0', 1.18);
  sun.position.set(24, 38, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -40; sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 36; sun.shadow.camera.bottom = -36;
  sun.shadow.bias = -0.0003;
  scene.add(sun);

  function applyQuality() {
    if (settings.quality === 'fast') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
    } else if (settings.quality === 'balanced') {
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
    } else {
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
    }
  }
  applyQuality();

  // --- STYLIZED HAND-PAINTED HAY DAY TEXTURES (crisp, vibrant, sunlit — zero muddy noise!) ---
  function makeCanvasTex(size, drawFn, rx = 1, ry = 1, alpha = false) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    drawFn(ctx, size);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = alpha ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.wrapT = alpha ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (t.encoding !== undefined) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  // 1) Lush painted emerald-lime Hay Day meadow with soft stripes, clover & tiny wildflowers
  const meadowTex = makeCanvasTex(512, (ctx, S) => {
    ctx.fillStyle = '#5bb324';
    ctx.fillRect(0, 0, S, S);
    // Soft mown sunlit diagonal warmth
    for (let y = 0; y < S; y += 128) {
      ctx.fillStyle = 'rgba(132, 214, 54, 0.16)';
      ctx.fillRect(0, y, S, 64);
    }
    // Painterly layered grass patches
    for (let i = 0; i < 240; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 10 + Math.random() * 26;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(54, 138, 22, 0.26)' : (i % 3 === 1 ? 'rgba(126, 206, 52, 0.22)' : 'rgba(74, 166, 30, 0.22)');
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.65, Math.random() * 3.14, 0, Math.PI * 2); ctx.fill();
    }
    // Crisp little grass tufts (hand-painted V-blades)
    ctx.lineCap = 'round';
    for (let i = 0; i < 320; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      ctx.strokeStyle = i % 2 === 0 ? '#3e8a1a' : '#82d63a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 7); ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 6); ctx.stroke();
    }
    // Tiny sunlit clover & meadow daisies
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      ctx.fillStyle = i % 4 === 0 ? '#fff6b8' : (i % 4 === 1 ? '#ffffff' : '#ffeb6b');
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }, 22, 22, false);

  // 2) Feathered warm golden-tan dirt road with subtle wheel ruts & pebbles (NO harsh dark plank!)
  function makeDirtPathTex(horizontal = true) {
    return makeCanvasTex(512, (ctx, S) => {
      ctx.clearRect(0, 0, S, S);
      const g = horizontal ? ctx.createLinearGradient(0, 0, 0, S) : ctx.createLinearGradient(0, 0, S, 0);
      g.addColorStop(0.00, 'rgba(218, 174, 108, 0.0)');
      g.addColorStop(0.14, 'rgba(214, 166, 96, 0.85)');
      g.addColorStop(0.32, 'rgba(232, 189, 122, 1.0)');
      g.addColorStop(0.50, 'rgba(222, 176, 108, 1.0)');
      g.addColorStop(0.68, 'rgba(232, 189, 122, 1.0)');
      g.addColorStop(0.86, 'rgba(214, 166, 96, 0.85)');
      g.addColorStop(1.00, 'rgba(218, 174, 108, 0.0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      // Soft sandy speckles & wheel track shading
      for (let i = 0; i < 480; i++) {
        const x = Math.random() * S, y = Math.random() * S;
        const pos = horizontal ? y / S : x / S;
        if (pos < 0.14 || pos > 0.86) continue;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(176, 124, 62, 0.25)' : 'rgba(255, 232, 184, 0.30)';
        ctx.beginPath(); ctx.ellipse(x, y, 2 + Math.random() * 5, 1.5 + Math.random() * 3.5, Math.random() * 3, 0, Math.PI * 2); ctx.fill();
      }
      // Gentle darker cart-wheel ruts
      ctx.fillStyle = 'rgba(166, 114, 54, 0.18)';
      if (horizontal) { ctx.fillRect(0, S * 0.28, S, 26); ctx.fillRect(0, S * 0.64, S, 26); }
      else { ctx.fillRect(S * 0.28, 0, 26, S); ctx.fillRect(S * 0.64, 0, 26, S); }
    }, 1, 1, true);
  }
  const roadTexH = makeDirtPathTex(true);
  const roadTexV = makeDirtPathTex(false);

  // 3) Organic rounded sandy village courtyard with soft feathered grass blend (NO white square!)
  const plazaTex = makeCanvasTex(512, (ctx, S) => {
    ctx.clearRect(0, 0, S, S);
    const rg = ctx.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.49);
    rg.addColorStop(0.0, 'rgba(235, 198, 138, 1.0)');
    rg.addColorStop(0.62, 'rgba(222, 178, 114, 0.96)');
    rg.addColorStop(0.84, 'rgba(206, 158, 94, 0.58)');
    rg.addColorStop(1.0, 'rgba(206, 158, 94, 0.0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.49, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 360; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * S * 0.42;
      const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(182, 132, 72, 0.22)' : 'rgba(255, 236, 196, 0.28)';
      ctx.beginPath(); ctx.ellipse(x, y, 4 + Math.random() * 8, 3 + Math.random() * 5, a, 0, Math.PI * 2); ctx.fill();
    }
    // Cute cobblestone ring around the village well!
    ctx.strokeStyle = 'rgba(164, 136, 102, 0.55)';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#e4d5b8' : '#cfb994';
      ctx.beginPath(); ctx.arc(S / 2 + Math.cos(a) * 58, S / 2 + Math.sin(a) * 58, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }, 1, 1, true);

  // 4) Rich hand-painted tilled crop bed soil (warm cocoa with sunlit plowed furrows!)
  const tilledTex = makeCanvasTex(256, (ctx, S) => {
    ctx.fillStyle = '#8b572a'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 6; i++) {
      const y = i * (S / 6);
      ctx.fillStyle = '#6d411c'; ctx.fillRect(8, y + 4, S - 16, 16);
      ctx.fillStyle = '#a86f3c'; ctx.fillRect(10, y + 20, S - 20, 14);
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 40, 16, 0.25)' : 'rgba(196, 138, 78, 0.20)';
      ctx.beginPath(); ctx.arc(Math.random() * S, Math.random() * S, 2 + Math.random() * 3, 0, Math.PI * 2); ctx.fill();
    }
  }, 1, 1, false);

  // 5) Bright sunlit Golden Rice Terrace wave texture
  const paddyGoldTex = makeCanvasTex(256, (ctx, S) => {
    ctx.fillStyle = '#ebb926'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) {
      const y = i * (S / 8);
      ctx.fillStyle = i % 2 === 0 ? '#f8d84a' : '#d89d1c';
      ctx.fillRect(0, y, S, S / 8);
    }
    for (let i = 0; i < 160; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#fff08a' : '#c68a14';
      ctx.lineWidth = 2;
      const x = Math.random() * S, y = Math.random() * S;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6, y - 4); ctx.stroke();
    }
  }, 2, 1, false);

  // Soft circular glow sprite for fireflies, smoke & rain
  const dotCanvas = document.createElement('canvas'); dotCanvas.width = 64; dotCanvas.height = 64;
  const dctx = dotCanvas.getContext('2d');
  const dg = dctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  dg.addColorStop(0, 'rgba(255,255,255,1)'); dg.addColorStop(0.4, 'rgba(255,250,220,0.7)'); dg.addColorStop(1, 'rgba(255,255,255,0)');
  dctx.fillStyle = dg; dctx.fillRect(0, 0, 64, 64);
  const softDot = new THREE.CanvasTexture(dotCanvas);

  // MASSIVE 420x420 Vibrant Sunlit Hay Day Valley extending DEEPLY FORWARD (-Z to -96)!
  meadowTex.repeat.set(42, 42);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 420),
    new THREE.MeshStandardMaterial({ map: meadowTex, color: '#ffffff', roughness: 0.92, metalness: 0.0 })
  );
  ground.rotation.x = -Math.PI / 2; ground.position.z = -30; ground.receiveShadow = true;
  scene.add(ground);

  // East Kampong Village courtyard
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ map: plazaTex, transparent: true, roughness: 0.94, depthWrite: false })
  );
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(22.5, 0.024, -1.2); plaza.receiveShadow = true; scene.add(plaza);

  // Second North-East Hamlet courtyard
  const plaza2 = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 15),
    new THREE.MeshStandardMaterial({ map: plazaTex, transparent: true, roughness: 0.94, depthWrite: false })
  );
  plaza2.rotation.x = -Math.PI / 2; plaza2.position.set(42.0, 0.024, -14.0); scene.add(plaza2);

  // West Orchard Hamlet courtyard
  const plaza3 = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12),
    new THREE.MeshStandardMaterial({ map: plazaTex, transparent: true, roughness: 0.94, depthWrite: false })
  );
  plaza3.rotation.x = -Math.PI / 2; plaza3.position.set(-34.0, 0.024, -4.0); scene.add(plaza3);

  // NEW FORWARD (-Z) VILLAGE COURTYARDS!
  const plazaNorth = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 22),
    new THREE.MeshStandardMaterial({ map: plazaTex, transparent: true, roughness: 0.94, depthWrite: false })
  );
  plazaNorth.rotation.x = -Math.PI / 2; plazaNorth.position.set(4.0, 0.024, -56.0); scene.add(plazaNorth);

  const plazaHighland = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 20),
    new THREE.MeshStandardMaterial({ map: plazaTex, transparent: true, roughness: 0.94, depthWrite: false })
  );
  plazaHighland.rotation.x = -Math.PI / 2; plazaHighland.position.set(34.0, 0.024, -54.0); scene.add(plazaHighland);

  const plazaNW = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 16),
    new THREE.MeshStandardMaterial({ map: plazaTex, transparent: true, roughness: 0.94, depthWrite: false })
  );
  plazaNW.rotation.x = -Math.PI / 2; plazaNW.position.set(-24.0, 0.024, -50.0); scene.add(plazaNW);

  // Main E-W warm golden dirt road stretching across the valley
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 4.0),
    new THREE.MeshStandardMaterial({ map: roadTexH, transparent: true, roughness: 0.95, depthWrite: false })
  );
  road.rotation.x = -Math.PI / 2; road.position.set(4, 0.028, 7.2); road.receiveShadow = true; scene.add(road);

  // Upper E-W Grand Northern Boulevard linking NW Hamlet <-> North Market Town <-> Highland Kampong!
  const roadNorthEW = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 4.0),
    new THREE.MeshStandardMaterial({ map: roadTexH, transparent: true, roughness: 0.95, depthWrite: false })
  );
  roadNorthEW.rotation.x = -Math.PI / 2; roadNorthEW.position.set(6, 0.027, -54.0); scene.add(roadNorthEW);

  // Mid-North Crossroad connecting upper rice terraces!
  const roadMidEW = new THREE.Mesh(
    new THREE.PlaneGeometry(86, 3.6),
    new THREE.MeshStandardMaterial({ map: roadTexH, transparent: true, roughness: 0.95, depthWrite: false })
  );
  roadMidEW.rotation.x = -Math.PI / 2; roadMidEW.position.set(6, 0.026, -28.0); scene.add(roadMidEW);

  // 3 GRAND NORTHBOUND (-Z) AVENUES matching your 3 forward arrows!
  // 1) Center Avenue: Farmstead straight north through terraces to North Market Town & Lookout
  const roadN = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 82),
    new THREE.MeshStandardMaterial({ map: roadTexV, transparent: true, roughness: 0.95, depthWrite: false })
  );
  roadN.rotation.x = -Math.PI / 2; roadN.position.set(13.0, 0.026, -33.0); roadN.receiveShadow = true; scene.add(roadN);

  // 2) West Avenue: Lotus Pond straight north to NW Bamboo Hamlet
  const roadNW = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 62),
    new THREE.MeshStandardMaterial({ map: roadTexV, transparent: true, roughness: 0.95, depthWrite: false })
  );
  roadNW.rotation.x = -Math.PI / 2; roadNW.position.set(-22.0, 0.026, -35.0); scene.add(roadNW);

  // 3) East Avenue: Kampong Village straight north to Highland Kampong
  const roadNE = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 66),
    new THREE.MeshStandardMaterial({ map: roadTexV, transparent: true, roughness: 0.95, depthWrite: false })
  );
  roadNE.rotation.x = -Math.PI / 2; roadNE.position.set(32.0, 0.026, -34.0); scene.add(roadNE);

  // Diagonal road connecting East Village to North-East Hamlet
  const roadHamlet = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 3.4),
    new THREE.MeshStandardMaterial({ map: roadTexH, transparent: true, roughness: 0.95, depthWrite: false })
  );
  roadHamlet.rotation.x = -Math.PI / 2; roadHamlet.rotation.z = 0.56; roadHamlet.position.set(32.5, 0.025, -7.8); scene.add(roadHamlet);

  // Soft sandy riverbank edge between the meadow road and the Mekong River
  const bankStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 2.4),
    new THREE.MeshStandardMaterial({ map: roadTexH, transparent: true, opacity: 0.85, roughness: 0.96, depthWrite: false })
  );
  bankStrip.rotation.x = -Math.PI / 2; bankStrip.position.set(0, 0.05, 9.6); scene.add(bankStrip);

  // Custom GLSL Animated Water Shader (rich tropical turquoise-cobalt with soft foam!)
  const waterUniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color('#27c2e8') },
    uDeep: { value: new THREE.Color('#1376bd') },
    uSun: { value: new THREE.Color('#fff5c2') }
  };
  const riverMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 0.45 + uTime * 1.6) * cos(p.y * 0.55 - uTime * 1.2) * 0.08;
        p.z += w;
        vWave = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow, uDeep, uSun;
      varying vec2 vUv;
      varying float vWave;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv * vec2(26.0, 5.0);
        float r1 = noise(uv + vec2(uTime * 0.45, uTime * 0.15));
        float r2 = noise(uv * 2.1 - vec2(uTime * 0.32, -uTime * 0.25));
        float rip = (r1 + r2) * 0.5;
        float shoreFoam = smoothstep(0.84, 0.99, vUv.y) * smoothstep(0.35, 0.75, rip);
        float glint = pow(max(0.0, rip), 5.0) * 0.65;
        vec3 col = mix(uDeep, uShallow, clamp(0.32 + rip * 0.55 + vWave * 2.0, 0.0, 1.0));
        col += uSun * glint;
        col = mix(col, vec3(0.96, 0.99, 1.0), shoreFoam * 0.72);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(360, 22, 64, 10), riverMat);
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.12, 20.4); scene.add(river);

  const pond = new THREE.Mesh(new THREE.CircleGeometry(5.8, 32), riverMat);
  pond.rotation.x = -Math.PI / 2; pond.position.set(-20.0, 0.12, 0.5); scene.add(pond);

  // --- LUSH HAY DAY PROPS (Makes the WHOLE map vibrant & bursting with life!) ---
  // Cobblestone stepping stones connecting Farmstead -> Market -> Village -> Bridge!
  const cobbleMat = new THREE.MeshStandardMaterial({ color: '#d8c8a8', roughness: 0.88 });
  const stonePaths = [
    [-6.5, 4.0], [-4.5, 4.5], [-2.5, 4.8], [0.5, 4.8], [2.8, 5.2], [4.5, 5.8],
    [9.8, 5.2], [12.0, 3.8], [13.5, 1.8], [15.0, 0.2], [17.8, -0.4], [20.2, -0.6],
    [-6.5, 6.2], [-6.5, 8.2], [-6.5, 9.6]
  ];
  for (const [sx, sz] of stonePaths) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.08, 7), cobbleMat);
    st.position.set(sx, 0.04, sz); st.rotation.y = Math.random() * 3.14; st.receiveShadow = true; scene.add(st);
  }

  // Hay bales, wooden barrels, mossy boulders & colorful flower beds!
  const hayMat = new THREE.MeshStandardMaterial({ color: '#e6be3a', roughness: 0.88 });
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8a857a', roughness: 0.86 });
  const bushMatA = new THREE.MeshStandardMaterial({ color: '#2b8a28', roughness: 0.78 });
  const bushMatB = new THREE.MeshStandardMaterial({ color: '#45ab2e', roughness: 0.75 });
  const flCols = ['#ff5fa2', '#ffd83b', '#ff7b47', '#b678ff', '#ffffff'];

  [[-12.6, -2.5], [-12.2, -1.2], [-11.5, -2.0], [11.6, -4.8], [12.6, -4.2], [-8.8, -9.2]].forEach(([hx, hz], i) => {
    const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.82, 12), hayMat);
    bale.rotation.z = Math.PI / 2; bale.rotation.y = i * 0.6;
    bale.position.set(hx, 0.45, hz); bale.castShadow = true; bale.receiveShadow = true; scene.add(bale);
  });
  [[-14.5, 4.5], [-13.2, 6.2], [11.5, 5.2], [14.2, -8.5], [-23.5, 5.2], [29.8, -6.8], [31.5, 0.5]].forEach(([rx, rz]) => {
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72 + Math.random() * 0.45, 1), rockMat);
    rk.scale.set(1.25, 0.62, 1.0); rk.position.set(rx, 0.25, rz); rk.castShadow = true; rk.receiveShadow = true; scene.add(rk);
  });

  // Soft grounded contact shadow disc helper so NO model ever looks floaty!
  const cShadowCanvas = document.createElement('canvas'); cShadowCanvas.width = 64; cShadowCanvas.height = 64;
  const csx = cShadowCanvas.getContext('2d');
  const csg = csx.createRadialGradient(32, 32, 2, 32, 32, 30);
  csg.addColorStop(0, 'rgba(18,32,8,0.42)'); csg.addColorStop(1, 'rgba(18,32,8,0)');
  csx.fillStyle = csg; csx.fillRect(0, 0, 64, 64);
  const cShadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cShadowCanvas), transparent: true, depthWrite: false });
  function addContactShadow(parent, radius = 0.7) {
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), cShadowMat);
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; parent.add(disc);
  }

  // Shoreline cattail reeds along the Mekong River
  const reedMat = new THREE.MeshStandardMaterial({ color: '#457a29', roughness: 0.9 });
  const reedTop = new THREE.MeshStandardMaterial({ color: '#5c381c', roughness: 0.95 });
  for (let i = -32; i <= 32; i += 2.2) {
    if (i > -9.2 && i < -3.8) continue; // bridge opening
    const rz = 9.8 + Math.random() * 0.8;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.2 + Math.random() * 0.5, 5), reedMat);
    stem.position.set(i + (Math.random() - 0.5), 0.55, rz); stem.rotation.z = (Math.random() - 0.5) * 0.25; scene.add(stem);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 6), reedTop);
    tip.position.set(stem.position.x, stem.position.y + 0.55, rz); scene.add(tip);
  }

  // Fluttering Colorful Butterflies + Buzzing Bees + Floating Golden Sun Motes + Water Ripples!
  const butterflies = [];
  for (let i = 0; i < 12; i++) {
    const bf = new THREE.Group();
    const wingCol = ['#ffcf3b', '#ff6ea8', '#5ec8ff', '#ffffff'][i % 4];
    const wm = new THREE.MeshBasicMaterial({ color: wingCol, side: THREE.DoubleSide });
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), wm); wl.position.x = -0.12; bf.add(wl);
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), wm); wr.position.x =  0.12; bf.add(wr);
    const cx = -16 + Math.random() * 44, cz = -8 + Math.random() * 14;
    bf.position.set(cx, 1.2, cz); scene.add(bf);
    butterflies.push({ g: bf, wl, wr, cx, cz, r: 1.5 + Math.random() * 2.5, a: Math.random() * 6.28, spd: 0.7 + Math.random() * 0.6 });
  }
  const rippleRings = [];
  for (let i = 0; i < 4; i++) {
    const rg = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.78, 24), new THREE.MeshBasicMaterial({ color: '#e8f9ff', transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
    rg.rotation.x = -Math.PI / 2; rg.position.set(i < 2 ? -20 : 2.5, 0.08, i < 2 ? 0.5 : 15.6); scene.add(rg);
    rippleRings.push({ m: rg, p: i * 0.25 });
  }
  const pollenPos = new Float32Array(90 * 3);
  for (let i = 0; i < 90; i++) { pollenPos[i*3] = (Math.random()-0.5)*64; pollenPos[i*3+1] = 0.8+Math.random()*6.5; pollenPos[i*3+2] = (Math.random()-0.5)*36; }
  const pollenGeo = new THREE.BufferGeometry(); pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
  const pollenPts = new THREE.Points(pollenGeo, new THREE.PointsMaterial({ color: '#fff2a6', map: softDot, size: 0.34, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pollenPts);

  // Expanded TWO-TIER Golden Rice Terrace Valley (32 sweeping golden rice beds stretching north!)
  const paddySoil = new THREE.MeshStandardMaterial({ color: '#9c6c34', roughness: 0.92 });
  const paddyGold = new THREE.MeshStandardMaterial({ map: paddyGoldTex, color: '#ffffff', roughness: 0.80 });
  for (let gx = 0; gx < 10; gx++) {
    for (let gz = 0; gz < 2; gz++) {
      const fx = -26 + gx * 5.2, fz = -15.5 - gz * 4.8;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 3.9), paddySoil);
      bed.position.set(fx, 0.07, fz); bed.receiveShadow = true; scene.add(bed);
      for (let rr = -1; rr <= 1; rr++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.38, 0.92), paddyGold);
        ridge.position.set(fx, 0.28, fz + rr * 1.12); ridge.castShadow = true; ridge.receiveShadow = true; scene.add(ridge);
      }
    }
  }
  // Upper Tier 2 Golden Rice Terraces (north of mid-road, z = -34..-40!)
  for (let gx = 0; gx < 6; gx++) {
    for (let gz = 0; gz < 2; gz++) {
      const fx = -12 + gx * 5.4 + (gx >= 4 ? 10 : 0), fz = -34.5 - gz * 5.2;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 3.9), paddySoil);
      bed.position.set(fx, 0.07, fz); bed.receiveShadow = true; scene.add(bed);
      for (let rr = -1; rr <= 1; rr++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.38, 0.92), paddyGold);
        ridge.position.set(fx, 0.28, fz + rr * 1.12); ridge.castShadow = true; ridge.receiveShadow = true; scene.add(ridge);
      }
    }
  }

  // Rolling lush distant Cardamom Hills pushed WAY back to z = -102 so the whole forward valley opens wide!
  const hillMat = new THREE.MeshStandardMaterial({ color: '#4cb030', roughness: 0.94 });
  for (let i = -9; i <= 9; i++) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(16 + (Math.abs(i) % 3) * 4, 14, 10), hillMat);
    h.scale.set(1.8, 0.56, 1.0); h.position.set(i * 20, -2.0, -104 - (Math.abs(i) % 2) * 8);
    scene.add(h);
  }
  for (let j = -2; j <= 1; j++) {
    const hw = new THREE.Mesh(new THREE.SphereGeometry(16, 14, 10), hillMat);
    hw.scale.set(1.2, 0.5, 1.8); hw.position.set(-82, -1.8, j * 28 - 22); scene.add(hw);
    const he = new THREE.Mesh(new THREE.SphereGeometry(16, 14, 10), hillMat);
    he.scale.set(1.2, 0.5, 1.8); he.position.set(88, -1.8, j * 28 - 22); scene.add(he);
  }

  // Fluffy drifting clouds high overhead (never blocking zoomed-out valley view!)
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.36, depthWrite: false });
  const clouds = [];
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (j === 1 ? 0.9 : 0), 10, 8), cloudMat);
      puff.scale.set(1.4, 0.5, 1.0); puff.position.set((j - 1) * 2.2, j === 1 ? 0.5 : 0, 0); cg.add(puff);
    }
    cg.position.set(-60 + i * 18, 38 + (i % 3) * 3.5, -52 + (i % 2) * 26);
    scene.add(cg); clouds.push(cg);
  }

  // Circling tropical birds
  const birds = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: '#2b241d' });
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.24), birdMat);
    scene.add(b);
    birds.push({ m: b, r: 16 + i * 3.8, h: 11 + (i % 3) * 2.2, spd: 0.24 + (i % 3) * 0.06, a: i * 0.9 });
  }

  // Evening village lanterns & window lights
  const lanternLights = [];
  function addLantern(x, z) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#4d2d14' }));
    post.position.set(x, 1.1, z); post.castShadow = true; scene.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffe588' }));
    bulb.position.set(x, 2.25, z); scene.add(bulb);
    const pl = new THREE.PointLight('#ffbe55', 0.2, 9); pl.position.set(x, 2.2, z); scene.add(pl);
    lanternLights.push(pl);
  }
  addLantern(14.5, 4.5); addLantern(22.5, 4.5); addLantern(30.0, 4.5);
  addLantern(-4.5, 9.2); addLantern(-8.5, 9.2); addLantern(14.5, -6.5);
  // Forward Valley Lanterns illuminating the 3 northbound districts!
  addLantern(-2.0, -52.0); addLantern(10.0, -52.0); addLantern(4.0, -61.0);
  addLantern(28.0, -50.0); addLantern(39.0, -50.0); addLantern(-24.0, -45.0);
  addLantern(11.0, -32.0); addLantern(15.0, -42.0);

  // Weather Rain, Fireflies & Bakery Chimney Smoke!
  const rainCount = 700, rPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) { rPos[i*3] = (Math.random()-0.5)*70; rPos[i*3+1] = Math.random()*24; rPos[i*3+2] = (Math.random()-0.5)*50; }
  const rGeo = new THREE.BufferGeometry(); rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  const rainPts = new THREE.Points(rGeo, new THREE.PointsMaterial({ color: '#c4e8ff', map: softDot, size: 0.30, transparent: true, opacity: 0.78, depthWrite: false }));
  rainPts.visible = false; scene.add(rainPts);

  const ffCount = 65, fPos = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount; i++) { fPos[i*3] = (Math.random()-0.5)*58; fPos[i*3+1] = 0.6+Math.random()*2.5; fPos[i*3+2] = (Math.random()-0.5)*36; }
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fireflyPts = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: '#ffe866', map: softDot, size: 0.55, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(fireflyPts);

  const smokePuffs = [];
  const smokeMat = new THREE.MeshBasicMaterial({ color: '#f2eee6', transparent: true, opacity: 0.55 });
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), smokeMat.clone());
    sp.position.set(-1.85, 2.2 + i * 0.65, -6.55); scene.add(sp);
    smokePuffs.push({ m: sp, p: i / 6 });
  }

  // White cozy picket fence around the pasture
  const fenceMat = new THREE.MeshStandardMaterial({ color: '#f8f2e4', roughness: 0.65 });
  function addFence(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = Math.atan2(x2 - x1, z2 - z1);
    const posts = Math.max(2, Math.round(len / 1.15));
    for (let i = 0; i <= posts; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), fenceMat);
      p.position.set(0, 0.36, -len / 2 + (i / posts) * len); p.castShadow = true; g.add(p);
    }
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, len), fenceMat); r1.position.y = 0.52; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, len), fenceMat); r2.position.y = 0.28; g.add(r2);
    scene.add(g);
  }
  addFence(4.2, -3.9, 10.6, -3.9); addFence(4.2, -3.9, 4.2, 3.8);
  addFence(10.6, -3.9, 10.6, 3.8); addFence(4.2, 3.8, 10.6, 3.8);

  // --- GLB LOADER (ALL 16 BLENDER 5.3 MODELS!) ---
  const loader = new THREE.GLTFLoader();
  const glbCache = new Map();
  function loadGlb(name) {
    if (!glbCache.has(name)) {
      glbCache.set(name, new Promise((res) => {
        loader.load(`models/${name}.glb`, (g) => {
          g.scene.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
          res(g.scene);
        }, undefined, () => res(null));
      }));
    }
    return glbCache.get(name);
  }

  const clickTargets = [];
  function makeClickable(obj, meta) {
    obj.traverse((n) => { n.userData.clickMeta = meta; });
    clickTargets.push(obj);
  }

  const plotGroups = new Map(), machineGroups = new Map(), animalGroups = new Map(), decorGroups = new Map(), avatarGroups = new Map(), npcGroups = new Map();
  let tuktukGroup = null, boatGroup = null, windmillSails = null;
  let popAnims = [], sparkles = [];
  function triggerPop(obj) { popAnims.push({ obj, t: 0, base: obj.scale.x || 1 }); }
  function spawnSparkles(x, z, color = '#ffe066', count = 10) {
    const geo = new THREE.SphereGeometry(0.12, 6, 6), mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, 0.85, z);
      const a = Math.random() * Math.PI * 2, spd = 1.6 + Math.random() * 2.4;
      scene.add(m); sparkles.push({ m, vx: Math.cos(a) * spd, vy: 3.2 + Math.random() * 2.2, vz: Math.sin(a) * spd, life: 0.78 });
    }
  }

  // Make sure no leftover harsh white glare on village buildings or wooden planks
  loadGlb('khmer_barn').then(m => { if (!m) return; const b = m.clone(); b.position.set(-10.2, 0, -5.8); b.scale.setScalar(1.22); addContactShadow(b, 2.4); makeClickable(b, { type: 'barn' }); scene.add(b); triggerPop(b); });
  loadGlb('market_stall').then(m => { if (!m) return; const b = m.clone(); b.position.set(5.5, 0, 5.6); b.scale.setScalar(1.18); addContactShadow(b, 1.8); makeClickable(b, { type: 'market' }); scene.add(b); triggerPop(b); });
  loadGlb('quest_board').then(m => { if (!m) return; const b = m.clone(); b.position.set(-1.5, 0, 5.2); b.scale.setScalar(1.05); addContactShadow(b, 1.2); makeClickable(b, { type: 'quest' }); scene.add(b); triggerPop(b); });
  loadGlb('delivery_tuktuk').then(m => { if (!m) return; tuktukGroup = m.clone(); tuktukGroup.position.set(-3.2, 0, 7.2); tuktukGroup.rotation.y = Math.PI / 2; tuktukGroup.scale.setScalar(1.05); addContactShadow(tuktukGroup, 1.5); makeClickable(tuktukGroup, { type: 'order' }); scene.add(tuktukGroup); triggerPop(tuktukGroup); });

  // 35 Lush Hay Day flowering bushes — ALL safely on dry land (moved off river!)
  const bushSpots = [
    [-13.5,-6.5],[-12.8,-8.8],[-7.8,-10.2],[-4.2,-9.6],[0.5,-9.5],[3.4,-6.8],[3.8,-4.2],
    [11.2,-2.6],[11.5,1.8],[11.4,4.2],[15.6,-3.8],[15.8,-7.2],[20.5,-6.8],[24.5,-6.8],
    [29.8,-2.8],[29.5,5.2],[24.2,5.0],[19.5,4.8],[16.8,5.2],[-14.2,1.2],[-15.2,-2.2],
    [-16.2,4.8],[-11.5,5.4],[-9.5,5.2],[-4.2,5.2],[1.8,5.2],[3.6,5.2],[-16.8,0.8],
    [-24.2,-2.8],[-23.5,3.5],[-18.0,-5.5],[8.5,-10.5],[2.5,-10.8],[17.2,8.7],[25.5,8.7],
    // Forward Valley hedges & blossoming shrubs!
    [-18,-32],[-26,-36],[-28,-44],[-16,-48],[-10,-46],[-4,-48],[10,-46],[18,-48],
    [24,-44],[26,-32],[38,-38],[42,-44],[40,-60],[26,-62],[12,-64],[-4,-64],
    [-18,-62],[-30,-60],[6,-70],[22,-70],[-12,-70],[34,-68]
  ];
  loadGlb('bush_cozy').then(m => {
    if (!m) return;
    for (let i = 0; i < bushSpots.length; i++) {
      const [bx, bz] = bushSpots[i];
      const b = m.clone();
      // Deepen foliage greens & pop blossom colors so bushes look juicy like Hay Day!
      b.traverse(n => {
        if (n.isMesh && n.material && n.material.color) {
          n.material = n.material.clone();
          const c = n.material.color;
          if (c.g > c.r * 1.15 && c.g > c.b * 1.1) {
            c.set(i % 2 === 0 ? '#2fa326' : '#43b82a');
          } else {
            c.set(['#ff5f96', '#ffd83b', '#ff8c42'][i % 3]);
          }
          n.material.roughness = 0.72;
        }
      });
      const sc = 0.88 + (i % 3) * 0.22;
      b.position.set(bx, 0, bz); b.rotation.y = i * 1.1; b.scale.setScalar(sc);
      addContactShadow(b, 0.82);
      scene.add(b);
    }
  });

  // Scatter cheerful colorful flower tufts across the meadow & around village homes!
  const tuftCols = ['#ff5fa2', '#ffe03b', '#ff8847', '#ffffff', '#b88aff'];
  const stemM = new THREE.MeshStandardMaterial({ color: '#2b9124', roughness: 0.8 });
  for (let i = 0; i < 28; i++) {
    const fx = -16 + Math.random() * 46, fz = -9.5 + Math.random() * 14.5;
    if (fx > -8.6 && fx < 1.2 && fz > -2.5 && fz < 4.5) continue; // keep crop plots clean
    if (fx > 3.8 && fx < 10.9 && fz > -4.2 && fz < 4.2) continue; // keep pasture clean
    const fg = new THREE.Group(); fg.position.set(fx, 0, fz);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1, off = 0.22;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.28, 5), stemM);
      st.position.set(Math.cos(a) * off, 0.14, Math.sin(a) * off); fg.add(st);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), new THREE.MeshStandardMaterial({ color: tuftCols[(i + k) % tuftCols.length], roughness: 0.6 }));
      bl.position.set(Math.cos(a) * off, 0.30, Math.sin(a) * off); fg.add(bl);
    }
    scene.add(fg);
  }

  // 25 Village Stilt Houses across 6 Connected Districts (expanding deeply forward to z = -66!)
  loadGlb('village_house_cozy').then(m => {
    if (!m) return;
    const homes = [
      // East Kampong Village (6)
      [17.5, -5.2, 0.08], [26.8, -5.0, -0.18], [28.5, 2.0, -1.4],
      [22.4, -7.8, 0.02], [17.8, 3.6, 2.8], [26.2, 3.8, 3.0],
      // North-East Hamlet (4)
      [37.2, -17.5, 0.12], [45.8, -17.2, -0.22], [46.5, -10.5, -1.45], [37.5, -10.8, 1.55],
      // West Orchard Hamlet (2)
      [-31.0, -6.5, 0.35], [-37.5, -2.5, 1.1],
      // NEW North-West Bamboo Hamlet (3)
      [-28.5, -47.0, 0.25], [-20.0, -56.0, -0.15], [-30.0, -55.0, 0.55],
      // NEW Grand North Market Town (4)
      [-4.0, -62.5, 0.05], [4.5, -63.5, 0.0], [11.5, -62.0, -0.2], [-6.5, -51.5, 1.4],
      // NEW Highland Kampong (6)
      [27.5, -59.0, 0.12], [34.5, -61.5, 0.0], [41.5, -58.5, -0.25],
      [42.0, -49.5, -1.4], [26.5, -48.5, 1.5], [36.0, -35.5, 0.1]
    ];
    homes.forEach(([x, z, ry]) => {
      const h = m.clone(); h.position.set(x, 0, z); h.rotation.y = ry; h.scale.setScalar(1.18);
      addContactShadow(h, 2.2);
      scene.add(h);
    });
  });
  loadGlb('village_well_cozy').then(m => {
    if (!m) return;
    [[22.5, -0.8], [42.0, -14.0], [-34.0, -4.0], [4.0, -56.0], [34.0, -54.0], [-24.0, -50.0]].forEach(([wx, wz]) => {
      const w = m.clone(); w.position.set(wx, 0, wz); w.scale.setScalar(1.18); addContactShadow(w, 1.2); scene.add(w);
    });
  });

  // Upper Forward Landmarks: North Market Stalls, Upper Barn & Scenic Windmill!
  loadGlb('market_stall').then(m => {
    if (!m) return;
    [[-1.0, -52.5, 0.0], [8.5, -52.5, 0.0]].forEach(([mx, mz, ry]) => {
      const st = m.clone(); st.position.set(mx, 0, mz); st.rotation.y = ry; st.scale.setScalar(1.12);
      addContactShadow(st, 1.7); makeClickable(st, { type: 'market' }); scene.add(st);
    });
  });
  loadGlb('rice_mill').then(m => {
    if (!m) return; const wm = m.clone(); wm.position.set(17.5, 0, -46.0); wm.scale.setScalar(1.15); addContactShadow(wm, 1.6); scene.add(wm);
  });
  loadGlb('khmer_barn').then(m => {
    if (!m) return; const kb = m.clone(); kb.position.set(-13.5, 0, -47.0); kb.scale.setScalar(1.05); addContactShadow(kb, 2.1); makeClickable(kb, { type: 'barn' }); scene.add(kb);
  });

  // Clickable River Fishing Pier & Floating Sampan Boat!
  loadGlb('wooden_bridge_cozy').then(m => {
    if (!m) return; const br = m.clone(); br.position.set(-6.5, 0.05, 11.4); br.scale.setScalar(1.25); makeClickable(br, { type: 'fish' }); scene.add(br);
  });
  loadGlb('boat_sampan_cozy').then(m => {
    if (!m) return; boatGroup = m.clone(); boatGroup.position.set(2.5, 0.05, 15.6); boatGroup.rotation.y = Math.PI / 2; boatGroup.scale.setScalar(1.25); scene.add(boatGroup);
  });

  // Lotus blooms floating on West Orchard Pond!
  let cropMeshTemplates = {};
  loadGlb('crop_lotus').then(m => {
    cropMeshTemplates.lotus = m;
    if (!m) return;
    [[-18.2, 0.05, -0.8], [-21.5, 0.05, 1.4], [-19.4, 0.05, 2.2], [-22.1, 0.05, -1.2], [-20.0, 0.05, 0.5]].forEach(([x,y,z]) => {
      const l = m.clone(); l.position.set(x,y,z); l.scale.setScalar(1.4 + Math.random()*0.5); l.rotation.y = Math.random()*6.28; scene.add(l);
    });
  });
  loadGlb('crop_rice_bundle').then(m => { cropMeshTemplates.rice = m; });

  // Lush expanded palm grove framing ALL districts straight forward to z = -78!
  loadGlb('sugar_palm_cozy').then(m => {
    if (!m) return;
    const spots = [
      [-16.5,-9.5],[-22,-7.5],[-26,-3],[-27,4],[-24,8.6],[-18,8.6],
      [-28,-12],[-19,-17],[-6,-24],[8,-24],[20,-20],[32,-12],[34,-2],[35,6],[33,8.2],[14,-11],
      [-39,-10],[-43,-2],[-42,5],[-34,4],[-30,-18],[-18,-26],[4,-27],[28,-25],
      [35,-24],[49,-23],[54,-14],[52,-4],[46,-1],[42,7.5],[38,-28],[-48,-18],
      // Forward North Valley Palm Groves!
      [-36,-38],[-34,-48],[-38,-60],[-26,-66],[-16,-60],[-14,-35],
      [-8,-70],[0,-74],[10,-72],[18,-68],[24,-66],[32,-70],
      [44,-68],[50,-58],[50,-42],[44,-34],[22,-42],[18,-56]
    ];
    for (const [x, z] of spots) {
      const p = m.clone();
      p.traverse(n => {
        if (n.isMesh && n.material && n.material.color) {
          n.material = n.material.clone();
          const c = n.material.color;
          if (c.g > c.r * 1.15 && c.g > c.b * 1.15) c.set('#38a828');
        }
      });
      p.position.set(x, 0, z); p.rotation.y = Math.random() * 6.28; p.scale.setScalar(1.0 + Math.random() * 0.45);
      addContactShadow(p, 1.1);
      scene.add(p);
    }
  });

  // Spawn 4 Smart Wandering Village NPCs!
  loadGlb('farmer_cozy').then(m => {
    if (!m) return;
    for (const n of NPCS) {
      const g = new THREE.Group(); g.position.set(n.homeX, 0, n.homeZ);
      const cl = m.clone(); cl.scale.setScalar(1.0);
      cl.traverse((ch) => {
        if (ch.isMesh && ch.material && ch.material.name === 'ShirtTeal') {
          ch.material = ch.material.clone(); ch.material.color.set(n.color);
        }
      });
      g.add(cl); makeClickable(g, { type: 'npc', id: n.id }); scene.add(g);
      npcGroups.set(n.id, { group: g, def: n, tx: n.homeX, tz: n.homeZ, wait: Math.random() * 3 });
    }
  });

  function makeCropVisual(cropId) {
    const g = new THREE.Group();
    if (cropId === 'coconut' && cropMeshTemplates.lotus) {
      const c = cropMeshTemplates.lotus.clone();
      c.traverse(n => { if (n.isMesh && n.material) { n.material = n.material.clone(); n.material.color.set('#d9b675'); } });
      g.add(c);
    } else if (cropMeshTemplates.rice) {
      const r = cropMeshTemplates.rice.clone();
      const tintMap = {
        sticky_rice: '#f8cb32',
        sugar_palm:  '#8f6232',
        mango:       '#ffaa2b',
        coconut:     '#b5d46a',
        chili:       '#e53935',
        lemongrass:  '#58b84a'
      };
      const col = new THREE.Color(tintMap[cropId] || '#f8cb32');
      r.traverse(n => { if (n.isMesh && n.material && n.material.name === 'WheatGold') { n.material = n.material.clone(); n.material.color.copy(col); } });
      g.add(r);
    }
    return g;
  }

  function syncSceneFromFarm() {
    if (!farm) return;
    for (const p of farm.plots) {
      if (!plotGroups.has(p.id)) {
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
        const soil = new THREE.Mesh(
          new THREE.BoxGeometry(1.28, 0.14, 1.28),
          new THREE.MeshStandardMaterial({ map: tilledTex, color: '#ffffff', roughness: 0.90 })
        );
        soil.position.y = 0.06; soil.receiveShadow = true; soil.castShadow = true; g.add(soil);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 1.38), new THREE.MeshStandardMaterial({ color: '#c48d4a', roughness: 0.88 }));
        rim.position.y = 0.02; rim.receiveShadow = true; g.add(rim);
        makeClickable(g, { type: 'plot', id: p.id }); scene.add(g);
        plotGroups.set(p.id, { group: g, soil, cropNode: null, cropId: null }); triggerPop(g);
      }
      const entry = plotGroups.get(p.id);
      if (p.crop && entry.cropId !== p.crop) {
        if (entry.cropNode) entry.group.remove(entry.cropNode);
        entry.cropNode = makeCropVisual(p.crop); entry.cropNode.position.y = 0.12;
        entry.group.add(entry.cropNode); entry.cropId = p.crop; triggerPop(entry.cropNode);
      } else if (!p.crop && entry.cropNode) {
        entry.group.remove(entry.cropNode); entry.cropNode = null; entry.cropId = null;
      }
      if (!entry.halo) {
        const halo = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 24), new THREE.MeshBasicMaterial({ color: '#ffe04d', transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
        halo.rotation.x = -Math.PI / 2; halo.position.y = 0.15; entry.group.add(halo); entry.halo = halo;
      }
      entry.soil.material.color.set(farm.weather === 'rainy' || p.crop ? '#c8a888' : '#ffffff');
    }

    for (const mc of farm.machines) {
      if (!machineGroups.has(mc.id)) {
        const g = new THREE.Group(); g.position.set(mc.x, 0, mc.z);
        makeClickable(g, { type: 'machine', id: mc.id }); scene.add(g);
        machineGroups.set(mc.id, { group: g });
        const modelMap = {
          rice_mill: 'rice_mill',
          sugar_boiler: 'bakery_oven',
          village_kitchen: 'village_house_cozy',
          bamboo_workshop: 'market_stall',
          tea_house: 'village_well_cozy',
          dairy_press: 'khmer_barn'
        };
        const scMap = { rice_mill: 1.04, sugar_boiler: 1.0, village_kitchen: 0.85, bamboo_workshop: 0.96, tea_house: 1.25, dairy_press: 0.72 };
        loadGlb(modelMap[mc.type] || 'bakery_oven').then(m => {
          if (!m) return; const cl = m.clone(); cl.scale.setScalar(scMap[mc.type] || 1.0); g.add(cl);
          addContactShadow(cl, 1.4);
          makeClickable(g, { type: 'machine', id: mc.id });
          if (mc.type === 'rice_mill') windmillSails = cl.getObjectByName('Sails');
          triggerPop(g);
        });
      }
    }

    for (const a of farm.animals) {
      if (!animalGroups.has(a.id)) {
        const g = new THREE.Group(); g.position.set(a.x, 0, a.z); g.rotation.y = Math.random() * 6.28; scene.add(g);
        animalGroups.set(a.id, { group: g, homeX: a.x, homeZ: a.z, tx: a.x, tz: a.z, wait: Math.random() * 2 });
        const glbName = a.type === 'water_buffalo' ? 'cow_cozy' : 'chicken_cozy';
        loadGlb(glbName).then(m => {
          if (!m) return; const cl = m.clone();
          if (a.type === 'water_buffalo') {
            cl.scale.setScalar(1.06);
            cl.traverse(n => { if (n.isMesh && n.material && n.material.color) { n.material = n.material.clone(); n.material.color.lerp(new THREE.Color('#4a4f59'), 0.65); } });
          } else if (a.type === 'duck') {
            cl.scale.setScalar(0.95);
            cl.traverse(n => { if (n.isMesh && n.material && n.material.color) { n.material = n.material.clone(); n.material.color.lerp(new THREE.Color('#f7f1d8'), 0.45); } });
          } else {
            cl.scale.setScalar(1.05);
          }
          g.add(cl);
          makeClickable(g, { type: 'animal', id: a.id }); triggerPop(g);
        });
      }
    }

    for (const d of farm.decor) {
      if (!decorGroups.has(d.id)) {
        const g = new THREE.Group(); g.position.set(d.x, 0, d.z); scene.add(g); decorGroups.set(d.id, g);
        if (d.type === 'hay') {
          const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.82, 12), hayMat);
          bale.rotation.z = Math.PI / 2; bale.position.y = 0.45; bale.castShadow = true; g.add(bale); triggerPop(g);
        } else {
          const dGlb = d.type === 'bush' ? 'bush_cozy' : 'sugar_palm_cozy';
          loadGlb(dGlb).then(m => { if (!m) return; const cl = m.clone(); cl.scale.setScalar(1.0 + Math.random()*0.3); g.add(cl); triggerPop(g); });
        }
      }
    }

    if (S) S.setWeather(farm.weather || 'sunny');
    updateHud();
    if (activeModal) renderModal();
  }

  function syncAvatars() {
    const alive = new Set(players.map(p => p.id));
    for (const [id, av] of avatarGroups) { if (!alive.has(id)) { scene.remove(av.group); avatarGroups.delete(id); } }
    for (const p of players) {
      if (!avatarGroups.has(p.id)) {
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
        avatarGroups.set(p.id, { group: g, tx: p.x, tz: p.z, yaw: p.yaw || 0, waveUntil: 0, phase: Math.random() * 6 });
        loadGlb('farmer_cozy').then(m => {
          if (!m) return; const cl = m.clone(); cl.scale.setScalar(0.96);
          cl.traverse(n => { if (n.isMesh && n.material && n.material.name === 'ShirtTeal') { n.material = n.material.clone(); n.material.color.set(p.color || '#1f9fa8'); } });
          g.add(cl); triggerPop(g);
        });
      }
      const av = avatarGroups.get(p.id);
      if (p.id !== myId) { av.tx = p.x; av.tz = p.z; av.yaw = p.yaw || 0; }
    }
  }

  // --- INPUT (Drag Pan, Wheel + Mobile Pinch Zoom, Tap/Click) ---
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(), keys = {};
  let dragging = false, moved = false, downX = 0, downY = 0, lastX = 0, lastY = 0;
  let touches = new Map(), lastPinch = 0;
  let localPos = { x: 0.5, z: 5.5 };

  canvas.addEventListener('pointerdown', (e) => {
    if (S) S.unlock();
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 1) { dragging = true; moved = false; downX = lastX = e.clientX; downY = lastY = e.clientY; }
    else if (touches.size === 2) { const arr = [...touches.values()]; lastPinch = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y); dragging = false; }
  });
  window.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const arr = [...touches.values()]; const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (lastPinch > 0) { camZoom = Math.max(14, Math.min(72, camZoom - (d - lastPinch) * 0.06)); updateCamera(); }
      lastPinch = d; return;
    }
    if (!dragging || titleActive || introActive) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) moved = true;
    if (moved) {
      camGoal = null;
      camTarget.x = Math.max(-56, Math.min(60, camTarget.x - dx * 0.042));
      camTarget.z = Math.max(-82, Math.min(24, camTarget.z - dy * 0.042));
      updateCamera();
    }
    lastX = e.clientX; lastY = e.clientY;
  });
  window.addEventListener('pointerup', (e) => {
    touches.delete(e.pointerId);
    if (dragging && !moved && e.target === canvas && !titleActive && !introActive) handleWorldClick(e.clientX, e.clientY);
    if (touches.size === 0) { dragging = false; lastPinch = 0; }
  });
  canvas.addEventListener('wheel', (e) => {
    if (titleActive || introActive) return;
    camZoom = Math.max(14, Math.min(72, camZoom + e.deltaY * 0.02)); updateCamera();
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (e.code === 'KeyH') { send({ type: 'wave' }); if (S) S.wave(); }
    if (e.code === 'Escape') closeModal();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  function getSpeedMult() { return farm && farm.weather === 'rainy' ? 1.35 : 1.0; }

  function handleWorldClick(cx, cy) {
    if (!farm) return;
    pointer.x = (cx / innerWidth) * 2 - 1;
    pointer.y = -(cy / innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(clickTargets, true);
    if (hits.length > 0) {
      const meta = hits[0].object.userData.clickMeta;
      if (!meta) return;
      if (meta.type === 'plot') {
        const p = farm.plots.find(pl => pl.id === meta.id); if (!p) return;
        localPos.x = p.x; localPos.z = p.z + 1.0;
        const av = avatarGroups.get(myId); if (av) { av.tx = localPos.x; av.tz = localPos.z; }
        if (!p.crop) { if (S) S.plant(); send({ type: 'plant', plotId: p.id, crop: selectedSeed }); }
        else if (((Date.now() - p.plantedAt) / 1000) * getSpeedMult() >= p.growSec) { if (S) S.harvest(); send({ type: 'harvest', plotId: p.id }); }
        else { if (S) S.click(); toast('Still growing! Watch the timer bubble.'); }
      } else if (meta.type === 'machine') {
        const mc = farm.machines.find(x => x.id === meta.id);
        if (mc && mc.ready && mc.ready.length > 0) {
          if (S) S.harvest();
          send({ type: 'machine_collect', machineId: mc.id });
        } else {
          activeMachineId = meta.id;
          if (S) S.open();
          openModal('machine');
        }
      } else if (meta.type === 'animal') {
        const an = farm.animals.find(x => x.id === meta.id);
        if (an && S) { if (an.type === 'water_buffalo') S.cow(); else S.chicken(); }
        send({ type: 'animal_interact', animalId: meta.id });
      } else if (meta.type === 'npc') { activeNpcId = meta.id; if (S) S.npcHello(); openModal('npc'); }
      else if (meta.type === 'market') openModal('market');
      else if (meta.type === 'quest') openModal('quests');
      else if (meta.type === 'order') openModal('orders');
      else if (meta.type === 'barn') openModal('barn');
      else if (meta.type === 'fish') { if (S) S.seed(); send({ type: 'fish' }); }
      return;
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, pt)) {
      const av = avatarGroups.get(myId);
      if (av) { av.tx = Math.max(-52, Math.min(56, pt.x)); av.tz = Math.max(-78, Math.min(13, pt.z)); }
    }
  }

  // --- WEBSOCKET SHARED SESSION ---
  function connect(code) {
    roomCode = (code || 'JOMKA').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'JOMKA';
    localStorage.setItem('jomka_room', roomCode);
    if (ws) ws.close();
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    ws = new WebSocket(`${proto}${location.host}/ws?room=${encodeURIComponent(roomCode)}`);
    ws.onopen = () => { if (playerName) send({ type: 'profile', name: playerName }); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.type === 'welcome') {
        myId = m.you.id; roomCode = m.room; farm = m.farm; players = m.players;
        crops = m.crops; goods = m.goods; recipes = m.recipes || {}; allItems = { ...crops, ...goods };
        if (!crops[selectedSeed]) selectedSeed = Object.keys(crops)[0] || 'sticky_rice';
        buildSeedBar(); syncSceneFromFarm(); syncAvatars();
      } else if (m.type === 'state') {
        farm = m.farm; players = m.players; syncSceneFromFarm(); syncAvatars();
        if (m.fx) {
          spawnSparkles(m.fx.x, m.fx.z, m.fx.kind === 'coin' ? '#ffca3a' : '#9ef564', 10);
          spawnFloat(m.fx.x, m.fx.z, m.fx.text);
          if (m.fx.kind === 'coin' && S) S.coin();
          if (m.fx.kind === 'build' && S) S.build();
          if (m.fx.kind === 'tuktuk' && S) S.tuktuk();
          if (m.fx.leveled) { if (S) S.levelUp(); toast(`🎉 LEVEL UP! Welcome to Level ${farm.level}!`); }
        }
      } else if (m.type === 'players') { players = m.players; syncAvatars(); updateHud(); }
      else if (m.type === 'pose') { const av = avatarGroups.get(m.player.id); if (av) { av.tx = m.player.x; av.tz = m.player.z; av.yaw = m.player.yaw; } }
      else if (m.type === 'wave') { const av = avatarGroups.get(m.id); if (av) av.waveUntil = Date.now() + 1800; if (S) S.wave(); toast(`👋 ${m.name} waved hello!`); }
      else if (m.type === 'chat') {
        farm.chat = m.chat; const last = m.chat[m.chat.length - 1];
        if (last && last.name) { const pl = players.find(x => x.name === last.name); if (pl) chatPopups.set(pl.id, { text: last.text, until: Date.now() + 4200 }); if (S) S.chat(); }
        if (activeModal === 'coop') renderModal();
      } else if (m.type === 'toast') { if (S) S.error(); toast(m.text); }
    };
    ws.onclose = () => setTimeout(() => connect(roomCode), 2500);
  }
  function send(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }

  // --- UI ---
  function buildSeedBar() {
    const bar = document.getElementById('seedBar');
    bar.innerHTML = Object.values(crops).map(c =>
      `<button class="seed-pill ${selectedSeed === c.id ? 'active' : ''}" data-seed="${c.id}"><span>${c.icon}</span><small>${c.seedCost}🪙</small></button>`
    ).join('');
    bar.querySelectorAll('.seed-pill').forEach(b => b.onclick = () => { selectedSeed = b.dataset.seed; if (S) S.seed(); buildSeedBar(); });
  }

  function updateHud() {
    if (!farm) return;
    document.getElementById('coinsText').textContent = farm.coins.toLocaleString();
    document.getElementById('gemsText').textContent = farm.gems;
    document.getElementById('levelText').textContent = `Lv.${farm.level}`;
    document.getElementById('xpFill').style.width = `${Math.min(100, (farm.xp / (farm.level * 120)) * 100)}%`;
    document.getElementById('onlineText').textContent = `${players.length} Online · ${roomCode}`;
    const wm = { sunny: ['☀️', 'Sunny'], cloudy: ['⛅', 'Cloudy'], sunset: ['🌅', 'Sunset'], rainy: ['🌧️', 'Rain +35%'] };
    const wi = wm[farm.weather || 'sunny'] || wm.sunny;
    document.getElementById('weatherIcon').textContent = wi[0];
    document.getElementById('weatherText').textContent = wi[1];

    const qReady = farm.quests.some(q => !q.done && q.have >= q.need);
    document.getElementById('questBadge').classList.toggle('hidden', !qReady);

    const ripeCnt = farm.plots.filter(p => p.crop && ((Date.now() - p.plantedAt) / 1000) * getSpeedMult() >= p.growSec).length;
    const hb = document.getElementById('btnHarvestAll');
    hb.classList.toggle('hidden', ripeCnt < 2);
    hb.textContent = `🌾 Harvest All (${ripeCnt})`;

    // Smart Next-Step Goal Chip
    const gc = document.getElementById('goalChip');
    const st = farm.stats || {};
    if (qReady) gc.innerHTML = '<b>🎁 Quest Ready!</b><br/><small>Tap 📜 Quests to claim reward</small>';
    else if (ripeCnt >= 1) gc.innerHTML = `<b>🌾 ${ripeCnt} Crop${ripeCnt>1?'s':''} Ready!</b><br/><small>Tap shimmering plots to harvest</small>`;
    else if ((st.talked || 0) < 1) gc.innerHTML = '<b>👋 Meet the Village!</b><br/><small>Tap Bopha, Sokha, Dara or Rith</small>';
    else if ((st.sold || 0) < 1) gc.innerHTML = '<b>🏪 Sell at Market</b><br/><small>List crops for friends or quick-sell</small>';
    else gc.innerHTML = '<b>🚚 Fulfill Tuk-Tuk Order</b><br/><small>Earn bonus Riel &amp; XP together!</small>';
    gc.onclick = () => { if (S) S.open(); openModal(qReady ? 'quests' : (st.sold || 0) < 1 ? 'market' : 'orders'); };
  }

  function openModal(id) { activeModal = id; if (S) S.open(); document.getElementById('modalWrap').classList.remove('hidden'); renderModal(); }
  function closeModal() { activeModal = null; if (S) S.close(); document.getElementById('modalWrap').classList.add('hidden'); }

  function npcMoodKey() {
    if (farm && farm.weather === 'rainy') return 'rain';
    if (farm && farm.weather === 'sunset') return 'evening';
    return 'morning';
  }

  function renderModal() {
    if (!farm || !activeModal) return;
    const title = document.getElementById('modalTitle'), tabs = document.getElementById('modalTabs'), body = document.getElementById('modalBody');
    tabs.innerHTML = '';

    if (activeModal === 'shop') {
      title.textContent = '🛒 Jomka Shop';
      tabs.innerHTML = ['seeds', 'farm', 'decor'].map(t => `<button class="tab-btn ${shopTab === t ? 'active' : ''}" data-t="${t}">${t === 'seeds' ? 'Seeds' : t === 'farm' ? 'Animals & Plots' : 'Decor'}</button>`).join('');
      tabs.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => { if (S) S.click(); shopTab = b.dataset.t; renderModal(); });
      if (shopTab === 'seeds') {
        body.innerHTML = `<div class="grid-cards">${Object.values(crops).map(c => `<div class="item-tile"><div class="big">${c.icon}</div><strong>${c.name}</strong><small>Grow ${c.growSec}s · Sells ${c.sell}🪙</small><button class="dock-btn btn-green" data-sel="${c.id}">Select (${c.seedCost}🪙)</button></div>`).join('')}</div>`;
        body.querySelectorAll('[data-sel]').forEach(b => b.onclick = () => { selectedSeed = b.dataset.sel; if (S) S.seed(); buildSeedBar(); closeModal(); toast(`Tap any empty plot to plant ${crops[selectedSeed].name}!`); });
      } else if (shopTab === 'farm') {
        const plotCost = 150 + Math.max(0, farm.plots.length - 24) * 75;
        body.innerHTML = `<div class="grid-cards">
          <div class="item-tile"><div class="big">🌱</div><strong>Extra Soil Plot</strong><small>${farm.plots.length}/48</small><button class="dock-btn btn-green" id="buyPlotBtn">${plotCost}🪙</button></div>
          <div class="item-tile"><div class="big">🐃</div><strong>Water Buffalo</strong><small>Milk · Feed: Sticky Rice</small><button class="dock-btn btn-green" data-buya="water_buffalo">220🪙</button></div>
          <div class="item-tile"><div class="big">🐔</div><strong>Native Chicken</strong><small>Eggs · Feed: Sticky Rice</small><button class="dock-btn btn-green" data-buya="native_chicken">120🪙</button></div>
          <div class="item-tile"><div class="big">🦆</div><strong>Farm Duck</strong><small>Duck Eggs · Feed: Lemongrass</small><button class="dock-btn btn-green" data-buya="duck">160🪙</button></div>
          <div class="item-tile"><div class="big">🎋</div><strong>Bamboo Bundle</strong><small>+2 Bamboo for Weaving</small><button class="dock-btn btn-amber" id="buyBambooBtn">20🪙</button></div>
        </div>`;
        body.querySelector('#buyPlotBtn').onclick = () => { if (S) S.build(); send({ type: 'buy_plot' }); };
        body.querySelector('#buyBambooBtn').onclick = () => { if (S) S.build(); send({ type: 'buy_material', item: 'bamboo', qty: 2 }); };
        body.querySelectorAll('[data-buya]').forEach(b => b.onclick = () => { if (S) S.build(); send({ type: 'buy_animal', animal: b.dataset.buya }); });
      } else {
        body.innerHTML = `<div class="grid-cards">
          <div class="item-tile"><div class="big">🌴</div><strong>Sugar Palm</strong><small>Cambodian Tree</small><button class="dock-btn btn-green" data-dec="palm">80🪙</button></div>
          <div class="item-tile"><div class="big">🌺</div><strong>Flower Bush</strong><small>Lush Hedge</small><button class="dock-btn btn-green" data-dec="bush">50🪙</button></div>
          <div class="item-tile"><div class="big">🌾</div><strong>Hay Bale</strong><small>Farm Prop</small><button class="dock-btn btn-green" data-dec="hay">40🪙</button></div>
        </div>`;
        body.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => { if (S) S.build(); send({ type: 'buy_decor', decorType: b.dataset.dec }); });
      }
    } else if (activeModal === 'quests') {
      title.textContent = `📜 Daily Quests — Day ${farm.day}`;
      body.innerHTML = farm.quests.map(q => {
        const ready = !q.done && q.have >= q.need;
        return `<div class="row-card"><div><strong>${q.done ? '✅ ' : ''}${q.title}</strong><small>${q.have}/${q.need} · +${q.rewardCoins}🪙 +${q.rewardXp}XP +${q.rewardGems}💎</small></div><button class="dock-btn ${q.done ? 'btn-wood' : ready ? 'btn-green' : 'btn-amber'}" ${!ready ? 'disabled' : ''} data-claim="${q.id}">${q.done ? 'Claimed' : ready ? 'Claim!' : 'In Progress'}</button></div>`;
      }).join('');
      body.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => { if (S) S.quest(); send({ type: 'claim_quest', questId: b.dataset.claim }); });
    } else if (activeModal === 'market') {
      title.textContent = '🏪 Roadside Market Stall (Shared!)';
      body.innerHTML = `<p style="font-size:12.5px;color:#7a522a">List surplus goods for real friends in room <b>${roomCode}</b>!</p><div class="grid-cards">${farm.market.map(s => {
        if (s.item) { const it = allItems[s.item]; return `<div class="item-tile"><div class="big">${it.icon}</div><strong>${s.qty}× ${it.name}</strong><small>${s.seller}</small><button class="dock-btn btn-amber" data-mbuy="${s.slot}">${s.seller === playerName ? 'Collect' : 'Buy'} ${s.price}🪙</button></div>`; }
        return `<div class="item-tile"><div class="big">➕</div><strong>Empty Slot</strong><small>Sell from Barn</small><select class="input-field" id="msel-${s.slot}" style="width:100%;padding:4px">${Object.values(allItems).filter(i => (farm.barn[i.id] || 0) > 0).map(i => `<option value="${i.id}">${i.icon} ${i.name} (${farm.barn[i.id]})</option>`).join('')}</select><button class="dock-btn btn-green" data-mlist="${s.slot}">List 1</button></div>`;
      }).join('')}</div>`;
      body.querySelectorAll('[data-mbuy]').forEach(b => b.onclick = () => send({ type: 'market_buy', slot: b.dataset.mbuy }));
      body.querySelectorAll('[data-mlist]').forEach(b => b.onclick = () => {
        const sel = document.getElementById(`msel-${b.dataset.mlist}`); if (!sel || !sel.value) return toast('Barn is empty!');
        const it = allItems[sel.value]; send({ type: 'market_list', slot: b.dataset.mlist, item: it.id, qty: 1, price: Math.round(it.sell * 1.15) });
      });
    } else if (activeModal === 'orders') {
      title.textContent = '🚚 Village Order Board';
      const list = Array.isArray(farm.orders) && farm.orders.length > 0 ? farm.orders : [farm.order];
      body.innerHTML = list.map(o => {
        const it = allItems[o.item] || { icon: '📦', name: o.item };
        const have = farm.barn[o.item] || 0;
        const ok = have >= o.qty;
        return `<div class="row-card"><div><strong>${o.customer}</strong><small>Wants: ${o.qty}× ${it.icon} ${it.name} (In storage: ${have})</small><small>Reward: +${o.rewardCoins}🪙 +${o.rewardXp}XP</small></div><button class="dock-btn ${ok ? 'btn-green' : 'btn-wood'}" data-ord="${o.id}" ${!ok ? 'disabled' : ''}>🚚 Deliver</button></div>`;
      }).join('');
      body.querySelectorAll('[data-ord]').forEach(b => b.onclick = () => { send({ type: 'fulfill_order', orderId: b.dataset.ord }); });
    } else if (activeModal === 'barn') {
      const cropIds = Object.keys(crops);
      const granUsed = cropIds.reduce((s, k) => s + (farm.barn[k] || 0), 0);
      const granCap = farm.granaryCapacity || 50;
      const barnIds = Object.keys(goods);
      const barnUsed = barnIds.reduce((s, k) => s + (farm.barn[k] || 0), 0);
      const barnCap = farm.barnCapacity || 50;
      title.textContent = '🏚️ Granary (Silo) & Stilt Barn';
      const renderTile = (it) => {
        const qty = farm.barn[it.id] || 0;
        return `<div class="item-tile"><div class="big">${it.icon}</div><strong>${it.name}</strong><small>Qty: ${qty} · ${it.sell}🪙</small><div style="display:flex;gap:4px"><button class="dock-btn btn-red" style="padding:5px 8px;font-size:11px" ${qty <= 0 ? 'disabled' : ''} data-qs="${it.id}" data-q="1">Sell 1</button><button class="dock-btn btn-amber" style="padding:5px 8px;font-size:11px" ${qty <= 0 ? 'disabled' : ''} data-qs="${it.id}" data-q="${qty}">All</button></div></div>`;
      };
      const st = farm.stats || {};
      body.innerHTML = `
        <div class="row-card"><div><strong>🌾 Granary (Silo) — Crops: ${granUsed}/${granCap}</strong><small>Holds Sticky Rice, Sugar Palm, Mango, Coconut, Chili &amp; Lemongrass</small></div><button class="dock-btn btn-green" id="upgGranaryBtn">+25 Cap (120🪙)</button></div>
        <div class="grid-cards">${Object.values(crops).map(renderTile).join('')}</div>
        <div class="row-card" style="margin-top:8px"><div><strong>🏚️ Stilt Barn — Goods &amp; Materials: ${barnUsed}/${barnCap}</strong><small>Holds Milk, Eggs, Fish, Bamboo &amp; Crafted Dishes</small></div><button class="dock-btn btn-green" id="upgBarnBtn">+25 Cap (140🪙)</button></div>
        <div class="grid-cards">${Object.values(goods).map(renderTile).join('')}</div>
        <div class="row-card" style="margin-top:8px"><div><strong>🏆 Farm Achievements &amp; Stats</strong><small>Harvested: ${st.harvested||0} · Fished: ${st.fished||0} · Sold: ${st.sold||0} · Orders: ${st.orders||0} · Spins: ${st.spins||0} · Villagers Met: ${st.talked||0}</small></div></div>`;
      document.getElementById('upgGranaryBtn').onclick = () => { if (S) S.build(); send({ type: 'upgrade_storage', storage: 'granary' }); };
      document.getElementById('upgBarnBtn').onclick = () => { if (S) S.build(); send({ type: 'upgrade_storage', storage: 'barn' }); };
      body.querySelectorAll('[data-qs]').forEach(b => b.onclick = () => send({ type: 'quick_sell', item: b.dataset.qs, qty: Number(b.dataset.q) }));
    } else if (activeModal === 'machine') {
      const mc = farm.machines.find(x => x.id === activeMachineId) || farm.machines[0];
      if (!mc) return;
      const slotCost = 100 + Math.max(0, (mc.unlockedSlots || 2) - 2) * 60;
      const mcRecipes = Object.values(recipes).filter(r => r.building === mc.type);
      title.textContent = `🏭 ${mc.name} (Queue ${(mc.queue || []).length}/${mc.unlockedSlots})`;
      const readyHtml = (mc.ready || []).length > 0
        ? `<div class="row-card"><div><strong>🎁 Finished Goods Ready (${mc.ready.length})</strong><small>${mc.ready.map(r => (allItems[r.item]?.icon || '📦') + ' ' + (allItems[r.item]?.name || r.item)).join(', ')}</small></div><button class="dock-btn btn-amber" id="mcCollectBtn">Collect Next</button></div>`
        : '';
      const qHtml = (mc.queue || []).length > 0
        ? `<div class="row-card"><div><strong>⏳ Crafting Queue (${mc.queue.length}/${mc.unlockedSlots})</strong><small>${mc.queue.map((q, i) => {
            const left = Math.max(1, Math.ceil((q.startAt + q.sec * 1000 - Date.now()) / 1000));
            return `${i === 0 ? `Now: ${allItems[q.output]?.icon || ''} ${left}s` : `Next: ${allItems[q.output]?.icon || ''}`}`;
          }).join(' · ')}</small></div>${mc.unlockedSlots < mc.maxSlots ? `<button class="dock-btn btn-blue" id="mcUnlockBtn">🔓 +1 Slot (${slotCost}🪙)</button>` : ''}</div>`
        : (mc.unlockedSlots < mc.maxSlots ? `<div class="row-card"><div><strong>Queue Slots: ${mc.unlockedSlots}/${mc.maxSlots}</strong><small>Unlock more slots to queue recipes sequentially</small></div><button class="dock-btn btn-blue" id="mcUnlockBtn">🔓 +1 Slot (${slotCost}🪙)</button></div>` : '');
      const recHtml = mcRecipes.map(r => {
        const out = allItems[r.output];
        const ingText = Object.entries(r.ingredients).map(([k, q]) => `${allItems[k]?.icon || ''}${farm.barn[k] || 0}/${q} ${allItems[k]?.name || k}`).join(', ');
        const hasAll = Object.entries(r.ingredients).every(([k, q]) => (farm.barn[k] || 0) >= q);
        const locked = farm.level < r.unlockLevel;
        return `<div class="row-card"><div><strong>${out?.icon || '📦'} ${r.name} (${r.sec}s)</strong><small>Needs: ${ingText}${locked ? ` · Unlocks Lv.${r.unlockLevel}` : ''}</small></div><button class="dock-btn ${!locked && hasAll && mc.queue.length < mc.unlockedSlots ? 'btn-green' : 'btn-wood'}" data-enq="${r.id}" ${locked || !hasAll || mc.queue.length >= mc.unlockedSlots ? 'disabled' : ''}>Queue</button></div>`;
      }).join('');
      body.innerHTML = readyHtml + qHtml + recHtml;
      const colBtn = document.getElementById('mcCollectBtn');
      if (colBtn) colBtn.onclick = () => { if (S) S.harvest(); send({ type: 'machine_collect', machineId: mc.id }); };
      const unlBtn = document.getElementById('mcUnlockBtn');
      if (unlBtn) unlBtn.onclick = () => { if (S) S.build(); send({ type: 'machine_unlock_slot', machineId: mc.id }); };
      body.querySelectorAll('[data-enq]').forEach(b => b.onclick = () => { if (S) S.machine(); send({ type: 'machine_enqueue', machineId: mc.id, recipeId: b.dataset.enq }); });
    } else if (activeModal === 'npc') {
      const n = NPCS.find(x => x.id === activeNpcId) || NPCS[0];
      const mood = npcMoodKey();
      const text = n.lines[mood] || n.lines.greet;
      const hearts = (farm.npcHearts && farm.npcHearts[n.id]) || 1;
      title.textContent = `${n.icon} ${n.name} — ${n.role} (${'♥'.repeat(Math.min(5, hearts))})`;
      body.innerHTML = `
        <div class="row-card" style="display:block">
          <div id="npcEnLine" style="font-size:15px;font-weight:600;color:#4c280a;line-height:1.45">${text}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="dock-btn btn-amber" id="npcTipBtn">💡 Smart Tip</button>
          <button class="dock-btn btn-red" id="npcGiftBtn">🎁 Gift (+♥)</button>
          <button class="dock-btn btn-blue" id="npcShortBtn">${n.shortcutLabel}</button>
        </div>`;
      document.getElementById('npcTipBtn').onclick = () => {
        if (S) S.click();
        document.getElementById('npcEnLine').textContent = n.lines.tip;
      };
      document.getElementById('npcGiftBtn').onclick = () => { if (S) S.npcHello(); send({ type: 'npc_gift', npcId: n.id }); };
      document.getElementById('npcShortBtn').onclick = () => openModal(n.shortcut);
    } else if (activeModal === 'settings') {
      title.textContent = '⚙️ Settings & Weather';
      body.innerHTML = `
        <div class="toggle-row"><strong>Master Volume (${Math.round(settings.volume * 100)}%)</strong><input id="sVol" type="range" min="0" max="1" step="0.05" value="${settings.volume}" /></div>
        <div class="toggle-row"><strong>Sound Effects</strong><input id="sSfx" type="checkbox" ${settings.sfx ? 'checked' : ''} /></div>
        <div class="toggle-row"><strong>Rain &amp; Birds Ambience</strong><input id="sAmb" type="checkbox" ${settings.ambience ? 'checked' : ''} /></div>
        <div class="toggle-row"><strong>Graphics Quality</strong><select class="input-field" id="sQual"><option value="high" ${settings.quality==='high'?'selected':''}>High (Shadows)</option><option value="balanced" ${settings.quality==='balanced'?'selected':''}>Balanced</option><option value="fast" ${settings.quality==='fast'?'selected':''}>Fast / Mobile</option></select></div>
        <div class="toggle-row"><strong>Weather (Room-Synced!)</strong><div style="display:flex;gap:5px;flex-wrap:wrap">${['sunny','cloudy','sunset','rainy'].map(w => `<button class="tab-btn ${farm.weather===w?'active':''}" data-w="${w}">${w}</button>`).join('')}</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="dock-btn btn-blue" id="sResetCam">Reset Camera</button><button class="dock-btn btn-green" id="sSaveClose">Done</button></div>`;
      document.getElementById('sVol').oninput = (e) => { settings.volume = Number(e.target.value); saveSettings(); };
      document.getElementById('sSfx').onchange = (e) => { settings.sfx = e.target.checked; saveSettings(); };
      document.getElementById('sAmb').onchange = (e) => { settings.ambience = e.target.checked; saveSettings(); if (S) S.setWeather(farm.weather); };
      document.getElementById('sQual').onchange = (e) => { settings.quality = e.target.value; saveSettings(); };
      body.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { send({ type: 'set_weather', weather: b.dataset.w }); if (S) S.click(); });
      document.getElementById('sResetCam').onclick = () => { camTarget.set(-0.8, 0, -0.4); camZoom = 38; updateCamera(); toast('Camera reset!'); };
      document.getElementById('sSaveClose').onclick = closeModal;
    } else if (activeModal === 'coop') {
      title.textContent = `👥 Shared Session · Room ${roomCode}`;
      const invite = `${location.origin}${location.pathname}?room=${roomCode}`;
      body.innerHTML = `
        <div class="row-card"><div style="display:flex;gap:8px;flex-wrap:wrap;width:100%">
          <input class="input-field" id="inpName" value="${playerName}" placeholder="Your Name" style="flex:1" />
          <input class="input-field" id="inpRoom" value="${roomCode}" placeholder="Room Code" style="width:130px" />
          <button class="dock-btn btn-blue" id="btnJoinRoom">Join</button>
          <button class="dock-btn btn-green" id="btnCopyInvite">Copy Invite</button>
        </div></div>
        <div style="font-size:12.5px;color:#194f8f;font-weight:700">Players farming together right now (${players.length}):</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${players.map(p => `<span class="pill pill-cream" style="font-size:12px">● ${p.name}${p.id === myId ? ' (You)' : ''}</span>`).join('')}</div>
        <div class="chat-box">${(farm.chat || []).map(c => c.sys ? `<div style="color:#6c7d8f"><i>${c.text}</i></div>` : `<div><b style="color:${c.color || '#194f8f'}">${c.name}:</b> ${c.text}</div>`).join('')}</div>
        <form id="chatForm" style="display:flex;gap:8px"><input class="input-field" id="chatInp" placeholder="Say hello to friends..." style="flex:1" /><button class="dock-btn btn-blue" type="submit">Send</button></form>`;
      document.getElementById('btnJoinRoom').onclick = () => {
        playerName = document.getElementById('inpName').value.trim() || playerName || 'Farmer'; localStorage.setItem('jomka_name', playerName);
        const nr = document.getElementById('inpRoom').value.trim(); if (nr.toUpperCase() !== roomCode) connect(nr); else send({ type: 'profile', name: playerName });
        toast(`Joined room ${roomCode}!`);
      };
      document.getElementById('btnCopyInvite').onclick = () => { navigator.clipboard?.writeText(invite).catch(() => {}); toast('Invite link copied for Telegram!'); };
      document.getElementById('chatForm').onsubmit = (e) => { e.preventDefault(); const inp = document.getElementById('chatInp'); if (inp.value.trim()) { send({ type: 'chat', text: inp.value.trim() }); inp.value = ''; } };
    }
  }

  // Intro & Title flow
  function finishIntro() {
    if (!introActive) return;
    introActive = false;
    document.getElementById('introOverlay').classList.add('fade');
    document.getElementById('titleOverlay').classList.remove('hidden');
    if (S) { S.unlock(); S.intro(); }
  }
  document.getElementById('introOverlay').onclick = finishIntro;
  setTimeout(finishIntro, 2600);

  const entryInp = document.getElementById('entryNameInput');
  const entryErr = document.getElementById('entryNameErr');
  if (entryInp && playerName) entryInp.value = playerName;

  function enterGame(openCoop = false) {
    const nm = (entryInp ? entryInp.value.trim() : '') || '';
    if (!nm) {
      if (entryErr) entryErr.classList.remove('hidden');
      if (entryInp) {
        entryInp.classList.remove('shake'); void entryInp.offsetWidth; entryInp.classList.add('shake');
        entryInp.focus();
      }
      if (S) S.error();
      return;
    }
    if (entryErr) entryErr.classList.add('hidden');
    playerName = nm.slice(0, 18);
    localStorage.setItem('jomka_name', playerName);
    send({ type: 'profile', name: playerName });
    titleActive = false;
    document.getElementById('titleOverlay').classList.add('fade');
    camTarget.set(-0.8, 0, -0.4); camZoom = 38; updateCamera();
    if (S) { S.unlock(); S.quest(); }
    if (openCoop) setTimeout(() => openModal('coop'), 250);
  }
  if (entryInp) entryInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') enterGame(false); });
  document.getElementById('btnEnterGame').onclick = () => enterGame(false);
  document.getElementById('btnTitleCoop').onclick = () => enterGame(true);

  // Buttons
  document.getElementById('btnShop').onclick = () => openModal('shop');
  document.getElementById('btnQuests').onclick = () => openModal('quests');
  document.getElementById('btnMarket').onclick = () => openModal('market');
  document.getElementById('btnOrders').onclick = () => openModal('orders');
  document.getElementById('btnCoop').onclick = () => openModal('coop');
  document.getElementById('btnCoopTop').onclick = () => openModal('coop');
  document.getElementById('btnBarn').onclick = () => openModal('barn');
  document.getElementById('btnFish').onclick = () => { camGoal = { x: -6.5, z: 10.6, zoom: 28 }; if (S) S.seed(); send({ type: 'fish' }); };
  document.getElementById('btnSpin').onclick = () => { if (S) S.quest(); send({ type: 'lucky_spin' }); };
  document.getElementById('btnSettingsTop').onclick = () => openModal('settings');
  const ZONES = {
    farm:     { x: -1.5, z: -1.2, zoom: 38 },
    fields:   { x: -3.0, z: -26.0, zoom: 44 },
    north:    { x:  4.0, z: -55.0, zoom: 42 },
    highland: { x: 34.0, z: -53.0, zoom: 40 },
    village:  { x: 22.5, z: -1.2, zoom: 34 },
    hamlet:   { x: 42.0, z: -14.0, zoom: 34 },
    orchard:  { x: -26.0, z: -42.0, zoom: 40 },
    pier:     { x: -6.5, z: 9.8, zoom: 28 }
  };
  document.querySelectorAll('.zone-btn').forEach(btn => {
    btn.onclick = () => {
      const z = ZONES[btn.dataset.zone];
      if (z) { camGoal = { ...z }; if (S) S.click(); }
    };
  });
  document.getElementById('btnHarvestAll').onclick = () => { if (S) S.harvest(); send({ type: 'harvest_all' }); };
  document.getElementById('btnWave').onclick = () => { send({ type: 'wave' }); if (S) S.wave(); const av = avatarGroups.get(myId); if (av) av.waveUntil = Date.now() + 1800; };
  document.getElementById('modalClose').onclick = closeModal;
  document.getElementById('modalWrap').onclick = (e) => { if (e.target.id === 'modalWrap') closeModal(); };
  window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  // --- ANIMATION LOOP ---
  const labelsEl = document.getElementById('worldLabels');
  let lastT = performance.now(), sendTimer = 0;

  function projectLabel(x, y, z, text, cls) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    if (v.z > 1) return;
    const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
    if (sx < -60 || sx > innerWidth + 60 || sy < -30 || sy > innerHeight + 30) return;
    const div = document.createElement('div');
    div.className = 'w-bubble ' + cls; div.style.left = sx + 'px'; div.style.top = sy + 'px'; div.textContent = text;
    labelsEl.appendChild(div);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const tSec = now / 1000;

    // Sweeping live camera flyover during title screen!
    if (titleActive && !introActive) {
      flyAngle += dt * 0.14;
      camTarget.set(Math.sin(flyAngle) * 7.5, 0, Math.cos(flyAngle) * 2.5);
      camZoom = 31 + Math.sin(flyAngle * 1.4) * 3;
      updateCamera();
    } else if (!introActive) {
      const spd = 18 * dt;
      if (keys['KeyW'] || keys['ArrowUp']) { camGoal = null; camTarget.z = Math.max(-82, camTarget.z - spd); }
      if (keys['KeyS'] || keys['ArrowDown']) { camGoal = null; camTarget.z = Math.min(24, camTarget.z + spd); }
      if (keys['KeyA'] || keys['ArrowLeft']) { camGoal = null; camTarget.x = Math.max(-56, camTarget.x - spd); }
      if (keys['KeyD'] || keys['ArrowRight']) { camGoal = null; camTarget.x = Math.min(60, camTarget.x + spd); }
      if (camGoal) {
        camTarget.x += (camGoal.x - camTarget.x) * Math.min(1, dt * 4.5);
        camTarget.z += (camGoal.z - camTarget.z) * Math.min(1, dt * 4.5);
        camZoom += (camGoal.zoom - camZoom) * Math.min(1, dt * 4.5);
        if (Math.hypot(camGoal.x - camTarget.x, camGoal.z - camTarget.z) < 0.15) camGoal = null;
      }
      updateCamera();
    }

    // Dynamic bright Hay Day weather atmosphere blending (ALWAYS vibrant, never muddy!)
    const w = (farm && farm.weather) || 'sunny';
    const skyTargets = {
      sunny:  ['#5cbdff', '#b8e0be', '#ffefc0', 1.18, 0.48],
      cloudy: ['#82c3eb', '#bedec8', '#fff0d4', 1.02, 0.56],
      sunset: ['#f29852', '#dfa876', '#ffbc6b', 1.08, 0.44],
      rainy:  ['#6193b2', '#8db3ad', '#d2e4eb', 0.84, 0.52]
    };
    const st = skyTargets[w] || skyTargets.sunny;
    scene.background.lerp(new THREE.Color(st[0]), dt * 1.2);
    scene.fog.color.lerp(new THREE.Color(st[1]), dt * 1.2);
    sun.color.lerp(new THREE.Color(st[2]), dt * 1.2);
    sun.intensity += (st[3] - sun.intensity) * dt * 1.2;
    hemi.intensity += (st[4] - hemi.intensity) * dt * 1.2;

    rainPts.visible = w === 'rainy';
    if (rainPts.visible) {
      const a = rainPts.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) { a[i+1] -= 22 * dt; if (a[i+1] < 0) a[i+1] = 24; }
      rainPts.geometry.attributes.position.needsUpdate = true;
    }
    const isDusk = w === 'sunset' || w === 'rainy';
    fireflyPts.material.opacity = isDusk ? 0.78 : 0.0;
    fireflyPts.rotation.y += dt * 0.06;
    lanternLights.forEach(pl => pl.intensity += ((isDusk ? 2.2 : 0.1) - pl.intensity) * dt * 2.0);

    // Drifting clouds, circling birds, boat bob, bakery smoke & windmill!
    clouds.forEach(c => { c.position.x += dt * 0.9; if (c.position.x > 65) c.position.x = -65; });
    birds.forEach(b => { b.a += b.spd * dt; b.m.position.set(Math.cos(b.a) * b.r, b.h + Math.sin(tSec * 2 + b.a) * 0.4, Math.sin(b.a) * b.r * 0.7); b.m.rotation.y = -b.a; b.m.rotation.z = Math.sin(tSec * 7 + b.a) * 0.25; });
    if (boatGroup) { boatGroup.position.y = 0.05 + Math.sin(tSec * 1.5) * 0.06; boatGroup.position.x = 2.5 + Math.sin(tSec * 0.25) * 4.5; }
    smokePuffs.forEach(sp => { sp.p = (sp.p + dt * 0.28) % 1; sp.m.position.set(-1.85 + Math.sin(tSec + sp.p * 6) * 0.22, 2.1 + sp.p * 3.2, -6.55); sp.m.scale.setScalar(0.5 + sp.p * 1.15); sp.m.material.opacity = (1 - sp.p) * 0.45; });
    if (windmillSails) windmillSails.rotation.y += dt * (w === 'rainy' ? 2.6 : 1.65);

    // Animate custom GLSL water shader, butterflies, water ripples, golden pollen!
    waterUniforms.uTime.value = tSec;
    butterflies.forEach(bf => {
      bf.a += bf.spd * dt;
      bf.g.position.set(bf.cx + Math.cos(bf.a) * bf.r, 1.2 + Math.sin(tSec * 4 + bf.a) * 0.25, bf.cz + Math.sin(bf.a) * bf.r * 0.7);
      bf.g.rotation.y = -bf.a;
      const flp = Math.sin(tSec * 18 + bf.a) * 0.9;
      bf.wl.rotation.y = flp; bf.wr.rotation.y = -flp;
    });
    rippleRings.forEach((rg, idx) => {
      rg.p = (rg.p + dt * 0.45) % 1;
      rg.m.scale.setScalar(0.8 + rg.p * 3.4);
      rg.m.material.opacity = (1 - rg.p) * 0.5;
      if (idx >= 2 && boatGroup) rg.m.position.set(boatGroup.position.x, 0.08, boatGroup.position.z);
    });
    pollenPts.rotation.y += dt * 0.02;

    if (farm) {
      const mult = getSpeedMult();
      for (const p of farm.plots) {
        const entry = plotGroups.get(p.id);
        if (entry && entry.cropNode && p.crop) {
          const pct = Math.min(1, ((Date.now() - p.plantedAt) / 1000 * mult) / p.growSec);
          const s = 0.28 + pct * 0.78;
          entry.cropNode.scale.set(s, s * (1 + Math.sin(tSec * 2.8 + p.x) * (pct >= 1 ? 0.08 : 0.02)), s);
          entry.cropNode.rotation.z = Math.sin(tSec * 2.2 + p.x * 1.7) * 0.06;
          if (entry.halo) entry.halo.material.opacity = pct >= 1 ? 0.45 + Math.sin(tSec * 5 + p.x) * 0.3 : 0;
        } else if (entry && entry.halo) {
          entry.halo.material.opacity = 0;
        }
      }
      if (tuktukGroup) {
        const leaving = farm.tuktukLeavingUntil > Date.now();
        tuktukGroup.position.x += ((leaving ? 36 : -3.2) - tuktukGroup.position.x) * dt * (leaving ? 1.8 : 2.6);
        tuktukGroup.position.y = leaving ? Math.abs(Math.sin(tSec * 22)) * 0.08 : Math.sin(tSec * 3) * 0.015;
      }
    }

    // Wandering animals & smart village NPCs
    for (const [, a] of animalGroups) {
      if (a.wait > 0) { a.wait -= dt; if (a.wait <= 0) { a.tx = a.homeX + (Math.random()-0.5)*2.4; a.tz = a.homeZ + (Math.random()-0.5)*2.4; } }
      else {
        const dx = a.tx - a.group.position.x, dz = a.tz - a.group.position.z, d = Math.hypot(dx, dz);
        if (d < 0.15) a.wait = 2 + Math.random()*3;
        else { a.group.position.x += (dx/d)*dt*0.9; a.group.position.z += (dz/d)*dt*0.9; a.group.position.y = Math.abs(Math.sin(tSec*7 + a.homeX))*0.06; a.group.rotation.y = Math.atan2(dx, dz); }
      }
    }
    for (const [, np] of npcGroups) {
      if (np.wait > 0) {
        np.wait -= dt;
        if (np.wait <= 0) {
          if (np.def.patrol && np.def.patrol.length > 0) {
            const wp = np.def.patrol[Math.floor(Math.random() * np.def.patrol.length)];
            np.tx = wp[0] + (Math.random() - 0.5) * 1.4;
            np.tz = wp[1] + (Math.random() - 0.5) * 1.4;
          } else {
            np.tx = np.def.homeX + (Math.random()-0.5)*3.5;
            np.tz = np.def.homeZ + (Math.random()-0.5)*2.8;
          }
        }
      } else {
        const dx = np.tx - np.group.position.x, dz = np.tz - np.group.position.z, d = Math.hypot(dx, dz);
        if (d < 0.2) np.wait = 2.5 + Math.random()*3.5;
        else { np.group.position.x += (dx/d)*dt*1.15; np.group.position.z += (dz/d)*dt*1.15; np.group.position.y = Math.abs(Math.sin(tSec*9 + np.def.homeX))*0.08; np.group.rotation.y = Math.atan2(dx, dz); }
      }
    }

    // Animated Farmer avatars
    for (const [, av] of avatarGroups) {
      const dx = av.tx - av.group.position.x, dz = av.tz - av.group.position.z, d = Math.hypot(dx, dz);
      if (d > 0.08) { av.group.position.x += (dx/d)*Math.min(d, dt*4.6); av.group.position.z += (dz/d)*Math.min(d, dt*4.6); av.group.rotation.y = Math.atan2(dx, dz); av.group.position.y = Math.abs(Math.sin(tSec*12 + av.phase))*0.14; }
      else av.group.position.y = Math.sin(tSec*2.5 + av.phase)*0.025;
      av.group.rotation.z = av.waveUntil > Date.now() ? Math.sin(tSec * 18) * 0.18 : av.group.rotation.z * 0.85;
    }

    sendTimer += dt;
    if (sendTimer > 0.14 && myId) {
      sendTimer = 0; const av = avatarGroups.get(myId);
      if (av) send({ type: 'move', x: Number(av.group.position.x.toFixed(2)), z: Number(av.group.position.z.toFixed(2)), yaw: Number(av.group.rotation.y.toFixed(2)) });
    }

    popAnims = popAnims.filter(pa => {
      pa.t += dt * 3.8; const b = pa.base || 1;
      const s = pa.t >= 1 ? 1 : 0.65 + Math.sin(pa.t * Math.PI * 0.9) * 0.45;
      if (pa.obj) pa.obj.scale.set(b * s, b * (pa.t < 1 ? 0.8 + Math.sin(pa.t * Math.PI) * 0.35 : 1), b * s);
      if (pa.t >= 1 && pa.obj) pa.obj.scale.setScalar(b);
      return pa.t < 1;
    });
    sparkles = sparkles.filter(sp => {
      sp.life -= dt; sp.vy -= 9.8 * dt;
      sp.m.position.x += sp.vx * dt; sp.m.position.y += sp.vy * dt; sp.m.position.z += sp.vz * dt;
      sp.m.scale.setScalar(Math.max(0.01, sp.life)); if (sp.life <= 0) scene.remove(sp.m); return sp.life > 0;
    });

    // World Bubbles (hidden during intro!)
    labelsEl.innerHTML = '';
    if (farm && !introActive && !titleActive) {
      const mult = getSpeedMult();
      for (const p of farm.plots) {
        if (!p.crop) continue;
        const left = Math.ceil((p.growSec - ((Date.now() - p.plantedAt) / 1000 * mult)) / mult);
        if (left <= 0) projectLabel(p.x, 1.05, p.z, crops[p.crop].icon, 'ready');
        else if (left < 14) projectLabel(p.x, 0.95, p.z, `${crops[p.crop].icon} ${left}s`, '');
      }
      for (const mc of farm.machines) {
        const readyCnt = (mc.ready || []).length;
        const q = mc.queue || [];
        if (readyCnt > 0) {
          const it = allItems[mc.ready[0].item];
          projectLabel(mc.x, 3.6, mc.z, `${it ? it.icon : '📦'} Collect (${readyCnt})`, 'ready');
        } else if (q.length > 0) {
          const left = Math.max(1, Math.ceil((q[0].startAt + q[0].sec * 1000 - Date.now()) / 1000));
          projectLabel(mc.x, 3.4, mc.z, `⏳ ${left}s (${q.length}/${mc.unlockedSlots})`, '');
        } else {
          projectLabel(mc.x, 3.3, mc.z, mc.name, 'zone-tag');
        }
      }
      for (const a of farm.animals) {
        const av = animalGroups.get(a.id); if (!av) continue;
        if (!a.fed) {
          const feedIcon = a.type === 'duck' ? '🌿' : '🌾';
          projectLabel(av.group.position.x, 1.45, av.group.position.z, `Feed ${feedIcon}`, '');
        } else if (Date.now() >= a.readyAt) {
          const prodIcon = a.type === 'water_buffalo' ? '🥛' : '🥚';
          projectLabel(av.group.position.x, 1.45, av.group.position.z, prodIcon, 'ready');
        }
      }
      projectLabel(-1.5, 2.55, 5.2, '📜 Quests', '');
      projectLabel(5.5, 2.65, 5.6, '🏪 Market', '');
      projectLabel(22.5, 2.4, -0.8, 'Kampong Village', 'zone-tag');
      projectLabel(42.0, 2.4, -14.0, 'North-East Hamlet', 'zone-tag');
      projectLabel(-34.0, 2.4, -4.0, 'West Orchard Hamlet', 'zone-tag');
      projectLabel(4.0, 2.6, -56.0, 'North Market Town', 'zone-tag');
      projectLabel(34.0, 2.6, -54.0, 'Highland Kampong', 'zone-tag');
      projectLabel(-24.0, 2.6, -50.0, 'Bamboo Hillside Hamlet', 'zone-tag');
      projectLabel(-20.0, 2.0, 0.5, 'Lotus Pond', 'zone-tag');
      projectLabel(-6.5, 2.2, 12.2, '🎣 Fishing Pier', '');
      projectLabel(-3.5, 2.2, -16.0, 'Golden Rice Valley', 'zone-tag');
      if (tuktukGroup && farm.tuktukLeavingUntil <= Date.now()) projectLabel(tuktukGroup.position.x, 2.25, tuktukGroup.position.z, '🚚 Order', '');
      for (const [, np] of npcGroups) {
        projectLabel(np.group.position.x, 2.2, np.group.position.z, `${np.def.icon} ${np.def.name}`, 'npc-tag');
      }
      for (const p of players) {
        const av = avatarGroups.get(p.id); if (!av) continue;
        const pop = chatPopups.get(p.id);
        if (pop && pop.until > Date.now()) projectLabel(av.group.position.x, 2.35, av.group.position.z, pop.text, 'chat-pop');
        else projectLabel(av.group.position.x, 2.15, av.group.position.z, p.name, 'name-tag');
      }
    }

    renderer.render(scene, camera);
  }

  connect(roomCode);
  requestAnimationFrame(animate);
})();
