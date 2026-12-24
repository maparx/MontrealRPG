in vec2 vUv;
out vec4 result;
uniform sampler2D uSource, uDepth;
uniform vec2 uPixel;

void main() {
  float sum = 0.0, total = 0.0, depth = texture(uDepth, vUv).r;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 uv = vUv + (vec2(x, y) + 0.5) * uPixel;
    float weight = exp(-abs(texture(uDepth, uv).r - depth) * 3000.0) + 0.002; // stay on the same surface
    sum += texture(uSource, uv).r * weight;
    total += weight;
  }
  result = vec4(sum / total);
}
