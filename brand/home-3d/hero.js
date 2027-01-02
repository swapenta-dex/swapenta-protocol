// hero.bin: [parts, then vertices and indices of each part] as Uint32, then every vertex (3 x Int16 position, Int16 padding, 4 x Int8 normal), then every index (Uint16, counted from its own part).
import { disc, extrude, mark, pentagon, smooth } from "./shapes.js";
import * as T from "three";
export function bake() {
  const frame = pentagon(1.5, 0.07); frame.holes.push(pentagon(1.3, 0.06));
  const logo = (k) => { const a = mark(k + "Top"), b = mark(k + "Low"); return [a, b]; };
  const parts = [[disc(1.86, 0.19, 0.05).translate(0, -0.36, 0)], [disc(1.5, 0.15, 0.045).translate(0, -0.17, 0)], [smooth(new T.ShapeGeometry(pentagon(1.33, 0.06), 6).toNonIndexed())], logo("back"), logo("front"), [extrude(frame, 0.26, 0.04, 6, 3).translate(0, 0, -0.17)]];
  const head = [parts.length], vertices = [], indices = [];
  for (const group of parts) {
    let count = 0, tris = 0;
    for (const g of group) {
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) vertices.push([p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)]);
      for (const i of g.index.array) indices.push(i + count);
      count += p.count; tris += g.index.count;
    }
    head.push(count, tris);
  }
  const buffer = new ArrayBuffer(head.length * 4 + vertices.length * 12 + indices.length * 2), view = new DataView(buffer);
  head.forEach((v, i) => view.setUint32(i * 4, v, true));
  let o = head.length * 4;
  for (const v of vertices) { for (let i = 0; i < 3; i++) { view.setInt16(o + i * 2, Math.round((v[i] / 2) * 32767), true); view.setInt8(o + 8 + i, Math.round(v[3 + i] * 127)); } o += 12; }
  for (const i of indices) { view.setUint16(o, i, true); o += 2; }
  let s = ""; for (const b of new Uint8Array(buffer)) s += String.fromCharCode(b);
  return { data: btoa(s), head };
}
