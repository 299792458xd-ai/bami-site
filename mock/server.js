// 화면 시연용 합성 데이터. 실서버에 연결하지 않는다.
export const demo={query:'양평에서 국밥',address:{id:'a:demo',name:'경기도 화성시 동탄대로 181'},alias:'헬스장',placeholder:'예: 내일 7시 동탄 헬스장 1시간'}
const gym='내일 7시 동탄 헬스장 1시간',book='수특 영어 3강 들었어'
const choices=[{id:'p3',label:'2027 수능특강 영어',sub:'EBS · 어제 2강까지 완료'},{id:'p5',label:'수능특강 영어독해연습',sub:'EBS · 진도 0강'}]
const conflict={title:'저녁 식사',time:'19:30',end:'20:30',options:['move','cancel','keep'],moveTo:'20:10'}
const meals=[
 {id:'m:213',type:'eat',name:'양평 옥천고읍 순대국',area:'양평군 옥천면',rating:{kakao:4.4,google:4.5},mine:4.5,visits:2,saved:false,parking:'주차 가능',carMin:14,menu:'순대국밥',kcal:640,protein:32},
 {id:'m:88',type:'eat',name:'개군 할머니 토종순대국',area:'양평군 개군면',rating:{kakao:4.2,google:4.3},parking:'주차장 넓음',carMin:19,menu:'토종순대국',kcal:680,protein:30},
 {id:'ph:12',type:'pharmacy',name:'동탄 온누리약국',openNow:true,until:'23:00',carMin:6}]
const model={day:{ymd:'2026-12-10'},weather:{ok:true,summary:'맑음 4° / 12°'},morning:['미세먼지 좋음 · 특보·공휴일 없음'],
 today:[{title:'대치동 학원',time:'18:00',end:'20:00',sub:'18:00 ~ 20:00 (2시간)',trip:{depart:'17:15',carMin:38}},{title:'수면 계획 (기상까지 포함)',sub:'01:00 취침 ~ 07:00 기상 · 6시간'}],
 todos:[{row:1,label:'아침 물 500ml & 비타민',done:true,sub:'08:10'},{row:2,label:'영어 단어 40개 복습',sub:'공부'},{row:3,label:'체중 재고 기록하기',sub:'몸'}],
 study:{dday:340,lag:{국어:0,수학:3,영어:1,탐구:0},progress:[{row:1,label:'뉴런 미적분 14강',sub:'어제 밀린 강의 · 52분'},{row:2,label:'2027 수능특강 영어 4강',sub:'오늘 계획 · 38분'}]},
 reviewItems:[{row:3,label:'미적분 치환적분 3문제'}],diet:{kcal:1420,protein:98},body:{kcal:2100,protein:140,weightTrend:'71.4 kg (-0.4)'},life:{sleep:'7시간 10분',exercise:'월 · 수 · 목 (3일)'}}
