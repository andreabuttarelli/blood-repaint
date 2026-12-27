import * as playwright from 'playwright'
import probe from './probe.js'

const IDLE_FRAMES_PER_SECOND = 1
const STEPS = 60
const STEP_MS = 16
const VIEW = { width: 1280, height: 800 }
const STEP = /frame = ui\.step\(now, type, mods, a, b\)/
const HOOKED = 'const stepStart = performance.now(); frame = ui.step(now, type, mods, a, b); globalThis.__bloodFrame?.(frame, type, performance.now() - stepStart)'
const center = { x: VIEW.width / 2, y: VIEW.height / 2 }

const repeat = async (page, step) => {
  for (let i = 0; i < STEPS; i++) {
    await step(i)
    await page.waitForTimeout(STEP_MS)
  }
}

export const scenarios = [
  { name: 'idle', idle: true, run: (page) => page.waitForTimeout(3000) },
  { name: 'hover', run: (page) => repeat(page, (i) => page.mouse.move(center.x + ((i * 17) % 300) - 150, center.y + ((i * 11) % 200) - 100)) },
  { name: 'wheel', run: async (page) => { await page.mouse.move(center.x, center.y); await repeat(page, (i) => page.mouse.wheel(0, i % 20 < 10 ? 40 : -40)) } }
]

const count = (list) => Object.entries(list.reduce((all, { cause }) => ({ ...all, [cause]: (all[cause] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 5)

export async function measure(url, { browser = 'chromium', steps = scenarios, settle = 3000, launch = {} } = {}) {
  const instance = await playwright[browser].launch(launch)
  try {
    const context = await instance.newContext({ viewport: VIEW })
    await context.addInitScript(probe)
    let hooked = false
    await context.route(/\/host\.js(\?|$)/, async (route) => {
      const response = await route.fetch()
      const source = await response.text()
      hooked ||= STEP.test(source)
      await route.fulfill({ response, body: source.replace(STEP, HOOKED) })
    })
    const page = await context.newPage()
    await page.goto(url)
    await page.waitForTimeout(settle)
    if (!hooked) throw new Error('not a Blood web app: no host.js with the expected frame step was loaded')

    const report = []
    for (const scenario of steps) {
      await Promise.all(page.frames().map((f) => f.evaluate(() => { if (window.__bloodRepaint) window.__bloodRepaint.frames = [] }).catch(() => {})))
      const began = Date.now()
      await scenario.run(page)
      const seconds = (Date.now() - began) / 1000
      const drawn = []
      for (const frame of page.frames()) drawn.push(...(await frame.evaluate(() => window.__bloodRepaint?.frames ?? []).catch(() => [])))
      const same = drawn.filter((f) => f.same)
      const times = drawn.map((f) => f.ms).sort((a, b) => a - b)
      const at = (share) => Number((times[Math.floor(times.length * share)] ?? 0).toFixed(1))
      const last = drawn.at(-1)
      report.push({ name: scenario.name, seconds, frames: drawn.length, identical: same.length, redrawnIdentical: same.filter((f) => f.drawn).length, stepMs: { median: at(0.5), p95: at(0.95) }, shapes: last?.shapes ?? 0, labels: last?.labels ?? 0, loop: Boolean(scenario.idle) && drawn.length / seconds > IDLE_FRAMES_PER_SECOND, causes: count(drawn), wasted: count(same) })
    }
    return report
  } finally {
    await instance.close()
  }
}
