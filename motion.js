// 움직임: 맛집사이트와 같은 기준 — 누른 것만 반응하고 나머지는 제자리. 어디서 왔고 어디로 가는지 알려 줄 때만
import {$,$$,h,ic} from './ui.js'

const EASE='cubic-bezier(.22,1,.36,1)'
export const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
/** 고무줄: 끝을 넘겨 끌수록 덜 따라옴 */
const rubber=(d,max)=>Math.sign(d)*max*(1-1/(Math.abs(d)*.55/max+1))
/** 체크: 방금 켠 것만 꾹 눌림 */
export function pop(el){if(el&&!calm())el.animate([{},{transform:'scale(.82)',offset:.4},{}],{duration:240,easing:EASE})}
/** 비었거나 덜 고른 칸을 고개 젓듯 흔듦 */
export function shake(el){if(el&&!calm())el.animate([0,-9,9,-6,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:520,easing:EASE})}
/** 숫자가 통째로 살짝 넘어감: 커지면 아래에서, 작아지면 위에서 */
export function roll(el,was,now){
 const re=/\d[\d,.]*/,a=re.exec(was||''),b=re.exec(now||''),n=x=>parseFloat(x[0].replace(/,/g,''))
 if(!el||!a||!b||a[0]===b[0]||calm()){if(el&&el.textContent!==now)el.textContent=now;return}
 const s=h('span',{style:'display:inline-block'},b[0])
 el.replaceChildren(now.slice(0,b.index),s,now.slice(b.index+b[0].length))
 s.animate([{transform:'translateY('+(n(b)>n(a)?8:-8)+'px)',opacity:0},{}],{duration:200,easing:EASE})
}

// ── 고른 칸 뒤의 판이 앞 칸에서 미끄러져 옴. 화면이 다시 그려져도 이어서 움직임 ──
const picked={},SLIDE=260
export function slideFrom(key,i){picked[key]={i,t:performance.now()}}
export function slide(wrap,key){
 const m=picked[key];if(!m||calm())return
 queueMicrotask(()=>{
  const past=performance.now()-m.t,a=wrap.children[m.i],b=$('[aria-pressed=true]',wrap),th=b&&$('.th',b)
  if(past>=SLIDE||!wrap.isConnected||!a||!th||a===b||!b.offsetWidth)return
  for(const x of [th.animate([{transform:'translateX('+(a.offsetLeft-b.offsetLeft)+'px) scaleX('+a.offsetWidth/b.offsetWidth+')'},{transform:'none'}],{duration:SLIDE,easing:EASE}),
   th.animate([{scale:'1 1'},{scale:'1.1 .94',offset:.35},{scale:'1 1'}],{duration:SLIDE})])x.currentTime=past
 })
}

// ── 같은 화면을 다시 그릴 때: 칸과 줄을 이름으로 이어 옛 자리 → 새 자리로 ──
const plain=s=>String(s||'').replace(/[\d.,/]+/g,'').trim()
function marks(root){
 const out=new Map(),put=(k,el)=>{let n=0;while(out.has(k+'#'+n))n++;out.set(k+'#'+n,el);return k+'#'+n}
 for(const c of $$('.card',root)){
  const t=$('h2,h3,.txt b',c),key=put('c:'+plain(t?.textContent)+($('.quote',c)?.textContent||''),c)
  for(const r of $$('.row,.quote',c))put(key+'|'+($('.txt b',r)||r).textContent,r)
 }
 return out
}
const nums=c=>[...$$('.head>.meta',c),...$$('.stat b',c)]
/** 다시 그리기 전 모습 */
export function snap(root){
 return new Map([...marks(root)].map(([k,el])=>{const b=el.getBoundingClientRect()
  return [k,{x:b.left,y:b.top+scrollY,h:b.height,on:!!$('.check.on',el),nums:el.matches('.card')?nums(el).map(e=>e.textContent):null}]}))
}
/** 바뀐 것만 움직임 */
export function flow(root,was){
 if(calm()||!was?.size)return
 const els=[...marks(root)],at=new Map(els.map(([,e])=>[e,e.getBoundingClientRect()])),moved=new Map(),o={duration:240,easing:EASE}
 for(const [k,e] of els){
  const b=at.get(e),w=was.get(k),p=e.parentElement.closest('.card'),pd=moved.get(p)||{x:0,y:0}
  if(!w){moved.set(e,pd);if(!p||[...was.keys()].some(x=>x===els.find(([,q])=>q===p)?.[0]))e.animate([{opacity:0},{}],o);continue}
  const d=w.h&&b.height?{x:w.x-b.left,y:w.y-b.top-scrollY}:pd,x=d.x-pd.x,y=d.y-pd.y
  moved.set(e,d)
  const near=b.top<innerHeight+100&&b.bottom>-100
  if(near&&(Math.abs(x)>1||Math.abs(y)>1))e.animate([{transform:'translate('+x+'px,'+y+'px)'},{transform:'none'}],o)
  if(e.matches('.row')&&!w.on)pop($('.check.on',e))
  if(w.nums)nums(e).forEach((n,i)=>{if(!n.children.length&&w.nums[i]!=null&&w.nums[i]!==n.textContent)roll(n,w.nums[i],n.textContent)})
 }
}

