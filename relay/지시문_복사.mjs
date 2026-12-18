// prompts/system-prompt.md 를 중계 서버 폴더(relay/prompts)로 복사해요. 지시문을 고친 뒤 한 번 돌려 주세요: node relay/지시문_복사.mjs
import fs from 'node:fs';
fs.copyFileSync(new URL('../prompts/system-prompt.md', import.meta.url), new URL('./prompts/system-prompt.md', import.meta.url));
console.log('복사했어요: relay/prompts/system-prompt.md');
