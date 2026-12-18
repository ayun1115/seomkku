# 섬꾸 중계 서버 (Vercel)

폰 → (사진 축소본 1~3장 + 메모) → `api/analyze.js` → Gemini → 정해진 형식의 답 → 폰

- 키는 **Vercel 환경 변수 `GEMINI_API_KEY` 에만** 둬요. 이 폴더·저장소 어디에도 적지 않아요.
- 하루 횟수는 Upstash Redis(Vercel 에서 연결하면 `KV_REST_API_URL`, `KV_REST_API_TOKEN` 이 자동으로 들어와요)로 세요: 기기별 10회 · 같은 인터넷 주소별 30회 · 전체 300회 (한국 날짜 기준).
- Vercel 프로젝트 설정: Root Directory = `relay`, Framework = Other. 배포되면 주소는 `https://<프로젝트이름>.vercel.app/api/analyze`.
- 주소창에 그 주소를 직접 열면 `{"ok":true,"gemini":…,"counter":…}` 대신 403 이 나와요 (허용된 사이트에서만 부를 수 있어요). 준비 상태는 앱에서 확인해요.
- 시험: `node relay/test.mjs` (가짜 Gemini·가짜 Upstash). 지시문을 고쳤으면 `node relay/지시문_복사.mjs` 로 복사본을 맞춰요 (`node 검사.mjs` 가 다르면 알려 줘요).
- 앱 쪽 주소 설정: 저장소 루트 `config.example.js` 의 `analyzeEndpoint`.
