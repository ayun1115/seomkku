// 섬꾸 로컬 분석 서버: 웹앱이 보낸 사진을 이 PC의 Claude Code(claude.exe)에게 읽혀서 건물 값을 JSON으로 돌려줘요.
// 실행: node agent_server.mjs   (API 키 없이 내 Claude 로그인으로 동작, 내 PC에서만 열려요)
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const PORT = 5174;
const HOST = process.env.HOST || '127.0.0.1';                                // 폰에서도 쓰려면 HOST=0.0.0.0 으로 켜요 (같은 와이파이의 기기만 접속)
const ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const LAN_ORIGIN = /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):5173$/;
let waiting = 0, lastAnswerAt = 0;                                           // 대기 중인 요청 수 / 마지막으로 에이전트가 답한 시각
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'seomkku-'));          // 사진을 잠깐 두는 폴더 (프로젝트와 분리)
const CLAUDE = process.env.CLAUDE_EXE || findClaude();
const MODE = process.env.MODE || 'claude';                                   // claude(기본): 이 PC의 Claude Code(claude)를 내 로그인으로 바로 실행 · API 키 없음 / queue: 하위 에이전트가 대기열 폴더에서 사진을 받아 분석
const QUEUE = path.join(path.dirname(fileURLToPath(import.meta.url)), '분석대기열');
fs.mkdirSync(QUEUE, { recursive: true });
async function viaQueue(imageBuf, ext, prompt, extras = []) {              // extras: 같은 건물을 다른 방향에서 찍은 사진들 [{buf, ext}]
  const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const img = path.join(QUEUE, id + '.' + ext), req = path.join(QUEUE, id + '.req.json'), res = path.join(QUEUE, id + '.res.json');
  const more = extras.map((x, i) => path.join(QUEUE, `${id}.extra${i + 1}.${x.ext}`));
  fs.writeFileSync(img, imageBuf); extras.forEach((x, i) => fs.writeFileSync(more[i], x.buf));
  if (more.length) prompt += `\n\n[참고 사진] 같은 건물의 다른 외관 사진 ${more.length}장이 더 있어요. Read 도구로 모두 열어서 함께 보세요:\n` + more.join('\n');
  fs.writeFileSync(req + '.tmp', JSON.stringify({ id, image: img, images: [img, ...more], prompt })); fs.renameSync(req + '.tmp', req);
  waiting++;
  try {
    for (let i = 0; i < 310; i++) {                                         // 최대 약 155초 기다려요
      await new Promise(r => setTimeout(r, 500));
      if (fs.existsSync(res)) { const txt = fs.readFileSync(res, 'utf8'); lastAnswerAt = Date.now(); return txt; }
    }
    throw new Error('분석 에이전트가 시간 안에 답하지 않았어요');
  } finally { waiting--; for (const p of [img, req, res, ...more]) fs.rm(p, () => {}); }
}

function findClaude() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'Claude-Data');
  const hits = [];
  const walk = (d, depth) => { if (depth > 5) return; let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, depth + 1); else if (e.name === 'claude.exe') hits.push(p); } };
  walk(base, 0);
  return hits.sort().pop() || 'claude';
}

let busy = 0;
function runClaude(prompt) {
  return new Promise((resolve, reject) => {
    const args = ['-p', prompt, '--allowedTools', 'Read', '--output-format', 'text'];
    const p = spawn(CLAUDE, args, { cwd: WORK, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; const t = setTimeout(() => { p.kill(); reject(new Error('시간 초과(150초)')); }, 150000);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('error', e => { clearTimeout(t); reject(e); });
    p.on('close', code => { clearTimeout(t); code === 0 ? resolve(out) : reject(new Error(((out + ' ' + err).trim() || '종료 코드 ' + code).slice(0, 200))); });
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const ok = ORIGINS.includes(origin) || (HOST !== '127.0.0.1' && LAN_ORIGIN.test(origin || ''));
  const cors = ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' } : {};
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', ...cors }); res.end(JSON.stringify(obj)); };
  if (req.method === 'OPTIONS') return send(ok ? 204 : 403, {});
  if (!ok) return send(403, { error: '허용되지 않은 출처' });
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, mode: MODE, waiting, lastAnswerAgo: lastAnswerAt ? Math.round((Date.now() - lastAnswerAt) / 1000) : null });
  if (req.method === 'POST' && req.url === '/analyze') {
    if (busy >= 2) return send(429, { error: '분석 중인 요청이 많아요' });
    let body = ''; for await (const c of req) { body += c; if (body.length > 14e6) return send(413, { error: '사진이 너무 커요' }); }
    let file;
    try {
      const { image, prompt, extra } = JSON.parse(body);
      const RE = /^data:image\/(jpeg|png);base64,(.+)$/, m = RE.exec(image || ''); if (!m || typeof prompt !== 'string') return send(400, { error: '요청 형식이 달라요' });
      const extras = (Array.isArray(extra) ? extra : []).slice(0, 4).map(x => RE.exec(x || '')).filter(Boolean).map(x => ({ buf: Buffer.from(x[2], 'base64'), ext: x[1] === 'png' ? 'png' : 'jpg' }));
      busy++;
      if (MODE === 'queue') return send(200, { text: await viaQueue(Buffer.from(m[2], 'base64'), m[1] === 'png' ? 'png' : 'jpg', prompt, extras) });
      file = path.join(WORK, crypto.randomBytes(6).toString('hex') + '.' + (m[1] === 'png' ? 'png' : 'jpg'));
      fs.writeFileSync(file, Buffer.from(m[2], 'base64'));
      const files = [file]; extras.forEach((x, i) => { const p = file.replace(/(\.\w+)$/, `_x${i + 1}.${x.ext}`); fs.writeFileSync(p, x.buf); files.push(p); });
      const text = await runClaude(`Read 도구로 이 사진 파일${files.length > 1 ? '들(같은 건물을 여러 방향에서 찍은 사진, 첫 장이 대표)' : ''}을 열어서 보세요:\n${files.join('\n')}\n\n` + prompt + '\n\n파일을 다 본 뒤 위에서 정한 답변 형식 그대로만 출력하세요. 다른 도구는 쓰지 마세요.');
      return send(200, { text });
    } catch (e) { return send(500, { error: String(e.message || e) }); }
    finally { if (file) for (const p of fs.readdirSync(WORK)) if (p.startsWith(path.basename(file).replace(/\.\w+$/, ''))) fs.rm(path.join(WORK, p), () => {}); if (busy > 0) busy--; }
  }
  send(404, { error: 'not found' });
});
server.listen(PORT, HOST, () => console.log(`섬꾸 분석 서버: http://${HOST}:${PORT}  (claude: ${CLAUDE})`));
