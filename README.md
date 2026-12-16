# parah-app

파라수학 학습 성향 사전 진단(`/`), 설명회 신청(`/seminar`), 강연 소개(`/lecture`)와 관리자 화면(`/admin`),
그리고 파라 플랫폼(`/login`, 학생 `/s`, 원장 `/d`, 강사 `/t`).
Next.js + Supabase, Vercel 배포 (`parah-app.vercel.app`).

## 배포

이 저장소가 Vercel 프로젝트 `nanah-s-projects/parah-app`에 연결되어 있다.

- `main`에 푸시 → 운영(Production) 자동 배포
- 그 밖의 브랜치에 푸시 → 미리보기(Preview) 주소가 따로 생김. 확인 후 `main`에 합친다.
- 로컬에서 `vercel deploy`로 직접 올리지 않는다. 저장소와 운영 코드가 어긋난다.
- 되돌리기: Vercel → Deployments → 이전 배포 → Promote to Production

## 데이터베이스 (Supabase)

- 기본 스키마: `supabase/schema.sql`
- 변경분: `supabase/migrations/` — 코드 배포 **전에** Supabase SQL Editor에서 실행한다.
  (예: `2026-11_v2.sql`은 v2 진단의 칸을 추가한다.)

## 파라 플랫폼

- 화면 설계: 캔버스 「파라 플랫폼 화면」. 디자인 토큰은 `app/(platform)/platform.css` (눈 쌓인 별장 팔레트).
- `app/(site)` 와 `app/(platform)` 은 루트 레이아웃이 따로다. 기존 진단·설명회 화면의 디자인은 건드리지 않는다.
- 계정: 학원 발급 아이디(`parah-2601`, 강사 `parah-t01`), 첫 비밀번호 생년월일 6자리, 다섯 번 틀리면 잠김.
  원장은 `parah-director` 또는 기존 `/admin` 이메일로 들어온다. 규칙은 `lib/platform/accounts.ts`.
- DB: `supabase/migrations/2026-12_platform_accounts.sql`. 브라우저에는 쓰기 정책이 없다 — 쓰기는 서버 액션이 역할을 확인한 뒤
  서비스 키(`SUPABASE_SERVICE_ROLE_KEY`, Vercel 환경 변수에만)로 한다.
- 교재와 정답: `supabase/migrations/2026-12_platform_textbooks.sql`. 정답은 `item_answers` 에만 있고 읽기 정책이 없다.
  채점은 `lib/platform/grading.ts` 하나가 서버에서 한다(맞음·틀림·선생님 확인). 원장 화면 `/d/textbooks` 에서 유형 체계 시트의
  CSV를 장마다 들여온다(`lib/platform/importCsv.ts`).
