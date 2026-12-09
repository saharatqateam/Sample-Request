/* Service worker — รับแจ้งเตือน (Web Push) ของระบบเบิกตัวอย่างสินค้า
 * เซิร์ฟเวอร์ส่ง push แบบไม่มีข้อมูล → ดึงรายละเอียดล่าสุดจาก pushFeed แล้วแสดงแจ้งเตือน */
const API = 'https://script.google.com/macros/s/AKfycbw9UZoK7TZq_AmvIs53n-V0ZYUTwDafCm9-vEeLC1B7A0sxpv5xRx04t4gHRD_aGnvw/exec';
const ICON = 'icons/icon-192.png';
const SEEN = 'sr-push-seen';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function seenIds() {
  try { const r = await (await caches.open(SEEN)).match('ids'); return r ? await r.json() : []; } catch (e) { return []; }
}
async function saveSeen(ids) {
  try { await (await caches.open(SEEN)).put('ids', new Response(JSON.stringify(ids.slice(-50)))); } catch (e) { /* ignore */ }
}

self.addEventListener('push', e => e.waitUntil((async () => {
  let events = [];
  try {
    const sub = await self.registration.pushManager.getSubscription();
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: 'pushFeed', args: [sub ? sub.endpoint : ''] }) });
    const j = await r.json();
    if (j.ok) events = j.result || [];
  } catch (err) { /* ออฟไลน์ / เซิร์ฟเวอร์ช้า */ }
  const seen = await seenIds();
  let fresh = events.filter(ev => !seen.includes(ev.id)).reverse(); // เก่า → ใหม่
  // ต้องแสดงแจ้งเตือนทุกครั้งที่ได้รับ push (ข้อกำหนดของ iOS / Chrome)
  if (!fresh.length) fresh = events.length ? [events[0]] : [{ id: 'sr-update', title: 'ระบบเบิกตัวอย่างสินค้า', body: 'มีรายการอัปเดตใหม่', url: './' }];
  await saveSeen(seen.concat(fresh.map(ev => ev.id)));
  await Promise.all(fresh.map(ev => self.registration.showNotification(ev.title, {
    body: ev.body || '', tag: ev.id, icon: ICON, badge: ICON, data: { url: ev.url || './' }
  })));
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find(c => c.url.startsWith(self.registration.scope));
    if (w) { await w.focus(); try { return await w.navigate(url); } catch (err) { /* ignore */ } }
    return self.clients.openWindow(url);
  })());
});
