# Future iOS / Expo shell

루트 `npm install`은 웹앱만 안정적으로 굴리기 위해 이 폴더를 설치하지 않습니다.
나중에 iOS까지 확장할 때 이 폴더에서 따로 시작하세요.

```bash
cd apps/mobile
npm install
npm run start
```

추천 로직/타입은 `packages/core`, `packages/types`를 재사용하는 방향입니다.

현재 셸은 Expo Router와 React Native 화면만 사용합니다. 공용 패키지·Supabase·상태 관리·추가 스타일 라이브러리는 실제 기능을 연결할 때 필요한 의존성만 추가합니다.
`npm run typecheck`는 이 폴더의 Expo 타입 설정을 사용하므로 먼저 모바일 의존성을 설치해야 합니다. 루트 검사에는 이 미설치 셸이 포함되지 않습니다.
