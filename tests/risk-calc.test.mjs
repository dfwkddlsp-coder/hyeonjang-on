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
  const ok = cleanAnswers(qs, { q1: 0, q2: 0, q21: [1], q3: [0, 0, 9, 2], q4: '  계단 자재  ' });
  assert.deepEqual(ok.ans, { q1: 0, q2: 0, q3: [0, 2], q4: '계단 자재' });
  assert.equal(cleanAnswers(qs, { q1: 0, q2: 2 }).missing, 'q21');
  assert.deepEqual(cleanAnswers(qs, { q1: 1, q2: 2, q21: [2], q21t: '못 들음' }).ans, { q1: 1, q2: 2, q21: [2], q21t: '못 들음' });
  assert.equal(cleanAnswers(qs, { q1: 5, q2: 0 }).missing, 'q1');
  assert.equal(visibleQ({ if: { id: 'a', v: [1] } }, { a: [0, 1] }), true);
});

test('결과 모으기', () => {
  const qs = R.snapshot(R.cfg({})).q;
  const t = R.tally(qs, [{ ans: { q1: 0, q3: [0, 2] } }, { ans: { q1: 2, q3: [0] , q4: 'abc' }, tr: { q4: '번역' } }]);
  assert.deepEqual([...t[0].cnt], [1, 0, 1]);
  assert.equal(t.find((x) => x.q.id === 'q3').cnt[0], 2);
  const q4 = t.find((x) => x.q.id === 'q4');
  assert.equal(q4.texts[0].ko, '번역');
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
