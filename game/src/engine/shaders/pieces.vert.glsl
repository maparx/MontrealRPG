// Many copies of one sculpted mesh in a single draw.
layout(location = 0) in vec3 aPoint;
layout(location = 1) in uvec2 aMaterial; // palette number, shade
layout(location = 2) in vec3 aNormal;
layout(location = 3) in vec4 aPlace; // metres, then the turn
layout(location = 4) in vec3 aCopy; // scale, seed, lit
layout(location = 5) in vec3 aWall;
layout(location = 6) in vec3 aPaint;
uniform vec4 uPaletteColour[PALETTE_SIZE];
uniform vec4 uPaletteSurface[PALETTE_SIZE];
uniform mat4 uView;
out vec3 vWorld, vNormal, vPattern, vPatternNormal, vAcross;
out float vShade, vAboveLand;
flat out vec4 vColour, vSurface;
flat out vec3 vSize;

vec3 turn(vec3 v) {
  float c = cos(aPlace.w), s = sin(aPlace.w);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}

void main() {
  float seed = aCopy.y;
  int number = int(aMaterial.x);
  vColour = uPaletteColour[number];
  vSurface = uPaletteSurface[number];
  if (number == 0) vColour.rgb = aWall * (0.9 + 0.2 * fract(seed * 0.37));
  if (number == 1) vColour.rgb = aPaint;

  vec3 point = aPoint * aCopy.x, normal = normalize(aNormal);
  vWorld = turn(point) / UNITS_PER_METRE + aPlace.xyz;
  vNormal = turn(normal);
  int kind = int(vColour.w + 0.5);
  // Masonry runs on from one piece to the next. Everything else gets its own pattern per copy.
  bool masonry = kind == M_ASHLAR || kind == M_GRANITE || kind == M_BRICK || kind == M_STONE;
  vPattern = masonry ? vWorld * UNITS_PER_METRE : point + seed * vec3(3.7, 1.9, 2.3);
  vPatternNormal = masonry ? vNormal : normal;
  if (kind == M_PANE) {
    vPattern = point;
    vSurface.x = aCopy.z;
  }
  vAcross = vec3(0.0);
  vShade = float(aMaterial.y) / 255.0;
  vSize = vec3(4.0);
  vAboveLand = vWorld.z - landAt(vWorld.xy);
  gl_Position = uView * vec4(vWorld, 1.0);
}
