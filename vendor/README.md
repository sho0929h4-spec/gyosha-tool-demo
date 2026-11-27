# vendor/ — 後から読む部品（写真の文字認識・PDF 読み込み・Excel 読み込み）

決定書 D15「後から読む部品を自分の所に置く」。ボタンを押したときに初めて読む部品を、外の配信元（cdn.jsdelivr.net・cdn.sheetjs.com・tessdata.projectnaptha.com）ではなく、画面のファイルと同じ所に置く。外の配信元が止まっても読み込みが動く。読みに来るのは `js/pdfjs-loader.js` だけ。

## 決まり

- このフォルダのファイルは手で直さない。1 文字でも変わると下の sha384 と合わなくなり、公開物を作る道具（`tools/copy-vendor.sh`）と `tests/vendor.test.js` が止まる。
- 置くのは下の「ファイルの一覧」に載っている物と、この README.md だけ。載っていないファイルは公開物に入らない。
- 最初から読む 4 つ（html2canvas・jspdf・@panzoom/panzoom・@supabase/supabase-js）はここに置いていない。今まで通り jsdelivr から読み、index.html の integrity で守っている。
- 1 ファイル 25MB まで（Cloudflare の静的ファイルの上限）。今いちばん大きいのは約 3.9MB。

## 出所（2026-11-23 に取った）

各ファイルの元の URL は、下の「今まで読んでいた所」に、フォルダの中の道をそのまま足したもの（例: `pdfjs-dist@3.11.174/build/pdf.min.js` ← `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js`）。

| フォルダ | 名前・版 | 取り方 | 今まで読んでいた所 | ライセンス |
|---|---|---|---|---|
| `pdfjs-dist@3.11.174/` | pdfjs-dist 3.11.174（PDF 読み込み。本体・worker・cmaps） | `npm pack pdfjs-dist@3.11.174` | `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/` | Apache-2.0（`LICENSE`・`cmaps/LICENSE`） |
| `tesseract.js@5.1.1/` | tesseract.js 5.1.1（写真の文字認識。本体・worker） | `npm pack tesseract.js@5.1.1` | `https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/`（worker は `@v5.1.1`） | Apache-2.0（`LICENSE.md`。中に入っている部品の分は `dist/*.LICENSE.txt`） |
| `tesseract.js-core@5.1.1/` | tesseract.js-core 5.1.1（文字認識の中身。wasm は `.wasm.js` の中に入っている） | `npm pack tesseract.js-core@5.1.1` | `https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.1/` | Apache-2.0（`LICENSE`） |
| `xlsx@0.20.3/` | SheetJS xlsx 0.20.3（Excel 読み込み） | npm の登録簿に無いので、下の URL から 1 回だけ取った | `https://cdn.sheetjs.com/xlsx-0.20.3/package/`（`dist/xlsx.full.min.js`・`LICENSE`） | Apache-2.0（`LICENSE`） |
| `tessdata@4.0.0_fast/` | 日本語の辞書 jpn（tessdata_fast 4.0.0。軽い方） | 下の URL から 1 回だけ取った。gz のまま置く（tesseract.js が自分で展開する） | `https://tessdata.projectnaptha.com/4.0.0_fast/`（`jpn.traineddata.gz`） | Apache-2.0（`LICENSE` は `https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/LICENSE`） |

npm の tarball の integrity（`npm pack` が登録簿の値と確かめる。手でも同じ値になった）:

- pdfjs-dist-3.11.174.tgz: `sha512-TdTZPf1trZ8/UFu5Cx/GXB7GZM30LT+wWUNfsi6Bq8ePLnb+woNKtDymI2mxZYBpMbonNFqKmiz684DIfnd8dA==`
- tesseract.js-5.1.1.tgz: `sha512-lzVl/Ar3P3zhpUT31NjqeCo1f+D5+YfpZ5J62eo2S14QNVOmHBTtbchHm/YAbOOOzCegFnKf4B3Qih9LuldcYQ==`
- tesseract.js-core-5.1.1.tgz: `sha512-KX3bYSU5iGcO1XJa+QGPbi+Zjo2qq6eBhNjSGR5E5q0JtzkoipJKOUQD7ph8kFyteCEfEQ0maWLu8MCXtvX5uQ==`

確かめたこと:

- 本体 3 つの sha384 は、外から読んでいた時に `js/pdfjs-loader.js` の integrity に書いてあった値と同じ（＝今まで動いていた物と同じ中身）。
  - `pdfjs-dist@3.11.174/build/pdf.min.js`: `sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e`
  - `tesseract.js@5.1.1/dist/tesseract.min.js`: `sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F`
  - `xlsx@0.20.3/dist/xlsx.full.min.js`: `sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT`
- `jpn.traineddata.gz` を展開した中身は、本家 `https://github.com/tesseract-ocr/tessdata_fast` のタグ 4.0.0 の `jpn.traineddata` と同じ（sha256 `1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d`）。

## 入れなかった物

- tesseract.js-core の `tesseract-core.wasm.js`・`tesseract-core-simd.wasm.js`（古い方式の認識も入った大きい方）と `.wasm`・`.js` の組: 画面は `createWorker('jpn', 1, …)`（LSTM だけ）で読むので、`-lstm.wasm.js` の 2 つ（SIMD あり・なし）しか読まない。
- 英語の辞書（eng）: 今のコードは jpn だけ読む。足すなら同じ `4.0.0_fast/` から取り、一覧に足す。
- pdfjs-dist の `standard_fonts/`・`legacy/`・`web/`・`*.map`、tesseract.js の `*.map`・`esm`: 今も読んでいない。

## 版を上げるときの手順

1. 新しい空のフォルダで `npm pack <名前>@<新しい版> --ignore-scripts` → `tar -xzf` で展開する。`npm install` はしない（中のスクリプトを動かさない）。xlsx と辞書は、上の表の URL の版の所を替えて 1 回だけ取る。
2. 要るファイルと LICENSE だけを `vendor/<名前>@<新しい版>/` に写し、古い版のフォルダを消す。
3. 下の一覧を作り直して貼り替える: `cd vendor && find . -type f ! -name README.md | sed 's#^\./##' | LC_ALL=C sort | tr '\n' '\0' | xargs -0 shasum -a 384`
4. 上の表（版・URL・integrity）と、`js/pdfjs-loader.js` のフォルダ名を新しい版に直す。tesseract.js を上げるときは、その `package.json` の dependencies にある tesseract.js-core の版も合わせる。
5. 確かめる: `node --test tests/*.test.js`・`./tools/build-app.sh`・`./tools/build-demo.sh`・`cd tests/e2e && node import.e2e.js && node drawing.e2e.js`（外の配信元を止めた状態で読み込みが動く）。

