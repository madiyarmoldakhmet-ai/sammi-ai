# Инструкция: проверка Stage 9 (BUY marketplace) на настоящей базе и в браузере

В песочнице, где писался Stage 9, не было сети, PostgreSQL и браузера. Поэтому **SQL миграции ни разу не разбирался PostgreSQL**,
а страницы ни разу не открывались. Самое вероятное место первой ошибки: `npm run db:reset` (синтаксис SQL). Идите по порядку
и записывайте результат каждого шага (ОК / не ОК + текст ошибки). При «не ОК» дальше не идите, пришлите вывод.

## 0. Что нужно
Node 22 (`.nvmrc`), Docker, Supabase CLI, `psql`, браузер, `.env` из `.env.example` (локально: `VITE_SUPABASE_URL=http://127.0.0.1:54321`
и anon-ключ из `supabase start`). Ключ `service_role` в браузер не кладём.

## 1. Сборка и типы
```
npm install            # создаст package-lock.json; закоммитить
npm run typecheck      # реальная проверка типов (в песочнице страницы проверены только против заглушек)
npm test               # ожидается: все тесты зелёные (в песочнице 409 из 409)
npm run build
```

## 2. База и RLS
```
npm run db:start
npm run db:reset       # применит ВСЕ миграции, включая 20261210000000_marketplace.sql
npm run db:test        # ожидается строка: ALL RLS CHECKS PASSED
```
- Если `db:reset` упал на `20261210…`: пришлите сообщение с номером строки, это ошибка в SQL миграции.
- Если `db:test` упал: каждая проверка называет, что именно сломано (`FAIL: …`). Новые проверки в самом конце файла
  `supabase/tests/rls_checks.sql`, раздел «marketplace (Stage 9)» (роли: seller1, staff, seller2, alice, bob, suspended shop, admin, anon).
- Проверка, что всё создалось (`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres`):
```
\dt public.product*  public.cart_items  public.marketplace_settings
select count(*) from public.product_categories;                 -- 18 (5 + 13)
select currency from public.marketplace_settings;               -- USD (предположение, см. docs/STAGE9_MARKETPLACE.md)
select id, public, file_size_limit from storage.buckets where id = 'product-images';   -- public = true, 3145728
\df public.cart_*   public.marketplace_*
select has_function_privilege('anon', 'public.cart_view()', 'execute');                -- false
select has_table_privilege('authenticated', 'public.cart_items', 'insert');            -- false
```

