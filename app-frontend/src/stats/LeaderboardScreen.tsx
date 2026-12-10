import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api';
import { getLeaderboard, type Leaderboard, type LeaderboardEntry } from '../battle/battleApi';
import { dungeon } from '../dungeonTheme';

type Props = { token: string; onSessionExpired: () => void; onOpenBattle: () => void };

function WinBreakdown({ entry }: { entry: LeaderboardEntry }) {
  if (entry.raidWins === undefined || entry.randomWins === undefined) return null;
  return <Text style={styles.muted}>{entry.raidWins} raid · {entry.randomWins} random</Text>;
}

export default function LeaderboardScreen({ token, onSessionExpired, onOpenBattle }: Props) {
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    getLeaderboard(token).then(result => {
      if (active) setBoard(result);
    }).catch(problem => {
      if (!active) return;
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      else setFailed(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, refresh, onSessionExpired]);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headingGroup}>
          <Text accessibilityRole="header" style={styles.title}>Battle leaderboard</Text>
          <Text style={styles.muted}>Every random win counts. Raid wins count once per opponent each UTC day.</Text>
        </View>
        <Pressable accessibilityRole="button" disabled={loading} onPress={() => setRefresh(value => value + 1)}
          style={[styles.button, loading && styles.disabled]}>
          <Text style={styles.buttonLabel}>{failed ? 'Retry' : 'Refresh'}</Text>
        </Pressable>
      </View>

      {loading && <ActivityIndicator accessibilityLabel="Loading leaderboard" color={dungeon.ember} />}
      {failed && <Text accessibilityRole="alert" style={styles.error}>Couldn’t load the leaderboard.</Text>}

      {board && (
        <>
          <View style={[styles.panel, styles.standing]}>
            <Text accessibilityRole="header" style={styles.heading}>Your standing</Text>
            {board.standing ? (
              <>
                <View style={styles.personalRow}>
                  <Text style={styles.personalRank}>#{board.standing.rank}</Text>
                  <Text style={styles.muted}>{board.standing.wins} {board.standing.wins === 1 ? 'ranked win' : 'ranked wins'}</Text>
                </View>
                <WinBreakdown entry={board.standing} />
              </>
            ) : (
              <>
                <Text style={styles.muted}>Win a battle on attack or defense to earn your first rank.</Text>
                <Pressable accessibilityRole="button" style={[styles.button, styles.primary]} onPress={onOpenBattle}>
                  <Text style={styles.buttonLabel}>Find a battle</Text>
                </Pressable>
              </>
            )}
          </View>
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Top players</Text>
            {board.leaders.length === 0
              ? <Text style={styles.muted}>No ranked wins yet.</Text>
              : board.leaders.map((entry, index) => (
                <View key={index} style={[styles.row, entry.you && styles.you]}>
                  <Text style={styles.rank}>#{entry.rank}</Text>
                  <View style={styles.player}>
                    <Text style={styles.playerName} numberOfLines={1}>{entry.displayName}{entry.you ? ' (you)' : ''}</Text>
                    <WinBreakdown entry={entry} />
                  </View>
                  <Text style={styles.muted}>{entry.wins} {entry.wins === 1 ? 'win' : 'wins'}</Text>
                </View>
              ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 20, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  headingGroup: { flex: 1, minWidth: 200, gap: 5 },
  title: { color: dungeon.text, fontFamily: 'Georgia', fontSize: 34, fontWeight: '700' },
  heading: { color: dungeon.text, fontSize: 18, fontWeight: '800' },
  muted: { color: dungeon.muted, lineHeight: 21 },
  error: { color: dungeon.error },
  panel: { padding: 14, gap: 8, borderWidth: 1, borderColor: dungeon.seam,
    borderRadius: 8, backgroundColor: dungeon.stone },
  standing: { borderTopWidth: 2, borderTopColor: dungeon.red },
  personalRow: { flexDirection: 'row', alignItems: 'baseline', gap: 16 },
  personalRank: { color: dungeon.gold, fontFamily: 'Georgia', fontSize: 34, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12,
    paddingHorizontal: 10, borderRadius: 6, backgroundColor: dungeon.recess },
  you: { backgroundColor: dungeon.selected },
  rank: { color: dungeon.gold, fontWeight: '800', minWidth: 32 },
  player: { flex: 1, minWidth: 0 },
  playerName: { color: dungeon.text, fontWeight: '700' },
  button: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 14, justifyContent: 'center',
    borderRadius: 8, backgroundColor: dungeon.raised },
  buttonLabel: { color: dungeon.text, fontWeight: '700' },
  primary: { backgroundColor: dungeon.red },
  disabled: { opacity: 0.6 },
});
