extends Node
## Headless automated self-test for all 5 Jomka GDScript 4 core systems.
## Run with: Godot_v4.8-stable_win64_console.exe --headless --path . "res://scenes/JomkaSelfTest.tscn"

var failures: int = 0
var checks: int = 0

func _assert(cond: bool, msg: String) -> void:
	checks += 1
	if not cond:
		failures += 1
		push_error("FAIL: %s" % msg)
	else:
		print("PASS: %s" % msg)

func _ready() -> void:
	var inv := InventoryManager
	var db: JomkaDatabase = inv.db

	# 1. Data-Driven ItemData & RecipeData
	_assert(db.items.size() == 20, "JomkaDatabase has 20 items (6 crops, 4 animal/river, 3 materials, 7 crafted)")
	_assert(db.recipes.size() == 9, "JomkaDatabase has 9 recipes across 6 buildings")
	_assert(db.get_item(&"sticky_rice").is_granary_item(), "Sticky Rice stored in Granary (Silo)")
	_assert(not db.get_item(&"buffalo_milk").is_granary_item(), "Buffalo Milk stored in Stilt Barn")
	_assert(db.get_recipes_for_building(&"village_kitchen").size() == 3, "Village Kitchen has 3 recipes")

	# Reset state cleanly (avoid leftover save file interference)
	inv.coins = 500
	inv.xp = 0
	inv.level = 2
	inv.granary_capacity = 50
	inv.barn_capacity = 50
	inv.counts = {
		&"sticky_rice": 10, &"sugar_palm": 4, &"mango": 2, &"coconut": 4,
		&"chili": 4, &"lemongrass": 4, &"bamboo": 4
	}

	# 2. Isometric Grid & Placement Manager
	var gm := GridPlacementManager.new()
	add_child(gm)
	var test_node := Node2D.new()
	var back_cell: Vector2i = gm.screen_to_grid(gm.grid_to_world(Vector2i(5, 4)))
	_assert(back_cell == Vector2i(5, 4), "2:1 iso grid_to_world <-> screen_to_grid round-trip")
	_assert(gm.place_object(Vector2i(5, 4), test_node, Vector2i(2, 2), "building"), "Grid places 2x2 building at (5,4)")
	_assert(not gm.can_place(Vector2i(6, 5), Vector2i.ONE), "Grid blocks overlapping placement at (6,5)")
	_assert(gm.start_move(Vector2i(5, 4)) and gm.confirm_move(Vector2i(8, 5)), "Grid moves building to (8,5)")
	_assert(gm.can_place(Vector2i(5, 4), Vector2i(2, 2)), "Old cells freed after move")

	# 3. CropPlot (offline Unix timestamp growth)
	var plot := CropPlot.new()
	add_child(plot)
	var rice: ItemData = db.get_item(&"sticky_rice")
	_assert(plot.plant(rice), "CropPlot plants Sticky Rice")
	plot.planted_at_unix = Time.get_unix_time_from_system() - rice.grow_time_sec * 0.6
	plot.update_growth_visual()
	_assert(plot.stage == CropPlot.Stage.SPROUT, "CropPlot shows SPROUT at 60% elapsed Unix time")
	plot.planted_at_unix = Time.get_unix_time_from_system() - rice.grow_time_sec - 5.0
	plot.update_growth_visual()
	_assert(plot.stage == CropPlot.Stage.MATURE, "CropPlot shows MATURE after offline elapsed time")
	var rice_before: int = inv.get_count(&"sticky_rice")
	_assert(plot.harvest() and inv.get_count(&"sticky_rice") == rice_before + rice.harvest_yield, "CropPlot harvests yield into Granary")

	# 4. AnimalPen (crop-based feed + real-time collection)
	var pen := AnimalPen.new()
	pen.product_item = db.get_item(&"buffalo_milk")
	pen.feed_item = rice
	pen.produce_time_sec = 35.0
	add_child(pen)
	_assert(pen.feed(), "AnimalPen feeds Water Buffalo using Sticky Rice")
	_assert(not pen.is_ready(), "AnimalPen waits before ready_at_unix")
	pen.ready_at_unix = Time.get_unix_time_from_system() - 1.0
	_assert(pen.collect() and inv.get_count(&"buffalo_milk") == 1, "AnimalPen collects Buffalo Milk into Stilt Barn")

	# 5. ProductionBuilding (sequential queue + unlockable slots + collectible ready goods)
	var kitchen := ProductionBuilding.new()
	kitchen.building_id = &"village_kitchen"
	kitchen.unlocked_slots = 1
	add_child(kitchen)
	var r_mango: RecipeData = db.recipes[&"cook_mango_rice"] as RecipeData
	var r_chili: RecipeData = db.recipes[&"cook_chili_paste"] as RecipeData
	_assert(kitchen.enqueue_recipe(r_mango), "Village Kitchen enqueues Sticky Rice w/ Mango")
	_assert(not kitchen.enqueue_recipe(r_chili), "Village Kitchen enforces unlocked_slots limit")
	_assert(kitchen.unlock_next_slot(100), "Village Kitchen unlocks 2nd queue slot")
	_assert(kitchen.enqueue_recipe(r_chili), "Village Kitchen queues Chili Paste in slot 2")
	# Simulate offline time passing for both jobs
	kitchen.queue[0]["started_at_unix"] = Time.get_unix_time_from_system() - 100.0
	kitchen.queue[1]["started_at_unix"] = Time.get_unix_time_from_system() - 60.0
	kitchen.process_queue()
	_assert(kitchen.ready_output.size() == 2, "Sequential queue completed 2 dishes while offline")
	_assert(kitchen.collect_next() and inv.get_count(&"mango_sticky_rice") == 1, "Collected Sticky Rice w/ Mango into Stilt Barn")
	_assert(kitchen.collect_next() and inv.get_count(&"chili_paste") == 1, "Collected Chili Paste into Stilt Barn")

	# 6. InventoryManager separate capacity + JSON save/load
	_assert(inv.get_granary_used() > 0 and inv.get_barn_used() > 0, "Granary and Stilt Barn tracked separately")
	var old_coins: int = inv.coins
	_assert(inv.upgrade_granary(50, 25) and inv.granary_capacity == 75 and inv.coins == old_coins - 50, "Granary capacity upgrade works")
	_assert(inv.save_game({ "test": true }), "JSON save_game writes user://jomka_save.json")
	inv.coins = 1
	inv.counts.clear()
	_assert(inv.load_game() and inv.coins == old_coins - 50 and inv.get_count(&"mango_sticky_rice") == 1, "JSON load_game restores coins & inventory")

	# 7. OrderBoard (level-scaled generation & fulfillment)
	var board := OrderBoard.new()
	add_child(board)
	_assert(board.orders.size() == 3, "OrderBoard generates 3 villager requests")
	board.orders[0] = { "id": "t1", "villager": "Bopha", "item_id": "mango_sticky_rice", "qty": 1, "coins": 200, "xp": 45 }
	var coins_pre_ord: int = inv.coins
	_assert(board.fulfill_order(0) and inv.coins >= coins_pre_ord + 200, "OrderBoard fulfills order and rewards Coins & XP")

	# Cleanup test save so fresh runs start cleanly
	if FileAccess.file_exists(inv.SAVE_PATH):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(inv.SAVE_PATH))

	print("RESULT: %d/%d checks passed, %d failures" % [checks - failures, checks, failures])
	get_tree().quit(0 if failures == 0 else 1)
