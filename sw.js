const CACHE='el-cholo-v2';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('el-cholo-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
