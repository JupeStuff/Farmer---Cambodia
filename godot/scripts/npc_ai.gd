extends Node3D

@export var voice_id: String = "mira"
@export var npc_name: String = "Bopha"
@export var npc_role: String = "Villager"
@export var shirt_tint: Color = Color(0.72, 0.34, 0.36)
@export var shelter_pos: Vector3 = Vector3(13.5, 0, -3.5)
@export var line_km: String = "ជម្រាបសួរ!"
@export var line_rom: String = "Choum reap sour!"
@export var line_en: String = "Hello!"
@export var tip_km: String = "ដាំសណ្ដែកបាយក្បែរស្រូវ ដើម្បីឱ្យដីកាន់តែមានជីជាតិ!"
@export var tip_rom: String = "Dam sandaek bay kbae srov!"
@export var tip_en: String = "Keep your rice plots watered daily for a faster harvest!"

var friendship: int = 1
var _home: Vector3
var _target: Vector3
var _wait: float = 4.0
var _anim: AnimationPlayer
var _voice_player: AudioStreamPlayer
var prompt_lbl: Label3D
var name_lbl: Label3D

func _ready() -> void:
	_home = position
	_target = position
	var ps: PackedScene = load("res://models/farmer_human.glb")
	if ps:
		var m: Node3D = ps.instantiate()
		add_child(m)
		_tint_shirt(m)
		_anim = _find_ap(m)
		if _anim and _anim.has_animation("Idle"):
			_anim.play("Idle")

	_voice_player = AudioStreamPlayer.new()
	_voice_player.volume_db = 0.0
	add_child(_voice_player)

	name_lbl = Label3D.new()
	name_lbl.text = "%s · ♥%d" % [npc_name, friendship]
	name_lbl.position.y = 2.04
	name_lbl.font_size = 34
	name_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	name_lbl.modulate = Color(1.0, 0.93, 0.76)
	name_lbl.outline_size = 8
	add_child(name_lbl)

	prompt_lbl = Label3D.new()
	prompt_lbl.text = "[E] Talk (Khmer Voice)"
	prompt_lbl.position.y = 2.34
	prompt_lbl.font_size = 24
	prompt_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	prompt_lbl.modulate = Color(0.78, 0.96, 0.68)
	prompt_lbl.outline_size = 6
	prompt_lbl.visible = false
	add_child(prompt_lbl)

func get_mood() -> String:
	if GameManager.weather == "rainy":
		return "rain"
	var hr := GameManager.time_min / 60.0
	if hr < 11.5:
		return "morning"
	if hr >= 17.5:
		return "evening"
	return "greet"

func speak_khmer(mood_override: String = "") -> void:
	if not _voice_player:
		return
	var mood := mood_override if mood_override != "" else get_mood()
	var path := "res://assets/voices/%s_%s.mp3" % [voice_id, mood]
	if ResourceLoader.exists(path):
		var stream: AudioStream = load(path)
		if stream:
			_voice_player.stop()
			_voice_player.stream = stream
			_voice_player.play()
			if _anim and _anim.has_animation("Wave"):
				_anim.play("Wave", 0.14)

func add_friendship() -> int:
	friendship = mini(5, friendship + 1)
	if name_lbl:
		name_lbl.text = "%s · ♥%d" % [npc_name, friendship]
	speak_khmer("greet")
	return friendship

func _tint_shirt(n: Node) -> void:
	if n is MeshInstance3D and (n.name.contains("Shirt") or n.name.contains("Sleeve")):
		var mi := n as MeshInstance3D
		var mat: Material = mi.get_active_material(0)
		if mat is StandardMaterial3D:
			var dup := mat.duplicate() as StandardMaterial3D
			dup.albedo_color = shirt_tint
			mi.set_surface_override_material(0, dup)
	for c in n.get_children():
		_tint_shirt(c)

func _find_ap(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer: return n
	for c in n.get_children():
		var r := _find_ap(c)
		if r: return r
	return null

func _process(delta: float) -> void:
	var player := get_tree().get_first_node_in_group("player") as Node3D
	if player and prompt_lbl:
		prompt_lbl.visible = global_position.distance_to(player.global_position) < 4.0

	if GameManager.weather == "rainy":
		_target = shelter_pos
	elif _wait > 0.0:
		_wait -= delta
		if _anim and _anim.has_animation("Idle") and _anim.current_animation != "Idle" and _anim.current_animation != "Wave":
			_anim.play("Idle", 0.2)
		if _wait <= 0.0:
			_target = _home + Vector3(randf_range(-2.6, 2.6), 0, randf_range(-2.2, 2.2))
		return

	var diff := _target - position
	diff.y = 0.0
	if diff.length() < 0.25:
		_wait = randf_range(5.5, 10.0)
	else:
		var d := diff.normalized()
		position += d * 0.85 * delta
		rotation.y = lerp_angle(rotation.y, atan2(d.x, d.z), delta * 6.0)
		if _anim and _anim.has_animation("Walk") and _anim.current_animation != "Walk":
			_anim.play("Walk", 0.2)
