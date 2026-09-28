export default {
  async scheduled(event, env, ctx) {
    console.log("aguking-notice cron 실행됨:", new Date().toISOString());
    // 여기에 실제 작업(공지 확인 등)을 넣습니다
  },
};
