# 🌾 Kampong Harvest — Cambodian 3D Farming Simulator
**Presented by JUPE STUDIO**

A 3D Cambodian countryside farming simulator upgraded with **realistic Blender 5.3 models**, a **rigged human farmer with 14 animations**, the **JUPE STUDIO opening logo**, a **warm handcrafted teak & bamboo farming UI**, a **Windows desktop executable (`KampongHarvest.exe`)**, a **friend-editable modding setup**, and an **always-on dedicated multiplayer server** that stays online even when your PC is turned off!

---

## 🚀 Native Godot 4 Engine Edition (`godot/`)

A full native **Godot 4.8 (Forward+)** project is included in **`godot/`** with **Poly Haven 1K CC0 PBR ground textures, golden-hour HDRI sky, volumetric fog, SSAO, 4096 soft shadows, 6,500 lush grass tufts, rippling Mekong River shader, farming/fishing/market loop, and Khmer NPC dialogs**!

- **Open in Godot 4 Editor**: Double-click **`Open-Godot-Project.bat`** (or open `godot/project.godot` in Godot 4.8).
- **Press F5** inside Godot to launch the **JUPE STUDIO** splash → live 3D Cambodian farm!
- **All 29 Blender `.glb` models** (`farmer_human.glb` with 14 animations, Khmer stilt houses, temple gate, wooden bridge, market, sugar palms, banana trees, lotus, rice, cow, sheep, chicken, tools) are already inside `godot/models/`.
- **Native Multiplayer**: `godot/scripts/mp_client.gd` connects directly to the exact same 24/7 `server/server.js` WebSocket server!
- **1-Click Cloud Exports** (`godot/export_presets.cfg` + `.github/workflows/build-godot-all-devices.yml`): Automatically exports **Windows `.exe`** and **Web HTML5** in GitHub Actions!

---

## 📨 Share in 1 Click via Telegram (All Devices)

1. **Instant Windows PC File**: Send **`KampongHarvest-Telegram-PC-Test.zip`** (on Desktop, ~6.4 MB) straight in Telegram → friend extracts & double-clicks **`KampongHarvest.exe`** (or `PLAY-NOW.bat`).
2. **True 1-Click Link for ALL Devices (PC, Mac, Android, iPhone)**:
   - Open **GitHub Desktop** → click **Publish repository** (once).
   - On GitHub.com → **Settings → Pages → Source: GitHub Actions**.
   - GitHub automatically publishes **`https://<your-username>.github.io/kampong-harvest/`** (via `.github/workflows/deploy-telegram-web.yml`) with a **JUPE STUDIO** Telegram preview card — anyone taps it once and plays right inside Telegram, Chrome, or Safari!

---

## 🎮 How to Play (Web / Desktop Wrapper)

- **Option 1 — Windows App (`.exe`)**: Double-click **`KampongHarvest.exe`**! It launches the game cleanly in its own desktop window with hardware-accelerated 3D WebGL.
- **Option 2 — Local Server + Browser**: Double-click **`Start-Game.bat`** (runs `node server/server.js` and opens `http://localhost:3000`).

### Controls
- `WASD` / Arrows — Walk (hold `Shift` to Run)
- `Space` — Jump
- `Q / E` or Right-Click Drag — Orbit 3D Camera
- `V` — Cycle Camera Mode (`3rd-Person`, `Orbit`, `Free`)
- `1–7` — Switch Tools (Hand, Hoe, Watering Can, Scythe, Compost, Seeds, Fishing Rod)
- `Click / R` — Use Tool / Harvest / Talk to Villagers
- `H` — **Wave** Emote (syncs with friends!)
- `U` — Open **Multiplayer Co-op** Panel
- `Tab` — Toggle 3D Soil Vision Lenses (`Live`, `Moisture`, `N-P-K`, `Aura`)
- `M / B / T / I / G / F / O` — Market, Build, Tech, Basket, Almanac, Sleep, Settings

---

## 📱 Mobile Packages (Android `.apk` & iOS)

### Android (Real Downloadable `.apk`)
A native **Capacitor Android project** is already created in `android/` with all 27 Blender `.glb` models, animations, JUPE STUDIO logo, and multiplayer code synced inside!

- **Build in the cloud (no Android Studio needed!)**:
  1. Push this folder to **GitHub**.
  2. Open the **Actions** tab → select **Build Android APK (Kampong Harvest)** → click **Run workflow**.
  3. Download **`KampongHarvest-Android-APK`** (`app-debug.apk`) and install it on any Android phone!
- **Or build locally** if you install Android Studio: open the `android/` folder → **Build → Build APK(s)**.

