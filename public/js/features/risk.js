// 현장ON — 위험성평가 (카테고리 유형 'risk'): 순회 평가 목록·작성·보기·출력. 근로자 설문은 features/risk-survey.js
// 순회 평가 = docs 'risk' {cat,date,time,place,company,work,people[],photos[],signName,sign,hz[{kind,desc,op,p,s,fix,owner,due,pre[],post[],done,doneAt}],from}
// 위험성 = 가능성 × 중대성 (core/risk-calc.js). 권한: risk.view 보기 · risk.add 작성·조치
'use strict';
const riskOf=cat=>RK.filter(r=>r.cat===cat).sort((a,b)=>(b.date+(b.time||'')).localeCompare(a.date+(a.time||''))||(b.at||0)-(a.at||0));
const riskCfg=()=>RISK.cfg(S.risk);
const rkLv=s=>s?`<span class="rk-lv${s.g==='상'?' hi':s.g==='하'?' lo':''}">${s.n}<small>${s.g}</small></span>`:'<span class="rk-lv lo">-<small>-</small></span>';
const rkDue=d=>{if(!d)return '';const n=Math.round((new Date(d+'T00:00')-new Date(today()+'T00:00'))/864e5);return n<0?`<span class="badge b3">기한 ${-n}일 지남</span>`:`<span class="badge${n<=1?' bwarn':''}">D-${n}</span>`};

R.risk=C=>{
  if(!can('risk.view')){V$().innerHTML=`<h1>${h(C.name)}</h1><div class="card empty">위험성평가를 볼 권한이 없습니다.</div>`;return}
  const tab=R.risk.tab==='survey'?'survey':'eval';
  V$().innerHTML=`<h1>${h(C.name)}</h1>
   <div class="seg" id="rkTab"><button data-t="eval" class="${tab==='eval'?'on':''}">순회 평가</button><button data-t="survey" class="${tab==='survey'?'on':''}">근로자 설문</button></div>
   <div id="rkBody"></div>`;
  $$('#rkTab button').forEach(b=>b.onclick=()=>{R.risk.tab=b.dataset.t;R.risk(C)});
  if(!SERVER)$('#rkBody').innerHTML='<div class="hint">위험성평가는 서버에 로그인해서 사용할 때만 쓸 수 있습니다.</div>';
  else if(tab==='survey')riskSurveyTab(C,$('#rkBody'));
  else riskEvalTab(C,$('#rkBody'));
};

