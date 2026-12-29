import React, {useCallback, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ArrowLeft,
  ChevronRight,
  User,
  Mail,
  Phone,
  Bell,
  Target,
  Calendar,
  Users,
  Smartphone,
  LogOut,
  ShieldCheck,
} from 'lucide-react-native';
import {appTheme} from '../theme/appTheme';
import {getCurrentUserInfo, getProfile} from '../api/financeApi';
import {getUserId, clearSession} from '../api/session';
import {Card, AvatarCircle, BottomBar, PrimaryButton} from '../components/ui';

const Profile = ({navigation}: any) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [userId, setUserId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [autoRemind, setAutoRemind] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const uid = await getUserId();
        const [info, prof, autoVal] = await Promise.all([
          getCurrentUserInfo(),
          getProfile().catch(() => null),
          AsyncStorage.getItem('autoRemindEnabled'),
        ]);
        if (!active) return;
        setUserId(uid || '');
        setFirstName(info.firstName || '');
        setLastName(info.lastName || '');
        setEmail(info.email || '');
        setPhone(info.phoneNumber ? String(info.phoneNumber) : '');
        setUsername(info.username || '');
        const full = [info.firstName, info.lastName].filter(Boolean).join(' ').trim();
        setDisplayName(full || prof?.user_name || info.username || 'ExpenseTracker User');
        setAutoRemind(autoVal === null ? true : autoVal === 'true');
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  const toggleAutoRemind = async (val: boolean) => {
    setAutoRemind(val);
    await AsyncStorage.setItem('autoRemindEnabled', String(val));
  };

  const handleLogout = () => {
    Alert.alert('Log out?', 'You will need to log in again to see your expenses and plans.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await clearSession();
          navigation.reset({index: 0, routes: [{name: 'Login'}]});
        },
      },
    ]);
  };

  const MenuRow = ({
    IconComp,
    label,
    subtitle,
    color,
    bg,
    onPress,
    right,
  }: any) => (
    <TouchableOpacity style={styles.menuRow} onPress={onPress} disabled={!onPress} activeOpacity={0.7}>
      <View style={[styles.menuIconBox, {backgroundColor: bg}]}>
        <IconComp size={19} color={color} />
      </View>
      <View style={{flex: 1}}>
        <Text style={styles.menuLabel}>{label}</Text>
        {!!subtitle && <Text style={styles.menuSub}>{subtitle}</Text>}
      </View>
      {right !== undefined ? right : <ChevronRight size={20} color={appTheme.colors.muted} />}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={22} color={appTheme.colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile & Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* User hero */}
        <Card style={{alignItems: 'center', paddingVertical: 24}}>
          <AvatarCircle name={displayName} size={76} />
          <Text style={styles.userName}>{displayName}</Text>
          {!!username && <Text style={styles.userHandle}>@{username}</Text>}
          <View style={styles.proBadge}>
            <ShieldCheck size={13} color={appTheme.colors.green} />
            <Text style={styles.proBadgeText}>Your personal financial companion</Text>
          </View>
        </Card>

        {/* Account info */}
        <Text style={styles.sectionLabel}>Account details</Text>
        <Card style={{paddingVertical: 4}}>
          <View style={styles.infoRow}>
            <User size={18} color={appTheme.colors.primary} />
            <View style={{flex: 1, marginLeft: 12}}>
              <Text style={styles.infoLabel}>Full name</Text>
              <Text style={styles.infoValue}>
                {firstName || lastName ? `${firstName} ${lastName}`.trim() : 'Not provided'}
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Mail size={18} color={appTheme.colors.primary} />
            <View style={{flex: 1, marginLeft: 12}}>
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue}>{email || 'Not provided'}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Phone size={18} color={appTheme.colors.primary} />
            <View style={{flex: 1, marginLeft: 12}}>
              <Text style={styles.infoLabel}>Phone number</Text>
              <Text style={styles.infoValue}>{phone && phone !== '0' ? phone : 'Not provided'}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <View style={{flex: 1}}>
              <Text style={styles.infoLabel}>User ID</Text>
              <Text style={[styles.infoValue, {fontSize: 12}]} selectable>{userId || '—'}</Text>
            </View>
          </View>
        </Card>

        {/* Preferences */}
        <Text style={styles.sectionLabel}>Reminders & tracking</Text>
        <Card style={{paddingVertical: 4}}>
          <MenuRow
            IconComp={Bell}
            label="Auto-remind friends after 1 week"
            subtitle="Sends SMS automatically to unpaid dues, max once/day"
            color={appTheme.colors.amber}
            bg={appTheme.colors.amberBg}
            right={
              <Switch
                value={autoRemind}
                onValueChange={toggleAutoRemind}
                trackColor={{false: '#D1D5DB', true: '#A5B4FC'}}
                thumbColor={autoRemind ? appTheme.colors.primary : '#F4F3F4'}
              />
            }
          />
        </Card>

        <Text style={styles.sectionLabel}>Your tools</Text>
        <Card style={{paddingVertical: 4}}>
          <MenuRow
            IconComp={Target}
            label="Income & savings goals"
            subtitle="Update salary, rent, family support and dream goals"
            color={appTheme.colors.primary}
            bg={appTheme.colors.primaryLight}
            onPress={() => navigation.navigate('Onboarding', {firstTime: false})}
          />
          <View style={styles.divider} />
          <MenuRow
            IconComp={Calendar}
            label="Spending calendar"
            subtitle="Green / red / no-spend day view"
            color={appTheme.colors.green}
            bg={appTheme.colors.greenBg}
            onPress={() => navigation.navigate('Calendar')}
          />
          <View style={styles.divider} />
          <MenuRow
            IconComp={Users}
            label="Split bills & repayments"
            subtitle="Track who owes you and send reminders"
            color={appTheme.colors.purple}
            bg={appTheme.colors.purpleBg}
            onPress={() => navigation.navigate('Splits')}
          />
          <View style={styles.divider} />
          <MenuRow
            IconComp={Smartphone}
            label="Payment apps & SMS import"
            subtitle="PhonePe, Paytm, GPay, bank SMS inbox scan"
            color={appTheme.colors.teal}
            bg={appTheme.colors.tealBg}
            onPress={() => navigation.navigate('Platforms')}
          />
        </Card>

        <PrimaryButton
          title="Log out"
          icon={<LogOut size={18} color="#fff" />}
          color={appTheme.colors.red}
          onPress={handleLogout}
          style={{marginTop: 22, marginBottom: 20}}
        />
      </ScrollView>
      <BottomBar active="Home" />
    </SafeAreaView>
  );
};

export default Profile;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, gap: 8},
  backBtn: {padding: 6},
  headerTitle: {fontSize: 22, fontWeight: '800', color: appTheme.colors.text},
  scrollContent: {paddingHorizontal: 16, paddingBottom: 20},
  userName: {fontSize: 22, fontWeight: '800', color: appTheme.colors.text, marginTop: 12},
  userHandle: {fontSize: 14, color: appTheme.colors.muted, marginTop: 2},
  proBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: appTheme.colors.greenBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    marginTop: 12,
  },
  proBadgeText: {fontSize: 11.5, color: '#166534', fontWeight: '700'},
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: appTheme.colors.muted,
    marginTop: 18,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 12},
  infoLabel: {fontSize: 12, color: appTheme.colors.muted},
  infoValue: {fontSize: 15, fontWeight: '600', color: appTheme.colors.text, marginTop: 2},
  divider: {height: 1, backgroundColor: '#F3F4F6'},
  menuRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12},
  menuIconBox: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  menuLabel: {fontSize: 15, fontWeight: '700', color: appTheme.colors.text},
  menuSub: {fontSize: 12, color: appTheme.colors.muted, marginTop: 2},
});
