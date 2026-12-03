// 현장ON — 설정 → 데이터·백업 (운영자): J-ONE 자동 전송 키.
// 사무실 PC(tools/jone-pc/설치.cmd)가 이 키로 /api/jone/push 에 출입 기록을 보냄. 키는 만들 때 한 번만 보여 줌(서버는 해시만 저장).
'use strict';
function joneKeyCard(){
  V$().insertAdjacentHTML('beforeend',`<section class="st" data-st="data"><div class="card" id="joneCard"><b>J-ONE 자동 전송 (사무실 PC)</b>
   <div class="small muted" style="margin:4px 0 8px">사무실 모니터 PC가 06:00~18:30 30분마다(+08:20) J-ONE 출입시간을 읽어 안전현황으로 보냅니다. 키는 그 PC 설치 때 한 번 붙여 넣습니다.</div>
   <div id="joneSt" class="small">확인 중…</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" id="joneNew">전송 키 새로 만들기</button><button type="button" class="btn sm ghost" id="joneOff">끄기</button></div></div></section>`);
  const tm=ms=>ms?new Date(ms).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'없음';
  const show=async()=>{try{const r=await api('jone/key');
      $('#joneSt').innerHTML=r.on?`켜짐 · 키 발급 ${tm(r.at)} · 마지막 전송 ${tm(r.last)}${r.err&&!r.ok?`<br><span style="color:var(--red)">마지막 오류: ${h(r.err)}</span>`:''}`:'꺼짐 — 키를 만들어 사무실 PC에 설치하세요';
      $('#joneOff').hidden=!r.on}catch(e){$('#joneSt').textContent=e.message}};
  const copy=()=>{const i=$('#joneKey');i.select();try{navigator.clipboard.writeText(i.value).then(()=>toast('복사했습니다'),()=>document.execCommand('copy'))}catch(e){document.execCommand('copy')}};
  $('#joneNew').onclick=async()=>{if(!confirm('새 키를 만들면 지금 쓰는 키는 바로 멈춥니다. 만들까요?'))return;
    try{const r=await api('jone/key',{});
      openModal('J-ONE 전송 키',`<p class="small">사무실 PC에서 <b>설치.cmd</b>를 실행하고 물어보면 아래 키를 붙여 넣으세요. <b>이 창을 닫으면 다시 볼 수 없습니다.</b></p>
       <input class="inp" id="joneKey" readonly value="${h(r.key)}" style="font-family:monospace;font-size:13px"><button type="button" class="btn" id="joneCopy" style="margin-top:10px;width:100%">복사</button>`);
      $('#joneCopy').onclick=copy;show()}catch(e){toast(e.message)}};
  $('#joneOff').onclick=async()=>{if(!confirm('끄면 사무실 PC가 보내도 받지 않습니다. 끌까요?'))return;
    try{await api('jone/key',{off:true});toast('껐습니다');show()}catch(e){toast(e.message)}};
  show()}
{const f=R.settings;R.settings=(...a)=>{f(...a);if(SERVER&&isAdmin())joneKeyCard()}}
