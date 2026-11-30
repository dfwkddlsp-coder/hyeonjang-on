// J-ONE(제일건설 스마트위험성평가) 출입 기록 보관. 가져오기는 사무실 PC(tools/jone-pc)가 J-ONE에서 읽어 /api/jone/push 로 보냄
// (Cloudflare 서버에서 J-ONE으로 직접 접속하면 403으로 막혀서, 2026-11-30부터 서버는 받기만 함).
// 저장: docs store 'jone' (동기화·백업 안 됨, PRIVATE)
//   id = 날짜 'YYYY-MM-DD' → { at, rows:[{n 성명, b 생년월일, co 협력사, t 출근, o 퇴근}] }   (연락처 없음, KEEP_DAYS 지나면 지움)
//   id = 'status' → { at 마지막 성공, ok, err, n, date, tried 마지막 실패 }
//   id = 'key'    → { h: 전송 키 sha256, at 발급 시각, last 마지막 사용 }   (운영자가 설정 → 데이터·백업에서 발급·끄기)
import { stampBase } from './storage.js';

const STORE = 'jone';
export const KEEP_DAYS = 14;
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

/** 한국 날짜 'YYYY-MM-DD' (offsetDays 만큼 앞뒤) */
export function kstDate(ms = Date.now(), offsetDays = 0) {
  return new Date(ms + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
}

export async function jonePut(env, id, data) {
  const t = await stampBase(env);
  await env.DB.prepare(`INSERT INTO docs (store,id,data,deleted,created_by,updated_by,created_at,updated_at) VALUES (?1,?2,?3,0,'jone','jone',?4,?4)
    ON CONFLICT(store,id) DO UPDATE SET data=excluded.data, deleted=0, updated_at=excluded.updated_at`).bind(STORE, id, JSON.stringify(data), t).run();
}
export const joneGet = async (env, id) => parse((await env.DB.prepare('SELECT data FROM docs WHERE store=? AND id=?').bind(STORE, id).first() || {}).data);
export const jonePrune = (env) =>
  env.DB.prepare('DELETE FROM docs WHERE store=? AND id LIKE ? AND id<?').bind(STORE, '20%', kstDate(Date.now(), -KEEP_DAYS)).run();

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
/** 받은 행 정리: 칸 5개만, 길이 제한, 성명 없는 행 버림 */
export const cleanRows = (rows) => (Array.isArray(rows) ? rows : []).slice(0, 5000)
  .map((x) => ({ n: clip(x && x.n, 40), b: clip(x && x.b, 20), co: clip(x && x.co, 80), t: clip(x && x.t, 20), o: clip(x && x.o, 20) }))
  .filter((x) => x.n);
