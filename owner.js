/* مرتباتي — شاشة الإدارة (نسخة الويب)
   نفس ترتيب البرنامج على الكمبيوتر: نفس التابات، نفس ترتيب الإدخال في كل فورم.
   كل الحساب على السيرفر (Supabase)، الصلاحيات بتتحقق على مستوى الدالة نفسها. */
(function () {
  'use strict';

  var cfg = window.MARATBATY_CONFIG || {};
  var TOKEN_KEY = 'maratbaty.owner.token';

  var state = {
    token: null, tab: 'employees', me: null, perms: {}, branches: [], rev: null,
    rows: null, backups: null, employees: null, payload: null,
    empQuery: '', empBranch: '', empShow: 'active',
    attDate: null, attBranch: '', attQuery: '', att: null, attLoading: false,
    attMode: 'day', attFrom: '', attTo: '',
    txMonth: null, txType: '', tx: null, txLoading: false,
    form: null, empForm: null, txForm: null, attForm: null,
    msg: '', msgBad: false, busy: '', user: '', payloadLoading: false, payloadTries: 0
  };

  var ROLE_AR = { owner: 'مالك', viewer: 'مدير — عرض', entry: 'مدخل حضور' };
  var LVL = { none: 0, view: 1, edit: 2, delete: 3 };
  var LVL_AR = { none: 'ممنوع', view: 'عرض بس', edit: 'إضافة وتعديل', delete: 'حذف كمان' };
  var TAB_PERM = { payroll: 'payroll', receipts: 'receipts', batches: 'batches', backups: 'settings' };

  /* نفس أسماء وتاب البرنامج على الكمبيوتر — اليوزرات في الآخر لأنها إعداد مالك */
  var TABS = [
    ['employees', 'الموظفين'],
    ['attendance', 'الحضور'],
    ['transactions', 'الحركات'],
    ['payroll', 'كشف المرتبات'],
    ['receipts', 'كشف الاستلام'],
    ['batches', 'الدفعات'],
    ['backups', 'الإعدادات'],
    ['managers', 'اليوزرات']
  ];

  var TX_AR = { loan: 'سلفة', bonus: 'مكافأة', overtime: 'يوم إضافي', penalty: 'جزاء', payment: 'دفعة مرتب', dayDeduction: 'خصم جزء من يوم' };
  var TX_KEYS = ['loan', 'bonus', 'overtime', 'penalty', 'payment', 'dayDeduction'];
  var ATT_AR = { present: 'حاضر', absent: 'غياب', leave: 'إجازة', exempt: 'معفى' };
  var ATT_KEYS = ['present', 'absent', 'leave', 'exempt'];
  var ATT_CLS = { present: 'p', absent: 'a', leave: 'l', exempt: 'e' };

  /* ---------------- أدوات ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function num(v) { var x = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(x) ? x : 0; }
  function money(v) {
    var n = Number(v) || 0;
    return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function thisMonth() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function daysAgo(n) {
    var d = new Date(); d.setDate(d.getDate() - n);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtDate(iso) { if (!iso) return '—'; var p = String(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso; }
  function fmtWhen(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('ar-EG') + ' · ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }
  var DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function dayName(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return '';
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return DAYS[d.getDay()] || '';
  }
  function toast(t) {
    var el = $('toast'); if (!el) return;
    el.textContent = t; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

  /* ---------------- السيرفر ---------------- */
  function rpc(name, body) {
    var base = String(cfg.SUPABASE_URL || '').replace(/\/$/, '');
    if (!base) {
      var e0 = new Error('no_config'); e0.code = 'no_config';
      return Promise.reject(e0);
    }
    return fetch(base + '/rest/v1/rpc/' + name, {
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
    state.msg = t || ''; state.msgBad = !!bad;
    var el = $('oMsg'); if (!el) return;
    el.textContent = state.msg;
    el.className = 'msg ' + (bad ? 'err' : 'ok');
  }

  function lvl(tab) {
    if (state.me && state.me.role === 'owner') return 3;
    var key = TAB_PERM[tab] || tab;
    return LVL[(state.perms || {})[key]] || 0;
  }
  function can(tab, need) { return lvl(tab) >= (LVL[need] || 0); }

  function handleErr(e, fallback) {
    var c = String((e && e.code) || '');
    if (c.indexOf('bad_session') >= 0) {
      sessionStorage.removeItem(TOKEN_KEY); state.token = null;
      showLogin('الجلسة انتهت (يمكن دخلت من جهاز تاني)، ادخل تاني.');
      return true;
    }
    if (c.indexOf('not_owner') >= 0) { setMsg('الحساب ده مش مسموح له.', true); return true; }
    setMsg(fallback || 'مش قادر أحفظ — جرب تاني', true);
    return false;
  }

  function loadBranches() {
    return rpc('manager_pull', { p_token: state.token }).then(function (d) {
      var p = (d && d.payload) || {};
      if ((p.branches || []).length) state.branches = p.branches.slice();
      state.payload = p;
      if (!state.employees && p.employees && p.employees.length) state.employees = p.employees.map(function (e) { return { id: e.id, emp: e }; });
    }).catch(function () {});
  }

  function load() {
    return rpc('my_perms', { p_token: state.token }).then(function (me) {
      state.me = me || {};
      state.perms = (me && me.perms) || {};
      if (!state.branches.length) state.branches = (me && me.branches) || [];
      var who = $('who');
      var nm = state.me.display_name || state.me.username || state.user || '';
      if (who) who.textContent = nm + (state.me.role ? ' · ' + (ROLE_AR[state.me.role] || state.me.role) : '');
      var jobs = [
        can('managers', 'view') ? rpc('owner_managers', { p_session: state.token }).catch(function () { return []; }) : Promise.resolve(null),
        can('backups', 'view') ? rpc('owner_backups', { p_session: state.token }).catch(function () { return []; }) : Promise.resolve(null),
        can('employees', 'view') ? rpc('owner_employees', { p_session: state.token }).catch(function () { return []; }) : Promise.resolve(null)
      ];
      if (!state.branches.length || !state.employees) jobs.push(loadBranches());
      return Promise.all(jobs).then(function (r) {
        state.rows = r[0]; state.backups = r[1]; state.employees = r[2] || state.employees;
        render();
      });
    }).catch(function (e) {
      var c = String(e && e.code || '');
      if (c.indexOf('bad_session') >= 0) {
        sessionStorage.removeItem(TOKEN_KEY); state.token = null;
        showLogin('الجلسة انتهت، ادخل تاني.');
      } else if (c.indexOf('not_owner') >= 0) {
        $('screen').innerHTML = '<div class="card empty"><b>الشاشة دي للمالك بس</b>الحساب اللي داخل مش مالك.</div>';
      } else if (String(e && e.code || '') === 'no_config') {
        $('screen').innerHTML = '<div class="card empty"><b>ملف الإعدادات مش محمّل</b>اتأكد إن config.js موجود جنب owner.html.</div>';
      } else {
        var detail = String((e && (e.code || e.message)) || e || '');
        $('screen').innerHTML = '<div class="card empty"><b>مش قادر أجيب البيانات</b>جرب تحديث الصفحة.' +
          (detail ? '<div class="tiny muted" style="margin-top:6px">تفصيل: ' + esc(detail.slice(0, 200)) + '</div>' : '') + '</div>';
        console.error('load failed', e);
      }
    });
  }

  function loadTx() {
    state.tx = null; render();
    var body = { p_session: state.token, p_month: state.txMonth || thisMonth() };
    return rpc('owner_transactions', body)
      .then(function (rows) { state.tx = rows || []; render(); })
      .catch(function (e) {
        return new Promise(function (res) { setTimeout(res, 1200); }).then(function () {
          return rpc('owner_transactions', body);
        }).then(function (rows) { state.tx = rows || []; render(); })
          .catch(function (e2) {
            state.tx = []; render();
            handleErr(e2, 'مش قادر أجيب الحركات (' + String((e2 && (e2.code || e2.message)) || e2).slice(0, 80) + ')');
          });
      });
  }

  function loadAtt(silent) {
    if (!silent) { state.att = null; render(); }
    var d = state.attDate || todayISO();
    var from = d, to = d;
    if (state.attMode === 'range') {
      from = state.attFrom || daysAgo(6);
      to = state.attTo || todayISO();
      if (from > to) { var t = from; from = to; to = t; }
    }
    var body = { p_session: state.token, p_from: from, p_to: to, p_branch: '' };
    if (state.attMode !== 'range' && !(state.employees && state.employees.length)) {
      rpc('owner_attendance', { p_session: state.token, p_from: daysAgo(21), p_to: d, p_branch: '' })
        .then(function (rows) { state.attRecent = rows || []; render(); })
        .catch(function () {});
    }
    return rpc('owner_attendance', body)
      .then(function (rows) { state.att = rows || []; render(); })
      .catch(function (e) {
        return new Promise(function (res) { setTimeout(res, 1200); }).then(function () {
          return rpc('owner_attendance', body);
        }).then(function (rows) { state.att = rows || []; render(); })
          .catch(function (e2) {
            state.att = []; render();
            handleErr(e2, 'مش قادر أجيب الحضور (' + String((e2 && (e2.code || e2.message)) || e2).slice(0, 80) + ')');
          });
      });
  }

  /* ---------------- الرسم ---------------- */
  function tabNav(vis) {
    return vis.map(function (t) {
      var on = t[0] === state.tab;
      return '<button data-act="tab" data-tab="' + t[0] + '"' + (on ? ' class="on" aria-current="page"' : '') + '>' + esc(t[1]) + '</button>';
    }).join('');
  }

  function render() {
    if (!state.token) return;
    if (!state.attDate) state.attDate = todayISO();
    if (!state.txMonth) state.txMonth = thisMonth();

    var vis = TABS.filter(function (t) { return can(t[0], 'view'); });
    if (!vis.length) {
      $('tabs').innerHTML = '';
      $('screen').innerHTML = '<div class="card empty"><b>مفيش صلاحيات</b>الحساب ده مش مسموح له بأي تاب. كلم المالك يحدد صلاحياتك.</div>';
      return;
    }
    if (!vis.some(function (t) { return t[0] === state.tab; })) state.tab = vis[0][0];
    $('tabs').innerHTML = tabNav(vis);

    var body;
    if (state.tab === 'employees') body = renderEmployees();
    else if (state.tab === 'attendance') body = renderAttendance();
    else if (state.tab === 'transactions') body = renderTx();
    else if (state.tab === 'payroll') body = renderReport('payroll');
    else if (state.tab === 'receipts') body = renderReport('receipts');
    else if (state.tab === 'batches') body = renderReport('batches');
    else if (state.tab === 'backups') body = renderSettings();
    else body = renderUsers();
    $('screen').innerHTML = body;

    if (state.msg) setMsg(state.msg, state.msgBad);

    if (state.tab === 'attendance' && state.att === null && !state.attLoading) {
      state.attLoading = true;
      setTimeout(function () { loadAtt().then(function () { state.attLoading = false; }); }, 250);
    }
    if (state.tab === 'transactions' && state.tx === null && !state.txLoading) {
      state.txLoading = true;
      setTimeout(function () { loadTx().then(function () { state.txLoading = false; }); }, 250);
    }
    if ((state.tab === 'payroll' || state.tab === 'receipts' || state.tab === 'batches') &&
        !state.payload && !state.payloadLoading && state.payloadTries < 3) {
      state.payloadLoading = true; state.payloadTries++;
      loadBranches().then(function () { state.payloadLoading = false; render(); });
    }
  }

  /* ---------------- الشيت (فورم) ---------------- */
  function sheetOpen(title, bodyHtml, footHtml) {
    var root = $('sheetRoot');
    root.innerHTML =
      '<div class="sheet-overlay">' +
        '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
          '<div class="sheet-head"><h2>' + esc(title) + '</h2>' +
            '<button class="btn icon" data-close="1" aria-label="إغلاق">✕</button></div>' +
          '<div class="sheet-body">' + bodyHtml + '</div>' +
          '<div class="sheet-foot">' + footHtml + '</div>' +
        '</div>' +
      '</div>';
    var ov = root.querySelector('.sheet-overlay');
    ov.addEventListener('click', function (ev) { if (ev.target === ov) closeSheet(); });
    root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closeSheet); });
    var first = root.querySelector('.sheet-body input:not([type=hidden]),.sheet-body select');
    if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) {} }, 60);
  }
  function closeSheet() {
    var root = $('sheetRoot'); if (root) root.innerHTML = '';
    state.form = null; state.empForm = null; state.txForm = null; state.attForm = null;
    state.busy = '';
    render();
  }

  /* ---------------- تسجيل الدخول ---------------- */
  function startPoll() {
    if (startPoll._t) clearInterval(startPoll._t);
    rpc('manager_revision', { p_token: state.token }).then(function (rev) { state.rev = String(rev); }).catch(function () {});
    startPoll._t = setInterval(function () {
      if (!state.token) return;
      rpc('manager_revision', { p_token: state.token }).then(function (rev) {
        if (String(rev) !== String(state.rev)) {
          state.rev = String(rev);
          load();
          if (state.tab === 'attendance') loadAtt();
          if (state.tab === 'transactions') loadTx();
        }
      }).catch(function (e) {
        if (String(e && e.code || '').indexOf('bad_session') >= 0) {
          sessionStorage.removeItem(TOKEN_KEY); state.token = null;
          showLogin('الجلسة انتهت، ادخل تاني.');
        }
      });
    }, 20000);
  }

  function initLogin() {
    $('login-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var btn = $('login-btn');
      btn.disabled = true; $('login-msg').textContent = '';
      rpc('manager_login', { p_username: $('username').value.trim(), p_password: $('password').value })
        .then(function (res) {
          state.token = res.token;
          state.user = ($('username').value || '').trim();
          sessionStorage.setItem(TOKEN_KEY, res.token);
          showMain(); startPoll(); return load();
        })
        .catch(function (e) {
          var c = String(e && e.code || '');
          if (c.indexOf('bad_login') >= 0) $('login-msg').textContent = 'اسم المستخدم أو كلمة السر غلط.';
          else if (c.indexOf('too_many_attempts') >= 0) $('login-msg').textContent = 'محاولات كتير — جرب بعد ربع ساعة.';
          else $('login-msg').textContent = 'مش قادر أدخل دلوقتي. جرب تاني.';
        })
        .then(function () { btn.disabled = false; });
    });

    $('refresh').addEventListener('click', function () {
      state.msg = ''; setMsg('');
      load();
      if (state.tab === 'attendance') loadAtt();
      if (state.tab === 'transactions') loadTx();
    });
    $('logout').addEventListener('click', function () {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem('maratbaty.token');
      if (startPoll._t) clearInterval(startPoll._t);
      state.token = null; state.rows = null; state.employees = null; state.backups = null;
      state.att = null; state.tx = null;
      showLogin('');
    });
  }

  /* ================= الموظفين ================= */
  function empName(id) {
    var row = (state.employees || []).filter(function (e) { return e.id === id; })[0];
    return row ? ((row.emp || {}).name || id) : id;
  }
  function empById(id) {
    return (state.employees || []).filter(function (e) { return e.id === id; })[0] || null;
  }
  function branchOpts(cur, allLabel) {
    var out = allLabel ? '<option value="">' + esc(allLabel) + '</option>' : '';
    return out + (state.branches || []).map(function (b) {
      return '<option value="' + esc(b) + '"' + (b === cur ? ' selected' : '') + '>' + esc(b) + '</option>';
    }).join('');
  }

  function renderEmployees() {
    if (!state.employees) {
      return '<div class="page-head"><div><h1>الموظفين</h1><div class="sub">محتاج صلاحية «الموظفين» عشان تشوف القايمة.</div></div></div>' +
        '<div class="card empty"><b>مفيش صلاحية عرض</b>كلم المالك يفعّل تاب الموظفين لحسابك.</div>';
    }
    var all = state.employees;
    var q = state.empQuery.trim();
    var list = all.filter(function (row) {
      var m = row.emp || {};
      if (state.empBranch && m.branch !== state.empBranch) return false;
      if (state.empShow === 'active' && (m.lastDay || m.active === false)) return false;
      if (state.empShow === 'inactive' && m.active !== false) return false;
      if (state.empShow === 'left' && !m.lastDay) return false;
      if (q && ((m.name || '') + ' ' + (m.job || '') + ' ' + (m.phone || '') + ' ' + (m.branch || '')).indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return String((a.emp || {}).name || '').localeCompare(String((b.emp || {}).name || ''), 'ar'); });

    var rowsHtml = list.map(function (row) {
      var m = row.emp || {};
      var wage = m.wageType === 'daily' ? ('يومية ' + money(m.dailyRate)) : ('أساسي ' + money(m.basic));
      var st = m.active === false
        ? '<span class="tag mute">موقوف</span>'
        : (m.lastDay ? '<span class="tag mute">منتهي ' + esc(fmtDate(m.lastDay)) + '</span>' : '<span class="tag ok">شغّال</span>');
      return '<tr' + (m.active === false ? ' style="opacity:.7"' : '') + '>' +
        '<td class="name" data-label="الموظف">' + esc(m.name || '—') +
          (m.phone ? '<div class="tiny muted num">' + esc(m.phone) + '</div>' : '') + '</td>' +
        '<td data-label="الوظيفة">' + esc(m.job || '—') + '</td>' +
        '<td data-label="الفرع">' + esc(m.branch || '—') + '</td>' +
        '<td data-label="الأجر" class="num">' + esc(wage) + '</td>' +
        '<td data-label="الوردية">' + esc(m.shift || '—') + '</td>' +
        '<td data-label="الحالة">' + st + '</td>' +
        '<td><button class="btn sm" data-act="emp-edit" data-emp="' + esc(row.id) + '">تعديل</button></td>' +
        '</tr>';
    }).join('');

    return '<div class="page-head">' +
        '<div><h1>الموظفين</h1><div class="sub">' + list.length + ' ظاهر من ' + all.length + ' على النظام</div></div>' +
        '<div class="toolbar">' + (can('employees', 'edit') ? '<button class="btn primary" data-act="emp-new">+ موظف جديد</button>' : '') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="filters">' +
          '<input type="search" data-act="emp-q" placeholder="دور بالاسم أو الوظيفة أو التليفون" value="' + esc(state.empQuery) + '">' +
          '<select data-act="emp-branch">' + branchOpts(state.empBranch, 'كل الفروع') + '</select>' +
          '<select data-act="emp-show">' +
            ['active:الشغالين', 'inactive:الموقوفين', 'left:المنتهيين', 'all:الكل'].map(function (o) {
              var p = o.split(':');
              return '<option value="' + p[0] + '"' + (state.empShow === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div class="card mt">' +
        '<div class="card-head"><h2>القايمة</h2><span class="count">' + list.length + ' موظف</span></div>' +
        (list.length
          ? '<div class="table-wrap cards"><table><thead><tr><th>الموظف</th><th>الوظيفة</th><th>الفرع</th><th>الأجر</th><th>الوردية</th><th>الحالة</th><th></th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
          : '<div class="empty"><b>مفيش موظفين بالفلتر ده</b>غيّر البحث أو الفرع أو الحالة</div>') +
      '</div>';
  }

  function empSheet(id) {
    var row = id ? empById(id) : null;
    var m = (row && row.emp) || {};
    var isNew = !id;
    var f = state.empForm || {};
    var v = function (k, d) { return f[k] != null ? f[k] : (m[k] != null ? m[k] : (d == null ? '' : d)); };
    var body =
      '<div class="form-grid">' +
        '<label class="fld wide"><span>الاسم</span><input id="eName" value="' + esc(v('name')) + '"></label>' +
        '<label class="fld"><span>التليفون</span><input id="ePhone" inputmode="tel" value="' + esc(v('phone')) + '"></label>' +
        '<label class="fld"><span>الوظيفة</span><input id="eJob" value="' + esc(v('job')) + '"></label>' +
        '<label class="fld"><span>الفرع الأساسي</span><select id="eBranch">' + branchOpts(v('branch', (state.branches || [])[0] || '')) + '</select></label>' +
        '<label class="fld"><span>الوردية</span><input id="eShift" placeholder="مثال: صباحي" value="' + esc(v('shift')) + '"></label>' +
        '<label class="fld"><span>نوع الأجر</span><select id="eWage">' +
          '<option value="monthly"' + (v('wageType', 'monthly') === 'monthly' ? ' selected' : '') + '>شهري (الأساسي)</option>' +
          '<option value="daily"' + (v('wageType') === 'daily' ? ' selected' : '') + '>باليوم (سعر يوم ثابت)</option>' +
        '</select></label>' +
        '<label class="fld"><span>المرتب الأساسي</span><input id="eBasic" type="number" step="0.01" inputmode="decimal" value="' + esc(v('basic', 0)) + '"></label>' +
        '<label class="fld"><span>سعر اليوم (للباليوم)</span><input id="eDaily" type="number" step="0.01" inputmode="decimal" value="' + esc(v('dailyRate', 0)) + '"></label>' +
        '<label class="fld"><span>تاريخ التعيين</span><input id="eHire" type="date" value="' + esc(String(v('hireDate')).slice(0, 10)) + '"></label>' +
        '<label class="fld"><span>آخر يوم شغل</span><input id="eLast" type="date" value="' + esc(String(v('lastDay')).slice(0, 10)) + '"><span class="hint">لو ساب الشغل — بعده مبيتحسبش في الكشوف</span></label>' +
        '<label class="check wide"><input type="checkbox" id="eActive"' + (v('active', true) === false ? '' : ' checked') + '> شغّال (شيل العلامة لو موقوف)</label>' +
        '<label class="fld wide"><span>ملاحظات</span><input id="eNotes" value="' + esc(v('notes')) + '"></label>' +
      '</div>';
    var foot = '<button class="btn primary" data-act="emp-save">حفظ الموظف</button>' +
      '<button class="btn" data-close="1">إلغاء</button>' +
      (isNew ? '' : '<button class="btn danger" data-act="emp-del" data-emp="' + esc(id) + '">حذف</button>');
    sheetOpen(isNew ? 'موظف جديد' : 'تعديل: ' + (m.name || ''), body, foot);
    state.empForm = { id: id || '' };
  }

  function saveEmp() {
    var id = (state.empForm || {}).id || '';
    var name = ($('eName').value || '').trim();
    if (!name) { setMsg('اسم الموظف مطلوب', true); return; }
    var body = {
      id: id || '',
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
    setMsg('بيحفظ…');
    var btn = document.querySelector('[data-act="emp-save"]');
    if (btn) btn.disabled = true;
    rpc('owner_employee_save', { p_session: state.token, p_employee: body })
      .then(function () { state.empForm = null; $('sheetRoot').innerHTML = ''; state.msg = 'اتحفظ — هيظهر في البرنامج في ثواني'; return load(); })
      .catch(function (e) {
        if (btn) btn.disabled = false;
        if (String(e.code || '').indexOf('name_required') >= 0) { setMsg('اسم الموظف مطلوب', true); return; }
        handleErr(e, 'مش قادر أحفظ — جرب تاني');
      });
  }

  function delEmp(id) {
    if (!id) return;
    if (!window.confirm('تحذف الموظف "' + empName(id) + '"؟ هيتمسح من البرنامج كمان. (ينفع ترجّعه من النسخة الاحتياطية)')) return;
    setMsg('بيحذف…');
    rpc('owner_employee_delete', { p_session: state.token, p_id: id })
      .then(function () { state.empForm = null; $('sheetRoot').innerHTML = ''; state.msg = 'اتمسح'; return load(); })
      .catch(function (e) { handleErr(e, 'مش قادر أحذف — جرب تاني'); });
  }

  /* ================= حضور النهاردة ================= */
  function attRowsFor(empId, date) {
    return (state.att || []).filter(function (r) {
      var m = r.att || {};
      return m.employeeId === empId && (!date || m.date === date);
    });
  }

  function isEmployed(m, date) {
    if (!m) return false;
    if (m.active === false) return false;
    if (m.hireDate && String(m.hireDate).slice(0, 10) > date) return false;
    if (m.lastDay && String(m.lastDay).slice(0, 10) < date) return false;
    return true;
  }

  /* كل الناس المتاحين للإدخال: الموظفين، أو اللي ظهروا في الحضور لو الحساب مش شايف تاب الموظفين */
  function peopleList() {
    var out = [];
    if (state.employees && state.employees.length) {
      state.employees.forEach(function (row) {
        var m = row.emp || {};
        if (m.active === false) return;
        out.push({ id: row.id, name: m.name || '', branch: m.branch || '' });
      });
    } else {
      var seen = {};
      (state.attRecent || []).concat(state.att || []).forEach(function (r) {
        var m = r.att || {};
        if (!m.employeeId || seen[m.employeeId]) return;
        seen[m.employeeId] = 1;
        out.push({ id: m.employeeId, name: r.name || m.employeeId, branch: m.branch || '' });
      });
    }
    return out.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }

  /* قايمة الموظفين لحضور اليوم: من تاب الموظفين لو متاح، وإلا من سجلات الحضور نفسها */
  function attPeople(date) {
    var out = [];
    if (state.employees && state.employees.length) {
      state.employees.forEach(function (row) {
        var m = row.emp || {};
        if (!isEmployed(m, date)) return;
        out.push({ id: row.id, name: m.name || '', job: m.job || '', branch: m.branch || '', shift: m.shift || '' });
      });
    } else {
      var seen = {};
      (state.attRecent || []).concat(state.att || []).forEach(function (r) {
        var m = r.att || {};
        if (!m.employeeId || seen[m.employeeId]) return;
        seen[m.employeeId] = 1;
        out.push({ id: m.employeeId, name: r.name || m.employeeId, job: '', branch: m.branch || '', shift: m.shift || '' });
      });
    }
    if (state.attBranch) out = out.filter(function (p) { return p.branch === state.attBranch; });
    var q = (state.attQuery || '').trim();
    if (q) out = out.filter(function (p) { return (p.name + ' ' + p.job + ' ' + p.branch).indexOf(q) >= 0; });
    return out.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }

  function renderAttendance() {
    var mode = state.attMode || 'day';
    var date = state.attDate || todayISO();
    var edit = can('attendance', 'edit');
    var del = can('attendance', 'delete');
    var isToday = date === todayISO();

    var modeChips = '<div class="chips">' +
      '<button class="chip' + (mode === 'day' ? ' on' : '') + '" data-act="att-mode" data-m="day">يوم</button>' +
      '<button class="chip' + (mode === 'range' ? ' on' : '') + '" data-act="att-mode" data-m="range">مدى تاريخ</button>' +
      '</div>';

    var pickers;
    if (mode === 'day') {
      pickers = '<input type="date" data-act="att-date" value="' + esc(date) + '" aria-label="التاريخ">' +
        '<button class="btn' + (isToday ? ' primary' : '') + '" data-act="att-today">النهاردة</button>';
    } else {
      pickers = '<input type="date" data-act="att-from" value="' + esc(state.attFrom || daysAgo(6)) + '" aria-label="من">' +
        '<span class="tiny muted">لـ</span>' +
        '<input type="date" data-act="att-to" value="' + esc(state.attTo || todayISO()) + '" aria-label="إلى">' +
        '<button class="btn" data-act="att-week">آخر ٧ أيام</button>' +
        '<button class="btn" data-act="att-month">الشهر ده</button>';
    }

    var title = mode === 'day'
      ? 'الحضور — ' + dayName(date) + ' ' + fmtDate(date)
      : 'الحضور — من ' + fmtDate(state.attFrom || daysAgo(6)) + ' لـ ' + fmtDate(state.attTo || todayISO());

    var sub = mode === 'day'
      ? 'دوس على الحالة مرة واحدة وخلاص — بتتحفظ على طول.'
      : 'عرض كل سجلات الحضور في المدى ده — والتعديل من زرار «تعديل» على السطر.';

    var head = '<div class="page-head">' +
        '<div><h1>' + esc(title) + '</h1><div class="sub">' + esc(sub) + '</div></div>' +
        '<div class="toolbar">' + pickers + (edit ? '<button class="btn" data-act="att-new">+ تسجيل حضور يدوي</button>' : '') + '</div>' +
      '</div>';

    var filterCard = '<div class="card">' +
        '<div class="filters" style="padding-bottom:4px">' + modeChips +
          '<input type="search" data-act="att-q" placeholder="دور على موظف" value="' + esc(state.attQuery || '') + '">' +
        '</div>' +
        '<div class="filters" style="padding-top:0">' +
          '<div class="chips">' +
            '<button class="chip' + (state.attBranch ? '' : ' on') + '" data-act="att-branch" data-b="">كل الفروع</button>' +
            (state.branches || []).map(function (b) {
              return '<button class="chip' + (state.attBranch === b ? ' on' : '') + '" data-act="att-branch" data-b="' + esc(b) + '">' + esc(b) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>';

    if (mode === 'range') return head + filterCard + attRangeView(edit, del);

    /* ---- يوم واحد: كارت لكل موظف بضغطة ---- */
    var people = attPeople(date);
    var counts = { present: 0, absent: 0, leave: 0, exempt: 0, none: 0 };
    people.forEach(function (p) {
      var rows = attRowsFor(p.id, date);
      var st = rows.length ? ((rows[0].att || {}).status || 'present') : 'none';
      counts[st] = (counts[st] || 0) + 1;
    });

    var groups = [];
    people.forEach(function (p) {
      var key = p.branch || 'بدون فرع';
      var g = groups.filter(function (x) { return x.branch === key; })[0];
      if (!g) { g = { branch: key, list: [] }; groups.push(g); }
      g.list.push(p);
    });

    var cards = groups.map(function (g) {
      var gCounts = { present: 0, absent: 0, leave: 0, exempt: 0, none: 0 };
      g.list.forEach(function (p) {
        var rows = attRowsFor(p.id, date);
        var st = rows.length ? ((rows[0].att || {}).status || 'present') : 'none';
        gCounts[st] = (gCounts[st] || 0) + 1;
      });
      var line = [['present', 'حاضر'], ['absent', 'غياب'], ['leave', 'إجازة'], ['exempt', 'معفى'], ['none', 'لسه']]
        .filter(function (k) { return gCounts[k[0]]; })
        .map(function (k) { return gCounts[k[0]] + ' ' + k[1]; }).join(' · ');
      return '<div class="br-head"><b>' + esc(g.branch) + '</b><span class="br-count">' + g.list.length + ' موظف · ' + esc(line) + '</span></div>' +
        g.list.map(function (p) { return attCard(p, date, edit, del); }).join('');
    }).join('');

    var sum = '<div class="att-sum">' +
      '<div class="s-present">حاضر<b class="num">' + counts.present + '</b></div>' +
      '<div class="s-absent">غياب<b class="num">' + counts.absent + '</b></div>' +
      '<div class="s-leave">إجازة<b class="num">' + counts.leave + '</b></div>' +
      '<div class="s-exempt">معفى<b class="num">' + counts.exempt + '</b></div>' +
      '<div class="s-none">لسه<b class="num">' + counts.none + '</b></div>' +
    '</div>';

    return head + filterCard.replace('</div></div>' , '</div>' + sum + '</div>') +
      (state.att === null
        ? '<div class="card empty mt">بيحمّل…</div>'
        : (people.length
          ? '<div class="att-list">' + cards + '</div>'
          : '<div class="card empty mt"><b>مفيش حد هنا</b>غيّر الفرع أو التاريخ، أو اتأكد إن الموظف متعيّن في اليوم ده</div>'));
  }

  /* ---- مدى تاريخ: كل السجلات ---- */
  function attRangeView(edit, del) {
    var q = (state.attQuery || '').trim();
    var list = (state.att || []).filter(function (r) {
      var m = r.att || {};
      if (state.attBranch && m.branch !== state.attBranch) return false;
      if (q && ((r.name || '') + ' ' + (m.branch || '')).indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) {
      var da = (a.att || {}).date || '', db = (b.att || {}).date || '';
      if (da !== db) return db.localeCompare(da);
      return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
    });

    var counts = { present: 0, absent: 0, leave: 0, exempt: 0 };
    list.forEach(function (r) {
      var st = (r.att || {}).status || 'present';
      counts[st] = (counts[st] || 0) + 1;
    });
    var sum = '<div class="att-sum">' +
      '<div class="s-present">حاضر<b class="num">' + counts.present + '</b></div>' +
      '<div class="s-absent">غياب<b class="num">' + counts.absent + '</b></div>' +
      '<div class="s-leave">إجازة<b class="num">' + counts.leave + '</b></div>' +
      '<div class="s-exempt">معفى<b class="num">' + counts.exempt + '</b></div>' +
      '<div class="s-none">السجلات<b class="num">' + list.length + '</b></div>' +
    '</div>';

    var rows = list.map(function (r) {
      var m = r.att || {};
      return '<tr>' +
        '<td class="num" data-label="التاريخ">' + esc(fmtDate(m.date)) + '</td>' +
        '<td class="name" data-label="الموظف">' + esc(r.name || empName(m.employeeId)) + '</td>' +
        '<td data-label="الفرع">' + esc(m.branch || '—') + '</td>' +
        '<td data-label="الحالة">' + '<span class="tag ' + (m.status === 'present' ? 'ok' : (m.status === 'absent' ? 'bad' : 'mute')) + '">' + esc(ATT_AR[m.status] || m.status || '') + '</span></td>' +
        '<td class="num" data-label="الحضور">' + esc(m.arrival || '—') + '</td>' +
        '<td data-label="ملاحظة">' + esc(m.note || '—') + '</td>' +
        '<td>' + (edit ? '<button class="btn sm" data-act="att-edit" data-id="' + esc(r.id) + '">تعديل</button>' : '') + '</td>' +
        '</tr>';
    }).join('');

    return '<div class="card mt">' + sum + '</div>' +
      '<div class="card mt">' +
        '<div class="card-head"><h2>السجلات</h2><span class="count">' + list.length + ' سجل</span></div>' +
        (state.att === null
          ? '<div class="empty">بيحمّل…</div>'
          : (list.length
            ? '<div class="table-wrap cards"><table><thead><tr><th>التاريخ</th><th>الموظف</th><th>الفرع</th><th>الحالة</th><th>الحضور</th><th>ملاحظة</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
            : '<div class="empty"><b>مفيش سجلات في المدى ده</b>جرّب مدى أوسع أو غيّر الفرع</div>')) +
      '</div>';
  }

  function attCard(p, date, edit, del) {
    var rows = attRowsFor(p.id, date).slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    var day = rows.length ? ((rows[0].att || {}).status || '') : '';
    var btns = ATT_KEYS.map(function (k) {
      return '<button class="stbtn ' + ATT_CLS[k] + '" data-act="att-status" data-emp="' + esc(p.id) + '" data-s="' + k + '"' +
        ' aria-pressed="' + (day === k ? 'true' : 'false') + '"' + (edit ? '' : ' disabled') + '>' + ATT_AR[k] + '</button>';
    }).join('');

    var rowsHtml = rows.map(function (r) {
      var m = r.att || {};
      return '<div class="att-row">' +
        '<select data-act="att-row-branch" data-id="' + esc(r.id) + '"' + (edit ? '' : ' disabled') + '>' + branchOpts(m.branch || p.branch) + '</select>' +
        (m.status === 'present'
          ? '<input type="time" data-act="att-time" data-id="' + esc(r.id) + '" value="' + esc(m.arrival || '') + '"' + (edit ? '' : ' disabled') + '>'
          : '<span class="tiny muted">' + esc(ATT_AR[m.status] || '') + '</span>') +
        (m.note ? '<span class="tiny muted">' + esc(m.note) + '</span>' : '') +
        (del ? '<button class="btn sm ghost" data-act="att-del" data-id="' + esc(r.id) + '" title="مسح السجل">✕</button>' : '') +
        '</div>';
    }).join('');

    return '<div class="att-card">' +
      '<div class="att-head">' +
        '<div><div class="att-name">' + esc(p.name || '—') + '</div>' +
          '<div class="att-meta">' + [p.job, p.branch, p.shift].filter(Boolean).map(esc).join(' · ') + '</div></div>' +
        (rows.length > 1 ? '<span class="tag warn">' + rows.length + ' سجلات</span>' : '') +
      '</div>' +
      '<div class="stbtns">' + btns + '</div>' +
      (rowsHtml || '<div class="tiny muted" style="margin-top:8px">لسه ما اتسجلش</div>') +
      '</div>';
  }

  function saveAttStatus(empId, status) {
    var date = state.attDate || todayISO();
    var row = attRowsFor(empId, date)[0];
    var p = (state.employees || []).filter(function (e) { return e.id === empId; })[0];
    var pm = (p && p.emp) || {};
    var body = (row && String(row.id).indexOf('tmp-') !== 0)
      ? {
          id: row.id, employeeId: empId, date: date, status: status,
          arrival: (row.att || {}).arrival || '', branch: (row.att || {}).branch || pm.branch || '',
          note: (row.att || {}).note || '', share: (row.att || {}).share || 100,
          shift: (row.att || {}).shift || '', customStart: (row.att || {}).customStart || ''
        }
      : {
          id: '', employeeId: empId, date: date, status: status, arrival: '',
          branch: pm.branch || (state.branches || [])[0] || '', note: '', share: 100, shift: '', customStart: ''
        };
    if (!body.branch) { setMsg('الموظف ده من غير فرع — حدد فرعه من تاب الموظفين الأول', true); return; }

    /* تحديث فوري في الشاشة، والسيرفر يأكد بعدها */
    if (row) row.att.status = status;
    else {
      state.att = state.att || [];
      state.att.push({ id: 'tmp-' + empId, att: body, name: (p && pm.name) || empName(empId) });
    }
    render();
    rpc('owner_attendance_save', { p_session: state.token, p_att: body })
      .then(function () { return loadAtt(true); })
      .catch(function (e) {
        handleErr(e, 'مش قادر أحفظ الحضور — جرب تاني');
        loadAtt(true);
      });
  }

  function saveAttField(rowId, patch) {
    var row = (state.att || []).filter(function (r) { return r.id === rowId; })[0];
    if (!row) return;
    var m = row.att || {};
    var body = {
      id: rowId, employeeId: m.employeeId, date: m.date, status: m.status,
      arrival: patch.arrival != null ? patch.arrival : (m.arrival || ''),
      branch: patch.branch != null ? patch.branch : (m.branch || ''),
      note: m.note || '', share: m.share || 100, shift: m.shift || '', customStart: m.customStart || ''
    };
    rpc('owner_attendance_save', { p_session: state.token, p_att: body })
      .then(function () { toast('اتحفظ'); return loadAtt(true); })
      .catch(function (e) { handleErr(e, 'مش قادر أحفظ التعديل'); loadAtt(true); });
  }

  function delAtt(rowId) {
    if (!rowId) return;
    if (!window.confirm('تحذف سجل الحضور ده؟')) return;
    rpc('owner_attendance_delete', { p_session: state.token, p_id: rowId })
      .then(function () { state.msg = 'اتمسح'; return loadAtt(true); })
      .catch(function (e) { handleErr(e, 'مش قادر أحذف — جرب تاني'); });
  }

  /* ================= الحركات ================= */
  function renderTx() {
    var all = state.tx || [];
    var list = all.filter(function (t) { return !state.txType || (t.tx || {}).type === state.txType; });
    var total = list.reduce(function (a, t) { return a + (Number((t.tx || {}).amount) || 0); }, 0);

    var rowsHtml = list.map(function (t) {
      var m = t.tx || {};
      return '<tr>' +
        '<td class="num" data-label="التاريخ">' + esc(fmtDate(m.date)) + '</td>' +
        '<td class="name" data-label="الموظف">' + esc(t.name || empName(m.employeeId)) + '</td>' +
        '<td data-label="النوع">' + esc(TX_AR[m.type] || m.type || '') + '</td>' +
        '<td class="num" data-label="المبلغ">' + money(m.amount) + '</td>' +
        '<td data-label="الفرع">' + esc(m.branch || '—') + '</td>' +
        '<td data-label="ملاحظة">' + esc(m.note || '—') + '</td>' +
        '<td>' + (can('transactions', 'edit') ? '<button class="btn sm" data-act="tx-edit" data-tx="' + esc(t.id) + '">تعديل</button>' : '') + '</td>' +
        '</tr>';
    }).join('');

    return '<div class="page-head">' +
        '<div><h1>الحركات</h1><div class="sub">سلف · مكافآت · إضافي · جزاء · دفعات مرتب — شهر ' + esc(state.txMonth) + '</div></div>' +
        '<div class="toolbar">' + (can('transactions', 'edit') ? '<button class="btn primary" data-act="tx-new">+ حركة جديدة</button>' : '') + '</div>' +
      '</div>' +
      '<div class="card"><div class="filters">' +
        '<input type="month" data-act="tx-month" value="' + esc(state.txMonth) + '">' +
        '<div class="chips">' +
          '<button class="chip' + (state.txType ? '' : ' on') + '" data-act="tx-type" data-t="">الكل</button>' +
          TX_KEYS.map(function (k) {
            return '<button class="chip' + (state.txType === k ? ' on' : '') + '" data-act="tx-type" data-t="' + k + '">' + TX_AR[k] + '</button>';
          }).join('') +
        '</div>' +
      '</div></div>' +
      '<div class="card mt">' +
        '<div class="card-head"><h2>حركات الشهر</h2><span class="count">' + list.length + ' حركة · إجمالي ' + money(total) + '</span></div>' +
        (state.tx === null
          ? '<div class="empty">بيحمّل…</div>'
          : (list.length
            ? '<div class="table-wrap cards"><table><thead><tr><th>التاريخ</th><th>الموظف</th><th>النوع</th><th>المبلغ</th><th>الفرع</th><th>ملاحظة</th><th></th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
            : '<div class="empty"><b>مفيش حركات في الشهر ده</b>اضغط «+ حركة جديدة» تسجل سلفة أو مكافأة</div>')) +
      '</div>';
  }

  function txSheet(id) {
    var row = id ? (state.tx || []).filter(function (t) { return t.id === id; })[0] : null;
    var m = (row && row.tx) || {};
    var isNew = !id;
    var emps = (state.employees || []).slice().sort(function (a, b) { return String((a.emp || {}).name || '').localeCompare(String((b.emp || {}).name || ''), 'ar'); });
    var body =
      '<div class="form-grid">' +
        '<label class="fld wide"><span>الموظف</span><select id="txEmp">' +
          emps.map(function (e) {
            return '<option value="' + esc(e.id) + '"' + (m.employeeId === e.id ? ' selected' : '') + '>' + esc(e.name || '') + (e.branch ? ' — ' + esc(e.branch) : '') + '</option>';
          }).join('') +
        '</select></label>' +
        '<label class="fld"><span>النوع</span><select id="txT">' +
          TX_KEYS.map(function (k) { return '<option value="' + k + '"' + (m.type === k ? ' selected' : '') + '>' + TX_AR[k] + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="fld"><span>المبلغ</span><input id="txAmt" type="number" step="0.01" inputmode="decimal" value="' + esc(m.amount != null ? m.amount : '') + '"></label>' +
        '<label class="fld"><span>التاريخ</span><input id="txDate" type="date" value="' + esc(String(m.date || todayISO()).slice(0, 10)) + '"></label>' +
        '<label class="fld"><span>الفرع</span><select id="txBr">' + branchOpts(m.branch || '', '— بدون فرع —') + '</select></label>' +
        '<label class="fld wide"><span>ملاحظة</span><input id="txNote" value="' + esc(m.note || '') + '"></label>' +
      '</div>';
    var foot = '<button class="btn primary" data-act="tx-save">حفظ</button>' +
      '<button class="btn" data-close="1">إلغاء</button>' +
      (isNew ? '' : '<button class="btn danger" data-act="tx-del" data-tx="' + esc(id) + '">حذف</button>');
    sheetOpen(isNew ? 'حركة جديدة' : 'تعديل حركة', body, foot);
    state.txForm = { id: id || '' };
  }

  function saveTx() {
    var id = (state.txForm || {}).id || '';
    var body = {
      id: id || '',
      employeeId: $('txEmp').value,
      type: $('txT').value,
      amount: $('txAmt').value,
      date: $('txDate').value,
      branch: $('txBr').value,
      note: ($('txNote').value || '').trim()
    };
    if (!body.amount || Number(body.amount) <= 0) { setMsg('اكتب مبلغ أكبر من صفر', true); return; }
    if (!body.date) { setMsg('اختار التاريخ', true); return; }
    var btn = document.querySelector('[data-act="tx-save"]');
    if (btn) btn.disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_transaction_save', { p_session: state.token, p_tx: body })
      .then(function () { state.txForm = null; $('sheetRoot').innerHTML = ''; state.msg = 'اتحفظت'; return loadTx(); })
      .catch(function (e) { if (btn) btn.disabled = false; handleErr(e, 'مش قادر أحفظ — جرب تاني'); });
  }

  function delTx(id) {
    if (!id) return;
    if (!window.confirm('تحذف الحركة دي؟')) return;
    setMsg('بيحذف…');
    rpc('owner_transaction_delete', { p_session: state.token, p_id: id })
      .then(function () { state.txForm = null; $('sheetRoot').innerHTML = ''; state.msg = 'اتمسحت'; return loadTx(); })
      .catch(function (e) { handleErr(e, 'مش قادر أحذف — جرب تاني'); });
  }

  /* ================= حضور يدوي (فورم) ================= */
  function attSheet(id) {
    var row = id ? (state.att || []).filter(function (r) { return r.id === id; })[0] : null;
    var m = (row && row.att) || {};
    var isNew = !id;
    var emps = peopleList();
    if (!emps.length) {
      sheetOpen('تسجيل حضور', '<div class="empty"><b>مفيش موظفين متاحين</b>محتاج صلاحية «الموظفين» عشان تختار موظف من القايمة.</div>', '<button class="btn" data-close="1">إغلاق</button>');
      return;
    }
    var body =
      '<div class="form-grid">' +
        '<label class="fld wide"><span>الموظف</span><select id="atEmp">' +
          emps.map(function (e) {
            var em = e.emp || {};
            return '<option value="' + esc(e.id) + '"' + (m.employeeId === e.id ? ' selected' : '') + '>' + esc(em.name || '') + (em.branch ? ' — ' + esc(em.branch) : '') + '</option>';
          }).join('') +
        '</select></label>' +
        '<label class="fld"><span>التاريخ</span><input id="atDate" type="date" value="' + esc(String(m.date || state.attDate || todayISO()).slice(0, 10)) + '"></label>' +
        '<label class="fld"><span>الحالة</span><select id="atStatus">' +
          ATT_KEYS.map(function (k) { return '<option value="' + k + '"' + (m.status === k ? ' selected' : '') + '>' + ATT_AR[k] + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="fld"><span>وقت الحضور</span><input id="atArr" type="time" value="' + esc(m.arrival || '') + '"></label>' +
        '<label class="fld"><span>الفرع</span><select id="atBr2">' + branchOpts(m.branch || '', '— بدون فرع —') + '</select></label>' +
        '<label class="fld wide"><span>ملاحظة</span><input id="atNote" value="' + esc(m.note || '') + '"></label>' +
      '</div>';
    var foot = '<button class="btn primary" data-act="att-save">حفظ</button>' +
      '<button class="btn" data-close="1">إلغاء</button>' +
      (isNew ? '' : '<button class="btn danger" data-act="att-del" data-id="' + esc(id) + '">حذف</button>');
    sheetOpen(isNew ? 'تسجيل حضور' : 'تعديل حضور', body, foot);
    state.attForm = { id: id || '' };
  }

  function saveAttManual() {
    var id = (state.attForm || {}).id || '';
    var row = id ? (state.att || []).filter(function (r) { return r.id === id; })[0] : null;
    var m = (row && row.att) || {};
    var body = {
      id: id || '',
      employeeId: $('atEmp').value,
      date: $('atDate').value,
      status: $('atStatus').value,
      arrival: $('atArr').value || '',
      branch: $('atBr2').value,
      note: ($('atNote').value || '').trim(),
      share: 100,
      shift: m.shift || '',
      customStart: m.customStart || ''
    };
    if (!body.date) { setMsg('اختار التاريخ', true); return; }
    var btn = document.querySelector('[data-act="att-save"]');
    if (btn) btn.disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_attendance_save', { p_session: state.token, p_att: body })
      .then(function () {
        state.attForm = null; $('sheetRoot').innerHTML = ''; state.msg = 'اتحفظ';
        if (state.attDate !== body.date) state.attDate = body.date;
        return loadAtt(true);
      })
      .catch(function (e) { if (btn) btn.disabled = false; handleErr(e, 'مش قادر أحفظ — جرب تاني'); });
  }

  /* ================= التقارير (عرض فقط) ================= */
  function renderReport(key) {
    var p = state.payload || {};
    var reports = p.reports || [];
    var rep = reports.filter(function (r) { return r.key === key; })[0];
    if (!rep) {
      return '<div class="page-head"><div><h1>' + esc(reportTitle(key)) + '</h1></div></div>' +
        '<div class="card empty"><b>التقرير مش متاح</b>مفيش بيانات للتقرير ده — يمكن البرنامج على الكمبيوتر لسه ما رفعش، أو الحساب مش مسموح له.</div>';
    }
    var blocks = (rep.branches || []).map(function (blk) {
      var cols = blk.columns || [];
      var head = '<tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>';
      var bodyRows = (blk.rows || []).map(function (row) {
        return '<tr>' + row.map(function (cell, i) {
          return '<td data-label="' + esc(cols[i] || '') + '"' + (i === 0 ? ' class="name"' : ' class="num"') + '>' + esc(cell == null ? '' : cell) + '</td>';
        }).join('') + '</tr>';
      }).join('');
      var totals = (blk.totals && blk.totals.length)
        ? '<tr class="total">' + blk.totals.map(function (cell, i) {
            return '<td data-label="' + esc(cols[i] || '') + '">' + esc(cell == null ? '' : cell) + '</td>';
          }).join('') + '</tr>'
        : '';
      return '<div class="card mt">' +
        '<div class="card-head"><h2>' + esc(blk.branch || 'الإجمالي') + '</h2><span class="count">' + (blk.rows || []).length + ' سطر</span></div>' +
        ((blk.rows || []).length
          ? '<div class="table-wrap cards"><table><thead>' + head + '</thead><tbody>' + bodyRows + totals + '</tbody></table></div>'
          : '<div class="empty">مفيش سطور في الفرع ده</div>') +
        '</div>';
    }).join('');

    return '<div class="page-head">' +
        '<div><h1>' + esc(rep.title || reportTitle(key)) + '</h1>' +
          '<div class="sub">عرض فقط — التعديل من تابات الموظفين / الحضور / الحركات أو من البرنامج.</div></div>' +
      '</div>' +
      (blocks || '<div class="card empty"><b>مفيش صفوف</b>مفيش بيانات في التقرير ده الشهر ده</div>');
  }
  function reportTitle(key) {
    var m = { payroll: 'كشف المرتبات', receipts: 'كشف الاستلام', batches: 'الدفعات' };
    return m[key] || key;
  }

  /* ================= الإعدادات (نسخ احتياطية + الحساب) ================= */
  function renderSettings() {
    var bk = state.backups;
    var rowsHtml = (bk || []).map(function (b) {
      return '<tr>' +
        '<td data-label="التاريخ">' + esc(fmtWhen(b.created_at)) + '</td>' +
        '<td data-label="الوصف">' + esc(b.label || '—') + '</td>' +
        '<td class="num" data-label="الموظفين">' + (b.employees == null ? '—' : b.employees) + '</td>' +
        '<td class="num" data-label="الإصدار">' + (b.revision == null ? '—' : b.revision) + '</td>' +
        '<td>' + (can('backups', 'edit')
          ? '<button class="btn sm" data-act="bk-restore" data-id="' + esc(b.id) + '">رجّع النسخة دي</button>'
          : '') + '</td>' +
        '</tr>';
    }).join('');

    var me = state.me || {};
    var myPerms = TABS.filter(function (t) { return can(t[0], 'view'); }).map(function (t) {
      var l = lvl(t[0]);
      return t[1] + ' — ' + (LVL_AR[Object.keys(LVL).filter(function (k) { return LVL[k] === l; })[0]] || 'عرض بس');
    });

    return '<div class="page-head">' +
        '<div><h1>الإعدادات</h1><div class="sub">النسخ الاحتياطية وحسابك</div></div>' +
        '<div class="toolbar">' + (can('backups', 'edit') ? '<button class="btn primary" data-act="bk-new">+ نسخة دلوقتي</button>' : '') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><h2>النسخ الاحتياطية</h2><span class="count">' + (bk ? bk.length : 0) + ' نسخة</span></div>' +
        (bk === null
          ? '<div class="empty">بيحمّل…</div>'
          : (bk.length
            ? '<div class="table-wrap cards"><table><thead><tr><th>التاريخ</th><th>الوصف</th><th>الموظفين</th><th>الإصدار</th><th></th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
            : '<div class="empty"><b>مفيش نسخ لسه</b>اعمل نسخة قبل أي تعديل كبير</div>')) +
      '</div>' +
      '<div class="card mt">' +
        '<div class="card-head"><h2>حسابك</h2></div>' +
        '<div class="card-pad">' +
          '<div class="tiny muted">المستخدم</div><div style="font-weight:700;margin-bottom:8px">' + esc(me.username || '—') + ' · ' + esc(ROLE_AR[me.role] || me.role || '') + '</div>' +
          '<div class="tiny muted">الفروع المسموحة</div><div style="margin-bottom:8px">' + esc((state.branches || []).length ? state.branches.join('، ') : 'كل الفروع') + '</div>' +
          '<div class="tiny muted">صلاحياتك</div><div class="tiny">' + esc(myPerms.join(' · ') || '—') + '</div>' +
        '</div>' +
      '</div>';
  }

  function doBackup() {
    setMsg('بيعمل نسخة…');
    rpc('owner_backup', { p_session: state.token, p_note: 'نسخة من شاشة الإدارة' })
      .then(function () { state.msg = 'اتعملت نسخة'; return load(); })
      .catch(function (e) { handleErr(e, 'مش قادر أعمل نسخة — جرب تاني'); });
  }

  function doRestore(id) {
    if (!id) return;
    if (!window.confirm('ترجّع البيانات لنسخة #' + id + '؟ اللي موجود دلوقتي بيتحفظ كنسخة قبله.')) return;
    setMsg('بيرجّع…');
    rpc('owner_restore', { p_session: state.token, p_backup_id: Number(id) })
      .then(function () { state.msg = 'رجعت النسخة'; state.att = null; state.tx = null; return load(); })
      .catch(function (e) { handleErr(e, 'مش قادر أرجّع — جرب تاني'); });
  }

  /* ================= اليوزرات ================= */
  function rolePerms(role) {
    if (role === 'owner') {
      return { employees: 'delete', attendance: 'delete', transactions: 'delete', payroll: 'view', receipts: 'delete', batches: 'delete', settings: 'delete', managers: 'delete' };
    }
    if (role === 'entry') return { attendance: 'edit' };
    return { employees: 'view', attendance: 'view', transactions: 'view', payroll: 'view', receipts: 'view', batches: 'view', settings: 'view', managers: 'view' };
  }
  function permKey(tab) { return TAB_PERM[tab] || tab; }

  function renderUsers() {
    if (!can('managers', 'view')) {
      return '<div class="page-head"><div><h1>اليوزرات</h1></div></div>' +
        '<div class="card empty"><b>مفيش صلاحية</b>كلم المالك يفعّل تاب اليوزرات لحسابك.</div>';
    }
    var rows = state.rows;
    var rowsHtml = (rows || []).map(function (r) {
      var nb = (r.branches || []).length ? r.branches.join('، ') : 'كل الفروع';
      var pm = r.perms || {};
      var canEdit = TABS.filter(function (t) { return pm[permKey(t[0])] === 'edit' || pm[permKey(t[0])] === 'delete'; }).map(function (t) { return t[1]; });
      return '<tr>' +
        '<td class="name" data-label="المستخدم">' + esc(r.username) +
          (r.has_password ? '' : '<div class="tiny muted">من غير باسورد</div>') + '</td>' +
        '<td data-label="الاسم">' + esc(r.display_name || '—') + '</td>' +
        '<td data-label="الدور">' + esc(ROLE_AR[r.role] || r.role || '') + '</td>' +
        '<td data-label="الفروع">' + esc(nb) + '</td>' +
        '<td data-label="يقدر يعدل">' + esc(canEdit.length ? canEdit.join('، ') : 'عرض فقط') + '</td>' +
        '<td data-label="الحالة">' + (r.active ? '<span class="tag ok">شغّال</span>' : '<span class="tag bad">موقوف</span>') + '</td>' +
        '<td data-label="آخر دخول">' + (r.last_login_at ? esc(new Date(r.last_login_at).toLocaleDateString('ar-EG')) : '—') + '</td>' +
        '<td>' + (can('managers', 'edit') ? '<button class="btn sm" data-act="user-edit" data-u="' + esc(r.username) + '">تعديل</button>' : '') + '</td>' +
        '</tr>';
    }).join('');

    return '<div class="page-head">' +
        '<div><h1>اليوزرات</h1><div class="sub">' + (rows ? rows.length : 0) + ' يوزر — كل واحد بتشوف إيه وتعدل إيه</div></div>' +
        '<div class="toolbar">' + (can('managers', 'edit') ? '<button class="btn primary" data-act="user-new">+ يوزر جديد</button>' : '') + '</div>' +
      '</div>' +
      '<div class="card">' +
        (state.rows === null
          ? '<div class="empty">بيحمّل…</div>'
          : (rows.length
            ? '<div class="table-wrap cards"><table><thead><tr><th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الفروع</th><th>يقدر يعدل</th><th>الحالة</th><th>آخر دخول</th><th></th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
            : '<div class="empty"><b>مفيش يوزرات</b>اضغط «+ يوزر جديد»</div>')) +
      '</div>';
  }

  function userSheet(username) {
    var row = username ? (state.rows || []).filter(function (r) { return r.username === username; })[0] : null;
    var isNew = !row;
    var u = row || { username: '', display_name: '', role: 'viewer', branches: [], perms: rolePerms('viewer'), active: true };
    var pm = u.perms || rolePerms(u.role || 'viewer');
    var body =
      '<div class="form-grid">' +
        '<label class="fld"><span>اسم المستخدم</span><input id="oU" autocapitalize="none" spellcheck="false" value="' + esc(u.username) + '"' + (isNew ? '' : ' readonly') + '></label>' +
        '<label class="fld"><span>الاسم الظاهر</span><input id="oD" value="' + esc(u.display_name || '') + '"></label>' +
        '<label class="fld"><span>كلمة السر' + (isNew ? '' : ' (سيبها فاضية لو مش هتغيرها)') + '</span><input id="oP" type="text" autocomplete="new-password" value=""></label>' +
        '<label class="fld"><span>الدور</span><select id="oR">' +
          ['viewer', 'entry', 'owner'].map(function (k) { return '<option value="' + k + '"' + (u.role === k ? ' selected' : '') + '>' + ROLE_AR[k] + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="check wide"><input type="checkbox" id="oA"' + (u.active === false ? '' : ' checked') + '> مفعّل (يقدر يدخل)</label>' +
      '</div>' +
      '<div class="fld"><span>الفروع المسموحة — من غير اختيار = كل الفروع</span><div class="chips">' +
        (state.branches || []).map(function (b) {
          var on = (u.branches || []).indexOf(b) >= 0;
          return '<label class="chip' + (on ? ' on' : '') + '"><input type="checkbox" class="oB" value="' + esc(b) + '"' + (on ? ' checked' : '') + '>' + esc(b) + '</label>';
        }).join('') +
      '</div></div>' +
      '<div class="fld"><span>صلاحيات التابات</span><div class="perm-grid">' +
        TABS.map(function (t) {
          var cur = pm[permKey(t[0])] || 'none';
          return '<div class="perm-row"><span>' + esc(t[1]) + '</span><select class="permSel" data-tabkey="' + esc(permKey(t[0])) + '">' +
            Object.keys(LVL_AR).map(function (k) {
              return '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + LVL_AR[k] + '</option>';
            }).join('') + '</select></div>';
        }).join('') +
      '</div></div>';
    var foot = '<button class="btn primary" data-act="user-save">حفظ</button>' +
      '<button class="btn" data-close="1">إلغاء</button>' +
      (isNew ? '' : '<button class="btn danger" data-act="user-del" data-u="' + esc(u.username) + '">حذف</button>');
    sheetOpen(isNew ? 'يوزر جديد' : 'تعديل: ' + u.username, body, foot);
    state.form = { username: u.username || '' };
  }

  function collectPerms() {
    var out = {};
    document.querySelectorAll('.permSel').forEach(function (sel) { out[sel.getAttribute('data-tabkey')] = sel.value; });
    return out;
  }
  function pick(sel) {
    return Array.prototype.map.call(document.querySelectorAll(sel + ':checked'), function (i) { return i.value; });
  }

  function saveUser() {
    var f = state.form || {};
    var u = (f.username || ($('oU').value || '')).trim().toLowerCase();
    if (!u) { setMsg('اكتب اسم المستخدم', true); return; }
    var btn = document.querySelector('[data-act="user-save"]');
    if (btn) btn.disabled = true;
    setMsg('بيحفظ…');
    rpc('owner_manager_upsert', {
      p_session: state.token, p_username: u,
      p_password: $('oP').value || null,
      p_display_name: ($('oD').value || '').trim(),
      p_branches: pick('.oB'), p_reports: [],
      p_active: $('oA').checked, p_role: $('oR').value,
      p_perms: collectPerms()
    }).then(function () { state.form = null; $('sheetRoot').innerHTML = ''; state.msg = ''; return load(); })
      .catch(function (e) {
        if (btn) btn.disabled = false;
        var c = String(e.code || '');
        if (c.indexOf('password_required') >= 0) { setMsg('لازم تحط كلمة سر لليوزر الجديد', true); return; }
        if (c.indexOf('bad_username') >= 0) { setMsg('اسم المستخدم: 3 حروف على الأقل، حروف إنجليزي صغيرة وأرقام و . _ -', true); return; }
        handleErr(e, 'مش قادر أحفظ — جرب تاني');
      });
  }

  function delUser(username) {
    if (!username) return;
    if (!window.confirm('تحذف اليوزر "' + username + '"؟ مش هيقدر يدخل تاني.')) return;
    setMsg('بيحذف…');
    rpc('owner_manager_delete', { p_session: state.token, p_username: username })
      .then(function () { state.form = null; $('sheetRoot').innerHTML = ''; state.msg = ''; return load(); })
      .catch(function (e) {
        var c = String(e.code || '');
        if (c.indexOf('cannot_delete_self') >= 0) { setMsg('مش تقدر تحذف حسابك أنت', true); return; }
        handleErr(e, 'مش قادر أحذف — جرب تاني');
      });
  }

  /* ================= الأحداث ================= */
  function bind() {
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!el) return;
      var act = el.getAttribute('data-act');
      var d = function (k) { return el.getAttribute(k); };

      if (act === 'tab') {
        state.tab = d('data-tab'); state.msg = ''; setMsg('');
        if (state.tab === 'attendance' && state.att === null) { render(); loadAtt(); return; }
        if (state.tab === 'transactions' && state.tx === null) { render(); loadTx(); return; }
        render(); return;
      }
      if (act === 'emp-new') { empSheet(null); return; }
      if (act === 'emp-edit') { empSheet(d('data-emp')); return; }
      if (act === 'emp-save') { saveEmp(); return; }
      if (act === 'emp-del') { delEmp(d('data-emp')); return; }

      if (act === 'att-status') { saveAttStatus(d('data-emp'), d('data-s')); return; }
      if (act === 'att-new') { attSheet(null); return; }
      if (act === 'att-del') { delAtt(d('data-id')); return; }
      if (act === 'att-save') { saveAttManual(); return; }
      if (act === 'att-branch') { state.attBranch = d('data-b') || ''; render(); return; }
      if (act === 'att-mode') {
        var m2 = d('data-m') || 'day';
        if (m2 !== state.attMode) {
          state.attMode = m2;
          if (m2 === 'range') { state.attFrom = state.attFrom || daysAgo(6); state.attTo = state.attTo || todayISO(); }
          state.att = null; render(); loadAtt();
        }
        return;
      }
      if (act === 'att-today') { state.attDate = todayISO(); state.att = null; render(); loadAtt(); return; }
      if (act === 'att-week') { state.attFrom = daysAgo(6); state.attTo = todayISO(); state.att = null; render(); loadAtt(); return; }
      if (act === 'att-month') {
        var d0 = new Date();
        state.attFrom = d0.getFullYear() + '-' + pad2(d0.getMonth() + 1) + '-01';
        state.attTo = todayISO(); state.att = null; render(); loadAtt(); return;
      }
      if (act === 'att-edit') { attSheet(d('data-id')); return; }

      if (act === 'tx-new') { txSheet(null); return; }
      if (act === 'tx-edit') { txSheet(d('data-tx')); return; }
      if (act === 'tx-save') { saveTx(); return; }
      if (act === 'tx-del') { delTx(d('data-tx')); return; }
      if (act === 'tx-type') { state.txType = d('data-t') || ''; render(); return; }

      if (act === 'bk-new') { doBackup(); return; }
      if (act === 'bk-restore') { doRestore(d('data-id')); return; }

      if (act === 'user-new') { userSheet(null); return; }
      if (act === 'user-edit') { userSheet(d('data-u')); return; }
      if (act === 'user-save') { saveUser(); return; }
      if (act === 'user-del') { delUser(d('data-u')); return; }
    });

    document.addEventListener('change', function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) return;
      var act = t.getAttribute('data-act');
      if (act === 'emp-branch') { state.empBranch = t.value; render(); return; }
      if (act === 'emp-show') { state.empShow = t.value; render(); return; }
      if (act === 'att-date') { state.attDate = t.value || todayISO(); state.att = null; render(); loadAtt(); return; }
      if (act === 'att-from') { state.attFrom = t.value; state.att = null; render(); loadAtt(); return; }
      if (act === 'att-to') { state.attTo = t.value; state.att = null; render(); loadAtt(); return; }
      if (act === 'att-row-branch') { saveAttField(t.getAttribute('data-id'), { branch: t.value }); return; }
      if (act === 'att-time') { saveAttField(t.getAttribute('data-id'), { arrival: t.value }); return; }
      if (act === 'tx-month') { state.txMonth = t.value || thisMonth(); loadTx(); return; }
      if (t.id === 'oR') {
        var preset = rolePerms(t.value);
        document.querySelectorAll('.permSel').forEach(function (sel) {
          var k = sel.getAttribute('data-tabkey');
          sel.value = preset[k] || 'none';
        });
        return;
      }
      if (t.classList && t.classList.contains('oB')) {
        var lab = t.closest('.chip');
        if (lab) lab.classList.toggle('on', t.checked);
        return;
      }
    });

    document.addEventListener('input', function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) return;
      var act = t.getAttribute('data-act');
      if (act !== 'emp-q' && act !== 'att-q') return;
      if (act === 'emp-q') state.empQuery = t.value;
      if (act === 'att-q') state.attQuery = t.value;
      var v = t.value;
      render();
      var q = document.querySelector('[data-act="' + act + '"]');
      if (q) { q.focus(); q.value = v; try { q.setSelectionRange(v.length, v.length); } catch (e) {} }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && document.querySelector('.sheet-overlay')) closeSheet();
    });
  }

  /* ================= التشغيل ================= */
  bind();
  initLogin();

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
