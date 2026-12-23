extends Node3D

var sun: DirectionalLight3D
var env: Environment
var windmill_sails: Node3D
var sprinkler_head: Node3D
var boat: Node3D
var rain_fx: CPUParticles3D
var fireflies_fx: CPUParticles3D
var birds: Array[Dictionary] = []
var lantern_lights: Array[OmniLight3D] = []
var animals: Array[Dictionary] = []
var farm_plots: Dictionary = {} # "x,z" -> { node, soil_mesh, crop_node, stage, watered }
var remote_avatars: Dictionary = {}
var _t: float = 0.0

func _ready() -> void:
	add_to_group("world")
	_setup_atmosphere()
	_build_ground_and_water()
	_build_distant_mountains()
	_place_cambodian_world()
	_build_pasture_fences_and_reeds()
	_build_weather_particles()
	_build_zone_signposts()
	_build_angkor_temple_sanctuary()
	_build_south_island_camp()
	_spawn_circling_birds()
	_scatter_realistic_grass()
	_spawn_starter_plots()
	_spawn_player()
	_spawn_npcs()
	MPClient.remote_pose.connect(_on_remote_pose)

func _setup_atmosphere() -> void:
	# REAL photographed Poly Haven golden-hour HDRI Sky + Volumetric Fog + SSAO + ACES!
	env = Environment.new()
	var sky := Sky.new()
	var hdr: Texture2D = load("res://assets/textures/sky_golden.hdr")
	if hdr:
		var sky_mat := PanoramaSkyMaterial.new()
		sky_mat.panorama = hdr
		sky_mat.energy_multiplier = 0.72
		sky.sky_material = sky_mat
	else:
		var proc := ProceduralSkyMaterial.new()
		proc.sky_top_color = Color(0.28, 0.44, 0.62)
		proc.sky_horizon_color = Color(0.86, 0.74, 0.56)
		sky.sky_material = proc
	env.sky = sky

	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.42
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.88
	env.ssao_enabled = true
	env.ssao_radius = 1.5
	env.ssao_intensity = 2.1
	env.glow_enabled = true
	env.glow_intensity = 0.16
	env.glow_bloom = 0.03
	env.glow_hdr_threshold = 1.35
	env.fog_enabled = true
	env.fog_light_color = Color(0.64, 0.58, 0.44)
	env.fog_density = 0.0048
	env.fog_sky_affect = 0.18
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = 0.004
	env.volumetric_fog_albedo = Color(0.88, 0.80, 0.64)

	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	# Crisp warm golden afternoon directional sun (no blown-out highlights!)
	sun = DirectionalLight3D.new()
	sun.light_color = Color(1.0, 0.84, 0.62)
	sun.light_energy = 1.85
	sun.shadow_enabled = true
	sun.shadow_blur = 1.4
	sun.shadow_normal_bias = 1.2
	sun.rotation_degrees = Vector3(-24, -46, 0)
	add_child(sun)

func _build_ground_and_water() -> void:
	# EXPANDED 240x240 Cambodian Valley!
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(240, 240)
	pm.subdivide_width = 48
	pm.subdivide_depth = 48
	ground.mesh = pm

	var sm := ShaderMaterial.new()
	sm.shader = load("res://shaders/meadow_terrain.gdshader")
	sm.set_shader_parameter("grass_diff", load("res://assets/textures/grass_diff.jpg"))
	sm.set_shader_parameter("grass_nor", load("res://assets/textures/grass_nor.jpg"))
	sm.set_shader_parameter("grass_rough", load("res://assets/textures/grass_rough.jpg"))
	sm.set_shader_parameter("mud_diff", load("res://assets/textures/mud_diff.jpg"))
	sm.set_shader_parameter("mud_nor", load("res://assets/textures/mud_nor.jpg"))
	sm.set_shader_parameter("mud_rough", load("res://assets/textures/mud_rough.jpg"))
	sm.set_shader_parameter("soil_diff", load("res://assets/textures/soil_diff.jpg"))
	sm.set_shader_parameter("soil_nor", load("res://assets/textures/soil_nor.jpg"))
	sm.set_shader_parameter("soil_rough", load("res://assets/textures/soil_rough.jpg"))
	ground.material_override = sm
	add_child(ground)

	# Static ground physics (layer 1 — camera SpringArm collides with this too!)
	var sb := StaticBody3D.new()
	sb.collision_layer = 1
	var col := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(240, 0.5, 240)
	col.shape = bs
	col.position.y = -0.25
	sb.add_child(col)
	add_child(sb)

	# River bank barrier leaving a clean opening ONLY across the wooden bridge to the South Island!
	_add_box_collider(Vector3(-56.45, 1.0, 13.4), Vector3(107.1, 2.5, 0.8))
	_add_box_collider(Vector3(54.95, 1.0, 13.4), Vector3(110.1, 2.5, 0.8))
	# Walkable arched bridge ramp + side guardrails connecting north farm to South Mekong Island!
	_add_box_collider(Vector3(-1.5, 0.25, 16.5), Vector3(2.8, 0.28, 10.2))
	_add_box_collider(Vector3(-2.95, 1.0, 16.5), Vector3(0.25, 2.2, 10.2))
	_add_box_collider(Vector3(-0.05, 1.0, 16.5), Vector3(0.25, 2.2, 10.2))

	# Golden reflective Mekong River (expanded 240m wide!) + Sacred Lotus Sanctuary Pond
	var w_shader: Shader = load("res://shaders/mekong_water.gdshader")
	var w_mat := ShaderMaterial.new()
	w_mat.shader = w_shader

	var river := MeshInstance3D.new()
	var rm := PlaneMesh.new()
	rm.size = Vector2(240, 24)
	rm.subdivide_width = 72
	rm.subdivide_depth = 16
	river.mesh = rm
	river.material_override = w_mat
	river.position = Vector3(0, 0.07, 24.8)
	add_child(river)

	var pond := MeshInstance3D.new()
	var pdm := PlaneMesh.new()
	pdm.size = Vector2(8.8, 7.2)
	pdm.subdivide_width = 16
	pdm.subdivide_depth = 16
	pond.mesh = pdm
	pond.material_override = w_mat
	pond.position = Vector3(13.5, 0.08, 5.5)
	add_child(pond)
	_add_box_collider(Vector3(13.5, 0.8, 5.5), Vector3(7.8, 2.0, 6.0))

