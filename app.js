import {client,registration,stamp} from './api.js'
import {get,set,open,queue,register,unregister,liveToday,checkRegistration} from './store.js'
import {cuisines,filtered,searchTerms,parkingState,dishIcon} from './dining.js'
import {summary,nutrients,missing,mapUrl} from './model.js'
import {demo} from './mock/server.js'
import {$,h,ic,press,btn,card,head,row,checkIcon,seg,chip,toggleSwitch,empty,banner,meter,stagger,fold,
 sheet,closeSheet,sheetOpen,ask,toast,skeleton,setErrorHandler,todayYmd,addDays,dow,pretty,shortDay,ampm,num} from './ui.js'
import {snap,flow,pop,shake,roll,morph} from './motion.js'

// ── 상태 ──
const S={api:null,q:null,mode:'demo',config:{},session:null,rows:[],model:null,todayAt:null,cachedView:false,authError:false,
 route:'today',gen:0,receipt:null,retryTimer:0,status:null,draftText:'',sel:{}}
const app=$('#app')
const wide=matchMedia('(min-width:768px)')
const online=()=>navigator.onLine&&!(S.mode==='demo'&&S.config.offline)
const pending=r=>['확인필요','초안','보류','실패','대기','처리중'].includes(r.status)
const local={
 get(k,d){try{return JSON.parse(localStorage.getItem('bami-'+k))??d}catch{return d}},
 set(k,v){try{localStorage.setItem('bami-'+k,JSON.stringify(v))}catch{}}
}
const clean=t=>String(t||'').replace(/^[^\p{L}\p{N}]+/u,'')
function fail(e){
 if(e?.code==='unauthorized'){S.authError=true;render();return}
 toast(e instanceof TypeError?'연결을 확인해 주세요':e?.message||'요청 실패',{iconName:'error'})
}
setErrorHandler(fail)

// ── 화면 틀: 머리 + 본문 + 탭 (모바일 하단, 태블릿 왼쪽) ──
const TABS=[['today','오늘','today'],['inbox','대기','inbox'],['input','바미','mic'],['records','기록','history'],['find','찾기','search']]
const TAB_OF={today:'today',calendar:'today',inbox:'inbox',input:'input',records:'records',report:'records',body:'records',find:'find',places:'find'}
function tabs(){
 const n=S.rows.filter(pending).length
 const nav=h('nav.tabs',{'aria-label':'주 메뉴'})
 for(const [route,label,name] of TABS){
  const a=h('a.tab'+(route==='input'?'.mic':''),{href:'#'+route},route==='input'?h('span.orb',ic(name)):ic(name),h('span',label))
  if(TAB_OF[S.route]===route)a.setAttribute('aria-current','page')
  if(route==='inbox'&&n)a.append(h('span.count',{'aria-label':'확인 '+n+'건'},n))
  nav.append(a)
 }
 nav.append(h('a.tab.gear',{href:'#settings','aria-label':'설정'},ic('settings'),h('span','설정')))
 return nav
}
function pill(){
 const off=!online(),cached=S.cachedView&&['today','body'].includes(S.route)
 return h('a.pill'+(S.authError?'.bad':off||cached?'.off':''),{href:'#status','aria-label':'바미 상태 보기'},h('span.dot'),
  S.authError?'등록 필요':off?'오프라인':cached?'저장본':'연결됨',S.api?.mock?' · 예시':'')
}
function frame({title,meta,segEl}){
 const metaEl=h('span.meta',meta||'')
 const top=h('header.top',
  h('div.bar',h('a.brand',{href:'#today'},h('span.logo',ic('pets')),'바미'),pill(),h('a.iconbtn.gear-m',{href:'#settings','aria-label':'설정'},ic('settings'))),
  h('div.title',h('h1',title),metaEl),segEl)
 // 같은 화면을 다시 그리면 보던 내용을 그대로 두고, 다른 화면이면 가는 방향에서 살짝 들어옴
 const old=$('.page',app),same=!!old&&S.shown===S.route&&!!$('main .card',old),order=[...TABS.map(t=>t[0]),'settings']
 const a=order.indexOf(TAB_OF[S.shown]||'settings'),b=order.indexOf(TAB_OF[S.route]||'settings')
 const main=h('main'+(same?'.still':old?'.enter':''),{style:a===b?null:'--from:'+(b>a?28:-28)+'px'})
 if(same){
  S.was=snap(old);for(const x of old.querySelectorAll('.fresh'))x.classList.remove('fresh')
  S.keep=[...$('main',old).childNodes];$('h1',top).textContent=$('h1',old).textContent
  const m=$('.title',old).lastChild;metaEl.className=m.className;metaEl.append(...m.childNodes)
 }else S.was=S.keep=null
 S.shown=S.route
 const page=h('div.page',top,main)
 app.replaceChildren(page,tabs())
 document.title='바미 · '+title
 return {main,top,metaEl,page,h1:$('h1',top),repill:()=>$('.pill',top).replaceWith(pill())}
}
const navSeg=items=>seg(items,S.route,route=>{location.hash=route})
const recordSeg=()=>navSeg([['records','기록'],['report','리포트'],['body','공부·몸']])
const todaySeg=()=>navSeg([['today','오늘'],['calendar','달력']])
/** 조건을 바꿔 다시 찾는 동안: 앞 결과를 흐리게 남김 (처음이면 null) */
function keptList(){
 const el=S.keep?.map(n=>n.querySelector?.('.results')).find(Boolean)
 if(el){el.classList.add('wait');el.inert=true}
 return el||null
}
const ready=el=>{el.classList.remove('wait');el.inert=false}
const fresh=el=>{stagger(el).classList.add('fresh');return el}
/** 불러오는 동안 스켈레톤, 8초 넘으면 안내 */
function loading(main,kind){
 if(S.keep){main.replaceChildren(...S.keep);main.inert=true;main.setAttribute('aria-busy','true');return ()=>{main.inert=false;main.removeAttribute('aria-busy')}}
 const sk=skeleton(kind)
 const slow=setTimeout(()=>{if(sk.isConnected)sk.prepend(card({class:'tight'},h('div.head',h('span.body','불러오는 데 오래 걸려요'),S.todayAt?btn('저장된 화면 보기',()=>{S.preferCache=true;render()},'small ghost'):null)))},8000)
 main.replaceChildren(sk)
 return ()=>clearTimeout(slow)
}
function swap(main,...kids){
 main.replaceChildren(...kids.filter(Boolean))
 if(S.was){main.classList.add('still');flow(main,S.was);S.was=S.keep=null;return main}
 main.classList.remove('swap');void main.offsetWidth;main.classList.add('swap');return main}
function problem(main,e,retry){
 main.inert=false;main.classList.remove('wait')
 if(e?.code==='unauthorized'){S.authError=true;return render()}
 const offline=e instanceof TypeError||!online()
 main.replaceChildren(card({class:'soft-err'},h('div.head',h('h2',offline?'서버에 연결하지 못했어요':'불러오지 못했어요'),ic(offline?'cloud_off':'error')),
  h('p.body',offline?'보낸 입력은 기기에 보관했다가 연결되면 순서대로 보내요.':e?.message||'잠시 뒤 다시 시도해 주세요'),
  h('div.btns',btn('다시 시도',retry||render,'primary'),btn('상태 보기',()=>location.hash='status'))))
}

// ── 서버 쓰기 공통: 끝나면 토스트(되돌리기) + 다시 그리기 ──
const busy=new Set()
async function mutate(action,p={},opt={}){
 const key=action+(p.rid||p.row||p.key2||p.alias||'')
 if(busy.has(key))return
 busy.add(key)
 try{
  const call=async()=>{const x=await S.api[action](p);return action==='retry'?S.api.process({rid:p.rid}):x}
  const r=await (opt.btn?morph(opt.btn,call):call())
  await closeSheet()
  const lines=String(r.message||opt.done||'완료').split('\n')
  const undo=opt.undoRid&&!r.failed?()=>mutate('undo',{rid:opt.undoRid}):null
  if(lines.some(l=>l.includes('⚠'))||r.failed)sheet(r.failed?'확인이 필요해요':'처리 결과',h('p.body',lines.join('\n')),btn('닫기',closeSheet,'wide'))
  else toast(clean(lines[0])+(lines.length>1?' 외 '+(lines.length-1)+'건':''),{iconName:['undo','recordUndo'].includes(action)?'undo':'check',undo})
  if(opt.after)await opt.after(r)
  if(opt.render!==false)await render()
  return r
 }finally{busy.delete(key)}
}

/** 체크는 누르자마자 보이고, 서버가 거절하면 원래대로 */
async function checkNow(e,job){
 const r=e.currentTarget||e.target.closest('.row'),set=on=>{r.classList.toggle('done',on);$('.check',r).replaceWith(checkIcon(on));if(on)pop($('.check',r))}
 set(true)
 try{const res=await job();if(res?.failed)set(false)}catch(x){set(false);throw x}
}

