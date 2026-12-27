import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Session {
  userId: string;
  accessToken: string;
  refreshToken: string;
}

export const storeSession = async (session: Partial<Session>): Promise<void> => {
  if (session.userId) await AsyncStorage.setItem('userId', session.userId);
  if (session.accessToken) await AsyncStorage.setItem('accessToken', session.accessToken);
  if (session.refreshToken) await AsyncStorage.setItem('refreshToken', session.refreshToken);
};

export const getUserId = async (): Promise<string | null> =>
  AsyncStorage.getItem('userId');

export const clearSession = async (): Promise<void> => {
  await AsyncStorage.multiRemove(['userId', 'accessToken', 'refreshToken']);
};
