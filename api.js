import {mockServer} from './mock/server.js'
export const actions='enqueue process result inbox today act places confirm hold discard undo retry night placeSearch placeHere placeSave placeRemove find eatPick eatFinal bookmark status'.split(' ')
export const stamp=()=>new Date(Date.now()+32400000).toISOString().slice(0,19).replace('T',' ')
export function registration(href,replace){
 const url=new URL(href), params=new URLSearchParams(url.hash.slice(1))
 if(!params.has('k')&&!params.has('api'))return
 replace(url.pathname+url.search)
 const key=params.get('k'),api=params.get('api')
 if(!key||!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(api))throw Error('다시 등록 필요')
 return {key,api}
}
export function client(auth,options={},transport=fetch,timeout=40000){
 const mock=auth?null:mockServer(options)
 async function post(action,p){
  if(mock)return mock.request(action,p)
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout)
  try{
   const res=await transport(auth.api,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},redirect:'follow',credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal,body:JSON.stringify({...p,action,key:auth.key})})
   if(!res.ok)throw Error()
   return await res.json()
  }finally{clearTimeout(timer)}
 }
 async function send(action,p={}){
  let answer
  try{answer=await post(action,p)}
  catch{
   if(action==='process')return send('result',{rid:p.rid})
   // Only retry reads and writes protected by a request ID.
   if(!['enqueue','inbox','today','places','status','find','placeSearch','placeHere','result'].includes(action))throw Error('응답을 받지 못했어요. 처리 상태를 확인해 주세요.')
   answer=await post(action,p)
  }
  if(!answer?.ok)throw Object.assign(Error(answer?.error==='unauthorized'?'다시 등록 필요':answer?.message||'요청 실패'),{code:answer?.error})
  return answer
 }
 return {mock,...Object.fromEntries(actions.map(action=>[action,p=>send(action,p)]))}
}