// ── 오늘 데이터 (오프라인이면 저장본) ──
async function loadToday(){
 const cache=v=>S.mode==='live'?liveToday(S.session,v):v===undefined?get('demo-today'):set('demo-today',v)
 if(online()&&!S.preferCache){
  try{
   const {model}=await S.api.today()
   S.model=model;S.todayAt=stamp();S.cachedView=false
   await cache({model,at:S.todayAt});return
  }catch(e){if(e.code==='unauthorized'||e.code==='version')throw e}
 }
 S.preferCache=false
 const c=await cache()
 if(!c)throw new TypeError('저장된 오늘 정보가 없어요')
 S.model=c.model;S.todayAt=c.at;S.cachedView=true
}
function readonlyNote(f){
 f.repill()
 if(!S.cachedView)return null
 f.page.classList.add('readonly')
 return banner('grey','wifi_off',S.todayAt.slice(5,16).replace('-','/')+' 기준 저장된 화면 · 읽기 전용')
}
const approx=v=>v==='—'?v:'약 '+v
const gradeBtns=x=>h('div.btns',...[['O','맞음'],['T','헷갈림'],['X','틀림']].map(([g,l])=>btn(l,()=>mutate('act',{type:'review',row:x.row,grade:g}),'small')))

// ════════ 오늘 ════════
async function pageToday(){
 const f=frame({title:'오늘',segEl:todaySeg()}),stop=loading(f.main,'today'),id=S.gen
 try{await loadToday()}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 const m=S.model,day=m.day?.ymd||todayYmd(),w=m.weather||{}
 f.h1.textContent=pretty(day)
 f.metaEl.replaceWith(h('span.pill',ic('wb_sunny'),w.ok===false?'날씨 정보 없음':w.summary||w.place||'날씨'))
 const {todos,open,count,rate}=summary(m)
 const ev=m.events?.today??(m.today||[]).map(t=>({title:t}))
 const left=h('div.col'),right=h('div.col')
 const leaveTag=e=>e.leave?h('span.leave',ic(e.leave.walk?'directions_walk':'directions_car'),e.leave.time+' 출발 · '+e.leave.how):null

 left.append(card(head('오늘 일정',ev.length+'건'),ev.length?h('div.rows',...ev.map(e=>row({lead:h('span.when',e.allDay?'종일':e.time||''),title:e.title||String(e),
  sub:[e.end?'~ '+e.end:'',e.place].filter(Boolean).join(' · ')||null,trail:leaveTag(e)}))):
  empty('event_available','오늘 남은 일정이 없어요','바미에게 말하면 일정으로 넣어 줄게요',btn('일정 말하기',()=>location.hash='input','small'))))

 const plan=(m.plan||[]).filter(p=>p&&p.label)
 if(plan.length){
  const done=plan.filter(p=>p.done).length
  left.append(card(head('오늘 공부 계획',done+' / '+plan.length+' 완료'),meter(done/plan.length),
   h('div.rows',...plan.map(p=>row({lead:checkIcon(p.done),title:p.label,sub:p.sub||null,done:p.done,
    onclick:p.done?null:e=>checkNow(e,()=>mutate('act',{type:'plan',key2:p.key},{done:'계획 체크'}))})))))
 }
 left.append(card(head('할 일',count),
  todos.length?h('div.rows',...todos.map(t=>row({lead:checkIcon(t.done),title:t.label,sub:t.sub||(t.late?'기한 지남':null),done:t.done,
   onclick:t.done?null:e=>checkNow(e,()=>mutate('act',{type:'todo',row:t.row}))}))):empty('check_circle','남은 할 일이 없어요')))
 const reviews=(m.reviewItems||[]).filter(x=>!x.done)
 if(reviews.length)left.append(card(head('오늘 복습',reviews.length+'건'),h('div.rows',...reviews.map(x=>h('div.row',ic('menu_book'),h('span.txt',h('b',x.label)),gradeBtns(x))))))

 // 제안: 15분 뒤 다시 · 오늘 숨기기 (기기에만 저장)
 const hidden=local.get('hide',{}),now=Date.now()
 const tips=(m.suggest||[]).map(x=>typeof x==='string'?x:x.text||x.label).filter(t=>t&&!(hidden[t]>now))
 for(const t of tips)right.append(card({class:'focus'},head('바미 제안',ic('auto_awesome')),h('p.body',t),h('div.btns',
  btn('15분 뒤 다시',()=>{hidden[t]=Date.now()+15*60000;local.set('hide',hidden);toast('15분 뒤에 다시 보여줄게요',{iconName:'schedule'});render()},'small'),
  btn('오늘 숨기기',()=>{hidden[t]=new Date(todayYmd()+'T23:59:59+09:00').getTime();local.set('hide',hidden);toast('오늘은 숨길게요',{iconName:'close'});render()},'small ghost'))))
 for(const wl of m.warnings||[])right.append(banner('warn','error',typeof wl==='string'?wl:wl.text||''))
 if(m.morning?.length)right.append(card({class:'tight'},head('아침 점검'),h('p.body',m.morning.join('\n'))))

 const [kcal,kgoal]=nutrients(m,'kcal'),[prot,pgoal]=nutrients(m,'protein'),goal=Number(m.body?.target?.kcal),wt=summary(m).weight
 right.append(card(head('몸',h('a.btn.ghost.small',{href:'#body'},'자세히')),
  h('div.stats',h('div.stat',h('span.meta','칼로리'),h('b',approx(kcal)),h('span.note',kgoal||'목표 없음')),h('div.stat',h('span.meta','단백질'),h('b',approx(prot)),h('span.note',pgoal||'목표 없음'))),
  Number.isFinite(goal)&&m.diet?.kcal!=null?meter(m.diet.kcal/goal,m.diet.kcal>goal?'red':''):null,
  wt?row({lead:ic('monitor_weight'),title:'체중 '+wt}):null,h('p.note','식품DB 기준 추정값')))

 const tmr=m.events?.tomorrow||[],tday=addDays(day,1)
 const th=h('button.head.btnhead',{type:'button'},h('h2','내일 '+shortDay(tday)+' · 일정 '+tmr.length+'건'),ic('expand_more','glyph chev'))
 right.append(card(th,fold(th,tmr.length?h('div.rows',...tmr.map(e=>row({lead:h('span.when',e.allDay?'종일':e.time||''),title:e.title,sub:e.place||null,trail:leaveTag(e)}))):h('p.body','내일 일정이 아직 없어요'))))

 // 밤 정리: 고른 할 일 넘기기 · 내일 계획 확정
 const pick=new Set(),confirmed=m.night?.confirmed
 const nightRows=h('div.rows',...open.map(t=>{
  const r=row({lead:checkIcon(false),title:t.label,sub:t.late?'기한 지남':null,onclick:()=>{
   pick.has(t.row)?pick.delete(t.row):pick.add(t.row)
   r.querySelector('.check').replaceWith(checkIcon(pick.has(t.row)));if(pick.has(t.row))pop(r.querySelector('.check'));r.setAttribute('aria-pressed',String(pick.has(t.row)))}})
  r.setAttribute('aria-pressed','false');return r}))
 right.append(card(head('밤 정리',confirmed?h('span.tag.green',ic('check'),'내일 계획 확정됨'):open.length?'남은 할 일 '+open.length+'건':''),
  open.length?h('p.meta','내일로 넘길 할 일을 골라 주세요'):h('p.body','남은 할 일이 없어요'),open.length?nightRows:null,
  h('div.btns',
   open.length?btn('내일로 넘기기',async()=>{
    if(!pick.size)return toast('넘길 할 일을 골라 주세요',{iconName:'error'})
    if(await ask('할 일 '+pick.size+'건을 내일로 넘길까요?','새벽 5시 전에는 오늘로 옮겨요.','넘기기'))await mutate('night',{carry:[...pick]})},'wide'):null,
   btn(confirmed?'다시 확정':'내일 계획 확정',async()=>{
    const extra=pick.size?' 고른 할 일 '+pick.size+'건도 내일로 넘겨요.':''
    if(await ask('내일 계획을 확정할까요?','내일 일정 '+tmr.length+'건.'+extra,'확정'))await mutate('night',{carry:[...pick],confirm:true})},'wide primary')),
  btn('오늘 마무리 보기',()=>{
   const st=m.study?.todayDone||[]
   sheet('오늘 마무리',h('p.body',[[count,rate].filter(Boolean).join(' · '),...open.map(x=>'· '+x.label),'오늘 공부 '+st.length+'건',...st.map(x=>'· '+x),'식단 · '+approx(kcal)+' / '+approx(prot)].join('\n')),btn('닫기',closeSheet,'wide'))},'ghost small')))

 swap(f.main,readonlyNote(f),h('div.cols',stagger(left),stagger(right)))
}

