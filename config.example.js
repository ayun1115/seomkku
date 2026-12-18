// 섬꾸 AI 연결 설정: 한 곳에 모아 둔 파일이에요. (API 키는 여기에도 절대 넣지 않아요)
// config.example.js 를 config.js 로 복사해서 써요. config.js 는 .gitignore 로 GitHub에 올라가지 않아요.
window.SEOMKKU_CONFIG = {
  // 'auto' : 쓸 수 있는 AI를 차례로 찾아요 (Claude 앱 → 내 컴퓨터 분석 서버(하위 에이전트))
  // 'off'  : AI 연결 안 함. 미리 만들어 둔 건물로 대신 보여 줘요
  aiMode: 'auto',
  // 내 컴퓨터 분석 서버(agent_server.mjs) 주소. 비워 두면 http://(지금 주소):5174
  analyzeServer: '',
};
