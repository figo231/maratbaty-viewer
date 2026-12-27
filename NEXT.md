# شغل باقي (مرتباتي أونلاين)

## تم
- مشروع Supabase: qhmmfidaexzqwrfoslcs (حساب figo7391، org ahjsfhynortgdbeavthj، eu-west-1، Free)
- السكيما + الدوال: db/0001_init.sql (منفذة فعلاً على المشروع). ملاحظة: pgcrypto في schema extensions، وكل الدوال `set search_path = public, extensions`.
- installs: صف واحد label=kareem-pc، التوكن في .device-token (سر — متحطش في الريبو)
- صفحة: https://figo231.github.io/maratbaty-viewer/ — ريبو figo231/maratbaty-viewer عام
- تجربة كاملة: push → manager_upsert → login → pull (فلترة كافيه/payroll) شغالة
- حساب تجريبي test1 موجود (مؤقت — يتشال قبل التسليم)

## ناقص
1. **فولدر البرنامج v44** (من كريم). عليه: موديول المزامنة (sync/maratbaty-sync.js جاهز) + شاشة «المديرين» + بناء payload من دوال التقارير في البرنامج.
2. تنظيف الريبو: فيه ملفين زيادة بالغلط `app (3).js` و`styles (3).css` — يتشالوا.
3. تحسين: الأرقام السالبة بتظهر «338-» — التعديل جاهز محلياً في viewer/app.js وstyles.css (كلاس num + unicode-bidi) لكن اترفع بالغلط بأسماء مكررة، فلازم يترفع صح.
4. بعد أول مزامنة حقيقية: امسح snapshot الاختبار وحساب test1.

## حالة 10:28
- styles.css اترفع صح بالـeditor وفيه `td{unicode-bidi:plaintext}` — الأرقام السالبة المفروض تتظبط (لازم تأكيد بصري).
- الريبو فيه ملفات زيادة من محاولات الرفع المكررة: `app (2).js`, `app (3).js`, `styles (2).css`, `styles (3).css` — لازم تتشال من واجهة GitHub (كل ملف: More file actions → Delete file → Commit changes). صفحة الحذف بطيئة، جربها في ران جديد.
- app.js في الريبو لسه النسخة القديمة من غير كلاس num — مش مشكلة، لأن CSS لوحده بيعالج الاتجاه.

## حالة 10:38 — v45 اتسلّمت
- البرنامج اتظبط: js/sync-config.js (URL+key+token)، js/sync.js، js/managers.js، وباتشات في index.html + js/app.js (تاب المديرين + VIEWS + schedule في save + PAYROLL.period) + sw.js (كاش v45 + الملفات الجديدة).
- اتجرب فعلياً: jsdom + سيرفر محلي شغّل البرنامج — 11 تاب، شاشة المديرين بتحمّل من السيرفر، المزامنة رفعت (revision 3)، مفيش أخطاء.
- الـZIP: /workspace/maratbaty-online/maratbaty-v45.zip (626KB، sha256 c1bf9df3…) واتبعت لكريم.
- snapshot السيرفر بقى فيه بيانات حقيقية (revision 2 من run-payload، وrevision 3 من تجربة البرنامج).
- **فاضل**: حذف test1 بعد ما كريم يركّب v45 ويعمل مديريه. وملفات زيادة في ريبو الصفحة (app (2).js …) — محاولات الحذف من الواجهة مش بتعمل commit؛ جرب GitHub API أو امسحها يدوياً.

## حالة 10:47 — v45 موسّعة (٧ تقارير)
- sync.js buildPayload بقى بيطلّع: payroll, summary, employees, attendance, receipts, batches, compare.
- managers.js reportOptions فيها السبعة.
- watchdog 25s على الرفع عشان الشيب ما يعلّقش.
- اتجرب: payload 156KB، 965 صف حضور، السيرفر revision 4، الصفحة بتعرض ٧ تابات (سكرين شوت).
- الـZIP النهائي: /downloads/maratbaty-v45.zip sha256 345b7345…

## حالة 11:30 — v46 (MCP + مزامنة اتجاهين)
- Edge Function `mcp` منشورة: https://qhmmfidaexzqwrfoslcs.supabase.co/functions/v1/mcp?t=<token>
  - Verify JWT = OFF (auth جوه الدالة). محتاجة grant select لـservice_role على managers/snapshots (اتعمل).
  - 8 أدوات قراءة، مجرّبة بـcurl.