function riskEvalTab(C,host){
  const all=riskOf(C.k),ym=today().slice(0,7),mon=all.filter(r=>(r.date||'').startsWith(ym));
  const open=all.filter(r=>RISK.evalState(r).open).sort((a,b)=>minDue(a).localeCompare(minDue(b)));
  const lim=R.risk.more?all.length:30;
  host.innerHTML=`<div class="grid g3" style="gap:8px;margin-bottom:12px">
     <div class="stat"><div class="t">이번 달 평가</div><div class="n">${mon.length}<small class="muted" style="font-size:14px"> 건</small></div></div>
     <div class="stat"><div class="t">참여 근로자</div><div class="n">${mon.reduce((n,r)=>n+(r.people||[]).length,0)}<small class="muted" style="font-size:14px"> 명</small></div></div>
     <div class="stat"><div class="t">조치 대기</div><div class="n">${open.length}<small class="muted" style="font-size:14px"> 건</small></div></div></div>
   ${can('risk.add')?'<button class="btn" id="rkNew" style="width:100%;margin-bottom:12px"><i class="i i-plus"></i> 순회 평가 작성</button>':''}
   ${open.length?`<div class="hm-sec"><h2>조치 대기</h2><span>open</span></div><div class="card list">${open.map(rkItem).join('')}</div>`:''}
   <div class="hm-sec"><h2>평가 기록</h2><span>${all.length}건</span></div>
   <div class="card list">${all.slice(0,lim).map(rkItem).join('')||'<div class="empty">아직 순회 평가가 없습니다</div>'}
   ${all.length>lim?'<button class="btn sm line" id="rkMore" style="margin-top:8px">더 보기</button>':''}</div>
   ${all.length&&can('print')?'<button class="btn sm line" id="rkPrintM" style="margin-top:8px"><i class="i i-print"></i> 이번 달 평가 출력</button>':''}`;
  const nb=$('#rkNew',host);if(nb)nb.onclick=()=>riskForm(C);
  const mb=$('#rkMore',host);if(mb)mb.onclick=()=>{R.risk.more=true;R.risk(C)};
  const pb=$('#rkPrintM',host);if(pb)pb.onclick=()=>mon.length?printPages(mon.slice().reverse().map(docRisk)):toast('이번 달 평가가 없습니다');
  $$('[data-rk]',host).forEach(el=>el.onclick=()=>riskView(C,el.dataset.rk));
}
const minDue=r=>(r.hz||[]).filter(x=>!x.done).map(x=>x.due||'9999').sort()[0]||'9999';
function rkItem(r){const st=RISK.evalState(r),due=st.open?minDue(r):'';
  return `<div class="it" data-rk="${h(r.id)}">${rkLv(st.top)}<div class="m"><b>${h(r.place||'(장소 없음)')}</b><div class="small muted ell">${h(r.date||'')} · ${h(r.company||'')} · 참여 ${(r.people||[]).length}명 · 위험요인 ${st.n}</div></div>
   ${st.open?(due!=='9999'?rkDue(due):'<span class="badge bwarn">조치 대기</span>'):'<span class="badge bok">조치 완료</span>'}</div>`}

