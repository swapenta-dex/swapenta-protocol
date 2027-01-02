// The glass pentagon, drawn with WebGL directly, so the page needs no 3D library. The shapes come from brand/home-3d.
type Part = { count: number; offset: number; base: number };
type Turn = number[];
export type Scene = { /** `turn` is a quaternion, `lean` how far a mouse pulls the view. */ draw: (turn: Turn, lean: number[]) => void; resize: () => void; dispose: () => void };

const vertex = `attribute vec3 aP; attribute vec3 aN; uniform mat4 uCam, uM; varying vec3 P, N, L;
void main() { vec4 w = uM * vec4(aP * 2., 1.); P = w.xyz; L = aP * 2.; N = mat3(uM) * aN; gl_Position = uCam * w; }`;

const fragment = `precision highp float; varying vec3 P, N, L; uniform vec3 uEye; uniform int uPart; uniform vec2 uT; uniform sampler2D uArt;
const float PI = 3.14159265;
// A dark studio with three soft lamps: pearl above, blue on the left, lilac on the right.
vec3 room(vec3 d, float soft) {
  vec3 c = mix(vec3(.055,.055,.17), vec3(.13,.15,.46), smoothstep(-.6, .9, d.y));
  c += vec3(.93,.89,1.) * smoothstep(.34 + soft, .02, length(d.xz - vec2(-.12,.34)) ) * step(0., d.y) * .95;
  c += vec3(.2,.5,1.) * smoothstep(.55 + soft, .1, length(d - normalize(vec3(-.95,.15,.42)))) * .8;
  c += vec3(.66,.38,1.) * smoothstep(.55 + soft, .1, length(d - normalize(vec3(.95,.1,.4)))) * .8;
  return c;
}
float pentagon(vec2 p, float r) { // distance to a pentagon standing on its base
  p.x = abs(p.x); const vec2 a = vec2(.587785, .809017), b = vec2(.951057, -.309017);
  return max(max(dot(p, a), dot(p, b)), -p.y) - r * .809017;
}
vec3 across(float x) { return mix(vec3(.36,.58,1.), vec3(.74,.47,1.), smoothstep(-1.3, 1.3, x)); }
void main() {
  vec3 V = normalize(uEye - P), n = normalize(N); if (dot(n, V) < 0.) n = -n;
  vec3 R = reflect(-V, n); float rim = pow(1. - max(dot(n, V), 0.), 3.); vec4 c;
  if (uPart < 2) { // the stand: satin, with the pentagon's light and shadow on it
    vec3 base = mix(vec3(.086,.172,.62), vec3(.36,.24,.78), smoothstep(-1.7, 1.7, P.x));
    float lit = .38 + .62 * max(dot(n, normalize(vec3(-.3,.9,.5))), 0.);
    vec3 k = base * lit + room(R, .5) * (.26 + .5 * rim);
    float top = smoothstep(.8, .98, n.y);
    vec2 s = vec2(P.x - uT.x * .5, P.z - .05);
    float shade = exp(-dot(s * vec2(.8, 1.7), s * vec2(.8, 1.7)));
    k *= 1. - .6 * shade * top;
    k += across(P.x) * top * .3 * exp(-pow(length(s * vec2(.62, 1.2)) - .7, 2.) * 9.);
    float r = uPart == 0 ? 1.86 : 1.5, h = uPart == 0 ? -.17 : -.02;
    k += across(P.x) * exp(-pow((length(P.xz) - r + .035) * 22., 2.)) * smoothstep(h - .09, h - .02, P.y) * .8;
    c = vec4(k, 1.);
  } else if (uPart == 2) { // dark glass between the two marks, with their soft shadow
    float side = gl_FrontFacing ? 1. : -1.;
    vec2 q = vec2(L.x * side - .07 - uT.x * .35, L.y + .09 - uT.y * .3) / .78 * 420. / 1254. + vec2(.498, .5);
    vec2 u = clamp(vec2(q.x, 1. - q.y), .01, .99);
    float shade = texture2D(uArt, vec2(.752 + u.x * .246, u.y / 3.)).r;
    float streak = smoothstep(.3, 0., abs(L.x * side * .8 + L.y * .55 - .62 - uT.x * 3.2 + uT.y * 2.)) * .13;
    float edge = smoothstep(.34, 0., -pentagon(L.xy, 1.33));
    vec3 k = mix(vec3(.066,.064,.215), vec3(.11,.1,.36), smoothstep(-1.2, 1.2, L.y)) * (1. - .55 * shade);
    c = vec4(k + across(L.x) * (edge * edge * .42) + vec3(.8,.78,1.) * streak, 1.);
  } else if (uPart < 5) { // the original artwork on its faces, darker on the sides
    vec2 u = vec2(.498 + L.x / .78 * 420. / 1254., .5 - L.y / .78 * 420. / 1254.);
    vec3 art = texture2D(uArt, vec2(u.x * .75, u.y)).rgb;
    float face = smoothstep(.45, .95, abs(normalize(N).z * .0 + dot(n, V)));
    vec3 k = art * mix(.5, 1.02, face) + room(R, .25) * (.1 + .55 * rim) * (uPart == 4 ? 1. : .5);
    c = vec4(k, 1.);
  } else if (uPart == 5) { // the glass frame: clear when faced, bright along its edges
    vec3 tint = across(L.x), k = room(R, .12) * (.38 + .9 * rim);
    float inner = pentagon(L.xy, 1.3), outer = -pentagon(L.xy, 1.5);
    float line = exp(-pow(min(abs(inner), abs(outer)) * 30., 2.));
    float body = .3 + .3 * smoothstep(-.9, 1.5, L.y);
    c = vec4(tint * body + k + mix(tint, vec3(.95,.93,1.), .62) * line * .82, clamp(.5 + .5 * rim + line * .5, 0., 1.));
    c.rgb = min(c.rgb, tint * .5 + .56) * c.a;
  } else { // a gentle halo
    float d = 9.;
    for (int i = 0; i < 5; i++) { // the true distance to its sides, so the light has no spikes at the corners
      float t = PI * .5 + float(i) * PI * .4; vec2 a = 1.47 * vec2(cos(t), sin(t)), e = 1.47 * vec2(cos(t + PI * .4), sin(t + PI * .4)) - a, w = L.xy - a;
      d = min(d, length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)));
    }
    if (pentagon(L.xy, 1.47) < 0.) d = 0.;
    float g = .3 * exp(-d * 5.) + .07 * exp(-d * 1.9); g *= smoothstep(.4, .1, d);
    gl_FragColor = vec4(across(L.x) * g, g * .25); return;
  }
  gl_FragColor = vec4(c.rgb * (uPart == 2 ? c.a : 1.), c.a);
}`;

