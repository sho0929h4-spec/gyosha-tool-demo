// js/auth.js — ログイン・ログアウト・パスワード再設定のメール（と、メールのリンクから戻ったときの新しいパスワード）・所属の無い人と利用を終えた会社の人の画面（ログアウトだけ）
const AuthUi = (() => {
  let wired = false;
  // 人間かどうかの確かめ（Cloudflare Turnstile）: 申し込みの欄を開いた時に部品を読み、通ると札（token）が入る。札を確かめるのは Worker（/apply）。サイトキーが空の間は何もしない
  let tsToken = '', tsId = null, tsLoading = false;
  function human() {
    if (!Plan.TURNSTILE || tsId !== null || tsLoading) return;
    tsLoading = true;
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => {
      $('apply-ts').hidden = false;
      tsId = window.turnstile.render('#apply-ts', { sitekey: Plan.TURNSTILE, action: 'turnstile-spin-v1', language: 'ja',
        callback: t => { tsToken = t; }, 'expired-callback': () => { tsToken = ''; }, 'error-callback': () => { tsToken = ''; } });
    };
    s.onerror = () => { tsLoading = false; s.remove(); };
    document.head.appendChild(s);
  }
  const setMsg = (id, text, ok) => { const e = $(id); e.textContent = text || ''; e.classList.toggle('ok', !!ok); e.classList.toggle('err', !ok && !!text); };
  const loginErr = e => (e && (e.status === 400 || e.code === 'invalid_credentials') ? 'メールアドレスかパスワードが違います' : errText(e));

  function wire() {
    if (wired) return;
    wired = true;
    $('login-form').addEventListener('submit', async ev => {
      ev.preventDefault();
      const email = $('login-mail').value.trim(), password = $('login-pw').value;
      if (!email || !password) { setMsg('login-msg', 'メールアドレスとパスワードを入れてください'); return; }
      $('login-btn').disabled = true;
      setMsg('login-msg', '');
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        $('login-pw').value = '';
        await App.signedIn(data.user || data.session.user);
      } catch (e) {
        setMsg('login-msg', loginErr(e));
      } finally {
        $('login-btn').disabled = false;
      }
    });
    // ホーム画面に追加の案内（スマホのブラウザで開いているときだけ。追加した後の全画面では出さない）
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), home = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (!home && (ios || /Android/.test(navigator.userAgent))) {
      $('a2hs').textContent = ios ? 'iPhone: Safari の共有ボタン（四角から上向きの矢印）→「ホーム画面に追加」で、アプリのように使えます' : 'Android: Chrome の右上のメニュー →「ホーム画面に追加」で、アプリのように使えます';
      $('a2hs').hidden = false;
    }
    // 新規の申し込み（会社を作るのは運営。ここは送るだけ。送り先は Worker の POST /apply）
    $('apply-open').addEventListener('click', () => {
      $('apply').hidden = !$('apply').hidden;
      $('forgot').hidden = true;
      if (!$('apply').hidden) { $('apply-company').focus(); $('apply').scrollIntoView({ block: 'start' }); human(); }
    });
    $('apply-send').addEventListener('click', async () => {
      const v = id => $(id).value.trim();
      const a = { company: v('apply-company'), name: v('apply-name'), email: v('apply-mail'), tel: v('apply-tel'), agree: $('apply-agree').checked, terms: Plan.TERMS_VERSION };
      if (!a.company || !a.name) { setMsg('apply-msg', '会社名とお名前を入れてください'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) { setMsg('apply-msg', 'メールアドレスを入れてください'); return; }
      if (!/^[0-9+() -]*$/.test(a.tel)) { setMsg('apply-msg', '電話番号は数字と - で入れてください'); return; }
      if (!a.agree) { setMsg('apply-msg', '利用規約とプライバシーポリシーを読んで、同意の印を入れてください'); return; }
      if (Plan.TURNSTILE) { if (!tsToken) { setMsg('apply-msg', '「人間かどうかの確かめ」が終わるまで、少し待ってからもう一度押してください'); human(); return; } a.ts = tsToken; }
      $('apply-send').disabled = true;
      try {
        await Files.apply(a);
        ['apply-company', 'apply-name', 'apply-mail', 'apply-tel'].forEach(id => { $(id).value = ''; });
        $('apply-agree').checked = false;
        setMsg('apply-msg', 'お申し込みを受け付けました。' + a.email + ' へ招待メールを送りました。メールのリンクからパスワードを決めると、すぐ使い始められます。数分たっても届かないときは、迷惑メールを見てください。前に登録したことがある方は、上の「パスワードを忘れた」からお入りください。それでも入れないときは ' + Plan.CONTACT + ' へご連絡ください', true);
      } catch (e) {
        setMsg('apply-msg', '送れませんでした: ' + errText(e));
      } finally {
        $('apply-send').disabled = false;
        tsToken = ''; // 札は 1 回だけ使える。次の申し込みのために取り直す
        if (window.turnstile && tsId !== null) { try { window.turnstile.reset(tsId); } catch (e) { /* 取り直せなくても、読み込み直せば直る */ } }
      }
    });
    $('forgot-open').addEventListener('click', () => {
      $('forgot').hidden = !$('forgot').hidden;
      $('apply').hidden = true;
      if (!$('forgot').hidden) { $('forgot-mail').value = $('login-mail').value.trim(); $('forgot-mail').focus(); }
    });
    $('forgot-send').addEventListener('click', async () => {
      const email = $('forgot-mail').value.trim();
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) { setMsg('forgot-msg', 'メールアドレスを入れてください'); return; }
      $('forgot-send').disabled = true;
      try {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (error) throw error;
        // 登録の有無はここでは分からない（無くても成功が返る）。だから「送りました」と言い切らない
        setMsg('forgot-msg', '受け付けました。このメールアドレスが登録されていれば、再設定のメールが届きます。登録されていないアドレスには何も送られません（数分待っても届かないときは、迷惑メールを見るか、会社の管理者に招待を頼んでください）', true);
      } catch (e) {
        setMsg('forgot-msg', '送れませんでした: ' + errText(e));
      } finally {
        $('forgot-send').disabled = false;
      }
    });
    $('recover-save').addEventListener('click', async () => {
      const pw = $('recover-pw').value;
      if (pw.length < 8) { setMsg('recover-msg', 'パスワードは8文字以上にしてください'); return; }
      $('recover-save').disabled = true;
      try {
        const { data, error } = await sb.auth.updateUser({ password: pw });
        if (error) throw error;
        $('recover-pw').value = '';
        $('recover').hidden = true;
        $('login-form').hidden = false;
        await App.signedIn(data.user);
      } catch (e) {
        setMsg('recover-msg', '変えられませんでした: ' + errText(e));
      } finally {
        $('recover-save').disabled = false;
      }
    });
    // 規約への同意（会社の管理者が最初に入ったとき・規約の版が変わったとき。記録は agree_terms が会社ごとに残す）
    $('terms-ok').addEventListener('click', async () => {
      if (!$('terms-check').checked) { setMsg('terms-msg', '読んで、同意の印を入れてください'); return; }
      $('terms-ok').disabled = true;
      try {
        const { error } = await sb.rpc('agree_terms', { p_version: Plan.TERMS_VERSION });
        if (error) throw error;
        ctx.org.terms_version = Plan.TERMS_VERSION;
        $('terms-check').checked = false;
        setMsg('terms-msg', '');
        App.route();
      } catch (e) {
        setMsg('terms-msg', '記録できませんでした: ' + errText(e));
      } finally {
        $('terms-ok').disabled = false;
      }
    });
    $('terms-logout').addEventListener('click', async () => {
      const { error } = await sb.auth.signOut();
      if (error) toast('ログアウトできませんでした: ' + errText(error));
    });
    $('nm-logout').addEventListener('click', async () => {
      const { error } = await sb.auth.signOut();
      if (error) toast('ログアウトできませんでした: ' + errText(error));
    });
    $('logout').addEventListener('click', async () => {
      if (!(await askPopup('ログアウトしますか？', { title: 'ログアウト', okLabel: 'ログアウト', id: 'logout-ask' }))) return;
      const { error } = await sb.auth.signOut();
      if (error) toast('ログアウトできませんでした: ' + errText(error));
    });
  }
  // apply = true なら新規の申し込みの欄を開いておく（#apply）
  function show(apply) {
    wire();
    showScreen('login');
    if (apply && $('apply').hidden) $('apply-open').click();
  }
  function terms() { wire(); showScreen('terms'); }
  // 再設定メールのリンクから開いた（Supabase が PASSWORD_RECOVERY を知らせる）
  // invite = 招待メールから来た初めての人。どちらも、ログインの欄は隠す（上の欄に打ってしまうので）
  function recovery(invite) {
    wire();
    $('login-form').hidden = true;
    $('recover-t').textContent = invite ? 'パスワードを決める' : '新しいパスワードを決める';
    $('recover-d').hidden = !invite;
    // 誰のアカウントのパスワードを決めるのかを出す（他人が送ったリンクで、知らないアカウントに入らされた時に気づけるように。2026-11-26 の点検）
    $('recover-who').hidden = true;
    sb.auth.getUser().then(r => { const m = r && r.data && r.data.user && r.data.user.email; if (m) { $('recover-who').textContent = 'アカウント: ' + m + '（自分のメールアドレスでなければ、閉じてください）'; $('recover-who').hidden = false; } }).catch(() => {});
    $('recover').hidden = false;
    showScreen('login');
    $('recover-pw').focus();
  }
  function error(text) { wire(); setMsg('login-msg', text); }
  // 知らせ（自動ログアウトなど）。失敗ではないので赤くしない
  function info(text) { wire(); const e = $('login-msg'); e.textContent = text || ''; e.classList.remove('ok', 'err'); }
  // closed = 会社が利用を終えた（App の my_status）。どちらもログアウトだけ
  function noMember(closed) {
    wire();
    $('nm-msg').textContent = closed ? 'この会社は利用を終えています' : 'この会社のメンバーではありません。管理者に招待を頼んでください';
    $('nm-help').textContent = closed ? '退会したとき・運営者が利用を止めたときに、この画面になります。続けて使うとき・データの書き出しが要るときは、' + Plan.CONTACT + ' へご連絡ください（データは、利用を終えてから30日後に消します）' : '';
    $('nm-help').hidden = !closed;
    showScreen('nomember');
  }
  return { show, recovery, error, info, noMember, terms };
})();
