// One flat sheet of water.
uniform mat4 uView;
uniform vec4 uArea; // corner and size, in metres
uniform float uLevel;
out vec3 vWorld;

void main() {
  vWorld = vec3(uArea.xy + vec2(gl_VertexID & 1, gl_VertexID >> 1) * uArea.zw, uLevel);
  gl_Position = uView * vec4(vWorld, 1.0);
}
