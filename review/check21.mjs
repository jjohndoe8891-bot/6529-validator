// Review of 6529-validator#21: does the PR's own test notice each mistake?
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const F = 'crates/node-ui/assets/health.js', T = 'crates/node-ui/tools/health18.test.mjs'
const o = readFileSync(F, 'utf8')
const cuts = {
  'control': null,
  'slot zero left out (as on main)': ['slot >= 0 &&', 'slot > 0 &&'],
  'negative slot allowed': ['Number.isSafeInteger(slot) && slot >= 0', 'Number.isSafeInteger(slot)'],
  'slot not checked': ['Number.isSafeInteger(slot) && slot >= 0', 'slot >= 0'],
  'height not checked': ['Number.isSafeInteger(height) && height >= 0', 'true'],
  'negative height allowed': ['Number.isSafeInteger(height) && height >= 0', 'Number.isSafeInteger(height)'],
  'off by one': ['(height + 1) / (slot + 1)', 'height / (slot + 1)'],
  'no cap at 100%': ['Math.min(1, (height + 1) / (slot + 1))', '((height + 1) / (slot + 1))'],
}
try {
  for (const [n, c] of Object.entries(cuts)) {
    if (c && o.split(c[0]).length !== 2) { console.log(n, '| NOT APPLIED'); continue }
    writeFileSync(F, c ? o.replace(c[0], () => c[1]) : o)
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', T], { encoding: 'utf8' })
    console.log(n, '|', [...r.stdout.matchAll(/^# (pass|fail) \d+/gm)].map((m) => m[0]).join(' '))
  }
} finally { writeFileSync(F, o) }
