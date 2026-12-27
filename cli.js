#!/usr/bin/env node
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { measure } from './index.js'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { browser: { type: 'string', default: 'chromium' }, script: { type: 'string' }, json: { type: 'boolean', default: false } }
})
const [url] = positionals
if (!url) {
  console.error('usage: blood-repaint <url> [--browser chromium|webkit|firefox] [--script steps.js] [--json]')
  process.exit(2)
}

const steps = values.script ? (await import(pathToFileURL(resolve(values.script)).href)).default : undefined
const report = await measure(url, { browser: values.browser, steps }).catch((error) => {
  console.error(error.message.split('\n')[0])
  process.exit(2)
})

if (values.json) {
  console.log(JSON.stringify(report, null, 2))
} else {
  const list = (rows) => rows.map(([cause, n]) => `${cause} ×${n}`).join(', ')
  for (const r of report) {
    console.log(`${r.loop ? 'LOOP ' : ''}${r.name} (${r.seconds.toFixed(1)}s): ${r.frames} frames built, ${r.identical} identical to the one before, ${r.redrawnIdentical} of those drawn anyway`)
    if (r.frames) console.log(`   why: ${list(r.causes)}\n   view step: median ${r.stepMs.median}ms, p95 ${r.stepMs.p95}ms | ${r.shapes} shapes, ${r.labels} labels`)
    if (r.identical) console.log(`   wasted: ${list(r.wasted)}`)
  }
}
process.exit(report.some((r) => r.loop) ? 1 : 0)
