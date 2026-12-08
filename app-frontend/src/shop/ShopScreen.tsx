import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api';
import { equipShopItem, getShopState, purchaseShopItem, type ShopState } from './shopApi';

type Props = {
  token: string;
  onSessionExpired: () => void;
  onStateChange: (state: ShopState) => void;
};

export default function ShopScreen({ token, onSessionExpired, onStateChange }: Props) {
  const [shop, setShop] = useState<ShopState | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingItem, setPendingItem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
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

  async function updateItem(itemId: string, action: 'purchase' | 'equip') {
    if (pendingItem) return;
    const request = ++requestId.current;
    setPendingItem(itemId);
    setError(null);
    setMessage(null);
    try {
      const state = action === 'purchase'
        ? await purchaseShopItem(token, itemId)
        : await equipShopItem(token, itemId);
      if (request !== requestId.current) return;
      setShop(state);
      onStateChange(state);
      const item = state.items.find(candidate => candidate.id === itemId);
      setMessage(action === 'purchase' ? `${item?.name ?? 'Item'} purchased.` : `${item?.name ?? 'Item'} equipped.`);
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
          <Text style={styles.subtitle}>Spend coins on portrait frames for your guardians.</Text>
        </View>
        {shop && <View accessibilityLabel={`${shop.coinBalance} coins`} style={styles.balance}>
          <Text style={styles.coinIcon}>◉</Text>
          <Text style={styles.balanceText}>{shop.coinBalance} coins</Text>
        </View>}
      </View>

      {loading && <ActivityIndicator accessibilityLabel="Loading shop" />}
      {error && <View style={styles.message}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => void loadShop()} style={styles.button}>
          <Text style={styles.buttonText}>Retry</Text>
        </Pressable>
      </View>}
      {!loading && shop && (
        <View style={styles.items}>
          {shop.items.map(item => (
            <View key={item.id} style={styles.card}>
              <View style={[styles.preview, { borderColor: item.frameColor }]}>
                <Text style={styles.previewMark}>D</Text>
              </View>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.description}>{item.description}</Text>
              <Text style={styles.price}>{item.price} coins</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: pendingItem !== null || item.equipped }}
                disabled={pendingItem !== null || item.equipped}
                onPress={() => void updateItem(item.id, item.owned ? 'equip' : 'purchase')}
                style={[styles.button, item.owned && styles.ownedButton, pendingItem === item.id && styles.disabled]}
              >
                <Text style={[styles.buttonText, item.owned && styles.ownedButtonText]}>
                  {pendingItem === item.id ? 'Saving…'
                    : item.equipped ? 'Equipped'
                      : item.owned ? 'Equip'
                        : 'Buy'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {message && <Text accessibilityRole="status" style={styles.success}>{message}</Text>}
      <Text style={styles.hint}>Win a battle to earn 10 coins. Your shop items are saved to your account.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f4f1eb' },
  content: { alignSelf: 'center', width: '100%', maxWidth: 950, padding: 24, gap: 18 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { color: '#263a35', fontSize: 30, fontWeight: '800' },
  subtitle: { color: '#52615a', lineHeight: 22 },
  balance: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#fff2c2' },
  coinIcon: { color: '#9b6b06', fontSize: 20, fontWeight: '800' },
  balanceText: { color: '#6f4a00', fontSize: 16, fontWeight: '800' },
  items: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: { width: 220, maxWidth: '100%', flexGrow: 1, backgroundColor: '#fff', padding: 16,
    borderRadius: 12, gap: 9 },
  preview: { height: 100, borderWidth: 5, borderRadius: 14, backgroundColor: '#edf2ec',
    alignItems: 'center', justifyContent: 'center' },
  previewMark: { color: '#315d4e', fontSize: 42, fontWeight: '800' },
  itemName: { color: '#263a35', fontSize: 18, fontWeight: '700' },
  description: { minHeight: 40, color: '#52615a', lineHeight: 20 },
  price: { color: '#6f4a00', fontWeight: '700' },
  button: { minHeight: 42, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#315d4e' },
  buttonText: { color: '#fff', fontWeight: '700' },
  ownedButton: { backgroundColor: '#e5ebe5', borderWidth: 1, borderColor: '#95a89d' },
  ownedButtonText: { color: '#263a35' },
  disabled: { opacity: 0.6 },
  message: { alignItems: 'flex-start', gap: 8 },
  error: { color: '#b3261e' },
  success: { color: '#315d4e', fontWeight: '700' },
  hint: { color: '#52615a' },
});
