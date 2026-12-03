const scope = self.registration.scope;
const prefix = 'fretlog-studio:'+scope+':';
const cacheName = prefix+'9.1.0';
const files = ['index.html','coach-model.js','legacy.js','studio.js','awake.js','selection.js','sync.js','startup.js','pulse.js','studio.css','manifest.json','icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files.map(f=>new Request(new URL(f,scope),{cache:'reload'}))))));
// Existing windows keep their installed shell until they are closed.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith(prefix)&&n!==cacheName).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||!url.href.startsWith(scope))return;
  const path=url.pathname.slice(new URL(scope).pathname.length);
  const asset=path===''?'index.html':path;
  if(files.includes(asset))e.respondWith(caches.open(cacheName).then(async c=>(await c.match(new URL(asset,scope)))||fetch(e.request)));
});