## ファイルの一覧（sha384）

`shasum -a 384` の形（16 進の sha384・空白 2 つ・このフォルダからの道）。道具と試験はこの形の行だけを読む。確かめ方: `cd vendor && grep -E '^[0-9a-f]{96}  ' README.md | shasum -a 384 -c`

```
7487c9c79204455c16903c265084e3aba14598e3a2525bafdb8b53da8eafae31295f28d8184fc1223e6bc36e6b48daf4  pdfjs-dist@3.11.174/LICENSE
ff5a940921b04eeafdbe37ffcfd966bbf7825186e93938128e6a5b310675fc2b57daffd670020aa91bfe5350d4086e9e  pdfjs-dist@3.11.174/build/pdf.min.js
4a7ccea1ba5130b5d9e76889bd99bf0b47d8c343907a64d7cd38c8b1db1f31cac2b4211ef6a833c537774529253b9c76  pdfjs-dist@3.11.174/build/pdf.worker.min.js
f01eaf0fc012064ac4d384c18a19333e849890670554d3290b8468675a9abc62342055d4f977166a42743755d640b5af  pdfjs-dist@3.11.174/cmaps/78-EUC-H.bcmap
af153b518086c3bfd1ee5a9bda9e7188a47452642584d951a8e73e567c46644b175c5ed9b79fb10780ea6e119c93921d  pdfjs-dist@3.11.174/cmaps/78-EUC-V.bcmap
3376d053492b453e602239b0cb11c43369722343bfb7e193452a9c64c712fe567184f3daac71d8804a5ccdf20c481607  pdfjs-dist@3.11.174/cmaps/78-H.bcmap
d9203fb84d2064ee0772e37d8edc9d669098809b4bc361ead8e9f23d4428df31a81dfa5aff5273e5e5df2cc6287038ae  pdfjs-dist@3.11.174/cmaps/78-RKSJ-H.bcmap
d4b702a7ca092b48852fff876b9833be95ac76cca414afb0f7a9962a92d6833d3cb989d01823ac203a50562d77f8e9d2  pdfjs-dist@3.11.174/cmaps/78-RKSJ-V.bcmap
3f45723a063815fb288f5b727bcd15219a808fdf7a4958a02460f7ffd9bbe054df028945ba12b5860c4ae87fa52a428d  pdfjs-dist@3.11.174/cmaps/78-V.bcmap
dc38d12128b246b1035b4eb4377377b2ba2e460a709826c39e25cab342fb796dc9da6f30d5d264abc0f5e53cd0113d10  pdfjs-dist@3.11.174/cmaps/78ms-RKSJ-H.bcmap
68a21d4befff1e2b033b7193b4e66bc0cd8645c40aee792778dc9035a431f632ba36e0cede001bda303d36aefa384adb  pdfjs-dist@3.11.174/cmaps/78ms-RKSJ-V.bcmap
0f718a3fe18453112a7965f0914832c11d03d50802a5537f87da509cad6f249357128a106d059e0648d8514aeca2b94b  pdfjs-dist@3.11.174/cmaps/83pv-RKSJ-H.bcmap
3e3b4e4cedd6510cbbe0547b48779f5fac6602099d2400ab641b3f8932655f607d7f2bf78054ca47a00f0907a5fa2d5d  pdfjs-dist@3.11.174/cmaps/90ms-RKSJ-H.bcmap
965329f4b7e3a20dc992e41731d414096d483bb09095b9e3a43a8e75f0bab1784c9c309b9d71b6dff1af0bf9c688f004  pdfjs-dist@3.11.174/cmaps/90ms-RKSJ-V.bcmap
7386213303d35abe94e756b4d9e22eb415eb34dc9cc303294a7633b318f5a4450645164cbf349da56bde33c173e58c1e  pdfjs-dist@3.11.174/cmaps/90msp-RKSJ-H.bcmap
f00beb07fb17dcc615443075eb1f3957604d1893098260f42152cb8cbac787356c3131db773955d6dc41b7586037f2fc  pdfjs-dist@3.11.174/cmaps/90msp-RKSJ-V.bcmap
494fecb8fdefb031411b9fa97a69fa951c63e5fd16b31d4018fd2f09a7a1c0aedef7c334035382ea53c09eb98aee4046  pdfjs-dist@3.11.174/cmaps/90pv-RKSJ-H.bcmap
e93bd4e68e784ecb642304326b24dd5cb30c76d534f7c1594a0a0d24c09dd42da712ae292ec2e81e5436b6b4043aa33e  pdfjs-dist@3.11.174/cmaps/90pv-RKSJ-V.bcmap
e9bc247cd5f5da095222989fca69d04855c60be833fd10ce52ccb966dfaaa1c260ca6d64089870079f515207cf603b53  pdfjs-dist@3.11.174/cmaps/Add-H.bcmap
2b68d7a81fcf07f67104f717076828cf54c82c1976aa5ea81ea94486eb692355da263c6ba24ac590d12d2cc5df1414e6  pdfjs-dist@3.11.174/cmaps/Add-RKSJ-H.bcmap
cbeb514b472d0add18d0d1915f5cf48906365546cceefcbb5cabb98ade35de6448000e7aa36a9a5793ae39325954ae5c  pdfjs-dist@3.11.174/cmaps/Add-RKSJ-V.bcmap
e90e3389bcd2e2c6b7f37106ec464dd49a4df6b4716a370e42d94d47312c827dcd883c0093d1c02f6bae04bb6b7e6987  pdfjs-dist@3.11.174/cmaps/Add-V.bcmap
c717e913c02416bba29faaa98a1edcc1ea80d74e205bff5ee9deaf559a4d1cff772c4ccc00c847b021d2014080a80bbf  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-0.bcmap
b36965e4c0b4ee64cd475b7c2c19831b76d8569bb29d65b93502c3ab9ace7017265b42a3dd14c5c2beb66791f59bfa43  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-1.bcmap
fb887cb070abc8df91793afc3acf8bfae4cec7262465ba454516d77c0864c59236e4e98fb611175f2abc2b665a9ea9eb  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-2.bcmap
c90131d4e1677b950962103c21d300afeab2d9bd729f186c786e8af6b73a25acdfd8e247b76b96e128027b94630a000e  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-3.bcmap
9b013061fa01e8da1af3c871db8c4045b7891acbf4f35e3b4f929f1a99324cfe8bf60a6d88393b0fd251953ebc76ea44  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-4.bcmap
1d9ea0531c71a2575507a8beefef215bb150729722f21a5a6dabd9ae1fee4c75a05a8a2cc52594b7c32080292fd6282d  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-5.bcmap
24f30388989d08a29ff2d4d74ccb046b961eaf1800187cf686a4f920f6a85e6227823f7f8f4da16fc4e88063ebd1ae9f  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-6.bcmap
de6fbfaf73087bd1ef254f15116da0d66df611725e6750a0258861dc651e2ad2fd3ae1da073145805fe22daab7a4a341  pdfjs-dist@3.11.174/cmaps/Adobe-CNS1-UCS2.bcmap
f22fdfe6ad99644402a1ca6faeaf10aa05cfaac920a831bccd7d694b6a177c0d99e5e2b2aeff8bc3e2d798538d91ee71  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-0.bcmap
d4b78eb859294ff58e20f4a98176628069cfd52ea768921e32a10eeb758f65c747a3936d9b8c364b92927c9ee0d6c18f  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-1.bcmap
1ae176fe0d064b4366d1c00fa71f51aa215ab09a3761b15172d6694a0af8fc2f35e676bd910645eaeeccd0b3d25245ba  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-2.bcmap
b5310d4087b65585951dcd1d00e0282b5012c33b01722842ac3115458e1ad92a79e6c01519168814cb40bdc2caa20b6b  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-3.bcmap
f809f129664756e2818b6bf8f786ce7394d93ad9ffbc43af36e669dff25621927b25af336ea03b15be2875c285f9064c  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-4.bcmap
30efd688a08162510688f13659c96ad7e58a706e23ca653cf73d2a95abcfb8cc86496587ec5d20f254fd0c02aaef9c07  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-5.bcmap
baf988751577774d82431d9d15177ef317e87bf60cf28b3533699180a1477ef3e34b5ef14487a6ddbda00529b08de5ed  pdfjs-dist@3.11.174/cmaps/Adobe-GB1-UCS2.bcmap
536d4d9b407ef04edc207a6ad2b0ec933c41a5896e1a1cad0fd6dc4b89504f7cc94beb3ba0d074f2ad29e096b4d577a7  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-0.bcmap
0f0b2727b4b3db07d7df4fb00b11751511b2e32c2ca16a594e2a327144626c8cf2297817dc2ad886187399d6f0db1c26  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-1.bcmap
aedd0d0f5ad2ff908f61295733af1e1e204ea381d5f8774406df542eab06cec5f663c77118d0ca758dbb80846046d5e4  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-2.bcmap
37e611bb234d582eb8575b63fa4e144d9946e5c24af3d67abbd63508ed2972b58173088037a765e335dd3362fbe963b3  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-3.bcmap
1f63578f74983305542107aded76c13610687dc20d428c0a952f60d4119b787e7ef68711fe12411b7bd642b2a0d1f7b3  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-4.bcmap
5875cc8cfe54ffce4fd581cf13066a7074c06afa0d70d50ea6e0c952a246756e600c4331dda4e027fa1272618d1d2141  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-5.bcmap
e1247dacb5f180a8d45845fa3e85a68295fc521b2b56e5baeefe2559d4a98a01649287509330ef12d56e94e9d11c34a6  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-6.bcmap
c12fa2ae4b1d29ead11491e68cd8d71d290b4656685b935f078be407c0e2b7943a8d5871374684da88910965dc3d3376  pdfjs-dist@3.11.174/cmaps/Adobe-Japan1-UCS2.bcmap
702d150fef30e8e15ddb4df3594e57190f236011f8a0db57e8366040c26f1e1bb677847dbd9f05fb869917590a302c84  pdfjs-dist@3.11.174/cmaps/Adobe-Korea1-0.bcmap
603950fe2632797bc3a7155d5fce05b00e923e228c4b241f240522dda12cc0c703d40c74d00757e54ba10e907cc01527  pdfjs-dist@3.11.174/cmaps/Adobe-Korea1-1.bcmap
7d6188e9700810a0f61aeb74bc0b17c43a3365cc4afd33056c569c85d9f65a1e1188e915fb84bfb2338ff3d4f2478374  pdfjs-dist@3.11.174/cmaps/Adobe-Korea1-2.bcmap
afc9f7cc410efd09482de36af9621b30a26cadb6c70b1cb8d6b993b23c098e4bfc6ec66dd2ea46d6f334495e31d4c45d  pdfjs-dist@3.11.174/cmaps/Adobe-Korea1-UCS2.bcmap
ba35b7887c2791f8ee16ab99cc210226f866b69fe41d2dc71fb90dbfd6faa4c7729a2e4015239cea079fc31c2c184838  pdfjs-dist@3.11.174/cmaps/B5-H.bcmap
35899fbd54962d9654c13f4cec1defc9ca8dca57f1c0722a7fba9bd7cb794461db93a1b5d7f8e4d2f00187cd226f197f  pdfjs-dist@3.11.174/cmaps/B5-V.bcmap
67c4b373741327e19413538128120022e7fbec7b6374b332b5e5b0259ac38408faf68de51dd7343a0c3df1070d7224a1  pdfjs-dist@3.11.174/cmaps/B5pc-H.bcmap
473ed57a07db3869ece75bb387e9959b575bd89983fe8df0423cc6da942f2b5928287e5d24bb242a06ac3e23c2e17d09  pdfjs-dist@3.11.174/cmaps/B5pc-V.bcmap
c382a028bd7099ebf35d230b0726a65fe329d291a3262603a12b978683741d237e3f470feeecb74e614e0987fb187788  pdfjs-dist@3.11.174/cmaps/CNS-EUC-H.bcmap
08f85fb041a69986bed683d1758456d500a03345bb78dd0fa8f9cb01940f2fc9a28f13ff2d6f4ef9062652e7180ce02a  pdfjs-dist@3.11.174/cmaps/CNS-EUC-V.bcmap
9ecb47359ca2728eacfb310bd35207370befc177cf596b1262cdaf66a5f7bda5f3b17d981adf318e57a768ee50838d34  pdfjs-dist@3.11.174/cmaps/CNS1-H.bcmap
ed479acc84296b236cc8389c0f71815d9f76a6043ea219cb7e41467f5af352e49f30189816fb5443a2307330b54350b1  pdfjs-dist@3.11.174/cmaps/CNS1-V.bcmap
f3e13ade0a20f9b9308a4ae551da03141fe376bcc135e17a087de3b2977255a1ad6a26d9a223f956643131d8df8772d3  pdfjs-dist@3.11.174/cmaps/CNS2-H.bcmap
4d55436b98540abf6926ee48bd30c0e79c2fbb4093f10aeed2df07c011bce047613e4c6bae16933f620bc537e4f26578  pdfjs-dist@3.11.174/cmaps/CNS2-V.bcmap
a2ae5109ada3f37867b6f3933f02883bf0b620bac5c231df3a47c9254af5c96a285fb11e5428fc75494fad2016443e6e  pdfjs-dist@3.11.174/cmaps/ETHK-B5-H.bcmap
525fe33977b698a5e433dbe002555b4fb871f1fa91219810d77a5f7b5af26749356d4bf33ca75cf92473f9ba5f3c9906  pdfjs-dist@3.11.174/cmaps/ETHK-B5-V.bcmap
d08f28fc51a5e6bf25a8d6c5b805b94ca23cccaead5fda8320cd2e84439b8b6fa75b0bf5d4bada5883209e4b84a25fcf  pdfjs-dist@3.11.174/cmaps/ETen-B5-H.bcmap
9c09a6bafdf027cdd299381612486529bbecaaaa1c08c23f3a812130b5e5c4936bbda42d3d59ef91c9c541be7d83c890  pdfjs-dist@3.11.174/cmaps/ETen-B5-V.bcmap
f134280b05fa947a4014cff88feaa5000f1b6082821a4b9588a47fa4bcd11a378f840438e61ebdc3d60c4071ebe183e1  pdfjs-dist@3.11.174/cmaps/ETenms-B5-H.bcmap
a0441f0262b3f4b19258842eea1825779e4c0186d1cb9114209401a01b6f032256a6ae1b8a6e9ed4c40e138410a847a9  pdfjs-dist@3.11.174/cmaps/ETenms-B5-V.bcmap
8e691ca84fb0c0a44bf431a0744c86425d6c12b1444b9c420f67729a8e26667b4e691ed7e5142f71bedd74087b30663c  pdfjs-dist@3.11.174/cmaps/EUC-H.bcmap
ddfca80c9919e6ab8eb9ae728c7f695ff80c9cfb37324d35786e24b69b9e063ba933a4afeacae9541310c8db943b4fc0  pdfjs-dist@3.11.174/cmaps/EUC-V.bcmap
dbe1b9b9282bfa402805ba3815a74259320892ff4d25a3bd43267010e6d12fc622d9705b34206f609a5a4e83e296e143  pdfjs-dist@3.11.174/cmaps/Ext-H.bcmap
43682323ea64adc4ac787ee6b2d8938f10429bb667c8947940986cc646d3813db7fe91ed26fd234637d210c04c7d6402  pdfjs-dist@3.11.174/cmaps/Ext-RKSJ-H.bcmap
5e7b399b71cccdd7592dfedea90aadbd51a4946765adf47e9e4356e1a15a4f2b95beb897e8a23e60077912034fae161f  pdfjs-dist@3.11.174/cmaps/Ext-RKSJ-V.bcmap
5476087e3927b1b55302425b79f5334e7a449559e0774840add94ce685f7050ecf930af1ee0b0b68f78cb6eba723b8ca  pdfjs-dist@3.11.174/cmaps/Ext-V.bcmap
a8c5ef6ce26c3140cfafe93f5aa20923bcb2af3c464e3de3a37f65a30f44c4c2c2422ffb35e71585771e58f07755fe42  pdfjs-dist@3.11.174/cmaps/GB-EUC-H.bcmap
d3a0073633c59813397f1cccc168ba72fd4baf1be95371fce662ecace5d7e7373b0ee013423912d071256846355938da  pdfjs-dist@3.11.174/cmaps/GB-EUC-V.bcmap
9d396544b39b5d9cbcfa44d9bea44dd8ff107632282a70a592420c7e3a85cfcccc8e6aa99b975e7dcef2efcfdeda3a66  pdfjs-dist@3.11.174/cmaps/GB-H.bcmap
6e4fd1e8304434d08f3df80d390e9a726e8a6682bfb605e0044ddb75dfa05f8f010429fd7bf9e9a38539be50aea3074b  pdfjs-dist@3.11.174/cmaps/GB-V.bcmap
ee05f722cd749be22a6de71aa806a197a89d38a081022a144a7261bde690e55c93484f62a3b244b2b891ae28f99f0a5b  pdfjs-dist@3.11.174/cmaps/GBK-EUC-H.bcmap
f751b8e744622e90406f6d547948f58f9435343a3596191604b75e3e4e5d346b14e2184360904733ce660bbcb2111e7d  pdfjs-dist@3.11.174/cmaps/GBK-EUC-V.bcmap
f283cb79782fd0f241d3c8058fef5b290c64133f84c2a3215f16b627a9ffa6050beb4d70885dc2192f821dabe28e5a98  pdfjs-dist@3.11.174/cmaps/GBK2K-H.bcmap
e17081605bf38f52a73ad1758689a841866d555847aea37ed9c10ba2b8567fa87be6d59e2502432dfdc7d5e5cfbce309  pdfjs-dist@3.11.174/cmaps/GBK2K-V.bcmap
596b879a9473a5df63ded9302c3640b0163bdb8a76aef1b4087d2ec7ca7908de6fae0434caa48aa83e0388054bb9dccf  pdfjs-dist@3.11.174/cmaps/GBKp-EUC-H.bcmap
5d6f1bbe8d2fe47770a5c2633980dc5ec073b92b2e8aec91bb7bec9efa768cbba0012ae7e2897543972cbd769f77be8b  pdfjs-dist@3.11.174/cmaps/GBKp-EUC-V.bcmap
8647c9318597e0868b0c20f26ea7f408dee3e97ee8809c850121782ba279601d49e5da3f5891586acf531116b81a3060  pdfjs-dist@3.11.174/cmaps/GBT-EUC-H.bcmap
3fcab035a57b585fde42ec1789fde79815e13cdbd580e0f98450e522b72b55bb578ce6836bfe3f32983cdfd7c1fb12cf  pdfjs-dist@3.11.174/cmaps/GBT-EUC-V.bcmap
ae57c736a619acccd67c6644d9acd829f185a04f0b40ddb6fdbaa78144fc35b3c8a0dd449887f0b508f4fc19bca5afab  pdfjs-dist@3.11.174/cmaps/GBT-H.bcmap
443d29acd92a4fd08f5a830273ed0d81a5a4df1d257d12f3fb1c8c1366cf2d45c751f5623c7ecec51274f8c1dbf9936b  pdfjs-dist@3.11.174/cmaps/GBT-V.bcmap
cc7130e90d0bb95453331d44225dddf8540316c3f3ce4d574b3c7b11e4323e1b4f467374b256613617e0197a46923874  pdfjs-dist@3.11.174/cmaps/GBTpc-EUC-H.bcmap
0e2821621299dbc03723c9cbbc45b67c7ab18f061c681c1970778c6c3caa5321c046ab522bd6bb8dab7919a0ecc7954d  pdfjs-dist@3.11.174/cmaps/GBTpc-EUC-V.bcmap
041814c5ad41dc646095f5e9fe4cf75de082a9576a784f727cade139f99957dc454d9b7c6bdf3717b7e3b3bae0a3c39b  pdfjs-dist@3.11.174/cmaps/GBpc-EUC-H.bcmap
38eb59abf2040720a47944680bc60ef985e1428af32359ceba4e80677fa376621ae575aff4b5aa0d1890652d16b69c7f  pdfjs-dist@3.11.174/cmaps/GBpc-EUC-V.bcmap
db3dbd6578556ae1dc5a6bc21a23871b9c1f605c664567be16cf7675deb4af2820a88cf844d6070de46c19fa79128227  pdfjs-dist@3.11.174/cmaps/H.bcmap
e031428da6f76971f6f2f17a312bf8bc5cca53529340b7a8c23c4beda4d9928b2c5867a67b416b5cc868f6d456827864  pdfjs-dist@3.11.174/cmaps/HKdla-B5-H.bcmap
e84fe88bd4678be42314c73dbd40219db6cc96eb06a6a81664b7aee642c683b90f212568c22e793d49f7a74e97241366  pdfjs-dist@3.11.174/cmaps/HKdla-B5-V.bcmap
53bc45ee8966b3d4a46140f5315f255f01442267f7b5bcff6691604a2f79ebab4162c723f58bf4213bae12ff3639e5ec  pdfjs-dist@3.11.174/cmaps/HKdlb-B5-H.bcmap
dc53d88d07f331ad3e257823b34074c80aabaf970219b9e174305cd777597956a601e812ddc413dbb867c531e9ef06ad  pdfjs-dist@3.11.174/cmaps/HKdlb-B5-V.bcmap
0064555e2302d13693d8f7e4d3b7598c39ecc99e3aae95e8c32fcd662243116efbd947eaa9d0933df428057b2dafc59e  pdfjs-dist@3.11.174/cmaps/HKgccs-B5-H.bcmap
b0a8fb1b0035d404767f33b00182821346f16c2794bd5ff004aafda694a8b71cad619d6a828bf42bae12563b7acaa877  pdfjs-dist@3.11.174/cmaps/HKgccs-B5-V.bcmap
85b033b47d018d10e59a65b185ea197dd7a9a076225194e69ca11ba4dbb4b97c5a8967a7f686f94a7762dfab2a5d4b26  pdfjs-dist@3.11.174/cmaps/HKm314-B5-H.bcmap
bb09f2a566e3fff89b19bd3dc7682868bd6713d8110eed1a394b33d888db5d6dc663a4eb4eddb0d48520864d1747a3f7  pdfjs-dist@3.11.174/cmaps/HKm314-B5-V.bcmap
50eb7dbf94892f082ff9333bd23bc3189ff4122048b43ab3b7460f677ed04a4b80eb71131ed190020d791e2943512699  pdfjs-dist@3.11.174/cmaps/HKm471-B5-H.bcmap
de7028484ff1d498b24500ff7d7782ea99d20cd1a1d3d7594514901255f3b55a72e1d0142c32ae90a10472625e3a5ad0  pdfjs-dist@3.11.174/cmaps/HKm471-B5-V.bcmap
8ab657728926e382163d8634d60c8978493dcce9685243dc6f3a7cd4759a4618642e9cdb2665a1351466f6b76b5bc0b9  pdfjs-dist@3.11.174/cmaps/HKscs-B5-H.bcmap
ae9e8284b1418e1362c8d08cce1120d53c53f585faa8c96e8d22eca2d62acc474dd921131155a3427da2e3d841325288  pdfjs-dist@3.11.174/cmaps/HKscs-B5-V.bcmap
8d6f9476df85dd3b4fad5b4a3511870420aad2c3eb65966c71808aea3a0e757044047509f334e307f6e9b6e729c4eb63  pdfjs-dist@3.11.174/cmaps/Hankaku.bcmap
ed4a6461b4d88b3ba93a900350d7f6ca45089595eac6403b98911258752eb3a9284e91e170561274b95fb90bf0bec515  pdfjs-dist@3.11.174/cmaps/Hiragana.bcmap
da31631ca726dedfb6ceb5df75e0181466e7c1bb1cb5119f00609e7d3ee05dc9d0b088b8ff061d952edf1ccd298ee093  pdfjs-dist@3.11.174/cmaps/KSC-EUC-H.bcmap
f823e7cbb2defdd67c563bb67987179f94d3f6f244ef0f8cf464bae3a0e89a0be3527d4ed9c0fa5cd888dcbf7cabe094  pdfjs-dist@3.11.174/cmaps/KSC-EUC-V.bcmap
312fc6fa3769f615745247685bca0c7229dfc31c74718f9abc2c00b4611f21a4a3d77b3c1dc2b95314800452a57a9515  pdfjs-dist@3.11.174/cmaps/KSC-H.bcmap
f5df11d80badc12e2886ae4d131cc50b23366bb2509a0eb0df6bfb65011d6b87015bde4a17904320df2acfe52b7ba56d  pdfjs-dist@3.11.174/cmaps/KSC-Johab-H.bcmap
a38587127b5bd1cbdfa9f596a3d8d91043103320e62f5252ebcbe9fcbc0ffb733de31d5a32386692140850ae8bcca35d  pdfjs-dist@3.11.174/cmaps/KSC-Johab-V.bcmap
9778f96e8adab8af3341eef0f0f6324622aa9b6650cc8a6305842999515e79ac705ad6040038d170458463d6e21b22dc  pdfjs-dist@3.11.174/cmaps/KSC-V.bcmap
f99039dc8dd8c84d64ea58e6eea153fccb6ae4b8e1ab53dc784f9c71b32ed0a1c4c7a4324c2aaa4d7a3718ed0a3534a5  pdfjs-dist@3.11.174/cmaps/KSCms-UHC-H.bcmap
779fedb05d5684d9c8a9584c20ef5af39c99a5f9cc563553e35bf1a0c945e0248894dfc0a9a00ef02878906de4403366  pdfjs-dist@3.11.174/cmaps/KSCms-UHC-HW-H.bcmap
3891f1e17b8062d00a7cf2cc56d7857f8a18cd40b4cce7a12e4e223ddb98cbb9867b7b4588f9a6d4fe7daf61a995bbc7  pdfjs-dist@3.11.174/cmaps/KSCms-UHC-HW-V.bcmap
6caae40a0c9a9f95a5ab139630f07affce8a81e403de425cdfacab8624d85a3b2820185059d8a95645e05fee1e5e202c  pdfjs-dist@3.11.174/cmaps/KSCms-UHC-V.bcmap
0a309e1a1080c70e8b0183767326fdccce776eaa640acf53781f6da02324d5a2006cfd6c3092944e4004c60a9f89695d  pdfjs-dist@3.11.174/cmaps/KSCpc-EUC-H.bcmap
b57f4d161531dcf626cf0422644e8d6bdb4688c96b49c56bc111d31aedcb9122f7376e8b20c978af442fe8e96f5881d8  pdfjs-dist@3.11.174/cmaps/KSCpc-EUC-V.bcmap
c5b132c4b6000efcd1dc5d9f3703a902f9256fc8f0feff752f1b433295e006ada19249b36ab04bde82a566c75b2b4ffa  pdfjs-dist@3.11.174/cmaps/Katakana.bcmap
e57d24bea61e2540ff865dd83afbcb5a388986bd6b0273c2f043aad8ca4f6e71ae8ce6606530f75d982760416ef35cf7  pdfjs-dist@3.11.174/cmaps/LICENSE
5710a2f996b9c355e2514e446d4e7f8ba043ecc5bb7e5288dc96ed6e42762419c66389b7b5282533f851591f921bf933  pdfjs-dist@3.11.174/cmaps/NWP-H.bcmap
6b0912be8147792c72f84a9dbf17de26dafde8d692b175958aae4a3c447622885295b51d1e8ac26a24d7eac447e0b065  pdfjs-dist@3.11.174/cmaps/NWP-V.bcmap
2819e21a9dd16c7710b6e01b12645341b2ae4e052ab109eee07a9171eb67d4dfb3ae2a3526ae1f93a8d18d32e14d93b1  pdfjs-dist@3.11.174/cmaps/RKSJ-H.bcmap
d1c4819453482fcd8fd0aec8787e19f2d06970a4e5f00950157c7c7f0a2ced8ecebaf28a3e22487049ded78807954297  pdfjs-dist@3.11.174/cmaps/RKSJ-V.bcmap
2d8c9bed0642dd490c0607b52a8630b5ed931d24f3a647bc1868fc98b892398591eb41b781cffe654256ea929e63963d  pdfjs-dist@3.11.174/cmaps/Roman.bcmap
790e2cb386b47f44a0288cb0abce75c7b963d06f58e5809fc631277869fe0866914c08e1d2f6d5c78e00f65603b0210c  pdfjs-dist@3.11.174/cmaps/UniCNS-UCS2-H.bcmap
c3e31d94211f19b7d81b6369b888b33ee8f4f3bf7aca17760d2561544c8becc6e85a2ae94f5715b56287a29193beebd2  pdfjs-dist@3.11.174/cmaps/UniCNS-UCS2-V.bcmap
d0f56342bd4e1cdaf535875bb9e472c39bf673118ebb7458cd683bfb47c462ca60428907f926027575317f5399106bcc  pdfjs-dist@3.11.174/cmaps/UniCNS-UTF16-H.bcmap
ca471951fbcb19d5b2d7a40be36bc1602def70c271b29b9e23010efe5aeec76de3cdac7225ae5e4f0c80a4901e0260fd  pdfjs-dist@3.11.174/cmaps/UniCNS-UTF16-V.bcmap
610490da772d91ff582a7e89a1d25562324e170dfeeb35d36fa8603c240b9e13e8f853e7ef38c246251ba127a9459fbc  pdfjs-dist@3.11.174/cmaps/UniCNS-UTF32-H.bcmap
73041ae67dbfac213b826c85f0c59d0f8404f694dcc72d867bf68f625206a59ee4d9d560bbe76ff1e94953392db10a0a  pdfjs-dist@3.11.174/cmaps/UniCNS-UTF32-V.bcmap
cd75d8aff192f0f74ac1702afba78762ac54ad930bcd941334278c2ba4974d3effdeb9eb50ea4f54ede84c42dbea0d35  pdfjs-dist@3.11.174/cmaps/UniCNS-UTF8-H.bcmap
cf4d31e67d200962b949714bdff197cf34bf5140befd4b07fdc9fc7d50d2c57f4fb2cd3e7edbc1bf5c80ed175f408fd2  pdfjs-dist@3.11.174/cmaps/UniCNS-UTF8-V.bcmap
267731fa83cb0d3b0c8092ee314c2c54cc6f1fb7b2ef7a600b087a2955acd3827ec5e63f5d2b873c886e214551cb8444  pdfjs-dist@3.11.174/cmaps/UniGB-UCS2-H.bcmap
bc2ef6b1afc77420d4278a9153308a958aa0b608a60df1a72f518c88449fb4fcfde9e12fe09fbc3b4f8441a2f02c8111  pdfjs-dist@3.11.174/cmaps/UniGB-UCS2-V.bcmap
f0cd40322406b584b37a7a950aceaff8712e9803482449ff223c93d78000ee2878839aa1d63ed517a792ad43bb01bc07  pdfjs-dist@3.11.174/cmaps/UniGB-UTF16-H.bcmap
2c96813a09386dab2f24b2afe11e816aba7dcf2fa4b8c03f9c5926e0d7a5ec4d8a1260ccd935fcb810cd71a2b229c611  pdfjs-dist@3.11.174/cmaps/UniGB-UTF16-V.bcmap
39d66c1cbfd5141c3ae7cb3d38fc5d9968fdb6e011133cf8075766180f181e7bd76186b9d1b0be9b1925c6af87641715  pdfjs-dist@3.11.174/cmaps/UniGB-UTF32-H.bcmap
6462f4ff1973e79d7f3e643a32341e38e2ff1b46ffcd800b66b3042b7be911cb720921b1118cd2ccc3a69b719e094201  pdfjs-dist@3.11.174/cmaps/UniGB-UTF32-V.bcmap
4a0cafe7ba3e4b74e835ac33d40faa5087486eb974c86c22266bf385524671321607bd26cc3df8fb80ffa89dbd16b437  pdfjs-dist@3.11.174/cmaps/UniGB-UTF8-H.bcmap
0bf94f638cd2f3e5063a555b9b84b986c4250a9fce20b04e0f97c9d2f690e44d0c99730c9a99c423a38db41d718abbb2  pdfjs-dist@3.11.174/cmaps/UniGB-UTF8-V.bcmap
170d731a03918f1e3255e41ab63596a50d14774c5e2e427402407222faf752a376f6bbafcb9adcc6311a2262c39b287f  pdfjs-dist@3.11.174/cmaps/UniJIS-UCS2-H.bcmap
c9e9e79890fb1758cbc293844e6eb5a8f3ca42b395e3ae0d7d68b052965da4db7fb6316373eaff126d4b0eee7964891e  pdfjs-dist@3.11.174/cmaps/UniJIS-UCS2-HW-H.bcmap
946952d4325668493fb34b2776e338d33bed1fd580e0be329f6fe47e083521d10aabe85e0330069d5fc99f48ad8eb3fc  pdfjs-dist@3.11.174/cmaps/UniJIS-UCS2-HW-V.bcmap
86807a4bede8d85b37ae96b5d43c066d4a45b68aca8119814d03bba6120de5473b2567a9e8dacff86f0656d2cc2c8c8f  pdfjs-dist@3.11.174/cmaps/UniJIS-UCS2-V.bcmap
ced4ff65b4bc84a19ec5ce91c45d51f0a18f83d5a8206a522f050728d53e017970f2c90768863e720265fede367ba1c2  pdfjs-dist@3.11.174/cmaps/UniJIS-UTF16-H.bcmap
d657e9bf8ea78c6ceae6e8af8dbd7ccef8fc703218ccd8bf8fc28c551fc72c5de238fe19c977a0cc7bea20ac7990e7bc  pdfjs-dist@3.11.174/cmaps/UniJIS-UTF16-V.bcmap
3f007e114b8bc0abf333813891ebf35ad3d4598c538f01f0a855f9ffea7b5d9d8e0e18fb6cdca56f7f39af0e31e023cc  pdfjs-dist@3.11.174/cmaps/UniJIS-UTF32-H.bcmap
04610dfb49ffa383469fc217b2c91391458bcb07c373083af2f8cd36f657448e667b69a8f47b61fe54e66a4968f76e0e  pdfjs-dist@3.11.174/cmaps/UniJIS-UTF32-V.bcmap
da192e5edd9b41dbf2f47b8fd0db7f72362bd5c20638219f04b25cd07605493ceac0a23ee85bf59d7a6072f831ac58c4  pdfjs-dist@3.11.174/cmaps/UniJIS-UTF8-H.bcmap
2e9e4d8e0f04bdb15bdcdd9e03d9c8fa5b4cc6d65a1f3d901952bda5f4a4836492d6d26850d4d436f048191d632d61ee  pdfjs-dist@3.11.174/cmaps/UniJIS-UTF8-V.bcmap
a516d8b3b2ad57518e1a8c22b2c162f43d829bd066e8a874a2b6f80c3ddd19def97901eadd0c5b72519fd77437f73cdd  pdfjs-dist@3.11.174/cmaps/UniJIS2004-UTF16-H.bcmap
12f6dad3daba87798cca42ec49373d3f41d5b5167c60f24146c377c704df800f952daaafe47966a4da36bb0db80bbd02  pdfjs-dist@3.11.174/cmaps/UniJIS2004-UTF16-V.bcmap
81c8effe75ec0347749772babda779a7fff745c21ea85887ab4cddc5afd301a0a4a831850e4920d85aa59b5a629b1246  pdfjs-dist@3.11.174/cmaps/UniJIS2004-UTF32-H.bcmap
f0acd62d00cebf0f6dc093213485eb0dd99aea44efa0cd3f4071e743f1d41cd2962ccb3ab4eba929f3ff6ec55c9c71ff  pdfjs-dist@3.11.174/cmaps/UniJIS2004-UTF32-V.bcmap
c0260d860d3ac0c084647637893627e3960f44c1f40dde00ee34bdbb04fefadcbd0912fa8e04198a8b457af8efca3234  pdfjs-dist@3.11.174/cmaps/UniJIS2004-UTF8-H.bcmap
de8e59699c86d77f9d51c390249ac73479aeae4398455d53049a3d9bcb12380f0bfb32d833b0df02cdb8b5b25f3fc0b2  pdfjs-dist@3.11.174/cmaps/UniJIS2004-UTF8-V.bcmap
872d2dad35523ed87655ebf506ceafde177975476cb77cd475c126d437d85ff8dd2f5f9f05c39067a78b2c62d22b9d4a  pdfjs-dist@3.11.174/cmaps/UniJISPro-UCS2-HW-V.bcmap
102b435e94133aee663085af69d93d83fdecaee453c1dd3bac263bbdb4027d4639dfa1047f55df231c3cf7c2ffb0520a  pdfjs-dist@3.11.174/cmaps/UniJISPro-UCS2-V.bcmap
d8d59662d24993f52d9106089094d2df55047f7fde79a1231e696e57a83b3435f443baf11e3700fb74176242dd9c4107  pdfjs-dist@3.11.174/cmaps/UniJISPro-UTF8-V.bcmap
07db095885c621855d377d347ea86a6817738691624278e42dc038ff7abda93a3489293d879122beeaaaa3ab1ab9a5ee  pdfjs-dist@3.11.174/cmaps/UniJISX0213-UTF32-H.bcmap
1ecc1e56e15049bf78d9f7deb13a7bc1af5fd1f790b33fa4a185df94ce92af298d042fc30c079dbe8b031a5d5c9d04b9  pdfjs-dist@3.11.174/cmaps/UniJISX0213-UTF32-V.bcmap
3998b2848c52c0b2c227f41d70b153f9e9f818b2619dfc14f0a87788611a5728c940e4cf03b28e969bf2b11c355ac172  pdfjs-dist@3.11.174/cmaps/UniJISX02132004-UTF32-H.bcmap
0c46969134c1659bc38452978c7866e9454e257f204b8e3ee733c86c490d083936be525df7037e11cc8f7224ad9ae624  pdfjs-dist@3.11.174/cmaps/UniJISX02132004-UTF32-V.bcmap
ee20425c3fcbcb7f2fe28db59898e886e604e677f4f792bd11575a51806b627a96b5cee13e940da64ea19dae53ce8b28  pdfjs-dist@3.11.174/cmaps/UniKS-UCS2-H.bcmap
eee1f884fe50250bb7a24a396afe419b9855ec67e49c4abdd0a46acca52c01544e63bb21cdf12572926c0c9c1c4c5364  pdfjs-dist@3.11.174/cmaps/UniKS-UCS2-V.bcmap
f20b4290536cbb4ab268b462850e63b6c55e28bedbcfe1250da7f5d9822f8fd6297d7d58d680e5c783fede59b6de808f  pdfjs-dist@3.11.174/cmaps/UniKS-UTF16-H.bcmap
e0d02f0b4a2097aba69981181fd6ee6a3fabcbcc3c997316c29f68d44fed5dac7d7f7be186a0ae975a84909408ef396e  pdfjs-dist@3.11.174/cmaps/UniKS-UTF16-V.bcmap
72a9e7b77168f12c1e8634621b334db342801c1ba54ff6d038a8e3dc3be8daf6e80f58dbb49dab64e0a8e1d93bb5bbf9  pdfjs-dist@3.11.174/cmaps/UniKS-UTF32-H.bcmap
353eacff41a86a1228b0b4d7a7920431d3de87ef84fa1f70859400f501d5cb1fd1974348bfd8524fde2a3653f47a955e  pdfjs-dist@3.11.174/cmaps/UniKS-UTF32-V.bcmap
1324a33c3ad19d7004b0987ef3b461fa2156972b1fd6a5cd5b09f865ccdb43ec6c1b15e4d7fc0137d28d8a32c1902fb4  pdfjs-dist@3.11.174/cmaps/UniKS-UTF8-H.bcmap
7be4189a47dd62f818b9522c3ffbf1e04b8f0af1be876d870f87976d04cd4035d2c3e8b7220e39499d76f769b2bcbeb8  pdfjs-dist@3.11.174/cmaps/UniKS-UTF8-V.bcmap
16c6e060253295a790a87966bf3ddeb7a4642502b3128d50368c388541f3097af17090e7cacff5b3a5db7b7e61e9d970  pdfjs-dist@3.11.174/cmaps/V.bcmap
c716f700d0550ddc6a28124263838c4c6b9fff8fc6f85dc40b19ee00b86fdf641682a4e11646909a808e1f05d3c639e8  pdfjs-dist@3.11.174/cmaps/WP-Symbol.bcmap
208f5ed627940e5e40c72895ab7fc57e54ee6b54abd24309db97ba8a61bbad783b4a202c03655e9acbc4a95b0ba8ceff  tessdata@4.0.0_fast/LICENSE
7d7525b3142bbfdc3c050cc8cea3269af715dc6f7ab34068e496726c3ff5435bda6ffce642ee404dde36c8759f27dca3  tessdata@4.0.0_fast/jpn.traineddata.gz
1f3417aac72ecb6eaf59a33783a4fd6b6282820a7f2e7ed751ff21955f70ad1a8018e62d44e96bf4fd093fe32934d09c  tesseract.js-core@5.1.1/LICENSE
10a598e490f0a61428cb186f614ede68273243411d57a7d92b72f6bf37d972fda272145d35dea94a7c963cdbfa7ccb91  tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js
60cd46fb3696632f554913f60b5d352c283387b9f71ea6fa3849bda83a196200800ec9e2de79c40ac902dd689a95007b  tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js
6e52c73db844ccc85b16a84b2f439b00fa235b655b9898917287f2cfb4de26b70d815ef75554c0991038b33245bbe079  tesseract.js@5.1.1/LICENSE.md
189a92bbbbee790f6a37413dc8b3dbdd6b6977b3ab80af0a998cc2f13d48cac1b56dcbf1bc83b8aad611fc3dc0f7dd45  tesseract.js@5.1.1/dist/tesseract.min.js
5392eb2cd5db7bb4d4763df5f8b73fc0aeb1cf35ee169ce3b6d360e67a54158abcb3e48f39c058b5177f1345920b91cb  tesseract.js@5.1.1/dist/tesseract.min.js.LICENSE.txt
cf19fe56aa1f1735e91fdf5d51bddf6b8cb0a1205024fcbaffaa046891cf95b9595ebe776b4835265ebbdb4be04b307b  tesseract.js@5.1.1/dist/worker.min.js
c4c088e24b6e9fda8ada4d4e1f928a7cd90bba8cbf83ebd1c2c7d8f76ff7124b9b9c97f68b09f2e99313e252fb2b7f53  tesseract.js@5.1.1/dist/worker.min.js.LICENSE.txt
df41bf006456108571f4cb737e3d653b7cee6cb9b34809303f3f07d045f03d8ae4fe45b7cc4bf6ea5671a91e6cf71ed2  xlsx@0.20.3/LICENSE
127c98d3f1921d0192c5280cc1a20fcd21126eaa0e2d27b17e748c37600ffb7f429269fddacb700016729ead49cb3753  xlsx@0.20.3/dist/xlsx.full.min.js
```
