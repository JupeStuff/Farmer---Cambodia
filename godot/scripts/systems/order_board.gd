class_name OrderBoard
extends Node
## Village Order Board generator for Jomka.
## Generates random villager requests scaled to InventoryManager.level, rewarding Coins & XP.

signal orders_updated(orders: Array)
signal order_fulfilled(order: Dictionary)

const VILLAGERS: Array[String] = [
	"Bopha (Lotus Seller)",
	"Sokha (Market Elder)",
	"Dara (Rice Farmer)",
	"Rith (Bamboo Weaver)",
	"Chann (Village Chef)"
]

var orders: Array[Dictionary] = []
var max_orders: int = 3

func _ready() -> void:
	refresh_orders()

func refresh_orders() -> void:
	orders.clear()
	for i in range(max_orders):
		orders.append(generate_order(InventoryManager.level))
	orders_updated.emit(orders)

func generate_order(player_level: int) -> Dictionary:
	var eligible: Array[ItemData] = []
	for it in InventoryManager.db.items.values():
		var item: ItemData = it as ItemData
		if item and item.unlock_level <= player_level:
			eligible.append(item)
	if eligible.is_empty():
		eligible.append(InventoryManager.get_item(&"sticky_rice"))

	var chosen: ItemData = eligible[randi() % eligible.size()]
	var qty: int = randi_range(1, mini(5, 1 + player_level))
	var coin_reward: int = int(round(chosen.base_coin_value * qty * 1.4))
	var xp_reward: int = int(round(maxi(8, chosen.xp_reward) * qty * 1.25))
	return {
		"id": "ord_%d_%d" % [Time.get_ticks_msec(), randi()],
		"villager": VILLAGERS[randi() % VILLAGERS.size()],
		"item_id": str(chosen.id),
		"qty": qty,
		"coins": coin_reward,
		"xp": xp_reward
	}

func can_fulfill(order_index: int) -> bool:
	if order_index < 0 or order_index >= orders.size():
		return false
	var o: Dictionary = orders[order_index]
	return InventoryManager.get_count(StringName(str(o["item_id"]))) >= int(o["qty"])

func fulfill_order(order_index: int) -> bool:
	if not can_fulfill(order_index):
		return false
	var o: Dictionary = orders[order_index]
	var item: ItemData = InventoryManager.get_item(StringName(str(o["item_id"])))
	if not InventoryManager.remove_item(item, int(o["qty"])):
		return false
	InventoryManager.add_rewards(int(o["coins"]), int(o["xp"]))
	order_fulfilled.emit(o)
	orders[order_index] = generate_order(InventoryManager.level)
	orders_updated.emit(orders)
	return true
