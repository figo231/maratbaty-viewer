/* مرتباتي — شاشة المديرين (عرض فقط) + إدخال حضور لحساب «مدخل حضور».
   نفس منطق النسخة القديمة بالحرف (نفس النداءات والسيرفر)، بس بشكل جديد زي شاشة الإدارة. */
(function () {
  'use strict';

  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.token';
  var state = {
    token: null, data: null, revision: null, activeReport: null, timer: null,
    role: null, att: { date: null, branch: '', marks: {}, arrival: {} }, user: ''
  };

  var ROLE_AR = { owner: 'مالك', viewer: 'مدير — عرض', entry: 'مدخل حضور' };
  var ATT_KEYS = ['present', 'leave', 'absent', 'exempt'];
  var ATT_AR = { present: 'حاضر', leave: 'إجازة', absent: 'غياب', exempt: 'معفى' };
  var ATT_CLS = { present: 'p', leave: 'l', absent: 'a', exempt: 'e' };

  /* ---------------- أدوات ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtStamp(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return 'آخر تحديث: ' + d.toLocaleDateString('ar-EG') + ' · ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }
  function toast(t) {
    var el = $('toast'); if (!el) return;
    el.textContent = t; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('on'); }, 2400);
  }

  /* ---------------- السيرفر ---------------- */
  function rpc(name, body) {
    if (!cfg.SUPABASE_URL || !cfg.ANON_KEY) return Promise.reject(new Error('no_config'));
    return fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': cfg.ANON_KEY, 'Authorization': 'Bearer ' + cfg.ANON_KEY },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) {
          var msg = (data && (data.message || data.error_description || data.hint)) || ('http_' + res.status);
          var err = new Error(msg); err.code = msg; throw err;
        }
        return data;
      });
    });
  }

  function showLogin(msg) {
    $('main').hidden = true; $('login').hidden = false;
    $('login-msg').textContent = msg || ''; $('password').value = '';
  }
  function showMain() { $('login').hidden = true; $('main').hidden = false; }

  /* ---------------- الرسم ---------------- */
  function render(data) {
    var payload = (data && data.payload) || {};
    var role = (data && data.role) || state.role || 'viewer';
    state.role = role;
    $('company').textContent = payload.company || 'مرتباتي';
    $('who').textContent = (data && data.display_name) ? (data.display_name + ' · ' + (ROLE_AR[role] || '')) : '';
    $('stamp').textContent = fmtStamp(data && data.pushed_at);
    if (role === 'entry') { renderEntry(data); return; }
    renderReports(data, payload, role);
  }

  function renderReports(data, payload, role) {
    var reports = payload.reports || [];
    $('tabs').innerHTML = '';
    $('report').innerHTML = '';
    $('repTitle').textContent = 'التقارير';

    if (!reports.length && role !== 'owner') {
      $('empty').hidden = false;
      return;
    }
    $('empty').hidden = true;

    if (!state.activeReport || !reports.some(function (r) { return r.key === state.activeReport; })) {
      state.activeReport = reports.length ? reports[0].key : null;
    }

    $('tabs').innerHTML = reports.map(function (r) {
      var on = r.key === state.activeReport;
      return '<button data-rep="' + esc(r.key) + '"' + (on ? ' class="on" aria-current="page"' : '') + '>' + esc(r.title || r.key) + '</button>';
    }).join('') + (role === 'owner'
      ? '<button data-goto-owner="1" title="شاشة الإدارة">الإدارة ↗</button>'
      : '');

    var active = reports.filter(function (r) { return r.key === state.activeReport; })[0];
    if (!active) return;
    $('repTitle').textContent = active.title || active.key;

    var blocks = (active.branches || []).map(function (blk) {
      var cols = blk.columns || [];
      var head = '<tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>';
      var body = (blk.rows || []).map(function (row) {
        return '<tr>' + row.map(function (cell, i) {
          var s = cell == null ? '' : String(cell);
          var isNum = /^-?[\d][\d,\.\s%]*$/.test(s);
          return '<td data-label="' + esc(cols[i] || '') + '"' + (isNum ? ' class="num"' : (i === 0 ? ' class="name"' : '')) + '>' + esc(s) + '</td>';
        }).join('') + '</tr>';
      }).join('');
      var totals = (blk.totals && blk.totals.length)
        ? '<tr class="total">' + blk.totals.map(function (cell, i) {
            return '<td data-label="' + esc(cols[i] || '') + '">' + esc(cell == null ? '' : cell) + '</td>';
          }).join('') + '</tr>'
        : '';
      return '<div class="card mt">' +
        '<div class="card-head"><h2>' + esc(blk.branch || '') + '</h2><span class="count">' + (blk.rows || []).length + ' سطر</span></div>' +
        ((blk.rows || []).length
          ? '<div class="table-wrap cards"><table><thead>' + head + '</thead><tbody>' + body + totals + '</tbody></table></div>'
          : '<div class="empty">مفيش سطور في الفرع ده</div>') +
        '</div>';
    }).join('');

    $('report').innerHTML = blocks || '<div class="card empty"><b>مفيش بيانات في التقرير ده</b>لسه مفيش حاجة مرفوعة من البرنامج.</div>';
  }

  /* ---------------- إدخال الحضور (حساب مدخل) ---------------- */
  function renderEntry(data) {
    var payload = (data && data.payload) || {};
    var branches = payload.branches || [];
    var emps = payload.employees_lite || [];
    state.att.date = state.att.date || todayISO();
    if (!state.att.branch) state.att.branch = branches[0] || '';
    $('tabs').innerHTML = '';
    $('empty').hidden = true;
    $('repTitle').textContent = 'تسجيل الحضور';

    var list = emps.filter(function (e) { return !state.att.branch || e.branch === state.att.branch; });
    var marked = list.filter(function (e) { return state.att.marks[e.id]; }).length;

    var branchChips = branches.length > 1
      ? '<div class="filters" style="padding-top:0"><div class="chips">' +
          branches.map(function (b) {
            return '<button class="chip' + (state.att.branch === b ? ' on' : '') + '" data-att-branch="' + esc(b) + '">' + esc(b) + '</button>';
          }).join('') +
        '</div></div>'
      : '';

    var cards = list.map(function (e) {
      var st = state.att.marks[e.id] || '';
      var btns = ATT_KEYS.map(function (k) {
        return '<button class="stbtn ' + ATT_CLS[k] + '" data-att-status="' + k + '" data-emp="' + esc(e.id) + '"' +
          ' aria-pressed="' + (st === k ? 'true' : 'false') + '">' + ATT_AR[k] + '</button>';
      }).join('');
      return '<div class="att-card">' +
        '<div class="att-head"><div><div class="att-name">' + esc(e.name) + '</div>' +
          '<div class="att-meta">' + [e.job, e.branch].filter(Boolean).map(esc).join(' · ') + '</div></div></div>' +
        '<div class="stbtns">' + btns + '</div>' +
        (st === 'present'
          ? '<div class="att-row"><label class="tiny muted">وقت الحضور</label>' +
            '<input type="time" data-att-time="' + esc(e.id) + '" value="' + esc(state.att.arrival[e.id] || '') + '"></div>'
          : '') +
        '</div>';
    }).join('');

    $('report').innerHTML =
      '<div class="card"><div class="filters">' +
        '<input type="date" data-att-date value="' + esc(state.att.date) + '" aria-label="التاريخ">' +
        '<span class="tiny muted">' + marked + ' من ' + list.length + ' اتسجلوا</span>' +
        '<button class="btn primary" data-att-save style="margin-inline-start:auto">حفظ الحضور</button>' +
      '</div>' + branchChips + '</div>' +
      (list.length
        ? '<div class="att-list">' + cards + '</div>'
        : '<div class="card empty mt"><b>مفيش موظفين في الفرع ده</b>غيّر الفرع من فوق</div>');

    var sum = document.querySelector('[data-att-save]');
    if (sum) sum.disabled = !marked;
  }

  function saveAttendance() {
    var emps = ((state.data && state.data.payload && state.data.payload.employees_lite) || []);
    var rows = [];
    emps.forEach(function (e) {
      if (state.att.branch && e.branch !== state.att.branch) return;
      var st = state.att.marks[e.id];
      if (!st) return;
      rows.push({
        id: 'web-' + e.id + '-' + state.att.date,
        date: state.att.date, employeeId: e.id, status: st,
        arrival: state.att.arrival[e.id] || '', branch: e.branch || state.att.branch,
        share: 100, shift: '', customStart: '', note: ''
      });
    });
    if (!rows.length) { toast('علّم حالة موظف واحد على الأقل'); return; }
    var btn = document.querySelector('[data-att-save]');
    if (btn) { btn.disabled = true; btn.textContent = 'بيحفظ…'; }
    rpc('web_attendance_upsert', { p_session: state.token, p_rows: rows })
      .then(function (r) {
        toast('اتحفظ ' + ((r && r.saved) || rows.length) + ' سطر — هيظهر في البرنامج في ثواني');
        state.att.marks = {}; state.att.arrival = {};
        render(state.data);
      })
      .catch(function (e) {
        if (btn) { btn.disabled = false; btn.textContent = 'حفظ الحضور'; }
        toast(String(e.code || '').indexOf('not_allowed') >= 0 ? 'الحساب ده مش مسموح له يكتب حضور' : 'مش قادر أحفظ — جرب تاني');
      });
  }

  /* ---------------- الأحداث ---------------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var rep = t.closest('[data-rep]');
    if (rep) { state.activeReport = rep.getAttribute('data-rep'); render(state.data); return; }
    if (t.closest('[data-goto-owner]')) { location.href = 'owner.html'; return; }
    var br = t.closest('[data-att-branch]');
    if (br) { state.att.branch = br.getAttribute('data-att-branch'); render(state.data); return; }
    var st = t.closest('[data-att-status]');
    if (st) {
      var id = st.getAttribute('data-emp');
      var k = st.getAttribute('data-att-status');
      state.att.marks[id] = (state.att.marks[id] === k) ? '' : k;
      if (!state.att.marks[id]) delete state.att.marks[id];
      render(state.data);
      return;
    }
    if (t.closest('[data-att-save]')) { saveAttendance(); return; }
  });

  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    if (t.hasAttribute('data-att-date')) { state.att.date = t.value || todayISO(); render(state.data); return; }
    if (t.hasAttribute('data-att-time')) { state.att.arrival[t.getAttribute('data-att-time')] = t.value; return; }
  });

  /* ---------------- الدورة ---------------- */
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
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

  function loginError(e) {
    var c = String(e && e.code || '');
    if (c.indexOf('bad_login') >= 0) return 'اسم المستخدم أو كلمة السر غلط.';
    if (c.indexOf('too_many_attempts') >= 0) return 'محاولات دخول كتير. جرب تاني بعد ربع ساعة.';
    if (c.indexOf('bad_token') >= 0) return 'حصلت مشكلة في الإعداد.';
    if (c === 'no_config') return 'ملف الإعدادات مش محمّل — اتأكد إن config.js موجود جنب index.html.';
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
        state.user = $('username').value.trim();
        state.revision = null;
        sessionStorage.setItem(TOKEN_KEY, res.token);
        sessionStorage.setItem('maratbaty.owner.token', res.token);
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
    var b = $('refresh');
    b.disabled = true;
    pull().catch(function () {}).then(function () { b.disabled = false; });
  });

  $('logout').addEventListener('click', function () {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem('maratbaty.owner.token');
    state.token = null; state.data = null;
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