- 과제: `supabase/migrations/2026-12_platform_assignments.sql`. 원장이 교재 화면에서 번호 범위를 반·학생에게 내면, 학생 `/s` 오늘에 놓이고 `/s/a/[id]` 에서 답을 놓는다. 시도는 두 번(`lib/platform/progress.ts`).
- 고양이 응원: `supabase/migrations/2026-12_platform_cheer.sql`(시험기간 표 `exam_periods`, 학생 생일 `student_details.birth`). 언제 나오는지는 `lib/platform/cheer.ts`(순수 함수·시험), 그림과 움직임은 `app/(platform)/components/cheer/`(`cats.ts`·`cheer.css` 는 생성 파일). 학생은 들어올 때(생일 › 시험기간 › 일요일 › 등원) 하루 한 번, 숙제 다 냄·오답 다시 맞힘은 따로 하루 한 번씩. 선생님·원장은 채점함 비움·출제·출결 마감 때 하루 한 번(서버가 `p_cheer` 쿠키를 남김). 관리 › 시험기간 `/d/manage/exams`.
- 학교 기출 · OMR 모의고사 · 누적 성적표(원장 12-12): `supabase/migrations/2026-12_platform_school_exams.sql`(= 프로젝트 파일 `platform-seed/9_학교기출_OMR_성적표.sql`, 8_오답원인 뒤). 원장 `/d/exams`, 선생님 `/t/exams`, 학생에게는 없음. 시험마다 OMR 구성(객관식·단답형·서술형 수, 선택지 수, 번호 앞 글자)을 갖고, 자주 쓰는 구성은 학교 양식(`omr_forms`)으로 저장. 정답(`school_exam_answers`)·오답 경로 사전(`school_exam_traps`)은 읽기 정책 없음. 원본 PDF 는 비공개 보관함 `school-exams`. 계산은 `lib/platform/schoolExam.ts`(원장 양식의 규칙 그대로, 시험 `schoolExam.test.ts`), 성적표는 `components/exams/ReportSheet.tsx`(A4, 브라우저 인쇄). 학생 기록과 잇는 보기 `exam_mistakes`(오답 원인 스레드의 `student_mistakes` 와 같은 열 + source). 견본은 `/d/exams/sample`(가짜 시험 한 벌, `schoolExamSample.ts`).
- 학부모 출결 문자(원장 12-16): `supabase/migrations/2026-12_platform_sms.sql`(= 프로젝트 파일 `platform-seed/11_출결_문자.sql`, 표 `app_settings`·`sms_log`, 정책 없음, 중계 함수 `sms_relay_claim`·`sms_relay_done`). 자동으로 나가는 문자는 출결뿐, 문안은 사실 한 줄 `[parah maths] 김가원 학생이 18:02에 등원했습니다.`(`lib/platform/sms.ts`). 숙제·성적표 문자는 앱이 쓰지 않는다. 문자 전송자격인증제(2026-11-11)로 솔라피 문자 API 는 키에 직접 적은 고정 IP 에서만 받으므로 Vercel 은 보내지 않는다. 앱은 `sms_log` 에 `queued` 로 쌓고, 학원 맥의 중계(`lib/platform/smsRelaySource.ts`, Node 18+, LaunchAgent + `caffeinate -i`)가 4초마다 공개 키와 중계 열쇠(`app_settings.sms_relay.token`)로 가져가 학원 IP 에서 솔라피 `/messages/v4/send-many/fast` 로 보낸다. 솔라피 키는 그 맥에만 있다. 맥이 꺼져 있던 동안 쌓인 것은 10분 뒤 실패(늦은 문자 막기). 설치 파일은 원장이 `/d/attendance` 맨 아래에서 키를 넣고 내려받는다(`/d/attendance/relay`). 보내는 규칙 `lib/platform/attendanceSms.ts`: 오늘 누른 등원·하원만, 출결 저장 뒤 `after()` 로, 고유키(학생·날·종류·번호)로 한 번만. 시험 문자·켜기·끄기·오늘 실패 다시 보내기도 거기. 받는 번호는 `guardians.phone`(`sms_attendance` 켜진 분), 관리 › 원생의 '학부모 번호 적기'.
- Vercel 환경 변수: `NEXT_PUBLIC_SUPABASE_URL`·`NEXT_PUBLIC_SUPABASE_ANON_KEY` 는 Preview에도, `SUPABASE_SERVICE_ROLE_KEY`(Secret)는 Production·Preview에 둔다. 바꾼 뒤에는 다시 배포해야 들어간다.
- Supabase → Authentication → Sign In / Providers 에서 **Allow new users to sign up 을 끈다.** 계정은 원장 화면에서만 만든다.

## 사전 진단 문항

- v1(2026-11 이전 응답): `lib/questions.ts`, 채점 `lib/scoring.ts`
- v2(현재): `lib/questionsV2.ts`, 채점 `lib/scoringV2.ts`, 결과지 `components/ReportV2.tsx`
- 응답의 `version` 칸으로 구분하며, v1 응답은 저장된 점수 그대로 결과지에 나온다.
- 원장 화면(관리 › 학습성향 진단, `/d/manage/diagnosis`)은 문항 파일을 직접 읽지 않고, 제출 때 응답과 함께 저장한
  문항지(`submissions.form_sheet`, `lib/diagnosis/sheet.ts`)를 읽는다. 그래서
  - 문항·해석 문구를 고칠 때는 `lib/questionsV2.ts` 등 문항 파일만 고친다. 원장 화면은 손대지 않는다. 예전 응답은 그때 문항 그대로 남는다.
  - 판을 올릴 때(v3) 짜임(차원·보조 지표·공부 상황·자유 서술)이 같으면 `currentSheet()` 한 곳만 새 정의로 바꾼다.
    점수를 담는 칸(`dimension_scores`·`aux_scores`)의 꼴은 유지한다.
  - 아주 새로운 꼴의 문항(예: 그림 고르기)을 만들 때만 결과지(`app/(platform)/d/manage/diagnosis/Report.tsx`)에 표시 방식을 더한다.

## 개발

```bash
npm ci
cp .env.local.example .env.local   # Supabase 공개 URL·키 입력
npm run dev
npm test                           # vitest
```
