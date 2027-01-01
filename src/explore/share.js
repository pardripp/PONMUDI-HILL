// Getting a picture or a clip out of the game. Four places to run, one pair of functions:
//   share(blob, name, text) and save(blob, name) both return a short message to show, or '' when there is nothing to say.
// The Android app has no web sharing, so MainActivity offers window.PonmudiFiles (begin, add, share, save).
const app = () => globalThis.PonmudiFiles;
const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** Hand the file to the Android app in pieces: one long string could be too much for a small phone */
async function send(blob, name) {
  const A = app(), id = A.begin(name, blob.type); if (!id) throw new Error('no room'); const STEP = 768 * 1024; // a multiple of 3, so the pieces join cleanly
  for (let i = 0; i < blob.size; i += STEP) if (!A.add(id, await b64(blob.slice(i, i + STEP)))) throw new Error('no room'); return id;
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

// Saving needs Android 10. On an older phone the share sheet opens instead, and can save it.
export async function save(blob, name) {
  try { if (app()) { const id = await send(blob, name); if (app().save(id)) return 'Saved to your gallery'; return app().share(id, '') ? '' : 'Could not save'; } download(blob, name); return window.desktop ? '' : 'Saved to downloads'; } catch (e) { console.warn('[share]', e); return 'Could not save'; }
}
export async function share(blob, name, text) {
  try {
    if (app()) { return app().share(await send(blob, name), text) ? '' : 'Could not share'; }
    const file = new File([blob], name, { type: blob.type }); if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return ''; }
    if (blob.type.startsWith('image/') && globalThis.ClipboardItem && navigator.clipboard?.write) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(blob) })]); return 'Copied. Paste it in a chat'; } catch { /* no clipboard here */ } }
    download(blob, name); return 'Saved. Share it from your downloads';
  } catch (e) { if (e?.name === 'AbortError') return ''; console.warn('[share]', e); return 'Could not share'; }
}
async function png(blob) { const b = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); b.close(); return new Promise((ok) => c.toBlob(ok, 'image/png')); }
