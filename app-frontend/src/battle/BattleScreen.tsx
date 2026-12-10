import { dungeon } from '../dungeonTheme';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import { ApiError } from '../api';
import type { SavedGuardian } from '../guardians/guardianApi';
import { getFriendDefense, rosterClient, type Roster, type RosterMember } from '../rosters/roster';
import type { ShopState } from '../shop/shopApi';
import { DAMAGE_VARIATION, GUARD_CHANCE, MOVES, isBattleClass, simulateBattle, type BattleGuardian } from './battle';
import { playMultiplayerBattle, type MultiplayerMatch, type Replay } from './battleApi';
import BattleArena, { type BattleMode } from './BattleArena';

const PRACTICE_TEAM: BattleGuardian[] = [
  { id: 'practice-1', name: 'Boulder', guardianClass: 'Brawler' },
  { id: 'practice-2', name: 'Lantern', guardianClass: 'Mage' },
  { id: 'practice-3', name: 'Thistle', guardianClass: 'Ranger' },
];

type Props = {
  token: string;
  guardians: SavedGuardian[];
  onSessionExpired: () => void;
  portraitFrameColor?: string;
  displayName?: string;
  avatarUrl?: string;
  shop?: ShopState | null;
};
type Lineup = { id: string; name: string; guardians: BattleGuardian[] };
type Fight = { id: string; mode: BattleMode; replay: Replay; match?: MultiplayerMatch };
const modes = [
  { id: 'random', label: 'Random match' }, { id: 'friend', label: 'Raid a Friend' },
  { id: 'practice', label: 'Practice' },
] as const;

function battleGuardians(members: RosterMember[]): BattleGuardian[] {
  return members.flatMap(member => isBattleClass(member.guardianClass) ? [{
    id: member.id,
    name: member.name?.trim() || 'Unnamed guardian',
    guardianClass: member.guardianClass,
    artUrl: member.artUrl,
  }] : []);
}

function savedLineups(rosters: Roster[]): Lineup[] {
  return rosters.filter(roster => roster.purpose !== 'defending').flatMap((roster, index) => {
    const guardians = battleGuardians(roster.members);
    return guardians.length ? [{ id: roster.rosterId, name: 'Roster ' + (index + 1), guardians }] : [];
  });
}

