// A tiling picture of random patterns: r holds clouds, g fine grain, b cracks and a pebbles.
uniform sampler2D uNoise;

float saturate(float x) { return clamp(x, 0.0, 1.0); }

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

// A different, evenly spread angle for each pixel.
float pixelRandom(vec2 pixel) { return fract(52.98 * fract(dot(pixel, vec2(0.06711, 0.00584)))); }
