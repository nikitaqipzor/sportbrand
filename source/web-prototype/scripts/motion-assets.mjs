import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const moduleId = 'virtual:athletica-motion';
const internalId = '\0' + moduleId;
export async function motionAssets() {
  const sources = await Promise.all(['video', 'optitrack'].map(async name =>
    JSON.parse(await readFile(new URL('../app/fitness/capture/' + name + '.json', import.meta.url), 'utf8'))));
  const index = {}, assets = new Map();
  for (const [i, source] of sources.entries()) for (const [id, clip] of Object.entries(source)) {
    if (index[id]) continue;
    const body = JSON.stringify(clip);
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 16);
    const fileName = `assets/motion-${id}-${hash}.json`;
    assets.set('/' + fileName, body);
    const { frames, phase, rows, ...metadata } = clip;
    index[id] = { ...metadata, kind: i ? 'optical' : 'video', asset: '/' + fileName };
  }
  return {
    name: 'athletica-motion-assets',
    resolveId(id) { if (id === moduleId) return internalId; },
    load(id) { if (id === internalId) return `export default ${JSON.stringify(index)}`; },
    generateBundle() {
      for (const [url, source] of assets) this.emitFile({ type: 'asset', fileName: url.slice(1), source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const body = assets.get(req.url?.split('?')[0]);
        if (!body) return next();
        res.setHeader('Content-Type', 'application/json');
        res.end(body);
      });
    },
  };
}
