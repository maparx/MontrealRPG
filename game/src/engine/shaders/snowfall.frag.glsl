in vec2 vCorner;
in float vStrength;
in float vSeed;
in vec3 vWorld;
out vec4 result;
uniform sampler2D uDepth;
uniform mat4 uInverseView;
uniform float uAsh;
uniform vec3 uEye, uColour;

void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  vec4 behind = uInverseView * vec4(vec3(uv, texture(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  if (distance(behind.xyz / behind.w, uEye) < distance(vWorld, uEye)) discard;
  float around = atan(vCorner.y, vCorner.x), reach = length(vCorner);
  // The edge of a scrap of ash is torn, and it covers what is behind it.
  float torn = 0.72 + 0.1 * sin(around * 2.0 + vSeed) + 0.09 * sin(around * 5.0 + vSeed * 2.3) + 0.07 * sin(around * 9.0 + vSeed * 4.1);
  float strength = mix(smoothstep(1.0, 0.2, reach), smoothstep(torn, torn - 0.3, reach), uAsh) * vStrength;
  float shade = mix(1.0, 0.45 + 0.75 * fract(vSeed * 0.37), uAsh);
  result = vec4(uColour * shade * strength, strength * mix(0.7, 1.0, uAsh));
}
