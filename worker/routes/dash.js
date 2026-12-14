// 일일 안전현황(대시보드): 출입 기록을 내려줌 (대장과 맞추기·집계는 앱 features/dash.js).
// 출입 기록은 사무실 PC(tools/jone-pc)가 J-ONE에서 읽어 전송 키로 /api/jone/push 에 올림.
import { body, fail, json, uid } from '../lib/http.js';
import { sha256, safeEq } from '../lib/crypto.js';
import { requirePerm } from '../lib/perms.js';
import { requireAdmin } from '../lib/session.js';
import { cleanPermits, cleanRows, joneDel, joneGet, jonePrune, jonePut, kstDate } from '../lib/jone.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 사용 중인 사용자·운영자 계정 이름 (출역 중 '관리자' 세기용 — 이름만 내려줌) */
const staffNames = async (env) => (await env.DB.prepare(
  "SELECT DISTINCT trim(name) AS n FROM users WHERE active=1 AND role IN ('user','admin') AND trim(name)<>''").all()).results.map((r) => r.n);

// GET /api/dash?date=YYYY-MM-DD → { date, at, rows, staff, status, permits?, permitsAt? }
async function get({ req, env, url }) {
  await requirePerm(req, env, 'dash.view', '안전현황을 볼 권한이 없습니다');
  const date = url.searchParams.get('date') || kstDate();
  if (!DATE.test(date)) fail(400, '날짜 형식');
  const [day, st, key, pm, staff] = await Promise.all([joneGet(env, date), joneGet(env, 'status'), joneGet(env, 'key'), joneGet(env, 'permits'), staffNames(env)]);
  const d = day || { at: 0, rows: [] }, s = st || {};
  return json({ date, at: d.at, rows: d.rows, staff,
    status: { ok: !!s.ok, at: s.at || 0, tried: s.tried || 0, err: s.err || '', pc: !!key },
    ...(pm ? { permits: pm.list, permitsAt: pm.at } : {}) });   // 작업허가: 사무실 PC가 한 번이라도 보냈을 때만
}

/* push 본문 세 가지 — 하나씩 처리 */
// { err } → 사무실 PC가 실패를 알림 (마지막 성공 기록은 남겨 둠)
async function pushErr(env, err) {
  const st = await joneGet(env, 'status') || {};
  await jonePut(env, 'status', { ...st, ok: false, err: String(err).slice(0, 200), tried: Date.now() });
  return json({ ok: true });
}
// { permits:[...] } → 안전작업허가 목록을 통째로 바꿈 (출입 상태는 건드리지 않음)
async function pushPermits(env, permits) {
  const list = cleanPermits(permits);
  await jonePut(env, 'permits', { at: Date.now(), list });
  return json({ ok: true, n: list.length });
}
// { date:'YYYY-MM-DD', rows:[{n,b,co,t,o}] } → 그 날 출입 기록을 통째로 바꿈 (7일 전 ~ 내일만)
async function pushDay(env, date, rows0) {
  if (!DATE.test(date || '') || date > kstDate(Date.now(), 1) || date < kstDate(Date.now(), -7)) fail(400, '날짜 형식');
  const rows = cleanRows(rows0);
  await jonePut(env, date, { at: Date.now(), rows });
  if (date === kstDate()) await jonePut(env, 'status', { at: Date.now(), ok: true, err: '', n: rows.length, date });
  await jonePrune(env);
  return json({ ok: true, n: rows.length });
}

// POST /api/jone/push  (Authorization: Bearer <전송 키>, 로그인 없음) — 키를 확인하고 본문 모양대로 나눠 보냄
async function push({ req, env }) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer ([a-f0-9]{48})$/);
  const key = await joneGet(env, 'key');
  if (!m || !key || !safeEq(await sha256(m[1]), key.h)) fail(401, '전송 키가 맞지 않습니다');
  const b = await body(req);
  await jonePut(env, 'key', { ...key, last: Date.now() });
  if (b.err) return pushErr(env, b.err);
  if (Array.isArray(b.permits)) return pushPermits(env, b.permits);
  return pushDay(env, b.date, b.rows);
}

// GET /api/jone/key → 운영자: 전송 키가 있는지, 언제 마지막으로 받았는지
async function keyInfo({ req, env }) {
  await requireAdmin(req, env);
  const key = await joneGet(env, 'key'), st = await joneGet(env, 'status') || {};
  return json({ on: !!key, at: key ? key.at : 0, last: key ? key.last || 0 : 0, ok: !!st.ok, err: st.err || '', okAt: st.at || 0 });
}
// POST /api/jone/key { off? } → 운영자: 새 전송 키 발급 (옛 키는 바로 멈춤, 키는 이때 한 번만 보여 줌) · off: 끄기
async function keySet({ req, env }) {
  await requireAdmin(req, env);
  const b = await body(req);
  if (b.off) {
    await joneDel(env, 'key');
    return json({ on: false });
  }
  const k = (uid() + uid()).slice(0, 48);
  await jonePut(env, 'key', { h: await sha256(k), at: Date.now(), last: 0 });
  return json({ on: true, key: k });
}

export default [
  ['GET', '/api/dash', get],
  ['POST', '/api/jone/push', push],
  ['GET', '/api/jone/key', keyInfo],
  ['POST', '/api/jone/key', keySet],
];
