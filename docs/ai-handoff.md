# MFF Data Hub AI 인수인계

이 저장소를 받은 AI에게 프로젝트 루트를 작업 폴더로 열고, 작업에 맞는 `SKILL.md`부터 읽게 하면 됩니다. Codex에서는 `$mff-data-hub` 또는 `$mff-data-hub-cli`를, Claude Code에서는 `/mff-data-hub` 또는 `/mff-data-hub-cli`를 호출할 수 있습니다.

| 목적 | 파일 |
| --- | --- |
| 기능 개발, 코드 탐색, 저장 동작 수정 | [mff-data-hub/SKILL.md](../.agents/skills/mff-data-hub/SKILL.md) · [프로젝트 지도](../.agents/skills/mff-data-hub/references/project-map.md) |
| 게임 관련 내용을 실제 게임에서 확인 (소유자 PC 전용) | [인게임 확인](../.agents/skills/mff-data-hub/references/in-game.md) |
| 로컬 실행, 테스트, 데이터 동기화 | [mff-data-hub-cli/SKILL.md](../.agents/skills/mff-data-hub-cli/SKILL.md) |
| Git·Supabase·Cloudflare 운영 반영 | [배포 절차](../.agents/skills/mff-data-hub-cli/references/release.md) |

스킬을 따로 전달할 때는 `.agents/skills/` 아래의 두 폴더를 함께 복사하세요. 각각 `SKILL.md`, `references/`, `agents/openai.yaml`을 포함합니다. 자동 스킬 탐색을 지원하지 않는 AI에는 이 문서와 해당 `SKILL.md` 경로를 알려주면 됩니다.

Claude Code는 `.claude/skills/`에서 스킬을 찾습니다. 이 저장소에서는 `.claude/skills`를 `.agents/skills`로 연결한 로컬 정션으로 두고 Git에서는 제외합니다. 새 체크아웃에서는 [CLAUDE.md](../CLAUDE.md)에 있는 명령으로 정션을 만듭니다. 루트의 `CLAUDE.md`는 이 문서를 가리키는 진입점입니다.

> 프로젝트 루트의 `docs/ai-handoff.md`를 읽고, 이번 작업에 해당하는 스킬과 참조 파일을 적용해줘. 기능이나 명령이 바뀌면 `.agents/skills/`의 원본도 실제 코드에 맞게 갱신하고 관련 테스트를 실행해줘.

개선할 때는 저장소에 있는 스킬을 먼저 수정하고, 설치 사본을 쓰는 환경이라면 수정한 폴더를 그 환경의 스킬 경로에 복사합니다. CLI 명령과 테스트 이름은 [CLI 레지스트리](../scripts/cli/registry.ts), 배포 대상은 [Wrangler 설정](../wrangler.jsonc), DB 변경은 [마이그레이션](../supabase/migrations/)에서 확인합니다. 운영 로그인과 토큰은 제공받은 환경에서 별도로 설정합니다.
