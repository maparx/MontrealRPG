// Paints one square of ground: colour and roughness, then slope, height and snow. It runs once per square, not every
// frame. Distances are in ground squares, and heights in model units.
in vec2 vUv;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outShape;
uniform sampler2D uMap; // r is the surface number, g is 1 where something stands
uniform vec4 uArea; // corner and size
uniform vec2 uMapSize;
uniform float uSnow; // how much snow lies on open ground
uniform int uOutside; // the surface beyond the edge of the map
uniform vec4 uSurface[MAX_SURFACES]; // pattern, snow hold, extra snow, wetness
uniform vec4 uTint[MAX_SURFACES]; // colour, then flags
uniform vec4 uLeaves[MAX_SURFACES]; // colour of fallen leaves, then how many
uniform sampler2D uLitter;

const float SQUARE = UNITS_PER_METRE * CELL;

struct Ground {
  vec3 colour;
  float rough;
  float height;
  float snow;
};

vec4 squareAt(vec2 p) {
  ivec2 i = ivec2(floor(p));
  if (i.x < 0 || i.y < 0 || i.x >= int(uMapSize.x) || i.y >= int(uMapSize.y)) return vec4(uOutside, 1.0, 0.0, 0.0);
  return floor(texelFetch(uMap, i, 0) * 255.0 + 0.5);
}

int patternOf(int surface) { return int(uSurface[surface].x); }
bool hasFlag(int surface, int flag) { return (int(uTint[surface].w) & flag) != 0; }
float clouds(vec2 p) { return texture(uNoise, p).r; }

// Irregular stones: distance to the nearest joint, which stone this is, and where its middle lies.
void stones(vec2 p, float irregular, out float edge, out vec2 stone, out vec2 middle) {
  vec2 whole = floor(p), part = fract(p), best;
  float nearest = 8.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 cell = vec2(x, y), away = cell + 0.5 + (hash2(whole + cell) - 0.5) * irregular - part;
    float d = dot(away, away);
    if (d < nearest) { nearest = d; middle = away; best = cell; }
  }
  stone = whole + best;
  edge = 8.0;
  for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) {
    vec2 cell = best + vec2(x, y), away = cell + 0.5 + (hash2(whole + cell) - 0.5) * irregular - part;
    if (dot(middle - away, middle - away) > 1e-5) edge = min(edge, dot(0.5 * (middle + away), normalize(away - middle)));
  }
}

Ground cobble(vec2 p, vec4 n1, vec4 n2, vec4 n3, float wet) {
  vec2 q = p + 0.05 * (n1.rg - 0.5);
  float rowHeight = 0.215, row = floor(q.y / rowHeight), width = 0.27 + 0.07 * hash(vec2(row, 9.0));
  float along = q.x + hash(vec2(row, 3.0)) * 0.6, column = floor(along / width);
  vec2 stone = vec2(column, row), each = hash2(stone + 3.0);
  vec2 inside = vec2(along - column * width, q.y - row * rowHeight) * SQUARE, size = vec2(width, rowHeight) * SQUARE;
  vec2 d = min(inside, size - inside) - each * 0.7;
  float edge = min(min(d.x, d.y), (d.x + d.y) * 0.55) + (n3.r - 0.5) * 1.5;
  float dome = 1.0 - pow(1.0 - clamp(edge / 3.3, 0.0, 1.0), 2.0);
  Ground g;
  g.height = dome * 4.4 + (each.x - 0.5) * 2.4 + n2.r * 1.6 + n3.g * 0.6 - smoothstep(0.93, 1.0, hash(stone + 17.0)) * 4.0;
  vec3 top = (0.045 + 0.055 * each.y + 0.06 * n2.r) * mix(vec3(1.02, 1.0, 0.95), vec3(0.9, 1.0, 1.08), each.x);
  vec3 joint = mix(vec3(0.028, 0.023, 0.017), vec3(0.035, 0.038, 0.016), n1.r) * (0.6 + 0.8 * n3.g);
  g.colour = mix(joint, top, smoothstep(0.02, 0.45, dome)) * mix(1.0, 0.62, wet);
  g.rough = mix(mix(0.85, mix(0.62, 0.3, n1.r), smoothstep(0.1, 0.6, dome)), 0.24, wet * 0.75);
  return g;
}

