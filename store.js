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
export function queue(mode,api,changed,auth){
 const list=async()=>(await run('queue','getAll')).filter(x=>x.mode===mode)
 const add=async text=>{
  const item={mode,text,rid:crypto.randomUUID(),at:stamp(),state:'new'}
  await run('queue','add',item)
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
    if(!active||active.key!==auth?.key||active.api!==auth?.api)return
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
