import video from "./capture/video.json" with { type: "json" };
import { fitVideo } from "./fitVideo.mjs";
export const videoIDs = Object.keys(video).map(Number);
export const videoSource = (id) => video[id];
import recordings from "./capture/optitrack.json" with { type: "json" };
export const recordedIDs = Object.keys(recordings).map(Number);
export const recordedDuration = (id) =>
  video[id]?.duration ?? recordings[id]?.ms;
import { fitOptical } from "./fitOptical.mjs";
export function recorded(id,t,basePose) {
 return video[id] ? fitVideo(id,video[id],t) : fitOptical(id,recordings[id],t,basePose);
}
