// 현장ON service worker.
// Same-origin files: network first, bypassing the HTTP cache, so a home-screen
// install picks up new versions as soon as it is online; cache is the offline fallback.
// Fonts and photos live in their own caches that survive app updates:
//   fonts  — cache first, never change
//   photos — cache first (immutable), but only the most recent PHOTO_MAX are kept
//            so the phone's storage does not keep growing week after week.
const C='fieldsafety-v58';
const FONTS='fieldsafety-fonts';
const PHOTOS='fieldsafety-photos';
const PHOTO_MAX=250; // ≈ 30MB at ~120KB per photo
const KEEP=[C,FONTS,PHOTOS];
// app shell for offline start; keep in sync with the <link>/<script> tags in index.html
const FILES=['./','index.html','wl-logo.jpg','css/app.css','js/core/util.js','js/core/store.js','js/core/rules.js','js/core/excel.js','js/core/sched-text.js','js/core/sched-excel.js','js/core/sched-ics.js','js/core/camera.js','js/core/ui.js','js/core/photo-inputs.js','js/core/haptic.js','js/core/print.js','js/core/server.js','js/app/nav.js','js/features/cat-rules.js','js/features/cat-records.js','js/features/cat-config.js','js/features/cat-plans.js','js/features/site-config.js','js/features/home.js','js/features/strike.js','js/features/strike-approve.js','js/features/alcohol.js','js/features/registers.js','js/features/settings.js','js/features/vuln.js','js/features/users.js','js/features/eq-rules.js','js/features/eq-setup.js','js/features/eq-check.js','js/features/eq-forms.js','js/features/eq-photo.js','js/features/eq-print.js','js/features/guide.js','js/features/guest.js','js/features/sched-rules.js','js/features/sched-banner.js','js/features/sched-cal.js','js/features/sched-sub.js','js/features/sched-screen.js','js/features/sched-forms.js','js/features/sched-excel.js','js/core/dash-calc.js','js/core/risk-calc.js','js/features/dash-ui.js','js/features/dash.js','js/features/jone-key.js','js/features/notify.js','js/features/join.js','js/features/perms.js','js/features/risk.js','js/features/risk-survey.js','js/features/watch.js','js/features/watch-print.js','js/features/watch-set.js','js/app/tabs.js','js/app/boot.js','vendor/xlsx.full.min.js','vendor/qrcode.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>!KEEP.includes(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const put=(name,req,res)=>{if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(name).then(c=>c.put(req,cp))}return res};
let trimming=null;
function trimPhotos(){ // oldest first (cache keys keep insertion order)
  if(trimming)return trimming;
  trimming=caches.open(PHOTOS).then(async c=>{const ks=await c.keys();for(const k of ks.slice(0,Math.max(0,ks.length-PHOTO_MAX)))await c.delete(k)}).finally(()=>{trimming=null});
  return trimming;
}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  const isFont=/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)||/\.(woff2|ttf)$/.test(url.pathname);
  if(isFont){e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>put(FONTS,req,r))));return}
  if(url.origin!==location.origin)return;
  // API: never cache (sync/login/backups must be live); photos & signatures are immutable → cache first
  if(url.pathname.startsWith('/api/blob/')){
    e.respondWith(caches.open(PHOTOS).then(c=>c.match(req)).then(hit=>hit||fetch(req).then(r=>{put(PHOTOS,req,r);e.waitUntil(trimPhotos());return r})));
    return;
  }
  if(url.pathname.startsWith('/api/'))return;
  e.respondWith(fetch(req.url,{cache:'no-store',credentials:'same-origin'}).then(r=>put(C,req,r)).catch(()=>caches.match(req,{ignoreSearch:true}).then(hit=>hit||caches.match('index.html'))));
});
/* 폰 알림 (운영자·관리자, 설정 → 알림) */
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={title:'현장ON',body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'현장ON',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',silent:!!d.silent,requireInteraction:!!d.sticky,...(d.silent?{}:{vibrate:[200,100,200]}),data:{url:d.url||'/'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{const w=ws.find(x=>'focus' in x);return w?w.focus():self.clients.openWindow(url)}))});
