export default function probe() {
  const log = (window.__sameFrame = { frames: [] })
  const encoder = new TextEncoder()
  let cause = 'script start'
  let ops = 0
  let hash = 2166136261
  let last = null

  const bytes = (data) => {
    for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data[i], 16777619)
  }
  const describe = (value) => {
    if (ArrayBuffer.isView(value)) return bytes(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
    if (value instanceof ArrayBuffer) return bytes(new Uint8Array(value))
    if (value && typeof value === 'object') return bytes(encoder.encode(value.src ?? value.label ?? value.constructor?.name ?? 'object'))
    bytes(encoder.encode(String(value)))
  }

  const flush = () => {
    const key = `${ops}:${hash}`
    log.frames.push({ cause, same: key === last, ops })
    last = key
    ops = 0
    hash = 2166136261
  }
  const record = (name, args, state) => {
    if (ops === 0) queueMicrotask(flush)
    ops++
    describe(name)
    for (const arg of args) describe(arg)
    if (state) for (const value of state) describe(value)
  }

  const wrap = (proto, names, state) => {
    for (const name of names) {
      const original = proto?.[name]
      if (!original) continue
      proto[name] = function (...args) {
        record(name, args, state?.(this))
        return original.apply(this, args)
      }
    }
  }

  const paint = (ctx) => {
    const m = ctx.getTransform()
    return [ctx.fillStyle, ctx.strokeStyle, ctx.font, ctx.globalAlpha, ctx.lineWidth, `${m.a},${m.b},${m.c},${m.d},${m.e},${m.f}`]
  }
  const draws2d = ['fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'fill', 'stroke', 'putImageData']
  const paths = ['moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'bezierCurveTo', 'quadraticCurveTo']
  for (const type of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D']) {
    wrap(window[type]?.prototype, draws2d, paint)
    wrap(window[type]?.prototype, paths)
  }
  for (const type of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
    const proto = window[type]?.prototype
    if (!proto) continue
    const names = Object.getOwnPropertyNames(proto).filter((n) => /^(draw|uniform|bufferData|bufferSubData|texImage|texSubImage|clear$)/.test(n) && typeof Object.getOwnPropertyDescriptor(proto, n).value === 'function')
    wrap(proto, names)
  }
  wrap(window.GPUQueue?.prototype, ['writeBuffer', 'writeTexture', 'copyExternalImageToTexture'])
  wrap(window.GPURenderPassEncoder?.prototype, ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect'])

  const where = () => (new Error().stack ?? '').split('\n').map((l) => l.trim()).filter((l) => /:\d+:\d+/.test(l))[2]?.match(/([^/@( ]+:\d+):\d+/)?.[1] ?? 'unknown'
  for (const name of ['setTimeout', 'setInterval', 'requestAnimationFrame']) {
    const original = window[name].bind(window)
    window[name] = (run, ...rest) => {
      if (typeof run !== 'function') return original(run, ...rest)
      const label = `${name}${name === 'requestAnimationFrame' ? '' : ` ${rest[0] ?? 0}ms`} at ${where()}`
      return original((...args) => {
        cause = label
        run(...args)
      }, ...rest)
    }
  }
  for (const type of ['wheel', 'scroll', 'pointermove', 'pointerdown', 'pointerup', 'keydown', 'input', 'resize']) {
    addEventListener(type, () => { cause = `event ${type}` }, true)
  }
  addEventListener('message', (e) => { cause = `postMessage ${e.data?.type ?? e.data?.kind ?? ''}`.trim() }, true)
  if (window.WebSocket) {
    const Socket = window.WebSocket
    window.WebSocket = class extends Socket {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', (e) => {
          let kind = ''
          try { const data = JSON.parse(e.data); kind = data.type ?? data.kind ?? '' } catch {}
          cause = `websocket ${kind}`.trim()
        })
      }
    }
  }
}