// ════════ 달력 (일·주·월) ════════
async function pageCalendar(){
 const view=S.sel.calView||'month',base=S.sel.calBase||todayYmd(),pickDay=S.sel.calDay||todayYmd()
 const f=frame({title:'달력',segEl:todaySeg()}),id=S.gen
 let from,to
 if(view==='month'){const first=base.slice(0,8)+'01';from=addDays(first,-((dow(first)+6)%7));to=addDays(from,41)}
 else if(view==='week'){from=addDays(base,-((dow(base)+6)%7));to=addDays(from,6)}
 else from=to=base
 const [y,mo]=base.split('-').map(Number)
 f.h1.textContent=view==='month'?y+'년 '+mo+'월':view==='week'?shortDay(from)+' ~ '+shortDay(to):pretty(base)
 const step=n=>{S.sel.calBase=view==='month'?addDays(base.slice(0,8)+'15',n*30).slice(0,8)+'01':addDays(base,n*(view==='week'?7:1));if(view==='day')S.sel.calDay=S.sel.calBase;render()}
 f.metaEl.replaceWith(h('div.btns',h('button.iconbtn',{type:'button','aria-label':'이전',onclick:()=>step(-1)},ic('chevron_left')),
  btn('오늘',()=>{S.sel.calBase=S.sel.calDay=todayYmd();render()},'small'),h('button.iconbtn',{type:'button','aria-label':'다음',onclick:()=>step(1)},ic('chevron_right'))))
 const views=seg([['day','일'],['week','주'],['month','월']],view,v=>{S.sel.calView=v;S.sel.calBase=pickDay;render()})
 const stop=loading(f.main,'list')
 let days
 try{days=(await S.api.range({from,to})).days}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 const list=d=>{
  const evs=days[d]||[]
  return card(head(pretty(d),evs.length+'건'),evs.length?h('div.rows',...evs.map(e=>row({lead:h('span.when',e.allDay?'종일':e.time||''),title:e.title,
   sub:[e.end?'~ '+e.end:'',e.place].filter(Boolean).join(' · ')||null,trail:e.bami?h('span.tag.blue','바미'):null}))):h('p.body','일정이 없어요'))
 }
 if(view==='month'){
  const grid=h('div.month',...['월','화','수','목','금','토','일'].map(d=>h('span.dow',d)))
  for(let i=0;i<42;i++){
   const d=addDays(from,i),evs=days[d]||[]
   const b=h('button.day'+(d.slice(0,7)!==base.slice(0,7)?'.out':'')+(d===todayYmd()?'.today':''),{type:'button','aria-pressed':String(d===pickDay),'aria-label':pretty(d)+' 일정 '+evs.length+'건'},
    h('b',+d.slice(8)),h('span.dots',...evs.slice(0,3).map(e=>h('i'+(e.bami?'':'.g')))))
   press(b,()=>{S.sel.calDay=d;render()});grid.append(b)
  }
  swap(f.main,views,h('div.cols',h('div.col',card(grid)),h('div.col.sticky',list(pickDay))))
 }else if(view==='week'){
  const ds=[...Array(7)].map((_,i)=>addDays(from,i))
  swap(f.main,views,h('div.cols.even',stagger(h('div.col',...ds.slice(0,4).map(list))),stagger(h('div.col',...ds.slice(4).map(list)))))
 }else swap(f.main,views,list(base))
}

// ════════ 바미 (입력) ════════
async function pageInput(){
 const f=frame({title:'바미에게 말하기',meta:S.api.mock?'예시 데이터':'확정 전 미리보기'})
 const field=h('textarea.field',{maxLength:500,placeholder:S.api.mock?demo.placeholder:'예: 내일 7시 동탄 헬스장 1시간','aria-label':'바미에게 보낼 문장'})
 field.value=S.draftText
 const counter=h('span.meta',field.value.length+' / 500')
 field.oninput=()=>{S.draftText=field.value;counter.textContent=field.value.length+' / 500'}
 const send=btn('보내기',async()=>{
  const text=field.value.trim()
  if(!text){shake(field);return field.focus()}
  let item
  try{item=await S.q.add(text)}catch(e){if(e.code==='unauthorized')return toast('등록이 바뀌었어요. 문장을 복사한 뒤 다시 열어 주세요',{iconName:'error'});throw e}
  if(field.value.trim()===text){field.value=S.draftText='';counter.textContent='0 / 500'}
  S.receipt={...item,label:online()?'기기에 저장됨 · 보내는 중':'오프라인 · 기기에 보관'}
  drawSide();flush()
 },'primary wide','send')
 const left=h('div.col'),side=h('div.col'),recent=h('div.col')
 const limit=S.status&&S.status.aiLimit&&S.status.aiToday>=S.status.aiLimit
 if(limit)left.append(card({class:'soft-warn'},h('div.head',h('h2','오늘 AI 한도를 다 썼어요 ('+S.status.aiToday+'/'+S.status.aiLimit+')'),ic('bolt')),h('p.body','규칙으로 읽을 수 있는 입력만 처리해요. 내일 0시에 풀려요.')))
 if(!online())left.append(banner('grey','wifi_off','오프라인이에요. 보낸 문장은 기기에 보관했다가 연결되면 보내요.'))
 left.append(card(head('무엇을 할까요?',counter),field,h('div.btns',btn('음성',()=>{field.focus();toast('키보드의 마이크로 말해 주세요',{iconName:'mic'})},'','mic'),send),
  S.api.mock?h('div.chips',...['복합 예시','오늘 일정 알려줘?',demo.placeholder.replace('예: ','')].map(t=>chip(t,false,()=>{field.value=t;field.oninput()}))):null),side)
 async function drawSide(){
  const n=(await S.q.list()).length,kids=[]
  if(S.receipt){
   const r=S.receipt
   kids.push(card({class:'focus'},meter(r.complete?1:online()?.5:.05),head(r.label,ampm(r.at)),h('p.quote',r.text),
    r.complete&&r.draft?btn('대기에서 확인',()=>location.hash='inbox','primary small'):null))
  }
  if(n)kids.push(card({class:'grey'},h('div.head',h('h2','기기에 보관 중 '+n+'건'),btn('지금 보내기',()=>online()?flush():toast('오프라인이에요',{iconName:'wifi_off'}),'small'))))
  side.replaceChildren(...kids)
 }
 function drawRecent(){
  const filt=S.sel.inputFilter||'all',list=filt==='need'?S.rows.filter(pending):S.rows
  recent.replaceChildren(card(head('최근 보낸 문장',S.rows.length+'건'),
   seg([['all','전체 '+S.rows.length],['need','확인 필요 '+S.rows.filter(pending).length]],filt,v=>{S.sel.inputFilter=v;drawRecent()}),
   list.length?h('div.rows',...list.slice(0,20).map(r=>row({title:r.text,sub:[ampm(r.at),r.summary||r.why].filter(Boolean).join(' · '),
    trail:statusTag(r.status),onclick:()=>pending(r)?(location.hash='inbox'):resultSheet(r)}))):
    empty('send',online()?'보낸 문장이 없어요':'오프라인이에요',online()?null:'연결되면 최근 보낸 문장을 불러와요')))
 }
 swap(f.main,h('div.cols',left,recent))
 drawRecent();await drawSide()
 S.redrawInput=()=>{if(S.route==='input'){drawRecent();drawSide()}}
}
function statusTag(s){
 const map={초안:'blue',실패:'red',처리됨:'green',확인필요:'amber',처리중:'blue'}
 return h('span.tag'+(map[s]?'.'+map[s]:''),s==='처리됨'?'완료':s||'')
}
const undoAsk=rid=>async()=>{if(await ask('이 입력 전체를 되돌릴까요?','기존 일정 변경, 식단, 강의 진도, 장소 등록은 되돌리지 못해요.','되돌리기',true))await mutate('undo',{rid})}
async function resultSheet(r){
 const res=await S.api.result({rid:r.rid})
 sheet('처리 결과',h('p.quote',r.text),h('p.body',res.message||r.summary||r.status),
  h('div.btns',r.undo?btn('되돌리기',undoAsk(r.rid),'wide'):null,btn('닫기',closeSheet,'wide')))
}

