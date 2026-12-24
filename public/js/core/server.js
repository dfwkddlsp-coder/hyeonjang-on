// 현장ON — server mode: roles, API, sync, login
'use strict';
/* 서버 모드 (Cloudflare Worker + D1): 로그인하면 SERVER=true, ME=로그인 사용자 */
let SERVER=false,ME=null;
const isAdmin=()=>!SERVER||(ME&&ME.role==='admin');
/* 장비운전원처럼 본인 장비만: driver(계정) · guest(QR 임시 운전원, 그날 자정까지) */
const isDriver=()=>SERVER&&!!ME&&(ME.role==='driver'||ME.role==='guest');
/* 본인 글인가: 운영자는 전부, 그 밖에는 쓴 사람만 (예전 기록은 서버가 남긴 작성자 이름으로). 서버도 같은 규칙 */
const ownRec=o=>!!o&&(isAdmin()||(!!ME&&(o.byId?o.byId===ME.id:!!o._by&&o._by===ME.name)));
/* 감시단: 근로자·장비는 잘라 받은 사본뿐이라 대장을 고치지 않음, 남의 삼진아웃·음주 기록은 안 받음 */
const isWatcher=()=>SERVER&&!!ME&&ME.role==='watcher';
const isGuest=()=>SERVER&&!!ME&&ME.role==='guest';
/* 세부 권한 (설정 → 권한에서 운영자가 정함, 서버가 알려 준 내 권한 목록). 운영자·기기 저장 모드는 전부 */
const can=p=>!SERVER||(!!ME&&(ME.role==='admin'||(ME.perms||[]).includes(p)));
/* 글 지우기: 내 글이면 '본인 글 삭제', 남의 글이면 '남의 글 삭제' 권한 */
const canDel=o=>!!o&&(!SERVER||(ownRec(o)&&!isAdmin()?can('del.own'):can('del.any')||isAdmin()));
/* 관리자·운영자: 취약근로자 열람, 파일(대장 엑셀·PDF) 등록 */
const isStaff=()=>!SERVER||(!!ME&&(ME.role==='admin'||ME.role==='manager'));
const roleBadge=r=>r==='guest'?'<span class="badge bwarn">임시 운전원</span>':r==='admin'?'<span class="badge">운영자</span>':r==='manager'?'<span class="badge">관리자</span>':r==='driver'?'<span class="badge bgray">장비운전원</span>':r==='watcher'?'<span class="badge bgray">감시단</span>':'<span class="badge bgray">사용자</span>';
const SHARED_KEYS=['risk','watch','site','guide','colAlias','joinOpen','periodMonths','vtypes','levels','alcMode','alc','alcMsg','vulnAge','dash','bp','schedPm','eqItems','eqCheckItems','vulnScope','homeLayout','docCats','forms','eqForms','eqFormsAdded','eqExclude','perms'];
async function api(path,body,signal){
  const r=await fetch('/api/'+path,{signal,method:body!==undefined?'POST':'GET',credentials:'same-origin',headers:body!==undefined?{'content-type':'application/json'}:{},body:body!==undefined?JSON.stringify(body):undefined});
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok||!j){const e=new Error((j&&j.error)||('HTTP '+r.status));e.status=r.status;throw e}
  return j;
}
const kvGet=async k=>{const r=await DB.req(DB.st('kv','readonly').get(k));return r?r.v:undefined};
const kvSet=(k,v)=>DB.put('kv',{k,v});
function applyMe(u){ME=u;Object.assign(S,{inspector:u.name,inspectorOrg:u.org||'',myRole:u.title||'',mySig:u.sig||''})}
function applyShared(d){for(const k of SHARED_KEYS)if(d[k]!==undefined)S[k]=k==='alc'?Object.assign({},DEF.alc,d[k]):d[k];$('#siteName').textContent=S.site||'';purgeVulnIfHidden();if(typeof renderNav==='function'&&$('#nav').childElementCount)renderNav()}
/* 열람 권한이 없으면 이 기기에 받아둔 취약근로자 정보도 지움 */
const vulnVisible=()=>can('vuln.view');
function purgeVulnIfHidden(){if(vulnVisible()||!VU.length)return;VU=[];DB.putMany('vuln',[],true).catch(()=>{})}
function sharedDoc(){const o={id:'shared'};for(const k of SHARED_KEYS)o[k]=S[k];return o}
async function queueShared(){await DB.put('outbox',{k:'settings|shared',store:'settings',id:'shared',data:sharedDoc(),ts:Date.now()});Sync.soon()}
async function applyDoc(d){
  if(d.store==='settings'){if(!d.deleted&&d.data){applyShared(d.data);await saveSettings()}return true}
  if(!STORE[d.store])return false;
  const pend=await DB.req(DB.st('outbox','readonly').get(d.store+'|'+d.id));if(pend)return false; // 내 기기에 더 새 수정이 있음
  const had=STORE[d.store]().find(x=>x.id===d.id);
  if(d.deleted){if(!had)return false;await DB.del(d.store,d.id);memDel(d.store,d.id)}
  else{const o={...d.data,id:d.id};if(had&&JSON.stringify(had)===JSON.stringify(o))return false;await DB.put(d.store,o);memPut(d.store,o)}
  return true}
