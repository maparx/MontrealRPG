// Flakes live in a box around the camera target and wrap around its sides, so a few hundred fill any place.
uniform mat4 uView;
uniform vec3 uEye, uTarget, uRight, uUp, uWind;
uniform float uRain; // 1 for drops, 0 for flakes
uniform float uAsh; // 1 for scraps of ash that tumble
uniform float uTime, uLandHeight; // metres, where the land is under the camera target
out vec2 vCorner;
out float vStrength;
out float vSeed;
out vec3 vWorld;

float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float flake = float(gl_InstanceID), speed = mix(0.6 + 0.8 * random(flake + 9.1), 0.9 + 0.2 * random(flake + 9.1), uRain);
  vec3 size = vec3(32.5, 32.5, 18.75), corner = uTarget - size * 0.5;
  vec3 at = vec3(random(flake + 0.1), random(flake + 7.3), random(flake + 3.7)) * size + uWind * uTime * speed +
    vec3(sin(uTime * 1.1 + flake), cos(uTime * 0.9 + flake * 2.0), 0.0) * 0.31 * (1.0 - uRain);
  at = vec3(mod(at.xy - corner.xy, size.xy) + corner.xy, mod(at.z, size.z) - 0.6 + uLandHeight);
  float away = distance(at, uEye), some = random(flake + 2.2);
  if (uRain > 0.5) {
    // A drop is a streak along its way, never thinner than the picture can show.
    vec3 way = normalize(uWind), side = normalize(cross(way, at - uEye));
    vWorld = at + side * vCorner.x * max(0.004, away * 0.00055) + way * vCorner.y * (0.11 + 0.15 * some);
  } else {
    vec3 trail = normalize(mix(uUp, normalize(uWind), 0.55));
    vec3 snow = (uRight * vCorner.x + trail * vCorner.y * 1.5) * (0.016 + 0.02 * some);
    // Ash is a flat scrap that turns over as it sinks, so it looks wide and then thin.
    float turn = uTime * (0.7 + some) + flake, flip = 0.25 + 0.75 * abs(sin(uTime * (0.9 + 1.3 * some) + flake * 3.0));
    vec2 scrap = vec2(vCorner.x, vCorner.y * flip) * (0.022 + 0.05 * some * some);
    scrap = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * scrap;
    vWorld = at + mix(snow, uRight * scrap.x + uUp * scrap.y, uAsh);
  }
  vSeed = flake;
  vStrength = smoothstep(5.0, 10.0, away) * (0.35 + 0.5 * random(flake + 5.0)) * mix(1.0, 0.42, uRain);
  gl_Position = uView * vec4(vWorld, 1.0);
}
