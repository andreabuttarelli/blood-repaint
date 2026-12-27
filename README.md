# blood-repaint

![blood-repaint, a repaint profiler for Blood web apps](cover.png)

For Blood web apps. Blood rebuilds the whole view on every
step, so there is no per-component rebuild to count. What can be counted is the frame: was it built,
did it change, was it drawn, and what woke it.

`blood-repaint` opens your app in a real browser, leaves it idle, moves the mouse, turns the wheel and
reports exactly that. Nothing in your app changes: the hook is added to `host.js` as the browser
loads it. Plain text for people, `--json` for agents and CI.

```sh
npx -p github:andreabuttarelli/blood-repaint playwright install chromium webkit
npx github:andreabuttarelli/blood-repaint http://localhost:8080 --browser webkit
```

```
LOOP idle (3.0s): 180 frames built, 179 identical to the one before, 179 of those drawn anyway
   why: wake after requestAnimationFrame at host.js:999 ×180
   view step: median 1.2ms, p95 3ms | 48 shapes, 24 labels
```

Exit code 1 when the app builds more than one frame a second while idle.

## Your own steps

```js
export default [
  { name: 'open panel', run: async (page) => { await page.mouse.click(880, 660) } },
  { name: 'panel idle', idle: true, run: (page) => page.waitForTimeout(3000) }
]
```

`blood-repaint http://localhost:8080 --script steps.js`. `page` is a Playwright page.

## Limits

- Written against the web host of Blood 0.0.23. If the frame step in `host.js` changes, it says so
  instead of reporting nothing.
- "Identical" compares the frame Blood built, not screen pixels. An image that loads later, under an
  unchanged frame, counts as identical.
- It says which frames are wasted, not which view function drew what.
- The bundled test uses a stand-in host, not a Blood build.

## Where it comes from

Built while rewriting [Feega](https://www.feega.app), design in your codebase, in Blood. There it
found that almost every frame redrawn on hover was identical to the one before.

MIT
