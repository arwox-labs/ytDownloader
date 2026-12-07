# Решение: публичный TLS-эндпоинт приёмника логов (решено 2026-12-07)

Статус: работает. `curl -s -o /dev/null -w '%{http_code} %{ssl_verify_result}' https://logs.b244.ru/health` → `200 0`.

## Итоговая схема

1. Приёмник `server/log-receiver.js` в pm2-службе `ytdl-log-receiver`, порт 8790, слушает `0.0.0.0` (переменная `HOST`), каталог архивов `/root/workspaces/system/logs/ytdownloader`.
2. Мост `logs-upstream` (alpine/socat, сеть `nginx-proxy-manager_default`): `TCP-LISTEN:80` → `host.docker.internal:8790`. Причина моста: nginx NPM с переменным `proxy_pass` не резолвит `host.docker.internal` и отдавал `502`.
3. Прокси-хост NPM id 46: `logs.b244.ru` → `logs-upstream:80`, сертификат id 126, Force SSL включён.
4. Сертификат выпущен штатным DNS-01 NPM: `provider=letsencrypt`, `meta={dns_challenge:true, dns_provider:"timeweb", dns_provider_credentials:"dns_timeweb_api_key = <token>", propagation_seconds:300}`, `subject=CN = logs.b244.ru`, `issuer=C = US, O = Let's Encrypt, CN = YE2`, `expires 2027-03-07`.

## Причина прошлых отказов (доказано)

- `propagation_seconds: 60` недостаточно: TXT `_acme-challenge.logs.b244.ru` появляется в `ns1.timeweb.ru` на 100–120-й секунде → Let's Encrypt видел `DNS problem: NXDOMAIN` и сжигал лимит (5 неудач на домен в час).
- В `meta` запрещены `letsencrypt_email` и `letsencrypt_agree` → `400 data/meta must NOT have additional properties`.
- `dns_provider` должен быть ключом из `/app/certbot/dns-plugins.json`, то есть `timeweb`, а не имя пакета `certbot-dns-timeweb`.
- `curl` в инструменте с `-m 90` обрывал запрос: NPM отвечает только после 300 с ожидания → `curl transport error`.
- Токен TimeWeb берётся из `secrets/system/infra/timeweb/.env`; токен из `/root/.twcrc` к зоне не имеет доступа (`count 0` доменов).

## Воспроизведение для нового домена

`bin/npm-dns01-cert <domain> --host <proxy-host-id>` в `/root/workspaces/tools`: создаёт сертификат через API NPM, ждёт `expires_on`, привязывает `certificate_id` и `ssl_forced` к хосту, проверяет `https://<domain>/health`.

Для хоста, чей апстрим живёт на петлевом адресе хоста, нужен socat-мост в сети `nginx-proxy-manager_default`, как `logs-upstream`.

## Проверки

- `curl -s -o /dev/null -w '%{http_code} %{ssl_verify_result}' https://logs.b244.ru/health` → `200 0`
- `curl -s https://logs.b244.ru/health` → `{"ok":true}`
- `curl -s -o /dev/null -w '%{http_code}' http://logs.b244.ru/health` → `301`
- сдача архива: `POST https://logs.b244.ru/upload` с `X-Report-Id` → `{"ok":true,...}`, файл появляется в `/root/workspaces/system/logs/ytdownloader/<id>.zip`