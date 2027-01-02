// Interface check: opens every screen at every size, takes a picture and measures the boxes.
//   node src/ui/dev/check.mjs [--only 844x390] [--states menu,ride] [--out /tmp/ui] [--use ui,world,vehicles --q high]
// Fails loudly when two boxes on the ride display touch, or when anything is cut off or needs scrolling.
import { spawnSync, execSync } from 'child_process'; import http from 'http'; import fs from 'fs'; import { createRequire } from 'module';
if (!process.env.SHOT_LOCKED) { const r = spawnSync('flock', ['/tmp/ponmudi-shot.lock', 'timeout', '400', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SHOT_LOCKED: '1' } }); process.exit(r.status ?? 1); }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/ui'), port = 5180; fs.mkdirSync(out, { recursive: true });
const up = () => new Promise((r) => http.get(`http://localhost:${port}/index.html`, (x) => { x.resume(); r(true); }).on('error', () => r(false)));
if (!(await up())) { execSync(`PORT=${port} nohup node ${new URL('../../../server.mjs', import.meta.url).pathname} >/tmp/ponmudi-srv.log 2>&1 &`, { shell: '/bin/bash' }); await new Promise((r) => setTimeout(r, 800)); }

const SIZES = [[1366, 768], [1920, 1080], [844, 390, 1], [390, 844, 1], [667, 375, 1], [360, 640, 1], [1024, 600], [1024, 768], [1200, 800]].filter(([w, h]) => !arg('only') || arg('only').split(',').includes(`${w}x${h}`));
const LONGEST = 11, WIDEST = 16; // Ponmudi Tea Factory; Horseshoe Incline has the longest Malayalam
const ride = 'b.emit("cmd:start"); g.ctx.state.countdown=0; g.setMode("ride");';
const STATES = {
  menu: 'b.emit("cmd:home"); g.advance(1); g.draw()',
  countdown: 'b.emit("cmd:start"); g.goto(20)',
  ride: `${ride} g.goto(3000); g.advance(2); g.ctx.state.rideTime=3725; pose(118,.93)`,
  start: `${ride} g.goto(14); pose(0,.1); ui.update(1)`,
  pin: `${ride} g.goto(6500); pose(76,.6); g.ctx.state.rideTime=599; ui.update(1); b.emit("pin", g.ctx.route.pins[${LONGEST - 1}]); ui.update(.01); ui.update(.01)`,
  pin2: `${ride} g.goto(1700); pose(42,.6); ui.update(1); b.emit("pin", g.ctx.route.pins[${WIDEST - 1}]); ui.update(.01); ui.update(.01)`,
  demo: 'b.emit("cmd:demo"); g.goto(900); pose(38,.5); b.emit("pin", g.ctx.route.pins[4]); ui.update(.01); ui.update(.01)',
  stuck: `${ride} g.goto(4000); g.ctx.state.player.speed=0; g.ctx.state.player.surface="grass"; for(let i=0;i<60;i++) ui.update(.1)`,
  wildcard: `${ride} g.goto(3000); pose(64,.6); b.emit('wild',{kind:'elephant',name:'Elephant',mal:'ആന',line:'Give them room. No horn!'}); b.emit('overtake',{streak:4}); ui.update(.01)`,
  busy: `${ride} g.goto(1700); pose(42,.6); ui.update(1); b.emit('wild',{kind:'gaur',name:'Gaur',mal:'കാട്ടുപോത്ത്',line:'Heavier than your car'}); b.emit('close',{gap:.3}); b.emit("pin", g.ctx.route.pins[${WIDEST - 1}]); ui.update(.01); ui.update(.01)`,
  paused: `${ride} g.goto(2500); b.emit("cmd:pause")`,
  settings: `${ride} b.emit("cmd:pause"); [...document.querySelectorAll(".board .btn")].find(x=>x.textContent==="Settings").click()`,
  around: `${ride} b.emit("cmd:pause"); [...document.querySelectorAll(".board .btn")].find(x=>x.textContent==="Settings").click(); document.querySelector('.toaround .btn').click()`,
  aroundeasy: `shut(); document.querySelector('.around .go')?.click(); ${ride} b.emit("cmd:pause"); [...document.querySelectorAll(".board .btn")].find(x=>x.textContent==="Settings").click(); document.querySelector('.toaround .btn').click(); g.ctx.settings.setScene('weather','breezy'); g.ctx.settings.setScene('fog',.6); g.ctx.settings.setScene('seed',4821); document.querySelector('.around .body').scrollTop=9999`,
  easedend: `g.ctx.settings.resetScene(); ${ride} g.ctx.state.result={mode:'climb',vehicle:'ksrtc',eased:true,easedBest:false,coins:623,earned:[['On the road',223]],time:752.4,best:738.1,isBest:false,hits:2,overtakes:14,wild:{},topSpeed:19.4,stars:2}; g.setMode("finished")`,
  arrows: `${ride} g.goto(3000); g.ctx.settings.set('thumb','arrows'); pose(64,.6); b.emit("pin", g.ctx.route.pins[${WIDEST - 1}]); ui.update(.01)`,
  swapped: `g.ctx.settings.set('thumb','slide'); g.ctx.settings.set('swap',true); ${ride} g.goto(3000); pose(118,.93); b.emit('wild',{kind:'gaur',name:'Gaur',mal:'കാട്ടുപോത്ത്',line:'Heavier than your car'}); ui.update(.01)`,
  swapstuck: `${ride} g.goto(4000); g.ctx.state.player.speed=0; g.ctx.state.player.surface="grass"; for(let i=0;i<60;i++) ui.update(.1)`,
  swaparrows: `g.ctx.settings.set('thumb','arrows'); ${ride} g.goto(3000); pose(64,.6)`,
  help: `g.ctx.settings.set('swap',false); g.ctx.settings.set('thumb','slide'); ${ride} b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent==="How to drive").click()`,
  wild: `${ride} localStorage.setItem('ponmudi_v2_wild','{"elephant":3,"deer":5,"peacock":1,"cow":2}'); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Album")).click()`,
  photo: `${ride} g.goto(3192); g.advance(.1); b.emit('cmd:photo'); g.sys.explore.update(.1); g.sys.explore.update(.1)`,
  album2: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Album")).click(); document.querySelector('.beast.met').click()`,
  album3: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Album")).click(); document.getElementById('al-places').click()`,
  album4: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Album")).click(); document.getElementById('al-photos').click()`,
  album5: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Album")).click(); document.getElementById('al-tasks').click()`,
  garage: `shut(); b.emit("cmd:home"); g.ctx.progress.earn({coins:5200}); b.emit('cmd:vehicle','lorry'); g.ctx.rewards.buyUpgrade('ksrtc','engine'); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Garage")).click()`,
  garagepaint: `shut(); b.emit("cmd:home"); b.emit('cmd:vehicle','ksrtc'); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Garage")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent==="Paint").click()`,
  garagelook: `shut(); b.emit("cmd:home"); b.emit('cmd:vehicle','ksrtc'); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Garage")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent==="Details").click(); [...document.querySelectorAll(".ware")].find(x=>x.textContent.includes('Pearl')).click()`,
  garagedirt: `shut(); b.emit("cmd:home"); b.emit('cmd:vehicle','ksrtc'); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Garage")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent==="Details").click(); document.getElementById('dirt-range').value=.7; document.getElementById('dirt-range').dispatchEvent(new Event('input')); document.querySelector('.looks').scrollTop=9999`,
  garagetry: `shut(); b.emit("cmd:home"); b.emit('cmd:vehicle','ksrtc'); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Garage")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent==="Paint").click(); [...document.querySelectorAll(".ware")].find(x=>x.textContent.includes("Kovalam")).click()`,
  garageprize: `shut(); b.emit("cmd:home"); b.emit('cmd:vehicle','ksrtc'); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Garage")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent==="Side panel").click(); [...document.querySelectorAll(".ware")].find(x=>x.textContent.includes("Nilavilakku")).click()`,
  goals: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Goals")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent.startsWith("Today")).click()`,
  goalsweek: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Goals")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent.startsWith("This week")).click()`,
  achievements: `shut(); b.emit("cmd:home"); [...document.querySelectorAll(".corner .btn")].find(x=>x.textContent.startsWith("Goals")).click(); [...document.querySelectorAll(".tabs button")].find(x=>x.textContent.startsWith("Achievements")).click()`,
  locked: `shut(); b.emit("cmd:home"); b.emit('cmd:vehicle','tractor')`,
  toast: `b.emit('cmd:vehicle','ksrtc'); ${ride} g.goto(3000); pose(64,.6); for(let i=0;i<400;i++) ui.update(.05); b.emit('achievement',{name:'Part of the hill',coins:2000}); b.emit('overtake',{streak:4}); ui.update(.01)`,
  menufull: `shut(); b.emit("cmd:home"); g.advance(1); g.draw(); { const c=document.querySelector('.corner'); if(!c.querySelector('.extra6')) { const o=c.firstChild.cloneNode(true); o.classList.add('extra6'); o.childNodes[1].data='Online'; o.lastChild.remove(); c.prepend(o); } g.ctx.progress.earn({coins:20000}); }`, // the button that appears when the online part is switched on
  modes: `document.querySelector('.extra6')?.remove(); shut(); b.emit("cmd:home"); document.querySelector('.modebtn')?.click()`,
  modesload: `shut(); b.emit("cmd:home"); if (g.ctx.modes?.story) { g.ctx.modes.select('delivery'); document.querySelector('.modebtn').click(); g.ctx.modes.select('climb'); }`,
  story: `shut(); b.emit("cmd:home"); const M=g.ctx.modes; if (M?.story) { M.select('story', M.story.chapters[0].id); document.querySelector('.modebtn').click(); document.querySelector('.modes .go').click(); }`,
  modeend: `const M=g.ctx.modes; if (M?.story) { M.select('delivery'); ${ride} g.ctx.state.result={mode:'delivery',vehicle:'ksrtc',earned:[['This ride',310],['On the road',100]],option:'eggs',load:'eggs',cargo:84,score:84,coins:410,time:512.4,best:null,isBest:true,hits:2,overtakes:14,topSpeed:19.4,stars:2}; g.setMode("finished"); M.select('climb'); }`,
  finished: `${ride} g.ctx.state.result={mode:'climb',vehicle:'ksrtc',coins:623,earned:[['On the road',223],['Reached the top',100],['Stars',100],['Goals and levels',200]],time:752.4,best:738.1,isBest:false,hits:2,overtakes:14,wild:{elephant:1,deer:2},topSpeed:19.4,stars:2}; g.setMode("finished")`,
};
const only = arg('states')?.split(',');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const shots = {};
for (const touch of [0, 1]) {
  const list = SIZES.filter((s) => !!s[2] === !!touch); if (!list.length) continue;
  const p = await b.newPage({ viewport: { width: list[0][0], height: list[0][1] }, hasTouch: !!touch, isMobile: !!touch });
  p.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.message); }); p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('console:', m.text().slice(0, 300)); } });
  await p.goto(`http://localhost:${port}/?test=1&q=${arg('q', 'low')}&use=${arg('use', 'ui,explore')}`); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 200000 });
  await p.evaluate(() => { document.getElementById('boot').remove(); localStorage.setItem('ponmudi_v2_best_ksrtc', 498.1); });
  for (const [w, h] of list) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
    for (const name in STATES) {
      if (only && !only.includes(name)) continue;
      const res = await p.evaluate(async (js) => {
        const g = window.__game, ui = g.sys.ui, b = g.ctx.bus, P = g.ctx.state;
        const pose = (kmh, rpm) => { P.player.speed = kmh / 3.6; P.player.rpm = rpm; P.player.gear = 4; for (let i = 0; i < 20; i++) ui.update(0.05); };
        const shut = () => { for (let i = 0; i < 3; i++) [...document.querySelectorAll('.garage footer .leave:not([hidden]), .goals footer .go, .garage footer .go:not(.dear)')].find((e) => e.offsetParent)?.click(); };
        (new Function('g', 'ui', 'b', 'pose', 'shut', js))(g, ui, b, pose, shut); await document.fonts.ready; ui.update(0.001); g.sys.world.render(0);
        await new Promise((r) => setTimeout(r, 1300)); // let the entrances finish
        const W = innerWidth, H = innerHeight, vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility === 'visible' && s.opacity > 0.05 && r.width > 0 && r.height > 0; };
        const boxes = {}, issues = [];
        for (const q of ['.stone', '.rail', '.at', '.flag', '.tray', '.time', '.topright > .btn', '.speed', '.pinboard', '.message', '.steer', '.pedal.brake', '.pedal.gas', '.pedal.horn', '.title', '.corner', '.cloth', '.boost', '.cheer', '.wildcard', '.toast', '.picked', '.pedal.nitro', '.pedal.hand', '.arrows', '.level', '.board', '.count b']) {
          const e = document.querySelector(q); if (e && vis(e)) { const r = e.getBoundingClientRect(); boxes[q] = [r.left, r.top, r.right, r.bottom].map((v) => +v.toFixed(1)); }
        }
        const own = new Set(['.rail|.at', '.rail|.flag']); const k = Object.keys(boxes);
        if (!boxes['.board']) for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const A = boxes[k[i]], B = boxes[k[j]]; if (own.has(`${k[i]}|${k[j]}`)) continue; if (A[0] < B[2] - .5 && B[0] < A[2] - .5 && A[1] < B[3] - .5 && B[1] < A[3] - .5) issues.push(`OVERLAP ${k[i]} ${k[j]}`); }
        for (const q of k) { const r = boxes[q]; if (r[0] < -.5 || r[1] < -.5 || r[2] > W + .5 || r[3] > H + .5) issues.push(`OUTSIDE ${q} ${r}`); }
        // clipped or scrolling text and boxes, and tap targets that are too small
        for (const e of document.querySelectorAll('#ui *')) {
          if (!vis(e) || e.closest('svg')) continue; const s = getComputedStyle(e);
          if (!e.matches('.cards, .wares, .goals .body, .goals-list, .album .body, .around .body, .looks, .scene, .scene svg') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && s.overflow !== 'visible' && s.display !== 'inline') issues.push(`CLIPPED ${e.className || e.tagName} ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`);
          if (e.matches('button:not(.face), .pinboard strong, .pinboard .ml, .message span') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) issues.push(`TEXT CUT ${e.textContent.slice(0, 30)}`);
          if (e.matches('button, .seg label') && (e.getBoundingClientRect().height < 39.5)) issues.push(`SMALL TARGET ${e.textContent.slice(0, 20)} ${e.getBoundingClientRect().height}`);
          if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(s.fontSize) < 12 && parseFloat(s.fontSize) > 0) issues.push(`TINY TEXT ${e.textContent.slice(0, 20)} ${s.fontSize}`);
        }
        return { boxes, issues };
      }, STATES[name]);
      const f = `${out}/${w}x${h}-${name}.png`; await p.screenshot({ path: f }); (shots[`${w}x${h}`] ||= []).push(f);
      if (res.issues.length) { bad += res.issues.length; console.log(`${w}x${h} ${name}:\n   ${[...new Set(res.issues)].join('\n   ')}`); }
    }
  }
  await p.close();
}
await b.close();
for (const k in shots) if (shots[k].length > 1) { const tall = +k.split('x')[1] > +k.split('x')[0], c = tall ? 6 : 3; execSync(`montage ${shots[k].join(' ')} -tile ${c}x -geometry ${tall ? 330 : 660}x+6+6 ${out}/sheet-${k}.jpg`); }
console.log(bad ? `${bad} problems` : 'all screens clean'); process.exit(bad ? 1 : 0);
