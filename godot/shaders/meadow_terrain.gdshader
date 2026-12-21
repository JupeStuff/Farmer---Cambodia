shader_type spatial;
render_mode specular_schlick_ggx;

uniform vec3 grass_olive : source_color = vec3(0.27, 0.28, 0.13);
uniform vec3 grass_dry : source_color = vec3(0.39, 0.33, 0.17);
uniform vec3 earth_mud : source_color = vec3(0.25, 0.18, 0.11);
uniform vec3 path_color : source_color = vec3(0.46, 0.36, 0.25);

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
	           mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
	float v = 0.0;
	float a = 0.5;
	for (int i = 0; i < 4; i++) {
		v += a * noise(p);
		p *= 2.05;
		a *= 0.5;
	}
	return v;
}

varying vec3 world_pos;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float macro = fbm(world_pos.xz * 0.09);
	float micro = fbm(world_pos.xz * 1.4);
	float grit = noise(world_pos.xz * 8.5);

	vec3 col = mix(grass_olive, grass_dry, smoothstep(0.30, 0.72, macro));
	// Subtle muddy patches near low bank & paths
	float dirt_mask = smoothstep(0.62, 0.85, fbm(world_pos.xz * 0.16 + 4.2));
	col = mix(col, earth_mud, dirt_mask * 0.55);

	// Natural main east-west farm road + north-south village crossing
	float road_ew = 1.0 - smoothstep(1.3, 2.5, abs(world_pos.z + 2.0));
	float road_ns = 1.0 - smoothstep(1.2, 2.3, abs(world_pos.x - 1.5));
	float road = max(road_ew * step(-18.0, world_pos.x) * step(world_pos.x, 22.0),
	                 road_ns * step(-14.0, world_pos.z) * step(world_pos.z, 12.0));
	col = mix(col, path_color * (0.85 + grit * 0.25), road * 0.88);

	// Fine natural micro-contrast so ground never looks flat/plastic!
	col *= 0.78 + micro * 0.34 + (grit - 0.5) * 0.12;

	ALBEDO = col;
	ROUGHNESS = mix(0.92, 0.78, road * 0.5 + dirt_mask * 0.3);
	SPECULAR = 0.22;
	NORMAL_MAP = vec3(0.5 + (micro - 0.5) * 0.25, 0.5 + (grit - 0.5) * 0.22, 1.0);
	NORMAL_MAP_DEPTH = 0.85;
}
