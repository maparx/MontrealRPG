in vec2 vCorner;
in vec3 vWorld;
flat in vec2 vFade;
flat in float vSeed;
out vec4 result;
uniform sampler2D uDepth;
uniform mat4 uInverseView;
uniform vec3 uEye, uColour;
uniform int uKind;
uniform float uTime;

vec4 flame() {
  float up = vCorner.y * 0.5 + 0.5, across = vCorner.x;
  float ragged = texture(uNoise, vec2(across * 0.16 + vSeed, up * 0.2 - uTime * 0.42 - vSeed)).r * 0.65 +
    texture(uNoise, vec2(across * 0.4 - vSeed, up * 0.45 - uTime * 0.85 + vSeed)).r * 0.35;
  float width = 0.7 * pow(max(1.0 - up, 0.0), 0.6) * smoothstep(-0.05, 0.18, up) + 0.02;
  float away = abs(across + (ragged - 0.5) * 1.5 * up) / width;
  float heat = saturate(1.25 - away - up * 0.55 + (ragged - 0.5) * 2.1) * smoothstep(0.0, 0.1, up);
  vec3 colour = mix(vec3(0.75, 0.07, 0.006), vec3(2.5, 0.52, 0.06), smoothstep(0.15, 0.6, heat));
  colour = mix(colour, vec3(4.6, 1.9, 0.5), smoothstep(0.72, 1.0, heat));
  return vec4(colour * smoothstep(0.04, 0.42, heat) * 0.8, smoothstep(0.05, 0.5, heat) * 0.72);
}

vec4 smoke() {
  vec4 wide = texture(uNoise, vCorner * 0.13 + vSeed), narrow = texture(uNoise, vCorner * 0.31 - vSeed + uTime * 0.01);
  float edge = smoothstep(1.0, 0.15, length(vCorner) + (wide.r - 0.5) * 1.1);
  float thin = vFade.y * 0.75; // it breaks up as it rises
  float amount = edge * smoothstep(thin, thin + 0.45, narrow.r * 0.6 + wide.r * 0.55) * vFade.x;
  float side = texture(uNoise, (vCorner + vec2(0.12, 0.16)) * 0.13 + vSeed).r - wide.r;
  float light = clamp(0.62 - 2.7 * side + 0.25 * vCorner.y, 0.25, 1.5);
  return vec4(uColour * light, 1.0) * amount;
}

void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  vec4 behind = uInverseView * vec4(vec3(uv, texture(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  float gap = distance(behind.xyz / behind.w, uEye) - distance(vWorld, uEye);
  if (gap <= 0.0) discard;
  if (uKind == FLAME) result = flame() * saturate(gap / 0.12);
  else if (uKind == SMOKE) result = smoke() * saturate(gap / 0.6);
  else result = vec4(vec3(5.5, 1.85, 0.25) * (1.0 - vCorner.x * vCorner.x) * smoothstep(-1.0, 1.0, vCorner.y) * vFade.x, 0.0);
}
