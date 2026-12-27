// Sun, sky, lamps and haze, for the shaders that light solid and see-through surfaces.
uniform sampler2D uDepth, uLamps, uLampLists;
uniform sampler2DShadow uShadowMap;
uniform mat4 uInverseView, uSunView;
uniform vec3 uEye, uSunDirection, uSunColour, uSkyColour, uGroundColour, uFogColour;
uniform vec3 uFog; // where haze starts, how fast it thickens, and how much ground mist
uniform float uTime, uShadowBlur;

// The number of a lamp that can change this part of the picture, or a negative number after the last one.
int lampAt(vec2 uv, int place) {
  ivec2 cell = min(ivec2(uv * vec2(LIST_COLUMNS, LIST_ROWS)), ivec2(LIST_COLUMNS, LIST_ROWS) - 1);
  return int(texelFetch(uLampLists, ivec2(place / 4, cell.y * LIST_COLUMNS + cell.x), 0)[place % 4]);
}

vec3 worldAt(vec2 uv, float depth) {
  vec4 p = uInverseView * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

float sunShadow(vec3 point, vec3 normal) {
  vec3 at = (uSunView * vec4(point + normal * 0.044 + uSunDirection * 0.025, 1.0)).xyz * 0.5 + 0.5;
  if (any(lessThan(at.xy, vec2(0.002))) || any(greaterThan(at.xy, vec2(0.998))) || at.z > 1.0) return 1.0;
  float start = pixelRandom(gl_FragCoord.xy) * 6.283, light = 0.0;
  for (int i = 0; i < SHADOW_SAMPLES; i++) {
    float r = sqrt((float(i) + 0.5) / float(SHADOW_SAMPLES)), angle = start + float(i) * 2.39996;
    light += texture(uShadowMap, vec3(at.xy + vec2(cos(angle), sin(angle)) * r * uShadowBlur, at.z - 0.0007));
  }
  return light / float(SHADOW_SAMPLES);
}

vec3 highlight(vec3 normal, vec3 toEye, vec3 toLight, float rough, vec3 shine) {
  vec3 middle = normalize(toEye + toLight);
  float a = rough * rough, nh = max(dot(normal, middle), 0.0), nl = max(dot(normal, toLight), 0.0);
  float nv = max(dot(normal, toEye), 0.05), vh = max(dot(toEye, middle), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0, spread = a * a / (3.1416 * d * d + 1e-5);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0, hidden = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0);
  return min(vec3(spread * hidden * nl) * (shine + (1.0 - shine) * pow(1.0 - vh, 5.0)), vec3(9.0));
}

vec3 skyAlong(vec3 direction, float rough) {
  vec3 colour = mix(uGroundColour, uSkyColour * 1.9, smoothstep(-0.15, 0.75, direction.z));
  float cloud = texture(uNoise, direction.xy / (direction.z + 0.6) * 0.09 + uTime * 0.0007).r;
  return colour * mix(1.0, 0.45 + 2.5 * cloud * cloud, 1.0 - rough);
}

float hazeAt(vec3 point) { return 1.0 - exp(-max(0.0, distance(point, uEye) - uFog.x) * uFog.y); }
