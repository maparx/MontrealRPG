// The height of the land in metres, the same as `landAt` in `core/terrain.ts`.
uniform sampler2D uLand; // one pixel for each corner of the ground squares

float landAt(vec2 at) {
  ivec2 last = textureSize(uLand, 0) - 1;
  vec2 place = clamp(at / CELL, vec2(0.0), vec2(last));
  ivec2 corner = min(ivec2(place), last - 1);
  vec2 share = place - vec2(corner);
  return mix(
    mix(texelFetch(uLand, corner, 0).r, texelFetch(uLand, corner + ivec2(1, 0), 0).r, share.x),
    mix(texelFetch(uLand, corner + ivec2(0, 1), 0).r, texelFetch(uLand, corner + 1, 0).r, share.x), share.y);
}
