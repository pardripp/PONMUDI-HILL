// The settings, saved in this browser. traffic: 'light', 'medium', 'full' or a number 0..1 (share of the full amount).
// trafficSeed: a whole number. 0 is the usual traffic; any other gives its own mix of vehicles, colours and loads, the same every time.
import { GRAPHICS } from './config.js';
const KEY = 'ponmudi_v2_settings', DEF = { volume: 0.8, steer: 1, graphics: 'auto', traffic: 'full', trafficSeed: 0, thumb: 'slide', swap: false };
export function createSettings(bus) {
  let v = { ...DEF }; try { v = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* storage blocked */ }
  if (typeof v.volume !== 'number' || !(v.volume >= 0 && v.volume <= 1)) v.volume = DEF.volume;
  if (typeof v.steer !== 'number' || !(v.steer >= 0.5 && v.steer <= 2)) v.steer = DEF.steer;
  if (!GRAPHICS.includes(v.graphics)) v.graphics = DEF.graphics;
  if (!Number.isInteger(v.trafficSeed) || v.trafficSeed < 0) v.trafficSeed = 0;
  if (!['light', 'medium', 'full'].includes(v.traffic) && !(typeof v.traffic === 'number' && v.traffic >= 0 && v.traffic <= 1)) v.traffic = DEF.traffic;
  if (!['slide', 'arrows', 'tilt'].includes(v.thumb)) v.thumb = DEF.thumb;
  v.swap = v.swap === true;
  return {
    get volume() { return v.volume; }, get steer() { return v.steer; }, get graphics() { return v.graphics; }, get traffic() { return v.traffic; }, get trafficSeed() { return v.trafficSeed; }, get thumb() { return v.thumb; }, get swap() { return v.swap; },
    set(k, val) { v[k] = val; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } bus.emit('settings', { key: k, value: val }); },
    reset() { for (const k in DEF) this.set(k, DEF[k]); },
  };
}
