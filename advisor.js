import {briefing,dayNumber} from './planner.js'
import {list,kst,minute,clock,calendarFacts,conflicts,planDay} from './day-plan.js'

const label=x=>String(x.label||x.title||'')
// Only explicitly enabled routines can produce a forecast.
function routineHint(model,options,t,facts){
 const history=list(options.history),day=model.day.ymd,base=dayNumber(day)
 const already=[...facts.events.filter(x=>x.s>=0&&x.s<1440).map(x=>x.title),
  ...list(model.todos).map(label),...list(model.plan).map(label),...list(model.timeline).map(x=>x.name)]
 for(const pref of list(options.routines)){
  const {title,kind}=pref
  if(!title||!['workout','study','todo'].includes(kind)||pref.enabled!==true)continue
  if(already.some(text=>text?.includes(title))||history.some(r=>r.date===day&&!r.deleted&&r.kind===kind&&r.title===title))continue
  const samples=new Map()
  for(const r of history){
   if(r.kind!==kind||r.title!==title||r.done!==true||r.confirmed!==true||r.deleted)continue
   const start=minute(r.time)
   if(start==null)continue
   let age
   try{age=base-dayNumber(r.date)}catch{continue}
   if([7,14,21,28].includes(age))samples.set(age,start)
  }
  if(samples.size<3)continue
  const times=[...samples.values()].sort((a,b)=>a-b)
  if(times.at(-1)-times[0]>60||t<times[0]-90||t>times.at(-1))continue
  return {title,kind,count:times.length}
 }
}
const firstOf=(items,name)=>items.length===1?label(items[0]):label(items[0])+' 외 '+(items.length-1)+name
const emptyPlan=()=>({slots:[],remaining:[],reasons:[]})