func _build_distant_mountains() -> void:
	# Multi-layered distant Cardamom Mountain horizon ring for the expanded 240x240 valley!
	var mt_mat := StandardMaterial3D.new()
	mt_mat.albedo_color = Color(0.22, 0.28, 0.19)
	mt_mat.roughness = 1.0
	var rng := RandomNumberGenerator.new()
	rng.seed = 404
	for i in range(36):
		var a := (float(i) / 36.0) * TAU
		var r := rng.randf_range(94.0, 114.0)
		var m := MeshInstance3D.new()
		var cm := SphereMesh.new()
		cm.radius = rng.randf_range(16.0, 26.0)
		cm.height = rng.randf_range(14.0, 28.0)
		cm.radial_segments = 12
		cm.rings = 6
		m.mesh = cm
		m.material_override = mt_mat
		m.position = Vector3(cos(a) * r, -3.0, sin(a) * r)
		m.scale = Vector3(1.9, rng.randf_range(0.7, 1.35), 1.0)
		m.rotation.y = -a + PI * 0.5
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(m)

func _add_box_collider(pos: Vector3, size: Vector3) -> void:
	var sb := StaticBody3D.new()
	sb.position = pos
	sb.collision_layer = 1
	var col := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	col.shape = bs
	sb.add_child(col)
	add_child(sb)

func _place_glb(path: String, pos: Vector3, rot_y: float = 0.0, sc: float = 1.0, col_size: Vector3 = Vector3.ZERO) -> Node3D:
	var ps: PackedScene = load(path)
	if not ps:
		return null
	var n: Node3D = ps.instantiate()
	n.position = pos
	n.rotation.y = rot_y
	n.scale = Vector3.ONE * sc
	add_child(n)
	if col_size != Vector3.ZERO:
		_add_box_collider(pos + Vector3(0, col_size.y * 0.5, 0), col_size)
	return n

