// 현장ON — 안전감시단 근무일지 (카테고리 유형 'watch'): 목록·작성·지적 추가·보기·A4 한 장 출력·설정 카드
// docs 'watch' {cat,uid,name,date,hours,weather,high[],works,note,done,sign,items[],at}  id = wl-<카테고리>-<사용자>-<일자> (한 사람 하루 한 장)
// 지적 item {id,t,dong,spot,co,act,  즉시 시정: kind,bp,bl[],ap,al[]  /  관리자 보고·작업 중지: ph,L[{k,x}]}
// 마감 = 오전·오후 지적(사진) 최소 건수(설정, 기본 2·2). 하루 6건까지 (출력 한 장). 권한: watch.view 보기 · watch.add 본인 일지
'use strict';
const WL_ACTS=['즉시 시정','관리자 보고','작업 중지'],WL_MAX=6,WL_LN=5,WL_NO='①②③④⑤⑥';
const WL_DEF={kinds:'안전모\n안전대\n개구부\n추락방호\n장비 유도\n화기 감시\n정리정돈\n기타',high:'고소작업\n중량물 인양\n화기작업\n밀폐공간\n굴착\n전기\n장비 작업\n설치/해체',
  weather:'맑음\n흐림\n비\n눈\n바람',dongs:'5301동\n5302동\n5303동\n5304동\n5305동\n5306동\n5307동\n5308동\n5309동\n5310동\n5311동',hours:'07:00~17:00',minAm:2,minPm:2};
/* 2026-12-24 고위험 작업 '해체' → '설치/해체' (저장된 설정에도). '기타'는 목록과 따로 늘 맨 끝 + 직접 입력 */
const wlCfg=()=>{const c={...WL_DEF,...(S.watch||{})};c.high=String(c.high||'').split('\n').map(s=>s.trim()==='해체'?'설치/해체':s).join('\n');return c};
const WL_ETC='기타',WL_SUB='부대동',wlHigh=a=>[...new Set((a||[]).map(x=>x==='해체'?'설치/해체':x))];
/* 시간은 근무시간 안에서 30분 단위로 고름 */
const wlTimes=v=>{const m=String(wlCfg().hours).match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/),a=m?+m[1]*60+ +m[2]:420,b=m?+m[3]*60+ +m[4]:1020,L=[];
  for(let t=Math.floor(a/30)*30;t<=b;t+=30)L.push(pad(Math.floor(t/60))+':'+pad(t%60));if(v&&!L.includes(v))L.push(v);return L.sort()};
const wlNear=()=>{const n=nowLocal().slice(11,16),L=wlTimes();return L.filter(t=>t<=n).pop()||L[0]};
const wlList=k=>String(wlCfg()[k]||'').split('\n').map(s=>s.trim()).filter(Boolean);
const watchOf=cat=>WL.filter(r=>r.cat===cat).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0));
const wlAm=t=>(t||'')<'12:00';
const wlCnt=r=>{const it=r.items||[];return{am:it.filter(x=>wlAm(x.t)).length,pm:it.filter(x=>!wlAm(x.t)).length}};
const wlOk=r=>{const c=wlCnt(r),g=wlCfg();return c.am>=+g.minAm&&c.pm>=+g.minPm};
const wlNo=(x,i)=>`${wlAm(x.t)?'오전':'오후'} ${WL_NO[i]||i+1}`;
const wlDay=d=>{const t=new Date(d+'T00:00:00Z');return isNaN(t)?'':'일월화수목금토'[t.getUTCDay()]};
const wlMine=r=>!!(ME&&r.uid===ME.id);

