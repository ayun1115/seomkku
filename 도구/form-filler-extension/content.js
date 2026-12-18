/**
 * 설문지.md → 구글폼 자동 입력 (content script)
 * 구글폼 편집 화면(docs.google.com/forms/d/.../edit)에 떠 있는 버튼으로
 * 마크다운 설문지를 읽어 질문·보기를 폼에 하나씩 입력한다.
 */
(() => {
  if (window.__jejuFormFiller) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const TYPE = { paragraph: '1', radio: '2', checkbox: '4' }; // 구글폼 질문 유형 data-value

  /* ───────────── 1. 마크다운 파서 ───────────── */
  // 형식: # 제목 / 설명 / ## 섹션 / **Q1. 질문** / - ① 보기 / (주관식)
  function parseSurvey(md) {
    const survey = { title: '', description: '', items: [] };
    const descLines = [];
    const CHOICE_PREFIX = /^[①-⑳⓪]\s*|^\(?\d{1,2}[.)]\s+/;
    let cur = null;
    let sawFirstSection = false;
    let afterTitle = false;

    const flush = () => {
      if (!cur) return;
      const multi = /복수|최대\s*\d+\s*개|모두\s*선택/.test(cur.title);
      if (cur.open || cur.choices.length === 0) cur.type = 'paragraph';
      else cur.type = multi ? 'checkbox' : 'radio';
      cur.required = cur.type !== 'paragraph';
      survey.items.push(cur);
      cur = null;
    };

    for (const raw of md.replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      let m;
      if ((m = line.match(/^#\s+(.+)/))) {
        survey.title = m[1].trim();
        afterTitle = true;
        continue;
      }
      if ((m = line.match(/^##\s+(.+)/))) {
        flush();
        afterTitle = false;
        // 첫 번째 ## 는 폼의 기본 섹션이므로 새로 만들지 않는다.
        if (!sawFirstSection) { sawFirstSection = true; continue; }
        survey.items.push({ kind: 'section', title: m[1].trim() });
        continue;
      }
      if ((m = line.match(/^\*\*(.+?)\*\*$/))) {
        flush();
        afterTitle = false;
        cur = { kind: 'question', title: m[1].trim(), choices: [], open: false };
        continue;
      }
      if ((m = line.match(/^[-*]\s+(.+)/)) && cur) {
        cur.choices.push(m[1].replace(CHOICE_PREFIX, '').trim());
        continue;
      }
      if (cur && /^\(?\s*주관식\s*\)?$/.test(line)) { cur.open = true; continue; }
      if (afterTitle && !cur) descLines.push(line.replace(/^>\s*/, ''));
    }
    flush();
    survey.description = descLines.join('\n');
    return survey;
  }

  /* ───────────── 2. 구글폼 화면 조작 도구 ───────────── */
  const vis = (e) => e && e.offsetParent !== null;
  const click = (el) => {
    for (const t of ['mousedown', 'mouseup', 'click']) {
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
    }
  };
  // 폼 구조: 섹션 바깥 래퍼가 질문 카드들을 품고 있고, 래퍼와 같은 id를 가진 안쪽 카드가 섹션 제목 카드다.
  // 그래서 [data-item-id] 전체를 세지 않고, 질문 카드와 섹션 제목 카드를 따로 찾는다.
  const questionCards = () => [...document.querySelectorAll('[data-item-id]')]
    .filter((e) => e.querySelector('[role="listbox"][aria-label="질문 유형"]') && !e.querySelector('[data-item-id]'));
  // 섹션 래퍼: 자기와 같은 id의 카드를 안에 품고 있는 요소 (첫 번째 편집칸이 섹션 제목)
  const sectionCards = () => [...document.querySelectorAll('[data-item-id]')].filter((e) => {
    const id = e.getAttribute('data-item-id');
    return id !== '-1' && e.querySelector(`[data-item-id="${id}"]`);
  });
  const items = () => [...questionCards(), ...sectionCards()];
  const editables = (root) => [...root.querySelectorAll('[contenteditable="true"][role="textbox"]')];
  // 폼 제목·설명 칸은 어떤 [data-item-id] 카드에도 속하지 않는 맨 위 두 편집칸이다.
  const formHeadEditables = () => editables(document).filter((e) => !e.closest('[data-item-id]'));

  async function waitFor(fn, ms = 4000, step = 100) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  async function setEditable(el, text) {
    el.focus();
    await sleep(150);
    const sel = getSelection();
    const r = document.createRange();
    r.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(r);
    document.execCommand('insertText', false, text);
    await sleep(150);
    return el.textContent.trim() === text.trim();
  }

  // 입력칸은 다시 그려질 수 있으므로, 값이 들어갈 때까지 매번 새로 찾아서 재시도한다.
  async function setInput(getInput, text) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const inp = typeof getInput === 'function' ? getInput() : getInput;
      if (inp) {
        inp.focus();
        await sleep(250);
        inp.setSelectionRange(0, inp.value.length);
        document.execCommand('insertText', false, text);
        await sleep(300);
        if (inp.value === text) return true;
      }
      await sleep(300);
    }
    return false;
  }

  // kind: 'question' | 'section'. 새로 생긴 카드를 집합 차이로 찾는다.
  async function addAfterLast(buttonLabel, kind) {
    const list = kind === 'section' ? sectionCards : questionCards;
    const before = new Set(list());
    const btn = [...document.querySelectorAll(`[role="button"][aria-label="${buttonLabel}"]`)].find(vis);
    if (!btn) throw new Error(`'${buttonLabel}' 버튼을 찾지 못했습니다. 폼 편집 화면(질문 탭)인지 확인하세요.`);
    click(btn);
    const card = await waitFor(() => list().find((e) => !before.has(e)));
    if (!card) throw new Error(`'${buttonLabel}' 후 새 카드가 생기지 않았습니다.`);
    await sleep(400);
    return card;
  }

  async function setType(card, want) {
    const box = card.querySelector('[role="listbox"][aria-label="질문 유형"]');
    if (!box) throw new Error('질문 유형 선택 상자를 찾지 못했습니다.');
    const current = () => box.querySelector('[role="option"][aria-selected="true"]')?.getAttribute('data-value');
    if (current() === want) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      click(box);
      await sleep(400);
      const opt = [...document.querySelectorAll(`[role="option"][data-value="${want}"]`)].find(vis);
      if (opt) click(opt);
      await sleep(600);
      if (current() === want) return;
    }
    throw new Error('질문 유형을 바꾸지 못했습니다.');
  }

  const cardById = (id) => questionCards().find((e) => e.getAttribute('data-item-id') === id);

  // 다른 카드를 선택했다가 이 카드로 돌아온다(카드가 내부 데이터로 다시 그려지게 만든다).
  async function reselect(id) {
    const mine = cardById(id);
    const other = questionCards().filter((c) => c !== mine).pop();
    const away = other ? editables(other)[0] : formHeadEditables()[0];
    if (away) { away.focus(); away.click(); await sleep(500); }
    const back = cardById(id);
    const t = back && editables(back)[0];
    if (t) { t.focus(); t.click(); await sleep(500); }
  }

  async function commitAndVerify(id, text) {
    for (let i = 0; i < 3; i++) {
      await reselect(id);
      const card = cardById(id);
      const t = card && editables(card)[0];
      if (t && t.textContent.trim() === text) return true;
      if (t) await setEditable(t, text);
    }
    return false;
  }

  /* ───────────── 3. 실제 입력 로직 ───────────── */
  async function fillSurvey(survey, log, cancelled) {
    // 폼 제목·설명
    const [headTitle, headDesc] = formHeadEditables();
    if (survey.title && headTitle) await setEditable(headTitle, survey.title);
    if (survey.description && headDesc) await setEditable(headDesc, survey.description);
    const docTitle = document.querySelector('input[aria-label="문서 제목"]');
    if (docTitle && survey.title && /^(제목 없는 설문지|Untitled form)$/.test(docTitle.value)) {
      await setInput(docTitle, survey.title);
      // 파일 이름(문서 제목)은 Enter/change 이벤트를 줘야 실제로 저장된다.
      for (const type of ['keydown', 'keyup']) {
        docTitle.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      }
      docTitle.dispatchEvent(new Event('change', { bubbles: true }));
      docTitle.dispatchEvent(new FocusEvent('blur'));
      docTitle.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await sleep(500);
    }

    // 맨 처음에 비어 있는 기본 질문이 하나만 있으면 재사용
    let reuse = null;
    const existing = questionCards();
    if (existing.length === 1 && sectionCards().length === 0) {
      const t = editables(existing[0])[0];
      if (t && /^(제목 없는 질문|Untitled Question)?$/.test(t.textContent.trim())) reuse = existing[0];
    }

    let n = 0;
    const total = survey.items.length;
    for (const it of survey.items) {
      if (cancelled()) { log('중단되었습니다.'); return; }
      n++;
      if (it.kind === 'section') {
        log(`(${n}/${total}) 섹션: ${it.title}`);
        const card = await addAfterLast('섹션 추가', 'section');
        const t = editables(card)[0];
        if (t) await setEditable(t, it.title);
        continue;
      }
      log(`(${n}/${total}) ${it.title}`);
      const card = reuse || (await addAfterLast('질문 추가', 'question'));
      reuse = null;
      const title = editables(card)[0];
      if (!title) throw new Error('질문 제목 입력칸을 찾지 못했습니다.');
      await setEditable(title, it.title);

      // 구글폼이 제목을 보고 유형을 바꿀 수 있어서 제목 입력 뒤에 유형을 지정한다.
      await setType(card, TYPE[it.type]);

      if (it.type !== 'paragraph') {
        // 보기 2번째부터 먼저 추가하고, 첫 번째 보기는 맨 마지막에 바꾼다.
        // (먼저 바꾸면 보기를 추가할 때 기본값 '옵션 1'로 되돌아간다.)
        for (const c of it.choices.slice(1)) {
          const add = await waitFor(() => card.querySelector('input[aria-label="옵션 추가"]'));
          if (!add) throw new Error('보기 추가 입력칸을 찾지 못했습니다.');
          add.focus();
          await sleep(150);
          document.execCommand('insertText', false, c);
          await sleep(400);
        }
        // 입력 후 값이 실제로 남았는지 확인하고, 다른 값이 있으면 고쳐 쓴다.
        for (let pass = 0; pass < 3; pass++) {
          const inputs = () => [...card.querySelectorAll('input[aria-label="옵션 값"]')];
          let fixed = false;
          for (let i = 0; i < it.choices.length; i++) {
            const cur = inputs()[i];
            if (cur && cur.value !== it.choices[i]) {
              await setInput(() => inputs()[i], it.choices[i]);
              fixed = true;
            }
          }
          await sleep(300);
          if (!fixed) break;
        }
        const finalVals = [...card.querySelectorAll('input[aria-label="옵션 값"]')].map((e) => e.value);
        if (finalVals.join('|') !== it.choices.join('|')) {
          throw new Error(`보기가 올바르게 입력되지 않았습니다: ${it.title}`);
        }
      }

      const req = card.querySelector('[role="checkbox"][aria-label="필수"]');
      if (req && it.required && req.getAttribute('aria-checked') !== 'true') {
        click(req);
        await sleep(250);
      }

      // 화면에 글자가 보여도 구글폼 내부 데이터에는 반영되지 않는 경우가 있다.
      // 다른 카드를 눌렀다가 돌아오면 카드가 내부 데이터로 다시 그려지므로, 그때 값을 확인한다.
      const ok = await commitAndVerify(card.getAttribute('data-item-id'), it.title);
      if (!ok) throw new Error('질문 제목을 입력하지 못했습니다: ' + it.title);
    }
    log('완료! 입력된 내용을 한 번 훑어보고 [게시]를 눌러 주세요.');
  }

  /* ───────────── 4. 화면 위 패널 ───────────── */
  function mountUi() {
    const css = document.createElement('style');
    css.textContent = `
      #jff-fab{position:fixed;left:16px;bottom:16px;z-index:2147483000;background:#673ab7;color:#fff;
        border:0;border-radius:24px;padding:10px 16px;font:600 14px/1 sans-serif;cursor:pointer;
        box-shadow:0 2px 8px rgba(0,0,0,.3)}
      #jff-panel{position:fixed;left:16px;bottom:64px;z-index:2147483000;width:340px;background:#fff;color:#202124;
        border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,.35);padding:16px;font:14px/1.5 sans-serif;display:none}
      #jff-panel.open{display:block}
      #jff-panel h3{margin:0 0 8px;font-size:16px}
      #jff-drop{border:2px dashed #b39ddb;border-radius:8px;padding:14px;text-align:center;cursor:pointer;color:#5e35b1}
      #jff-drop.over{background:#ede7f6}
      #jff-sum{margin:10px 0;max-height:150px;overflow:auto;font-size:13px;color:#444;white-space:pre-wrap}
      #jff-log{margin:8px 0 0;font-size:12px;color:#1a73e8;min-height:16px;word-break:break-all}
      #jff-panel button.jff-b{margin-right:6px;border:0;border-radius:6px;padding:7px 12px;cursor:pointer;font-size:13px}
      #jff-go{background:#673ab7;color:#fff}#jff-go:disabled{background:#bbb;cursor:default}
      #jff-stop,#jff-x{background:#eee}`;
    document.documentElement.appendChild(css);

    const fab = document.createElement('button');
    fab.id = 'jff-fab';
    fab.textContent = '📄 설문지.md 불러오기';
    const panel = document.createElement('div');
    panel.id = 'jff-panel';
    panel.innerHTML = `
      <h3>설문지.md → 구글폼</h3>
      <div id="jff-drop">설문지.md 파일을 끌어다 놓거나 클릭해서 선택</div>
      <input id="jff-file" type="file" accept=".md,.markdown,.txt" hidden>
      <div id="jff-sum">파일을 선택하면 읽은 내용이 여기에 표시됩니다.</div>
      <button class="jff-b" id="jff-go" disabled>폼에 입력 시작</button>
      <button class="jff-b" id="jff-stop" disabled>중단</button>
      <button class="jff-b" id="jff-x">닫기</button>
      <div id="jff-log"></div>`;
    document.documentElement.append(fab, panel);

    const $ = (s) => panel.querySelector(s);
    let survey = null;
    let stop = false;
    let running = false;
    const log = (m) => { $('#jff-log').textContent = m; };

    const load = async (file) => {
      if (!file) return;
      survey = parseSurvey(await file.text());
      const q = survey.items.filter((i) => i.kind === 'question');
      const s = survey.items.filter((i) => i.kind === 'section');
      $('#jff-sum').textContent =
        `제목: ${survey.title || '(없음)'}\n질문 ${q.length}개 · 추가 섹션 ${s.length}개\n` +
        survey.items.map((i) => (i.kind === 'section'
          ? `── ${i.title}`
          : `• ${i.title} [${{ radio: '객관식', checkbox: '체크박스', paragraph: '장문형' }[i.type]}${i.choices.length ? ' ' + i.choices.length + '개' : ''}]`)).join('\n');
      $('#jff-go').disabled = q.length === 0;
      if (q.length === 0) log('질문을 찾지 못했습니다. **Q1. 질문** 형식인지 확인하세요.');
      else log('');
    };

    fab.onclick = () => panel.classList.toggle('open');
    $('#jff-x').onclick = () => panel.classList.remove('open');
    $('#jff-drop').onclick = () => $('#jff-file').click();
    $('#jff-file').onchange = (e) => load(e.target.files[0]);
    const drop = $('#jff-drop');
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files[0]); };
    $('#jff-stop').onclick = () => { stop = true; };
    $('#jff-go').onclick = async () => {
      if (!survey || running) return;
      const have = questionCards().filter((i) => {
        const t = editables(i)[0];
        return t && t.textContent.trim() && !/^(제목 없는 질문|Untitled Question)$/.test(t.textContent.trim());
      }).length;
      if (have && !confirm(`이 폼에는 이미 항목이 ${have}개 있습니다. 그 뒤에 이어서 추가할까요?`)) return;
      running = true; stop = false;
      $('#jff-go').disabled = true; $('#jff-stop').disabled = false;
      try {
        await fillSurvey(survey, log, () => stop);
      } catch (err) {
        log('오류: ' + err.message);
        console.error('[설문지 자동입력]', err);
      } finally {
        running = false;
        $('#jff-go').disabled = false; $('#jff-stop').disabled = true;
      }
    };
  }

  window.__jejuFormFiller = { parseSurvey, fillSurvey, items };
  if (document.body) mountUi();
  else document.addEventListener('DOMContentLoaded', mountUi);
})();