func _place_cambodian_world() -> void:
	# Authentic Cambodian Stilt Houses & Village (with solid colliders!)
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(-11.5, 0, -9.5), 0.12, 1.35, Vector3(3.4, 3.2, 2.6))
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(10.5, 0, -10.5), -0.25, 1.2, Vector3(3.0, 3.0, 2.3))
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(20.5, 0, -8.5), -1.45, 1.3, Vector3(2.4, 3.0, 3.2))
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(20.5, 0, -0.5), -1.6, 1.25, Vector3(2.4, 3.0, 3.1))
	_place_glb("res://models/village_market.glb", Vector3(13.5, 0, -6.0), 0.0, 1.3, Vector3(3.8, 2.8, 2.5))
	_place_glb("res://models/village_well.glb", Vector3(13.5, 0, -0.8), 0.0, 1.2, Vector3(1.5, 1.8, 1.5))
	_place_glb("res://models/khmer_temple_gate.glb", Vector3(6.5, 0, -2.0), 1.57, 1.2)
	_place_glb("res://models/spirit_house.glb", Vector3(10.8, 0, -1.2), 0.4, 1.1, Vector3(0.8, 1.5, 0.8))
	_place_glb("res://models/spirit_house.glb", Vector3(-8.2, 0, -8.5), 0.0, 1.0, Vector3(0.8, 1.5, 0.8))
	_place_glb("res://models/wooden_bridge.glb", Vector3(-1.5, 0.05, 14.5), 0.0, 1.35)

	# Farm processing stations
	var mill := _place_glb("res://models/rice_mill_windmill.glb", Vector3(-5.0, 0, -8.5), 0.0, 1.25, Vector3(1.4, 2.8, 1.4))
	if mill:
		windmill_sails = mill.find_child("Sails", true, false)
	_place_glb("res://models/solar_array.glb", Vector3(-7.6, 0, -8.5), 0.0, 1.25, Vector3(1.1, 1.1, 0.9))
	_place_glb("res://models/composter.glb", Vector3(-2.6, 0, -8.5), 0.0, 1.2, Vector3(1.0, 0.9, 0.9))
	_place_glb("res://models/preserve_vat.glb", Vector3(-0.4, 0, -8.5), 0.0, 1.2, Vector3(1.0, 1.1, 1.0))
	_place_glb("res://models/cheese_press.glb", Vector3(1.8, 0, -8.5), 0.0, 1.2, Vector3(1.0, 1.1, 0.9))
	_place_glb("res://models/apiary_hive.glb", Vector3(-3.0, 0, -4.5), 0.2, 1.2, Vector3(0.8, 1.0, 0.8))
	_place_glb("res://models/scarecrow.glb", Vector3(-4.6, 0, -3.6), 0.35, 1.15)
	var spr := _place_glb("res://models/sprinkler.glb", Vector3(-4.6, 0, -5.2), 0.0, 1.15)
	if spr:
		sprinkler_head = spr.find_child("Head", true, false)
	_place_glb("res://models/greenhouse.glb", Vector3(-1.0, 0, -5.0), 0.0, 1.6)

	# Sampan river boat & sacred lotus blooms (matched to raised water height)
	boat = _place_glb("res://models/boat_sampan.glb", Vector3(4.5, 0.10, 17.5), 0.35, 1.35)
	for lp in [Vector3(12.0, 0.09, 4.5), Vector3(14.6, 0.09, 6.2), Vector3(13.2, 0.09, 7.1), Vector3(15.2, 0.09, 4.3), Vector3(11.6, 0.09, 6.6)]:
		_place_glb("res://models/lotus_flower.glb", lp, randf() * TAU, randf_range(1.25, 1.8))

	# Animated free-ranging Cambodian livestock herd!
	var a_defs := [
		{ "p": "res://models/cow.glb", "pos": Vector3(-11.0, 0, 3.0), "sc": 1.18, "spd": 0.45 },
		{ "p": "res://models/cow.glb", "pos": Vector3(-8.4, 0, 4.5), "sc": 1.12, "spd": 0.40 },
		{ "p": "res://models/sheep.glb", "pos": Vector3(-6.2, 0, 2.8), "sc": 1.15, "spd": 0.55 },
		{ "p": "res://models/chicken.glb", "pos": Vector3(-9.5, 0, 1.5), "sc": 1.15, "spd": 0.85 },
		{ "p": "res://models/chicken.glb", "pos": Vector3(-8.8, 0, 2.2), "sc": 1.10, "spd": 0.90 }
	]
	for ad in a_defs:
		var node := _place_glb(ad["p"], ad["pos"], randf() * TAU, ad["sc"])
		if node:
			animals.append({ "node": node, "target": ad["pos"], "wait": randf_range(1.5, 4.5), "spd": ad["spd"] })

	# Organic clustered Sugar Palm & Banana groves across the EXPANDED 240x240 valley!
	var rng := RandomNumberGenerator.new()
	rng.seed = 2026
	for _i in range(115):
		var a := rng.randf_range(0, TAU)
		var r := rng.randf_range(18.0, 64.0)
		var px := cos(a) * r
		var pz := sin(a) * r * 0.72 - 6.0
		if (pz > 11.2 and pz < 35.0) or (px > -16.0 and px < 24.0 and pz > -13.0 and pz < 9.5) or (px > 26.0 and px < 44.0 and pz > -10.0 and pz < 10.0):
			continue
		var path := "res://models/sugar_palm.glb" if rng.randf() < 0.72 else "res://models/banana_tree.glb"
		var sc := rng.randf_range(0.85, 1.65)
		_place_glb(path, Vector3(px, 0, pz), rng.randf_range(0, TAU), sc, Vector3(0.45, 2.5, 0.45))

func _build_zone_signposts() -> void:
	# Clear wooden Cambodian village signposts so players instantly understand the expanded map!
	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.30, 0.20, 0.12)
	wood.roughness = 0.88
	var signs := [
		{ "pos": Vector3(-3.4, 0, 0.4), "text": "PADDY FARM\nRice & Livestock" },
		{ "pos": Vector3(8.5, 0, -2.0), "text": "KAMPONG MARKET\nSell & Trade [E]" },
		{ "pos": Vector3(13.5, 0, 1.5), "text": "LOTUS SANCTUARY\n& Village Well" },
		{ "pos": Vector3(26.0, 0, -2.0), "text": "ANGKOR TEMPLE\nEast Courtyard ->" },
		{ "pos": Vector3(-3.2, 0, 10.6), "text": "MEKONG PIER\nFish (6) & Island" }
	]
	for s in signs:
		var post := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.05; cm.bottom_radius = 0.07; cm.height = 1.9
		post.mesh = cm; post.material_override = wood
		post.position = s["pos"] + Vector3(0, 0.95, 0)
		add_child(post)
		var lbl := Label3D.new()
		lbl.text = s["text"]
		lbl.position = s["pos"] + Vector3(0, 2.15, 0)
		lbl.font_size = 28
		lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		lbl.modulate = Color(1.0, 0.90, 0.62)
		lbl.outline_size = 7
		add_child(lbl)

