// How often do the page tests that wait for a 0 ms timer fail, as they are and
// with a settle() that first waits for a 0 ms timer of its own?
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const dir = "crates/node-ui/tools/";
const files = ["identity22", "idextrasflow9", "merges10", "money29", "rate29"].map((f) => `${dir}${f}.test.mjs`);
const RUNS = 40;
writeFileSync("late.tmp.mjs", `
const real = globalThis.setTimeout, add = Number(process.env.LATE || 0);
globalThis.setTimeout = (f, ms = 0, ...a) => real(f, ms <= 5 ? ms + add : ms, ...a);
`);
const shim = pathToFileURL(resolve("late.tmp.mjs")).href;
function run(late) {
  const env = { ...process.env, LATE: String(late), NODE_OPTIONS: late ? `--import=${shim}` : "" };
  const out = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], { env, encoding: "utf8", maxBuffer: 1 << 28 }).stdout;
  return [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1].trim()).filter((t) => !t.endsWith(".mjs"));
}
function round(label) {
  const seen = {};
  let bad = 0;
  for (let i = 0; i < RUNS; i++) { const f = run(0); if (f.length) bad++; for (const t of f) seen[t] = (seen[t] || 0) + 1; }
  console.log(`RESULT ${label}, normal timers: ${bad} of ${RUNS} runs failed`);
  for (const [t, n] of Object.entries(seen)) console.log(`RESULT   ${n}x ${t.slice(0, 110)}`);
  for (const late of [5, 20]) { const f = run(late); console.log(`RESULT ${label}, short timers ${late} ms late: ${f.length} tests fail`); for (const t of f) console.log(`RESULT   ${t.slice(0, 110)}`); }
}
console.log(`RESULT node ${process.version} ${process.platform} ${process.arch}`);
round("as it is");
const before = files.map((f) => readFileSync(f, "utf8"));
files.forEach((f, i) => {
  const s = before[i].replace(/const settle = async \(\) => \{ for/, "const settle = async () => { await new Promise((r) => setTimeout(r, 0)); for");
  if (s === before[i]) { console.log(`RESULT settle not found in ${f}`); process.exit(1); }
  writeFileSync(f, s);
});
round("settle waits for a timer first");
files.forEach((f, i) => writeFileSync(f, before[i]));
