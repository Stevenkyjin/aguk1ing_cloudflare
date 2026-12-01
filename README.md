# aguk1ing_cloudflare

아구킹 Cloudflare Workers 모음 저장소입니다. 폴더 이름은 Worker 이름과 같습니다.

| 폴더 | 종류 | 실행 주기 (wrangler.jsonc) | 상태 |
|---|---|---|---|
| `aguking-announce-cron/` | 크론 (`scheduled`) | 매분 (`* * * * *`) | ✅ 핵심 (예약 공지·엑셀 자동 타이머·상태 점검) |
| `aguking-health-monitor/` | 크론 (`scheduled`) | 매분 (`* * * * *`) | 서비스 교차 상태 점검 |
| `toonation-listener/` | 요청 수신 (`fetch`) | 없음 | ✅ 핵심 (후원 중계·큐·재전송) |

실행 주기는 각 폴더의 `wrangler.jsonc` → `triggers.crons`에서 바꿀 수 있습니다.

> 주의: 저장소 소스와 Cloudflare의 현재 실배포 코드가 같은지는 별도 확인이 필요합니다.
> 동작 계약은 `../aguk1ing/WORKERS.md`를 참고합니다.
> 비활성 2개(`aguking-notice`, `aguking-youtube-check`)는 대시보드에서도
> Triggers를 끄거나 Worker를 삭제해야 합니다. 켜져 있으면 분당 2회 중복 호출로
> `countWorker()` 추정치가 2배로 뻥튀기됩니다.
>
> ## ⚠️ 2026-09-29 사고 기록 (스텁 자동배포)
>
> - GitHub에 스텁(`console.log`뿐인 placeholder)이 푸시되면서 Builds가 실배포를
>   스텁으로 덮어씀. `aguking-announce-cron` 실배포가 스텁이 되어 예약 공지·엑셀
>   자동 타이머·상태 점검이 멈춤. `src/index.js`에 실코드로 복구함.
> - 교훈: **대시보드에만 있는 실코드를 레포에 넣기 전에는 절대 푸시하지 않는다.**
>   `toonation-listener` 실코드는 대시보드에만 있어서 번들 백업을
>   `toonation-listener-PROD-BACKUP-2026-09-29.bundle.js`(레포 루트, watch 경로 밖)에
>   보관한다. 원본 소스가 없으므로 이 워커는 **수동 배포만** 할 것.
>
> ## toonation-listener 취급 주의
>
> - 현재 `toonation-listener/src/index.js`에는 Durable Object와 관리 화면을 포함한 코드가 있습니다.
> - 루트의 2026-09-29 번들은 당시 운영본 백업으로 보존합니다. 이번 수정 대상으로 사용하지 않았습니다.
> - 현재 실배포본과의 일치 여부는 검증하지 않았습니다. Git 자동 배포 대신 수동 검토·배포를 유지하세요.

## Cloudflare 배포 설정 (Worker마다 Settings → Builds)

| 항목 | 값 |
|---|---|
| Git repository | `aguk1ing_cloudflare` |
| Root directory | 해당 폴더 이름 (예: `aguking-announce-cron`) |
| Deploy command | `npx wrangler deploy` |
| Build watch paths | `해당폴더/*` (선택) |

## 참고

- `wrangler.jsonc`의 `name`은 Cloudflare의 Worker 이름과 정확히 같아야 합니다.
- Secret은 배포해도 유지되고, 일반 변수는 `keep_vars: true`로 유지됩니다.
- KV·D1·R2 같은 바인딩을 쓰게 되면 `wrangler.jsonc`에 적어야 배포 후에도 남습니다.

## 중계 관리 키 교체

`toonation-listener`의 `CONTROL_SECRET`은 중계 관리 화면과 운영 명령에서 사용합니다. 새 값을 운영 비밀번호 관리자에 저장한 뒤 Cloudflare의 해당 Worker 설정에서 같은 이름의 Secret을 갱신하고, 관리 화면에 새 키를 입력하세요. 자동 상태 점검은 공개 상태 조회를 사용합니다.

## 로컬 보안 회귀 테스트

Node.js 24 이상에서 `node --test --test-isolation=none tests/*.test.mjs`를 실행합니다. 실제 외부 요청은 보내지 않습니다.

`GET /health`는 조회만 수행합니다. `restart=1`, `clear-error=1` 쿼리는 상태를 변경하지 않습니다. 재시작은 `POST /restart`, 오류 삭제는 `POST /clear-error`이며 `x-control-key` 인증이 필요합니다. `/start`, `/stop`, `/clear-pending` 등 관리 변경도 POST만 허용합니다.
