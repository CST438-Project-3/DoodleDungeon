import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

const WALL = '<svg width="100%" height="100%"><defs><pattern id="dungeon-stones" width="164" height="88" patternUnits="userSpaceOnUse"><path d="M0 1h164M0 45h164M1 0v44m81 0v44" fill="none" stroke="#8e5d57" stroke-opacity=".16"/><path d="M0 3h164M0 47h164M3 1v43m81 2v42" fill="none" stroke="#010001" stroke-opacity=".65"/><path d="M31 28l4-3 8 1m72 44 11 1 4-4" fill="none" stroke="#987578" stroke-opacity=".12"/></pattern></defs><rect width="100%" height="100%" fill="url(#dungeon-stones)"/></svg>';

export default function DungeonWall() {
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <SvgXml xml={WALL} width="100%" height="100%" />
    </View>
  );
}
