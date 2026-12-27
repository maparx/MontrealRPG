// What water and glass share. They are drawn over the lit picture, so they sort themselves behind solid things.
in vec3 vWorld;
out vec4 result; // light that it adds, then how much it hides of what is behind it

// The solid point behind this pixel. Nothing is drawn where a solid thing is in front.
vec3 pointBehind(vec2 uv) {
  float depth = texture(uDepth, uv).r;
  if (depth < gl_FragCoord.z) discard;
  return worldAt(uv, depth);
}

// The sky, the sun and the lamps in a smooth surface.
vec3 mirror(vec2 uv, vec3 normal, vec3 toEye, float rough, float reflects, float sunlit) {
  vec3 light = skyAlong(reflect(-toEye, normal), rough) * reflects;
  light += highlight(normal, toEye, uSunDirection, max(rough, 0.16), vec3(0.03)) * uSunColour * sunlit * 0.8;
  for (int i = 0; i < LAMPS_PER_CELL; i++) {
    int lamp = lampAt(uv, i);
    if (lamp < 0) break;
    vec4 place = texelFetch(uLamps, ivec2(lamp, L_PLACE), 0);
    vec3 toLamp = place.xyz - vWorld;
    float squared = dot(toLamp, toLamp), share = squared / (place.w * place.w);
    if (share > 1.0) continue;
    light += highlight(normal, toEye, toLamp / sqrt(squared), max(rough, 0.14), vec3(0.03)) *
      texelFetch(uLamps, ivec2(lamp, L_COLOUR), 0).rgb * (1.0 - share * share) * (1.0 - share * share) / (squared + 1.406);
  }
  return light;
}

float mirrored(vec3 normal, vec3 toEye) { return 0.03 + 0.97 * pow(1.0 - max(dot(normal, toEye), 0.0), 5.0); }

vec4 throughHaze(vec4 light) {
  // Haze lies over whatever is behind as well, so only the part that belongs to this surface fades.
  float haze = hazeAt(vWorld);
  return vec4(mix(light.rgb, uFogColour * light.a, haze), light.a);
}
