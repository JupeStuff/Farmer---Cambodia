extends Node2D
## JomkaIsoMain — Runnable golden-hour isometric village showcasing all 5 core systems:
## 1) Data-driven ItemData & RecipeData (JomkaDatabase)
## 2) GridPlacementManager (TileMapLayer / 2:1 iso snap, place, move, collision)
## 3) CropPlot & AnimalPen (real-time Unix timestamps surviving app close)
## 4) ProductionBuilding (sequential queue, unlockable slots, collectible output)
## 5) InventoryManager (Granary/Silo vs Stilt Barn capacities + JSON save/load) & OrderBoard

@onready var ground_layer: TileMapLayer = $GroundTileMapLayer
@onready var grid_manager: GridPlacementManager = $GridPlacementManager
@onready var order_board: OrderBoard = $OrderBoard
@onready var status_label: Label = $HUD/TopBar/StatusLabel
@onready var orders_box: VBoxContainer = $HUD/OrderPanel/OrdersList

var crop_plots: Array[CropPlot] = []
var animal_pens: Array[AnimalPen] = []
var buildings: Array[ProductionBuilding] = []

func _ready() -> void:
	grid_manager.tile_map_layer = ground_layer
	_spawn_starter_village()
	InventoryManager.inventory_changed.connect(_refresh_hud)
	InventoryManager.currency_changed.connect(func(_c: int, _x: int, _l: int) -> void: _refresh_hud())
	order_board.orders_updated.connect(func(_o: Array) -> void: _refresh_orders())
	_refresh_hud()
	_refresh_orders()

func _spawn_starter_village() -> void:
	# 6 authentic Cambodian starter crop plots
	var starter_crops: Array[StringName] = [
		&"sticky_rice", &"sugar_palm", &"mango", &"coconut", &"chili", &"lemongrass"
	]
	for i in range(starter_crops.size()):
		var plot := CropPlot.new()
		plot.name = "CropPlot_%s" % str(starter_crops[i])
		var cell := Vector2i(2 + (i % 3), 2 + int(i / 3))
		grid_manager.place_object(cell, plot, Vector2i.ONE, "crop_plot")
		plot.plant(InventoryManager.get_item(starter_crops[i]))
		crop_plots.append(plot)

	# 3 livestock pens (Water Buffalo, Native Chicken, Duck)
	var pen_defs: Array[Dictionary] = [
		{ "name": "WaterBuffaloPen", "cell": Vector2i(7, 2), "product": &"buffalo_milk", "feed": &"sticky_rice", "sec": 35.0 },
		{ "name": "NativeChickenPen", "cell": Vector2i(9, 2), "product": &"chicken_egg", "feed": &"sticky_rice", "sec": 25.0 },
		{ "name": "DuckPen", "cell": Vector2i(11, 2), "product": &"duck_egg", "feed": &"lemongrass", "sec": 30.0 },
	]
	for pd in pen_defs:
		var pen := AnimalPen.new()
		pen.name = str(pd["name"])
		pen.pen_name = str(pd["name"])
		pen.product_item = InventoryManager.get_item(pd["product"] as StringName)
		pen.feed_item = InventoryManager.get_item(pd["feed"] as StringName)
		pen.produce_time_sec = float(pd["sec"])
		grid_manager.place_object(pd["cell"] as Vector2i, pen, Vector2i(2, 2), "animal_pen")
		animal_pens.append(pen)

	# 6 Cambodian production buildings
	var bld_defs: Array[Dictionary] = [
		{ "id": &"rice_mill", "name": "Rice Mill", "cell": Vector2i(2, 6) },
		{ "id": &"sugar_boiler", "name": "Sugar Palm Boiler", "cell": Vector2i(5, 6) },
		{ "id": &"village_kitchen", "name": "Village Kitchen", "cell": Vector2i(8, 6) },
		{ "id": &"bamboo_workshop", "name": "Bamboo Weaving Workshop", "cell": Vector2i(11, 6) },
		{ "id": &"tea_house", "name": "Lemongrass Tea House", "cell": Vector2i(14, 6) },
		{ "id": &"dairy_press", "name": "Buffalo Dairy Press", "cell": Vector2i(17, 6) },
	]
	for bd in bld_defs:
		var b := ProductionBuilding.new()
		b.name = str(bd["id"])
		b.building_id = bd["id"] as StringName
		b.display_name = str(bd["name"])
		b.unlocked_slots = 2
		grid_manager.place_object(bd["cell"] as Vector2i, b, Vector2i(2, 2), "production_building")
		buildings.append(b)

func save_world() -> bool:
	var plots_data: Array[Dictionary] = []
	for p in crop_plots:
		plots_data.append(p.serialize())
	var pens_data: Array[Dictionary] = []
	for a in animal_pens:
		pens_data.append(a.serialize())
	var bld_data: Dictionary = {}
	for b in buildings:
		bld_data[str(b.building_id)] = b.serialize()
	return InventoryManager.save_game({
		"crop_plots": plots_data,
		"animal_pens": pens_data,
		"buildings": bld_data
	})

func _refresh_hud() -> void:
	if not status_label:
		return
	status_label.text = "JOMKA · Lv.%d · %d Riel · XP %d/%d · Granary (Silo) %d/%d · Stilt Barn %d/%d" % [
		InventoryManager.level,
		InventoryManager.coins,
		InventoryManager.xp,
		InventoryManager.level * 120,
		InventoryManager.get_granary_used(),
		InventoryManager.granary_capacity,
		InventoryManager.get_barn_used(),
		InventoryManager.barn_capacity
	]

func _refresh_orders() -> void:
	if not orders_box:
		return
	for c in orders_box.get_children():
		c.queue_free()
	for i in range(order_board.orders.size()):
		var o: Dictionary = order_board.orders[i]
		var it: ItemData = InventoryManager.get_item(StringName(str(o["item_id"])))
		var row := HBoxContainer.new()
		var lbl := Label.new()
		lbl.text = "%s: %dx %s %s (+%d🪙 +%dXP)" % [
			str(o["villager"]), int(o["qty"]), it.icon if it else "📦",
			it.display_name if it else str(o["item_id"]), int(o["coins"]), int(o["xp"])
		]
		row.add_child(lbl)
		var btn := Button.new()
		btn.text = "Fulfill"
		btn.disabled = not order_board.can_fulfill(i)
		var idx: int = i
		btn.pressed.connect(func() -> void:
			if order_board.fulfill_order(idx):
				save_world()
		)
		row.add_child(btn)
		orders_box.add_child(row)
