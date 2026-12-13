import {missing} from '../model.js'
// 화면 시연용 합성 데이터. 실서버에 연결하지 않는다.
export const demo={query:'양평에서 국밥',address:{id:'a:demo',name:'경기도 화성시 동탄대로 181'},alias:'헬스장',placeholder:'예: 내일 7시 동탄 헬스장 1시간'}
const gym='내일 7시 동탄 헬스장 1시간',book='수특 영어 3강 들었어'
const choices=[{id:'p3',label:'2027 수능특강 영어',sub:'EBS · 어제 2강까지 완료'},{id:'p5',label:'수능특강 영어독해연습',sub:'EBS · 진도 0강'},{id:'new',label:'수특 영어',sub:'새 강좌로 추가'}]
const conflict={title:'저녁 식사',time:'19:30',end:'20:30',options:['move','cancel','keep'],moveTo:'20:00',moveAt:1797159600000,more:0}
const meals=[
 {id:'m:213',type:'eat',name:'양평 옥천고읍 순대국',area:'양평군 옥천면',tag:'한식',links:[{t:'카카오맵',u:'https://map.kakao.com/link/search/'+encodeURIComponent('양평 국밥')},{t:'네이버 지도',u:'https://map.naver.com/p/search/'+encodeURIComponent('양평 국밥')}],rating:{main:4.4,google:4.5},mine:4.5,visits:2,saved:false,parking:'주차 가능',carMin:14,menu:'순대국밥',kcal:640,protein:32},
 {id:'m:88',type:'eat',name:'개군 할머니 토종순대국',area:'양평군 개군면',tag:'한식',rating:{main:4.2,google:4.3},parking:'주차장 넓음',carMin:19,menu:'토종순대국',kcal:680,protein:30},
 {id:'ph:12',type:'pharmacy',name:'동탄 온누리약국',openNow:true,until:'23:00',walkMin:7,km:0.4,links:[]}]
const model={
 buys:[{row:2,label:'연필'}],books:[{row:2,label:'예시 교재',status:'필요'}],
 plan:[{key:'sample',label:'예시 계획'}],recent:[{row:2,kind:'기록',text:'예시 메모'}],
 day:{ymd:'2026-12-10'},weather:{ok:true,summary:'맑음 4° / 12°'},morning:['미세먼지 좋음 · 특보·공휴일 없음'],
 events:{today:[{title:'대치동 학원',time:'18:00',end:'20:00',place:'학원'},{title:'수면 계획 (기상까지 포함)',time:'01:00',end:'07:00'}],tomorrow:[]},
 todos:[{row:1,label:'아침 물 500ml & 비타민',done:true,sub:'08:10'},{row:2,label:'영어 단어 40개 복습',sub:'공부'},{row:3,label:'체중 재고 기록하기',sub:'몸'}],
 study:{dday:340,lag:[{subject:'수학',course:'미적분',lag:3},{subject:'영어',course:'수능특강',lag:1}],progress:[{row:2,label:'뉴런 미적분',current:13,total:24},{row:3,label:'2027 수능특강 영어',current:3,total:20}],todayDone:['국어 독서 1강']},
 reviewItems:[{row:3,label:'미적분 치환적분 3문제'}],diet:{kcal:1420,protein:98},body:{target:{kcal:2100,protein:[140,160]}},weightTrend:{last:71.4,diff7:-0.4},life:{sleep:'7시간 10분',workout:['어제 걷기 30분']}}
