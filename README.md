# 엘리시안 강촌 더케이 스키스쿨 — 26/27 SEASON

React 19, TypeScript, Tailwind CSS 4, Lucide Icons, Vite 기반의 반응형 스키강습 안내 사이트입니다.
배포 대상은 카페24 뉴아우토반 호스팅(PHP 8.4 / MariaDB 10.x / UTF-8)입니다.

- 메뉴: 메인 / 강습·요금 / 실시간 예약 / 오시는 길 / 문의·사업자 정보
- 요금·연락처·환불 안내 등 문구와 사진 경로는 `src/school.ts`, 사진은 `public/images/`에 있습니다.
- 실시간 예약은 `#booking` 섹션(`src/reservation/BookingSection.tsx`), 관리자·강사 페이지는 `/#/admin`(`src/admin/AdminApp.tsx`)입니다.

## 로컬 실행

Node.js 22.12+ 와 PHP 8.4(`pdo_sqlite` 확장)가 필요합니다. 로컬 API는 `db/dev.sqlite`를 자동으로 만들어 사용합니다.

```sh
npm install
npm run dev:api   # PHP API: http://127.0.0.1:8000
npm run dev       # 프론트엔드: http://127.0.0.1:5173 (/api 요청은 PHP 서버로 프록시)
```

로컬에서는 http://127.0.0.1:5173/#/admin 에서 설정 키 `dev-setup-key`로 첫 관리자 계정을 만들 수 있습니다(`config.php`가 없어 SQLite를 쓸 때만 해당).

### 로컬에서 운영과 같은 MariaDB 사용하기

`public/api/_lib/config.php`가 있으면 `db/dev-router.php`가 SQLite 대신 그 설정(DB 접속 정보와 `admin_setup_key`)을 사용합니다.
`config.sample.php`를 복사해 값을 채운 뒤 `npm run dev:api`를 다시 시작하세요. 다시 SQLite로 돌아가려면 `config.php`를 지우거나 `KSKI_DB_DSN` 환경변수를 지정합니다.
이 경우 로컬 테스트 예약도 같은 DB에 저장되므로 운영 DB와 분리할 수 있다면 개발용 DB를 따로 만드는 편이 안전합니다.

테스트: `npm test` (프론트엔드 단위 테스트 + PHP 내장 서버를 띄워 실행하는 API 테스트)

## 카페24 배포

1. 나의서비스관리에서 DB를 생성하고 DB 관리 도구(phpMyAdmin)에서 `db/schema.sql`을 실행합니다.
2. `public/api/_lib/config.sample.php`를 같은 폴더에 `config.php`로 복사하고 DB 이름·아이디·비밀번호와 `admin_setup_key`(길고 무작위인 문자열)를 입력합니다.
3. `npm run build` 후 `dist/` 안의 모든 파일(`.htaccess` 포함)을 FTP로 `www/`에 업로드합니다.
4. 무료 SSL을 적용해 HTTPS로 접속합니다. 세션 쿠키는 HTTPS에서 `Secure`로 설정됩니다.
5. `https://<도메인>/#/admin`에서 `admin_setup_key`로 관리자 계정을 한 번 만듭니다. 계정이 생기면 설정 화면은 더 이상 나타나지 않습니다.

`config.php`는 git에서 제외되며 `api/_lib/`는 `.htaccess`로 외부 접근이 차단됩니다.

## 구현 기능

### 실시간 예약 (고객)

- 입력 항목: 수강 일자, 수강생(1·2·3명), 강습 시간(2·3·4시간), 강습 시작 시간, 리프트권(2·3·4시간권), 장비(0~3), 의류(0~3), 이름·이메일·전화번호, 예약 확인용 비밀번호
- 시작 시간: 09:00~15:00 매 정시와 18:30(야간). 3시간 이상 강습은 13:00 이후(18:30 포함)만 선택할 수 있습니다. 그 밖에 마감·인원 제한은 없고 언제든 접수됩니다(지난 날짜만 불가).
- 강습비(인원×시간)는 서버가 계산합니다. 리프트권·장비·의류 요금은 정해지지 않아 접수 후 문자로 최종 견적을 안내합니다.
- 예약 시 이메일과 비밀번호로 계정이 만들어지고, 같은 이메일의 다음 예약은 기존 비밀번호로 확인합니다.
- 내 예약 확인: 이메일·비밀번호 조회, 로그인 유지(2시간 미사용 시 만료), 상태(접수·확정·완료) 확인, 예약 취소
- 비밀번호는 `password_hash`(bcrypt)로만 저장, 15분 내 5회 오류 시 해당 이메일(또는 아이디) 잠금

### 관리자·강사 (`/#/admin`)

- 관리자: 전체 예약 조회(상태·강사·검색 필터), 예약 내용 수정, 상태 변경(접수→확정→완료/취소), 추가 내용(메모) 입력, 강사에게 전달·전달 취소
- 강사 계정: 관리자가 아이디·이름·비밀번호를 부여하고, 비밀번호 재설정·사용 중지/재개를 합니다. 사용 중지하면 열려 있던 로그인도 즉시 끊깁니다.
- 강사: 자신에게 전달된 예약만 조회합니다(전화번호·추가 내용 포함, 이메일·강습비는 제외).
- 추가 내용은 강사에게는 보이고 고객에게는 보이지 않습니다. 현재는 자유 입력 메모 한 칸이며, 별도 항목이 정해지면 `reservations` 테이블과 `public/api/admin.php`에 추가합니다.
- 고객과 직원은 서로 다른 세션 쿠키(`KSKI_SESSION`/`KSKI_STAFF`)를 사용하고, 관리자 API는 매 요청마다 계정의 역할·사용 여부를 DB에서 다시 확인합니다.

## 제한 사항

- 온라인 결제와 비밀번호 찾기(재설정)는 포함되지 않습니다. 고객 비밀번호를 잊으면 관리자가 DB에서 처리해야 합니다.
- 가격, 후기, 평점, 브랜드 소개는 예시이며 실제 사업자 정보와 검증된 콘텐츠로 교체해야 합니다. 사진은 Unsplash, 웹폰트는 Google Fonts에서 가져옵니다.

## 구조

- `src/App.tsx`: 메인 섹션(예약 섹션 포함)
- `src/reservation/BookingSection.tsx`: 실시간 예약 폼, 내 예약 확인
- `src/admin/`: 관리자·강사 페이지(`AdminApp.tsx`), 관리자 API 클라이언트(`adminApi.ts`). 폼은 react-bootstrap/Bootstrap 컴포넌트를 쓰며, Bootstrap은 이 페이지의 지연 로딩 묶음(`#/admin`)에만 포함됩니다. 공개 사이트로 돌아가면 페이지를 새로 불러와 Bootstrap 스타일이 남지 않게 합니다(`src/main.tsx`).
- `src/booking.ts`: 예약 타입, 시즌·정원·요금 규칙, 고객 API 클라이언트
- `public/api/*.php`: `reservations.php`(조회·예약·취소), `auth.php`(고객 로그인), `admin.php`(관리자·강사)
- `public/api/_lib/`: DB 연결, 검증 규칙(`rules.php`, `booking.ts`와 동일하게 유지), 고객·직원 인증과 세션
- `db/schema.sql`: MariaDB 스키마, `db/schema.sqlite.sql`·`db/dev-router.php`: 로컬 개발용
