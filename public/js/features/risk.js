// 현장ON — 위험성평가 (카테고리 유형 'risk'): 순회 평가 목록·작성·보기·출력. 근로자 설문은 features/risk-survey.js
// 순회 평가 = docs 'risk' {cat,date,time,place,company,work,people[],photos[],signName,sign,dong,spot,hz[{cls,kind,desc,op,p,s,fix}],na[],from}  cls·na = 분류 4가지(RISK.CLS: 분류마다 위험요인 또는 해당 없음, 모두 해당 없음은 안 됨)  (예전 기록의 owner·due·pre·post·done은 남아 있어도 안 씀)
// 위험성 = 가능성 × 중대성 (core/risk-calc.js). 권한: risk.view 보기 · risk.add 작성
'use strict';
const riskOf=cat=>RK.filter(r=>r.cat===cat).sort((a,b)=>(b.date+(b.time||'')).localeCompare(a.date+(a.time||''))||(b.at||0)-(a.at||0));
const riskCfg=()=>RISK.cfg(S.risk);
const rkLv=s=>s?`<span class="rk-lv${s.g==='상'?' hi':s.g==='하'?' lo':''}">${s.n}<small>${s.g}</small></span>`:'<span class="rk-lv lo">-<small>-</small></span>';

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
  const hi=mon.filter(r=>{const t=RISK.evalState(r).top;return t&&t.g==='상'});
  const lim=R.risk.more?all.length:30;
  host.innerHTML=`<div class="grid g3" style="gap:8px;margin-bottom:12px">
     <div class="stat"><div class="t">이번 달 평가</div><div class="n">${mon.length}<small class="muted" style="font-size:14px"> 건</small></div></div>
     <div class="stat"><div class="t">참여 근로자</div><div class="n">${mon.reduce((n,r)=>n+(r.people||[]).length,0)}<small class="muted" style="font-size:14px"> 명</small></div></div>
     <div class="stat"><div class="t">상 등급</div><div class="n">${hi.length}<small class="muted" style="font-size:14px"> 건</small></div></div></div>
   ${can('risk.add')?'<button class="btn" id="rkNew" style="width:100%;margin-bottom:12px"><i class="i i-plus"></i> 순회 평가 작성</button>':''}
   <div class="hm-sec"><h2>평가 기록</h2><span>${all.length}건</span></div>
   <div class="card list">${all.slice(0,lim).map(rkItem).join('')||'<div class="empty">아직 순회 평가가 없습니다</div>'}
   ${all.length>lim?'<button class="btn sm line" id="rkMore" style="margin-top:8px">더 보기</button>':''}</div>
   ${all.length&&can('print')?'<button class="btn sm line" id="rkPrintM" style="margin-top:8px"><i class="i i-print"></i> 이번 달 평가 출력</button>':''}`;
  const nb=$('#rkNew',host);if(nb)nb.onclick=()=>riskForm(C);
  const mb=$('#rkMore',host);if(mb)mb.onclick=()=>{R.risk.more=true;R.risk(C)};
  const pb=$('#rkPrintM',host);if(pb)pb.onclick=()=>mon.length?printPages(mon.slice().reverse().map(docRisk)):toast('이번 달 평가가 없습니다');
  $$('[data-rk]',host).forEach(el=>el.onclick=()=>riskView(C,el.dataset.rk));
}
function rkItem(r){const st=RISK.evalState(r);
  return `<div class="it" data-rk="${h(r.id)}">${rkLv(st.top)}<div class="m"><b>${h(r.place||'(장소 없음)')}</b><div class="small muted ell">${h(r.date||'')} · ${h(r.company||'')} · 참여 ${(r.people||[]).length}명 · 위험요인 ${st.n}</div></div></div>`}

