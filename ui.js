// 화면 부품: 요소 만들기, 카드·행·버튼, 바텀시트, 토스트, 스켈레톤, 한국 날짜
import {icon} from './icons.js'
import {stamp} from './api.js'
import {slide,slideFrom,sheetDrag} from './motion.js'

export {icon}
export const $=(s,e=document)=>e.querySelector(s)
export const $$=(s,e=document)=>[...e.querySelectorAll(s)]

/** h('div.card.tight',{onclick},child,'글자',[...]) — 글자는 textContent로만 넣는다 */
export function h(tag,attrs,...kids){
 const [name,...cls]=tag.split('.')
 const el=document.createElement(name||'div')
 if(cls.length)el.className=cls.join(' ')
 if(attrs&&(typeof attrs!=='object'||attrs instanceof Node||Array.isArray(attrs))){kids.unshift(attrs);attrs=null}
 for(const [k,v] of Object.entries(attrs||{})){
  if(v==null||v===false)continue
  if(k==='class')el.className+=' '+v
  else if(k.startsWith('on'))el[k]=v
  else if(k==='style')el.style.cssText=v
  else if(k in el&&k!=='list'&&!k.startsWith('aria'))el[k]=v
  else el.setAttribute(k,v===true?'':v)
 }
 add(el,kids)
 return el
}
function add(el,kids){
 for(const k of kids.flat(Infinity)){
  if(k==null||k===false||k==='')continue
  el.append(k instanceof Node?k:document.createTextNode(String(k)))
 }
}
export const ic=(name,cls)=>icon(name,cls)

let onError=e=>console.error(e)
export function setErrorHandler(fn){onError=fn}
/** 누르면 한 번만 실행 (끝날 때까지 aria-busy) */
export function press(el,fn){
 el.onclick=async ev=>{
  ev.preventDefault();ev.stopPropagation()
  if(el.getAttribute('aria-busy')==='true'||el.disabled)return
  el.setAttribute('aria-busy','true')
  try{await fn(ev)}catch(e){onError(e)}finally{el.setAttribute('aria-busy','false')}
 }
 return el
}
export function btn(label,fn,cls='',iconName){
 const b=h('button.btn'+(cls?'.'+cls.split(' ').join('.'):''),{type:'button'},iconName?ic(iconName):null,label)
 if(fn)press(b,fn)
 return b
}
export const card=(...kids)=>h('section.card',...kids)
export function head(title,right){
 return h('div.head',h('h2',title),right==null?null:typeof right==='string'?h('span.meta',right):right)
}
export function row({title,sub,lead,trail,done,onclick,cls=''}){
 const r=h((onclick?'button':'div')+'.row'+(done?'.done':'')+(cls?'.'+cls:''),onclick?{type:'button'}:null,
  lead,h('span.txt',h('b',title),sub?h('small',sub):null),trail)
 if(onclick)press(r,onclick)
 return r
}
export const checkIcon=on=>h('span.check'+(on?'.on':''),ic(on?'check_circle':'radio_button_unchecked'))
export function seg(options,current,onpick){
 const s=h('div.seg',{role:'group'}),key=options.map(o=>o[0]).join()
 for(const [value,label] of options){
  const b=h('button',{type:'button','aria-pressed':String(value===current)},h('span.th',{'aria-hidden':'true'}),h('span',label))
  press(b,async()=>{
   const old=[...s.children].findIndex(x=>x.getAttribute('aria-pressed')==='true')
   if(s.children[old]!==b){slideFrom(key,old);for(const x of s.children)x.setAttribute('aria-pressed',String(x===b));slide(s,key)}
   await onpick(value)
  })
  s.append(b)
 }
 slide(s,key)
 return s
}
export function chip(label,on,fn,iconName){
 const c=h('button.chip',{type:'button','aria-pressed':String(!!on)},iconName?ic(iconName):null,label)
 if(fn)press(c,fn)
 return c
}
export function toggleSwitch(label,on,fn,sub){
 const t=h('button.toggle',{type:'button',role:'switch','aria-checked':String(!!on),'aria-label':label})
 press(t,async()=>{const next=t.getAttribute('aria-checked')!=='true';t.setAttribute('aria-checked',String(next));try{await fn(next)}catch(e){t.setAttribute('aria-checked',String(!next));throw e}})
 return row({title:label,sub,trail:t})
}
export function empty(iconName,title,text,action){
 return h('div.empty',h('div.ring',ic(iconName)),h('h3',title),text?h('p.body',text):null,action)
}
export function banner(kind,iconName,text,action){
 return h('div.banner.'+kind,{role:kind==='err'?'alert':'status'},ic(iconName),h('span.grow',text),action)
}
export function meter(ratio,cls=''){
 const i=h('i');requestAnimationFrame(()=>i.style.width=Math.max(0,Math.min(100,ratio*100))+'%')
 return h('div.meter'+(cls?'.'+cls:''),i)
}
export function stagger(el){[...el.children].forEach((c,i)=>c.style.setProperty('--i',i));el.classList.add('stagger');return el}
export function fold(headEl,bodyEl,open=false){
 const f=h('div.fold'+(open?'.open':''),h('div',bodyEl))
 headEl.setAttribute('aria-expanded',String(open))
 press(headEl,()=>{const o=!f.classList.contains('open');f.classList.toggle('open',o);headEl.setAttribute('aria-expanded',String(o))})
 return f
}

