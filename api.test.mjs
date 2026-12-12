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
 await api.hold(p);await api.confirm(p);await api.undo(p);await api.retry(p);await api.discard(p)
 await assert.rejects(api.confirm({rid:'demo0001'}))
 await api.inbox();await api.today();await api.act({type:'todo',row:2});await api.night({carry:[3]})
 await api.places();await api.placeSearch({q:'동탄'});await api.placeHere()
 await api.placeSave({id:'a:demo',alias:'예시'});await api.placeRemove({alias:'예시'})
 const {id}=(await api.find({filter:'eat'})).results[0]
 await api.eatPick({ids:[id]});await api.eatFinal({id});await api.bookmark({id,on:true});await api.status()
 assert.deepEqual(new Set(api.mock.history.map(h=>h.action)),new Set(actions))
})
test('인증 실패 및 오프라인',async()=>{
 await assert.rejects(client(null,{delay:0,unauthorized:true}).today(),{code:'unauthorized'})
 await assert.rejects(client(null,{delay:0,offline:true}).today())
})
