extends CharacterBody3D

@export var walk_speed: float = 4.6
@export var run_speed: float = 7.2
@export var jump_velocity: float = 5.4
@export var gravity: float = 15.0

var cam_yaw: float = 0.0
var cam_pitch: float = -0.32
var cam_dist: float = 6.2
var _dragging_cam: bool = false
var _one_shot: float = 0.0
var _cur_anim: String = ""

var anim_player: AnimationPlayer
var model_root: Node3D
var spring_arm: SpringArm3D
var cam_pivot: Node3D
var tool_nodes: Dictionary = {}

func _ready() -> void:
	# Instantiate rigged Blender 5.3 Humano A-pose farmer!
	var scene: PackedScene = load("res://models/farmer_human.glb")
	if scene:
		model_root = scene.instantiate()
		model_root.name = "FarmerModel"
		add_child(model_root)
		anim_player = _find_anim_player(model_root)
		_attach_tools(model_root)
		_play_anim("Idle")

	# Capsule collider
	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.30
	cap.height = 1.74
	col.shape = cap
	col.position.y = 0.87
	add_child(col)

	# Smooth SpringArm3D third-person camera
	cam_pivot = Node3D.new()
	cam_pivot.position.y = 1.38
	add_child(cam_pivot)

	spring_arm = SpringArm3D.new()
	spring_arm.spring_length = cam_dist
	spring_arm.collision_mask = 0
	cam_pivot.add_child(spring_arm)

	var cam := Camera3D.new()
	cam.fov = 52.0
	cam.current = true
	spring_arm.add_child(cam)

func _find_anim_player(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer:
		return n
	for c in n.get_children():
		var r := _find_anim_player(c)
		if r:
			return r
	return null

func _find_skeleton(n: Node) -> Skeleton3D:
	if n is Skeleton3D:
		return n
	for c in n.get_children():
		var r := _find_skeleton(c)
		if r:
			return r
	return null

func _attach_tools(root: Node3D) -> void:
	var skel := _find_skeleton(root)
	if not skel:
		return
	var bone_idx := skel.find_bone("ToolSocket_R")
	if bone_idx < 0:
		return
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
	if not anim_player or not anim_player.has_animation(name):
		return
	if _cur_anim == name:
		return
	var anim := anim_player.get_animation(name)
	if name in ["Idle", "Walk", "Run", "Water", "Fish_Idle", "Fish_Reel", "Sit"]:
		anim.loop_mode = Animation.LOOP_LINEAR
	else:
		anim.loop_mode = Animation.LOOP_NONE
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
			cam_dist = clampf(cam_dist - 0.6, 3.0, 14.0)
			spring_arm.spring_length = cam_dist
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			cam_dist = clampf(cam_dist + 0.6, 3.0, 14.0)
			spring_arm.spring_length = cam_dist
		elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			_do_tool_action()
	elif event is InputEventMouseMotion and _dragging_cam:
		cam_yaw -= event.relative.x * 0.0055
		cam_pitch = clampf(cam_pitch - event.relative.y * 0.0045, -1.05, 0.18)
	elif event is InputEventKey and event.pressed:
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
			KEY_F:
				GameManager.advance_day()
		GameManager.state_changed.emit()

func _do_tool_action() -> void:
	var t := GameManager.selected_tool
	match t:
		"hoe":
			if GameManager.spend_stamina(3.0):
				play_action("Hoe", 0.95)
		"water":
			if GameManager.spend_stamina(2.0):
				play_action("Water", 1.15)
		"scythe":
			if GameManager.spend_stamina(2.5):
				play_action("Scythe", 0.85)
		"seed":
			if GameManager.seeds > 0:
				GameManager.seeds -= 1
				play_action("Plant", 0.85)
				GameManager.state_changed.emit()
		"rod":
			play_action("Fish_Cast", 1.05)
		_:
			play_action("Harvest", 0.95)

func _physics_process(delta: float) -> void:
	# Sync equipped 3D tool visibility
	for k in tool_nodes.keys():
		tool_nodes[k].visible = (k == GameManager.selected_tool)

	# Smooth camera pivot update
	cam_pivot.rotation = Vector3(cam_pitch, cam_yaw, 0.0)

	# Gravity & Jump
	if not is_on_floor():
		velocity.y -= gravity * delta
	elif Input.is_action_just_pressed("jump"):
		velocity.y = jump_velocity
		play_action("Jump", 0.75)

	# Movement relative to camera yaw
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
			var target_yaw := atan2(dir.x, dir.z)
			model_root.rotation.y = lerp_angle(model_root.rotation.y, target_yaw, delta * 12.0)
	else:
		velocity.x = lerpf(velocity.x, 0.0, delta * 10.0)
		velocity.z = lerpf(velocity.z, 0.0, delta * 10.0)

	move_and_slide()

	# Animation state machine
	if _one_shot > 0.0:
		_one_shot -= delta
	elif not is_on_floor():
		_play_anim("Jump")
	elif dir.length() > 0.1:
		_play_anim("Run" if sprinting else "Walk")
	else:
		_play_anim("Idle")

	# Broadcast live pose to 24/7 multiplayer server
	var yaw := model_root.rotation.y if model_root else 0.0
	MPClient.send_pose(global_position, yaw, _cur_anim, GameManager.selected_tool)
