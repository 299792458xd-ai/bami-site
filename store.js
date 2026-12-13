import {stamp} from './api.js'
let db
export function open(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('bami',1)
  req.onupgradeneeded=()=>{
   req.result.createObjectStore('settings')
   req.result.createObjectStore('queue',{keyPath:'seq',autoIncrement:true})
  }
  req.onsuccess=()=>{db=req.result;resolve()}
  req.onerror=()=>reject(req.error)
 })
}
function run(name,method,...args){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(name,method.startsWith('get')?'readonly':'readwrite')
  const req=tx.objectStore(name)[method](...args)
  tx.oncomplete=()=>resolve(req.result)
  tx.onabort=()=>reject(tx.error)
 })
}
export const get=k=>run('settings','get',k)
export const set=(k,v)=>v==null?run('settings','delete',k):run('settings','put',v,k)
export function sameRegistration(active,expected){
 return !!active&&!!expected&&active.key===expected.key&&active.api===expected.api&&active.session===expected.session
}
function unauthorized(){
 return Object.assign(Error('다시 등록 필요'),{code:'unauthorized'})
}
export async function checkRegistration(expected){
 if(!sameRegistration(await get('auth'),expected))throw unauthorized()
}
// Keep the registration check and its cache operation in one IndexedDB transaction.
function settings(expected,write,apply,stores='settings',readPending=false){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(stores,write?'readwrite':'readonly')
  const pending=readPending?tx.objectStore('queue').getAll():null
  const store=tx.objectStore('settings'),auth=store.get('auth')
  let result,stale=false
  auth.onsuccess=()=>{
   if(expected!==undefined&&!sameRegistration(auth.result,expected)){
    stale=true
    tx.abort()
    return
   }
   result=apply(store,tx,auth.result,pending?.result)
  }
  tx.oncomplete=()=>resolve(result?.result)
  tx.onabort=()=>reject(stale?unauthorized():tx.error)
 })
}
export async function register(next,approveTransfer=()=>false){
 const active={...next,session:crypto.randomUUID()}
 let approved
 // Ask outside IndexedDB, then recheck the exact pending rows before committing.
 async function attempt(){
  let review
  await settings(undefined,true,(store,tx,current,rows)=>{
   const pending=rows.filter(row=>row.mode==='live').map(row=>row.seq)
   if(pending.length&&(current?.api!==next.api||current?.key!==next.key)){
    if(!approved||approved.session!==current?.session||
     pending.length!==approved.ids.length||pending.some((id,i)=>id!==approved.ids[i])){
     review={session:current?.session,ids:pending}
     return
    }
   }
   store.delete('live-today')
   store.put(active,'auth')
  },['settings','queue'],true)
  return review
 }
 approved=await attempt()
 if(!approved)return
 if(!approveTransfer(approved.ids.length)||await attempt())throw unauthorized()
}
export function unregister(expected){
 return settings(expected??null,true,store=>{
  store.delete('live-today')
  store.delete('auth')
 })
}
export function liveToday(expected,value){
 return settings(expected??null,value!==undefined,store=>value===undefined
  ?store.get('live-today'):store.put(value,'live-today'))
}
export function queue(mode,api,changed,auth){
 const list=async()=>(await run('queue','getAll')).filter(x=>x.mode===mode)
 const add=async text=>{
  const item={mode,text,rid:crypto.randomUUID(),at:stamp(),state:'new'}
  // A stale tab must not add text that a newly registered tab could send.
  if(mode==='live'){
   await settings(auth??null,true,(_,tx)=>tx.objectStore('queue').add(item),['settings','queue'])
  }else await run('queue','add',item)
  return item
 }
 let running
 async function drain(){
  let checked=false
  while(navigator.onLine){
   const [row]=await list()
   if(!row)return
   const {rid,at,text}=row
   if(mode==='live'){
    const active=await get('auth')
    if(!sameRegistration(active,auth))throw unauthorized()
    // Recheck the deployment even for requests accepted before a restart.
    if(!checked){await api.inbox();checked=true}
   }
   // A demo reload clears the in-memory server. Preserve accepted rows during retries.
   if(row.state==='new'||(mode==='demo'&&api.mock&&!api.mock.has(rid))){
    await api.enqueue({rid,at,text})
    row.state='accepted'
    await run('queue','put',row)
   }
   let result
   if(row.state==='checking'){
    result=await api.result({rid})
    if(!result.done){
     const entry=(await api.inbox()).items.find(x=>x.rid===rid)
     if(entry&&entry.status!=='대기')throw Error('처리 결과 확인 중')
    }
   }
   if(!result?.done){
    row.state='checking'
    await run('queue','put',row)
    result=await api.process({rid})
   }
   if(!result.done)throw Error('처리 결과 확인 중')
   await run('queue','delete',row.seq)
   await changed(result,row)
  }
 }
 function flush(){
  if(!running)running=(navigator.locks?navigator.locks.request('bami-'+mode,drain):drain()).finally(()=>{running=null})
  return running
 }
 return {list,add,flush}
}