- سكيما 0003: managers.role + can_edit_attendance + جدول changes + جدول backups + sync_push_changes/sync_pull_changes.
- البرنامج: sync.js بقى يرفع diff على مستوى السجل ويسحب كل 15 ثانية (pull looped 6 صفحات). app.js فيه PAYROLL.applyRemote + ENTITIES.
- managers.js فيه زرار توكن Claude + إلغاء.
- يوزر `kareem` (owner) متعمل — الباسورد عشوائي ومش معروف لحد؛ يتغير من «تعديل».
- **فاضل**: أدوار (owner/viewer/entry) في التاب، شاشة إدخال حضور ويب، مسح بيانات + باك أب + رجوع، تنضيف test1 وملفات الريبو الزيادة.

## حالة 11:37 — v47 (باج الباسورد + الأدوار)
- manager_upsert: v_hash nullable، password_required للحساب الجديد من غير باسورد، ON CONFLICT بيسيب القديم، ودعم p_role. القديم (7 args) اتشال.
- manager_list: role + has_password + has_mcp.
- manager_login/pull: بيرجّعوا role؛ entry بياخد 0 تقارير و0 فروع من السيرفر.
- managers.js: شيبس الدور + «محتاج باسورد» + رسايل عربية (arabicError).
- **ملاحظة مهمة**: محرر SQL في Supabase ساعات بينفّذ نص قديم — لازم أتأكد من getValue قبل Run، ولازم السكربت ما ينتهيش بـstatement بيرمي خطأ (بيعمل rollback).
- **فاضل**: شاشة إدخال حضور ويب للـentry، مسح بيانات + باك أب + رجوع، تنضيف test1، ملفات الريبو الزيادة، وشاشة owner للتعديل.

## حالة 11:44 — v48 (شاشة إدخال الحضور)
- manager_pull: entry بيرجّع employees_lite (id/name/job/branch) بس + branches بتاعته، و0 تقارير.
- web_attendance_upsert(session, rows): بيكتب changes بـsource='web' وactor=username، وبيرفض فرع مش مسموح.
- buildPayload بقى بيبعت employees_lite (الموظفين النشطين).
- الصفحة: renderEntry + saveAttendance + event delegation لشيبس الحالة.
- **النشر بقى من فرع v2** في ريبو maratbaty-viewer (main فيه نسخة قديمة). لازم أي تعديل مستقبلي يروح على v2.
- اتجرب: entry1/كافيه → 13 موظف → حفظ → change 3601 على السيرفر (اتمسح بعدها).
- **فاضل**: شاشة owner للتعديل من الويب، مسح البيانات + باك أب + رجوع، تنضيف test1، وملفات الريبو الزيادة في main.

## حالة 12:58 — شاشة المالك على الويب (owner.html)
- **مهم**: رفع ملف موجود على GitHub من صفحة Upload بيسميه `name (2).ext` ومش بيستبدله. الطريقة اللي بتشتغل: احذف الملف (delete/v2/<file> + Commit) → ارفع الاسم الأصلي → لو اتسمى بـ(N) أعمل rename من صفحة edit (غيّر خانة الاسم بـnative setter: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set ثم input event، وبعدها Commit changes... ثم Commit changes).
- الصفحة الجديدة: viewer/owner.html + viewer/owner.js على فرع v2 → https://figo231.github.io/maratbaty-viewer/owner.html
- الدوال الجديدة على السيرفر (db/0004_owner.sql مطلوب يتكتب في الملف): _owner_from_session, owner_managers, owner_manager_upsert(8 args), owner_manager_delete, owner_employee_upsert (لسه مش مستخدمة في الواجهة).
- owner.js: login → owner_managers + manager_pull (عشان قائمة الفروع) → جدول يوزرات + إضافة/تعديل/حذف بأدوار وفروع وتقارير وباسورد وactive.
- اتجرب: owntest (مالك تجريبي) → إنشاء mtest (كافيه + تقريرين) → تعديل لـ entry → حذف → مسح owntest. السيرفر فيه ahmed, test1, kareem.
- الكاش: الصفحة بتستعمل app.js?v=49 وowner.js?v=50. لو غيّرت ملف لازم تزوّد الرقم في الـHTML أو تعمل fetch(cache:'reload') + reload.
- **فاضل**: تاب «الإدارة» في app.js القديم لسه مش بيفتح الشاشة (يتشال أو يتحول لينك)؛ شاشة الإعدادات؛ مسح كل البيانات + باك أب + رجوع؛ تنضيف `app (2).js`, `styles (2).css`, `styles (3).css`, `app-v2.js` من v2؛ مسح test1؛ v49 (شيل تاب المديرين من البرنامج).
- **طريقة النشر الصح للملفات الموجودة** (اتأكدت 12:59): افتح https://github.com/figo231/maratbaty-viewer/edit/v2/<file> على config-h (مسجل دخول) → استنى 12 ثانية → execCommand selectAll + dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt})) على `.cm-content` → لو زرار Commit بقى enabled يبقى المحتوى اتغير → دوس Commit changes... ثم Commit changes. مفيش downtime ومفيش (2) في الاسم.
- عمود الحالة بقى شيب أخضر «يدخل عادي» / أحمر «موقوف — مش بيدخل» (كان «مفعّل» والقراءة الغلط من سكرين شوت صغيرة).
- تاب «الإدارة» في صفحة التقارير بقى بينقل لـ owner.html، والمالك بيدخل مرة واحدة: app.js بيحفظ التوكن كمان في `maratbaty.owner.token` لو الدور owner، فـowner.html بيلاقيه ويدخل على طول. اتجرب end-to-end 13:04.

