/**
 * Copyright (c) 2026 Stevenkyjin. All rights reserved.
 *
 * [PROPRIETARY & CONFIDENTIAL]
 * 본 소스코드는 Stevenkyjin의 독점 자산입니다.
 * 저작권자의 명시적 서면 허가 없는 무단 복제, 수정, 배포, 2차적 저작물 작성을 엄격히 금지합니다.
 * Unauthorized copying, modification, or distribution is strictly prohibited.
 */

// aguking-announce-cron 실코드 (2026.10.16 Ver. 1.7.0 반영).
// 출처: Aguking_Stack/cf-worker.example.js (동일 내용).
// Val Town 크론은 매일 06시 초기화(cron.ts) 하나뿐이라, 예약 공지·엑셀 자동 타이머·
// 상태 점검은 이 워커가 1분마다 POST /admin/announcement-run-due 를 호출하는 방식으로 돈다.
// (받는 쪽: main.ts → handleAnnouncementRunDue → processDueAnnouncements + syncExcelTimer)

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

// 길이·내용과 상관없이 같은 시간에 비교한다. (키를 한 글자씩 맞혀 보는 시간 차 공격 방지)
function timingSafeEqual(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export default {
  // 1분 크론. throw하면 Workers가 재시도·알림하므로 조용히 넘기지 않는다.
  async scheduled(_event, env, _ctx) {
    console.log("run-due ok:", await callRunDue(env));
  },
  // 상태 확인·직접 실행 (1.3.0+)
  //   상태 확인:  GET /
  //   직접 실행:  POST / (헤더 x-announcement-key: <ANNOUNCEMENT_CRON_SECRET>)
  async fetch(req, env, _ctx) {
    if (req.method === "GET") {
      return new Response(
        "예약 공지 발송기가 동작 중입니다. 직접 실행하려면 POST 요청에 x-announcement-key 헤더를 붙이세요.",
        { headers: { "content-type": "text/plain; charset=utf-8" } },
      );
    }
    if (req.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, POST" } });
    }
    const key = req.headers.get("x-announcement-key") || "";
    const secret = env.ANNOUNCEMENT_CRON_SECRET || "";
    if (!secret || !key || !timingSafeEqual(key, secret)) return new Response("Forbidden", { status: 403 });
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

