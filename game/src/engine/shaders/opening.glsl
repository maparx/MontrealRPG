// Leaves out what belongs to the other world, and cuts a round opening, with a grainy edge, into everything between the camera and one place.
uniform vec4 uOpening; // the place to keep in sight, then the size of the opening from 0 to 1

bool isCutAway(vec3 point, vec3 eye) {
  if (isOtherWorld(point.xy)) return true;
  if (uOpening.w <= 0.0) return false;
  vec3 line = uOpening.xyz - eye;
  float share = dot(point - eye, line) / dot(line, line);
  if (share > 1.0 - 0.4 / length(line)) return false;
  float away = distance(point, eye + line * share) / max(share, 0.01);
  return away < OPENING_SIZE * uOpening.w * (0.75 + 0.25 * pixelRandom(gl_FragCoord.xy));
}
