# P0-01 — Electron + Vite + React + TS scaffold, hardened window

## Algorithm
1. electron-vite builds main, preload (CommonJS, needed for the sandbox) and renderer.
2. Window: contextIsolation on, sandbox on, nodeIntegration off.
3. Block window.open and in-page navigation.
4. Main blocks every web request that isn't file:, map:, data:, blob: or the dev server, so the app stays offline.

## Files changed
| File | Change |
|---|---|
| `package.json` | scripts: dev / build / test / typecheck |
| `electron.vite.config.ts` | 3 build targets |
| `src/main/index.ts` | window + request filter |
| `src/preload/index.ts` | window.api bridge |

## Key function
```ts
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}
```
`src/main/index.ts:24`

## How to debug
- The app opens a blank screen → check `out/preload/index.js` exists and starts with `require("electron")`.
- A request is blocked unexpectedly → log `d.url` in the `onBeforeRequest` handler.
