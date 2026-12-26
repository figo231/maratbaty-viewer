(function () {
  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.token';
  var state = { token: null, data: null, revision: null, activeReport: null, timer: null, role: null, att: {} };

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

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-att-status]') : null;
    if (!el) return;
    var emp = el.getAttribute('data-emp');
    var st = el.getAttribute('data-att-status');
    state.att = state.att || {};
    state.att[emp] = state.att[emp] || {};
    state.att[emp].status = st;
    render(state.data);
  });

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
    var role = (data && data.role) || state.role || 'viewer';
    state.role = role;
    if (role === 'entry') { renderEntry(data); return; }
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

  function todayISO() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function renderEntry(data) {
    var payload = (data && data.payload) || {};
    var branches = payload.branches || [];
    var emps = payload.employees_lite || [];
    state.att = state.att || {};
    state.att.date = state.att.date || todayISO();
    if (!state.att.branch) state.att.branch = branches[0] || '';

    $('company').textContent = payload.company || 'مرتباتي';
    $('who').textContent = data && data.display_name ? '— ' + data.display_name : '';
    $('stamp').textContent = fmtStamp(data && data.pushed_at);
    $('tabs').innerHTML = '';
    $('empty').hidden = true;

    var list = emps.filter(function (e) { return !state.att.branch || e.branch === state.att.branch; });
    var rows = list.map(function (e) {
      var cur = state.att[e.id] || {};
      var mk = function (k, label) {
        return '<button class="chip ' + (cur.status === k ? 'on' : '') + '" data-att-status="' + k + '" data-emp="' + e.id + '">' + label + '</button>';
      };
      return '<tr><td class="name"><b>' + e.name + '</b><div class="tiny muted">' + (e.job || '') + '</div></td>' +
        '<td>' + (e.branch || '') + '</td>' +
        '<td class="chips-cell">' + mk('present', 'حاضر') + mk('leave', 'إجازة') + mk('absent', 'غياب') + mk('exempt', 'معفى') + '</td>' +
        '<td><input type="time" data-att-time="' + e.id + '" value="' + (cur.arrival || '') + '"></td></tr>';
    }).join('');

    $('report').innerHTML =
      '<div class="block" style="padding:14px 16px">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      '<label class="muted">التاريخ<input type="date" id="attDate" value="' + state.att.date + '" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px"></label>' +
      (branches.length > 1 ? '<label class="muted">الفرع<select id="attBranch" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px">' +
        branches.map(function (b) { return '<option' + (b === state.att.branch ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>' : '') +
      '<button id="attSave" style="padding:10px 18px;border:0;border-radius:10px;background:#0f6b4f;color:#fff;font:inherit;font-weight:700;cursor:pointer">حفظ الحضور</button>' +
      '<span id="attMsg" class="muted"></span>' +
      '</div></div>' +
      '<div class="block"><h3>الموظفين — ' + (state.att.branch || 'كل الفروع') + ' (' + list.length + ')</h3>' +
      '<div class="tablewrap"><table><thead><tr><th>الموظف</th><th>الفرع</th><th>الحالة</th><th>الحضور</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="muted">مفيش موظفين في الفرع ده</td></tr>') +
      '</tbody></table></div></div>';

    var dEl = $('attDate');
    if (dEl) dEl.addEventListener('change', function () { state.att.date = dEl.value; render(state.data); });
    var bEl = $('attBranch');
    if (bEl) bEl.addEventListener('change', function () { state.att.branch = bEl.value; render(state.data); });
    var sEl = $('attSave');
    if (sEl) sEl.addEventListener('click', saveAttendance);
  }

  function saveAttendance() {
    var rows = [];
    var emps = ((state.data && state.data.payload && state.data.payload.employees_lite) || []);
    emps.forEach(function (e) {
      if (state.att.branch && e.branch !== state.att.branch) return;
      var cur = state.att[e.id] || {};
      if (!cur.status) return;
      var t = document.querySelector('[data-att-time="' + e.id + '"]');
      rows.push({
        id: 'web-' + e.id + '-' + state.att.date,
        date: state.att.date, employeeId: e.id, status: cur.status,
        arrival: (t && t.value) || cur.arrival || '', branch: e.branch || state.att.branch,
        share: 100, shift: '', customStart: '', note: ''
      });
    });
    var msg = document.getElementById('attMsg');
    if (!rows.length) { if (msg) msg.textContent = 'علّم حالة موظف واحد على الأقل'; return; }
    if (msg) msg.textContent = 'بيحفظ…';
    rpc('web_attendance_upsert', { p_session: state.token, p_rows: rows })
      .then(function (r) {
        if (msg) msg.textContent = 'اتحفظ ' + ((r && r.saved) || rows.length) + ' سطر — هيظهر في البرنامج على الديسك توب في ثواني';
        state.att = { date: state.att.date, branch: state.att.branch };
        render(state.data);
      })
      .catch(function (e) {
        if (msg) msg.textContent = String(e.code || '').indexOf('not_allowed') >= 0 ? 'الحساب ده مش مسموح له يكتب حضور' : 'مش قادر أحفظ — جرب تاني';
      });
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
        state.role = res.role || 'viewer';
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
