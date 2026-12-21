window.FS = window.FS || {};

FS.Renderer = (function () {
  const C = FS.CONFIG;
  const W = FS.World;

  let canvas, ctx;
  let cam = { x: C.MAP_W * C.TILE / 2, y: C.MAP_H * C.TILE / 2, zoom: 1 };
  let hoverTile = null;
  let particles = [];
  let floats = [];
  let bees = [];
  let raindrops = [];
  let fireflies = [];
  let clouds = [];
  let animTime = 0;

  // Initialize ambient layers
  function initAmbient() {
    clouds = Array.from({ length: 6 }, (_, i) => ({
      x: i * 260, y: 80 + (i % 3) * 230, r: 90 + (i % 3) * 45, spd: 8 + (i % 2) * 5
    }));
    fireflies = Array.from({ length: 22 }, () => ({
      x: Math.random() * C.MAP_W * C.TILE,
      y: Math.random() * C.MAP_H * C.TILE,
      p: Math.random() * Math.PI * 2,
      s: 0.4 + Math.random() * 0.6
    }));
    raindrops = Array.from({ length: 130 }, () => ({
      x: Math.random() * 1600, y: Math.random() * 900, l: 12 + Math.random() * 10
    }));
    bees = Array.from({ length: 7 }, (_, i) => ({
      x: (10 + Math.random() * 2) * C.TILE,
      y: (6.5 + Math.random() * 2) * C.TILE,
      tx: 7 * C.TILE, ty: 5.5 * C.TILE,
      p: i * 1.1, wait: 0
    }));
  }

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    initAmbient();
    resize();
  }

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Compute ideal zoom so the full farm sits comfortably framed
    const zx = w / (C.MAP_W * C.TILE);
    const zy = h / (C.MAP_H * C.TILE);
    const fit = Math.min(zx, zy) * 1.03;
    if (!cam.userZoomed) {
      cam.zoom = Math.max(0.72, Math.min(1.38, fit));
    }
  }

  function setHover(tileCoord) { hoverTile = tileCoord; }
  function getCamera() { return cam; }
  function zoomBy(factor) {
    cam.userZoomed = true;
    cam.zoom = Math.max(0.65, Math.min(2.1, cam.zoom * factor));
  }
  function screenToWorld(sx, sy) {
    const w = window.innerWidth, h = window.innerHeight;
    return {
      x: (sx - w / 2) / cam.zoom + cam.x,
      y: (sy - h / 2) / cam.zoom + cam.y
    };
  }
  function screenToTile(sx, sy) {
    const pt = screenToWorld(sx, sy);
    const tx = Math.floor(pt.x / C.TILE), ty = Math.floor(pt.y / C.TILE);
    return W.inBounds(tx, ty) ? { x: tx, y: ty } : null;
  }

  function spawnBurst(tx, ty, color, count = 10, kind = 'dot') {
    const cx = (tx + 0.5) * C.TILE, cy = (ty + 0.5) * C.TILE;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 68;
      particles.push({
        x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - (kind === 'heart' ? 40 : 25),
        life: 0.55 + Math.random() * 0.45, maxLife: 1.0,
        color, size: 3 + Math.random() * 3.5, kind
      });
    }
  }

  function spawnFloat(tx, ty, text, color = '#ffe08a') {
    floats.push({
      x: (tx + 0.5) * C.TILE, y: (ty + 0.25) * C.TILE,
      text, color, life: 1.25, maxLife: 1.25
    });
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawTerrain(state, season) {
    const T = C.TILE;
    for (let y = 0; y < C.MAP_H; y++) {
      for (let x = 0; x < C.MAP_W; x++) {
        const t = state.tiles[y][x];
        const px = x * T, py = y * T;
        const alt = (x + y) % 2 === 0;

        if (t.base === 'water' || t.base === 'dock') {
          const wave = Math.sin(animTime * 2.1 + x * 0.9 + y * 0.7) * 6;
          const grad = ctx.createLinearGradient(px, py, px + T, py + T);
          grad.addColorStop(0, '#3e8aa8');
          grad.addColorStop(1, '#2b6f8c');
          ctx.fillStyle = grad;
          ctx.fillRect(px, py, T + 0.5, T + 0.5);
          // Subtle bank rim on edges bordering land
          ctx.fillStyle = 'rgba(220,245,255,0.22)';
          ctx.fillRect(px + 10 + wave * 0.4, py + 18, 18, 2.2);
          ctx.fillRect(px + 26 - wave * 0.3, py + 40, 14, 2);
          if ((x === 16 && y === 9) || (x === 17 && y === 8) || (x === 16 && y === 10)) {
            // Lilypad
            ctx.fillStyle = '#4f9959';
            ctx.beginPath();
            ctx.arc(px + 28, py + 32, 10, 0.25, Math.PI * 2 - 0.25);
            ctx.lineTo(px + 28, py + 32);
            ctx.closePath();
            ctx.fill();
            if (x === 16 && y === 9) {
              ctx.fillStyle = '#f9a8d4';
              ctx.beginPath();
              ctx.arc(px + 29, py + 29, 3.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          if (t.base === 'dock') {
            ctx.fillStyle = '#8b5e3c';
            ctx.fillRect(px, py + 8, T, T - 16);
            ctx.strokeStyle = '#5c3c24';
            ctx.lineWidth = 2;
            for (let s = 8; s < T; s += 12) {
              ctx.beginPath();
              ctx.moveTo(px + s, py + 8);
              ctx.lineTo(px + s, py + T - 8);
              ctx.stroke();
            }
            ctx.fillStyle = '#4d321d';
            ctx.fillRect(px + T - 6, py + 4, 6, 8);
            ctx.fillRect(px + T - 6, py + T - 12, 6, 8);
          }
          continue;
        }

        // Base meadow grass
        ctx.fillStyle = alt ? season.grass : season.grassAlt;
        ctx.fillRect(px, py, T + 0.5, T + 0.5);

        // Subtle tufted texture dots
        if (((x * 13 + y * 29) % 5) === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(px + 14, py + 20, 4, 2);
          ctx.fillRect(px + 34, py + 42, 3, 2);
        }

        if (t.base === 'path') {
          ctx.fillStyle = '#cbb792';
          roundedRect(px + 3, py + 3, T - 6, T - 6, 10);
          ctx.fill();
          ctx.fillStyle = '#d9c8a8';
          roundedRect(px + 7, py + 7, 22, 18, 6); ctx.fill();
          roundedRect(px + 32, py + 8, 19, 20, 6); ctx.fill();
          roundedRect(px + 9, py + 29, 20, 21, 6); ctx.fill();
          roundedRect(px + 32, py + 32, 20, 18, 6); ctx.fill();
        }

        // Wildflowers
        if (t.wildflower && !t.tilled && !t.struct && !t.tree && t.base === 'grass') {
          const sw = Math.sin(animTime * 2 + x + y) * 1.5;
          ctx.fillStyle = t.wildflower;
          [[16, 18], [40, 26], [24, 44]].forEach(([ox, oy]) => {
            ctx.beginPath();
            ctx.arc(px + ox + sw, py + oy, 3, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.fillStyle = '#f5b822';
          ctx.beginPath();
          ctx.arc(px + 16 + sw, py + 18, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tilled Soil Plot
        if (t.tilled) {
          const moist = t.moisture / 100;
          const baseR = Math.round(138 - moist * 58);
          const baseG = Math.round(98 - moist * 42);
          const baseB = Math.round(62 - moist * 28);
          ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
          roundedRect(px + 3, py + 3, T - 6, T - 6, 9);
          ctx.fill();
          ctx.strokeStyle = 'rgba(40,24,12,0.32)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Plowed furrows
          ctx.fillStyle = `rgba(38,22,10,${0.18 + moist * 0.14})`;
          for (let f = 13; f < T - 10; f += 11) {
            roundedRect(px + 9, py + f, T - 18, 4, 2);
            ctx.fill();
          }

          // Compost mulch speckles
          if (t.mulched > 0) {
            ctx.fillStyle = 'rgba(218,176,102,0.45)';
            ctx.fillRect(px + 12, py + 10, 6, 2);
            ctx.fillRect(px + 35, py + 22, 7, 2);
            ctx.fillRect(px + 20, py + 39, 6, 2);
            ctx.fillRect(px + 41, py + 45, 5, 2);
          }

          // Subtle shimmering dew if very wet
          if (moist > 0.72) {
            ctx.fillStyle = 'rgba(130,210,255,0.14)';
            roundedRect(px + 5, py + 5, T - 10, T - 10, 8);
            ctx.fill();
          }
        }

        // Glasshouse base floor trim
        if (t.greenhouse) {
          ctx.fillStyle = 'rgba(175, 238, 245, 0.18)';
          roundedRect(px + 1, py + 1, T - 2, T - 2, 6);
          ctx.fill();
          ctx.strokeStyle = 'rgba(220, 250, 255, 0.78)';
          ctx.lineWidth = 2.5;
          roundedRect(px + 2, py + 2, T - 4, T - 4, 6);
          ctx.stroke();
        }
      }
    }

    // Swimming Duck in the pond
    const dx = (16.7 + Math.sin(animTime * 0.45) * 1.1) * T;
    const dy = (9.1 + Math.cos(animTime * 0.6) * 0.75) * T;
    ctx.strokeStyle = 'rgba(220,248,255,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(dx, dy + 3, 12 + Math.sin(animTime * 3) * 2, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.ellipse(dx, dy, 8, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d6e49';
    ctx.beginPath();
    ctx.arc(dx + 6, dy - 4, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5a623';
    ctx.beginPath();
    ctx.moveTo(dx + 9.5, dy - 4);
    ctx.lineTo(dx + 14, dy - 3);
    ctx.lineTo(dx + 9.5, dy - 1.5);
    ctx.fill();
  }

  function drawLensOverlays(state) {
    if (state.lens === 'normal') return;
    const T = C.TILE;

    if (state.lens === 'moisture') {
      for (let y = 0; y < C.MAP_H; y++) {
        for (let x = 0; x < C.MAP_W; x++) {
          const t = state.tiles[y][x];
          if (!t.tilled) continue;
          const m = t.moisture / 100;
          const col = m > 0.65 ? `rgba(56,189,248,${0.48})` : m > 0.35 ? `rgba(250,204,21,${0.42})` : `rgba(248,113,113,${0.5})`;
          ctx.fillStyle = col;
          roundedRect(x * T + 4, y * T + 4, T - 8, T - 8, 8);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(t.moisture)}%`, x * T + T / 2, y * T + T / 2 + 4);
        }
      }
    }

    if (state.lens === 'npk') {
      for (let y = 0; y < C.MAP_H; y++) {
        for (let x = 0; x < C.MAP_W; x++) {
          const t = state.tiles[y][x];
          if (!t.tilled) continue;
          const score = W.getSoilScore(t, t.crop ? C.CROPS[t.crop.id] : null);
          ctx.fillStyle = 'rgba(14,22,16,0.68)';
          roundedRect(x * T + 4, y * T + 4, T - 8, T - 8, 8);
          ctx.fill();
          // N-P-K vertical mini bars
          const bars = [
            { v: t.n, c: '#63c476', l: 'N' },
            { v: t.p, c: '#f2be42', l: 'P' },
            { v: t.k, c: '#a78bfa', l: 'K' }
          ];
          bars.forEach((b, i) => {
            const bx = x * T + 11 + i * 14;
            const by = y * T + 12;
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(bx, by, 10, 26);
            const h = Math.round((b.v / 100) * 26);
            ctx.fillStyle = b.c;
            ctx.fillRect(bx, by + (26 - h), 10, h);
            ctx.fillStyle = '#f7f1de';
            ctx.font = '700 8px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(b.l, bx + 5, y * T + 47);
          });
          ctx.fillStyle = score >= 75 ? '#86efac' : score >= 50 ? '#fde047' : '#fca5a5';
          ctx.font = '700 9px sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(score + '%', x * T + T - 7, y * T + 13);
        }
      }
    }

    if (state.lens === 'aura') {
      for (let y = 0; y < C.MAP_H; y++) {
        for (let x = 0; x < C.MAP_W; x++) {
          const t = state.tiles[y][x];
          if (!t.struct) continue;
          const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
          if (t.struct.id === 'sprinkler') {
            ctx.fillStyle = 'rgba(56,189,248,0.18)';
            ctx.strokeStyle = 'rgba(56,189,248,0.85)';
            ctx.lineWidth = 2;
            ctx.fillRect((x - 1) * T + 2, (y - 1) * T + 2, T * 3 - 4, T * 3 - 4);
            ctx.strokeRect((x - 1) * T + 2, (y - 1) * T + 2, T * 3 - 4, T * 3 - 4);
          } else if (t.struct.id === 'scarecrow') {
            ctx.fillStyle = 'rgba(242,190,66,0.10)';
            ctx.strokeStyle = 'rgba(242,190,66,0.75)';
            ctx.setLineDash([6, 4]);
            ctx.lineWidth = 2;
            ctx.strokeRect((x - 2) * T + 3, (y - 2) * T + 3, T * 5 - 6, T * 5 - 6);
            ctx.fillRect((x - 2) * T + 3, (y - 2) * T + 3, T * 5 - 6, T * 5 - 6);
            ctx.setLineDash([]);
          } else if (t.struct.id === 'hive') {
            ctx.fillStyle = 'rgba(250,204,21,0.15)';
            ctx.strokeStyle = 'rgba(250,204,21,0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, T * 2.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }
    }
  }

  function drawCrop(tile, px, py) {
    const T = C.TILE;
    const c = tile.crop;
    const def = C.CROPS[c.id];
    const p = c.progress;
    const cx = px + T / 2, by = py + T - 14;
    const sway = Math.sin(animTime * 2.4 + tile.x * 0.8 + tile.y * 0.5) * (2.2 * p);

    if (p < 0.25) {
      // Seed mounds
      ctx.fillStyle = '#d8b77e';
      [-10, 0, 10].forEach((ox, i) => {
        ctx.beginPath();
        ctx.arc(cx + ox, by - (i === 1 ? 6 : 2), 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
      return;
    }

    if (p < 0.55) {
      // Tender green sprout
      ctx.strokeStyle = '#3b8c47';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, by);
      ctx.quadraticCurveTo(cx + sway, by - 10, cx + sway, by - 18);
      ctx.stroke();
      ctx.fillStyle = '#68c263';
      ctx.beginPath(); ctx.ellipse(cx + sway - 7, by - 16, 7, 4, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + sway + 7, by - 14, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
      return;
    }

    // Lush foliage + fruit/bloom when ripe
    const scale = 0.72 + p * 0.34;
    ctx.save();
    ctx.translate(cx + sway, by);
    ctx.scale(scale, scale);

    if (c.id === 'wheat') {
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = p >= 1 ? '#e0b83d' : '#73ad4c';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(i * 6, 0);
        ctx.quadraticCurveTo(i * 7, -18, i * 8 + sway * 0.5, -34);
        ctx.stroke();
        if (p >= 0.8) {
          ctx.fillStyle = p >= 1 ? '#f5cf53' : '#a7c957';
          ctx.beginPath();
          ctx.ellipse(i * 8 + sway * 0.5, -34, 4, 9, 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (c.id === 'sunflower') {
      ctx.strokeStyle = '#3e7f38'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
      ctx.fillStyle = '#4da14c';
      ctx.beginPath(); ctx.ellipse(-10, -16, 9, 5, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(10, -18, 9, 5, 0.5, 0, Math.PI * 2); ctx.fill();
      if (p >= 0.7) {
        ctx.fillStyle = '#facc15';
        for (let a = 0; a < 10; a++) {
          const ang = (a / 10) * Math.PI * 2 + animTime * 0.2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(ang) * 11, -36 + Math.sin(ang) * 11, 5.5, 3.2, ang, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#5c3416';
        ctx.beginPath(); ctx.arc(0, -36, 7.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (c.id === 'lavender') {
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = '#689378'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(i * 5, 0); ctx.lineTo(i * 6.5, -28); ctx.stroke();
        ctx.fillStyle = p >= 1 ? '#9d76eb' : '#8d6ebd';
        for (let b = 0; b < 3; b++) {
          ctx.beginPath(); ctx.arc(i * 6.5, -20 - b * 5.5, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (c.id === 'pumpkin') {
      ctx.fillStyle = '#3f7337';
      ctx.beginPath(); ctx.ellipse(-11, -8, 10, 6, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(11, -8, 10, 6, 0.3, 0, Math.PI * 2); ctx.fill();
      if (p >= 0.7) {
        ctx.fillStyle = '#eb7d25';
        ctx.beginPath(); ctx.ellipse(0, -10, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#bf5613'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, -10, 6, 11, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#4a6b31'; ctx.fillRect(-2, -25, 4, 6);
      }
    } else if (c.id === 'clover') {
      ctx.fillStyle = '#449956';
      [[-8, -10], [8, -10], [0, -18]].forEach(([ox, oy]) => {
        ctx.beginPath(); ctx.arc(ox, oy, 7.5, 0, Math.PI * 2); ctx.fill();
      });
      if (p >= 0.8) {
        ctx.fillStyle = '#e05883';
        ctx.beginPath(); ctx.arc(-4, -20, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(7, -14, 4, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // Bush crops: Strawberry, Tomato, Carrot, Starlight Berry
      ctx.fillStyle = def.leaf;
      [[-9, -12], [9, -12], [0, -20], [-6, -22], [6, -22]].forEach(([ox, oy]) => {
        ctx.beginPath(); ctx.arc(ox, oy, 8.5, 0, Math.PI * 2); ctx.fill();
      });
      if (p >= 0.8) {
        ctx.fillStyle = def.color;
        if (c.id === 'carrot') {
          ctx.beginPath();
          ctx.moveTo(-6, -2); ctx.lineTo(6, -2); ctx.lineTo(0, -14); ctx.fill();
          ctx.fillStyle = '#53b852';
          ctx.fillRect(-2, -24, 4, 12);
        } else {
          [[-7, -12], [6, -15], [0, -24]].forEach(([ox, oy]) => {
            ctx.beginPath(); ctx.arc(ox, oy, 4.6, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.beginPath(); ctx.arc(ox - 1.5, oy - 1.5, 1.4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = def.color;
          });
        }
      }
    }
    ctx.restore();

    // Gentle golden sparkle bob when ready to harvest!
    if (p >= 1) {
      const pulse = 0.6 + Math.sin(animTime * 4.5 + tile.x + tile.y) * 0.4;
      ctx.fillStyle = `rgba(255,232,125,${pulse})`;
      ctx.beginPath();
      ctx.arc(cx + 12, py + 12 + Math.sin(animTime * 3.5 + tile.x) * 2.5, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + 12, py + 12 + Math.sin(animTime * 3.5 + tile.x) * 2.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dry warning droplet
    if (tile.moisture < 24 && p < 1) {
      const by2 = py + 10 + Math.sin(animTime * 5) * 2;
      ctx.fillStyle = '#6cc5f0';
      ctx.beginPath();
      ctx.moveTo(cx, by2 - 6);
      ctx.quadraticCurveTo(cx + 6, by2 + 3, cx, by2 + 6);
      ctx.quadraticCurveTo(cx - 6, by2 + 3, cx, by2 - 6);
      ctx.fill();
    }
  }

  function drawStructure(tile, px, py) {
    const T = C.TILE;
    const s = tile.struct;
    const cx = px + T / 2, cy = py + T / 2;

    if (s.id === 'sprinkler') {
      ctx.fillStyle = '#334155';
      roundedRect(cx - 10, cy - 10, 20, 20, 6); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
      // Animated delicate mist arc
      ctx.strokeStyle = `rgba(140,225,255,${0.25 + 0.25 * Math.sin(animTime * 4)})`;
      ctx.lineWidth = 2;
      const r = 10 + ((animTime * 18) % 16);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    } else if (s.id === 'hive') {
      // Wooden stand + golden stacked skep hive
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(cx - 14, cy + 12, 28, 8);
      ctx.fillStyle = '#e6aa2e';
      roundedRect(cx - 15, cy - 14, 30, 27, 10); ctx.fill();
      ctx.strokeStyle = '#9c6c15'; ctx.lineWidth = 2;
      for (let ry = -6; ry <= 6; ry += 7) {
        ctx.beginPath(); ctx.moveTo(cx - 14, cy + ry); ctx.lineTo(cx + 14, cy + ry); ctx.stroke();
      }
      ctx.fillStyle = '#3d2810';
      ctx.beginPath(); ctx.arc(cx, cy + 4, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (s.id === 'scarecrow') {
      ctx.fillStyle = '#734b28'; ctx.fillRect(cx - 3, cy - 18, 6, 36);
      ctx.fillRect(cx - 18, cy - 6, 36, 5);
      ctx.fillStyle = '#5c9159';
      roundedRect(cx - 11, cy - 8, 22, 18, 4); ctx.fill();
      ctx.fillStyle = '#e6d3a3';
      ctx.beginPath(); ctx.arc(cx, cy - 15, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9a441';
      ctx.beginPath(); ctx.ellipse(cx, cy - 20, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy - 22, 7, Math.PI, 0); ctx.fill();
    } else if (s.id === 'solar') {
      ctx.fillStyle = '#3a4a57'; ctx.fillRect(cx - 4, cy + 8, 8, 12);
      ctx.fillStyle = '#1d4f8a';
      roundedRect(cx - 21, cy - 16, 42, 26, 4); ctx.fill();
      ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 16); ctx.lineTo(cx - 7, cy + 10);
      ctx.moveTo(cx + 7, cy - 16); ctx.lineTo(cx + 7, cy + 10);
      ctx.moveTo(cx - 21, cy - 3); ctx.lineTo(cx + 21, cy - 3);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(cx - 17, cy - 12, 10, 20);
    } else if (s.id === 'windmill') {
      // Stone tower base
      ctx.fillStyle = '#d8cfb8';
      ctx.beginPath();
      ctx.moveTo(cx - 18, py + T - 4);
      ctx.lineTo(cx - 12, py + 12);
      ctx.lineTo(cx + 12, py + 12);
      ctx.lineTo(cx + 18, py + T - 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a34832';
      ctx.beginPath(); ctx.arc(cx, py + 12, 13, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#4a3520'; ctx.fillRect(cx - 5, py + T - 18, 10, 14);
      // Rotating wooden sails
      ctx.save();
      ctx.translate(cx, py + 12);
      ctx.rotate(animTime * 1.15);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#6e4726'; ctx.fillRect(-2, -30, 4, 28);
        ctx.fillStyle = '#fff5db'; ctx.fillRect(2, -28, 9, 20);
      }
      ctx.restore();
      ctx.fillStyle = '#f2be42';
      ctx.beginPath(); ctx.arc(cx, py + 12, 4, 0, Math.PI * 2); ctx.fill();
    } else if (s.id === 'vat') {
      ctx.fillStyle = '#734a28';
      roundedRect(cx - 16, cy - 12, 32, 30, 9); ctx.fill();
      ctx.strokeStyle = '#d9b372'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 16, cy - 2); ctx.lineTo(cx + 16, cy - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 16, cy + 10); ctx.lineTo(cx + 16, cy + 10); ctx.stroke();
      ctx.fillStyle = '#a83c54';
      ctx.beginPath(); ctx.ellipse(cx, cy - 11, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (s.id === 'cheese') {
      ctx.fillStyle = '#b5936b';
      roundedRect(cx - 16, cy - 12, 32, 28, 6); ctx.fill();
      ctx.fillStyle = '#f2cb52';
      roundedRect(cx - 12, cy - 4, 24, 14, 4); ctx.fill();
      ctx.fillStyle = '#5a626b';
      ctx.fillRect(cx - 18, cy - 16, 36, 6);
    } else if (s.id === 'composter') {
      ctx.fillStyle = '#5c3c24';
      roundedRect(cx - 17, cy - 11, 34, 29, 7); ctx.fill();
      ctx.fillStyle = '#4f8543';
      ctx.beginPath(); ctx.ellipse(cx, cy - 10, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8ad177';
      ctx.font = '700 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('♻', cx, cy + 8);
    }

    // Floating Ready Bubble!
    if (s.ready) {
      const def = C.ITEMS[s.ready.itemId];
      const bob = Math.sin(animTime * 4) * 3;
      ctx.fillStyle = '#fff9e6';
      ctx.strokeStyle = '#f2be42'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, py - 8 + bob, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(def ? def.icon : '✨', cx, py - 7 + bob);
      ctx.textBaseline = 'alphabetic';
    } else if (s.job) {
      const pct = Math.min(1, s.job.elapsed / s.job.hours);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundedRect(px + 10, py + 4, T - 20, 6, 3); ctx.fill();
      ctx.fillStyle = '#f2be42';
      roundedRect(px + 10, py + 4, (T - 20) * pct, 6, 3); ctx.fill();
    }
  }

  function drawBuildings(state) {
    const T = C.TILE;

    // 1. Homestead Cottage (x: 1..3, y: 1..2)
    const hx = 1 * T, hy = 1 * T, hw = 3 * T, hh = 2 * T;
    // Ground shadow
    ctx.fillStyle = 'rgba(18,30,16,0.28)';
    roundedRect(hx - 4, hy + 12, hw + 14, hh + 4, 16); ctx.fill();
    // Warm timber walls
    ctx.fillStyle = '#f0e2c4';
    roundedRect(hx + 6, hy + 34, hw - 12, hh - 30, 8); ctx.fill();
    // Door
    ctx.fillStyle = '#804c2a';
    roundedRect(hx + hw / 2 - 15, hy + hh - 38, 30, 42, 6); ctx.fill();
    ctx.fillStyle = '#f2be42'; ctx.beginPath(); ctx.arc(hx + hw / 2 + 8, hy + hh - 16, 3, 0, Math.PI * 2); ctx.fill();
    // Glowing windows
    const dusk = state.timeMin > 17.5 * 60 || state.timeMin < 6.7 * 60;
    ctx.fillStyle = dusk ? '#ffe07d' : '#7ac2db';
    roundedRect(hx + 22, hy + hh - 34, 24, 22, 4); ctx.fill();
    roundedRect(hx + hw - 46, hy + hh - 34, 24, 22, 4); ctx.fill();
    ctx.strokeStyle = '#6e4526'; ctx.lineWidth = 2.5;
    roundedRect(hx + 22, hy + hh - 34, 24, 22, 4); ctx.stroke();
    roundedRect(hx + hw - 46, hy + hh - 34, 24, 22, 4); ctx.stroke();
    // Terracotta + glass skylight roof
    ctx.fillStyle = '#b95138';
    ctx.beginPath();
    ctx.moveTo(hx - 10, hy + 46);
    ctx.lineTo(hx + hw / 2, hy - 22);
    ctx.lineTo(hx + hw + 10, hy + 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d3b27';
    ctx.fillRect(hx - 4, hy + 40, hw + 8, 8);
    // Chimney & gentle smoke puff
    ctx.fillStyle = '#8d7f73'; ctx.fillRect(hx + hw - 36, hy - 14, 18, 34);
    for (let i = 0; i < 3; i++) {
      const p = (animTime * 0.4 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(255,250,240,${(1 - p) * 0.45})`;
      ctx.beginPath();
      ctx.arc(hx + hw - 27 + p * 18, hy - 20 - p * 34, 6 + p * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sign tag
    ctx.fillStyle = 'rgba(24,34,25,0.72)';
    roundedRect(hx + hw / 2 - 42, hy + hh + 6, 84, 18, 9); ctx.fill();
    ctx.fillStyle = '#f7f1de'; ctx.font = '700 10px "Plus Jakarta Sans", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🏠 COTTAGE', hx + hw / 2, hy + hh + 19);

    // 2. Market Stall (x: 15..17, y: 1..2)
    const mx = 15 * T, my = 1 * T, mw = 3 * T, mh = 2 * T;
    ctx.fillStyle = 'rgba(18,30,16,0.25)';
    roundedRect(mx + 2, my + 24, mw + 6, mh - 14, 12); ctx.fill();
    ctx.fillStyle = '#8a5a36';
    roundedRect(mx + 8, my + 48, mw - 16, mh - 46, 6); ctx.fill();
    // Wooden crates with produce
    ['#e63946', '#f5b822', '#63c476', '#9d76eb'].forEach((col, i) => {
      ctx.fillStyle = '#6b4222';
      roundedRect(mx + 18 + i * 36, my + 58, 28, 24, 4); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(mx + 27 + i * 36, my + 68, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 38 + i * 36, my + 70, 5.5, 0, Math.PI * 2); ctx.fill();
    });
    // Striped canvas awning
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#cc4d3b' : '#faf1dc';
      ctx.fillRect(mx + i * (mw / 6), my + 12, mw / 6 + 0.5, 36);
    }
    ctx.fillStyle = 'rgba(24,34,25,0.72)';
    roundedRect(mx + mw / 2 - 42, my + mh + 6, 84, 18, 9); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.font = '700 10px "Plus Jakarta Sans", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🏪 MARKET', mx + mw / 2, my + mh + 19);
  }

  function drawTree(tile, px, py, season) {
    const cx = px + C.TILE / 2, cy = py + C.TILE / 2 + 4;
    const sway = Math.sin(animTime * 1.4 + tile.x * 1.2 + tile.y) * 2.5;
    // Shadow
    ctx.fillStyle = 'rgba(18,30,16,0.22)';
    ctx.beginPath(); ctx.ellipse(cx + 4, cy + 16, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
    // Trunk
    ctx.fillStyle = '#6b4930';
    roundedRect(cx - 6, cy - 2, 12, 22, 4); ctx.fill();
    // Crown
    const col = tile.tree === 'blossom' ? season.tree : tile.tree === 'pine' ? '#2e6b4f' : season.treeAlt;
    if (tile.tree === 'pine') {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx + sway, cy - 42); ctx.lineTo(cx + 22, cy + 4); ctx.lineTo(cx - 22, cy + 4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + sway, cy - 52); ctx.lineTo(cx + 16, cy - 16); ctx.lineTo(cx - 16, cy - 16); ctx.fill();
    } else {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx + sway, cy - 20, 22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - 13 + sway, cy - 10, 15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 13 + sway, cy - 10, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(cx - 6 + sway, cy - 27, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawAnimal(a) {
    const x = a.x * C.TILE, y = a.y * C.TILE;
    const hop = a.walking ? Math.abs(Math.sin(a.bob)) * 4 : Math.sin(a.bob) * 0.8;

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(x, y + 6, a.type === 'cow' ? 16 : 9, 5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(x, y - hop);
    ctx.scale(a.dir, 1);
    if (a.type === 'chicken') {
      ctx.fillStyle = '#fff9eb';
      ctx.beginPath(); ctx.ellipse(0, 0, 9.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath(); ctx.arc(6, -8, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5a623';
      ctx.beginPath(); ctx.moveTo(9, -3); ctx.lineTo(14, -1); ctx.lineTo(9, 1); ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(5, -3, 1.3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#f7f3e8';
      roundedRect(-17, -14, 34, 22, 9); ctx.fill();
      ctx.fillStyle = '#3b2e26';
      ctx.beginPath(); ctx.ellipse(-5, -5, 6, 5, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6, -2, 5, 4, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f4b6c2';
      roundedRect(11, -9, 10, 10, 4); ctx.fill();
      ctx.fillStyle = '#3b2e26';
      ctx.fillRect(-13, 6, 5, 7); ctx.fillRect(6, 6, 5, 7);
    }
    ctx.restore();

    if (a.productReady) {
      const def = C.ITEMS[a.productReady];
      const bob = Math.sin(animTime * 4 + a.x) * 2.5;
      ctx.fillStyle = 'rgba(255,249,230,0.95)';
      ctx.beginPath(); ctx.arc(x, y - (a.type === 'cow' ? 28 : 22) + bob, 10, 0, Math.PI * 2); ctx.fill();
      ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(def.icon, x, y - (a.type === 'cow' ? 27 : 21) + bob);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawFarmer(f) {
    const x = f.x * C.TILE, y = f.y * C.TILE;
    const hop = f.walking ? Math.abs(Math.sin(f.walkPhase)) * 4.5 : 0;

    ctx.fillStyle = 'rgba(18,30,16,0.28)';
    ctx.beginPath(); ctx.ellipse(x, y + 8, 12, 6, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(x, y - hop);
    // Boots
    ctx.fillStyle = '#4f331e';
    ctx.fillRect(-7, 2, 5, 7); ctx.fillRect(2, 2, 5, 7);
    // Overall torso
    ctx.fillStyle = '#3d7b99';
    roundedRect(-10, -14, 20, 18, 6); ctx.fill();
    // Shirt collar
    ctx.fillStyle = '#f2be42';
    ctx.fillRect(-8, -14, 16, 6);
    // Head
    ctx.fillStyle = '#f5cba7';
    ctx.beginPath(); ctx.arc(0, -22, 9.5, 0, Math.PI * 2); ctx.fill();
    // Eyes
    ctx.fillStyle = '#2d241e';
    ctx.beginPath(); ctx.arc(-3.2, -22, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.2, -22, 1.3, 0, Math.PI * 2); ctx.fill();
    // Iconic wide straw sun hat
    ctx.fillStyle = '#e8c060';
    ctx.beginPath(); ctx.ellipse(0, -28, 16, 5.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -30, 8.8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#cc4d3b';
    ctx.fillRect(-8, -31, 16, 3);
    // Action swing arc
    if (f.swing > 0) {
      ctx.strokeStyle = `rgba(255,235,140,${f.swing})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(8, -10, 18, -0.8, 0.9); ctx.stroke();
    }
    ctx.restore();
  }

  function drawDrone(dr) {
    const x = dr.x * C.TILE, y = dr.y * C.TILE - 26 + Math.sin(dr.hoverPhase) * 4;
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(dr.x * C.TILE, dr.y * C.TILE + 4, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Rotor blur
    ctx.fillStyle = 'rgba(180,235,255,0.45)';
    ctx.beginPath(); ctx.ellipse(x - 14, y - 4, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 14, y - 4, 10, 3, 0, 0, Math.PI * 2); ctx.fill();
    // Body
    ctx.fillStyle = '#e2e8f0';
    roundedRect(x - 12, y - 7, 24, 14, 7); ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    // Beam pulse
    if (dr.cooldown > 0.25) {
      ctx.fillStyle = 'rgba(56,189,248,0.22)';
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 6); ctx.lineTo(x + 6, y + 6);
      ctx.lineTo(dr.x * C.TILE + 14, dr.y * C.TILE); ctx.lineTo(dr.x * C.TILE - 14, dr.y * C.TILE);
      ctx.closePath(); ctx.fill();
    }
  }

  function updateAmbient(state, dt) {
    clouds.forEach(c => {
      c.x += c.spd * dt;
      if (c.x - c.r > C.MAP_W * C.TILE) c.x = -c.r - 40;
    });
    bees.forEach(b => {
      b.p += dt * 10;
      const dx = b.tx - b.x, dy = b.ty - b.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) {
        // Pick hive or blooming tile
        const targets = [];
        for (let y = 0; y < C.MAP_H; y++) {
          for (let x = 0; x < C.MAP_W; x++) {
            const t = state.tiles[y][x];
            if ((t.struct && t.struct.id === 'hive') || (t.crop && t.crop.progress > 0.6)) {
              targets.push([(x + 0.5) * C.TILE, (y + 0.5) * C.TILE]);
            }
          }
        }
        if (targets.length) {
          const pk = targets[Math.floor(Math.random() * targets.length)];
          b.tx = pk[0]; b.ty = pk[1];
        }
      } else {
        b.x += (dx / d) * 48 * dt + Math.sin(b.p) * 0.6;
        b.y += (dy / d) * 48 * dt + Math.cos(b.p * 1.3) * 0.6;
      }
    });
    particles = particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind !== 'heart') p.vy += 120 * dt;
      return p.life > 0;
    });
    floats = floats.filter(f => {
      f.life -= dt; f.y -= 28 * dt;
      return f.life > 0;
    });
  }

  function render(state, dt) {
    if (!ctx) return;
    animTime += dt;
    updateAmbient(state, dt);

    const w = window.innerWidth, h = window.innerHeight;
    const season = W.getSeason(state);
    const weather = W.getWeather(state);
    const T = C.TILE;

    ctx.fillStyle = '#182419';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // 1. Terrain & pond
    drawTerrain(state, season);

    // 2. Lens overlays under props
    drawLensOverlays(state);

    // 3. Soft rolling cloud shadows
    ctx.fillStyle = weather.id === 'sunny' ? 'rgba(20,38,18,0.055)' : 'rgba(18,28,32,0.12)';
    clouds.forEach(c => {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.r, c.r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 4. Hover / placement cursor
    if (hoverTile) {
      const px = hoverTile.x * T, py = hoverTile.y * T;
      ctx.strokeStyle = state.placingBuild ? '#f2be42' : 'rgba(255,245,205,0.88)';
      ctx.lineWidth = state.placingBuild ? 3 : 2.2;
      ctx.fillStyle = state.placingBuild ? 'rgba(242,190,66,0.22)' : 'rgba(255,255,255,0.1)';
      roundedRect(px + 2, py + 2, T - 4, T - 4, 8);
      ctx.fill(); ctx.stroke();

      if (state.placingBuild) {
        const b = C.BUILDABLES[state.placingBuild];
        if (b && b.id === 'sprinkler') {
          ctx.strokeStyle = 'rgba(56,189,248,0.8)';
          ctx.strokeRect((hoverTile.x - 1) * T, (hoverTile.y - 1) * T, T * 3, T * 3);
        } else if (b && b.id === 'scarecrow') {
          ctx.strokeStyle = 'rgba(242,190,66,0.75)';
          ctx.strokeRect((hoverTile.x - 2) * T, (hoverTile.y - 2) * T, T * 5, T * 5);
        } else if (b && b.id === 'hive') {
          ctx.strokeStyle = 'rgba(250,204,21,0.8)';
          ctx.beginPath();
          ctx.arc(px + T / 2, py + T / 2, T * 2.55, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.78;
        ctx.fillText(b ? b.icon : '?', px + T / 2, py + T / 2);
        ctx.globalAlpha = 1;
        ctx.textBaseline = 'alphabetic';
      }
    }

    // 5. Y-sorted entities, crops, trees, rocks, weeds & buildings
    const drawList = [];
    for (let y = 0; y < C.MAP_H; y++) {
      for (let x = 0; x < C.MAP_W; x++) {
        const t = state.tiles[y][x];
        const px = x * T, py = y * T;
        if (t.weed) drawList.push({ y: py + 32, fn: () => {
          ctx.fillStyle = '#4e7a34';
          ctx.beginPath(); ctx.ellipse(px + 24, py + 36, 9, 6, -0.3, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(px + 37, py + 34, 8, 6, 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#73ab48';
          ctx.beginPath(); ctx.arc(px + 30, py + 28, 7, 0, Math.PI * 2); ctx.fill();
        }});
        if (t.stone) drawList.push({ y: py + 34, fn: () => {
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.beginPath(); ctx.ellipse(px + 31, py + 41, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#8b959e';
          roundedRect(px + 15, py + 21, 30, 20, 9); ctx.fill();
          ctx.fillStyle = '#adb8c2';
          roundedRect(px + 18, py + 23, 18, 9, 5); ctx.fill();
        }});
        if (t.crop) drawList.push({ y: py + 42, fn: () => drawCrop(t, px, py) });
        if (t.struct) drawList.push({ y: py + 44, fn: () => drawStructure(t, px, py) });
        if (t.tree) drawList.push({ y: py + 50, fn: () => drawTree(t, px, py, season) });
      }
    }
    state.animals.forEach(a => drawList.push({ y: a.y * T + 8, fn: () => drawAnimal(a) }));
    drawList.push({ y: state.farmer.y * T + 8, fn: () => drawFarmer(state.farmer) });
    drawList.push({ y: 2 * T + 54, fn: () => drawBuildings(state) });
    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach(item => item.fn());

    // 6. Drones & Bees hovering above
    state.drones.forEach(dr => drawDrone(dr));
    bees.forEach(b => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.ellipse(b.x, b.y, 3.2, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e1b18'; ctx.fillRect(b.x - 1, b.y - 2, 1.5, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(b.x - 1, b.y - 3, 2, 0, Math.PI * 2); ctx.fill();
    });

    // 7. Particles & floating labels
    particles.forEach(p => {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 'heart') {
        ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('❤', p.x, p.y);
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
    floats.forEach(f => {
      ctx.globalAlpha = Math.min(1, f.life / 0.5);
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;

    // 8. Night fireflies
    const hr = state.timeMin / 60;
    if (hr >= 18.5 || hr <= 6.8) {
      const nightGlow = hr >= 18.5 ? Math.min(1, (hr - 18.5) / 2.2) : Math.min(1, (6.8 - hr) / 1.5);
      fireflies.forEach(ff => {
        ff.p += dt * 2.2;
        const glow = (0.3 + 0.7 * Math.abs(Math.sin(ff.p))) * nightGlow;
        ctx.fillStyle = `rgba(255,236,130,${glow})`;
        ctx.beginPath();
        ctx.arc(ff.x + Math.sin(ff.p * 0.4) * 14, ff.y + Math.cos(ff.p * 0.3) * 10, 2.8 * ff.s, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.restore();

    // 9. Screen-space atmospheric lighting (Golden Hour / Dusk / Night / Rain / Snow)
    let tint = season.skyTint;
    if (hr < 8.2) tint = `rgba(255,205,140,${0.18 * (8.2 - hr) / 1.7})`;
    else if (hr >= 17 && hr < 20) tint = `rgba(245,145,75,${0.26 * (hr - 17) / 3})`;
    else if (hr >= 20) tint = `rgba(24,38,78,${Math.min(0.42, 0.22 + (hr - 20) * 0.08)})`;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);

    if (weather.id === 'rainy' || weather.id === 'storm') {
      ctx.strokeStyle = 'rgba(185,225,255,0.42)';
      ctx.lineWidth = 1.4;
      raindrops.forEach(r => {
        r.x -= 120 * dt; r.y += 580 * dt;
        if (r.y > h) { r.y = -20; r.x = Math.random() * (w + 180); }
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 4, r.y + r.l); ctx.stroke();
      });
    } else if (weather.id === 'snow') {
      ctx.fillStyle = 'rgba(245,250,255,0.75)';
      raindrops.forEach(r => {
        r.x += Math.sin(animTime + r.l) * 18 * dt; r.y += 62 * dt;
        if (r.y > h) { r.y = -10; r.x = Math.random() * w; }
        ctx.beginPath(); ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  return {
    init, resize, render, setHover, getCamera, zoomBy, screenToTile, spawnBurst, spawnFloat
  };
})();
