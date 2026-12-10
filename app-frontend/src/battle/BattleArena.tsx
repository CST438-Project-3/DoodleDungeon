import { dungeon } from '../dungeonTheme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  useWindowDimensions, type ViewStyle } from 'react-native';
import { ApiError } from '../api';
import { GuardianArtwork } from '../guardians/GuardianDrawing';
import { GuardianFlair, PlayerAvatar } from '../shop/ShopArt';
import type { ShopState } from '../shop/shopApi';
import type { SavedGuardian } from '../guardians/guardianApi';
import { claimBattleWin } from '../shop/shopApi';
import { MOVES, type BattleTurn, type Fighter, type Team } from './battle';
import type { MultiplayerMatch, Replay } from './battleApi';

export type BattleMode = 'random' | 'friend' | 'practice';

type Props = {
  id: string;
  mode: BattleMode;
  replay: Replay;
  match?: MultiplayerMatch;
  token: string;
  guardians: SavedGuardian[];
  displayName?: string;
  portraitFrameColor?: string;
  avatarUrl?: string;
  shop?: ShopState | null;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onRematch: () => void;
  onSessionExpired: () => void;
};

const AIM_MS = 800;
const RESULT_MS = 1700;

export default function BattleArena({
  id, mode, replay, match, token, guardians, displayName, avatarUrl, shop, portraitFrameColor, busy, error, onBack, onRematch, onSessionExpired,
}: Props) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [showLog, setShowLog] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [rewardStatus, setRewardStatus] = useState<'idle' | 'pending' | 'granted' | 'failed'>('idle');
  const [rewardMessage, setRewardMessage] = useState<string | null>(null);
  const [clock, setClock] = useState(Date.now);
  const arrival = useRef(new Animated.Value(1)).current;
  const active = useRef(true);
  const { width } = useWindowDimensions();
  const endFrame = replay.turns.length * 2;
  const finished = frame >= endFrame;
  const aiming = !finished && frame % 2 === 0;
  const turn = replay.turns[finished ? replay.turns.length - 1 : Math.floor(frame / 2)];
  const completed = Math.min(replay.turns.length, Math.floor((frame + 1) / 2));
  const teams = replay.turns[completed - 1]?.teams ?? replay.startingTeams;
  const artwork = new Map(guardians.map(guardian => [guardian.id, guardian]));
  const defenderArt = new Map(match?.defender.members.map(guardian => [guardian.id, guardian.artUrl]) ?? []);
  const attackerArt = new Map(match?.attacker.members.map(guardian => [guardian.id, guardian.artUrl]) ?? []);
  const cooldown = match?.rematchAt ? Math.max(0, Math.ceil((Date.parse(match.rematchAt) - clock) / 1000)) : 0;
  const practice = mode === 'practice';

  useEffect(() => {
    active.current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (!active.current) return;
      setReduceMotion(enabled);
      if (!enabled) {
        arrival.setValue(0);
        Animated.timing(arrival, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
      }
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active.current = false; subscription.remove(); arrival.stopAnimation(); };
  }, [arrival]);

  useEffect(() => {
    if (!match?.rematchAt) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [match?.rematchAt]);

  useEffect(() => {
    if (!playing || finished) return;
    const timer = setTimeout(() => setFrame(current => Math.min(current + 1, endFrame)), aiming ? AIM_MS : RESULT_MS);
    return () => clearTimeout(timer);
  }, [aiming, endFrame, finished, frame, playing]);

  const awardPracticeWin = useCallback(async () => {
    setRewardStatus('pending');
    setRewardMessage(null);
    try {
      const reward = await claimBattleWin(token, id);
      if (!active.current) return;
      setRewardStatus('granted');
      setRewardMessage(reward.coinsAwarded
        ? 'You earned ' + reward.coinsAwarded + ' coins! Balance: ' + reward.coinBalance + '.'
        : 'This win was already claimed. Balance: ' + reward.coinBalance + '.');
    } catch (problem) {
      if (!active.current) return;
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      setRewardStatus('failed');
      setRewardMessage('Unable to save your practice reward. Try again.');
    }
  }, [id, onSessionExpired, token]);

  useEffect(() => {
    if (practice && finished && replay.winner === 'attackers' && rewardStatus === 'idle') {
      void awardPracticeWin();
    }
  }, [awardPracticeWin, finished, practice, replay.winner, rewardStatus]);

  const result = replay.winner === 'attackers' ? 'Winner!' : replay.winner === 'defenders' ? 'Loser!' : 'Draw!';
  let matchReward: string | null = null;
  if (match && replay.winner === 'attackers') {
    matchReward = match.attackerCoins > 0
      ? 'You earned ' + match.attackerCoins + ' coins.'
      : 'You’ve already earned a win reward against this player today.';
  } else if (match && replay.winner === 'defenders') {
    matchReward = (match.defender.displayName || 'Your opponent') + ' earned ' + match.defenderCoins + ' coins.';
  }

  function turnProps(side: Team) {
    return {
      activeId: !finished && turn?.team === side ? turn.actorId : undefined,
      targetIds: !finished && turn?.targetTeam === side ? turn.targetIds : undefined,
      hits: !aiming && !finished && turn?.targetTeam === side ? turn.hits : undefined,
      frame, reduceMotion,
    };
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Animated.View style={[styles.screen, !reduceMotion && { opacity: arrival }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {mode === 'friend' ? 'Friend battle' : practice ? 'Practice battle' : 'Random battle'}
          </Text>
          <Control label="Back to Battle" onPress={onBack} disabled={busy} />
        </View>
        <View style={[styles.field, width < 730 && styles.stacked]}>
          <Side name={match?.attacker.displayName || displayName || 'You'} caption="Attacking"
            avatarUrl={match?.attacker.avatarUrl || avatarUrl} fighters={teams.attackers} artUrls={attackerArt} artwork={artwork}
            shop={shop} portraitFrameColor={portraitFrameColor} {...turnProps('attackers')} />
          <View style={styles.divider}>
            <Text style={styles.versus}>VS</Text>
          </View>
          <Side name={match?.defender.displayName || (practice ? 'Practice team' : 'Opponent')} caption="Defending"
            avatarUrl={match?.defender.avatarUrl} fighters={teams.defenders} artUrls={defenderArt} opposing bot={practice}
            {...turnProps('defenders')} />
          {finished && <View pointerEvents="none" style={styles.resultOverlay}>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite"
              style={[styles.result, replay.winner === 'defenders' && styles.defeat]}>{result}</Text>
          </View>}
        </View>
        <View style={styles.playback}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.turnTitle}>
            {finished ? 'Final turn' : 'Turn ' + (Math.floor(frame / 2) + 1)}
          </Text>
          {turn && <Text accessibilityLiveRegion="polite" style={styles.logText}>{aiming ? turn.intent : turn.text}</Text>}
          {finished && matchReward && <Text style={styles.reward}>{matchReward}</Text>}
          {finished && cooldown > 0 && <Text style={styles.logText}>Rematch available in {cooldown}s</Text>}
          {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {rewardStatus === 'pending' && <Text style={styles.reward}>Saving your practice reward…</Text>}
          {rewardMessage && <Text style={rewardStatus === 'failed' ? styles.error : styles.reward}>{rewardMessage}</Text>}
          <View style={styles.controls}>
            {!finished ? <>
              <Control label={playing ? 'Pause' : 'Resume'} onPress={() => setPlaying(!playing)} primary />
              {!playing && <Control label={aiming ? 'Show move' : 'Next turn'} onPress={() => setFrame(frame + 1)} />}
              <Control label="Skip to result" onPress={() => setFrame(endFrame)} />
            </> : <>
              <Control label={busy ? 'Finding match…' : mode === 'random' ? 'Find another match' : 'Rematch'}
                onPress={onRematch} disabled={busy || (mode === 'friend' && cooldown > 0)} primary />
              {rewardStatus === 'failed' && <Control label="Retry practice reward" onPress={() => { void awardPracticeWin(); }} />}
            </>}
            {completed > 0 && <Control label={showLog ? 'Hide battle log' : 'Show battle log'}
              onPress={() => setShowLog(!showLog)} />}
          </View>
          {showLog && replay.turns.slice(0, completed).map((entry, index) => (
            <Text key={index} style={styles.logText}>{index + 1}. {entry.text}</Text>
          ))}
        </View>
      </Animated.View>
    </ScrollView>
  );
}

function Control({ label, onPress, primary, disabled }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[styles.button, primary && styles.primary, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, primary && styles.white]}>{label}</Text>
    </Pressable>
  );
}

