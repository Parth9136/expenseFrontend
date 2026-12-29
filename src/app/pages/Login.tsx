import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Wallet, Eye, EyeOff, AlertCircle} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LoginService from '../api/LoginService';
import {API_CONFIG} from '../api/config';
import {storeSession} from '../api/session';
import {friendlyApiMessage, networkErrorMessage, validateLogin} from '../api/validation';
import {appTheme} from '../theme/appTheme';
import {PrimaryButton, SecondaryButton} from '../components/ui';

const Login = ({navigation}: any) => {
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const mountedRef = useRef(true);

  const clearError = () => setErrorMessage('');

  const showError = (message: string) => {
    setErrorMessage(message);
    Alert.alert('Login problem', message);
  };

  const refreshToken = async (): Promise<boolean> => {
    try {
      const refreshTokenValue = await AsyncStorage.getItem('refreshToken');
      if (!refreshTokenValue) return false;
      const response = await fetch(`${API_CONFIG.AUTH_BASE_URL}/auth/v1/refreshToken`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({token: refreshTokenValue}),
      });
      if (!response.ok) return false;
      const data = await response.json();
      if (!data['accessToken']) return false;
      await storeSession({
        userId: data['userId'],
        accessToken: data['accessToken'],
        refreshToken: data['token'],
      });
      return true;
    } catch {
      return false;
    }
  };

  const validateAndLogin = async () => {
    clearError();

    const validationError = validateLogin({username: userName, password});
    if (validationError) {
      showError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_CONFIG.AUTH_BASE_URL}/auth/v1/login`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: userName.trim(),
          password,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        await storeSession({
          userId: data['userId'],
          accessToken: data['accessToken'],
          refreshToken: data['token'],
        });
        navigation.reset({index: 0, routes: [{name: 'Home'}]});
      } else {
        showError(friendlyApiMessage(response.status, data, 'Incorrect User Name or Password.'));
      }
    } catch (error) {
      showError(networkErrorMessage());
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const gotoSignup = () => {
    clearError();
    navigation.navigate('SignUp');
  };

  useEffect(() => {
    mountedRef.current = true;
    const handleLogin = async () => {
      try {
        const loginService = new LoginService();
        const isLoggedIn = await loginService.isLoggedIn();
        if (!mountedRef.current) return;
        if (isLoggedIn) {
          navigation.reset({index: 0, routes: [{name: 'Home'}]});
          return;
        }
        const refreshed = await refreshToken();
        if (!mountedRef.current) return;
        if (refreshed) {
          navigation.reset({index: 0, routes: [{name: 'Home'}]});
          return;
        }
      } catch {
        // Fall through to login form
      } finally {
        if (mountedRef.current) setCheckingSession(false);
      }
    };
    handleLogin();
    return () => {
      mountedRef.current = false;
    };
  }, [navigation]);

  if (checkingSession) {
    return (
      <SafeAreaView style={styles.splash}>
        <View style={styles.logoBadge}>
          <Wallet size={30} color="#fff" />
        </View>
        <Text style={styles.splashTitle}>ExpenseTracker</Text>
        <ActivityIndicator color={appTheme.colors.primary} style={{marginTop: 20}} />
        <Text style={styles.splashSub}>Checking your session...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{flex: 1}}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.logoBadge}>
            <Wallet size={30} color="#fff" />
          </View>
          <Text style={styles.brandName}>ExpenseTracker</Text>
          <Text style={styles.tagline}>Your all-in-one money companion</Text>

          <View style={styles.card}>
            <Text style={styles.heading}>Welcome back</Text>
            <Text style={styles.subheading}>Log in to see your spending, plans and splits</Text>

            {!!errorMessage && (
              <View style={styles.errorBox}>
                <AlertCircle size={17} color={appTheme.colors.red} style={{marginTop: 1}} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            <Text style={styles.label}>User Name</Text>
            <TextInput
              placeholder="Enter your username"
              placeholderTextColor="#9CA3AF"
              value={userName}
              onChangeText={text => {
                setUserName(text);
                clearError();
              }}
              style={styles.textInput}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                placeholder="Enter your password"
                placeholderTextColor="#9CA3AF"
                value={password}
                onChangeText={text => {
                  setPassword(text);
                  clearError();
                }}
                style={styles.passwordInput}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(s => !s)} style={styles.eyeBtn}>
                {showPassword ? <EyeOff size={20} color={appTheme.colors.muted} /> : <Eye size={20} color={appTheme.colors.muted} />}
              </TouchableOpacity>
            </View>

            <PrimaryButton
              title="Login"
              loading={submitting}
              onPress={validateAndLogin}
              style={{marginTop: 22}}
            />
            <SecondaryButton
              title="Goto Signup"
              color={appTheme.colors.primary}
              onPress={gotoSignup}
              style={{marginTop: 12}}
            />
          </View>

          <TouchableOpacity
            style={styles.demoBox}
            onPress={() => {
              setUserName('parthdemo');
              setPassword('abcPass@1234');
              clearError();
            }}>
            <Text style={styles.demoTitle}>Try demo account</Text>
            <Text style={styles.demoText}>parthdemo / abcPass@1234 (tap to fill)</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default Login;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  splash: {flex: 1, backgroundColor: appTheme.colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24},
  splashTitle: {fontSize: 26, fontWeight: '800', color: appTheme.colors.text, marginTop: 14},
  splashSub: {fontSize: 13, color: appTheme.colors.muted, marginTop: 10},
  container: {flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 28},
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: appTheme.colors.primary,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  brandName: {fontSize: 28, fontWeight: '800', color: appTheme.colors.text, textAlign: 'center'},
  tagline: {fontSize: 14, color: appTheme.colors.muted, textAlign: 'center', marginTop: 4, marginBottom: 24},
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  heading: {fontSize: 24, fontWeight: '800', color: appTheme.colors.text},
  subheading: {fontSize: 13.5, color: appTheme.colors.muted, marginTop: 4, marginBottom: 18},
  errorBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: appTheme.colors.redBg,
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
  },
  errorText: {flex: 1, color: appTheme.colors.red, fontSize: 13, lineHeight: 18, fontWeight: '600'},
  label: {fontSize: 13, fontWeight: '700', color: appTheme.colors.textSecondary, marginBottom: 6, marginTop: 10},
  textInput: {
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: appTheme.colors.text,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 12,
  },
  passwordInput: {flex: 1, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: appTheme.colors.text},
  eyeBtn: {paddingHorizontal: 14},
  demoBox: {
    marginTop: 20,
    backgroundColor: appTheme.colors.primaryLight,
    borderRadius: 16,
    padding: 13,
    alignItems: 'center',
  },
  demoTitle: {fontSize: 13, fontWeight: '800', color: appTheme.colors.primary},
  demoText: {fontSize: 12.5, color: appTheme.colors.textSecondary, marginTop: 3},
});
