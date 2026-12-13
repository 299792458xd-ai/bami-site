// One user-initiated attempt. No recording, persistence or automatic submission.
export function dictate({Recognition,online=true,localOnly=false,onText,onState}){
 if(!Recognition){onState('unsupported');return ()=>{}}
 const engine=new Recognition()
 if((localOnly||!online)&&!('processLocally' in engine)){
  onState('local-unavailable')
  return ()=>{}
 }
 if(localOnly||!online)engine.processLocally=true
 engine.lang='ko-KR'
 engine.interimResults=false
 engine.continuous=false
 let ended=false
 function finish(state){
  if(ended)return
  ended=true
  onState(state)
 }
 engine.onresult=e=>{
  if(ended)return
  const result=e.results[e.resultIndex??0]
  if(!result?.isFinal)return
  const text=result[0]?.transcript?.trim()
  finish(text?'ready':'empty')
  if(text)onText(text)
 }
 engine.onerror=e=>finish(e.error||'error')
 engine.onend=()=>finish('empty')
 onState('listening')
 try{engine.start()}catch{finish('error')}
 return ()=>{if(!ended){finish('cancelled');engine.abort()}}
}
