# aguk1ing_cloudflare

아구킹 Cloudflare Workers 모음 저장소입니다. 폴더 이름은 Worker 이름과 같습니다.

| 폴더 | 종류 | 실행 주기 (wrangler.jsonc) | 상태 |
|---|---|---|---|
| `aguking-announce-cron/` | 크론 (`scheduled`) | 매분 (`* * * * *`) | ✅ 핵심 (예약 공지·엑셀 자동 타이머·상태 점검) |
| `aguking-notice/` | 크론 (`scheduled`) | 없음 (`[]`) | ⛔ 비활성 (구 올인원, announce-cron과 중복) |
| `aguking-youtube-check/` | 크론 (`scheduled`) | 없음 (`[]`) | ⛔ 비활성 (YouTube 연동 폐기, Val Town 410) |
| `toonation-listener/` | 요청 수신 (`fetch`) | 없음 | ✅ 핵심 (후원 중계·큐·재전송) |

실행 주기는 각 폴더의 `wrangler.jsonc` → `triggers.crons`에서 바꿀 수 있습니다.

> 주의: 실제 배포 코드는 Cloudflare 대시보드에만 있고 레포 stub과 다를 수 있습니다.
> 동작 계약은 `../Aguking_Stack/WORKERS.md`가 최신입니다.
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
> - 원본 소스 없음. 실배포 코드 = 대시보드 + 루트의 번들 백업(Durable Object 포함).
> - 레포 `toonation-listener/src/index.js`는 플레이스홀더이므로 **절대 배포되면 안 됨**.
>   대시보드 → toonation-listener → Settings → Builds에서 Git 연동을 끊고 수동 배포 유지.
> - 이 폴더에 파일을 추가·수정하면 watch path 빌드가 스텁을 실배포할 수 있으니
>   백업 파일은 루트에만 둔다.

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
