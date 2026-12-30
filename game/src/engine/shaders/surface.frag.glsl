// Works out colour, bumps, roughness and settled snow for everything except the ground.
in vec3 vWorld, vNormal, vPattern, vPatternNormal, vAcross;
in float vShade, vAboveLand;
flat in vec4 vColour, vSurface;
flat in vec3 vSize;
uniform int uShape;
uniform vec3 uEye;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;

struct Surface {
  vec3 colour;
  float bright; // multiplies the colour
  float height; // bumps, in model units
  float rough;
  float shine; // reflection when seen straight on
  float metal;
  float glow;
  float snow;
};

// Reads the noise picture from three sides, so it never stretches.
vec4 noiseAround(vec3 point, vec3 normal, float scale) {
  vec3 weight = max(abs(normal) - 0.3, 0.0) + 1e-4;
  weight /= weight.x + weight.y + weight.z;
  return texture(uNoise, point.yz * scale + 0.13) * weight.x + texture(uNoise, point.xz * scale + 0.37) * weight.y +
    texture(uNoise, point.xy * scale + 0.71) * weight.z;
}

vec3 bump(vec3 normal, vec3 point, float height) {
  vec3 dx = dFdx(point), dy = dFdy(point);
  vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
  float area = dot(dx, r1), limit = abs(area) * 2.2;
  vec3 slope = sign(area) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(area) * normal - clamp(slope, -limit, limit));
}

// Gives a rock flat faces with worn edges.
void shapeRock(inout vec3 normal, inout vec3 patternNormal, inout float height) {
  vec3 direction = normalize(vAcross), size = abs(direction);
  float nearest, second = 9.0;
  vec3 face;
  if (size.x > size.y && size.x > size.z) { nearest = 1.0 / size.x; face = vec3(sign(direction.x), 0.0, 0.0); }
  else if (size.y > size.z) { nearest = 1.0 / size.y; face = vec3(0.0, sign(direction.y), 0.0); }
  else { nearest = 1.0 / size.z; face = vec3(0.0, 0.0, sign(direction.z)); }
  for (int i = 0; i < ROCK_CUTS; i++) {
    vec4 cut = rockCut(vSurface.z, i);
    float facing = dot(direction, cut.xyz);
    if (facing <= 0.001) continue;
    float reach = cut.w / facing;
    if (reach < nearest) { second = nearest; nearest = reach; face = cut.xyz; } else second = min(second, reach);
  }
  patternNormal = normalize(face / vSize);
  normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(normal, uEye - vWorld) < 0.0) normal = -normal;
  height -= (1.0 - smoothstep(0.0, 0.07, second - nearest)) * 1.4;
}

vec4 woodGrain(vec2 uv, float seed) { return texture(uNoise, vec2(uv.x * 0.07, uv.y * 0.007) + seed * 0.31); }

void wood(inout Surface s, vec3 point, vec3 normal, vec2 uv, vec4 fine, float seed) {
  bool round = uShape == ROD || uShape == CYLINDER;
  vec2 along = round ? vec2(atan(point.y, point.x) * vSize.x, point.z) : uv;
  if (uShape == BOX && vSize.z < max(vSize.x, vSize.y)) {
    if (abs(normal.z) < 0.6) along = along.yx;
    else if (vSize.x > vSize.y) along = along.yx;
  }
  vec4 grain = woodGrain(along, seed);
  s.height = grain.r * 1.7 - smoothstep(0.72, 0.95, grain.b) * 1.3 + fine.g * 0.35;
  s.bright = 0.36 + 0.95 * grain.r - 0.3 * smoothstep(0.75, 0.95, grain.b);
  s.rough = 0.82;
}

void iron(inout Surface s, vec4 broad, vec4 fine) {
  float rust = smoothstep(0.46, 0.66, broad.r + 0.2 * (fine.g - 0.5));
  s.height = fine.g * 0.5 + rust * 0.8;
  s.colour = mix(s.colour, vec3(0.095, 0.036, 0.014) * (0.6 + 0.9 * fine.r), rust * 0.85);
  s.bright = 0.65 + 0.5 * broad.r;
  s.rough = mix(0.38, 0.9, rust);
  s.metal = mix(0.85, 0.1, rust);
  s.shine = mix(0.5, 0.04, rust);
}