// ════════ 대기 · 확인 ════════
async function pageInbox(){
 const f=frame({title:'대기'}),stop=loading(f.main,'inbox'),id=S.gen
 try{S.rows=(await S.api.inbox()).items}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 const list=S.rows.filter(pending),doneRows=S.rows.filter(r=>r.undo).slice(0,5)
 f.metaEl.textContent='확인 '+list.length+'건'
 const badge=$('.tab[href="#inbox"]');badge?.querySelector('.count')?.remove();if(list.length)badge?.append(h('span.count',list.length))
 const recent=doneRows.length?card(head('최근 처리됨'),h('div.rows',...doneRows.map(r=>row({title:r.text,sub:r.summary||r.kind||'',trail:btn('되돌리기',undoAsk(r.rid),'small')})))):null
 if(!list.length)return swap(f.main,h('div.cols',h('div.col',card(empty('inbox','확인할 항목이 없어요','보낸 입력은 처리되면 여기에 모여요',btn('바미에게 말하기',()=>location.hash='input','small')))),h('div.col',recent)))
 const again=!!S.was   // 하나를 처리한 뒤: 남은 항목을 다 받고 한 번에 바꿈 (뼈대로 안 바뀌게)
 if(again)f.main.inert=true
 if(wide.matches){
  const cur=list.find(r=>r.rid===S.sel.inbox)||list[0]
  const nav=card(head('확인할 입력',list.length+'건'),h('div.rows',...list.map(r=>row({title:r.text,sub:ampm(r.at)+(r.why?' · '+r.why:''),trail:statusTag(r.status),
   cls:r.rid===cur.rid?'sel':'',onclick:()=>{S.sel.inbox=r.rid;render()}}))))
  const first=again?await detail(cur,id):null
  if(id!==S.gen)return
  const pane=h('div.col.sticky',...(first||skeleton('inbox').children))
  swap(f.main,h('div.cols.list',h('div.col',nav,recent),pane))
  if(first){f.main.inert=false;return}
  const kids=await detail(cur,id);if(id===S.gen)pane.replaceChildren(...stagger(h('div',...kids)).children)
 }else{
  const col=h('div.col')
  if(again){
   const all=await Promise.all(list.map(r=>detail(r,id)))
   if(id!==S.gen)return
   col.append(...all.map(k=>h('div.col',...k)));if(recent)col.append(recent)
   swap(f.main,col);f.main.inert=false;return
  }
  swap(f.main,col)
  for(const r of list){const g=h('div.col',card(h('div.sk.h24.w70'),h('div.sk.h13.w45')));col.append(g);detail(r,id).then(k=>{if(id===S.gen)g.replaceChildren(...k)}).catch(fail)}
  if(recent)col.append(recent)
 }
}
async function detail(r,id){
 const {rid,status}=r
 const discard=async()=>{if(await ask('이 입력을 버릴까요?','아무것도 넣지 않아요.','버리기',true))await mutate('discard',{rid})}
 const simple=(text,...b)=>[card(head(r.text,statusTag(status)),h('p.body',text),h('div.btns',...b))]
 if(status==='실패')return simple(r.why||'처리하지 못했어요',btn('다시 보내기',()=>mutate('retry',{rid}),'primary'),btn('버리기',discard,'danger'))
 if(status==='대기')return simple('아직 처리 전이에요',btn('지금 처리',()=>mutate('process',{rid}),'primary'),btn('버리기',discard,'danger'))
 if(status==='처리중')return simple('처리 중이에요',btn('다시 확인',render))
 if(status==='확인필요')return simple(r.why||r.summary||'',btn('결과 보기',()=>resultSheet(r)))
 let res
 try{res=await S.api.result({rid})}catch(e){if(e.code==='unauthorized')throw e;return simple(e.message,btn('다시 확인',render),btn('버리기',discard,'danger'))}
 if(id!==S.gen)return []
 if(!res.draft||!res.items?.length)return simple(res.message||status,btn('다시 확인',render))
 return draftView(r,res.items,discard)
}
function draftView(r,items,discard){
 const {rid}=r,picks={},conflicts={},skip=[],boxes=new Map(),payload={rid,picks,conflicts,skip},multi=items.length>1
 const when=x=>[x.date,[x.time,x.end].filter(Boolean).join('~'),x.place].filter(Boolean).join(' · ')
 const out=[card(head(r.status==='보류'?'보류한 입력':'바미가 이해한 내용',items.length+'건'),h('p.quote',r.text),
  r.status==='보류'?h('p.note','지난 일정은 확정할 때 빠져요. 입력 위치는 1시간 뒤 집 기준으로 바뀌어요.'):null)]
 const label=h('span'),save=btn(label,null,'primary wide')
 const caption=()=>roll(label,label.textContent,skip.length===items.length?'모두 뺐어요 · 버리기':'확정 '+(items.length-skip.length)+'건')
 const radios=(opts,onpick)=>h('div.stack',...opts.map(([value,label,sub])=>{
  const b=h('button.radio',{type:'button','aria-pressed':'false'},h('span.txt',h('b',label),sub?h('small',sub):null))
  press(b,()=>{onpick(value);for(const x of b.parentNode.children)x.setAttribute('aria-pressed',String(x===b))});return b}))
 for(const it of items){
  const c=it.conflict,n=it.n,kids=[h('div.head',h('h3',it.title||r.text),h('span.tag.blue',it.kind||'기록'))]
  if(when(it))kids.push(h('p.meta',when(it)))
  if(it.state==='conflict'&&c){
   kids.push(banner('warn','error',"기존 '"+c.title+"' "+[c.time,c.end].filter(Boolean).join('~')+'과 겹쳐요'+(c.more?' (외 '+c.more+'건)':'')))
   kids.push(radios([['move',c.title+' '+(c.moveTo||'뒤')+'로 옮기기'],['cancel',c.title+' 취소'],['keep','둘 다 두기']].filter(([k])=>c.options?.includes(k)),v=>conflicts[n]=v))
  }else if(it.state==='choice'){
   kids.push(h('p.meta','고를 수 있는 항목 '+it.choices.length+'개'),radios(it.choices.map(x=>[x.id,x.label,x.sub]),v=>picks[n]=v))
  }else if(it.state==='info')kids.push(h('p.note','확정하면 답해 줄게요'))
  const note=[it.op==='cancel'?'기존 일정 취소':it.op==='move'?'기존 일정 변경':'',it.sub,it.repeat,it.warn].filter(Boolean).join(' · ')
  if(note)kids.push(h('p.note',note))
  const box=card(...kids)
  if(multi){
   const t=btn('이 항목 빼기',()=>{
    const i=skip.indexOf(n);if(i<0)skip.push(n);else skip.splice(i,1)
    box.classList.toggle('out',i<0);t.textContent=i<0?'다시 넣기':'이 항목 빼기';caption()},'ghost small')
   box.append(t)
  }
  boxes.set(n,box);out.push(box)
 }
 caption()
 press(save,async()=>{
  if(skip.length===items.length)return discard()
  const need=missing(items,payload)
  if(need.length){shake(boxes.get(need[0]));boxes.get(need[0])?.scrollIntoView({block:'nearest',behavior:'smooth'})}
  if(need.length)return toast(need.map(n=>items.findIndex(x=>x.n===n)+1).join(', ')+'번째 항목을 먼저 골라 주세요',{iconName:'error'})
  const change=items.some(it=>!skip.includes(it.n)&&(['move','cancel'].includes(it.op)||['move','cancel'].includes(conflicts[it.n])))
  if(change&&!await ask('기존 일정을 옮기거나 취소할까요?','이 변경은 되돌리기로 되돌리지 못해요.','확정'))return
  await mutate('confirm',payload,{undoRid:rid,btn:save})
 })
 out.at(-1).append(h('div.btns',r.status==='보류'?null:btn('보류',()=>mutate('hold',{rid})),btn('버리기',discard,'danger'),save))
 return out
}

// ════════ 기록 검색 ════════
const KINDS=['전체','일정','공부','식단','운동','수면','체중','할일','구매','기록']
async function pageRecords(){
 const f=frame({title:'기록',segEl:recordSeg()}),id=S.gen,st=S.sel.rec||(S.sel.rec={q:'',kind:'전체',span:'all'})
 const field=h('input.field',{type:'search',placeholder:'기록 검색',value:st.q,enterKeyHint:'search','aria-label':'기록 검색'})
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){st.q=field.value.trim();render()}}
 const filters=card(h('div.searchbox',ic('search'),field),
  h('div.chips',...KINDS.map(k=>chip(k,st.kind===k,()=>{st.kind=k;render()}))),
  h('div.chips',...[['all','전체 기간'],['7','7일'],['30','30일']].map(([v,l])=>chip(l,st.span===v,()=>{st.span=v;render()},v==='all'?null:'event'))))
 const listCol=keptList()||h('div.col.results',skeleton('list'))
 swap(f.main,h('div.cols.list',h('div.col.sticky',filters,card({class:'tight'},h('p.note','고치기는 되돌린 뒤 고친 문장을 새로 보내요. 다시 넣기는 원문을 새 입력으로 보내요. 모두 대기에서 확정해야 들어가요.'))),listCol))
 const p={q:st.q||undefined,kind:st.kind==='전체'?undefined:st.kind,from:st.span==='all'?undefined:addDays(todayYmd(),-(+st.span-1)),limit:30}
 let items=[],more=false,next=0
 async function load(){
  const r=await S.api.records({...p,before:next||undefined})
  if(id!==S.gen)return
  items=items.concat(r.items);more=r.more;next=r.next;draw()
 }
 function draw(){
  roll(f.metaEl,f.metaEl.textContent,items.length+(more?'+':'')+'건');ready(listCol)
  const tidy=m=>m.replace(/^(\[[^\]]*\]\s*)+/,'')
  listCol.replaceChildren(items.length?card(fresh(h('div.rows',...items.map(x=>row({
   title:x.text,sub:[shortDay(x.at.slice(0,10))+' '+x.at.slice(11,16),x.src,tidy(x.memo)].filter(Boolean).join(' · '),
   trail:x.undone?h('span.tag','되돌림'):h('span.tag.blue',x.kind||'기록'),onclick:()=>recordSheet(x)})))),
   more?btn('더 보기',load,'ghost'):null):card(empty('search_off','찾는 기록이 없어요','검색어나 기간을 바꿔 보세요')))
 }
 try{await load()}catch(e){problem(listCol,e,render)}
}
function recordSheet(x){
 const edit=h('textarea.field',{maxLength:500,'aria-label':'고친 문장'});edit.value=x.text
 const resend=async text=>{const item=await S.q.add(text);S.receipt={...item,label:'다시 보냄 · 대기에서 확정'};flush()}
 sheet(x.kind?x.kind+' 기록':'기록',h('p.quote',x.text),h('p.meta',x.at+(x.src?' · '+x.src:'')),x.memo?h('p.body',x.memo):null,
  x.undone?h('div.stack',banner('grey','undo','되돌린 기록이에요'),btn('원문 다시 넣기',async()=>{await resend(x.text);await closeSheet();toast('원문을 다시 보냈어요. 대기에서 확정해 주세요',{iconName:'send'})},'primary')):
  h('div.stack',h('h3','고치기'),edit,
   btn('되돌리고 고친 문장 보내기',async()=>{
    const text=edit.value.trim();if(!text)return edit.focus()
    if(!await ask('이 기록을 되돌리고 고친 문장을 보낼까요?','고친 문장은 대기에서 확정해야 들어가요.','보내기'))return
    await mutate('recordUndo',{row:x.row},{render:false});await resend(text);toast('고친 문장을 보냈어요. 대기에서 확정해 주세요',{iconName:'send'});render()},'primary','edit'),
   btn('되돌리기만',async()=>{if(await ask('이 기록을 되돌릴까요?','캘린더 일정·할 일·시트 기록을 정정으로 돌려요. 식단과 진도는 직접 확인해 주세요.','되돌리기',true))await mutate('recordUndo',{row:x.row})},'danger','undo')))
}

