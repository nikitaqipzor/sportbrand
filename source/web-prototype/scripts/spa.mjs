import { build } from "vite";
import react from "@vitejs/plugin-react";
import { motionAssets } from "./motion-assets.mjs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

// The local gallery is generated independently of Vite. Preserve it even
// when a failed build has already emptied the output directory.
async function optionalFile(path) {
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
const gallery =
  (await optionalFile("dist-web/overview.html")) ??
  (await optionalFile("outputs/overview/Athletica.html"));
try {
  await build({
    configFile: false,
    plugins: [react(), await motionAssets()],
    build: {
      outDir: "dist-web",
      emptyOutDir: true,
      chunkSizeWarningLimit: 1200,
    },
  });
} finally {
  if (gallery) await writeFile("dist-web/overview.html", gallery);
}
const paths = [
  "/",
  ...(await readdir("dist-web", { recursive: true, withFileTypes: true }))
    .filter(
      (x) =>
        x.isFile() && !x.name.startsWith(".") && x.name !== "overview.html",
    )
    .map((x) =>
      (x.parentPath + "/" + x.name)
        .replaceAll("\\", "/")
        .split("dist-web")
        .pop(),
    )
    .sort(),
];
// A no-op rebuild must not invalidate downloaded videos and capture models.
// Include unhashed public files, even if they are downloaded only on demand.
const digest = createHash("sha256").update(
  await readFile(new URL(import.meta.url)),
);
const batchSize = 16;
for (let i = 1; i < paths.length; i += batchSize) {
  const batch = paths.slice(i, i + batchSize);
  const buffers = await Promise.all(batch.map(path => readFile("dist-web" + path)));
  for (const [j, data] of buffers.entries()) {
    digest.update(JSON.stringify([batch[j], data.length])).update(data);
  }
}
await writeFile(
  "dist-web/sw.js",
  `
const name="athletica-${digest.digest("hex")}",files=${JSON.stringify(paths)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files.filter(p=>!p.startsWith("/capture/")&&(!p.startsWith("/technique/")||p.endsWith("/row-pair.webp"))).map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 // Keep the previous release's lazy chunks for tabs that are already open.
 // Only immutable Vite assets may be served from this fallback.
 const old=(await caches.keys()).filter(key=>/^athletica-(?:[a-f0-9]{64}|[a-f0-9-]{36})$/.test(key)&&key!==name)
 for(const key of old){
   const cache=await caches.open(key)
   if(!await cache.match('/')){await caches.delete(key);continue}
   for(const req of await cache.keys())if(!new URL(req.url).pathname.startsWith('/assets/'))await cache.delete(req)
 }
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==location.origin)return
 if(!files.includes(u.pathname)){
  if(u.pathname.startsWith('/assets/'))e.respondWith((async()=>{
    for(const key of await caches.keys()){
     if(key!==name&&/^athletica-(?:[a-f0-9]{64}|[a-f0-9-]{36})$/.test(key)){
      const hit=await caches.match(u.pathname,{cacheName:key})
      if(hit)return hit
     }
    }
    return fetch(e.request)
  })())
  return
 }
 e.respondWith(caches.open(name).then(async cache=>{
  const clip=u.pathname.startsWith('/technique/')
  let res=await cache.match(u.pathname)
  if(!res){
   if(!clip&&!u.pathname.startsWith("/capture/"))return fetch(e.request)
   res=await fetch(u.pathname)
   if(res.ok)try{await cache.put(u.pathname,res.clone())}catch{}
  }
  const range=e.request.headers.get('range')?.match(/^bytes=([0-9]+)-([0-9]*)$/)
  if(!range||!res.ok||!u.pathname.endsWith('.mp4'))return res
  const b=await res.arrayBuffer(),a=+range[1],z=Math.min(b.byteLength-1,range[2]?+range[2]:b.byteLength-1)
  if(a>z)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+b.byteLength}})
  return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':z-a+1,'Content-Range':'bytes '+a+'-'+z+'/'+b.byteLength}})
 }))
})`,
);
