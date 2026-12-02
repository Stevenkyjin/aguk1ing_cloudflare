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
> - 배포 전 활성 버전의 모듈과 기준 커밋을 같은 esbuild 옵션으로 비교하고, 기존 Durable Object 및 변수 바인딩을 확인한 뒤 수동 배포합니다.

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

## 후원 전송과 장부 대조

`STACK_API_URL`은 Vercel의 HTTPS `/api/donation` 주소입니다. 후원 전용 `DONATION_API_SECRET`을 두 서비스에 같은 값으로 설정합니다. Worker는 `x-donation-key` 헤더를 사용합니다. 관리 화면용 `CONTROL_SECRET`은 별도이며, 비어 있어도 자동 중계와 공개 상태 조회는 동작합니다.

후원을 수신하려면 **Workers & Pages → toonation-listener → Settings → Variables and Secrets**에서 해당 방송의 투네이션 알림창 주소를 `ALERTBOX_URL`이라는 Secret으로 등록합니다. 공개 상태에서 `connected`는 수신 연결, `pending`과 `dead`는 이미 수신한 건의 보관 상태입니다. 연결이 끊겨 있던 기간에는 투네이션 원본 후원 내역과 장부를 대조합니다. 주소를 등록한 뒤에는 `connected`와 `connectedAt`을 확인합니다. 수동 정지 또는 최초 시작 상태라면 운영자가 관리 키를 지정한 뒤 관리 화면에서 시작합니다.

정상 실행 중인 중계기는 대기·검토 목록의 원래 ID를 `POST /api/donation/receipts`에서 50개씩 읽습니다. 장부 조회에 실패하면 큐를 그대로 보관합니다. 처리된 건은 건너뛰고, 미처리임을 확인한 7일 이내 대기·인증 거절 건만 원래 ID로 전달합니다. 오래된 건, 장부 처리 중인 건, 영구 오류는 검토 대상으로 남깁니다. 수동 정지 상태에서는 전송을 중단합니다.

| 공개 상태 항목 | 의미 |
| --- | --- |
| `pending`, `oldestPendingAt` | 전송 대기 건수와 가장 오래된 최초 수신 시각 |
| `dead` | 장부와 별도로 확인이 필요한 보관 건수 |
| `deliveryAuthBlocked` | 전용 키 미설정 또는 인증 거절 |
| `reconciliation` | 마지막 대조 시각과 조회·처리 완료·보류·전송 대상·검토 건수. 전송 대상 수는 처리 완료 수와 별도로 집계합니다. |

운영 상태 확인은 일반 `GET /health`를 사용합니다. 원래 ID, 후원자명, 메시지, 키는 공개 상태 응답에 포함하지 않습니다. 운영 대기열을 비우기 전에 실제 후원 장부를 먼저 대조합니다.

배포 전환 중 이전 Durable Object가 상태 조회를 처리하면 대기·검토 건수와 연결 상태를 먼저 표시합니다. 새 버전의 인증 상태나 대조 기록을 아직 확인할 수 없으면 해당 값은 `null`입니다. `null`은 0건과 구분합니다.
