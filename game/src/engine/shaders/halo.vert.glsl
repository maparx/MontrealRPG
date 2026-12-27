// A soft glow that always faces the camera.
uniform mat4 uView;
uniform vec3 uRight, uUp;
uniform sampler2D uLamps;
out vec2 vCorner;
out vec3 vWorld;
flat out vec3 vColour;

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec4 place = texelFetch(uLamps, ivec2(gl_InstanceID, L_HALOPLACE), 0); // position, size
  vColour = texelFetch(uLamps, ivec2(gl_InstanceID, L_HALOCOLOUR), 0).rgb;
  vWorld = place.xyz + (uRight * vCorner.x + uUp * vCorner.y) * place.w;
  gl_Position = uView * vec4(vWorld, 1.0);
}
