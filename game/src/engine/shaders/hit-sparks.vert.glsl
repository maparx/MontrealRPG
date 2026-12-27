// Sparks that fly from a hit. `fire.frag.glsl` colours them. Each one follows from the age of the hit alone.
uniform mat4 uView;
uniform vec3 uEye;
uniform vec4 uHit[MAX_HITS]; // place, seconds since the hit
uniform vec2 uAway[MAX_HITS]; // the direction of the blow, and a number that makes each hit different
out vec2 vCorner;
out vec3 vWorld;
flat out vec2 vFade;
flat out float vSeed;

float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  int hit = gl_InstanceID / SPARKS_PER_HIT;
  vec4 place = uHit[hit];
  vSeed = random(float(gl_InstanceID % SPARKS_PER_HIT) + uAway[hit].y * 17.0);
  float angle = uAway[hit].x + (random(vSeed * 91.0) - 0.5) * 2.4, fast = 1.5 + 4.5 * random(vSeed * 53.0);
  float seconds = place.w, age = seconds / (HIT_LASTS * (0.45 + 0.55 * random(vSeed * 37.0)));
  vec3 start = vec3(cos(angle) * fast, sin(angle) * fast, 0.6 + 3.2 * random(vSeed * 71.0));
  vec3 speed = start - vec3(0.0, 0.0, 9.8 * seconds);
  vWorld = place.xyz + start * seconds - vec3(0.0, 0.0, 4.9 * seconds * seconds);
  vec3 along = normalize(speed), across = normalize(cross(along, uEye - vWorld));
  float left = clamp(1.0 - age, 0.0, 1.0);
  vWorld += across * vCorner.x * 0.055 * left + along * (vCorner.y - 1.0) * (0.08 + 0.04 * length(speed)) * left;
  vFade = vec2(left * 4.0, age);
  gl_Position = uView * vec4(vWorld, 1.0);
}
