export default {
  // DISABLED: 구 올인원 크론 (announce-cron + Val Town cron.ts와 중복).
  // wrangler.jsonc crons=[] 로 스케줄 제거됨. 대시보드 Triggers도 OFF/삭제할 것.
  // 실수로 스케줄이 다시 붙어도 Val Town 쪽 lease/dedupe로 이중실행은 막히지만
  // countWorker() 2배 뻥튀기·분당 2회 낭비가 발생하므로 여기서 아무 작업도 하지 않는다.
  async scheduled(event, env, ctx) {
    console.log("aguking-notice disabled: no-op", new Date().toISOString());
  },
};