## حالة 13:12 — النسخ الاحتياطية والرجوع
- دوال جديدة: owner_backup(session,note), owner_backups(session), owner_restore(session,backup_id). backups اتضاف لها install_id, revision, created_by.
- الرجوع بيعمل snapshot جديد بالباك أب (revision جديد) + باك أب تلقائي للحالة اللي قبله — يعني الرجوع نفسه قابل للتراجع.
- الواجهة فيها بلوك «النسخ الاحتياطية»: زرار «+ نسخة دلوقتي» + جدول (تاريخ/وصف/موظفين/إصدار) + «رجّع النسخة دي» بتأكيد.
- اتجرب: نسخة من الواجهة (id 3) → رجوع من الواجهة → revision 102 → البيانات سليمة (47 موظف، 7 تقارير، 6 فروع). اتنضفت النسخ التجريبية، فاضل نسخة واحدة id=5 «نسخة قبل أي تعديل — 26 ديسمبر».
- **مهم**: «مسح كل البيانات» لسه مش متعمل، ومحتاج قرار: المسح على السيرفر لوحده مش كفاية لأن البرنامج على الديسك توب هو مصدر البيانات وهيرفعها تاني في أول مزامنة. لازم المسح يتبعت للبرنامج كسجل change يتطبق عنده.
- 13:15: فرع v2 اتنضف — فاضل فيه بس: README.md, app.js, config.js, index.html, owner.html, owner.js, styles.css. الصفحتين شغالين بعد التنضيف.
- 13:15: test1 اتمسح. اليوزرات دلوقتي: ahmed (viewer), kareem (owner) — الاتنين مفعّلين وعندهم باسورد.

## حالة 14:12 — الموظفين من الويب (١ من ترتيب كريم 14:06)
- دوال: owner_employees(session) (بتقرا الموظفين من آخر change لكل record_id)، owner_employee_save(session, employee jsonb) (بتدمج مع السجل القديم عشان ماتضيعش حقول زي receivedDate)، owner_employee_delete(session,id). كلها owner فقط عبر _owner_from_session.
- الواجهة: owner.js بقى فيه ٣ تابات: اليوزرات / الموظفين / النسخ الاحتياطية. الموظفين: بحث + جدول + فورم كامل (اسم، وظيفة، فرع، نوع الأجر، أساسي، يومية، وردية، تليفون، تعيين، آخر يوم، ملاحظات، نشط) + حذف بتأكيد.
- اتجرب فعليًا: 48 موظف ظهروا → إضافة «موظف تجربة» (كافيه، 5000) → تعديل لـ6000/كاشير أول → حذف. سجلات changes: 3604 upsert, 3605 upsert, 3606 delete — كلها source=web actor=owntest.
- **مهم**: manager_login بيلغي أي جلسة قديمة لنفس اليوزر. فلو دخلت من جهاز تاني، الجلسة القديمة بتبطل. الواجهة بقت تكتشف bad_session وتطلب دخول تاني بدل رسالة خطأ غامضة.
- فاضل من ترتيبه: (٢) السلف والمكافآت (transactions)، (٣) تعديل كشف المرتبات والدفعات (batches)، (٤) الإعدادات والفروع.

