import React, {useEffect} from 'react';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {NativeModules, DeviceEventEmitter} from 'react-native';
import {enableScreens} from 'react-native-screens';
import {GluestackUIProvider} from '@gluestack-ui/themed';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import Home from './src/app/pages/Home';
import SignUp from './src/app/pages/SignUp';
import Login from './src/app/pages/Login';
import Profile from './src/app/pages/Profile';
import Onboarding from './src/app/pages/Onboarding';
import CalendarScreen from './src/app/pages/CalendarScreen';
import PlannerScreen from './src/app/pages/PlannerScreen';
import SplitsScreen from './src/app/pages/SplitsScreen';
import PlatformsScreen from './src/app/pages/PlatformsScreen';
import {API_CONFIG} from './src/app/api/config';
import {getUserId} from './src/app/api/session';
import {requestSmsPermissions} from './src/app/utils/smsHelper';

enableScreens(true);

export type RootStackParamList = {
  Login: undefined;
  SignUp: undefined;
  Onboarding: {firstTime?: boolean} | undefined;
  Home: undefined;
  Calendar: undefined;
  Planner: undefined;
  Splits: {openCreate?: boolean} | undefined;
  Platforms: undefined;
  Profile: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Deterministic FNV-1a hash so duplicate SMS broadcasts are deduplicated cleanly. */
const hashString = (input: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
};

const sendSmsToPipeline = async (rawMessage: string, sender: string, timestamp?: number) => {
  try {
    const messageBody = String(rawMessage || '').trim();
    if (!messageBody) return;

    // Never ingest our own reminder SMS back into expenses
    const lower = messageBody.toLowerCase();
    if (lower.includes('u still need to pay') || lower.includes('- expensetracker')) {
      return;
    }

    const userId = await getUserId();
    if (!userId) {
      console.log('SMS received but no user logged in; ignoring.');
      return;
    }

    const ts = timestamp && timestamp > 0 ? Math.round(timestamp) : Date.now();
    const externalId = `live_${userId}_${hashString(`${sender}_${ts}_${messageBody}`)}`;

    const response = await fetch(`${API_CONFIG.DS_BASE_URL}/v1/ds/message`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        message: messageBody,
        user_id: userId,
        timestamp: ts,
        external_id: externalId,
      }),
    });

    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      console.log('SMS expense parsed & published:', data.merchant, data.amount);
      // Tell Home / Platforms / Splits screens to refresh automatically
      setTimeout(() => DeviceEventEmitter.emit('expensesUpdated'), 1800);
      setTimeout(() => DeviceEventEmitter.emit('expensesUpdated'), 4500);
    } else {
      console.log('SMS skipped by parser (HTTP ' + response.status + ')');
    }
  } catch (error) {
    console.error('Error processing incoming SMS:', error);
  }
};

function App(): React.JSX.Element {
  useEffect(() => {
    let subscriber: {remove: () => void} | null = null;

    const initSms = async () => {
      const perms = await requestSmsPermissions();
      try {
        // Explicitly initialize native module so its BroadcastReceiver registers immediately
        NativeModules.SmsListenerModule?.startListeningToSMS?.();
      } catch (e) {
        console.log('startListeningToSMS error:', e);
      }

      if (perms.receive) {
        subscriber = DeviceEventEmitter.addListener('onSMSReceived', raw => {
          try {
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (parsed && parsed.messageBody) {
              sendSmsToPipeline(parsed.messageBody, parsed.senderPhoneNumber || '', Number(parsed.timestamp));
            }
          } catch (err) {
            console.error('Error parsing SMS event payload:', err);
          }
        });
      }
    };

    initSms();
    return () => {
      subscriber?.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <GluestackUIProvider>
        <NavigationContainer>
          <Stack.Navigator id={undefined} initialRouteName="Login" screenOptions={{headerShown: false}}>
            <Stack.Screen name="Login" component={Login} />
            <Stack.Screen name="SignUp" component={SignUp} />
            <Stack.Screen name="Onboarding" component={Onboarding} />
            <Stack.Screen name="Home" component={Home} />
            <Stack.Screen name="Calendar" component={CalendarScreen} />
            <Stack.Screen name="Planner" component={PlannerScreen} />
            <Stack.Screen name="Splits" component={SplitsScreen} />
            <Stack.Screen name="Platforms" component={PlatformsScreen} />
            <Stack.Screen name="Profile" component={Profile} />
          </Stack.Navigator>
        </NavigationContainer>
      </GluestackUIProvider>
    </SafeAreaProvider>
  );
}

export default App;
