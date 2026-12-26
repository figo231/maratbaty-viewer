(function () {
  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.owner.token';
  var state = {
    token: null, tab: 'users', rows: null, form: null, branches: [],
    backups: null, employees: null, empForm: null, empQuery: '', msg: '',
    tx: null, txForm: null, txF: null, att: null, attForm: null, attF: null, perms: {}, me: null
  };
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var ROLE_AR = { owner: 'مالك', viewer: 'مدير — عرض', entry: 'مدخل حضور' };
  var TABS = [
    ['employees', 'الموظفين'], ['attendance', 'الحضور'], ['transactions', 'الحركات'],
    ['payroll', 'كشف المرتبات'], ['receipts', 'كشف الاستلام'], ['batches', 'الدفعات'],
    ['settings', 'الإعدادات'], ['managers', 'اليوزرات']
  ];
  var LVL = { none: 0, view: 1, edit: 2, delete: 3 };
  var TAB_PERM = { payroll: 'payroll', receipts: 'receipts', batches: 'batches', backups: 'settings' };
  var LVL_AR = { none: 'ممنوع', view: 'عرض بس', edit: 'إضافة وتعديل', delete: 'حذف كمان' };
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

  function setMsg(t, bad) {
    state.msg = t || '';
    var el = $('oMsg');
    if (!el) return;
    el.textContent = state.msg;
    el.className = bad ? 'err' : 'ok';
  }

  function lvl(tab) {
    if (state.me && state.me.role === 'owner') return 3;
    var key = TAB_PERM[tab] || tab;
    var p = (state.perms || {})[key];
    return LVL[p] || 0;
  }
  function can(tab, need) { return lvl(tab) >= (LVL[need] || 0); }

  function handleErr(e, fallback) {
    var c = String(e && e.code || '');
    if (c.indexOf('bad_session') >= 0) {
      sessionStorage.removeItem(TOKEN_KEY);
      state.token = null;
      showLogin('الجلسة انتهت (يمكن دخلت من جهاز تاني)، ادخل تاني.');
      return true;
    }
    if (c.indexOf('not_owner') >= 0) { setMsg('الحساب ده مش مالك.', true); return true; }
    setMsg(fallback || 'مش قادر أحفظ — جرب تاني', true);
    return false;
  }

  function load() {
    return rpc('my_perms', { p_token: state.token }).then(function (me) {
      state.me = me || {};
      state.perms = (me && me.perms) || {};
      if (!state.branches.length) state.branches = (me && me.branches) || [];
      var jobs = [
        can('managers', 'view') ? rpc('owner_managers', { p_session: state.token }).catch(function () { return []; }) : Promise.resolve(null),
        can('backups', 'view') ? rpc('owner_backups', { p_session: state.token }).catch(function () { return []; }) : Promise.resolve(null),
        can('employees', 'view') ? rpc('owner_employees', { p_session: state.token }).catch(function () { return []; }) : Promise.resolve(null)
      ];
      if (!state.branches.length) jobs.push(loadBranches());
      return Promise.all(jobs).then(function (r) {
        state.rows = r[0];
        state.backups = r[1];
        state.employees = r[2];
        render();
      });
    }).catch(function (e) {
      var c = String(e.code || '');
      if (c.indexOf('bad_session') >= 0) {
        sessionStorage.removeItem(TOKEN_KEY); state.token = null; showLogin('الجلسة انتهت، ادخل تاني.');
      } else if (c.indexOf('not_owner') >= 0) {
        $('screen').innerHTML = '<div class="block"><p class="err" style="padding:12px 16px">الحساب ده مش مالك — الشاشة دي للمالك بس.</p></div>';
      } else {
        var detail = String((e && (e.code || e.message)) || e || '');
        $('screen').innerHTML = '<div class="block"><p class="err" style="padding:12px 16px">مش قادر أجيب البيانات — جرب تحديث.' +
          (detail ? '<br><span class="tiny muted">تفصيل: ' + esc(detail.slice(0, 200)) + '</span>' : '') + '</p></div>';
        console.error('load failed', e);
      }
    });
  }

  function loadBranches() {
    return rpc('manager_pull', { p_token: state.token }).then(function (d) {
      var p = (d && d.payload) || {};
      state.branches = (p.branches || []).slice();
      state.payload = p;
    }).catch(function () {});
  }

  function tabBtn(key, label) {
    return '<button class="tab" data-tab="' + key + '" aria-selected="' + (state.tab === key) + '">' + label + '</button>';
  }

  function render() {
    if (!state.attF) {
      var d0 = new Date();
      var pz = function (n) { return String(n).padStart(2, '0'); };
      state.attF = { from: d0.getFullYear() + '-' + pz(d0.getMonth() + 1) + '-01',
                     to: d0.getFullYear() + '-' + pz(d0.getMonth() + 1) + '-' + pz(d0.getDate()), branch: '' };
    }
    if (!state.txF) state.txF = { month: thisMonth(), type: '' };

    var defs = [['users', 'اليوزرات', 'managers'], ['employees', 'الموظفين', 'employees'], ['attendance', 'الحضور', 'attendance'], ['transactions', 'الحركات', 'transactions'], ['payroll', 'المرتبات', 'payroll'], ['receipts', 'الاستلام', 'receipts'], ['batches', 'الدفعات', 'batches'], ['backups', 'النسخ الاحتياطية', 'backups']];
    var vis = defs.filter(function (d) { return can(d[2], 'view'); });
    if (!vis.length) {
      $('screen').innerHTML = '<div class="block"><h3>مفيش صلاحيات</h3><p class="muted" style="padding:12px 16px">الحساب ده مش مسموح له بأي تاب. كلم المالك يحدد صلاحياتك.</p></div>';
      return;
    }
    if (!vis.some(function (d) { return d[0] === state.tab; })) state.tab = vis[0][0];
    var nav = '<nav class="tabs" style="margin:0 0 14px">' + vis.map(function (d) { return tabBtn(d[0], d[1]); }).join('') + '</nav>';
    var body;
    if (state.tab === 'employees') body = renderEmployees();
    else if (state.tab === 'attendance') body = renderAttendance();
    else if (state.tab === 'transactions') body = renderTx();
    else if (state.tab === 'payroll') body = renderReport('payroll');
    else if (state.tab === 'receipts') body = renderReport('receipts');
    else if (state.tab === 'batches') body = renderReport('batches');
    else if (state.tab === 'backups') body = renderBackups();
    else body = renderUsers();
    $('screen').innerHTML = nav + body;
    wire();
    labelize();
    mountSheet();
    if (state.tab === 'attendance' && state.att === null && state.attLoading !== true) {
      state.attLoading = true;
      setTimeout(function () { loadAtt().then(function () { state.attLoading = false; }); }, 400);
    }
    if (state.tab === 'transactions' && state.tx === null && state.txLoading !== true) {
      state.txLoading = true;
      setTimeout(function () { loadTx().then(function () { state.txLoading = false; }); }, 400);
    }
    if (state.msg) setMsg(state.msg);
  }

  /* ---------- users ---------- */
  function renderUsers() {
    var rows = state.rows || [];
    var h = '<div class="block"><h3>اليوزرات (' + rows.length + ')</h3><div class="tablewrap cards"><table><thead><tr>' +
      '<th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الفروع</th><th>التقارير</th><th>الحالة</th><th>آخر دخول</th><th></th>' +
      '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        var nb = (r.branches || []).length ? r.branches.join('، ') : 'كل الفروع';
        var pm = r.perms || {};
        var canEdit = TABS.filter(function (t) { return (pm[t[0]] === 'edit' || pm[t[0]] === 'delete'); }).map(function (t) { return t[1]; });
        var nr = canEdit.length ? ('يعدل: ' + canEdit.join('، ')) : 'عرض فقط';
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
        (state.branches || []).map(function (b) {
          var on = (f.branches || []).indexOf(b) >= 0;
          return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" class="oB" value="' + esc(b) + '"' + (on ? ' checked' : '') + '> ' + esc(b) + '</label>';
        }).join('') + '</div>';
      h += '<p class="tiny muted" style="margin:12px 16px 4px">صلاحيات التابات — لكل تاب اختار المستوى</p>' +
        '<div style="padding:0 16px"><div class="tablewrap"><table><thead><tr><th>التاب</th><th>المستوى</th></tr></thead><tbody>' +
        TABS.map(function (t) {
          var cur = (f.perms || {})[t[0]] || 'none';
          return '<tr><td class="tiny">' + esc(t[1]) + '</td><td>' +
            '<select class="permSel" data-tabkey="' + t[0] + '" style="padding:6px 8px;border:1px solid #e2e8ef;border-radius:8px;font:inherit">' +
            Object.keys(LVL_AR).map(function (k) {
              return '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + LVL_AR[k] + '</option>';
            }).join('') + '</select></td></tr>';
        }).join('') + '</tbody></table></div></div>';
      h += '<div style="display:flex;gap:10px;align-items:center;margin:14px 16px 16px;flex-wrap:wrap">' +
        '<button id="oSave">حفظ</button>' +
        '<button id="oCancel" class="ghost">إلغاء</button>' +
        (f.username ? '<button id="oDel" class="ghost danger">حذف اليوزر</button>' : '') +
        '<span id="oMsg" class="muted"></span></div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- employees ---------- */
  function money(v) {
    var n = Number(v) || 0;
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function renderEmployees() {
    var list = (state.employees || []).filter(function (e) {
      if (!state.empQuery) return true;
      var q = state.empQuery.trim();
      var emp = e.emp || {};
      return (emp.name || '').indexOf(q) >= 0 || (emp.job || '').indexOf(q) >= 0 || (emp.branch || '').indexOf(q) >= 0;
    });

    var h = '<div class="block"><h3>الموظفين (' + (state.employees || []).length + ')</h3>' +
      '<div style="display:flex;gap:10px;align-items:center;padding:12px 16px;flex-wrap:wrap">' +
      '<input id="empQ" placeholder="دور على اسم أو وظيفة أو فرع" value="' + esc(state.empQuery) + '" style="flex:1;min-width:200px;padding:9px 10px;border:1px solid #e2e8ef;border-radius:9px;font:inherit">' +
      '<button id="empNew">+ موظف جديد</button></div>' +
      '<div class="tablewrap cards"><table><thead><tr>' +
      '<th>الموظف</th><th>الوظيفة</th><th>الفرع</th><th>الأجر</th><th>الوردية</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        var m = e.emp || {};
        var wage = (m.wageType === 'daily') ? (money(m.dailyRate) + ' يومية') : (money(m.basic) + ' أساسي');
        return '<tr><td><b>' + esc(m.name || '') + '</b>' + (m.phone ? '<div class="tiny muted">' + esc(m.phone) + '</div>' : '') + '</td>' +
          '<td class="tiny">' + esc(m.job || '') + '</td>' +
          '<td class="tiny">' + esc(m.branch || '') + '</td>' +
          '<td class="tiny">' + esc(wage) + '</td>' +
          '<td class="tiny">' + esc(m.shift || '') + '</td>' +
          '<td class="tiny">' + (m.active === false
            ? '<span style="display:inline-block;background:#fdeceb;color:#b3261e;border-radius:999px;padding:2px 10px;font-weight:700">موقوف</span>'
            : '<span style="display:inline-block;background:#e8f2ed;color:#0b563f;border-radius:999px;padding:2px 10px;font-weight:700">شغّال</span>') + '</td>' +
          '<td><button class="ghost" data-emp="' + esc(e.id) + '">تعديل</button></td></tr>';
      }).join('') : '<tr><td colspan="7" class="muted">مفيش موظفين مطابقين</td></tr>') +
      '</tbody></table></div></div>';

    var f = state.empForm;
    h += '<div class="block" id="empFormBlock"' + (f ? '' : ' hidden') + '><h3>' + (f && f.id ? 'تعديل: ' + esc(f.name || '') : 'موظف جديد') + '</h3>';
    if (f) {
      h += '<div class="adm-form">' +
        '<label>الاسم *<input id="eName" value="' + esc(f.name || '') + '"></label>' +
        '<label>الوظيفة<input id="eJob" value="' + esc(f.job || '') + '"></label>' +
        '<label>الفرع<select id="eBranch">' +
          ['<option value="">—</option>'].concat((state.branches || []).map(function (b) {
            return '<option value="' + esc(b) + '"' + ((f.branch || '') === b ? ' selected' : '') + '>' + esc(b) + '</option>';
          })).join('') + '</select></label>' +
        '<label>نوع الأجر<select id="eWage">' +
          '<option value="monthly"' + ((f.wageType || 'monthly') !== 'daily' ? ' selected' : '') + '>شهري (أساسي)</option>' +
          '<option value="daily"' + (f.wageType === 'daily' ? ' selected' : '') + '>يومية</option></select></label>' +
        '<label>الأساسي الشهري<input id="eBasic" type="number" step="0.01" value="' + esc(f.basic || 0) + '"></label>' +
        '<label>أجر اليوم<input id="eDaily" type="number" step="0.01" value="' + esc(f.dailyRate || 0) + '"></label>' +
        '<label>الوردية<input id="eShift" value="' + esc(f.shift || '') + '"></label>' +
        '<label>التليفون<input id="ePhone" value="' + esc(f.phone || '') + '"></label>' +
        '<label>تاريخ التعيين<input id="eHire" type="date" value="' + esc(f.hireDate || '') + '"></label>' +
        '<label>آخر يوم<input id="eLast" type="date" value="' + esc(f.lastDay || '') + '"></label>' +
        '<label class="adm-check"><input type="checkbox" id="eActive"' + (f.active !== false ? ' checked' : '') + '> شغّال</label>' +
        '</div>' +
        '<label style="display:block;padding:0 16px"><span class="tiny muted">ملاحظات</span>' +
        '<input id="eNotes" value="' + esc(f.notes || '') + '" style="width:100%;margin-top:6px;padding:9px 10px;border:1px solid #e2e8ef;border-radius:9px;font:inherit"></label>' +
        '<div style="display:flex;gap:10px;align-items:center;margin:14px 16px 16px;flex-wrap:wrap">' +
        '<button id="eSave">حفظ الموظف</button>' +
        '<button id="eCancel" class="ghost">إلغاء</button>' +
        (f.id ? '<button id="eDel" class="ghost danger">حذف الموظف</button>' : '') +
        '<span id="oMsg" class="muted"></span></div>';
    }
    h += '</div>';
    return h;
  }


  /* ---------- read-only reports from payload ---------- */
  function renderReport(key) {
    var p = state.payload || {};
    var reports = p.reports || [];
    var rep = reports.filter(function (r) { return r.key === key; })[0];
    if (!rep) {
      return '<div class="block"><h3>التقرير مش متاح</h3><p class="muted" style="padding:12px 16px">مفيش بيانات للتقرير ده — يمكن البرنامج على الديسك توب لسه مرفعش، أو الحساب مش مسموح له.</p></div>';
    }
    var h = '<div class="block"><h3>' + esc(rep.title || key) + '</h3>' +
      '<p class="tiny muted" style="padding:8px 16px 0">عرض فقط — التعديل بيتعمل من تابات الموظفين/الحضور/الحركات أو من البرنامج.</p></div>';
    (rep.branches || []).forEach(function (blk) {
      var t = '<div class="block"><h3>' + esc(blk.branch || '') + '</h3><div class="tablewrap"><table><thead><tr>';
      (blk.columns || []).forEach(function (c) { t += '<th>' + esc(c) + '</th>'; });
      t += '</tr></thead><tbody>';
      (blk.rows || []).forEach(function (row) {
        t += '<tr>';
        row.forEach(function (cell) { t += '<td class="tiny">' + esc(cell == null ? '' : cell) + '</td>'; });
        t += '</tr>';
      });
      if (blk.totals && blk.totals.length) {
        t += '<tr class="total">';
        blk.totals.forEach(function (cell) { t += '<td class="tiny">' + esc(cell == null ? '' : cell) + '</td>'; });
        t += '</tr>';
      }
      t += '</tbody></table></div></div>';
      h += t;
    });
    if (!(rep.branches || []).length) h += '<div class="block"><p class="muted" style="padding:12px 16px">مفيش صفوف.</p></div>';
    return h;
  }

  /* ---------- backups ---------- */
  function renderBackups() {
    var bk = state.backups;
    return '<div class="block"><h3>النسخ الاحتياطية</h3>' +
      '<div class="tablewrap cards"><table><thead><tr><th>التاريخ</th><th>الوصف</th><th>الموظفين</th><th>الإصدار</th><th></th></tr></thead><tbody>' +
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
      '<button id="oBackup">+ نسخة دلوقتي</button><span id="oMsg" class="muted"></span></p></div>';
  }


  /* ---------- transactions (سلف/مكافآت/جزاء/إضافي/دفعات) ---------- */
  var TX_AR = { loan: 'سلفة', bonus: 'مكافأة', overtime: 'يوم إضافي', penalty: 'جزاء', payment: 'دفعة مرتب', dayDeduction: 'خصم يوم' };
  var ATT_AR = { present: 'حاضر', leave: 'إجازة', absent: 'غياب', exempt: 'معفى' };

  function thisMonth() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function empName(id) {
    var row = (state.employees || []).filter(function (e) { return e.id === id; })[0];
    return row ? (row.emp || {}).name || id : id;
  }

  function loadTx() {
    if (!state.txF) state.txF = { month: thisMonth(), type: '' };
    state.tx = null;
    render();
    return rpc('owner_transactions', { p_session: state.token, p_month: state.txF.month })
      .then(function (rows) { state.tx = rows || []; render(); })
      .catch(function (e) {
        return new Promise(function (res) { setTimeout(res, 1200); }).then(function () {
          return rpc('owner_transactions', { p_session: state.token, p_month: state.txF.month });
        }).then(function (rows) { state.tx = rows || []; render(); })
          .catch(function (e2) {
            state.tx = []; render();
            handleErr(e2, 'مش قادر أجيب الحركات (' + String((e2 && (e2.code || e2.message)) || e2).slice(0, 80) + ')');
          });
      });
  }

  function renderTx() {
    var all = state.tx || [];
    var list = all.filter(function (t) { return !state.txF.type || (t.tx || {}).type === state.txF.type; });
    var total = list.reduce(function (a, t) { return a + (Number((t.tx || {}).amount) || 0); }, 0);

    var h = '<div class="block"><h3>الحركات — ' + esc(state.txF.month) + ' (' + list.length + ')</h3>' +
      '<div style="display:flex;gap:10px;align-items:center;padding:12px 16px;flex-wrap:wrap">' +
      '<label class="tiny muted">الشهر<input id="txMonth" type="month" value="' + esc(state.txF.month) + '" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px"></label>' +
      '<label class="tiny muted">النوع<select id="txType" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px">' +
      '<option value="">الكل</option>' +
      Object.keys(TX_AR).map(function (k) {
        return '<option value="' + k + '"' + (state.txF.type === k ? ' selected' : '') + '>' + TX_AR[k] + '</option>';
      }).join('') + '</select></label>' +
      '<button id="txNew">+ حركة جديدة</button>' +
      '<span class="tiny muted">الإجمالي: ' + money(total) + '</span>' +
      '<span id="oMsg" class="muted"></span></div>' +
      '<div class="tablewrap cards"><table><thead><tr><th>التاريخ</th><th>الموظف</th><th>النوع</th><th>المبلغ</th><th>الفرع</th><th>ملاحظة</th><th></th></tr></thead><tbody>' +
      (state.tx === null ? '<tr><td colspan="7" class="muted">بيحمّل…</td></tr>' :
        (list.length ? list.map(function (t) {
          var m = t.tx || {};
          return '<tr><td class="tiny">' + esc(m.date || '') + '</td>' +
            '<td class="tiny">' + esc(a.name || empName(m.employeeId)) + '</td>' +
            '<td class="tiny">' + esc(TX_AR[m.type] || m.type || '') + '</td>' +
            '<td class="tiny num">' + money(m.amount) + '</td>' +
            '<td class="tiny">' + esc(m.branch || '') + '</td>' +
            '<td class="tiny">' + esc(m.note || '') + '</td>' +
            '<td><button class="ghost" data-tx="' + esc(t.id) + '">تعديل</button></td></tr>';
        }).join('') : '<tr><td colspan="7" class="muted">مفيش حركات في الشهر ده</td></tr>')) +
      '</tbody></table></div></div>';

    var f = state.txForm;
    h += '<div class="block" id="txFormBlock"' + (f ? '' : ' hidden') + '><h3>' + (f && f.id ? 'تعديل حركة' : 'حركة جديدة') + '</h3>';
    if (f) {
      h += '<div class="adm-form">' +
        '<label>الموظف<select id="txEmp">' + (state.employees || []).map(function (e) {
          return '<option value="' + esc(e.id) + '"' + (f.employeeId === e.id ? ' selected' : '') + '>' + esc((e.emp || {}).name || '') + '</option>';
        }).join('') + '</select></label>' +
        '<label>النوع<select id="txT">' + Object.keys(TX_AR).map(function (k) {
          return '<option value="' + k + '"' + ((f.type || 'loan') === k ? ' selected' : '') + '>' + TX_AR[k] + '</option>';
        }).join('') + '</select></label>' +
        '<label>المبلغ<input id="txAmt" type="number" step="0.01" value="' + esc(f.amount || '') + '"></label>' +
        '<label>التاريخ<input id="txDate" type="date" value="' + esc(f.date || '') + '"></label>' +
        '<label>الفرع<select id="txBr">' + ['<option value="">—</option>'].concat((state.branches || []).map(function (b) {
          return '<option value="' + esc(b) + '"' + ((f.branch || '') === b ? ' selected' : '') + '>' + esc(b) + '</option>';
        })).join('') + '</select></label>' +
        '<label>ملاحظة<input id="txNote" value="' + esc(f.note || '') + '"></label>' +
        '</div>' +
        '<div style="display:flex;gap:10px;align-items:center;margin:14px 16px 16px;flex-wrap:wrap">' +
        '<button id="txSave">حفظ</button><button id="txCancel" class="ghost">إلغاء</button>' +
        (f.id ? '<button id="txDel" class="ghost danger">حذف</button>' : '') +
        '<span id="oMsg" class="muted"></span></div>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- attendance ---------- */
  function loadAtt() {
    if (!state.attF) {
      var d = new Date();
      var p = function (n) { return String(n).padStart(2, '0'); };
      var from = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-01';
      var to = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
      state.attF = { from: from, to: to, branch: '' };
    }
    state.att = null;
    render();
    return rpc('owner_attendance', { p_session: state.token, p_from: state.attF.from, p_to: state.attF.to, p_branch: state.attF.branch })
      .then(function (rows) { state.att = rows || []; render(); })
      .catch(function (e) {
        return new Promise(function (res) { setTimeout(res, 1200); }).then(function () {
          return rpc('owner_attendance', { p_session: state.token, p_from: state.attF.from, p_to: state.attF.to, p_branch: state.attF.branch });
        }).then(function (rows) { state.att = rows || []; render(); })
          .catch(function (e2) {
            state.att = []; render();
            handleErr(e2, 'مش قادر أجيب الحضور (' + String((e2 && (e2.code || e2.message)) || e2).slice(0, 80) + ')');
          });
      });
  }

  function renderAttendance() {
    var list = state.att || [];
    var h = '<div class="block"><h3>الحضور (' + list.length + ')</h3>' +
      '<div style="display:flex;gap:10px;align-items:center;padding:12px 16px;flex-wrap:wrap">' +
      '<label class="tiny muted">من<input id="attFrom" type="date" value="' + esc(state.attF.from) + '" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px"></label>' +
      '<label class="tiny muted">لـ<input id="attTo" type="date" value="' + esc(state.attF.to) + '" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px"></label>' +
      '<label class="tiny muted">الفرع<select id="attBr" style="display:block;margin-top:4px;padding:8px;border:1px solid #e2e8ef;border-radius:8px">' +
      '<option value="">كل الفروع</option>' + (state.branches || []).map(function (b) {
        return '<option value="' + esc(b) + '"' + (state.attF.branch === b ? ' selected' : '') + '>' + esc(b) + '</option>';
      }).join('') + '</select></label>' +
      '<button id="attNew">+ تسجيل حضور</button>' +
      '<span id="oMsg" class="muted"></span></div>' +
      '<div class="tablewrap cards"><table><thead><tr><th>التاريخ</th><th>الموظف</th><th>الفرع</th><th>الحالة</th><th>الحضور</th><th>ملاحظة</th><th></th></tr></thead><tbody>' +
      (state.att === null ? '<tr><td colspan="7" class="muted">بيحمّل…</td></tr>' :
        (list.length ? list.slice(0, 400).map(function (a) {
          var m = a.att || {};
          return '<tr><td class="tiny">' + esc(m.date || '') + '</td>' +
            '<td class="tiny">' + esc(t.name || empName(m.employeeId)) + '</td>' +
            '<td class="tiny">' + esc(m.branch || '') + '</td>' +
            '<td class="tiny">' + esc(ATT_AR[m.status] || m.status || '') + '</td>' +
            '<td class="tiny">' + esc(m.arrival || '') + '</td>' +
            '<td class="tiny">' + esc(m.note || '') + '</td>' +
            '<td><button class="ghost" data-att="' + esc(a.id) + '">تعديل</button></td></tr>';
        }).join('') : '<tr><td colspan="7" class="muted">مفيش حضور في الفترة دي</td></tr>')) +
      '</tbody></table></div></div>';

    var f = state.attForm;
    h += '<div class="block" id="atFormBlock"' + (f ? '' : ' hidden') + '><h3>' + (f && f.id ? 'تعديل حضور' : 'تسجيل حضور') + '</h3>';
    if (f) {
      h += '<div class="adm-form">' +
        '<label>الموظف<select id="atEmp">' + (state.employees || []).map(function (e) {
          return '<option value="' + esc(e.id) + '"' + (f.employeeId === e.id ? ' selected' : '') + '>' + esc((e.emp || {}).name || '') + '</option>';
        }).join('') + '</select></label>' +
        '<label>التاريخ<input id="atDate" type="date" value="' + esc(f.date || '') + '"></label>' +
        '<label>الحالة<select id="atStatus">' + Object.keys(ATT_AR).map(function (k) {
          return '<option value="' + k + '"' + ((f.status || 'present') === k ? ' selected' : '') + '>' + ATT_AR[k] + '</option>';
        }).join('') + '</select></label>' +
        '<label>وقت الحضور<input id="atArr" type="time" value="' + esc(f.arrival || '') + '"></label>' +
        '<label>الفرع<select id="atBr2">' + ['<option value="">—</option>'].concat((state.branches || []).map(function (b) {
          return '<option value="' + esc(b) + '"' + ((f.branch || '') === b ? ' selected' : '') + '>' + esc(b) + '</option>';
        })).join('') + '</select></label>' +
        '<label>ملاحظة<input id="atNote" value="' + esc(f.note || '') + '"></label>' +
        '</div>' +
        '<div style="display:flex;gap:10px;align-items:center;margin:14px 16px 16px;flex-wrap:wrap">' +
        '<button id="atSave">حفظ</button><button id="atCancel" class="ghost">إلغاء</button>' +
        (f.id ? '<button id="atDel" class="ghost danger">حذف</button>' : '') +
        '<span id="oMsg" class="muted"></span></div>';
    }
    h += '</div>';
    return h;
  }


  var SHEET_CSS = '.sheet-overlay{position:fixed;inset:0;background:rgba(16,32,48,.45);display:flex;align-items:flex-end;justify-content:center;z-index:60;overflow:auto}' +
    '.sheet-box{background:#fff;width:100%;max-width:760px;border-radius:16px 16px 0 0;max-height:92vh;overflow:auto;-webkit-overflow-scrolling:touch}' +
    '.sheet-box .block{border:0;border-radius:0;box-shadow:none}' +
    '.sheet-close{position:sticky;top:0;display:flex;justify-content:flex-end;padding:8px 12px;background:#fff;border-bottom:1px solid #e2e8ef;z-index:2}' +
    '.sheet-close button{border:1px solid #e2e8ef;background:#fff;border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer}' +
    '@media(min-width:700px){.sheet-overlay{align-items:center}.sheet-box{border-radius:16px;max-height:88vh}}' +
    '@media(max-width:640px){' +
      'html,body{overflow-x:hidden}' +
      '#app{max-width:100%;padding:10px}' +
      '.tabs{overflow-x:auto;flex-wrap:nowrap;min-width:0}' +
      '.block{max-width:100%}' +
      '.tablewrap{overflow-x:auto;max-width:100%}' +
      '.tablewrap.cards table{display:block}' +
      '.tablewrap.cards thead{display:none}' +
      '.tablewrap.cards tbody{display:block}' +
      '.tablewrap.cards tr{display:block;border-bottom:1px solid #e2e8ef;padding:10px 12px}' +
      '.tablewrap.cards td{display:block;border:0;padding:3px 0;white-space:normal;text-align:right}' +
      '.tablewrap.cards td:last-child{padding-top:8px}' +
      '.tablewrap.cards td[data-label]:before{content:attr(data-label) ": ";color:#6b7a8c;font-weight:700}' +
      '.adm-form{padding:0 12px}' +
      '.sheet-box{padding-bottom:env(safe-area-inset-bottom)}' +
    '}';


  function gateButtons() {
    var map = [
      ['oNew', 'managers', 'edit'], ['oSave', 'managers', 'edit'], ['oDel', 'managers', 'delete'],
      ['empNew', 'employees', 'edit'], ['eSave', 'employees', 'edit'], ['eDel', 'employees', 'delete'],
      ['attNew', 'attendance', 'edit'], ['atSave', 'attendance', 'edit'], ['atDel', 'attendance', 'delete'],
      ['txNew', 'transactions', 'edit'], ['txSave', 'transactions', 'edit'], ['txDel', 'transactions', 'delete'],
      ['oBackup', 'backups', 'edit']
    ];
    map.forEach(function (m) {
      var el = document.getElementById(m[0]);
      if (el && !can(m[1], m[2])) { el.style.display = 'none'; }
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function (b) { if (!can('managers', 'edit')) b.style.display = 'none'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-emp]'), function (b) { if (!can('employees', 'edit')) b.style.display = 'none'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-att]'), function (b) { if (!can('attendance', 'edit')) b.style.display = 'none'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tx]'), function (b) { if (!can('transactions', 'edit')) b.style.display = 'none'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-restore]'), function (b) { if (!can('backups', 'edit')) b.style.display = 'none'; });
  }

  function labelize() {
    Array.prototype.forEach.call(document.querySelectorAll('.tablewrap.cards'), function (wrap) {
      var ths = Array.prototype.map.call(wrap.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
      Array.prototype.forEach.call(wrap.querySelectorAll('tbody tr'), function (tr) {
        Array.prototype.forEach.call(tr.children, function (td, i) {
          var lbl = ths[i] || '';
          if (lbl) td.setAttribute('data-label', lbl);
        });
      });
    });
  }

  function ensureCss() {
    if (document.getElementById('sheetCss')) return;
    var st = document.createElement('style');
    st.id = 'sheetCss';
    st.textContent = SHEET_CSS;
    document.head.appendChild(st);
  }

  function closeSheet() {
    var o = document.querySelector('.sheet-overlay');
    if (o) o.parentNode.removeChild(o);
    state.form = null;
    state.empForm = null;
    state.txForm = null;
    state.attForm = null;
    state.msg = '';
    render();
  }

  function mountSheet() {
    ensureCss();
    var old = document.querySelector('.sheet-overlay');
    if (old) old.parentNode.removeChild(old);
    var id = null;
    if (state.form) id = 'oFormBlock';
    else if (state.empForm) id = 'empFormBlock';
    else if (state.txForm) id = 'txFormBlock';
    else if (state.attForm) id = 'atFormBlock';
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    var overlay = document.createElement('div');
    overlay.className = 'sheet-overlay';
    var box = document.createElement('div');
    box.className = 'sheet-box';
    var bar = document.createElement('div');
    bar.className = 'sheet-close';
    var btn = document.createElement('button');
    btn.textContent = 'إغلاق ✕';
    btn.addEventListener('click', closeSheet);
    bar.appendChild(btn);
    el.removeAttribute('hidden');
    box.appendChild(bar);
    box.appendChild(el);
    overlay.appendChild(box);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) closeSheet(); });
    document.body.appendChild(overlay);
  }

  /* ---------- wiring ---------- */
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
      b.addEventListener('click', function () {
        state.tab = b.getAttribute('data-tab');
        state.msg = '';
        if (state.tab === 'transactions' && state.tx === null) { loadTx(); return; }
        if (state.tab === 'attendance' && state.att === null) { loadAtt(); return; }
        render();
      });
    });

    if ($('oNew')) $('oNew').addEventListener('click', function () {
      state.form = { username: '', display_name: '', role: 'viewer', branches: [], reports: [], perms: rolePerms('viewer'), active: true };
      render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function (b) {
      b.addEventListener('click', function () {
        var u = b.getAttribute('data-edit');
        var row = (state.rows || []).filter(function (r) { return r.username === u; })[0] || {};
        state.form = {
          username: row.username, display_name: row.display_name || '', role: row.role || 'viewer',
          branches: row.branches || [], reports: row.reports || [], perms: row.perms || rolePerms(row.role || 'viewer'), active: row.active !== false
        };
        render();
      });
    });
    if ($('oCancel')) $('oCancel').addEventListener('click', function () { state.form = null; render(); });
    if ($('oR')) $('oR').addEventListener('change', function () {
      var preset = rolePerms($('oR').value);
      Array.prototype.forEach.call(document.querySelectorAll('.permSel'), function (sel) {
        var k = sel.getAttribute('data-tabkey');
        sel.value = preset[k] || 'none';
      });
    });
    if ($('oSave')) $('oSave').addEventListener('click', saveUser);
    if ($('oDel')) $('oDel').addEventListener('click', delUser);

    if ($('empQ')) {
      $('empQ').addEventListener('input', function () {
        state.empQuery = $('empQ').value;
        var v = state.empQuery;
        render();
        var q = $('empQ');
        if (q) { q.focus(); q.value = v; q.setSelectionRange(v.length, v.length); }
      });
    }
    if ($('empNew')) $('empNew').addEventListener('click', function () {
      state.empForm = { id: '', name: '', job: '', branch: (state.branches || [])[0] || '', wageType: 'monthly', basic: 0, dailyRate: 0, shift: '', phone: '', hireDate: '', lastDay: '', notes: '', active: true };
      render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-emp]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-emp');
        var row = (state.employees || []).filter(function (e) { return e.id === id; })[0];
        if (!row) return;
        var m = row.emp || {};
        state.empForm = {
          id: id, name: m.name || '', job: m.job || '', branch: m.branch || '',
          wageType: m.wageType || 'monthly', basic: m.basic || 0, dailyRate: m.dailyRate || 0,
          shift: m.shift || '', phone: m.phone || '', hireDate: m.hireDate || '',
          lastDay: m.lastDay || '', notes: m.notes || '', active: m.active !== false
        };
        render();
      });
    });
    if ($('eCancel')) $('eCancel').addEventListener('click', function () { state.empForm = null; render(); });
    if ($('eSave')) $('eSave').addEventListener('click', saveEmp);
    if ($('eDel')) $('eDel').addEventListener('click', delEmp);

    if ($('txMonth')) $('txMonth').addEventListener('change', function () { state.txF.month = $('txMonth').value; loadTx(); });
    if ($('txType')) $('txType').addEventListener('change', function () { state.txF.type = $('txType').value; render(); });
    if ($('txNew')) $('txNew').addEventListener('click', function () {
      state.txForm = { id: '', employeeId: ((state.employees || [])[0] || {}).id || '', type: 'loan', amount: '', date: todayISO(), branch: (state.branches || [])[0] || '', note: '' };
      render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tx]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-tx');
        var row = (state.tx || []).filter(function (t) { return t.id === id; })[0];
        if (!row) return;
        state.txForm = Object.assign({}, row.tx, { id: id });
        render();
      });
    });
    if ($('txCancel')) $('txCancel').addEventListener('click', function () { state.txForm = null; render(); });
    if ($('txSave')) $('txSave').addEventListener('click', saveTx);
    if ($('txDel')) $('txDel').addEventListener('click', delTx);

    if ($('attFrom')) $('attFrom').addEventListener('change', function () { state.attF.from = $('attFrom').value; loadAtt(); });
    if ($('attTo')) $('attTo').addEventListener('change', function () { state.attF.to = $('attTo').value; loadAtt(); });
    if ($('attBr')) $('attBr').addEventListener('change', function () { state.attF.branch = $('attBr').value; loadAtt(); });
    if ($('attNew')) $('attNew').addEventListener('click', function () {
      state.attForm = { id: '', employeeId: ((state.employees || [])[0] || {}).id || '', date: todayISO(), status: 'present', arrival: '', branch: (state.branches || [])[0] || '', note: '' };
      render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-att]'), function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-att');
        var row = (state.att || []).filter(function (a) { return a.id === id; })[0];
        if (!row) return;
        state.attForm = Object.assign({}, row.att, { id: id });
        render();
      });
    });
    if ($('atCancel')) $('atCancel').addEventListener('click', function () { state.attForm = null; render(); });
    if ($('atSave')) $('atSave').addEventListener('click', saveAtt);
    if ($('atDel')) $('atDel').addEventListener('click', delAtt);

    if ($('oBackup')) $('oBackup').addEventListener('click', doBackup);
    gateButtons();
    Array.prototype.forEach.call(document.querySelectorAll('[data-restore]'), function (b) {
      b.addEventListener('click', function () { doRestore(b.getAttribute('data-restore')); });
    });
  }

  function rolePerms(role) {
    if (role === 'owner') {
      return { employees: 'delete', attendance: 'delete', transactions: 'delete', payroll: 'view', receipts: 'delete', batches: 'delete', settings: 'delete', managers: 'delete' };
    }
    if (role === 'entry') return { attendance: 'edit' };
    return { employees: 'view', attendance: 'view', transactions: 'view', payroll: 'view', receipts: 'view', batches: 'view', settings: 'view', managers: 'view' };
  }

  function collectPerms() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('.permSel'), function (sel) {
      out[sel.getAttribute('data-tabkey')] = sel.value;
    });
    return out;
  }

  function pick(sel) {
    return Array.prototype.map.call(document.querySelectorAll(sel + ':checked'), function (i) { return i.value; });
  }

  function saveUser() {
    var f = state.form;
    if (!f) return;
    var u = f.username || ($('oU').value || '').trim().toLowerCase();
    if (!u) { setMsg('اكتب اسم المستخدم', true); return; }
    $('oSave').disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_manager_upsert', {
      p_session: state.token, p_username: u,
      p_password: $('oP').value || null,
      p_display_name: $('oD').value.trim(),
      p_branches: pick('.oB'), p_reports: [],
      p_active: $('oA').checked, p_role: $('oR').value,
      p_perms: collectPerms()
    }).then(function () { state.form = null; state.msg = ''; return load(); })
      .catch(function (e) {
        $('oSave').disabled = false;
        var c = String(e.code || '');
        if (c.indexOf('password_required') >= 0) { setMsg('لازم تحط كلمة سر لليوزر الجديد', true); return; }
        if (c.indexOf('bad_username') >= 0) { setMsg('اسم المستخدم: 3 حروف على الأقل، حروف إنجليزي صغيرة وأرقام و . _ -', true); return; }
        handleErr(e, 'مش قادر أحفظ — جرب تاني');
      });
  }

  function delUser() {
    var f = state.form;
    if (!f || !f.username) return;
    if (!window.confirm('تحذف اليوزر "' + f.username + '"؟ مش هيقدر يدخل تاني.')) return;
    setMsg('بيحذف…');
    rpc('owner_manager_delete', { p_session: state.token, p_username: f.username })
      .then(function () { state.form = null; state.msg = ''; return load(); })
      .catch(function (e) {
        var c = String(e.code || '');
        if (c.indexOf('cannot_delete_self') >= 0) { setMsg('مش تقدر تحذف حسابك أنت', true); return; }
        handleErr(e, 'مش قادر أحذف — جرب تاني');
      });
  }

  function saveEmp() {
    var f = state.empForm;
    if (!f) return;
    var name = ($('eName').value || '').trim();
    if (!name) { setMsg('اسم الموظف مطلوب', true); return; }
    var body = {
      id: f.id || '',
      name: name,
      job: ($('eJob').value || '').trim(),
      branch: $('eBranch').value || '',
      wageType: $('eWage').value,
      basic: $('eBasic').value || 0,
      dailyRate: $('eDaily').value || 0,
      shift: ($('eShift').value || '').trim(),
      phone: ($('ePhone').value || '').trim(),
      hireDate: $('eHire').value || '',
      lastDay: $('eLast').value || '',
      notes: ($('eNotes').value || '').trim(),
      active: $('eActive').checked
    };
    $('eSave').disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_employee_save', { p_session: state.token, p_employee: body })
      .then(function () { state.empForm = null; state.msg = 'اتحفظ — هيظهر في البرنامج في ثواني'; return load(); })
      .catch(function (e) {
        $('eSave').disabled = false;
        if (String(e.code || '').indexOf('name_required') >= 0) { setMsg('اسم الموظف مطلوب', true); return; }
        handleErr(e, 'مش قادر أحفظ — جرب تاني');
      });
  }

  function delEmp() {
    var f = state.empForm;
    if (!f || !f.id) return;
    if (!window.confirm('تحذف الموظف "' + (f.name || '') + '"؟ هيتمسح من البرنامج كمان. (ينفع ترجّعه من النسخة الاحتياطية)')) return;
    setMsg('بيحذف…');
    rpc('owner_employee_delete', { p_session: state.token, p_id: f.id })
      .then(function () { state.empForm = null; state.msg = 'اتمسح'; return load(); })
      .catch(function (e) { handleErr(e, 'مش قادر أحذف — جرب تاني'); });
  }

  function todayISO() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function saveTx() {
    var f = state.txForm;
    if (!f) return;
    var body = {
      id: f.id || '',
      employeeId: $('txEmp').value,
      type: $('txT').value,
      amount: $('txAmt').value,
      date: $('txDate').value,
      branch: $('txBr').value,
      note: ($('txNote').value || '').trim()
    };
    if (!body.amount || Number(body.amount) <= 0) { setMsg('اكتب مبلغ أكبر من صفر', true); return; }
    if (!body.date) { setMsg('اختار التاريخ', true); return; }
    $('txSave').disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_transaction_save', { p_session: state.token, p_tx: body })
      .then(function () { state.txForm = null; state.msg = 'اتحفظت'; return loadTx(); })
      .catch(function (e) { $('txSave').disabled = false; handleErr(e, 'مش قادر أحفظ — جرب تاني'); });
  }

  function delTx() {
    var f = state.txForm;
    if (!f || !f.id) return;
    if (!window.confirm('تحذف الحركة دي؟')) return;
    setMsg('بيحذف…');
    rpc('owner_transaction_delete', { p_session: state.token, p_id: f.id })
      .then(function () { state.txForm = null; state.msg = 'اتمسحت'; return loadTx(); })
      .catch(function (e) { handleErr(e, 'مش قادر أحذف — جرب تاني'); });
  }

  function saveAtt() {
    var f = state.attForm;
    if (!f) return;
    var body = {
      id: f.id || '',
      employeeId: $('atEmp').value,
      date: $('atDate').value,
      status: $('atStatus').value,
      arrival: $('atArr').value || '',
      branch: $('atBr2').value,
      note: ($('atNote').value || '').trim(),
      share: 100,
      shift: f.shift || '',
      customStart: f.customStart || ''
    };
    if (!body.date) { setMsg('اختار التاريخ', true); return; }
    $('atSave').disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_attendance_save', { p_session: state.token, p_att: body })
      .then(function () { state.attForm = null; state.msg = 'اتحفظ'; return loadAtt(); })
      .catch(function (e) { $('atSave').disabled = false; handleErr(e, 'مش قادر أحفظ — جرب تاني'); });
  }

  function delAtt() {
    var f = state.attForm;
    if (!f || !f.id) return;
    if (!window.confirm('تحذف سجل الحضور ده؟')) return;
    setMsg('بيحذف…');
    rpc('owner_attendance_delete', { p_session: state.token, p_id: f.id })
      .then(function () { state.attForm = null; state.msg = 'اتمسح'; return loadAtt(); })
      .catch(function (e) { handleErr(e, 'مش قادر أحذف — جرب تاني'); });
  }

  function doBackup() {
    setMsg('بيعمل نسخة…');
    rpc('owner_backup', { p_session: state.token, p_note: 'نسخة من شاشة الإدارة' })
      .then(function () { state.msg = 'اتعملت نسخة'; return load(); })
      .catch(function (e) { handleErr(e, 'مش قادر أعمل نسخة — جرب تاني'); });
  }

  function doRestore(id) {
    if (!window.confirm('ترجّع البيانات لنسخة #' + id + '؟ اللي موجود دلوقتي بيتحفظ كنسخة قبله.')) return;
    setMsg('بيرجّع…');
    rpc('owner_restore', { p_session: state.token, p_backup_id: Number(id) })
      .then(function () { state.msg = 'رجعت النسخة'; return load(); })
      .catch(function (e) { handleErr(e, 'مش قادر أرجّع — جرب تاني'); });
  }

  var pollTimer = null;
  function startPoll() {
    if (pollTimer) clearInterval(pollTimer);
    rpc('manager_revision', { p_token: state.token }).then(function (rev) { state.rev = String(rev); }).catch(function () {});
    pollTimer = setInterval(function () {
      if (!state.token) return;
      rpc('manager_revision', { p_token: state.token }).then(function (rev) {
        if (String(rev) !== String(state.rev)) {
          state.rev = String(rev);
          load();
        }
      }).catch(function (e) {
        var c = String(e && e.code || '');
        if (c.indexOf('bad_session') >= 0) {
          sessionStorage.removeItem(TOKEN_KEY);
          state.token = null;
          showLogin('الجلسة انتهت، ادخل تاني.');
        }
      });
    }, 20000);
  }

  $('login-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var btn = $('login-btn');
    btn.disabled = true;
    $('login-msg').textContent = '';
    rpc('manager_login', { p_username: $('username').value.trim(), p_password: $('password').value })
      .then(function (res) {
        state.token = res.token;
        sessionStorage.setItem(TOKEN_KEY, res.token);
        showMain();
        startPoll();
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

  $('refresh').addEventListener('click', function () { state.msg = ''; load(); });
  $('logout').addEventListener('click', function () {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem('maratbaty.token');
    state.token = null; state.rows = null; state.form = null; state.employees = null; state.backups = null;
    showLogin('');
  });

  var saved = sessionStorage.getItem(TOKEN_KEY) || sessionStorage.getItem('maratbaty.token');
  if (saved) {
    state.token = saved;
    showMain();
    startPoll();
    load();
  } else {
    showLogin('');
  }
})();
