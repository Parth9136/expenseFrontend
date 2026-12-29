import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  StyleProp,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {Home, Sparkles, Users, Smartphone, ArrowDownLeft, ArrowUpRight} from 'lucide-react-native';
import {appTheme, CATEGORY_META} from '../theme/appTheme';
import {Transaction, toNumberAmount, toDateObj, formatINR, formatShortDate, isDebit, platformBucket} from '../utils/format';

export const Card = ({children, style}: {children: React.ReactNode; style?: StyleProp<ViewStyle>}) => (
  <View style={[styles.card, style]}>{children}</View>
);

export const SectionHeader = ({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) => (
  <View style={styles.sectionHeader}>
    <View style={{flex: 1}}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {!!subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}
    </View>
    {right}
  </View>
);

export const PrimaryButton = ({
  title,
  onPress,
  loading,
  disabled,
  color,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  color?: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    disabled={disabled || loading}
    style={[
      styles.primaryBtn,
      color ? {backgroundColor: color} : null,
      (disabled || loading) && {opacity: 0.6},
      style,
    ]}>
    {loading ? (
      <ActivityIndicator color="#fff" size="small" />
    ) : (
      <>
        {icon}
        <Text style={styles.primaryBtnText}>{title}</Text>
      </>
    )}
  </TouchableOpacity>
);

export const SecondaryButton = ({
  title,
  onPress,
  icon,
  color,
  bgColor,
  small,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: React.ReactNode;
  color?: string;
  bgColor?: string;
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) => (
  <TouchableOpacity
    activeOpacity={0.8}
    onPress={onPress}
    disabled={disabled}
    style={[
      styles.secondaryBtn,
      small && styles.secondaryBtnSmall,
      bgColor ? {backgroundColor: bgColor} : null,
      color ? {borderColor: color} : null,
      disabled && {opacity: 0.5},
      style,
    ]}>
    {icon}
    <Text style={[styles.secondaryBtnText, small && {fontSize: 12}, color ? {color} : null]}>{title}</Text>
  </TouchableOpacity>
);

export const Pill = ({label, bg, color}: {label: string; bg: string; color: string}) => (
  <View style={[styles.pill, {backgroundColor: bg}]}>
    <Text style={[styles.pillText, {color}]}>{label}</Text>
  </View>
);

export const AvatarCircle = ({name, size = 42}: {name: string; size?: number}) => {
  const initials =
    (name || 'U')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(s => s[0]?.toUpperCase())
      .join('') || 'U';
  return (
    <View style={[styles.avatar, {width: size, height: size, borderRadius: size / 2}]}>
      <Text style={[styles.avatarText, {fontSize: size * 0.38}]}>{initials}</Text>
    </View>
  );
};

export const TransactionRow = ({
  item,
  onLongPress,
}: {
  item: Transaction;
  onLongPress?: () => void;
}) => {
  const category = item.category || 'Other';
  const meta = CATEGORY_META[category] || CATEGORY_META.Other;
  const debit = isDebit(item);
  const platform = platformBucket(item.platform);
  const dateObj = toDateObj(item);
  const amt = toNumberAmount(item.amount);

  return (
    <TouchableOpacity activeOpacity={0.75} onLongPress={onLongPress} style={styles.txRow}>
      <View style={[styles.txIconCircle, {backgroundColor: meta.bg}]}>
        <Text style={[styles.txIconText, {color: meta.color}]}>{meta.short}</Text>
      </View>
      <View style={{flex: 1, marginRight: 8}}>
        <Text style={styles.txMerchant} numberOfLines={1}>
          {item.merchant || 'Merchant'}
        </Text>
        <View style={styles.txMetaRow}>
          <Text style={styles.txMetaText}>{category}</Text>
          <Text style={styles.txDot}>•</Text>
          <Text style={styles.txMetaText}>{platform}</Text>
          <Text style={styles.txDot}>•</Text>
          <Text style={styles.txMetaText}>{formatShortDate(dateObj)}</Text>
        </View>
      </View>
      <View style={{flexDirection: 'row', alignItems: 'center'}}>
        {debit ? (
          <ArrowUpRight size={15} color={appTheme.colors.text} />
        ) : (
          <ArrowDownLeft size={15} color={appTheme.colors.green} />
        )}
        <Text style={[styles.txAmount, {color: debit ? appTheme.colors.text : appTheme.colors.green}]}>
          {debit ? '-' : '+'}
          {formatINR(amt, amt % 1 !== 0 ? 2 : 0)}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

type TabKey = 'Home' | 'Planner' | 'Splits' | 'Platforms';

export const BottomBar = ({active}: {active: TabKey}) => {
  const navigation = useNavigation<any>();
  const tabs: Array<{key: TabKey; label: string; Icon: any}> = [
    {key: 'Home', label: 'Home', Icon: Home},
    {key: 'Planner', label: 'AI Planner', Icon: Sparkles},
    {key: 'Splits', label: 'Splits', Icon: Users},
    {key: 'Platforms', label: 'Payment Apps', Icon: Smartphone},
  ];
  return (
    <View style={styles.bottomBar}>
      {tabs.map(t => {
        const isActive = t.key === active;
        const color = isActive ? appTheme.colors.primary : appTheme.colors.muted;
        return (
          <TouchableOpacity
            key={t.key}
            style={styles.bottomTab}
            onPress={() => {
              if (!isActive) navigation.navigate(t.key);
            }}>
            <t.Icon size={22} color={color} />
            <Text style={[styles.bottomTabLabel, {color, fontWeight: isActive ? '700' : '500'}]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: appTheme.colors.card,
    borderRadius: appTheme.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    ...appTheme.shadow,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: appTheme.colors.text,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: appTheme.colors.muted,
    marginTop: 2,
  },
  primaryBtn: {
    backgroundColor: appTheme.colors.primary,
    borderRadius: appTheme.radius.md,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: appTheme.radius.md,
    borderWidth: 1,
    borderColor: appTheme.colors.border,
    backgroundColor: appTheme.colors.card,
  },
  secondaryBtnSmall: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  secondaryBtnText: {
    color: appTheme.colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  avatar: {
    backgroundColor: appTheme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  avatarText: {
    color: appTheme.colors.primary,
    fontWeight: '800',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  txIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  txIconText: {
    fontSize: 13,
    fontWeight: '800',
  },
  txMerchant: {
    fontSize: 15,
    fontWeight: '600',
    color: appTheme.colors.text,
    marginBottom: 3,
  },
  txMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  txMetaText: {
    fontSize: 12,
    color: appTheme.colors.muted,
  },
  txDot: {
    fontSize: 11,
    color: '#9CA3AF',
    marginHorizontal: 5,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 3,
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: appTheme.colors.border,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 6,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  bottomTabLabel: {
    fontSize: 11.5,
  },
});
