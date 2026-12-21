extends Node3D

var sun: DirectionalLight3D
var env: Environment
var windmill_sails: Node3D
var sprinkler_head: Node3D
var boat: Node3D
var remote_avatars: Dictionary = {}
var _t: float = 0.0

func _ready() -> void:
	_setup_atmosphere()
	_build_ground_and_water()
	_place_cambodian_world()
	_scatter_realistic_grass()
	_spawn_player()
	_spawn_npcs()
	MPClient.remote_pose.connect(_on_remote_pose)

func _setup_atmosphere() -> void:
	# Real Godot 4 Physical Golden-Hour Sky + Volumetric Fog + ACES Filmic + SSAO + Glow!
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.28, 0.44, 0.62)
	sky_mat.sky_horizon_color = Color(0.84, 0.72, 0.54)
	sky_mat.ground_bottom_color = Color(0.20, 0.18, 0.12)
	sky_mat.ground_horizon_color = Color(0.76, 0.66, 0.48)
	sky_mat.sun_angle_max = 18.0

	var sky := Sky.new()
	sky.sky_material = sky_mat

	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.85
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.05
	env.ssao_enabled = true
	env.ssao_radius = 1.2
	env.ssao_intensity = 1.6
	env.glow_enabled = true
	env.glow_intensity = 0.35
	env.fog_enabled = true
	env.fog_light_color = Color(0.82, 0.72, 0.56)
	env.fog_density = 0.0085
	env.fog_sky_affect = 0.35
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = 0.012
	env.volumetric_fog_albedo = Color(0.92, 0.82, 0.66)

	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	# Warm golden-hour directional sun with crisp soft shadows
	sun = DirectionalLight3D.new()
	sun.light_color = Color(1.0, 0.88, 0.70)
	sun.light_energy = 2.4
	sun.shadow_enabled = true
	sun.shadow_blur = 1.6
	sun.rotation_degrees = Vector3(-28, -42, 0)
	add_child(sun)

func _build_ground_and_water() -> void:
	# Vast continuous farm terrain using multi-layer procedural meadow/mud/road shader!
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(120, 120)
	pm.subdivide_width = 32
	pm.subdivide_depth = 32
	ground.mesh = pm

	var sm := ShaderMaterial.new()
	sm.shader = load("res://shaders/meadow_terrain.gdshader")
	ground.material_override = sm
	add_child(ground)

	# Static physics floor
	var sb := StaticBody3D.new()
	var col := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(120, 0.5, 120)
	col.shape = bs
	col.position.y = -0.25
	sb.add_child(col)
	add_child(sb)

	# Golden reflective Mekong River south of the farm + Lotus Sanctuary Pond
	var w_shader: Shader = load("res://shaders/mekong_water.gdshader")
	var w_mat := ShaderMaterial.new()
	w_mat.shader = w_shader

	var river := MeshInstance3D.new()
	var rm := PlaneMesh.new()
	rm.size = Vector2(120, 18)
	rm.subdivide_width = 48
	rm.subdivide_depth = 12
	river.mesh = rm
	river.material_override = w_mat
	river.position = Vector3(0, -0.04, 21.5)
	add_child(river)

	var pond := MeshInstance3D.new()
	var pdm := PlaneMesh.new()
	pdm.size = Vector2(8.5, 6.8)
	pdm.subdivide_width = 16
	pdm.subdivide_depth = 16
	pond.mesh = pdm
	pond.material_override = w_mat
	pond.position = Vector3(13.5, -0.03, 5.5)
	add_child(pond)

func _place_glb(path: String, pos: Vector3, rot_y: float = 0.0, sc: float = 1.0) -> Node3D:
	var ps: PackedScene = load(path)
	if not ps:
		return null
	var n: Node3D = ps.instantiate()
	n.position = pos
	n.rotation.y = rot_y
	n.scale = Vector3.ONE * sc
	add_child(n)
	return n