R.watch=C=>{
  if(!can('watch.view')&&!can('watch.add')){V$().innerHTML=`<h1>${h(C.name)}</h1><div class="card empty">안전감시단 일지를 볼 권한이 없습니다.</div>`;return}
  if(!SERVER){V$().innerHTML=`<h1>${h(C.name)}</h1><div class="hint">안전감시단 일지는 서버에 로그인해서 사용할 때만 쓸 수 있습니다.</div>`;return}
  const td=today(),all=watchOf(C.k).filter(r=>can('watch.view')||wlMine(r)),my=all.find(r=>wlMine(r)&&r.date===td);
  const lim=R.watch.more?all.length:30;
  V$().innerHTML=`<h1>${h(C.name)}</h1>
   ${can('watch.add')?`<button class="btn" id="wlToday" style="width:100%"><i class="i i-plus"></i> ${my?`오늘 일지 이어 쓰기 · ${(my.items||[]).length}건`:'오늘 일지 쓰기'}</button>
   <div class="row" style="gap:8px;margin:8px 0 16px"><span class="small muted grow">다른 날 일지 쓰기·고치기</span><input class="inp" type="date" id="wlDay" max="${td}" style="width:auto"></div>`:''}
   <div class="hm-sec"><h2>일지</h2><span>${all.length}건</span></div>
   <div class="card list">${all.slice(0,lim).map(wlRow).join('')||'<div class="empty">아직 일지가 없습니다</div>'}
   ${all.length>lim?'<button class="btn sm line" id="wlMore" style="margin-top:8px">더 보기</button>':''}</div>
   ${all.length&&can('print')?'<button class="btn sm line" id="wlPrint" style="margin-top:8px"><i class="i i-print"></i> 일지 출력 (날짜 고르기)</button>':''}`;
  const tb=$('#wlToday');if(tb)tb.onclick=()=>wlOpen(C,td);
  const dy=$('#wlDay');if(dy)dy.onchange=()=>{if(dy.value)wlOpen(C,dy.value)};
  const mb=$('#wlMore');if(mb)mb.onclick=()=>{R.watch.more=true;R.watch(C)};
  const pb=$('#wlPrint');if(pb)pb.onclick=()=>wlPrintDlg(all);
  $$('[data-wl]').forEach(el=>el.onclick=()=>wlView(C,el.dataset.wl));
};
function wlRow(r){const c=wlCnt(r);
  return `<div class="it" data-wl="${h(r.id)}"><span class="badge"${r.done?'':' style="background:var(--chip);color:var(--sub)"'}>${r.done?'마감':'작성 중'}</span><div class="m"><b>${h(r.date)} (${wlDay(r.date)}) · ${h(r.name||'')}</b><div class="small muted ell">지적 ${(r.items||[]).length}건 · 오전 ${c.am} · 오후 ${c.pm}${r.weather?' · '+h(r.weather):''}</div></div></div>`}

function wlOpen(C,date){
  if(!can('watch.add'))return toast('일지를 쓸 권한이 없습니다');
  const id=`wl-${C.k}-${ME.id}-${date}`,r=WL.find(x=>x.id===id);
  wlForm(C,r?{...JSON.parse(JSON.stringify(r)),high:wlHigh(r.high)}:{id,cat:C.k,uid:ME.id,name:ME.name||S.inspector||'',date,hours:wlCfg().hours,weather:'',high:[],works:'',note:'',items:[],done:false});
}
async function wlPut(o){
  o.items.sort((a,b)=>(a.t||'').localeCompare(b.t||''));
  const rec={...o,_by:ME.name||S.inspector||'',at:Date.now()};
  await saveConfirm('watch',rec);Object.assign(o,rec);
}

/* ---------- 지적 한 건 (화면) ---------- */
function wlBlk(x,i,edit){
  const col=x.act==='작업 중지'?'color:var(--bad)':x.act==='즉시 시정'?'color:#0A7CFF':'';
  const pic=(s,tag,k)=>`<div class="wl-pic">${s?`<img src="${h(s)}" loading="lazy">`:''}${tag?`<span class="wl-tag${k?' k':''}">${tag}</span>`:''}</div>`;
  const ln=a=>(a||[]).filter(Boolean).map(t=>`<div class="wl-ln">· ${h(t)}</div>`).join('');
  const hd=`<div class="row" style="gap:8px;flex-wrap:nowrap"><b class="grow">${wlNo(x,i)}${x.kind?' · '+h(x.kind):''}</b><b style="${col}">${h(x.act)}</b></div>
    <div class="small muted" style="margin:2px 0 8px">${h(x.t)} · ${h([x.dong,x.spot].filter(Boolean).join(' '))} · ${h(x.co||'')}</div>`;
  const body=x.act==='즉시 시정'
    ?`<div class="wl-2"><div>${pic(x.bp,'조치 전')}${ln(x.bl)}</div><div>${pic(x.ap,'조치 후',1)}${ln(x.al)}</div></div>`
    :`<div class="wl-2" style="align-items:start"><div>${pic(x.ph,'')}</div><div class="wl-tx">${(x.L||[]).filter(l=>l.x).map(l=>`<div><b>${h(l.k||'')}</b><br>${h(l.x)}</div>`).join('')}</div></div>`;
  return `<div class="card wl-blk"${edit?` data-wi="${i}" role="button"`:''}>${hd}${body}</div>`;
}
const wlPills=o=>{const c=wlCnt(o),g=wlCfg(),p=(l,n,m)=>`<span class="wl-pill${n>=m?' ok':''}">${l} ${n}/${m}${n>=m?' ✓':''}</span>`;
  return `<div class="row" style="gap:8px;flex-wrap:nowrap">${p('오전',c.am,+g.minAm)}${p('오후',c.pm,+g.minPm)}</div>
   <div class="small muted" style="margin:6px 0 10px">오전 ${+g.minAm}건 · 오후 ${+g.minPm}건 이상 있어야 마감 · 하루 ${WL_MAX}건까지 (출력 한 장)</div>`};

