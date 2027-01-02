// The colour of the player's headlamps. Without a choice it is the warm white they always had; a chosen colour
// ('#rrggbb' in state.player.model.lampColour) is brought to the same brightness, so no colour shows more or less of the road.
import { Color } from 'three';

const tone = new Color(), light = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Writes the lamp colour into `out` (a Color). `usual` is the colour and brightness to keep when nothing is chosen */
export function lampColour(player, usual, out) {
  const hex = player?.model?.lampColour; if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return out.copy(usual);
  tone.set(hex); const l = light(tone); return l < 1e-3 ? out.copy(usual) : out.copy(tone).multiplyScalar(Math.min(4, light(usual) / l));
}
