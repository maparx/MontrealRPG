layout(location = 0) in vec2 aPoint;
uniform mat4 uView;
uniform vec4 uArea, uPainted; // corner and size, in metres and in the painted picture
uniform sampler2D uShapeMap;
out vec3 vWorld;
out vec2 vUv, vLandSlope;

void main() {
  vUv = uPainted.xy + aPoint * uPainted.zw;
  float height = (textureLod(uShapeMap, vUv, 0.0).b * 64.0 - 16.0) / UNITS_PER_METRE;
  vec2 at = uArea.xy + aPoint * uArea.zw, across = vec2(CELL, 0.0);
  vWorld = vec3(at, height + landAt(at));
  // Measured over two squares, so the light changes gradually from one square to the next.
  vLandSlope = vec2(landAt(at + across) - landAt(at - across), landAt(at + across.yx) - landAt(at - across.yx)) / (2.0 * CELL);
  gl_Position = uView * vec4(vWorld, 1.0);
}
