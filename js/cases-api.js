// js/cases-api.js — 案件・元請（clients）・案件ごとの書類の数の読み書き（sb = 本物の Supabase か偽物）
const CasesApi = (() => {
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const COLS = ['name', 'room', 'address', 'client_id', 'client_name', 'client_contact', 'client_email', 'memo', 'survey_at', 'work_start', 'work_end'];
  const pick = row => Object.fromEntries(COLS.filter(k => k in row).map(k => [k, row[k]]));
  return {
    list: () => sbAll(() => sb.from('cases').select('*').is('archived_at', null).order('created_at', { ascending: false })),
    get: async id => ok(await sb.from('cases').select('*').eq('id', id).maybeSingle()),
    create: async row => ok(await sb.from('cases').insert(pick(row)).select().single()),
    // held = 画面が開いた時の行を渡すと、その後にほかの人が直していたら保存しない（SaveGuard。案件の編集）。渡さなければ今までどおり
    update: async (id, row, held) => (held ? SaveGuard.update('cases', held, pick(row), '*') : ok(await sb.from('cases').update(pick(row)).eq('id', id).select().single())),
    // 片付けた案件も入れた全部（案件一覧。ふだんの一覧と「片付けた案件」は画面で分ける = CaseLogic.listed）
    listAll: () => sbAll(() => sb.from('cases').select('*').order('created_at', { ascending: false })),
    // 片付ける（on = true）・一覧に戻す（false）。全員ができる
    setArchived: async (id, on) => ok(await sb.from('cases').update({ archived_at: on ? new Date().toISOString() : null }).eq('id', id).select().single()),
    // 完全に消す（管理者だけ = policy cases_del。一般の人は 0 件で返るので、消えていなければ失敗にする）。請求に上がった見積があると DB が case_billed で断る
    async remove(id) {
      if (!ok(await sb.from('cases').delete().eq('id', id).select()).length) throw Object.assign(new Error('not deleted'), { code: '42501' });
    },
    // 見積の系列のフェーズ（完全に消す前に、請求に上がった見積が無いかを画面で先に確かめる）
    phases: series => (series.length ? sbAll(() => sb.from('estimate_phases').select('series_id,phase').in('series_id', series)) : Promise.resolve([])),
    clients: () => sbAll(() => sb.from('clients').select('*').order('name')),
    // 元請の名前が初めてなら clients に足す（同じ名前があればそれを使い、担当者・メールが空なら埋める）
    async ensureClient(name, contact, email) {
      const n = String(name || '').trim();
      if (!n) return null;
      const found = ok(await sb.from('clients').select('*').eq('name', n).maybeSingle());
      if (found) {
        const patch = {};
        if (!found.contact && contact) patch.contact = contact;
        if (!found.email && email) patch.email = email;
        if (Object.keys(patch).length) ok(await sb.from('clients').update(patch).eq('id', found.id));
        return found.id;
      }
      return ok(await sb.from('clients').insert({ name: n, contact: contact || '', email: email || '' }).select().single()).id;
    },
    // 書類の数（案件一覧の札）: { [case_id]: { report: n } }
    async docCounts() {
      const out = {};
      (await sbAll(() => sb.from('reports').select('id,case_id'))).forEach(r => {
        const c = out[r.case_id] || (out[r.case_id] = { report: 0 });
        c.report++;
      });
      return out;
    }
  };
})();
