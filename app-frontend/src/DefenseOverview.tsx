import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Button, Image, StyleSheet, Text, View } from 'react-native';
import { ApiError } from './api';
import { getDefenseSummary, type DefenseSummary } from './battle/battleApi';
import { GuardianArtwork } from './guardians/GuardianDrawing';
import type { SavedGuardian } from './guardians/guardianApi';

type Props = {
  token: string;
  guardians: SavedGuardian[];
  onOpenRosters: () => void;
  onSessionExpired: () => void;
  backdropColor?: string;
};

function timeOnDefense(since: string | null, now: number) {
  const timestamp = since ? Date.parse(since) : NaN;
  if (!Number.isFinite(timestamp)) return 'Start time unavailable';
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) return 'Under a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ${minutes % 60} min`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export default function DefenseOverview({ token, guardians, onOpenRosters, onSessionExpired, backdropColor }: Props) {
  const [summary, setSummary] = useState<DefenseSummary>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let active = true;
    getDefenseSummary(token).then(result => {
      if (!Array.isArray(result?.members)) throw new Error('Invalid defense summary');
      if (active) setSummary(result);
    }).catch(problem => {
      if (!active) return;
      if (problem instanceof ApiError && problem.status === 401) onSessionExpired();
      else setFailed(true);
    });
    return () => { active = false; };
  }, [token, attempt, onSessionExpired]);

  useEffect(() => {
    if (!summary?.since) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [summary?.since]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt(current => current + 1);
  }, []);

  return (
    <View style={[styles.card, backdropColor ? { backgroundColor: backdropColor } : null]}>
      <Text accessibilityRole="header" style={styles.heading}>Dungeon defense</Text>
      {failed ? (
        <>
          <Text accessibilityRole="alert" style={styles.label}>Couldn’t load your defense.</Text>
          <Button title="Retry defense" color="#315d4e" onPress={retry} />
        </>
      ) : !summary ? (
        <ActivityIndicator accessibilityLabel="Loading dungeon defense" />
      ) : !summary.members.length ? (
        <>
          <Text style={styles.label}>Set an active defending team to earn coins when it wins raids.</Text>
          <Button title="Set up defense" color="#315d4e" onPress={onOpenRosters} />
        </>
      ) : (
        <>
          <View style={styles.lineup}>
            {summary.members.map(member => {
              const drawing = guardians.find(guardian => guardian.id === member.id)?.strokes;
              const name = member.name || 'Unnamed guardian';
              return (
                <View key={member.id} style={styles.member}>
                  <View style={styles.art}>
                    {drawing?.length ? <GuardianArtwork strokes={drawing} />
                      : member.artUrl ? <Image source={{ uri: member.artUrl }} style={styles.image} />
                        : <Text style={styles.heading}>{name.charAt(0).toUpperCase()}</Text>}
                  </View>
                  <Text style={styles.name} numberOfLines={1}>{name}</Text>
                  <Text style={styles.label}>{member.guardianClass}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.lineup}>
            <View><Text style={styles.label}>Time on defense</Text><Text style={styles.name}>{timeOnDefense(summary.since, now)}</Text></View>
            <View><Text style={styles.label}>Defense earnings</Text><Text style={styles.name}>{summary.coinsEarned} coins</Text></View>
          </View>
          <Button title="Manage defense" color="#315d4e" onPress={onOpenRosters} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, borderRadius: 14, backgroundColor: '#fff', gap: 12 },
  heading: { color: '#263a35', fontSize: 18, fontWeight: '800' },
  lineup: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  member: { flex: 1, minWidth: 85, padding: 8, alignItems: 'center', backgroundColor: '#fff', borderRadius: 8 },
  name: { color: '#263a35', fontWeight: '700' },
  label: { color: '#52615a', fontSize: 14, lineHeight: 20 },
  art: { width: 46, height: 46, overflow: 'hidden', borderRadius: 8, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  image: { width: '100%', height: '100%' },
});