/* ---------- 작성·고치기 ---------- */
function riskForm(C,ev,pre){
  if(!can('risk.add'))return toast('순회 평가를 작성할 권한이 없습니다');
  const o=ev?JSON.parse(JSON.stringify(ev)):{id:uid(),cat:C.k,date:today(),time:nowLocal().slice(11,16),place:'',company:'',work:'',people:[],photos:[],signName:'',sign:'',hz:[],...(pre||{})};
  const kinds=riskCfg().kinds.split('\n').map(s=>s.trim()).filter(Boolean);
  const places=[...new Set(RK.map(r=>r.place).filter(Boolean))];
  let people=o.people.slice(),HZ=o.hz.map(x=>({...x})),newSign=!o.sign,pickers={};
  openModal(ev?'순회 평가 고치기':'순회 평가 작성',`
   <div class="grid g2" style="gap:8px"><div><label class="f">날짜</label><input class="inp" type="date" id="rkD" value="${h(o.date)}"></div><div><label class="f">시각</label><input class="inp" type="time" id="rkTm" value="${h(o.time||'')}"></div></div>
   <label class="f">작업장 (동·층·장소)</label><input class="inp" id="rkP" list="rkPl" value="${h(o.place)}" placeholder="예) 101동 7층 슬래브"><datalist id="rkPl">${places.map(p=>`<option value="${h(p)}">`).join('')}</datalist>
   <div class="grid g2" style="gap:8px"><div><label class="f">업체</label><input class="inp" id="rkCo" list="companyList" value="${h(o.company)}">${companyDatalist()}</div>
   <div><label class="f">작업</label><input class="inp" id="rkW" value="${h(o.work)}" placeholder="예) 거푸집 해체"></div></div>
   <label class="f">참여 근로자 <span class="muted" id="rkPn"></span></label><div id="rkPeople"></div>
   <div class="row" style="margin-top:6px;gap:6px"><input class="inp grow" id="rkAddP" placeholder="명단에 없는 사람 이름"><button type="button" class="btn sm line" id="rkAddPb">추가</button></div>
   <label class="f">참여 확인 ① 단체 사진 <span class="muted">(꼭 필요)</span></label><div id="rkPh"></div>
   <label class="f">참여 확인 ② 대표 서명 <span class="muted">(꼭 필요)</span></label>
   <select class="inp" id="rkSn"></select><div id="rkSig" style="margin-top:6px"></div>
   <div class="hm-sec" style="margin-top:18px"><h2>위험요인</h2><span>가능성 × 중대성</span></div>
   <div class="chips" id="rkKinds">${kinds.map(k=>`<button type="button" class="chip" data-k="${h(k)}">＋ ${h(k)}</button>`).join('')}<button type="button" class="chip" data-k="">＋ 직접 쓰기</button></div>
   <div id="rkHz" style="margin-top:8px"></div>
   <button class="btn" id="rkSave" style="width:100%;margin-top:14px">저장</button>`,b=>{
    MODAL_GUARD=()=>confirm('작성 중인 내용이 사라집니다. 닫을까요?');
    const getPh=photoInputs($('#rkPh',b),(o.photos||[]).map(p=>typeof p==='string'?{src:p}:p),3,{cap:'사진 설명 (선택)'});
    const drawSign=()=>{const host=$('#rkSig',b);if(!newSign){host.innerHTML=`<div class="row" style="gap:8px"><img src="${h(o.sign)}" style="height:56px;background:#fff;border-radius:8px"><button type="button" class="btn sm line" id="rkReSign">다시 서명</button></div>`;$('#rkReSign',b).onclick=()=>{newSign=true;drawSign()}}else pickers.sig=sigPad(host,'대표 서명')};
    drawSign();
    const drawSn=()=>{const s=$('#rkSn',b),cur=s.value||o.signName;s.innerHTML=`<option value="">대표 서명자 고르기 (참여 근로자 중)</option>`+people.map(n=>`<option ${n===cur?'selected':''}>${h(n)}</option>`).join('')};
    const drawPeople=()=>{const co=RISK.nk($('#rkCo',b).value);const ws=co?W.filter(w=>RISK.nk(w.company)===co).map(w=>w.name).filter(Boolean):[];
      const names=[...new Set([...people,...ws])].sort((x,y)=>(people.includes(y)-people.includes(x))||x.localeCompare(y,'ko'));
      $('#rkPeople',b).innerHTML=names.length?`<div class="chips">${names.map(n=>`<button type="button" class="chip${people.includes(n)?' on':''}" data-pn="${h(n)}">${h(n)}</button>`).join('')}</div>`:'<div class="small muted">업체를 넣으면 근로자 대장에서 그 업체 사람이 나옵니다. 눌러서 고르세요.</div>';
      $('#rkPn',b).textContent=people.length?`· ${people.length}명`:'';
      $$('[data-pn]',b).forEach(x=>x.onclick=()=>{const n=x.dataset.pn;people=people.includes(n)?people.filter(y=>y!==n):[...people,n];drawPeople()});drawSn()};
    drawPeople();$('#rkCo',b).onchange=drawPeople;
    $('#rkAddPb',b).onclick=()=>{const n=$('#rkAddP',b).value.trim();if(!n)return;if(!people.includes(n))people.push(n);$('#rkAddP',b).value='';drawPeople()};
    const collect=()=>{$$('[data-hz]',b).forEach(card=>{const x=HZ[+card.dataset.hz];const v=k=>$(`[data-f="${k}"]`,card).value.trim();
      Object.assign(x,{kind:v('kind'),desc:v('desc'),op:v('op'),fix:v('fix'),owner:v('owner'),due:v('due'),done:$('[data-f="done"]',card).checked});
      x.pre=pickers['pre'+card.dataset.hz]();x.post=pickers['post'+card.dataset.hz]?pickers['post'+card.dataset.hz]():(x.post||[])})};
    const drawHz=()=>{const host=$('#rkHz',b);
      host.innerHTML=HZ.map((x,i)=>{const sc=RISK.score(x.p,x.s);return `<div class="card" data-hz="${i}" style="margin:0 0 8px">
        <div class="row" style="gap:8px"><span class="badge">${i+1}</span><input class="inp grow" data-f="kind" value="${h(x.kind||'')}" placeholder="위험요인 (예: 추락)"><button type="button" class="btn sm line" data-hx="${i}">빼기</button></div>
        <label class="f">어떤 위험이 있나</label><textarea class="inp" data-f="desc" rows="2">${h(x.desc||'')}</textarea>
        <label class="f">근로자 의견 <span class="muted">(근로자가 한 말 그대로)</span></label><textarea class="inp" data-f="op" rows="2">${h(x.op||'')}</textarea>
        <label class="f">가능성 <span class="muted">(얼마나 자주·쉽게)</span></label><div class="seg" style="margin:0">${[1,2,3].map(n=>`<button type="button" data-p="${i}:${n}" class="${x.p===n?'on':''}">${n} ${RISK.P_LABEL[n]}</button>`).join('')}</div>
        <label class="f">중대성 <span class="muted">(다치면 얼마나)</span></label><div class="seg" style="margin:0">${[1,2,3].map(n=>`<button type="button" data-s="${i}:${n}" class="${x.s===n?'on':''}">${n} ${RISK.S_LABEL[n]}</button>`).join('')}</div>
        <div class="row rk-score" style="margin-top:8px">${sc?`<b>위험성 ${x.p} × ${x.s} = ${sc.n}</b>${rkLv(sc)}`:'<span class="muted">가능성과 중대성을 고르면 위험성이 나옵니다</span>'}</div>
        <label class="f">감소대책</label><textarea class="inp" data-f="fix" rows="2">${h(x.fix||'')}</textarea>
        <div class="grid g2" style="gap:8px"><div><label class="f">조치 담당</label><input class="inp" data-f="owner" value="${h(x.owner||'')}"></div><div><label class="f">기한</label><input class="inp" type="date" data-f="due" value="${h(x.due||'')}"></div></div>
        <label class="f">사진 (조치 전)</label><div data-ph="pre${i}"></div>
        <label class="row small" style="gap:6px;margin-top:10px"><input type="checkbox" data-f="done" ${x.done?'checked':''}> 조치 완료</label>
        <div data-postw="${i}" ${x.done?'':'hidden'}><label class="f">사진 (조치 후)</label><div data-ph="post${i}"></div></div></div>`}).join('')||'<div class="small muted">위 단추로 위험요인을 더하세요.</div>';
      HZ.forEach((x,i)=>{pickers['pre'+i]=photoInputs($(`[data-ph="pre${i}"]`,host),(x.pre||[]),4);pickers['post'+i]=photoInputs($(`[data-ph="post${i}"]`,host),(x.post||[]),4)});
      $$('[data-hx]',host).forEach(el=>el.onclick=()=>{collect();HZ.splice(+el.dataset.hx,1);drawHz()});
      $$('[data-p],[data-s]',host).forEach(el=>el.onclick=()=>{collect();const [i,n]=(el.dataset.p||el.dataset.s).split(':').map(Number);HZ[i][el.dataset.p?'p':'s']=n;drawHz()});
      $$('[data-f="done"]',host).forEach(el=>el.onchange=()=>{$(`[data-postw="${el.closest('[data-hz]').dataset.hz}"]`,host).hidden=!el.checked})};
    drawHz();
    $$('[data-k]',b).forEach(el=>el.onclick=()=>{collect();HZ.push({kind:el.dataset.k,desc:'',op:'',p:0,s:0,fix:'',owner:'',due:'',pre:[],post:[],done:false});drawHz();const cs=$$('[data-hz]',b);cs[cs.length-1].scrollIntoView({block:'start',behavior:'smooth'})});
    $('#rkSave',b).onclick=async()=>{collect();
      const v=id=>$(id,b).value.trim();
      const rec={...o,date:v('#rkD'),time:v('#rkTm'),place:v('#rkP'),company:v('#rkCo'),work:v('#rkW'),people:people.slice(),photos:getPh(),signName:$('#rkSn',b).value,
        hz:HZ.map(x=>({kind:x.kind,desc:x.desc,op:x.op,p:x.p||0,s:x.s||0,fix:x.fix,owner:x.owner,due:x.due,pre:x.pre||[],post:x.done?(x.post||[]):[],done:!!x.done,doneAt:x.done?(x.doneAt||today()):''})),
        _by:S.inspector||(ME&&ME.name)||'',at:o.at||Date.now()};
      if(newSign)rec.sign=pickers.sig&&!pickers.sig.isEmpty()?pickers.sig.data():'';
      const miss=!rec.date?'날짜':!rec.place?'작업장':!rec.company?'업체':!rec.people.length?'참여 근로자':!rec.photos.length?'단체 사진':!rec.signName?'대표 서명자':!rec.sign?'대표 서명':!rec.hz.length?'위험요인':'';
      if(miss)return toast(miss+'을(를) 넣어 주세요');
      const bad=rec.hz.findIndex(x=>!x.kind||!RISK.score(x.p,x.s)||!x.fix);
      if(bad>=0)return toast(`위험요인 ${bad+1}: 이름·가능성·중대성·감소대책을 넣어 주세요`);
      const btn=$('#rkSave',b);btn.disabled=true;
      try{await saveConfirm('risk',rec);MODAL_GUARD=null;closeModal();toast('저장했습니다');R.plans()}catch(x){btn.disabled=false;toast(x.message)}};
  });
}

