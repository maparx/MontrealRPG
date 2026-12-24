in vec3 vWorld, vNormal;
in vec2 vPictureAt;
uniform sampler2D uPicture;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;

void main() {
  vec3 colour = texture(uPicture, vPictureAt).rgb;
  // Both sides of a cape show.
  vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  outColour = vec4(sqrt(colour), 0.62);
  outNormal = vec4(normal * 0.5 + 0.5, 0.0);
  outLight = vec4(0.0, 0.04, 1.0, 0.0); // no glow, a little reflection, open to the sky, no metal
}