void ice(inout Surface s, vec4 broad, vec4 fine) {
  float crack = smoothstep(0.72, 0.97, broad.b);
  s.height = broad.r * 2.6 + fine.r * 0.8 - crack * 0.8;
  s.bright = 0.3 + 1.35 * broad.r * broad.r;
  s.colour = mix(s.colour, vec3(0.34, 0.45, 0.5), crack * 0.55 + fine.b * 0.16);
  s.rough = mix(0.1, 0.42, fine.r);
  s.shine = 0.05;
  s.glow = max(s.glow, 0.02);
}

// Rows of cut stone of uneven width, stained by rain and moss.
void ashlar(inout Surface s, vec2 uv, vec4 broad, vec4 fine) {
  vec2 at = uv + 400.0;
  float rowHeight = 7.0, row = floor(at.y / rowHeight), width = 10.0 + hash(vec2(row, 5.0)) * 8.0;
  float along = at.x + hash(vec2(row, 1.0)) * 17.0, column = floor(along / width);
  vec2 inside = vec2(along - column * width, at.y - row * rowHeight);
  float edge = min(min(inside.x, width - inside.x), min(inside.y, rowHeight - inside.y)) + (fine.r - 0.5) * 1.3;
  float each = hash(vec2(column, row + 77.0));
  s.height = smoothstep(-0.1, 1.5, edge) * 2.2 + (each - 0.5) * 1.6 + broad.r * 2.2 + fine.r * 0.9;
  s.bright = (0.62 + each * 0.36 + 0.7 * (broad.r - 0.3)) * mix(0.32, 1.0, smoothstep(0.1, 0.9, edge)) *
    (0.7 + 0.6 * fine.g);
  s.colour = mix(s.colour, s.colour * vec3(1.16, 1.0, 0.78), step(0.82, each));
  s.colour = mix(s.colour, vec3(0.045, 0.055, 0.022), smoothstep(0.56, 0.78, broad.g * 0.4 + broad.r * 0.7) * 0.4);
  s.bright *= 0.6 + 0.75 * texture(uNoise, vec2(uv.x * 0.013, uv.y * 0.0016)).r;
  s.rough = 0.84;
}

// Large smooth blocks of a public building, washed by rain. The joints fade out before they are finer than a pixel.
void granite(inout Surface s, vec2 uv, vec4 broad, vec4 fine) {
  vec2 at = uv + 400.0;
  float rowHeight = 4.6, row = floor(at.y / rowHeight), width = 11.0 + hash(vec2(row, 5.0)) * 8.0;
  float along = at.x + hash(vec2(row, 1.0)) * 19.0, column = floor(along / width);
  vec2 inside = vec2(along - column * width, at.y - row * rowHeight), change = fwidth(uv);
  float pixel = max(change.x, change.y), seen = 1.0 - smoothstep(1.4, 3.2, pixel);
  float edge = min(min(inside.x, width - inside.x), min(inside.y, rowHeight - inside.y));
  float joint = (1.0 - smoothstep(0.1, max(0.7, pixel), edge)) * seen, each = hash(vec2(column, row + 77.0));
  float rain = texture(uNoise, vec2(uv.x * 0.021, uv.y * 0.0021)).r, soot = smoothstep(0.42, 0.78, broad.r * 0.5 + rain * 0.5 + 0.45 * (1.0 - vShade));
  s.height = broad.r * 1.2 + fine.r * 0.6 + (each - 0.5) * 0.3 * seen - joint * 0.45;
  s.bright = (1.0 + (each - 0.5) * 0.2 + 0.24 * (fine.g - 0.5)) * (1.0 - 0.3 * joint) * (0.66 + 0.68 * rain);
  s.colour = mix(s.colour, s.colour * vec3(1.05, 1.0, 0.92), step(0.7, each));
  s.colour = mix(s.colour, s.colour * vec3(0.42, 0.42, 0.4), soot * 0.7);
  s.rough = 0.82;
}

