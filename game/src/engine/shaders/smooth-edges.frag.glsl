// Fast approximate anti-aliasing: blends along edges, and sharpens a little everywhere else.
in vec2 vUv;
out vec4 result;
uniform sampler2D uSource;
uniform vec2 uPixel;

float brightness(vec3 colour) { return dot(colour, vec3(0.3, 0.59, 0.11)); }

void main() {
  vec3 middle = texture(uSource, vUv).rgb;
  vec3 a = texture(uSource, vUv + vec2(-0.5, -0.5) * uPixel).rgb, b = texture(uSource, vUv + vec2(0.5, -0.5) * uPixel).rgb;
  vec3 c = texture(uSource, vUv + vec2(-0.5, 0.5) * uPixel).rgb, d = texture(uSource, vUv + vec2(0.5, 0.5) * uPixel).rgb;
  float bm = brightness(middle), ba = brightness(a), bb = brightness(b), bc = brightness(c), bd = brightness(d);
  float low = min(bm, min(min(ba, bb), min(bc, bd))), high = max(bm, max(max(ba, bb), max(bc, bd)));
  if (high - low <= max(0.045, high * 0.11)) {
    result = vec4(middle + (middle - (a + b + c + d) * 0.25) * 0.55, 1.0);
    return;
  }
  vec2 along = vec2((bc + bd) - (ba + bb), (ba + bc) - (bb + bd));
  along /= min(abs(along.x), abs(along.y)) + max((ba + bb + bc + bd) * 0.03, 0.008);
  along = clamp(along, -7.0, 7.0) * uPixel;
  vec3 narrow = 0.5 * (texture(uSource, vUv - along * 0.1667).rgb + texture(uSource, vUv + along * 0.1667).rgb);
  vec3 wide = narrow * 0.5 + 0.25 * (texture(uSource, vUv - along * 0.5).rgb + texture(uSource, vUv + along * 0.5).rgb);
  float bw = brightness(wide);
  result = vec4(bw < low || bw > high ? narrow : wide, 1.0);
}