Ground flagstone(vec2 p, vec4 n1, vec4 n2, vec4 n3, float wet) {
  float edge;
  vec2 stone, middle;
  stones(p * vec2(1.15, 1.7) + 0.35 * (n1.rg - 0.5), 0.95, edge, stone, middle);
  edge = edge * 32.0 + (n3.r - 0.5) * 3.2 + (n2.r - 0.5) * 4.0 + 0.6;
  vec2 each = hash2(stone);
  float dome = 1.0 - pow(1.0 - clamp(edge / 3.6, 0.0, 1.0), 2.2);
  float crack = smoothstep(0.9, 0.99, n2.b) * step(0.6, each.y);
  Ground g;
  g.height = dome * 5.0 + (each.x - 0.5) * 3.4 + n2.r * 2.4 + n3.g * 0.8 + dot(middle, each - 0.5) * 3.0 - crack * 2.4;
  vec3 top = (0.055 + 0.05 * each.y + 0.12 * n2.r * n1.r) * mix(vec3(1.05, 1.0, 0.9), vec3(0.92, 1.0, 1.04), each.x);
  top = mix(top, vec3(0.05, 0.058, 0.026), smoothstep(0.55, 0.8, n1.r) * 0.45);
  vec3 joint = mix(vec3(0.03, 0.025, 0.018), vec3(0.042, 0.048, 0.018), smoothstep(0.4, 0.65, n1.r));
  g.colour = mix(joint * (0.6 + 0.8 * n3.g), top * (1.0 - crack * 0.6), smoothstep(0.0, 0.4, dome)) * mix(1.0, 0.6, wet);
  g.rough = mix(mix(0.9, mix(0.66, 0.32, n1.r), smoothstep(0.1, 0.6, dome)), 0.2, wet * 0.8);
  return g;
}

Ground planks(vec2 p, vec4 n1, vec4 n3, float wet) {
  float width = 0.25, column = floor(p.x / width), inside = (p.x - column * width) * SQUARE;
  float each = hash(vec2(column, floor(p.y / 3.2 + hash(vec2(column, 2.0)))));
  vec4 grain = texture(uNoise, vec2(p.x * 2.2, p.y * 0.22) + each);
  float edge = min(inside, width * SQUARE - inside) + (n3.r - 0.5) * 0.8;
  Ground g;
  g.height = smoothstep(0.0, 1.3, edge) * 3.0 + (each - 0.5) * 2.6 + grain.r * 2.0 - smoothstep(0.75, 0.95, grain.b) * 1.4;
  float bright = (0.03 + 0.03 * each + 0.05 * grain.r) * mix(0.2, 1.0, smoothstep(0.1, 0.9, edge));
  g.colour = mix(bright * vec3(1.22, 1.0, 0.76), vec3(bright * 0.9), 0.35) * mix(1.0, 0.65, wet);
  g.rough = mix(0.75, 0.35, n1.r);
  return g;
}

// Rafts of ice with dark water between them.
Ground brokenIce(vec2 p, vec4 n1, vec4 n2, vec4 n3) {
  float edge;
  vec2 raft, middle;
  stones(p * 0.36 + 0.09 * (n1.rg - 0.5), 0.95, edge, raft, middle);
  edge = edge * 2.78 * SQUARE + (n1.r - 0.5) * 8.0 + (n2.r - 0.5) * 4.0;
  float each = hash(raft + 3.0), gap = 5.0 + each * 9.0;
  if (edge < gap) return Ground(vec3(0.006, 0.011, 0.012), 0.06, -9.0 + n2.r, 0.0);
  Ground g;
  g.height = -6.0 + smoothstep(gap, gap + 3.0, edge) * 9.0 + n1.r * 5.0 + n2.r * 3.0 +
    (1.0 - smoothstep(gap + 1.0, gap + 8.0, edge)) * 5.0;
  float frost = smoothstep(0.32, 0.62, n1.r + each * 0.2 + 0.3 * (n3.r - 0.5));
  g.colour = mix(vec3(0.17, 0.215, 0.23), vec3(0.42, 0.455, 0.48), frost);
  g.rough = mix(0.35, 0.8, n1.r);
  g.snow = 0.5;
  return g;
}

