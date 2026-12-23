// API permission tests — run against a LOCAL `npm run dev` (wrangler dev on :8787), never the live site.
//   TEST_ADMIN_ID=... TEST_ADMIN_PW=... node tests/api.test.mjs
// Creates throwaway users and records, checks every role rule, then deletes / disables what it made.
import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE || 'http://localhost:8787';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error('local dev server only');
const ADMIN = { loginId: process.env.TEST_ADMIN_ID, password: process.env.TEST_ADMIN_PW };
if (!ADMIN.loginId || !ADMIN.password) throw new Error('set TEST_ADMIN_ID and TEST_ADMIN_PW (a local operator account)');

const client = () => {
  let cookie = '';
  return async (path, payload, type) => {
    const raw = type && type !== 'application/json';
    const r = await fetch(`${BASE}/api/${path}`, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { 'content-type': type || 'application/json', cookie },
      body: payload === undefined ? undefined : raw ? payload : JSON.stringify(payload),
    });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { j = text; }
    return { s: r.status, j, h: r.headers };
  };
};

const tag = String(Date.now() % 1e7);
const results = [];
const test = async (name, fn) => {
  try { await fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, e.message]); }
};
const cleanup = [];
/* 동기화는 한 번에 300건씩 → 시험 서버에 기록이 쌓여도 전부 받아서 확인 */
const syncAll = async (c) => { let since = 0, more = true; const docs = [];
  while (more) { const r = await c('sync?since=' + since); if (r.s !== 200) return r; docs.push(...r.j.docs); since = r.j.cursor; more = r.j.more; }
  return { s: 200, j: { docs } }; };

const A = client();
assert.equal((await A('login', ADMIN)).s, 200, 'admin login');

async function makeUser(role, loginId, name) {
  const c = await A('users', { loginId, name, password: 'init-pass-9' });
  assert.equal(c.s, 200, 'create user ' + role);
  if (role !== 'user') assert.equal((await A(`users/${c.j.user.id}`, { role })).j.user.role, role);
  cleanup.push(() => A(`users/${c.j.user.id}`, { active: false }));
  const U = client();
  await U('login', { loginId, password: 'init-pass-9' });
  assert.equal((await U('me/password', { current: 'init-pass-9', next: 'next-pass-9' })).s, 200);
  return U;
}
const doc = (store, id, data = {}) => ({ store, id, data: { id, ...data } });
const del = (store, id) => cleanup.push(() => A('docs/delete', { store, id }));

