-- بعد ما السكيما تتطبق: سجّل جهاز كريم مرة واحدة.
-- استبدل <TOKEN_HASH> بالـsha256 للتوكن اللي في config البرنامج (مش بيتكتب في الشات).
insert into public.installs (label, token_hash)
values ('kareem-pc', '<TOKEN_HASH>')
on conflict (token_hash) do nothing;

-- مدير تجريبي للاختبار (يتشال بعد الاختبار)
-- select public.manager_upsert('<DEVICE_TOKEN>', 'test1', 'Test1234!', 'مدير تجريبي', '{}', '{}', true);
