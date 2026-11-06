/**
 * Copyright (c) 2026 TheNoir Inc. All rights reserved.
 *
 * [PROPRIETARY & CONFIDENTIAL]
 * 본 소스코드는 TheNoir Inc.의 독점 자산입니다.
 * 저작권자의 명시적 서면 허가 없는 무단 복제, 수정, 배포, 2차적 저작물 작성을 엄격히 금지합니다.
 * Unauthorized copying, modification, or distribution is strictly prohibited.
 */

// aguking-health-monitor (2026.11.04 Ver. 2.4.22)
// 24시간 감시 모니터 전면 비활성화 (OFF)

export default {
  // 1분 주기 크론 전면 비활성화
  async scheduled(_event, _env, _ctx) {
    console.log("[aguking-health-monitor] 모니터링 크론이 비활성화(OFF)되어 즉시 종료합니다.");
    return;
  },
  // 수동 점검 엔드포인트 GET /
  async fetch(_req, _env, _ctx) {
    return new Response(JSON.stringify({ ok: false, message: "24시간 교차 감시 모니터가 전면 비활성화(OFF)되었습니다." }, null, 2), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  },
};
