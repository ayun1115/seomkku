# 공개 주소(GitHub Pages) 체험판 만들기: python build_pages.py → play 폴더 → 올리면 https://ayun1115.github.io/seomkku/play/
# 섬 화면 + 기록 화면(체험판: 사진을 보는 AI 대신 미리 만들어 둔 AI 건물로) + 건물 파일
import os, re, sys, json, shutil
R = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(R, 'play')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0'
rd = lambda p: open(os.path.join(R, p), encoding='utf8').read()
wr = lambda p, s: open(os.path.join(W, p), 'w', encoding='utf8').write(s)
isl = rd('island.html').replace('./node_modules/three', CDN)
isl, n = re.subn(r"natLoaded = await loadNature\('\./에셋/자연팩/'\);", "natLoaded = 0; /* 공개 주소: 자연 팩은 불러오지 않아요 */", isl)
if n != 1: sys.exit('loadNature 줄을 못 찾음')
isl = isl.replace('"index.html"', '"record.html"').replace("'index.html'", "'record.html'").replace('href="island.html"', 'href="index.html"')
wr('index.html', isl)
rec = rd('index.html').replace('./node_modules/three', CDN).replace('href="island.html"', 'href="index.html"')
if 'island.html' in rec: sys.exit('기록 화면: island.html 링크가 남음')
rec, n = re.subn(r'(<script type="importmap">)', r'<script>window.__TRIAL = true;</script>\n\1', rec, count=1)
if n != 1: sys.exit('importmap 을 못 찾음')
wr('record.html', rec)
for f in ('buildings.js', 'character.js', 'touch_camera.js', 'photo_store.js'): wr(f, rd(f))
os.makedirs(os.path.join(W, 'prompts'), exist_ok=True); wr('prompts/system-prompt.md', rd('prompts/system-prompt.md')); wr('config.js', rd('config.example.js'))   # 지시문·설정 (키 없음)
wr('sandbox_worker.js', rd('sandbox_worker.js').replace('./node_modules/three', CDN))   # AI 코드는 이 작업자에서만 실행 (키 보호)
# 휴대폰 앱(홈 화면 설치): 아이콘·manifest·서비스 워커를 넣고, 두 화면 머리에 연결해요
for f in os.listdir(os.path.join(R, '앱')): shutil.copy(os.path.join(R, '앱', f), os.path.join(W, f))
APP = ('<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#b8e8f0">'
       '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">'
       '<meta name="apple-mobile-web-app-title" content="섬꾸"><link rel="apple-touch-icon" href="icon-180.png">'
       "<script>if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js'));</script>")
for f in ('index.html', 'record.html'):
    t = open(os.path.join(W, f), encoding='utf8').read()
    if '</head>' not in t: sys.exit(f + ': </head> 없음')
    open(os.path.join(W, f), 'w', encoding='utf8').write(t.replace('</head>', APP + '\n</head>', 1))
# 체험판 건물: 시연 섬과 체험판_건물.json 에 있는, Claude가 사진을 보고 만든 건물 코드 (이름과 코드만, 사진·메모는 넣지 않아요)
d = json.loads(rd('presentation/app/demo.json')); C = d.get('codes') or []; out, seen = [], set(); GEN = ['돌담 책방 카페', '바닷가 돌집', '오름 아래 집', '제주 건물']
for u in d['users'].values():
    for t in list(u.get('tiles', {}).values()) + list(u.get('items', [])):
        o = t.get('opts') or {}; c = o.get('code'); c = C[c] if isinstance(c, int) and c < len(C) else c
        if isinstance(c, str) and c not in seen: seen.add(c); out.append({'name': GEN[min(len(out), 3)], 'code': c})   # 실제 장소 이름 대신 일반 이름
for b in json.loads(rd('체험판_건물.json')):                       # 시험할 때 만든 건물 3개 (이름은 일반 이름으로)
    if b['code'] not in seen: seen.add(b['code']); out.append(b)
if len(out) < 5: sys.exit('체험판 건물이 너무 적음')
wr('trial_buildings.json', json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('ok', len(out), '개 건물 ·', {f: os.path.getsize(os.path.join(W, f)) for f in sorted(os.listdir(W))})
