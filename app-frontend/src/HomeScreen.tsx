import { dungeon } from './dungeonTheme';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ApiError } from './api';
import { checkModerationAccess } from './admin/adminApi';
import AdminModerationScreen from './admin/AdminModerationScreen';
import BattleScreen from './battle/BattleScreen';
import DefenseOverview from './DefenseOverview';
import DoodleDungeonLogo from './DoodleDungeonLogo';
import DungeonWall from './DungeonWall';
import CreateGuardianScreen from './guardians/CreateGuardianScreen';
import GuardianCollectionCard from './guardians/GuardianCollectionCard';
import { listGuardians, saveGuardian, updateGuardian, type SavedGuardian } from './guardians/guardianApi';
import type { Guardian } from './guardians/guardian';
import HomeDashboard from './HomeDashboard';
import RostersScreen from './rosters/RostersScreen';
import type { RosterPurpose } from './rosters/roster';
import ShopScreen from './shop/ShopScreen';
import { equippedItem } from './shop/cosmetics';
import { getShopState, type ShopState } from './shop/shopApi';
import ProfileMenu from './users/ProfileMenu';
import UserSettingsScreen from './users/UserSettingsScreen';
import { getMyProfile, type UserProfile } from './users/userApi';
import LeaderboardScreen from './stats/LeaderboardScreen';

type Props = {
  token: string;
  displayName: string;
  avatarUrl?: string;
  onLogout: () => void;
  onSessionExpired: () => void;
};

const TABS = ['Guardians', 'Rosters', 'Battle', 'Shop', 'Ranking'] as const;
type Tab = typeof TABS[number];
const HOME_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>';

export default function HomeScreen({ token, displayName, avatarUrl, onLogout, onSessionExpired }: Props) {
  const { width } = useWindowDimensions();
  const wideHeader = width >= 680;
  const [guardians, setGuardians] = useState<SavedGuardian[]>([]);
  const [editor, setEditor] = useState<'new' | SavedGuardian | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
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

  async function save(guardian: Guardian) {
    try {
      const editingId = editor && editor !== 'new' ? editor.id : undefined;
      const saved = editingId ? await updateGuardian(token, editingId, guardian) : await saveGuardian(token, guardian);
      setGuardians(current => editingId
        ? current.map(item => item.id === saved.id ? saved : item) : [saved, ...current]);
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
  const brand = (
    <View style={styles.brand}>
      <DoodleDungeonLogo />
      {profile?.friendCode && <Text selectable style={styles.friendCode}>Friend code #{profile.friendCode}</Text>}
    </View>
  );

  return (
      <View style={styles.page}>
        <DungeonWall />
        <View style={styles.header}>
          {!wideHeader && <View style={styles.narrowBrand}>{brand}</View>}
          <View style={styles.headerSide}>
            {adminToken === token && (
              <Pressable accessibilityRole="button" onPress={() => setViewingAdmin(true)} style={styles.adminButton}>
                <Text style={styles.navLabel}>Admin</Text>
              </Pressable>
            )}
          </View>
          {wideHeader && brand}
          <View style={[styles.headerSide, styles.headerEnd]}>
            <ProfileMenu name={welcomeName} avatarUrl={profilePhoto} shop={shopState}
              onProfile={() => setViewingProfile(true)} onLogout={onLogout} />
          </View>
        </View>

        <View style={styles.tabContent}>
          {tab === 'Home' && <HomeDashboard name={welcomeName} guardians={guardians}
            loading={loading} error={error} onRetry={() => void refresh()}
            onOpenGuardians={() => setTab('Guardians')}
            defense={<DefenseOverview token={token} guardians={guardians}
              onSessionExpired={onSessionExpired} backdrop={backdrop}
              onOpenRosters={() => { setRosterPurpose('defending'); setTab('Rosters'); }} />} />}
          {editor && (
            <View style={[styles.tabContent, tab !== 'Guardians' && styles.hidden]}>
              <CreateGuardianScreen onClose={() => setEditor(null)} onSave={save}
                unlockedInks={unlockedInks} initialGuardian={editor === 'new' ? undefined : editor} />
            </View>
          )}
          {tab === 'Guardians' && !editor && (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
              <View style={styles.collectionHeader}>
                <Text style={styles.heading} accessibilityRole="header">Your guardians</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Create guardian"
                  onPress={() => setEditor('new')}
                  style={[styles.addButton, needsFirstGuardian && styles.highlightedAdd]}>
                  <Text style={styles.addLabel}>+ New guardian</Text>
                </Pressable>
              </View>
              {loading && <ActivityIndicator color={dungeon.ember} accessibilityLabel="Loading guardians" />}
              {error && (
                  <View style={styles.message}>
                    <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                    <Button color={dungeon.red} title="Retry" onPress={() => void refresh()} />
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
                  <GuardianCollectionCard key={guardian.id} guardian={guardian} shop={shopState}
                    frameColor={equippedFrameColor} expanded={expandedId === guardian.id}
                    onToggle={() => setExpandedId(current => current === guardian.id ? null : guardian.id)}
                    onEdit={() => setEditor(guardian)} />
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
          {tab === 'Ranking' && <LeaderboardScreen token={token} onSessionExpired={onSessionExpired}
            onOpenBattle={() => setTab('Battle')} />}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="DoodleDungeon home"
          onPress={() => setTab('Home')}
          style={[styles.homeButton, tab === 'Home' && styles.activeTab]}>
          <SvgXml xml={HOME_ICON} width={21} height={21} color={tab === 'Home' ? '#fff' : dungeon.ember} />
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
  page: { flex: 1, backgroundColor: dungeon.floor },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    zIndex: 1,
    backgroundColor: dungeon.recess,
    borderBottomWidth: 2,
    borderBottomColor: dungeon.seam,
  },
  subtitle: { fontSize: 15, color: dungeon.muted, lineHeight: 22 },
  headerSide: { flex: 1, alignItems: 'flex-start', minWidth: 0 },
  headerEnd: { alignItems: 'flex-end' },
  brand: { alignItems: 'center' },
  narrowBrand: { width: '100%' },
  friendCode: { color: dungeon.gold, fontSize: 13, fontWeight: '700', marginTop: 2 },
  adminButton: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center',
    backgroundColor: dungeon.raised, borderRadius: 8 },
  scroll: { flex: 1 },
  tabContent: { flex: 1 },
  hidden: { display: 'none' },
  collectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  content: { width: '100%', maxWidth: 950, alignSelf: 'center', padding: 24, gap: 16 },
  heading: { fontSize: 20, fontWeight: '700', color: dungeon.text },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  empty: { paddingVertical: 24, gap: 8 },
  emptyTitle: { fontSize: 22, fontWeight: '600', color: dungeon.text },
  message: { gap: 8, alignItems: 'flex-start' },
  error: { color: dungeon.error },
  homeButton: { width: 44, height: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center',
    backgroundColor: dungeon.stone, borderRadius: 10, borderWidth: 1, borderColor: dungeon.outline, marginBottom: 5 },
  navigation: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: dungeon.stone,
    padding: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: dungeon.seam,
    borderRadius: 10,
    gap: 4,
  },
  navButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  activeTab: { backgroundColor: dungeon.red },
  highlightedTab: { backgroundColor: dungeon.selected, borderWidth: 2, borderColor: dungeon.gold },
  navLabel: { color: dungeon.text, fontSize: 14, fontWeight: '700' },
  activeLabel: { color: '#fff' },
  addButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: dungeon.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
  highlightedAdd: { borderWidth: 3, borderColor: '#d5a74f' },
});