func _build_angkor_temple_sanctuary() -> void:
	# New East Zone: Ancient Angkorian Temple Gate, sandstone courtyard, spirit shrines & reflecting pool!
	var stone := StandardMaterial3D.new()
	stone.albedo_color = Color(0.42, 0.36, 0.28)
	stone.roughness = 0.92
	var plaza := MeshInstance3D.new()
	var pm := BoxMesh.new()
	pm.size = Vector3(16.0, 0.14, 16.0)
	plaza.mesh = pm; plaza.material_override = stone
	plaza.position = Vector3(34.5, 0.04, 0.0)
	add_child(plaza)

	_place_glb("res://models/khmer_temple_gate.glb", Vector3(28.0, 0, 0.0), 1.57, 1.55)
	_place_glb("res://models/khmer_temple_gate.glb", Vector3(35.0, 0, -6.5), 0.0, 1.35)
	_place_glb("res://models/spirit_house.glb", Vector3(35.0, 0, 0.0), 0.0, 1.35, Vector3(0.9, 1.7, 0.9))
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(39.0, 0, 5.5), -2.2, 1.25, Vector3(2.8, 3.0, 2.4))
	for px in [31.5, 38.5]:
		for pz in [-3.5, 3.5]:
			var pil := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(0.65, 3.4, 0.65)
			pil.mesh = bm; pil.material_override = stone
			pil.position = Vector3(px, 1.7, pz)
			add_child(pil)
			_add_box_collider(Vector3(px, 1.7, pz), Vector3(0.65, 3.4, 0.65))

func _build_south_island_camp() -> void:
	# New South Zone across the Mekong bridge: Cozy Palm Island & River Fishing Camp!
	var sand := StandardMaterial3D.new()
	sand.albedo_color = Color(0.56, 0.46, 0.30)
	sand.roughness = 0.95
	var isl := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 12.5; cm.bottom_radius = 14.0; cm.height = 0.45
	isl.mesh = cm; isl.material_override = sand
	isl.position = Vector3(-1.5, 0.05, 32.0)
	add_child(isl)
	_place_glb("res://models/wooden_bridge.glb", Vector3(-1.5, 0.08, 19.6), 0.0, 1.2)
	_place_glb("res://models/khmer_stilt_house.glb", Vector3(-5.0, 0.25, 33.5), 0.4, 1.15)
	_place_glb("res://models/boat_sampan.glb", Vector3(7.5, 0.10, 27.2), -0.5, 1.35)
	for pt in [Vector3(-9.0, 0.2, 29.0), Vector3(4.5, 0.2, 34.0), Vector3(6.5, 0.2, 30.5)]:
		_place_glb("res://models/sugar_palm.glb", pt, randf() * TAU, 1.25)

func _spawn_circling_birds() -> void:
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color(0.16, 0.14, 0.12)
	bm.roughness = 0.9
	for i in range(9):
		var bird := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = Vector3(0.55, 0.05, 0.18)
		bird.mesh = box; bird.material_override = bm
		add_child(bird)
		birds.append({ "node": bird, "r": 14.0 + i * 3.2, "h": 11.5 + (i % 3) * 2.4, "spd": 0.22 + (i % 4) * 0.05, "a": i * 0.9 })

func _build_pasture_fences_and_reeds() -> void:
	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.32, 0.22, 0.13)
	wood.roughness = 0.88
	var reed_mat := StandardMaterial3D.new()
	reed_mat.albedo_color = Color(0.36, 0.34, 0.16)
	reed_mat.roughness = 0.92

	# Rustic wooden pasture fence posts & rails around livestock yard
	for p_pair in [
		[Vector3(-13.2, 0, 0.5), Vector3(-4.2, 0, 0.5)],
		[Vector3(-13.2, 0, 0.5), Vector3(-13.2, 0, 7.6)],
		[Vector3(-13.2, 0, 7.6), Vector3(-4.2, 0, 7.6)]
	]:
		var a: Vector3 = p_pair[0]
		var b: Vector3 = p_pair[1]
		var dist := a.distance_to(b)
		var steps := maxi(2, int(dist / 1.8))
		for i in range(steps + 1):
			var pt := a.lerp(b, float(i) / steps)
			var post := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(0.11, 0.85, 0.11)
			post.mesh = bm
			post.material_override = wood
			post.position = pt + Vector3(0, 0.42, 0)
			add_child(post)
		for ry in [0.34, 0.64]:
			var rail := MeshInstance3D.new()
			var rm := BoxMesh.new()
			rm.size = Vector3(0.06, 0.08, dist)
			rail.mesh = rm
			rail.material_override = wood
			rail.position = a.lerp(b, 0.5) + Vector3(0, ry, 0)
			rail.look_at_from_position(rail.position, b + Vector3(0, ry, 0), Vector3.UP)
			add_child(rail)

	# Warm Village Timber Lantern Posts (automatically glow at dusk & night!)
	for lp in [Vector3(10.5, 0, -2.5), Vector3(16.5, 0, -2.5), Vector3(10.5, 0, 1.5), Vector3(16.5, 0, 1.5), Vector3(-3.2, 0, 12.2), Vector3(0.2, 0, 12.2)]:
		var post := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.045; cm.bottom_radius = 0.065; cm.height = 2.6
		post.mesh = cm; post.material_override = wood
		post.position = lp + Vector3(0, 1.3, 0)
		add_child(post)

		var lamp := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 0.14
		var lm := StandardMaterial3D.new()
		lm.albedo_color = Color(1.0, 0.86, 0.52)
		lm.emission_enabled = true
		lm.emission = Color(1.0, 0.72, 0.30)
		lm.emission_energy_multiplier = 2.2
		lamp.mesh = sm; lamp.material_override = lm
		lamp.position = lp + Vector3(0, 2.68, 0)
		add_child(lamp)

		var ol := OmniLight3D.new()
		ol.light_color = Color(1.0, 0.76, 0.40)
		ol.omni_range = 9.0
		ol.light_energy = 0.6
		ol.position = lp + Vector3(0, 2.55, 0)
		add_child(ol)
		lantern_lights.append(ol)

	# Shoreline cattail reeds lining the Mekong riverbank
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	for _i in range(60):
		var rx := rng.randf_range(-24.0, 24.0)
		if rx > -3.5 and rx < 0.5:
			continue
		var rz := rng.randf_range(12.2, 14.0)
		var reed := MeshInstance3D.new()
		var rm := CylinderMesh.new()
		rm.top_radius = 0.012; rm.bottom_radius = 0.025; rm.height = rng.randf_range(0.85, 1.55)
		reed.mesh = rm; reed.material_override = reed_mat
		reed.position = Vector3(rx, rm.height * 0.42, rz)
		reed.rotation.z = rng.randf_range(-0.18, 0.18)
		add_child(reed)

