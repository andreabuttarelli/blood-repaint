import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { measure, scenarios } from './index.js'

const page = (script) => `<!doctype html><canvas width="200" height="100"></canvas><script>const c = document.querySelector('canvas').getContext('2d')\n${script}</script>`
const PAGES = {
  '/still': page("c.fillRect(0, 0, 10, 10)"),
  '/same': page("const draw = () => { c.clearRect(0, 0, 200, 100); c.fillRect(0, 0, 10, 10); requestAnimationFrame(draw) }; draw()"),
  '/moving': page("let x = 0; const draw = () => { c.clearRect(0, 0, 200, 100); c.fillRect(x++ % 190, 0, 10, 10); requestAnimationFrame(draw) }; draw()")
}

test('tells a still page, a wasteful loop and a real animation apart', async (t) => {
  const server = createServer((req, res) => res.setHeader('content-type', 'text/html').end(PAGES[req.url] ?? ''))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const idle = async (path) => (await measure(`http://127.0.0.1:${server.address().port}${path}`, { steps: [scenarios[0]], settle: 500, browser: process.env.BROWSER ?? 'chromium' }))[0]

  const still = await idle('/still')
  assert.equal(still.frames, 0)
  assert.equal(still.loop, false)

  const same = await idle('/same')
  assert.equal(same.loop, true)
  assert.ok(same.identical >= same.frames - 1)
  assert.match(same.causes[0][0], /^requestAnimationFrame at /)

  const moving = await idle('/moving')
  assert.equal(moving.loop, true)
  assert.equal(moving.identical, 0)
})
