import { build } from "vite";
import react from "@vitejs/plugin-react";
import { readdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
await build({
  configFile: false,
  plugins: [react()],
  build: { outDir: "dist-web", emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
const paths = [
  "/",
  ...(await readdir("dist-web", { recursive: true, withFileTypes: true }))
    .filter((x) => x.isFile() && !x.name.startsWith("."))
    .map((x) =>
      (x.parentPath + "/" + x.name)
        .replaceAll("\\", "/")
        .split("dist-web")
        .pop(),
    ),
];
await writeFile(
  "dist-web/sw.js",
  `
const name="athletica-${randomUUID()}",files=${JSON.stringify(paths)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files.map(path=>new Request(path,{cache:'reload'}))))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('athletica-')&&key!==name)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==location.origin||!files.includes(u.pathname))return
 e.respondWith(caches.open(name).then(async cache=>await cache.match(u.pathname)||fetch(e.request)))
})`,
);
