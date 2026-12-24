layout(location = 0) in vec2 aPoint;
uniform mat4 uView;
uniform vec4 uArea, uPainted; // corner and size, in metres and in the painted picture
uniform sampler2D uShapeMap;
out vec3 vWorld;
out vec2 vUv;

void main() {
  vUv = uPainted.xy + aPoint * uPainted.zw;
  float height = (textureLod(uShapeMap, vUv, 0.0).b * 64.0 - 16.0) / UNITS_PER_METRE;
  vWorld = vec3(uArea.xy + aPoint * uArea.zw, height);
  gl_Position = uView * vec4(vWorld, 1.0);
}