function softRerender(){const ae=document.activeElement;if(!$('#modal').classList.contains('hidden')||(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName))||$('canvas',V$()))return;R[cur]()}
/* 다음 동기화는 처음부터 전부 다시 받음 (거절된 기록 되돌리기, 사용자 바뀜, 저장소 늘어남, 볼 수 있는 범위 바뀜) */
const resyncAll=()=>kvSet('lastSync',0);
/* 볼 수 있는 범위(역할·권한·감시단에게 보내는 칸 — 서버 viewSig)가 바뀌었나. 기록 자체는 그대로라 '바뀐 것만' 받아서는 옛 사본이 남음.
   중간에 끊겨도 다음에 다시 받게 resyncAll을 먼저, 표시 저장은 나중에 */
async function viewChanged(sig){if(!sig||sig===await kvGet('view'))return false;await resyncAll();await kvSet('view',sig);return true}
const Sync={busy:false,again:false,t:null,state:'',
  soon(){clearTimeout(this.t);this.t=setTimeout(()=>this.run(),400)},
  async run(){if(!SERVER)return;if(this.busy){this.again=true;return}this.busy=true;let changed=false;
    try{const a=await this.push(),b=await this.pull();changed=a||b;this.state='ok'}
    catch(e){if(e.status===401){await kvSet('me',null);location.reload();return}this.state='off'}
    finally{this.busy=false;if(this.again){this.again=false;this.soon()}}
    if(changed)softRerender();badge()},
  async push(){const all=await DB.all('outbox');if(!all.length)return false;let i=0;
    while(i<all.length){const chunk=[];let size=0;while(i<all.length&&chunk.length<20){const n=JSON.stringify(all[i].data).length;if(chunk.length&&size+n>3e6)break;chunk.push(all[i]);size+=n;i++}
      await this.send(chunk)}
    return true},
  /* 서버가 거절한 기록(권한 없음 등)이 전송 대기열을 영영 막지 않게: 묶음이 거절되면 하나씩 다시 보내고,
     그래도 거절된 기록은 대기열에서 빼고 알린 뒤 서버 내용으로 다시 받음 */
  async send(chunk,strict,signal){let r;
    try{r=await api('docs',{docs:chunk.map(o=>({store:o.store,id:o.id,data:o.data}))},signal)}
    catch(e){if(![400,403,413].includes(e.status))throw e;
      if(chunk.length>1){for(const o of chunk)await this.send([o]);return}
      const o=chunk[0];await DB.del('outbox',o.k);await keepRejected(o,e.message);if(STORE[o.store]){await DB.del(o.store,o.id);memDel(o.store,o.id)}await resyncAll();badge();
      if(strict)throw e;alert(`저장되지 않은 기록이 있어요: ${e.message}

내용은 지우지 않고 '저장 실패'에 보관했어요. 화면 위 '저장 실패'를 눌러 확인하세요.`);return}
    for(const o of chunk){const now=await DB.req(DB.st('outbox','readonly').get(o.k));if(now&&now.ts===o.ts)await DB.del('outbox',o.k)}
    for(const d of r.saved)await applyDoc(d)},
  /* 처음 한 쪽은 마지막 동기화 1분 전부터 다시 받음: 동시에 저장된 기록은 늦게 확정돼도 더 앞선 시각을 달고
     들어올 수 있어서, 겹쳐 받지 않으면 다른 기기에 영영 안 보일 수 있음 (같은 내용은 applyDoc에서 건너뜀) */
  async pull(){let last=(await kvGet('lastSync'))||0;let since=last?Math.max(0,last-60000):0,changed=false,more=true;
    while(more){const from=since,r=await api('sync?since='+since);for(const d of r.docs)if(await applyDoc(d))changed=true;since=r.cursor;more=r.more;
      if(await viewChanged(r.view)&&from){last=0;since=0;more=true}
      if(r.perms&&ME&&JSON.stringify(r.perms)!==JSON.stringify(ME.perms)){ME.perms=r.perms;await kvSet('me',ME);changed=true;if(typeof renderNav==='function')renderNav()}} // 권한이 바뀌면 화면에 바로
    await kvSet('lastSync',Math.max(since,last));return changed}
};
/* 서버가 거절한 기록은 버리지 않고 보관(kv 'rejected', 이 기기에만): 사유를 보고 다시 보내거나 버림 */
async function keepRejected(o,msg){const box=(await kvGet('rejected'))||[];const it={k:o.k,store:o.store,id:o.id,data:o.data,msg,at:nowLocal()};
  const i=box.findIndex(x=>x.k===o.k);if(i>=0)box[i]=it;else box.push(it);await kvSet('rejected',box)}