func _build_weather_particles() -> void:
	rain_fx = CPUParticles3D.new()
	rain_fx.amount = 650
	rain_fx.lifetime = 0.9
	rain_fx.emitting = false
	rain_fx.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	rain_fx.emission_box_extents = Vector3(22, 1, 22)
	rain_fx.direction = Vector3(-0.08, -1.0, 0.0)
	rain_fx.spread = 4.0
	rain_fx.initial_velocity_min = 14.0
	rain_fx.initial_velocity_max = 18.0
	rain_fx.position = Vector3(0, 14.0, 0)
	var drop := BoxMesh.new()
	drop.size = Vector3(0.02, 0.55, 0.02)
	var dm := StandardMaterial3D.new()
	dm.albedo_color = Color(0.82, 0.88, 0.94, 0.55)
	dm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	drop.material = dm
	rain_fx.mesh = drop
	add_child(rain_fx)

	# Glowing dusk fireflies over Mekong riverbank & Lotus Sanctuary!
	fireflies_fx = CPUParticles3D.new()
	fireflies_fx.amount = 65
	fireflies_fx.lifetime = 3.2
	fireflies_fx.emitting = false
	fireflies_fx.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	fireflies_fx.emission_box_extents = Vector3(26, 2.0, 18)
	fireflies_fx.gravity = Vector3(0, 0.08, 0)
	fireflies_fx.initial_velocity_min = 0.2
	fireflies_fx.initial_velocity_max = 0.6
	fireflies_fx.position = Vector3(8, 1.6, 8)
	var ff := SphereMesh.new()
	ff.radius = 0.055
	var ffm := StandardMaterial3D.new()
	ffm.albedo_color = Color(1.0, 0.92, 0.45)
	ffm.emission_enabled = true
	ffm.emission = Color(1.0, 0.85, 0.25)
	ffm.emission_energy_multiplier = 3.5
	ff.material = ffm
	fireflies_fx.mesh = ff
	add_child(fireflies_fx)

func _build_grass_tuft_mesh() -> ArrayMesh:
	# Lush 5-blade splayed organic grass clump (looks like real tropical tufts, not spikes!)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var base_c := Color(0.16, 0.22, 0.09)
	var tip_c := Color(0.42, 0.44, 0.16)
	var blades := 5
	for i in range(blades):
		var ang := (float(i) / blades) * TAU + (0.28 if i % 2 == 0 else -0.18)
		var dir := Vector3(cos(ang), 0.0, sin(ang))
		var side := Vector3(-sin(ang), 0.0, cos(ang))
		var w := 0.055 if i % 2 == 0 else 0.044
		var h := 0.36 if i % 2 == 0 else 0.28
		var lean := dir * (0.17 if i % 2 == 0 else 0.22)
		var p0 := dir * 0.03 - side * w
		var p1 := dir * 0.03 + side * w
		var p2 := lean * 0.45 - side * (w * 0.55) + Vector3(0, h * 0.56, 0)
		var p3 := lean * 0.45 + side * (w * 0.55) + Vector3(0, h * 0.56, 0)
		var tip := lean + Vector3(0, h, 0)
		var n := Vector3.UP.lerp(dir, 0.22).normalized()
		# Lower quad
		st.set_color(base_c); st.set_normal(n); st.add_vertex(p0)
		st.set_color(base_c); st.set_normal(n); st.add_vertex(p1)
		st.set_color(base_c.lerp(tip_c, 0.55)); st.set_normal(n); st.add_vertex(p3)
		st.set_color(base_c); st.set_normal(n); st.add_vertex(p0)
		st.set_color(base_c.lerp(tip_c, 0.55)); st.set_normal(n); st.add_vertex(p3)
		st.set_color(base_c.lerp(tip_c, 0.55)); st.set_normal(n); st.add_vertex(p2)
		# Upper tapering tip
		st.set_color(base_c.lerp(tip_c, 0.55)); st.set_normal(n); st.add_vertex(p2)
		st.set_color(base_c.lerp(tip_c, 0.55)); st.set_normal(n); st.add_vertex(p3)
		st.set_color(tip_c); st.set_normal(n); st.add_vertex(tip)
	return st.commit()

