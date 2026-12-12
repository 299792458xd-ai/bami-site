# 바미 API 약속 (사이트 ↔ Apps Script)

작성: 2026-12-12 · 서버 기준: `비서.gs` v0.25.0
이 문서가 화면(bami-site, Codex 담당)과 서버(`비서.gs`, Claude 담당)를 잇는 유일한 약속이다.
**형식을 바꿀 땐 서버 담당이 이 문서를 먼저 고치고** 화면이 따라간다. 화면 쪽에서 필요한 게 생기면 이 문서에 "요청" 메모를 남긴다.

v0.25.0에서 아래 요청이 전부 서버에 생겼다. 서버 테스트(가짜 시트·캘린더)는 통과했지만 **실제 Apps Script에서 돌려 본 건 아직 없다.** 바보가 배포한 뒤 실제 결과로 이 문서를 다시 맞춘다.

---

## 0. 공통

### 주소와 열쇠
- 처음 한 번, 바보가 Apps Script 편집기에서 `siteLink()`를 실행해서 나온 주소를 폰에서 연다:
  `https://<사이트 주소>/#k=<기기열쇠>&api=<Apps Script 웹앱 주소(URL 인코딩)>`
- 화면은 `#` 뒤의 `k`, `api`를 **기기에 저장**하고(IndexedDB 권장), **바로 주소창에서 `#` 부분을 지운다**(`history.replaceState`). 북마크·방문 기록에 열쇠가 남지 않게.
- 저장소·코드·로그 어디에도 열쇠나 웹앱 주소를 적지 않는다. 개발 중에는 가짜 서버(6절)를 쓴다.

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
  { "ok": false, "error": "unauthorized", "message": "등록이 풀렸어요. siteLink() 주소로 다시 열어 주세요", "ver": "v0.25.0" }
  ```
  → 화면은 "다시 등록 필요" 상태로 보여주고 대기열은 지우지 않는다.
- 서버 오류: `{ "ok": false, "message": "오류: ..." }`
- 네트워크 실패·시간 초과(Apps Script는 처리에 수 초~30초 걸릴 수 있음)는 화면이 재시도한다. 같은 `rid`로 다시 보내도 서버가 중복 처리하지 않는다.

### 요청ID `rid`
- 입력 한 건마다 화면이 만든다. 영숫자와 `-` `_` 8~64자 (`[A-Za-z0-9_-]`). 예: `w` + 시각(36진수) + 난수
- 오프라인에서 쌓였다가 나중에 보내도 같은 `rid`. 서버는 같은 `rid`를 두 번 적지 않는다.

### 입력 시각 `at`
- 입력한 순간의 시각. 형식은 두 가지만 받는다: 한국 시각 `"2026-12-12 21:10"`(초 선택) 또는 시간대가 붙은 ISO `"2026-12-12T12:10:00Z"`, `"...+09:00"`. **밀리초 숫자는 안 받는다.**
- "내일"은 서버가 받은 시각이 아니라 `at` 기준으로 계산된다. 7일 넘게 지난 `at`이나 서버 시각보다 5분 넘게 미래인 `at`은 무시하고 받은 시각을 쓴다.

### 입력 상태 (입력함 `status`)
```
대기 → 처리중 → 초안 ─(confirm)→ 처리됨 / 확인필요 ─(undo)→ 되돌림
                  ├─(hold)→ 보류 ─(confirm)→ …
                  └─(discard)→ 취소
