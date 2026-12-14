// 현장ON — 현장 기준 panels: home layout, categories, form wording
'use strict';
/* 홈 화면 배치: 운영자가 설정 → 현장 기준에서 순서·넓게·숨기기 (모든 사용자에게 같게 적용) */
const HL_BASE={eqcheck:'장비점검',strike:'삼진아웃',alcohol:'음주측정',workers:'근로자',equip:'장비',vuln:'취약근로자',dash:'안전현황'};
function hlNames(){const o={...HL_BASE};for(const c of docCats())o['d_'+c.k]=c.name;return o}
function homeLayout(){const N=hlNames();
  const cur=(Array.isArray(S.homeLayout)?S.homeLayout:[]).map(it=>it&&it.k==='plans'?{...it,k:'d_plans'}:it).filter(it=>it&&N[it.k]);
  const seen=new Set(cur.map(it=>it.k));
  const rest=[...DEF.homeLayout.map(it=>it.k),...Object.keys(N)].filter((k,i,a)=>N[k]&&!seen.has(k)&&a.indexOf(k)===i);
  return [...cur.map(it=>({k:it.k,wide:!!it.wide,hide:!!it.hide,name:it.name||''})),...rest.map(k=>({k,wide:k==='eqcheck',hide:false,name:''}))]}
function applyHomeLayout(){const g=$('.hm-grid',V$());if(!g)return;
  for(const it of homeLayout()){const b=g.querySelector(`[data-hl="${it.k}"]`)||g.querySelector(`[data-go="${it.k}"]:not([data-hl])`);if(!b)continue;
    b.classList.toggle('wide',it.wide);b.hidden=it.hide;if(it.name)$('.nm',b).textContent=it.name;g.appendChild(b)}}
/* 카테고리: 한 줄 목록(이름 · 유형 · 열람 · 건수), 누르면 고치는 창. 창에서 확인하면 바로 저장 */
function bindDocCats(){const box=$('#dcBox');if(!box)return;let L=docCats().map(c=>({...c}));
  const cnt=c=>PL.filter(p=>(p.cat||'plans')===c.k).length+RC.filter(r=>r.cat===c.k).length+(typeof RK!=='undefined'?RK.filter(r=>r.cat===c.k).length:0);
  const render=()=>{box.innerHTML=`<div class="s-list">${L.map((c,i)=>{const ty=catType(c),n=cnt(c);
      return `<button type="button" class="s-row" data-dc="${i}"><span class="s-m"><b>${h(c.name)}</b><small>${h(CAT_TYPES[ty]||ty)} · ${c.scope==='staff'?'운영자·관리자만':'모두 열람'}${ty==='check'?` · 점검 항목 ${catItems(c).length}개`:ty==='form'?` · 양식 칸 ${(c.fields||[]).length}개`:''}</small></span><span class="s-n">${n}건</span><i class="s-chev"></i></button>`}).join('')}</div>
    <button type="button" class="btn sm line" id="dcAdd" style="margin-top:10px"><i class="i i-plus"></i> 카테고리 추가</button>`;
    $$('[data-dc]',box).forEach(x=>x.onclick=()=>edit(L[+x.dataset.dc],false));
    $('#dcAdd',box).onclick=()=>edit({k:uid(),name:'',scope:'all'},true)};
  const edit=(c,isNew)=>{const n=isNew?0:cnt(c),ty=catType(c);
    openModal(isNew?'카테고리 추가':'카테고리 고치기',`<label class="f">이름</label><input class="inp" id="dcN" value="${h(c.name)}" placeholder="예) 현장 운영안">
      <label class="f">유형 ${n?'<span class="muted">(기록이 있어 바꿀 수 없음)</span>':''}</label><select class="inp" id="dcT" ${n?'disabled':''}>${Object.entries(CAT_TYPES).map(([k,l])=>`<option value="${k}" ${ty===k?'selected':''}>${l}</option>`).join('')}</select>
      <label class="f">열람</label><div class="seg" id="dcS" style="margin:0"><button type="button" data-s="all" class="${c.scope!=='staff'?'on':''}">모두 열람</button><button type="button" data-s="staff" class="${c.scope==='staff'?'on':''}">운영자·관리자만</button></div>
      <div id="dcCfgW"></div>
      <button class="btn" id="dcOk" style="width:100%;margin-top:16px">${isNew?'추가':'저장'}</button>
      ${isNew?'':`<button class="btn line" id="dcDel" style="width:100%;margin-top:8px" ${n||L.length<2?'disabled':''}>${n?`삭제 (기록 ${n}건이 있어 지울 수 없음)`:L.length<2?'삭제 (하나는 남겨야 함)':'삭제'}</button>`}`,m=>{
      let scope=c.scope==='staff'?'staff':'all';
      $$('#dcS button',m).forEach(b=>b.onclick=()=>{scope=b.dataset.s;$$('#dcS button',m).forEach(x=>x.classList.toggle('on',x===b))});
      const take=()=>{const name=$('#dcN',m).value.trim();if(!name){toast('카테고리 이름을 입력하세요');return false}c.name=name;c.scope=scope;if(!n)c.type=$('#dcT',m).value;return true};
      const cfg=()=>{const t=$('#dcT',m).value;$('#dcCfgW',m).innerHTML=t==='check'||t==='form'?`<button type="button" class="btn sm line" id="dcCfg" style="margin-top:14px">${t==='check'?'점검 항목':'양식 칸'} 구성 ›</button>`:'';
        const b=$('#dcCfg',m);if(b)b.onclick=()=>{if(!take())return;if(isNew)L.push(c);closeModal();catConfig(c,saveCats)}};
      $('#dcT',m).onchange=cfg;cfg();
      $('#dcOk',m).onclick=async()=>{if(!take())return;if(isNew)L.push(c);closeModal();await saveCats()};
      const d=$('#dcDel',m);if(d)d.onclick=async()=>{if(!confirm(`「${c.name}」 카테고리를 지울까요?`))return;L=L.filter(x=>x!==c);closeModal();await saveCats()}})};
  const saveCats=async()=>{if(L.some(c=>!c.name.trim()))return toast('카테고리 이름을 입력하세요');
      L=L.map(c=>({k:c.k,name:c.name.trim(),scope:c.scope==='staff'?'staff':'all',type:catType(c),mode:c.mode==='week'?'week':'each',items:c.items||'',fields:c.fields||[]}));S.docCats=L;await saveSettings();
      if(SERVER){await queueShared();
        for(const p of PL){const c=L.find(x=>x.k===(p.cat||'plans'));if(c&&(p.scope||'all')!==c.scope)await save('plans',{...p,cat:p.cat||'plans',scope:c.scope})}
        for(const r of RC){const c=L.find(x=>x.k===r.cat);if(c&&(r.scope||'all')!==c.scope)await save('records',{...r,scope:c.scope})}}
      toast('카테고리 저장됨');R.settings('site')};
  render()}
