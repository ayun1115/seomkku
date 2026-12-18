// 섬꾸 AI 연결 설정: 한 곳에 모아 둔 파일이에요. (API 키는 여기에도 절대 넣지 않아요)
// config.example.js 를 config.js 로 복사해서 써요. config.js 는 .gitignore 로 GitHub에 올라가지 않아요.
window.SEOMKKU_CONFIG = {
  // 'auto' : 쓸 수 있는 AI를 차례로 찾아요 (Claude 앱 → 내 컴퓨터 분석 서버(하위 에이전트))
  // 'off'  : AI 연결 안 함. 미리 만들어 둔 건물로 대신 보여 줘요
  aiMode: 'auto',
  // 내 컴퓨터 분석 서버(agent_server.mjs) 주소. 비워 두면 http://(지금 주소):5174
  analyzeServer: '',
  // 중계 서버(Vercel) 주소: 폰에서 PC 없이 내 사진을 건물로 만들어요. 예) 'https://seomkku-relay.vercel.app/api/analyze'
  // (주소는 비밀이 아니에요. Gemini 키는 Vercel 환경 변수에만 있고 여기에는 절대 넣지 않아요.) 비워 두면 중계 서버를 쓰지 않아요
  analyzeEndpoint: 'https://seomkku-relay.vercel.app/api/analyze',
};
