extends Control

var _timer: float = 0.0
var _done: bool = false

func _ready() -> void:
	var logo := $Logo as TextureRect
	if logo:
		logo.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_property(logo, "modulate:a", 1.0, 0.9)

func _process(delta: float) -> void:
	if _done:
		return
	_timer += delta
	if _timer >= 2.8:
		_go_main()

func _input(event: InputEvent) -> void:
	if _done:
		return
	if event is InputEventMouseButton and event.pressed:
		_go_main()
	elif event is InputEventKey and event.pressed:
		_go_main()

func _go_main() -> void:
	_done = true
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 0.45)
	tw.tween_callback(func(): get_tree().change_scene_to_file("res://scenes/Main.tscn"))
