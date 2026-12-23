class_name ItemData
extends Resource
## Data-driven item definition for Jomka (crops, animal goods, crafted dishes, materials).
## Attach or instantiate `.tres` files in the Inspector to add new items with zero code changes.

enum Category {
	CROP,      ## Stored in the Granary (Silo)
	ANIMAL,    ## Stored in the Stilt Barn
	CRAFTED,   ## Stored in the Stilt Barn
	MATERIAL   ## Stored in the Stilt Barn
}

@export var id: StringName = &""
@export var display_name: String = ""
@export var icon: String = "🌾"
@export var category: Category = Category.CROP
@export_range(1, 10000, 1) var base_coin_value: int = 10
@export_range(0, 1000, 1) var xp_reward: int = 5
@export_range(1, 100, 1) var unlock_level: int = 1

## Optional crop / animal metadata (kept on ItemData for compact single-resource authoring)
@export_range(0, 86400, 1) var grow_time_sec: float = 0.0
@export_range(1, 10, 1) var harvest_yield: int = 2
@export var feed_item_id: StringName = &""

func is_granary_item() -> bool:
	return category == Category.CROP

func get_category_label() -> String:
	match category:
		Category.CROP: return "Crop"
		Category.ANIMAL: return "Animal"
		Category.CRAFTED: return "Crafted"
		Category.MATERIAL: return "Material"
	return "Unknown"
