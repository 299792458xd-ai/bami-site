import test from 'node:test'
import assert from 'node:assert/strict'
import {client,registration,actions,stamp} from './api.js'
test('등록 주소는 오류가 나도 즉시 정리',()=>{
 let path
 assert.throws(()=>registration('https://example.org/#k=x&api=invalid',v=>path=v))
 assert.equal(path,'/')
 assert.match(stamp(),/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
})
test('전송 시간 초과 후 결과 조회',async()=>{
 const seen=[]
 const api=client({},{},async(_,o)=>{
  assert.equal(o.redirect,'follow')
  assert.match(o.headers['Content-Type'],/^text\/plain/)
  seen.push(JSON.parse(o.body).action)
  if(seen.length===1)return new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(Error())))
  return {ok:true,json:()=>({ok:true,done:true})}
 },10)
 assert.ok((await api.process({rid:'demo0001'})).done)
 assert.deepEqual(seen,['process','result'])
})
test('모의 요청 전 종류',async()=>{
 const api=client(null,{delay:0}),p={rid:'demo0006',text:'예시',at:stamp()}
 await api.enqueue(p);assert.ok((await api.enqueue(p)).dup)
 await api.process(p);assert.ok((await api.result(p)).done)
 await api.hold(p);await api.confirm(p);await api.undo(p);await api.retry({rid:'demo0005'});await api.discard({rid:'demo0005'})
 await assert.rejects(api.confirm({rid:'demo0001'}))
 await api.inbox();await api.today();await api.act({type:'todo',row:2});await api.night({carry:[3]})
 await api.places();await api.placeSearch({q:'동탄'});await api.placeHere()
 await api.placeSave({id:'a:demo',alias:'예시'});await api.placeRemove({alias:'예시'})
 const {id}=(await api.find({filter:'eat'})).results[0]
 await api.eatPick({ids:[id,'m:88']});await api.eatFinal({id});await assert.rejects(api.bookmark({id,on:true}));await api.status()
 await api.range({from:'2026-12-01',to:'2026-12-31'});await api.records({q:'수학'});await api.recordUndo({row:8})
 await api.report({period:'week'});await api.placeMode({alias:'집',mode:'walk'});await api.settings({set:{walk:true}})
 assert.deepEqual(new Set(api.mock.history.map(h=>h.action)),new Set(actions))
})
test('인증 실패 및 오프라인',async()=>{
 await assert.rejects(client(null,{delay:0,unauthorized:true}).today(),{code:'unauthorized'})
 await assert.rejects(client(null,{delay:0,offline:true}).today())
})

