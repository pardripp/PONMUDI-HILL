// The settings, saved in this browser. traffic: 'light', 'medium', 'full' or a number 0..1 (share of the full amount).
import { GRAPHICS } from './config.js';
import { SCENE_DEF, sceneOk, tidyScene } from './options.js';
const KEY = 'ponmudi_v2_settings', DEF = { volume: 0.8, steer: 1, graphics: 'auto', traffic: 'full', thumb: 'slide', swap: false, speed: false };
export function createSettings(bus) {
  let v = { ...DEF }; try { v = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* storage blocked */ }
  if (typeof v.volume !== 'number' || !(v.volume >= 0 && v.volume <= 1)) v.volume = DEF.volume;
  if (typeof v.steer !== 'number' || !(v.steer >= 0.5 && v.steer <= 2)) v.steer = DEF.steer;
  if (!GRAPHICS.includes(v.graphics)) v.graphics = DEF.graphics;
  if (!['light', 'medium', 'full'].includes(v.traffic) && !(typeof v.traffic === 'number' && v.traffic >= 0 && v.traffic <= 1)) v.traffic = DEF.traffic;
  if (!['slide', 'arrows', 'tilt'].includes(v.thumb)) v.thumb = DEF.thumb;
  v.swap = v.swap === true; v.speed = v.speed === true; v.scene = tidyScene(v.scene);
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } };
  return {
    get volume() { return v.volume; }, get steer() { return v.steer; }, get graphics() { return v.graphics; }, get traffic() { return v.traffic; }, get thumb() { return v.thumb; }, get swap() { return v.swap; }, get speed() { return v.speed; },
    /** Light, weather and the rest of the surroundings: see options.js. Always complete; change it with setScene. */
    get scene() { return v.scene; },
    setScene(name, value) { if (!sceneOk(name, value) || v.scene[name] === value) return; v.scene = { ...v.scene, [name]: value }; keep(); bus.emit('settings', { key: 'scene', name, value }); },
    resetScene() { for (const k in SCENE_DEF) this.setScene(k, SCENE_DEF[k]); },
    set(k, val) { v[k] = val; keep(); bus.emit('settings', { key: k, value: val }); },
    reset() { for (const k in DEF) this.set(k, DEF[k]); this.resetScene(); },
  };
}
