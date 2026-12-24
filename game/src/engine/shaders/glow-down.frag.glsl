// Shrinks the picture. The first time, it keeps only what is brighter than the threshold.
in vec2 vUv;
out vec4 result;
uniform sampler2D uSource;
uniform vec2 uPixel;
uniform float uThreshold;

void main() {
  vec3 colour = texture(uSource, vUv).rgb * 0.5;
  for (int i = 0; i < 4; i++) {
    vec2 corner = vec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1);
    colour += texture(uSource, vUv + corner * uPixel).rgb * 0.125;
  }
  if (uThreshold > 0.0) {
    colour = min(colour, vec3(14.0));
    float brightest = max(colour.r, max(colour.g, colour.b));
    colour *= max(brightest - uThreshold, 0.0) / (brightest + 0.001);
  }
  result = vec4(colour, 1.0);
}
