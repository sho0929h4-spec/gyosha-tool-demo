// js/save-guard.js — 同時に 2 人（か 2 つの画面）が同じ書類を直した時に、黙って上書きしない（2026-11-27 決定）
//   保存は「この画面が知っている updated_at のままなら」直す。0 件なら行を読み直して理由を分け、保存せずに案内する
//   updated_at は DB が返した文字列のまま持ち回る（本物はマイクロ秒まである。Date に直して作り直すと合わなくなる）
const SaveGuard = (() => {
  // 0 件だった理由。cur = 読み直した行（無ければ null）、known = この画面が知っている updated_at
  //   gone = 消された／issued = 見積をもう出してある（RLS で直せない）／stale = 先に直された／denied = どれでもない（権限など。ふつうの失敗として返す）
  const why = (table, cur, known) => (!cur ? 'gone' : table === 'estimates' && cur.status !== 'draft' ? 'issued' : cur.updated_at !== known ? 'stale' : 'denied');
  // 理由 → { short: 帯と toast の文, ask: ポップアップの文, ok: OK のボタン }
  function text(table, k) {
    const n = table === 'cases' ? '案件' : '書類';
    return {
      gone: { short: 'この' + n + 'は消されています', ask: 'ほかの人（か別の画面）が、この' + n + 'を消しました。今この画面で直した分は保存できません', ok: 'この画面を閉じる' },
      issued: { short: 'この見積はもう出してあります', ask: 'この見積はもう出してあります。直すときは、案件の画面の「金額・項目を直す」から', ok: '読み込み直す' },
      stale: { short: 'ほかの人が先に直しました', ask: 'ほかの人（か別の画面）が、この' + n + 'を先に直しました。読み込み直すと、今この画面で直した分は消えます', ok: '読み込み直す' }
    }[k];
  }
  const lost = new WeakMap(); // もう保存できないと分かった行 → その時の失敗（自動保存のたびに DB へ聞き直さない）
  const unsure = new WeakMap(); // 返事が届かなかった保存（届いたかどうか分からない）: 行 → その時に送った中身
  const NET = /Failed to fetch|NetworkError|Load failed/i;
  // 中身が同じか（DB は jsonb のキーの順を変えるので、順は見ない）
  const canon = v => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {}) : v);
  const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

  // row = 画面が持っている行（id・updated_at）。直せたら row.updated_at を返ってきた値に替え、返った行（cols の列。既定は updated_at だけ）を返す
  async function update(table, row, patch, cols) {
    if (lost.has(row)) throw lost.get(row);
    let r;
    try { r = await sb.from(table).update(patch).eq('id', row.id).eq('updated_at', row.updated_at).select(cols || 'updated_at'); }
    catch (e) { unsure.set(row, patch); throw e; }
    if (r.error) { if (NET.test(r.error.message || '')) unsure.set(row, patch); throw r.error; }
    if (r.data.length) { unsure.delete(row); row.updated_at = r.data[0].updated_at; return r.data[0]; }
    // 前の保存の返事が届かなかった（電波が悪い現場）: DB の中身が、その時に送った物と同じなら、届いていたのは自分の保存 → その updated_at で続ける（「ほかの人が先に直しました」と言って、入力を捨てさせない）
    const sent = unsure.get(row);
    if (sent) {
      unsure.delete(row);
      const keys = Object.keys(sent);
      const m = await sb.from(table).select(['updated_at'].concat(keys).join(',')).eq('id', row.id).maybeSingle();
      if (!m.error && m.data && keys.every(k => same(m.data[k], sent[k]))) { row.updated_at = m.data.updated_at; return update(table, row, patch, cols); }
    }
    const c = await sb.from(table).select(table === 'estimates' ? 'updated_at,status' : 'updated_at').eq('id', row.id).maybeSingle();
    if (c.error) throw c.error;
    const k = why(table, c.data, row.updated_at);
    if (k === 'denied') throw Object.assign(new Error('permission denied'), { code: '42501' });
    const t = text(table, k), e = Object.assign(new Error(t.short), { lost: t });
    lost.set(row, e);
    throw e;
  }

  // 保存の catch から呼ぶ（s = その画面の保存の状態）。先に直されていた時だけ: 帯の文（label）を替えて、案内を出す
  //   OK = 今の画面を開き直す（この画面で直した分は捨てる）／× = そのまま見る（保存はしない。直すと、また同じ案内）
  function ask(e, s) {
    if (!e || !e.lost) return;
    s.lost = e.message;
    if (App.leaving()) { s.dirty = false; return; } // 画面を離れる時は出さない（知らせは呼んだ側の toast）。もう保存できないので、次に離れる時にまた試さない
    if ($('ask-pop')) return; // 重ねない（askPopup は開いているポップアップを閉じてしまう）
    askPopup(e.lost.ask, { title: '保存していません', okLabel: e.lost.ok, id: 'lost-ask' }).then(ok => {
      if (!ok) return;
      s.dirty = false; // 開き直す前の保存（App.onLeave）で、もう一度試さない
      App.route();
    });
  }
  // 保存の状態の文（各画面の上の帯）
  const label = s => (s.lost ? '保存していません: ' + s.lost : s.err ? '保存できませんでした（' + s.err + '）' : s.saving ? '保存中…' : s.savedAt ? '自動保存 ' + s.savedAt : '');
  return { why, update, ask, label, same };
})();
if (typeof module !== 'undefined') module.exports = SaveGuard;