/* ---------- 일지 쓰기 ---------- */
function wlForm(C,o){
  const full=o.items.length>=WL_MAX,chips=(id,list,on)=>`<div class="chips" id="${id}">${list.map(w=>`<button type="button" class="chip${on(w)?' on':''}" data-v="${h(w)}">${h(w)}</button>`).join('')}</div>`;
  openModal('안전감시단 일지',`
   <div class="card wl-fix"><div><span>현장</span><b>${h(S.site||'')}</b></div><div><span>성명</span><b>${h(o.name)}</b></div>
     <div><span>일자</span><b>${h(o.date)} (${wlDay(o.date)})</b></div><div><span>근무시간</span><b>${h(o.hours)}</b></div></div>
   <label class="f">날씨</label>${chips('wlW',wlList('weather'),w=>o.weather===w)}
   <label class="f">고위험 작업 <span class="muted">(여러 개)</span></label>${chips('wlH',[...new Set([...wlList('high'),...o.high])].filter(w=>w!==WL_ETC).concat(WL_ETC),w=>o.high.includes(w))}
   <input class="inp" id="wlHx" value="${h(o.highEtc||'')}" placeholder="기타 고위험 작업 내용" style="margin-top:8px;${o.high.includes(WL_ETC)?'':'display:none'}">
   <label class="f">주요 작업</label><textarea class="inp" id="wlWk" rows="2" placeholder="예) OO건설 형틀 5302동 12F">${h(o.works)}</textarea>
   <div class="hm-sec" style="margin-top:20px"><h2>지적 및 조치</h2><span>${o.items.length}건</span></div>
   ${wlPills(o)}
   ${o.items.map((x,i)=>wlBlk(x,i,true)).join('')}
   <button type="button" class="btn line" id="wlAdd" style="width:100%" ${full?'disabled':''}><i class="i i-camera"></i> ${full?`하루 ${WL_MAX}건까지 (출력 한 장)`:'지적 추가'}</button>
   <label class="f" style="margin-top:16px">순찰 내용 및 특이사항</label><textarea class="inp" id="wlNote" rows="3">${h(o.note)}</textarea>
   <label class="f" style="margin-top:16px">작성자 서명 <span class="muted">(마감할 때 꼭 필요)</span></label><div id="wlSig"></div>
   <div class="grid g2" style="gap:8px;margin-top:16px">${o.done?'<button class="btn" id="wlDone" style="grid-column:1/-1">저장</button>':'<button class="btn line" id="wlSave">저장 (작성 중)</button><button class="btn" id="wlDone">마감</button>'}</div>`,b=>{
    let dirty=false;b.addEventListener('input',()=>dirty=true);
    /* 서명: 저장된 서명(없으면 설정의 내 서명)을 미리 그려 둠. 손대지 않으면 그대로 두고, 새로 그리거나 지우면 그걸로 */
    const sigHost=$('#wlSig',b),sp=sigPad(sigHost,'작성자 서명',o.sign||S.mySig);let signed=false;
    sigHost.addEventListener('pointerdown',()=>{signed=true;dirty=true},{capture:true});$('.sig button',sigHost).addEventListener('click',()=>{signed=true;dirty=true});
    MODAL_GUARD=()=>!dirty||confirm('저장하지 않은 내용이 사라집니다. 닫을까요?');
    $$('#wlW .chip',b).forEach(c=>c.onclick=()=>{dirty=true;$$('#wlW .chip',b).forEach(x=>x.classList.toggle('on',x===c&&!x.classList.contains('on')))});
    $$('#wlH .chip',b).forEach(c=>c.onclick=()=>{dirty=true;c.classList.toggle('on');if(c.dataset.v===WL_ETC){const x=$('#wlHx',b);x.style.display=c.classList.contains('on')?'':'none';if(x.style.display==='')x.focus()}});
    const collect=()=>{const w=$('#wlW .chip.on',b);o.weather=w?w.dataset.v:'';o.high=$$('#wlH .chip.on',b).map(x=>x.dataset.v);o.highEtc=o.high.includes(WL_ETC)?$('#wlHx',b).value.trim():'';o.works=$('#wlWk',b).value.trim();o.note=$('#wlNote',b).value.trim()};
    $$('[data-wi]',b).forEach(el=>el.onclick=()=>{collect();wlItemForm(C,o,+el.dataset.wi)});
    $('#wlAdd',b).onclick=()=>{collect();wlItemForm(C,o,-1)};
    const save=async(done,btn)=>{collect();
      if(done&&!o.weather)return toast('날씨를 고르세요');
      if(done&&o.high.includes(WL_ETC)&&!o.highEtc)return toast('기타 고위험 작업 내용을 적어 주세요');
      if(done&&!wlOk(o)){const g=wlCfg();return toast(`마감하려면 오전 ${g.minAm}건 · 오후 ${g.minPm}건 이상 사진이 있어야 합니다`)}
      const sign=signed?sp.data():o.sign||S.mySig||'';
      if(done&&!sign){sigHost.scrollIntoView({block:'center',behavior:'smooth'});return toast('마감하려면 작성자 서명을 해 주세요')}
      o.sign=sign;o.done=done;
      btn.disabled=true;try{await wlPut(o);MODAL_GUARD=null;closeModal();toast(done?'마감했습니다':'저장했습니다');R.plans()}catch(x){btn.disabled=false;toast(x.message)}};
    const sb=$('#wlSave',b);if(sb)sb.onclick=()=>save(false,sb);
    const db=$('#wlDone',b);db.onclick=()=>save(true,db);
  });
}

