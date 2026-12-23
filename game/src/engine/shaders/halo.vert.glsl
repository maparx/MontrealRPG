// A soft glow that always faces the camera.
uniform mat4 uView;
uniform vec3 uRight, uUp;
uniform vec4 uPlace[MAX_LAMPS]; // position, size
uniform vec3 uColour[MAX_LAMPS];
out vec2 vCorner;
out vec3 vWorld;
flat out vec3 vColour;

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec4 place = uPlace[gl_InstanceID];
  vColour = uColour[gl_InstanceID];
  vWorld = place.xyz + (uRight * vCorner.x + uUp * vCorner.y) * place.w;
  gl_Position = uView * vec4(vWorld, 1.0);
}
