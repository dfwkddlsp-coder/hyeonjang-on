// 현장ON — 삼진아웃 승인 요청: 감시단처럼 적발 '등록' 권한 없이 '승인 요청'(strike.req)만 있는 사람이 낸 적발.
//   v.req: 'wait' 승인 대기 · 'no' 반려(v.rej {reason,by,at}) · '' 또는 없음 = 정식 적발(승인되면 v.apv {by,at})
//   승인 전·반려된 요청은 차수·퇴출·통계에 안 셈 (rules.js vOn). 차수·조치·교육은 승인하는 사람이 정함 (strike.approve).
//   서버 규칙: worker/lib/policy.js checkWrite·checkUpdate, worker/lib/watcher.js

/** 적발을 승인 요청으로만 낼 수 있나 (등록 권한 없이 요청 권한만) */
const strikeReqOnly=()=>can('strike.req')&&!can('strike.add');
/** 승인 대기 중인 요청, 오래된 순 */
const strikeWaiting=()=>V.filter(v=>v.req==='wait'&&!v.void).sort((a,b)=>a.at.localeCompare(b.at));
/** 목록 한 줄의 상태 배지 */
const strikeReqBadge=v=>`<span class="badge ${v.req==='wait'?'bwarn':'bgray'}">${v.req==='wait'?'승인 대기':'반려'}</span>`;
/** 상세 창 제목 앞부분 */
const strikeTitle=v=>v.req?(v.req==='wait'?'승인 요청':'반려된 요청'):S.levels[v.level-1].name;
/** 누적 기준 자동 차수 (이 요청을 승인하면 몇 차인가) */
const strikeAutoLevel=v=>Math.min(strikesOf(v.pkey,v.id).length+1,3);

/** 상세 창 위 상태 카드 (+ 승인 권한이 있으면 차수·조치·승인/반려) */
function strikeReqBox(v){
  if(!v.req)return '';
  const canOk=v.req==='wait'&&!v.void&&can('strike.approve'),auto=strikeAutoLevel(v);
  const head=v.req==='wait'
    ?`<b style="color:var(--warn)">승인 대기</b> · 요청 ${h(v.inspectorOrg)} ${h(v.inspector)}<div class="small muted">승인되기 전에는 차수에 세지 않습니다.</div>`
    :`<b>반려</b> · ${h(v.rej&&v.rej.by||'')} ${v.rej?fmtDT(v.rej.at):''}<div class="small">${h(v.rej&&v.rej.reason||'')}</div>`;
  const form=canOk?`<label class="f">차수 <span class="muted">(누적 기준 자동 판정 ${auto}차)</span></label>
   <div class="chips" id="apL">${[1,2,3].map(l=>`<button type="button" class="chip${l===auto?' on':''}" data-l="${l}">${h(S.levels[l-1].name)}</button>`).join('')}</div>
   <label class="f">조치사항</label><textarea class="inp" id="apA" style="min-height:80px">${h(S.levels[auto-1].act)}</textarea>
   <div class="row" style="gap:8px;margin-top:12px"><button class="btn line" id="apNo" style="flex:1">반려</button><button class="btn" id="apOk" style="flex:2">승인</button></div>`:'';
  return `<div class="card" style="margin-bottom:12px">${head}${form}</div>`;
}

/** 승인/반려 버튼 연결 (b = 상세 창 몸통). 승인: 차수·조치·교육을 정하고, 3차면 근로자 대장에 퇴출 표시 */
function bindStrikeApprove(v,b){
  if(!$('#apOk',b))return;
  const auto=strikeAutoLevel(v),who=()=>(ME&&ME.name)||S.inspector;let L=auto;
  $$('#apL .chip',b).forEach(c=>c.onclick=()=>{L=+c.dataset.l;$$('#apL .chip',b).forEach(x=>x.classList.toggle('on',x===c));$('#apA',b).value=S.levels[L-1].act});
  const done=msg=>{closeModal();toast(msg);R[cur]()};
  $('#apOk',b).onclick=async()=>{
    const nv={...v,req:'',apv:{by:who(),at:nowLocal()},level:L,autoLevel:auto,action:$('#apA',b).value.trim(),edu:L===2?{done:false}:null};
    try{await saveConfirm('violations',nv);
      if(L===3){const w=workerByKey(v.pkey);if(w){w.banned=true;w.bannedAt=v.at;await save('workers',w)}}
      done(`${L}차로 승인했습니다`)}catch(x){toast(x.message)}};
  $('#apNo',b).onclick=async()=>{const r=prompt('반려 사유를 적어 주세요');if(!r)return;
    try{await saveConfirm('violations',{...v,req:'no',rej:{reason:r,by:who(),at:nowLocal()}});done('반려했습니다')}catch(x){toast(x.message)}};
}
