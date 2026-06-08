# Манифест МСП Омской области

Лендинг с формой подписи манифеста. Форма сохраняет заявки в CSV-таблицу:

```text
data/signatures.csv
```

## Запуск

```bash
node server.js
```

После запуска сайт доступен по адресу:

```text
http://localhost:4173
```

## Поля таблицы

- `id`
- `created_at`
- `full_name`
- `phone`
- `company`
- `city`
- `consent`
- `ip`
- `user_agent`
