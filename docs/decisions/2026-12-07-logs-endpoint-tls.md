# Решение: публичный TLS-эндпоинт приёмника логов

Дата: 2026-12-07. Статус: заблокировано инфраструктурой, зафиксировано по факту.

## Что уже сделано

- Приёмник `server/log-receiver.js` работает как процесс pm2 `ytdl-log-receiver` на петлевом адресе, порт 8790; `GET /health` → `{"ok":true}`.
- DNS-запись `logs.b244.ru` создана: `getent hosts logs.b244.ru` → `45.139.76.176`.
- Прокси-хост в NPM для `logs.b244.ru` существует (id 46) и направлен на `host.docker.internal:8790`.

## Что не работает и почему

- Выпуск сертификата через NPM API отклоняется схемой: `POST /api/nginx/certificates` с `meta.letsencrypt_email` + `meta.letsencrypt_agree` + `meta.dns_challenge` → `400 data/meta must NOT have additional properties`; минимальное тело `{"provider":"letsencrypt","domain_names":["logs.b244.ru"],"meta":{"dns_challenge":true}}` → `404 Not Found`.
- Значит в этой сборке NPM поля DNS-challenge (`dns_challenge`, `dns_provider`, `dns_provider_credentials`) в API сертификатов отсутствуют; проверено на 2 разных телах.
- HTTP-01 на этом сервере не работает: обратный путь к валидаторам Let's Encrypt отфильтрован; политика запрещает ручной `certbot`, правку `data/custom_ssl/**` и `data/nginx/proxy_host/*.conf`.
- Все существующие LE-сертификаты NPM имеют `meta.dns_challenge: false` и выданы, когда HTTP-01 ещё проходил; готового сертификата, покрывающего `logs.b244.ru`, в списке нет.

## Что это значит для приложения

- Пока сертификата нет, приложение не может отправлять архив по `https://logs.b244.ru/upload`; адрес переопределяется настройкой `logUploadUrl` в конфиге приложения.
- Приёмник доступен локально (`http://127.0.0.1:8790/upload`), поэтому отправку можно проверить на сервере без TLS.

## Следующее допустимое действие

- Вернуть DNS-challenge в NPM одним из двух способов: обновить NPM до сборки, где API сертификатов принимает `dns_challenge`, либо выпустить сертификат через панель NPM (UI: SSL Certificates → Add → DNS Challenge → провайдер `certbot-dns-timeweb`, токен TimeWeb). Оба варианта не требуют ручного `certbot` и не нарушают политику.