function bindForms(){const box=$('#fmBox');if(!box)return;
  box.innerHTML=FORM_FIELDS.map(([k,l,big])=>`<label class="f">${l}</label>${big?`<textarea class="inp" data-fm="${k}" rows="3" placeholder="${h(FORM_DEF[k])}">${h((S.forms||{})[k]||'')}</textarea>`:`<input class="inp" data-fm="${k}" value="${h((S.forms||{})[k]||'')}" placeholder="${h(FORM_DEF[k])}">`}`).join('')+
    '<div class="row" style="margin-top:10px"><button class="btn sm ghost" id="fmReset">모두 기본 문구로</button><span style="flex:1"></span><button class="btn sm" id="fmSave">양식 문구 저장</button></div>';
  const commit=async f=>{S.forms=f;await saveSettings();if(SERVER)await queueShared();toast('양식 문구 저장됨')};
  $('#fmSave').onclick=()=>{const f={};$$('[data-fm]',box).forEach(x=>{const v=x.value.trim();if(v)f[x.dataset.fm]=v});commit(f)};
  $('#fmReset').onclick=async()=>{if(!confirm('모든 양식 문구를 기본값으로 되돌릴까요?'))return;await commit({});bindForms()}}
/* 홈 화면 배치: 아이폰 홈처럼 타일을 끌어서 옮김 (마우스는 바로, 손가락은 길게 눌러서). 타일을 누르면 이름·넓게·보이기.
   바꾸는 즉시 저장되고 모든 사용자 홈에 같게 적용 */
