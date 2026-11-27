// js/case-ui.js — 04 案件画面: 上の帯の下に日程の行（調査・工事）・メモ（その場で書く・見出しのボタン・自動保存）・4つのツール（報告書・見積書・工事掲示・図面）＋この案件の書類（種類の札・名前・作成日・送付の状態）
//   見積の行には、フェーズ（提案中・発注あり・失注）の切り替えと「金額・項目を直す」（出した見積は自動で次の版）。前の版はたたむ
//   一番下に「片付ける」（全員。一覧から消えるだけ・片付けた案件には上に帯と「一覧に戻す」）と「この案件を完全に消す」（管理者だけ）
const CaseUi = (() => {
  let cur = null, wired = false;
  const KIND = { report: '報告書', estimate: '見積書', notice: '工事掲示', drawing: '図面' };
  // 下書き（PDF を作ったことがない）は続きから編集、PDF を作ったものはプレビューと共有へ。
  // 図面には data（pdf_at）が無いので、送付・ダウンロードの記録（戻したものも）があれば PDF を作ったものとする
  const made = (type, row, shares) => (type === 'drawing' ? shares.some(s => s.doc_type === type && s.doc_id === row.id) : !!(row.data && row.data.pdf_at));

  /* ---------- メモ（その場で書く。1.5 秒で自動保存。cases.memo） ---------- */
  const SAVE_MS = 1500;
  let memo = null; // { id, timer, dirty, saving, savedAt, err }（今の案件の保存の状態）
  function memoSub() {
    const s = memo || {};
    $('case-memo-s').textContent = s.err ? '保存できませんでした（' + s.err + '）' : s.saving ? '保存中…' : s.savedAt ? '自動保存 ' + s.savedAt : '';
    $('case-memo-s').classList.toggle('err', !!s.err);
  }
  // 中身の行数に合わせて欄を伸ばす（欄の中でスクロールさせない）
  function memoFit() { const t = $('case-memo-t'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }
  function memoChanged() {
    if (!memo) return;
    memo.dirty = true;
    clearTimeout(memo.timer);
    memo.timer = setTimeout(() => { memoSave().catch(() => {}); }, SAVE_MS);
    memoFit();
  }
  async function memoSave() {
    const s = memo;
    if (!s) return;
    clearTimeout(s.timer);
    if (!s.dirty) return;
    while (s.saving) await s.saving.catch(() => {});
    if (!s.dirty) return;
    s.dirty = false;
    const text = s.text; // 保存を始めた時の中身（書いている途中の続きは次の保存で）
    s.saving = CasesApi.update(s.id, { memo: text });
    memoSub();
    try {
      await s.saving;
      s.err = '';
      const n = new Date();
      s.savedAt = n.getHours() + ':' + String(n.getMinutes()).padStart(2, '0');
      if (cur && cur.id === s.id) cur.memo = text;
    } catch (e) {
      s.dirty = true; // 次の入力・画面を離れる時にもう一度
      s.err = errText(e);
      throw e;
    } finally {
      s.saving = null;
      if (memo === s) memoSub();
    }
  }
  App.onLeave(async () => { if (memo && (memo.dirty || memo.saving)) { try { await memoSave(); } catch (e) { toast('メモを保存できませんでした: ' + errText(e)); } } });

  /* ---------- 片付ける・一覧に戻す（全員。cases.archived_at）・完全に消す（管理者だけ） ---------- */
  function tidyBand(c) { $('case-tidy').hidden = !c.archived_at; $('case-tidy-btn').hidden = !!c.archived_at; }
  async function setTidy(on, btn) {
    const c = cur, msg = $('case-msg');
    if (!c) return;
    if (on && !(await askPopup('一覧から消えます。「片付けた案件」からいつでも戻せます。書類はそのまま残ります', { title: 'この案件を片付けますか？', okLabel: '片付ける', id: 'case-tidy-ask' }))) return;
    msg.textContent = '';
    btn.disabled = true;
    try { c.archived_at = (await CasesApi.setArchived(c.id, on)).archived_at; }
    catch (e) { msg.textContent = (on ? '片付けられませんでした: ' : '一覧に戻せませんでした: ') + errText(e); return; }
    finally { btn.disabled = false; }
    toast(on ? '片付けました' : '一覧に戻しました');
    if (on) location.hash = '#cases';
    else if (cur === c) tidyBand(c);
  }
  // 完全に消す。順番: 請求に上がった見積が無いか（写真を消す前に止める。DB の case_billed は最後の守り）→ 消える物の数を出して確かめる → 写真・図面の絵 → 案件の行（書類は cascade）
  async function wipe() {
    const c = cur, msg = $('case-msg'), btn = $('case-wipe');
    if (!c) return;
    msg.textContent = '';
    btn.disabled = true;
    try {
      const [reports, estimates, notices, drawings] = await Promise.all([DocsApi.reports(c.id), DocsApi.estimates(c.id), DocsApi.notices(c.id), DocsApi.drawings(c.id)]);
      const plan = CaseLogic.wipePlan(reports, estimates, notices, drawings, await CasesApi.phases([...new Set(estimates.map(e => e.series_id))]));
      if (plan.billed) { msg.textContent = errText({ message: 'case_billed' }); return; }
      const quota = ctx.quota && ctx.quota.limited ? '。今月の登録の数は戻りません' : ''; // 無料プランの月の件数は、消しても戻らない
      if (!(await askPopup(CaseLogic.placeName(c) + '\n' + plan.text + quota, { title: 'この案件を完全に消しますか？', okLabel: '完全に消す', danger: true, id: 'case-wipe-ask' }))) return;
      // 1 つずつ（まとめて送ると Worker の回数の壁に当たりやすい）。失敗したら案件は残す = やり直せば続きから消える
      for (const p of plan.paths) {
        try { await Files.removeOrFail(p); }
        catch (e) { msg.textContent = '写真を消せませんでした。' + (e && e.status === 429 && e.message ? e.message : '少し待ってからもう一度お試しください'); return; }
      }
      await CasesApi.remove(c.id);
      toast('消しました');
      location.hash = '#cases';
    } catch (e) {
      msg.textContent = e && e.message === 'case_billed' ? errText(e) : '消せませんでした: ' + errText(e);
    } finally { btn.disabled = false; }
  }

  function wire() {
    if (wired) return;
    wired = true;
    $('case-tidy-btn').addEventListener('click', () => setTidy(true, $('case-tidy-btn')));
    $('case-untidy').addEventListener('click', () => setTidy(false, $('case-untidy')));
    $('case-wipe').addEventListener('click', wipe);
    const ta = $('case-memo-t');
    ta.addEventListener('input', () => { if (memo) { memo.text = ta.value; memoChanged(); } });
    ta.addEventListener('blur', () => { memoSave().catch(() => {}); });
    CaseLogic.MEMO_HEADS.forEach((h, i) => {
      const b = dBtn('＋ ' + h, 'btn ghost sm', () => {
        if (!memo) return;
        const next = CaseLogic.memoAddHead(ta.value, h);
        if (next === ta.value) { toast('メモは ' + CaseLogic.MEMO_MAX + ' 字までです'); return; }
        ta.value = memo.text = next;
        memoChanged();
        ta.focus();
        ta.setSelectionRange(next.length, next.length);
      });
      b.id = 'case-memo-h' + i;
      $('case-memo-heads').appendChild(b);
    });
    $('tool-report').addEventListener('click', async () => {
      if (!cur) return;
      $('tool-report').disabled = true;
      try { location.hash = '#report/' + (await ReportUi.create(cur)).id; }
      catch (e) { $('case-msg').textContent = '報告書を作れませんでした: ' + errText(e); }
      finally { $('tool-report').disabled = false; }
    });
    // 見積書: この案件に見積があれば一覧（フェーズ・過去の見積）へ。まだ無ければすぐ作る
    $('tool-estimate').addEventListener('click', async () => {
      if (!cur) return;
      const c = cur;
      $('tool-estimate').disabled = true;
      try {
        if (await PipelineApi.count(c.id)) { location.hash = '#case/' + c.id + '/estimates'; return; }
      } catch (e) { $('case-msg').textContent = '見積を読み込めませんでした: ' + errText(e); return; }
      finally { $('tool-estimate').disabled = false; }
      newEstimate(c, $('tool-estimate'), $('case-msg'));
    });
    $('tool-notice').addEventListener('click', async () => {
      if (!cur) return;
      $('tool-notice').disabled = true;
      try { location.hash = '#notice/' + (await NoticeUi.create(cur)).id; }
      catch (e) { $('case-msg').textContent = '工事掲示を作れませんでした: ' + errText(e); }
      finally { $('tool-notice').disabled = false; }
    });
    $('tool-drawing').addEventListener('click', async () => {
      if (!cur) return;
      $('tool-drawing').disabled = true;
      try { location.hash = '#drawing/' + (await DrawingUi.create(cur)).id; }
      catch (e) { $('case-msg').textContent = '図面を作れませんでした: ' + errText(e); }
      finally { $('tool-drawing').disabled = false; }
    });
  }
  // 新しい見積を作る（案件の画面と、見積の一覧の「＋ 新しい見積」から）
  async function newEstimate(caseRow, btn, msg) {
    // 定型パターン（被害復旧工事）か通常か。× は何もしない
    const a = await askPopup('どちらの見積書を作りますか？', { title: '見積書', okLabel: '通常見積書作成', more: [{ id: 'est-kind-teikei', label: '定型パターン見積書作成', value: 'teikei' }], id: 'est-kind-ask' });
    if (!a) return;
    const teikei = a.more === 'teikei';
    btn.disabled = true;
    try { location.hash = (teikei ? '#teikei/' : '#estimate/') + (await EstimatesApi.createDraft(caseRow, null, teikei ? 'teikei' : undefined)).id; }
    catch (e) { msg.textContent = '見積書を作れませんでした: ' + errText(e); }
    finally { btn.disabled = false; }
  }
  async function show(id) {
    wire();
    showScreen('case');
    $('case-msg').textContent = '';
    $('case-docs').replaceChildren();
    memo = null; // 読み込むまで書かせない（前の案件のメモを今の案件に保存しない）
    cur = null; // 読み込むまで押させない（前の案件を片付けない・消さない）
    $('case-tidy').hidden = true;
    $('case-wipe').hidden = ctx.membership.role !== 'admin'; // 一般の人には出さない（本当の壁は DB）
    $('case-memo-t').value = '';
    memoSub();
    const c = await CasesApi.get(id);
    if (!c) { toast('案件が見つかりませんでした'); location.replace('#cases'); return; }
    cur = c;
    tidyBand(c);
    $('case-title').textContent = CaseLogic.placeName(c);
    $('case-sub').textContent = [CaseLogic.clientLine(c), c.address].filter(Boolean).join(' ・ ');
    $('case-edit').href = '#case/' + c.id + '/edit';
    const when = CaseLogic.calLine(c);
    $('case-cal').hidden = !when;
    $('case-cal').textContent = when;
    memo = { id: c.id, text: c.memo || '', timer: null, dirty: false, saving: null, savedAt: '', err: '' };
    $('case-memo-t').value = memo.text;
    memoSub();
    memoFit();
    await renderDocs(c);
  }
  // この案件の書類。見積は系列ごとに一番新しい版だけを出し（前の版は「前の版」にたたむ）、行の下に フェーズ（提案中・発注あり・失注）と「直す」を付ける
  async function renderDocs(c) {
    const id = c.id, host = $('case-docs');
    try {
      const [reports, estimates, notices, drawings, shares] = await Promise.all([DocsApi.reports(id), DocsApi.estimates(id), DocsApi.notices(id), DocsApi.drawings(id), DocsApi.shares(id)]);
      // 見積の行（フェーズ・金額・請求書。見積の一覧と同じ規則）。読めないときは、全部の版をそのまま並べる（フェーズと「直す」は出さない）
      let items = [];
      try { const d = await PipelineApi.load(); items = PipelineLogic.items(d.estimates, d.cases, d.phases, d.clients, d.invoices, CaseLogic.jstYmd(Date.now())).filter(i => i.case_id === id); }
      catch (e) { console.warn(e); }
      if (cur !== c) return; // 読んでいる間に別の案件へ移った
      const newest = new Map(items.map(i => [i.series_id, i]));
      const isOld = r => newest.has(r.series_id) && newest.get(r.series_id).id !== r.id;
      const docs = reports.map(r => ({ type: 'report', row: r })).concat(estimates.filter(r => !isOld(r)).map(r => ({ type: 'estimate', row: r })), notices.map(r => ({ type: 'notice', row: r })), drawings.map(r => ({ type: 'drawing', row: r })))
        .sort((a, b) => (a.row.created_at < b.row.created_at ? 1 : -1));
      host.replaceChildren();
      if (!docs.length) { host.appendChild(mk('div', 'empty', 'まだ書類はありません。上のボタンから作ってください')); return; }
      const link = (type, row) => {
        const a = mk('a', 'doc');
        const done = made(type, row, shares);
        a.href = '#' + (done ? 'doc/' : '') + (type === 'estimate' && !done && row.kind === 'teikei' ? 'teikei' : type) + '/' + row.id;
        a.appendChild(mk('span', 'doc-kind', KIND[type]));
        const m = mk('div', 'doc-m');
        m.appendChild(mk('div', 'doc-t', DocsApi.title(type, row)));
        const state = done ? DocsApi.statusText(DocsApi.last(shares, type, row.id)) : '下書き';
        m.appendChild(mk('div', 'doc-s', CaseLogic.md(row.created_at) + ' 作成 ・ ' + state));
        a.appendChild(m);
        a.appendChild(mk('span', 'chev', '›'));
        return a;
      };
      docs.forEach(({ type, row }) => {
        const a = link(type, row), i = type === 'estimate' ? newest.get(row.series_id) : null;
        if (!i) { host.appendChild(a); return; }
        const PL = PipelineLogic, box = mk('div', 'doc-box'), act = mk('div', 'pl-act');
        box.id = 'case-est-' + i.series_id;
        // 名前は見積の一覧と同じ（番号と版。番号がまだ無い下書きは「（下書き）」だけ）
        a.querySelector('.doc-t').textContent = (i.kind === 'teikei' ? '定型見積書' : '見積書') + (i.number ? ' ' + i.number : '') + (i.number || i.version > 1 ? ' 第' + i.version + '版' : '') + (i.draft ? '（下書き）' : '');
        act.appendChild(PipelineUi.phaseControl(i, DocsApi.title(type, row), 'case-phase-' + i.series_id, $('case-msg'), async () => { if (cur === c) await renderDocs(c); }));
        const fix = dBtn(i.draft ? '続きを直す' : '金額・項目を直す', 'btn ghost sm', () => PipelineUi.editEstimate(i, fix, $('case-msg')));
        fix.id = 'case-fix-' + i.series_id;
        act.append(fix, mk('span', 'doc-y', PL.yen(i.amount) + '（税込）'));
        box.append(a, act);
        // 次にやること（提案中・発注あり）か、請求に上がった先
        const month = PL.periodMonth(i.period), billed = PL.estPhase(i) === 'billed';
        const hint = billed ? (i.invoice ? '請求書 ' + i.invoice.number + ' に載っています' : (month ? PL.bun(month) + 'で' : '') + '請求に上がっています') : PL.nextHint(i);
        if (hint) {
          const h = mk('div', 'hint doc-next', hint);
          if (billed) { const v = mk('a', null, '請求で見る ›'); v.href = '#billing' + (month ? '/' + month : ''); v.id = 'case-bill-' + i.series_id; h.append(' ', v); }
          box.appendChild(h);
        }
        const olds = estimates.filter(r => r.series_id === i.series_id && r.id !== i.id).sort((x, y) => y.version - x.version);
        if (olds.length) {
          const d = mk('details', 'doc-old');
          d.id = 'case-old-' + i.series_id;
          d.appendChild(mk('summary', null, '前の版（' + olds.length + '）'));
          olds.forEach(r => {
            const o = mk('a', null, '第' + r.version + '版 ・ ' + CaseLogic.md(r.created_at) + ' 作成 ・ ' + (made('estimate', r, shares) ? DocsApi.statusText(DocsApi.last(shares, 'estimate', r.id)) : '下書き') + ' ›');
            o.href = '#' + (made('estimate', r, shares) ? 'doc/estimate/' : r.kind === 'teikei' ? 'teikei/' : 'estimate/') + r.id;
            d.appendChild(o);
          });
          box.appendChild(d);
        }
        host.appendChild(box);
      });
      host.appendChild(mk('div', 'empty', '新しい順。押すとプレビューと共有へ。下書きは続きから編集。見積は一番新しい版だけ出しています。'));
    } catch (e) {
      $('case-msg').textContent = '書類を読み込めませんでした: ' + errText(e);
    }
  }
  return { show, current: () => cur, newEstimate };
})();