처리중 → 실패 ─(retry)→ 대기
```
- `확인필요`: 넣긴 했는데 결과 줄에 ⚠️가 있음 (예: 식단 시트 실패)
- 질문·조회·찾기만 있는 입력은 초안 없이 바로 `처리됨`

---

## 1. 입력

### `enqueue`
원문만 받아 '입력함' 탭에 적고 바로 답한다 (1초 안팎). AI·캘린더 처리 없음.

```json
요청 { "action": "enqueue", "text": "내일 7시 동탄 헬스장 1시간", "rid": "wlq3k9x2ab", "at": "2026-12-12T21:10:00+09:00", "lat": 37.2, "lng": 127.07 }
응답 { "ok": true, "queued": true, "rid": "wlq3k9x2ab", "message": "접수됨" }
중복 { "ok": true, "queued": true, "dup": true, "rid": "wlq3k9x2ab", "message": "이미 접수됨" }
```
- `text` 최대 500자. `lat`/`lng`는 선택(찾기·출발지용). **위치는 시트에 저장되지 않고 1시간 뒤 사라진다.** 1시간 넘게 보류한 뒤 확정하면 출발지는 집 기준.

### `process`
접수된 입력을 이해해서 **초안**으로 돌려준다. 시트·캘린더에 아무것도 안 쓴다 (AI 사용량 기록만). `rid`가 없으면 가장 오래된 `대기` 1건.

```json
요청 { "action": "process", "rid": "wlq3k9x2ab" }
응답 {
  "ok": true, "done": true, "rid": "wlq3k9x2ab", "draft": true, "status": "초안",
  "items": [
    { "n": 0, "kind": "일정", "op": "add", "title": "헬스장 운동", "state": "conflict",
      "date": "2026-12-13", "time": "19:00", "end": "20:00", "place": "헬스장",
      "conflict": { "eventId": "abc@google.com", "title": "저녁 식사", "date": "2026-12-13", "time": "19:30", "end": "20:30",
                    "options": ["move", "cancel", "keep"], "moveTo": "20:00", "moveAt": 1797159600000 } },
    { "n": 1, "kind": "공부", "op": "log", "title": "영어 수특 영어 3강", "state": "choice",
      "choices": [ { "id": "p3", "label": "2027 수능특강 영어", "sub": "2강까지" },
                   { "id": "p5", "label": "수능특강 영어독해연습", "sub": "아직 0강" },
                   { "id": "new", "label": "수특 영어", "sub": "새 강좌로 추가" } ] },
    { "n": 2, "kind": "식단", "op": "log", "title": "점심 닭가슴살 샐러드", "state": "ready" }
  ],
  "message": "확인 2건, 바로 넣을 수 있는 것 1건"
}
```
항목 필드:
| 필드 | 내용 |
|---|---|
| `n` | 항목 번호 (confirm의 `picks`·`conflicts`·`skip` 열쇠) |
| `kind` | 일정·할일·구매·조사·식단·외식·운동·수면·체중·공부·완료·수정·취소·아이디어·기록·장소설정·질문 등 |
| `op` | `add`(새 일정·할 일) / `move`(기존 일정 바꾸기) / `cancel`(기존 일정 지우기) / `log`(기록) / `ask`(답만) |
| `state` | `ready`(그대로 확정 가능) / `choice`(골라야 함) / `conflict`(겹침) / `info`(답만, 확정 때 답이 나옴) |
| `title` | 화면에 보일 이름 |
| `date` `time` `end` | 일정일 때만. `end`는 비어 있을 수 있음(기본 1시간) |
| `repeat` | 반복 일정이면 `매일`·`평일`·`월수금` 등 |
| `place` | 말한 장소 (있을 때만) |
| `sub` | 한 줄 설명 (예: `기한 내일`, 수정·취소는 `12/13(일) 19:00 헬스장 운동 → 8시`) |
| `warn` | 확인할 것 한 줄 (예: `오전/오후 확인`, `지난 날짜라 안 넣음`, `이미 지난 시각이라 오늘 할 일로 넣음`, 수정·취소 대상 못 찾음) |

- 겹침: 새 일정과 시간이 겹치는 캘린더 일정(바미 + 기본 캘린더, 종일 제외) 하나. `move`는 그 일정을 **새 일정이 끝나는 시각(`moveTo`)으로** 옮김(길이 그대로). 겹치는 게 더 있으면 `more`(개수). **반복 일정과 겹치면 `options`가 `["keep"]`뿐.**
- 강좌 고르기: 말한 강좌가 진도 탭 여러 줄에 맞거나, 하나도 안 맞는데 같은 과목 강좌가 있을 때. `new`는 말한 이름 그대로 새 강좌.
- 출발 시간(`trip`)은 초안에 없다 (카카오 호출 아끼려고). 확정 응답 `message`에 들어간다.
- 질문·조회·찾기만 있으면 `"draft": false`로 바로 답 (`message`, `card`, `html`, `results`).
- 이해 못 하면 `{ "ok": true, "done": true, "draft": false, "failed": 1, "message": "⚠️ 이해하지 못했어요 (...)" }`, 상태 `실패`.
- 이미 초안·보류인 입력에 다시 `process`하면 같은 초안을 준다.

### `confirm`
초안을 확정한다. 이때 처음으로 시트·캘린더에 쓴다. **AI를 다시 부르지 않는다** (초안 때 나눈 항목을 그대로 씀).
```json
요청 { "action": "confirm", "rid": "wlq3k9x2ab",
       "picks": { "1": "p3" },
       "conflicts": { "0": "move" },
       "skip": [2] }
