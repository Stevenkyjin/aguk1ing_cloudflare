// aguking-health-monitor (2026.10.16 Ver. 1.7.0)
// Val Town /health 직접 점검 (채팅창/Nightbot 비경유, 무해한 직접 헬스체크)

const VAL_TOWN_HEALTH_URL = "https://aguking-stack.val.run/health";
const TIMEOUT_MS = 5000; // 5초 초과 시 실패 판정
const MAX_CONSECUTIVE_FAILS = 3; // 3회 연속 실패 시 경보

let consecutiveFails = 0;
let lastAlertAt = 0;

async function checkHealth(env) {
  const url = env.HEALTH_CHECK_URL || VAL_TOWN_HEALTH_URL;
  const start = Date.now();
  let ok = false;
  let reason = "";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: { "user-agent": "Aguking-HealthMonitor/1.0" },
    });
    clearTimeout(timer);
    const latency = Date.now() - start;

    if (res.ok && latency <= TIMEOUT_MS) {
      ok = true;
    } else {
      reason = `HTTP ${res.status} (${latency}ms)`;
    }
  } catch (err) {
    reason = err.name === "AbortError"
      ? `응답 지연 초과 (>${TIMEOUT_MS}ms)`
      : String(err?.message || err);
  }

  if (ok) {
    if (consecutiveFails >= MAX_CONSECUTIVE_FAILS && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      await sendTelegram(
        env,
        "🟢 <b>Val Town 백엔드 정상 복구</b>\n/health 응답이 다시 안정화되었습니다.",
      ).catch(() => {});
    }
    consecutiveFails = 0;
    return { ok: true, latency: Date.now() - start };
  } else {
    consecutiveFails++;
    console.warn(`[HealthCheck] 실패 (${consecutiveFails}/${MAX_CONSECUTIVE_FAILS}): ${reason}`);

    const now = Date.now();
    if (
      consecutiveFails >= MAX_CONSECUTIVE_FAILS &&
      now - lastAlertAt > 30 * 60 * 1000 &&
      env.TELEGRAM_BOT_TOKEN &&
      env.TELEGRAM_CHAT_ID
    ) {
      lastAlertAt = now;
      await sendTelegram(
        env,
        `🔴 <b>Val Town 응답 지연/장애 감지</b>\n` +
          `• <b>연속 실패:</b> ${consecutiveFails}회\n` +
          `• <b>원인:</b> ${reason}\n` +
          `• <b>안내:</b> 시청자 채팅창에는 노출되지 않으며, 관리자 확인이 필요합니다.`,
      ).catch(() => {});
    }
    return { ok: false, reason, fails: consecutiveFails };
  }
}

async function sendTelegram(env, text) {
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text,
      parse_mode: "HTML",
    }),
  });
}

export default {
  // 1분 크론
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(checkHealth(env));
  },
  // 수동 확인용 GET /
  async fetch(req, env, _ctx) {
    const result = await checkHealth(env);
    return new Response(JSON.stringify(result, null, 2), {
      status: result.ok ? 200 : 503,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  },
};
