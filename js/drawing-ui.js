// js/drawing-ui.js — 10 図面: 取り込み（写真・画像・PDF の1ページ目）→ 施工する所ごとの図面（天井・壁・床。同じ間取り図の上に別々に。何枚でも足せる）を選んで範囲を描く（四角・多角形・線・文字）→ 下書き保存／PDFを作る → 共有
//   図面ごとに番号・一覧・合計を持つ（PDF は 1 枚で 1 ページ）。図面の定義と印の持ち方は DrawingLogic.sheets / pack
// 見た目は部位ごと（床 = 薄い塗り・天井 = 斜線・壁 = ふちの太い線）。範囲と線には番号が付き、図の下の一覧と同じ番号。描いたらすぐ材料・数量を聞く。図面ごとの合計を下に出す。
// 図は <img>、印は重ねた <svg>（viewBox = 図の px。点は 0〜1 の割合で drawings.marks に1.5秒で自動保存）。元の図はそのまま（drawings.image_path）。
// 写真の拡大・移動は @panzoom/panzoom（「写真を拡大」のときだけ bind。「描く」のときは destroy して pointer events で描く）。印を動かす・形を変えるのは道具「動かす」。規則は DrawingLogic。
const DrawingUi = (() => {
  const DL = DrawingLogic;
  const SAVE_MS = 1500, UNDO_MAX = 20, DRAG_PX = 6, MAX_EDGE = 1600, QUALITY = 0.8; // 無料枠に収める（今まで 2048・0.9）
  const NS = 'http://www.w3.org/2000/svg';
  const TOOLS = { rect: '四角', poly: '多角形', line: '線', text: '文字', move: '動かす' };
  const HINT = {
    rect: '図の上をドラッグすると四角を描きます。印を押すと材料・数量・ほかの図面へ移す・削除。',
    poly: '角を順に押して、最後に「閉じる」。範囲の上からも描けます（範囲を直すときは「四角」にして押す）。',
    line: '壁などに沿って点を順に押して、最後に「線を終える」。',
    text: '文字を置く所を押してください。文字を押すと直す・削除。',
    move: '印を押して選び、そのままドラッグで動かします。角の丸をドラッグすると形が変わります。もう一度押すと材料・数量・ほかの図面へ移す・削除。',
    zoom: '二本指で写真を拡大・移動（パソコンはホイールとドラッグ）。描くときは「描く」に戻します。'
  };
  let st = null; // { row, caseRow, sheets（図面の定義）, sheet（今の図面の id。無ければ null）, marks（全部の図面の印。どれも sheet を持つ）, hist, part, tool, mode, poly, drag, sel, imgW, imgH, pz, timer, saving, dirty, savedAt, err }

  async function create(caseRow) {
    const { data, error } = await sb.from('drawings').insert({ case_id: caseRow.id, marks: [] }).select().single();
    if (error) throw error;
    return data;
  }

  /* ---------- 保存（notice-ui と同じ形） ---------- */
  function setSub() {
    if (!st) return;
    const t = SaveGuard.label(st);
    $('dw-sub').textContent = [CaseLogic.placeName(st.caseRow), t].filter(Boolean).join(' ・ ');
    $('dw-sub').classList.toggle('err', !!st.err);
  }
  function changed() {
    if (!st) return;
    st.dirty = true;
    clearTimeout(st.timer);
    st.timer = setTimeout(() => { saveNow().catch(() => {}); }, SAVE_MS);
  }
  async function saveNow(extra) {
    if (!st) return;
    const s = st;
    clearTimeout(s.timer);
    if (extra) Object.assign(s.row, extra);
    while (s.saving) await s.saving.catch(() => {}); // 保存の途中なら終わるのを待つ（PDF が新しい印を読むように）
    if (!s.dirty && !extra) return;
    s.dirty = false;
    s.saving = SaveGuard.update('drawings', s.row, { marks: DL.pack(s.sheets, s.marks), image_path: s.row.image_path });
    setSub();
    try {
      await s.saving;
      s.err = '';
      const n = new Date();
      s.savedAt = n.getHours() + ':' + String(n.getMinutes()).padStart(2, '0');
    } catch (e) {
      s.dirty = true;
      s.err = errText(e);
      SaveGuard.ask(e, s);
      throw e;
    } finally {
      s.saving = null;
      setSub();
    }
  }
  App.onLeave(async () => {
    if (!st) return;
    setMode('draw');
    if (st.dirty || st.saving) { try { await saveNow(); } catch (e) { toast('図面を保存できませんでした: ' + errText(e)); } }
  });

  // 印を変える前に呼ぶ（元に戻すは20回まで）
  function edit(fn) {
    st.hist.push(snapshot());
    if (st.hist.length > UNDO_MAX) st.hist.shift();
    fn();
    settle();
    renderSheets();
    renderMarks();
    changed();
  }
  /* ---------- 図面（施工する所ごとの 1 枚） ---------- */
  const cur = () => (st && st.sheets.find(d => d.id === st.sheet)) || null;
  // 「一つ戻す」の控え: 図面の定義と印をまとめて（図面を消して戻した時に、図面と名前も戻る）
  const snapshot = () => JSON.stringify(DL.pack(st.sheets, st.marks));
  function restore(json) { const r = DL.sheets(JSON.parse(json)); st.sheets = r.sheets; st.marks = r.marks; }
  // 印を変えた後に整える: 壊れた印を落とし、どの印も今ある図面に入れる（消した図面の印を「一つ戻す」で戻した時は、その所の図面を作り直す）
  function settle() {
    const r = DL.sheets(DL.pack(st.sheets, st.marks));
    st.sheets = r.sheets;
    st.marks = r.marks;
    if (!cur()) st.sheet = st.sheets[0] ? st.sheets[0].id : null;
    if (cur()) st.part = cur().part;
  }
  function setSheet(id) {
    st.sheet = id;
    st.sel = null;
    st.poly = null;
    settle();
    renderSheets();
    renderButtons();
    renderMarks();
  }
  function renderSheets() {
    const box = $('dw-parts');
    box.replaceChildren();
    st.sheets.forEach(d => {
      const b = mk('button', 'dw-part');
      b.type = 'button';
      b.id = 'dw-sheet-' + d.id;
      b.dataset.part = d.part;
      b.style.setProperty('--c', DL.PARTS[d.part].color);
      b.setAttribute('aria-pressed', String(d.id === st.sheet));
      b.append(swatch(d.part), document.createTextNode(DL.sheetLabel(d, st.sheets)));
      b.addEventListener('click', () => { if (st) setSheet(d.id); });
      box.appendChild(b);
    });
    $('dw-draw').hidden = !cur();
    $('dw-sheets-t').textContent = cur() ? '今の図面: ' + DL.sheetLabel(cur(), st.sheets) + 'の図面。押すと切り替わります。足りない所は下の「＋」で足せます。' : '施工する所を選んでください。選んだ所ごとに図面ができます（天井と壁だけなら、その 2 つ）。';
    // 最後の 1 枚を消すと道具ごと「一つ戻す」も隠れる。消す時に「一つ戻すで戻せます」と言っているので、ここに出す
    if (!cur() && st.hist.length) $('dw-sheets-t').appendChild(dBtn('一つ戻す', 'btn ghost sm', undo)).id = 'dw-undo0';
  }
  function addSheet(part) {
    if (!st) return;
    if (st.sheets.length >= DL.SHEET_MAX) { toast('図面は ' + DL.SHEET_MAX + ' 枚までです'); return; }
    const d = DL.newSheet(part);
    st.sheets.push(d);
    changed();
    setSheet(d.id);
  }
  // 今の図面の名前（「廊下」「2階」など。空でもよい）・削除（その図面の印も消える。「一つ戻す」で戻せる）
  async function sheetMenu() {
    const s = st, d = cur();
    if (!d) return;
    const label = DL.sheetLabel(d, st.sheets);
    const r = await askPopup('同じ所の図面が 2 枚以上あるときに、見分ける名前を付けられます（例: 廊下、2階）。空のままでもかまいません。', { title: label + 'の図面', okLabel: '保存', id: 'dw-sheet-ask',
      input: { label: '名前（' + DL.SHEET_NAME_MAX + '字まで）', value: d.name, placeholder: '例: 廊下' }, more: [{ id: 'dw-sheet-del', label: 'この図面を消す', value: 'del', danger: true }] });
    if (st !== s || r == null || !st.sheets.includes(d)) return;
    if (typeof r === 'object' && r.more === 'del') {
      const n = st.marks.filter(m => m.sheet === d.id).length;
      if (n && (!(await askPopup(label + 'の図面と、その中の書き込み ' + n + ' 個を消しますか？\n書き込みは「一つ戻す」で戻せます。', { title: '図面を消す', okLabel: '消す', danger: true, id: 'dw-sheet-del-ask' })) || st !== s)) return;
      edit(() => { st.sheets = st.sheets.filter(x => x !== d); st.marks = st.marks.filter(m => m.sheet !== d.id); });
      renderButtons();
      return;
    }
    const name = String(r || '').trim().slice(0, DL.SHEET_NAME_MAX);
    if (name === d.name) return;
    d.name = name;
    changed();
    renderSheets();
    renderMarks();
  }

  /* ---------- 取り込み ---------- */
  async function pdfToJpeg(file) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: window.PDFJS_CMAPS, cMapPacked: true, isEvalSupported: false }).promise;
    try {
      const page = await doc.getPage(1);
      const vp1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: MAX_EDGE / Math.max(vp1.width, vp1.height) });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', QUALITY));
      c.width = c.height = 0;
      if (!blob) throw new Error('PDFを画像にできませんでした');
      return blob;
    } finally { doc.destroy(); }
  }
  async function importFile(file) {
    const s = st;
    const msg = $('dw-msg');
    msg.className = 'msg';
    msg.textContent = '図面を読み込み中…';
    try {
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
      const blob = isPdf ? await pdfToJpeg(file) : await shrinkImage(file, MAX_EDGE, 'image/jpeg', QUALITY);
      const path = ctx.org.id + '/drawings/' + s.row.id + '/' + newId() + '.jpg';
      await Files.upload(path, blob, 'image/jpeg', 'drawing');
      if (st !== s) return;
      const old = s.row.image_path;
      await saveNow({ image_path: path });
      if (old) Files.remove(old);
      msg.textContent = '';
      await renderStage();
    } catch (e) {
      msg.className = 'msg err';
      msg.textContent = '図面を読み込めませんでした: ' + errText(e);
    }
  }

  /* ---------- 図と印 ---------- */
  const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const px = p => [p.x * st.imgW, p.y * st.imgH];
  // 見た目は部位ごと（DL.PARTS[part].look）: fill = 薄い塗り、hatch = 斜線、edge = ふちの太い線（中は塗らない）。線の印はどの部位でも太い線
  function shapeAttrs(part, type, extra) {
    const c = DL.PARTS[part].color, look = type === 'line' ? 'edge' : DL.PARTS[part].look;
    const base = { stroke: c, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' };
    if (look === 'fill') Object.assign(base, { fill: c, 'fill-opacity': '.2', 'stroke-width': '2' });
    else if (look === 'hatch') Object.assign(base, { fill: 'url(#dw-hatch-' + part + ')', 'stroke-width': '2', 'stroke-dasharray': '6 4' });
    else Object.assign(base, { fill: 'none', 'stroke-width': '5', 'stroke-linecap': 'round' });
    return Object.assign(base, extra);
  }
  // 文字は表示で 14px くらい（図の px に直す）
  const fontPx = () => 14 * st.imgW / Math.max(1, $('dw-pz').offsetWidth);
  function textEl(x, y, text, part, anchor) {
    const t = svgEl('text', { x, y, fill: DL.PARTS[part].color, 'font-size': fontPx(), 'font-weight': '700', 'text-anchor': anchor || 'middle',
      'dominant-baseline': 'middle', stroke: '#fff', 'stroke-width': fontPx() / 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
    t.textContent = text;
    return t;
  }
  // 今見せている印（今の図面の分だけ。押す・選ぶのもこの中から）
  const shown = () => st.marks.filter(m => m.sheet === st.sheet);
  function renderMarks() {
    if (!st || !st.imgW) return;
    const svg = $('dw-svg');
    svg.replaceChildren();
    // 斜線の模様（天井など look = hatch の部位ごと。線の間隔・太さは表示の px に合わせる）
    const f = fontPx(), defs = svgEl('defs');
    DL.ORDER.filter(k => DL.PARTS[k].look === 'hatch').forEach(k => {
      const pt = svgEl('pattern', { id: 'dw-hatch-' + k, patternUnits: 'userSpaceOnUse', width: f * 0.6, height: f * 0.6, patternTransform: 'rotate(45)' });
      pt.appendChild(svgEl('line', { x1: 0, y1: 0, x2: 0, y2: f * 0.6, stroke: DL.PARTS[k].color, 'stroke-width': f / 5 }));
      defs.appendChild(pt);
    });
    svg.appendChild(defs);
    const nums = new Map(DL.rows(shown()).map(r => [r.id, r.n])); // 番号は図面ごと
    const pos = DL.badgePos(shown(), { w: st.imgW, h: st.imgH }, f * 0.8); // 丸数字どうしが重ならない位置
    shown().forEach(m => {
      const g = svgEl('g', { 'data-id': m.id, 'data-part': m.part, 'data-type': m.type });
      if (m.type === 'text') {
        g.appendChild(textEl(...px(m.points[0]), m.label, m.part));
      } else {
        const pts = m.points.map(p => px(p).join(',')).join(' ');
        g.appendChild(m.type === 'rect'
          ? (b => svgEl('rect', shapeAttrs(m.part, m.type, { x: b.x * st.imgW, y: b.y * st.imgH, width: b.w * st.imgW, height: b.h * st.imgH })))(DL.bbox(m.points))
          : svgEl(m.type === 'line' ? 'polyline' : 'polygon', shapeAttrs(m.part, m.type, { points: pts })));
        // 丸数字だけ（範囲は左上の角の内側、線は最初の点。重なるときは右へずらす）。材料・数量の文字は図に重ねず、下の一覧と PDF の横の一覧に出す
        const r = f * 0.8, [cx, cy] = pos.get(m.id);
        g.appendChild(svgEl('circle', { class: 'dw-num', cx, cy, r, fill: DL.PARTS[m.part].color, stroke: '#fff', 'stroke-width': f / 8 }));
        const n = svgEl('text', { class: 'dw-num-t', x: cx, y: cy, fill: '#fff', 'font-size': f * 0.95, 'font-weight': '700', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
        n.textContent = nums.get(m.id);
        g.appendChild(n);
      }
      svg.appendChild(g);
    });
    // 「動かす」で選んだ印: 太い枠と取っ手
    const sel = st.tool === 'move' && st.sel ? shown().find(m => m.id === st.sel) : null;
    if (!sel) st.sel = null;
    if (sel) {
      [...svg.querySelectorAll('g[data-id]')].find(g => g.dataset.id === sel.id).setAttribute('data-sel', '1'); // id に記号が入っていても落ちないよう、文字を組んで探さない
      DL.handles(sel).forEach((h, i) => { const [x, y] = px(h); svg.appendChild(svgEl('circle', { class: 'dw-handle', 'data-handle': i, cx: x, cy: y, r: fontPx() * 0.6, fill: '#fff', stroke: DL.PARTS[sel.part].color, 'stroke-width': '2', 'vector-effect': 'non-scaling-stroke' })); });
    }
    renderSelBar(sel);
    // 描いている途中（四角のドラッグ・多角形と線の点）
    if (st.drag && st.drag.moved && st.tool === 'rect') {
      const b = DL.bbox([st.drag.p0, st.drag.p1]);
      svg.appendChild(svgEl('rect', { id: 'dw-draft-rect', x: b.x * st.imgW, y: b.y * st.imgH, width: b.w * st.imgW, height: b.h * st.imgH, fill: DL.PARTS[st.part].color, 'fill-opacity': '.15', stroke: DL.PARTS[st.part].color, 'stroke-width': '2', 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': '6 4' }));
    }
    if (st.poly) {
      const c = DL.PARTS[st.part].color;
      svg.appendChild(svgEl('polyline', { points: st.poly.map(p => px(p).join(',')).join(' '), fill: 'none', stroke: c, 'stroke-width': '2', 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': '6 4' }));
      st.poly.forEach(p => { const [x, y] = px(p); svg.appendChild(svgEl('circle', { cx: x, cy: y, r: fontPx() / 3, fill: c })); });
    }
    renderLegend();
    renderRows();
    renderPolyBar();
    $('dw-undo').disabled = !st.hist.length && !st.poly;
    $('dw-clear').disabled = !shown().length;
  }
  // 色の見本（部位の見た目と同じ: 薄い塗り・斜線・太いふち）
  function swatch(part) {
    const sw = mk('span', 'dw-sw');
    sw.dataset.look = DL.PARTS[part].look;
    sw.style.setProperty('--c', DL.PARTS[part].color);
    return sw;
  }
  // 今の図面の合計（か所の数・材料ごとの数量。PDF の下の帯と同じ）
  function renderLegend() {
    const box = $('dw-legend'), d = cur();
    box.replaceChildren();
    if (!d) return;
    const l = DL.legend(shown())[0], li = mk('div', 'dw-li');
    li.id = 'dw-total';
    li.append(swatch(d.part), mk('span', null, l ? DL.sheetLabel(d, st.sheets) + ': ' + [l.count ? l.count + 'か所' : '', l.total, l.texts.join('・')].filter(Boolean).join(' ') : DL.sheetLabel(d, st.sheets) + ': まだ範囲がありません'));
    box.appendChild(li);
  }
  // 範囲の一覧（番号は図の上の丸数字と同じ）。押すと材料・数量・部位・削除
  function renderRows() {
    const box = $('dw-rows');
    box.replaceChildren();
    const rows = DL.rows(shown());
    if (!rows.length) { box.appendChild(mk('div', 'hint', 'この図面に描いた範囲と線がここに並びます（PDF では図の横に同じ番号で出ます）')); return; }
    rows.forEach(r => {
      const b = mk('button', 'dw-row');
      b.type = 'button';
      b.id = 'dw-row-' + r.n;
      const n = mk('span', 'dw-row-n', String(r.n));
      n.style.background = DL.PARTS[r.part].color;
      const body = mk('span', 'dw-row-t', DL.rowText(r));
      if (!r.label && !r.qty) body.appendChild(mk('span', 'hint', '　場所・材料・数量を入れる'));
      b.append(n, body, mk('span', 'chev', '›'));
      b.addEventListener('click', () => { const m = st.marks.find(x => x.id === r.id); if (m) markMenu(m); });
      box.appendChild(b);
    });
  }
  function renderSelBar(sel) {
    const bar = $('dw-selbar');
    bar.hidden = !sel;
    if (sel) $('dw-sel-t').textContent = DL.PARTS[sel.part].label + 'の' + TOOLS[sel.type] + (DL.markText(sel) ? '「' + DL.markText(sel) + '」' : '') + ' を選んでいます（空いた所を押すと外れます）';
  }
  function renderPolyBar() {
    const bar = $('dw-polybar');
    bar.hidden = !st.poly;
    if (!st.poly) return;
    const line = st.tool === 'line', min = line ? 2 : 3;
    $('dw-poly-t').textContent = (line ? '線 ' : '多角形 ') + st.poly.length + '点' + (st.poly.length < min ? '（' + min + '点から' + (line ? '終えられます）' : '閉じられます）') : '') + '　やり直すときは「一つ戻す」';
    $('dw-poly-close').textContent = line ? '線を終える' : '閉じる';
    $('dw-poly-close').disabled = st.poly.length < min;
  }

  async function renderStage() {
    if (st.pz) { st.pz.destroy(); st.pz = null; }
    const stage = $('dw-stage');
    const has = !!st.row.image_path;
    $('dw-empty').hidden = has;
    $('dw-editor').hidden = !has;
    stage.replaceChildren();
    st.imgW = st.imgH = 0;
    if (!has) return;
    const s = st;
    const url = await signedUrl(s.row.image_path);
    const wrap = mk('div', 'dw-pz');
    wrap.id = 'dw-pz';
    const img = mk('img');
    img.id = 'dw-img';
    img.alt = '図面';
    img.draggable = false;
    const svg = svgEl('svg', { id: 'dw-svg', 'aria-label': '書き込み', role: 'img', preserveAspectRatio: 'none' });
    wrap.append(img, svg);
    stage.appendChild(wrap);
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('図面の画像を読み込めませんでした')); img.src = url; });
    if (st !== s) return;
    s.imgW = img.naturalWidth;
    s.imgH = img.naturalHeight;
    svg.setAttribute('viewBox', '0 0 ' + s.imgW + ' ' + s.imgH);
    wireDraw(svg);
    if (typeof window.Panzoom === 'function') s.pz = window.Panzoom(wrap, { noBind: true, minScale: 1, maxScale: 6, cursor: '' });
    setMode('draw');
    renderMarks();
  }

  /* ---------- 描く ---------- */
  function ratioOf(e) {
    const r = $('dw-svg').getBoundingClientRect();
    return { p: { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }, size: { w: r.width, h: r.height } };
  }
  function wireDraw(svg) {
    // 指の数。2本目が来たら描きかけをやめ、全部離れるまで何もしない（二本指で描いてしまわない）
    const downs = new Set();
    let multi = false;
    const up = e => { downs.delete(e.pointerId); if (!downs.size) multi = false; };
    svg.addEventListener('pointerdown', e => {
      if (!st || st.mode !== 'draw' || e.button > 0) return;
      downs.add(e.pointerId);
      if (downs.size > 1) { multi = true; if (st.drag) { st.drag = null; renderMarks(); } return; }
      if (multi) return;
      e.preventDefault();
      try { svg.setPointerCapture(e.pointerId); } catch (x) { /* 取れなくても描ける */ }
      const { p, size } = ratioOf(e);
      st.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: p, p1: p, moved: false };
      if (st.tool === 'move') {
        // 選んでいる印の取っ手 → 形を変える。印の上 → 選んで動かす。何も無い所 → 選択をやめる
        const sel = st.sel ? st.marks.find(m => m.id === st.sel) : null;
        const h = sel ? DL.hitHandle(sel, p, size) : -1;
        const hit = h >= 0 ? sel : DL.hitTest(shown(), p, size);
        Object.assign(st.drag, { kind: h >= 0 ? 'handle' : hit ? 'move' : 'none', handle: h, again: !!hit && hit.id === st.sel, orig: hit ? JSON.parse(JSON.stringify(hit)) : null, snap: snapshot() });
        st.sel = hit ? hit.id : null;
        renderMarks();
      }
    });
    svg.addEventListener('pointermove', e => {
      const d = st && st.drag;
      if (!d || d.id !== e.pointerId) return;
      d.p1 = ratioOf(e).p;
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) >= DRAG_PX) d.moved = true;
      if (!d.moved) return;
      if (st.tool === 'rect') renderMarks();
      if (st.tool === 'move' && d.orig) {
        const i = st.marks.findIndex(m => m.id === d.orig.id);
        if (i < 0) return;
        st.marks[i] = d.kind === 'handle' ? DL.moveHandle(d.orig, d.handle, d.p1) : DL.moveMark(d.orig, d.p1.x - d.p0.x, d.p1.y - d.p0.y);
        renderMarks();
      }
    });
    svg.addEventListener('pointerup', e => {
      up(e);
      const d = st && st.drag;
      if (!d || d.id !== e.pointerId) return;
      st.drag = null;
      const { p, size } = ratioOf(e);
      if (st.tool === 'move') {
        if (d.moved && d.orig) { st.hist.push(d.snap); if (st.hist.length > UNDO_MAX) st.hist.shift(); settle(); renderMarks(); changed(); }
        else if (!d.moved && d.again && d.orig) markMenu(d.orig);
        return;
      }
      if (d.moved && st.tool === 'rect') {
        const b = DL.bbox([d.p0, p]);
        if (b.w * size.w >= DRAG_PX && b.h * size.h >= DRAG_PX) addMark('rect', [d.p0, p]);
        else renderMarks();
        return;
      }
      if (!d.moved) tapAt(p, size);
    });
    svg.addEventListener('pointercancel', e => { up(e); if (st && st.drag) { if (st.drag.snap && st.drag.moved) restore(st.drag.snap); st.drag = null; renderMarks(); } });
  }
  async function tapAt(p, size) {
    if (st.poly) { st.poly.push(p); renderMarks(); return; }
    // 多角形・線・文字の道具では文字の印だけ押せる（範囲の上から別の部位を描けるように。範囲を直すのは「四角」の道具か下の一覧で）
    const hit = DL.hitTest(st.tool === 'rect' ? shown() : shown().filter(m => m.type === 'text'), p, size);
    if (hit) { await markMenu(hit); return; }
    if (st.tool === 'poly' || st.tool === 'line') { st.poly = [p]; renderMarks(); return; }
    if (st.tool === 'text') {
      const s = st, part = st.part;
      const t = await askPopup('図の上に置く文字を入れてください（' + DL.LABEL_MAX + '字まで）。', { title: DL.PARTS[part].label + 'の文字', okLabel: '置く', id: 'dw-text-ask', input: { label: '文字', placeholder: '例: クロス張替' } });
      if (st !== s || !t) return;
      edit(() => st.marks.push({ id: DL.newMarkId(), type: 'text', part, sheet: st.sheet, points: [p], label: t }));
    }
  }
  // 範囲・線を足して、すぐ材料・数量を聞く（× で後回しにできる。下の一覧からも入れられる）
  function addMark(type, points) {
    const id = DL.newMarkId();
    edit(() => st.marks.push({ id, type, part: st.part, sheet: st.sheet, points, label: '' }));
    const m = st.marks.find(x => x.id === id);
    if (m) markMenu(m);
  }
  // 印を押した: 材料と数量・単位を付ける（文字の印は文字を直すだけ）／部位を変える／削除
  async function markMenu(m) {
    const s = st;
    const others = st.sheets.filter(d => d.id !== m.sheet); // ほかの図面へ移せる（描く図面を間違えたとき）
    const range = m.type !== 'text';
    const n = range ? (DL.rows(st.marks.filter(x => x.sheet === m.sheet)).find(x => x.id === m.id) || {}).n : 0;
    const r = await askPopup(DL.PARTS[m.part].label + 'の' + TOOLS[m.type] + 'です。' + (range ? '場所・材料・数量は、下の一覧と PDF の図の横に「番号 場所 所 材料 数量」で出ます。' : ''), {
      title: range ? '番号 ' + n : '印', id: 'dw-mark-ask', okLabel: range ? '保存' : '文字を直す',
      input: range ? { label: '材料・内容（例: CF、クロス張替）', value: m.label, placeholder: '例: CF' } : { label: '文字（例: クロス張替）', value: m.label, placeholder: '例: クロス張替' },
      fields: range ? [{ key: 'place', label: '場所（例: 居室、廊下、キッチン）', value: m.place || '', placeholder: '例: 居室', list: DL.PLACES, maxLength: DL.PLACE_MAX, wide: true }, { key: 'qty', label: '数量', value: m.qty || '', placeholder: '例: 12.5', inputMode: 'decimal' }, { key: 'unit', label: '単位', value: m.unit || DL.UNITS[0], options: DL.UNITS }] : null,
      more: others.map(d => ({ id: 'dw-mark-to-' + d.id, label: '「' + DL.sheetLabel(d, st.sheets) + '」の図面へ移す', value: d.id })).concat([{ id: 'dw-mark-del', label: '削除', value: 'del', danger: true }])
    });
    if (st !== s || r == null) return;
    const i = st.marks.findIndex(x => x.id === m.id);
    if (i < 0) return;
    if (typeof r === 'object' && r.more) {
      if (r.more === 'del') edit(() => st.marks.splice(i, 1));
      else edit(() => { const to = st.sheets.find(d => d.id === r.more); if (to) { st.marks[i].sheet = to.id; st.marks[i].part = to.part; } });
      return;
    }
    if (!range) {
      if (r === m.label || !r) return; // 文字の印を空にするときは「削除」
      edit(() => { st.marks[i].label = r.slice(0, DL.LABEL_MAX); });
      return;
    }
    const qty = DL.cleanQty(r.qty);
    if (r.qty && !qty) { toast('数量は 0 より大きい数字で入れてください（小数は2桁まで）'); return; }
    const place = String(r.place || '').trim().slice(0, DL.PLACE_MAX);
    if (r.text === m.label && place === (m.place || '') && qty === (m.qty || '') && (!qty || r.unit === m.unit)) return;
    edit(() => {
      const x = st.marks[i];
      x.label = r.text.slice(0, DL.LABEL_MAX);
      if (place) x.place = place; else delete x.place;
      if (qty) { x.qty = qty; x.unit = r.unit; } else { delete x.qty; delete x.unit; }
    });
  }

  /* ---------- 上のボタン ---------- */
  function renderButtons() {
    document.querySelectorAll('#dw-tools button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === st.tool)));
    document.querySelectorAll('#dw-mode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === st.mode)));
    $('dw-hint').textContent = HINT[st.mode === 'move' ? 'zoom' : st.tool];
  }
  const wheel = e => { if (st && st.pz) st.pz.zoomWithWheel(e); };
  function setMode(mode) {
    if (!st) return;
    st.mode = mode;
    st.drag = null;
    const stage = $('dw-stage');
    stage.classList.toggle('move', mode === 'move');
    if (st.pz) {
      if (mode === 'move') { st.pz.bind(); stage.style.touchAction = 'none'; stage.addEventListener('wheel', wheel, { passive: false }); }
      else { st.pz.destroy(); stage.style.touchAction = ''; stage.removeEventListener('wheel', wheel); } // 描くときは図の外（灰色の所）でページを動かせる
    }
    renderButtons();
  }

  function undo() {
    if (!st) return;
    if (st.poly) { st.poly.pop(); if (!st.poly.length) st.poly = null; renderMarks(); return; } // 多角形の途中は最後の点だけ
    if (!st.hist.length) return;
    restore(st.hist.pop());
    settle();
    renderSheets();
    renderButtons();
    renderMarks();
    changed();
  }

  let wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    $('dw-back').addEventListener('click', () => { if (st) location.hash = '#case/' + st.caseRow.id; });
    const pick = () => { const f = $('dw-file'); f.value = ''; f.click(); };
    $('dw-pick').addEventListener('click', pick);
    $('dw-pick2').addEventListener('click', pick);
    $('dw-file').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (st && f) importFile(f); });
    DL.ORDER.forEach(k => $('dw-add-' + k).addEventListener('click', () => addSheet(k)));
    $('dw-sheet-menu').addEventListener('click', sheetMenu);
    Object.entries(TOOLS).forEach(([k, label]) => {
      const b = dBtn(label, null, () => { if (!st) return; st.tool = k; st.poly = null; st.sel = null; setMode('draw'); renderMarks(); });
      b.id = 'dw-tool-' + k;
      b.dataset.tool = k;
      $('dw-tools').appendChild(b);
    });
    [['draw', '描く'], ['move', '写真を拡大']].forEach(([k, label]) => {
      const b = dBtn(label, null, () => { if (!st) return; setMode(k); renderMarks(); });
      b.id = 'dw-mode-' + k;
      b.dataset.mode = k;
      $('dw-mode').appendChild(b);
    });
    $('dw-undo').addEventListener('click', undo);
    $('dw-clear').addEventListener('click', async () => {
      if (!st || !shown().length) return;
      const s = st, id = st.sheet;
      if (!(await askPopup('この図面（' + DL.sheetLabel(cur(), st.sheets) + '）の書き込みを全部消しますか？\n「一つ戻す」で戻せます。ほかの図面と、図面の画像はそのままです。', { title: 'この図面を全部消す', okLabel: '全部消す', danger: true, id: 'dw-clear-ask' })) || st !== s) return;
      st.poly = null;
      edit(() => { st.marks = st.marks.filter(m => m.sheet !== id); });
    });
    $('dw-poly-close').addEventListener('click', () => {
      const line = st && st.tool === 'line';
      if (!st || !st.poly || st.poly.length < (line ? 2 : 3)) return;
      const pts = st.poly;
      st.poly = null;
      addMark(line ? 'line' : 'poly', pts);
    });
    $('dw-sel-menu').addEventListener('click', () => { const m = st && st.marks.find(x => x.id === st.sel); if (m) markMenu(m); });
    $('dw-pdf').addEventListener('click', async () => {
      if (!st) return;
      if (!st.row.image_path) { toast('先に図面を取り込んでください'); return; }
      $('dw-pdf').disabled = true;
      try { st.poly = null; await saveNow(); location.hash = '#doc/drawing/' + st.row.id; }
      catch (e) { toast('保存できませんでした: ' + errText(e)); }
      finally { $('dw-pdf').disabled = false; }
    });
  }

  async function show(id) {
    wire();
    if (st && st.pz) st.pz.destroy();
    st = null;
    $('dw-sub').textContent = '';
    $('dw-msg').textContent = '';
    $('dw-stage').replaceChildren();
    $('dw-empty').hidden = true;
    $('dw-editor').hidden = true;
    showScreen('drawing');
    const r = await sb.from('drawings').select('*').eq('id', id).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) { toast('図面が見つかりませんでした'); location.replace('#cases'); return; }
    const caseRow = (await CasesApi.get(r.data.case_id)) || {};
    const sh = DL.sheets(r.data.marks);
    st = { row: r.data, caseRow, sheets: sh.sheets, sheet: sh.sheets[0] ? sh.sheets[0].id : null, marks: sh.marks, hist: [], part: sh.sheets[0] ? sh.sheets[0].part : 'ceiling', tool: 'rect', mode: 'draw', poly: null, drag: null, sel: null,
      imgW: 0, imgH: 0, pz: null, timer: null, saving: null, dirty: false, savedAt: '', err: '' };
    setSub();
    renderSheets();
    renderButtons();
    try { await renderStage(); }
    catch (e) { $('dw-msg').className = 'msg err'; $('dw-msg').textContent = errText(e); }
  }
  return { create, show };
})();
