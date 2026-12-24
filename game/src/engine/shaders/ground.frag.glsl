in vec3 vWorld;
in vec2 vUv;
uniform sampler2D uColourMap, uShapeMap;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;

void main() {
  vec4 painted = texture(uColourMap, vUv), shape = texture(uShapeMap, vUv);
  float snow = shape.a, height = shape.b * 64.0 - 16.0;
  vec2 at = vWorld.xy / CELL * 5.3;
  vec4 grain = texture(uNoise, at);
  vec2 slope = (shape.xy - 0.5) * 5.0 + (texture(uNoise, at + vec2(0.004, 0.0)).rg - grain.rg) * 3.2 * (0.35 + 0.4 * snow);
  outColour = vec4(painted.rgb * sqrt(0.86 + 0.28 * grain.g), painted.a);
  outNormal = vec4(normalize(vec3(-slope, 1.0)) * 0.5 + 0.5, snow > 0.5 ? IS_SNOW : 0.0);
  outLight = vec4(0.0, 0.04, mix(0.45, 1.0, smoothstep(-6.0, 5.0, height)), 0.0);
}
