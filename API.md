# 바미 API 약속 (사이트 ↔ Apps Script)

작성: 2026-12-12 · 서버 기준: `비서.gs` v0.24.0
이 문서가 화면(bami-site, Codex 담당)과 서버(`비서.gs`, Claude 담당)를 잇는 유일한 약속이다.
**형식을 바꿀 땐 서버 담당이 이 문서를 먼저 고치고** 화면이 따라간다. 화면 쪽에서 필요한 게 생기면 이 문서에 "요청" 메모를 남긴다.

표시: **[있음]** v0.24.0에 이미 있음 · **[예정]** v0.25에서 만들 것 (형식은 바뀔 수 있음)

---

## 0. 공통

### 주소와 열쇠
- 처음 한 번, 바보가 Apps Script 편집기에서 `siteLink()`를 실행해서 나온 주소를 폰에서 연다:
  `https://<사이트 주소>/#k=<기기열쇠>&api=<Apps Script 웹앱 주소(URL 인코딩)>`
- 화면은 `#` 뒤의 `k`, `api`를 **기기에 저장**하고(IndexedDB 권장), **바로 주소창에서 `#` 부분을 지운다**(`history.replaceState`). 북마크·방문 기록에 열쇠가 남지 않게.
- 저장소·코드·로그 어디에도 열쇠나 웹앱 주소를 적지 않는다. 개발 중에는 가짜 서버(5절)를 쓴다.

### 요청
- `POST <api>` · 본문은 JSON 문자열 · **`Content-Type: text/plain;charset=utf-8`** (다른 주소에서 보내도 사전 확인 요청 없이 통과하게. 실제 브라우저 통과 여부는 미확인)
- `redirect: 'follow'` (Apps Script는 응답을 다른 주소로 넘겨서 준다)
- 모든 요청에 `key` (기기 열쇠), `action`

```json
{ "key": "0.AbC...", "action": "inbox" }
```

### 응답
- 항상 JSON. 공통 필드: `ok`(boolean), `message`(사람이 읽을 한 줄, 없을 수 있음), `ver`(서버 버전)
- 열쇠가 틀리거나 무효(바보가 `siteKeyReset()` 실행)면:
  ```json
  { "ok": false, "error": "unauthorized", "message": "등록이 풀렸어요. siteLink() 주소로 다시 열어 주세요", "ver": "v0.24.0" }
  ```
  → 화면은 "다시 등록 필요" 상태로 보여주고 대기열은 지우지 않는다.
- 서버 오류: `{ "ok": false, "message": "오류: ..." }`
- 네트워크 실패·시간 초과(Apps Script는 처리에 수 초~30초 걸릴 수 있음)는 화면이 재시도한다. 같은 `rid`로 다시 보내도 서버가 중복 처리하지 않는다.

### 요청ID `rid`
- 입력 한 건마다 화면이 만든다. 영숫자와 `-` `_` 8~64자 (`[A-Za-z0-9_-]`, 서버 `ridOf_` 확인됨). 예: `w` + 시각(36진수) + 난수
- 오프라인에서 쌓였다가 나중에 보내도 같은 `rid`. 서버는 같은 `rid`를 두 번 적지 않는다.

### 입력 시각 `at`
- 입력한 순간의 시각. 형식은 두 가지만 받는다 (서버 `atOf_` 확인됨): 한국 시각 `"2026-12-12 21:10"`(초 선택) 또는 시간대가 붙은 ISO `"2026-12-12T12:10:00Z"`, `"...+09:00"`. **밀리초 숫자는 안 받는다.**
- "내일"은 서버가 받은 시각이 아니라 `at` 기준으로 계산된다. 7일 넘게 지난 `at`이나 서버 시각보다 5분 넘게 미래인 `at`은 무시하고 받은 시각을 쓴다.

---

## 1. 입력

### `enqueue` [있음]
원문만 받아 '입력함' 탭에 적고 바로 답한다 (1초 안팎). AI·캘린더 처리 없음.

```json
요청 { "action": "enqueue", "text": "내일 7시 동탄 헬스장 1시간", "rid": "wlq3k9x2ab", "at": "2026-12-12T21:10:00+09:00", "lat": 37.2, "lng": 127.07 }
응답 { "ok": true, "queued": true, "rid": "wlq3k9x2ab", "message": "접수됨" }
중복 { "ok": true, "queued": true, "dup": true, "rid": "wlq3k9x2ab", "message": "이미 접수됨" }
```
- `text` 최대 500자. `lat`/`lng`는 선택(찾기·출발지용). **위치는 시트에 저장되지 않고 1시간 뒤 사라진다.**

