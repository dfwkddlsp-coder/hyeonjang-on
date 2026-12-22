// 현장ON — 장비 점검: 사진 입력 (관리자·운전원은 주간, 일간 쪽(EQ_TRACK.dp — 감시단)은 매일)
'use strict';
/* PC: 사진 파일을 칸(sel)에 끌어다 놓기. 칸마다 1장(여러 장이면 첫 장). 화면 전체 끌어다 놓기(ui.js)보다 먼저 받아서 멈춤.
   onFile(칸 번호, 파일) */
function bindSlotDrop(b,sel,onFile){
  const hasF=ev=>[...((ev.dataTransfer&&ev.dataTransfer.types)||[])].includes('Files');
  $$(sel,b).forEach((card,i)=>{
    card.addEventListener('dragover',ev=>{if(!hasF(ev))return;ev.preventDefault();ev.stopPropagation();ev.dataTransfer.dropEffect='copy';$$('.drop-on').forEach(x=>x!==card&&x.classList.remove('drop-on'));card.classList.add('drop-on')});
    card.addEventListener('dragleave',ev=>{if(!card.contains(ev.relatedTarget))card.classList.remove('drop-on')});
    card.addEventListener('drop',ev=>{if(!hasF(ev))return;ev.preventDefault();ev.stopPropagation();card.classList.remove('drop-on');
      const fs=[...ev.dataTransfer.files].filter(f=>/^image\//.test(f.type));if(!fs.length)return toast('사진 파일만 넣을 수 있어요');
      if(fs.length>1)toast('항목마다 사진 1장이라 첫 번째 사진만 넣었어요');
      onFile(i,fs[0])})});
}

/* 주간 사진: 점검사진 + 항목별 1장 (장비당 주 1회 — 같은 주에 다시 열면 같은 기록을 수정)
   감시단(eqDaily)은 같은 양식을 하루 단위로: 장비·날짜마다 한 기록, 위의 요일 칩으로 그 주의 다른 날로 옮김 (day = 'YYYY-MM-DD') */
function eqWeekPhotoForm(eid,mon,tr,day){
  tr=tr||myTrack();const daily=eqDaily(tr);
  if(daily&&!day){const t=today();day=weekDays(mon).includes(t)?t:mon}
  const e=E.find(x=>x.id===eid);if(!e)return;const prev=eqPhotoOf(eid,mon,tr,day);const slots=eqSlots(e);
  const phHtml=ph=>ph.map(p=>`<div class="ph"><a href="${h(p.src)}" target="_blank" rel="noopener"><img src="${h(p.src)}"></a><div class="small muted">${h(p.slot||'')}</div></div>`).join('');
  if(daily&&(tr!==myTrack()||!eqCanCheck())){ // 감시단 일간 사진 보기: 그 주의 날마다
    const recs=eqDayPhotos(eid,mon,tr);
    return openModal(`${eqTr(tr).ph} 일간 사진 (보기) · ${eqName(e)}`,recs.length?recs.map(r=>`<h2>${dayLabel(r.date)}</h2><div class="small muted" style="margin-bottom:8px">${h(r.by||'')} ${fmtDT(r.updated||r.created)}</div><div class="photos" style="margin-bottom:12px">${phHtml(r.photos||[])}</div>`).join(''):'<div class="empty">이번 주 사진이 없습니다</div>')}
  if(tr!==myTrack()||!eqCanCheck()){ // 관리자가 운전원 사진을 볼 때, 점검 권한이 없을 때: 보기만
    const ph=((prev&&prev.photos)||[]);
    return openModal(`${eqTr(tr).ph} 사진 (보기) · ${eqName(e)}`,`<div class="small muted" style="margin-bottom:8px">${weekLabel(mon)} · ${h(prev&&prev.by||'')} ${prev?fmtDT(prev.updated||prev.created):''}</div><div class="photos">${phHtml(ph)||'<div class="empty">사진이 없습니다</div>'}</div>`)}
  const st={};for(const p of (prev&&prev.photos)||[])if(p.slot)st[p.slot]=p.src;
  let target=null;
  const t0=today(),dayChips=daily?`<div class="chips scroll" id="wpDays">${weekDays(mon).map(d=>`<button type="button" class="chip${d===day?' on':''}" data-day="${d}"${d>t0?' disabled':''}>${dayLabel(d).slice(3)}${eqDayPhoto(eid,d)?' ✓':''}</button>`).join('')}</div>`:'';
  openModal(`${daily?'일간 사진':'주간 사진'} · ${eqName(e)}`,`<div class="card">${daily?`<b>${dayLabel(day)}</b>${dayChips}`:`<b>${weekLabel(mon)}</b> <span class="muted small">(${md(mon)}~${md(addDays(mon,5))})</span>`}
     <div class="small muted" style="margin-top:4px">장비당 <b>${daily?'하루에 한 번 (매일)':'한 주에 한 번'}</b>, 항목마다 사진 1장. 먼저 <b>점검사진</b>(점검자와 장비가 함께 나온 사진)을 올려주세요.${matchMedia('(hover:hover) and (pointer:fine)').matches?' PC에서는 사진 파일을 항목 칸에 <b>끌어다 놓아도</b> 됩니다.':''}${prev?` · 마지막 저장 ${h(prev.by||'')} ${fmtDT(prev.updated||prev.created)}`:''}</div>
     <div class="small" style="margin-top:6px" id="wpProg"></div></div>
   <div id="wpSlots"></div>
   <input type="file" accept="image/*" capture="environment" hidden id="wpCam"><input type="file" accept="image/*" hidden id="wpGalIn">
   <div class="grid g2"><button class="btn xl" id="wpSave">${prev?'수정 저장':'저장'}</button>${prev&&canDel(prev)?`<button class="btn xl line" id="wpDel">이 ${daily?'날':'주'} 사진 삭제</button>`:''}</div>`,b=>{
    const draw=()=>{
      $('#wpProg',b).innerHTML=`등록 <b>${slots.filter(s=>st[s.t]).length}</b> / ${slots.length}`;
      $('#wpSlots',b).innerHTML=slots.map((s,i)=>`<div class="card wpslot${st[s.t]?' done':''}"><div class="row" style="gap:10px;align-items:flex-start">
        <div class="wpthumb">${st[s.t]?`<img src="${st[s.t]}">`:'<i class="i i-camera"></i>'}</div>
        <div class="grow" style="min-width:0"><b>${h(s.t)}</b>${s.d?`<div class="small muted">${h(s.d)}</div>`:''}
          <div class="row" style="margin-top:8px;gap:6px"><button type="button" class="btn sm${st[s.t]?' line':''}" data-cam="${i}"><i class="i i-camera"></i> ${st[s.t]?'다시 촬영':'촬영'}</button><button type="button" class="btn sm ghost" data-gal="${i}">갤러리</button>${st[s.t]?`<button type="button" class="btn sm line" data-rm="${i}">삭제</button>`:''}</div></div></div></div>`).join('');
      $$('[data-cam]',b).forEach(x=>x.onclick=()=>{target=slots[+x.dataset.cam].t;$('#wpCam',b).click()});
      $$('[data-gal]',b).forEach(x=>x.onclick=()=>{target=slots[+x.dataset.gal].t;withGalleryConsent(()=>$('#wpGalIn').click())});
      $$('[data-rm]',b).forEach(x=>x.onclick=()=>{delete st[slots[+x.dataset.rm].t];draw()});
      bindSlotDrop(b,'.wpslot',async(i,f)=>{try{st[slots[i].t]=await compressImg(f);dirty=true;draw()}catch(x){toast('사진 처리 실패')}});
    };draw();
    let dirty=false;MODAL_GUARD=()=>!dirty||confirm('저장하지 않은 사진이 있어요. 닫으면 사라집니다. 닫을까요?');
    $$('#wpDays [data-day]',b).forEach(c=>c.onclick=()=>{if(c.dataset.day===day)return;if(dirty&&!confirm('저장하지 않은 사진이 있어요. 다른 날로 옮기면 사라집니다. 옮길까요?'))return;MODAL_GUARD=null;eqWeekPhotoForm(eid,mon,tr,c.dataset.day)});
    $('#wpSlots',b).addEventListener('click',ev=>{if(ev.target.closest('[data-rm]'))dirty=true});
    const take=async ev=>{const fl=ev.target.files[0];ev.target.value='';if(!fl||!target)return;try{st[target]=await compressImg(fl);dirty=true;draw()}catch(x){toast('사진 처리 실패')}};
    $('#wpCam',b).onchange=take;$('#wpGalIn',b).onchange=take;
    const del=$('#wpDel',b);if(del)del.onclick=async()=>{if(!confirm(`이 ${daily?'날':'주'}의 사진을 모두 삭제할까요?`))return;try{await remove('eqchecks',prev.id);closeModal();R[cur]()}catch(x){toast(x.message)}};
    $('#wpSave',b).onclick=async()=>{const photos=slots.filter(s=>st[s.t]).map(s=>({slot:s.t,cap:s.t,src:st[s.t]}));if(!photos.length)return toast('사진을 1장 이상 올려주세요');
      const sv=$('#wpSave',b);let ok;sv.disabled=true;sv.textContent='서버에 저장 중…';
      try{ok=await saveConfirm('eqchecks',{...eqPhotoKey(eid,mon,tr,day),track:tr,week:mon,equipId:e.id,type:e.type||'',plate:e.plate||'',company:e.company||'',manager:e.manager||'',
        photos,by:S.inspector||'',created:prev?prev.created:nowLocal(),updated:nowLocal()})}
      catch(x){sv.disabled=false;sv.textContent='다시 저장';return saveRejectedAlert(x)}
      MODAL_GUARD=null;closeModal();toast(ok?`${daily?dayLabel(day):weekLabel(mon)} 사진 ${photos.length}/${slots.length} 서버에 저장됨`:`사진 ${photos.length}장 기기에 저장됨 · 연결되면 자동으로 서버에 보냅니다`);R[cur]()};
  });
}
