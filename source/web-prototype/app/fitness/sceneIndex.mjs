import { patterns } from "../../scripts/technique/patterns.mjs";
import videoIDs from "./capture/videoIds.json" with { type: "json" };
import recordedIDs from "./capture/opticalIds.json" with { type: "json" };
export { videoIDs, recordedIDs };
const durations = {
  349: 14500,
  744: 13000,
  703: 16000,
  704: 10000,
  231: 2550,
  230: 5100,
};
export function cycleDuration(id) {
  if (durations[id]) return durations[id];
  const pattern = patterns[id];
  if (["bike", "route", "rope", "dribble", "walk", "waves"].includes(pattern))
    return 2100;
  return pattern === "breath" ? 7500 : 4200;
}
export const hasScene = (id) => Object.hasOwn(patterns, id);