func _scatter_realistic_grass() -> void:
	var tuft := _build_grass_tuft_mesh()
	var gm := StandardMaterial3D.new()
	gm.vertex_color_use_as_albedo = true
	gm.roughness = 0.90
	gm.cull_mode = BaseMaterial3D.CULL_DISABLED

	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = tuft
	var count := 6500
	mm.instance_count = count

	var rng := RandomNumberGenerator.new()
	rng.seed = 77
	for i in range(count):
		var px := rng.randf_range(-34.0, 34.0)
		var pz := rng.randf_range(-24.0, 12.6)
		var on_road := (absf(pz + 2.0) < 1.95 and px > -19.0 and px < 22.0) or (absf(px - 1.5) < 1.75 and pz > -14.0 and pz < 13.0)
		var in_pond := px > 9.0 and px < 18.0 and pz > 2.0 and pz < 9.2
		var in_paddy := px > -11.1 and px < -5.1 and pz > -7.5 and pz < -2.8
		var in_spawn := Vector2(px + 1.5, pz - 4.0).length() < 1.8
		if on_road or in_pond or in_paddy or in_spawn:
			mm.set_instance_transform(i, Transform3D().scaled(Vector3.ZERO))
		else:
			var sy := rng.randf_range(0.65, 1.35)
			var sx := rng.randf_range(0.85, 1.45)
			var t := Transform3D().rotated(Vector3.UP, rng.randf_range(0, TAU)).scaled(Vector3(sx, sy, sx))
			t.origin = Vector3(px, -0.02, pz)
			mm.set_instance_transform(i, t)

	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = gm
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mmi)

func _spawn_starter_plots() -> void:
	for rx in range(5):
		for rz in range(4):
			var gx_i := -9 + rx
			var gz_i := -6 + rz
			_create_plot(Vector2i(gx_i, gz_i), 1.0 if (rx + rz) % 2 == 0 else 0.55)

func _create_plot(cell: Vector2i, initial_stage: float = 0.0) -> Dictionary:
	var key := "%d,%d" % [cell.x, cell.y]
	if farm_plots.has(key):
		return farm_plots[key]
	var holder := Node3D.new()
	holder.position = Vector3(cell.x * 1.15, 0.0, cell.y * 1.15)
	add_child(holder)

	var soil := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(1.08, 0.09, 1.08)
	soil.mesh = bm
	var sm := StandardMaterial3D.new()
	sm.albedo_color = Color(0.30, 0.20, 0.12)
	sm.roughness = 0.90
	soil.material_override = sm
	soil.position.y = 0.02
	holder.add_child(soil)

	var crop: Node3D = null
	if initial_stage > 0.0:
		var crop_ps: PackedScene = load("res://models/rice_crop.glb")
		if crop_ps:
			crop = crop_ps.instantiate() as Node3D
			crop.rotation.y = randf() * TAU
			crop.scale = Vector3.ONE * (0.4 + initial_stage * 0.85)
			holder.add_child(crop)

	var data := { "node": holder, "soil_mat": sm, "crop": crop, "stage": initial_stage, "watered": initial_stage > 0.5 }
	farm_plots[key] = data
	return data

