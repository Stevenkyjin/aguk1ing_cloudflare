# aguk1ing_cloudflare

아구킹 Cloudflare Workers 모음 저장소입니다. 폴더 이름은 Worker 이름과 같습니다.

| 폴더 | 종류 | 실행 주기 |
|---|---|---|
| `aguking-announce-cron/` | 크론 (`scheduled`) | 매시 정각 |
| `aguking-notice/` | 크론 (`scheduled`) | 매시 정각 |
| `aguking-youtube-check/` | 크론 (`scheduled`) | 매시 정각 |
| `toonation-listener/` | 요청 수신 (`fetch`) | 없음 |

실행 주기는 각 폴더의 `wrangler.jsonc` → `triggers.crons`에서 바꿀 수 있습니다.

## Cloudflare 배포 설정 (Worker마다 Settings → Builds)

| 항목 | 값 |
|---|---|
| Git repository | `aguk1ing_cloudflare` |
| Root directory | 해당 폴더 이름 (예: `aguking-notice`) |
| Deploy command | `npx wrangler deploy` |
| Build watch paths | `해당폴더/*` (선택) |

## 참고

- `wrangler.jsonc`의 `name`은 Cloudflare의 Worker 이름과 정확히 같아야 합니다.
- Secret은 배포해도 유지되고, 일반 변수는 `keep_vars: true`로 유지됩니다.
- KV·D1·R2 같은 바인딩을 쓰게 되면 `wrangler.jsonc`에 적어야 배포 후에도 남습니다.
