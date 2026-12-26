in vec3 vWorld, vNormal;
in vec2 vPictureAt;
flat in float vFlash;
uniform sampler2D uPicture;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;

void main() {
  vec3 colour = texture(uPicture, vPictureAt).rgb;
  // Both sides of a cape show.
  vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  colour = mix(colour, vec3(1.0, 0.82, 0.6), vFlash * 0.6);
  outColour = vec4(sqrt(colour), 0.62);
  outNormal = vec4(normal * 0.5 + 0.5, 0.0);
  outLight = vec4(0.12 * vFlash, 0.04, 1.0, 0.0); // glow after a hit, a little reflection, open to the sky, no metal
}