// ════════ 리포트 ════════
async function pageReport(){
 const f=frame({title:'리포트',segEl:recordSeg()}),id=S.gen
 const period=S.sel.period||'week',end=S.sel.repEnd||todayYmd()
 const stop=loading(f.main,'list')
 let r
 try{r=await S.api.report({period,end})}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 f.metaEl.textContent=shortDay(r.from)+' ~ '+shortDay(r.to)
 const move=n=>{S.sel.repEnd=n<0?addDays(r.from,-1):addDays(r.to,1);render()}
 const c=r.cur,p=r.prev||{},unitP=period==='month'?'달':'주'
 const delta=(a,b,unit='')=>a==null||b==null?h('span.note','지난 '+unitP+' 기록 없음'):
  h('span.note'+(a>b?'.up':a<b?'.down':''),(a===b?'지난 '+unitP+'와 같음':(a>b?'▲ ':'▼ ')+Math.abs(Math.round((a-b)*10)/10)+unit+' · 지난 '+unitP+' '+b+unit))
 const stat=(label,value,d)=>h('div.stat',h('span.meta',label),h('b',value),d)
 const rate=c.todoAll?Math.round(100*c.todoDone/c.todoAll):null
 const subjects=Object.entries(c.studyBy||{}).sort((a,b)=>b[1]-a[1]),maxS=Math.max(1,...subjects.map(x=>x[1]))
 const periodSeg=seg([['week','주간'],['month','월간']],period,v=>{S.sel.period=v;render()})
 periodSeg.style.cssText='flex:1;max-width:320px'
 const controls=h('div.head',periodSeg,h('div.btns',
  h('button.iconbtn',{type:'button','aria-label':'이전 기간',onclick:()=>move(-1)},ic('chevron_left')),
  h('button.iconbtn',{type:'button','aria-label':'다음 기간',onclick:()=>move(1),disabled:r.to>=todayYmd()},ic('chevron_right'))))
 swap(f.main,controls,h('div.cols.even',
  stagger(h('div.col',card(head('한눈에'),h('div.stats',
   stat('공부',c.study+'건',delta(c.study,p.study,'건')),
   stat('운동',c.workouts+'회 · '+c.workoutMin+'분',delta(c.workouts,p.workouts,'회')),
   stat('평균 수면',c.sleepAvg!=null?c.sleepAvg+'시간':'—',delta(c.sleepAvg,p.sleepAvg,'시간')),
   stat('할 일 완료',rate!=null?rate+'%':'—',h('span.note',c.todoDone+' / '+c.todoAll+'건')))),
   card(head('공부 과목별'),subjects.length?h('div.bars',...subjects.map(([s,n])=>h('div.barrow',h('span',s),meter(n/maxS),h('span',n+'건')))):h('p.body','공부 기록이 없어요')))),
  stagger(h('div.col',card(head('먹은 것과 몸'),h('div.stats',
   stat('하루 평균 칼로리',c.kcalAvg!=null?'약 '+num(c.kcalAvg)+' kcal':'—',h('span.note','기록한 날 '+c.kcalDays+'일')),
   stat('체중',c.weight?c.weight.last+' kg':'—',c.weight?h('span.note',(c.weight.diff>0?'+':'')+c.weight.diff+' kg'):h('span.note','기록 없음'))),
   h('p.note','칼로리는 식품DB 기준 추정값이에요. 기록하지 않은 끼니는 빠져요.'))))))
}

