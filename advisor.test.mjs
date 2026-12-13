import test from 'node:test'
import assert from 'node:assert/strict'
import {advise,respond} from './advisor.js'
import {calendarFacts,planDay,kst} from './day-plan.js'
import {client} from './api.js'
import {notebook} from './mock/notebook.js'

const date='2026-12-31',at=time=>Date.parse(date+'T'+time+':00+09:00')
const event=(title,time,end,extra={})=>({title,time,end,...extra})
const model=(items=[],fields={})=>({day:{ymd:date},events:{today:items,tomorrow:[]},...fields})
const run=(m,options={})=>advise(m,{now:at('09:00'),...options})
const card=(r,kind)=>r.cards.find(x=>x.kind===kind)
const plan={key:'calc',block:'math',label:'미적분 1강'}
const block={s:'09:00',e:'10:00',block:'math'}
const study=(events=[],fields={})=>model(events,{plan:[plan],timeline:[block],...fields})
const settings={minutesByKey:{calc:40}}
const dates=['2026-12-24','2026-12-17','2026-12-10','2026-12-03']
const log=(day,i)=>({id:'x'+i,date:day,time:'10:00',title:'산책',kind:'workout',confirmed:true,done:true})
const habits={history:dates.map(log),routines:[{title:'산책',kind:'workout',enabled:true}]}