/* 사진·점검처럼 다시 만들기 어려운 기록: 인터넷이 되면 서버 저장까지 기다림 → true. 연결이 안 되면 기기에 두고 나중에 보냄 → false.
   통신이 멈춘 채 응답이 없을 때 버튼이 계속 '저장 중'에 머물지 않게 SAVE_WAIT_MS까지만 기다리고 기기 저장으로 넘어감 (뒤에서 다시 보냄, 같은 id라 중복 없음).
   서버가 거절하면 예외 → 화면을 닫지 말고 사유를 보여 줄 것 (기록은 '저장 실패'에도 보관됨) */
const SAVE_WAIT_MS=10000;
async function saveConfirm(store,obj){await save(store,obj);if(!SERVER||!navigator.onLine)return false;clearTimeout(Sync.t);
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),SAVE_WAIT_MS);
  try{const o=await DB.req(DB.st('outbox','readonly').get(store+'|'+obj.id));if(!o)return true;await Sync.send([o],true,ac.signal);return true}
  catch(e){if(e.status)throw e;return false}finally{clearTimeout(tm);Sync.soon()}}
function saveRejectedAlert(x){alert(`저장되지 않았어요: ${x.message}

입력한 내용은 이 화면에 그대로 있어요. 권한이나 장비 정보 문제일 수 있으니 관리자에게 알려 주세요.`)}
const RJ_NAME={eqchecks:'장비점검',equipment:'장비',workers:'근로자',violations:'삼진아웃',alcohol:'음주측정',records:'기록',vuln:'취약근로자',plans:'문서',schedule:'일정',watch:'감시단 일지'};
async function showRejected(){const box=(await kvGet('rejected'))||[];
  const ph=x=>(JSON.stringify(x.data||{}).match(/data:image\//g)||[]).length;
  openModal('저장 실패',`<p class="small muted">서버가 받아 주지 않은 기록이에요. 사유를 확인하고, 권한·장비 정보가 고쳐지면 <b>다시 보내기</b>를 누르세요. 필요 없으면 버리세요. 이 기기에만 보관돼요.</p>
    ${box.length?box.map((x,i)=>`<div class="card"><b>${h(RJ_NAME[x.store]||x.store)}</b> ${h((x.data&&(x.data.plate||x.data.type||x.data.name||x.data.title))||'')} <span class="small muted">${h(String(x.at||'').replace('T',' '))}${ph(x)?` · 사진 ${ph(x)}장`:''}</span>
      <div class="small" style="color:var(--bad);margin:4px 0 8px">${h(x.msg)}</div><div class="row" style="gap:6px"><button class="btn sm" data-rs="${i}">다시 보내기</button><button class="btn sm line" data-rd="${i}">버리기</button></div></div>`).join(''):'<p>보관된 기록이 없어요.</p>'}`,b=>{
    $$('[data-rs]',b).forEach(x=>x.onclick=async()=>{const it=box[+x.dataset.rs];box.splice(+x.dataset.rs,1);await kvSet('rejected',box);
      if(STORE[it.store]){await DB.put(it.store,it.data);memPut(it.store,it.data)}await DB.put('outbox',{k:it.k,store:it.store,id:it.id,data:it.data,ts:Date.now()});
      closeModal();toast('다시 보내는 중… 또 거절되면 다시 여기에 보관돼요');Sync.soon();badge()});
    $$('[data-rd]',b).forEach(x=>x.onclick=async()=>{if(!confirm('이 기록을 버릴까요? 되돌릴 수 없어요.'))return;box.splice(+x.dataset.rd,1);await kvSet('rejected',box);badge();showRejected()})})}
async function badge(){const el=$('#netBadge');if(!SERVER){el.textContent=navigator.onLine?'온라인':'오프라인 · 기기 저장';return}
  const rj=((await kvGet('rejected'))||[]).length;el.onclick=rj?showRejected:null;el.style.cursor=rj?'pointer':'';el.style.color=rj?'var(--bad)':'var(--sub)';
  if(rj){el.textContent=`저장 실패 ${rj}`;return}
  const n=(await DB.all('outbox')).length;el.textContent=!navigator.onLine||Sync.state==='off'?(n?`오프라인 · 전송 대기 ${n}`:'오프라인'):(n?`전송 대기 ${n}`:'동기화됨')}
/* 운영자 대장 업로드: 바뀐 것만 200건씩 서버로. removeIds = 대장에서 뺄 기록 (근로자만) */
async function pushImport(store,docs,removeIds=[]){
  if(!navigator.onLine)throw new Error('대장 업로드는 인터넷 연결이 필요합니다');
  for(let i=0;i<docs.length;i+=200){
    const r=await api('docs',{import:true,docs:docs.slice(i,i+200).map(o=>({store,id:o.id,data:o}))});
    for(const d of r.saved)await applyDoc(d)}
  for(let i=0;i<removeIds.length;i+=200){const ids=removeIds.slice(i,i+200);
    await api('docs',{import:true,docs:[],remove:{store,ids}});for(const id of ids)await applyDoc({store,id,deleted:true})}
  await Sync.run()}

/* 로그인·최초 운영자 등록·비밀번호 변경 화면 */
function authScreen(kind){return new Promise(res=>{
  const K={setup:{t:'운영자 계정 만들기',sub:'처음 한 번만 합니다. 이 계정으로 현장 사용자를 등록하고 관리합니다.',f:[['loginId','아이디 (영문·숫자, 휴대폰번호 가능)','text','username'],['name','이름','text','name'],['org','소속','text','organization'],['title','직책','text','organization-title'],['password','비밀번호 (6자 이상)','password','new-password'],['password2','비밀번호 확인','password','new-password']],b:'운영자 계정 만들기'},
    login:{t:'로그인',sub:'운영자에게 받은 아이디와 비밀번호를 입력하세요.',f:[['loginId','아이디','text','username'],['password','비밀번호','password','current-password']],b:'로그인'},
    pw:{t:'비밀번호 변경',sub:'처음 로그인했습니다. 본인만 아는 비밀번호로 바꿔주세요.',f:[['current','받은 비밀번호','password','current-password'],['next','새 비밀번호 (6자 이상)','password','new-password'],['next2','새 비밀번호 확인','password','new-password']],b:'변경하고 시작'}}[kind];
  const d=document.createElement('div');d.className='lock';
  d.innerHTML=`<form class="auth-box" autocomplete="on"><div class="row" style="gap:10px;margin-bottom:6px"><img src="icon.svg" alt="" style="width:40px;height:40px;border-radius:10px"><b style="font-size:22px">현장ON</b></div>
    <h2 style="margin:10px 0 2px">${K.t}</h2><p class="small muted" style="margin:0 0 6px">${K.sub}</p>
    ${K.f.map(([n,l,t,ac])=>`<label class="f">${l}</label><input class="inp" name="${n}" type="${t}" autocomplete="${ac}" ${t==='text'?'autocapitalize="off" autocorrect="off" spellcheck="false"':''}>`).join('')}
    <div class="auth-err"></div><button class="btn xl" type="submit" style="margin-top:12px">${K.b}</button>
    ${kind==='login'?'<button class="btn line" type="button" id="toJoin" style="width:100%;margin-top:8px">처음이세요? 가입 신청</button>':''}
    <p class="small muted" style="text-align:center;margin:10px 0 0">습관이 된 노력을 실력이라 한다.</p></form>`;
  document.body.appendChild(d);const fm=$('form',d);
  const tj=$('#toJoin',d);if(tj)tj.onclick=async()=>{d.remove();await joinScreen();res(await authScreen('login'))};
  let savedId='';try{savedId=localStorage.getItem('hjLoginId')||''}catch(e){}
  if(kind==='login'&&savedId){fm.elements.loginId.value=savedId;setTimeout(()=>fm.elements.password.focus(),50)}else setTimeout(()=>fm.elements[0].focus(),50);
  fm.onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(fm));const err=$('.auth-err',d);err.textContent='';
    if(kind==='setup'&&v.password!==v.password2)return err.textContent='비밀번호 확인이 다릅니다';
    if(kind==='pw'&&v.next!==v.next2)return err.textContent='새 비밀번호 확인이 다릅니다';
    const btn=$('button',fm);btn.disabled=true;
    try{const r=kind==='setup'?await api('setup',v):kind==='login'?await api('login',v):await api('me/password',{current:v.current,next:v.next});
      if(r.user){try{localStorage.setItem('hjLoginId',r.user.loginId)}catch(e){}
        const pw=kind==='pw'?v.next:v.password; // 휴대폰·브라우저 비밀번호 저장 (지원하는 기기만)
        if(pw&&window.PasswordCredential)try{await navigator.credentials.store(new PasswordCredential({id:r.user.loginId,password:pw,name:r.user.name}))}catch(e){}}
      d.remove();res(r.user)}
    catch(x){err.textContent=x.status?x.message:'인터넷 연결을 확인하세요'}finally{btn.disabled=false}};
})}
async function authGate(){
  let st;
  try{st=await api('status')}
  catch(e){
    if(e.status&&e.status!==503)return false; // 서버 없음 (파일로 열거나 예전 주소) → 기기 저장 모드
    const cached=await kvGet('me');if(cached&&cached.id){SERVER=true;applyMe(cached);return false} // 오프라인: 마지막 로그인으로 계속
    await new Promise(()=>{V$().innerHTML='<div class="card">처음 로그인은 인터넷 연결이 필요합니다. 연결 후 다시 열어주세요.</div>'});
  }
  SERVER=true;
  let u=st.user;
  /* 임시 출입 QR(#g=토큰)으로 열었으면 이름·연락처만 받고 들어감 */
  const gt=(location.hash.match(/^#g=([A-Za-z0-9]+)/)||[])[1];
  if(gt){history.replaceState(null,'',location.pathname);u=await guestJoin(gt,u)||u}
  if(st.setupNeeded)u=await authScreen('setup');
  else if(!u){const last=await kvGet('me');if(last&&last.role==='guest')await guestEnded();
    if(location.hash==='#join'){history.replaceState(null,'',location.pathname);await joinScreen()} // 초대 QR로 열었으면 가입 신청부터
    u=await authScreen('login')}
  if(location.hash==='#join')history.replaceState(null,'',location.pathname);
  if(u.mustChange)u=await authScreen('pw');
  const prev=await kvGet('me');let reset=false;
  if(!prev||prev.id!==u.id||prev.role!==u.role){for(const s of [...STORE_NAMES,'outbox'])await DB.putMany(s,[],true);await resyncAll();reset=true}
  await kvSet('me',u);applyMe(u);return reset;
}
async function logout(){try{await pushOff()}catch(e){}/* 이 기기 알림도 끊음: 다른 사람이 로그인해도 내 알림이 오지 않게 */try{await api('logout',{})}catch(e){}await kvSet('me',null);location.reload()}
