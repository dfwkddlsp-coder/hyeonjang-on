// 일일 안전현황(대시보드): 출입 기록을 내려줌 (대장과 맞추기·집계는 앱 features/dash.js).
// 출입 기록은 사무실 PC(tools/jone-pc)가 J-ONE에서 읽어 전송 키로 /api/jone/push 에 올림.
import { body, fail, json, uid } from '../lib/http.js';
import { sha256, safeEq } from '../lib/crypto.js';
import { requirePerm } from '../lib/perms.js';
import { requireAdmin } from '../lib/session.js';
import { cleanRows, joneGet, jonePrune, jonePut, kstDate } from '../lib/jone.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/dash?date=YYYY-MM-DD → { date, at, rows, hist:[{d,n}] (그 날까지 7일), status }
async function get({ req, env, url }) {
  await requirePerm(req, env, 'dash.view', '안전현황을 볼 권한이 없습니다');
  const date = url.searchParams.get('date') || kstDate();
  if (!DATE.test(date)) fail(400, '날짜 형식');
  const day = await joneGet(env, date) || { at: 0, rows: [] };
  const from = kstDate(Date.parse(date + 'T00:00:00+09:00'), -6);
  const hist = (await env.DB.prepare("SELECT id, json_array_length(data,'$.rows') n FROM docs WHERE store='jone' AND id>=? AND id<=? ORDER BY id")
    .bind(from, date).all()).results.map((r) => ({ d: r.id, n: r.n || 0 }));
  const st = await joneGet(env, 'status') || {}, key = await joneGet(env, 'key');
  return json({ date, at: day.at, rows: day.rows, hist,
    status: { ok: !!st.ok, at: st.at || 0, tried: st.tried || 0, err: st.err || '', pc: !!key } });
}

// POST /api/jone/push  (Authorization: Bearer <전송 키>, 로그인 없음)
//   { date:'YYYY-MM-DD', rows:[{n,b,co,t,o}] } → 그 날 출입 기록을 통째로 바꿈 · { err } → 사무실 PC가 실패를 알림
async function push({ req, env }) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer ([a-f0-9]{48})$/);
  const key = await joneGet(env, 'key');
  if (!m || !key || !safeEq(await sha256(m[1]), key.h)) fail(401, '전송 키가 맞지 않습니다');
  const b = await body(req), st = await joneGet(env, 'status') || {};
  await jonePut(env, 'key', { ...key, last: Date.now() });
  if (b.err) {
    await jonePut(env, 'status', { ...st, ok: false, err: String(b.err).slice(0, 200), tried: Date.now() });
    return json({ ok: true });
  }
  if (!DATE.test(b.date || '') || b.date > kstDate(Date.now(), 1) || b.date < kstDate(Date.now(), -7)) fail(400, '날짜 형식');
  const rows = cleanRows(b.rows);
  await jonePut(env, b.date, { at: Date.now(), rows });
  if (b.date === kstDate()) await jonePut(env, 'status', { at: Date.now(), ok: true, err: '', n: rows.length, date: b.date });
  await jonePrune(env);
  return json({ ok: true, n: rows.length });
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
    await env.DB.prepare("DELETE FROM docs WHERE store='jone' AND id='key'").run();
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