export function mockServer(options={}){
 const history=[],results=new Map(),data=structuredClone(model),food=structuredClone(meals)
 const places=[{alias:'집',name:'경기도 화성시 동탄순환대로 21길'},{alias:'헬스장',name:demo.address.name},{alias:'학원',name:'서울시 강남구 도곡로 405'}]
 const picks=new Map()
 const items=[
 {rid:'demo0001',text:gym,at:'2026-12-10 20:21',status:'초안',need:'conflict',why:"기존 '저녁 식사'와 겹쳐요"},
 {rid:'demo0002',text:book,at:'2026-12-10 19:45',status:'초안',need:'choice',why:'강좌가 여러 개 검색됐어요'},
 {rid:'demo0003',text:'점심 닭가슴살 샐러드 먹음',at:'2026-12-10 12:30',status:'처리됨',kind:'식단',summary:'식단 기록 (380 kcal · 단백질 34g)',undo:true},
 {rid:'demo0004',text:demo.query+' 먹을 곳',at:'2026-12-10 11:15',status:'처리됨',summary:'외식 후보 2곳'},
 {rid:'demo0005',text:'내일 대치동 학원 출발 알림',at:'2026-12-10 08:55',status:'실패',why:'이동시간 조회 실패'}]
 const schedule={title:'동탄 헬스장',kind:'일정',state:'conflict',time:'19:00',end:'20:00',date:'내일',conflict}
 const course={title:book,kind:'공부',op:'log',state:'choice',choices}
 function draft(row,...parts){
  const list=parts.map((part,n)=>({n,op:'add',...part}))
  const message='확인할 초안 '+list.length+'건'
  Object.assign(row,{status:'초안',summary:message,kind:list[0].kind,need:list.find(x=>['choice','conflict'].includes(x.state))?.state})
  const response={rid:row.rid,done:true,draft:true,items:list,message,status:row.status}
  results.set(row.rid,response);return response
 }
 draft(items[0],schedule)
 draft(items[1],course)
 function reply(action,p){
  const {rid,id}=p,r=items.find(x=>x.rid===rid),done={message:'완료'}
  const fail=message=>({ok:false,message})
  const invalid=fail('처리 상태를 확인해 주세요')
  function result(){
   if(!r||['대기','처리중'].includes(r.status))return {done:false}
   return {...(results.get(rid)||{rid,done:true,message:r.summary||r.why||r.status}),status:r.status}
  }
  switch(action){
   case 'enqueue':
    if(!r)items.unshift({rid,text:p.text,at:p.at,status:'대기'})
    return {queued:true,dup:!!r,rid,message:'접수됨'}
   case 'process':
    if(!r)return invalid
    if(r.status!=='대기')return result()
    if(r.text==='복합 예시')return draft(r,schedule,course,{kind:'식단',op:'log',state:'ready',title:'닭가슴살 샐러드',sub:'점심'})
    if(r.text.endsWith('?')){
     Object.assign(r,{status:'처리됨',summary:'예시 답변 · 오늘 일정 '+data.events.today.length+'건'})
     return {...result(),draft:false}
    }
    return draft(r,{state:'ready',title:r.text,kind:'기록',op:'log'})
   case 'result':return result()
   case 'inbox':return {items:items.slice(0,20)}
   case 'confirm':{
    if(!r||!['초안','보류'].includes(r.status))return invalid
    const list=result().items, payload={skip:[],picks:{},conflicts:{},...p}
    const absent=missing(list,payload)
    if(absent.length)return {...fail('고를 게 남았어요'),missing:absent}
    const kept=list.filter(x=>!payload.skip.includes(x.n))
    if(!kept.length)return reply('discard',p)
    const lines=kept.map(x=>({n:x.n,ok:true,message:x.title+' 확정'}))
    for(const x of kept)if(x.op==='add'&&x.kind==='일정'&&x.date===data.day.ymd)data.events.today.push({...x,id:rid})
    const message=lines.map(x=>x.message).join('\n')
    Object.assign(r,{status:'처리됨',undo:true,need:null,why:'',summary:lines[0].message})
    results.set(rid,{rid,done:true,draft:false,message,results:lines,failed:0})
    return result()
   }
   case 'hold':case 'discard':case 'undo':case 'retry':{
    const allowed={hold:['초안'],discard:['초안','보류','대기','실패'],undo:['처리됨','확인필요'],retry:['실패']}
    if(!r||!allowed[action].includes(r.status))return invalid
    r.status={hold:'보류',discard:'취소',undo:'되돌림',retry:'대기'}[action]
    if(action!=='hold'){results.delete(rid);Object.assign(r,{why:'',summary:r.status,undo:false,need:null})}
    if(action==='undo')data.events.today=data.events.today.filter(x=>x.id!==rid)
    return {rid,status:r.status,message:r.status}
   }
   case 'today':return {model:data}
   case 'act':{
    if(p.type==='plan'){
     const item=data.plan.find(x=>x.key===p.key2)
     if(!item||item.done)return invalid
     item.done=true
     return done
    }
    const list={todo:data.todos,review:data.reviewItems,lecture:data.study.progress,
     buy:data.buys,fix:data.recent,book:data.books}[p.type]
    const target=Array.isArray(list)&&list.find(x=>x.row===p.row)
    if(!target||target.done)return invalid
    if(p.type==='book'){
     if(!['주문','있음'].includes(p.value))return invalid
     target.status=p.value
     return done
    }
    if(p.type==='fix'){
     if(typeof p.kind!=='string'||!p.kind.trim())return invalid
     target.kind=p.kind.trim()
     return done
    }
    if(p.type==='lecture'){target.current++;target.done=target.current>=target.total}
    else {target.done=true;if(p.type==='review'&&['O','T','X'].includes(p.grade))target.grade=p.grade}
    return done
   }
   case 'night':{
    const before=data.todos.length
    data.todos=data.todos.filter(x=>x.done||!p.carry.includes(x.row))
    const moved=before-data.todos.length
    return {moved,message:moved+'건 내일로'}
   }
   case 'places':return {places}
   case 'placeSearch':case 'placeHere':return {results:[{...demo.address,type:'address'},...places.map((x,i)=>({name:x.name,id:'k:'+i,type:'place'}))].filter(x=>!p.q||x.name.includes(p.q))}
   case 'placeSave':case 'placeRemove':{
    const name=id===demo.address.id?demo.address.name:places.find((x,i)=>id==='k:'+i)?.name
    if(action==='placeSave'&&!name)return invalid
    const i=places.findIndex(x=>x.alias===p.alias)
    if(i>=0)places.splice(i,1)
    if(action==='placeSave')places.push({alias:p.alias,name,type:id.startsWith('k:')?'place':'address'})
    return done
   }
   case 'find':return {results:[...food,...places.map(x=>({name:x.alias,sub:x.name,type:'mine',id:'pl:'+x.alias}))].filter(x=>(p.filter==='all'||p.filter===x.type)&&(!p.q||p.q===demo.query||p.q===demo.query.replace('에서','')||p.q.split(/\s+/).every(w=>[x.name,x.area,x.sub,x.menu].join(' ').includes(w))))}
   case 'bookmark':return fail('아직 준비 중')
   case 'eatPick':{
    const list=food.filter(x=>x.type==='eat'&&p.ids.includes(x.id)).map(({id,name})=>({id,name}))
    if(list.length<2||list.length>10)return fail('2~10곳을 골라 주세요')
    const pickId=crypto.randomUUID()
    picks.set(pickId,list)
    return {pickId,items:list}
   }
   case 'eatFinal':{
    if(r)return result()
    const selected=food.find(x=>x.id===id)
    if(!selected||p.pickId&&!picks.get(p.pickId)?.some(x=>x.id===id))return invalid
    const row={rid:rid||crypto.randomUUID(),text:selected.name,at:p.date+' '+p.time}
    items.unshift(row);return draft(row,{kind:'일정',title:[p.meal,row.text].filter(Boolean).join(' '),state:'ready',date:p.date,time:p.time})
   }
   case 'status':return {lastProcessed:'2026-12-10 21:31:02',waiting:items.filter(x=>x.status==='대기').length,drafts:items.filter(x=>['초안','보류'].includes(x.status)).length,aiToday:12,aiLimit:300,failures:items.filter(x=>x.status==='실패'),keys:[{name:'Apps Script 처리 서버',ok:true},{name:'AI',ok:true},{name:'카카오 이동시간 API 키',ok:false,lastError:'최근 호출 실패'}]}
   default:return fail('아직 준비 중')
  }
 }
 return {history,has:rid=>items.some(x=>x.rid===rid),async request(action,p={}){
  await new Promise(resolve=>setTimeout(resolve,options.delay??1000+Math.random()*2000))
  if(options.offline||Math.random()<Number(options.fail||0))throw new TypeError('offline')
  if(options.unauthorized)return {ok:false,error:'unauthorized',message:'다시 등록 필요',ver:'demo'}
  history.push({action,rid:p.rid})
  return structuredClone({ok:true,ver:'demo',...reply(action,p)})
 }}
}