test('KST 날짜 전환과 캐시, 10분 경과, 잘못된 조회 시각',()=>{
 assert.deepEqual(kst(Date.parse('2026-12-31T15:00:00Z')),{date:'2027-01-01',time:'00:00'})
 const m=model([event('약속','09:20','10:00')])
 for(const o of [{cached:true},{now:at('23:59')+60000},{fetchedAt:at('08:49')},{fetchedAt:NaN}]){
  const r=run(m,o)
  assert.equal(r.refresh,true);assert.equal(r.cards.length+r.plan.slots.length,0)
 }
 assert.ok(card(run(m,{fetchedAt:at('08:50')}),'soon'))
})
test('같은 일정의 중복, 종일, 끝에 맞닿은 일정은 충돌이 아님',()=>{
 const a=event('첫 일정','09:00','10:00',{id:'a'})
 const b=event('두 번째','10:00','11:00')
 const r=run(model([b,a,{...a},{title:'기념일',allDay:true}]))
 assert.ok(!card(r,'conflict'))
 assert.equal(r.next.title,a.title)
})
test('실제 겹친 구간과 이미 끝난 중복 구별',()=>{
 const m=model([event('수업','09:00','10:00'),event('약속','09:40','10:30')])
 assert.equal(card(run(m),'conflict').reason,'09:40~10:00 중복')
 assert.ok(!card(run(m,{now:at('10:00')}),'conflict'))
})
test('등록한 출발만 사용하며 이동을 가로막는 일정도 안내',()=>{
 const m=model([event('공부','08:30','09:20'),event('수업','09:40','10:30',{trip:{depart:'09:10'}})])
 const r=run(m)
 assert.equal(r.cards[0].kind,'departure')
 assert.match(card(r,'conflict').reason,/09:10~09:20/)
 assert.ok(!card(run(model([event('수업','09:40','10:30',{place:'도서관'})])),'departure'))
})
test('연말 자정 지나 출발하는 일정과 다른 날짜의 중복 표시',()=>{
 const item=event('이동','00:20','01:20',{date:'2027-01-01',depart:'23:45'})
 const m=model([event('전날','23:00','00:10')]);m.events.tomorrow=[item]
 const r=run(m,{now:at('23:30')})
 assert.match(card(r,'departure').title,/15분/)
 assert.ok(card(r,'conflict'))
 assert.equal(r.next.at,'내일 00:20')
})
test('출발 시각이 지났어도 출발했다는 추측은 금지',()=>{
 const m=model([event('병원','10:00','11:00',{depart:'08:30'})])
 assert.match(card(run(m),'departure').title,/지났어요/)
 assert.ok(!card(run(m,{now:at('10:05')}),'departure'))
})
test('기존 대기·완료 상태를 그대로 두고 중요도 순으로 최대 3개',()=>{
 const m=model([event('수업','09:20','10:00')],{
  warnings:['결과 확인','결과 확인'],todos:[{label:'완료',done:true,late:true},{label:'미완료',late:true}],
  reviewItems:[{label:'국어'}],study:{reviewsLate:4},suggest:['기한 지난 할 일 1개','밀린 복습 4개','기타']})
 const old=structuredClone(m)
 const r=run(m)
 assert.deepEqual(r.cards.map(x=>x.kind),['soon','warning','overdue'])
 assert.equal(card(r,'overdue').reason,'미완료')
 assert.equal(r.suppressed,2)
 assert.deepEqual(m,old)
})
test('조용한 새벽에도 임박한 일정은 유지',()=>{
 const m=model([event('첫차','04:30','05:30')],{suggest:['복습'],todos:[{label:'교재',late:true}]})
 assert.deepEqual(run(m,{now:at('04:15')}).cards.map(x=>x.kind),['soon'])
})
test('오래된 next.inMin 대신 실제 시작 시각 기준으로 계산',()=>{
 const r=run(model([],{next:{start:at('09:25'),inMin:45,label:'수업'}}))
 assert.equal(r.next.inMinutes,25)
})
test('공부 계획은 기존 과목 시간을 우선하고 미리 출발해야 하는 구간을 제외',()=>{
 const m=study([event('수업','10:00','11:00',{depart:'09:30'})])
 const opt={...settings,flex:[{s:'12:00',e:'13:00'}]}
 const r=run(m,opt)
 assert.equal(r.plan.slots[0].start,'12:00')
 assert.ok(r.plan.slots[0].moved)
 assert.equal(run(study(),opt).plan.slots[0].start,'09:00')
})
test('휴식, 운동, 이미 점유한 시간은 덮어쓰지 않고 넘치는 계획만 별도 제안',()=>{
 const items=[plan,{...plan,key:'other',label:'다른 강의',late:true}]
 const m=study([],{plan:items,timeline:[block,{s:'10:00',e:'10:30',block:'break'},{s:'10:30',e:'11:00',block:'gym'}]})
 const r=run(m,{minutesByKey:{calc:35,other:35},flex:[{s:'09:00',e:'11:00'}]})
 assert.deepEqual(r.plan.slots.map(x=>x.key),['other'])
 assert.equal(r.plan.remaining[0].key,'calc')
 assert.ok(card(r,'capacity'))
})
test('모르는 시간은 추측하지 않고 이미 완료한 공부는 다시 배치하지 않음',()=>{
 const r=run(study())
 assert.equal(r.plan.remaining[0].reason,'duration')
 assert.deepEqual(run(study([],{plan:[{...plan,done:true}]}),settings).plan.slots,[])
 for(const m of [study([event('약속','09:00','')]),study([],{events:null}),study([],{timeline:[{s:'?',e:'10:00'}]})]){
  const check=run(m,settings)
  assert.equal(check.plan.remaining[0].reason,'unverified')
  assert.ok(!card(check,'study'))
 }
})
test('공부 시간은 같은 분량의 직접 확인한 과거 3일 이상에서만 추정',()=>{
 const m=study()
 const history=dates.map((d,i)=>({...log(d,i),kind:'study',minutes:[20,50,180,40][i],planKey:'calc'}))
 const r=run(m,{history})
 assert.equal(r.plan.slots[0].minutes,45)
 assert.equal(r.plan.slots[0].source,'history')
 history[0].count=2;history[1].confirmed=false
 assert.equal(run(m,{history}).plan.slots.length,0)
})
test('운동은 사용자가 켠 패턴에만 제안하고 이미 잡힌 날은 제외',()=>{
 assert.equal(card(run(model(),habits),'routine').level,'추정')
 assert.equal(run(model(),{history:habits.history}).cards.length,0)
 assert.ok(!card(run(model([event('저녁 산책','16:00','16:30')]),habits),'routine'))
 assert.equal(run(model(),{...habits,history:Array(4).fill(habits.history[0])}).cards.length,0)
})
test('15분 뒤 다시 보기, 오늘 숨김, 계획 초안은 상태를 바꾸지 않음',()=>{
 const m=study(),before=structuredClone(m)
 const initial=card(run(m,settings),'study')
 const draft=respond(initial,'draft',at('09:00'))
 draft.start='변경'
 assert.equal(initial.draft.start,'09:00')
 const feedback=[respond(initial,'later',at('09:00'))]
 assert.ok(!card(run(m,{...settings,feedback,now:at('09:14')}),'study'))
 assert.ok(card(run(m,{...settings,feedback,now:at('09:15')}),'study'))
 assert.equal(run(m,{...settings,feedback:[respond(initial,'dismiss')]}).cards.length,0)
 assert.deepEqual(m,before)
 assert.throws(()=>respond(initial,'execute'))
})
test('기존 예시 API와 기록장 모두 수정 없이 사용',async()=>{
 const api=client(null,{delay:0}),{model:m}=await api.today()
 const original=structuredClone(m)
 const data=notebook(habits.history)
 const before=data.search()
 const r=advise(m,{now:Date.parse(m.day.ymd+'T17:45:00+09:00'),history:before})
 assert.ok(card(r,'soon'))
 assert.deepEqual(api.mock.history.map(x=>x.action),['today'])
 assert.deepEqual(data.search(),before)
 assert.deepEqual(m,original)
})

