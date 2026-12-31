// The picture of one world gives way to another. It spreads from a point, or fades in evenly.
in vec2 vUv;
out vec4 result;
uniform sampler2D uBefore, uAfter, uNoise;
uniform float uShare, uAspect; // how far it has come, from 0 to 1, and the width of the picture divided by its height
uniform vec2 uFrom; // where it starts, from 0 to 1
uniform vec3 uRim; // the light on the edge
uniform float uSpreads; // 0 fades evenly

const float WIDE = 0.34; // how ragged the edge is, in heights of the picture

void main() {
  vec3 before = texture(uBefore, vUv).rgb, after = texture(uAfter, vUv).rgb;
  vec2 size = vec2(uAspect, 1.0), away = (vUv - uFrom) * size;
  float farthest = length(max(uFrom, 1.0 - uFrom) * size);
  vec2 at = away * 0.35;
  float ragged = texture(uNoise, at).r * 0.6 + texture(uNoise, at * 3.1 + 0.37).r * 0.3 + texture(uNoise, at * 9.0).r * 0.1;
  // It starts slowly, like something that has to push its way through.
  float reached = uShare * uShare * (1.6 - 0.6 * uShare) * (farthest + WIDE + 0.1);
  float inside = reached - length(away) - ragged * WIDE;
  // What is left of the old world loses its colour, then chars where the other one touches it.
  vec3 fading = mix(before, vec3(dot(before, vec3(0.3, 0.59, 0.11))) * 0.8, smoothstep(-0.5, -0.1, inside));
  fading *= 1.0 - 0.8 * smoothstep(-0.13, 0.0, inside);
  vec3 spread = mix(fading, after, smoothstep(0.0, 0.09, inside));
  // A pale, cold light lies behind the edge.
  float rim = exp(-abs(inside - 0.035) * 45.0) * 0.26 + exp(-abs(inside - 0.06) * 9.0) * 0.13;
  spread += mix(uRim, vec3(1.0), 0.35) * rim * smoothstep(0.0, 0.08, uShare) * smoothstep(1.0, 0.85, uShare);
  result = vec4(mix(mix(before, after, smoothstep(0.0, 1.0, uShare)), spread, uSpreads), 1.0);
}
