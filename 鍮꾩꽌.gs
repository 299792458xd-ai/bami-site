/* 비서.gs v0.23.1 — 이 파일 하나를 Apps Script 의 Code.gs 에 통째로 덮어쓰기. 에스파.gs 처럼 따로 만든 파일은 지우지 말 것 */

// ════════ Code.gs ════════
/**
 * 개인 비서 '바미' — 서버 스크립트 v0.7
 *
 * 투트랙 원칙
 *   AI(Claude Haiku)  : 자연어 이해 — 문장을 항목으로 나누고, 말한 표현·시제·관계를 뽑음. 질문에는 코드가 준 근거로 답함.
 *   코드(Apps Script) : 계산·검증·실행 — 날짜·시간 계산, 문맥 이어받기, 중복·겹침 검사, 캘린더·시트 쓰기, 숫자 집계.
 *   서로 보강         : 코드가 못 읽는 날짜 표현은 AI가 해석하고 코드가 다시 검증 / AI가 죽으면 코드 규칙으로 처리.
 *   충돌하면 코드의 사실·검증이 이긴다. AI는 숫자를 만들거나 시트를 직접 고치지 않는다.
 *
 * v0.23.1 (12/9): 공공데이터 키를 인코딩 키(%가 든 값)로 넣어도 두 번 인코딩하지 않음, 특보 조회가 403인데 '특보 없음'으로 나오던 것 고침
 * v0.23 (12/9): 보안 — 주소·화면에 마스터 TOKEN을 안 씀(카드는 6시간 서명, 오늘 화면은 열람 서명, GET 토큰 폐지),
 *   할일 → Google Tasks '바미' 목록(체크하면 시트도 완료), 실패 이유를 기록 메모에 남김(장소·약국·카카오·공공데이터 키),
 *   날짜·기간 해석 보강(이번주 주말, 다음주 주말, 이번달, ~부터 ~까지, 앞으로 N일, 28일 수, 모레 저녁, 일주일 뒤 등),
 *   '까지/마감'이 있을 때만 마감, 일정 장소를 제목과 따로(캘린더 위치), 장소 지정 일반화("파리바게트는 OO점이야", "장소 지정: 안과 = OO안과"),
 *   아침 점검(미세먼지·기상특보), 기록 탭에 처리한 버전
 * v0.22 (12/9): 출발 알림 — 장소가 있는 일정이면 카카오 미래 길찾기로 '10분 전 도착' 출발 시각을 거꾸로 계산해 준비·출발 알림,
 *   장소는 한 번 정하면 기억([장소] 탭에 이름·카카오ID만, 좌표·주소는 저장 안 함), 출발지는 입력 위치 기본 / "집에서" 등 정한 곳 / 같은 입력의 앞 일정,
 *   5km 안은 도보 추정도, 공휴일(특일 API)·근처 공영주차장 메모, 일정 옮기면 다시 계산, 자정 점검 때 정한 출발지는 그날 교통으로 다시 계산,
 *   약국은 국립중앙의료원 API로 오늘 영업시간·지금 영업 중(실패하면 카카오), testDataApis()로 공공데이터 키 확인
 * v0.21 (12/9): 식단 기록 탭 '상태'(Y칸)가 '취소'인 줄은 합계에서 뺌, 맛집·추천 후보를 실제 차 시간순으로(카카오, 5km 안은 도보 추정도),
 *   후보마다 근처 공영주차장(맛집DB 주차장 탭), 근처 병원·약국 찾기(장소찾기, 카카오 결과는 저장 안 함), 카드에 전화 링크·아랫줄 표시
 *   스크립트 속성 KAKAO_KEY(맛집사이트와 같은 키)가 없으면 카카오 쪽은 건너뛰고 예전처럼 동작
 * v0.20 (12/9): 규칙으로 확실한 입력(맞장구·근처 맛집·음식 추천)은 AI 없이 처리하고 사용량 탭에 '규칙'으로 남김,
 *   추천요청 분류 추가(음식만 실제 추천, 나머지는 기록만), 추천을 할일·조사로 남기지 않음,
 *   오프라인 대기열(at=입력 시각, rid=요청ID) 받기, '500m' 같은 미터 반경 읽기, 맛집 카드에 주차 표시, '내일' 맛집은 그날 휴무로 거름
 *
 * 흐름
 *   단축어 → POST {token, action:'log', text, lat?, lng?, at?, rid?}
 *     1. 같은 말이 2분 안에 또 오면 이전 결과를 돌려줌 (재전송 중복 방지)
 *     2. 원문을 '기록' 탭에 먼저 저장
 *     3. AI가 항목으로 나눔 (시제 포함) → 항목별로 코드가 처리
 *     4. 결과 문장을 단축어로 돌려줌
 *   점검: POST {token, action:'check'} (토큰은 주소에 안 넣음)
 *   오늘 화면 주소: 편집기에서 todayLink() 실행 → 실행 기록에 나옴 (마스터 토큰 대신 열람 서명)
 *
 * 스크립트 속성: TOKEN(setup이 만듦), ANTHROPIC_API_KEY, KAKAO_KEY, DATA_KEY
 * 서비스: Google Tasks API (편집기 왼쪽 '서비스' +에서 추가, 식별자 Tasks)
 * 처음 한 번: setup(). 진도 탭 채우기는 seedCurriculum() (선택).
 */

// ── 설정 (써보면서 여기만 고치면 됨) ─────────────────────
const TZ = 'Asia/Seoul';
const MODEL = 'claude-haiku-5-5';
const DAYS = '일월화수목금토';

const LOG_SHEET = '기록';
const EVENT_SHEET = '일정';
const TODO_SHEET = '할일';
const PURCHASE_SHEET = '구매';
const WORKOUT_SHEET = '운동';
const SLEEP_SHEET = '수면';
const STUDY_SHEET = '공부';
const PROGRESS_SHEET = '진도';
const REVIEW_SHEET = '복습';
const EATOUT_SHEET = '외식';
const USAGE_SHEET = '사용량';
const BOOK_SHEET = '교재';

const TAB_HEADERS = {
  '기록': ['시각', '원문', '프로젝트', '메모', '입력', '요청ID', '버전'],
  '일정': ['일정ID', '날짜', '시간', '제목', '반복', '상태', '확인', '기록행', '만든시각', '장소', '출발지'],
  '장소': ['이름', '카카오ID', '가게이름', '메모', '등록일', '상태'],
  '할일': ['등록', '내용', '기한', '상태', '완료일', '기록행', 'TaskID'],
  '구매': ['등록', '품목', '메모', '상태', '기록행'],
  '운동': ['날짜', '종류', '내용', '분', '기록행', '상태'],
  '수면': ['날짜', '취침', '기상', '수면시간', '컨디션', '기록행', '상태'],
  '공부': ['날짜', '과목', '단원', '내용', '기록행', '종류', '판정', '상태', '강좌', '강'],
  '진도': ['과목', '강좌', '총강', '현재강', '갱신일', '상태', '메모'],
  '복습': ['ID', '과목', '범위', '최초학습일', '단계', '다음복습일', '상태', '마지막판정', '이력', '원본행'],
  '외식': ['날짜', '끼니', '가게', '식당ID', 'DB이름', '메뉴', '기록행', '상태'],
  '사용량': ['시각', '용도', '입력토큰', '출력토큰', '추정비용($)'],
  '교재': ['교재', '과목', '강좌', '필요시점', '상태', '가격', '메모'],
  '체중': ['날짜', '체중', '체지방량', '제지방량', '메모', '기록행', '상태'],
  '입력함': ['받은시각', '요청ID', '원문', '입력', '상태', '처리시각', '입력시각', '초안', '결과'],
};
const INBOX_SHEET = '입력함';

// 캘린더
const CAL_NAME = '바미';
const EVENT_ALERT_MINUTES = [60];        // 시간 있는 일정: 몇 분 전 알림
const ALLDAY_ALERT_MINUTES = [180];      // 종일 일정: 전날 21시. 빈 배열이면 알림 없음
const DEFAULT_EVENT_MINUTES = 60;
const LAST_EVENT_MINUTES = 30;           // "그거 한 시간 늦춰"가 가리킬 수 있는 시간

const WEEK_START = 1;                    // 1 = 월요일 시작
const PM_IF_HOUR_AT_MOST = 6;            // 오전/오후 없는 1~6시는 오후로

// 공부 (브리핑 엔진 10장)
const REVIEW_DAYS = [1, 3, 14, 28, 42, 56, 70];
const REVIEW_SUBJECTS = ['수학'];        // 자동 복습을 만드는 과목
const REVIEW_SHOW_MAX = 5;               // 점검에 보여줄 복습 개수
const REVIEW_TO_CALENDAR = true;         // 자정 점검 때 오늘 복습을 캘린더 하루 1건으로

// AI 비용·안전장치
const DAILY_AI_LIMIT = 300;              // 하루 AI 호출 상한 (넘으면 규칙으로만 처리)
const PRICE_IN = 0.10, PRICE_OUT = 0.50; // Haiku 5.5, 100만 토큰당 $ (2026-10 공식 가격)
const DEDUP_SECONDS = 120;

// 맛집DB (읽기 전용)
const MATJIP_ID = '1BrAbV-ez_017hSLsYMmQixxfQ9-xu5oe1DL8uZdc4Dk';
const MATJIP_SHEET = '식당';
const MATJIP_VISIT_SHEET = '찜·방문';
const MATJIP_WRITE_VISITS = false;
const NEARBY_KM = 2;
const MATJIP_TOP = 5;

const VERSION = 'v0.25.0';
const KINDS = ['일정', '할일', '완료', '수정', '취소', '식단', '외식', '운동', '수면', '공부',
  '구매', '조사', '질문', '아이디어', '기록', '일정조회', '맛집찾기', '정정', '체중', '추천요청', '장소찾기'];
const RECO_DOMAINS = ['음식', '콘텐츠', '쇼핑', '공부', '기타'];
const QUEUE_MAX_AGE_DAYS = 7;            // 오프라인 대기열: 이보다 오래된 입력 시각은 안 믿고 받은 시각으로

// 바로잡을 때 고를 수 있는 종류
const FIX_KINDS = ['아이디어', '기록', '할일', '일정', '구매', '조사', '식단', '운동', '공부'];

const EXAM_DATE = '2027-11-18';          // 2028학년도 수능


// ── 설치 ────────────────────────────────────────────────
function setup() {
  const props = PropertiesService.getScriptProperties();
  let token = props.getProperty('TOKEN');
  if (!token) {
    token = Utilities.getUuid();
    props.setProperty('TOKEN', token);
  }
  const made = ensureTabs_().concat(ensurePlanRows_().map(function (c) { return '진도!' + c; }));
  const cal = bamiCal_();
  Logger.log('TOKEN: ' + (token ? '있음 (값은 스크립트 속성에서만 확인)' : '없음'));
  Logger.log('ANTHROPIC_API_KEY: ' + (props.getProperty('ANTHROPIC_API_KEY') ? '있음' : '없음 — 스크립트 속성에 넣어줘'));
  Logger.log('새로 만든 탭·열: ' + (made.length ? made.join(', ') : '없음'));
  Logger.log('캘린더: ' + cal.getName());
}

function removeTriggers() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'tick') { ScriptApp.deleteTrigger(t); n++; }
  });
  Logger.log('지운 트리거: ' + n + '개');
}
function tick() {}

/** 없는 탭은 만들고, 있는 탭은 오른쪽에 빠진 머리글만 채운다 (기존 칸은 안 건드림) */
function ensureTabs_() {
  const ss = SpreadsheetApp.getActive();
  const made = [];
  Object.keys(TAB_HEADERS).forEach(function (name) {
    const head = TAB_HEADERS[name];
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, head.length).setValues([head]);
      made.push(name);
      return;
    }
    const cur = sh.getRange(1, 1, 1, head.length).getValues()[0];
    head.forEach(function (h, i) {
      if (String(cur[i] || '').trim() === '') {
        sh.getRange(1, i + 1).setValue(h);
        made.push(name + '!' + h);
      }
    });
  });
  return made;
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh && TAB_HEADERS[name]) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TAB_HEADERS[name].length).setValues([TAB_HEADERS[name]]);
  }
  return sh;
}

/** 탭 끝에 한 줄 추가 (추가만 함). 반환: 행 번호 */
function addRow_(name, row) {
  const sh = sheet_(name);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const r = sh.getLastRow() + 1;
    sh.getRange(r, 1, 1, row.length).setNumberFormat('@').setValues([row.map(function (v) { return v === null || v === undefined ? '' : v; })]);
    return r;
  } finally {
    lock.releaseLock();
  }
}

function prop_(k) {
  return PropertiesService.getScriptProperties().getProperty(k);
}

function bamiCal_() {
  const cals = CalendarApp.getCalendarsByName(CAL_NAME);
  if (cals && cals.length) return cals[0];
  return CalendarApp.createCalendar(CAL_NAME, { timeZone: TZ });
}

/** 일정을 읽을 캘린더: 바미 + 기본 캘린더 (중복 제거) */
function readCals_() {
  const out = [], seen = {};
  [bamiCal_(), CalendarApp.getDefaultCalendar()].forEach(function (c) {
    if (c && !seen[c.getId()]) { seen[c.getId()] = true; out.push(c); }
  });
  return out;
}


// ── 입구 ────────────────────────────────────────────────
/**
 * GET 은 마스터 TOKEN 을 받지 않는다 (주소는 기록·공유·화면 캡처로 새기 쉬움).
 *   카드:  ?view=card&id=…&k=만료.서명   (그 카드 한 장만, 6시간)
 *   오늘:  ?view=today&k=0.서명          (열람·체크 전용, TOKEN 을 바꾸면 무효)
 *   그 밖: 버전만 알려줌 (배포가 최신인지 확인용, 비밀 아님)
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.view === 'card' && p.id && verifyKey_('card:' + p.id, p.k)) return cardPage_(p.id);
    if (p.view === 'today' && verifyKey_('today', p.k)) return todayPage_(new Date(), String(p.k));
  } catch (err) {
    return json_({ ok: false, message: '화면 오류: ' + err.message, ver: VERSION });
  }
  return json_({ ok: false, error: p.view || p.token ? 'unauthorized' : 'no view', ver: VERSION });
}

// ── 서명 (마스터 TOKEN 으로 만든 HMAC. TOKEN 자체는 밖으로 안 나감) ──
function sign_(scope, exp) {
  const tok = prop_('TOKEN');
  if (!tok) return '';
  const raw = Utilities.computeHmacSha256Signature(scope + '|' + exp, tok);
  return Utilities.base64EncodeWebSafe(raw).replace(/=+$/, '').slice(0, 32);
}
/** 반환 '만료.서명'. ttlSec 0 = 만료 없음 (TOKEN 바꾸면 무효) */
function makeKey_(scope, ttlSec) {
  const exp = ttlSec ? Math.floor(Date.now() / 1000) + ttlSec : 0;
  return exp + '.' + sign_(scope, exp);
}
function verifyKey_(scope, key) {
  const m = String(key || '').match(/^(\d{1,12})\.([A-Za-z0-9_-]{20,40})$/);
  if (!m) return false;
  const exp = Number(m[1]);
  if (exp && exp < Date.now() / 1000) return false;
  const want = sign_(scope, exp);
  if (!want || want.length !== m[2].length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0;
}
function webBase_() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (err) { return ''; }
}
/** 편집기에서 실행: 오늘 화면 주소를 실행 기록에 찍음 (사파리에서 열고 홈 화면에 추가). 예전 ?token= 주소는 더 이상 안 열림 */
function todayLink() {
  const base = webBase_();
  Logger.log(base ? base + '?view=today&k=' + makeKey_('today', 0) : '웹 앱 배포 주소를 못 읽음 — 배포 후 다시 실행');
}

// ── v0.24: GitHub 사이트용 요청 ─────────────────────────────
/*
 * 사이트는 공개 저장소라 코드에 비밀값이 없음. 처음 한 번 siteLink()가 찍은 주소로 열면
 * 주소 # 뒤의 기기 열쇠(k)와 Apps Script 주소(api)를 그 폰이 기억함. # 뒤는 서버로 안 감.
 * 열쇠를 다 무효로 하려면 siteKeyReset() (TOKEN은 그대로, 시리 단축어도 그대로).
 *
 * 요청은 Content-Type text/plain 으로 JSON을 보냄 (다른 주소에서 와도 미리 묻기 없이 통과)
 * 요청 형식 전체는 API.md (화면 저장소와의 약속). 요약:
 *   enqueue → 입력함에 원문만 / process → 초안(아무것도 안 씀) / confirm → 이때 씀 / hold·discard·retry·undo
 *   inbox·result·today·act·night / places·placeSearch·placeHere·placeSave·placeRemove / find·eatPick·eatFinal·bookmark / status
 */
const SITE_INBOX_SHOW = 20;
function siteScope_() { return 'site:' + (prop_('SITE_GEN') || '1'); }

/** 편집기에서 실행: 사이트 첫 접속 주소를 실행 기록에 찍음 (폰 사파리로 한 번 열면 끝, 남한테 보내지 말 것) */
function siteLink() {
  const site = prop_('SITE_URL'), api = webBase_();
  if (!site) { Logger.log('스크립트 속성 SITE_URL 에 GitHub 사이트 주소(https://아이디.github.io/저장소/)를 넣고 다시 실행'); return; }
  if (!api) { Logger.log('웹 앱 배포 주소를 못 읽음 — 배포 후 다시 실행'); return; }
  Logger.log(site.replace(/#.*$/, '') + '#k=' + makeKey_(siteScope_(), 0) + '&api=' + encodeURIComponent(api));
}
/** 사이트 열쇠를 전부 무효로 (폰 분실 등). 다음 siteLink() 주소로 다시 등록 */
function siteKeyReset() {
  const n = Number(prop_('SITE_GEN') || '1') + 1;
  PropertiesService.getScriptProperties().setProperty('SITE_GEN', String(n));
  Logger.log('사이트 열쇠를 바꿨어요 (세대 ' + n + '). siteLink()로 새 주소를 받아요');
}

function siteApi_(body) {
  if (!verifyKey_(siteScope_(), body.key)) return { ok: false, error: 'unauthorized', message: '등록이 풀렸어요. siteLink() 주소로 다시 열어 주세요', ver: VERSION };
  const now = new Date();
  try {
    const out = siteRun_(body, now) || { ok: false, message: '처리 실패' };
    out.ver = VERSION;
    return out;
  } catch (err) {
    return { ok: false, message: '오류: ' + String(err.message || err).slice(0, 100), ver: VERSION };
  }
}

function siteRun_(body, now) {
  const a = String(body.action || '');
  switch (a) {
    case 'enqueue': return siteEnqueue_(body, now);
    case 'process': return siteProcess_(body, now);
    case 'result': return siteResult_(body);
    case 'confirm': return siteConfirm_(body, now);
    case 'hold': return siteSetStatus_(body, now, ['초안'], '보류', '⏸ 보류: 대기 목록에 남겨 둠 (아무것도 안 넣음)');
    case 'discard': return siteSetStatus_(body, now, ['초안', '보류', '대기', '실패'], '취소', '🗑 버림 (아무것도 안 넣음)');
    case 'retry': return siteSetStatus_(body, now, ['실패'], '대기', '🔁 다시 처리할게요');
    case 'undo': return siteUndo_(body, now);
    case 'inbox': return { ok: true, items: inboxRows_().slice(-SITE_INBOX_SHOW).reverse().map(inboxOut_) };
    case 'today': return { ok: true, model: siteToday_(now) };
    case 'act': {
      const res = pageActionRun_({ type: body.type, row: body.row, kind: body.kind, key: body.key2, value: body.value, grade: body.grade }, now);
      if (res && res.ok) pageCacheClear_(now);
      return res;
    }
    case 'night': return siteNight_(body, now);
    case 'places': return { ok: true, places: readPlaces_().map(function (p) { return { alias: p.alias, name: p.name, type: p.id === PLACE_ADDR_ID ? 'address' : 'place' }; }) };
    case 'placeSearch': return sitePlaceSearch_(body);
    case 'placeHere': return sitePlaceHere_(body);
    case 'placeSave': return sitePlaceSave_(body, now);
    case 'placeRemove': return sitePlaceRemove_(body);
    case 'find': return siteFind_(body, now);
    case 'eatPick': return siteEatPick_(body);
    case 'eatFinal': return siteEatFinal_(body, now);
    case 'bookmark': return siteBookmark_(body, now);
    case 'status': return siteStatus_(now);
  }
  return { ok: false, message: '모르는 요청' };
}

/** 입력함에 원문만 적고 바로 답함. 같은 요청ID가 이미 있으면 다시 안 적음 (오프라인 재전송) */
function siteEnqueue_(body, now) {
  const text = String(body.text || '').trim().slice(0, 500);
  const rid = ridOf_(body.rid);
  if (!text) return { ok: false, message: '빈 입력' };
  if (!rid) return { ok: false, message: '요청ID 없음' };
  const at = atOf_(body.at, now);
  const sh = inboxSheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const last = sh.getLastRow(), n = Math.min(500, last - 1);
    const seen = n > 0 && sh.getRange(last - n + 1, 2, n, 1).getValues().some(function (v) { return String(v[0]) === rid; }); // 요청ID는 2열
    if (seen) return { ok: true, queued: true, dup: true, rid: rid, message: '이미 접수됨' };
    sh.appendRow([stamp_(now), rid, text, '웹', '대기', '', at ? stamp_(at) : '']);
  } finally {
    lock.releaseLock();
  }
  const loc = locOf_(body);
  if (loc) CacheService.getScriptCache().put('INLOC_' + rid, JSON.stringify(loc), 3600); // 위치는 시트에 안 적음 (1시간 뒤 사라짐)
  return { ok: true, queued: true, rid: rid, message: '접수됨' };
}

// ── v0.25: 초안 → 확정 ─────────────────────────────────────
/*
 * 사이트 입력은 처리해도 바로 쓰지 않고 '초안'으로 돌려줌 (입력함 8열에 나눈 항목을 JSON으로 보관 → 확정 때 AI 다시 안 부름).
 * 질문·조회·찾기처럼 쓸 게 없는 입력만 바로 답함. 시리 단축어(doPost log)는 지금처럼 바로 넣음.
 * 상태: 대기 → 처리중 → 초안 → (확정) 처리됨/확인필요 · (보류) 보류 · (버림) 취소 · 실패 → (retry) 대기 · 처리됨 → (undo) 되돌림
 */
const INFO_KINDS = ['질문', '일정조회', '맛집찾기', '추천요청', '장소찾기'];
function stamp_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm:ss'); }

/** 입력함 탭 (예전 탭엔 8·9열 머리글이 없어서 한 번 채움) */
function inboxSheet_() {
  const sh = sheet_(INBOX_SHEET);
  const c = CacheService.getScriptCache();
  if (!c.get('INBOX_HEAD9')) {
    const h = sh.getRange(1, 8, 1, 2).getValues()[0];
    if (!String(h[0] || '') || !String(h[1] || '')) sh.getRange(1, 8, 1, 2).setValues([['초안', '결과']]);
    c.put('INBOX_HEAD9', '1', 21600);
  }
  return sh;
}

function inboxRows_() {
  const sh = inboxSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - 199); // 한계: 최근 200줄만 봄. 오래 쌓이면 더 넓히거나 정리
  return sh.getRange(from, 1, last - from + 1, 9).getDisplayValues().map(function (v, i) {
    return { row: from + i, at: v[0], rid: v[1], text: v[2], status: v[4], doneAt: v[5], inputAt: v[6], draft: v[7], result: v[8] };
  }).filter(function (r) { return r.rid; });
}
function inboxByRid_(rid) {
  rid = ridOf_(rid);
  return rid ? inboxRows_().filter(function (x) { return x.rid === rid; }).pop() || null : null;
}
function setInbox_(r, status, now, draft, result) {
  const sh = inboxSheet_();
  sh.getRange(r.row, 5, 1, 2).setValues([[status, stamp_(now)]]);
  if (draft !== undefined) sh.getRange(r.row, 8).setValue(draft);
  if (result !== undefined) sh.getRange(r.row, 9).setValue(String(result).replace(/\n/g, ' / ').slice(0, 200));
  r.status = status;
}
function inLoc_(rid) {
  try { return JSON.parse(CacheService.getScriptCache().get('INLOC_' + rid) || 'null'); } catch (err) { return null; }
}
function draftOf_(r) {
  try { return r && r.draft ? JSON.parse(r.draft) : null; } catch (err) { return null; }
}

function inboxOut_(r) {
  const d = draftOf_(r), view = d && d.view || [];
  const open = r.status === '초안' || r.status === '보류';
  const need = !open ? null : view.some(function (v) { return v.state === 'conflict'; }) ? 'conflict' : view.some(function (v) { return v.state === 'choice'; }) ? 'choice' : null;
  return {
    rid: r.rid, text: r.text, at: r.at, status: r.status,
    kind: view[0] ? view[0].kind : null, summary: r.result || '', need: need,
    why: r.status === '실패' || r.status === '확인필요' ? r.result || '' : null,
    undo: r.status === '처리됨' || r.status === '확인필요',
  };
}

/** 입력함의 대기 줄을 처리. rid 없으면 가장 오래된 대기 1개 */
function siteProcess_(body, now) {
  const rid = ridOf_(body.rid);
  const rows = inboxRows_();
  const r = rid ? rows.filter(function (x) { return x.rid === rid; }).pop() : rows.filter(function (x) { return x.status === '대기'; })[0];
  if (!r) return { ok: false, message: rid ? '접수된 입력이 없어요' : '처리할 입력이 없어요' };
  if (r.status === '초안' || r.status === '보류') return draftOut_(r, draftOf_(r));
  if (r.status !== '대기') return siteResult_({ rid: r.rid }, r);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    // 화면이 두 번 눌러도 한 번만: 잠근 뒤 상태를 다시 봄
    const cur = inboxSheet_().getRange(r.row, 5).getValue();
    if (String(cur) !== '대기') return { ok: true, done: false, rid: r.rid, message: '이미 처리 중이에요' };
    inboxSheet_().getRange(r.row, 5).setValue('처리중');
  } finally {
    lock.releaseLock();
  }
  const loc = inLoc_(r.rid);
  const at = r.inputAt ? atOf_(r.inputAt, now) : null, t = at || now;
  let p;
  try {
    p = parseInput_(r.text, t);
  } catch (err) {
    setInbox_(r, '실패', now, undefined, '오류: ' + String(err.message || err).slice(0, 80));
    throw err;
  }
  if (p.fail !== undefined) {
    setInbox_(r, '실패', now, undefined, '이해 못 함: ' + p.fail);
    return { ok: true, done: true, rid: r.rid, draft: false, failed: 1, message: '⚠️ 이해하지 못했어요 (' + p.fail + '). 원문은 입력함에 남겨 뒀어요' };
  }
  // 질문·조회·찾기만 있으면 바로 답 (쓸 게 없음)
  if (p.items.every(function (it) { return INFO_KINDS.indexOf(it.kind) >= 0; })) {
    const res = handleLog_(r.text, '웹', t, loc, { rid: r.rid, queued: !!at && now - at > 120000, items: p.items, note: p.note, aiError: p.aiError }) || { ok: false, message: '처리 실패' };
    return finishRun_(r, res, now);
  }
  const ctx = { now: t, loc: loc, text: r.text, lastDate: '', lastTime: '', lastFindDate: '', itemCount: p.items.length };
  let d, json;
  try {
    d = { items: packItems_(p.items), view: draftView_(p.items, ctx), note: p.note, aiError: p.aiError };
    json = JSON.stringify(d);
    if (json.length > 45000) throw new Error('초안이 너무 김 (항목을 나눠서 보내줘)'); // 시트 한 칸 한도 5만 자
  } catch (err) {
    setInbox_(r, '실패', now, undefined, '초안 만들기 실패: ' + String(err.message || err).slice(0, 80)); // '처리중'에 멈추지 않게
    throw err;
  }
  setInbox_(r, '초안', now, json, draftSummary_(d.view));
  return draftOut_(r, d);
}

function siteResult_(body, row) {
  const rid = ridOf_(body.rid);
  if (!rid) return { ok: false, message: '요청ID 없음' };
  const cache = CacheService.getScriptCache();
  const hit = cache.get('SITE_' + rid) || cache.get('RID_' + rid);
  if (hit) return Object.assign(JSON.parse(hit), { done: true, rid: rid });
  const r = row || inboxByRid_(rid);
  if (r && (r.status === '초안' || r.status === '보류')) return draftOut_(r, draftOf_(r));
  if (r && r.status && r.status !== '대기' && r.status !== '처리중') return { ok: true, done: true, rid: rid, status: r.status, message: r.result || '이미 처리했어요 (' + r.status + ')' };
  return { ok: true, done: false, rid: rid, message: '아직 처리 중이거나 결과가 사라졌어요' };
}

function draftOut_(r, d) {
  if (!d) return { ok: false, rid: r.rid, message: '초안이 깨졌어요. 버리고 다시 보내 주세요' };
  return { ok: true, done: true, rid: r.rid, draft: true, status: r.status, items: d.view, message: draftSummary_(d.view) };
}
function draftSummary_(view) {
  const need = view.filter(function (v) { return v.state === 'choice' || v.state === 'conflict'; }).length;
  const ready = view.filter(function (v) { return v.state === 'ready'; }).length;
  const info = view.filter(function (v) { return v.state === 'info'; }).length;
  return [need ? '확인 ' + need + '건' : '', ready ? '바로 넣을 수 있는 것 ' + ready + '건' : '', info ? '답 ' + info + '건' : ''].filter(String).join(', ') || '넣을 게 없어요';
}

/** 시트에 보관할 항목: 빈 칸은 뺌 */
function packItems_(items) {
  return items.map(function (it) {
    const o = { kind: it.kind };
    ITEM_FIELDS.forEach(function (f) { if (it[f]) o[f] = it[f]; });
    return o;
  });
}
function unpackItems_(arr) {
  return (arr || []).map(function (o) { return Object.assign(blankItem_(o.kind), o); });
}

/** 항목 → 화면에 보여줄 초안 (아무것도 안 씀. 날짜·겹침·강좌는 지금 시트·캘린더로 계산) */
function draftView_(items, ctx) {
  const today = ymd_(ctx.now), nowHm = Utilities.formatDate(ctx.now, TZ, 'HH:mm');
  let prog = null;
  return items.map(function (it0, n) {
    const it = Object.assign({}, it0);
    const v = { n: n, kind: it.kind, op: 'log', title: draftTitle_(it, ctx), state: 'ready' };
    if (INFO_KINDS.indexOf(it.kind) >= 0) { v.op = 'ask'; v.state = 'info'; return v; }
    if (it.kind === '일정' && it.tense === '완료') { v.sub = '지난 일이라 기록만'; return v; }
    const plan = it.tense === '예정' && PLAN_KINDS.indexOf(it.kind) >= 0;
    const timed = it.time_text || (plan && it.kind === '수면' && it.bed_text);
    if (it.kind === '일정' || (it.kind === '할일' && it.time_text) || (plan && timed)) {
      v.op = 'add';
      const w = resolveWhen_(Object.assign({}, it, { time_text: it.time_text || (it.kind === '수면' ? it.bed_text : '') }), ctx);
      if (w.error) { v.warn = w.error; return v; }
      v.date = w.date; v.time = w.time; v.end = w.endTime;
      if (it.repeat) v.repeat = it.repeat;
      const place = cleanTitle_(it.place || '').slice(0, 40);
      if (place) v.place = place;
      if (w.ambiguous) v.warn = '오전/오후 확인';
      if (w.aiDate) v.warn = '날짜는 AI가 해석함, 확인';
      if (w.warn) v.warn = w.warn;
      ctx.lastDate = w.date || ctx.lastDate;
      ctx.lastTime = w.time || ctx.lastTime;
      if (!it.repeat && w.date && w.date < today) { v.warn = '지난 날짜라 안 넣음'; return v; }
      if (!it.repeat && w.date === today && w.time && w.time <= nowHm) { v.warn = '이미 지난 시각이라 오늘 할 일로 넣음'; return v; }
      if (w.time && !it.repeat) {
        const c = draftConflict_(w.date, w.time, w.endTime);
        if (c) { v.state = 'conflict'; v.conflict = c; }
      }
      return v;
    }
    if (it.kind === '수정' || it.kind === '취소') {
      v.op = it.kind === '수정' ? 'move' : 'cancel';
      if (it.date_text) ctx.lastFindDate = it.date_text;
      else if (ctx.lastFindDate && it.time_text) it.date_text = ctx.lastFindDate;
      const f = findEvent_(it, ctx);
      if (f.error) v.warn = f.error;
      else v.sub = eventLabel_(f.row) + (v.op === 'move' ? ' → ' + [it.new_date_text, it.new_time_text].filter(String).join(' ') : '');
      return v;
    }
    if (/^(할일|구매|조사|장소설정)$/.test(it.kind) || plan) {
      v.op = 'add';
      if (it.date_text) v.sub = '기한 ' + it.date_text;
      if (plan) v.sub = '시간이 없어서 일정 대신 ' + (it.kind === '식단' || it.kind === '외식' ? '식당 후보만' : '할 일로');
      return v;
    }
    if (it.kind === '공부' && it.course && it.lecture) {
      const d = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, true) : null;
      prog = prog || readProgressRows_();
      const hits = progressHits_(cleanTitle_(it.course), d && d.date ? d.date : today, prog);
      const opt = function (p) { return { id: 'p' + p.row, label: p.course, sub: p.current ? p.current + '강까지' : '아직 0강' }; };
      if (hits.length > 1) {
        v.state = 'choice';
        v.choices = hits.slice(0, 6).map(opt);
      } else if (!hits.length) {
        // 이름이 안 맞으면 같은 과목 강좌 중에 고르거나 새 강좌로 (진도 탭에 엉뚱한 줄이 생기지 않게)
        const subj = normSubject_(it.subject);
        const same = subj ? prog.filter(function (p) { return p.subject === subj; }) : [];
        if (same.length) {
          v.state = 'choice';
          v.choices = same.slice(0, 6).map(opt).concat([{ id: 'new', label: cleanTitle_(it.course), sub: '새 강좌로 추가' }]);
        } else v.sub = '진도 탭에 새 강좌로 추가';
      }
    }
    return v;
  });
}

function draftTitle_(it, ctx) {
  const j = function (a) { return cleanTitle_(a.filter(function (x) { return x; }).join(' ')).slice(0, 60); };
  switch (it.kind) {
    case '식단': return j([it.meal, it.food]) || j([ctx.text]);
    case '외식': return j([it.meal, it.place || it.area, it.menu || it.food]) || j([ctx.text]);
    case '공부': return j([normSubject_(it.subject), it.course, lectureNo_(it.lecture) ? lectureNo_(it.lecture) + '강' : '', it.unit]) || j([ctx.text]);
    case '수면': return j(['취침', it.bed_text || it.time_text, it.wake_text ? '기상 ' + it.wake_text : '']);
    default: return j([it.title || it.food || it.menu || it.detail || ctx.text]);
  }
}

/** 새 일정과 겹치는 캘린더 일정 하나 (종일 제외). 반복 일정은 옮기기·취소 대신 '그대로'만 */
function draftConflict_(date, time, end) {
  const s = atKst_(date, +time.slice(0, 2), +time.slice(3));
  let e = end ? atKst_(date, +end.slice(0, 2), +end.slice(3)) : s + DEFAULT_EVENT_MINUTES * 60000;
  if (e <= s) e += 86400000;
  const evs = listEvents_(s, e).filter(function (ev) { return !ev.allDay && ev.start < e && (ev.end || ev.start + 1) > s; });
  if (!evs.length) return null;
  const ev = evs[0], hhmm = function (ms) { return Utilities.formatDate(new Date(ms), TZ, 'HH:mm'); };
  const o = { eventId: ev.id, title: ev.title, date: ev.day, time: ev.hm, end: ev.end ? hhmm(ev.end) : '', options: ev.rec ? ['keep'] : ['move', 'cancel', 'keep'] };
  if (!ev.rec) { o.moveTo = hhmm(e); o.moveAt = e; }
  if (evs.length > 1) o.more = evs.length - 1;
  return o;
}

/** 초안 확정: 고른 것·겹침 처리를 반영하고 이때 처음 시트·캘린더에 씀 */
function siteConfirm_(body, now) {
  const r = inboxByRid_(body.rid);
  if (!r) return { ok: false, message: '접수된 입력이 없어요' };
  if (r.status !== '초안' && r.status !== '보류') return { ok: false, rid: r.rid, message: '확정할 초안이 아니에요 (' + (r.status || '상태 없음') + ')' };
  const d = draftOf_(r);
  if (!d) return { ok: false, rid: r.rid, message: '초안이 깨졌어요. 버리고 다시 보내 주세요' };
  const obj = function (x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
  const picks = obj(body.picks), conf = obj(body.conflicts);
  const skip = (Array.isArray(body.skip) ? body.skip : []).map(Number);
  const live = d.view.filter(function (v) { return skip.indexOf(v.n) < 0; });
  const picked = function (v) { return (v.choices || []).filter(function (c) { return c.id === String(picks[v.n]); })[0]; };
  const missing = live.filter(function (v) {
    return (v.state === 'choice' && !picked(v)) || (v.state === 'conflict' && (v.conflict.options || []).indexOf(String(conf[v.n])) < 0);
  }).map(function (v) { return v.n; });
  if (missing.length) return { ok: false, rid: r.rid, message: '고를 게 남았어요', missing: missing };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cur = String(inboxSheet_().getRange(r.row, 5).getValue());
    if (cur !== '초안' && cur !== '보류') return { ok: false, rid: r.rid, message: '이미 확정했거나 바뀌었어요 (' + cur + ')' };
    inboxSheet_().getRange(r.row, 5).setValue('처리중');
  } finally {
    lock.releaseLock();
  }
  const items = unpackItems_(d.items);
  const pre = [], keep = [], idx = [];
  const today = ymd_(now), nowHm = Utilities.formatDate(now, TZ, 'HH:mm');
  live.forEach(function (v) {
    const it = items[v.n];
    if (!it) return;
    // 보류해 둔 사이 시간이 지난 일정은 넣지 않음
    if (v.op === 'add' && v.date && !v.repeat && !v.warn && (v.date < today || (v.date === today && v.time && v.time <= nowHm))) {
      pre.push('⚠️ 이미 지난 일정이라 뺌: ' + v.title);
      return;
    }
    if (v.state === 'choice' && picked(v).id !== 'new') it.course = picked(v).label;
    if (v.state === 'conflict' && String(conf[v.n]) !== 'keep') pre.push(conflictApply_(v.conflict, String(conf[v.n]), now));
    keep.push(it);
    idx.push(v.n);
  });
  if (!keep.length) {
    const msg = pre.concat(['넣은 건 없어요']).join('\n');
    setInbox_(r, '취소', now, undefined, msg);
    return { ok: true, rid: r.rid, message: msg, results: [] };
  }
  const at = r.inputAt ? atOf_(r.inputAt, now) : null;
  let res;
  try {
    res = handleLog_(r.text, '웹', at || now, inLoc_(r.rid), { rid: r.rid, queued: !!at && now - at > 120000, items: keep, note: d.note, aiError: d.aiError }) || { ok: false, message: '처리 실패' };
  } catch (err) {
    setInbox_(r, '실패', now, undefined, '오류: ' + String(err.message || err).slice(0, 80));
    throw err;
  }
  if (d.eat && res.ok) pre.push(matjipWriteVisit_('예정', d.eat.id, d.eat.name, d.eat.date, now).message);
  if (pre.length) res.message = pre.filter(String).join('\n') + '\n' + res.message;
  res.results = (res.results || []).map(function (x, i) { return { n: idx[i], ok: !/^⚠️/.test(x.message), message: x.message }; });
  return finishRun_(r, res, now);
}

/** 처리 결과를 입력함에 적고 화면 응답으로 (6시간 다시 받기 가능) */
function finishRun_(r, res, now) {
  const lines = String(res.message || '').split('\n');
  const warn = lines.filter(function (l) { return /^⚠️/.test(l); })[0];
  setInbox_(r, res.ok ? (res.failed ? '확인필요' : '처리됨') : '실패', now, undefined, (res.failed && warn) || lines[0] || '');
  const cache = CacheService.getScriptCache();
  if (res.card) { try { res.html = cache.get('CARDI_' + res.card) || ''; } catch (err) { res.html = ''; } }
  const out = Object.assign({}, res, { done: true, rid: r.rid, draft: false });
  try { cache.put('SITE_' + r.rid, JSON.stringify(out), 21600); } catch (err) { /* 너무 크면 다시 받기만 안 됨 */ }
  cache.remove('INLOC_' + r.rid);
  return out;
}

/** 겹친 기존 일정: move(새 일정 끝나는 시각으로) / cancel. 반환 결과 한 줄 */
function conflictApply_(c, how, now) {
  const ev = calEventById_(c.eventId);
  if (!ev) return '⚠️ 겹친 일정 「' + c.title + '」을 캘린더에서 못 찾아서 그대로 둠';
  const sh = sheet_(EVENT_SHEET);
  const rows = readEventRows_().filter(function (x) { return x.id === c.eventId && x.status === '예정'; });
  const at = Utilities.formatDate(now, TZ, 'MM-dd HH:mm');
  try {
    if (how === 'cancel') {
      ev.deleteEvent();
      rows.forEach(function (x) { sh.getRange(x.row, 6, 1, 2).setValues([['취소', (x.note + ' 겹쳐서 취소 ' + at).trim()]]); });
      return '🗑 겹친 일정 취소: ' + c.time + ' ' + c.title;
    }
    if (how === 'move' && c.moveAt) {
      const len = ev.getEndTime().getTime() - ev.getStartTime().getTime();
      ev.setTime(new Date(c.moveAt), new Date(c.moveAt + len));
      const nd = ymd_(new Date(c.moveAt)), nt = Utilities.formatDate(new Date(c.moveAt), TZ, 'HH:mm');
      rows.forEach(function (x) {
        sh.getRange(x.row, 6, 1, 2).setValues([['변경됨', (x.note + ' → ' + prettyDate_(nd) + ' ' + nt + ' (겹쳐서 옮김)').trim()]]);
        addRow_(EVENT_SHEET, [x.id, nd, nt, x.title, '', '예정', '겹쳐서 옮김', '', Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm'), x.place, x.origin]);
      });
      return '↪️ 겹친 일정 옮김: ' + c.title + ' ' + c.time + ' → ' + nt;
    }
  } catch (err) {
    return '⚠️ 겹친 일정을 못 바꿈 (' + String(err.message || err).slice(0, 40) + ') — 그대로 둠';
  }
  return '';
}
function calEventById_(id) {
  const cals = readCals_();
  for (let i = 0; i < cals.length; i++) {
    try { const ev = cals[i].getEventById(id); if (ev) return ev; } catch (err) { /* 다음 캘린더 */ }
  }
  return null;
}

/** 상태만 바꾸는 요청 (보류·버림·다시 시도) */
function siteSetStatus_(body, now, from, to, msg) {
  const r = inboxByRid_(body.rid);
  if (!r) return { ok: false, message: '접수된 입력이 없어요' };
  if (from.indexOf(r.status) < 0) return { ok: false, rid: r.rid, message: '지금 상태(' + (r.status || '없음') + ')에선 못 해요' };
  setInbox_(r, to, now, undefined, to === '대기' ? '' : msg.replace(/^\S+ /, ''));
  if (to !== '보류') CacheService.getScriptCache().remove('SITE_' + r.rid);
  return { ok: true, rid: r.rid, status: to, message: msg };
}

/** 확정된 입력 하나를 통째로 되돌림 (바로잡기와 같은 undoRow_: 시트는 '정정', 캘린더 일정·Tasks는 지움) */
function siteUndo_(body, now) {
  const r = inboxByRid_(body.rid);
  if (!r) return { ok: false, message: '접수된 입력이 없어요' };
  if (r.status !== '처리됨' && r.status !== '확인필요') return { ok: false, rid: r.rid, message: '되돌릴 수 있는 입력이 아니에요 (' + (r.status || '상태 없음') + ')' };
  const log = sheet_(LOG_SHEET);
  const row = ridRow_(log, r.rid);
  if (!row) return { ok: false, rid: r.rid, message: '기록 탭에서 이 입력을 못 찾았어요' };
  const memo = String(log.getRange(row, 4).getValue() || '');
  const undone = undoRow_(row);
  log.getRange(row, 4).setValue('[되돌림 ' + Utilities.formatDate(now, TZ, 'MM-dd HH:mm') + '] ' + memo);
  const notes = [];
  if (/\[(식단|외식)\]/.test(memo)) notes.push('식단 시트에 들어간 건 직접 확인해줘');
  if (/진도 \d/.test(memo)) notes.push('진도 탭 현재 강은 직접 확인해줘');
  if (/\[장소설정\]/.test(memo)) notes.push('장소 등록은 장소 화면에서 지워줘');
  const d = draftOf_(r);
  if (d && d.view && d.view.some(function (v) { return v.state === 'conflict'; })) notes.push('겹쳐서 옮기거나 취소한 기존 일정은 그대로야');
  const msg = '↩️ 되돌림: ' + (undone.length ? undone.join(', ') : '시트·캘린더에 만든 게 없었어') + (notes.length ? '\n⚠️ ' + notes.join('\n⚠️ ') : '');
  setInbox_(r, '되돌림', now, undefined, msg);
  CacheService.getScriptCache().remove('SITE_' + r.rid);
  pageCacheClear_(now);
  return { ok: true, rid: r.rid, message: msg };
}
/** 기록 탭에서 요청ID가 있는 행 (최근 500줄) */
function ridRow_(sh, rid) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const n = Math.min(500, last - 1);
  const vals = sh.getRange(last - n + 1, 6, n, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === rid) return last - n + 1 + i;
  return 0;
}

// ── v0.25: 밤 정리 · 오늘 화면 추가 필드 ─────────────────────
/** 못 한 할 일을 다음 날로 (새벽 5시 전이면 그날로). 기한 칸만 바꾸고 Tasks 기한도 맞춤 */
function siteNight_(body, now) {
  const rows = (Array.isArray(body.carry) ? body.carry : []).map(Number).filter(function (n) { return n >= 2 && n === Math.floor(n); }).slice(0, 50);
  if (!rows.length) return { ok: true, moved: 0, message: '넘길 게 없어요' };
  const day = Number(Utilities.formatDate(now, TZ, 'H')) < 5 ? ymd_(now) : addDaysYmd_(ymd_(now), 1);
  const sh = sheet_(TODO_SHEET), last = sh.getLastRow();
  let n = 0;
  const bad = [];
  rows.forEach(function (row) {
    if (row > last) return;
    const v = sh.getRange(row, 1, 1, 7).getValues()[0];
    if (String(v[3]) !== '열림') return;
    sh.getRange(row, 3).setNumberFormat('@').setValue(day);
    n++;
    if (v[6]) { const e = taskDue_(String(v[6]), day); if (e) bad.push(e); }
  });
  pageCacheClear_(now);
  return { ok: true, moved: n, message: n + '건 ' + prettyDate_(day) + '로' + (bad.length ? ' (Tasks 기한은 못 바꿈: ' + bad[0] + ')' : '') };
}
function taskDue_(id, due) {
  const why = tasksReady_();
  if (why) return why;
  try { Tasks.Tasks.patch({ due: due + 'T00:00:00.000Z' }, tasksListId_(), id); return ''; } catch (err) { return String(err.message || err).slice(0, 60); }
}

/** 오늘 화면 = 페이지와 같은 값 + 일정 객체·밀린 강·체중 흐름 */
function siteToday_(now) {
  const m = todayModel_(now);
  const today = ymd_(now);
  try { m.events = { today: dayEventObjs_(today), tomorrow: dayEventObjs_(addDaysYmd_(today, 1)) }; } catch (err) { m.events = null; }
  try { if (m.study) m.study.lag = studyLag_(today, readProgressRows_()); } catch (err) { /* 생략 */ }
  try { m.weightTrend = weightTrend_(); } catch (err) { m.weightTrend = null; }
  return m;
}
function dayEventObjs_(day) {
  const s = atKst_(day, 0, 0), hhmm = function (ms) { return Utilities.formatDate(new Date(ms), TZ, 'HH:mm'); };
  const rows = readEventRows_().filter(function (x) { return x.status === '예정'; });
  return listEvents_(s, s + 86400000).filter(function (ev) { return (ev.day === day || !ev.allDay) && !/^(📖 )?복습 \d+개/.test(ev.title); }).map(function (ev) {
    const r = rows.filter(function (x) { return x.id === ev.id; }).pop();
    return { id: ev.id, date: ev.day, time: ev.hm, end: ev.allDay || !ev.end ? '' : hhmm(ev.end), allDay: ev.allDay, title: ev.title, place: r && r.place || '', bami: !!r };
  });
}
/** 강좌별 밀린 강 (계획 기간에 고르게 들었다고 칠 때 오늘까지 들었어야 할 강 - 현재 강). 과외 따라가는 강좌는 뺌 */
function studyLag_(today, prog) {
  const days = function (a, b) { return Math.round((parseYmdKst_(b).getTime() - parseYmdKst_(a).getTime()) / 86400000); };
  return PLAN.filter(function (p) { return p.total && p.start && p.end && !p.follow && today >= p.start; }).map(function (p) {
    const row = prog.filter(function (x) { return squash_(x.course) === squash_(p.course); })[0];
    const cur = row ? row.current : 0;
    const span = days(p.start, p.end) + 1, gone = Math.min(span, days(p.start, today) + 1);
    const expect = Math.min(p.total, Math.ceil(p.total * gone / span));
    return { subject: p.subject, course: p.course, current: cur, expect: expect, lag: Math.max(0, expect - cur) };
  }).filter(function (x) { return x.lag > 0; });
}
/** 최근 체중과 7일 전쯤 체중의 차이 */
function weightTrend_() {
  const w = readWeights_().filter(function (x) { return x.date; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  if (!w.length) return null;
  const last = w[w.length - 1], cut = addDaysYmd_(last.date, -7);
  const base = w.filter(function (x) { return x.date <= cut; }).pop();
  return { last: last.kg, date: last.date, diff7: base ? Math.round((last.kg - base.kg) * 10) / 10 : null, from: base ? base.date : '' };
}

// ── v0.25: 장소 (검색 → 고르기 → 부르는 이름). 집도 같은 방식 ─────────
const PLACE_ADDR_ID = '주소';   // 장소 탭 카카오ID 칸에 이 글자면 주소로 등록한 곳 (가게이름 칸 = 고른 주소 글자)
function kakaoGet_(path) {
  const key = kakaoKey_(1);
  if (!key) return null;
  const res = UrlFetchApp.fetch('https://dapi.kakao.com' + path, { headers: { Authorization: 'KakaoAK ' + key }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) { KAKAO_WHY = '카카오 HTTP ' + res.getResponseCode(); health_('카카오', false, 'HTTP ' + res.getResponseCode()); return null; }
  health_('카카오', true);
  return JSON.parse(res.getContentText()).documents || [];
}
/** 주소 글자 검색 → 주소 후보 (도로명 우선) */
function kakaoAddressSearch_(q) {
  const docs = kakaoGet_('/v2/local/search/address.json?size=5&query=' + encodeURIComponent(q));
  if (!docs) return null;
  const out = [];
  docs.forEach(function (d) {
    const a = String((d.road_address && d.road_address.address_name) || d.address_name || '').trim();
    if (a && out.indexOf(a) < 0) out.push(a);
  });
  return out;
}
function kakaoAddressPoint_(addr) {
  const docs = kakaoGet_('/v2/local/search/address.json?size=1&query=' + encodeURIComponent(addr));
  const d = docs && docs[0];
  if (!d) return null;
  const lat = Number(d.y), lng = Number(d.x);
  return isFinite(lat) && isFinite(lng) ? { lat: lat, lng: lng, name: addr, addr: addr } : null;
}

function sitePlaceSearch_(body) {
  const q = cleanTitle_(body.q).slice(0, 40);
  if (!q) return { ok: false, message: '검색어가 없어요' };
  KAKAO_WHY = '';
  const docs = kakaoLocal_(q, locOf_(body), 8);
  const looksAddr = /\d/.test(q) || /(로|길|동|읍|면|리)(\s|\d|$)/.test(q);
  const addrs = looksAddr ? kakaoAddressSearch_(q) : [];
  if (!docs && !addrs) return { ok: false, message: '카카오 검색 실패 (' + (KAKAO_WHY || '이유 모름') + ')' };
  const cache = CacheService.getScriptCache();
  const results = (docs || []).map(function (d) {
    const o = { id: 'k:' + d.id, name: String(d.place_name || '').slice(0, 40), addr: String(d.road_address_name || d.address_name || '').slice(0, 60), type: 'place', cat: String(d.category_group_name || '') };
    cache.put('PS_' + d.id, JSON.stringify({ name: o.name }), 3600); // 고를 때 이름 확인용 (좌표는 저장 안 함)
    return o;
  }).concat((addrs || []).map(function (a) { return { id: 'a:' + a, name: a, type: 'address' }; }));
  return { ok: true, results: results, message: results.length ? '' : '찾은 곳이 없어요' };
}
/** 현재 위치 → 주소 후보 (등록은 placeSave로 확인받고). 좌표는 저장 안 함 */
function sitePlaceHere_(body) {
  const loc = locOf_(body);
  if (!loc) return { ok: false, message: '위치가 안 왔어요' };
  KAKAO_WHY = '';
  const docs = kakaoGet_('/v2/local/geo/coord2address.json?x=' + loc.lng + '&y=' + loc.lat);
  if (!docs) return { ok: false, message: '카카오 주소 찾기 실패 (' + (KAKAO_WHY || '이유 모름') + ')' };
  const out = [];
  docs.forEach(function (d) {
    [d.road_address && d.road_address.address_name, d.address && d.address.address_name].forEach(function (a) {
      a = String(a || '').trim();
      if (a && out.indexOf(a) < 0) out.push(a);
    });
  });
  return { ok: true, results: out.map(function (a) { return { id: 'a:' + a, name: a, type: 'address' }; }), message: out.length ? '' : '이 위치의 주소를 못 찾았어요' };
}
function sitePlaceSave_(body, now) {
  const alias = cleanTitle_(body.alias).replace(/\s+/g, '').slice(0, 12);
  const id = String(body.id || '');
  if (!alias) return { ok: false, message: '부르는 이름이 없어요' };
  let kid, name, memo = '';
  if (/^k:\d{1,15}$/.test(id)) {
    const hit = CacheService.getScriptCache().get('PS_' + id.slice(2));
    if (!hit) return { ok: false, message: '검색한 지 오래됐어요. 다시 검색해서 골라 주세요' };
    kid = id.slice(2);
    name = JSON.parse(hit).name;
  } else if (/^a:/.test(id)) {
    name = cleanTitle_(id.slice(2)).slice(0, 80);
    if (!name) return { ok: false, message: '주소가 비었어요' };
    KAKAO_WHY = '';
    if (!kakaoAddressPoint_(name)) return { ok: false, message: '카카오에서 그 주소를 못 찾았어요' + (KAKAO_WHY ? ' (' + KAKAO_WHY + ')' : '') };
    kid = PLACE_ADDR_ID;
    memo = '주소';
  } else return { ok: false, message: '고른 곳이 이상해요. 다시 골라 주세요' };
  const sh = sheet_(PLACE_SHEET);
  readPlaces_().filter(function (p) { return p.alias === alias; }).forEach(function (p) { sh.getRange(p.row, 6).setValue('바뀜'); }); // 행은 안 지움
  addRow_(PLACE_SHEET, [alias, kid, name, memo, ymd_(now), '']);
  return { ok: true, message: '📍 ' + alias + ' = ' + name };
}
function sitePlaceRemove_(body) {
  const alias = cleanTitle_(body.alias).replace(/\s+/g, '').slice(0, 12);
  const hits = readPlaces_().filter(function (p) { return p.alias === alias; });
  if (!hits.length) return { ok: false, message: '등록된 장소가 아니에요' };
  const sh = sheet_(PLACE_SHEET);
  hits.forEach(function (p) { sh.getRange(p.row, 6).setValue('삭제'); });
  return { ok: true, message: '📍 ' + alias + ' 지움' };
}

// ── v0.25: 찾기 (AI 안 씀) ─────────────────────────────────
function siteFind_(body, now) {
  const q = cleanTitle_(body.q).slice(0, 40);
  const filter = ['eat', 'pharmacy', 'mine', 'all'].indexOf(body.filter) >= 0 ? body.filter : 'all';
  const loc = locOf_(body);
  const ds = String(body.date || '');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(ds) && validYmd_(+ds.slice(0, 4), +ds.slice(5, 7), +ds.slice(8)) ? ds : '';
  const out = [], notes = [];
  const wantPh = filter === 'pharmacy' || (filter === 'all' && /약국/.test(q));
  if (wantPh) {
    if (!loc) notes.push('약국은 위치를 켜야 찾을 수 있어요');
    else {
      const ph = pharmacyNear_(loc, now);
      if (ph.fail) notes.push('약국: ' + ph.fail);
      else ph.rows.forEach(function (x) { out.push({ id: 'ph:' + hash_(x.name), type: 'pharmacy', name: x.name, openNow: x.open, until: x.until || '', km: x.km || null, walkMin: x.walk || null, phone: x.tel || '', links: x.links }); });
    }
  }
  if (filter === 'eat' || (filter === 'all' && !wantPh && (q || loc))) {
    const words = q.replace(/(맛집|식당|밥집)/g, ' ').split(/\s+/).filter(String);
    let area = '', menu = '';
    if (words.length >= 2) { area = words[0]; menu = words.slice(1).join(' '); }
    else if (words.length === 1) { if (areaPoint_(words[0])) area = words[0]; else menu = words[0]; }
    const f = blankItem_('맛집찾기');
    f.area = area; f.menu = menu; f.date_text = date ? ymdPhrase_(date) : '';
    f.minRating = RECO_MIN_RATING;
    const r = findRestaurants_(f, { now: now, loc: loc, text: q });
    if (!r.list || !r.list.length) notes.push(String(r.message || '').replace(/^(⚠️|🍴)\s*/, ''));
    else {
      const visits = matjipVisits_();
      const k = menu ? menuKcalNum_(menu) : null;
      r.list.forEach(function (x) {
        const v = visits[x.id] || {};
        out.push({
          id: x.id ? 'm:' + x.id : '', type: 'eat', name: x.name + (x.branch && x.branch !== '단일' ? ' ' + x.branch : ''),
          area: [x.sigun, x.dong].filter(String).join(' '), tag: x.tag || '',
          rating: { main: x.rating || null, google: x.gRating || null }, mine: v.mine || null, visits: v.visits || 0, saved: !!v.saved,
          km: x.dist !== null && x.dist !== undefined ? Math.round(x.dist * 10) / 10 : null, carMin: x.car || null, walkMin: x.walk || null,
          parking: x.parking || '', lot: x.lot || '', menu: menu || '', kcal: k ? k.kcal : null, protein: k ? k.protein : null, kcalPer: k && !k.serving ? k.basis : '',
          links: mapLinks_(x),
        });
      });
    }
  }
  if (filter === 'mine' || (filter === 'all' && q)) {
    const s = squash_(q);
    readPlaces_().filter(function (p) { return !s || squash_(p.alias + p.name).indexOf(s) >= 0; }).forEach(function (p) {
      out.push({ id: 'pl:' + p.alias, type: 'mine', name: p.alias, sub: p.name, addrType: p.id === PLACE_ADDR_ID ? 'address' : 'place' });
    });
  }
  return { ok: true, results: out, message: notes.filter(String).join(' / ') };
}
function ymdPhrase_(ymd) { return Number(ymd.slice(5, 7)) + '월' + Number(ymd.slice(8, 10)) + '일'; }

/** 맛집DB [찜·방문] (맛집 사이트 형식: 날짜·식당ID·가게이름·상황·구분·재방문의사·메모·먹은메뉴·기록ID·종류·방문시각·내평점). 식당ID별 방문 수·나만의 평점(최근)·찜 */
function matjipVisits_() {
  const c = CacheService.getScriptCache();
  const hit = c.get('MJVISIT');
  if (hit) { try { return JSON.parse(hit); } catch (err) { /* 다시 읽음 */ } }
  const out = {};
  try {
    const sh = SpreadsheetApp.openById(MATJIP_ID).getSheetByName(MATJIP_VISIT_SHEET);
    if (sh && sh.getLastRow() >= 2) {
      const vals = sh.getRange(1, 1, sh.getLastRow(), Math.max(sh.getLastColumn(), 2)).getDisplayValues();
      const head = vals[0].map(function (h) { return String(h).trim(); });
      const iId = head.indexOf('식당ID'), iKind = head.indexOf('종류'), iRate = head.indexOf('내평점'), iDate = head.indexOf('날짜');
      vals.slice(1).forEach(function (r) {
        const id = String(r[iId] || '').trim();
        if (!id) return;
        const kind = iKind >= 0 && (r[iKind] === '예정' || r[iKind] === '찜') ? r[iKind] : '방문';
        const o = out[id] || (out[id] = { visits: 0, saved: false, mine: null, last: '' });
        const d = iDate >= 0 ? String(r[iDate] || '') : '';
        if (kind === '찜') o.saved = true;
        else if (kind === '예정') o.planned = d;
        else {
          o.visits++;
          const rate = iRate >= 0 ? Number(r[iRate]) : 0;
          if (rate > 0 && d >= o.last) o.mine = rate;
          if (d > o.last) o.last = d;
        }
      });
    }
  } catch (err) { return {}; }
  try { c.put('MJVISIT', JSON.stringify(out), 600); } catch (err) { /* 크면 캐시 안 함 */ }
  return out;
}

/** 맛집DB [찜·방문]에 한 줄 (종류 '찜'·'예정'). MATJIP_WRITE_VISITS 가 false면 안 씀 */
function matjipWriteVisit_(kind, id, name, date, now) {
  if (!MATJIP_WRITE_VISITS) return { ok: false, message: '(맛집DB 찜·방문 기록은 아직 꺼져 있음)' };
  try {
    const sh = SpreadsheetApp.openById(MATJIP_ID).getSheetByName(MATJIP_VISIT_SHEET);
    if (!sh) return { ok: false, message: '⚠️ 맛집DB에 찜·방문 탭이 없음' };
    const head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
    if (head[1] !== '식당ID' || head[8] !== '기록ID' || head[9] !== '종류') return { ok: false, message: '⚠️ 맛집DB 찜·방문 칸이 예상과 달라서 안 씀' };
    const vid = 'vb' + Utilities.getUuid().replace(/[^a-z0-9]/g, '').slice(0, 10);
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try { sh.appendRow(["'" + (date || ymd_(now)), id, name, '', '', '', '바미', '', vid, kind, '', '']); } finally { lock.releaseLock(); }
    CacheService.getScriptCache().remove('MJVISIT');
    return { ok: true, message: '🍴 맛집DB에 ' + kind + ': ' + name };
  } catch (err) {
    return { ok: false, message: '⚠️ 맛집DB에 못 씀 (' + String(err.message || err).slice(0, 40) + ')' };
  }
}

function matjipById_(id) {
  const m = String(id || '').match(/^m:(.{1,40})$/);
  return m ? loadMatjip_().filter(function (r) { return r.id === m[1]; })[0] || null : null;
}

/** 외식 후보 여러 곳 → 나중에 하나 고름 (후보는 기록 안 함, 6시간) */
function siteEatPick_(body) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter(function (x) { return /^m:.{1,40}$/.test(x); }).slice(0, 10);
  if (ids.length < 2) return { ok: false, message: '두 곳 이상 골라 주세요' };
  const names = {};
  loadMatjip_().forEach(function (r) { if (ids.indexOf('m:' + r.id) >= 0) names['m:' + r.id] = r.name + (r.branch && r.branch !== '단일' ? ' ' + r.branch : ''); });
  const got = ids.filter(function (x) { return names[x]; });
  if (got.length < 2) return { ok: false, message: '맛집DB에서 못 찾은 곳이 있어요' };
  const pickId = 'pk' + Utilities.getUuid().replace(/[^a-z0-9]/g, '').slice(0, 8);
  CacheService.getScriptCache().put('PICK_' + pickId, JSON.stringify(got), 21600);
  return { ok: true, pickId: pickId, items: got.map(function (x) { return { id: x, name: names[x] }; }) };
}

/** 외식 최종 선택 → 일정 초안 (확정은 confirm) */
function siteEatFinal_(body, now) {
  if (body.pickId) {
    const ids = JSON.parse(CacheService.getScriptCache().get('PICK_' + String(body.pickId).replace(/[^A-Za-z0-9]/g, '')) || 'null');
    if (!ids) return { ok: false, message: '고른 후보가 사라졌어요 (6시간 지남). 다시 골라 주세요' };
    if (ids.indexOf(String(body.id)) < 0) return { ok: false, message: '고른 후보 중에 없는 곳이에요' };
  }
  const r = matjipById_(body.id);
  if (!r) return { ok: false, message: '맛집DB에서 못 찾았어요' };
  const ds = String(body.date || ''), tm = String(body.time || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds) || !validYmd_(+ds.slice(0, 4), +ds.slice(5, 7), +ds.slice(8)) || ds < ymd_(now)) return { ok: false, message: '날짜가 이상해요' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(tm)) return { ok: false, message: '시간이 이상해요 (HH:mm)' };
  const meal = ['아침', '점심', '저녁', '간식', '야식', '브런치'].indexOf(body.meal) >= 0 ? body.meal : '';
  const name = r.name + (r.branch && r.branch !== '단일' ? ' ' + r.branch : '');
  const rid = ridOf_(body.rid) || 'eat' + now.getTime().toString(36) + Utilities.getUuid().replace(/[^a-z0-9]/g, '').slice(0, 4);
  const old = inboxByRid_(rid);
  if (old) return old.status === '초안' || old.status === '보류' ? draftOut_(old, draftOf_(old)) : siteResult_({ rid: rid }, old);
  const it = blankItem_('일정');
  it.title = cleanTitle_((meal ? meal + ' ' : '') + name);
  it.date_text = ymdPhrase_(ds);
  it.time_text = tm;
  // 장소 칸은 비움: 가게 이름을 장소로 넣으면 카카오 후보를 다시 물어봄 (외식 출발 계산은 아직 없음)
  const text = prettyDate_(ds) + ' ' + tm + ' ' + it.title + ' (찾기에서 고름)';
  const ctx = { now: now, loc: null, text: text, lastDate: '', lastTime: '', lastFindDate: '', itemCount: 1 };
  const d = { items: packItems_([it]), view: draftView_([it], ctx), note: '', aiError: '', eat: { id: r.id, name: name, date: ds } };
  const sh = inboxSheet_();
  sh.appendRow([stamp_(now), rid, text, '웹', '초안', stamp_(now), '', JSON.stringify(d), draftSummary_(d.view)]);
  return draftOut_({ rid: rid, status: '초안' }, d);
}

/** 찜 (맛집DB 쓰기가 켜져 있을 때만) */
function siteBookmark_(body, now) {
  if (!MATJIP_WRITE_VISITS) return { ok: false, message: '아직 준비 중 (맛집DB 쓰기가 꺼져 있어요)' };
  const r = matjipById_(body.id);
  if (!r) return { ok: false, message: '맛집DB에서 못 찾았어요' };
  if (body.on === false) return { ok: false, message: '찜 빼기는 맛집 사이트에서 해 주세요' };
  if ((matjipVisits_()[r.id] || {}).saved) return { ok: true, saved: true, message: '이미 찜했어요' };
  const w = matjipWriteVisit_('찜', r.id, r.name, '', now);
  return { ok: w.ok, saved: w.ok, message: w.message };
}

// ── v0.25: 상태 (키는 새로 호출하지 않고 최근 기록으로) ──────────
/** 바깥 호출 결과 기록: 상태가 바뀌었거나 30분 지났을 때만 스크립트 속성에 씀 */
function health_(name, ok, err) {
  try {
    const props = PropertiesService.getScriptProperties();
    const h = JSON.parse(props.getProperty('HEALTH') || '{}');
    const x = h[name] || {};
    const t = Date.now();
    if (x.ok === ok && t - (x.at || 0) < 1800000) return;
    h[name] = { ok: ok, at: t, lastErr: ok ? x.lastErr || '' : String(err || '').slice(0, 80), lastErrAt: ok ? x.lastErrAt || 0 : t };
    props.setProperty('HEALTH', JSON.stringify(h));
  } catch (e) { /* 상태 기록 실패는 무시 */ }
}
function siteStatus_(now) {
  const rows = inboxRows_();
  const done = rows.filter(function (r) { return /^(처리됨|확인필요|초안)$/.test(r.status) && r.doneAt; }).map(function (r) { return r.doneAt; }).sort();
  const failures = rows.filter(function (r) { return r.status === '실패'; }).slice(-10).reverse()
    .map(function (r) { return { rid: r.rid, text: r.text, at: r.at, why: r.result || '' }; });
  let h = {};
  try { h = JSON.parse(prop_('HEALTH') || '{}'); } catch (err) { h = {}; }
  const key = function (name, prop) {
    const x = h[name] || {};
    if (prop && !prop_(prop)) return { name: name, ok: false, lastError: prop + ' 없음', at: '' };
    return { name: name, ok: x.ok !== false, lastError: x.lastErr || '', at: x.lastErrAt ? stamp_(new Date(x.lastErrAt)) : '', checked: x.at ? stamp_(new Date(x.at)) : '' };
  };
  return {
    ok: true, lastProcessed: done.pop() || '', failures: failures,
    waiting: rows.filter(function (r) { return r.status === '대기'; }).length,
    drafts: rows.filter(function (r) { return r.status === '초안' || r.status === '보류'; }).length,
    aiToday: Number(prop_('AI_CALLS_' + ymd_(now)) || 0), aiLimit: DAILY_AI_LIMIT,
    keys: [{ name: 'Apps Script', ok: true, lastError: '' }, key('AI', 'ANTHROPIC_API_KEY'), key('카카오', 'KAKAO_KEY'), key('공공데이터', 'DATA_KEY')],
  };
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad json' });
  }
  if (body.key !== undefined) return json_(siteApi_(body)); // GitHub 사이트 (기기 열쇠)
  if (!prop_('TOKEN') || body.token !== prop_('TOKEN')) return json_({ ok: false, error: 'unauthorized', ver: VERSION });
  if (body.action === 'check') {
    try { syncTasks_(); } catch (err) { /* Tasks 못 읽어도 점검은 함 */ }
    return json_({ ok: true, ver: VERSION, message: buildCheck_(new Date(), { writeCalendar: true }) });
  }
  if (body.action === 'log') {
    const got = new Date();
    const at = atOf_(body.at, got);
    const r = handleLog_(body.text, body.src, at || got, locOf_(body), { rid: ridOf_(body.rid), queued: !!at && got - at > 120000 });
    if (r && r.card) r.url = cardUrl_(r.card); // 단축어는 url 이 있으면 카드 화면을 띄움 (주소엔 토큰 대신 카드 서명)
    if (r) r.ver = VERSION;
    return json_(r);
  }
  return json_({ ok: false, error: 'unknown action' });
}

/** 오프라인 대기열의 입력 시각. 'yyyy-MM-dd HH:mm(:ss)' 또는 ISO. 미래(5분 넘게)·너무 오래된 값은 null → 받은 시각을 씀 */
function atOf_(v, got) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  if (!s) return null;
  let d = null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    if (!validYmd_(+m[1], +m[2], +m[3]) || +m[4] > 23 || +m[5] > 59) return null;
    d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +(m[6] || 0))); // 한국 시각
  } else if (/^\d{4}-\d{2}-\d{2}T.+(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    d = new Date(s);
  }
  if (!d || isNaN(d.getTime())) return null;
  if (d - got > 300000 || got - d > QUEUE_MAX_AGE_DAYS * 86400000) return null;
  return d;
}
/** 요청ID: 영문·숫자·-_ 8~64자만 */
function ridOf_(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '';
}

/** 단축어가 보낸 위치 (없거나 이상하면 null). 위치는 찾기에만 쓰고 저장·AI 전송 안 함 */
function locOf_(body) {
  const lat = Number(String(body.lat === undefined ? '' : body.lat).replace(',', '.'));
  const lng = Number(String(body.lng === undefined ? '' : body.lng).replace(',', '.'));
  if (!body.lat || !body.lng || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: lat, lng: lng };
}


// ── 기록 처리 ───────────────────────────────────────────
function handleLog_(text, src, now, loc, opt) {
  opt = opt || {};
  text = String(text || '').trim();
  if (!text) return { ok: false, message: '빈 입력' };

  // 1. 재전송 중복 방지. 요청ID가 있으면 그것으로(오프라인 대기열), 없으면 같은 말이 2분 안에 또 온 경우
  const cache = CacheService.getScriptCache();
  const ckey = opt.rid ? 'RID_' + opt.rid : 'REQ_' + hash_(text);
  const prev = cache.get(ckey);
  if (prev) {
    const o = JSON.parse(prev);
    o.message = o.message + '\n(' + (opt.rid ? '이미 처리한 입력이라' : '같은 말이 방금 와서') + ' 다시 처리하지 않음)';
    o.dup = true;
    return o;
  }

  // 2. 원문 먼저 (요청ID가 이미 기록 탭에 있으면 처리하지 않음: 캐시가 지워진 뒤 다시 온 경우)
  const sh = sheet_(LOG_SHEET);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let row;
  try {
    if (opt.rid && ridSeen_(sh, opt.rid)) return { ok: true, dup: true, type: '기록', failed: 0, message: '이미 처리한 입력이라 다시 처리하지 않음' };
    sh.appendRow([now, text, '', '', String(src || 'siri').trim() + (opt.queued ? '·대기' : ''), opt.rid || '', VERSION]);
    row = sh.getLastRow();
  } finally {
    lock.releaseLock();
  }

  // 3. 항목으로 나누기 (사이트 확정은 초안 때 나눈 항목을 그대로 씀 → AI 다시 안 부름)
  const parsed = opt.items ? { items: opt.items, note: opt.note || '', aiError: opt.aiError || '' } : parseInput_(text, now);
  if (parsed.fail !== undefined) {
    sh.getRange(row, 4).setValue('[기록] 분류 실패: ' + parsed.fail);
    return { ok: true, type: '기록', failed: 1, message: '기록함. 분류 실패: ' + parsed.fail };
  }
  const items = parsed.items, note = parsed.note, aiError = parsed.aiError;

  // 4. 항목별 처리 (앞 항목의 날짜·시간을 뒤 항목이 이어받음)
  const ctx = { now: now, row: row, text: text, loc: loc, lastDate: '', lastTime: '', lastFindDate: '', itemCount: items.length };
  if (items.some(function (it) { return /^(할일|완료|일정조회)$/.test(it.kind); })) { try { syncTasks_(); } catch (err) { /* Tasks 못 읽으면 시트 기준 */ } }
  const results = items.map(function (it) {
    try {
      return handleItem_(it, ctx);
    } catch (err) {
      return { kind: it.kind, memo: '처리 오류: ' + err.message, message: '⚠️ ' + it.kind + ' 처리 오류: ' + err.message };
    }
  });

  const memo = results.map(function (r) { return ('[' + r.kind + '] ' + (r.memo || '')).trim(); }).join(' / ');
  sh.getRange(row, 4).setValue(memo + (note ? ' / AI 실패(' + aiError + '), 규칙으로 처리' : ''));

  let lines = results.map(function (r) { return r.message; }).filter(function (m) { return m; });
  lines = mergePurchaseLines_(lines);
  const failed = lines.filter(function (l) { return /^⚠️/.test(l); }).length;
  const out = {
    ok: true, type: results[0] ? results[0].kind : '기록', failed: failed,
    message: cleanMsg_((lines.length ? lines.join('\n') : '기록함') + note),
  };
  out.results = results.map(function (r) { return { kind: r.kind, message: cleanMsg_(r.message || '') }; });
  const cardId = saveReplyCard_(results, out.message, now);
  if (cardId) out.card = cardId;
  cache.put(ckey, JSON.stringify(out), opt.rid ? 21600 : DEDUP_SECONDS);
  pageCacheClear_(now);
  return out;
}

/**
 * 입력 → 항목. 규칙으로 확실한 입력은 코드만으로 (AI 안 부름), 나머지는 AI가 나눔, AI가 실패하면 규칙으로 한 번 더.
 * 반환 {items, note, aiError} 또는 {fail: 이유} (아무것도 안 씀, 사용량 탭만)
 */
function parseInput_(text, now) {
  let items = fastAll_(text, now), aiError = '';
  if (items) logRuleUse_();
  if (!items) {
    try {
      items = extractWithClaude_(text, now);
    } catch (err) {
      aiError = String(err.message || err).slice(0, 80);
    }
  }
  let note = '';
  if (!items) {
    const fb = ruleExtract_(text, now);
    if (!fb) return { fail: aiError || '분류 실패' };
    items = [fb];
    note = ' (AI 실패: ' + aiError + ', 규칙으로 처리)';
  }
  if (!items.length) items = [blankItem_('기록')]; // "ㅇㅇ" 같은 말: 그냥 기록
  items = mergeStudyItems_(items); // AI가 같은 공부를 쪼개도 하나로
  items = mergeWorkoutParts_(items); // "헬스장 1시간 푸쉬운동" → 운동 일정 하나 (푸쉬는 따로 할 일 아님)
  return { items: items, note: note, aiError: aiError };
}

/** 같은 입력의 운동 일정·운동 항목이 있으면, 시간 없는 운동 부위 할 일("푸쉬운동")은 그 항목에 붙임 */
const WORKOUT_WORD_RE = /(운동|헬스|헬창|웨이트|PT|피티)/i;
const WORKOUT_PART_RE = /^(푸쉬|푸시|풀|레그|하체|상체|가슴|등|어깨|팔|이두|삼두|복근|코어|유산소|러닝|런닝|걷기|스쿼트|벤치|데드|스트레칭|분할|전신)\s*(운동|데이|루틴)?$/;
function mergeWorkoutParts_(items) {
  const anchor = items.filter(function (it) {
    return it.kind === '운동' || ((it.kind === '일정' || it.kind === '할일') && it.time_text && WORKOUT_WORD_RE.test(it.title || ''));
  })[0];
  if (!anchor) return items;
  return items.filter(function (it) {
    if (it === anchor || it.kind !== '할일' || it.time_text) return true;
    const t = cleanTitle_(it.title || '');
    if (!WORKOUT_PART_RE.test(t.replace(/\s+/g, ''))) return true;
    if (anchor.kind === '운동' && anchor.tense !== '예정') anchor.detail = [anchor.detail, t].filter(String).join(', ');
    else anchor.title = cleanTitle_(anchor.title || '운동') + ' (' + t + ')';
    return false;
  });
}

/** 규칙으로 처리: 한 줄이면 그대로, 여러 줄이면 모든 줄이 규칙에 맞을 때만(하나라도 안 맞으면 AI가 전체를 봄) */
function fastOne_(t, now) {
  return fastPlaceSet_(t) || fastShort_(t) || fastBody_(t) || fastDiet_(t) || fastAsk_(t) || fastFind_(t) || fastPlace_(t) || fastRecommend_(t, now);
}
function fastAll_(text, now) {
  const lines = String(text).split(/\n+/).map(function (l) { return l.trim(); }).filter(String);
  if (lines.length <= 1) return fastOne_(String(text).trim(), now);
  let out = [];
  for (let i = 0; i < lines.length; i++) {
    const r = fastOne_(lines[i], now);
    if (!r) return null;
    out = out.concat(r);
  }
  return out;
}

const PLAN_KINDS = ['식단', '외식', '운동', '수면', '공부'];
const DEADLINE_RE = /(까지|마감|기한|데드라인|전까지|제출)/;
function isDeadline_(it, ctx) {
  const own = [it.title, it.time_text, it.date_text, it.detail].join(' ');
  if (DEADLINE_RE.test(own)) return true;
  return ctx.itemCount === 1 && DEADLINE_RE.test(ctx.text || '');
}

function handleItem_(it, ctx) {
  // 시제: 앞으로 할 식사·운동·잠·공부는 기록이 아니라 일정, 지난 약속은 일정이 아니라 기록
  if (it.tense === '예정' && PLAN_KINDS.indexOf(it.kind) >= 0) return planToEvent_(it, ctx);
  if (it.kind === '일정' && it.tense === '완료') {
    return { kind: '기록', memo: '지난 일: ' + cleanTitle_(it.title), message: '📝 지난 일이라 기록만: ' + cleanTitle_(it.title || ctx.text) };
  }
  // 취소·수정도 같은 문장 안에서 날짜를 이어받음: "내일 1시랑 5시 일정 삭제" → 5시도 내일
  if (it.kind === '취소' || it.kind === '수정') {
    if (it.date_text) ctx.lastFindDate = it.date_text;
    else if (ctx.lastFindDate && it.time_text) it.date_text = ctx.lastFindDate;
  }
  switch (it.kind) {
    case '일정': return addEvent_(it, ctx);
    case '수정': return changeEvent_(it, ctx);
    case '취소': return cancelEvent_(it, ctx);
    // 시간 있는 할 일: '까지·마감' 같은 말이 있을 때만 마감, 아니면 그 시각에 하는 일정 ("오늘 2시 학원 전화하기")
    case '할일': return it.time_text ? addEvent_(it, ctx, { deadline: isDeadline_(it, ctx) }) : addTodo_(it, ctx);
    case '완료': return doneTodo_(it, ctx);
    case '구매': return addPurchase_(it, ctx);
    case '조사': return addResearch_(it, ctx);
    case '식단': return logDiet_(it, ctx);
    case '외식': return logEatOut_(it, ctx);
    case '운동': return logWorkout_(it, ctx);
    case '수면': return logSleep_(it, ctx);
    case '체중': return logBody_(it, ctx);
    case '공부': return logStudy_(it, ctx);
    case '질문': return answerQuestion_(it, ctx);
    case '일정조회': return queryEvents_(it, ctx);
    case '맛집찾기': return findRestaurants_(it, ctx);
    case '추천요청': return recommend_(it, ctx);
    case '장소찾기': return findPlace_(it, ctx);
    case '장소설정': return setPlace_(it, ctx);
    case '정정': return correctLast_(it, ctx);
    case '아이디어': return { kind: '아이디어', memo: cleanTitle_(it.title || it.detail || ''), message: '💡 아이디어로 저장: ' + cleanTitle_(it.title || it.detail || ctx.text).slice(0, 40) };
    default: return { kind: '기록', memo: '', message: '' };
  }
}


// ── AI: 이해 담당 ───────────────────────────────────────
const ITEM_FIELDS = ['title', 'tense', 'date_text', 'time_text', 'end_time_text', 'repeat',
  'meal', 'food', 'place', 'area', 'menu', 'domain',
  'subject', 'course', 'lecture', 'unit', 'study_type', 'result', 'detail', 'duration_text',
  'bed_text', 'wake_text', 'new_date_text', 'new_time_text'];

function blankItem_(kind) {
  const it = { kind: kind };
  ITEM_FIELDS.forEach(function (f) { it[f] = ''; });
  return it;
}

const EXTRACT_SCHEMA = (function () {
  const props = { kind: { type: 'string', enum: KINDS } };
  ITEM_FIELDS.forEach(function (f) { props[f] = { type: ['string', 'null'] }; });
  return {
    type: 'object',
    properties: { items: { type: 'array', items: { type: 'object', properties: props, required: ['kind'].concat(ITEM_FIELDS), additionalProperties: false } } },
    required: ['items'],
    additionalProperties: false,
  };
})();

function buildSystemPrompt_(now) {
  return [
    '너는 개인 비서 바미의 이해 담당이야. 한국어 입력을 의미 단위 항목으로 나누고 항목마다 조각만 뽑아.',
    '지금: ' + Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm') + ' (' + dowOf_(now) + ')',
    '',
    '규칙',
    '- 한 항목 = 한 가지 일. "7시 치과 들렀다 8시 헬스" → 일정 2개. "점심 콩국수 먹었고 내일 7시 치과" → 외식 + 일정.',
    '- 날짜·시간은 계산하지 말고 말한 표현 그대로. 예 "다음주 화요일", "내일", "21일", "오후 7시", "8시", "5-6시쯤".',
    '- 앞 항목과 같은 날이라 날짜를 다시 안 말했으면 date_text는 null (코드가 이어받음).',
    '- tense: 이미 한 일이면 "완료", 앞으로 할 일이면 "예정". "먹을 거야", "잘 거야", "갈 거야"는 예정.',
    '- 말에 없는 숫자·강의번호·범위를 만들지 마. 모르면 null.',
    '- 짧은 맞장구·감탄("ㅇㅇ", "ㅋㅋ")은 기록 1개.',
    '',
    'kind',
    '- 일정: 약속·일정·반복 일과·알람해 달라는 것. title=무엇(장소 빼고 짧게), place=장소·가게 이름(말했으면, 예 "단지내 도서관", "파리바게트"), date_text, time_text, end_time_text, repeat(매일/평일/주말/요일글자)',
    '- 할일: 해야 할 행동이 분명한 것 ("~해야 함", "~하기", "~사기"). 시각을 말했으면 time_text에 "까지"·"마감" 같은 말도 그대로. title, date_text',
    '- 완료: 할 일을 끝냄. title',
    '- 수정: 기존 일정 옮김. title=기존 일정 이름(가리키는 말뿐이면 "그거"), date_text·time_text=기존 날짜·시간(말했으면), new_date_text·new_time_text=바뀐 값 또는 "한 시간 늦게" 같은 표현',
    '- 취소: 기존 일정 취소. title(이름 없이 시간으로만 말하면 null), date_text, time_text. 여러 개면 항목 여러 개',
    '- 식단: 집밥 등 먹은 음식. meal, food=음식과 양 그대로, date_text',
    '- 외식: 식당에서 먹음(또는 먹을 계획). place=가게 이름, area=지역("양평에서 국밥"이면 area=양평, menu=국밥), menu, food, meal, date_text, time_text',
    '- 운동: title=종류, place=장소(헬스장 등), detail=세트·무게·거리·부위(푸쉬·하체 등) 그대로, duration_text. 부위·루틴은 같은 운동 항목에 넣고 따로 할일로 나누지 마',
    '- 걸리는 시간("1시간", "40분")을 말하면 일정·운동 모두 duration_text에 (끝 시각은 코드가 계산)',
    '- 수면: bed_text, wake_text, detail=컨디션',
    '- 체중: 몸무게·인바디 숫자 기록. detail=말한 숫자 그대로 (체지방량·제지방량 있으면 같이), date_text',
    '- 공부: subject=과목, course=강좌·교재 이름, lecture=강 번호 표현("7강"), unit=단원·범위, study_type=강의/자습/문제/과외/복습/복기, result=판정(○/△/×/? 또는 세모·틀림 같은 말), detail',
    '  한 입력에 여러 과목이면 과목마다 항목 하나.',
    '- 구매: 살 물건. 물건마다 항목 하나. title=물건 이름, detail=메모',
    '- 조사: 찾아보거나 알아봐 달라는 것(공연 장소, 가격, 정보 등). title=조사할 내용. 추천해 달라는 말은 조사가 아니라 추천요청',
    '- 질문: 기록을 묻는 질문("이번 주 운동 몇 번", "그 아이디어 뭐였지", "진도 어디야"). title=핵심 키워드(공백으로), date_text=기간, detail=질문 원문',
    '- 일정조회: 일정을 묻는 질문. date_text=날짜나 기간',
    '- 맛집찾기: 식당·카페 찾기. area=지역·역("근처"면 null), menu',
    '- 장소찾기: 식당·카페가 아닌 곳 찾기 (병원, 약국, 이비인후과, 주유소 등). title=찾는 것("이비인후과"), area=지역("근처"면 null)',
    '- 추천요청: 무엇을 먹을지·볼지·살지·공부할지 추천해 달라는 말 ("뭐 먹을까", "메뉴 추천좀", "볼 영화 추천"). domain=음식/콘텐츠/쇼핑/공부/기타, menu, area, date_text, title=추천받을 대상',
    '- 아이디어: 생각·구상·바람 ("~하면 좋겠다", "~해볼까", "~해야겠다 싶음", 프로젝트 구상). title=요약',
    '- 기록: 나머지 (감정, 사실, 혼잣말)',
    '- 정정: 방금 입력이 잘못 분류됐다는 말 ("방금 거 아이디어야", "그거 할 일 아니야 기록이야"). title=바른 종류 이름(아이디어/기록/할일/일정/구매/조사/식단/운동/공부)',
    '- 할일·일정은 알림이 울린다. 할 일인지 아이디어인지 애매하면 아이디어나 기록으로 해.',
    '',
    '출력: {"items":[...]} JSON 하나만. 없는 칸은 null.',
  ].join('\n');
}

/** 실패하면 예외. 결과: 항목 배열 (빈 배열 가능) */
function extractWithClaude_(text, now, forceKind) {
  const base = {
    model: MODEL,
    max_tokens: 4000,
    system: buildSystemPrompt_(now) + (forceKind ? '\n\n사용자가 이 입력을 "' + forceKind + '"(으)로 바로잡았어. 모든 항목의 kind를 "' + forceKind + '"로 해.' : ''),
    messages: [{ role: 'user', content: text }],
  };
  let res = callClaude_(Object.assign({}, base, { output_config: { format: { type: 'json_schema', schema: EXTRACT_SCHEMA } } }), '추출');
  if (res.code === 400) res = callClaude_(base, '추출');
  if (res.code !== 200) throw new Error(apiErrorText_(res.code, res.body));
  const out = JSON.parse(res.body);
  const txt = (out.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('');
  if (out.stop_reason === 'max_tokens') throw new Error('AI 답이 길어서 잘림');
  const items = parseAiJson_(txt);
  if (!items) throw new Error('AI 답을 못 읽음: ' + txt.replace(/\s+/g, ' ').slice(0, 40));
  if (forceKind) items.forEach(function (it) { it.kind = forceKind; }); // 바로잡은 종류는 코드가 확정
  return items;
}

/** 코드가 못 읽은 날짜 표현 → AI가 YYYY-MM-DD로. 결과는 코드가 검증 (실존 날짜, 오늘~400일). 실패하면 '' */
function resolveDateAi_(phrase, now) {
  let txt = '';
  try {
    txt = callClaudeText_(
      '오늘은 ' + Utilities.formatDate(now, TZ, 'yyyy-MM-dd') + ' (' + dowOf_(now) + ')야. 한 주는 월요일에 시작해. ' +
      '주어진 한국어 날짜 표현이 가리키는 날짜를 YYYY-MM-DD 하나로만 답해. 정할 수 없으면 NONE.',
      phrase, 20, '날짜보강');
  } catch (err) {
    return '';
  }
  const m = String(txt).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const v = validYmd_(+m[1], +m[2], +m[3]);
  if (!v) return '';
  const today = ymd_(now);
  if (v.date < today || v.date > addDaysYmd_(today, 400)) return '';
  return v.date;
}

/** 텍스트 답이 필요한 호출 (질문 답변, 날짜 보강). 실패하면 예외 */
function callClaudeText_(system, user, maxTokens, purpose) {
  const res = callClaude_({ model: MODEL, max_tokens: maxTokens, system: system, messages: [{ role: 'user', content: user }] }, purpose);
  if (res.code !== 200) throw new Error(apiErrorText_(res.code, res.body));
  const out = JSON.parse(res.body);
  return (out.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('');
}

/** 모든 AI 호출이 여기를 지남: 하루 상한 확인 + 사용량 기록 */
function callClaude_(payload, purpose) {
  const key = prop_('ANTHROPIC_API_KEY');
  if (!key) throw new Error('API 키 없음');
  const props = PropertiesService.getScriptProperties();
  const ck = 'AI_CALLS_' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const n = Number(props.getProperty(ck) || 0);
  if (n >= DAILY_AI_LIMIT) throw new Error('하루 AI 호출 한도(' + DAILY_AI_LIMIT + ') 초과');
  props.setProperty(ck, String(n + 1));

  const r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const res = { code: r.getResponseCode(), body: r.getContentText() };
  health_('AI', res.code === 200, res.code === 200 ? '' : apiErrorText_(res.code, res.body));
  if (res.code === 200) {
    try {
      const u = JSON.parse(res.body).usage || {};
      const tin = Number(u.input_tokens || 0) + Number(u.cache_read_input_tokens || 0) + Number(u.cache_creation_input_tokens || 0);
      const tout = Number(u.output_tokens || 0);
      addRow_(USAGE_SHEET, [Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), purpose || '', tin, tout,
        Math.round((tin * PRICE_IN + tout * PRICE_OUT) / 1e6 * 1e6) / 1e6]);
    } catch (err) {
      // 사용량 기록 실패는 무시
    }
  }
  return res;
}

function apiErrorText_(code, body) {
  const b = String(body || '').toLowerCase();
  if (code === 401) return 'API 키 오류 또는 만료';
  if (code === 403) return 'API 권한 없음 (키의 워크스페이스 확인)';
  if (code === 429) return '사용량 제한 (잠시 뒤 다시)';
  if (code === 400 && /credit|billing|balance/.test(b)) return '크레딧 부족 또는 결제 문제';
  if (code === 400 && /workspace/.test(b)) return '키의 워크스페이스 설정 문제';
  if (code === 404 && /model/.test(b)) return '모델 이름 오류';
  if (code === 529 || code >= 500) return 'Claude 서버 오류 (잠시 뒤 다시)';
  return 'API 오류 ' + code;
}

/** AI 답 → 항목 배열. {"items":[...]} / [...] / 항목 하나 모두 받음. 빈 배열 가능, 못 읽으면 null */
function parseAiJson_(s) {
  s = String(s || '');
  const a = s.search(/[\[{]/);
  const b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (a < 0 || b <= a) return null;
  let o;
  try { o = JSON.parse(s.slice(a, b + 1)); } catch (err) { return null; }
  const arr = Array.isArray(o) ? o : (o && Array.isArray(o.items) ? o.items : (o && o.kind ? [o] : null));
  if (!arr) return null;
  const str = function (v) { return v === null || v === undefined ? '' : String(v).trim(); };
  const items = arr.filter(function (x) { return x && KINDS.indexOf(x.kind) >= 0; }).map(function (x) {
    const it = blankItem_(x.kind);
    ITEM_FIELDS.forEach(function (f) { it[f] = str(x[f]); if (it[f] === 'null') it[f] = ''; });
    it.repeat = normRepeat_(it.repeat);
    return it;
  });
  if (arr.length && !items.length) return null; // 다 이상한 종류면 못 읽은 것
  return items;
}


// ── 공통 도우미 ─────────────────────────────────────────
/** 특수문자 정리 (한글·영문·숫자·기본 문장부호만) */
function cleanTitle_(v) {
  return String(v || '')
    .replace(/[^가-힣ㄱ-ㆎa-zA-Z0-9\s.,:()\-?!%/~ⅠⅡ○△×·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
/** 결과 문장: 이모지와 줄바꿈은 살리고 제어문자만 뺌 */
function cleanMsg_(v) {
  return String(v || '').replace(/[\u0000-\u0009\u000B-\u001F]/g, ' ').trim();
}
function squash_(v) { return cleanTitle_(v).replace(/\s+/g, '').toLowerCase(); }

function hash_(s) {
  let h = 0;
  s = String(s);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + '_' + s.length;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


// ── 편집기에서 바로 돌려보는 테스트 ─────────────────────
/** 실제로 Claude 를 불러서 나눈 결과만 로그로 본다 (시트·캘린더에 안 씀) */
function testExtract() {
  const now = new Date();
  [
    '내일 오후 7시 치과 갔다가 8시에 저녁먹고 10시에 운동갔다가 1시에 취침할꺼야',
    '저녁은 닭가슴살 200 밥 300 먹을꺼야',
    '수학 대수 FOUNDATION 7강 끝, 등차수열 대표문제 세모 2개',
    '내일 오후 1시랑 5시 일정 삭제해줘',
    '그거 한 시간 늦춰',
    '브레짜 젖병세척기 물티슈 워머',
    '악뮤 공연 어디서 하는지 알아봐',
    '이번 주 운동 몇 번 했어?',
    'ㅇㅇ',
  ].forEach(function (t) {
    try {
      Logger.log(t + '\n → ' + JSON.stringify(extractWithClaude_(t, now).map(function (it) {
        const o = { kind: it.kind };
        ITEM_FIELDS.forEach(function (f) { if (it[f]) o[f] = it[f]; });
        return o;
      })));
    } catch (err) {
      Logger.log(t + '\n → 오류: ' + err.message);
    }
  });
}

function testCheck() {
  Logger.log(buildCheck_(new Date()));
}

function testDiet() {
  const db = loadDietDb_();
  Logger.log('음식 ' + db.foods.length + ' / 단위 ' + db.servings.length + ' / 별칭 ' + db.aliases.length);
  Logger.log(JSON.stringify(processInput('점심 밥 한공기 닭가슴살 150 계란 2개', db, {}), null, 2));
}

function testMatjip() {
  const rows = loadMatjip_();
  Logger.log('맛집DB 식당 ' + rows.length + '곳, 좌표 있는 곳 ' + rows.filter(function (r) { return r.lat; }).length);
}

/** 오늘 AI 사용량 합계 */
function testUsage() {
  const sh = sheet_(USAGE_SHEET);
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (sh.getLastRow() < 2) return Logger.log('기록 없음');
  let n = 0, cost = 0;
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function (v) {
    if (String(v[0]).slice(0, 10) === today) { n++; cost += Number(v[4]) || 0; }
  });
  Logger.log('오늘 AI 호출 ' + n + '번, 추정 $' + cost.toFixed(4));
}


// ── 예전 '알림' 탭 → 캘린더 옮기기 (한 번만, 확인하고 실행) ──
function migrateAlarmsPreview() {
  Logger.log(oldAlarmsToMove_(new Date()).map(function (a) { return (a.date || a.repeat) + ' ' + a.time + ' ' + a.title; }).join('\n') || '옮길 것 없음');
}

function migrateAlarms() {
  const now = new Date();
  const ctx = { now: now, row: '알림탭', text: '', loc: null, lastDate: '', lastTime: '' };
  oldAlarmsToMove_(now).forEach(function (a) {
    const it = blankItem_('일정');
    it.title = a.title; it.date_text = a.date; it.time_text = a.time; it.repeat = a.repeat;
    ctx.lastDate = ''; ctx.lastTime = '';
    Logger.log(addEvent_(it, ctx).message);
  });
}

function oldAlarmsToMove_(now) {
  const sh = SpreadsheetApp.getActive().getSheetByName('알림');
  if (!sh || sh.getLastRow() < 2) return [];
  const today = ymd_(now), seen = {};
  return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().map(function (v) {
    return { date: toDateStr_(v[0]), time: normTime_(v[1]), title: cleanTitle_(v[2]), repeat: normRepeat_(v[3]) };
  }).filter(function (a) {
    const k = [a.date, a.time, a.title, a.repeat].join('|');
    if (!a.title || seen[k] || /테스트/.test(a.title)) return false;
    seen[k] = true;
    return a.repeat || a.date >= today;
  });
}

// ════════ Time.gs ════════
/**
 * 날짜·시간 해석 — 전부 코드가 계산한다 (AI는 말한 표현만 넘김).
 * 코드가 못 읽는 날짜 표현만 AI 보강(resolveDateAi_)으로 넘기고, 그 결과도 여기서 검증한다.
 */

/** allowPast: 식단처럼 지난 날짜("어제")도 받을지. 반환 {date} 또는 null */
function parseDatePhrase_(phrase, now, allowPast) {
  let s = String(phrase || '').replace(/\s+/g, '').replace(/[,.]+$/, '');
  for (let i = 0; i < 2; i++) s = s.replace(/(에는|에|까지|부터|쯤|경|날|중|안에)$/, '');
  // "모레저녁", "다음주화요일오후" → 시간대 말 떼기 (시간은 time_text 담당)
  const bare = s.replace(/(아침|점심|저녁|밤|낮|오전|오후|새벽)$/, '');
  if (bare && bare !== s && !/^(오늘|내일|어제)$/.test(s)) s = bare;
  if (!s) return null;
  // "10월21일수요일", "21일(수)", "28일수", "31일 토" → 요일 꼬리를 떼고, 그 요일로 검산
  let wantDow = '';
  s = s.replace(/^(.*\d일)\(?([월화수목금토일])\)?(요일)?$/, function (all, head, d) { wantDow = d; return head; });
  const today = startOfDay_(now);
  const dow = today.getUTCDay();
  const ok = function (d) { return { date: ymdUtc_(d) }; };
  const check = function (r) {
    if (r && wantDow && dowOfYmd_(r.date) !== wantDow) r.warn = '요일 안 맞음: ' + wantDow + '요일이라고 했는데 ' + dowOfYmd_(r.date) + '요일';
    return r;
  };

  const special = { '크리스마스': [12, 25], '성탄절': [12, 25], '새해': [1, 1], '신정': [1, 1] };
  if (special[s]) {
    let r = validYmd_(today.getUTCFullYear(), special[s][0], special[s][1]);
    if (r.date < ymdUtc_(today) && !allowPast) r = validYmd_(today.getUTCFullYear() + 1, special[s][0], special[s][1]);
    return r;
  }
  let w = s.match(/^(\d+|한|두|세|네|일)주(?:일)?(뒤|후)$/);
  if (w) return ok(addDaysUtc_(today, 7 * ({ '한': 1, '일': 1, '두': 2, '세': 3, '네': 4 }[w[1]] || Number(w[1]))));
  w = s.match(/^(\d+|한|두|세)(?:달|개월)(뒤|후)$/);
  if (w) {
    const n = { '한': 1, '두': 2, '세': 3 }[w[1]] || Number(w[1]);
    let y = today.getUTCFullYear(), mo = today.getUTCMonth() + 1 + n;
    while (mo > 12) { mo -= 12; y += 1; }
    return validYmd_(y, mo, Math.min(today.getUTCDate(), new Date(Date.UTC(y, mo, 0)).getUTCDate()));
  }

  const rel = { '오늘': 0, '금일': 0, '내일': 1, '낼': 1, '모레': 2, '내일모레': 2, '글피': 3 };
  if (s in rel) return ok(addDaysUtc_(today, rel[s]));
  if (/^(오늘)(밤|저녁|아침|오후|오전|낮)$/.test(s)) return ok(today);
  if (/^(내일)(밤|저녁|아침|오후|오전|낮)$/.test(s)) return ok(addDaysUtc_(today, 1));
  if (allowPast && /^(어제|어저께|어젯밤|어제밤|어제저녁|어제아침)$/.test(s)) return ok(addDaysUtc_(today, -1));
  if (allowPast && (s === '그저께' || s === '그제')) return ok(addDaysUtc_(today, -2));

  let m = s.match(/^(\d+)일(뒤|후)$/);
  if (m) return ok(addDaysUtc_(today, Number(m[1])));

  m = s.match(/^(이번주|이번|금주|다음주|담주|다다음주)?([월화수목금토일])(요일)?$/);
  if (m) {
    const target = DAYS.indexOf(m[2]);
    const idx = function (d) { return (d - WEEK_START + 7) % 7; };
    const weekStart = addDaysUtc_(today, -idx(dow));
    const week = m[1] || '';
    if (!week) return ok(addDaysUtc_(today, (target - dow + 7) % 7));
    const weeks = (week === '이번주' || week === '이번' || week === '금주') ? 0 : (week === '다다음주' ? 2 : 1);
    return ok(addDaysUtc_(weekStart, 7 * weeks + idx(target)));
  }

  m = s.match(/^(이번달|다음달|담달)(\d{1,2})일$/);
  if (m) {
    let y = today.getUTCFullYear(), mo = today.getUTCMonth() + 1 + (m[1] === '이번달' ? 0 : 1);
    if (mo > 12) { mo -= 12; y += 1; }
    return validYmd_(y, mo, +m[2]);
  }

  m = s.match(/^(\d{4})[-./년](\d{1,2})[-./월](\d{1,2})일?$/);
  if (m) return check(validYmd_(+m[1], +m[2], +m[3]));
  m = s.match(/^(\d{1,2})[/.](\d{1,2})$/) || s.match(/^(\d{1,2})월(\d{1,2})일?$/);
  if (m) {
    const y = today.getUTCFullYear();
    let r = validYmd_(y, +m[1], +m[2]);
    if (r && !allowPast && r.date < ymdUtc_(today)) r = validYmd_(y + 1, +m[1], +m[2]);
    return check(r);
  }
  m = s.match(/^(\d{1,2})일$/);
  if (m) {
    // 날짜만 말하면 이번 달부터 다가오는 그 날짜. 요일을 같이 말했으면 요일이 맞는 달을 찾음 (3달 안)
    const t0 = ymdUtc_(today);
    let y = today.getUTCFullYear(), mo = today.getUTCMonth() + 1, first = null;
    for (let i = 0; i < 4; i++) {
      const r = validYmd_(y, mo, +m[1]);
      if (r && (allowPast && i === 0 || r.date >= t0)) {
        if (!first) first = r;
        if (!wantDow || dowOfYmd_(r.date) === wantDow) return r;
      }
      mo += 1; if (mo > 12) { mo = 1; y += 1; }
    }
    return check(first);
  }
  return null;
}

/** 시간 표현 꼬리 정리: "5시쯤", "7시에", "8시 정도" */
function trimTime_(s) {
  return String(s || '').replace(/\s+/g, '').replace(/(쯤|경|정도|에|까지|부터)+$/, '');
}

/** "오후 7시", "저녁 7시 반", "19:00", "19시", "7시 30분", "정오" → 'HH:mm' 또는 '' */
function parseTimePhrase_(phrase) {
  const s = trimTime_(phrase);
  if (!s) return '';
  if (s === '정오') return '12:00';
  if (s === '자정') return '00:00';
  let m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return +m[1] <= 24 && +m[2] <= 59 && !(+m[1] === 24 && +m[2] > 0) ? hm_(+m[1] % 24, +m[2]) : '';
  m = s.match(/^(오전|아침|새벽|오후|낮|점심|저녁|밤)?(\d{1,2})시(반|(\d{1,2})분)?$/);
  if (!m) return '';
  let h = +m[2];
  const min = m[3] === '반' ? 30 : (m[4] ? +m[4] : 0);
  const ap = m[1] || '';
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return '';
  if (ap === '오전' || ap === '아침' || ap === '새벽') {
    if (h === 12) h = 0;
  } else if (ap === '오후' || ap === '저녁' || ap === '밤') {
    if (ap === '밤' && h === 12) h = 0;
    else if (h < 12) h += 12;
  } else if (ap === '낮' || ap === '점심') {
    if (h >= 1 && h <= 6) h += 12;
  } else if (h >= 1 && h <= PM_IF_HOUR_AT_MOST) {
    h += 12;
  }
  if (h === 24) h = 0;
  return hm_(h, min);
}

/** 오전/오후 없이 1~11시를 말했으면 애매함 ("7시"). "19시", "19:00", "오후 7시"는 확실 */
function isAmbiguousTime_(phrase) {
  return !!rawHour_(phrase);
}

/** 애매한 시간이면 말한 숫자 그대로 {h, m}, 아니면 null */
function rawHour_(phrase) {
  const m = trimTime_(phrase).match(/^(\d{1,2})시(반|(\d{1,2})분)?$/);
  if (!m || +m[1] < 1 || +m[1] > 11) return null;
  return { h: +m[1], m: m[2] === '반' ? 30 : (m[3] ? +m[3] : 0) };
}

/** "오후 5-6시", "5시~6시쯤" → {start:'오후5시', end:'오후6시'} 또는 null */
function splitTimeRange_(phrase) {
  const s = trimTime_(phrase);
  const m = s.match(/^(오전|오후|아침|저녁|밤|새벽|낮|점심)?(\d{1,2})(?:시(반)?)?[-~](\d{1,2})시(반)?$/);
  if (!m) return null;
  const p = m[1] || '';
  return { start: p + m[2] + '시' + (m[3] || ''), end: p + m[4] + '시' + (m[5] || '') };
}

/**
 * 일정 이름으로 오전/오후 추정: 잠은 밤·새벽, 기상·아침은 오전, 저녁·야식은 오후.
 * 반환 'night' | 'am' | 'pm' | ''
 */
function timeHintOf_(title) {
  const t = String(title || '');
  if (/취침|자기|잠|수면|자러/.test(t)) return 'night';
  if (/기상|아침|조깅/.test(t)) return 'am';
  if (/저녁|야식|술|회식/.test(t)) return 'pm';
  return '';
}

/** 애매한 시각에 힌트 적용. 못 정하면 null */
function applyTimeHint_(raw, hint) {
  if (!raw || !hint) return null;
  let h = raw.h;
  if (hint === 'night') h = h >= 6 ? h + 12 : h;   // 11시 → 23시, 1시 → 01시
  else if (hint === 'pm') h = h + 12;
  return hm_(h % 24, raw.m);
}

/** "한 시간 늦춰", "30분 당겨", "1시간 반 뒤로" → 분(+/-). 아니면 null */
function parseShift_(phrase) {
  const s = String(phrase || '').replace(/\s+/g, '');
  if (!/(늦|뒤|미뤄|미루|당겨|앞당|일찍|빨리|앞으로)/.test(s)) return null;
  const num = { '한': 1, '두': 2, '세': 3, '네': 4, '반': 0.5 };
  let min = 0, found = false;
  let m = s.match(/(\d+|한|두|세|네)시간(반)?/);
  if (m) { min += (num[m[1]] || Number(m[1])) * 60 + (m[2] ? 30 : 0); found = true; }
  else if (/반시간/.test(s)) { min += 30; found = true; }
  m = s.match(/(\d+)분/);
  if (m) { min += Number(m[1]); found = true; }
  if (!found) return null;
  return /(당겨|앞당|일찍|빨리|앞으로)/.test(s) ? -min : min;
}

function matches_(date, rep, todayStr, dow) {
  rep = normRepeat_(rep);
  const d = toDateStr_(date);
  if (!rep) return d === todayStr;
  if (d && todayStr < d) return false;
  if (rep === '매일') return true;
  if (rep === '평일') return '월화수목금'.indexOf(dow) >= 0;
  if (rep === '주말') return '토일'.indexOf(dow) >= 0;
  return rep.indexOf(dow) >= 0;
}

function normRepeat_(v) {
  const s = String(v || '').replace(/[\s,·/]/g, '').replace(/요일/g, '').replace(/^매주/, '');
  if (!s || s === 'null') return '';
  if (s === '매일' || s === '평일' || s === '주말') return s;
  if (/^[월화수목금토일]+$/.test(s)) return s;
  return '';
}

// ── 날짜 도우미 (KST 기준) ──────────────────────────────
const KST_MS = 9 * 3600000;
function ymd_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function addDays_(d, n) { return new Date(d.getTime() + n * 86400000); }
function dowOf_(d) { return DAYS[Number(Utilities.formatDate(d, TZ, 'u')) % 7]; }
function startOfDay_(d) { const p = ymd_(d).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
function addDaysUtc_(d, n) { return new Date(d.getTime() + n * 86400000); }
function ymdUtc_(d) { return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
function validYmd_(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return { date: ymdUtc_(t) };
}
function parseYmdKst_(s) { const p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) - KST_MS); }
function atKst_(ymd, h, m) { return parseYmdKst_(ymd).getTime() + (h * 60 + m) * 60000; }
function addDaysYmd_(ymd, n) { return ymd_(addDays_(parseYmdKst_(ymd), n)); }
function dowOfYmd_(s) { const p = s.split('-'); return DAYS[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()]; }
function prettyDate_(s) { return s.slice(5).replace('-', '/') + '(' + dowOfYmd_(s) + ')'; }
function hm_(h, m) { return ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2); }
function minutesOf_(hm) { return +hm.slice(0, 2) * 60 + +hm.slice(3); }

function toDateStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const s = String(v || '').trim().replace(/[./]/g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

function normTime_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'HH:mm');
  const s = String(v || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{1,2}):?(\d{2})$/);
  if (m && +m[1] <= 23 && +m[2] <= 59) return hm_(+m[1], +m[2]);
  return parseTimePhrase_(s);
}

// ════════ Schedule.gs ════════
/**
 * 일정 — 구글 캘린더 '바미'가 기준(Source of Truth), '일정' 탭은 이력.
 * AI: 일정 이름·날짜/시간 표현을 뽑음  →  코드: 날짜 계산·문맥 이어받기·중복·겹침 검사·캘린더 실행
 */

// ── 날짜·시간 결정 ──────────────────────────────────────
/**
 * 항목의 날짜·시간을 계산. 앞 항목에서 날짜와 오전/오후를 이어받는다.
 * 반환 {date, time, endTime, ambiguous, aiDate} 또는 {error}
 */
function resolveWhen_(it, ctx) {
  const now = ctx.now;
  let date = '', inherited = false, aiDate = false, dateWarn = '';
  if (it.date_text) {
    const d = parseDatePhrase_(it.date_text, now, false);
    if (d && d.date) {
      date = d.date;
      if (d.warn) dateWarn = d.warn;
    } else {
      // 코드가 못 읽는 표현만 AI 보강 → 결과는 코드가 다시 검증
      const ai = resolveDateAi_(it.date_text, now);
      if (!ai) return { error: '날짜를 못 읽음 (' + it.date_text + ')' };
      date = ai;
      aiDate = true;
    }
  } else if (ctx.lastDate && !it.repeat) {
    date = ctx.lastDate; // "내일 7시 치과 들렀다 8시 헬스" → 헬스도 내일
    inherited = true;
  }

  let tt = it.time_text, endText = it.end_time_text;
  const range = splitTimeRange_(tt);
  if (range) { tt = range.start; endText = endText || range.end; }

  let time = '', ambiguous = false;
  if (tt) {
    time = parseTimePhrase_(tt);
    if (!time) return { error: '시간을 못 읽음 (' + it.time_text + ')' };
    const raw = rawHour_(tt);
    ambiguous = !!raw;
    if (raw) {
      // 1) 일정 이름으로 추정: 취침 1시 → 01:00, 기상 7시 → 07:00
      const hinted = applyTimeHint_(raw, timeHintOf_(it.title));
      if (hinted) { time = hinted; ambiguous = false; }
    }
    const sameDay = ctx.lastTime && (inherited || date === ctx.lastDate);
    if (ambiguous && sameDay) {
      // 2) 앞 일정보다 이르면 12시간 뒤로: "오후 7시 치과 → 8시 헬스" = 20:00
      if (time < ctx.lastTime) {
        const h = raw.h + 12;
        if (h < 24 && hm_(h, raw.m) > ctx.lastTime) time = hm_(h, raw.m);
      }
      ambiguous = false;
    }
    // 3) 같은 날 이어지는 일정인데 앞보다 이르면 자정을 넘긴 것: "10시 운동 → 1시 취침" = 다음날 01:00
    if (inherited && ctx.lastTime && time < ctx.lastTime) date = addDaysYmd_(date, 1);
  }

  let endTime = '';
  if (endText) {
    endTime = parseTimePhrase_(endText);
    if (endTime && time && endTime <= time) {
      const r2 = rawHour_(endText);
      // 오전/오후 없는 시각이면 12시간 뒤로, 확실한 시각(07:00)이면 자정을 넘긴 끝으로 둠 (취침 01:00~07:00, 23:00~07:00)
      if (r2) endTime = hm_(r2.h + 12, r2.m) > time && r2.h + 12 < 24 ? hm_(r2.h + 12, r2.m) : '';
    }
  }
  // "헬스장 1시간" → 끝 시각을 계산 (말한 끝 시각이 있으면 그게 우선)
  if (!endTime && time) {
    const dur = durationOf_(it);
    if (dur) endTime = hm_(Math.floor((minutesOf_(time) + dur) / 60) % 24, (minutesOf_(time) + dur) % 60);
  }
  // 날짜 없이 시간만 있으면: 아직 안 지났으면 오늘, 지났으면 내일
  const nowHm = Utilities.formatDate(now, TZ, 'HH:mm');
  if (!date && !it.repeat && time) date = time > nowHm ? ymd_(now) : ymd_(addDays_(now, 1));
  return { date: date, time: time, endTime: endTime, ambiguous: ambiguous, aiDate: aiDate, warn: dateWarn };
}

/** 걸리는 시간(분): duration_text, 없으면 제목·메모 속 "1시간", "40분" (16시간 넘으면 무시) */
function durationOf_(it) {
  let d = parseDuration_(it.duration_text);
  if (!d) {
    const m = String([it.title, it.detail].join(' ')).match(/\d+(?:\.\d+)?\s*시간(?:\s*반)?(?:\s*\d+\s*분)?|\d+\s*분/);
    if (m) d = parseDuration_(m[0]);
  }
  return d && d > 0 && d <= 960 ? d : 0;
}

// ── 일정 추가 ───────────────────────────────────────────
/** opts.deadline: 시간 있는 할 일(마감) */
function addEvent_(it, ctx, opts) {
  opts = opts || {};
  const now = ctx.now, today = ymd_(now);
  let title = cleanTitle_(it.title);
  if (!title) return { kind: '일정', memo: '제목 없음', message: '⚠️ 일정 이름을 못 읽음 — 기록만 함' };
  if (opts.deadline && !/^마감/.test(title)) title = '마감 ' + title;
  const w = resolveWhen_(it, ctx);
  if (w.error) return { kind: '일정', memo: w.error, message: '⚠️ ' + title + ': ' + w.error + ' — 기록만 함' };
  const repeat = it.repeat;
  if (!w.date && !repeat) return addTodo_(it, ctx);
  if (!repeat && w.date < today) return { kind: '일정', memo: '지난 날짜 ' + w.date, message: '⚠️ ' + title + ': 지난 날짜라 안 넣음 (' + w.date + ')' };
  if (!repeat && w.date === today && w.time && w.time <= Utilities.formatDate(now, TZ, 'HH:mm')) {
    // 오늘 이미 지난 시각이면 일정 대신 오늘 할 일로
    const t2 = Object.assign({}, it, { date_text: '오늘', time_text: '' });
    const r2 = addTodo_(t2, ctx);
    r2.message += ' (' + w.time + '이 이미 지나서 일정 대신 할 일로)';
    return r2;
  }

  ctx.lastDate = w.date || ctx.lastDate;
  ctx.lastTime = w.time || ctx.lastTime;

  const when = repeat ? repeat + (w.time ? ' ' + w.time : '') : prettyDate_(w.date) + (w.time ? ' ' + w.time : ' (종일)');

  const dupRow = readEventRows_().filter(function (r) {
    return r.status === '예정' && r.date === (repeat ? '' : w.date) && r.time === w.time && r.title === title && r.repeat === repeat;
  })[0];
  if (dupRow) {
    rememberEvent_(dupRow.id, now);
    return { kind: '일정', memo: '이미 있음: ' + when + ' ' + title, message: '📅 이미 있음: ' + when + ' ' + title };
  }

  const startDay = repeat ? nextRepeatDay_(w.date, repeat, w.time, now) : w.date;
  if (!startDay) return { kind: '일정', memo: '반복 시작일 못 찾음', message: '⚠️ ' + title + ': 반복 시작일을 못 찾음' };

  // 겹치는 일정 (한 번짜리 시간 일정만, 경고만)
  let clash = [];
  if (w.time && !repeat) {
    const s = atKst_(w.date, +w.time.slice(0, 2), +w.time.slice(3));
    let e = w.endTime ? atKst_(w.date, +w.endTime.slice(0, 2), +w.endTime.slice(3)) : s + DEFAULT_EVENT_MINUTES * 60000;
    if (e <= s) e += 86400000; // 자정 넘김
    clash = listEvents_(s, e).filter(function (ev) { return !ev.allDay; }).map(function (ev) { return ev.hm + ' ' + ev.title; });
  }

  const place = cleanTitle_(it.place || '').slice(0, 40);
  const id = createCalEvent_(title, startDay, w.time, w.endTime, repeat, place);
  const notes = [w.ambiguous ? '시간 확인' : '', w.aiDate ? '날짜 AI 해석' : '', w.warn ? '날짜 확인: ' + w.warn : '', opts.deadline ? '마감' : ''].filter(String).join(', ');
  // 출발 알림: 한 번짜리 시간 일정이고 장소를 알면 (마감·반복은 안 함)
  let trip = null;
  if (w.time && !repeat && !opts.deadline) {
    ctx.evPlace = place;
    try { trip = tripForEvent_(id, place ? title + ' ' + place : title, w.date, w.time, ctx, null); } catch (err) { trip = { msg: '(출발 시간 계산 오류: ' + String(err.message).slice(0, 40) + ')', memo: '출발 계산 오류: ' + String(err.message).slice(0, 60) }; }
  }
  addRow_(EVENT_SHEET, [id, repeat ? '' : w.date, w.time, title, repeat, '예정', notes, ctx.row,
    Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm'), trip && trip.alias || '', trip && trip.originKey || '']);
  rememberEvent_(id, now);

  let msg = '📅 ' + when + ' ' + title + (place ? ' @' + place : '');
  if (w.endTime) msg += ' (~' + w.endTime + ')';
  if (w.ambiguous) msg += ' (오전/오후 확인! 24시간으로 말하면 확실해)';
  if (w.aiDate) msg += ' (날짜는 AI가 해석함, 확인!)';
  if (w.warn) msg += ' ⚠️ ' + w.warn;
  if (clash.length) msg += ' ⚠️ 겹침: ' + clash.join(', ');
  ctx.evPlace = '';
  if (trip && trip.msg) msg += '\n' + trip.msg;
  return { kind: '일정', memo: when + ' ' + title + (place ? ' @' + place : '') + (notes ? ' (' + notes + ')' : '') + (trip && trip.memo ? ' / ' + trip.memo : ''), message: msg };
}

function createCalEvent_(title, date, time, endTime, repeat, location) {
  const cal = bamiCal_();
  const opt = location ? { location: location } : undefined;
  let ev;
  if (time) {
    const start = new Date(atKst_(date, +time.slice(0, 2), +time.slice(3)));
    let end = endTime ? new Date(atKst_(date, +endTime.slice(0, 2), +endTime.slice(3))) : new Date(start.getTime() + DEFAULT_EVENT_MINUTES * 60000);
    if (end <= start && endTime) end = new Date(end.getTime() + 86400000); // 자정 넘김 (23:00~07:00)
    if (end <= start || end - start > 16 * 3600000) end = new Date(start.getTime() + DEFAULT_EVENT_MINUTES * 60000);
    ev = repeat ? (opt ? cal.createEventSeries(title, start, end, recurrence_(repeat), opt) : cal.createEventSeries(title, start, end, recurrence_(repeat)))
      : (opt ? cal.createEvent(title, start, end, opt) : cal.createEvent(title, start, end));
  } else {
    const day = new Date(atKst_(date, 12, 0)); // 정오로 넘겨서 시간대 차이로 날짜가 밀리지 않게
    ev = repeat ? (opt ? cal.createAllDayEventSeries(title, day, recurrence_(repeat), opt) : cal.createAllDayEventSeries(title, day, recurrence_(repeat)))
      : (opt ? cal.createAllDayEvent(title, day, opt) : cal.createAllDayEvent(title, day));
  }
  ev.removeAllReminders();
  (time ? EVENT_ALERT_MINUTES : ALLDAY_ALERT_MINUTES).forEach(function (m) { ev.addPopupReminder(m); });
  return ev.getId();
}

const WEEKDAY_EN = { '일': 'SUNDAY', '월': 'MONDAY', '화': 'TUESDAY', '수': 'WEDNESDAY', '목': 'THURSDAY', '금': 'FRIDAY', '토': 'SATURDAY' };
function recurrence_(rep) {
  const r = CalendarApp.newRecurrence();
  if (rep === '매일') { r.addDailyRule(); return r; }
  const days = rep === '평일' ? '월화수목금' : rep === '주말' ? '토일' : rep;
  r.addWeeklyRule().onlyOnWeekdays(days.split('').map(function (c) { return CalendarApp.Weekday[WEEKDAY_EN[c]]; }));
  return r;
}

/** 반복 일정이 처음 걸리는 날 (오늘부터 7일 안) */
function nextRepeatDay_(date, repeat, time, now) {
  for (let i = 0; i < 8; i++) {
    const d = ymd_(addDays_(now, i));
    if (date && d < date) continue;
    if (!matches_(date, repeat, d, dowOfYmd_(d))) continue;
    if (i === 0 && time && time <= Utilities.formatDate(now, TZ, 'HH:mm')) continue;
    return d;
  }
  return date && date >= ymd_(now) ? date : '';
}

/** 캘린더(바미 + 기본)에서 [fromMs, toMs) 사이 일정 */
function listEvents_(fromMs, toMs) {
  const out = [], seen = {};
  readCals_().forEach(function (cal) {
    cal.getEvents(new Date(fromMs), new Date(toMs)).forEach(function (ev) {
      const id = ev.getId() + '|' + ev.getStartTime().getTime();
      if (seen[id]) return;
      seen[id] = true;
      const allDay = ev.isAllDayEvent();
      out.push({
        id: ev.getId(), title: cleanTitle_(ev.getTitle()), allDay: allDay,
        start: ev.getStartTime().getTime(), end: ev.getEndTime().getTime(), rec: ev.isRecurringEvent(),
        day: Utilities.formatDate(ev.getStartTime(), TZ, 'yyyy-MM-dd'),
        hm: allDay ? '' : Utilities.formatDate(ev.getStartTime(), TZ, 'HH:mm'),
      });
    });
  });
  return out.sort(function (a, b) { return (a.allDay ? 0 : 1) - (b.allDay ? 0 : 1) || a.start - b.start; });
}

// ── "그거" = 방금 다룬 일정 ─────────────────────────────
function rememberEvent_(id, now) {
  PropertiesService.getScriptProperties().setProperty('LAST_EVENT', JSON.stringify({ id: id, at: now.getTime() }));
}
function lastEvent_(now) {
  try {
    const o = JSON.parse(prop_('LAST_EVENT') || 'null');
    return o && now.getTime() - o.at <= LAST_EVENT_MINUTES * 60000 ? o : null;
  } catch (err) {
    return null;
  }
}

// ── 일정 찾기·수정·취소 ─────────────────────────────────
function readEventRows_() {
  const sh = sheet_(EVENT_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 11).getValues().map(function (v, i) {
    return {
      row: i + 2, id: String(v[0] || ''), date: toDateStr_(v[1]), time: normTime_(v[2]), title: cleanTitle_(v[3]),
      repeat: normRepeat_(v[4]), status: String(v[5] || '').trim(), note: String(v[6] || '').trim(),
      place: String(v[9] || '').trim(), origin: String(v[10] || '').trim(),
    };
  });
}

const VAGUE_TARGET_RE = /^(그거|그것|그일정|그약속|방금|아까|이거|그거요)$/;

/** 이름·날짜·시간으로 '예정' 일정 찾기. 반환 {row} 또는 {error} */
function findEvent_(it, ctx) {
  const now = ctx.now, today = ymd_(now);
  const target = squash_(it.title);
  const vague = !target || VAGUE_TARGET_RE.test(target);
  const open = readEventRows_().filter(function (r) { return r.status === '예정' && r.id && (r.repeat || r.date >= today); });

  if (vague && !it.date_text && !it.time_text) {
    const last = lastEvent_(now);
    const hit = last ? open.filter(function (r) { return r.id === last.id; }).pop() : null;
    return hit ? { row: hit } : { error: '어떤 일정인지 못 읽음 (이름이나 날짜·시간을 같이 말해줘)' };
  }

  let dateHint = '';
  if (it.date_text) {
    const d = parseDatePhrase_(it.date_text, now, false);
    if (!d || !d.date) return { error: '날짜를 못 읽음 (' + it.date_text + ')' };
    dateHint = d.date;
  }
  let times = null;
  if (it.time_text) {
    const t = parseTimePhrase_(it.time_text);
    if (!t) return { error: '시간을 못 읽음 (' + it.time_text + ')' };
    const raw = rawHour_(it.time_text);
    times = raw ? [hm_(raw.h, raw.m), hm_(raw.h + 12, raw.m)] : [t];
  }
  const cands = open.filter(function (r) {
    if (!vague) {
      const t = squash_(r.title);
      if (!t || !(t.indexOf(target) >= 0 || target.indexOf(t) >= 0)) return false;
    }
    if (dateHint && r.date !== dateHint) return false;
    if (times && times.indexOf(r.time) < 0) return false;
    return true;
  });
  const label = (it.title || '') + (it.date_text ? ' ' + it.date_text : '') + (it.time_text ? ' ' + it.time_text : '');
  if (!cands.length) return { error: "'" + label.trim() + "' 일정을 못 찾음" };
  const titles = {};
  cands.forEach(function (r) { titles[r.title] = true; });
  if (Object.keys(titles).length > 1 || (vague && cands.length > 1)) {
    return { error: '비슷한 일정이 여러 개라 못 고름: ' + cands.slice(0, 4).map(eventLabel_).join(', ') };
  }
  cands.sort(function (a, b) { return ((a.date || '0') + a.time) < ((b.date || '0') + b.time) ? -1 : 1; });
  return { row: cands[0] };
}

function eventLabel_(r) {
  return (r.repeat ? r.repeat : prettyDate_(r.date)) + (r.time ? ' ' + r.time : '') + ' ' + r.title;
}

function cancelEvent_(it, ctx) {
  const f = findEvent_(it, ctx);
  if (f.error) return { kind: '취소', memo: f.error, message: '⚠️ 취소 못 함: ' + f.error };
  const r = f.row;
  const cal = bamiCal_();
  if (r.repeat && !/(전체|전부|모두|반복|앞으로|매번|싹)/.test(ctx.text)) {
    return {
      kind: '취소', memo: '반복 일정, 범위 확인 필요',
      message: "⚠️ '" + r.title + "'은 반복 일정이야. 전부 지우려면 '" + r.title + " 반복 전체 취소'라고 해줘. 한 번만 빼려면 캘린더 앱에서.",
    };
  }
  try {
    const ev = r.repeat ? cal.getEventSeriesById(r.id) : cal.getEventById(r.id);
    if (!ev) return { kind: '취소', memo: '캘린더에 없음', message: "⚠️ 캘린더에서 '" + r.title + "'을 못 찾음 — 시트는 그대로 둠" };
    if (r.repeat) ev.deleteEventSeries(); else ev.deleteEvent();
  } catch (err) {
    return { kind: '취소', memo: '캘린더 삭제 실패: ' + err.message, message: '⚠️ 캘린더에서 못 지움 (' + err.message + ') — 시트는 그대로 둠' };
  }
  sheet_(EVENT_SHEET).getRange(r.row, 6, 1, 2).setValues([['취소', (r.note + ' 취소 ' + Utilities.formatDate(ctx.now, TZ, 'MM-dd HH:mm')).trim()]]);
  return { kind: '취소', memo: eventLabel_(r), message: '🗑 취소: ' + eventLabel_(r) };
}

function changeEvent_(it, ctx) {
  const f = findEvent_(it, ctx);
  if (f.error) return { kind: '수정', memo: f.error, message: '⚠️ 못 바꿈: ' + f.error };
  const r = f.row;
  if (r.repeat) return { kind: '수정', memo: '반복 일정', message: '⚠️ 반복 일정(' + r.title + ')은 캘린더 앱에서 바꿔줘' };
  if (!it.new_date_text && !it.new_time_text) return { kind: '수정', memo: '바뀐 날짜·시간 없음', message: '⚠️ ' + r.title + ': 언제로 바꿀지 못 읽음' };

  let date = r.date, time = r.time, ambiguous = false;
  const shift = parseShift_(it.new_time_text);
  if (it.new_date_text) {
    const d = parseDatePhrase_(it.new_date_text, ctx.now, false);
    if (!d || !d.date) return { kind: '수정', memo: '날짜 못 읽음', message: '⚠️ 못 바꿈: 날짜를 못 읽음 (' + it.new_date_text + ')' };
    date = d.date;
  }
  if (shift !== null) {
    if (!time) return { kind: '수정', memo: '종일 일정', message: '⚠️ ' + r.title + '은 시간이 없는 일정이라 몇 시간 미룰 수 없어' };
    const total = minutesOf_(time) + shift;
    date = addDaysYmd_(date, Math.floor(total / 1440));
    const m = ((total % 1440) + 1440) % 1440;
    time = hm_(Math.floor(m / 60), m % 60);
  } else if (it.new_time_text) {
    time = parseTimePhrase_(it.new_time_text);
    if (!time) return { kind: '수정', memo: '시간 못 읽음', message: '⚠️ 못 바꿈: 시간을 못 읽음 (' + it.new_time_text + ')' };
    const raw = rawHour_(it.new_time_text);
    if (raw) {
      const hinted = applyTimeHint_(raw, timeHintOf_(r.title));
      if (hinted) time = hinted;
      else if (r.time >= '12:00' && raw.h + 12 < 24) time = hm_(raw.h + 12, raw.m); // 오후 일정을 "8시로" → 20:00
      else ambiguous = true;
    }
  }

  const cal = bamiCal_();
  let ev;
  try {
    ev = cal.getEventById(r.id);
  } catch (err) {
    ev = null;
  }
  if (!ev) return { kind: '수정', memo: '캘린더에 없음', message: "⚠️ 캘린더에서 '" + r.title + "'을 못 찾음 — 시트는 그대로 둠" };
  try {
    if (time) {
      const len = ev.isAllDayEvent() ? DEFAULT_EVENT_MINUTES * 60000 : ev.getEndTime().getTime() - ev.getStartTime().getTime();
      const s = atKst_(date, +time.slice(0, 2), +time.slice(3));
      ev.setTime(new Date(s), new Date(s + len));
    } else {
      ev.setAllDayDate(new Date(atKst_(date, 12, 0)));
    }
  } catch (err) {
    return { kind: '수정', memo: '캘린더 수정 실패: ' + err.message, message: '⚠️ 캘린더에서 못 바꿈 (' + err.message + ') — 시트는 그대로 둠' };
  }
  const newWhen = prettyDate_(date) + (time ? ' ' + time : ' (종일)');
  sheet_(EVENT_SHEET).getRange(r.row, 6, 1, 2).setValues([['변경됨', (r.note + ' → ' + newWhen).trim()]]);
  // 출발 알림이 있던 일정이면 바뀐 시각으로 다시 계산 (출발지가 입력 위치였으면 지금 입력 위치로)
  let trip = null;
  if (r.place && time) {
    try { trip = tripForEvent_(r.id, r.title, date, time, ctx, { alias: r.place, originKey: r.origin }); } catch (err) { trip = null; }
  }
  addRow_(EVENT_SHEET, [r.id, date, time, r.title, '', '예정', ambiguous ? '시간 확인' : '', ctx.row,
    Utilities.formatDate(ctx.now, TZ, 'yyyy-MM-dd HH:mm'), r.place, trip && trip.originKey || r.origin]);
  rememberEvent_(r.id, ctx.now);
  const oldWhen = prettyDate_(r.date) + (r.time ? ' ' + r.time : '');
  return {
    kind: '수정', memo: oldWhen + ' → ' + newWhen + ' ' + r.title,
    message: '✏️ ' + r.title + ': ' + oldWhen + ' → ' + newWhen + (ambiguous ? ' (오전/오후 확인!)' : '') + (trip && trip.msg ? '\n' + trip.msg : ''),
  };
}


// ── 조회·점검 ───────────────────────────────────────────
/** "내일 일정 뭐야", "이번주 일정" */
function queryEvents_(it, ctx) {
  const range = queryRange_(it.date_text, ctx.now);
  if (!range) return { kind: '일정조회', memo: '기간 못 읽음: "' + String(it.date_text || '').slice(0, 30) + '"', message: '⚠️ 언제 일정인지 못 읽음 (' + it.date_text + ')' };
  try { syncTasks_(); } catch (err) { /* Tasks 못 읽으면 시트 기준 */ }
  const lines = [];
  for (let d = range.from; d <= range.to; d = addDaysYmd_(d, 1)) lines.push(dayLine_(d, prettyDate_(d)));
  if (range.note) lines.push('(' + range.note + ')');
  return { kind: '일정조회', memo: range.from + '~' + range.to + ' ("' + String(it.date_text || '').slice(0, 20) + '")', message: lines.join('\n') };
}

const QUERY_MAX_DAYS = 31;
/** 일정조회 기간 → {from, to, note?} 또는 null. 일정 등록과 같은 날짜 해석(parseDatePhrase_)을 씀 */
function queryRange_(phrase, now) {
  let s = String(phrase || '').replace(/\s+/g, '').replace(/[?？!.,]+$/, '');
  for (let i = 0; i < 2; i++) s = s.replace(/(일정|스케줄|약속|계획|에는|에|은|는|동안|중)$/, '');
  const today = ymd_(now);
  const dowIdx = function (ymd) { return (DAYS.indexOf(dowOfYmd_(ymd)) - WEEK_START + 7) % 7; };
  const weekStart = addDaysYmd_(today, -dowIdx(today));
  const R = function (a, b) {
    if (!a || !b || b < a) return null;
    const last = addDaysYmd_(a, QUERY_MAX_DAYS - 1);
    return b > last ? { from: a, to: last, note: QUERY_MAX_DAYS + '일까지만 보여줌' } : { from: a, to: b };
  };
  const monthEnd = function (ymd, add) {
    let y = +ymd.slice(0, 4), mo = +ymd.slice(5, 7) + add;
    while (mo > 12) { mo -= 12; y += 1; }
    while (mo < 1) { mo += 12; y -= 1; }
    const first = y + '-' + ('0' + mo).slice(-2) + '-01';
    return { first: first, last: ymdUtc_(new Date(Date.UTC(y, mo, 0))) };
  };
  const one = function (x) {
    let d = parseDatePhrase_(x, now, true);
    if (d && d.date < today && /^\d{1,2}일/.test(x)) d = parseDatePhrase_(x, now, false) || d; // "4일"은 다가오는 4일
    return d && d.date ? d.date : '';
  };
  if (!s || s === '오늘') return { from: today, to: today };
  if (/^(오늘(이랑|하고|과|,)?내일|오늘내일)$/.test(s)) return R(today, addDaysYmd_(today, 1));
  if (/^(이번주|금주|이번)?주말$|^이번주말$|^토일$|^토요일(이랑|하고)?일요일$/.test(s)) {
    const sat = addDaysYmd_(weekStart, 5), sun = addDaysYmd_(weekStart, 6);
    return R(today > sat ? today : sat, sun);
  }
  if (/^(다음주|담주|다음)주?말$|^다음주주말$/.test(s)) return R(addDaysYmd_(weekStart, 12), addDaysYmd_(weekStart, 13));
  if (/^(이번주|금주)?평일$/.test(s)) {
    const fri = addDaysYmd_(weekStart, 4);
    return today > fri ? null : R(today, fri);
  }
  if (/^(다음주|담주)평일$/.test(s)) return R(addDaysYmd_(weekStart, 7), addDaysYmd_(weekStart, 11));
  if (/^(이번주|금주)$/.test(s)) return R(today, addDaysYmd_(weekStart, 6));
  if (/^(지난주|저번주)$/.test(s)) return R(addDaysYmd_(weekStart, -7), addDaysYmd_(weekStart, -1));
  if (/^(다음주|담주)$/.test(s)) return R(addDaysYmd_(weekStart, 7), addDaysYmd_(weekStart, 13));
  if (/^(다다음주)$/.test(s)) return R(addDaysYmd_(weekStart, 14), addDaysYmd_(weekStart, 20));
  if (/^(이번달|금월|이번월)$/.test(s)) return R(today, monthEnd(today, 0).last);
  if (/^(다음달|담달)$/.test(s)) { const me = monthEnd(today, 1); return R(me.first, me.last); }
  if (/^(지난달|저번달)$/.test(s)) { const me = monthEnd(today, -1); return R(me.first, me.last); }
  // "앞으로 일주일", "3일간", "2주 동안" (그냥 "4일"은 날짜라서 여기서 안 잡음)
  let m = s.match(/^(앞으로|향후|이후)?(\d+|한|두|세)?(일주일|주|일)(간|동안)?$/);
  if (m && (m[3] === '일주일' || (m[2] && (m[1] || m[4])))) {
    const n = { '한': 1, '두': 2, '세': 3 }[m[2]] || Number(m[2] || 1);
    return R(today, addDaysYmd_(today, (m[3] === '일' ? n : 7 * n) - 1));
  }
  m = s.match(/^(최근|지난)(\d+)일$/);
  if (m) return R(addDaysYmd_(today, -Number(m[2]) + 1), today);
  // "다음주 월요일부터 수요일까지", "12/20~12/24", "내일부터 3일"
  m = s.match(/^(.+?)(?:부터|~|-|에서)(.+?)(?:까지)?$/);
  if (m) {
    const a = one(m[1]);
    const nd = m[2].match(/^(\d+)일(?:간|동안)?$/);
    if (a && nd) return R(a, addDaysYmd_(a, Number(nd[1]) - 1));
    let b = one(m[2]);
    // "다음주 월요일부터 수요일까지": 뒤쪽 요일은 앞쪽과 같은 주
    const dm = m[2].match(/^([월화수목금토일])(요일)?$/);
    if (a && dm) b = addDaysYmd_(a, (DAYS.indexOf(dm[1]) - DAYS.indexOf(dowOfYmd_(a)) + 7) % 7);
    if (a && b) return R(a, b);
  }
  const d = one(s);
  return d ? { from: d, to: d } : null;
}

/** 하루치 한 줄: 캘린더 일정 + 그날 기한인 할일 + 그날 복습 */
function dayLine_(day, label) {
  const s = atKst_(day, 0, 0);
  const evs = listEvents_(s, s + 86400000).filter(function (ev) { return ev.day === day || !ev.allDay; })
    .filter(function (ev) { return !/^📖 복습/.test(ev.title) && !/^복습 \d+개/.test(ev.title); })
    .map(function (ev) { return ev.allDay ? ev.title + '(종일)' : ev.hm + ' ' + ev.title; });
  const todos = readTodoRows_().filter(function (t) { return t.status === '열림' && t.due === day; })
    .map(function (t) { return '☐ ' + t.title; });
  const reviews = readReviewRows_().filter(function (r) { return r.status === '대기' && r.next === day; })
    .map(function (r) { return '📖 ' + r.subject + ' ' + r.range; });
  const all = evs.concat(todos, reviews);
  return '📅 ' + label + ': ' + (all.length ? all.join(', ') : '없음');
}

/** 자정 점검: 오늘·내일 + 복습 + 할 일 + 확인 필요. opts.writeCalendar: 오늘 복습을 캘린더 하루 1건으로 */
function buildCheck_(now, opts) {
  opts = opts || {};
  const today = ymd_(now), tomorrow = ymd_(addDays_(now, 1)), weekLater = ymd_(addDays_(now, 7));
  const lines = [dayLine_(today, '오늘 ' + prettyDate_(today)), dayLine_(tomorrow, '내일 ' + prettyDate_(tomorrow))];
  if (!opts.writeCalendar || Number(Utilities.formatDate(now, TZ, 'H')) >= 5) { try { morningLines_(now).forEach(function (l) { lines.push(l); }); } catch (err) { /* 생략 */ } }

  const due = dueReviews_(today);
  if (due.today.length || due.late.length) {
    const show = due.today.concat(due.late).slice(0, REVIEW_SHOW_MAX);
    let line = '📖 복습 ' + show.map(function (r) { return r.subject + ' ' + r.range + ' D+' + r.days + (r.next < today ? '(밀림)' : ''); }).join(', ');
    if (due.late.length) line += ' — 밀린 ' + due.late.length + '개는 수행 여부 미확인';
    lines.push(line);
    if (opts.writeCalendar && REVIEW_TO_CALENDAR && due.today.length) writeReviewEvent_(today, due.today);
  }

  const open = readTodoRows_().filter(function (t) { return t.status === '열림'; });
  const late = open.filter(function (t) { return t.due && t.due < today; });
  const noDue = open.filter(function (t) { return !t.due; });
  if (late.length) lines.push('⏰ 기한 지남: ' + late.map(function (t) { return t.title + '(' + t.due.slice(5).replace('-', '/') + ')'; }).join(', '));
  if (noDue.length) lines.push('☐ 할 일 ' + noDue.length + '개: ' + noDue.slice(0, 5).map(function (t) { return t.title; }).join(', ') + (noDue.length > 5 ? ' …' : ''));

  const warn = checkWarnings_(now);
  lines.push(warn.length ? '⚠️ 확인 필요: ' + warn.join(' / ') : '✅ 확인할 것 없음');
  return lines.join('\n');
}


/** 확인이 필요한 것: 오전/오후·날짜 확인 일정, 최근 36시간 실패·애매 입력 */
function checkWarnings_(now) {
  const today = ymd_(now), weekLater = ymd_(addDays_(now, 7));
  const warn = [];
  readEventRows_().forEach(function (r) {
    if (r.status === '예정' && /시간 확인|날짜 AI|날짜 확인/.test(r.note) && (r.repeat || (r.date >= today && r.date <= weekLater))) {
      warn.push((r.date ? r.date.slice(5).replace('-', '/') + ' ' : r.repeat + ' ') + r.time + ' ' + r.title + (/날짜 AI/.test(r.note) ? ' 날짜 확인' : ' 오전/오후 확인'));
    }
  });
  const logSh = sheet_(LOG_SHEET);
  const last = logSh.getLastRow();
  if (last >= 2) {
    const from = Math.max(2, last - 199);
    const sinceMs = now.getTime() - 36 * 3600000;
    logSh.getRange(from, 1, last - from + 1, 4).getValues().forEach(function (v) {
      if (!(v[0] instanceof Date) || v[0].getTime() < sinceMs) return;
      const memo = String(v[3] || '');
      if (/실패|못 읽음|못 찾음|못 고름|못 지움|못 바꿈|오류|확인 필요|없음:|키 없음/.test(memo)) {
        warn.push("'" + String(v[1]).slice(0, 20) + "' " + memo.replace(/^\[[^\]]*\]\s*/, '').slice(0, 30));
      }
    });
  }
  return warn;
}


// ── AI 실패 시 규칙으로 일정 찾기 ───────────────────────
const RULE_DATE_RE = /(오늘|내일모레|내일|모레|글피|(?:이번주|이번|금주|다음주|담주|다다음주)\s*[월화수목금토일](?:요일)?|[월화수목금토일]요일|\d{1,2}월\s*\d{1,2}일|\d{1,2}\/\d{1,2}|\d{1,2}일\s*(?:뒤|후))/;
const RULE_TIME_RE = /((?:오전|오후|아침|저녁|밤|새벽|낮|점심)\s*)?\d{1,2}시(?!간)(?:\s*(?:반|\d{1,2}분))?|\d{1,2}:\d{2}/;
const PAST_RE = /(어제|그저께|했어|했다|했음|했고|먹었|갔다\s*왔|다녀왔|끝냈|끝냄|봤어|봤다)/;

/** 시간이 있거나 오늘이 아닌 날짜가 있고, 지난 일 표현이 없을 때만 일정으로 본다 */
function ruleExtract_(text, now) {
  const s = String(text || '');
  if (PAST_RE.test(s)) return null; // "어제 7시에 운동했어"는 일정이 아님
  const dm = s.match(RULE_DATE_RE);
  const tm = s.match(RULE_TIME_RE);
  const dateText = dm ? dm[0] : '';
  const timeText = tm ? tm[0] : '';
  if (!timeText && (!dateText || dateText === '오늘')) return null;
  if (dateText && !parseDatePhrase_(dateText, now, false)) return null;
  if (timeText && !parseTimePhrase_(timeText)) return null;
  let title = s;
  if (dateText) title = title.replace(dateText, ' ');
  if (timeText) title = title.replace(timeText, ' ');
  title = title.replace(/^[\s에까지는]+|[\s에까지는]+$/g, '').replace(/^\s*(에|까지|에는)\s+/, '').replace(/\s+/g, ' ').trim();
  const it = blankItem_('일정');
  it.title = title || s;
  it.date_text = dateText;
  it.time_text = timeText;
  return it;
}

// ════════ Life.gs ════════
/**
 * 생활 기록 — 할일·구매·조사, 식단·외식, 운동, 수면, 맛집 찾기, 계획을 일정으로 바꾸기
 * 원칙: AI는 말한 표현만 뽑고, 숫자 계산·날짜 계산은 코드가. 말에 없는 숫자는 안 받는다.
 */

// ── 할일 ────────────────────────────────────────────────
function readTodoRows_() {
  const sh = sheet_(TODO_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 7).getValues().map(function (v, i) {
    return { row: i + 2, title: cleanTitle_(v[1]), due: toDateStr_(v[2]), status: String(v[3] || '').trim(), taskId: String(v[6] || '').trim() };
  });
}

// ── v0.23: Google Tasks '바미' 목록 (확인·체크는 Tasks 앱·위젯에서, 기준은 시트) ──
// 한계: 시트에서 직접 상태를 바꾸면 Tasks 쪽은 안 바뀜. 바미(말·오늘 화면)로 바꾸거나 Tasks에서 체크할 것
const TASKS_LIST = '바미';
function tasksReady_() {
  return typeof Tasks !== 'undefined' && Tasks && Tasks.Tasks ? '' : 'Tasks API 서비스가 안 켜짐';
}
function tasksListId_() {
  const props = PropertiesService.getScriptProperties();
  const saved = props.getProperty('TASKS_LIST_ID');
  if (saved) return saved;
  const lists = (Tasks.Tasklists.list({ maxResults: 100 }).items || []);
  let hit = lists.filter(function (l) { return l.title === TASKS_LIST; })[0];
  if (!hit) hit = Tasks.Tasklists.insert({ title: TASKS_LIST });
  props.setProperty('TASKS_LIST_ID', hit.id);
  return hit.id;
}
/** 반환 {id} 또는 {err} */
function taskAdd_(title, due, row) {
  const why = tasksReady_();
  if (why) return { err: why };
  const body = { title: title, notes: '바미 할일 ' + row + '행' };
  if (due) body.due = due + 'T00:00:00.000Z'; // Tasks 기한은 날짜만 씀
  let last = '';
  for (let i = 0; i < 2; i++) {
    try {
      return { id: Tasks.Tasks.insert(body, tasksListId_()).id };
    } catch (err) {
      last = String(err.message || err);
      // 저장된 목록 ID가 낡았을 수 있음: 지우고 목록을 다시 찾아서 한 번 더
      if (/not found|404|invalid/i.test(last)) PropertiesService.getScriptProperties().deleteProperty('TASKS_LIST_ID'); else break;
    }
  }
  return { err: last.slice(0, 80) };
}
/** how: '완료' → Tasks에서 체크, 그 밖(취소·정정) → Tasks에서 지움. 실패하면 이유 */
function taskClose_(id, how) {
  if (!id) return '';
  const why = tasksReady_();
  if (why) return why;
  try {
    const list = tasksListId_();
    if (how === '완료') Tasks.Tasks.patch({ status: 'completed' }, list, id);
    else Tasks.Tasks.remove(list, id);
    return '';
  } catch (err) {
    return String(err.message || err).slice(0, 60);
  }
}
/**
 * Tasks → 시트: Tasks에서 체크한 건 '완료', 지운 건 '취소', Tasks 앱에서 새로 만든 건 할일 줄로 추가.
 * 1분 안에 다시 부르면 건너뜀. 반환 바뀐 개수 (Tasks가 꺼져 있으면 0)
 */
function syncTasks_(force) {
  if (tasksReady_()) return 0;
  const cache = CacheService.getScriptCache();
  if (!force && cache.get('TASKSYNC')) return 0;
  cache.put('TASKSYNC', '1', 60);
  const list = tasksListId_();
  const items = [];
  let page = null;
  do {
    const res = Tasks.Tasks.list(list, { showCompleted: true, showHidden: true, showDeleted: true, maxResults: 100, pageToken: page || undefined });
    (res.items || []).forEach(function (t) { items.push(t); });
    page = res.nextPageToken;
  } while (page && items.length < 500);
  const rows = readTodoRows_();
  const byId = {};
  rows.forEach(function (r) { if (r.taskId) byId[r.taskId] = r; });
  const sh = sheet_(TODO_SHEET);
  let n = 0;
  items.forEach(function (t) {
    const r = byId[t.id];
    if (r) {
      if (r.status !== '열림') return;
      if (t.deleted) { sh.getRange(r.row, 4, 1, 2).setValues([['취소', ymd_(new Date())]]); n++; }
      else if (t.status === 'completed') { sh.getRange(r.row, 4, 1, 2).setValues([['완료', t.completed ? ymd_(new Date(t.completed)) : ymd_(new Date())]]); n++; }
      return;
    }
    if (t.deleted || t.status === 'completed' || !String(t.title || '').trim()) return;
    const due = t.due ? String(t.due).slice(0, 10) : '';
    addRow_(TODO_SHEET, [ymd_(new Date()), cleanTitle_(t.title), due, '열림', '', 'Tasks', t.id]);
    n++;
  });
  if (n) pageCacheClear_(new Date());
  return n;
}
/** 편집기에서 한 번: Tasks 연결 확인 (목록 만들고 지금 상태 맞추기) */
function testTasks() {
  const why = tasksReady_();
  if (why) { Logger.log('❌ ' + why + ' — 편집기 왼쪽 서비스 + → Google Tasks API 추가'); return; }
  Logger.log('목록: ' + TASKS_LIST + ' (' + tasksListId_() + ')');
  Logger.log('맞춘 개수: ' + syncTasks_(true));
}

function addTodo_(it, ctx) {
  const title = cleanTitle_(it.title || ctx.text);
  let due = '';
  if (it.date_text) {
    const d = parseDatePhrase_(it.date_text, ctx.now, false);
    if (d && d.date) due = d.date;
  }
  const dup = readTodoRows_().some(function (t) { return t.status === '열림' && squash_(t.title) === squash_(title); });
  if (dup) return { kind: '할일', memo: '이미 있음: ' + title, message: '☐ 이미 있는 할 일: ' + title };
  const row = addRow_(TODO_SHEET, [Utilities.formatDate(ctx.now, TZ, 'yyyy-MM-dd'), title, due, '열림', '', ctx.row, '']);
  const tk = taskAdd_(title, due, row);
  if (tk.id) sheet_(TODO_SHEET).getRange(row, 7).setValue(tk.id);
  const when = due ? ' (~' + prettyDate_(due) + ')' : '';
  const warn = it.date_text && !due ? ' (기한 못 읽음: ' + it.date_text + ')' : '';
  const tw = tk.err ? ' (Tasks 실패: ' + tk.err + ')' : '';
  return { kind: '할일', memo: title + when + warn + tw, message: '☐ 할 일: ' + title + when + warn + (tk.err ? '\n⚠️ Tasks에는 못 넣음: ' + tk.err : '') };
}

function doneTodo_(it, ctx) {
  const target = squash_(it.title);
  const cands = readTodoRows_().filter(function (t) {
    const s = squash_(t.title);
    return t.status === '열림' && target && s && (s.indexOf(target) >= 0 || target.indexOf(s) >= 0);
  });
  if (!cands.length) return { kind: '완료', memo: '할일 못 찾음: ' + it.title, message: '✔️ 기록함 (할 일 목록엔 ' + it.title + ' 없음)' };
  if (cands.length > 1) {
    return { kind: '완료', memo: '여러 개라 못 고름', message: '⚠️ 비슷한 할 일이 여러 개라 못 고름: ' + cands.map(function (t) { return t.title; }).join(', ') };
  }
  sheet_(TODO_SHEET).getRange(cands[0].row, 4, 1, 2).setValues([['완료', Utilities.formatDate(ctx.now, TZ, 'yyyy-MM-dd')]]);
  const terr = taskClose_(cands[0].taskId, '완료');
  return { kind: '완료', memo: cands[0].title + (terr ? ' (Tasks 실패: ' + terr + ')' : ''), message: '✔️ 완료: ' + cands[0].title };
}


// ── 구매 목록 ───────────────────────────────────────────
function readPurchaseRows_() {
  const sh = sheet_(PURCHASE_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 5).getValues().map(function (v, i) {
    return { row: i + 2, item: cleanTitle_(v[1]), status: String(v[3] || '').trim() };
  });
}

function addPurchase_(it, ctx) {
  const item = cleanTitle_(it.title);
  if (!item) return { kind: '구매', memo: '품목 없음', message: '' };
  const dup = readPurchaseRows_().some(function (p) { return p.status === '살것' && squash_(p.item) === squash_(item); });
  if (!dup) addRow_(PURCHASE_SHEET, [ymd_(ctx.now), item, cleanTitle_(it.detail), '살것', ctx.row]);
  return { kind: '구매', memo: item + (dup ? ' (이미 있음)' : ''), message: '🛒 ' + item + (dup ? '(이미 있음)' : '') };
}

/** 같은 입력의 구매 줄을 한 줄로: "🛒 구매 목록: a, b, c" */
function mergePurchaseLines_(lines) {
  const items = lines.filter(function (l) { return /^🛒 /.test(l); }).map(function (l) { return l.slice(3); });
  if (items.length < 2) return lines;
  const rest = lines.filter(function (l) { return !/^🛒 /.test(l); });
  return ['🛒 구매 목록: ' + items.join(', ')].concat(rest);
}

// ── 조사 (서버는 웹 검색을 안 함 → 할 일로 남겨서 Claude 채팅에서 이어받음) ──
function addResearch_(it, ctx) {
  const title = cleanTitle_(it.title || it.detail || ctx.text);
  // 추천해 달라는 말은 조사(할 일)로 남기지 않음
  if (RECO_ASK_RE.test(title) || RECO_ASK_RE.test(it.detail || '')) {
    const r = blankItem_('추천요청');
    r.domain = FOOD_WORD_RE.test(title + ' ' + ctx.text) ? '음식' : '기타';
    r.date_text = it.date_text; r.title = title;
    return recommend_(r, ctx);
  }
  const r = addTodo_({ title: '조사: ' + title, date_text: it.date_text }, ctx);
  return { kind: '조사', memo: r.memo, message: '🔍 조사할 것으로 남김: ' + title + ' (Claude한테 "조사할 거 해줘"라고 하면 이어서 함)' };
}

// ── 앞으로 할 식사·운동·잠·공부 → 일정 또는 할 일 ─────────────
/** "저녁은 닭가슴살 먹을 거야", "1시에 잘 거야" 같은 계획은 기록이 아니라 일정으로 */
function planToEvent_(it, ctx) {
  if (it.kind === '식단' || it.kind === '외식') return planMeal_(it, ctx);
  const ev = blankItem_('일정');
  ev.date_text = it.date_text;
  ev.time_text = it.time_text;
  if (it.kind === '수면') {
    // "1시에 자서 7시에 일어날 거야" → 취침 01:00~07:00
    ev.title = '취침';
    const bed = it.bed_text ? sleepTime_(it.bed_text, true) : '';
    const wake = it.wake_text ? sleepTime_(it.wake_text, false) : '';
    ev.time_text = bed || it.bed_text || it.time_text;
    if (wake) { ev.end_time_text = wake; ev.title = '취침 (' + wake + ' 기상)'; }
  } else if (it.kind === '운동') {
    ev.title = it.title || '운동';
    ev.place = it.place;
    ev.duration_text = it.duration_text;
    ev.detail = it.detail;
  } else if (it.kind === '공부') {
    ev.title = [it.subject, it.course, it.lecture, it.unit].filter(String).join(' ') || '공부';
  } else {
    ev.title = it.title;
  }
  if (!ev.time_text) {
    // 시간 없는 식사 계획은 일정으로 만들 만한 게 아님: 기록만
    if (it.kind === '식단' || it.kind === '외식') {
      return { kind: it.kind, memo: '계획(식단 미기록): ' + ev.title, message: '🍚 먹을 계획이라 식단엔 안 넣음: ' + ev.title };
    }
    if (!ev.date_text) return addTodo_({ title: ev.title, date_text: '' }, ctx);
  }
  return addEvent_(ev, ctx);
}


/**
 * 먹을 계획. "양평에서 국밥" (지역+메뉴) → 우리DB 식당 후보(평점·휴무·차 시간) + 메뉴 칼로리 추정,
 * 시간을 말했으면 일정까지. 시간이 없으면 일정은 안 만들고 물어봄 (식단엔 안 넣음)
 */
function planMeal_(it, ctx) {
  const menu = cleanTitle_(it.menu || it.food || '');
  let area = cleanTitle_(it.area || '');
  let store = cleanTitle_(it.place || '');
  if (!area && store && !PLACE_STORE_RE.test(store) && areaPoint_(store)) { area = store; store = ''; } // "양평"은 가게가 아니라 지역
  const title = [it.meal || '식사', menu].filter(String).join(' ') || '식사';
  const lines = [];
  let out = {};
  if (it.time_text) {
    const ev = blankItem_('일정');
    ev.title = title; ev.date_text = it.date_text; ev.time_text = it.time_text; ev.place = store || area;
    const r = addEvent_(ev, ctx);
    lines.push(r.message);
  } else {
    lines.push('🍽 ' + title + (store || area ? ' @' + (store || area) : '') + ': 몇 시에 먹을지 말해주면 일정으로 넣을게 (식단엔 아직 안 넣음)');
  }
  if (area && menu) {
    const f = blankItem_('맛집찾기');
    f.area = area; f.menu = menu; f.date_text = it.date_text;
    f.minRating = RECO_MIN_RATING;
    try {
      out = findRestaurants_(f, ctx) || {};
      if (out.message) lines.push(out.message);
    } catch (err) { lines.push('⚠️ 식당 후보를 못 찾음: ' + String(err.message || err).slice(0, 40)); }
  }
  const k = menu ? menuKcal_(menu) : '';
  if (k) lines.push(k);
  return Object.assign({}, out, { kind: '외식', memo: '계획: ' + title + (store || area ? ' @' + (store || area) : '') + (out.memo ? ' / ' + out.memo : ''), message: lines.join('\n') });
}

const PLACE_STORE_RE = /(점|지점|본점|역점|식당|카페|집|관|옥|당|가든|회관|국밥|분식|치킨|피자|버거)$/;

/** 메뉴 1인분 칼로리 추정 (식품DB, AI 안 씀). 못 찾으면 '' */
function menuKcal_(menu) {
  const k = menuKcalNum_(menu);
  if (!k) return '';
  return k.serving ? '🔥 ' + menu + ' 1인분 약 ' + k.kcal + 'kcal (식품DB "' + k.name + '" 기준, 추정)'
    : '🔥 ' + menu + ' ' + k.basis + '당 ' + k.kcal + 'kcal (식품DB "' + k.name + '", 1인분 양은 모름)';
}
/** 반환 {kcal, protein, serving(1인분이면 true), basis, name} 또는 null. protein은 DB에 없으면 null */
function menuKcalNum_(menu) {
  try {
    const found = foodCandidates_(SpreadsheetApp.openById(FOODDB_ID), menu);
    const c = found.codePick || (found.ranked[0] && found.ranked[0].c) || null;
    if (!c || !(c.kcal > 0)) return null;
    const f = c.serving && c.basis && c.servingUnit === c.unit ? c.serving / c.basis : 0;
    const pro = Number(c.protein);
    return { kcal: Math.round(f ? c.kcal * f : c.kcal), protein: pro > 0 ? Math.round(f ? pro * f : pro) : null, serving: !!f, basis: c.basis + c.unit, name: c.name };
  } catch (err) { return null; }
}

// ── 식단·외식 ───────────────────────────────────────────
/** 말에 없는 숫자가 들어갔는지 (AI가 양을 지어냈는지) */
function inventedNumber_(part, rawText) {
  const nums = function (s) { return String(s || '').match(/\d+(?:\.\d+)?/g) || []; };
  const raw = nums(rawText);
  return nums(part).some(function (n) { return raw.indexOf(n) < 0; });
}

function logDiet_(it, ctx) {
  if (!it.food) return { kind: '식단', memo: '음식 없음', message: '⚠️ 먹은 음식을 못 읽음' };
  if (inventedNumber_(it.food, ctx.text)) return { kind: '식단', memo: 'AI가 숫자를 지어냄: ' + it.food, message: '⚠️ 식단 양이 이상해서 안 넣음 (' + it.food + ')' };
  const d = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, true) : null;
  const r = logDietFromAi_({ date: d && d.date ? d.date : '', meal: PARSER_MEALS[it.meal] || '', food: it.food }, it.food, ctx.now);
  return { kind: '식단', memo: r.memo, message: '🍚 ' + r.message, diet: r.card || null };
}

function logEatOut_(it, ctx) {
  const d = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, true) : null;
  const date = d && d.date ? d.date : ymd_(ctx.now);
  const meal = PARSER_MEALS[it.meal] || mealByHour_(Number(Utilities.formatDate(ctx.now, TZ, 'H')));
  const place = cleanTitle_(it.place);
  const lines = [];

  // 맛집DB에서 가게 찾기 (읽기만)
  let hit = null, dbNote = '';
  if (place) {
    try {
      hit = matchRestaurant_(place, ctx.loc);
      dbNote = hit ? hit.id : '맛집DB에 없음';
    } catch (err) {
      dbNote = '맛집DB 못 읽음';
    }
  }
  addRow_(EATOUT_SHEET, [date, meal, place, hit ? hit.id : '', hit ? hit.name : '', it.food, ctx.row]);
  lines.push('🍽 외식: ' + (place || '가게 이름 없음') + (hit ? ' (맛집DB ' + hit.id + ')' : place ? ' (' + dbNote + ')' : ''));

  if (MATJIP_WRITE_VISITS && hit) {
    SpreadsheetApp.openById(MATJIP_ID).getSheetByName(MATJIP_VISIT_SHEET)
      .appendRow([date, hit.id, hit.name, '', '방문', '', '바미: ' + (it.food || '')]);
  }

  // 먹은 메뉴가 있으면 식단에도
  if (it.food) {
    const diet = logDiet_({ food: it.food, meal: meal, date_text: it.date_text }, ctx);
    lines.push(diet.message);
  }
  return { kind: '외식', memo: place + (hit ? ' ' + hit.id : '') + (it.food ? ' / ' + it.food : ''), message: lines.join('\n') };
}



// ── 운동 ────────────────────────────────────────────────
/** "1시간 30분", "1시간반", "40분" → 분 */
function parseDuration_(s) {
  s = String(s || '').replace(/\s+/g, '');
  if (!s) return '';
  let min = 0, found = false;
  let m = s.match(/(\d+(?:\.\d+)?)시간(반)?/);
  if (m) { min += Number(m[1]) * 60 + (m[2] ? 30 : 0); found = true; }
  m = s.match(/(\d+)분/);
  if (m) { min += Number(m[1]); found = true; }
  return found ? Math.round(min) : '';
}

function logWorkout_(it, ctx) {
  const d = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, true) : null;
  const date = d && d.date ? d.date : ymd_(ctx.now);
  const kind = cleanTitle_(it.title) || '운동';
  const detail = inventedNumber_(it.detail, ctx.text) ? '' : cleanTitle_(it.detail);
  const minutes = inventedNumber_(it.duration_text, ctx.text) ? '' : parseDuration_(it.duration_text);
  addRow_(WORKOUT_SHEET, [date, kind, detail, minutes, ctx.row]);
  const parts = [kind];
  if (detail) parts.push(detail);
  if (minutes) parts.push(minutes + '분');
  return { kind: '운동', memo: parts.join(' / '), message: '💪 운동: ' + parts.join(', ') + (date !== ymd_(ctx.now) ? ' (' + prettyDate_(date) + ')' : '') };
}


// ── 수면 ────────────────────────────────────────────────
/** 잠·기상 시각: 오전/오후를 안 말하면 잠은 6~11시 → 밤, 기상은 아침으로 본다 */
function sleepTime_(phrase, isBed) {
  let s = String(phrase || '').replace(/\s+/g, '').replace(/(에|쯤)$/g, '');
  s = s.replace(/^(?:어제|어젯밤|그제|오늘|오늘밤|간밤|새벽|아침|밤|저녁|오전|오후)+/, ''); // "어제1시" → "1시"
  const m = s.match(/^(\d{1,2})시(반|(\d{1,2})분)?$/);
  if (!m) return parseTimePhrase_(s);
  let h = +m[1];
  const min = m[2] === '반' ? 30 : (m[3] ? +m[3] : 0);
  if (h > 24 || min > 59) return '';
  if (isBed) h = h >= 6 && h <= 11 ? h + 12 : (h === 12 || h === 24 ? 0 : h);
  else h = h === 24 ? 0 : h;
  return hm_(h, min);
}

function logSleep_(it, ctx) {
  const bed = sleepTime_(it.bed_text, true);
  const wake = sleepTime_(it.wake_text, false);
  if (!bed && !wake) return { kind: '수면', memo: '시각 못 읽음', message: '⚠️ 잔 시간·일어난 시간을 못 읽음' };
  // 날짜 = 일어난 날. "어제 11시에 자서" 처럼 밤에 잔 날을 말하면 다음 날이 기상일
  let date = ymd_(ctx.now);
  if (it.date_text) {
    const d = parseDatePhrase_(it.date_text, ctx.now, true);
    if (d && d.date) {
      // 잔 날을 말하면 기상일은 다음 날: "어제 11시에 자서"·"어제 1시에 자서 8시에 일어남" (오늘 아침 기상)
      const nextDay = bed && (bed >= '12:00' || (wake && /어제|어젯밤|그제|간밤/.test(it.date_text + ' ' + it.bed_text)));
      date = nextDay ? ymd_(addDays_(parseYmdKst_(d.date), 1)) : d.date;
    }
  }
  let hours = '';
  if (bed && wake) {
    const mins = ((+wake.slice(0, 2) * 60 + +wake.slice(3)) - (+bed.slice(0, 2) * 60 + +bed.slice(3)) + 1440) % 1440;
    hours = Math.round(mins / 6) / 10;
  }
  const cond = cleanTitle_(it.detail);
  addRow_(SLEEP_SHEET, [date, bed, wake, hours, cond, ctx.row]);
  const parts = [];
  if (bed) parts.push(bed + ' 잠');
  if (wake) parts.push(wake + ' 기상');
  if (hours !== '') parts.push(hours + '시간');
  if (cond) parts.push(cond);
  return { kind: '수면', memo: parts.join(' / '), message: '😴 수면: ' + parts.join(', ') };
}


// ── 맛집DB (읽기 전용) ──────────────────────────────────
function loadMatjip_() {
  const sh = SpreadsheetApp.openById(MATJIP_ID).getSheetByName(MATJIP_SHEET);
  const last = sh.getLastRow(), cols = sh.getLastColumn();
  if (last < 2) return [];
  const vals = sh.getRange(1, 1, last, cols).getValues();
  const head = vals[0].map(function (h) { return String(h).trim(); });
  const col = function (name) { return head.indexOf(name); };
  const get = function (r, name) { const i = col(name); return i < 0 ? '' : String(r[i] === null || r[i] === undefined ? '' : r[i]).trim(); };
  return vals.slice(1).filter(function (r) { return get(r, '이름'); }).map(function (r) {
    const lat = Number(get(r, '위도')), lng = Number(get(r, '경도'));
    return {
      id: get(r, '식당ID'), name: get(r, '이름'), branch: get(r, '지점'),
      sigun: get(r, '시군'), dong: get(r, '동네'), addr: get(r, '주소'),
      kakao: get(r, '카카오맵'), naver: get(r, '네이버지도'),
      region: ['권역', '시군', '동네', '근처키워드', '가까운역', '주소'].map(function (k) { return get(r, k); }).join(' '),
      menuText: ['음식문화', '업종', '메뉴태그', '메뉴'].map(function (k) { return get(r, k); }).join(' '),
      tag: get(r, '메뉴태그') || get(r, '업종') || get(r, '음식문화'),
      lat: lat && isFinite(lat) ? lat : null, lng: lng && isFinite(lng) ? lng : null,
      status: get(r, '영업상태'), closed: get(r, '정기휴무'), rating: Number(get(r, '주평점')) || 0,
      gRating: Number(get(r, '구글평점')) || 0, parking: get(r, '식당주차'),
    };
  });
}

function distKm_(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 12742 * Math.asin(Math.sqrt(h));
}

/** 말한 가게 이름 → 맛집DB 식당 하나 (여러 곳이면 가까운 곳, 위치가 없으면 이름이 정확히 같은 곳) */
function matchRestaurant_(place, loc) {
  const p = squash_(place);
  const rows = loadMatjip_().filter(function (r) {
    const n = squash_(r.name);
    return n && (n === p || n.indexOf(p) >= 0 || p.indexOf(n) >= 0);
  });
  if (!rows.length) return null;
  if (rows.length === 1) return rows[0];
  if (loc) {
    const withPos = rows.filter(function (r) { return r.lat; });
    if (withPos.length) return withPos.sort(function (a, b) { return distKm_(loc, a) - distKm_(loc, b); })[0];
  }
  const exact = rows.filter(function (r) { return squash_(r.name) === p; });
  return exact.length === 1 ? exact[0] : null;
}

/**
 * 지역 이름 → 좌표 (Apps Script 기본 지도 기능, 키 없음). 결과는 저장해서 다시 안 물어봄.
 * "교대" 처럼 짧으면 "교대역"부터 시도. 한국 밖 좌표는 버림.
 */
function geocodeArea_(area) {
  const a = String(area || '').replace(/\s*(근처|쪽|주변|부근|인근)$/g, '').trim();
  if (!a) return null;
  const key = 'GEO_' + hash_(a);
  const saved = prop_(key);
  if (saved) { try { return JSON.parse(saved); } catch (err) { /* 다시 찾음 */ } }
  const tries = /(역|동|구|시|로|길)$/.test(a) ? [a] : [a + '역', a];
  for (let i = 0; i < tries.length; i++) {
    let res = null;
    try { res = Maps.newGeocoder().setRegion('kr').setLanguage('ko').geocode(tries[i]); } catch (err) { return null; }
    const r = res && res.status === 'OK' && res.results && res.results[0];
    if (!r) continue;
    const g = { lat: Number(r.geometry.location.lat), lng: Number(r.geometry.location.lng), label: tries[i] };
    if (!(g.lat > 33 && g.lat < 39 && g.lng > 124 && g.lng < 132)) continue;
    PropertiesService.getScriptProperties().setProperty(key, JSON.stringify(g));
    return g;
  }
  return null;
}

/**
 * 지역 이름(동·읍·면·시·군·구·역, "동탄", "양평")이면 그 중심 좌표, 가게·건물이면 null.
 * 구글 지오코더 결과 종류가 행정구역·동네·역일 때만 지역으로 봄. 결과는 스크립트 속성에 저장 (가게는 'x')
 */
function areaPoint_(word) {
  const a = String(word || '').replace(/\s+/g, '');
  if (!/^[가-힣]{2,8}$/.test(a)) return null;
  const key = 'AREA_' + hash_(a);
  const saved = prop_(key);
  if (saved === 'x') return null;
  if (saved) { try { return JSON.parse(saved); } catch (err) { /* 다시 찾음 */ } }
  let res = null;
  try { res = Maps.newGeocoder().setRegion('kr').setLanguage('ko').geocode(a); } catch (err) { return null; }
  const r = res && res.status === 'OK' && res.results && res.results[0];
  const types = r ? (r.types || []).join(',') : '';
  const isArea = /(locality|sublocality|administrative_area|neighborhood|political|transit_station|train_station|subway_station)/.test(types) && !/(establishment|point_of_interest|store|food)/.test(types);
  const g = isArea ? { lat: Number(r.geometry.location.lat), lng: Number(r.geometry.location.lng), label: a } : null;
  const ok = g && g.lat > 33 && g.lat < 39 && g.lng > 124 && g.lng < 132;
  if (r || !res) PropertiesService.getScriptProperties().setProperty(key, ok ? JSON.stringify(g) : 'x');
  return ok ? g : null;
}

const MATJIP_RADIUS_STEPS = [1, 2, 3];   // km. 가까운 데 없으면 넓혀감
const MATJIP_NEAREST_IF_NONE = 3;        // 3km 안에도 없으면 가장 가까운 몇 곳
const MATJIP_NEAREST_MAX_KM = 10;
const MATJIP_ENRICH = 10;                // 차 시간을 재 볼 후보 수 (가까운 순 앞에서부터)
const WALK_MAX_KM = 5;                   // 이 안이면 도보 시간도 보여줌
const WALK_KMH = 4.5, WALK_DETOUR = 1.3; // 도보 추정: 직선거리 × 1.3 ÷ 시속 4.5km (카카오 API에 도보 길찾기가 없어서 추정)
const KAKAO_DAY = 200;                   // 바미의 카카오 호출 하루 상한 (맛집사이트와 키·무료 한도를 같이 씀)
const PARK_NEAR_KM = 0.5;        // 그래도 이보다 멀면 '없음'

/** "20km 이내" 처럼 말한 거리(km). 없으면 0 */
function radiusKmOf_(text) {
  const t = String(text || '');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:km|킬로)/i);
  if (m) { const v = Number(m[1]); return v > 0 && v <= 200 ? v : 0; }
  const mm = t.match(/(\d+(?:\.\d+)?)\s*(?:m|미터)(?![a-z])/i);   // "500m", "300미터"
  const v = mm ? Number(mm[1]) / 1000 : 0;
  return v >= 0.05 && v <= 200 ? v : 0;
}

/**
 * 좌표 → 그 곳의 주소 글자 ("경기도 화성시 반송동 …"). 좌표 없는 식당을 시군·동네 글자로 찾을 때 씀.
 * 소수점 둘째 자리(약 1km)로 묶어 저장해서 같은 동네는 다시 안 물어봄. 실패하면 ''.
 */
function regionTextOf_(pt) {
  if (!pt || !isFinite(pt.lat) || !isFinite(pt.lng)) return '';
  const key = 'REV_' + pt.lat.toFixed(2) + '_' + pt.lng.toFixed(2);
  const saved = prop_(key);
  if (saved) return saved;
  let text = '';
  try {
    const res = Maps.newGeocoder().setRegion('kr').setLanguage('ko').reverseGeocode(pt.lat, pt.lng);
    if (res && res.status === 'OK' && res.results) {
      text = res.results.slice(0, 6).map(function (x) { return x.formatted_address || ''; }).join(' ');
    }
  } catch (err) { text = ''; }
  if (text) PropertiesService.getScriptProperties().setProperty(key, text);
  return text;
}

/** 좌표가 없는 식당이 이 주소 글자와 맞는지: 동네가 같으면 2, 시군만 같으면 1, 아니면 0 */
function regionMatchLevel_(r, regionText) {
  const tokens = String(regionText || '').split(/[\s,]+/).filter(function (x) { return x; });
  if (!tokens.length) return 0;
  // 낱말 단위로 비교 ('송동'이 '반송동' 안에 들어 있다고 같은 동네로 치지 않게)
  const hasWord = function (w) { return w && tokens.indexOf(w) >= 0; };
  const sigunOk = !!r.sigun && (hasWord(r.sigun) || hasWord(r.sigun + '시') || hasWord(r.sigun + '군'));
  const dong = String(r.dong || '').split(/\s+/)[0];
  if (dong && hasWord(dong) && (!r.sigun || sigunOk)) return 2;
  if (sigunOk) return 1;
  return 0;
}

function findRestaurants_(it, ctx) {
  const areaRaw = String(it.area || '').trim();
  const area = squash_(areaRaw).replace(/(역|근처|쪽|주변)$/g, '');
  const menu = squash_(it.menu);
  const loc = ctx.loc;
  if (!area && !loc) return { kind: '맛집찾기', memo: '위치 없음', message: '⚠️ 어디 근처인지 몰라서 못 찾음 (지역을 말하거나 위치를 켜줘)' };

  // 기준점: 지역을 말했으면 그 지역 좌표, 아니면 지금 위치
  const geo = area ? geocodeArea_(areaRaw) : null;
  const center = geo || (area ? null : loc);

  // "내일" 같은 날짜를 말했으면 그날 요일로 휴무를 거름
  const pd = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, false) : null;
  const onDate = pd && pd.date ? pd.date : '';
  const dow = onDate ? DAYS[new Date(onDate + 'T00:00:00Z').getUTCDay()] : dowOf_(ctx.now);
  const dayWord = onDate && onDate !== ymd_(ctx.now) ? prettyDate_(onDate) : '오늘';
  let closedToday = 0;
  let rows = loadMatjip_().filter(function (r) {
    if (/폐업/.test(r.status)) return false;
    if (menu && squash_(r.menuText).indexOf(menu) < 0) return false;
    const c = r.closed.replace(/\s/g, '');
    if (c && c !== '없음' && c.indexOf(dow) >= 0) { closedToday++; return false; }
    return true;
  });

  const label = [areaRaw || (loc ? '현재 위치' : ''), it.menu].filter(function (x) { return x; }).join(' ');
  const wantKm = radiusKmOf_(ctx.text);
  const maxKm = Math.max(MATJIP_NEAREST_MAX_KM, wantKm);
  let picked = [], how = '';
  if (center) {
    rows.forEach(function (r) { r.dist = r.lat ? distKm_(center, r) : null; });
    const withPos = rows.filter(function (r) { return r.dist !== null; }).sort(function (a, b) { return a.dist - b.dist; });
    let far = [];
    if (wantKm) {
      // 거리를 말했으면 그 안에서 가까운 순
      picked = withPos.filter(function (r) { return r.dist <= wantKm; });
      if (picked.length) how = wantKm + 'km 안 ' + picked.length + '곳';
    } else {
      // 1km → 2km → 3km, 그래도 없으면 가장 가까운 곳
      for (let i = 0; i < MATJIP_RADIUS_STEPS.length && !picked.length; i++) {
        picked = withPos.filter(function (r) { return r.dist <= MATJIP_RADIUS_STEPS[i]; });
        if (picked.length) how = MATJIP_RADIUS_STEPS[i] + 'km 안 ' + picked.length + '곳';
      }
      if (!picked.length && withPos.length) {
        far = withPos.filter(function (r) { return r.dist <= maxKm; }).slice(0, MATJIP_NEAREST_IF_NONE);
        if (far.length) how = MATJIP_RADIUS_STEPS[MATJIP_RADIUS_STEPS.length - 1] + 'km 안엔 없음 → 가장 가까운 ' + far.length + '곳';
      }
    }
    // 좌표가 비어 있는 식당은 기준점의 주소 글자(시군·동네)로 찾음. 동네가 같은 곳 먼저, 시군만 같은 곳은 그다음
    const regionText = (geo ? regionTextOf_(geo) : regionTextOf_(center)) + ' ' + areaRaw;
    const byText = rows.filter(function (r) { return !r.lat; }).map(function (r) {
      r.level = regionMatchLevel_(r, regionText);
      if (!r.level && area && squash_(r.region + ' ' + r.name).indexOf(area) >= 0) r.level = 2; // 말한 지역 이름이 그대로 들어 있으면
      return r;
    }).filter(function (r) { return r.level > 0; })
      .sort(function (a, b) { return b.level - a.level || b.rating - a.rating; });
    byText.forEach(function (r) { r.dist = null; r.where = [r.sigun, r.dong].filter(function (x) { return x; }).join(' '); });
    const near = picked.length ? picked : [];
    picked = near.concat(byText.filter(function (r) { return r.level === 2; }), far, byText.filter(function (r) { return r.level === 1; }));
    if (byText.length) how = (how ? how + ' + ' : '') + '좌표 없는 ' + byText.length + '곳은 지역 이름으로';
    if (!how && picked.length) how = picked.length + '곳';
  } else {
    // 좌표를 못 구하면 예전처럼 글자로
    picked = rows.filter(function (r) { return squash_(r.region + ' ' + r.name).indexOf(area) >= 0; })
      .sort(function (a, b) { return b.rating - a.rating; });
    picked.forEach(function (r) { r.dist = null; r.where = [r.sigun, r.dong].filter(function (x) { return x; }).join(' '); });
    if (picked.length) how = '지역 이름으로 ' + picked.length + '곳';
  }

  if (it.minRating) picked = picked.filter(function (r) { return !r.rating || r.rating >= it.minRating; });
  if (!picked.length) {
    return { kind: '맛집찾기', memo: label + ' 0곳', message: '🍴 ' + label + ': 우리DB에 맞는 곳 없음' + (center ? ' (' + (wantKm || MATJIP_NEAREST_MAX_KM) + 'km 안)' : '') + (closedToday ? ' (' + dayWord + ' 휴무 ' + closedToday + '곳 제외)' : '') };
  }
  // 차·도보 시간은 '지금 내 위치'에서 찾을 때만 (지역 이름 기준점에서 재면 내 이동시간이 아님). 다른 날 추천은 지금 교통이 의미 없어서 도보만
  const fromMe = !!(center && !geo && loc);
  const shown = fromMe ? enrichPlaces_(picked.slice(0, MATJIP_ENRICH), center, !(onDate && onDate !== ymd_(ctx.now))).slice(0, MATJIP_TOP) : picked.slice(0, MATJIP_TOP);
  if (!fromMe) { try { addParkingLots_(shown); } catch (err) { /* 생략 */ } }
  const top = shown.map(function (r) {
    const bits = [r.name + (r.branch && r.branch !== '단일' ? ' ' + r.branch : '')];
    if (r.tag) bits.push(r.tag);
    if (r.dist !== null && r.dist !== undefined) bits.push(r.dist < 1 ? Math.round(r.dist * 1000) + 'm' : r.dist.toFixed(1) + 'km');
    else if (r.where) bits.push(r.where);
    moveBits_(r).forEach(function (b) { bits.push(b); });
    if (r.rating) bits.push('★' + r.rating);
    return '· ' + bits.join(' · ');
  });
  // 카드 화면용: 이름·종류·거리·평점 + 지도 링크
  const cardRows = shown.map(function (r) {
    const meta = [];
    if (r.tag) meta.push(r.tag);
    if (r.dist !== null && r.dist !== undefined) meta.push(r.dist < 1 ? Math.round(r.dist * 1000) + 'm' : r.dist.toFixed(1) + 'km');
    else if (r.where) meta.push(r.where);
    moveBits_(r).forEach(function (b) { meta.push(b); });
    if (r.parking && !/^(없음|불가|-)$/.test(r.parking)) meta.push('주차 ' + r.parking.slice(0, 12));
    if (r.lot) meta.push('공영 ' + r.lot);
    return { name: r.name + (r.branch && r.branch !== '단일' ? ' ' + r.branch : ''), meta: meta, rating: r.rating || 0, links: mapLinks_(r) };
  });
  return {
    kind: '맛집찾기', memo: label + ' ' + how, rows: cardRows, list: shown,
    message: '🍴 ' + label + (onDate && dayWord !== '오늘' ? ' · ' + dayWord : '') + ' (우리DB ' + how + (closedToday ? ', ' + dayWord + ' 휴무 ' + closedToday + '곳 제외' : '') + ')\n' + top.join('\n'),
  };
}

/** 식당 하나의 지도 링크. DB에 링크가 있으면 그것, 없으면 검색 주소. 좌표가 있으면 길찾기 */
function mapLinks_(r) {
  const q = encodeURIComponent(r.name + (r.branch && r.branch !== '단일' ? ' ' + r.branch : ''));
  const https = function (u) { return /^https:\/\//.test(String(u || '')); };
  const links = [];
  if (r.lat) links.push({ t: '길찾기', u: 'https://map.kakao.com/link/to/' + q + ',' + r.lat + ',' + r.lng });
  links.push({ t: '카카오맵', u: https(r.kakao) ? r.kakao : 'https://map.kakao.com/link/search/' + q });
  links.push({ t: '네이버', u: https(r.naver) ? r.naver : 'https://map.naver.com/p/search/' + q });
  return links;
}


// ── v0.20: 규칙 먼저 (AI 안 부르는 입력) ───────────────────
/** AI 없이 처리한 입력도 사용량 탭에 남김 → 규칙이 얼마나 처리하는지 비율을 봄 */
function logRuleUse_() {
  try { addRow_(USAGE_SHEET, [Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), '규칙', 0, 0, 0]); } catch (err) { /* 무시 */ }
}

/** 오프라인 대기열이 같은 입력을 또 보냈는지: 기록 탭 최근 500줄의 요청ID 칸 */
function ridSeen_(sh, rid) {
  const last = sh.getLastRow();
  if (last < 2 || sh.getLastColumn() < 6) return false;
  const n = Math.min(500, last - 1);
  return sh.getRange(last - n + 1, 6, n, 1).getValues().some(function (v) { return String(v[0]) === rid; });
}

const MULTI_RE = /[,\n\/]|그리고|하고\s|갔다가|다음에\s|하면서|가면서|해주고/;

/** "ㅇㅇ", "ㅋㅋ", "엥" 같은 맞장구 → 기록만 */
const SHORT_ACK_RE = /^(ㅇㅇ+|ㅇㅋ|ㅋ+|ㅎ+|ㄱㄱ|ㄴㄴ|엥|헐|응|웅|ㅇ|네|넵|넹|예|그래|오케이|ok|okay|굿|좋아|고마워|감사|ㄳ|ㄱㅅ)[\s.!~?ㅋㅎ]*$/i;
function fastShort_(text) {
  return SHORT_ACK_RE.test(String(text || '').trim()) ? [] : null;
}

/** "내 주변 500m 맛집 검색", "주변 맛집" → 지금 위치 기준 맛집찾기. 지역 이름이 있으면(교대 근처) AI로 */
const FIND_PLACE_RE = /(맛집|식당|밥집|카페|술집|횟집|고깃집)/;
const FIND_HERE_RE = /^(?:지금\s*)?(?:내\s*)?(?:위치\s*)?(?:주변|근처|여기|이\s*근방)|내\s*위치/;
function fastFind_(text) {
  const t = String(text || '').trim();
  if (MULTI_RE.test(t) || !FIND_PLACE_RE.test(t) || !FIND_HERE_RE.test(t)) return null;
  if (/(시트|db|사이트|트래커|데이터|탭|파일|추천|뭐\s*먹|먹을|가봤|갔다|다녀|먹었)/i.test(t)) return null;
  const it = blankItem_('맛집찾기');
  if (/카페/.test(t) && !/(맛집|식당|밥집)/.test(t)) it.menu = '카페';
  return [it];
}

/** "내일 먹을 메뉴 추천좀", "뭐 먹을까" → 음식 추천. 다른 곳 이름이 있거나 여러 가지 말이 섞이면 AI로 */
const RECO_ASK_RE = /(추천\s*(?:좀|해|부탁|할래|\?|$)|뭐\s*먹(?:을까|지|냐|어|을지)|메뉴\s*추천|골라\s*줘)/;
const FOOD_WORD_RE = /(먹|메뉴|밥|식당|맛집|음식|점심|저녁|아침|야식|간식|배고)/;
function fastRecommend_(text) {
  const t = String(text || '').trim();
  if (MULTI_RE.test(t) || !RECO_ASK_RE.test(t) || !FOOD_WORD_RE.test(t)) return null;
  if (/(추천해\s*준|추천\s*받은|추천\s*받아서|넣자|기능|하진|했|었)/.test(t)) return null;
  if (/[가-힣]{2,}(?:에서|역|쪽|근처)(?![가-힣])/.test(t.replace(/어디서/g, ''))) return null; // 지역을 말함 → AI가 area를 뽑게
  const it = blankItem_('추천요청');
  it.domain = '음식';
  it.title = cleanTitle_(t);
  const dm = t.match(RULE_DATE_RE);
  if (dm) it.date_text = dm[0];
  return [it];
}

/** 추천요청: 음식은 우리DB 후보(위치·날짜 휴무 반영) + 오늘이면 남은 칼로리. 다른 분야는 아직 없어서 기록만 (할 일로 안 남김) */
const RECO_MIN_RATING = 3.5; // 추천은 이 평점 미만 제외 (평점 없는 곳은 유지)
function recommend_(it, ctx) {
  const domain = RECO_DOMAINS.indexOf(it.domain) >= 0 ? it.domain : (FOOD_WORD_RE.test(ctx.text) ? '음식' : '기타');
  if (domain !== '음식') {
    return { kind: '추천요청', memo: '추천요청:' + domain + ' ' + cleanTitle_(it.title || '').slice(0, 30), message: '💬 ' + domain + ' 추천은 아직 없어요 (지금은 음식만). 기록만 해 둠' };
  }
  const f = blankItem_('맛집찾기');
  f.area = it.area; f.menu = it.menu; f.date_text = it.date_text;
  f.minRating = RECO_MIN_RATING;
  const r = findRestaurants_(f, ctx);
  r.kind = '추천요청';
  r.memo = '음식 추천: ' + (r.memo || '');
  r.message = String(r.message || '').replace(/^🍴 /, '🍽 추천 후보 · ');
  const pd = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, false) : null;
  if (!pd || !pd.date || pd.date === ymd_(ctx.now)) {
    const k = recoKcalLine_(ctx);
    if (k) r.message += '\n' + k;
  }
  return r;
}

function recoKcalLine_(ctx) {
  try {
    const date = ymd_(ctx.now), d = dietToday_(date);
    if (!d.ok) return '';
    const b = bodyModel_(date, d), t = b && b.target;
    if (!t) return '';
    const left = t.kcal - d.kcal;
    return left >= 0 ? '남은 칼로리 ' + left.toLocaleString() + 'kcal' : '오늘 ' + Math.abs(left).toLocaleString() + 'kcal 넘음';
  } catch (err) {
    return '';
  }
}


// ── v0.21: 카카오 (차 시간·장소 찾기) + 공영주차장 ─────────────
/** 카카오 호출 하루 상한. 넘거나 키가 없으면 null → 부르는 쪽이 카카오 없이 진행 */
let KAKAO_WHY = '';   // 마지막 카카오 실패 이유 (기록 메모용)
function kakaoKey_(n) {
  const key = prop_('KAKAO_KEY');
  if (!key) { KAKAO_WHY = 'KAKAO_KEY 없음'; return null; }
  const c = CacheService.getScriptCache(), k = 'BKAKAO_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
  const used = Number(c.get(k) || 0);
  if (used + (n || 1) > KAKAO_DAY) { KAKAO_WHY = '카카오 하루 상한 ' + KAKAO_DAY + '회'; return null; }
  c.put(k, String(used + (n || 1)), 90000);
  return key;
}

/** 후보들을 지금 교통의 차 시간순으로 (카카오 다중 목적지, 출발점 10km 안만 됨). 도보 시간 추정, 근처 공영주차장. 실패하면 원래 순서 */
function enrichPlaces_(rows, center, carOk) {
  rows.forEach(function (r) {
    if (r.dist !== null && r.dist !== undefined && r.dist <= WALK_MAX_KM) r.walk = Math.max(1, Math.round(r.dist * WALK_DETOUR / WALK_KMH * 60));
  });
  const withPos = rows.filter(function (r) { return r.lat && r.dist !== null && r.dist !== undefined && r.dist <= 10; });
  const key = withPos.length && carOk ? kakaoKey_(1) : null;
  if (key) {
    try {
      const res = UrlFetchApp.fetch('https://apis-navi.kakaomobility.com/v1/destinations/directions', {
        method: 'post', contentType: 'application/json', headers: { Authorization: 'KakaoAK ' + key }, muteHttpExceptions: true,
        payload: JSON.stringify({ origin: { x: String(center.lng), y: String(center.lat) }, radius: 10000, priority: 'TIME',
          destinations: withPos.map(function (r, i) { return { key: String(i), x: String(r.lng), y: String(r.lat) }; }) }),
      });
      if (res.getResponseCode() === 200) {
        (JSON.parse(res.getContentText()).routes || []).forEach(function (q) {
          const r = withPos[Number(q.key)];
          if (r && q.result_code === 0 && q.summary) r.car = Math.max(1, Math.ceil(q.summary.duration / 60));
        });
      }
    } catch (err) { /* 카카오 실패 → 직선거리 순 그대로 */ }
  }
  const timed = rows.filter(function (r) { return r.car; }).sort(function (a, b) { return a.car - b.car; });
  const rest = rows.filter(function (r) { return !r.car; });
  const out = timed.concat(rest);
  try { addParkingLots_(out.slice(0, MATJIP_TOP)); } catch (err) { /* 주차장 탭 못 읽으면 생략 */ }
  return out;
}

function moveBits_(r) {
  const b = [];
  if (r.car) b.push('차 ' + r.car + '분');
  if (r.walk) b.push('도보 약 ' + r.walk + '분');
  return b;
}

/** 맛집DB [주차장] 탭(공공데이터 표준데이터)에서 식당마다 가장 가까운 공영주차장 (500m 안). 읽기만 함 */
function addParkingLots_(rows) {
  const need = rows.filter(function (r) { return r.lat; });
  if (!need.length) return;
  const sh = SpreadsheetApp.openById(MATJIP_ID).getSheetByName('주차장');
  if (!sh || sh.getLastRow() < 2) return;
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  const ci = function (n) { return head.indexOf(n); };
  const iN = ci('주차장명'), iLat = ci('위도'), iLng = ci('경도'), iFee = ci('요금');
  if (iN < 0 || iLat < 0 || iLng < 0) return;
  const pad = 0.01; // 약 1km 상자 안만 거리 계산
  const box = need.map(function (r) { return { r: r, best: null }; });
  sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues().forEach(function (v) {
    const lat = Number(v[iLat]), lng = Number(v[iLng]);
    if (!lat || !lng) return;
    box.forEach(function (b) {
      if (Math.abs(lat - b.r.lat) > pad || Math.abs(lng - b.r.lng) > pad) return;
      const d = distKm_(b.r, { lat: lat, lng: lng });
      if (d <= PARK_NEAR_KM && (!b.best || d < b.best.d)) b.best = { d: d, name: String(v[iN]).trim(), fee: iFee >= 0 ? String(v[iFee]).trim() : '' };
    });
  });
  box.forEach(function (b) {
    if (b.best) b.r.lot = b.best.name.slice(0, 14) + ' ' + Math.round(b.best.d * 1000) + 'm' + (b.best.fee ? ' (' + b.best.fee.slice(0, 10) + ')' : '');
  });
}

/** 근처 병원·약국 등 찾기 → 이름·종류·거리·전화·카카오맵. 카카오 결과는 보여주기만 하고 시트에 저장 안 함(카카오 정책) */
const PLACE_WORD_RE = /(병원|의원|약국|이비인후과|내과|외과|치과|안과|피부과|소아과|소아청소년과|산부인과|비뇨기과|정신건강의학과|한의원|정형외과|재활의학과|동물병원|응급실|보건소|주유소|세차장|편의점|은행|ATM|우체국|파출소|주민센터|행정복지센터)/i;
function fastPlace_(text) {
  const t = String(text || '').trim();
  if (MULTI_RE.test(t) || !PLACE_WORD_RE.test(t) || !FIND_HERE_RE.test(t)) return null;
  if (/(예약|갔|다녀|했|일정|알림|시에|내일|모레|요일)/.test(t)) return null; // 예약·일정 말은 AI로
  const it = blankItem_('장소찾기');
  it.title = t.match(PLACE_WORD_RE)[0];
  return [it];
}

function findPlace_(it, ctx) {
  const what = cleanTitle_(it.title || '').slice(0, 20);
  const area = cleanTitle_(it.area || '').replace(/(근처|주변|쪽)$/, '').trim();
  if (!what) return { kind: '장소찾기', memo: '찾을 것 없음', message: '⚠️ 무엇을 찾는지 못 읽음' };
  if (!area && !ctx.loc) return { kind: '장소찾기', memo: '위치 없음', message: '⚠️ 어디 근처인지 몰라서 못 찾음 (지역을 말하거나 위치를 켜줘)' };
  let phWhy = '';
  if (what === '약국' && !area && ctx.loc) {
    const ph = pharmacyNear_(ctx.loc, ctx.now);
    if (ph && !ph.fail) return ph;
    phWhy = ph ? ph.fail : '이유 모름';   // 실패하면 아래 카카오로, 이유는 메모에
  }
  const key = kakaoKey_(1);
  if (!key) return { kind: '장소찾기', memo: '카카오 못 씀: ' + KAKAO_WHY + (phWhy ? ' / 약국 API 실패: ' + phWhy : ''), message: '⚠️ 장소 찾기 실패 (' + KAKAO_WHY + ')' };
  const q = area ? area + ' ' + what : what;
  let url = 'https://dapi.kakao.com/v2/local/search/keyword.json?size=' + MATJIP_TOP + '&query=' + encodeURIComponent(q);
  if (!area) url += '&x=' + ctx.loc.lng + '&y=' + ctx.loc.lat + '&radius=5000&sort=distance';
  let docs = [];
  try {
    const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'KakaoAK ' + key }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return { kind: '장소찾기', memo: '카카오 실패: HTTP ' + res.getResponseCode() + ' ' + res.getContentText().replace(/\s+/g, ' ').slice(0, 50) + (phWhy ? ' / 약국 API 실패: ' + phWhy : ''), message: '⚠️ 카카오 장소 검색 오류 (' + res.getResponseCode() + ')' };
    docs = JSON.parse(res.getContentText()).documents || [];
  } catch (err) {
    return { kind: '장소찾기', memo: '카카오 실패: ' + String(err.message).slice(0, 40) + (phWhy ? ' / 약국 API 실패: ' + phWhy : ''), message: '⚠️ 카카오 장소 검색 오류' };
  }
  const label = (area || '현재 위치') + ' ' + what;
  if (!docs.length) return { kind: '장소찾기', memo: label + ' 0곳', message: '📍 ' + label + ': 카카오에서 못 찾음' + (area ? '' : ' (5km 안)') };
  const rows = docs.map(function (d) {
    const meta = [], m = Number(d.distance) || 0;
    const cat = String(d.category_name || '').split('>').pop().trim();
    if (cat) meta.push(cat);
    if (m) meta.push(m < 1000 ? m + 'm' : (m / 1000).toFixed(1) + 'km');
    if (m && m / 1000 <= WALK_MAX_KM) meta.push('도보 약 ' + Math.max(1, Math.round(m / 1000 * WALK_DETOUR / WALK_KMH * 60)) + '분');
    const phone = String(d.phone || '').replace(/[^0-9-]/g, '');
    if (phone) meta.push(phone);
    const links = [];
    const pu = String(d.place_url || '').replace(/^http:\/\//, 'https://');
    if (/^https:\/\/place\.map\.kakao\.com\/\d+$/.test(pu)) links.push({ t: '카카오맵', u: pu });
    if (/^[0-9-]{7,15}$/.test(phone)) links.push({ t: '전화', u: 'tel:' + phone });
    return { name: String(d.place_name || '').slice(0, 40), meta: meta, rating: 0, links: links };
  });
  return {
    kind: '장소찾기', memo: label + ' ' + rows.length + '곳 (카카오)' + (phWhy ? ' / 약국 API 실패: ' + phWhy : ''), rows: rows,
    message: '📍 ' + label + ' (카카오 ' + rows.length + '곳, 영업시간은 카카오맵에서 확인)\n' + rows.map(function (r) { return '· ' + r.name + ' · ' + r.meta.join(' · '); }).join('\n'),
  };
}


// ── v0.22: 출발 알림 ─────────────────────────────────────
const ARRIVE_EARLY_MIN = 10;   // 일정 시작 몇 분 전 도착을 목표로
const PREP_ALERT_MIN = 10;     // 출발 몇 분 전에 준비 알림
const PLACE_SHEET = '장소';
// 일정 제목에 이런 말이 있는데 정해 둔 장소가 없으면 후보를 보여주고 물어봄 (운동·공부 같은 일정엔 안 물어봄)
const TRIP_PLACE_RE = /(병원|의원|약국|이비인후과|내과|외과|치과|안과|피부과|소아과|한의원|정형외과|학원|과외|학교|헬스장|체육관|미용실|공항|터미널|기차역|마트|백화점|은행|우체국|구청|시청|주민센터|행정복지센터)/;

/** [장소] 탭: 이름(부르는 말) → 카카오 장소. 좌표·주소는 저장하지 않음(카카오 정책) — 쓸 때마다 카카오에서 다시 받음 */
function readPlaces_() {
  const sh = sheet_(PLACE_SHEET);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().map(function (v, i) {
    return { row: i + 2, alias: String(v[0] || '').trim(), id: String(v[1] || '').trim(), name: String(v[2] || '').trim(), status: String(v[5] || '').trim() };
  }).filter(function (p) { return p.alias && (/^\d{1,15}$/.test(p.id) || p.id === PLACE_ADDR_ID) && p.status !== '삭제' && p.status !== '바뀜'; });
}

/** 글 안에 들어 있는 정해 둔 장소 이름 중 가장 긴 것 */
function placeIn_(text, places) {
  const s = squash_(text);
  let best = null;
  (places || readPlaces_()).forEach(function (p) {
    const a = squash_(p.alias);
    if (a && s.indexOf(a) >= 0 && (!best || a.length > squash_(best.alias).length)) best = p;
  });
  return best;
}

function kakaoLocal_(q, near, size) {
  const key = kakaoKey_(1);
  if (!key) return null;
  let url = 'https://dapi.kakao.com/v2/local/search/keyword.json?size=' + (size || 5) + '&query=' + encodeURIComponent(q);
  if (near) url += '&x=' + near.lng + '&y=' + near.lat + '&sort=distance';
  const res = UrlFetchApp.fetch(url, { headers: { Authorization: 'KakaoAK ' + key }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) { KAKAO_WHY = '카카오 HTTP ' + res.getResponseCode() + ' ' + res.getContentText().replace(/\s+/g, ' ').slice(0, 60); health_('카카오', false, 'HTTP ' + res.getResponseCode()); return null; }
  health_('카카오', true);
  return JSON.parse(res.getContentText()).documents || [];
}

/** 정해 둔 장소의 지금 좌표 (카카오에서 이름으로 다시 찾아 같은 ID를 고름) */
function placePoint_(p) {
  if (p.id === PLACE_ADDR_ID) return kakaoAddressPoint_(p.name);
  const docs = kakaoLocal_(p.name, null, 15);
  const d = (docs || []).filter(function (x) { return String(x.id) === p.id; })[0];
  if (!d) return null;
  const lat = Number(d.y), lng = Number(d.x);
  return isFinite(lat) && isFinite(lng) ? { lat: lat, lng: lng, name: d.place_name, addr: d.road_address_name || d.address_name } : null;
}

/** 출발지: "집에서 출발" 같은 말 > 같은 입력의 앞 일정 장소 > 입력 위치 > 집. 반환 {pt,label,key} 또는 null */
function tripOrigin_(ctx, date, places, forcedKey) {
  if (forcedKey && forcedKey !== '입력위치') {
    const fp = places.filter(function (p) { return p.alias === forcedKey; })[0];
    const pt = fp && placePoint_(fp);
    if (pt) return { pt: pt, label: fp.alias, key: fp.alias };
  }
  const m = String(ctx.text || '').match(/([가-힣A-Za-z0-9]{1,10})에서\s*(?:출발|바로|가|갈|나가|나갈)/);
  const named = m ? places.filter(function (p) { return squash_(p.alias) === squash_(m[1]); })[0] : null;
  if (named) {
    const pt = placePoint_(named);
    if (pt) return { pt: pt, label: named.alias, key: named.alias };
  }
  if (ctx.lastDest && ctx.lastDest.date === date) return { pt: ctx.lastDest.pt, label: ctx.lastDest.alias + '(앞 일정)', key: ctx.lastDest.alias };
  if (ctx.loc) return { pt: ctx.loc, label: '입력 위치', key: '입력위치' };
  const home = places.filter(function (p) { return p.alias === '집'; })[0];
  const hp = home && placePoint_(home);
  return hp ? { pt: hp, label: '집', key: '집' } : null;
}

/** 차 시간(분). depMs가 지금(+1분) 이후면 미래 길찾기, 아니면 지금 교통. 실패하면 null */
function routeMin_(a, b, depMs, nowMs) {
  const key = kakaoKey_(1);
  if (!key) return null;
  const live = depMs <= nowMs + 60000;
  const q = 'origin=' + a.lng + ',' + a.lat + '&destination=' + b.lng + ',' + b.lat + '&priority=RECOMMEND';
  const url = live ? 'https://apis-navi.kakaomobility.com/v1/directions?' + q
    : 'https://apis-navi.kakaomobility.com/v1/future/directions?' + q + '&departure_time=' + Utilities.formatDate(new Date(depMs), TZ, 'yyyyMMddHHmm');
  try {
    const r = UrlFetchApp.fetch(url, { headers: { Authorization: 'KakaoAK ' + key }, muteHttpExceptions: true });
    const j = JSON.parse(r.getContentText()), rt = j.routes && j.routes[0];
    if (r.getResponseCode() !== 200 || !rt || rt.result_code !== 0) {
      KAKAO_WHY = '길찾기 ' + (r.getResponseCode() !== 200 ? 'HTTP ' + r.getResponseCode() : 'result ' + (rt ? rt.result_code + ' ' + (rt.result_msg || '') : '경로 없음'));
      return null;
    }
    return { min: Math.max(1, Math.ceil(rt.summary.duration / 60)), live: live };
  } catch (err) {
    KAKAO_WHY = '길찾기 오류 ' + String(err.message || err).slice(0, 40);
    return null;
  }
}

/**
 * 일정 하나의 출발 계산 → 캘린더 알림·설명 고침. known: {alias, originKey} (다시 계산할 때)
 * 반환 {alias, originKey, msg, memo} / 장소를 모르면 후보를 보여주고 물어봄 / 장소 말이 없으면 null
 */
function tripForEvent_(evId, title, date, time, ctx, known) {
  const places = readPlaces_();
  let dest = known && known.alias ? places.filter(function (p) { return p.alias === known.alias; })[0] : placeIn_(title, places);
  let areaPt = null;
  if (!dest && !known) {
    // 장소가 지역 이름이면(동탄, 양평) 묻지 않고 그 지역 중심으로 계산
    const word = cleanTitle_(ctx.evPlace || '') || (title.match(/^([가-힣]{2,5})\s*(?:도착|가기|출발|방문|에서|으로|가서)/) || [])[1] || '';
    areaPt = word && !TRIP_PLACE_RE.test(word) && !PLACE_STORE_RE.test(word) ? areaPoint_(word) : null;
    if (areaPt) dest = { alias: word, name: word + ' 일대(지역 중심)', area: true };
  }
  if (!dest) {
    const said = known || /^(우리\s*)?집|온라인|줌|zoom|전화|카톡/i.test(ctx.evPlace || '') ? '' : (ctx.evPlace || '');
    if ((!TRIP_PLACE_RE.test(title) && !said) || known) return null;
    // 처음 보는 장소: 카카오 후보 3곳을 보여주고 "OO는 1번"을 기다림 (6시간)
    const word = said || (title.match(TRIP_PLACE_RE) || [title])[0];
    KAKAO_WHY = '';
    const docs = kakaoLocal_(said || title, ctx.loc, 3);
    if (!docs || !docs.length) {
      const why = docs ? '카카오 결과 0곳' : KAKAO_WHY || '카카오 실패';
      return { msg: '📍 ' + title + ' 장소를 못 찾아서 출발 알림은 안 넣음 (' + why + ')', memo: '장소 못 찾음: ' + why };
    }
    const cands = docs.map(function (d) { return { id: String(d.id), name: String(d.place_name).slice(0, 40), addr: String(d.road_address_name || d.address_name || '').slice(0, 40) }; });
    CacheService.getScriptCache().put('PCAND_LAST', JSON.stringify({ cands: cands, ev: { id: evId, title: title, date: date, time: time } }), 21600);
    return {
      msg: '📍 ' + title + ' 어디야? 정해 두면 출발 알림을 넣어줄게\n' + cands.map(function (c, i) { return (i + 1) + ') ' + c.name + ' · ' + c.addr; }).join('\n') +
        '\n→ "' + word + '는 1번"처럼 답해줘',
      memo: '장소 확인 대기',
    };
  }
  KAKAO_WHY = '';
  const dpt = areaPt || placePoint_(dest);
  if (!dpt) return { alias: dest.alias, msg: '⚠️ ' + dest.alias + '(' + dest.name + ')을 카카오에서 다시 못 찾아서 출발 알림은 안 넣음', memo: '장소 좌표 못 받음: ' + (KAKAO_WHY || '같은 카카오ID 없음') };
  const origin = tripOrigin_(ctx, date, places, known && known.originKey);
  if (!origin) return { alias: dest.alias, msg: '⚠️ 출발지를 몰라서 출발 알림은 안 넣음 (위치를 켜거나 "집은 OO"로 집을 정해줘)', memo: '출발지 없음 (위치 안 옴, 집 안 정함)' };
  const nowMs = ctx.now.getTime();
  const startMs = atKst_(date, +time.slice(0, 2), +time.slice(3));
  const target = startMs - ARRIVE_EARLY_MIN * 60000;
  const km = distKm_(origin.pt, dpt);
  const walk = km <= WALK_MAX_KM ? Math.max(1, Math.round(km * WALK_DETOUR / WALK_KMH * 60)) : 0;
  const walkMode = /(걸어서|도보로|걸어가)/.test(ctx.text || '');
  let car = null;
  if (!walkMode) {
    const r1 = routeMin_(origin.pt, dpt, target - 30 * 60000, nowMs);
    const r2 = r1 ? routeMin_(origin.pt, dpt, target - r1.min * 60000, nowMs) : null;
    car = r2 || r1;
  }
  const move = walkMode ? walk : car && car.min;
  ctx.lastDest = { pt: dpt, alias: dest.alias, date: date };
  if (!move) return { alias: dest.alias, originKey: origin.key, msg: '⚠️ ' + dest.alias + '까지 길찾기 실패 — 출발 알림은 안 넣음 (' + (KAKAO_WHY || '이유 모름') + ')', memo: '길찾기 실패: ' + (KAKAO_WHY || '이유 모름') };
  const depMs = target - move * 60000;
  const hhmm = function (ms) { return Utilities.formatDate(new Date(ms), TZ, 'HH:mm'); };
  const lines = [];
  lines.push((walkMode ? '🚶 ' : '🚗 ') + hhmm(depMs) + ' 출발 · ' + (walkMode ? '도보 약 ' + walk + '분(직선 추정)' : '차 ' + car.min + '분(카카오 ' + (car.live ? '지금 교통' : '예측') + ')') +
    ' · ' + ARRIVE_EARLY_MIN + '분 전 도착 · 출발지 ' + origin.label);
  if (!walkMode && walk) lines.push('🚶 도보면 약 ' + walk + '분 (' + hhmm(target - walk * 60000) + ' 출발)');
  lines.push('📍 ' + dest.alias + ' = ' + dest.name);
  const late = Math.ceil((nowMs + move * 60000 - startMs) / 60000);
  if (depMs < nowMs) lines.push(late > 0 ? '⚠️ 지금 나가도 ' + late + '분 늦음' : '⚠️ 지금 바로 나가야 함');
  try { const hol = holidayOf_(date); if (hol) lines.push('📅 ' + hol + ' (공휴일: 병원 휴진·교통 확인)'); } catch (err) { /* 생략 */ }
  try { const lot = { lat: dpt.lat, lng: dpt.lng }; addParkingLots_([lot]); if (lot.lot) lines.push('🅿 공영 ' + lot.lot); } catch (err) { /* 생략 */ }
  // 캘린더: 기존 알림 대신 준비·출발 알림, 설명에 계산 근거
  try {
    const ev = bamiCal_().getEventById(evId);
    if (ev) {
      ev.removeAllReminders();
      const lead = Math.round((startMs - depMs) / 60000);
      [lead, lead + PREP_ALERT_MIN].forEach(function (m) { if (startMs - m * 60000 > nowMs && m <= 40320) ev.addPopupReminder(m); });
      if (startMs - 5 * 60000 > nowMs && depMs <= nowMs) ev.addPopupReminder(5);
      ev.setDescription(lines.join('\n') + '\n(바미 ' + Utilities.formatDate(ctx.now, TZ, 'MM-dd HH:mm') + ' 계산)');
    }
  } catch (err) { lines.push('(캘린더 알림 못 바꿈: ' + String(err.message).slice(0, 30) + ')'); }
  return { alias: dest.alias, originKey: origin.key, msg: lines.join('\n'), memo: '출발 ' + hhmm(depMs) + ' (' + (walkMode ? '도보' : '차 ' + car.min + '분') + ', ' + origin.label + ')' };
}

/** "안과는 1번", "집은 OO아파트야", "안과 장소 바꿔" → 장소 정하기 (AI 안 씀) */
const PLACE_PICK_RE = /^\s*([가-힣A-Za-z0-9]{1,12})\s*(?:은|는)\s*([1-5])\s*번\s*(?:이야|야|으로|로)?\s*(?:해줘|해|할게)?\s*[.!]?\s*$/;
const PLACE_NAME_RE = /^\s*(집|학원|학교|회사|알바|[가-힣]{0,8}(?:병원|의원|과|한의원|학원|헬스장|체육관|미용실|도서관|독서실|스터디카페))\s*(?:은|는)\s+(.{2,30}?)\s*(야|이야|로\s*해줘?|으로\s*해줘?|로\s*정해|으로\s*정해)?\s*[.!]?\s*$/;
const PLACE_NOUN_RE = /(아파트|빌라|오피스텔|타운|마을|동\s*\d|\d+동|호$|역|건물|빌딩|센터|타워|학원|병원|의원|한의원|헬스|체육관|미용실|학교|캠퍼스|도서관|점$|지점|본점|역점)/;
// "장소 지정: 안과 = 밝은안과", "파리바게트는 동탄호수점으로 기억해", "안과는 OO안과로 정해" — 부르는 말은 아무거나
const PLACE_SET_RE = /^\s*장소\s*(?:지정|등록|저장|설정)\s*[:：]?\s*([가-힣A-Za-z0-9 ]{1,12}?)\s*(?:=|은|는|:)\s*(.{2,30}?)\s*$/;
const PLACE_REMEMBER_RE = /^\s*([가-힣A-Za-z0-9]{1,12})\s*(?:은|는)\s+(.{2,30}?)\s*(?:으로|로)\s*(?:기억해|지정해|정해|저장해|등록해)\s*(?:줘|둬|놔)?\s*[.!]?\s*$/;
// "파리바게트는 동탄호수점이야" — 가게 이름 + 지점처럼 보일 때만 (말버릇 오인 방지)
const PLACE_BRANCH_RE = /^\s*([가-힣A-Za-z0-9]{1,12})\s*(?:은|는)\s+(\S{0,20}?(?:점|지점|역점|본점))\s*(?:이야|야|으로\s*해줘?|로\s*해줘?)?\s*[.!]?\s*$/;
const PLACE_CHANGE_RE = /^\s*([가-힣A-Za-z0-9]{1,12})\s*장소\s*(?:바꿔|다시|변경)/;
function fastPlaceSet_(text) {
  const t = String(text || '').trim();
  let m = t.match(PLACE_PICK_RE);
  if (m) { const it = blankItem_('장소설정'); it.title = m[1]; it.detail = 'pick:' + m[2]; return [it]; }
  m = t.match(PLACE_CHANGE_RE);
  if (m) { const it = blankItem_('장소설정'); it.title = m[1]; it.detail = 'change'; return [it]; }
  m = t.match(PLACE_SET_RE) || t.match(PLACE_REMEMBER_RE) || t.match(PLACE_BRANCH_RE);
  if (m && !RULE_TIME_RE.test(t)) { const it = blankItem_('장소설정'); it.title = m[1].trim(); it.detail = 'name:' + m[2].trim(); return [it]; }
  m = t.match(PLACE_NAME_RE);
  // "학원은 끝났어" 같은 말을 장소로 잡지 않게: "~야/~로 해"로 끝나거나, 장소다운 말(아파트·역·병원 등)이 있을 때만
  if (m && !m[3] && !PLACE_NOUN_RE.test(m[2])) m = null;
  if (m && !RULE_DATE_RE.test(t) && !RULE_TIME_RE.test(t) && !/(했|었|끝|가야|갈게|가자)/.test(m[2])) { const it = blankItem_('장소설정'); it.title = m[1]; it.detail = 'name:' + m[2]; return [it]; }
  return null;
}

function setPlace_(it, ctx) {
  const alias = cleanTitle_(it.title).slice(0, 12);
  const cache = CacheService.getScriptCache();
  let pick = null, pending = null;
  if (/^pick:/.test(it.detail)) {
    const last = JSON.parse(cache.get('PCAND_LAST') || 'null');
    if (!last) return { kind: '장소설정', memo: '후보 없음', message: '⚠️ 고를 후보가 없어 (6시간이 지났거나 아직 안 물어봄)' };
    pick = last.cands[Number(it.detail.slice(5)) - 1];
    pending = last.ev;
    if (!pick) return { kind: '장소설정', memo: '번호 없음', message: '⚠️ 그 번호의 후보가 없어' };
  } else if (/^name:/.test(it.detail)) {
    let q = it.detail.slice(5);
    if (/^\S{1,10}(점|지점|본점|역점)$/.test(q) && squash_(q).indexOf(squash_(alias)) < 0) q = alias + ' ' + q; // "파리바게트는 동탄호수점" → "파리바게트 동탄호수점"
    KAKAO_WHY = '';
    const docs = kakaoLocal_(q, ctx.loc, 1);
    if (!docs || !docs.length) return { kind: '장소설정', memo: '못 찾음: ' + q + ' (' + (docs ? '카카오 결과 0곳' : KAKAO_WHY) + ')', message: '⚠️ 카카오에서 "' + q + '"을 못 찾음' + (docs ? '' : ' (' + KAKAO_WHY + ')') };
    pick = { id: String(docs[0].id), name: String(docs[0].place_name).slice(0, 40), addr: String(docs[0].road_address_name || docs[0].address_name || '').slice(0, 40) };
  } else {
    const docs = kakaoLocal_(alias, ctx.loc, 3);
    if (!docs || !docs.length) return { kind: '장소설정', memo: '못 찾음', message: '⚠️ 카카오에서 "' + alias + '" 후보를 못 찾음' };
    const cands = docs.map(function (d) { return { id: String(d.id), name: String(d.place_name).slice(0, 40), addr: String(d.road_address_name || d.address_name || '').slice(0, 40) }; });
    cache.put('PCAND_LAST', JSON.stringify({ cands: cands, ev: null }), 21600);
    return { kind: '장소설정', memo: alias + ' 후보', message: '📍 ' + alias + ' 후보\n' + cands.map(function (c, i) { return (i + 1) + ') ' + c.name + ' · ' + c.addr; }).join('\n') + '\n→ "' + alias + '는 1번"처럼 답해줘' };
  }
  // 같은 이름이 있으면 '바뀜'으로 두고 새 줄 (행은 지우지 않음)
  const sh = sheet_(PLACE_SHEET);
  readPlaces_().filter(function (p) { return p.alias === alias; }).forEach(function (p) { sh.getRange(p.row, 6).setValue('바뀜'); });
  addRow_(PLACE_SHEET, [alias, pick.id, pick.name, '', ymd_(ctx.now), '']);
  let msg = '📍 ' + alias + ' = ' + pick.name + ' (' + pick.addr + ')로 기억함. 아니면 "' + alias + ' 장소 바꿔"';
  // 물어보던 일정이 있으면 바로 출발 계산
  if (pending && squash_(pending.title).indexOf(squash_(alias)) >= 0) {
    try {
      const tr = tripForEvent_(pending.id, pending.title, pending.date, pending.time, ctx, { alias: alias, originKey: '' });
      if (tr && tr.msg) {
        msg += '\n' + tr.msg;
        const row = readEventRows_().filter(function (r) { return r.id === pending.id && r.status === '예정'; }).pop();
        if (row) sheet_(EVENT_SHEET).getRange(row.row, 10, 1, 2).setValues([[alias, tr.originKey || '']]);
      }
    } catch (err) { msg += '\n(출발 계산 오류: ' + String(err.message).slice(0, 40) + ')'; }
    cache.remove('PCAND_LAST');
  }
  return { kind: '장소설정', memo: alias + ' = ' + pick.name, message: msg };
}

/** 자정 점검: 오늘 일정 중 출발지가 정해 둔 장소(집 등)인 것만 그날 교통으로 다시 계산. 입력 위치는 저장 안 해서 그대로 둠 */
function refreshTripsToday_(now) {
  const today = ymd_(now);
  let n = 0;
  readEventRows_().filter(function (r) { return r.status === '예정' && r.date === today && r.time && r.place && r.origin && r.origin !== '입력위치'; })
    .forEach(function (r) {
      const ctx = { now: now, text: '', loc: null, row: '' };
      const tr = tripForEvent_(r.id, r.title, r.date, r.time, ctx, { alias: r.place, originKey: r.origin });
      if (tr && tr.originKey) n++;
    });
  return n;
}

// ── v0.22: 공공데이터 (스크립트 속성 DATA_KEY, 맛집사이트와 같은 키) ─────────────
function dataGet_(url) {
  const k = prop_('DATA_KEY');
  if (!k) return null;
  // 포털이 주는 '인코딩 키'는 이미 %2B 처럼 인코딩돼 있음 → 그대로, '디코딩 키'만 인코딩 (두 번 인코딩하면 '등록되지 않은 서비스키')
  const key = k.trim(), enc = /%[0-9A-Fa-f]{2}/.test(key) ? key : encodeURIComponent(key);
  const res = UrlFetchApp.fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'serviceKey=' + enc, { muteHttpExceptions: true });
  const out = { code: res.getResponseCode(), body: res.getContentText() };
  try { const why = dataWhy_(out); health_('공공데이터', !why, why); } catch (err) { /* 상태 기록 실패는 무시 */ }
  return out;
}
/** 공공데이터 응답이 실패면 이유(짧게), 정상이면 '' */
function dataWhy_(r) {
  if (!r) return 'DATA_KEY 없음';
  const b = String(r.body || '');
  const tag = function (n) { const m = b.match(new RegExp('<' + n + '>([^<]{1,80})</' + n + '>')) || b.match(new RegExp('"' + n + '"\\s*:\\s*"([^"]{1,80})"')); return m ? m[1] : ''; };
  const auth = tag('returnAuthMsg'), code = tag('resultCode'), msg = tag('resultMsg');
  if (r.code !== 200) return 'HTTP ' + r.code + (auth || msg ? ' ' + (auth || msg) : '');
  if (auth) return auth;
  if (code && !/^0+$/.test(code)) return '결과코드 ' + code + ' ' + msg;
  return '';
}

/** 그 날이 공휴일이면 이름, 아니면 ''. 한국천문연구원 특일 API, 달마다 6시간 캐시 */
function holidayOf_(ymd) {
  const ym = ymd.slice(0, 7), cache = CacheService.getScriptCache(), ck = 'HOL_' + ym;
  let map = JSON.parse(cache.get(ck) || 'null');
  if (!map) {
    const r = dataGet_('https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?_type=json&numOfRows=50&solYear=' + ym.slice(0, 4) + '&solMonth=' + ym.slice(5, 7));
    if (!r || r.code !== 200) return '';
    map = {};
    try {
      let items = (((JSON.parse(r.body).response || {}).body || {}).items || {}).item || [];
      if (!Array.isArray(items)) items = [items];
      items.forEach(function (x) { if (x.isHoliday === 'Y') { const d = String(x.locdate); map[d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8)] = String(x.dateName || '공휴일'); } });
    } catch (err) { return ''; }
    cache.put(ck, JSON.stringify(map), 21600);
  }
  return map[ymd] || '';
}

/** 근처 약국 + 오늘 영업시간 (국립중앙의료원 위치 기반 약국 API). 실패하면 null → 카카오로 */
/** 반환: 결과 카드 또는 {fail: 이유} (실패하면 부르는 쪽이 카카오로) */
function pharmacyNear_(loc, now) {
  let r;
  try {
    r = dataGet_('https://apis.data.go.kr/B552657/ErmctInsttInfoInqireService/getParmacyLcinfoInqire?pageNo=1&numOfRows=10&WGS84_LON=' + loc.lng + '&WGS84_LAT=' + loc.lat);
  } catch (err) { return { fail: '호출 오류 ' + String(err.message).slice(0, 40) }; }
  const why = dataWhy_(r);
  if (why) return { fail: why };
  if (!/<item>/.test(r.body)) return { fail: '근처 약국 0곳' };
  let items;
  try {
    const root = XmlService.parse(r.body).getRootElement();
    const body = root.getChild('body'), its = body && body.getChild('items');
    items = its ? its.getChildren('item') : [];
  } catch (err) { return { fail: '응답 형식 이상' }; }
  const val = function (el, n) { const c = el.getChild(n); return c ? c.getText().trim() : ''; };
  const nowHm = Utilities.formatDate(now, TZ, 'HHmm');
  const hm = function (s) { return s && s.length >= 3 ? ('0' + s).slice(-4).replace(/(\d\d)(\d\d)/, '$1:$2') : ''; };
  const rows = items.map(function (el) {
    const st = val(el, 'startTime'), en = val(el, 'endTime'), km = Number(val(el, 'distance'));
    const open = st && en ? (('0' + st).slice(-4) <= nowHm && nowHm < ('0' + en).slice(-4)) : null;
    const meta = [];
    if (st && en) meta.push('오늘 ' + hm(st) + '~' + hm(en));
    meta.push(open === null ? '영업시간 모름' : open ? '지금 영업 중' : '지금 닫음');
    if (isFinite(km) && km > 0) { meta.push(km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'); if (km <= WALK_MAX_KM) meta.push('도보 약 ' + Math.max(1, Math.round(km * WALK_DETOUR / WALK_KMH * 60)) + '분'); }
    const tel = val(el, 'dutyTel1').replace(/[^0-9-]/g, '');
    if (tel) meta.push(tel);
    const links = [{ t: '카카오맵', u: 'https://map.kakao.com/link/search/' + encodeURIComponent(val(el, 'dutyName')) }];
    if (/^[0-9-]{7,15}$/.test(tel)) links.push({ t: '전화', u: 'tel:' + tel });
    return { name: val(el, 'dutyName').slice(0, 40), meta: meta, rating: 0, links: links, open: open, until: hm(en), tel: tel,
      km: isFinite(km) && km > 0 ? Math.round(km * 10) / 10 : null, walk: isFinite(km) && km > 0 && km <= WALK_MAX_KM ? Math.max(1, Math.round(km * WALK_DETOUR / WALK_KMH * 60)) : null };
  }).filter(function (x) { return x.name; });
  if (!rows.length) return { fail: '약국 이름 없음' };
  rows.sort(function (a, b) { return (b.open === true) - (a.open === true); }); // 지금 연 곳 먼저 (원래 거리순 유지)
  const shown = rows.slice(0, MATJIP_TOP);
  const openN = rows.filter(function (x) { return x.open; }).length;
  return {
    kind: '장소찾기', memo: '현재 위치 약국 ' + shown.length + '곳 (국립중앙의료원)', rows: shown,
    message: '💊 현재 위치 약국 (지금 영업 중 ' + openN + '곳, 국립중앙의료원)\n' + shown.map(function (r) { return '· ' + r.name + ' · ' + r.meta.join(' · '); }).join('\n'),
  };
}

// ── v0.23: 아침 점검 (미세먼지·기상특보). 30분 캐시, 실패하면 이유를 한 줄로 ──
const AIR_SIDO = '경기';
const AIR_STATIONS = ['인계동', '신풍동', '광교동', '영통동'];   // 앞에서부터 있는 측정소 (없으면 경기 중앙값)
const WARN_AREA_RE = /(경기|수원)/;
const PM_GRADE = { '1': '좋음', '2': '보통', '3': '나쁨', '4': '매우나쁨' };

function airLine_() {
  const r = dataGet_('https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?returnType=json&numOfRows=200&pageNo=1&ver=1.0&sidoName=' + encodeURIComponent(AIR_SIDO));
  const why = dataWhy_(r);
  if (why) return '😷 미세먼지 확인 실패 (' + why + ')';
  let items = [];
  try { items = ((JSON.parse(r.body).response || {}).body || {}).items || []; } catch (err) { return '😷 미세먼지 확인 실패 (응답 형식 이상)'; }
  const num = function (v) { const n = Number(v); return isFinite(n) && String(v).trim() !== '' && v !== '-' ? n : null; };
  let st = null;
  AIR_STATIONS.some(function (name) { st = items.filter(function (x) { return x.stationName === name && num(x.pm10Value) !== null; })[0]; return !!st; });
  const grade = function (pm, kind) { // 환경부 기준 (㎍/㎥)
    if (pm === null) return '확인 불가';
    const cut = kind === 25 ? [15, 35, 75] : [30, 80, 150];
    return pm <= cut[0] ? '좋음' : pm <= cut[1] ? '보통' : pm <= cut[2] ? '나쁨' : '매우나쁨';
  };
  if (st) {
    const p10 = num(st.pm10Value), p25 = num(st.pm25Value);
    return '😷 미세 ' + (PM_GRADE[st.pm10Grade] || grade(p10, 10)) + (p10 !== null ? ' ' + p10 : '') + ' · 초미세 ' + (PM_GRADE[st.pm25Grade] || grade(p25, 25)) + (p25 !== null ? ' ' + p25 : '') +
      ' (' + st.stationName + ' ' + String(st.dataTime || '').slice(11, 16) + ')';
  }
  const med = function (k) {
    const v = items.map(function (x) { return num(x[k]); }).filter(function (x) { return x !== null; }).sort(function (a, b) { return a - b; });
    return v.length ? v[Math.floor(v.length / 2)] : null;
  };
  const p10 = med('pm10Value'), p25 = med('pm25Value');
  if (p10 === null && p25 === null) return '😷 미세먼지 확인 실패 (측정값 없음)';
  return '😷 미세 ' + grade(p10, 10) + (p10 !== null ? ' ' + p10 : '') + ' · 초미세 ' + grade(p25, 25) + (p25 !== null ? ' ' + p25 : '') + ' (' + AIR_SIDO + ' 중앙값)';
}

function warnLine_() {
  const r = dataGet_('https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus?dataType=JSON&numOfRows=10&pageNo=1');
  const why = dataWhy_(r);
  if (why && !/^결과코드 0*3\b/.test(why)) return '⚠️ 기상특보 확인 실패 (' + why + ')';
  if (why) return '✅ 기상특보 없음';   // 결과코드 03 = 발효 중인 특보 없음
  let items = [];
  try { items = ((((JSON.parse(r.body).response || {}).body || {}).items || {}).item) || []; } catch (err) { return '⚠️ 기상특보 확인 실패 (응답 형식 이상)'; }
  if (!Array.isArray(items)) items = [items];
  const text = items.map(function (it) { return Object.keys(it).map(function (k) { return typeof it[k] === 'string' ? it[k] : ''; }).join('\n'); }).join('\n');
  const hits = text.split(/\n|(?=o\s)/).map(function (x) { return x.replace(/^o\s*/, '').trim(); })
    .filter(function (x) { return WARN_AREA_RE.test(x) && /(주의보|경보)/.test(x); })
    .map(function (x) { return (x.match(/^[^:：]{1,20}(주의보|경보)/) || [x.slice(0, 20)])[0].trim(); });
  const uniq = hits.filter(function (x, i, a) { return a.indexOf(x) === i; });
  return uniq.length ? '⚠️ 경기 특보: ' + uniq.join(', ') : '✅ 경기 기상특보 없음';
}

/** 아침 점검 두 줄 (30분 캐시) */
function morningLines_(now) {
  const cache = CacheService.getScriptCache(), key = 'MORN_' + Utilities.formatDate(now, TZ, 'yyyyMMddHH') + (Number(Utilities.formatDate(now, TZ, 'm')) >= 30 ? 'b' : 'a');
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const out = [];
  try { out.push(airLine_()); } catch (err) { out.push('😷 미세먼지 확인 실패 (' + String(err.message).slice(0, 30) + ')'); }
  try { out.push(warnLine_()); } catch (err) { out.push('⚠️ 기상특보 확인 실패 (' + String(err.message).slice(0, 30) + ')'); }
  cache.put(key, JSON.stringify(out), 1800);
  return out;
}

/** 편집기에서 한 번: 공공데이터 키로 각 API가 응답하는지 (키는 안 찍힘) */
function testDataApis() {
  const show = function (name, r) { Logger.log(name + ' → ' + (r ? 'HTTP ' + r.code + ' · ' + r.body.replace(/\s+/g, ' ').slice(0, 160) : 'DATA_KEY 없음')); };
  show('특일(공휴일)', dataGet_('https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?_type=json&solYear=2026&solMonth=12'));
  show('약국(위치)', dataGet_('https://apis.data.go.kr/B552657/ErmctInsttInfoInqireService/getParmacyLcinfoInqire?pageNo=1&numOfRows=2&WGS84_LON=127.0286&WGS84_LAT=37.2636'));
  show('에어코리아(경기)', dataGet_('https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?returnType=json&numOfRows=2&pageNo=1&ver=1.0&sidoName=' + encodeURIComponent('경기')));
  show('기상특보 현황', dataGet_('https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus?dataType=JSON&numOfRows=5&pageNo=1'));
  Logger.log('카카오 키: ' + (prop_('KAKAO_KEY') ? '있음' : '없음') + ' · 공휴일 예: 2026-12-25 → ' + (holidayOf_('2026-12-25') || '(못 받음)'));
  Logger.log('아침 점검: ' + airLine_() + ' / ' + warnLine_());
  const dk = String(prop_('DATA_KEY') || '').trim();
  Logger.log('DATA_KEY 형식: ' + (!dk ? '없음' : /%[0-9A-Fa-f]{2}/.test(dk) ? '인코딩 키(%) — 그대로 보냄' : '디코딩 키 — 인코딩해서 보냄') + ' · 길이 ' + dk.length + (/\s/.test(dk) ? ' · ⚠️ 중간에 공백' : ''));
  Logger.log('버전 ' + VERSION + ' · Tasks: ' + (tasksReady_() || '켜짐'));
}

// ════════ Study.gs ════════
/**
 * 공부 모듈 — 비서 안의 학습 기록·진도·복습.
 * 원칙 (브리핑 엔진과 같음)
 *   - 실제로 끝냈다고 말한 것만 CONFIRMED. 계획은 완료로 치지 않는다.
 *   - 강의번호·범위는 말한 것만. 지어내지 않는다.
 *   - 복습은 실제 학습일(D0)과 범위가 있는 것에만 만든다. 날짜 계산만으로 만들지 않는다.
 *   - 밀린 복습은 자동으로 오늘에 쌓지 않는다. '수행 여부 미확인'으로 둔다.
 * AI: 과목·강좌·강·범위·종류·판정 표현을 뽑음 → 코드: 진도 갱신, 복습일 계산, 상태 관리
 */

const SUBJECT_ALIASES = {
  '국어': '국어', '문학': '국어', '독서': '국어', '화작': '국어', '언매': '국어', '화법과언어': '국어', '독서와작문': '국어',
  '영어': '영어', '영단어': '영어', '단어': '영어', '영문법': '영어', '영작': '영어',
  '수학': '수학', '대수': '수학', '미적분': '수학', '미적분1': '수학', '미적분Ⅰ': '수학', '미적': '수학', '확통': '수학', '확률과통계': '수학',
  '수1': '수학', '수2': '수학', '수학1': '수학', '수학2': '수학', '수학Ⅰ': '수학', '수학Ⅱ': '수학',
  '통사': '통합사회', '통합사회': '통합사회', '사회': '통합사회',
  '통과': '통합과학', '통합과학': '통합과학', '과학': '통합과학',
  '한국사': '한국사', '한사': '한국사',
  '생윤': '통합사회', '생활과윤리': '통합사회', '윤사': '통합사회', '윤리와사상': '통합사회',
};
function normSubject_(s) {
  const k = String(s || '').replace(/\s+/g, '');
  return SUBJECT_ALIASES[k] || cleanTitle_(s);
}

/** "○", "o", "동그라미", "세모", "엑스", "틀림", "?" → ○ △ × ? */
function normResult_(s) {
  const t = String(s || '').replace(/\s+/g, '').toLowerCase();
  if (!t) return '';
  if (/^(○|o|0|동그라미|맞음|맞춤|성공|독립해결)$/.test(t)) return '○';
  if (/^(△|세모|애매|불안정|힌트)/.test(t)) return '△';
  if (/^(×|x|엑스|틀림|틀렸|실패|못풂)/.test(t)) return '×';
  if (/^(\?|물음표|모름|보류)/.test(t)) return '?';
  return '';
}

/** "7강", "7~8강", "OT" → 숫자(마지막 강) 또는 '' */
function lectureNo_(s) {
  const m = String(s || '').match(/(\d+)\s*(?:[-~]\s*(\d+))?\s*강/);
  return m ? Number(m[2] || m[1]) : '';
}

const MATH_PARTS_RE = /^(대수|미적분Ⅰ|미적분1|미적분|미적|확통|확률과통계|수학Ⅰ|수학Ⅱ|수1|수2)$/;

/** 단원 칸에 과목 이름(대수 등)이 오면 강좌 이름 앞으로: unit '대수' + course 'FOUNDATION' → '대수 FOUNDATION' */
function normStudyItem_(it) {
  const u = String(it.unit || '').replace(/\s+/g, '');
  if (MATH_PARTS_RE.test(u)) {
    if (!it.course) it.course = it.unit;
    else if (squash_(it.course).indexOf(squash_(it.unit)) < 0) it.course = it.unit + ' ' + it.course;
    it.unit = '';
  }
  return it;
}

/**
 * 같은 문장에서 쪼개진 공부 항목 합치기 (AI가 매번 다르게 나눠도 결과는 같게)
 * 같은 과목·시제이고 강좌가 같거나 한쪽이 다른 쪽에 포함되면 하나로
 */
function mergeStudyItems_(items) {
  const out = [];
  items.forEach(function (it) {
    if (it.kind !== '공부') { out.push(it); return; }
    normStudyItem_(it);
    const prev = out.filter(function (x) { return x.kind === '공부'; }).pop();
    const sameSubj = prev && normSubject_(prev.subject) === normSubject_(it.subject) && (prev.tense || '') === (it.tense || '');
    const pc = prev ? squash_(prev.course) : '', ic = squash_(it.course);
    const sameCourse = prev && (!pc || !ic || pc.indexOf(ic) >= 0 || ic.indexOf(pc) >= 0);
    if (!sameSubj || !sameCourse) { out.push(it); return; }
    const join = function (a, b) { a = String(a || ''); b = String(b || ''); return !a ? b : (!b || a.indexOf(b) >= 0 ? a : a + ', ' + b); };
    prev.course = pc.length >= ic.length ? prev.course : it.course;
    prev.lecture = prev.lecture || it.lecture;
    prev.unit = join(prev.unit, it.unit);
    prev.study_type = join(prev.study_type, it.study_type);
    prev.result = prev.result || it.result;
    prev.detail = join(prev.detail, it.detail);
    prev.date_text = prev.date_text || it.date_text;
  });
  return out;
}

function logStudy_(it, ctx) {
  const d = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, true) : null;
  const date = d && d.date ? d.date : ymd_(ctx.now);
  const subject = normSubject_(it.subject);
  const course = cleanTitle_(it.course);
  const unit = cleanTitle_(it.unit);
  const detail = cleanTitle_(it.detail);
  const type = cleanTitle_(it.study_type);
  const result = normResult_(it.result);
  const lec = lectureNo_(it.lecture) || lectureNo_(it.unit);
  const incomplete = /(못\s*(했|함|끝)|미완|덜\s*(했|함)|다\s*못)/.test(detail + ' ' + it.detail);
  const status = incomplete ? 'INCOMPLETE' : 'CONFIRMED';

  addRow_(STUDY_SHEET, [date, subject, unit, detail, ctx.row, type, result, status, course, lec]);

  const parts = [subject, course, lec ? lec + '강' : '', unit, result].filter(String);
  const notes = [];

  // 진도 위치 갱신 (실제 끝낸 강만)
  if (status === 'CONFIRMED' && course && lec) {
    const p = updateProgress_(subject, course, lec, date, ctx.row);
    if (p.ambiguous) notes.push('진도는 안 올림: 강좌 이름이 애매함 (' + p.ambiguous.join(' / ') + ') 확인 필요');
    else notes.push('진도 ' + p.current + (p.total ? '/' + p.total : '') + (p.added ? ' (진도 탭에 새 강좌 추가)' : ''));
  }

  // 복습
  if (/복습|회상|재풀이/.test(type) && status === 'CONFIRMED') {
    const m = markReview_(subject, unit || course, result, date);
    notes.push(m);
  } else if (status === 'CONFIRMED' && REVIEW_SUBJECTS.indexOf(subject) >= 0 && (unit || (course && lec))) {
    const rv = addReview_(subject, reviewRange_(course, lec, unit), date, ctx.row);
    if (rv) notes.push('복습 D+' + REVIEW_DAYS[0] + ' ' + prettyDate_(rv.next));
  } else if (status === 'CONFIRMED' && REVIEW_SUBJECTS.indexOf(subject) >= 0) {
    notes.push('범위가 없어서 복습은 안 만듦 (범위 확인 필요)');
  }
  if (status === 'INCOMPLETE') notes.push('미완료로 기록');

  return {
    kind: '공부', memo: [status].concat(parts, notes).join(' / '),
    message: '📚 ' + (parts.length ? parts.join(' ') : '공부 기록') + (notes.length ? ' · ' + notes.join(' · ') : '') + (date !== ymd_(ctx.now) ? ' (' + prettyDate_(date) + ')' : ''),
  };
}

function reviewRange_(course, lec, unit) {
  return [course && lec ? course + ' ' + lec + '강' : '', unit].filter(String).join(' · ');
}

// ── 진도 ────────────────────────────────────────────────
function readProgressRows_() {
  const sh = sheet_(PROGRESS_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 7).getValues().map(function (v, i) {
    return { row: i + 2, subject: String(v[0] || ''), course: cleanTitle_(v[1]), total: Number(v[2]) || '', current: Number(v[3]) || 0, known: String(v[3] === null || v[3] === undefined ? '' : v[3]).trim() !== '', updated: toDateStr_(v[4]), memo: String(v[6] || '') };
  });
}

/** 강좌 이름으로 진도 행을 찾아 현재 강을 올린다 (내려가진 않음). 없으면 새 행 */
function planActive_(course, date) {
  const c = squash_(course);
  return PLAN.some(function (p) { return squash_(p.course) === c && p.start && p.end && date >= p.start && date <= p.end; });
}

/** 강좌 이름에 맞는 진도 행들. 정확히 같은 게 없으면 포함 관계, 여러 개면 그날 진행 중인 강좌 하나로 좁힘 */
function progressHits_(course, date, rows) {
  const c = squash_(course);
  rows = rows || readProgressRows_();
  let hits = rows.filter(function (p) { return squash_(p.course) === c; });
  if (!hits.length) {
    hits = rows.filter(function (p) {
      const pc = squash_(p.course);
      return pc && (pc.indexOf(c) >= 0 || c.indexOf(pc) >= 0);
    });
  }
  if (hits.length > 1) {
    const act = hits.filter(function (p) { return planActive_(p.course, date); });
    if (act.length === 1) hits = act; // 오늘 진행 중인 강좌 하나면 그걸로
  }
  return hits;
}

function updateProgress_(subject, course, lec, date, srcRow) {
  const hits = progressHits_(course, date);
  if (hits.length > 1) return { ambiguous: hits.map(function (p) { return p.course; }) };
  const hit = hits[0];
  if (!hit) {
    addRow_(PROGRESS_SHEET, [subject, course, '', lec, date, '', '바미 ' + srcRow + '행']);
    return { current: lec, total: '', added: true };
  }
  if (lec > hit.current) sheet_(PROGRESS_SHEET).getRange(hit.row, 4, 1, 2).setValues([[lec, date]]);
  return { current: Math.max(lec, hit.current), total: hit.total };
}

/** 커리큘럼 좌표(브리핑 엔진 31장)로 진도 탭 채우기. 진도 탭이 비어 있을 때만. 한 번만 직접 실행 */
function seedCurriculum() {
  if (readProgressRows_().length) {
    Logger.log('진도 탭에 이미 내용이 있어서 안 넣음');
    return;
  }
  const rows = [
    ['수학', '대수 FOUNDATION', 33, '', '', 'A', '김기현 22개정'],
    ['수학', '미적분Ⅰ FOUNDATION', 28, '', '', 'A', '김기현 22개정'],
    ['수학', '확통 FOUNDATION', 22, '', '', 'A', '김기현 22개정 (표시 차이 있음)'],
    ['수학', '대수 KICK-OFF', 22, '', '', 'A', '김기현 22개정'],
    ['수학', '미적분Ⅰ KICK-OFF', 18, '', '', 'A', '김기현 22개정'],
    ['수학', '확통 KICK-OFF', 16, '', '', 'A', '김기현 22개정'],
    ['통합사회', '잘 생긴 개념완성', 42, '', '', 'A', '김종익 2028, 업로드 중'],
    ['통합과학', 'Build Up 암기편', 13, '', '', 'A', '장풍'],
    ['통합과학', 'Build Up 이해편', 15, '', '', 'A', '장풍'],
    ['통합과학', 'Build Up 모의고사', 5, '', '', 'A', '장풍, 5회'],
    ['영어', '시작해 품사편', '', '', '', '', '현재 사용 중, 총 강수 확인 필요'],
  ];
  rows.forEach(function (r) { addRow_(PROGRESS_SHEET, r); });
  Logger.log('진도 탭에 ' + rows.length + '줄 넣음. 현재 강은 비어 있음 (실제 진도를 말하면 채워짐)');
}

// ── 복습 ────────────────────────────────────────────────
function readReviewRows_() {
  const sh = sheet_(REVIEW_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 10).getValues().map(function (v, i) {
    const stage = Number(v[4]) || 0;
    return {
      row: i + 2, id: String(v[0] || ''), subject: String(v[1] || ''), range: cleanTitle_(v[2]), d0: toDateStr_(v[3]),
      stage: stage, days: REVIEW_DAYS[stage] || '', next: toDateStr_(v[5]), status: String(v[6] || '').trim(),
      lastResult: String(v[7] || ''), history: String(v[8] || ''),
    };
  });
}

function addReview_(subject, range, d0, srcRow) {
  if (!range) return null;
  const r = squash_(range);
  const dup = readReviewRows_().some(function (x) { return x.status === '대기' && x.subject === subject && squash_(x.range) === r; });
  if (dup) return null;
  const next = addDaysYmd_(d0, REVIEW_DAYS[0]);
  addRow_(REVIEW_SHEET, ['R' + d0.replace(/-/g, '') + '-' + srcRow, subject, range, d0, 0, next, '대기', '', '', srcRow]);
  return { next: next };
}

/** 복습했다고 말하면: 이력 남기고 다음 단계로. 판정(○△×)은 기록만 하고 간격엔 아직 반영 안 함 (보류 중) */
function markReview_(subject, target, result, date) {
  const t = squash_(target);
  if (!t) return '어느 범위 복습인지 몰라서 복습 표엔 반영 안 함';
  const cands = readReviewRows_().filter(function (x) {
    const r = squash_(x.range);
    return x.status === '대기' && (!subject || x.subject === subject) && r && (r.indexOf(t) >= 0 || t.indexOf(r) >= 0);
  }).sort(function (a, b) { return a.next < b.next ? -1 : 1; });
  if (!cands.length) return '복습 표에 ' + target + ' 없음 (기록만 함)';
  const x = cands[0];
  const hist = (x.history ? x.history + ' / ' : '') + 'D+' + x.days + ' ' + date.slice(5) + (result ? ' ' + result : '') + (date !== x.next ? ' (예정 ' + x.next.slice(5) + ')' : '');
  const stage = x.stage + 1;
  const done = stage >= REVIEW_DAYS.length;
  const next = done ? '' : addDaysYmd_(x.d0, REVIEW_DAYS[stage]);
  sheet_(REVIEW_SHEET).getRange(x.row, 5, 1, 5).setValues([[stage, next, done ? '완료' : '대기', result, hist]]);
  return done ? '복습 전 단계 완료' : '복습 D+' + x.days + ' 완료 → 다음 D+' + REVIEW_DAYS[stage] + ' ' + prettyDate_(next);
}

/** 오늘 복습할 것 / 밀린 것 (밀린 건 오늘로 쌓지 않음) */
function dueReviews_(today) {
  const open = readReviewRows_().filter(function (r) { return r.status === '대기' && r.next && r.next <= today; });
  return {
    today: open.filter(function (r) { return r.next === today; }),
    late: open.filter(function (r) { return r.next < today; }).sort(function (a, b) { return a.next < b.next ? -1 : 1; }),
  };
}

/** 오늘 복습을 캘린더에 하루 1건 (종일). 같은 날 두 번 만들지 않음 */
function writeReviewEvent_(today, items) {
  const key = 'REVIEW_EVENT_' + today;
  if (prop_(key)) return;
  const title = '📖 복습 ' + items.length + '개: ' + items.slice(0, 3).map(function (r) { return r.subject + ' ' + r.range; }).join(', ') + (items.length > 3 ? ' …' : '');
  const ev = studyCal_().createAllDayEvent(cleanTitle_(title) || '복습', new Date(atKst_(today, 12, 0))); // 진짜 일정 캘린더 말고 공부 캘린더로
  ev.removeAllReminders();
  PropertiesService.getScriptProperties().setProperty(key, ev.getId());
}


// ── 진도 체크 (페이지에서 "다음 강" 체크) ──────────────
/** 진도 탭 row 강좌의 다음 강을 끝낸 것으로: 기록 탭에 원문을 남기고 공부 기록과 같은 길로 처리 */
function completeNextLecture_(progressRow, now) {
  const p = readProgressRows_().filter(function (x) { return x.row === progressRow; })[0];
  if (!p) return { ok: false, message: '없는 진도 행' };
  const n = p.current + 1;
  if (p.total && n > p.total) return { ok: false, message: p.course + '은 이미 완강' };
  const text = p.course + ' ' + n + '강 끝 (오늘 페이지에서 체크)';
  const log = sheet_(LOG_SHEET);
  log.appendRow([now, text, '', '', 'page']);
  const row = log.getLastRow();
  const it = blankItem_('공부');
  it.subject = p.subject; it.course = p.course; it.lecture = n + '강'; it.study_type = '강의'; it.tense = '완료';
  const res = logStudy_(it, { now: now, row: row, text: text, loc: null, lastDate: '', lastTime: '', lastFindDate: '' });
  log.getRange(row, 4).setValue('[공부] ' + res.memo);
  return { ok: true, message: res.message };
}

// ── 교재 ────────────────────────────────────────────────
/**
 * 커리큘럼 문서에서 확인된 교재 + 필요 시점(문서의 월별 가안 기준).
 * 가격·코드는 문서에 확인된 것만. 수학 교재명은 문서에 없어서 '확인 필요'.
 */
const BOOK_LIST = [
  ['김기현 22개정 대수 FOUNDATION 교재', '수학', '대수 FOUNDATION', '2026-10-20', '', '교재명·가격 확인 필요 (메가 강좌 페이지)'],
  ['수능 통합과학 BUILD UP 암기편 [29916]', '통합과학', 'Build Up 암기편', '2026-11-01', 10000, '48쪽, 메인 읽기 자료'],
  ['(통합사회) 2028 잘 생긴 개념완성 [30349]', '통합사회', '잘 생긴 개념완성', '2026-11-19', '', '11/19 입고 예정'],
  ['김기현 22개정 미적분Ⅰ FOUNDATION 교재', '수학', '미적분Ⅰ FOUNDATION', '2026-12-01', '', '교재명·가격 확인 필요'],
  ['수능 통합과학 BUILD UP 이해편 [29879]', '통합과학', 'Build Up 이해편', '2026-12-01', 12000, '88쪽, 고난도 5주제'],
  ['김기현 22개정 확통 FOUNDATION 교재', '수학', '확통 FOUNDATION', '2027-01-01', '', '교재명·가격 확인 필요'],
  ['수능 통합과학 BUILD UP 모의고사 [29917]', '통합과학', 'Build Up 모의고사', '2027-02-01', 30000, '5회, OMR 포함. 한 달에 몰아 풀지 말 것'],
];

/** 교재 탭 채우기. 교재 탭이 비어 있을 때만. 한 번만 직접 실행 */
function seedBooks() {
  if (readBookRows_().length) {
    Logger.log('교재 탭에 이미 내용이 있어서 안 넣음');
    return;
  }
  BOOK_LIST.forEach(function (b) { addRow_(BOOK_SHEET, [b[0], b[1], b[2], b[3], '필요', b[4], b[5]]); });
  Logger.log('교재 탭에 ' + BOOK_LIST.length + '줄 넣음. 이미 있는 책은 페이지에서 [있음]을 눌러줘');
}

function readBookRows_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(BOOK_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues().map(function (v, i) {
    return { row: i + 2, name: String(v[0] || ''), subject: String(v[1] || ''), course: String(v[2] || ''), need: toDateStr_(v[3]), status: String(v[4] || '').trim(), price: v[5], memo: String(v[6] || '') };
  }).filter(function (b) { return b.name; });
}

// ════════ Ask.gs ════════
/**
 * 질문 — 쌓인 기록으로 답하기 ("이번 주 운동 몇 번 했어?", "그 아이디어 뭐였지?", "수학 진도 어디야?")
 *
 * 투트랙
 *   코드: 기간·키워드로 관련 행만 골라 오고, 숫자(횟수·합계·평균)는 직접 계산
 *   AI:  고른 행과 계산값만 보고 짧게 답함. 계산은 안 함, 없는 건 없다고 함
 *   AI가 실패하면 코드가 계산값과 관련 행을 그대로 보여줌
 */

const ASK_MAX_ROWS = 60;

// ── 식단 질문은 AI 없이 코드로 바로 ("칼로리 몇 남았어?", "오늘 단백질 얼마 먹었어?") ──
const DIET_Q_WORD = /(칼로리|kcal|열량|단백질|탄수|지방|탄단지|섭취|식단|먹은\s*거|먹었|남은)/i;
const DIET_Q_ASK = /(몇|얼마|남았|남은|\?|어때|확인|알려|봐줘|보여)/;

function isDietQuestion_(text) {
  const t = String(text || '');
  return DIET_Q_WORD.test(t) && DIET_Q_ASK.test(t) && !/(먹을까|추천|뭐\s*먹)/.test(t);
}

/** 단축어 입력이 식단 질문이면 AI 추출을 건너뜀 */
function fastAsk_(text) {
  const food = foodLookupName_(text);
  if (food) {
    const f = blankItem_('질문');
    f.detail = String(text).trim();
    f.title = '__food';
    f.food = food;
    return [f];
  }
  if (!isDietQuestion_(text)) return null;
  const it = blankItem_('질문');
  it.detail = String(text).trim();
  it.title = '__diet';
  if (/어제/.test(text)) it.date_text = '어제';
  return [it];
}

/** 그날 먹은 양 vs 목표 (코드 계산만) */
function dietAnswer_(date, now) {
  const d = dietToday_(date);
  if (!d.ok) return '⚠️ 식단 시트를 못 읽음';
  let b = null;
  try { b = bodyModel_(date, d); } catch (err) { b = null; }
  const t = b && b.target;
  const isToday = date === ymd_(now);
  const lines = [];
  const head = (isToday ? '오늘' : prettyDate_(date)) + ' ' + d.kcal.toLocaleString() + (t ? ' / ' + t.kcal.toLocaleString() : '') + 'kcal';
  if (t) {
    const left = t.kcal - d.kcal;
    lines.push('🍚 ' + head + ' · ' + (left >= 0 ? '남은 ' + left.toLocaleString() + 'kcal' : Math.abs(left).toLocaleString() + 'kcal 넘음'));
    const pLeft = t.protein[0] - d.protein;
    lines.push('단백질 ' + d.protein + ' / ' + t.protein[0] + '~' + t.protein[1] + 'g' + (pLeft > 0 ? ' (' + pLeft + 'g 더)' : ' ✓') + ' · 탄 ' + d.carb + ' · 지 ' + d.fat);
  } else {
    lines.push('🍚 ' + head + ' (목표 없음: 인바디 기록 필요)');
    lines.push('단백질 ' + d.protein + 'g · 탄 ' + d.carb + ' · 지 ' + d.fat);
  }
  lines.push(d.meals.length ? d.meals.map(function (m) { return m.meal + ' ' + m.foods; }).join(' / ') : (isToday ? '아직 기록 없음' : '기록 없음'));
  if (t) lines.push('목표 기준: ' + t.src + ' 유지 ' + t.tdee.toLocaleString() + ' − ' + DEFICIT_KCAL);
  return lines.join('\n');
}

function answerQuestion_(it, ctx) {
  if (it.title === '__food') return { kind: '질문', memo: '식품DB ' + it.food, message: foodLookup_(it.food) };
  if (it.title === '__diet' || isDietQuestion_(it.detail || ctx.text)) {
    const date = /어제/.test(it.date_text || ctx.text) ? addDaysYmd_(ymd_(ctx.now), -1) : ymd_(ctx.now);
    return { kind: '질문', memo: '식단 ' + date, message: dietAnswer_(date, ctx.now), diet: { date: date } };
  }
  const q = cleanTitle_(it.detail || it.title || ctx.text);
  let range = null;
  if (it.date_text) {
    range = queryRange_(it.date_text, ctx.now);
    if (!range) return { kind: '질문', memo: '기간 못 읽음', message: '⚠️ 언제 기록인지 못 읽음 (' + it.date_text + ')' };
  }
  const keywords = String(it.title || '').split(/[\s,·/]+/).map(squash_).filter(function (k) { return k.length >= 2; });
  if (!range && !keywords.length) range = { from: addDaysYmd_(ymd_(ctx.now), -6), to: ymd_(ctx.now) };

  const rows = collectRows_(range, keywords, ctx.row);
  const stats = computeStats_(rows, range);
  const facts = rows.slice(-ASK_MAX_ROWS).map(function (r) { return '[' + r.tab + '] ' + r.date + ' ' + r.text; });

  const label = (range ? range.from.slice(5) + '~' + range.to.slice(5) + ' ' : '') + (keywords.length ? keywords.join(' ') : '');
  let answer = '';
  try {
    answer = askClaude_(q, facts, stats, ctx.now);
  } catch (err) {
    answer = '';
  }
  if (!answer) {
    // AI가 안 되면 코드가 찾은 그대로
    const top = facts.slice(-5).join('\n');
    answer = (stats.length ? stats.join(' / ') + '\n' : '') + (top || '관련 기록 없음');
  }
  return { kind: '질문', memo: label + ' 행 ' + rows.length, message: '🔎 ' + answer };
}

/** 각 탭에서 기간·키워드에 맞는 행. {tab, date, text} 날짜순 */
function collectRows_(range, keywords, skipLogRow) {
  const inRange = function (d) { return !range || (d && d >= range.from && d <= range.to); };
  const hasKw = function (text) {
    if (!keywords.length) return true;
    const s = squash_(text);
    return keywords.some(function (k) { return s.indexOf(k) >= 0; });
  };
  const out = [];
  const read = function (name, cols, fn) {
    const sh = SpreadsheetApp.getActive().getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    sh.getRange(2, 1, sh.getLastRow() - 1, cols).getValues().forEach(function (v, i) {
      const r = fn(v, i + 2);
      if (!r || !inRange(r.date) || !hasKw(name + ' ' + r.text)) return;
      r.tab = name;
      r.text = String(r.text).replace(/\s+/g, ' ').slice(0, 140);
      out.push(r);
    });
  };
  read(LOG_SHEET, 4, function (v, row) {
    if (row === skipLogRow) return null;
    return { date: toDateStr_(v[0]), text: v[1] + (v[3] ? ' → ' + v[3] : '') };
  });
  read(EVENT_SHEET, 7, function (v) { return { date: toDateStr_(v[1]) || toDateStr_(v[8]), text: [v[2], v[3], v[4], v[5]].filter(String).join(' ') }; });
  read(TODO_SHEET, 5, function (v) { if (v[3] === '정정') return null; return { date: toDateStr_(v[0]), text: v[1] + ' (' + v[3] + (v[2] ? ', 기한 ' + toDateStr_(v[2]) : '') + ')' }; });
  read(PURCHASE_SHEET, 4, function (v) { if (v[3] === '정정') return null; return { date: toDateStr_(v[0]), text: v[1] + ' (' + v[3] + ')' }; });
  read(WORKOUT_SHEET, 6, function (v) { if (v[5] === '정정') return null; return { date: toDateStr_(v[0]), text: [v[1], v[2], v[3] ? v[3] + '분' : ''].filter(String).join(' '), minutes: Number(v[3]) || 0, kind: '운동' }; });
  read(SLEEP_SHEET, 7, function (v) { if (v[6] === '정정') return null; return { date: toDateStr_(v[0]), text: '잠 ' + v[1] + ' 기상 ' + v[2] + (v[3] !== '' ? ' ' + v[3] + '시간' : '') + (v[4] ? ' ' + v[4] : ''), hours: v[3] === '' ? null : Number(v[3]), kind: '수면' }; });
  read(BODY_SHEET, 7, function (v) { if (v[6] === '정정') return null; return { date: toDateStr_(v[0]), text: '체중 ' + v[1] + 'kg' + (v[2] ? ' 체지방 ' + v[2] : '') + (v[3] ? ' 제지방 ' + v[3] : ''), kind: '체중' }; });
  read(STUDY_SHEET, 10, function (v) { if (v[7] === '정정') return null; return { date: toDateStr_(v[0]), text: [v[1], v[8], v[9] ? v[9] + '강' : '', v[2], v[3], v[5], v[6], v[7]].filter(String).join(' '), subject: String(v[1]), kind: '공부' }; });
  read(EATOUT_SHEET, 8, function (v) { if (v[7] === '정정') return null; return { date: toDateStr_(v[0]), text: [v[1], v[2], v[5]].filter(String).join(' ') }; });
  read(PROGRESS_SHEET, 5, function (v) { return { date: toDateStr_(v[4]) || (range ? range.to : ''), text: v[0] + ' ' + v[1] + ' 현재 ' + (v[3] || '?') + '/' + (v[2] || '?') + '강' }; });
  read(REVIEW_SHEET, 9, function (v) { return { date: toDateStr_(v[5]) || toDateStr_(v[3]), text: v[1] + ' ' + v[2] + ' 다음 ' + toDateStr_(v[5]) + ' ' + v[6] + (v[8] ? ' / ' + v[8] : '') }; });
  try {
    const dsh = SpreadsheetApp.openById(DIET_SHEET_ID).getSheetByName('기록');
    if (dsh && dsh.getLastRow() >= 2) {
      dietLogRows_(dsh).forEach(function (v) {
        const r = { date: toDateStr_(v[1]), text: v[2] + ' ' + v[5] + ' ' + v[8] + (v[10] || '') + ' ' + Math.round(Number(v[15]) || 0) + 'kcal', kcal: Number(v[15]) || 0, kind: '식단', tab: '식단' };
        if (inRange(r.date) && hasKw('식단 ' + r.text)) out.push(r);
      });
    }
  } catch (err) {
    // 식단 시트를 못 읽어도 나머지로 답함
  }
  return out.sort(function (a, b) { return (a.date || '') < (b.date || '') ? -1 : 1; });
}

/** 숫자는 코드가 계산해서 AI에 넘긴다 */
function computeStats_(rows, range) {
  const out = [];
  const by = function (kind) { return rows.filter(function (r) { return r.kind === kind; }); };
  const days = function (list) { const s = {}; list.forEach(function (r) { s[r.date] = true; }); return Object.keys(s).length; };
  const w = by('운동');
  if (w.length) out.push('운동 ' + w.length + '회(' + days(w) + '일), 기록된 시간 합계 ' + w.reduce(function (a, r) { return a + r.minutes; }, 0) + '분');
  const sl = by('수면').filter(function (r) { return r.hours !== null && isFinite(r.hours); });
  if (sl.length) out.push('수면 기록 ' + sl.length + '일, 평균 ' + (Math.round(sl.reduce(function (a, r) { return a + r.hours; }, 0) / sl.length * 10) / 10) + '시간');
  const st = by('공부');
  if (st.length) {
    const cnt = {};
    st.forEach(function (r) { cnt[r.subject || '기타'] = (cnt[r.subject || '기타'] || 0) + 1; });
    out.push('공부 기록 ' + st.length + '건: ' + Object.keys(cnt).map(function (k) { return k + ' ' + cnt[k]; }).join(', '));
  }
  const dt = by('식단');
  if (dt.length) {
    const per = {};
    dt.forEach(function (r) { per[r.date] = (per[r.date] || 0) + r.kcal; });
    const ds = Object.keys(per);
    out.push('식단 기록 ' + ds.length + '일, 하루 평균 ' + Math.round(ds.reduce(function (a, d) { return a + per[d]; }, 0) / ds.length) + 'kcal');
  }
  if (range) out.unshift('기간 ' + range.from + ' ~ ' + range.to);
  return out;
}

function askClaude_(question, facts, stats, now) {
  const system = [
    '너는 개인 비서 바미야. 아래 [계산값]과 [기록]만 근거로 한국어로 짧게 답해 (3~6줄).',
    '- 숫자는 [계산값]에 있는 것만 써. 직접 더하거나 세지 마.',
    '- [기록]에 없는 건 "기록에 없음"이라고 해. 추측·평가·조언은 하지 마.',
    '- 일정·할 일은 날짜와 함께 말해.',
    '오늘: ' + Utilities.formatDate(now, TZ, 'yyyy-MM-dd') + ' (' + dowOf_(now) + ')',
  ].join('\n');
  const user = '질문: ' + question + '\n\n[계산값]\n' + (stats.join('\n') || '없음') + '\n\n[기록]\n' + (facts.join('\n') || '없음');
  const out = callClaudeText_(system, user, 600, '질문');
  return out.trim();
}

// ════════ Fix.gs ════════
/**
 * 바로잡기 — 잘못 분류된 입력을 되돌리고 바른 종류로 다시 처리한다.
 *   말로: "방금 거 아이디어야"  /  페이지: 최근 입력의 [고치기]
 * 원칙: 행은 지우지 않는다. 그 원문(기록행)이 만든 것들을 '정정' 상태로 바꾸고 이력을 남긴다.
 *   캘린더 일정은 실제로 지운다 (알림이 울리면 안 되니까).
 *   진도 탭과 식단 시트는 원문과 연결 고리가 없어서 자동으로 못 되돌림 → 알려줌.
 */

/** 같은 원문에서 나온 행: [탭, 기록행 열, 상태 열] (1부터) */
const UNDO_MAP = [
  ['일정', 8, 6], ['할일', 6, 4], ['구매', 5, 4], ['복습', 10, 7],
  ['운동', 5, 6], ['수면', 6, 7], ['공부', 5, 8], ['외식', 7, 8], ['체중', 6, 7],
];

/** 말로 바로잡기: 지금 입력 바로 앞의 입력을 고친다 */
function correctLast_(it, ctx) {
  const kind = normFixKind_(it.title || it.detail);
  if (!kind) return { kind: '정정', memo: '종류 못 읽음', message: '⚠️ 뭘로 바꿀지 못 읽음 (아이디어/기록/할일/일정/구매 중에 말해줘)' };
  const sh = sheet_(LOG_SHEET);
  for (let r = ctx.row - 1; r >= 2; r--) {
    const memo = String(sh.getRange(r, 4).getValue() || '');
    if (/^\[정정\]/.test(memo)) continue; // 바로잡기 명령 자체는 건너뜀
    const res = correctRow_(r, kind, ctx.now);
    return { kind: '정정', memo: r + '행 → ' + kind, message: res.message };
  }
  return { kind: '정정', memo: '고칠 입력 없음', message: '⚠️ 고칠 입력을 못 찾음' };
}

function normFixKind_(s) {
  const t = String(s || '').replace(/\s+/g, '');
  const alias = { '할일': '할일', '할 일': '할일', '투두': '할일', '일정': '일정', '약속': '일정', '아이디어': '아이디어', '생각': '아이디어',
    '기록': '기록', '메모': '기록', '구매': '구매', '살것': '구매', '쇼핑': '구매', '조사': '조사', '식단': '식단', '운동': '운동', '공부': '공부' };
  if (alias[t]) return alias[t];
  const hit = FIX_KINDS.filter(function (k) { return t.indexOf(k) >= 0; })[0];
  return hit || '';
}

/**
 * 기록 탭 row 번째 입력을 kind 로 바로잡는다. 반환 {ok, message}
 * 1) 그 입력이 만든 것 되돌리기  2) 바른 종류로 다시 처리  3) 기록 탭 메모에 이력
 */
function correctRow_(row, kind, now) {
  if (FIX_KINDS.indexOf(kind) < 0) return { ok: false, message: '⚠️ 바꿀 수 없는 종류: ' + kind };
  const log = sheet_(LOG_SHEET);
  if (row < 2 || row > log.getLastRow()) return { ok: false, message: '⚠️ 없는 행: ' + row };
  const v = log.getRange(row, 1, 1, 4).getValues()[0];
  const text = String(v[1] || '').trim();
  const oldMemo = String(v[3] || '');
  if (!text) return { ok: false, message: '⚠️ 빈 입력이라 못 고침' };

  const undone = undoRow_(row);
  const notes = [];
  if (/\[(식단|외식)\]/.test(oldMemo)) notes.push('식단 시트에 들어간 건 직접 확인해줘');
  if (/진도 \d/.test(oldMemo)) notes.push('진도 탭 현재 강은 직접 확인해줘');

  // 다시 처리
  const ctx = { now: now, row: row, text: text, loc: null, lastDate: '', lastTime: '', lastFindDate: '' };
  let results;
  if (kind === '아이디어' || kind === '기록') {
    results = [{ kind: kind, memo: cleanTitle_(text).slice(0, 60), message: kind === '아이디어' ? '💡 아이디어로 저장' : '📝 기록으로 저장' }];
  } else {
    let items;
    try {
      items = mergeStudyItems_(extractWithClaude_(text, now, kind));
    } catch (err) {
      items = null;
    }
    if (!items || !items.length) {
      // AI가 안 되면 원문 통째로 그 종류 하나로
      const it = blankItem_(kind);
      it.title = cleanTitle_(text);
      items = [it];
    }
    results = items.map(function (it) {
      try {
        return handleItem_(it, ctx);
      } catch (err) {
        return { kind: kind, memo: '처리 오류: ' + err.message, message: '⚠️ 처리 오류: ' + err.message };
      }
    });
  }
  const newMemo = '[정정→' + kind + '] ' + results.map(function (r) { return ('[' + r.kind + '] ' + (r.memo || '')).trim(); }).join(' / ') +
    ' (이전: ' + oldMemo.slice(0, 80) + ')';
  log.getRange(row, 4).setValue(newMemo);

  const lines = ['↩️ 바로잡음: "' + text.slice(0, 20) + (text.length > 20 ? '…' : '') + '" → ' + kind + (undone.length ? ' (되돌린 것: ' + undone.join(', ') + ')' : '')];
  results.forEach(function (r) { if (r.message) lines.push(r.message); });
  notes.forEach(function (n) { lines.push('⚠️ ' + n); });
  return { ok: true, message: mergePurchaseLines_(lines).join('\n') };
}

/** row 원문이 만든 행들을 '정정'으로, 캘린더 일정은 삭제. 반환: 되돌린 것 이름 목록 */
function undoRow_(row) {
  const ss = SpreadsheetApp.getActive();
  const out = [];
  UNDO_MAP.forEach(function (m) {
    const sh = ss.getSheetByName(m[0]);
    if (!sh || sh.getLastRow() < 2) return;
    const width = Math.max(m[1], m[2], 9);
    const vals = sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues();
    vals.forEach(function (v, i) {
      if (String(v[m[1] - 1]) !== String(row)) return;
      if (String(v[m[2] - 1]) === '정정') return;
      if (m[0] === '일정' && String(v[5]) === '예정' && v[0]) {
        try {
          const cal = bamiCal_();
          const ev = normRepeat_(v[4]) ? cal.getEventSeriesById(String(v[0])) : cal.getEventById(String(v[0]));
          if (ev) { if (normRepeat_(v[4])) ev.deleteEventSeries(); else ev.deleteEvent(); }
        } catch (err) {
          // 캘린더에 이미 없으면 시트만 정정
        }
      }
      if (m[0] === '할일' && String(v[3]) === '열림' && v[6]) taskClose_(String(v[6]), '정정');
      sh.getRange(i + 2, m[2]).setValue('정정');
      out.push(m[0] + (m[0] === '일정' || m[0] === '할일' || m[0] === '구매' ? ' ' + cleanTitle_(m[0] === '일정' ? v[3] : v[1]) : ''));
    });
  });
  return out;
}

// ════════ Page.gs ════════
/**
 * '오늘' 페이지 — todayLink() 가 찍어 준 주소(?view=today&k=…)를 사파리에서 열고 홈 화면에 추가해서 씀.
 * 숫자·목록은 전부 코드가 시트·캘린더에서 계산 (AI 안 씀 → 비용 0).
 * 체크·고치기는 pageAction 으로 시트에 바로 반영.
 */

// ── 화면에 들어갈 값 계산 ──────────────────────────────
function todayModel_(now) {
  const key = 'PAGEM_' + ymd_(now);
  const cache = CacheService.getScriptCache();
  let m = null;
  const hit = cache.get(key);
  if (hit) { try { m = JSON.parse(hit); } catch (err) { m = null; } }
  if (!m) {
    m = baseModel_(now);
    try { cache.put(key, JSON.stringify(m), 600); } catch (err) { /* 너무 크면 캐시 안 함 */ }
  }
  m.now = Utilities.formatDate(now, TZ, 'MM/dd') + '(' + dowOf_(now) + ') ' + Utilities.formatDate(now, TZ, 'HH:mm');
  if (m.next) m.next.inMin = Math.round((m.next.start - now.getTime()) / 60000);
  m.suggest = suggestions_(m, now);
  return m;
}

/** 기록·체크가 생기면 화면 캐시를 버림 (다음에 열 때 새로 계산) */
function pageCacheClear_(now) {
  try { CacheService.getScriptCache().remove('PAGEM_' + ymd_(now || new Date())); } catch (err) { /* 무시 */ }
}

function baseModel_(now) {
  try { syncTasks_(); } catch (err) { /* Tasks 못 읽어도 화면은 뜸 */ }
  const today = ymd_(now), tomorrow = addDaysYmd_(today, 1), yesterday = addDaysYmd_(today, -1);
  const nowMs = now.getTime();
  const isReviewEv = function (ev) { return /^(📖 )?복습 \d+개/.test(ev.title); };
  const dayEvents = function (day) {
    const s = atKst_(day, 0, 0);
    return listEvents_(s, s + 86400000).filter(function (ev) { return (ev.day === day || !ev.allDay) && !isReviewEv(ev); });
  };
  const evLabel = function (ev) { return ev.allDay ? ev.title + ' (종일)' : ev.hm + ' ' + ev.title; };

  const todayEvs = dayEvents(today);
  const upcoming = listEvents_(nowMs, nowMs + 2 * 86400000).filter(function (ev) { return !ev.allDay && ev.start > nowMs && !isReviewEv(ev); });
  const next = upcoming[0] ? { label: (upcoming[0].day === today ? '' : prettyDate_(upcoming[0].day) + ' ') + upcoming[0].hm + ' ' + upcoming[0].title, start: upcoming[0].start, inMin: Math.round((upcoming[0].start - nowMs) / 60000) } : null;

  // 공부
  const studyRows = readStudyRows_();
  const weekStart = addDaysYmd_(today, -((DAYS.indexOf(dowOfYmd_(today)) - WEEK_START + 7) % 7));
  const weekCount = {};
  studyRows.filter(function (r) { return r.date >= weekStart && r.date <= today && r.status !== '정정'; })
    .forEach(function (r) { weekCount[r.subject || '기타'] = (weekCount[r.subject || '기타'] || 0) + 1; });
  const due = dueReviews_(today);
  const tutor = listEvents_(nowMs, nowMs + 14 * 86400000).filter(function (ev) { return !ev.allDay && /과외|수업/.test(ev.title); })[0];
  const study = {
    dday: Math.round((parseYmdKst_(EXAM_DATE).getTime() - parseYmdKst_(today).getTime()) / 86400000),
    reviewsToday: due.today.map(function (r) { return r.subject + ' ' + r.range + ' (D+' + r.days + ')'; }),
    reviewsLate: due.late.length,
    todayDone: studyRows.filter(function (r) { return r.date === today && r.status === 'CONFIRMED'; }).map(studyLabel_),
    incomplete: studyRows.filter(function (r) { return r.status === 'INCOMPLETE' && r.date >= addDaysYmd_(today, -6); }).map(studyLabel_),
    progress: readProgressRows_().map(function (p) {
      return {
        row: p.row, label: p.subject + ' ' + p.course, course: p.course, current: p.current, total: p.total, updated: p.updated,
        done: !!(p.total && p.current >= p.total),
        pct: p.total && p.current ? Math.min(100, Math.round(p.current / p.total * 100)) : null,
      };
    }),
    tutor: tutor ? prettyDate_(tutor.day) + ' ' + tutor.hm + ' ' + tutor.title : '',
    week: Object.keys(weekCount).map(function (k) { return k + ' ' + weekCount[k]; }),
  };

  const diet = dietToday_(today);
  const dayType = dayTypeOf_(todayEvs);
  const prog = readProgressRows_();
  const plan = planItems_(today, dayType, prog, planDone_(today));
  const timeline = planTimeline_(today, dayType, todayEvs, plan);
  const reviewItems = readReviewRows_().filter(function (r) { return r.status === '대기' && r.next === today; })
    .map(function (r) { return { row: r.row, label: r.subject + ' ' + r.range + ' D+' + r.days }; });
  let news = [];
  try { if (typeof aespaBriefLines_ === 'function') news = aespaBriefLines_(nowMs - 86400000, {}) || []; } catch (err) { news = []; }
  return {
    day: { ymd: today, type: dayType, typeName: DAY_TYPE_NAME[dayType] },
    plan: plan, timeline: timeline, reviewItems: reviewItems,
    weather: weatherToday_(now),
    morning: (function () { try { return morningLines_(now); } catch (err) { return []; } })(),
    news: news,
    now: Utilities.formatDate(now, TZ, 'MM/dd') + '(' + dowOf_(now) + ') ' + Utilities.formatDate(now, TZ, 'HH:mm'),
    next: next,
    today: todayEvs.map(evLabel),
    tomorrow: dayEvents(tomorrow).map(evLabel),
    study: study,
    diet: diet,
    body: safeBody_(today, diet),
    todos: readTodoRows_().filter(function (t) { return t.status === '열림'; })
      .sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : 1; })
      .map(function (t) { return { row: t.row, label: t.title + (t.due ? ' (~' + prettyDate_(t.due) + ')' : ''), late: t.due && t.due < today }; }),
    buys: readPurchaseRows_().filter(function (p) { return p.status === '살것'; }).map(function (p) { return { row: p.row, label: p.item }; }),
    life: lifeSummary_(yesterday, today),

    warnings: checkWarnings_(now),
    books: readBookRows_().filter(function (b) { return b.status !== '있음'; }).sort(function (a, b) { return a.need < b.need ? -1 : 1; }),
    recent: recentInputs_(10),
  };
}

/**
 * 바미 제안 — 말하지 않아도 먼저 챙기는 것. 전부 날짜·숫자 규칙 (코드)
 */
function suggestions_(m, now) {
  const today = ymd_(now), out = [];
  const daysBetween = function (a, b) { return Math.round((parseYmdKst_(b).getTime() - parseYmdKst_(a).getTime()) / 86400000); };
  m.books.forEach(function (b) {
    if (b.status === '필요' && b.need && daysBetween(today, b.need) <= 21) {
      out.push('📦 ' + b.name + ' 주문할 때 (필요 ' + prettyDate_(b.need) + (b.price ? ', ' + Number(b.price).toLocaleString() + '원' : '') + ')');
    } else if (b.status === '주문' && b.need && b.need <= today) {
      out.push('📦 ' + b.name + ' 왔어? 오면 [있음] 눌러줘');
    }
  });
  const started = {};
  m.study.progress.forEach(function (p) {
    started[squash_(p.course)] = p.current > 0;
    if (p.current > 0 && !p.done && p.updated && daysBetween(p.updated, today) >= 3) {
      out.push('⏸ ' + p.course + ' ' + daysBetween(p.updated, today) + '일째 그대로 (' + p.current + '강)');
    }
  });
  m.books.concat(readBookRows_().filter(function (b) { return b.status === '있음'; })).forEach(function (b) {
    const c = squash_(b.course);
    if (c in started && !started[c] && b.need && b.need <= today) out.push('▶ ' + b.course + ' 시작할 때 (계획 ' + prettyDate_(b.need) + ')');
  });
  if (m.study.reviewsLate >= 3) out.push('📖 밀린 복습 ' + m.study.reviewsLate + '개 — 오늘은 복습부터');
  if (m.study.tutor && m.study.tutor.indexOf(prettyDate_(addDaysYmd_(today, 1))) === 0) out.push('✏️ 내일 과외 — △·× 문제로 질문 2~3개 준비');
  const late = m.todos.filter(function (t) { return t.late; }).length;
  if (late) out.push('⏰ 기한 지난 할 일 ' + late + '개');
  if (!m.study.todayDone.length && Number(Utilities.formatDate(now, TZ, 'H')) >= 21) out.push('📝 오늘 공부 기록이 아직 없어 — 자기 전에 3줄 기록');
  if (m.body) bodySuggestions_(m.body, now).forEach(function (x) { out.push(x); });
  return out.filter(function (x, i, a) { return a.indexOf(x) === i; });
}

function readStudyRows_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(STUDY_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues().map(function (v) {
    return { date: toDateStr_(v[0]), subject: String(v[1] || ''), unit: String(v[2] || ''), detail: String(v[3] || ''), type: String(v[5] || ''), result: String(v[6] || ''), status: String(v[7] || 'CONFIRMED'), course: String(v[8] || ''), lec: v[9] };
  });
}
function studyLabel_(r) {
  return [r.subject, r.course, r.lec ? r.lec + '강' : '', r.unit, r.result].filter(String).join(' ') || r.detail;
}

/** 오늘 식단 합계 (식단 시트 기록 탭, 계산값 열) */
function dietToday_(today) {
  const out = { kcal: 0, carb: 0, protein: 0, fat: 0, meals: [], ok: true };
  try {
    const sh = SpreadsheetApp.openById(DIET_SHEET_ID).getSheetByName('기록');
    if (!sh || sh.getLastRow() < 2) return out;
    const byMeal = {};
    dietLogRows_(sh).forEach(function (v) {
      if (toDateStr_(v[1]) !== today) return;
      out.kcal += Number(v[15]) || 0; out.carb += Number(v[16]) || 0; out.protein += Number(v[17]) || 0; out.fat += Number(v[18]) || 0;
      (byMeal[v[2]] = byMeal[v[2]] || []).push(String(v[5] || v[3]));
    });
    ['아침', '점심', '저녁', '간식'].concat(Object.keys(byMeal)).forEach(function (m) {
      if (byMeal[m] && !out.meals.some(function (x) { return x.meal === m; })) out.meals.push({ meal: m, foods: byMeal[m].join(', ') });
    });
    ['kcal', 'carb', 'protein', 'fat'].forEach(function (k) { out[k] = Math.round(out[k]); });
  } catch (err) {
    out.ok = false;
  }
  return out;
}

/** 어제·오늘 운동 합계, 가장 최근 수면 */
function lifeSummary_(yesterday, today) {
  const ss = SpreadsheetApp.getActive();
  const out = { workout: [], sleep: '' };
  const w = ss.getSheetByName(WORKOUT_SHEET);
  if (w && w.getLastRow() >= 2) {
    w.getRange(2, 1, w.getLastRow() - 1, 6).getValues().forEach(function (v) {
      const d = toDateStr_(v[0]);
      if ((d === today || d === yesterday) && v[5] !== '정정') out.workout.push((d === today ? '오늘 ' : '어제 ') + [v[1], v[3] ? v[3] + '분' : ''].filter(String).join(' '));
    });
  }
  const s = ss.getSheetByName(SLEEP_SHEET);
  if (s && s.getLastRow() >= 2) {
    const rows = s.getRange(2, 1, s.getLastRow() - 1, 7).getValues().filter(function (v) {
      const d = toDateStr_(v[0]);
      return (d === today || d === yesterday) && v[6] !== '정정';
    });
    const v = rows.pop();
    if (v) out.sleep = (toDateStr_(v[0]) === today ? '오늘 ' : '어제 ') + [v[1] && v[1] + ' 잠', v[2] && v[2] + ' 기상', v[3] !== '' ? v[3] + '시간' : ''].filter(String).join(' · ');
  }
  return out;
}

/** 몸 엔진이 실패해도 페이지는 떠야 함 */
function safeBody_(today, diet) {
  try { return bodyModel_(today, diet); } catch (err) { return null; }
}

function recentInputs_(n) {
  const sh = sheet_(LOG_SHEET);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - n + 1);
  return sh.getRange(from, 1, last - from + 1, 4).getValues().map(function (v, i) {
    const t = v[0] instanceof Date ? Utilities.formatDate(v[0], TZ, 'MM/dd HH:mm') : String(v[0]).slice(5, 16);
    return { row: from + i, time: t, text: String(v[1] || ''), memo: String(v[3] || '') };
  }).reverse();
}

// ── 화면 그리기 ────────────────────────────────────────
function todayPage_(now, key) {
  const html = renderToday_(todayModel_(now), key, now);
  return HtmlService.createHtmlOutput(html).setTitle('바미').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ── 답 카드 화면 (단축어가 결과를 예쁘게 띄움) ──────────────────────
/*
 * 답이 목록(여러 줄)이거나 맛집 결과면, 보기 좋은 화면을 6시간 저장하고 id 를 돌려줌.
 * 단축어는 응답의 url 이 있으면 그 주소를 '웹 페이지 표시'로 띄우고, 없으면 글(message)을 그대로 보여줌.
 */
function saveReplyCard_(results, message, now) {
  const hasRows = results.some(function (r) { return (r.rows && r.rows.length) || r.diet; });
  const lines = String(message || '').split('\n').filter(function (x) { return x.trim(); });
  if (!hasRows && lines.length < 3) return '';
  const id = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  try {
    const inner = replyCardInner_(results, now);
    const cache = CacheService.getScriptCache();
    cache.put('CARD_' + id, replyCardShell_(inner, Utilities.formatDate(now, TZ, 'M/d HH:mm') + ' · 바미'), 21600);
    cache.put('CARDI_' + id, inner, 21600); // 오늘 화면 입력창에서 바로 끼워 넣는 용
  } catch (err) { return ''; }
  return id;
}

function cardUrl_(id) {
  const base = webBase_();
  return base ? base + '?view=card&id=' + encodeURIComponent(id) + '&k=' + makeKey_('card:' + id, 21600) : '';
}

function cardPage_(id) {
  const hit = id ? CacheService.getScriptCache().get('CARD_' + id) : null;
  const html = hit || replyCardShell_('<p class="dim">이 화면은 6시간이 지나 사라졌어요. 다시 물어봐요.</p>', '');
  return HtmlService.createHtmlOutput(html).setTitle('바미').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 카드 화면 스타일. prefix 를 주면 그 안에서만 적용 (오늘 화면 안에 끼워 넣을 때 '.rc ') */
const CARD_RULES = [
  ['h1', 'font-size:17px;margin:4px 2px 12px;line-height:1.35'],
  ['.row', 'background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:10px 0'],
  ['.nm', 'font-size:18px;font-weight:700'],
  ['.mt', 'font-size:14px;color:var(--dim);margin-top:2px'],
  ['.star', 'color:#d9962b;font-weight:600'],
  ['.big', 'font-size:34px;font-weight:800;line-height:1.1'],
  ['.big small', 'font-size:15px;font-weight:600;color:var(--dim);margin-left:4px'],
  ['.chips', 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap'],
  ['.chip', 'background:var(--accbg);border:0;border-radius:999px;padding:4px 11px;font-size:14px'],
  ['.bar', 'height:10px;background:var(--line);border-radius:5px;overflow:hidden;margin:8px 0 4px'],
  ['.bar i', 'display:block;height:100%;background:var(--acc)'],
  ['.bar.over i', 'background:#d9622b'],
  ['.sub', 'font-size:14px;color:var(--dim)'],
  ['.warn', 'color:#d9622b;font-weight:600'],
  ['.hd', 'font-size:13px;color:var(--dim);font-weight:600;margin:0 0 4px'],
  ['.bt', 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap'],
  ['.bt a', 'flex:1 1 0;text-align:center;text-decoration:none;font-size:14px;font-weight:600;color:var(--acc);background:var(--accbg);border-radius:10px;padding:9px 6px;min-width:80px'],
  ['.bt a.go', 'background:var(--acc);color:#fff'],
  ['ul', 'list-style:none;margin:6px 0;padding:0'],
  ['li', 'background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:8px 0'],
  ['p', 'margin:8px 2px'],
  ['.dim', 'color:var(--dim);font-size:14px'],
];

function cardCss_(prefix) {
  return CARD_RULES.map(function (r) { return (prefix || '') + r[0] + '{' + r[1] + '}'; }).join('');
}

function replyCardShell_(inner, stamp) {
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
    ':root{--bg:#f4f3ef;--card:#fff;--fg:#1c1c1e;--dim:#8a8a90;--line:#e6e4de;--acc:#2f6fdd;--accbg:#e9f0fd}' +
    '@media (prefers-color-scheme:dark){:root{--bg:#101012;--card:#1b1b1e;--fg:#eee;--dim:#9a9aa1;--line:#2b2b30;--acc:#7aa7ff;--accbg:#1c2740}}' +
    '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 -apple-system,system-ui,"Apple SD Gothic Neo",sans-serif}' +
    '.wrap{max-width:480px;margin:0 auto;padding:16px 16px 40px}.foot{font-size:12px;color:var(--dim);text-align:center;margin-top:18px}' +
    cardCss_('') + '</style></head><body><div class="wrap">' + inner + (stamp ? '<div class="foot">' + esc_(stamp) + '</div>' : '') + '</div></body></html>';
}

/** 식단 카드: (방금 먹은 것) + 오늘 목표 대비 */
function dietCardHtml_(r, now) {
  const c = r.diet || {};
  const date = c.date || ymd_(now);
  const d = dietToday_(date);
  let b = null;
  try { b = bodyModel_(date, d); } catch (err) { b = null; }
  const t = b && b.target;
  const isToday = date === ymd_(now);
  let h = '<h1>🍚 ' + esc_((isToday ? '오늘' : prettyDate_(date)) + (c.meal ? ' ' + c.meal : '')) + '</h1>';
  if (c.meal) {
    h += '<div class="row"><div class="hd">방금 기록</div>';
    if (c.items && c.items.length) {
      h += '<div class="big">' + esc_(c.kcal) + '<small>kcal</small></div><div class="chips"><span class="chip">탄 ' + esc_(c.carb) + 'g</span><span class="chip">단 ' + esc_(c.protein) + 'g</span><span class="chip">지 ' + esc_(c.fat) + 'g</span></div>';
      h += '<div class="sub" style="margin-top:8px">' + c.items.map(esc_).join(' · ') + '</div>';
    }
    if (c.bad && c.bad.length) h += '<div class="warn" style="margin-top:8px">확인 필요: ' + c.bad.map(esc_).join(', ') + '</div>';
    if (c.auto && c.auto.length) h += '<div class="sub" style="margin-top:6px">DB 매칭: ' + c.auto.map(esc_).join(' · ') + '</div>';
    h += '</div>';
  }
  if (!d.ok) return h + '<p class="warn">식단 시트를 못 읽었어요</p>';
  h += '<div class="row"><div class="hd">' + (isToday ? '오늘' : prettyDate_(date)) + ' 합계</div>';
  if (t) {
    const left = t.kcal - d.kcal;
    const pct = Math.min(100, Math.round(d.kcal / t.kcal * 100));
    h += '<div class="big">' + esc_(d.kcal.toLocaleString()) + '<small>/ ' + esc_(t.kcal.toLocaleString()) + 'kcal</small></div>';
    h += '<div class="bar' + (left < 0 ? ' over' : '') + '"><i style="width:' + pct + '%"></i></div>';
    h += '<div class="sub">' + (left >= 0 ? '남은 <b>' + esc_(left.toLocaleString()) + 'kcal</b>' : '<span class="warn">' + esc_(Math.abs(left).toLocaleString()) + 'kcal 넘음</span>') + '</div>';
    const pLeft = t.protein[0] - d.protein;
    const ppct = Math.min(100, Math.round(d.protein / t.protein[0] * 100));
    h += '<div class="hd" style="margin-top:14px">단백질 ' + esc_(d.protein) + ' / ' + esc_(t.protein[0]) + '~' + esc_(t.protein[1]) + 'g</div>';
    h += '<div class="bar"><i style="width:' + ppct + '%"></i></div><div class="sub">' + (pLeft > 0 ? esc_(pLeft) + 'g 더 필요' : '목표 달성 ✓') + ' · 탄 ' + esc_(d.carb) + ' · 지 ' + esc_(d.fat) + '</div>';
  } else {
    h += '<div class="big">' + esc_(d.kcal.toLocaleString()) + '<small>kcal</small></div><div class="sub">목표 없음: 인바디 기록이 필요해요 · 단백질 ' + esc_(d.protein) + 'g · 탄 ' + esc_(d.carb) + ' · 지 ' + esc_(d.fat) + '</div>';
  }
  h += '</div>';
  h += '<div class="row"><div class="hd">먹은 것</div>' + (d.meals.length ? d.meals.map(function (m) { return '<div style="margin:4px 0"><b>' + esc_(m.meal) + '</b> <span class="sub">' + esc_(m.foods) + '</span></div>'; }).join('') : '<div class="sub">기록 없음</div>') + '</div>';
  return h;
}

function replyCardInner_(results, now) {
  let inner = '';
  results.forEach(function (r) {
    const lines = String(r.message || '').split('\n').filter(function (x) { return x.trim(); });
    if (!lines.length) return;
    if (r.diet) { inner += dietCardHtml_(r, now); return; }
    inner += '<h1>' + esc_(lines[0]) + '</h1>';
    if (r.rows && r.rows.length) {
      inner += r.rows.map(function (row) {
        const meta = (row.meta || []).map(esc_).join(' · ') + (row.rating ? (row.meta && row.meta.length ? ' · ' : '') + '<span class="star">★' + esc_(row.rating) + '</span>' : '');
        const links = (row.links || []).filter(function (l) { return /^(https:\/\/|tel:[0-9-]{7,15}$)/.test(l.u); }).map(function (l) {
          return '<a' + (l.t === '길찾기' ? ' class="go"' : '') + ' href="' + esc_(l.u) + '" target="_blank" rel="noopener">' + esc_(l.t) + '</a>';
        }).join('');
        return '<div class="row"><div class="nm">' + esc_(row.name) + '</div><div class="mt">' + meta + '</div>' + (links ? '<div class="bt">' + links + '</div>' : '') + '</div>';
      }).join('');
      lines.slice(1).filter(function (l) { return !/^· /.test(l); }).forEach(function (l) { inner += '<p>' + esc_(l) + '</p>'; }); // 남은 칼로리 같은 아랫줄
      return;
    }
    let list = [];
    const flush = function () { if (list.length) { inner += '<ul>' + list.join('') + '</ul>'; list = []; } };
    lines.slice(1).forEach(function (l) {
      if (/^· /.test(l)) list.push('<li>' + esc_(l.slice(2)) + '</li>');
      else { flush(); inner += '<p>' + esc_(l) + '</p>'; }
    });
    flush();
  });
  return inner;
}

function replyCardHtml_(results, message, now) {
  return replyCardShell_(replyCardInner_(results, now), Utilities.formatDate(now, TZ, 'M/d HH:mm') + ' · 바미');
}

function esc_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

/** 시각별 기대치: 이 시각이면 하루 목표의 몇 %쯤 먹었어야 정상인가 (경고 남발 방지) */
function paceFrac_(nowMin) {
  if (nowMin < 10 * 60) return 0;       // 아침 전
  if (nowMin < 13 * 60 + 30) return 0.2; // 아침 후
  if (nowMin < 18 * 60 + 30) return 0.35; // 점심 후
  if (nowMin < 21 * 60) return 0.75;     // 저녁 후
  return 1;
}
function paceLow_(have, target, nowMin) {
  const f = paceFrac_(nowMin);
  return f > 0 && target > 0 && have < target * f * 0.7;
}

function renderToday_(m, key, now) {
  now = now || new Date();
  const hm = Utilities.formatDate(now, TZ, 'HH:mm');
  const nowMin = +hm.slice(0, 2) * 60 + +hm.slice(3);
  const list = function (arr, empty) { return arr.length ? '<ul class="plain">' + arr.map(function (x) { return '<li>' + esc_(x) + '</li>'; }).join('') + '</ul>' : '<p class="dim">' + esc_(empty) + '</p>'; };
  const sec = function (title, body, extra) { return '<section><h2>' + esc_(title) + (extra ? '<span>' + esc_(extra) + '</span>' : '') + '</h2>' + body + '</section>'; };
  const fold = function (title, body) { return '<section><details><summary>' + esc_(title) + '</summary>' + body + '</details></section>'; };
  const st = m.study;

  // 1. 지금 → 다음
  const pn = planNow_(m.timeline, nowMin);
  const blockItems = function (r) { return r ? m.plan.filter(function (i) { return i.block === r.block && !i.done; }).map(function (i) { return i.label; }) : []; };
  let nowHtml;
  if (pn.cur) {
    const s = planMin_(pn.cur.s), e = planMin_(pn.cur.e);
    const pct = Math.max(0, Math.min(100, Math.round((pn.t - s) / (e - s) * 100)));
    const its = blockItems(pn.cur);
    nowHtml = '<div class="now"><div class="lbl">지금 · ' + esc_(pn.cur.s + '~' + pn.cur.e) + '</div>' +
      '<div class="t">' + esc_(pn.cur.name) + '</div>' +
      (its.length ? '<div class="sub">' + esc_(its.join(' · ')) + '</div>' : '') +
      '<div class="sub dim">' + (e - pn.t) + '분 남음</div><div class="bar"><i style="width:' + pct + '%"></i></div>' +
      (pn.next ? '<div class="nx">다음 <b>' + esc_(pn.next.s + ' ' + pn.next.name) + '</b></div>' : '') + '</div>';
  } else {
    nowHtml = '<div class="now"><div class="lbl">' + (pn.next ? '다음' : '오늘 끝') + '</div><div class="t">' +
      esc_(pn.next ? pn.next.s + ' ' + pn.next.name : '푹 자기') + '</div>' +
      (pn.next && blockItems(pn.next).length ? '<div class="sub">' + esc_(blockItems(pn.next).join(' · ')) + '</div>' : '') + '</div>';
  }

  // 2. 날씨 (접힘)
  const w = m.weather;
  const wxHtml = !w || !w.ok ? '<section><p class="dim">🌤️ ' + esc_((w && w.place) || WEATHER_PLACE.name) + ' 날씨 ' + esc_((w && w.why) || '조회 실패') + '</p></section>'
    : '<section><details><summary>🌤️ ' + esc_(w.summary) + (w.tips.length ? ' · ' + esc_(w.tips[0]) : '') + '</summary><ul class="wx">' +
      w.bands.map(function (b) { return '<li><b>' + esc_(b.name) + '</b> <span class="dim">' + esc_(b.label) + '</span><br>' + esc_(b.temp + ' · ' + b.sky + ' · 강수 ' + (b.pop === null ? '확인 불가' : b.pop + '%')) + '</li>'; }).join('') +
      '</ul>' + (w.tips.length ? '<p>' + esc_(w.tips.join(' · ')) + '</p>' : '') +
      '<p class="dim">' + esc_((w.sunset ? '일몰 ' + w.sunset + ' · ' : '') + w.source) + '</p></details></section>';
  const morn = (m.morning || []).filter(String);
  const mornHtml = morn.length ? '<section><ul class="plain">' + morn.map(function (x) { return '<li' + (/나쁨|특보:|실패/.test(x) ? ' class="warn"' : '') + '>' + esc_(x) + '</li>'; }).join('') + '</ul></section>' : '';

  // 3. 상태 줄 (시각 보고 경고)
  const d = m.diet, b = m.body, chips = [];
  if (b && b.target) {
    chips.push('<span class="chip' + (paceLow_(d.kcal, b.target.kcal, nowMin) ? ' warn' : '') + '">🍚 ' + d.kcal.toLocaleString() + ' / ' + b.target.kcal.toLocaleString() + 'kcal</span>');
    chips.push('<span class="chip' + (paceLow_(d.protein, b.target.protein[0], nowMin) ? ' warn' : '') + '">단백질 ' + d.protein + ' / ' + b.target.protein[0] + 'g</span>');
  } else if (d.ok) {
    chips.push('<span class="chip">🍚 ' + d.kcal.toLocaleString() + 'kcal</span>');
  }
  if (b) chips.push('<span class="chip">🏋️ ' + esc_(b.routine.plan + (b.routine.time ? ' ' + b.routine.time.slice(0, 5) : '') + (b.doneToday ? ' ✓' : '')) + '</span>');
  if (m.life.sleep) chips.push('<span class="chip">😴 ' + esc_(m.life.sleep) + '</span>');
  const chipsHtml = chips.length ? '<div class="status">' + chips.join('') + '</div>' : '';

  // 4. 오늘 할 것
  const rows = [];
  m.plan.forEach(function (i) {
    rows.push('<li class="' + (i.done ? 'done' : '') + (i.need ? ' need' : '') + '"><input type="checkbox"' + (i.done ? ' checked disabled' : ' onchange="plan(\'' + i.key + '\',this)"') +
      '><div class="tx"><span class="tag">' + esc_(i.tag) + '</span>' + esc_(i.label) + (i.sub ? '<div class="m' + (i.late ? ' warn' : '') + '">' + esc_(i.sub) + '</div>' : '') + '</div></li>');
  });
  m.reviewItems.forEach(function (r) { rows.push('<li><input type="checkbox" onchange="act(\'review\',' + r.row + ',this)"><div class="tx"><span class="tag">복습</span>' + esc_(r.label) + '</div></li>'); });
  m.todos.forEach(function (t) { rows.push('<li><input type="checkbox" onchange="act(\'todo\',' + t.row + ',this)"><div class="tx"><span class="tag">할 일</span><span' + (t.late ? ' class="warn"' : '') + '>' + esc_(t.label) + '</span></div></li>'); });
  m.buys.forEach(function (t) { rows.push('<li><input type="checkbox" onchange="act(\'buy\',' + t.row + ',this)"><div class="tx"><span class="tag">살 것</span>' + esc_(t.label) + '</div></li>'); });
  const doneN = m.plan.filter(function (i) { return i.done; }).length;
  const todoHtml = sec('오늘 할 것', '<ul class="chk">' + rows.join('') + '</ul>' +
    (st.reviewsLate ? '<p class="warn m">밀린 복습 ' + st.reviewsLate + '개 · 수행 여부 미확인</p>' : ''), doneN + ' / ' + m.plan.length);

  // 5. 오늘 흐름
  const tlHtml = sec('오늘 흐름', '<ul class="tl">' + m.timeline.map(function (r) {
    const past = planMin_(r.e) <= (nowMin < 300 ? nowMin + 1440 : nowMin) && r.block !== 'sleep' && !r.ev;
    const cur = pn.cur === r || (pn.cur && pn.cur.s === r.s && pn.cur.name === r.name);
    return '<li class="' + (past ? 'past' : '') + (cur ? ' cur' : '') + '"><span class="h">' + esc_(r.s) + '</span><span class="x">' + esc_(r.name) + (r.ev ? ' 📅' : '') + (cur ? ' ← 지금' : '') + '</span></li>';
  }).join('') + '</ul>', m.day.typeName);

  // 6. 접어둔 것들
  const bar = function (p) { return p.pct !== null ? '<div class="bar"><i style="width:' + p.pct + '%"></i></div>' : ''; };
  const progHtml = st.progress.length ? st.progress.map(function (p) {
    return '<div class="prog"><div class="pl"><span>' + esc_(p.label) + '</span><span>' + (p.done ? '완강 ✔' : p.current + (p.total ? '/' + p.total : '')) + '</span></div>' + bar(p) + '</div>';
  }).join('') : '<p class="dim">진도 탭 비어 있음</p>';
  const booksHtml = m.books.length ? '<h3>교재</h3><ul class="chk">' + m.books.map(function (bk) {
    return '<li><div class="tx">' + esc_(bk.name) + (bk.status === '주문' ? ' <span class="dim">(주문함)</span>' : '') + '<div class="m">' + esc_(bk.subject + ' · 필요 ' + (bk.need ? prettyDate_(bk.need) : '?') + (bk.price ? ' · ' + Number(bk.price).toLocaleString() + '원' : '')) + '</div>' +
      (bk.status !== '주문' ? '<button onclick="book(' + bk.row + ',\'주문\',this)">주문함</button>' : '') + '<button onclick="book(' + bk.row + ',\'있음\',this)">있음</button></div></li>';
  }).join('') + '</ul>' : '';
  const studyFold = fold('진도 · 교재 · 수능 D-' + st.dday + (st.tutor ? ' · 다음 과외 ' + st.tutor : ''),
    progHtml + (st.week.length ? '<p class="dim">이번 주 기록 · ' + esc_(st.week.join(' · ')) + '</p>' : '') + booksHtml);
  const dietFold = !d.ok ? '' : fold('식단 · ' + d.kcal.toLocaleString() + 'kcal · 탄 ' + d.carb + ' 단 ' + d.protein + ' 지 ' + d.fat,
    (d.meals.length ? '<ul class="plain">' + d.meals.map(function (x) { return '<li><b>' + esc_(x.meal) + '</b> ' + esc_(x.foods) + '</li>'; }).join('') + '</ul>' : '<p class="dim">오늘 기록 없음</p>') +
    (dietTargetLine_(b) ? '<p>' + esc_(dietTargetLine_(b)) + '</p>' : ''));
  const bodyFold = b ? fold('몸 · 이번 주 웨이트 ' + b.week.liftDays + '/' + b.week.target, list(bodyLines_(b), '')) : '';
  const newsFold = m.news && m.news.length ? fold('소식 · ' + m.news[0], list(m.news.slice(1), '')) : '';

  const kinds = FIX_KINDS.map(function (k) { return '<button onclick="fix(ROW,\'' + k + '\')">' + k + '</button>'; }).join('');
  const recentFold = fold('최근 입력 · 고치기', m.recent.length ? '<ul class="recent">' + m.recent.map(function (r) {
    return '<li><div class="rt"><span class="dim">' + esc_(r.time) + '</span> ' + esc_(r.text.slice(0, 60)) + '</div>' +
      '<div class="m">' + esc_(r.memo.slice(0, 80)) + '</div>' +
      '<button class="fixbtn" onclick="openFix(' + r.row + ')">고치기</button>' +
      '<div class="kinds" id="k' + r.row + '" hidden>' + kinds.replace(/ROW/g, String(r.row)) + '</div></li>';
  }).join('') + '</ul>' : '<p class="dim">없음</p>');

  return '<!doctype html><html><head><meta charset="utf-8"><style>' + PAGE_CSS + '</style></head><body><div class="wrap">' +
    '<header><h1>바미</h1><span class="dim">' + esc_(m.now) + ' · D-' + st.dday + '</span> <a href="#" onclick="location.reload();return false">새로고침</a></header>' +
    '<div id="msg" hidden></div><div id="out" hidden></div>' +
    nowHtml + wxHtml + mornHtml + chipsHtml +
    (m.suggest && m.suggest.length ? sec('바미 제안', list(m.suggest, '')) : '') +
    todoHtml + tlHtml +
    newsFold + dietFold + bodyFold + studyFold +
    (m.warnings.length ? fold('확인 필요 ' + m.warnings.length + '개', list(m.warnings, '')) : '') +
    recentFold +
    '</div><div class="inbar"><form id="inf" onsubmit="return send(event)"><input id="q" type="text" placeholder="바미에게 말하기 (예: 점심 밥 300 닭가슴살 200)" enterkeyhint="send" autocomplete="off" autocapitalize="off"><button id="sb" type="submit">보내기</button></form></div>' +
    '<script>var T=' + JSON.stringify(String(key || '')) + ';' + PAGE_JS + '</script></body></html>';
}

const PAGE_CSS = [
  ':root{--bg:#f4f3ef;--card:#fff;--fg:#1c1c1e;--dim:#8a8a90;--line:#e6e4de;--acc:#2f6fdd;--accbg:#e9f0fd;--warn:#c4441a;--bar:#dfe8fb}',
  '@media (prefers-color-scheme:dark){:root{--bg:#101012;--card:#1b1b1e;--fg:#eee;--dim:#9a9aa1;--line:#2b2b30;--acc:#7aa7ff;--accbg:#1c2740;--warn:#ff8a5c;--bar:#24304a}}',
  '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.45 -apple-system,system-ui,"Apple SD Gothic Neo",sans-serif}',
  '.wrap{max-width:480px;margin:0 auto;padding:12px 16px 40px}',
  'header{display:flex;align-items:baseline;gap:8px;margin:4px 2px 10px}h1{font-size:19px;margin:0}header a{margin-left:auto;color:var(--acc);text-decoration:none;font-size:14px}',
  '.now{background:var(--accbg);border:1px solid var(--acc);border-radius:16px;padding:14px 16px;margin-bottom:10px}',
  '.now .lbl{font-size:12px;color:var(--acc);font-weight:700}.now .t{font-size:23px;font-weight:800;margin:2px 0 4px}.now .sub{font-size:14px}.now .nx{font-size:14px;color:var(--dim);margin-top:6px}.now .nx b{color:var(--fg)}',
  '.bar{height:6px;background:var(--bar);border-radius:3px;overflow:hidden;margin:6px 0}.bar i{display:block;height:100%;background:var(--acc)}',
  '.status{display:flex;gap:6px;overflow-x:auto;margin:10px 0}.chip{flex:0 0 auto;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:6px 11px;font-size:13px;white-space:nowrap}.chip.warn{border-color:var(--warn);color:var(--warn)}',
  'section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 14px;margin:10px 0}',
  'h2{font-size:13px;color:var(--dim);margin:2px 0 6px;font-weight:600;display:flex}h2 span{margin-left:auto;font-weight:500}h3{font-size:13px;margin:10px 0 2px}',
  'ul{margin:4px 0;padding:0;list-style:none}.plain li{margin:4px 0}',
  '.chk li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)}.chk li:first-child{border-top:0}',
  '.chk input{width:20px;height:20px;margin:1px 0 0;accent-color:var(--acc);flex:0 0 auto}.chk .tx{flex:1}.chk li.done .tx{color:var(--dim);text-decoration:line-through}.chk li.need .tx{color:var(--warn)}',
  '.m{font-size:12px;color:var(--dim)}.tag{font-size:11px;border-radius:6px;padding:1px 6px;background:var(--bar);margin-right:5px}',
  '.tl li{display:flex;gap:10px;padding:4px 0;font-size:14px}.tl .h{width:46px;color:var(--dim);font-variant-numeric:tabular-nums}.tl li.past{color:var(--dim)}.tl li.past .x{text-decoration:line-through}.tl li.cur{font-weight:700;color:var(--acc)}',
  'details summary{cursor:pointer;font-size:14px;font-weight:600;list-style:none}details summary::-webkit-details-marker{display:none}details summary::after{content:" ▾";color:var(--dim)}details[open] summary::after{content:" ▴"}',
  '.wx li{padding:4px 0;font-size:14px}.dim{color:var(--dim)}.warn{color:var(--warn)}',
  '.prog{margin:6px 0}.pl{display:flex;justify-content:space-between;font-size:14px}.pl>span:last-child{color:var(--dim)}',
  '.recent li{border-top:1px solid var(--line);padding:6px 0}.recent li:first-child{border-top:0}',
  'button{font:inherit;font-size:13px;border:1px solid var(--line);background:var(--bg);color:var(--fg);border-radius:8px;padding:4px 9px;margin:4px 4px 0 0}',
  '.fixbtn{color:var(--acc)}#msg{background:var(--acc);color:#fff;border-radius:10px;padding:8px 12px;white-space:pre-line;margin-bottom:8px}',
  '.wrap{padding-bottom:84px}#out{margin:6px 0 12px}#out .plainmsg{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;white-space:pre-line}#out .x{font-size:13px;color:var(--acc);text-decoration:none}',
  '.inbar{position:fixed;left:0;right:0;bottom:0;background:var(--bg);border-top:1px solid var(--line);padding:8px 12px calc(8px + env(safe-area-inset-bottom))}',
  '.inbar form{max-width:480px;margin:0 auto;display:flex;gap:8px}.inbar input{flex:1;min-width:0;font:inherit;font-size:16px;color:var(--fg);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px}',
  '.inbar button{margin:0;font-size:15px;font-weight:700;color:#fff;background:var(--acc);border:0;border-radius:12px;padding:0 16px}.inbar button:disabled{opacity:.5}',
  cardCss_('.rc '),
].join('');

const PAGE_JS = [
  'function show(t){var m=document.getElementById("msg");m.textContent=t;m.hidden=false;window.scrollTo(0,0);}',
  'function run(req,done){google.script.run.withSuccessHandler(function(r){show(r.message);if(r.ok&&done)done();}).withFailureHandler(function(e){show("오류: "+e.message);}).pageAction(req);}',
  'function act(type,row,el){el.disabled=true;run({token:T,type:type,row:row},function(){var li=el.closest("li");if(li)li.classList.add("done");});}',
  'function plan(key,el){el.disabled=true;run({token:T,type:"plan",key:key},function(){setTimeout(function(){location.reload();},1200);});}',
  'function book(row,st,el){el.disabled=true;run({token:T,type:"book",row:row,value:st},function(){setTimeout(function(){location.reload();},800);});}',
  'function openFix(row){var k=document.getElementById("k"+row);k.hidden=!k.hidden;}',
  'function send(e){e.preventDefault();var q=document.getElementById("q"),t=q.value.trim();if(!t)return false;var b=document.getElementById("sb"),o=document.getElementById("out");b.disabled=true;q.disabled=true;o.hidden=false;o.innerHTML="<p class=\\"dim\\">보내는 중…</p>";window.scrollTo(0,0);',
  'var done=function(){b.disabled=false;q.disabled=false;};',
  'var go=function(loc){google.script.run.withSuccessHandler(function(r){done();o.innerHTML="";if(r.ok)q.value="";if(r.html){var d=document.createElement("div");d.className="rc";d.innerHTML=r.html;o.appendChild(d);}else{var m=document.createElement("div");m.className="plainmsg";m.textContent=r.message||"";o.appendChild(m);}var a=document.createElement("a");a.className="x";a.href="#";a.textContent="↻ 화면 새로고침";a.onclick=function(){location.reload();return false;};o.appendChild(a);}).withFailureHandler(function(er){done();o.innerHTML="";var m=document.createElement("div");m.className="plainmsg";m.textContent="오류: "+er.message;o.appendChild(m);}).pageInput({token:T,text:t,lat:loc?loc.lat:"",lng:loc?loc.lng:""});};',
  'if(/맛집|식당|카페|근처|주변|내\\s*위치|뭐\\s*먹/.test(t)&&navigator.geolocation){navigator.geolocation.getCurrentPosition(function(p){go({lat:p.coords.latitude,lng:p.coords.longitude});},function(){go(null);},{timeout:4000,maximumAge:600000});}else{go(null);}return false;}',
  'function fix(row,kind){show("바로잡는 중…");run({token:T,type:"fix",row:row,kind:kind},function(){setTimeout(function(){location.reload();},1500);});}',
].join('\n');

// ── 페이지 입력창: 단축어와 같은 길(handleLog_)로 처리하고, 카드 있으면 같이 돌려줌 ──
function pageInput(req) {
  req = req || {};
  if (!verifyKey_('today', req.token)) return { ok: false, message: '권한 없음 (todayLink()로 새 주소를 받아줘)' };
  const text = String(req.text || '').trim().slice(0, 500);
  if (!text) return { ok: false, message: '빈 입력' };
  const r = handleLog_(text, '웹', new Date(), locOf_(req)) || { ok: false, message: '처리 실패' };
  let html = '';
  if (r.card) {
    try { html = CacheService.getScriptCache().get('CARDI_' + r.card) || ''; } catch (err) { html = ''; }
  }
  return { ok: !!r.ok, message: r.message, html: html, failed: r.failed || 0 };
}

// ── 페이지에서 누른 것 처리 (google.script.run 으로 호출됨) ──
function pageAction(req) {
  req = req || {};
  if (!verifyKey_('today', req.token)) return { ok: false, message: '권한 없음 (todayLink()로 새 주소를 받아줘)' };
  const now = new Date();
  const res = pageActionRun_(req, now);
  if (res && res.ok) pageCacheClear_(now);
  return res;
}

function pageActionRun_(req, now) {
  if (req.type === 'plan') return planCheck_(String(req.key || ''), now);
  const row = Number(req.row);
  if (!(row >= 2)) return { ok: false, message: '잘못된 행' };
  if (req.type === 'review') {
    const r = readReviewRows_().filter(function (x) { return x.row === row; })[0];
    if (!r || r.status !== '대기') return { ok: false, message: '이미 처리된 복습' };
    const grade = { O: '○', T: '△', X: '×' }[String(req.grade || '')] || ''; // 맞음·헷갈림·틀림 (없으면 판정 없이 완료)
    return { ok: true, message: '📖 ' + markReview_(r.subject, r.range, grade, ymd_(now)) };
  }
  if (req.type === 'todo') {
    const sh = sheet_(TODO_SHEET);
    if (row > sh.getLastRow() || String(sh.getRange(row, 4).getValue()) !== '열림') return { ok: false, message: '이미 처리된 할 일' };
    sh.getRange(row, 4, 1, 2).setValues([['완료', ymd_(now)]]);
    const terr = taskClose_(String(sh.getRange(row, 7).getValue() || ''), '완료');
    return { ok: true, message: '✔️ 완료: ' + sh.getRange(row, 2).getValue() + (terr ? ' (Tasks는 못 바꿈: ' + terr + ')' : '') };
  }
  if (req.type === 'buy') {
    const sh = sheet_(PURCHASE_SHEET);
    if (row > sh.getLastRow() || String(sh.getRange(row, 4).getValue()) !== '살것') return { ok: false, message: '이미 처리된 항목' };
    sh.getRange(row, 4).setValue('삼');
    return { ok: true, message: '🛒 샀음: ' + sh.getRange(row, 2).getValue() };
  }
  if (req.type === 'fix') return correctRow_(row, String(req.kind || ''), now);
  if (req.type === 'lecture') return completeNextLecture_(row, now);
  if (req.type === 'book') {
    const v = String(req.value || '');
    if (['주문', '있음'].indexOf(v) < 0) return { ok: false, message: '모르는 상태' };
    const sh = sheet_(BOOK_SHEET);
    if (row > sh.getLastRow()) return { ok: false, message: '없는 행' };
    sh.getRange(row, 5).setValue(v);
    return { ok: true, message: '📦 ' + sh.getRange(row, 1).getValue() + ' → ' + v };
  }
  return { ok: false, message: '모르는 동작' };
}

// ════════ Plan.gs ════════
/**
 * 오늘 계획 — 시간표(엔진 15~18장) + 강좌별 오늘 분량 + 체크리스트. 전부 코드 (AI 없음)
 *
 * 분량 = 남은 강 ÷ 기한까지 남은 '그 강좌 하는 날' 수 (올림), 하루 상한 넘으면 상한 + '기한 못 맞춤'
 * 진도 탭 '현재강'이 비어 있으면 숫자를 지어내지 않고 '진도 입력 필요'.
 * (fresh: 처음부터 다시 듣는 강좌는 비어 있으면 0강으로 봄)
 */

// 강좌 계획 (커리큘럼 문서 월별 표 + 바보 결정: 대수F·V스타트 처음부터 빠르게, 미적F는 과외 따라)
const PLAN = [
  { key: 'algF', subject: '수학', course: '대수 FOUNDATION', short: '대수F', total: 33, start: '2026-10-21', end: '2026-12-15', days: '월화수목금토일', max: 2, fresh: true, block: 'math', note: '+ 문제' },
  { key: 'calcF', subject: '수학', course: '미적분Ⅰ FOUNDATION', short: '미적F', total: 28, follow: true, start: '2026-10-21', end: '2027-02-15', block: 'math', note: '과외 단원 복습·문제' },
  { key: 'probF', subject: '수학', course: '확통 FOUNDATION', short: '확통F', total: 22, start: '2026-12-16', end: '2027-02-28', days: '월화수목금토일', max: 2, block: 'math' },
  { key: 'vstart', subject: '영어', course: 'V 스타트', short: 'V 스타트', total: 25, start: '2026-10-21', end: '2026-11-15', days: '월화수목금일', max: 2, fresh: true, skipB: true, block: 'eng', note: '빠르게 한 바퀴' },
  { key: 'soc', subject: '통합사회', course: '잘 생긴 개념완성', short: '통사', total: 42, start: '2026-10-21', end: '2027-01-31', days: '월수금', max: 2, skipB: true, block: 'tam', note: '올라온 강까지만' },
  { key: 'sciA', subject: '통합과학', course: 'Build Up 암기편', short: '암기편', total: 13, start: '2026-10-21', end: '2026-11-30', days: '화목일', max: 2, skipB: true, block: 'tam' },
  { key: 'sciB', subject: '통합과학', course: 'Build Up 이해편', short: '이해편', total: 15, start: '2026-12-01', end: '2027-01-15', days: '화목일', max: 3, skipB: true, block: 'tam' },
];

// 매일 하는 것 (강 번호 없음)
const DAILY = [
  { key: 'read', tag: '독서', label: '30분', block: 'read' },
  { key: 'kor', tag: '국어', label: '독서 1지문 + 문학 1지문', sub: '문법: 강의 미정', block: 'kor' },
  { key: 'calc', tag: '수학', label: '연산 20분', block: 'math' },
  { key: 'words', tag: '영단어', label: '200개', block: 'words' },
];

// 시간표: [시작, 끝, 이름, 블록]. 01:00 같은 새벽은 다음날로 계산
const TIMETABLE = {
  A: [['08:30', '09:00', '독서', 'read'], ['09:00', '10:30', '국어', 'kor'], ['10:30', '10:40', '휴식', ''], ['10:40', '12:10', '영어', 'eng'],
    ['12:10', '13:10', '점심', ''], ['13:10', '14:40', '탐구', 'tam'], ['14:40', '14:50', '휴식', ''], ['14:50', '16:20', '수학 ①', 'math'],
    ['16:20', '16:35', '휴식', ''], ['16:35', '18:05', '수학 ②', 'math'], ['18:05', '19:05', '저녁', ''], ['19:05', '21:05', '수학 ③', 'math'],
    ['21:05', '22:00', '영단어', 'words']],
  B: [['08:30', '09:00', '독서', 'read'], ['09:00', '10:30', '국어', 'kor'], ['10:30', '12:00', '수학 자습 ①', 'math'], ['12:00', '12:30', '점심', ''],
    ['12:30', '14:00', '수학 자습 ②', 'math'], ['14:00', '14:30', '이동', ''], ['14:30', '16:30', '과외', 'tutor'], ['16:30', '17:00', '이동', ''],
    ['17:00', '17:25', 'D+0 (선택)', 'math'], ['17:25', '18:25', '저녁', ''], ['18:25', '19:30', '영단어', 'words'], ['19:30', '22:00', '밀린 것·자유', '']],
  C: [['08:30', '09:00', '독서', 'read'], ['09:00', '10:30', '국어', 'kor'], ['10:30', '10:40', '휴식', ''], ['10:40', '12:10', '영어', 'eng'],
    ['12:10', '13:10', '점심', ''], ['13:10', '14:40', '탐구', 'tam'], ['14:40', '14:50', '휴식', ''], ['14:50', '17:50', '수학 자습', 'math'],
    ['17:50', '18:30', '저녁 1차', ''], ['18:30', '19:00', '이동', ''], ['19:00', '21:00', '과외', 'tutor'], ['21:00', '21:30', '이동', ''],
    ['21:30', '21:50', '저녁 2차', ''], ['21:50', '22:10', 'D+0 (선택)', 'math'], ['22:10', '23:00', '영단어', 'words']],
};
const DAY_TYPE_NAME = { A: '과외 없는 날', B: '14:30 과외일', C: '19:00 과외일' };
const SLEEP_AT = '01:00';

/** 'HH:mm' → 분. 새벽(05시 전)은 다음날로 */
function planMin_(hm) {
  const m = String(hm || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const t = +m[1] * 60 + +m[2];
  return t < 300 ? t + 1440 : t;
}

/** 오늘 과외가 언제냐로 날 유형 결정 (캘린더 기준) */
function dayTypeOf_(events) {
  const t = events.filter(function (e) { return !e.allDay && /과외|수업/.test(e.title); })[0];
  if (!t) return 'A';
  return planMin_(t.hm) >= 17 * 60 ? 'C' : 'B';
}

/** 그 강좌를 하는 날인지 (토요일은 14:30 과외라 영어·탐구 이월) */
function planActiveOn_(p, ymd) {
  if (!p.days) return false;
  const dow = dowOfYmd_(ymd);
  if (p.days.indexOf(dow) < 0) return false;
  if (p.skipB && dow === '토') return false;
  return true;
}

/** 오늘부터 기한까지 그 강좌 하는 날 수 */
function planDaysLeft_(p, today) {
  let n = 0;
  for (let d = today; d <= p.end; d = addDaysYmd_(d, 1)) if (planActiveOn_(p, d)) n++;
  return n;
}

/**
 * 강좌 하나의 오늘 분량
 * 반환: null(오늘 안 함) 또는 { key, tag, label, sub, from, to, count, row, need, late }
 */
function planQuota_(p, today, prog, dayType) {
  if (today < p.start) return null;
  const row = prog.filter(function (x) { return squash_(x.course) === squash_(p.course); })[0];
  const total = (row && row.total) || p.total;
  const base = { key: p.key, tag: p.subject === '수학' ? '수학' : p.subject === '영어' ? '영어' : p.short.indexOf('통사') === 0 ? '통사' : '통과', block: p.block, row: row ? row.row : null };

  if (p.follow) {
    if (row && row.known && total && row.current >= total) return null;
    return Object.assign(base, { label: p.short + ' — ' + p.note, sub: row && row.known ? '인강 ' + row.current + '/' + total + '강' : '', count: 0 });
  }
  if (p.skipB && dayType === 'B') return null;
  if (!planActiveOn_(p, today) && today <= p.end) return null;

  const known = row ? (row.known || p.fresh) : p.fresh;
  if (!known) return Object.assign(base, { label: p.short + ' — 진도 입력 필요', sub: '"' + p.short + ' 몇 강까지 들었어"라고 말하면 채워짐', count: 0, need: true });
  const cur = row ? row.current : 0;
  const left = total - cur;
  if (left <= 0) return null;

  const daysLeft = planDaysLeft_(p, today);
  const needPerDay = daysLeft > 0 ? Math.ceil(left / daysLeft) : left;
  const count = Math.max(1, Math.min(p.max, needPerDay, left));
  const late = needPerDay > p.max || daysLeft === 0;
  const from = cur + 1, to = cur + count;
  return Object.assign(base, {
    label: p.short + ' ' + (from === to ? from : from + '~' + to) + '강' + (p.note ? ' ' + p.note : ''),
    sub: '기한 ' + prettyDate_(p.end) + ' · 남은 ' + left + '강 / ' + daysLeft + '일' + (late ? ' · ⚠️ 하루 ' + needPerDay + '강 필요 — 기한 조정 필요' : ''),
    from: from, to: to, count: count, late: late,
  });
}

/** 오늘 체크리스트 (공부) — 시간표 블록 순서대로 */
function planItems_(today, dayType, prog, done) {
  const order = ['read', 'kor', 'eng', 'tam', 'math', 'words'];
  const items = [];
  DAILY.forEach(function (d) { items.push({ key: d.key, tag: d.tag, label: d.label, sub: d.sub || '', block: d.block, count: 0 }); });
  PLAN.forEach(function (p) { const q = planQuota_(p, today, prog, dayType); if (q) items.push(q); });
  items.forEach(function (it) { it.done = !!done[it.key]; });
  return items.sort(function (a, b) {
    const x = order.indexOf(a.block), y = order.indexOf(b.block);
    return x - y || (a.key === 'calc' ? 1 : 0) - (b.key === 'calc' ? 1 : 0);
  });
}

/** 오늘 시간표 (캘린더 일정·운동 합침). 블록 이름에 오늘 과목을 붙임 */
function planTimeline_(today, dayType, events, items) {
  const dow = DAYS.indexOf(dowOfYmd_(today));
  const tamItem = items.filter(function (i) { return i.block === 'tam'; })[0];
  const engItem = items.filter(function (i) { return i.block === 'eng'; })[0];
  const rows = TIMETABLE[dayType].map(function (b) {
    let name = b[2];
    if (b[3] === 'tam') name = '탐구' + (tamItem ? ' · ' + tamItem.label.split(' ')[0] : ' · 쉬는 날 (회상·OX)');
    if (b[3] === 'eng' && engItem) name = '영어 · ' + engItem.label.replace(/ 빠르게 한 바퀴$/, '');
    return { s: b[0], e: b[1], name: name, block: b[3], ev: false };
  });
  const gym = ROUTINE[dow];
  if (gym && dayType !== 'C') rows.push({ s: '22:00', e: '23:00', name: '🏋️ ' + gym, block: 'gym', ev: false });
  rows.push({ s: SLEEP_AT, e: SLEEP_AT, name: '취침', block: 'sleep', ev: false });
  // 캘린더 진짜 일정 (과외는 이미 시간표에 있으니 제외)
  events.filter(function (e) { return !e.allDay && !/과외|수업/.test(e.title); }).forEach(function (e) {
    rows.push({ s: e.hm, e: e.hm, name: e.title, block: 'event', ev: true });
  });
  return rows.sort(function (a, b) { return planMin_(a.s) - planMin_(b.s) || (a.ev ? -1 : 1); });
}

/** 지금·다음 (페이지 그릴 때 시계로 계산) */
function planNow_(timeline, nowMin) {
  const t = nowMin < 300 ? nowMin + 1440 : nowMin;
  let cur = null, next = null;
  timeline.forEach(function (r) {
    const s = planMin_(r.s), e = planMin_(r.e);
    if (!cur && s <= t && t < e && r.block !== 'sleep') cur = r;
    if (!next && s > t && r.name !== '휴식') next = r;
  });
  return { cur: cur, next: next, t: t };
}

// ── 체크 저장 (하루 단위, 스크립트 속성) ───────────────
function planDone_(today) {
  try { return JSON.parse(prop_('PLAN_DONE_' + today) || '{}'); } catch (err) { return {}; }
}

/** 페이지에서 체크 → 강의면 진도·공부 기록·복습까지, 아니면 체크만 + 기록 탭 */
function planCheck_(key, now) {
  const today = ymd_(now);
  const done = planDone_(today);
  if (done[key]) return { ok: false, message: '이미 체크함' };
  const events = listEvents_(atKst_(today, 0, 0), atKst_(today, 0, 0) + 86400000);
  const items = planItems_(today, dayTypeOf_(events), readProgressRows_(), done);
  const it = items.filter(function (x) { return x.key === key; })[0];
  if (!it) return { ok: false, message: '오늘 목록에 없는 항목' };

  const msgs = [];
  if (it.count > 0 && it.row) {
    for (let i = 0; i < it.count; i++) {
      const r = completeNextLecture_(it.row, now);
      if (!r.ok) { msgs.push(r.message); break; }
      msgs.push(r.message);
    }
  } else if (it.count > 0) {
    // 진도 탭에 행이 없는 강좌(V 스타트 등): 말로 한 것처럼 공부 기록 → 진도 행이 생김
    const p = PLAN.filter(function (x) { return x.key === key; })[0];
    for (let n = it.from; n <= it.to; n++) {
      const text = p.course + ' ' + n + '강 끝 (오늘 페이지에서 체크)';
      const log = sheet_(LOG_SHEET);
      log.appendRow([now, text, '', '', 'page']);
      const row = log.getLastRow();
      const st = blankItem_('공부');
      st.subject = p.subject; st.course = p.course; st.lecture = n + '강'; st.study_type = '강의'; st.tense = '완료';
      const res = logStudy_(st, { now: now, row: row, text: text, loc: null, lastDate: '', lastTime: '', lastFindDate: '' });
      log.getRange(row, 4).setValue('[공부] ' + res.memo);
      msgs.push(res.message);
    }
  } else {
    sheet_(LOG_SHEET).appendRow([now, it.tag + ' ' + it.label + ' 끝 (오늘 페이지에서 체크)', '', '[체크] ' + it.tag + ' ' + it.label, 'page']);
    msgs.push('✔️ ' + it.tag + ' ' + it.label);
  }
  done[key] = true;
  PropertiesService.getScriptProperties().setProperty('PLAN_DONE_' + today, JSON.stringify(done));
  return { ok: true, message: msgs.join('\n') };
}

/** 진도 탭에 계획 강좌 행이 없으면 추가만 함 (값은 안 건드림). setup 에서 호출 */
function ensurePlanRows_() {
  const prog = readProgressRows_();
  const added = [];
  PLAN.forEach(function (p) {
    if (prog.some(function (x) { return squash_(x.course) === squash_(p.course); })) return;
    addRow_(PROGRESS_SHEET, [p.subject, p.course, p.total, p.fresh ? 0 : '', '', 'A', '계획에서 추가']);
    added.push(p.course);
  });
  return added;
}

// ── 공부 블록 → '바미 공부' 캘린더 (알림용) ─────────────
/*
 * 진짜 일정 캘린더('바미')와 분리. 아이폰 캘린더에서 체크 하나로 숨기기 가능.
 * 매일 00:05 dailyJob 이 그날 블록을 다시 만든다 (그날 것만 지우고 새로 → 몇 번 돌려도 같은 결과).
 * 알림은 과목이 바뀌는 첫 블록 + 운동 + 취침 준비만, 시작 정각에.
 */
const STUDY_CAL_NAME = '바미 공부';
const ALARM_BLOCKS = ['kor', 'eng', 'tam', 'math', 'gym'];
const WIND_DOWN = { at: '00:45', min: 15, name: '정리하고 취침 준비' };

function studyCal_() {
  const cals = CalendarApp.getCalendarsByName(STUDY_CAL_NAME);
  if (cals && cals.length) return cals[0];
  return CalendarApp.createCalendar(STUDY_CAL_NAME, { timeZone: TZ });
}

function blockTitle_(s) {
  return String(s || '').replace(/[\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** 그날 공부 블록을 '바미 공부' 캘린더에 (다시) 만든다. 반환: 만든 개수 */
function writeStudyBlocks_(today) {
  const cal = studyCal_();
  const day0 = atKst_(today, 0, 0);
  // 그날 05:00 ~ 다음날 05:00 사이 시간 있는 블록만 지움 (종일 복습 일정은 안 건드림)
  cal.getEvents(new Date(day0 + 5 * 3600000), new Date(day0 + 29 * 3600000)).forEach(function (ev) {
    if (!ev.isAllDayEvent()) ev.deleteEvent();
  });
  const events = listEvents_(day0, day0 + 86400000);
  const type = dayTypeOf_(events);
  const items = planItems_(today, type, readProgressRows_(), planDone_(today));
  const tl = planTimeline_(today, type, events, items);
  const seen = {};
  let n = 0;
  const make = function (title, sMin, eMin, desc, alarm) {
    const ev = cal.createEvent(blockTitle_(title), new Date(day0 + sMin * 60000), new Date(day0 + eMin * 60000), { description: desc || '' });
    ev.removeAllReminders();
    if (alarm) ev.addPopupReminder(0);
    n++;
  };
  tl.forEach(function (r) {
    if (r.ev || r.block === 'sleep' || r.name === '휴식') return;
    const s = planMin_(r.s), e = planMin_(r.e);
    if (!(e > s)) return;
    const first = r.block && !seen[r.block];
    if (r.block) seen[r.block] = true;
    const its = first ? items.filter(function (i) { return i.block === r.block; }).map(function (i) { return i.label; }) : [];
    const head = r.block === 'math' && its.length ? ' · ' + its[0] : '';
    make(r.name + head, s, e, its.join('\n'), first && ALARM_BLOCKS.indexOf(r.block) >= 0);
  });
  const w = planMin_(WIND_DOWN.at);
  make(WIND_DOWN.name, w, w + WIND_DOWN.min, '', true);
  return n;
}

/** 매일 00:05 (Apps Script 시간 트리거). 자정 점검 + 그날 공부 블록 + 화면 캐시 비우기 */
function dailyJob() {
  const now = new Date();
  let msg = '';
  try { msg += 'Tasks 맞춤: ' + syncTasks_(true) + '건\n'; } catch (err) { msg += 'Tasks 오류: ' + err.message + '\n'; }
  try { msg += buildCheck_(now, { writeCalendar: true }); } catch (err) { msg = '점검 오류: ' + err.message; }
  let n = 0;
  try { n = writeStudyBlocks_(ymd_(now)); } catch (err) { msg += '\n공부 블록 오류: ' + err.message; }
  try { msg += '\n출발 알림 다시 계산: ' + refreshTripsToday_(now) + '건'; } catch (err) { msg += '\n출발 알림 오류: ' + err.message; }
  pageCacheClear_(now);
  Logger.log(msg + '\n공부 블록 ' + n + '개');
  return n;
}

/** 한 번만 직접 실행: 매일 00:05 자동 실행 설치 + 오늘 블록 바로 만들기 */
function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(0).nearMinute(5).inTimezone(TZ).create();
  const n = writeStudyBlocks_(ymd_(new Date()));
  Logger.log('매일 00:05 자동 실행 설치함. 오늘 공부 블록 ' + n + '개 만듦 (캘린더: ' + STUDY_CAL_NAME + ')');
}

// ════════ Weather.gs ════════
/**
 * 날씨 — 코드만 (AI 없음). Open-Meteo 예보(무료, 키 없음)를 받아 관심사 브리핑 문서의 5구간으로 나눔.
 * 숫자가 없으면 지어내지 않고 '확인 불가'. 1시간 캐시.
 */
const WEATHER_PLACE = { name: '수원', lat: 37.2636, lng: 127.0286 };
const WEATHER_BANDS = [
  { name: '🌅 아침', label: '08~11시', day: 0, from: 8, to: 11 },
  { name: '☀️ 점심~오후', label: '12~17시', day: 0, from: 12, to: 17 },
  { name: '🌆 저녁', label: '18~21시', day: 0, from: 18, to: 21 },
  { name: '🌙 밤', label: '22~24시', day: 0, from: 22, to: 23 },
  { name: '🌌 내일 새벽', label: '00~06시', day: 1, from: 0, to: 6 },
];

/** WMO 날씨 코드 → [이름, 심각도] */
function wxName_(code) {
  const c = Number(code);
  if (c === 0) return ['맑음', 0];
  if (c === 1 || c === 2) return ['구름 조금', 1];
  if (c === 3) return ['흐림', 2];
  if (c === 45 || c === 48) return ['안개', 3];
  if (c >= 51 && c <= 57) return ['이슬비', 4];
  if (c >= 61 && c <= 67) return ['비', 5];
  if (c >= 71 && c <= 77) return ['눈', 6];
  if (c >= 80 && c <= 82) return ['소나기', 5];
  if (c === 85 || c === 86) return ['눈 소나기', 6];
  if (c >= 95) return ['뇌우', 7];
  return ['확인 불가', -1];
}

function weatherUrl_() {
  return 'https://api.open-meteo.com/v1/forecast?latitude=' + WEATHER_PLACE.lat + '&longitude=' + WEATHER_PLACE.lng +
    '&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,sunset' +
    '&timezone=Asia%2FSeoul&forecast_days=2';
}

/** Open-Meteo 응답 → 화면용. 순수 함수 (테스트용) */
function weatherFromApi_(j, today, fetchedHm) {
  const h = j && j.hourly;
  if (!h || !h.time) return { ok: false, place: WEATHER_PLACE.name, why: '예보 형식이 이상함' };
  const tomorrow = addDaysYmd_(today, 1);
  const bands = WEATHER_BANDS.map(function (b) {
    const day = b.day ? tomorrow : today;
    const idx = [];
    h.time.forEach(function (t, i) {
      const hh = Number(String(t).slice(11, 13));
      if (String(t).slice(0, 10) === day && hh >= b.from && hh <= b.to) idx.push(i);
    });
    const temps = idx.map(function (i) { return h.temperature_2m[i]; }).filter(function (v) { return v !== null && v !== undefined; });
    const pops = idx.map(function (i) { return h.precipitation_probability ? h.precipitation_probability[i] : null; }).filter(function (v) { return v !== null && v !== undefined; });
    let worst = null;
    idx.forEach(function (i) { const w = wxName_(h.weather_code ? h.weather_code[i] : null); if (!worst || w[1] > worst[1]) worst = w; });
    return {
      name: b.name, label: b.label,
      temp: temps.length ? Math.round(Math.min.apply(null, temps)) + '~' + Math.round(Math.max.apply(null, temps)) + '°' : '확인 불가',
      sky: worst ? worst[0] : '확인 불가',
      pop: pops.length ? Math.max.apply(null, pops) : null,
    };
  });
  const d = j.daily || {};
  const di = (d.time || []).indexOf(today);
  const tmin = di >= 0 && d.temperature_2m_min ? d.temperature_2m_min[di] : null;
  const tmax = di >= 0 && d.temperature_2m_max ? d.temperature_2m_max[di] : null;
  const sunset = di >= 0 && d.sunset ? String(d.sunset[di]).slice(11, 16) : '';

  // 외출 포인트: 확인된 숫자로만
  const tips = [];
  const rainy = bands.slice(0, 4).filter(function (b) { return b.pop !== null && b.pop >= 50; });
  if (rainy.length) tips.push('☂️ 우산 (' + rainy.map(function (b) { return b.name.split(' ')[1] + ' ' + b.pop + '%'; }).join(', ') + ')');
  if (tmin !== null && tmax !== null && tmax - tmin >= 10) tips.push('일교차 ' + Math.round(tmax - tmin) + '° — 겉옷');
  if (tmin !== null && tmin <= 3) tips.push('🥶 최저 ' + Math.round(tmin) + '°');
  if (tmax !== null && tmax >= 31) tips.push('🥵 최고 ' + Math.round(tmax) + '°');

  const summary = WEATHER_PLACE.name + ' ' + (tmin !== null && tmax !== null ? Math.round(tmin) + '~' + Math.round(tmax) + '°' : '기온 확인 불가') +
    (rainy.length ? ' · 비 ' + Math.max.apply(null, rainy.map(function (b) { return b.pop; })) + '%' : ' · 비 소식 없음');
  return { ok: true, place: WEATHER_PLACE.name, summary: summary, bands: bands, tips: tips, sunset: sunset, source: 'Open-Meteo · ' + fetchedHm + ' 확인' };
}

/** 오늘 날씨 (1시간 캐시). 실패해도 페이지는 떠야 함 */
function weatherToday_(now) {
  const today = ymd_(now);
  const cache = CacheService.getScriptCache();
  const key = 'WX_' + today + '_' + Utilities.formatDate(now, TZ, 'HH');
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  let out;
  try {
    const r = UrlFetchApp.fetch(weatherUrl_(), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode());
    out = weatherFromApi_(JSON.parse(r.getContentText()), today, Utilities.formatDate(now, TZ, 'HH:mm'));
  } catch (err) {
    out = { ok: false, place: WEATHER_PLACE.name, why: '조회 실패 (' + String(err.message || err).slice(0, 40) + ')' };
  }
  if (out.ok) cache.put(key, JSON.stringify(out), 3600);
  return out;
}

// ════════ Diet.gs ════════
/**
 * 식단 연결 — '식단' 시트를 읽어 pipeline.gs(processInput)로 계산하고 기록 탭에 남긴다.
 * 원칙은 식단 모듈 그대로: AI는 말만 정리, 숫자는 DB, 계산은 코드.
 */

const DIET_SHEET_ID = '1f7qh6xKZ2Lfvk-A918_z5fax4SLeHxSkRAs5kn0arPs';

/** ai: parseAi_ 결과, rawText: 말한 원문 */
function logDietFromAi_(ai, rawText, now) {
  const date = ai.date || Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const meal = ai.meal || mealByHour_(Number(Utilities.formatDate(now, TZ, 'H')));
  const food = safeFoodText_(ai.food, rawText);

  let res, db, auto = [];
  try {
    db = loadDietDb_();
    res = processInput(meal + ' ' + food, db, {});
    // 내 음식 탭에 없는 것 → 식품영양DB에서 코드가 찾아서 이번 계산에만 붙임
    const miss = res.items.filter(function (it) { return it.code === CHECK.FOOD_NOT_FOUND; }).map(function (it) { return foodNameOf_(it.rawText); });
    if (miss.length) {
      auto = autoMatchFoods_(miss, db);
      if (auto.length) res = processInput(meal + ' ' + food, db, {});
    }
  } catch (err) {
    // 음식 탭 데이터 오류 등. 원문은 이미 비서 기록에 있으니 여기서 멈춘다.
    return { type: '식단', memo: '계산 오류: ' + err.message, message: '기록함. 식단 계산 오류: ' + err.message };
  }

  const ok = res.items.filter(function (it) { return it.status === 'OK'; });
  const bad = res.items.filter(function (it) { return it.status !== 'OK'; });
  if (ok.length) appendDietRows_(ok, db, res.meal, date, now);

  const t = roundForDisplay(res.total.total);
  const parts = [date.slice(5) + ' ' + res.meal];
  if (ok.length) parts.push(t.kcal + 'kcal 탄' + t.carb + ' 단' + t.protein + ' 지' + t.fat);
  if (bad.length) parts.push('확인 필요 ' + bad.map(function (it) { return it.rawText; }).join(', '));
  if (!res.items.length) parts.push('음식을 못 읽음');

  const tagOf = { saved: '(저장)', ai: '(AI 선택, 확인)', check: '(확인)' };
  if (auto.length) parts.push('DB 매칭: ' + auto.map(function (a) { return a.asked + '→' + a.name + tagOf[a.status]; }).join(', '));

  const day = dayTotal_(date);
  const dayLine = day ? '그날 누적 ' + day.kcal + 'kcal' : '';

  return {
    type: '식단',
    memo: parts.join(' / ') + (bad.length ? ' / ' + bad.map(function (it) { return it.message; }).join('; ') : ''),
    message: parts.join(', ') + (dayLine ? '. ' + dayLine : ''),
    // 카드 화면용
    card: {
      date: date, meal: res.meal, kcal: ok.length ? t.kcal : 0, carb: ok.length ? t.carb : 0, protein: ok.length ? t.protein : 0, fat: ok.length ? t.fat : 0,
      items: ok.map(function (it) { return it.rawText; }), bad: bad.map(function (it) { return it.rawText; }),
      auto: auto.map(function (a) { return a.asked + ' → ' + a.name + tagOf[a.status]; }),
    },
  };
}

/** AI가 원문에 없는 숫자를 만들어 넣었으면 AI 정리본을 버리고 원문을 쓴다. */
function safeFoodText_(food, rawText) {
  if (!food) return rawText;
  const nums = function (s) { return String(s).match(/\d+(?:\.\d+)?/g) || []; };
  const rawNums = nums(rawText);
  const invented = nums(food).some(function (n) { return rawNums.indexOf(n) < 0; });
  return invented ? rawText : food;
}

function mealByHour_(h) {
  if (h >= 4 && h < 11) return '아침';
  if (h >= 11 && h < 16) return '점심';
  if (h >= 16 && h < 22) return '저녁';
  return '간식';
}

// ── 시트 → pipeline이 쓰는 db 모양 ─────────────────────
function loadDietDb_() {
  const ss = SpreadsheetApp.openById(DIET_SHEET_ID);
  const rowsOf = function (name, cols) {
    const sh = ss.getSheetByName(name);
    const last = sh.getLastRow();
    return last < 2 ? [] : sh.getRange(2, 1, last - 1, cols).getValues();
  };
  const recipeRows = ss.getSheetByName('레시피') ? rowsOf('레시피', 8) : [];
  return dietDbFromRows_(rowsOf('음식', 14), rowsOf('단위', 6), rowsOf('별칭', 3), recipeRows);
}

function dietDbFromRows_(foodRows, servingRows, aliasRows, recipeRows) {
  const s = function (v) { return String(v === null || v === undefined ? '' : v).trim(); };
  const n = function (v) { return v === '' || v === null ? NaN : Number(v); };

  const foods = foodRows.filter(function (r) { return s(r[0]); }).map(function (r) {
    return {
      id: s(r[0]), name: s(r[1]), source: s(r[2]) || null, sourceId: s(r[3]) || null,
      basisAmount: n(r[5]), basisUnit: s(r[6]),
      kcal: n(r[7]), carb: n(r[8]), protein: n(r[9]), fat: n(r[10]),
      dataGrade: dataGradeOf_(r[11]),
    };
  });
  const servings = servingRows.filter(function (r) { return s(r[0]) && s(r[1]); }).map(function (r) {
    return {
      foodId: s(r[0]), unit: s(r[1]), amount: n(r[2]), basis: servingBasisOf_(r[3]),
      isDefault: r[4] === true || s(r[4]).toUpperCase() === 'TRUE',
    };
  });
  const aliases = aliasRows.filter(function (r) { return s(r[0]) && s(r[1]); }).map(function (r) {
    return { alias: s(r[0]), foodId: s(r[1]) };
  });
  const recipeFoods = buildRecipeFoods_(recipeRows || [], foods, servings);
  return { foods: foods.concat(recipeFoods), servings: servings, aliases: aliases };
}

// ── 레시피 ──────────────────────────────────────────────
/*
 * 레시피 탭: 재료 한 줄에 한 행. 같은 레시피ID끼리 묶는다.
 *   A 레시피ID | B 이름 | C 재료 food_id | D 양 | E 단위 | F 완성중량(g) | G 1회단위 | H 메모
 * - 재료는 음식 탭(또는 다른 레시피)에 있어야 한다. 단위는 g/ml 또는 단위 탭에 등록된 것(계란 1 개).
 * - 완성중량을 비우면 재료 무게 합을 쓴다. 졸이거나 구워서 무게가 변하면 완성중량을 적는다.
 * - 1회단위를 적으면 "레시피 전체 = 그 단위 1개"로 단위가 자동 등록된다. (계란후라이 1 개)
 * - 레시피는 100g 기준 음식 한 줄로 바뀌어 엔진에 들어간다. 등급은 항상 근사.
 * 문제가 있으면 조용히 넘기지 않고 예외를 던진다 (틀린 숫자가 기록되는 것보다 낫다).
 */
function buildRecipeFoods_(recipeRows, baseFoods, servings) {
  const s = function (v) { return String(v === null || v === undefined ? '' : v).trim(); };
  const groups = {}, order = [];
  recipeRows.forEach(function (r) {
    const id = s(r[0]);
    if (!id) return;
    if (!groups[id]) { groups[id] = { id: id, name: '', cooked: NaN, unit: '', items: [] }; order.push(id); }
    const g = groups[id];
    if (!g.name && s(r[1])) g.name = s(r[1]);
    if (!(g.cooked > 0) && s(r[5])) g.cooked = Number(r[5]);
    if (!g.unit && s(r[6])) g.unit = s(r[6]);
    if (s(r[2])) g.items.push({ foodId: s(r[2]), amount: Number(r[3]), unit: s(r[4]) || null });
  });

  const baseById = {};
  baseFoods.forEach(function (f) { baseById[f.id] = f; });
  order.forEach(function (id) {
    if (baseById[id]) throw new Error('레시피ID "' + id + '"가 음식 탭 food_id와 겹침');
  });

  const done = {}, visiting = {};
  const getFood = function (id, from) {
    if (baseById[id]) return baseById[id];
    if (groups[id]) return compute(id);
    throw new Error('레시피 ' + from + ': 재료 "' + id + '"가 음식 탭에 없음');
  };
  const compute = function (id) {
    if (done[id]) return done[id];
    if (visiting[id]) throw new Error('레시피 ' + id + ': 자기 자신을 재료로 씀');
    visiting[id] = true;
    const g = groups[id];
    if (!g.items.length) throw new Error('레시피 ' + id + ': 재료가 없음');

    const sum = emptyNutrients();
    let weight = 0, hasMl = false;
    const parts = [];
    g.items.forEach(function (it) {
      const f = getFood(it.foodId, id);
      const r = resolveAmount(f, servings, it.amount, it.unit);
      if (!r.ok) throw new Error('레시피 ' + id + ': ' + r.message);
      const nut = calculateNutrients(f, r.consumed);
      NUTRIENTS.forEach(function (k) { sum[k] += nut[k]; });
      if (f.basisUnit === 'g') weight += r.consumed; else hasMl = true;
      parts.push(it.foodId + ' ' + it.amount + (it.unit || f.basisUnit));
    });

    let total = weight;
    if (g.cooked > 0) total = g.cooked;
    else if (hasMl) throw new Error('레시피 ' + id + ': ml 재료가 있어서 완성중량(g)을 적어야 함');
    if (!(total > 0)) throw new Error('레시피 ' + id + ': 무게가 0');

    const food = {
      id: id, name: g.name || id, source: '레시피', sourceId: parts.join(' + '),
      basisAmount: 100, basisUnit: 'g', dataGrade: 'approx',
    };
    NUTRIENTS.forEach(function (k) { food[k] = sum[k] * 100 / total; });
    validateFood(food);

    if (g.unit) {
      const hasDefault = servings.some(function (x) { return x.foodId === id && x.isDefault; });
      servings.push({ foodId: id, unit: g.unit, amount: total, basis: 'standard', isDefault: !hasDefault });
    }
    delete visiting[id];
    done[id] = food;
    return food;
  };

  return order.map(compute);
}

function dataGradeOf_(v) {
  const s = String(v || '').trim();
  if (s === '정밀' || s === 'precise') return 'precise';
  if (s === '근사' || s === 'approx') return 'approx';
  return s; // 엔진이 잘못된 값이라고 알려준다
}

function servingBasisOf_(v) {
  const s = String(v || '').replace(/\s/g, '');
  if (s.indexOf('라벨') >= 0 || s === 'label') return 'label';
  if (s.indexOf('잼') >= 0 || s.indexOf('측정') >= 0 || s === 'measured') return 'measured';
  if (s.indexOf('표준') >= 0 || s === 'standard') return 'standard';
  return s;
}

// ── 식단 기록 탭 ────────────────────────────────────────
function appendDietRows_(items, db, meal, date, now) {
  const sh = SpreadsheetApp.openById(DIET_SHEET_ID).getSheetByName('기록');
  const foodsById = {};
  db.foods.forEach(function (f) { foodsById[f.id] = f; });
  const rows = items.map(function (it) { return dietRowOf_(it, foodsById[it.foodId], meal, date, now); });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const start = sh.getLastRow() + 1;
    sh.getRange(start, 2, rows.length, 1).setNumberFormat('@'); // 날짜는 글자로
    sh.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
  } finally {
    lock.releaseLock();
  }
}

/** 기록 탭 24열. 그날 쓴 음식 값을 통째로 복사한다(스냅샷). */
function dietRowOf_(it, food, meal, date, now) {
  const snap = createSnapshot({
    item: it, food: food, recordId: Utilities.getUuid().slice(0, 8),
    date: date, meal: meal, createdAt: now,
  });
  return [
    snap.recordId, snap.date, snap.meal, snap.rawText, snap.foodId, snap.foodName,
    snap.amount, snap.unit, snap.consumed, snap.basisAmount, snap.basisUnit,
    snap.base.kcal, snap.base.carb, snap.base.protein, snap.base.fat,
    snap.calc.kcal, snap.calc.carb, snap.calc.protein, snap.calc.fat,
    snap.grade, snap.reason, snap.source, snap.sourceId, snap.createdAt,
  ];
}

/** 그날 기록 탭 kcal 합계 (표시용) */
/** 식단 기록 탭의 줄들. Y칸(상태)이 '취소'인 줄은 뺌 (행은 지우지 않고 상태로 처리) */
const DIET_STATE_COL = 25;
function dietLogRows_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const w = Math.min(Math.max(sh.getLastColumn(), 19), DIET_STATE_COL);
  return sh.getRange(2, 1, last - 1, w).getValues().filter(function (v) { return String(v[DIET_STATE_COL - 1] || '').trim() !== '취소'; });
}

function dayTotal_(date) {
  const sh = SpreadsheetApp.openById(DIET_SHEET_ID).getSheetByName('기록');
  const last = sh.getLastRow();
  if (last < 2) return null;
  const rows = dietLogRows_(sh);
  let kcal = 0, found = false;
  rows.forEach(function (r) {
    if (toDateStr_(r[1]) !== date) return;
    const k = Number(r[15]);
    if (Number.isFinite(k)) { kcal += k; found = true; }
  });
  return found ? { kcal: Math.round(kcal) } : null;
}


// ── 식품영양DB 자동 매칭 ────────────────────────────────
/*
 * 투트랙
 *   코드: 식품영양DB(식약처음식·식약처가공·한국성분표)를 시트 검색(TextFinder)으로 찾고, 이름 규칙으로 점수 매김.
 *         계란→달걀, 컵라면→컵, 작은/큰 같은 크기말 처리. 같은 이름이 여러 줄이면 가정식·g 기준을 먼저.
 *   AI : 코드가 확실한 걸 못 고를 때만, 코드가 찾은 후보 목록에서 번호 하나만 고름 (숫자는 안 만듦).
 *   숫자(영양값·1개 중량)는 전부 DB 그대로. 등급은 근사, 결과에 '확인' 표시.
 */
const FOODDB_ID = '1ZM3LloeimYyj6eSv5sKPlvdhkz_LGUHJyPDu2uWV1g0';
const FOODDB_TABS = ['식약처음식', '식약처가공', '한국성분표'];
const FOODDB_KIND_RANK = { '가정식': 0, '외식 분석': 1, '외식 산출': 2, '급식': 3 };

function foodNameOf_(rawText) {
  return String(rawText || '').replace(/\d+(?:\.\d+)?\s*(kg|g|ml|l|개|그릇|공기|인분|컵|봉지|조각|장)?/gi, ' ').replace(/\s+/g, ' ').trim();
}

/** 검색에 쓸 이름 변형: 원래 이름, 계란→달걀, 컵라면→컵, 크기말 제거 */
function foodNameVariants_(name) {
  const base = String(name || '').replace(/\s+/g, '');
  const out = [];
  const add = function (v) { if (v && out.indexOf(v) < 0) out.push(v); };
  [base, base.replace(/계란/g, '달걀')].forEach(function (b) {
    add(b);
    add(b.replace(/(작은|큰)/g, ''));
    add(b.replace(/(작은|큰)/g, '').replace(/컵라면$/, '컵'));
    add(b.replace(/컵라면$/, '컵'));
  });
  // 넓게 찾기용: 크기·수량 말 빼고, 첫 단어만
  add(base.replace(/(작은거|큰거|작은|큰|하나|한개|조금|컵라면)/g, ''));
  const first = String(name || '').trim().split(/\s+/)[0];
  if (first && first.length >= 2) add(first.replace(/계란/g, '달걀'));
  return out;
}

/*
 * v0.9.2 흐름 (코드 먼저, AI는 검산만, 검산 통과하면 저장 → 다음부터 AI 안 부름)
 *   1. 코드: DB 후보를 찾고 점수로 1등을 정함
 *   2. AI : 후보 목록(코드 1등 포함, 순서는 섞임)에서 같은 음식 번호를 고름 = 검산
 *   3. 코드: AI 답이 코드 1등과 같고, 숫자가 말이 되면 → 음식·단위·별칭 탭에 저장 (status 'saved')
 *            AI가 다른 걸 고르면 → AI 쪽을 쓰되 저장 안 함, (확인) 표시 (status 'ai')
 *            AI가 안 되면 → 코드 1등을 쓰되 저장 안 함, (확인) 표시 (status 'check')
 *            AI가 0(없음) 또는 엉뚱한 번호 → 매칭 안 함 → 확인 필요
 */
const FOOD_SANE = { kcalPer100Max: 950, servingMin: 1, servingMax: 2000 };

/** 숫자가 말이 되는지 코드가 검사. 문제 없으면 '' */
function foodInsane_(c) {
  if (!(c.kcal >= 0) || c.kcal > FOOD_SANE.kcalPer100Max * (c.basis || 100) / 100) return 'kcal 이상(' + c.kcal + ')';
  const macro = (c.carb || 0) * 4 + (c.protein || 0) * 4 + (c.fat || 0) * 9;
  if (c.kcal > 50 && macro > 0 && (macro > c.kcal * 1.6 || macro < c.kcal * 0.4)) return '탄단지와 kcal이 안 맞음';
  if (c.serving && (c.serving < FOOD_SANE.servingMin || c.serving > FOOD_SANE.servingMax)) return '1개 중량 이상(' + c.serving + ')';
  return '';
}

/** 이름 목록 → db 에 음식·단위·별칭을 추가. 검산 통과한 건 시트에도 저장. 반환: 붙인 것 목록 */
function autoMatchFoods_(names, db) {
  const added = [];
  let ss = null;
  const cache = CacheService.getScriptCache();
  names.forEach(function (name) {
    if (!name) return;
    const cacheKey = 'FOODDB2_' + hash_(name);
    let got = null;
    const cached = cache.get(cacheKey);
    if (cached) {
      got = JSON.parse(cached);
    } else {
      if (!ss) ss = SpreadsheetApp.openById(FOODDB_ID);
      got = searchFoodDb_(ss, name);
      if (got && got.status !== 'saved') cache.put(cacheKey, JSON.stringify(got), 21600); // 저장된 건 음식 탭이 기억
    }
    if (!got) return;
    const hit = got.hit;
    const id = 'DB:' + hit.code;
    const isNew = !db.foods.some(function (f) { return f.id === id; });
    const food = {
      id: id, name: hit.name, source: '식품영양DB ' + hit.tab, sourceId: hit.code,
      basisAmount: hit.basis, basisUnit: hit.unit, kcal: hit.kcal, carb: hit.carb, protein: hit.protein, fat: hit.fat, dataGrade: 'approx',
    };
    const serving = hit.serving > 0 && hit.servingUnit === hit.unit ? { foodId: id, unit: '개', amount: hit.serving, basis: 'label', isDefault: true } : null;
    if (isNew) {
      db.foods.push(food);
      if (serving) db.servings.push(serving);
    }
    db.aliases.push({ alias: name, foodId: id });

    let status = got.status;
    if (status === 'saved') {
      try { saveMatchedFood_(name, hit, isNew, !!serving); } catch (err) { status = 'check'; }
    }
    added.push({
      asked: name, status: status,
      name: hit.name + (hit.company ? '(' + hit.company + ')' : '') + (hit.kind && hit.kind !== '가공식품' ? ' ' + hit.kind : ''),
    });
  });
  return added;
}

/** 검산 통과한 매칭을 식단 시트에 남김: 음식(처음이면)·단위(처음이면)·별칭 */
function saveMatchedFood_(asked, hit, isNew, hasServing) {
  const ss = SpreadsheetApp.openById(DIET_SHEET_ID);
  const id = 'DB:' + hit.code;
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (isNew) {
      ss.getSheetByName('음식').appendRow([id, hit.name + (hit.company ? ' (' + hit.company + ')' : ''), '식품영양DB ' + hit.tab, hit.code, hit.kind,
        hit.basis, hit.unit, hit.kcal, hit.carb, hit.protein, hit.fat, '근사', '자동 매칭 "' + asked + '" (코드·AI 일치)', today]);
      if (hasServing) {
        ss.getSheetByName('단위').appendRow([id, '개', hit.serving, hit.tab === '식약처가공' ? '라벨' : '표준 1인분', true, '식품영양DB 1개·1인분 중량']);
      }
    }
    ss.getSheetByName('별칭').appendRow([asked, id, '자동 매칭 ' + today]);
  } finally {
    lock.releaseLock();
  }
}

/** DB에서 후보를 모으고 코드 점수로 줄 세움. AI 안 씀. 반환: { variants, cands, ranked:[{c,s}], codePick } */
function foodCandidates_(ss, name) {
  const variants = foodNameVariants_(name);
  const cands = [];
  const seen = {};
  FOODDB_TABS.forEach(function (tab) {
    const sh = ss.getSheetByName(tab);
    if (!sh) return;
    const col = sh.getRange(2, 2, Math.max(1, sh.getLastRow() - 1), 1);
    variants.slice(0, 7).forEach(function (q) {
      if (cands.length >= 60) return;
      col.createTextFinder(q).matchCase(false).findAll().slice(0, 30).forEach(function (cell) {
        const r = cell.getRow();
        if (seen[tab + r]) return;
        seen[tab + r] = true;
        const v = sh.getRange(r, 1, 1, 13).getValues()[0];
        const c = {
          tab: tab, code: String(v[0]), name: String(v[1]), kind: String(v[2] || ''), company: String(v[4] || ''),
          basis: Number(v[5]) || 100, unit: String(v[6] || 'g'), kcal: Number(v[7]), carb: Number(v[8]) || 0, protein: Number(v[9]) || 0, fat: Number(v[10]) || 0,
          serving: Number(v[11]) || 0, servingUnit: String(v[12] || ''),
        };
        if (!foodInsane_(c)) cands.push(c); // 숫자가 이상한 줄은 후보에서 뺌
      });
    });
  });

  // 코드 점수: 이름이 변형 중 하나와 정확히 같으면 최우선, 그다음 '달걀말이_…'처럼 대표명이 같은 것
  const norm = function (s) { return String(s).replace(/\s+/g, '').replace(/_/g, ''); };
  const score = function (c) {
    const n = norm(c.name), head = String(c.name).split('_')[0].replace(/\s+/g, '');
    let sc = 0;
    if (variants.indexOf(n) >= 0) sc = 100;
    else if (variants.indexOf(head) >= 0) sc = 70;
    else return 0;
    sc -= (FOODDB_KIND_RANK[c.kind] !== undefined ? FOODDB_KIND_RANK[c.kind] : 2) * 3;
    if (c.unit === 'g') sc += 2;
    return sc;
  };
  const ranked = cands.map(function (c) { return { c: c, s: score(c) }; }).filter(function (x) { return x.s > 0; })
    .sort(function (a, b) { return b.s - a.s || (a.c.code < b.c.code ? 1 : -1); });
  return { variants: variants, cands: cands, ranked: ranked, codePick: ranked.length ? ranked[0].c : null };
}

/** DB 검색 → 코드 1등 → AI 검산. 반환: { hit, status } 또는 null */
function searchFoodDb_(ss, name) {
  const found = foodCandidates_(ss, name);
  const cands = found.cands, codePick = found.codePick;
  if (!cands.length) return null;

  // AI 검산용 목록: 코드 1등 + 나머지 후보, 코드 순위가 드러나지 않게 식품코드 순으로 정렬
  const pool = (codePick ? [codePick] : []).concat(cands.filter(function (c) { return c !== codePick; })).slice(0, 12);
  pool.sort(function (a, b) { return a.code < b.code ? -1 : a.code > b.code ? 1 : 0; });

  let k = NaN;
  try {
    const txt = callClaudeText_(
      '사용자가 먹었다고 말한 음식과 같은 음식을 후보에서 번호 하나로만 답해. 크기(작은/큰)·제조사·조리법까지 맞는 것을 골라. 같은 음식이 없으면 0. 다른 말은 하지 마.',
      '먹은 것: ' + name + '\n후보:\n' + pool.map(function (c, i) {
        return (i + 1) + '. ' + c.name + (c.company ? ' / ' + c.company : '') + ' / ' + c.kind + (c.serving ? ' / 1개 ' + c.serving + c.servingUnit : '');
      }).join('\n'),
      10, '음식검산');
    const m = String(txt).match(/\d+/);
    if (m) k = Number(m[0]);
  } catch (err) {
    // AI 안 됨 → 아래에서 코드 1등만 (확인) 으로
  }

  if (!isFinite(k)) return codePick ? { hit: codePick, status: 'check' } : null;
  if (k < 1 || k > pool.length) return null; // 0 = 같은 게 없음, 범위 밖 = 엉뚱한 답 → 매칭 안 함
  const aiPick = pool[k - 1];
  if (codePick && aiPick === codePick) return { hit: codePick, status: 'saved' };
  return { hit: aiPick, status: 'ai' };
}

// ── 식품DB 조회: "참깨스틱 데이터에 있어?" (기록 안 함, AI 안 씀) ─────────────
const FOOD_LOOKUP_RE = /^(.*?)\s*(?:식품\s*)?(?:데이터베이스|데이터|디비|db)\s*(?:에서|에는|에도|에)?\s*(.*?)\s*(?:있|없|검색|찾|확인|들어)/i;

/** "○○ 데이터에 있어?" → 음식 이름. 아니면 '' */
function foodLookupName_(text) {
  const m = String(text || '').trim().match(FOOD_LOOKUP_RE);
  if (!m) return '';
  let name = (m[1] || m[2] || '').replace(/^(내|우리|혹시|그럼)\s+/, '').replace(/\s*(이|가|도|은|는)$/, '').trim();
  name = name.replace(/\s*(좀|한번)$/, '').trim();
  return name.length >= 1 && name.length <= 20 ? name : '';
}

const FOOD_LOOKUP_SHOW = 5;

function foodLookupLine_(c) {
  const bits = [c.name + (c.company ? '(' + c.company + ')' : '')];
  if (c.kind && c.kind !== '가공식품') bits.push(c.kind);
  bits.push(c.basis + c.unit + '당 ' + Math.round(c.kcal) + 'kcal 탄' + Math.round(c.carb * 10) / 10 + ' 단' + Math.round(c.protein * 10) / 10 + ' 지' + Math.round(c.fat * 10) / 10);
  bits.push(c.serving ? '1개 ' + c.serving + c.servingUnit : '1개 중량 없음');
  return '· ' + bits.join(' · ');
}

/** 내 음식 탭 → 식품DB 순서로 찾아 보여줌. 반환: 화면에 보낼 글 */
function foodLookup_(name) {
  const squash = function (v) { return String(v || '').replace(/\s+/g, ''); };
  const q = squash(name);
  let mine = [];
  try {
    const db = loadDietDb_();
    const ids = {};
    db.aliases.forEach(function (a) { if (squash(a.alias) === q) ids[a.foodId] = true; });
    mine = db.foods.filter(function (f) { return ids[f.id] || squash(f.name) === q; });
  } catch (err) { /* 내 음식 탭을 못 읽어도 DB 조회는 함 */ }
  const lines = [];
  if (mine.length) {
    lines.push('🔎 ' + name + ': 내 음식에 있음');
    mine.slice(0, 3).forEach(function (f) {
      lines.push('· ' + f.name + ' · ' + f.basisAmount + f.basisUnit + '당 ' + Math.round(f.kcal) + 'kcal 탄' + f.carb + ' 단' + f.protein + ' 지' + f.fat);
    });
    lines.push('→ "간식 ' + name + ' 30" 처럼 끼니와 양을 말하면 바로 기록돼요');
    return lines.join('\n');
  }
  let found = null;
  try {
    found = foodCandidates_(SpreadsheetApp.openById(FOODDB_ID), name);
  } catch (err) {
    return '⚠️ 식품DB를 못 읽음: ' + String(err.message || err).slice(0, 40);
  }
  if (!found.cands.length) {
    return '🔎 ' + name + ': 식품DB(' + FOODDB_TABS.join('·') + ')에 이름이 안 걸림\n→ 제품 이름이 다르게 등록됐을 수 있어요. 포장지의 정확한 이름이나 앞부분만 말해 봐요';
  }
  // 이름이 정확히 맞는 것 먼저, 나머지는 후보 순서대로
  const ordered = found.ranked.map(function (x) { return x.c; });
  found.cands.forEach(function (c) { if (ordered.indexOf(c) < 0) ordered.push(c); });
  const exact = found.ranked.length > 0;
  lines.push('🔎 ' + name + ': 식품DB에 ' + (exact ? '있음' : '비슷한 이름만 있음') + ' (후보 ' + found.cands.length + '개 중 ' + Math.min(FOOD_LOOKUP_SHOW, ordered.length) + '개)');
  ordered.slice(0, FOOD_LOOKUP_SHOW).forEach(function (c) { lines.push(foodLookupLine_(c)); });
  lines.push(exact ? '→ "간식 ' + name + ' 30" 처럼 끼니와 양을 말하면 이걸로 기록하고 저장해요' : '→ 이름이 정확히 같은 건 없어요. 위 후보 이름 그대로 말하면 기록돼요');
  return lines.join('\n');
}

// ── 빠른 길: AI 없이 식단 기록 ───────────────────────────
/*
 * "점심 밥 300 닭가슴살 260", "어제 저녁 닭찌 200 먹음" 처럼
 * 끼니로 시작하고, 음식이 전부 내 음식 탭(별칭 포함)에 있고, 계산까지 문제없으면 AI 추출을 건너뜀.
 * 하나라도 모르는 음식·애매한 양이 있으면 null → 원래대로 AI가 읽음.
 */
const FAST_DIET_RE = /^(?:(오늘|어제)\s*)?(아침|점심|저녁|간식|야식|아점)(?:에|으로|은|는|밥)?\s+(.+?)\s*(?:먹음|먹었어|먹었다|먹었음|먹엇어|먹엇음)?\s*[.!~]*$/;
const FAST_DIET_STOP = /(먹을|먹자|예정|사야|사기|살까|주문|내일|모레|약속|싶|추천|어디|\?|랑\s*같이|했어|했음|운동|잤|공부)/;

function fastDiet_(text) {
  const m = String(text || '').trim().match(FAST_DIET_RE);
  if (!m || FAST_DIET_STOP.test(text)) return null;
  const meal = m[2] === '야식' ? '간식' : m[2] === '아점' ? '점심' : m[2];
  const food = m[3].replace(/\s*(먹음|먹었어|먹었다|먹었음)$/, '').trim();
  if (!food) return null;
  let res;
  try {
    res = processInput(meal + ' ' + food, loadDietDb_(), {});
  } catch (err) {
    return null;
  }
  if (!res.items.length || (res.orphans && res.orphans.length)) return null;
  if (res.items.some(function (it) { return it.status !== 'OK'; })) return null;
  const it = blankItem_('식단');
  it.tense = '완료';
  it.meal = meal;
  it.food = food;
  if (m[1] === '어제') it.date_text = '어제';
  return [it];
}

// ════════ Body.gs ════════
/**
 * 몸 엔진 — 운동·감량 계산 (운동·다이어트 감량예측 계산 엔진 v1.0 문서 기반)
 *
 * 원칙 (문서 0장)
 *   - 모르는 숫자는 안 채움 → NEEDS_CHECK / NO_DATA
 *   - AI는 말 정리만. 계산은 전부 여기 코드
 *   - 운동 kcal은 참고용. 유지칼로리(TDEE)에 절대 더하지 않음 (관측 TDEE에 이미 들어 있음 → 이중계산)
 *   - 체중은 예측보다 관측 추세 우선
 *
 * 등급: OBSERVED / FORMULA_ESTIMATE / HEURISTIC_RANGE / SCENARIO_ONLY / NEEDS_CHECK / NO_DATA
 */

const BODY_SHEET = '체중';

// 실제 루틴 (0=일). 22~23시. 바꾸면 여기만
const ROUTINE = { 1: '푸쉬', 2: '풀', 4: '푸쉬', 5: '풀', 6: '레그' };
const ROUTINE_TIME = '22:00~23:00';

const KCAL_PER_KG = 7700;               // 지방 중심 근사 환산 (정밀 생리 공식 아님)
const TDEE_WINDOW_DAYS = 28;            // 관측 TDEE: 최근 며칠을 볼지
const TDEE_MIN_SPAN_DAYS = 21;          // 앞·뒤 체중 평균 사이가 최소 며칠
const TDEE_MIN_INTAKE_DAYS = 14;        // 식단 기록 있는 날 최소
const TDEE_END_WEIGHTS = 2;             // 앞 7일·뒤 7일 각각 체중 최소 횟수
const SCENARIO_K = [10, 20, 35];        // 체중 1kg 줄 때 하루 소비 감소(kcal) 가정 — 민감도용
const SCENARIO_WEEKS = [4, 13, 26, 35];
const LYTLE_SE = 28.5;                  // Lytle 2019 표준오차 (kcal)

// 목표 (바보가 정함: 적자 500, 낮게 잡기)
const PAL_LOW = 1.4, PAL_HIGH = 1.55;   // 활동계수: 거의 앉아서 공부 + 웨이트 주 5 + 산책
const DEFICIT_KCAL = 500;
const PROTEIN_TARGET = [180, 200];
const WORKOUT_WEEK_TARGET = 5;
const WALK_MIN_TARGET = [30, 60];       // 하루
const LOW_INTAKE_KCAL = 2000, LOW_PROTEIN_G = 120, LOW_CHECK_HOUR = 21;
const RECENT_WEIGHT_DAYS = 30;          // 이보다 오래된 체중으로는 예측 안 함

const MET = { walkSlow: 2.8, walk: 3.8, walkFast: 4.8, stairSlow: 4.5, stair: 6.8, stairFast: 9.3 };

// ── 순수 계산 ──────────────────────────────────────────

/** 걷기·계단: 휴식 대비 추가 소모(net) = (MET−1)×3.5×체중/200×분 */
function metNet_(met, weightKg, minutes) {
  if (!(weightKg > 0) || !(minutes >= 0) || !(met >= 1)) return null;
  return (met - 1) * 3.5 * weightKg / 200 * minutes;
}

/**
 * Lytle 2019 웨이트 1회 순소모(net). TV = Σ(중량×횟수), kg
 *   0.874H − 0.596A − 1.016FM + 1.638LM + 2.461(TV/1000) − 110.742
 * 하나라도 없으면 NEEDS_CHECK. 골격근량을 제지방량 대신 쓰면 안 됨.
 */
function lytleNet_(p) {
  const need = { '키': p.height, '나이': p.age, '체지방량': p.fm, '제지방량': p.lm, '총볼륨': p.tv };
  const miss = Object.keys(need).filter(function (k) { return !(Number(need[k]) > 0); });
  if (miss.length) return { grade: 'NEEDS_CHECK', kcal: null, why: miss.join('·') + ' 없음' };
  const k = 0.874 * p.height - 0.596 * p.age - 1.016 * p.fm + 1.638 * p.lm + 2.461 * (p.tv / 1000) - 110.742;
  if (!(k > 0)) return { grade: 'NEEDS_CHECK', kcal: null, why: '계산값이 0 이하 — 입력 확인' };
  return { grade: 'FORMULA_ESTIMATE', kcal: Math.round(k), lo: Math.round(Math.max(0, k - LYTLE_SE)), hi: Math.round(k + LYTLE_SE) };
}

/** "벤치 60x10x5, 랫풀 50*12" → 총볼륨(kg). 중량×횟수(×세트). 숫자 없으면 0 (만들지 않음) */
function totalVolume_(text) {
  let tv = 0;
  const re = /(\d+(?:\.\d+)?)\s*(?:kg|키로)?\s*[x×*]\s*(\d+)(?:\s*[x×*]\s*(\d+))?/gi;
  let m;
  while ((m = re.exec(String(text || '')))) tv += Number(m[1]) * Number(m[2]) * (m[3] ? Number(m[3]) : 1);
  return tv;
}

/** 운동 한 줄 → 종류 판정 + 추가 소모 추정 */
function workoutEstimate_(row, weightKg, profile) {
  const t = String(row.kind || '') + ' ' + String(row.detail || '');
  const min = Number(row.minutes) || 0;
  if (/산책|걷기|걸음|워킹|걸었/.test(t)) {
    const met = /빠르|빨리|파워/.test(t) ? MET.walkFast : /천천|느리|느긋/.test(t) ? MET.walkSlow : MET.walk;
    if (!min) return { type: '걷기', grade: 'NO_DATA', kcal: null, why: '시간 없음' };
    if (!weightKg) return { type: '걷기', grade: 'NEEDS_CHECK', kcal: null, why: '체중 기록 없음' };
    return { type: '걷기', grade: 'FORMULA_ESTIMATE', kcal: Math.round(metNet_(met, weightKg, min)), met: met };
  }
  if (/계단|스텝|천국/.test(t)) {
    const met = /빠르|빨리/.test(t) ? MET.stairFast : /천천|느리/.test(t) ? MET.stairSlow : MET.stair;
    if (!min) return { type: '계단', grade: 'NO_DATA', kcal: null, why: '시간 없음' };
    if (!weightKg) return { type: '계단', grade: 'NEEDS_CHECK', kcal: null, why: '체중 기록 없음' };
    return { type: '계단', grade: 'FORMULA_ESTIMATE', kcal: Math.round(metNet_(met, weightKg, min)), met: met };
  }
  // 웨이트: 세트 기록(TV)과 체성분이 다 있어야만 Lytle. 시간만으로는 계산 안 함 (문서 3-4)
  const tv = totalVolume_(row.detail);
  if (!tv) return { type: '웨이트', grade: 'NO_DATA', kcal: null, why: '세트 기록 없음' };
  const l = lytleNet_({ height: profile.height, age: profile.age, fm: profile.fm, lm: profile.lm, tv: tv });
  return Object.assign({ type: '웨이트', tv: tv }, l);
}

/** 날짜 차이(일) */
function daysDiff_(a, b) {
  return Math.round((parseYmdKst_(b).getTime() - parseYmdKst_(a).getTime()) / 86400000);
}

/**
 * 관측 유지칼로리 (문서 6-2 A 방식)
 *   TDEE ≈ 평균섭취 − 7700 × (뒤 평균체중 − 앞 평균체중) / 기간
 * intakeByDay: { 'yyyy-MM-dd': kcal } (기록 있는 날만), weights: [{date, kg}]
 * 데이터 모자라면 NEEDS_CHECK + 진행도
 */
function observedTdee_(intakeByDay, weights, today) {
  const from = addDaysYmd_(today, -(TDEE_WINDOW_DAYS - 1));
  const ws = weights.filter(function (w) { return w.date >= from && w.date <= today && w.kg > 0; })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  const progress = { weights: ws.length, intakeDays: 0, span: 0 };
  const fail = function (why) { return { grade: 'NEEDS_CHECK', tdee: null, why: why, progress: progress }; };
  if (ws.length < TDEE_END_WEIGHTS * 2) return fail('체중 기록 부족');

  const first = ws[0].date, last = ws[ws.length - 1].date;
  const early = ws.filter(function (w) { return daysDiff_(first, w.date) < 7; });
  const late = ws.filter(function (w) { return daysDiff_(w.date, last) < 7; });
  const meanOf = function (arr, f) { return arr.reduce(function (s, x) { return s + f(x); }, 0) / arr.length; };
  const dayNo = function (w) { return daysDiff_(first, w.date); };
  const span = meanOf(late, dayNo) - meanOf(early, dayNo);
  progress.span = Math.round(span);

  const days = Object.keys(intakeByDay).filter(function (d) { return d >= first && d <= last; });
  progress.intakeDays = days.length;

  if (early.length < TDEE_END_WEIGHTS || late.length < TDEE_END_WEIGHTS) return fail('앞·뒤 체중 기록 부족');
  if (span < TDEE_MIN_SPAN_DAYS) return fail('기간 부족');
  if (days.length < TDEE_MIN_INTAKE_DAYS) return fail('식단 기록일 부족');

  const intake = meanOf(days, function (d) { return intakeByDay[d]; });
  const wEarly = meanOf(early, function (w) { return w.kg; }), wLate = meanOf(late, function (w) { return w.kg; });
  const tdee = intake - KCAL_PER_KG * (wLate - wEarly) / span;
  return {
    grade: 'OBSERVED', tdee: Math.round(tdee), intake: Math.round(intake),
    weeklyKg: Math.round((wLate - wEarly) / span * 7 * 100) / 100,
    wEarly: Math.round(wEarly * 10) / 10, wLate: Math.round(wLate * 10) / 10, progress: progress,
  };
}

/**
 * 추정 유지칼로리 (관측값 나오기 전까지): 인바디 제지방량 → BMR(370+21.6×제지방) × 활동계수
 * 낮게 잡기로 했으므로 목표는 하한(×1.4) 기준
 */
function estimatedTdee_(lm) {
  if (!(lm > 0)) return { grade: 'NEEDS_CHECK', why: '제지방량 없음' };
  const bmr = 370 + 21.6 * lm;
  return { grade: 'FORMULA_ESTIMATE', bmr: Math.round(bmr), low: Math.round(bmr * PAL_LOW), high: Math.round(bmr * PAL_HIGH) };
}

/** 오늘 쓸 유지칼로리와 목표: 관측 있으면 관측, 없으면 추정 하한 */
function targetOf_(obs, est) {
  let tdee = null, src = '';
  if (obs && obs.grade === 'OBSERVED') { tdee = obs.tdee; src = '관측'; }
  else if (est && est.grade === 'FORMULA_ESTIMATE') { tdee = est.low; src = '인바디 추정'; }
  if (!tdee) return null;
  const out = { tdee: tdee, kcal: tdee - DEFICIT_KCAL, src: src, protein: PROTEIN_TARGET };
  if (src === '관측' && est && est.grade === 'FORMULA_ESTIMATE' && (obs.tdee < est.low - 300 || obs.tdee > est.high + 300)) {
    out.note = '실측이 인바디 추정(' + est.low + '~' + est.high + ')과 300 넘게 다름';
  }
  return out;
}

/** 주간 단순 동적 시나리오 (문서 7-2). NIH Hall 모델 아님. 체중 예언 아님 */
function projection_(w0, tdee0, intake, weeks, k) {
  if (!(w0 > 0) || !(tdee0 > 0) || !(intake > 0) || !(weeks >= 0) || !(k >= 0)) return [];
  let w = w0;
  const rows = [];
  for (let week = 1; week <= weeks; week++) {
    const tdee = tdee0 - k * (w0 - w);
    w -= 7 * (tdee - intake) / KCAL_PER_KG;
    rows.push({ week: week, kg: Math.round(w * 10) / 10, tdee: Math.round(tdee) });
  }
  return rows;
}

/**
 * 예측 시나리오 (SCENARIO_ONLY). 최근 체중이 있어야만.
 *   관측 있음 → 실제 평균섭취로 "지금처럼 먹으면", k = 10/20/35
 *   추정만    → 목표 kcal로 "목표대로 먹으면", 유지칼로리 = 추정 하한/가운데/상한 (k=20)
 * 반환: { basis, intake, mid:[{week,kg}], lo:[...], hi:[...] }
 */
function scenarios_(obs, w0, est, target) {
  if (!(w0 > 0)) return null;
  const maxW = SCENARIO_WEEKS[SCENARIO_WEEKS.length - 1];
  const pick = function (rows) { return SCENARIO_WEEKS.map(function (wk) { return { week: wk, kg: rows[wk - 1].kg }; }); };
  let runs, basis, intake;
  if (obs && obs.grade === 'OBSERVED') {
    intake = obs.intake; basis = '지금처럼 먹으면';
    runs = SCENARIO_K.map(function (k) { return projection_(w0, obs.tdee, intake, maxW, k); });
  } else if (est && est.grade === 'FORMULA_ESTIMATE' && target) {
    intake = target.kcal; basis = '목표대로 먹으면';
    runs = [est.low, Math.round((est.low + est.high) / 2), est.high].map(function (t) { return projection_(w0, t, intake, maxW, 20); });
  } else {
    return null;
  }
  const lo = pick(runs[0]), mid = pick(runs[1]), hi = pick(runs[2]);
  return { basis: basis, intake: intake, mid: mid, lo: lo, hi: hi };
}

/** 정적 환산: 목표 kg을 n일에 → 기간 평균 하루 적자 (문서 7-4). 권장 적자 아님 */
function staticDeficit_(kgLoss, days) {
  return days > 0 ? Math.round(KCAL_PER_KG * kgLoss / days) : null;
}

/** 'HH:mm' → 자정 기준 늦은 정도(분). 18시~ 은 음수(자정 전), 0~6시는 양수 */
function bedLateMin_(hm) {
  const m = String(hm || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const t = +m[1] * 60 + +m[2];
  if (t >= 18 * 60) return t - 1440;
  if (t < 12 * 60) return t;
  return null; // 낮잠 등
}

/**
 * 회복 판정 (문서 11장) — 최근 7일 수면
 *   00:30 넘어 잔 날 3일+ → SHIFT_TIME, 피곤·졸림 3일+ → REDUCE_LOAD, 기록 3일 미만 → NEEDS_CHECK, 그 외 KEEP
 */
function recoveryJudge_(sleepRows, today) {
  const from = addDaysYmd_(today, -6);
  const rows = sleepRows.filter(function (s) { return s.date >= from && s.date <= today; });
  if (rows.length < 3) return { verdict: 'NEEDS_CHECK', why: '최근 7일 수면 기록 ' + rows.length + '일' };
  const late = rows.filter(function (s) { const l = bedLateMin_(s.bed); return l !== null && l > 30; }).length;
  const tired = rows.filter(function (s) { return /피곤|졸|멍|과부하|별로|힘들|못\s*잤/.test(s.cond || ''); }).length;
  if (late >= 3) return { verdict: 'SHIFT_TIME', why: '7일 중 ' + late + '일 00:30 넘어 잠', late: late, tired: tired };
  if (tired >= 3) return { verdict: 'REDUCE_LOAD', why: '7일 중 ' + tired + '일 피곤·졸림', late: late, tired: tired };
  return { verdict: 'KEEP', why: '취침 지연 ' + late + '일, 피곤 ' + tired + '일', late: late, tired: tired };
}

/** 오늘 루틴 + 최근 4주 레그 빠진 토요일 수 */
function routineInfo_(today, workoutRows) {
  const dow = DAYS.indexOf(dowOfYmd_(today));
  const plan = ROUTINE[dow] || '휴식';
  let legMiss = 0;
  const from = addDaysYmd_(today, -27);
  const anyLog = workoutRows.some(function (w) { return w.date >= from && w.date <= today; });
  for (let i = 0; i < 28 && anyLog; i++) {
    const d = addDaysYmd_(today, -i);
    if (d === today || DAYS.indexOf(dowOfYmd_(d)) !== 6) continue;
    const did = workoutRows.some(function (w) { return w.date === d && /레그|하체|스쿼트|레그프레스/.test(w.kind + ' ' + w.detail); });
    if (did) break;
    legMiss++;
  }
  return { plan: plan, time: plan === '휴식' ? '' : ROUTINE_TIME, legMiss: legMiss };
}

// ── 시트 읽기 ──────────────────────────────────────────

function readWeights_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(BODY_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues()
    .filter(function (v) { return v[6] !== '정정' && Number(v[1]) > 0; })
    .map(function (v) { return { date: toDateStr_(v[0]), kg: Number(v[1]), fm: Number(v[2]) || 0, lm: Number(v[3]) || 0 }; });
}

function readWorkouts_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(WORKOUT_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues()
    .filter(function (v) { return v[5] !== '정정'; })
    .map(function (v) { return { date: toDateStr_(v[0]), kind: String(v[1] || ''), detail: String(v[2] || ''), minutes: Number(v[3]) || 0 }; });
}

function readSleeps_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SLEEP_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues()
    .filter(function (v) { return v[6] !== '정정'; })
    .map(function (v) {
      const hm = function (x) { return x instanceof Date ? Utilities.formatDate(x, TZ, 'HH:mm') : String(x || ''); };
      return { date: toDateStr_(v[0]), bed: hm(v[1]), wake: hm(v[2]), hours: v[3], cond: String(v[4] || '') };
    });
}

/** 식단 시트 기록 탭 → 날짜별 kcal (기록 있는 날만). 입력은 다 했다고 보고, 안 먹은 끼니는 그냥 없는 것 */
function readIntakeByDay_() {
  const out = {};
  try {
    const sh = SpreadsheetApp.openById(DIET_SHEET_ID).getSheetByName('기록');
    if (!sh || sh.getLastRow() < 2) return out;
    dietLogRows_(sh).forEach(function (v) {
      const d = toDateStr_(v[1]), k = Number(v[15]);
      if (d && isFinite(k)) out[d] = (out[d] || 0) + k;
    });
  } catch (err) {
    // 식단 시트 못 읽으면 빈 값 → TDEE NEEDS_CHECK
  }
  return out;
}

/** 키·나이: 스크립트 속성 HEIGHT_CM, AGE. 체지방량·제지방량: 체중 탭에 적힌 가장 최근 값 */
function bodyProfile_(weights) {
  const withComp = weights.filter(function (w) { return w.fm > 0 && w.lm > 0; });
  const c = withComp[withComp.length - 1];
  return {
    height: Number(prop_('HEIGHT_CM')) || 185,
    age: Number(prop_('AGE')) || 0,
    fm: c ? c.fm : 0, lm: c ? c.lm : 0, compDate: c ? c.date : '',
  };
}

// ── '오늘' 페이지용 ────────────────────────────────────
function bodyModel_(today, diet) {
  const weights = readWeights_();
  const workouts = readWorkouts_();
  const sleeps = readSleeps_();
  const profile = bodyProfile_(weights);

  const last7 = weights.filter(function (w) { return w.date > addDaysYmd_(today, -7) && w.date <= today; });
  const avg7 = last7.length ? Math.round(last7.reduce(function (s, w) { return s + w.kg; }, 0) / last7.length * 10) / 10 : null;
  const latest = weights.length ? weights[weights.length - 1] : null;
  const wNow = avg7 || (latest ? latest.kg : null);
  const recentW = latest && daysDiff_(latest.date, today) <= RECENT_WEIGHT_DAYS ? wNow : null;

  const weekStart = addDaysYmd_(today, -((DAYS.indexOf(dowOfYmd_(today)) - WEEK_START + 7) % 7));
  const week = workouts.filter(function (w) { return w.date >= weekStart && w.date <= today; });
  const ests = week.map(function (w) { return workoutEstimate_(w, wNow, profile); });
  const liftDates = [], known = [];
  let walkToday = 0;
  week.forEach(function (w, i) {
    const e = ests[i];
    if (e.type === '웨이트' && liftDates.indexOf(w.date) < 0) liftDates.push(w.date);
    if (e.type === '걷기' && w.date === today) walkToday += w.minutes;
    if (e.kcal !== null) known.push(e.kcal);
  });

  const obs = observedTdee_(readIntakeByDay_(), weights, today);
  const est = estimatedTdee_(profile.lm);
  const target = targetOf_(obs, est);
  return {
    routine: routineInfo_(today, workouts),
    doneToday: workouts.some(function (w) { return w.date === today; }),
    weight: { avg7: avg7, n7: last7.length, latest: latest, ageDays: latest ? daysDiff_(latest.date, today) : null, recent: recentW },
    comp: profile.compDate ? { date: profile.compDate, ageDays: daysDiff_(profile.compDate, today), fm: profile.fm, lm: profile.lm, ready: profile.age > 0 } : null,
    week: {
      liftDays: liftDates.length, target: WORKOUT_WEEK_TARGET,
      minutes: week.reduce(function (s, w) { return s + w.minutes; }, 0),
      netKcal: known.length ? known.reduce(function (s, k) { return s + k; }, 0) : null,
      noData: ests.length - known.length,
      walkToday: walkToday,
    },
    tdee: obs, est: est, target: target,
    intakeToday: diet && diet.ok ? { kcal: diet.kcal, protein: diet.protein, has: diet.meals.length > 0 } : null,
    scenarios: scenarios_(obs, recentW, est, target),
    recovery: recoveryJudge_(sleeps, today),
  };
}

/** 식단 칸에 붙일 목표 줄 */
function dietTargetLine_(b) {
  if (!b || !b.target) return '';
  const t = b.target, d = b.intakeToday || { kcal: 0, protein: 0 };
  const left = t.kcal - d.kcal;
  return '목표 ' + t.kcal.toLocaleString() + 'kcal (' + t.src + ' 유지 ' + t.tdee.toLocaleString() + ' − ' + DEFICIT_KCAL + ') · ' +
    (left >= 0 ? '남은 ' + left.toLocaleString() : left.toLocaleString().replace('-', '') + ' 넘음') +
    ' · 단백질 ' + d.protein + '/' + t.protein[0] + '~' + t.protein[1] + 'g';
}

/** 페이지 '몸' 칸 줄들 */
function bodyLines_(b) {
  const out = [];
  out.push('오늘 루틴: ' + b.routine.plan + (b.routine.time ? ' ' + b.routine.time : '') + (b.doneToday ? ' ✓' : ''));
  out.push(b.weight.avg7 ? '체중 7일 평균 ' + b.weight.avg7 + 'kg (' + b.weight.n7 + '회)'
    : b.weight.latest ? '체중 최근 ' + b.weight.latest.kg + 'kg (' + prettyDate_(b.weight.latest.date) + (b.weight.ageDays > 14 ? ', ' + b.weight.ageDays + '일 전 — 걷기 계산도 이 값 기준' : '') + ')'
      : '체중 기록 없음 — "체중 114.6" 이라고 말하면 됨');
  if (b.comp) {
    out.push('체성분 기준 ' + prettyDate_(b.comp.date) + (b.comp.ageDays > 90 ? ' (' + b.comp.ageDays + '일 전)' : '') + ' · 체지방 ' + b.comp.fm + ' 제지방 ' + b.comp.lm +
      (b.comp.ready ? '' : ' · 웨이트 계산은 나이(AGE)·세트 기록 필요'));
  }
  out.push('이번 주 웨이트 ' + b.week.liftDays + '/' + b.week.target + '회 · ' + b.week.minutes + '분' +
    (b.week.netKcal !== null ? ' · 추가소모 약 ' + b.week.netKcal + 'kcal (추정, 식단에서 안 뺌)' : '') +
    (b.week.noData ? ' · 계산 불가 ' + b.week.noData + '건' : ''));
  out.push('오늘 걷기 ' + b.week.walkToday + '/' + WALK_MIN_TARGET[0] + '~' + WALK_MIN_TARGET[1] + '분');

  const t = b.tdee, e = b.est;
  if (t.grade === 'OBSERVED') {
    out.push('유지칼로리 약 ' + t.tdee.toLocaleString() + 'kcal (관측, 평균섭취 ' + t.intake.toLocaleString() + ', 주 ' + (t.weeklyKg > 0 ? '+' : '') + t.weeklyKg + 'kg)');
  } else {
    const p = t.progress;
    if (e && e.grade === 'FORMULA_ESTIMATE') out.push('유지칼로리 추정 ' + e.low.toLocaleString() + '~' + e.high.toLocaleString() + 'kcal (인바디 BMR ' + e.bmr.toLocaleString() + ' × ' + PAL_LOW + '~' + PAL_HIGH + ')');
    out.push('실측까지: 체중 ' + p.weights + '/' + TDEE_END_WEIGHTS * 2 + '회 · 식단 ' + p.intakeDays + '/' + TDEE_MIN_INTAKE_DAYS + '일 · 기간 ' + p.span + '/' + TDEE_MIN_SPAN_DAYS + '일');
  }
  if (b.target && b.target.note) out.push('⚠️ ' + b.target.note);
  if (b.scenarios) {
    const sc = b.scenarios;
    out.push(sc.basis + '(' + sc.intake.toLocaleString() + 'kcal, 가정) ' + sc.mid.map(function (a, i) {
      const x = sc.lo[i].kg, y = sc.hi[i].kg;
      return a.week + '주 ' + a.kg + (x !== y ? '(' + Math.min(x, y) + '~' + Math.max(x, y) + ')' : '');
    }).join(' · '));
  } else if (b.target) {
    out.push('예측: 최근 ' + RECENT_WEIGHT_DAYS + '일 안 체중 한 번만 입력하면 나옴');
  }
  const label = { KEEP: '🟢 유지', REDUCE_LOAD: '🟡 강도 줄이기', SHIFT_TIME: '🟡 운동 일찍 끝내기', NEEDS_CHECK: '⚪ 판단 보류' };
  out.push('회복: ' + label[b.recovery.verdict] + ' (' + b.recovery.why + ')');
  return out;
}

/** 바미 제안에 붙일 것 */
function bodySuggestions_(b, now) {
  const out = [];
  const h = Number(Utilities.formatDate(now, TZ, 'H')), mi = Number(Utilities.formatDate(now, TZ, 'm'));
  if (b.recovery.verdict === 'SHIFT_TIME') out.push('😴 ' + b.recovery.why + ' — 운동 끝나는 시각을 당기거나 짧게');
  if (b.recovery.verdict === 'REDUCE_LOAD') out.push('🪫 ' + b.recovery.why + ' — 오늘 운동은 세트·강도 줄이기');
  if (b.routine.plan !== '휴식' && !b.doneToday && (h > 21 || (h === 21 && mi >= 30))) out.push('🏋️ 오늘 ' + b.routine.plan + ' (' + ROUTINE_TIME + ')');
  if (b.routine.legMiss >= 2) out.push('🦵 레그 ' + b.routine.legMiss + '주째 빠짐');
  const d = b.intakeToday;
  if (d && h >= LOW_CHECK_HOUR) {
    if (!d.has) out.push('🍚 오늘 식단 기록 없음 (진짜 안 먹었으면 단백질이라도)');
    else if (d.kcal < LOW_INTAKE_KCAL || d.protein < LOW_PROTEIN_G) {
      out.push('🍚 오늘 ' + d.kcal.toLocaleString() + 'kcal · 단백질 ' + d.protein + 'g — 너무 적음' + (b.target ? ' (목표 ' + b.target.kcal.toLocaleString() + ')' : '') + ', 자기 전에 단백질 보충');
    }
  }
  return out;
}

// ── 체중 기록 ──────────────────────────────────────────
/** "체중 114.6", "몸무게 114.6 체지방 38.2 제지방 76.4" → AI 없이 */
const FAST_BODY_RE = /^(?:(오늘|어제)\s*)?(체중|몸무게)\s*(\d{2,3}(?:\.\d+)?)\s*(?:kg|키로)?(.*)$/;

function fastBody_(text) {
  const m = String(text || '').trim().match(FAST_BODY_RE);
  if (!m || /\?|목표|되고\s*싶|빼야|뺄/.test(text)) return null;
  const it = blankItem_('체중');
  it.tense = '완료';
  it.detail = String(text).trim();
  if (m[1] === '어제') it.date_text = '어제';
  return [it];
}

function logBody_(it, ctx) {
  const src = String(it.detail || ctx.text || '');
  if (inventedNumber_(src, ctx.text)) return { kind: '체중', memo: 'AI가 숫자를 지어냄', message: '⚠️ 체중 숫자가 이상해서 안 넣음' };
  const num = function (re) { const m = src.match(re); return m ? Number(m[1]) : 0; };
  const kg = num(/(?:체중|몸무게)?\s*(\d{2,3}(?:\.\d+)?)\s*(?:kg|키로)?/);
  const fm = num(/체지방(?:량)?\s*(\d{1,3}(?:\.\d+)?)/);
  const lm = num(/제지방(?:량)?\s*(\d{2,3}(?:\.\d+)?)/);
  if (!(kg >= 30 && kg <= 300)) return { kind: '체중', memo: '체중 못 읽음', message: '⚠️ 체중 숫자를 못 읽음' };
  if ((fm && fm >= kg) || (lm && lm >= kg) || (fm && lm && Math.abs(fm + lm - kg) > kg * 0.1)) {
    return { kind: '체중', memo: '체성분이 체중과 안 맞음', message: '⚠️ 체지방량+제지방량이 체중과 안 맞아서 안 넣음' };
  }
  const d = it.date_text ? parseDatePhrase_(it.date_text, ctx.now, true) : null;
  const date = d && d.date ? d.date : ymd_(ctx.now);
  addRow_(BODY_SHEET, [date, kg, fm || '', lm || '', '', ctx.row]);
  const parts = [kg + 'kg'];
  if (fm) parts.push('체지방 ' + fm);
  if (lm) parts.push('제지방 ' + lm);
  return { kind: '체중', memo: parts.join(' / '), message: '⚖️ 체중: ' + parts.join(', ') + (date !== ymd_(ctx.now) ? ' (' + prettyDate_(date) + ')' : '') };
}

// ════════ engine.gs ════════
/*
 * 식단 기록 앱 — 계산 엔진 v0.2
 *
 * 원칙
 * - 순수 함수만 둔다. 시트, 화면, 네트워크를 전혀 모른다.
 * - 숫자는 DB(음식 행)에서만 나온다. 엔진은 곱하고 더할 뿐이다.
 * - 모르는 건 막지 않고 NEEDS_CHECK로 표시한다. 나머지 항목은 계속 계산한다.
 * - 반올림은 화면에 보여줄 때만 한다. 계산과 저장은 원래 정밀도 그대로.
 * - Apps Script와 Node 양쪽에서 돌도록 import/export 문법을 쓰지 않는다.
 *
 * v0.2: 음식마다 기준단위(g 또는 ml)를 가진다. 식약처 음식 DB는 절반 가까이가
 *       100ml 기준이다. 1ml = 1g으로 바꾸지 않는다. 단위가 안 맞으면 확인 필요.
 */

// ── 등급 ──────────────────────────────────────────────
// 숫자가 클수록 정확하다. 항목 등급 = min(데이터 등급, 양 등급)
const GRADE = Object.freeze({ PRECISE: 3, SEMI: 2, APPROX: 1 });
const GRADE_KEY = Object.freeze({ 3: 'precise', 2: 'semi', 1: 'approx' });
const GRADE_LABEL = Object.freeze({ 3: '정밀', 2: '반정밀', 1: '근사' });

// 음식 행의 데이터 등급 (제품 라벨·원재료 = precise, 표준 레시피 음식 = approx)
const DATA_GRADE = Object.freeze({ precise: GRADE.PRECISE, approx: GRADE.APPROX });

// 단위 탭의 "근거"별 양 등급
const SERVING_BASIS_GRADE = Object.freeze({
  label: GRADE.PRECISE,   // 제품 라벨에 적힌 중량 (햇반 1개 = 210g)
  measured: GRADE.SEMI,   // 내가 직접 재서 등록한 값 (밥 1공기, 김치 1접시)
  standard: GRADE.APPROX, // 식약처 표준 1인분
});

// 등록 없이 바로 쓸 수 있는 단위. 같은 계열(무게/부피)끼리만 바꾼다.
const MEASURE_UNITS = Object.freeze({
  g: { base: 'g', factor: 1 },
  kg: { base: 'g', factor: 1000 },
  ml: { base: 'ml', factor: 1 },
  l: { base: 'ml', factor: 1000 },
});
const BASIS_UNITS = Object.freeze(['g', 'ml']);

const NUTRIENTS = Object.freeze(['kcal', 'carb', 'protein', 'fat']);

// NEEDS_CHECK 사유 코드
const CHECK = Object.freeze({
  FOOD_NOT_FOUND: 'FOOD_NOT_FOUND',           // DB에 없는 음식
  FOOD_AMBIGUOUS: 'FOOD_AMBIGUOUS',           // 같은 이름의 음식이 여러 개
  UNIT_NOT_REGISTERED: 'UNIT_NOT_REGISTERED', // 공기, 접시 등 등록 안 된 단위
  UNIT_MISMATCH: 'UNIT_MISMATCH',             // ml 기준 음식을 g으로 넣은 경우 등
  INVALID_AMOUNT: 'INVALID_AMOUNT',           // 0, 음수, 숫자 아님
  VAGUE_AMOUNT: 'VAGUE_AMOUNT',               // 조금, 약간 등 (파서가 붙임)
  AMBIGUOUS_AMOUNT: 'AMBIGUOUS_AMOUNT',       // "계란 2"처럼 g인지 개수인지 애매 (파서가 붙임)
  NO_DEFAULT_UNIT: 'NO_DEFAULT_UNIT',         // 이름만 썼는데 기본 단위가 없음
});

// ── 데이터 검사 ─────────────────────────────────────────
// 음식 행 자체가 잘못된 건 사용자 입력 문제가 아니라 DB 문제다.
// 조용히 넘어가면 틀린 숫자가 기록되므로 바로 예외를 던진다.
function validateFood(food) {
  if (!food || typeof food !== 'object') throw new Error('음식 행이 비어 있음');
  if (!food.id) throw new Error('food_id 없음: ' + JSON.stringify(food));
  if (!(food.basisAmount > 0)) throw new Error(food.id + ': 기준량이 0 이하이거나 없음');
  if (BASIS_UNITS.indexOf(food.basisUnit) < 0) {
    throw new Error(food.id + ': 기준단위는 g 또는 ml이어야 함 (' + food.basisUnit + ')');
  }
  for (const n of NUTRIENTS) {
    const v = food[n];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      throw new Error(food.id + ': ' + n + ' 값이 없거나 잘못됨 (' + v + ')');
    }
  }
  if (!(food.dataGrade in DATA_GRADE)) {
    throw new Error(food.id + ': dataGrade는 precise 또는 approx여야 함 (' + food.dataGrade + ')');
  }
}

// 단위 행의 amount는 "그 음식의 기준단위로" 몇인지다. (밥 1공기 = 210 → 210g, 된장찌개 1인분 = 300 → 300ml)
function validateServing(serving) {
  if (!(serving.amount > 0)) throw new Error(serving.foodId + '/' + serving.unit + ': 단위 중량이 0 이하');
  if (!(serving.basis in SERVING_BASIS_GRADE)) {
    throw new Error(serving.foodId + '/' + serving.unit + ': 근거는 label/measured/standard 중 하나 (' + serving.basis + ')');
  }
}

function findServing(food, servings, unit) {
  return (servings || []).find(s => s.foodId === food.id && s.unit === unit) || null;
}

function findDefaultServing(food, servings) {
  return (servings || []).find(s => s.foodId === food.id && s.isDefault) || null;
}

// ── 1. 양 → 기준단위 양 ─────────────────────────────────
// unit이 null이면 "숫자만 쓴 것" → 그 음식의 기준단위(g 또는 ml)로 본다.
// 반환: { ok:true, consumed, amountGrade, servingBasis } 또는 { ok:false, code, message }
function resolveAmount(food, servings, amount, unit) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: CHECK.INVALID_AMOUNT, message: '양이 0 이하이거나 숫자가 아님: ' + amount };
  }
  if (unit === null || unit === undefined || unit === '') unit = food.basisUnit;

  // 단위 탭에 등록된 단위가 먼저다. (g 기준 음식에 "ml"을 등록해둔 경우도 여기서 처리)
  const serving = findServing(food, servings, unit);
  if (serving) {
    validateServing(serving);
    return {
      ok: true,
      consumed: amount * serving.amount,
      amountGrade: SERVING_BASIS_GRADE[serving.basis],
      servingBasis: serving.basis,
    };
  }

  const m = MEASURE_UNITS[unit];
  if (m) {
    if (m.base !== food.basisUnit) {
      return {
        ok: false, code: CHECK.UNIT_MISMATCH,
        message: food.name + '은(는) ' + food.basisUnit + ' 기준이라 ' + unit + '로는 계산할 수 없음',
      };
    }
    return { ok: true, consumed: amount * m.factor, amountGrade: GRADE.PRECISE, servingBasis: null };
  }

  return { ok: false, code: CHECK.UNIT_NOT_REGISTERED, message: food.name + '에 "' + unit + '" 단위가 등록돼 있지 않음' };
}

// ── 2. 영양 계산 ────────────────────────────────────────
// 결과 = DB 값 × 먹은 양 ÷ 기준량. 반올림하지 않는다.
function calculateNutrients(food, consumed) {
  validateFood(food);
  if (!(consumed > 0)) throw new Error('먹은 양은 0보다 커야 함: ' + consumed);
  const out = {};
  for (const n of NUTRIENTS) out[n] = food[n] * consumed / food.basisAmount;
  return out;
}

// ── 3. 항목 하나 계산 ───────────────────────────────────
// input: { rawText, food, servings, amount, unit, reason, check }
//   food가 없으면(매칭 실패) FOOD_NOT_FOUND
//   check가 있으면(파서가 이미 애매하다고 판단) 그대로 NEEDS_CHECK
function calculateItem(input) {
  const base = { rawText: input.rawText, amount: input.amount, unit: input.unit };

  if (!input.food) {
    const c = input.check || { code: CHECK.FOOD_NOT_FOUND, message: '내 음식에 없음' };
    return Object.assign(base, { status: 'NEEDS_CHECK', code: c.code, message: c.message });
  }
  validateFood(input.food);
  base.foodId = input.food.id;
  base.foodName = input.food.name;

  if (input.check) {
    return Object.assign(base, { status: 'NEEDS_CHECK', code: input.check.code, message: input.check.message });
  }

  const resolved = resolveAmount(input.food, input.servings, input.amount, input.unit);
  if (!resolved.ok) {
    return Object.assign(base, { status: 'NEEDS_CHECK', code: resolved.code, message: resolved.message });
  }

  const grade = Math.min(DATA_GRADE[input.food.dataGrade], resolved.amountGrade);
  return Object.assign(base, {
    status: 'OK',
    consumed: resolved.consumed,
    basisUnit: input.food.basisUnit,
    servingBasis: resolved.servingBasis,
    grade: grade,
    gradeLabel: GRADE_LABEL[grade],
    reason: input.reason || null,
    nutrients: calculateNutrients(input.food, resolved.consumed),
  });
}

// ── 4. 끼니 합계 ────────────────────────────────────────
// 반올림 전 값끼리 더한다. 확인 필요 항목은 합계에서 빼고 따로 모은다.
function emptyNutrients() {
  const o = {};
  for (const n of NUTRIENTS) o[n] = 0;
  return o;
}

function calculateMealTotal(items) {
  const total = emptyNutrients();
  const byGrade = { precise: emptyNutrients(), semi: emptyNutrients(), approx: emptyNutrients() };
  const unresolved = [];

  for (const it of items) {
    if (it.status !== 'OK') { unresolved.push(it); continue; }
    const bucket = byGrade[GRADE_KEY[it.grade]];
    for (const n of NUTRIENTS) {
      total[n] += it.nutrients[n];
      bucket[n] += it.nutrients[n];
    }
  }
  return { total, byGrade, unresolved, complete: unresolved.length === 0 };
}

// ── 5. 화면 표시용 반올림 ───────────────────────────────
// kcal 정수, 탄단지 0.1g. EPSILON은 32.25 같은 경계값이 부동소수점 때문에
// 32.2로 내려가는 걸 막는 용도.
function round1(x) { return Math.round((x + Number.EPSILON) * 10) / 10; }

function roundForDisplay(nutrients) {
  return {
    kcal: Math.round(nutrients.kcal + Number.EPSILON),
    carb: round1(nutrients.carb),
    protein: round1(nutrients.protein),
    fat: round1(nutrients.fat),
  };
}

// ── 6. 스냅샷 (기록 시트 한 행) ─────────────────────────
// 그 시점의 음식 값을 통째로 복사한다. 나중에 음식 DB를 고쳐도 이 행은 안 바뀐다.
function createSnapshot(params) {
  const item = params.item;
  const food = params.food;
  if (!item || item.status !== 'OK') {
    throw new Error('확인 필요 항목은 기록할 수 없음: ' + (item && item.rawText));
  }
  if (!food || food.id !== item.foodId) throw new Error('스냅샷의 음식 행이 항목과 다름');

  return Object.freeze({
    recordId: params.recordId,
    date: params.date,
    meal: params.meal,
    rawText: item.rawText,
    foodId: food.id,
    foodName: food.name,
    source: food.source || null,
    sourceId: food.sourceId || null,
    amount: item.amount,
    unit: item.unit || food.basisUnit,
    consumed: item.consumed,
    basisAmount: food.basisAmount,
    basisUnit: food.basisUnit,
    base: Object.freeze({ kcal: food.kcal, carb: food.carb, protein: food.protein, fat: food.fat }),
    calc: Object.freeze(Object.assign({}, item.nutrients)),
    grade: item.gradeLabel,
    reason: item.reason,
    createdAt: params.createdAt,
  });
}

// ── 내보내기 (Node 테스트용. Apps Script에서는 그냥 전역 함수로 쓰임) ──
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    GRADE, GRADE_LABEL, CHECK, NUTRIENTS, MEASURE_UNITS,
    validateFood, findServing, findDefaultServing, resolveAmount, calculateNutrients,
    calculateItem, calculateMealTotal, roundForDisplay, createSnapshot,
  };
}

// ════════ parser.gs ════════
/*
 * 식단 기록 앱 — 규칙 파서 v0.1
 *
 * 한 줄 입력을 끼니 + [음식 이름, 양, 단위] 목록으로 바꾼다. 숫자(영양값)는 전혀 다루지 않는다.
 *
 *   "점심 밥 한공기 닭가슴살 150 계란 2개 김치 조금"
 *   → meal: 점심
 *     밥 1 공기 / 닭가슴살 150 (단위 없음) / 계란 2 개 / 김치 (양 애매)
 *
 * 규칙
 * - 양은 이름 뒤에 온다.
 * - 숫자만 쓰면 unit = null (엔진이 그 음식의 기준단위 g/ml로 처리)
 * - 이름만 쓰면 kind = 'nameOnly' (그 음식의 기본 단위 1개)
 * - "하나/둘/셋"처럼 단위 없는 개수는 kind = 'count' (기본 단위 N개)
 * - "조금/약간/많이"는 kind = 'vague' (계산하지 않고 확인 필요)
 * - 이름이 여러 단어로 이어지면, 아는 음식 이름(내 음식 + 별칭)으로 최대한 길게 끊는다.
 *   모르는 단어들은 하나로 묶어서 "모르는 음식"으로 넘긴다.
 */

const PARSER_MEALS = Object.freeze({
  '아침': '아침', '점심': '점심', '저녁': '저녁', '간식': '간식',
  '야식': '간식', '아점': '점심', '브런치': '점심', '저녁밥': '저녁', '점심밥': '점심', '아침밥': '아침',
});

// 단위 앞에 붙는 한글 수 (한공기, 두개)
const PARSER_NUM_PREFIX = Object.freeze({
  '한': 1, '두': 2, '세': 3, '석': 3, '네': 4, '넉': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10, '반': 0.5,
});
// 혼자 쓰는 한글 수 (계란 둘)
const PARSER_NUM_ALONE = Object.freeze({
  '하나': 1, '둘': 2, '셋': 3, '넷': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10, '반': 0.5,
});

const PARSER_VAGUE = Object.freeze(['조금', '약간', '살짝', '많이', '적당히', '적당량', '좀', '쪼금', '한입', '한두입']);

// 표기 정리: 같은 단위를 여러 방식으로 쓰는 경우
const PARSER_UNIT_ALIAS = Object.freeze({
  'g': 'g', 'G': 'g', '그램': 'g', 'gram': 'g',
  'kg': 'kg', 'KG': 'kg', 'Kg': 'kg', '킬로': 'kg', '키로': 'kg',
  'ml': 'ml', 'mL': 'ml', 'ML': 'ml', 'cc': 'ml', '미리': 'ml', '밀리': 'ml',
  'l': 'l', 'L': 'l', '리터': 'l',
  '숟갈': '숟가락', '스푼': '숟가락', '숟가락': '숟가락',
  '봉지': '봉', '봉': '봉',
});

// 기본으로 알아보는 단위. 단위 탭에 등록된 단위는 실행할 때 더해진다.
const PARSER_BASE_UNITS = Object.freeze([
  'g', 'kg', 'ml', 'l',
  '개', '공기', '그릇', '접시', '인분', '봉', '팩', '컵', '스쿱', '조각', '장', '쪽', '큰술', '작은술', '숟가락',
  '캔', '병', '알', '줄', '토막', '덩이', '마리', '판', '잔', '포', '줌', '송이', '포기', '꼬치',
]);

// 이어 쓰는 말 정리 ("계란이랑" → "계란")
const PARSER_PARTICLES = Object.freeze(['이랑', '하고', '랑']);

function normalizeName(s) {
  return String(s || '').replace(/\s+/g, '').toLowerCase();
}

function canonicalUnit(u) {
  if (u in PARSER_UNIT_ALIAS) return PARSER_UNIT_ALIAS[u];
  return u;
}

// 양 하나를 읽는다. 못 읽으면 null.
// 반환: { amount, unit, kind }  kind: 'measured' | 'bare' | 'count' | 'vague'
function parseQuantity(token, unitSet) {
  if (PARSER_VAGUE.indexOf(token) >= 0) return { amount: null, unit: null, kind: 'vague' };
  if (token in PARSER_NUM_ALONE) return { amount: PARSER_NUM_ALONE[token], unit: null, kind: 'count' };

  // 숫자 (+단위) (+반)   예: 150 / 150g / 2개 / 1.5공기 / 1공기반
  let m = token.match(/^(\d+(?:\.\d+)?(?:\/\d+)?)(.*?)(반)?$/);
  if (m) {
    const parts = m[1].split('/');
    if (parts.length === 2 && !(parseFloat(parts[1]) > 0)) return null;
    const n = (parts.length === 2 ? parseFloat(parts[0]) / parseFloat(parts[1]) : parseFloat(m[1])) + (m[3] ? 0.5 : 0);
    const rawUnit = m[2];
    if (rawUnit === '') {
      if (m[3]) return null; // "1반" 같은 건 안 읽는다
      return { amount: n, unit: null, kind: 'bare' };
    }
    const unit = canonicalUnit(rawUnit);
    if (unitSet.has(unit)) return { amount: n, unit: unit, kind: 'measured' };
    // 숫자 뒤에 처음 보는 짧은 단위(1사발 등)도 양으로 읽는다. 등록 여부는 엔진이 확인 필요로 알려준다.
    if (/^[가-힣a-zA-Z]{1,3}$/.test(rawUnit)) return { amount: n, unit: unit, kind: 'measured' };
    return null;
  }

  // 한글 수 + 단위 (+반)   예: 한공기 / 두개 / 반공기 / 한공기반
  for (const word of Object.keys(PARSER_NUM_PREFIX).sort((a, b) => b.length - a.length)) {
    if (token.indexOf(word) !== 0) continue;
    let rest = token.slice(word.length);
    let half = 0;
    if (word !== '반' && rest.length > 1 && rest.slice(-1) === '반') {
      const withoutHalf = canonicalUnit(rest.slice(0, -1));
      if (unitSet.has(withoutHalf)) { rest = rest.slice(0, -1); half = 0.5; }
    }
    const unit = canonicalUnit(rest);
    if (rest !== '' && unitSet.has(unit)) {
      return { amount: PARSER_NUM_PREFIX[word] + half, unit: unit, kind: 'measured' };
    }
  }
  return null;
}

function stripParticle(token) {
  for (const p of PARSER_PARTICLES) {
    if (token.length > p.length && token.slice(-p.length) === p) return token.slice(0, -p.length);
  }
  return token;
}

// 이름 단어들을 아는 음식 이름으로 최대한 길게 끊는다.
function segmentNames(words, isKnown) {
  const segs = [];
  let unknown = [];
  let i = 0;
  while (i < words.length) {
    let found = -1;
    for (let j = words.length; j > i; j--) {
      if (isKnown(words.slice(i, j).join(' '))) { found = j; break; }
    }
    if (found > 0) {
      if (unknown.length) { segs.push({ name: unknown.join(' '), known: false }); unknown = []; }
      segs.push({ name: words.slice(i, found).join(' '), known: true });
      i = found;
    } else {
      unknown.push(words[i]);
      i++;
    }
  }
  if (unknown.length) segs.push({ name: unknown.join(' '), known: false });
  return segs;
}

/*
 * parseMealInput(text, options)
 *   options.isKnown(name) → 내 음식/별칭에 있는 이름인지 (없으면 전부 모르는 이름 취급)
 *   options.extraUnits    → 단위 탭에 등록된 단위 목록
 * 반환: { meal, items: [{ raw, name, amount, unit, kind }], orphans: [양만 있고 이름이 없는 조각] }
 */
function parseMealInput(text, options) {
  options = options || {};
  const isKnown = options.isKnown || (() => false);
  const unitSet = new Set(PARSER_BASE_UNITS.concat(options.extraUnits || []).map(canonicalUnit));

  // 1. 쪼개기: 공백, 쉼표, +  (/는 1/2 같은 분수에 쓰여서 구분자로 안 씀)
  let tokens = String(text || '').split(/[\s,+·]+/).filter(Boolean).map(stripParticle).filter(Boolean);

  // 2. 붙여 쓴 것 떼기: "닭가슴살150g" → "닭가슴살", "150g" / "밥한공기" → "밥", "한공기" (밥이 아는 이름일 때만)
  const split = [];
  for (const t of tokens) {
    if (isKnown(t) || parseQuantity(t, unitSet)) { split.push(t); continue; }
    const m = t.match(/^(\D+?)(\d.*)$/);
    if (m && parseQuantity(m[2], unitSet)) { split.push(m[1], m[2]); continue; }
    let done = false;
    for (let k = 1; k < t.length; k++) {
      const head = t.slice(0, k), tail = t.slice(k);
      if (isKnown(head) && parseQuantity(tail, unitSet)) { split.push(head, tail); done = true; break; }
    }
    if (!done) split.push(t);
  }

  // 3. 숫자와 단위를 띄어 쓴 것 붙이기: "2 개" → "2개", "한 공기" → "한공기"
  const merged = [];
  for (let i = 0; i < split.length; i++) {
    const t = split[i], next = split[i + 1];
    // 띄어 쓴 단위는 아는 단위일 때만 붙인다. ("150 계란"을 "150계란"으로 붙이면 안 된다)
    if (next !== undefined && unitSet.has(canonicalUnit(next)) &&
        /^(\d+(?:\.\d+)?(?:\/\d+)?|한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열|반)$/.test(t)) {
      const joined = t + next;
      const q = parseQuantity(joined, unitSet);
      if (q && q.kind === 'measured') { merged.push(joined); i++; continue; }
    }
    merged.push(t);
  }

  // 4. 앞에서부터 읽기
  let meal = null;
  const items = [];
  const orphans = [];
  let nameBuf = [];

  const flush = (qty) => {
    if (!nameBuf.length) return;
    const segs = segmentNames(nameBuf, isKnown);
    segs.forEach((s, idx) => {
      const last = idx === segs.length - 1;
      const q = last && qty ? qty : { amount: 1, unit: null, kind: 'nameOnly' };
      items.push({
        raw: last && qty ? s.name + ' ' + qty.raw : s.name,
        name: s.name,
        amount: q.amount,
        unit: q.unit,
        kind: q.kind,
      });
    });
    nameBuf = [];
  };

  for (const t of merged) {
    if (!meal && !items.length && !nameBuf.length && t in PARSER_MEALS) { meal = PARSER_MEALS[t]; continue; }
    const q = parseQuantity(t, unitSet);
    if (q) {
      if (!nameBuf.length) { orphans.push(t); continue; }
      q.raw = t;
      flush(q);
      continue;
    }
    nameBuf.push(t);
  }
  flush(null);

  return { meal, items, orphans };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseMealInput, parseQuantity, segmentNames, normalizeName, canonicalUnit, PARSER_BASE_UNITS };
}

// ════════ pipeline.gs ════════
/*
 * 식단 기록 앱 — 입력 한 줄 처리 v0.1
 *
 * 입력 → 파서(구조화) → 매칭(내 음식/별칭) → 양 정리 → 엔진(계산) → 끼니 합계
 *
 * db = { foods: [...], servings: [...], aliases: [{ alias, foodId }] }
 *   (Apps Script에서는 시트를 읽어 이 모양으로 만든다)
 */

// 엔진·파서 함수 가져오기. Node 테스트에서는 require, Apps Script에서는 같은 프로젝트의 전역.
// 파일 로드 순서에 기대지 않도록 쓸 때마다 가져온다.
let _plDeps = null;
function plDeps() {
  if (_plDeps) return _plDeps;
  if (typeof require !== 'undefined' && typeof module !== 'undefined') {
    _plDeps = Object.assign({}, require('./engine.gs'), require('./parser.gs'));
  } else {
    _plDeps = { calculateItem, calculateMealTotal, findDefaultServing, CHECK, parseMealInput, normalizeName };
  }
  return _plDeps;
}

// 숫자만 썼는데 이 값 이하이고, 그 음식에 개수 단위(개, 공기 등)가 기본으로 있으면
// g인지 개수인지 애매하다고 본다. ("계란 2" → 2g? 2개?)
const BARE_AMBIGUOUS_MAX = 10;

// 끼니를 안 썼을 때 시간으로 정한다. 확인 카드에서 바꿀 수 있다.
function mealByTime(date) {
  const h = date.getHours();
  if (h >= 4 && h < 11) return '아침';
  if (h >= 11 && h < 16) return '점심';
  if (h >= 16 && h < 22) return '저녁';
  return '간식';
}

// 이름 찾기용 색인. 같은 별칭이 두 음식을 가리키면 DB 오류라서 예외를 던진다.
function buildIndex(db) {
  const { normalizeName } = plDeps();
  const foodsById = new Map();
  for (const f of db.foods) {
    if (foodsById.has(f.id)) throw new Error('food_id 중복: ' + f.id);
    foodsById.set(f.id, f);
  }
  const byAlias = new Map();
  for (const a of db.aliases || []) {
    const key = normalizeName(a.alias);
    if (!foodsById.has(a.foodId)) throw new Error('별칭 "' + a.alias + '"이(가) 없는 food_id를 가리킴: ' + a.foodId);
    if (byAlias.has(key) && byAlias.get(key) !== a.foodId) throw new Error('별칭 "' + a.alias + '"이(가) 두 음식에 걸려 있음');
    byAlias.set(key, a.foodId);
  }
  const byName = new Map(); // 이름이 같은 음식이 여러 개일 수 있다
  for (const f of db.foods) {
    const key = normalizeName(f.name);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(f.id);
  }
  const units = new Set((db.servings || []).map(s => s.unit));
  return { foodsById, byAlias, byName, units: Array.from(units) };
}

// 반환: { status: 'one', food, reason } | { status: 'many', foods } | { status: 'none' }
function matchFood(name, idx) {
  const { normalizeName } = plDeps();
  const key = normalizeName(name);
  if (idx.byAlias.has(key)) {
    return { status: 'one', food: idx.foodsById.get(idx.byAlias.get(key)), reason: 'ALIAS' };
  }
  const ids = idx.byName.get(key);
  if (ids && ids.length === 1) return { status: 'one', food: idx.foodsById.get(ids[0]), reason: 'NAME' };
  if (ids && ids.length > 1) return { status: 'many', foods: ids.map(id => idx.foodsById.get(id)) };
  return { status: 'none' };
}

// 파서가 준 양을 엔진에 넘길 { amount, unit, check }로 바꾼다.
function resolveParsedAmount(p, food, servings) {
  const { findDefaultServing, CHECK } = plDeps();
  const def = findDefaultServing(food, servings);
  if (p.kind === 'vague') {
    return { check: { code: CHECK.VAGUE_AMOUNT, message: '양이 애매함 (' + p.raw + '). 양을 골라줘' } };
  }
  if (p.kind === 'nameOnly' || p.kind === 'count') {
    if (!def) return { check: { code: CHECK.NO_DEFAULT_UNIT, message: food.name + '에 기본 단위가 없어서 양을 정할 수 없음' } };
    return { amount: p.amount, unit: def.unit };
  }
  if (p.kind === 'bare' && def && def.unit !== 'g' && def.unit !== 'ml' && p.amount <= BARE_AMBIGUOUS_MAX) {
    return { check: {
      code: CHECK.AMBIGUOUS_AMOUNT,
      message: food.name + ' ' + p.amount + ': ' + p.amount + food.basisUnit + '야, ' + p.amount + def.unit + '야?',
      options: [{ amount: p.amount, unit: null }, { amount: p.amount, unit: def.unit }],
    } };
  }
  return { amount: p.amount, unit: p.unit };
}

/*
 * processInput(text, db, opts)
 *   opts.now: Date (끼니를 안 썼을 때 시간으로 정하는 기준)
 * 반환: { meal, mealFrom: '입력'|'시간', items, total, orphans }
 */
function processInput(text, db, opts) {
  const { normalizeName, parseMealInput, calculateItem, calculateMealTotal, CHECK } = plDeps();
  opts = opts || {};
  const idx = buildIndex(db);
  const isKnown = (name) => {
    const k = normalizeName(name);
    return idx.byAlias.has(k) || idx.byName.has(k);
  };
  const parsed = parseMealInput(text, { isKnown, extraUnits: idx.units });

  const items = parsed.items.map(p => {
    const m = matchFood(p.name, idx);
    const base = { rawText: p.raw, servings: db.servings, amount: p.amount, unit: p.unit };

    if (m.status === 'none') return calculateItem(Object.assign(base, { food: null }));
    if (m.status === 'many') {
      return calculateItem(Object.assign(base, { food: null, check: {
        code: CHECK.FOOD_AMBIGUOUS, message: '"' + p.name + '" 이름의 음식이 ' + m.foods.length + '개. 골라줘',
      } }));
    }

    const r = resolveParsedAmount(p, m.food, db.servings);
    const it = calculateItem(Object.assign(base, {
      food: m.food, amount: r.amount !== undefined ? r.amount : p.amount, unit: r.check ? p.unit : r.unit,
      reason: m.reason, check: r.check,
    }));
    if (r.check && r.check.options) it.options = r.check.options;
    return it;
  });

  return {
    meal: parsed.meal || mealByTime(opts.now || new Date()),
    mealFrom: parsed.meal ? '입력' : '시간',
    items,
    total: calculateMealTotal(items),
    orphans: parsed.orphans,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { processInput, matchFood, buildIndex, mealByTime, BARE_AMBIGUOUS_MAX };
}

// ════════ 확인용 ════════
/** 한 번 실행: 지도 권한 허용 + "교대" 좌표가 맞게 나오는지 확인 */
function testGeocode() {
  Logger.log(JSON.stringify(geocodeArea_('교대')));
}