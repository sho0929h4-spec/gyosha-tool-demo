// js/cases-ui.js — 02 案件一覧: 検索（物件名・号室・元請。#cases/of/{言葉} で、探す言葉を入れて開く＝請求の画面の元請の名前から）・新しい順・書類の数の札・＋案件を登録
//   片付けた案件（archived_at）は出さない。一覧の下の「片付けた案件を見る（n 件）」で片付けた案件だけの一覧に替わる（開くたびにふだんの一覧から）
const CasesUi = (() => {
  let all = [], counts = {}, wired = false, tidy = false; // tidy = 片付けた案件の一覧を見ている
  const DOC_TAGS = [['report', '報告書']];
  function render() {
    const host = $('cases-list');
    const gone = CaseLogic.listed(all, true, '').length, sw = $('cases-tidy');
    if (!gone) tidy = false;
    sw.hidden = !gone;
    sw.textContent = tidy ? 'ふだんの一覧に戻る' : '片付けた案件を見る（' + gone + ' 件）';
    const list = CaseLogic.listed(all, tidy, $('cases-q').value);
    host.replaceChildren();
    if (tidy) host.appendChild(mk('div', 'sec-t', '片付けた案件'));
    if (!CaseLogic.listed(all, tidy, '').length) { host.appendChild(mk('div', 'empty', 'まだ案件がありません。下の「＋ 案件を登録」から登録してください')); return; }
    if (!list.length) { host.appendChild(mk('div', 'empty', '見つかりませんでした')); return; }
    list.forEach(c => {
      const a = mk('a', 'item');
      a.href = '#case/' + c.id;
      a.appendChild(mk('div', 'item-t', CaseLogic.placeName(c)));
      a.appendChild(mk('div', 'item-s', (c.client_name || '（元請なし）') + ' ・ ' + CaseLogic.md(c.created_at) + ' 登録'));
      const n = counts[c.id] || {};
      const tags = mk('div', 'tags');
      DOC_TAGS.forEach(([k, label]) => { if (n[k]) tags.appendChild(mk('span', 'tag', label + ' ' + n[k])); });
      if (tags.children.length) a.appendChild(tags);
      host.appendChild(a);
    });
    host.appendChild(mk('div', 'empty', '新しい順'));
  }
  async function show(q) {
    if (!wired) {
      wired = true;
      $('cases-q').addEventListener('input', render);
      $('cases-tidy').addEventListener('click', () => { tidy = !tidy; render(); window.scrollTo(0, 0); });
    }
    tidy = false;
    if (q !== undefined) $('cases-q').value = q;
    showScreen('cases');
    $('cases-msg').textContent = '';
    try {
      [all, counts] = await Promise.all([CasesApi.listAll(), CasesApi.docCounts()]);
    } catch (e) {
      $('cases-msg').textContent = '案件を読み込めませんでした: ' + errText(e);
    }
    render();
    BillingUi.band(); // 請求書を作る時期の知らせ（管理者だけ。待たない）
  }
  return { show };
})();
