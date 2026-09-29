export default {
  // DISABLED: YouTube 연동 폐기 (시간 기준 매일 06시 초기화로 운영).
  // wrangler.jsonc crons=[] 로 스케줄 제거됨. 대시보드 Triggers도 OFF/삭제할 것.
  async scheduled(event, env, ctx) {
    console.log("aguking-youtube-check disabled: no-op", new Date().toISOString());
  },
};
