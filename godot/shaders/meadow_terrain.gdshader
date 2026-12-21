shader_type spatial;
render_mode specular_schlick_ggx;

uniform sampler2D grass_diff : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_nor : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_rough : hint_roughness_r, filter_linear_mipmap, repeat_enable;

uniform sampler2D mud_diff : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_nor : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_rough : hint_roughness_r, filter_linear_mipmap, repeat_enable;

uniform sampler2D soil_diff : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D soil_nor : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D soil_rough : hint_roughness_r, filter_linear_mipmap, repeat_enable;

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
	for (int i = 0; i < 3; i++) {
		v += a * noise(p);
		p *= 2.03;
		a *= 0.5;
	}
	return v;
}

varying vec3 world_pos;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	// Anti-tiling dual-scale UV sampling of REAL photographed Poly Haven 1K PBR textures!
	vec2 uv_a = world_pos.xz * 0.22;
	vec2 uv_b = world_pos.xz * 0.055 + vec2(13.7, 7.3);

	float macro = fbm(world_pos.xz * 0.08);
	float blend_ab = smoothstep(0.30, 0.72, macro);

	vec3 g_col = mix(texture(grass_diff, uv_a).rgb, texture(grass_diff, uv_b).rgb, blend_ab * 0.5);
	vec3 g_n = mix(texture(grass_nor, uv_a).rgb, texture(grass_nor, uv_b).rgb, blend_ab * 0.5);
	float g_r = texture(grass_rough, uv_a).r;

	vec3 s_col = texture(soil_diff, uv_a * 1.1).rgb;
	vec3 s_n = texture(soil_nor, uv_a * 1.1).rgb;
	float s_r = texture(soil_rough, uv_a * 1.1).r;

	vec3 m_col = texture(mud_diff, uv_a * 0.95).rgb;
	vec3 m_n = texture(mud_nor, uv_a * 0.95).rgb;
	float m_r = texture(mud_rough, uv_a * 0.95).r;

	// Blend natural lush Cambodian meadow grass with rich dark loamy soil patches
	float soil_patch = smoothstep(0.48, 0.80, fbm(world_pos.xz * 0.11 + 2.4));
	vec3 col = mix(g_col * vec3(0.68, 0.78, 0.46), s_col * vec3(0.68, 0.58, 0.42), soil_patch * 0.58);
	vec3 nor = mix(g_n, s_n, soil_patch * 0.58);
	float rgh = mix(g_r, s_r, soil_patch * 0.58);

	// Compacted earthy mud farm roads & darker wet riverbank shore
	float road_ew = 1.0 - smoothstep(1.15, 2.35, abs(world_pos.z + 2.0));
	float road_ns = 1.0 - smoothstep(1.05, 2.15, abs(world_pos.x - 1.5));
	float shore = smoothstep(10.0, 13.4, world_pos.z);
	float mud_mask = max(shore * 0.90, max(road_ew * step(-19.0, world_pos.x) * step(world_pos.x, 22.0),
	                                      road_ns * step(-14.0, world_pos.z) * step(world_pos.z, 13.5)));

	col = mix(col, m_col * vec3(0.66, 0.54, 0.39), mud_mask * 0.88);
	nor = mix(nor, m_n, mud_mask * 0.88);
	rgh = mix(rgh, m_r * 0.78, mud_mask * 0.88);

	ALBEDO = col;
	ROUGHNESS = clamp(rgh, 0.40, 0.98);
	SPECULAR = mix(0.24, 0.52, shore * 0.65);
	NORMAL_MAP = nor;
	NORMAL_MAP_DEPTH = 1.35;
}
