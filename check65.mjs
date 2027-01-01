// Check of PR 65: the seven files with its settle(), then with the old one as a
// control, with normal timers and with short timers late; then all page tests.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const dir = "crates/node-ui/tools/";
const files = ["identity22", "idextrasflow9", "merges10", "money29", "rate29", "ptdhflow30", "details10"].map((f) => `${dir}${f}.test.mjs`);
writeFileSync("late.tmp.mjs", `
const real = globalThis.setTimeout, add = Number(process.env.LATE || 0);
globalThis.setTimeout = (f, ms = 0, ...a) => real(f, ms <= 5 ? ms + add : ms, ...a);
`);
const shim = pathToFileURL(resolve("late.tmp.mjs")).href;
function run(list, late) {
  const env = { ...process.env, LATE: String(late), NODE_OPTIONS: late ? `--import=${shim}` : "" };
  const out = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...list], { env, encoding: "utf8", maxBuffer: 1 << 29 }).stdout;
  const pass = Number((out.match(/^# pass (\d+)/m) || [])[1]);
  return { pass, names: [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1].trim()).filter((t) => !t.endsWith(".mjs")) };
}
function rounds(label, late, times) {
  const seen = new Set();
  let bad = 0, pass = 0;
  for (let i = 0; i < times; i++) { const r = run(files, late); pass = r.pass; if (r.names.length || !(r.pass > 0)) bad++; r.names.forEach((t) => seen.add(t)); }
  console.log(`RESULT ${label}, ${late} ms late: ${bad} of ${times} runs failed, ${seen.size} different tests, last run ${pass} pass`);
  return bad;
}
console.log(`RESULT node ${process.version} ${process.platform} ${process.arch}`);
let wrong = rounds("pull request", 0, 30) + rounds("pull request", 5, 15) + rounds("pull request", 20, 15);
const all = run(readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).map((f) => dir + f), 0);
console.log(`RESULT all page tests: ${all.pass} pass, ${all.names.length} fail`);
wrong += all.names.length;
for (const f of files) {
  const s = readFileSync(f, "utf8");
  const old = s.replace(/^const settle = async \(\) => \{.*$/m, "const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };");
  if (old === s) { console.log(`RESULT settle not found in ${f}`); process.exit(1); }
  writeFileSync(f, old);
}
rounds("control, old settle", 0, 10);
if (!rounds("control, old settle", 5, 5)) wrong++;
if (!rounds("control, old settle", 20, 5)) wrong++;
console.log(`RESULT unexpected: ${wrong}`);
process.exit(wrong ? 1 : 0);
