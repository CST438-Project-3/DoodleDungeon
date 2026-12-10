import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiError } from './api';
import { checkModerationAccess } from './admin/adminApi';
import AdminModerationScreen from './admin/AdminModerationScreen';
import BattleScreen from './battle/BattleScreen';
import CreateGuardianScreen from './guardians/CreateGuardianScreen';
import { GuardianArtwork } from './guardians/GuardianDrawing';
import { listGuardians, saveGuardian, type SavedGuardian } from './guardians/guardianApi';
import type { Guardian } from './guardians/guardian';
import RostersScreen from './rosters/RostersScreen';
import ShopScreen from './shop/ShopScreen';
import type { ShopState } from './shop/shopApi';
import UserSettingsScreen from './users/UserSettingsScreen';
import { getMyProfile, type UserProfile } from './users/userApi';
import UserProfileScreen from './users/UserProfileScreen';

type Props = {
  token: string;
  displayName: string;
  onLogout: () => void;
  onSessionExpired: () => void;
};

const TABS = ['Guardians', 'Rosters', 'Battle', 'Shop', 'Stats'] as const;
type Tab = typeof TABS[number];

export default function HomeScreen({ token, displayName, onLogout, onSessionExpired }: Props) {
  const [guardians, setGuardians] = useState<SavedGuardian[]>([]);
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<Tab>('Guardians');
  const [viewingProfile, setViewingProfile] = useState(false);
  const [viewingAdmin, setViewingAdmin] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [welcomeName, setWelcomeName] = useState(displayName);
  const [friendCode, setFriendCode] = useState<{ token: string; code: string } | null>(null);
  const [shopState, setShopState] = useState<ShopState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setGuardians(await listGuardians(token));
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      else setError('Unable to load guardians. Check that the API is running, then retry.');
    } finally {
      setLoading(false);
    }
  }, [token, onSessionExpired]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let active = true;
    checkModerationAccess(token).then(() => {
      if (active) setAdminToken(token);
    }).catch(() => {
      if (active) setAdminToken(null);
    });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    getMyProfile(token).then(profile => {
      if (active && profile?.friendCode) setFriendCode({ token, code: profile.friendCode });
    }).catch(() => {});
    return () => { active = false; };
  }, [token]);

  async function create(guardian: Guardian) {
    try {
      const saved = await saveGuardian(token, guardian);
      setGuardians(current => [saved, ...current]);
      return saved;
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      throw problem;
    }
  }

  function profileUpdated(profile: UserProfile) {
    setWelcomeName(profile.displayName || profile.email || 'player');
  }

  if (creating) {
    return <CreateGuardianScreen onClose={() => setCreating(false)} onSave={create} />;
  }

  if (viewingProfile) {
    return (
        <UserSettingsScreen
            token={token}
            onClose={() => setViewingProfile(false)}
            onSessionExpired={onSessionExpired}
            onAccountDeleted={onLogout}
            onProfileUpdated={profileUpdated}
        />
    );
  }

  if (viewingAdmin && adminToken === token) {
    return (
        <AdminModerationScreen
            token={token}
            onClose={() => setViewingAdmin(false)}
            onSessionExpired={onSessionExpired}
        />
    );
  }

  const equippedFrameColor = shopState?.items.find(item => item.equipped)?.frameColor;

  return (
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerStart}>
            {adminToken === token && (
              <Pressable accessibilityRole="button" onPress={() => setViewingAdmin(true)} style={styles.adminButton}>
                <Text style={styles.navLabel}>Admin</Text>
              </Pressable>
            )}
            <View>
              <Pressable accessibilityRole="button" accessibilityLabel="DoodleDungeon home"
                onPress={() => { setTab('Guardians'); void refresh(); }} style={styles.brand}>
                <Text style={styles.title}>DoodleDungeon</Text>
                <Text style={styles.subtitle}>Welcome, {welcomeName}!</Text>
              </Pressable>
              {friendCode?.token === token && (
                <Text selectable style={styles.friendCode}>Friend code #{friendCode.code}</Text>
              )}
            </View>
          </View>
          <View style={styles.headerActions}>
            <Text style={styles.count}>
              {guardians.length} {guardians.length === 1 ? 'guardian' : 'guardians'}
            </Text>
            <Pressable
                accessibilityRole="button"
                onPress={() => setViewingProfile(true)}
                style={styles.profileButton}
            >
              <Text style={styles.navLabel}>Profile</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onLogout} style={styles.logoutButton}>
              <Text style={styles.navLabel}>Log out</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.tabContent}>
          {tab === 'Guardians' && (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
              <View style={styles.collectionHeader}>
                <Text style={styles.heading} accessibilityRole="header">Your guardians</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Create guardian"
                  onPress={() => setCreating(true)} style={styles.addButton}>
                  <Text style={styles.addLabel}>+ New guardian</Text>
                </Pressable>
              </View>
              {loading && <ActivityIndicator accessibilityLabel="Loading guardians" />}
              {error && (
                  <View style={styles.message}>
                    <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                    <Button title="Retry" onPress={() => void refresh()} />
                  </View>
              )}
              {!loading && !error && guardians.length === 0 && (
                  <View style={styles.empty}>
                    <Text style={styles.emptyTitle}>Your dungeon starts here</Text>
                    <Text style={styles.subtitle}>
                      Choose New guardian to draw and save your first guardian.
                    </Text>
                  </View>
              )}
              <View style={styles.cards}>
                {guardians.map(guardian => (
                    <View style={[styles.card, equippedFrameColor
                      && { borderColor: equippedFrameColor, borderWidth: 3 }]}
                      key={guardian.id}>
                      <View
                          style={styles.art}
                          accessibilityRole="image"
                          accessibilityLabel={`Artwork for ${guardian.name}`}
                      >
                        {guardian.strokes.length ? (
                            <GuardianArtwork strokes={guardian.strokes} />
                        ) : (
                            <Image source={{ uri: guardian.artUrl }} style={styles.art} />
                        )}
                      </View>
                      <Text style={styles.cardName}>{guardian.name || 'Unnamed guardian'}</Text>
                      <Text style={styles.subtitle}>{guardian.guardianClass}</Text>
                    </View>
                ))}
              </View>
            </ScrollView>
          )}
          {tab === 'Rosters' && <RostersScreen token={token} guardians={guardians}
            onSessionExpired={onSessionExpired} />}
          {tab === 'Battle' && <BattleScreen token={token} guardians={guardians}
            onSessionExpired={onSessionExpired}
            portraitFrameColor={equippedFrameColor} />}
          {tab === 'Shop' && <ShopScreen token={token} onSessionExpired={onSessionExpired}
            onStateChange={setShopState} />}
          {tab === 'Stats' && <UserProfileScreen token={token} guardians={guardians} heading="Your stats"
            onSessionExpired={onSessionExpired} />}
        </View>

        <View style={styles.navigation} accessibilityRole="tablist" accessibilityLabel="Main navigation">
          {TABS.map(item => (
            <Pressable key={item} accessibilityRole="tab" aria-selected={tab === item}
              onPress={() => setTab(item)} style={[styles.navButton, tab === item && styles.activeTab]}>
              <Text style={[styles.navLabel, tab === item && styles.activeLabel]}>{item}</Text>
            </Pressable>
          ))}
        </View>
      </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f4f1eb' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: { fontSize: 26, fontWeight: '800', color: '#263a35' },
  subtitle: { fontSize: 15, color: '#52615a', lineHeight: 22 },
  headerStart: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  brand: { minHeight: 44, justifyContent: 'center' },
  friendCode: { color: '#31564a', fontSize: 13, fontWeight: '700', marginTop: 2 },
  adminButton: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center',
    backgroundColor: '#e5ebe5', borderRadius: 8 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#bac5bc',
    borderRadius: 8,
  },
  logoutButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#bac5bc',
    borderRadius: 8,
  },
  count: { color: '#263a35', fontWeight: '600' },
  scroll: { flex: 1 },
  tabContent: { flex: 1 },
  collectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  content: { width: '100%', maxWidth: 950, alignSelf: 'center', padding: 24, gap: 16 },
  heading: { fontSize: 20, fontWeight: '700', color: '#263a35' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: { width: 180, backgroundColor: '#ffffff', padding: 12, borderRadius: 12, gap: 6, borderWidth: 0 },
  art: { width: '100%', aspectRatio: 1, backgroundColor: '#ffffff' },
  cardName: { fontSize: 17, fontWeight: '700', color: '#263a35' },
  empty: { paddingVertical: 24, gap: 8 },
  emptyTitle: { fontSize: 22, fontWeight: '600', color: '#263a35' },
  message: { gap: 8, alignItems: 'flex-start' },
  error: { color: '#b3261e' },
  navigation: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#d8dfd9',
    borderRadius: 18,
    gap: 4,
  },
  navButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  activeTab: { backgroundColor: '#315d4e' },
  navLabel: { color: '#263a35', fontSize: 14, fontWeight: '700' },
  activeLabel: { color: '#fff' },
  addButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#315d4e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
