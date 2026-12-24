// 위험성평가 계산(public/js/core/risk-calc.js)과 설문 답 정리(worker/routes/survey.js) 시험 — npm run test:risk
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { cleanAnswers, visibleQ } from '../worker/routes/survey.js';

const code = fs.readFileSync(new URL('../public/js/core/risk-calc.js', import.meta.url), 'utf8');
const util = fs.readFileSync(new URL('../public/js/core/util.js', import.meta.url), 'utf8');
const pick = (src, name) => src.split('\n').find((l) => l.startsWith(`const ${name}=`));
const R = vm.runInNewContext(`${pick(util, 'norm')}\n${code}\nRISK`);

test('위험성 점수와 등급: 하 1~3 · 중 4~6 · 상 7~9', () => {
  assert.deepEqual({ ...R.score(1, 3) }, { n: 3, g: '하' });
  assert.deepEqual({ ...R.score(2, 2) }, { n: 4, g: '중' });
  assert.deepEqual({ ...R.score(2, 3) }, { n: 6, g: '중' });
  assert.deepEqual({ ...R.score(3, 3) }, { n: 9, g: '상' });
  assert.equal(R.score(0, 3), null);
  assert.equal(R.score(4, 1), null);
});

test('기본 번역: 6개 언어, 모든 질문·보기·화면 문장에 번역이 있음', () => {
  const c = R.cfg({});
  assert.equal(c.langs.length, 6);
  for (const l of ['en', 'zh', 'vi', 'kk', 'my']) for (const s of R.strings(c)) assert.ok(R.tr(c, l, s), `${l}: ${s}`);
});

test('설정에서 고친 번역이 기본 번역보다 먼저, 한국어를 바꾸면 번역이 빔', () => {
  const c = R.cfg({ tr: { en: { 예: 'YES!' } } });
  assert.equal(R.tr(c, 'en', '예'), 'YES!');
  assert.equal(R.tr(c, 'en', '아니오'), 'No');
  assert.equal(R.tr(c, 'en', '새로 쓴 질문'), '');
});

test('설문 모양(snapshot): 고른 언어만, 2-1은 2번이 아니오일 때만', () => {
  const s = R.snapshot(R.cfg({ langs: ['ko', 'vi'] }));
  assert.deepEqual(Object.keys(s.tr), ['vi']);
  const q21 = s.q.find((q) => q.id === 'q21');
  assert.equal(R.visible(q21, { q2: 0 }), false);
  assert.equal(R.visible(q21, { q2: 2 }), true);
});

test('서버 답 정리: 안 보이는 질문은 버리고, 필수가 비면 알려 줌', () => {
  const qs = R.snapshot(R.cfg({})).q;
  assert.equal(cleanAnswers(qs, { q2: 0 }).missing, 'q1');
  const ok = cleanAnswers(qs, { q1: 0, q2: 0, q21: [1], c1: [0, 0, 9, 2], c2: [4], c3: [4], c4: [1], q5: '  계단 자재  ' });
  assert.deepEqual(ok.ans, { q1: 0, q2: 0, c1: [0, 2], c2: [4], c3: [4], c4: [1], q5: '계단 자재' });
  assert.equal(cleanAnswers(qs, { q1: 0, q2: 2 }).missing, 'q21');
  const na = { c1: [5], c2: [4], c3: [4], c4: [4] };
  assert.deepEqual(cleanAnswers(qs, { q1: 1, q2: 2, q21: [2], q21t: '못 들음', ...na }).ans, { q1: 1, q2: 2, q21: [2], q21t: '못 들음', ...na });
  assert.equal(cleanAnswers(qs, { q1: 1, q2: 0, c1: [5], c2: [4], c3: [4] }).missing, 'c4', 'category questions are required');
  assert.equal(cleanAnswers(qs, { q1: 5, q2: 0 }).missing, 'q1');
  assert.equal(visibleQ({ if: { id: 'a', v: [1] } }, { a: [0, 1] }), true);
});

test('결과 모으기', () => {
  const qs = R.snapshot(R.cfg({})).q;
  const t = R.tally(qs, [{ ans: { q1: 0, c1: [0, 2] } }, { ans: { q1: 2, c1: [0] , q5: 'abc' }, tr: { q5: '번역' } }]);
  assert.deepEqual([...t[0].cnt], [1, 0, 1]);
  assert.equal(t.find((x) => x.q.id === 'c1').cnt[0], 2);
  const q5 = t.find((x) => x.q.id === 'q5');
  assert.equal(q5.texts[0].ko, '번역');
});

