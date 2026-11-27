// js/plan.js — プランと期限（会社の表の plan・trial_until・paid_until・member_limit。決めるのは運営だけ。利用者は読めるが書けない。supabase/migrations/003_plans.sql）
//   値段と段の中身は docs/handoff/03-decisions.md（2026-11-12）。値段・人数・写真の量を変えたら 4 か所を一緒に直す: index.html の申し込みの表・info/about.html・tools/org.mjs の PLANS・legal/tokusho.html（tests/plan.test.js が突き合わせる。このファイルに値段は無い）
const Plan = (() => {
  const SITE = 'app.timerich.win'; // PDF の名入れに出す行き先（名前とドメインを決め直したらここだけ直す）
  const CONTACT = 'support@timerich.win'; // 支払い・問い合わせの連絡先（LINE 公式アカウントができたら足す）
  const TERMS_VERSION = '2026-11-27'; // 利用規約・プライバシーポリシーの版（中身を変えたら上げる＝管理者にもう一度同意を求める）
  // free = 無料（期限なし・案件の登録は月 2 件まで。supabase/migrations/005_free_plan.sql）／trial = 運営が貸す期限つきの使い放題
  const NAMES = { free: '無料', trial: 'お試し', light: 'ライト', standard: 'スタンダード' };
  // Stripe の支払いリンク（公開してよい URL）。空の間は、申し込みの画面に連絡先を出す。portal = 支払いの管理・解約のページ
  //   リンクを作るとき: 値段は税別の 3,980／39,800／7,980／79,800 円ちょうど（Worker が額でプランを見分ける）・支払い後の戻り先は https://app.timerich.win/#paid
  const PAY = { light_m: '', light_y: '', standard_m: '', standard_y: '', portal: '' };
  // 申し込みの欄の「人間かどうかの確かめ」（Cloudflare Turnstile）のサイトキー（公開してよい値）。空の間は出さない。秘密の方は Worker の TURNSTILE_SECRET
  const TURNSTILE = '';
  // 支払いページの URL（会社の id を付ける。払った知らせが、どの会社の分かを Worker が知るため）
  const payUrl = (key, orgId) => (PAY[key] && orgId ? PAY[key] + (PAY[key].includes('?') ? '&' : '?') + 'client_reference_id=' + encodeURIComponent(orgId) : '');
  const DAY = 86400000;
  const org = () => (typeof ctx !== 'undefined' && ctx && ctx.org) || null;
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const dayOf = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null; };
  const addDays = (s, n) => { const t = dayOf(s); if (t === null) return ''; const d = new Date(t + n * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const jp = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${+m[2]}月${+m[3]}日` : ''; };
  // 期限まであと何日か（今日が期限の日 = 0・過ぎた = マイナス）。期限が入っていない = null（数えない）
  function daysLeft(o, now) {
    if (!o || !NAMES[o.plan]) return null;
    const until = o.plan === 'free' ? null : dayOf(o.plan === 'trial' ? o.trial_until : o.paid_until);
    return until === null ? null : Math.round((until - (now === undefined ? today() : now)) / DAY);
  }
  // 画面の上に出す知らせ（7日前から。過ぎたら支払いの案内）。出さないときは ''。止めるのは運営が手で行う（自動では止めない）
  function notice(o, now) {
    const left = daysLeft(o, now);
    if (left === null || (left > 7 && !(o.cancel_at && o.plan !== 'trial'))) return '';
    const until = jp(o.plan === 'trial' ? o.trial_until : o.paid_until);
    if (o.plan === 'trial') {
      // お試し（trial）= 運営が貸す期限つきの使い放題。過ぎると無料プランと同じ扱い（月 2 件まで）
      const next = `その後は、案件の登録が月2件までになります。続けて使うときは、設定の「プランを見る・有料プランに申し込む」から申し込んでください（分からないときは ${CONTACT} へ）`;
      return left >= 0 ? `お試しはあと${left}日（${until}まで）。${next}` : `お試しの期限（${until}）を過ぎています。案件の登録は月2件までです。続けて使うときは、設定の「プランを見る・有料プランに申し込む」から申し込んでください（分からないときは ${CONTACT} へ）`;
    }
    // 解約の手続きが済んでいる（有料の最後の日 cancel_at が入っている。Stripe の知らせで入る）: 終わる前から、手元に保存するよう促す
    const cut = jp(addDays(o.cancel_at || o.paid_until, 30)); // 写真が 300MB を超える分を、古い物から消し始める日（消すのは運営。007）
    const save = `写真が300MBを超える分は、${cut}より後に、古い物から消えます。今のうちに、設定の「データを書き出す」で手元に保存してください`;
    if (o.cancel_at && dayOf(o.cancel_at) !== null && dayOf(o.cancel_at) >= (now === undefined ? today() : now)) {
      return `解約の手続きを受け付けています。${jp(o.cancel_at)}まで有料プランです。その後は無料プラン（案件の登録は月2件・写真300MBまで）に戻ります。${save}`;
    }
    if (left >= 0) return '';
    return left < -14 ? `お支払いを確かめられないため、今は無料プランと同じ扱いです（案件の登録は月2件・新しい写真は300MBまで）。${save}。続けるときは、設定の「プランを見る・有料プランに申し込む」から申し込んでください（お心当たりが無いときは ${CONTACT} へ）`
      : `お支払いの期限（${until}）を過ぎています。14日を過ぎると、無料プランと同じ扱い（案件の登録は月2件・新しい写真は300MBまで）になります。お心当たりが無いときは ${CONTACT} へご連絡ください`;
  }
  // 今月の案件の登録の数（q = case_quota の返事 { used, free, limited }。壁の無い会社・読めないときは ''）
  const over = q => !!q && q.limited && q.used >= q.free;
  function quotaNotice(q) {
    if (!q || !q.limited) return '';
    return over(q) ? `今月の無料の登録（${q.free}件）を使い切りました。次の案件を登録するには、有料プランが要ります`
      : `無料プラン: 今月の案件の登録は ${q.used}/${q.free} 件。${q.free + 1}件目からは有料プランです`;
  }
  // 支払いが止まっている有料の会社か（期限から 14 日を過ぎた。DB の org_lapsed と同じ線）
  const lapsed = (o, now) => !!o && (o.plan === 'light' || o.plan === 'standard') && daysLeft(o, now) !== null && daysLeft(o, now) < -14;
  // 「データを書き出す」を案内するか（解約の手続きが済んでいる・支払いの期限を過ぎた）
  const needExport = (o, now) => !!o && (o.plan === 'light' || o.plan === 'standard') && (!!o.cancel_at || (daysLeft(o, now) !== null && daysLeft(o, now) < 0));
  // PDF の下に入れる名入れ（無料・お試し・ライト。スタンダードは出さない。プランが読めないときも出さない）
  function credit() {
    const o = org();
    return o && (o.plan === 'free' || o.plan === 'trial' || o.plan === 'light') ? `現場管理ツールで作成  ${SITE}` : '';
  }
  const size = b => (Number(b) < 1024 ** 3 ? Math.round(Number(b) / 1024 ** 2) + 'MB' : Math.round(Number(b) / 1024 ** 3 * 10) / 10 + 'GB');
  // 設定に出す 1 行（プランが読めないときは ''）
  function summary(o) {
    if (!o || !NAMES[o.plan]) return '';
    if (lapsed(o)) return `無料プランと同じ扱い（${NAMES[o.plan]}のお支払いが止まっています）・案件の登録は月2件まで・新しい招待は5人まで・新しい写真は 300MB まで`;
    const until = jp(o.plan === 'trial' ? o.trial_until : o.paid_until);
    return `${NAMES[o.plan]}プラン${until ? '（' + until + 'まで）' : ''}${o.plan === 'free' ? '・案件の登録は月2件まで' : ''}・${o.member_limit}人まで・写真 ${size(o.file_limit_bytes)} まで${credit() ? '・PDF に名入れあり' : ''}`;
  }
  // 管理者が今の版の規約に同意済みか（会社で1回。同意していなければ、管理者が入ったときに求める）
  const agreed = o => !!o && o.terms_version === TERMS_VERSION;
  // 同意を求めるか: 管理者で、会社の行に同意の列があり（003 を流す前の DB では求めない）、今の版にまだ同意していない
  const needTerms = c => !!c && c.membership.role === 'admin' && 'terms_version' in c.org && !agreed(c.org);
  return { SITE, CONTACT, TERMS_VERSION, NAMES, PAY, payUrl, TURNSTILE, daysLeft, notice, lapsed, needExport, over, quotaNotice, credit, summary, agreed, needTerms };
})();
if (typeof module !== 'undefined') module.exports = Plan;
