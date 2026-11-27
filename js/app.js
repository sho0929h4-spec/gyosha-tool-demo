// js/app.js — ルーター（location.hash）と共通の道具: $, mk, dBtn, errText, askPopup, showScreen, toast, renderTabs
//   #login #cases #calendar #estimates #case/{id}/estimates #billing #billing/{YYYY-MM} #invoices #invoice/new #daily #daily/{id} #case/new #case/{id} #case/{id}/edit #settings #settings/teikei #settings/teikei/{setId} #report/{id} #estimate/{id} #estimate/{id}/import #teikei/{id} #notice/{id} #drawing/{id} #doc/{type}/{id}
//   ctx = { user, org, membership }（ログインしていなければ null）
let ctx = null;

function $(id) { return document.getElementById(id); }
function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function dBtn(text, cls, onClick) {
  const b = mk('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', () => onClick(b));
  return b;
}
// 失敗の理由（画面に出す文）。通信の失敗は分かる言葉に
function errText(e) {
  const m = e && e.message ? e.message : String(e || '');
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '通信できませんでした。電波の良い所でもう一度お試しください';
  // 権限で断られた（使っている間に一般にされた・policy で 0 件になり single が失敗）か、開いた行がもう無い（single が 0 件）。英語のまま出さない
  if (e && (e.code === '42501' || e.code === 'PGRST116')) return 'この操作はできませんでした。管理者だけができる操作か、対象がもう消されています。画面を開き直してください';
  if (/should be different from the old password/i.test(m)) return '前と同じパスワードは使えません。別のパスワードにしてください';
  if (/Password should be|weak_password/i.test(m) || (e && e.code === 'weak_password')) return 'このパスワードは使えません。8文字以上で、推測されにくいものにしてください';
  if (/two-factor sign-in is required/i.test(m)) return 'この操作には2段階認証が要ります。設定の「2段階認証」で確かめてから、もう一度お試しください';
  if (m === 'already invoiced') return 'この見積は、もう請求書に載っています。直すときは、先に請求書を取り消してください';
  if (m === 'cannot mark') return 'この請求書は、今の状態では入金済みにできません。画面を開き直してください';
  if (e && e.code === '23505') return '同じものがもう登録されています。画面を開き直して確かめてください';
  if (e && (e.code === '23514' || e.code === '22001')) return '入れた内容が長すぎるか、決まりに合いません。数字や文字数を確かめてください';
  if (m === 'plan_limit') return '今月の無料の登録（2件）を使い切りました。有料プランに申し込むと、続けて登録できます';
  if (m === 'case_billed') return '請求に上がった見積がある案件は消せません。「片付ける」を使ってください';
  if (/row-level security/i.test(m)) return 'この操作はできませんでした。管理者だけができる操作か、対象がもう消されています。画面を開き直してください';
  // 英語だけの文（DB や通信の部品の生の文）は、そのまま出さない。短い記号だけ添える（問い合わせの時に伝えてもらう）
  if (m && !/[ぁ-んァ-ヶ一-龥]/.test(m)) { console.warn(e); return 'うまくいきませんでした。もう一度お試しください（記号: ' + String((e && e.code) || m).slice(0, 40) + '）'; }
  return m || '理由が分かりませんでした';
}
// 一覧を全部読む（Supabase は1回 1000 行まで。超えた分は黙って出ないので、1000 行ずつ・1000 行より少なくなるまで）
//   make = 問い合わせを作る関数（絞り込みと並びまで）。ページの境目がずれないよう、並びの最後に id を足す
async function sbAll(make) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const r = await make().order('id').range(i, i + 999);
    if (r.error) throw r.error;
    out.push(...r.data);
    if (r.data.length < 1000) return out;
  }
}
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + id));
  window.scrollTo(0, 0);
}
// 画面下に固定のタブ（02 案件一覧・カレンダー・見積・請求・日報）。<nav class="tabs" data-active="cases"> に入れる。今いる所は太字＋下線（aria-current）
const TABS = [['cases', '案件一覧'], ['calendar', 'カレンダー'], ['estimates', '見積'], ['billing', '請求'], ['daily', '日報']];
function renderTabs() {
  document.querySelectorAll('nav.tabs').forEach(nav => {
    nav.replaceChildren(...TABS.map(([k, label]) => {
      const a = mk('a', 'tab', label);
      a.href = '#' + k;
      a.id = nav.dataset.active + '-tab-' + k;
      if (k === nav.dataset.active) a.setAttribute('aria-current', 'page');
      return a;
    }));
  });
}
let toastTimer = null;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), Math.min(8000, 2500 + String(text).length * 60)); // 長い文は読める長さだけ出す
}