Ground clearIce(vec4 n1, vec4 n2) {
  float crack = max(smoothstep(0.86, 0.99, n1.b), smoothstep(0.9, 1.0, n2.b) * 0.6);
  vec3 colour = mix(vec3(0.02, 0.034, 0.04) * (0.5 + 1.2 * n1.r), vec3(0.25, 0.31, 0.34), crack * 0.55);
  return Ground(colour, mix(0.07, 0.3, n2.r * 0.6 + crack * 0.5), n2.r * 1.1 - crack * 1.4, 0.0);
}

Ground bareRock(vec2 p, vec4 n1, vec4 n2, vec4 n3) {
  float edge;
  vec2 slab, middle;
  stones(p * 1.15 + 0.35 * (n1.rg - 0.5), 1.0, edge, slab, middle);
  vec2 each = hash2(slab);
  Ground g;
  g.height = n1.r * 13.0 + n2.r * 6.0 + n3.r * 2.0 + dot(middle, each - 0.5) * 16.0 - (1.0 - smoothstep(0.0, 0.07, edge)) * 4.0;
  g.colour = (0.045 + 0.05 * n2.r + 0.03 * each.x) * vec3(1.0, 1.0, 1.02);
  g.colour = mix(g.colour, vec3(0.045, 0.05, 0.026), smoothstep(0.55, 0.75, n1.r) * 0.5);
  g.rough = mix(0.75, 0.42, n1.r);
  return g;
}

Ground gravel(vec2 p) {
  vec4 large = texture(uNoise, p * 0.55), small = texture(uNoise, p * 1.3 + 0.5);
  float wet = smoothstep(0.52, 0.62, clouds(p * 0.09 + 0.1));
  Ground g;
  g.height = large.a * 7.0 + small.a * 4.0;
  g.colour = (0.022 + 0.05 * small.r * large.a) * vec3(1.08, 1.0, 0.92) * (1.0 - 0.4 * wet);
  g.rough = mix(0.85, 0.18, wet * step(g.height, 5.0));
  if (wet > 0.5) g.height = max(g.height, 4.2);
  return g;
}

// Short grass at the end of autumn, combed by wind and rain. Bare soil shows in between.
Ground turf(vec2 p, vec4 n1, vec4 n2, vec4 n3) {
  float lie = clouds(p * 0.07) * 5.0, c = cos(lie), s = sin(lie);
  vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  float blades = texture(uNoise, q * vec2(3.4, 0.62)).g, tufts = texture(uNoise, q.yx * vec2(0.7, 2.9) + 0.4).g;
  float bare = smoothstep(0.62, 0.78, n1.r + 0.2 * (n3.r - 0.5)), stem = max(blades, tufts);
  Ground g;
  g.height = mix(n2.r * 5.0 + stem * 5.0, n1.g * 2.0 + n3.r, bare);
  vec3 grass = mix(vec3(0.029, 0.032, 0.015), vec3(0.11, 0.095, 0.05), smoothstep(0.35, 0.8, stem * 0.75 + n2.r * 0.35));
  grass = mix(grass, grass * vec3(0.8, 0.98, 0.7), smoothstep(0.4, 0.62, clouds(p * 0.05 + 0.6)));
  g.colour = mix(grass, vec3(0.03, 0.024, 0.018) * (0.6 + 0.8 * n3.g), bare);
  g.rough = 0.9;
  return g;
}

Ground bareSurface(int surface, vec2 p) {
  vec4 n1 = texture(uNoise, p * 0.29), n2 = texture(uNoise, p * 1.07 + 0.3), n3 = texture(uNoise, p * 3.1 + 0.6);
  float wet = smoothstep(0.4, 0.62, clouds(p * 0.055 + 0.2) + 0.25 * (n1.r - 0.5)) * uSurface[surface].w;
  int pattern = patternOf(surface);
  Ground g;
  if (pattern == G_COBBLE) g = cobble(p, n1, n2, n3, wet);
  else if (pattern == G_FLAGSTONE) g = flagstone(p, n1, n2, n3, wet);
  else if (pattern == G_PLANKS) g = planks(p, n1, n3, wet);
  else if (pattern == G_BROKEN_ICE) g = brokenIce(p, n1, n2, n3);
  else if (pattern == G_CLEAR_ICE) g = clearIce(n1, n2);
  else if (pattern == G_ROCK) g = bareRock(p, n1, n2, n3);
  else if (pattern == G_GRAVEL) g = gravel(p);
  else if (pattern == G_SUNKEN) g = Ground(vec3(0.02), 0.95, -15.0, 0.0); // hidden under stairs
  else if (pattern == G_TURF) g = turf(p, n1, n2, n3);
  else g = Ground(vec3(0.04, 0.035, 0.028), 0.95, n1.r * 4.0 + n2.r * 2.0, 1.0); // soil
  g.colour *= uTint[surface].rgb;
  return g;
}