func _place_cambodian_world() -> void:
	# Authentic Cambodian Stilt Houses & Village
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(-11.5, 0, -9.5), 0.12, 1.35)
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(10.5, 0, -10.5), -0.25, 1.2)
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(20.5, 0, -8.5), -1.45, 1.3)
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(20.5, 0, -0.5), -1.6, 1.25)
	_place_glb("res://models/village_market.glb", Vector3(13.5, 0, -6.0), 0.0, 1.3)
	_place_glb("res://models/village_well.glb", Vector3(13.5, 0, -0.8), 0.0, 1.2)
	_place_glb("res://models/khmer_temple_gate.glb", Vector3(6.5, 0, -2.0), 1.57, 1.2)
	_place_glb("res://models/spirit_house.glb", Vector3(10.8, 0, -1.2), 0.4, 1.1)
	_place_glb("res://models/spirit_house.glb", Vector3(-8.2, 0, -8.5), 0.0, 1.0)
	_place_glb("res://models/wooden_bridge.glb", Vector3(-1.5, 0.0, 14.5), 0.0, 1.3)

	# Farm processing stations
	var mill := _place_glb("res://models/rice_mill_windmill.glb", Vector3(-5.0, 0, -8.5), 0.0, 1.25)
	if mill:
		windmill_sails = mill.find_child("Sails", true, false)
	_place_glb("res://models/solar_array.glb", Vector3(-7.6, 0, -8.5), 0.0, 1.25)
	_place_glb("res://models/composter.glb", Vector3(-2.6, 0, -8.5), 0.0, 1.2)
	_place_glb("res://models/preserve_vat.glb", Vector3(-0.4, 0, -8.5), 0.0, 1.2)
	_place_glb("res://models/cheese_press.glb", Vector3(1.8, 0, -8.5), 0.0, 1.2)
	_place_glb("res://models/apiary_hive.glb", Vector3(-3.0, 0, -4.5), 0.2, 1.2)
	_place_glb("res://models/scarecrow.glb", Vector3(-6.2, 0, -3.5), 0.35, 1.15)
	var spr := _place_glb("res://models/sprinkler.glb", Vector3(-5.5, 0, -4.8), 0.0, 1.15)
	if spr:
		sprinkler_head = spr.find_child("Head", true, false)
	_place_glb("res://models/greenhouse.glb", Vector3(-1.0, 0, -5.0), 0.0, 1.6)

	# Sampan river boat & sacred lotus blooms
	boat = _place_glb("res://models/boat_sampan.glb", Vector3(4.5, 0.0, 16.5), 0.35, 1.35)
	for lp in [Vector3(12.2, 0.0, 4.8), Vector3(14.5, 0.0, 6.2), Vector3(13.2, 0.0, 7.0), Vector3(15.0, 0.0, 4.4)]:
		_place_glb("res://models/lotus_flower.glb", lp, randf() * TAU, randf_range(1.25, 1.75))

	# Lush rice paddy patch
	for rx in range(5):
		for rz in range(4):
			_place_glb("res://models/rice_crop.glb", Vector3(-8.5 + rx * 1.1, 0, -5.5 + rz * 1.1), randf() * TAU, randf_range(1.05, 1.35))

	# Free-ranging Cambodian livestock herd
	_place_glb("res://models/cow.glb", Vector3(-11.0, 0, 3.0), 0.8, 1.18)
	_place_glb("res://models/cow.glb", Vector3(-8.4, 0, 4.5), -0.6, 1.12)
	_place_glb("res://models/sheep.glb", Vector3(-6.2, 0, 2.8), 1.4, 1.15)
	_place_glb("res://models/chicken.glb", Vector3(-9.5, 0, 1.5), 0.4, 1.15)
	_place_glb("res://models/chicken.glb", Vector3(-8.8, 0, 2.0), -1.1, 1.1)

	# Organic clustered Sugar Palm & Banana groves (random scale & yaw — NO straight robot row!)
	var rng := RandomNumberGenerator.new()
	rng.seed = 2026
	for i in range(42):
		var a := rng.randf_range(0, TAU)
		var r := rng.randf_range(16.0, 36.0)
		var px := cos(a) * r
		var pz := sin(a) * r * 0.72 - 4.0
		if pz > 11.8:
			continue
		var path := "res://models/sugar_palm.glb" if rng.randf() < 0.68 else "res://models/banana_tree.glb"
		_place_glb(path, Vector3(px, 0, pz), rng.randf_range(0, TAU), rng.randf_range(0.85, 1.45))

