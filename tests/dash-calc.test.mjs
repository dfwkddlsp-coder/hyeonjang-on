// 안전현황 계산(public/js/core/dash-calc.js) 시험 — npm run test:dash
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../public/js/core/dash-calc.js', import.meta.url), 'utf8');
const util = fs.readFileSync(new URL('../public/js/core/util.js', import.meta.url), 'utf8');
const pick = (src, name) => src.split('\n').find((l) => l.startsWith(`const ${name}=`));
const C = vm.runInNewContext(`${pick(util, 'norm')}\n${pick(util, 'pad')}\n${code}\nDASH_CALC`);

const NOW = new Date(2026, 11, 3, 9, 0);
const CFG = { elder: 65, vuln: 60, kw: '혈압,당뇨,C1' };

test('생년월일: 8자리·6자리·주민번호 7번째 자리로 세기 판단, 잘못된 날짜는 null', () => {
  assert.deepEqual({ ...C.birth('1965-01-02', NOW) }, { key: '650102', y: 1965, m: 1, dd: 2 });
  assert.equal(C.birth('650102', NOW).y, 1965);
  assert.equal(C.birth('050102', NOW).y, 2005);
  assert.equal(C.birth('050102-3', NOW).y, 2005);
  assert.equal(C.birth('300102-1', NOW).y, 1930);
  assert.equal(C.birth('651302', NOW), null);
  assert.equal(C.birth('12', NOW), null);
});

test('만 나이: 생일 전이면 한 살 적게, 14~99 밖은 null', () => {
  assert.equal(C.age(C.birth('19611203'), NOW), 65);
  assert.equal(C.age(C.birth('19611204'), NOW), 64);
  assert.equal(C.age(C.birth('20200101'), NOW), null);
});

test('외국인: 국적 칸 우선, 없으면 외국인 칸', () => {
  assert.equal(C.isForeign({ nation: '베트남' }), true);
  assert.equal(C.isForeign({ nation: '대한민국', foreign: 'O' }), false);
  assert.equal(C.isForeign({ foreign: '없음' }), false);
  assert.equal(C.isForeign({ foreign: 'O' }), true);
});

test('사람 맞추기: 같은 사람 두 번 찍혀도 한 명·가장 이른 출근, 생년월일 없으면 이름이 하나일 때만', () => {
  const W = [{ name: '김 철수', birth: '19600101', company: 'A' }, { name: '이영희', birth: '19900505' }, { name: '이영희', birth: '19920202' }];
  const ps = C.people([
    { n: '김철수', b: '1960-01-01', t: '07:10' }, { n: '김철수', b: '1960-01-01', t: '06:50' },
    { n: '이영희', b: '', co: 'B' }, { n: '박외부', b: '19800101', co: 'C', t: '08:00' },
  ], W, NOW);
  assert.equal(ps.length, 3);
  const kim = ps.find((p) => p.n === '김철수');
  assert.equal(kim.t, '06:50'); assert.equal(kim.co, 'A'); assert.equal(kim.age, 66);
  assert.equal(ps.find((p) => p.n === '이영희').w, null); // 동명이인 둘 → 맞추지 않음
});

test('집계: 고령·취약·유소견·외국인·시간대·평균 (평균이 :60 으로 넘치지 않음)', () => {
  const W = [
    { name: 'A', birth: '19580101', note: '' },
    { name: 'B', birth: '19630101', note: '고혈압' },
    { name: 'C', birth: '19900101', note: 'C1 판정', nation: '베트남' },
  ];
  const s = C.stats([
    { n: 'A', b: '19580101', t: '06:59' }, { n: 'B', b: '19630101', t: '07:00' },
    { n: 'C', b: '19900101', t: '05:50' }, { n: 'X', b: '19700101', t: '09:30', co: '외부' },
  ], W, CFG, NOW);
  assert.equal(s.total, 4); assert.equal(s.ours, 3); assert.equal(s.ext, 1);
  assert.equal(s.elder, 1); assert.equal(s.find, 2); assert.equal(s.vuln, 3); assert.equal(s.foreign, 1);
  assert.deepEqual({ ...s.nat }, { 베트남: 1 });
  assert.deepEqual([...s.arr], [1, 0, 1, 1, 0, 0, 0, 1]);
  assert.equal(s.firstIn, '05:50');
  assert.equal(C.hm(419.7), '07:00');
});

test('관리자: 대장에 없고 이름이 사용자·운영자 계정과 같은 사람만, 외부인원에서 뺌', () => {
  const W = [{ name: '김철수', birth: '19600101' }];
  const rows = [{ n: '김철수', b: '1960-01-01' }, { n: '박 관리', b: '1980-02-02' }, { n: '최외부', b: '1985-03-03' }];
  const s = C.stats(rows, W, { ...CFG, staff: ['박관리', '김철수', ''] }, NOW);
  assert.deepEqual([s.total, s.ours, s.staff, s.ext], [3, 1, 1, 1]);
  const s0 = C.stats(rows, W, CFG, NOW);
  assert.deepEqual([s0.staff, s0.ext], [0, 2]);
});

test('작업허가: 오늘 걸린 건만, 승인요청 먼저 → 시작 순, 허가기간 글', () => {
  const L = [
    { st: 'ok', from: '2026-12-03 08:00', to: '2026-12-03 17:00' },
    { st: 'req', from: '2026-12-03 09:00', to: '2026-12-03 12:00' },
    { st: 'req', from: '2026-12-01', to: '2026-12-05' },
    { st: 'ok', from: '2026-12-02 08:00' },            // to 없음 → 그날 하루
    { st: 'req', from: '2026-12-04 08:00', to: '2026-12-04 17:00' },
  ];
  const { on, nq } = C.permitsOn(L, '2026-12-03');
  assert.deepEqual([...on.map((p) => p.from)], ['2026-12-01', '2026-12-03 09:00', '2026-12-03 08:00']);
  assert.equal(nq, 2);
  assert.equal(C.permitsOn(null, '2026-12-03').on.length, 0);
  assert.equal(C.permitPeriod(L[0]), '12.03 08:00~17:00');
  assert.equal(C.permitPeriod(L[2]), '12.01~12.05');
});

test('이번 달 일정: 월요일 시작 주차, 일요일 글은 그 주 테마, 마지막 주 다음 달 일요일 테마 포함', () => {
  const it = [['2026-11-30', '전 달'], ['2026-12-01', '교육'], ['2026-12-01', '점검'], ['2026-12-06', '1주 테마'], ['2026-12-10', '회의'],
    ['2026-12-13', '2주 테마'], ['2026-12-31', '종무'], ['2027-01-03', '5주 테마'], ['2027-01-10', '다음']].map(([date, title]) => ({ date, title }));
  const r = C.monthWeeks('2026-12-10', it);
  assert.deepEqual([r.td, r.tw], [10, 2]);
  assert.deepEqual(JSON.parse(JSON.stringify(r.weeks)), [
    { w: 1, theme: ['1주 테마'], days: [{ d: 1, items: ['교육', '점검'] }] },
    { w: 2, theme: ['2주 테마'], days: [{ d: 10, items: ['회의'] }] },
    { w: 5, theme: ['5주 테마'], days: [{ d: 31, items: ['종무'] }] },
  ]);
  assert.equal(C.monthWeeks('2026-11-03', []).weeks.length, 0);
});
