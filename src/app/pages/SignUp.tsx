import React, {useState} from 'react';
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
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Wallet, Eye, EyeOff, AlertCircle, ArrowLeft} from 'lucide-react-native';
import {API_CONFIG} from '../api/config';
import {storeSession} from '../api/session';
import {friendlyApiMessage, networkErrorMessage, validateSignup} from '../api/validation';
import {appTheme} from '../theme/appTheme';
import {PrimaryButton, SecondaryButton} from '../components/ui';

const SignUp = ({navigation}: any) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const clearError = () => setErrorMessage('');

  const showError = (message: string) => {
    setErrorMessage(message);
    Alert.alert('Check your details', message);
  };

  const validateAndSignUp = async () => {
    clearError();

    const validationError = validateSignup({
      username: userName,
      password,
      email,
      firstName,
      lastName,
      phoneNumber,
    });
    if (validationError) {
      showError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_CONFIG.AUTH_BASE_URL}/auth/v1/signup`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          email,
          phone_number: Number(phoneNumber) || 0,
          password,
          username: userName.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showError(friendlyApiMessage(response.status, data));
        return;
      }

      await storeSession({
        userId: data['userId'],
        accessToken: data['accessToken'],
        refreshToken: data['token'],
      });
      navigation.reset({index: 0, routes: [{name: 'Onboarding', params: {firstTime: true}}]});
    } catch (error) {
      showError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  };

  const gotoLogin = () => {
    clearError();
    navigation.navigate('Login');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.canGoBack() && navigation.goBack()} style={styles.backBtn}>
            <ArrowLeft size={22} color={appTheme.colors.text} />
          </TouchableOpacity>

          <View style={styles.logoBadge}>
            <Wallet size={26} color="#fff" />
          </View>
          <Text style={styles.brandName}>Create your account</Text>
          <Text style={styles.tagline}>Start tracking every rupee and reaching your goals</Text>

          <View style={styles.card}>
            <Text style={styles.heading}>Sign Up</Text>

            {!!errorMessage && (
              <View style={styles.errorBox}>
                <AlertCircle size={17} color={appTheme.colors.red} style={{marginTop: 1}} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            <View style={{flexDirection: 'row', gap: 10}}>
              <View style={{flex: 1}}>
                <Text style={styles.label}>First Name</Text>
                <TextInput
                  placeholder="Parth"
                  placeholderTextColor="#9CA3AF"
                  value={firstName}
                  onChangeText={t => {
                    setFirstName(t);
                    clearError();
                  }}
                  style={styles.textInput}
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.label}>Last Name</Text>
                <TextInput
                  placeholder="Kumar"
                  placeholderTextColor="#9CA3AF"
                  value={lastName}
                  onChangeText={t => {
                    setLastName(t);
                    clearError();
                  }}
                  style={styles.textInput}
                />
              </View>
            </View>

            <Text style={styles.label}>User Name *</Text>
            <TextInput
              placeholder="Choose a username"
              placeholderTextColor="#9CA3AF"
              value={userName}
              onChangeText={t => {
                setUserName(t);
                clearError();
              }}
              style={styles.textInput}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.label}>Password * (min 6 characters)</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                placeholder="Create a password"
                placeholderTextColor="#9CA3AF"
                value={password}
                onChangeText={t => {
                  setPassword(t);
                  clearError();
                }}
                style={styles.passwordInput}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(s => !s)} style={styles.eyeBtn}>
                {showPassword ? <EyeOff size={20} color={appTheme.colors.muted} /> : <Eye size={20} color={appTheme.colors.muted} />}
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Email</Text>
            <TextInput
              placeholder="you@example.com"
              placeholderTextColor="#9CA3AF"
              value={email}
              onChangeText={t => {
                setEmail(t);
                clearError();
              }}
              style={styles.textInput}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              placeholder="9876543210"
              placeholderTextColor="#9CA3AF"
              value={phoneNumber}
              onChangeText={t => {
                setPhoneNumber(t);
                clearError();
              }}
              style={styles.textInput}
              keyboardType="phone-pad"
            />

            <PrimaryButton
              title="Sign Up"
              loading={submitting}
              onPress={validateAndSignUp}
              style={{marginTop: 22}}
            />
            <SecondaryButton
              title="Already have an account? Login"
              color={appTheme.colors.primary}
              onPress={gotoLogin}
              style={{marginTop: 12}}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default SignUp;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  container: {paddingHorizontal: 20, paddingVertical: 14, paddingBottom: 32},
  backBtn: {padding: 4, alignSelf: 'flex-start', marginBottom: 6},
  logoBadge: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: appTheme.colors.primary,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandName: {fontSize: 25, fontWeight: '800', color: appTheme.colors.text, textAlign: 'center'},
  tagline: {fontSize: 13.5, color: appTheme.colors.muted, textAlign: 'center', marginTop: 4, marginBottom: 20},
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  heading: {fontSize: 22, fontWeight: '800', color: appTheme.colors.text, marginBottom: 6},
  errorBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: appTheme.colors.redBg,
    borderRadius: 12,
    padding: 11,
    marginTop: 10,
    marginBottom: 4,
  },
  errorText: {flex: 1, color: appTheme.colors.red, fontSize: 13, lineHeight: 18, fontWeight: '600'},
  label: {fontSize: 12.5, fontWeight: '700', color: appTheme.colors.textSecondary, marginBottom: 6, marginTop: 10},
  textInput: {
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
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
  passwordInput: {flex: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14.5, color: appTheme.colors.text},
  eyeBtn: {paddingHorizontal: 12},
});