test('근로자 대장 맞추기·업체별 미응답', () => {
  const W = [{ name: '김 철수', company: '○○건설', job: '형틀' }, { name: 'NGUYEN VAN A', company: '○○건설', job: '철근' }, { name: '이영희', company: '△△전기', job: '전기' }];
  assert.equal(R.matchWorker({ name: '김철수', company: '○○건설' }, W).st, 'ok');
  assert.equal(R.matchWorker({ name: 'nguyen van a', company: '다른회사' }, W).st, 'co');
  assert.equal(R.matchWorker({ name: '박', company: '○○건설' }, W).st, 'none');
  const g = R.byCompany([{ name: '김철수', company: '○○건설' }], W);
  assert.equal(g[0].co, '○○건설');
  assert.equal(g[0].resp, 1);
  assert.deepEqual([...g[0].miss.map((w) => w.name)], ['NGUYEN VAN A']);
  assert.deepEqual([...R.companies(W)['○○건설']], ['철근', '형틀']);
});

test('순회 평가 상태', () => {
  const st = R.evalState({ hz: [{ p: 3, s: 3, done: false }, { p: 1, s: 2, done: true }] });
  assert.equal(st.top.g, '상');
  assert.equal(st.open, 1);
});

test('설문 기본 질문: 분류 4가지(해당 없음 포함, 꼭 답함) + 기타 의견, 옛 3번·추가 의견은 없음, 번역 빈 칸 없음', () => {
  const c = R.cfg({}), ids = c.q.map((q) => q.id);
  assert.deepEqual([...ids.slice(-6)], ['c1', 'c2', 'c3', 'c4', 'q5', 'q4p']);
  assert.ok(!ids.includes('q3') && !ids.includes('q4'));
  for (const id of ['c1', 'c2', 'c3', 'c4']) { const q = c.q.find((x) => x.id === id); assert.equal(q.type, 'multi'); assert.ok(q.req); assert.equal(q.opts.at(-1), R.NA); }
  assert.equal(c.q.find((x) => x.id === 'q5').t, '기타 의견 사항 (고위험, 추가 반영 필요 사항 등)');
  const nos = c.q.map((q) => q.no).filter(Boolean); assert.equal(new Set(nos).size, nos.length, 'numbers unique');
  for (const l of ['en', 'zh', 'vi', 'kk', 'my']) assert.deepEqual([...R.strings(c).filter((x) => !R.tr(c, l, x))], [], l);
});

test('설정에 저장된 옛 기본 질문은 새 질문으로, 고쳐 둔 3번은 그대로', () => {
  const old = [{ id: 'q1', no: '1', t: 'A', type: 'one', opts: ['예', '아니오'] }, { id: 'q3', no: '3', t: '가장 위험하다고 느끼는 것', type: 'multi', opts: ['x', 'y'] },
    { id: 'q4p', no: '4', t: '어디서? (동·층·장소)', type: 'text', opts: [] }, { id: 'q4', no: '', t: '추가로 평가했으면 하는 위험 · 의견', type: 'text', opts: [] }, { id: 'qz', no: '9', t: '내 질문', type: 'text', opts: [] }];
  const ids = R.cfg({ q: old }).q.map((q) => q.id);
  assert.deepEqual([...ids], ['q1', 'c1', 'c2', 'c3', 'c4', 'q5', 'q4p', 'qz']);
  assert.equal(R.cfg({ q: old }).q.find((q) => q.id === 'q4p').no, '', 'old number 4 cleared');
  const mine = old.map((q) => (q.id === 'q3' ? { ...q, t: '내가 고친 3번' } : q));
  assert.deepEqual([...R.cfg({ q: mine }).q.map((q) => q.id)], old.map((q) => q.id));
});

test('순회 평가 분류: 분류마다 위험요인 또는 해당 없음, 모두 해당 없음은 안 됨, 이름은 설정이 덮음', () => {
  const c = R.cfg({ cls: [{ id: 'ppe', t: '보호구 점검', look: '' }] }).cls;
  assert.deepEqual([...c.map((x) => x.id)], ['env', 'eq', 'ppe', 'way']);
  assert.equal(c[2].t, '보호구 점검'); assert.equal(c[2].look, ''); assert.equal(c[0].t, '환경적 요인');
  const hz = [{ cls: 'env' }];
  assert.match(R.clsCheck(hz, ['eq', 'ppe'], c), /작업방법 및 순서/);
  assert.equal(R.clsCheck(hz, ['eq', 'ppe', 'way'], c), '');
  assert.match(R.clsCheck([], ['env', 'eq', 'ppe', 'way'], c), /1가지 이상/);
  assert.equal(R.legacy({ hz: [{ kind: '추락' }] }), true);
  assert.equal(R.legacy({ hz: [{ cls: 'env' }] }), false);
  assert.equal(R.legacy({ hz: [], na: ['env'] }), false);
  assert.equal(R.legacy(null), false);
});
