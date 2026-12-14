// 현장ON — 위험성평가 계산·설문 기본값 (화면·저장소를 모르는 순수 함수, tests/risk-calc.test.mjs 로 시험)
// 위험성 = 가능성(1~3) × 중대성(1~3) → 하 1~3 · 중 4~6 · 상 7~9
// 설문 질문·번역: 기본값은 여기, 운영자가 설정 → 현장 기준 → 위험성평가에서 고친 것(S.risk)이 우선.
// 번역은 한국어 문장을 열쇠로 찾음: tr[언어][한국어] → 한국어를 고치면 그 문장은 번역이 비어 한국어로 나옴(설정에서 표시).
// 쓰는 공용 함수: norm (core/util.js)
'use strict';
const RISK=(()=>{
  const score=(p,s)=>{p=+p||0;s=+s||0;if(p<1||p>3||s<1||s>3)return null;const n=p*s;return {n,g:n>=7?'상':n>=4?'중':'하'}};
  const P_LABEL=['','낮음','보통','높음'],S_LABEL=['','경상','중상','사망·중대'];
  const LANGS=[['ko','한국어'],['en','English'],['zh','中文'],['vi','Tiếng Việt'],['kk','Қазақша'],['my','မြန်မာ']];
  const KINDS='추락\n낙하·비래\n협착·끼임\n전도·넘어짐\n감전\n충돌\n붕괴·도괴\n화재·폭발\n질식\n온열·한랭';
  const YN=['예','보통','아니오'];
  const Q=[
    {id:'q1',no:'1',t:'위험성평가가 무엇인지 알고 있다',type:'one',opts:YN,req:true},
    {id:'q2',no:'2',t:'내 작업의 위험성평가가 적절하다고 생각한다',type:'one',opts:YN,req:true},
    {id:'q21',no:'2-1',t:'어떤 점이 부족한가요?',type:'multi',opts:['빠진 위험이 있다','대책이 실제로 안 지켜진다','결과를 들은 적 없다','장비·보호구가 부족하다','기타'],req:true,if:{id:'q2',v:[2]}},
    {id:'q21t',no:'',t:'무엇이 부족한지 적어 주세요',type:'text',opts:[],req:false,if:{id:'q2',v:[2]}},
    {id:'q3',no:'3',t:'가장 위험하다고 느끼는 것',type:'multi',opts:['높은 곳 작업','자재 떨어짐','장비 옆 작업','감전','미끄러짐·넘어짐','더위·추위','기타'],req:false},
    {id:'q4p',no:'4',t:'어디서? (동·층·장소)',type:'text',opts:[],req:false},
    {id:'q4',no:'',t:'추가로 평가했으면 하는 위험 · 의견',type:'text',opts:[],req:false}
  ];
  /* 근로자 화면에 늘 나오는 문장 (질문 말고) */
  const UI=['우리 현장 위험성평가 설문','이름과 서명은 위험성평가 참여 기록으로만 씁니다.','업체','공종','이름','고르기','직접 입력','외국인은 외국인등록증 이름 그대로','서명','여기에 손가락으로 서명','지우기','이름·서명을 위험성평가 참여 기록으로 쓰는 데 동의합니다','제출','보내는 중…','고맙습니다. 제출했습니다.','마감된 설문입니다','없는 설문입니다','이 폰으로 이미 냈습니다','답하지 않은 질문이 있습니다','업체·공종·이름을 입력하세요','서명을 해 주세요','동의에 체크해 주세요','인터넷 연결을 확인하고 다시 눌러 주세요','(여러 개)','(선택)'];
  /* 기본 번역 [한국어, English, 中文, Tiếng Việt, Қазақша, မြန်မာ] — 현장의 그 나라 근로자에게 한 번 확인받을 것 */
  const T=[
    ['예','Yes','是','Có','Иә','ဟုတ်ကဲ့'],
    ['보통','Somewhat','一般','Bình thường','Орташа','သာမန်'],
    ['아니오','No','否','Không','Жоқ','မဟုတ်ပါ'],
    ['위험성평가가 무엇인지 알고 있다','I know what a risk assessment is','我知道什么是风险评估','Tôi biết đánh giá rủi ro là gì','Мен тәуекелді бағалау не екенін білемін','အန္တရာယ်ဆန်းစစ်ခြင်း ဆိုတာ ဘာလဲဆိုတာ ကျွန်ုပ်သိပါတယ်'],
    ['내 작업의 위험성평가가 적절하다고 생각한다','I think the risk assessment for my work is adequate','我认为我的作业的风险评估是恰当的','Tôi nghĩ việc đánh giá rủi ro cho công việc của tôi là phù hợp','Менің жұмысымның тәуекелін бағалау дұрыс деп ойлаймын','ကျွန်ုပ်၏ အလုပ်အတွက် အန္တရာယ်ဆန်းစစ်ခြင်းသည် သင့်လျော်သည်ဟု ထင်ပါသည်'],
    ['어떤 점이 부족한가요?','What is lacking?','哪些方面不足？','Điều gì còn thiếu sót?','Не жетіспейді?','ဘာတွေ လိုအပ်နေပါသလဲ'],
    ['빠진 위험이 있다','Some hazards are missing','有遗漏的危险','Có mối nguy bị bỏ sót','Кейбір қауіптер ескерілмеген','ထည့်မစဉ်းစားရသေးသော အန္တရာယ်ရှိသည်'],
    ['대책이 실제로 안 지켜진다','Safety measures are not actually followed','安全措施实际上没有落实','Biện pháp an toàn không được thực hiện thực tế','Қауіпсіздік шаралары іс жүзінде орындалмайды','ကာကွယ်ရေးနည်းလမ်းများကို လက်တွေ့ မလိုက်နာကြပါ'],
    ['결과를 들은 적 없다','I have never been told the results','从未听说过评估结果','Tôi chưa từng được nghe kết quả','Нәтижесі туралы ешқашан естіген жоқпын','ရလဒ်ကို တစ်ခါမှ မကြားဖူးပါ'],
    ['장비·보호구가 부족하다','Not enough equipment or protective gear','设备或防护用品不足','Thiếu thiết bị hoặc đồ bảo hộ','Жабдық немесе қорғаныс құралдары жетіспейді','ကိရိယာ သို့မဟုတ် အကာအကွယ်ပစ္စည်း မလုံလောက်ပါ'],
    ['기타','Other','其他','Khác','Басқа','အခြား'],
    ['무엇이 부족한지 적어 주세요','Please write what is lacking','请写下不足之处','Vui lòng ghi điều còn thiếu','Не жетіспейтінін жазыңыз','ဘာလိုအပ်နေသလဲ ရေးပေးပါ'],
    ['가장 위험하다고 느끼는 것','What feels most dangerous to you','您觉得最危险的是什么','Điều bạn cảm thấy nguy hiểm nhất','Сізге ең қауіпті болып көрінетін нәрсе','အန္တရာယ်အများဆုံးဟု ခံစားရသည့်အရာ'],
    ['높은 곳 작업','Working at height','高处作业','Làm việc trên cao','Биіктікте жұмыс','အမြင့်တွင် အလုပ်လုပ်ခြင်း'],
    ['자재 떨어짐','Falling materials','物料坠落','Vật liệu rơi','Материалдардың құлауы','ပစ္စည်းများ ပြုတ်ကျခြင်း'],
    ['장비 옆 작업','Working near machinery','在机械设备旁作业','Làm việc gần máy móc','Техника жанында жұмыс','စက်ယန္တရားအနီးတွင် အလုပ်လုပ်ခြင်း'],
    ['감전','Electric shock','触电','Điện giật','Электр тогының соғуы','လျှပ်စစ်ဓာတ်လိုက်ခြင်း'],
    ['미끄러짐·넘어짐','Slips and trips','滑倒、绊倒','Trượt ngã, vấp ngã','Тайып немесе сүрініп құлау','ချော်လဲခြင်း၊ ခလုတ်တိုက်လဲခြင်း'],
    ['더위·추위','Heat and cold','高温、严寒','Nóng và lạnh','Ыстық пен суық','အပူနှင့် အအေး'],
    ['어디서? (동·층·장소)','Where? (building, floor, place)','在哪里？（栋、层、地点）','Ở đâu? (tòa, tầng, vị trí)','Қай жерде? (ғимарат, қабат, орын)','ဘယ်နေရာမှာလဲ (အဆောက်အအုံ၊ အထပ်၊ နေရာ)'],
    ['추가로 평가했으면 하는 위험 · 의견','Other hazards that should be assessed / comments','希望补充评估的危险或意见','Mối nguy cần đánh giá thêm / ý kiến','Қосымша бағалауды қажет ететін қауіптер / пікірлер','ထပ်မံ ဆန်းစစ်စေလိုသော အန္တရာယ်များ / အကြံပြုချက်'],
    ['우리 현장 위험성평가 설문','Site risk assessment survey','现场风险评估问卷','Khảo sát đánh giá rủi ro tại công trường','Құрылыс алаңындағы тәуекелді бағалау сауалнамасы','လုပ်ငန်းခွင် အန္တရာယ်ဆန်းစစ်ခြင်း စစ်တမ်း'],
    ['이름과 서명은 위험성평가 참여 기록으로만 씁니다.','Your name and signature are used only as a record of your participation in the risk assessment.','姓名和签名仅用作参与风险评估的记录。','Họ tên và chữ ký chỉ được dùng làm hồ sơ tham gia đánh giá rủi ro.','Аты-жөніңіз бен қолыңыз тек тәуекелді бағалауға қатысқаныңыздың жазбасы ретінде пайдаланылады.','အမည်နှင့် လက်မှတ်ကို အန္တရာယ်ဆန်းစစ်ခြင်းတွင် ပါဝင်ကြောင်း မှတ်တမ်းအတွက်သာ အသုံးပြုပါသည်။'],
    ['업체','Company','公司','Công ty','Компания','ကုမ္ပဏီ'],
    ['공종','Trade','工种','Loại công việc','Жұмыс түрі','အလုပ်အမျိုးအစား'],
    ['이름','Name','姓名','Họ tên','Аты-жөні','အမည်'],
    ['고르기','Select','请选择','Chọn','Таңдаңыз','ရွေးပါ'],
    ['직접 입력','Type it in','直接输入','Tự nhập','Өзіңіз жазыңыз','ကိုယ်တိုင်ရိုက်ထည့်ပါ'],
    ['외국인은 외국인등록증 이름 그대로','Foreign workers: as on your alien registration card','外国人请按外国人登录证上的姓名填写','Người nước ngoài: ghi đúng tên trên thẻ người nước ngoài','Шетелдіктер: шетелдік тіркеу картасындағыдай жазыңыз','နိုင်ငံခြားသားများ- နိုင်ငံခြားသား မှတ်ပုံတင်ကတ်ပါ အမည်အတိုင်း'],
    ['서명','Signature','签名','Chữ ký','Қолы','လက်မှတ်'],
    ['여기에 손가락으로 서명','Sign here with your finger','请用手指在此签名','Ký tại đây bằng ngón tay','Осында саусақпен қол қойыңыз','ဤနေရာတွင် လက်ချောင်းဖြင့် လက်မှတ်ထိုးပါ'],
    ['지우기','Clear','清除','Xóa','Өшіру','ဖျက်ရန်'],
    ['이름·서명을 위험성평가 참여 기록으로 쓰는 데 동의합니다','I agree that my name and signature may be used as a record of participation in the risk assessment','我同意将姓名和签名用作参与风险评估的记录','Tôi đồng ý cho dùng họ tên và chữ ký làm hồ sơ tham gia đánh giá rủi ro','Аты-жөнім мен қолымның тәуекелді бағалауға қатысу жазбасы ретінде пайдаланылуына келісемін','အမည်နှင့် လက်မှတ်ကို အန္တရာယ်ဆန်းစစ်ခြင်း ပါဝင်မှု မှတ်တမ်းအဖြစ် အသုံးပြုရန် သဘောတူပါသည်'],
    ['제출','Submit','提交','Gửi','Жіберу','တင်သွင်းရန်'],
    ['보내는 중…','Sending…','正在提交…','Đang gửi…','Жіберілуде…','ပို့နေသည်…'],
    ['고맙습니다. 제출했습니다.','Thank you. Your answers have been submitted.','谢谢，已提交。','Cảm ơn bạn. Đã gửi xong.','Рахмет. Жауаптарыңыз жіберілді.','ကျေးဇူးတင်ပါသည်။ တင်သွင်းပြီးပါပြီ။'],
    ['마감된 설문입니다','This survey is closed','问卷已截止','Khảo sát đã kết thúc','Сауалнама жабылды','ဤစစ်တမ်း ပိတ်ပြီးပါပြီ'],
    ['없는 설문입니다','Survey not found','找不到问卷','Không tìm thấy khảo sát','Сауалнама табылмады','စစ်တမ်းကို ရှာမတွေ့ပါ'],
    ['이 폰으로 이미 냈습니다','You have already submitted from this phone','此手机已提交过','Điện thoại này đã gửi rồi','Бұл телефоннан жауап жіберілген','ဤဖုန်းဖြင့် တင်သွင်းပြီးပါပြီ'],
    ['답하지 않은 질문이 있습니다','Some questions are not answered','有未回答的问题','Còn câu hỏi chưa trả lời','Жауап берілмеген сұрақтар бар','မဖြေရသေးသော မေးခွန်းရှိပါသည်'],
    ['업체·공종·이름을 입력하세요','Enter your company, trade and name','请填写公司、工种和姓名','Vui lòng nhập công ty, loại công việc và họ tên','Компанияны, жұмыс түрін және аты-жөніңізді енгізіңіз','ကုမ္ပဏီ၊ အလုပ်အမျိုးအစားနှင့် အမည်ကို ထည့်ပါ'],
    ['서명을 해 주세요','Please sign','请签名','Vui lòng ký tên','Қол қойыңыз','လက်မှတ်ထိုးပေးပါ'],
    ['동의에 체크해 주세요','Please tick the consent box','请勾选同意','Vui lòng đánh dấu đồng ý','Келісім белгісін қойыңыз','သဘောတူကြောင်း အမှတ်ခြစ်ပေးပါ'],
    ['인터넷 연결을 확인하고 다시 눌러 주세요','Check your internet connection and try again','请检查网络连接后重试','Kiểm tra kết nối mạng rồi thử lại','Интернет байланысын тексеріп, қайта басыңыз','အင်တာနက်ချိတ်ဆက်မှုကို စစ်ပြီး ထပ်နှိပ်ပါ'],
    ['(여러 개)','(choose any)','（可多选）','(chọn nhiều)','(бірнешеуін таңдауға болады)','(အများကြီး ရွေးနိုင်)'],
    ['(선택)','(optional)','（选填）','(không bắt buộc)','(міндетті емес)','(မဖြစ်မနေ မဟုတ်)']
  ];
  const TR={};LANGS.slice(1).forEach(([l],i)=>{TR[l]={};T.forEach(r=>{TR[l][r[0]]=r[i+1]})});
  /** 설정(S.risk) + 기본값 */
  const PLACES=Array.from({length:11},(_,i)=>(5301+i)+'동').join('\n'); /* 작업장 동 목록 기본값 (설정에서 바꿈) */
  const cfg=r=>{r=r||{};return {kinds:typeof r.kinds==='string'&&r.kinds.trim()?r.kinds:KINDS,places:typeof r.places==='string'&&r.places.trim()?r.places:PLACES,langs:Array.isArray(r.langs)&&r.langs.length?r.langs:LANGS.map(x=>x[0]),q:Array.isArray(r.q)&&r.q.length?r.q:Q,tr:r.tr||{}}};
  const tr=(c,l,ko)=>l==='ko'||!ko?ko:((c.tr[l]||{})[ko]||(TR[l]||{})[ko]||'');
  /** 번역할 한국어 문장 전부 (질문·보기·화면 문장) */
  const strings=c=>[...new Set([...UI,...c.q.flatMap(q=>[q.t,...(q.opts||[])])].filter(Boolean))];
  /** 설문을 열 때 문서에 담는 모양 (나중에 설정을 바꿔도 이 설문은 그대로) */
  const snapshot=c=>{const out={q:c.q.map(q=>({id:q.id,no:q.no||'',t:q.t,type:q.type,opts:(q.opts||[]).slice(),req:!!q.req,...(q.if?{if:{id:q.if.id,v:q.if.v.slice()}}:{})})),tr:{}};
    for(const l of c.langs)if(l!=='ko'){out.tr[l]={};for(const s of strings(c)){const x=tr(c,l,s);if(x)out.tr[l][s]=x}}return out};
  const visible=(q,ans)=>{if(!q.if)return true;const a=ans[q.if.id],v=q.if.v||[];return Array.isArray(a)?a.some(x=>v.includes(x)):v.includes(a)};
  /** 결과 모으기: 질문마다 보기별 수 / 글 목록 */
  const tally=(qs,resps)=>qs.map(q=>{const r={q,n:0,cnt:(q.opts||[]).map(()=>0),texts:[]};
    for(const x of resps){const a=(x.ans||{})[q.id];if(a===undefined)continue;r.n++;
      if(q.type==='one'&&r.cnt[a]!==undefined)r.cnt[a]++;else if(q.type==='multi'&&Array.isArray(a))a.forEach(i=>{if(r.cnt[i]!==undefined)r.cnt[i]++});
      else if(q.type==='text')r.texts.push({resp:x,text:a,ko:(x.tr||{})[q.id]||''})}
    return r});
  /** 응답자를 근로자 대장과 맞춤: 'ok' 이름+업체 같음 / 'co' 이름만 같음(업체 다름) / 'none' 대장에 없음 */
  const nk=s=>norm(String(s||'')).replace(/[\s.·()\-]/g,'').toUpperCase();
  const matchWorker=(resp,workers)=>{const n=nk(resp.name);if(!n)return {st:'none'};const same=workers.filter(w=>nk(w.name)===n);
    if(!same.length)return {st:'none'};const c=nk(resp.company);const w=same.find(w=>nk(w.company)===c);return w?{st:'ok',w}:{st:'co',w:same[0]}};
  /** 업체별 대장 인원·응답 수·안 낸 사람 */
  const byCompany=(resps,workers)=>{const m=new Map();const get=co=>{const k=nk(co)||'-';if(!m.has(k))m.set(k,{co:co||'-',total:0,resp:0,miss:[]});return m.get(k)};
    const done=new Set(resps.map(r=>nk(r.name)+'|'+nk(r.company)));
    for(const w of workers){const g=get(w.company);g.total++;if(!done.has(nk(w.name)+'|'+nk(w.company)))g.miss.push(w)}
    for(const r of resps)get(r.company).resp++;
    return [...m.values()].sort((a,b)=>b.total-a.total||b.resp-a.resp)};
  /** 업체 → 공종 목록 (설문 고르기 칸) */
  const companies=workers=>{const m={};for(const w of workers){const c=String(w.company||'').trim();if(!c)continue;(m[c]=m[c]||new Set());const j=String(w.job||'').trim();if(j)m[c].add(j)}
    const o={};Object.keys(m).sort((a,b)=>a.localeCompare(b,'ko')).forEach(c=>{o[c]=[...m[c]].sort((a,b)=>a.localeCompare(b,'ko'))});return o};
  /** 순회 평가 한 건의 상태: 가장 높은 위험성, 조치 안 된 위험요인 수 */
  const evalState=ev=>{const hz=ev.hz||[];let top=null;for(const x of hz){const s=score(x.p,x.s);if(s&&(!top||s.n>top.n))top=s}return {top,open:hz.filter(x=>!x.done).length,n:hz.length}};
  return {score,P_LABEL,S_LABEL,LANGS,KINDS,Q,UI,TR,cfg,tr,strings,snapshot,visible,tally,matchWorker,byCompany,companies,evalState,nk};
})();