## 3. Подготовка тестовых аккаунтов (локально)
1. Зарегистрируйте трёх пользователей (локально включено подтверждение почты: письма в Inbucket, http://127.0.0.1:54324):
   **админ**, **продавец**, **покупатель**.
2. Админ: `update public.profiles set role = 'admin' where id = '<id админа>';`
3. Продавец: `/business/apply` → подать заявку (тип store или brand) → под админом `/admin/applications` → Approve.
   Появится организация и членство owner. (Staff-доступ проверяется, если добавить `organization_members` с ролью staff вручную.)

## 4. Сценарии в браузере
| # | Действие | Ожидается |
|---|---|---|
| 1 | Открыть `/buy` без входа | Страница открывается, «No products are listed yet.», категории слева загружены (Tops, Bottoms…) |
| 2 | Продавец: `/seller` | Видны магазин и пустой список товаров. Кнопка «New product» |
| 3 | New product: имя, категория (T-shirts), описание, цена `29.90` → Save draft | Переход на страницу редактирования, статус Draft |
| 4 | Нажать Publish сразу | Кнопка неактивна, подсказка: нужны вариант и фото. (Через API сервер тоже откажет) |
| 5 | Варианты: M/Black/5, L/Black/0 → Save variants. Фото: загрузить 2 файла (png/jpg), затем попробовать .gif и файл > 3 МБ | Варианты сохранены; фото появились; gif и большой файл отклонены понятным сообщением |
| 6 | Publish | Статус Published; ссылка «View in the catalog» |
| 7 | `/buy` без входа | Товар виден с фото и ценой; поиск «tee», фильтры Size=M, In stock only, цена, сортировка работают; адрес меняется (`?size=M…`), F5 сохраняет фильтры |
| 8 | Открыть товар | Галерея переключает фото; размер L помечен как недоступный; «Only 5 left» для M; «Sold by» ведёт на `/buy/shops/<slug>` |
| 9 | Без входа на странице товара | Ссылка «Sign in», после входа возврат на этот товар |
| 10 | Покупатель: Add to cart ×2, затем ещё раз ×1 | В меню «Cart (1)»; в корзине количество 3 (добавляется, а не заменяется), сумма верна |
| 11 | В корзине «+» до предела | Дальше stock (5) увеличить нельзя |
| 12 | Продавец меняет цену на 35.00 | У покупателя после обновления страницы: «The price has changed… (was 29.90)», сумма по новой цене, «Accept the new prices» убирает пометку |
| 13 | Продавец ставит остаток M = 1, потом 0 | Корзина: «Not enough in stock» (+ «Reduce to 1»), затем «Out of stock», строка не входит в сумму |
| 14 | Продавец: Unpublish | Товар исчез из `/buy`; в корзине «This item is no longer available», можно Remove |
| 15 | Продавец удаляет товар (подтверждение) | Файлы фото удалены из Storage (проверить в Studio); у покупателя строка «no longer available» с прежним названием |
| 16 | Другой продавец (вторая организация) или покупатель открывает `/seller/products/<id чужого>` | «You cannot edit this product» / не найден; API-проверка в п. 5 ниже |
| 17 | Корзина пуста | «Your cart is empty» со ссылкой на каталог; **кнопки оформления заказа нет**, есть объяснение (нужен платёжный провайдер) |
| 18 | Узкий экран (телефон / DevTools 375 px) | Каталог 2 колонки, фильтры выше сетки, корзина и редактор без горизонтальной прокрутки (кроме таблицы вариантов) |
| 19 | Админ: `update public.organizations set status='suspended' where id='<магазин>'` | Товары магазина исчезли из каталога; у продавца `/seller` — «Your shop is suspended» |

## 5. Проверка прав через API (curl)
```
# покупатель не может создать товар (ожидается ошибка 42501)
curl -s -X POST "$URL/rest/v1/products" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_BUYER" -H "Content-Type: application/json" \
  -d '{"organization_id":"<ID_МАГАЗИНА>","category_id":"<ID_КАТЕГОРИИ>","title":"hack","price_cents":100}'
# подделка корзины с ценой (ожидается ошибка 42501: прямой записи в cart_items нет)
curl -s -X POST "$URL/rest/v1/cart_items" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_BUYER" -H "Content-Type: application/json" \
  -d '{"user_id":"<ID_ПОКУПАТЕЛЯ>","variant_id":"<ID_ВАРИАНТА>","quantity":1,"price_cents_at_add":1,"title_at_add":"x"}'
# количество больше остатка (ожидается ошибка insufficient_stock / MK409)
curl -s -X POST "$URL/rest/v1/rpc/cart_set_item" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_BUYER" -H "Content-Type: application/json" \
  -d '{"p_variant":"<ID_ВАРИАНТА>","p_quantity":20}'
# без токена корзина недоступна (ожидается ошибка)
curl -s "$URL/rest/v1/rpc/cart_view" -H "apikey: $ANON"
# публичный каталог работает без токена (ожидается список опубликованных товаров)
curl -s -X POST "$URL/rest/v1/rpc/marketplace_products" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{}'
# чужой продавец не может править товар (ожидается [] и цена не изменилась)
curl -s -X PATCH "$URL/rest/v1/products?id=eq.<ID_ТОВАРА>" -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN_OTHER_SELLER" -H "Content-Type: application/json" -H "Prefer: return=representation" -d '{"price_cents":1}'
```

## 6. Облачный Supabase (после успешных шагов 1–5)
1. Применить миграцию `20261210000000_marketplace.sql` (`supabase db push` или SQL Editor) **до** выкладки сборки.
2. Подтвердить или изменить валюту: `update public.marketplace_settings set currency = 'EUR';` (от имени admin или в SQL Editor).
3. Повторить сценарии 1–15 на боевом адресе тестовыми аккаунтами; проверить, что в bucket `product-images` создаётся структура `<org>/<product>/<file>`.

## 7. Что прислать обратно
Таблицу шагов (ОК / не ОК), вывод `typecheck`, `build`, `db:reset`, `db:test`, текст любых ошибок. Только после этого можно решать о Stage 10.