응답 { "ok": true, "done": true, "draft": false, "rid": "wlq3k9x2ab", "failed": 0,
       "message": "↪️ 겹친 일정 옮김: 저녁 식사 19:30 → 20:00\n📅 12/13(일) 19:00 헬스장 운동 ...",
       "results": [ { "n": 0, "ok": true, "message": "📅 ..." }, { "n": 1, "ok": true, "message": "📚 ..." } ],
       "card": "c1a2b3", "html": "<div>...</div>" }
```
- `choice`·`conflict` 항목에 답이 없거나 없는 값이면 `{ ok:false, message:"고를 게 남았어요", missing:[1] }` (아무것도 안 씀)
- `skip`에 넣은 항목은 안 넣음. 전부 빼면 상태 `취소`.
- 보류해 둔 사이 **시간이 지난 일정은 빼고** `⚠️ 이미 지난 일정이라 뺌: ...` 줄을 붙인다.
- 두 번 눌러도 한 번만 처리 (두 번째는 `ok:false`, "이미 확정했거나 바뀌었어요").
- `results[].ok`가 false인 줄(⚠️)이 있으면 상태 `확인필요`.

### `hold` / `discard` / `retry`
```json
{ "action": "hold", "rid": "..." }     초안 → 보류 (아무것도 안 씀, 대기 목록에 남음. 보류도 confirm 가능)
{ "action": "discard", "rid": "..." }  초안·보류·대기·실패 → 취소
{ "action": "retry", "rid": "..." }    실패 → 대기 (그다음 화면이 process)
응답 { "ok": true, "rid": "...", "status": "보류", "message": "⏸ 보류: ..." }
```
- 그 상태에서 못 하는 요청이면 `{ ok:false, message:"지금 상태(처리됨)에선 못 해요" }`

### `result`
`process`·`confirm` 응답을 놓쳤을 때 다시 받는다 (6시간 안). 초안·보류면 초안을, 그 밖엔 상태와 결과 한 줄을 준다.
```json
요청 { "action": "result", "rid": "wlq3k9x2ab" }
응답 { ...process·confirm 응답과 같음..., "done": true }  또는  { "ok": true, "done": false, "message": "아직 처리 중이거나 결과가 사라졌어요" }
```

### `inbox`
최근 입력 20개, 최신이 먼저.
```json
{ "ok": true, "items": [ {
  "rid": "wlq3k9x2ab", "text": "내일 7시 ...", "at": "2026-12-12 21:10:05", "status": "초안",
  "kind": "일정", "summary": "확인 2건, 바로 넣을 수 있는 것 1건", "need": "conflict", "why": null, "undo": false } ] }
