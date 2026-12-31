// Many copies of one figure, each in its own pose.
layout(location = 0) in vec3 aPoint;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aPictureAt;
layout(location = 3) in uvec4 aBones;
layout(location = 4) in vec4 aWeights;
layout(location = 5) in vec4 aPlace; // metres, then the turn
layout(location = 6) in float aRow; // the row of uPoses that holds this copy's bones
layout(location = 7) in float aFlash;
uniform mat4 uView;
uniform sampler2D uPoses; // three pixels per bone
out vec3 vWorld, vNormal;
out vec2 vPictureAt;
flat out float vFlash;

mat3x4 bone(uint number) {
  ivec2 at = ivec2(int(number) * 3, int(aRow));
  return mat3x4(
    texelFetch(uPoses, at, 0), texelFetch(uPoses, at + ivec2(1, 0), 0), texelFetch(uPoses, at + ivec2(2, 0), 0)
  );
}

vec3 turn(vec3 v) {
  float c = cos(aPlace.w), s = sin(aPlace.w);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}

void main() {
  mat3x4 pose = bone(aBones.x) * aWeights.x + bone(aBones.y) * aWeights.y + bone(aBones.z) * aWeights.z +
    bone(aBones.w) * aWeights.w;
  vWorld = turn(vec4(aPoint, 1.0) * pose) + aPlace.xyz;
  vNormal = turn(vec4(aNormal, 0.0) * pose);
  if (aFlash < 0.0) { // a trace swells and rises while it breaks up
    float gone = 1.0 + aFlash;
    vWorld += normalize(vNormal) * 0.07 * gone + vec3(0.0, 0.0, 0.3 * gone * gone);
  }
  vPictureAt = aPictureAt;
  vFlash = aFlash;
  gl_Position = uView * vec4(vWorld, 1.0);
}
