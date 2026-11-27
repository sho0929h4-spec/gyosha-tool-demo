// js/pipeline-ui.js — 見積の一覧: 全案件（#estimates。下のタブ「見積」）と案件ごと（#case/{id}/estimates。案件の「見積書」ボタンから）
// 系列ごとに1行（一番新しい版）。フェーズは自動で進む（工事日 → 発注あり／発注ありで、工事の報告書を共有 → 請求へ）。発注あり・失注は手でも選べる。
// 上で 月（工事日。無ければ調査日・作成日）とフェーズで絞る（件数つき）。
// 請求と入金（請求書を作る・入金済みにする・集計）はここには出さない。請求に上がった見積は「請求へ」の札と、請求の画面（BillingUi #billing）への道だけ。規則は PipelineLogic
const PipelineUi = (() => {
  const PL = PipelineLogic;
  let st = null; // { caseId, caseRow, all（全案件の行）, list（この画面に出す行）, filter（フェーズ）, month（'YYYY-MM' か ''）, today }

  function render() {
    const admin = ctx.membership.role === 'admin';
    // 月で絞る（工事日の月。無ければ調査日・作成日の月）
    const ms = PL.months(st.list), msel = $('pl-month');
    if (st.month && !ms.includes(st.month)) st.month = '';
    msel.replaceChildren(new Option('すべての月', ''), ...ms.map(m => new Option(PL.monthJa(m), m)));
    msel.value = st.month;
    const inMonth = st.list.filter(i => !st.month || i.month === st.month);
    // フェーズで絞る
    const chips = $('pl-filter');
    chips.replaceChildren();
    [['', 'すべて', inMonth.length]].concat(PL.SUM_PHASES.map(([k, label]) => [k, label, inMonth.filter(i => PL.sumPhase(i) === k).length])).forEach(([k, label, n]) => {
      const b = mk('button', 'chip');
      b.type = 'button';
      b.id = 'pl-f-' + (k || 'all');
      b.textContent = label + ' ' + n;
      b.setAttribute('aria-pressed', String(st.filter === k));
      b.addEventListener('click', () => { st.filter = k; render(); });
      chips.appendChild(b);
    });
    // 一覧
    const host = $('pl-list');
    host.replaceChildren();
    const rows = inMonth.filter(i => !st.filter || PL.sumPhase(i) === st.filter);
    if (!rows.length) host.appendChild(mk('div', 'empty', st.list.length ? 'この月・このフェーズの見積はありません' : st.caseId ? 'まだ見積はありません。下の「＋ 新しい見積」から作ってください' : 'まだ見積はありません。案件の画面の「見積書」から作ってください'));
    rows.forEach(i => {
      const row = mk('div', 'pl-row');
      const ph = PL.estPhase(i), billed = ph === 'billed';
      row.dataset.phase = ph;
      const top = mk('div', 'pl-top');
      // 1 行のまとめ（2026-11-26 ユーザー決定）: 物件名（押すと案件の画面＝報告書・前の対応が見られる）・対応内容・金額・工事予定・入金予定・ステータス
      const a = mk('div', 'pl-main');
      const name = (i.kind === 'teikei' ? '定型見積書' : '見積書') + (i.draft && !i.number ? '（下書き）' : ' ' + i.number + ' 第' + i.version + '版' + (i.draft ? '（下書き）' : ''));
      const open = mk('a', 'pl-doc', name + ' ›'), sum = PL.rowSummary(i);
      open.href = i.draft ? (i.kind === 'teikei' ? '#teikei/' : '#estimate/') + i.id : '#doc/estimate/' + i.id;
      open.id = 'pl-open-' + i.series_id;
      if (!st.caseId) {
        const t = mk(i.case_id ? 'a' : 'div', 'pl-t pl-case', i.place || '（案件なし）');
        if (i.case_id) { t.href = '#case/' + i.case_id; t.id = 'pl-case-' + i.series_id; }
        a.appendChild(t);
      }
      a.appendChild(mk('div', 'pl-s', ['対応内容: ' + sum.what, st.caseId ? '' : i.client].filter(Boolean).join(' ・ ')));
      a.appendChild(mk('div', 'pl-s', '工事予定: ' + sum.work + ' ・ 入金予定: ' + sum.pay));
      a.appendChild(mk('div', 'pl-y', PL.yen(i.amount) + '（税込）'));
      a.appendChild(open);
      const sel = phaseControl(i, i.place || name, 'pl-phase-' + i.series_id, $('pl-msg'), (s => async () => { if (st === s) await reload(); })(st));
      top.append(a, sel);
      row.appendChild(top);
      // 次にやること（行の下）
      const act = mk('div', 'pl-act');
      if (i.phase === 'proposal' || i.phase === 'ordered') {
        act.appendChild(mk('span', 'hint', PL.nextHint(i)));
        // 自動を待たずに、この見積を選んで請求にあげる（管理者。報告書の「見積書を選んで請求にあげる」から来る所）
        if (admin) {
          const u = dBtn('請求にあげる', 'btn sm', async () => {
            const s = st;
            u.disabled = true;
            try { await PipelineApi.setPhase(i.series_id, 'billing'); if (st === s) { toast('請求に上げました'); await reload(); } }
            catch (e) { u.disabled = false; $('pl-msg').textContent = 'フェーズを変えられませんでした: ' + errText(e); }
          });
          u.id = 'pl-up-' + i.series_id;
          act.appendChild(u);
        }
      } else if (billed) {
        // 請求に上がった → 何月分かと、請求の画面への道だけ（請求書・入金はそちらで）
        const m = PL.periodMonth(i.period);
        act.appendChild(mk('span', 'hint', m ? PL.bun(m) + 'で請求に上がっています' : '請求に上がっています（工事日が未定）'));
        const v = mk('a', 'btn ghost sm', '請求で見る ›');
        v.href = '#billing' + (m ? '/' + m : '');
        v.id = 'pl-bill-' + i.series_id;
        act.appendChild(v);
      }
      if (act.childNodes.length) row.appendChild(act);
      host.appendChild(row);
    });
  }

  // フェーズの部品（この一覧と、案件の画面の見積の行で使う）: 提案中・発注あり・失注 から選ぶ。請求に上がったもの（請求へ）は選べない札。
  //   請求書がまだの間だけ、管理者が手で戻せる（間違えて上げたとき。DB も同じ決まり）。請求書を出した見積・管理者でない人には、選べない札だけ（選択肢を見せて迷わせない）
  //   「発注あり」にした時、工事の報告書をもう共有してある案件なら、DB がそのまま請求に上げる（004_phases_ordered.sql）
  function phaseControl(i, label, id, msg, done) {
    const admin = ctx.membership.role === 'admin', ph = PL.estPhase(i), billed = ph === 'billed';
    if (billed && (!admin || i.invoice)) {
      const pill = mk('span', 'pl-pill', PL.sumLabel(i));
      pill.dataset.phase = PL.sumPhase(i);
      pill.id = id;
      return pill;
    }
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'pl-phase';
    sel.dataset.phase = ph;
    sel.setAttribute('aria-label', label + ' のフェーズ');
    PL.EST_PHASES.forEach(([k, text]) => {
      if (k === 'billed' && !billed) return;
      const o = new Option(k === 'billed' ? PL.sumLabel(i) : text, k);
      if (k === 'billed') o.disabled = true;
      sel.appendChild(o);
    });
    sel.value = ph;
    sel.addEventListener('change', async () => {
      const next = sel.value;
      sel.disabled = true;
      try { await PipelineApi.setPhase(i.series_id, next); toast('「' + PL.phaseLabel(next) + '」にしました'); await done(next); }
      catch (e) { sel.value = ph; sel.disabled = false; msg.textContent = 'フェーズを変えられませんでした: ' + errText(e); }
    });
    return sel;
  }
  // 見積を直す（案件の画面の「直す」）: 下書きはそのまま開く。相手に出した見積は、自動で次の版（中身の写し・下書き）を作って開く。
  //   前に出した版は記録として残る。新しい版を共有かダウンロードするまでは、請求の額も前の版のまま
  async function editEstimate(i, btn, msg) {
    const open = id => { location.hash = (i.kind === 'teikei' ? '#teikei/' : '#estimate/') + id; };
    if (i.draft) { open(i.id); return; }
    if (i.invoice && !(await askPopup('この見積は請求書 ' + i.invoice.number + ' に載っています。直しても、出した請求書の金額は変わりません。新しい版を作って直しますか？', { title: '見積を直す', okLabel: '新しい版を作る', id: 'est-fix-ask' }))) return;
    btn.disabled = true;
    msg.textContent = '';
    try {
      const row = await EstimatesApi.get(i.id);
      if (!row) throw new Error('見積が見つかりませんでした');
      const d = await EstimatesApi.createDraft({ id: row.case_id }, row);
      toast('第' + d.version + '版を作りました。直して共有かダウンロードすると、相手に出した版になります');
      open(d.id);
    } catch (e) { msg.textContent = '新しい版を作れませんでした: ' + errText(e); }
    finally { btn.disabled = false; }
  }

  // 読み直して描く（フェーズ・請求書が変わったあと。絞り込みはそのまま）
  async function reload() {
    const s = st;
    const d = await PipelineApi.load();
    if (st !== s) return;
    s.today = CaseLogic.jstYmd(Date.now());
    s.all = PL.items(d.estimates, d.cases, d.phases, d.clients, d.invoices, s.today);
    s.list = s.caseId ? s.all.filter(i => i.case_id === s.caseId) : s.all;
    render();
  }
  async function show(caseId) {
    st = null;
    showScreen('estimates');
    renderTabs();
    $('pl-msg').textContent = '';
    $('pl-list').replaceChildren();
    $('pl-filter').replaceChildren();
    $('pl-back').hidden = !caseId;
    $('pl-new').hidden = !caseId;
    $('pl-title').textContent = '見積';
    $('pl-sub').textContent = '';
    const s = { caseId: caseId || null, caseRow: null, all: [], list: [], filter: '', month: '', today: '' };
    try {
      if (caseId) {
        s.caseRow = await CasesApi.get(caseId);
        if (!s.caseRow) { toast('案件が見つかりませんでした'); location.replace('#cases'); return; }
        $('pl-sub').textContent = CaseLogic.placeName(s.caseRow);
        $('pl-back').href = '#case/' + caseId;
      }
      st = s;
      await reload();
    } catch (e) { $('pl-msg').textContent = '見積を読み込めませんでした: ' + errText(e); }
  }
  let wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    $('pl-new').addEventListener('click', () => { if (st && st.caseRow) CaseUi.newEstimate(st.caseRow, $('pl-new'), $('pl-msg')); });
    $('pl-month').addEventListener('change', () => { if (st) { st.month = $('pl-month').value; render(); } });
  }
  return { show: id => { wire(); return show(id); }, phaseControl, editEstimate };
})();
