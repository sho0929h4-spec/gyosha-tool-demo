// tools/demo/demo.js — デモ（dist-demo）だけに入るファイル。js/fake-sb.js（偽バックエンド）のすぐ後に読む。
//   上に「デモ」の帯（申し込む・値段を見る）・ログイン画面は「デモに入る」ボタンだけ（メールとパスワードは使わない）・設定に「デモのデータを最初に戻す」
//   初めて入る人には見本（案件3件・報告書・見積書・工事掲示・図面・日報）を入れる（下の seedSamples）
(function () {
  const $ = id => document.getElementById(id);
  const APPLY = 'https://app.timerich.win/#apply';
  const band = document.createElement('div');
  band.id = 'demo-band';
  band.textContent = 'デモ: 入れたデータはこの端末のブラウザの中にだけ残ります（会社の本当のデータにはつながりません）';
  band.style.cssText = 'background:#fff7e0;border-bottom:1px solid #e6c766;color:#5a4500;font-size:12px;padding:8px 16px;text-align:center;overflow-wrap:anywhere';
  // 本番への道（どの画面からも見える）。別のタブで開く（デモの書きかけを残す）
  const bandLink = (id, href, text) => {
    const a = document.createElement('a');
    a.id = id;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = text;
    a.style.cssText = 'display:inline-block;padding:6px 8px 0;color:inherit;font-size:13px;font-weight:700;text-decoration:underline';
    return a;
  };
  band.append(document.createElement('br'), bandLink('demo-band-apply', APPLY, '申し込む'), bandLink('demo-band-price', 'info/about.html#price', '値段を見る'));
  document.body.prepend(band);

  /* ===== 見本（決定書 D10） =====
     物件・会社・人の名前はどれも「見本」の付く架空のもの。住所・電話も架空。金額は切りのよい架空の数字（自社の単価は使わない）。
     写真と図面は本物を使わず、端末の中で canvas に描いた絵（「見本の写真」「見本の図面」と入れる）。
     入れるのは、この端末で初めて「デモに入る」を押したときと「最初に戻す」の後だけ（前から使っている人のデータには足さない）。
     形は画面が保存するものと同じにするため、画面と同じ部品（〇〇Logic.newData・〇〇Api・Files.upload）で作る */
  let fresh = localStorage.getItem('gyosha-demo-v1') === null;
  function pic(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('見本の絵を作れませんでした'))), 'image/jpeg', 0.8));
  }
  function tag(g, w, h, text) {
    g.font = 'bold ' + Math.round(h / 20) + 'px sans-serif';
    const tw = g.measureText(text).width + h / 15;
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fillRect(w - tw, h - h / 11, tw, h / 11);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w - tw / 2, h - h / 22);
  }
  // 部屋の写真ふうの絵（壁・巾木・床）。o = { wall, floor, stains: [[x, y, r]]（しみ。割合）, bare（壁紙をはがした下地）, sheet（床の養生シート） }
  const room = o => pic(800, 600, (g, w, h) => {
    g.fillStyle = o.wall || '#e9e4d8';
    g.fillRect(0, 0, w, h);
    if (o.bare) {
      g.fillStyle = '#cfc8b4';
      g.fillRect(w * 0.1, 0, w * 0.8, h * 0.76);
      g.strokeStyle = '#8d8672';
      g.lineWidth = 3;
      for (let i = 0; i < 3; i++) g.strokeRect(w * (0.1 + i * 0.8 / 3), -5, w * 0.8 / 3, h * 0.76 + 5);
    }
    (o.stains || []).forEach(([x, y, r]) => {
      for (let k = 0; k < 3; k++) {
        g.fillStyle = 'rgba(120,84,40,' + (0.18 + k * 0.1) + ')';
        g.beginPath();
        g.ellipse(x * w + k * 8, y * h - k * 5, r * w * (1 - k * 0.25), r * w * 0.7 * (1 - k * 0.25), 0.3 * k, 0, Math.PI * 2);
        g.fill();
      }
    });
    g.fillStyle = o.floor || '#b08a5a';
    g.fillRect(0, h * 0.78, w, h * 0.22);
    g.fillStyle = '#fff';
    g.fillRect(0, h * 0.755, w, h * 0.03);
    if (o.sheet) {
      g.fillStyle = '#3f7fd0';
      g.beginPath();
      g.moveTo(w * 0.2, h * 0.8); g.lineTo(w * 0.85, h * 0.8); g.lineTo(w * 0.95, h); g.lineTo(w * 0.1, h);
      g.fill();
    }
    tag(g, w, h, '見本の写真');
  });
  // 点検口から見た床下の配管ふうの絵（継手から水が落ちている）
  const pipe = () => pic(800, 600, (g, w, h) => {
    g.fillStyle = '#3b3a36';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8d2c2';
    g.lineWidth = 26;
    g.strokeRect(13, 13, w - 26, h - 26); // 点検口の枠
    g.fillStyle = '#9aa3aa';
    g.fillRect(0, h * 0.62, w, h * 0.06); // 排水管
    g.fillStyle = '#c96a3a';
    g.fillRect(0, h * 0.38, w, h * 0.08); // 給湯管
    g.fillStyle = '#8b8f94';
    g.fillRect(w * 0.47, h * 0.36, w * 0.08, h * 0.12); // 継手
    g.fillStyle = '#6fb7e8';
    [[0.5, 0.54, 9], [0.52, 0.6, 7], [0.49, 0.7, 6]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x * w, y * h, r, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = 'rgba(111,183,232,.45)';
    g.beginPath();
    g.ellipse(w * 0.5, h * 0.86, w * 0.16, h * 0.05, 0, 0, Math.PI * 2);
    g.fill();
    tag(g, w, h, '見本の写真');
  });
  // 間取り図ふうの線画。部屋 = [名前, x, y, 幅, 高さ]（図に対する割合。図面の印の位置もこの数字で決める）
  const ROOMS = [['居室', 0.06, 0.1, 0.5, 0.82], ['キッチン', 0.56, 0.1, 0.38, 0.28], ['廊下', 0.56, 0.38, 0.14, 0.54], ['洗面所', 0.7, 0.38, 0.24, 0.2], ['浴室', 0.7, 0.58, 0.24, 0.2], ['トイレ', 0.7, 0.78, 0.12, 0.14], ['玄関', 0.82, 0.78, 0.12, 0.14]];
  const plan = () => pic(1200, 850, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = '#222';
    g.lineWidth = 4;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '28px sans-serif';
    ROOMS.forEach(([n, x, y, rw, rh]) => { g.strokeRect(x * w, y * h, rw * w, rh * h); g.fillText(n, (x + rw / 2) * w, (y + rh / 2) * h); });
    g.lineWidth = 9;
    g.strokeRect(0.06 * w, 0.1 * h, 0.88 * w, 0.82 * h); // 外の壁
    g.textAlign = 'left';
    g.font = 'bold 30px sans-serif';
    g.fillText('見本の図面', 0.06 * w, 0.05 * h);
  });

  async function seedSamples() {
    const f = window.__fake, org = f.db.orgs[0], me = f.db.memberships[0];
    const ok = r => { if (r.error) throw r.error; return r.data; };
    const RL = ReportLogic, EL = EstimateLogic, RED = '#e53935';
    const at = n => new Date(Date.now() + n * 86400000), day = n => EL.ymd(at(n)), now = new Date().toISOString();
    // 会社の住所・電話（見積書・工事掲示に出る）。本物では設定の画面で入れる所。記録（audit_log）を残さないよう偽物の中を直接書く
    Object.assign(org, { address: '見本県見本市見本町 1-2-3', tel: '000-0000-0000' });
    f.save();

    const addCase = async c => CasesApi.create(Object.assign(c, { address: '見本県見本市見本町 4-5-6', client_id: await CasesApi.ensureClient(c.client_name, c.client_contact, '') }));
    // 報告書: 先に行を作り、写真を {会社}/reports/{報告書}/ に置いてから中身を入れる（js/report-ui.js と同じ置き方）。pdf_at があると案件の画面からプレビューが開く
    async function addReport(c, workType, n, d, photos) {
      const row = ok(await sb.from('reports').insert({ case_id: c.id, work_type: workType }).select().single());
      const list = [];
      for (const [blob, phase, caption, marks] of photos) {
        const path = org.id + '/reports/' + row.id + '/' + newId() + '.jpg';
        await Files.upload(path, await blob, 'image/jpeg', 'photo');
        list.push({ path, phase, caption, marks: PhotoMarks.normalize(marks) });
      }
      ok(await sb.from('reports').update({ data: Object.assign(RL.newData(c, at(n)), d, { workChecklist: RL.listOf('check').slice(), pdf_at: now }), photos: list }).eq('id', row.id));
    }
    // 見積書: lines = [摘要, 詳細, 数量, 単位, 原価の単価]。販売は利益率 pct で出す（画面で数量を入れたときと同じ式）。made = 紙面を見た（番号あり）
    async function addEstimate(c, subject, pct, lines, made) {
      const data = Object.assign(EL.newData(c, org, me, new Date()), { subject, profit_pct: pct,
        lines: lines.map(([description, detail, quantity, unit, cost]) => EL.setQuantity(Object.assign(EL.costRow(description, unit, cost), { detail }), quantity, pct)) });
      if (made) data.pdf_at = now;
      ok(await sb.from('estimates').insert({ case_id: c.id, kind: 'normal', number: made ? await EstimatesApi.nextNumber() : '', data }));
    }
    // 図面: marks = [形, 部位, 点, 材料, 場所, 数量, 単位]
    async function addDrawing(c, marks) {
      const row = ok(await sb.from('drawings').insert({ case_id: c.id }).select().single());
      const path = org.id + '/drawings/' + row.id + '/' + newId() + '.jpg';
      await Files.upload(path, await plan(), 'image/jpeg', 'drawing');
      ok(await sb.from('drawings').update({ image_path: path, marks: DrawingLogic.normalize(marks.map(([type, part, pts, label, place, qty, unit]) => ({ type, part, points: pts.map(([x, y]) => ({ x, y })), label, place, qty, unit }))) }).eq('id', row.id));
      // 図面には「PDF を作った」の印が無い。ダウンロードの記録を付けて外すと、未送付のまま案件の画面からプレビューが開く（js/case-ui.js の made）
      await DocsApi.record(c.id, 'drawing', row.id, 'download');
      await DocsApi.undoAll('drawing', row.id);
    }

    // 案件の一覧は新しい順なので、いちばん上に出したい案件を最後に入れる
    // 1) 進行中: これから工事（工事掲示・見積書の下書き）
    const c3 = await addCase({ name: '見本コーポ', room: '301', client_name: '見本管理（株）', client_contact: '見本 太郎',
      memo: '鍵：管理室で借りる\n駐車：来客用に 1 台', survey_at: new Date(day(-3) + 'T14:00:00').toISOString(), work_start: day(3), work_end: day(4) });
    await addEstimate(c3, '見本コーポ 301号室 給湯管の交換工事', 25, [['給湯管の交換（洗面所の床下）', '', 1, '式', 40000], ['床の開口・復旧', '', 1, 'か所', 16000], ['交通費', '', 2, '台', 2400]], false);
    const nd = Object.assign(NoticeLogic.newData(c3, new Date(), org), { workName: '給湯管の交換工事', waterRooms: '301', timeStart: '09:00', timeEnd: '17:00', pdf_at: now });
    Object.assign(nd.workTypes, { noise: true, water: true });
    ok(await sb.from('notices').insert({ case_id: c3.id, data: nd }));

    // 2) 原状回復: 工事が終わった（工事の報告書・見積書・図面）
    const c2 = await addCase({ name: '見本ハイツ', room: '105', client_name: '見本ホーム（株）', client_contact: '見本 花子', memo: '', work_start: day(-9), work_end: day(-8) });
    await addDrawing(c2, [['rect', 'ceiling', [[0.08, 0.13], [0.54, 0.89]], 'クロス張替', '居室', '15', '㎡'], ['line', 'wall', [[0.06, 0.92], [0.06, 0.1], [0.56, 0.1]], 'クロス張替', '居室', '40', '㎡'],
      ['rect', 'floor', [[0.72, 0.4], [0.92, 0.56]], 'CF 張替', '洗面所', '4', '㎡'], ['rect', 'floor', [[0.2, 0.55], [0.36, 0.72]], '床の補修', '居室', '1', 'か所']]);
    await addEstimate(c2, '見本ハイツ 105号室 原状回復工事', 25, [['クロス張替', '居室の壁', 40, '㎡', 800], ['クロス張替', '居室の天井', 15, '㎡', 800], ['クッションフロア張替', '洗面所', 4, '㎡', 2400],
      ['床の補修', '居室', 1, '式', 16000], ['ハウスクリーニング', '', 1, '式', 24000], ['養生・廃材の片付け', '', 1, '式', 10400]], true);
    await addReport(c2, 'work', -8, { ts: '09:00', te: '16:30', items: ['その他', '居室', '洗面所', '天井', '壁', '床'], free: { 'その他': 'クロス張替・床の張替' },
      f1: '居室の壁と天井のクロスを張り替えた。洗面所の床（クッションフロア）を張り替えた。居室の床のきずを補修し、最後に全体を清掃した。',
      afterStatusSel: RL.AFTER_STATUS[0], note: '鍵は見本ホーム（株）へお返ししました。' },
    [[room({ wall: '#ddd5c0', floor: '#8f7550', stains: [[0.3, 0.35, 0.1], [0.68, 0.5, 0.07]] }), 'wbefore', '作業前（居室の壁）', [{ type: 'circle', x: 0.16, y: 0.2, w: 0.3, h: 0.3, color: RED }]],
      [room({ bare: true }), 'wduring', '壁紙をはがした所', []], [room({ wall: '#f6f4ee', floor: '#c9a877' }), 'wafter', '作業後', []]]);

    // 3) 漏水調査: 調査が終わった（漏水調査の報告書・見積書・図面）
    const c1 = await addCase({ name: '見本マンション', room: '203', client_name: '見本管理（株）', client_contact: '見本 太郎', memo: '', survey_at: new Date(day(-5) + 'T10:00:00').toISOString() });
    await addDrawing(c1, [['rect', 'floor', [[0.72, 0.4], [0.84, 0.5]], '給湯管の継手（漏水）', '洗面所', '1', 'か所'], ['line', 'wall', [[0.7, 0.4], [0.7, 0.58]], '壁のしみ', '洗面所', '2', 'm'], ['text', 'floor', [[0.88, 0.54]], '点検口']]);
    await addEstimate(c1, '見本マンション 203号室 漏水調査', 25, [['漏水調査', '目視・耐圧テスト・排水テスト', 1, '式', 24000], ['点検口から床下の確認', '', 1, 'か所', 8000], ['報告書の作成', '', 1, '式', 4000], ['交通費', '', 1, '台', 2400]], true);
    await addReport(c1, 'investigate', -5, { ts: '10:00', te: '11:30', items: ['目視確認', '耐圧テスト（給湯管）', '排水テスト', '点検口から床下確認'], places: { '排水テスト': ['洗面所', '浴室'] },
      leak: RL.LEAK[2], leakAction: RL.LEAK_ACTION[0][0], f2: '洗面所の床下にある給湯管の継手からの水漏れ',
      reason: '給湯管の耐圧テストで圧力が下がり、点検口から継手のまわりのぬれを確かめたため。排水テストでは水漏れなし。',
      f1: '洗面所の壁の下の方と床にしみを確認。給湯管・排水の順にテストを行い、点検口から床下の配管を確かめた。',
      f4: '給湯管の継手の交換と、ぬれた壁・床の復旧工事が必要です。' },
    [[room({ stains: [[0.55, 0.6, 0.16], [0.4, 0.66, 0.08]] }), 'wbefore', '洗面所の壁のしみ', [{ type: 'circle', x: 0.3, y: 0.42, w: 0.46, h: 0.34, color: RED }]],
      [pipe(), 'wduring', '点検口から見た床下の給湯管', [{ type: 'arrow', x1: 0.74, y1: 0.2, x2: 0.56, y2: 0.36, color: RED }, { type: 'text', x: 0.62, y: 0.1, text: 'ここから水漏れ', color: RED }]],
      [room({ stains: [[0.55, 0.6, 0.16], [0.4, 0.66, 0.08]], sheet: true }), 'wafter', '床に養生をした所', []]]);

    // 日報（今日・見本の2現場）
    ok(await sb.from('daily_reports').insert(Object.assign(DailyLogic.newData(new Date(), me), { sites: [c1, c2].map(c => ({ case_id: c.id, label: CaseLogic.placeName(c) })),
      notes: '見本マンション 203号室: 漏水調査の報告書と見積書を見本管理（株）へ送る。\n見本ハイツ 105号室: 原状回復の工事が完了。' })));
  }

  // ログイン画面: メールとパスワードの欄を隠し、「デモに入る」だけにする
  $('login-form').hidden = true;
  $('forgot').hidden = true;
  const box = document.createElement('div');
  box.className = 'body';
  box.style.padding = '0';
  const go = document.createElement('button');
  go.type = 'button';
  go.id = 'demo-enter';
  go.className = 'btn';
  go.textContent = 'デモに入る';
  const msg = document.createElement('div');
  msg.className = 'msg err';
  go.addEventListener('click', async () => {
    go.disabled = true;
    try {
      const { data } = window.__fake.signInDemo();
      // 見本を入れられなくても中には入れる（空の状態から試せる）
      if (fresh) { fresh = false; try { await seedSamples(); } catch (e) { console.warn('見本を入れられませんでした', e); } }
      await App.signedIn(data.user);
    } catch (e) { msg.textContent = '入れませんでした: ' + errText(e); }
    finally { go.disabled = false; }
  });
  const note = document.createElement('div');
  note.className = 'hint';
  note.style.textAlign = 'center';
  note.textContent = 'ログインは要りません。見本の案件が入っています。開くだけで報告書・見積書の PDF まで見られます。';
  // 本番への道: 新規のお申し込み（本番のログイン画面の「はじめての方」）
  const apply = document.createElement('a');
  apply.id = 'demo-apply';
  apply.className = 'textlink';
  apply.href = APPLY;
  apply.textContent = '使ってみたい方: 新規のお申し込みはこちら';
  box.append(go, msg, note, apply);
  $('login-form').after(box);

  // 設定: デモのデータを最初に戻す（消して読み込み直す → 次に「デモに入る」を押すと見本が入る）
  const reset = document.createElement('div');
  reset.className = 'card';
  reset.id = 'demo-reset';
  const t = document.createElement('div');
  t.className = 'card-t';
  t.textContent = 'デモのデータ';
  const d = document.createElement('div');
  d.className = 'card-d';
  d.textContent = 'この端末に入れた案件・報告書・写真を全部消して、見本だけが入った最初の状態に戻します。';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ghost sm';
  b.id = 'demo-reset-btn';
  b.textContent = 'デモのデータを最初に戻す';
  b.addEventListener('click', async () => {
    if (!(await askPopup('この端末のデモのデータを全部消して、見本だけが入った最初の状態に戻しますか？', { title: 'デモのデータを最初に戻す', okLabel: '最初に戻す', danger: true, id: 'demo-reset-ask' }))) return;
    await window.__fake.reset();
    location.replace(location.pathname + '#login');
    location.reload();
  });
  reset.append(t, d, b);
  $('set-extra').appendChild(reset);
})();