function Side({
  name, caption, avatarUrl, fighters, artUrls, artwork, opposing, bot, activeId, targetIds, hits, frame, reduceMotion,
  portraitFrameColor, shop,
}: {
  name: string; caption: string; avatarUrl?: string | null; fighters: Fighter[];
  artUrls: Map<string, string>; artwork?: Map<string, SavedGuardian>; opposing?: boolean; bot?: boolean;
  activeId?: string; targetIds?: string[]; hits?: BattleTurn['hits']; frame: number; reduceMotion: boolean;
  portraitFrameColor?: string;
  shop?: ShopState | null;
}) {
  return (
    <View style={[styles.side, opposing && styles.opposing]}>
      <View style={styles.player}>
        <PlayerAvatar name={name} uri={avatarUrl} size={44} shop={shop} label={name + ' profile picture'} />
        <View style={styles.playerText}>
          <Text style={styles.caption}>{caption}</Text>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.playerName}>{name}</Text>
        </View>
      </View>
      <View style={styles.lineup}>
        {fighters.map(fighter => {
          const drawing = artwork?.get(fighter.id);
          const artUrl = drawing?.artUrl || artUrls.get(fighter.id) || fighter.artUrl;
          const received = hits?.filter(hit => hit.targetId === fighter.id) ?? [];
          const damage = received.length ? received.reduce((total, hit) => total + hit.damage, 0) : null;
          const target = targetIds?.includes(fighter.id);
          const acting = activeId === fighter.id;
          const max = MOVES[fighter.guardianClass].hp;
          return (
            <View key={fighter.id} style={[styles.card, fighter.hp === 0 && styles.defeated, target && styles.target,
              acting && styles.acting, acting && !reduceMotion && styles.raised]}>
              <Portrait fighter={fighter} drawing={drawing} artUrl={artUrl} bot={bot} damage={damage} frame={frame}
                reduceMotion={reduceMotion} color={portraitFrameColor} />
              <Text numberOfLines={1} style={styles.guardianName}>{fighter.name}</Text>
              <GuardianFlair shop={shop ?? null} guardianClass={fighter.guardianClass} />
              <Text style={styles.className}>{fighter.guardianClass}</Text>
              <View style={styles.track}>
                <View style={[styles.health, opposing && styles.foeHealth, { width: `${(fighter.hp / max) * 100}%` }]} />
              </View>
              <Text style={styles.className}>{fighter.hp ? fighter.hp + ' / ' + max + ' HP' : 'Knocked out'}</Text>
              {fighter.hp > 0 && fighter.shield && (
                <Text style={styles.shield}>{fighter.shield.kind === 'cover' ? 'Cover' : 'Guard · ' + fighter.shield.hits}</Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Portrait({ fighter, drawing, artUrl, bot, damage, frame, reduceMotion, color }: {
  fighter: Fighter; drawing?: SavedGuardian; artUrl?: string; bot?: boolean; damage: number | null; frame: number;
  reduceMotion: boolean; color?: string;
}) {
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (damage === null) return;
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: 850, useNativeDriver: Platform.OS !== 'web' });
    anim.start();
    return () => anim.stop();
  }, [damage, frame, progress]);

  const wave = progress.interpolate({ inputRange: [0, 0.05, 0.1, 0.16, 1], outputRange: [0, -6, 5, 0, 0] });
  const fade = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] });
  const lift = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -24] });
  return (
    <View style={styles.portraitBox}>
      <Animated.View accessibilityRole="image" accessibilityLabel={bot ? 'Bot icon for ' + fighter.name : 'Artwork for ' + fighter.name}
        style={[styles.art, color && { borderWidth: 3, borderColor: color },
          !reduceMotion && damage !== null && damage > 0 && { transform: [{ translateX: wave }] }]}>
        {bot ? <Text style={styles.bot}>🤖</Text>
          : drawing?.strokes.length ? <GuardianArtwork strokes={drawing.strokes} />
            : artUrl ? <Image source={{ uri: artUrl }} style={styles.image} />
              : <Text style={styles.initial}>{fighter.guardianClass[0]}</Text>}
      </Animated.View>
      {damage !== null && (
        <Animated.Text pointerEvents="none" accessible={false}
          style={[styles.damage, { opacity: fade }, !reduceMotion && { transform: [{ translateY: lift }] }]}>
          {damage ? '-' + damage : 'Blocked'}
        </Animated.Text>
      )}
    </View>
  );
}