// 確認のポップアップ（confirm() の代わり）。OK = true、右上の × = false。外側のクリックや Esc では閉じない
//   ボタンは「進む」ものだけ（「キャンセル」は置かない。やめるのは × だけ＝迷わせない）
//   askPopup(text, { title, okLabel, danger, id }) → Promise<boolean>
//   input: { label, value, placeholder } を渡すと欄を1つ出し、OK = 入れた文字（前後の空白を除く）、× = null
//   more: [{ label, value, id, danger }] を渡すと OK の上にボタンを足し、押すと { more: value }（図面の印の「削除」など）
//   fields: [{ key, label, value, placeholder, inputMode, options, list（候補）, maxLength, wide（1行まるごと） }]（input と一緒に）を渡すと欄を横に並べて足し、OK = { text: 入れた文字, [key]: 値 }（options があれば選ぶ欄。図面の数量・単位）
function askPopup(text, opts) {
  const o = opts || {};
  const prev = document.getElementById('ask-pop');
  if (prev && prev._done) prev._done(false);
  return new Promise(resolve => {
    const bg = mk('div', 'modal-bg');
    bg.id = 'ask-pop';
    const dlg = mk('div', 'modal');
    if (o.id) dlg.id = o.id;
    dlg.setAttribute('role', 'alertdialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', 'ask-pop-title');
    dlg.setAttribute('aria-describedby', 'ask-pop-t');
    const hd = mk('div', 'modal-hd');
    const h = mk('h3', null, o.title || '確認');
    h.id = 'ask-pop-title';
    const back = document.activeElement;
    const done = v => {
      bg._done = null;
      bg.remove();
      if (back && back.focus && back.isConnected) back.focus({ preventScroll: true });
      resolve(v);
    };
    const x = dBtn('×', 'modal-x', () => done(o.input ? null : false));
    x.id = 'ask-pop-x';
    x.setAttribute('aria-label', '閉じる');
    hd.append(h, x);
    const t = mk('p', 'ask-pop-t', text);
    t.id = 'ask-pop-t';
    const act = mk('div', 'modal-act');
    let inp = null;
    const extra = [];
    const ok = dBtn(o.okLabel || 'OK', 'btn' + (o.danger ? ' red' : ''), () => done(!inp ? true : !extra.length ? inp.value.trim()
      : extra.reduce((r, [k, e]) => { r[k] = e.value.trim(); return r; }, { text: inp.value.trim() })));
    ok.id = 'ask-pop-ok';
    act.append(ok);
    dlg.append(hd, t);
    if (o.input) {
      const f = mk('div', 'ff');
      const l = mk('label', null, o.input.label || '');
      inp = mk('input');
      inp.type = 'text';
      inp.id = l.htmlFor = 'ask-pop-in';
      inp.value = o.input.value || '';
      inp.placeholder = o.input.placeholder || '';
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok.click(); } });
      f.append(l, inp);
      dlg.appendChild(f);
      if (o.fields && o.fields.length) {
        const row = mk('div', 'row');
        o.fields.forEach(x => {
          const ff = mk('div', 'ff'), fl = mk('label', null, x.label || '');
          const e = mk(x.options ? 'select' : 'input');
          if (x.options) x.options.forEach(v => e.appendChild(new Option(v, v)));
          else { e.type = 'text'; e.inputMode = x.inputMode || 'text'; e.placeholder = x.placeholder || ''; e.maxLength = x.maxLength || 12; }
          e.id = fl.htmlFor = 'ask-pop-' + x.key;
          e.value = x.value || '';
          ff.append(fl, e);
          if (x.list) { // 候補（選んでも、自由に書いてもよい）
            const dl = mk('datalist');
            dl.id = 'ask-pop-' + x.key + '-list';
            x.list.forEach(v => dl.appendChild(new Option(v, v)));
            e.setAttribute('list', dl.id);
            e.autocomplete = 'off';
            ff.appendChild(dl);
          }
          (x.wide ? dlg : row).appendChild(ff); // wide = 1行まるごと使う欄（横に並べる欄の上に出る）
          extra.push([x.key, e]);
        });
        dlg.appendChild(row);
      }
    }
    if (o.more && o.more.length) {
      const mr = mk('div', 'modal-act col');
      o.more.forEach(m => { const b = dBtn(m.label, 'btn ghost sm' + (m.danger ? ' danger' : ''), () => done({ more: m.value })); if (m.id) b.id = m.id; mr.appendChild(b); });
      dlg.appendChild(mr);
    }
    dlg.appendChild(act);
    bg.appendChild(dlg);
    bg._done = v => done(o.input && v === false ? null : v);
    document.body.appendChild(bg);
    (inp || ok).focus({ preventScroll: true });
  });
}