// Distance to the nearest thing that stands on the ground, up to one square.
float distanceToWall(vec2 p) {
  float nearest = 1.0;
  vec2 here = floor(p);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 square = here + vec2(x, y);
    if (squareAt(square + 0.5).g > 0.5) nearest = min(nearest, length(max(max(square - p, p - square - 1.0), 0.0)));
  }
  return nearest;
}

// A strip of paving along the buildings, with a kerb and a gutter.
void addPavement(inout Ground g, vec2 p, float wall) {
  vec4 n1 = texture(uNoise, p * 1.07 + 0.3), n3 = texture(uNoise, p * 3.1 + 0.6);
  float at = wall + (n3.r - 0.5) * 0.012;
  if (wall >= 0.97) return;
  if (at > 0.92) {
    g.height = -1.0 + n1.r;
    g.colour = vec3(0.022, 0.021, 0.02) * (0.6 + n3.r);
    g.rough = 0.12;
  } else if (at > 0.8) {
    float along = (p.x + p.y) * 0.62, joint = smoothstep(0.0, 0.02, min(fract(along), 1.0 - fract(along)));
    g.height = 6.6 + n1.r * 1.1 + n3.g * 0.4 - (1.0 - joint) * 2.4 - smoothstep(0.89, 0.92, at) * 2.0;
    g.colour = (0.075 + 0.03 * hash(vec2(floor(along), 3.0))) * vec3(1.02, 1.0, 0.97) * (0.75 + 0.5 * n1.r) *
      mix(0.35, 1.0, joint);
    g.rough = mix(0.62, 0.35, n1.r);
  } else {
    vec2 slab = p * 1.35 + vec2(0.0, 0.5 * mod(floor(p.x * 1.35), 2.0)), inside = fract(slab);
    float each = hash(floor(slab) + 9.0);
    float edge = min(min(inside.x, 1.0 - inside.x), min(inside.y, 1.0 - inside.y)) + (n3.r - 0.5) * 0.02;
    float crack = smoothstep(0.93, 0.99, texture(uNoise, p * 0.8 + each).b);
    g.height = 5.6 + (each - 0.5) * 1.7 + n1.r * 1.4 + n3.g * 0.4 - (1.0 - smoothstep(0.0, 0.035, edge)) * 2.6 - crack * 1.6;
    g.colour = (0.05 + 0.035 * each + 0.035 * n1.r) * vec3(1.02, 1.0, 0.96) * mix(0.35, 1.0, smoothstep(0.0, 0.04, edge));
    g.rough = mix(0.66, 0.32, n1.r);
  }
}

// Drifts, lumps, and thin places where the ground shows through.
void addSnow(inout Ground g, vec2 p, float wall, float extra) {
  float broad = clouds(p * 0.026 + 0.4) * 0.6 + clouds(p * 0.11) * 0.4;
  float cover = (broad - 0.5) * 2.1 + uSnow + (1.0 - wall) * 0.27 + extra - 0.42;
  vec4 large = texture(uNoise, p * 0.36 + 0.21), small = texture(uNoise, p * 0.9 + 0.1);
  float height = cover * 17.0 + (large.r - 0.5) * 11.0 * saturate(cover * 1.6 + 0.35) + (small.r - 0.5) * 2.0 +
    (small.a - 0.4) * 2.0 * saturate(cover * 1.5) * smoothstep(0.4, 0.65, clouds(p * 0.13 + 0.9));
  float covered = smoothstep(-3.2, 3.4, height - g.height);
  vec3 colour = mix(vec3(0.27, 0.285, 0.29), vec3(0.385, 0.39, 0.385), large.r) * (0.9 + 0.16 * small.r);
  float trodden = smoothstep(0.45, 0.7, clouds(p * 0.19 + 0.7)) * 0.62 * (1.0 - saturate(cover * 1.3));
  colour = mix(colour, vec3(0.15, 0.135, 0.115), trodden);
  g.colour = mix(g.colour, colour, covered);
  g.rough = mix(g.rough, 0.82, covered);
  g.height = mix(g.height, max(g.height, height + texture(uNoise, p * 1.7).g * 0.5), covered);
  g.snow = max(g.snow, covered);
  float slush = smoothstep(3.0, 0.0, abs(height - g.height + 1.5)) * (1.0 - covered);
  g.colour *= 1.0 - 0.35 * slush;
  g.rough = mix(g.rough, 0.16, slush * 0.8);
}

