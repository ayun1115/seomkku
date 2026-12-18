# 사진 → 특징값(JSON) 추출 프롬프트

비전 AI(예: Claude)에 사진과 함께 아래 프롬프트를 보냅니다. 응답 JSON을 `index.html`의 입력창에 붙여 넣으면 건물이 만들어집니다.

## 프롬프트

```
이 사진 속 가장 눈에 띄는 대상 하나를 보고, 아래 JSON 형식으로만 답하세요. 설명 문장은 쓰지 마세요.
사람, 얼굴, 상표는 무시하세요.

type은 다음 중 하나입니다.
- "house": 집, 카페, 상점 등 일반 건물
- "lighthouse": 등대, 탑 모양
- "oreum": 산, 오름, 언덕
- "tree": 나무, 귤나무

공통: "name"(한국어 이름 6자 내외, 예 "초록 지붕 돌담집"), "color"(대상의 대표 색, #rrggbb)

type이 house이면 추가:
 "floors": 1~3 정수
 "width": 2~4.5 (가로 크기, 상대값)
 "depth": 2~3.5
 "roof": "gable" | "hip" | "flat"
 "wallColor": "#rrggbb"
 "roofColor": "#rrggbb"
 "wallMaterial": "stone" | "plaster"   (돌담·현무암이면 stone)
 "windows": 1~4 (한 층 정면 창 개수)
 "chimney": true | false
 "panels": true | false          (정면에 타일 같은 장식 패널이 있으면 true)
 "panelColor": "#rrggbb"          (패널 대표 색)
 "doorColor": "#rrggbb"           (문 색)
 "steps": true | false            (문 앞 계단)
 "bigWindow": true | false        (옆면에 큰 창)
 "sideWindows": 0~6               (옆면 작은 창 개수)
 "bushes": true | false           (건물 앞 화단·덤불)
 "wallHeight": 1~3                (벽 높이. 키 큰 건물은 2 이상, 생략하면 층수로 자동)
 "panelStyle": "tile" | "metal"   (패널 종류. 타일 무늬 / 금속판)
 "frontOpening": true | false     (정면이 뚫린 가게 입구)
 "sideFace": "left" | "right"     (사진에서 보이는 옆면이 어느 쪽인지)
 "sideAwning": true | false       (옆면 창에 비스듬한 차양)
 "sideSlab": true | false         (옆으로 튀어나온 콘크리트 처마)
 "sidePipe": true | false         (모서리 세로 배관과 벽등)

type이 lighthouse이면 추가: "height": 3~6, "stripeColor": "#rrggbb"
type이 oreum이면 추가: "height": 1~3, "peakColor": "#rrggbb", "cloud": true | false
type이 tree이면 추가: "height": 1.5~3, "fruit": true | false, "fruitColor": "#rrggbb"
```

## 응답 예시

```json
{
  "type": "house",
  "name": "초록 지붕 돌담집",
  "color": "#3f3f46",
  "floors": 1,
  "width": 3.2,
  "depth": 2.4,
  "roof": "gable",
  "wallColor": "#4b4b52",
  "roofColor": "#3b8f5b",
  "wallMaterial": "stone",
  "windows": 2,
  "chimney": true
}
```

## 서비스에 붙일 때 주의
- 응답은 반드시 코드에서 값 범위를 검사합니다(프로토타입의 `sanitize` 함수 참고). 범위를 벗어나거나 형식이 틀리면 기본값을 씁니다.
- 분류에 실패하면 `type: "house"` 기본 아이템으로 대체합니다.
