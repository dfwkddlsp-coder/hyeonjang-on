// 일일 안전현황(대시보드): J-ONE 출입 기록을 내려줌. 대장과 맞추기·집계는 앱(features/dash.js)이 함.
import { body, fail, json } from '../lib/http.js';
import { requirePerm } from '../lib/perms.js';
import { requireAdmin } from '../lib/session.js';
import { joneDay, joneGet, joneLogin, joneSync, kstDate } from '../lib/jone.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const REFRESH_GAP_MS = 5 * 60e3;

// GET /api/dash?date=YYYY-MM-DD → { date, at, rows, hist:[{d,n}] (그 날까지 7일), status }
async function get({ req, env, url }) {
  await requirePerm(req, env, 'dash.view', '안전현황을 볼 권한이 없습니다');
  const date = url.searchParams.get('date') || kstDate();
  if (!DATE.test(date)) fail(400, '날짜 형식');
  const day = await joneGet(env, date) || { at: 0, rows: [] };
  const from = kstDate(Date.parse(date + 'T00:00:00+09:00'), -6);
  const hist = (await env.DB.prepare("SELECT id, json_array_length(data,'$.rows') n FROM docs WHERE store='jone' AND id>=? AND id<=? ORDER BY id")
    .bind(from, date).all()).results.map((r) => ({ d: r.id, n: r.n || 0 }));
  const st = await joneGet(env, 'status') || {};
  return json({ date, at: day.at, rows: day.rows, hist, status: { ok: !!st.ok, at: st.at || 0, tried: st.tried || 0, err: st.err || '' } });
}

// POST /api/dash/refresh → 지금 J-ONE에서 다시 가져옴 (5분에 한 번)
async function refresh({ req, env }) {
  await requirePerm(req, env, 'dash.view', '안전현황을 볼 권한이 없습니다');
  const st = await joneGet(env, 'status') || {};
  if (Math.max(st.at || 0, st.tried || 0) > Date.now() - REFRESH_GAP_MS) return json({ ...st, skipped: true });
  return json(await joneSync(env));
}

// POST /api/jone/test { date? } → 운영자: 로그인·조회가 되는지 (값 대신 칸 이름과 건수만)
async function test({ req, env }) {
  await requireAdmin(req, env);
  const b = await body(req), date = DATE.test(b.date || '') ? b.date : kstDate(Date.now(), -1);
  try {
    const sess = await joneLogin(env);
    const out = { login: true, respKeys: sess.keys, infoKeys: Object.keys(sess.info), projName: sess.info.PROJ_NAME || '', date };
    for (const fmt of ['compact', 'dash']) {
      try { out[fmt] = (await joneDay(sess, date, fmt)).length; } catch (e) { out[fmt] = 'err: ' + String(e.message || e).slice(0, 120); }
    }
    return json(out);
  } catch (e) {
    return json({ login: false, err: String(e.message || e).slice(0, 200) });
  }
}

export default [
  ['GET', '/api/dash', get],
  ['POST', '/api/dash/refresh', refresh],
  ['POST', '/api/jone/test', test],
];
