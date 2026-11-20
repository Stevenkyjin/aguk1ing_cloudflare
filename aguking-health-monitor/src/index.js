/**
 * Copyright (c) 2026 Stevenkyjin. All rights reserved.
 *
 * [PROPRIETARY & CONFIDENTIAL]
 * 본 소스코드는 Stevenkyjin의 독점 자산입니다.
 * 저작권자의 명시적 서면 허가 없는 무단 복제, 수정, 배포, 2차적 저작물 작성을 엄격히 금지합니다.
 * Unauthorized copying, modification, or distribution is strictly prohibited.
 */

// aguking-health-monitor (2026.11.14 Ver. 2.4.25)
// Vercel 백엔드(https://agu.thenoir.dev), 투네이션 중계기, 예약 공지 크론 24시간 삼각 교차 감시 모니터

const BACKEND_HEALTH_URL = "https://agu.thenoir.dev/health";
const DEFAULT_TOONATION_URL = "https://toonation-listener.qscesz0102.workers.dev/health";
const DEFAULT_CRON_URL = "https://aguking-announce-cron.qscesz0102.workers.dev/";

const TIMEOUT_MS = 5000;
const MAX_CONSECUTIVE_FAILS = 3; // 3회 연속 실패 시 경보
const ALERT_COOLDOWN_MS = 30 * 60 * 1000; // 재경보 간격 30분

// 서비스별 연속 실패 및 알림 상태 추적
const state = {
  valTown: { fails: 0, lastAlert: 0, name: "Vercel 백엔드" },
  toonation: { fails: 0, lastAlert: 0, name: "투네이션 중계기" },
  cron: { fails: 0, lastAlert: 0, name: "1분 크론 발송기" },
};

function kstTime() {
  const d = new Date(Date.now() + 9 * 3600000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${mm}.${dd} ${hh}:${mi} KST`;
}

async function probeTarget(fetcher, url, options = {}) {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const doFetch = fetcher && typeof fetcher.fetch === "function"
      ? (u, init) => fetcher.fetch(u, init)
      : (u, init) => fetch(u, init);
    const res = await doFetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: { "user-agent": "Aguking-HealthWatchdog/2.4.25", ...(options.headers || {}) },
    });
    clearTimeout(timer);
    const latency = Date.now() - start;

    if (!res.ok) {
      return { ok: false, latency, reason: `HTTP ${res.status}` };
    }

    if (options.isJson) {
      const data = await res.json().catch(() => null);
      if (!data) return { ok: false, latency, reason: "JSON 해석 실패" };
      if (options.validate && !options.validate(data)) {
        return {
          ok: false,
          latency,
          data,
          reason: options.validateReason ? options.validateReason(data) : "검증 조건 미달",
        };
      }
      return { ok: true, latency, data };
    }

    return { ok: true, latency };
  } catch (err) {
    const latency = Date.now() - start;
    const reason = err.name === "AbortError"
      ? `응답 지연 초과 (>${TIMEOUT_MS}ms)`
      : String(err?.message || err);
    return { ok: false, latency, reason };
  }
}

async function sendTelegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
    });
  } catch (err) {
    console.error("텔레그램 전송 실패:", String(err));
  }
}

async function handleServiceResult(env, key, result) {
  const s = state[key];
  if (!s) return;

  if (result.ok) {
    if (s.fails >= MAX_CONSECUTIVE_FAILS) {
      await sendTelegram(
        env,
        `🟢 <b>[정상 복구] ${s.name} 정상화</b>\n` +
        `🕒 ${kstTime()} │ 24시간 교차 감시망\n\n` +
        `서비스 응답이 정상화되었습니다. (응답 속도: ${result.latency}ms)`,
      );
    }
    s.fails = 0;
  } else {
    s.fails++;
    console.warn(`[HealthWatchdog] ${s.name} 실패 (${s.fails}/${MAX_CONSECUTIVE_FAILS}): ${result.reason}`);
    const now = Date.now();
    if (s.fails >= MAX_CONSECUTIVE_FAILS && now - s.lastAlert > ALERT_COOLDOWN_MS) {
      s.lastAlert = now;
      await sendTelegram(
        env,
        `🔴 <b>[긴급] ${s.name} 장애/지연 감지</b>\n` +
        `🕒 ${kstTime()} │ 24시간 교차 감시망\n\n` +
        `• <b>연속 실패:</b> ${s.fails}회\n` +
        `• <b>원인:</b> ${result.reason}\n` +
        `• <b>응답 시간:</b> ${result.latency}ms\n\n` +
        `👉 <b>조치 안내:</b> 외부 감시 워커에서 이상을 감지했습니다. /diag 로 전체 점검을 실행해 주세요.`,
      );
    }
  }
}

async function checkAllServices(env) {
  const backendUrl = env.HEALTH_CHECK_URL || BACKEND_HEALTH_URL;
  const toonationUrl = env.TOONATION_HEALTH_URL || DEFAULT_TOONATION_URL;
  const cronUrl = env.CRON_HEALTH_URL || DEFAULT_CRON_URL;

  const [backendRes, toonRes, cronRes] = await Promise.all([
    probeTarget(null, backendUrl, {
      isJson: true,
      validate: (data) => data.ok === true,
      validateReason: () => "백엔드 상태 비정상",
    }),
    probeTarget(env.TOONATION_LISTENER, toonationUrl, {
      isJson: true,
      validate: (d) => d && d.connected === true,
      validateReason: (d) => d && !d.connected ? "웹소켓 연결 끊김" : "비정상 응답",
    }),
    probeTarget(env.ANNOUNCE_CRON, cronUrl),
  ]);

  await Promise.all([
    handleServiceResult(env, "valTown", backendRes),
    handleServiceResult(env, "toonation", toonRes),
    handleServiceResult(env, "cron", cronRes),
  ]);

  const allOk = backendRes.ok && toonRes.ok && cronRes.ok;
  return {
    ok: allOk,
    timestamp: new Date().toISOString(),
    kstTime: kstTime(),
    services: {
      backend: backendRes,
      toonation: toonRes,
      cron: cronRes,
    },
  };
}

export default {
  // 1분 주기 크론 실행
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(checkAllServices(env));
  },
  // 수동 점검 엔드포인트 GET /
  async fetch(req, env, _ctx) {
    const report = await checkAllServices(env);
    return new Response(JSON.stringify(report, null, 2), {
      status: report.ok ? 200 : 503,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  },
};
