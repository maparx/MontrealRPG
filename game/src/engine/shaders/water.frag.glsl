// Clear in shallow places and dark in deep ones, with ripples and a rim of ice along the shore.
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDepth, 0));
  vec3 bed = pointBehind(uv), toEye = normalize(uEye - vWorld);
  float deep = vWorld.z - bed.z, through = distance(bed, vWorld);
  vec2 at = vWorld.xy;
  vec2 ripple = texture(uNoise, at * 0.21 + uTime * vec2(0.013, 0.008)).rg + texture(uNoise, at * 0.37 - uTime * vec2(0.011, 0.017)).gr;
  vec2 fine = texture(uNoise, at * 0.9 + uTime * vec2(-0.03, 0.024)).rg;
  vec3 normal = normalize(vec3((ripple - 1.0) * 0.26 + (fine - 0.5) * 0.05, 1.0));
  float sunlit = sunShadow(vWorld, vec3(0.0, 0.0, 1.0));
  vec3 day = uSkyColour + uSunColour * uSunDirection.z * sunlit;

  float hides = 1.0 - exp(-through * 1.8);
  vec4 water = vec4(vec3(0.012, 0.026, 0.027) * day * hides, hides);
  float reflects = mirrored(normal, toEye);
  water = vec4(water.rgb * (1.0 - reflects) + mirror(uv, normal, toEye, 0.08, reflects, sunlit), mix(water.a, 1.0, reflects));

  vec4 large = texture(uNoise, at * 0.31), small = texture(uNoise, at * 1.3);
  float reach = 0.1 + 0.22 * large.r, ice = smoothstep(reach, reach - 0.05, deep + (small.r - 0.5) * 0.08);
  float crack = smoothstep(0.8, 0.95, large.b);
  vec3 white = mix(vec3(0.16, 0.2, 0.21), vec3(0.34, 0.37, 0.38), small.r * (1.0 - deep / reach)) * (1.0 - 0.4 * crack);
  result = throughHaze(mix(water, vec4(white * day, 1.0), ice * 0.8));
}
