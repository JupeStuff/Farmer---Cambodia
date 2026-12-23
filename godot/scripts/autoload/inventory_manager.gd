extends Node
## InventoryManager Autoload (Singleton) for Jomka.
## Tracks separate Granary (Silo) and Stilt Barn capacity limits, currency, XP, level,
## and full JSON save/load persistence (`user://jomka_save.json`).

signal inventory_changed
signal currency_changed(coins: int, xp: int, level: int)
signal storage_full(storage_name: String)
signal leveled_up(new_level: int)

const SAVE_PATH: String = "user://jomka_save.json"

var db: JomkaDatabase
var granary_capacity: int = 50   ## Holds CROPS (Sticky Rice, Sugar Palm, Mango, Coconut, Chili, Lemongrass)
var barn_capacity: int = 50      ## Holds ANIMAL, CRAFTED & MATERIAL goods

var counts: Dictionary = {}      # StringName -> int
var coins: int = 450
var xp: int = 0
var level: int = 1

func _ready() -> void:
	db = JomkaDatabase.new()
	if not load_game():
		_seed_starter_stock()

func _seed_starter_stock() -> void:
	counts = {
		&"sticky_rice": 8,
		&"sugar_palm": 4,
		&"mango": 2,
		&"coconut": 2,
		&"chili": 4,
		&"lemongrass": 4,
		&"bamboo": 4,
		&"chicken_egg": 2,
		&"buffalo_milk": 1,
	}

func get_item(item_id: StringName) -> ItemData:
	return db.get_item(item_id)

func get_count(item_id: StringName) -> int:
	return int(counts.get(item_id, 0))

func get_granary_used() -> int:
	var total: int = 0
	for id in counts.keys():
		var item: ItemData = db.get_item(StringName(id))
		if item and item.is_granary_item():
			total += int(counts[id])
	return total

func get_barn_used() -> int:
	var total: int = 0
	for id in counts.keys():
		var item: ItemData = db.get_item(StringName(id))
		if item and not item.is_granary_item():
			total += int(counts[id])
	return total

func can_add(item: ItemData, qty: int) -> bool:
	if not item or qty <= 0:
		return false
	if item.is_granary_item():
		return get_granary_used() + qty <= granary_capacity
	return get_barn_used() + qty <= barn_capacity

func add_item(item: ItemData, qty: int = 1) -> bool:
	if not can_add(item, qty):
		storage_full.emit("Granary (Silo)" if item.is_granary_item() else "Stilt Barn")
		return false
	counts[item.id] = get_count(item.id) + qty
	inventory_changed.emit()
	return true

func has_ingredients(ingredients: Dictionary) -> bool:
	for k in ingredients.keys():
		var item: ItemData = k as ItemData
		if not item or get_count(item.id) < int(ingredients[k]):
			return false
	return true

func remove_item(item: ItemData, qty: int = 1) -> bool:
	if not item or qty <= 0 or get_count(item.id) < qty:
		return false
	counts[item.id] = get_count(item.id) - qty
	if int(counts[item.id]) <= 0:
		counts.erase(item.id)
	inventory_changed.emit()
	return true

func deduct_ingredients(ingredients: Dictionary) -> bool:
	if not has_ingredients(ingredients):
		return false
	for k in ingredients.keys():
		var item: ItemData = k as ItemData
		remove_item(item, int(ingredients[k]))
	return true

func add_rewards(coin_amt: int, xp_amt: int) -> void:
	coins += maxi(0, coin_amt)
	xp += maxi(0, xp_amt)
	var needed: int = level * 120
	while xp >= needed:
		xp -= needed
		level += 1
		coins += level * 80
		leveled_up.emit(level)
		needed = level * 120
	currency_changed.emit(coins, xp, level)

func upgrade_granary(cost: int = 120, bonus: int = 25) -> bool:
	if coins < cost:
		return false
	coins -= cost
	granary_capacity += bonus
	currency_changed.emit(coins, xp, level)
	inventory_changed.emit()
	return true

func upgrade_barn(cost: int = 140, bonus: int = 25) -> bool:
	if coins < cost:
		return false
	coins -= cost
	barn_capacity += bonus
	currency_changed.emit(coins, xp, level)
	inventory_changed.emit()
	return true

func save_game(extra_world_data: Dictionary = {}) -> bool:
	var str_counts: Dictionary = {}
	for k in counts.keys():
		str_counts[str(k)] = int(counts[k])
	var payload: Dictionary = {
		"version": 1,
		"saved_at": Time.get_unix_time_from_system(),
		"coins": coins,
		"xp": xp,
		"level": level,
		"granary_capacity": granary_capacity,
		"barn_capacity": barn_capacity,
		"counts": str_counts,
		"world": extra_world_data
	}
	var f: FileAccess = FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if not f:
		return false
	f.store_string(JSON.stringify(payload, "\t"))
	f.close()
	return true

func load_game() -> bool:
	if not FileAccess.file_exists(SAVE_PATH):
		return false
	var f: FileAccess = FileAccess.open(SAVE_PATH, FileAccess.READ)
	if not f:
		return false
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if typeof(parsed) != TYPE_DICTIONARY:
		return false
	var d: Dictionary = parsed
	coins = int(d.get("coins", 450))
	xp = int(d.get("xp", 0))
	level = int(d.get("level", 1))
	granary_capacity = int(d.get("granary_capacity", 50))
	barn_capacity = int(d.get("barn_capacity", 50))
	counts.clear()
	var c_dict: Dictionary = d.get("counts", {})
	for k in c_dict.keys():
		counts[StringName(str(k))] = int(c_dict[k])
	inventory_changed.emit()
	currency_changed.emit(coins, xp, level)
	return true