// 自動ログアウト: 最後に使った時刻（画面の切り替え・前面に戻った時。1分に1回まで）から IDLE_DAYS 日を超えたら、開いた時・前面に戻った時にログアウト
// shortcut: 端末の localStorage の時刻で見るだけ（時計を進めて戻す・消すと延びる）。サーバのログインの鍵は Supabase 側で別に切れる。サーバで切るなら Supabase Pro のセッションの期限（time-box・inactivity timeout）に替える
const IDLE_DAYS = 30;
const LEAVE_WAIT_MS = 5000; // 自動ログアウトの前に、画面を離れる前の保存を待つ長さ
const Idle = (() => {
  const KEY = 'gt-last-active';
  const get = () => { try { return Number(localStorage.getItem(KEY)); } catch (e) { return 0; } };
  const set = t => { try { localStorage.setItem(KEY, String(t)); } catch (e) { /* 入れられない端末は切らない */ } };
  // 時刻が無い・読めない・未来なら今を入れて続ける
  function over() {
    const now = Date.now(), last = get();
    if (!last || last > now) { set(now); return false; }
    return now - last > IDLE_DAYS * 86400000;
  }
  function touch(force) {
    const now = Date.now(), last = get();
    if (force || !(last <= now && now - last < 60000)) set(now);
  }
  return { over, touch };
})();

// 画面で起きた失敗を運営に知らせる（決定書 D7）。送るのは種類（pdf・upload・load・js）と失敗の名前（TypeError など）だけ。文章・物件名・写真は送らない。1 回の表示で 5 件まで
const Oops = (() => {
  let n = 0;
  function send(kind, e) {
    if (n++ >= 5) return;
    const code = String((e && (e.name || e.code || e.status)) || '').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 60);
    try { Files.oops({ kind, code }); } catch (x) { /* 知らせの失敗で画面を止めない */ }
  }
  return { send };
})();
window.addEventListener('error', ev => Oops.send('js', ev.error));
window.addEventListener('unhandledrejection', ev => Oops.send('js', ev.reason));

