// 현장ON — 안전현황 그리기 부품 (HTML 글자만 만듦, 상태 없음). 모양 규칙은 css/app.css 의 '.ds' 부분.
// 색 규칙: 키컬러 하나(--k)를 카드색과 섞은 단계(DS_STEP)로만, 경고는 --al 하나, 나머지는 무채색.
'use strict';
const dsN=v=>Number(v||0).toLocaleString('ko-KR');
const dsPct=(v,t)=>t?Math.round(v/t*100):0;
/* 키컬러 단계 (카드색과 섞음 → 투명 겹침 없이 단색) */
const DS_STEP=['var(--k)','var(--k62)','var(--k36)','var(--k18)','var(--trk)'];
/* 누르면 관련 화면으로 가는 글자 (그 화면 권한이 없으면 그냥 글자). 누름 처리는 dashBind 의 [data-go] */
const dsLink=(view,html,cls='')=>VIEW_OK[view]&&VIEW_OK[view]()
  ?`<a href="#" class="ds-ln ${cls}" data-go="${view}">${html}<i aria-hidden="true">›</i></a>`:`<span class="${cls}">${html}</span>`;
const dsLabel=(label,view)=>view?dsLink(view,h(label)):`<span>${h(label)}</span>`;
/* 가로 막대 한 줄: 이름 · 값 · 오른쪽 값 + 막대 (모든 가로 막대 같은 두께·모서리) */
const dsBar=(head,pct,warn)=>`<div class="ds-pg">${head}<div class="ds-trk"><i style="width:${Math.min(100,pct)}%"${warn?' class="al"':''}></i></div></div>`;
const dsProg=(label,v,t,{view,warn}={})=>dsBar(`<div class="ds-pgt">${dsLabel(label,view)}<em>${dsN(v)}명</em><b>${dsPct(v,t)}%</b></div>`,dsPct(v,t),warn);
/* 한 막대에 여러 칸 (대장 일치·관리자…): 위에 칸마다 색 점·이름·명·%, 막대는 칸 색대로 이어 붙임. parts=[{l,v,c}] */
const dsStack=(parts,t)=>`<div class="ds-pg ds-pg-hero">${parts.map(p=>`<div class="ds-pgt"><span><i class="ds-sw" style="background:${p.c}"></i>${h(p.l)}</span><em>${dsN(p.v)}명</em><b>${dsPct(p.v,t)}%</b></div>`).join('')}<div class="ds-trk ds-stk">${parts.map(p=>`<i style="width:${t?p.v/t*100:0}%;background:${p.c}"></i>`).join('')}</div></div>`;
/* 장비 종류 한 줄: 점검 수 / 대상 대수 (미점검 있으면 숫자만 경고색) */
const dsRatio=(label,ok,n,unit,warn)=>dsBar(`<div class="ds-pgt"><span>${h(label)}</span><em></em><b${warn?' class="al"':''}>${ok}<small> / ${n}${unit}</small></b></div>`,dsPct(ok,n));
/* 점검 완료 한 줄: 이름 · 완료 / 전체 · % + 막대, 아래에 미제출 사람 수 (있으면 숫자만 경고색) */
const dsMiss=(l,v)=>`<span>${l} <b${v?' class="al"':''}>${v}명</b></span>`;
const dsDone=(label,ok,n,miss,tr)=>`<div class="ds-dn">${dsBar(`<div class="ds-pgt ds-done"><span>${h(label)}</span><em>${ok}<small> / ${n}대</small></em><b>${dsPct(ok,n)}%</b></div>`,dsPct(ok,n))}${miss?`<button type="button" class="ds-dm" data-miss="${tr}" aria-label="${h(label)} 미제출자 보기">${dsMiss('사진 미제출',miss.photo)}${dsMiss('일일점검 미제출',miss.day)}<i aria-hidden="true">›</i></button>`:''}</div>`;
/* 세로 막대: 칸마다 막대와 이름이 한 열(같은 폭)이라 정렬이 어긋나지 않음. 가장 큰 칸만 키컬러·숫자 */
function dsCols(vals,labels){const mx=Math.max(1,...vals),top=vals.indexOf(Math.max(...vals));
  return `<div class="ds-cols" style="--n:${vals.length}">${vals.map((v,i)=>{const on=v&&i===top;
    return `<div class="ds-col${on?' on':''}"><div class="ds-colb"><span class="ds-colv">${on?dsN(v):''}</span><i style="height:${v?Math.max(2,v/mx*100):0}%"></i></div><span class="ds-coll">${h(labels[i])}</span></div>`}).join('')}</div>`}
/* 도넛: 조각 사이 틈 없이, 가운데 숫자·단위. parts=[{l 이름, v 값, c 색}] */
function dsDonut(parts,mid,unit){const tot=parts.reduce((a,p)=>a+p.v,0);let off=0;
  const ring=(c,extra='')=>`<circle r="18" cx="21" cy="21" fill="none" stroke="${c}" stroke-width="5.5"${extra}/>`;
  const segs=tot?parts.filter(p=>p.v).map(p=>{const len=p.v/tot*100,s=ring(p.c,` pathLength="100" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-off}"`);off+=len;return s}).join(''):'';
  return `<div class="ds-do"><svg viewBox="0 0 42 42" aria-hidden="true">${ring('var(--trk)')}<g transform="rotate(-90 21 21)">${segs}</g></svg><div class="ds-dom"><b>${mid}</b><span>${unit}</span></div></div>`}
const dsLegend=parts=>{const tot=parts.reduce((a,p)=>a+p.v,0);
  return `<div class="ds-lg">${parts.map(p=>`<div class="ds-lr"><i style="background:${p.c}"></i><span>${h(p.l)}</span><em>${dsPct(p.v,tot)}%</em><b>${dsN(p.v)}</b></div>`).join('')}</div>`};
const dsDonutCard=(parts,mid)=>`<div class="ds-dl">${dsDonut(parts,mid,'명')}${dsLegend(parts)}</div>`;
/* 이름 ─ 값 한 줄 (구분선) */
const dsRow=(label,val,{view,cls}={})=>`<div class="ds-row">${dsLabel(label,view)}<b${cls?` class="${cls}"`:''}>${val}</b></div>`;
/* 폰 홈 요약 칸 */
const dsKpi=(l,v,cls,sub)=>`<div class="ds-k"><span>${l}</span><b${cls?` class="${cls}"`:''}>${v}</b>${sub?`<small>${sub}</small>`:''}</div>`;
const dsCard=(cls,title,body,right)=>`<section class="ds-c ${cls}"><h3>${title}${right?`<span>${right}</span>`:''}</h3>${body}</section>`;
