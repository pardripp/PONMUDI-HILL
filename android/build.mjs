// Builds the Android app: node android/build.mjs
//   Ponmudi.apk   to install on a phone directly
//   Ponmudi.aab   to upload to Google Play (an app bundle; Google makes each phone's download from it)
// Needs Node 20+ and a JDK 17 or newer (java, javac, jar, keytool). No Android Studio or Android SDK: the few build tools
// come from Maven Central and GitHub the first time and are checked against the hashes below.
//   OUT=folder            where to build (default ../ponmudi-android-build)
//   PONMUDI_KEYSTORE=file PONMUDI_KEYSTORE_PASS=file   the signing key and a file holding its password. Keep both private and
//                         reuse them: phones only install an update that is signed with the same key. Without them a new key is
//                         made in OUT.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
const root = path.resolve(import.meta.dirname, '..'), here = path.join(root, 'android'), out = path.resolve(process.env.OUT || path.join(root, '..', 'ponmudi-android-build'));
const VERSION = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, [maj, min, pat] = VERSION.split('.').map(Number), CODE = maj * 10000 + min * 100 + pat;
const MIN_SDK = 24, TARGET_SDK = 36; // runs on Android 7.0 and newer, made for Android 16 as Google Play asks
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...o });
const M = 'https://repo.maven.apache.org/maven2/';
const TOOLS = {
  apktool: { url: M + 'org/apktool/apktool-lib/3.1.0/apktool-lib-3.1.0.jar', sha256: '8a16887f15e9fc4325f2c4ae43abf28662d19e9339286fe3c050e741d448b225' }, // aapt2 and the Android framework resources
  dx: { url: M + 'com/google/android/tools/dx/1.7/dx-1.7.jar', sha256: '923302e666d76e126e4cdf7129318532b258b1a66e435b92ccc29e91a60357bf' },
  apksig: { url: M + 'com/android/tools/build/apksig/2.3.0/apksig-2.3.0.jar', sha256: '9637078c0016244e4be0941836295365a7e2e5b164c59cb7885783c40460bfee' },
  android: { url: M + 'org/robolectric/android-all/15-robolectric-14663667-2/android-all-15-robolectric-14663667-2.jar', sha256: '34ffc4b2ab328bb255d5e4752a20d50f815a739dbe4340b6819057b2f56cc132' }, // Android's classes, to compile against
  bundletool: { url: 'https://github.com/google/bundletool/releases/download/1.18.1/bundletool-all-1.18.1.jar', sha256: '675786493983787ffa11550bdb7c0715679a44e1643f3ff980a529e9c822595c' }, // makes and checks the .aab
};

// 1. tools, downloaded once and checked
const tools = path.join(out, 'tools'); fs.mkdirSync(tools, { recursive: true });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
for (const [name, t] of Object.entries(TOOLS)) {
  const f = path.join(tools, name + '.jar'); if (fs.existsSync(f) && sha(f) === t.sha256) continue;
  console.log('downloading', path.basename(t.url)); const r = await fetch(t.url); if (!r.ok) throw new Error(`${t.url}: ${r.status}`);
  fs.writeFileSync(f + '.part', Buffer.from(await r.arrayBuffer())); if (sha(f + '.part') !== t.sha256) throw new Error(`${name}: download does not match its hash`); fs.renameSync(f + '.part', f);
}
const os = { win32: 'windows', darwin: 'macosx' }[process.platform] || 'linux', aaptName = `prebuilt/${os}/aapt2${os === 'windows' ? '.exe' : ''}`;
const aapt2 = path.join(tools, aaptName), framework = path.join(tools, 'prebuilt/android-framework.jar');
if (!fs.existsSync(aapt2) || !fs.existsSync(framework)) { run('jar', ['xf', path.join(tools, 'apktool.jar'), aaptName, 'prebuilt/android-framework.jar'], { cwd: tools }); if (os !== 'windows') fs.chmodSync(aapt2, 0o755); }

// 2. the game files, as in the Windows program
const work = path.join(out, 'work'); fs.rmSync(work, { recursive: true, force: true }); const www = path.join(work, 'assets', 'www');
const skip = (p) => /(^|[\\/])(dev|test|tests|bake|source|node_modules)([\\/]|$)|\.test\.mjs$|\.md$/.test(p) && !/CREDITS/.test(p);
for (const n of ['index.html', 'src', 'assets', 'data', 'vendor']) fs.cpSync(path.join(root, n), path.join(www, n), { recursive: true, filter: (s) => !skip(path.relative(root, s)) });
const html = path.join(www, 'index.html'); fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace(/<link rel="manifest"[^>]*>\n/, ''));

