window.FS = window.FS || {};

/**
 * Kampong Harvest — Blender 5.3 GLB Asset Loader & Animation Rig Manager
 * Loads all exported realistic `.glb` models from `public/models/` and provides
 * cloned rigged humans (`THREE.SkeletonUtils.clone`), `AnimationMixer` controllers,
 * `ToolSocket_R` bone attachments, and static/animated world props!
 */
FS.Assets = (function () {
  const MODELS = [
    'farmer_human',
    'khmer_stilt_house', 'village_market', 'rice_mill_windmill',
    'preserve_vat', 'cheese_press', 'composter', 'solar_array',
    'greenhouse', 'scarecrow', 'apiary_hive', 'sprinkler',
    'spirit_house', 'village_well', 'khmer_temple_gate', 'wooden_bridge',
    'tool_hoe', 'tool_watering_can', 'tool_scythe', 'tool_fishing_rod', 'tool_seed_basket',
    'sugar_palm', 'banana_tree', 'rice_crop', 'lotus_flower',
    'cow', 'chicken', 'sheep', 'boat_sampan'
  ];

  const cache = new Map(); // name -> gltf { scene, animations }
  let ready = false;
  let loadedCount = 0;
  let listeners = [];

  function prepObject(obj) {
    obj.traverse(node => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach(mt => {
            if (mt.transparent && mt.opacity < 0.99) {
              mt.depthWrite = false;
            }
          });
        }
      }
    });
    return obj;
  }

  function loadAll() {
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) {
      console.warn('[Assets] GLTFLoader not available.');
      return;
    }
    const loader = new THREE.GLTFLoader();
    MODELS.forEach(name => {
      loader.load(
        `models/${name}.glb`,
        (gltf) => {
          prepObject(gltf.scene);
          cache.set(name, gltf);
          loadedCount++;
          listeners.forEach(fn => fn(name, gltf, loadedCount, MODELS.length));
          if (loadedCount === MODELS.length) ready = true;
        },
        undefined,
        () => {
          loadedCount++;
        }
      );
    });
  }

  function get(name) {
    return cache.get(name) || null;
  }

  function clone(name, scale = 1.0) {
    const g = cache.get(name);
    if (!g) return null;
    const cloned = g.scene.clone(true);
    cloned.scale.setScalar(scale);
    prepObject(cloned);
    return cloned;
  }

  /**
   * Instantiates a rigged human Cambodian farmer with all 14 animations & ToolSocket_R!
   */
  function createRiggedHuman(scale = 0.88, tintShirtHex = null) {
    const g = cache.get('farmer_human');
    if (!g || !THREE.SkeletonUtils) return null;
    const model = THREE.SkeletonUtils.clone(g.scene);
    model.scale.setScalar(scale);

    // Optional per-player shirt tint for multiplayer friends!
    if (tintShirtHex) {
      model.traverse(node => {
        if (node.isMesh && node.name && node.name.includes('Shirt')) {
          node.material = node.material.clone();
          node.material.color = new THREE.Color(tintShirtHex);
        }
      });
    }
    prepObject(model);

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    (g.animations || []).forEach(clip => {
      const act = mixer.clipAction(clip);
      const isLoop = ['Idle', 'Walk', 'Run', 'Water', 'Fish_Idle', 'Fish_Reel', 'Sit'].includes(clip.name);
      act.setLoop(isLoop ? THREE.LoopRepeat : THREE.LoopOnce, isLoop ? Infinity : 1);
      act.clampWhenFinished = !isLoop;
      actions[clip.name] = act;
    });

    // Find ToolSocket_R bone for real Blender tool attachments!
    let toolSocket = null;
    model.traverse(n => {
      if (n.isBone && n.name === 'ToolSocket_R') toolSocket = n;
    });

    let toolPivot = null;
    const tools = {};
    if (toolSocket) {
      toolPivot = new THREE.Group();
      // Slight rotation to seat handles naturally inside closed right hand
      toolPivot.rotation.set(0.15, 0, 0);
      toolSocket.add(toolPivot);

      const map = {
        hoe: 'tool_hoe',
        water: 'tool_watering_can',
        scythe: 'tool_scythe',
        rod: 'tool_fishing_rod',
        compost: 'tool_seed_basket',
        seed: 'tool_seed_basket'
      };
      Object.entries(map).forEach(([k, mname]) => {
        const tm = clone(mname, 1.0);
        if (tm) {
          tm.visible = false;
          toolPivot.add(tm);
          tools[k] = tm;
        }
      });
    }

    let currentName = null;
    let oneShotTimer = 0;

    function play(name, fade = 0.16, oneShotDur = 0) {
      const next = actions[name] || actions['Idle'];
      if (!next) return;
      if (oneShotDur > 0) oneShotTimer = oneShotDur;
      if (currentName === name && oneShotDur === 0) return;
      if (currentName && actions[currentName] && actions[currentName] !== next) {
        actions[currentName].fadeOut(fade);
      }
      next.reset().fadeIn(fade).play();
      currentName = name;
    }

    function update(dt, locoName = 'Idle', activeTool = 'hand') {
      if (oneShotTimer > 0) {
        oneShotTimer = Math.max(0, oneShotTimer - dt);
        if (oneShotTimer === 0 && locoName) {
          play(locoName, 0.18);
        }
      } else if (locoName) {
        play(locoName, 0.16);
      }
      mixer.update(dt);
      Object.entries(tools).forEach(([k, m]) => { m.visible = (k === activeTool); });
      if (toolPivot) toolPivot.visible = (activeTool !== 'hand');
    }

    play('Idle', 0.01);
    return { model, mixer, actions, tools, play, update, getAnim: () => currentName || 'Idle' };
  }

  return {
    loadAll, get, clone, createRiggedHuman,
    isReady: () => ready,
    onLoaded: (fn) => listeners.push(fn),
    getProgress: () => ({ loaded: loadedCount, total: MODELS.length })
  };
})();
