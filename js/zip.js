// js/zip.js — 圧縮しない zip（store 方式）を作る（UMD: window.Zip / module.exports。tests/zip.test.js）。設定の「データを書き出す」（js/export-ui.js）が使う
//   写真はもう JPEG なので縮まない。圧縮しなければ外の部品が要らない
//   中身を 1 つの大きい配列にまとめない（スマホのメモリを食う）: new Blob([ローカルヘッダ, 中身, …, 中央ディレクトリ, 終端]) の形で、写真の blob をそのまま並べる
//   名前は UTF-8（フラグ 0x0800）。同じ名前が重なったら、後ろに -2・-3 を付ける。4GB か 65535 個を超える物は作らない（zip64 は書かない）
(function (root) {
  const TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    TABLE[n] = c;
  }
  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const MAX = 0xFFFFFFFF;
  const utf8 = s => new TextEncoder().encode(s);
  // zip の中の名前: 頭の / と「..」の段は取る（開いた先のフォルダの外に書かせない）
  const clean = name => String(name).split(/[\\/]+/).filter(s => s && s !== '.' && s !== '..').join('/') || 'file';
  // 同じ名前が前にあれば、拡張子の前に -2・-3 … を付ける
  function unique(name, used) {
    let out = name;
    const dot = name.lastIndexOf('.'), cut = dot > name.lastIndexOf('/') + 1 ? dot : name.length;
    for (let i = 2; used.has(out); i++) out = name.slice(0, cut) + '-' + i + name.slice(cut);
    used.add(out);
    return out;
  }
  // entries = [{ name, data }]（data = Blob・Uint8Array・文字）→ zip の Blob。when = 中のファイルの日時（既定は今）
  async function build(entries, when) {
    if (entries.length > 0xFFFF) throw new Error('ファイルが多すぎて、1 つの zip にできません');
    const d = when || new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [], used = new Set();
    let offset = 0;
    for (const e of entries) {
      const name = utf8(unique(clean(e.name), used));
      const isBlob = typeof Blob !== 'undefined' && e.data instanceof Blob;
      const body = typeof e.data === 'string' ? utf8(e.data) : e.data;
      const size = isBlob ? body.size : body.length;
      const crc = crc32(isBlob ? new Uint8Array(await body.arrayBuffer()) : body); // 1 枚ずつ読んで、読んだ分はすぐ手放す
      // 版 20・フラグ 0x0800（名前は UTF-8）・方式 0（圧縮なし）・時刻・日付・CRC・大きさ 2 つ・名前の長さ・追加の長さ 0
      const meta = new DataView(new ArrayBuffer(26));
      [20, 0x0800, 0, time, date].forEach((v, i) => meta.setUint16(i * 2, v, true));
      meta.setUint32(10, crc, true);
      meta.setUint32(14, size, true);
      meta.setUint32(18, size, true);
      meta.setUint16(22, name.length, true);
      const m = new Uint8Array(meta.buffer);
      const local = new Uint8Array(4 + 26 + name.length);
      local.set([0x50, 0x4B, 3, 4]);
      local.set(m, 4);
      local.set(name, 30);
      const cen = new Uint8Array(46 + name.length);
      const cv = new DataView(cen.buffer);
      cen.set([0x50, 0x4B, 1, 2, 20, 3]); // 作った側 = 版 20・Unix（3）。DOS（0）だと macOS の unzip が名前を古い文字コードとして読み替え、日本語が化ける
      cen.set(m, 6);
      cv.setUint32(38, 0x81A40000, true); // Unix の属性 = 普通のファイル・644（0 のままだと、unzip で開いた物が読めない権限になる）
      cv.setUint32(42, offset, true); // 残り（コメント・ディスク番号）は 0 のまま
      cen.set(name, 46);
      parts.push(local, body);
      central.push(cen);
      offset += local.length + size;
    }
    const cdSize = central.reduce((n, c) => n + c.length, 0);
    if (offset + cdSize + 22 > MAX) throw new Error('大きすぎて、1 つの zip にできません（4GB まで）');
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    end.set([0x50, 0x4B, 5, 6]);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  const api = { build, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Zip = api;
})(typeof window !== 'undefined' ? window : globalThis);
