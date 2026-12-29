import React, {useCallback, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {
  Sparkles,
  Target,
  ShieldCheck,
  TrendingDown,
  Calendar,
  Coffee,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  RefreshCw,
} from 'lucide-react-native';
import {appTheme} from '../theme/appTheme';
import {
  getProfile,
  getExpenses,
  getBudgetPlan,
  FinancialProfile,
  BudgetPlan,
} from '../api/financeApi';
import {formatINR, formatCompactINR} from '../utils/format';
import {Card, PrimaryButton, SecondaryButton, BottomBar, Pill} from '../components/ui';

const PlannerScreen = ({navigation}: any) => {
  const [profile, setProfile] = useState<FinancialProfile | null>(null);
  const [plan, setPlan] = useState<BudgetPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [planning, setPlanning] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const buildPlan = useCallback(async (prof: FinancialProfile) => {
    setPlanning(true);
    setError('');
    try {
      const expenses = await getExpenses();
      const result = await getBudgetPlan(prof, expenses);
      setPlan(result);
    } catch (e: any) {
      setError(e?.message || 'Could not generate your AI budget plan right now.');
    } finally {
      setPlanning(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        setLoading(true);
        try {
          const prof = await getProfile();
          if (!active) return;
          setProfile(prof);
          if (prof && prof.monthly_income && prof.monthly_income > 0) {
            await buildPlan(prof);
          }
        } catch (e: any) {
          if (active) setError(e?.message || 'Could not load your profile.');
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [buildPlan]),
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={appTheme.colors.primary} />
          <Text style={styles.loadingTitle}>Preparing your money plan...</Text>
        </View>
        <BottomBar active="Planner" />
      </SafeAreaView>
    );
  }

  if (!profile || !profile.monthly_income || profile.monthly_income <= 0) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.headerSimple}>
          <Text style={styles.headerTitle}>AI Budget Planner</Text>
          <Text style={styles.headerSub}>Goal-based planning around your real life</Text>
        </View>
        <View style={{flex: 1, padding: 20, justifyContent: 'center'}}>
          <Card style={{alignItems: 'center', paddingVertical: 28}}>
            <View style={styles.bigIconCircle}>
              <Target size={34} color={appTheme.colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>Let's build your personal plan</Text>
            <Text style={styles.emptySub}>
              Tell us your monthly income, fixed commitments (rent, money sent to parents) and a dream goal — for example buying a car of ₹10 lakh before your next birthday.
            </Text>
            <PrimaryButton
              title="Set up income & goals"
              icon={<Sparkles size={18} color="#fff" />}
              onPress={() => navigation.navigate('Onboarding', {firstTime: false})}
              style={{marginTop: 18, alignSelf: 'stretch'}}
            />
          </Card>
        </View>
        <BottomBar active="Planner" />
      </SafeAreaView>
    );
  }

  const fixed = plan ? plan.fixed_total : (profile.rent_amount || 0) + (profile.family_support_amount || 0) + (profile.other_fixed_amount || 0);
  const income = plan ? plan.monthly_income : profile.monthly_income || 0;
  const goalMonthly = plan ? (plan.goal.planned_monthly_savings ?? plan.goal.monthly_required) : 0;
  const spendBudget = plan ? plan.monthly_spend_budget : Math.max(0, income - fixed);
  const totalForBar = Math.max(1, fixed + goalMonthly + spendBudget);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <View style={{flex: 1}}>
          <Text style={styles.headerTitle}>AI Budget Planner</Text>
          <Text style={styles.headerSub}>Built around your goals & real spending</Text>
        </View>
        <TouchableOpacity
          style={styles.editBtn}
          onPress={() => navigation.navigate('Onboarding', {firstTime: false})}>
          <Pencil size={15} color={appTheme.colors.primary} />
          <Text style={styles.editBtnText}>Edit</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              buildPlan(profile);
            }}
            tintColor={appTheme.colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}>
        {planning && !plan && (
          <Card style={styles.planningBanner}>
            <ActivityIndicator color={appTheme.colors.primary} />
            <View style={{flex: 1}}>
              <Text style={styles.planningTitle}>Asking your AI coach...</Text>
              <Text style={styles.planningSub}>Analyzing income, goals and your past transactions.</Text>
            </View>
          </Card>
        )}

        {!!error && (
          <View style={styles.errorBox}>
            <AlertTriangle size={18} color={appTheme.colors.red} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {plan && (
          <>
            {/* Goal card */}
            {plan.goal.name ? (
              <View style={styles.goalCard}>
                <View style={styles.goalTopRow}>
                  <View style={{flex: 1}}>
                    <Text style={styles.goalOverline}>YOUR SAVINGS GOAL</Text>
                    <Text style={styles.goalTitle}>{plan.goal.name}</Text>
                    <Text style={styles.goalCost}>
                      {formatINR(plan.goal.amount)} by{' '}
                      {new Date(`${plan.goal.target_date}T00:00:00`).toLocaleDateString('en-IN', {
                        day: 'numeric', month: 'short', year: 'numeric',
                      })}
                    </Text>
                  </View>
                  <Pill
                    label={plan.goal.feasible ? 'Achievable' : 'Needs tweak'}
                    bg={plan.goal.feasible ? '#DCFCE7' : '#FEF3C7'}
                    color={plan.goal.feasible ? '#166534' : '#92400E'}
                  />
                </View>

                <View style={styles.goalNumbersRow}>
                  <View style={styles.goalNumBox}>
                    <Text style={styles.goalNumValue}>{formatINR(plan.goal.monthly_required)}</Text>
                    <Text style={styles.goalNumLabel}>Needed monthly for goal</Text>
                  </View>
                  <View style={styles.goalNumBox}>
                    <Text style={styles.goalNumValue}>{plan.goal.months_left} mo</Text>
                    <Text style={styles.goalNumLabel}>{plan.goal.days_left} days left</Text>
                  </View>
                </View>

                {!plan.goal.feasible && (
                  <View style={styles.shortfallBox}>
                    <AlertTriangle size={15} color="#FCD34D" />
                    <Text style={styles.shortfallText}>
                      Short by {formatINR(plan.goal.monthly_shortfall)}/mo after fixed costs. Extend your target date by a few months or trim the goal cost.
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <TouchableOpacity
                style={styles.noGoalBanner}
                onPress={() => navigation.navigate('Onboarding', {firstTime: false})}>
                <Target size={20} color={appTheme.colors.purple} />
                <Text style={styles.noGoalText}>Add a savings goal (car, trip, laptop) to supercharge your plan →</Text>
              </TouchableOpacity>
            )}

            {/* Money buckets */}
            <View style={{marginTop: 16}}>
              <Text style={styles.sectionTitle}>Where your ₹{Math.round(income).toLocaleString('en-IN')} goes</Text>
              <Card style={{marginTop: 10}}>
                <View style={styles.stackedBar}>
                  <View style={[styles.barSeg, {flex: fixed, backgroundColor: appTheme.colors.primary}]} />
                  <View style={[styles.barSeg, {flex: goalMonthly, backgroundColor: appTheme.colors.purple}]} />
                  <View style={[styles.barSeg, {flex: spendBudget, backgroundColor: '#34D399'}]} />
                </View>
                <View style={{gap: 10, marginTop: 14}}>
                  <View style={styles.bucketRow}>
                    <View style={[styles.dot, {backgroundColor: appTheme.colors.primary}]} />
                    <View style={{flex: 1}}>
                      <Text style={styles.bucketName}>Fixed commitments</Text>
                      <Text style={styles.bucketMeta}>
                        Rent {formatINR(plan.rent)} • Parents {formatINR(plan.family_support)}
                        {plan.other_fixed > 0 ? ` • Other ${formatINR(plan.other_fixed)}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.bucketValue}>{formatINR(plan.fixed_total)}</Text>
                  </View>

                  <View style={styles.bucketRow}>
                    <View style={[styles.dot, {backgroundColor: appTheme.colors.purple}]} />
                    <View style={{flex: 1}}>
                      <Text style={styles.bucketName}>
                        {plan.goal.feasible ? 'Goal savings (auto-set aside)' : 'Suggested starter savings'}
                      </Text>
                      <Text style={styles.bucketMeta}>
                        {plan.goal.feasible
                          ? 'Transfer this on salary day'
                          : 'Realistic 40% savings until you adjust goal date/budget'}
                      </Text>
                    </View>
                    <Text style={[styles.bucketValue, {color: appTheme.colors.purple}]}>{formatINR(goalMonthly)}</Text>
                  </View>

                  <View style={styles.bucketRow}>
                    <View style={[styles.dot, {backgroundColor: '#34D399'}]} />
                    <View style={{flex: 1}}>
                      <Text style={styles.bucketName}>Flexible monthly budget</Text>
                      <Text style={styles.bucketMeta}>Left after fixed costs & goal</Text>
                    </View>
                    <Text style={[styles.bucketValue, {color: appTheme.colors.green}]}>{formatINR(spendBudget)}</Text>
                  </View>
                </View>

                <View style={styles.dailyWeeklyRow}>
                  <View style={styles.dwBox}>
                    <Calendar size={16} color={appTheme.colors.primary} />
                    <Text style={styles.dwValue}>{formatINR(plan.daily_budget)}<Text style={styles.dwUnit}>/day</Text></Text>
                  </View>
                  <View style={[styles.dwBox, {backgroundColor: appTheme.colors.primaryLight}]}>
                    <Sparkles size={16} color={appTheme.colors.primary} />
                    <Text style={styles.dwValue}>{formatINR(plan.weekly_budget)}<Text style={styles.dwUnit}>/week</Text></Text>
                  </View>
                </View>
                <Text style={styles.budgetFootnote}>
                  Green on your calendar = up to {formatINR(plan.daily_budget)} spent that day. Red = above that.
                </Text>
              </Card>
            </View>

            {/* AI Coach Summary */}
            <Card style={styles.aiCoachCard}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 7}}>
                  <Sparkles size={19} color={appTheme.colors.primary} />
                  <Text style={[styles.cardTitle, {color: appTheme.colors.primary}]}>AI Coach Plan</Text>
                </View>
                <Pill
                  label={plan.ai_powered ? 'Groq AI' : 'Smart rules'}
                  bg={plan.ai_powered ? '#E0E7FF' : '#F3F4F6'}
                  color={plan.ai_powered ? appTheme.colors.primary : appTheme.colors.textSecondary}
                />
              </View>
              <Text style={styles.coachBody}>{plan.summary}</Text>
              <View style={styles.coachDivider} />
              <Text style={styles.coachSubHead}>Monthly budget strategy</Text>
              <Text style={styles.coachBody}>{plan.monthly_budget_advice}</Text>
              {!!plan.ai_note && <Text style={styles.aiNote}>{plan.ai_note}</Text>}
            </Card>

            {/* Protected essentials */}
            <Card style={styles.essentialCard}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8}}>
                <ShieldCheck size={20} color={appTheme.colors.green} />
                <Text style={styles.cardTitle}>Essentials we protect (never cut)</Text>
              </View>
              <Text style={styles.cardBodyMuted}>
                {plan.spend_snapshot.monthly_avg_essential > 0
                  ? `About ${formatINR(plan.spend_snapshot.monthly_avg_essential)}/month of your spending is essential — your commute and basic meals stay untouched.`
                  : 'Your daily commute (like Rapido/office rides) and weekday office meals are treated as essentials and protected.'}
              </Text>

              {plan.spend_snapshot.protected_essentials.length > 0 ? (
                <View style={{marginTop: 10, gap: 8}}>
                  {plan.spend_snapshot.protected_essentials.map((item, idx) => (
                    <View key={idx} style={styles.merchantRow}>
                      <View style={[styles.mIcon, {backgroundColor: appTheme.colors.greenBg}]}>
                        <ShieldCheck size={16} color={appTheme.colors.green} />
                      </View>
                      <View style={{flex: 1}}>
                        <Text style={styles.mName}>{item.merchant}</Text>
                        <Text style={styles.mMeta}>
                          ~{formatINR(item.avg_per_transaction)} per use • {item.transactions} time{item.transactions === 1 ? '' : 's'} • {item.category}
                        </Text>
                      </View>
                      <Text style={styles.mAmount}>{formatINR(item.monthly_total)}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.protectedExamples}>
                  <Text style={styles.protectedExampleText}>
                    Examples we automatically protect: Rapido/office cab commutes, metro/bus passes, weekday office canteen lunches, groceries & electricity bills.
                  </Text>
                </View>
              )}
            </Card>

            {/* Category limits / discretionary */}
            {plan.category_limits.length > 0 && (
              <Card style={styles.cutCard}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6}}>
                  <TrendingDown size={20} color={appTheme.colors.red} />
                  <Text style={styles.cardTitle}>Where to trim (not essentials)</Text>
                </View>
                <Text style={styles.cardBodyMuted}>
                  Avg flexible/discretionary spend: {formatCompactINR(plan.spend_snapshot.monthly_avg_discretionary)}/mo. Suggested monthly caps that keep your goal on track:
                </Text>
                <View style={{marginTop: 10}}>
                  {plan.category_limits.map((c, idx) => (
                    <View key={`${c.category}_${idx}`} style={styles.limitRow}>
                      <View style={{flex: 1, paddingRight: 8}}>
                        <Text style={styles.limitCat}>{c.category}</Text>
                        <Text style={styles.limitReason} numberOfLines={2}>{c.reason}</Text>
                      </View>
                      <View style={{alignItems: 'flex-end'}}>
                        <Text style={styles.limitNow}>
                          {c.current_monthly_avg > 0 ? `${formatCompactINR(c.current_monthly_avg)} →` : 'Cap'}{' '}
                          <Text style={styles.limitTarget}>{formatINR(c.monthly_limit)}</Text>
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </Card>
            )}

            {/* Actionable suggestions */}
            <Card style={{marginBottom: 12}}>
              <Text style={styles.cardTitle}>Personalized ways to save more</Text>
              <View style={{marginTop: 10, gap: 11}}>
                {plan.suggestions.map((s, idx) => (
                  <View key={idx} style={{flexDirection: 'row', gap: 10, alignItems: 'flex-start'}}>
                    <CheckCircle2 size={18} color={appTheme.colors.primary} style={{marginTop: 1}} />
                    <Text style={styles.tipText}>{s}</Text>
                  </View>
                ))}
              </View>
            </Card>

            {/* Weekend tips */}
            <Card style={styles.weekendCard}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8}}>
                <Coffee size={20} color={appTheme.colors.amber} />
                <Text style={styles.cardTitle}>Weekend game plan</Text>
              </View>
              {plan.spend_snapshot.estimated_monthly_weekend_spend > 0 && (
                <View style={styles.weekendStat}>
                  <Text style={styles.weekendStatLabel}>Estimated monthly weekend spend</Text>
                  <Text style={styles.weekendStatValue}>{formatINR(plan.spend_snapshot.estimated_monthly_weekend_spend)}</Text>
                </View>
              )}
              <View style={{marginTop: 6, gap: 10}}>
                {plan.weekend_tips.map((t, idx) => (
                  <View key={idx} style={{flexDirection: 'row', gap: 10, alignItems: 'flex-start'}}>
                    <View style={styles.numBadge}>
                      <Text style={styles.numBadgeText}>{idx + 1}</Text>
                    </View>
                    <Text style={styles.tipText}>{t}</Text>
                  </View>
                ))}
              </View>
            </Card>

            <SecondaryButton
              title={planning ? 'Refreshing plan...' : 'Refresh AI plan with latest expenses'}
              icon={<RefreshCw size={16} color={appTheme.colors.primary} />}
              disabled={planning}
              onPress={() => buildPlan(profile)}
              color={appTheme.colors.primary}
              style={{marginBottom: 20}}
            />
          </>
        )}
      </ScrollView>
      <BottomBar active="Planner" />
    </SafeAreaView>
  );
};

export default PlannerScreen;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  centerBox: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  loadingTitle: {marginTop: 14, fontSize: 16, fontWeight: '700', color: appTheme.colors.text},
  headerSimple: {paddingHorizontal: 18, paddingTop: 10},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
  },
  headerTitle: {fontSize: 25, fontWeight: '800', color: appTheme.colors.text},
  headerSub: {fontSize: 13.5, color: appTheme.colors.muted, marginTop: 2},
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: appTheme.colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  editBtnText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 13},
  scrollContent: {paddingHorizontal: 16, paddingTop: 4, paddingBottom: 20},
  bigIconCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: appTheme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {fontSize: 20, fontWeight: '800', color: appTheme.colors.text, textAlign: 'center'},
  emptySub: {fontSize: 14, color: appTheme.colors.textSecondary, textAlign: 'center', lineHeight: 21, marginTop: 8},
  planningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: appTheme.colors.primaryLight,
    borderColor: '#C7D2FE',
    marginBottom: 12,
  },
  planningTitle: {fontSize: 14, fontWeight: '700', color: appTheme.colors.primary},
  planningSub: {fontSize: 12, color: appTheme.colors.textSecondary, marginTop: 2},
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: appTheme.colors.redBg,
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  errorText: {flex: 1, color: appTheme.colors.red, fontSize: 13, fontWeight: '500'},
  goalCard: {
    backgroundColor: appTheme.colors.navy,
    borderRadius: 22,
    padding: 18,
  },
  goalTopRow: {flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10},
  goalOverline: {color: '#A5B4FC', fontSize: 11, fontWeight: '800', letterSpacing: 0.8},
  goalTitle: {color: '#fff', fontSize: 24, fontWeight: '800', marginTop: 3},
  goalCost: {color: '#C7D2FE', fontSize: 13.5, marginTop: 4},
  goalNumbersRow: {flexDirection: 'row', gap: 10, marginTop: 16},
  goalNumBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 14,
    padding: 12,
  },
  goalNumValue: {color: '#fff', fontSize: 20, fontWeight: '800'},
  goalNumLabel: {color: '#C7D2FE', fontSize: 12, marginTop: 2},
  shortfallBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(245,158,11,0.2)',
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
  },
  shortfallText: {flex: 1, color: '#FDE68A', fontSize: 12.5, lineHeight: 18},
  noGoalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: appTheme.colors.purpleBg,
    borderRadius: 16,
    padding: 14,
  },
  noGoalText: {flex: 1, color: appTheme.colors.purple, fontWeight: '600', fontSize: 13.5},
  sectionTitle: {fontSize: 17, fontWeight: '800', color: appTheme.colors.text},
  stackedBar: {flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: '#E5E7EB'},
  barSeg: {height: '100%'},
  bucketRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  dot: {width: 10, height: 10, borderRadius: 5},
  bucketName: {fontSize: 14, fontWeight: '700', color: appTheme.colors.text},
  bucketMeta: {fontSize: 11.5, color: appTheme.colors.muted, marginTop: 2},
  bucketValue: {fontSize: 15, fontWeight: '800', color: appTheme.colors.text},
  dailyWeeklyRow: {flexDirection: 'row', gap: 10, marginTop: 16},
  dwBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: appTheme.colors.cardAlt,
    borderRadius: 12,
    padding: 11,
  },
  dwValue: {fontSize: 15, fontWeight: '800', color: appTheme.colors.text},
  dwUnit: {fontSize: 12, fontWeight: '600', color: appTheme.colors.muted},
  budgetFootnote: {fontSize: 11.5, color: appTheme.colors.muted, marginTop: 10},
  aiCoachCard: {marginTop: 14, backgroundColor: '#F5F3FF', borderColor: '#DDD6FE'},
  cardTitle: {fontSize: 16, fontWeight: '800', color: appTheme.colors.text},
  coachBody: {fontSize: 14, color: appTheme.colors.text, lineHeight: 21},
  coachSubHead: {fontSize: 13, fontWeight: '700', color: appTheme.colors.textSecondary, marginBottom: 4},
  coachDivider: {height: 1, backgroundColor: '#DDD6FE', marginVertical: 12},
  aiNote: {fontSize: 11.5, color: appTheme.colors.muted, marginTop: 8, fontStyle: 'italic'},
  essentialCard: {marginTop: 12},
  cardBodyMuted: {fontSize: 13, color: appTheme.colors.textSecondary, lineHeight: 19},
  merchantRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  mIcon: {width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  mName: {fontSize: 14, fontWeight: '700', color: appTheme.colors.text},
  mMeta: {fontSize: 11.5, color: appTheme.colors.muted, marginTop: 1},
  mAmount: {fontSize: 14, fontWeight: '800', color: appTheme.colors.green},
  protectedExamples: {backgroundColor: appTheme.colors.greenBg, borderRadius: 10, padding: 10, marginTop: 10},
  protectedExampleText: {fontSize: 12.5, color: '#166534', lineHeight: 18},
  cutCard: {marginTop: 12},
  limitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  limitCat: {fontSize: 14.5, fontWeight: '700', color: appTheme.colors.text},
  limitReason: {fontSize: 11.5, color: appTheme.colors.muted, marginTop: 2},
  limitNow: {fontSize: 12.5, color: appTheme.colors.muted, fontWeight: '600'},
  limitTarget: {fontSize: 15, color: appTheme.colors.red, fontWeight: '800'},
  tipText: {flex: 1, fontSize: 13.5, color: appTheme.colors.text, lineHeight: 20},
  weekendCard: {marginBottom: 12, backgroundColor: '#FFFBEB', borderColor: '#FDE68A'},
  weekendStat: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
  },
  weekendStatLabel: {fontSize: 12, color: '#92400E', fontWeight: '600'},
  weekendStatValue: {fontSize: 15, fontWeight: '800', color: '#92400E'},
  numBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  numBadgeText: {fontSize: 11, fontWeight: '800', color: '#92400E'},
});
