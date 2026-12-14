// 위험성평가 근로자 설문: 관리자가 설문(docs 'survey')을 열면 교육장 화면에 QR이 뜨고,
// 근로자는 로그인 없이 /survey/#<설문 id> 에서 업체·공종·이름·서명과 답을 냄 → docs 'survresp' (동기화됨, 권한 risk.view).
// 설문 id = 무작위 40자 (주소를 아는 사람만 냄), 마감(exp)·닫힘(closed)이 지나면 못 냄. 같은 폰(기기 토큰)은 한 번만.
// 외국어로 쓴 글은 마감 뒤 관리자가 [번역]을 누르면 Workers AI(m2m100)로 한국어로 옮겨 tr에 둠 (원문은 그대로).
import { body, fail, json, now, uid } from '../lib/http.js';
import { requireUser } from '../lib/session.js';
import { can } from '../lib/policy.js';
import { sha256 } from '../lib/crypto.js';
import { extractBlobs, stampBase } from '../lib/storage.js';

const SID = /^[A-Za-z0-9]{24,64}$/;
const LANGS = new Set(['ko', 'en', 'zh', 'vi', 'kk', 'my']);
const MAX_RESP = 3000, MAX_TEXT = 500;
const MT = '@cf/meta/m2m100-1.2b';
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const err = (status, code, error) => json({ error, code }, status);

async function getSurvey(env, id) {
  if (!SID.test(id || '')) return null;
  const r = await env.DB.prepare("SELECT data, created_by FROM docs WHERE store='survey' AND id=? AND deleted=0").bind(id).first();
  const d = r && parse(r.data);
  return d ? { ...d, by: r.created_by } : null;
}
const isOpen = (s) => s && !s.closed && +s.exp > now();

/** 질문이 보이는가: q.if = {id, v:[보기 번호…]} → 그 질문 답이 v 중 하나(여러 개 고르기면 하나라도)일 때만 */
export function visibleQ(q, ans) {
  if (!q.if) return true;
  const a = ans[q.if.id], v = q.if.v || [];
  return Array.isArray(a) ? a.some((x) => v.includes(x)) : v.includes(a);
}
/** 답 정리: 질문 모양에 맞는 값만, 안 보이는 질문은 버림. 필수인데 비었으면 그 질문 id를 돌려줌 */
export function cleanAnswers(qs, raw) {
  const ans = {};
  for (const q of qs) {
    if (!visibleQ(q, ans)) continue;
    const v = raw ? raw[q.id] : undefined, n = (q.opts || []).length;
    if (q.type === 'one') { if (Number.isInteger(v) && v >= 0 && v < n) ans[q.id] = v; }
    else if (q.type === 'multi') { if (Array.isArray(v)) { const a = [...new Set(v.filter((x) => Number.isInteger(x) && x >= 0 && x < n))].sort((x, y) => x - y); if (a.length) ans[q.id] = a; } }
    else { const t = str(v, MAX_TEXT); if (t) ans[q.id] = t; }
    if (q.req && ans[q.id] === undefined) return { missing: q.id };
  }
  return { ans };
}

// GET /api/survey/open/<id> — 로그인 없음: 설문 모양(질문·번역·업체·공종)
async function openForm({ env, params: [id] }) {
  const s = await getSurvey(env, id);
  if (!s) return err(404, 'none', '없는 설문입니다');
  if (!isOpen(s)) return err(403, 'closed', '마감된 설문입니다');
  return json({ title: s.title || '', exp: s.exp, langs: s.langs || ['ko'], form: s.form || {}, cos: s.cos || {} });
}

// POST /api/survey/open/<id> {dev, lang, company, job, name, sign, agree, ans} — 로그인 없음: 답 내기
async function submit({ req, env, params: [id] }) {
  const s = await getSurvey(env, id);
  if (!s) return err(404, 'none', '없는 설문입니다');
  if (!isOpen(s)) return err(403, 'closed', '마감된 설문입니다');
  const b = await body(req);
  const dev = String(b.dev || '');
  if (!/^[A-Za-z0-9]{16,64}$/.test(dev)) fail(400, '잘못된 요청');
  const lang = LANGS.has(b.lang) ? b.lang : 'ko';
  const company = str(b.company, 40), job = str(b.job, 30), name = str(b.name, 30);
  if (!company || !job || !name) return err(400, 'need', '업체·공종·이름을 입력하세요');
  const sign = String(b.sign || '');
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sign) || sign.length > 300_000) return err(400, 'sign', '서명을 해 주세요');
  if (b.agree !== true) return err(400, 'agree', '동의에 체크해 주세요');
  const { ans, missing } = cleanAnswers((s.form && s.form.q) || [], b.ans || {});
  if (missing) return err(400, 'need', '답하지 않은 질문이 있습니다');
  const devHash = (await sha256(id + ':' + dev)).slice(0, 32);
  const dup = await env.DB.prepare("SELECT 1 FROM docs WHERE store='survresp' AND deleted=0 AND json_extract(data,'$.sid')=? AND json_extract(data,'$.dev')=?").bind(id, devHash).first();
  if (dup) return err(409, 'dup', '이 폰으로 이미 냈습니다');
  const cnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE store='survresp' AND deleted=0 AND json_extract(data,'$.sid')=?").bind(id).first();
  if (cnt && cnt.n >= MAX_RESP) return err(403, 'full', '응답을 더 받을 수 없습니다');
  const stmts = [];
  const signUrl = await extractBlobs(env, sign, s.by, stmts);
  const t = await stampBase(env), rid = uid();
  const data = { sid: id, cat: s.cat || '', lang, company, job, name, sign: signUrl, ans, at: now(), dev: devHash, byId: s.by };
  stmts.push(env.DB.prepare("INSERT INTO docs (store,id,data,deleted,created_by,updated_by,created_at,updated_at) VALUES ('survresp',?1,?2,0,?3,?3,?4,?4)")
    .bind(rid, JSON.stringify(data), s.by, t));
  await env.DB.batch(stmts);
  return json({ ok: true });
}

