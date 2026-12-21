shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, specular_schlick_ggx;

uniform vec3 shallow_color : source_color = vec3(0.32, 0.34, 0.21);
uniform vec3 deep_color : source_color = vec3(0.11, 0.16, 0.13);
uniform float wave_speed = 0.55;
uniform float wave_height = 0.045;
uniform float roughness_val : hint_range(0.0, 1.0) = 0.08;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash(i);
	float b = hash(i + vec2(1.0, 0.0));
	float c = hash(i + vec2(0.0, 1.0));
	float d = hash(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void vertex() {
	float t = TIME * wave_speed;
	float w = sin(VERTEX.x * 0.9 + t) * cos(VERTEX.z * 0.7 - t * 0.8) * wave_height;
	VERTEX.y += w;
}

void fragment() {
	float t = TIME * wave_speed;
	vec2 p = UV * 24.0;
	float n1 = noise(p + vec2(t * 0.6, t * 0.35));
	float n2 = noise(p * 1.9 - vec2(t * 0.45, -t * 0.5));
	float ripples = (n1 + n2) * 0.5;

	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
	ALBEDO = mix(deep_color, shallow_color, clamp(0.28 + fresnel * 0.72 + ripples * 0.18, 0.0, 1.0));
	ROUGHNESS = roughness_val + ripples * 0.06;
	SPECULAR = 0.85;
	METALLIC = 0.12;
	ALPHA = clamp(0.84 + fresnel * 0.14, 0.0, 0.98);
	NORMAL_MAP = vec3(0.5 + (n1 - 0.5) * 0.35, 0.5 + (n2 - 0.5) * 0.35, 1.0);
	NORMAL_MAP_DEPTH = 0.65;
}