test('시각이 바뀌면 지난 초안은 거부하고 새 제안으로 다시 계산',()=>{
 const m=study()
 const old=card(run(m,settings),'study')
 assert.throws(()=>respond(old,'draft',at('09:05')),/refresh/)
 const fresh=run(m,{...settings,now:at('09:05')})
 assert.equal(card(fresh,'study').draft.start,'09:05')
 assert.doesNotThrow(()=>respond(card(fresh,'study'),'draft',at('09:05')))
})
test('이미 진행중인 일정은 남은 시간 표시, 종료하면 해제',()=>{
 const m=model([event('수업','08:00','10:00')])
 assert.deepEqual(run(m).ongoing,[{title:'수업',end:'10:00',remaining:60}])
 assert.deepEqual(run(m,{now:at('10:00')}).ongoing,[])
})
test('밤 정리는 미완료만, 다음 날 종일 일정과 취침 뒤 공부 제외',()=>{
 const m=study([],{timeline:[{s:'21:30',e:'21:30',block:'sleep'}],todos:[{label:'준비'},{label:'완료',done:true}]})
 m.events.tomorrow=[{title:'종일',allDay:true},event('도서관','10:00','12:30')]
 const r=run(m,{...settings,now:at('21:00'),flex:[{s:'21:00',e:'23:30'}]})
 assert.equal(r.plan.slots.length,0)
 assert.match(card(r,'tomorrow').title,/도서관/)
 assert.equal(card(r,'wrap').reason,'준비')
 assert.equal(m.todos[0].done,undefined)
})
test('숨긴 출발 시각이 바뀌면 새로운 출발 시각으로 다시 제안',()=>{
 const m=model([event('수업','10:00','11:00',{id:'a',depart:'09:30'})])
 const feedback=[respond(card(run(m),'departure'),'dismiss',at('09:00'))]
 assert.ok(!card(run(m,{feedback}),'departure'))
 m.events.today[0].depart='09:20'
 assert.match(card(run(m,{feedback}),'departure').reason,/09:20/)
})
test('선호를 꺼 두거나 시각 분산이 크거나 미확인 기록이면 추측하지 않음',()=>{
 const history=structuredClone(habits.history)
 history[0].time='12:00'
 assert.ok(!card(run(model(),{...habits,history}),'routine'))
 assert.ok(!card(run(model(),{...habits,routines:[{kind:'workout',title:'산책',enabled:false}]}),'routine'))
 assert.ok(!card(run(model(),{...habits,history:history.map(x=>({...x,confirmed:false}))}),'routine'))
})
test('200가지 조합에서 일정·이동·휴식·다른 제안과 겹치지 않음',()=>{
 const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
 for(let i=0;i<200;i++){
  const start=540+(i*19)%210,end=start+5+i%60,depart=start-i%16
  const m=study([event('약속',hm(start),hm(end),{depart:hm(depart)})],{
   timeline:[{s:'09:00',e:'11:00',block:'math'},{s:'11:00',e:'11:30',block:'break'}],
   plan:[plan,{...plan,key:'b'},{...plan,key:'c'}]})
  const {slots,remaining}=planDay(m,540,calendarFacts(m),{
   minutesByKey:{calc:i%49+1,b:35,c:30},flex:[{s:'10:00',e:'13:00'}]})
  assert.equal(slots.length+remaining.length,3)
  for(const [j,x] of slots.entries()){
   assert.ok(x.s>=540&&x.e<=780&&x.e-x.s===x.minutes)
   assert.ok(x.e<=depart||x.s>=end)
   assert.ok(x.e<=660||x.s>=690)
   if(j)assert.ok(slots[j-1].e<=x.s)
  }
 }
})

test('시간표와 달력이 일치하지 않으면 새 시간 배치 보류',()=>{
 const m=study([],{timeline:[block,{s:'09:10',e:'09:10',name:'이동',ev:true}]})
 assert.equal(run(m,settings).plan.remaining[0].reason,'unverified')
 m.events.today.push(event('이동','09:10','09:20'))
 assert.equal(run(m,settings).plan.slots[0].start,'09:20')
})
test('등록한 가능 시간이 없는 상태와 시간이 부족한 상태를 구분',()=>{
 const m=study([],{timeline:[]})
 const r=run(m,settings)
 assert.equal(r.plan.remaining[0].reason,'window')
 assert.ok(!card(r,'capacity'))
})