// Cut stone. Dirt gathers in what is carved deep, rain washes the edges and leaves dark streaks below them, and moss
// grows on ledges and near the ground.
void limestone(inout Surface s, vec2 uv, vec3 normal, vec4 broad, vec4 fine) {
  float side = 1.0 - abs(normal.z), deep = smoothstep(0.1, 0.62, 1.0 - vShade);
  float rain = texture(uNoise, vec2(uv.x * 0.034, uv.y * 0.0032)).r, thin = texture(uNoise, vec2(uv.x * 0.11, uv.y * 0.006) + 0.4).r;
  float streak = side * smoothstep(0.46, 0.84, rain * 0.72 + thin * 0.32);
  s.height = broad.r * 0.7 + fine.r * 0.32;
  s.bright = 0.92 + 0.42 * (broad.r - 0.5) + 0.3 * (fine.g - 0.5) + 0.16 * smoothstep(0.55, 0.75, broad.g);
  s.bright *= (1.0 - 0.46 * streak) * (1.0 - 0.8 * deep);
  s.colour = mix(s.colour, s.colour * vec3(0.8, 0.84, 0.86), streak);
  float ground = 1.0 - smoothstep(0.0, 0.9, vAboveLand), ledge = smoothstep(0.55, 0.9, normal.z);
  float moss = smoothstep(0.5, 0.78, broad.r * 0.62 + broad.g * 0.2 + fine.g * 0.1 + 0.26 * ground + 0.07 * ledge + 0.1 * deep);
  s.colour = mix(s.colour, vec3(0.046, 0.058, 0.021) * (0.6 + 0.9 * fine.r), moss * 0.8);
  s.height += moss * fine.r * 1.2;
  s.rough = mix(0.8, 0.95, moss);
}

void slate(inout Surface s, vec2 uv, vec4 fine) {
  vec2 at = uv + 300.0;
  float row = floor(at.y / 5.0), along = at.x + mod(row, 2.0) * 4.0, column = floor(along / 8.0);
  vec2 inside = vec2(along - column * 8.0, at.y - row * 5.0);
  float each = hash(vec2(column, row));
  s.height = inside.y * 0.36 + (each - 0.5) * 0.8 - step(min(inside.x, 8.0 - inside.x), 0.45);
  s.bright = 0.45 + 0.6 * each + 0.4 * (fine.g - 0.5);
  s.rough = 0.5;
  s.shine = 0.05;
}

void brick(inout Surface s, vec2 uv, vec4 fine) {
  vec2 at = uv + 400.0;
  float row = floor(at.y / 3.6), along = at.x + mod(row, 2.0) * 4.0, column = floor(along / 8.0);
  vec2 inside = vec2(along - column * 8.0, at.y - row * 3.6);
  float edge = min(min(inside.x, 8.0 - inside.x), min(inside.y, 3.6 - inside.y)), each = hash(vec2(column, row));
  s.height = min(edge, 0.6) * 1.8 + fine.r;
  s.bright = (0.42 + 0.7 * each) * mix(0.4, 1.0, smoothstep(0.2, 0.5, edge));
  s.rough = 0.9;
}

// Frost creeps in from the corners. Someone is home when `glow` is set: curtains on each side, a warm room behind.
void pane(inout Surface s, vec3 point, vec4 broad, vec4 fine) {
  float corner = 0.0144 * length(point.xz - vec2(0.0, 16.0));
  float frost = smoothstep(0.35, 0.75, broad.r * 0.7 + fine.r * 0.5 + corner);
  s.bright = 0.7 + 0.5 * broad.r;
  s.height = broad.r * 0.5;
  s.rough = mix(0.12, 0.6, frost);
  s.shine = 0.06;
  s.colour = mix(s.colour, vec3(0.16, 0.19, 0.2), frost * 0.55);
  if (s.glow <= 0.0) return;
  float curtain = smoothstep(2.6, 6.4, abs(point.x));
  float folds = 0.72 + 0.28 * sin(point.x * 2.6 + broad.r * 5.0);
  s.colour = mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.27, 0.06), curtain) * (0.75 + 0.5 * broad.r);
  s.glow = mix(1.25 - 0.028 * abs(point.z - 14.0), 0.62 * folds, curtain) * 0.62 * (1.0 - frost * 0.45);
  s.rough = 0.4;
}

