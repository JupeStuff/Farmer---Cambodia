extends CharacterBody3D

@export var walk_speed: float = 4.6
@export var run_speed: float = 7.4
@export var jump_velocity: float = 5.4
@export var gravity: float = 15.0

var cam_yaw: float = 0.0
var cam_pitch: float = -0.30
var cam_dist: float = 7.0
var _dragging_cam: bool = false
var _one_shot: float = 0.0
var _cur_anim: String = ""

var anim_player: AnimationPlayer
var model_root: Node3D
var spring_arm: SpringArm3D
var cam_pivot: Node3D
var tool_nodes: Dictionary = {}

func _ready() -> void:
	var scene: PackedScene = load("res://models/farmer_human.glb")
	if scene:
		model_root = scene.instantiate()
		model_root.name = "FarmerModel"
		add_child(model_root)
		anim_player = _find_anim_player(model_root)
		_attach_tools(model_root)
		_play_anim("Idle")

	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.30
	cap.height = 1.74
	col.shape = cap
	col.position.y = 0.87
	add_child(col)

	cam_pivot = Node3D.new()
	cam_pivot.position.y = 1.42
	add_child(cam_pivot)

	spring_arm = SpringArm3D.new()
	spring_arm.spring_length = cam_dist
	spring_arm.collision_mask = 1 # Prevents camera from clipping into ground/walls!
	spring_arm.margin = 0.25
	cam_pivot.add_child(spring_arm)

	var cam := Camera3D.new()
	cam.fov = 52.0
	cam.current = true
	spring_arm.add_child(cam)