```
- `kind`: 초안의 첫 항목 종류 (초안이 없던 입력은 null)
- `summary`: 결과 한 줄 (초안이면 요약, 처리됐으면 첫 줄, 확인필요면 ⚠️ 줄)
- `need`: 초안·보류일 때 `conflict` > `choice` > null
- `why`: 실패·확인필요 이유 한 줄
- `undo`: 처리됨·확인필요면 true

### `undo`
확정된 입력 하나를 통째로 되돌린다 (그 입력이 만든 시트 줄은 상태 `정정`, 캘린더 일정·Tasks는 삭제).
```json
요청 { "action": "undo", "rid": "wlq3k9x2ab" }
응답 { "ok": true, "rid": "...", "message": "↩️ 되돌림: 일정 헬스장 운동, 할일 ...\n⚠️ 겹쳐서 옮기거나 취소한 기존 일정은 그대로야" }
```
- **못 되돌리는 것** (⚠️ 줄로 알려줌): 겹쳐서 옮기거나 취소한 기존 일정, 식단 시트(다른 파일), 진도 탭 현재 강, 장소 등록.

---

## 2. 오늘

### `today`
```json
요청 { "action": "today" }
응답 { "ok": true, "model": { ... } }
```
`model` 주요 필드:

| 필드 | 내용 |
|---|---|
| `day` | `{ymd, type, typeName}` 오늘 종류(학원날 등) |
| `now` | `"12/12(토) 21:10"` |
| `next` | 다음 일정 `{label, start(ms), inMin}` 또는 null |
| `today`, `tomorrow` | 일정 글줄 배열 (`"19:00 헬스장 운동"`) — 예전 화면용 |
| `events` | **일정 객체** `{today:[…], tomorrow:[…]}`, 항목 `{id, date, time, end, allDay, title, place, bami}` (`bami`: 바미가 만든 일정, `place`: 정해 둔 장소 이름) |
| `weather` | `{ok, place, ...}` 또는 `{ok:false, why}` |
| `morning` | 아침 점검 줄 (미세먼지·특보 등) 배열 |
| `plan`, `timeline` | 오늘 공부 계획 항목·시간표 |
| `reviewItems` | 오늘 복습 `{row, label}` |
| `study` | `{dday, reviewsToday, reviewsLate, todayDone, incomplete, progress:[…], week, lag}` |
| `study.lag` | 밀린 강 `[{subject, course, current, expect, lag}]` — 계획 기간에 고르게 들었다고 칠 때 오늘까지의 기대 강(`expect`)과 차이. 과외 따라가는 강좌는 뺌. 추정값 |
| `diet` | 오늘 식단 합계 `{kcal, carb, protein, fat, meals, ok}` |
| `body` | 칼로리·단백질 목표 등 (없으면 null) |
| `weightTrend` | `{last, date, diff7, from}` 최근 체중과 7일 전쯤 대비 (기록 없으면 null) |
| `todos` | 열린 할 일 `{row, label, late}` |
| `buys` | 살 것 `{row, label}` |
| `life` | 어제·오늘 운동·수면 |
| `warnings`, `suggest` | 점검 경고, 바미 제안 줄 |
| `books` | 필요한 교재 |
| `recent` | 최근 입력 |
| `news` | 에스파 소식 줄 (없을 수 있음) |

- 일정별 출발 시간은 아직 없다 (캘린더 일정 설명에만 있음).

### `act`
오늘 화면 버튼. 인증 필드 `key`와 겹치지 않게 **계획 키는 `key2`**.
```json
{ "action": "act", "type": "todo", "row": 12 }            할 일 완료 (Tasks도 완료)
{ "action": "act", "type": "buy", "row": 5 }              살 것 → 삼
{ "action": "act", "type": "review", "row": 8, "grade": "O" }  오늘 복습 완료. grade: O 맞음 / T 헷갈림 / X 틀림 (없으면 판정 없이)
{ "action": "act", "type": "lecture", "row": 3 }          진도 +1강
{ "action": "act", "type": "plan", "key2": "algF" }       오늘 계획 체크
{ "action": "act", "type": "fix", "row": 40, "kind": "아이디어" }  기록 종류 바로잡기
{ "action": "act", "type": "book", "row": 2, "value": "주문" }    교재 상태 (주문|있음)
응답 { "ok": true, "message": "✔️ 완료: ..." }
```

### `night`
밤 정리. 못 한 할 일(`todos[].row`)을 다음 날로. 새벽 5시 전에 하면 그날로.
```json
요청 { "action": "night", "carry": [12, 15] }
응답 { "ok": true, "moved": 2, "message": "2건 12/13(일)로" }
```
- 이미 완료·취소된 줄은 건너뜀. Tasks 기한도 같이 바꿈 (실패하면 message에 이유).

---

## 3. 장소

모든 장소(집 포함)를 같은 방식으로 등록한다: **검색 → 목록에서 고르기 → 부르는 이름.**

```json
{ "action": "places" }
 → { "ok": true, "places": [ { "alias": "헬스장", "name": "OO짐 동탄점", "type": "place" },
                             { "alias": "집", "name": "경기 화성시 동탄대로 181", "type": "address" } ] }