// Caller supplies the instant, preferences and optional local feedback. No network or storage.
export function advise(model,options={}){
 const {now=Date.now(),cached=false,feedback=[],limit=3}=options
 const {date,time}=kst(now)
 const t=minute(time)
 const ms=now instanceof Date?now.getTime():now
 const phase=t<300?'rest':t<720?'morning':t<1260?'day':'night'
 const result={date,time,phase,refresh:false,cards:[],plan:emptyPlan(),suppressed:0}
 if(cached||model?.day?.ymd!==date||options.fetchedAt!=null&&(!Number.isFinite(options.fetchedAt)||options.fetchedAt>ms||ms-options.fetchedAt>10*60000)){
  result.refresh=true
  result.plan.reasons.push('snapshot')
  return result
 }
 const snapshot=briefing(model)
 const facts=calendarFacts(model)
 const cards=[]
 const add=(kind,key,priority,title,reason,next,level='확인됨',extra={})=>{
  const id=JSON.stringify([date,kind,key])
  if(cards.some(x=>x.id===id))return
  cards.push({id,kind,priority,title,reason,next,level,...extra})
 }
 const active=facts.events.filter(x=>x.s<t&&x.e!=null&&x.e>t)
 result.ongoing=active.map(x=>({title:x.title,end:clock(x.e),remaining:x.e-t}))
 const ordered=facts.events.filter(x=>x.s>=t&&(x.s<1440||x.depart!=null&&x.depart<1440))
 const next=ordered[0]
 if(next)result.next={title:next.title,at:clock(next.s),inMinutes:next.s-t}
 if(!next&&Number.isFinite(model.next?.start)&&model.next.start>=ms&&model.next.label){
  const start=kst(model.next.start)
  result.next={title:model.next.label,at:start.date+' '+start.time,inMinutes:Math.ceil((model.next.start-ms)/60000)}
 }
 for(const x of ordered){
  if(x.depart==null||x.depart-t>60||x.s<=t)continue
  const delta=x.depart-t
  add('departure',[x.key,x.depart],delta<=10?110:92,
   delta<0?x.title+' 출발 시각이 지났어요':delta===0?x.title+' 출발 시각이에요':delta+'분 뒤 '+x.title+' 출발',
   '등록된 출발 '+clock(x.depart)+' · 시작 '+clock(x.s),'이동 준비를 확인해요')
 }
 for(const {a,b,from,to,travel} of conflicts(facts.events,t)){
  add('conflict',[a.key,b.key,from,to],from-t<=60?105:88,
   a.title+' · '+b.title+(travel?' 이동 시간과 겹쳐요':' 일정이 겹쳐요'),
   clock(from)+'~'+clock(to)+' 중복',travel?'출발 시각을 확인해요':'어느 일정을 조정할지 골라요')
 }
 if(next&&next.s-t<=30&&!cards.some(c=>c.kind==='departure'||c.kind==='conflict'&&c.priority>100)){
  add('soon',next.key,96,next.title+(next.s===t?' 시작 시각이에요':' 시작까지 '+(next.s-t)+'분'),
   '등록된 시작 '+clock(next.s),'다음 일정을 확인해요')
 }
 result.plan=planDay(model,t,facts,options)
 for(const warning of list(model.warnings)){
  if(typeof warning==='string'&&warning.trim())add('warning',warning,86,warning,'바미 처리 기록','입력 결과를 확인해요')
 }
 const overdue=snapshot.tasks.filter(x=>x.late&&!x.done&&label(x))
 if(overdue.length)add('overdue',overdue.map(x=>x.row??label(x)),80,
  '기한이 지난 할 일 '+overdue.length+'건',firstOf(overdue,'건'),'완료 여부와 기한을 확인해요')
 const reviewLate=model.study?.reviewsLate
 const reviews=snapshot.reviews
 if(reviews.length||Number.isInteger(reviewLate)&&reviewLate>0){
  const late=Number.isInteger(reviewLate)&&reviewLate>0
  add('review',[reviews.map(x=>x.row??label(x)),late?reviewLate:0],late?77:58,
   late?'밀린 복습 '+reviewLate+'건':'오늘 복습 '+reviews.length+'건',
   late?'기한이 지난 복습이 남아 있어요':firstOf(reviews,'건'),'복습 목록을 확인해요')
 }
 const noSpace=result.plan.remaining.filter(x=>x.reason==='no-window')
 if(noSpace.length)add('capacity',noSpace.map(x=>x.key),74,
  '시간을 다시 정할 계획 '+noSpace.length+'건',
  noSpace[0].label+'에 필요한 '+noSpace[0].minutes+'분을 지정한 시간대에 확보하기 어려워요',
  '분량을 줄이거나 다른 시간을 골라요','제안')
 const slot=result.plan.slots.find(x=>x.s===t)||result.plan.slots.find(x=>x.moved)||result.plan.slots[0]
 if(slot){
  const basis=slot.source==='history'?'최근 28일 중 확인한 '+slot.samples+'일의 중앙값':'지정한 소요 시간'
  add('study',[slot.key],slot.moved?73:60,
   slot.label+' · '+slot.start+'~'+slot.end,
   basis+' '+slot.minutes+'분',
   slot.moved?'대체 시간으로 옮길지 검토해요':'이 시간에 진행할지 검토해요','제안',
   {draft:{date,key:slot.key,start:slot.start,end:slot.end}})
 }
 const routine=routineHint(model,options,t,facts)
 if(routine)add('routine',[routine.kind,routine.title],61,
  routine.title+'도 오늘 챙길까요?',
  '지난 4주 같은 요일 중 '+routine.count+'번 비슷한 시각에 기록했어요',
  '필요하면 오늘 계획에 추가해요','추정')
 const lag=list(model.study?.lag).filter(x=>x.lag>0&&x.course).sort((a,b)=>b.lag-a.lag)[0]
 if(lag&&!slot&&!noSpace.length)add('lag',[lag.course,lag.lag],55,
  lag.course+' 진도 점검','계획 기준 약 '+lag.lag+'강 차이','남은 강의와 기한을 확인해요','추정')
 if(phase==='night'&&snapshot.tasks.length>overdue.length){
  add('wrap',snapshot.tasks.map(x=>x.row??label(x)),70,
   '남은 할 일 '+snapshot.tasks.length+'건',firstOf(snapshot.tasks,'건'),
   '내일로 넘길 항목만 골라요','제안')
 }
 if(phase==='night'){
  const tomorrow=facts.events.find(x=>x.s>=1440&&x.s<2880)
  if(tomorrow)add('tomorrow',tomorrow.key,65,'내일 첫 일정 · '+tomorrow.title,
   clock(tomorrow.s)+' 시작','준비할 것이 있는지 확인해요')
 }
 // Preserve server wording while avoiding a second card for the same signal.
 for(const text of list(model.suggest)){
  if(typeof text!=='string'||!text.trim()||overdue.length&&text.includes('기한 지난 할 일')||
   reviewLate>0&&text.includes('밀린 복습'))continue
  add('server',text,50,text,'오늘 요약에 포함된 제안','내용을 확인해요','제안')
 }
 const visible=cards.filter(card=>{
  if(phase==='rest'&&card.priority<90)return false
  return !list(feedback).some(f=>f.id===card.id&&(f.dismissed||f.until>ms))
 }).sort((a,b)=>b.priority-a.priority)
 result.cards=visible.slice(0,Number.isInteger(limit)?Math.min(10,Math.max(0,limit)):3)
 result.suppressed=cards.length-result.cards.length
 return result
}

// Feedback is local to a suggestion for one calendar day. It never completes a task.
export function respond(card,decision,now=Date.now()){
 if(!card?.id)throw TypeError('card')
 const ms=now instanceof Date?now.getTime():now
 kst(ms)
 if(decision==='later')return {id:card.id,until:ms+15*60000}
 if(decision==='dismiss')return {id:card.id,dismissed:true}
 if(decision==='draft'&&card.draft){
  const {date,time}=kst(ms)
  if(date!==card.draft.date||minute(time)>minute(card.draft.start))throw RangeError('refresh plan')
  return structuredClone(card.draft)
 }
 throw RangeError('decision')
}
