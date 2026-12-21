// 권한 설정 (설정 → 권한): 운영자가 앱에서 역할마다 켜고 끄는 세부 권한. 처음 값 = 예전 고정 규칙과 같음.
// 운영자(admin)는 언제나 전부 (실수로 꺼서 갇히지 않게). 저장 위치: 공유 설정 문서(settings/shared)의 perms
//   perms = { '권한키': { manager: true, user: false, driver: false, guest: false }, … }  (없는 칸은 처음 값)
//   perms._users = { 사용자id: { '권한키': true|false } }  — 사람별 예외 (사용자 관리에서 사람을 눌러 설정, 없으면 역할대로)
import { fail } from './http.js';
import { requireUser } from './session.js';

export const PERM_ROLES = ['manager', 'user', 'driver', 'guest', 'watcher'];
const M = 'manager', U = 'user', D = 'driver', G = 'guest', Wt = 'watcher';
/** 감시단(watcher)에게는 운영자가 켜도 주지 않는 권한 — 개인정보·대장 고치기·설정 (코드로 고정) */
export const WATCHER_NEVER = new Set(['dash.view', 'workers.edit', 'equip.add', 'equip.del', 'vuln.view', 'records.view', 'records.staff', 'risk.survey', 'file.excel', 'file.pdf',
  'qr.guest', 'qr.invite', 'join.approve', 'del.any', 'void', 'feedback.view', 'rejects.view', 'strike.add', 'strike.edu', 'strike.approve', 'eq.mgr', 'eq.drv', 'eq.other',
  'set.site', 'set.forms', 'set.eqform', 'set.excel', 'set.guide', 'set.users', 'set.records', 'set.data', 'set.perms']);
/** [키, 묶음, 이름, 처음에 켜진 역할, 설명(선택)] */
export const PERMS = [
  ['dash.view', '안전현황', '일일 안전현황 보기 (J-ONE 출역·인원·장비)', [M], '출입 기록(성명·생년월일·협력사)을 봄'],
  ['strike.view', '삼진아웃', '보기', [M, U, Wt], '감시단은 본인이 쓴 것만 봄'],
  ['strike.add', '삼진아웃', '적발 등록', [M, U]],
  ['strike.req', '삼진아웃', '적발 승인 요청 (승인되기 전엔 차수에 안 셈)', [Wt]],
  ['strike.approve', '삼진아웃', '승인 요청 승인·반려', [M]],
  ['strike.edu', '삼진아웃', '2차 교육 이수 처리', [M, U]],
  ['alc.view', '음주측정', '보기', [M, U, Wt], '감시단은 본인이 쓴 것만 봄'],
  ['alc.add', '음주측정', '측정 등록·재측정', [M, U, Wt]],
  ['workers.view', '근로자 대장', '보기', [M, U, Wt], '감시단은 성명·업체·채용일자만 받음'],
  ['workers.edit', '근로자 대장', '직접 추가·수정', [M, U]],
  ['equip.view', '장비 대장', '모든 장비 보기', [M, U, Wt], '끄면 본인 장비(운전원 연락처·직접 추가)만 보임'],
  ['equip.add', '장비 대장', '장비 추가·수정', [M, U, G]],
  ['equip.del', '장비 대장', '남이 추가한 장비 삭제', [M]],
  ['vuln.view', '취약근로자', '보기·등록·상담 (건강정보)', [M]],
  ['eq.mgr', '장비점검', '관리자 점검 하기', [M, U]],
  ['eq.drv', '장비점검', '운전원 점검 하기', [D, G]],
  ['eq.wch', '장비점검', '감시단 점검 하기', [Wt], '관리자·운전원 점검과 따로 기록, 출력도 따로'],
  ['eq.other', '장비점검', '다른 쪽 점검 보기', [M, U], '관리자 쪽은 운전원·감시단 점검을, 운전원 쪽은 관리자·감시단 점검을 봄 (감시단 점검 출력 포함)'],
  ['sched.view', '일정표', '보기 (홈 위 일정 공지 포함)', [M, U, D, Wt]],
  ['sched.export', '일정표', '달력 파일 받기', [M, U, D], '휴대폰 기본 달력에 넣는 월별 .ics 파일'],
  ['sched.subscribe', '일정표', '휴대폰 달력 연결', [M, U, D], '일정이 바뀌면 휴대폰 기본 달력에 저절로 반영 (사람마다 비밀 주소)'],
  ['sched.add', '일정표', '일정 추가·수정', [M, U], '엑셀로 넣기는 파일 권한(대장 엑셀 올리기)도 필요'],
  ['records.view', '카테고리 기록', '문서함·사진대지·점검표 보기·작성', [M, U]],
  ['records.staff', '카테고리 기록', '"운영자·관리자만" 항목 보기·작성', [M]],
  ['risk.view', '위험성평가', '보기 (순회 평가·설문 결과)', [M, U, Wt], '설문 응답자 이름·서명도 봄'],
  ['risk.add', '위험성평가', '순회 평가 작성·조치', [M, Wt]],
  ['risk.survey', '위험성평가', '설문 열기·마감·결과 정리', [M], '로그인 없는 설문 QR을 띄움'],
  ['watch.view', '안전감시단 일지', '보기 (모든 감시단 일지)', [M, U, Wt], '감시단은 본인 일지만 봄'],
  ['watch.add', '안전감시단 일지', '본인 일지 작성', [M, U, Wt], '성명은 로그인한 사람으로 고정, 남의 일지는 못 고침'],
  ['file.excel', '파일', '대장 엑셀 올리기', [M]],
  ['file.pdf', '파일', 'PDF 문서 올리기·순서 바꾸기', [M]],
  ['print', '출력', '확인서·점검표·사진대지 출력', [M, U]],
  ['qr.guest', '출입·초대', '임시 출입 QR 띄우기', [M]],
  ['qr.invite', '출입·초대', '초대 QR 보기·공유', [M]],
  ['join.approve', '출입·초대', '가입 신청 승인', []],
  ['del.own', '삭제·무효', '본인 글 삭제', [M, U, D, G, Wt]],
  ['del.any', '삭제·무효', '남의 글 삭제', []],
  ['void', '삭제·무효', '무효 처리 (삼진아웃·음주)', []],
  ['push', '알림·의견', '폰 알림 받기', [M]],
  ['feedback.view', '알림·의견', '받은 의견 보기', []],
  ['rejects.view', '알림·의견', '저장 거절 기록 보기', [], '서버가 거절한 저장(권한·크기 등)을 누가·왜 겪었는지'],
  ['set.site', '설정', '현장·기준', []],
  ['set.forms', '설정', '카테고리·양식·홈 배치', []],
  ['set.eqform', '설정', '장비 양식', []],
  ['set.excel', '설정', '엑셀 칸 이름', []],
  ['set.guide', '설정', '안내 봇', []],
  ['set.users', '설정', '사용자 관리 (운영자 계정은 못 건드림)', []],
  ['set.records', '설정', '기록·보고', []],
  ['set.data', '설정', '데이터·백업', []],
  ['set.perms', '설정', '권한 설정', [], '켜면 그 사람이 스스로 권한을 늘릴 수 있음'],
];
export const PERM_KEYS = new Set(PERMS.map((p) => p[0]));

