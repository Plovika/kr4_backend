# Запуск проекта

## 1. Запуск через Docker

Открыть PowerShell в папке проекта и выполнить:

```powershell
docker compose up --build
```

После запуска проверить, что приложение работает:

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:3000/api/meta"
```

---

# Проверка PostgreSQL

## Создать пользователя

```powershell
$body = @{
  first_name = "Ekaterina"
  last_name  = "Demina"
  age        = 20
} | ConvertTo-Json

Invoke-RestMethod `
  -Method POST `
  -Uri "http://localhost:3000/api/pg/users" `
  -ContentType "application/json" `
  -Body $body
```

## Получить всех пользователей

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:3000/api/pg/users"
```

## Получить пользователя по id

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:3000/api/pg/users/4"
```

## Изменить возраст пользователя

```powershell
$body = @{
  age = 21
} | ConvertTo-Json

Invoke-RestMethod `
  -Method PATCH `
  -Uri "http://localhost:3000/api/pg/users/4" `
  -ContentType "application/json" `
  -Body $body
```

## Удалить пользователя

```powershell
Invoke-RestMethod -Method DELETE -Uri "http://localhost:3000/api/pg/users/4"
```

---

# Проверка MongoDB

## Создать пользователя

```powershell
$body = @{
  first_name = "Ekaterina"
  last_name  = "Demina"
  age        = 20
} | ConvertTo-Json

Invoke-RestMethod `
  -Method POST `
  -Uri "http://localhost:3000/api/mongo/users" `
  -ContentType "application/json" `
  -Body $body
```

## Получить всех пользователей

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:3000/api/mongo/users"
```

## Получить пользователя по id

Вместо `<id>` подставить id созданного пользователя:

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:3000/api/mongo/users/1"
```

## Изменить возраст пользователя

```powershell
$body = @{
  age = 21
} | ConvertTo-Json

Invoke-RestMethod `
  -Method PATCH `
  -Uri "http://localhost:3000/api/mongo/users/1" `
  -ContentType "application/json" `
  -Body $body
```

## Удалить пользователя

```powershell
Invoke-RestMethod -Method DELETE -Uri "http://localhost:3000/api/mongo/users/1"
```

---

# Проверка авторизации и Redis-кэша

## Войти под администратором

```powershell
$body = @{
  username = "admin"
  password = "admin123"
} | ConvertTo-Json

$login = Invoke-RestMethod `
  -Method POST `
  -Uri "http://localhost:3000/api/auth/login" `
  -ContentType "application/json" `
  -Body $body
```

## Сохранить токен

```powershell
$T = $login.accessToken
```

## Проверить текущего пользователя

```powershell
Invoke-RestMethod `
  -Method GET `
  -Uri "http://localhost:3000/api/auth/me" `
  -Headers @{ Authorization = "Bearer $T" }
```

## Проверить Redis-кэш

Первый запрос:

```powershell
Invoke-RestMethod `
  -Method GET `
  -Uri "http://localhost:3000/api/users" `
  -Headers @{ Authorization = "Bearer $T" }
```

Второй запрос:

```powershell
Invoke-RestMethod `
  -Method GET `
  -Uri "http://localhost:3000/api/users" `
  -Headers @{ Authorization = "Bearer $T" }
```

---

# Проверка балансировки

Остановить обычный запуск:

```text
Ctrl + C
```

Запустить профиль балансировки:

```powershell
docker compose --profile lb up --build
```

Несколько раз отправить запрос:

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:8080/"
```

Остановить два backend-контейнера:

```powershell
docker compose stop backend1 backend2
```

Снова проверить запрос:

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:8080/"
```

---

# Остановка проекта

Остановить текущий запуск:

```text
Ctrl + C
```

Полностью остановить контейнеры:

```powershell
docker compose down
```

Полностью поднять контейнеры:

```powershell
docker compose up
```