in vec2 vCorner;
flat in vec2 vDepth;
out vec4 result;

void main() {
  float sole = length((vCorner - vec2(0.28, 0.0)) / vec2(0.7, 0.92)), heel = length((vCorner + vec2(0.62, 0.0)) / vec2(0.36, 0.7));
  float ragged = (texture(uNoise, vCorner * 0.09 + vDepth.y).r - 0.5) * 0.5;
  result = vec4(vDepth.x * smoothstep(1.05, 0.7, min(sole, heel) + ragged), 0.0, 0.0, 1.0);
}
