class_name JomkaDatabase
extends RefCounted
## Central catalog factory creating all authentic Cambodian Jomka ItemData & RecipeData resources.
## You can also save any of these as `.tres` files in res://data/items/ for Inspector editing.

var items: Dictionary = {}    # StringName -> ItemData
var recipes: Dictionary = {}  # StringName -> RecipeData

func _init() -> void:
	_build_items()
	_build_recipes()

func _add_item(
	id: StringName, name: String, icon: String, cat: ItemData.Category,
	coins: int, xp: int, lvl: int = 1, grow_sec: float = 0.0,
	yield_amt: int = 2, feed_id: StringName = &""
) -> ItemData:
	var it := ItemData.new()
	it.id = id
	it.display_name = name
	it.icon = icon
	it.category = cat
	it.base_coin_value = coins
	it.xp_reward = xp
	it.unlock_level = lvl
	it.grow_time_sec = grow_sec
	it.harvest_yield = yield_amt
	it.feed_item_id = feed_id
	items[id] = it
	return it

func _add_recipe(
	id: StringName, name: String, building_id: StringName,
	ingredients: Dictionary, output_id: StringName, output_count: int,
	craft_sec: float, lvl: int
) -> RecipeData:
	var r := RecipeData.new()
	r.id = id
	r.display_name = name
	r.building_id = building_id
	r.ingredients = ingredients
	r.output_item = items[output_id]
	r.output_count = output_count
	r.craft_time_sec = craft_sec
	r.unlock_level = lvl
	recipes[id] = r
	return r

func _build_items() -> void:
	# --- 6 Authentic Cambodian Crops (Granary / Silo) ---
	_add_item(&"sticky_rice", "Sticky Rice", "🌾", ItemData.Category.CROP, 18, 8, 1, 18.0, 2)
	_add_item(&"sugar_palm", "Sugar Palm", "🌴", ItemData.Category.CROP, 28, 12, 1, 28.0, 2)
	_add_item(&"mango", "Mango", "🥭", ItemData.Category.CROP, 36, 15, 2, 34.0, 2)
	_add_item(&"coconut", "Coconut", "🥥", ItemData.Category.CROP, 42, 18, 2, 40.0, 2)
	_add_item(&"chili", "Chili", "🌶️", ItemData.Category.CROP, 32, 14, 1, 24.0, 2)
	_add_item(&"lemongrass", "Lemongrass", "🌿", ItemData.Category.CROP, 26, 11, 1, 22.0, 2)

	# --- 3 Livestock Goods (Stilt Barn) ---
	_add_item(&"buffalo_milk", "Buffalo Milk", "🥛", ItemData.Category.ANIMAL, 68, 20, 1, 35.0, 1, &"sticky_rice")
	_add_item(&"chicken_egg", "Chicken Egg", "🥚", ItemData.Category.ANIMAL, 36, 12, 1, 25.0, 1, &"sticky_rice")
	_add_item(&"duck_egg", "Duck Egg", "🥚", ItemData.Category.ANIMAL, 48, 16, 2, 30.0, 1, &"lemongrass")
	_add_item(&"river_fish", "Mekong Fish", "🐟", ItemData.Category.ANIMAL, 56, 18, 1)

	# --- Materials (Stilt Barn) ---
	_add_item(&"bamboo", "Bamboo", "🎋", ItemData.Category.MATERIAL, 20, 6, 1, 20.0, 2)
	_add_item(&"rice_flour", "Rice Flour", "🥡", ItemData.Category.MATERIAL, 52, 16, 1)
	_add_item(&"palm_sugar", "Palm Sugar", "🍯", ItemData.Category.MATERIAL, 72, 22, 1)

	# --- Crafted Village Goods (Stilt Barn) ---
	_add_item(&"mango_sticky_rice", "Sticky Rice w/ Mango", "🍚", ItemData.Category.CRAFTED, 145, 36, 2)
	_add_item(&"chili_paste", "Chili Paste", "🫙", ItemData.Category.CRAFTED, 118, 30, 1)
	_add_item(&"coconut_sweets", "Coconut Sweets", "🍬", ItemData.Category.CRAFTED, 155, 38, 2)
	_add_item(&"bamboo_basket", "Bamboo Basket", "🧺", ItemData.Category.CRAFTED, 95, 25, 1)
	_add_item(&"lemongrass_tea", "Lemongrass Tea", "🍵", ItemData.Category.CRAFTED, 132, 32, 1)
	_add_item(&"fresh_butter", "Fresh Butter", "🧈", ItemData.Category.CRAFTED, 165, 40, 1)
	_add_item(&"mango_lassi", "Mango Lassi", "🥤", ItemData.Category.CRAFTED, 185, 44, 2)

func _build_recipes() -> void:
	# Rice Mill
	_add_recipe(&"mill_flour", "Mill Rice Flour", &"rice_mill",
		{ items[&"sticky_rice"]: 2 }, &"rice_flour", 1, 18.0, 1)
	# Sugar Palm Boiler
	_add_recipe(&"boil_sugar", "Boil Palm Sugar", &"sugar_boiler",
		{ items[&"sugar_palm"]: 2 }, &"palm_sugar", 1, 24.0, 1)
	# Village Kitchen
	_add_recipe(&"cook_mango_rice", "Sticky Rice w/ Mango", &"village_kitchen",
		{ items[&"sticky_rice"]: 2, items[&"mango"]: 1, items[&"coconut"]: 1 }, &"mango_sticky_rice", 1, 30.0, 2)
	_add_recipe(&"cook_chili_paste", "Chili Paste", &"village_kitchen",
		{ items[&"chili"]: 2, items[&"lemongrass"]: 1 }, &"chili_paste", 1, 22.0, 1)
	_add_recipe(&"cook_coconut_sweets", "Coconut Sweets", &"village_kitchen",
		{ items[&"coconut"]: 2, items[&"palm_sugar"]: 1 }, &"coconut_sweets", 1, 28.0, 2)
	# Bamboo Weaving Workshop
	_add_recipe(&"weave_basket", "Weave Bamboo Basket", &"bamboo_workshop",
		{ items[&"bamboo"]: 2 }, &"bamboo_basket", 1, 20.0, 1)
	# Lemongrass Tea House
	_add_recipe(&"brew_tea", "Lemongrass Tea", &"tea_house",
		{ items[&"lemongrass"]: 2, items[&"palm_sugar"]: 1 }, &"lemongrass_tea", 1, 22.0, 1)
	# Buffalo Dairy Press
	_add_recipe(&"churn_butter", "Fresh Butter", &"dairy_press",
		{ items[&"buffalo_milk"]: 2 }, &"fresh_butter", 1, 28.0, 1)
	_add_recipe(&"blend_lassi", "Mango Lassi", &"dairy_press",
		{ items[&"buffalo_milk"]: 1, items[&"mango"]: 1 }, &"mango_lassi", 1, 24.0, 2)

func get_item(id: StringName) -> ItemData:
	return items.get(id) as ItemData

func get_recipes_for_building(building_id: StringName) -> Array[RecipeData]:
	var out: Array[RecipeData] = []
	for r in recipes.values():
		var rd: RecipeData = r as RecipeData
		if rd and rd.building_id == building_id:
			out.append(rd)
	return out