### `process` [있음 → 예정에서 바뀜]
접수된 입력을 실제로 처리한다. `rid`가 없으면 가장 오래된 대기 1건.

**지금(v0.24.0):** 바로 캘린더·시트에 쓰고 결과를 준다.
```json
요청 { "action": "process", "rid": "wlq3k9x2ab" }
응답 { "ok": true, "done": true, "rid": "wlq3k9x2ab", "type": "일정", "failed": 0,
       "message": "📅 12/13(토) 19:00~20:00 헬스장 운동 ...", "card": "c1a2b3", "html": "<div>...</div>" }
```
- `failed`: 결과 줄 중 경고(⚠️) 개수. `html`: 결과 카드 조각(있을 때만, 6시간 유지)

**예정(v0.25): 사이트 입력은 전부 '초안'으로 돌려준다.** 시트·캘린더에 아무것도 안 쓴다. 확정은 `confirm`.
```json
응답 {
  "ok": true, "done": true, "rid": "wlq3k9x2ab", "draft": true,
  "items": [
    { "n": 0, "kind": "일정", "op": "add", "title": "헬스장 운동",
      "date": "2026-12-13", "time": "19:00", "end": "20:00", "place": "헬스장",
      "trip": { "depart": "18:22", "carMin": 28, "from": "집" },
      "state": "conflict",
      "conflict": { "eventId": "abc@google.com", "title": "저녁 식사", "date": "2026-12-13", "time": "19:30", "end": "20:30",
                    "options": ["move", "cancel", "keep"], "moveTo": "20:00" } },
    { "n": 1, "kind": "공부", "op": "log", "title": "수특 영어 3강",
      "state": "choice",
      "choices": [ { "id": "p3", "label": "2027 수능특강 영어", "sub": "어제 2강까지" },
                   { "id": "p5", "label": "수능특강 영어독해연습", "sub": "0강" } ] },
    { "n": 2, "kind": "식단", "op": "log", "title": "닭가슴살 샐러드", "sub": "380kcal, 단백질 34g", "state": "ready" }
  ],
  "message": "확인 2건, 바로 넣을 수 있는 것 1건"
}
```
- `op`: `add`(새 일정·할 일) / `move` / `cancel` / `log`(기록) / `ask`(질문 답, 쓸 게 없음)
- `state`: `ready`(그대로 확정 가능) / `choice`(골라야 함) / `conflict`(겹침) / `info`(답만, 확정 불필요)
- `moveTo`: 겹친 기존 일정을 옮길 시각 제안 (새 일정 끝나는 시각). 바보가 "쓰면서 정한다"고 해서 규칙은 바뀔 수 있음
- 질문·조회·찾기처럼 쓸 게 없는 입력은 `draft: false`로 지금처럼 바로 답만 준다

### `confirm` [예정]
초안을 확정한다. 이때 처음으로 시트·캘린더에 쓴다.
```json
요청 { "action": "confirm", "rid": "wlq3k9x2ab",
       "picks": { "1": "p3" },
       "conflicts": { "0": "move" },
       "skip": [2] }
응답 { "ok": true, "rid": "wlq3k9x2ab", "message": "📅 ... 확정", "results": [ { "n": 0, "ok": true, "message": "..." } ] }
```
- 모든 `choice`/`conflict` 항목에 답이 없으면 `{ ok:false, message:"고를 게 남았어요", missing:[1] }`

### `hold` / `discard` [예정]
- `hold {rid}`: 보류. 입력함 상태 `보류`, 아무것도 안 씀. 대기 목록에 남는다.
- `discard {rid}`: 버림. 입력함 상태 `취소`.

### `result` [있음]
`process` 응답을 놓쳤을 때 다시 받는다 (6시간 안).
```json
요청 { "action": "result", "rid": "wlq3k9x2ab" }
응답 { ...process 응답과 같음..., "done": true }  또는  { "ok": true, "done": false, "message": "아직 처리 중이거나 결과가 사라졌어요" }
```

### `inbox` [있음, 예정에서 필드 추가]
최근 입력 20개, 최신이 먼저.
```json
지금 { "ok": true, "items": [ { "rid": "wlq3k9x2ab", "text": "내일 7시 ...", "at": "2026-12-12 21:10:05", "status": "처리됨" } ] }
```
- `status`: `대기` / `처리중` / `처리됨` / `확인필요` / `실패` / (예정) `초안` / `보류` / `취소`
- (예정) 추가 필드: `kind`(대표 종류), `summary`(한 줄 결과), `need`(`choice`|`conflict`|`null`), `why`(실패·확인 이유 한 줄), `undo`(되돌릴 수 있으면 `true`)

