// 현장ON — 안전감시단 근무일지 설정 카드 (S.watch: 지적 종류·고위험 작업·날씨·동·근무시간·최소 건수)
/* ---------- 설정 → 카테고리·양식 → 안전감시단 일지 (set.forms) ---------- */
{const f=R.settings;R.settings=(...a)=>{f(...a);const dc=$('#dcBox');if(!dc||!can('set.forms')||!docCats().some(c=>catType(c)==='watch'))return;
  const c=wlCfg(),n=k=>wlList(k).length;
  const fold=document.createElement('details');fold.className='card sfold';fold.dataset.sc='forms';fold.id='wlSet';
  fold.innerHTML=`<summary><b>안전감시단 일지</b><span>항목 ${n('kinds')} · 고위험 작업 ${n('high')} · 근무 ${h(c.hours)} · 마감 오전 ${c.minAm}·오후 ${c.minPm}</span></summary><div></div>`;
  const anchor=$('#rkSet')||$('#fmFold')||$('#hlBox').closest('.card');if(anchor.id==='fmFold')anchor.before(fold);else anchor.after(fold);
  const card=$('div',fold),ta=(id,l,k)=>`<label class="f">${l} (한 줄에 하나)</label><textarea class="inp" id="${id}" rows="4">${h(c[k])}</textarea>`;
  card.innerHTML=`<div class="small muted">현장명은 현장 기준, 성명은 로그인한 사람으로 고정됩니다. 조치(즉시 시정 · 관리자 보고 · 작업 중지)는 출력 양식과 묶여 있어 고정입니다.</div>
   <div class="grid g2" style="gap:8px"><div><label class="f">근무시간</label><input class="inp" id="wsH" value="${h(c.hours)}"></div>
   <div><label class="f">마감 최소 건수 (오전 · 오후)</label><div class="row" style="gap:6px;flex-wrap:nowrap"><input class="inp" type="number" min="0" max="6" id="wsA" value="${+c.minAm}"><input class="inp" type="number" min="0" max="6" id="wsP" value="${+c.minPm}"></div></div></div>
   <label class="f">출력물 로고</label><div class="row" style="gap:8px"><div id="wsLp" style="width:96px;height:48px;display:flex;align-items:center;justify-content:center;background:#fff;border-radius:8px"></div>
     <label class="btn sm line">바꾸기<input type="file" accept="image/*" id="wsLf" hidden></label><button type="button" class="btn sm ghost" id="wsLd">기본</button><button type="button" class="btn sm ghost" id="wsLn">빼기</button></div>
   ${ta('wsK','지적 항목','kinds')}${ta('wsG','고위험 작업','high')}${ta('wsW','날씨','weather')}${ta('wsD','동 목록','dongs')}
   <div class="row" style="margin-top:12px"><button type="button" class="btn sm ghost" id="wsReset">기본값으로</button><span class="grow"></span><button type="button" class="btn sm" id="wsSave">감시단 일지 설정 저장</button></div>`;
  let logo=c.logo||'';const lp=()=>{$('#wsLp',card).innerHTML=logo==='none'?'<span class="small muted">없음</span>':`<img src="${h(logo||'wl-logo.jpg')}" style="max-width:96px;max-height:48px">`};lp();
  $('#wsLd',card).onclick=()=>{logo='';lp()};$('#wsLn',card).onclick=()=>{logo='none';lp()};
  $('#wsLf',card).onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image();im.onload=()=>{const k=Math.min(1,480/im.width,240/im.height),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(im,0,0,cv.width,cv.height);logo=cv.toDataURL('image/jpeg',.85);URL.revokeObjectURL(im.src);lp()};im.src=URL.createObjectURL(f)};
  $('#wsReset',card).onclick=async()=>{if(!confirm('감시단 일지 설정을 기본값으로 되돌릴까요?'))return;S.watch={};await saveSettings();if(SERVER)await queueShared();toast('기본값으로 되돌렸습니다');R.settings(...a)};
  $('#wsSave',card).onclick=async()=>{const v=id=>$(id,card).value.trim(),num=id=>Math.max(0,Math.min(WL_MAX,parseInt(v(id),10)||0));
    if(num('#wsA')+num('#wsP')>WL_MAX)return toast(`오전·오후 합이 ${WL_MAX}건을 넘을 수 없습니다`);
    S.watch={hours:v('#wsH')||WL_DEF.hours,minAm:num('#wsA'),minPm:num('#wsP'),kinds:v('#wsK'),high:v('#wsG'),weather:v('#wsW'),dongs:v('#wsD'),logo};
    await saveSettings();if(SERVER)await queueShared();toast('감시단 일지 설정을 저장했습니다')}}}
