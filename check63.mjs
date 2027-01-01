// Check of PR 63: every page test on several dates and time zones, then the
// year taken out of the page on purpose (the two changed test files only).
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const dir = "crates/node-ui/tools/";
const page = "crates/node-ui/assets/identity.js";
const files = readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).map((f) => dir + f);
const two = [dir + "identity22.test.mjs", dir + "idmore-collection.test.mjs"];
writeFileSync("clock.tmp.mjs", `
const at = process.env.FAKE_NOW ? Date.parse(process.env.FAKE_NOW) : null;
if (at !== null) {
  const Real = Date, start = Real.now(), now = () => at + (Real.now() - start);
  globalThis.Date = class extends Real {
    constructor(...a) { a.length ? super(...a) : super(now()); }
    static now() { return now(); }
  };
}
`);
const shim = pathToFileURL(resolve("clock.tmp.mjs")).href;
function run(list, now, tz) {
  const env = { ...process.env, FAKE_NOW: now || "", NODE_OPTIONS: `--import=${shim}` };
  if (tz) env.TZ = tz;
  const out = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...list], { env, encoding: "utf8", maxBuffer: 1 << 29 }).stdout;
  const n = (k) => Number((out.match(new RegExp(`^# ${k} (\\d+)`, "m")) || [])[1]);
  const names = [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1]).filter((t) => !t.endsWith(".mjs"));
  return { tests: n("tests"), pass: n("pass"), fail: n("fail"), names };
}
const show = (label, r) => {
  console.log(`RESULT ${label}: tests ${r.tests} pass ${r.pass} fail ${r.fail}`);
  for (const t of r.names) console.log(`RESULT   - ${t.slice(0, 130)}`);
};
console.log(`RESULT node ${process.version} ${process.platform}`);
let bad = 0;
const clean = [["", ""], ["2026-12-31T12:00:00Z", ""], ["2026-12-31T23:30:00Z", "Asia/Tokyo"], ["2027-01-01T00:30:00Z", "America/Los_Angeles"], ["2028-03-01T12:00:00Z", ""]];
for (const [now, tz] of clean) {
  // other time zones: the two changed files only
  const r = run(tz ? two : files, now, tz);
  show(`clean clock=${now || "real"} tz=${tz || "default"}`, r);
  if (r.fail !== 0 || !(r.tests >= (tz ? 80 : 3680))) bad++;
}
const src = readFileSync(page, "utf8");
const good = "new Date(Number(ms)).getUTCFullYear() !== new Date(Date.now()).getUTCFullYear()";
if (src.split(good).length !== 2) { console.log("RESULT pattern not found once"); process.exit(1); }
const cuts = { "never the year": "false", "always the year": "true", "old code": "new Date(Number(ms)).getUTCFullYear() !== new Date().getUTCFullYear()" };
for (const [name, to] of Object.entries(cuts)) {
  writeFileSync(page, src.replace(good, () => to));
  for (const now of ["", "2026-12-31T12:00:00Z"]) {
    const r = run(two, now);
    show(`cut "${name}" clock=${now || "real"}`, r);
    if (!(r.fail > 0)) bad++;
  }
}
writeFileSync(page, src);
show("control, page restored", run(two, ""));
console.log(`RESULT unexpected: ${bad}`);
process.exit(bad ? 1 : 0);
