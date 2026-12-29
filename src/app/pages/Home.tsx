import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  DeviceEventEmitter,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {
  Calendar,
  Bell,
  Users,
  Sparkles,
  Plus,
  Smartphone,
  ChevronRight,
  Target,
  Wallet,
  ShieldCheck,
} from 'lucide-react-native';
import {appTheme, PLATFORM_BRANDS} from '../theme/appTheme';
import {
  getExpenses,
  getProfile,
  getCurrentUserInfo,
  addExpense,
  deleteExpense,
  FinancialProfile,
} from '../api/financeApi';
import {runAutoReminders, sendReminderSms, AutoRemindResult} from '../utils/smsHelper';
import {
  Transaction,
  formatINR,
  getMonthlyTotal,
  monthKeyOf,
  toDateObj,
  toLocalDateKey,
  isDebit,
  platformBucket,
  computeMonthlySpendBudget,
  parseIndianAmount,
} from '../utils/format';
import {Card, SectionHeader, BottomBar, AvatarCircle, TransactionRow, Pill, PrimaryButton} from '../components/ui';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const Home = ({navigation}: any) => {
  const [expenses, setExpenses] = useState<Transaction[]>([]);
  const [profile, setProfile] = useState<FinancialProfile | null>(null);
  const [displayName, setDisplayName] = useState('Friend');
  const [ownerName, setOwnerName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRemind, setAutoRemind] = useState<AutoRemindResult | null>(null);
  const [filter, setFilter] = useState<string>('All');
  const [error, setError] = useState('');

  // Add-expense modal state
  const [addModal, setAddModal] = useState(false);
  const [mAmount, setMAmount] = useState('');
  const [mMerchant, setMMerchant] = useState('');
  const [mCategory, setMCategory] = useState('Food');
  const [mPlatform, setMPlatform] = useState('PhonePe');
  const [mType, setMType] = useState<'debit' | 'credit'>('debit');
  const [mSaving, setMSaving] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError('');
    try {
      const [exp, prof, userInfo] = await Promise.all([
        getExpenses(),
        getProfile().catch(() => null),
        getCurrentUserInfo().catch(() => null),
      ]);
      setExpenses(exp);
      setProfile(prof);

      const firstName = userInfo?.firstName?.trim();
      const computedOwner = prof?.user_name?.trim() || (firstName ? `${firstName}` : '') || userInfo?.username || 'me';
      setOwnerName(computedOwner);
      setDisplayName(firstName || prof?.user_name?.split(' ')[0] || 'Friend');

      // Run automatic 1-week reminders in background (never blocks UI)
      runAutoReminders(computedOwner)
        .then(res => {
          setAutoRemind(res);
          if (res.sentCount > 0) {
            getExpenses().then(setExpenses).catch(() => {});
          }
        })
        .catch(() => {});
    } catch (e: any) {
      setError(e?.message || 'Could not load your expenses right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData]),
  );

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('expensesUpdated', () => {
      loadData(false);
    });
    return () => sub.remove();
  }, [loadData]);

  const now = new Date();
  const currentMonthKey = monthKeyOf(now);
  const monthLabel = `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;

  const monthDebits = useMemo(
    () => expenses.filter(e => isDebit(e) && monthKeyOf(toDateObj(e)) === currentMonthKey),
    [expenses, currentMonthKey],
  );
  const monthCredits = useMemo(
    () => expenses.filter(e => !isDebit(e) && monthKeyOf(toDateObj(e)) === currentMonthKey),
    [expenses, currentMonthKey],
  );

  const monthSpent = useMemo(() => getMonthlyTotal(expenses, currentMonthKey), [expenses, currentMonthKey]);
  const monthReceived = useMemo(
    () => monthCredits.reduce((s, e) => s + Number(e.amount || 0), 0),
    [monthCredits],
  );

  const budget = useMemo(() => computeMonthlySpendBudget(profile), [profile]);
  const dailyLimit = budget.dailyBudget > 0 ? budget.dailyBudget : 0;
  const remainingMonth = budget.monthlySpendBudget - monthSpent;
  const spentPct = budget.monthlySpendBudget > 0 ? Math.min(100, (monthSpent / budget.monthlySpendBudget) * 100) : 0;
  const overBudget = budget.monthlySpendBudget > 0 && monthSpent > budget.monthlySpendBudget;

  const platformTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of monthDebits) {
      const b = platformBucket(e.platform);
      map[b] = (map[b] || 0) + Number(e.amount || 0);
    }
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [monthDebits]);

  const insights = useMemo(() => {
    if (monthDebits.length === 0) {
      return [
        'No spending recorded this month yet. New bank/UPI SMS are captured automatically.',
        'You can also import past PhonePe / Paytm / GPay SMS from the Payment Apps tab.',
      ];
    }
    const catTotals: Record<string, number> = {};
    const dayTotals: Record<string, number> = {};
    for (const e of monthDebits) {
      const c = e.category || 'Other';
      catTotals[c] = (catTotals[c] || 0) + Number(e.amount || 0);
      const dk = toLocalDateKey(toDateObj(e));
      dayTotals[dk] = (dayTotals[dk] || 0) + Number(e.amount || 0);
    }
    const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
    const topDay = Object.entries(dayTotals).sort((a, b) => b[1] - a[1])[0];
    const list: string[] = [];
    if (topCat) {
      const pct = Math.round((topCat[1] / monthSpent) * 100);
      list.push(`${topCat[0]} is your biggest category this month at ${formatINR(topCat[1])} (${pct}% of total spend).`);
    }
    if (topDay) {
      const d = new Date(`${topDay[0]}T00:00:00`);
      list.push(`Highest single-day spend was ${formatINR(topDay[1])} on ${d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short'})}.`);
    }
    if (dailyLimit > 0) {
      list.push(`Your goal-friendly daily budget is ${formatINR(dailyLimit)} — open the Calendar to see green vs red days.`);
    } else {
      list.push('Set your income & goal to unlock a personalized daily budget on your calendar.');
    }
    return list;
  }, [monthDebits, monthSpent, dailyLimit]);

  const filteredTransactions = useMemo(() => {
    let list = expenses;
    if (filter === 'Credits') list = expenses.filter(e => !isDebit(e));
    else if (filter !== 'All') list = expenses.filter(e => (e.category || 'Other') === filter);
    return list.slice(0, 12);
  }, [expenses, filter]);

  const handleQuickAdd = async () => {
    const amount = parseIndianAmount(mAmount);
    if (amount <= 0) {
      Alert.alert('Enter an amount', 'Please enter a valid amount (for example 200 or 150.50).');
      return;
    }
    setMSaving(true);
    try {
      await addExpense({
        amount,
        merchant: mMerchant.trim() || (mType === 'credit' ? 'Money received' : 'Manual expense'),
        category: mType === 'credit' ? 'Transfer' : mCategory,
        platform: mPlatform,
        transaction_type: mType,
      });
      setAddModal(false);
      setMAmount('');
      setMMerchant('');
      loadData(true);
    } catch (e: any) {
      Alert.alert('Could not add transaction', e?.message || 'Please try again.');
    } finally {
      setMSaving(false);
    }
  };

  const handleRemindAll = async () => {
    const due = autoRemind?.needsAttention || [];
    let ok = 0;
    const errors: string[] = [];
    for (const p of due.slice(0, 5)) {
      try {
        await sendReminderSms(p, ownerName);
        ok++;
      } catch (e: any) {
        errors.push(e?.message || 'Failed');
        break;
      }
    }
    loadData(true);
    if (errors.length > 0 && ok === 0) {
      Alert.alert('SMS reminder not sent', `${errors[0]}\n\nTip: You can also remind via WhatsApp or Share inside Splits.`);
    } else {
      Alert.alert('Reminders sent', `Sent ${ok} SMS reminder(s).`);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={{flex: 1}}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={appTheme.colors.primary} />
          }
          showsVerticalScrollIndicator={false}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <View style={styles.topLeft}>
              <AvatarCircle name={displayName} size={44} />
              <View>
                <Text style={styles.greeting}>Hello, {displayName}</Text>
                <Text style={styles.tagline}>Your all-in-one money companion</Text>
              </View>
            </View>
            <View style={styles.topActions}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => navigation.navigate('Calendar')}
                accessibilityLabel="Open spending calendar">
                <Calendar size={21} color={appTheme.colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => navigation.navigate('Splits')}>
                <Bell size={21} color={appTheme.colors.textSecondary} />
                {!!autoRemind?.dueCount && autoRemind.dueCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{autoRemind.dueCount > 9 ? '9+' : autoRemind.dueCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => navigation.navigate('Profile')} accessibilityLabel="Profile">
                <AvatarCircle name={displayName} size={38} />
              </TouchableOpacity>
            </View>
          </View>

          {!!error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={() => loadData(false)}>
                <Text style={[styles.errorText, {fontWeight: '800', marginLeft: 10}]}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Hero spend card */}
          <View style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <View>
                <Text style={styles.heroLabel}>Spent this month</Text>
                <Text style={styles.heroMonth}>{monthLabel}</Text>
              </View>
              <TouchableOpacity style={styles.heroCalBtn} onPress={() => navigation.navigate('Calendar')}>
                <Calendar size={15} color="#fff" />
                <Text style={styles.heroCalBtnText}>Calendar</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.heroAmount}>{formatINR(monthSpent, monthSpent % 1 !== 0 ? 2 : 0)}</Text>

            {budget.monthlySpendBudget > 0 ? (
              <>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {width: `${spentPct}%`, backgroundColor: overBudget ? '#F87171' : '#34D399'},
                    ]}
                  />
                </View>
                <View style={styles.heroStatsRow}>
                  <Text style={styles.heroStatText}>
                    {overBudget
                      ? `Over budget by ${formatINR(Math.abs(remainingMonth))}`
                      : `Left to spend: ${formatINR(remainingMonth)}`}
                  </Text>
                  <Text style={styles.heroStatText}>
                    Limit {formatINR(budget.monthlySpendBudget)}
                  </Text>
                </View>
              </>
            ) : (
              <Text style={styles.heroSubText}>
                {monthDebits.length} payment{monthDebits.length === 1 ? '' : 's'} tracked via SMS & manual entries
              </Text>
            )}

            <View style={styles.heroChipsRow}>
              <View style={styles.heroChip}>
                <Wallet size={14} color="#C7D2FE" />
                <Text style={styles.heroChipText}>
                  Daily budget: {dailyLimit > 0 ? `${formatINR(dailyLimit)}/day` : !profile?.monthly_income ? 'Set income' : 'Over-committed'}
                </Text>
              </View>
              {monthReceived > 0 && (
                <View style={[styles.heroChip, {backgroundColor: 'rgba(52,211,153,0.18)'}]}>
                  <Text style={[styles.heroChipText, {color: '#6EE7B7'}]}>
                    Received: {formatINR(monthReceived)}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Onboarding prompt or budget breakdown */}
          {!profile?.onboarding_completed ? (
            <TouchableOpacity
              style={styles.onboardBanner}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Onboarding', {firstTime: false})}>
              <View style={{flex: 1, marginRight: 10}}>
                <Text style={styles.onboardTitle}>Set up your income & goals (1 min)</Text>
                <Text style={styles.onboardSub}>
                  Tell us your income, rent & what you send parents — get a personal daily budget and AI plan.
                </Text>
              </View>
              <ChevronRight size={22} color={appTheme.colors.primary} />
            </TouchableOpacity>
          ) : (
            <View style={styles.miniStatsRow}>
              <Card style={styles.miniStatCard}>
                <Text style={styles.miniStatLabel}>Fixed costs</Text>
                <Text style={styles.miniStatValue}>{formatINR(budget.fixedTotal)}</Text>
              </Card>
              <Card style={styles.miniStatCard}>
                <Text style={styles.miniStatLabel}>Goal / month</Text>
                <Text style={[styles.miniStatValue, {color: appTheme.colors.purple}]}>
                  {budget.goalMonthly > 0 ? formatINR(budget.goalMonthly) : '—'}
                </Text>
              </Card>
              <TouchableOpacity style={{flex: 1}} onPress={() => navigation.navigate('Onboarding', {firstTime: false})}>
                <Card style={styles.miniStatCard}>
                  <Text style={styles.miniStatLabel}>Edit budget</Text>
                  <Text style={[styles.miniStatValue, {color: appTheme.colors.primary, fontSize: 14}]}>
                    Income & goals
                  </Text>
                </Card>
              </TouchableOpacity>
            </View>
          )}

          {/* Auto reminder banners */}
          {!!autoRemind && autoRemind.sentCount > 0 && (
            <View style={[styles.remindBanner, {backgroundColor: appTheme.colors.greenBg, borderColor: '#86EFAC'}]}>
              <ShieldCheck size={20} color={appTheme.colors.green} />
              <Text style={[styles.remindText, {color: '#166534'}]}>
                Auto-sent SMS reminder to {autoRemind.sentNames.join(', ')} for unpaid bills past due date.
              </Text>
            </View>
          )}
          {!!autoRemind && autoRemind.dueCount > 0 && (
            <Card style={styles.dueCard}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8}}>
                <Bell size={20} color={appTheme.colors.red} />
                <Text style={styles.dueTitle}>
                  {autoRemind.dueCount} friend due{autoRemind.dueCount === 1 ? '' : 's'} pending (1 week+)
                </Text>
              </View>
              <Text style={styles.dueSub}>
                {autoRemind.enabled
                  ? 'Automatic SMS reminders are ON. Send now manually or remind via WhatsApp in Splits.'
                  : 'Auto reminders are OFF — turn them on or remind now from Splits.'}
              </Text>
              <View style={{flexDirection: 'row', gap: 8, marginTop: 10}}>
                <TouchableOpacity style={styles.duePrimaryBtn} onPress={handleRemindAll}>
                  <Text style={styles.duePrimaryBtnText}>Send SMS now</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dueSecondaryBtn} onPress={() => navigation.navigate('Splits')}>
                  <Text style={styles.dueSecondaryBtnText}>Open Splits</Text>
                </TouchableOpacity>
              </View>
            </Card>
          )}

          {/* Quick actions */}
          <View style={styles.quickGrid}>
            {[
              {label: 'Split a bill', Icon: Users, color: '#7C3AED', bg: '#F3E8FF', onPress: () => navigation.navigate('Splits', {openCreate: true})},
              {label: 'AI Budget Plan', Icon: Sparkles, color: '#4F46E5', bg: '#EEF2FF', onPress: () => navigation.navigate('Planner')},
              {label: 'Add Expense', Icon: Plus, color: '#16A34A', bg: '#DCFCE7', onPress: () => { setMType('debit'); setAddModal(true); }},
              {label: 'Payment Apps', Icon: Smartphone, color: '#0D9488', bg: '#CCFBF1', onPress: () => navigation.navigate('Platforms')},
            ].map(item => (
              <TouchableOpacity key={item.label} style={styles.quickTile} onPress={item.onPress} activeOpacity={0.8}>
                <View style={[styles.quickIconBox, {backgroundColor: item.bg}]}>
                  <item.Icon size={22} color={item.color} />
                </View>
                <Text style={styles.quickLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Multi-platform strip */}
          <SectionHeader
            title="Payment apps & cards"
            subtitle="This month's spend across PhonePe, Paytm, GPay & banks"
            right={
              <TouchableOpacity onPress={() => navigation.navigate('Platforms')}>
                <Text style={styles.linkText}>View all</Text>
              </TouchableOpacity>
            }
          />
          {platformTotals.length === 0 ? (
            <Card>
              <Text style={styles.emptyText}>
                No platform spend this month yet. Import past payment SMS or add a transaction to see PhonePe, Paytm and bank breakdowns.
              </Text>
            </Card>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 10, paddingBottom: 2}}>
              {platformTotals.map(([plat, total]) => {
                const brand = PLATFORM_BRANDS[plat] || {color: '#374151', bg: '#F3F4F6'};
                return (
                  <TouchableOpacity key={plat} onPress={() => navigation.navigate('Platforms')}>
                    <Card style={styles.platformCard}>
                      <View style={[styles.platformDot, {backgroundColor: brand.bg}]}>
                        <Text style={[styles.platformInitial, {color: brand.color}]}>{plat[0]}</Text>
                      </View>
                      <Text style={styles.platformName} numberOfLines={1}>{plat}</Text>
                      <Text style={styles.platformAmount}>{formatINR(total)}</Text>
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Real insights */}
          <View style={{marginTop: 20}}>
            <SectionHeader title="Your spending insights" subtitle="Computed from your real transactions" />
            <Card style={{gap: 10}}>
              {insights.map((line, idx) => (
                <View key={idx} style={{flexDirection: 'row', gap: 10, alignItems: 'flex-start'}}>
                  <View style={[styles.bullet, {backgroundColor: idx === 0 ? appTheme.colors.primary : appTheme.colors.green}]} />
                  <Text style={styles.insightText}>{line}</Text>
                </View>
              ))}
              {budget.goalMonthly > 0 && (
                <TouchableOpacity
                  onPress={() => navigation.navigate('Planner')}
                  style={styles.goalTeaser}>
                  <Target size={18} color={appTheme.colors.purple} />
                  <Text style={styles.goalTeaserText}>
                    {profile?.goal_name || 'Goal'}: saving {formatINR(budget.goalMonthly)}/mo — view AI plan
                  </Text>
                  <ChevronRight size={16} color={appTheme.colors.purple} />
                </TouchableOpacity>
              )}
            </Card>
          </View>

          {/* Recent transactions */}
          <View style={{marginTop: 20}}>
            <SectionHeader
              title="Recent transactions"
              subtitle={filter === 'All' ? 'Long-press any transaction to delete it' : `Filtered by ${filter}`}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, marginBottom: 12}}>
              {['All', 'Credits', 'Food', 'Travel', 'Shopping', 'Bills', 'Groceries', 'Entertainment'].map(chip => (
                <TouchableOpacity
                  key={chip}
                  onPress={() => setFilter(chip)}
                  style={[styles.filterChip, filter === chip && styles.filterChipActive]}>
                  <Text style={[styles.filterChipText, filter === chip && styles.filterChipTextActive]}>{chip}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {loading ? (
              <Card style={{alignItems: 'center', paddingVertical: 28}}>
                <ActivityIndicator color={appTheme.colors.primary} />
                <Text style={[styles.emptyText, {marginTop: 8}]}>Loading your expenses...</Text>
              </Card>
            ) : filteredTransactions.length === 0 ? (
              <Card>
                <Text style={styles.emptyText}>
                  Nothing here yet. SMS from your bank or PhonePe/Paytm will appear here automatically.
                </Text>
              </Card>
            ) : (
              <Card style={{paddingVertical: 4}}>
                {filteredTransactions.map((item, idx) => (
                  <View key={item.external_id || idx} style={idx === filteredTransactions.length - 1 ? {borderBottomWidth: 0} : undefined}>
                    <TransactionRow
                      item={item}
                      onLongPress={() => {
                        if (!item.external_id) return;
                        Alert.alert('Delete transaction?', `Remove ${item.merchant} (${formatINR(item.amount)})?`, [
                          {text: 'Cancel', style: 'cancel'},
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => deleteExpense(item.external_id!).then(() => loadData(false)).catch(() => {}),
                          },
                        ]);
                      }}
                    />
                  </View>
                ))}
              </Card>
            )}
          </View>
        </ScrollView>
        <BottomBar active="Home" />
      </View>

      {/* Add Expense Modal */}
      <Modal visible={addModal} animationType="slide" transparent onRequestClose={() => setAddModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Add transaction</Text>
            <View style={{flexDirection: 'row', gap: 8, marginBottom: 12}}>
              {(['debit', 'credit'] as const).map(t => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setMType(t)}
                  style={[styles.typeBtn, mType === t && {backgroundColor: t === 'debit' ? appTheme.colors.red : appTheme.colors.green}]}>
                  <Text style={[styles.typeBtnText, mType === t && {color: '#fff'}]}>
                    {t === 'debit' ? 'Expense (Paid)' : 'Money received'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="Amount (e.g. 450)"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={mAmount}
              onChangeText={setMAmount}
            />
            <TextInput
              style={styles.modalInput}
              placeholder={mType === 'credit' ? 'Received from (e.g. Rahul)' : 'Merchant (e.g. Rapido, Zomato)'}
              placeholderTextColor="#9CA3AF"
              value={mMerchant}
              onChangeText={setMMerchant}
            />
            {mType === 'debit' && (
              <>
                <Text style={styles.modalLabel}>Category</Text>
                <View style={styles.pillWrap}>
                  {['Food', 'Travel', 'Groceries', 'Shopping', 'Bills', 'Entertainment', 'Other'].map(c => (
                    <TouchableOpacity
                      key={`btn-${c}`}
                      onPress={() => setMCategory(c)}
                      style={[styles.selectChip, mCategory === c && styles.selectChipActive]}>
                      <Text style={[styles.selectChipText, mCategory === c && {color: '#fff'}]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
            <Text style={styles.modalLabel}>Paid via / platform</Text>
            <View style={styles.pillWrap}>
              {['PhonePe', 'Paytm', 'Google Pay', 'Credit Card', 'Bank', 'Cash'].map(p => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setMPlatform(p)}
                  style={[styles.selectChip, mPlatform === p && styles.selectChipActive]}>
                  <Text style={[styles.selectChipText, mPlatform === p && {color: '#fff'}]}>{p}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <PrimaryButton title="Save transaction" loading={mSaving} onPress={handleQuickAdd} style={{marginTop: 16}} />
            <TouchableOpacity onPress={() => setAddModal(false)} style={{padding: 12, alignItems: 'center'}}>
              <Text style={{color: appTheme.colors.muted, fontWeight: '600'}}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default Home;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  scrollContent: {paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24},
  topBar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16},
  topLeft: {flexDirection: 'row', alignItems: 'center', gap: 10},
  greeting: {fontSize: 18, fontWeight: '800', color: appTheme.colors.text},
  tagline: {fontSize: 12, color: appTheme.colors.muted, marginTop: 1},
  topActions: {flexDirection: 'row', alignItems: 'center', gap: 8},
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: appTheme.colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {color: '#fff', fontSize: 10, fontWeight: '800'},
  errorBanner: {
    flexDirection: 'row',
    backgroundColor: appTheme.colors.redBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorText: {color: appTheme.colors.red, fontSize: 13, flexShrink: 1},
  heroCard: {
    backgroundColor: appTheme.colors.navy,
    borderRadius: 24,
    padding: 20,
    marginBottom: 14,
  },
  heroHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  heroLabel: {color: '#C7D2FE', fontSize: 13, fontWeight: '600'},
  heroMonth: {color: '#E0E7FF', fontSize: 12, marginTop: 2},
  heroCalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroCalBtnText: {color: '#fff', fontSize: 12, fontWeight: '600'},
  heroAmount: {color: '#fff', fontSize: 38, fontWeight: '800', marginTop: 12, letterSpacing: -0.5},
  heroSubText: {color: '#C7D2FE', fontSize: 13, marginTop: 6},
  progressTrack: {height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.16)', marginTop: 14, overflow: 'hidden'},
  progressFill: {height: 8, borderRadius: 4},
  heroStatsRow: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 8},
  heroStatText: {color: '#E0E7FF', fontSize: 12, fontWeight: '600'},
  heroChipsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16},
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroChipText: {color: '#E0E7FF', fontSize: 12, fontWeight: '600'},
  onboardBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appTheme.colors.primaryLight,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
  },
  onboardTitle: {fontSize: 14.5, fontWeight: '700', color: appTheme.colors.primary},
  onboardSub: {fontSize: 12.5, color: appTheme.colors.textSecondary, marginTop: 3, lineHeight: 18},
  miniStatsRow: {flexDirection: 'row', gap: 8, marginBottom: 14},
  miniStatCard: {flex: 1, padding: 12},
  miniStatLabel: {fontSize: 11.5, color: appTheme.colors.muted, marginBottom: 4},
  miniStatValue: {fontSize: 15, fontWeight: '800', color: appTheme.colors.text},
  remindBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  remindText: {flex: 1, fontSize: 13, fontWeight: '600'},
  dueCard: {borderColor: '#FECACA', backgroundColor: '#FFF8F8', marginBottom: 12},
  dueTitle: {fontSize: 15, fontWeight: '700', color: appTheme.colors.text},
  dueSub: {fontSize: 12.5, color: appTheme.colors.textSecondary, lineHeight: 18},
  duePrimaryBtn: {
    backgroundColor: appTheme.colors.red,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  duePrimaryBtnText: {color: '#fff', fontWeight: '700', fontSize: 13},
  dueSecondaryBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  dueSecondaryBtnText: {color: appTheme.colors.text, fontWeight: '600', fontSize: 13},
  quickGrid: {flexDirection: 'row', gap: 10, marginBottom: 22},
  quickTile: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    paddingVertical: 13,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  quickIconBox: {width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  quickLabel: {fontSize: 11.5, fontWeight: '700', color: appTheme.colors.text, textAlign: 'center'},
  linkText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 13},
  platformCard: {width: 128, padding: 12},
  platformDot: {width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  platformInitial: {fontWeight: '800', fontSize: 16},
  platformName: {fontSize: 12, fontWeight: '600', color: appTheme.colors.textSecondary},
  platformAmount: {fontSize: 16, fontWeight: '800', color: appTheme.colors.text, marginTop: 2},
  emptyText: {fontSize: 13.5, color: appTheme.colors.muted, lineHeight: 20},
  bullet: {width: 8, height: 8, borderRadius: 4, marginTop: 7},
  insightText: {flex: 1, fontSize: 13.5, color: appTheme.colors.text, lineHeight: 20},
  goalTeaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: appTheme.colors.purpleBg,
    borderRadius: 12,
    padding: 10,
    marginTop: 4,
  },
  goalTeaserText: {flex: 1, fontSize: 12.5, fontWeight: '600', color: appTheme.colors.purple},
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  filterChipActive: {backgroundColor: appTheme.colors.primary, borderColor: appTheme.colors.primary},
  filterChipText: {fontSize: 12.5, fontWeight: '600', color: appTheme.colors.textSecondary},
  filterChipTextActive: {color: '#fff'},
  modalBackdrop: {flex: 1, backgroundColor: 'rgba(17,24,39,0.5)', justifyContent: 'flex-end'},
  modalSheet: {backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20},
  modalTitle: {fontSize: 20, fontWeight: '800', color: appTheme.colors.text, marginBottom: 14},
  modalInput: {
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: appTheme.colors.text,
    marginBottom: 10,
  },
  modalLabel: {fontSize: 13, fontWeight: '600', color: appTheme.colors.textSecondary, marginTop: 4, marginBottom: 6},
  typeBtn: {flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: appTheme.colors.bg, alignItems: 'center'},
  typeBtnText: {fontWeight: '700', fontSize: 14, color: appTheme.colors.textSecondary},
  pillWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: appTheme.colors.bg,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  selectChipActive: {backgroundColor: appTheme.colors.primary, borderColor: appTheme.colors.primary},
  selectChipText: {fontSize: 12.5, fontWeight: '600', color: appTheme.colors.textSecondary},
});
