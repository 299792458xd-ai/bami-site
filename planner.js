// Pure functions for an explicit, complete set of dated records. Dates are Korean calendar days.
const DAY=86400000
export function dayNumber(date){
 if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date))throw RangeError('date')
 const ms=Date.parse(date+'T00:00:00Z')
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date)throw RangeError('date')
 return ms/DAY
}
const day=n=>new Date(n*DAY).toISOString().slice(0,10)
export function period(date,unit='day'){
 const n=dayNumber(date)
 if(unit==='day')return {from:date,to:date}
 if(unit==='week'){
  const start=n-(new Date(n*DAY).getUTCDay()+6)%7
  return {from:day(start),to:day(start+6)}
 }
 if(unit!=='month')throw RangeError('unit')
 const start=date.slice(0,8)+'01',last=new Date(start+'T00:00:00Z')
 last.setUTCMonth(last.getUTCMonth()+1,0)
 return {from:start,to:day(last.getTime()/DAY)}
}
export const kinds=['event','todo','study','review','workout','meal','sleep','weight','note']
const timing=/^(?:[01]\d|2[0-3]):[0-5]\d$/
const fold=x=>String(x??'').normalize('NFC').toLowerCase().replace(/\s/g,'')
export function validate(row){
 dayNumber(row.date)
 if(typeof row.id!=='string'||!row.id.trim()||!kinds.includes(row.kind)||typeof row.title!=='string'||!row.title.trim())throw TypeError('record')
 for(const k of ['time','end','depart'])if(row[k]!=null&&!timing.test(row[k]))throw RangeError(k)
 for(const k of ['subject','menu','place','note'])if(row[k]!=null&&typeof row[k]!=='string')throw TypeError(k)
 if(row.end&&!row.time)throw RangeError('time')
 for(const k of ['minutes','kcal','kg','targetMinutes'])if(row[k]!=null&&(!Number.isFinite(row[k])||row[k]<0))throw RangeError(k)
 if(row.grade!=null&&!['O','T','X'].includes(row.grade))throw RangeError('grade')
 for(const k of ['done','dining','planned'])if(row[k]!=null&&typeof row[k]!=='boolean')throw TypeError(k)
 return row
}
function lastDay(x){
 return x.kind==='event'&&x.end&&x.end<x.time&&x.end!=='00:00'?day(dayNumber(x.date)+1):x.date
}
export function search(records,{from,to,query='',kinds:filter=[],done}={}){
 if(from!=null)dayNumber(from)
 if(to!=null)dayNumber(to)
 if(from>to)throw RangeError('range')
 const words=query.trim().split(/\s+/).map(fold)
 return structuredClone(records.filter(x=>
  (!from||lastDay(x)>=from)&&(!to||x.date<=to)&&(!filter.length||filter.includes(x.kind))&&
  (done===undefined||x.done===done)&&words.every(w=>[x.title,x.subject,x.place,x.note,x.menu].some(s=>fold(s).includes(w))))
  .sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')||a.id.localeCompare(b.id)))
}
export function calendar(records,date,unit){
 const range=period(date,unit), entries=search(records,{...range,kinds:['event','todo']})
 const groups=[]
 for(let n=dayNumber(range.from);n<=dayNumber(range.to);n++){
  const date=day(n)
  groups.push({date,items:entries.filter(x=>x.date<=date&&lastDay(x)>=date).map(x=>({...x,continued:x.date<date}))})
 }
 return groups
}
// 'today' supplies current facts. Only dated history can supply prior unfinished tasks.
export function briefing(model,records=[]){
 const date=model.day.ymd
 const today=search(records,period(date))
 const open=x=>!x.done
 const events=model.events?.today??model.today??today.filter(x=>x.kind==='event')
 const carry=search(records,{to:day(dayNumber(date)-1),kinds:['todo']}).filter(open)
 const departures=events.flatMap(x=>{
  const depart=x.trip?.depart||x.depart
  if(!timing.test(depart)||!timing.test(x.time))return []
  const eventDate=x.date||date
  if(eventDate!==date)return []
  return [{title:x.title,date:day(dayNumber(eventDate)-(depart>x.time?1:0)),time:depart}]
 }).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
 return structuredClone({date,events,departures,carry,
  tasks:(model.todos??today.filter(x=>x.kind==='todo')).filter(open),
  reviews:(model.reviewItems??today.filter(x=>x.kind==='review')).filter(open),
  study:model.plan??today.filter(x=>x.kind==='study'&&x.planned),
  sleep:model.life?.sleep??today.find(x=>x.kind==='sleep'&&!x.planned)?.minutes??null,
  workouts:today.filter(x=>x.kind==='workout'&&x.planned&&open(x)),
  warnings:model.warnings??[],weather:model.weather??null})
}
const sum=(rows,key)=>{
 const values=rows.map(x=>x[key]).filter(Number.isFinite)
 return values.length?values.reduce((a,b)=>a+b,0):null
}
export function report(records,date,unit='week'){
 const range=period(date,unit),rows=search(records,range).filter(x=>x.date>=range.from)
 const completed=rows.filter(x=>!x.planned||x.done)
 const planned=rows.filter(x=>x.planned&&typeof x.done==='boolean')
 const subjects=new Map(),daily=new Map()
 for(const x of completed){
  if(!daily.has(x.date))daily.set(x.date,[])
  daily.get(x.date).push(x)
  if(!['study','review'].includes(x.kind))continue
  const name=x.subject||'기타'
  if(!subjects.has(name))subjects.set(name,[])
  subjects.get(name).push(x)
 }
 const bySubject=Array.from(subjects,([subject,group])=>{
  const graded=group.filter(x=>x.kind==='review'&&x.grade)
  const counts=Object.fromEntries(['O','T','X'].map(g=>[g,graded.filter(x=>x.grade===g).length]))
  return {subject,minutes:sum(group.filter(x=>x.kind==='study'),'minutes'),counts,
   accuracy:graded.length?counts.O/graded.length:null}
 })
 const days=Array.from(daily,([date,items])=>{
  const all=kind=>items.filter(x=>x.kind===kind)
  const meals=all('meal')
  return {date,sleepMinutes:sum(all('sleep'),'minutes'),studyMinutes:sum(all('study'),'minutes'),
   workouts:all('workout').length||null,weight:all('weight').filter(x=>x.kg!=null).at(-1)?.kg??null,
   meals:meals.length||null,dining:meals.some(x=>x.dining!=null)?meals.filter(x=>x.dining).length:null,kcal:sum(meals,'kcal')}
 })
 const weights=days.map(d=>d.weight).filter(Number.isFinite)
 return {...range,days,bySubject,studyMinutes:sum(days,'studyMinutes'),workouts:sum(days,'workouts'),
  dining:sum(days,'dining'),meals:sum(days,'meals'),weightChange:weights.length<2?null:Math.round((weights.at(-1)-weights[0])*100)/100,
  completion:planned.length?planned.filter(x=>x.done).length/planned.length:null,
  sleepStudy:days.filter(x=>x.sleepMinutes!=null&&x.studyMinutes!=null).map(({date,sleepMinutes,studyMinutes})=>({date,sleepMinutes,studyMinutes}))}
}
