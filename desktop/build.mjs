// Builds the Windows program and its installer: node desktop/build.mjs [win32|linux]
// Needs: npm i @electron/packager @electron/fuses (anywhere above this folder, or set DEPS), NSIS (makensis) and ImageMagick (convert).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const root = path.resolve(import.meta.dirname, '..'), platform = process.argv[2] || 'win32', out = path.resolve(process.env.OUT || path.join(root, '..', 'ponmudi-build')), VERSION = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, ELECTRON = '45.8.3';
const req = createRequire(path.join(process.env.DEPS || root, 'x.js')), use = (n) => import(pathToFileURL(req.resolve(n)).href);
const { packager } = await use('@electron/packager'), { flipFuses, FuseVersion, FuseV1Options: F } = await use('@electron/fuses');
fs.rmSync(path.join(out, 'app'), { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// 1. only what the game needs to run
const stage = path.join(out, 'app'), skip = (p) => /(^|\/)(dev|test|tests|bake|source|node_modules)(\/|$)|\.test\.mjs$|\.md$/.test(p) && !/CREDITS/.test(p);
for (const n of ['index.html', 'src', 'assets', 'data', 'vendor']) fs.cpSync(path.join(root, n), path.join(stage, n), { recursive: true, filter: (s) => !skip(path.relative(root, s)) });
fs.mkdirSync(path.join(stage, 'desktop')); for (const n of ['main.cjs', 'preload.cjs']) fs.copyFileSync(path.join(root, 'desktop', n), path.join(stage, 'desktop', n));
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'ponmudi', productName: 'Ponmudi', version: VERSION, description: 'Drive up 22 hairpins to Ponmudi', author: 'Parthip Binu', main: 'desktop/main.cjs' }));
const html = path.join(stage, 'index.html'); fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace(/<link rel="manifest"[^>]*>\n/, ''));
const icon = path.join(out, 'icon.ico'), side = path.join(out, 'side.bmp'); execFileSync('convert', [path.join(root, 'assets/ui/icon-512.png'), '-define', 'icon:auto-resize=256,128,64,48,32,24,16', icon]);

// 2. the program
const [dir] = await packager({ dir: stage, out, name: 'Ponmudi', platform, arch: 'x64', electronVersion: ELECTRON, overwrite: true, asar: true, prune: false, icon, appVersion: VERSION, buildVersion: VERSION, appCopyright: 'Parthip Binu', ...(process.env.ZIPS && { electronZipDir: process.env.ZIPS }), win32metadata: { CompanyName: 'Parthip Binu', FileDescription: 'Ponmudi', ProductName: 'Ponmudi', InternalName: 'Ponmudi', OriginalFilename: 'Ponmudi.exe' } });
const loc = path.join(dir, 'locales'); for (const f of fs.readdirSync(loc)) if (!/^en-(US|GB)\.pak$/.test(f)) fs.rmSync(path.join(loc, f));
const credits = path.join(dir, 'credits'); fs.mkdirSync(credits); for (const f of fs.readdirSync(path.join(root, 'assets')).filter((x) => /^CREDITS/.test(x))) fs.copyFileSync(path.join(root, 'assets', f), path.join(credits, f.replace('.md', '.txt')));
const exe = path.join(dir, platform === 'win32' ? 'Ponmudi.exe' : 'Ponmudi');
if (!process.env.KEEP_FUSES) await flipFuses(exe, { version: FuseVersion.V1, [F.RunAsNode]: false, [F.EnableNodeOptionsEnvironmentVariable]: false, [F.EnableNodeCliInspectArguments]: false, [F.OnlyLoadAppFromAsar]: true });
console.log('program', dir); if (platform !== 'win32') process.exit(0);

// 3. the installer, with an exact list of files for the uninstaller
const files = [], dirs = []; (function walk(d) { for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { dirs.push(p); walk(p); } else files.push(p); } })('');
const w = (p) => p.replaceAll('/', '\\'); fs.writeFileSync(path.join(out, 'remove.nsh'), files.map((f) => `Delete "$INSTDIR\\${w(f)}"`).concat(dirs.reverse().map((d) => `RMDir "$INSTDIR\\${w(d)}"`)).join('\n') + '\n');
execFileSync('convert', ['-size', '164x314', 'gradient:#174a3a-#0a1a14', '(', path.join(root, 'assets/ui/icon-512.png'), '-resize', '104x104', ')', '-gravity', 'north', '-geometry', '+0+60', '-composite', '-type', 'truecolor', 'BMP3:' + side]);
const setup = path.join(out, 'Ponmudi-Setup.exe'); execFileSync('makensis', ['-V2', `-DVERSION=${VERSION}`, `-DAPP=${dir}`, `-DICON=${icon}`, `-DSIDE=${side}`, `-DREMOVE=${path.join(out, 'remove.nsh')}`, `-DOUT=${setup}`, path.join(root, 'desktop/installer.nsi')], { stdio: 'inherit' });
console.log('installer', setup, (fs.statSync(setup).size / 1e6).toFixed(0) + ' MB');
