class_name GridPlacementManager
extends Node2D
## Isometric Grid & Placement Manager using Godot 4.3+ TileMapLayer coordinate math.
## Handles mouse/touch snap-to-grid, occupancy checks, placing, and moving
## crop plots, animal pens, production buildings, and tropical decorations.

signal object_placed(cell: Vector2i, node: Node2D)
signal object_moved(from_cell: Vector2i, to_cell: Vector2i, node: Node2D)
signal invalid_placement(cell: Vector2i)

@export var tile_map_layer: TileMapLayer
@export var grid_width: int = 24
@export var grid_height: int = 18
@export var iso_tile_size: Vector2 = Vector2(96.0, 48.0)

## Occupancy map: Vector2i -> { "node": Node2D, "footprint": Vector2i, "kind": String }
var occupied_cells: Dictionary = {}
var _ghost_node: Node2D = null
var _ghost_footprint: Vector2i = Vector2i.ONE
var _moving_node: Node2D = null
var _moving_origin: Vector2i = Vector2i(-999, -999)

func screen_to_grid(screen_pos: Vector2) -> Vector2i:
	var local_pos: Vector2 = to_local(get_canvas_transform().affine_inverse() * screen_pos)
	if tile_map_layer:
		return tile_map_layer.local_to_map(tile_map_layer.to_local(to_global(local_pos)))
	# Pure 2:1 isometric fallback when no TileMapLayer is attached
	var hw: float = iso_tile_size.x * 0.5
	var hh: float = iso_tile_size.y * 0.5
	var gx: int = floori((local_pos.x / hw + local_pos.y / hh) * 0.5)
	var gy: int = floori((local_pos.y / hh - local_pos.x / hw) * 0.5)
	return Vector2i(gx, gy)

func grid_to_world(cell: Vector2i) -> Vector2:
	if tile_map_layer:
		return tile_map_layer.to_global(tile_map_layer.map_to_local(cell))
	var hw: float = iso_tile_size.x * 0.5
	var hh: float = iso_tile_size.y * 0.5
	return to_global(Vector2((cell.x - cell.y) * hw, (cell.x + cell.y) * hh))

func is_in_bounds(cell: Vector2i, footprint: Vector2i = Vector2i.ONE) -> bool:
	return cell.x >= 0 and cell.y >= 0 and cell.x + footprint.x <= grid_width and cell.y + footprint.y <= grid_height

func can_place(cell: Vector2i, footprint: Vector2i = Vector2i.ONE, ignore_node: Node2D = null) -> bool:
	if not is_in_bounds(cell, footprint):
		return false
	for x in range(footprint.x):
		for y in range(footprint.y):
			var c: Vector2i = cell + Vector2i(x, y)
			if occupied_cells.has(c):
				var existing: Dictionary = occupied_cells[c]
				if existing.get("node") != ignore_node:
					return false
	return true

func place_object(cell: Vector2i, node: Node2D, footprint: Vector2i = Vector2i.ONE, kind: String = "building") -> bool:
	if not can_place(cell, footprint):
		invalid_placement.emit(cell)
		return false
	if node.get_parent() != self:
		add_child(node)
	node.global_position = grid_to_world(cell)
	node.z_index = cell.x + cell.y
	for x in range(footprint.x):
		for y in range(footprint.y):
			occupied_cells[cell + Vector2i(x, y)] = { "node": node, "footprint": footprint, "kind": kind, "origin": cell }
	object_placed.emit(cell, node)
	return true

func start_move(cell: Vector2i) -> bool:
	if not occupied_cells.has(cell):
		return false
	var entry: Dictionary = occupied_cells[cell]
	_moving_node = entry["node"] as Node2D
	_moving_origin = entry["origin"] as Vector2i
	_ghost_footprint = entry["footprint"] as Vector2i
	return _moving_node != null

func confirm_move(target_cell: Vector2i) -> bool:
	if not _moving_node:
		return false
	if not can_place(target_cell, _ghost_footprint, _moving_node):
		invalid_placement.emit(target_cell)
		return false
	var old_entry: Dictionary = occupied_cells.get(_moving_origin, {})
	var kind: String = str(old_entry.get("kind", "building"))
	# Clear old cells
	for x in range(_ghost_footprint.x):
		for y in range(_ghost_footprint.y):
			occupied_cells.erase(_moving_origin + Vector2i(x, y))
	# Assign new cells
	_moving_node.global_position = grid_to_world(target_cell)
	_moving_node.z_index = target_cell.x + target_cell.y
	for x in range(_ghost_footprint.x):
		for y in range(_ghost_footprint.y):
			occupied_cells[target_cell + Vector2i(x, y)] = { "node": _moving_node, "footprint": _ghost_footprint, "kind": kind, "origin": target_cell }
	var moved: Node2D = _moving_node
	var origin: Vector2i = _moving_origin
	_moving_node = null
	object_moved.emit(origin, target_cell, moved)
	return true

func get_node_at(cell: Vector2i) -> Node2D:
	if not occupied_cells.has(cell):
		return null
	return occupied_cells[cell]["node"] as Node2D

func _unhandled_input(event: InputEvent) -> void:
	if not _moving_node:
		return
	if event is InputEventMouseMotion or event is InputEventScreenDrag:
		var cell: Vector2i = screen_to_grid(event.position)
		_moving_node.global_position = grid_to_world(cell)
		_moving_node.modulate = Color(0.7, 1.0, 0.7, 0.75) if can_place(cell, _ghost_footprint, _moving_node) else Color(1.0, 0.5, 0.5, 0.75)
	elif (event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT) or (event is InputEventScreenTouch and event.pressed):
		var target: Vector2i = screen_to_grid(event.position)
		_moving_node.modulate = Color.WHITE
		confirm_move(target)