void copper(inout Surface s, vec3 point, vec3 normal, vec4 broad) {
  float along = abs(normal.x) > abs(normal.y) ? point.y : point.x;
  float seam = abs(fract(along / 9.0) - 0.5) * 9.0;
  float streak = texture(uNoise, vec2(along * 0.03, point.z * 0.004)).r;
  s.height = smoothstep(0.9, 0.2, seam) * 1.6 + broad.r * 0.8;
  s.bright = 0.55 + 0.8 * streak;
  s.colour = mix(s.colour, vec3(0.05, 0.038, 0.03), smoothstep(0.5, 0.75, broad.r + 0.25 * (streak - 0.5)) * 0.6);
  s.rough = 0.62;
  s.shine = 0.06;
}

void bark(inout Surface s, vec3 point, vec3 normal, vec4 broad, vec4 fine, float seed) {
  vec4 ridges = uShape == PIECE
    ? noiseAround(point * vec3(1.0, 1.0, 0.2), normal, 0.05)
    : texture(uNoise, vec2(atan(point.y, point.x) * max(vSize.x, 1.0) * 0.05, point.z * 0.012) + seed * 0.3);
  s.height = ridges.r * 3.4 - smoothstep(0.55, 0.9, ridges.b) * 2.2 + fine.g * 0.6;
  s.bright = 0.24 + 0.95 * ridges.r - 0.2 * ridges.b;
  s.colour = mix(s.colour, vec3(0.05, 0.06, 0.028), smoothstep(0.6, 0.8, broad.r) * 0.45);
  s.rough = 0.92;
}

// Snow settles on whatever faces the sky, in uneven patches.
void settleSnow(inout Surface s, inout vec3 normal, vec3 point, vec3 patternNormal, vec4 broad, vec4 fine, float seed) {
  vec3 smoothNormal = normalize(vNormal);
  float patches = noiseAround(point + seed * 2.3, patternNormal, 0.0075).r - 0.5;
  float up = smoothNormal.z * 0.86 + normal.z * 0.14 + (broad.r - 0.5) * 0.62 + patches * 0.5 + (s.snow - 1.0) * 0.3;
  float cover = smoothstep(0.6, 0.7, up);
  vec3 lumps = (vec3(fine.rg, 0.5) - 0.5) * 0.22;
  normal = normalize(mix(normal, smoothNormal + vec3(0.0, 0.0, 0.25) + lumps, cover * 0.85));
  s.colour = mix(s.colour, vec3(0.36, 0.375, 0.385) * (0.82 + 0.3 * fine.r), cover);
  s.rough = mix(s.rough, 0.86, cover);
  s.shine = mix(s.shine, 0.04, cover);
  s.metal *= 1.0 - cover;
  s.glow *= 1.0 - cover;
}

