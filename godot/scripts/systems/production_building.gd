class_name ProductionBuilding
extends Node2D
## Sequential real-time production machine queue for Jomka:
## Rice Mill, Sugar Palm Boiler, Village Kitchen, and Bamboo Weaving Workshop.
## Deducts inputs immediately, processes sequentially using Unix timestamps, and spawns
## collectible finished goods bubbles on the building when done.

signal job_queued(recipe: RecipeData)
signal job_completed(item: ItemData, count: int)
signal item_collected(item: ItemData, count: int)
signal slot_unlocked(total_slots: int)

@export var building_id: StringName = &"village_kitchen"
@export var display_name: String = "Village Kitchen"
@export var unlocked_slots: int = 2
@export var max_slots: int = 6

## Active queue entries: { "recipe_id": String, "started_at_unix": float, "duration": float }
var queue: Array[Dictionary] = []
## Finished goods sitting on top of the building awaiting tap/click collection: Array[Dictionary]
var ready_output: Array[Dictionary] = []

var _bubble_lbl: Label

func _ready() -> void:
	_bubble_lbl = Label.new()
	_bubble_lbl.position = Vector2(-42, -54)
	add_child(_bubble_lbl)
	_refresh_bubble()

func _process(_delta: float) -> void:
	process_queue()
	_refresh_bubble()

func unlock_next_slot(coin_cost: int = 120) -> bool:
	if unlocked_slots >= max_slots or InventoryManager.coins < coin_cost:
		return false
	InventoryManager.coins -= coin_cost
	unlocked_slots += 1
	InventoryManager.currency_changed.emit(InventoryManager.coins, InventoryManager.xp, InventoryManager.level)
	slot_unlocked.emit(unlocked_slots)
	return true

func enqueue_recipe(recipe: RecipeData) -> bool:
	if not recipe or recipe.building_id != building_id:
		return false
	if InventoryManager.level < recipe.unlock_level:
		return false
	if queue.size() >= unlocked_slots:
		return false
	if not InventoryManager.deduct_ingredients(recipe.ingredients):
		return false

	var now: float = Time.get_unix_time_from_system()
	var start_at: float = now
	if not queue.is_empty():
		var prev: Dictionary = queue[queue.size() - 1]
		start_at = float(prev["started_at_unix"]) + float(prev["duration"])
	queue.append({
		"recipe_id": str(recipe.id),
		"started_at_unix": start_at,
		"duration": recipe.craft_time_sec
	})
	job_queued.emit(recipe)
	_refresh_bubble()
	return true

func process_queue() -> void:
	var now: float = Time.get_unix_time_from_system()
	while not queue.is_empty():
		var head: Dictionary = queue[0]
		var done_at: float = float(head["started_at_unix"]) + float(head["duration"])
		if now < done_at:
			break
		queue.remove_at(0)
		var r: RecipeData = InventoryManager.db.recipes.get(StringName(str(head["recipe_id"]))) as RecipeData
		if r and r.output_item:
			ready_output.append({ "item_id": str(r.output_item.id), "count": r.output_count })
			job_completed.emit(r.output_item, r.output_count)

func collect_next() -> bool:
	if ready_output.is_empty():
		return false
	var entry: Dictionary = ready_output[0]
	var item: ItemData = InventoryManager.get_item(StringName(str(entry["item_id"])))
	var cnt: int = int(entry["count"])
	if not item or not InventoryManager.add_item(item, cnt):
		return false # Stilt Barn full!
	ready_output.remove_at(0)
	InventoryManager.add_rewards(0, item.xp_reward * cnt)
	item_collected.emit(item, cnt)
	_refresh_bubble()
	return true

func _refresh_bubble() -> void:
	if not _bubble_lbl:
		return
	if not ready_output.is_empty():
		var it: ItemData = InventoryManager.get_item(StringName(str(ready_output[0]["item_id"])))
		_bubble_lbl.text = "%s Ready (%d)" % [it.icon if it else "📦", ready_output.size()]
	elif not queue.is_empty():
		var head: Dictionary = queue[0]
		var left: int = maxi(1, int(ceil(float(head["started_at_unix"]) + float(head["duration"]) - Time.get_unix_time_from_system())))
		_bubble_lbl.text = "Crafting %ds (%d/%d)" % [left, queue.size(), unlocked_slots]
	else:
		_bubble_lbl.text = "%s (Idle)" % display_name

func serialize() -> Dictionary:
	return {
		"unlocked_slots": unlocked_slots,
		"queue": queue.duplicate(true),
		"ready_output": ready_output.duplicate(true)
	}

func deserialize(data: Dictionary) -> void:
	unlocked_slots = int(data.get("unlocked_slots", 2))
	queue.clear()
	for q in data.get("queue", []):
		queue.append(q)
	ready_output.clear()
	for ro in data.get("ready_output", []):
		ready_output.append(ro)
	process_queue()
	_refresh_bubble()
