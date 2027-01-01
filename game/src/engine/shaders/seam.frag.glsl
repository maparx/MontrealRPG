// The edge where a piece of the other world is sewn into this one: a pale light, and stitches across it.
in vec2 vUv;
out vec4 result; // light that it adds, then how much it hides
uniform sampler2D uDepth;
uniform mat4 uInverseView;
uniform vec3 uColour;
uniform float uTime, uLoose; // from 0 to 1, how far the seam has frayed

void main() {
  float depth = texture(uDepth, vUv).r;
  if (depth >= 1.0) discard;
  vec4 p = uInverseView * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
  vec2 at = p.xy / p.w, away = at - uTurned.xy;
  float inside = insideTurned(at);
  if (abs(inside) > 1.2) discard;
  float count = max(floor(6.283 * uTurned.z / 0.5), 6.0), along = atan(away.y, away.x) / 6.283 * count + inside * 0.35;
  along += (hash(vec2(floor(along), 5.0)) - 0.5) * 0.35;
  float number = floor(along), across = abs(fract(along) - 0.5) * 0.5; // metres from the middle of a stitch
  float torn = step(hash(vec2(number, 3.0)), uLoose * 1.1), slack = hash(vec2(number, 7.0));
  float thread = (1.0 - smoothstep(0.016, 0.034, across)) * (1.0 - smoothstep(0.24 + slack * 0.08, 0.29 + slack * 0.08, abs(inside))) * (1.0 - torn);
  float waver = 0.8 + 0.2 * sin(uTime * 3.0 + number * 1.7);
  float rim = exp(-abs(inside) * 26.0) * 0.5 + exp(-abs(inside) * 4.5) * 0.1;
  float dark = exp(-max(-inside, 0.0) * 5.0) * step(inside, 0.0) * 0.45; // the cloth folds down toward the edge
  result = vec4(uColour * (rim * waver * (1.0 - 0.5 * uLoose) + thread * (0.55 + 0.35 * slack)), max(dark, thread));
}
