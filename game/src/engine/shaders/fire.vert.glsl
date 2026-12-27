// Smoke, sparks and flames. Each one follows from the time alone, so nothing has to be remembered between frames.
uniform mat4 uView;
uniform vec3 uEye, uRight, uUp, uWind;
uniform sampler2D uLamps;
uniform int uKind, uPerFire;
uniform float uTime;
out vec2 vCorner;
out vec3 vWorld;
flat out vec2 vFade; // strength, and how far through its life it is
flat out float vSeed;

float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec4 fire = texelFetch(uLamps, ivec2(gl_InstanceID / uPerFire, L_FIRE), 0); // the foot of the flames, then their height
  float number = float(gl_InstanceID), size = fire.w, offset = random(number + 0.7);
  if (uKind == FLAME) {
    float angle = number * 2.4, away = offset * 0.42 * size;
    size *= gl_InstanceID % uPerFire == 0 ? 0.6 : 0.4 + 0.12 * random(number + 3.1);
    vec3 foot = fire.xyz + vec3(cos(angle), sin(angle), 0.0) * away;
    vWorld = foot + (uRight * vCorner.x + normalize(uUp + vec3(0.0, 0.0, 0.8)) * (vCorner.y + 0.82) * 1.7) * size;
    vFade = vec2(1.0, 0.0);
    vSeed = offset;
  } else {
    float lasts = uKind == SPARK ? 0.8 + offset : 2.6 + offset;
    float turns = uTime / lasts + random(number + 5.9), age = fract(turns);
    vSeed = random(number + floor(turns) * 7.31); // each spark and puff differs from the one before it
    float angle = vSeed * 6.283, seconds = age * lasts;
    vec3 start = fire.xyz + vec3(cos(angle), sin(angle), 0.0) * 0.3 * size * random(vSeed * 91.0);
    if (uKind == SPARK) {
      vec3 speed = vec3(cos(angle * 3.0), sin(angle * 5.0), 0.0) * 0.35 + uWind * 0.1;
      speed.z = 0.7 + random(vSeed * 53.0) * 1.1;
      start.z += 0.3 * size;
      vWorld = start + speed * seconds - vec3(0.0, 0.0, 0.18 * seconds * seconds);
      vec3 along = normalize(speed), across = normalize(cross(along, uEye - vWorld));
      vWorld += across * vCorner.x * 0.021 + along * (vCorner.y - 1.0) * 0.06;
      vFade = vec2(1.0 - age, age);
    } else {
      start.z += size;
      vWorld = start + vec3(uWind.xy * 0.13, 0.75) * seconds;
      vWorld += (uRight * vCorner.x + uUp * vCorner.y) * mix(0.22, 0.85, age);
      vFade = vec2(0.62 * smoothstep(0.0, 0.15, age) * smoothstep(1.0, 0.4, age), age);
    }
  }
  gl_Position = uView * vec4(vWorld, 1.0);
}