## حالة 14:18 — الحركات والحضور (دوال السيرفر جاهزة)
- دوال transactions: owner_transactions(session, month), owner_transaction_save(session, tx jsonb), owner_transaction_delete(session,id). اتجربت: 172 حركة لشهر 2026-12.
- دوال الحضور: owner_attendance(session, from, to, branch), owner_attendance_save(session, att jsonb), owner_attendance_delete(session,id). اتجربت: 164 سطر من 2026-12-20 لـ2026-12-23.
- **تابات البرنامج الحقيقية من الكود (v48)**: home, employees, attendance, transactions, payroll, receipts, batches, managers, help, settings. (VIEWS في js/app.js سطر 2748)
- **المطلوب من كريم (14:17)**: تكافؤ كامل — كل تاب في البرنامج يبقى له نظير على الويب (عرض+إضافة+تعديل+حذف حسب الدور) + الإعدادات.
- **اللي فاضل**: واجهة تابات الحركات والحضور في owner.js، ثم payroll/receipts/batches، ثم settings، ثم home/help (ملخص)، ثم v49 (شيل managers من البرنامج) بعد ما نظيرها يشتغل.

## حالة 14:23 — تابات الحضور والحركات في owner.js
- 5 تابات: اليوزرات / الموظفين / الحضور / الحركات / النسخ الاحتياطية.
- الحركات: فلتر شهر + نوع، إجمالي، إضافة/تعديل/حذف. اتجرب: 175 حركة في 2026-12، إضافة 250 واتمسحت.
- الحضور: فلتر من/لـ/فرع، إضافة/تعديل/حذف. اتجرب عرض 1005 سطر (بيتعرض 400 كحد أقصى للسرعة).
- **الصلاحيات التفصيلية (تاب + مستوى)**: الـSQL جاهز في /tmp/perms.sql (managers.perms jsonb + _lvl + _role_perms + _session_perm + إعادة كتابة كل دوال owner_* لتمر عليها + manager_upsert/manager_list بـp_perms). **لسه مااتطبقش** — محرر SQL في Supabase رجع صفحة بيضاء في آخر ١٠ دقايق. يتحفظ في db/0005_perms.sql ويتطبق أول حاجة في الران الجاي.

## خطوات الران الجاي بالترتيب (مهم)
1. تطبيق `db/0005_perms.sql` في محرر SQL (لسه مااتطبقش — المحرر كان واقع). لو المحرر واقع تاني: جرب config-h أو استنى شوية.
2. بعد التطبيق بس: انشر `viewer/owner.js` (نسخة محلية فيها صلاحيات التابات — `collectPerms`/`permSel`/`rolePerms`). **متلنشرهاش قبل السكيما** لأنها بتبعت `p_perms` والدالة القديمة مش بتقبله.
3. اختبر: يوزر perms={"attendance":"edit"} → owner_employees لازم ترجع no_permission.
4. باقي التابات: payroll (قراءة), receipts, batches, settings — كل واحدة: دوال owner_* بـ_session_perm + تاب في owner.js.
5. v49 للبرنامج: شيل تاب managers + خلي الإدارة على الويب (بعد ما كل النظائر تشتغل).

## حالة 14:28 — تابات العرض (المرتبات/الاستلام/الدفعات)
- اتنشرت في owner.js: ٨ تابات (اليوزرات، الموظفين، الحضور، الحركات، المرتبات، الاستلام، الدفعات، النسخ).
- تابات العرض بتقرا من payload اللي manager_pull بيرجعه (مش محتاجة دوال جديدة). اتجرب: كشف المرتبات ظهر ببلوكات الفروع و٧١ صف.
- **نسخة محلية أحدث في `viewer/owner.js`** فيها كمان واجهة الصلاحيات (permSel) — **متلنشرهاش قبل db/0005_perms.sql**.
- `viewer/owner-deploy.js` = النسخة اللي اتنشرت فعلاً (بدون perms). أي تعديل جاي: خده من owner.js المحلية بعد تطبيق السكيما.