### iOS (iPhone & iPad)
Apple does not let Windows PCs directly sign installable `.ipa` files, so you have 3 clean options:
1. **Free & Instant (Recommended)**: Open your hosted game link (Render/Fly.io URL) in **Safari** → tap **Share → Add to Home Screen**. Because `manifest.json` + `sw.js` are built in, it opens full-screen like a native app with cached 3D models.
2. **Free Sideloaded `.ipa` (No \$99 Apple Fee)**: Push to GitHub → run the included **`.github/workflows/build-ios-ipa.yml`** workflow (uses a free cloud macOS runner!) → download `KampongHarvest-unsigned.ipa` → install on iPhone using **Sideloadly** or **AltStore** (free personal Apple ID, re-signs every 7 days).
3. **App Store / TestFlight**: With a Mac/Xcode (or **Codemagic**) + Apple Developer account (\$99/year), run `npm run ios:setup` to open the native Xcode project and publish cleanly.

---

## 🎨 Blender 5.3 Asset Library (`blender/`)

Open **`blender/cambodian_farm_assets.blend`** to view or edit every model in a neat showcase layout!  
All **27 `.glb` models** are exported to `public/models/` with packed PBR procedural textures:

- **Rigged Human Character (`farmer_human.glb`)**: Sculpted head/face, realistic iris eyes, hair, red/cream woven Cambodian **Krama** scarf, rolled-sleeve linen shirt, belt with brass buckle, indigo trousers, leather boots, conical palm-leaf hat (*doun*), `ToolSocket_R` bone, and **14 named animations**:
  `Idle`, `Walk`, `Run`, `Jump`, `Hoe`, `Water`, `Harvest`, `Scythe`, `Plant`, `Fish_Cast`, `Fish_Idle`, `Fish_Reel`, `Wave`, `Sit`
- **Cambodian Buildings & Stations (13)**: `khmer_stilt_house.glb`, `village_market.glb`, `rice_mill_windmill.glb` (animated `Sails`), `preserve_vat.glb`, `cheese_press.glb`, `composter.glb`, `solar_array.glb`, `greenhouse.glb`, `scarecrow.glb`, `apiary_hive.glb`, `sprinkler.glb` (animated `Head`), `spirit_house.glb`, `village_well.glb`
- **Tools (5)**: `tool_hoe.glb`, `tool_watering_can.glb`, `tool_scythe.glb`, `tool_fishing_rod.glb`, `tool_seed_basket.glb`
- **Nature, Crops, Animals & Props**: `sugar_palm.glb`, `banana_tree.glb`, `rice_crop.glb`, `lotus_flower.glb`, `cow.glb`, `chicken.glb`, `sheep.glb`, `boat_sampan.glb`

To regenerate any asset after editing the Python scripts, run inside Blender:
- `blender/scripts/build_farmer.py`
- `blender/scripts/build_buildings.py`
- `blender/scripts/build_assets.py`

---

## 🌐 Multiplayer That Stays Online Even When Your PC Goes Offline

The included **`server/server.js`** runs independently as a **dedicated persistent server** (saving the shared farm world to `server/world-save.json`, broadcasting player positions, animations, waves, and village chat over WebSockets `/ws`).

To keep it running **24/7 even when your PC is off**, deploy this folder to **Render.com** (free tier) or **Fly.io**:

1. Push this folder to a **GitHub** repository (free).
2. **Render (easiest)**: Go to [render.com](https://render.com) → **New → Blueprint** → select your GitHub repo. It auto-detects **`render.yaml`**, installs dependencies, and starts `node server/server.js`!
3. Copy your live URL (e.g., `https://kampong-harvest.onrender.com`).
4. Both you and your friend open the game → click **`Solo` / `U` (Multiplayer)** → paste that URL → click **Connect**! (You can also put it in `public/data/mod-config.json` as `defaultMultiplayerUrl` so it auto-connects every launch!)

---

## 🤝 How Your Friend Can Edit This Game Anytime

1. **Recommended: GitHub + GitHub Codespaces (Free, browser-based!)**
   - Push this folder to a shared GitHub repository and add your friend as a **Collaborator**.
   - Your friend can click **`Code → Codespaces`** from ANY PC/laptop to edit code, crops, UI, prices, or server logic in VS Code right in the browser!
   - When linked to Render, every `git push` automatically updates your live multiplayer server & game!
2. **Fast In-Game Editing (No coding needed!)**
   - Click the **🛠️ Mod** button in the top bar (or edit **`public/data/mod-config.json`**) to change crop names, icons, prices, grow days, starting money, day speed, or the default server URL live!
