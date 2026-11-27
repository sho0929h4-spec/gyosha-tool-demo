// js/plan-ui.js — プランの画面（#plan）: 今のプラン・今月の案件の登録の数・有料プランの申し込み（Stripe の支払いページへ）。画面は index.html の #screen-plan・文言と支払いリンクは js/plan.js
//   無料プランで月 3 件目を登録しようとした時（#case/new）もここに来る（over = true）。払うのは会社の管理者だけ。プランと期限を入れるのは Worker の POST /stripe（画面からは書けない）
const PlanUi = (() => {
  let wired = false;
  const admin = () => ctx.membership.role === 'admin';
  function wire() {
    if (wired) return;
    wired = true;
    $('pl-check').addEventListener('click', () => check());
  }
  function render(over) {
    const q = ctx.quota, o = ctx.org, canPay = admin() && !!Plan.payUrl('light_m', o.id);
    $('pl-over').textContent = over ? Plan.quotaNotice(q) : '';
    $('pl-over').hidden = !over;
    $('pl-now').textContent = '今のプラン: ' + (Plan.summary(o) || '読めませんでした') + (q && q.limited && !over ? '。' + Plan.quotaNotice(q) : '');
    const paid = !!q && !q.limited;
    $('pl-pay').hidden = paid || !canPay;
    document.querySelectorAll('#pl-pay [data-pay]').forEach(a => { a.href = Plan.payUrl(a.dataset.pay, o.id); });
    const help = paid ? 'プランの変更は ' + Plan.CONTACT + ' へご連絡ください'
      : !admin() ? '有料プランの申し込みは、会社の管理者ができます。管理者に頼んでください'
        : canPay ? '' : '有料プランのお申し込みは ' + Plan.CONTACT + ' へご連絡ください';
    $('pl-help').textContent = help;
    $('pl-help').hidden = !help;
    $('pl-portal').hidden = !(paid && admin() && o.stripe_customer && Plan.PAY.portal);
    if (Plan.PAY.portal) $('pl-portal').href = Plan.PAY.portal;
  }
  async function show(over) {
    wire();
    $('pl-msg').textContent = '';
    await App.loadQuota();
    render(!!over && Plan.over(ctx.quota));
    showScreen('plan');
  }
  // 支払いの後（Stripe から #paid で戻った・「支払いを済ませた」を押した）: プランが上がるまで少し待って確かめる（知らせが届くまで数秒〜数分）
  async function check() {
    wire();
    showScreen('plan');
    $('pl-check').disabled = true;
    try {
      for (let i = 0; i < 10; i++) {
        $('pl-msg').className = 'msg';
        $('pl-msg').textContent = '支払いを確かめています…';
        await App.reloadOrg();
        if (ctx.quota && !ctx.quota.limited) break;
        await new Promise(r => setTimeout(r, PlanUi.WAIT));
      }
      const ok = !!ctx.quota && !ctx.quota.limited;
      render(false);
      $('pl-msg').className = 'msg ' + (ok ? 'ok' : 'err');
      $('pl-msg').textContent = ok ? '有料プランになりました。案件を登録できます' : 'まだ支払いを確かめられません。払い終えているときは、数分待ってからもう一度押してください。それでも変わらないときは ' + Plan.CONTACT + ' へご連絡ください';
    } catch (e) {
      $('pl-msg').className = 'msg err';
      $('pl-msg').textContent = '確かめられませんでした: ' + errText(e);
    } finally {
      $('pl-check').disabled = false;
    }
  }
  return { show, check, WAIT: 3000 };
})();
