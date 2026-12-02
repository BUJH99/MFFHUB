# MFF Data Hub

작업을 시작하기 전에 [docs/ai-handoff.md](docs/ai-handoff.md)를 읽고, 이번 작업에 맞는 스킬과 참조 파일을 적용합니다.

- 기능 개발, 코드 탐색, 저장 동작: `/mff-data-hub` ([SKILL.md](.agents/skills/mff-data-hub/SKILL.md))
- 로컬 실행, 테스트, 데이터 동기화, 배포: `/mff-data-hub-cli` ([SKILL.md](.agents/skills/mff-data-hub-cli/SKILL.md))

스킬 원본은 `.agents/skills/`입니다. `.claude/skills`는 그 폴더로 연결된 로컬 정션이므로 따로 복사하거나 커밋하지 않습니다. 정션이 없는 체크아웃에서는 저장소 루트에서 아래 명령으로 다시 만듭니다.

```powershell
New-Item -ItemType Directory -Force .claude | Out-Null; New-Item -ItemType Junction -Path .claude\skills -Target (Resolve-Path .agents\skills)
```

기능이나 명령이 바뀌면 `.agents/skills/`의 스킬도 실제 코드에 맞게 갱신하고 관련 테스트(`npm run hub -- test <alias>`)를 실행합니다.