export function mockServer(options={}){
 const history=[],results=new Map(),data=structuredClone(model),food=structuredClone(meals)
 const places=[{alias:'집',name:'경기도 화성시 동탄순환대로 21길'},{alias:'헬스장',name:demo.address.name},{alias:'학원',name:'서울시 강남구 도곡로 405'}]
 const items=[
 {rid:'demo0001',text:gym,at:'2026-12-10 20:21',status:'초안',need:'conflict',why:"기존 '저녁 식사'와 겹쳐요"},
 {rid:'demo0002',text:book,at:'2026-12-10 19:45',status:'초안',need:'choice',why:'강좌가 2개 검색됐어요'},
 {rid:'demo0003',text:'점심 닭가슴살 샐러드 먹음',at:'2026-12-10 12:30',status:'처리됨',kind:'식단',summary:'식단 기록 (380 kcal · 단백질 34g)',undo:true},
 {rid:'demo0004',text:demo.query+' 먹을 곳',at:'2026-12-10 11:15',status:'대기'}]
 let failures=[{rid:'demo0005',text:'내일 대치동 학원 출발 알림',at:'2026-12-10 20:55',why:'이동시간 조회 실패'}]
 function draft(row,item){
  row.status='초안'
  const response={rid:row.rid,done:true,draft:true,items:[{n:0,op:'add',...item}],message:'확인 필요'}
  results.set(row.rid,response);return response
 }
 draft(items[0],{title:'동탄 헬스장',state:'conflict',time:'19:00',end:'20:00',date:'내일',conflict})
 draft(items[1],{title:book,state:'choice',choices})
 function reply(action,p){
  const {rid,id}=p,r=items.find(x=>x.rid===rid),done={message:'완료'}
  switch(action){
   case 'enqueue':
    if(!r)items.unshift({rid,text:p.text,at:p.at,status:'대기'})
    return {queued:true,dup:!!r,rid,message:'접수됨'}
   case 'process':
    if(results.has(rid))return results.get(rid)
    if(!r)return {ok:false,message:'입력이 없어요'}
    return draft(r,{state:'ready',title:r.text,kind:'기록',op:'log'})
   case 'result':return results.get(rid)||{done:false}
   case 'inbox':return {items:items.slice(0,20)}
   case 'confirm':{
    const missing=results.get(rid).items.filter(x=>!p.skip?.includes(x.n)&&((x.state==='choice'&&!p.picks?.[x.n])||(x.state==='conflict'&&!p.conflicts?.[x.n])))
    if(missing.length)return {ok:false,missing:missing.map(x=>x.n),message:'고를 게 남았어요'}
    Object.assign(r,{status:'처리됨',undo:true,need:null,why:'',summary:'확정'})
    return {rid,results:[{ok:true,n:0,message:'확정'}],message:'확정'}
   }
   case 'hold':r.status='보류';return done
   case 'discard':case 'undo':Object.assign(r,{status:'취소',undo:false,need:null,summary:'취소'});return done
   case 'retry':if(!r)items.unshift({...failures.find(x=>x.rid===rid),status:'대기'})
    failures=failures.filter(x=>x.rid!==rid);results.delete(rid);return done
   case 'today':return {model:data}
   case 'act':{
    const list={todo:data.todos,review:data.reviewItems,lecture:data.study.progress}[p.type]
    const target=list?.find(x=>x.row===p.row)
    if(target)target.done=true
    return done
   }
   case 'night':data.todos=data.todos.filter(x=>!p.carry.includes(x.row));return {message:p.carry.length+'건 내일로'}
   case 'places':return {places}
   case 'placeSearch':case 'placeHere':return {results:[{...demo.address,type:'address'},...places.map((x,i)=>({name:x.name,id:'k:'+i,type:'place'}))].filter(x=>!p.q||x.name.includes(p.q))}
   case 'placeSave':case 'placeRemove':{
    const name=id===demo.address.id?demo.address.name:places.find((x,i)=>id==='k:'+i)?.name
    const i=places.findIndex(x=>x.alias===p.alias)
    if(i>=0)places.splice(i,1)
    if(action==='placeSave')places.push({alias:p.alias,name})
    return done
   }
   case 'find':return {results:[...food,...places.map(x=>({...x,type:'mine',id:x.alias}))].filter(x=>(p.filter==='all'||p.filter===x.type)&&(!p.q||p.q===demo.query||[x.name,x.area,x.alias].join(' ').includes(p.q)))}
   case 'bookmark':food.find(x=>x.id===id).saved=p.on;return {saved:p.on}
   case 'eatPick':return {pickId:'pk1'}
   case 'eatFinal':{
    const row={rid:crypto.randomUUID(),text:food.find(x=>x.id===id).name,at:p.date+' '+p.time}
    items.unshift(row);return draft(row,{title:row.text,state:'ready',date:p.date,time:p.time})
   }
   case 'status':return {lastProcessed:'2026-12-10 21:31:02',failures,keys:[{name:'Apps Script 처리 서버',ok:true},{name:'구글 캘린더 · 시리 단축어',ok:true},{name:'카카오 이동시간 API 키',ok:false,lastError:'최근 호출 실패'}]}
   default:return {ok:false,message:'아직 준비 중'}
  }
 }
 return {history,async request(action,p={}){
  await new Promise(resolve=>setTimeout(resolve,options.delay??1000+Math.random()*2000))
  if(options.offline||Math.random()<Number(options.fail||0))throw new TypeError('offline')
  if(options.unauthorized)return {ok:false,error:'unauthorized',message:'다시 등록 필요',ver:'demo'}
  history.push({action,rid:p.rid})
  return structuredClone({ok:true,ver:'demo',...reply(action,p)})
 }}
}
