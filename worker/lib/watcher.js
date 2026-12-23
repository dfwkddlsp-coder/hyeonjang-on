// 감시단(watcher) 역할의 고정 규칙 — 한곳에 모음. 운영자가 권한 표에서 무엇을 켜도 아래는 바뀌지 않음.
//   보기: 근로자는 성명·업체·채용일자, 장비는 장비명·차량번호·운전원 이름·업체·관리번호·반입·반출일만 (운전원 연락처 등은 안 감) (WATCHER_KEEP, 서버가 잘라서 보냄)
//         삼진아웃·음주·위험성평가·감시단 일지는 본인이 쓴 것만, 장비점검은 감시단 점검(wkw- 점검표·wdw- 일간 사진, 옛 wpw-)만, WATCHER_HIDE는 아예 안 보냄
//   쓰기: 근로자·장비 대장은 못 고침(잘라 받은 사본으로 덮어쓰지 않게), 장비점검은 감시단 점검만,
//         삼진아웃은 승인 요청(req 'wait')만 — 승인·반려된 뒤에는 못 고침
//   권한: WATCHER_NEVER는 운영자가 켜도 감시단에게 안 감 (perms.js가 씀)

export const isWatcher = (u) => !!u && u.role === 'watcher';

export const WATCHER_NEVER = new Set(['dash.view', 'workers.edit', 'equip.add', 'equip.del', 'vuln.view', 'records.view', 'records.staff', 'risk.survey', 'file.excel', 'file.pdf',
  'qr.guest', 'qr.invite', 'join.approve', 'del.any', 'void', 'feedback.view', 'rejects.view', 'strike.add', 'strike.edu', 'strike.approve', 'eq.mgr', 'eq.drv', 'eq.other',
  'set.site', 'set.forms', 'set.eqform', 'set.excel', 'set.guide', 'set.users', 'set.records', 'set.data', 'set.perms']);

const KEEP = { workers: ['id', 'name', 'company', 'inDate'], equipment: ['id', 'no', 'type', 'plate', 'operator', 'company', 'inDate', 'outDate', 'formK', 'src', 'created', 'updated'] };
const OWN = new Set(['violations', 'alcohol', 'risk', 'watch']);
/** 감시단에게 아예 안 보내는 저장소 (SQL 목록) */
export const WATCHER_HIDE = "'vuln','plans','records','survey','survresp'";
/** 감시단 점검 기록 id: wkw- 주간 점검표 · wdw- 일간 사진(감시단은 사진을 매일) · wpw- 예전 주간 사진 */
export const WCH_ID = /^(wkw|wdw|wpw)-/;

/** 감시단이 받는 범위를 적은 글 — 위 규칙을 고치면 저절로 달라져서 폰이 전체를 다시 받음 (policy.js viewSig) */
export const watcherView = () => JSON.stringify([KEEP, [...OWN], WATCHER_HIDE, String(WCH_ID)]);

/** 보낼 사본: 감시단이면 정해 둔 칸만 */
export const redactFor = (u) => (store, data) => {
  const keep = isWatcher(u) && KEEP[store];
  return keep ? Object.fromEntries(keep.filter((k) => data[k] !== undefined).map((k) => [k, data[k]])) : data;
};

/** 동기화 행 하나를 감시단이 받나 — 감시단 규칙이 정하지 않는 저장소면 undefined (일반 규칙으로) */
export function watcherSees(u, d) {
  if (d.store === 'eqchecks') return WCH_ID.test(d.id);
  if (OWN.has(d.store)) return d.created_by === u.id;
  return undefined;
}

/** 감시단 쓰기 규칙 (old = 저장돼 있던 내용, 새 기록이면 null) */
export function checkWatcherWrite(d, old, no) {
  if (d.store === 'workers' || d.store === 'equipment') no('감시단은 근로자·장비 대장을 고칠 수 없습니다');
  if (d.store === 'eqchecks' && !WCH_ID.test(d.id)) no('감시단은 감시단 점검만 할 수 있습니다');
  if (d.store === 'violations' && old && old.req !== 'wait') no('승인·반려된 적발은 감시단이 고칠 수 없습니다');
}

/** 화면과 같은 사람 키 (public/js/core/rules.js pkey·util.js norm 과 같아야 함) */
const norm = (x) => String(x ?? '').toLowerCase().replace(/[\s\n\r()（）\-_.·]/g, '');
export const pkeyOf = (name, company) => norm(name) + '|' + norm(company);
