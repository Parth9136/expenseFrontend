import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Sparkles, Wallet, Target, ArrowLeft, CheckCircle2} from 'lucide-react-native';
import {appTheme} from '../theme/appTheme';
import {FinancialProfile, getProfile, parseBudgetText, saveProfile, getCurrentUserInfo} from '../api/financeApi';
import {formatINR, parseIndianAmount} from '../utils/format';
import {PrimaryButton, SecondaryButton, Card} from '../components/ui';

const todayPlus = (months: number): string => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const EXAMPLE_TEXT = 'I earn 60k a month, pay 15k rent, send 20k to my parents. I want a car of 10 lakh before my next birthday.';

const Onboarding = ({navigation, route}: any) => {
  const isFirstTime = route?.params?.firstTime ?? true;

  const [userName, setUserName] = useState('');
  const [income, setIncome] = useState('');
  const [rent, setRent] = useState('');
  const [family, setFamily] = useState('');
  const [otherFixed, setOtherFixed] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalAmount, setGoalAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [birthday, setBirthday] = useState('');
  const [freeText, setFreeText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [parseNotice, setParseNotice] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const profile = await getProfile();
        const info = await getCurrentUserInfo();
        const defaultName =
          [info.firstName, info.lastName].filter(Boolean).join(' ') || info.username || '';
        if (profile) {
          setUserName(profile.user_name || defaultName);
          setIncome(profile.monthly_income ? String(profile.monthly_income) : '');
          setRent(profile.rent_amount ? String(profile.rent_amount) : '');
          setFamily(profile.family_support_amount ? String(profile.family_support_amount) : '');
          setOtherFixed(profile.other_fixed_amount ? String(profile.other_fixed_amount) : '');
          setGoalName(profile.goal_name || '');
          setGoalAmount(profile.goal_amount ? String(profile.goal_amount) : '');
          setTargetDate(profile.target_date || '');
          setBirthday(profile.birthday || '');
        } else {
          setUserName(defaultName);
          setTargetDate(todayPlus(12));
        }
      } catch {
        // Non-blocking: user can still fill manually
      } finally {
        setLoadingExisting(false);
      }
    };
    load();
  }, []);

  const incomeNum = parseIndianAmount(income);
  const rentNum = parseIndianAmount(rent);
  const familyNum = parseIndianAmount(family);
  const otherNum = parseIndianAmount(otherFixed);
  const goalNum = parseIndianAmount(goalAmount);
  const fixedTotal = rentNum + familyNum + otherNum;
  const disposable = Math.max(0, incomeNum - fixedTotal);

  const applyParsed = (parsed: FinancialProfile) => {
    if (parsed.monthly_income !== undefined && parsed.monthly_income !== 0) setIncome(String(parsed.monthly_income));
    setRent(parsed.rent_amount ? String(parsed.rent_amount) : rent);
    setFamily(parsed.family_support_amount ? String(parsed.family_support_amount) : family);
    setOtherFixed(parsed.other_fixed_amount ? String(parsed.other_fixed_amount) : otherFixed);
    if (parsed.goal_name) setGoalName(parsed.goal_name);
    if (parsed.goal_amount) setGoalAmount(String(parsed.goal_amount));
    if (parsed.target_date) setTargetDate(parsed.target_date);
    if (parsed.target_description) setParseNotice(`Target understood as: ${parsed.target_description} (${parsed.target_date})`);
  };

  const handleAiFill = async () => {
    if (!freeText.trim()) {
      Alert.alert('Tell us about your money', 'Type a sentence like the example, or tap the example chip to try it.');
      return;
    }
    setParsing(true);
    setParseNotice('');
    try {
      const parsed = await parseBudgetText(freeText, birthday || undefined);
      applyParsed(parsed);
      setParseNotice(prev => prev || 'AI filled your details below. Review and tap Save & Build My Plan.');
    } catch (e: any) {
      Alert.alert('Could not auto-fill', e?.message || 'Please fill the fields manually below.');
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async () => {
    if (incomeNum <= 0) {
      Alert.alert('Monthly income needed', 'Please enter your monthly income (for example 60000 or 60k) so we can plan your budget.');
      return;
    }
    if (goalNum > 0 && targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())) {
      Alert.alert('Check target date', 'Please use YYYY-MM-DD format for target date (for example 2027-12-29).');
      return;
    }
    setSaving(true);
    try {
      await saveProfile({
        user_name: userName.trim(),
        monthly_income: incomeNum,
        rent_amount: rentNum,
        family_support_amount: familyNum,
        other_fixed_amount: otherNum,
        goal_name: goalName.trim(),
        goal_amount: goalNum,
        target_date: targetDate.trim(),
        target_description: '',
        birthday: birthday.trim(),
        onboarding_completed: true,
      });
      if (isFirstTime) {
        navigation.reset({index: 1, routes: [{name: 'Home'}, {name: 'Planner'}]});
      } else if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.reset({index: 0, routes: [{name: 'Home'}]});
      }
    } catch (e: any) {
      Alert.alert('Save failed', e?.message || 'Could not save your budget profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loadingExisting) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={appTheme.colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.topBar}>
          {!isFirstTime && (
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <ArrowLeft size={22} color={appTheme.colors.text} />
            </TouchableOpacity>
          )}
          <View style={{flex: 1}}>
            <Text style={styles.title}>{isFirstTime ? 'Let’s plan your money' : 'Edit income & goals'}</Text>
            <Text style={styles.subtitle}>
              Tell us what comes in and what’s fixed — we’ll protect essentials and plan for your dreams.
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Natural language card */}
          <Card style={styles.aiCard}>
            <View style={styles.aiHeader}>
              <Sparkles size={20} color={appTheme.colors.primary} />
              <Text style={styles.aiTitle}>Type it naturally (AI fills the form)</Text>
            </View>
            <TextInput
              style={styles.textArea}
              multiline
              numberOfLines={3}
              placeholder={EXAMPLE_TEXT}
              placeholderTextColor="#9CA3AF"
              value={freeText}
              onChangeText={setFreeText}
            />
            <View style={{flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8}}>
              <TouchableOpacity
                onPress={() => setFreeText(EXAMPLE_TEXT)}
                style={styles.chip}>
                <Text style={styles.chipText}>Use ₹60k + Car example</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  setFreeText('My salary is 85000, house rent 18000, 5000 EMI, I send 10000 home, want a bike of 2 lakh in 8 months.')
                }
                style={styles.chip}>
                <Text style={styles.chipText}>Use ₹85k + Bike example</Text>
              </TouchableOpacity>
            </View>
            <PrimaryButton
              title={parsing ? 'Reading your sentence...' : 'Fill details with AI'}
              loading={parsing}
              onPress={handleAiFill}
              icon={<Sparkles size={17} color="#fff" />}
              style={{marginTop: 12}}
            />
            {!!parseNotice && (
              <View style={styles.noticeBox}>
                <CheckCircle2 size={16} color={appTheme.colors.green} />
                <Text style={styles.noticeText}>{parseNotice}</Text>
              </View>
            )}
          </Card>

          {/* Fixed commitments */}
          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <Wallet size={20} color={appTheme.colors.primary} />
              <Text style={styles.cardTitle}>Income & fixed commitments</Text>
            </View>

            <Text style={styles.label}>Your name (for payment reminders)</Text>
            <TextInput
              style={styles.input}
              value={userName}
              onChangeText={setUserName}
              placeholder="e.g. Parth"
              placeholderTextColor="#9CA3AF"
            />

            <Text style={styles.label}>Monthly income * (take-home)</Text>
            <TextInput
              style={styles.input}
              value={income}
              onChangeText={setIncome}
              placeholder="e.g. 60000 or 60k"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
            />

            <View style={styles.twoCol}>
              <View style={{flex: 1, marginRight: 6}}>
                <Text style={styles.label}>Monthly rent</Text>
                <TextInput
                  style={styles.input}
                  value={rent}
                  onChangeText={setRent}
                  placeholder="e.g. 15000"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{flex: 1, marginLeft: 6}}>
                <Text style={styles.label}>Sent to parents</Text>
                <TextInput
                  style={styles.input}
                  value={family}
                  onChangeText={setFamily}
                  placeholder="e.g. 20000"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <Text style={styles.label}>Other fixed costs (EMIs, bills, subscriptions)</Text>
            <TextInput
              style={styles.input}
              value={otherFixed}
              onChangeText={setOtherFixed}
              placeholder="0"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
            />

            <View style={styles.livePreview}>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>Fixed commitments</Text>
                <Text style={styles.previewValue}>{formatINR(fixedTotal)}</Text>
              </View>
              <View style={[styles.previewRow, {marginTop: 6}]}>
                <Text style={[styles.previewLabel, {color: appTheme.colors.primary, fontWeight: '700'}]}>
                  Left for spending & savings
                </Text>
                <Text style={[styles.previewValue, {color: appTheme.colors.primary}]}>{formatINR(disposable)}</Text>
              </View>
            </View>
          </Card>

          {/* Goal */}
          <Card style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <Target size={20} color={appTheme.colors.purple} />
              <Text style={styles.cardTitle}>Savings goal (optional but powerful)</Text>
            </View>

            <View style={styles.twoCol}>
              <View style={{flex: 1, marginRight: 6}}>
                <Text style={styles.label}>Goal name</Text>
                <TextInput
                  style={styles.input}
                  value={goalName}
                  onChangeText={setGoalName}
                  placeholder="Car / Bike / Trip"
                  placeholderTextColor="#9CA3AF"
                />
              </View>
              <View style={{flex: 1, marginLeft: 6}}>
                <Text style={styles.label}>Goal cost</Text>
                <TextInput
                  style={styles.input}
                  value={goalAmount}
                  onChangeText={setGoalAmount}
                  placeholder="10 lakh"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <Text style={styles.label}>Target date (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={targetDate}
              onChangeText={setTargetDate}
              placeholder={todayPlus(12)}
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
            />
            <View style={{flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8}}>
              {[
                {label: '+6 months', months: 6},
                {label: '+1 year', months: 12},
                {label: '+2 years', months: 24},
              ].map(opt => (
                <TouchableOpacity key={opt.label} onPress={() => setTargetDate(todayPlus(opt.months))} style={styles.chip}>
                  <Text style={styles.chipText}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
              {birthday.length >= 5 && (
                <TouchableOpacity
                  onPress={() => {
                    const parts = birthday.split('-').map(Number);
                    const m = parts.length === 3 ? parts[1] : parts[0];
                    const d = parts.length === 3 ? parts[2] : parts[1];
                    const now = new Date();
                    let year = now.getFullYear();
                    const cand = new Date(year, m - 1, d);
                    if (cand <= now) year += 1;
                    setTargetDate(`${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
                    setParseNotice('Target set to your next birthday.');
                  }}
                  style={[styles.chip, {backgroundColor: appTheme.colors.purpleBg}]}>
                  <Text style={[styles.chipText, {color: appTheme.colors.purple}]}>Next birthday</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.label}>Your birthday (optional, MM-DD or YYYY-MM-DD — for “next birthday” goals)</Text>
            <TextInput
              style={styles.input}
              value={birthday}
              onChangeText={setBirthday}
              placeholder="e.g. 08-15"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
            />
          </Card>

          <PrimaryButton
            title={isFirstTime ? 'Save & Build My AI Plan' : 'Save changes'}
            loading={saving}
            onPress={handleSave}
            icon={<Target size={18} color="#fff" />}
            style={{marginBottom: 24, marginTop: 4}}
          />
          {isFirstTime && (
            <SecondaryButton
              title="Skip for now, go to Home"
              onPress={() => navigation.reset({index: 0, routes: [{name: 'Home'}]})}
              style={{marginBottom: 30}}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default Onboarding;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  loadingContainer: {flex: 1, backgroundColor: appTheme.colors.bg, alignItems: 'center', justifyContent: 'center'},
  topBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 10,
  },
  backBtn: {padding: 6, marginTop: 2},
  title: {fontSize: 25, fontWeight: '800', color: appTheme.colors.text},
  subtitle: {fontSize: 14, color: appTheme.colors.textSecondary, marginTop: 6, lineHeight: 20},
  scrollContent: {padding: 16, paddingTop: 8},
  aiCard: {backgroundColor: '#F5F3FF', borderColor: '#DDD6FE', marginBottom: 14},
  aiHeader: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10},
  aiTitle: {fontSize: 15, fontWeight: '700', color: appTheme.colors.primary},
  textArea: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    padding: 12,
    fontSize: 14.5,
    color: appTheme.colors.text,
    minHeight: 88,
    textAlignVertical: 'top',
  },
  chip: {
    backgroundColor: appTheme.colors.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipText: {fontSize: 12, fontWeight: '600', color: appTheme.colors.primary},
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: appTheme.colors.greenBg,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  noticeText: {flex: 1, fontSize: 12.5, color: '#166534', fontWeight: '500'},
  sectionCard: {marginBottom: 14},
  cardHeaderRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12},
  cardTitle: {fontSize: 16.5, fontWeight: '700', color: appTheme.colors.text},
  label: {fontSize: 13.5, fontWeight: '600', color: appTheme.colors.textSecondary, marginTop: 8, marginBottom: 6},
  input: {
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15.5,
    color: appTheme.colors.text,
  },
  twoCol: {flexDirection: 'row', alignItems: 'flex-start'},
  livePreview: {
    marginTop: 14,
    backgroundColor: appTheme.colors.primaryLight,
    borderRadius: 12,
    padding: 12,
  },
  previewRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  previewLabel: {fontSize: 13.5, color: appTheme.colors.textSecondary},
  previewValue: {fontSize: 16, fontWeight: '700', color: appTheme.colors.text},
});
