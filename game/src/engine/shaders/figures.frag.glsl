const float LIFT = 0.085; // a touch of light that keeps figures readable in the shade, as a film would light its hero
const float OWN_GLOW = 2.0; // how strongly the brightest glow of a picture shines
const vec3 TRACE = vec3(0.4, 0.5, 0.62); // what a dash leaves behind
in vec3 vWorld, vNormal;
in vec2 vPictureAt;
flat in float vFlash;
uniform sampler2D uPicture, uBumps, uSurface, uGlow;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;

// Turns a bump picture along the surface. It follows how the picture lies on the screen, so cloth needs nothing extra.
vec3 bumpy(vec3 normal, vec3 bump) {
  vec3 px = dFdx(vWorld), py = dFdy(vWorld);
  vec2 ux = dFdx(vPictureAt), uy = dFdy(vPictureAt);
  float area = ux.x * uy.y - uy.x * ux.y;
  vec3 across = (px * uy.y - py * ux.y) * sign(area), up = (px * uy.x - py * ux.x) * sign(area);
  across -= normal * dot(normal, across);
  float size = length(across);
  if (size < 1e-12) return normal;
  across /= size;
  up -= normal * dot(normal, up) + across * dot(across, up);
  return normalize(across * bump.x + normalize(up + 1e-12) * bump.y + normal * bump.z);
}

void main() {
  if (vFlash < 0.0) {
    vec3 flake = floor(vWorld * 30.0);
    if (hash(flake.xy + flake.z * 7.3) > -vFlash * 0.62) discard;
    outColour = vec4(sqrt(TRACE), 1.0);
    outNormal = vec4(normalize(vNormal) * 0.5 + 0.5, 0.0);
    outLight = vec4(0.17 * sqrt(-vFlash), 0.0, 1.0, 0.0);
    return;
  }
  vec3 colour = texture(uPicture, vPictureAt).rgb;
  // Both sides of a cape show.
  vec3 normal = bumpy(normalize(vNormal), texture(uBumps, vPictureAt).xyz * 2.0 - 1.0) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 surface = texture(uSurface, vPictureAt).rgb, glow = texture(uGlow, vPictureAt).rgb;
  colour = mix(colour, vec3(1.0, 0.82, 0.6), vFlash * 0.6);
  outColour = vec4(sqrt(colour), surface.g);
  outNormal = vec4(normal * 0.5 + 0.5, 0.0);
  float light = sqrt(max(max(glow.r, glow.g), glow.b) * OWN_GLOW / MAX_GLOW);
  // Light of its own or after a hit, a little reflection, how open it is to the sky, metal.
  outLight = vec4(max(light, max(LIFT * surface.r, 0.12 * vFlash)), 0.04, surface.r, surface.b);
}
