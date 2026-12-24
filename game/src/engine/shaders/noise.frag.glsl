in vec2 vUv;
out vec4 result;

uint scramble(uint x) {
  uint state = x * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

// `period` makes the pattern repeat without a seam.
float value(ivec2 p, int period, int seed) {
  p = ((p % period) + period) % period;
  return float(scramble(uint(p.x) + scramble(uint(p.y) + scramble(uint(seed)))) >> 8u) / 16777215.0;
}

float smoothNoise(vec2 p, int period, int seed) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(value(i, period, seed), value(i + ivec2(1, 0), period, seed), f.x),
    mix(value(i + ivec2(0, 1), period, seed), value(i + ivec2(1, 1), period, seed), f.x), f.y);
}

float layers(vec2 uv, int frequency, int count, int seed) {
  float strength = 0.5, sum = 0.0, total = 0.0;
  for (int i = 0; i < count; i++) {
    sum += strength * smoothNoise(uv * float(frequency), frequency, seed + i * 7);
    total += strength;
    strength *= 0.52;
    frequency *= 2;
  }
  return sum / total;
}

// Distance to the nearest of many scattered points.
float cells(vec2 p, int period, int seed) {
  ivec2 i = ivec2(floor(p));
  float nearest = 9.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    ivec2 cell = i + ivec2(x, y);
    vec2 away = vec2(cell) + vec2(value(cell, period, seed), value(cell, period, seed + 3)) - p;
    nearest = min(nearest, dot(away, away));
  }
  return sqrt(nearest);
}

void main() {
  float clouds = clamp((layers(vUv, 8, 6, 1) - 0.5) * 1.45 + 0.5, 0.0, 1.0);
  float grain = layers(vUv, 48, 3, 40);
  float bend = layers(vUv, 5, 3, 90);
  float cracks = 1.0 - abs(2.0 * layers(vUv + 0.06 * vec2(bend, -bend), 6, 4, 70) - 1.0);
  float pebbles = 1.0 - min(1.0, cells(vUv * 22.0, 22, 120) * 1.05);
  result = vec4(clouds, grain, cracks * cracks, pebbles);
}
