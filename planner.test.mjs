import test from 'node:test'
import assert from 'node:assert/strict'
import {period,calendar,search,report,briefing,validate} from './planner.js'
import {notebook} from './mock/notebook.js'
import {dictate} from './lab/dictate.js'
import {client} from './api.js'
const date='2027-01-01',prev='2026-12-31'
const row=(id,kind,other={})=>({id,title:id,kind,date,...other})
const records=[
 row('밤','event',{date:prev,time:'23:30',end:'01:00'}),
 row('수업','event',{time:'00:30',depart:'23:40'}),
 row('마감','todo',{done:false,date:prev}),row('완료','todo',{done:true,date:prev}),
 row('기상','sleep',{minutes:425}),row('계획','workout',{planned:true,done:false}),
 row('산책','workout',{planned:true,done:true}),row('복습','review',{subject:'국어',grade:'O'}),
 row('오답','review',{subject:'국어',grade:'X'}),row('보류','review',{subject:'국어'}),
 row('수업1','study',{subject:'국어',minutes:40}),row('공부','study',{planned:true,minutes:40}),
 row('점심','meal',{menu:'콩 국수',place:'공원',dining:true,kcal:500}),
 row('저녁','meal',{menu:'콩 국수',place:'공원',kcal:0}),
 row('체중1','weight',{kg:72}),row('체중2','weight',{date:'2027-01-02',kg:71.8})
]
test('월요일 시작 주간과 윤년 월간',()=>{
 assert.deepEqual(period(date,'week'),{from:'2026-12-28',to:'2027-01-03'})
 assert.equal(calendar([], '2028-02-11','month').length,29)
 assert.equal(calendar([], '2027-02-11','month').length,28)
 assert.throws(()=>period('2027-02-29'))
 assert.throws(()=>period(date,'invalid'))
})
test('자정을 넘는 일정과 0시 종료 구분',()=>{
 const rows=calendar([...records,row('끝','event',{date:prev,time:'23:00',end:'00:00'})],date)
 assert.deepEqual(rows[0].items.map(x=>[x.id,x.continued]),[['밤',true],['수업',false]])
 assert.equal(calendar(records,date,'week').length,7)
})
test('기간·종류·완료·공백 조합 검색',()=>{
 assert.equal(search(records,{query:'콩국수 공원',kinds:['meal'],from:date}).length,2)
 assert.equal(search(records,{done:false,to:prev})[0].id,'마감')
 assert.throws(()=>search(records,{from:date,to:prev}))
})
test('수정 충돌 방지와 휴지통, 변경 전 복구',()=>{
 const n=notebook(records)
 const a=n.edit('밤',1,{title:'새 일정'})
 a.title='외부 수정'
 assert.throws(()=>n.edit('밤',1,{title:'오래된 버전'}))
 assert.throws(()=>n.edit('밤',2,{id:'다른 ID'}))
 assert.equal(n.remove('밤',2),3)
 assert.equal(n.search({query:'새 일정'}).length,0)
 assert.equal(n.trash().length,1)
 assert.equal(n.restore('밤',3).title,'새 일정')
 assert.equal(n.restore('밤',4).title,'밤')
 assert.throws(()=>n.restore('밤',5))
 assert.throws(()=>n.add(records[0]))
})
test('날짜, 시각과 측정치 검증',()=>{
 for(const patch of [{date:'2027-02-30'},{time:'25:00'},{minutes:-1},{grade:'Y'},{kg:Infinity}]){
  assert.throws(()=>validate(row('시험','study',patch)))
 }
})
test('브리핑의 남은 일과 전날 출발, 추정 출발 제외',()=>{
 const b=notebook(records).briefing({day:{ymd:date}})
 assert.equal(b.carry.length,1)
 assert.equal(b.departures[0].date,prev)
 assert.equal(b.workouts.length,1)
 assert.equal(b.study.length,1)
 assert.equal(b.sleep,425)
 assert.equal(briefing({day:{ymd:date},events:{today:[]}},records).events.length,0)
})
test('기존 모의 오늘 모델과 브리핑 연결',async()=>{
 const {model}=await client(null,{delay:0}).today()
 const b=briefing(model)
 assert.equal(b.tasks.length,2);assert.equal(b.reviews.length,1)
 assert.equal(b.events.length,2);assert.equal(b.sleep,model.life.sleep)
})
test('주간 생활 비교, 실행한 계획 및 채점만 집계',()=>{
 const r=notebook(records).report(date)
 assert.equal(r.meals,2);assert.equal(r.dining,1)
 assert.equal(r.workouts,1);assert.equal(r.weightChange,-0.2)
 assert.equal(r.completion,0.5);assert.equal(r.studyMinutes,40)
 assert.equal(r.bySubject[0].accuracy,0.5)
 assert.deepEqual(r.sleepStudy,[{date,sleepMinutes:425,studyMinutes:40}])
 assert.equal(r.days.find(x=>x.date===date).kcal,500)
})
test('월간의 누락값과 0 구분',()=>{
 const r=report([row('식사','meal',{kcal:0})],date,'month')
 assert.equal(r.days[0].kcal,0);assert.equal(r.studyMinutes,null)
 assert.equal(r.completion,null);assert.equal(r.weightChange,null)
 assert.equal(report([],date).meals,null)
})
test('후보는 자동 저장하지 않고 기억 수정과 삭제는 종류별로 적용',()=>{
 const n=notebook(records)
 assert.ok(n.suggest().some(x=>x.kind==='food'&&x.count===2))
 assert.equal(n.memories().length,0)
 for(const kind of ['place','food','routine','rule'])n.remember(kind,'선호','처음')
 n.remember('food','선호','변경')
 assert.equal(n.memories().find(x=>x.kind==='food').value,'변경')
 n.forget('food','선호')
 assert.equal(n.memories().length,3)
 n.remove('점심',1)
 assert.equal(n.suggest().length,0)
})
function voice(online=true){
 const states=[],texts=[]
 let engine
 class Recognition{constructor(){engine=this}start(){}abort(){this.onend()}}
 const cancel=dictate({Recognition,online,onState:x=>states.push(x),onText:x=>texts.push(x)})
 return {engine,cancel,states,texts}
}
test('음성은 한국어 최종 문장만 한 번 반환',()=>{
 const {engine,states,texts}=voice()
 assert.equal(engine.lang,'ko-KR')
 for(const isFinal of [false,true,true])engine.onresult({results:[{isFinal,0:{transcript:' 예시 '}}]})
 engine.onend()
 assert.deepEqual(texts,['예시']);assert.deepEqual(states,['listening','ready'])
})
test('오프라인 미지원, 마이크 거부와 취소',()=>{
 assert.deepEqual(voice(false).states,['local-unavailable'])
 const v=voice();v.engine.onerror({error:'not-allowed'});v.engine.onend()
 assert.equal(v.states.at(-1),'not-allowed')
 const w=voice();w.cancel();w.engine.onresult({results:[{isFinal:true,0:{transcript:'늦은 결과'}}]})
 assert.deepEqual(w.texts,[])
})

test('일정만 있는 날은 식사와 운동 수를 추정하지 않음',()=>{
 const r=report([row('수업','event')],date)
 assert.equal(r.dining,null);assert.equal(r.meals,null);assert.equal(r.workouts,null)
})
test('제안된 기억과 브리핑은 입력 원본을 수정하지 않음',()=>{
 const model={day:{ymd:date},todos:[{label:'아침'}]}
 const b=briefing(model)
 b.tasks[0].label='수정'
 assert.equal(model.todos[0].label,'아침')
 const n=notebook(records)
 n.remember('place','공원','산책')
 assert.ok(!n.suggest().some(x=>x.kind==='place'&&x.value==='공원'))
})


test('전날 출발해 자정을 넘긴 일정은 오늘 출발로 다시 안내하지 않음',()=>{
 const event=row('야간 일정','event',{date:prev,time:'23:30',end:'01:00',depart:'22:00'})
 const b=briefing({day:{ymd:date}},[event])
 assert.equal(b.events.length,1)
 assert.deepEqual(b.departures,[])
})
