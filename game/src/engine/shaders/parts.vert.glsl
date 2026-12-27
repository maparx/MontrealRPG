// Shapes simple solids from sixteen numbers. `models/parts.ts` says what they mean for each shape.
layout(location = 0) in vec3 aPoint;
layout(location = 1) in vec3 aExtra;
layout(location = 2) in vec4 a0;
layout(location = 3) in vec4 a1;
layout(location = 4) in vec4 a2;
layout(location = 5) in vec4 a3;
layout(location = 6) in vec4 aColour; // w is the kind of material
layout(location = 7) in vec4 aSurface; // glow, snow, seed
uniform mat4 uView;
uniform int uShape;
uniform float uTime, uWind;
out vec3 vWorld, vNormal, vPattern, vPatternNormal, vAcross;
out float vShade, vAboveLand;
flat out vec4 vColour, vSurface;
flat out vec3 vSize;

vec3 rotate(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

void main() {
  vColour = aColour;
  vSurface = vec4(aSurface.xyz, 0.0);
  vShade = 1.0;
  vAcross = vec3(0.0);
  vec3 point;
  if (uShape == ROD || uShape == CYLINDER) {
    vec3 along = a1.xyz - a0.xyz;
    float size = max(length(along), 0.001);
    vec3 w = along / size;
    vec3 u = normalize(abs(w.z) < 0.94 ? vec3(w.y, -w.x, 0.0) : vec3(0.0, w.z, -w.y));
    vec3 v = cross(w, u);
    float end = aExtra.x, radius = mix(a0.w, a1.w, end);
    point = mix(a0.xyz, a1.xyz, end) + radius * (u * aPoint.x + v * aPoint.y + w * aPoint.z);
    vPatternNormal = aExtra.y == 0.0 ? aPoint : vec3(0.0, 0.0, aExtra.y);
    if (uShape == CYLINDER && aExtra.y == 0.0) vPatternNormal = normalize(vec3(aPoint.xy, (a0.w - a1.w) / size));
    vNormal = u * vPatternNormal.x + v * vPatternNormal.y + w * vPatternNormal.z;
    vPattern = vec3(aPoint.xy * radius, end * size + aPoint.z * radius);
    vSize = vec3(radius, radius, size);
  } else if (uShape == BLADE) {
    float across = aPoint.x, up = aPoint.y;
    vec3 left = a3.xyz - a0.xyz;
    vec3 flatNormal = normalize(cross(a1.xyz - a0.xyz + a2.xyz - a3.xyz, left + a2.xyz - a1.xyz) + 1e-5);
    float sway = sin(uTime * 2.1 + a2.w * 3.0 + across * 2.0 + up * 2.5) * uWind * up * up * length(left) * 0.05;
    point = mix(mix(a0.xyz, a1.xyz, across), mix(a3.xyz, a2.xyz, across), up) + flatNormal * sway;
    vNormal = flatNormal;
    vPattern = vec3(across * length(a1.xyz - a0.xyz), a2.w * 7.3, up * length(left));
    vPatternNormal = vec3(0.0, 1.0, 0.0);
    vAcross = vec3(across, up, 0.0);
    vSize = vec3(1.0);
  } else {
    vec3 corner = aPoint;
    if (uShape == ROCK) {
      // Push the point of a cube out to the nearest cutting plane.
      vec3 direction = normalize(aPoint);
      float reach = 1.0 / max(max(abs(direction.x), abs(direction.y)), abs(direction.z));
      for (int i = 0; i < ROCK_CUTS; i++) {
        vec4 cut = rockCut(aSurface.z, i);
        float facing = dot(direction, cut.xyz);
        if (facing > 0.001) reach = min(reach, cut.w / facing);
      }
      corner = direction * reach;
      vAcross = direction;
    }
    vPattern = corner * a1.xyz;
    vPatternNormal = uShape == BOX ? aExtra : normalize(uShape == BALL ? aPoint / a1.xyz : aPoint);
    vNormal = rotate(a2, vPatternNormal);
    vSize = a1.xyz;
    point = a0.xyz + rotate(a2, vPattern);
  }
  vWorld = point / UNITS_PER_METRE;
  vAboveLand = vWorld.z - landAt(vWorld.xy);
  gl_Position = uView * vec4(vWorld, 1.0);
}
