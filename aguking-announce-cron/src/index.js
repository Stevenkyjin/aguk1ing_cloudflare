/**
 * Copyright (c) 2026 TheNoir Inc. All rights reserved.
 *
 * [PROPRIETARY & CONFIDENTIAL]
 * 본 소스코드는 TheNoir Inc.의 독점 자산입니다.
 * 저작권자의 명시적 서면 허가 없는 무단 복제, 수정, 배포, 2차적 저작물 작성을 엄격히 금지합니다.
 * Unauthorized copying, modification, or distribution is strictly prohibited.
 */

// aguking-announce-cron (2026.11.04 Ver. 2.4.22)
// 예약 공지 및 크론 발송기 전면 비활성화 (OFF)

export default {
  // 크론 전면 비활성화
  async scheduled(_event, _env, _ctx) {
    console.log("[aguking-announce-cron] 크론이 비활성화(OFF)되어 즉시 종료합니다.");
    return;
  },
  // 상태 확인 엔드포인트
  async fetch(_req, _env, _ctx) {
    return new Response(
      "예약 공지 발송기가 전면 비활성화(OFF)되었습니다.",
      { headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  },
};
