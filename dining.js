// Menu suggestions are search terms. Ratings and availability come from results.
export const cuisines=[
 ['한식',['국밥','곰탕','냉면','고기','찌개','분식']],
 ['중식',['짜장면','짬뽕','마라탕']],
 ['일식',['초밥','라멘','돈카츠']],
 ['양식',['파스타','피자','스테이크']],
 ['아시안·기타',['쌀국수','카레','햄버거','치킨','카페','디저트']]
]
const bowl='M3 11h18a9 9 0 0 1-18 0ZM8 21h8'
const pot='M4 10h16l-1 7-3 3H8l-3-3ZM2 10h20M8 7Q6 6 8 4M12 7q-2-1 0-4M16 7q-2-1 0-3'
const paths=[
 [/냉면/,bowl+'M5 9q7-6 14 0M9 6l-5-4m9 4L8 2M12 6v3'],
 [/라멘|우동|국수|짜장|짬뽕|소바/,bowl+'M8 11V5l13-3M11 11V7l10-2M14 11V7'],
 [/파스타|스파게티/,'M3 3v5q0 4 4 4t4-4V3M7 3v18M15 6q5-2 6 4v11H11v-4h9M16 10h4M15 13h5'],
 [/곰탕|설렁탕|카레|덮밥/,bowl+'M5 9q3-5 6-1 5-5 8 1M16 6l4-4'],
 [/국밥|순대|찌개|전골|해장국|탕/,pot],
 [/피자/,'M4 5q8-5 16 0l-8 16ZM6 8q6-4 12 0M11 10h1m1 4h.1'],
 [/초밥|스시/,'M4 12v5q0 3 4 3h8q4 0 4-3v-5M2 12q0-8 10-8t10 8ZM7 12l6-8m0 8 5-6'],
 [/카페|커피|라떼/,'M4 8h13v7a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6ZM17 9h2a3 3 0 0 1 0 6h-2M8 5V3m5 2V3'],
 [/버거|샌드위치/,'M3 10a9 7 0 0 1 18 0ZM2 14h20M3 17h18q0 4-4 4H7q-4 0-4-4Z'],
 [/고기|갈비|스테이크|돈카츠/,'M3 13Q2 3 12 3t9 7q-1 4-6 5l-5 5q-7 4-7-7ZM9 8l4 4m0-5 3 3']
]
export function dishIcon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':true}))svg.setAttribute(k,v)
 path.setAttribute('d',paths.find(([match])=>match.test(name))?.[1]||bowl+'M4 9a8 5 0 0 1 16 0M11 3h2')
 svg.append(path);return svg
}
export function parkingState(value=''){
 if(/불가능|불가|없음|금지|어려|불편|만차|불명|미상|확인|모름/.test(value))return /불가|없음|금지/.test(value)?'no':'unknown'
 return /가능|주차장|전용|유료|무료|발렛|\d+대|가게 주차|넓음/.test(value)?'yes':'unknown'
}
export function filtered(items,p){
 const list=items.filter(x=>(!p.parking||parkingState(x.parking)==='yes')&&(!p.rating||x.mine>=p.rating))
 const key={가까운순:x=>x.km==null?-Infinity:-x.km,평점순:x=>x.rating?.main??-1,'내 평점순':x=>x.mine??-1}[p.order]
 return key?list.sort((a,b)=>key(b)-key(a)):list
}

// A named region would override the location selected by the user.
export function searchTerms(input,menu,near){
 const words=input.trim().split(/\s+/)
 const first=words[0].replace(/에서$/,'')
 if(near)return menu||(words.length>1?words.slice(1).join(' '):input.trim())
 if(!menu)return words.length>1?[first,...words.slice(1)].join(' '):input.trim()
 const region=words.length===1&&cuisines.some(([,items])=>items.includes(first))?'':first
 return [region,menu].filter(Boolean).join(' ')
}
