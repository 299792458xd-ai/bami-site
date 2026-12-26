const prefix='bami-'+self.registration.scope+'-',version=prefix+'9'
const files=['./','./index.html','./style.css','./app.js','./api.js','./model.js','./dining.js','./icons.js','./ui.js','./motion.js','./store.js','./mock/server.js','./icon.svg','./icon.png','./manifest.webmanifest','./lab/voice.html']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'}))))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)))
})