import {summary,nutrients,missing,mapUrl} from './model.js'
function fake(handler){
 const seen=[]
 const api=client({},{},async(_,options)=>{
  const body=JSON.parse(options.body)
  seen.push(body.action)
  const result=handler(body)
  return {ok:true,json:()=>({ok:true,ver:'v0.25.1',...result})}
 })
 return {api,seen}
}
test('확정 응답 누락은 결과만 재조회',async()=>{
 for(const draft of [false,true]){
  const {api,seen}=fake(p=>{
   if(p.action==='confirm')throw Error()
   return {done:true,draft,message:'확인'}
  })
  const result=api.confirm({rid:'request1'})
  if(draft)await assert.rejects(result,/확정 여부/)
  else assert.equal((await result).message,'확인')
  assert.deepEqual(seen,['confirm','result'])
 }
})
test('진도 변경은 응답이 없어도 자동 반복 금지',async()=>{
 const {api,seen}=fake(()=>{throw Error()})
 await assert.rejects(api.act({type:'lecture',row:3}))
 assert.deepEqual(seen,['act'])
})
test('이전 서버에 연결하면 초안 생성 차단',async()=>{
 const {api}=fake(()=>({ver:'v0.24.0'}))
 await assert.rejects(api.inbox(),{code:'version'})
 await assert.rejects(api.enqueue({rid:'request1'}),{code:'version'})
})
test('보류된 복합 입력은 선택 검증 후 한 번만 확정',async()=>{
 const api=client(null,{delay:0}),p={rid:'compound',at:stamp(),text:'복합 예시'}
 await api.enqueue(p)
 const {items}=await api.process(p)
 await api.hold(p)
 assert.equal((await api.result(p)).status,'보류')
 const payload={rid:p.rid,skip:[],picks:{1:'unknown'},conflicts:{}}
 assert.deepEqual(missing(items,payload),[0,1])
 await assert.rejects(api.confirm(payload))
 payload.skip=[0];payload.picks[1]='new'
 assert.equal((await api.confirm(payload)).results.length,2)
 await assert.rejects(api.confirm(payload))
 await api.undo(p)
 assert.equal((await api.result(p)).status,'되돌림')
})
test('모두 제외하면 취소, 질문은 즉시 답변',async()=>{
 const api=client(null,{delay:0}),p={rid:'question',text:'오늘 일정?',at:stamp()}
 await api.enqueue(p)
 assert.equal((await api.process(p)).draft,false)
 assert.equal((await api.confirm({rid:'demo0001',skip:[0]})).status,'취소')
})
test('선택한 외식 후보만 초안으로 받고 같은 요청은 한 번만 접수',async()=>{
 const api=client(null,{delay:0}),ids=(await api.find({filter:'eat'})).results.map(x=>x.id)
 await assert.rejects(api.eatPick({ids:ids.slice(0,1)}))
 const {pickId}=await api.eatPick({ids})
 const p={pickId,rid:'meal0001',date:stamp().slice(0,10),time:'12:30',meal:'점심'}
 await assert.rejects(api.eatFinal({...p,id:'ph:12'}))
 p.id=ids[0]
 assert.ok((await api.eatFinal(p)).draft)
 await api.eatFinal(p)
 assert.equal((await api.inbox()).items.filter(r=>r.rid===p.rid).length,1)
})
test('이월 대상만 변경하고 복습 채점 전달',async()=>{
 const api=client(null,{delay:0})
 assert.equal((await api.night({carry:[3]})).moved,1)
 for(const grade of ['O','T','X']){
  const review=client(null,{delay:0})
  await review.act({row:3,type:'review',grade})
  assert.equal((await review.today()).model.reviewItems[0].grade,grade)
  await assert.rejects(review.act({row:3,type:'review',grade}))
 }
 const s=summary((await api.today()).model)
 assert.deepEqual(s.open.map(x=>x.row),[2])
 assert.equal(s.rate,'')
})
test('집계 누락과 0 구분, 일정 객체와 목표 범위 사용',()=>{
 const m={todos:[{row:9}],events:{today:[]},today:['과거 형식'],diet:{kcal:0,protein:50},body:{target:{kcal:2000,protein:[120,150]}},weightTrend:{last:70,diff7:0},study:{lag:[{subject:'수학',lag:2}]}}
 const s=summary(m)
 assert.equal(s.rate,'');assert.deepEqual(s.events,[])
 assert.deepEqual(s.delays,[['수학',2]])
 assert.match(s.weight,/70 kg/)
 assert.equal(nutrients(m,'kcal')[0],'0 kcal')
 assert.equal(nutrients(m,'protein')[1],'목표 120~150 g')
 assert.equal(nutrients({},'kcal')[0],'—')
 assert.equal(summary({todos:[{done:true},{done:false}]}).rate,'50%')
})
test('지도는 허용된 HTTPS 주소만 열기',()=>{
 assert.equal(mapUrl('https://map.kakao.com/link/search/example'),'https://map.kakao.com/link/search/example')
 for(const url of ['http://map.kakao.com','https://map.kakao.com.example.org','javascript:alert(0)',''])assert.equal(mapUrl(url),null)
})

import {cuisines,filtered,parkingState,searchTerms} from './dining.js'
test('주차 가능 표시와 내 평점 필터, 거리순 누락값 처리',()=>{
 assert.equal(new Set(cuisines.flatMap(x=>x[1])).size,21)
 assert.equal(parkingState('주차 불가'),'no')
 assert.equal(parkingState('주차장 확인 필요'),'unknown')
 const list=[{parking:'주차 가능',mine:4},{parking:'주차 불가',mine:5,km:1},{parking:'가게 주차',mine:4.5,km:0.3}]
 assert.deepEqual(filtered(list,{parking:true,rating:4.5}),[list[2]])
 assert.deepEqual(filtered(list,{order:'가까운순'}),[list[2],list[1],list[0]])
})

test('지역과 메뉴를 분리하고 내 주변을 고르면 지역을 빼고 검색',()=>{
 assert.equal(searchTerms('양평에서 국밥','',false),'양평 국밥')
 assert.equal(searchTerms('양평에서 국밥','냉면',false),'양평 냉면')
 assert.equal(searchTerms('양평에서 국밥','',true),'국밥')
 assert.equal(searchTerms('','곰탕',true),'곰탕')
 assert.equal(searchTerms('국밥','냉면',false),'냉면')
})
test('주차 불가와 주차 미확인 구분',()=>{
 assert.equal(parkingState('가게 앞 4대'),'yes')
 assert.equal(parkingState('주차 불가능'),'no')
 assert.equal(parkingState('만차 시 문의'),'unknown')
 assert.equal(parkingState(''),'unknown')
})