/** 저장 버튼: 동그란 로딩으로 줄었다가 체크. 실패하면 원래대로 */
export async function morph(b,job){
 if(!b||calm())return job()
 const kids=[...b.childNodes],w=b.offsetWidth,hh=b.offsetHeight,wait=ms=>new Promise(r=>setTimeout(r,ms))
 // 옆 버튼이 안 밀리게 자리는 그대로 두고 안에서만 줄어듦
 const hold=h('span.morph-hold',{style:'width:'+w+'px;height:'+hh+'px'})
 b.replaceWith(hold);hold.append(b)
 b.style.width=w+'px';b.style.height=hh+'px';b.classList.add('morph');b.replaceChildren(h('span.spin',{role:'status','aria-label':'저장 중'}))
 void b.offsetWidth;b.style.width=hh+'px'
 const back=()=>{if(hold.isConnected)hold.replaceWith(b);b.replaceChildren(...kids);b.classList.remove('morph');b.style.width=b.style.height=''}
 try{
  const [r]=await Promise.all([job(),wait(260)])
  if(r?.failed){back();return r}
  b.replaceChildren(ic('check'));pop(b.firstChild);await wait(380)
  return r
 }catch(e){back();throw e}
}

/** 바텀시트: 손잡이·제목 줄을 끌어내리면 닫힘, 덜 끌면 제자리, 위로는 고무줄 (휴대폰 폭만) */
export function sheetDrag(d,close){
 let y0=null,dy=0,id=0,t0=0,moved=false
 d.onpointerdown=e=>{
  if(e.button>0||innerWidth>=768||d.scrollTop>2||!e.target.closest('.grab,.stack>.head')||e.target.closest('button'))return
  y0=e.clientY;dy=0;moved=false;id=e.pointerId;t0=performance.now()
 }
 d.onpointermove=e=>{
  if(y0==null||e.pointerId!==id)return
  const raw=e.clientY-y0;dy=Math.max(0,raw)
  if(!moved&&Math.abs(raw)<5)return
  if(!moved){moved=true;try{d.setPointerCapture(id)}catch{}d.style.animation='none';d.style.transition='none'}
  d.style.transform='translateY('+(raw<0?rubber(raw,32):raw)+'px)'
 }
 d.onpointerup=d.onpointercancel=e=>{
  if(y0==null||e.pointerId!==id)return
  y0=null;if(!moved)return
  const go=e.type==='pointerup'&&(dy>110||(dy>40&&dy/Math.max(1,performance.now()-t0)>.6))
  d.style.transition='transform '+(go?200:220)+'ms '+EASE
  d.style.transform=go?'translateY(100%)':''
  if(go)close(true);else setTimeout(()=>{if(y0==null)d.style.transition=''},240)
 }
}
