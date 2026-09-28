export default {
  async fetch(request, env, ctx) {
    console.log("toonation-listener 요청 받음:", request.method, new URL(request.url).pathname);
    // 여기에 실제 작업(후원 알림 처리 등)을 넣습니다
    return new Response("ok");
  },
};
