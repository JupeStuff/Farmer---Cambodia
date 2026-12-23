extends Node

signal state_changed
signal weather_changed(weather_id: String)
signal day_changed(day: int, season: String)
signal toast_requested(msg: String)
signal npc_dialog_requested(npc_node: Node3D)
signal action_prompt_changed(msg: String)
signal mp_dialog_requested

var guide_done := {
	"till": false,
	"plant": false,
	"water": false,
	"talk": false,
	"fish": false,
	"sell": false
}

var money: int = 420
var stamina: float = 100.0
var max_stamina: float = 100.0
var day: int = 1
var season_index: int = 0
var seasons := ["Dry Season", "Monsoon", "Harvest", "Cool Season"]

# Realistic slow pacing (~20 real min per day at 1x)
var time_min: float = 16.0 * 60.0 + 30.0 # Start in gorgeous golden afternoon light!
var speed_mult: float = 1.0
var seconds_per_game_min: float = 1.25

var weather: String = "sunny" # sunny | cloudy | misty | rainy
var weather_timer: float = 190.0

var selected_tool: String = "hand"
var tools := ["hand", "hoe", "water", "scythe", "seed", "rod"]
var inventory := { "rice": 4, "lotus": 2, "egg": 2, "fish": 0 }
var seeds: int = 8

var _accum: float = 0.0

func _process(delta: float) -> void:
	if speed_mult <= 0.0:
		return
	_accum += delta * speed_mult
	if _accum >= seconds_per_game_min:
		var mins := _accum / seconds_per_game_min
		_accum = 0.0
		time_min += mins
		if time_min >= 23.0 * 60.0:
			advance_day()
		state_changed.emit()

	weather_timer -= delta
	if weather_timer <= 0.0:
		weather_timer = randf_range(160.0, 280.0)
		var roll := randf()
		if season_index == 1:
			weather = "rainy" if roll < 0.45 else ("cloudy" if roll < 0.8 else "sunny")
		else:
			weather = "sunny" if roll < 0.55 else ("cloudy" if roll < 0.8 else "misty")
		weather_changed.emit(weather)

func advance_day() -> void:
	day += 1
	time_min = 7.0 * 60.0
	stamina = max_stamina
	if day > 7:
		day = 1
		season_index = (season_index + 1) % seasons.size()
	day_changed.emit(day, seasons[season_index])
	toast_requested.emit("New dawn — %s · Day %d" % [seasons[season_index], day])
	state_changed.emit()

func format_clock() -> String:
	var h := int(time_min / 60.0) % 24
	var m := int(time_min) % 60
	return "%02d:%02d" % [h, m]

func spend_stamina(amt: float) -> bool:
	if stamina < amt:
		toast_requested.emit("Low stamina — press F to rest until morning!")
		return false
	stamina = maxf(0.0, stamina - amt)
	state_changed.emit()
	return true

func add_money(amt: int) -> void:
	money += amt
	state_changed.emit()

func sell_all_produce() -> int:
	var total := int(inventory.get("rice", 0)) * 32 + int(inventory.get("lotus", 0)) * 62 + int(inventory.get("egg", 0)) * 36 + int(inventory.get("fish", 0)) * 55
	if total > 0:
		inventory["rice"] = 0
		inventory["lotus"] = 0
		inventory["egg"] = 0
		inventory["fish"] = 0
		add_money(total)
		guide_done["sell"] = true
		toast_requested.emit("Sold harvest at Kampong Market for +%d Riel!" % total)
	else:
		toast_requested.emit("Basket is empty — harvest Jasmine Rice or go fishing first!")
	return total

func buy_seeds(qty: int = 5, cost: int = 60) -> bool:
	if money < cost:
		toast_requested.emit("Need %d Riel to buy seeds!" % cost)
		return false
	money -= cost
	seeds += qty
	toast_requested.emit("Bought %d Jasmine Rice seeds (-%d Riel)" % [qty, cost])
	state_changed.emit()
	return true
