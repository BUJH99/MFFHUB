# 🚀 MFF Data Hub

개인용 **Marvel Future Fight 데이터 허브**입니다.
현재는 **Next.js 웹앱**이 본체이고, **Supabase/Drizzle 데이터 구조**, **공용 TypeScript 로직 패키지**, **향후 Expo 모바일 쉘**, 그리고 루트 전용 CLI인 **`mff.bat`**까지 함께 들어있는 모노레포입니다. ✨

> 🎮 한 줄 요약: 캐릭터 DB, 나의 캐릭터 성장 상태, 카드/X-소드/팀업/CTP, ABX/ABL, 월드보스, PVP 덱, 티어리스트, 점수 기록, 통계까지 한곳에서 보는 개인용 마퓨파 작전실입니다.

---

## ⚡ 빠른 실행

### 🛠️ 처음 한 번

```powershell
npm install
```

Windows에서는 더블클릭용 설치 파일도 있습니다. 🪟

```powershell
.\INSTALL_DEPENDENCIES_WINDOWS.bat
```

### 🧪 개발 서버 실행

가장 추천하는 방식은 전용 CLI입니다. 👇

```powershell
.\mff.bat dev --port 3700 --open
```

또는 npm 스크립트로도 실행할 수 있습니다.

```powershell
npm run dev
```

브라우저 주소:

```txt
http://127.0.0.1:3700
```

### 🪄 무설치 프리뷰

Next.js 서버 없이 정적 미리보기만 보고 싶을 때:

```powershell
.\mff.bat preview root
```

직접 열 수 있는 파일도 있습니다.

```txt
OPEN_ME_FIRST.html
standalone/index.html
apps/web/OPEN_ME_FIRST.html
```

---

## 🧭 현재 주요 기능

### 🎬 메인 스플래시

- 화이트·딥그린 코믹스 배경과 실제 텍스트·버튼으로 구성한 반응형 시작 화면입니다. 모바일에서는 배경을 축소하고 중앙 콘텐츠의 가독성을 유지합니다.
- `시작하기`는 기존 카드 화면으로 진입하고, `로그인`은 기존 계정 모달을 엽니다. 로그인 또는 세션이 발급된 회원가입 성공 시 허브로 이동합니다. 모달 닫기·실패·가입 확인 대기는 시작 화면을 유지합니다.
- 전체 페이지를 새로 열거나 새로고침하면 스플래시부터 표시합니다. 기존 로그인 세션은 유지하며, 별도의 시작 화면 저장 키는 만들지 않습니다.
- 진입 흐름은 `AppEntry.tsx`, 화면은 `SplashScreen.tsx`와 `SplashScreen.module.css`, 배경은 `public/brand/splash/comic-background.webp`에서 관리합니다.

### 🧑‍🚀 계정 / 캐릭터 정보

- 🔐 로그인/회원가입: 화이트·딥그린 계정 모달, 밑줄 탭, 비밀번호 보기/숨기기, 키보드 포커스 순환과 ESC 닫기. 기존 아이디 기반 인증·초대코드 검증·프로필 편집·개인 데이터 동기화를 유지합니다.
- 👤 사이드바 계정 프로필 저장: 에이전트명, Agent Lv, VIP
- 🃏 카드 편집기: 카드 선택, 품질, 옵션 4/5/6, 제작 색상/스탯, 관통 합산
- ⚔️ X-소드 편집기: 6개 소드, 마스터리 레벨, 옵션 6줄, 공격/관통 요약
- 🤝 팀업 컬렉션: 컬렉션 레벨, 옵션 레벨/10개 옵션 슬롯, 보유 캐릭터 커버리지, 관통 기점, 완성도 요약
- 💎 CTP 인벤토리: 상단에 전체 보유량과 PVE·SEMI PVE·PVP·SEMI PVP·지원·기타의 6개 역할 합계를 표시하고, 일반/강력/찬란 3열 안에 같은 역할 그룹을 동일 순서로 배치. 한·영 이름 검색, 세부 역할 필터, 행 선택 후 수량 직접 입력/증감, 그룹 소계와 전체 등급 합계, 확인 후 일괄 초기화 및 기존 v1 자동 저장 지원. 상단 요약은 검색·필터와 무관한 전체 인벤토리 기준이며, 캐릭터 장착 정보는 아직 연동 전입니다.
- 💾 브라우저 저장소 기반 개인 데이터 저장: `localStorage` 중심, 일부 cookie/hash fallback 포함

### 🧬 캐릭터 DB / 나의 캐릭터

- 🔎 전체 캐릭터 DB 검색: 캐릭터명, 유니폼, 아티팩트, 효과 텍스트 검색
- 🧩 아이콘 필터: 타입, 진영, 성별/종족/속성/능력 태그 기반 필터
- 🧾 전체 DB 인라인 목록: 특성을 열별 아이콘으로 표시하고, 캐릭터 행을 펼쳐 아티팩트·유니폼·리더/패시브/유니폼 효과를 확인합니다. 실제 카탈로그 에셋과 데이터를 사용하며, 개인 성장·장비 저장값은 변경하지 않습니다.
- 👕 DB 유니폼 탐색: 다섯 개씩 탐색하고 선택한 외형에 맞춰 초상화·특성·효과를 갱신합니다. 기본 외형은 선택할 수 있지만 유니폼 개수에는 포함하지 않습니다. 아티팩트는 3~6성별 효과를 미리 볼 수 있습니다.
- 🔎 DB 검색·필터·페이지: 모든 유니폼의 이름·특성·효과를 검색하고, 같은 특성 그룹 안에서는 OR / 그룹 간에는 AND로 필터링합니다. 이름순/역순 정렬과 10·20·50개 페이지 표시를 지원합니다. 모바일은 펼침 목록과 3열 유니폼 선택을 사용하고, 페이지 버튼은 하단 메뉴 위에 유지합니다.
- 🧍 나의 캐릭터: 간결한 목록 + 오른쪽 편집기. 특성은 타입·종족·성별·진영·천성·능력 아이콘만 표시하고, 마우스/키보드 포커스와 상세 펼침에서 이름을 확인합니다.
- 🛠️ 성장·장비 편집: 티어, 레벨, 타입강화, 엘리트장비, 아티팩트, 특수장비(CTP/오벨리스크, 일반·강력·찬란), ISO-8, 유니폼 보유/등급. 선택한 유니폼도 저장하며 특성 필터는 해당 외형 기준입니다.
- 💎 우루: 20칸 장착 정보에서 전체 장착 수·일반 우루 수·오딘의 축복 수를 자동 집계합니다. 오딘의 축복은 능력치 수가 아닌 슬롯 개수로 계산합니다.
- 📱 작은 화면에서는 목록을 좌우로 스크롤하고 캐릭터 선택 시 편집 패널을 엽니다. 변경은 기존 v1 저장 형식으로 자동 저장하고, 선택 시점의 값으로 되돌릴 수 있습니다.
- 📄 페이지네이션과 선택 상태 유지
- 🧠 저장 키: `mff-data-hub:my-character-builds:v1`

### 🌍 PVE

