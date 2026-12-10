import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { ApiError } from '../api';
import { GuardianArtwork } from '../guardians/GuardianDrawing';
import type { SavedGuardian } from '../guardians/guardianApi';
import { getFriendDefense, rosterClient, type Roster, type RosterMember } from '../rosters/roster';
import { claimBattleWin } from '../shop/shopApi';
import { DAMAGE_VARIATION, GUARD_CHANCE, isBattleClass, MOVES, simulateBattle,
  type BattleGuardian, type BattleTurn, type Fighter } from './battle';

const SAMPLE_TEAM: BattleGuardian[] = [
  { id: 'sample-1', name: 'Moss Knight', guardianClass: 'Warrior' },
  { id: 'sample-2', name: 'Bramble', guardianClass: 'Ranger' },
  { id: 'sample-3', name: 'Inkwell', guardianClass: 'Mage' },
];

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
};
type Lineup = { id: string; name: string; guardians: BattleGuardian[] };
const SAMPLE_LINEUP: Lineup = { id: 'sample', name: 'Sample team', guardians: SAMPLE_TEAM };
const AIM_MS = 800;
const RESULT_MS = 1700;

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
    return guardians.length ? [{ id: roster.rosterId, name: `Roster ${index + 1}`, guardians }] : [];
  });
}

