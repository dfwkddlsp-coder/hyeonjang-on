// 현장ON — 위험성평가 근로자 설문 화면 (로그인 없음). 서버: worker/routes/survey.js
// 설문 모양(질문·번역·업체·공종)은 설문을 열 때 관리자 앱이 만든 것(form, cos)을 그대로 받음. 번역은 한국어 문장이 열쇠.
'use strict';
(()=>{
  const id=(location.hash.match(/^#([A-Za-z0-9]{24,64})/)||[])[1];
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
  const h=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const NAMES={ko:'한국어',en:'English',zh:'中文',vi:'Tiếng Việt',kk:'Қазақша',my:'မြန်မာ'};
  /* 설문을 못 받았을 때 쓰는 문장 (서버에 닿기 전) */
  const PRE={'없는 설문입니다':{en:'Survey not found',zh:'找不到问卷',vi:'Không tìm thấy khảo sát',kk:'Сауалнама табылмады',my:'စစ်တမ်းကို ရှာမတွေ့ပါ'},
    '마감된 설문입니다':{en:'This survey is closed',zh:'问卷已截止',vi:'Khảo sát đã kết thúc',kk:'Сауалнама жабылды',my:'ဤစစ်တမ်း ပိတ်ပြီးပါပြီ'},
    '인터넷 연결을 확인하고 다시 눌러 주세요':{en:'Check your internet connection and try again',zh:'请检查网络连接后重试',vi:'Kiểm tra kết nối mạng rồi thử lại',kk:'Интернет байланысын тексеріп, қайта басыңыз',my:'အင်တာနက်ချိတ်ဆက်မှုကို စစ်ပြီး ထပ်နှိပ်ပါ'}};
  const app=$('#app');
  let F=null,lang=localStorage.getItem('hjon-sv-lang')||'',st={company:'',co2:'',job:'',job2:'',name:'',agree:false,ans:{}},sig=null;
  const T=ko=>lang==='ko'||!F?ko:(((F.form.tr||{})[lang]||{})[ko]||ko);
  const both=ko=>{const x=T(ko);return x===ko?h(ko):`${h(x)}<br><small style="font-weight:500;color:var(--sub)">${h(ko)}</small>`};
  const dev=()=>{let d=localStorage.getItem('hjon-sv-dev');if(!d){d=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem('hjon-sv-dev',d)}return d};
  const msg=(ko,extra)=>{const l=lang||(navigator.language||'ko').slice(0,2);const x=l==='ko'?ko:((PRE[ko]||{})[l]||ko);app.innerHTML=`<div class="card done"><b>${h(x)}</b>${x!==ko?`<div class="sub">${h(ko)}</div>`:''}${extra||''}</div>`};
  const visible=q=>{if(!q.if)return true;const a=st.ans[q.if.id],v=q.if.v||[];return Array.isArray(a)?a.some(x=>v.includes(x)):v.includes(a)};

  async function load(){
    if(!id)return msg('없는 설문입니다');
    if(localStorage.getItem('hjon-sv-done-'+id))return thanks();
    try{const r=await fetch('/api/survey/open/'+id,{cache:'no-store'});const j=await r.json().catch(()=>({}));
      if(!r.ok)return msg(j.code==='closed'?'마감된 설문입니다':'없는 설문입니다');F=j}
    catch(e){return msg('인터넷 연결을 확인하고 다시 눌러 주세요','<button class="btn" onclick="location.reload()">↻</button>')}
    if(!F.langs.includes(lang)){const nav=(navigator.language||'').slice(0,2);lang=F.langs.includes(nav)?nav:'ko'}
    draw();
  }
  function thanks(){app.innerHTML=`<div class="card done"><b>${h(T('고맙습니다. 제출했습니다.'))}</b>${lang!=='ko'?'<div class="sub">고맙습니다. 제출했습니다.</div>':''}</div>`}

  function draw(){
    const cos=F.cos||{},coList=Object.keys(cos),jobs=cos[st.company]||[];
    const sel=(k,list,val,other)=>`<select data-k="${k}"><option value="">${h(T('고르기'))}</option>${list.map(x=>`<option ${x===val?'selected':''}>${h(x)}</option>`).join('')}<option value="__" ${other?'selected':''}>${h(T('직접 입력'))}</option></select>`;
    app.innerHTML=`<div class="lang">${F.langs.map(l=>`<button data-l="${l}" class="${l===lang?'on':''}">${h(NAMES[l]||l)}</button>`).join('')}</div>
     <div class="card"><h1>${h(F.title||T('우리 현장 위험성평가 설문'))}</h1><div class="sub">${h(T('이름과 서명은 위험성평가 참여 기록으로만 씁니다.'))}</div></div>
     <div class="card">
      <label class="f">${both('업체')}</label>${coList.length?sel('company',coList,st.company,st.company==='__'):''}${!coList.length||st.company==='__'?`<input data-k="co2" value="${h(st.co2)}" style="margin-top:8px">`:''}
      <label class="f">${both('공종')}</label>${coList.length&&!st.company?`<select disabled><option>${h(T('고르기'))}</option></select>`:jobs.length?sel('job',jobs,st.job,st.job==='__'):''}${(coList.length&&!st.company)?'':!jobs.length||st.job==='__'?`<input data-k="job2" value="${h(st.job2)}" style="margin-top:8px">`:''}
      <label class="f">${both('이름')}</label><input data-k="name" value="${h(st.name)}" placeholder="${h(T('외국인은 외국인등록증 이름 그대로'))}" autocomplete="name">
     </div>
     ${F.form.q.filter(visible).map(q=>`<div class="card" data-q="${h(q.id)}"><div class="q">${q.no?`<span class="n">${h(q.no)}</span>`:''}${h(T(q.t))}${q.type==='multi'?` <small>${h(T('(여러 개)'))}</small>`:''}${!q.req&&q.type==='text'?` <small>${h(T('(선택)'))}</small>`:''}</div>
       ${lang!=='ko'&&T(q.t)!==q.t?`<div class="sub" style="margin:-4px 0 8px">${h(q.t)}</div>`:''}
       ${q.type==='text'?`<textarea data-t="${h(q.id)}">${h(st.ans[q.id]||'')}</textarea>`:`<div class="opts">${q.opts.map((o,i)=>`<button data-o="${h(q.id)}:${i}" class="${(q.type==='one'?st.ans[q.id]===i:(st.ans[q.id]||[]).includes(i))?'on':''}">${h(T(o))}</button>`).join('')}</div>`}</div>`).join('')}
     <div class="card"><div class="q">${both('서명')}</div><div class="sig"><canvas></canvas><span>${h(T('여기에 손가락으로 서명'))}</span></div>
      <div class="row"><span></span><button class="ghost" id="clr">${h(T('지우기'))}</button></div>
      <label class="agree"><input type="checkbox" id="agree" ${st.agree?'checked':''}><span>${h(T('이름·서명을 위험성평가 참여 기록으로 쓰는 데 동의합니다'))}</span></label></div>
     <button class="btn" id="go">${h(T('제출'))}</button><div class="err" id="err"></div>`;
    $$('[data-l]').forEach(b=>b.onclick=()=>{save();lang=b.dataset.l;localStorage.setItem('hjon-sv-lang',lang);draw()});
    $$('select[data-k]').forEach(s=>s.onchange=()=>{save();st[s.dataset.k]=s.value;if(s.dataset.k==='company'){st.job='';st.job2=''}draw()});
    $$('[data-o]').forEach(b=>b.onclick=()=>{save();const [qid,i]=[b.dataset.o.split(':')[0],+b.dataset.o.split(':')[1]],q=F.form.q.find(x=>x.id===qid);
      if(q.type==='one')st.ans[qid]=st.ans[qid]===i?undefined:i;else{const a=new Set(st.ans[qid]||[]),na=q.opts.indexOf('해당 없음');a.has(i)?a.delete(i):a.add(i);/* 「해당 없음」은 다른 답과 함께 못 고름 */if(a.has(i)&&na>=0){if(i===na){a.clear();a.add(i)}else a.delete(na)}st.ans[qid]=[...a].sort((x,y)=>x-y)}draw()});
    sig=pad($('.sig'),sig&&sig.data());
    $('#clr').onclick=()=>sig.clear();
    $('#go').onclick=send;
  }
  /* 다시 그리기 전에 글자 칸 값을 st에 */
  function save(){$$('input[data-k]').forEach(i=>st[i.dataset.k]=i.value);$$('[data-t]').forEach(t=>st.ans[t.dataset.t]=t.value);const a=$('#agree');if(a)st.agree=a.checked;if(sig)sig.keep=sig.data()}

  function pad(box,keep){const cv=$('canvas',box),hint=$('span',box),ctx=cv.getContext('2d');let empty=true,last=null,drawing=false;
    const setup=()=>{const r=cv.getBoundingClientRect(),d=window.devicePixelRatio||1;cv.width=r.width*d;cv.height=r.height*d;ctx.setTransform(d,0,0,d,0,0);ctx.lineWidth=2.6;ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#111';
      if(keep){const im=new Image();im.onload=()=>{ctx.drawImage(im,0,0,r.width,r.height);empty=false;hint.hidden=true};im.src=keep}};
    setup();
    const pos=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
    cv.onpointerdown=e=>{drawing=true;try{cv.setPointerCapture(e.pointerId)}catch(x){}last=pos(e);ctx.beginPath();ctx.arc(last[0],last[1],1.2,0,7);ctx.fillStyle='#111';ctx.fill();empty=false;hint.hidden=true;e.preventDefault()};
    cv.onpointermove=e=>{if(!drawing)return;const p=pos(e);ctx.beginPath();ctx.moveTo(last[0],last[1]);ctx.lineTo(p[0],p[1]);ctx.stroke();last=p;e.preventDefault()};
    cv.onpointerup=cv.onpointercancel=()=>{drawing=false};
    ['touchstart','touchmove'].forEach(t=>cv.addEventListener(t,e=>{if(e.cancelable)e.preventDefault()},{passive:false}));
    return {isEmpty:()=>empty,data:()=>empty?'':cv.toDataURL('image/png'),clear:()=>{ctx.clearRect(0,0,cv.width,cv.height);empty=true;hint.hidden=false}}}

  async function send(){save();
    const err=t=>{$('#err').textContent=T(t)};$$('.miss').forEach(x=>x.classList.remove('miss'));
    const company=(st.company==='__'||!Object.keys(F.cos||{}).length?st.co2:st.company).trim();
    const job=(st.job==='__'||!(F.cos||{})[st.company]||!(F.cos||{})[st.company].length?st.job2:st.job).trim();
    if(!company||!job||!st.name.trim())return err('업체·공종·이름을 입력하세요');
    const ans={};for(const q of F.form.q){if(!visible(q))continue;const a=st.ans[q.id];if(a!==undefined&&a!==''&&!(Array.isArray(a)&&!a.length))ans[q.id]=typeof a==='string'?a.trim():a;
      if(q.req&&ans[q.id]===undefined){const c=$(`[data-q="${q.id}"]`);if(c){c.classList.add('miss');c.scrollIntoView({block:'center',behavior:'smooth'})}return err('답하지 않은 질문이 있습니다')}}
    if(sig.isEmpty())return err('서명을 해 주세요');
    if(!st.agree)return err('동의에 체크해 주세요');
    const b=$('#go');b.disabled=true;b.textContent=T('보내는 중…');
    try{const r=await fetch('/api/survey/open/'+id,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({dev:dev(),lang,company,job,name:st.name.trim(),sign:sig.data(),agree:true,ans})});
      const j=await r.json().catch(()=>({}));
      if(r.ok||j.code==='dup'){localStorage.setItem('hjon-sv-done-'+id,'1');if(j.code==='dup')return msg('이 폰으로 이미 냈습니다');return thanks()}
      b.disabled=false;b.textContent=T('제출');
      err(j.code==='closed'?'마감된 설문입니다':j.code==='sign'?'서명을 해 주세요':j.code==='agree'?'동의에 체크해 주세요':j.code==='need'?'답하지 않은 질문이 있습니다':(j.error||'인터넷 연결을 확인하고 다시 눌러 주세요'))}
    catch(e){b.disabled=false;b.textContent=T('제출');err('인터넷 연결을 확인하고 다시 눌러 주세요')}}
  load();
})();
