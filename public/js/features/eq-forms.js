// 현장ON — 장비 점검: 주간 점검표 입력 (사진 입력은 eq-photo.js)
'use strict';
function eqWeekForm(eid,mon,fresh,tr){
  tr=tr||myTrack();const ro=tr!==myTrack()||!eqCanCheck(); // ro: 관리자가 운전원 점검을 볼 때 (고칠 수 없음)
  const e=E.find(x=>x.id===eid);if(!e)return;const prev=eqWeekRec(eid,mon,tr);const items=prev&&!fresh?eqWeekItems(e,prev):eqItemsFor(e),days=weekDays(mon),t=today();
  const st={marks:{},notes:{...(prev&&prev.notes||{})}};
  for(const it of items)st.marks[it.t]=[...((prev&&prev.marks&&prev.marks[it.t])||['','','','','',''])];
  /* 예전 방식 하루 기록이 있으면 빈칸에 채워 넣음 */
  if(tr==='mgr')days.forEach((d,i)=>{const c=eqLegacyDay(eid,d);if(c)c.items.forEach(x=>{if(st.marks[x.t]&&!st.marks[x.t][i])st.marks[x.t][i]=x.v;if(x.note&&!st.notes[x.t])st.notes[x.t]=x.note})});
  const SYM=MARK_SYM,NEXT={'':'O',O:'X',X:'N',N:'E',E:''};
  openModal(`${tr==='mgr'?'주간 점검표':eqTr(tr).n}${ro?' (보기)':''} · ${eqName(e)}`,`<div class="card"><dl class="kv"><dt>소속협력사</dt><dd>${h(e.company||'-')}</dd><dt>장비</dt><dd>${h(eqName(e))}</dd><dt>전담관리자</dt><dd>${h(e.manager||'미지정')}</dd><dt>점검표 양식</dt><dd>${!can('equip.add')||ro?h(eqFormName(e)):`<select class="inp" id="wkF" style="padding:4px 6px;width:auto">${eqForms().map(f=>`<option value="${h(f.k)}" ${eqFormOf(e)===f?'selected':''}>${h(f.name)}</option>`).join('')}<option value="base" ${eqFormOf(e)?'':'selected'}>기본 (굴착기 등)</option></select>`}</dd></dl>
     <div style="margin-top:8px"><b>${weekLabel(mon)}</b> <span class="muted small">(${md(days[0])}~${md(days[5])})</span> <span id="wkStamp"></span></div></div>
   ${items.some(it=>it.d)?'':'<!--'}<details class="card small"><summary><b>점검 방법 보기</b> (${h(eqFormName(e))})</summary>${items.map((it,i)=>`<div style="margin-top:8px"><b>${i+1}. ${h(it.t)}</b><div class="muted">${h(it.d)}</div></div>`).join('')}</details>${items.some(it=>it.d)?'':'-->'}
   <div class="row" style="margin-bottom:8px"><span class="grow small muted">칸을 누르면 ○적합 ×부적합 -해당없음 △기타 순으로 바뀜</span>${ro?'':'<button class="btn sm ghost" id="wkAll">오늘까지 모두 ○</button><button class="btn sm ghost" id="wkRest">휴무일 표시</button>'}</div>
   ${ro?'':`<div class="card wk-rp" id="wkRP" hidden><div class="small" style="margin-bottom:8px">토요일·연차 등 일하지 않은 날을 누르세요 · 다시 누르면 취소</div>
     <div class="wk-rc">${days.map((d,i)=>`<button type="button" class="btn sm line" data-rc="${i}">${WD6[i]}<br><small>${md(d)}</small></button>`).join('')}</div>
     <div class="hint" id="wkRQ" style="margin-top:10px" hidden></div></div>`}
   <div class="wkwrap"><table class="wkt"><tr><th class="it">점검 항목</th>${days.map((d,i)=>`<th><button type="button" class="wkh" data-col="${i}" ${d>t?'disabled':''}>${WD6[i]}<br><small>${md(d)}</small><small class="wkrest">휴무</small></button></th>`).join('')}</tr>
     ${items.map((it,r)=>`<tr><td class="it">${r+1}. ${h(it.t)}</td>${days.map((d,c)=>`<td><button type="button" class="wkc" data-r="${r}" data-c="${c}" ${d>t?'disabled':''}></button></td>`).join('')}</tr>`).join('')}</table></div>
   <div id="wkNotes"></div>
   <div class="card"><label class="f">비고</label><textarea class="inp" id="wkR" placeholder="특이사항">${h(prev&&prev.remark||'')}</textarea>
     <div class="grid g2"><div><label class="f">점검자 (${eqTr(tr).who})</label><input class="inp" id="wkBy" ${ro?'readonly':''} value="${h(prev&&prev.inspector||(ro?'':S.inspector)||'')}"></div></div><div id="wkSig" style="margin-top:10px"></div></div>
   ${ro?'':`<div class="grid g2"><button class="btn xl" id="wkSave">저장</button>${prev&&canDel(prev)?'<button class="btn xl line" id="wkDel">이 주 점검표 삭제</button>':''}</div>`}`,b=>{
    /* 휴무일 표시: 그 날 세로줄 전체를 -(해당없음)로. 아직 안 온 날도 가능(○·×는 오늘까지만). 이미 입력한 날은 물어본 뒤에만 바꿈. 취소하면 창을 닫기 전 값으로 되돌림 */
    const isRest=c=>items.length>0&&items.every(it=>st.marks[it.t][c]==='N'),restBak={};
    const paint=()=>{
      $$('.wkc',b).forEach(x=>{const v=st.marks[items[+x.dataset.r].t][+x.dataset.c];x.textContent=SYM[v];x.className='wkc'+(v?' v'+v:'')});
      const bad=items.filter(it=>st.marks[it.t].some(v=>v==='X'||v==='E'));
      $$('.wkh',b).forEach(x=>x.classList.toggle('rest',isRest(+x.dataset.col)));$$('[data-rc]',b).forEach(x=>x.classList.toggle('on',isRest(+x.dataset.rc)));
      $('#wkStamp',b).innerHTML=items.every(it=>st.marks[it.t].every(Boolean))?stampHtml('sm'):'';
      const box=$('#wkNotes',b);const keep={};$$('[data-note]',box).forEach(i=>keep[i.dataset.note]=i.value);Object.assign(st.notes,keep);
      box.innerHTML=bad.length?`<div class="card"><b style="color:var(--bad)">비고 (부적합 조치사항 · 기타의견) — 필수</b>${bad.map(it=>`<label class="f">${items.indexOf(it)+1}. ${h(it.t)} (${st.marks[it.t].map((v,i)=>v==='X'||v==='E'?WD6[i]+' '+MARK_TXT[v]:'').filter(Boolean).join(', ')})</label><input class="inp" data-note="${h(it.t)}" value="${h(st.notes[it.t]||'')}" placeholder="${st.marks[it.t].includes('X')?'부적합 내용·조치사항':'의견 내용'}">`).join('')}</div>`:'';
      $$('[data-note]',box).forEach(i=>i.oninput=()=>st.notes[i.dataset.note]=i.value)};
    let dirty=false;
    $$('.wkc',b).forEach(x=>x.onclick=()=>{const a=st.marks[items[+x.dataset.r].t],c=+x.dataset.c;a[c]=NEXT[a[c]];dirty=true;paint()});
    $$('.wkh',b).forEach(x=>x.onclick=()=>{const c=+x.dataset.col;items.forEach(it=>{if(!st.marks[it.t][c])st.marks[it.t][c]='O'});dirty=true;paint()});
    if(ro){$$('.wkc,.wkh',b).forEach(x=>x.disabled=true)}else $('#wkAll',b).onclick=()=>{days.forEach((d,c)=>{if(d<=t)items.forEach(it=>{if(!st.marks[it.t][c])st.marks[it.t][c]='O'})});dirty=true;paint()};
    if(!ro){
      const rq=$('#wkRQ',b),rp=$('#wkRP',b),hideQ=()=>{rq.hidden=true;rq.innerHTML=''};
      const setRest=c=>{restBak[c]=items.map(it=>st.marks[it.t][c]);items.forEach(it=>st.marks[it.t][c]='N');dirty=true;hideQ();paint()};
      $('#wkRest',b).onclick=()=>{rp.hidden=!rp.hidden;if(rp.hidden)hideQ()};
      $$('[data-rc]',b).forEach(x=>x.onclick=()=>{const c=+x.dataset.rc;
        if(isRest(c)){const k=restBak[c];items.forEach((it,i)=>st.marks[it.t][c]=k?k[i]:'');delete restBak[c];dirty=true;hideQ();return paint()}
        const vals=items.map(it=>st.marks[it.t][c]),n=vals.filter(v=>v&&v!=='N').length,xn=vals.filter(v=>v==='X').length;
        if(!n)return setRest(c);
        rq.hidden=false;rq.innerHTML=`<div style="margin-bottom:8px">${WD6[c]} ${md(days[c])}에 이미 입력한 칸이 ${n}칸 있습니다${xn?` (부적합 ${xn}칸 포함)`:''}. 모두 - 로 바꿀까요?</div><div class="row"><button type="button" class="btn sm" id="wkRY">바꾸기</button><button type="button" class="btn sm line" id="wkRN">그대로 두기</button></div>`;
        $('#wkRY',b).onclick=()=>setRest(c);$('#wkRN',b).onclick=hideQ});
    }
    if(!ro)MODAL_GUARD=()=>!dirty||confirm('저장하지 않은 점검 내용이 있어요. 닫으면 사라집니다. 닫을까요?');
    paint();if(ro){$('#wkSig',b).innerHTML=prev&&prev.sig?`<div class="small muted">서명</div><img src="${prev.sig}" style="max-width:100%;height:90px">`:'';return}
    const wf=$('#wkF',b);if(wf)wf.onchange=async()=>{if(prev&&!confirm('양식을 바꾸면 이번 주 체크 중 같은 이름의 항목만 남습니다. 바꿀까요?')){wf.value=eqFormOf(e)?eqFormOf(e).k:'base';return}
      await save('equipment',{...e,formK:wf.value});closeModal();toast('점검표 양식을 바꿨습니다');eqWeekForm(eid,mon,true)};
    const sig=sigPad($('#wkSig',b),eqTr(tr).who+' 서명',prev&&prev.sig?prev.sig:(($('#wkBy',b).value.trim()===S.inspector)?S.mySig:''));
    $('#wkBy',b).addEventListener('change',()=>{$('#wkBy').value.trim()===S.inspector?sig.useMine():sig.clear()});
    const del=$('#wkDel',b);if(del)del.onclick=async()=>{if(!confirm('이 주 점검표를 삭제할까요?'))return;try{await remove('eqchecks',prev.id);closeModal();R[cur]()}catch(x){toast(x.message)}};
    $('#wkSave',b).onclick=async()=>{
      $$('[data-note]',b).forEach(i=>st.notes[i.dataset.note]=i.value);
      if(!items.some(it=>st.marks[it.t].some(Boolean)))return toast('체크한 칸이 없습니다');
      const bad=items.find(it=>st.marks[it.t].some(v=>v==='X'||v==='E')&&!String(st.notes[it.t]||'').trim());if(bad){toast(`비고를 꼭 적어주세요: ${bad.t}`);const i=$(`[data-note="${CSS.escape(bad.t)}"]`,b);if(i)i.focus();return}
      const by=$('#wkBy').value.trim();if(!by)return toast('점검자 이름을 입력하세요');if(sig.isEmpty())return toast('서명이 필요합니다');
      const notes={};items.forEach(it=>{if(st.marks[it.t].some(v=>v==='X'||v==='E'))notes[it.t]=String(st.notes[it.t]||'').trim()});
      const sv=$('#wkSave',b);let ok;sv.disabled=true;sv.textContent='서버에 저장 중…';
      try{ok=await saveConfirm('eqchecks',{id:weekRecId(eid,mon,tr),kind:'week',track:tr,week:mon,equipId:e.id,type:e.type||'',plate:e.plate||'',company:e.company||'',manager:e.manager||'',
        marks:Object.fromEntries(items.map(it=>[it.t,st.marks[it.t]])),itemList:items.map(it=>it.t),form:eqFormName(e),notes,remark:$('#wkR').value.trim(),inspector:by,sig:sig.data(),created:prev?prev.created:nowLocal(),updated:nowLocal()})}
      catch(x){sv.disabled=false;sv.textContent='다시 저장';return saveRejectedAlert(x)}
      MODAL_GUARD=null;closeModal();if(!ok)toast('기기에 저장됨 · 연결되면 자동으로 서버에 보냅니다');else toast(items.every(it=>st.marks[it.t].every(Boolean))?'주간 점검 완료':items.some(it=>st.marks[it.t].includes('X'))?'저장됨 — 부적합 항목 조치를 확인하세요':'주간 점검표 저장됨');R[cur]();
    };
  });
}

/* 주간 일일점검표 출력 — A4 가로 1장 / 장비 1대 (현장 엑셀 양식과 같은 배치) */