/* ---------- 작성·고치기 ---------- */
function riskForm(C,ev,pre){
  if(!can('risk.add'))return toast('순회 평가를 작성할 권한이 없습니다');
  const o=ev?JSON.parse(JSON.stringify(ev)):{id:uid(),cat:C.k,date:today(),time:nowLocal().slice(11,16),place:'',company:'',work:'',people:[],photos:[],signName:'',sign:'',hz:[],...(pre||{})};
  const kinds=riskCfg().kinds.split('\n').map(s=>s.trim()).filter(Boolean);
  /* 분류: 예전 기록(분류 없이 씀)은 고칠 때 분류 검사를 하지 않음 */
  const CL=riskCfg().cls,leg=RISK.legacy(ev),ord=c=>{const k=CL.findIndex(x=>x.id===c);return k<0?CL.length:k};
  const dongs=riskCfg().places.split('\n').map(s=>s.trim()).filter(Boolean);
  /* 예전 기록(장소 한 칸)은 앞이 동 목록에 있으면 나눠 보여 줌 */
  if(o.dong===undefined){const d=dongs.find(x=>(o.place||'').startsWith(x));o.dong=d||'';o.spot=d?o.place.slice(d.length).trim():(o.place||'')}
  const spots=[...new Set(RK.map(r=>r.spot).filter(Boolean))];
  let people=o.people.slice(),HZ=o.hz.map(x=>({...x})),newSign=!o.sign,pickers={},NA=new Set(Array.isArray(o.na)?o.na:[]);
  openModal(ev?'순회 평가 고치기':'순회 평가 작성',`
   <div class="grid g2" style="gap:8px"><div><label class="f">날짜</label><input class="inp" type="date" id="rkD" value="${h(o.date)}"></div><div><label class="f">시각</label><input class="inp" type="time" id="rkTm" value="${h(o.time||'')}"></div></div>
   <label class="f">작업장</label><div class="grid g2" style="gap:8px"><select class="inp" id="rkDong"><option value="">동 고르기</option>${[...new Set([...dongs,...(o.dong&&!dongs.includes(o.dong)?[o.dong]:[])])].map(d=>`<option ${d===o.dong?'selected':''}>${h(d)}</option>`).join('')}</select>
     <input class="inp" id="rkSpot" list="rkSpl" value="${h(o.spot||'')}" placeholder="층·장소 (예: 7층 슬래브)"></div><datalist id="rkSpl">${spots.map(p=>`<option value="${h(p)}">`).join('')}</datalist>
   <div class="grid g2" style="gap:8px"><div><label class="f">업체</label>${comboHtml('rkCo','company',o.company,'업체명 직접 입력')}</div>
   <div><label class="f">작업</label><input class="inp" id="rkW" value="${h(o.work)}" placeholder="예) 거푸집 해체"></div></div>
   <label class="f">참여 근로자 <span class="muted" id="rkPn"></span></label><div id="rkFind"></div><div id="rkPeople" style="margin-top:8px"></div>
   <label class="f">참여 확인 ① 단체 사진 <span class="muted">(꼭 필요)</span></label><div id="rkPh"></div>
   <label class="f">참여 확인 ② 대표 서명 <span class="muted">(꼭 필요)</span></label>
   <select class="inp" id="rkSn"></select><div id="rkSig" style="margin-top:6px"></div>
   <div class="hm-sec" style="margin-top:18px"><h2>위험요인 도출</h2><span>${leg?'가능성 × 중대성':'분류마다 위험요인 또는 해당 없음'}</span></div>
   <div id="rkHz"></div>
   <button class="btn" id="rkSave" style="width:100%;margin-top:14px">저장</button>`,b=>{
    MODAL_GUARD=()=>confirm('작성 중인 내용이 사라집니다. 닫을까요?');
    const getPh=photoInputs($('#rkPh',b),(o.photos||[]).map(p=>typeof p==='string'?{src:p}:p),3,{cap:'사진 설명 (선택)'});
    const drawSign=()=>{const host=$('#rkSig',b);if(!newSign){host.innerHTML=`<div class="row" style="gap:8px"><img src="${h(o.sign)}" style="height:56px;background:#fff;border-radius:8px"><button type="button" class="btn sm line" id="rkReSign">다시 서명</button></div>`;$('#rkReSign',b).onclick=()=>{newSign=true;drawSign()}}else pickers.sig=sigPad(host,'대표 서명')};
    drawSign();
    const drawSn=()=>{const s=$('#rkSn',b),cur=s.value||o.signName;s.innerHTML=`<option value="">대표 서명자 고르기 (참여 근로자 중)</option>`+people.map(n=>`<option ${n===cur?'selected':''}>${h(n)}</option>`).join('')};
    const drawPeople=()=>{const co=RISK.nk($('#rkCo',b).value);const ws=co?W.filter(w=>RISK.nk(w.company)===co).map(w=>w.name).filter(Boolean):[];
      const names=[...new Set([...people,...ws])].sort((x,y)=>(people.includes(y)-people.includes(x))||x.localeCompare(y,'ko'));
      $('#rkPeople',b).innerHTML=names.length?`<div class="chips">${names.map(n=>`<button type="button" class="chip${people.includes(n)?' on':''}" data-pn="${h(n)}">${h(n)}</button>`).join('')}</div>`:'<div class="small muted">이름을 치면 근로자 대장에서 찾아 바로 고를 수 있습니다. 업체를 고르면 그 업체 사람도 여기 나옵니다.</div>';
      $('#rkPn',b).textContent=people.length?`· ${people.length}명`:'';
      $$('[data-pn]',b).forEach(x=>x.onclick=()=>{const n=x.dataset.pn;people=people.includes(n)?people.filter(y=>y!==n):[...people,n];drawPeople()});drawSn()};
    /* 업체: 근로자 대장 목록에서 고르는 선택 상자 (+ 직접 입력) */
    bindCombos(b);const coSel=$('[data-combo-for="rkCo"]',b);if(coSel){const f=coSel.onchange;coSel.onchange=()=>{f();drawPeople()}}
    $('#rkCo',b).addEventListener('input',drawPeople);
    drawPeople();
    /* 이름을 치면 근로자 대장에서 찾아 바로 넣음 (업체가 비어 있으면 그 사람 업체로) */
    personPicker($('#rkFind',b),p=>{if(!p||!p.name)return;if(!people.includes(p.name))people.push(p.name);
      if(!$('#rkCo',b).value.trim()&&p.company){$('#rkCo',b).value=p.company;if(coSel){coSel.value=[...coSel.options].some(o=>o.value===p.company)?p.company:'__custom';$('#rkCo',b).style.display=coSel.value==='__custom'?'':'none'}}
      drawPeople();haptic('tap')},{ph:'이름으로 찾기 (근로자 대장)'});
    const collect=()=>{$$('[data-hz]',b).forEach(card=>{const x=HZ[+card.dataset.hz];const v=k=>$(`[data-f="${k}"]`,card).value.trim();
      Object.assign(x,{kind:v('kind'),desc:v('desc'),op:v('op'),fix:v('fix')})})};
    /* 위험요인 카드 하나 (번호 = HZ 순서, HZ는 늘 분류 순서로 정렬) */
    const card=(x,i)=>{const sc=RISK.score(x.p,x.s);return `<div class="card" data-hz="${i}" style="margin:8px 0 0">
        <div class="row" style="gap:8px"><span class="badge">${i+1}</span><input class="inp grow" data-f="kind" value="${h(x.kind||'')}" placeholder="위험요인 (예: 추락)"><button type="button" class="btn sm line" data-hx="${i}">빼기</button></div>
        <div class="chips rk-kinds">${kinds.map(k=>`<button type="button" class="chip${x.kind===k?' on':''}" data-kk="${i}">${h(k)}</button>`).join('')}</div>
        <label class="f">분류</label><div class="seg rk-seg" style="margin:0">${CL.map(c=>`<button type="button" data-mv="${i}:${h(c.id)}" class="${x.cls===c.id?'on':''}">${h(c.s)}</button>`).join('')}</div>
        <label class="f">어떤 위험이 있나</label><textarea class="inp" data-f="desc" rows="2">${h(x.desc||'')}</textarea>
        <label class="f">근로자 의견 <span class="muted">(근로자가 한 말 그대로)</span></label><textarea class="inp" data-f="op" rows="2">${h(x.op||'')}</textarea>
        <label class="f">가능성 <span class="muted">(얼마나 자주·쉽게)</span></label><div class="seg" style="margin:0">${[1,2,3].map(n=>`<button type="button" data-p="${i}:${n}" class="${x.p===n?'on':''}">${n} ${RISK.P_LABEL[n]}</button>`).join('')}</div>
        <label class="f">중대성 <span class="muted">(다치면 얼마나)</span></label><div class="seg" style="margin:0">${[1,2,3].map(n=>`<button type="button" data-s="${i}:${n}" class="${x.s===n?'on':''}">${n} ${RISK.S_LABEL[n]}</button>`).join('')}</div>
        <div class="row rk-score" style="margin-top:8px">${sc?`<b>위험성 ${x.p} × ${x.s} = ${sc.n}</b>${rkLv(sc)}`:'<span class="muted">가능성과 중대성을 고르면 위험성이 나옵니다</span>'}</div>
        <label class="f">감소대책</label><textarea class="inp" data-f="fix" rows="2">${h(x.fix||'')}</textarea></div>`};
    const sortHz=()=>{HZ=HZ.map((x,i)=>[x,i]).sort((p,q)=>ord(p[0].cls)-ord(q[0].cls)||p[1]-q[1]).map(p=>p[0])};
    const focusHz=x=>{const el=$(`[data-hz="${HZ.indexOf(x)}"]`,b);if(el)el.scrollIntoView({block:'start',behavior:'smooth'})};
    /* 분류마다 한 칸: 살펴볼 것 · 위험요인들 · [위험요인 추가] · 해당 없음 (위험요인이 있으면 해당 없음은 안 보임) */
    const drawHz=()=>{const host=$('#rkHz',b),loose=HZ.some(x=>ord(x.cls)>=CL.length);
      const groups=[...CL,...(loose?[{id:'',t:'분류 없음',look:leg?'예전 기록 — 분류를 고르지 않아도 저장됩니다':'아래 「분류」를 골라 주세요'}]:[])];
      host.innerHTML=groups.map(c=>{const idx=HZ.map((x,i)=>i).filter(i=>c.id?HZ[i].cls===c.id:ord(HZ[i].cls)>=CL.length),na=!!c.id&&NA.has(c.id)&&!idx.length;
        return `<div class="rk-cls"><div class="rk-clh"><b>${h(c.t)}</b><span class="${idx.length?'on':''}">${idx.length?idx.length+'건':na?'해당 없음':c.id&&!leg?'아직':''}</span></div>
          ${c.look?`<div class="small muted" style="margin-top:4px">${nl(c.look)}</div>`:''}
          ${idx.map(i=>card(HZ[i],i)).join('')}
          ${c.id?`<div class="row" style="gap:16px;margin-top:8px;flex-wrap:wrap"><button type="button" class="btn sm line" data-add="${h(c.id)}"><i class="i i-plus"></i> 위험요인 추가</button>${idx.length?'':`<label class="row" style="gap:6px"><input type="checkbox" data-na="${h(c.id)}" ${na?'checked':''}> 해당 없음</label>`}</div>`:''}</div>`}).join('');
      $$('[data-hx]',host).forEach(el=>el.onclick=()=>{collect();HZ.splice(+el.dataset.hx,1);drawHz()});
      $$('[data-p],[data-s]',host).forEach(el=>el.onclick=()=>{collect();const [i,n]=(el.dataset.p||el.dataset.s).split(':').map(Number);HZ[i][el.dataset.p?'p':'s']=n;drawHz()});
      $$('[data-kk]',host).forEach(el=>el.onclick=()=>{collect();HZ[+el.dataset.kk].kind=el.textContent;drawHz()});
      $$('[data-mv]',host).forEach(el=>el.onclick=()=>{collect();const [i,c]=el.dataset.mv.split(':'),x=HZ[+i];x.cls=c;NA.delete(c);sortHz();drawHz();focusHz(x)});
      $$('[data-add]',host).forEach(el=>el.onclick=()=>{collect();const c=el.dataset.add,x={cls:c,kind:'',desc:'',op:'',p:0,s:0,fix:''};NA.delete(c);HZ.push(x);sortHz();drawHz();focusHz(x)});
      $$('[data-na]',host).forEach(el=>el.onchange=()=>{collect();if(el.checked)NA.add(el.dataset.na);else NA.delete(el.dataset.na);drawHz()});
    };
    sortHz();drawHz();
    $('#rkSave',b).onclick=async()=>{collect();
      const v=id=>$(id,b).value.trim();
      const dong=$('#rkDong',b).value,spot=v('#rkSpot');
      const rec={...o,date:v('#rkD'),time:v('#rkTm'),dong,spot,place:[dong,spot].filter(Boolean).join(' '),company:v('#rkCo'),work:v('#rkW'),people:people.slice(),photos:getPh(),signName:$('#rkSn',b).value,
        hz:HZ.map(x=>({...x,kind:x.kind,desc:x.desc,op:x.op,p:x.p||0,s:x.s||0,fix:x.fix})),
        _by:S.inspector||(ME&&ME.name)||'',at:o.at||Date.now()};
      if(!leg||NA.size)rec.na=[...NA].filter(id=>!rec.hz.some(x=>x.cls===id));
      if(newSign)rec.sign=pickers.sig&&!pickers.sig.isEmpty()?pickers.sig.data():'';
      const miss=!rec.date?'날짜':!rec.place?'작업장':!rec.company?'업체':!rec.people.length?'참여 근로자':!rec.photos.length?'단체 사진':!rec.signName?'대표 서명자':!rec.sign?'대표 서명':!rec.hz.length&&leg?'위험요인':'';
      if(miss)return toast(miss+'을(를) 넣어 주세요');
      if(!leg){const lo=rec.hz.findIndex(x=>ord(x.cls)>=CL.length);if(lo>=0)return toast(`위험요인 ${lo+1}: 분류를 골라 주세요`);const e=RISK.clsCheck(rec.hz,rec.na,CL);if(e)return toast(e)}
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
   ${rkGroups(r).map(g=>(g.c?`<div class="rk-clt">${h(g.c.t)}</div>`:'')+(g.items.length?g.items.map(([x,i])=>{const sc=RISK.score(x.p,x.s);return `<div class="card"><div class="row" style="gap:8px">${rkLv(sc)}<b class="grow">${i+1}. ${h(x.kind)}</b></div>
     ${x.desc?`<div style="margin-top:6px">${nl(x.desc)}</div>`:''}
     ${x.op?`<div class="small" style="margin-top:6px;padding:8px 10px;background:var(--chip);border-radius:8px">근로자 의견 — ${nl(x.op)}</div>`:''}
     <div class="small muted" style="margin-top:6px">가능성 ${x.p} ${RISK.P_LABEL[x.p]||''} × 중대성 ${x.s} ${RISK.S_LABEL[x.s]||''}</div>
     <div style="margin-top:6px"><b>감소대책</b> ${nl(x.fix||'')}</div>
     </div>`}).join(''):`<div class="card small muted">${g.na?'해당 없음':'—'}</div>`)).join('')}
   <div class="row" style="gap:8px;flex-wrap:wrap">${can('risk.add')?'<button class="btn" id="rvEdit">고치기</button>':''}${can('print')?'<button class="btn line" id="rvPrint"><i class="i i-print"></i> 출력</button>':''}<span class="grow"></span>${canDel(r)?'<button class="btn line" id="rvDel">삭제</button>':''}</div>`,b=>{
    const e=$('#rvEdit',b);if(e)e.onclick=()=>{closeModal();riskForm(C,r)};
    const p=$('#rvPrint',b);if(p)p.onclick=()=>printPages([docRisk(r)]);
    const d=$('#rvDel',b);if(d)d.onclick=async()=>{if(!confirm(`${r.date} ${r.place} 순회 평가를 삭제할까요?`))return;try{await remove('risk',r.id);closeModal();toast('삭제했습니다');R.plans()}catch(x){toast(x.message)}};
  });
}

/* 분류별 묶음 [{c, items:[[위험요인, 번호-1]], na}] — 예전 기록은 분류 없이 한 묶음(c:null), 분류를 안 고른 위험요인은 「분류 없음」 */
function rkGroups(r){const CL=riskCfg().cls,hz=(r.hz||[]).map((x,i)=>[x,i]),na=r.na||[];
  if(RISK.legacy(r))return [{c:null,items:hz,na:false}];
  const g=CL.map(c=>({c,items:hz.filter(([x])=>x.cls===c.id),na:na.includes(c.id)}));
  const loose=hz.filter(([x])=>!CL.some(c=>c.id===x.cls));if(loose.length)g.push({c:{id:'',t:'분류 없음',s:'분류 없음'},items:loose,na:false});return g}
/* 출력 표: 분류가 있으면 맨 앞에 분류 칸(묶어서), 해당 없음인 분류도 한 줄 */
function rkTable(r){const G=rkGroups(r),cl=!!G[0].c;
  const row=(x,i)=>{const sc=RISK.score(x.p,x.s);return `<td style="text-align:center">${i+1}</td><td><b>${h(x.kind)}</b><br>${nl(x.desc||'')}</td><td>${nl(x.op||'')}</td><td style="text-align:center">${x.p}</td><td style="text-align:center">${x.s}</td><td style="text-align:center"><b>${sc?sc.n+' '+sc.g:''}</b></td><td>${nl(x.fix||'')}</td>`};
  return `<table style="font-size:9.5pt"><tr>${cl?'<th style="width:17mm">분류</th>':''}<th style="width:6mm">No</th><th style="width:auto">위험요인 · 내용</th><th style="width:auto">근로자 의견</th><th style="width:9mm">가능성</th><th style="width:9mm">중대성</th><th style="width:12mm">위험성</th><th style="width:auto">감소대책</th></tr>
   ${G.map(g=>!cl?g.items.map(([x,i])=>`<tr>${row(x,i)}</tr>`).join(''):g.items.length?g.items.map(([x,i],k)=>`<tr>${k?'':`<td rowspan="${g.items.length}"><b>${h(g.c.s)}</b></td>`}${row(x,i)}</tr>`).join(''):`<tr><td><b>${h(g.c.s)}</b></td><td colspan="7">${g.na?'해당 없음':'—'}</td></tr>`).join('')}</table>`}

/* ---------- 출력: 위험성평가표 (순회) ---------- */
function docRisk(r){
  const img=(list,hh)=>(list||[]).slice(0,4).map(p=>`<img src="${h(p.src||p)}" style="height:${hh}mm;max-width:60mm;object-fit:cover;margin:1mm">`).join('');
  return `<div class="doc"><h1>위험성평가표 (작업장 순회)</h1><div class="site">[ ${h(S.site||'현장명')} ]</div>
   <table><tr><th>일시</th><td>${h(r.date)} ${h(r.time||'')}</td><th>작업장</th><td>${h(r.place)}</td></tr>
   <tr><th>업체</th><td>${h(r.company)}</td><th>작업</th><td>${h(r.work||'')}</td></tr>
   <tr><th>평가자</th><td>${h(r._by||'')}</td><th>대표 서명</th><td>${h(r.signName)} ${r.sign?`<img class="sigimg" src="${h(r.sign)}">`:''}</td></tr>
   <tr><th>참여 근로자</th><td colspan="3">${r.people.map(h).join(', ')} (${r.people.length}명)</td></tr></table>
   <div class="sec">위험요인 · 감소대책 <span style="font-weight:400;font-size:9pt">(위험성 = 가능성 1~3 × 중대성 1~3 · 하 1~3 / 중 4~6 / 상 7~9)</span></div>
   ${rkTable(r)}
   ${(r.photos||[]).length?`<div class="sec">단체 사진</div><div>${img(r.photos,40)}</div>`:''}
  </div>`;
}
