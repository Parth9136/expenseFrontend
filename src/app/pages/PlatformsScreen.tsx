import React, {useCallback, useMemo, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  PermissionsAndroid,
  Platform,
  NativeModules,
  Alert,
  RefreshControl,
  ActivityIndicator,
  DeviceEventEmitter,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Smartphone,
  RefreshCw,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react-native';
import {appTheme, PLATFORM_BRANDS} from '../theme/appTheme';
import {API_CONFIG} from '../api/config';
import {getExpenses} from '../api/financeApi';
import {getUserId} from '../api/session';
import {
  Transaction,
  formatINR,
  getMonthlyTotal,
  monthKeyOf,
  platformBucket,
  isDebit,
} from '../utils/format';
import {Card, BottomBar, TransactionRow, Pill} from '../components/ui';

const SmsNative = NativeModules.SmsListenerModule;

const BRAND_LIST = [
  'PhonePe',
  'Paytm',
  'Google Pay',
  'BHIM',
  'Amazon Pay',
  'Credit Card',
  'ICICI Bank',
  'HDFC Bank',
  'SBI',
  'Bank',
];

const SAMPLE_SMS = [
  {
    label: 'PhonePe debit',
    text: 'Dear Customer, Rs.499.00 debited from A/c XX4521 on 29-12-26 via PhonePe UPI to Zomato. Avl Bal Rs.12,340.50.',
  },
  {
    label: 'Paytm / Rapido',
    text: 'Rs 200.00 paid via Paytm UPI to Rapido on 29Dec2026. Ref No 428910293. - Paytm',
  },
  {
    label: 'GPay / credit',
    text: 'Rs.1000.00 credited to your A/c XX8832 on 29-12-26 by UPI from RAHUL SHARMA via Google Pay. Avl Bal: Rs 25,000.00',
  },
  {
    label: 'ICICI Card',
    text: 'INR 294.99 spent on ICICI Bank Card XX7003 on 23-Apr-24 at TW Coffee Kora.',
  },
];

/** Fast local pre-filter so we don't waste AI calls on OTPs, promo texts or reminder messages. */
const looksLikePaymentSms = (body: string): boolean => {
  if (!body) return false;
  const lower = body.toLowerCase();
  if (lower.includes('u still need to pay') || lower.includes('- expensetracker')) return false;
  const hasAmount = /(inr|rs\.?|₹)\s*\d[\d,]*(\.\d+)?|\d[\d,]*(\.\d+)?\s*(inr|rs\.?)/i.test(body);
  if (!hasAmount) return false;
  const hasDirection = /\b(debited|credited|spent|paid|received|purchase|withdrawn)\b/i.test(body);
  const isOtp = /\b(otp|one time password|verification code)\b/i.test(lower) && !/\b(debited|credited)\b/i.test(lower);
  return hasDirection && !isOtp;
};

const extractSmsAmounts = (body: string): number[] => {
  const amounts: number[] = [];
  const re = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const n = Number(m[1].replace(/,/g, ''));
    if (!isNaN(n) && n > 0) amounts.push(n);
  }
  return amounts;
};

/** Matches an inbox SMS against expenses already saved (e.g. captured live when SMS arrived) so Scan never double-imports. */
const isAlreadyInExpenses = (sms: {body: string; date: number}, existing: Transaction[]): boolean => {
  const amounts = extractSmsAmounts(sms.body);
  if (amounts.length === 0 || !sms.date) return false;
  const TEN_MIN = 10 * 60 * 1000;
  return existing.some(e => {
    const expTime = e.created_at ? new Date(e.created_at).getTime() : NaN;
    if (isNaN(expTime) || Math.abs(expTime - sms.date) > TEN_MIN) return false;
    const expAmt = Number(e.amount || 0);
    return amounts.some(a => Math.abs(a - expAmt) < 0.51);
  });
};

