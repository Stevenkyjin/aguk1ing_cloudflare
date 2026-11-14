/**
 * Copyright (c) 2026 Stevenkyjin. All rights reserved.
 *
 * [PROPRIETARY & CONFIDENTIAL]
 * 본 소스코드는 Stevenkyjin의 독점 자산입니다.
 * 저작권자의 명시적 서면 허가 없는 무단 복제, 수정, 배포, 2차적 저작물 작성을 엄격히 금지합니다.
 * Unauthorized copying, modification, or distribution is strictly prohibited.
 */

// aguking-announce-cron (2026.11.14 Ver. 2.4.25)
// Vercel 백엔드(https://agu.thenoir.dev)로 1분마다 POST /admin/announcement-run-due 호출.
// (받는 쪽: main.ts → handleAnnouncementRunDue → processDueAnnouncements + syncExcelTimer)

const RUN_DUE_PATH = "/admin/announcement-run-due";

async function callRunDue(env) {
  const base = (env.STACK_URL || "https://agu.thenoir.dev").replace(/\/+$/, "");
  const res = await fetch(base + RUN_DUE_PATH, {
    method: "POST",
    headers: { "x-announcement-key": env.ANNOUNCEMENT_CRON_SECRET || "" },
  });
  const body = await res.text().catch(() => "");
  if (!res.ok) throw new Error(`run-due HTTP ${res.status}: ${body.slice(0, 200)}`);
  return body.slice(0, 200);
}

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
  // 상태 확인·직접 실행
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