export default function BattleScreen({ token, guardians, onSessionExpired, portraitFrameColor }: Props) {
  const [mode, setMode] = useState<'practice' | 'friend'>('practice');
  const [friendCode, setFriendCode] = useState('');
  const [friend, setFriend] = useState<{ name: string; guardians: BattleGuardian[] } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [friendError, setFriendError] = useState<string | null>(null);
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const [rosterStatus, setRosterStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [selectedId, setSelectedId] = useState(SAMPLE_LINEUP.id);
  const [battle, setBattle] = useState<ReturnType<typeof simulateBattle> | null>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [battleId, setBattleId] = useState<string | null>(null);
  const [rewardStatus, setRewardStatus] = useState<'idle' | 'pending' | 'granted' | 'failed'>('idle');
  const [rewardError, setRewardError] = useState<string | null>(null);
  const activeBattleId = useRef<string | null>(null);
  const friendMode = mode === 'friend';
  const selected = lineups.find(lineup => lineup.id === selectedId) ?? (friendMode ? lineups[0] : SAMPLE_LINEUP);
  const opponent = friendMode ? friend?.guardians ?? [] : PRACTICE_TEAM;
  const turns = battle?.turns ?? [];
  const endFrame = turns.length * 2;
  const finished = battle !== null && frame >= endFrame;
  const aiming = !finished && frame % 2 === 0;
  const displayedTurn = finished ? turns[turns.length - 1] : turns[Math.floor(frame / 2)];
  const impactTurn = !aiming && !finished ? displayedTurn : undefined;
  const completed = Math.min(turns.length, Math.floor((frame + 1) / 2));
  const teams = turns[completed - 1]?.teams ?? battle?.startingTeams;
  const artwork = new Map(guardians.map(guardian => [guardian.id, guardian]));

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (active) setReduceMotion(enabled);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    let active = true;
    rosterClient.list(token).then(rosters => {
      if (active) {
        setLineups(savedLineups(rosters));
        setRosterStatus('ready');
      }
    }).catch(() => {
      if (active) setRosterStatus('unavailable');
    });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!playing || finished || !battle) return;
    const timer = setTimeout(() => setFrame(current => Math.min(current + 1, endFrame)),
      aiming ? AIM_MS : RESULT_MS);
    return () => clearTimeout(timer);
  }, [aiming, battle, endFrame, finished, frame, playing]);

  const awardWin = useCallback(async () => {
    if (!battleId || rewardStatus === 'pending' || rewardStatus === 'granted') return;
    const claimId = battleId;
    setRewardStatus('pending');
    setRewardError(null);
    try {
      const reward = await claimBattleWin(token, claimId);
      if (activeBattleId.current !== claimId) return;
      setRewardStatus('granted');
      setRewardError(reward.coinsAwarded > 0
        ? `You earned ${reward.coinsAwarded} coins! Balance: ${reward.coinBalance}.`
        : `This win was already claimed. Balance: ${reward.coinBalance}.`);
    } catch (problem) {
      if (activeBattleId.current !== claimId) return;
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      setRewardStatus('failed');
      setRewardError(problem instanceof ApiError
        ? problem.message
        : 'Unable to save your battle reward. Retry to claim it.');
    }
  }, [battleId, onSessionExpired, rewardStatus, token]);

  useEffect(() => {
    if (!friendMode && finished && battle?.winner === 'attackers' && rewardStatus === 'idle') {
      void awardWin();
    }
  }, [awardWin, battle?.winner, finished, friendMode, rewardStatus]);

  async function findFriend() {
    const code = friendCode.trim().replace(/^#/, '');
    if (!/^[0-9]{4}$/.test(code) || lookingUp) return;
    setLookingUp(true);
    setFriendError(null);
    setFriend(null);
    try {
      const defense = await getFriendDefense(token, code);
      const defenders = battleGuardians(defense.members);
      if (!defenders.length) {
        setFriendError('This friend has no active guardians.');
        return;
      }
      setFriend({ name: defense.displayName?.trim() || 'Your friend', guardians: defenders });
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      setFriendError(problem instanceof ApiError && problem.status === 404
        ? 'No friend with an active defense matches that code.'
        : 'Unable to load this friend. Please try again.');
    } finally {
      setLookingUp(false);
    }
  }

  function startBattle() {
    if (!selected || !opponent.length) return;
    const nextBattleId = friendMode ? null : Crypto.randomUUID();
    setBattle(simulateBattle(selected.guardians, opponent));
    setFrame(0);
    setPlaying(true);
    setShowLog(false);
    activeBattleId.current = nextBattleId;
    setBattleId(nextBattleId);
    setRewardStatus('idle');
    setRewardError(null);
  }

  const result = battle?.winner === 'attackers' ? 'Winner!' : battle?.winner === 'defenders' ? 'Loser!' : 'Draw!';
  const choices = friendMode ? lineups : [SAMPLE_LINEUP, ...lineups];

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.titleGroup}>
        <Text accessibilityRole="header" style={styles.title}>{friendMode ? 'Friend battle' : 'Practice battle'}</Text>
        <Text style={styles.muted}>Choose a team and watch it fight automatically.</Text>
      </View>

      {!battle && (
        <View style={styles.setup}>
          <View style={styles.actions} accessibilityRole="tablist" accessibilityLabel="Battle mode">
            {(['practice', 'friend'] as const).map(option => (
              <Pressable key={option} accessibilityRole="tab" aria-selected={mode === option} disabled={lookingUp}
                onPress={() => setMode(option)} style={[styles.control, mode === option && styles.selected]}>
                <Text style={styles.controlText}>{option === 'friend' ? 'Attack a friend' : 'Practice'}</Text>
              </Pressable>
            ))}
          </View>
          {friendMode && (
            <View style={styles.setup}>
              <View style={styles.actions}>
                <TextInput accessibilityLabel="Friend code" placeholder="#0000" value={friendCode}
                  keyboardType="number-pad" maxLength={5} editable={!lookingUp}
                  onChangeText={value => { setFriendCode(value); setFriend(null); setFriendError(null); }}
                  onSubmitEditing={() => { void findFriend(); }} style={styles.codeInput} />
                <Control label={lookingUp ? 'Searching…' : 'Find friend'}
                  disabled={lookingUp || !/^#?[0-9]{4}$/.test(friendCode.trim())} onPress={() => { void findFriend(); }} />
              </View>
              {friendError && <Text accessibilityRole="alert" style={styles.rewardError}>{friendError}</Text>}
              {friend && <Text accessibilityLiveRegion="polite" style={styles.bold}>{'Opponent: ' + friend.name}</Text>}
            </View>
          )}
          <Text accessibilityRole="header" style={styles.sectionTitle}>Choose your roster</Text>
          <View style={styles.actions} accessibilityRole="radiogroup">
            {choices.map(lineup => (
              <Pressable key={lineup.id} accessibilityRole="radio"
                accessibilityState={{ checked: lineup.id === selected?.id }}
                onPress={() => setSelectedId(lineup.id)}
                style={[styles.control, lineup.id === selected?.id && styles.selected]}>
                <Text style={styles.controlText}>{lineup.name}</Text>
              </Pressable>
            ))}
          </View>
          {rosterStatus === 'loading' && <Text style={styles.muted}>Loading saved rosters…</Text>}
          {rosterStatus === 'unavailable' && <Text style={styles.muted}>Saved rosters are unavailable.</Text>}
          {rosterStatus === 'ready' && lineups.length === 0 && (
            <Text style={styles.muted}>Add a guardian to an attacking roster to use it here.</Text>
          )}
        </View>
      )}

      <View style={styles.arena}>
        <TeamPanel label="Your team" guardians={teams?.attackers ?? selected?.guardians ?? []} artwork={artwork}
          activeId={displayedTurn?.team === 'attackers' ? displayedTurn.actorId : undefined}
          targetIds={displayedTurn?.targetTeam === 'attackers' ? displayedTurn.targetIds : undefined}
          hits={impactTurn?.targetTeam === 'attackers' ? impactTurn.hits : undefined}
          frame={frame} reduceMotion={reduceMotion} portraitFrameColor={portraitFrameColor} />
        <TeamPanel label={friendMode ? friend?.name || 'Friend defense' : 'Practice defenders'}
          guardians={teams?.defenders ?? opponent}
          activeId={displayedTurn?.team === 'defenders' ? displayedTurn.actorId : undefined}
          targetIds={displayedTurn?.targetTeam === 'defenders' ? displayedTurn.targetIds : undefined}
          hits={impactTurn?.targetTeam === 'defenders' ? impactTurn.hits : undefined}
          frame={frame} reduceMotion={reduceMotion} defender={!friendMode} />
        {finished && (
          <View pointerEvents="none" style={styles.resultOverlay}>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite"
              style={[styles.resultText, battle?.winner === 'defenders' && styles.resultLoss]}>
              {result}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.timeline}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.sectionTitle}>
          {finished ? 'Final turn' : battle ? `Turn ${Math.floor(frame / 2) + 1}` : 'Ready to battle'}
        </Text>
        {displayedTurn && <Text accessibilityLiveRegion="polite" style={styles.turnText}>
          {aiming ? displayedTurn.intent : displayedTurn.text}
        </Text>}
        <View style={styles.actions}>
          {!battle && <Control label="Start battle" disabled={!selected || !opponent.length} onPress={startBattle} primary />}
          {battle && !finished && (
            <>
              <Control label={playing ? 'Pause' : 'Resume'} onPress={() => setPlaying(!playing)} primary />
              {!playing && <Control label={aiming ? 'Show move' : 'Next turn'}
                onPress={() => setFrame(current => Math.min(current + 1, endFrame))} />}
              <Control label="Skip to result" onPress={() => setFrame(endFrame)} />
            </>
          )}
          {finished && (
            <>
              <Control label="Rematch" onPress={startBattle} primary />
              <Control label="Choose roster" onPress={() => { setBattle(null); setFrame(0); setPlaying(false); setShowLog(false); }} />
            </>
          )}
          {completed > 0 && <Control label={showLog ? 'Hide battle log' : 'Show battle log'} onPress={() => setShowLog(!showLog)} />}
        </View>
        {showLog && turns.slice(0, completed).map((turn, index) => (
          <Text key={index} style={styles.logEntry}>{index + 1}. {turn.text}</Text>
        ))}
        {!friendMode && finished && battle?.winner === 'attackers' && (
          <View>
            {rewardStatus === 'pending' && <Text accessibilityRole="status" style={styles.rewardText}>Saving your 10-coin reward…</Text>}
            {rewardError && <Text accessibilityRole={rewardStatus === 'failed' ? 'alert' : 'status'}
              style={rewardStatus === 'failed' ? styles.rewardError : styles.rewardText}>{rewardError}</Text>}
            {rewardStatus === 'failed' && <Control label="Retry coin reward" onPress={() => void awardWin()} />}
          </View>
        )}
      </View>

      {!battle && (
        <View style={styles.rules}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Class moves</Text>
          {Object.entries(MOVES).map(([guardianClass, moves]) => (
            <View key={guardianClass} style={styles.moveGroup}>
              <Text style={styles.bold}>{guardianClass}</Text>
              <Text style={styles.muted}>{moves.main.name} · {moves.main.description}</Text>
              <Text style={styles.muted}>{moves.special.name} (once per battle) · {moves.special.description}</Text>
            </View>
          ))}
          <Text style={styles.muted}>Damage varies by ±{DAMAGE_VARIATION} per hit. Below half HP, a guardian has a {GUARD_CHANCE * 100}% chance to Guard once per battle when its attack can’t knock anyone out.</Text>
        </View>
      )}
    </ScrollView>
  );
}