### `undo` [예정]
확정된 입력 하나를 통째로 되돌린다 (시트 상태 `정정`, 캘린더 일정 삭제, Tasks 삭제).
```json
요청 { "action": "undo", "rid": "wlq3k9x2ab" }
응답 { "ok": true, "message": "↩️ 되돌림: ..." }
```

### `retry` [예정]
`실패` 상태 입력을 `대기`로 돌린다. 그다음 화면이 `process`.

---

## 2. 오늘

### `today` [있음, 예정에서 필드 추가]
```json
요청 { "action": "today" }
응답 { "ok": true, "model": { ... } }
```
지금 `model`의 주요 필드 (확인됨, `baseModel_`):

| 필드 | 내용 |
|---|---|
| `day` | `{ymd, type, typeName}` 오늘 종류(학원날 등) |
| `now` | `"12/12(토) 21:10"` |
| `next` | 다음 일정 `{label, start(ms), inMin}` 또는 null |
| `today`, `tomorrow` | 일정 글줄 배열 (`"19:00 헬스장 운동"`) |
| `weather` | `{ok, place, ...}` 또는 `{ok:false, why}` |
| `morning` | 아침 점검 줄 (미세먼지·특보 등) 배열 |
| `plan`, `timeline` | 오늘 공부 계획 항목·시간표 |
| `reviewItems` | 오늘 복습 `{row, label}` |
| `study` | `{dday, reviewsToday, reviewsLate, todayDone, incomplete, progress:[{row,label,course,current,total,pct,done,updated}], week}` |
| `diet` | 오늘 식단 합계 `{kcal, carb, protein, fat, meals, ok}` |
| `body` | 칼로리·단백질 목표 등 |
| `todos` | 열린 할 일 `{row, label, late}` |
| `buys` | 살 것 `{row, label}` |
| `life` | 어제·오늘 운동·수면 |
| `warnings`, `suggest` | 점검 경고, 바미 제안 줄 |
| `books` | 필요한 교재 |
| `recent` | 최근 입력 |
| `news` | 에스파 소식 줄 (없을 수 있음) |

(예정) 추가: 일정별 `trip {depart, carMin, from}`, `study.lag` 과목별 밀린 강 수, `body.weightTrend` 최근 변화, 일정을 글줄 대신 객체 배열로(`{id, date, time, end, title, place}`)

### `act` [있음]
오늘 화면 버튼. 인증 필드 `key`와 겹치지 않게 **계획 키는 `key2`**.
```json
{ "action": "act", "type": "todo", "row": 12 }            할 일 완료 (Tasks도 완료)
{ "action": "act", "type": "buy", "row": 5 }              살 것 → 삼
{ "action": "act", "type": "review", "row": 8 }           오늘 복습 완료
{ "action": "act", "type": "lecture", "row": 3 }          진도 +1강
{ "action": "act", "type": "plan", "key2": "algF" }       오늘 계획 체크
{ "action": "act", "type": "fix", "row": 40, "kind": "아이디어" }  기록 종류 바로잡기
{ "action": "act", "type": "book", "row": 2, "value": "주문" }    교재 상태 (주문|있음)
응답 { "ok": true, "message": "✔️ 완료: ..." }
```
(예정) 복습 채점 `{type:"review", row, grade:"O"|"T"|"X"}` (맞음·헷갈림·틀림)

### `night` [예정]
밤 정리. 못 한 할 일을 내일로.
```json
요청 { "action": "night", "carry": [12, 15] }
응답 { "ok": true, "message": "2건 내일로" }
```

---

## 3. 장소

### `places` [있음]
```json
응답 { "ok": true, "places": [ { "alias": "헬스장", "name": "OO짐 동탄점" } ] }
```