// 3. icons and resources
const res = path.join(work, 'res'); fs.cpSync(path.join(here, 'res'), res, { recursive: true });
for (const [dir, file, name] of [['mipmap-xxxhdpi', 'icon-192.png', 'ic_launcher.png'], ['drawable-nodpi', 'icon-maskable-512.png', 'ic_foreground.png']]) { fs.mkdirSync(path.join(res, dir), { recursive: true }); fs.copyFileSync(path.join(root, 'assets/ui', file), path.join(res, dir, name)); }
run(aapt2, ['compile', '--dir', res, '-o', path.join(work, 'res.zip')]);
const linked = path.join(work, 'linked.apk'), proto = path.join(work, 'proto.apk'); // the same app twice: as phones read it, and as bundles store it
for (const [file, ...extra] of [[linked], [proto, '--proto-format']]) run(aapt2, ['link', ...extra, '-o', file, '-I', framework, '--manifest', path.join(here, 'AndroidManifest.xml'), '--min-sdk-version', String(MIN_SDK), '--target-sdk-version', String(TARGET_SDK),
  '--version-code', String(CODE), '--version-name', VERSION, '-A', path.join(work, 'assets'), ...['webp', 'png', 'jpg', 'mp3', 'woff2'].flatMap((e) => ['-0', e]), path.join(work, 'res.zip')]);

// 4. the app's code: Java 8 class files, turned into Android's format (this dx reads Java 6 class files; the code uses nothing newer, so only the version number changes)
const classes = path.join(work, 'classes'), android = path.join(tools, 'android.jar');
const java = path.join(here, 'src/com/parthipbinu/ponmudi'); run('javac', ['--release', '8', '-nowarn', '-Xlint:-options', '-cp', android, '-d', classes, ...fs.readdirSync(java).filter((f) => f.endsWith('.java')).map((f) => path.join(java, f))]);
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.class')) { const b = fs.readFileSync(p); if (b.readUInt16BE(6) > 50) { b.writeUInt16BE(50, 6); fs.writeFileSync(p, b); } } } })(classes);
const dex = path.join(work, 'classes.dex'); run('java', ['-cp', path.join(tools, 'dx.jar'), 'com.android.dx.command.Main', '--dex', `--output=${dex}`, classes]);

// 5. sign (this apksig reads a few of the JDK's inner security classes, hence the --add-exports)
let ks = process.env.PONMUDI_KEYSTORE, pass = process.env.PONMUDI_KEYSTORE_PASS;
if (!ks || !pass) {
  ks = path.join(out, 'ponmudi-release.p12'); pass = path.join(out, 'ponmudi-release.pass');
  if (!fs.existsSync(ks)) {
    fs.writeFileSync(pass, crypto.randomBytes(18).toString('base64url') + '\n', { mode: 0o600 });
    run('keytool', ['-genkeypair', '-keystore', ks, '-storetype', 'PKCS12', '-storepass', fs.readFileSync(pass, 'utf8').trim(), '-alias', 'ponmudi', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Parthip Binu, O=Ponmudi']);
    console.log('made a new signing key:', ks, '(keep it and its .pass file: updates must be signed with the same key)');
  }
}
const apk = path.join(out, 'Ponmudi.apk');
run('java', [...['x509', 'util'].map((p) => `--add-exports=java.base/sun.security.${p}=ALL-UNNAMED`), '-cp', path.join(tools, 'apksig.jar'), path.join(here, 'Pack.java'), linked, dex, apk, ks, pass, String(MIN_SDK)]);
console.log('app', apk, (fs.statSync(apk).size / 1e6).toFixed(0) + ' MB', 'version', VERSION, `(${CODE})`);

// 6. the bundle for Google Play: one module holding the same files in the bundle's folder layout, signed with the same key
const mod = path.join(work, 'base'), zip = path.join(work, 'base.zip'), aab = path.join(out, 'Ponmudi.aab'), bundletool = path.join(tools, 'bundletool.jar'), config = path.join(work, 'bundle.json');
fs.mkdirSync(path.join(mod, 'dex'), { recursive: true }); fs.mkdirSync(path.join(mod, 'manifest')); run('jar', ['xf', proto], { cwd: mod });
fs.renameSync(path.join(mod, 'AndroidManifest.xml'), path.join(mod, 'manifest', 'AndroidManifest.xml')); fs.copyFileSync(dex, path.join(mod, 'dex', 'classes.dex'));
run('jar', ['cfM', zip, '-C', mod, '.']); fs.rmSync(aab, { force: true });
fs.writeFileSync(config, JSON.stringify({ compression: { uncompressedGlob: ['webp', 'png', 'jpg', 'mp3', 'woff2'].map((e) => `assets/**.${e}`) } }));
run('java', ['-jar', bundletool, 'build-bundle', `--modules=${zip}`, `--output=${aab}`, `--config=${config}`]);
run('jarsigner', ['-keystore', ks, '-storetype', 'PKCS12', '-storepass:file', pass, '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', aab, 'ponmudi'], { stdio: ['ignore', 'ignore', 'inherit'] });
run('java', ['-jar', bundletool, 'validate', `--bundle=${aab}`], { stdio: ['ignore', 'ignore', 'inherit'] });
console.log('bundle', aab, (fs.statSync(aab).size / 1e6).toFixed(0) + ' MB', 'target Android API', TARGET_SDK);