- 🐲 World Boss: 보스 선택, 도전 층/정복 레벨 기록, 층별 제한 아이콘, 해금 캐릭터, 조건별 추천 픽 저장
- 🧩 World Boss 팀 추가: 넓은 캐릭터 목록에서 검색·타입 필터 → 오른쪽에서 유니폼 선택 → 하단 3인 슬롯 확인 후 저장. 모바일은 유니폼 패널을 겹쳐 열고, 층별 입장 조건과 기존 팀 저장 형식을 유지합니다.
- 📌 World Boss 상단 요약: 레이드 레벨·투지 직접 입력/저장, 정복 레벨 총합 표시 (미입력은 `—`)
- 🗓️ ABX / ABL: KST 기준 날짜, 라운드/조건, 제한 아이콘, 조합표, 딜러/버퍼 역할 전환, CTP/캐릭터 교체
- 📊 ABX / ABL 사용 순위: 딜러 순위, 버퍼 순위, 상세 순위
- 🌸 시즌 유니폼: 2019-2027 시즌표, PVE/PVP 추천, 보유/미보유 체크
- 🏆 PVE 티어리스트: 타입별 티어 보드, 검색/필터, 드래그 이동, CTP 추천 아이콘 수정

### 🛡️ PVP

- 🔴 Team Battle Arena, 아더월드, 타임라인 화면
- 🚫 제한 캐릭터 관리: 기본 제한 + 사용자 지정 제한 캐릭터
- 🧱 BEST 덱 보드: 슬롯별 캐릭터/유니폼 교체
- 🟢 아더월드 상단: 현재 점수를 직접 입력하거나 1점씩 증감하고, 리그는 별도로 선택합니다. 미입력과 0점을 구분하며 점수·리그를 개인 설정으로 저장합니다.
- 🧩 아더월드 편성 변경: 선택 리그의 5인 덱 아래에서 캐릭터·유니폼을 미리 고르고, 변경 전후 요약을 확인한 뒤 ‘적용’으로 저장합니다. 취소·ESC는 기존 편성을 유지하고, 아래 BEST에서 두 리그 구간을 계속 확인할 수 있습니다.
- 🟩 타임라인 LINEUP THEATRE: 화이트·딥그린 3인 메인 덱과 별도로 지정하는 3인 BEST 덱을 제공합니다. 각 캐릭터 카드를 누르면 선택창에서 캐릭터와 유니폼을 함께 지정하며, 카드에는 선택한 유니폼의 이미지와 캐릭터 이름만 표시합니다. BEST는 빈 슬롯에서 시작합니다. 두 덱의 저장과 초기화는 서로 독립적이며, 교체창의 적용 전 선택·취소·ESC는 저장된 편성을 바꾸지 않습니다. 슬롯 비우기와 두 덱의 선택은 새로고침 후에도 유지됩니다.
- 🚦 타임라인 제한 목록: 상단에 캐릭터 이미지로 표시하며, ‘제한 추가’에서 한·영 검색과 카탈로그 선택, 이미지 옆 X로 개별 해제를 지원합니다. 이름은 툴팁·대체 텍스트로 확인할 수 있고, 우측 중복 관리 패널은 제거했습니다. 직접 등록한 목록으로 선택을 차단하고, 이미 편성된 제한 캐릭터는 삭제하지 않고 경고와 유니폼 변경 제한을 표시합니다. 자동 게임 제한 목록 동기화가 아니며, 다른 PVP 모드의 제한·편성과 분리됩니다.
- 🥇 Team Battle Arena TEAM FOLIO: 화이트·딥그린의 5팀 선택 영역과 선택한 팀의 3인 이미지 편성, 오른쪽 티어·제한·BEST 구성입니다. 메인 편성에는 캐릭터 이름 입력, 유니폼 드롭다운, 별도 검색 버튼 없이 이미지 클릭으로 교체창을 엽니다. 6개 티어 아이콘과 기존 캐릭터·유니폼 저장값을 유지합니다.
- 🧩 팀배아 캐릭터 교체: 한·영 이름/유니폼 검색과 타입 필터, 현재·변경 예정 캐릭터 비교, 이미지형 유니폼 선택, 취소·ESC·적용을 지원합니다. 직접 등록한 제한과 다른 슬롯에 편성된 캐릭터는 선택을 막습니다. 모바일은 목록과 상세 선택을 전환하며, 적용 전에는 편성이 저장되지 않습니다.
- 🔀 팀배아 BEST는 같은 5개 팀의 요약입니다. 드래그, 방향키, 모바일 이동 버튼으로 순서를 바꾸고 “가장 강한팀”을 직접 지정합니다. 팀 순서·이름·선택 팀·티어·가장 강한팀은 `mff-data-hub:team-battle-workspace:v1`에 저장하며, 순서 변경은 기존 슬롯 ID를 바꾸지 않습니다. 편성 초기화는 팀 설정과 제한 목록을 유지합니다.
- 💾 덱 커스터마이징 저장 키: `mff-data-hub:pvp-deck-customizations:v1`

### 📈 기록 / 분석 / 계산

- 🧮 Damage Lab: 버퍼/디버퍼/카드/피어스/보스 피해/체인 히트/속성 피해/Proc/Rage 기반 비교용 데미지 계산
- 📋 내 기록: 날짜별 ABX, ABL, Infinity Challenge 점수와 3인 조합 기록
- 📊 통계/분석: 나의 캐릭터 입력값 기반 성장 단계, 레벨, 유니폼, 아티팩트, CTP 차트
- 🔍 차트 클릭 시 해당 캐릭터 목록 검사
- ⚙️ 설정/데이터 관리: 앱 저장 데이터 내보내기, 복사, 가져오기, 초기화

### 🧰 데이터 / DB / 동기화

- 🧲 `THANO$VIB$` 동기화: 캐릭터, 유니폼, 아티팩트, 코믹카드, 서포트, 효과, ABX/ABL 조건
- 🐉 World Boss 동기화: 보스/층/제한/해금 데이터
- 🗃️ Supabase import CSV 생성
- 🧱 Drizzle schema와 Supabase SQL 스냅샷 관리
- 📱 Expo 모바일 쉘 포함: 지금은 향후 iOS/Android 확장용

### 이미지와 초기 로딩