// ════════ 공부 · 몸 ════════
async function pageBody(){
 const f=frame({title:'공부 · 몸',segEl:recordSeg()}),stop=loading(f.main,'today'),id=S.gen
 try{await loadToday()}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 const m=S.model,st=m.study||{}
 f.metaEl.textContent=st.dday!=null?'수능 D-'+st.dday:''
 const left=h('div.col'),right=h('div.col')
 const lag=summary(m).delays
 left.append(card(head('밀린 강','계획 기준 추정'),lag.length?h('div.rows',...lag.map(([name,n])=>row({title:name,trail:h('span.tag'+(n?'.red':'.green'),n?n+'강 밀림':'정상')}))):h('p.body',st.lag?'밀린 강의가 없어요':'정보 없음')))
 const prog=(st.progress||[]).filter(x=>!x.done)
 left.append(card(head('강의 진도',prog.length+'개'),prog.length?h('div.rows',...prog.map(x=>h('div.row',h('span.txt',h('b',x.label),
   x.total?meter((x.current||0)/x.total):null,h('small',(x.current??'—')+' / '+(x.total??'—')+'강')),
   btn('+1강',async()=>{if(await ask(x.label+' 진도를 1강 올릴까요?',null,'올리기'))await mutate('act',{type:'lecture',row:x.row})},'small')))):h('p.body','진행 중인 강의가 없어요')))
 const rv=(m.reviewItems||[]).filter(x=>!x.done)
 left.append(card(head('복습',rv.length+'건'),rv.length?h('div.rows',...rv.map(x=>h('div.row',h('span.txt',h('b',x.label)),gradeBtns(x)))):h('p.body','오늘 복습할 항목이 없어요')))
 right.append(timerCard())
 const [kcal,kg]=nutrients(m,'kcal'),[pr,pg]=nutrients(m,'protein')
 right.append(card(head('몸'),h('div.stats',h('div.stat',h('span.meta','칼로리'),h('b',approx(kcal)),h('span.note',kg||'')),h('div.stat',h('span.meta','단백질'),h('b',approx(pr)),h('span.note',pg||''))),
  h('div.rows',row({lead:ic('monitor_weight'),title:'체중',trail:h('span.meta',summary(m).weight||'—')}),row({lead:ic('bedtime'),title:'수면',trail:h('span.meta',m.life?.sleep||'—')}),
   row({lead:ic('fitness_center'),title:'최근 운동',trail:h('span.meta',m.life?.exercise||m.life?.workout?.join(' · ')||'—')})),h('p.note','식품DB 기준 추정값')))
 swap(f.main,readonlyNote(f),h('div.cols',stagger(left),stagger(right)))
}
let tick
function timerCard(){
 const t=local.get('timer',null),subj=t?.subject||S.sel.timerSubj||'수학'
 const clock=h('div.clock',{role:'timer'},'0:00:00')
 clearInterval(tick)
 const draw=()=>{const s=Math.floor((Date.now()-t.start)/1000);clock.textContent=Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
 if(t){draw();tick=setInterval(()=>{if(!clock.isConnected)return clearInterval(tick);draw()},1000)}
 return card(head('공부 타이머',t?h('span.tag.blue',t.subject+' 공부 중'):''),
  h('div.chips',...['수학','국어','영어','탐구','기타'].map(s=>chip(s,s===subj,t?null:()=>{S.sel.timerSubj=s;render()}))),clock,
  t?btn('끝내고 기록',async()=>{
   const min=Math.round((Date.now()-t.start)/60000)
   local.set('timer',null)
   if(min<1){toast('1분이 안 돼서 기록하지 않았어요',{iconName:'timer'});return render()}
   const text=t.subject+' 공부 '+min+'분'
   if(await ask(text+'을 기록할까요?','새 입력으로 보내요. 대기에서 확정하면 들어가요.','보내기')){
    const item=await S.q.add(text);S.receipt={...item,label:'타이머 기록 · 보내는 중'};flush();toast(text+' 보냈어요',{iconName:'send'})}
   render()},'primary wide','stop'):
   btn('시작',()=>{local.set('timer',{subject:subj,start:Date.now()});render()},'primary wide','play_circle'),
  h('p.note','시작 시각은 기기에만 저장해요. 앱을 닫아도 이어서 재요.'))
}

// ════════ 찾기 ════════
const FILTERS=[['eat','외식'],['pharmacy','약국'],['mine','내 장소'],['all','전체']]
async function pageFind(){
 const f=frame({title:'찾기'}),id=S.gen
 const st=S.sel.find||(S.sel.find={q:S.api.mock?demo.query:'',filter:'eat',near:false,date:'',menu:'',rating:0,parking:false,order:'추천순',protein:false,picked:new Set(),cur:null,results:null})
 const again=()=>{st.results=null;render()}
 f.metaEl.replaceWith(h('a.btn.small',{href:'#places'},ic('location_on'),'내 장소 관리'))
 const field=h('input.field',{type:'search',value:st.q,placeholder:'동네와 메뉴, 약국, 내 장소','aria-label':'검색어',enterKeyHint:'search'})
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){st.q=field.value.trim();again()}}
 const t0=todayYmd(),dateLabel=!st.date?'영업일 전체':st.date===t0?'오늘 영업':st.date===addDays(t0,1)?'내일 영업':shortDay(st.date)+' 영업'
 const chipsRow=h('div.chips',
  st.filter==='eat'||st.filter==='all'?chip('내 주변',st.near,()=>{st.near=!st.near;again()},'near_me'):null,
  chip(dateLabel,!!st.date,dateSheet,'event'),
  st.filter==='eat'?[chip(st.menu||'메뉴',!!st.menu,menuSheet,'restaurant'),
   chip(st.rating?st.rating===0.5?'평가한 곳':'내 평점 '+st.rating+'+':'내 평점',!!st.rating,ratingSheet,'pets'),
   chip('주차',st.parking,()=>{st.parking=!st.parking;render()},'local_parking'),
   chip('고단백',st.protein,()=>{st.protein=!st.protein;render()}),
   chip(st.order,st.order!=='추천순',orderSheet,'sort')]:null)
 const top=card(h('div.searchbox',ic('search'),field),seg(FILTERS,st.filter,v=>{st.filter=v;st.cur=null;if(S.api.mock&&v!=='eat'&&st.q===demo.query)st.q='';again()}),chipsRow)
 function dateSheet(){
  const pick=d=>{st.date=d;closeSheet().then(again)}
  const inp=h('input.field',{type:'date',min:t0,value:st.date||t0,'aria-label':'날짜'})
  sheet('영업하는 날',h('p.body','고른 날 휴무인 가게는 빼고 보여줘요.'),btn('오늘',()=>pick(t0)),btn('내일',()=>pick(addDays(t0,1))),inp,btn('이 날짜로',()=>pick(inp.value),'primary'),btn('날짜 조건 없음',()=>pick(''),'ghost'))
 }
 function menuSheet(){sheet('메뉴',...cuisines.map(([name,list])=>h('div.stack',h('h3',name),h('div.chips',{style:'flex-wrap:wrap'},...list.map(x=>chip(x,st.menu===x,()=>{st.menu=st.menu===x?'':x;closeSheet().then(again)}))))))}
 function ratingSheet(){sheet('내 평점',...[[0,'전체'],[0.5,'평가한 곳'],[3.5,'3.5 이상'],[4,'4.0 이상'],[4.5,'4.5 이상']].map(([v,l])=>btn(l,()=>{st.rating=v;closeSheet().then(render)},st.rating===v?'primary':'')))}
 function orderSheet(){sheet('정렬',...['추천순','평점순','내 평점순','가까운순'].map(v=>btn(v,()=>{st.order=v;closeSheet().then(render)},st.order===v?'primary':'')))}
 const was=S.was,cached=!!st.results,listCol=(!cached&&keptList())||h('div.col.results'),detailCol=h('div.col.sticky')
 swap(f.main,top,h('div.cols.list',listCol,wide.matches?detailCol:null))
 if(!st.q&&!st.near&&!['mine','pharmacy'].includes(st.filter)){ready(listCol);listCol.replaceChildren(card(empty('search','지역과 메뉴를 입력하거나 내 주변을 눌러 주세요')));return}
 if(!st.results){
  if(!listCol.children.length)listCol.append(skeleton('list'))
  try{
   const coords=st.near||st.filter==='pharmacy'?await coordinates():{}
   const q=searchTerms(st.q||'',st.filter==='eat'?st.menu:'',st.near&&st.filter==='eat')
   st.results=await S.api.find({q,filter:st.filter,date:st.date||undefined,...coords})
  }catch(e){if(id!==S.gen)return;return problem(listCol,e,again)}
  if(id!==S.gen)return
 }
 const list=st.filter==='eat'?filtered(st.results.results.filter(x=>!st.protein||x.protein>=25),st):st.results.results
 ready(listCol)
 roll(f.h1,f.h1.textContent,({eat:'외식',pharmacy:'문 연 약국',mine:'내 장소',all:'검색 결과'})[st.filter]+' '+list.length+'곳')
 if(!list.length)return listCol.replaceChildren(card(empty('search_off','조건에 맞는 곳이 없어요',st.results.message||'필터를 하나 빼 보세요',
  btn('필터 지우기',()=>{Object.assign(st,{menu:'',rating:0,parking:false,protein:false,date:''});again()},'small'))))
 const cur=list.find(x=>x.id===st.cur)||list.find(x=>x.type!=='mine')||list[0]
 listCol.replaceChildren(...(st.results.message?[banner('grey','error',st.results.message)]:[]),(cached?stagger:fresh)(h('div.col',...list.map(x=>placeCard(x,x===cur&&wide.matches)))))
 if(wide.matches&&cur.type!=='mine')detailCol.append(placeDetail(cur))
 const n=st.picked.size
 if(n)listCol.append(card({class:'focus'},h('div.head',h('h2','후보 '+n+'곳 고름'),h('div.btns',btn('비우기',()=>{st.picked.clear();render()},'small ghost'),
  btn(n<2?'한 곳 더 고르세요':'한 곳 고르기',async()=>{
   if(n<2)return toast('후보를 두 곳 이상 골라 주세요',{iconName:'error'})
   const {pickId,items}=await S.api.eatPick({ids:[...st.picked]})
   sheet('한 곳을 골라 주세요',...items.map(x=>btn(x.name,()=>mealSheet(x,pickId))))},'small primary')))))
 if(cached)flow(listCol,was)
 function open(x){if(wide.matches){st.cur=x.id;render()}else sheet(x.name,placeDetail(x))}
 function placeCard(x,selected){
  if(x.type==='mine')return card({class:'tight'},row({lead:ic('location_on'),title:x.name,sub:x.sub}))
  const drive=[x.km!=null?x.km+' km':'',x.carMin!=null?'차 '+x.carMin+'분':'',x.walkMin!=null?'걸어서 '+x.walkMin+'분':''].filter(Boolean).join(' · ')
  if(x.type==='pharmacy')return card({class:'tight'+(selected?' focus':'')},row({lead:ic('local_pharmacy'),title:x.name,sub:[x.openNow?'지금 영업 중':'영업 확인 필요',x.until?'~'+x.until:'',drive].filter(Boolean).join(' · '),
   trail:x.openNow?h('span.tag.green','영업 중'):null,onclick:()=>open(x)}))
  const on=st.picked.has(x.id)
  const add=h('button.iconbtn',{type:'button','aria-pressed':String(on),'aria-label':x.name+(on?' 후보 빼기':' 후보 담기')},ic(on?'check':'add'))
  press(add,()=>{if(on)st.picked.delete(x.id);else if(st.picked.size>=10)return toast('후보는 10곳까지예요',{iconName:'error'});else st.picked.add(x.id);render()})
  const nut=x.kcal!=null?'약 '+num(x.kcal)+' kcal'+(x.protein!=null?' · 단백질 약 '+x.protein+'g':''):''
  const info=h('button.row',{type:'button',style:'border:0;padding:0;min-height:0'},h('span.ring',dishIcon(x.menu||x.tag||x.name)),
   h('span.txt',h('b',x.name),h('small',[x.area,x.tag].filter(Boolean).join(' · ')),h('small',[x.rating?.main!=null?'★ '+Number(x.rating.main).toFixed(1):'',x.mine!=null?'내 평점 '+Number(x.mine).toFixed(1):'',drive].filter(Boolean).join(' · ')),nut?h('small',nut):null))
  press(info,()=>open(x))
  return card({class:'tight'+(selected?' focus':'')},h('div.head',info,add))
 }
}
function placeDetail(x){
 const links=(x.links||[]).map(l=>({t:l.t,u:mapUrl(l.u)})).filter(l=>l.u)
 const linkBtns=links.map(l=>h('a.btn.wide',{href:l.u,target:'_blank',rel:'noopener noreferrer'},ic('directions'),l.t))
 const park=parkingState(x.parking)
 if(x.type==='pharmacy')return card(head(x.name,x.openNow?h('span.tag.green','영업 중'):h('span.tag','확인 필요')),
  h('p.body',[x.until?'~'+x.until+'까지':'',x.walkMin!=null?'걸어서 '+x.walkMin+'분':'',x.km!=null?x.km+' km':''].filter(Boolean).join(' · ')),
  h('div.btns',...linkBtns,x.phone?h('a.btn',{href:'tel:'+x.phone.replace(/[^\d+]/g,'')},'전화'):null))
 return card(h('div.head',h('h2',x.name),h('span.disabled',{'aria-disabled':'true','aria-label':'찜 준비 중'},h('span.iconbtn',ic('bookmark')))),
  h('p.meta',[x.area,x.tag].filter(Boolean).join(' · ')),
  h('div.chips',x.rating?.main!=null?h('span.tag','★ '+Number(x.rating.main).toFixed(1)):null,x.mine!=null?h('span.tag.blue','내 평점 '+Number(x.mine).toFixed(1)):null,
   x.visits?h('span.tag','방문 '+x.visits+'회'):null,park==='yes'?h('span.tag.green',x.parking||'주차 가능'):park==='no'?h('span.tag.red','주차 불가'):null),
  x.menu?h('div.stat',h('span.meta','대표 메뉴'),h('b',x.menu),x.kcal!=null?h('span.body','약 '+num(x.kcal)+' kcal'+(x.protein!=null?' · 단백질 약 '+x.protein+'g':'')):null,h('span.note','식품DB 기준 추정값')):null,
  linkBtns.length?h('div.btns',...linkBtns):null,
  btn('일정에 담기',()=>mealSheet(x,null),'primary','calendar_month'),
  h('div.row.disabled',{'aria-disabled':'true'},ic('check_circle'),h('span.txt',h('b','방문 기록 남기기')),h('span.soon','준비 중')),
  h('div.row.disabled',{'aria-disabled':'true'},ic('bookmark'),h('span.txt',h('b','찜하기')),h('span.soon','준비 중')))
}
function mealSheet(x,pickId){
 const rid=crypto.randomUUID(),now=stamp(),noon=now.slice(11,16)<'12:30'
 const date=h('input.field',{type:'date',min:now.slice(0,10),value:noon?now.slice(0,10):addDays(now.slice(0,10),1),'aria-label':'날짜'})
 const time=h('input.field',{type:'time',value:'12:30','aria-label':'시각'})
 const meal=h('select.field',{'aria-label':'끼니'},...['아침','점심','저녁','간식','야식','브런치'].map(n=>h('option',n)));meal.value='점심'
 sheet(x.name+' 일정',date,time,meal,h('p.note','대기에서 확정하면 일정에 들어가요.'),btn('일정 초안 만들기',async()=>{
  if(!date.value||!time.value||date.value+' '+time.value<=stamp().slice(0,16))return toast('앞으로의 날짜와 시각을 골라 주세요',{iconName:'error'})
  const r=await S.api.eatFinal({rid,id:x.id,pickId:pickId||undefined,date:date.value,time:time.value,meal:meal.value})
  await closeSheet()
  if(r.draft){S.sel.find?.picked.clear();toast('외식 초안을 만들었어요',{iconName:'calendar_month'});location.hash='inbox'}
  else toast(r.message||'대기에서 확인해 주세요')},'primary'))
}
async function coordinates(){
 if(S.api.mock)return {}
 if(!navigator.geolocation)throw Error('이 기기에서는 위치를 쓸 수 없어요')
 return new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lng:p.coords.longitude}),()=>rej(Error('위치 권한과 연결을 확인해 주세요')),{timeout:10000}))
}

