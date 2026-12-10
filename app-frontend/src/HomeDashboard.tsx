import { dungeon } from './dungeonTheme';
import { ActivityIndicator, Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import { GUARDIAN_CLASSES } from './guardians/guardian';
import type { SavedGuardian } from './guardians/guardianApi';

type Props = {
  name: string;
  guardians: SavedGuardian[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenGuardians: () => void;
  defense: ReactNode;
};

export default function HomeDashboard({ name, guardians, loading, error, onRetry, onOpenGuardians, defense }: Props) {
  const latest = guardians.reduce<SavedGuardian | undefined>((newest, guardian) =>
    !newest || Date.parse(guardian.createdAt) > Date.parse(newest.createdAt) ? guardian : newest,
  undefined);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Welcome, {name}!</Text>
        {loading ? (
          <ActivityIndicator color={dungeon.ember} accessibilityLabel="Loading guardians" />
        ) : error ? (
          <View style={styles.message}>
            <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
            <Button color={dungeon.red} title="Retry" onPress={onRetry} />
          </View>
        ) : latest ? (
          <>
            {defense}
            <View style={styles.overview}>
              <View style={[styles.card, styles.overviewCard]}>
                <Text style={styles.label}>Guardians created</Text>
                <Text style={styles.value}>{guardians.length}</Text>
              </View>
              <View style={[styles.card, styles.overviewCard]}>
                <Text style={styles.label}>Latest guardian</Text>
                <Text style={styles.value}>{latest.name || 'Unnamed guardian'}</Text>
                <Text style={styles.label}>{latest.guardianClass}</Text>
              </View>
            </View>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.heading}>Guardians by class</Text>
              <View style={styles.classes}>
                {GUARDIAN_CLASSES.map(guardianClass => (
                  <View key={guardianClass} style={styles.classCount}>
                    <Text style={styles.value}>
                      {guardians.filter(guardian => guardian.guardianClass === guardianClass).length}
                    </Text>
                    <Text style={styles.label}>{guardianClass}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : (
          <View style={styles.welcome}>
            <Text style={styles.label}>Draw your first guardian, then build a team and take it into battle.</Text>
            <Button title="Go to Guardians" color={dungeon.red} onPress={onOpenGuardians} />
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16 },
  title: { fontSize: 34, fontFamily: 'Georgia', fontWeight: '700', color: dungeon.text, textAlign: 'center' },
  welcome: { alignItems: 'center', gap: 16, paddingHorizontal: 10 },
  overview: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { padding: 18, borderRadius: 8, backgroundColor: dungeon.stone, gap: 6,
    borderColor: dungeon.seam, borderWidth: 1 },
  overviewCard: { flexGrow: 1, flexBasis: 170 },
  heading: { color: dungeon.text, fontSize: 18, fontWeight: '700' },
  value: { color: dungeon.text, fontSize: 23, fontWeight: '800' },
  label: { color: dungeon.muted, fontSize: 15, lineHeight: 22 },
  classes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  classCount: { flex: 1, minWidth: 85, padding: 10, borderRadius: 8, backgroundColor: dungeon.recess },
  message: { alignItems: 'center', gap: 8 },
  error: { color: dungeon.error },
});
