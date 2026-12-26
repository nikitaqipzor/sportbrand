import { patterns } from "../../scripts/technique/patterns.mjs";
import videoIDs from "./capture/videoIds.json" with { type: "json" };
import recordedIDs from "./capture/opticalIds.json" with { type: "json" };
export { videoIDs, recordedIDs };
export const hasScene = (id) => Object.hasOwn(patterns, id);
