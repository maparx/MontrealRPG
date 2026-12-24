// Presses marks into the map of trodden ground around the camera.
layout(location = 0) in vec4 aPlace; // metres, turn, depth
layout(location = 1) in vec2 aSize; // half the length and width, in metres
uniform vec3 uArea; // corner and size, in metres
out vec2 vCorner;
flat out vec2 vDepth; // depth, and a number that varies the edge

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 at = vCorner * aSize;
  float c = cos(aPlace.z), s = sin(aPlace.z);
  at = vec2(at.x * c - at.y * s, at.x * s + at.y * c) + aPlace.xy;
  vDepth = vec2(aPlace.w, fract(aPlace.x * 3.7 + aPlace.y * 1.3));
  gl_Position = vec4((at - uArea.xy) / uArea.z * 2.0 - 1.0, 0.0, 1.0);
}