func _find_anim_player(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer: return n
	for c in n.get_children():
		var r := _find_anim_player(c)
		if r: return r
	return null

func _find_skeleton(n: Node) -> Skeleton3D:
	if n is Skeleton3D: return n
	for c in n.get_children():
		var r := _find_skeleton(c)
		if r: return r
	return null

func _attach_tools(root: Node3D) -> void:
	var skel := _find_skeleton(root)
	if not skel: return
	if skel.find_bone("ToolSocket_R") < 0: return
	var ba := BoneAttachment3D.new()
	ba.bone_name = "ToolSocket_R"
	skel.add_child(ba)

	var map := {
		"hoe": "res://models/tool_hoe.glb",
		"water": "res://models/tool_watering_can.glb",
		"scythe": "res://models/tool_scythe.glb",
		"rod": "res://models/tool_fishing_rod.glb",
		"seed": "res://models/tool_seed_basket.glb"
	}
	for k in map.keys():
		var ps: PackedScene = load(map[k])
		if ps:
			var inst: Node3D = ps.instantiate()
			inst.visible = false
			ba.add_child(inst)
			tool_nodes[k] = inst

func _play_anim(name: String, fade: float = 0.16) -> void:
	if not anim_player or not anim_player.has_animation(name) or _cur_anim == name:
		return
	var anim := anim_player.get_animation(name)
	anim.loop_mode = Animation.LOOP_LINEAR if name in ["Idle", "Walk", "Run", "Water", "Fish_Idle", "Fish_Reel", "Sit"] else Animation.LOOP_NONE
	anim_player.play(name, fade)
	_cur_anim = name

func play_action(name: String, duration: float = 0.9) -> void:
	_one_shot = duration
	_play_anim(name, 0.12)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_RIGHT:
			_dragging_cam = event.pressed
		elif event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			cam_dist = clampf(cam_dist - 0.65, 3.0, 14.0)
			spring_arm.spring_length = cam_dist
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			cam_dist = clampf(cam_dist + 0.65, 3.0, 14.0)
			spring_arm.spring_length = cam_dist
		elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			_do_tool_action()
	elif event is InputEventMouseMotion and _dragging_cam:
		cam_yaw -= event.relative.x * 0.0055
		cam_pitch = clampf(cam_pitch - event.relative.y * 0.0045, -1.02, 0.12)
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_1: GameManager.selected_tool = "hand"
			KEY_2: GameManager.selected_tool = "hoe"
			KEY_3: GameManager.selected_tool = "water"
			KEY_4: GameManager.selected_tool = "scythe"
			KEY_5: GameManager.selected_tool = "seed"
			KEY_6: GameManager.selected_tool = "rod"
			KEY_H:
				play_action("Wave", 1.35)
				MPClient.send_wave()
				GameManager.toast_requested.emit("You waved hello!")
			KEY_E:
				_try_interact_nearest()
			KEY_F:
				GameManager.advance_day()
		GameManager.state_changed.emit()

func _find_nearest_npc(max_dist: float = 4.0) -> Node3D:
	var best: Node3D = null
	var best_d: float = max_dist
	for n in get_tree().get_nodes_in_group("npcs"):
		var d := global_position.distance_to((n as Node3D).global_position)
		if d < best_d:
			best_d = d
			best = n as Node3D
	return best

func _try_interact_nearest() -> void:
	# Check nearest village NPC first
	var best := _find_nearest_npc(4.0)
	if best:
		GameManager.guide_done["talk"] = true
		GameManager.npc_dialog_requested.emit(best)
		return
	# Near Village Market -> Sell harvest!
	if global_position.distance_to(Vector3(13.5, 0, -5.0)) < 5.0:
		GameManager.sell_all_produce()
		return
	_do_tool_action()

func _do_tool_action() -> void:
	var t := GameManager.selected_tool
	var anim_name := "Harvest"
	if t == "hoe":
		if not GameManager.spend_stamina(2.5): return
		anim_name = "Hoe"
	elif t == "water":
		if not GameManager.spend_stamina(1.5): return
		anim_name = "Water"
	elif t == "scythe":
		if not GameManager.spend_stamina(2.0): return
		anim_name = "Scythe"
	elif t == "seed":
		anim_name = "Plant"
	elif t == "rod":
		anim_name = "Fish_Cast"
	play_action(anim_name, 0.9)

	var fwd_dir := Vector3(sin(model_root.rotation.y), 0, cos(model_root.rotation.y)) if model_root else Vector3.FORWARD
	var target_pos := global_position + fwd_dir * 1.15
	var world := get_tree().get_first_node_in_group("world")
	if world and world.has_method("interact_farm_at"):
		var msg: String = world.interact_farm_at(target_pos, t)
		if msg != "":
			GameManager.toast_requested.emit(msg)

func _physics_process(delta: float) -> void:
	for k in tool_nodes.keys():
		tool_nodes[k].visible = (k == GameManager.selected_tool)

	# Smooth Q/E keyboard camera orbit
	if Input.is_key_pressed(KEY_Q): cam_yaw += delta * 1.9
	cam_pivot.rotation = Vector3(cam_pitch, cam_yaw, 0.0)

	if not is_on_floor():
		velocity.y -= gravity * delta
	elif Input.is_action_just_pressed("jump"):
		velocity.y = jump_velocity
		play_action("Jump", 0.72)

	var inp := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var fwd := Vector3(-sin(cam_yaw), 0, -cos(cam_yaw))
	var right := Vector3(cos(cam_yaw), 0, -sin(cam_yaw))
	var dir := (right * inp.x - fwd * inp.y).normalized()
	var sprinting := Input.is_action_pressed("sprint")
	var spd := run_speed if sprinting else walk_speed

	if dir.length() > 0.05:
		velocity.x = lerpf(velocity.x, dir.x * spd, delta * 10.0)
		velocity.z = lerpf(velocity.z, dir.z * spd, delta * 10.0)
		if model_root:
			model_root.rotation.y = lerp_angle(model_root.rotation.y, atan2(dir.x, dir.z), delta * 12.0)
	else:
		velocity.x = lerpf(velocity.x, 0.0, delta * 10.0)
		velocity.z = lerpf(velocity.z, 0.0, delta * 10.0)

	move_and_slide()

	if _one_shot > 0.0:
		_one_shot -= delta
	elif not is_on_floor():
		_play_anim("Jump")
	elif dir.length() > 0.1:
		_play_anim("Run" if sprinting else "Walk")
	else:
		_play_anim("Idle")

	var near_npc := _find_nearest_npc(4.0)
	if near_npc:
		GameManager.action_prompt_changed.emit("[E] Talk to %s (Khmer Voice)" % str(near_npc.get("npc_name")))
	elif global_position.distance_to(Vector3(13.5, 0, -5.0)) < 5.0:
		GameManager.action_prompt_changed.emit("[E] Sell Harvest at Kampong Market")
	elif global_position.z > 11.4 and global_position.z < 18.0:
		GameManager.action_prompt_changed.emit("[Click] Cast Rod (6) into Mekong River")
	elif GameManager.selected_tool == "hoe":
		GameManager.action_prompt_changed.emit("[Click] Till fresh paddy soil")
	elif GameManager.selected_tool == "seed":
		GameManager.action_prompt_changed.emit("[Click] Plant Jasmine Rice on tilled soil")
	elif GameManager.selected_tool == "water":
		GameManager.action_prompt_changed.emit("[Click] Water paddy soil")
	elif GameManager.selected_tool == "hand" or GameManager.selected_tool == "scythe":
		GameManager.action_prompt_changed.emit("[Click] Harvest ripe Jasmine Rice")
	else:
		GameManager.action_prompt_changed.emit("")

	MPClient.send_pose(global_position, model_root.rotation.y if model_root else 0.0, _cur_anim, GameManager.selected_tool)
