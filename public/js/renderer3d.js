window.FS = window.FS || {};

FS.Renderer = (function () {
  const C = FS.CONFIG;
  const W = FS.World;
  const HALF_W = C.MAP_W / 2;
  const HALF_H = C.MAP_H / 2;

  let scene, camera, renderer, overlayCanvas, octx;
  let sunLight, hemiLight, sunOrb, moonOrb, starPoints, villageLights = [];
  let skyDome, skyUniforms, waterUniforms, grassInstanced, grassDummyData = [];
  let tileMats = null;
  let groundGroup, waterMesh, riverMesh, fountainDrops = [], rowboatGroup, duckGroup;
  let farmerGroup, farmerParts, fishingLine, bobberMesh;
  let cursorGroup, previewAuraGroup, lensGroup;
  let weatherPoints, seasonPoints, fireflyPoints, smokePuffs = [];
  let tileMeshes = [];
  let cropMeshes = new Map(), structMeshes = new Map(), propMeshes = new Map();
  let animalMeshes = new Map(), npcMeshes = new Map(), droneMeshes = new Map();
  let remotePlayerMeshes = new Map(); // id -> { root, rig, label, color }
  let glbFarmerRig = null, glbFarmerRoot = null, glbFarmerLoaded = false;
  let glbStaticSwapped = new Set();
  let staticHouseSlots = [];
  let beeMeshes = [], splashRings = [];
  let particles = [], floats = [];
  let textures = {};
  let lightningFlash = 0;

  let raycaster = new THREE.Raycaster();
  let groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let _vTarget = new THREE.Vector3(), _vCam = new THREE.Vector3(), _vTip = new THREE.Vector3(), _vHit = new THREE.Vector3(), _vProj = new THREE.Vector3(), _ndc = new THREE.Vector2();
  const isMobileGPU = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (window.innerWidth <= 900);
  let matCache = new Map();
  let renderSettings = { quality: 'balanced', showFloats: true, thirdDist: 6.8 };
  let hoverTile = null;
  let animTime = 0;

  function shortestAngleDiff(a, b) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    return d < -Math.PI ? d + Math.PI * 2 : d;
  }

  // Third-person / Orbit / Free Camera State
  let cam = {
    yaw: Math.PI, // looking slightly north-ish from behind farmer initially
    pitch: 0.42,
    dist: 7.4,
    orbitDist: 16.5,
    orbitPitch: 0.85,
    target: new THREE.Vector3(-7, 0.5, -2),
    freeOffset: new THREE.Vector3(0, 0, 0)
  };

  function gx(x) { return (x + 0.5) - HALF_W; }
  function gz(y) { return (y + 0.5) - HALF_H; }

  function makeCanvasTex(drawFn, size = 128) {
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const cx = cv.getContext('2d');
    drawFn(cx, size);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function createTextures() {
    // Rich seamless organic textures (NO flat toy checkerboard!)
    textures.soilDry = makeCanvasTex((cx, s) => {
      cx.fillStyle = '#6f4e32'; cx.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++) {
        const y = i * (s / 8);
        const g = cx.createLinearGradient(0, y, 0, y + s / 8);
        g.addColorStop(0, '#4f351e'); g.addColorStop(0.45, '#7e593a'); g.addColorStop(1, '#4c321c');
        cx.fillStyle = g; cx.fillRect(0, y, s, s / 8);
      }
      for (let i = 0; i < 900; i++) {
        const a = Math.random();
        cx.fillStyle = a > 0.5 ? `rgba(38,22,10,${0.12 + Math.random()*0.18})` : `rgba(176,142,102,${0.08 + Math.random()*0.12})`;
        const r = 1 + Math.random() * 3.5;
        cx.fillRect(Math.random() * s, Math.random() * s, r, r * 0.7);
      }
    }, 256);

    textures.soilWet = makeCanvasTex((cx, s) => {
      cx.fillStyle = '#3a2515'; cx.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++) {
        const y = i * (s / 8);
        const g = cx.createLinearGradient(0, y, 0, y + s / 8);
        g.addColorStop(0, '#27170b'); g.addColorStop(0.45, '#472e19'); g.addColorStop(1, '#241509');
        cx.fillStyle = g; cx.fillRect(0, y, s, s / 8);
      }
      for (let i = 0; i < 420; i++) {
        cx.fillStyle = i % 3 === 0 ? 'rgba(130,175,205,0.10)' : 'rgba(18,10,4,0.22)';
        cx.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 5, 2);
      }
    }, 256);

    textures.path = makeCanvasTex((cx, s) => {
      // Natural warm compacted Cambodian red-earth / laterite dirt trail
      cx.fillStyle = '#a47d58'; cx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1200; i++) {
        cx.fillStyle = i % 2 === 0 ? 'rgba(72,48,28,0.16)' : 'rgba(218,186,145,0.14)';
        const sz = 1.5 + Math.random() * 4.5;
        cx.fillRect(Math.random() * s, Math.random() * s, sz, sz * 0.8);
      }
      for (let i = 0; i < 28; i++) {
        cx.fillStyle = 'rgba(135,112,92,0.45)';
        cx.beginPath(); cx.ellipse(Math.random() * s, Math.random() * s, 3 + Math.random() * 6, 2 + Math.random() * 4, Math.random() * Math.PI, 0, Math.PI * 2); cx.fill();
      }
    }, 256);

    textures.plaza = makeCanvasTex((cx, s) => {
      // Weathered natural sandstone / laterite village flagstones
      cx.fillStyle = '#80705e'; cx.fillRect(0, 0, s, s);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const ox = (r % 2) * 28;
        const px = (c * 64 + ox) % s, py = r * 64;
        const shade = 148 + ((r * 17 + c * 31) % 24) - 12;
        cx.fillStyle = `rgb(${shade},${shade - 10},${shade - 22})`;
        cx.fillRect(px + 2, py + 2, 60, 60);
      }
      for (let i = 0; i < 700; i++) {
        cx.fillStyle = i % 2 === 0 ? 'rgba(40,34,24,0.14)' : 'rgba(235,222,200,0.09)';
        cx.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 3, 2);
      }
    }, 256);

    // Rich warm golden-olive grass (inspired by Farming Simulator 25's sunlit meadow!)
    textures.grassGrain = makeCanvasTex((cx, s) => {
      cx.fillStyle = '#5f6934'; cx.fillRect(0, 0, s, s);
      for (let i = 0; i < 200; i++) {
        const x = Math.random() * s, y = Math.random() * s, rad = 16 + Math.random() * 38;
        const grad = cx.createRadialGradient(x, y, 2, x, y, rad);
        const r = Math.random();
        grad.addColorStop(0, r > 0.55 ? 'rgba(138,118,54,0.22)' : (r > 0.25 ? 'rgba(72,88,36,0.22)' : 'rgba(116,132,58,0.18)'));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        cx.fillStyle = grad; cx.beginPath(); cx.arc(x, y, rad, 0, Math.PI * 2); cx.fill();
      }
      for (let i = 0; i < 2200; i++) {
        cx.fillStyle = i % 3 === 0 ? 'rgba(170,148,72,0.22)' : (i % 2 === 0 ? 'rgba(42,48,20,0.26)' : 'rgba(104,116,48,0.20)');
        const x = Math.random() * s, y = Math.random() * s;
        cx.fillRect(x, y, 1.5, 3 + Math.random() * 5);
      }
    }, 256);
    textures.grassGrain.repeat.set(1, 1);

    // Load REAL photographed Poly Haven PBR textures (diffuse + normal maps!)
    const tLoader = new THREE.TextureLoader();
    const loadPbr = (url, rx = 1, ry = 1, isColor = true) => {
      const tex = tLoader.load(url);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = 4;
      if (isColor && tex.encoding !== undefined) tex.encoding = THREE.sRGBEncoding;
      return tex;
    };
    textures.pbrGrassDiff = loadPbr('assets/textures/grass_diff.jpg', 1, 1, true);
    textures.pbrGrassNor  = loadPbr('assets/textures/grass_nor.jpg',  1, 1, false);
    textures.pbrMudDiff   = loadPbr('assets/textures/mud_diff.jpg',   1, 1, true);
    textures.pbrMudNor    = loadPbr('assets/textures/mud_nor.jpg',    1, 1, false);
    textures.pbrSoilDiff  = loadPbr('assets/textures/soil_diff.jpg',  1, 1, true);
    textures.pbrSoilNor   = loadPbr('assets/textures/soil_nor.jpg',   1, 1, false);

    // DEDICATED non-shared PBR terrain materials (REAL Poly Haven normal-mapped ground!)
    tileMats = {
      grassA:   new THREE.MeshStandardMaterial({ map: textures.pbrGrassDiff, normalMap: textures.pbrGrassNor, normalScale: new THREE.Vector2(0.85, 0.85), color: '#a2ad72', roughness: 0.94, metalness: 0.0 }),
      grassB:   new THREE.MeshStandardMaterial({ map: textures.pbrGrassDiff, normalMap: textures.pbrGrassNor, normalScale: new THREE.Vector2(0.85, 0.85), color: '#919c61', roughness: 0.95, metalness: 0.0 }),
      grassC:   new THREE.MeshStandardMaterial({ map: textures.pbrGrassDiff, normalMap: textures.pbrGrassNor, normalScale: new THREE.Vector2(0.85, 0.85), color: '#adb378', roughness: 0.93, metalness: 0.0 }),
      path:     new THREE.MeshStandardMaterial({ map: textures.pbrMudDiff,   normalMap: textures.pbrMudNor,   normalScale: new THREE.Vector2(1.0, 1.0),   color: '#c29c76', roughness: 0.95, metalness: 0.0 }),
      plaza:    new THREE.MeshStandardMaterial({ map: textures.plaza,        color: '#c2b399', roughness: 0.86, metalness: 0.0 }),
      soilDry:  new THREE.MeshStandardMaterial({ map: textures.pbrSoilDiff,  normalMap: textures.pbrSoilNor,  normalScale: new THREE.Vector2(1.1, 1.1),   color: '#c7a988', roughness: 0.94, metalness: 0.0 }),
      soilWet:  new THREE.MeshStandardMaterial({ map: textures.pbrSoilDiff,  normalMap: textures.pbrSoilNor,  normalScale: new THREE.Vector2(1.15, 1.15), color: '#6b4e38', roughness: 0.56, metalness: 0.06 }),
      mulch:    new THREE.MeshStandardMaterial({ map: textures.pbrSoilDiff,  normalMap: textures.pbrSoilNor,  normalScale: new THREE.Vector2(0.95, 0.95), color: '#9e7c52', roughness: 0.86, metalness: 0.0 }),
      dock:     new THREE.MeshStandardMaterial({ color: '#6b472b',           roughness: 0.84, metalness: 0.0 }),
      waterBed: new THREE.MeshStandardMaterial({ color: '#242c22',           roughness: 0.98, metalness: 0.0 })
    };

    // Soft circular glow sprite texture so pollen, petals & fireflies are NEVER flat white squares!
    textures.softDot = makeCanvasTex((cx, s) => {
      const g = cx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
      g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.35, 'rgba(255,252,235,0.75)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      cx.fillStyle = g;
      cx.fillRect(0, 0, s, s);
    }, 64);
  }

  function mat(color, opts = {}) {
    const key = color + '|' + (opts.roughness ?? 0.78) + '|' + (opts.metalness ?? 0.04) + '|' + (opts.emissive || '') + '|' + (opts.emissiveIntensity || 0) + '|' + (opts.transparent || false) + '|' + (opts.opacity ?? 1);
    if (!opts.unique && matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.78, metalness: 0.04 }, opts));
    if (!opts.unique) matCache.set(key, m);
    return m;
  }
  function box(w, h, d, color, x = 0, y = 0, z = 0, opts = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
    m.position.set(x, y, z); m.castShadow = opts.castShadow !== false; m.receiveShadow = opts.receiveShadow !== false;
    return m;
  }
  function cyl(rt, rb, h, seg, color, x = 0, y = 0, z = 0, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
    m.position.set(x, y, z); m.castShadow = opts.castShadow !== false; m.receiveShadow = opts.receiveShadow !== false;
    return m;
  }
  function sph(r, seg, color, x = 0, y = 0, z = 0, opts = {}) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), mat(color, opts));
    m.position.set(x, y, z); m.castShadow = opts.castShadow !== false; m.receiveShadow = opts.receiveShadow !== false;
    return m;
  }

  function makeHouse(opts) {
    const g = new THREE.Group();
    const w = opts.w || 2.5, h = opts.h || 1.35, d = opts.d || 1.75;
    g.add(box(w + 0.25, 0.2, d + 0.25, '#8c8070', 0, 0.1, 0));
    g.add(box(w, h, d, opts.wall || '#f2e4c8', 0, 0.1 + h / 2, 0));
    [[-w/2, -d/2],[w/2, -d/2],[-w/2, d/2],[w/2, d/2]].forEach(([bx, bz]) => {
      g.add(box(0.14, h + 0.06, 0.14, '#6b4524', bx, 0.1 + h / 2, bz));
    });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.86, opts.roofH || 1.2, 4), mat(opts.roof || '#bf5136', { roughness: 0.72 }));
    roof.position.set(0, 0.1 + h + (opts.roofH || 1.2) / 2 - 0.05, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / 2.2, 1, d / 2.1);
    roof.castShadow = true;
    g.add(roof);
    if (opts.chimney) g.add(box(0.32, 1.1, 0.32, '#8d8075', w * 0.3, h + 0.8, -d * 0.2));
    // Door
    g.add(box(0.46, 0.82, 0.08, '#7a4826', 0, 0.56, d / 2 + 0.03));
    g.add(sph(0.04, 6, '#f2be42', 0.14, 0.56, d / 2 + 0.09));
    // Glowing Windows
    const wm = mat('#82cbe8', { emissive: '#ffcf6b', emissiveIntensity: 0.15 });
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.08), wm);
    w1.position.set(-w * 0.3, 0.85, d / 2 + 0.03);
    const w2 = w1.clone(); w2.position.x = w * 0.3;
    g.add(w1, w2);
    g.userData.winMat = wm;
    if (opts.flowerBox) {
      g.add(box(0.5, 0.14, 0.18, '#6e4526', -w * 0.3, 0.62, d / 2 + 0.1));
      g.add(sph(0.08, 6, '#f472b6', -w * 0.3 - 0.12, 0.72, d / 2 + 0.12));
      g.add(sph(0.08, 6, '#a78bfa', -w * 0.3 + 0.1, 0.72, d / 2 + 0.12));
    }
    if (opts.porch) {
      g.add(box(w * 0.88, 0.12, 0.6, '#9b6b3e', 0, 0.06, d / 2 + 0.3));
      const lp = new THREE.PointLight('#ffbe66', 0.8, 6.5);
      lp.position.set(0, 1.2, d / 2 + 0.55);
      g.add(lp);
      g.add(sph(0.08, 8, '#ffe07d', 0, 1.15, d / 2 + 0.38, { emissive: '#ffbe44', emissiveIntensity: 1.4 }));
      villageLights.push(lp);
    }
    return g;
  }

  function makeStreetLamp(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(cyl(0.08, 0.12, 0.16, 8, '#334155', 0, 0.08, 0));
    g.add(cyl(0.045, 0.06, 1.85, 8, '#2b3640', 0, 1.0, 0));
    const bulb = sph(0.14, 8, '#ffe899', 0, 2.0, 0, { emissive: '#ffba42', emissiveIntensity: 1.1, castShadow: false });
    g.add(bulb);
    const pl = new THREE.PointLight('#ffc46b', 0.4, 7.5);
    pl.position.set(0, 2.0, 0);
    g.add(pl);
    villageLights.push(pl);
    scene.add(g);
  }

  function makeFenceRun(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = ang;
    const posts = Math.max(2, Math.round(len / 1.4));
    for (let i = 0; i <= posts; i++) {
      const p = -len / 2 + (i / posts) * len;
      g.add(box(0.09, 0.56, 0.09, '#7a5433', 0, 0.28, p));
    }
    g.add(box(0.05, 0.08, len, '#966b43', 0, 0.42, 0));
    g.add(box(0.05, 0.08, len, '#966b43', 0, 0.22, 0));
    scene.add(g);
  }

  function buildStaticEnvironment() {
    // 1. Atmospheric Gradient Sky Dome with drifting clouds (real depth & warm horizon!)
    skyUniforms = {
      uTopColor: { value: new THREE.Color('#2d6da8') },
      uHorizonColor: { value: new THREE.Color('#d8e6df') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() },
      uSunColor: { value: new THREE.Color('#ffe7b0') },
      uTime: { value: 0 },
      uCloudAlpha: { value: 0.55 }
    };
    skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(96, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          uniform vec3 uTopColor, uHorizonColor, uSunDir, uSunColor;
          uniform float uTime, uCloudAlpha;
          varying vec3 vWorldPos;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
          float noise(vec2 p){
            vec2 i = floor(p), f = fract(p);
            f = f*f*(3.0-2.0*f);
            return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
          }
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.62));
            float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
            col += uSunColor * (pow(sunDot, 22.0) * 0.42 + pow(sunDot, 160.0) * 0.95);
            if (dir.y > 0.03) {
              vec2 cuv = dir.xz / (dir.y + 0.18) * 1.8 + vec2(uTime * 0.012, uTime * 0.005);
              float c = noise(cuv) * 0.6 + noise(cuv * 2.4 + 3.1) * 0.4;
              float mask = smoothstep(0.50, 0.78, c) * smoothstep(0.03, 0.25, dir.y);
              col = mix(col, mix(vec3(0.98, 0.96, 0.92), uSunColor, 0.22), mask * uCloudAlpha);
            }
            gl_FragColor = vec4(col, 1.0);
          }`
      })
    );
    scene.add(skyDome);

    // 2. Vast Rolling Lush Meadow Plane using REAL Poly Haven PBR grass + normal map!
    const outerLoader = new THREE.TextureLoader();
    const outerDiff = outerLoader.load('assets/textures/grass_diff.jpg');
    const outerNor = outerLoader.load('assets/textures/grass_nor.jpg');
    outerDiff.wrapS = outerDiff.wrapT = THREE.RepeatWrapping;
    outerNor.wrapS = outerNor.wrapT = THREE.RepeatWrapping;
    outerDiff.repeat.set(22, 22);
    outerNor.repeat.set(22, 22);
    if (outerDiff.encoding !== undefined) outerDiff.encoding = THREE.sRGBEncoding;
    textures.outerGrass = outerDiff;
    const outerGround = new THREE.Mesh(
      new THREE.CircleGeometry(96, 64),
      new THREE.MeshStandardMaterial({ map: outerDiff, normalMap: outerNor, normalScale: new THREE.Vector2(0.75, 0.75), color: '#8f9b60', roughness: 0.96, metalness: 0.0 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.set(0, -0.26, 0);
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    // Sculpted rolling distant misty hills
    const ridgeGeo = new THREE.CylinderGeometry(58, 66, 15, 96, 4, true);
    const rPos = ridgeGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const y = rPos.getY(i);
      if (y > 0) {
        const a = Math.atan2(rPos.getZ(i), rPos.getX(i));
        const hMod = Math.sin(a * 5.0) * 3.5 + Math.sin(a * 11.0 + 1.2) * 2.1 + Math.cos(a * 19.0) * 1.1;
        rPos.setY(i, y * 0.52 + hMod);
      }
    }
    ridgeGeo.computeVertexNormals();
    const ridgeMesh = new THREE.Mesh(
      ridgeGeo,
      new THREE.MeshStandardMaterial({ color: '#8f845e', roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide })
    );
    ridgeMesh.position.y = -0.5;
    scene.add(ridgeMesh);

    // 3. Instanced Warm Golden-Olive Meadow Grass (strictly on DRY LAND — NO river spikes!)
    const gBlade = new THREE.ConeGeometry(0.036, 0.42, 3);
    gBlade.translate(0, 0.21, 0);
    const gMat = new THREE.MeshStandardMaterial({ color: '#84783e', roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide });
    const gCount = isMobileGPU ? 1100 : 2800;
    grassInstanced = new THREE.InstancedMesh(gBlade, gMat, gCount);
    const dm = new THREE.Object3D();
    for (let i = 0; i < gCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 14 + Math.random() * 24;
      const px = Math.cos(ang) * rad * 1.25;
      const pz = Math.sin(ang) * rad * 0.90;
      const inRiver = pz > gz(27.0);
      const inPond = px > gx(18.2) && px < gx(22.2) && pz > gz(16.2) && pz < gz(20.0);
      const inLotus = px > gx(32.2) && px < gx(39.0) && pz > gz(18.2) && pz < gz(24.0);
      const skip = inRiver || inPond || inLotus;
      const sy = skip ? 0.001 : (0.55 + Math.random() * 1.15);
      dm.position.set(px, skip ? -6 : -0.22, pz);
      dm.rotation.set((Math.random() - 0.5) * 0.32, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.32);
      dm.scale.set(0.85 + Math.random() * 0.5, sy, 0.85);
      dm.updateMatrix();
      grassInstanced.setMatrixAt(i, dm.matrix);
      grassDummyData.push({ px, pz, skip, sy, phase: Math.random() * 6.28, ry: dm.rotation.y });
    }
    grassInstanced.instanceMatrix.needsUpdate = true;
    grassInstanced.receiveShadow = true;
    scene.add(grassInstanced);

    // Sky Sun, Crescent Moon & Twinkling Night Stars
    sunOrb = sph(1.8, 16, '#fff3bf', 18, 22, -24, { emissive: '#ffcf5c', emissiveIntensity: 1.4, castShadow: false });
    moonOrb = sph(1.2, 16, '#dce8ff', -18, 18, -24, { emissive: '#9bbbff', emissiveIntensity: 1.0, castShadow: false });
    scene.add(sunOrb, moonOrb);

    const sCount = 320, sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      sPos[i*3]   = Math.sin(phi) * Math.cos(theta) * 58;
      sPos[i*3+1] = Math.cos(phi) * 38 + 6;
      sPos[i*3+2] = Math.sin(phi) * Math.sin(theta) * 58;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    starPoints = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#fff8dc', size: 0.3, transparent: true, opacity: 0 }));
    scene.add(starPoints);

    // 4. Golden-Hour Reflective Mekong River Shader (matches FS25 warm riverbank shimmer!)
    waterUniforms = {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#7a7d52') },
      uDeepColor: { value: new THREE.Color('#2c3a32') },
      uSunColor: { value: new THREE.Color('#ffe0a3') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() }
    };
    const waterShaderMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 1.4 + uTime * 1.6) * 0.03 + cos(p.y * 1.8 - uTime * 1.2) * 0.025;
          p.z += wave;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallowColor, uDeepColor, uSunColor, uSunDir;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float r1 = sin(vWorldPos.x * 3.8 + uTime * 2.1 + cos(vWorldPos.z * 2.6 - uTime * 1.4));
          float r2 = cos(vWorldPos.z * 4.4 - uTime * 1.8 + sin(vWorldPos.x * 3.1));
          vec3 norm = normalize(vec3(r1 * 0.08, 1.0, r2 * 0.08));
          float fresnel = pow(1.0 - max(dot(norm, viewDir), 0.0), 3.0);
          vec3 col = mix(uDeepColor, uShallowColor, 0.35 + fresnel * 0.65);
          vec3 halfV = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(norm, halfV), 0.0), 64.0);
          col += uSunColor * spec * 0.9;
          float edgeFoam = smoothstep(0.06, 0.0, vUv.y) * 0.22;
          col = mix(col, vec3(0.86, 0.90, 0.88), edgeFoam);
          gl_FragColor = vec4(col, 0.88);
        }`
    });

    riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(58, 9.2, 48, 12), waterShaderMat);
    riverMesh.rotation.x = -Math.PI / 2;
    riverMesh.position.set(0, -0.06, gz(31.8));
    scene.add(riverMesh);

    waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.2, 12, 12), waterShaderMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(gx(20), -0.06, gz(18));
    scene.add(waterMesh);

    // Sacred Lotus Sanctuary Pond (East Village)
    const lotusPond = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 5.2, 14, 14), waterShaderMat);
    lotusPond.rotation.x = -Math.PI / 2;
    lotusPond.position.set(gx(35.5), -0.06, gz(21));
    scene.add(lotusPond);

    // Bobbing Wooden Rowboat next to South Fishing Pier
    rowboatGroup = new THREE.Group();
    rowboatGroup.add(box(0.85, 0.26, 1.85, '#7a4d2c', 0, 0.08, 0));
    rowboatGroup.add(box(0.68, 0.12, 1.55, '#59361e', 0, 0.18, 0));
    rowboatGroup.add(box(0.75, 0.06, 0.22, '#9e6b43', 0, 0.25, 0));
    rowboatGroup.position.set(gx(27.5), -0.05, gz(30.2));
    rowboatGroup.rotation.y = 0.22;
    scene.add(rowboatGroup);

    // Cattail reeds along shoreline
    for (let x = 5; x <= 26; x += 3) {
      if (x >= 14 && x <= 17) continue;
      scene.add(cyl(0.025, 0.03, 0.95, 5, '#4b7a3c', gx(x) + 0.2, 0.28, gz(18.9)));
      scene.add(cyl(0.05, 0.05, 0.2, 6, '#5c3419', gx(x) + 0.2, 0.68, gz(18.9)));
    }

    // Fish splash rings along river
    for (let i = 0; i < 4; i++) {
      const rg = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.28, 18),
        new THREE.MeshBasicMaterial({ color: '#e0f7ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide })
      );
      rg.rotation.x = -Math.PI / 2;
      rg.position.set(gx(9 + i * 4.5), -0.04, gz(20.8 + (i % 2) * 0.9));
      rg.userData.p = i * 1.3;
      splashRings.push(rg);
      scene.add(rg);
    }

    // Homestead Duck in Pond
    duckGroup = new THREE.Group();
    const db = sph(0.15, 8, '#fff8e0', 0, 0.06, 0); db.scale.set(1.2, 0.72, 0.9);
    duckGroup.add(db, sph(0.095, 8, '#2d7a4f', 0.15, 0.17, 0), box(0.11, 0.04, 0.07, '#f5a623', 0.25, 0.15, 0));
    duckGroup.position.set(gx(13.5), -0.05, gz(13));
    scene.add(duckGroup);

    // --- BUILDINGS (repositioned across expanded 48x36 Cambodian valley!) ---
    const cottage = makeHouse({ w: 2.55, h: 1.35, d: 1.75, wall: '#f2e4c8', roof: '#bf5136', chimney: true, porch: true, flowerBox: true });
    cottage.position.set(gx(6), 0, gz(5.5));
    scene.add(cottage);
    scene.userData.houses = [cottage];
    staticHouseSlots.push({ key: 'cottage', mesh: cottage, model: 'khmer_stilt_house', x: gx(6), z: gz(5.5), scale: 1.08, rotY: 0 });

    const mkt = new THREE.Group();
    mkt.position.set(gx(35), 0, gz(8.0));
    mkt.add(box(2.8, 0.16, 1.8, '#7c5534', 0, 0.08, 0));
    scene.add(mkt);
    staticHouseSlots.push({ key: 'market', mesh: mkt, model: 'village_market', x: gx(35), z: gz(8.0), scale: 1.12, rotY: 0 });

    const miraH = makeHouse({ w: 2.3, h: 1.25, d: 1.65, wall: '#f8edf0', roof: '#8f599e', flowerBox: true, porch: true });
    miraH.position.set(gx(29), 0, gz(7.5)); scene.add(miraH); scene.userData.houses.push(miraH);
    staticHouseSlots.push({ key: 'mira', mesh: miraH, model: 'khmer_stilt_house', x: gx(29), z: gz(7.5), scale: 0.96, rotY: 0 });

    const innH = makeHouse({ w: 2.6, h: 1.85, d: 1.8, wall: '#e8dcc2', roof: '#3d6352', chimney: true, porch: true });
    innH.position.set(gx(41), 0, gz(8.5)); scene.add(innH); scene.userData.houses.push(innH);
    staticHouseSlots.push({ key: 'inn', mesh: innH, model: 'khmer_stilt_house', x: gx(41), z: gz(8.5), scale: 1.05, rotY: -Math.PI / 2 });

    const tessaH = makeHouse({ w: 2.4, h: 1.3, d: 1.65, wall: '#efe6d5', roof: '#b56e35', flowerBox: true, porch: true });
    tessaH.position.set(gx(41), 0, gz(15.5)); scene.add(tessaH); scene.userData.houses.push(tessaH);
    staticHouseSlots.push({ key: 'tessa', mesh: tessaH, model: 'khmer_stilt_house', x: gx(41), z: gz(15.5), scale: 0.98, rotY: -Math.PI / 2 });

    const fn = new THREE.Group();
    fn.position.set(gx(35), 0, gz(13));
    scene.add(fn);
    staticHouseSlots.push({ key: 'well', mesh: fn, model: 'village_well', x: gx(35), z: gz(13), scale: 1.1, rotY: 0 });
    staticHouseSlots.push({ key: 'spirit', mesh: null, model: 'spirit_house', x: gx(32.5), z: gz(12.6), scale: 1.02, rotY: 0.35 });
    staticHouseSlots.push({ key: 'spirit_farm', mesh: null, model: 'spirit_house', x: gx(8.5), z: gz(6.2), scale: 0.94, rotY: 0.0 });
    staticHouseSlots.push({ key: 'temple_gate', mesh: null, model: 'khmer_temple_gate', x: gx(26.2), z: gz(13.0), scale: 1.08, rotY: Math.PI / 2 });
    staticHouseSlots.push({ key: 'bridge', mesh: null, model: 'wooden_bridge', x: gx(16.5), z: gz(29.0), scale: 1.12, rotY: 0 });
    staticHouseSlots.push({ key: 'lotus1', mesh: null, model: 'lotus_flower', x: gx(34.5), z: gz(20.5), scale: 1.5, rotY: 0.4 });
    staticHouseSlots.push({ key: 'lotus2', mesh: null, model: 'lotus_flower', x: gx(36.2), z: gz(21.4), scale: 1.35, rotY: 1.8 });
    staticHouseSlots.push({ key: 'lotus3', mesh: null, model: 'lotus_flower', x: gx(35.0), z: gz(22.1), scale: 1.6, rotY: 2.7 });
    staticHouseSlots.push({ key: 'boat', mesh: rowboatGroup, model: 'boat_sampan', x: gx(27.5), z: gz(30.2), scale: 1.15, rotY: 0.22, isBoat: true });

    // Warm Village & Pier Brass Streetlamps across 48x36 Kampong Village
    [[31.4,10.6],[38.6,10.6],[31.4,16.4],[38.6,16.4],[25.2,13.0],[23.5,27.0],[26.0,27.0],[23.5,31.2],[26.0,31.2],[15.5,27.0],[18.0,27.0]].forEach(([x,y]) => {
      makeStreetLamp(gx(x), gz(y));
    });

    // Pasture Wooden Fences
    makeFenceRun(gx(8.5), gz(15.2), gx(18.2), gz(15.2));
    makeFenceRun(gx(8.5), gz(15.2), gx(8.5), gz(23.2));
    makeFenceRun(gx(8.5), gz(23.2), gx(18.2), gz(23.2));

    // Chimney smoke puffs (Homestead Stilt House)
    for (let i = 0; i < 5; i++) {
      const p = sph(0.14, 7, '#f4efe6', gx(6) + 0.8, 3.4, gz(5.5) - 0.3, { transparent: true, opacity: 0.32, castShadow: false });
      p.userData.phase = i * 0.2; smokePuffs.push(p); scene.add(p);
    }
  }

  function buildRealisticCharacter(cfg) {
    // Anatomically proportioned realistic stylized 3D human character
    const root = new THREE.Group();
    const pelvis = new THREE.Group(); pelvis.position.y = 0.62;
    root.add(pelvis);

    const torso = new THREE.Group(); pelvis.add(torso);
    // Hips / Waist
    const hip = cyl(0.18, 0.165, 0.18, 12, cfg.pants, 0, 0.02, 0); hip.scale.z = 0.78;
    torso.add(hip);
    // Leather Belt + brass buckle + side pouch
    const belt = cyl(0.186, 0.186, 0.055, 14, '#4a2e19', 0, 0.09, 0, { roughness: 0.5 }); belt.scale.z = 0.79;
    torso.add(belt);
    torso.add(box(0.08, 0.06, 0.03, '#e5b84b', 0, 0.09, 0.155, { metalness: 0.65, roughness: 0.25 }));
    torso.add(box(0.09, 0.11, 0.08, '#704424', -0.19, 0.05, 0.04));

    // Upper chest (shirt) + rounded shoulders
    const chest = cyl(0.195, 0.175, 0.34, 14, cfg.shirt, 0, 0.29, 0, { roughness: 0.85 });
    chest.scale.z = 0.76; torso.add(chest);
    const shBar = cyl(0.09, 0.09, 0.44, 12, cfg.shirt, 0, 0.42, 0);
    shBar.rotation.z = Math.PI / 2; torso.add(shBar);

    if (cfg.overalls) {
      // Denim overalls bib + straps + shiny brass buttons
      const bib = box(0.24, 0.24, 0.04, cfg.pants, 0, 0.27, 0.142); torso.add(bib);
      torso.add(box(0.055, 0.26, 0.03, cfg.pants, -0.09, 0.36, 0.14));
      torso.add(box(0.055, 0.26, 0.03, cfg.pants, 0.09, 0.36, 0.14));
      torso.add(box(0.055, 0.26, 0.03, cfg.pants, -0.09, 0.36, -0.14));
      torso.add(box(0.055, 0.26, 0.03, cfg.pants, 0.09, 0.36, -0.14));
      torso.add(sph(0.022, 8, '#f2be42', -0.09, 0.35, 0.165, { metalness: 0.75, roughness: 0.2, castShadow: false }));
      torso.add(sph(0.022, 8, '#f2be42', 0.09, 0.35, 0.165, { metalness: 0.75, roughness: 0.2, castShadow: false }));
      // Chest pocket
      torso.add(box(0.1, 0.08, 0.02, '#2d5e78', 0, 0.27, 0.165));
    }

    // Neck & realistic sculpted Head
    torso.add(cyl(0.068, 0.075, 0.12, 10, cfg.skin, 0, 0.50, 0));
    const head = new THREE.Group(); head.position.set(0, 0.68, 0.01); torso.add(head);
    const cranium = sph(0.165, 16, cfg.skin, 0, 0.02, 0, { roughness: 0.62 });
    cranium.scale.set(0.94, 1.04, 0.98); head.add(cranium);
    // Subtle chin/jaw & nose & ears
    const jaw = sph(0.115, 12, cfg.skin, 0, -0.065, 0.035, { roughness: 0.62 });
    jaw.scale.set(0.92, 0.85, 0.92); head.add(jaw);
    head.add(sph(0.028, 8, cfg.skin, 0, -0.005, 0.168, { castShadow: false })); // nose
    head.add(sph(0.032, 8, cfg.skin, -0.155, 0.0, -0.01, { castShadow: false })); // L ear
    head.add(sph(0.032, 8, cfg.skin, 0.155, 0.0, -0.01, { castShadow: false }));  // R ear
    // Expressive eyes (sclera + iris + pupil) + brows + rosy cheeks + smile
    [-0.058, 0.058].forEach(ex => {
      const scl = sph(0.028, 8, '#fafaf8', ex, 0.03, 0.14, { roughness: 0.2, castShadow: false });
      scl.scale.set(1.0, 0.85, 0.55); head.add(scl);
      head.add(sph(0.015, 8, '#2b473a', ex, 0.03, 0.152, { castShadow: false }));
      head.add(sph(0.009, 6, '#141414', ex, 0.03, 0.16, { castShadow: false }));
      const brow = box(0.052, 0.014, 0.016, cfg.hair, ex, 0.072, 0.145, { castShadow: false });
      brow.rotation.z = ex < 0 ? 0.08 : -0.08; head.add(brow);
      const blush = sph(0.024, 6, '#e89088', ex * 1.45, -0.015, 0.132, { transparent: true, opacity: 0.42, castShadow: false });
      blush.scale.set(1.1, 0.55, 0.35); head.add(blush);
    });
    const smile = box(0.055, 0.011, 0.01, '#9e4c46', 0, -0.055, 0.148, { castShadow: false }); head.add(smile);

    // Sculpted layered hair (back + sideburns + fringe)
    const hairCap = sph(0.17, 14, cfg.hair, 0, 0.06, -0.025, { roughness: 0.9 });
    hairCap.scale.set(0.98, 0.85, 1.0); head.add(hairCap);
    head.add(box(0.24, 0.16, 0.12, cfg.hair, 0, -0.02, -0.105));
    head.add(box(0.06, 0.12, 0.08, cfg.hair, -0.135, 0.0, 0.02));
    head.add(box(0.06, 0.12, 0.08, cfg.hair, 0.135, 0.0, 0.02));

    // Realistic Hat
    if (cfg.hatStyle === 'straw') {
      const brim = cyl(0.35, 0.38, 0.028, 20, cfg.hat, 0, 0.15, -0.01, { roughness: 0.9 });
      brim.scale.z = 1.06; head.add(brim);
      head.add(cyl(0.15, 0.185, 0.14, 18, cfg.hat, 0, 0.22, -0.01, { roughness: 0.9 }));
      head.add(cyl(0.19, 0.19, 0.036, 18, cfg.ribbon || '#c44536', 0, 0.172, -0.01));
    } else if (cfg.hatStyle === 'cap') {
      const crown = sph(0.175, 12, cfg.hat, 0, 0.11, -0.01, { roughness: 0.85 }); crown.scale.y = 0.68; head.add(crown);
      head.add(cyl(0.19, 0.2, 0.028, 12, cfg.hat, 0, 0.11, 0.08));
    }

    // Articulated Legs (Thigh -> Knee -> Calf -> Cuffed Boot)
    function makeLeg(side) {
      const hipJ = new THREE.Group(); hipJ.position.set(side * 0.095, -0.04, 0);
      hipJ.add(cyl(0.082, 0.068, 0.28, 10, cfg.pants, 0, -0.14, 0));
      const kneeJ = new THREE.Group(); kneeJ.position.set(0, -0.28, 0);
      kneeJ.add(cyl(0.068, 0.06, 0.22, 10, cfg.pants, 0, -0.11, 0));
      // Boot cuff + leather boot + sole
      kneeJ.add(cyl(0.067, 0.067, 0.04, 10, '#8d6542', 0, -0.21, 0));
      kneeJ.add(cyl(0.062, 0.064, 0.09, 10, '#4f311b', 0, -0.255, 0, { roughness: 0.45 }));
      kneeJ.add(box(0.11, 0.065, 0.2, '#4f311b', 0, -0.275, 0.048, { roughness: 0.45 }));
      kneeJ.add(box(0.115, 0.022, 0.21, '#261c15', 0, -0.305, 0.048, { roughness: 0.9 }));
      hipJ.add(kneeJ);
      return { hipJ, kneeJ };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);
    pelvis.add(legL.hipJ, legR.hipJ);

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
    function makeArm(side) {
      const shJ = new THREE.Group(); shJ.position.set(side * 0.245, 0.40, 0);
      shJ.add(sph(0.072, 10, cfg.shirt, 0, 0, 0));
      shJ.add(cyl(0.06, 0.052, 0.2, 10, cfg.shirt, 0, -0.1, 0));
      const elJ = new THREE.Group(); elJ.position.set(0, -0.2, 0);
      elJ.add(cyl(0.048, 0.042, 0.2, 10, cfg.skin, 0, -0.1, 0, { roughness: 0.65 }));
      const hand = sph(0.052, 8, cfg.skin, 0, -0.22, 0, { roughness: 0.65 });
      elJ.add(hand);
      shJ.add(elJ);
      return { shJ, elJ };
    }
    const armL = makeArm(-1), armR = makeArm(1);
    torso.add(armL.shJ, armR.shJ);

    return { root, pelvis, torso, head, legL, legR, armL, armR };
  }

  function buildFarmerMesh() {
    const ch = buildRealisticCharacter({
      shirt: '#efe1ba', pants: '#346885', skin: '#f0c09a',
      hair: '#4a2e1f', hat: '#e4bd62', ribbon: '#bf4536',
      overalls: true, hatStyle: 'straw'
    });
    farmerGroup = ch.root;

    // Detailed Tool Library mounted inside Right Hand
    const toolPivot = new THREE.Group();
    toolPivot.position.set(0, -0.22, 0.06);
    ch.armR.elJ.add(toolPivot);

    const tHoe = new THREE.Group();
    const hH = cyl(0.022, 0.026, 0.88, 8, '#7a5230', 0, 0, 0.34); hH.rotation.x = Math.PI / 2.2;
    tHoe.add(hH, box(0.22, 0.14, 0.04, '#94a3b8', 0, -0.04, 0.72, { metalness: 0.6, roughness: 0.3 }));

    const tWater = new THREE.Group();
    tWater.add(cyl(0.11, 0.13, 0.24, 10, '#3b82f6', 0, -0.08, 0.18, { metalness: 0.35, roughness: 0.3 }));
    const spout = cyl(0.02, 0.04, 0.26, 8, '#60a5fa', 0, -0.03, 0.34, { metalness: 0.4, roughness: 0.3 });
    spout.rotation.x = Math.PI / 2.6; tWater.add(spout);

    const tScythe = new THREE.Group();
    const sH = cyl(0.022, 0.025, 0.96, 8, '#6e4726', 0, 0, 0.36); sH.rotation.x = Math.PI / 2.2;
    const sB = box(0.42, 0.025, 0.09, '#cbd5e1', -0.14, 0.02, 0.78, { metalness: 0.8, roughness: 0.2 }); sB.rotation.y = 0.25;
    tScythe.add(sH, sB);

    const tRod = new THREE.Group();
    const rH = cyl(0.014, 0.026, 1.38, 8, '#b07b4f', 0, 0.14, 0.56); rH.rotation.x = Math.PI / 2.5;
    tRod.add(rH, cyl(0.045, 0.045, 0.04, 10, '#d4af37', 0.03, -0.02, 0.24, { metalness: 0.7 }));

    const tBag = new THREE.Group();
    tBag.add(sph(0.11, 8, '#a67b4b', 0, -0.05, 0.1));

    toolPivot.add(tHoe, tWater, tScythe, tRod, tBag);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 20),
      new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28 })
    );
    shadowDisc.rotation.x = -Math.PI / 2; shadowDisc.position.y = 0.02;
    scene.add(shadowDisc);
    scene.add(farmerGroup);

    farmerParts = {
      pelvis: ch.pelvis, torso: ch.torso, head: ch.head,
      legL: ch.legL, legR: ch.legR, armL: ch.armL, armR: ch.armR,
      toolPivot, tools: { hoe: tHoe, water: tWater, scythe: tScythe, rod: tRod, compost: tBag, seed: tBag },
      shadowDisc
    };

    // Fishing bobber & curved line
    bobberMesh = new THREE.Group();
    bobberMesh.add(sph(0.1, 8, '#ef4444', 0, 0.06, 0));
    bobberMesh.add(sph(0.09, 8, '#ffffff', 0, -0.02, 0));
    bobberMesh.visible = false; scene.add(bobberMesh);
    const lGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    fishingLine = new THREE.Line(lGeo, new THREE.LineBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.85 }));
    fishingLine.visible = false; scene.add(fishingLine);
  }

  function makeNpcMesh(def) {
    const ch = buildRealisticCharacter({
      shirt: def.coat, pants: '#44352a', skin: '#f1c6a4',
      hair: def.hair, hat: def.hat, ribbon: '#f6d186',
      overalls: def.id === 'tessa', hatStyle: def.id === 'finn' ? 'cap' : 'straw'
    });
    const qGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      mat('#ffe066', { emissive: '#f5b822', emissiveIntensity: 1.2, castShadow: false })
    );
    qGem.position.set(0, 1.82, 0); qGem.visible = false;
    ch.root.add(qGem);
    ch.root.userData = { ch, qGem };
    return ch.root;
  }

  function buildTerrainTiles() {
    groundGroup = new THREE.Group();
    scene.add(groundGroup);
    const geo = new THREE.BoxGeometry(1.0, 0.24, 1.0);
    for (let y = 0; y < C.MAP_H; y++) {
      tileMeshes[y] = [];
      for (let x = 0; x < C.MAP_W; x++) {
        const mesh = new THREE.Mesh(geo, tileMats.grassA);
        mesh.position.set(gx(x), -0.12, gz(y));
        mesh.receiveShadow = true;
        mesh.userData = { tx: x, ty: y, sig: '' };
        groundGroup.add(mesh);
        tileMeshes[y][x] = mesh;
      }
    }
  }

  function syncTerrainTiles(state, season) {
    for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
      const t = state.tiles[y][x], m = tileMeshes[y][x];
      const wet = t.moisture >= 48 ? 1 : 0;
      const sig = `${season.id}|${t.base}|${t.tilled}|${wet}|${t.greenhouse}|${t.mulched > 0}`;
      if (m.userData.sig === sig) continue;
      m.userData.sig = sig;

      if (t.base === 'water') {
        m.position.y = -0.38;
        m.material = tileMats.waterBed;
      } else if (t.base === 'dock') {
        // Under arched wooden bridge (x=16..17, y=27..31), hide boxy slab so real Blender bridge spans water!
        const underBridge = (x === 16 || x === 17) && y >= 28 && y <= 31;
        m.position.y = underBridge ? -0.45 : -0.02;
        m.material = underBridge ? tileMats.waterBed : tileMats.dock;
      } else if (t.base === 'plaza' || t.base === 'fountain') {
        m.position.y = -0.09;
        m.material = tileMats.plaza;
      } else if (t.base === 'path') {
        m.position.y = -0.09;
        m.material = tileMats.path;
      } else if (t.tilled) {
        m.position.y = -0.04;
        m.material = t.mulched > 0 ? tileMats.mulch : (wet ? tileMats.soilWet : tileMats.soilDry);
      } else {
        m.position.y = -0.12;
        const idx = (x * 7 + y * 13) % 5;
        m.material = idx === 0 ? tileMats.grassC : (idx === 1 ? tileMats.grassB : tileMats.grassA);
      }

      if (m.userData.ghMesh) { m.remove(m.userData.ghMesh); m.userData.ghMesh = null; }
      if (t.greenhouse) {
        const gh = new THREE.Mesh(
          new THREE.BoxGeometry(0.98, 0.85, 0.98),
          new THREE.MeshStandardMaterial({ color: '#c9f3fa', transparent: true, opacity: 0.22, depthWrite: false })
        );
        gh.position.y = 0.52;
        gh.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.98, 0.85, 0.98)), new THREE.LineBasicMaterial({ color: '#e2fbff', transparent: true, opacity: 0.85 })));
        m.add(gh); m.userData.ghMesh = gh;
      }
    }
  }

  function tryUpgradeStaticModels() {
    if (!FS.Assets) return;
    staticHouseSlots.forEach(slot => {
      if (glbStaticSwapped.has(slot.key)) return;
      const cloned = FS.Assets.clone(slot.model, slot.scale);
      if (!cloned) return;
      cloned.position.set(slot.x, slot.isBoat ? -0.05 : 0, slot.z);
      cloned.rotation.y = slot.rotY || 0;
      if (slot.mesh) {
        if (slot.isBoat) {
          while (slot.mesh.children.length) slot.mesh.remove(slot.mesh.children[0]);
          cloned.position.set(0, 0, 0); cloned.rotation.y = 0;
          slot.mesh.add(cloned);
        } else {
          scene.remove(slot.mesh);
          scene.add(cloned);
        }
      } else {
        scene.add(cloned);
      }
      glbStaticSwapped.add(slot.key);
    });

    if (!glbFarmerLoaded && FS.Assets.get('farmer_human')) {
      const rig = FS.Assets.createRiggedHuman(0.88);
      if (rig) {
        glbFarmerRig = rig;
        glbFarmerRoot = rig.model;
        farmerGroup.add(rig.model);
        // Hide old primitive body while keeping shadow disc + group transform intact
        farmerGroup.children.forEach(ch => { if (ch !== rig.model) ch.visible = false; });
        glbFarmerLoaded = true;
      }
    }
  }

  function makeCropGroup(crop, def) {
    const g = new THREE.Group(), p = crop.progress;
    // Authentic Blender 5.3 Jasmine Rice & Sacred Lotus models!
    if (FS.Assets && p >= 0.78 && (def.id === 'wheat' || def.id === 'sunflower')) {
      const mname = def.id === 'wheat' ? 'rice_crop' : 'lotus_flower';
      const gm = FS.Assets.clone(mname, def.id === 'wheat' ? 1.15 : 1.1);
      if (gm) {
        g.add(gm);
        // Subtle natural full-harvest brass aura ring instead of floating toy diamond!
        if (p >= 1) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.34, 18),
            new THREE.MeshBasicMaterial({ color: '#e6c265', transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })
          );
          ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
        }
        return g;
      }
    }
    if (p < 0.25) {
      [[-0.18,0.08],[0.18,0.05],[0,-0.14]].forEach(([ox,oz]) => g.add(sph(0.06, 6, '#d9b77c', ox, 0.08, oz)));
      return g;
    }
    if (p < 0.55) {
      g.add(cyl(0.025, 0.03, 0.26, 6, '#3e8c45', 0, 0.16, 0));
      const l1 = sph(0.09, 7, '#64c260', -0.09, 0.28, 0); l1.scale.set(1.4, 0.45, 0.8);
      const l2 = sph(0.09, 7, '#64c260', 0.09, 0.24, 0); l2.scale.set(1.4, 0.45, 0.8);
      g.add(l1, l2); return g;
    }
    const sc = 0.72 + p * 0.42, body = new THREE.Group(); body.scale.set(sc, sc, sc);
    if (def.id === 'wheat') {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        body.add(cyl(0.018, 0.022, 0.52, 5, p >= 1 ? '#e0b83d' : '#73ad4c', i * 0.2, 0.26, j * 0.2));
        if (p >= 0.8) { const h = sph(0.055, 6, p >= 1 ? '#f5cf53' : '#a7c957', i * 0.2, 0.56, j * 0.2); h.scale.set(0.75, 1.8, 0.75); body.add(h); }
      }
    } else if (def.id === 'sunflower') {
      body.add(cyl(0.035, 0.045, 0.72, 6, '#3f7f38', 0, 0.36, 0));
      if (p >= 0.7) {
        body.add(sph(0.12, 8, '#5c3416', 0, 0.74, 0.05));
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          const pet = sph(0.065, 6, '#facc15', Math.cos(ang) * 0.16, 0.74 + Math.sin(ang) * 0.16, 0.04);
          pet.scale.set(1.2, 0.65, 0.5); body.add(pet);
        }
      }
    } else if (def.id === 'lavender') {
      for (let i = -1; i <= 1; i++) {
        body.add(cyl(0.018, 0.022, 0.42, 5, '#689378', i * 0.16, 0.21, (i % 2) * 0.1));
        body.add(sph(0.075, 7, '#9d76eb', i * 0.16, 0.44, (i % 2) * 0.1));
      }
    } else if (def.id === 'pumpkin') {
      if (p >= 0.7) {
        const pk = sph(0.24, 10, '#eb7d25', 0, 0.2, 0); pk.scale.y = 0.76; body.add(pk);
        body.add(cyl(0.03, 0.04, 0.12, 6, '#4a6b31', 0, 0.4, 0));
      } else body.add(sph(0.16, 7, '#3f7337', 0, 0.12, 0));
    } else if (def.id === 'clover') {
      [[-0.14,0.08],[0.14,0.08],[0,-0.14]].forEach(([ox,oz]) => { const l = sph(0.14, 7, '#449956', ox, 0.14, oz); l.scale.y = 0.55; body.add(l); });
      if (p >= 0.8) body.add(sph(0.08, 7, '#e05883', -0.05, 0.25, 0.02));
    } else {
      [[-0.14,0.16,0],[0.14,0.16,0.05],[0,0.26,-0.05]].forEach(([ox,oy,oz]) => body.add(sph(0.16, 8, def.leaf, ox, oy, oz)));
      if (p >= 0.8) {
        if (def.id === 'carrot') body.add(cyl(0.09, 0.02, 0.22, 8, '#f27829', 0, 0.14, 0.1));
        else [[-0.13,0.22,0.14],[0.12,0.2,0.15],[0,0.34,0.12]].forEach(([ox,oy,oz]) => body.add(sph(0.068, 7, def.color, ox, oy, oz)));
      }
    }
    g.add(body);
    if (p >= 1) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.33, 18),
        new THREE.MeshBasicMaterial({ color: '#e6c265', transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    }
    return g;
  }

  function makeStructGroup(id) {
    const g = new THREE.Group();
    const glbMap = {
      sprinkler: 'sprinkler', hive: 'apiary_hive', scarecrow: 'scarecrow',
      solar: 'solar_array', windmill: 'rice_mill_windmill', vat: 'preserve_vat',
      cheese: 'cheese_press', composter: 'composter'
    };
    const glb = FS.Assets && glbMap[id] ? FS.Assets.clone(glbMap[id], id === 'windmill' ? 0.95 : 1.0) : null;
    if (glb) {
      g.add(glb);
      glb.traverse(o => {
        if (o.name === 'Sails') o.userData.isBlades = true;
        if (o.name === 'Head') o.userData.spin = true;
      });
      const orb = sph(0.09, 10, '#e6b84c', 0, id === 'windmill' ? 2.18 : 1.26, 0, { emissive: '#c88c24', emissiveIntensity: 0.45, castShadow: false });
      orb.visible = false; orb.userData.isReadyOrb = true; g.add(orb);
      g.userData.isGlb = true;
      return g;
    }
    if (id === 'sprinkler') {
      g.add(cyl(0.14, 0.2, 0.28, 8, '#334155', 0, 0.14, 0));
      const nz = cyl(0.06, 0.08, 0.16, 8, '#38bdf8', 0, 0.34, 0, { emissive: '#0284c7', emissiveIntensity: 0.4 });
      nz.userData.spin = true; g.add(nz);
    } else if (id === 'hive') {
      g.add(box(0.56, 0.14, 0.52, '#6b4a2e', 0, 0.07, 0));
      g.add(box(0.48, 0.5, 0.44, '#e6aa2e', 0, 0.39, 0));
      g.add(box(0.56, 0.1, 0.52, '#c28619', 0, 0.67, 0));
    } else if (id === 'scarecrow') {
      g.add(cyl(0.05, 0.06, 1.15, 6, '#734b28', 0, 0.57, 0));
      g.add(box(0.84, 0.08, 0.08, '#734b28', 0, 0.72, 0));
      g.add(box(0.36, 0.38, 0.22, '#5c9159', 0, 0.62, 0));
      g.add(sph(0.16, 8, '#e6d3a3', 0, 1.0, 0));
      g.add(cyl(0.3, 0.32, 0.04, 10, '#d9a441', 0, 1.14, 0));
    } else if (id === 'solar') {
      g.add(cyl(0.08, 0.12, 0.5, 8, '#475569', 0, 0.25, 0));
      const pan = box(0.82, 0.06, 0.62, '#1d4f8a', 0, 0.54, 0, { metalness: 0.45, roughness: 0.2, emissive: '#0c2d57', emissiveIntensity: 0.25 });
      pan.rotation.x = 0.42; g.add(pan);
    } else if (id === 'windmill') {
      g.add(cyl(0.28, 0.44, 1.45, 8, '#d8cfb8', 0, 0.72, 0));
      g.add(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.42, 8), mat('#a34832')).translateY(1.62));
      const blades = new THREE.Group(); blades.position.set(0, 1.28, 0.34);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group(); arm.rotation.z = (i * Math.PI) / 2;
        arm.add(box(0.06, 0.72, 0.04, '#6e4726', 0, 0.38, 0));
        arm.add(box(0.22, 0.52, 0.02, '#fff5db', 0.12, 0.44, 0.02));
        blades.add(arm);
      }
      blades.userData.isBlades = true; g.add(blades);
    } else if (id === 'vat') {
      g.add(cyl(0.34, 0.3, 0.72, 12, '#734a28', 0, 0.36, 0));
      g.add(cyl(0.29, 0.29, 0.06, 12, '#a83c54', 0, 0.7, 0));
    } else if (id === 'cheese') {
      g.add(box(0.62, 0.48, 0.56, '#b5936b', 0, 0.24, 0));
      g.add(cyl(0.22, 0.22, 0.2, 12, '#f2cb52', 0, 0.58, 0));
    } else if (id === 'composter') {
      g.add(box(0.68, 0.52, 0.64, '#5c3c24', 0, 0.26, 0));
      g.add(box(0.56, 0.12, 0.52, '#4f8543', 0, 0.54, 0));
    }
    const orb = sph(0.16, 10, '#ffe07d', 0, 1.48, 0, { emissive: '#f5b822', emissiveIntensity: 1.0, castShadow: false });
    orb.visible = false; orb.userData.isReadyOrb = true; g.add(orb);
    return g;
  }

  function makePropGroup(kind, season) {
    const g = new THREE.Group();
    if (FS.Assets && (kind === 'pine' || kind === 'oak' || kind === 'blossom')) {
      const mname = kind === 'blossom' ? 'banana_tree' : 'sugar_palm';
      const tm = FS.Assets.clone(mname, kind === 'blossom' ? 0.85 : 0.72);
      if (tm) {
        g.add(tm);
        g.userData.isGlb = true;
        return g;
      }
    }
    if (kind === 'weed') [[-0.12,0],[0.12,0.08],[0,-0.1]].forEach(([ox,oz]) => { const b = sph(0.12, 6, '#5c913b', ox, 0.12, oz); b.scale.y = 0.7; g.add(b); });
    else if (kind === 'stone') { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), mat('#8e98a1')); s.position.y = 0.16; s.scale.set(1.15, 0.72, 0.95); s.castShadow = true; g.add(s); }
    else if (kind === 'flower') [[-0.2,0.15],[0.2,-0.1],[0.05,0.25]].forEach(([ox,oz]) => g.add(sph(0.055, 6, season.accent, ox, 0.06, oz, { castShadow: false })));
    else if (kind === 'pine') {
      g.add(cyl(0.12, 0.16, 0.65, 7, '#6b4930', 0, 0.32, 0));
      g.add(new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 8), mat('#2d6b4d')).translateY(1.05));
      g.add(new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.95, 8), mat('#3a825f')).translateY(1.68));
    } else {
      g.add(cyl(0.12, 0.17, 0.74, 7, '#6b4930', 0, 0.36, 0));
      const col = kind === 'blossom' ? season.tree : season.treeAlt;
      g.add(sph(0.54, 9, col, 0, 1.15, 0), sph(0.36, 8, col, -0.32, 0.96, 0.12), sph(0.36, 8, col, 0.32, 0.98, -0.12));
    }
    return g;
  }

  function makeAnimalGroup(type) {
    const g = new THREE.Group();
    const gm = FS.Assets ? FS.Assets.clone(type, type === 'chicken' ? 1.05 : type === 'cow' ? 1.0 : 0.98) : null;
    if (gm) {
      g.add(gm);
      const badge = sph(0.075, 8, '#e6c265', 0, type === 'cow' ? 1.15 : 0.76, 0, { emissive: '#c88c24', emissiveIntensity: 0.38, castShadow: false });
      badge.visible = false; badge.userData.isReady = true; g.add(badge);
      g.userData.isGlb = true;
      return g;
    }
    if (type === 'chicken') {
      const b = sph(0.18, 9, '#fff9eb', 0, 0.22, 0); b.scale.set(1.1, 0.9, 0.9);
      g.add(b, box(0.06, 0.1, 0.08, '#e63946', 0.14, 0.42, 0), box(0.12, 0.05, 0.06, '#f5a623', 0.22, 0.3, 0));
    } else if (type === 'sheep') {
      const fl = sph(0.3, 10, '#f5efe6', 0, 0.42, 0); fl.scale.set(1.22, 0.95, 0.95);
      g.add(fl, box(0.22, 0.2, 0.2, '#4a3d35', 0.34, 0.46, 0));
      [[-0.16,-0.12],[0.16,-0.12],[-0.16,0.12],[0.16,0.12]].forEach(([lx,lz]) => g.add(box(0.07, 0.26, 0.07, '#4a3d35', lx, 0.14, lz)));
    } else {
      g.add(box(0.68, 0.44, 0.42, '#f7f3e8', 0, 0.42, 0), box(0.24, 0.2, 0.44, '#3b2e26', -0.08, 0.46, 0), box(0.28, 0.26, 0.28, '#f4b6c2', 0.42, 0.56, 0));
      [[-0.22,-0.13],[0.22,-0.13],[-0.22,0.13],[0.22,0.13]].forEach(([lx,lz]) => g.add(box(0.09, 0.28, 0.09, '#3b2e26', lx, 0.14, lz)));
    }
    const badge = sph(0.12, 8, '#ffe07d', 0, type === 'cow' ? 1.08 : 0.85, 0, { emissive: '#f5b822', emissiveIntensity: 1.0, castShadow: false });
    badge.visible = false; badge.userData.isReady = true; g.add(badge);
    return g;
  }

  function makeDroneGroup() {
    const g = new THREE.Group();
    g.add(box(0.46, 0.16, 0.38, '#e2e8f0', 0, 0, 0, { metalness: 0.35, roughness: 0.3 }));
    g.add(sph(0.1, 8, '#38bdf8', 0, 0.02, 0, { emissive: '#0ea5e9', emissiveIntensity: 1.2 }));
    [[-0.28,-0.22],[0.28,-0.22],[-0.28,0.22],[0.28,0.22]].forEach(([rx,rz]) => {
      const r = cyl(0.14, 0.14, 0.02, 8, '#bae6fd', rx, 0.1, rz, { transparent: true, opacity: 0.65, castShadow: false });
      r.userData.isRotor = true; g.add(r);
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.24, side: THREE.DoubleSide }));
    beam.position.y = -0.7; beam.visible = false; beam.userData.isBeam = true; g.add(beam);
    return g;
  }

  function initAmbientFields() {
    // Weather streaks (rain/snow)
    const count = 520, pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { pos[i*3] = (Math.random() - 0.5) * 34; pos[i*3+1] = Math.random() * 14; pos[i*3+2] = (Math.random() - 0.5) * 28; }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    weatherPoints = new THREE.Points(wg, new THREE.PointsMaterial({ color: '#b5e3ff', map: textures.softDot, size: 0.22, transparent: true, opacity: 0.78, depthWrite: false }));
    weatherPoints.visible = false; scene.add(weatherPoints);

    // Seasonal drifting petals / golden pollen / autumn leaves (soft circular sprites!)
    const sCount = 90, spos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) { spos[i*3] = (Math.random() - 0.5) * 34; spos[i*3+1] = 0.6 + Math.random() * 7; spos[i*3+2] = (Math.random() - 0.5) * 26; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    seasonPoints = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffe5a3', map: textures.softDot, size: 0.22, transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(seasonPoints);

    // Night Fireflies (warm soft glowing orbs!)
    const fCount = 54, fpos = new Float32Array(fCount * 3);
    for (let i = 0; i < fCount; i++) { fpos[i*3] = (Math.random() - 0.5) * 32; fpos[i*3+1] = 0.4 + Math.random() * 2.2; fpos[i*3+2] = (Math.random() - 0.5) * 22; }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    fireflyPoints = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#ffea75', map: textures.softDot, size: 0.34, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(fireflyPoints);

    // Bees near apiary
    for (let i = 0; i < 6; i++) {
      const b = sph(0.05, 6, '#facc15', gx(14), 0.7, gz(6.5), { emissive: '#ca8a04', emissiveIntensity: 0.4, castShadow: false });
      b.userData = { p: i * 1.1 }; beeMeshes.push(b); scene.add(b);
    }
  }

  function init(canvasEl) {
    createTextures();
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#d5e4df');
    scene.fog = new THREE.FogExp2('#d5e4df', 0.0095);
    camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 140);

    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: !isMobileGPU, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobileGPU ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGPU ? 1.25 : 2));
    canvasEl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
    canvasEl.addEventListener('webglcontextrestored', () => { resize(); }, false);

    overlayCanvas = document.createElement('canvas');
    overlayCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:8;';
    document.getElementById('app').appendChild(overlayCanvas);
    octx = overlayCanvas.getContext('2d');

    hemiLight = new THREE.HemisphereLight('#e8f6ff', '#567848', 0.85); scene.add(hemiLight);
    sunLight = new THREE.DirectionalLight('#fff2d1', 1.2);
    sunLight.position.set(14, 18, 12); sunLight.castShadow = true;
    const smSize = isMobileGPU ? 1024 : 2048;
    sunLight.shadow.mapSize.set(smSize, smSize);
    // Shadow frustum tuned for expanded 48x36 Cambodian valley
    sunLight.shadow.camera.left = -30; sunLight.shadow.camera.right = 30;
    sunLight.shadow.camera.top = 24; sunLight.shadow.camera.bottom = -24;
    sunLight.shadow.bias = -0.0005; scene.add(sunLight);

    buildStaticEnvironment();
    buildFarmerMesh();
    initAmbientFields();
    if (FS.Assets) FS.Assets.loadAll();

    cursorGroup = new THREE.Group();
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 0.12, 1.02)), new THREE.LineBasicMaterial({ color: '#ffe478' }));
    frame.position.y = 0.08;
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ color: '#ffe478', transparent: true, opacity: 0.18, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2; fill.position.y = 0.04;
    cursorGroup.add(frame, fill); scene.add(cursorGroup);

    previewAuraGroup = new THREE.Group(); scene.add(previewAuraGroup);
    lensGroup = new THREE.Group(); scene.add(lensGroup);
    resize();
  }

  function resize() {
    if (!renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    overlayCanvas.width = Math.floor(w * dpr); overlayCanvas.height = Math.floor(h * dpr);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function syncDynamicMeshes(state, season) {
    if (!groundGroup) buildTerrainTiles();
    syncTerrainTiles(state, season);

    const aC = new Set(), aS = new Set(), aP = new Set();
    for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
      const t = state.tiles[y][x], k = `${x},${y}`;
      if (t.crop) {
        aC.add(k);
        const b = t.crop.progress >= 1 ? 3 : t.crop.progress >= 0.8 ? 2 : t.crop.progress >= 0.55 ? 1 : t.crop.progress >= 0.25 ? 0.5 : 0;
        const sig = `${t.crop.id}|${b}`;
        const prev = cropMeshes.get(k);
        if (!prev || prev.userData.sig !== sig) {
          if (prev) scene.remove(prev);
          const g = makeCropGroup(t.crop, C.CROPS[t.crop.id]);
          g.position.set(gx(x), 0.04, gz(y)); g.userData.sig = sig;
          scene.add(g); cropMeshes.set(k, g);
        }
      }
      if (t.struct) {
        aS.add(k);
        let g = structMeshes.get(k);
        if (!g || g.userData.sid !== t.struct.id || (!g.userData.isGlb && FS.Assets && FS.Assets.get(t.struct.id === 'windmill' ? 'rice_mill_windmill' : t.struct.id === 'hive' ? 'apiary_hive' : t.struct.id === 'vat' ? 'preserve_vat' : t.struct.id === 'cheese' ? 'cheese_press' : t.struct.id === 'solar' ? 'solar_array' : t.struct.id))) {
          if (g) scene.remove(g);
          g = makeStructGroup(t.struct.id);
          g.position.set(gx(x), 0, gz(y)); g.userData.sid = t.struct.id;
          scene.add(g); structMeshes.set(k, g);
        }
        g.traverse(o => {
          if (o.userData.isReadyOrb) { o.visible = !!t.struct.ready; if (o.visible) o.position.y = 1.48 + Math.sin(animTime * 4 + x) * 0.12; }
          if (o.userData.isBlades) o.rotation.z -= 0.028;
          if (o.userData.spin) o.rotation.y += 0.06;
        });
      }
      const pk = t.tree ? t.tree : t.weed ? 'weed' : t.stone ? 'stone' : (t.wildflower && !t.tilled && t.base === 'grass' ? 'flower' : null);
      if (pk) {
        aP.add(k);
        const psig = `${pk}|${season.id}`;
        const prev = propMeshes.get(k);
        const wantGlbTree = (pk === 'pine' || pk === 'oak' || pk === 'blossom') && FS.Assets && FS.Assets.get(pk === 'blossom' ? 'banana_tree' : 'sugar_palm');
        if (!prev || prev.userData.sig !== psig || (wantGlbTree && !prev.userData.isGlb)) {
          if (prev) scene.remove(prev);
          const pg = makePropGroup(pk, season);
          pg.position.set(gx(x), 0, gz(y));
          // Natural organic variation on trees so groves never look like robotic straight rows!
          if (pk === 'pine' || pk === 'oak' || pk === 'blossom') {
            const h = (x * 31 + y * 17) % 100;
            pg.position.x += ((h % 9) - 4) * 0.07;
            pg.position.z += (((h >> 2) % 9) - 4) * 0.07;
            pg.rotation.y = (h * 0.63) % (Math.PI * 2);
            pg.scale.setScalar(0.76 + (h % 5) * 0.12);
          }
          pg.userData.sig = psig;
          scene.add(pg); propMeshes.set(k, pg);
        }
      }
    }
    for (const [k, m] of cropMeshes) if (!aC.has(k)) { scene.remove(m); cropMeshes.delete(k); }
    for (const [k, m] of structMeshes) if (!aS.has(k)) { scene.remove(m); structMeshes.delete(k); }
    for (const [k, m] of propMeshes) if (!aP.has(k)) { scene.remove(m); propMeshes.delete(k); }

    // Animals
    const aIds = new Set();
    state.animals.forEach(a => {
      aIds.add(a.id);
      let g = animalMeshes.get(a.id);
      if (!g || (!g.userData.isGlb && FS.Assets && FS.Assets.get(a.type))) {
        if (g) scene.remove(g);
        g = makeAnimalGroup(a.type); scene.add(g); animalMeshes.set(a.id, g);
      }
      g.position.set(gx(a.x - 0.5), a.walking ? Math.abs(Math.sin(a.bob)) * 0.09 : 0, gz(a.y - 0.5));
      g.rotation.y = a.dir >= 0 ? 0 : Math.PI;
      g.traverse(o => { if (o.userData.isReady) { o.visible = !!a.productReady; o.position.y = (a.type === 'cow' ? 1.08 : 0.85) + Math.sin(animTime * 4) * 0.08; } });
    });
    for (const [id, m] of animalMeshes) if (!aIds.has(id)) { scene.remove(m); animalMeshes.delete(id); }

    // Village NPCs (smooth realistic articulated stride + breathing!)
    (state.npcs || []).forEach(npc => {
      const def = C.NPCS.find(n => n.id === npc.id);
      if (!def) return;
      let g = npcMeshes.get(npc.id);
      if (!g) { g = makeNpcMesh(def); scene.add(g); npcMeshes.set(npc.id, g); }
      g.position.set(gx(npc.x - 0.5), 0, gz(npc.y - 0.5));
      g.rotation.y += shortestAngleDiff(g.rotation.y, npc.yaw || 0) * 0.18;
      const ch = g.userData.ch;
      const sw = npc.walking ? Math.sin(npc.walkPhase) * 0.45 : 0;
      ch.legL.hipJ.rotation.x = sw; ch.legR.hipJ.rotation.x = -sw;
      ch.legL.kneeJ.rotation.x = npc.walking ? Math.max(0, -Math.sin(npc.walkPhase)) * 0.4 : 0;
      ch.legR.kneeJ.rotation.x = npc.walking ? Math.max(0, Math.sin(npc.walkPhase)) * 0.4 : 0;
      ch.armL.shJ.rotation.x = -sw * 0.6; ch.armR.shJ.rotation.x = sw * 0.6;
      ch.torso.position.y = Math.sin(animTime * 2.2 + npc.walkPhase) * 0.012;
      const hasQuest = state.contracts.some(q => !q.done && q.npcId === npc.id);
      g.userData.qGem.visible = hasQuest;
      if (hasQuest) { g.userData.qGem.rotation.y += 0.06; g.userData.qGem.position.y = 1.82 + Math.sin(animTime * 4) * 0.1; }
    });

    // Drones
    const dIds = new Set();
    state.drones.forEach(dr => {
      dIds.add(dr.id);
      let g = droneMeshes.get(dr.id);
      if (!g) { g = makeDroneGroup(); scene.add(g); droneMeshes.set(dr.id, g); }
      g.position.set(gx(dr.x - 0.5), 1.38 + Math.sin(dr.hoverPhase) * 0.12, gz(dr.y - 0.5));
      g.traverse(o => { if (o.userData.isRotor) o.rotation.y += 0.45; if (o.userData.isBeam) o.visible = dr.cooldown > 0.2; });
    });
    for (const [id, m] of droneMeshes) if (!dIds.has(id)) { scene.remove(m); droneMeshes.delete(id); }
  }

  let lastLensSig = '';
  function syncLens(state) {
    const sig = state.lens === 'normal' ? 'normal' : `${state.lens}|${Math.floor(animTime * 2)}`;
    if (sig === lastLensSig) return;
    lastLensSig = sig;
    while (lensGroup.children.length) lensGroup.remove(lensGroup.children[0]);
    if (state.lens === 'normal') return;
    for (let y = 0; y < C.MAP_H; y++) for (let x = 0; x < C.MAP_W; x++) {
      const t = state.tiles[y][x];
      if (state.lens === 'moisture' && t.tilled) {
        const col = t.moisture >= 65 ? '#38bdf8' : t.moisture >= 35 ? '#facc15' : '#f87171';
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, depthWrite: false }));
        p.rotation.x = -Math.PI / 2; p.position.set(gx(x), 0.12, gz(y)); lensGroup.add(p);
      } else if (state.lens === 'npk' && t.tilled) {
        [{ v: t.n, c: '#63c476', ox: -0.24 },{ v: t.p, c: '#f2be42', ox: 0 },{ v: t.k, c: '#a78bfa', ox: 0.24 }].forEach(b => {
          const h = Math.max(0.08, (b.v / 100) * 1.15);
          lensGroup.add(box(0.14, h, 0.14, b.c, gx(x) + b.ox, 0.08 + h / 2, gz(y), { emissive: b.c, emissiveIntensity: 0.35, transparent: true, opacity: 0.86, castShadow: false }));
        });
      } else if (state.lens === 'aura' && t.struct) {
        if (t.struct.id === 'sprinkler') {
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
          pl.rotation.x = -Math.PI / 2; pl.position.set(gx(x), 0.1, gz(y)); lensGroup.add(pl);
        } else if (t.struct.id === 'scarecrow') {
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ color: '#f2be42', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
          pl.rotation.x = -Math.PI / 2; pl.position.set(gx(x), 0.09, gz(y)); lensGroup.add(pl);
        } else if (t.struct.id === 'hive') {
          const rg = new THREE.Mesh(new THREE.CircleGeometry(2.55, 28), new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
          rg.rotation.x = -Math.PI / 2; rg.position.set(gx(x), 0.11, gz(y)); lensGroup.add(rg);
        }
      }
    }
  }

  function updateAtmosphere(state, dt) {
    const hr = state.timeMin / 60;
    const weather = W.getWeather(state);
    const season = W.getSeason(state);

    // Sun & Moon Arcs
    const dayT = W.clamp((hr - 5.5) / 14.5, 0, 1);
    const ang = dayT * Math.PI;
    sunLight.position.set(Math.cos(ang) * 20, Math.max(4, Math.sin(ang) * 22), 10);
    sunOrb.position.set(Math.cos(ang) * 28, Math.sin(ang) * 24 - 2, -26);
    sunOrb.visible = false;
    moonOrb.visible = hr >= 19.2 || hr <= 6.2;

    let skyHex = '#d4c39e', topHex = '#6c8ba6', sunCol = '#ffdba0', sunInt = 1.65, hemiInt = 0.80, lampInt = 0.0, cloudA = 0.48;
    if (hr < 8.8) { skyHex = '#dfc092'; topHex = '#7286a0'; sunCol = '#ffc982'; sunInt = 1.48; hemiInt = 0.72; lampInt = 0.35; cloudA = 0.44; }
    else if (hr >= 16.5 && hr < 19.6) { skyHex = '#d9a16d'; topHex = '#4b5c7d'; sunCol = '#ffaa64'; sunInt = 1.38; hemiInt = 0.62; lampInt = 1.4; cloudA = 0.56; }
    else if (hr >= 19.6 || hr < 6.0) { skyHex = '#192238'; topHex = '#090f20'; sunCol = '#9cb8ff'; sunInt = 0.38; hemiInt = 0.34; lampInt = 2.6; cloudA = 0.16; }
    if (weather.id === 'rainy' || weather.id === 'storm') { skyHex = '#7c827e'; topHex = '#4a5458'; sunInt *= 0.58; cloudA = 0.88; }

    // Smooth gradual weather blending (NO jarring instant snaps!)
    if (skyUniforms) {
      skyUniforms.uTime.value = animTime;
      skyUniforms.uTopColor.value.lerp(new THREE.Color(topHex), dt * 0.35);
      skyUniforms.uHorizonColor.value.lerp(new THREE.Color(skyHex), dt * 0.35);
      skyUniforms.uSunColor.value.lerp(new THREE.Color(sunCol), dt * 0.35);
      skyUniforms.uSunDir.value.copy(sunLight.position).normalize();
      skyUniforms.uCloudAlpha.value += (cloudA - skyUniforms.uCloudAlpha.value) * Math.min(1, dt * 0.28);
    }
    if (waterUniforms) {
      waterUniforms.uTime.value = animTime;
      waterUniforms.uSunColor.value.set(sunCol);
      waterUniforms.uSunDir.value.copy(sunLight.position).normalize();
    }
    if (grassInstanced) {
      grassInstanced.rotation.z = Math.sin(animTime * 0.9) * 0.003;
    }

    // Rare gentle lightning during heavy storm (much calmer, realistic pacing!)
    if (weather.id === 'storm' && Math.random() < dt * 0.03) {
      lightningFlash = 1.0;
      if (FS.Audio && FS.Audio.thunder) FS.Audio.thunder();
    }
    if (lightningFlash > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 3.8);
      sunInt += lightningFlash * 2.5;
    }

    scene.background.lerp(new THREE.Color(lightningFlash > 0.3 ? '#ddeeff' : skyHex), dt * 2.6);
    scene.fog.color.copy(scene.background);
    sunLight.color.set(sunCol); sunLight.intensity = sunInt; hemiLight.intensity = hemiInt;

    villageLights.forEach(pl => pl.intensity = lampInt);
    (scene.userData.houses || []).forEach(h => { if (h.userData.winMat) h.userData.winMat.emissiveIntensity = lampInt > 0.7 ? 1.25 : 0.1; });
    // Hide moon & stars completely during daylight!
    sunOrb.visible = false; // atmospheric shader already draws crisp warm golden sun disc glow!
    moonOrb.visible = hr >= 19.2 || hr <= 6.2;
    starPoints.material.opacity = hr >= 19.4 || hr <= 6.0 ? 0.88 : 0.0;
    fireflyPoints.material.opacity = hr >= 18.8 || hr <= 6.2 ? 0.82 : 0.0;
    fireflyPoints.rotation.y += dt * 0.05;

    // Weather particles
    const showRain = weather.id === 'rainy' || weather.id === 'storm';
    const showSnow = weather.id === 'snow';
    weatherPoints.visible = showRain || showSnow;
    if (weatherPoints.visible) {
      weatherPoints.material.color.set(showSnow ? '#ffffff' : '#9edbff');
      weatherPoints.material.size = showSnow ? 0.22 : 0.14;
      const arr = weatherPoints.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i+1] -= (showSnow ? 2.1 : 13.5) * dt;
        if (showSnow) arr[i] += Math.sin(animTime + i) * 0.4 * dt;
        if (arr[i+1] < 0) arr[i+1] = 12 + Math.random() * 2;
      }
      weatherPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Seasonal drifting ambient petals / leaves / pollen / frost
    seasonPoints.material.color.set(season.id === 'spring' ? '#f9a8d4' : season.id === 'autumn' ? '#e57a3c' : season.id === 'winter' ? '#e0f2fe' : '#fde68a');
    const sarr = seasonPoints.geometry.attributes.position.array;
    for (let i = 0; i < sarr.length; i += 3) {
      sarr[i] += Math.sin(animTime * 0.8 + i) * 0.45 * dt + 0.35 * dt;
      sarr[i+1] -= (season.id === 'summer' ? 0.12 : 0.65) * dt;
      if (sarr[i+1] < 0.2 || sarr[i] > 17) { sarr[i] = -16 + Math.random() * 32; sarr[i+1] = 5 + Math.random() * 3; }
    }
    seasonPoints.geometry.attributes.position.needsUpdate = true;

    // Animated fountain droplets
    fountainDrops.forEach(dr => {
      dr.userData.p = (dr.userData.p + dt * 1.1) % 1;
      const p = dr.userData.p;
      dr.position.set(Math.cos(dr.userData.ang) * p * 0.62, 1.05 + Math.sin(p * Math.PI) * 0.55 - p * 0.72, Math.sin(dr.userData.ang) * p * 0.62);
    });

    // Rowboat gentle bobbing & river splash rings
    rowboatGroup.position.y = -0.04 + Math.sin(animTime * 1.8) * 0.035;
    rowboatGroup.rotation.z = Math.sin(animTime * 1.3) * 0.03;
    splashRings.forEach(rg => {
      rg.userData.p = (rg.userData.p + dt * 0.45) % 1;
      const p = rg.userData.p;
      rg.scale.setScalar(0.5 + p * 2.2);
      rg.material.opacity = (1 - p) * 0.55;
    });

    // Duck swim & cottage smoke & bees on expanded 48x36 valley
    const dx = gx(20 + Math.sin(animTime * 0.45) * 0.9), dz = gz(18 + Math.cos(animTime * 0.58) * 0.85);
    duckGroup.rotation.y = -Math.atan2(dz - duckGroup.position.z, dx - duckGroup.position.x);
    duckGroup.position.set(dx, -0.05, dz);
    smokePuffs.forEach(p => {
      const t = (animTime * 0.22 + p.userData.phase) % 1;
      p.position.set(gx(6) + 0.8 + t * 0.6, 3.2 + t * 2.0, gz(5.5) - 0.3 - t * 0.25);
      p.scale.setScalar(0.75 + t * 1.6); p.material.opacity = (1 - t) * 0.30;
    });
    beeMeshes.forEach(b => {
      b.userData.p += dt * 2.2;
      b.position.set(gx(19.5) + Math.cos(b.userData.p * 0.9) * 2.6, 0.72 + Math.sin(b.userData.p * 2.6) * 0.2, gz(11.0) + Math.sin(b.userData.p * 1.1) * 1.8);
    });
  }

  function updateFarmerAndCamera(state, dt, isTitle, fishing) {
    const f = state.farmer;
    const fx = gx(f.x - 0.5), fz = gz(f.y - 0.5);
    const smoothTurn = 1 - Math.exp(-14 * dt);
    farmerGroup.position.set(fx, f.z || 0, fz);
    farmerGroup.rotation.y += shortestAngleDiff(farmerGroup.rotation.y, f.yaw || 0) * smoothTurn;

    // Real Blender 5.3 Rigged Human Farmer Animation Mixer!
    const air = (f.z || 0) > 0.03;
    const locoName = air ? 'Jump' : (f.walking ? (f.sprinting ? 'Run' : 'Walk') : (fishing && fishing.active ? (fishing.phase === 'bite' ? 'Fish_Reel' : 'Fish_Idle') : 'Idle'));
    if (glbFarmerRig) {
      glbFarmerRig.update(dt, locoName, state.selectedTool || 'hand');
    } else {
      // Fallback articulated primitive pose while GLB finishes loading
      const ph = f.walkPhase || 0;
      const legSw = f.walking && !air ? Math.sin(ph) * 0.62 : 0;
      farmerParts.legL.hipJ.rotation.x = air ? -0.35 : legSw;
      farmerParts.legR.hipJ.rotation.x = air ? 0.28 : -legSw;
      farmerParts.legL.kneeJ.rotation.x = air ? 0.55 : (f.walking ? Math.max(0, -Math.sin(ph)) * 0.58 : 0);
      farmerParts.legR.kneeJ.rotation.x = air ? 0.25 : (f.walking ? Math.max(0, Math.sin(ph)) * 0.58 : 0);
      farmerParts.armL.shJ.rotation.x = air ? -0.5 : -legSw * 0.72;
      farmerParts.armL.elJ.rotation.x = f.walking ? -0.25 : -0.08;
      farmerParts.armR.shJ.rotation.x = f.swing > 0 ? -Math.sin(f.swing * Math.PI) * 1.55 : (fishing && fishing.active ? -1.05 : (air ? -0.45 : legSw * 0.65));
      farmerParts.armR.elJ.rotation.x = state.selectedTool !== 'hand' ? -0.42 : -0.1;
      const bob = f.walking && !air ? Math.abs(Math.sin(ph)) * 0.045 : Math.sin(animTime * 2.4) * 0.014;
      farmerParts.pelvis.position.y = 0.62 + bob;
      farmerParts.torso.rotation.x = f.walking ? 0.11 : 0.0;
      farmerParts.head.rotation.x = f.walking ? -0.06 : Math.sin(animTime * 1.3) * 0.03;
      Object.entries(farmerParts.tools).forEach(([k, m]) => { m.visible = state.selectedTool === k; });
      farmerParts.toolPivot.visible = state.selectedTool !== 'hand';
    }

    // Sync Remote Multiplayer Friend Avatars!
    if (FS.MP && FS.MP.getStatus() === 'online') {
      const remotes = FS.MP.getRemotePlayers();
      const alive = new Set();
      remotes.forEach(rp => {
        alive.add(rp.id);
        let entry = remotePlayerMeshes.get(rp.id);
        if (!entry) {
          const root = new THREE.Group();
          const rig = FS.Assets ? FS.Assets.createRiggedHuman(0.88, rp.color || '#4fa3d1') : null;
          if (rig) root.add(rig.model);
          else {
            const ch = buildRealisticCharacter({ shirt: rp.color || '#4fa3d1', pants: '#27435e', skin: '#c98d63', hair: '#1c1512', hat: '#e4bd62', hatStyle: 'straw' });
            root.add(ch.root);
          }
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.42, 20),
            new THREE.MeshBasicMaterial({ color: rp.color || '#4fa3d1', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
          );
          ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
          root.add(ring);
          root.position.set(gx(rp.x - 0.5), rp.z || 0, gz(rp.y - 0.5));
          scene.add(root);
          entry = { root, rig, name: rp.name, color: rp.color };
          remotePlayerMeshes.set(rp.id, entry);
        }
        entry.name = rp.name;
        entry.root.position.lerp(_vTip.set(gx(rp.x - 0.5), rp.z || 0, gz(rp.y - 0.5)), 1 - Math.exp(-10 * dt));
        entry.root.rotation.y += shortestAngleDiff(entry.root.rotation.y, rp.yaw || 0) * (1 - Math.exp(-10 * dt));
        if (entry.rig) entry.rig.update(dt, rp.anim || 'Idle', rp.tool || 'hand');
      });
      for (const [id, ent] of remotePlayerMeshes) {
        if (!alive.has(id)) { scene.remove(ent.root); remotePlayerMeshes.delete(id); }
      }
      // Send our own pose & animation smoothly over WebSocket
      FS.MP.sendPose(f, state.selectedTool, glbFarmerRig ? glbFarmerRig.getAnim() : locoName);
    } else if (remotePlayerMeshes.size > 0) {
      for (const [, ent] of remotePlayerMeshes) scene.remove(ent.root);
      remotePlayerMeshes.clear();
    }

    farmerParts.shadowDisc.position.set(fx, 0.02, fz);
    farmerParts.shadowDisc.scale.setScalar(Math.max(0.45, 1 - (f.z || 0) * 0.35));

    // Fishing bobber & line
    if (fishing && fishing.active && fishing.bobber) {
      bobberMesh.visible = true; fishingLine.visible = true;
      const bx = gx(fishing.bobber.x - 0.5), bz = gz(fishing.bobber.y - 0.5);
      const bobDip = fishing.phase === 'bite' ? Math.sin(animTime * 28) * 0.14 - 0.08 : Math.sin(animTime * 3.5) * 0.04;
      bobberMesh.position.set(bx, -0.02 + bobDip, bz);
      _vTip.set(fx + Math.sin(farmerGroup.rotation.y) * 1.0, 1.48 + (f.z || 0), fz + Math.cos(farmerGroup.rotation.y) * 1.0);
      const arr = fishingLine.geometry.attributes.position.array;
      arr[0] = _vTip.x; arr[1] = _vTip.y; arr[2] = _vTip.z;
      arr[3] = bx; arr[4] = bobberMesh.position.y + 0.05; arr[5] = bz;
      fishingLine.geometry.attributes.position.needsUpdate = true;
    } else {
      bobberMesh.visible = false; fishingLine.visible = false;
    }

    // Smooth exponentially-damped Camera Modes
    let desiredDist, desiredPitch;
    if (isTitle) {
      cam.yaw += dt * 0.07;
      _vTarget.set(2.0, 0.8, -1.0);
      desiredDist = 20.5; desiredPitch = 0.56;
    } else if (state.camMode === 'thirdperson') {
      _vTarget.set(fx, 1.2 + (f.z || 0) * 0.35, fz);
      desiredDist = renderSettings.thirdDist || cam.dist;
      desiredPitch = cam.pitch;
    } else if (state.camMode === 'free') {
      _vTarget.set(cam.freeOffset.x, 0.2, cam.freeOffset.z);
      desiredDist = cam.orbitDist;
      desiredPitch = cam.orbitPitch;
    } else {
      _vTarget.set(fx, 0.45, fz);
      desiredDist = cam.orbitDist;
      desiredPitch = cam.orbitPitch;
    }

    const damp = 1 - Math.exp(-9.5 * dt);
    cam.target.lerp(_vTarget, damp);
    _vCam.set(
      cam.target.x + Math.sin(cam.yaw) * Math.cos(desiredPitch) * desiredDist,
      Math.max(1.2, cam.target.y + Math.sin(desiredPitch) * desiredDist),
      cam.target.z + Math.cos(cam.yaw) * Math.cos(desiredPitch) * desiredDist
    );
    camera.position.lerp(_vCam, damp);
    camera.lookAt(cam.target);

    // Subtle dynamic sprint FOV kick
    const goalFov = f.walking && f.sprinting ? 54 : 50;
    if (Math.abs(camera.fov - goalFov) > 0.1) {
      camera.fov += (goalFov - camera.fov) * (1 - Math.exp(-7 * dt));
      camera.updateProjectionMatrix();
    }
  }

  function updateParticlesAndFloats(dt) {
    particles = particles.filter(p => {
      p.life -= dt; p.vel.y -= 7.5 * dt; p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
      if (p.life <= 0) { scene.remove(p.mesh); return false; }
      return true;
    });

    octx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    // Draw floating multiplayer friend nameplates (zero-GC pooled vector!)
    remotePlayerMeshes.forEach(ent => {
      _vProj.copy(ent.root.position); _vProj.y += 1.98; _vProj.project(camera);
      if (_vProj.z < 1) {
        const sx = (_vProj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-_vProj.y * 0.5 + 0.5) * window.innerHeight;
        const label = ent.name || 'Friend';
        octx.font = '800 12px "Plus Jakarta Sans", sans-serif';
        const tw = octx.measureText(label).width + 14;
        octx.fillStyle = 'rgba(44,29,17,0.85)';
        octx.strokeStyle = ent.color || '#f5cc66';
        octx.lineWidth = 1.5;
        octx.beginPath();
        octx.roundRect ? octx.roundRect(sx - tw / 2, sy - 11, tw, 22, 10) : octx.rect(sx - tw / 2, sy - 11, tw, 22);
        octx.fill(); octx.stroke();
        octx.fillStyle = '#ffe9b8'; octx.textAlign = 'center';
        octx.fillText(label, sx, sy + 4);
      }
    });
    floats = floats.filter(f => {
      f.life -= dt; f.pos.y += 1.05 * dt;
      _vProj.copy(f.pos).project(camera);
      if (_vProj.z < 1) {
        const sx = (_vProj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-_vProj.y * 0.5 + 0.5) * window.innerHeight;
        octx.globalAlpha = Math.min(1, f.life / 0.45);
        octx.font = '700 14px "Plus Jakarta Sans", sans-serif'; octx.textAlign = 'center';
        octx.fillStyle = 'rgba(0,0,0,0.7)'; octx.fillText(f.text, sx + 1.5, sy + 1.5);
        octx.fillStyle = f.color; octx.fillText(f.text, sx, sy);
      }
      return f.life > 0;
    });
    octx.globalAlpha = 1;
  }

  function spawnBurst(tx, ty, color = '#f2be42', count = 10) {
    const cx = gx(tx), cz = gz(ty);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), new THREE.MeshBasicMaterial({ color }));
      m.position.set(cx, 0.45, cz);
      const a = Math.random() * Math.PI * 2, spd = 1.1 + Math.random() * 2.4;
      scene.add(m);
      particles.push({ mesh: m, vel: new THREE.Vector3(Math.cos(a) * spd, 2.2 + Math.random() * 2.6, Math.sin(a) * spd), life: 0.55 + Math.random() * 0.35, maxLife: 0.9 });
    }
  }
  function spawnFloat(tx, ty, text, color = '#ffe08a') {
    if (!renderSettings.showFloats) return;
    floats.push({ pos: new THREE.Vector3(gx(tx), 1.45, gz(ty)), text, color, life: 1.4 });
  }
  function screenToTile(sx, sy) {
    if (!camera) return null;
    _ndc.set((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(_ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, _vHit)) return null;
    const tx = Math.floor(_vHit.x + HALF_W), ty = Math.floor(_vHit.z + HALF_H);
    return W.inBounds(tx, ty) ? { x: tx, y: ty } : null;
  }
  function applySettings(s) {
    renderSettings = Object.assign(renderSettings, s || {});
    if (typeof s.thirdDist === 'number') cam.dist = s.thirdDist;
    if (!renderer) return;
    const q = renderSettings.quality;
    const maxDpr = q === 'low' ? 1.0 : q === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(maxDpr);
    renderer.shadowMap.enabled = q !== 'low';
    sunLight.castShadow = q !== 'low';
    if (seasonPoints) seasonPoints.visible = q !== 'low';
    resize();
  }

  function render(state, dt, isTitle = false, fishing = null) {
    if (!renderer) return;
    animTime += dt;
    tryUpgradeStaticModels();
    syncDynamicMeshes(state, W.getSeason(state));
    syncLens(state);
    updateAtmosphere(state, dt);
    updateFarmerAndCamera(state, dt, isTitle, fishing);

    for (const [, g] of cropMeshes) {
      g.rotation.z = Math.sin(animTime * 2.1 + g.position.x + g.position.z) * 0.05;
      g.traverse(o => { if (o.userData.isGem) { o.rotation.y += dt * 2.8; o.position.y = 0.96 + Math.sin(animTime * 4) * 0.08; } });
    }

    if (hoverTile && !isTitle) {
      cursorGroup.visible = true; cursorGroup.position.set(gx(hoverTile.x), 0.02, gz(hoverTile.y));
      while (previewAuraGroup.children.length) previewAuraGroup.remove(previewAuraGroup.children[0]);
      if (['sprinkler', 'scarecrow', 'hive'].includes(state.placingBuild)) {
        const geo = state.placingBuild === 'hive' ? new THREE.CircleGeometry(2.55, 28) : new THREE.PlaneGeometry(state.placingBuild === 'sprinkler' ? 3 : 5, state.placingBuild === 'sprinkler' ? 3 : 5);
        const pl = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: state.placingBuild === 'sprinkler' ? '#38bdf8' : '#facc15', transparent: true, opacity: 0.22, depthWrite: false }));
        pl.rotation.x = -Math.PI / 2; pl.position.set(gx(hoverTile.x), 0.06, gz(hoverTile.y));
        previewAuraGroup.add(pl);
      }
    } else {
      cursorGroup.visible = false;
      while (previewAuraGroup.children.length) previewAuraGroup.remove(previewAuraGroup.children[0]);
    }

    renderer.render(scene, camera);
    updateParticlesAndFloats(dt);
  }

  return {
    init, resize, render, screenToTile, spawnBurst, spawnFloat, applySettings,
    playFarmerAction: (animName, dur = 0.85) => { if (glbFarmerRig) glbFarmerRig.play(animName, 0.12, dur); },
    getFarmerAnim: () => glbFarmerRig ? glbFarmerRig.getAnim() : 'Idle',
    setHover: (t) => { hoverTile = t; },
    getCamera: () => cam,
    orbitBy: (dyaw, dpitch = 0) => {
      cam.yaw += dyaw;
      cam.pitch = W.clamp(cam.pitch + dpitch, 0.18, 1.05);
      cam.orbitPitch = W.clamp(cam.orbitPitch + dpitch, 0.35, 1.38);
    },
    zoomBy: (factor) => {
      cam.dist = W.clamp(cam.dist / factor, 4.4, 14.0);
      renderSettings.thirdDist = cam.dist;
      cam.orbitDist = W.clamp(cam.orbitDist / factor, 8.5, 28.0);
    },
    resetCamera: () => { cam.yaw = Math.PI; cam.pitch = 0.42; cam.dist = 6.8; renderSettings.thirdDist = 6.8; cam.orbitDist = 16.5; cam.orbitPitch = 0.85; cam.freeOffset.set(0, 0, 0); },
    panFree: (dx, dz) => { cam.freeOffset.x = W.clamp(cam.freeOffset.x + dx, -14, 14); cam.freeOffset.z = W.clamp(cam.freeOffset.z + dz, -10, 10); }
  };
})();