## حالة 14:32 — موبايل
- اتنشر: mountSheet — كل الفورمات (يوزر/موظف/حركة/حضور) بقت بتفتح في شيت فوق الشاشة (fixed overlay) مع زرار إغلاق، والجداول القابلة للتعديل بقت كارت لكل صف على الموبايل (<640px)، وoverflow-x مخفي على الصفحة، والتابات سكرول أفقي.
- اتأكدت إن الـoverlay بيغطي الشاشة والفورم جواه. **لسه محتاج تأكيد بصري على 390×844.**
- **المطلوب من الأب (14:31)**: مراجعة كاملة على الموقع الحي: ٨ تابات + موبايل + صلاحيات + مزامنة اتجاهين + سكرين شوت لكل تاب + تقرير واحد.

## حالة 14:56 — صلاحيات التابات مطبقة + موبايل متجاوب
- **اتطبق** db/0005_perms.sql: managers.perms (jsonb) + _lvl + _role_perms + _session_perm. كل دوال owner_* بقت تمر عليها. اتأكد: يوزر perms={"attendance":"edit"} بياخد no_permission على owner_employees/owner_managers/owner_transaction_save، وبينجح على owner_attendance.
- **اتطبق** db/0006_pull_perms.sql: manager_pull بقى يفلتر التقارير بالـperms (summary/compare بيتحسبوا تحت payroll)، وemployees_lite بس لو فيه view على employees/attendance/payroll، وبيرجع role+perms.
  - **درس مهم**: أول نسختين من الدالة كان فيهم خطأ (jsonb_agg(r) بدل rep، وjsonb_set بـ4 args غلط) → manager_pull رجّع خطأ لكل المديرين ~3 دقايق لحد ما اتصلح واتأكد (viewer: 7 تقارير، 47 موظف، 6 فروع).
- **موبايل**: كل الفورمات شيت فوق الشاشة (844px على 390×844)، جداول التعديل + اليوزرات + النسخ بقت كارت لكل صف مع labels، مفيش قص، عرض الصفحة = 390 بالظبط.
- الواجهة المنشورة = viewer/owner.js (فيها perms + موبايل + 8 تابات).
- **فاضل**: تاب الإعدادات، مسح البيانات، home/help، v49 (شيل managers من البرنامج).

## حالة 15:25 — الصلاحيات التفصيلية بقت هي المصدر الوحيد للتابات
- **السبب اللي خلى كريم يشوف «مش شغالة»**: الدور القديم كان بيغلب. app.js كان بيعمل renderEntry لأي role=entry (شاشة حضور بس)، وowner.html كان بيرفض أي حد مش owner. فـmohamed (role=entry + perms employees/attendance/transactions) كان بيشوف شاشة إدخال الحضور بس.
- **الإصلاح**:
  - app.js: بعد الدخول (أو استعادة الجلسة) بينادي my_perms؛ لو أي perm >= edit → redirect لـowner.html. وبيسجّل التوكن في `maratbaty.owner.token` لأي مستخدم (مش owner بس).
  - owner.js: بيقرا perms من my_perms، بيبني التابات منها (role مبقاش بيتحكم)، بيخفي أزرار الإضافة/التعديل/الحذف حسب المستوى، وبيلاقي التوكن من المفتاحين.
  - owner.js فيه polling كل ٢٠ ثانية على manager_revision (اللي بقى بيرجّع نص = revision + hash للperms/role/branches) → أي تغيير صلاحيات بيعيد بناء التابات من غير خروج ودخول.
  - db/0007: manager_revision (drop+create، return text) + my_perms(p_token).
- **اتجرب**: يوزر role=entry + perms(employees,attendance,transactions) → دخول من index.html → ريدايركت لـowner.html → ٣ تابات بس. غيّرت صلاحياته (زودت payroll+receipts) وهو فاتح → ٥ تابات في ٢٥ ثانية من غير reload. شلتهم تاني → رجعت ٣.

## حالة 16:44 — إصلاح عطل «مش قادر أجيب البيانات»
- **السبب**: لأي يوزر أول تاب مسموح له هو الحضور/الحركات، كان render() بيحاول يرسم التاب قبل تهيئة فلاتر التاريخ/الشهر → TypeError → الرسالة العامة. اتصلح بتهيئة attF/txF في أول render + تحميل بيانات التاب النشط تلقائيًا.
- **كمان**: ملفات الصفحة كانت بتتحمّل بنفس رقم الإصدار (?v=) بعد كل نشر، فالمتصفح بيفضل على نسخة قديمة → بقى **إلزامي** نزوّد الرقم في index.html/owner.html مع كل نشر (دلوقتي v=57 في owner.html، v=52 في index.html).
- **أسماء الموظفين**: owner_attendance وowner_transactions بقوا بيرجعوا `name` مع كل سجل (db/0008_names.sql) — الواجهة بتستعمله لو اليوزر مش عنده صلاحية موظفين.
- اتأكد: يوزر محدود (حضور/حركات تعديل + مرتبات/استلام عرض) → ٤ تابات، ١٠٨٠ سطر حضور بأسماء. مالك → ٨ تابات.
- **درس**: أي نشر لازم يتبعه تحقق فعلي من الصفحة الحية + رقم إصدار جديد، وإلا التغيير مش بيوصل.