func interact_farm_at(world_pos: Vector3, tool: String) -> String:
	var cell := Vector2i(roundi(world_pos.x / 1.15), roundi(world_pos.z / 1.15))
	var key := "%d,%d" % [cell.x, cell.y]
	if world_pos.z > 12.2:
		if tool == "rod":
			GameManager.inventory["fish"] = int(GameManager.inventory.get("fish", 0)) + 1
			GameManager.guide_done["fish"] = true
			GameManager.state_changed.emit()
			return "Caught a fresh Mekong River fish! (+1 Fish)"
		return "Equip Rod (6) to fish in the Mekong River!"

	if tool == "hoe":
		if not farm_plots.has(key):
			_create_plot(cell, 0.0)
			GameManager.guide_done["till"] = true
			GameManager.state_changed.emit()
			return "Tilled fresh paddy soil!"
		return "Soil already tilled."
	if not farm_plots.has(key):
		return "Use Hoe (2) first to till soil here."

	var p: Dictionary = farm_plots[key]
	if tool == "seed":
		if p["stage"] == 0.0 and GameManager.seeds > 0:
			GameManager.seeds -= 1
			p["stage"] = 0.25
			var crop_ps: PackedScene = load("res://models/rice_crop.glb")
			if crop_ps:
				var c := crop_ps.instantiate() as Node3D
				c.rotation.y = randf() * TAU
				c.scale = Vector3.ONE * 0.45
				p["node"].add_child(c)
				p["crop"] = c
			GameManager.guide_done["plant"] = true
			GameManager.state_changed.emit()
			return "Planted fragrant Jasmine Rice!"
		return "Already planted (or out of seeds)."
	if tool == "water":
		p["watered"] = true
		p["soil_mat"].albedo_color = Color(0.16, 0.10, 0.06)
		p["soil_mat"].roughness = 0.48
		GameManager.guide_done["water"] = true
		GameManager.state_changed.emit()
		return "Watered paddy soil!"
	if tool == "hand" or tool == "scythe":
		if p["stage"] >= 1.0:
			GameManager.inventory["rice"] = int(GameManager.inventory.get("rice", 0)) + 1
			if p["crop"]:
				p["crop"].queue_free()
			p["crop"] = null
			p["stage"] = 0.0
			GameManager.state_changed.emit()
			return "Harvested Jasmine Rice! (+1 Rice)"
		return "Rice is still growing (%d%%)" % int(p["stage"] * 100)
	return ""

func _spawn_player() -> void:
	var p := CharacterBody3D.new()
	p.name = "Player"
	p.add_to_group("player")
	p.set_script(load("res://scripts/player.gd"))
	p.position = Vector3(-1.5, 0.25, 4.0)
	add_child(p)

func _spawn_npcs() -> void:
	var npc_defs := [
		{ "voice": "mira", "name": "Bopha", "role": "Lotus Florist", "pos": Vector3(11.0, 0, -2.5), "shelter": Vector3(12.2, 0, -3.9), "tint": Color(0.76, 0.36, 0.46),
		  "km": "អរុណសួស្តី! ថ្ងៃនេះផ្កាឈូកក្រអូបណាស់។", "rom": "Arun suosdei! Thngai nih phka chhouk kra-ob nas.", "en": "Good morning! The lotus blossoms smell wonderful today.",
		  "tip_km": "ដាំសណ្ដែកបាយក្បែរស្រូវ ដើម្បីឱ្យដីកាន់តែមានជីជាតិ!", "tip_rom": "Dam sandaek bay kbae srov!", "tip_en": "Keep paddy soil dark & moist so Jasmine Rice grows fast!" },
		{ "voice": "rowan", "name": "Sokha", "role": "Market Master", "pos": Vector3(13.5, 0, -4.2), "shelter": Vector3(13.2, 0, -3.9), "tint": Color(0.66, 0.20, 0.16),
		  "km": "ជម្រាបសួរ! ស្រូវផ្ការំដួលលក់បានថ្លៃណាស់។", "rom": "Choum reap sour! Srov Phka Rumduol luok ban thlai nas.", "en": "Welcome! Jasmine rice fetches a high price at Kampong Market.",
		  "tip_km": "ចុចលក់ផលិតផលនៅផ្សារ ពេលតម្លៃកំពុងឡើងថ្លៃ!", "tip_rom": "Choch luok phalitphal nov phsar!", "tip_en": "Sell rice, lotus & fish here for Riel to expand your farm!" },
		{ "voice": "tessa", "name": "Dara", "role": "Livestock Caretaker", "pos": Vector3(-5.0, 0, 1.8), "shelter": Vector3(14.2, 0, -3.9), "tint": Color(0.68, 0.46, 0.22),
		  "km": "សត្វគោ និងមាន់រីករាយណាស់ព្រឹកនេះ!", "rom": "Sat ko ning moan rikreay nas proek nih!", "en": "The cattle and hens are very happy this morning!",
		  "tip_km": "ថែទាំសត្វរាល់ថ្ងៃ ដើម្បីទទួលបានពងមាស និងទឹកដោះគោស្រស់!", "tip_rom": "Thaetoam sat roal thngai!", "tip_en": "Our cows, sheep and chickens roam safely in the wooden pasture." },
		{ "voice": "finn", "name": "Rith", "role": "Mekong Angler", "pos": Vector3(0.5, 0, 11.4), "shelter": Vector3(15.2, 0, -3.9), "tint": Color(0.22, 0.38, 0.56),
		  "km": "ទឹកទន្លេមេគង្គស្ងប់ល្អណាស់សម្រាប់ស្ទូចត្រី!", "rom": "Tuek tonle Mekong sngob la-or nas samrab stouch trey!", "en": "The Mekong River is calm and great for fishing!",
		  "tip_km": "ប្រើដងសន្ទូចនៅលើស្ពានទន្លេមេគង្គ ដើម្បីចាប់ត្រីធំៗ!", "tip_rom": "Prae dong santouch nov loe spean!", "tip_en": "Equip Rod (6) on the bridge to catch fresh Mekong River fish!" }
	]
	for d in npc_defs:
		var npc := Node3D.new()
		npc.add_to_group("npcs")
		npc.set_script(load("res://scripts/npc_ai.gd"))
		npc.position = d["pos"]
		npc.set("voice_id", d["voice"])
		npc.set("npc_name", d["name"])
		npc.set("npc_role", d["role"])
		npc.set("shelter_pos", d["shelter"])
		npc.set("shirt_tint", d["tint"])
		npc.set("line_km", d["km"])
		npc.set("line_rom", d["rom"])
		npc.set("line_en", d["en"])
		npc.set("tip_km", d["tip_km"])
		npc.set("tip_rom", d["tip_rom"])
		npc.set("tip_en", d["tip_en"])
		add_child(npc)

