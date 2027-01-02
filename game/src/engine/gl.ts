export class GraphicsUnavailableError extends Error {}

/** Throws before anything is loaded if the browser has no WebGL 2. */
export function checkGraphics(): void {
  if (!document.createElement("canvas").getContext("webgl2")) throw new GraphicsUnavailableError();
}

type UniformValue = number | ArrayLike<number>;

/** A pair of shaders and their settings. */
export class Program {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly shaders: readonly WebGLShader[];
  private readonly uniforms = new Map<string, { location: WebGLUniformLocation; type: number; unit: number }>();
  private linked = false;

  /** Starts compiling. Errors show on first use, so the graphics driver can compile many programs at once. */
  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.gl = gl;
    this.program = gl.createProgram();
    this.shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
      return shader;
    });
    gl.linkProgram(this.program);
  }

  use(): this {
    if (!this.linked) this.finishLinking();
    this.gl.useProgram(this.program);
    return this;
  }

  /** Sets a value. The program must be in use. A name that the shader does not use is ignored. */
  set(name: string, value: UniformValue): this {
    const uniform = this.uniforms.get(name);
    if (!uniform) return this;
    const { gl } = this;
    const { location, type } = uniform;
    if (typeof value === "number") {
      if (type === gl.INT) gl.uniform1i(location, value);
      else gl.uniform1f(location, value);
    } else {
      const list = value instanceof Float32Array ? value : Float32Array.from(value);
      if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, list);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, list);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, list);
      else gl.uniformMatrix4fv(location, false, list);
    }
    return this;
  }

  texture(name: string, texture: WebGLTexture): this {
    const uniform = this.uniforms.get(name);
    if (!uniform) return this;
    this.gl.activeTexture(this.gl.TEXTURE0 + uniform.unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
    return this;
  }

  private finishLinking(): void {
    const { gl, program } = this;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = this.shaders.map((shader) => gl.getShaderInfoLog(shader));
      throw new Error(`A shader does not work: ${[...logs, gl.getProgramInfoLog(program)].filter(Boolean).join("\n")}`);
    }
    this.linked = true;
    gl.useProgram(program);
    let unit = 0;
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(program, i)!;
      const location = gl.getUniformLocation(program, name)!;
      const isTexture = type === gl.SAMPLER_2D || type === gl.SAMPLER_2D_SHADOW;
      if (isTexture) gl.uniform1i(location, unit);
      this.uniforms.set(name.replace("[0]", ""), { location, type, unit: isTexture ? unit++ : -1 });
    }
  }
}

export interface Texture {
  readonly handle: WebGLTexture;
  readonly width: number;
  readonly height: number;
}

export type TextureFormat = "colour" | "picture" | "normal" | "light" | "numbers" | "height" | "amount" | "depth";

interface TextureOptions {
  readonly data?: Uint8Array | Float32Array;
  readonly nearest?: boolean;
  /** Keeps smaller copies, for ground and patterns seen from far away. */
  readonly mipmaps?: boolean;
  readonly repeat?: boolean;
}

export function createTexture(
  gl: WebGL2RenderingContext, width: number, height: number, format: TextureFormat, options: TextureOptions = {},
): Texture {
  const [internal, layout, type] = {
    colour: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
    // The graphics card turns screen colours into linear light when it reads this one.
    picture: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE],
    normal: [gl.RGB10_A2, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV],
    light: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
    numbers: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
    height: [gl.R32F, gl.RED, gl.FLOAT],
    amount: [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
    depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT],
  }[format] as [number, number, number];
  const handle = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, handle);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, layout, type, options.data ?? null);
  const filter = options.nearest ? gl.NEAREST : gl.LINEAR;
  const wrap = options.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, options.mipmaps ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const sharper = options.mipmaps && gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, findSharpest(gl, sharper));
  return { handle, width, height };
}

const sharpest = new WeakMap<WebGL2RenderingContext, number>();

/** Every question to the graphics card waits until it has caught up, which can take several frames. So ask this once. */
function findSharpest(gl: WebGL2RenderingContext, sharper: EXT_texture_filter_anisotropic): number {
  let most = sharpest.get(gl);
  if (!most) sharpest.set(gl, (most = Math.min(8, gl.getParameter(sharper.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)));
  return most;
}

/** A picture file, with smaller copies for figures seen from far away. It holds colours, or else plain numbers. */
export function createPicture(gl: WebGL2RenderingContext, image: ImageBitmap | ImageData, isColour: boolean): Texture {
  const { width, height } = image;
  const texture = createTexture(gl, width, height, isColour ? "picture" : "colour", { mipmaps: true, repeat: true });
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

export function updateMipmaps(gl: WebGL2RenderingContext, texture: Texture): void {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture.handle);
  gl.generateMipmap(gl.TEXTURE_2D);
}

/** One or more textures to draw into. */
export class Target {
  readonly width: number;
  readonly height: number;
  readonly textures: readonly Texture[];
  private readonly gl: WebGL2RenderingContext;
  private readonly framebuffer: WebGLFramebuffer;

  /** `isKnown` skips the check, which waits for the graphics card. Use it when the same formats worked before. */
  constructor(gl: WebGL2RenderingContext, colours: readonly Texture[], depth?: Texture, isKnown = false) {
    this.gl = gl;
    this.textures = depth ? [...colours, depth] : colours;
    this.width = this.textures[0]!.width;
    this.height = this.textures[0]!.height;
    this.framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    const slots = colours.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
    colours.forEach(({ handle }, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, slots[i]!, gl.TEXTURE_2D, handle, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.handle, 0);
    gl.drawBuffers(slots.length > 0 ? slots : [gl.NONE]);
    if (!isKnown && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new GraphicsUnavailableError("This graphics card cannot draw into the picture formats that the game needs");
    }
  }

  bind(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
    this.gl.viewport(0, 0, this.width, this.height);
  }

  dispose(): void {
    this.gl.deleteFramebuffer(this.framebuffer);
    for (const { handle } of this.textures) this.gl.deleteTexture(handle);
  }
}

export function createBuffer(gl: WebGL2RenderingContext, target: number, data: AllowSharedBufferSource): WebGLBuffer {
  const buffer = gl.createBuffer();
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buffer;
}
