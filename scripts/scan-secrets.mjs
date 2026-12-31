// Stops a commit that contains something private. Run with: npm run scan
// It reads every tracked and new file, and with --history every line ever added.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const rules = [
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["private key value", /(private|secret|signer|deployer)[_-]?key["'`\s]*[:=]\s*["'`]?(0x)?[0-9a-f]{64}\b/i],
  ["recovery phrase", /(mnemonic|seed[_ -]?phrase|recovery[_ -]?phrase)["'`\s]*[:=]\s*["'`]([a-z]{3,8}\s+){11,}[a-z]{3,8}/i],
  ["access token", /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|sk-[A-Za-z0-9_-]{30,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[abprs]-[A-Za-z0-9-]{20,})/],
  ["password or key in a setting", /\b(password|passwd|api[_-]?(key|secret)|client[_-]?secret|auth[_-]?token)["'`]?\s*[:=]\s*["'`][^"'`\s]{12,}["'`]/i],
  ["login inside an address", /https?:\/\/[^\s/:@"'`]+:[^\s/@"'`]+@/],
];
export const problemsIn = (text) => text.split("\n").flatMap((line, i) => rules.filter(([, rule]) => rule.test(line)).map(([name]) => ({ line: i + 1, name })));

// Working papers that describe weaknesses in detail stay outside the public repository.
const privateFiles = /(^|\/)(full-technical-report|version-\d+-security-plan|phase-0-assessment|PRIVATE)[^/]*$|(^|\/)Review\.t\.sol$|(^|\/)\.env(\.(?!example$)[^/]*)?$|\.(pem|key|keystore)$/i;
export const isPrivateFile = (name) => privateFiles.test(name);

if (process.argv[1]?.endsWith("scan-secrets.mjs")) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30 });
  const names = git("ls-files", "--cached", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean);
  const found = names.flatMap((name) => {
    if (isPrivateFile(name)) return [`${name}: this file is private`];
    const bytes = readFileSync(name);
    if (bytes.includes(0)) return []; // pictures and fonts
    return problemsIn(bytes.toString("utf8")).map((p) => `${name}:${p.line}: ${p.name}`); // never prints the value
  });
  if (process.argv.includes("--history")) {
    let commit = "", file = "";
    for (const line of git("log", "--all", "-p", "--no-color", "--format=commit %h").split("\n")) {
      if (line.startsWith("commit ")) commit = line.slice(7);
      else if (line.startsWith("+++ ")) (file = line.slice(6)), isPrivateFile(file) && found.push(`${commit} ${file}: this file is private`);
      else if (line.startsWith("+")) for (const p of problemsIn(line)) found.push(`${commit} ${file}: ${p.name}`);
    }
  }
  if (found.length) {
    console.error(`Found ${found.length} problem(s):\n${[...new Set(found)].join("\n")}`);
    process.exit(1);
  }
  console.log(`PASS  nothing private in ${names.length} files${process.argv.includes("--history") ? " or in the history" : ""}`);
}
