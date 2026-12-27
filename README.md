# Expense Tracker — React Native Mobile App

Frontend for the Dockerized Expense-Tracker stack (`authservice`, `userservice`, `expenseservice`, `dsservice`). Based on `singhdevhub-lovepreet/expensetrackerapp` (`add/smsPermissionAndRead` branch), adapted to talk to **your own containers** instead of the tutorial's AWS load balancer.

## What it does

- **Sign Up / Login / Auto-login / Refresh token** → `authservice` (`8080`)
  - `POST /auth/v1/signup`, `POST /auth/v1/login`, `POST /auth/v1/refreshToken`, `GET /auth/v1/ping`
- **Profile** → `userservice` (`8081`), `GET /api/v1/users/:userId` (Kafka-created profile)
- **Spends list** → `expenseservice` (`9820`), `GET /expense/v1/getExpense?user_id=:userId`
- **SMS auto-detection (Android)** → native `SmsListenerModule` listens for `RECEIVE_SMS`, then posts the SMS body + `user_id` to `dsservice` (`8000`) `POST /v1/ds/message`, which uses Groq and publishes to Kafka `expense_service` → `expenseservice` saves it in PostgreSQL.

## 1. Start the Docker backend

```powershell
cd "F:\Placement Prep\Projects\Expense Tracker"
docker compose up -d
powershell -NoProfile -ExecutionPolicy Bypass -File "F:\Placement Prep\Projects\Expense Tracker\verify-all.ps1"
```

## 2. Point the app at your containers

Edit `src/app/api/config.ts`:

| Environment | `AUTH_BASE_URL` etc. |
|---|---|
| Android emulator | `http://10.0.2.2:<port>` (reaches host `localhost`) |
| Physical phone on same Wi-Fi | `http://<your-LAN-IP>:<port>` (e.g. `192.168.1.12`) |
| Deployed containers | `http://<your-public-host>:<port>` |

Ports: auth `8080`, user `8081`, expense `9820`, ds `8000`.

`android:usesCleartextTraffic="true"` is already set in `AndroidManifest.xml` so plain HTTP works with local Docker; switch to HTTPS when deploying.

## 3. Run the app

```powershell
cd "F:\Placement Prep\Projects\Expense Tracker\expenseFrontend"
npm install
npm start              # Metro bundler (keep running)
npm run android        # in a second terminal; requires Android Studio + SDK + emulator/device
```

On first launch, grant **RECEIVE_SMS** permission to test automatic SMS → expense extraction. You can also test the same flow from terminal with `verify-all.ps1`.

## Repo layout

This is a separate repository from the Java/Python services (`Expense-Tracker`, `userService`, `expenseService`, `dsService`), each of which has its own Dockerfile and image. Only the infrastructure (`docker-compose.yml`, `.env`, Dockerfiles) lives in the parent folder.
