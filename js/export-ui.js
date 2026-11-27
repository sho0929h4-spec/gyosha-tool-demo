// js/export-ui.js — 05 設定（管理者だけ）: 「データを書き出す」（#set-export）。会社のデータを、手元に zip で保存する（有料プランをやめる前の控え）
//   文字のデータ = 1 つの zip（data.json・案件の一覧.csv・写真の対応表.csv・はじめに.txt）。読むのはいつもの接続 sb（RLS で自社の行だけが返る）
//   写真 = 台帳 files の photo・drawing を古い順に 150MB までで区切り、区切りごとに 1 つの zip。押した時に 1 枚ずつ取りに行く（取れない 1 枚は飛ばして、終わりに名前を出す）
//   隠すのは使いやすさのためだけ（書き出しは読むだけ。本当の壁は RLS）。zip は js/zip.js、CSV と名前の規則は js/export-logic.js
const ExportUi = (() => {
  const EL = ExportLogic;
  const TABLES = ['clients', 'cases', 'reports', 'estimates', 'estimate_phases', 'notices', 'drawings', 'daily_reports', 'invoices', 'doc_shares'];
  const COUNT = [['cases', '案件'], ['reports', '報告書'], ['estimates', '見積書'], ['notices', '工事掲示'], ['drawings', '図面'], ['daily_reports', '日報'], ['invoices', '請求書']];
  let files = [], busy = false, stop = false;
  const msg = (text, good) => { const e = $('exp-msg'); e.textContent = text || ''; e.className = 'msg' + (text ? (good ? ' ok' : ' err') : ''); };
  // 保存（PDF のダウンロード js/preview-ui.js と同じやり方）
  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = mk('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // 書き出しの間は、ほかのボタンを押せなくする（「やめる」は写真の時だけ出す）
  function setBusy(v, photos) {
    busy = v;
    stop = false;
    $('set-export').querySelectorAll('button').forEach(b => { if (b.id !== 'exp-stop') b.disabled = v; });
    $('exp-run').hidden = !v;
    $('exp-stop').hidden = !photos;
    $('exp-stop').disabled = false;
  }

  async function exportText() {
    setBusy(true, false);
    msg('');
    $('exp-prog').textContent = '読み込んでいます…';
    try {
      const when = new Date();
      // 振込先と支払いの番号は入れない（手元のファイルは、メールなどで外に出やすい）
      const { bank, stripe_customer, ...org } = ctx.org;
      const data = { orgs: [org] };
      for (const t of TABLES) data[t] = await sbAll(() => sb.from(t).select('*'));
      data.invoices.forEach(v => { if (v.data && v.data.issuer) delete v.data.issuer.bank; }); // 請求書に写してある、発行した時の振込先も外す
      const zip = await Zip.build([
        { name: 'はじめに.txt', data: EL.readme(ctx.org.name, when, COUNT.map(([t, label]) => [label, data[t].length])) },
        { name: '案件の一覧.csv', data: EL.casesCsv(data.cases) },
        { name: '写真の対応表.csv', data: EL.photosCsv(data.reports, data.drawings, data.cases, files) },
        { name: 'data.json', data: JSON.stringify(data, null, 2) }
      ], when);
      save(zip, EL.fileName(ctx.org.name, 'データ', when));
      msg('文字のデータを保存しました', true);
    } catch (e) { msg('書き出せませんでした: ' + errText(e)); }
    finally { setBusy(false); }
  }

  async function exportPhotos(c, i) {
    setBusy(true, true);
    msg('');
    const prog = $('exp-prog'), n = c.files.length, got = [], failed = [];
    prog.textContent = n + ' 枚中 0 枚';
    try {
      for (const f of c.files) {
        if (stop) break;
        try {
          const r = await fetch(await signedUrl(f.path));
          if (!r.ok) throw new Error(String(r.status));
          got.push({ name: EL.inner(f.path), data: await r.blob() });
        } catch (e) { failed.push(EL.inner(f.path)); } // 1 枚が取れなくても続ける（終わりに名前を出す。黙って落とさない）
        prog.textContent = n + ' 枚中 ' + (got.length + failed.length) + ' 枚';
      }
      if (stop) { msg('やめました。保存していません'); return; }
      if (!got.length) { msg('写真を 1 枚も取れませんでした。電波の良い所で、もう一度お試しください'); return; }
      $('exp-stop').hidden = true;
      prog.textContent = '1 つのファイルにまとめています…';
      const when = new Date();
      save(await Zip.build(got, when), EL.fileName(ctx.org.name, '写真その' + (i + 1), when));
      if (failed.length) msg('「写真 その ' + (i + 1) + '」を保存しました（' + got.length + ' 枚）。\n取れなかった写真: ' + failed.length + ' 枚（もう一度押すと、取り直します）\n' + failed.join('\n'));
      else msg('「写真 その ' + (i + 1) + '」を保存しました（' + got.length + ' 枚）', true);
    } catch (e) { msg('書き出せませんでした: ' + errText(e)); }
    finally { setBusy(false); }
  }

  // admin = ctx.membership.role === 'admin'。一般にはカードごと出さない
  async function show(admin) {
    const c = $('set-export');
    c.hidden = !admin;
    if (busy) return; // 書き出しの途中に設定を開き直しても、進み具合を消さない
    c.replaceChildren();
    if (!admin) return;
    const text = dBtn('文字のデータ', 'btn ghost sm', exportText), photos = mk('div', 'col-gap'), run = mk('div', 'set-li'), prog = mk('span'), status = mk('div', 'msg');
    text.id = 'exp-text';
    photos.id = 'exp-photos';
    run.id = 'exp-run';
    run.hidden = true;
    prog.id = 'exp-prog';
    prog.setAttribute('role', 'status');
    const stopBtn = dBtn('やめる', 'btn ghost sm', b => { stop = true; b.disabled = true; });
    stopBtn.id = 'exp-stop';
    run.append(prog, stopBtn);
    status.id = 'exp-msg';
    status.setAttribute('role', 'status');
    c.append(mk('div', 'card-t', 'データを書き出す'),
      mk('div', 'card-d', '会社のデータを、このスマホやパソコンに保存します。有料プランをやめる前には、ここで保存しておいてください'),
      text, mk('div', 'hint', '案件・報告書・見積書などの文字です。案件の一覧は Excel で開けます。振込先は入りません'),
      mk('div', 'grp-t', '写真'), mk('div', 'hint', '写真と図面の絵です。量が多いので、いくつかに分けて保存します。Wi-Fi のある所で押してください'),
      photos, run, status);
    photos.appendChild(mk('div', 'hint', '確かめています…'));
    try {
      files = await sbAll(() => sb.from('files').select('path,bytes,kind,created_at').in('kind', ['photo', 'drawing']));
      const list = EL.chunks(files);
      photos.replaceChildren(...(list.length ? list.map((ch, i) => {
        const b = dBtn(EL.chunkLabel(ch, i), 'btn ghost sm', () => exportPhotos(ch, i));
        b.id = 'exp-photo-' + (i + 1);
        b.disabled = busy;
        return b;
      }) : [mk('div', 'hint', '写真はありません')]));
    } catch (e) { photos.replaceChildren(mk('div', 'msg err', '写真の一覧を読み込めませんでした: ' + errText(e))); }
  }
  return { show };
})();
