// J-ONE(제일건설 스마트위험성평가, next.mykosha.com) 출입시간 가져오기 — 읽기만 함, J-ONE 쪽에는 아무것도 저장·변경하지 않음.
// 계정: Worker secret JONE_ID / JONE_PW (코드·DB에 없음, 값은 로그·응답에 절대 넣지 않음).
// 저장: docs store 'jone' (동기화·백업 안 됨, PRIVATE), id = 날짜 'YYYY-MM-DD' → { at, rows:[{n 성명, b 생년월일, co 협력사, t 출근, o 퇴근}] },
//       id = 'status' → { at, ok, err, n, date }. 연락처(MOBILE_NO)는 받아도 버림. KEEP_DAYS 지난 날짜는 지움.
import { stampBase } from './storage.js';

const BASE = 'https://next.mykosha.com';
const STORE = 'jone';
const KEEP_DAYS = 14;
const PAGE = 1000;
// 출입시간 조회 화면이 보내는 현장 칸. 로그인 응답(wdmLogin)에 같은 이름이 있으면 그 값을 씀
const SITE_KEYS = ['COMPANY_ID', 'PROJ_CODE', 'PROJ_NAME', 'PROJ_DEPT_NO', 'PROJ_DEPT_NM', 'PC_CD',
  'P_COMPANY_ID', 'P_COMPANY_NM', 'P_PROJ_CODE', 'P_PROJ_NAME', 'P_PROJ_DEPT_NO', 'P_PROJ_DEPT_NM'];
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

/** 한국 날짜 'YYYY-MM-DD' (offsetDays 만큼 앞뒤) */
export function kstDate(ms = Date.now(), offsetDays = 0) {
  return new Date(ms + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
}
export const kstHour = (ms = Date.now()) => new Date(ms + 9 * 3600e3).getUTCHours();

function cookiesOf(res) {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  return list.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
}
async function post(path, data, cookie) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=UTF-8', accept: 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(data),
  });
  const text = await r.text();
  return { r, j: parse(text), text };
}
/** 오류 화면 앞부분 (원인 확인용 · 태그 빼고 120자) */
const snip = (t) => String(t || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
const first = (v) => (Array.isArray(v) ? v[0] : v) || null;
const msgOf = (j) => (j && (j.rsMsg || j.msg || j.message || (j.wdmRs && j.wdmRs.rsMsg))) || '';

/** 로그인 → { cookie, info } (info = 로그인 응답의 사용자·현장 정보) */
export async function joneLogin(env) {
  if (!env.JONE_ID || !env.JONE_PW) throw new Error('J-ONE 계정이 등록되지 않았습니다 (JONE_ID / JONE_PW)');
  const { r, j, text } = await post('/common/login.do', { wdmScLogin: { USER_ID: env.JONE_ID, PASS_ID: env.JONE_PW } });
  if (!j) throw new Error(`J-ONE 로그인 응답을 읽지 못했습니다 (${r.status}${r.headers.get('server') ? ' ' + r.headers.get('server') : ''}): ${snip(text)}`);
  const info = first(j.wdmLogin);
  if (!info || !Object.keys(info).length) throw new Error('J-ONE 로그인 실패' + (msgOf(j) ? ': ' + msgOf(j) : ''));
  return { cookie: cookiesOf(r), info, keys: Object.keys(j) };
}

/** 하루치 출입 기록 (연락처는 버림) */
export async function joneDay(sess, date, fmt = 'compact') {
  const d = fmt === 'compact' ? date.replace(/-/g, '') : date;
  const site = Object.fromEntries(SITE_KEYS.map((k) => [k, sess.info[k] ?? '']));
  const seen = new Set(), rows = [];
  for (let idx = 0, guard = 0; guard < 20; guard++, idx += PAGE) {
    const { r, j } = await post('/wtlb/rtrvCmgTime/selectMain.do', {
      wdmScAll: { ...site, LAZY_IDX: idx, LAZY_LTH: PAGE, WORK_BEG_DATE: d, WORK_END_DATE: d, COOP_COMPANY_ID: '', COOP_COMPANY_NAME: '',
        MOBILE_PL_AUTH_STS: '', NACDNT_TF: '', DLY_WK_TF: '', COND_TEXT: '' },
    }, sess.cookie);
    if (!j) throw new Error(`J-ONE 출입시간 응답을 읽지 못했습니다 (${r.status})`);
    if (!Array.isArray(j.wdlMain)) throw new Error('J-ONE 출입시간 조회 실패' + (msgOf(j) ? ': ' + msgOf(j) : ''));
    for (const x of j.wdlMain) {
      const key = [x.WK_NO, x.WK_NAME, x.BD, x.WORK_DATE, x.ATTEND_TIME].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ n: String(x.WK_NAME || '').trim(), b: String(x.BD || '').trim(), co: String(x.COOP_COMPANY_NAME || '').trim(),
        t: String(x.ATTEND_TIME || '').trim(), o: String(x.LO_TIME || '').trim() });
    }
    if (j.wdlMain.length < PAGE) break;
  }
  return rows.filter((x) => x.n);
}

async function put(env, id, data) {
  const t = await stampBase(env);
  await env.DB.prepare(`INSERT INTO docs (store,id,data,deleted,created_by,updated_by,created_at,updated_at) VALUES (?1,?2,?3,0,'jone','jone',?4,?4)
    ON CONFLICT(store,id) DO UPDATE SET data=excluded.data, deleted=0, updated_at=excluded.updated_at`).bind(STORE, id, JSON.stringify(data), t).run();
}
export const joneGet = async (env, id) => parse((await env.DB.prepare('SELECT data FROM docs WHERE store=? AND id=?').bind(STORE, id).first() || {}).data);

/** 자동(cron) 가져오기: 마지막 시도가 실패면 멈춤 (계정 잠김 방지). 화면의 ↻로 한 번 성공하면 다시 돎 */
export async function joneAuto(env, opts) {
  const st = await joneGet(env, 'status');
  if (st && !st.ok && st.err) return st;
  return joneSync(env, opts);
}

/** 오늘(+ 아침 첫 실행이면 어제도 마무리) 가져와 저장. 결과·오류는 'status'에 남김 */
export async function joneSync(env, { withYesterday = false } = {}) {
  const today = kstDate();
  try {
    const sess = await joneLogin(env);
    const dates = withYesterday ? [kstDate(Date.now(), -1), today] : [today];
    let n = 0;
    for (const date of dates) {
      const rows = await joneDay(sess, date);
      await put(env, date, { at: Date.now(), rows });
      n = rows.length;
    }
    await env.DB.prepare('DELETE FROM docs WHERE store=? AND id LIKE ? AND id<?').bind(STORE, '20%', kstDate(Date.now(), -KEEP_DAYS)).run();
    const st = { at: Date.now(), ok: true, err: '', n, date: today };
    await put(env, 'status', st);
    return st;
  } catch (e) {
    const st = { ...(await joneGet(env, 'status') || {}), tried: Date.now(), ok: false, err: String(e.message || e).slice(0, 200) };
    await put(env, 'status', st);
    console.error('jone sync', st.err);
    return st;
  }
}
