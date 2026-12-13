import {client,registration,stamp} from './api.js'
import {get,set,open,queue,register,unregister,liveToday,checkRegistration} from './store.js'
import {icon} from './icons.js'
import {restaurantCard} from './restaurant.js'
import {cuisines,filtered,searchTerms} from './dining.js'
import {summary,nutrients,missing,mapUrl} from './model.js'
import {demo} from './mock/server.js'

const $=(s,e=document)=>e.querySelector(s), all=(s,e=document)=>[...e.querySelectorAll(s)]
const app=$('#app'),dialog=$('dialog'),notice=$('#notice')
const make=(name,t='')=>Object.assign(document.createElement(name),{textContent:t})
const put=(el,t)=>{el.textContent=t??'—';return el}
const clone=e=>e.cloneNode(true),tpl=id=>clone($('#'+id).content.firstElementChild)
const children=e=>[...e.children], first=e=>e.firstElementChild,last=e=>e.lastElementChild
const hm=at=>{const [h,m]=String(at).slice(11,16).split(':');return m?(+h>=12?'오후 ':'오전 ')+(+h%12||12)+':'+m:''}
const pending=r=>['확인필요','초안','보류','실패','대기','처리중'].includes(r.status)
let session,api,q,mode,config={},generation=0,inboxRead=0,rows=[],model,authError=false,receipt,toastTimer,retryTimer,prior='input',route,draftText=''
const online=()=>navigator.onLine&&!(mode==='demo'&&config.offline)
function toast(msg){
 if(dialog.open){
  const info=$('[role=alert]',dialog)||make('p')
  info.setAttribute('role','alert');dialog.append(put(info,msg));info.scrollIntoView({block:'nearest'});return
 }
 put(notice,msg);notice.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>notice.hidden=true,3500)
}
function error(e){
 if(e.code==='unauthorized'){authError=true;render();return}
 toast(e instanceof TypeError?'연결을 확인해 주세요':e.message)
}
function bind(el,fn){
 el.tabIndex=0
 if(!el.matches('button,a,input'))el.setAttribute('role','button')
 el.onclick=async ev=>{
  ev.preventDefault()
  if(el.ariaBusy==='true')return
  el.ariaBusy='true'
  try{await fn(ev)}catch(e){error(e)}finally{el.ariaBusy='false'}
 }
}
document.addEventListener('keydown',e=>{
 if(e.target.matches('[role=button]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}
})
function modal(title){
 dialog.replaceChildren(make('h2',title))
 dialog.setAttribute('aria-label',title);dialog.scrollTop=0
 notice.hidden=true
 const add=(name,fn)=>{const b=make('button',name);bind(b,fn);dialog.append(b);return b}
 if(!dialog.open)dialog.showModal()
 return add
}
function close(){dialog.close()}
function settings(){
 const add=modal('설정')
 dialog.append(make('p',api.mock?'실제 데이터 아님 · 예시 데이터':'이 기기에 등록됨'))
 if(api.mock){
  for(const [key,text] of [['offline','오프라인'],['unauthorized','인증 실패']]){
   add((config[key]?'✓ ':'')+text,()=>{config[key]=!config[key];save()})
  }
  const delays=[undefined,1000,2000,3000]
  const delay=delays.includes(config.delay)?config.delay:undefined
  add('응답 지연 '+(delay?delay/1000:'1~3')+'초',()=>{
   config.delay=delays[(delays.indexOf(delay)+1)%delays.length];save()
  })
  add('실패율 '+(config.fail||0)*100+'%',()=>{config.fail=({0:0.5,0.5:1,1:0})[config.fail||0];save()})
 }
 function save(){try{localStorage.setItem('demo-settings',JSON.stringify(config))}catch{}authError=false;close();render();flush()}
 if(!api.mock)add('등록 해제',async()=>{
  if(!confirm('기기 등록 정보와 오늘 캐시를 지울까요? 전송 대기 중인 입력은 남아요.'))return
  clearTimeout(retryTimer)
  await unregister(session)
  history.replaceState(null,'',location.pathname+'#input');location.reload()
 })
 add('닫기',close)
}
function toggle(a,b,fn){
 const c1=a.className,c2=b.className
 for(const [j,x] of [a,b].entries())bind(x,()=>{
  a.className=j?c2:c1;b.className=j?c1:c2
  a.setAttribute('aria-selected',!j);b.setAttribute('aria-selected',!!j)
  fn(!!j)
 })
}
function badge(root){
 const n=rows.filter(pending).length,b=$('#badge',root)
 if(b){put(b,n);b.hidden=!n}
}
async function flush(){
 clearTimeout(retryTimer)
 if(!q||!online()||authError)return
 try{
  await q.flush()
  if((await q.list()).length)retryTimer=setTimeout(flush,15000)
 }catch(e){
  error(e)
  if(!authError&&e.code!=='version')retryTimer=setTimeout(flush,15000)
 }finally{if(route==='input'&&$('#sync-offline-btn'))await inputCount(app)}
}
async function inputCount(root){
 const b=$('#sync-offline-btn',root),n=(await q.list()).length
 if(!b)return
 const s=b.closest('section')
 s.hidden=!n;put($('h2',s),'오프라인 대기함 '+n+'건')
 const card=$('#instant-receipt-card',root)
 card.parentElement.hidden=!receipt
 if(receipt){
  first(first(card)).style.width=receipt.complete?'100%':online()?'50%':'0%'
  put($('#receipt-text',root),receipt.text)
  put($('#receipt-text',card).previousElementSibling,receipt.label)
 }
}
async function updateInbox(){
 const id=generation,seq=++inboxRead
 const hint=route==='input'&&$('.empty',app)
 if(hint&&!rows.length)put(hint,'불러오는 중…')
 let res
 try{res=await api.inbox()}catch(e){
  if(id!==generation||seq!==inboxRead)return
  if(hint&&!rows.length)put(hint,'최근 보낸 문장을 불러오지 못했어요')
  throw e
 }
 if(id!==generation||seq!==inboxRead)return
 rows=res.items
 badge(app)
 if(route==='input'&&$('#bami-input'))sent(app)
}
function sent(root){
 const section=$('main',root).children[2],cards=all('article',tpl('page-input')).slice(2)
 all('article,.empty',section).forEach(x=>x.remove())
 const filtered=$('#filter-action',root).getAttribute('aria-selected')==='true'
 put(last(first(section)),'최근 20건')
 const needed=rows.filter(pending)
 put($('#filter-all span',root),'전체 '+rows.length+'건')
 put($('#filter-action span',root),'확인 필요 '+needed.length+'건')
 for(const row of filtered?needed:rows){
  const kind=row.need==='choice'?1:pending(row)?0:2
  const a=clone(cards[kind]);section.append(a)
  put($('h3',a),row.text);put($('p',a),[hm(row.at),row.status==='처리됨'?'처리 완료':row.status].filter(Boolean).join(' · '))
  const foot=last(a)
  put(first(foot),row.why||row.summary||row.status)
  if(kind===2){
   if(row.status==='처리됨'){
    put(last(foot),'결과 확인')
    bind(last(foot),()=>details(row))
   }else last(foot).remove()
  }

 }
 if(!section.querySelector('article')){const p=make('p',filtered?'확인할 문장이 없어요':online()?'보낸 문장이 없어요':'오프라인 · 연결 후 확인할 수 있어요');p.className='empty';p.setAttribute('role','status');section.append(p)}
}
async function input(root){
 const field=$('#bami-input',root)
 field.value=draftText;field.oninput=()=>draftText=field.value
 if(api.mock)field.placeholder=demo.placeholder
 else put($('.meta',root),'확정 전 미리보기')
 field.maxLength=500
 bind($('#voice-btn',root),()=>{field.focus();toast('키보드의 마이크로 말해 주세요')})
 bind($('#send-btn',root),async()=>{
  const text=field.value.trim()
  if(!text)return field.focus()
  if(text.length>500)return toast('500자까지 보낼 수 있어요')
  let item
  try{item=await q.add(text)}
  catch(e){
   // Keep the unsent field available for copying if another tab changed registration.
   if(e.code==='unauthorized')return toast('등록이 바뀌었어요. 입력을 복사한 뒤 다시 열어 주세요.')
   throw e
  }
  if(field.value.trim()===text)field.value=draftText=''
  receipt={...item,label:online()?'기기에 저장됨 · 전송 중':'오프라인 대기함'}
  await inputCount(root);flush()
 })
 bind($('#sync-offline-btn',root),()=>online()?flush():toast('오프라인'))
 toggle($('#filter-all',root),$('#filter-action',root),()=>sent(root))
 sent(root);await inputCount(root)
}
function undoRow(row){
 if(confirm('이 입력 전체를 되돌릴까요? 기존 일정 변경, 식단, 강의 진도와 장소 등록은 되돌릴 수 없어요.'))return mutate('undo',{rid:row.rid})
}
function message(title,text){
 const add=modal(title);dialog.append(make('p',text));return add
}
async function details(row){
 const r=await api.result({rid:row.rid})
 const add=message('처리 결과',r.message||row.summary||row.status)
 if(row.undo)add('되돌리기',()=>undoRow(row))
 add('닫기',close)
}
const busy=new Set()
async function mutate(action,p){
 const key=p.rid||action
 if(busy.has(key))return
 busy.add(key)
 const id=generation
 try{
  let r=await api[action](p)
  if(action==='retry')r=await api.process({rid:p.rid})
  if(id!==generation)return
  close()
  const text=r.message||'완료'
  if(receipt&&receipt.rid===p.rid)receipt.label=r.draft?'초안 · 대기에서 확인':text.split('\n')[0]
  const refresh=render()
  if(['confirm','undo'].includes(action)||text.includes('⚠'))message(r.failed?'확인 필요':'처리 결과',text)('닫기',close)
  else toast(text)
  await refresh
 }finally{busy.delete(key)}
}
function plain(title,body){
 const box=make('article');box.className='box';box.append(make('h2',title),make('p',body||''));return box
}
function action(box,title,fn){const b=make('button',title);bind(b,fn);box.append(b);return b}
function inbox(root){
 const main=$('main',root),[calendar,course,undo,empty]=children(main)
 main.replaceChildren()
 const list=rows.filter(pending),id=generation
 put($('.meta',root),'확인 '+list.length+'건')
 const jobs=[]
 for(const row of list){
  const group=make('div');group.className='flex flex-col gap-gutter-card';main.append(group)
  const {rid,status}=row
  const discard=()=>confirm('이 입력 전체를 버릴까요?')&&mutate('discard',{rid})
  const box=plain(row.text,row.why||row.summary||status)
  group.append(box)
  if(status==='실패'||status==='대기'){
   action(box,status==='실패'?'다시 보내기':'처리하기',()=>mutate(status==='실패'?'retry':'process',{rid}))
   action(box,'버리기',discard)
  }else if(status==='확인필요')action(box,'결과 확인',()=>details(row))
  else if(status==='처리중')action(box,'다시 확인',render)
  else jobs.push(async()=>{
   try{
    const result=await api.result({rid})
    if(generation!==id)return
    if(!result.draft||!result.items?.length){
     put($('p',box),result.message||status);action(box,'다시 확인',render);return
    }
    group.replaceChildren()
    draftGroup(group,row,result.items,calendar,course,discard)
   }catch(e){
    if(id!==generation)return
    if(e.code==='unauthorized')return error(e)
    group.replaceChildren(box);put($('p',box),e.message);action(box,'다시 확인',render);action(box,'버리기',discard)
   }
  })
 }
 async function worker(){while(jobs.length&&id===generation)await jobs.shift()()}
 worker();worker()
 const prev=rows.find(r=>r.undo)
 if(prev){
  put($('h3',undo),'최근 기록 · '+(prev.kind||'입력'));put($('p',undo),prev.summary||prev.text)
  bind($('button',undo),()=>undoRow(prev));main.append(undo)
 }
 if(!list.length){empty.hidden=false;main.append(empty)}
}
function draftGroup(group,row,items,calendar,course,discard){
 const {rid}=row,picks={},conflicts={},skip=[],payload={rid,picks,conflicts,skip}
 const multi=items.length>1
 if(multi||row.status==='보류')group.append(plain(row.text,row.status+' · '+items.length+'건'+(row.status==='보류'?'\n지난 일정은 확정할 때 빠져요. 입력 위치는 1시간 뒤 집 기준으로 바뀌어요.':'')))
 for(const it of items){
  const c=it.conflict,n=it.n
  let card
  const when=x=>[x.date,[x.time,x.end].filter(Boolean).join(' ~ '),x.title,x.place].filter(Boolean).join(' · ')
  if(it.state==='conflict'&&c){
   card=clone(calendar)
   const a=first(card),details=children(a)[1]
   put($('h2',card),multi?it.title:row.text)
   put(last(last(first(first(details)))),when(it))
   put(last(last(first(last(details)))),when(c))
   put(first(children(a)[2]),"기존 '"+c.title+"'는 어떻게 할까요?"+(c.more?' (외 '+c.more+'건 겹침)':''))
   const buttons=all('[data-choice]',card)
   put(first(buttons[0]),(c.moveTo||'다른 시간')+'로 옮김')
   for(const b of buttons){
    b.hidden=!c.options.includes(b.dataset.choice)
    b.className=buttons[2].className
    b.setAttribute('aria-pressed','false')
    bind(b,()=>{
     conflicts[n]=b.dataset.choice
     for(const x of buttons){x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',x===b)}
    })
   }
   $('footer',a).remove()
  }else if(it.state==='choice'){
   card=clone(course)
   const box=$('#course-options',card),[yes,no]=children(box)
   put($('h2',card),it.title||row.text);put($('header p',card),'선택할 수 있는 항목이 '+it.choices.length+'개 있어요')
   function draw(){
    box.replaceChildren()
    for(const x of it.choices){
     const b=clone(picks[n]===x.id?yes:no);put($('h3',b),x.label);put($('p',b),x.sub||'')
     b.setAttribute('aria-pressed',picks[n]===x.id)
     bind(b,()=>{picks[n]=x.id;draw();box.children[it.choices.indexOf(x)].focus()});box.append(b)
    }
   }
   draw();$('button',card).remove()
  }else{
   card=plain(it.title||row.text,[it.kind,it.date,it.time,it.end,it.place,it.state==='info'?'확정 시 답변':''].filter(Boolean).join(' · '))
  }
  all('[id]',card).forEach(x=>x.removeAttribute('id'))
  const note=[it.op==='cancel'?'기존 일정 취소':it.op==='move'?'기존 일정 변경':'',it.sub,it.repeat,it.warn].filter(Boolean).join(' · ')
  if(note)(card.matches('section')?first(card):card).append(make('p',note))
  group.append(card)
  if(multi){
   const b=action(group,'이 항목 제외',()=>{
    const i=skip.indexOf(n)
    if(i<0)skip.push(n);else skip.splice(i,1)
    card.inert=i<0;card.classList.toggle('excluded',i<0)
    put(b,i<0?'다시 포함':'이 항목 제외');b.setAttribute('aria-pressed',i<0)
    put(save,caption())
   })
   b.className='minor'
  }
 }
 const footer=clone($('footer',calendar)),[hold,save]=children(footer)
 const caption=()=>multi?(items.length-skip.length)+'건 확정':items[0].state==='conflict'?'캘린더에 확정':'확정'
 save.removeAttribute('id');put(save,caption())
 bind(save,()=>{
  if(skip.length===items.length)return discard()
  const needs=missing(items,payload)
  if(needs.length)return toast(needs.map(n=>items.findIndex(x=>x.n===n)+1).join(', ')+'번째 항목을 먼저 골라 주세요')
  const changes=items.some(it=>!skip.includes(it.n)&&(['move','cancel'].includes(it.op)||['move','cancel'].includes(conflicts[it.n])))
  if(changes&&!confirm('기존 일정을 옮기거나 취소할까요? 이 변경은 되돌릴 수 없어요.'))return
  return mutate('confirm',payload)
 })
 if(row.status==='보류')hold.remove()
 else bind(hold,()=>mutate('hold',{rid}))
 const target=multi?group:last(group)
 const actions=target.matches('section')?first(target):target
 actions.append(footer)
 action(actions,'버리기',discard).className='minor'
}
function panels(current,a,b){
 toggle($('#tab-'+a,current),$('#tab-'+b,current),on=>{
  $('#panel-'+a,current).hidden=on;$('#panel-'+b,current).hidden=!on
 })
}
function today(root,m){
 panels(root,'morning','night')
 const [morning,night,events,tasks]=children($('main',root)),w=m.weather||{},{todos,open,count,rate,events:agenda}=summary(m)
 const day=new Date(m.day?.ymd+'T00:00:00Z')
 put($('.meta',root),isNaN(day)?'오늘':(day.getUTCMonth()+1)+'월 '+day.getUTCDate()+'일 '+'일월화수목금토'[day.getUTCDay()])
 put($('h2',morning),w.summary||w.place||w.why||'날씨 정보 없음')
 put($('p',morning),(m.morning||[]).join(' · '))
 const bar=last(first(morning))
 put(first(bar),count);put(last(bar),rate)
 put($('h2',night),open.length?'못 한 일 '+open.length+'건 내일로 넘길까요?':'남은 할 일이 없어요')
 const lines=children(first(night))[1],line=first(lines)
 lines.replaceChildren()
 const selected=new Set()
 for(const t of open){
  const l=clone(line),check=make('input')
  check.type='checkbox';check.setAttribute('aria-label',t.label+' 내일로 이동')
  put(first(l),t.label);last(l).replaceChildren(check);l.classList.add('carry')
  check.onchange=()=>check.checked?selected.add(t.row):selected.delete(t.row)
  lines.append(l)
 }
 const carry=$('#defer-btn',night)
 carry.disabled=!open.length
 bind(carry,()=>{
  if(!selected.size||selected.size>50)return toast('넘길 할 일을 1~50건 골라 주세요')
  if(confirm('선택한 '+selected.size+'건의 기한을 옮길까요? 새벽 5시 전에는 오늘로 옮겨요.'))return mutate('night',{carry:[...selected]})
 })
 bind(put($('#confirm-tomorrow-btn',night),'오늘 마무리'),()=>{
  const study=m.study?.todayDone||[]
  const lines=[[count,rate].filter(Boolean).join(' · '),...open.map(x=>'· '+x.label),
   '오늘 공부 '+study.length+'건',...study,'오늘 식단 · '+['kcal','protein'].map(k=>nutrients(m,k)[0]).join(' / '),'할 일 기한은 그대로예요.']
  message('오늘 마무리',lines.join('\n'))('닫기',close)
 })
 const cards=all('article',events);cards.forEach(x=>x.remove())
 put(last(first(events)),agenda.length+'건')
 for(let item of agenda){
  if(typeof item==='string')item={title:item}
  const a=clone(cards[item.trip?0:1])
  put($('h3',a),item.title);put($('p',a),item.sub||[item.allDay?'종일':[item.time,item.end].filter(Boolean).join(' ~ '),item.place].filter(Boolean).join(' · '))
  if(item.trip){put(first(last(a)),item.trip.depart+' 출발 알림');put(last(last(a)),'차로 '+item.trip.carMin+'분')}
  else if(!/수면|취침/.test(item.title)){
   first(first(a)).replaceChildren(clone($('.material-symbols-outlined',cards[0])))
   last(a).remove()
  }
  events.append(a)
 }
 put(last(first(tasks)),todos.length+'건')
 const list=last(tasks),[checked,divider,unchecked]=children(list)
 list.replaceChildren()
 todos.forEach((t,i)=>{
  const b=clone(t.done?checked:unchecked)
  put($('.todo-text',b),t.label);put(last(b),t.sub||(t.late?'기한 지남':''))
  b.disabled=!!t.done
  if(!t.done)bind(b,()=>mutate('act',{type:'todo',row:t.row}))
  if(i)list.append(clone(divider))
  list.append(b)
 })
}
function record(root,m){
 panels(root,'study','body')
 const study=m.study||{},[lag,lectures,review]=children($('#panel-study',root))
 put($('.meta',root),study.dday!=null?'수능 D-'+study.dday:'공부')
 const grid=last(lag),cells=children(grid);grid.replaceChildren()
 for(const [name,n] of summary(m).delays){
  const cell=clone(cells[n?1:0]);put(first(cell),name);put(last(cell),n?n+'강 밀림':'정상');grid.append(cell)
 }
 if(!grid.childElementCount)put(grid,study.lag?'밀린 강의가 없어요':'정보 없음')
 const list=last(lectures),samples=children(list);list.replaceChildren()
 const progress=(study.progress||[]).filter(x=>!x.done)
 put(last(first(lectures)),'총 '+progress.length+'개')
 progress.forEach((x,i)=>{
  const late=(Array.isArray(study.lag)?study.lag:[]).some(v=>v.course===x.course)
  const l=clone(samples[late?0:1])
  put(first(first(l)),x.label);put(last(first(l)),x.current!=null?x.current+' / '+(x.total??'—')+'강':x.sub||x.course||'')
  bind(l,()=>confirm(x.label+' 진도를 1강 올릴까요?')&&mutate('act',{type:'lecture',row:x.row}))
  list.append(l)
 })
 const item=m.reviewItems?.find(x=>!x.done)
 put($('h2',review),item?.label||'복습할 항목이 없어요')
 $('#grade-buttons',review).hidden=!item;$('#grade-status',review).hidden=!item
 all('button',review).forEach((b,i)=>bind(b,()=>mutate('act',{type:'review',row:item.row,grade:['O','T','X'][i]})))
 const [meal,life]=children($('#panel-body',root))
 children(last(meal)).forEach((el,i)=>{
  const [value,goal]=nutrients(m,i?'protein':'kcal')
  put(el.children[1],value);put(last(el),goal)
 })
 put(last(first(first(last(life)))),'수면')
 put(last(first(children(last(life))[1])),'최근 운동')
 const values=[m.life?.sleep,m.life?.exercise||m.life?.workout?.join(' · '),summary(m).weight]
 children(last(life)).forEach((el,i)=>put(last(el),values[i]||'—'))
}
async function coordinates(){
 if(api.mock)return {}
 if(!navigator.geolocation)throw Error('이 기기에서는 위치를 사용할 수 없어요')
 return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(
  p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude}),
  ()=>reject(Error('위치 권한과 연결을 확인해 주세요')),{timeout:10000}))
}
async function places(root){
 const {places}=await api.places(),s=last($('main',root)),templates=all('article',s)
 put($('.meta',root),'등록됨 '+places.length+'곳');put(last(first(s)),places.length+'곳')
 templates.forEach(x=>x.remove())
 places.forEach((x,i)=>{
  const a=clone(templates[i%3]);put($('h3',a),x.alias);put($('p',a),x.name)
  const b=$('button',a);b.setAttribute('aria-label',x.alias+' 삭제')
  bind(b,()=>confirm(x.alias+' 등록을 해제할까요?')&&mutate('placeRemove',{alias:x.alias}));s.append(a)
 })
 let choice=api.mock?demo.address:null
 const label=$('#selected-address',root),nick=$('#place-nickname-input',root)
 put(label,choice?.name||'지도에서 고르기');nick.value=api.mock?demo.alias:''
 const chips=all('.nick-chip',root)
 chips.forEach(b=>{b.className=chips.at(-1).className;bind(b,()=>{nick.value=b.textContent.trim();chips.forEach(x=>x.classList.toggle('selected',x===b))})})
 chips.forEach(b=>b.classList.toggle('selected',b.textContent.trim()===nick.value))
 async function search(here){
  let out
  if(here){
   out=await api.placeHere(await coordinates())
  }else{
   const add=modal('장소나 주소를 검색하세요')
   const query=make('input')
   query.type='search';query.placeholder='장소명 또는 주소';query.setAttribute('aria-label','장소명 또는 주소')
   dialog.append(query)
   const submit=add('검색',async()=>{
    const q=query.value.trim()
    if(!q)return query.focus()
    const results=await api.placeSearch({q})
    if(dialog.open&&dialog.contains(query))show(results)
   })
   submit.className='primary'
   query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit.click()}
   add('닫기',close);query.focus();return
  }
  if(root.isConnected)show(out)
 }
 function show(out){
  const add=modal(out.results.length?'장소 선택':'검색 결과가 없어요')
  for(const x of out.results)add(x.name+ (x.addr?' · '+x.addr:''),()=>{choice=x;put(label,x.name);close()})
  add('닫기',close)
 }
 toggle($('#mode-map',root),$('#mode-gps',root),on=>search(on).catch(error))
 bind(label,()=>search(false))
 bind($('#save-place-btn',root),()=>{
  const alias=nick.value.replace(/\s/g,'')
  if(alias.length>12)return toast('부르는 이름은 12자까지 가능해요')
  if(!choice||!alias)return toast('장소와 부르는 이름을 확인해 주세요')
  if(places.some(x=>x.alias===alias)&&!confirm(alias+'에 등록한 장소를 바꿀까요?'))return
  return mutate('placeSave',{id:choice.id,alias})
 })
}
function mealDialog(item,pickId){
 const add=modal(item.name),rid=crypto.randomUUID(),now=stamp()
 const field=(type,value,name)=>{
  const el=make('input');el.type=type;el.value=value;el.setAttribute('aria-label',name);dialog.append(el);return el
 }
 const noon=now.slice(11,16)<'12:30'
 const day=noon?now.slice(0,10):new Date(Date.now()+33*3600000).toISOString().slice(0,10)
 const date=field('date',day,'날짜'),time=field('time','12:30','시각'),meal=make('select')
 date.min=now.slice(0,10);meal.setAttribute('aria-label','식사')
 for(const name of ['아침','점심','저녁','간식','야식','브런치'])meal.append(make('option',name))
 meal.value='점심';dialog.append(meal)
 dialog.append(make('p','대기에서 확정하면 일정에 추가돼요.'))
 const primary=add('일정 초안 만들기',async()=>{
  if(!date.value||!time.value||date.value+' '+time.value<=stamp().slice(0,16))return toast('앞으로의 날짜와 시각을 골라 주세요')
  const result=await api.eatFinal({rid,id:item.id,pickId,date:date.value,time:time.value,meal:meal.value})
  if(!result.draft)return toast(result.message||'대기에서 결과를 확인해 주세요')
  if(dialog.contains(date)){close();location.hash='inbox'}
  else toast('대기에 외식 초안이 있어요')
 })
 primary.className='primary'
 add('닫기',close)
}
function directions(x,description){
 const add=message(x.name,description)
 for(const link of x.links||[]){
  const url=mapUrl(link.u)
  if(!url)continue
  const a=make('a',link.t||'지도 보기')
  a.href=url;a.target='_blank';a.rel='noopener noreferrer';dialog.append(a)
 }
 if(x.mine!=null)dialog.append(make('p','내 평점 '+Number(x.mine).toFixed(1)+' / 5.0'))
 if(!$('a',dialog))dialog.append(make('p','지도 링크가 없어요'))
 add('닫기',close)
}
async function find(root){
 const field=$('input',root),chips=all('.cat-chip',root),section=$('section',root),cards=children(section)
 field.value=api.mock?demo.query:''
 let active=0,seq=0
 const controls=make('div'),selected=new Set()
 const header=$('header',root),cats=$('#search-filters',root)
 const bar=make('div'),applied=make('div')
 bar.className='refine';applied.className='applied'
 cats.before(bar);cats.after(applied)
 controls.className='controls';section.before(controls)
 header.classList.add('find-header')
 const title=$('h1',root)
 put(title,'맛집과 장소 찾기')
 field.placeholder='동네와 메뉴, 약국, 내 장소 검색'
 field.enterKeyHint='search'
 const lookup=action(field.parentNode,'',()=>search(active,near))
 lookup.className='lookup';lookup.setAttribute('aria-label','검색');lookup.append(icon('search'))
 const scope=make('div')
 scope.className='search-scope';scope.setAttribute('role','group');scope.setAttribute('aria-label','위치 범위')
 bar.before(scope)
 const around=action(scope,'내 주변 보기',()=>search(active,true))
 const area=action(scope,'지역 검색',()=>search(active,false))
 around.prepend(icon('near_me'));area.prepend(icon('public'))
 const filters={rating:0,parking:false,order:'추천순',menu:''}
 let lastResult,near=false
 function refresh(){
  drawFilters()
  if(lastResult)draw(lastResult)
 }
 function update(key,value){
  filters[key]=value;close()
  if(key==='menu')return search(0,near)
  refresh()
 }
 function options(title,key,values){
  const add=modal(title)
  for(const [value,label] of values){
   const b=add(label,()=>update(key,value))
   b.setAttribute('aria-pressed',filters[key]===value)
  }
  add('닫기',close)
 }
 const rating=action(bar,'내 평점',()=>options('내 평점','rating',[[0,'전체'],[0.5,'평가한 곳'],[3.5,'3.5점 이상'],[4,'4.0점 이상'],[4.5,'4.5점 이상'],[5,'5.0점']]))
 rating.prepend(icon('pets'))
 const menu=action(bar,'메뉴 ▾',()=>{
  const add=modal('메뉴 선택')
  for(const [name,items] of cuisines){
   const grid=make('div');grid.className='menu-grid'
   dialog.append(make('h3',name),grid)
   for(const label of items){
    const b=action(grid,label,()=>update('menu',label===filters.menu?'':label))
    b.setAttribute('aria-pressed',label===filters.menu)
   }
  }
  add('닫기',close)
 })
 const sort=action(bar,'추천순 ▾',()=>options('정렬','order',['추천순','평점순','내 평점순','가까운순'].map(v=>[v,v])))
 const park=action(bar,'주차',()=>update('parking',!filters.parking))
 menu.prepend(icon('restaurant'))
 sort.replaceChildren(icon('sort'),make('span','추천순 ▾'))
 park.prepend(icon('local_parking'))
 function drawFilters(){
  scope.hidden=active===1||active===2
  around.setAttribute('aria-pressed',near)
  area.setAttribute('aria-pressed',!near)
  const {rating:min,parking,order,menu:dish}=filters
  bar.hidden=active!==0
  const entries=[[rating,'rating',min?min===0.5?'평가한 곳':min.toFixed(1)+'점 이상':'',0],[menu,'menu',dish,''],[sort,'order',order==='추천순'?'':order,'추천순'],[park,'parking',parking?'주차 가능':'',false]]
  applied.replaceChildren(make('span','적용됨'))
  put(last(sort),order+' ▾')
  for(const [b,key,label,value] of entries){
   b.setAttribute('aria-pressed',!!label)
   if(label)action(applied,label+' ×',()=>update(key,value)).setAttribute('aria-label',label+' 해제')
  }
  applied.hidden=bar.hidden||applied.childElementCount===1
  if(!applied.hidden)action(applied,'초기화',()=>{
   const requery=filters.menu
   for(const [,key,,value] of entries)filters[key]=value
   if(requery)return search(0,near)
   refresh()
  })
 }
 const choose=action(controls,'후보 고르기',async()=>{
  const id=seq
  const {pickId,items}=await api.eatPick({ids:[...selected]})
  if(id!==seq||!controls.isConnected)return
  const add=modal('한 곳을 골라 주세요')
  for(const x of items)add(x.name,()=>mealDialog(x,pickId))
  add('닫기',close)
 })
 const reset=action(controls,'비우기',()=>{selected.clear();count();if(lastResult)draw(lastResult)})
 function count(){
  reset.hidden=choose.hidden=!selected.size
  choose.disabled=selected.size<2
  put(choose,selected.size===1?'후보 1곳 · 한 곳 더 고르세요':'후보 '+selected.size+'곳 중 선택')
 }
 function candidate(x){
  const b=make('button')
  function mark(){
   const on=selected.has(x.id)
   b.className=on?'candidate selected':'candidate'
   b.setAttribute('aria-pressed',on)
   b.replaceChildren(icon(on?'check':'add'))
   b.setAttribute('aria-label',x.name+(on?' 후보 제외':' 후보 추가'))
  }
  mark()
  bind(b,()=>{
   if(selected.has(x.id))selected.delete(x.id)
   else if(selected.size===10)return toast('후보는 10곳까지 골라 주세요')
   else selected.add(x.id)
   mark();count()
  })
  return b
 }
 async function search(index,nearby=false){
  const id=++seq;active=index;near=index===1||nearby;lastResult=null
  put(title,['외식 찾기','문 연 약국','내 장소','전체 검색'][index])
  drawFilters()
  selected.clear();count();put(section,'찾는 중…')
  chips.forEach((x,i)=>{x.className=chips[3].className.replace(' chip','');x.classList.toggle('chip',i===index);x.setAttribute('aria-pressed',i===index)})
  const q=searchTerms(field.value,index===0?filters.menu:'',near&&index===0)
  const filter=['eat','pharmacy','mine','all'][index]
  let out
  try{
   const coords=nearby||index===1?await coordinates():{}
   if(seq!==id)return
   out=await api.find({q,filter,...coords})
  }catch(e){
   if(seq!==id)return
   if(e.code==='unauthorized')throw e
   put(section,e.message);return
  }
  if(seq!==id)return
  lastResult=out
  draw(out)
 }
 function draw(out){
  const results=active===0?filtered(out.results,filters):out.results
  put(title,['외식','문 연 약국','내 장소','검색 결과'][active]+' '+results.length+'곳')
  section.replaceChildren()
  if(out.message||!results.length)section.append(make('p',out.message||'검색 결과가 없어요'))
  for(const x of results){
   if(x.type==='mine'){section.append(plain(x.name,x.sub));continue}
   const drive=[x.km!=null?x.km+' km':'',x.carMin!=null?'차로 '+x.carMin+'분':'',x.walkMin!=null?'걸어서 '+x.walkMin+'분':''].filter(Boolean).join(' · ')
   if(x.type==='pharmacy'){
    const a=clone(cards[2]),sub=$('p',a)
    a.hidden=false;a.classList.remove('hidden');section.append(a);put($('h2',a),x.name)
    put(sub,[x.openNow?'지금 영업 중':'영업 정보 확인 필요',x.until?'~'+x.until:'',drive,x.phone].filter(Boolean).join(' · '))
    if(!x.openNow)last(a).remove()
    bind(a,()=>directions(x,sub.textContent));continue
   }
   section.append(restaurantCard(x,drive,{bind,action,candidate,dialog,modal,close,mealDialog,directions}))
  }
 }
 chips.forEach((c,i)=>bind(c,()=>{if(field.value===demo.query&&api.mock&&i!==0)field.value='';return search(i)}))
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)search(active,near).catch(error)}
 field.onsearch=()=>{if(!field.value)search(active,near).catch(error)}
 count();drawFilters()
 if(api.mock)await search(0)
 else put(section,'지역과 메뉴를 입력하거나 내 주변을 눌러 주세요')
}
async function status(root){
 const r=await api.status(),[time,keys,failed]=children($('main',root))
 bind($('#refresh-status-btn',root),render);put($('#last-run-time',time),r.lastProcessed||'처리 기록 없음')
 time.append(make('p','대기 '+r.waiting+'건 · 초안 '+r.drafts+'건 · AI '+r.aiToday+' / '+r.aiLimit))
 last(time).className='usage'
 put(last(first(keys)),r.keys.filter(x=>!x.ok).length+'건 확인 필요')
 const box=last(keys),templates=children(box);box.replaceChildren()
 for(const x of r.keys){
  const row=clone(templates[x.ok?0:2]);put(first(row),x.name)
  put(last(row),[x.ok?'연결됨':'확인 필요',x.checked,x.lastError?'최근 오류 '+[x.lastError,x.at].filter(Boolean).join(' · '):''].filter(Boolean).join('\n'))
  last(row).classList.add('key-state');box.append(row)
 }
 put(last(first(failed)),r.failures.length+'건')
 const card=last(failed);card.remove()
 for(const x of r.failures){
  const a=clone(card);put($('h3',a),'"'+x.text+'"');put($('p',a),hm(x.at)+' · '+x.why)
  $('button',a).removeAttribute('id');bind($('button',a),()=>mutate('retry',{rid:x.rid}));failed.append(a)
 }
}
async function loadToday(){
 const cache=value=>mode==='live'?liveToday(session,value):
  value===undefined?get('demo-today'):set('demo-today',value)
 try{
  if(online()){
   const {model}=await api.today()
   await cache({model,at:stamp()});return {model}
  }
 }catch(e){if(e.code==='unauthorized'||e.code==='version')throw e}
 const cached=await cache()
 if(!cached)throw Error('저장된 오늘 정보가 없어요')
 return cached
}
function fallback(title,message){
 const box=plain(title,message)
 action(box,'다시 시도',()=>{authError=false;render()})
 action(box,'설정',settings);action(box,'바미에게 말하러 가기',()=>{location.hash='input'})
 app.replaceChildren(box)
}
function mountHeader(header,name){
 const brand=tpl('brand')
 if(name==='status'){
  // Keep the original back / title / refresh arrangement on the status page.
  const controls=first(header)
  $('a',controls).href='#'+prior
  brand.replaceChildren(...children(controls))
  brand.className=controls.className
  controls.replaceWith(brand)
  if(api.mock)put($('.meta',header),'방금 확인 · 예시')
  return
 }
 header.prepend(brand)
 bind($('#network-toggle-btn',header),()=>location.hash='status')
 bind($('a[href="#settings"]',header),settings)
 put($('#network-label',header),(online()?'연결됨':'오프라인')+(api.mock?' · 예시':''))
}
async function render(){
 const id=++generation
 const pages={input,inbox,today,record,find,places,status}
 const requested=location.hash.slice(1)
 if(route&&route!=='status')prior=route
 route=Object.hasOwn(pages,requested)?requested:'input'
 const name=route
 if(dialog.open)close()
 if(route!==prior&&route!=='status')notice.hidden=true
 if(authError)return fallback('다시 등록 필요','등록 주소로 다시 열어 주세요. 대기 중인 입력은 보존됩니다.')
 try{
  const root=tpl('page-'+name),header=first(root),nav=tpl('tabs')
  root.append(nav)
  if(name==='inbox')bind($('a[href="#inbox"]',nav),render)
  const link=$('a[href="#'+(name==='places'?'find':name)+'"]',nav)
  if(link)link.setAttribute('aria-current','page')
  mountHeader(header,name)
  const main=$('main',root)
  if(name!=='input'){
   const shell=clone(root);put($('main',shell),'불러오는 중…')
   all('button,input',shell).forEach(b=>b.disabled=true)
   if(name!=='status')bind($('a[href="#settings"]',shell),settings)
   app.replaceChildren(shell)
  }
  if(name==='inbox'){
   const res=await api.inbox()
   if(id!==generation)return
   rows=res.items
  }
  let cached
  if(name==='today'||name==='record'){
   const data=await loadToday();model=data.model
   cached=data.at
  }
  if(id!==generation)return
  await pages[name](root,model)
  if(id!==generation)return
  if(cached){
   put($('#network-label',root),api.mock?'저장본 · 예시':'저장본')
   main.prepend(make('p',cached.slice(0,16)+' 기준 · 읽기 전용'))
   for(const b of all('button,input,[role=button]',main)){
    if(b.id==='confirm-tomorrow-btn')continue
    b.disabled=true;b.inert=true;b.setAttribute('aria-disabled','true');b.onclick=null
   }
  }
  badge(root);app.replaceChildren(root);scrollTo(0,0)
  document.title='바미 · '+$('h1',root).textContent
  if(name==='input'&&online())updateInbox().catch(error)
  if(name!=='input'&&name!=='inbox'&&!rows.length&&online())updateInbox().catch(error)
 }catch(e){
  if(id!==generation)return
  if(e.code==='unauthorized'){authError=true;return render()}
  fallback('불러오지 못했어요',e instanceof TypeError?'연결을 확인해 주세요':e.message)
 }
}
function approveTransfer(count){
 return confirm('이전 등록의 대기 입력 '+count+'건이 있어요. 같은 바미 계정이 맞으면 새 등록으로 전송할까요? 취소하면 등록을 바꾸지 않고 입력을 보관해요.')
}
async function start(){
 const preview=new URLSearchParams(location.search).get('mock')==='1'
 const auth=registration(location.href,path=>history.replaceState(null,'',path))
 await open()
 if(auth&&!preview){
  await register(auth,approveTransfer)
 }
 const stored=await get('auth')
 mode=stored&&!preview?'live':'demo'
 if(mode==='demo'){
  try{config=JSON.parse(localStorage.getItem('demo-settings')||'{}')||{}}catch{config={}}
 }
 session=mode==='live'?stored:null
 api=client(session,session?{checkRegistration}:config)
 q=queue(mode,api,async (r,row)=>{
  if(receipt?.rid===row.rid){
   receipt.complete=true
   receipt.label=r.draft?'초안 · 대기에서 확인':r.failed?'처리 실패':r.message||'처리 완료'
  }
  if(route==='inbox')toast('새 결과가 있어요. 대기 탭을 다시 열어 주세요.')
  await updateInbox()
 },stored)
 window.addEventListener('hashchange',async()=>{
  // An already open tab can receive a registration fragment without a new page load.
  let next
  try{next=registration(location.href,path=>history.replaceState(null,'',path))}
  catch{return error({code:'unauthorized'})}
  if(!next||preview)return render()
  clearTimeout(retryTimer);authError=true
  try{
   await register(next,approveTransfer)
   location.reload()
  }catch{render()}
 })
 for(const evt of ['online','offline'])window.addEventListener(evt,()=>{render();flush()})
 window.addEventListener('pageshow',flush)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush()})
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('오프라인 저장을 확인해 주세요'))
 await render();flush()
}
start().catch(()=>{const box=plain('등록과 기기 저장 상태를 확인해 주세요','다시 등록 필요');action(box,'다시 시도',()=>location.reload());app.replaceChildren(box)})
