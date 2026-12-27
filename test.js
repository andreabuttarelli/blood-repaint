import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { measure, scenarios } from './index.js'

const host = (next) => `const canvas = document.querySelector('canvas').getContext('2d')
let x = 0
const ui = { step: () => ({ count: 1, quads: new Uint8Array(80).fill(${next}), runs: [], wakeup: {} }) }
let last = ''
function send(type = 0, mods = 0, a = 0, b = 0, now = performance.now()) {
  let frame
  frame = ui.step(now, type, mods, a, b)
  const print = frame.quads.join()
  if (location.pathname !== '/skips/' || print !== last) canvas.clearRect(0, 0, 1, 1)
  last = print
  if (location.pathname !== '/still/') requestAnimationFrame(() => send())
}
send()`

const APPS = { '/still/': '0', '/same/': '0', '/skips/': '0', '/moving/': 'x++ % 250' }

test('tells a still app, a wasteful loop and a real animation apart', async (t) => {
  const server = createServer((req, res) => {
    const [path, file] = [req.url.replace(/host\.js$/, ''), req.url.endsWith('host.js')]
    res.setHeader('content-type', file ? 'text/javascript' : 'text/html')
    res.end(file ? host(APPS[path]) : '<!doctype html><canvas></canvas><script type="module" src="host.js"></script>')
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const idle = async (path) => (await measure(`http://127.0.0.1:${server.address().port}${path}`, { steps: [scenarios[0]], settle: 500, browser: process.env.BROWSER ?? 'chromium' }))[0]

  const still = await idle('/still/')
  assert.equal(still.frames, 0)
  assert.equal(still.loop, false)

  const same = await idle('/same/')
  assert.equal(same.loop, true)
  assert.ok(same.identical >= same.frames - 1)
  assert.ok(same.redrawnIdentical >= same.identical - 1)
  assert.match(same.causes[0][0], /^wake after requestAnimationFrame at host\.js:/)

  const skips = await idle('/skips/')
  assert.equal(skips.redrawnIdentical, 0)

  const moving = await idle('/moving/')
  assert.equal(moving.identical, 0)
})
