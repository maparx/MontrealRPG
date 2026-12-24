in vec2 vCorner;
in vec3 vWorld;
flat in vec3 vColour;
out vec4 result;
uniform sampler2D uDepth;
uniform mat4 uInverseView;
uniform vec3 uEye;

void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  vec4 behind = uInverseView * vec4(vec3(uv, texture(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  float gap = distance(behind.xyz / behind.w, uEye) - distance(vWorld, uEye);
  float soft = clamp(gap / 0.275 + 0.35, 0.0, 1.0); // no hard line where it meets a wall
  float light = max(0.0, 1.0 - length(vCorner));
  light *= light * (0.35 + 0.65 * light * light);
  result = vec4(vColour * light * soft, 0.0);
}
