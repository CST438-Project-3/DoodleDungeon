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
import { SvgXml } from 'react-native-svg';
import { ApiError } from './api';
import { checkModerationAccess } from './admin/adminApi';
import AdminModerationScreen from './admin/AdminModerationScreen';
import BattleScreen from './battle/BattleScreen';
import DefenseOverview from './DefenseOverview';
import CreateGuardianScreen from './guardians/CreateGuardianScreen';
import { GuardianArtwork } from './guardians/GuardianDrawing';
import { listGuardians, saveGuardian, type SavedGuardian } from './guardians/guardianApi';
import type { Guardian } from './guardians/guardian';
import HomeDashboard from './HomeDashboard';
import RostersScreen from './rosters/RostersScreen';
import type { RosterPurpose } from './rosters/roster';
import ShopScreen from './shop/ShopScreen';
import { GuardianFlair } from './shop/ShopArt';
import { equippedItem, TREASURE_INKS } from './shop/cosmetics';
import { getShopState, type ShopState } from './shop/shopApi';
import ProfileMenu from './users/ProfileMenu';
import UserSettingsScreen from './users/UserSettingsScreen';
import { getMyProfile, type UserProfile } from './users/userApi';
import UserProfileScreen from './users/UserProfileScreen';

type Props = {
  token: string;
  displayName: string;
  avatarUrl?: string;
  onLogout: () => void;
  onSessionExpired: () => void;
};

const TABS = ['Guardians', 'Rosters', 'Battle', 'Shop', 'Stats'] as const;
type Tab = typeof TABS[number];
const HOME_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>';

