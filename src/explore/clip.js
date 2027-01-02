// A short video from the game's own picture: each frame is copied with a caption into a small canvas, which the browser records.
import { loadFaces } from './frames.js';

export const CLIP = 12; // seconds
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const pickType = () => TYPES.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
let can = null;
export const canClip = () => (can ??= typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream && !!pickType());

/** canvas = the game's picture. sound = { stream, stop } or nothing */
export async function createClip({ canvas, story, sound }) {
  await loadFaces(); const W = story ? 720 : 1280, H = story ? 1280 : 720, out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d', { alpha: false }); g.fillStyle = '#0a1f18'; g.fillRect(0, 0, W, H);
  const stream = out.captureStream(30); for (const a of sound?.stream.getAudioTracks() || []) stream.addTrack(a);
  const type = pickType(), parts = [], rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6, audioBitsPerSecond: 128e3 }); let failed = null, begun = false; const free = () => { stream.getVideoTracks().forEach((t) => t.stop()); sound?.stop(); };
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; rec.onerror = (e) => { failed = e.error || new Error('recorder'); };
  return {
    /** c = the part of the screen to copy, in CSS pixels */
    frame(c, { title, line }) {
      const k = canvas.width / innerWidth; g.drawImage(canvas, c.x * k, c.y * k, c.w * k, c.h * k, 0, 0, W, H);
      const u = Math.min(W, H) / 100, y = H - 15 * u, shade = g.createLinearGradient(0, y - 6 * u, 0, H); shade.addColorStop(0, 'rgba(6,24,18,0)'); shade.addColorStop(1, 'rgba(6,24,18,.82)'); g.fillStyle = shade; g.fillRect(0, y - 6 * u, W, H - y + 6 * u); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.fillStyle = '#fdf6e4'; g.font = `400 ${6.4 * u}px Shrikhand, serif`; g.fillText('Ponmudi', 5 * u, H - 9.3 * u); const x = 5 * u + g.measureText('Ponmudi').width; g.fillStyle = '#e8b94a'; g.font = `700 ${4.2 * u}px 'Anek Malayalam', sans-serif`; g.fillText('പൊന്മുടി', x + 2.4 * u, H - 9.3 * u); g.fillStyle = '#fdf6e4'; g.font = `600 ${3.5 * u}px 'Anek Malayalam', sans-serif`; g.fillText(`${title} · ${line}`, 5 * u, H - 4.3 * u, W - 10 * u);
      if (rec.state === 'inactive' && !begun) { begun = true; rec.start(1000); } // with the first picture, so the clip never opens on an empty frame
    },
    stop() { return new Promise((ok, no) => { rec.onstop = () => { free(); if (failed) no(failed); else ok(new Blob(parts, { type: type.split(';')[0] })); }; if (rec.state === 'inactive') rec.onstop(); else rec.stop(); }); },
    /** A small still for the album */
    thumb() { const s = document.createElement('canvas'), k = 420 / Math.max(W, H); s.width = Math.round(W * k); s.height = Math.round(H * k); s.getContext('2d').drawImage(out, 0, 0, s.width, s.height); return new Promise((ok) => s.toBlob(ok, 'image/jpeg', 0.82)); },
    cancel() { rec.onstop = free; if (rec.state !== 'inactive') rec.stop(); else free(); },
  };
}