function bindHomeLayout(){const box=$('#hlBox');if(!box)return;let L=homeLayout();const N=hlNames();
  const commit=async msg=>{S.homeLayout=L.map(it=>({k:it.k,wide:it.wide,hide:it.hide,name:it.name||''}));await saveSettings();if(SERVER)await queueShared();renderNav();toast(msg||'홈 배치 저장됨')};
  const ic=k=>k.startsWith('d_')?'plans':k;
  const render=()=>{box.className='hl-board';
    box.innerHTML=`<div class="hl-grid">${L.map((it,i)=>`<div class="hl-t${it.wide?' wide':''}${it.hide?' off':''}" data-i="${i}" role="button" tabindex="0" aria-label="${h(it.name||N[it.k])} (끌어서 옮기기, 누르면 설정)">
        <span class="hl-ic"><i class="i i-${ic(it.k)}"></i></span><b>${h(it.name||N[it.k])}</b>${it.hide?'<small>숨김</small>':it.wide?'<small>넓게</small>':''}</div>`).join('')}</div>
      <div class="hl-foot"><span>${matchMedia('(pointer:coarse)').matches?'길게 눌러 끌어 옮기세요':'끌어서 옮기세요'} · 누르면 이름·넓게·숨기기</span><button type="button" class="btn sm ghost" id="hlReset">기본 배치로</button></div>`;
    $('#hlReset',box).onclick=()=>{if(!confirm('홈 배치를 기본값으로 되돌릴까요?'))return;S.homeLayout=[];L=homeLayout();render();commit('기본 배치로 되돌렸습니다')};
    $$('.hl-t',box).forEach(t=>bindDrag(t))};
  /* 타일 설정: 이름·넓게·보이기 */
  const edit=i=>{const it=L[i];
    openModal('타일 설정',`<label class="f">이름 <span class="muted">(비우면 「${h(N[it.k])}」)</span></label><input class="inp" id="hlN" value="${h(it.name||'')}" placeholder="${h(N[it.k])}">
      <label class="row" style="gap:8px;margin-top:14px"><input type="checkbox" id="hlW" ${it.wide?'checked':''}> 넓게 (두 칸)</label>
      <label class="row" style="gap:8px;margin-top:10px"><input type="checkbox" id="hlS" ${it.hide?'':'checked'}> 홈에 보이기</label>
      <button class="btn" id="hlOk" style="width:100%;margin-top:16px">확인</button>`,m=>{$('#hlOk',m).onclick=()=>{it.name=$('#hlN',m).value.trim();it.wide=$('#hlW',m).checked;it.hide=!$('#hlS',m).checked;closeModal();render();commit()}})};
  /* 끌기: 놓을 자리를 손가락 아래 타일로 정하고, 다른 타일은 미끄러지듯 자리를 비킴 (FLIP) */
  const bindDrag=t=>{let st=null,timer=0;
    const grid=()=>$('.hl-grid',box);
    const flip=fn=>{const ts=$$('.hl-t',box).filter(x=>x!==st.el),r0=new Map(ts.map(x=>[x,x.getBoundingClientRect()]));fn();
      ts.forEach(x=>{const a=r0.get(x),b=x.getBoundingClientRect();if(!a||(a.left===b.left&&a.top===b.top))return;x.style.transition='none';x.style.transform=`translate(${a.left-b.left}px,${a.top-b.top}px)`;
        requestAnimationFrame(()=>{x.style.transition='transform .22s cubic-bezier(.2,.8,.2,1)';x.style.transform=''})})};
    const follow=(x,y)=>{const g=grid().getBoundingClientRect();st.el.style.transform=`translate(${x-g.left-st.gx-st.el.offsetLeft}px,${y-g.top-st.gy-st.el.offsetTop}px) scale(1.04)`};
    const begin=(x,y)=>{st.on=true;st.el.classList.add('drag');box.classList.add('dragging');haptic('press');follow(x,y)};
    const block=e=>{if(st&&st.on&&e.cancelable)e.preventDefault()}; /* 끄는 동안 화면이 스크롤되지 않게 */
    const move=e=>{if(!st)return;const x=e.clientX,y=e.clientY;
      if(!st.on){if(Math.hypot(x-st.x,y-st.y)>8){if(st.touch)end(null,true);else begin(x,y)}return}
      e.preventDefault();follow(x,y);
      st.el.style.visibility='hidden';const under=document.elementFromPoint(x,y);st.el.style.visibility='';
      const o=under&&under.closest('.hl-t');if(!o||o===st.el||!box.contains(o))return;
      const r=o.getBoundingClientRect(),after=o.compareDocumentPosition(st.el)&Node.DOCUMENT_POSITION_PRECEDING;
      /* 가운데를 넘어야 자리를 바꿈 (왔다 갔다 떨리지 않게) */
      if(after?(x<r.left+r.width*.35&&y<r.bottom):(x>r.left+r.width*.65||y>r.bottom-4))return;
      flip(()=>o.parentNode.insertBefore(st.el,after?o.nextSibling:o));haptic('tick');follow(x,y)};
    const end=(e,cancel)=>{clearTimeout(timer);document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',end);document.removeEventListener('touchmove',block);
      if(!st)return;const was=st;st=null;box.classList.remove('dragging');
      if(!was.on){if(!cancel&&e&&e.type==='pointerup')edit(+t.dataset.i);return}
      was.el.style.transition='transform .18s ease';was.el.style.transform='';setTimeout(()=>{was.el.classList.remove('drag');was.el.style.transition=''},180);
      const order=$$('.hl-t',box).map(x=>+x.dataset.i);if(order.every((v,i)=>v===i))return;
      L=order.map(i=>L[i]);setTimeout(()=>{render();commit()},190)};
    t.onpointerdown=e=>{if(e.button>0)return;const r=t.getBoundingClientRect();
      st={el:t,x:e.clientX,y:e.clientY,gx:e.clientX-r.left,gy:e.clientY-r.top,on:false,touch:e.pointerType!=='mouse'};
      document.addEventListener('pointermove',move,{passive:false});document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
      document.addEventListener('touchmove',block,{passive:false});
      if(st.touch)timer=setTimeout(()=>{if(st&&!st.on)begin(st.x,st.y)},280)};
    t.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();edit(+t.dataset.i)}};
    t.oncontextmenu=e=>e.preventDefault()};
  render()}
