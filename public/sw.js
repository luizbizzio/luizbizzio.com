// The first version of this site kept its pages in the browser with a service worker. This one only removes
// it, so people who visited that version see the present page. The site itself does not use a service worker.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
  for (const page of await self.clients.matchAll({type: 'window'})) page.navigate(page.url);
})()));
