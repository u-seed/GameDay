// network-first для страницы и скриптов, кэш как запасной вариант (офлайн)
const V='gameday-v48',SHELL=['./','index.html','balance.js','manifest.json','icon-192.png','icon-512.png','sounds/goal1.mp3','sounds/goal2.mp3','sounds/goal3.mp3','sounds/goal4.mp3','sounds/goal5.mp3','sounds/s01.mp3','sounds/s02.mp3','sounds/s03.mp3','sounds/s04.mp3','sounds/s05.mp3','sounds/s06.mp3','sounds/s07.mp3','sounds/s08.mp3','sounds/s09.mp3','sounds/s10.mp3','sounds/s11.mp3','sounds/s12.mp3','sounds/s13.mp3','sounds/s14.mp3','sounds/s15.mp3','sounds/s16.mp3','sounds/s17.mp3','sounds/s18.mp3','sounds/s19.mp3','sounds/s20.mp3'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin) return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});
