// What are we running on? Phones and tablets get their own graphics numbers, lighter loading and touch extras.
const q = new URLSearchParams(globalThis.location?.search || ''), nav = globalThis.navigator || {};
export const PHONE = q.has('phone') ? q.get('phone') !== '0' : !globalThis.desktop && !!globalThis.matchMedia?.('(pointer: coarse)').matches;
export const IOS = /iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
/** Inside the Android app: the game files come from the app itself, so no offline cache and no install button */
export const APP = q.get('app') === 'android';
export const INSTALLED = APP || !!(nav.standalone || globalThis.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches);

/** What the current phone graphics allow beyond the usual phone limits. Set by main before anything loads, and on every change.
 *  hd: full-size textures (read once at start), ultra: desktop detail for people and animals near the camera */
export const RICH = { hd: false, ultra: false };

/** Phone chips with room for High: recent flagship Adreno, Mali, Immortalis and Xclipse, and Apple A15 and newer */
export function flagshipPhone(gpu) {
  let m; if ((m = /Adreno[^0-9]*(\d)(\d\d)/i.exec(gpu))) return +m[1] >= 8 || (+m[1] === 7 && +m[2] >= 30);
  if (/Immortalis/i.test(gpu)) return true; if ((m = /Mali-G(\d+)/i.exec(gpu))) return +m[1] >= 715 && +m[1] < 1000;
  if ((m = /Xclipse[^0-9]*(\d+)/i.exec(gpu))) return +m[1] >= 940; return false;
}

/** Phone chips that hold 60 frames a second with shadows and grass. Anything unknown starts on Low and stays smooth. */
export function strongPhone(gpu) {
  let m; if ((m = /Adreno[^0-9]*(\d)(\d\d)/i.exec(gpu))) return +m[1] >= 8 || (+m[1] === 7 && +m[2] >= 20) || (+m[1] === 6 && +m[2] >= 50);
  if ((m = /(?:Mali|Immortalis)-G(\d+)/i.exec(gpu))) return +m[1] >= 710 || [77, 78].includes(+m[1]);
  if (/Xclipse/i.test(gpu)) return true; if (/Apple/i.test(gpu)) return (nav.hardwareConcurrency || 0) >= 6 || screen.width * devicePixelRatio >= 1170; return false;
}

/** Shrink a picture while it is being decoded: a quarter of the memory, and it hardly shows on a small screen */
export async function smallBitmap(url, size) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const blob = await r.blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; let b;
  try { b = await createImageBitmap(blob, { ...o, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' }); if (b.width === size) return b; b.close(); } catch { /* older Safari: no resize here */ }
  return createImageBitmap(blob, o).catch(() => createImageBitmap(blob));
}