const avatarCenter: ViewStyle = { alignItems: 'center', justifyContent: 'center' };
const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { width: '100%', maxWidth: 1160, alignSelf: 'center', padding: 16 },
  screen: { gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  title: { color: dungeon.text, fontFamily: 'Georgia', fontSize: 32, fontWeight: '700' },
  field: { position: 'relative', flexDirection: 'row', alignItems: 'stretch', padding: 6, backgroundColor: dungeon.recess,
    borderRadius: 10, borderWidth: 1, borderColor: dungeon.seam },
  resultOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 3,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20, 12, 14, 0.45)', borderRadius: 10 },
  result: { color: '#fff', backgroundColor: dungeon.red, paddingHorizontal: 26, paddingVertical: 12,
    fontSize: 38, fontWeight: '800', borderRadius: 14, overflow: 'hidden' },
  defeat: { backgroundColor: dungeon.red },
  stacked: { flexDirection: 'column' },
  side: { flex: 1, minWidth: 0, backgroundColor: dungeon.raised, gap: 14, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 15 },
  opposing: { backgroundColor: dungeon.selected },
  divider: { justifyContent: 'center', alignItems: 'center', padding: 7 },
  versus: { color: dungeon.gold, letterSpacing: 1, fontWeight: '800' },
  player: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  playerText: { flex: 1, minWidth: 0 },
  caption: { color: '#f1e0c6', fontSize: 12 },
  playerName: { color: '#fff', fontSize: 18, fontWeight: '800' },
  lineup: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', gap: 5 },
  card: { flex: 1, minWidth: 0, maxWidth: 155, minHeight: 147, alignItems: 'center', gap: 3,
    borderColor: dungeon.seam, borderWidth: 2, borderRadius: 11, padding: 5, backgroundColor: dungeon.stone },
  target: { borderColor: dungeon.ember, backgroundColor: dungeon.selected },
  acting: { borderColor: dungeon.gold, backgroundColor: dungeon.selected },
  raised: { transform: [{ translateY: -4 }] },
  defeated: { opacity: 0.55 },
  guardianName: { maxWidth: '100%', color: dungeon.text, fontSize: 13, fontWeight: '800', marginTop: 2 },
  className: { color: dungeon.muted, fontSize: 11, textAlign: 'center' },
  portraitBox: { position: 'relative', width: 60, maxWidth: '100%', aspectRatio: 1 },
  art: { width: '100%', height: '100%', borderRadius: 9, overflow: 'hidden', backgroundColor: dungeon.raised, ...avatarCenter },
  image: { width: '100%', height: '100%' },
  bot: { fontSize: 28 },
  initial: { color: dungeon.ember, fontSize: 24, fontWeight: '800' },
  damage: { position: 'absolute', zIndex: 2, alignSelf: 'center', top: 12, color: '#fff', backgroundColor: '#972f24',
    fontSize: 14, fontWeight: '800', paddingHorizontal: 4, borderRadius: 4 },
  track: { width: '90%', height: 6, borderRadius: 3, backgroundColor: dungeon.raised, overflow: 'hidden' },
  health: { height: 6, backgroundColor: '#477b5c' },
  foeHealth: { backgroundColor: '#9b4739' },
  shield: { fontSize: 11, color: dungeon.ember, fontWeight: '700' },
  playback: { backgroundColor: dungeon.stone, borderRadius: 14, borderWidth: 1, borderColor: dungeon.seam, padding: 14, gap: 9 },
  turnTitle: { color: dungeon.text, fontSize: 24, fontWeight: '800' },
  logText: { color: dungeon.muted, fontSize: 14, lineHeight: 21 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { minHeight: 44, paddingHorizontal: 12, borderRadius: 9, justifyContent: 'center', backgroundColor: dungeon.raised },
  buttonText: { color: dungeon.ember, fontWeight: '800' },
  primary: { backgroundColor: dungeon.red },
  white: { color: '#fff' },
  disabled: { opacity: 0.5 },
  reward: { color: dungeon.ember, fontWeight: '800' },
  error: { color: dungeon.error, fontWeight: '700' },
});
