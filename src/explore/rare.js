// Rare sightings: about one animal group in fourteen is something special. sim/wildlife.js picks them, the models read `look`.
//   n = how many, scale = size of each one against the usual, look = colour change for createAnimal (i = which one in the group)
export const RARE_CHANCE = 1 / 14;
export const RARE = {
  elephant: { id: 'tusker', name: 'Lone tusker', mal: 'ഒറ്റയാൻ', line: 'The king of the forest walks alone', n: 1, scale: [1.2] },
  tiger: { id: 'cubs', name: 'Tiger with cubs', mal: 'കടുവയും കുട്ടികളും', line: 'Two cubs, learning the road', n: 3, scale: [1, 0.5, 0.52] },
  gaur: { id: 'gaurcalf', name: 'Gaur with a calf', mal: 'കാട്ടുപോത്തും കിടാവും', line: 'Keep well back from the mother', n: 3, scale: [1.08, 1, 0.5] },
  deer: { id: 'whitedeer', name: 'White deer', mal: 'വെള്ളമാൻ', line: 'People talk of it for years', n: 3, scale: [1, 1, 0.95], look: (i) => (i === 0 ? { pale: 0.9, tint: '#fff8ee' } : null) },
  boar: { id: 'piglets', name: 'Piglet parade', mal: 'പന്നിക്കുഞ്ഞുങ്ങൾ', line: 'All in a row behind their mother', n: 4, scale: [1.05, 0.42, 0.72, 0.68] },
  peacock: { id: 'whitepeacock', name: 'White peacock', mal: 'വെള്ള മയിൽ', line: 'A fan like lace', n: 1, scale: [1.05], look: () => ({ pale: 1, tint: '#ffffff' }) },
  tahr: { id: 'tahrkids', name: 'Tahr with kids', mal: 'വരയാടും കുഞ്ഞുങ്ങളും', line: 'Born on the cliffs this winter', n: 4, scale: [1.05, 1, 0.5, 0.55] },
  cow: { id: 'vechur', name: 'Vechur cow', mal: 'വെച്ചൂർ പശു', line: 'The smallest cattle in the world, from Kerala', n: 1, scale: [0.7], look: () => ({ tint: '#c4875a' }) },
};
