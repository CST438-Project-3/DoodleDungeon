import { dungeon } from '../dungeonTheme';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { MOVES } from '../battle/battle';
import type { GuardianClass } from './guardian';

export const CLASS_INFO = {
  Warrior: {
    color: '#963d45',
    icon: '<path d="M12 3 4 6v5c0 6 4 9 8 11 4-2 8-5 8-11V6zM12 7v10m-4-5h8"/>',
    description: 'A front line protector who keeps wounded allies in the fight.',
    strongAgainst: 'Brawler. Cover blocks both hits of Double Hit.',
  },
  Brawler: {
    color: '#925027',
    icon: '<path d="m6 19-3-6 2-3 3 2V6a2 2 0 1 1 4 0v3-5a2 2 0 0 1 4 0v5-3a2 2 0 1 1 4 0v8l-4 5zM6 22v-3h10v3"/>',
    description: 'A scrapper who spreads damage and finishes wounded enemies.',
    strongAgainst: 'Low-health enemies. Finisher can pick them off.',
  },
  Ranger: {
    color: '#326448',
    icon: '<path d="M5 3c14 0 14 18 0 18l6-9zM4 12h16m-4-4 4 4-4 4"/>',
    description: 'A sharpshooter who pressures the back line and breaks shields.',
    strongAgainst: 'Warrior. Piercing Shot breaks through Cover.',
  },
  Mage: {
    color: '#69469b',
    icon: '<path d="m14 2-9 12h7l-2 8 9-12h-7z"/>',
    description: 'A spellcaster who softens the healthiest enemy and punishes wounded teams.',
    strongAgainst: 'High HP front lines and teams with several wounded guardians.',
  },
} satisfies Record<GuardianClass, { color: string; icon: string; description: string; strongAgainst: string }>;

export function ClassSymbol({ guardianClass, color = CLASS_INFO[guardianClass].color, size = 32 }:
  { guardianClass: GuardianClass; color?: string; size?: number }) {
  const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${CLASS_INFO[guardianClass].icon}</svg>`;
  return <View aria-hidden><SvgXml xml={xml} width={size} height={size} /></View>;
}

export function ClassOverview({ guardianClass }: { guardianClass: GuardianClass }) {
  const info = CLASS_INFO[guardianClass];
  const moves = MOVES[guardianClass];
  return (
    <View style={styles.card}>
      <ClassSymbol guardianClass={guardianClass} />
      <Text accessibilityRole="header" style={styles.heading}>{guardianClass} · {moves.hp} HP</Text>
      <Text style={styles.copy}>{info.description}</Text>
      <Text style={styles.copy}><Text style={styles.bold}>{moves.main.name}. </Text>{moves.main.description}</Text>
      <Text style={styles.copy}><Text style={styles.bold}>{moves.special.name} (once per battle). </Text>{moves.special.description}</Text>
      <Text style={styles.copy}><Text style={styles.bold}>Guard. </Text>Below half HP, any class may halve the next two hits if its attack can’t knock anyone out.</Text>
      <Text style={styles.copy}><Text style={styles.bold}>Strong against: </Text>{info.strongAgainst}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'flex-start', padding: 14, borderRadius: 12, gap: 6, backgroundColor: dungeon.floor },
  heading: { fontSize: 18, fontWeight: '800', color: dungeon.text },
  bold: { fontWeight: '700', color: dungeon.text },
  copy: { fontSize: 14, lineHeight: 20, color: dungeon.muted },
});
