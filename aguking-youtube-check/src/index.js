export default {
  async scheduled(event, env, ctx) {
    console.log("aguking-youtube-check cron 실행됨:", new Date().toISOString());
    // 여기에 실제 작업(새 영상 확인 등)을 넣습니다
  },
};
