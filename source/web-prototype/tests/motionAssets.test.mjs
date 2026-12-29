import test from 'node:test';
import assert from 'node:assert/strict';
import { motionAssets } from '../scripts/motion-assets.mjs';
import video from '../app/fitness/capture/video.json' with { type: 'json' };
import optical from '../app/fitness/capture/optitrack.json' with { type: 'json' };

test('per-exercise assets preserve every source and frame with deterministic offline URLs', async () => {
  const collect = async () => {
    const plugin = await motionAssets();
    const index = JSON.parse(plugin.load(plugin.resolveId('virtual:athletica-motion')).slice('export default '.length));
    const files = new Map();
    plugin.generateBundle.call({emitFile: file => files.set('/' + file.fileName, JSON.parse(file.source))});
    return {index, files};
  };
  const {index, files} = await collect();
  assert.deepEqual(await collect(), {index, files});
  const source = {...optical, ...video};
  assert.deepEqual(Object.keys(index), Object.keys(source));
  assert.equal(files.size, Object.keys(source).length);
  for (const [id, clip] of Object.entries(source)) {
    const metadata = index[id];
    assert.match(metadata.asset, new RegExp('^/assets/motion-' + id + '-[a-f0-9]{16}\\.json$'));
    assert.deepEqual(files.get(metadata.asset), clip);
    assert.equal(metadata.duration ?? metadata.ms, clip.duration ?? clip.ms);
    assert.equal(metadata.kind, video[id] ? 'video' : 'optical');
    assert.equal(metadata.url, clip.url);
    for (const key of ['frames', 'phase', 'rows']) assert.ok(!(key in metadata));
  }
});