export default function BattleScreen({ token, guardians, onSessionExpired, portraitFrameColor, displayName, avatarUrl, shop }: Props) {
  const [mode, setMode] = useState<BattleMode>('random');
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const [rosterStatus, setRosterStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [selectedId, setSelectedId] = useState<string>();
  const [codeInput, setCodeInput] = useState('');
  const [friend, setFriend] = useState<{ code: string; name: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMoves, setShowMoves] = useState(false);
  const [fight, setFight] = useState<Fight | null>(null);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const initiating = useRef(false);
  const code = codeInput.trim().replace(/^#/, '');
  const validCode = /^[0-9]{4}$/.test(code);
  const practice = mode === 'practice';
  const selected = lineups.find(lineup => lineup.id === selectedId) ?? lineups[0];

  useEffect(() => {
    let active = true;
    rosterClient.list(token).then(rosters => {
      if (!active) return;
      setLineups(savedLineups(rosters));
      setRosterStatus('ready');
    }).catch(() => {
      if (active) setRosterStatus('unavailable');
    });
    return () => { active = false; };
  }, [token]);

  function showError(problem: unknown, message: string) {
    if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
    else setError(problem instanceof ApiError && problem.status < 500 ? problem.message : message);
  }

  async function findFriend() {
    if (!validCode || searching || starting) return;
    setSearching(true);
    setFriend(null);
    setError(null);
    try {
      const defense = await getFriendDefense(token, code);
      setFriend({ code, name: defense.displayName?.trim() || 'Your friend' });
    } catch (problem) {
      showError(problem, 'Unable to find this friend. Try again.');
    } finally {
      setSearching(false);
    }
  }

  async function startBattle() {
    if (!selected || initiating.current || (mode === 'friend' && !friend)) return;
    setError(null);
    if (practice) {
      setFight({ id: Crypto.randomUUID(), mode, replay: simulateBattle(selected.guardians, PRACTICE_TEAM) });
      return;
    }

    const friendCode = mode === 'friend' ? friend?.code : undefined;
    const key = selected.id + ':' + (friendCode ?? 'random');
    if (pending.current?.key !== key) pending.current = { key, id: Crypto.randomUUID() };
    const { id } = pending.current;
    initiating.current = true;
    setStarting(true);
    try {
      const match = await playMultiplayerBattle(token, id, selected.id, friendCode);
      pending.current = null;
      setFight({ id, mode, replay: match.replay, match });
    } catch (problem) {
      showError(problem, 'Unable to start the battle. Try again.');
    } finally {
      initiating.current = false;
      setStarting(false);
    }
  }

  if (fight) {
    return <BattleArena key={fight.id} id={fight.id} mode={fight.mode} match={fight.match} replay={fight.replay}
      guardians={guardians} displayName={displayName} avatarUrl={avatarUrl} shop={shop} token={token} portraitFrameColor={portraitFrameColor}
      busy={starting} error={error} onSessionExpired={onSessionExpired}
      onBack={() => { setFight(null); setError(null); }} onRematch={() => { void startBattle(); }} />;
  }

  const startLabel = mode === 'random' ? 'Battle' : mode === 'friend' ? 'Battle friend' : 'Start battle';
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>Battle</Text>
        <Text style={styles.subtitle}>Choose your lineup and who to face.</Text>
      </View>
      <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Battle mode">
        {modes.map(option => (
          <Pressable key={option.id} accessibilityRole="tab" aria-selected={mode === option.id}
            disabled={searching || starting} onPress={() => { setMode(option.id); setError(null); }}
            style={[styles.tab, mode === option.id && styles.activeTab]}>
            <Text style={[styles.tabText, mode === option.id && styles.activeText]}>{option.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Your attacking team</Text>
        <View style={styles.teams} accessibilityRole="radiogroup" accessibilityLabel="Attacking team">
          {lineups.map(lineup => (
            <Pressable key={lineup.id} accessibilityRole="radio" aria-checked={lineup.id === selected?.id}
              disabled={starting} onPress={() => setSelectedId(lineup.id)}
              style={[styles.roster, lineup.id === selected?.id && styles.selected]}>
              <Text style={styles.strong}>{lineup.name}</Text>
              <Text style={styles.subtitle}>{lineup.guardians.map(guardian => guardian.name).join(' · ')}</Text>
            </Pressable>
          ))}
        </View>
        {rosterStatus === 'loading' && <ActivityIndicator color={dungeon.ember} accessibilityLabel="Loading attacking teams" />}
        {rosterStatus === 'unavailable' && <Text style={styles.subtitle}>Saved teams are unavailable.</Text>}
        {rosterStatus === 'ready' && !lineups.length && (
          <Text style={styles.subtitle}>Create an attacking team in Rosters to start a battle.</Text>
        )}
      </View>

      {mode === 'friend' && (
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Find a friend</Text>
          <View style={styles.codeRow}>
            <TextInput accessibilityLabel="Friend code" placeholder="#0000" placeholderTextColor={dungeon.muted}
              keyboardType="number-pad" maxLength={5} value={codeInput} editable={!searching && !starting}
              onChangeText={value => { setCodeInput(value); setFriend(null); setError(null); }}
              onSubmitEditing={() => { void findFriend(); }} style={styles.codeInput} />
            <Pressable accessibilityRole="button" disabled={!validCode || searching || starting}
              onPress={() => { void findFriend(); }} style={[styles.find, (!validCode || searching || starting) && styles.disabled]}>
              <Text style={styles.strong}>{searching ? 'Searching…' : 'Find friend'}</Text>
            </Pressable>
          </View>
          {friend && <Text accessibilityLiveRegion="polite" style={styles.strong}>{'Opponent: ' + friend.name}</Text>}
        </View>
      )}

      {mode === 'random' && <Text style={styles.subtitle}>Face a player with an active defense team.</Text>}
      {practice && <Text style={styles.subtitle}>Try your attacking team against three bots.</Text>}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={!selected || starting || (mode === 'friend' && !friend)}
        onPress={() => { void startBattle(); }}
        style={({ pressed }) => [styles.start, (!selected || starting || (mode === 'friend' && !friend)) && styles.disabled,
          pressed && styles.pressed]}>
        <Text style={styles.startLabel}>{starting ? 'Finding match…' : startLabel}</Text>
      </Pressable>

      <View style={styles.panel}>
        <Pressable accessibilityRole="button" aria-expanded={showMoves}
          onPress={() => setShowMoves(value => !value)} style={styles.guideToggle}>
          <Text style={styles.strong}>{showMoves ? 'Hide class moves' : 'View class moves'}</Text>
        </Pressable>
        {showMoves && <>
          {Object.entries(MOVES).map(([guardianClass, moves]) => (
            <View key={guardianClass}>
              <Text style={styles.strong}>{guardianClass}</Text>
              <Text style={styles.subtitle}>{moves.main.name} · {moves.main.description}</Text>
              <Text style={styles.subtitle}>{moves.special.name} · {moves.special.description}</Text>
            </View>
          ))}
          <Text style={styles.subtitle}>
            Damage varies by ±{DAMAGE_VARIATION}. Below half HP, a guardian has a {GUARD_CHANCE * 100}% chance
            to Guard once per battle when its attack can’t knock anyone out.
          </Text>
        </>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center', padding: 20, gap: 14 },
  heading: { gap: 4 },
  title: { fontSize: 38, fontFamily: 'Georgia', fontWeight: '700', color: dungeon.text },
  subtitle: { fontSize: 14, lineHeight: 21, color: dungeon.muted },
  tabs: { padding: 4, gap: 4, borderRadius: 16, backgroundColor: dungeon.recess, flexDirection: 'row' },
  tab: { flex: 1, minHeight: 48, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  tabText: { fontSize: 14, color: dungeon.ember, fontWeight: '800', textAlign: 'center' },
  activeTab: { backgroundColor: dungeon.red },
  activeText: { color: '#fff' },
  panel: { borderRadius: 8, borderWidth: 1, borderColor: dungeon.seam, backgroundColor: dungeon.stone, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: dungeon.text },
  teams: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roster: { flexGrow: 1, flexBasis: 160, padding: 12, gap: 5, borderRadius: 12, borderWidth: 1,
    borderColor: dungeon.seam, backgroundColor: dungeon.recess },
  selected: { backgroundColor: dungeon.selected, borderColor: dungeon.ember },
  strong: { fontSize: 15, color: dungeon.text, fontWeight: '800' },
  codeRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  codeInput: { minHeight: 44, flex: 1, minWidth: 90, maxWidth: 200, paddingHorizontal: 12, borderRadius: 10,
    borderWidth: 1, borderColor: dungeon.outline, color: dungeon.text },
  find: { backgroundColor: dungeon.selected, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center', minHeight: 44 },
  guideToggle: { minHeight: 44, justifyContent: 'center' },
  start: { borderRadius: 16, backgroundColor: dungeon.red, minHeight: 68, alignItems: 'center', justifyContent: 'center' },
  startLabel: { color: '#fff', fontSize: 25, fontWeight: '800' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  error: { color: dungeon.error, fontWeight: '700' },
});
