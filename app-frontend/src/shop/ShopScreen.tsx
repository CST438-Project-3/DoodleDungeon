import { dungeon } from '../dungeonTheme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api';
import { ClassSymbol } from '../guardians/classInfo';
import { GUARDIAN_CLASSES } from '../guardians/guardian';
import { backdropInk, CosmeticMark } from './ShopArt';
import { TREASURE_INKS } from './cosmetics';
import { equipShopItem, getShopState, purchaseShopItem, unequipShopItem,
  type ShopItem, type ShopState } from './shopApi';

type Props = {
  token: string;
  onSessionExpired: () => void;
  onStateChange: (state: ShopState) => void;
};

const categories = ['Guardian frames', 'Class flair', 'Avatars', 'Brush colors', 'Roster backdrops'] as const;
type Category = typeof categories[number];

function categoryFor(item: ShopItem): Category {
  const slot = item.slot ?? 'guardian-frame';
  if (slot.startsWith('flair-')) return 'Class flair';
  if (slot === 'avatar' || slot === 'avatar-border') return 'Avatars';
  if (slot === 'palette') return 'Brush colors';
  if (slot === 'roster-backdrop') return 'Roster backdrops';
  return 'Guardian frames';
}

function ItemPreview({ item }: { item: ShopItem }) {
  const guardianClass = GUARDIAN_CLASSES.find(name => item.slot === 'flair-' + name.toLowerCase());
  if (guardianClass) return <View style={[styles.preview, { backgroundColor: item.frameColor }]}>
    <ClassSymbol guardianClass={guardianClass} color="#ffffff" size={54} />
  </View>;
  if (item.slot === 'palette') return <View style={[styles.preview, styles.inkPreview]}>
    {TREASURE_INKS.map(ink => <View key={ink.name} accessibilityLabel={ink.name}
      style={[styles.swatch, { backgroundColor: ink.color }]} />)}
  </View>;
  if (item.slot === 'avatar') return <View style={styles.preview}>
    <View style={[styles.avatarPreview, { backgroundColor: item.frameColor }]}><CosmeticMark mark={item.mark} size={54} /></View>
  </View>;
  if (item.slot === 'avatar-border') return <View style={styles.preview}>
    <View style={[styles.avatarPreview, styles.outline, { borderColor: item.frameColor }]}>
      <CosmeticMark mark="ghost" color={dungeon.text} size={48} />
    </View>
  </View>;
  if (item.slot === 'roster-backdrop') return <View style={[styles.preview, { backgroundColor: item.frameColor }]}>
    <CosmeticMark mark={item.mark} color={backdropInk(item.frameColor)} size={60} />
  </View>;
  return <View style={[styles.preview, styles.outline, { borderColor: item.frameColor }]}>
    <CosmeticMark mark="moth" color={dungeon.ember} size={58} />
  </View>;
}