// ════════ 장소 ════════
async function pagePlaces(){
 const f=frame({title:'장소'}),stop=loading(f.main,'list'),id=S.gen
 let places
 try{({places}=await S.api.places())}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 f.metaEl.textContent='등록 '+places.length+'곳'
 const st=S.sel.place||(S.sel.place={choice:S.api.mock?demo.address:null,alias:S.api.mock?demo.alias:'',mode:'car',results:null})
 const mine=card(head('등록한 장소',places.length+'곳'),places.length?h('div.rows',...places.map(p=>h('div.row',ic('location_on'),h('span.txt',h('b',p.alias),h('small',p.name)),
  seg([['car','차'],['walk','도보']],p.mode||'car',v=>mutate('placeMode',{alias:p.alias,mode:v},{render:false})),
  h('button.iconbtn',{type:'button','aria-label':p.alias+' 지우기',onclick:async()=>{if(await ask(p.alias+' 등록을 지울까요?','장소 탭에는 삭제로 표시만 해요.','지우기',true))await mutate('placeRemove',{alias:p.alias})}},ic('delete'))))):
  empty('location_on','등록한 장소가 없어요','집, 학원, 헬스장을 등록하면 출발 시각을 계산해요'))
 const q=h('input.field',{type:'search',placeholder:'장소 이름이나 주소','aria-label':'장소 검색',enterKeyHint:'search'})
 const results=h('div.stack'),sel=h('b',st.choice?.name||'아직 고르지 않음')
 const search=async()=>{const v=q.value.trim();if(!v)return q.focus();st.results=(await S.api.placeSearch({q:v})).results;drawResults()}
 q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)search().catch(fail)}
 function drawResults(){
  results.replaceChildren(...(st.results||[]).map(x=>{const b=h('button.radio',{type:'button','aria-pressed':String(st.choice?.id===x.id)},ic(x.type==='address'?'home':'location_on'),h('span.txt',h('b',x.name),x.addr?h('small',x.addr):null))
   press(b,()=>{st.choice=x;sel.textContent=x.name;for(const y of results.children)y.setAttribute('aria-pressed',String(y===b))});return b}))
  if(st.results&&!st.results.length)results.append(h('p.body','찾은 곳이 없어요'))
 }
 const alias=h('input.field',{value:st.alias,maxLength:12,placeholder:'부르는 이름 (예: 헬스장)','aria-label':'부르는 이름'})
 const names=h('div.chips',...['집','학원','학교','헬스장','회사'].map(n=>chip(n,st.alias===n,()=>{st.alias=alias.value=n;for(const c of names.children)c.setAttribute('aria-pressed',String(c.textContent===n))})))
 alias.oninput=()=>st.alias=alias.value
 const add=card(head('장소 추가'),h('div.searchbox',ic('search'),q),h('div.btns',btn('검색',search,'wide'),btn('현재 위치로',async()=>{st.results=(await S.api.placeHere(await coordinates())).results;drawResults()},'wide','my_location')),
  results,h('div.stat',h('span.meta','고른 곳'),sel),alias,names,
  h('p.meta','이동 수단'),seg([['car','차'],['walk','도보']],st.mode,v=>{st.mode=v}),
  btn('저장',async()=>{
   const a=alias.value.replace(/\s/g,'')
   if(!st.choice||!a)return toast('장소와 부르는 이름을 정해 주세요',{iconName:'error'})
   if(places.some(p=>p.alias===a)&&!await ask(a+' 장소를 바꿀까요?','예전 장소는 바뀜으로 표시해요.','바꾸기'))return
   await mutate('placeSave',{id:st.choice.id,alias:a,mode:st.mode},{after:()=>{S.sel.place=null}})},'primary'),
  h('p.note','지도에서 고르기는 외부 지도를 불러와야 해서 넣지 않았어요. 검색이나 현재 위치로 골라 주세요.'))
 swap(f.main,h('div.cols.even',h('div.col',mine),h('div.col',add)))
 drawResults()
}

// ════════ 상태 ════════
async function pageStatus(){
 const f=frame({title:'바미 상태'}),stop=loading(f.main,'status'),id=S.gen
 let r
 try{r=await S.api.status();S.status=r}catch(e){stop();return problem(f.main,e)}
 stop();if(id!==S.gen)return
 f.metaEl.replaceWith(btn('새로 고침',render,'small','refresh'))
 const n=(await S.q.list()).length,ratio=r.aiLimit?r.aiToday/r.aiLimit:0,bad=r.keys.filter(k=>!k.ok).length
 const left=h('div.col',
  card(head('처리',r.lastProcessed?'마지막 '+r.lastProcessed.slice(5,16):'처리 기록 없음'),h('div.stats',h('div.stat',h('span.meta','대기'),h('b',r.waiting+'건')),h('div.stat',h('span.meta','확인할 초안'),h('b',r.drafts+'건')))),
  card({class:ratio>=1?'soft-warn':''},head('오늘 AI 사용',r.aiToday+' / '+r.aiLimit),meter(ratio,ratio>=1?'red':ratio>.8?'warn':''),h('p.note',ratio>=1?'한도를 다 써서 규칙으로 읽을 수 있는 입력만 처리해요. 내일 0시에 풀려요.':'하루 한도를 넘으면 규칙으로만 처리해요.')),
  card(head('이 기기'),h('div.rows',row({lead:ic('cloud'),title:'보관 중인 입력',trail:h('span.meta',n+'건')}),row({lead:ic('today'),title:'저장된 오늘',trail:h('span.meta',S.todayAt?S.todayAt.slice(5,16):'없음')}),
   row({lead:ic('settings'),title:S.api.mock?'예시 데이터 (실제 아님)':'이 기기 등록됨',onclick:()=>location.hash='settings'}))))
 const right=h('div.col',
  card(head('연결',bad?bad+'건 확인 필요':'모두 정상'),h('div.rows',...r.keys.map(k=>row({lead:h('span.check'+(k.ok?'.on':''),ic(k.ok?'check_circle':'error')),title:k.name,
   sub:[k.ok?'연결됨':'확인 필요',k.lastError?'최근 오류 '+[k.lastError,k.at].filter(Boolean).join(' · '):''].filter(Boolean).join(' · ')})))),
  card(head('처리 실패',r.failures.length+'건'),r.failures.length?h('div.rows',...r.failures.map(x=>row({title:'"'+x.text+'"',sub:ampm(x.at)+' · '+(x.why||''),trail:btn('다시',()=>mutate('retry',{rid:x.rid}),'small')}))):h('p.body','실패한 입력이 없어요')))
 swap(f.main,h('div.cols.even',stagger(left),stagger(right)))
}

