# Jomka (v3.0.0) — Cambodian Hay Day-Style Multiplayer Farm

A bright, sunny, stylized 3/4 isometric Cambodian farming game built with **Blender 5.3.0** (17 custom sculpted `.glb` models), **Figma** (glossy Hay Day UI system), **Godot 4.8** (modular GDScript 4 architecture), and **real-time shared-session multiplayer**!

## Features
- **420×420 Expanded Cambodian Valley** with **3 wide northbound dirt avenues**, **25 wooden stilt houses** across **6 districts** (`Kampong Village`, `North-East Hamlet`, `West Orchard Hamlet`, `Bamboo Hillside Hamlet`, `North Market Town`, `Highland Kampong`), and **32 Golden Rice Terrace beds**.
- **6 Authentic Crops (Granary / Silo)**: Sticky Rice, Sugar Palm, Mango, Coconut, Chili, and Lemongrass.
- **3 Livestock (Stilt Barn)**: Water Buffalo (milk), Native Chickens (eggs), and Ducks (duck eggs) with crop-based feeding & offline Unix-timestamp timers.
- **6 Production Buildings** with sequential unlockable queue slots: **Rice Mill**, **Sugar Palm Boiler**, **Village Kitchen**, **Bamboo Weaving Workshop**, **Lemongrass Tea House**, and **Buffalo Dairy Press** (9 recipes, 20 items).
- **11 Smart Working NPCs** patrolling workstations across the valley (text-only, no voice audio).
- **Extras**: Fast-travel zone bar (`Farm`, `Fields`, `North Town`, `Highland`, `Village`, `Hamlet`, `Orchard`, `Pier`), **Mekong River Fishing**, **Daily Lucky Bonus Wheel**, **Shared Roadside Market**, **3 level-scaled Villager Order Board requests**, **Granary & Stilt Barn capacity upgrades**, **Farm Achievements & Stats**, required player name entry gate, and **Settings** (volume, SFX, ambience, graphics quality, room-synced weather).

## Deploy on Render.com (24/7 Live + Multiplayer)
Configured via `render.yaml`:
- Service name: `jomka-game`
- Runtime: `node`
- Build command: `npm install`
- Start command: `node server/server.js`
- Health check path: `/health` (`autoDeploy: true`)
- Persistent room save path: `/tmp/jomka-rooms.json`

Push to `main` in **GitHub Desktop** and Render.com auto-deploys automatically.

## Godot 4.8 Architecture
See `godot/ARCHITECTURE.md` for full scene tree hierarchies and run `godot/scenes/JomkaSelfTest.tscn` (`30/30` passing automated checks) or `godot/scenes/JomkaIsoMain.tscn`.
