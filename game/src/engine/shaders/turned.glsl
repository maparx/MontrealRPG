// A round piece of the ground that shows the other world. Its edge is a little uneven, the same in every shader.
uniform vec4 uTurned; // the middle and the size of the circle in metres, then 1 to keep only what is inside, -1 what is outside, 0 everything

// Metres from the edge. Inside it is more than 0.
float insideTurned(vec2 at) {
  vec2 away = at - uTurned.xy;
  float angle = atan(away.y, away.x), uneven = sin(angle * 5.0 + uTurned.x) * 0.1 + sin(angle * 13.0 + uTurned.y) * 0.05;
  return uTurned.z + uneven * smoothstep(0.0, 1.5, uTurned.z) - length(away);
}

// The same for a point of the picture. The sky belongs to this world.
bool isLitElsewhere(vec2 at, float depth) { return depth >= 1.0 ? uTurned.w > 0.0 : uTurned.w * insideTurned(at) < 0.0; }

bool isOtherWorld(vec2 at) { return uTurned.w != 0.0 && insideTurned(at) * uTurned.w < 0.0; }