// Leaves gather in drifts and along walls. The thicker the drift, the more of them show.
void addLeaves(inout Ground g, vec2 p, float wall, vec4 leaves) {
  if (leaves.a <= 0.0) return;
  float drift = leaves.a + ((clouds(p * 0.05 + 0.25) - 0.5) * 1.5 + (clouds(p * 0.21 + 0.7) - 0.5) * 0.9) * min(1.0, 0.25 + 2.0 * leaves.a) + (1.0 - wall) * 0.4;
  vec4 low = texture(uLitter, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 0.47 + 0.3), high = texture(uLitter, p * 0.53);
  float below = low.a * smoothstep(0.0, 0.08, drift - fract(low.r * 5.3)), above = high.a * smoothstep(0.0, 0.08, drift * 0.8 - fract(high.r * 3.7));
  vec4 leaf = mix(low, high, above);
  float cover = max(below, above), kind = fract(leaf.r * 11.0);
  vec3 tone = mix(leaves.rgb * vec3(0.4, 0.38, 0.42), leaves.rgb * vec3(1.35, 1.2, 0.8), kind);
  tone = mix(tone, leaves.rgb * vec3(1.25, 0.6, 0.45), step(0.88, kind));
  g.colour = mix(g.colour * (1.0 - 0.45 * saturate(drift)), tone * (0.3 + 1.5 * leaf.g), cover);
  g.height += cover * (0.5 + leaf.b * 2.6 + above * 0.5);
  g.rough = mix(g.rough, 0.6, cover);
}

Ground groundAt(vec2 p) {
  vec4 here = squareAt(p);
  bool blocked = here.g > 0.5;
  int surface = int(here.r);
  // Look a little to one side, so the line between two surfaces wanders.
  vec2 wander = (vec2(clouds(p * 0.24), clouds(p * 0.24 + 0.5)) - 0.5) * 1.5 +
    (vec2(clouds(p * 1.1), clouds(p * 1.1 + 0.5)) - 0.5) * 0.4;
  vec4 beside = squareAt(p + wander);
  int other = int(beside.r);
  if (beside.g == here.g && !hasFlag(surface, F_HARD_EDGE) && !hasFlag(other, F_HARD_EDGE)) surface = other;

  Ground g = bareSurface(surface, p);
  float wall = distanceToWall(p);
  if (hasFlag(surface, F_PAVEMENT) && !blocked) addPavement(g, p, wall);
  addLeaves(g, p, wall, uLeaves[surface]);
  bool soil = patternOf(surface) == G_SOIL || patternOf(surface) == G_TURF;
  bool snowy = uSnow > 0.0;
  if (snowy && uSurface[surface].y > 0.0) {
    addSnow(g, p, wall, uSurface[surface].z + (blocked && soil ? 0.4 : 0.0));
  }
  if (!blocked) g.height += (1.0 - wall) * (1.0 - wall) * (snowy ? 5.0 : 1.0);
  else if (soil) g.height += clouds(p * 0.09) * 22.0;
  g.colour *= mix(0.62, 1.0, smoothstep(0.0, 0.5, wall));
  return g;
}

void main() {
  vec2 p = uArea.xy + vUv * uArea.zw;
  float step = uArea.z / 900.0;
  Ground g = groundAt(p);
  vec2 slope = vec2(groundAt(p + vec2(step, 0.0)).height, groundAt(p + vec2(0.0, step)).height) - g.height;
  slope = clamp(slope / (step * SQUARE) * mix(0.85, 0.36, g.snow), -2.5, 2.5);
  outColour = vec4(sqrt(g.colour), g.rough);
  outShape = vec4(slope / 5.0 + 0.5, saturate((g.height + 16.0) / 64.0), g.snow);
}
