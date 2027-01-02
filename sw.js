// network-first для страницы и скриптов, кэш как запасной вариант (офлайн)
const V='gameday-v70',SHELL=['./','index.html','balance.js','manifest.json','icon-192.png','icon-512.png','sounds/m08.mp3','sounds/m07.mp3','sounds/m06.mp3','sounds/m01.mp3','sounds/m02.mp3','sounds/m03.mp3','sounds/m04.mp3','sounds/m05.mp3','sounds/c02.mp3','sounds/c03.mp3','sounds/c04.mp3','sounds/c05.mp3','sounds/c06.mp3','sounds/c07.mp3','sounds/c08.mp3','sounds/c09.mp3','sounds/c10.mp3','sounds/c11.mp3','sounds/c12.mp3','sounds/c13.mp3','sounds/c14.mp3','sounds/c15.mp3','sounds/c16.mp3','sounds/c17.mp3','sounds/c18.mp3','sounds/c19.mp3','sounds/c20.mp3','sounds/c21.mp3','sounds/c22.mp3','sounds/c23.mp3','sounds/c24.mp3','sounds/c25.mp3','sounds/c26.mp3','sounds/c27.mp3','sounds/c28.mp3'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin) return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});