## حالة 27 ديسمبر 09:15 — تسليم للوكيل اللي بعده
### اللي خلص وشغال على الحي
- الموقع: https://figo231.github.io/maratbaty-viewer/ (دخول المديرين) و /owner.html (شاشة الإدارة). GitHub Pages من فرع **v2**.
- Supabase: `qhmmfidaexzqwrfoslcs` — كل السكيما مطبقة: 0001, 0002, 0003, 0005_perms, 0006_pull_perms, 0007_revision_perms, 0008_names.
- شاشة الإدارة: ٨ تابات (اليوزرات، الموظفين، الحضور، الحركات، المرتبات، الاستلام، الدفعات، النسخ). الصلاحيات التفصيلية (تاب × مستوى) هي المصدر الوحيد للتابات، والفحص على السيرفر مش في الواجهة بس.
- المزامنة اتجاهين شغالة (سجل-بسجل)، والتوكن بيتسجل لأي مستخدم في `maratbaty.owner.token`.
- الموبايل: شيت للفورمات + كارت لكل صف تحت 640px (الستايلات محقونة من owner.js مش من styles.css).
- حسابات السيرفر: `kareem` (owner)، `ahmed` (viewer)، `mohamed` (entry). **حسابات التجربة (mt2, owntest) اتمسحت 26/12 16:44.**
- فحص 27/12: كل ملفات الموقع المنشورة على v2 مطابقة للملفات المحلية بايت-بايت (git blob sha متساوي) — app.js، config.js، index.html، owner.html، owner.js، styles.css.
  - ملاحظة: ٣ سطور `.st/.st.on/.st.off` كانت في styles.css المحلي ومش منشورة ومش مستخدمة في أي ملف → اتشالت عشان المحلي = المنشور. لو تاب الإعدادات احتاج بادج حالة، ضيفهم تاني وانشرهم.
- `README.md` في الريبو نسخة قديمة قصيرة (152 بايت) — README الحقيقي في `maratbaty-online/README.md` محليًا.

### اللي فاضل (بالترتيب)
1. **تاب الإعدادات** — بيانات الشركة/الفروع/قواعد المرتب. محتاج قرار: هل البرنامج يبعت `settings` كـchange entity جديد في المزامنة، ولا الإعدادات تبقى ويب-بس؟ السكيما الحالية مش فيها settings.
2. **مسح كل البيانات** — مستني إجابة كريم على السؤال (أ) يمسح بيانات الديسكتوب كمان ولا (ب) النسخة الأونلاين بس. **متبنيش المسح قبل الإجابة.** أي مسح لازم: باك أب تلقائي الأول + مسح soft + إمكانية رجوع + تأكيد بالكتابة.
3. **v49 للبرنامج** — شيل تاب المديرين من البرنامج (بعد ما كل نظائره تشتغل على الويب). القاعدة: متحذفش حاجة من البرنامج قبل ما نظيرها يشتغل.
4. **home/help parity** — تابات الرئيسية/المساعدة في البرنامج لسه مش على الويب.
5. **Undo للتعديلات** (اختياري) — مش مطلوب صريح.

### طريقة النشر (مهمة)
- عدّل الملف في `viewer/`، ثم انشره على فرع v2 (GitHub web: افتح الملف → Edit → الصق المحتوى في `.cm-content` → Commit changes). الرفع بالـzip بيعمل ملفات `name (2).ext` — متستعملهاش.
- **زوّد `?v=` في index.html/owner.html مع كل نشر** وإلا المتصفح بيفضل على النسخة القديمة.
- بعد النشر: افتح الصفحة الحية واتأكد بنفسك (مش بس إن الـcommit نجح)، والأفضل بحساب غير المالك وأول تاب مسموح له مش «اليوزرات».
