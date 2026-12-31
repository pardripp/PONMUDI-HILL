// Photographs every tree with the game's own material (albedo and shade only) into one atlas: columns = kinds, rows = 4 views.
//   node src/nature/bake/impostors.mjs   (needs foliage.webp and trees.bin)
import fs from 'fs'; import { execFileSync } from 'child_process'; import { open, savePng } from './server.mjs';
const tmp = '/tmp/nature-bake', out = new URL('../../../assets/nature/', import.meta.url).pathname; fs.mkdirSync(tmp, { recursive: true });
const { page, close } = await open({ width: 1400, height: 900 });
const r = await page.evaluate(async () => (await import('/v2/src/nature/bake/photograph.js')).photograph()); savePng(r.colour, `${tmp}/imp.png`); savePng(r.alpha, `${tmp}/impa.png`); savePng(r.view, `${tmp}/trees.png`);
fs.writeFileSync(out + 'impostors.json', JSON.stringify(r.sizes)); await close();
execFileSync('python3', ['-c', `
import numpy as np
from PIL import Image, ImageFilter
c=Image.open('${tmp}/imp.png').convert('RGB'); a=Image.open('${tmp}/impa.png').convert('L'); A=np.asarray(a,float)[...,None]/255; acc=np.asarray(c,float)*(A>.35); w=(A>.35).astype(float); res=acc.copy(); rw=w.copy()
for r in (1,2,4,8,16,32,64):
    p=np.asarray(Image.fromarray(np.clip(acc,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)),float); q=np.asarray(Image.fromarray((w[...,0]*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)),float)[...,None]/255; k=np.clip(q*6,0,1)*(1-np.clip(rw,0,1)); res+=p/np.maximum(q,.004)*k; rw+=k
Image.fromarray(np.clip(res/np.maximum(rw,.01),0,255).astype(np.uint8)).save('${out}impostors.webp',quality=88,method=6); a.save('${out}impostors-alpha.webp',quality=85,method=6)`]);
