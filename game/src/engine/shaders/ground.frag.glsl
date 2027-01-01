in vec3 vWorld;
in vec2 vUv, vLandSlope;
uniform sampler2D uColourMap, uShapeMap, uFootprints;
uniform vec3 uFootprintArea; // corner and size, in metres
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;

// How deep the ground is trodden at a point.
float trodden(vec2 at) {
  vec2 uv = (at - uFootprintArea.xy) / uFootprintArea.z;
  return texture(uFootprints, uv).r * step(abs(uv.x - 0.5), 0.499) * step(abs(uv.y - 0.5), 0.499);
}

void main() {
#ifdef TURNED
  if (isOtherWorld(vWorld.xy)) discard;
#endif
  vec4 painted = texture(uColourMap, vUv), shape = texture(uShapeMap, vUv);
  float snow = shape.a, height = shape.b * 64.0 - 16.0;
  vec2 at = vWorld.xy / CELL * 5.3;
  vec4 grain = texture(uNoise, at);
  vec2 slope = (shape.xy - 0.5) * 5.0 + (texture(uNoise, at + vec2(0.004, 0.0)).rg - grain.rg) * 3.2 * (0.35 + 0.4 * snow);
  // Feet sink into snow and only leave a damp mark on stone.
  float pressed = trodden(vWorld.xy), pixel = uFootprintArea.z / float(textureSize(uFootprints, 0).x);
  float soft = smoothstep(0.05, 0.5, snow);
  vec2 across = vec2(pixel, 0.0);
  vec2 rim = vec2(trodden(vWorld.xy + across) - trodden(vWorld.xy - across),
    trodden(vWorld.xy + across.yx) - trodden(vWorld.xy - across.yx));
  slope -= rim * mix(0.05, 1.8, soft);
  vec3 packed = mix(vec3(0.88), vec3(0.42, 0.47, 0.52), soft);
  vec3 colour = painted.rgb * sqrt((0.86 + 0.28 * grain.g) * mix(vec3(1.0), packed, pressed));
  outColour = vec4(colour, painted.a);
  outNormal = vec4(normalize(vec3(-slope - vLandSlope, 1.0)) * 0.5 + 0.5, snow > 0.5 ? IS_SNOW : 0.0);
  outLight = vec4(0.0, 0.04, mix(0.45, 1.0, smoothstep(-6.0, 5.0, height)) * (1.0 - 0.35 * pressed * soft), 0.0);
}
