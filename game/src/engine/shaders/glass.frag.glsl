// Thin panes, clear in the middle and frosted along the edges.
in vec3 vNormal, vPattern;
in vec3 vAcross; // how far across and up the pane
flat in vec4 vColour;

void main() {
  if (isOtherWorld(vWorld.xy)) discard;
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  pointBehind(uv);
  vec3 toEye = normalize(uEye - vWorld), normal = normalize(vNormal);
  if (dot(normal, toEye) < 0.0) normal = -normal;
  vec4 large = texture(uNoise, vPattern.xz * 0.011 + vPattern.y), small = texture(uNoise, vPattern.xz * 0.06);
  normal = normalize(normal + vec3(large.rg - 0.5, 0.0) * 0.04); // old glass is never quite flat
  float edge = 1.0 - smoothstep(0.0, 0.3, min(min(vAcross.x, 1.0 - vAcross.x), min(vAcross.y, 1.0 - vAcross.y)));
  float sunlit = sunShadow(vWorld, normal);
  float frost = smoothstep(0.5, 0.95, large.r * 0.8 + small.r * 0.35 + edge * 0.45) * 0.75;
  vec3 day = mix(uGroundColour, uSkyColour, normal.z * 0.5 + 0.5) + uSunColour * abs(dot(normal, uSunDirection)) * sunlit * 0.6;
  float hides = 0.06 + 0.94 * frost, reflects = mirrored(normal, toEye) * (1.0 - frost);
  vec3 light = mix(vColour.rgb, vec3(0.34, 0.37, 0.39), frost) * day * hides;
  result = throughHaze(vec4(light + mirror(uv, normal, toEye, mix(0.05, 0.6, frost), reflects, sunlit), mix(hides, 1.0, reflects)));
}
