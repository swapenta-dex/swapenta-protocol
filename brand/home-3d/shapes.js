// The shapes of the home page, made once with three.js and saved. The website itself does not use three.js.
import * as T from "three";
import { mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
export const paths = await (await fetch("./logo-paths.json")).json();
export const SCALE = 0.78 / 420, MID = [624.5, 627];
const at = ([x, y]) => [(x - MID[0]) * SCALE, (MID[1] - y) * SCALE];
const shapeOf = (path) => { const s = new T.Shape(); for (const [k, ...p] of path) { const q = p.flatMap(at); k === "M" ? s.moveTo(...q) : k === "L" ? s.lineTo(...q) : s.bezierCurveTo(...q); } return s; };
export const smooth = (g, angle = 0.6) => { g.deleteAttribute("uv"); return mergeVertices(toCreasedNormals(g, angle), 1e-4); };
export const extrude = (shape, depth, bevel, curveSegments = 14, bevelSegments = 3) => smooth(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments, curveSegments }));
export const mark = (name) => name.startsWith("front") ? extrude(shapeOf(paths[name]), 0.1, 0.022) : extrude(shapeOf(paths[name]), 0.05, 0.012).translate(0, 0, -0.07);
export const pentagon = (r, round) => {
  const v = [...Array(5)].map((_, i) => new T.Vector2(Math.cos(Math.PI / 2 + i * 1.2566370614) * r, Math.sin(Math.PI / 2 + i * 1.2566370614) * r)), s = new T.Shape();
  v.forEach((p, i) => { const a = p.clone().lerp(v[(i + 4) % 5], round), b = p.clone().lerp(v[(i + 1) % 5], round); i ? s.lineTo(a.x, a.y) : s.moveTo(a.x, a.y); s.quadraticCurveTo(p.x, p.y, b.x, b.y); });
  s.closePath(); return s;
};
export const disc = (r, h, bevel, segments = 84) => {
  const p = [[0, 0], [r - bevel, 0]]; for (let i = 1; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2); p.push([r - bevel + Math.cos(a) * bevel, bevel + Math.sin(a) * bevel]); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); p.push([r - bevel + Math.cos(a) * bevel, h - bevel + Math.sin(a) * bevel]); } p.push([0, h]);
  return smooth(new T.LatheGeometry(p.map((q) => new T.Vector2(...q)), segments).toNonIndexed());
};
