# Развёртывание сайта и админки

Для рабочего сайта нужен сервер с Docker, HTTPS и постоянным диском. GitHub Pages и Codespaces описаны ниже для временной приёмки.

## Хостинг

1. Создайте веб-сервис из этого репозитория. Контекст сборки — корень репозитория, Dockerfile — `server/catalog_admin/Dockerfile`. Сервис слушает порт `8000` или порт, который хостинг передаст через `PORT`.
2. Подключите постоянный диск к `/data`. Каталог должен быть доступен на запись пользователю контейнера с UID/GID `10001`. Работайте с одним экземпляром сервиса. SQLite хранит черновик, опубликованную и предыдущую версии, а также загруженные фото в `catalog.sqlite3`. Для резервной копии используйте штатный бэкап SQLite или снимок диска на остановленном сервисе.
3. Получите HTTPS-домен сервиса. В [Яндекс OAuth](https://oauth.yandex.ru/) создайте приложение для платформы **Веб-сервисы**, разрешите чтение адреса электронной почты (`login:email`) и добавьте Redirect URI `https://ИМЯ_ХОСТА/admin/auth/yandex/callback`.
4. В настройках хостинга задайте переменные:

   | Переменная | Значение |
   | --- | --- |
   | `CATALOG_ORIGIN` | `https://ИМЯ_ХОСТА` без пути и завершающего слеша |
   | `CATALOG_YANDEX_CLIENT_ID` | Client ID из Яндекс OAuth |
   | `CATALOG_YANDEX_CLIENT_SECRET` | Client secret из Яндекс OAuth, хранить как секрет |
   | `CATALOG_SESSION_SECRET` | Случайная строка от 32 символов, например из `openssl rand -hex 32`, хранить как секрет |
   | `CATALOG_ADMIN_EMAILS` | Основные почтовые адреса разрешённых Яндекс ID через запятую |
   | `CATALOG_PRICE_ENDPOINT` | URL Apps Script с окончанием `/exec`. Без значения форма отключена |
   | `CATALOG_NOINDEX` | `true` для теста, `false` для рабочего сайта после приёмки |
   | `CATALOG_DATA_DIR` | `/data`, уже задано в Dockerfile |

5. Откройте `https://ИМЯ_ХОСТА/admin/` и войдите через Яндекс ID. Проверьте публичную копию по адресу `https://ИМЯ_ХОСТА/catalog.html`. Для почты следуйте [инструкции Apps Script](../apps-script/SETUP.md). Настройте `SITE_ORIGIN` под рабочий домен.

## Передача на сервер заказчика

Проксируйте публичные маршруты, `/catalog.html`, `/catalog-photo/` и `/admin/` на приложение. Если есть согласованный каталог из теста, остановите тестовое приложение, скопируйте `catalog.sqlite3` и поместите его в `/data` до запуска контейнера. Выдайте контейнеру права записи. Проверьте вход, сохранение, предпросмотр, публикацию, откат, фотографии после перезапуска и письмо с прайсом на тестовый адрес.

## Тестовый стенд GitHub Pages

В репозитории откройте **Settings → Secrets and variables → Actions → Variables** и создайте переменную репозитория `CATALOG_TEST_ORIGIN` со значением `https://ИМЯ_ХОСТА`. Запустите **Actions → Deploy GitHub Pages → Run workflow**. Страница `catalog-test.html` получит ссылки на тестовый каталог и вход. OAuth-секреты и список email остаются в настройках хостинга.

Публикация из админки переключает только каталог на тестовом хостинге. Она не запускает сборку GitHub Pages и не отправляет изменения в Git.

## Полный тест в GitHub Codespaces

Codespaces запускается в браузере. Для личного аккаунта GitHub используйте доступную бесплатную квоту и остановите среду после проверки. Доступность квоты зависит от аккаунта.

1. В репозитории выберите **Code → Codespaces → Create codespace on main**.
2. В терминале Codespace задайте адрес сервиса и выведите callback:

   ```sh
   export CATALOG_ORIGIN="https://${CODESPACE_NAME}-8000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
   printf '%s\n' "$CATALOG_ORIGIN/admin/auth/yandex/callback"
   ```

3. Создайте веб-приложение в Яндекс OAuth и зарегистрируйте выведенный Redirect URI. Приложению нужен доступ **«Доступ к адресу электронной почты»** (`login:email`). Для приложения, ограниченного тестовыми пользователями, добавьте тестовые Яндекс ID. В список доступа админки внесите основные адреса этих аккаунтов, которые Яндекс возвращает как `default_email`.
4. В том же терминале запустите сервер. Команда `read -rs` скрывает ввод секрета. Данные теста сохраняются в домашнем каталоге Codespace, вне репозитория.

   ```sh
   python3 -m venv "$HOME/.betar-catalog-venv"
   "$HOME/.betar-catalog-venv/bin/pip" install -r server/catalog_admin/requirements.txt
   read -rp 'Yandex Client ID: ' CATALOG_YANDEX_CLIENT_ID
   read -rsp 'Yandex Client secret: ' CATALOG_YANDEX_CLIENT_SECRET
   printf '\n'
   read -rp 'Основные адреса Яндекс ID через запятую: ' CATALOG_ADMIN_EMAILS
   export CATALOG_YANDEX_CLIENT_ID CATALOG_YANDEX_CLIENT_SECRET CATALOG_ADMIN_EMAILS
   export CATALOG_SESSION_SECRET="$(openssl rand -hex 32)"
   export CATALOG_DATA_DIR="$HOME/.betar-catalog-data"
   "$HOME/.betar-catalog-venv/bin/gunicorn" --bind 0.0.0.0:8000 'server.catalog_admin.app:create_app()'
   ```

5. На вкладке **Ports** у порта `8000` выберите **Port Visibility → Public**, чтобы проверять вход из отдельного браузера без промежуточного входа в GitHub. Админка по-прежнему проверяет Яндекс ID. Если политика GitHub запрещает публичные порты, владелец Codespace может проверить вход по приватной ссылке в браузере с активной сессией GitHub.
6. По ссылке порта откройте `/admin/` и войдите через разрешённый Яндекс ID. Измените фото или характеристики, откройте предпросмотр, опубликуйте, проверьте `/catalog.html` и откатите публикацию. В приватном окне проверьте, что `/admin/preview` перенаправляет на вход. GitHub Pages можно проверять отдельно.
7. Остановите Codespace после проверки. При создании нового Codespace адрес меняется. Зарегистрируйте его callback в Яндекс OAuth и обновите ссылку GitHub Pages, если подключали её. До удаления Codespace выгрузите тестовую базу, если она нужна для переноса.