### `placeSearch` / `placeHere` / `placeSave` / `placeRemove` [예정]
모든 장소(집 포함)를 같은 방식으로 등록한다: 검색 → 목록에서 고르기 → 부르는 이름.
```json
{ "action": "placeSearch", "q": "동탄 헬스", "lat": 37.2, "lng": 127.07 }
 → { "ok": true, "results": [ { "id": "k:12345", "name": "OO짐 동탄점", "addr": "화성시 ...", "type": "place" },
                              { "id": "a:경기 화성시 동탄대로 181", "name": "경기 화성시 동탄대로 181", "type": "address" } ] }
{ "action": "placeHere", "lat": 37.2, "lng": 127.07 }
 → { "ok": true, "results": [ { "id": "a:경기 화성시 ...", "name": "...", "type": "address" } ] }   현재 위치의 주소 후보
{ "action": "placeSave", "alias": "집", "id": "a:경기 화성시 ..." }  → { "ok": true, "message": "📍 집 = ..." }
{ "action": "placeRemove", "alias": "학원" }
```
- 서버는 카카오 결과의 좌표·주소를 저장하지 않는다 (가게는 카카오ID, 주소는 바보가 고른 주소 글자만).
- 등록된 장소의 주소 표시는 그때그때 조회한다.

---

## 4. 찾기

### `find` [예정]
AI 없이 바로 찾는다 (규칙 처리라 비용 없음).
```json
요청 { "action": "find", "q": "양평 국밥", "filter": "eat", "lat": 37.2, "lng": 127.07, "date": "2026-12-13" }
응답 { "ok": true, "results": [
  { "id": "m:213", "type": "eat", "name": "양평 OO순대국", "area": "양평군 옥천면",
    "rating": { "kakao": 4.4, "google": 4.5 }, "mine": 4.5, "visits": 2, "saved": false,
    "parking": "가게 주차", "carMin": 14, "walkMin": null,
    "menu": "순대국밥", "kcal": 640, "protein": 32, "closed": false, "phone": "031-..." },
  { "id": "ph:...", "type": "pharmacy", "name": "동탄 OO약국", "openNow": true, "until": "23:00", "carMin": 6 }
] }
```
- `filter`: `eat`(외식, 평점 3.5 이상) / `pharmacy`(지금 연 약국) / `mine`(내 장소) / `all`
- `mine` = 나만의 평점, `visits` = 방문 횟수 (맛집DB `찜·방문`에서 읽음. 칸 이름은 서버가 맛집 사이트 형식 확인 후 확정)
- `kcal`·`protein`은 식품DB 기준 **추정값**. 화면에 "약"을 붙일 것

### `eatPick` / `eatFinal` [예정]
한 곳 바로 담기와 여러 곳 고른 뒤 최종 선택 둘 다.
```json
{ "action": "eatPick", "ids": ["m:213", "m:88", "m:301"] }       → { "ok": true, "pickId": "pk1" }  (후보는 기록 안 함, 6시간 유지)
{ "action": "eatFinal", "id": "m:213", "pickId": "pk1", "date": "2026-12-13", "time": "12:30", "meal": "점심" }
 → 초안으로 돌려줌 (process 예정 응답과 같은 items) → confirm
```
- 한 곳 바로 담기는 `pickId` 없이 `eatFinal`.
- 확정되면 캘린더 일정 + 맛집DB `찜·방문`에 '예정'.

### `bookmark` [예정]
```json
{ "action": "bookmark", "id": "m:213", "on": true } → { "ok": true, "saved": true }
```
- 맛집DB에 바미가 처음 쓰는 기능. 맛집 사이트 `찜·방문` 형식에 맞춘 뒤 열림 (그전엔 `{ok:false, message:"아직 준비 중"}`).

---

## 5. 상태

### `status` [예정]
```json
응답 { "ok": true,
  "lastProcessed": "2026-12-12 21:31:02",
  "failures": [ { "rid": "...", "text": "내일 대치동 학원 출발 알림", "at": "...", "why": "카카오 길찾기 실패" } ],
  "keys": [ { "name": "Apps Script", "ok": true },
            { "name": "AI", "ok": true, "lastError": "" },
            { "name": "카카오", "ok": false, "lastError": "HTTP 401", "at": "..." },
            { "name": "공공데이터", "ok": true } ] }
```
- 키 상태는 실제 호출을 새로 하지 않고 최근 기록(성공·실패)으로 판단한다. 카카오 키는 만료형이 아니라 "최근 호출 실패"로 보여준다.

---

## 6. 가짜 서버 (개발용, Codex)
- 위 형식 그대로 답하는 가짜 서버를 화면 저장소에 둔다. 주소에 `?mock=1`이거나 저장된 `api`가 없으면 가짜 서버를 쓴다.
- 지연(1~3초), 실패, `unauthorized`, 오프라인 상황을 흉내 낼 수 있게.
- [예정] 항목도 이 문서 형식대로 흉내 낸다. 서버가 실제로 만들면 형식 차이를 이 문서에서 고치고 가짜 서버도 맞춘다.
