// 현장ON — 위험성평가 근로자 설문: 설문 열기(QR) · 결과 · 종이 답 입력 · 출력, 설정 → 현장 기준 → 위험성평가 카드
// 설문 = docs 'survey' {cat,title,at,exp,closed,langs,form:{q,tr},cos:{업체:[공종]}} — id(40자 무작위)가 곧 근로자 주소 /survey/#<id>
// 응답 = docs 'survresp' {sid,lang,company,job,name,sign,ans,at,tr?,paper?} — 근로자 폰은 서버 worker/routes/survey.js 로 냄
// 권한: risk.view 보기 · risk.survey 열기·마감·번역·종이 답 입력 · set.forms 질문·번역 설정
'use strict';
const svOf=cat=>SV.filter(s=>s.cat===cat).sort((a,b)=>(b.at||0)-(a.at||0));
const srOf=sid=>SR.filter(r=>r.sid===sid).sort((a,b)=>(a.at||0)-(b.at||0));
const svOpen=s=>!s.closed&&s.exp>Date.now();
const svUrl=s=>location.origin+'/survey/#'+s.id;
const svWhen=t=>{const d=new Date(t);return `${pad(d.getMonth()+1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const LANG_NAME=Object.fromEntries(RISK.LANGS);

function riskSurveyTab(C,host){
  const list=svOf(C.k);
  host.innerHTML=`${can('risk.survey')?'<div class="grid g2" style="gap:8px;margin-bottom:12px"><button class="btn" id="svNew">설문 열기 (QR)</button><button class="btn line" id="svPaper">종이 설문지 출력</button></div>':''}
   ${list.length?'':'<div class="hint">정기교육 등 근로자가 모였을 때 [설문 열기]를 누르고 화면의 QR을 띄우세요. 근로자는 자기 폰으로 찍어 로그인 없이 답합니다.</div>'}
   ${['진행 중','지난 설문'].map((t,i)=>{const L=list.filter(s=>svOpen(s)===!i);return L.length?`<div class="hm-sec"><h2>${t}</h2><span>${L.length}</span></div><div class="card list">${L.map(s=>{const n=srOf(s.id).length;
     return `<div class="it" data-sv="${h(s.id)}"><div class="m"><b>${h(s.title)}</b><div class="small muted ell">${svWhen(s.at)} ~ ${svWhen(s.exp)} · 응답 ${n}명</div></div>${svOpen(s)?'<span class="badge bok">진행 중</span>':'<span class="badge">마감</span>'}</div>`}).join('')}</div>`:''}).join('')}`;
  const nb=$('#svNew',host);if(nb)nb.onclick=()=>svNewDialog(C);
  const pb=$('#svPaper',host);if(pb)pb.onclick=()=>svPaperPrintDialog(null);
  $$('[data-sv]',host).forEach(el=>el.onclick=()=>{const s=SV.find(x=>x.id===el.dataset.sv);if(!s)return;svOpen(s)&&can('risk.survey')?svQr(C,s):svResults(C,s)});
}

function svNewDialog(C){
  const c=riskCfg(),d=new Date();
  openModal('설문 열기',`<label class="f">제목</label><input class="inp" id="svT" value="${d.getMonth()+1}월 정기교육 위험성평가 설문">
   <label class="f">받는 시간</label><div class="seg" id="svM" style="margin:0">${[30,60,90,120,180].map(m=>`<button type="button" data-m="${m}" class="${m===90?'on':''}">${m<60?m+'분':m/60+'시간'}</button>`).join('')}</div>
   <label class="f">언어 <span class="muted">(근로자가 고름)</span></label><div class="chips" id="svL">${RISK.LANGS.map(([l,n])=>`<button type="button" class="chip${c.langs.includes(l)?' on':''}" data-l="${l}" ${l==='ko'?'disabled':''}>${h(n)}</button>`).join('')}</div>
   <div class="small muted" style="margin-top:10px">질문 ${c.q.length}개 · 질문과 번역은 설정 → 현장 기준 → 위험성평가에서 고칩니다. 업체·공종 고르기 칸은 지금 근로자 대장에서 만듭니다.</div>
   <button class="btn" id="svGo" style="width:100%;margin-top:14px">열고 QR 띄우기</button>`,b=>{
    let mins=90;$$('[data-m]',b).forEach(x=>x.onclick=()=>{mins=+x.dataset.m;$$('[data-m]',b).forEach(y=>y.classList.toggle('on',y===x))});
    $$('[data-l]',b).forEach(x=>x.onclick=()=>x.classList.toggle('on'));
    $('#svGo',b).onclick=async()=>{
      if(!navigator.onLine)return toast('설문을 열려면 인터넷 연결이 필요합니다');
      const langs=$$('[data-l].on',b).map(x=>x.dataset.l);if(!langs.includes('ko'))langs.unshift('ko');
      const now=Date.now(),cfg={...c,langs};
      const s={id:uid()+uid().slice(0,8),cat:C.k,title:$('#svT',b).value.trim()||'위험성평가 설문',at:now,exp:now+mins*60e3,closed:false,langs,form:RISK.snapshot(cfg),cos:RISK.companies(W),_by:S.inspector||(ME&&ME.name)||''};
      const btn=$('#svGo',b);btn.disabled=true;
      try{await saveConfirm('survey',s);closeModal();svQr(C,s)}catch(x){btn.disabled=false;toast(x.message)}};
  });
}

/* 교육장 화면: QR + 응답 수 (5초마다) */
function svQr(C,s0){
  const url=svUrl(s0);
  openModal(s0.title,`<div class="rk-qr"><div class="q">${gqSvg(url)}</div><div style="flex:1;min-width:200px">
     <div style="font-size:22px;font-weight:800;margin-bottom:10px">폰 카메라로 찍어 주세요</div>
     <div class="small muted">응답</div><div class="rk-big"><span id="svN">${srOf(s0.id).length}</span><small style="font-size:18px" class="muted"> 명</small></div>
     <div class="small muted" id="svLeft" style="margin-top:8px"></div>
     <div class="small muted" style="margin-top:8px;word-break:break-all">${h(url)}</div></div></div>
   <div class="row" style="gap:8px;margin-top:16px;flex-wrap:wrap"><button class="btn line" id="svCopy">주소 복사</button><button class="btn line" id="svExt">30분 연장</button><span class="grow"></span><button class="btn" id="svClose">지금 마감</button><button class="btn line" id="svRes">결과</button></div>`,b=>{
    const cur=()=>SV.find(x=>x.id===s0.id)||s0;
    const tick=async()=>{if(!document.body.contains($('#svN',b)))return clearInterval(t);const s=cur();
      const m=Math.max(0,Math.round((s.exp-Date.now())/60e3));$('#svLeft',b).textContent=svOpen(s)?`${svWhen(s.exp)} 마감 · 남은 시간 ${m}분`:'마감되었습니다';
      try{const r=await api(`survey/${s.id}/count`);$('#svN',b).textContent=r.n}catch(x){}};
    const t=setInterval(tick,5000);tick();
    $('#svCopy',b).onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(url).then(()=>toast('주소를 복사했습니다'),()=>toast(url))};
    $('#svExt',b).onclick=async()=>{const s=cur();try{await saveConfirm('survey',{...s,closed:false,exp:Math.max(s.exp,Date.now())+30*60e3});toast('30분 늘렸습니다');tick()}catch(x){toast(x.message)}};
    $('#svClose',b).onclick=async()=>{if(!confirm('설문을 마감할까요? 근로자는 더 낼 수 없습니다.'))return;try{await saveConfirm('survey',{...cur(),closed:true});clearInterval(t);closeModal();await Sync.run();svResults(C,cur(),true)}catch(x){toast(x.message)}};
    $('#svRes',b).onclick=async()=>{clearInterval(t);closeModal();await Sync.run().catch(()=>{});svResults(C,cur())};
  });
}

/* 결과: 질문별 집계 · 의견(원문+번역) · 업체별 · 응답자 명단 */
function svResults(C,s,afterClose){
  const rs=srOf(s.id),T=RISK.tally(s.form.q,rs),G=RISK.byCompany(rs,W),moved=new Set(RK.map(r=>r.from).filter(Boolean));
  const untr=rs.filter(r=>r.lang!=='ko'&&!r.tr&&s.form.q.some(q=>q.type==='text'&&(r.ans||{})[q.id])).length;
  const bar=(l,n,tot)=>`<div class="rk-bar"><div class="l"><span>${h(l)}</span><span>${n}명${tot?` · ${Math.round(n*100/tot)}%`:''}</span></div><div class="tr"><i style="width:${tot?Math.round(n*100/tot):0}%"></i></div></div>`;
  const qNo=q=>q.no?q.no+'. ':'';
  openModal(s.title,`<div class="small muted">${svWhen(s.at)} ~ ${svWhen(s.exp)} · ${svOpen(s)?'진행 중':'마감'} · 언어 ${s.langs.map(l=>LANG_NAME[l]).join(', ')}</div>
   <div class="grid g3" style="gap:8px;margin:10px 0"><div class="stat"><div class="t">응답</div><div class="n">${rs.length}<small class="muted" style="font-size:14px"> 명</small></div></div>
   ${T.filter(t=>t.q.type==='one').slice(0,2).map(t=>`<div class="stat"><div class="t ell">${h((t.q.no?t.q.no+'번 ':'')+'「'+t.q.opts[0]+'」')}</div><div class="n">${t.n?Math.round(t.cnt[0]*100/t.n):0}<small class="muted" style="font-size:14px"> %</small></div></div>`).join('')}</div>
   ${untr&&can('risk.survey')?`<div class="hint">외국어로 쓴 글 ${untr}건이 아직 번역되지 않았습니다. <button class="btn sm" id="svTr">한국어로 번역</button></div>`:''}
   ${T.map(t=>`<div class="card"><b>${h(qNo(t.q)+t.q.t)}</b> <span class="small muted">${t.n}명 답함</span>
     ${t.q.type==='text'?(t.texts.length?t.texts.map(x=>`<div class="rk-cm">${h(x.text)}${x.ko&&x.ko!==x.text?`<div style="margin-top:4px"><b>번역</b> ${h(x.ko)}</div>`:''}
       <div class="small muted row" style="margin-top:6px;gap:8px"><span class="grow">${h(x.resp.company)} · ${h(x.resp.name)} · ${h(LANG_NAME[x.resp.lang]||'')}</span>${t.q.id==='q4p'?'':moved.has(x.resp.id)?'<span class="badge bok">평가로 옮김</span>':can('risk.add')?`<button class="btn sm line" data-mv="${h(x.resp.id)}|${h(t.q.id)}">평가로 옮기기</button>`:''}</div></div>`).join(''):'<div class="small muted">없음</div>')
     :t.q.opts.map((o,i)=>bar(o,t.cnt[i],t.n)).join('')}</div>`).join('')}
   <div class="card"><b>업체별 응답</b> <span class="small muted">근로자 대장 인원과 비교 · 눌러서 안 낸 사람 보기</span>
     <table class="rk-tbl" style="margin-top:6px"><tr><th>업체</th><th>대장</th><th>응답</th><th></th></tr>${G.map((g,i)=>`<tr data-gi="${i}" style="cursor:pointer"><td>${h(g.co)}</td><td>${g.total}</td><td>${g.resp}</td><td class="small muted">${g.miss.length?`안 낸 사람 ${g.miss.length}`:''}</td></tr><tr hidden data-gm="${i}"><td colspan="4" class="small">${g.miss.map(w=>h(w.name)).join(', ')||'-'}</td></tr>`).join('')}</table></div>
   <div class="card"><b>응답자 명단</b> <span class="small muted">${rs.length}명 · 이름+업체로 근로자 대장과 맞춤</span>
     <table class="rk-tbl" style="margin-top:6px"><tr><th>이름</th><th>업체 · 공종</th><th>서명</th><th></th></tr>${rs.map(r=>{const m=RISK.matchWorker(r,W);
       return `<tr><td><b>${h(r.name)}</b><div class="small muted">${svWhen(r.at)} · ${h(LANG_NAME[r.lang]||'')}</div></td><td>${h(r.company)}<div class="small muted">${h(r.job)}</div></td><td>${r.sign?`<img src="${h(r.sign)}">`:r.paper?'<span class="small muted">종이</span>':''}</td>
       <td>${m.st==='ok'?'':`<span class="badge bwarn" title="${m.st==='co'?'대장에는 '+h(m.w.company)+' 소속':'대장에 없는 이름'}">${m.st==='co'?'업체 다름':'대장에 없음'}</span>`}${canDel(r)&&can('risk.survey')?` <button class="btn sm line" data-rdel="${h(r.id)}">삭제</button>`:''}</td></tr>`}).join('')}</table></div>
   <div class="row" style="gap:8px;flex-wrap:wrap">${can('risk.survey')?'<button class="btn line" id="svAdd">종이 답 입력</button>':''}${can('print')?'<button class="btn line" id="svPr"><i class="i i-print"></i> 결과·명단 출력</button>':''}
     ${svOpen(s)&&can('risk.survey')?'<button class="btn line" id="svQ">QR 다시 띄우기</button>':''}<span class="grow"></span>${canDel(s)?'<button class="btn line" id="svDel">설문 삭제</button>':''}</div>`,b=>{
    const re=()=>{closeModal();svResults(C,SV.find(x=>x.id===s.id)||s)};
    $$('[data-gi]',b).forEach(tr=>tr.onclick=()=>{const m=$(`[data-gm="${tr.dataset.gi}"]`,b);m.hidden=!m.hidden});
    const trb=$('#svTr',b);if(trb)trb.onclick=async()=>{trb.disabled=true;trb.textContent='번역 중…';
      try{let r;do{r=await api(`survey/${s.id}/translate`,{})}while(r.done&&r.left);await Sync.run();toast(r.failed?`번역 못 한 글 ${r.failed}건 — 다시 눌러 보세요`:'번역했습니다');re()}catch(x){toast(x.message);trb.disabled=false;trb.textContent='한국어로 번역'}};
    if(afterClose&&untr&&trb)trb.click();
    $$('[data-mv]',b).forEach(x=>x.onclick=()=>{const [rid,qid]=x.dataset.mv.split('|'),r=SR.find(y=>y.id===rid);if(!r)return;
      const text=(r.ans||{})[qid]||'',ko=(r.tr||{})[qid]||'',place=(r.ans||{}).q4p||'';
      closeModal();riskForm(C,null,{from:r.id,place:(r.tr||{}).q4p||place,company:r.company,hz:[{kind:'',desc:ko||text,op:`${text}${ko&&ko!==text?` (번역: ${ko})`:''} — 설문 ${r.name}`,p:0,s:0,fix:''}]})});
    $$('[data-rdel]',b).forEach(x=>x.onclick=async()=>{const r=SR.find(y=>y.id===x.dataset.rdel);if(!r||!confirm(`${r.name} 님의 응답을 삭제할까요?`))return;try{await remove('survresp',r.id);re()}catch(e){toast(e.message)}});
    const ab=$('#svAdd',b);if(ab)ab.onclick=()=>{closeModal();svPaperEntry(C,s)};
    const pr=$('#svPr',b);if(pr)pr.onclick=()=>printPages(docSurvey(s,rs,T));
    const qb=$('#svQ',b);if(qb)qb.onclick=()=>{closeModal();svQr(C,s)};
    const db=$('#svDel',b);if(db)db.onclick=async()=>{if(!confirm(`「${s.title}」 설문과 응답 ${rs.length}건을 모두 삭제할까요?`))return;try{await remove('survey',s.id);await Sync.run().catch(()=>{});closeModal();toast('삭제했습니다');R.plans()}catch(x){toast(x.message)}};
  });
}

/* 질문 그리기 (종이 답 입력에서 씀) — ans를 바꾸면 onChange */
function svQuestions(host,qs,ans,onChange){
  host.innerHTML=qs.filter(q=>RISK.visible(q,ans)).map(q=>`<label class="f">${h((q.no?q.no+'. ':'')+q.t)}${q.req?'':' <span class="muted">(선택)</span>'}</label>${q.type==='text'?`<textarea class="inp" rows="2" data-qt="${q.id}">${h(ans[q.id]||'')}</textarea>`:
    `<div class="chips">${q.opts.map((o,i)=>`<button type="button" class="chip${(q.type==='one'?ans[q.id]===i:(ans[q.id]||[]).includes(i))?' on':''}" data-qo="${q.id}:${i}">${h(o)}</button>`).join('')}</div>`}`).join('');
  $$('[data-qt]',host).forEach(x=>x.oninput=()=>{ans[x.dataset.qt]=x.value});
  $$('[data-qo]',host).forEach(x=>x.onclick=()=>{const [id,i]=[x.dataset.qo.split(':')[0],+x.dataset.qo.split(':')[1]],q=qs.find(y=>y.id===id);
    if(q.type==='one')ans[id]=ans[id]===i?undefined:i;else{const a=new Set(ans[id]||[]);a.has(i)?a.delete(i):a.add(i);ans[id]=[...a].sort((p,r)=>p-r)}
    svQuestions(host,qs,ans,onChange);onChange&&onChange()})}

/* 종이로 받은 답을 관리자가 입력 (서명은 종이 원본에) */
function svPaperEntry(C,s){
  const ans={};
  openModal('종이 답 입력',`<div class="small muted">종이 설문지 한 장씩 입력합니다. 서명은 종이 원본에 남습니다.</div>
   <div class="grid g2" style="gap:8px"><div><label class="f">업체</label><input class="inp" id="peC" list="companyList">${companyDatalist()}</div><div><label class="f">공종</label><input class="inp" id="peJ"></div></div>
   <label class="f">이름</label><input class="inp" id="peN"><div id="peQ"></div>
   <div class="row" style="gap:8px;margin-top:14px"><button class="btn grow" id="peSave">저장하고 다음 장</button><button class="btn line" id="peDone">끝</button></div>`,b=>{
    svQuestions($('#peQ',b),s.form.q,ans);
    $('#peDone',b).onclick=()=>{closeModal();svResults(C,s)};
    $('#peSave',b).onclick=async()=>{const v=id=>$(id,b).value.trim();const company=v('#peC'),job=v('#peJ'),name=v('#peN');
      if(!company||!job||!name)return toast('업체·공종·이름을 넣으세요');
      const clean={};for(const q of s.form.q){if(!RISK.visible(q,clean))continue;const a=ans[q.id];if(a!==undefined&&a!==''&&!(Array.isArray(a)&&!a.length))clean[q.id]=typeof a==='string'?a.trim():a;if(q.req&&clean[q.id]===undefined)return toast(`「${q.t}」에 답을 넣으세요`)}
      try{await saveConfirm('survresp',{id:uid(),sid:s.id,cat:s.cat,lang:'ko',company,job,name,sign:'',paper:true,ans:clean,at:Date.now()});toast(`${name} 님 답을 저장했습니다`);closeModal();svPaperEntry(C,s)}catch(x){toast(x.message)}};
  });
}

/* 출력: 결과 요약 + 응답자 명단(서명) */
function docSurvey(s,rs,T){
  const head=`<h1>${h(s.title)}</h1><div class="site">[ ${h(S.site||'현장명')} ] ${svWhen(s.at)} ~ ${svWhen(s.exp)} · 응답 ${rs.length}명</div>`;
  const sum=`<div class="doc">${head}<div class="sec">결과 요약</div><table>${T.map(t=>`<tr><th style="width:60mm;white-space:normal">${h((t.q.no?t.q.no+'. ':'')+t.q.t)}</th><td>${t.q.type==='text'?t.texts.map(x=>`· ${h(x.ko||x.text)} <span style="font-size:8.5pt">(${h(x.resp.company)} ${h(x.resp.name)})</span>`).join('<br>')||'-':t.q.opts.map((o,i)=>`${h(o)} ${t.cnt[i]}명`).join(' · ')}</td></tr>`).join('')}</table></div>`;
  const pages=[sum];
  for(let i=0;i<rs.length;i+=24){const part=rs.slice(i,i+24);
    pages.push(`<div class="doc">${head}<div class="sec">참여자 명단 (${i+1}~${i+part.length})</div><table><tr><th style="width:8mm">No</th><th style="width:auto">업체</th><th style="width:auto">공종</th><th style="width:auto">성명</th><th style="width:40mm">서명</th></tr>
      ${part.map((r,j)=>`<tr><td style="text-align:center">${i+j+1}</td><td>${h(r.company)}</td><td>${h(r.job)}</td><td>${h(r.name)}</td><td style="height:9mm">${r.sign?`<img class="sigimg" style="height:8mm" src="${h(r.sign)}">`:r.paper?'(종이 원본)':''}</td></tr>`).join('')}</table></div>`)}
  return pages;
}

/* 종이 설문지 (빈 양식) — 언어를 골라 출력 */
function svPaperPrintDialog(){
  const c=riskCfg();
  openModal('종이 설문지 출력',`<div class="small muted">폰이 없거나 어려운 분께 나눠 줄 빈 설문지. 언어를 고르세요 (한국어와 함께 인쇄).</div>
   <div class="chips" style="margin-top:10px">${RISK.LANGS.map(([l,n])=>`<button type="button" class="chip" data-pl="${l}">${h(n)}</button>`).join('')}</div>`,b=>{
    $$('[data-pl]',b).forEach(x=>x.onclick=()=>{const l=x.dataset.pl,t=ko=>{const y=RISK.tr(c,l,ko);return l==='ko'||!y?h(ko):`${h(ko)}<br><span style="font-size:9pt">${h(y)}</span>`};
      const box='<span style="display:inline-block;width:3.5mm;height:3.5mm;border:1px solid #000;margin-right:1.5mm;vertical-align:-0.5mm"></span>';
      printPages([`<div class="doc"><h1>${t('우리 현장 위험성평가 설문')}</h1><div class="site">[ ${h(S.site||'현장명')} ]</div>
        <table><tr><th>${t('업체')}</th><td></td><th>${t('공종')}</th><td></td></tr><tr><th>${t('이름')}</th><td></td><th>${t('서명')}</th><td style="height:12mm"></td></tr></table>
        ${c.q.map(q=>`<div class="sec">${h(q.no?q.no+'. ':'')}${t(q.t)}${q.if?` <span style="font-weight:400;font-size:9pt">(${h(c.q.find(y=>y.id===q.if.id)?.no||'')} → ${q.if.v.map(i=>h((c.q.find(y=>y.id===q.if.id)?.opts||[])[i]||'')).join(', ')})</span>`:''}${q.type==='multi'?' '+t('(여러 개)'):''}</div>
          ${q.type==='text'?'<div style="border:1px solid #000;height:16mm"></div>':`<div style="line-height:2">${q.opts.map(o=>`<span style="display:inline-block;margin-right:6mm">${box}${t(o)}</span>`).join('')}</div>`}`).join('')}
        <div style="margin-top:4mm;font-size:9.5pt">${box}${t('이름·서명을 위험성평가 참여 기록으로 쓰는 데 동의합니다')}</div></div>`]);closeModal()});
  });
}

/* ---------- 설정 → 현장 기준 → 위험성평가 (set.forms) ---------- */
{const f=R.settings;R.settings=(...a)=>{f(...a);const dc=$('#dcBox');if(!dc||!can('set.forms')||!docCats().some(c=>catType(c)==='risk'))return;
  const c=riskCfg(),n=t=>t.split('\n').filter(x=>x.trim()).length;
  const fold=document.createElement('details');fold.className='card sfold';fold.dataset.sc='forms';fold.id='rkSet';
  fold.innerHTML=`<summary><b>위험성평가</b><span>동 ${n(c.places)} · 분류 ${c.cls.length} · 재해 형태 ${n(c.kinds)} · 설문 질문 ${c.q.length} · 언어 ${c.langs.length}</span></summary><div></div>`;
  const anchor=$('#fmFold')||$('#hlBox').closest('.card');if($('#fmFold'))anchor.before(fold);else anchor.after(fold);bindRiskSettings($('div',fold))}}
function bindRiskSettings(card){
  const c=riskCfg();let Q=c.q.map(q=>({...q,opts:(q.opts||[]).slice(),if:q.if?{...q.if,v:q.if.v.slice()}:null})),langs=c.langs.slice(),TRS=JSON.parse(JSON.stringify(c.tr||{}));
  const types={one:'하나 고르기',multi:'여러 개 고르기',text:'글쓰기'};
  const draw=()=>{const ss=RISK.strings({q:Q}),miss=l=>ss.filter(s=>!RISK.tr({tr:TRS},l,s)).length;
    card.innerHTML=`<div class="small muted">이미 연 설문은 바뀌지 않습니다.</div>
     <label class="f">작업장 동 목록 (한 줄에 하나)</label><textarea class="inp" id="rsP" rows="4">${h(c.places)}</textarea>
     <label class="f">위험요인 분류 <span class="muted">(순회 평가, 4가지 고정 · 이름·짧은 이름·살펴볼 것만 고침)</span></label>
     ${c.cls.map((x,i)=>`<div class="grid" style="grid-template-columns:1fr 110px;gap:8px;margin-top:${i?12:0}px"><input class="inp" data-ct="${i}" value="${h(x.t)}" placeholder="이름"><input class="inp" data-cs="${i}" value="${h(x.s)}" placeholder="짧은 이름"></div><textarea class="inp" data-cl="${i}" rows="2" style="margin-top:6px" placeholder="살펴볼 것 (한 줄에 하나, 비워도 됨)">${h(x.look)}</textarea>`).join('')}
     <label class="f">재해 형태 <span class="muted">(위험요인 이름 빠른 선택, 한 줄에 하나)</span></label><textarea class="inp" id="rsK" rows="4">${h(c.kinds)}</textarea>
     <label class="f">설문 질문 <span class="muted">(업체·공종·이름·서명은 늘 맨 위·아래에 나옴)</span></label>
     <div class="s-list">${Q.map((q,i)=>{const p=q.if&&Q.find(x=>x.id===q.if.id);const cond=p?` · ${h(p.no||'')} 「${h((p.opts||[])[q.if.v[0]]||'')}」일 때만`:'';
       return `<button type="button" class="s-row" data-qe="${i}"><span class="s-m"><b>${q.no?h(q.no)+'. ':''}${h(q.t)}</b><small>${types[q.type]}${q.type==='text'?'':' · '+h(q.opts.join(' / '))}${q.req?' · 꼭 답함':''}${cond}</small></span><i class="s-chev"></i></button>`}).join('')}</div>
     <button type="button" class="btn sm line" id="rsQAdd" style="margin-top:6px"><i class="i i-plus"></i> 질문 추가</button>
     <label class="f">설문 언어 (처음에 켜져 있음)</label><div class="chips">${RISK.LANGS.map(([l,n])=>`<button type="button" class="chip${langs.includes(l)?' on':''}" data-sl="${l}" ${l==='ko'?'disabled':''}>${h(n)}</button>`).join('')}</div>
     <label class="f">번역 <span class="muted">(한국어 문장마다, 비면 한국어로 나옴)</span></label><div class="chips">${RISK.LANGS.slice(1).map(([l,n])=>{const m=miss(l);return `<button type="button" class="chip" data-tl="${l}">${h(n)}${m?` · <b style="color:var(--bad)">빈 칸 ${m}</b>`:''}</button>`}).join('')}</div>
     <div class="row" style="margin-top:12px"><button type="button" class="btn sm ghost" id="rsReset">기본 질문으로</button><span class="grow"></span><button type="button" class="btn sm" id="rsSave">위험성평가 설정 저장</button></div>`;
    const sync=()=>{c.kinds=$('#rsK',card).value;c.places=$('#rsP',card).value;
      c.cls=c.cls.map((x,i)=>({...x,t:$(`[data-ct="${i}"]`,card).value.trim()||x.t,s:$(`[data-cs="${i}"]`,card).value.trim()||x.s,look:$(`[data-cl="${i}"]`,card).value.trim()}))};
    $$('[data-qe]',card).forEach(x=>x.onclick=()=>{sync();qDialog(+x.dataset.qe)});
    $('#rsQAdd',card).onclick=()=>{sync();qDialog(Q.length,true)};
    $$('[data-sl]',card).forEach(x=>x.onclick=()=>{const l=x.dataset.sl;langs=langs.includes(l)?langs.filter(y=>y!==l):[...langs,l];x.classList.toggle('on')});
    $$('[data-tl]',card).forEach(x=>x.onclick=()=>{sync();trDialog(x.dataset.tl)});
    $('#rsReset',card).onclick=()=>{sync();if(!confirm('설문 질문을 기본으로 되돌릴까요? (번역 고친 것은 남음)'))return;Q=RISK.Q.map(q=>({...q,opts:q.opts.slice(),if:q.if?{...q.if,v:q.if.v.slice()}:null}));draw()};
    $('#rsSave',card).onclick=async()=>{sync();if(Q.some(q=>!q.t||(q.type!=='text'&&q.opts.length<2)))return toast('질문 내용과 보기(2개 이상)를 넣으세요');
      S.risk={cls:c.cls.map(({id,t,s,look})=>({id,t,s,look})),kinds:c.kinds.trim(),places:c.places.trim(),langs,q:Q.map(q=>({id:q.id,no:q.no||'',t:q.t,type:q.type,opts:q.type==='text'?[]:q.opts,req:!!q.req,...(q.if?{if:q.if}:{})})),tr:TRS};
      await saveSettings();if(SERVER)await queueShared();toast('위험성평가 설정을 저장했습니다')}};
  /* 질문 하나 고치기: 번호·내용·답 방식·보기·꼭 답함·보이는 조건, 위/아래로, 삭제. 창 확인 뒤 [위험성평가 설정 저장]으로 저장 */
  const qDialog=(i,isNew)=>{const q=isNew?{id:'q'+uid().slice(0,6),no:String(Q.filter(x=>x.no).length+1),t:'',type:'one',opts:['예','보통','아니오'],req:false,if:null}:Q[i],prev=(isNew?Q:Q.slice(0,i)).filter(p=>p.type!=='text'&&p.opts.length);
    openModal(isNew?'질문 추가':'질문 고치기',`<div class="grid" style="grid-template-columns:72px 1fr;gap:8px"><div><label class="f">번호</label><input class="inp" id="qdN" value="${h(q.no||'')}"></div><div><label class="f">질문</label><input class="inp" id="qdT" value="${h(q.t)}" placeholder="예) 내 작업의 위험을 알고 있다"></div></div>
      <label class="f">답 방식</label><div class="seg" id="qdY" style="margin:0">${Object.entries(types).map(([k,l])=>`<button type="button" data-y="${k}" class="${q.type===k?'on':''}">${l}</button>`).join('')}</div>
      <div id="qdOW"><label class="f">보기 <span class="muted">(/ 로 나눔)</span></label><input class="inp" id="qdO" value="${h(q.opts.join(' / '))}" placeholder="예 / 보통 / 아니오"></div>
      <label class="row" style="gap:8px;margin-top:14px"><input type="checkbox" id="qdR" ${q.req?'checked':''}> 꼭 답해야 함</label>
      <label class="f">보이는 조건</label><select class="inp" id="qdI"><option value="">늘 보임</option>${prev.flatMap(p=>p.opts.map((o,j)=>`<option value="${h(p.id)}:${j}" ${q.if&&q.if.id===p.id&&q.if.v.includes(j)?'selected':''}>${h((p.no||'')+' 「'+o+'」 고르면 보임')}</option>`)).join('')}</select>
      <button class="btn" id="qdOk" style="width:100%;margin-top:16px">확인</button>
      <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px"><button class="btn line" id="qdU" ${i&&!isNew?'':'disabled'}>위로</button><button class="btn line" id="qdD" ${!isNew&&i<Q.length-1?'':'disabled'}>아래로</button><button class="btn line" id="qdX">${isNew?'취소':'삭제'}</button></div>`,m=>{
      let type=q.type;const ow=()=>{$('#qdOW',m).hidden=type==='text'};ow();
      $$('#qdY button',m).forEach(b=>b.onclick=()=>{type=b.dataset.y;$$('#qdY button',m).forEach(x=>x.classList.toggle('on',x===b));if(type!=='text'&&!$('#qdO',m).value.trim())$('#qdO',m).value='예 / 아니오';ow()});
      const take=()=>{const t=$('#qdT',m).value.trim(),opts=$('#qdO',m).value.split('/').map(s=>s.trim()).filter(Boolean);
        if(!t){toast('질문 내용을 넣으세요');return false}if(type!=='text'&&opts.length<2){toast('보기를 2개 이상 넣으세요');return false}
        const iv=$('#qdI',m).value,[id,j]=iv.split(':');Object.assign(q,{no:$('#qdN',m).value.trim(),t,type,opts:type==='text'?[]:opts,req:$('#qdR',m).checked,if:iv?{id,v:[+j]}:null});return true};
      const move=d=>{if(!take())return;[Q[i],Q[i+d]]=[Q[i+d],Q[i]];/* 앞 질문 조건이 뒤로 가면 풀림 */Q.forEach((x,k)=>{if(x.if&&Q.findIndex(p=>p.id===x.if.id)>k)x.if=null});closeModal();draw()};
      $('#qdOk',m).onclick=()=>{if(!take())return;if(isNew)Q.push(q);closeModal();draw()};
      $('#qdU',m).onclick=()=>move(-1);$('#qdD',m).onclick=()=>move(1);
      $('#qdX',m).onclick=()=>{if(isNew)return closeModal();if(!confirm('이 질문을 뺄까요?'))return;Q.splice(i,1);Q.forEach(x=>{if(x.if&&x.if.id===q.id)x.if=null});closeModal();draw()};
      if(isNew)setTimeout(()=>$('#qdT',m).focus(),50)})};
  /* 한 언어의 번역 고치기: 한국어 문장 → 번역 칸. 기본 번역과 같으면 저장 안 함 */
  const trDialog=l=>{const ss=RISK.strings({q:Q});
    openModal(`번역 — ${LANG_NAME[l]}`,`<div class="small muted">한국어 문장마다 번역을 고칠 수 있습니다. [빈 칸 자동 번역]은 Cloudflare 번역(AI)이라 틀릴 수 있으니 그 나라 근로자에게 확인받으세요.</div>
      <div id="tdL">${ss.map((s,i)=>`<label class="f" style="margin-top:10px">${h(s)}</label><input class="inp" data-ti="${i}" value="${h(RISK.tr({tr:TRS},l,s))}">`).join('')}</div>
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn line" id="tdAuto">빈 칸 자동 번역</button><span class="grow"></span><button class="btn" id="tdOk">확인</button></div>`,b=>{
      $('#tdAuto',b).onclick=async()=>{const idx=$$('[data-ti]',b).filter(x=>!x.value.trim()).map(x=>+x.dataset.ti);if(!idx.length)return toast('빈 칸이 없습니다');
        const btn=$('#tdAuto',b);btn.disabled=true;btn.textContent='번역 중…';
        try{const r=await api('risk/translate',{texts:idx.map(i=>ss[i]),to:[l]});idx.forEach((i,k)=>{const v=(r.out[l]||[])[k];if(v)$(`[data-ti="${i}"]`,b).value=v});toast('채웠습니다. 확인을 누르면 반영됩니다')}catch(x){toast(x.message)}
        btn.disabled=false;btn.textContent='빈 칸 자동 번역'};
      $('#tdOk',b).onclick=()=>{const o={};$$('[data-ti]',b).forEach(x=>{const s=ss[+x.dataset.ti],v=x.value.trim();if(v&&v!==(RISK.TR[l]||{})[s])o[s]=v});TRS[l]=o;closeModal();draw();toast('번역을 바꿨습니다. 아래 [위험성평가 설정 저장]을 누르세요')}});};
  draw();
}
