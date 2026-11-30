# Life Hub

다섯 개인 앱(Money📖 · Home Bar🍸 · Career & Study · Home & Living · Play & Hobby)을 하나로 묶는 개인 OS 허브 PWA예요.
아이폰·맥북에서 가장 먼저 여는 시작 화면으로 쓰고, 같은 Supabase 프로젝트·계정을 써요.

- 주소: https://mjnuguri.github.io/life-hub/
- 처음 한 번: Supabase SQL Editor에서 `supabase/hub.sql` 실행 (`hub_daily_logs`, `hub_events`, `hub_notes`, 모두 RLS `auth.uid() = user_id`)
- 설치: 아이폰 Safari → 공유 → 홈 화면에 추가 / Mac Safari → 파일 → Dock에 추가
- 디자인: 심해·우주 다크 그라데이션 + 오로라 글로우(시안 #00F0FF · 일렉트릭 블루 · 바이올렛), 반투명 유리 카드(`backdrop-filter: blur(20px)`), 숫자는 JetBrains Mono

## 탭
- **통합 대시보드**: 앱 런처 독, 통합 검색(⌘K), 데일리 루틴 원탭 체크(연속 달성 🔥·주간 달성률), 수면·컨디션 퀵 로그(컨디션·수면·온습도·음주·카페인), AI 컨디션 인사이트, 연동 위젯 4개
- **올인원 캘린더**: 월간/주간, 직접 일정(`hub_events`) + Money 근무 스케줄·고정비 출금일 + Career 면접·마감을 색상 태그로 통합, 필터 토글, 카톡·예약 문자 캡처 → AI 일정 등록
- **인박스**: 빠른 메모(링크 자동 연결, 고정) + 할 일 체크리스트 (`hub_notes`)

## 다른 앱 연동 (읽기 전용)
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
- 이 앱의 모드: `hub_event_scan` (캡처 → 일정, GLM-5.3-Flash 비전), `hub_insight` (수면·환경 기록 → 최적 온습도·루틴 조합 브리핑)
