import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = new URL("../", import.meta.url);

/** Writes one self-contained HTML file. It loads nothing from other sites. */
export async function buildDeployPage(data, outDir) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL("deploy-page/main.mjs", root))],
    bundle: true, minify: true, write: false, format: "iife", target: "safari16",
  });
  const safe = (text) => text.replace(/<\/script/gi, "<\\/script");
  const html = (await readFile(new URL("deploy-page/index.html", root), "utf8"))
    .replace("/*DATA*/", () => JSON.stringify(data).replace(/</g, "\\u003c"))
    .replace("/*CODE*/", () => safe(outputFiles[0].text));
  const dir = new URL(`${outDir}/`, root);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL("index.html", dir), html);
}