- 화면 이미지는 `MffImage`에서 검증된 앱 내부 파일로 연결합니다. CTP·속성 아이콘·보스 이미지와 기존 영웅 이미지는 원래 해상도를 유지하며, 재인코딩은 디코딩한 RGBA 픽셀이 모두 같은 무손실 결과에만 허용합니다. 기존 점수·팀 기록의 저장 URL은 바꾸지 않습니다.
- 같은 이미지의 여러 경로는 파일 내용 해시로 묶고, 새 이미지 내용은 새 URL을 사용합니다. `public/_headers`는 이미지 캐시·폰트·Next 정적 파일에 장기 캐시를 지정합니다. [Cloudflare Pages 헤더 규칙](https://developers.cloudflare.com/pages/configuration/headers/)에 따라 배포 시 적용됩니다.
- 기존 Pretendard 9개 굵기의 WOFF2 원본을 앱에서 제공합니다. 외부 CSS 요청이 없어도 같은 글꼴을 사용하며, 라이선스는 `public/fonts/pretendard/LICENSE`에 보관합니다.
- 캐릭터 자료의 전체 수집본은 유지하고, 브라우저에서는 `catalog-runtime.json`의 미리 계산된 캐릭터·외형·스킬 정보만 읽습니다. 개발 서버·빌드·자료 동기화 시 자동으로 갱신합니다.
- `mff sync assets`는 이미지와 폰트를 준비하고 기존 검증 파일을 재사용합니다. 원격 원본이 바뀌면 `mff sync assets --refresh`로 갱신합니다. 품질 확인 결과는 기본적으로 `output/asset-cache-sync/qa/asset-quality.json`에 저장하며 `--report`로 위치를 지정할 수 있습니다. 새 외부 이미지가 아직 캐시에 없으면 원래 URL을 사용합니다.

---

## 🤝 티어리스트·ABX/ABL 공동 편집

공용 추천 자료와 개인 수정본을 분리하고, 편집자가 함께 초안을 만든 뒤 발행자가 검토해 공개하는 구조입니다. 아래 운영 상태는 **2026-10-17 기준**입니다. DB 마이그레이션 `20261017131821_collaborative_content.sql`, `20261017135117_allow_tier_context_roles.sql`은 적용되었으며, **새 협업 UI는 아직 배포하지 않았습니다.** 로컬 개발 화면에서 확인할 수 있고, 운영 웹사이트 반영에는 별도 웹앱 배포가 필요합니다.

| 문서 ID | 화면 | 초기 데이터 | 현재 서버 상태 |
|---|---|---|---|
| `tier-pve` | PVE 티어리스트 | 티어 8개·항목 326개 | 공용 버전 1 발행 |
| `tier-pvp` | PVP 티어리스트 | 티어 8개·항목 323개 | 공용 버전 1 발행 |
| `alliance-abx` | ABX 조합표 | 회차 조건 28개·3인 팀 56개 | 초안 초기화, 원본 조건 불일치 4건 검토 필요 |
| `alliance-abl` | ABL 조합표 | 회차 조건 24개·3인 팀 48개 | 초안 초기화, 원본 조건 불일치 2건 검토 필요 |

ABX/ABL은 28회 로테이션을 유지합니다. 3·10·17·24회는 Infinity Challenge이며, 기존 ABX 표에는 해당 조합이 있고 ABL 표에는 없습니다. 첫 공용본이 없는 ABX/ABL 조회 화면에는 **기본 자료**라는 상태와 함께 기존 기준표가 표시됩니다.

### 👀 공용 추천 / 나의 편집 / 편집자 작업실

| 탭 | 사용하는 자료 | 변경 내용의 저장·공개 범위 |
|---|---|---|
| **공용 추천** | 서버에서 발행한 버전. 첫 발행 전에는 기본 자료로 구분 표시 | 조회 전용. 개인 수정값을 섞지 않습니다. |
| **나의 편집** | 공용 기준을 바탕으로 만든 개인 수정본 | 내 계정에 저장하며, 비로그인 상태에서는 이 브라우저의 게스트 데이터로 보관합니다. |
| **편집자 작업실** | 여러 편집자가 공유하는 서버 초안 | 화면에서 변경한 뒤 **초안 저장**으로 서버에 저장합니다. **발행** 전까지 공용 추천은 바뀌지 않습니다. |

티어리스트에서는 캐릭터·유니폼·추천 장비 변경, 타입별 순서 이동, 티어와 항목 추가·삭제를 지원합니다. 같은 유니폼이 딜링 티어와 `Support Meta`에 각각 등장할 수 있습니다. ABX/ABL은 3인 팀 전체를 하나의 편집 단위로 저장하며, 회차 조건·태그플/솔딜 편성·역할·CTP를 관리합니다. 사용순위는 현재 화면과 같은 모드·같은 편집본에서 계산합니다.

새 공용 버전이 발행되어도 이미 저장한 개인 수정본은 자동 교체하지 않습니다. 새 버전 알림을 확인하고 **현재 공용 기준으로 초기화**를 선택하면 확인창을 거쳐 해당 모드의 개인 수정본을 현재 공용본으로 바꿀 수 있습니다. 다른 모드의 개인 편집은 유지됩니다.

### 🔑 편집 권한과 공개 범위

`이력·관리 → 편집 권한`에서 관리자가 **문서별로** 회원의 `editor` 또는 `publisher` 권한을 지정하거나 회수합니다. PVE 티어표의 편집 권한이 ABX 조합표의 편집 권한까지 부여하지는 않습니다.

| 역할 | 가능한 작업 |
|---|---|
| 일반 사용자 / `viewer` | 허용된 공용본 조회, 나의 편집. 로그인 회원은 발행된 공용본에 대한 수정 제안 가능 |
| 문서 편집자 / `editor` | 해당 문서의 초안 편집·저장, 변경 이력 조회 |
| 문서 발행자 / `publisher` | 초안 편집·저장, 발행, 이전 버전을 초안으로 복원, 제안 검토, 원천 변경 검토 완료 처리 |
| 운영 관리자 / `admin` | 모든 협업 문서 관리, 문서별 편집 권한·공개 범위 변경, 초기 초안 생성, 수집 검토 파일 등록 |

`admin`은 기존 `app_profiles.role`의 **전역 운영자 권한**이며, 문서별 편집자 등록과는 별개입니다. 공동 편집만 맡길 회원에게는 필요한 문서의 `editor` 또는 `publisher` 권한을 부여합니다. 공개 범위는 문서별로 **누구나** 또는 **로그인 회원** 중에서 설정합니다.

### ✍️ 초안 저장·충돌·발행·복원

1. 대상 화면에서 **편집자 작업실**을 열고 내용을 수정합니다. 변경 대기 항목 수를 확인한 뒤 **초안 저장**을 누릅니다. 저장 실패 시 입력 내용은 브라우저에 남으며 연결을 회복한 뒤 다시 저장할 수 있습니다.
2. 다른 편집자가 같은 항목이나 정렬을 먼저 바꿨다면 충돌 안내가 표시됩니다. **변경 이력 비교**로 확인하고, **내 변경 취소 · 최신 내용 불러오기** 또는 **내 변경 유지 · 최신 초안에 적용**을 선택합니다. 내 변경을 유지한 경우 최신 초안에 적용된 결과를 확인한 뒤 다시 저장합니다.
3. 발행자는 저장된 초안을 검토하고 **발행**에서 변경 이유·요약을 남깁니다. 미저장 변경, 미확인 캐릭터·유니폼, 잘못된 팀 구성·입장 조건 등은 해결한 뒤 발행합니다. 발행하면 새 버전이 만들어지고 공용 추천이 그 버전을 사용합니다.
4. 이전 내용으로 되돌릴 때는 `이력·관리 → 변경 이력`에서 버전을 선택하고 **초안으로 복원**을 누릅니다. 복원 사유와 변경 전후를 확인하면 새 초안이 만들어집니다. 이를 검토하고 다시 발행해야 공용본에 반영됩니다.

새 변경은 연결 상태에 따라 실시간 알림 또는 재조회로 확인하며, 도구 모음의 **새로고침**으로 직접 최신 상태를 확인할 수 있습니다. 발행본·초안·작업 이력을 분리하므로 과거 버전을 덮어쓰지 않습니다.

서버에 반영됐는지 확인할 수 없는 저장은 같은 요청 번호로 결과를 확인합니다. **초안 저장**을 다시 누르거나, 발행·관리 작업의 **작업 결과 다시 확인**을 누르면 됩니다. 확인 전에는 추가 편집을 잠가 원래 변경이 사라지지 않게 합니다. 임시 초안과 재시도 기록은 계정·문서·브라우저 탭별로 보관하며 새로고침 후에도 이어집니다.

### 🗓️ 점수 기록에 당시 팀·기준 버전 보관하기

`내 기록 → 팀 상세·기준`에서 실제 사용한 캐릭터·유니폼·CTP·역할을 확인하고 **이 팀으로 기록**을 누르면 그 시점의 내용을 보관합니다. **현재 공용 조합 가져오기** 또는 **나의 조합 가져오기**로 시작할 수 있으며, 참고한 발행 ID·버전, 로테이션·회차·조건도 함께 남습니다. 최신 추천표나 카탈로그가 바뀌어도 이미 저장한 기록을 다시 해석하지 않습니다. 과거 날짜에서 가져오기를 눌러도 현재 이용 가능한 조합을 가져오는 것이며, 당시의 추천표를 자동 복원하지는 않습니다.

`사용자 랭킹 → 내 기록 불러오기`로 선택한 기간의 점수·메모·당시 팀을 한 번에 비교합니다. 불러오기 자체는 비공개 비교이며 서버에 공개하지 않습니다. 오른쪽의 **저장하고 비교**는 선택한 날짜·모드만 저장하고 내 기록에도 반영합니다. **랭킹에 공개**를 켜서 저장하면 점수와 첨부한 팀 기준이 함께 공개됩니다. 게스트는 현재 브라우저에 비공개로 저장하며, 로그인 후에도 게스트 기록을 자동 업로드하지 않습니다.

### 사용자 랭킹과 날짜별 기록

- **날짜별**: 해당 날짜에 진행하는 콘텐츠의 점수 합산. 28회차 로테이션에서 인피니티 날짜는 인피니티만, 나머지 날짜는 ABX·ABL을 입력합니다.
- **조건별**: 참가 제한과 중단 효과가 같은 기록 중 선택 기간의 사용자별 최고점. 저장된 팀에 당시 조건이 있으면 그 조건을 유지하며, 이전 기록은 날짜의 기본 조건을 사용합니다.
- **합산**: 이번 주, 최근 28일 또는 최대 366일의 선택 기간 합산. 모드 필터·닉네임 검색·페이지 이동·조합 상세 보기를 지원합니다. 동점은 공동 순위입니다.
- **점수 차이**: `상대 점수 − 내 점수`. 내 비교 점수가 없으면 `—`로 표시합니다. 공개 기록 조회가 실패하거나 진행 중이면 불완전한 순위를 표시하지 않습니다.
- **내 기록**: 날짜별 진행 콘텐츠와 조건을 표시하고 타입·성향·성별·종족으로 필터링합니다. 솔딜·태그의 **추천 조합 불러오기** 또는 **커스텀** 편집을 사용합니다. 행의 **비교**는 그 날짜의 점수와 팀을 랭킹에 바로 불러옵니다.

기존 미진행 날짜에 기록된 점수는 별도 접힘 영역에 보존하며 새 랭킹에서는 제외합니다. 사용자가 입력한 점수를 비교하는 기능이며 게임 서버의 검증 점수는 아닙니다. 조회는 선택 기간의 공개 기록과 본인 기록을 페이지 끝까지 읽습니다. 원격 저장은 기존 `user_score_entries`와 `team` JSON을 사용하므로 추가 스키마 변경은 필요하지 않습니다. 순위·조건·가져오기 계산은 `scoreComparison.ts`, 원격 읽기·저장은 `scoreData.ts`에 있습니다.

### 💬 개인 편집에서 수정 제안하기

로그인 후 **나의 편집**에서 내용을 바꾸고 **수정 제안**에 이유를 적어 보냅니다. 첫 공용본이 발행된 자료에서 사용할 수 있으며, 개인 수정본의 기준 버전이 현재 공용본보다 오래되면 제안이 제한됩니다. 먼저 현재 공용본과 비교하고 필요한 편집을 새 기준에 반영해 주세요.

발행자는 `이력·관리 → 수정 제안`에서 변경 전후를 비교하고 **초안에 반영**하거나 검토 의견과 함께 **반려**합니다. 제안 반영도 초안 변경이므로 별도 발행 후에 공용 추천이 바뀝니다.

### ☁️ 계정별 개인 동기화와 게스트 데이터 이관

개인 데이터는 계정별로 분리됩니다. 로그인 시 현재 계정의 서버 저장값을 읽고 변경 내용을 동기화하며, 계정을 바꿨을 때 이전 계정의 미전송 내용을 새 계정으로 보내지 않습니다. 티어·ABX/ABL 개인 편집도 이 동기화에 포함됩니다. 기존 저장 키는 읽기 호환성을 유지하며, 계정 저장은 `accountStorage`가 담당합니다.

헤더의 동기화 표시를 눌러 **내 계정 데이터** 패널을 열면 저장 대기, 오프라인, 재시도, 충돌 상태를 확인할 수 있습니다. **다시 확인**으로 재시도하고, 다른 기기에서 수정한 값과 충돌하면 비교 내용을 확인한 뒤 **서버 값 사용** 또는 **내 값으로 저장**을 선택합니다. 비교 내용 전체를 JSON으로 내려받을 수도 있습니다.

로그인 전의 게스트 데이터는 자동으로 계정에 합치지 않습니다. 로그인 후 같은 패널의 **게스트 데이터 가져오기 → 항목 확인**에서 가져올 항목을 선택합니다. 현재 계정에 값이 있는 항목은 기본적으로 제외되며, 덮어쓰기 선택을 켠 경우에만 선택할 수 있습니다. 가져온 뒤에도 게스트 원본은 유지됩니다.

### 🔄 원천 데이터 수집 결과 검토

THANO$VIB$·월드보스 수집은 실행 결과와 이전 스냅샷의 차이를 `output/source-sync-<실행시각>-<실행ID>/logs/source-review.json`에 기록합니다. 다음 명령은 생성된 검토 파일의 경로와 상태를 보여주며, 수집이나 서버 업로드를 실행하지 않습니다.

```powershell
.\mff.bat data review
.\mff.bat data review --json
```

운영 흐름은 다음과 같습니다.

1. 필요할 때 `mff sync thanosvibs`, `mff sync worldboss` 또는 `mff sync all`을 실행하고 결과를 확인합니다.
2. `mff data review`에서 해당 실행의 `source-review.json` 경로를 찾습니다. 성공·실패 상태와 추가·삭제·변경 요약을 확인합니다.
3. 관리자가 대상 문서의 `이력·관리 → 원천 데이터`에서 **수집 검토 파일 선택**으로 JSON을 열고, 미리보기 확인 후 **검토 이력에 등록**을 누릅니다. 업로드는 `schemaVersion: 1` 형식의 검토 파일을 사용하며 2MB·변경 2,000개 이내를 지원합니다.
4. 편집자·발행자가 변경 항목이 추천표에 미치는 영향을 확인하고 필요한 내용을 초안에 반영합니다. 발행자가 **영향 확인 · 검토 완료**로 검토 상태를 정리하고, 수정한 초안은 검토 후 별도로 발행합니다.

수집 결과 등록이나 검토 완료 처리는 공용 추천의 캐릭터·유니폼·순위를 자동 변경하지 않습니다. 대량 변경은 검토 JSON에 생략 수가 명시된 요약 항목을 포함할 수 있으므로 해당 실행 로그도 함께 확인합니다.

### 📌 첫 ABX/ABL 발행 전 확인할 원본 6건

기존 표에서 사용하던 외형을 그대로 고정한 결과 다음 6건이 회차 조건과 일치하지 않습니다. 임의로 다른 유니폼을 선택하지 않고 초안에 보존했습니다.

| 자료·회차·슬롯 | 원본 외형 | 확인할 조건 |
|---|---|---|
| ABX 14회 태그플 1번 | 사이클롭스 · X-Men '97 | 원본은 영웅, 조건은 빌런·뮤턴트 |
| ABX 18회 태그플 3번 | 아이언맨 · Model Nil | 원본은 영웅, 조건은 블래스트·빌런 |
| ABX 26회 태그플 3번 | 윈터 솔져 · Thunderbolts* | 원본은 스피드·영웅, 조건은 컴뱃·빌런 |
| ABX 26회 솔딜 1번 | 태스크마스터 · Thunderbolts* | 원본은 영웅, 조건은 컴뱃·빌런 |
| ABL 6회 솔딜 1번 | 태스크마스터 · Thunderbolts* | 원본은 영웅·여성, 조건은 컴뱃·빌런·남성 |
| ABL 20회 태그플 2번 | 닥터 스트레인지 · What If... Zombies?! | 원본은 빌런, 조건은 블래스트·영웅·남성 |

정확한 캐릭터·외형 ID와 조건은 [초기 ABX/ABL 검토 기록](output/collaboration-20261017/scratch/alliance-seed-review.json)에 있습니다. 이 파일은 초기 기준표 점검용이며, 위의 원천 수집 업로드용 `source-review.json`과는 형식·용도가 다릅니다. 편집자가 실제 추천할 외형 또는 팀을 확인해 수정한 뒤 검증을 통과하면 첫 공용 버전을 발행할 수 있습니다.

유지보수 진입점은 `lib/collaboration.ts`·`useCollaborativeDocument.ts`·`collaborationTypes.ts`, 도메인 변환은 `collabTier.ts`·`collabAlliance.ts`, 관리 화면은 `CollaborationToolbar.tsx`·`CollaborationManager.tsx`입니다. 개인 저장·동기화는 `accountStorage.ts`·`personalDataScope.ts`·`personalization.ts`, 수집 검토 파일은 `packages/data/scripts/sourceReview.ts`에서 관리합니다.

---

## 🗂️ 파일 구조

```txt
MFF_DATA_HUB/
├─ apps/
│  ├─ web/                         # 🌐 실제 사용되는 Next.js 웹앱
│  │  ├─ src/app/                  # 🧭 App Router 엔트리
│  │  ├─ src/components/           # 🧩 화면/패널/공통 UI
│  │  │  ├─ sections/              # 📄 WorldBoss, ABX/ABL, PVP, 기록, 분석 등 섹션
│  │  │  ├─ pvp/                   # 🛡️ 아더월드·타임라인·팀배아 화면/선택창/스타일
│  │  │  ├─ ui/                    # ♻️ 공통 확인창·선택 컨트롤
│  │  │  └─ layout/                # 🧱 Header, skeleton 등 레이아웃
│  │  ├─ src/lib/                  # 🧠 화면용 상태/계산/필터 helper
│  │  ├─ public/mff-assets/        # 🖼️ 캐시된 캐릭터/유니폼/카드/아이템 에셋
│  │  └─ package.json              # 📦 웹앱 의존성/스크립트
│  │
│  └─ mobile/                      # 📱 향후 Expo 모바일 앱 쉘
│     ├─ app/                      # 🚧 Expo Router 시작점
│     └─ package.json              # 📦 모바일 독립 의존성
│
├─ packages/
│  ├─ types/                       # 🧾 Character, Uniform, Account, 추천/계산 타입
│  ├─ core/                        # 🧮 추천 엔진, TOP 계산, 데미지 계산, 로스터 커버리지
│  ├─ account/                     # 🃏 카드/X-소드/팀업 계정 스펙 계산
│  ├─ db/                          # 🗄️ Drizzle schema
│  └─ data/                        # 🧬 카탈로그, 티어, 월드보스, sync 스크립트/생성 데이터
│
├─ scripts/
│  ├─ mff-cli.ts                   # 🧰 전용 CLI 본체
│  └─ ios-note.mjs                 # 📱 iOS 안내 스크립트
│
├─ supabase/
│  ├─ schema.sql                   # 🧱 Supabase SQL 스냅샷
│  └─ imports/                     # 📥 CSV import / seed SQL
│
├─ standalone/                     # 🪄 서버 없이 여는 정적 HTML 프리뷰
├─ output/<작업명>/                # 📦 목업·QA 캡처·임시 스크립트·로그 (Git/테스트 제외)
├─ mff.bat                         # 🧨 Windows 전용 MFF CLI 런처
├─ package.json                    # 🧵 루트 workspace / npm scripts
├─ vitest.config.ts                # 🧪 실제 React 모듈 테스트·별칭·산출물 제외
├─ drizzle.config.ts               # 🗄️ Drizzle Kit 설정
├─ .env.example                    # 🔐 환경변수 예시
├─ OPEN_ME_FIRST.html              # 👀 루트 정적 프리뷰
├─ INSTALL_DEPENDENCIES_WINDOWS.bat# 🪟 Windows 설치 helper
├─ START_DEV_WINDOWS.bat           # 🪟 Windows dev helper
├─ SYNC_THANOSVIBS_WINDOWS.bat     # 🪟 Windows sync helper
└─ README.md                       # 📘 이 문서
```

---

## ♻️ 코드와 작업 산출물 관리

- 화면에는 렌더링과 사용자 동작 연결을 두고, 저장값 검증·정렬·합산 규칙은 아래 도메인 모듈에서 관리합니다. 공개 패키지 진입점과 기존 저장 키는 유지합니다.

| 영역 | 유지보수 진입점 |
|---|---|
| 카드·X-소드·팀업 편집 | `useAccountEditors.ts` → `accountEditorStores.ts` / `browserStore.ts`, 표시 계산은 `accountStatDisplay.ts` |
| 캐릭터 성장·통계 | `myCharacterBuild.ts`, `myCharacterLedger.ts`, `characterAnalysis.ts`, `characterAnalysisMetrics.ts`, `characterAnalysisRecords.ts` |
| ABX/ABL·티어 편집 | `allianceBattleSheet.ts`, `tierListEditor.ts` |
| 기록·점수·게시판 | `scoreRecords.ts`, `userScores.ts`, `boardPosts.ts` — 로컬/서버 필드 변환은 모델 경계에서 처리 |
| 헤더·설정·프로필 | `navigationMeta.ts`, `appSettings.ts`, `accountProfile.ts` |
| 공용 계정 패키지 | `packages/account/src/{cards,xSwords,teamUps,stats,types}.ts`, `index.ts`는 공개 진입점과 기본 합산 |
| 공용 계산 패키지 | `packages/core/src/{optimizer,calculator,roster,rankings}.ts` |
| 데이터 동기화 | `thanosvibs-sync.ts`는 실행 순서, `catalogJoin.ts`·`appearanceSync.ts`·`assets.ts`·`network.ts`·`output.ts`는 각 처리 단계 |
| CSV·원천 ID | `packages/data/scripts/csv.ts`, `packages/data/src/identity.ts` — 동기화·CLI·DB 검증에서 동일한 규칙 사용 |
| CLI | `scripts/mff-cli.ts`는 진입점, `scripts/cli/`에서 명령·환경·진단·정리·라우팅 관리 |

- 웹과 공용 패키지의 미사용 변수·매개변수 검사는 `tsconfig.base.json`에서 공통 적용합니다. 루트 `typecheck`는 CLI까지 검사합니다. 모바일 셸은 Expo 의존성을 별도 설치한 뒤 `mff mobile typecheck`로 검사합니다.
- 테스트는 실제 모듈의 입력·출력과 렌더링을 검사합니다. 저장 테스트는 `src/test/memoryStorage.ts`, React 트리 검사는 `src/test/reactTree.ts`를 재사용하고, 실제 사용자 저장소나 원격 DB에 테스트 값을 쓰지 않습니다.
- PVP의 공통 저장·카탈로그 변환·선택 판정은 `apps/web/src/lib/pvp*.ts`에 두고, 실제 화면은 `apps/web/src/components/pvp/`로 분리합니다. `PvpModeSection.tsx`는 모드 연결만 담당합니다.
- 확인창은 `components/ui/ConfirmDialog.tsx`, 네이티브 모달의 포커스·스크롤 복원은 `lib/useModalDialog.ts`를 공유합니다. 모드별 리그 규칙과 BEST 초기화 범위는 해당 모드 helper에 남깁니다.
- 테스트는 기능 옆에 유지합니다. `.\mff.bat test pvp`는 라우터뿐 아니라 세 모드와 공통 선택·저장 로직을 함께 검사합니다. 새 React 테스트는 실제 모듈을 import할 수 있으므로 함수 문자열을 잘라 별도로 실행하는 방식은 피합니다.
- **목업, 생성 프롬프트/인덱스/ZIP, 스크린샷, 비교 이미지, QA 메모, 일회성 스크립트, 로그는 모두 `output/<작업명>/` 아래에 저장합니다.** 필요한 하위 폴더만 `mockups/`, `qa/`, `scratch/`, `logs/`로 만듭니다. 루트나 소스 폴더에 임시 산출물을 만들지 않습니다.
- `output/`은 Git과 테스트 탐색에서 제외됩니다. 실제 앱 이미지, 유지할 테스트, 설정 파일, 카탈로그 생성 데이터와 배포용 `apps/web/out`은 원래 위치를 유지합니다.
- 이전 목업과 디자인 검증 기록은 `output/archive/pre-cleanup-20261017/root/`, 이동 기록과 정리 전 소스는 `output/cleanup-20261017/`에 보관했습니다. 파일명·폴더 구조를 유지했고, 불확실한 산출물은 삭제하지 않았습니다.
- 후속 전역 리팩터링의 작업 전 소스는 `output/repo-refactor-20261017/before/`, 검증 결과는 같은 작업 폴더의 `qa/`에 있습니다. 생성 카탈로그·에셋·DB 스키마·SQL 마이그레이션은 이 정리에서 다시 생성하거나 변경하지 않습니다.

## 🧨 전용 CLI: `mff.bat`

이 프로젝트의 터미널 작업은 가능하면 전용 CLI를 쓰면 됩니다.
PowerShell 기준:

```powershell
.\mff.bat <command> [options]
```

npm으로도 같은 CLI를 호출할 수 있습니다.

```powershell
npm run hub -- <command> [options]
```

### 🩺 상태 확인

```powershell
.\mff.bat doctor
.\mff.bat doctor --strict
.\mff.bat doctor --json
.\mff.bat data status
.\mff.bat data status --json
.\mff.bat db check
```

### 🌐 웹앱 실행 / 열기 / 빌드

```powershell
.\mff.bat dev
.\mff.bat dev --host 127.0.0.1 --port 3700 --open
.\mff.bat open
.\mff.bat preview root
.\mff.bat preview web
.\mff.bat preview standalone
.\mff.bat install
.\mff.bat build
.\mff.bat start --port 3700
```

### ✅ 검증 / 테스트

```powershell
.\mff.bat check --fast
.\mff.bat check --full
.\mff.bat typecheck
.\mff.bat lint
.\mff.bat test --list
.\mff.bat test catalog
.\mff.bat test optimizer
.\mff.bat test alliance
.\mff.bat test worldboss
.\mff.bat test tier
.\mff.bat test pvp
```

현재 테스트 alias:

```txt
account, all, alliance, analysis, catalog, character-db, character-names, cli,
comic-card, ctp, dashboard, db, mobile, optimizer, pvp, record, sidebar,
sync, team-up, tier, web, worldboss, xsword
```

### 🧲 데이터 동기화

```powershell
.\mff.bat sync thanosvibs
.\mff.bat sync worldboss
.\mff.bat sync all
.\mff.bat sync thanosvibs --skip-ffmpeg-check
```

월드보스 한 명만 추가·갱신하고 기존 보스 데이터를 유지하려면:

```powershell
.\mff.bat sync worldboss --boss annihilus
```

월드보스 동기화는 현재 `/api/world-bosses`와 `/api/characters` 원천을 사용하며, Legend / Legend+ / Mythic을 지원합니다.

생성/갱신되는 대표 파일:

```txt
packages/data/generated/thanosvibs.json
packages/data/generated/worldboss.json
packages/data/generated/debug/*.html
supabase/imports/*.csv
apps/web/public/mff-assets/*
```

### 🗄️ DB / Supabase

```powershell
.\mff.bat db check
.\mff.bat db push
.\mff.bat db studio
```

`db push`와 `db studio`는 `DATABASE_URL`이 필요합니다. 🔐

### 📱 모바일 쉘

```powershell
.\mff.bat ios note
.\mff.bat mobile note
.\mff.bat mobile install
.\mff.bat mobile start
.\mff.bat mobile ios
.\mff.bat mobile android
.\mff.bat mobile typecheck
```

### 🧭 파일 위치 찾기

```powershell
.\mff.bat map list
.\mff.bat map nav
.\mff.bat map cli
.\mff.bat map dashboard
.\mff.bat map character-db
.\mff.bat map optimizer
.\mff.bat map abx
.\mff.bat map pvp
.\mff.bat map db
.\mff.bat map sync
.\mff.bat map worldboss
.\mff.bat map tier
.\mff.bat map mobile
.\mff.bat map generated
.\mff.bat map artifacts
```

`routes`도 같은 라우팅 맵을 보여줍니다.

```powershell
.\mff.bat routes list
```

### 🧹 정리 명령

기본은 dry-run입니다. 실제 삭제는 `--confirm`을 붙여야 합니다. ⚠️

```powershell
.\mff.bat clean debug
.\mff.bat clean generated
.\mff.bat clean assets
.\mff.bat clean debug --confirm
```

---

## 📍 CLI 맵 토픽별 핵심 파일

| 토픽 | 파일 |
|---|---|
| 🧭 `nav` | `apps/web/src/lib/navigation.ts`, `AppShell.tsx`, `Sidebar.tsx`, `MobileNav.tsx`, `Header.tsx` |
| 🧑‍🚀 `dashboard` | `DashboardSection.tsx`, `AccountInsights.tsx`, `packages/account/src/index.ts`, `apps/web/src/lib/data.ts` |
| 🧬 `character-db` | `EnhancedCharacterDB.tsx`, `packages/data/src/catalog.ts`, `catalogCharacterPicker.ts` |
| 🧮 `optimizer` | `packages/core/src/optimizer.ts`, `DamageCalculator.tsx` |
| 🗓️ `abx` | `allianceBattle.ts`, `AllianceBattleSchedule.tsx`, `supabase/imports/alliance_battle_conditions.csv` |
| 🛡️ `pvp` | `apps/web/src/lib/data.ts`, `pvpRestrictions.ts`, `PvpModeSection.tsx` |
| ♻️ PVP 공통 동작 | `pvpDeck.ts`, `pvpSelection.ts`, `pvpDeckState.ts`, `usePvpDeckOverrides.ts` |
| 📦 `artifacts` | `output/<작업명>/{mockups,qa,scratch,logs}` |
| 🗄️ `db` | `packages/db/src/schema.ts`, `supabase/schema.sql`, `drizzle.config.ts`, `.env.example` |
| 🧲 `sync` | `thanosvibs-sync.ts`, `worldboss-sync.ts`, `packages/data/generated/*`, `supabase/imports/*.csv` |
| 🐲 `worldboss` | `worldboss-sync.ts`, `packages/data/src/worldBoss.ts`, `WorldBossSection.tsx` |
| 🏆 `tier` | `packages/data/src/tierList.ts`, `tierListResolver.ts`, `TierListSection.tsx` |
| 📱 `mobile` | `apps/mobile/package.json`, `apps/mobile`, `packages/types`, `packages/core`, `packages/account` |
| 🚫 `generated` | `packages/data/generated/*`, `supabase/imports/*.csv`, `apps/web/public/mff-assets/*`, `apps/web/out` |

---

## 🧪 루트 npm 스크립트

전용 CLI가 더 편하지만, 기본 npm 스크립트도 유지됩니다. 🧵

```powershell
npm run dev
npm run dev:web
npm run build
npm run deploy:cloudflare
npm run start
npm run lint
npm test
npm run typecheck
npm run sync:thanosvibs
npm run sync:worldboss
npm run db:push
npm run db:studio
npm run ios:note
```

---

## 🔐 환경변수

`.env.example`을 복사해서 루트 `.env.local`에 채우면 됩니다.

```txt
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_AUTH_EMAIL_DOMAIN=mffdatahub.com
NEXT_PUBLIC_SIGNUP_CODE=3013
DATABASE_URL=postgresql://postgres:password@localhost:5432/postgres
THANOSVIBS_BASE_URL=https://thanosvibs.money
```

메모:

- 🟢 웹 UI는 로컬 샘플/생성 데이터 중심이라 Supabase 키가 없어도 대부분 열립니다.
- 🟣 로그인/회원가입은 Supabase Auth를 사용하며, 화면의 아이디는 내부적으로 `아이디@NEXT_PUBLIC_AUTH_EMAIL_DOMAIN` 형태로 변환됩니다.
- 🔐 회원가입은 `NEXT_PUBLIC_SIGNUP_CODE` 값과 일치하는 초대코드를 입력해야 진행됩니다.
- 🛡️ 관리자 계정은 `app_profiles.role = 'admin'`으로 승격하고, 일반 가입자는 기본 `user` 권한으로 생성됩니다.
- 🧰 첫 관리자 승격은 앱에서 회원가입을 먼저 한 뒤 `supabase/admin-access.sql`의 `YOUR_LOGIN_ID`를 내 아이디로 바꿔 Supabase SQL Editor에서 실행합니다.
- 🟡 `db push`, `db studio`는 `DATABASE_URL`이 필요합니다.
- 🟠 `sync thanosvibs`는 새 이미지/에셋 처리에서 `ffmpeg`가 필요할 수 있습니다.
- 🔵 `.env.local` 누락 warning은 DB/Supabase 작업이 아닐 때는 보통 막힘이 아닙니다.

---

## ☁️ Cloudflare Pages 배포

Cloudflare Pages 프로젝트 `mff-data-hub`에 정적 빌드 결과를 Direct Upload로 배포합니다.

```powershell
npm run deploy:cloudflare
```

배포 출력 폴더는 `apps/web/out`이고, Pages 프로젝트명은 `wrangler.jsonc`와 `deploy:cloudflare` 스크립트에 고정되어 있습니다.

운영 빌드는 Git에 추가하지 않고 Cloudflare Pages로 업로드합니다. 빌드·DB 검증 절차와 다른 AI에게 전달할 프로젝트 스킬은 [AI 인수인계](docs/ai-handoff.md)에서 확인할 수 있습니다.

---

## 📦 현재 데이터 스냅샷

`.\mff.bat data status` 기준으로 현재 생성 데이터는 대략 이렇게 들어있습니다. 📊

### 🧬 Generated JSON

```txt
packages/data/generated/thanosvibs.json
  characters: 308
  uniforms: 579
  artifacts: 263
  comicCards: 112
  allianceBattleConditions: 76
  supports: 342
  characterEffects: 1189
  attributes: 862

packages/data/generated/worldboss.json
  bosses: 11 (Legend / Legend+ / Mythic, Annihilus 포함)
```

### 📥 Supabase CSV imports

```txt
alliance_battle_conditions.csv: 76 rows
artifacts.csv: 263 rows
character_effects.csv: 847 rows
characters.csv: 308 rows
comic_cards.csv: 112 rows
supports.csv: 342 rows
uniforms.csv: 579 rows
```

### 🖼️ Cached assets

```txt
artifacts: 263
cards: 112
characters: 308
items: 18
pvp: 6
teamups: 8
tier: 4
uniforms: 862
```

---

## 🧱 패키지별 역할

### 🌐 `apps/web`

Next.js 15 + React 19 기반의 실제 대시보드입니다.

주요 화면:

- `AppShell.tsx`: 전체 레이아웃과 섹션 전환
- `Sidebar.tsx`: 계정 프로필, 캐릭터/PVE/PVP 메뉴
- `Header.tsx`: 현재 위치, 메뉴 검색, 설정/백업
- `AccountInsights.tsx`: 카드/X-소드/팀업 편집기
- `CtpInventoryPanel.tsx`: CTP 인벤토리
- `EnhancedCharacterDB.tsx`: 전체 캐릭터 DB + 나의 캐릭터
- `AllianceBattleSchedule.tsx`: ABX/ABL 조건표와 조합표
- `WorldBossSection.tsx`: 월드보스 층/조건/진행도
- `PvpModeSection.tsx`: PVP 제한/덱/BEST 구성
- `TierListSection.tsx`: PVE/PVP 티어리스트
- `RecordSection.tsx`: 날짜별 점수 기록
- `AnalysisSection.tsx` + `components/analysis/`: 실제 저장값 기반 7개 통계 화면과 14개 지표 그룹 비교
- `DamageCalculator.tsx`: 데미지 계산기

### 실제 저장 데이터 통계

- `통계 / 분석`은 `mff-data-hub:my-character-builds:v1`의 실제 저장 항목을 카탈로그와 연결합니다. 편집 화면의 샘플·기본 캐릭터를 계정 보유 데이터로 집계하지 않습니다.
- 종합, 육성·교차 통계, CTP·아티팩트, 유니폼, 우루·ISO-8, 세팅·입력 점검, 점수 기록의 7개 보기를 제공합니다. 분포 19종, 타입×티어·티어×세팅·타입×CTP 교차표, 14개 그룹 비교 지표를 포함합니다.
- 비교는 상단 필터를 적용한 후 두 그룹에 같은 기준으로 계산합니다. 비율은 지표별 **확인된 입력**이 분모이며, 미입력·오류는 0이나 미보유로 바꾸지 않습니다. 중복 그룹과 미확인 수를 표시하고 충족·미충족·미입력 캐릭터 목록을 각각 열 수 있습니다.
- 유니폼은 기본 외형을 제외한 보유 벌수와 보유 캐릭터 수를 구분합니다. 등급 미입력, 오벨리스크, 미장착, 분류 불가 장비, 이전 형식의 오딘 합계도 별도 처리합니다.
- 점수 기록은 `mff-data-hub:alliance-score-analysis:v1`을 읽어 ABX·ABL·인피니티 챌린지를 분리 집계합니다. 날짜 필터, 실제 시간축, 양수 점수의 최고·평균·중앙값·최근 기록을 제공하며, 기존 형식의 0은 미입력 가능성이 있어 양수 집계에 넣지 않습니다. 전투력·성장률로 해석하지 않습니다.
- 화면은 읽기 전용이며 캐릭터·그룹 비교·점수 기록을 CSV로 내보낼 수 있습니다. 과거 편집기가 기본값을 저장한 경우 직접 입력과 자동 채움의 출처는 기존 저장 형식만으로 복원할 수 없습니다.
- 집계 회귀 검증: `.\mff.bat test analysis`. 브라우저의 실제 저장소에는 테스트 데이터를 쓰지 않습니다.

### 🧾 `packages/types`

웹, core, account, data, 향후 mobile이 공유하는 타입입니다.

대표 타입:

```txt
Character, Uniform, Artifact, CharacterBuff, UserCharacter, UserAccount,
ChallengeRule, CustomOptimizerInput, TeamRecommendation, DamageCalculatorInput
```

### 🧮 `packages/core`

UI에 묶이지 않은 순수 계산 로직입니다.

대표 함수:

```txt
getRosterItem
getCurrentUniform
getTierColor
optimizeTeams
getTopCharacters
pveOverallScore
getModeTop3
calcDamage
rosterCoverage
```

### 🃏 `packages/account`

카드, X-소드, 팀업 기반 계정 스펙 계산을 담당합니다.

대표 함수:

```txt
getComicCard
getXSwordElement
getTeamUpTheme
getSwordStats
getTeamUpStats
getTeamUpAttackBonusForCharacter
getTeamUpCoverage
```

### 🧬 `packages/data`

캐릭터 카탈로그, 티어리스트, 월드보스 데이터, 외부 sync 스크립트를 담당합니다.

대표 파일:

```txt
packages/data/src/catalog.ts
packages/data/src/tierList.ts
packages/data/src/worldBoss.ts
packages/data/scripts/thanosvibs-sync.ts
packages/data/scripts/worldboss-sync.ts
packages/data/generated/
```

### 🗄️ `packages/db`

Drizzle schema와 DB 타입의 기준입니다.

```txt
packages/db/src/schema.ts
packages/db/src/index.ts
```

Supabase에서 직접 실행하는 SQL 스냅샷은:

```txt
supabase/schema.sql
```

---

## 🧲 데이터 동기화 흐름

```mermaid
flowchart LR
  A["THANO$VIB$ / external sources"] --> B["packages/data/scripts/*-sync.ts"]
  B --> C["packages/data/generated/*.json"]
  B --> D["supabase/imports/*.csv"]
  B --> E["apps/web/public/mff-assets/*"]
  C --> F["packages/data/src/*"]
  D --> G["Supabase Table Editor / SQL"]
  F --> H["apps/web dashboard"]
  G --> H
```

주의할 generated 파일들입니다. 손으로 직접 고치기보다 sync/소스 데이터를 고치는 쪽이 좋습니다. 🚫

```txt
packages/data/generated/thanosvibs.json
packages/data/generated/worldboss.json
packages/data/generated/debug/*.html
supabase/imports/*.csv
apps/web/public/mff-assets/*
apps/web/out
```

---

## 🗄️ Supabase 사용 순서

1. 🧱 Supabase 프로젝트 생성
2. 📝 SQL Editor에서 `supabase/schema.sql` 실행
3. 📥 `supabase/imports/*.csv`를 Table Editor로 import
4. 🔐 `.env.example`을 `.env.local`로 복사하고 값 입력
5. 👤 Auth 설정에서 아이디 전용 가입을 쓸 경우 이메일 확인을 끄거나, 확인 메일 플로우를 운영 환경에 맞게 설정
6. 🩺 연결 확인

```powershell
.\mff.bat db check
```

Drizzle push 또는 Studio:

```powershell
.\mff.bat db push
.\mff.bat db studio
```

---

## 🧪 개발 루틴 추천

### 🟢 화면/로컬 UI 작업

```powershell
.\mff.bat dev --port 3700 --open
.\mff.bat test web
.\mff.bat check --fast
```

### 🟣 캐릭터 DB / 나의 캐릭터 작업

```powershell
.\mff.bat map character-db
.\mff.bat test character-db
.\mff.bat test analysis
```

### 🔵 ABX / ABL 작업

```powershell
.\mff.bat map abx
.\mff.bat test alliance
```

### 🔴 PVP 작업

```powershell
.\mff.bat map pvp
.\mff.bat test pvp
```

### 🐲 월드보스 작업

```powershell
.\mff.bat map worldboss
.\mff.bat test worldboss
```

### 🧲 데이터 sync 작업

```powershell
.\mff.bat data status
.\mff.bat sync thanosvibs
.\mff.bat sync worldboss
.\mff.bat data status
```

---

## 🧯 자주 나는 문제

### ❌ `next`를 찾을 수 없음

의존성이 설치되지 않은 상태입니다.

```powershell
npm install
```

### ❌ 포트 3700이 바쁨

이미 dev 서버가 돌고 있을 수 있습니다. 다른 포트로 실행해도 됩니다.

```powershell
.\mff.bat dev --port 3701 --open
```

### ❌ `DATABASE_URL` 없음

DB 명령에는 루트 `.env.local` 또는 현재 shell 환경변수가 필요합니다.

```powershell
.\mff.bat db check
```

### ❌ sync 결과가 0개 또는 이상함

외부 사이트 HTML 구조가 바뀌었을 수 있습니다. debug HTML을 확인합니다.

```txt
packages/data/generated/debug/*.html
```

### ❌ 이미지가 깨짐

캐시된 에셋 또는 외부 이미지 경로가 바뀌었을 수 있습니다.

```powershell
.\mff.bat data status
.\mff.bat sync thanosvibs
```

---

## 📱 모바일 확장 메모

`apps/mobile`은 현재 완성 앱이 아니라 향후 확장용 Expo 쉘입니다.
웹앱이 본체이고, 아래 공용 패키지를 재사용하도록 준비되어 있습니다. 📦

```txt
packages/types
packages/core
packages/account
packages/data
```

모바일만 따로 설치/실행:

```powershell
.\mff.bat mobile install
.\mff.bat mobile start
```

---

## 🧡 운영 메모

이 프로젝트는 공개 상용 서비스보다 **개인용 고급 데이터 허브**에 가깝습니다.
외부 데이터, 게임 이미지, 캐릭터/유니폼 명칭은 각 원천 사이트와 권리자의 정책을 확인하고 개인 사용 범위에서 조심해서 다루는 것이 좋습니다. 🛡️

---

## 🏁 최종 요약

**MFF Data Hub**는 마퓨파 개인 계정 기준으로 캐릭터 DB, 성장 상태, 장비/카드/팀업, ABX/ABL, 월드보스, PVP, 티어리스트, 기록/통계/계산기를 한 번에 관리하기 위한 **Next.js + TypeScript + Supabase + Drizzle 기반 모노레포**입니다.

그리고 이제 루트의 **`.\mff.bat` 전용 CLI**가 실행, 진단, 테스트, 동기화, DB, 모바일, 파일 라우팅까지 책임집니다. 🚀
