import { lookAt, multiply, normalize, perspective } from "../core/matrix.ts";
import type { Scene } from "./scene.ts";

const VERTEX_SHADER = `#version 300 es
uniform mat4 uView;
uniform vec3 uCentre, uSize;
out vec3 vNormal;

// The 36 corners of a cube are worked out from the vertex number: six faces of two triangles.
void main() {
  int face = gl_VertexID / 6;
  int axis = face / 2;
  float side = face % 2 == 0 ? 1.0 : -1.0;
  int corner = int[6](0, 1, 2, 2, 1, 3)[gl_VertexID % 6];
  vec2 edge = vec2(corner % 2, corner / 2) - 0.5;
  edge.x *= side;
  vec3 position, normal = vec3(0.0);
  normal[axis] = side;
  position[axis] = side * 0.5;
  position[(axis + 1) % 3] = edge.x;
  position[(axis + 2) % 3] = edge.y;
  vNormal = normal;
  gl_Position = uView * vec4(uCentre + position * uSize, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec3 uColour, uLightDirection, uLightColour, uAmbient;
in vec3 vNormal;
out vec4 fragment;

void main() {
  vec3 light = uAmbient + uLightColour * max(dot(vNormal, uLightDirection), 0.0);
  fragment = vec4(pow(uColour * light, vec3(1.0 / 2.2)), 1.0);
}`;

export class GraphicsUnavailableError extends Error {}

/** Draws plain lit boxes. It stands in until the prototype's drawing code moves here. */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true });
    if (!gl) throw new GraphicsUnavailableError("WebGL 2 is not available");
    this.canvas = canvas;
    this.gl = gl;
    this.program = createProgram(gl);
    // WebGL draws nothing without a vertex array, even when the shader needs no vertex data.
    gl.bindVertexArray(gl.createVertexArray());
    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  draw(scene: Scene): void {
    const { canvas, gl } = this;
    const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    const [red, green, blue] = scene.background;
    gl.clearColor(red, green, blue, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const { eye, target, fieldOfView } = scene.camera;
    const view = multiply(perspective(fieldOfView, width / height, 0.1, 200), lookAt(eye, target));
    gl.uniformMatrix4fv(this.uniform("uView"), false, view);
    gl.uniform3fv(this.uniform("uLightDirection"), normalize(scene.light.direction));
    gl.uniform3fv(this.uniform("uLightColour"), scene.light.colour);
    gl.uniform3fv(this.uniform("uAmbient"), scene.light.ambient);
    for (const box of scene.boxes) {
      gl.uniform3fv(this.uniform("uCentre"), box.centre);
      gl.uniform3fv(this.uniform("uSize"), box.size);
      gl.uniform3fv(this.uniform("uColour"), box.colour);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
    }
  }

  private uniform(name: string): WebGLUniformLocation | null {
    return this.gl.getUniformLocation(this.program, name);
  }
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`A shader does not compile: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`The shaders do not link: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}