// ════════ 설정 (+ 기억) ════════
async function pageSettings(){
 const f=frame({title:'설정'}),id=S.gen
 const left=h('div.col',skeleton('status')),right=h('div.col')
 swap(f.main,h('div.cols.even',left,right))
 if(S.api.mock){
  const c=S.config,save=()=>{try{localStorage.setItem('demo-settings',JSON.stringify(c))}catch{};S.api=client(null,c);rebuildQueue();S.authError=false}
  const delays=[undefined,1000,2000,3000]
  right.append(card(head('예시 데이터','실제 데이터 아님'),h('div.rows',
   toggleSwitch('오프라인 흉내',!!c.offline,v=>{c.offline=v;save()}),
   toggleSwitch('등록 풀림 흉내',!!c.unauthorized,v=>{c.unauthorized=v;save();if(v)render()}),
   row({title:'응답 지연',trail:btn(c.delay?c.delay/1000+'초':'1~3초',()=>{c.delay=delays[(delays.indexOf(c.delay)+1)%4];save();render()},'small')}),
   row({title:'실패율',trail:btn((c.fail||0)*100+'%',()=>{c.fail=({0:.5,.5:1,1:0})[c.fail||0];save();render()},'small')})),
   h('p.note','새로 고치면 예시 서버 데이터는 처음으로 돌아가요.')))
 }
 right.append(card(head('연결'),h('div.rows',row({lead:ic('link'),title:'기기 등록 방법',onclick:()=>location.hash='connect'}),row({lead:ic('monitoring'),title:'바미 상태',onclick:()=>location.hash='status'}),
  S.api.mock?null:row({lead:ic('link_off'),title:'이 기기 등록 해제',sub:'보내지 않은 입력은 남아요',onclick:async()=>{
   if(!await ask('이 기기 등록을 해제할까요?','등록 정보와 저장된 오늘을 지워요. 보내지 않은 입력은 남아요.','해제',true))return
   clearTimeout(S.retryTimer);await unregister(S.session);history.replaceState(null,'',location.pathname+'#connect');location.reload()}})),
  h('p.note','외부 글꼴·지도·분석 도구를 불러오지 않아요.')))
 let s,places=[]
 try{[s,places]=await Promise.all([S.api.settings().then(r=>r.settings),S.api.places().then(r=>r.places).catch(()=>[])])}catch(e){if(id!==S.gen)return;return problem(left,e)}
 if(id!==S.gen)return
 const save=k=>async v=>{const r=await S.api.settings({set:{[k]:v}});toast(r.message||'저장했어요')}
 const prog=S.model?.study?.progress||[]
 left.replaceChildren(card(head('바미 설정','서버에 저장'),h('div.rows',
  toggleSwitch('복습 자동 만들기',s.review,save('review'),'수학 공부를 기록하면 복습 일정을 만들어요'),
  toggleSwitch('출발 알림',s.trip,save('trip'),'장소가 있는 일정이면 출발 시각을 계산해 알려줘요'),
  toggleSwitch('기본 이동 수단 도보',s.walk,save('walk'),'장소마다 정하지 않았을 때 걸어서 계산해요'))),
  card(head('바미가 기억하는 것'),h('div.rows',
   row({lead:ic('location_on'),title:'장소 '+places.length+'곳',sub:places.slice(0,4).map(p=>p.alias).join(', ')||'없음',onclick:()=>location.hash='places'}),
   row({lead:ic('school'),title:'강의 진도 '+prog.length+'개',sub:prog.slice(0,3).map(p=>p.label).join(', ')||'오늘 화면을 한 번 열면 보여요',onclick:()=>location.hash='body'})),
   h('p.note','습관 추천 같은 기능은 아직 없어요.')))
}

// ════════ 초기 연결 ════════
function pageConnect(){
 const f=frame({title:'바미 연결'})
 const state=S.authError?'expired':S.mode==='live'?'ok':'none'
 const states=card(head('등록 링크로 연결'),h('ol.steps',h('li','컴퓨터에서 바미 편집기의 등록 링크 만들기(siteLink)를 실행해요'),h('li','이 아이폰에서 그 링크를 한 번 열어요'),h('li','자동으로 연결돼요')),
  h('p.note','링크는 한 번만 쓰고, 채팅이나 캡처에 남기지 마세요.'),
  state==='none'?banner('grey','link_off','아직 등록 안 됨 · 지금은 예시 데이터예요'):null,
  state==='ok'?h('div.stack',banner('grey','check_circle','이 기기가 등록됐어요'),btn('바미 시작하기',()=>location.hash='today','primary')):null,
  state==='expired'?h('div.stack',banner('err','key_off','링크가 만료됐거나 이미 쓰였어요. 보내지 않은 입력은 기기에 남아 있어요.'),btn('다시 확인',()=>{S.authError=false;render()},'primary')):null)
 swap(f.main,h('div.cols.even',h('div.col',states),h('div.col',
  card(head('권한을 거절해도 쓸 수 있어요'),h('div.rows',row({lead:ic('mic'),title:'마이크 거절',sub:'글자로 입력하면 돼요'}),row({lead:ic('my_location'),title:'위치 거절',sub:'장소는 검색으로 등록할 수 있어요'}))),
  card(head('시리 단축어'),h('p.body','시리 단축어는 지금처럼 따로 써요. 이 화면의 등록과는 상관없어요.')),
  state==='none'?btn('예시 데이터로 둘러보기',()=>location.hash='today','wide'):null)))
}

// ── 대기열·전송 ──
async function flush(){
 clearTimeout(S.retryTimer)
 if(!S.q||!online()||S.authError)return
 try{await S.q.flush();if((await S.q.list()).length)S.retryTimer=setTimeout(flush,15000)}
 catch(e){fail(e);if(!S.authError&&e.code!=='version')S.retryTimer=setTimeout(flush,15000)}
 finally{S.redrawInput?.()}
}
async function updateInbox(){
 try{S.rows=(await S.api.inbox()).items}catch(e){if(e.code==='unauthorized')throw e;return}
 const n=S.rows.filter(pending).length,t=$('.tab[href="#inbox"]')
 if(t){t.querySelector('.count')?.remove();if(n)t.append(h('span.count',n))}
 S.redrawInput?.()
}
function rebuildQueue(){
 S.q=queue(S.mode,S.api,async(r,item)=>{
  if(S.receipt?.rid===item.rid)Object.assign(S.receipt,{complete:true,draft:!!r.draft,label:r.draft?'초안 · 대기에서 확인':r.failed?'처리 실패':clean(String(r.message||'처리 완료').split('\n')[0])})
  await updateInbox()
  if(r.draft&&S.route!=='input')toast('확인할 초안이 생겼어요',{iconName:'inbox'})
 },S.session)
}

// ── 화면 고르기 ──
const PAGES={today:pageToday,calendar:pageCalendar,input:pageInput,inbox:pageInbox,records:pageRecords,report:pageReport,body:pageBody,find:pageFind,places:pagePlaces,status:pageStatus,settings:pageSettings,connect:pageConnect}
async function render(){
 const id=++S.gen
 const want=location.hash.slice(1)
 S.route=Object.hasOwn(PAGES,want)?want:'today'
 S.redrawInput=null
 if(sheetOpen())await closeSheet()
 if(S.authError)S.route='connect'
 try{await PAGES[S.route]()}catch(e){if(id===S.gen)problem($('main')||app,e)}
 if(id!==S.gen)return
 if(!S.rows.length&&online()&&S.route!=='inbox'&&!S.authError)updateInbox().catch(fail)
 if(S.route==='input'&&!S.status&&online())S.api.status().then(r=>{S.status=r;if(r.aiLimit&&r.aiToday>=r.aiLimit&&S.route==='input')render()}).catch(()=>{})
}
async function start(){
 const preview=new URLSearchParams(location.search).get('mock')==='1'
 const auth=registration(location.href,path=>history.replaceState(null,'',path))
 await open()
 if(auth&&!preview)await register(auth,approveTransfer)
 const stored=await get('auth')
 S.mode=stored&&!preview?'live':'demo'
 if(S.mode==='demo'){try{S.config=JSON.parse(localStorage.getItem('demo-settings')||'{}')||{}}catch{S.config={}}}
 S.session=S.mode==='live'?stored:null
 S.api=client(S.session,S.session?{checkRegistration}:S.config)
 rebuildQueue()
 window.addEventListener('hashchange',async()=>{
  let next
  try{next=registration(location.href,path=>history.replaceState(null,'',path))}catch{S.authError=true;return render()}
  if(!next||preview){scrollTo({top:0});return render()}
  clearTimeout(S.retryTimer);S.authError=true
  try{await register(next,approveTransfer);location.reload()}catch{render()}
 })
 for(const evt of ['online','offline'])window.addEventListener(evt,()=>{render();flush()})
 window.addEventListener('pageshow',flush)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush()})
 wide.addEventListener('change',()=>{if(['inbox','find'].includes(S.route))render()})
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
 if(!location.hash&&S.mode==='demo'&&!preview&&!local.get('seen-connect',false)){local.set('seen-connect',true);history.replaceState(null,'','#connect')}
 await render();flush()
}
function approveTransfer(count){
 return confirm('이전 등록의 보내지 않은 입력이 '+count+'건 있어요. 같은 바미가 맞으면 새 등록으로 보낼까요? 취소하면 등록을 바꾸지 않고 입력을 보관해요.')
}
start().catch(()=>{app.replaceChildren(h('main',card({class:'soft-err'},h('h2','기기 저장 상태를 확인해 주세요'),h('p.body','다시 등록이 필요할 수 있어요.'),btn('다시 시도',()=>location.reload(),'primary'))))})