{ "action": "placeSearch", "q": "동탄 헬스", "lat": 37.2, "lng": 127.07 }
 → { "ok": true, "results": [ { "id": "k:12345", "name": "OO짐 동탄점", "addr": "화성시 ...", "type": "place", "cat": "" },
                              { "id": "a:경기 화성시 동탄대로 181", "name": "경기 화성시 동탄대로 181", "type": "address" } ] }

{ "action": "placeHere", "lat": 37.2, "lng": 127.07 }
 → { "ok": true, "results": [ { "id": "a:경기 화성시 ...", "name": "경기 화성시 ...", "type": "address" } ] }   현재 위치의 주소 후보

{ "action": "placeSave", "alias": "집", "id": "a:경기 화성시 동탄대로 181" }  → { "ok": true, "message": "📍 집 = 경기 화성시 동탄대로 181" }
{ "action": "placeRemove", "alias": "학원" }                                  → { "ok": true, "message": "📍 학원 지움" }
```
- 주소 후보는 검색어에 숫자나 `로·길·동·읍·면·리`가 있을 때만 같이 찾는다 (카카오 호출 아끼기).
- `k:` 가게는 **검색하고 1시간 안에** 저장해야 한다 (넘으면 "다시 검색해서 골라 주세요").
- 서버는 좌표를 저장하지 않는다. 가게는 카카오ID, 주소는 고른 주소 글자만. 쓸 때마다 카카오에서 다시 찾는다.
- 같은 이름으로 다시 저장하면 예전 줄은 `바뀜`(행은 안 지움). `placeRemove`는 `삭제` 표시.
- 부르는 이름: 공백 빼고 12자까지.

---

## 4. 찾기

### `find`
AI 없이 바로 찾는다 (비용 없음, 카카오는 차 시간 잴 때만).
```json
요청 { "action": "find", "q": "양평 국밥", "filter": "eat", "lat": 37.2, "lng": 127.07, "date": "2026-12-13" }
응답 { "ok": true, "message": "", "results": [
  { "id": "m:213", "type": "eat", "name": "양평 OO순대국", "area": "양평군 옥천면", "tag": "국밥",
    "rating": { "main": 4.4, "google": 4.5 }, "mine": 4.5, "visits": 2, "saved": false,
    "km": 1.2, "carMin": 14, "walkMin": null, "parking": "가게 주차", "lot": "",
    "menu": "국밥", "kcal": 640, "protein": 32, "kcalPer": "",
    "links": [ { "t": "길찾기", "u": "https://map.kakao.com/..." }, { "t": "카카오맵", "u": "..." }, { "t": "네이버", "u": "..." } ] },
  { "id": "ph:ab12", "type": "pharmacy", "name": "동탄 OO약국", "openNow": true, "until": "23:00", "km": 0.4, "walkMin": 7, "phone": "031-...", "links": [...] },
  { "id": "pl:헬스장", "type": "mine", "name": "헬스장", "sub": "OO짐 동탄점", "addrType": "place" }
] }
```
- `filter`: `eat`(외식, 평점 3.5 이상) / `pharmacy`(약국, 위치 필요) / `mine`(내 장소) / `all`(약국이란 말이 있으면 약국, 아니면 외식 + 내 장소)
- `q` 해석: 두 낱말 이상이면 앞 = 지역, 나머지 = 메뉴. 한 낱말이면 지역 이름(동탄·양평처럼)인지 확인해서 지역 또는 메뉴. `맛집·식당·밥집`은 뺌. 메뉴만 있고 위치가 없으면 결과 없이 `message`로 알려줌.
- `date`를 주면 그날 휴무인 곳을 뺀다.
- `rating.main` = 맛집DB 주평점, `google` = 구글평점 (없으면 null)
- `mine` = 나만의 평점(발바닥, 최근 방문 기준), `visits` = 방문 횟수, `saved` = 찜. 맛집DB `찜·방문` 탭(맛집 사이트 형식: `종류`가 방문·예정·찜, `내평점` 0.5~5)에서 읽음
- `carMin`·`walkMin`은 **지금 내 위치에서 찾을 때만** (지역 이름으로 찾으면 null)
- `kcal`·`protein`은 식품DB 기준 **추정값**. 화면에 "약"을 붙일 것. `kcalPer`가 있으면 1인분이 아니라 그 양(`100g` 등) 기준
- 결과가 없거나 일부 못 찾으면 `message`에 이유

### `eatPick` / `eatFinal`
한 곳 바로 담기와 여러 곳 고른 뒤 최종 선택 둘 다.
```json
{ "action": "eatPick", "ids": ["m:213", "m:88", "m:301"] }
 → { "ok": true, "pickId": "pk1a2b3c4d", "items": [ { "id": "m:213", "name": "..." }, ... ] }   (후보는 기록 안 함, 6시간 유지, 2~10곳)