export default function ShopScreen({ token, onSessionExpired, onStateChange }: Props) {
  const [shop, setShop] = useState<ShopState | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingItem, setPendingItem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>('Guardian frames');
  const requestId = useRef(0);

  const loadShop = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const state = await getShopState(token);
      if (request !== requestId.current) return;
      setShop(state);
      onStateChange(state);
    } catch (problem) {
      if (request !== requestId.current) return;
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      else setError(problem instanceof ApiError ? problem.message : 'Unable to load the shop. Please retry.');
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [onSessionExpired, onStateChange, token]);

  useEffect(() => {
    setShop(null);
    setPendingItem(null);
    void loadShop();
    return () => { requestId.current += 1; };
  }, [loadShop]);

  async function updateItem(itemId: string, action: 'purchase' | 'equip' | 'unequip') {
    if (pendingItem) return;
    const request = ++requestId.current;
    setPendingItem(itemId);
    setError(null);
    setMessage(null);
    try {
      const update = { purchase: purchaseShopItem, equip: equipShopItem, unequip: unequipShopItem }[action];
      const state = await update(token, itemId);
      if (request !== requestId.current) return;
      setShop(state);
      onStateChange(state);
      const item = state.items.find(candidate => candidate.id === itemId);
      setMessage(`${item?.name ?? 'Item'} ${{ purchase: 'purchased', equip: 'equipped', unequip: 'removed' }[action]}.`);
    } catch (problem) {
      if (request !== requestId.current) return;
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      else setError(problem instanceof ApiError ? problem.message : 'Unable to update your shop. Please retry.');
    } finally {
      if (request === requestId.current) setPendingItem(null);
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text accessibilityRole="header" style={styles.title}>Guardian shop</Text>
          <Text style={styles.subtitle}>Spend coins to customize your guardians, profile, and teams.</Text>
        </View>
        {shop && <View accessibilityLabel={`${shop.coinBalance} coins`} style={styles.balance}>
          <Text style={styles.coinIcon}>◉</Text>
          <Text style={styles.balanceText}>{shop.coinBalance} coins</Text>
        </View>}
      </View>
      <View accessibilityRole="tablist" accessibilityLabel="Shop categories" style={styles.categories}>
        {categories.map(option => (
          <Pressable key={option} accessibilityRole="tab" aria-selected={category === option}
            onPress={() => setCategory(option)} style={[styles.category, category === option && styles.button]}>
            <Text style={category === option ? styles.buttonText : styles.ownedButtonText}>{option}</Text>
          </Pressable>
        ))}
      </View>

      {loading && <ActivityIndicator color={dungeon.ember} accessibilityLabel="Loading shop" />}
      {error && <View style={styles.message}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => void loadShop()} style={styles.button}>
          <Text style={styles.buttonText}>Retry</Text>
        </Pressable>
      </View>}
      {!loading && shop && (
        <View style={styles.items}>
          {shop.items.filter(item => categoryFor(item) === category).map(item => (
            <View key={item.id} style={styles.card}>
              <ItemPreview item={item} />
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.description}>{item.description}</Text>
              <Text style={styles.price}>{item.owned ? item.equipped ? 'Equipped' : 'Owned' : `${item.price} coins`}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={pendingItem !== null || (item.owned && item.slot === 'palette')}
                onPress={() => void updateItem(item.id, item.equipped ? 'unequip' : item.owned ? 'equip' : 'purchase')}
                style={[styles.button, item.owned && styles.ownedButton, pendingItem === item.id && styles.disabled]}
              >
                <Text style={[styles.buttonText, item.owned && styles.ownedButtonText]}>
                  {pendingItem === item.id ? 'Saving…'
                    : item.equipped ? 'Remove'
                      : item.owned && item.slot === 'palette' ? 'Unlocked'
                      : item.owned ? 'Equip'
                        : 'Buy'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {message && <Text accessibilityRole="status" style={styles.success}>{message}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { alignSelf: 'center', width: '100%', maxWidth: 950, padding: 24, gap: 18 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { color: dungeon.text, fontFamily: 'Georgia', fontSize: 32, fontWeight: '700' },
  subtitle: { color: dungeon.muted, lineHeight: 22 },
  balance: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 14, borderRadius: 8, backgroundColor: dungeon.recess, borderWidth: 1, borderColor: dungeon.outline },
  coinIcon: { color: dungeon.gold, fontSize: 20, fontWeight: '800' },
  balanceText: { color: dungeon.gold, fontSize: 16, fontWeight: '800' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  category: { backgroundColor: dungeon.raised, borderRadius: 8, paddingHorizontal: 14,
    minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  items: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: { width: 220, maxWidth: '100%', backgroundColor: dungeon.stone, padding: 16,
    borderRadius: 8, borderWidth: 1, borderColor: dungeon.seam, gap: 9 },
  preview: { height: 102, borderRadius: 14, backgroundColor: dungeon.raised,
    alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 5 },
  avatarPreview: { width: 74, height: 74, borderRadius: 37, backgroundColor: dungeon.stone,
    alignItems: 'center', justifyContent: 'center' },
  inkPreview: { flexDirection: 'row', gap: 8 },
  swatch: { width: 33, height: 33, borderRadius: 17 },
  itemName: { color: dungeon.text, fontSize: 18, fontWeight: '700' },
  description: { minHeight: 40, color: dungeon.muted, lineHeight: 20 },
  price: { color: dungeon.gold, fontWeight: '700' },
  button: { minHeight: 42, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 14, borderRadius: 8, backgroundColor: dungeon.red },
  buttonText: { color: '#fff', fontWeight: '700' },
  ownedButton: { backgroundColor: dungeon.raised, borderWidth: 1, borderColor: dungeon.outline },
  ownedButtonText: { color: dungeon.text },
  disabled: { opacity: 0.6 },
  message: { alignItems: 'flex-start', gap: 8 },
  error: { color: dungeon.error },
  success: { color: dungeon.ember, fontWeight: '700' },
});