func _on_remote_pose(id: String, pos: Vector3, yaw: float, anim_name: String, p_name: String) -> void:
	if not remote_avatars.has(id):
		var ps: PackedScene = load("res://models/farmer_human.glb")
		if not ps:
			return
		var av: Node3D = ps.instantiate()
		var lbl := Label3D.new()
		lbl.text = p_name
		lbl.position.y = 2.08
		lbl.font_size = 32
		lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		lbl.modulate = Color(0.75, 0.94, 1.0)
		lbl.outline_size = 8
		av.add_child(lbl)
		add_child(av)
		var ap: AnimationPlayer = av.find_child("AnimationPlayer", true, false) as AnimationPlayer
		remote_avatars[id] = { "node": av, "anim": ap }
	var entry: Dictionary = remote_avatars[id]
	var node: Node3D = entry["node"]
	node.position = node.position.lerp(pos, 0.25)
	node.rotation.y = lerp_angle(node.rotation.y, yaw, 0.25)
	var ap2: AnimationPlayer = entry["anim"]
	if ap2 and anim_name != "" and ap2.has_animation(anim_name) and ap2.current_animation != anim_name:
		ap2.play(anim_name, 0.16)

func _process(delta: float) -> void:
	_t += delta
	if windmill_sails:
		windmill_sails.rotate_z(-delta * 0.72)
	if sprinkler_head:
		sprinkler_head.rotate_y(delta * 2.2)
	if boat:
		boat.position.y = 0.10 + sin(_t * 1.4) * 0.04
		boat.rotation.z = sin(_t * 1.1) * 0.035

	# Gentle crop growth for watered rice plots! (Rain waters plots automatically)
	var is_rain := (GameManager.weather == "rainy")
	for p in farm_plots.values():
		if is_rain and not p["watered"]:
			p["watered"] = true
			p["soil_mat"].albedo_color = Color(0.16, 0.10, 0.06)
			p["soil_mat"].roughness = 0.48
		if p["stage"] > 0.0 and p["stage"] < 1.0 and p["watered"]:
			p["stage"] = minf(1.0, p["stage"] + delta * 0.018)
			if p["crop"]:
				p["crop"].scale = Vector3.ONE * (0.4 + p["stage"] * 0.85)

	# Wandering animated livestock inside fenced pasture
	for a in animals:
		var node: Node3D = a["node"]
		if a["wait"] > 0.0:
			a["wait"] -= delta
			if a["wait"] <= 0.0:
				a["target"] = Vector3(randf_range(-12.2, -5.0), 0, randf_range(1.6, 6.8))
		else:
			var diff: Vector3 = a["target"] - node.position
			diff.y = 0.0
			if diff.length() < 0.2:
				a["wait"] = randf_range(2.5, 6.0)
			else:
				var d := diff.normalized()
				node.position += d * float(a["spd"]) * delta
				node.rotation.y = lerp_angle(node.rotation.y, atan2(d.x, d.z), delta * 4.0)

	# Weather & golden sun arc
	var hr := GameManager.time_min / 60.0
	var day_t := clampf((hr - 6.0) / 14.0, 0.0, 1.0)
	if rain_fx:
		rain_fx.emitting = is_rain
	var is_dusk := (hr >= 17.2 or hr <= 6.5)
	if fireflies_fx:
		fireflies_fx.emitting = is_dusk
	for ol in lantern_lights:
		ol.light_energy = lerpf(ol.light_energy, 2.8 if is_dusk else 0.15, delta * 0.8)

	# Circling tropical birds high over the valley
	for b in birds:
		b["a"] += float(b["spd"]) * delta
		var bn: Node3D = b["node"]
		var r := float(b["r"])
		bn.position = Vector3(cos(b["a"]) * r, float(b["h"]) + sin(_t * 1.8 + float(b["a"])) * 0.45, sin(b["a"]) * r)
		bn.rotation.y = -float(b["a"])
		bn.rotation.z = sin(_t * 6.5 + float(b["a"])) * 0.25

	if env:
		var amb_target := 0.30 if is_rain else (0.20 if (hr >= 19.2 or hr <= 5.8) else 0.42)
		env.ambient_light_energy = lerpf(env.ambient_light_energy, amb_target, delta * 0.4)
	if sun:
		sun.rotation_degrees = Vector3(lerpf(-12.0, -46.0, sin(day_t * PI)), lerpf(-76.0, 76.0, day_t), 0.0)
		var dim := 0.45 if is_rain else 1.0
		sun.light_energy = lerpf(sun.light_energy, (0.25 + sin(day_t * PI) * 1.75) * dim, delta * 0.4)
