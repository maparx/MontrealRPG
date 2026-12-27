// Lights the whole picture at once: sun, sky, lamps, then haze and mist.
in vec2 vUv;
out vec4 result;
uniform sampler2D uColours, uNormals, uLightInfo, uDepth, uContact;
uniform sampler2DShadow uShadowMap;
uniform mat4 uInverseView, uView, uSunView;
uniform vec3 uEye, uSunDirection, uSunColour, uSkyColour, uGroundColour, uFogColour;
uniform vec3 uFog; // where haze starts, how fast it thickens, and how much ground mist
uniform float uTime, uShadowBlur;
uniform float uLandHeight; // metres, under the camera target
uniform sampler2D uLamps, uLampLists;

// The number of a lamp that can change this part of the picture, or a negative number after the last one.
int lampAt(int place) {
  ivec2 cell = min(ivec2(vUv * vec2(LIST_COLUMNS, LIST_ROWS)), ivec2(LIST_COLUMNS, LIST_ROWS) - 1);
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

// Walks across the picture towards a lamp and stops at anything in the way.
float lampShadow(vec3 point, vec3 toLamp, float distanceToLamp, vec3 normal) {
  float start = pixelRandom(gl_FragCoord.xy + 5.3);
  point += normal * 0.16;
  for (int i = 0; i < SHADOW_STEPS; i++) {
    float t = (float(i) + start) / float(SHADOW_STEPS);
    t *= t * 0.7 + 0.3;
    vec3 at = point + toLamp * distanceToLamp * t;
    vec4 screen = uView * vec4(at, 1.0);
    vec2 uv = screen.xy / screen.w * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float depth = texture(uDepth, uv).r;
    if (depth >= 1.0) continue;
    float behind = distance(uEye, at) - distance(uEye, worldAt(uv, depth));
    if (behind > 0.11 + 0.05 * distanceToLamp * t && behind < 1.06) return 0.0;
  }
  return 1.0;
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

vec3 lightPoint(vec3 point, vec3 toEye) {
  vec4 colourInfo = texture(uColours, vUv), normalInfo = texture(uNormals, vUv), info = texture(uLightInfo, vUv);
  vec3 colour = colourInfo.rgb * colourInfo.rgb, normal = normalize(normalInfo.xyz * 2.0 - 1.0);
  float rough = max(colourInfo.a, 0.05), glow = info.r * info.r * MAX_GLOW, metal = info.a;
  float open = texture(uContact, vUv).r * info.b;
  bool snow = normalInfo.a > 0.2;
  vec3 shine = mix(vec3(info.g), colour, metal), matt = colour * (1.0 - metal);

  float sunAngle = dot(normal, uSunDirection), sunlit = sunAngle > -0.3 ? sunShadow(point, normal) : 0.0;
  float sun = snow ? saturate(sunAngle * 0.8 + 0.2) : max(sunAngle, 0.0); // light spreads inside snow
  vec3 result = matt * (mix(uGroundColour, uSkyColour, normal.z * 0.5 + 0.5) * open + uSunColour * sun * sunlit);
  result += highlight(normal, toEye, uSunDirection, max(rough, 0.16), shine) * uSunColour * sunlit * 0.8;
  float grazing = pow(1.0 - max(dot(normal, toEye), 0.0), 5.0);
  result += skyAlong(reflect(-toEye, normal), rough) * (shine + (max(vec3(1.0 - rough), shine) - shine) * grazing) *
    pow(1.0 - rough * 0.82, 1.6) * 1.6 * open * mix(0.35, 1.0, sunlit);

  for (int i = 0; i < LAMPS_PER_CELL; i++) {
    int lamp = lampAt(i);
    if (lamp < 0) break;
    vec4 place = texelFetch(uLamps, ivec2(lamp, L_PLACE), 0); // position, reach
    vec3 toLamp = place.xyz - point;
    float squared = dot(toLamp, toLamp), reach = place.w;
    if (squared > reach * reach) continue;
    float size = sqrt(squared);
    toLamp /= size;
    float angle = dot(normal, toLamp);
    if (snow) angle = angle * 0.85 + 0.15;
    if (angle <= 0.0) continue;
    float fade = 1.0 - squared * squared / (reach * reach * reach * reach);
    vec4 light = texelFetch(uLamps, ivec2(lamp, L_COLOUR), 0); // colour, then 1 for a lamp that casts shadows
    float strength = fade * fade / (squared + 1.406);
    if (light.w > 0.5) strength *= lampShadow(point, toLamp, min(size, 6.25), normal);
    result += (matt * angle + highlight(normal, toEye, toLamp, max(rough, 0.14), shine) * 1.2) * light.rgb *
      strength * mix(0.4, 1.0, open);
  }
  if (snow) {
    float glitter = texture(uNoise, point.xy * 7.76).g * texture(uNoise, point.xy * 5.68 + 0.3).g;
    result += smoothstep(0.42, 0.5, glitter) * pow(max(dot(normal, normalize(toEye + uSunDirection)), 0.0), 20.0) *
      uSunColour * sunlit * 0.6;
  }
  return result + colour * glow * (2.2 + glow * 0.5);
}

void main() {
  float depth = texture(uDepth, vUv).r;
  vec3 point = worldAt(vUv, depth), direction = normalize(worldAt(vUv, 1.0) - uEye), colour;
  if (depth < 1.0) colour = lightPoint(point, -direction);
  else {
    // Past the last ground there is only haze.
    point = uEye + direction * max((uLandHeight - 11.0 - uEye.z) / direction.z, 1.0);
    colour = uFogColour;
  }
  float haze = 1.0 - exp(-max(0.0, distance(point, uEye) - uFog.x) * uFog.y);
  vec2 drift = point.xy * 0.028 + vec2(uTime * 0.006, uTime * 0.0035);
  float wisps = texture(uNoise, drift).r * 0.6 + texture(uNoise, drift * 2.3 - uTime * 0.004).r * 0.4;
  float above = point.z - landAt(point.xy);
  float mist = exp(-max(above, 0.0) * 1.52) * uFog.z * smoothstep(0.34, 0.72, wisps);
  float deep = above < -0.375 ? 1.0 - exp((above + 0.375) * 0.44) : 0.0;
  float air = saturate(1.0 - (1.0 - haze) * (1.0 - mist) * (1.0 - deep));
  colour = mix(colour, uFogColour * (0.75 + 0.5 * wisps), air);

  // Lamps light up the mist between them and the camera.
  for (int i = 0; i < LAMPS_PER_CELL; i++) {
    int lamp = lampAt(i);
    if (lamp < 0) break;
    vec4 place = texelFetch(uLamps, ivec2(lamp, L_PLACE), 0); // position, reach
    vec3 fromLamp = uEye - place.xyz;
    float reach = place.w, along = dot(direction, fromLamp);
    float closest = sqrt(max(dot(fromLamp, fromLamp) - along * along, 0.019));
    float amount = (atan((distance(point, uEye) + along) / closest) - atan(along / closest)) / closest;
    amount *= smoothstep(reach, reach * 0.15, closest);
    colour += texelFetch(uLamps, ivec2(lamp, L_COLOUR), 0).rgb * max(amount, 0.0) * uFog.z * 0.016;
  }
  result = vec4(max(colour, 0.0), 1.0);
}
