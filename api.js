import {mockServer} from './mock/server.js'
export const actions='enqueue process result inbox today act places confirm hold discard undo retry night placeSearch placeHere placeSave placeRemove find eatPick eatFinal bookmark status range records recordUndo report placeMode settings'.split(' ')
export const stamp=()=>new Date(Date.now()+32400000).toISOString().slice(0,19).replace('T',' ')
export function registration(href,replace){
 const url=new URL(href), params=new URLSearchParams(url.hash.slice(1))
 if(!params.has('k')&&!params.has('api'))return
 replace(url.pathname+url.search)
 const key=params.get('k'),api=params.get('api')
 if(!key||!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(api))throw Error('다시 등록 필요')
 return {key,api}
}
export function supportsDraft(ver){
 const parts=/^v?(\d+)\.(\d+)/.exec(ver)
 return ver==='demo'||!!parts&&(Number(parts[1])>0||Number(parts[2])>=25)
}
export function client(auth,options={},transport=fetch,timeout=40000){
 const mock=auth?null:mockServer(options)
 async function post(action,p){
  if(mock)return mock.request(action,p)
  if(options.checkRegistration)await options.checkRegistration(auth)
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout)
  try{
   const res=await transport(auth.api,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},redirect:'follow',credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal,body:JSON.stringify({...p,action,key:auth.key})})
   if(res.status===401)return {ok:false,error:'unauthorized'}
   if(!res.ok)throw Error()
   return await res.json()
  }finally{clearTimeout(timer)}
 }
 async function send(action,p={}){
  if(['process','confirm'].includes(action)&&!p.rid)throw Error('요청 번호가 없어요')
  let answer
  try{answer=await post(action,p)}
  catch(e){
   if(e?.code==='unauthorized')throw e
   if(action==='process'||action==='confirm'){
    const recovered=await send('result',{rid:p.rid})
    if(action==='confirm'&&(!recovered.done||recovered.draft))
     throw Error('확정 여부를 확인할 수 없어요. 대기 목록에서 다시 확인해 주세요.')
    return recovered
   }
   // Only retry reads and writes protected by a request ID.
   if(!(action==='eatFinal'&&p.rid)&&!['enqueue','inbox','today','places','status','find','placeSearch','placeHere','result','range','records','report'].includes(action))throw Error('응답을 받지 못했어요. 처리 상태를 확인해 주세요.')
   answer=await post(action,p)
  }
  if(auth&&options.checkRegistration)await options.checkRegistration(auth)
  if(!answer?.ok)throw Object.assign(Error(answer?.error==='unauthorized'?'다시 등록 필요':answer?.message||'요청 실패'),{code:answer?.error})
  if(auth&&!supportsDraft(answer.ver)&&['inbox','enqueue','status','today'].includes(action))
   throw Object.assign(Error('서버 v0.25 이상이 필요해요. 대기함에 입력을 보관했어요.'),{code:'version'})
  return answer
 }
 return {mock,...Object.fromEntries(actions.map(action=>[action,p=>send(action,p)]))}
}
