export default function probe() {
  const log = (window.__bloodRepaint = { frames: [] })
  const EVENTS = ['wake', 'tick', 'resize', 'move', 'down', 'up', 'scroll', 'key', 'text', 'menu', 'quit', 'hotkey', 'blur', 'focus', 'mods', 'preedit', 'commit', 'a11yAction']
  const PLANES = [['quads', 'count', 80], ['tris', 'triCount', 64], ['icons', 'iconCount', 48], ['glyphs', 'glyphCount', 32], ['strokes', 'strokeCount', 64], ['images', 'imageCount', 64], ['clips', 'clipCount', 32]]
  const encoder = new TextEncoder()
  let outside = ''
  let draws = 0
  let last = null

  const mix = (hash, bytes) => {
    for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 16777619)
    return hash
  }
  const viewOf = (view, length) => new Uint8Array(view.buffer, view.byteOffset, Math.min(length, view.byteLength))
  const fingerprint = (frame) => {
    let hash = 2166136261
    for (const [plane, count, stride] of PLANES) if (frame[plane]) hash = mix(hash, viewOf(frame[plane], (frame[count] || 0) * stride))
    for (const [plane, size] of [['text', 'textBytes'], ['names', 'nameBytes']]) if (ArrayBuffer.isView(frame[plane])) hash = mix(hash, viewOf(frame[plane], frame[size] || 0))
    return mix(hash, encoder.encode(JSON.stringify([frame.runs, frame.surfaces, frame.controls], (_, v) => (typeof v === 'bigint' ? String(v) : v))))
  }

  let close = () => {}
  window.__bloodFrame = (frame, type, ms) => {
    close()
    const print = fingerprint(frame)
    const event = EVENTS[type] ?? `event ${type}`
    const entry = { cause: (type === 0 || type === 1) && outside ? `${event} after ${outside}` : event, ms, same: print === last, shapes: frame.count, labels: frame.runs?.length ?? 0, drawn: false }
    last = print
    log.frames.push(entry)
    const before = draws
    const settle = () => {
      entry.drawn = draws > before
      close = () => {}
    }
    close = settle
    queueMicrotask(() => { if (close === settle) settle() })
  }

  const counted = (proto, name) => {
    const original = proto?.[name]
    if (!original) return
    proto[name] = function (...args) {
      draws++
      return original.apply(this, args)
    }
  }
  counted(window.GPUQueue?.prototype, 'submit')
  counted(window.CanvasRenderingContext2D?.prototype, 'clearRect')

  const where = () => (new Error().stack ?? '').split('\n').filter((l) => /:\d+:\d+/.test(l))[2]?.match(/([^/@( ]+:\d+):\d+/)?.[1] ?? 'unknown'
  for (const name of ['setTimeout', 'setInterval', 'requestAnimationFrame']) {
    const original = window[name].bind(window)
    window[name] = (run, ...rest) => {
      if (typeof run !== 'function') return original(run, ...rest)
      const label = `${name}${name === 'requestAnimationFrame' ? '' : ` ${rest[0] ?? 0}ms`} at ${where()}`
      return original((...args) => {
        outside = label
        run(...args)
      }, ...rest)
    }
  }
  addEventListener('message', (e) => { outside = `postMessage ${e.data?.type ?? e.data?.kind ?? ''}`.trim() }, true)
  const Socket = window.WebSocket
  if (!Socket) return
  window.WebSocket = class extends Socket {
    constructor(...args) {
      super(...args)
      this.addEventListener('message', (e) => {
        let kind = ''
        try { const data = JSON.parse(e.data); kind = data.type ?? data.kind ?? '' } catch {}
        outside = `websocket ${kind}`.trim()
      })
    }
  }
}