/** 공유 설정의 어느 칸을 바꾸려면 어떤 권한이 필요한가 (settings/shared 쓰기 검사) */
export const SETTING_GROUPS = {
  'set.site': ['site', 'periodMonths', 'vtypes', 'levels', 'alcMode', 'alc', 'alcMsg', 'vulnAge', 'dash', 'bp', 'schedPm'],
  'set.forms': ['docCats', 'forms', 'homeLayout', 'risk', 'watch'],
  'set.eqform': ['eqItems', 'eqCheckItems', 'eqForms', 'eqExclude'],
  'set.excel': ['colAlias'],
  'set.guide': ['guide'],
  'set.users': ['joinOpen'],
  'set.perms': ['perms'],
};

const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
/** 저장된 perms를 정리: 아는 키·역할만, 없으면 처음 값 */
export function permTable(saved) {
  const out = {};
  for (const [k, , , def] of PERMS) {
    const s = saved && saved[k];
    out[k] = Object.fromEntries(PERM_ROLES.map((r) => [r, r === 'watcher' && WATCHER_NEVER.has(k) ? false : s && typeof s[r] === 'boolean' ? s[r] : def.includes(r)]));
  }
  out._users = userOverrides(saved);
  return out;
}
/** 사람별 예외 정리: 아는 권한키 + true/false만 */
export function userOverrides(saved) {
  const out = {};
  for (const [id, o] of Object.entries((saved && saved._users) || {})) {
    const c = Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => PERM_KEYS.has(k) && typeof v === 'boolean'));
    if (Object.keys(c).length) out[id] = c;
  }
  return out;
}
async function savedPerms(env) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE store='settings' AND id='shared' AND deleted=0").first();
  return (parse(r && r.data) || {}).perms || null;
}
/** 지금 저장된 권한 표 (여러 사람을 볼 때 한 번만 읽어서 permsOf에 넘김) */
export const loadPermTable = async (env) => permTable(await savedPerms(env));
/** 이 사람의 권한 목록 (Set). 요청 하나에서 여러 번 불러도 한 번만 읽음 */
export async function permsOf(env, u, table) {
  if (u._perms) return u._perms;
  let set;
  if (u.role === 'admin') set = new Set(PERM_KEYS);
  else { const t = table || (await loadPermTable(env)); set = new Set(PERMS.map((p) => p[0]).filter((k) => t[k][u.role]));
    for (const [k, on] of Object.entries(t._users[u.id] || {})) on ? set.add(k) : set.delete(k);
    if (u.role === 'watcher') for (const k of WATCHER_NEVER) set.delete(k); }
  Object.defineProperty(u, '_perms', { value: set, enumerable: false });
  return set;
}
export const can = async (env, u, p) => (await permsOf(env, u)).has(p);
/** 로그인한 사람 + 권한 하나 */
export async function requirePerm(req, env, p, msg) {
  const u = await requireUser(req, env);
  if (!(await can(env, u, p))) fail(403, msg || '권한이 없습니다 (설정 → 권한에서 운영자가 정함)');
  return u;
}