const PlatformsScreen = ({navigation}: any) => {
  const [expenses, setExpenses] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<string>('All');
  const [dirFilter, setDirFilter] = useState<'All' | 'debit' | 'credit'>('All');

  // Inbox scan state
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [scanSummary, setScanSummary] = useState('');

  // Paste SMS tester state
  const [testSms, setTestSms] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ok: boolean; text: string} | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const exp = await getExpenses();
      setExpenses(exp);
    } catch {
      // Ignore transient fetch failures
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
      const sub = DeviceEventEmitter.addListener('expensesUpdated', () => {
        loadData(false);
      });
      return () => sub.remove();
    }, [loadData]),
  );

  const currentMonthKey = monthKeyOf(new Date());

  const platformStats = useMemo(() => {
    const map: Record<string, {total: number; credit: number; count: number}> = {};
    for (const e of expenses) {
      const d = e.created_at ? new Date(e.created_at) : null;
      if (!d || isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (key !== currentMonthKey) continue;
      const bucket = platformBucket(e.platform);
      if (!map[bucket]) map[bucket] = {total: 0, credit: 0, count: 0};
      if (isDebit(e)) {
        map[bucket].total += Number(e.amount || 0);
      } else {
        map[bucket].credit += Number(e.amount || 0);
      }
      map[bucket].count += 1;
    }
    return map;
  }, [expenses, currentMonthKey]);

  const allPlatforms = useMemo(() => {
    const set = new Set<string>(BRAND_LIST);
    Object.keys(platformStats).forEach(p => set.add(p));
    return Array.from(set);
  }, [platformStats]);

  const monthTotal = useMemo(() => getMonthlyTotal(expenses, currentMonthKey), [expenses, currentMonthKey]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => {
      if (selectedPlatform !== 'All' && platformBucket(e.platform) !== selectedPlatform) return false;
      if (dirFilter === 'debit' && !isDebit(e)) return false;
      if (dirFilter === 'credit' && isDebit(e)) return false;
      return true;
    });
  }, [expenses, selectedPlatform, dirFilter]);

  const handleScanInbox = async () => {
    if (scanning) return;
    if (Platform.OS !== 'android' || !SmsNative || !SmsNative.readInboxSms) {
      Alert.alert('Android only', 'Inbox SMS reading requires the Android app with SMS permissions.');
      return;
    }

    setScanning(true);
    setScanSummary('');
    setScanProgress('Requesting SMS read permission...');
    try {
      const perm = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_SMS, {
        title: 'Read payment SMS',
        message:
          'ExpenseTracker reads bank, PhonePe, Paytm and Google Pay SMS on your device to track spending across all payment apps.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      });
      if (perm !== PermissionsAndroid.RESULTS.GRANTED) {
        setScanProgress('');
        Alert.alert('Permission needed', 'Allow SMS permission so we can find your past payment messages.');
        return;
      }

      setScanProgress('Reading your SMS inbox...');
      const inbox: Array<{id: number; address: string; body: string; date: number}> =
        await SmsNative.readInboxSms(400);

      const uid = (await getUserId()) || 'anon';
      const scannedKey = `inboxScannedIds_${uid}`;
      let alreadyScanned: Record<string, boolean> = {};
      try {
        alreadyScanned = JSON.parse((await AsyncStorage.getItem(scannedKey)) || '{}');
      } catch {
        alreadyScanned = {};
      }

      const existingExpenses = await getExpenses().catch(() => [] as Transaction[]);
      const paymentSms = (inbox || []).filter(m => m.body && looksLikePaymentSms(m.body));
      let skippedDuplicates = 0;
      paymentSms.forEach(m => {
        if (!alreadyScanned[String(m.id)] && isAlreadyInExpenses(m, existingExpenses)) {
          alreadyScanned[String(m.id)] = true;
          skippedDuplicates++;
        }
      });

      // Keep only payment-like messages not already imported
      const candidates = paymentSms.filter(m => !alreadyScanned[String(m.id)]);
      const totalCandidates = paymentSms.length;

      if (candidates.length === 0) {
        const keys = Object.keys(alreadyScanned);
        const trimmed: Record<string, boolean> = {};
        keys.slice(-3000).forEach(k => (trimmed[k] = true));
        await AsyncStorage.setItem(scannedKey, JSON.stringify(trimmed)).catch(() => {});
        setScanProgress('');
        setScanSummary(
          totalCandidates > 0
            ? `All ${totalCandidates} payment SMS in your inbox are already tracked. Nothing new to add!`
            : inbox && inbox.length > 0
            ? `Scanned ${inbox.length} SMS — no new bank/UPI payment messages found. Try the paste tester below!`
            : 'Your SMS inbox is empty on this emulator. Use the Paste SMS tester below to simulate payment messages.',
        );
        return;
      }

      // Cap a single run so AI parsing stays fast and within Groq rate limits
      const batch = candidates.slice(0, 60);
      let imported = 0;
      let notTransactions = 0;
      let errors = 0;

      for (let i = 0; i < batch.length; i++) {
        const sms = batch[i];
        setScanProgress(`Importing payment SMS ${i + 1} of ${batch.length}...`);
        try {
          const res = await fetch(`${API_CONFIG.DS_BASE_URL}/v1/ds/message`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              message: sms.body,
              user_id: uid,
              external_id: `inbox_${uid}_${sms.id}`,
              timestamp: sms.date || Date.now(),
            }),
          });
          if (res.ok) {
            imported++;
          } else if (res.status === 400) {
            notTransactions++;
            // Don't retry non-bank SMS next time
            alreadyScanned[String(sms.id)] = true;
          } else {
            errors++;
          }
          if (res.ok) {
            alreadyScanned[String(sms.id)] = true;
          }
        } catch {
          errors++;
        }
      }

      // Save progress (cap stored keys)
      const keys = Object.keys(alreadyScanned);
      const trimmed: Record<string, boolean> = {};
      keys.slice(-3000).forEach(k => (trimmed[k] = true));
      await AsyncStorage.setItem(scannedKey, JSON.stringify(trimmed));

      setScanProgress('');
      setScanSummary(
        `Scan complete: ${imported} new transaction${imported === 1 ? '' : 's'} imported` +
          (skippedDuplicates > 0 ? `, ${skippedDuplicates} already tracked skipped` : '') +
          (notTransactions > 0 ? `, ${notTransactions} non-transaction skipped` : '') +
          (errors > 0 ? `, ${errors} failed (will retry next scan)` : '') +
          (candidates.length > batch.length
            ? `. ${candidates.length - batch.length} more queued — tap Scan again to import them.`
            : '.'),
      );
      DeviceEventEmitter.emit('expensesUpdated');
      // Give Kafka consumer a moment to persist, then refresh twice
      setTimeout(() => loadData(false), 2500);
      setTimeout(() => loadData(false), 6500);
    } catch (e: any) {
      setScanProgress('');
      Alert.alert('Inbox scan failed', e?.message || 'Could not read SMS inbox.');
    } finally {
      setScanning(false);
    }
  };

  const handleTestSms = async () => {
    if (!testSms.trim()) {
      Alert.alert('Paste a message', 'Paste a bank or UPI SMS, or tap one of the sample SMS chips above.');
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const uid = (await getUserId()) || 'anon';
      const res = await fetch(`${API_CONFIG.DS_BASE_URL}/v1/ds/message`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          message: testSms.trim(),
          user_id: uid,
          external_id: `paste_${uid}_${Date.now()}`,
          timestamp: Date.now(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setTestResult({
          ok: true,
          text:
            `Parsed: ${formatINR(Number(data.amount || 0), 2)} • ${data.merchant || 'Merchant'} • ` +
            `${data.platform || 'Bank'} • ${data.category || 'Other'} (${data.transaction_type || 'debit'}). Added to your timeline!`,
        });
        setTestSms('');
        DeviceEventEmitter.emit('expensesUpdated');
        setTimeout(() => loadData(false), 2500);
        setTimeout(() => loadData(false), 6000);
      } else {
        setTestResult({
          ok: false,
          text: data?.error || 'Not recognized as a payment SMS. Include amount and debit/credit words.',
        });
      }
    } catch (e: any) {
      setTestResult({ok: false, text: e?.message || 'Network error reaching AI service.'});
    } finally {
      setTesting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Text style={styles.title}>All Payment Apps</Text>
          <Text style={styles.subtitle}>PhonePe • Paytm • GPay • Banks — in one place</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={appTheme.colors.primary} />
        }
        showsVerticalScrollIndicator={false}>
        {/* Inbox import hero */}
        <View style={styles.scanHero}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
            <View style={styles.heroIcon}>
              <Smartphone size={22} color={appTheme.colors.primary} />
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.scanHeroTitle}>Auto-track every app via SMS</Text>
              <Text style={styles.scanHeroSub}>
                Live SMS auto-logging is on. Import past bank, PhonePe, Paytm & GPay messages from your inbox too.
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.scanBtn, scanning && {opacity: 0.65}]}
            disabled={scanning}
            onPress={handleScanInbox}>
            {scanning ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <RefreshCw size={16} color="#fff" />
            )}
            <Text style={styles.scanBtnText}>{scanning ? 'Scanning inbox...' : 'Scan inbox SMS'}</Text>
          </TouchableOpacity>
          {!!scanProgress && <Text style={styles.scanProgressText}>{scanProgress}</Text>}
          {!!scanSummary && (
            <View style={styles.scanSummaryBox}>
              <Text style={styles.scanSummaryText}>{scanSummary}</Text>
            </View>
          )}
        </View>

        {/* Per-platform totals */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>This month by platform</Text>
          <Text style={styles.sectionRight}>{formatINR(monthTotal)} total</Text>
        </View>

        <View style={styles.platformGrid}>
          {allPlatforms.map(p => {
            const brand = PLATFORM_BRANDS[p] || PLATFORM_BRANDS.Bank;
            const stat = platformStats[p] || {total: 0, credit: 0, count: 0};
            const active = selectedPlatform === p;
            const sharePct = monthTotal > 0 ? Math.min(100, Math.round((stat.total / monthTotal) * 100)) : 0;
            return (
              <TouchableOpacity
                key={p}
                activeOpacity={0.8}
                onPress={() => setSelectedPlatform(active ? 'All' : p)}
                style={[styles.platformCard, active && {borderColor: appTheme.colors.primary, borderWidth: 2}]}>
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                  <View style={[styles.brandBadge, {backgroundColor: brand.bg}]}>
                    <Text style={[styles.brandBadgeText, {color: brand.color}]}>
                      {p.split(' ').map(w => w[0]).slice(0, 2).join('')}
                    </Text>
                  </View>
                  {stat.credit > 0 && <Text style={styles.creditSmall}>+{formatINR(stat.credit)}</Text>}
                </View>
                <Text style={styles.platformName} numberOfLines={1}>{p}</Text>
                <Text style={styles.platformAmount}>{formatINR(stat.total)}</Text>
                <View style={styles.miniTrack}>
                  <View style={[styles.miniFill, {width: `${sharePct}%`, backgroundColor: brand.color}]} />
                </View>
                <Text style={styles.platformMeta}>
                  {stat.count} txn{stat.count === 1 ? '' : 's'} • {sharePct}%
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Paste SMS tester */}
        <Card style={styles.testerCard}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
            <Sparkles size={18} color={appTheme.colors.purple} />
            <Text style={styles.cardTitle}>Paste SMS & test AI parser</Text>
          </View>
          <Text style={styles.cardBody}>
            Works for any bank or UPI app. Tap a sample below or paste your own transaction SMS.
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, marginTop: 10}}>
            {SAMPLE_SMS.map(s => (
              <TouchableOpacity
                key={s.label}
                style={styles.sampleChip}
                onPress={() => {
                  setTestSms(s.text);
                  setTestResult(null);
                }}>
                <Text style={styles.sampleChipText}>{s.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TextInput
            style={styles.smsInput}
            multiline
            numberOfLines={3}
            placeholder="Paste transaction SMS here..."
            placeholderTextColor="#9CA3AF"
            value={testSms}
            onChangeText={v => {
              setTestSms(v);
              setTestResult(null);
            }}
          />
          <TouchableOpacity
            style={[styles.parseBtn, testing && {opacity: 0.6}]}
            disabled={testing}
            onPress={handleTestSms}>
            {testing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Sparkles size={15} color="#fff" />
            )}
            <Text style={styles.parseBtnText}>{testing ? 'AI is parsing...' : 'Parse & add transaction'}</Text>
          </TouchableOpacity>
          {testResult && (
            <View style={[styles.testResultBox, {backgroundColor: testResult.ok ? appTheme.colors.greenBg : appTheme.colors.redBg}]}>
              <Text style={{fontSize: 12.5, color: testResult.ok ? '#166534' : appTheme.colors.red, lineHeight: 18, fontWeight: '600'}}>
                {testResult.text}
              </Text>
            </View>
          )}
        </Card>

        {/* Transactions list */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>
            {selectedPlatform === 'All' ? 'All transactions' : `${selectedPlatform} transactions`}
          </Text>
          {selectedPlatform !== 'All' && (
            <TouchableOpacity onPress={() => setSelectedPlatform('All')}>
              <Text style={styles.clearFilterText}>Show all</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterRow}>
          {(['All', 'debit', 'credit'] as const).map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.dirChip, dirFilter === f && styles.dirChipActive]}
              onPress={() => setDirFilter(f)}>
              {f === 'debit' ? (
                <ArrowUpRight size={13} color={dirFilter === f ? '#fff' : appTheme.colors.textSecondary} />
              ) : f === 'credit' ? (
                <ArrowDownLeft size={13} color={dirFilter === f ? '#fff' : appTheme.colors.green} />
              ) : null}
              <Text style={[styles.dirChipText, dirFilter === f && {color: '#fff'}]}>
                {f === 'All' ? 'Everything' : f === 'debit' ? 'Money out' : 'Money in'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Card style={{paddingVertical: 4}}>
          {loading ? (
            <View style={{paddingVertical: 30, alignItems: 'center'}}>
              <ActivityIndicator color={appTheme.colors.primary} />
            </View>
          ) : filteredExpenses.length === 0 ? (
            <View style={{paddingVertical: 24, alignItems: 'center'}}>
              <ShieldCheck size={30} color={appTheme.colors.muted} />
              <Text style={{fontSize: 14, color: appTheme.colors.muted, marginTop: 8, textAlign: 'center'}}>
                No transactions here yet. Scan your SMS inbox or add a payment SMS above.
              </Text>
            </View>
          ) : (
            filteredExpenses.slice(0, 80).map((item, idx) => (
              <TransactionRow key={item.external_id || idx} item={item} />
            ))
          )}
        </Card>
      </ScrollView>
      <BottomBar active="Platforms" />
    </SafeAreaView>
  );
};

export default PlatformsScreen;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  header: {paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10},
  title: {fontSize: 25, fontWeight: '800', color: appTheme.colors.text},
  subtitle: {fontSize: 13, color: appTheme.colors.muted, marginTop: 2},
  scrollContent: {paddingHorizontal: 16, paddingBottom: 22},
  scanHero: {
    backgroundColor: appTheme.colors.navy,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanHeroTitle: {color: '#fff', fontSize: 16, fontWeight: '800'},
  scanHeroSub: {color: '#C7D2FE', fontSize: 12, lineHeight: 17, marginTop: 2},
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: appTheme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 14,
  },
  scanBtnText: {color: '#fff', fontWeight: '700', fontSize: 14.5},
  scanProgressText: {color: '#C7D2FE', fontSize: 12, textAlign: 'center', marginTop: 8},
  scanSummaryBox: {backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 10, padding: 10, marginTop: 10},
  scanSummaryText: {color: '#fff', fontSize: 12, lineHeight: 17},
  sectionRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, marginTop: 4},
  sectionTitle: {fontSize: 17, fontWeight: '800', color: appTheme.colors.text},
  sectionRight: {fontSize: 13, fontWeight: '700', color: appTheme.colors.muted},
  platformGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16},
  platformCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  brandBadge: {width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  brandBadgeText: {fontSize: 12, fontWeight: '800'},
  creditSmall: {fontSize: 11, color: appTheme.colors.green, fontWeight: '700'},
  platformName: {fontSize: 13, fontWeight: '700', color: appTheme.colors.textSecondary, marginTop: 8},
  platformAmount: {fontSize: 18, fontWeight: '800', color: appTheme.colors.text, marginTop: 2},
  miniTrack: {height: 4, borderRadius: 2, backgroundColor: '#F3F4F6', marginTop: 8, overflow: 'hidden'},
  miniFill: {height: '100%', borderRadius: 2},
  platformMeta: {fontSize: 10.5, color: appTheme.colors.muted, marginTop: 5},
  testerCard: {marginBottom: 16, borderColor: '#DDD6FE', backgroundColor: '#FCFBFF'},
  cardTitle: {fontSize: 15.5, fontWeight: '800', color: appTheme.colors.text},
  cardBody: {fontSize: 12.5, color: appTheme.colors.textSecondary, marginTop: 5, lineHeight: 18},
  sampleChip: {
    backgroundColor: appTheme.colors.purpleBg,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  sampleChipText: {fontSize: 12, fontWeight: '700', color: appTheme.colors.purple},
  smsInput: {
    marginTop: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 12,
    padding: 11,
    fontSize: 13.5,
    color: appTheme.colors.text,
    minHeight: 82,
    textAlignVertical: 'top',
  },
  parseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: appTheme.colors.purple,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 10,
  },
  parseBtnText: {color: '#fff', fontWeight: '700', fontSize: 14},
  testResultBox: {borderRadius: 10, padding: 10, marginTop: 10},
  clearFilterText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 13},
  filterRow: {flexDirection: 'row', gap: 8, marginBottom: 10},
  dirChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  dirChipActive: {backgroundColor: appTheme.colors.primary, borderColor: appTheme.colors.primary},
  dirChipText: {fontSize: 12, fontWeight: '700', color: appTheme.colors.textSecondary},
});
