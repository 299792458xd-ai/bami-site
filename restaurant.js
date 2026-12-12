import {icon} from './icons.js'
import {dishIcon,parkingState} from './dining.js'
import {mapUrl} from './model.js'

const el=(name,cls,text='')=>Object.assign(document.createElement(name),{className:cls,textContent:text})
const line=(...parts)=>parts.filter(Boolean).join(' · ')
const score=v=>v==null?'—':Number(v).toFixed(1)
function marked(name,cls,text=''){
 const item=el('span',cls,text)
 item.prepend(icon(name))
 return item
}
function parking(x){
 const state=parkingState(x.parking)
 if(state==='unknown')return null
 const item=marked('local_parking','park-icon '+state)
 item.title=state==='yes'?'주차 가능':'주차 불가'
 item.setAttribute('aria-label',item.title)
 item.setAttribute('role','img')
 return item
}
function heading(x,drive){
 const row=el('header','place-head')
 const graphic=el('div','dish'),info=el('div','place-name')
 graphic.append(dishIcon(x.menu||x.tag||x.name))
 info.append(el('h2','',x.name))
 if(x.area)info.append(el('p','area',x.area))
 const meta=el('div','place-meta')
 if(x.visits){
  const visits=marked('check_circle','',x.visits)
  visits.setAttribute('aria-label','방문 '+x.visits+'회')
  meta.append(visits)
 }
 if(x.mine!=null){
  const mine=marked('pets','mine',score(x.mine))
  mine.setAttribute('aria-label','내 평점 '+score(x.mine))
  meta.append(mine)
 }
 if(x.saved)meta.append(marked('bookmark','mine','찜'))
 if(drive)meta.append(el('span','',drive))
 if(meta.childElementCount)info.append(meta)
 row.append(graphic,info)
 const badge=parking(x)
 if(badge)row.append(badge)
 return row
}
function energy(x){
 return line(x.kcalPer,x.kcal!=null?'약 '+x.kcal+' kcal':'',x.protein!=null?'단백질 약 '+x.protein+'g':'')
}
function menuRow(x){
 const row=el('div','menu-row')
 row.append(dishIcon(x.menu||x.tag||x.name))
 if(x.tag&&x.tag!==x.menu)row.append(el('span','tag',x.tag))
 if(x.menu)row.append(el('span','menu-text',x.menu))
 return row
}
function buttons(x,drive,ui){
 const foot=el('footer','dine-actions')
 const route=ui.action(foot,'길찾기',()=>ui.directions(x,line(x.area,drive,x.parking,x.lot)))
 route.prepend(icon('directions'))
 const add=ui.action(foot,'일정에 담기',()=>ui.mealDialog(x))
 add.prepend(icon('calendar_month'))
 if(!x.id){add.disabled=true;add.title='식당 번호가 없어요'}
 return foot
}
function detail(x,drive,ui){
 const {dialog,action}=ui
 ui.modal(x.name)
 dialog.replaceChildren()
 const view=el('div','restaurant-detail'),top=el('div','detail-top')
 const back=action(top,'',ui.close)
 back.setAttribute('aria-label','목록으로 돌아가기')
 back.append(icon('arrow_back_ios_new'))
 top.append(el('strong','',x.name))
 view.append(top)
 const hero=el('section','detail-hero'),ratings=el('div','score-grid')
 hero.append(heading(x,''))
 for(const [label,v,glyph] of [['주평점',x.rating?.main,'star'],['구글 지도',x.rating?.google,'star'],['내 평점',x.mine,'pets']]){
  const cell=el('div','')
  cell.append(el('span','',label),marked(glyph,'',score(v)))
  ratings.append(cell)
 }
 hero.append(ratings);view.append(hero)
 function panel(title){
  const card=el('section','detail-card')
  card.append(el('h3','',title));view.append(card);return card
 }
 const location=panel('위치 · 주차 안내')
 location.append(el('p','',line(x.area,drive)||'위치 정보가 없어요'))
 if(x.parking||x.lot){
  const info=el('div','park-note '+parkingState(x.parking))
  info.append(icon('local_parking'),el('span','',line(x.parking,x.lot)))
  location.append(info)
 }
 const links=el('div','map-links')
 for(const link of x.links||[]){
  const href=mapUrl(link.u)
  if(href)links.append(Object.assign(el('a','',link.t||'지도'),{href,target:'_blank',rel:'noopener noreferrer'}))
 }
 if(links.childElementCount)location.append(links)
 if(x.menu||x.tag||energy(x)){
  const meal=panel('메뉴 · 영양 정보')
  if(x.menu||x.tag)meal.append(menuRow(x))
  if(energy(x))meal.append(el('p','estimate',energy(x)))
 }
 view.append(buttons(x,drive,ui));dialog.append(view)
 dialog.scrollTop=0
 back.focus({preventScroll:true})
}
export function restaurantCard(x,drive,ui){
 const a=el('article','restaurant-card')
 const top=heading(x,drive)
 if(x.id)top.append(ui.candidate(x))
 a.append(top)
 const ratings=el('div','rating-line')
 const labels=line(x.rating?.main!=null?'평점 '+score(x.rating.main):'',x.rating?.google!=null?'구글 '+score(x.rating.google):'')
 if(labels)ratings.append(marked('star','',labels))
 if(x.parking)ratings.append(el('span','parking '+parkingState(x.parking),x.parking))
 if(ratings.childElementCount)a.append(ratings)
 const menu=el('div','menu-block')
 if(x.menu||x.tag)menu.append(menuRow(x))
 const more=el('div','menu-more')
 more.append(el('span','estimate',energy(x)||x.lot||''))
 const open=()=>detail(x,drive,ui)
 const extra=ui.action(more,'',open)
 extra.append(icon('more_horiz'))
 extra.setAttribute('aria-label',x.name+' 상세 보기')
 ui.bind(top.querySelector('.place-name'),open)
 menu.append(more)
 a.append(menu,buttons(x,drive,ui))
 return a
}
