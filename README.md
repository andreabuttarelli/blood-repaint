# same-frame

Canvas apps can burn a core redrawing a picture that did not change. React has tools for wasted
renders; a `<canvas>` is one opaque rectangle to DevTools.

`same-frame` opens your app in a real browser, leaves it idle, moves the mouse, turns the wheel, and
tells you how many frames were drawn, how many were identical to the one before, and what triggered
them. Plain text for people, `--json` for agents and CI.

```sh
npx -p github:andreabuttarelli/same-frame playwright install chromium webkit
npx github:andreabuttarelli/same-frame http://localhost:3000 --browser webkit
```

```
LOOP idle (3.0s): 180 frames drawn, 179 identical to the one before
   why: requestAnimationFrame at chart.js:88 ×180
   wasted: requestAnimationFrame at chart.js:88 ×179
```

Exit code 1 when the page draws more than once a second while idle.

## Your own steps

```js
export default [
  { name: 'open panel', run: async (page) => { await page.click('#panel') } },
  { name: 'panel idle', idle: true, run: (page) => page.waitForTimeout(3000) }
]
```

`same-frame http://localhost:3000 --script steps.js`. `page` is a Playwright page.

## How it works

It wraps the drawing calls (2D canvas, WebGL draws and uploads, WebGPU buffer writes and draws) and
hashes their arguments. Calls made in one synchronous run are one frame.

## Limits

- "Identical" means identical calls, not identical pixels. A shader animated only by the GPU, with no
  upload from the page, is reported as identical. A time uniform makes equal-looking frames differ.
- Drawing done in a Web Worker is not seen.
- Images are compared by URL or type, not by content.

MIT
