(function () {
  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.token';
  var state = { token: null, data: null, revision: null, activeReport: null, timer: null };

  function $(id) { return document.getElementById(id); }

  function rpc(name, body) {
    if (!cfg.SUPABASE_URL || !cfg.ANON_KEY) {
      return Promise.reject(new Error('no_config'));
    }
    return fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': cfg.ANON_KEY,
        'Authorization': 'Bearer ' + cfg.ANON_KEY
      },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) {
          var msg = (data && (data.message || data.error_description || data.hint)) || ('http_' + res.status);
          var err = new Error(msg);
          err.code = msg;
          throw err;
        }
        return data;
      });
    });
  }

  function showLogin(msg) {
    $('main').hidden = true;
    $('login').hidden = false;
    $('login-msg').textContent = msg || '';
    $('password').value = '';
  }

  function showMain() {
    $('login').hidden = true;
    $('main').hidden = false;
  }

  function fmtStamp(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return 'آخر تحديث: ' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function render(data) {
    var payload = (data && data.payload) || {};
    $('company').textContent = payload.company || 'مرتباتي';
    $('who').textContent = data && data.display_name ? '— ' + data.display_name : '';
    $('stamp').textContent = fmtStamp(data && data.pushed_at);

    var reports = payload.reports || [];
    var tabs = $('tabs');
    tabs.innerHTML = '';
    $('report').innerHTML = '';

    if (!reports.length) {
      $('empty').hidden = false;
      return;
    }
    $('empty').hidden = true;

    if (!state.activeReport || !reports.some(function (r) { return r.key === state.activeReport; })) {
      state.activeReport = reports[0].key;
    }

    reports.forEach(function (r) {
      var b = document.createElement('button');
      b.className = 'tab';
      b.textContent = r.title || r.key;
      b.setAttribute('aria-selected', String(r.key === state.activeReport));
      b.addEventListener('click', function () {
        state.activeReport = r.key;
        render(state.data);
      });
      tabs.appendChild(b);
    });

    var active = reports.filter(function (r) { return r.key === state.activeReport; })[0];
    (active.branches || []).forEach(function (blk) {
      var card = document.createElement('section');
      card.className = 'block';
      var h = document.createElement('h3');
      h.textContent = blk.branch || '';
      card.appendChild(h);

      var wrap = document.createElement('div');
      wrap.className = 'tablewrap';
      var table = document.createElement('table');
      var thead = document.createElement('thead');
      var trh = document.createElement('tr');
      (blk.columns || []).forEach(function (c) {
        var th = document.createElement('th');
        th.textContent = c;
        trh.appendChild(th);
      });
      thead.appendChild(trh);
      table.appendChild(thead);

      var tbody = document.createElement('tbody');
      (blk.rows || []).forEach(function (row) {
        var tr = document.createElement('tr');
        row.forEach(function (cell) {
          var td = document.createElement('td');
          var s = cell == null ? '' : String(cell);
          td.textContent = s;
          if (/^-?[\d][\d,\.\s%]*$/.test(s)) td.className = 'num';
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      if (blk.totals && blk.totals.length) {
        var trt = document.createElement('tr');
        trt.className = 'total';
        blk.totals.forEach(function (cell) {
          var td = document.createElement('td');
          var s = cell == null ? '' : String(cell);
          td.textContent = s;
          if (/^-?[\d][\d,\.\s%]*$/.test(s)) td.className = 'num';
          trt.appendChild(td);
        });
        tbody.appendChild(trt);
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      card.appendChild(wrap);
      $('report').appendChild(card);
    });

    if (!(active.branches || []).length) {
      var p = document.createElement('p');
      p.className = 'muted center';
      p.textContent = 'مفيش بيانات في التقرير ده لحد دلوقتي.';
      $('report').appendChild(p);
    }
  }

  function pull() {
    return rpc('manager_pull', { p_token: state.token }).then(function (data) {
      if (data && data.empty) {
        state.data = { payload: { reports: [] } };
        render(state.data);
        return;
      }
      state.data = data;
      render(data);
    });
  }

  function checkRevision() {
    if (!state.token) return;
    rpc('manager_revision', { p_token: state.token }).then(function (rev) {
      if (String(rev) !== String(state.revision)) {
        state.revision = rev;
        return pull();
      }
    }).catch(function (e) {
      if (e.code === 'bad_session') {
        sessionStorage.removeItem(TOKEN_KEY);
        state.token = null;
        stopTimer();
        showLogin('الجلسة انتهت، ادخل تاني.');
      }
    });
  }

  function startTimer() {
    stopTimer();
    state.timer = setInterval(checkRevision, 20000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) checkRevision();
    });
  }
  function stopTimer() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }

  function loginError(e) {
    var c = String(e && e.code || '');
    if (c.indexOf('bad_login') >= 0) return 'اسم المستخدم أو كلمة السر غلط.';
    if (c.indexOf('too_many_attempts') >= 0) return 'محاولات دخول كتير. جرب تاني بعد ربع ساعة.';
    if (c.indexOf('bad_token') >= 0) return 'حصلت مشكلة في الإعداد.';
    if (c === 'no_config') return 'الصفحة لسه مش متظبطة.';
    return 'مش قادر أدخل دلوقتي. جرب تاني.';
  }

  $('login-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var btn = $('login-btn');
    btn.disabled = true;
    $('login-msg').textContent = '';
    rpc('manager_login', { p_username: $('username').value.trim(), p_password: $('password').value })
      .then(function (res) {
        state.token = res.token;
        state.revision = null;
        sessionStorage.setItem(TOKEN_KEY, res.token);
        showMain();
        return pull().then(function () { startTimer(); });
      })
      .catch(function (e) { $('login-msg').textContent = loginError(e); })
      .then(function () { btn.disabled = false; });
  });

  $('refresh').addEventListener('click', function () {
    $('refresh').disabled = true;
    pull().catch(function () {}).then(function () { $('refresh').disabled = false; });
  });

  $('logout').addEventListener('click', function () {
    sessionStorage.removeItem(TOKEN_KEY);
    state.token = null;
    state.data = null;
    stopTimer();
    showLogin('');
  });

  var saved = sessionStorage.getItem(TOKEN_KEY);
  if (saved) {
    state.token = saved;
    showMain();
    pull().then(function () { startTimer(); }).catch(function (e) {
      if (e.code === 'bad_session') {
        sessionStorage.removeItem(TOKEN_KEY);
        state.token = null;
        showLogin('ادخل تاني.');
      } else {
        showMain();
      }
    });
  } else {
    showLogin('');
  }
})();
