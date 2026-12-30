// Paints a tiling picture of fallen leaves: r tells leaves apart, g is how bright, b how high, and a where a leaf lies.
in vec2 vUv;
out vec4 result;
const int LAYERS = 5;
const float ACROSS = 13.0; // leaves along each side, in each layer

vec4 leaf(vec2 at, float each, vec3 other) {
  float turn = other.x * 6.283, c = cos(turn), s = sin(turn), size = 0.5 + 0.3 * other.y;
  vec2 p = vec2(at.x * c - at.y * s, (at.x * s + at.y * c) * (1.0 + 0.5 * other.z)) / size;
  float r = length(p), angle = atan(p.y, p.x), lobes = abs(sin(angle * 2.5));
  // Five points like a maple leaf, or a plain oval.
  float edge = each < 0.55 ? 0.92 - 0.5 * pow(1.0 - abs(cos(angle * 2.5)), 1.4) : 0.8 - 0.36 * abs(sin(angle));
  if (r > edge) return vec4(0.0);
  float vein = each < 0.55 ? smoothstep(0.1, 0.0, lobes * r) : smoothstep(0.05, 0.0, abs(p.y));
  float curl = r / edge;
  float bright = 0.5 + 0.28 * p.x * (other.y - 0.3) + 0.24 * vein + 0.2 * curl * curl - 0.3 * smoothstep(0.88, 1.0, curl);
  return vec4(each, clamp(bright, 0.0, 1.0), 0.35 + 0.4 * curl * other.z + 0.12 * vein, 1.0);
}

void main() {
  result = vec4(0.5, 0.0, 0.0, 0.0);
  for (int layer = 0; layer < LAYERS; layer++) {
    vec2 p = vUv * ACROSS + float(layer) * vec2(0.37, 0.61), whole = floor(p);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
      vec2 cell = whole + vec2(x, y), id = mod(cell, ACROSS) + float(layer) * 31.0;
      vec4 found = leaf(p - cell - hash2(id + 7.0), hash(id), vec3(hash2(id + 3.0), hash(id + 19.0)));
      if (found.a < 0.5) continue;
      // A leaf throws a little shade on the ones below.
      result = vec4(found.rg, found.b * 0.5 + float(layer) * 0.1, 1.0);
    }
  }
}