/* ---------- 보기 ---------- */
function riskView(C,id){
  const r=RK.find(x=>x.id===id);if(!r)return;const st=RISK.evalState(r);
  const ph=list=>(list||[]).length?`<div class="photos" style="margin-top:6px">${list.map(p=>`<img src="${h(p.src||p)}" loading="lazy">`).join('')}</div>`:'';
  openModal('순회 평가',`<div class="row" style="gap:10px;margin-bottom:8px">${rkLv(st.top)}<div><b style="font-size:17px">${h(r.place)}</b><div class="small muted">${h(r.date)} ${h(r.time||'')} · ${h(r.company)}${r.work?' · '+h(r.work):''} · 작성 ${h(r._by||'')}</div></div></div>
   <div class="card"><b>참여 근로자 ${r.people.length}명</b><div class="small" style="margin-top:4px">${r.people.map(h).join(', ')}</div>
     ${ph(r.photos)}<div class="row small" style="gap:8px;margin-top:8px">대표 서명 ${h(r.signName)} ${r.sign?`<img src="${h(r.sign)}" style="height:44px;background:#fff;border-radius:6px">`:''}</div></div>
   ${(r.hz||[]).map((x,i)=>{const sc=RISK.score(x.p,x.s);return `<div class="card"><div class="row" style="gap:8px">${rkLv(sc)}<b class="grow">${i+1}. ${h(x.kind)}</b>${x.done?`<span class="badge bok">조치 완료 ${h(x.doneAt||'')}</span>`:x.due?rkDue(x.due):'<span class="badge bwarn">조치 대기</span>'}</div>
     ${x.desc?`<div style="margin-top:6px">${nl(x.desc)}</div>`:''}
     ${x.op?`<div class="small" style="margin-top:6px;padding:8px 10px;background:var(--chip);border-radius:8px">근로자 의견 — ${nl(x.op)}</div>`:''}
     <div class="small muted" style="margin-top:6px">가능성 ${x.p} ${RISK.P_LABEL[x.p]||''} × 중대성 ${x.s} ${RISK.S_LABEL[x.s]||''}</div>
     <div style="margin-top:6px"><b>감소대책</b> ${nl(x.fix||'')}</div><div class="small muted">${x.owner?'담당 '+h(x.owner):''}${x.due?' · 기한 '+h(x.due):''}</div>
     ${ph(x.pre)}${x.done&&(x.post||[]).length?'<div class="small muted" style="margin-top:6px">조치 후</div>'+ph(x.post):''}</div>`}).join('')}
   <div class="row" style="gap:8px;flex-wrap:wrap">${can('risk.add')?'<button class="btn" id="rvEdit">고치기 · 조치 입력</button>':''}${can('print')?'<button class="btn line" id="rvPrint"><i class="i i-print"></i> 출력</button>':''}<span class="grow"></span>${canDel(r)?'<button class="btn line" id="rvDel">삭제</button>':''}</div>`,b=>{
    const e=$('#rvEdit',b);if(e)e.onclick=()=>{closeModal();riskForm(C,r)};
    const p=$('#rvPrint',b);if(p)p.onclick=()=>printPages([docRisk(r)]);
    const d=$('#rvDel',b);if(d)d.onclick=async()=>{if(!confirm(`${r.date} ${r.place} 순회 평가를 삭제할까요?`))return;try{await remove('risk',r.id);closeModal();toast('삭제했습니다');R.plans()}catch(x){toast(x.message)}};
  });
}