// ── 바텀시트 ──
const dialog=()=>$('dialog.sheet')
export function sheet(title,...kids){
 const d=dialog()
 d.classList.remove('closing');d.style.cssText=''
 sheetDrag(d,closeSheet)
 d.replaceChildren(h('div.grab'),h('div.stack',h('div.head',h('h2',title),h('button.iconbtn',{type:'button','aria-label':'닫기',onclick:()=>closeSheet()},ic('close'))),...kids))
 d.setAttribute('aria-label',title)
 if(!d.open)d.showModal()
 d.onclick=e=>{if(e.target===d)closeSheet()}
 d.oncancel=e=>{e.preventDefault();closeSheet()}
 return d.lastChild
}
export function closeSheet(dragged){
 const d=dialog()
 if(!d?.open)return Promise.resolve()
 return new Promise(res=>{
  if(dragged!==true)d.classList.add('closing')
  const done=()=>{d.classList.remove('closing');if(d.open)d.close();d.style.cssText='';res()}
  if(dragged===true)return setTimeout(done,200)
  d.addEventListener('animationend',done,{once:true});setTimeout(done,260)
 })
}
export const sheetOpen=()=>dialog()?.open
/** 확인 시트: 예/아니오 (confirm() 대신) */
export function ask(title,text,yes='확인',danger=false){
 return new Promise(res=>{
  let answered=false
  const pick=v=>{answered=true;closeSheet();res(v)}
  sheet(title,text?h('p.body',text):null,h('div.btns',btn('취소',()=>pick(false),'wide'),btn(yes,()=>pick(true),'wide '+(danger?'danger':'primary'))))
  dialog().addEventListener('close',()=>{if(!answered)res(false)},{once:true})
 })
}

// ── 토스트 ──
let toastEl,toastTimer
export function toast(text,{iconName='check',undo}={}){
 clearTimeout(toastTimer);toastEl?.remove()
 const t=h('div.toast',{role:'status'},ic(iconName),h('span.grow',text))
 if(undo){const b=h('button',{type:'button'},'되돌리기');press(b,async()=>{hide();await undo()});t.append(b)}
 document.body.append(t);toastEl=t
 function hide(){t.classList.add('out');setTimeout(()=>t.remove(),170)}
 toastTimer=setTimeout(hide,undo?6000:4000)
}

// ── 스켈레톤: 실제 카드와 같은 자리 ──
const bar=(cls)=>h('div.sk.'+cls)
export function skCard(lines=3,{square=false,circle=false}={}){
 const widths=['w100','w70','w45']
 const rows=[]
 for(let i=0;i<lines;i++)rows.push(h('div.skrow',circle?bar('c'):null,h('div',bar('h16.'+widths[i%3]),bar('h13.w45'))))
 return card(bar('h13.w30'),square?h('div.skrow',bar('sq'),h('div',bar('h16.w70'),bar('h13.w45'))):null,...rows)
}
export function skeleton(kind){
 if(kind==='today')return h('div.cols.skel',h('div.col',skCard(1,{square:true}),skCard(3),skCard(4,{circle:true})),h('div.col',skCard(2),skCard(3,{circle:true})))
 if(kind==='list')return h('div.col.skel',...[0,1,2].map(()=>card(h('div.skrow',bar('sq'),h('div',bar('h16.w100'),bar('h13.w70'),bar('h13.w45'))))))
 if(kind==='inbox')return h('div.col.skel',...[0,1].map(()=>card(bar('h24.w70'),bar('h13.w45'),h('div.skrow',bar('btn44'),bar('btn44')))))
 return h('div.col.skel',skCard(4),h('div.meter',h('div.sk.h13.w100')))
}

// ── 한국 날짜 ──
export const nowKst=()=>stamp()
export const todayYmd=()=>stamp().slice(0,10)
export function addDays(ymd,n){const d=new Date(ymd+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export const dow=ymd=>new Date(ymd+'T00:00:00Z').getUTCDay()
export const DOW='일월화수목금토'
export function pretty(ymd,{year=false}={}){
 if(!/^\d{4}-\d\d-\d\d/.test(ymd||''))return ymd||''
 const [y,m,d]=ymd.slice(0,10).split('-').map(Number)
 return (year?y+'년 ':'')+m+'월 '+d+'일 '+DOW[dow(ymd.slice(0,10))]+'요일'
}
export function shortDay(ymd){const [,m,d]=ymd.split('-').map(Number);return m+'/'+d+'('+DOW[dow(ymd)]+')'}
export function ampm(at){
 const t=String(at||'').slice(11,16)||String(at||'')
 const [hh,mm]=t.split(':');if(mm==null)return ''
 return (+hh>=12?'오후 ':'오전 ')+(+hh%12||12)+':'+mm
}
export const num=v=>Number(v).toLocaleString('ko-KR')
