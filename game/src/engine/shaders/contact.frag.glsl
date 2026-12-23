// Darkens corners and places where things touch, by looking at the depth around each pixel.
in vec2 vUv;
out vec4 result;
uniform sampler2D uDepth, uNormals;
uniform mat4 uInverseView;
uniform vec2 uScale;
uniform vec3 uEye;

vec3 worldAt(vec2 uv) {
  vec4 p = uInverseView * vec4(vec3(uv, texture(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

void main() {
  if (texture(uDepth, vUv).r >= 1.0) {
    result = vec4(1.0);
    return;
  }
  vec3 point = worldAt(vUv), normal = normalize(texture(uNormals, vUv).xyz * 2.0 - 1.0);
  float reach = 1.66 / distance(point, uEye), covered = 0.0;
  ivec2 pixel = ivec2(gl_FragCoord.xy) & 3;
  float start = (float(pixel.x * 4 + pixel.y) + 0.5) / 16.0 * 6.2832;
  for (int i = 0; i < 12; i++) {
    float r = (float(i) + 0.6) / 12.0, angle = start + float(i) * 2.39996;
    vec3 away = worldAt(vUv + vec2(cos(angle), sin(angle)) * r * r * reach * uScale) - point;
    float size = length(away) + 1e-4;
    covered += max(0.0, dot(away / size, normal) - 0.12) * smoothstep(1.375, 0.19, size);
  }
  result = vec4(clamp(1.0 - covered / 12.0 * 2.3, 0.0, 1.0));
}
