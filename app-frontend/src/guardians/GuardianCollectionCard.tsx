import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { dungeon } from '../dungeonTheme';
import { GuardianFlair } from '../shop/ShopArt';
import type { ShopState } from '../shop/shopApi';
import { GuardianArtwork } from './GuardianDrawing';
import type { SavedGuardian } from './guardianApi';

type Props = {
  guardian: SavedGuardian;
  expanded: boolean;
  frameColor?: string;
  shop: ShopState | null;
  onToggle: () => void;
  onEdit: () => void;
};

export default function GuardianCollectionCard({ guardian, expanded, frameColor, shop, onToggle, onEdit }: Props) {
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const lifted = !expanded && (hover || focused);
  const name = guardian.name || 'Unnamed guardian';

  return (
    <View style={[styles.card, expanded && styles.expanded, lifted && styles.lifted,
      frameColor && { borderColor: frameColor, borderWidth: 3 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={name}
        accessibilityState={{ expanded }} onPress={onToggle}
        onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={styles.face}>
        <View style={styles.art} accessibilityRole="image" accessibilityLabel={`Artwork for ${name}`}>
          {guardian.strokes.length ? <GuardianArtwork strokes={guardian.strokes} />
            : guardian.artUrl ? <Image source={{ uri: guardian.artUrl }} style={styles.image} resizeMode="contain" />
              : <Text style={styles.initial}>{name.charAt(0).toUpperCase()}</Text>}
        </View>
        <Text style={styles.name}>{name}</Text>
        <View style={styles.classLabel}>
          <GuardianFlair shop={shop} guardianClass={guardian.guardianClass} />
          <Text style={styles.className}>{guardian.guardianClass}</Text>
        </View>
      </Pressable>
      {expanded && <Pressable accessibilityRole="button" onPress={onEdit} style={styles.edit}>
        <Text style={styles.editText}>Edit guardian</Text>
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 180, maxWidth: '100%', alignSelf: 'flex-start', backgroundColor: dungeon.stone,
    borderRadius: 8, borderWidth: 1, borderColor: dungeon.seam },
  expanded: { width: 278, borderColor: dungeon.ember },
  lifted: { transform: [{ translateY: -5 }, { scale: 1.04 }], borderColor: dungeon.ember, zIndex: 1,
    boxShadow: '0 9px 18px #211c1e88' },
  face: { padding: 12, gap: 6 },
  art: { width: '100%', aspectRatio: 1, backgroundColor: dungeon.paper, overflow: 'hidden',
    borderRadius: 5, justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  initial: { color: dungeon.recess, fontSize: 34, fontWeight: '800' },
  name: { fontSize: 17, fontWeight: '700', color: dungeon.text },
  classLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  className: { fontSize: 15, color: dungeon.muted },
  edit: { minHeight: 44, marginHorizontal: 12, marginBottom: 12, justifyContent: 'center',
    alignItems: 'center', borderRadius: 8, backgroundColor: dungeon.red },
  editText: { color: dungeon.text, fontWeight: '700' },
});
