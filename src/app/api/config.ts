/**
 * Central API configuration for the Expense Tracker mobile app.
 *
 * All requests go to the Docker containers (no local code involved):
 *   authservice    -> 8080  (/auth/v1/signup, /login, /refreshToken, /ping)
 *   userservice    -> 8081  (/api/v1/users/:userId)
 *   expenseservice -> 9820  (/expense/v1/getExpense?user_id=...)
 *   dsservice      -> 8000  (/v1/ds/message)
 *
 * Android emulator: 10.0.2.2 reaches the host's localhost.
 * Physical phone (same Wi-Fi): replace 10.0.2.2 with your machine's LAN IP (e.g. 192.168.1.12).
 * Deployment: replace with your public host/load-balancer URL.
 */
export const API_CONFIG = {
  AUTH_BASE_URL: 'http://10.0.2.2:8080',
  USER_BASE_URL: 'http://10.0.2.2:8081',
  EXPENSE_BASE_URL: 'http://10.0.2.2:9820',
  DS_BASE_URL: 'http://10.0.2.2:8000',
};
