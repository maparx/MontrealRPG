in vec2 vCorner;
in float vStrength;
in vec3 vWorld;
out vec4 result;
uniform sampler2D uDepth;
uniform mat4 uInverseView;
uniform vec3 uEye, uColour;

void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  vec4 behind = uInverseView * vec4(vec3(uv, texture(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  if (distance(behind.xyz / behind.w, uEye) < distance(vWorld, uEye)) discard;
  float strength = smoothstep(1.0, 0.2, length(vCorner)) * vStrength;
  result = vec4(uColour * strength, strength * 0.7);
}
