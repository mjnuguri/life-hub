# Life Hub

다섯 개인 앱(Money📖 · Home Bar🍸 · Career & Study · Home & Living · Play & Hobby)을 하나로 묶는 개인 OS 허브 PWA예요.
아이폰·맥북에서 가장 먼저 여는 시작 화면으로 쓰고, 같은 Supabase 프로젝트·계정을 써요.

- 주소: https://mjnuguri.github.io/life-hub/
- 처음 한 번: Supabase SQL Editor에서 `supabase/hub.sql` 실행 (`hub_daily_logs`, `hub_events`, `hub_notes`, 모두 RLS `auth.uid() = user_id`)
- 설치: 아이폰 Safari → 공유 → 홈 화면에 추가 / Mac Safari → 파일 → Dock에 추가
- 디자인: 심해·우주 다크 그라데이션 + 오로라 글로우(시안 #00F0FF · 일렉트릭 블루 · 바이올렛), 반투명 유리 카드(`backdrop-filter: blur(20px)`), 숫자는 JetBrains Mono

## 탭
- **통합 대시보드**: 앱 런처 독, 통합 검색(/), 데일리 루틴 원탭 체크(연속 달성 🔥·주간 달성률), 수면·컨디션 퀵 로그(컨디션·수면·온습도·음주·카페인), AI 컨디션 인사이트, 연동 위젯 4개
- **올인원 캘린더**: 월간/주간, 직접 일정(`hub_events`) + Money 근무 스케줄·고정비 출금일 + Career 면접·마감을 색상 태그로 통합, 필터 토글, 카톡·예약 문자 캡처 → AI 일정 등록
- **인박스**: 빠른 메모(링크 자동 연결, 고정) + 할 일 체크리스트 (`hub_notes`)

## 🎙 에코(ECHO) 음성 비서
- **호출어 '에코'**: 화면 오른쪽 아래 알약을 눌러 켜면, Life Hub가 열려 있는 동안 계속 듣다가 "에코"("에코야 오늘 일정 알려줘")에 반응해요. 답한 뒤 7초 조용하면 저절로 닫히고 다시 대기. 탭이 안 보이면 멈춤. 듣는 동안 음성은 브라우저의 음성 인식 서버(Chrome=Google, Safari=Apple)로 전송돼요
- 호출: 앱 어디서든 `⌘K`(Ctrl+K) 또는 `⌥Space` → 홀로그램 HUD + 바로 음성 인식. 통합 검색은 `/`
- 외부 호출: `https://mjnuguri.github.io/life-hub/?echo=1` (예전 `?jarvis=1`도 동작) → 대시보드 대신 미니 HUD가 뜨고 음성 인식 자동 시작 (macOS 단축어 'URL 열기'에 연결)
- 음성 인식: 브라우저 내장 Web Speech API (`ko-KR`)
- 음성 답변: **Azure Speech 뉴럴 목소리**(기본 `ko-KR-InJoonNeural`, `ai` 함수 `tts` 모드) → 키가 없거나 실패하면 브라우저 목소리로 대체. HUD 🗣 메뉴에서 선택, 🔇로 끄기, 텍스트 입력도 가능
  - 설정: Supabase Edge Function 비밀값 `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` (선택 `AZURE_TTS_VOICE`). 무료 F0 등급은 매달 50만 자, 넘으면 멈출 뿐 과금 없음. TTS는 AI 하루 사용량에 세지 않음
- 의도 파싱: `ai` 함수 `jarvis` 모드(GLM-5.3-Flash)가 `{intent, params, reply}` JSON을 돌려주고, 실제 조회·기록은 앱에서 실행 (`jarvis.js`)
  - `money_today` 생활비 조회 / `money_add` → `transactions` INSERT / `routine_done`·`condition_log` → `hub_daily_logs` / `schedule_query` / `event_add` → `hub_events` / `fridge_recipe` / `bar_recommend` / `open_app`
  - 기록한 작업은 HUD의 '실행 취소'로 되돌릴 수 있어요
  - `weather`: Open-Meteo(무료·키 없음)로 현재/오늘/내일 날씨·비 시각·미세먼지. 위치는 말한 지역 → 저장된 내 위치(약 1km 단위) → 브라우저 위치 → 서울
  - `chat`: 메뉴 추천·상식·간단한 상담 등 일상 질문에 바로 답하고, 현재 날씨를 참고해 추천
  - `news`·`sports`·`web_search`: `ai` 함수 `live` 모드가 최신 기사·검색 결과를 가져와 GLM-5.3-Flash로 2~3문장 요약, HUD에 출처 링크. 일반 검색(`web_search`)은 **Tavily**(비밀값 `TAVILY_API_KEY`, 무료 월 1,000회)가 있으면 웹 전체에서 찾고, 뉴스·경기는 Google 뉴스로 아껴 씀. 네이버 검색 API(비밀값 `NAVER_CLIENT_ID`·`NAVER_CLIENT_SECRET`, 무료 하루 2만 5천 회)가 있으면 우선, 없으면 Google 뉴스 RSS
  - `sports`: 축구 주요 리그·챔스·NBA·MLB·NFL·NHL 일정과 결과는 ESPN 공개 데이터(무료·키 없음)로 정확히, 그 밖(KBO 등)은 뉴스 검색으로
  - `note_add`·`todo_query`: "우유 사기 할 일에 추가해 줘", "할 일 뭐 남았어?" → `hub_notes`
  - `bedtime`: "잘 준비할게" → 남은 루틴·내일 첫 일정/근무·내일 아침 날씨와 옷차림·최적 온습도 안내 + 오늘 밤 방 환경(온도·습도·음주·카페인) 기록 창 → **내일 날짜** 기록에 저장(내일 아침 컨디션과 짝)
  - `briefing`: "좋은 아침" → 날씨·오늘 일정·오늘 쓸 수 있는 돈·임박 식재료·남은 루틴·할 일. 그날 처음 에코를 부르면 자동(HUD의 '아침 브리핑' 체크로 끄기)
  - 대화 기억: 직전 6턴(15분)을 함께 보내 "그럼 내일은?", "그 전 경기는?" 같은 이어지는 질문을 이해
  - `fx`: 환율(open.er-api.com, 무료·키 없음) / `stock`: 주가(Yahoo Finance 시세, 무료·비공식 — 실패하면 뉴스로 대체). 코드는 `supabase/functions/ai/live.ts`

## 다른 앱 연동 (에코의 지출 기록 외에는 읽기 전용)
| 위젯 | 테이블·컬럼 |
|---|---|
| Money | `settings.data` (`cats[].group/budget`, `income`, `preset`, `fixed[] {id,name,cat,day,amount}`, `work.jobs/shifts`), `transactions` (`d,type,cat,amt,fixed_id,deleted`) — Money📖의 `livingBudget()`·`daysLeft()`·`upcomingFixed()`와 같은 계산 |
| Career | `study_quizzes.answers[].at`, `study_wrong_notes.last_reviewed_at/mastered`, `study_jobs.status/deadline`, 하루 목표는 Career 앱의 `cs:goal`(같은 도메인 localStorage, 기본 20) |
| Living | `living_ingredients.expires_on` (3일 이내), `living_supplies.purchased_on + cycle_days` (7일 이내) |
| Bar & Hobby | `homebar.data.items` + Home Bar 레시피 엔진(`../homebar/bar.js`), `hobby_wr_matches.result` 최근 20판 |

Career에는 면접 날짜 컬럼이 따로 없어서, 상태가 `1차면접`·`최종면접`인 지원 건의 `deadline`과 허브에서 '면접' 분류로 등록한 일정을 면접 일정으로 보여줘요.

## AI 서버 함수
`supabase/functions/ai/index.ts` (여섯 앱 공용, **이 폴더가 최신 원본**)
- 배포: `npx supabase@2 functions deploy ai --project-ref qydxvhydponohecpkfks --use-api`
- 이 앱의 모드: `live`(뉴스·검색·환율·주가), `tts`(Azure 음성), `hub_event_scan` (캡처 → 일정, GLM-5.3-Flash 비전), `hub_insight` (수면·환경 기록 → 최적 온습도·루틴 조합 브리핑), `jarvis` (음성 명령 → 의도·파라미터)

### 에코 ↔ 단축어
- 에코 하단 **⚡ 단축어**(또는 "단축어 설정"이라고 입력)에서 단축어 이름과 쓰임새를 등록해요. 기기마다 따로 저장돼요.
- 단축어 앱에 **같은 이름**으로 단축어를 만들어 두면 "에코야, 집 스피커 음악 틀어 줘"처럼 말해 실행해요 (`shortcuts://run-shortcut`).
- 기본 예시: `집 음악 켜기`, `집 음악 끄기` (홈 앱의 HomePod 재생/정지). 홈 허브(Apple TV)가 있으면 밖에서도 동작해요.

### 스탠바이 화면 (`?mode=standby`)
- 옆 화면(맥북 등)에 띄워 두는 큰 글씨 화면: 시계, 날씨(6시간 예보·미세먼지), 다음 일정 카운트다운, 오늘 일정, 남은 루틴(눌러서 완료)·할 일, 에코 오브(누르거나 '에코야').
- 22시~6시는 붉은 저조도 밤 화면(시계·다음 일정만). 낮에는 화면 꺼짐 방지(Wake Lock), 밤엔 해제. 1분마다 몇 픽셀씩 움직여 번인 방지.
- 전용 앱: https://mjnuguri.github.io/life-hub/standby.html 을 Safari에서 열고 파일 → Dock에 추가 (전용 매니페스트라 대시보드가 아니라 스탠바이로 열려요).
