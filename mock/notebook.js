// This isolated mock is intentionally never imported by the live client.
import {validate,search,calendar,report,briefing} from '../planner.js'
export function notebook(seed=[]){
 const rows=new Map(),versions=new Map(),memory=new Map()
 function add(record){
  const row=structuredClone(validate(record))
  if(rows.has(row.id))throw Error('duplicate')
  row.revision=1
  rows.set(row.id,row)
  versions.set(row.id,[])
  return structuredClone(row)
 }
 seed.forEach(add)
 function check(id,revision){
  const row=rows.get(id)
  if(!row||row.revision!==revision)throw Error('stale')
  return row
 }
 function edit(id,revision,patch){
  const old=check(id,revision)
  if(old.deleted||['id','revision','deleted'].some(k=>Object.hasOwn(patch,k)))throw Error('invalid edit')
  const updated=validate({...old,...structuredClone(patch),revision:revision+1})
  versions.get(id).push(old)
  rows.set(id,updated)
  return structuredClone(updated)
 }
 function remove(id,revision){
  const row=check(id,revision)
  if(row.deleted)throw Error('deleted')
  versions.get(id).push(row)
  rows.set(id,{...row,deleted:true,revision:revision+1})
  return revision+1
 }
 function restore(id,revision){
  check(id,revision)
  const previous=versions.get(id).pop()
  if(!previous)throw Error('no history')
  const row={...previous,revision:revision+1}
  rows.set(id,row)
  return structuredClone(row)
 }
 const visible=()=>Array.from(rows.values()).filter(x=>!x.deleted)
 function remember(kind,key,value){
  if(!['place','food','rule','routine'].includes(kind)||typeof key!=='string'||!key.trim()||
   typeof value!=='string'||!value.trim())throw Error('memory')
  memory.set(kind+'|'+key,{kind,key,value})
 }
 // Only return suggestions. A caller must explicitly choose what to remember.
 function suggest(min=2){
  const counts=new Map()
  for(const row of visible()){
   if(row.planned&&!row.done)continue
   for(const [kind,label] of [['place',row.place],['food',row.menu],['routine',row.title]]){
    const value=label?.trim()
    if(!value||memory.has(kind+'|'+value))continue
    const key=kind+'|'+value
    if(!counts.has(key))counts.set(key,{kind,value,count:0})
    counts.get(key).count++
   }
  }
  return [...counts.values()].filter(x=>x.count>=min).sort((a,b)=>b.count-a.count)
 }
 return {add,edit,remove,restore,trash:()=>structuredClone([...rows.values()].filter(x=>x.deleted)),
  search:q=>search(visible(),q),calendar:(d,u)=>calendar(visible(),d,u),
  report:(d,u)=>report(visible(),d,u),briefing:m=>briefing(m,visible()),
  remember,forget:(kind,key)=>memory.delete(kind+'|'+key),memories:()=>structuredClone([...memory.values()]),suggest}
}
