// The icons and the coin: one light, one camera and one satin material for all of them.
import * as T from "three";
import { disc, extrude, mark, pentagon, MID, SCALE } from "./shapes.js";
const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NoToneMapping;
const room = new T.Scene(); room.background = new T.Color("#1b1f6e");
const light = (c, k, p, s) => { const m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); m.position.set(...p); m.lookAt(0, 0, 0); room.add(m); };
light("#e9e2ff", 2.6, [0, 9, 3], [8, 4, 0.2]); light("#4f7bff", 1.9, [-9, 2, 3], [4, 8, 0.2]); light("#a55cff", 1.9, [9, 1, 3], [4, 8, 0.2]); light("#a99bf7", 1, [0, 1, 10], [5, 5, 0.2]);
const world = new T.PMREMGenerator(R).fromScene(room, 0.06).texture;
const satin = (color, more = {}) => new T.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.12, clearcoat: 0.45, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: "#cdbfff", ...more });
const A = "#a594ff", B = "#3b55ee", C = "#7860f0";
const add = (g, geometry, material, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0]) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.set(a, b, c); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const poly = (pts) => { const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const box = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
const coins = (g, n, x, z, r, c) => { for (let i = 0; i < n; i++) add(g, disc(r, 0.23, 0.06), satin(i % 2 ? c : A), [x, i * 0.25, z]); };
const art = new T.TextureLoader();
async function markOn(g, z, k) {
  const map = await art.loadAsync("./atlas.webp"); map.colorSpace = T.SRGBColorSpace;
  for (const n of ["backTop", "backLow", "frontTop", "frontLow"]) { const s = mark(n), p = s.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[2 * i] = ((p.getX(i) / SCALE + MID[0]) / 1254) * 0.75; uv[2 * i + 1] = 1 - (MID[1] - p.getY(i) / SCALE) / 1254; } s.setAttribute("uv", new T.BufferAttribute(uv, 2)); const m = add(g, s, satin("#fff", { map, emissiveMap: map, emissive: "#fff", emissiveIntensity: 0.35, sheen: 0 }), [0, 0, z]); m.scale.setScalar(k); }
}
const draw = {
  swap(g) { const arrow = poly([[-1.15, -0.2], [0.2, -0.2], [0.2, -0.56], [1.15, 0.06], [0.2, 0.68], [0.2, 0.32], [-1.15, 0.32]]), s = extrude(arrow, 0.26, 0.09, 8, 5); add(g, s, satin(A), [0.12, 0.42, 0]); add(g, s, satin(B), [-0.12, -0.42, 0.26], [0, 0, Math.PI]); g.rotation.set(0.12, -0.42, 0.04); },
  liquidity(g) { coins(g, 5, 0.52, -0.3, 0.72, C); coins(g, 3, -0.62, 0.35, 0.72, C); g.position.y = -0.55; g.rotation.set(0.42, -0.2, 0); },
  launch(g) { const p = [...Array(80)].map((_, i) => { const t = i / 79, a = t * 17.6 + 1.2, r = 0.92 - 0.42 * t; return new T.Vector3(Math.cos(a) * r, -1 + t * 2, Math.sin(a) * r); }), curve = new T.CatmullRomCurve3(p); add(g, new T.TubeGeometry(curve, 300, 0.15, 20), satin("#6a6cff")); for (const e of [p[0], p[79]]) add(g, new T.SphereGeometry(0.15, 24, 16), satin("#6a6cff"), e.toArray()); add(g, new T.SphereGeometry(0.27, 32, 24), satin("#cfc4ff"), [0, 1.16, 0]); g.position.y = -0.1; g.rotation.set(0.28, 0, 0); },
  pools(g) { [B, C, A].forEach((c, i) => add(g, extrude(pentagon(1.16, 0.2), 0.16, 0.07, 10, 4), satin(c), [0, -0.62 + i * 0.56, 0], [-Math.PI / 2, 0, 0])); g.rotation.set(0.5, 0.3, 0); },
  portfolio(g) { add(g, extrude(box(2.1, 1.5, 0.3), 0.42, 0.1, 10, 5), satin(B), [0, -0.05, -0.1]); add(g, extrude(box(1.75, 1.1, 0.16), 0.1, 0.04, 8, 4), satin("#cfc4ff"), [0, 0.32, 0.02], [0, 0, 0]); add(g, extrude(box(2.14, 1.25, 0.3), 0.2, 0.09, 10, 5), satin(A), [0, -0.2, 0.34]); add(g, extrude(box(0.72, 0.5, 0.22), 0.16, 0.07, 10, 4), satin(B), [0.82, -0.2, 0.56]); add(g, new T.SphereGeometry(0.1, 20, 16), satin("#efeaff"), [0.72, -0.2, 0.8]); g.rotation.set(0.22, -0.45, 0.03); },
  tokens(g) { const c = new T.Group(); add(c, disc(1.1, 0.3, 0.09), satin(A), [0, -0.15, 0]); const rim = pentagon(0.66, 0.12); rim.holes.push(pentagon(0.46, 0.12)); add(c, extrude(rim, 0.08, 0.03, 8, 4), satin("#e4dcff"), [0, 0.13, 0], [-Math.PI / 2, 0, 0]); c.rotation.set(1.22, 0, -0.25); c.position.set(0.12, 0.12, 0.2); g.add(c); const d = new T.Group(); add(d, disc(1.1, 0.3, 0.09), satin(B)); d.rotation.set(1.22, 0, -0.25); d.position.set(-0.42, -0.1, -0.6); g.add(d); },
  async coin(g) { const c = new T.Group(); add(c, disc(1.2, 0.3, 0.07, 128), satin("#4a40d2"), [0, 0, -0.15], [Math.PI / 2, 0, 0]); const rim = new T.Shape().absarc(0, 0, 1.15, 0, Math.PI * 2), hole = new T.Path().absarc(0, 0, 0.99, 0, Math.PI * 2); rim.holes.push(hole); add(c, extrude(rim, 0.05, 0.022, 48, 4), satin("#9a8bf5"), [0, 0, 0.13]); await markOn(c, 0.18, 0.98); c.rotation.set(-0.05, -0.5, -0.16); c.position.y = 0.42; g.add(c); add(g, disc(1.75, 0.17, 0.05, 128), satin(B), [0, -1.25, 0]); add(g, disc(1.35, 0.17, 0.05, 128), satin(C), [0, -1.07, 0]); g.rotation.x = 0.22; },
};
export const names = Object.keys(draw);
export async function icon(name, size) {
  const s = new T.Scene(), g = new T.Group(); s.environment = world; s.environmentIntensity = 1.05; await draw[name](g); s.add(g);
  const sun = new T.DirectionalLight("#f4efff", 2.5); sun.position.set(-2.5, 5, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6; sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); s.add(sun);
  const big = name === "coin", c = new T.PerspectiveCamera(22, 1, 0.1, 50); c.position.set(0, 0.25, big ? 10.2 : 7.9); c.lookAt(0, big ? -0.05 : 0, 0);
  R.setSize(size * 2, size * 2, false); R.render(s, c);
  const o = document.createElement("canvas"); o.width = o.height = size; const x = o.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(R.domElement, 0, 0, size, size);
  return o.toDataURL("image/png");
}
