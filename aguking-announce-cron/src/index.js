// aguking-announce-cron 실코드 (2026-09-29 복구).
// 출처: Aguking_Stack/cf-worker.example.js (동일 내용).
// 어제 GitHub 푸시가 스텁을 실배포해서 예약 공지가 멈춘 상태 → 이 실코드로 복구한다.
// Val Town 크론은 매일 06시 초기화(cron.ts) 하나뿐이라, 예약 공지·엑셀 자동 타이머·
// 상태 점검은 이 워커가 1분마다 POST /admin/announcement-run-due 를 호출하는 방식으로 돈다.
// (받는 쪽: main.ts → handleAnnouncementRunDue → processDueAnnouncements + syncExcelTimer)
//
// wrangler.jsonc:
//   name = "aguking-announce-cron"
//   main = "src/index.js"
//   compatibility_date = "2026-09-01"
//   [triggers]
//   crons = ["* * * * *"]
//
// 시크릿 (Val Town의 ANNOUNCEMENT_CRON_SECRET 과 같은 값):
//   wrangler secret put ANNOUNCEMENT_CRON_SECRET  (대시보드에 이미 있음, keep_vars 유지)
// 그 외 vars:
//   STACK_URL = "https://aguking-stack.val.run"  (wrangler.jsonc [vars] 또는 대시보드)

const RUN_DUE_PATH = "/admin/announcement-run-due";

async function callRunDue(env) {
  const base = (env.STACK_URL || "https://aguking-stack.val.run").replace(/\/+$/, "");
  const res = await fetch(base + RUN_DUE_PATH, {
    method: "POST",
    headers: { "x-announcement-key": env.ANNOUNCEMENT_CRON_SECRET || "" },
  });
  const body = await res.text().catch(() => "");
  // 403 = 키 불일치(양쪽 시크릿 확인), 405 = GET으로 호출함(POST 확인).
  if (!res.ok) throw new Error(`run-due HTTP ${res.status}: ${body.slice(0, 200)}`);
  return body.slice(0, 200);
}

export default {
  // 1분 크론. throw하면 Workers가 재시도·알림하므로 조용히 넘기지 않는다.
  async scheduled(_event, env, _ctx) {
    console.log("run-due ok:", await callRunDue(env));
  },
  // 직접 실행·상태 확인용. 키가 틀리면 403, 맞으면 run-due를 한 번 실행한다.
  //   상태 확인:  GET /
  //   직접 실행:  GET /?key=<ANNOUNCEMENT_CRON_SECRET>
  async fetch(req, env, _ctx) {
    const url = new URL(req.url);
    const key = url.searchParams.get("key") || "";
    if (!key) {
      return new Response(
        "예약 공지 발송기가 동작 중입니다. 직접 실행하려면 ?key=<ANNOUNCEMENT_CRON_SECRET> 를 붙이세요.",
        { headers: { "content-type": "text/plain; charset=utf-8" } },
      );
    }
    const secret = env.ANNOUNCEMENT_CRON_SECRET || "";
    if (!secret || key !== secret) return new Response("Forbidden", { status: 403 });
    try {
      const result = await callRunDue(env);
      return new Response(`run-due ok: ${result}`, {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    } catch (err) {
      return new Response(String(err).slice(0, 300), { status: 502 });
    }
  },
};
