// Only depth is stored, with an opening for what the player has to see.
in vec3 vWorld;
uniform vec3 uEye;

void main() {
  if (isCutAway(vWorld, uEye)) discard;
}