/* ---------- 출력: 위험성평가표 (순회) ---------- */
function docRisk(r){
  const img=(list,hh)=>(list||[]).slice(0,4).map(p=>`<img src="${h(p.src||p)}" style="height:${hh}mm;max-width:60mm;object-fit:cover;margin:1mm">`).join('');
  return `<div class="doc"><h1>위험성평가표 (작업장 순회)</h1><div class="site">[ ${h(S.site||'현장명')} ]</div>
   <table><tr><th>일시</th><td>${h(r.date)} ${h(r.time||'')}</td><th>작업장</th><td>${h(r.place)}</td></tr>
   <tr><th>업체</th><td>${h(r.company)}</td><th>작업</th><td>${h(r.work||'')}</td></tr>
   <tr><th>평가자</th><td>${h(r._by||'')}</td><th>대표 서명</th><td>${h(r.signName)} ${r.sign?`<img class="sigimg" src="${h(r.sign)}">`:''}</td></tr>
   <tr><th>참여 근로자</th><td colspan="3">${r.people.map(h).join(', ')} (${r.people.length}명)</td></tr></table>
   <div class="sec">위험요인 · 감소대책 <span style="font-weight:400;font-size:9pt">(위험성 = 가능성 1~3 × 중대성 1~3 · 하 1~3 / 중 4~6 / 상 7~9)</span></div>
   <table style="font-size:9.5pt"><tr><th style="width:6mm">No</th><th style="width:auto">위험요인 · 내용</th><th style="width:auto">근로자 의견</th><th style="width:9mm">가능성</th><th style="width:9mm">중대성</th><th style="width:12mm">위험성</th><th style="width:auto">감소대책</th><th style="width:22mm">담당 · 기한</th><th style="width:16mm">조치</th></tr>
   ${(r.hz||[]).map((x,i)=>{const sc=RISK.score(x.p,x.s);return `<tr><td style="text-align:center">${i+1}</td><td><b>${h(x.kind)}</b><br>${nl(x.desc||'')}</td><td>${nl(x.op||'')}</td><td style="text-align:center">${x.p}</td><td style="text-align:center">${x.s}</td><td style="text-align:center"><b>${sc?sc.n+' '+sc.g:''}</b></td><td>${nl(x.fix||'')}</td><td>${h(x.owner||'')}<br>${h(x.due||'')}</td><td style="text-align:center">${x.done?'완료<br>'+h(x.doneAt||''):'대기'}</td></tr>`}).join('')}</table>
   ${(r.photos||[]).length?`<div class="sec">단체 사진</div><div>${img(r.photos,40)}</div>`:''}
   ${(r.hz||[]).some(x=>(x.pre||[]).length||(x.post||[]).length)?`<div class="sec">위험요인 사진</div>${(r.hz||[]).map((x,i)=>(x.pre||[]).length||(x.post||[]).length?`<div style="font-size:9pt">${i+1}. ${h(x.kind)} — 조치 전 ${img(x.pre,30)}${(x.post||[]).length?' 조치 후 '+img(x.post,30):''}</div>`:'').join('')}`:''}
  </div>`;
}
