class_name CropPlot
extends Node2D
## Real-time Unix timestamp CropPlot for Jomka.
## Crops continue growing even while the game is closed!
## Visual stages: EMPTY -> SEED -> SPROUT -> MATURE.

enum Stage { EMPTY, SEED, SPROUT, MATURE }

signal stage_changed(new_stage: Stage)
signal harvested(item: ItemData, amount: int)

@export var current_crop: ItemData
@export var planted_at_unix: float = 0.0
var stage: Stage = Stage.EMPTY

var _stage_label: Label

func _ready() -> void:
	_stage_label = Label.new()
	_stage_label.position = Vector2(-24, -44)
	add_child(_stage_label)
	update_growth_visual()

func _process(_delta: float) -> void:
	if current_crop and stage != Stage.MATURE:
		update_growth_visual()

func plant(crop: ItemData) -> bool:
	if not crop or crop.category != ItemData.Category.CROP or current_crop != null:
		return false
	current_crop = crop
	planted_at_unix = Time.get_unix_time_from_system()
	update_growth_visual()
	return true

func get_progress() -> float:
	if not current_crop or current_crop.grow_time_sec <= 0.0:
		return 0.0
	var elapsed: float = Time.get_unix_time_from_system() - planted_at_unix
	return clampf(elapsed / current_crop.grow_time_sec, 0.0, 1.0)

func is_mature() -> bool:
	return current_crop != null and get_progress() >= 1.0

func update_growth_visual() -> void:
	var new_stage: Stage = Stage.EMPTY
	if current_crop != null:
		var pct: float = get_progress()
		if pct >= 1.0:
			new_stage = Stage.MATURE
		elif pct >= 0.45:
			new_stage = Stage.SPROUT
		else:
			new_stage = Stage.SEED
	if new_stage != stage:
		stage = new_stage
		stage_changed.emit(stage)
	if _stage_label:
		match stage:
			Stage.EMPTY: _stage_label.text = "[Soil]"
			Stage.SEED: _stage_label.text = "%s Seed" % current_crop.icon
			Stage.SPROUT: _stage_label.text = "%s %d%%" % [current_crop.icon, int(get_progress() * 100.0)]
			Stage.MATURE: _stage_label.text = "%s READY!" % current_crop.icon

func harvest() -> bool:
	if not is_mature():
		return false
	var crop: ItemData = current_crop
	if not InventoryManager.add_item(crop, crop.harvest_yield):
		return false # Granary (Silo) is full!
	InventoryManager.add_rewards(0, crop.xp_reward)
	current_crop = null
	planted_at_unix = 0.0
	update_growth_visual()
	harvested.emit(crop, crop.harvest_yield)
	return true

func serialize() -> Dictionary:
	return {
		"crop_id": str(current_crop.id) if current_crop else "",
		"planted_at_unix": planted_at_unix
	}

func deserialize(data: Dictionary) -> void:
	var cid: String = str(data.get("crop_id", ""))
	if cid != "":
		current_crop = InventoryManager.get_item(StringName(cid))
		planted_at_unix = float(data.get("planted_at_unix", Time.get_unix_time_from_system()))
	else:
		current_crop = null
		planted_at_unix = 0.0
	update_growth_visual()