// メールのリンク（招待・パスワードの再設定）が切れていた・もう使われていた: Supabase は # に error_code を付けて戻す。読み込みの時に見ておく（あとで # は書き換わる）
const LINK_ERROR = /(^#|&)error_code=/.test(location.hash);

const App = (() => {
  const UUID = '([0-9a-f-]{36})';
  const ROUTES = [
    [/^#login$/, () => AuthUi.show()],
    [/^#apply$/, () => AuthUi.show(true)], // 新規の申し込みの欄を開いたログイン画面（紹介ページ・デモから来る）
    [/^#cases$/, () => CasesUi.show()],
    [/^#cases\/of\/(.+)$/, q => { let s = q; try { s = decodeURIComponent(q); } catch (e) { /* そのまま */ } return CasesUi.show(s); }], // 元請の名前で絞った案件一覧
    [/^#calendar$/, () => CalendarUi.show()],
    [/^#estimates$/, () => PipelineUi.show(null)],
    [new RegExp('^#case/' + UUID + '/estimates$'), id => PipelineUi.show(id)],
    [/^#daily$/, () => DailyUi.list()],
    [new RegExp('^#daily/' + UUID + '$'), id => DailyUi.show(id)],
    [/^#case\/new$/, async () => { await loadQuota(); return Plan.over(ctx.quota) ? PlanUi.show(true) : CaseForm.show(null); }], // 無料プランの月 3 件目からは、先に有料プランの申し込み
    [/^#plan$/, () => PlanUi.show(false)],
    [/^#paid$/, () => PlanUi.check()], // Stripe の支払いページからの戻り先
    [new RegExp('^#case/' + UUID + '/edit$'), id => CaseForm.show(id)],
    [new RegExp('^#case/' + UUID + '$'), id => CaseUi.show(id)],
    [/^#settings$/, () => SettingsUi.show()],
    [/^#settings\/teikei$/, () => TeikeiRatesUi.showList()],
    [/^#settings\/teikei\/([^/]+)$/, id => TeikeiRatesUi.showSet(decodeURIComponent(id))],
    [new RegExp('^#report/' + UUID + '$'), id => ReportUi.show(id)],
    [new RegExp('^#estimate/' + UUID + '$'), id => EstimateUi.show(id)],
    [new RegExp('^#estimate/' + UUID + '/import$'), id => EstimateImportUi.show(id)],
    [new RegExp('^#teikei/' + UUID + '$'), id => TeikeiUi.show(id)],
    [new RegExp('^#notice/' + UUID + '$'), id => NoticeUi.show(id)],
    [new RegExp('^#drawing/' + UUID + '$'), id => DrawingUi.show(id)],
    [/^#billing(?:\/(\d{4}-\d{2}))?$/, ym => BillingUi.show(ym)],
    [/^#invoices$/, () => InvoiceUi.list()],
    [/^#invoice\/new$/, () => InvoiceUi.showNew()],
    [new RegExp('^#doc/(report|estimate|notice|drawing|daily|invoice)/' + UUID + '$'), (type, id) => PreviewUi.show(type, id)]
  ];
  const leaveHooks = []; // 画面を離れる前（報告書の保存待ちなど）
  const onLeave = fn => leaveHooks.push(fn);
  let leaving = false; // 離れる前の保存の途中（SaveGuard: この間は「先に直されました」のポップアップを出さない）
  const runLeave = async () => { leaving = true; try { for (const fn of leaveHooks) { try { await fn(); } catch (e) { console.warn(e); } } } finally { leaving = false; } };

  // 所属が取れない人はログインしたまま「メンバーではありません」か「利用を終えています」の画面だけ（noMember。closed = 会社が利用を終えた＝my_status が 'closed'）
  let noMember = false, closed = false;
  // my_status が引けない（通信・関数の失敗）・思わぬ値なら throw（「メンバーではありません」「利用を終えています」と決めつけない。呼んだ側が「読み込めませんでした」）
  async function setNoMember() {
    const s = await sb.rpc('my_status');
    if (s.error || (s.data !== 'closed' && s.data !== 'none')) throw s.error || new Error('会社の状態を確かめられませんでした。開き直してください');
    noMember = true;
    ctx = null;
    closed = s.data === 'closed';
  }
  async function loadCtx(user) {
    const m = await sb.from('memberships').select('*').eq('user_id', user.id).maybeSingle();
    if (m.error) throw m.error;
    noMember = false;
    closed = false;
    if (!m.data) { await setNoMember(); return; }
    const o = await sb.from('orgs').select('*').eq('id', m.data.org_id).single();
    if (o.error) throw o.error;
    ctx = { user, membership: m.data, org: o.data, quota: null };
    await loadQuota();
    ReportLogic.setCustom(o.data.report_items); // 報告書の項目（会社で1つ）
    document.querySelectorAll('.js-org-name').forEach(e => { e.textContent = ctx.org.name || ''; });
  }
  // 今月の案件の登録の数と、壁があるか（case_quota。005 を流す前の DB・読めないときは null ＝ 画面では止めない。本当の壁は DB の cases_quota）
  async function loadQuota() {
    if (!ctx) return;
    const q = await sb.rpc('case_quota');
    ctx.quota = q.error || !q.data ? null : q.data;
    renderPlan();
  }
  // 支払いの後に、会社の行（プラン・期限）と件数を読み直す
  async function reloadOrg() {
    const o = await sb.from('orgs').select('*').eq('id', ctx.org.id).single();
    if (o.error) throw o.error;
    ctx.org = o.data;
    await loadQuota();
  }
  // プランと期限の知らせ（案件一覧の上の帯。期限の知らせは管理者だけ・件数の知らせは全員。設定の 1 行は全員。文言は js/plan.js）
  function renderPlan() {
    const band = $('plan-band'), due = ctx && ctx.membership.role === 'admin' ? Plan.notice(ctx.org) : '', quota = ctx && !due ? Plan.quotaNotice(ctx.quota) : '';
    band.textContent = due || quota;
    if (quota) band.append(' ', Object.assign(document.createElement('a'), { href: '#plan', textContent: 'プランを見る' }));
    if (due && Plan.needExport(ctx.org)) band.append(' ', Object.assign(document.createElement('a'), { href: '#settings', textContent: 'データを書き出す' })); // 設定の「データを書き出す」（#set-export）へ
    band.hidden = !(due || quota);
    const sum = ctx ? Plan.summary(ctx.org) : '';
    $('set-plan-text').textContent = sum;
    $('set-plan-text').hidden = !sum;
    // 支払いの管理・解約（Stripe のページ）: 払っている会社の管理者だけ
    const portal = ctx && ctx.membership.role === 'admin' && ctx.quota && !ctx.quota.limited && ctx.org.stripe_customer ? Plan.PAY.portal : '';
    $('set-plan-portal').hidden = !portal;
    if (portal) $('set-plan-portal').href = portal;
  }
  let routing = Promise.resolve();
  function route() {
    routing = routing.then(async () => {
      await runLeave();
      const h = location.hash || '#cases';
      if (ctx || noMember) Idle.touch();
      if (noMember) { AuthUi.noMember(closed); return; }
      if (!ctx && h !== '#login' && h !== '#apply') { location.replace('#login'); return; }
      if (ctx && Plan.needTerms(ctx)) { AuthUi.terms(); return; } // 規約に同意するまで、どの画面にも進めない（管理者だけ）
      if (ctx && (h === '#login' || h === '#apply')) { location.replace('#cases'); return; }
      for (const [re, fn] of ROUTES) {
        const m = h.match(re);
        if (m) {
          try { await fn(...m.slice(1)); }
          catch (e) { console.error(e); Oops.send('load', e); toast('画面を開けませんでした: ' + errText(e)); }
          return;
        }
      }
      location.replace('#cases');
    });
    return routing;
  }
  // ログインのあと（AuthUi から）
  async function signedIn(user) {
    Idle.touch(true);
    try { await loadCtx(user); } catch (e) { throw new Error('読み込めませんでした: ' + errText(e)); }
    location.hash = '#cases';
  }
  let recovering = false, outMsg = ''; // outMsg = ログアウトの後（読み込み直した後）にログイン画面へ出す知らせ
  async function start() {
    renderTabs();
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'SIGNED_OUT') {
        // ログアウトしたら読み込み直す: 前の人の案件・元請・メンバーの名前を画面の裏（DOM）に残さない（共有の端末。2026-11-26 の点検）。知らせの文は読み込み直しの後に出す
        ctx = null; noMember = false; closed = false;
        try { if (outMsg) sessionStorage.setItem('gt-out-msg', outMsg); } catch (e) { /* 残せなくてもログアウトはする */ }
        if (location.hash !== '#login') location.hash = '#login';
        location.reload();
      }
      // 再設定メールのリンク・招待メールのリンク（js/supabase.js の SB_INVITE）から開いたら、パスワードを決める画面
      if (ev === 'PASSWORD_RECOVERY' || (ev === 'SIGNED_IN' && window.SB_INVITE)) { const inv = ev !== 'PASSWORD_RECOVERY'; window.SB_INVITE = false; recovering = true; AuthUi.recovery(inv); }
    });
    window.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || !(ctx || noMember)) return;
      if (Idle.over()) { await idleLogout(); route(); } else Idle.touch();
    });
    try { const m = sessionStorage.getItem('gt-out-msg'); if (m) { sessionStorage.removeItem('gt-out-msg'); AuthUi.info(m); } } catch (e) { /* 出せなくてもよい */ }
    try {
      const { data } = await sb.auth.getSession();
      // メールのリンク（招待・パスワードの再設定）から開いたときは今ログインしたところなので、前の時刻で切らない
      if (data && data.session && (recovering || window.SB_INVITE || window.SB_RECOVERY)) Idle.touch(true);
      if (data && data.session && Idle.over()) await idleLogout();
      else if (data && data.session) await loadCtx(data.session.user);
      // 初めの SIGNED_IN が onAuthStateChange を付ける前に済んでいたとき
      if (data && data.session && window.SB_INVITE) { window.SB_INVITE = false; recovering = true; AuthUi.recovery(true); }
    } catch (e) {
      console.error(e);
      ctx = null;
      AuthUi.error('読み込めませんでした: ' + errText(e));
    }
    if (LINK_ERROR && !ctx && !noMember) {
      location.replace('#login');
      AuthUi.error('メールのリンクの期限が切れているか、もう使われています。もう登録が済んでいる方は「パスワードを忘れた」からやり直してください。招待のメールの方は、招待した人（会社で最初の方は ' + Plan.CONTACT + '）に、もう一度送るよう頼んでください');
      return;
    }
    if (recovering) return; // パスワードを決める画面のまま（route すると案件の画面に替わってしまう）。決めたら AuthUi が signedIn を呼ぶ
    route();
  }
  // 役割を DB から引き直す（設定・単価表を開くとき。使っている間に権限が変わっても古いままにしない）。所属が無ければ「メンバーではありません」へ → false
  async function refreshRole() {
    const m = await sb.from('memberships').select('*').eq('user_id', ctx.user.id).maybeSingle();
    if (m.error) { console.warn(m.error); return true; } // 引けないときは今の役割のまま（本当の壁は DB）
    if (!m.data) { await setNoMember(); AuthUi.noMember(closed); return false; }
    ctx.membership = m.data;
    return true;
  }
  async function idleLogout() {
    // 書きかけ（報告書・見積書など）を先に保存する（ログアウトの後では保存できない）。保存が返らなくてもログアウトは止めない（5 秒まで待つ）
    await Promise.race([runLeave(), new Promise(r => setTimeout(r, LEAVE_WAIT_MS))]);
    outMsg = '30日使われなかったのでログアウトしました';
    const { error } = await sb.auth.signOut();
    if (error) { console.warn(error); ctx = null; noMember = false; closed = false; } // 通信できなくても入ったままにしない（次に開いたときにまた試す）
    AuthUi.info(outMsg); // 失敗ではないので赤くしない
  }
  // 設定で会社・自分を直したとき
  function setCtx(part, row) {
    ctx[part] = row;
    renderPlan();
    document.querySelectorAll('.js-org-name').forEach(e => { e.textContent = ctx.org.name || ''; });
  }
  return { start, route, signedIn, onLeave, leaving: () => leaving, setCtx, refreshRole, loadQuota, reloadOrg };
})();

// 画像を縮めて Blob にする（長辺 maxEdge px まで。type は 'image/jpeg' か 'image/png'）。読めない画像は理由付きで失敗
function shrinkImage(file, maxEdge, type, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d');
      if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('画像を変換できませんでした'))), type, quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('この画像は読み込めませんでした（JPEG・PNG を選んでください）')); };
    img.src = url;
  });
}
// 写真・図面・ロゴ・社印の見るための URL（1時間。js/files.js）
async function signedUrl(path) {
  return path ? Files.url(path) : '';
}
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