test('HTTP 401은 자동으로 다시 보내지 않고 재등록 안내',async()=>{
 let calls=0
 const api=client({},{},async()=>{calls++;return {status:401,ok:false}})
 await assert.rejects(api.inbox(),{code:'unauthorized'})
 assert.equal(calls,1)
})
test('등록 조각을 지우고 예시 모드와 경로를 보존',()=>{
 const url=new URL('https://example.org/bami-site/?mock=1')
 const key=crypto.randomUUID()
 const endpoint=new URL('/macros/s/'+crypto.randomUUID()+'/exec','https://script.google.com')
 url.hash=new URLSearchParams({k:key,api:endpoint.href})
 let clean
 const auth=registration(url.href,path=>clean=path)
 assert.equal(clean,'/bami-site/?mock=1')
 assert.ok(auth.key===key&&auth.api===endpoint.href)
 assert.equal(registration('https://example.org/#today',()=>assert.fail()),undefined)
})
test('식사 초안 재시도에 처음과 같은 요청 번호 사용',async()=>{
 const ids=[]
 const {api}=fake(p=>{
  ids.push(p.rid)
  if(ids.length===1)throw Error()
  return {draft:true}
 })
 await api.eatFinal({rid:'meal_0001',id:'m:88'})
 assert.deepEqual(ids,['meal_0001','meal_0001'])
})
test('실패율과 인증 실패를 해제하면 같은 모의 입력으로 재개',async()=>{
 const config={delay:0},api=client(null,config),p={rid:'retry_0001',at:stamp(),text:'시험'}
 await api.enqueue(p)
 config.fail=1
 await assert.rejects(api.process(p))
 config.fail=0;config.unauthorized=true
 await assert.rejects(api.process(p),{code:'unauthorized'})
 config.unauthorized=false
 assert.equal((await api.process(p)).draft,true)
 assert.equal(api.mock.history.filter(x=>x.action==='enqueue').length,1)
 assert.equal(api.mock.history.filter(x=>x.action==='process').length,1)
})

import {sameRegistration} from './store.js'
test('같은 기기를 다시 등록해도 이전 탭의 등록은 만료',()=>{
 const old={key:crypto.randomUUID(),api:'test'}
 assert.ok(sameRegistration({...old},old))
 assert.ok(!sameRegistration(null,old))
 assert.ok(!sameRegistration({...old,session:crypto.randomUUID()},old))
 assert.ok(!sameRegistration({...old,api:'changed'},old))
 assert.ok(!sameRegistration({...old,key:'changed'},old))
})
function sessionClient(handle){
 let active=true
 const calls=[]
 const checkRegistration=async()=>{
  if(!active)throw Object.assign(Error(),{code:'unauthorized'})
 }
 const revoke=()=>{active=false}
 const api=client({},{checkRegistration},async(_,opts)=>{
  calls.push(JSON.parse(opts.body).action)
  await handle(revoke)
  return {ok:true,json:async()=>({ok:true,ver:'v0.25.1'})}
 })
 return {api,calls,revoke}
}
test('등록 해제된 탭은 처리와 결과 조회 모두 중단',async()=>{
 const {api,calls,revoke}=sessionClient(()=>{})
 revoke()
 await assert.rejects(api.process({rid:'old'}),{code:'unauthorized'})
 assert.deepEqual(calls,[])
})
test('전송 중 등록이 바뀌면 접수 재시도와 결과 재조회 중단',async()=>{
 for(const action of ['enqueue','process','confirm']){
  const {api,calls}=sessionClient(revoke=>{revoke();throw Error()})
  await assert.rejects(api[action]({rid:'old'}),{code:'unauthorized'})
  assert.deepEqual(calls,[action])
 }
})
test('등록 해제 뒤 도착한 오늘 응답은 사용하지 않음',async()=>{
 const {api,calls}=sessionClient(revoke=>revoke())
 await assert.rejects(api.today(),{code:'unauthorized'})
 assert.deepEqual(calls,['today'])
})

test('추가 act 네 종류를 모의 데이터에서만 검증',async()=>{
 const api=client(null,{delay:0})
 const {model}=await api.today()
 const buy={type:'buy',row:model.buys[0].row}
 await api.act(buy)
 await assert.rejects(api.act(buy))
 await api.act({type:'plan',key2:model.plan[0].key})
 await api.act({type:'fix',row:model.recent[0].row,kind:'아이디어'})
 await assert.rejects(api.act({type:'book',row:2,value:'잘못된 값'}))
 await api.act({type:'book',row:model.books[0].row,value:'주문'})
 const after=(await api.today()).model
 assert.ok(after.buys[0].done&&after.plan[0].done)
 assert.equal(after.recent[0].kind,'아이디어')
 assert.equal(after.books[0].status,'주문')
})
