import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { dungeon } from './dungeonTheme';

const DOODLE_DOOR = '<svg viewBox="0 0 44 44" stroke-linecap="round" stroke-linejoin="round"><path d="m7 38 1-17C8 11 14 5 22 5s14 6 14 16l1 17z" fill="#695a5d" stroke="#b69c99" stroke-width="1.5"/><path d="M14 37v-16c0-6 3-10 8-10 6 0 8 5 8 10l1 16z" fill="#3b1719" stroke="#2e2326" stroke-width="2"/><path d="M8 22h6m-6 8 6 1m16-9h6m-6 8h6M12 10l5 4m14-5-4 5m-5-9v6M4 39l35-1" fill="none" stroke="#31272a" stroke-width="1.7"/><path d="m19 34 1-17m4 16-1-19m4 19v-14" fill="none" stroke="#d15e45" stroke-width="1.3"/><path d="M40 12l2-2M4 15l-2-1m37 13 2 1" fill="none" stroke="#ffad86" stroke-width="1.5"/><circle cx="26" cy="27" r="1.4" fill="#f2bd70"/></svg>';

export default function DoodleDungeonLogo() {
  return (
    <View accessibilityRole="header" accessibilityLabel="DoodleDungeon" style={styles.wordmark}>
      <View aria-hidden style={styles.art}>
        <Text style={[styles.word, styles.doodle]}>Doodle</Text>
        <SvgXml xml={DOODLE_DOOR} width={36} height={36} />
        <Text style={styles.word}>Dungeon</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: { alignItems: 'center' },
  art: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  word: { color: dungeon.text, fontFamily: 'Georgia', fontSize: 27, fontWeight: '800', letterSpacing: -0.8 },
  doodle: { color: dungeon.ember, fontStyle: 'italic', transform: [{ rotate: '-4deg' }] },
});