void main() {
#ifdef OPENING
  if (isCutAway(vWorld, uEye)) discard;
#endif
  int kind = int(vColour.w + 0.5);
  float seed = vSurface.z;
  vec3 normal = normalize(vNormal), point = vPattern, patternNormal = vPatternNormal;
  if (uShape == BLADE && dot(normal, uEye - vWorld) < 0.0) normal = -normal;
  float shapeHeight = 0.0;
  if (uShape == ROCK) shapeRock(normal, patternNormal, shapeHeight);
  float rim = 1.0;
  if (uShape == BOX) {
    vec3 gap = vSize - abs(point);
    vec3 face = abs(patternNormal);
    rim = min(face.x > 0.5 ? 99.0 : gap.x, min(face.y > 0.5 ? 99.0 : gap.y, face.z > 0.5 ? 99.0 : gap.z));
    if (kind == M_ASHLAR || kind == M_BRICK || kind == M_STONE) {
      // Walls that meet share one pattern of stones.
      point = vWorld * UNITS_PER_METRE;
      seed = 0.0;
    }
  }
  vec4 broad = noiseAround(point + seed * 3.7, patternNormal, 0.021);
  vec4 fine = noiseAround(point + seed * 5.1, patternNormal, 0.083);
  vec2 uv = abs(patternNormal.x) > 0.6 ? point.yz : abs(patternNormal.y) > 0.6 ? point.xz : point.xy;

  Surface s = Surface(vColour.rgb, 0.8 + 0.4 * fine.r, 0.0, 0.85, 0.04, 0.0, vSurface.x, vSurface.y);
  if (kind == M_ROPE) {
    s.height = fine.g * 1.5 + fine.a * 0.8 + broad.r;
    s.bright = 0.4 + 0.6 * broad.r + 0.4 * fine.g;
    s.rough = 0.96;
    s.shine = 0.02;
  } else if (kind == M_LEATHER) {
    s.height = broad.r * 1.4 - broad.b * 0.9 + fine.g * 0.4;
    s.bright = 0.45 + 0.85 * broad.r - 0.25 * broad.b;
    s.rough = mix(0.72, 0.42, broad.r);
    s.shine = 0.05;
  } else if (kind == M_WOOD) wood(s, point, patternNormal, uv, fine, seed);
  else if (kind == M_IRON) iron(s, broad, fine);
  else if (kind == M_ICE) ice(s, broad, fine);
  else if (kind == M_STONE) {
    s.height = broad.r * 2.6 + fine.r * 1.1 - smoothstep(0.86, 0.99, broad.b) * 2.0;
    s.bright = 0.38 + 0.85 * broad.r * (0.55 + 0.9 * fine.g);
    s.rough = 0.86;
  } else if (kind == M_ASHLAR) ashlar(s, uv, broad, fine);
  else if (kind == M_GRANITE) granite(s, uv, broad, fine);
  else if (kind == M_LIMESTONE) limestone(s, uv, patternNormal, broad, fine);
  else if (kind == M_SLATE) slate(s, uv, fine);
  else if (kind == M_SNOW) {
    s.height = broad.r * 3.0 + fine.r * 0.9 + fine.g * 0.3;
    s.bright = 0.86 + 0.22 * broad.r;
    s.rough = 0.8;
    s.snow = 0.0;
  } else if (kind == M_GLOW) {
    s.glow = max(s.glow, 1.0) * (0.8 + 0.4 * fine.r);
    s.bright = 1.0;
    s.rough = 0.5;
  } else if (kind == M_BARK) bark(s, point, patternNormal, broad, fine, seed);
  else if (kind == M_BRASS) {
    s.height = fine.r * 0.5;
    s.bright = 0.4 + 0.9 * broad.r;
    s.rough = mix(0.52, 0.26, broad.r);
    s.metal = 1.0;
    s.shine = 0.6;
  } else if (kind == M_BRICK) brick(s, uv, fine);
  else if (kind == M_PANE) pane(s, point, broad, fine);
  else if (kind == M_COPPER) copper(s, point, patternNormal, broad);

  s.height += shapeHeight;
  if (uShape == BOX && kind != M_GLOW) {
    // Worn edges are chipped and paler.
    float chip = (fine.r - 0.35) * 2.2;
    s.height -= smoothstep(1.6 + chip, 0.0, rim) * 1.2;
    s.bright *= 1.0 + 0.35 * smoothstep(1.3 + chip, 0.2, rim);
  }
  s.colour *= max(s.bright * mix(0.6, 1.0, vShade), 0.02);
  normal = bump(normal, vWorld, s.height * 0.62 / UNITS_PER_METRE);
  if (kind != M_GLOW) {
    float nearGround = 1.0 - smoothstep(0.0, 0.525, vAboveLand);
    s.colour *= 1.0 - 0.45 * nearGround * (0.4 + 0.6 * broad.r); // splashed dirt
    if (s.snow > 0.0) settleSnow(s, normal, point, patternNormal, broad, fine, seed);
  }
  if (kind == M_GRANITE || kind == M_STONE || kind == M_COPPER) s.glow *= vShade * vShade; // floodlight does not reach under ledges
  // Square roots keep more steps for dark values.
  outColour = vec4(sqrt(clamp(s.colour, 0.0, 1.0)), s.rough);
  outNormal = vec4(normal * 0.5 + 0.5, 0.0);
  outLight = vec4(sqrt(saturate(s.glow / MAX_GLOW)), s.shine, vShade, s.metal);
}
