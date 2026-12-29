import React, {useCallback, useMemo, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {ArrowLeft, ChevronLeft, ChevronRight, Calendar as CalIcon, Info} from 'lucide-react-native';
import {appTheme} from '../theme/appTheme';
import {getExpenses, getProfile, FinancialProfile} from '../api/financeApi';
import {
  Transaction,
  formatINR,
  formatFullDate,
  getDailyTotals,
  getMonthlyTotal,
  monthKeyOf,
  toDateObj,
  toLocalDateKey,
  computeMonthlySpendBudget,
} from '../utils/format';
import {Card, TransactionRow} from '../components/ui';

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type DayStatus = 'none' | 'good' | 'over' | 'future' | 'empty';

interface DayCell {
  key: string;
  day: number;
  status: DayStatus;
  spent: number;
}

const CalendarScreen = ({navigation}: any) => {
  const [expenses, setExpenses] = useState<Transaction[]>([]);
  const [profile, setProfile] = useState<FinancialProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedKey, setSelectedKey] = useState<string>(toLocalDateKey(today));

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [exp, prof] = await Promise.all([
        getExpenses(),
        getProfile().catch(() => null),
      ]);
      setExpenses(exp);
      setProfile(prof);
    } catch {
      // Ignore transient fetch failures
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load]),
  );

  const budget = useMemo(() => computeMonthlySpendBudget(profile), [profile]);
  const dailyThreshold = budget.dailyBudget > 0 ? budget.dailyBudget : 1500;
  const isFallbackThreshold = budget.dailyBudget <= 0;

  const dailyTotals = useMemo(() => getDailyTotals(expenses), [expenses]);
  const monthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthTotal = useMemo(() => getMonthlyTotal(expenses, monthKey), [expenses, monthKey]);

  const {cells, greenDays, redDays, noSpendDays} = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startWeekday = firstOfMonth.getDay();

    const list: DayCell[] = [];
    for (let i = 0; i < startWeekday; i++) {
      list.push({key: `empty_${i}`, day: 0, status: 'empty', spent: 0});
    }

    const todayKey = toLocalDateKey(today);
    let g = 0;
    let r = 0;
    let n = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const spent = dailyTotals[key] || 0;
      let status: DayStatus;
      if (key > todayKey) {
        status = 'future';
      } else if (spent <= 0) {
        status = 'none';
        n++;
      } else if (spent <= dailyThreshold) {
        status = 'good';
        g++;
      } else {
        status = 'over';
        r++;
      }
      list.push({key, day: d, status, spent});
    }

    return {cells: list, greenDays: g, redDays: r, noSpendDays: n};
  }, [viewYear, viewMonth, dailyTotals, today, dailyThreshold]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear(viewYear - 1);
      setViewMonth(11);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear(viewYear + 1);
      setViewMonth(0);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedKey(toLocalDateKey(today));
  };

  const selectedTransactions = useMemo(() => {
    return expenses.filter(e => {
      const d = toDateObj(e);
      return !isNaN(d.getTime()) && toLocalDateKey(d) === selectedKey;
    });
  }, [expenses, selectedKey]);

  const selectedSpent = selectedTransactions
    .filter(t => String(t.transaction_type || 'debit').toLowerCase() !== 'credit')
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const selectedCell = cells.find(c => c.key === selectedKey);

  const bgForStatus = (s: DayStatus): string => {
    switch (s) {
      case 'none':
        return appTheme.colors.black;
      case 'good':
        return appTheme.colors.green;
      case 'over':
        return appTheme.colors.red;
      case 'future':
        return '#F3F4F6';
      default:
        return 'transparent';
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={22} color={appTheme.colors.text} />
        </TouchableOpacity>
        <View style={{flex: 1}}>
          <Text style={styles.headerTitle}>Spending Calendar</Text>
          <Text style={styles.headerSub}>Every day's spending at a glance</Text>
        </View>
        <TouchableOpacity onPress={goToday} style={styles.todayChip}>
          <Text style={styles.todayChipText}>Today</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={appTheme.colors.primary} />
        }
        showsVerticalScrollIndicator={false}>
        {/* Summary strip */}
        <View style={styles.summaryRow}>
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Month spent</Text>
            <Text style={styles.summaryValue}>{formatINR(monthTotal)}</Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Daily target</Text>
            <Text style={[styles.summaryValue, {color: appTheme.colors.primary}]}>
              {isFallbackThreshold ? formatINR(1500) : formatINR(dailyThreshold)}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Over-budget days</Text>
            <Text style={[styles.summaryValue, {color: appTheme.colors.red}]}>{redDays}</Text>
          </Card>
        </View>

        {isFallbackThreshold && (
          <TouchableOpacity
            style={styles.infoBanner}
            onPress={() => navigation.navigate('Onboarding', {firstTime: false})}>
            <Info size={16} color={appTheme.colors.primary} />
            <Text style={styles.infoText}>
              Using ₹1,500/day default until you set income. Tap to set a personal daily limit.
            </Text>
          </TouchableOpacity>
        )}

        {/* Calendar card */}
        <Card style={{padding: 14}}>
          <View style={styles.monthNav}>
            <TouchableOpacity onPress={goPrevMonth} style={styles.navArrow}>
              <ChevronLeft size={24} color={appTheme.colors.text} />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </Text>
            <TouchableOpacity onPress={goNextMonth} style={styles.navArrow}>
              <ChevronRight size={24} color={appTheme.colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEK_DAYS.map(w => (
              <Text key={w} style={styles.weekDayText}>{w}</Text>
            ))}
          </View>

          {loading ? (
            <View style={{paddingVertical: 50, alignItems: 'center'}}>
              <ActivityIndicator color={appTheme.colors.primary} />
            </View>
          ) : (
            <View style={styles.grid}>
              {cells.map(cell => {
                if (cell.status === 'empty') {
                  return <View key={cell.key} style={styles.dayCellOuter} />;
                }
                const isSelected = cell.key === selectedKey;
                const isToday = cell.key === toLocalDateKey(today);
                const bg = bgForStatus(cell.status);
                const darkText = cell.status === 'future';
                return (
                  <TouchableOpacity
                    key={cell.key}
                    activeOpacity={0.8}
                    onPress={() => setSelectedKey(cell.key)}
                    style={styles.dayCellOuter}>
                    <View
                      style={[
                        styles.dayCell,
                        {backgroundColor: bg},
                        isToday && {borderWidth: 2, borderColor: isSelected ? '#FACC15' : appTheme.colors.primary},
                        isSelected && {borderWidth: 2.5, borderColor: '#FACC15'},
                      ]}>
                      <Text style={[styles.dayNum, darkText && {color: appTheme.colors.muted}]}>
                        {cell.day}
                      </Text>
                      {cell.spent > 0 && (
                        <Text style={[styles.dayAmt, darkText && {color: appTheme.colors.muted}]} numberOfLines={1}>
                          {cell.spent >= 1000 ? `${(cell.spent / 1000).toFixed(1)}k` : Math.round(cell.spent)}
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, {backgroundColor: appTheme.colors.black}]} />
              <Text style={styles.legendText}>No spend ({noSpendDays})</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, {backgroundColor: appTheme.colors.green}]} />
              <Text style={styles.legendText}>Moderate ({greenDays})</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, {backgroundColor: appTheme.colors.red}]} />
              <Text style={styles.legendText}>Spent too much ({redDays})</Text>
            </View>
          </View>
        </Card>

        {/* Selected day details */}
        <View style={{marginTop: 16}}>
          <Card>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4}}>
              <CalIcon size={18} color={appTheme.colors.primary} />
              <Text style={styles.selectedDate}>
                {formatFullDate(selectedKey ? new Date(`${selectedKey}T00:00:00`) : today)}
              </Text>
            </View>

            {selectedCell?.status === 'none' && (
              <Text style={styles.daySummaryText}>No money spent on this day — a perfect no-spend day!</Text>
            )}
            {selectedCell?.status === 'good' && (
              <Text style={[styles.daySummaryText, {color: appTheme.colors.green}]}>
                Spent {formatINR(selectedSpent)} — within your {formatINR(dailyThreshold)} daily budget.
              </Text>
            )}
            {selectedCell?.status === 'over' && (
              <Text style={[styles.daySummaryText, {color: appTheme.colors.red}]}>
                Spent {formatINR(selectedSpent)} — {formatINR(selectedSpent - dailyThreshold)} above your {formatINR(dailyThreshold)} daily budget.
              </Text>
            )}
            {selectedCell?.status === 'future' && (
              <Text style={styles.daySummaryText}>This day hasn't arrived yet.</Text>
            )}

            {selectedTransactions.length > 0 && (
              <View style={{marginTop: 10}}>
                {selectedTransactions.map((item, idx) => (
                  <TransactionRow key={item.external_id || idx} item={item} />
                ))}
              </View>
            )}
            {selectedTransactions.length === 0 && selectedCell?.status !== 'future' && (
              <Text style={{fontSize: 12.5, color: appTheme.colors.muted, marginTop: 6}}>
                Tap other colored dates to inspect their transactions.
              </Text>
            )}
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default CalendarScreen;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 10,
  },
  backBtn: {padding: 6},
  headerTitle: {fontSize: 21, fontWeight: '800', color: appTheme.colors.text},
  headerSub: {fontSize: 12.5, color: appTheme.colors.muted, marginTop: 1},
  todayChip: {
    backgroundColor: appTheme.colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  todayChipText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 12.5},
  scrollContent: {paddingHorizontal: 16, paddingBottom: 28},
  summaryRow: {flexDirection: 'row', gap: 8, marginBottom: 10},
  summaryCard: {flex: 1, padding: 12},
  summaryLabel: {fontSize: 11, color: appTheme.colors.muted, fontWeight: '600'},
  summaryValue: {fontSize: 16, fontWeight: '800', color: appTheme.colors.text, marginTop: 4},
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: appTheme.colors.primaryLight,
    padding: 10,
    borderRadius: 12,
    marginBottom: 10,
  },
  infoText: {flex: 1, fontSize: 12, color: appTheme.colors.primary, fontWeight: '500'},
  monthNav: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12},
  navArrow: {padding: 6},
  monthTitle: {fontSize: 18, fontWeight: '800', color: appTheme.colors.text},
  weekRow: {flexDirection: 'row', marginBottom: 6},
  weekDayText: {width: `${100 / 7}%`, textAlign: 'center', fontSize: 12, fontWeight: '700', color: appTheme.colors.muted},
  grid: {flexDirection: 'row', flexWrap: 'wrap'},
  dayCellOuter: {width: `${100 / 7}%`, aspectRatio: 0.86, padding: 3},
  dayCell: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 1,
  },
  dayNum: {color: '#FFFFFF', fontSize: 13, fontWeight: '700'},
  dayAmt: {color: 'rgba(255,255,255,0.88)', fontSize: 9.5, fontWeight: '600', marginTop: 2},
  legendRow: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 14, gap: 6},
  legendItem: {flexDirection: 'row', alignItems: 'center', gap: 5},
  legendBox: {width: 12, height: 12, borderRadius: 3},
  legendText: {fontSize: 11.5, color: appTheme.colors.textSecondary, fontWeight: '600'},
  selectedDate: {fontSize: 16, fontWeight: '800', color: appTheme.colors.text, flex: 1},
  daySummaryText: {fontSize: 14, color: appTheme.colors.textSecondary, lineHeight: 20},
});