export default function HomeScreen({ token, displayName, avatarUrl, onLogout, onSessionExpired }: Props) {
  const [guardians, setGuardians] = useState<SavedGuardian[]>([]);
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<Tab | 'Home'>('Home');
  const [rosterPurpose, setRosterPurpose] = useState<RosterPurpose>('attacking');
  const [viewingProfile, setViewingProfile] = useState(false);
  const [viewingAdmin, setViewingAdmin] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [account, setAccount] = useState<{ token: string; profile: UserProfile } | null>(null);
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
    getShopState(token).then(state => {
      if (active && Array.isArray(state?.items)) setShopState(current => current ?? state);
    }).catch(() => {});
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    getMyProfile(token).then(profile => {
      if (active && profile) setAccount({ token, profile });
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
    setAccount({ token, profile });
  }

  if (viewingProfile) {
    return (
        <UserSettingsScreen
            token={token}
            onClose={() => setViewingProfile(false)}
            onSessionExpired={onSessionExpired}
            onAccountDeleted={onLogout}
            onProfileUpdated={profileUpdated}
            shop={shopState}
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

  const equippedFrameColor = equippedItem(shopState, 'guardian-frame')?.frameColor;
  const unlockedInks = shopState?.items.some(item => item.id === 'dungeon-palette' && item.owned);
  const backdrop = equippedItem(shopState, 'roster-backdrop');
  const profile = account?.token === token ? account.profile : undefined;
  const welcomeName = profile?.displayName?.trim() || displayName;
  const profilePhoto = profile?.avatarUrl || avatarUrl;
  const needsFirstGuardian = !loading && !error && guardians.length === 0;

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
              <Text style={styles.title}>DoodleDungeon</Text>
              {profile?.friendCode && (
                <Text selectable style={styles.friendCode}>Friend code #{profile.friendCode}</Text>
              )}
            </View>
          </View>
          <ProfileMenu name={welcomeName} avatarUrl={profilePhoto} shop={shopState}
            onProfile={() => setViewingProfile(true)} onLogout={onLogout} />
        </View>

        <View style={styles.tabContent}>
          {tab === 'Home' && <HomeDashboard name={welcomeName} guardians={guardians}
            loading={loading} error={error} onRetry={() => void refresh()}
            onOpenGuardians={() => setTab('Guardians')}
            defense={<DefenseOverview token={token} guardians={guardians}
              onSessionExpired={onSessionExpired} backdropColor={backdrop?.frameColor}
              onOpenRosters={() => { setRosterPurpose('defending'); setTab('Rosters'); }} />} />}
          {creating && (
            <View style={[styles.tabContent, tab !== 'Guardians' && styles.hidden]}>
              <CreateGuardianScreen onClose={() => setCreating(false)} onSave={create}
                extraColors={unlockedInks ? TREASURE_INKS : undefined} />
            </View>
          )}
          {tab === 'Guardians' && !creating && (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
              <View style={styles.collectionHeader}>
                <Text style={styles.heading} accessibilityRole="header">Your guardians</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Create guardian"
                  onPress={() => setCreating(true)}
                  style={[styles.addButton, needsFirstGuardian && styles.highlightedAdd]}>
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
                      <View style={styles.classLabel}>
                        <GuardianFlair shop={shopState} guardianClass={guardian.guardianClass} />
                        <Text style={styles.subtitle}>{guardian.guardianClass}</Text>
                      </View>
                    </View>
                ))}
              </View>
            </ScrollView>
          )}
          {tab === 'Rosters' && <RostersScreen token={token} guardians={guardians}
            onSessionExpired={onSessionExpired} initialPurpose={rosterPurpose} backdrop={backdrop} />}
          {tab === 'Battle' && <BattleScreen token={token} guardians={guardians}
            onSessionExpired={onSessionExpired}
            portraitFrameColor={equippedFrameColor} displayName={welcomeName} avatarUrl={profilePhoto} shop={shopState} />}
          {tab === 'Shop' && <ShopScreen token={token} onSessionExpired={onSessionExpired}
            onStateChange={setShopState} />}
          {tab === 'Stats' && <UserProfileScreen token={token} guardians={guardians} heading="Your stats"
            onSessionExpired={onSessionExpired} shop={shopState} />}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="DoodleDungeon home"
          onPress={() => setTab('Home')}
          style={[styles.homeButton, tab === 'Home' && styles.activeTab]}>
          <SvgXml xml={HOME_ICON} width={21} height={21} color={tab === 'Home' ? '#fff' : '#263a35'} />
        </Pressable>
        <View style={styles.navigation} accessibilityRole="tablist" accessibilityLabel="Main navigation">
          {TABS.map(item => (
            <Pressable key={item} accessibilityRole="tab" aria-selected={tab === item}
              onPress={() => { if (item === 'Rosters' && tab !== 'Rosters') setRosterPurpose('attacking'); setTab(item); }}
              style={[styles.navButton, tab === item && styles.activeTab,
                tab === 'Home' && item === 'Guardians' && needsFirstGuardian && styles.highlightedTab]}>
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
    zIndex: 1,
  },
  title: { fontSize: 26, fontWeight: '800', color: '#263a35' },
  subtitle: { fontSize: 15, color: '#52615a', lineHeight: 22 },
  headerStart: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  friendCode: { color: '#31564a', fontSize: 13, fontWeight: '700', marginTop: 2 },
  adminButton: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center',
    backgroundColor: '#e5ebe5', borderRadius: 8 },
  scroll: { flex: 1 },
  tabContent: { flex: 1 },
  hidden: { display: 'none' },
  collectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  content: { width: '100%', maxWidth: 950, alignSelf: 'center', padding: 24, gap: 16 },
  heading: { fontSize: 20, fontWeight: '700', color: '#263a35' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: { width: 180, backgroundColor: '#ffffff', padding: 12, borderRadius: 12, gap: 6, borderWidth: 0 },
  art: { width: '100%', aspectRatio: 1, backgroundColor: '#ffffff' },
  cardName: { fontSize: 17, fontWeight: '700', color: '#263a35' },
  classLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { paddingVertical: 24, gap: 8 },
  emptyTitle: { fontSize: 22, fontWeight: '600', color: '#263a35' },
  message: { gap: 8, alignItems: 'flex-start' },
  error: { color: '#b3261e' },
  homeButton: { width: 44, height: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#d8dfd9', marginBottom: 5 },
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
  highlightedTab: { backgroundColor: '#f8e6b6', borderWidth: 2, borderColor: '#a87826' },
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
  highlightedAdd: { borderWidth: 3, borderColor: '#d5a74f' },
});
