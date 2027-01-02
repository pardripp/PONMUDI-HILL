// Decides where everything stands. No drawing here: the clearance test runs this file in node.
import { createGround } from './ground.js';
import { plantForest, isTea } from './forest.js';
import { plantUndergrowth } from './undergrowth.js';
import { plantTea } from './tea.js';
import { Sites } from './sites.js';
import { buildVillage, powerLine } from './village.js';
import { buildLandmarks } from './landmarks.js';
import { buildRoadside } from './roadside.js';
import { buildStreet } from './street.js';
import { plantFloor } from './floor.js';
import { buildViewpoints } from './viewpoints.js';

export async function plan(terrain, models, pause = async () => {}) {
  const G = createGround(terrain); Object.assign(G, { planted: [], giants: [], arch: [], rocks: [], isTea: (x, z) => isTea(G, x, z) });
  // Buildings and landmarks first: they reserve their ground, plants fill what is left
  const sites = new Sites(G); buildRoadside(sites, G); await pause(); buildLandmarks(sites, G); await pause(); buildVillage(sites, G); await pause(); powerLine(sites, G); await pause(); buildViewpoints(sites); await pause(); buildStreet(sites, G); await pause();
  const { tea } = await plantTea(G, pause);
  const { lists: trees, far } = await plantForest(G, models, pause);
  const low = await plantUndergrowth(G, pause);
  const floor = await plantFloor(G, trees, pause);
  return { G, sites, trees, far, low, tea, floor };
}
