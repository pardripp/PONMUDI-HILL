// Ponmudi as a Windows program: one window. Game files are served from inside the package. The only address it may reach is
// the online service named in src/online/service.json; signing in with Google happens in the player's own browser.
const { app, BrowserWindow, protocol, ipcMain, session, screen, powerSaveBlocker, dialog, shell } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..'), HOME = 'ponmudi://game/index.html';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', bin: 'application/octet-stream', mp3: 'audio/mpeg', woff2: 'font/woff2' };

app.setName('Ponmudi'); app.setAppUserModelId('com.parthipbinu.ponmudi');
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics chips: use the fast one
app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'ponmudi', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const PREF = () => path.join(app.getPath('userData'), 'window.json');
const load = () => { try { return JSON.parse(fs.readFileSync(PREF(), 'utf8')); } catch { return {}; } }, save = (v) => { try { fs.writeFileSync(PREF(), JSON.stringify(v)); } catch { /* read-only profile */ } };
let win = null;
const PRIVACY = 'https://pardripp.github.io/PONMUDI-HILL/privacy.html', BACK = 47622; // the port is part of the address that the online service allows
const ONLINE = (() => { try { const u = new URL(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/online/service.json'), 'utf8')).url); return u.protocol === 'https:' ? u.host : null; } catch { return null; } })();
const allowed = (url) => { if (/^(ponmudi|blob|data|devtools):/.test(url)) return true; try { const u = new URL(url); return !!ONLINE && u.host === ONLINE && ['https:', 'wss:'].includes(u.protocol); } catch { return false; } };

/** Opens the sign-in page in the player's browser and waits for it to come back to this computer with a code. null = not finished */
let waiting = null;
function signIn(url) {
  waiting?.(null); let u; try { u = new URL(url); } catch { return null; } if (!ONLINE || u.protocol !== 'https:' || u.host !== ONLINE || u.pathname !== '/auth/v1/authorize') return null;
  return new Promise((ok) => {
    const done = (code) => { if (waiting !== done) return; waiting = null; clearTimeout(t); server.close(); server.closeAllConnections?.(); ok(code); if (code && win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } }, t = setTimeout(() => done(null), 10 * 60000);
    const server = http.createServer((q, r) => { const a = new URL(q.url, `http://127.0.0.1:${BACK}`); if (a.pathname !== '/signin') { r.writeHead(404); return r.end(); } const code = a.searchParams.get('code'); r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }); r.end(`<!doctype html><title>Ponmudi</title><body style="margin:0;display:grid;place-content:center;height:100vh;background:#0f4633;color:#fdf6e4;font:600 22px system-ui;text-align:center">${code ? 'You are signed in. Go back to Ponmudi.' : 'Sign-in was not finished. Go back to Ponmudi and try again.'}`, () => done(code)); });
    waiting = done; server.on('error', () => done(null)); server.listen(BACK, '127.0.0.1', () => shell.openExternal(u.href).catch(() => done(null)));
  });
}

function serve(request) {
  let p; try { p = decodeURIComponent(new URL(request.url).pathname); } catch { return new Response('Bad request', { status: 400 }); }
  const f = path.normalize(path.join(ROOT, p === '/' ? 'index.html' : p)); if (!f.startsWith(ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
  return fs.promises.readFile(f).then((d) => new Response(d, { headers: { 'Content-Type': TYPES[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream' } }), () => new Response('Not found', { status: 404 }));
}

function open() {
  const pref = load(), area = screen.getPrimaryDisplay().workAreaSize, full = pref.fullscreen !== false;
  win = new BrowserWindow({ title: 'Ponmudi', width: Math.min(1600, Math.round(area.width * 0.85)), height: Math.min(900, Math.round(area.height * 0.85)), minWidth: 900, minHeight: 540, fullscreen: full, show: false, backgroundColor: '#0d1a14', autoHideMenuBar: true, icon: path.join(ROOT, 'assets/ui/icon-512.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged } });
  win.removeMenu(); win.once('ready-to-show', () => { win.show(); win.focus(); });
  const tell = (on) => { save({ fullscreen: on }); win.webContents.send('fullscreen', on); }; win.on('enter-full-screen', () => tell(true)); win.on('leave-full-screen', () => tell(false));
  win.webContents.on('before-input-event', (e, k) => { if (k.type !== 'keyDown') return; if (k.key === 'F11' || (k.alt && k.key === 'Enter')) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } else if (k.control && ['r', 'w', '+', '-', '=', '0'].includes(k.key.toLowerCase())) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url === PRIVACY) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', (_, d) => { if (d.reason === 'clean-exit') return; const pick = dialog.showMessageBoxSync({ type: 'error', title: 'Ponmudi', message: 'The game stopped unexpectedly.', detail: 'If this keeps happening, update your graphics driver, or choose Low graphics in Settings.', buttons: ['Restart game', 'Close'] }); if (pick === 0) { app.relaunch(); } app.exit(0); });
  win.on('closed', () => { win = null; }); win.loadURL(HOME + (process.env.PONMUDI_QUERY || ''));
}

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('ponmudi', serve); const s = session.defaultSession;
    s.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !allowed(d.url) }));
    s.setSpellCheckerEnabled(false); s.setPermissionRequestHandler((_, what, cb) => cb(['fullscreen', 'clipboard-sanitized-write'].includes(what)));
    ipcMain.on('quit', () => app.quit()); ipcMain.on('set-fullscreen', (_, on) => win?.setFullScreen(!!on)); ipcMain.handle('is-fullscreen', () => !!win?.isFullScreen()); ipcMain.handle('sign-in', (_, url) => signIn(String(url)));
    powerSaveBlocker.start('prevent-display-sleep'); open();
  });
  app.on('window-all-closed', () => app.quit());
}
