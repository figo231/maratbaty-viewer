(function () {
  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.owner.token';
  var state = { token: null, rows: null, form: null, branches: [], reportKeys: [], backups: null };
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var ROLE_AR = { owner: 'مالك', viewer: 'مدير — عرض', entry: 'مدخل حضور' };
  var REPORTS = [
    ['payroll', 'كشف المرتبات'], ['summary', 'ملخص الفروع'], ['employees', 'تفاصيل الموظفين'],
    ['attendance', 'الحضور اليومي'], ['receipts', 'كشف الاستلام'], ['batches', 'الدفعات والمتبقي'],
    ['compare', 'مقارنة بالشهر اللي فات']
  ];

  function rpc(name, body) {
    return fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': cfg.ANON_KEY, 'Authorization': 'Bearer ' + cfg.ANON_KEY },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) {
          var msg = (data && (data.message || data.hint)) || ('http_' + res.status);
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

  function msg(t, bad) {
    var el = $('oMsg');
    if (!el) return;
    el.textContent = t || '';
    el.className = bad ? 'err' : 'ok';
  }

  function loadBranches() {
    return rpc('manager_pull', { p_token: state.token }).then(function (d) {
      var p = (d && d.payload) || {};
      state.branches = (p.branches || []).slice();
    }).catch(function () {});
  }

  function load() {
    $('screen').innerHTML = '<div class="block"><p class="muted" style="padding:12px 16px">بيحمّل…</p></div>';
    var jobs = [rpc('owner_managers', { p_session: state.token }), rpc('owner_backups', { p_session: state.token })];
    if (!state.branches.length) jobs.push(loadBranches());
    return Promise.all(jobs).then(function (r) {
      state.rows = r[0] || [];
      state.backups = r[1] || [];
      render();
    }).catch(function (e) {
      var c = String(e.code || '');
      if (c.indexOf('bad_session') >= 0) {
        sessionStorage.removeItem(TOKEN_KEY); state.token = null; showLogin('الجلسة انتهت، ادخل تاني.');
      } else if (c.indexOf('not_owner') >= 0) {
        $('screen').innerHTML = '<div class="block"><p class="err" style="padding:12px 16px">الحساب ده مش مالك — شاشة الإدارة للمالك بس.</p></div>';
      } else {
        $('screen').innerHTML = '<div class="block"><p class="err" style="padding:12px 16px">مش قادر أجيب اليوزرات — جرب تحديث.</p></div>';
      }
    });
  }

  function branchesFor(rows) {
    var seen = {};
    (state.branches || []).forEach(function (b) { seen[b] = 1; });
    (rows || []).forEach(function (r) { (r.branches || []).forEach(function (b) { seen[b] = 1; }); });
    return Object.keys(seen);
  }

  function render() {
    var rows = state.rows || [];
    var branchList = branchesFor(rows);
    var h = '<div class="block"><h3>اليوزرات (' + rows.length + ')</h3><div class="tablewrap"><table><thead><tr>' +
      '<th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الفروع</th><th>التقارير</th><th>الحالة</th><th>آخر دخول</th><th></th>' +
      '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        var nb = (r.branches || []).length ? r.branches.join('، ') : 'كل الفروع';
        var nr = (r.reports || []).length ? (r.reports || []).length + ' تقرير' : 'كل التقارير';
        return '<tr><td><b>' + esc(r.username) + '</b>' + (r.has_mcp ? ' <span class="tiny muted">Claude</span>' : '') +
          (r.has_password ? '' : ' <span class="tiny err">من غير باسورد</span>') + '</td>' +
          '<td>' + esc(r.display_name || '') + '</td>' +
          '<td>' + esc(ROLE_AR[r.role] || r.role || '') + '</td>' +
          '<td class="tiny">' + esc(nb) + '</td>' +
          '<td class="tiny">' + esc(nr) + '</td>' +
          '<td class="tiny">' + (r.active
            ? '<span style="display:inline-block;background:#e8f2ed;color:#0b563f;border-radius:999px;padding:2px 10px;font-weight:700">يدخل عادي</span>'
            : '<span style="display:inline-block;background:#fdeceb;color:#b3261e;border-radius:999px;padding:2px 10px;font-weight:700">موقوف — مش بيدخل</span>') + '</td>' +
          '<td class="tiny">' + (r.last_login_at ? new Date(r.last_login_at).toLocaleDateString('ar-EG') : '—') + '</td>' +
          '<td><button class="ghost" data-edit="' + esc(r.username) + '">تعديل</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="muted">مفيش يوزرات</td></tr>') +
      '</tbody></table></div>' +
      '<p style="margin:12px 16px"><button id="oNew">+ يوزر جديد</button></p></div>';

    var f = state.form;
    h += '<div class="block" id="oFormBlock"' + (f ? '' : ' hidden') + '><h3>' + (f && f.username ? 'تعديل: ' + esc(f.username) : 'يوزر جديد') + '</h3>';
    if (f) {
      h += '<div class="adm-form">' +
        '<label>اسم المستخدم<input id="oU" value="' + esc(f.username || '') + '"' + (f.username ? ' disabled' : '') + ' autocapitalize="none" placeholder="حروف إنجليزي صغيرة وأرقام"></label>' +
        '<label>الاسم الظاهر<input id="oD" value="' + esc(f.display_name || '') + '"></label>' +
        '<label>كلمة السر<input id="oP" type="password" autocomplete="new-password" placeholder="' + (f.username ? 'سيبه فاضي = تفضل زي ما هي' : 'مطلوبة لليوزر الجديد') + '"></label>' +
        '<label>الدور<select id="oR">' +
          ['viewer', 'entry', 'owner'].map(function (k) {
            return '<option value="' + k + '"' + ((f.role || 'viewer') === k ? ' selected' : '') + '>' + ROLE_AR[k] + '</option>';
          }).join('') + '</select></label>' +
        '<label class="adm-check"><input type="checkbox" id="oA"' + (f.active !== false ? ' checked' : '') + '> مفعّل</label>' +
        '</div>';
      h += '<p class="tiny muted" style="margin:12px 16px 4px">الفروع المسموحة — من غير اختيار = كل الفروع</p><div class="chips">' +
        branchList.map(function (b) {
          var on = (f.branches || []).indexOf(b) >= 0;
          return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" class="oB" value="' + esc(b) + '"' + (on ? ' checked' : '') + '> ' + esc(b) + '</label>';
        }).join('') + '</div>';
      h += '<p class="tiny muted" style="margin:12px 16px 4px">التقارير المسموحة — من غير اختيار = كل التقارير</p><div class="chips">' +
        REPORTS.map(function (r) {
          var on = (f.reports || []).indexOf(r[0]) >= 0;
          return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" class="oRp" value="' + r[0] + '"' + (on ? ' checked' : '') + '> ' + esc(r[1]) + '</label>';
        }).join('') + '</div>';
      h += '<div style="display:flex;gap:10px;align-items:center;margin:14px 16px 16px;flex-wrap:wrap">' +
        '<button id="oSave">حفظ</button>' +
        '<button id="oCancel" class="ghost">إلغاء</button>' +
        (f.username ? '<button id="oDel" class="ghost danger">حذف اليوزر</button>' : '') +
        '<span id="oMsg" class="muted"></span></div>';
    }
    h += '</div>';

    var bk = state.backups;
    h += '<div class="block"><h3>النسخ الاحتياطية</h3>' +
      '<div class="tablewrap"><table><thead><tr><th>التاريخ</th><th>الوصف</th><th>الموظفين</th><th>الإصدار</th><th></th></tr></thead><tbody>' +
      (bk === null ? '<tr><td colspan="5" class="muted">بيحمّل…</td></tr>' :
        (bk.length ? bk.map(function (b) {
          var d = new Date(b.created_at);
          var ds = d.toLocaleDateString('ar-EG') + ' ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
          return '<tr><td class="tiny">' + esc(ds) + '</td><td class="tiny">' + esc(b.label || '') + '</td>' +
            '<td class="tiny">' + (b.employees == null ? '—' : b.employees) + '</td>' +
            '<td class="tiny">' + (b.revision == null ? '—' : b.revision) + '</td>' +
            '<td><button class="ghost" data-restore="' + b.id + '">رجّع النسخة دي</button></td></tr>';
        }).join('') : '<tr><td colspan="5" class="muted">مفيش نسخ لسه</td></tr>')) +
      '</tbody></table></div>' +
      '<p style="margin:12px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
      '<button id="oBackup">+ نسخة دلوقتي</button><span id="oBMsg" class="muted"></span></p></div>';

    $('screen').innerHTML = h;

    $('who').textContent = '';
    var nb = $('oNew');
    if (nb) nb.addEventListener('click', function () {
      state.form = { username: '', display_name: '', role: 'viewer', branches: [], reports: [], active: true };
      render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function (b) {
      b.addEventListener('click', function () {
        var u = b.getAttribute('data-edit');
        var row = (state.rows || []).filter(function (r) { return r.username === u; })[0] || {};
        state.form = {
          username: row.username, display_name: row.display_name || '', role: row.role || 'viewer',
          branches: row.branches || [], reports: row.reports || [], active: row.active !== false
        };
        render();
      });
    });
    if ($('oCancel')) $('oCancel').addEventListener('click', function () { state.form = null; render(); });
    if ($('oSave')) $('oSave').addEventListener('click', save);
    if ($('oDel')) $('oDel').addEventListener('click', del);
    if ($('oBackup')) $('oBackup').addEventListener('click', doBackup);
    Array.prototype.forEach.call(document.querySelectorAll('[data-restore]'), function (b) {
      b.addEventListener('click', function () { doRestore(b.getAttribute('data-restore')); });
    });
  }

  function pick(sel) {
    return Array.prototype.map.call(document.querySelectorAll(sel + ':checked'), function (i) { return i.value; });
  }

  function save() {
    var f = state.form;
    if (!f) return;
    var u = f.username || ($('oU').value || '').trim().toLowerCase();
    if (!u) { msg('اكتب اسم المستخدم', true); return; }
    $('oSave').disabled = true;
    msg('بيحفظ…');
    rpc('owner_manager_upsert', {
      p_session: state.token, p_username: u,
      p_password: $('oP').value || null,
      p_display_name: $('oD').value.trim(),
      p_branches: pick('.oB'), p_reports: pick('.oRp'),
      p_active: $('oA').checked, p_role: $('oR').value
    }).then(function () {
      state.form = null;
      return load();
    }).catch(function (e) {
      $('oSave').disabled = false;
      var c = String(e.code || '');
      if (c.indexOf('password_required') >= 0) msg('لازم تحط كلمة سر لليوزر الجديد', true);
      else if (c.indexOf('bad_username') >= 0) msg('اسم المستخدم: 3 حروف على الأقل، حروف إنجليزي صغيرة وأرقام و . _ -', true);
      else if (c.indexOf('not_owner') >= 0) msg('الحساب ده مش مالك.', true);
      else msg('مش قادر أحفظ — جرب تاني', true);
    });
  }

  function doBackup() {
    var el = $('oBMsg');
    if (el) el.textContent = 'بيعمل نسخة…';
    rpc('owner_backup', { p_session: state.token, p_note: 'نسخة من شاشة الإدارة' })
      .then(function () { return load(); })
      .then(function () { var e2 = $('oBMsg'); if (e2) e2.textContent = 'اتعملت نسخة'; })
      .catch(function () { var e3 = $('oBMsg'); if (e3) e3.textContent = 'مش قادر أعمل نسخة — جرب تاني'; });
  }

  function doRestore(id) {
    if (!window.confirm('ترجّع البيانات لنسخة #' + id + '؟ اللي موجود دلوقتي بيتحفظ كنسخة قبله.')) return;
    var el = $('oBMsg');
    if (el) el.textContent = 'بيرجّع…';
    rpc('owner_restore', { p_session: state.token, p_backup_id: Number(id) })
      .then(function () { return load(); })
      .then(function () { var e2 = $('oBMsg'); if (e2) e2.textContent = 'رجعت النسخة'; })
      .catch(function () { var e3 = $('oBMsg'); if (e3) e3.textContent = 'مش قادر أرجّع — جرب تاني'; });
  }

  function del() {
    var f = state.form;
    if (!f || !f.username) return;
    if (!window.confirm('تحذف اليوزر "' + f.username + '"؟ مش هيقدر يدخل تاني.')) return;
    msg('بيحذف…');
    rpc('owner_manager_delete', { p_session: state.token, p_username: f.username })
      .then(function () { state.form = null; return load(); })
      .catch(function (e) {
        var c = String(e.code || '');
        msg(c.indexOf('cannot_delete_self') >= 0 ? 'مش تقدر تحذف حسابك أنت' : 'مش قادر أحذف — جرب تاني', true);
      });
  }

  $('login-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var btn = $('login-btn');
    btn.disabled = true;
    $('login-msg').textContent = '';
    rpc('manager_login', { p_username: $('username').value.trim(), p_password: $('password').value })
      .then(function (res) {
        if ((res.role || 'viewer') !== 'owner') {
          $('login-msg').textContent = 'الحساب ده مش مالك — شاشة الإدارة للمالك بس.';
          return;
        }
        state.token = res.token;
        sessionStorage.setItem(TOKEN_KEY, res.token);
        showMain();
        return load();
      })
      .catch(function (e) {
        var c = String(e && e.code || '');
        if (c.indexOf('bad_login') >= 0) $('login-msg').textContent = 'اسم المستخدم أو كلمة السر غلط.';
        else if (c.indexOf('too_many_attempts') >= 0) $('login-msg').textContent = 'محاولات كتير — جرب بعد ربع ساعة.';
        else $('login-msg').textContent = 'مش قادر أدخل دلوقتي. جرب تاني.';
      })
      .then(function () { btn.disabled = false; });
  });

  $('refresh').addEventListener('click', function () { load(); });
  $('logout').addEventListener('click', function () {
    sessionStorage.removeItem(TOKEN_KEY);
    state.token = null; state.rows = null; state.form = null;
    showLogin('');
  });

  var saved = sessionStorage.getItem(TOKEN_KEY);
  if (saved) {
    state.token = saved;
    showMain();
    load();
  } else {
    showLogin('');
  }
})();
