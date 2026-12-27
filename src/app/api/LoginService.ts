import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG } from './config';
import { storeSession } from './session';

class LoginService {
  /** Calls /auth/v1/ping (authenticated) and stores the returned userId. */
  async isLoggedIn(): Promise<boolean> {
    const accessToken = await AsyncStorage.getItem('accessToken');
    if (!accessToken) return false;

    try {
      const response = await fetch(`${API_CONFIG.AUTH_BASE_URL}/auth/v1/ping`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const userId = (await response.text()).trim();
      const isValidUUID =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
      if (isValidUUID) {
        await storeSession({ userId });
      }
      return isValidUUID;
    } catch (error) {
      console.error('isLoggedIn error:', error);
      return false;
    }
  }
}

export default LoginService;
