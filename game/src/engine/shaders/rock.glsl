// A plane that strikes a corner off a rock: its direction, and its distance from the middle.
vec4 rockCut(float seed, int index) {
  float i = float(index);
  vec3 random = fract(sin(vec3(seed * 12.989 + i * 78.233, seed * 39.346 + i * 11.135, seed * 73.156 + i * 52.235)) *
    43758.5453) * 2.0 - 1.0;
  vec3 direction = normalize(random);
  return vec4(direction, (abs(direction.x) + abs(direction.y) + abs(direction.z)) * (0.52 + 0.28 * abs(random.x)));
}