{ "action": "eatFinal", "id": "m:213", "pickId": "pk1a2b3c4d", "date": "2026-12-13", "time": "12:30", "meal": "점심", "rid": "w..." }
 → 초안 (process 응답과 같은 모양, kind "일정", title "점심 양평 OO순대국") → confirm
```
- 한 곳 바로 담기는 `pickId` 없이 `eatFinal`.
- `rid`는 선택 (없으면 서버가 만듦, 응답에 있음). 같은 `rid`로 다시 보내면 같은 초안.
- `meal`: 아침·점심·저녁·간식·야식·브런치 중 하나 또는 생략. `date`는 오늘 이후만.
- 외식 일정은 출발 시간 계산이 아직 없다.
- 확정되면 캘린더 일정. 맛집DB `찜·방문`에 '예정'으로 적는 건 **서버 설정(`MATJIP_WRITE_VISITS`)이 꺼져 있어서 아직 안 함** (확정 message에 "(맛집DB 찜·방문 기록은 아직 꺼져 있음)").

### `bookmark`
```json
{ "action": "bookmark", "id": "m:213", "on": true } → { "ok": true, "saved": true }
```
- **지금은 꺼져 있음:** `{ ok:false, message:"아직 준비 중 (맛집DB 쓰기가 꺼져 있어요)" }`. 바보가 바미에 맛집DB 쓰기를 허락하면 켠다(맛집 사이트 형식으로 `종류` '찜' 한 줄).
- 찜 빼기(`on:false`)는 켜져도 맛집 사이트에서.

---

## 5. 상태

### `status`
```json
응답 { "ok": true,
  "lastProcessed": "2026-12-12 21:31:02",
  "waiting": 0, "drafts": 1, "aiToday": 12, "aiLimit": 300,
  "failures": [ { "rid": "...", "text": "...", "at": "...", "why": "이해 못 함: API 오류 500" } ],
  "keys": [ { "name": "Apps Script", "ok": true, "lastError": "" },
            { "name": "AI", "ok": true, "lastError": "", "at": "", "checked": "2026-12-12 21:30:00" },
            { "name": "카카오", "ok": false, "lastError": "HTTP 401", "at": "2026-12-12 20:10:00", "checked": "..." },
            { "name": "공공데이터", "ok": false, "lastError": "DATA_KEY 없음", "at": "" } ] }
```
- 키 상태는 실제 호출을 새로 하지 않고 최근 호출 결과로 판단한다 (상태가 바뀌거나 30분 지나면 기록). 키가 스크립트 속성에 없으면 `"<이름> 없음"`.
- `lastError`·`at`: 마지막 실패와 그 시각 (지금은 정상이어도 남아 있을 수 있음, `ok`가 지금 상태)
- `failures`: 실패 상태 입력 최근 10개

---

## 6. 가짜 서버 (개발용, Codex)
- 위 형식 그대로 답하는 가짜 서버를 화면 저장소에 둔다. 주소에 `?mock=1`이거나 저장된 `api`가 없으면 가짜 서버를 쓴다.
- 지연(1~3초), 실패, `unauthorized`, 오프라인 상황을 흉내 낼 수 있게.
- v0.25.0에서 바뀐 것: 초안 항목 필드(`warn`, `sub`, `repeat`, `moveAt`, `more`, 강좌 `new`), `trip` 없음, 상태 `되돌림`, `today.events`·`study.lag`·`weightTrend`, `find` 결과 필드(`rating.main`, `km`, `lot`, `kcalPer`, `links`), `night`의 `moved`, `status`의 `waiting`·`drafts`·`aiToday`. 가짜 서버도 맞출 것.
