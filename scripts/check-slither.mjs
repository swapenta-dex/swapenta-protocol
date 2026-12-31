// Fails when Slither reports a high or medium result that nobody has reviewed. Usage: npm run check-slither -- <slither.json>
import { readFile } from "node:fs/promises";
import { readJson } from "./project.mjs";

/** Results that are new, or appear more often than when they were reviewed. */
export function unreviewed(results, reviewed) {
  const left = new Map(reviewed.map((r) => [`${r.check} ${r.where}`, r.times]));
  return results.filter((r) => ["High", "Medium"].includes(r.impact)).flatMap((r) => {
    const part = r.elements.find((e) => e.type === "function") ?? r.elements[0];
    const parent = part?.type_specific_fields?.parent;
    const where = parent?.type === "contract" ? `${parent.name}.${part.name}` : (part?.name ?? "unknown");
    const key = `${r.check} ${where}`;
    const times = left.get(key) ?? 0;
    left.set(key, times - 1);
    return times > 0 ? [] : [`${r.impact}: ${key}`];
  });
}

if (process.argv[1]?.endsWith("check-slither.mjs")) {
  const report = JSON.parse(await readFile(process.argv[2], "utf8"));
  if (!report.success) throw new Error(`Slither did not finish: ${report.error}`);
  const results = report.results.detectors ?? [];
  const fresh = unreviewed(results, (await readJson("contracts/slither-reviewed.json")).reviewed);
  if (fresh.length) console.error(`Not reviewed yet:\n${fresh.join("\n")}`);
  else console.log(`PASS  ${results.length} Slither results, none new at high or medium`);
  process.exit(fresh.length ? 1 : 0);
}
