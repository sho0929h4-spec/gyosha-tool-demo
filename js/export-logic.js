// js/export-logic.js — 設定の「データを書き出す」の、画面に触らない部分（UMD: window.ExportLogic / module.exports。tests/zip.test.js）
//   CSV（Excel で開ける形）・保存するファイルの名前・写真を 150MB までで区切る・案件の一覧と写真の対応表・はじめに.txt
(function (root) {
  const inNode = typeof module !== 'undefined' && module.exports;
  const CL = () => (inNode ? require('./case-logic.js') : root.CaseLogic);
  const str = v => String(v == null ? '' : v);
  const BOM = '﻿';
  const CHUNK = 150 * 1024 * 1024; // 写真の zip 1 つの大きさ（スマホでも保存できる大きさに）
  const KINDS = ['photo', 'drawing']; // ロゴ・社印は入れない（会社の情報の画面から取り直せる）

  // CSV の 1 つの値: 頭が = + - @（とタブ・改行）なら ' を付ける（Excel が数式として動かさないように）。カンマ・改行・" を含めば " で囲む
  function csvCell(v) {
    let s = str(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  // rows = [[値, …], …] → 頭に BOM を付けた文字（Excel が UTF-8 と分かるように）。行の終わりは CRLF
  const csv = rows => BOM + rows.map(r => r.map(csvCell).join(',') + '\r\n').join('');

  const ymd = v => (v ? CL().jstYmd(v) : '');
  // 日本時間の 'YYYY-MM-DD HH:MM'
  const ymdhm = v => { const t = new Date(v).getTime(); return !v || isNaN(t) ? '' : new Date(t + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' '); };

  // 保存するファイルの名前: 現場管理ツール_<会社名>_<種類>_<YYYYMMDD>.zip。名前に使えない文字は取り、全部で 60 字まで（会社名を切る）
  function fileName(orgName, kind, when) {
    const tail = '_' + kind + '_' + ymd(when || Date.now()).replace(/-/g, '') + '.zip';
    const name = str(orgName).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/^\.+/, '') || '会社';
    const head = '現場管理ツール_';
    return head + Array.from(name).slice(0, Math.max(1, 60 - Array.from(head).length - Array.from(tail).length)).join('') + tail; // 頭の長さは数えて引く（名前を変えても 60 字を超えない）
  }
  // zip の中の名前: パスから頭の会社の id の段を取る（'<会社>/reports/<書類>/<名前>.jpg' → 'reports/<書類>/<名前>.jpg'）
  const inner = path => str(path).split('/').slice(1).join('/');

  // 台帳 files の行を古い順に並べ、max バイトまでで区切る → [{ files, bytes, from, to }]（from・to は日本時間の日）。写真と図面の絵だけ
  function chunks(files, max) {
    const lim = max || CHUNK, out = [];
    const list = files.filter(f => KINDS.includes(f.kind)).sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)) || str(a.path).localeCompare(str(b.path)));
    for (const f of list) {
      let c = out[out.length - 1];
      const n = Number(f.bytes) || 0;
      if (!c || (c.files.length && c.bytes + n > lim)) out.push(c = { files: [], bytes: 0, from: ymd(f.created_at), to: '' });
      c.files.push(f);
      c.bytes += n;
      c.to = ymd(f.created_at);
    }
    return out;
  }
  const mb = n => (n < 1024 * 1024 ? '1MB より小さい' : '約 ' + Math.round(n / 1024 / 1024) + 'MB');
  // ボタンの文: 「写真 その 1（2026-10-01〜2026-10-20・83 枚・約 140MB）」
  const chunkLabel = (c, i) => '写真 その ' + (i + 1) + '（' + (c.from === c.to ? c.from : c.from + '〜' + c.to) + '・' + c.files.length + ' 枚・' + mb(c.bytes) + '）';

  // 案件の一覧.csv
  function casesCsv(cases) {
    const head = ['物件名', '号室', '住所', '元請', '担当', '登録日', '調査日時', '工事日（開始）', '工事日（終了）', '片付けた日'];
    const list = [...cases].sort((a, b) => str(a.created_at).localeCompare(str(b.created_at))); // 登録の古い順
    return csv([head, ...list.map(c => [c.name, c.room, c.address, c.client_name, c.client_contact, ymd(c.created_at), ymdhm(c.survey_at), c.work_start, c.work_end, ymd(c.archived_at)])]);
  }
  // 写真の対応表.csv: zip の中の名前 → 物件名・号室・書類の種類・説明・登録日。files = 台帳（写真ごとの登録日。無ければ書類の登録日）
  function photosCsv(reports, drawings, cases, files) {
    const caseOf = new Map(cases.map(c => [c.id, c]));
    const at = new Map((files || []).map(f => [f.path, f.created_at]));
    const rows = [['ファイル', '物件名', '号室', '書類の種類', '説明', '登録日']];
    const add = (path, doc, kind, caption) => {
      const c = caseOf.get(doc.case_id) || {};
      rows.push([inner(path), c.name, c.room, kind, caption, ymd(at.get(path) || doc.created_at)]);
    };
    reports.forEach(r => (Array.isArray(r.photos) ? r.photos : []).forEach(p => { if (p && p.path) add(p.path, r, '報告書', p.caption); }));
    drawings.forEach(d => { if (d.image_path) add(d.image_path, d, '図面', ''); });
    return csv(rows);
  }
  // はじめに.txt（メモ帳でも文字化けしないよう、頭に BOM・行の終わりは CRLF）。counts = [['案件', 12], …]
  function readme(orgName, when, counts) {
    return BOM + [
      '現場管理ツールから書き出したデータです。',
      '会社名: ' + str(orgName),
      '書き出した日時: ' + ymdhm(when) + '（日本時間）',
      '',
      '入っている物',
      '・案件の一覧.csv … 案件の一覧です。Excel で開けます。',
      '・写真の対応表.csv … 写真と図面の絵が、どの物件のどの書類の物かの表です。Excel で開けます。',
      '・data.json … 全部の文字のデータです（' + counts.map(([k, n]) => k + ' ' + n + ' 件').join('・') + '）。ほかの道具に移す時に使います。',
      '',
      '写真と図面の絵は、この zip には入っていません。設定の「データを書き出す」の「写真 その 1」などのボタンで、別に保存します。',
      '振込先は入れていません。'
    ].join('\r\n') + '\r\n';
  }

  const api = { BOM, CHUNK, csvCell, csv, fileName, inner, chunks, chunkLabel, casesCsv, photosCsv, readme };
  if (inNode) module.exports = api;
  else root.ExportLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
