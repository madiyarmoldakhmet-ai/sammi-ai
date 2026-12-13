# Инструкция: проверка Supabase, RLS и основного сценария сохранения (Stage 8.1)

Цель: получить реальные результаты там, где в песочнице проверка была невозможна (нет сети, Postgres, браузера).
Записывайте результат каждого шага (ОК / не ОК + текст ошибки). Если шаг не ОК, дальше не идите и пришлите вывод.

## 0. Что нужно
Node 22 (`.nvmrc`), Docker, Supabase CLI, `psql`, браузер. Файл `.env` из `.env.example`: для локальной базы
`VITE_SUPABASE_URL=http://127.0.0.1:54321` и anon-ключ из вывода `supabase start`. Ключ `service_role` в браузер и в `VITE_*` не кладём.

## 1. Сборка и типы (ещё не запускались)
```
npm install            # создаст package-lock.json, его нужно закоммитить
npm run typecheck      # tsc приложения + tsc api/
npm test               # ожидается: все тесты зелёные (в песочнице: 327 из 327)
npm run build
```
Если `typecheck` ругается на `EditorPage.tsx`, `DesignsPage.tsx` или `AssetManager.tsx`, это ожидаемое место поиска: JSX-файлы реальным TypeScript не проверялись.

## 2. Локальная база и RLS
```
npm run db:start
npm run db:reset       # применяет ВСЕ миграции по порядку, включая 20261208… (assets) и 20261209… (design management)
npm run db:test        # ожидается строка: ALL RLS CHECKS PASSED, затем rollback
```
Проверка, что миграция Stage 8 действительно применилась (`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres`):
```
\d public.designs                                   -- есть колонка revision integer not null default 1
select tgname from pg_trigger where tgrelid='public.designs'::regclass and not tgisinternal;
                                                    -- designs_bump_revision, designs_enforce_limit (и прежний set_updated_at)
\df public.designs_using_asset                      -- функция есть
select has_function_privilege('anon','public.designs_using_asset(uuid)','execute');   -- false
```
Если `db:test` упал, пришлите текст `FAIL: …`: каждая проверка называет, что именно сломано.

## 3. Изоляция пользователей через настоящий API (два аккаунта)
В локальном Studio (http://127.0.0.1:54323) или через приложение создайте двух пользователей А и Б (локально включено подтверждение почты:
письмо откроется в Inbucket, http://127.0.0.1:54324). У каждого возьмите `access_token`.
```
# Б не должен видеть дизайн А (ожидается [])
curl -s "$URL/rest/v1/designs?id=eq.<ID_ДИЗАЙНА_А>&select=id,title" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_B"
# Б не должен менять дизайн А (ожидается [] и название у А не изменилось)
curl -s -X PATCH "$URL/rest/v1/designs?id=eq.<ID_ДИЗАЙНА_А>" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -H "Prefer: return=representation" -d '{"title":"hack"}'
# Б не должен выставлять revision (ожидается ошибка 42501 / permission denied)
curl -s -X PATCH "$URL/rest/v1/designs?id=eq.<ID_ДИЗАЙНА_Б>" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d '{"revision":99}'
# Б не должен находить дизайны А по картинке А (ожидается [])
curl -s -X POST "$URL/rest/v1/rpc/designs_using_asset" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d '{"p_asset":"<ID_КАРТИНКИ_А>"}'
# без токена пользователя (только anon) функция недоступна (ожидается ошибка)
curl -s -X POST "$URL/rest/v1/rpc/designs_using_asset" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"p_asset":"00000000-0000-0000-0000-000000000000"}'
```

## 4. Основной сценарий в браузере (`npm run dev`)
Критерий приёмки Stage 8: создать дизайн → сохранить → закрыть → вернуться → открыть → продолжить без потерь.

| # | Действие | Ожидается |
|---|---|---|
| 1 | Войти. `/studio`, выбрать шаблон, добавить один элемент (например, карман) | Через ~3 с строка «All changes saved…», **адрес сменился на `/studio/<id>`** (исправление 1) |
| 2 | Перезагрузить страницу (F5) | Тот же дизайн открылся, элемент на месте |
| 3 | Закрыть вкладку/браузер, открыть снова, войти, My designs | Дизайн в списке с датой и временем изменения |
| 4 | Open → изменить цвет → подождать → My designs | Время изменения обновилось, дубликата нет (в списке один дизайн) |
| 5 | Rename в списке | Новое имя видно в списке и в редакторе |
| 6 | Duplicate | Появилась «Copy of …», исходный не изменился |
| 7 | Delete → подтвердить | Дизайн исчез; соседние на месте |
| 8 | Загрузить картинку, поставить её на дизайн, дождаться сохранения, F5 | Картинка на месте после перезагрузки |
| 9 | В ресурсах нажать Delete у этой картинки | Показано, какие дизайны её используют; после подтверждения дизайн открывается с пустой рамкой и пометкой |
| 10 | Открыть дизайн в двух вкладках, изменить и сохранить в первой, затем изменить во второй | Во второй: сообщение о конфликте, кнопка «Save as copy» и ссылка перезагрузки; данные первой вкладки не затёрты |
| 11 | Открыть сохранённый дизайн, ничего не меняя, и посмотреть на кнопку Save | Кнопка неактивна. В psql: `select updated_at, revision from designs where id='<id>'` до и после нажатий не меняется (исправление 4) |
| 12 | Конфликт из шага 10, затем открыть другой дизайн из списка | Старая ошибка не показывается, автосохранение другого дизайна работает (исправление 2) |
| 13 | Потеря связи: в DevTools Network включить Offline, изменить дизайн, дождаться ошибки, включить сеть, изменить ещё раз | Сохраняется без «конфликта» (исправление 3, вариант «запись не дошла») |
| 14 | Лимит: см. SQL ниже, затем изменить новый дизайн | Сообщение про лимит 200 и ссылка на My designs; изменения не потеряны (исправление 5) |
| 15 | Выйти из аккаунта и зайти другим | Чужих дизайнов в списке нет |

SQL для шага 14 (локальная база, пользователь `<UID>` из `auth.users`):
```
insert into public.designs (owner_id, title, template_id, spec)
select '<UID>', 'bulk '||g, 'tee', '{"schemaVersion":1}' from generate_series(1, 199 - (select count(*) from public.designs where owner_id='<UID>')) g;
```
(выполняется от роли postgres, лимит проверяется триггером и для неё тоже: итог ровно 200.) После проверки удалите лишние: `delete from public.designs where title like 'bulk %';`.

Вариант «запись применилась, но ответ потерян» вручную в браузере воспроизвести практически нельзя. Он проверен только автоматическим тестом на поддельном сервере (`saveCoordinator.test.ts`, группа «fix 3»); на реальной базе он не проверялся.

## 5. Облачный Supabase (после успешных шагов 1–4)
1. Сначала миграции: `20261208000000_user_assets.sql`, затем `20261209000000_design_management.sql` (`supabase db push` или SQL Editor). **Только потом выкладывать сборку**: приложение запрашивает колонку `revision`.
2. Проверить те же `\d public.designs`, триггеры и функцию (SQL Editor).
3. Переменные Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (браузер); `SUPABASE_*` и ключи AI только на сервере, без префикса `VITE_`.
4. Повторить сценарий 1–8 и 10 на боевом адресе под тестовым аккаунтом.

## 6. Что прислать обратно
Таблицу шагов 1–15 с ОК/не ОК, вывод `db:test`, вывод `typecheck` и `build`, текст любой ошибки. После этого можно решать о Stage 9.