/* ---------- 지적 추가·고치기: 조치를 먼저 고르면 입력 칸이 바뀜 ---------- */
function wlItemForm(C,o,i){
  const x=i>=0?JSON.parse(JSON.stringify(o.items[i])):{id:uid(),t:wlNear(),dong:'',spot:'',co:'',act:'즉시 시정',kind:'',bp:'',bl:[''],ap:'',al:[''],ph:'',L:[{k:'',x:''}]};
  x.bl=x.bl&&x.bl.length?x.bl:[''];x.al=x.al&&x.al.length?x.al:[''];x.L=x.L&&x.L.length?x.L:[{k:'',x:''}];
  const kinds=wlList('kinds'),dongs=wlList('dongs'),sub=!!x.dong&&!dongs.includes(x.dong);
  const spots=[...new Set(WL.flatMap(r=>(r.items||[]).map(y=>y.spot)).filter(Boolean))];
  openModal(i>=0?'지적 고치기':'지적 추가',`
   <label class="f">조치</label><div class="chips" id="wiA">${WL_ACTS.map(a=>`<button type="button" class="chip${a===x.act?' on':''}" data-v="${h(a)}">${h(a)}</button>`).join('')}</div>
   <div class="grid g2" style="gap:8px"><div><label class="f">시간 <span class="muted" id="wiAm"></span></label><select class="inp" id="wiT">${wlTimes(x.t).map(t=>`<option ${t===x.t?'selected':''}>${t}</option>`).join('')}</select></div>
     <div><label class="f">업체</label>${comboHtml('wiCo','company',x.co,'업체명 직접 입력')}</div></div>
   <div class="grid g2" style="gap:8px"><div><label class="f">동</label><select class="inp" id="wiD"><option value="">동 고르기</option>${dongs.map(d=>`<option ${d===x.dong?'selected':''}>${h(d)}</option>`).join('')}<option value="${WL_SUB}" ${sub?'selected':''}>${WL_SUB} (직접 입력)</option></select>
       <input class="inp" id="wiDx" value="${sub&&x.dong!==WL_SUB?h(x.dong):''}" placeholder="예) 관리동, 경비실" style="margin-top:6px;${sub?'':'display:none'}"></div>
     <div><label class="f">층 · 장소</label><input class="inp" id="wiS" list="wiSl" value="${h(x.spot)}" placeholder="예) 3F 계단실"><datalist id="wiSl">${spots.map(p=>`<option value="${h(p)}">`).join('')}</datalist></div></div>
   <div id="wiBody"></div>
   <div class="row" style="gap:8px;margin-top:16px">${i>=0?'<button type="button" class="btn line" id="wiDel">빼기</button>':''}<button type="button" class="btn line grow" id="wiBack">일지로</button><button type="button" class="btn grow" id="wiOk">저장</button></div>`,b=>{
    MODAL_GUARD=()=>confirm('이 지적은 저장되지 않습니다. 닫을까요?');
    bindCombos(b);
    const am=()=>{$('#wiAm',b).textContent='· '+(wlAm($('#wiT',b).value)?'오전':'오후')};$('#wiT',b).onchange=am;am();
    $('#wiD',b).onchange=e=>{const s=e.target.value===WL_SUB,x2=$('#wiDx',b);x2.style.display=s?'':'none';if(s)x2.focus()};
    let gb=null,ga=null,gp=null;
    const grab=()=>{const v=s=>$$(s,b).map(e=>e.value.trim());
      if(x.act==='즉시 시정'){x.kind=$('#wiK',b).value;x.bl=v('[data-bl]');x.al=v('[data-al]');x.bp=(gb()[0]||{}).src||'';x.ap=(ga()[0]||{}).src||''}
      else{x.L=$$('[data-lr]',b).map(r=>({k:$('select',r).value,x:$('input',r).value.trim()}));x.ph=(gp()[0]||{}).src||''}};
    const lines=(arr,key,max)=>`${arr.map((t,j)=>`<div class="row" style="gap:6px;flex-wrap:nowrap;margin-top:${j?6:0}px"><input class="inp grow" data-${key} value="${h(t)}" placeholder="내용">${arr.length>1?`<button type="button" class="btn sm line wl-x" data-rm="${key}:${j}" aria-label="빼기">✕</button>`:''}</div>`).join('')}
      ${arr.length<max?`<button type="button" class="btn sm line" data-more="${key}" style="margin-top:6px"><i class="i i-plus"></i> 내용 추가</button>`:''}`;
    const kOpt=v=>[...new Set([...kinds,...(v?[v]:[])])].map(k=>`<option ${k===v?'selected':''}>${h(k)}</option>`).join('');
    const draw=()=>{const host=$('#wiBody',b);
      if(x.act==='즉시 시정'){host.innerHTML=`<label class="f">항목</label><select class="inp" id="wiK"><option value="">항목 고르기</option>${kOpt(x.kind)}</select>
        <div class="card wl-box"><b>조치 전</b><label class="f">사진</label><div id="wiPb"></div><label class="f">내용 <span class="muted">(2줄까지)</span></label>${lines(x.bl,'bl',2)}</div>
        <div class="card wl-box k"><b>조치 후</b><label class="f">사진</label><div id="wiPa"></div><label class="f">내용 <span class="muted">(2줄까지)</span></label>${lines(x.al,'al',2)}</div>`;
        gb=photoInputs($('#wiPb',b),x.bp?[{src:x.bp}]:[],1,{noCap:1});ga=photoInputs($('#wiPa',b),x.ap?[{src:x.ap}]:[],1,{noCap:1})}
      else{host.innerHTML=`<label class="f">사진</label><div id="wiPp"></div>
        <div class="card wl-box"><b>지적 내용</b> <span class="small muted">(한 건에 ${WL_LN}줄까지)</span>${x.L.map((l,j)=>`<div data-lr style="padding:10px 0;${j?'border-top:1px solid var(--line)':''}">
          <div class="row" style="gap:6px;flex-wrap:nowrap"><select class="inp grow"><option value="">항목 고르기</option>${kOpt(l.k)}</select>${x.L.length>1?`<button type="button" class="btn sm line wl-x" data-rm="L:${j}" aria-label="빼기">✕</button>`:''}</div>
          <input class="inp" style="margin-top:6px" value="${h(l.x)}" placeholder="지적 내용"></div>`).join('')}
          ${x.L.length<WL_LN?'<button type="button" class="btn sm line" data-more="L"><i class="i i-plus"></i> 내용 추가</button>':''}</div>`;
        gp=photoInputs($('#wiPp',b),x.ph?[{src:x.ph}]:[],1,{noCap:1})}
      $$('[data-more]',host).forEach(e=>e.onclick=()=>{grab();const k=e.dataset.more;if(k==='L')x.L.push({k:'',x:''});else x[k].push('');draw()});
      $$('[data-rm]',host).forEach(e=>e.onclick=()=>{grab();const [k,j]=e.dataset.rm.split(':');x[k].splice(+j,1);draw()})};
    draw();
    $$('#wiA .chip',b).forEach(c=>c.onclick=()=>{grab();x.act=c.dataset.v;$$('#wiA .chip',b).forEach(e=>e.classList.toggle('on',e===c));draw()});
    const back=()=>{MODAL_GUARD=null;wlForm(C,o)};
    $('#wiBack',b).onclick=back;
    const del=$('#wiDel',b);if(del)del.onclick=async()=>{if(!confirm('이 지적을 일지에서 뺄까요?'))return;const keep=o.items.slice();o.items.splice(i,1);
      try{await wlPut(o);back()}catch(e){o.items=keep;toast(e.message)}};
    $('#wiOk',b).onclick=async()=>{grab();
      x.t=$('#wiT',b).value;x.co=$('#wiCo',b).value.trim();x.dong=$('#wiD',b).value===WL_SUB?($('#wiDx',b).value.trim()||WL_SUB):$('#wiD',b).value;x.spot=$('#wiS',b).value.trim();
      const fix=x.act==='즉시 시정',rec=fix?{id:x.id,t:x.t,dong:x.dong,spot:x.spot,co:x.co,act:x.act,kind:x.kind,bp:x.bp,bl:x.bl.filter(Boolean),ap:x.ap,al:x.al.filter(Boolean)}
        :{id:x.id,t:x.t,dong:x.dong,spot:x.spot,co:x.co,act:x.act,ph:x.ph,L:x.L.filter(l=>l.x)};
      const miss=!rec.t?'시간':!rec.co?'업체':!(rec.dong||rec.spot)?'장소':fix?(!rec.kind?'항목':!rec.bp?'조치 전 사진':!rec.bl.length?'조치 전 내용':!rec.ap?'조치 후 사진':!rec.al.length?'조치 후 내용':''):(!rec.ph?'사진':!rec.L.length?'지적 내용':rec.L.some(l=>!l.k)?'내용 줄의 항목':'');
      if(miss)return toast(miss+'을(를) 넣어 주세요');
      const keep=o.items.slice();if(i>=0)o.items[i]=rec;else{if(o.items.length>=WL_MAX)return toast(`하루 ${WL_MAX}건까지입니다`);o.items.push(rec)}
      const btn=$('#wiOk',b);btn.disabled=true;
      try{await wlPut(o);toast('지적을 저장했습니다');back()}catch(e){o.items=keep;btn.disabled=false;toast(e.message)}};
  });
}

