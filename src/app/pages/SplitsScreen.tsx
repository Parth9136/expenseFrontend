import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Share,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Plus,
  Trash2,
  Bell,
  MessageCircle,
  Check,
  Eye,
  EyeOff,
  Send,
  Users,
  Wallet,
  Clock,
  Share2,
} from 'lucide-react-native';
import {appTheme} from '../theme/appTheme';
import {
  getSplits,
  getSplitSummary,
  createSplit,
  deleteSplit,
  recordRepayment,
  getProfile,
  getCurrentUserInfo,
  getExpenses,
  SplitBill,
  SplitParticipant,
  SplitSummary,
} from '../api/financeApi';
import {
  buildReminderText,
  sendReminderSms,
  openWhatsAppReminder,
  runAutoReminders,
} from '../utils/smsHelper';
import {formatINR, parseIndianAmount, formatShortDate, Transaction} from '../utils/format';
import {Card, PrimaryButton, SecondaryButton, BottomBar, Pill, AvatarCircle} from '../components/ui';

interface FriendDraft {
  name: string;
  phone: string;
  share: string;
}

const emptyFriend = (): FriendDraft => ({name: '', phone: '', share: ''});

const SplitsScreen = ({navigation, route}: any) => {
  const [bills, setBills] = useState<SplitBill[]>([]);
  const [summary, setSummary] = useState<SplitSummary | null>(null);
  const [credits, setCredits] = useState<Transaction[]>([]);
  const [ownerName, setOwnerName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'Pending' | 'All' | 'Repayments'>('Pending');
  const [autoRemind, setAutoRemind] = useState(true);
  const [autoNotice, setAutoNotice] = useState('');
  const [checkingReminders, setCheckingReminders] = useState(false);

  // Create form
  const [showCreate, setShowCreate] = useState(Boolean(route?.params?.openCreate));
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [dueDays, setDueDays] = useState(7);
  const [splitWithSelf, setSplitWithSelf] = useState(true);
  const [friends, setFriends] = useState<FriendDraft[]>([emptyFriend(), emptyFriend()]);
  const [creating, setCreating] = useState(false);

  // Repayment + preview state per participant
  const [repayInputs, setRepayInputs] = useState<Record<number, string>>({});
  const [showRepay, setShowRepay] = useState<Record<number, boolean>>({});
  const [showPreview, setShowPreview] = useState<Record<number, boolean>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    if (route?.params?.openCreate) {
      setShowCreate(true);
      setTab('All');
    }
  }, [route?.params?.openCreate]);

  useEffect(() => {
    (async () => {
      const val = await AsyncStorage.getItem('autoRemindEnabled');
      setAutoRemind(val === null ? true : val === 'true');
    })();
  }, []);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [b, s, prof, info, exp] = await Promise.all([
        getSplits(),
        getSplitSummary(),
        getProfile().catch(() => null),
        getCurrentUserInfo().catch(() => null),
        getExpenses().catch(() => []),
      ]);
      setBills(b);
      setSummary(s);
      setCredits(exp.filter(e => String(e.transaction_type || '').toLowerCase() === 'credit'));
      const resolvedOwner =
        (prof?.user_name && prof.user_name.trim()) ||
        (info?.firstName && info.firstName.trim()) ||
        info?.username ||
        'me';
      setOwnerName(resolvedOwner || 'me');
    } catch (e: any) {
      Alert.alert('Could not load splits', e?.message || 'Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
      runAutoReminders()
        .then(res => {
          if (res.sentCount > 0) {
            setAutoNotice(`Auto-sent SMS reminders to ${res.sentNames.join(', ')}.`);
            loadData(false);
          }
        })
        .catch(() => {});
    }, [loadData]),
  );

  const toggleAutoRemind = async (val: boolean) => {
    setAutoRemind(val);
    await AsyncStorage.setItem('autoRemindEnabled', String(val));
    if (val) {
      handleCheckRemindersNow();
    }
  };

  const handleCheckRemindersNow = async () => {
    setCheckingReminders(true);
    try {
      const res = await runAutoReminders(ownerName || 'me');
      if (res.sentCount > 0) {
        setAutoNotice(`Sent ${res.sentCount} automatic SMS reminder(s) to ${res.sentNames.join(', ')}.`);
      } else if (res.dueCount === 0) {
        setAutoNotice('No unpaid dues are past their reminder date right now.');
      } else {
        setAutoNotice('Dues are waiting — tap "SMS" next to a friend below or add their phone number.');
      }
      await loadData(false);
    } finally {
      setCheckingReminders(false);
    }
  };

  const updateFriend = (idx: number, field: keyof FriendDraft, value: string) => {
    setFriends(prev => prev.map((f, i) => (i === idx ? {...f, [field]: value} : f)));
  };

  const totalNum = parseIndianAmount(totalAmount);
  const validFriendsCount = friends.filter(f => f.name.trim()).length || 1;
  const divisor = validFriendsCount + (splitWithSelf ? 1 : 0);
  const estimatedShare = totalNum > 0 ? totalNum / divisor : 0;

  const handleCreateSplit = async () => {
    if (!title.trim()) {
      Alert.alert('Bill title needed', 'Give this split a name, like "Goa dinner" or "Flat groceries".');
      return;
    }
    if (totalNum <= 0) {
      Alert.alert('Amount needed', 'Enter how much you paid in total.');
      return;
    }
    const cleaned = friends
      .filter(f => f.name.trim())
      .map(f => ({
        friend_name: f.name.trim(),
        friend_phone: f.phone.trim() || undefined,
        share_amount: f.share.trim() ? parseIndianAmount(f.share) : undefined,
      }));
    if (cleaned.length === 0) {
      Alert.alert('Add a friend', 'Add at least one friend who owes you a share.');
      return;
    }

    setCreating(true);
    try {
      await createSplit({
        title: title.trim(),
        total_amount: totalNum,
        due_days: dueDays,
        split_with_self: splitWithSelf,
        owner_name: ownerName || 'me',
        participants: cleaned,
      });
      setTitle('');
      setTotalAmount('');
      setFriends([emptyFriend(), emptyFriend()]);
      setShowCreate(false);
      setTab('All');
      await loadData(false);
      Alert.alert('Split created!', 'We will track who owes what. Reminders start automatically once the due days pass.');
    } catch (e: any) {
      Alert.alert('Could not create split', e?.message || 'Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleSendSms = async (p: SplitParticipant) => {
    setBusyId(p.id);
    try {
      await sendReminderSms(p, ownerName);
      const msg = buildReminderText(p, ownerName);
      Alert.alert('SMS reminder sent', `Texted ${p.friend_name}:\n\n"${msg}"`);
      await loadData(false);
    } catch (e: any) {
      Alert.alert('SMS not sent', e?.message || 'Could not send SMS. Try WhatsApp or Share below.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecordRepayment = async (p: SplitParticipant) => {
    const amt = repayInputs[p.id] !== undefined ? parseIndianAmount(repayInputs[p.id]) : p.remaining_amount;
    if (amt <= 0) {
      Alert.alert('Enter amount', 'Enter how much money you received.');
      return;
    }
    setBusyId(p.id);
    try {
      const updated = await recordRepayment(p.id, amt);
      setShowRepay(prev => ({...prev, [p.id]: false}));
      setRepayInputs(prev => ({...prev, [p.id]: ''}));
      await loadData(false);
      Alert.alert(
        updated.status === 'PAID' ? 'All settled! 🎉' : 'Payment recorded',
        `${p.friend_name} paid ${formatINR(amt)}. ${
          updated.status === 'PAID' ? 'This split is fully settled.' : `Remaining: ${formatINR(updated.remaining_amount)}.`
        }`,
      );
    } catch (e: any) {
      Alert.alert('Could not save payment', e?.message || 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBill = (bill: SplitBill) => {
    Alert.alert('Delete this split?', `"${bill.title}" and its tracking will be removed.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteSplit(bill.id).catch(() => {});
          loadData(false);
        },
      },
    ]);
  };

  const statusPill = (status: string) => {
    switch (status) {
      case 'PAID':
        return <Pill label="PAID" bg={appTheme.colors.greenBg} color={appTheme.colors.green} />;
      case 'OVERDUE':
        return <Pill label="OVERDUE" bg={appTheme.colors.redBg} color={appTheme.colors.red} />;
      case 'PARTIAL':
        return <Pill label="PARTIAL" bg={appTheme.colors.amberBg} color={appTheme.colors.amber} />;
      default:
        return <Pill label="PENDING" bg="#F3F4F6" color={appTheme.colors.textSecondary} />;
    }
  };

  const visibleBills = useMemo(() => {
    if (tab === 'All') return bills;
    return bills.filter(b =>
      (b.participants || []).some(p => p.status !== 'PAID'),
    );
  }, [bills, tab]);

  const repaymentsReceived = useMemo(() => {
    const items: Array<{p: SplitParticipant; bill: SplitBill}> = [];
    for (const b of bills) {
      for (const p of b.participants || []) {
        if (Number(p.paid_amount) > 0) {
          items.push({p, bill: b});
        }
      }
    }
    return items.sort((a, b) => {
      const ta = a.p.paid_at ? new Date(a.p.paid_at).getTime() : 0;
      const tb = b.p.paid_at ? new Date(b.p.paid_at).getTime() : 0;
      return tb - ta;
    });
  }, [bills]);

  const renderParticipant = (p: SplitParticipant, compact = false) => {
    const dueLabel = (() => {
      if (p.status === 'PAID') return p.paid_at ? `Paid on ${formatShortDate(new Date(p.paid_at))}` : 'Paid';
      if (p.days_until_due === null || p.days_until_due === undefined) return '';
      if (p.days_until_due < 0) return `Overdue by ${Math.abs(p.days_until_due)} day${Math.abs(p.days_until_due) === 1 ? '' : 's'}`;
      if (p.days_until_due === 0) return 'Reminder due today!';
      return `Reminds in ${p.days_until_due} day${p.days_until_due === 1 ? '' : 's'}`;
    })();

    const isPaid = p.status === 'PAID';

    return (
      <View key={p.id} style={[styles.participantBox, compact && {borderWidth: 0}]}>
        <View style={styles.partRow}>
          <AvatarCircle name={p.friend_name} size={40} />
          <View style={{flex: 1, marginLeft: 10}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
              <Text style={styles.friendName}>{p.friend_name}</Text>
              {statusPill(p.status)}
            </View>
            <Text style={styles.partMeta}>
              {compact ? `${p.bill_title} • ` : ''}
              {dueLabel}
              {p.reminder_count > 0 ? ` • Reminded ${p.reminder_count}x` : ''}
            </Text>
          </View>
          <View style={{alignItems: 'flex-end'}}>
            <Text style={[styles.remainingAmt, isPaid && {color: appTheme.colors.green}]}>
              {isPaid ? 'Settled' : formatINR(p.remaining_amount)}
            </Text>
            {!isPaid && p.paid_amount > 0 && (
              <Text style={styles.paidSmall}>
                {formatINR(p.paid_amount)} of {formatINR(p.share_amount)} paid
              </Text>
            )}
          </View>
        </View>

        {!isPaid && (
          <>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, {backgroundColor: appTheme.colors.primary}]}
                disabled={busyId === p.id}
                onPress={() => handleSendSms(p)}>
                <Send size={13} color="#fff" />
                <Text style={[styles.actionBtnText, {color: '#fff'}]}>SMS</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, {backgroundColor: '#DCFCE7'}]}
                onPress={() => openWhatsAppReminder(p, ownerName).catch(() => {})}>
                <MessageCircle size={13} color="#15803D" />
                <Text style={[styles.actionBtnText, {color: '#15803D'}]}>WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, {backgroundColor: appTheme.colors.primaryLight}]}
                onPress={() => shareReminderSafe(p, ownerName)}>
                <Share2 size={13} color={appTheme.colors.primary} />
                <Text style={[styles.actionBtnText, {color: appTheme.colors.primary}]}>Share</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, {backgroundColor: appTheme.colors.cardAlt}]}
                onPress={() => {
                  setShowRepay(prev => ({...prev, [p.id]: !prev[p.id]}));
                  setRepayInputs(prev => ({...prev, [p.id]: prev[p.id] || String(p.remaining_amount)}));
                }}>
                <Check size={13} color={appTheme.colors.text} />
                <Text style={[styles.actionBtnText, {color: appTheme.colors.text}]}>Received</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.previewBtn}
                onPress={() => setShowPreview(prev => ({...prev, [p.id]: !prev[p.id]}))}>
                {showPreview[p.id] ? <EyeOff size={16} color={appTheme.colors.muted} /> : <Eye size={16} color={appTheme.colors.muted} />}
              </TouchableOpacity>
            </View>

            {showRepay[p.id] && (
              <View style={styles.repayBox}>
                <TextInput
                  style={styles.repayInput}
                  keyboardType="decimal-pad"
                  value={repayInputs[p.id] ?? String(p.remaining_amount)}
                  onChangeText={t => setRepayInputs(prev => ({...prev, [p.id]: t}))}
                  placeholder="Amount received"
                  placeholderTextColor="#9CA3AF"
                />
                <TouchableOpacity
                  style={styles.repaySaveBtn}
                  disabled={busyId === p.id}
                  onPress={() => handleRecordRepayment(p)}>
                  <Text style={styles.repaySaveText}>Confirm received</Text>
                </TouchableOpacity>
              </View>
            )}

            {showPreview[p.id] && (
              <View style={styles.previewBubble}>
                <Text style={styles.previewBubbleLabel}>SMS preview {p.friend_phone ? `(to ${p.friend_phone})` : '(add phone number to send)'}</Text>
                <Text style={styles.previewBubbleText}>{buildReminderText(p, ownerName)}</Text>
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  const shareReminderSafe = async (p: SplitParticipant, owner: string) => {
    try {
      await Share.share({message: buildReminderText(p, owner)});
    } catch {
      // ignore share cancellation
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <View style={{flex: 1}}>
          <Text style={styles.headerTitle}>Split & Settle</Text>
          <Text style={styles.headerSub}>Track who owes you • auto-remind after due date</Text>
        </View>
        <TouchableOpacity
          style={[styles.newSplitBtn, showCreate && {backgroundColor: appTheme.colors.primary}]}
          onPress={() => setShowCreate(s => !s)}>
          <Plus size={17} color={showCreate ? '#fff' : appTheme.colors.primary} />
          <Text style={[styles.newSplitBtnText, showCreate && {color: '#fff'}]}>New split</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={appTheme.colors.primary} />
        }
        showsVerticalScrollIndicator={false}>
        {/* Summary cards */}
        <View style={styles.summaryRow}>
          <Card style={styles.summaryCard}>
            <Wallet size={16} color={appTheme.colors.red} />
            <Text style={styles.summaryLabel}>To receive</Text>
            <Text style={[styles.summaryValue, {color: appTheme.colors.red}]}>
              {formatINR(summary?.total_to_receive || 0)}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Check size={16} color={appTheme.colors.green} />
            <Text style={styles.summaryLabel}>Received back</Text>
            <Text style={[styles.summaryValue, {color: appTheme.colors.green}]}>
              {formatINR(summary?.total_received || 0)}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Clock size={16} color={appTheme.colors.amber} />
            <Text style={styles.summaryLabel}>Overdue</Text>
            <Text style={[styles.summaryValue, {color: appTheme.colors.amber}]}>
              {summary?.overdue_count || 0}
            </Text>
          </Card>
        </View>

        {/* Auto-reminder card */}
        <Card style={styles.autoCard}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1}}>
              <Bell size={19} color={appTheme.colors.primary} />
              <Text style={styles.cardTitle}>Automatic 1-week reminders</Text>
            </View>
            <Switch
              value={autoRemind}
              onValueChange={toggleAutoRemind}
              trackColor={{false: '#D1D5DB', true: '#A5B4FC'}}
              thumbColor={autoRemind ? appTheme.colors.primary : '#F4F3F4'}
            />
          </View>
          <Text style={styles.cardBody}>
            Once a friend hasn&apos;t paid after their due period (default 7 days), the app automatically sends an SMS saying{' '}
            <Text style={{fontWeight: '700'}}>&quot;u still need to pay {ownerName || 'me'} Rs....&quot;</Text>. Repeats at most once per day per person.
          </Text>
          <TouchableOpacity
            style={styles.checkNowBtn}
            disabled={checkingReminders}
            onPress={handleCheckRemindersNow}>
            <Text style={styles.checkNowText}>
              {checkingReminders ? 'Checking dues...' : 'Check & send due reminders now'}
            </Text>
          </TouchableOpacity>
          {!!autoNotice && (
            <View style={styles.autoNoticeBox}>
              <Text style={styles.autoNoticeText}>{autoNotice}</Text>
            </View>
          )}
        </Card>

        {/* Create split form */}
        {showCreate && (
          <Card style={styles.createCard}>
            <Text style={styles.cardTitle}>New group expense</Text>
            <Text style={styles.helperText}>You paid for a group — enter the total and who was part of it.</Text>

            <Text style={styles.label}>What was the bill for? *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Goa trip, Dinner at Barbeque Nation"
              placeholderTextColor="#9CA3AF"
              value={title}
              onChangeText={setTitle}
            />

            <Text style={styles.label}>Total amount you paid *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 3000"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={totalAmount}
              onChangeText={setTotalAmount}
            />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Split equally including my share</Text>
              <Switch
                value={splitWithSelf}
                onValueChange={setSplitWithSelf}
                trackColor={{false: '#D1D5DB', true: '#A5B4FC'}}
                thumbColor={splitWithSelf ? appTheme.colors.primary : '#F4F3F4'}
              />
            </View>
            {totalNum > 0 && (
              <Text style={styles.sharePreview}>
                {friends.filter(f => f.name.trim()).length} friend{friends.filter(f => f.name.trim()).length === 1 ? '' : 's'}
                {splitWithSelf ? ' + you' : ''} →{' '}
                <Text style={{fontWeight: '800', color: appTheme.colors.primary}}>
                  {formatINR(estimatedShare, estimatedShare % 1 !== 0 ? 2 : 0)} each
                </Text>{' '}
                (unless custom share entered)
              </Text>
            )}

            <Text style={styles.label}>Remind after (days unpaid)</Text>
            <View style={styles.chipRow}>
              {[1, 3, 7, 14].map(d => (
                <TouchableOpacity
                  key={d}
                  style={[styles.chip, dueDays === d && styles.chipActive]}
                  onPress={() => setDueDays(d)}>
                  <Text style={[styles.chipText, dueDays === d && {color: '#fff'}]}>
                    {d === 7 ? '1 week (7d)' : `${d} day${d > 1 ? 's' : ''}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12}}>
              <Text style={styles.label}>Friends who owe you *</Text>
              <TouchableOpacity onPress={() => setFriends(prev => [...prev, emptyFriend()])}>
                <Text style={styles.linkText}>+ Add friend</Text>
              </TouchableOpacity>
            </View>
            {friends.map((f, idx) => (
              <View key={idx} style={styles.friendDraftBox}>
                <View style={{flexDirection: 'row', gap: 8, alignItems: 'center'}}>
                  <TextInput
                    style={[styles.input, {flex: 1.3}]}
                    placeholder={`Friend ${idx + 1} name`}
                    placeholderTextColor="#9CA3AF"
                    value={f.name}
                    onChangeText={v => updateFriend(idx, 'name', v)}
                  />
                  <TextInput
                    style={[styles.input, {flex: 1.3}]}
                    placeholder="Phone (for SMS)"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="phone-pad"
                    value={f.phone}
                    onChangeText={v => updateFriend(idx, 'phone', v)}
                  />
                  {friends.length > 1 && (
                    <TouchableOpacity onPress={() => setFriends(prev => prev.filter((_, i) => i !== idx))} style={{padding: 4}}>
                      <Trash2 size={18} color={appTheme.colors.muted} />
                    </TouchableOpacity>
                  )}
                </View>
                <TextInput
                  style={[styles.input, {marginTop: 6, marginBottom: 2, paddingVertical: 7}]}
                  placeholder={`Custom share for ${f.name || 'friend'} (optional, blank = ${estimatedShare ? Math.round(estimatedShare) : 'equal'} split)`}
                  placeholderTextColor="#9CA3AF"
                  keyboardType="decimal-pad"
                  value={f.share}
                  onChangeText={v => updateFriend(idx, 'share', v)}
                />
              </View>
            ))}

            <TouchableOpacity style={styles.addFriendBtn} onPress={() => setFriends(prev => [...prev, emptyFriend()])}>
              <Plus size={15} color={appTheme.colors.primary} />
              <Text style={styles.addFriendText}>Add another friend</Text>
            </TouchableOpacity>

            <PrimaryButton
              title="Create Split & Start Tracking"
              loading={creating}
              onPress={handleCreateSplit}
              style={{marginTop: 14}}
            />
            <Text style={styles.emulatorTip}>
              Tip: To receive real reminder SMS on this emulator, put 15555215554 (the emulator&apos;s own number) as a friend&apos;s phone.
            </Text>
          </Card>
        )}

        {/* Tabs */}
        <View style={styles.tabsRow}>
          {(['Pending', 'All', 'Repayments'] as const).map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
              onPress={() => setTab(t)}>
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'Repayments' ? `Repayments (${repaymentsReceived.length})` : t}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
          <View style={{paddingVertical: 40, alignItems: 'center'}}>
            <ActivityIndicator color={appTheme.colors.primary} />
          </View>
        ) : tab === 'Repayments' ? (
          <>
            {repaymentsReceived.length === 0 ? (
              <Card>
                <Text style={styles.emptyText}>
                  No repayments recorded yet. When a friend pays you (via UPI SMS or &quot;Received&quot; button), it will appear here.
                </Text>
              </Card>
            ) : (
              <Card style={{paddingVertical: 4, marginBottom: 14}}>
                {repaymentsReceived.map(({p, bill}) => (
                  <View key={p.id} style={styles.repayHistoryRow}>
                    <View style={[styles.mIconCircle, {backgroundColor: appTheme.colors.greenBg}]}>
                      <Check size={18} color={appTheme.colors.green} />
                    </View>
                    <View style={{flex: 1}}>
                      <Text style={styles.friendName}>{p.friend_name} paid you {formatINR(p.paid_amount)}</Text>
                      <Text style={styles.partMeta}>
                        For {bill.title}
                        {p.paid_at ? ` • ${formatShortDate(new Date(p.paid_at))}` : ''}
                        {p.status !== 'PAID' ? ` • ${formatINR(p.remaining_amount)} still left` : ' • Fully settled'}
                      </Text>
                    </View>
                    {p.status !== 'PAID' && (
                      <TouchableOpacity
                        onPress={() => {
                          setTab('All');
                          setShowRepay(prev => ({...prev, [p.id]: true}));
                          setRepayInputs(prev => ({...prev, [p.id]: String(p.remaining_amount)}));
                        }}
                        style={styles.smallOutlineBtn}>
                        <Text style={styles.smallOutlineText}>Record</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </Card>
            )}

            {credits.length > 0 && (
              <Card>
                <Text style={styles.cardTitle}>Incoming money SMS (credits)</Text>
                <Text style={styles.cardBody}>Credits matching a friend&apos;s name or exact due amount settle their share automatically.</Text>
                {credits.slice(0, 6).map((c, i) => (
                  <View key={c.external_id || i} style={styles.creditRow}>
                    <Text style={styles.creditMerchant}>{c.merchant}</Text>
                    <Text style={styles.creditAmt}>+{formatINR(c.amount)}</Text>
                  </View>
                ))}
              </Card>
            )}
          </>
        ) : visibleBills.length === 0 ? (
          <Card style={{alignItems: 'center', paddingVertical: 26}}>
            <Users size={34} color={appTheme.colors.muted} />
            <Text style={[styles.cardTitle, {marginTop: 10}]}>
              {tab === 'Pending' ? 'No pending dues right now' : 'No splits yet'}
            </Text>
            <Text style={[styles.emptyText, {textAlign: 'center', marginTop: 6}]}>
              Split a dinner, trip or bill with friends. We&apos;ll remind them automatically if they don&apos;t pay within a week.
            </Text>
            <SecondaryButton
              title="Create your first split"
              color={appTheme.colors.primary}
              onPress={() => setShowCreate(true)}
              style={{marginTop: 14}}
            />
          </Card>
        ) : (
          visibleBills.map(bill => {
            const participants = (bill.participants || []).filter(p =>
              tab === 'Pending' ? p.status !== 'PAID' : true,
            );
            return (
              <Card key={bill.id} style={styles.billCard}>
                <View style={styles.billHeader}>
                  <View style={{flex: 1}}>
                    <Text style={styles.billTitle}>{bill.title}</Text>
                    <Text style={styles.partMeta}>
                      Total {formatINR(bill.total_amount)} • Paid by you • {bill.due_days}d reminder
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteBill(bill)} style={{padding: 6}}>
                    <Trash2 size={18} color={appTheme.colors.muted} />
                  </TouchableOpacity>
                </View>
                <View style={styles.divider} />
                {participants.map(p => renderParticipant(p))}
              </Card>
            );
          })
        )}
      </ScrollView>
      <BottomBar active="Splits" />
    </SafeAreaView>
  );
};

export default SplitsScreen;

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: appTheme.colors.bg},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  headerTitle: {fontSize: 25, fontWeight: '800', color: appTheme.colors.text},
  headerSub: {fontSize: 12.5, color: appTheme.colors.muted, marginTop: 2},
  newSplitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: appTheme.colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
  },
  newSplitBtnText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 13},
  scrollContent: {paddingHorizontal: 16, paddingBottom: 24},
  summaryRow: {flexDirection: 'row', gap: 8, marginBottom: 12},
  summaryCard: {flex: 1, padding: 12, gap: 3},
  summaryLabel: {fontSize: 11.5, color: appTheme.colors.muted, fontWeight: '600'},
  summaryValue: {fontSize: 17, fontWeight: '800'},
  autoCard: {marginBottom: 12},
  cardTitle: {fontSize: 16, fontWeight: '800', color: appTheme.colors.text},
  cardBody: {fontSize: 13, color: appTheme.colors.textSecondary, lineHeight: 19, marginTop: 8},
  checkNowBtn: {
    alignSelf: 'flex-start',
    backgroundColor: appTheme.colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 10,
  },
  checkNowText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 12.5},
  autoNoticeBox: {backgroundColor: appTheme.colors.greenBg, borderRadius: 10, padding: 10, marginTop: 10},
  autoNoticeText: {color: '#166534', fontSize: 12.5, fontWeight: '600'},
  createCard: {marginBottom: 14, backgroundColor: '#FFFFFF', borderColor: '#C7D2FE'},
  helperText: {fontSize: 12.5, color: appTheme.colors.muted, marginTop: 3, marginBottom: 4},
  label: {fontSize: 13, fontWeight: '700', color: appTheme.colors.textSecondary, marginTop: 10, marginBottom: 6},
  input: {
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
    color: appTheme.colors.text,
  },
  switchRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10},
  switchLabel: {fontSize: 13.5, fontWeight: '600', color: appTheme.colors.text},
  sharePreview: {fontSize: 12.5, color: appTheme.colors.textSecondary, marginTop: 4},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: appTheme.colors.cardAlt,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  chipActive: {backgroundColor: appTheme.colors.primary, borderColor: appTheme.colors.primary},
  chipText: {fontSize: 12, fontWeight: '600', color: appTheme.colors.textSecondary},
  friendDraftBox: {
    backgroundColor: appTheme.colors.cardAlt,
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#EEF0F4',
  },
  addFriendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: appTheme.colors.primary,
    borderRadius: 11,
    marginTop: 4,
  },
  addFriendText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 13},
  emulatorTip: {fontSize: 11.5, color: appTheme.colors.muted, textAlign: 'center', marginTop: 10, lineHeight: 16},
  tabsRow: {flexDirection: 'row', gap: 8, marginVertical: 6},
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: appTheme.colors.border,
  },
  tabBtnActive: {backgroundColor: appTheme.colors.primary, borderColor: appTheme.colors.primary},
  tabText: {fontSize: 13, fontWeight: '700', color: appTheme.colors.textSecondary},
  tabTextActive: {color: '#fff'},
  billCard: {marginBottom: 12, paddingVertical: 14},
  billHeader: {flexDirection: 'row', alignItems: 'center'},
  billTitle: {fontSize: 17, fontWeight: '800', color: appTheme.colors.text},
  divider: {height: 1, backgroundColor: '#F3F4F6', marginVertical: 8},
  participantBox: {paddingVertical: 10},
  partRow: {flexDirection: 'row', alignItems: 'center'},
  friendName: {fontSize: 15, fontWeight: '700', color: appTheme.colors.text},
  partMeta: {fontSize: 12, color: appTheme.colors.muted, marginTop: 3},
  remainingAmt: {fontSize: 16, fontWeight: '800', color: appTheme.colors.text},
  paidSmall: {fontSize: 11, color: appTheme.colors.muted, marginTop: 2},
  actionRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center'},
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  actionBtnText: {fontSize: 12, fontWeight: '700'},
  previewBtn: {padding: 6},
  repayBox: {flexDirection: 'row', gap: 8, marginTop: 10},
  repayInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: appTheme.colors.primary,
    borderRadius: 10,
    paddingHorizontal: 10,
    fontSize: 14,
    color: appTheme.colors.text,
    backgroundColor: '#fff',
  },
  repaySaveBtn: {
    backgroundColor: appTheme.colors.green,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  repaySaveText: {color: '#fff', fontWeight: '700', fontSize: 13},
  previewBubble: {
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 3,
    borderLeftColor: appTheme.colors.primary,
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
  },
  previewBubbleLabel: {fontSize: 11, color: appTheme.colors.muted, fontWeight: '700', marginBottom: 3},
  previewBubbleText: {fontSize: 12.5, color: appTheme.colors.text, lineHeight: 18},
  repayHistoryRow: {flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11},
  mIconCircle: {width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center'},
  smallOutlineBtn: {
    borderWidth: 1,
    borderColor: appTheme.colors.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallOutlineText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 12},
  creditRow: {flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8},
  creditMerchant: {fontSize: 13.5, fontWeight: '600', color: appTheme.colors.text},
  creditAmt: {fontSize: 14, fontWeight: '800', color: appTheme.colors.green},
  emptyText: {fontSize: 13, color: appTheme.colors.muted, lineHeight: 20},
  linkText: {color: appTheme.colors.primary, fontWeight: '700', fontSize: 13},
});