type Mat = Float32Array;
const multiply = (a: Mat, b: Mat) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const CENTRE = 1.6; // it floats, so that it can turn over without touching the stand

function camera(eye: [number, number, number], at: [number, number, number]) {
  const unit = (v: number[]) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const z = unit([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]), x = unit([z[2], 0, -z[0]]);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const dot = (a: number[]) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
  const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, dot(x), dot(y), dot(z), 1]);
  const f = 1 / Math.tan((28 * Math.PI) / 360), near = 3, far = 20;
  return multiply(new Float32Array([f, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]), view);
}

/** Null when this device cannot draw it. The picture behind the canvas then stays. */
export async function createScene(canvas: HTMLCanvasElement): Promise<Scene | null> {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: false, powerPreference: "low-power" });
  if (!gl) return null;
  const [file, art] = await Promise.all([
    fetch("/home/hero.bin").then((r) => { if (!r.ok) throw new Error("hero.bin"); return r.arrayBuffer(); }),
    new Promise<HTMLImageElement>((done, failed) => { const i = new Image(); i.onload = () => done(i); i.onerror = failed; i.src = "/home/logo-faces.webp"; }),
  ]);
  const shader = (type: number, source: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.bindAttribLocation(program, 0, "aP");
  gl.bindAttribLocation(program, 1, "aN");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const head = new Uint32Array(file, 0, 1 + new Uint32Array(file, 0, 1)[0] * 2);
  const parts: Part[] = [];
  let vertices = 0, indices = 0;
  for (let i = 1; i < head.length; i += 2) { parts.push({ count: head[i + 1], offset: indices * 2, base: vertices * 12 }); vertices += head[i]; indices += head[i + 1]; }
  // The halo is one more part: a plain rectangle.
  const plane = new ArrayBuffer(48), corner = new DataView(plane);
  [[-1.35, -1.3], [1.35, -1.3], [1.35, 1.35], [-1.35, 1.35]].forEach(([x, y], i) => { corner.setInt16(i * 12, (x / 1.4) * 32767, true); corner.setInt16(i * 12 + 2, (y / 1.4) * 32767, true); corner.setInt8(i * 12 + 10, 127); });
  const start = head.length * 4, body = new Uint8Array(vertices * 12 + 48);
  body.set(new Uint8Array(file, start, vertices * 12));
  body.set(new Uint8Array(plane), vertices * 12);
  const order = new Uint16Array(indices + 6);
  order.set(new Uint16Array(file, start + vertices * 12, indices));
  order.set([0, 1, 2, 0, 2, 3], indices);
  parts.push({ count: 6, offset: indices * 2, base: vertices * 12 });
  const buffers = [gl.createBuffer(), gl.createBuffer()];
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(gl.ARRAY_BUFFER, body, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, art);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = { cam: at("uCam"), m: at("uM"), eye: at("uEye"), part: at("uPart"), t: at("uT") };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // colours are already multiplied by their opacity
  gl.enable(gl.DEPTH_TEST);

  const part = (i: number, m: Mat) => {
    const { count, offset, base } = parts[i];
    gl.uniform1i(u.part, i);
    gl.uniformMatrix4fv(u.m, false, m);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, base);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, base + 8);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, offset);
  };
  const place = (m: Mat, y: number, z: number, side = 1) => multiply(m, new Float32Array([side, 0, 0, 0, 0, 1, 0, 0, 0, 0, side, 0, 0, y, z, 1])); // side -1: seen from behind
  const ground = identity();

  return {
    resize() {
      const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (size && canvas.width !== size) { canvas.width = canvas.height = size; gl.viewport(0, 0, size, size); }
    },
    draw([x, y, z, w], lean) {
      const turned = new Float32Array([
        1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
        2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, CENTRE, 0, 1,
      ]);
      const eye: [number, number, number] = [-lean[1] * 1.5, 2.55 + lean[0] * 1.6, 9.35]; // the stand shifts a little too: that is the depth
      const front = turned[8] * (eye[0] - 0) + turned[9] * (eye[1] - CENTRE) + turned[10] * eye[2] > 0 ? 1 : -1;
      const keep = (v: number) => Math.max(-0.3, Math.min(0.3, v));
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(u.cam, false, camera(eye, [0, 1.3, 0]));
      gl.uniform3fv(u.eye, eye);
      gl.uniform2f(u.t, keep(front * turned[8] + 0.2), keep(-front * turned[9]));
      gl.depthMask(false);
      part(6, turned);
      gl.depthMask(true);
      part(0, ground);
      part(1, ground);
      for (const side of [-front, front]) { // the far mark, the dark glass, then the near mark
        const mark = place(turned, -0.05, side * 0.1, side);
        part(3, mark);
        part(4, mark);
        if (side !== front) part(2, turned);
      }
      gl.enable(gl.CULL_FACE); // the far sides of the glass first, then the near ones
      gl.cullFace(gl.FRONT);
      part(5, place(turned, 0, 0.04));
      gl.cullFace(gl.BACK);
      part(5, place(turned, 0, 0.04));
      gl.disable(gl.CULL_FACE);
    },
    dispose() {
      buffers.forEach((b) => gl.deleteBuffer(b));
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    },
  };
}
