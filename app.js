import {client,registration,stamp} from './api.js'
import {get,set,open,queue} from './store.js'
import {demo} from './mock/server.js'

const $=(s,e=document)=>e.querySelector(s), all=(s,e=document)=>[...e.querySelectorAll(s)]
const app=$('#app'),dialog=$('dialog'),notice=$('#notice')
const make=(name,t='')=>Object.assign(document.createElement(name),{textContent:t})
const put=(el,t)=>{el.textContent=t??'—';return el}
const clone=e=>e.cloneNode(true),tpl=id=>clone($('#'+id).content.firstElementChild)
const children=e=>[...e.children], first=e=>e.firstElementChild,last=e=>e.lastElementChild
const hm=at=>{const [h,m]=String(at).slice(11,16).split(':');return m?(+h>=12?'오후 ':'오전 ')+(+h%12||12)+':'+m:''}
const pending=r=>['확인필요','초안','보류','실패'].includes(r.status)
let api,q,mode,config={},generation=0,rows=[],model,authError=false,receipt,toastTimer,retryTimer,prior='input',route,draftText=''
const online=()=>navigator.onLine&&!(mode==='demo'&&config.offline)
function toast(msg){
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
  add('실패율 '+(config.fail||0)*100+'%',()=>{config.fail=({0:0.5,0.5:1,1:0})[config.fail||0];save()})
 }
 function save(){localStorage.setItem('demo-settings',JSON.stringify(config));authError=false;close();render();flush()}
 add('등록 해제',async()=>{
  if(!confirm('기기 등록 정보와 오늘 캐시를 지울까요? 전송 대기 중인 입력은 남아요.'))return
  await set('auth',null);await set('live-today',null);location.replace(location.pathname+'#input');location.reload()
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
  if((await q.list()).length)retryTimer=setTimeout(flush,1000)
 }catch(e){
  error(e)
  if(!authError)retryTimer=setTimeout(flush,15000)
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
  put($('#receipt-text',root),receipt.text)
  put($('div > span:not(.material-symbols-outlined)',card),receipt.label)
 }
}
async function updateInbox(){
 rows=(await api.inbox()).items
 badge(app)
 if(route==='input'&&$('#bami-input'))sent(app)
}
function sent(root){
 const section=$('main',root).children[2],cards=all('article',tpl('page-input')).slice(2)
 all('article,.empty',section).forEach(x=>x.remove())
 const filtered=$('#filter-action',root).getAttribute('aria-selected')==='true'
 const needed=rows.filter(pending)
 put($('#filter-all span',root),'전체 '+rows.length+'건')
 put($('#filter-action span',root),'확인 필요 '+needed.length+'건')
 for(const row of filtered?needed:rows){
  const kind=row.need==='choice'?1:pending(row)?0:row.status==='대기'?3:2
  const a=clone(cards[kind]);section.append(a)
  put($('h3',a),row.text);put($('p',a),[hm(row.at),['확인 필요','선택 필요',row.status==='처리됨'?'처리 완료':row.status,'전송 대기'][kind]].filter(Boolean).join(' · '))
  if(kind===3)continue
  const foot=last(a)
  put(first(foot),row.why||row.summary||row.status)
  if(kind===2){
   if(row.status==='처리됨'&&!row.undo&&!row.summary){
    put(last(foot),'결과 확인')
    bind(last(foot),async()=>{const result=await api.result({rid:row.rid});const add=modal('처리 결과');dialog.append(make('p',result.message||row.status));add('닫기',close)})
   }else if(row.undo)bind(last(foot),()=>mutate('undo',{rid:row.rid}))
   else last(foot).remove()
  }
 }
 if(!section.querySelector('article')){const p=make('p','보낸 문장이 없어요');p.className='empty';section.append(p)}
}
async function input(root){
 const field=$('#bami-input',root)
 field.value=draftText;field.oninput=()=>draftText=field.value
 if(api.mock)field.placeholder=demo.placeholder
 else put($('.meta',root),'전송 시 바로 기록 가능')
 bind($('#voice-btn',root),()=>{field.focus();toast('키보드의 마이크로 말해 주세요')})
 bind($('#send-btn',root),async()=>{
  const text=field.value.trim()
  if(!text)return field.focus()
  if(!api.mock&&!confirm('서버 버전에 따라 일정이나 기록이 바로 저장될 수 있어요. 보낼까요?'))return
  const item=await q.add(text)
  if(field.value.trim()===text)field.value=draftText=''
  receipt={...item,label:online()?'기기에 저장됨 · 전송 중':'오프라인 대기함'}
  await inputCount(root);flush()
 })
 bind($('#sync-offline-btn',root),()=>online()?flush():toast('오프라인'))
 toggle($('#filter-all',root),$('#filter-action',root),()=>sent(root))
 sent(root);await inputCount(root)
}
async function mutate(action,p){
 const r=await api[action](p)
 if(action==='retry')await api.process({rid:p.rid})
 close();toast(r.message||'완료');await render()
}
function plain(title,body){
 const box=make('article');box.className='box';box.append(make('h2',title),make('p',body||''));return box
}
function action(box,title,fn){const b=make('button',title);bind(b,fn);box.append(b)}
async function inbox(root){
 const main=$('main',root),[calendar,course,undo,empty]=children(main)
 main.replaceChildren()
 const list=rows.filter(pending)
 put($('.meta',root),'미확정 '+list.length+'건')
 await Promise.all(list.map(async row=>{
  const group=make('div');group.className='flex flex-col gap-gutter-card';main.append(group)
  const {rid}=row
  if(row.status==='실패'){const box=plain(row.text,row.why);action(box,'다시 보내기',()=>mutate('retry',{rid}));group.append(box);return}
  const result=await api.result({rid})
  if(!result.items?.length){group.append(plain(row.text,result.message||row.status));return}
  const picks={},conflicts={},skip=[]
  const confirmAll=()=>mutate('confirm',{rid,picks,conflicts,skip})
  for(const it of result.items){
   const c=it.conflict,n=it.n
   if(it.state==='conflict'&&c){
    const card=clone(calendar),a=first(card),details=children(a)[1]
    put($('h2',card),row.text)
    put(last(last(first(first(details)))),[it.date,it.time,'~',it.end,'·',it.place||it.title].join(' '))
    put(last(last(first(last(details)))),[c.date||it.date,c.time,'~',c.end,'·',c.title].join(' '))
    put(first(children(a)[2]),"기존 '"+c.title+"'는 어떻게 할까요?")
    const buttons=all('[data-choice]',card)
    put(first(buttons[0]),c.moveTo+'로 옮김')
    for(const b of buttons){
     b.hidden=!c.options.includes(b.dataset.choice)
     b.className=last(buttons[2].parentElement).className
     bind(b,()=>{conflicts[n]=b.dataset.choice;buttons.forEach(x=>x.classList.toggle('selected',x===b))})
    }
    bind($('footer button',a),()=>mutate('hold',{rid}));bind($('footer button:last-child',a),confirmAll)
    group.append(card)
   }else if(it.state==='choice'){
    const card=clone(course),box=$('#course-options',card),[yes,no]=children(box)
    put($('h2',card),'"'+row.text+'"');put($('header p',card),'이름이 비슷한 강좌가 '+it.choices.length+'개 있어요')
    function draw(){
     box.replaceChildren()
     for(const x of it.choices){
      const b=clone(picks[n]===x.id?yes:no);put($('h3',b),x.label);put($('p',b),x.sub||'')
      bind(b,()=>{picks[n]=x.id;draw();box.children[it.choices.indexOf(x)].focus()});box.append(b)
     }
    }
    draw();bind($('button',card),confirmAll);group.append(card)
   }else{
    const box=plain(it.title,[it.date,it.time,it.sub].filter(Boolean).join(' · '))
    if(it.state!=='info'){
     action(box,'확정',confirmAll);action(box,'보류하기',()=>mutate('hold',{rid}))
     action(box,'버리기',()=>confirm('이 입력 전체를 버릴까요?')&&mutate('discard',{rid}))
    }
    group.append(box)
   }
  }
 }))
 const prev=rows.find(r=>r.undo)
 if(prev){
  put($('h3',undo),'방금 기록한 '+(prev.kind||'입력'));put($('p',undo),prev.summary||prev.text)
  bind($('button',undo),()=>mutate('undo',{rid:prev.rid}));main.append(undo)
 }
 if(!list.length){empty.hidden=false;main.append(empty)}
}
function panels(current,a,b){
 toggle($('#tab-'+a,current),$('#tab-'+b,current),on=>{
  $('#panel-'+a,current).hidden=on;$('#panel-'+b,current).hidden=!on
 })
}
function today(root,m){
 panels(root,'morning','night')
 const [morning,night,events,tasks]=children($('main',root)),w=m.weather||{},todos=m.todos||[],open=todos.filter(x=>!x.done)
 const day=new Date(m.day?.ymd+'T00:00:00Z')
 put($('.meta',root),isNaN(day)?'오늘':(day.getUTCMonth()+1)+'월 '+day.getUTCDate()+'일 '+'일월화수목금토'[day.getUTCDay()])
 put($('h2',morning),w.summary||w.place||w.why||'날씨 정보 없음')
 put($('p',morning),(m.morning||[]).join(' · '))
 const bar=last(first(morning)),done=todos.length-open.length
 put(first(bar),'오늘 할 일 '+todos.length+'건 중 '+done+'건 완료')
 put(last(bar),Math.round(100*done/(todos.length||1))+'%')
 put($('h2',night),'못 한 일 '+open.length+'건 내일로 넘길까요?')
 const lines=children(first(night))[1],line=first(lines)
 lines.replaceChildren()
 for(const t of open){const l=clone(line);put(first(l),t.label);lines.append(l)}
 for(const b of all('button',night))bind(b,()=>mutate('night',{carry:open.map(t=>t.row)}))
 const cards=all('article',events);cards.forEach(x=>x.remove())
 put(last(first(events)),m.today.length+'건')
 for(let item of m.today){
  if(typeof item==='string')item={title:item}
  const a=clone(cards[item.trip?0:1])
  put($('h3',a),item.title);put($('p',a),item.sub||[item.time,item.end].filter(Boolean).join(' ~ '))
  if(item.trip){put(first(last(a)),item.trip.depart+' 출발 알림');put(last(last(a)),'차로 '+item.trip.carMin+'분')}
  else if(!/수면|취침/.test(item.title))all('.material-symbols-outlined',a).forEach(x=>x.remove())
  events.append(a)
 }
 put(last(first(tasks)),todos.length+'건')
 const list=last(tasks),[checked,divider,unchecked]=children(list)
 list.replaceChildren()
 todos.forEach((t,i)=>{
  const b=clone(t.done?checked:unchecked)
  put($('.todo-text',b),t.label);put(last(b),t.sub||'')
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
 for(const [name,n] of Object.entries(study.lag||{})){
  const cell=clone(cells[n?1:0]);put(first(cell),name);put(last(cell),n?n+'강 밀림':'정상');grid.append(cell)
 }
 if(!grid.childElementCount)put(grid,'정보 없음')
 const list=last(lectures),samples=children(list);list.replaceChildren()
 const progress=(study.progress||[]).filter(x=>!x.done)
 put(last(first(lectures)),'총 '+progress.length+'강')
 progress.forEach((x,i)=>{
  const l=clone(samples[i?1:0])
  put(first(first(l)),x.label);put(last(first(l)),x.sub||x.course||'')
  bind(l,()=>confirm(x.label+' 진도를 1강 올릴까요?')&&mutate('act',{type:'lecture',row:x.row}))
  list.append(l)
 })
 const item=m.reviewItems?.find(x=>!x.done)
 put($('h2',review),item?.label||'복습할 항목이 없어요')
 $('#grade-buttons',review).hidden=!item;$('#grade-status',review).hidden=!item
 all('button',review).forEach((b,i)=>bind(b,()=>mutate('act',{type:'review',row:item.row,grade:['O','T','X'][i]})))
 const [meal,life]=children($('#panel-body',root))
 children(last(meal)).forEach((el,i)=>{
  const key=i?'protein':'kcal',unit=i?' g':' kcal',value=m.diet?.[key],goal=m.body?.[key]
  put(el.children[1],value==null?'—':Number(value).toLocaleString()+unit)
  put(last(el),goal&&value!=null?goal-value+unit+' 남음':'')
 })
 const values=[m.life?.sleep,m.life?.exercise||m.life?.workout?.join(' · '),m.body?.weightTrend]
 children(last(life)).forEach((el,i)=>put(last(el),values[i]||'—'))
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
   const coords=api.mock?{}:await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude}),()=>reject(Error('위치를 확인할 수 없어요'))))
   out=await api.placeHere(coords)
  }else{
   const q=prompt('장소나 주소를 검색하세요','')
   if(q===null)return
   out=await api.placeSearch({q})
  }
  const add=modal(out.results.length?'장소 선택':'검색 결과가 없어요')
  for(const x of out.results)add(x.name+ (x.addr?' · '+x.addr:''),()=>{choice=x;put(label,x.name);close()})
  add('닫기',close)
 }
 toggle($('#mode-map',root),$('#mode-gps',root),on=>search(on).catch(error))
 bind(label,()=>search(false))
 bind($('#save-place-btn',root),()=>{
  const alias=nick.value.trim()
  if(!choice||!alias)return toast('장소와 부르는 이름을 확인해 주세요')
  return mutate('placeSave',{id:choice.id,alias})
 })
}
function mealDialog(item){
 const add=modal(item.name)
 const field=(type,value,name)=>{
  const el=make('input');el.type=type;el.value=value;el.setAttribute('aria-label',name);dialog.append(el);return el
 }
 const date=field('date',stamp().slice(0,10),'날짜'),time=field('time','12:30','시각'),meal=field('text','점심','식사')
 add('일정·식단에 담기',async()=>{
  if(!date.value||!time.value||!meal.value)return
  await api.eatFinal({id:item.id,date:date.value,time:time.value,meal:meal.value});close();location.hash='inbox'
 })
 add('닫기',close)
}
async function find(root){
 const field=$('input',root),chips=all('.cat-chip',root),section=$('section',root),cards=children(section)
 field.value=api.mock?demo.query:''
 let active=0,seq=0
 async function search(index){
  const id=++seq;active=index
  chips.forEach((x,i)=>{x.className=chips[3].className.replace(' chip','');x.classList.toggle('chip',i===index)})
  const {results}=await api.find({q:field.value.trim(),filter:['eat','pharmacy','mine','all'][index]})
  if(seq!==id)return
  section.replaceChildren()
  if(!results.length)put(section,'검색 결과가 없어요')
  for(const x of results){
   if(x.type==='mine'){section.append(plain(x.alias,x.name));continue}
   const a=clone(cards[x.type==='pharmacy'?2:x.visits?0:1])
   a.hidden=false;a.classList.remove('hidden');section.append(a);put($('h2',a),x.name)
   const sub=$('p',a),drive=x.carMin!=null?'차로 '+x.carMin+'분':''
   if(x.type==='pharmacy'){put(sub,(x.openNow?'지금 영업 중':'영업 정보 없음')+(x.until?' (~'+x.until+')':'')+' · '+drive);continue}
   if(x.visits){
    put(first(sub),x.area)
    ;[2,4].forEach((n,i)=>{const tag=sub.children[n];tag.replaceChildren(first(tag),String(i?x.mine??'—':x.visits))})
   }else put(sub,[x.area,drive].filter(Boolean).join(' · '))
   const [header,score,meal,footer]=children(a)
   const star=last(header);star.setAttribute('aria-label','찜')
   function saved(){star.setAttribute('aria-pressed',!!x.saved);star.classList.toggle('selected',!!x.saved)}
   saved();bind(star,async()=>{x.saved=(await api.bookmark({id:x.id,on:!x.saved})).saved;saved()})
   put(first(score),'★ 카카오 '+(x.rating?.kakao??'—')+' · 구글 '+(x.rating?.google??'—'))
   put(last(score),[x.parking,x.visits?drive:''].filter(Boolean).join(' · '))
   put(last(first(meal)),x.menu)
   put(last(meal),x.kcal?'약 '+x.kcal+' kcal · 단백질 '+(x.protein??'—')+'g':'')
   bind(first(footer),()=>{const add=modal(x.name);dialog.append(make('p',[x.area,drive,x.parking].filter(Boolean).join(' · ')));add('닫기',close)})
   bind(last(footer),()=>mealDialog(x))
  }
 }
 chips.forEach((c,i)=>bind(c,()=>search(i)))
 field.onkeydown=e=>{if(e.key==='Enter')search(active).catch(error)}
 field.onsearch=()=>{if(!field.value)search(active).catch(error)}
 await search(0)
}
async function status(root){
 const r=await api.status(),[time,keys,failed]=children($('main',root))
 bind($('#refresh-status-btn',root),render);put($('#last-run-time',time),r.lastProcessed)
 put(last(first(keys)),r.keys.filter(x=>!x.ok).length+'건 확인 필요')
 const box=last(keys),templates=children(box);box.replaceChildren()
 for(const x of r.keys){
  const row=clone(templates[x.ok?0:2]);put(first(row),x.name);put(last(row),x.ok?'연결됨':x.lastError||'최근 호출 실패');box.append(row)
 }
 put(last(first(failed)),r.failures.length+'건')
 const card=last(failed);card.remove()
 for(const x of r.failures){
  const a=clone(card);put($('h3',a),'"'+x.text+'"');put($('p',a),hm(x.at)+' · '+x.why)
  bind($('button',a),()=>mutate('retry',{rid:x.rid}));failed.append(a)
 }
}
async function loadToday(){
 const key=mode+'-today'
 try{
  if(online()){
   const {model}=await api.today()
   await set(key,{model,at:stamp()});return {model}
  }
 }catch(e){if(e.code==='unauthorized')throw e}
 const cached=await get(key)
 if(!cached)throw Error('저장된 오늘 정보가 없어요')
 return cached
}
function fallback(title,message){
 const box=plain(title,message)
 action(box,'다시 시도',()=>{authError=false;render()})
 action(box,'설정',settings);action(box,'바미에게 말하러 가기',()=>{location.hash='input'})
 app.replaceChildren(box)
}
async function render(){
 const id=++generation
 const pages={input,inbox,today,record,find,places,status}
 const requested=location.hash.slice(1)
 if(route&&route!=='status')prior=route
 route=Object.hasOwn(pages,requested)?requested:'input'
 const name=route
 if(dialog.open)close()
 if(authError)return fallback('다시 등록 필요','등록 주소로 다시 열어 주세요. 대기 중인 입력은 보존됩니다.')
 try{
  const root=tpl('page-'+name),header=first(root),nav=tpl('tabs')
  root.append(nav)
  const link=$('a[href="#'+(name==='places'?'find':name)+'"]',nav)
  if(link)link.setAttribute('aria-current','page')
  if(name!=='status'){
   header.prepend(tpl('brand'))
   bind($('#network-toggle-btn',root),()=>location.hash='status')
   bind($('a[href="#settings"]',root),settings)
   put($('#network-label',root),online()?api.mock?'연결됨 · 예시':'연결됨':'오프라인')
  }else $('a',header).href='#'+prior
  const main=$('main',root)
  if(name!=='input'){
   const shell=clone(root);put($('main',shell),'불러오는 중…')
   all('button,input',shell).forEach(b=>b.disabled=true)
   app.replaceChildren(shell)
  }
  if(name==='inbox')rows=(await api.inbox()).items
  if(name==='today'||name==='record'){
   const data=await loadToday();model=data.model
   if(data.at)put($('#network-label',root),data.at.slice(11,16)+' 기준')
  }
  if(id!==generation)return
  await pages[name](root,model)
  if(id!==generation)return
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
async function start(){
 const auth=registration(location.href,path=>history.replaceState(null,'',path))
 await open()
 if(auth)await set('auth',auth)
 const stored=await get('auth')
 mode=stored&&new URLSearchParams(location.search).get('mock')!=='1'?'live':'demo'
 config=JSON.parse(localStorage.getItem('demo-settings')||'{}')
 api=client(mode==='live'?stored:null,config)
 q=queue(mode,api,async r=>{
  if(receipt?.rid===r.rid)receipt.label=r.message||'처리 완료'
  await updateInbox()
 })
 window.addEventListener('hashchange',render)
 for(const evt of ['online','offline'])window.addEventListener(evt,()=>{render();flush()})
 window.addEventListener('pageshow',flush)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush()})
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('오프라인 저장을 확인해 주세요'))
 await render();flush()
}
start().catch(()=>{const box=plain('등록과 기기 저장 상태를 확인해 주세요','다시 등록 필요');action(box,'다시 시도',()=>location.reload());app.replaceChildren(box)})
