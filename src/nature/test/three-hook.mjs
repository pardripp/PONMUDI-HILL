// Lets node resolve the bare name "three" to the copy in vendor/ (the browser does this with an import map).
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(new URL('../../../vendor/three.module.js', import.meta.url).href)}, shortCircuit: true } : n(s, c); }`));
