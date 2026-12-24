// Enlarges and softens the smaller picture, then adds the sharper one of this size.
in vec2 vUv;
out vec4 result;
uniform sampler2D uSource, uSharper;
uniform vec2 uPixel;

void main() {
  vec3 colour = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float angle = float(i) * 0.7854;
    colour += texture(uSource, vUv + vec2(cos(angle), sin(angle)) * uPixel * 1.5).rgb;
  }
  colour = (colour * 0.09 + texture(uSource, vUv).rgb * 0.28) * 0.95;
  result = vec4(colour + texture(uSharper, vUv).rgb * 0.75, 1.0);
}
