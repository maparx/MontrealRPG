// Turns light into screen colours, with the mood of the place.
in vec2 vUv;
out vec4 result;
uniform sampler2D uSource, uGlow;
uniform float uExposure, uSaturation, uTime;
uniform vec3 uShadowTint, uHighlightTint;
#ifdef TURNED
uniform sampler2D uDepth;
uniform mat4 uInverseView;
#endif

void main() {
#ifdef TURNED
  float depth = texture(uDepth, vUv).r;
  vec4 p = uInverseView * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
  if (isLitElsewhere(p.xy / p.w, depth)) discard;
#endif
  vec3 colour = texture(uSource, vUv).rgb + texture(uGlow, vUv).rgb * 0.36;
  vec2 fromMiddle = vUv - 0.5;
  colour *= (1.0 - dot(fromMiddle, fromMiddle) * 1.25) * uExposure;
  // The ACES film curve, in Krzysztof Narkowicz's short form.
  colour = clamp((colour * (2.51 * colour + 0.03)) / (colour * (2.43 * colour + 0.59) + 0.14), 0.0, 1.0);
  float bright = dot(colour, vec3(0.3, 0.59, 0.11));
  colour = mix(vec3(bright), colour, uSaturation) * mix(uShadowTint, uHighlightTint, smoothstep(0.0, 0.62, bright));
  colour = pow(max(colour, 0.0), vec3(1.0 / 2.2));
  colour = mix(colour, colour * colour * (3.0 - 2.0 * colour), 0.22);
  result = vec4(colour + (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.018, 1.0); // hides colour bands
}
