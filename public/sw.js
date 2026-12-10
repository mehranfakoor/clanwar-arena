const V="cw-v2",SHELL=["/","/shim.js","/pwa.js","/manifest.json","/icon-192.png","/icon-512.png","/offline.html"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);
if(r.method!=="GET"||u.origin!==location.origin||u.pathname.startsWith("/api/"))return; // data always goes to the live server
if(r.mode==="navigate"){e.respondWith(fetch(r).then(x=>{const k=x.clone();caches.open(V).then(c=>c.put("/",k));return x}).catch(()=>caches.match("/").then(x=>x||caches.match("/offline.html"))));return}
e.respondWith(caches.match(r).then(h=>{const n=fetch(r).then(x=>{if(x.ok){const k=x.clone();caches.open(V).then(c=>c.put(r,k))}return x}).catch(()=>h);return h||n}))});