function Control({ label, onPress, primary = false, disabled }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[styles.control, primary && styles.primary, disabled && styles.disabledControl]}>
      <Text style={[styles.controlText, primary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

function TeamPanel({ label, guardians, artwork, activeId, targetIds, hits, frame, reduceMotion,
  portraitFrameColor, defender = false }: {
  label: string; guardians: Array<BattleGuardian | Fighter>; activeId?: string; defender?: boolean;
  targetIds?: string[];
  hits?: BattleTurn['hits'];
  frame: number;
  reduceMotion: boolean;
  portraitFrameColor?: string;
  artwork?: Map<string, SavedGuardian>;
}) {
  return (
    <View style={[styles.team, defender && styles.defender]}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{label}</Text>
      {guardians.map(guardian => {
        const maxHp = MOVES[guardian.guardianClass].hp;
        const hp = 'hp' in guardian ? guardian.hp : maxHp;
        const shield = 'shield' in guardian ? guardian.shield : null;
        const shieldLabel = shield?.kind === 'cover' ? 'Cover · next action'
          : shield?.kind === 'guard' ? `Guard · ${shield.hits} ${shield.hits === 1 ? 'hit' : 'hits'} left` : null;
        const drawing = artwork?.get(guardian.id);
        const artUrl = drawing?.artUrl || guardian.artUrl;
        const strokes = drawing?.strokes ?? [];
        const received = hits?.filter(hit => hit.targetId === guardian.id) ?? [];
        const damage = received.length ? received.reduce((total, hit) => total + hit.damage, 0) : null;
        return (
          <View key={guardian.id} style={[styles.fighter, targetIds?.includes(guardian.id) && styles.target,
            activeId === guardian.id && styles.active]}>
            <BattlePortrait name={guardian.name} defender={defender} damage={damage} frame={frame}
              reduceMotion={reduceMotion} frameColor={!defender ? portraitFrameColor : undefined}>
              {defender ? <Text style={styles.botIcon}>🤖</Text>
                : strokes.length > 0 ? <GuardianArtwork strokes={strokes} />
                  : artUrl ? <Image source={{ uri: artUrl }} style={styles.portrait} />
                    : <Text style={styles.classInitial}>{guardian.guardianClass[0]}</Text>}
            </BattlePortrait>
            <View style={styles.fighterDetails}>
              <Text style={styles.bold}>{guardian.name}</Text>
              <Text style={styles.muted}>{guardian.guardianClass}</Text>
              {hp > 0 && 'specialUsed' in guardian && (
                <Text style={styles.muted}>{MOVES[guardian.guardianClass].special.name} · {guardian.specialUsed ? 'Spent' : 'Ready'}</Text>
              )}
              {hp > 0 && shieldLabel && <Text style={styles.shieldLabel}>{shieldLabel}</Text>}
              <View style={styles.healthTrack}>
                <View style={[styles.health, defender && styles.defenderHealth, { width: `${hp / maxHp * 100}%` }]} />
              </View>
              <Text style={styles.muted}>{hp === 0 ? 'Knocked out' : `${hp} / ${maxHp} HP`}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function BattlePortrait({ children, name, defender, damage, frame, reduceMotion, frameColor }: {
  children: ReactNode; name: string; defender: boolean; damage: number | null; frame: number;
  reduceMotion: boolean; frameColor?: string;
}) {
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (damage === null) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: 950, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [damage, frame, progress]);

  const shake = progress.interpolate({
    inputRange: [0, 0.04, 0.08, 0.12, 0.16, 0.2, 1],
    outputRange: [0, -6, 5, -4, 2, 0, 0],
  });
  const rise = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -24] });
  const opacity = progress.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0] });
  return (
    <View style={[styles.portraitFrame, frameColor && { borderWidth: 3, borderColor: frameColor, borderRadius: 11 }]}>
      <Animated.View style={[styles.art, defender && styles.botArt,
        !reduceMotion && damage !== null && damage > 0 && { transform: [{ translateX: shake }] }]}
        accessibilityRole="image" accessibilityLabel={defender ? `Bot icon for ${name}` : `Artwork for ${name}`}>
        {children}
      </Animated.View>
      {damage !== null && (
        <Animated.Text pointerEvents="none" accessible={false} importantForAccessibility="no"
          style={[styles.damage, damage === 0 && styles.blocked, { opacity },
            !reduceMotion && { transform: [{ translateY: rise }] }]}>
          {damage === 0 ? 'Blocked' : `-${damage}`}
        </Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  codeInput: { minHeight: 44, minWidth: 110, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#fff',
    borderWidth: 1, borderColor: '#b8c6bc', color: '#263a35' },
  disabledControl: { opacity: 0.5 },
  page: { flex: 1, backgroundColor: '#f4f1eb' },
  content: { alignSelf: 'center', width: '100%', maxWidth: 950, padding: 24, gap: 16 },
  titleGroup: { gap: 4 },
  title: { fontSize: 32, fontWeight: '800', color: '#263a35' },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: '#263a35' },
  muted: { color: '#4f5f56', fontSize: 14, lineHeight: 20 },
  bold: { fontWeight: '700', color: '#263a35' },
  setup: { gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  control: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 8,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#95a89d' },
  controlText: { color: '#263a35', fontWeight: '600' },
  selected: { backgroundColor: '#d9e9dc', borderColor: '#315d4e' },
  primary: { backgroundColor: '#315d4e', borderColor: '#315d4e' },
  primaryText: { color: '#fff' },
  arena: { position: 'relative', flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  resultOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 2, alignItems: 'center',
    justifyContent: 'center', borderRadius: 12, backgroundColor: 'rgba(26, 39, 34, 0.42)' },
  resultText: { color: '#fff', backgroundColor: '#315d4e', fontSize: 42, fontWeight: '800',
    borderRadius: 12, paddingVertical: 10, paddingHorizontal: 26, overflow: 'hidden' },
  resultLoss: { backgroundColor: '#8a382f' },
  team: { flexGrow: 1, flexBasis: 240, padding: 14, gap: 10, borderRadius: 12, backgroundColor: '#e2ece3' },
  defender: { backgroundColor: '#f1e3de' },
  fighter: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 8,
    padding: 10, borderWidth: 2, borderColor: 'transparent' },
  active: { borderColor: '#315d4e' },
  target: { borderColor: '#a65345', backgroundColor: '#fff3e8' },
  fighterDetails: { flex: 1, gap: 2 },
  portraitFrame: { position: 'relative', width: 76, height: 76 },
  art: { width: 76, height: 76, borderRadius: 8, overflow: 'hidden', backgroundColor: '#edf2ec',
    alignItems: 'center', justifyContent: 'center' },
  portrait: { width: '100%', height: '100%' },
  damage: { position: 'absolute', top: 16, alignSelf: 'center', color: '#fff', backgroundColor: '#972f24',
    fontSize: 18, fontWeight: '800', borderRadius: 7, paddingHorizontal: 6, zIndex: 1 },
  blocked: { backgroundColor: '#315d4e', fontSize: 13 },
  botArt: { backgroundColor: '#f1e3de' },
  botIcon: { fontSize: 38 },
  classInitial: { color: '#315d4e', fontSize: 28, fontWeight: '700' },
  healthTrack: { backgroundColor: '#edeae3', height: 6, borderRadius: 3, overflow: 'hidden', marginVertical: 3 },
  health: { backgroundColor: '#477b5c', height: 6 },
  defenderHealth: { backgroundColor: '#a65345' },
  timeline: { backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 10 },
  turnText: { color: '#263a35', lineHeight: 22, fontSize: 15 },
  logEntry: { color: '#4f5f56', lineHeight: 20 },
  rules: { gap: 5 },
  moveGroup: { marginBottom: 8, gap: 2 },
  shieldLabel: { color: '#315d4e', fontWeight: '700' },
  rewardText: { color: '#315d4e', fontWeight: '700', marginTop: 8 },
  rewardError: { color: '#b3261e', fontWeight: '700', marginTop: 8 },
});
