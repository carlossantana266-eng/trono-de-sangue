(function () {
  const URL_KEY = 'trono_online_url';
  const TOK_KEY = 'trono_online_token';

  let apiBase = (localStorage.getItem(URL_KEY) || '').replace(/\/$/, '');
  let token = localStorage.getItem(TOK_KEY) || '';
  let me = null;
  let tab = 'chat';
  let msgs = [];
  let rank = [];
  let status = '';

  async function api(path, opts) {
    if (!apiBase) throw new Error('Cole a URL do backend no Render primeiro.');
    const headers = Object.assign({ 'Content-Type': 'application/json' }, (opts && opts.headers) || {});
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(apiBase + path, Object.assign({}, opts, { headers }));
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || ('Erro HTTP ' + r.status));
    return data;
  }

  function injectStyles() {
    const css = document.createElement('style');
    css.textContent = `
      #ts-on-btn {
        position: fixed; bottom: calc(var(--ts-dock-bottom, 73px) + 31px); left: 8px; z-index: 999990;
        background: rgba(18,38,54,.94); color: #8ad8ff; border: 1px solid #48a6d6;
        border-radius: 8px; padding: 5px 9px; font: 700 10px/1 system-ui, sans-serif;
        min-height: 25px; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.55);
      }
      #ts-on-overlay {
        position: fixed; inset: 0; z-index: 999999; background: rgba(0,0,0,.8);
        display: none; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;
      }
      .ts-on-card {
        width: 100%; max-width: 380px; max-height: 86vh; overflow-y: auto;
        background: #121821; color: #e8eef5; border: 1px solid #48a6d6;
        border-radius: 14px; padding: 12px; box-sizing: border-box; font: 12.5px/1.35 system-ui, sans-serif;
      }
      .ts-on-row { display: flex; gap: 5px; margin-top: 6px; align-items: center; }
      .ts-on-in { flex: 1; background: #0c1016; color: #fff; border: 1px solid #35475e; border-radius: 7px; padding: 7px 8px; font-size: 12px; box-sizing: border-box; }
      .ts-on-btn { background: #48a6d6; color: #0b1118; border: none; border-radius: 7px; padding: 7px 10px; font: 700 11px/1 system-ui, sans-serif; cursor: pointer; min-height: 30px; }
      .ts-on-btn.alt { background: #223042; color: #8ad8ff; border: 1px solid #3c5978; }
      .ts-on-btn:disabled { opacity: .45; cursor: default; }
      .ts-on-box { background: #18212c; border: 1px solid #2f4157; border-radius: 9px; padding: 8px; margin-top: 8px; }
    `;
    document.head.appendChild(css);
  }

  let overlay = null;
  let card = null;

  async function syncData() {
    if (!apiBase) return;
    try {
      const c = await api('/api/chat');
      msgs = c.messages || [];
      const rk = await api('/api/ranking');
      rank = rk.ranking || [];
      if (token) {
        const st = await api('/api/state');
        me = st.user;
      }
      status = 'Conectado ✅';
    } catch (err) {
      status = err.message;
    }
    render();
  }

  function render() {
    if (!card || overlay.style.display !== 'flex') return;
    card.textContent = '';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;';
    const hTitle = document.createElement('b');
    hTitle.textContent = '🌐 Trono Online (Render)';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'ts-on-btn alt';
    x.textContent = '✕';
    x.onclick = () => { overlay.style.display = 'none'; };
    head.appendChild(hTitle);
    head.appendChild(x);
    card.appendChild(head);

    const urlRow = document.createElement('div');
    urlRow.className = 'ts-on-row';
    const uIn = document.createElement('input');
    uIn.className = 'ts-on-in';
    uIn.placeholder = 'https://seu-servico.onrender.com';
    uIn.value = apiBase;
    const uBtn = document.createElement('button');
    uBtn.type = 'button';
    uBtn.className = 'ts-on-btn';
    uBtn.textContent = 'Ligar';
    uBtn.onclick = () => {
      apiBase = (uIn.value || '').trim().replace(/\/$/, '');
      localStorage.setItem(URL_KEY, apiBase);
      syncData();
    };
    urlRow.appendChild(uIn);
    urlRow.appendChild(uBtn);
    card.appendChild(urlRow);

    if (status) {
      const stEl = document.createElement('div');
      stEl.style.cssText = 'font-size:10.5px;color:#9bd2f5;margin-top:4px;';
      stEl.textContent = status;
      card.appendChild(stEl);
    }

    const tabs = document.createElement('div');
    tabs.className = 'ts-on-row';
    [['chat', '💬 Chat'], ['rank', '🏆 Ranking'], ['conta', '👤 Conta']].forEach(([id, lbl]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ts-on-btn ' + (tab === id ? '' : 'alt');
      b.style.flex = '1';
      b.textContent = lbl;
      b.onclick = () => { tab = id; render(); };
      tabs.appendChild(b);
    });
    card.appendChild(tabs);

    const box = document.createElement('div');
    box.className = 'ts-on-box';

    if (tab === 'chat') {
      const list = document.createElement('div');
      list.style.cssText = 'max-height:170px;overflow-y:auto;font-size:11.5px;';
      msgs.forEach((m) => {
        const d = document.createElement('div');
        d.style.marginBottom = '4px';
        const nm = document.createElement('b');
        nm.style.color = m.vip ? '#ffe27a' : '#8ad8ff';
        nm.textContent = (m.vip ? '👑 ' : '') + m.user + ': ';
        const tx = document.createElement('span');
        tx.textContent = m.text;
        d.appendChild(nm);
        d.appendChild(tx);
        list.appendChild(d);
      });
      if (!msgs.length) list.textContent = 'Sem mensagens ainda.';
      box.appendChild(list);

      const sr = document.createElement('div');
      sr.className = 'ts-on-row';
      const mi = document.createElement('input');
      mi.className = 'ts-on-in';
      mi.placeholder = token ? 'Digite sua mensagem...' : 'Faça login na aba Conta';
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.className = 'ts-on-btn';
      mb.textContent = 'Enviar';
      mb.disabled = !token;
      mb.onclick = async () => {
        try {
          const d = await api('/api/chat', { method: 'POST', body: JSON.stringify({ text: mi.value }) });
          msgs = d.messages || msgs;
          mi.value = '';
          status = 'Enviado!';
          render();
        } catch (err) {
          status = err.message;
          render();
        }
      };
      sr.appendChild(mi);
      sr.appendChild(mb);
      box.appendChild(sr);
    } else if (tab === 'rank') {
      rank.forEach((r, idx) => {
        const d = document.createElement('div');
        d.style.cssText = 'display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #263447;';
        const nm = document.createElement('span');
        nm.textContent = '#' + (idx + 1) + ' ' + r.username;
        const val = document.createElement('b');
        val.textContent = '⚡' + (r.power || 0) + ' · 🪙' + (r.gold || 0);
        d.appendChild(nm);
        d.appendChild(val);
        box.appendChild(d);
      });
      if (!rank.length) box.textContent = 'Nenhum jogador no ranking ainda.';
    } else {
      if (!me) {
        const u = document.createElement('input');
        u.className = 'ts-on-in';
        u.placeholder = 'Usuário (ex: carlos)';
        u.style.width = '100%';
        const e = document.createElement('input');
        e.className = 'ts-on-in';
        e.placeholder = 'E-mail (opcional p/ login)';
        e.style.cssText = 'width:100%;margin-top:5px;';
        const p = document.createElement('input');
        p.className = 'ts-on-in';
        p.type = 'password';
        p.placeholder = 'Senha (6+ caracteres)';
        p.style.cssText = 'width:100%;margin-top:5px;';
        box.appendChild(u);
        box.appendChild(e);
        box.appendChild(p);

        const br = document.createElement('div');
        br.className = 'ts-on-row';
        const lB = document.createElement('button');
        lB.type = 'button';
        lB.className = 'ts-on-btn';
        lB.style.flex = '1';
        lB.textContent = 'Entrar';
        const rB = document.createElement('button');
        rB.type = 'button';
        rB.className = 'ts-on-btn alt';
        rB.style.flex = '1';
        rB.textContent = 'Criar Conta';
        lB.onclick = async () => {
          try {
            const d = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: u.value, password: p.value }) });
            token = d.token;
            me = d.user;
            localStorage.setItem(TOK_KEY, token);
            status = 'Logado!';
            render();
          } catch (err) {
            status = err.message;
            render();
          }
        };
        rB.onclick = async () => {
          try {
            const d = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ username: u.value, email: e.value, password: p.value }) });
            token = d.token;
            me = d.user;
            localStorage.setItem(TOK_KEY, token);
            status = 'Conta criada!';
            render();
          } catch (err) {
            status = err.message;
            render();
          }
        };
        br.appendChild(lB);
        br.appendChild(rB);
        box.appendChild(br);
      } else {
        const info = document.createElement('div');
        info.textContent = (me.vip ? '👑 ' : '') + me.username + ' · Ouro online: ' + me.gold + (me.isAdmin ? ' [ADMIN]' : '');
        box.appendChild(info);

        if (me.isAdmin) {
          const ar = document.createElement('div');
          ar.className = 'ts-on-row';
          const amt = document.createElement('input');
          amt.className = 'ts-on-in';
          amt.type = 'number';
          amt.value = '5000';
          const gb = document.createElement('button');
          gb.type = 'button';
          gb.className = 'ts-on-btn';
          gb.textContent = 'Admin +Ouro';
          gb.onclick = async () => {
            try {
              const d = await api('/api/admin/grant', { method: 'POST', body: JSON.stringify({ target: me.username, amount: Number(amt.value) }) });
              me = d.user;
              status = 'Creditado no servidor!';
              render();
            } catch (err) {
              status = err.message;
              render();
            }
          };
          ar.appendChild(amt);
          ar.appendChild(gb);
          box.appendChild(ar);
        }

        const out = document.createElement('button');
        out.type = 'button';
        out.className = 'ts-on-btn alt';
        out.style.cssText = 'width:100%;margin-top:8px;';
        out.textContent = 'Sair';
        out.onclick = () => {
          token = '';
          me = null;
          localStorage.removeItem(TOK_KEY);
          render();
        };
        box.appendChild(out);
      }
    }
    card.appendChild(box);
  }

  function mount() {
    injectStyles();
    const btn = document.createElement('button');
    btn.id = 'ts-on-btn';
    btn.type = 'button';
    btn.textContent = '🌐 Online';
    document.body.appendChild(btn);

    overlay = document.createElement('div');
    overlay.id = 'ts-on-overlay';
    card = document.createElement('div');
    card.className = 'ts-on-card';
    overlay.appendChild(card);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.style.display = 'none';
    });
    document.body.appendChild(overlay);

    btn.addEventListener('click', () => {
      overlay.style.display = 'flex';
      render();
      syncData();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
