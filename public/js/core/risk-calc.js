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
  /* 순회 평가 위험요인 분류 4가지: id는 고정(기록에 저장), 이름·살펴볼 것은 설정(S.risk.cls)에서 고침 */
  const CLS=[{id:'env',t:'환경적 요인',s:'환경적',look:'개구부·단부, 바닥 상태, 정리정돈\n조명, 날씨(더위·추위·비바람), 소음·분진'},
    {id:'eq',t:'장비 또는 공도구',s:'장비·공도구',look:'건설장비 작업반경, 유도자·신호수\n전동공구·안전장치, 전선·분전반, 사다리·작업발판'},
    {id:'ppe',t:'개인보호구',s:'보호구',look:'지급·착용 상태, 작업에 맞는 보호구인지\n안전대 걸이 위치, 낡거나 맞지 않는 보호구'},
    {id:'way',t:'작업방법 및 순서',s:'작업방법',look:'작업 순서·절차, 작업허가, 혼자 하는 위험 작업\n동시 작업(상하·인접), 서두르는 작업'}];
  const YN=['예','보통','아니오'],NA='해당 없음';
  const Q=[
    {id:'q1',no:'1',t:'위험성평가가 무엇인지 알고 있다',type:'one',opts:YN,req:true},
    {id:'q2',no:'2',t:'내 작업의 위험성평가가 적절하다고 생각한다',type:'one',opts:YN,req:true},
    {id:'q21',no:'2-1',t:'어떤 점이 부족한가요?',type:'multi',opts:['빠진 위험이 있다','대책이 실제로 안 지켜진다','결과를 들은 적 없다','장비·보호구가 부족하다','기타'],req:true,if:{id:'q2',v:[2]}},
    {id:'q21t',no:'',t:'무엇이 부족한지 적어 주세요',type:'text',opts:[],req:false,if:{id:'q2',v:[2]}},
    {id:'c1',no:'3',t:'작업 환경에서 해당하는 것',type:'multi',opts:['개구부·끝부분에 난간이 없다','바닥이 미끄럽거나 자재가 널려 있다','어둡다','덥거나 춥다, 비바람','소음·먼지가 심하다',NA],req:true},
    {id:'c2',no:'4',t:'장비 또는 공도구에서 해당하는 것',type:'multi',opts:['장비 옆에서 일한다 (신호수 없음)','공구가 고장 났거나 안전장치가 없다','전선·분전반이 위험하다','사다리·작업발판이 불안하다',NA],req:true},
    {id:'c3',no:'5',t:'개인보호구에서 해당하는 것',type:'multi',opts:['지급받지 못했다','낡았거나 몸에 안 맞는다','불편해서 쓰기 어렵다','안전대를 걸 곳이 없다',NA],req:true},
    {id:'c4',no:'6',t:'작업방법 및 순서에서 해당하는 것',type:'multi',opts:['작업 순서·방법을 설명 듣지 못했다','서둘러야 해서 위험하다','위험한 작업을 혼자 한다','위·아래에서 동시에 작업한다',NA],req:true},
    {id:'q5',no:'7',t:'기타 의견 사항 (고위험, 추가 반영 필요 사항 등)',type:'text',opts:[],req:false},
    {id:'q4p',no:'',t:'어디서? (동·층·장소)',type:'text',opts:[],req:false}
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
    ['작업 환경에서 해당하는 것','Work environment: what applies to you','作业环境：符合的情况','Môi trường làm việc: điều đúng với bạn','Жұмыс ортасы: сізге қатыстылары','လုပ်ငန်းခွင်ပတ်ဝန်းကျင် - သင်နှင့်သက်ဆိုင်သည်များ'],
    ['개구부·끝부분에 난간이 없다','No guardrails at openings or edges','开口处或边缘没有护栏','Không có lan can ở lỗ mở hoặc mép sàn','Ойықтар мен шеттерде қоршау жоқ','အပေါက်နှင့် အစွန်းများတွင် လက်ရန်းမရှိ'],
    ['바닥이 미끄럽거나 자재가 널려 있다','The floor is slippery or cluttered with materials','地面湿滑或材料散乱','Sàn trơn hoặc vật liệu bừa bộn','Еден тайғақ немесе материалдар шашылған','ကြမ်းပြင်ချော်နေသည် သို့မဟုတ် ပစ္စည်းများ ပြန့်ကျဲနေသည်'],
    ['어둡다','It is too dark','光线太暗','Quá tối','Тым қараңғы','မှောင်လွန်းသည်'],
    ['덥거나 춥다, 비바람','Heat, cold, rain or wind','炎热、寒冷、风雨','Nóng, lạnh, mưa gió','Ыстық, суық, жаңбыр не жел','အပူ၊ အအေး၊ မိုးလေ'],
    ['소음·먼지가 심하다','A lot of noise or dust','噪音或粉尘严重','Nhiều tiếng ồn hoặc bụi','Шу немесе шаң көп','ဆူညံသံ သို့မဟုတ် ဖုန်မှုန့် များသည်'],
    ['해당 없음','None of these','都没有','Không có','Ешқайсысы жоқ','မရှိပါ'],
    ['장비 또는 공도구에서 해당하는 것','Machinery or tools: what applies to you','设备或工具：符合的情况','Máy móc hoặc dụng cụ: điều đúng với bạn','Техника немесе құралдар: сізге қатыстылары','စက်ယန္တရား သို့မဟုတ် ကိရိယာ - သင်နှင့်သက်ဆိုင်သည်များ'],
    ['장비 옆에서 일한다 (신호수 없음)','I work near machinery (no signal person)','在机械旁作业（没有信号员）','Làm việc gần máy móc (không có người ra hiệu)','Техника жанында жұмыс істеймін (белгі беруші жоқ)','စက်ယန္တရားအနီးတွင် အလုပ်လုပ်သည် (အချက်ပြသူ မရှိ)'],
    ['공구가 고장 났거나 안전장치가 없다','Tools are broken or have no safety guard','工具损坏或没有安全装置','Dụng cụ hỏng hoặc không có thiết bị an toàn','Құралдар бұзылған немесе қорғаныс құрылғысы жоқ','ကိရိယာ ပျက်နေသည် သို့မဟုတ် ဘေးကင်းရေးကိရိယာ မရှိ'],
    ['전선·분전반이 위험하다','Cables or electrical panels are unsafe','电线或配电箱有危险','Dây điện hoặc tủ điện không an toàn','Сымдар немесе электр қалқандары қауіпті','ဝါယာကြိုး သို့မဟုတ် လျှပ်စစ်ဘုတ် အန္တရာယ်ရှိသည်'],
    ['사다리·작업발판이 불안하다','Ladders or work platforms are unstable','梯子或作业平台不稳','Thang hoặc sàn thao tác không chắc chắn','Баспалдақ немесе жұмыс алаңы орнықсыз','လှေကား သို့မဟုတ် အလုပ်စင် မခိုင်ခံ့'],
    ['개인보호구에서 해당하는 것','Personal protective equipment: what applies to you','个人防护用品：符合的情况','Đồ bảo hộ cá nhân: điều đúng với bạn','Жеке қорғаныс құралдары: сізге қатыстылары','တစ်ကိုယ်ရေ ကာကွယ်ရေးပစ္စည်း - သင်နှင့်သက်ဆိုင်သည်များ'],
    ['지급받지 못했다','I was not given any','没有发放','Tôi không được cấp','Маған берілмеді','မရရှိခဲ့ပါ'],
    ['낡았거나 몸에 안 맞는다','It is worn out or does not fit','已破旧或不合身','Đã cũ hoặc không vừa','Тозған немесе өлшемі сай емес','ဟောင်းနွမ်းနေသည် သို့မဟုတ် ကိုယ်နှင့်မတော်'],
    ['불편해서 쓰기 어렵다','It is uncomfortable, so it is hard to wear','不舒服，难以佩戴','Khó chịu nên khó sử dụng','Ыңғайсыз болғандықтан тағу қиын','အဆင်မပြေသဖြင့် ဝတ်ရခက်သည်'],
    ['안전대를 걸 곳이 없다','There is nowhere to hook my safety harness','没有挂安全带的地方','Không có chỗ móc dây an toàn','Қауіпсіздік белдігін ілетін жер жоқ','ဘေးကင်းခါးပတ် ချိတ်စရာနေရာ မရှိ'],
    ['작업방법 및 순서에서 해당하는 것','Work methods and order: what applies to you','作业方法和顺序：符合的情况','Phương pháp và trình tự làm việc: điều đúng với bạn','Жұмыс әдісі мен реті: сізге қатыстылары','လုပ်ငန်းနည်းလမ်းနှင့် အစီအစဉ် - သင်နှင့်သက်ဆိုင်သည်များ'],
    ['작업 순서·방법을 설명 듣지 못했다','No one explained the work order or method','没有听到作业顺序和方法的说明','Không được giải thích trình tự, phương pháp làm việc','Жұмыс реті мен әдісі түсіндірілмеді','လုပ်ငန်းအစီအစဉ်နှင့် နည်းလမ်းကို ရှင်းပြခြင်း မခံရပါ'],
    ['서둘러야 해서 위험하다','We have to rush, so it is dangerous','因为赶工而危险','Phải làm vội nên nguy hiểm','Асығу керек болғандықтан қауіпті','အလျင်စလို လုပ်ရသဖြင့် အန္တရာယ်ရှိသည်'],
    ['위험한 작업을 혼자 한다','I do dangerous work alone','独自进行危险作业','Làm công việc nguy hiểm một mình','Қауіпті жұмысты жалғыз істеймін','အန္တရာယ်ရှိသော အလုပ်ကို တစ်ယောက်တည်း လုပ်သည်'],
    ['위·아래에서 동시에 작업한다','People work above and below at the same time','上下同时作业','Làm việc ở trên và ở dưới cùng lúc','Жоғарыда және төменде бір мезгілде жұмыс істейді','အပေါ်နှင့်အောက်တွင် တစ်ပြိုင်နက် အလုပ်လုပ်သည်'],
    ['기타 의견 사항 (고위험, 추가 반영 필요 사항 등)','Other comments (high risks, things that should be added, etc.)','其他意见（高风险、需要补充的事项等）','Ý kiến khác (rủi ro cao, nội dung cần bổ sung, v.v.)','Басқа пікірлер (жоғары қауіп, қосу қажет жайттар т.б.)','အခြားထင်မြင်ချက် (အန္တရာယ်မြင့်၊ ထပ်ထည့်သင့်သည်များ စသည်)'],
    ['(여러 개)','(choose any)','（可多选）','(chọn nhiều)','(бірнешеуін таңдауға болады)','(အများကြီး ရွေးနိုင်)'],
    ['(선택)','(optional)','（选填）','(không bắt buộc)','(міндетті емес)','(မဖြစ်မနေ မဟုတ်)']
  ];
  const TR={};LANGS.slice(1).forEach(([l],i)=>{TR[l]={};T.forEach(r=>{TR[l][r[0]]=r[i+1]})});
  /** 설정(S.risk) + 기본값 */
  const PLACES=Array.from({length:11},(_,i)=>(5301+i)+'동').join('\n'); /* 작업장 동 목록 기본값 (설정에서 바꿈) */
  /* 설정에 저장된 옛 기본 질문(3번 「가장 위험하다고 느끼는 것」)이 그대로면 새 질문(분류 4가지 + 기타 의견)으로 바꿈.
     운영자가 3번을 고쳐 두었으면 손대지 않음. 옛 기본 「추가로 평가했으면 하는 위험 · 의견」은 기타 의견과 겹쳐서 뺌 */
  const OLD_Q3='가장 위험하다고 느끼는 것',OLD_Q4='추가로 평가했으면 하는 위험 · 의견';
  const upQ=q=>{const i=q.findIndex(x=>x.id==='q3'&&x.t===OLD_Q3);if(i<0)return q;
    const w0=q.find(x=>x.id==='q4p'),where=w0?{...w0,no:w0.no==='4'?'':w0.no}:Q.find(x=>x.id==='q4p');
    const rest=q.filter(x=>!(x.id==='q3'&&x.t===OLD_Q3)&&!(x.id==='q4'&&x.t===OLD_Q4)&&x.id!=='q4p'&&!Q.some(d=>d.id===x.id&&/^(c[1-4]|q5)$/.test(x.id)));
    const add=Q.filter(x=>/^(c[1-4]|q5)$/.test(x.id)).map(x=>({...x,opts:x.opts.slice()}));
    const at=Math.min(i,rest.length);return [...rest.slice(0,at),...add,where,...rest.slice(at)]};
  /* 분류: 기본 4가지에 설정의 이름·살펴볼 것을 덮음 (id·순서는 고정) */
  const clsOf=r=>CLS.map(c=>{const o=(Array.isArray(r)?r:[]).find(x=>x&&x.id===c.id)||{};return {...c,t:String(o.t||'').trim()||c.t,s:String(o.s||'').trim()||c.s,look:typeof o.look==='string'?o.look:c.look}});
  const cfg=r=>{r=r||{};return {cls:clsOf(r.cls),kinds:typeof r.kinds==='string'&&r.kinds.trim()?r.kinds:KINDS,places:typeof r.places==='string'&&r.places.trim()?r.places:PLACES,langs:Array.isArray(r.langs)&&r.langs.length?r.langs:LANGS.map(x=>x[0]),q:Array.isArray(r.q)&&r.q.length?upQ(r.q):Q,tr:r.tr||{}}};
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
  /** 순회 평가 저장 전 검사: 분류마다 위험요인 1개 이상 또는 「해당 없음」, 모두 해당 없음은 안 됨 → 문제 문장 또는 '' */
  const clsCheck=(hz,na,cls)=>{na=na||[];const has=id=>(hz||[]).some(x=>x.cls===id);
    for(const c of cls)if(!has(c.id)&&!na.includes(c.id))return c.t+': 위험요인을 쓰거나 「해당 없음」을 고르세요';
    if(!cls.some(c=>has(c.id)))return '1가지 이상 분류에 위험요인을 써 주세요';return ''};
  /** 분류 없이 쓴 예전 기록인가 (고칠 때 분류 검사를 하지 않음) */
  const legacy=ev=>!!ev&&!Array.isArray(ev.na)&&!(ev.hz||[]).some(x=>x.cls);
  /** 순회 평가 한 건의 상태: 가장 높은 위험성, 조치 안 된 위험요인 수 */
  const evalState=ev=>{const hz=ev.hz||[];let top=null;for(const x of hz){const s=score(x.p,x.s);if(s&&(!top||s.n>top.n))top=s}return {top,open:hz.filter(x=>!x.done).length,n:hz.length}};
  return {score,P_LABEL,S_LABEL,LANGS,KINDS,CLS,NA,clsCheck,legacy,upQ,Q,UI,TR,cfg,tr,strings,snapshot,visible,tally,matchWorker,byCompany,companies,evalState,nk};
})();