const phone = '0109' + tag.padStart(7, '0').slice(-7);
const U = await makeUser('user', 'u' + tag, '일반테스트');
const M = await makeUser('manager', 'm' + tag, '관리자테스트');
const eqMine = 'eqm' + tag, eqOther = 'eqo' + tag;
assert.equal((await A('docs', { docs: [
  doc('equipment', eqMine, { type: '굴착기', operator: '운전테스트', phone: phone.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3') }),
  doc('equipment', eqOther, { type: '크레인', operator: '다른사람', phone: '010-0000-0000' }),
] })).s, 200);
del('equipment', eqMine); del('equipment', eqOther);
const D = await makeUser('driver', phone, '운전테스트');

await test('status renews nothing for a fresh session', async () => {
  const r = await U('status');
  assert.equal(r.s, 200);
  assert.equal(r.h.get('set-cookie'), null);
});
await test('no login → 401', async () => assert.equal((await client()('sync?since=0')).s, 401));
await test('unknown route → 404', async () => assert.equal((await A('nope')).s, 404));

await test('취약근로자: manager and operator only', async () => {
  const id = 'vu' + tag;
  assert.equal((await A('docs', { docs: [doc('vuln', id, { name: 'x' })] })).s, 200); del('vuln', id);
  assert.equal((await syncAll(U)).j.docs.some((d) => d.id === id && !d.deleted), false, 'user gets at most a deleted marker, never the data');
  assert.equal((await U('docs', { docs: [doc('vuln', id + 'u')] })).s, 403);
  assert.equal((await syncAll(M)).j.docs.some((d) => d.id === id), true);
});
await test('only the operator changes settings, deletes, voids, users, backups', async () => {
  assert.equal((await M('docs', { docs: [doc('settings', 'shared', { site: 'x' })] })).s, 403);
  const id = 'v' + tag;
  assert.equal((await U('docs', { docs: [doc('violations', id, { name: 'x' })] })).s, 200); del('violations', id);
  assert.equal((await M('docs', { docs: [doc('violations', id, { name: 'x', void: { reason: 'x' } })] })).s, 403);
  assert.equal((await M('docs/delete', { store: 'violations', id })).s, 403);
  assert.equal((await M('users')).s, 403);
  assert.equal((await M('admin/backups')).s, 403);
});
await test('register Excel uploads: manager and operator only', async () => {
  assert.equal((await U('docs', { import: true, docs: [doc('workers', 'wu' + tag)] })).s, 403);
  assert.equal((await D('docs', { import: true, docs: [doc('workers', 'wd' + tag)] })).s, 403);
  assert.equal((await M('docs', { import: true, docs: [doc('workers', 'wm' + tag)] })).s, 200); del('workers', 'wm' + tag);
  assert.equal((await U('docs', { import: true, docs: [], remove: { store: 'workers', ids: ['x'] } })).s, 403);
});
await test('register upload can drop listed entries only, others untouched', async () => {
  const keep = 'wk' + tag + 'k', drop = 'wk' + tag + 'd';
  assert.equal((await A('docs', { import: true, docs: [doc('workers', keep, { name: 'a' }), doc('workers', drop, { name: 'b' })] })).s, 200);
  del('workers', keep);
  assert.equal((await A('docs', { import: true, docs: [], remove: { store: 'violations', ids: [drop] } })).s, 400);
  assert.equal((await A('docs', { import: true, docs: [], remove: { store: 'workers', ids: [drop] } })).s, 200);
  const live = (await syncAll(A)).j.docs;
  assert.equal(live.find((d) => d.id === drop).deleted, true);
  assert.equal(live.find((d) => d.id === keep).deleted, false);
});
await test('staff-only records are hidden from plain users', async () => {
  const id = 'rs' + tag;
  assert.equal((await A('docs', { docs: [doc('records', id, { cat: 'x', scope: 'staff' })] })).s, 200); del('records', id);
  assert.equal((await syncAll(U)).j.docs.some((d) => d.id === id && !d.deleted), false, 'user gets at most a deleted marker, never the data');
  assert.equal((await syncAll(M)).j.docs.some((d) => d.id === id), true);
  assert.equal((await U('docs', { docs: [doc('records', id + 'u', { scope: 'staff' })] })).s, 403);
  const ok = 'ra' + tag;
  assert.equal((await U('docs', { docs: [doc('records', ok, { scope: 'all' })] })).s, 200); del('records', ok);
});
await test('일정표: everyone sees it, user/manager add, drivers cannot, Excel needs file perm, only the writer edits/deletes', async () => {
  const s = 'sc' + tag, x = 'sx' + tag;
  const sd = { date: '2026-11-20', time: '오후', title: '시험 일정' };
  assert.equal((await U('docs', { docs: [doc('schedule', s, sd)] })).s, 200, 'user adds'); del('schedule', s);
  assert.equal((await D('docs', { docs: [doc('schedule', s + 'd', sd)] })).s, 403, 'driver cannot add');
  assert.equal((await syncAll(D)).j.docs.some((d) => d.id === s), true, 'driver sees it');
  assert.equal((await U('docs', { docs: [doc('schedule', x, { ...sd, src: 'excel' })] })).s, 403, 'user without file perm: no Excel');
  assert.equal((await M('docs', { docs: [doc('schedule', x, { ...sd, src: 'excel' })] })).s, 200, 'manager Excel'); del('schedule', x);
  assert.equal((await M('docs', { docs: [doc('schedule', s, { ...sd, title: '고침' })] })).s, 403, 'manager edits other');
  assert.equal((await M('docs/delete', { store: 'schedule', id: s })).s, 403, 'manager deletes other');
  assert.equal((await U('docs/delete', { store: 'schedule', id: s })).s, 200, 'writer deletes own');
});
await test('휴대폰 달력 구독: 사람별 주소, 당직 선택, 삭제 반영, 재발급·비활성 시 멈춤, 임시 운전원 불가, 동기화 안 됨', async () => {
  const raw = (u) => fetch(u.replace(/^https?:\/\/[^/]+/, BASE));
  const s = 'cf' + tag, dd = 'cd' + tag, far = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  assert.equal((await M('docs', { docs: [doc('schedule', s, { date: far, time: '14:00', title: '구독시험' }), doc('schedule', dd, { date: far, time: '', title: '안전활동 일일당직자 : 구독자' })] })).s, 200); del('schedule', dd);
  const X = client();
  assert.equal((await X('cal/link', {})).s, 401, 'login needed to get an address');
  const a = await U('cal/link', {});
  assert.equal(a.s, 200);
  assert.equal((await U('cal/link', {})).j.url, a.j.url, 'same address until renewed');
  assert.equal((await U('cal/status')).j.seen, false);
  let r = await raw(a.j.url), t = await r.text();
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/calendar/);
  assert.ok(t.includes('구독시험') && !t.includes('구독자'), 'duty left out by default');
  assert.equal((await U('cal/status')).j.seen, true, 'first read recorded');
  assert.equal((await U('cal/link', { duty: true })).j.duty, true);
  assert.ok((await (await raw(a.j.url)).text()).includes('구독자'), 'duty included when chosen');
  assert.equal((await M('docs/delete', { store: 'schedule', id: s })).s, 200);
  assert.ok(!(await (await raw(a.j.url)).text()).includes('구독시험'), 'deleted schedule disappears');
  const b = await U('cal/renew', {});
  assert.notEqual(b.j.url, a.j.url);
  assert.equal((await raw(a.j.url)).status, 404, 'old address stops');
  assert.equal((await raw(b.j.url)).status, 200);
  assert.equal((await raw(BASE + '/api/cal/' + '0'.repeat(32) + '.ics')).status, 404);
  assert.equal((await syncAll(A)).j.docs.some((d) => d.store === 'calsub'), false, 'never synced');
  const lid = 'cu' + tag, made = await A('users', { loginId: lid, name: '구독해제', password: 'init-pass-9' });
  const V = client(); await V('login', { loginId: lid, password: 'init-pass-9' });
  await V('me/password', { current: 'init-pass-9', next: 'next-pass-9' });
  const v = await V('cal/link', {});
  assert.equal((await raw(v.j.url)).status, 200);
  await A(`users/${made.j.user.id}`, { active: false });
  assert.equal((await raw(v.j.url)).status, 404, 'deactivated account stops');
});
await test('only the writer (or operator) edits a record; edu / follow / links stay shared', async () => {
  const v = 'vo' + tag, a = 'ao' + tag;
  const vd = { name: '홍길동', type: '안전모', level: 2, edu: { done: false } }, ad = { name: '홍길동', value: 0.04, follow: '' };
  assert.equal((await U('docs', { docs: [doc('violations', v, vd), doc('alcohol', a, ad)] })).s, 200); del('violations', v); del('alcohol', a);
  assert.equal((await U('docs', { docs: [doc('violations', v, { ...vd, place: '1동' })] })).s, 200, 'writer edits own');
  assert.equal((await M('docs', { docs: [doc('violations', v, { ...vd, place: '2동' })] })).s, 403, 'manager edits other');
  assert.equal((await M('docs', { docs: [doc('violations', v, { ...vd, place: '1동', edu: { done: true, by: 'M' } })] })).s, 200, 'edu is shared');
  assert.equal((await M('docs', { docs: [doc('alcohol', a, { ...ad, follow: '재측정 → 정상', linkedViolation: v })] })).s, 200, 'follow/link shared');
  assert.equal((await M('docs', { docs: [doc('alcohol', a, { ...ad, value: 0.01 })] })).s, 403, 'value is not');
  assert.equal((await A('docs', { docs: [doc('violations', v, { ...vd, place: '3동' })] })).s, 200, 'operator edits any');
});

await test('feedback: anyone sends, only the operator reads; never synced', async () => {
  const t = '의견테스트' + tag;
  assert.equal((await U('feedback', { kind: '불편해요', text: t })).s, 200);
  assert.equal((await D('feedback', { kind: '오류 같아요', text: t + 'd' })).s, 200, 'driver can send');
  assert.equal((await U('feedback', { text: '' })).s, 400);
  assert.equal((await U('feedback')).s, 403, 'user cannot read');
  assert.equal((await M('feedback?count=1')).s, 403, 'manager cannot read');
  const list = (await A('feedback')).j.items;
  const mine = list.find((x) => x.text === t);
  assert.ok(mine && mine.status === 'new' && mine.by === '일반테스트');
  assert.equal((await A('feedback/' + mine.id, { status: 'done', memo: 'ok' })).s, 200);
  assert.equal((await A('feedback')).j.items.find((x) => x.id === mine.id).status, 'done');
  assert.equal((await syncAll(A)).j.docs.some((d) => d.store === 'feedback' || d.store === 'aiuse'), false);
  assert.equal((await U('docs', { docs: [doc('feedback', 'fx' + tag, { text: 'x' })] })).s, 400, 'not writable through docs');
});

await test('driver sees and checks only their own equipment', async () => {
  const live = (await syncAll(D)).j.docs.filter((d) => !d.deleted);
  assert.deepEqual([...new Set(live.map((d) => d.store))].filter((s) => s !== 'settings' && s !== 'schedule'), ['equipment']); // 일정표는 운전원도 봄
  assert.deepEqual(live.filter((d) => d.store === 'equipment').map((d) => d.id), [eqMine]);
  const wk = 'wkd-' + tag;
  assert.equal((await D('docs', { docs: [doc('eqchecks', wk, { equipId: eqMine })] })).s, 200); del('eqchecks', wk);
  assert.equal((await D('docs', { docs: [doc('eqchecks', wk + 'o', { equipId: eqOther })] })).s, 403);
  assert.equal((await D('docs', { docs: [doc('eqchecks', 'wk-' + tag, { equipId: eqMine })] })).s, 403, 'driver writes only the driver check');
  assert.equal((await A('docs', { docs: [doc('eqchecks', 'wk-m' + tag, { equipId: eqMine })] })).s, 200); del('eqchecks', 'wk-m' + tag);
  assert.equal((await syncAll(D)).j.docs.some((d) => d.id === 'wk-m' + tag && !d.deleted), false, 'manager check is not sent to the driver');
  assert.equal((await M('docs', { docs: [doc('eqchecks', 'wkd-a' + tag, { equipId: eqMine })] })).s, 403, 'manager cannot write the driver check (by default)');
  assert.equal((await D('docs', { docs: [doc('violations', 'dv' + tag)] })).s, 403);
});
await test('equipment that stops being the driver\'s is sent as deleted, so the phone drops its old copy', async () => {
  const r0 = await D('sync?since=0'); let since = 0, more = true;
  while (more) { const r = await D('sync?since=' + since); since = r.j.cursor; more = r.j.more; } // 지금까지 다 받음
  assert.equal(r0.s, 200);
  const moved = doc('equipment', eqMine, { type: '굴착기', operator: '다른사람', phone: '010-0000-0001' });
  assert.equal((await A('docs', { docs: [moved] })).s, 200);
  const after = (await D('sync?since=' + since)).j.docs.find((d) => d.id === eqMine);
  assert.ok(after && after.deleted && after.data === null, 'sent as deleted, without its data');
  assert.equal((await D('docs', { docs: [doc('eqchecks', 'wkd-mv' + tag, { equipId: eqMine })] })).s, 403, 'still refused on save');
  assert.equal((await A('docs', { docs: [doc('equipment', eqMine, { type: '굴착기', operator: '운전테스트', phone: phone.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3') })] })).s, 200);
  assert.ok((await syncAll(D)).j.docs.some((d) => d.id === eqMine && !d.deleted), 'back once it is theirs again');
});
await test('저장 거절 기록: rejected writes are logged, only the operator reads them, never synced', async () => {
  const id = 'wk-rj' + tag;
  assert.equal((await D('docs', { docs: [doc('eqchecks', id, { equipId: eqMine })] })).s, 403);
  await new Promise((r) => setTimeout(r, 300)); // 기록은 응답 뒤에 남김(waitUntil)
  const r = await A('rejects');
  assert.equal(r.s, 200);
  assert.ok(r.j.items.some((x) => x.status === 403 && x.docs.some((d) => d.id === id)), 'the rejected write is in the log');
  assert.equal((await M('rejects')).s, 403, 'manager cannot read it by default');
  assert.equal((await syncAll(A)).j.docs.some((d) => d.store === 'rejectlog'), false, 'never synced');
});
await test('임시 출입 QR: staff opens it, many join until closed, guests touch only their own equipment', async () => {
  assert.equal((await U('guest/invite', { minutes: 30 })).s, 403, 'plain user cannot open a QR');
  const inv = (await M('guest/invite', { minutes: 30 })).j;
  assert.ok(inv.token && inv.id);
  const G = client(), G2 = client();
  const j = await G('guest/join', { token: inv.token, name: '임시테스트', phone: '010-1234-5678', company: '임시중기' });
  assert.equal(j.s, 200);
  assert.equal(j.j.user.role, 'guest');
  const age = +(j.h.get('set-cookie').match(/Max-Age=(\d+)/) || [])[1];
  assert.ok(age > 0 && age <= 86400, 'session ends by midnight');
  cleanup.push(() => A(`users/${j.j.user.id}`, { active: false }));
  const j2 = await G2('guest/join', { token: inv.token, name: '임시둘', phone: '010-9999-0000' });
  assert.equal(j2.s, 200, 'same QR works for a second person');
  cleanup.push(() => A(`users/${j2.j.user.id}`, { active: false }));
  assert.equal((await G2('guest/join', { token: inv.token, name: '', phone: '010-9999-0000' })).s, 400);
  const eqG = 'eqg' + tag, ckG = 'wkd-g' + tag;
  assert.equal((await G('docs', { docs: [doc('equipment', eqG, { type: '지게차', operator: '임시테스트' }), doc('eqchecks', ckG, { equipId: eqG, kind: 'week' })] })).s, 200, 'adds own equipment and checks it');
  del('equipment', eqG); del('eqchecks', ckG);
  assert.equal((await G('docs', { docs: [doc('eqchecks', 'wkd-x' + tag, { equipId: eqOther })] })).s, 403, 'cannot check other equipment');
  assert.equal((await G('docs', { docs: [doc('equipment', eqOther, { type: '바꿈' })] })).s, 403, 'cannot edit other equipment');
  assert.equal((await G2('docs', { docs: [doc('equipment', eqG, { type: '바꿈' })] })).s, 403, 'another guest cannot edit it either');
  assert.equal((await G('docs', { docs: [doc('workers', 'wg' + tag, { name: 'x' })] })).s, 403, 'no registers');
  const seen = (await syncAll(G)).j.docs.filter((d) => d.store === 'equipment' && !d.deleted).map((d) => d.id); // 지운 기록은 id만 오는 표시라 제외
  assert.deepEqual(seen, [eqG], 'sees only own equipment');
  assert.equal((await G('users')).s, 403);
  const st = (await M('guest/invite/' + inv.id)).j;
  assert.deepEqual(st.joined.map((x) => x.name).sort(), ['임시둘', '임시테스트']);
  assert.equal((await M('guest/invite/' + inv.id + '/close', {})).s, 200);
  assert.equal((await client()('guest/join', { token: inv.token, name: '늦음', phone: '010-1111-1111' })).s, 403, 'closed QR');
  assert.equal((await client()('guest/join', { token: 'nope', name: 'x', phone: '010-1111-1111' })).s, 403, 'bad token');
  assert.equal((await G2('docs/delete', { store: 'equipment', id: eqG })).s, 403, 'another guest cannot delete it');
  assert.equal((await G('docs/delete', { store: 'equipment', id: eqG })).s, 200, 'guest deletes own equipment');
  const byHand = (await A('users', { loginId: 'gx' + tag, name: 'x', password: 'init-pass-9', role: 'guest' })).j.user;
  cleanup.push(() => A(`users/${byHand.id}`, { active: false }));
  assert.equal(byHand.role, 'user', 'guest role cannot be given by hand');
});

await test('폰 알림: only manager and operator subscribe and set preferences', async () => {
  assert.equal((await U('push/key')).s, 403);
  assert.equal((await D('push/prefs')).s, 403);
  assert.equal((await M('push/key')).s, 200);
  const ev = (await M('push/prefs')).j.events;
  assert.ok(ev.eqcheck && !ev.feedback, 'manager has no 새 의견 (operator only)');
  assert.ok((await A('push/prefs')).j.events.feedback);
  assert.equal((await M('push/subscribe', { endpoint: 'ftp://x', keys: { p256dh: 'a', auth: 'b' } })).s, 400);
  assert.equal((await syncAll(A)).j.docs.some((d) => /^push/.test(d.store)), false, 'push data never synced');
});

await test('안전현황: manager and operator only; 사무실 PC 전송 키로만 출입 기록을 올림; never synced', async () => {
  assert.equal((await U('dash')).s, 403);
  assert.equal((await D('dash')).s, 403);
  const r = await M('dash');
  assert.equal(r.s, 200);
  assert.ok(Array.isArray(r.j.rows) && r.j.status);
  assert.equal((await M('dash?date=bad')).s, 400);
  assert.equal((await M('jone/key', {})).s, 403, 'only the operator makes the key');
  const k = (await A('jone/key', {})).j.key;
  assert.match(k, /^[a-f0-9]{48}$/);
  const pushAs = (key, data) => fetch(BASE + '/api/jone/push', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(data) });
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  assert.equal((await pushAs('0'.repeat(48), { date: today, rows: [] })).status, 401);
  assert.equal((await pushAs(k, { date: '2020-01-01', rows: [] })).status, 400, 'old dates refused');
  const ok = await pushAs(k, { date: today, rows: [{ n: '시험' + tag, b: '800101', co: '업체', t: '07:00', phone: '010-0000-0000' }, { n: '' }] });
  assert.equal(ok.status, 200);
  const d = (await M('dash')).j;
  const mine = d.rows.find((x) => x.n === '시험' + tag);
  assert.ok(mine && !('phone' in mine) && d.status.ok && d.status.pc, 'rows stored without extra fields');
  assert.equal((await pushAs(k, { err: '로그인 실패' })).status, 200);
  assert.equal((await M('dash')).j.status.err, '로그인 실패');
  const k2 = (await A('jone/key', {})).j.key;
  assert.equal((await pushAs(k, { err: 'x' })).status, 401, 'old key stops after renewal');
  assert.equal((await A('jone/key', { off: true })).s, 200);
  assert.equal((await pushAs(k2, { err: 'x' })).status, 401, 'off stops it');
  assert.equal((await syncAll(A)).j.docs.some((x) => x.store === 'jone'), false, 'J-ONE data never synced');
});

await test('equipment delete: whoever added it, manager and operator; checks go with it', async () => {
  const eu = 'eqdu' + tag, ea = 'eqda' + tag, ck = 'wk-' + eu + '-2026-10-12';
  assert.equal((await U('docs', { docs: [doc('equipment', eu, { type: '지게차' }), doc('eqchecks', ck, { equipId: eu, kind: 'week' })] })).s, 200);
  assert.equal((await A('docs', { docs: [doc('equipment', ea, { type: '크레인' })] })).s, 200); del('equipment', ea);
  assert.equal((await U('docs/delete', { store: 'equipment', id: ea })).s, 403, 'user cannot delete equipment added by someone else');
  assert.equal((await D('docs/delete', { store: 'equipment', id: eqMine })).s, 403, 'driver cannot delete');
  const vv = 'vdel' + tag;
  assert.equal((await M('docs', { docs: [doc('violations', vv, { name: 'x', level: 1 })] })).s, 200);
  assert.equal((await U('docs/delete', { store: 'violations', id: vv })).s, 403, 'cannot delete someone else’s violation');
  assert.equal((await M('docs/delete', { store: 'violations', id: vv })).s, 200, 'writer deletes own violation');
  assert.equal((await U('docs/delete', { store: 'equipment', id: eu })).s, 200, 'adder deletes own equipment');
  const after = (await syncAll(A)).j.docs;
  assert.equal(after.some((d) => d.id === ck && !d.deleted), false, 'its checks are deleted too');
  assert.equal((await M('docs/delete', { store: 'equipment', id: ea })).s, 200, 'manager deletes any equipment');
});

await test('category records (사진대지 등): the writer or the operator deletes', async () => {
  const r1 = 'rc' + tag;
  assert.equal((await U('docs', { docs: [doc('records', r1, { cat: 'x', scope: 'all', type: 'photo', byId: 'u' })] })).s, 200);
  assert.equal((await M('docs/delete', { store: 'records', id: r1 })).s, 403, 'manager cannot delete another person’s record');
  assert.equal((await U('docs/delete', { store: 'records', id: r1 })).s, 200, 'writer deletes own record');
  const r2 = 'rd' + tag;
  assert.equal((await M('docs', { docs: [doc('records', r2, { cat: 'x', scope: 'all', type: 'photo' })] })).s, 200);
  assert.equal((await A('docs/delete', { store: 'records', id: r2 })).s, 200, 'operator deletes any');
});

await test('가입 신청: anyone applies, only the operator approves; the chosen password works', async () => {
  const ph = '0107' + tag.padStart(7, '0').slice(-7), X = client();
  assert.equal((await X('join/request', { name: '신청테스트', phone: ph, company: '가나', job: '형틀', want: 'user', password: 'short' })).s, 400, 'password too short');
  assert.equal((await X('join/request', { name: '신청테스트', phone: ph, company: '가나', job: '형틀', want: 'user', password: 'join-pass-9' })).s, 200);
  assert.equal((await X('join/request', { name: 'x', phone: phone, company: '가', password: 'join-pass-9' })).s, 409, 'existing account');
  assert.equal((await M('join/requests')).s, 403, 'manager cannot approve');
  assert.ok((await A('join/requests')).j.items.some((r) => r.phone === ph));
  assert.equal((await syncAll(A)).j.docs.some((d) => d.store === 'joinreq'), false, 'requests never synced');
  assert.equal((await A('join/requests/' + ph, { action: 'approve', role: 'driver' })).s, 200);
  const L = client(), lr = await L('login', { loginId: ph, password: 'join-pass-9' });
  assert.equal(lr.s, 200, 'login with the password chosen at signup');
  assert.equal(lr.j.user.role, 'driver', 'operator decided the role');
  cleanup.push(() => A(`users/${lr.j.user.id}`, { active: false }));
  const ph2 = '0106' + tag.padStart(7, '0').slice(-7);
  await X('join/request', { name: '거절', phone: ph2, company: '가', password: 'join-pass-9' });
  assert.equal((await A('join/requests/' + ph2, { action: 'reject' })).s, 200);
  assert.equal((await client()('login', { loginId: ph2, password: 'join-pass-9' })).s, 401, 'rejected cannot log in');
});

await test('설정 → 권한: the operator changes role permissions and the server follows', async () => {
  const shared = (await syncAll(A)).j.docs.find((d) => d.store === 'settings' && d.id === 'shared' && !d.deleted);
  const base = shared ? shared.data : { id: 'shared' };
  const setPerms = async (who, perms) => who('docs', { docs: [{ store: 'settings', id: 'shared', data: { ...base, perms } }] });
  try {
    assert.equal((await U('perms')).s, 403, 'user cannot open permission settings');
    const t = (await A('perms')).j.table;
    assert.equal(t['vuln.view'].manager, true); assert.equal(t['vuln.view'].user, false);
    // 사용자에게 취약근로자 열기, 관리자에게서 삼진아웃 등록 빼기
    const p1 = { ...t, 'vuln.view': { ...t['vuln.view'], user: true }, 'strike.add': { ...t['strike.add'], manager: false } };
    assert.equal((await setPerms(A, p1)).s, 200);
    const vid = 'vp' + tag;
    assert.equal((await A('docs', { docs: [doc('vuln', vid, { name: 'x' })] })).s, 200); del('vuln', vid);
    assert.ok((await syncAll(U)).j.docs.some((d) => d.id === vid), 'user now sees 취약근로자');
    assert.ok((await U('sync?since=0')).j.perms.includes('vuln.view'), 'sync sends the new permission list');
    assert.equal((await M('docs', { docs: [doc('violations', 'vp2' + tag, { name: 'x', level: 1 })] })).s, 403, 'manager lost 적발 등록');
    // 권한 설정 권한 없는 관리자는 표를 못 바꿈
    assert.equal((await setPerms(M, { ...p1, 'del.any': { ...p1['del.any'], manager: true } })).s, 403);
    // 관리자에게 사용자 관리를 줘도 운영자 계정은 못 건드림
    const p2 = { ...p1, 'set.users': { ...p1['set.users'], manager: true } };
    assert.equal((await setPerms(A, p2)).s, 200);
    assert.equal((await M('users')).s, 200, 'manager with 사용자 관리 lists users');
    const adminId = (await A('status')).j.user.id;
    assert.equal((await M(`users/${adminId}`, { active: false })).s, 403, 'cannot touch the operator account');
    assert.equal((await M('users', { loginId: 'pa' + tag, name: 'x', password: 'init-pass-9', role: 'admin' })).s, 403, 'cannot create an operator');
    // 사람별 예외: 이 사용자만 취약근로자 끄기, 이 관리자만 권한 설정 켜기
    const uid = (await U('status')).j.user.id, mid = (await M('status')).j.user.id;
    const p3 = { ...p2, _users: { [uid]: { 'vuln.view': false }, [mid]: { 'set.perms': true } } };
    assert.equal((await setPerms(A, p3)).s, 200);
    assert.ok(!(await U('sync?since=0')).j.perms.includes('vuln.view'), 'per-person off beats the role');
    assert.ok((await M('sync?since=0')).j.perms.includes('set.perms'), 'per-person on');
    assert.equal((await M('perms')).s, 200, 'manager with personal 권한 설정 opens the table');
    assert.equal((await setPerms(M, { ...p3, _users: { ...p3._users, [mid]: { 'set.perms': true, 'del.any': true } } })).s, 403, 'cannot raise own permissions');
    assert.equal((await setPerms(M, { ...p3, _users: { [mid]: { 'set.perms': true } } })).s, 200, 'can change other people');
    assert.ok((await U('sync?since=0')).j.perms.includes('vuln.view'), 'override removed');
    // 휴대폰 달력 연결 권한을 끄면 만들어 둔 주소도 멈춤
    const sub = (await U('cal/link', {})).j.url.replace(/^https?:\/\/[^/]+/, BASE);
    assert.equal((await fetch(sub)).status, 200);
    assert.equal((await setPerms(A, { ...t, 'sched.subscribe': { ...t['sched.subscribe'], user: false } })).s, 200);
    assert.equal((await fetch(sub)).status, 404, 'permission off stops the feed');
    assert.equal((await U('cal/link', {})).s, 403, 'permission off blocks getting an address');
  } finally { await setPerms(A, (base.perms) || {}); }
  assert.equal((await M('users')).s, 403, 'restored');
});

await test('PDF upload: manager and operator only, real PDFs only, staff files hidden from users', async () => {
  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
  assert.equal((await U('admin/files', pdf, 'application/pdf')).s, 403);
  assert.equal((await D('admin/files', pdf, 'application/pdf')).s, 403);
  assert.equal((await M('admin/files', pdf, 'application/pdf')).s, 200);
  assert.equal((await U('docs', { docs: [doc('plans', 'pu' + tag, { title: 'x' })] })).s, 403);
  assert.equal((await A('admin/files', Buffer.from('hello'), 'application/pdf')).s, 400);
  const up = await A('admin/files', pdf, 'application/pdf');
  assert.equal(up.s, 200);
  const id = 'pl' + tag;
  assert.equal((await A('docs', { docs: [doc('plans', id, { fileId: up.j.id, scope: 'staff', title: 't' })] })).s, 200);
  assert.equal((await U(`file/${up.j.id}`)).s, 403);
  assert.equal((await M(`file/${up.j.id}`)).s, 200);
  assert.equal((await D(`file/${up.j.id}`)).s, 403);
  assert.equal((await A('docs/delete', { store: 'plans', id })).s, 200);
  assert.equal((await M(`file/${up.j.id}`)).s, 404, 'file removed with its entry');
});
await test('안전감시단 일지: 사용자·관리자는 본인 일지만 새로 쓰고 남의 일지는 못 고침, 운전원은 못 봄', async () => {
  const uid = (await U('status')).j.user.id, mid = (await M('status')).j.user.id;
  const wl = (by) => ({ cat: 'wl', uid: by, name: 'x', date: '2026-12-21', hours: '07:00~17:00', weather: '맑음', high: [], works: '', note: '', done: false,
    items: [{ id: 'i1', t: '09:20', dong: '5301동', spot: '1F', co: '시험건설', act: '관리자 보고', ph: '', L: [{ k: '개구부', x: '덮개 탈락' }] }] });
  const id = 'wl' + tag;
  assert.equal((await U('docs', { docs: [{ store: 'watch', id, data: wl(uid) }] })).s, 200, 'user writes own log');
  del('watch', id);
  assert.equal((await U('docs', { docs: [{ store: 'watch', id: id + 'x', data: wl(mid) }] })).s, 403, 'user cannot create a log in someone else name');
  assert.equal((await M('docs', { docs: [{ store: 'watch', id, data: { ...wl(uid), note: '고침' } }] })).s, 403, 'manager cannot edit user log');
  assert.ok((await syncAll(M)).j.docs.some((d) => d.store === 'watch' && d.id === id), 'manager sees it');
  assert.ok(!(await syncAll(D)).j.docs.some((d) => d.store === 'watch'), 'driver does not');
  assert.equal((await D('docs', { docs: [{ store: 'watch', id: id + 'd', data: wl('d') }] })).s, 403, 'driver cannot write');
});
await test('감시단: 근로자·장비는 정해진 칸만(장비는 운전원 이름까지, 연락처 없음), 남의 기록은 못 받음, 대장 못 고침, 삼진아웃은 승인 요청만, 장비점검은 감시단 쪽만', async () => {
  const W = await makeUser('watcher', 'w' + tag, '감시단테스트');
  const wid = (await W('status')).j.user.id;
  const wk = 'wkr' + tag, pk = '감시대상' + tag + '|시험건설';
  assert.equal((await A('docs', { docs: [doc('workers', wk, { name: '감시대상' + tag, company: '시험건설', phone: '010-1234-5678', birth: '1980-01-01', job: '형틀', inDate: '2026-12-01' })] })).s, 200); del('workers', wk);
  const ws = (await syncAll(W)).j.docs;
  const w = ws.find((d) => d.id === wk);
  assert.deepEqual(Object.keys(w.data).sort(), ['company', 'id', 'inDate', 'name'], 'worker: name, company, inDate only');
  const e = ws.find((d) => d.id === eqOther);
  assert.ok(e && e.data.type === '크레인' && e.data.operator === '다른사람' && !('phone' in e.data), 'equipment: operator name yes, phone no');
  assert.ok(!ws.some((d) => ['vuln', 'records', 'plans', 'survey', 'survresp'].includes(d.store) && !d.deleted), 'hidden stores');
  assert.equal((await W('docs', { docs: [doc('workers', wk, { name: 'x', company: '시험건설' })] })).s, 403, 'cannot edit workers (would wipe fields)');
  assert.equal((await W('docs', { docs: [doc('equipment', 'eqw' + tag, { type: '지게차' })] })).s, 403, 'cannot add equipment');
  // 삼진아웃: 승인 요청만
  const v = { pkey: pk, name: '감시대상' + tag, company: '시험건설', type: '안전모 미착용', at: '2026-12-22T09:00', date: '2026-12-22', level: 1, autoLevel: 1, action: '', inspector: '감시단테스트' };
  const vu = 'vu' + tag + 'x', vw = 'vw' + tag;
  assert.equal((await U('docs', { docs: [doc('violations', vu, v)] })).s, 200); del('violations', vu);
  assert.equal((await W('docs', { docs: [doc('violations', vw + 'n', v)] })).s, 403, 'watcher cannot register a counted strike');
  assert.equal((await W('docs', { docs: [doc('violations', vw, { ...v, req: 'wait' })] })).s, 200, 'watcher sends a request'); del('violations', vw);
  const ws2 = (await syncAll(W)).j.docs;
  assert.ok(ws2.some((d) => d.id === vw) && !ws2.some((d) => d.id === vu && !d.deleted), 'watcher sees only own strikes');
  assert.equal((await W('docs', { docs: [doc('violations', vw, { ...v, req: '' })] })).s, 403, 'watcher cannot approve own request');
  assert.equal((await U('docs', { docs: [doc('violations', vw, { ...v, req: '', apv: { by: 'u' } })] })).s, 403, 'user without strike.approve cannot approve');
  assert.equal((await M('docs', { docs: [doc('violations', vw, { ...v, req: '', apv: { by: '관리자테스트', at: '2026-12-22T10:00' }, level: 2, autoLevel: 2, action: '교육', edu: { done: false } })] })).s, 200, 'manager approves and sets the level');
  assert.equal((await W('docs', { docs: [doc('violations', vw, { ...v, req: '', level: 1 })] })).s, 403, 'watcher cannot change it after approval');
  // 장비점검: 감시단 쪽 기록만
  const ck = (id) => doc('eqchecks', id, { equipId: eqOther, mon: '2026-12-21', days: {} });
  const wch = 'wkw-' + eqOther + '-' + tag, mgr = 'wk-' + eqOther + '-' + tag;
  assert.equal((await W('docs', { docs: [ck(wch)] })).s, 200, 'watcher checks any equipment'); del('eqchecks', wch);
  const wdp = 'wdw-' + eqOther + '-2026-12-22';
  assert.equal((await W('docs', { docs: [doc('eqchecks', wdp, { kind: 'dayPhoto', track: 'wch', date: '2026-12-22', equipId: eqOther, photos: [] })] })).s, 200, 'watcher daily photo'); del('eqchecks', wdp);
  assert.equal((await W('docs', { docs: [ck(mgr + 'w')] })).s, 403, 'watcher cannot write the manager check');
  assert.equal((await A('docs', { docs: [ck(mgr)] })).s, 200); del('eqchecks', mgr);
  const ws3 = (await syncAll(W)).j.docs;
  assert.ok(ws3.some((d) => d.id === wch) && !ws3.some((d) => d.id === mgr && !d.deleted), 'watcher sees only watcher checks');
  // 음주: 남의 기록은 안 받고 이전 적발 횟수만 물음
  const al = 'al' + tag;
  assert.equal((await A('docs', { docs: [doc('alcohol', al, { pkey: pk, name: 'x', value: 0.05, judge: '작업중지', badNo: 1, void: false })] })).s, 200); del('alcohol', al);
  assert.ok(!(await syncAll(W)).j.docs.some((d) => d.id === al && !d.deleted), 'watcher does not get others alcohol records');
  const pr = await W('alc/prev', { pkey: pk });
  assert.equal(pr.s, 200); assert.equal(pr.j.bad, 1); assert.equal(pr.j.ban, false, 'not banned yet');
  assert.equal((await D('alc/prev', { pkey: pk })).s, 403, 'driver cannot ask');
  // 볼 수 있는 범위 표시: 역할마다 다르고, 같은 사람은 그대로 (바뀌면 폰이 전체를 다시 받음)
  const sig = async (c) => (await c('sync?since=' + Date.now())).j.view;
  assert.ok(await sig(W)); assert.equal(await sig(W), await sig(W)); assert.notEqual(await sig(W), await sig(M));
  // 잠긴 권한: 운영자가 켜도 감시단에겐 안 감
  const pm = (await W('status')).j.perms || (await W('me')).j.perms;
  if (pm) assert.ok(!pm.includes?.('workers.edit') && !pm['workers.edit'], 'locked permission stays off');
  assert.ok(wid);
});
await test('위험성평가: 순회 평가는 관리자·운영자, 사용자는 보기만, 운전원은 못 봄; 설문은 로그인 없이 내고 같은 폰은 한 번, 마감 뒤엔 못 냄', async () => {
  const rid = 'rk' + tag, sid = 'sv' + tag + 'abcdefghijklmnopqrstuvwxyz';
  const ev = { cat: 'rk', date: '2026-12-14', place: '시험동', company: '시험건설', people: ['가'], photos: [], signName: '가', sign: '', hz: [{ kind: '추락', p: 3, s: 3, fix: '난간' }] };
  assert.equal((await U('docs', { docs: [{ store: 'risk', id: rid + 'u', data: ev }] })).s, 403, 'user cannot write 순회 평가');
  assert.equal((await M('docs', { docs: [{ store: 'risk', id: rid, data: ev }] })).s, 200, 'manager writes');
  cleanup.push(() => A('docs/delete', { store: 'risk', id: rid }));
  assert.ok((await syncAll(U)).j.docs.some((d) => d.store === 'risk' && d.id === rid), 'user sees it');
  assert.ok(!(await syncAll(D)).j.docs.some((d) => d.store === 'risk'), 'driver does not');
  const q = [{ id: 'q1', no: '1', t: '알고 있다', type: 'one', opts: ['예', '아니오'], req: true }, { id: 'q2', t: '의견', type: 'text', opts: [], req: false }];
  const sv = { cat: 'rk', title: '시험 설문', at: Date.now(), exp: Date.now() + 600e3, closed: false, langs: ['ko', 'vi'], form: { q, tr: { vi: { '알고 있다': 'Biết' } } }, cos: { 시험건설: ['형틀'] } };
  assert.equal((await U('docs', { docs: [{ store: 'survey', id: sid, data: sv }] })).s, 403, 'user cannot open a survey');
  assert.equal((await M('docs', { docs: [{ store: 'survey', id: sid, data: sv }] })).s, 200, 'manager opens a survey');
  cleanup.push(() => A('docs/delete', { store: 'survey', id: sid }));
  const P = client();
  const f = await P('survey/open/' + sid);
  assert.equal(f.s, 200); assert.equal(f.j.form.tr.vi['알고 있다'], 'Biết'); assert.deepEqual(f.j.cos, { 시험건설: ['형틀'] });
  const sign = 'data:image/png;base64,' + 'iVBORw0KGgoA' + 'A'.repeat(400);
  const ans = { dev: 'd' + tag + 'xxxxxxxxxxxxxxxx', lang: 'vi', company: '시험건설', job: '형틀', name: 'NGUYEN', sign, agree: true, ans: { q1: 0, q2: 'nguy hiểm' } };
  assert.equal((await P('survey/open/' + sid, { ...ans, sign: '' })).j.code, 'sign', 'signature required');
  assert.equal((await P('survey/open/' + sid, { ...ans, agree: false })).j.code, 'agree', 'consent required');
  assert.equal((await P('survey/open/' + sid, { ...ans, ans: { q2: 'x' } })).j.code, 'need', 'required question');
  assert.equal((await P('survey/open/' + sid, ans)).s, 200, 'worker submits without login');
  assert.equal((await P('survey/open/' + sid, ans)).j.code, 'dup', 'same phone once');
  assert.equal((await M('survey/' + sid + '/count')).j.n, 1);
  assert.equal((await D('survey/' + sid + '/count')).s, 403, 'driver cannot count');
  const r = (await syncAll(U)).j.docs.find((d) => d.store === 'survresp' && d.data && d.data.sid === sid);
  assert.ok(r && /^\/api\/blob\//.test(r.data.sign), 'signature stored as a blob');
  assert.equal(r.data.ans.q2, 'nguy hiểm');
  assert.equal((await M('docs', { docs: [{ store: 'survey', id: sid, data: { ...sv, closed: true } }] })).s, 200);
  assert.equal((await P('survey/open/' + sid)).j.code, 'closed');
  assert.equal((await P('survey/open/' + sid, { ...ans, dev: 'e' + tag + 'yyyyyyyyyyyyyyyy' })).j.code, 'closed', 'closed survey takes no answers');
  assert.equal((await U('docs/delete', { store: 'survey', id: sid })).s, 403, 'user cannot delete the survey');
  assert.equal((await M('docs/delete', { store: 'survey', id: sid })).s, 200, 'opener deletes; answers go with it');
  assert.ok(!(await syncAll(U)).j.docs.some((d) => d.store === 'survresp' && !d.deleted && d.data && d.data.sid === sid));
});

await test('backups: create, list, download without password hashes', async () => {
  const c = await A('admin/backups', {});
  assert.equal(c.s, 200);
  const l = await A('admin/backups');
  assert.ok(l.j.backups.some((b) => b.name === c.j.name));
  const d = await A(`admin/backups/${c.j.name}`);
  assert.equal(d.s, 200);
  assert.ok(!JSON.stringify(d.j).includes('pw_hash'));
});

for (const f of cleanup.reverse()) await f();
for (const r of results) console.log(r.join('  '));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