// GET /api/survey/<id>/count — 교육장 QR 화면: 지금까지 낸 사람 수
async function count({ req, env, params: [id] }) {
  const u = await requireUser(req, env);
  if (!(await can(env, u, 'risk.view'))) fail(403, '권한이 없습니다');
  const s = await getSurvey(env, id);
  if (!s) fail(404, '없는 설문입니다');
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE store='survresp' AND deleted=0 AND json_extract(data,'$.sid')=?").bind(id).first();
  return json({ n: r ? r.n : 0, open: isOpen(s), exp: s.exp });
}

/* 번역: 큰 언어 모델(안내 봇과 같은 Workers AI)이 미얀마어·카자흐어도 훨씬 나음, 안 되면 번역 전용 모델(m2m100) */
const LANG_EN = { ko: 'Korean', en: 'English', zh: 'Simplified Chinese', vi: 'Vietnamese', kk: 'Kazakh', my: 'Burmese (Myanmar)' };
const LLM = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const translate = async (env, text, from, to) => {
  try {
    const r = await env.AI.run(LLM, { max_tokens: 400, temperature: 0.1, messages: [
      { role: 'system', content: `You translate short texts written on a construction site (safety survey). Translate from ${LANG_EN[from]} to ${LANG_EN[to]}. Keep the meaning plain and natural. Output only the translation, no quotes or notes.` },
      { role: 'user', content: text }] });
    const out = str(r && r.response, 2000);
    if (out) return out;
  } catch {}
  const r = await env.AI.run(MT, { text, source_lang: from, target_lang: to });
  return str(r && r.translated_text, 2000);
};

// POST /api/survey/<id>/translate — 외국어로 쓴 글을 한국어로 (아직 안 옮긴 것만, 한 번에 150건까지)
async function translateResp({ req, env, params: [id] }) {
  const u = await requireUser(req, env);
  if (!(await can(env, u, 'risk.survey'))) fail(403, '권한이 없습니다');
  if (!env.AI) fail(503, '번역 기능이 연결되어 있지 않습니다');
  const s = await getSurvey(env, id);
  if (!s) fail(404, '없는 설문입니다');
  const textQ = ((s.form && s.form.q) || []).filter((q) => q.type === 'text').map((q) => q.id);
  const rows = (await env.DB.prepare("SELECT id, data FROM docs WHERE store='survresp' AND deleted=0 AND json_extract(data,'$.sid')=? AND json_extract(data,'$.lang')<>'ko' AND json_extract(data,'$.tr') IS NULL LIMIT 150").bind(id).all()).results;
  let done = 0, failed = 0, t = await stampBase(env);
  for (const r of rows) {
    const d = parse(r.data); if (!d) continue;
    const tr = {};
    try { for (const q of textQ) if (d.ans && typeof d.ans[q] === 'string' && d.ans[q]) tr[q] = await translate(env, d.ans[q], d.lang, 'ko'); }
    catch (e) { failed++; continue; }
    d.tr = tr;
    await env.DB.prepare("UPDATE docs SET data=?, updated_at=?, updated_by=? WHERE store='survresp' AND id=?").bind(JSON.stringify(d), t++, u.id, r.id).run();
    done++;
  }
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE store='survresp' AND deleted=0 AND json_extract(data,'$.sid')=? AND json_extract(data,'$.lang')<>'ko' AND json_extract(data,'$.tr') IS NULL").bind(id).first();
  return json({ done, failed, left: left ? left.n : 0 });
}

// POST /api/risk/translate {texts:[한국어…], to:[언어…]} → {out:{언어:[번역…]}} — 설정의 설문 질문 번역 초안
async function translateTexts({ req, env }) {
  const u = await requireUser(req, env);
  if (!(await can(env, u, 'set.forms'))) fail(403, '권한이 없습니다');
  if (!env.AI) fail(503, '번역 기능이 연결되어 있지 않습니다');
  const b = await body(req);
  const texts = (Array.isArray(b.texts) ? b.texts : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 60);
  const to = (Array.isArray(b.to) ? b.to : []).filter((l) => LANGS.has(l) && l !== 'ko');
  const out = {};
  for (const l of to) { out[l] = []; for (const x of texts) out[l].push(await translate(env, x, 'ko', l).catch(() => '')); }
  return json({ out });
}

export default [
  ['GET', /^\/api\/survey\/open\/([A-Za-z0-9]+)$/, openForm],
  ['POST', /^\/api\/survey\/open\/([A-Za-z0-9]+)$/, submit],
  ['GET', /^\/api\/survey\/([A-Za-z0-9]+)\/count$/, count],
  ['POST', /^\/api\/survey\/([A-Za-z0-9]+)\/translate$/, translateResp],
  ['POST', '/api/risk/translate', translateTexts],
];
