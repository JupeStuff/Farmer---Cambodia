extends Node3D

@export var npc_name: String = "Bopha"
@export var line_km: String = "ជម្រាបសួរ!"
@export var line_en: String = "Hello!"

var _home: Vector3
var _target: Vector3
var _wait: float = 4.0
var _anim: AnimationPlayer

func _ready() -> void:
	_home = position
	_target = position
	var ps: PackedScene = load("res://models/farmer_human.glb")
	if ps:
		var m: Node3D = ps.instantiate()
		add_child(m)
		_anim = _find_ap(m)
		if _anim and _anim.has_animation("Idle"):
			_anim.play("Idle")

	var lbl := Label3D.new()
	lbl.text = npc_name
	lbl.position.y = 2.05
	lbl.font_size = 36
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = Color(1.0, 0.92, 0.72)
	lbl.outline_size = 8
	add_child(lbl)

func _find_ap(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer: return n
	for c in n.get_children():
		var r := _find_ap(c)
		if r: return r
	return null

func _process(delta: float) -> void:
	if GameManager.weather == "rainy":
		_target = Vector3(13.5, 0, -5.0) # Gather under village market awning in rain!
	elif _wait > 0.0:
		_wait -= delta
		if _anim and _anim.has_animation("Idle") and _anim.current_animation != "Idle":
			_anim.play("Idle", 0.2)
		if _wait <= 0.0:
			_target = _home + Vector3(randf_range(-2.6, 2.6), 0, randf_range(-2.2, 2.2))
		return

	var diff := _target - position
	diff.y = 0.0
	if diff.length() < 0.25:
		_wait = randf_range(5.0, 9.0)
	else:
		var d := diff.normalized()
		position += d * 0.9 * delta
		rotation.y = lerp_angle(rotation.y, atan2(d.x, d.z), delta * 6.0)
		if _anim and _anim.has_animation("Walk") and _anim.current_animation != "Walk":
			_anim.play("Walk", 0.2)
