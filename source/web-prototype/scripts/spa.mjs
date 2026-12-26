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
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files.filter(p=>!p.startsWith("/capture/")&&(!p.startsWith("/technique/")||p.endsWith("/row-pair.webp"))).map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('athletica-')&&key!==name)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==location.origin||!files.includes(u.pathname))return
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

