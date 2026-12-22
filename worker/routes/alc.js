// 음주측정 보조 API — 남의 음주 기록을 받지 않는 사람(감시단)이 측정할 때 필요한 것만 예·아니오/숫자로 알려 줌.
import { body, fail, json } from '../lib/http.js';
import { requirePerm } from '../lib/perms.js';
import { pkeyOf } from '../lib/watcher.js';

const NOT_VOID = "COALESCE(json_extract(data,'$.void'),0) IN (0,'')"; // void:false 도 무효 아님

/* POST /api/alc/prev {pkey} → {bad, out, ban}
   bad: 이전 음주 적발 횟수(재측정·무효 제외) · out: 음주 영구퇴출 기록 있음 · ban: 삼진아웃 3차(승인된 것)나 대장 퇴출 표시 */
async function alcPrev({ req, env }) {
  await requirePerm(req, env, 'alc.add');
  const key = String((await body(req)).pkey || '');
  if (!key) fail(400, '잘못된 요청');
  const r = await env.DB.prepare(`SELECT COUNT(*) n, MAX(COALESCE(json_extract(data,'$.out'),0)) o FROM docs WHERE store='alcohol' AND deleted=0 AND json_extract(data,'$.pkey')=? AND ${NOT_VOID} AND COALESCE(json_extract(data,'$.retestOf'),'')='' AND COALESCE(json_extract(data,'$.badNo'),0)>0`).bind(key).first();
  const v3 = await env.DB.prepare(`SELECT 1 FROM docs WHERE store='violations' AND deleted=0 AND json_extract(data,'$.pkey')=? AND json_extract(data,'$.level')=3 AND ${NOT_VOID} AND COALESCE(json_extract(data,'$.req'),'')='' LIMIT 1`).bind(key).first();
  const bw = await env.DB.prepare("SELECT json_extract(data,'$.name') n, json_extract(data,'$.company') c FROM docs WHERE store='workers' AND deleted=0 AND json_extract(data,'$.banned')=1").all();
  const ban = !!v3 || (bw.results || []).some((w) => pkeyOf(w.n, w.c) === key);
  return json({ bad: (r && r.n) || 0, out: !!(r && r.o), ban });
}

export default [['POST', '/api/alc/prev', alcPrev]];
