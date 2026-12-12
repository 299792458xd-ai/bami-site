// Translate v0.25 data without inventing unreported totals.
export function summary(m){
 const todos=m.todos||[], open=todos.filter(x=>!x.done)
 const hasTotals=todos.length>0&&todos.every(t=>typeof t.done==='boolean')
 const count=hasTotals?'오늘 할 일 '+todos.length+'건 중 '+(todos.length-open.length)+'건 완료':'남은 할 일 '+open.length+'건'
 const rate=hasTotals?Math.round(100*(todos.length-open.length)/todos.length)+'%':''
 const events=m.events?.today??m.today??[]
 const lag=m.study?.lag
 const delays=Array.isArray(lag)?lag.map(x=>[[x.subject,x.course].filter(Boolean).join(' · '),x.lag]):Object.entries(lag||{})
 const w=m.weightTrend
 const weight=w?.last!=null?w.last+' kg'+(w.diff7!=null?' ('+(w.diff7>0?'+':'')+w.diff7+' kg)':''):''
 return {todos,open,events,delays,weight,count,rate}
}
export function nutrients(m,key){
 const unit=key==='kcal'?' kcal':' g'
 const v=m.diet?.ok===false?null:m.diet?.[key]
 const goal=m.body?.target?.[key]
 if(v==null)return ['—','기록 없음']
 const value=Number(v).toLocaleString('ko-KR')+unit
 if(Array.isArray(goal))return [value,'목표 '+goal.join('~')+unit]
 if(!Number.isFinite(goal))return [value,'']
 return [value,Math.abs(goal-v).toLocaleString('ko-KR')+unit+(goal>=v?' 남음':' 초과')]
}
export function missing(items,p){
 return items.filter(x=>!p.skip.includes(x.n)&&(
  x.state==='choice'&&!x.choices?.some(c=>c.id===p.picks[x.n])||
  x.state==='conflict'&&!x.conflict?.options?.includes(p.conflicts[x.n])
 )).map(x=>x.n)
}
export function mapUrl(raw){
 try{
  const u=new URL(raw)
  if(u.protocol==='https:'&&!u.username&&!u.password&&
   ['map.kakao.com','place.map.kakao.com','kko.to','map.naver.com','m.place.naver.com','naver.me','m.map.naver.com'].includes(u.hostname))return u.href
 }catch{}
 return null
}
