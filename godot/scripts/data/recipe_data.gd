class_name RecipeData
extends Resource
## Data-driven production recipe for Jomka buildings:
## Rice Mill, Sugar Palm Boiler, Village Kitchen, and Bamboo Weaving Workshop.

@export var id: StringName = &""
@export var display_name: String = ""
@export var building_id: StringName = &"rice_mill"
## Dictionary mapping ItemData -> int (required ingredient quantity)
@export var ingredients: Dictionary = {}
@export var output_item: ItemData
@export_range(1, 10, 1) var output_count: int = 1
@export_range(1, 86400, 1) var craft_time_sec: float = 18.0
@export_range(1, 100, 1) var unlock_level: int = 1

func get_ingredients_summary() -> String:
	var parts: Array[String] = []
	for key in ingredients.keys():
		var item: ItemData = key as ItemData
		if item:
			parts.append("%dx %s" % [int(ingredients[key]), item.display_name])
	return ", ".join(parts)