func _scatter_realistic_grass() -> void:
	# 3,500+ warm golden-olive grass tufts in 1 draw call (MultiMeshInstance3D!)
	var blade := CylinderMesh.new()
	blade.top_radius = 0.0
	blade.bottom_radius = 0.032
	blade.height = 0.48
	blade.radial_segments = 4

	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.42, 0.39, 0.18)
	gm.roughness = 0.92
	gm.cull_mode = BaseMaterial3D.CULL_DISABLED

	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = blade
	mm.instance_count = 3500

	var rng := RandomNumberGenerator.new()
	rng.seed = 77
	var idx := 0
	for _i in range(3500):
		var px := rng.randf_range(-28.0, 28.0)
		var pz := rng.randf_range(-20.0, 12.2)
		if pz > 12.0 or (absf(pz + 2.0) < 1.6 and px > -18.0 and px < 22.0):
			mm.set_instance_transform(idx, Transform3D().scaled(Vector3.ZERO))
		else:
			var sy := rng.randf_range(0.55, 1.35)
			var t := Transform3D().rotated(Vector3.UP, rng.randf_range(0, TAU)).scaled(Vector3(1.0, sy, 1.0))
			t.origin = Vector3(px, 0.18 * sy, pz)
			mm.set_instance_transform(idx, t)
		idx += 1

	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = gm
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mmi)

func _spawn_player() -> void:
	var p := CharacterBody3D.new()
	p.name = "Player"
	p.set_script(load("res://scripts/player.gd"))
	p.position = Vector3(-1.5, 0.2, 4.0)
	add_child(p)

func _spawn_npcs() -> void:
	var npc_defs := [
		{ "id": "mira", "name": "Bopha", "pos": Vector3(11.0, 0, -2.5), "km": "អរុណសួស្តី! ថ្ងៃនេះផ្កាឈូកក្រអូបណាស់។", "en": "Good morning! The lotus blossoms smell wonderful today." },
		{ "id": "rowan", "name": "Sokha", "pos": Vector3(13.5, 0, -4.2), "km": "ជម្រាបសួរ! ស្រូវផ្ការំដួលលក់បានថ្លៃណាស់។", "en": "Welcome! Jasmine rice sells well at the village market." },
		{ "id": "tessa", "name": "Dara", "pos": Vector3(-7.0, 0, 1.8), "km": "សត្វគោ និងមាន់រីករាយណាស់ព្រឹកនេះ!", "en": "The cattle and hens are happy this morning!" },
		{ "id": "finn", "name": "Rith", "pos": Vector3(0.5, 0, 11.8), "km": "ទឹកទន្លេមេគង្គស្ងប់ល្អណាស់សម្រាប់ស្ទូចត្រី!", "en": "The Mekong River is calm and great for fishing!" }
	]
	for d in npc_defs:
		var npc := Node3D.new()
		npc.set_script(load("res://scripts/npc_ai.gd"))
		npc.position = d["pos"]
		npc.set("npc_name", d["name"])
		npc.set("line_km", d["km"])
		npc.set("line_en", d["en"])
		add_child(npc)

func _on_remote_pose(id: String, pos: Vector3, yaw: float, _anim: String, _name: String) -> void:
	if not remote_avatars.has(id):
		var ps: PackedScene = load("res://models/farmer_human.glb")
		if not ps:
			return
		var av: Node3D = ps.instantiate()
		add_child(av)
		remote_avatars[id] = av
	var node: Node3D = remote_avatars[id]
	node.position = node.position.lerp(pos, 0.25)
	node.rotation.y = lerp_angle(node.rotation.y, yaw, 0.25)

func _process(delta: float) -> void:
	_t += delta
	if windmill_sails:
		windmill_sails.rotate_z(-delta * 0.75)
	if sprinkler_head:
		sprinkler_head.rotate_y(delta * 2.2)
	if boat:
		boat.position.y = sin(_t * 1.4) * 0.06
		boat.rotation.z = sin(_t * 1.1) * 0.04

	# Smooth realistic golden-hour sun arc tied to GameManager clock!
	var hr := GameManager.time_min / 60.0
	var day_t := clampf((hr - 6.0) / 14.0, 0.0, 1.0)
	var elev := lerpf(-12.0, -52.0, sin(day_t * PI))
	var azim := lerpf(-75.0, 75.0, day_t)
	if sun:
		sun.rotation_degrees = Vector3(elev, azim, 0.0)
		var rain_dim := 0.55 if GameManager.weather == "rainy" else 1.0
		sun.light_energy = lerpf(sun.light_energy, (0.4 + sin(day_t * PI) * 2.2) * rain_dim, delta * 0.4)
