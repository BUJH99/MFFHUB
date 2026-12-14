# 계정 가입과 복구

관리자 콘솔의 **회원 초대**에서 받을 사람의 이메일을 입력하고 코드를 발급합니다. 초대받은 사람에게 코드를 전달하면 해당 주소로 7일 안에 한 번 가입할 수 있습니다. 같은 주소로 새 코드를 발급하면 최신 코드가 유효합니다. 가입한 사용자는 메일의 확인 링크를 열고 인증을 마친 뒤 이메일과 비밀번호로 로그인합니다.

새 비밀번호와 변경하는 비밀번호는 8자 이상이며 영문과 숫자를 포함해야 합니다. 관리자 권한은 앱이나 API에서 바꿀 수 없고 Supabase 대시보드나 SQL Editor에서만 바꿉니다. 회원은 닉네임만 직접 바꿀 수 있습니다.

기존 아이디 계정은 아이디와 비밀번호를 그대로 사용합니다. 이 계정의 자동 생성 주소는 메일을 받을 수 없으므로, 비밀번호를 잊으면 관리자가 본인 확인 후 Supabase Auth에서 계정 복구를 처리합니다.

## Supabase 배포 설정

1. 기존 프로젝트에는 계정 초대, 저장 이력 관리, 공용 추천 조회 마이그레이션을 적용합니다. 새 프로젝트는 `schema.sql`로 초기화합니다.
2. Authentication의 Email 공급자에서 가입과 **Confirm email**을 켜고, 실제 인증 메일을 보낼 SMTP를 설정합니다. Password 최소 길이는 8자로 올리고, 쓰지 않는 공급자(전화, 소셜, Anonymous sign-ins)는 꺼 둡니다.
3. Authentication의 URL Configuration에 사이트 주소와 콜백을 설정합니다. 운영 콜백은 `https://mff-data-hub.pages.dev/auth/complete`, 로컬 콜백은 `http://127.0.0.1:3700/auth/complete`입니다. 환경마다 사용하는 콜백을 허용 목록에 등록합니다.
4. Authentication의 Email Templates에서 **Confirm signup**과 **Reset password**에 각각 [가입 확인 템플릿](templates/signup-confirmation.html)과 [비밀번호 재설정 템플릿](templates/password-recovery.html)을 적용합니다.

처음 만든 데이터베이스에 관리자가 필요하면 SQL Editor에서 `select account_private.issue_signup_invite('실제-이메일');`로 첫 초대를 발급합니다. 첫 회원이 가입하고 이메일을 인증하면 `admin-access.sql`에서 해당 프로필 아이디로 관리자 권한을 부여합니다.

## 로컬 메일

Supabase CLI와 Mailpit을 사용합니다. `site_url`과 `additional_redirect_urls`가 실제 로컬 웹 주소를 가리키도록 설정합니다.

```toml
[auth]
site_url = "http://127.0.0.1:3700"
additional_redirect_urls = ["http://127.0.0.1:3700/auth/complete"]

[auth.email]
enable_signup = true
enable_confirmations = true

[auth.email.template.confirmation]
subject = "MFF Data Hub 가입 확인"
content_path = "./supabase/templates/signup-confirmation.html"

[auth.email.template.recovery]
subject = "MFF Data Hub 비밀번호 재설정"
content_path = "./supabase/templates/password-recovery.html"
```

개인 설정의 저장 요청은 30일 동안 재시도에 사용할 수 있습니다. 예약 작업은 시간마다 만료된 요청을 최대 10,000건씩 정리합니다. 설정의 최신 값과 공용 발행 기록은 각각의 테이블에서 관리합니다.
