# Jomka — Godot 4.8 Architecture & Scene Tree Hierarchies

Authentic Cambodian farming architecture with custom `Resource` definitions, `TileMapLayer` isometric grid placement, real-time Unix-timestamp offline progression, sequential production queues, dual-capacity storage (Granary/Silo vs Stilt Barn), and level-scaled villager orders.

> All NPC interactions are **text-only** (no voice/speaking audio).

## 1. Main Scene (`res://scenes/JomkaIsoMain.tscn`)

```text
JomkaIsoMain (Node2D)  [scripts/jomka_iso_main.gd]
├── GoldenHourModulate (CanvasModulate)     # Warm golden-hour tint Color(1, 0.94, 0.82)
├── GroundTileMapLayer (TileMapLayer)       # 2:1 Isometric TileSet (96×48)
├── GridPlacementManager (Node2D)           [scripts/systems/grid_placement_manager.gd]
│   ├── CropPlot_sticky_rice (Node2D)       [scripts/systems/crop_plot.gd]
│   ├── CropPlot_sugar_palm (Node2D)        [scripts/systems/crop_plot.gd]
│   ├── CropPlot_mango (Node2D)             [scripts/systems/crop_plot.gd]
│   ├── CropPlot_coconut (Node2D)           [scripts/systems/crop_plot.gd]
│   ├── CropPlot_chili (Node2D)             [scripts/systems/crop_plot.gd]
│   ├── CropPlot_lemongrass (Node2D)        [scripts/systems/crop_plot.gd]
│   ├── WaterBuffaloPen (Node2D)            [scripts/systems/animal_pen.gd]
│   ├── NativeChickenPen (Node2D)           [scripts/systems/animal_pen.gd]
│   ├── DuckPen (Node2D)                    [scripts/systems/animal_pen.gd]
│   ├── rice_mill (Node2D)                  [scripts/systems/production_building.gd]
│   ├── sugar_boiler (Node2D)               [scripts/systems/production_building.gd]
│   ├── village_kitchen (Node2D)            [scripts/systems/production_building.gd]
│   └── bamboo_workshop (Node2D)            [scripts/systems/production_building.gd]
├── OrderBoard (Node)                       [scripts/systems/order_board.gd]
├── Camera2D
└── HUD (CanvasLayer)
    ├── TopBar (PanelContainer)
    │   └── StatusLabel (Label)             # Coins, XP, Level, Granary & Stilt Barn capacity
    ├── OrderPanel (PanelContainer)
    │   └── OrdersList (VBoxContainer)      # Dynamic villager requests + Fulfill buttons
    └── SaveButton (Button)                 # Writes user://jomka_save.json
```

## 2. Autoload Singletons (`project.godot`)

```text
/root
├── GameManager       -> res://scripts/game_manager.gd
├── MPClient          -> res://scripts/mp_client.gd
└── InventoryManager  -> res://scripts/autoload/inventory_manager.gd
```

- **`InventoryManager`** separates storage into:
  - **Granary (Silo)**: `ItemData.Category.CROP` (`sticky_rice`, `sugar_palm`, `mango`, `coconut`, `chili`, `lemongrass`)
  - **Stilt Barn**: `ANIMAL`, `CRAFTED`, and `MATERIAL` (`buffalo_milk`, `chicken_egg`, `duck_egg`, `bamboo`, `rice_flour`, `palm_sugar`, `mango_sticky_rice`, `chili_paste`, `coconut_sweets`, `bamboo_basket`)
- Persists to `user://jomka_save.json` via `save_game(extra_world_data)` / `load_game()`.

## 3. Data Resources (`scripts/data/`)

- `item_data.gd` — `class_name ItemData extends Resource` (`id`, `display_name`, `icon`, `category`, `base_coin_value`, `xp_reward`, `unlock_level`, `grow_time_sec`, `harvest_yield`, `feed_item_id`)
- `recipe_data.gd` — `class_name RecipeData extends Resource` (`id`, `display_name`, `building_id`, `ingredients: Dictionary`, `output_item: ItemData`, `output_count`, `craft_time_sec`, `unlock_level`)
- `jomka_database.gd` — `class_name JomkaDatabase extends RefCounted` (central factory registering all 16 items & 6 recipes across the 4 production buildings)

## 4. Production Buildings & Recipes

| Building (`building_id`) | Recipe | Ingredients | Output |
|---|---|---|---|
| `rice_mill` | Mill Rice Flour | 2× Sticky Rice | 1× Rice Flour |
| `sugar_boiler` | Boil Palm Sugar | 2× Sugar Palm | 1× Palm Sugar |
| `village_kitchen` | Sticky Rice w/ Mango | 2× Sticky Rice, 1× Mango, 1× Coconut | 1× Sticky Rice w/ Mango |
| `village_kitchen` | Chili Paste | 2× Chili, 1× Lemongrass | 1× Chili Paste |
| `village_kitchen` | Coconut Sweets | 2× Coconut, 1× Palm Sugar | 1× Coconut Sweets |
| `bamboo_workshop` | Weave Bamboo Basket | 2× Bamboo | 1× Bamboo Basket |
| `tea_house` | Lemongrass Tea | 2× Lemongrass, 1× Palm Sugar | 1× Lemongrass Tea |
| `dairy_press` | Fresh Butter | 2× Buffalo Milk | 1× Fresh Butter |
| `dairy_press` | Mango Lassi | 1× Buffalo Milk, 1× Mango | 1× Mango Lassi |

## 5. Verification Command

```powershell
& "Godot_v4.8-stable_win64_console.exe" --headless --path "godot" --import --quit
& "Godot_v4.8-stable_win64_console.exe" --headless --path "godot" "res://scenes/JomkaSelfTest.tscn"
& "Godot_v4.8-stable_win64_console.exe" --headless --path "godot" --quit-after 30 "res://scenes/JomkaIsoMain.tscn"
```
