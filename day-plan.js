// Korean calendar days. Intervals are half-open and relative to the model day.
import {dayNumber} from './planner.js'

export const list=value=>Array.isArray(value)?value.filter(Boolean):[]
const DAY=1440
export function minute(value){
 const m=typeof value==='string'&&/^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value)
 return m?Number(m[1])*60+Number(m[2]):null
}
export function kst(now){
 const ms=now instanceof Date?now.getTime():now
 if(!Number.isFinite(ms))throw TypeError('now must be an instant')
 const iso=new Date(ms+9*3600000).toISOString()
 return {date:iso.slice(0,10),time:iso.slice(11,16)}
}
export function clock(t){
 const m=((t%DAY)+DAY)%DAY
 const hm=[Math.floor(m/60),m%60].map(x=>String(x).padStart(2,'0')).join(':')
 return (t>=DAY?'내일 ':t<0?'어제 ':'')+hm
}
export function calendarFacts(model){
 const events=[],seen=new Set(),issues=new Set()
 const base=dayNumber(model.day.ymd)
 for(const [name,offset] of [['today',0],['tomorrow',1]]){
  const entries=model.events?.[name]
  if(!Array.isArray(entries)){
   if(!offset)issues.add('calendar')
   continue
  }
  for(const item of entries){
   if(item?.allDay)continue
   const start=minute(item?.time),end=minute(item?.end)
   if(start==null){if(!offset)issues.add('time');continue}
   let day=offset
   if(item.date){
    try{day=dayNumber(item.date)-base}catch{issues.add('date');continue}
   }
   if(day < -1||day>1){issues.add('date');continue}
   const s=start+day*DAY
   const title=String(item.title||'일정')
   const key=JSON.stringify([item.id||title,s])
   if(seen.has(key))continue
   seen.add(key)
   const e=end==null||start===end?null:day*DAY+end+(end<start?DAY:0)
   if(e==null&&day<=0)issues.add('end')
   const travel=minute(item.trip?.depart??item.depart)
   const depart=travel==null?null:day*DAY+travel-(travel>start?DAY:0)
   events.push({s,e,depart,key,title})
  }
 }
 events.sort((a,b)=>a.s-b.s)
 return {events,issues:[...issues]}
}

export function conflicts(events,now){
 const pairs=[]
 for(const [i,a] of events.entries()){
  if(a.e==null||a.e<=now||a.s>=DAY)continue
  for(const b of events.slice(i+1)){
   const start=b.depart??b.s
   if(start>=a.e||b.e==null||b.e<=now||start>=DAY)continue
   const travel=b.s>=a.e
   const from=Math.max(a.s,travel?start:b.s),to=Math.min(a.e,b.e)
   if(from<to&&to>now)pairs.push({a,b,from,to,travel})
  }
 }
 return pairs
}

// Only offer time inside a matching study block or a user-provided flexible window.
function subtract(available,busy){
 let out=[available]
 for(const [s,e] of busy){
  out=out.flatMap(([lo,hi])=>s>=hi||e<=lo?[[lo,hi]]:
   [[lo,s],[e,hi]].filter(([a,b])=>a<b))
 }
 return out
}
function interval(row){
 const s=minute(row.s),end=minute(row.e)
 if(s===null||end===null||s===end)return null
 return [s,end<s?end+DAY:end]
}
const studyBlocks=new Set(['read','kor','eng','tam','math','words'])
function windows(model,now,flex){
 const blocks=[],extras=[]
 let stop=DAY,uncertain=false
 for(const row of list(model.timeline)){
  if(row.ev||row.block==='event'){
   // A timeline marker without an actual event has no trustworthy end.
   if(!list(model.events?.today).some(e=>!e.allDay&&minute(e.time)!=null&&minute(e.time)===minute(row.s)&&e.title===row.name))uncertain=true
   continue
  }
  if(row.block==='sleep'){
   const sleep=minute(row.s)
   if(sleep==null)uncertain=true
   else if(sleep>=300)stop=Math.min(stop,sleep)
   continue
  }
  const span=interval(row)
  if(!span){uncertain=true;continue}
  // The server treats times before 05:00 as the end of the previous routine.
  if(span[0]<300){
   if(span[1]>300)uncertain=true
   continue
  }
  blocks.push({span,block:row.block})
 }
 for(const row of list(flex)){
  const span=interval(row)
  if(span&&span[0]>=300&&span[1]<=DAY)extras.push({span,flex:true})
 }
 return {blocks,extras,stop,uncertain:uncertain||now<300}
}
function duration(plan,history,base,minutesByKey){
 const fixed=minutesByKey[plan.key]??plan.minutes
 if(Number.isInteger(fixed)&&fixed>0&&fixed<=DAY)return {minutes:fixed,source:'provided'}
 const days=new Map()
 for(const r of history){
  if(r.kind!=='study'||r.planKey!==plan.key||r.done!==true||r.confirmed!==true||r.deleted)continue
  if(!Number.isInteger(r.minutes)||r.minutes<1||r.minutes>DAY)continue
  if((r.count??0)!==(plan.count??0))continue
  let age
  try{age=base-dayNumber(r.date)}catch{continue}
  if(age>=1&&age<=28)days.set(r.date,r.minutes)
 }
 if(days.size<3)return null
 const values=[...days.values()].sort((a,b)=>a-b)
 const n=Math.floor(values.length/2)
 return {minutes:Math.ceil((values[n]+values[values.length-1-n])/2),source:'history',samples:days.size}
}
export function planDay(model,now,facts,{flex=[],history=[],minutesByKey={}}={}){
 const {blocks,extras,stop,uncertain}=windows(model,now,flex)
 const reasons=[...facts.issues]
 if(uncertain)reasons.push('timeline')
 const busy=facts.events.map(x=>[x.depart??x.s,x.e??DAY])
 const slots=[],remaining=[],seen=new Set()
 const priorities=list(model.plan).filter(p=>p.key&&p.label&&!p.done)
  .sort((a,b)=>Number(!!b.late)-Number(!!a.late))
 for(const plan of priorities){
  const {key,label,block}=plan
  if(seen.has(key))continue
  seen.add(key)
  const estimate=duration(plan,list(history),dayNumber(model.day.ymd),minutesByKey)
  if(reasons.length||!estimate){
   remaining.push({key,label,reason:reasons.length?'unverified':'duration'})
   continue
  }
  const matching=blocks.filter(b=>studyBlocks.has(block)&&b.block===block)
  if(!matching.length&&!extras.length){
   remaining.push({key,label,reason:'window'})
   continue
  }
  const options=[]
  for(const b of [...matching,...extras]){
   const start=Math.max(now,b.span[0]),end=Math.min(stop,b.span[1])
   if(start>=end)continue
   const occupied=blocks.filter(other=>other!==b).map(other=>other.span)
   for(const [s,e] of subtract([start,end],[...busy,...occupied])){
    if(e-s>=estimate.minutes)options.push({s,e:s+estimate.minutes,moved:!!b.flex})
   }
  }
  // Preserve the original block when it still fits.
  options.sort((a,b)=>Number(a.moved)-Number(b.moved)||a.s-b.s)
  const chosen=options[0]
  if(!chosen){remaining.push({key,label,reason:'no-window',...estimate});continue}
  busy.push([chosen.s,chosen.e])
  slots.push({key,label,...estimate,...chosen,start:clock(chosen.s),end:clock(chosen.e)})
 }
 return {slots:slots.sort((a,b)=>a.s-b.s),remaining,reasons}
}
