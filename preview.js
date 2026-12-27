/* معاينة الشكل بس — بيانات وهمية، مفيش أي اتصال بالسيرفر */
(function () {
  sessionStorage.setItem('maratbaty.owner.token', 'preview');
  window.MARATBATY_CONFIG = { SUPABASE_URL: 'https://preview.invalid', ANON_KEY: 'preview' };
  var BR = ['كافيه', 'اداب', 'بيطري', 'تمريض', 'ملاعب', 'الشركة'];
  var NAMES = ['عبدالباقي محمد', 'مريم سعيد', 'محمد اشرف', 'حسن علي', 'سارة ابراهيم', 'كريم فتحي', 'نادية سمير', 'احمد جمال'];
  var emps = NAMES.map(function (n, i) {
    return {
      id: 'e' + i,
      name: n,
      job: ['ويتر', 'محاسب', 'شيف', 'مدير فرع'][i % 4],
      branch: BR[i % 6],
      wageType: i % 3 === 0 ? 'daily' : 'monthly',
      basic: i % 3 === 0 ? 0 : 6000 + i * 500,
      dailyRate: i % 3 === 0 ? 220 + i * 10 : 0,
      shift: i % 2 ? 'صباحي' : 'ليلي',
      phone: '0102000' + (1000 + i),
      hireDate: '2025-03-01',
      lastDay: i === 7 ? '2026-12-20' : '',
      active: i !== 6,
      notes: ''
    };
  });
  function pad(n) { return String(n).padStart(2, '0'); }
  var d = new Date();
  var today = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  var month = d.getFullYear() + '-' + pad(d.getMonth() + 1);

  var att = [
    { id: 'a1', employeeId: 'e0', name: NAMES[0], att: { employeeId: 'e0', date: today, status: 'present', arrival: '08:05', branch: 'كافيه', note: '', share: 100 } },
    { id: 'a2', employeeId: 'e1', name: NAMES[1], att: { employeeId: 'e1', date: today, status: 'present', arrival: '08:40', branch: 'اداب', note: '', share: 100 } },
    { id: 'a3', employeeId: 'e2', name: NAMES[2], att: { employeeId: 'e2', date: today, status: 'absent', arrival: '', branch: 'بيطري', note: '', share: 100 } },
    { id: 'a4', employeeId: 'e3', name: NAMES[3], att: { employeeId: 'e3', date: today, status: 'leave', arrival: '', branch: 'تمريض', note: 'إجازة سنوية', share: 100 } }
  ];

  var tx = [
    { id: 't1', name: NAMES[0], tx: { employeeId: 'e0', type: 'loan', amount: 500, date: today, branch: 'كافيه', note: 'سلفة نص الشهر' } },
    { id: 't2', name: NAMES[1], tx: { employeeId: 'e1', type: 'bonus', amount: 300, date: today, branch: 'اداب', note: 'مكافأة شغل' } },
    { id: 't3', name: NAMES[2], tx: { employeeId: 'e2', type: 'penalty', amount: 100, date: today, branch: 'بيطري', note: 'تأخير' } }
  ];

  var managers = [
    { username: 'kareem', display_name: 'كريم', role: 'owner', branches: [], perms: {}, active: true, has_password: true, last_login_at: new Date().toISOString() },
    { username: 'ahmed', display_name: 'أحمد', role: 'viewer', branches: ['كافيه', 'اداب'], perms: { employees: 'view', attendance: 'view', transactions: 'view', payroll: 'view', receipts: 'view', batches: 'view', settings: 'view', managers: 'none' }, active: true, has_password: true, last_login_at: new Date().toISOString() },
    { username: 'mohamed', display_name: 'محمد', role: 'entry', branches: [], perms: { attendance: 'edit' }, active: true, has_password: true, last_login_at: '' }
  ];

  var backups = [
    { id: 7, created_at: new Date().toISOString(), label: 'نسخة من شاشة الإدارة', employees: 8, revision: 42 },
    { id: 6, created_at: new Date(Date.now() - 86400000).toISOString(), label: 'نسخة قبل تعديل الموظفين', employees: 8, revision: 40 }
  ];

  var reports = [
    { key: 'payroll', title: 'كشف المرتبات', branches: [
      { branch: 'كافيه', columns: ['الموظف', 'أيام', 'مستحق', 'خصم', 'صافي'], rows: [[NAMES[0], '22', '5,200', '150', '5,050'], [NAMES[4], '20', '4,000', '0', '4,000']], totals: ['الإجمالي', '42', '9,200', '150', '9,050'] },
      { branch: 'اداب', columns: ['الموظف', 'أيام', 'مستحق', 'خصم', 'صافي'], rows: [[NAMES[1], '24', '6,000', '300', '5,700']], totals: ['الإجمالي', '24', '6,000', '300', '5,700'] }
    ] },
    { key: 'receipts', title: 'كشف الاستلام', branches: [
      { branch: 'كافيه', columns: ['الموظف', 'الصافي', 'استلم'], rows: [[NAMES[0], '5,050', 'لسه']], totals: ['الإجمالي', '5,050', ''] }
    ] },
    { key: 'batches', title: 'الدفعات', branches: [
      { branch: 'كافيه', columns: ['الدفعة', 'التاريخ', 'المبلغ', 'الحالة'], rows: [['دفعة 1', '20/12/2026', '3,000', 'مدفوعة']], totals: ['الإجمالي', '', '3,000', ''] }
    ] }
  ];

  function ok(data) {
    return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify(data)); } });
  }
  window.fetch = function (url) {
    var name = String(url).split('/rpc/')[1];
    if (name === 'my_perms') return ok({ username: 'kareem', display_name: 'كريم', role: 'owner', branches: BR, perms: {} });
    if (name === 'manager_revision') return ok(1);
    if (name === 'manager_pull') return ok({ payload: { branches: BR, employees: emps, reports: reports } });
    if (name === 'owner_employees') return ok(emps.map(function (e) { return { id: e.id, emp: e }; }));
    if (name === 'owner_attendance') return ok(att);
    if (name === 'owner_transactions') return ok(tx);
    if (name === 'owner_managers') return ok(managers);
    if (name === 'owner_backups') return ok(backups);
    if (name === 'owner_attendance_save') return ok({ ok: true });
    return ok({});
  };
})();
