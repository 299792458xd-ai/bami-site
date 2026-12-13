// Local demonstration with fictional data only. Run with node mock/advisor-demo.mjs.
import {advise,respond} from '../advisor.js'
import {client} from '../api.js'
const api=client(null,{delay:0})
const {model}=await api.today()
const {ymd}=model.day
const now=time=>Date.parse(ymd+'T'+time+':00+09:00')
const history=[]
for(let i=1;i<=4;i++){
 const date=new Date(Date.parse(ymd)-7*i*86400000).toISOString().slice(0,10)
 history.push({date,kind:'study',title:'수학',planKey:'math',count:1,minutes:[40,35,45,40][i-1],done:true,confirmed:true})
 history.push({date,kind:'workout',title:'산책',time:'16:00',done:true,confirmed:true})
}
const options={history,routines:[{kind:'workout',title:'산책',enabled:true}],flex:[{s:'13:10',e:'14:00'}]}
const day={...model,
 events:{today:[{title:'수업',time:'09:30',end:'11:00',depart:'09:10'},
  {title:'팀 회의',time:'10:45',end:'11:30'}],
  tomorrow:[{title:'도서관',time:'09:00',end:'10:30'}]},
 timeline:[{s:'09:00',e:'10:00',block:'math'},{s:'12:00',e:'13:10',block:'break'}],
 plan:[{key:'math',block:'math',label:'수학 1강',count:1}],
 todos:[{row:2,label:'교재 반납',late:true},{row:3,label:'준비물 챙기기'}],
 study:{reviewsLate:0},reviewItems:[]}
function show(title,time,m,extra={}){
 const result=advise(m,{...options,now:now(time),...extra})
 console.log('## '+time+' · '+title+'\n')
 if(result.refresh)console.log('저장본이라 새 제안을 보류했어요.\n')
 for(const c of result.cards){
  console.log('- **'+c.level+' · '+c.title+'**  \n  '+c.reason+'  \n  '+c.next)
 }
 if(result.suppressed)console.log('\n지금 표시하지 않은 항목 '+result.suppressed+'개')
 console.log('')
 return result
}
console.log('# 바미가 하루를 챙기는 방식\n\n가상 일정과 기록을 사용한 모의 실행입니다. 실제 알림이나 일정 변경은 없습니다.\n')
const first=show('외출 전','09:00',day)
const feedback=[respond(first.cards[0],'dismiss',now('09:00'))]
show('출발 안내만 숨긴 뒤','09:01',day,{feedback})
const midday=show('수업과 회의가 끝난 뒤','11:40',day)
const study=midday.cards.find(x=>x.kind==='study')
if(study){
 const draft=respond(study,'draft',now('11:40'))
 console.log('선택하면 '+draft.start+'~'+draft.end+' 공부 초안이 생깁니다. 아직 일정표에 쓰지 않습니다.\n')
}
const afternoon={...day,plan:[{...day.plan[0],done:true}],todos:day.todos.slice(1)}
show('사용자가 켠 습관만 제안','15:20',afternoon)
show('하루 마무리','21:10',afternoon)
show('연결이 끊긴 경우','21:15',afternoon,{cached:true})
