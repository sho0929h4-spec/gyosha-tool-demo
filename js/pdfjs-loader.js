// js/pdfjs-loader.js — 重いライブラリを押したときに初めて読む（<script> を足す）。部品は外の配信元ではなく、画面と同じ置き場の vendor/ から読む（版・出所・sha384 は vendor/README.md）
//   loadPdfJs() → Promise<pdfjsLib>（仕入見積の PDF・段階④の図面で使う）／ loadXlsx() → Promise<XLSX>（仕入見積の Excel）／ loadTesseract() → Promise<Tesseract>（写真の文字認識）
//   SheetJS は約900KB あるので、ページを開くたびには読まない
//   改ざん検知: 同じ置き場のファイルなので integrity は付けない。代わりに、公開物を作るとき（tools/copy-vendor.sh）に vendor/README.md の sha384 と合わない部品があれば止まる
//   外の配信元は CSP から外してある（tests/csp.test.js）。ここに外の URL を書いても読めない
(function () {
  const V = new URL('vendor/', document.baseURI).href; // 絶対の URL にする（worker の中からも同じ所を指すように）
  const PDFJS = V + 'pdfjs-dist@3.11.174/';
  const XLSX_URL = V + 'xlsx@0.20.3/dist/xlsx.full.min.js'; // 0.18.5 は既知の弱点（CVE-2023-30533・CVE-2024-22363）。npm には新しい版が無いので SheetJS の配布物を置いた
  const TESS = V + 'tesseract.js@5.1.1/dist/';
  // 写真の文字認識: worker・中身（wasm 入りの js）・辞書の場所を全部ここで決める（決めないと tesseract.js が黙って外の CDN に取りに行く）
  //   workerBlobURL:false = worker を blob: で包まず、同じ置き場のファイルをそのまま動かす
  //   日本語の辞書は軽い方（1.5MB。標準は16MB）。初めて読むときに取る。読んだ後は端末に残る
  window.TESS_PATHS = { workerPath: TESS + 'worker.min.js', corePath: V + 'tesseract.js-core@5.1.1', langPath: V + 'tessdata@4.0.0_fast', workerBlobURL: false };
  window.PDFJS_CMAPS = PDFJS + 'cmaps/'; // 埋め込みの無い日本語の書体の PDF を読むため
  const loading = {};
  // 失敗したら次に押したときにもう一度読む
  function load(url, get) {
    if (get()) return Promise.resolve(get());
    if (!loading[url]) {
      loading[url] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => (get() ? resolve(get()) : reject(new Error('読み込めませんでした')));
        s.onerror = () => { s.remove(); reject(new Error('読み込めませんでした。電波の良い所でもう一度お試しください')); };
        document.head.appendChild(s);
      }).catch(e => { delete loading[url]; throw e; });
    }
    return loading[url];
  }
  window.loadPdfJs = () => load(PDFJS + 'build/pdf.min.js', () => window.pdfjsLib).then(lib => {
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.js';
    return lib;
  });
  window.loadXlsx = () => load(XLSX_URL, () => window.XLSX);
  window.loadTesseract = () => load(TESS + 'tesseract.min.js', () => window.Tesseract);
})();
