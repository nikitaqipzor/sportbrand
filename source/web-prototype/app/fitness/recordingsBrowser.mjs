import index from 'virtual:athletica-motion';
import { fitVideo } from './fitVideo.mjs';
import { fitOptical } from './fitOptical.mjs';
export const videoSource = id => index[id]?.kind === 'video' ? index[id] : undefined;
export const recordedIDs = Object.keys(index).filter(id => index[id].kind === 'optical').map(Number);
export const recordedDuration = id => index[id]?.duration ?? index[id]?.ms;
const pending = new Map();
export function loadRecording(id) {
  const metadata = index[id];
  if (!metadata) return Promise.resolve(null);
  if (!pending.has(id)) pending.set(id, fetch(metadata.asset).then(async response => {
    if (!response.ok) throw Error('Recording unavailable');
    const clip = await response.json();
    if (metadata.kind === 'video' ? !Array.isArray(clip.frames) || !Array.isArray(clip.phase) : !Array.isArray(clip.rows))
      throw Error('Invalid recording');
    return { clip, sample: (t, base) => metadata.kind === 'video' ? fitVideo(id, clip, t) : fitOptical(id, clip, t, base) };
  }).catch(error => { pending.delete(id); throw error; }));
  return pending.get(id);
}
