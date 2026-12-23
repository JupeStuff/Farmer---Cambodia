class_name AnimalPen
extends Node2D
## Livestock pen for Jomka: Water Buffalo (milk), Native Chicken (eggs), and Duck (duck eggs).
## Feeding the required crop-based feed starts a real-time Unix timestamp collection timer.

signal fed(feed_item: ItemData)
signal product_collected(product: ItemData, amount: int)

@export var pen_name: String = "Water Buffalo Pen"
@export var product_item: ItemData
@export var feed_item: ItemData
@export var feed_amount: int = 1
@export var produce_time_sec: float = 35.0
@export var ready_at_unix: float = 0.0

var is_fed: bool = false
var _status_lbl: Label

func _ready() -> void:
	_status_lbl = Label.new()
	_status_lbl.position = Vector2(-36, -48)
	add_child(_status_lbl)
	_refresh_label()

func _process(_delta: float) -> void:
	_refresh_label()

func feed() -> bool:
	if is_fed or not feed_item:
		return false
	if not InventoryManager.remove_item(feed_item, feed_amount):
		return false
	is_fed = true
	ready_at_unix = Time.get_unix_time_from_system() + produce_time_sec
	fed.emit(feed_item)
	_refresh_label()
	return true

func is_ready() -> bool:
	return is_fed and Time.get_unix_time_from_system() >= ready_at_unix

func collect() -> bool:
	if not is_ready() or not product_item:
		return false
	if not InventoryManager.add_item(product_item, product_item.harvest_yield):
		return false # Stilt Barn full!
	InventoryManager.add_rewards(0, product_item.xp_reward)
	is_fed = false
	ready_at_unix = 0.0
	product_collected.emit(product_item, product_item.harvest_yield)
	_refresh_label()
	return true

func _refresh_label() -> void:
	if not _status_lbl or not product_item:
		return
	if not is_fed:
		_status_lbl.text = "Feed %dx %s" % [feed_amount, feed_item.icon if feed_item else "🌾"]
	elif is_ready():
		_status_lbl.text = "%s COLLECT!" % product_item.icon
	else:
		var left: int = maxi(1, int(ceil(ready_at_unix - Time.get_unix_time_from_system())))
		_status_lbl.text = "%s %ds" % [product_item.icon, left]

func serialize() -> Dictionary:
	return {
		"is_fed": is_fed,
		"ready_at_unix": ready_at_unix
	}

func deserialize(data: Dictionary) -> void:
	is_fed = bool(data.get("is_fed", false))
	ready_at_unix = float(data.get("ready_at_unix", 0.0))
	_refresh_label()
