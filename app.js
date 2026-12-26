(function () {
  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.token';
  var state = { token: null, data: null, revision: null, activeReport: null, timer: null, role: null, att: {}, admin: null };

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

    if (!reports.length && state.role !== 'owner') {
      $('empty').hidden = false;
      return;
    }
    if (!reports.length) $('empty').hidden = true;
    $('empty').hidden = true;

    if (state.activeReport !== '__admin' && (!state.activeReport || !reports.some(function (r) { return r.key === state.activeReport; }))) {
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

    if (state.role === 'owner') {
      var ab = document.createElement('button');
      ab.className = 'tab';
      ab.textContent = 'الإدارة';
      ab.setAttribute('aria-selected', String(state.activeReport === '__admin'));
      ab.addEventListener('click', function () {
        window.location.href = 'owner.html';
      });
      tabs.appendChild(ab);
    }

    if (state.activeReport === '__admin' && state.role === 'owner') {
      $('report').innerHTML = '';
      renderAdmin(payload);
      return;
    }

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


  var ROLE_AR = { owner: 'مالك', viewer: 'مدير — عرض', entry: 'مدخل حضور' };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function adminMsg(t, bad) {
    var el = $('admMsg');
    if (!el) return;
    el.textContent = t || '';
    el.className = bad ? 'err' : 'ok';
  }

  function renderAdmin(payload) {
    var allBranches = (payload && payload.branches) || [];
    var allReports = ((payload && payload.reports) || []).map(function (r) { return { key: r.key, title: r.title || r.key }; });
    state.admin = state.admin || { rows: null, form: null, err: '' };
    var A = state.admin;

    if (!A.rows) {
      $('report').innerHTML = '<div class="block"><p class="muted">بيحمّل…</p></div>';
      rpc('owner_managers', { p_session: state.token })
        .then(function (rows) { A.rows = rows || []; render(state.data); })
        .catch(function (e) {
          $('report').innerHTML = '<div class="block"><p class="err">' +
            (String(e.code || '').indexOf('not_owner') >= 0 ? 'الحساب ده مش مالك.' : 'مش قادر أجيب اليوزرات.') + '</p></div>';
        });
      return;
    }

    var f = A.form;
    var h = '<div class="block"><h3>اليوزرات (' + A.rows.length + ')</h3><div class="tablewrap"><table><thead><tr>' +
      '<th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الفروع</th><th>التقارير</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>' +
      A.rows.map(function (r) {
        var nb = (r.branches || []).length ? r.branches.join('، ') : 'كل الفروع';
        var nr = (r.reports || []).length ? r.reports.length + ' تقرير' : 'كل التقارير';
        return '<tr><td><b>' + esc(r.username) + '</b>' + (r.has_mcp ? ' <span class="tiny muted">MCP</span>' : '') +
          (r.has_password ? '' : ' <span class="tiny err">من غير باسورد</span>') + '</td>' +
          '<td>' + esc(r.display_name || '') + '</td>' +
          '<td>' + esc(ROLE_AR[r.role] || r.role || '') + '</td>' +
          '<td class="tiny">' + esc(nb) + '</td>' +
          '<td class="tiny">' + esc(nr) + '</td>' +
          '<td class="tiny">' + (r.active ? 'مفعّل' : '<span class="err">موقوف</span>') + '</td>' +
          '<td><button class="ghost" data-adm-edit="' + esc(r.username) + '">تعديل</button></td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      '<p style="margin:12px 0 0"><button id="admNew">+ يوزر جديد</button></p></div>';

    h += '<div class="block" id="admFormBlock"' + (f ? '' : ' hidden') + '><h3>' + (f && f.username ? 'تعديل: ' + esc(f.username) : 'يوزر جديد') + '</h3>';
    if (f) {
      h += '<div class="adm-form">' +
        '<label>اسم المستخدم<input id="admU" value="' + esc(f.username || '') + '"' + (f.username ? ' disabled' : '') + ' autocapitalize="none"></label>' +
        '<label>الاسم الظاهر<input id="admD" value="' + esc(f.display_name || '') + '"></label>' +
        '<label>كلمة السر<input id="admP" type="password" autocomplete="new-password" placeholder="' + (f.username ? 'سيبه فاضي عشان تفضل زي ما هي' : 'مطلوبة ليوزر جديد') + '"></label>' +
        '<label>الدور<select id="admR">' +
          ['owner', 'viewer', 'entry'].map(function (k) {
            return '<option value="' + k + '"' + ((f.role || 'viewer') === k ? ' selected' : '') + '>' + ROLE_AR[k] + '</option>';
          }).join('') + '</select></label>' +
        '<label class="adm-check"><input type="checkbox" id="admA"' + (f.active !== false ? ' checked' : '') + '> مفعّل</label>' +
        '</div>';
      h += '<p class="tiny muted" style="margin:10px 0 4px">الفروع المسموحة (من غير اختيار = كل الفروع)</p><div class="chips">' +
        allBranches.map(function (b) {
          var on = (f.branches || []).indexOf(b) >= 0;
          return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" class="admB" value="' + esc(b) + '"' + (on ? ' checked' : '') + '> ' + esc(b) + '</label>';
        }).join('') + '</div>';
      h += '<p class="tiny muted" style="margin:10px 0 4px">التقارير المسموحة (من غير اختيار = كل التقارير)</p><div class="chips">' +
        allReports.map(function (r) {
          var on = (f.reports || []).indexOf(r.key) >= 0;
          return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" class="admRp" value="' + esc(r.key) + '"' + (on ? ' checked' : '') + '> ' + esc(r.title) + '</label>';
        }).join('') + '</div>';
      h += '<div style="display:flex;gap:10px;align-items:center;margin-top:14px;flex-wrap:wrap">' +
        '<button id="admSave">حفظ</button>' +
        '<button id="admCancel" class="ghost">إلغاء</button>' +
        (f.username ? '<button id="admDel" class="ghost danger">حذف اليوزر</button>' : '') +
        '<span id="admMsg" class="muted"></span></div>';
    }
    h += '</div>';
    $('report').innerHTML = h;

    var newBtn = $('admNew');
    if (newBtn) newBtn.addEventListener('click', function () {
      state.admin.form = { username: '', display_name: '', role: 'viewer', branches: [], reports: [], active: true };
      render(state.data);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-adm-edit]'), function (b) {
      b.addEventListener('click', function () {
        var u = b.getAttribute('data-adm-edit');
        var row = state.admin.rows.filter(function (r) { return r.username === u; })[0] || {};
        state.admin.form = {
          username: row.username, display_name: row.display_name || '', role: row.role || 'viewer',
          branches: row.branches || [], reports: row.reports || [], active: row.active !== false
        };
        render(state.data);
      });
    });
    var cancel = $('admCancel');
    if (cancel) cancel.addEventListener('click', function () { state.admin.form = null; render(state.data); });
    var save = $('admSave');
    if (save) save.addEventListener('click', saveManager);
    var del = $('admDel');
    if (del) del.addEventListener('click', deleteManager);
  }

  function pick(sel) {
    return Array.prototype.map.call(document.querySelectorAll(sel + ':checked'), function (i) { return i.value; });
  }

  function saveManager() {
    var f = state.admin.form;
    if (!f) return;
    var u = f.username || $('admU').value.trim().toLowerCase();
    var body = {
      p_session: state.token,
      p_username: u,
      p_password: $('admP').value || null,
      p_display_name: $('admD').value.trim(),
      p_branches: pick('.admB'),
      p_reports: pick('.admRp'),
      p_active: $('admA').checked,
      p_role: $('admR').value
    };
    var btn = $('admSave');
    btn.disabled = true;
    adminMsg('بيحفظ…');
    rpc('owner_manager_upsert', body)
      .then(function () {
        state.admin.form = null;
        state.admin.rows = null;
        render(state.data);
      })
      .catch(function (e) {
        btn.disabled = false;
        var c = String(e.code || '');
        if (c.indexOf('password_required') >= 0) adminMsg('لازم تحط كلمة سر لليوزر الجديد', true);
        else if (c.indexOf('bad_username') >= 0) adminMsg('اسم المستخدم لازم 3 حروف على الأقل، حروف إنجليزي صغيرة وأرقام و . _ -', true);
        else if (c.indexOf('not_owner') >= 0) adminMsg('الحساب ده مش مالك.', true);
        else adminMsg('مش قادر أحفظ — جرب تاني', true);
      });
  }

  function deleteManager() {
    var f = state.admin.form;
    if (!f || !f.username) return;
    if (!window.confirm('تحذف اليوزر "' + f.username + '"؟ مش هيقدر يدخل تاني.')) return;
    adminMsg('بيحذف…');
    rpc('owner_manager_delete', { p_session: state.token, p_username: f.username })
      .then(function () { state.admin.form = null; state.admin.rows = null; render(state.data); })
      .catch(function (e) {
        var c = String(e.code || '');
        adminMsg(c.indexOf('cannot_delete_self') >= 0 ? 'مش تقدر تحذف حسابك أنت' : 'مش قادر أحذف — جرب تاني', true);
      });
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

  function hasEditPerms() {
    return rpc('my_perms', { p_token: state.token }).then(function (me) {
      if (!me) return false;
      if (me.role === 'owner') return true;
      var perms = me.perms || {};
      var lvl = { none: 0, view: 1, edit: 2, delete: 3 };
      return Object.keys(perms).some(function (k) { return (lvl[perms[k]] || 0) >= 2; });
    }).catch(function () { return false; });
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
        return hasEditPerms().then(function (canEdit) {
          if (canEdit) { location.replace('owner.html'); return; }
          return pull();
        });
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
        if ((res.role || 'viewer') === 'owner') sessionStorage.setItem('maratbaty.owner.token', res.token);
        showMain();
        return hasEditPerms().then(function (canEdit) {
          if (canEdit) { location.replace('owner.html'); return; }
          return pull().then(function () { startTimer(); });
        });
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
    hasEditPerms().then(function (canEdit) {
      if (canEdit) { location.replace('owner.html'); return; }
      return pull().then(function () { startTimer(); });
    }).catch(function (e) {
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