/* ---------- 보기 ---------- */
function wlView(C,id){
  const r=WL.find(x=>x.id===id);if(!r)return;
  openModal('안전감시단 일지',`<div class="row" style="gap:8px;margin-bottom:8px"><div class="grow"><b style="font-size:17px">${h(r.date)} (${wlDay(r.date)}) · ${h(r.name||'')}</b>
     <div class="small muted">${h(r.hours||'')}${r.weather?' · '+h(r.weather):''} · ${r.done?'마감':'작성 중'}</div></div></div>
   ${(r.high||[]).length?`<div class="small" style="margin-bottom:6px"><span class="muted">고위험 작업</span> ${wlHigh(r.high).map(x=>h(x===WL_ETC&&r.highEtc?`기타(${r.highEtc})`:x)).join(', ')}</div>`:''}
   ${r.works?`<div class="small" style="margin-bottom:12px"><span class="muted">주요 작업</span><br>${nl(r.works)}</div>`:''}
   <div class="hm-sec"><h2>지적 및 조치</h2><span>${(r.items||[]).length}건</span></div>
   ${(r.items||[]).map((x,i)=>wlBlk(x,i,false)).join('')||'<div class="card empty">지적 없음</div>'}
   ${r.note?`<div class="card"><b>순찰 내용 및 특이사항</b><div style="margin-top:6px">${nl(r.note)}</div></div>`:''}
   <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">${wlMine(r)&&can('watch.add')?'<button class="btn" id="wvEdit">고치기</button>':''}${can('print')?'<button class="btn line" id="wvPrint"><i class="i i-print"></i> 출력</button>':''}<span class="grow"></span>${canDel(r)?'<button class="btn line" id="wvDel">삭제</button>':''}</div>`,b=>{
    const e=$('#wvEdit',b);if(e)e.onclick=()=>wlForm(C,JSON.parse(JSON.stringify(r)));
    const p=$('#wvPrint',b);if(p)p.onclick=()=>printPages([docWatch(r)]);
    const d=$('#wvDel',b);if(d)d.onclick=async()=>{if(!confirm(`${r.date} ${r.name} 일지를 삭제할까요?`))return;try{await remove('watch',r.id);closeModal();toast('삭제했습니다');R.plans()}catch(x){toast(x.message)}};
  });
}
// 출력(docWatch)은 watch-print.js, 설정 카드는 watch-set.js
